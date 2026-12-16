import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHmac } from 'node:crypto';
import { once } from 'node:events';
import { readFileSync, rmSync, unlinkSync } from 'node:fs';
import { createServer, request as upstreamRequest } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { localDbFile } from '../src/faq-db-paths.mjs';
import { openFaqStore } from '../src/faq-store.mjs';
import { restoreFaqBackup } from '../src/faq-restore.mjs';
import { createRagService } from '../src/rag-service.mjs';
import { createWhatsappService } from '../src/whatsapp-service.mjs';

const env = {
  WHATSAPP_ENABLED: '1', WHATSAPP_REAL_AUTHORIZED: '0', WHATSAPP_ACCESS_TOKEN: '',
  WHATSAPP_PHONE_NUMBER_ID: '900000001', WHATSAPP_BUSINESS_ACCOUNT_ID: '900000002',
  WHATSAPP_PUBLIC_HOST: 'whatsapp.test.example',
  WHATSAPP_API_VERSION: 'v27.0', WHATSAPP_VERIFY_TOKEN: 'synthetic-verify-only',
  WHATSAPP_APP_SECRET: 'synthetic-app-secret-only',
};

test('Demo və real hazırlıq ayrıdır, status məxfi məlumatı qaytarmır', async t => {
  const store = openFaqStore({ memory: true });
  const local = createRagService(store);
  const wa = createWhatsappService(store, { local, env, startWorker: false });
  t.after(() => { wa.stop(); store.close(); });
  assert.equal(wa.admin().status, 'disabled');
  assert.equal(wa.admin().readiness.demo.ready, true);
  assert.deepEqual(wa.admin().readiness.real.missing, ['WHATSAPP_ACCESS_TOKEN']);
  assert.equal(wa.admin().readiness.real.ready, false);
  const invalid = createWhatsappService(store, { local, startWorker: false, env: {
    ...env, WHATSAPP_PHONE_NUMBER_ID: '?', WHATSAPP_BUSINESS_ACCOUNT_ID: '', WHATSAPP_APP_SECRET: 'short',
    WHATSAPP_VERIFY_TOKEN: '   ', WHATSAPP_API_VERSION: 'invalid',
  } });
  assert.equal(invalid.admin().readiness.demo.ready, false);
  assert.deepEqual(new Set(invalid.admin().readiness.demo.missing), new Set([
    'WHATSAPP_PHONE_NUMBER_ID', 'WHATSAPP_BUSINESS_ACCOUNT_ID', 'WHATSAPP_API_VERSION',
    'WHATSAPP_APP_SECRET', 'WHATSAPP_VERIFY_TOKEN',
  ]));
  const snapshot = JSON.stringify(await wa.check());
  for (const value of [env.WHATSAPP_APP_SECRET, env.WHATSAPP_VERIFY_TOKEN,
    env.WHATSAPP_PHONE_NUMBER_ID, env.WHATSAPP_BUSINESS_ACCOUNT_ID]) assert.equal(snapshot.includes(value), false);
});

test('WABA nömrəsi uyğun gəlməyəndə real bağlantı uğurlu göstərilmir', async t => {
  const store = openFaqStore({ memory: true });
  const local = createRagService(store);
  const wa = createWhatsappService(store, {
    local, startWorker: false,
    env: { ...env, WHATSAPP_REAL_AUTHORIZED: '1', WHATSAPP_ACCESS_TOKEN: 'synthetic-access-token-for-mock' },
    realTransport: { async check() { return false; } },
  });
  t.after(() => { wa.stop(); store.close(); });
  wa.configure({ enabled: true, mode: 'real' });
  assert.equal(wa.admin().status, 'unchecked');
  assert.equal(wa.admin().readiness.real.ready, true);
  assert.equal((await wa.check()).status, 'account-mismatch');
});

