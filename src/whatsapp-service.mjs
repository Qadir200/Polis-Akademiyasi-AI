import { createCipheriv, createDecipheriv, createHash, createHmac, hkdfSync, randomBytes, timingSafeEqual } from 'node:crypto';
import { blockedInput, normalize, sourceRequest } from './answer-provider.mjs';
import { contact, labelAnswer, locale, menu, questionId, routeText } from './whatsapp-menu.mjs';
import { createWhatsappDemoTransport, createWhatsappTransport } from './whatsapp-transport.mjs';

const day = 86_400_000;
const bodyLimit = 3 * 1024 * 1024;
const queueLimit = 128;
const array = value => Array.isArray(value) ? value : [];
const wamid = value => typeof value === 'string' && /^wamid\.[a-zA-Z0-9+/_=.-]{1,250}$/u.test(value);
const knownStatuses = ['sent', 'failed', 'delivered', 'read'];
const challengeToken = value => createHash('sha256').update(value).digest();

function configFrom(env) {
  return {
    active: env.WHATSAPP_ENABLED === '1', realAuthorized: env.WHATSAPP_REAL_AUTHORIZED === '1',
    verifyToken: env.WHATSAPP_VERIFY_TOKEN, secret: env.WHATSAPP_APP_SECRET, accessToken: env.WHATSAPP_ACCESS_TOKEN,
    phoneId: env.WHATSAPP_PHONE_NUMBER_ID, businessId: env.WHATSAPP_BUSINESS_ACCOUNT_ID,
    publicHost: env.WHATSAPP_PUBLIC_HOST,
    version: env.WHATSAPP_API_VERSION ?? 'v27.0',
  };
}

function topicMenu(topics) {
  return topics.map((topic, index) => (index + 1) + '. ' + topic.label).join('\n');
}

// A range such as 2026/2027 names the academic year; a date such as 31.10.2026 does not.
const namesYear = (message, year) => {
  const [from, to] = year.split('/');
  return Boolean(to) && new RegExp(from + '\\s*[/-]\\s*' + to, 'u').test(message);
};

// The source is shown only when the user needs it: the answer is too long, the user asked for it ("mənbə"),
// or, outside MVP, the answer is withheld. A held MVP record already names the phone in its text.
// The academic year is added when the answer does not name it.
export function renderAnswer(result, { sources: wanted = false } = {}) {
  const answers = result.answers ?? [result];
  const limit = Math.floor(3440 / answers.length);
  return answers.map(answer => {
    const sources = answer.sources ?? (answer.source ? [answer.source] : []);
    const contact = answer.contact;
    const readableLink = url => url && url.length <= 300 ? url : 'https://www.pa.edu.az/';
    // Long legal titles are cut at a word, not in the middle of one.
    const title = name => name.length <= 100 ? name : name.slice(0, 99).replace(/\s+\S*$/u, '') + '…';
    const reference = (showSources, years) => [
      ...(showSources ? sources.map(source => 'Mənbə: ' + title(source.name) + '\n' + readableLink(source.url)) : []),
      years.length > 0 && ('Tədris ili: ' + years.join(', ')),
      contact && ([contact.label && ('Rəsmi əlaqə: ' + contact.label), readableLink(contact.source?.url)].filter(Boolean).join('\n')),
    ].filter(Boolean).join('\n');
    const allYears = answer.year ? answer.year.split(', ') : [];
    // If an editor saves a large answer, keep the source without presenting a truncated condition as complete.
    const long = answer.message.length > limit - reference(true, allYears).length - 2;
    const message = long ? 'Ətraflı cavab üçün aşağıdakı rəsmi mənbəyə baxın.' : answer.message;
    const showSources = wanted || long || answer.showSource || (answer.kind !== 'answer' && !answer.held);
    const years = wanted || long ? allYears : allYears.filter(year => !namesYear(message, year));
    return [message, reference(showSources, years)].filter(Boolean).join('\n\n');
  }).join('\n\n').slice(0, 3550);
}


