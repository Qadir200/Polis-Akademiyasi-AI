import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHmac } from 'node:crypto';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { Readable } from 'node:stream';
import { test } from 'node:test';
import { openFaqStore } from '../src/faq-store.mjs';
import { createHybridAI } from '../src/hybrid-ai.mjs';
import { createRagService } from '../src/rag-service.mjs';
import { createWhatsappService } from '../src/whatsapp-service.mjs';

const date = () => '2026-12-16';
const greeting = /məlumat köməkçisidir/u;
const env = { WHATSAPP_ENABLED: '1', WHATSAPP_REAL_AUTHORIZED: '1', WHATSAPP_APP_SECRET: 'local-synthetic-app-secret',
  WHATSAPP_VERIFY_TOKEN: 'local-synthetic-verify-token', WHATSAPP_PHONE_NUMBER_ID: '12345601', WHATSAPP_BUSINESS_ACCOUNT_ID: '12345602',
  WHATSAPP_PUBLIC_HOST: 'whatsapp.test.example', WHATSAPP_ACCESS_TOKEN: 'synthetic-access-token-for-mock' };

function setup(t, { mvp = true, mode, failing = false } = {}) {
  const store = openFaqStore({ memory: true });
  const local = createRagService(store, { date, mvp, demoSafe: !mvp });
  let now = Date.parse('2026-12-16T12:00:00Z'), count = 0;
  const sent = [];
  const transport = { async check() { return true; },
    async send(_recipient, text, interactive) { sent.push({ text, interactive }); return 'wamid.out.' + sent.length; } };
  const provider = { topics: local.topics, answer(...input) { if (failing) throw new Error('synthetic'); return local.answer(...input); } };
  const service = createWhatsappService(store, { local, provider, env, mvp, clock: () => now, demoTransport: transport, realTransport: transport });
  t.after(async () => { service.stop(); await service.drain(); store.close(); });
  if (mode) service.configure({ enabled: true, mode });
  async function receive(text) {
    const body = JSON.stringify({ object: 'whatsapp_business_account', entry: [{ id: '12345602', changes: [{ field: 'messages',
      value: { messaging_product: 'whatsapp', metadata: { phone_number_id: '12345601' }, messages: [{ id: 'wamid.in.' + (++count),
        from: '15550101000', timestamp: String(Math.floor(now / 1000)), type: 'text', text: { body: text } }] } }] }] });
    const req = Object.assign(Readable.from([Buffer.from(body)]), { method: 'POST', headers: { 'content-type': 'application/json',
      'x-hub-signature-256': 'sha256=' + createHmac('sha256', env.WHATSAPP_APP_SECRET).update(body).digest('hex') } });
    await service.webhook(req, { setHeader() {} }, code => assert.equal(code, 200));
    await service.drain();
    return sent.at(-1);
  }
  return { service, receive, wait: minutes => { now += minutes * 60_000; } };
}

test('Grounded prompt: kimə aid olduğu və şərtlər saxlanır, qiyabi şərti AI-a gedir', async t => {
  const store = openFaqStore({ memory: true });
  t.after(() => store.close());
  let payload;
  const ai = createHybridAI(store, createRagService(store, { date, mvp: true }), { date,
    env: { POLIS_AI_PROVIDER: 'gemini', POLIS_GEMINI_AUTHORIZED: '1' },
    provider: async value => { payload = value; throw Object.assign(new Error('x'), { status: 400 }); } });
  ai.configure({ ...ai.admin().settings, enabled: true, answerMode: 'grounded' });
  await ai.answer('Tehsil nece ildi? Bəs qiyabi?');
  for (const rule of [/kimə aid olduğu/u, /kimin müraciət edə biləcəyi/u, /istisna, məhdudiyyət və ya şərt/u, /Qısa yazmaq üçün bunları buraxma/u]) {
    assert.match(payload.instructions, rule);
  }
  const record = JSON.parse(payload.input).faqs.find(row => row.id === 'FAQ-102');
  assert.match(record.answer, /praktiki işdən ayrılmadan/u);
});

test('Simulyator: salamlama yalnız ilk mesajdadır, 15 dəqiqədən sonra və başqa admində yenidən çıxır', async t => {
  const { service, wait } = setup(t);
  const ask = async (text, operator = 'editor') => (await service.simulate(operator, { text })).text;
  assert.match(await ask('Tehsil nece ildi?'), greeting);
  const followup = await ask('Bəs qiyabi?');
  assert.doesNotMatch(followup, greeting);
  assert.match(followup, /qiyabi təhsildə müddət/u);
  const menu = await service.simulate('editor', { text: 'Salam' });
  assert.doesNotMatch(JSON.stringify(menu), greeting);
  assert.match(await ask('Tehsil nece ildi?', 'editor-2'), greeting);
  wait(16);
  assert.match(await ask('Tehsil nece ildi?'), greeting);
});

test('Demo ifadəsi: MVP simulyatorunda yoxdur, demo rejimində qalır', async t => {
  for (const text of ['Salam', 'Tehsil nece ildi?']) {
    assert.doesNotMatch(JSON.stringify(await setup(t).service.simulate('editor', { text })), /demo rejimi/iu);
    assert.match((await setup(t, { mvp: false }).service.simulate('editor', { text })).text, /Demo rejimi: /u);
  }
});

test('Real WhatsApp (mock transport): salamlama bir dəfə, ehtiyat cavabda demo ifadəsi yoxdur', async t => {
  const { receive, wait } = setup(t, { mode: 'real' });
  assert.match((await receive('Akademya ne vaxt yaradilib?')).text, greeting);
  assert.doesNotMatch((await receive('Tehsil nece ildi?')).text, greeting);
  assert.doesNotMatch(JSON.stringify(await receive('Salam')), greeting);
  wait(16);
  assert.match(JSON.stringify(await receive('Salam')), greeting);
  for (const mvp of [true, false]) {
    const reply = await setup(t, { mode: 'real', failing: true, mvp }).receive('Akademya ne vaxt yaradilib?');
    assert.match(reply.text, /1921/u);
    assert.doesNotMatch(reply.text, /demo rejimi/iu);
  }
});

test('Veb çat: MVP səhifəsində demo sözü yoxdur', async t => {
  const child = spawn(process.execPath, ['src/server.mjs'], { cwd: new URL('../', import.meta.url),
    env: { ...process.env, PORT: '0', POLIS_FAQ_STORE: 'memory', POLIS_CONTENT_MODE: 'mvp' } });
  const exited = once(child, 'exit');
  t.after(async () => { child.kill(); await exited; });
  const [output] = await Promise.race([once(child.stdout, 'data'), exited.then(() => { throw new Error('Server açılmadı.'); })]);
  const origin = output.toString().match(/http:\/\/127\.0\.0\.1:\d+/u)[0];
  for (const path of ['/', '/index.html']) {
    const html = await (await fetch(origin + path)).text();
    assert.doesNotMatch(html, /demo/iu);
    assert.match(html, /Məlumat köməkçisi<\/title>/u);
    assert.match(html, /FİN və sənəd nömrəsi paylaşmayın/u);
  }
});

test('Admin paneli: hər demo mətninin MVP qarşılığı var', () => {
  const source = readFileSync(new URL('../public/admin.js', import.meta.url), 'utf8');
  const visible = source.split('\n').filter(line => /'[^']*(?:Demo|demo )[^']*'|DEMO ·/u.test(line) && !/mvp|^\s*:/u.test(line));
  assert.deepEqual(visible, []);
});
