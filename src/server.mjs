import { createServer } from 'node:http';
import { accessSync, constants, readFileSync } from 'node:fs';
import { openFaqStore } from './faq-store.mjs';
import { createRagService } from './rag-service.mjs';
import { createAdminApi } from './admin-api.mjs';
import { createHybridAI } from './hybrid-ai.mjs';
import { createWhatsappService } from './whatsapp-service.mjs';
import { dataDirectory } from './faq-db-paths.mjs';
import { contentMode } from './faq-repository.mjs';
import { createLanGuard, lanHost, lanPort } from './lan-access.mjs';

const host = '127.0.0.1';
const explicitPort = process.env.PORT ?? process.env.POLIS_DEMO_PORT;
const portValue = explicitPort ?? '8765';
const port = Number(portValue);
if (!/^\d{1,5}$/.test(portValue) || port > 65535) {
  console.error('ERR_SOCKET_BAD_PORT: PORT 0–65535 aralığında tam ədəd olmalıdır.');
  process.exit(1);
}
// Optional second listener for phones on a private Wi-Fi: chat only, see lan-access.mjs.
let lan;
if (process.env.POLIS_LAN_HOST) {
  try { lan = { host: lanHost(process.env.POLIS_LAN_HOST), port: lanPort(process.env.POLIS_LAN_PORT) }; }
  catch (error) { console.error(error.message); process.exit(1); }
}

let content;
try { content = contentMode(); }
catch (error) { console.error(error.message); process.exit(1); }
const mvp = content === 'mvp';
const store = openFaqStore({ memory: process.env.POLIS_FAQ_STORE === 'memory' });
const local = createRagService(store, { demoSafe: content === 'demo', mvp });
const provider = createHybridAI(store, local);
const whatsapp = createWhatsappService(store, { local, provider, mvp });
const adminApi = createAdminApi(store, provider, whatsapp, { mvp });
let authority;
let origin;
const assets = new Map([
  ['index.html', 'text/html'],
  ['app.js', 'text/javascript'],
  ['style.css', 'text/css'],
  ['admin.html', 'text/html'],
  ['admin.js', 'text/javascript'],
  ['admin.css', 'text/css'],
].map(([file, type]) => ['/' + file, [readFileSync(new URL('../public/' + file, import.meta.url)), type]]));
if (mvp) {
  // Same page and design; only the demo wording differs.
  const page = assets.get('/index.html');
  page[0] = Buffer.from([
    ['Polis Akademiyası · Lokal demo', 'Polis Akademiyası · Məlumat köməkçisi'],
    ['Brauzer demosu · WhatsApp-a bağlı deyil · dəyişə bilən qəbul məlumatları məhduddur',
      'Brauzer çatı · WhatsApp-a bağlı deyil · cavablar FAQ bazasına əsaslanır'],
    ['Demo məlumat xarakterlidir. Dəyişə bilən qəbul məlumatları rəsmi təsdiqədək göstərilmir.',
      'Cavablar məlumat xarakterlidir. Dəqiq məlumat üçün rəsmi mənbəyə baxın.'],
  ].reduce((html, [from, to]) => html.replace(from, to), page[0].toString('utf8')));
}
assets.set('/', assets.get('/index.html'));
assets.set('/admin', assets.get('/admin.html'));
assets.set('/admin/', assets.get('/admin.html'));

