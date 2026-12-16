import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { unlinkSync } from 'node:fs';
import { test } from 'node:test';
import { openFaqStore } from '../src/faq-store.mjs';
import { restoreFaqBackup } from '../src/faq-restore.mjs';
import { localDbFile } from '../src/faq-db-paths.mjs';
import { createRagService, readModelConfig } from '../src/rag-service.mjs';
import { createHybridAI } from '../src/hybrid-ai.mjs';
import { createAdminAuth, hashPassword } from '../src/admin-auth.mjs';

const day = () => '2026-12-10';

test('Admin girişində səhv şifrələr sessiya yaratmır və müvəqqəti limitə düşür', async () => {
  const hash = await hashPassword('synthetic-valid-test-value');
  const auth = createAdminAuth({ account: () => hash });
  const cookies = [];
  const response = { setHeader: (_key, value) => cookies.push(value) };
  const request = { headers: {} };
  for (let attempt = 0; attempt < 5; attempt += 1) {
    assert.equal(await auth.login(request, response, 'test-admin', 'synthetic-invalid-test-value'), 401);
  }
  assert.equal(await auth.login(request, response, 'test-admin', 'synthetic-valid-test-value'), 429);
  assert.equal(auth.username(request), undefined);
  assert.equal(cookies.length, 0);
});

test('Ehtiyat nüsxədən müstəqil bərpa, məzmun, audit və təhlükəsiz parametrlər', t => {
  const source = openFaqStore({ memory: true });
  t.after(() => source.close());
  const record = source.snapshot().faqs.find(row => row.id === 'FAQ-001');
  source.edit(record.id, { ...record, admission_scope: 'general', notes: 'Bərpa üçün sintetik yoxlama qeydi' });
  source.approve(record.id);
  source.saveAiSettings({ ...readModelConfig().defaults, enabled: true });
  source.saveAiSettings({ enabled: true }, 'gemini');
  source.saveWhatsappSettings(true, 'real');
  const backup = source.backup();
  t.after(() => unlinkSync(localDbFile(backup)));
  source.archive(record.id);
  assert.throws(() => restoreFaqBackup('faq-local.sqlite'));
  assert.throws(() => openFaqStore({ restored: backup }));
  const run = spawnSync(process.execPath, ['src/faq-restore.mjs', backup], { cwd: new URL('../', import.meta.url), encoding: 'utf8' });
  assert.equal(run.status, 0);
  const filename = run.stdout.trim();
  assert.match(filename, /^faq-restored-\d{4}-\d{2}-\d{2}-[a-f0-9-]{36}\.sqlite$/u);
  t.after(() => unlinkSync(localDbFile(filename)));
  const stats = spawnSync(process.execPath, ['src/faq-admin.mjs', 'stats'], {
    cwd: new URL('../', import.meta.url), encoding: 'utf8', env: { ...process.env, POLIS_FAQ_RESTORE_FILE: filename },
  });
  assert.equal(stats.status, 0);
  assert.equal(JSON.parse(stats.stdout).total, 245);
  const restored = openFaqStore({ restored: filename });
  try {
    const snapshot = restored.snapshot();
    assert.equal(snapshot.faqs.length, 245);
    assert.equal(snapshot.revision, 3);
    assert.equal(snapshot.faqs.find(row => row.id === record.id).notes, 'Bərpa üçün sintetik yoxlama qeydi');
    assert.equal(createRagService(restored, { date: day }).answer(record.question).id, record.id);
    assert.equal(source.snapshot().faqs.find(row => row.id === record.id).status, 'archived');
    assert.equal(source.aiSettings().enabled, true);
    assert.equal(restored.aiSettings().enabled, false);
    assert.equal(restored.aiSettings('gemini').enabled, false);
    assert.deepEqual(restored.whatsappSettings(), { enabled: false, mode: 'real' });
    assert.deepEqual(restored.history().map(event => event.action), ['approve', 'edit']);
    restored.archive(record.id);
    assert.equal(restored.revision(), 4);
  } finally { restored.close(); }
});

