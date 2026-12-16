import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derive = promisify(scrypt);
const options = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
export const validUsername = name => typeof name === 'string' && /^[a-z0-9._-]{3,40}$/u.test(name);
export const validPassword = password => typeof password === 'string' && password.length >= 12 && password.length <= 128;
const cookieName = 'polis_admin';
const lifetime = 60 * 60 * 1000;

export async function hashPassword(password) {
  if (!validPassword(password)) throw new Error('Şifrə 12–128 simvol olmalıdır.');
  const salt = randomBytes(16);
  const key = await derive(password, salt, 64, options);
  return ['scrypt-32768-8-1', salt.toString('hex'), key.toString('hex')].join('$');
}

function tokenOf(request) {
  return request.headers.cookie?.match(/(?:^|;\s*)polis_admin=([a-f0-9]{64})(?:;|$)/u)?.[1];
}

export function createAdminAuth(store) {
  const sessions = new Map();
  const attempts = new Map();
  const running = new Set();
  const cookieFlags = '; Path=/api/admin; HttpOnly; SameSite=Strict' +
    (process.env.POLIS_SECURE_COOKIES === '1' ? '; Secure' : '');
  function attempt(name, now) {
    const key = validUsername(name) ? name : '<invalid>';
    const value = attempts.get(key) ?? { failures: 0, retryAfter: 0 };
    if (now >= value.retryAfter) value.failures = 0;
    if (attempts.size >= 128 && !attempts.has(key)) attempts.delete(attempts.keys().next().value);
    attempts.set(key, value);
    return [key, value];
  }
  return {
    async login(request, response, username, password) {
      const now = Date.now();
      const [key, state] = attempt(username, now);
      if (running.has(key) || (state.failures >= 5 && now < state.retryAfter)) return 429;
      if (!validUsername(username) || !validPassword(password)) return 401;
      running.add(key);
      try {
        const stored = store.account(username);
        const match = stored?.match(/^scrypt-32768-8-1\$([a-f0-9]{32})\$([a-f0-9]{128})$/u);
        const salt = match ? Buffer.from(match[1], 'hex') : Buffer.alloc(16);
        const expected = match ? Buffer.from(match[2], 'hex') : Buffer.alloc(64);
        const actual = await derive(password, salt, 64, options);
        if (!timingSafeEqual(actual, expected) || !match) {
          state.failures += 1;
          state.retryAfter = now + Math.min(15 * 60_000, 15_000 * (2 ** Math.min(state.failures - 1, 6)));
          return 401;
        }
        attempts.delete(key);
        for (const [key, session] of sessions) {
          if (session.expires <= now || session.username === username) sessions.delete(key);
        }
        sessions.delete(tokenOf(request));
        const token = randomBytes(32).toString('hex');
        sessions.set(token, { username, expires: now + lifetime });
        response.setHeader('Set-Cookie', cookieName + '=' + token + cookieFlags + '; Max-Age=3600');
        return 200;
      } finally {
        running.delete(key);
      }
    },
    username(request) {
      const token = tokenOf(request);
      const session = sessions.get(token);
      if (session?.expires > Date.now()) return session.username;
      sessions.delete(token);
    },
    logout(request, response) {
      sessions.delete(tokenOf(request));
      response.setHeader('Set-Cookie', cookieName + '=' + cookieFlags + '; Max-Age=0');
    },
  };
}
