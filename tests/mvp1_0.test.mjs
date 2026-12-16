import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { test } from 'node:test';
import { runOperationsCheck } from '../src/operations-check.mjs';
import { validateProductionConfig } from '../src/production-config.mjs';

const file = path => readFileSync(new URL(path, import.meta.url), 'utf8');

test('Production nümunəsi MVP rejimini açır, icazələr bağlıdır, rejim yazılmayıbsa server açılmır', () => {
  const values = Object.fromEntries(file('../deploy/app.env.example').split(/\r?\n/u)
    .filter(line => /^[A-Z]/u.test(line)).map(line => line.split('=')));
  const env = { ...values, NODE_ENV: 'production', PORT: '49213', POLIS_DATA_DIR: tmpdir() };
  assert.equal(validateProductionConfig(env, 'app'), true);
  assert.equal(env.POLIS_CONTENT_MODE, 'mvp');
  for (const name of ['POLIS_GEMINI_AUTHORIZED', 'POLIS_OPENAI_AUTHORIZED', 'WHATSAPP_ENABLED', 'WHATSAPP_REAL_AUTHORIZED']) assert.equal(env[name], '0');
  for (const name of Object.keys(env).filter(key => /KEY|TOKEN|SECRET/u.test(key))) assert.equal(env[name], '', name);
  assert.throws(() => validateProductionConfig({ ...env, POLIS_CONTENT_MODE: '' }, 'app'), /POLIS_CONTENT_MODE/u);
});

test('wait-ready server açılana qədər gözləyir, vaxt bitəndə xəta verir', async t => {
  const probe = createServer().listen(0, '127.0.0.1');
  await new Promise(done => probe.once('listening', done));
  const port = probe.address().port;
  await new Promise(done => probe.close(done));
  await assert.rejects(runOperationsCheck('wait-ready', { PORT: String(port) }, 0));
  const server = createServer((request, response) => response.end('ok'));
  t.after(() => server.close());
  setTimeout(() => server.listen(port, '127.0.0.1'), 300);
  assert.deepEqual(await runOperationsCheck('wait-ready', { PORT: String(port) }, 10_000), { ready: true });
  assert.match(file('../deploy/polis-ai.service'), /ExecStartPost=.*operations-check\.mjs wait-ready/u);
});

test('Caddy vaxt limitləri qlobal servers blokundadır', () => {
  const [globals, site] = file('../Caddyfile.production.example').split('https://{$WHATSAPP_PUBLIC_HOST}');
  assert.match(globals, /servers \{\s+timeouts \{/u);
  assert.doesNotMatch(site, /timeouts/u);
});