function inputMessage(message) {
  if (!wamid(message?.id) || message.group_id) return;
  const bsuid = message.from_user_id;
  const phone = message.from;
  const recipient = typeof bsuid === 'string' && /^[A-Z]{2}\.(?:ENT\.)?\d{1,32}$/u.test(bsuid)
    ? { recipient: bsuid }
    : typeof phone === 'string' && /^\+?[1-9]\d{7,14}$/u.test(phone) ? { to: phone } : undefined;
  if (!recipient) return;
  const timestamp = Number(message.timestamp) * 1000;
  if (!Number.isSafeInteger(timestamp) || timestamp <= 0) return;
  const text = message.type === 'text' ? message.text?.body : undefined;
  const choice = message.type === 'interactive' && message.interactive?.type === 'list_reply' ? message.interactive.list_reply?.id : undefined;
  return { id: message.id, recipient, timestamp, text: typeof text === 'string' ? text.trim().slice(0, 501) : undefined,
    choice: typeof choice === 'string' && choice.length <= 200 ? choice : undefined };
}

function createMockEngine(local, record) {
  return {
    topics: local.topics,
    answer(question, previousId) {
      const plan = local.plan(question, previousId);
      const result = local.finish(plan, 'LOCAL_FAQ', local.suggest(plan), record);
      return { ...result, mockMode: plan.apiEligible ? plan.plannedMode : 'LOCAL_FAQ' };
    },
  };
}

// The simulator sends nothing to WhatsApp, so it may show grounded answers once an admin has switched them on.
function createSimulationEngine(local, provider) {
  const mock = createMockEngine(local, false);
  return {
    ...mock,
    chat: () => Boolean(provider?.chat?.()),
    async answer(question, previousId) {
      if (!provider?.grounded?.()) return mock.answer(question, previousId);
      const result = await provider.answer(question, previousId, { record: false });
      return { ...result, mockMode: result.mode === 'LOCAL_FAQ' ? 'LOCAL_FAQ' : 'GROUNDED_AI' };
    },
  };
}

function queueCipher({ secret, businessId, phoneId }) {
  const key = hkdfSync('sha256', secret, '', 'polis:whatsapp:queue:v1:' + businessId + ':' + phoneId, 32);
  return {
    seal(mode, id, payload) {
      const iv = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm', key, iv);
      cipher.setAAD(Buffer.from(mode + ':' + id));
      const value = Buffer.concat([cipher.update(JSON.stringify(payload), 'utf8'), cipher.final()]);
      return Buffer.concat([iv, cipher.getAuthTag(), value]);
    },
    open(mode, id, payload) {
      const value = Buffer.from(payload);
      const cipher = createDecipheriv('aes-256-gcm', key, value.subarray(0, 12));
      cipher.setAAD(Buffer.from(mode + ':' + id));
      cipher.setAuthTag(value.subarray(12, 28));
      return JSON.parse(Buffer.concat([cipher.update(value.subarray(28)), cipher.final()]).toString('utf8'));
    },
  };
}

