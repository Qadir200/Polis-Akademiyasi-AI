import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openFaqStore } from '../src/faq-store.mjs';
import { createHybridAI } from '../src/hybrid-ai.mjs';
import { createOpenAIProvider } from '../src/openai-provider.mjs';
import { createRagService, readModelConfig } from '../src/rag-service.mjs';

const date = () => '2026-12-16';
const miniQuestion = 'Akademya ne vaxt yaradilib?';
const complexQuestion = 'Tehsil nece ildi? Bəs qiyabi?';
const output = count => ({
  status: 'completed',
  output_text: JSON.stringify({ order: Array.from({ length: count }, (_, index) => index), label: false, review: false }),
  usage: { input_tokens: 120, output_tokens: 12 },
});

function setup(t, { demoSafe = false, respond } = {}) {
  const store = openFaqStore({ memory: true });
  t.after(() => store.close());
  const config = readModelConfig();
  const local = createRagService(store, { config, date, demoSafe });
  const calls = [];
  const provider = async payload => {
    calls.push(payload);
    if (respond) return respond(payload, calls.length);
    return output(JSON.parse(payload.input).answers.length);
  };
  const ai = createHybridAI(store, local, {
    config, date, provider, wait: async () => {},
    env: { POLIS_AI_PROVIDER: 'openai', POLIS_OPENAI_AUTHORIZED: '1' },
  });
  ai.configure({ ...config.defaults, enabled: true });
  return { ai, calls, config, local, store };
}

test('Phase 16: OpenAI model allowlist-i və Responses parametrləri dəyişmədən uyğundur', async () => {
  const config = readModelConfig();
  assert.deepEqual(config.models['gpt-5.4-mini'], {
    mode: 'MINI_AI', effort: 'none', maxOutputTokens: 160,
    inputCostPerMillion: 0.75, outputCostPerMillion: 4.5,
  });
  assert.deepEqual(config.models['gpt-6.2-sol'], {
    mode: 'MAIN_AI', effort: 'low', maxOutputTokens: 640,
    inputCostPerMillion: 2, outputCostPerMillion: 10,
  });
  let request;
  const provider = createOpenAIProvider('synthetic-phase16-key', async (url, options) => {
    request = { url: String(url), headers: options.headers, body: JSON.parse(options.body) };
    return Response.json({ status: 'completed', output_text: '{}', usage: { input_tokens: 1, output_tokens: 1 } });
  });
  await provider({ model: 'gpt-5.4-mini', input: 'synthetic', store: false, tools: [] });
  assert.equal(request.url, 'https://api.openai.com/v1/responses');
  assert.equal(request.body.store, false);
  assert.deepEqual(request.body.tools, []);
  assert.equal(JSON.stringify(request).includes('synthetic-phase16-key'), false);
});

test('Phase 16: dəqiq FAQ lokal qalır, sadə və mürəkkəb suallar uyğun modelə gedir', async t => {
  const { ai, calls, store } = setup(t);
  const exact = store.snapshot().faqs.find(row => row.id === 'FAQ-001').question;
  const local = await ai.answer(exact);
  const mini = await ai.answer(miniQuestion);
  const main = await ai.answer(complexQuestion);
  assert.equal(local.mode, 'LOCAL_FAQ');
  assert.equal(mini.mode, 'MINI_AI');
  assert.equal(main.mode, 'MAIN_AI');
  assert.deepEqual(calls.map(call => call.model), ['gpt-5.4-mini', 'gpt-6.2-sol']);
  for (const call of calls) {
    assert.equal(call.store, false);
    assert.deepEqual(call.tools, []);
    assert.equal(call.input.includes(miniQuestion), false);
  }
});

test('Phase 16: Azərbaycan cavabı FAQ-dan dəyişmədən gəlir, kontekst və PII sərhədi qorunur', async t => {
  const { ai, calls } = setup(t);
  const first = await ai.answer('Tehsil nece ildi?');
  const followup = await ai.answer('Bəs qiyabi?', first.id);
  assert.equal(first.id, 'FAQ-076');
  assert.equal(followup.id, 'FAQ-102');
  assert.match(first.message, /təhsil|müddət|il/iu);
  assert.ok(first.source?.url.startsWith('https://www.pa.edu.az/'));
  const before = calls.length;
  const privateReply = await ai.answer('FİN kodum: ABC12DE, təhsil neçə ildir?');
  assert.equal(privateReply.kind, 'private');
  assert.equal(calls.length, before);
});

test('Phase 16: demo-safe riskli məzmunu AI sübutuna buraxmır', async t => {
  const { ai, calls } = setup(t, { demoSafe: true });
  const risky = await ai.answer('Tehsil nece ildi?');
  assert.equal(risky.kind, 'stale');
  assert.equal(risky.demoSafe, true);
  assert.equal(risky.mode, 'LOCAL_FAQ');
  assert.equal(calls.length, 0);
});

test('Phase 16: cache API çağırışını azaldır, admin yalnız faktiki aqreqat istifadəni göstərir', async t => {
  const { ai, calls } = setup(t);
  await ai.answer(miniQuestion);
  await ai.answer(miniQuestion);
  const admin = ai.admin();
  assert.equal(calls.length, 1);
  assert.equal(admin.provider, 'openai');
  assert.equal(admin.settings.miniModel, 'gpt-5.4-mini');
  assert.equal(admin.settings.mainModel, 'gpt-6.2-sol');
  assert.equal(admin.usage.all.calls, 1);
  assert.equal(admin.usage.all.inputTokens, 120);
  assert.equal(admin.usage.all.outputTokens, 12);
  assert.equal(admin.usage.modes.MINI_AI, 2);
  assert.equal(JSON.stringify(admin).includes('synthetic-phase16-key'), false);
});

test('Phase 16: API bağlantı xətası və etibarsız model çıxışı lokal FAQ-ya qayıdır', async t => {
  const offline = setup(t, { respond: () => { throw Object.assign(new Error('synthetic-secret'), { name: 'APIConnectionError' }); } });
  const fallback = await offline.ai.answer(miniQuestion);
  assert.equal(fallback.mode, 'LOCAL_FAQ');
  assert.equal(offline.calls.length, 2);
  assert.equal(offline.ai.admin().connection, 'unavailable');
  assert.equal(JSON.stringify(offline.ai.admin()).includes('synthetic-secret'), false);

  const invented = setup(t, { respond: () => ({
    ...output(1), output_text: JSON.stringify({ order: [0], label: false, review: false, answer: 'uydurma fakt' }),
  }) });
  const guarded = await invented.ai.answer(miniQuestion);
  assert.equal(guarded.mode, 'LOCAL_FAQ');
  assert.equal(guarded.message.includes('uydurma fakt'), false);
  assert.equal(invented.ai.admin().connection, 'response-schema-invalid');
});
