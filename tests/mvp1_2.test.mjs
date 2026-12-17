import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openFaqStore } from '../src/faq-store.mjs';
import { createHybridAI } from '../src/hybrid-ai.mjs';
import { createRagService } from '../src/rag-service.mjs';
import { createWhatsappService } from '../src/whatsapp-service.mjs';

const date = () => '2026-12-16';
const bare = ['Akademiyaya necə müraciət edim', 'Necə müraciət edim?', 'Akademiyaya necə müraciət edə bilərəm?', 'Polis Akademiyasına necə müraciət etmək olar?',
  'Bəs necə müraciət edim?', 'Akademiyaya müraciət etmək istəyirəm', 'akademiyaya nece muraciet olunur', 'Müraciət necə edilir?'];

function setup(t, options = { mvp: true }) {
  const store = openFaqStore({ memory: true });
  t.after(() => store.close());
  return { store, local: createRagService(store, { date, ...options }) };
}

test('Dəqiqləşdirmə: ümumi müraciət sualına iki variant təklif olunur, hər variant öz FAQ-na gedir', t => {
  for (const options of [{ mvp: true }, { demoSafe: true }]) {
    const { local, store } = setup(t, options);
    for (const question of bare) {
      const result = local.answer(question);
      assert.equal(result.kind, 'clarify', question);
      assert.equal(result.id, undefined);
    }
    const [admission, written] = [...local.answer(bare[0]).message.matchAll(/“([^”]+)”/gu)].map(match => match[1]);
    assert.equal(local.answer(written).id, 'FAQ-224');
    assert.notEqual(local.answer(admission).kind, 'unavailable');
    // A clarifying question is not a gap in the FAQ.
    assert.ok(!JSON.stringify(store.requestStats()).includes('clarify'));
  }
});

test('Dəqiqləşdirmə: konkret suallar əvvəlki kimi qalır', t => {
  const { local } = setup(t);
  for (const question of ['Qiyabiyə necə müraciət edim?', 'Magistraturaya necə müraciət edə bilərəm?', 'Akademiyaya yazılı müraciəti necə göndərə bilərəm?',
    'Akademiyaya anonim müraciət edə bilərəm?', 'Hara müraciət edim?', 'Müraciətimə neçə günə cavab verilir?']) {
    assert.notEqual(local.answer(question).kind, 'clarify', question);
  }
});

test('Dəqiqləşdirmə: AI çağırılmır, çoxhissəli sualda digər hissə cavablanır', async t => {
  const { store, local } = setup(t);
  let calls = 0;
  const ai = createHybridAI(store, local, { date, env: { POLIS_AI_PROVIDER: 'gemini', POLIS_GEMINI_AUTHORIZED: '1' },
    provider: async () => { calls += 1; throw new Error('x'); } });
  ai.configure({ ...ai.admin().settings, enabled: true, answerMode: 'grounded' });
  assert.equal((await ai.answer(bare[0])).kind, 'clarify');
  const both = await ai.answer('Tehsil nece ildi? Necə müraciət edim?');
  assert.deepEqual(both.answers.map(item => item.kind), ['answer', 'clarify']);
  assert.equal(calls, 0);
});

test('Dəqiqləşdirmə: WhatsApp simulyatorunda eyni mətn çıxır', async t => {
  const { store, local } = setup(t);
  const service = createWhatsappService(store, { local, provider: local, env: {}, mvp: true });
  t.after(() => service.stop());
  const { text } = await service.simulate('editor', { text: bare[0] });
  assert.ok(text.endsWith(local.answer(bare[0]).message), text);
});