let lanGuard;
const handle = onLan => async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Content-Security-Policy', "default-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
  const send = (status, value, type = 'application/json') => {
    const contentType = type.startsWith('text/') || type === 'application/json' ? type + '; charset=utf-8' : type;
    res.writeHead(status, { 'Content-Type': contentType });
    res.end(req.method === 'HEAD' ? undefined : type === 'application/json' ? JSON.stringify(value) : value);
  };
  if (onLan) {
    // Decided by the listener itself, never by a client header.
    const refused = lanGuard(req);
    if (refused) return send(refused[0], { error: refused[1] });
  } else if (req.headers.host !== authority || (req.headers.origin && req.headers.origin !== origin)) {
    return send(403, { error: 'Bu müraciətə icazə verilmir.' });
  }
  const path = req.url.split('?', 1)[0];
  const healthRequest = path === '/healthz' && (req.method === 'GET' || req.method === 'HEAD');
  const readinessRequest = path === '/readyz' && (req.method === 'GET' || req.method === 'HEAD');
  const webhookRequest = path === '/webhooks/whatsapp' && (req.method === 'GET' || req.method === 'POST');
  if (req.headers['x-polis-public-ingress'] !== undefined && !healthRequest && !webhookRequest) {
    return send(404, { error: 'Səhifə tapılmadı.' });
  }
  if (healthRequest) {
    return send(200, { ok: true });
  }
  if (readinessRequest) {
    try {
      const state = store.readiness();
      accessSync(dataDirectory(), constants.R_OK | constants.W_OK);
      const ready = state.database && state.revision;
      return send(ready ? 200 : 503, { ready });
    } catch { return send(503, { ready: false }); }
  }
  if (path === '/webhooks/whatsapp') {
    try { return await whatsapp.webhook(req, res, send); }
    catch { if (!res.destroyed && !res.headersSent) return send(503, { error: 'Webhook hazırda əlçatan deyil.' }); }
    return;
  }
  if (path.startsWith('/api/admin/')) {
    try { return await adminApi(req, res, path, origin, send); }
    catch { if (!res.destroyed && !res.headersSent) return send(503, { error: 'İdarəetmə xidməti hazırda əlçatan deyil.' }); }
    return;
  }
  if ((req.method === 'GET' || req.method === 'HEAD') && assets.has(path)) {
    const [body, type] = assets.get(path);
    return send(200, body, type);
  }
  if (req.method === 'GET' && path === '/api/topics') return send(200, provider.topics());
  if (req.method !== 'POST' || path !== '/api/answer') return send(404, { error: 'Səhifə tapılmadı.' });
  if (req.headers['sec-fetch-site'] === 'cross-site') {
    return send(403, { error: 'Bu müraciətə icazə verilmir.' });
  }
  if (req.headers['content-type'] !== 'application/json') return send(415, { error: 'Sorğu formatı uyğun deyil.' });
  let body;
  try {
    const chunks = [];
    let size = 0;
    for await (const chunk of req.iterator({ destroyOnReturn: false })) {
      size += chunk.length;
      if (size > 4096) {
        res.setHeader('Connection', 'close');
        return send(413, { error: 'Sorğu çox uzundur.' });
      }
      chunks.push(chunk);
    }
    body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    if (!res.destroyed) return send(400, { error: 'Sorğunu oxumaq mümkün olmadı.' });
    return;
  }
  if (!body || typeof body !== 'object' || Array.isArray(body) ||
      !Object.keys(body).every(key => key === 'question' || key === 'previousId') ||
      (Object.hasOwn(body, 'previousId') &&
        (typeof body.previousId !== 'string' || !/^FAQ-\d{3,}$/u.test(body.previousId)))) {
    return send(400, { error: 'Sorğu sahələri uyğun deyil.' });
  }
  if (typeof body.question !== 'string' || !body.question.trim() || body.question.length > 500) {
    return send(400, { error: '1–500 simvol aralığında sual yazın.' });
  }
  try {
    return send(200, await provider.answer(body.question, body.previousId));
  } catch {
    if (!res.destroyed) send(503, { error: 'Lokal xidmət hazırda əlçatan deyil.' });
  }
};
const options = { maxHeaderSize: 8192, requestTimeout: 10000 };
const server = createServer(options, handle(false));
const lanServer = lan && createServer(options, handle(true));
server.on('close', () => {
  if (lanServer?.listening) lanServer.close();
  whatsapp.stop();
  void whatsapp.drain().finally(() => store.close()).catch(() => {});
});

let canRetry = explicitPort === undefined;
server.on('error', error => {
  console.error(error.message);
  if (canRetry && ['EADDRINUSE', 'EACCES'].includes(error.code)) {
    canRetry = false;
    console.log('Sistem boş lokal port seçir.');
    server.listen(0, host);
    return;
  }
  process.exitCode = 1;
});
server.on('listening', () => {
  canRetry = false;
  authority = host + ':' + server.address().port;
  origin = 'http://' + authority;
  console.log('Polis Akademiyası ' + (mvp ? 'MVP' : 'lokal demo') + ': ' + origin + '/');
  console.log('Məzmun rejimi: ' + content);
  if (lanServer) lanServer.listen(lan.port, lan.host);
});
lanServer?.on('error', error => {
  console.error(error.code === 'EADDRINUSE' ? 'Wi-Fi portu ' + lan.port + ' artıq istifadə olunur. POLIS_LAN_PORT ilə başqa port seçin.'
    : error.code === 'EADDRNOTAVAIL' ? 'POLIS_LAN_HOST ünvanı (' + lan.host + ') bu kompüterdə tapılmadı. Wi-Fi ünvanını yoxlayın.'
      : 'Wi-Fi dinləyicisi açılmadı: ' + error.message);
  process.exitCode = 1;
  server.close();
  server.closeAllConnections();
});
lanServer?.on('listening', () => {
  const authority = lan.host + ':' + lanServer.address().port;
  lanGuard = createLanGuard(authority);
  console.log('Wi-Fi çatı (telefon üçün): http://' + authority + '/');
  console.log('Admin panel Wi-Fi-da bağlıdır, yalnız bu kompüterdə açılır.');
});
lanServer?.on('close', () => { if (server.listening) server.close(); });
server.listen(port, host);
