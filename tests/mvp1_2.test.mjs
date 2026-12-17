import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openFaqStore } from '../src/faq-store.mjs';
import { createHybridAI } from '../src/hybrid-ai.mjs';
import { createRagService } from '../src/rag-service.mjs';
import { labelAnswer } from '../src/whatsapp-menu.mjs';
import { createWhatsappService } from '../src/whatsapp-service.mjs';

const date = () => '2026-12-16';
const bare = ['Akademiyaya necə müraciət edim', 'Necə müraciət edim?', 'Akademiyaya necə müraciət edə bilərəm?', 'Polis Akademiyasına necə müraciət etmək olar?',
  'Bəs necə müraciət edim?', 'Akademiyaya müraciət etmək istəyirəm', 'akademiyaya nece muraciet olunur', 'Müraciət necə edilir?',
  'Necə müraciət etməliyəm?', 'Necə müraciət etməliyik?', 'Necə müraciət edə bilərik?', 'Necə müraciət etmək lazımdır?', 'Necə müraciət etmək lazım?', 'Necə müraciət etmək mümkündür?'];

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
    const written = [...local.answer(bare[0]).message.matchAll(/“([^”]+)”/gu)].at(-1)[1];
    assert.equal(local.answer(written).id, 'FAQ-224');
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

test('Dəqiqləşdirmə: qəbul variantı FAQ-031-in göstərilib-göstərilmədiyinə uyğundur', t => {
  const { store, local } = setup(t);
  // The seed's FAQ-031 belongs to a closed admission cycle, so it cannot be shown now.
  assert.notEqual(local.answer('Akademiyaya necə daxil olum?').kind, 'answer');
  const closed = local.answer(bare[0]).message;
  assert.match(closed, /hazırda aktual qəbul məlumatı yoxdur/u);
  assert.ok(closed.includes('https://www.pa.edu.az/?/az/announces/'));
  assert.ok(!closed.includes('“Akademiyaya necə daxil olum?”'));
  // Once an editor approves a current version, the option names the question that leads to it.
  const row = store.snapshot().faqs.find(item => item.id === 'FAQ-031');
  store.edit('FAQ-031', { ...row, admission_scope: 'cycle', valid_from: '2026-12-01', valid_through: '2027-03-01' });
  store.approve('FAQ-031');
  const open = local.answer(bare[0]).message;
  const admission = [...open.matchAll(/“([^”]+)”/gu)][0][1];
  assert.equal(admission, 'Akademiyaya necə daxil olum?');
  assert.ok(!open.includes('announces'));
  assert.equal(local.answer(admission).id, 'FAQ-031');
});

test('Dəqiqləşdirmə: əvvəlki mövzu qiyabi və ya qəbuldursa, birbaşa həmin mövzuya gedir', t => {
  const { local } = setup(t);
  const target = (question, previousId) => {
    const result = local.answer(question, previousId);
    return result.kind === 'clarify' ? 'clarify' : result.id ?? result.topicId;
  };
  for (const previousId of ['FAQ-102', 'FAQ-131']) {
    assert.equal(target('Bəs necə müraciət edim?', previousId), 'FAQ-082', previousId);
    assert.equal(target('Necə müraciət edə bilərəm?', previousId), 'FAQ-082', previousId);
  }
  assert.equal(target('Bəs necə müraciət edim?', 'FAQ-031'), 'FAQ-031');
  assert.equal(target('Necə müraciət edim?', 'FAQ-082'), 'FAQ-031');
  assert.equal(target('Bəs necə müraciət edim?', 'FAQ-015'), 'clarify');
  assert.equal(target('Bəs necə müraciət edim?'), 'clarify');
});

test('Dəqiqləşdirmə: keçmiş zaman və başqa formalar dəqiqləşdirmə almır', t => {
  const { local } = setup(t);
  for (const question of ['Müraciət etdim', 'Müraciət etmişəm', 'Akademiyaya müraciət etdim', 'Müraciət edirəm', 'Müraciət etdik']) {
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

test('WhatsApp: “Menyu” mövzu menyusunu açır', async t => {
  const { store, local } = setup(t);
  const service = createWhatsappService(store, { local, provider: local, env: {}, mvp: true });
  t.after(() => service.stop());
  for (const text of ['Menyu', 'menyu']) {
    const reply = await service.simulate('editor-' + text, { text });
    assert.match(reply.text, /Mövzu nömrəsini seçin/u, text);
    assert.equal(reply.outcome, 'navigation', text);
  }
});

test('WhatsApp: en/ru dilində cavab tapılmayanda düzgün mətn çıxır', () => {
  const contact = 'https://www.pa.edu.az/?/az/menu/contact/';
  for (const lang of ['en', 'ru']) {
    for (const kind of ['unavailable', 'stale', 'restricted']) {
      const text = labelAnswer(lang, 'x', kind);
      assert.match(text, lang === 'en' ? /No approved answer was found/u : /Подтверждённый ответ не найден/u, kind);
      assert.ok(text.endsWith(contact));
    }
    assert.match(labelAnswer(lang, 'x', 'private'), lang === 'en' ? /avoid sharing personal information/u : /персональные данные/u);
    const clarify = labelAnswer(lang, 'Hansı müraciəti?', 'clarify');
    assert.match(clarify, lang === 'en' ? /more specific/u : /уточните/u);
    assert.ok(clarify.endsWith('Hansı müraciəti?'));
    assert.ok(!/No approved answer|не найден/u.test(clarify));
  }
  assert.equal(labelAnswer('az', 'mətn', 'unavailable'), 'mətn');
});
