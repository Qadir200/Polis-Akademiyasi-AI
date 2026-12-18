import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { rmSync, unlinkSync } from 'node:fs';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { openFaqStore } from '../src/faq-store.mjs';
import { createRagService, readModelConfig } from '../src/rag-service.mjs';
import { createHybridAI } from '../src/hybrid-ai.mjs';
import { createWhatsappService } from '../src/whatsapp-service.mjs';
import { createWhatsappTransport } from '../src/whatsapp-transport.mjs';
import { localDbFile } from '../src/faq-db-paths.mjs';
import { restoreFaqBackup } from '../src/faq-restore.mjs';

const now = Date.parse('2026-12-10T12:00:00Z');
const secret = 'local-synthetic-app-secret';
const verifyToken = 'local-synthetic-verify-token';
const phone = '15550101000';
const bsuid = 'US.00000000000001';
const env = {
  WHATSAPP_ENABLED: '1', WHATSAPP_APP_SECRET: secret, WHATSAPP_VERIFY_TOKEN: verifyToken,
  WHATSAPP_PHONE_NUMBER_ID: '12345601', WHATSAPP_BUSINESS_ACCOUNT_ID: '12345602', WHATSAPP_API_VERSION: 'v27.0',
  WHATSAPP_PUBLIC_HOST: 'whatsapp.test.example',
};
const accessToken = 'synthetic-access-token-for-mock';
const message = (id, body, identity = { from: phone }, timestamp = now) => ({
  id: 'wamid.in.' + id, timestamp: String(Math.floor(timestamp / 1000)), ...identity, type: 'text', text: { body },
});
const event = (messages = [], statuses = [], phoneId = env.WHATSAPP_PHONE_NUMBER_ID) => ({
  object: 'whatsapp_business_account', entry: [{ id: env.WHATSAPP_BUSINESS_ACCOUNT_ID, changes: [
    { field: 'messages', value: { messaging_product: 'whatsapp', metadata: { phone_number_id: phoneId }, messages, statuses } },
  ] }],
});

async function setup(t, options = {}) {
  const store = openFaqStore({ memory: true });
  const local = createRagService(store, { date: () => '2026-12-10' });
  const sent = [], questions = [];
  const demoTransport = {
    async check() { return true; },
    async send(recipient, body, interactive) {
      sent.push({ recipient, body, interactive });
      return options.send ? options.send(sent.length) : 'wamid.out.' + sent.length;
    },
  };
  const service = createWhatsappService(store, {
    local,
    provider: options.makeProvider?.(store, local) ?? {
      topics: local.topics,
      answer(question, previous) {
        questions.push([question, previous]);
        return local.answer(question, previous);
      },
    },
    env: { ...env, ...options.env }, clock: options.clock ?? (() => now), demoTransport,
    realTransport: options.transport, retryDelay: options.retryDelay ?? 0, startWorker: options.startWorker,
  });
  if (!options.disabled) service.configure({ enabled: true, mode: options.mode ?? 'demo' });
  const server = createServer(async (req, res) => {
    try {
      await service.webhook(req, res, (code, value, type = 'application/json') => {
        res.writeHead(code, { 'content-type': type });
        res.end(type === 'application/json' ? JSON.stringify(value) : value);
      });
    } catch { res.writeHead(500).end(); }
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const url = 'http://127.0.0.1:' + server.address().port;
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    service.stop();
    await service.drain();
    store.close();
  });
  function post(data, correct = true) {
    const body = typeof data === 'string' ? data : JSON.stringify(data);
    const signature = createHmac('sha256', secret).update(correct ? body : body + 'tampered').digest('hex');
    return fetch(url, { method: 'POST', body, headers: { 'Content-Type': 'application/json', 'X-Hub-Signature-256': 'sha256=' + signature } });
  }
  return { store, service, sent, questions, post, url };
}

