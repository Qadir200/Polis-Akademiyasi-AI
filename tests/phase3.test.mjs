import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { unlinkSync } from 'node:fs';
import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { createAdminApi } from '../src/admin-api.mjs';
import { hashPassword } from '../src/admin-auth.mjs';
import { openFaqStore } from '../src/faq-store.mjs';
import { createRagService } from '../src/rag-service.mjs';
import { createHybridAI } from '../src/hybrid-ai.mjs';
import { createWhatsappService } from '../src/whatsapp-service.mjs';

const xlsx = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const python = (action, input) => {
  const output = spawnSync('python', ['-I', '-B', fileURLToPath(new URL('../scripts/faq_excel.py', import.meta.url)), action], { input });
  assert.equal(output.status, 0, output.stderr?.toString());
  return output.stdout;
};
const fixture = (number, question) => ({
  id: 'FAQ-' + number, category_code: 'A', question, answer: 'Sintetik sınaq cavabı.',
  source_name: 'Sınaq mənbəyi', source_url: 'https://www.pa.edu.az/', last_verified: '2026-12-10',
  keywords: ['sınaq'], alternative_questions: [], admission_scope: 'general',
});

test('Admin HTTP əməliyyatları, audit, indeks, import və çıxış', async t => {
  const store = openFaqStore({ memory: true });
  const password = randomBytes(24).toString('base64url');
  const hash = await hashPassword(password);
  assert.match(hash, /^scrypt-32768-8-1\$/);
  assert.notEqual(await hashPassword(password), hash);
  store.createAccount('test-editor', hash);
  const chatbot = createRagService(store, { date: () => '2026-12-10' });
  const ai = createHybridAI(store, chatbot, { env: { OPENAI_API_KEY: 'synthetic-admin-secret' } });
  const whatsapp = createWhatsappService(store, { local: chatbot, provider: ai, env: {} });
  const api = createAdminApi(store, ai, whatsapp);
  let origin;
  const server = createServer(async (req, res) => {
    try {
      await api(req, res, req.url, origin, (status, value, type = 'application/json') => {
        res.writeHead(status, { 'Content-Type': type });
        res.end(type === 'application/json' ? JSON.stringify(value) : value);
      });
    } catch { res.writeHead(500).end(); }
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  origin = 'http://127.0.0.1:' + server.address().port;
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    store.close();
  });
  let cookie;
  const request = (path, data, headers = {}) => fetch(origin + '/api/admin/' + path, {
    method: data === undefined ? 'GET' : 'POST',
    headers: { Origin: origin, ...(cookie ? { Cookie: cookie } : {}),
      ...(data === undefined ? {} : { 'Content-Type': 'application/json' }), ...headers },
    body: data === undefined || Buffer.isBuffer(data) ? data : JSON.stringify(data),
  });
  const state = async () => (await request('state')).json();
  const record = fixture(901, 'Sintetik yoxlama üçün ilk mətn necə yazılır?');

  await t.test('İcazəsiz oxu, ixrac və yazma bloklanır', async () => {
    assert.equal((await request('state')).status, 401);
    assert.equal((await request('export.xlsx')).status, 401);
    assert.equal((await request('ai-settings', {})).status, 401);
    assert.equal((await request('whatsapp-settings', {})).status, 401);
    assert.equal((await request('whatsapp-check', {})).status, 401);
    assert.equal((await request('whatsapp-simulate', { text: 'Salam' })).status, 401);
    assert.equal((await request('add', record)).status, 401);
    assert.equal((await request('backup', {})).status, 401);
  });
  await t.test('Şifrə, cookie və eyni mənşə qoruması', async () => {
    assert.equal((await request('login', { username: 'test-editor', password: randomBytes(24).toString('hex') })).status, 401);
    const login = await request('login', { username: 'test-editor', password });
    assert.equal(login.status, 200);
    const header = login.headers.get('set-cookie');
    assert.match(header, /HttpOnly; SameSite=Strict/u);
    cookie = header.split(';')[0];
    assert.equal((await request('add', record, { Origin: 'https://example.invalid' })).status, 403);
    const snapshot = await state();
    assert.equal(snapshot.faq.total, 245);
    assert.equal(snapshot.ai.connection, 'disabled');
    assert.equal(JSON.stringify(snapshot.ai).includes('synthetic-admin-secret'), false);
    assert.equal((await request('ai-settings', { ...snapshot.ai.settings, enabled: true })).status, 400);
    assert.equal((await request('ai-settings', { ...snapshot.ai.settings, dailyUsd: 0.5 })).status, 200);
    assert.equal((await state()).ai.settings.dailyUsd, 0.5);
    assert.equal(snapshot.whatsapp.status, 'disabled');
    assert.equal((await request('whatsapp-settings', { enabled: true, mode: 'real' })).status, 400);
    assert.equal((await request('whatsapp-settings', { enabled: true, mode: 'demo' })).status, 200);
    assert.equal((await (await request('whatsapp-check', {})).json()).status, 'backend-disabled');
  });
  await t.test('Admin simulyasiyası imtiyazları, limitləri və FAQ cavabını qoruyur', async () => {
    assert.equal((await request('whatsapp-simulate', { text: 'Salam' }, { Origin: 'https://example.invalid' })).status, 403);
    assert.equal((await request('whatsapp-simulate', { text: 'a'.repeat(4200) })).status, 413);
    assert.equal((await request('whatsapp-simulate', { text: 'Salam', phone: 'synthetic' })).status, 400);
    const result = await request('whatsapp-simulate', { text: 'Tehsil nece ildi?' });
    assert.equal(result.status, 200);
    const { text, outcome, mockMode } = await result.json();
    assert.doesNotMatch(text, /Mənbə:|Bazadakı yoxlama/u);
    assert.equal(outcome, 'faqAnswered');
    assert.equal(mockMode, 'MINI_AI');
    const snapshot = await state();
    assert.equal(snapshot.whatsapp.status, 'backend-disabled');
    assert.deepEqual(snapshot.whatsapp.simulation, { received: 1, answered: 1, faqAnswered: 1 });
    assert.deepEqual(snapshot.whatsapp.counts, {});
    assert.deepEqual(snapshot.whatsapp.queue, { pending: 0, active: 0, uncertain: 0, meanMs: null, errors: [] });
    assert.equal(snapshot.ai.usage.all.calls, 0);
  });
  await t.test('Yeni və redaktə olunmuş FAQ baxışa düşür, təsdiqdən sonra cavablanır', async () => {
    assert.equal((await request('add', { ...record, status: 'published', confidence: 'verified' })).status, 200);
    assert.equal(chatbot.answer(record.question).kind, 'unavailable');
    let { revision } = await state();
    assert.equal((await request('approve', { id: record.id, revision })).status, 400);
    const question = 'Sintetik redaktə üçün ikinci mətn necə yazılır?';
    assert.equal((await request('edit', { id: record.id, revision, question })).status, 200);
    assert.equal((await request('approve', { id: record.id, revision, reviewed: true })).status, 400);
    ({ revision } = await state());
    assert.equal((await request('approve', { id: record.id, revision, reviewed: true })).status, 200);
    assert.equal(chatbot.answer(question).id, record.id);
    ({ revision } = await state());
    assert.equal((await request('archive', { id: record.id, revision })).status, 200);
    assert.equal(chatbot.answer(question).kind, 'unavailable');
    assert.deepEqual((await state()).history.map(entry => entry.action), ['archive', 'approve', 'edit', 'add']);
  });
  await t.test('JSON importu atomikdir və mənbənin statusunu daşımır', async () => {
    const second = { ...fixture(902, 'Sintetik JSON idxalı necə yoxlanılır?'), status: 'published', confidence: 'verified' };
    const { revision } = await state();
    assert.equal((await request('import.json', [second, record])).status, 400);
    assert.equal((await state()).revision, revision);
    assert.equal((await request('import.json', { faqs: [second] })).status, 201);
    const exported = await (await request('export.json')).json();
    const row = exported.find(item => item.id === second.id);
    assert.equal(row.status, 'needs_review');
    assert.equal(row.confidence, 'unverified');
  });
  await t.test('XLSX idxalı, ixracı və yanlış faylın rəddi', async () => {
    const third = fixture(903, 'Sintetik Excel mübadiləsi necə yoxlanılır?');
    const workbook = python('export', JSON.stringify([third]));
    assert.equal((await request('import.xlsx', Buffer.from('invalid'), { 'Content-Type': xlsx })).status, 400);
    assert.equal((await request('import.xlsx', workbook, { 'Content-Type': xlsx })).status, 201);
    const response = await request('export.xlsx');
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('content-type'), xlsx);
    const rows = JSON.parse(python('import', Buffer.from(await response.arrayBuffer())));
    const row = rows.find(item => item.id === third.id);
    assert.equal(row.status, 'needs_review');
    assert.equal(row.question, third.question);
    assert.deepEqual(row.keywords, third.keywords);
    assert.equal(rows.length, 248);
  });
  await t.test('Real sorğular anonim sayılır və çıxış sessiyanı ləğv edir', async () => {
    const { request: counts } = await state();
    assert.deepEqual(counts.counts, { answered: 1, unanswered: 2 });
    assert.deepEqual(counts.topics[0], { category: 'A', count: 1 });
    assert.equal((await request('logout', {})).status, 200);
    assert.equal((await request('state')).status, 401);
  });
  await t.test('Ehtiyat nüsxəsi yalnız adminə açıqdır və SQLite kimi oxunur', async () => {
    const login = await request('login', { username: 'test-editor', password });
    cookie = login.headers.get('set-cookie').split(';')[0];
    const response = await request('backup', {});
    assert.equal(response.status, 201);
    const { filename } = await response.json();
    assert.match(filename, /^faq-backup-\d{4}-\d{2}-\d{2}-[a-f0-9-]{36}\.sqlite$/u);
    const path = fileURLToPath(new URL('../' + filename, import.meta.url));
    t.after(() => unlinkSync(path));
    const backup = new DatabaseSync(path, { readOnly: true });
    try {
      assert.equal(backup.prepare('PRAGMA quick_check').get().quick_check, 'ok');
      assert.equal(backup.prepare('SELECT COUNT(*) AS total FROM faq').get().total, 248);
      assert.equal(backup.prepare('SELECT COUNT(*) AS total FROM faq_history').get().total, 6);
    } finally { backup.close(); }
  });
});
