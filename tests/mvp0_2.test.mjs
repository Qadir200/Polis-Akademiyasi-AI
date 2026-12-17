import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { blockedEvidence, blockedInput } from '../src/answer-provider.mjs';
import { openFaqStore } from '../src/faq-store.mjs';
import { checkGrounded, missingNote, partlyMissing } from '../src/grounded-answer.mjs';
import { createHybridAI } from '../src/hybrid-ai.mjs';
import { createRagService } from '../src/rag-service.mjs';

const date = () => '2026-12-16';
const file = path => readFileSync(new URL(path, import.meta.url), 'utf8');

function setup(t, respond) {
  const store = openFaqStore({ memory: true });
  t.after(() => store.close());
  const local = createRagService(store, { date, mvp: true });
  const ai = createHybridAI(store, local, { date, env: { POLIS_AI_PROVIDER: 'gemini', POLIS_GEMINI_AUTHORIZED: '1' },
    provider: async payload => ({ status: 'completed', usage: { input_tokens: 700, output_tokens: 80 },
      output_text: JSON.stringify({ insufficient: false, ...respond(JSON.parse(payload.input).faqs) }) }) });
  ai.configure({ ...ai.admin().settings, enabled: true, answerMode: 'grounded' });
  const offered = question => local.plan(question, undefined, { candidates: true }).offered?.records.map(record => record.id) ?? [];
  return { ai, local, offered, faqs: store.snapshot().faqs };
}

test('Rəsmi əlaqə məlumatı FAQ-ı bloklamır, başqa nömrə və ünvan bloklayır', t => {
  const record = answer => ({ question: 'Əlaqə necədir?', answer });
  for (const text of ['Telefon: (+99412) 4543457 və (012) 554-99-84.', 'Faks: (+99412) 4541337.', 'E-poçt: policeacademy@pa.edu.az.']) {
    assert.equal(blockedEvidence(record(text)), false, text);
  }
  for (const text of ['Telefon: 050 123 45 67.', 'Telefon: (012) 454-34-57, 0501234567.', 'E-poçt: kimse@gmail.com',
    'E-poçt: xpoliceacademy@pa.edu.az', 'E-poçt: policeacademy@pa.edu.az.evil.com']) {
    assert.equal(blockedEvidence(record(text)), true, text);
  }
  const { faqs } = setup(t, () => ({}));
  for (const id of ['FAQ-210', 'FAQ-224']) assert.equal(blockedEvidence(faqs.find(row => row.id === id)), false, id);
});

test('İstifadəçi sualındakı şəxsi məlumat əvvəlki kimi bloklanır', () => {
  for (const text of ['Nömrəm 0501234567', 'Mənə yazın: kimse@gmail.com', 'policeacademy@pa.edu.az ünvanına yazdım', 'FİN 5ABC123']) {
    assert.ok(blockedInput(text), text);
  }
});

test('Validator rəsmi nömrəni qəbul, qeyddə olmayan nömrəni rədd edir', t => {
  const { faqs } = setup(t, () => ({}));
  const record = faqs.find(row => row.id === 'FAQ-210');
  const reply = answer => JSON.stringify({ answer, faq_ids: [record.id], insufficient: false, missing: '' });
  assert.deepEqual(checkGrounded(reply('Akademiyanın telefonu: (+99412) 4543457.'), [record]).ids, [record.id]);
  assert.deepEqual(checkGrounded(reply('Akademiyanın telefonu: (+99412) 4543458.'), [record]), { reason: 'number' });
});

test('Axtarış: rus bölməsi, rektor və ümumi sözlər', t => {
  const { local, offered } = setup(t, () => ({}));
  const id = question => { const result = local.answer(question); return result.id ?? result.kind; };
  for (const question of ['Rusca bölmə var?', 'Rus bölməsi var?', 'Dərslər rusca keçirilir?', 'Rus sektorunda təhsil almaq olar?', 'Rus dilində dərs var?']) {
    assert.equal(id(question), 'FAQ-112', question);
  }
  for (const question of ['İmtahanı rusca vermək olar?', 'Rus bölməsində oxumuşam, qəbul ola bilərəm?', 'Rus dili dərsi var?']) {
    assert.notEqual(id(question), 'FAQ-112', question);
  }
  assert.equal(id('Rektor kimdir?'), 'FAQ-015');
  assert.equal(id('Akademiyaya necə müraciət edim'), 'clarify');
  assert.ok(offered('Akademiyaya müraciəti necə edim').some(value => ['FAQ-223', 'FAQ-224', 'FAQ-225'].includes(value)));
  assert.ok(offered('Qiyabiyə kim müraciət edə bilər?').includes('FAQ-131'));
});

test('Cavabı olmayan hissə istifadəçinin öz sözü ilə göstərilir', () => {
  const question = 'Akademiya harda yerləşir, metro yaxındır?';
  assert.equal(missingNote('metro', question, 'Akademiya Şüvəlandadır.'), 'Metro barədə təsdiqlənmiş məlumat yoxdur.');
  assert.equal(missingNote('', question, 'Akademiya Şüvəlandadır.'), '');
  assert.equal(missingNote('metro', question, 'Metro haqqında məlumat var.'), '');
  assert.equal(missingNote('rektor', 'Rektor kimdir?', 'Akademiyanın rəisi polis general-mayorudur.'), '');
  for (const value of ['avtobus', 'metro https://evil.example', 'metro 12']) {
    assert.equal(missingNote(value, question, 'Akademiya Şüvəlandadır.'), partlyMissing, value);
  }
});

test('Çatışmayan hissə cavaba əlavə olunur, köhnə formatlı cavab da qəbul edilir', async t => {
  const question = 'Anonim müraciət yazsam, avtobusla gəlim?';
  for (const [missing, note] of [['avtobus', /\n\nAvtobus barədə təsdiqlənmiş məlumat yoxdur\.$/u], [undefined, null]]) {
    const { ai } = setup(t, faqs => ({ answer: faqs[0].answer, faq_ids: [faqs[0].id], missing }));
    const result = await ai.answer(question);
    assert.equal(result.kind, 'answer');
    note ? assert.match(result.message, note) : assert.doesNotMatch(result.message, /məlumat yoxdur/u);
  }
});

test('START-MVP.bat MVP rejimini və portu qurur, işləyən prosesi bağlamır', () => {
  const bat = file('../START-MVP.bat');
  assert.match(bat, /set "PORT=49213"/u);
  assert.match(bat, /set "POLIS_CONTENT_MODE=mvp"/u);
  assert.match(bat, /--env-file-if-exists=\.env/u);
  assert.doesNotMatch(bat, /\^\|/u); // a caret inside quotes breaks the port check
  assert.doesNotMatch(bat, /taskkill|Stop-Process/iu);
  assert.doesNotMatch(bat, /[^\x00-\x7f]/u);
  assert.match(file('../VERSION'), /^MVP-1\.3\.0\r?\n/u);
});