test('Köhnə xərc konfiqurasiyası ilə API ehtiyatı ayrıla bilmir', t => {
  const store = openFaqStore({ memory: true });
  t.after(() => store.close());
  const settings = { ...readModelConfig().defaults, enabled: true };
  store.saveAiSettings(settings);
  assert.ok(store.reserveAi(day(), 7, 10, 12, JSON.stringify(settings)));
  assert.equal(store.reserveAi(day(), 4, 10, 12, JSON.stringify(settings)), false);
  assert.ok(store.reserveAi('2026-12-11', 5, 10, 12, JSON.stringify(settings)));
  assert.equal(store.reserveAi('2026-12-12', 1, 10, 12, JSON.stringify(settings)), false);
  store.saveAiSettings({ ...settings, enabled: false });
  assert.equal(store.reserveAi('2027-01-01', 7, 10, 12, JSON.stringify(settings)), false);
  assert.equal(store.aiUsage(day()).all.calls, 2);
});

test('Azərbaycan dilində keyfiyyət, köhnə və təsdiqsiz cavablar', async t => {
  const store = openFaqStore({ memory: true });
  t.after(() => store.close());
  const local = createRagService(store, { date: day });
  const service = createHybridAI(store, local, { date: day, env: {} });
  const record = store.snapshot().faqs.find(row => row.id === 'FAQ-076');
  const official = await service.answer(record.question);
  const typo = await service.answer('Tehsil nece ildi?');
  assert.equal(official.id, 'FAQ-076');
  assert.equal(typo.message, official.message);
  assert.match(official.source.url, /^https:\/\/www\.pa\.edu\.az\//u);
  assert.equal((await service.answer('Bəs qiyabi?', typo.id)).id, 'FAQ-102');
  assert.deepEqual((await service.answer('Tehsil nece ildi? Bəs qiyabi?')).answers.map(item => item.id), ['FAQ-076', 'FAQ-102']);
  const cases = [
    ['2024/2025-ci tədris ilində qəbul necə idi?', 'stale'],
    ['Nece bal lazimdi?', 'unavailable'],
    ['Bəs məbləği?', 'unavailable', 'FAQ-077'],
    ['Ayda neçə tədris binası var?', 'unavailable'],
  ];
  for (const [question, kind, previous] of cases) {
    const result = await service.answer(question, previous);
    assert.equal(result.kind, kind);
    assert.equal(result.id, undefined);
  }
});

test('Real HTTP serveri lokal məzmunu, admin sərhədini və məxfi jurnalları qoruyur', async t => {
  const sentinels = ['SYNTHETIC_ONLY_OPENAI_KEY', 'SYNTHETIC_ONLY_WHATSAPP_TOKEN', 'SYNTHETIC_ONLY_PRIVATE_VALUE'];
  const child = spawn(process.execPath, ['src/server.mjs'], {
    cwd: new URL('../', import.meta.url), env: { ...process.env, PORT: '0', POLIS_FAQ_STORE: 'memory',
      POLIS_OPENAI_AUTHORIZED: '0', OPENAI_API_KEY: sentinels[0], WHATSAPP_ENABLED: '0',
      WHATSAPP_REAL_AUTHORIZED: '0', WHATSAPP_ACCESS_TOKEN: sentinels[1] },
  });
  const exited = once(child, 'exit');
  t.after(async () => { child.kill(); await exited; });
  let logs = '';
  child.stdout.on('data', chunk => { logs += chunk; });
  child.stderr.on('data', chunk => { logs += chunk; });
  const ready = await Promise.race([
    once(child.stdout, 'data').then(([chunk]) => chunk.toString()),
    exited.then(() => { throw new Error('Lokal server başlamadı.'); }),
  ]);
  const origin = ready.match(/http:\/\/127\.0\.0\.1:\d+/u)?.[0];
  assert.ok(origin);
  const request = (path, options) => fetch(origin + path, options);
  for (const path of ['/', '/admin/', '/app.js', '/admin.js', '/style.css']) {
    assert.equal((await request(path)).status, 200);
  }
  for (const path of ['/.env', '/.env.example', '/faq-local.sqlite', '/FAQ_MASTER.json']) {
    assert.equal((await request(path)).status, 404);
  }
  assert.equal((await request('/api/admin/state')).status, 401);
  assert.equal((await request('/webhooks/whatsapp')).status, 503);
  const response = await request('/api/answer', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question: 'Telefonum: ' + sentinels[2] }),
  });
  assert.equal(response.status, 200);
  const body = await response.text();
  assert.equal(JSON.parse(body).kind, 'private');
  for (const value of sentinels) {
    assert.equal(body.includes(value), false);
    assert.equal(logs.includes(value), false);
  }
});