test('Webhook doğrulaması, xam gövdə imzası və WABA/nömrə sərhədi', async t => {
  const { url, post, sent } = await setup(t);
  const query = '?hub.mode=subscribe&hub.challenge=1234567&hub.verify_token=';
  const verification = await fetch(url + query + verifyToken);
  assert.equal(verification.status, 200);
  assert.equal(await verification.text(), '1234567');
  assert.equal((await fetch(url + query + 'invalid')).status, 403);
  assert.equal((await post(event([message('one', 'Salam')]), false)).status, 403);
  assert.equal((await post(event([message('one', 'Salam')], [], '12345699'))).status, 403);
  assert.equal((await post('{not-json')).status, 400);
  assert.equal((await post(' '.repeat(3 * 1024 * 1024 + 1))).status, 413);
  assert.equal(sent.length, 0);
});

test('İnteraktiv menyu, dil seçimi, FAQ qısayolu və əlaqə', async t => {
  const { post, service, sent } = await setup(t);
  const choose = (id, option) => ({ ...message(id, '', { from_user_id: bsuid }), type: 'interactive',
    interactive: { type: 'list_reply', list_reply: { id: option } } });
  await post(event([choose('lang', 'lang:en'), choose('topics', 'topic:C')]));
  await service.drain();
  const root = sent[0].interactive.action.sections[0].rows;
  assert.equal(root.length, 9);
  assert.equal(root.filter(row => row.id.startsWith('topic:')).length, 6);
  assert.ok(root.every(row => row.title.length <= 24));
  const shortcut = sent[1].interactive.action.sections[0].rows[0].id;
  await post(event([choose('shortcut', shortcut), choose('rus', 'lang:ru'),
    message('question', 'Сколько длится обучение?', { from_user_id: bsuid }), choose('contact', 'contact')]));
  await service.drain();
  assert.match(sent[2].body, /Official FAQ answer/u);
  assert.match(sent[4].body, /Ответ из официальной базы/u);
  assert.doesNotMatch(sent[2].body + sent[4].body, /Mənbə:/u);
  assert.match(sent[5].body, /Официальные контакты.*https:/su);
});

test('Graph nəqliyyatı menyunu interactive list kimi seriallaşdırır', async () => {
  let sent;
  const transport = createWhatsappTransport({ version: 'v27.0', phoneId: '12345601', accessToken: 'synthetic' },
    async (_url, options) => {
      sent = JSON.parse(options.body);
      return new Response(JSON.stringify({ messages: [{ id: 'wamid.mock.list' }] }));
    });
  const interactive = { type: 'list', body: { text: 'Menyu' },
    action: { button: 'Seçin', sections: [{ title: 'Menyu', rows: [{ id: 'contact', title: 'Əlaqə' }] }] } };
  await transport.send({ recipient: bsuid }, 'Menyu', interactive);
  assert.equal(sent.type, 'interactive');
  assert.deepEqual(sent.interactive, interactive);
  assert.equal(sent.text, undefined);
});

test('İmzalı webhook dəqiqəlik həddi tətbiq edir və yeni pəncərədə açılır', async t => {
  let current = now;
  const { post } = await setup(t, { clock: () => current });
  for (let index = 0; index < 120; index++) {
    assert.equal((await post(event())).status, 200);
  }
  assert.equal((await post(event())).status, 429);
  current += 60_000;
  assert.equal((await post(event())).status, 200);
});

test('Salamlaşma, altı mövzu, FAQ mənbəyi, davam konteksti və dublikat', async t => {
  const { service, post, sent } = await setup(t);
  const payload = event([message('one', 'Salam'), message('two', '3'),
    message('three', 'Tehsil nece ildi?'), message('four', 'Bəs qiyabi?'), message('five', 'Mənbə')]);
  assert.equal((await post(payload)).status, 200);
  await service.drain();
  assert.equal(sent.length, 5);
  assert.match(sent[0].body, /Salam!.*6\./su);
  assert.match(sent[1].body, /3\.1/u);
  assert.doesNotMatch(sent[2].body, /Mənbə:|Bazadakı yoxlama/u);
  assert.match(sent[3].body.toLocaleLowerCase('az'), /qiyabi/u);
  assert.match(sent[4].body, /^Son mövzunun rəsmi mənbəyi:\n\nMənbə:.+\nhttps:/su);
  assert.doesNotMatch(sent[4].body, /Bazadakı yoxlama/u);
  assert.equal((await post(payload)).status, 200);
  await service.drain();
  assert.equal(sent.length, 5);
  assert.deepEqual(service.admin().counts, { received: 5, accepted: 5, duplicates: 5, faqAnswered: 2, navigation: 3 });
});

