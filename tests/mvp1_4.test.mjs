import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { request } from 'node:http';
import { networkInterfaces, tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createLanGuard, createRateLimit, lanAllowed, lanHost, lanPort } from '../src/lan-access.mjs';

const root = new URL('../', import.meta.url);
const { POLIS_LAN_HOST, POLIS_LAN_PORT, ...cleanEnv } = process.env;

function start(t, extra = {}) {
  const data = mkdtempSync(join(tmpdir(), 'polis-lan-'));
  const child = spawn(process.execPath, ['src/server.mjs'], { cwd: root,
    env: { ...cleanEnv, PORT: '0', POLIS_FAQ_STORE: 'memory', POLIS_CONTENT_MODE: 'mvp', POLIS_DATA_DIR: data, ...extra } });
  const exited = once(child, 'exit');
  t.after(async () => {
    if (child.exitCode === null) child.kill();
    await exited;
    rmSync(data, { recursive: true, force: true });
  });
  let out = '';
  child.stdout.setEncoding('utf8').on('data', chunk => { out += chunk; });
  const wait = pattern => new Promise((resolve, reject) => {
    const check = () => { const match = out.match(pattern); if (match) { clearInterval(timer); resolve(match); } };
    const timer = setInterval(check, 20);
    exited.then(() => { clearInterval(timer); reject(new Error('Server bağlandı: ' + out)); });
  });
  return { child, wait, output: () => out };
}

const call = (host, port, path, { method = 'GET', headers = {}, body } = {}) => new Promise((resolve, reject) => {
  const req = request({ host, port, path, method, headers: { Host: host + ':' + port, ...headers } }, res => {
    const chunks = [];
    res.on('data', chunk => chunks.push(chunk));
    res.on('end', () => resolve({ status: res.statusCode, body: Buffer.concat(chunks) }));
  });
  req.on('error', reject);
  req.end(body);
});

const run = env => spawnSync(process.execPath, ['src/server.mjs'], { cwd: root, encoding: 'utf8', timeout: 15000,
  env: { ...cleanEnv, PORT: '0', POLIS_FAQ_STORE: 'memory', POLIS_CONTENT_MODE: 'mvp', ...env } });

test('Wi-Fi ünvanı: yalnız şəxsi IPv4 qəbul olunur, port yoxlanır', () => {
  for (const value of ['10.0.0.5', '172.16.0.1', '172.31.255.254', '192.168.1.10']) assert.equal(lanHost(value), value);
  for (const value of ['0.0.0.0', '127.0.0.1', '8.8.8.8', '172.15.0.1', '172.32.0.1', '192.169.0.1', '169.254.1.1',
    '010.0.0.1', '10.0.0', '10.0.0.256', '192.168.1.1:80', 'localhost', '::1', '', undefined]) {
    assert.throws(() => lanHost(value), /POLIS_LAN_HOST yalnız şəxsi IPv4/u, String(value));
  }
  assert.equal(lanPort(), 49214);
  assert.equal(lanPort('50000'), 50000);
  for (const value of ['abc', '70000', '-1', '']) assert.throws(() => lanPort(value), /POLIS_LAN_PORT/u);
});

test('Wi-Fi-da yalnız çat yolları açıqdır', () => {
  for (const [method, path] of [['GET', '/'], ['HEAD', '/'], ['GET', '/index.html'], ['GET', '/app.js'],
    ['GET', '/style.css'], ['GET', '/api/topics'], ['POST', '/api/answer']]) assert.equal(lanAllowed(method, path), true, path);
  for (const [method, path] of [['GET', '/admin'], ['GET', '/admin/'], ['GET', '/admin.html'], ['GET', '/admin.js'],
    ['GET', '/admin.css'], ['GET', '/api/admin/session'], ['POST', '/api/admin/login'], ['GET', '/webhooks/whatsapp'],
    ['POST', '/webhooks/whatsapp'], ['GET', '/healthz'], ['GET', '/readyz'], ['POST', '/'], ['GET', '/api/answer'],
    ['DELETE', '/api/answer']]) assert.equal(lanAllowed(method, path), false, method + ' ' + path);
});

