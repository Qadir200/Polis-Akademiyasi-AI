import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { openFaqStore } from '../src/faq-store.mjs';
import { createHybridAI } from '../src/hybrid-ai.mjs';
import { createRagService } from '../src/rag-service.mjs';

const date = () => '2026-12-16';
// The AI gets candidates for this question, but none is close enough to suggest to a person.
const missed = 'Geyim verirlər?';
const simple = 'Tehsil nece ildi?';
const server = () => { throw Object.assign(new Error('x'), { status: 503 }); };
const works = faqs => ({ answer: faqs[0].answer, faq_ids: [faqs[0].id], insufficient: false });

function setup(t, respond) {
  const store = openFaqStore({ memory: true });
  t.after(() => store.close());
  const local = createRagService(store, { date, mvp: true });
  const state = { now: 0, calls: 0, respond };
  const ai = createHybridAI(store, local, { date, clock: () => state.now, wait: async () => {},
    env: { POLIS_AI_PROVIDER: 'gemini', POLIS_GEMINI_AUTHORIZED: '1' },
    provider: async payload => {
      state.calls += 1;
      const output = await state.respond(JSON.parse(payload.input).faqs);
      return { status: 'completed', usage: { input_tokens: 700, output_tokens: 80 }, output_text: JSON.stringify(output) };
    } });
  ai.configure({ ...ai.admin().settings, enabled: true, answerMode: 'grounded' });
  return { ai, local, state };
}

test('AI fasiləsi: 3 ardıcıl xətadan sonra çağırış dayanır, 60 saniyədən sonra bir çağırışla yoxlanır', async t => {
  const { ai, state } = setup(t, server);
  await ai.answer(missed);
  assert.equal(state.calls, 2);
  assert.equal(ai.admin().connection, 'unavailable');
  // The third failure starts the pause, so this question gets no retry.
  await ai.answer(missed);
  assert.equal(state.calls, 3);
  assert.equal(ai.admin().connection, 'paused');
  state.now = 59_999;
  assert.match((await ai.answer(missed)).message, /Bir az sonra/u);
  assert.equal(state.calls, 3);
  state.now = 60_000;
  await ai.answer(missed);
  assert.equal(state.calls, 4);
  assert.equal(ai.admin().connection, 'paused');
  state.now = 120_000;
  state.respond = works;
  assert.equal((await ai.answer(missed)).kind, 'answer');
  assert.equal(ai.admin().connection, 'ready');
  // The count starts again after a success.
  state.respond = server;
  await ai.answer(simple);
  assert.equal(state.calls, 7);
  assert.equal(ai.admin().connection, 'unavailable');
});

test('AI fasiləsi: yoxlama çağırışı gedərkən başqa suallar gözləmir', async t => {
  const { ai, state } = setup(t, server);
  await ai.answer(missed);
  await ai.answer(missed);
  state.now = 60_000;
  let release;
  state.respond = async faqs => { await new Promise(resolve => { release = resolve; }); return works(faqs); };
  const probe = ai.answer(missed);
  assert.match((await ai.answer(missed)).message, /Bir az sonra/u);
  assert.equal(state.calls, 4);
  release();
  assert.equal((await probe).kind, 'answer');
});

test('AI fasiləsi: lokal cavab olduğu kimi qalır, parametrlər saxlananda fasilə bitir', async t => {
  const { ai, local, state } = setup(t, server);
  await ai.answer(missed);
  await ai.answer(missed);
  const reply = await ai.answer(simple);
  assert.equal(state.calls, 3);
  assert.equal(reply.message, local.answer(simple).message);
  // In a question with several parts only the unanswered part changes.
  const both = await ai.answer(simple + ' ' + missed);
  assert.equal(both.kind, 'multiple');
  assert.equal(both.answers[0].kind, 'answer');
  assert.match(both.answers[1].message, /Bir az sonra/u);
  ai.configure(ai.admin().settings);
  assert.equal(ai.admin().connection, 'unverified');
  state.respond = works;
  assert.equal((await ai.answer(missed)).kind, 'answer');
});

test('AI fasiləsi: açar xətası öz statusunu saxlayır və fasilə yaratmır', async t => {
  const { ai, state } = setup(t, () => { throw Object.assign(new Error('x'), { status: 401 }); });
  for (let i = 0; i < 4; i += 1) await ai.answer(missed);
  assert.equal(state.calls, 4);
  assert.equal(ai.admin().connection, 'key-rejected');
  assert.match(readFileSync(new URL('../public/admin.js', import.meta.url), 'utf8'), /paused: '/u);
});