test('Çatdırılma statusları təkrarlanmır və geriyə getmir', async t => {
  const { service, post } = await setup(t);
  assert.equal((await post(event([message('one', 'Salam'), message('two', 'Menyu')]))).status, 200);
  await service.drain();
  const updates = [
    { id: 'wamid.out.1', status: 'sent' }, { id: 'wamid.out.1', status: 'delivered' },
    { id: 'wamid.out.1', status: 'sent' }, { id: 'wamid.out.1', status: 'read' },
    { id: 'wamid.out.1', status: 'failed' }, { id: 'wamid.out.2', status: 'failed' },
    { id: 'wamid.unrelated', status: 'read' },
  ];
  await post(event([], updates));
  await post(event([], updates));
  const counts = service.admin().counts;
  assert.equal(counts.sent, 1);
  assert.equal(counts.delivered, 1);
  assert.equal(counts.read, 1);
  assert.equal(counts.deliveryFailed, 1);
});

test('Şəxsi mətn cavabda əks olunmur və demo xarici provayderə keçmir', async t => {
  const { service, post, sent, questions, store } = await setup(t);
  const privateText = 'FİN kodum: ' + 'Z'.repeat(7);
  assert.equal((await post(event([message('private', privateText), message('unknown', 'Nece bal lazimdi?')]))).status, 200);
  await service.drain();
  assert.match(sent[0].body, /şəxsi məlumatları burada paylaşmayın/iu);
  assert.equal(sent[0].body.includes(privateText), false);
  assert.match(sent[1].body, /Rəsmi əlaqə:/u);
  assert.deepEqual(questions, []);
  const metrics = JSON.stringify({ admin: service.admin(), request: store.requestStats() });
  for (const value of [phone, secret, privateText, 'wamid.in.private']) assert.equal(metrics.includes(value), false);
});

test('Mesaj sayı və 24 saatlıq xidmət pəncərəsi məhdudlaşdırılır', async t => {
  const { service, post, sent } = await setup(t);
  const inputs = [message('old', 'Salam', { from: phone }, now - 86_400_000),
    ...Array.from({ length: 7 }, (_, index) => message('rate-' + index, 'Salam'))];
  assert.equal((await post(event(inputs))).status, 200);
  await service.drain();
  assert.equal(sent.length, 6);
  assert.equal(service.admin().counts.rateLimited, 1);
  assert.equal(service.admin().counts.skipped, 1);
});

test('429 bir dəfə təkrarlanır, qeyri-müəyyən göndərmə isə təkrarlanmır', async t => {
  const { service, post, sent } = await setup(t, {
    send(attempt) {
      if (attempt === 1) throw Object.assign(new Error('mock'), { status: 429 });
      if (attempt === 3) throw new Error('mock timeout');
      return 'wamid.out.' + attempt;
    },
  });
  const payload = event([message('one', 'Salam'), message('two', 'Menyu')]);
  await post(payload);
  await service.drain();
  await post(payload);
  await service.drain();
  assert.equal(sent.length, 3);
  const counts = service.admin().counts;
  assert.equal(counts.accepted, 1);
  assert.equal(counts.apiRetries, 1);
  assert.equal(counts.failed, 1);
});