test('Wi-Fi qoruyucusu: Host və Origin dəqiq, yol siyahısı, sorğu limiti', () => {
  const guard = createLanGuard('192.168.1.10:49214', createRateLimit({ limit: 3 }));
  const req = (url, headers = {}, method = 'GET', remoteAddress = '192.168.1.20') =>
    ({ url, method, headers: { host: '192.168.1.10:49214', ...headers }, socket: { remoteAddress } });
  assert.equal(guard(req('/', { host: '127.0.0.1:49213' }))[0], 403);
  assert.equal(guard(req('/', { host: '192.168.1.10' }))[0], 403);
  assert.equal(guard(req('/', { origin: 'http://evil.example' }))[0], 403);
  assert.equal(guard(req('/', { origin: 'null' }))[0], 403);
  assert.equal(guard(req('/?x=1', { origin: 'http://192.168.1.10:49214' })), null);
  assert.equal(guard(req('/admin/'))[0], 404);
  assert.equal(guard(req('/api/topics')), null);
  assert.equal(guard(req('/admin/'))[0], 429); // 403s above were not counted
  assert.equal(guard(req('/', {}, 'GET', '192.168.1.21')), null);
});

test('Sorğu limiti: pəncərə bitəndə sıfırlanır, IP siyahısı məhduddur', () => {
  let time = 0;
  const allow = createRateLimit({ limit: 2, windowMs: 1000, maxEntries: 2, now: () => time });
  assert.deepEqual([allow('a'), allow('a'), allow('a')], [true, true, false]);
  assert.equal(allow('b'), true);
  assert.equal(allow('c'), false); // map is full: refuse rather than grow
  time = 1000;
  assert.equal(allow('c'), true); // expired entries make room
  assert.equal(allow('a'), true);
});

test('Səhv Wi-Fi ünvanı və portu serveri başlatmır', () => {
  for (const env of [{ POLIS_LAN_HOST: '0.0.0.0' }, { POLIS_LAN_HOST: '8.8.8.8' }, { POLIS_LAN_HOST: 'localhost' },
    { POLIS_LAN_HOST: '192.168.1.10', POLIS_LAN_PORT: 'abc' }]) {
    const result = run(env);
    assert.equal(result.status, 1, JSON.stringify(env));
    assert.match(result.stderr, /POLIS_LAN_(HOST|PORT)/u);
  }
});

