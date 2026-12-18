import assert from 'node:assert/strict';
import { test } from 'node:test';
import { renderAnswer } from '../src/whatsapp-service.mjs';

const source = { name: 'Polis Akademiyasının rəsmi saytı', url: 'https://www.pa.edu.az/', checked: '2026-12-10' };
const answer = (message, extra = {}) => ({ kind: 'answer', message, id: 'FAQ-001', year: null, source, ...extra });

test('Adi FAQ cavabında mənbə və yoxlama tarixi göstərilmir', () => {
  const text = renderAnswer(answer('Təhsil 4 ildir.'));
  assert.equal(text, 'Təhsil 4 ildir.');
});

test('Tədris ili yalnız cavabda yazılmayanda əlavə olunur', () => {
  assert.equal(renderAnswer(answer('2026/2027 tədris ili üçün qəbul açıqdır.', { year: '2026/2027' })),
    '2026/2027 tədris ili üçün qəbul açıqdır.');
  assert.match(renderAnswer(answer('Qəbul açıqdır.', { year: '2026/2027' })), /\n\nTədris ili: 2026\/2027$/u);
  // A date is not the academic year.
  assert.match(renderAnswer(answer('Son tarix 31.10.2026-dır.', { year: '2026/2027' })), /Tədris ili: 2026\/2027/u);
  assert.match(renderAnswer(answer('2026/2027 üçün.', { year: '2025/2026, 2026/2027' })), /Tədris ili: 2025\/2026$/u);
});

test('Cavab verilməyəndə və uzun cavabda mənbə və əlaqə qalır', () => {
  const withheld = renderAnswer({ kind: 'unavailable', message: 'Rəsmi mənbəyə baxın.', source,
    contact: { label: '(012) 454-34-57', source } });
  assert.match(withheld, /Mənbə: Polis Akademiyasının rəsmi saytı\nhttps:\/\/www\.pa\.edu\.az\/\nRəsmi əlaqə: \(012\) 454-34-57/u);
  const long = renderAnswer(answer('a'.repeat(3500), { year: '2026/2027' }));
  assert.match(long, /^Ətraflı cavab üçün aşağıdakı rəsmi mənbəyə baxın\.\n\nMənbə: .+\nTədris ili: 2026\/2027$/su);
});

test('İstənəndə mənbə göstərilir, yoxlama tarixi isə yox', () => {
  const text = renderAnswer(answer('Son mövzunun rəsmi mənbəyi:', { year: '2026/2027' }), { sources: true });
  assert.match(text, /Mənbə: .+\nhttps:\/\/www\.pa\.edu\.az\/\nTədris ili: 2026\/2027$/u);
  assert.doesNotMatch(text, /Bazadakı yoxlama/u);
});