test('Real rejim mock Graph ilə WABA yoxlaması, BSUID və hibrid yönləndirmə edir', async t => {
  const graphCalls = [];
  const transport = createWhatsappTransport({
    version: 'v27.0', businessId: env.WHATSAPP_BUSINESS_ACCOUNT_ID,
    phoneId: env.WHATSAPP_PHONE_NUMBER_ID, accessToken, appSecret: secret,
  }, async (url, input) => {
    graphCalls.push({ url, input });
    return new Response(JSON.stringify(input.method === 'GET'
      ? { data: [{ id: env.WHATSAPP_PHONE_NUMBER_ID }] }
      : { messages: [{ id: 'wamid.mock.graph' }] }));
  });
  const { service, post, questions, sent } = await setup(t, {
    env: { WHATSAPP_REAL_AUTHORIZED: '1', WHATSAPP_ACCESS_TOKEN: accessToken }, mode: 'real', transport,
  });
  assert.equal((await service.check()).status, 'connected');
  await post(event([message('bsuid', 'Tehsil nece ildi?', { from_user_id: bsuid })]));
  await service.drain();
  assert.deepEqual(questions, [['Tehsil nece ildi?', undefined]]);
  assert.equal(sent.length, 0);
  assert.match(String(graphCalls[0].url), /\/v27\.0\/12345602\/phone_numbers/u);
  assert.equal(new URL(graphCalls[1].url).pathname, '/v27.0/12345601/messages');
  assert.match(new URL(graphCalls[1].url).searchParams.get('appsecret_proof'), /^[a-f0-9]{64}$/u);
  assert.equal(graphCalls[1].input.redirect, 'error');
  const body = JSON.parse(graphCalls[1].input.body);
  assert.equal(body.recipient, bsuid);
  assert.equal(body.to, undefined);
  assert.doesNotMatch(body.text.body, /Mənbə:/u);
  assert.equal(JSON.stringify(service.admin()).includes(bsuid), false);
});

test('Real status yalnız Meta yoxlamasından sonra Connected olur və xətalar təhlükəsiz ayrılır', async t => {
  for (const [error, status, connectionState] of [
    [Object.assign(new Error('mock'), { status: 401, kind: 'api' }), 'authentication-failed', 'configuration-error'],
    [Object.assign(new Error('mock'), { status: 500, kind: 'api' }), 'api-error', 'disconnected'],
    [new Error('mock-network'), 'disconnected', 'disconnected'],
  ]) {
    const store = openFaqStore({ memory: true });
    const local = createRagService(store);
    const service = createWhatsappService(store, { local, startWorker: false,
      env: { ...env, WHATSAPP_REAL_AUTHORIZED: '1', WHATSAPP_ACCESS_TOKEN: accessToken },
      realTransport: { async check() { throw error; } },
    });
    service.configure({ enabled: true, mode: 'real' });
    const result = await service.check();
    assert.equal(result.status, status);
    assert.equal(result.connectionState, connectionState);
    assert.equal(result.metaVerified, false);
    service.stop();
    store.close();
  }
  const { service, post } = await setup(t, { mode: 'real',
    env: { WHATSAPP_REAL_AUTHORIZED: '1', WHATSAPP_ACCESS_TOKEN: accessToken },
    transport: { async send() { return 'wamid.mock.not-a-health-check'; } },
  });
  await post(event([message('not-verified', 'Polis Akademiyası nə vaxt yaradılıb?')]));
  await service.drain();
  assert.equal(service.admin().status, 'unchecked');
  assert.equal(service.admin().connectionState, 'disconnected');
  assert.equal(service.admin().metaVerified, false);
});

test('Azərbaycan hərfləri mock FAQ axınında dəyişmədən emal olunur', async t => {
  const { service } = await setup(t, { disabled: true });
  const result = await service.simulate('az-operator', { text: 'Polis Akademiyası nə vaxt yaradılıb?' });
  assert.equal(result.status, 200);
  assert.equal(result.outcome, 'faqAnswered');
  assert.match(result.text, /Polis Akademiyası|Mənbə:/u);
  assert.doesNotMatch(result.text, /�/u);
});

test('Backend icazəsi olmadan real rejim və deaktiv webhook işləmir', async t => {
  const { service, url, post } = await setup(t, { disabled: true });
  assert.throws(() => service.configure({ enabled: true, mode: 'real' }), /icazəsi/u);
  assert.equal((await fetch(url)).status, 503);
  assert.equal((await post(event([message('one', 'Salam')]))).status, 503);
  assert.deepEqual(service.admin().counts, {});
});

