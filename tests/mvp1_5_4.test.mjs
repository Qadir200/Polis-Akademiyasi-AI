import assert from 'node:assert/strict';
import { test } from 'node:test';
import { heldMessage } from '../src/answer-provider.mjs';
import { openFaqStore } from '../src/faq-store.mjs';
import { createHybridAI } from '../src/hybrid-ai.mjs';
import { createRagService } from '../src/rag-service.mjs';
import { createWhatsappService, renderAnswer } from '../src/whatsapp-service.mjs';

const date = () => '2026-12-17';
// An admission record of a closed cycle: held in MVP, its text is never shown or sent.
const heldQuestion = 'Qəbul üçün yaş həddi nədir?';

function setup(t, { choose, respond = ({ faqs }) => ({ kind: 'faq', answer: faqs[0].answer, faq_ids: [faqs[0].id], missing: '' }), enabled = true } = {}) {
  const store = openFaqStore({ memory: true });
  t.after(() => store.close());
  const local = createRagService(store, { date, mvp: true });
  const calls = [], choices = [], payloads = [];
  const ai = createHybridAI(store, local, { date, wait: async () => {}, env: { POLIS_AI_PROVIDER: 'gemini', POLIS_GEMINI_AUTHORIZED: '1' },
    provider: async payload => {
      payloads.push(JSON.stringify(payload));
      const input = JSON.parse(payload.input);
      if (input.list) {
        choices.push(input);
        if (!choose) throw Object.assign(new Error('x'), { status: 400 });
        return { status: 'completed', usage: { input_tokens: 3000, output_tokens: 20 }, output_text: JSON.stringify(choose(input)) };
      }
      calls.push(input);
      return { status: 'completed', usage: { input_tokens: 700, output_tokens: 80 }, output_text: JSON.stringify(respond(input)) };
    } });
  ai.configure({ ...ai.admin().settings, enabled, answerMode: 'chat' });
  const heldId = local.answer(heldQuestion).topicId;
  const held = store.snapshot().faqs.find(row => row.id === heldId);
  return { ai, calls, choices, payloads, local, store, held };
}

test('Gizli FAQ: mesaj insani mətndir, sənəd adı və link yoxdur', t => {
  const { local, held } = setup(t);
  assert.match(heldMessage, /^Bu barədə hazırda dəqiq məlumatım yoxdur\. Ətraflı öyrənmək üçün Akademiyaya zəng edə bilərsiniz: \(012\) 454-34-57\.$/u);
  const reply = local.answer(heldQuestion);
  assert.equal(reply.message, heldMessage);
  assert.equal(reply.held, true);
  assert.equal(reply.contact, undefined);
  // The topic stays for a follow-up question.
  assert.equal(reply.topicId, held.id);
  assert.equal(renderAnswer(reply), heldMessage);
});

test('Gizli FAQ: AI yalnız açıq FAQ-lar arasında axtarır və tapdığından cavab yazır', async t => {
  let picked;
  const { ai, calls, choices, payloads, held } = setup(t, { choose: ({ list }) => {
    picked = list.split('\n')[0].split(' ')[0];
    return { ids: [picked] };
  } });
  const reply = await ai.answer(heldQuestion);
  assert.equal(choices.length, 1);
  assert.equal(calls.length, 1);
  assert.equal(reply.kind, 'answer');
  assert.equal(reply.id, 'FAQ-' + picked);
  assert.notEqual(reply.id, held.id);
  // Neither the held record's text nor its question reaches the AI.
  assert.equal(choices[0].list.split('\n').some(line => line.startsWith(held.id.slice(4) + ' ')), false);
  assert.equal(calls[0].faqs.some(row => row.id === held.id), false);
  assert.equal(payloads.some(payload => payload.includes(held.answer.slice(0, 60))), false);
});

