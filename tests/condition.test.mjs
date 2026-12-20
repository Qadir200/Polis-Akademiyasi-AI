import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openFaqStore } from '../src/faq-store.mjs';
import { checkChat } from '../src/grounded-answer.mjs';
import { createHybridAI } from '../src/hybrid-ai.mjs';
import { createRagService } from '../src/rag-service.mjs';

const date = () => '2026-12-20';
const question = 'Qiyabi təhsildə təhsil müddəti neçə ildir?';
const short = 'Qiyabi təhsil orta təhsillilər üçün 5 il, ali təhsillilər üçün 4 ildir.';
const reply = (answer, ids = ['FAQ-102']) => ({ kind: 'faq', answer, faq_ids: ids, missing: '' });

function setup(t, respond) {
  const store = openFaqStore({ memory: true });
  t.after(() => store.close());
  const inputs = [];
  const ai = createHybridAI(store, createRagService(store, { date, mvp: true }), { date, wait: async () => {},
    env: { POLIS_AI_PROVIDER: 'gemini', POLIS_GEMINI_AUTHORIZED: '1' },
    provider: async payload => {
      inputs.push(JSON.parse(payload.input));
      return { status: 'completed', usage: { input_tokens: 700, output_tokens: 80 }, output_text: JSON.stringify(respond(inputs.length)) };
    } });
  ai.configure({ ...ai.admin().settings, enabled: true, answerMode: 'chat' });
  return { ai, inputs };
}

test('Şərt sözü çatmayanda təkrar sorğu AI-yə həmin sözü deyir', async t => {
  const { ai, inputs } = setup(t, call => reply(call === 1 ? short : short + ' Təhsil işdən ayrılmadan alınır.'));
  const result = await ai.answer(question);
  assert.equal(result.message, short + ' Təhsil işdən ayrılmadan alınır.');
  assert.equal(inputs.length, 2);
  assert.equal(inputs[0].missed, undefined);
  assert.deepEqual(inputs[1].missed, ['ayrılmadan']);
  assert.equal(ai.admin().usage.modes.CONDITION_ADDED, undefined);
});

test('İkinci cəhd də şərti yazmasa və ya alınmasa, FAQ-ın öz cümləsi əlavə olunur', async t => {
  const fail = status => { throw Object.assign(new Error('x'), { status }); };
  for (const second of [() => reply(short), () => fail(400), () => reply(short + ' Haqqı 99 manatdır.')]) {
    const { ai, inputs } = setup(t, call => call === 1 ? reply(short) : second());
    const result = await ai.answer(question);
    assert.equal(result.message, short + ' Qiyabi təhsil praktiki işdən ayrılmadan təhsil almaq üçün təşkil olunur.');
    assert.equal(result.id, 'FAQ-102');
    assert.equal(inputs.length, 2);
    const { modes } = ai.admin().usage;
    assert.equal(modes.CONDITION_ADDED, 1);
    assert.equal(modes.GROUNDED_REJECTED_CONDITION, undefined);
    assert.equal((await ai.answer(question)).message, result.message);
    assert.equal(inputs.length, 2);
  }
});

test('Uydurma fakt olanda və ya mətn çox uzananda cümlə əlavə olunmur', () => {
  const row = { id: 'A', question: 'Sual?', answer: 'Bəli. Təhsil 4 ildir. Yalnız əməkdaşlar üçündür. Forma verilir.' };
  const check = answer => checkChat(JSON.stringify(reply(answer, ['A'])), [row], [], 'sual');
  assert.equal(check('Təhsil 4 ildir').repaired.answer, 'Təhsil 4 ildir. Yalnız əməkdaşlar üçündür.');
  assert.deepEqual(check('Təhsil 7 ildir.'), { reason: check('Təhsil 7 ildir.').reason });
  assert.notEqual(check('Təhsil 7 ildir.').reason, 'condition');
  const long = check('Təhsil var. '.repeat(99));
  assert.equal(long.reason, 'condition');
  assert.equal(long.repaired, undefined);
});