test('Telefon tələb etməyən lokal simulyasiya ayrıca statistika saxlayır', async t => {
  const { service, store, sent, questions } = await setup(t, { disabled: true });
  const hello = await service.simulate('editor', { text: 'Salam' });
  assert.match(hello.text, /Salam!/u);
  assert.equal(hello.interactive.type, 'list');
  const faq = await service.simulate('editor', { text: 'Tehsil nece ildi?' });
  assert.doesNotMatch(faq.text, /Mənbə:/u);
  assert.equal(faq.outcome, 'faqAnswered');
  await service.simulate('reader', { text: 'Tehsil nece ildi?' });
  assert.match((await service.simulate('reader', { text: 'Mənbə?' })).text, /Mənbə:.+\nhttps:/su);
  assert.match((await service.simulate('newcomer', { text: 'link' })).text, /əvvəlcə sualınızı yazın/u);
  const missing = await service.simulate('editor', { text: 'Nece bal lazimdi?' });
  assert.equal(missing.outcome, 'fallback');
  assert.match(missing.text, /Rəsmi əlaqə:/u);
  const marker = 'SYNTHETIC_CHILD_BIRTH_DATE';
  const privateReply = await service.simulate('editor', { text: 'Doğum tarixim: ' + marker });
  assert.equal(privateReply.outcome, 'fallback');
  assert.equal(privateReply.text.includes(marker), false);
  assert.equal((await service.simulate('editor', { text: 'Salam' })).status, 200);
  assert.equal((await service.simulate('editor', { text: 'Salam' })).status, 200);
  assert.equal((await service.simulate('editor', { text: 'Salam' })).status, 429);
  assert.deepEqual(service.admin().simulation, { received: 9, answered: 9, faqAnswered: 2, fallback: 2, navigation: 5 });
  assert.equal(JSON.stringify(service.admin()).includes(marker), false);
  assert.deepEqual(service.admin().counts, {});
  assert.deepEqual(store.requestStats().counts, {});
  assert.deepEqual(questions, []);
  assert.deepEqual(sent, []);
});

test('Simulyasiya daxili xəta mətnini qaytarmır və yalnız say saxlayır', async t => {
  const store = openFaqStore({ memory: true });
  t.after(() => store.close());
  const service = createWhatsappService(store, { env: {}, local: { topics() { throw new Error('synthetic-secret'); } } });
  const result = await service.simulate('editor', { text: 'Salam' });
  assert.equal(result.status, 503);
  assert.equal(JSON.stringify(result).includes('synthetic-secret'), false);
  assert.deepEqual(service.admin().simulation, { received: 1, failed: 1 });
});

test('WhatsApp hibrid servisin üç rejiminə yönləndirir və Meta identifikatorlarını AI-yə göndərmir', async t => {
  const requests = [];
  const { post, service, store } = await setup(t, {
    mode: 'real', env: { WHATSAPP_REAL_AUTHORIZED: '1', WHATSAPP_ACCESS_TOKEN: accessToken },
    transport: { async send() { return 'wamid.mock.' + requests.length; } },
    makeProvider(db, local) {
      const ai = createHybridAI(db, local, { date: () => '2026-12-10', env: { POLIS_OPENAI_AUTHORIZED: '1' },
        async provider(payload) {
          requests.push(payload);
          const count = JSON.parse(payload.input).answers.length;
          return { status: 'completed', output_text: JSON.stringify({
            order: Array.from({ length: count }, (_, i) => i), label: false, review: false,
          }), usage: { input_tokens: 140, output_tokens: 20 } };
        },
      });
      ai.configure({ ...readModelConfig().defaults, enabled: true });
      return ai;
    },
  });
  const exact = store.snapshot().faqs.find(row => row.id === 'FAQ-076').question;
  await post(event([
    message('exact', exact, { from_user_id: bsuid }),
    message('mini', 'Tehsil nece ildi?', { from_user_id: bsuid }),
    message('main', 'Tehsil nece ildi? Bəs qiyabi?', { from_user_id: bsuid }),
  ]));
  await service.drain();
  assert.deepEqual(requests.map(request => request.model), ['gpt-5.4-mini', 'gpt-6.2-sol']);
  for (const request of requests) {
    assert.equal(request.input.includes(bsuid), false);
    assert.equal(request.input.includes('wamid.'), false);
    assert.equal(request.input.includes('Tehsil nece ildi'), false);
  }
  assert.deepEqual(store.aiUsage('2026-12-10').modes, { LOCAL_FAQ: 1, MINI_AI: 1, MAIN_AI: 1 });
});