test('Lokal proxy health və imzalı webhook-u ötürür, daxili yolları bağlayır', async t => {
  const seed = openFaqStore({ memory: true });
  const backup = seed.backup();
  seed.close();
  const files = [backup];
  let child, childExit, proxy;
  t.after(async () => {
    if (proxy) await new Promise(resolve => proxy.close(resolve));
    if (child) { child.kill(); await childExit; }
    for (const name of files) {
      unlinkSync(localDbFile(name));
      // A killed server leaves the side files of its own database.
      for (const suffix of ['-shm', '-wal']) rmSync(localDbFile(name + suffix), { force: true });
    }
  });
  const db = restoreFaqBackup(backup);
  files.push(db);
  const fixture = openFaqStore({ restored: db });
  fixture.saveWhatsappSettings(true, 'demo');
  fixture.close();
  child = spawn(process.execPath, ['src/server.mjs'], {
    cwd: new URL('../', import.meta.url),
    env: { ...process.env, ...env, PORT: '0', POLIS_FAQ_RESTORE_FILE: db, POLIS_FAQ_STORE: '',
      POLIS_OPENAI_AUTHORIZED: '0', POLIS_GEMINI_AUTHORIZED: '0' },
  });
  childExit = once(child, 'exit');
  const [output] = await Promise.race([once(child.stdout, 'data'), childExit.then(() => {
    throw new Error('Sınaq serveri başlamadı.');
  })]);
  const upstream = new URL(output.toString().match(/http:\/\/127\.0\.0\.1:\d+/u)[0]);

  // Mirrors the exact paths and methods in the sample edge configuration.
  proxy = createServer((req, res) => {
    const path = req.url.split('?', 1)[0];
    const allowed = path === '/healthz' && ['GET', 'HEAD'].includes(req.method) ||
      path === '/webhooks/whatsapp' && ['GET', 'POST'].includes(req.method);
    if (!allowed) return res.writeHead(404).end();
    const hop = upstreamRequest(new URL(req.url, upstream), { method: req.method, headers: {
      'Content-Type': req.headers['content-type'] ?? 'application/json',
      'X-Hub-Signature-256': req.headers['x-hub-signature-256'] ?? '',
      'X-Polis-Public-Ingress': '1',
    } }, remote => { res.writeHead(remote.statusCode, remote.headers); remote.pipe(res); });
    hop.on('error', () => res.writeHead(503).end());
    req.pipe(hop);
  }).listen(0, '127.0.0.1');
  await once(proxy, 'listening');
  const base = 'http://127.0.0.1:' + proxy.address().port;
  const health = await fetch(base + '/healthz');
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), { ok: true });
  assert.equal(await (await fetch(base + '/healthz', { method: 'HEAD' })).text(), '');
  for (const path of ['/', '/admin/', '/api/admin/state', '/api/answer', '/.env', '/FAQ_MASTER.json', '/faq-local.sqlite']) {
    assert.equal((await fetch(base + path)).status, 404);
    assert.equal((await fetch(new URL(path, upstream), { headers: { 'X-Polis-Public-Ingress': '1' } })).status, 404);
  }
  assert.equal((await fetch(new URL('/admin/', upstream))).status, 200);
  assert.equal((await fetch(base + '/healthz', { method: 'POST' })).status, 404);

  const webhook = base + '/webhooks/whatsapp';
  const challenge = await fetch(webhook + '?hub.mode=subscribe&hub.challenge=1234&hub.verify_token=' + env.WHATSAPP_VERIFY_TOKEN);
  assert.equal(challenge.status, 200);
  assert.equal(await challenge.text(), '1234');
  assert.equal((await fetch(webhook + '?hub.mode=subscribe&hub.challenge=1234&hub.verify_token=invalid')).status, 403);
  const body = JSON.stringify({ object: 'whatsapp_business_account', entry: [{ id: env.WHATSAPP_BUSINESS_ACCOUNT_ID,
    changes: [{ field: 'messages', value: { messaging_product: 'whatsapp',
      metadata: { phone_number_id: env.WHATSAPP_PHONE_NUMBER_ID }, statuses: [] } }] }] }, null, 2) + '\n';
  const signature = 'sha256=' + createHmac('sha256', env.WHATSAPP_APP_SECRET).update(body).digest('hex');
  const send = raw => fetch(webhook, { method: 'POST', body: raw,
    headers: { 'Content-Type': 'application/json', 'X-Hub-Signature-256': signature } });
  assert.equal((await send(body)).status, 200);
  assert.equal((await send(body + ' ')).status, 403);

  const tempDb = new DatabaseSync(localDbFile(db));
  try { tempDb.exec('UPDATE revision SET value = 0'); } finally { tempDb.close(); }
  assert.equal((await fetch(base + '/healthz')).status, 200);
  assert.equal((await fetch(base + '/readyz')).status, 404);
  const unavailable = await fetch(new URL('/readyz', upstream));
  assert.equal(unavailable.status, 503);
  assert.deepEqual(await unavailable.json(), { ready: false });
});

test('Proxy nümunəsi Host, health və qapalı marşrutların siyasətini saxlayır', () => {
  const config = readFileSync(new URL('../Caddyfile.production.example', import.meta.url), 'utf8');
  assert.match(config, /path \/webhooks\/whatsapp\s+method GET POST/u);
  assert.match(config, /path \/healthz\s+method GET HEAD/u);
  assert.match(config, /header_up Host \{upstream_hostport\}/u);
  assert.match(config, /health_uri \/healthz/u);
  assert.match(config, /lb_retries 0/u);
  assert.match(config, /respond "Not found" 404/u);
  assert.doesNotMatch(config, /file_server|rewrite|handle_path/u);
});