test('Gizli FAQ: uyğun açıq FAQ yoxdursa, ikinci çağırış olmadan telefonlu mətn', async t => {
  const { ai, calls, choices } = setup(t, { choose: () => ({ ids: [] }) });
  const reply = await ai.answer(heldQuestion);
  assert.equal(choices.length, 1);
  assert.equal(calls.length, 0);
  assert.equal(reply.message, heldMessage);
  assert.equal(renderAnswer(reply), heldMessage);
});

test('Gizli FAQ: AI "məlumat yoxdur" desə də eyni mətn göstərilir', async t => {
  const { ai } = setup(t, { choose: ({ list }) => ({ ids: [list.split(' ')[0]] }),
    respond: () => ({ kind: 'unknown', answer: 'Bu barədə məlumat tapa bilmədim.', faq_ids: [], missing: '' }) });
  assert.equal((await ai.answer(heldQuestion)).message, heldMessage);
});

test('Gizli FAQ: AI xəta verəndə və söndürüləndə də eyni mətn', async t => {
  const failing = setup(t);
  assert.equal((await failing.ai.answer(heldQuestion)).message, heldMessage);
  assert.equal(failing.calls.length, 0);
  const off = setup(t, { enabled: false });
  assert.equal((await off.ai.answer(heldQuestion)).message, heldMessage);
  assert.equal(off.choices.length + off.calls.length, 0);
});

test('Mənbə: istənəndə link verilir, həm veb çatda, həm WhatsApp-da', async t => {
  const { ai, local, store, held } = setup(t, { enabled: false });
  const web = await ai.answer('Mənbə?', held.id);
  assert.equal(web.showSource, true);
  assert.equal(web.topicId, held.id);
  // A closed admission cycle points to the announcements, not to the old record's page.
  assert.equal(web.source.url, 'https://www.pa.edu.az/?/az/announces/');
  assert.match(renderAnswer(web), /^Son mövzunun rəsmi mənbəyi:\n\nMənbə: .+\nhttps:/su);
  assert.equal((await ai.answer('link')).kind, 'talk');
  // A long legal title is cut at a word.
  assert.match(renderAnswer({ ...web, source: { name: 'Söz '.repeat(40).trim(), url: 'https://www.pa.edu.az/' } }), /Mənbə: (?:Söz )+?Söz…\n/u);

  const service = createWhatsappService(store, { local, provider: ai, env: {}, mvp: true });
  t.after(() => service.stop());
  const first = await service.simulate('editor', { text: heldQuestion });
  assert.doesNotMatch(first.text, /Mənbə:|Rəsmi əlaqə:|e-qanun/u);
  assert.match(first.text, /\(012\) 454-34-57\./u);
  assert.match((await service.simulate('editor', { text: 'mənbə' })).text, /Mənbə: .+\nhttps:/su);
});

test('Bütün "məlumat yoxdur" cavabları eynidir: telefonlu qısa mətn, blok və link yoxdur', async t => {
  const question = 'Akademiyanın yanında metro stansiyası varmı?';
  const { ai, local, store, calls } = setup(t, { choose: () => ({ ids: [] }),
    respond: () => ({ kind: 'unknown', answer: 'Təəssüf ki, bu barədə məlumatım yoxdur.', faq_ids: [], missing: '' }) });
  const plain = local.answer('Kosmosa uçuş proqramı varmı?');
  assert.equal(plain.message, heldMessage);
  assert.equal(plain.contact, undefined);
  assert.equal(renderAnswer(plain), heldMessage);
  const reply = await ai.answer(question);
  assert.equal(calls.length, 1);
  assert.equal(reply.message, heldMessage);
  assert.equal(reply.contact, undefined);
  assert.equal(renderAnswer(reply), heldMessage);
  const service = createWhatsappService(store, { local, provider: ai, env: {}, mvp: true });
  t.after(() => service.stop());
  const text = (await service.simulate('editor', { text: question })).text;
  assert.doesNotMatch(text, /Rəsmi əlaqə|https:|Təəssüf/u);
  assert.match(text, /\(012\) 454-34-57\.$/u);
});