test('Davamlı növbə mesajı proseslər arasında qoruyur və yalnız bir dəfə göndərir', async t => {
  const seed = openFaqStore({ memory: true });
  const backup = seed.backup();
  seed.close();
  const cleanup = [];
  const files = [backup];
  t.after(async () => {
    await Promise.all(cleanup.map(stop => stop()));
    for (const name of files) {
      unlinkSync(localDbFile(name));
      // A killed server leaves the side files of its own database.
      for (const suffix of ['-shm', '-wal']) rmSync(localDbFile(name + suffix), { force: true });
    }
  });
  const db = restoreFaqBackup(backup);
  files.push(db);
  const inspector = openFaqStore({ restored: db });
  inspector.saveWhatsappSettings(true, 'demo');
  inspector.close();

  const script = String.raw`
    import { createServer } from 'node:http';
    import { openFaqStore } from './src/faq-store.mjs';
    import { createRagService } from './src/rag-service.mjs';
    import { createWhatsappService } from './src/whatsapp-service.mjs';
    const store = openFaqStore();
    const local = createRagService(store, { date: () => '2026-12-10' });
    const service = createWhatsappService(store, { local, startWorker: process.env.TEST_WORKER === '1',
      clock: () => Date.parse('2026-12-10T12:00:00Z') });
    const server = createServer((req, res) => service.webhook(req, res, (status, body) => {
      res.writeHead(status); res.end(JSON.stringify(body));
    }).catch(() => res.writeHead(500).end()));
    server.listen(0, '127.0.0.1', () => console.log(server.address().port));
  `;
  async function start(enabled) {
    const child = spawn(process.execPath, ['--input-type=module', '-e', script], {
      cwd: new URL('../', import.meta.url), env: { ...process.env, ...env, POLIS_FAQ_RESTORE_FILE: db,
        WHATSAPP_REAL_AUTHORIZED: '0', TEST_WORKER: enabled ? '1' : '0' },
    });
    const exit = once(child, 'exit');
    const stop = async () => { if (child.exitCode == null) child.kill(); await exit; };
    cleanup.push(stop);
    const port = await Promise.race([
      once(child.stdout, 'data').then(([data]) => Number(data.toString().trim())),
      exit.then(() => { throw new Error('Sınaq prosesi başlamadı.'); }),
    ]);
    const post = value => {
      const body = JSON.stringify(value);
      return fetch('http://127.0.0.1:' + port, { method: 'POST', body, headers: {
        'Content-Type': 'application/json', 'X-Hub-Signature-256': 'sha256=' + createHmac('sha256', secret).update(body).digest('hex'),
      } });
    };
    return { post, stop };
  }
  function snapshot(fn) {
    const store = openFaqStore({ restored: db });
    try { return fn(store); } finally { store.close(); }
  }
  const first = await start(false);
  const data = event([message('restart', 'Tehsil nece ildi?')]);
  assert.equal((await first.post(data)).status, 200);
  assert.equal(snapshot(store => store.whatsappQueue.summary('demo')).pending, 1);
  await first.stop();
  const second = await start(true);
  for (let tries = 0; tries < 100 && !snapshot(store => store.whatsappTotals('demo')).accepted; tries += 1) {
    await new Promise(resolve => setTimeout(resolve, 15));
  }
  assert.equal((await second.post(data)).status, 200);
  assert.deepEqual(snapshot(store => store.whatsappTotals('demo')), { received: 1, accepted: 1, faqAnswered: 1, duplicates: 1 });
  const state = snapshot(store => store.whatsappQueue.summary('demo'));
  assert.equal(state.pending, 0);
  assert.equal(state.active, 0);
  assert.equal(state.meanMs, 0);
  await second.stop();
});

test('Göndəriş zamanı dayanma naməlum vəziyyəti saxlayır və təkrar göndərmir', async t => {
  const { post, store, service } = await setup(t, { startWorker: false });
  const data = event([message('interrupted', 'Salam')]);
  assert.equal((await post(data)).status, 200);
  const job = store.whatsappQueue.claim('demo', now);
  assert.ok(job);
  assert.equal(Buffer.from(job.payload).includes(Buffer.from(phone)), false);
  assert.equal(Buffer.from(job.payload).includes(Buffer.from('Salam')), false);
  assert.ok(store.whatsappQueue.sending(job, now, job.payload));
  store.whatsappQueue.maintain(now + 30_001);
  assert.equal(store.whatsappQueue.claim('demo', now + 30_001), undefined);
  assert.equal((await post(data)).status, 200);
  const state = service.admin().queue;
  assert.equal(state.uncertain, 1);
  assert.deepEqual(state.errors, [{ error: 'send-uncertain', time: now + 30_001 }]);
  assert.equal(service.admin().counts.duplicates, 1);
});

