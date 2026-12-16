// Usage: node scripts/export-review.mjs <new-file.xlsx>
// Reads the FAQ database without changing it and writes the Academy review sheet. Never overwrites a file.
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { localDbFile } from '../src/faq-db-paths.mjs';
import { bakuDate, contentPolicy, publicationState } from '../src/faq-repository.mjs';

const target = process.argv[2];
if (!target?.endsWith('.xlsx')) throw new Error('Yeni .xlsx faylının yolunu göstərin.');
const database = new DatabaseSync(localDbFile('faq-local.sqlite'), { readOnly: true });
let faqs;
try { faqs = database.prepare('SELECT body FROM faq ORDER BY id').all().map(row => JSON.parse(row.body)); }
finally { database.close(); }

const today = bakuDate();
const year = contentPolicy.academicYear;
function describe(row) {
  const state = publicationState(row, today, { mvp: true });
  const reasons = [
    row.status === 'needs_review' && 'Təsdiqlənməyib',
    row.confidence === 'partially_verified' && 'Qismən təsdiqlənib',
    contentPolicy.withheld.includes(row.id) && 'Kodda bloklanıb',
    row.academic_year && 'Tədris ilinə bağlıdır' + (state === 'stale' ? ', müddəti keçib' : ''),
    !row.academic_year && row.answer.includes(year) && 'Mətndə ' + year + ' var, il sahəsi boşdur',
  ].filter(Boolean);
  return { ...row, risk: reasons.length ? 'Bəli' : 'Xeyr', reason: reasons.join('; ') || 'Yekun təsdiq',
    mvp: state === 'public' ? 'Görünür' : contentPolicy.withheld.includes(row.id) ? 'Gizli' : 'Yönləndirmə' };
}
const rows = faqs.filter(row => row.status !== 'archived').map(describe)
  .sort((a, b) => Number(b.risk === 'Bəli') - Number(a.risk === 'Bəli'));
const excel = spawnSync('python', ['-I', '-B', fileURLToPath(new URL('faq_excel.py', import.meta.url)), 'review'],
  { input: JSON.stringify(rows), maxBuffer: 10_000_000, windowsHide: true });
if (excel.status !== 0) throw new Error('Excel faylı yaradılmadı (python əmri tələb olunur).');
writeFileSync(target, excel.stdout, { flag: 'wx' });
console.log(JSON.stringify({ file: target, total: rows.length, risky: rows.filter(row => row.risk === 'Bəli').length,
  visible: rows.filter(row => row.mvp === 'Görünür').length }));
