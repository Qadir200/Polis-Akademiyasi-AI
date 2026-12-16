import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { contentMode, contentPolicy, publicationState } from '../src/faq-repository.mjs';
import { openFaqStore } from '../src/faq-store.mjs';
import { validateProductionConfig } from '../src/production-config.mjs';
import { createRagService } from '../src/rag-service.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
function setup(t, options = { mvp: true }, today = '2026-12-16') {
  const store = openFaqStore({ memory: true });
  t.after(() => store.close());
  const rows = new Map(store.snapshot().faqs.map(row => [row.id, row]));
  return { store, rows, rag: createRagService(store, { date: () => today, ...options }) };
}
const base = { status: 'published', confidence: 'verified', source_name: 'Mənbə', source_url: 'https://www.pa.edu.az/',
  last_verified: '2026-12-10', category_code: 'A', academic_year: null };

test('Məzmun rejimi: standart demo, köhnə parametr işləyir, yanlış dəyər rədd edilir', () => {
  assert.equal(contentMode({}), 'demo');
  assert.equal(contentMode({ POLIS_DEMO_SAFE_CONTENT: '0' }), 'standard');
  assert.equal(contentMode({ POLIS_CONTENT_MODE: 'demo', POLIS_DEMO_SAFE_CONTENT: '0' }), 'demo');
  assert.equal(contentMode({ POLIS_CONTENT_MODE: 'mvp' }), 'mvp');
  assert.throws(() => contentMode({ POLIS_CONTENT_MODE: 'production' }));
  assert.throws(() => validateProductionConfig({ POLIS_CONTENT_MODE: 'x' }, 'app'), /POLIS_CONTENT_MODE/u);
  const server = spawnSync(process.execPath, ['src/server.mjs'], { cwd: root, encoding: 'utf8', timeout: 10000,
    env: { ...process.env, PORT: '0', POLIS_FAQ_STORE: 'memory', POLIS_CONTENT_MODE: 'yanlis' } });
  assert.equal(server.status, 1);
  assert.match(server.stderr, /POLIS_CONTENT_MODE/u);
});

test('MVP: cari təsdiqli qeyd görünür, demo-da gizli qalır', t => {
  const question = 'Tehsil nece ildi?';
  const { rag, rows } = setup(t);
  const result = rag.answer(question);
  assert.equal(result.kind, 'answer');
  assert.equal(result.message, rows.get('FAQ-076').answer);
  assert.equal(rag.plan(question).apiEligible, true);
  assert.equal(setup(t, { demoSafe: true }).rag.answer(question).demoSafe, true);
});

test('MVP: təsdiqlənməmiş qeydin mətni göstərilmir və AI-a getmir, rəsmi mənbə verilir', t => {
  const { rag, rows } = setup(t);
  const hidden = [...rows.values()].filter(row => ['needs_review', 'published'].includes(row.status) && row.confidence !== 'verified');
  assert.ok(hidden.length > 0);
  for (const row of hidden) {
    const plan = rag.plan(row.question);
    const [result] = plan.answers;
    assert.notEqual(result.kind, 'answer', row.id);
    assert.equal(JSON.stringify(result).includes(JSON.stringify(row.answer).slice(1, -1)), false, row.id);
    assert.equal(plan.evidence.length, 0);
    if (result.kind === 'unavailable') assert.equal(result.source.url, row.source_url, row.id);
  }
});

test('MVP: müddəti keçmiş qəbul elanlara yönləndirilir, ID ilə bloklanan qeyd gizli qalır', t => {
  const { rag, rows } = setup(t);
  const stale = [...rows.values()].find(row => publicationState(row, '2026-12-16', { mvp: true }) === 'stale' && row.academic_year);
  const result = rag.answer(stale.question);
  assert.equal(result.kind, 'stale');
  assert.match(result.source.url, /announces/u);
  const held = rag.answer(rows.get('FAQ-166').alternative_questions[1]);
  assert.equal(held.kind, 'unavailable');
  assert.equal(held.source, undefined);
});

test('MVP: 365 gün və 1 sentyabr keçidi', t => {
  const state = (row, today, mvp = true) => publicationState({ ...base, id: 'FAQ-900', ...row }, today, { mvp });
  assert.equal(contentPolicy.maxVerifiedAgeDays, 365);
  assert.equal(state({}, '2027-12-10'), 'public');
  assert.equal(state({}, '2027-12-11'), 'stale');
  assert.equal(state({}, '2027-12-11', false), 'public');
  assert.equal(state({ academic_year: '2026/2027' }, '2027-08-31'), 'public');
  assert.equal(state({ academic_year: '2026/2027' }, '2027-09-01'), 'stale');
  const { rag, rows } = setup(t, { mvp: true }, '2027-12-11');
  const result = rag.answer(rows.get('FAQ-001').question);
  assert.equal(result.kind, 'stale');
  assert.equal(result.source.url, rows.get('FAQ-001').source_url);
});

test('MVP: bloklanan qeyd yalnız redaktə və təsdiqdən sonra açılır', t => {
  const { store, rows } = setup(t);
  const state = mvp => publicationState(store.snapshot().faqs.find(row => row.id === 'FAQ-142'), '2026-12-16', { mvp });
  assert.equal(state(true), 'withheld');
  store.edit('FAQ-142', { ...rows.get('FAQ-142'), admission_scope: 'general' });
  assert.equal(state(true), 'withheld');
  store.approve('FAQ-142');
  assert.equal(state(true), 'public');
  assert.equal(state(false), 'withheld');
});

test('Yoxlama Excel-i: riskli qeydlər əvvəldə, baza dəyişmir, fayl üzərinə yazılmır', t => {
  const directory = mkdtempSync(join(tmpdir(), 'polis-review-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const env = { ...process.env, POLIS_DATA_DIR: directory };
  const store = openFaqStore({ memory: true, env });
  const database = join(directory, 'faq-local.sqlite');
  try { renameSync(join(directory, store.backup()), database); } finally { store.close(); }
  const hash = () => createHash('sha256').update(readFileSync(database)).digest('hex');
  const before = hash();
  const target = join(directory, 'review.xlsx');
  const run = () => spawnSync(process.execPath, [join(root, 'scripts', 'export-review.mjs'), target], { env, encoding: 'utf8' });
  const first = run();
  assert.equal(first.status, 0, first.stderr);
  const summary = JSON.parse(first.stdout);
  assert.equal(summary.total, 241);
  assert.equal(summary.risky, 129);
  assert.equal(hash(), before);
  const content = readFileSync(target);
  assert.notEqual(run().status, 0);
  assert.deepEqual(readFileSync(target), content);
  const sheet = spawnSync('python', ['-I', '-c', `
import sys, zipfile, xml.etree.ElementTree as E
z = zipfile.ZipFile(sys.argv[1]); n = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
[E.fromstring(z.read(x)) for x in z.namelist()]
rows = E.fromstring(z.read("xl/worksheets/sheet1.xml")).findall("m:sheetData/m:row", n)
r = ["".join(t.text or "" for t in row.findall("m:c", n)[1].findall(".//m:t", n)) for row in rows]
sys.stdout.buffer.write((",".join(r[:1] + [str(r.index("Xeyr")), str(len(r)), str("Bəli" in r[r.index("Xeyr"):])])).encode())
`, target], { encoding: 'utf8' });
  assert.equal(sheet.stdout, 'Riskli,130,242,False', sheet.stderr);
});