export function createWhatsappService(store, { provider, local, env = process.env, clock = Date.now,
  demoTransport = createWhatsappDemoTransport(), realTransport, retryDelay = 400, startWorker = true, mvp = false,
} = {}) {
  const config = configFrom(env);
  const cloud = realTransport ?? createWhatsappTransport(config);
  const demoEngine = createMockEngine(local, true);
  const simulationEngine = createSimulationEngine(local, provider);
  const checks = {
    WHATSAPP_PHONE_NUMBER_ID: /^[0-9]{5,32}$/u.test(config.phoneId ?? ''),
    WHATSAPP_BUSINESS_ACCOUNT_ID: /^[0-9]{5,32}$/u.test(config.businessId ?? ''),
    WHATSAPP_API_VERSION: /^v[1-9]\d{0,2}\.0$/u.test(config.version),
    WHATSAPP_APP_SECRET: /^(?=.{16,256}$)\S+$/u.test(config.secret ?? ''),
    WHATSAPP_VERIFY_TOKEN: /^(?=.{16,256}$)\S+$/u.test(config.verifyToken ?? ''),
  };
  const missingDemo = Object.keys(checks).filter(field => !checks[field]);
  const configured = missingDemo.length === 0;
  const hasAccessToken = /^(?=.{20,4096}$)\S+$/u.test(config.accessToken ?? '');
  const hasPublicHost = /^(?=.{4,253}$)(?!-)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/iu
    .test(config.publicHost ?? '');
  const digest = (namespace, value) => createHmac('sha256', config.secret).update(namespace + ':' + value).digest('hex');
  const box = configured ? queueCipher(config) : undefined;
  const queue = store.whatsappQueue;
  const contexts = new Map();
  const senderWindows = new Map();
  const simulationWindows = new Map();
  const simulationContexts = new Map();
  let stopping = !startWorker;
  let worker, lastPruned = -Infinity, windowStart = -Infinity, requests = 0;
  let connection = 'unchecked', metaVerified = false, checkAt = -Infinity, checking = false, rejected = 0;
  const activeMode = () => {
    const settings = store.whatsappSettings();
    if (!settings.enabled) return { ...settings, status: 'disabled' };
    if (!config.active) return { ...settings, status: 'backend-disabled' };
    if (!configured) return { ...settings, status: 'configuration-required' };
    if (settings.mode === 'real' && !hasPublicHost) return { ...settings, status: 'configuration-required' };
    if (settings.mode === 'real' && (!config.realAuthorized || !hasAccessToken)) {
      return { ...settings, status: 'real-authorization-required' };
    }
    return { ...settings, status: connection, ready: true };
  };
  const transport = mode => mode === 'real' ? cloud : demoTransport;
  const connectionFailure = error => {
    if (error?.status === 401 || error?.status === 403) return 'authentication-failed';
    if (error?.status === 400 || error?.status === 404) return 'configuration-error';
    if (error?.kind === 'api' || Number.isInteger(error?.status)) return 'api-error';
    return 'disconnected';
  };
  const stillActive = mode => {
    const state = activeMode();
    return state.ready && state.mode === mode;
  };
  function ephemeral(map, key, value) {
    if (map.size >= 512 && !map.has(key)) map.delete(map.keys().next().value);
    map.set(key, value);
  }
  function status(mode, value, now) {
    if (!wamid(value?.id) || !knownStatuses.includes(value.status)) return;
    queue.status(mode, digest('event', value.id), value.status, now);
  }
  async function compose({ engine, previous, text, choice, demo }) {
    const topics = engine.topics();
    const demoNotice = demo && !mvp
      ? 'Demo rejimi: dəyişə bilən qəbul məlumatları rəsmi təsdiqədək məhdud göstərilir.' : '';
    const greeting = 'Salam! Bu, Polis Akademiyasının məlumat köməkçisidir.' +
      (demoNotice ? '\n' + demoNotice : '');
    const lang = locale(choice?.startsWith('lang:') ? choice.slice(5) : text ?? '', previous?.lang);
    const questions = topics.flatMap(topic => topic.questions);
    let outgoing, interactive, result, nextId = previous?.id;
    // In chat mode the AI returns a greeting. If it cannot, the greeting opens the menu as in the other modes.
    const greeted = !choice && /^(?:salam|salamlar)$/u.test(normalize(text ?? '')) && engine.chat?.()
      ? await engine.answer(text, previous?.id) : undefined;
    if (greeted?.kind === 'talk') {
      result = greeted;
      outgoing = labelAnswer(lang, renderAnswer(result), result.kind);
    } else if (choice === 'contact' || /^(?:contact|əlaqə|контакты)$/iu.test(text ?? '')) {
      outgoing = contact(lang);
    } else if (choice === 'lang') {
      interactive = menu(lang, 'lang', topics);
    } else if (choice === 'popular' || choice?.startsWith('topic:')) {
      const ranks = new Map(store.requestStats().topics.map(item => [item.category, item.count]));
      const selected = choice === 'popular'
        ? [...topics].sort((a, b) => (ranks.get(b.code) ?? 0) - (ranks.get(a.code) ?? 0)).flatMap(topic => topic.questions).slice(0, 6)
        : topics.find(topic => 'topic:' + topic.code === choice)?.questions ?? [];
      interactive = menu(lang, 'questions', topics, '', selected);
    } else if (choice === 'home' || choice?.startsWith('lang:') || /^(?:hello|hi|menu|help|english|en|ru|az|меню|привет|русский)$/iu.test(text ?? '')) {
      interactive = menu(lang, 'home', topics);
      nextId = undefined;
    } else if (choice?.startsWith('q:')) {
      const question = questions.find(item => questionId(item) === choice);
      if (!question) interactive = menu(lang, 'home', topics);
      else {
        result = await engine.answer(question, previous?.id);
        outgoing = labelAnswer(lang, renderAnswer(result), result.kind);
        nextId = result.id ?? result.topicId;
      }
    } else if (!text || text.length > 500) {
      outgoing = 'Zəhmət olmasa, sualınızı 500 simvoladək mətnlə yazın. Şəxsi məlumat və sənəd göndərməyin.';
    } else if (/^(?:salam|salamlar|menyu|menu|movzular|start|basla)$/u.test(normalize(text))) {
      outgoing = (previous ? '' : greeting + '\n\n') + 'Mövzu nömrəsini seçin və ya sualınızı yazın.\n' + topicMenu(topics);
      interactive = menu(lang, 'home', topics, (previous ? '' : greeting + '\n\n') +
        'Mövzu seçin və ya sualınızı yazın. Şəxsi məlumat və sənəd göndərməyin.');
      nextId = undefined;
    } else if (sourceRequest(text)) {
      // Only the topic ID is kept between messages, so the source comes from the record, never from earlier text.
      const record = previous?.id ? local.reference?.(previous.id) : undefined;
      outgoing = record
        ? renderAnswer({ ...record, message: 'Son mövzunun rəsmi mənbəyi:' }, { sources: true })
        : 'Mənbəni göstərmək üçün əvvəlcə sualınızı yazın.';
    } else {
      const selection = /^([1-6])(?:\.([1-9]))?$/u.exec(text);
      const topic = selection && topics[Number(selection[1]) - 1];
      const question = selection ? topic?.questions[Number(selection[2]) - 1] : text;
      if (topic && !question) {
        outgoing = topic.label + '\n' + (topic.questions.map((item, i) => selection[1] + '.' + (i + 1) + ' ' + item).join('\n') ||
          'Bu mövzuda sualınızı sərbəst yaza bilərsiniz.');
        nextId = undefined;
        interactive = menu(lang, 'questions', topics, '', topic.questions);
      } else {
        result = await engine.answer(routeText(question ?? text), previous?.id);
        outgoing = labelAnswer(lang, renderAnswer(result), result.kind);
        nextId = result.id ?? result.topicId ?? (result.kind === 'private' || result.kind === 'restricted' ? undefined : previous?.id);
      }
      // Small talk already greets in its own words.
      if (!previous && lang === 'az' && result?.kind !== 'talk') outgoing = greeting + ' Mövzuları görmək üçün “Menyu” yazın.\n\n' + outgoing;
    }
    const outcome = !result || result.kind === 'talk' ? 'navigation' : (result.answers ?? [result]).some(item => item.kind === 'answer')
      ? 'faqAnswered' : 'fallback';
    return { text: outgoing ?? interactive.body.text, interactive, nextId, lang, outcome,
      mockMode: result?.mockMode ?? 'LOCAL_FAQ' };
  }
  async function reply(job) {
    const { mode } = job;
    const now = clock();
    let data;
    try { data = box.open(mode, job.digest, job.payload); }
    catch { queue.finish(job, 'preparing', 'failed', now, 'queue-payload'); return; }
    const { recipient, text, choice } = data;
    const userKey = digest('conversation:' + mode, recipient.recipient ?? recipient.to);
    if (job.preparations === 1) {
      const recent = senderWindows.get(userKey);
      if (!recent || recent.until <= now) ephemeral(senderWindows, userKey, { count: 1, until: now + 60_000 });
      else if (++recent.count > 6) { queue.finish(job, 'preparing', 'skipped', now, 'sender-limit'); return; }
    }
    const prior = contexts.get(userKey);
    const previous = prior?.expires > now ? prior : undefined;
    let reply = data.reply;
    if (!reply) {
      try {
        try { reply = await compose({ engine: mode === 'real' ? provider : demoEngine, previous, text, choice, demo: mode === 'demo' }); }
        catch (error) {
          if (mode !== 'real') throw error;
          reply = await compose({ engine: demoEngine, previous, text, choice });
          store.whatsappCount(mode, 'localFallback');
        }
      } catch {
        if (!queue.retry(job, 'preparing', clock(), Math.max(1, retryDelay))) {
          queue.finish(job, 'preparing', 'failed', clock(), 'processing');
          connection = 'disconnected';
          metaVerified = false;
        }
        return;
      }
    }
    if (job.expires <= clock()) { queue.finish(job, 'preparing', 'skipped', clock(), 'expired'); return; }
    if (stopping || !stillActive(mode)) { queue.retry(job, 'preparing', clock(), 0); return; }
    if (!queue.sending(job, clock(), box.seal(mode, job.digest, { recipient, reply }))) return;
    let outbound;
    try {
      outbound = await transport(mode).send(recipient, reply.text, reply.interactive);
      if (!wamid(outbound)) throw new Error('whatsapp-outbound-id');
    } catch (error) {
      if (error?.status === 429 && queue.retry(job, 'sending', clock(), retryDelay)) return;
      const definitive = error?.status >= 400 && error.status < 500 && error.status !== 408;
      queue.finish(job, 'sending', definitive ? 'failed' : 'uncertain', clock(),
        definitive ? 'transport-rejected' : 'send-uncertain');
      connection = connectionFailure(error);
      metaVerified = false;
      return;
    }
    if (queue.complete(job, digest('event', outbound), clock(), reply.outcome)) {
      ephemeral(contexts, userKey, { id: reply.nextId, lang: reply.lang, expires: clock() + 15 * 60_000 });
      if (mode === 'demo') connection = 'demo-ready';
    }
  }
  function pump() {
    if (worker || stopping) return;
    worker = new Promise(resolve => setImmediate(resolve)).then(async () => {
      const now = clock();
      let state = activeMode();
      if (state.ready || now - lastPruned >= 3600_000) queue.maintain(now);
      if (now - lastPruned >= 3600_000) {
        queue.prune(now, now - 8 * day);
        lastPruned = now;
      }
      while (!stopping && state.ready) {
        const job = queue.claim(state.mode, clock());
        if (!job) break;
        await reply(job);
        state = activeMode();
      }
    }).catch(() => { connection = 'disconnected'; metaVerified = false; }).finally(() => { worker = undefined; });
  }
  const timer = startWorker ? setInterval(pump, 1000).unref() : undefined;
  pump();
  function reject(send, code) {
    rejected += 1;
    return send(code, { error: 'WhatsApp sorğusu qəbul edilmədi.' });
  }
  function admin() {
    const { enabled, mode, status } = activeMode();
    const missingReal = [...missingDemo, ...(!hasPublicHost ? ['WHATSAPP_PUBLIC_HOST'] : []),
      ...(!hasAccessToken ? ['WHATSAPP_ACCESS_TOKEN'] : [])];
    const configurationStatuses = ['configuration-required', 'real-authorization-required', 'account-mismatch',
      'authentication-failed', 'configuration-error'];
    const connectionState = enabled && mode === 'demo' && status !== 'backend-disabled' && status !== 'configuration-required'
      ? 'demo-mode' : configurationStatuses.includes(status) ? 'configuration-error'
        : mode === 'real' && status === 'connected' && metaVerified ? 'connected' : 'disconnected';
    return { enabled, mode, status, connectionState, metaVerified, rejected,
      counts: store.whatsappTotals(mode), queue: queue.summary(mode),
      simulation: store.whatsappTotals('simulation'),
      readiness: {
        demo: { missing: missingDemo, backendEnabled: config.active,
          ready: config.active && configured },
        webhook: { missing: [...(!hasPublicHost ? ['WHATSAPP_PUBLIC_HOST'] : []),
          ...(!checks.WHATSAPP_VERIFY_TOKEN ? ['WHATSAPP_VERIFY_TOKEN'] : []),
          ...(!checks.WHATSAPP_APP_SECRET ? ['WHATSAPP_APP_SECRET'] : [])],
          ready: hasPublicHost && checks.WHATSAPP_VERIFY_TOKEN && checks.WHATSAPP_APP_SECRET },
        real: { missing: missingReal, backendEnabled: config.active, authorized: config.realAuthorized,
          ready: config.active && config.realAuthorized && missingReal.length === 0 },
      } };
  }
  return {
    admin,
    async simulate(operator, input) {
      if (typeof input?.text !== 'string' || !input.text.trim() || input.text.length > 500 ||
          Object.keys(input).some(key => key !== 'text')) {
        return { status: 400, error: '1–500 simvol aralığında yalnız sınaq mətni göndərin.' };
      }
      const now = clock();
      const recent = simulationWindows.get(operator);
      if (recent?.until > now && recent.count >= 6) return { status: 429, error: 'Sınaq limiti dolub. Bir dəqiqə sonra təkrar edin.' };
      if (recent?.until > now) recent.count += 1;
      else ephemeral(simulationWindows, operator, { count: 1, until: now + 60_000 });
      const prior = simulationContexts.get(operator);
      const previous = prior?.expires > now ? prior : undefined;
      let reply;
      try { reply = await compose({ engine: simulationEngine, previous, text: input.text.trim(), demo: true }); }
      catch {
        store.whatsappSimulation('failed');
        return { status: 503, error: 'Lokal simulyasiya cavab vermədi.' };
      }
      // Like a real chat: the topic ID and language are remembered for 15 minutes, never the text.
      ephemeral(simulationContexts, operator, { id: reply.nextId, lang: reply.lang, expires: clock() + 15 * 60_000 });
      store.whatsappSimulation(reply.outcome);
      return { status: 200, text: reply.text, mockMode: reply.mockMode, outcome: reply.outcome,
        ...(reply.interactive ? { interactive: reply.interactive } : {}) };
    },
    configure({ enabled, mode } = {}) {
      if (typeof enabled !== 'boolean' || !['demo', 'real'].includes(mode)) throw new Error('WhatsApp parametrləri uyğun deyil.');
      if (enabled && mode === 'real' && (!config.realAuthorized || !hasAccessToken)) throw new Error('Real rejim üçün backend icazəsi və açar tələb olunur.');
      store.saveWhatsappSettings(enabled, mode);
      connection = 'unchecked';
      metaVerified = false;
      contexts.clear();
      pump();
    },
    async check() {
      const state = activeMode();
      if (!state.ready) return admin();
      if (checking || clock() - checkAt < 5000) return admin();
      checkAt = clock();
      checking = true;
      try {
        const ok = await transport(state.mode).check();
        if (stillActive(state.mode)) {
          connection = ok ? (state.mode === 'demo' ? 'demo-ready' : 'connected') : 'account-mismatch';
          metaVerified = state.mode === 'real' && ok;
        }
      } catch (error) {
        if (stillActive(state.mode)) connection = connectionFailure(error);
        metaVerified = false;
        store.whatsappCount(state.mode, 'checkFailed');
      } finally { checking = false; }
      return admin();
    },
    stop() { stopping = true; clearInterval(timer); },
    async drain() { pump(); while (worker) await worker; },
    async webhook(req, res, send) {
      const state = activeMode();
      if (!state.ready) return reject(send, 503);
      if (req.method === 'GET') {
        const query = new URL(req.url, 'http://127.0.0.1').searchParams;
        const token = query.get('hub.verify_token') ?? '';
        const challenge = query.get('hub.challenge') ?? '';
        if (query.get('hub.mode') !== 'subscribe' || !/^\d{1,32}$/u.test(challenge) ||
            !timingSafeEqual(challengeToken(token), challengeToken(config.verifyToken))) return reject(send, 403);
        return send(200, challenge, 'text/plain');
      }
      if (req.method !== 'POST') return reject(send, 405);
      const signature = /^sha256=([a-f0-9]{64})$/iu.exec(req.headers['x-hub-signature-256'] ?? '');
      if (!signature) return reject(send, 403);
      if (req.headers['content-type']?.split(';')[0].trim() !== 'application/json') return reject(send, 415);
      // Reject floods before buffering up to 3 MiB or calculating HMAC. Caddy/firewall
      // remains the first production boundary; this is the application backstop.
      const receivedAt = clock();
      if (receivedAt - windowStart >= 60_000) { requests = 0; windowStart = receivedAt; }
      if (++requests > 120) return reject(send, 429);
      const chunks = [];
      let size = 0;
      for await (const part of req.iterator({ destroyOnReturn: false })) {
        size += part.length;
        if (size > bodyLimit) {
          res.setHeader('Connection', 'close');
          return reject(send, 413);
        }
        chunks.push(part);
      }
      const body = Buffer.concat(chunks);
      if (!timingSafeEqual(Buffer.from(signature[1], 'hex'), createHmac('sha256', config.secret).update(body).digest())) {
        return reject(send, 403);
      }
      let payload;
      try { payload = JSON.parse(body.toString('utf8')); }
      catch { return reject(send, 400); }
      if (payload?.object !== 'whatsapp_business_account' || !Array.isArray(payload.entry)) return reject(send, 400);
      const now = clock();
      if (!stillActive(state.mode)) return reject(send, 503);
      const messages = [], updates = [];
      let scopeMatches = false;
      for (const entry of payload.entry) {
        if (entry?.id !== config.businessId) continue;
        for (const change of array(entry.changes)) {
          const value = change?.value;
          if (change?.field !== 'messages' || value?.messaging_product !== 'whatsapp' ||
              value?.metadata?.phone_number_id !== config.phoneId) continue;
          scopeMatches = true;
          if (messages.length + updates.length + array(value.messages).length + array(value.statuses).length > 128) return reject(send, 413);
          messages.push(...array(value.messages));
          updates.push(...array(value.statuses));
        }
      }
      if (!scopeMatches) return reject(send, 403);
      const inbound = messages.map(inputMessage).filter(item => item && item.timestamp <= now + 5 * 60_000 &&
        item.timestamp > now - 8 * day);
      const jobs = inbound.map(({ id, recipient, timestamp, text, choice }) => {
        const key = digest('event', id);
        const limited = text?.length <= 500 ? text : undefined;
        const blocked = limited ? blockedInput(limited) : undefined;
        const safeText = blocked === 'private' ? 'Telefonum: gizlədilib' :
          blocked === 'restricted' ? 'Daxili əməliyyat planı' : limited;
        return { key, expires: timestamp + day, payload: box.seal(state.mode, key, { recipient, text: safeText, choice }) };
      });
      if (!queue.enqueue(state.mode, jobs, now, queueLimit)) return reject(send, 503);
      for (const value of updates) status(state.mode, value, now);
      send(200, { ok: true });
      pump();
    },
  };
}
