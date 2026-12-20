import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openFaqStore } from '../src/faq-store.mjs';
import { createGeminiProvider } from '../src/gemini-provider.mjs';
import { createHybridAI } from '../src/hybrid-ai.mjs';
import { createRagService, readModelConfig } from '../src/rag-service.mjs';

const date = () => '2026-12-20';
const talk = { kind: 'talk', answer: 'Salam! Sizə necə kömək edə bilərəm?', faq_ids: [], missing: '' };
const limit = extra => Object.assign(new Error('x'), { status: 429, ...extra });
const tick = () => new Promise(resolve => setImmediate(resolve));

// A courtesy message makes exactly one call, so the calls are easy to count.
function setup(t, respond, { perMinute = 20, patienceMs } = {}) {
  const store = openFaqStore({ memory: true });
  t.after(() => store.close());
  const state = { now: 120_000, calls: [], waits: [], active: 0, peak: 0, respond };
  const ai = createHybridAI(store, createRagService(store, { date, mvp: true }), {
    config: { ...readModelConfig(), maxApiAttemptsPerMinute: perMinute }, date, patienceMs,
    clock: () => state.now, wait: async ms => { state.waits.push(ms); state.now += ms; },
    env: { POLIS_AI_PROVIDER: 'gemini', POLIS_GEMINI_AUTHORIZED: '1' },
    provider: async () => {
      state.calls.push(state.now);
      state.active += 1;
      state.peak = Math.max(state.peak, state.active);
      try {
        const output = await state.respond(state.calls.length);
        return { status: 'completed', usage: { input_tokens: 700, output_tokens: 20 }, output_text: JSON.stringify(output) };
      } finally { state.active -= 1; }
    },
  });
  ai.configure({ ...ai.admin().settings, enabled: true, answerMode: 'chat' });
  return { ai, state };
}

test('429: provayderin dediyi qədər gözləyib cavab verir, müddət yoxdursa 5 saniyə', async t => {
  for (const [extra, ms] of [[{ retryAfterMs: 7000 }, 7000], [{}, 5000]]) {
    const { ai, state } = setup(t, n => { if (n === 1) throw limit(extra); return talk; });
    assert.equal((await ai.answer('salam')).kind, 'talk');
    assert.deepEqual(state.waits, [ms]);
    assert.deepEqual(state.calls, [120_000, 120_000 + ms]);
  }
});

test('429: gözləmə 15 saniyədən uzundursa, ehtiyat cavab dərhal gəlir və limit bitənə qədər çağırış olmur', async t => {
  const { ai, state } = setup(t, n => { if (n === 1) throw limit({ retryAfterMs: 40_000 }); return talk; });
  assert.match((await ai.answer('salam')).message, /Bir az sonra/u);
  assert.match((await ai.answer('salam')).message, /Bir az sonra/u);
  assert.equal(state.calls.length, 1);
  assert.deepEqual(state.waits, []);
  state.now += 40_000;
  assert.equal((await ai.answer('salam')).kind, 'talk');
});

test('429: bir sual cəmi 15 saniyədən çox gözləmir və 60 saniyəlik fasilə başlamır', async t => {
  const { ai, state } = setup(t, () => { throw limit(); });
  for (let i = 0; i < 5; i += 1) {
    const before = state.now;
    await ai.answer('Geyim verirlər?');
    assert.ok(state.now - before <= 15_000);
  }
  assert.ok(state.calls.length > 6);
  assert.equal(ai.admin().connection, 'provider-rate-limited');
  state.respond = () => talk;
  state.now += 5000;
  assert.equal((await ai.answer('salam')).kind, 'talk');
});

test('429: günlük kvota bitəndə təkrar cəhd olmur', async t => {
  const { ai, state } = setup(t, () => { throw limit({ code: 'insufficient_quota' }); });
  assert.match((await ai.answer('salam')).message, /Bir az sonra/u);
  assert.equal(state.calls.length, 1);
  assert.equal(ai.admin().connection, 'quota-exhausted');
});

test('Öz dəqiqəlik limitimiz: yaxındırsa növbəti dəqiqəni gözləyir, uzaqdırsa ehtiyat cavab verir', async t => {
  const { ai, state } = setup(t, () => talk, { perMinute: 1 });
  await ai.answer('salam');
  assert.match((await ai.answer('salam')).message, /Bir az sonra/u);
  assert.equal(state.calls.length, 1);
  state.now = 170_000;
  assert.equal((await ai.answer('salam')).kind, 'talk');
  assert.deepEqual(state.waits, [10_000]);
});

test('Növbə: eyni anda 10 sualda ən çox 2 çağırış gedir, biri 429 alsa da hamı cavab alır', async t => {
  const { ai, state } = setup(t, async n => { await tick(); if (n === 3) throw limit({ retryAfterMs: 4000 }); return talk; });
  const replies = await Promise.all(Array.from({ length: 10 }, () => ai.answer('salam')));
  assert.deepEqual(replies.map(reply => reply.kind), Array(10).fill('talk'));
  assert.equal(state.peak, 2);
  assert.equal(state.calls.length, 11);
});

test('Növbə: vaxtı bitən sual ehtiyat cavab alır, yer itmir', async t => {
  const release = [];
  const { ai, state } = setup(t, () => new Promise(resolve => release.push(() => resolve(talk))), { patienceMs: 20 });
  const first = [ai.answer('salam'), ai.answer('salam')];
  assert.match((await ai.answer('salam')).message, /Bir az sonra/u);
  assert.equal(state.calls.length, 2);
  release.forEach(done => done());
  for (const reply of await Promise.all(first)) assert.equal(reply.kind, 'talk');
  state.respond = async () => { await tick(); return talk; };
  const again = await Promise.all([ai.answer('salam'), ai.answer('salam')]);
  assert.deepEqual(again.map(reply => reply.kind), ['talk', 'talk']);
});

test('Gemini adapteri: 429-dan gözləmə müddətini və günlük kvotanı oxuyur', async () => {
  const payload = { model: 'gemini-3.5-flash-lite', text: { format: {} }, reasoning: {} };
  const failure = async details => {
    const request = createGeminiProvider('synthetic', async () => ({ ok: false, status: 429, json: async () => ({ error: { details } }) }));
    return request(payload).then(() => assert.fail(), error => error);
  };
  const minute = await failure([{ violations: [{ quotaId: 'GenerateRequestsPerMinutePerProjectPerModel' }] }, { retryDelay: '34.07s' }]);
  assert.deepEqual([minute.status, minute.retryAfterMs, minute.code], [429, 34_070, undefined]);
  const day = await failure([{ violations: [{ quotaId: 'GenerateRequestsPerDayPerProjectPerModel' }] }, { retryDelay: '3s' }]);
  assert.deepEqual([day.code, day.retryAfterMs], ['insufficient_quota', undefined]);
  for (const details of [undefined, 'x', [null, { retryDelay: 5 }]]) {
    const plain = await failure(details);
    assert.deepEqual([plain.status, plain.retryAfterMs, plain.code], [429, undefined, undefined]);
  }
});