test('Qəbul, məlumatsız, boş və uzun mesajlar çoxsaylı göndərəndə işlənir', async t => {
  const { post, service, sent } = await setup(t);
  const other = { from_user_id: bsuid };
  const payloads = [
    event([message('admission', '2024/2025-ci tədris ilində qəbul necə idi?'), message('length', 'a'.repeat(501))]),
    event([message('unknown', 'Nece bal lazimdi?', other), message('empty', '   ', other)]),
  ];
  const responses = await Promise.all(payloads.map(payload => post(payload)));
  assert.ok(responses.every(response => response.status === 200));
  await service.drain();
  assert.equal(sent.length, 4);
  const firstSender = sent.filter(item => item.recipient.to === phone);
  const secondSender = sent.filter(item => item.recipient.recipient === bsuid);
  assert.match(firstSender[0].body, /https:.*announces/su);
  assert.match(firstSender[1].body, /500 simvoladək/u);
  assert.match(secondSender[0].body, /Rəsmi əlaqə:/u);
  assert.match(secondSender[1].body, /500 simvoladək/u);
});

test('Xarici AI xətası saxta Meta nəqliyyatında lokal FAQ cavabına qayıdır', async t => {
  const deliveries = [];
  const { post, service } = await setup(t, {
    mode: 'real', env: { WHATSAPP_REAL_AUTHORIZED: '1', WHATSAPP_ACCESS_TOKEN: accessToken },
    transport: { async send(_recipient, text) { deliveries.push(text); return 'wamid.mock.fallback'; } },
    makeProvider(_store, local) {
      return { topics: local.topics, async answer() { throw new Error('synthetic-unavailable'); } };
    },
  });
  assert.equal((await post(event([message('fallback', 'Tehsil nece ildi?')]))).status, 200);
  await service.drain();
  assert.equal(deliveries.length, 1);
  assert.doesNotMatch(deliveries[0], /Mənbə:/u);
  assert.equal(service.admin().counts.localFallback, 1);
  assert.equal(service.admin().counts.faqAnswered, 1);
});

test('Dolu növbə yeni mesajı təsdiqləmir, əvvəlki bildiriş isə dublikat kimi qəbul edilir', async t => {
  const { post, service } = await setup(t, { startWorker: false });
  const inputs = Array.from({ length: 128 }, (_, i) => message('queued-' + i, 'Salam'));
  assert.equal((await post(event(inputs))).status, 200);
  assert.equal((await post(event([message('overflow', 'Salam')]))).status, 503);
  assert.equal((await post(event([inputs[0]]))).status, 200);
  assert.equal(service.admin().queue.pending, 128);
  assert.deepEqual(service.admin().counts, { received: 128, duplicates: 1 });
});

test('Ehtiyat nüsxəsindən bərpa köhnə növbədəki mesajı avtomatik təkrar göndərmir', async t => {
  const { post, store } = await setup(t, { startWorker: false });
  assert.equal((await post(event([message('backup', 'Salam')]))).status, 200);
  const backup = store.backup();
  t.after(() => unlinkSync(localDbFile(backup)));
  const restored = restoreFaqBackup(backup);
  t.after(() => unlinkSync(localDbFile(restored)));
  const copy = openFaqStore({ restored });
  try {
    assert.equal(copy.whatsappSettings().enabled, false);
    assert.equal(copy.whatsappQueue.claim('demo', now), undefined);
    assert.equal(copy.whatsappQueue.summary('demo').uncertain, 1);
    assert.equal(copy.whatsappQueue.summary('demo').errors[0].error, 'restore-review');
    assert.equal(store.whatsappQueue.summary('demo').pending, 1);
  } finally { copy.close(); }
});
