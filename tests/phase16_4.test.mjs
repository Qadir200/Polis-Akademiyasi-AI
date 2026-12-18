import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openFaqStore } from '../src/faq-store.mjs';
import { checkGrounded, groundedInstruction } from '../src/grounded-answer.mjs';
import { createHybridAI } from '../src/hybrid-ai.mjs';
import { createRagService } from '../src/rag-service.mjs';
import { createWhatsappService } from '../src/whatsapp-service.mjs';

const date = () => '2026-12-16';
const usage = { input_tokens: 700, output_tokens: 80 };
const founded = 'Akademya ne vaxt yaradilib?';
const good = 'Polis Akademiyası 1921-ci ildə təsis olunub.';
const timeout = () => Object.assign(new Error('x'), { name: 'APIConnectionTimeoutError' });

function setup(t, respond) {
  const store = openFaqStore({ memory: true });
  t.after(() => store.close());
  const local = createRagService(store, { date, mvp: true });
  let now = Date.parse('2026-12-16T12:00:00Z'), calls = 0;
  const ai = createHybridAI(store, local, { date, clock: () => now, wait: async () => {},
    env: { POLIS_AI_PROVIDER: 'gemini', POLIS_GEMINI_AUTHORIZED: '1' },
    provider: async payload => {
      const { ms, error, answer } = respond(++calls, payload);
      now += ms;
      if (error) throw error;
      const ids = JSON.parse(payload.input).faqs.map(row => row.id);
      return { status: 'completed', usage, output_text: JSON.stringify({ answer, faq_ids: ids, insufficient: false }) };
    } });
  ai.configure({ ...ai.admin().settings, enabled: true, answerMode: 'grounded' });
  return { ai, local, store, count: () => calls };
}

test('Davam sualı: qiyabi əvvəlki mövzuya görə seçilir', t => {
  const { local } = setup(t);
  const id = (question, previous) => local.answer(question, previous).id;
  for (const previous of ['FAQ-034', 'FAQ-067', 'FAQ-089', 'FAQ-131']) assert.equal(id('Bəs qiyabi?', previous), 'FAQ-131', previous);
  for (const previous of [undefined, 'FAQ-076', 'FAQ-077', 'FAQ-102', 'FAQ-103', 'FAQ-209']) {
    assert.equal(id('Bəs qiyabi?', previous), 'FAQ-102', previous);
  }
  assert.equal(id('Qiyabi təhsil', undefined), 'FAQ-102');
  assert.equal(id('Bəs qiyabi neçə ildir?', 'FAQ-102'), 'FAQ-102');
  for (const previous of ['FAQ-076', 'FAQ-102', 'FAQ-103']) {
    assert.equal(id('Bəs əyani?', previous), 'FAQ-076');
    assert.equal(id('Bəs magistratura?', previous), 'FAQ-103');
  }
});

test('Davam sualı: simulyatorda ardıcıllıq düzgün işləyir', async t => {
  const { local, store } = setup(t);
  const service = createWhatsappService(store, { local, provider: local, env: {}, mvp: true });
  t.after(() => service.stop());
  const ask = async text => (await service.simulate('editor', { text })).text;
  await ask('Təhsil neçə ildir? Bəs qiyabi?');
  assert.match(await ask('Bəs qiyabi?'), /orta təhsillilər üçün 5 il/u);
  assert.match(await ask('Bəs magistratura?'), /magistr/iu);
  assert.match(await ask('Qəbul üçün yaş həddi nədir?'), /^Bu barədə hazırda dəqiq məlumatım yoxdur\. .*\(012\) 454-34-57\.$/u);
  assert.match(await ask('Bəs qiyabi?'), /yalnız polis əməkdaşları/u);
  assert.equal(local.answer('Qəbul üçün yaş həddi nədir? Bəs qiyabi?').id, 'FAQ-131');
});

test('Timeout: ikinci cəhd cavab verir, müddət model üzrə sayılır, sual saxlanmır', async t => {
  const { ai, store, count } = setup(t, call => call === 1 ? { ms: 10_000, error: timeout() } : { ms: call === 2 ? 2000 : 4000, answer: good });
  assert.equal((await ai.answer(founded)).message, good);
  assert.equal(count(), 2);
  await ai.answer('Akademiya hansi ilde tesis olunub?');
  const { latency, modes } = ai.admin().usage;
  assert.deepEqual(latency, [{ model: 'gemini-3.5-flash-lite', responses: 2, totalMs: 6000, maxMs: 4000, timeouts: 1 }]);
  assert.equal(modes.GROUNDED_ACCEPTED, 2);
  assert.equal(modes.GROUNDED_REJECTED_TIMEOUT, undefined);
  assert.deepEqual(store.aiUsage('2026-12-17').latency, []);
});

test('Timeout: iki cəhd də cavabsız qalanda FAQ mətni göstərilir', async t => {
  const { ai, local, count } = setup(t, () => ({ ms: 10_000, error: timeout() }));
  assert.equal((await ai.answer(founded)).message, local.answer(founded).message);
  assert.equal(count(), 2);
  const { latency, modes } = ai.admin().usage;
  assert.deepEqual([latency[0].responses, latency[0].timeouts, modes.GROUNDED_REJECTED_TIMEOUT], [0, 2, 1]);
});

test('Şərt sözü buraxılan cavab rədd olunur və FAQ mətni göstərilir', async t => {
  for (const word of [/"yalnız", "ayrılmadan" və ya "istisna"/u, /qısa davam sualında/u]) assert.match(groundedInstruction, word);
  const short = 'Qiyabi təhsil orta təhsillilər üçün 5 il, ali təhsillilər üçün 4 ildir.';
  const dropped = setup(t, () => ({ ms: 1000, answer: short }));
  const result = await dropped.ai.answer('Bəs qiyabi?', 'FAQ-076');
  assert.match(result.message, /praktiki işdən ayrılmadan/u);
  assert.equal(result.mode, 'LOCAL_FAQ');
  assert.equal(dropped.ai.admin().usage.modes.GROUNDED_REJECTED_CONDITION, 1);
  const kept = short + ' Təhsil praktiki işdən ayrılmadan təşkil olunur.';
  assert.equal((await setup(t, () => ({ ms: 1000, answer: kept })).ai.answer('Bəs qiyabi?', 'FAQ-076')).message, kept);

  const check = (source, answer) => checkGrounded(JSON.stringify({ answer, faq_ids: ['A'], insufficient: false }),
    [{ id: 'A', question: 'Sual?', answer: source }]).reason;
  assert.equal(check('Yalnız əməkdaşlar müraciət edir.', 'Əməkdaşlar müraciət edir.'), 'condition');
  assert.equal(check('Müraciəti yalnız əməkdaşlar edir.', 'YALNIZ əməkdaşlar müraciət edir.'), undefined);
  assert.equal(check('Hər kəs, istisna hallar xaric.', 'Hər kəs.'), 'condition');
  assert.equal(check('Hər kəs müraciət edir.', 'Hər kəs müraciət edir.'), undefined);
});