test('Standart halda ikinci dinləyici açılmır, lokal admin əvvəlki kimi işləyir', async t => {
  const server = start(t);
  const [, port] = await server.wait(/http:\/\/127\.0\.0\.1:(\d+)\//u);
  await server.wait(/Məzmun rejimi/u);
  const page = await call('127.0.0.1', port, '/admin/');
  assert.equal(page.status, 200);
  assert.deepEqual(page.body, readFileSync(new URL('../public/admin.html', import.meta.url)));
  assert.notEqual((await call('127.0.0.1', port, '/api/admin/session')).status, 404);
  assert.equal((await call('127.0.0.1', port, '/healthz')).status, 200);
  await new Promise(resolve => setTimeout(resolve, 200));
  assert.doesNotMatch(server.output(), /Wi-Fi/u);
});

const address = Object.values(networkInterfaces()).flat()
  .find(entry => entry?.family === 'IPv4' && !entry.internal && (() => { try { return lanHost(entry.address); } catch { return false; } })())?.address;

test('Wi-Fi dinləyicisi: çat işləyir, admin və digər yollar bağlıdır, tutulmuş port aydın xəta verir',
  { skip: address ? false : 'Bu kompüterdə şəxsi IPv4 ünvanı yoxdur' }, async t => {
    const server = start(t, { POLIS_LAN_HOST: address, POLIS_LAN_PORT: '0' });
    const [, port] = await server.wait(/http:\/\/127\.0\.0\.1:(\d+)\//u);
    const [, lanPortNumber] = await server.wait(new RegExp('Wi-Fi çatı \\(telefon üçün\\): http://' + address.replaceAll('.', '\\.') + ':(\\d+)/', 'u'));
    assert.match(server.output(), /Admin panel Wi-Fi-da bağlıdır/u);
    const lan = (path, options) => call(address, lanPortNumber, path, options);

    for (const [path, file] of [['/', null], ['/app.js', 'app.js'], ['/style.css', 'style.css']]) {
      const response = await lan(path);
      assert.equal(response.status, 200, path);
      if (path !== '/') assert.deepEqual(response.body, readFileSync(new URL('../public/' + file, import.meta.url)));
    }
    assert.match((await lan('/')).body.toString('utf8'), /Məlumat köməkçisi/u);
    assert.equal(JSON.parse((await lan('/api/topics')).body).length, 6);
    const answer = await lan('/api/answer', { method: 'POST', headers: { 'Content-Type': 'application/json',
      Origin: 'http://' + address + ':' + lanPortNumber }, body: JSON.stringify({ question: 'Tehsil nece ildi?' }) });
    assert.equal(answer.status, 200);
    assert.equal(JSON.parse(answer.body).kind, 'answer');

    for (const path of ['/admin', '/admin/', '/admin.html', '/admin.js', '/admin.css', '/api/admin/session',
      '/webhooks/whatsapp', '/healthz', '/readyz', '/FAQ_MASTER.json']) {
      assert.equal((await lan(path)).status, 404, path);
    }
    assert.equal((await lan('/api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: '{}' })).status, 404);
    assert.equal((await lan('/webhooks/whatsapp', { method: 'POST', body: '{}' })).status, 404);
    // A public-ingress header must not open anything on the Wi-Fi listener.
    assert.equal((await lan('/healthz', { headers: { 'X-Polis-Public-Ingress': '1' } })).status, 404);
    assert.equal((await lan('/', { headers: { Host: '127.0.0.1:' + port } })).status, 403);
    assert.equal((await lan('/', { headers: { Host: 'evil.example' } })).status, 403);
    assert.equal((await lan('/', { headers: { Origin: 'http://evil.example' } })).status, 403);

    // The local listener is unchanged: admin opens there, the Wi-Fi Host is refused.
    assert.equal((await call('127.0.0.1', port, '/admin/')).status, 200);
    assert.equal((await call('127.0.0.1', port, '/', { headers: { Host: address + ':' + lanPortNumber } })).status, 403);

    const statuses = [];
    for (let i = 0; i < 35; i += 1) statuses.push((await lan('/style.css')).status);
    assert.ok(statuses.includes(429));
    assert.equal(statuses.at(-1), 429);

    const busy = run({ POLIS_LAN_HOST: address, POLIS_LAN_PORT: lanPortNumber });
    assert.equal(busy.status, 1);
    assert.match(busy.stderr, new RegExp('Wi-Fi portu ' + lanPortNumber + ' artıq istifadə olunur', 'u'));
  });

test('START-WIFI.bat Wi-Fi ünvanını tapır, MVP rejimini qurur, işləyən prosesi bağlamır', () => {
  const bat = readFileSync(new URL('../START-WIFI.bat', import.meta.url), 'utf8');
  assert.match(bat, /set "PORT=49213"/u);
  assert.match(bat, /set "POLIS_LAN_PORT=49214"/u);
  assert.match(bat, /set "POLIS_CONTENT_MODE=mvp"/u);
  assert.match(bat, /--env-file-if-exists=\.env/u);
  assert.match(bat, /Get-NetAdapter -Physical/u);
  assert.match(bat, /802\\\.11/u);
  assert.doesNotMatch(bat, /\^\|/u);
  assert.doesNotMatch(bat, /taskkill|Stop-Process|netsh|NetFirewall/iu);
  assert.doesNotMatch(bat, /[^\x00-\x7f]/u);
  assert.match(bat, /\r\n/u);
});
