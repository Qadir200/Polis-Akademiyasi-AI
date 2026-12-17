// Optional Wi-Fi listener: only the public chat page, never admin, simulator or webhook.
const octet = '(?:25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)';
const ipv4 = new RegExp('^' + octet + '(?:\\.' + octet + '){3}$', 'u');

export function lanHost(value) {
  const text = String(value ?? '').trim();
  const [a, b] = text.split('.').map(Number);
  if (!ipv4.test(text) || !(a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168))) {
    throw new Error('POLIS_LAN_HOST yalnız şəxsi IPv4 ünvanı ola bilər (10.x, 172.16–31.x, 192.168.x). Verilən dəyər qəbul edilmədi.');
  }
  return text;
}

export function lanPort(value = '49214') {
  if (!/^\d{1,5}$/u.test(value) || Number(value) > 65535) {
    throw new Error('POLIS_LAN_PORT 0–65535 aralığında tam ədəd olmalıdır.');
  }
  return Number(value);
}

const allowed = new Set(['/', '/index.html', '/app.js', '/style.css'].flatMap(path => ['GET ' + path, 'HEAD ' + path])
  .concat('GET /api/topics', 'POST /api/answer'));
export const lanAllowed = (method, path) => allowed.has(method + ' ' + path);

// Client IPs live only in this bounded map: never logged or stored.
export function createRateLimit({ limit = 30, windowMs = 60_000, maxEntries = 1000, now = Date.now } = {}) {
  const seen = new Map();
  return address => {
    const time = now();
    let entry = seen.get(address);
    if (entry && time - entry.start >= windowMs) { seen.delete(address); entry = undefined; }
    if (!entry) {
      if (seen.size >= maxEntries) {
        for (const [key, value] of seen) if (time - value.start >= windowMs) seen.delete(key);
        if (seen.size >= maxEntries) return false;
      }
      entry = { start: time, count: 0 };
      seen.set(address, entry);
    }
    entry.count += 1;
    return entry.count <= limit;
  };
}

// Returns [status, message] to refuse a request, or null to let it through.
export function createLanGuard(authority, rateLimit = createRateLimit()) {
  const origin = 'http://' + authority;
  return req => {
    if (req.headers.host !== authority || (req.headers.origin !== undefined && req.headers.origin !== origin)) {
      return [403, 'Bu müraciətə icazə verilmir.'];
    }
    if (!rateLimit(req.socket.remoteAddress)) return [429, 'Çox sorğu göndərildi. Bir dəqiqə sonra yenidən yazın.'];
    if (!lanAllowed(req.method, req.url.split('?', 1)[0])) return [404, 'Səhifə tapılmadı.'];
    return null;
  };
}
