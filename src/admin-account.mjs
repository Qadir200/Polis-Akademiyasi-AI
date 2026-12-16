import { readFileSync } from 'node:fs';
import { openFaqStore } from './faq-store.mjs';
import { hashPassword, validUsername } from './admin-auth.mjs';

let store;
try {
  const username = process.argv[2];
  if (!validUsername(username)) throw new Error('İstifadəçi adı 3–40 kiçik latın hərfi, rəqəm və ya ._- işarəsi olmalıdır.');
  const password = JSON.parse(readFileSync(0, 'utf8'));
  const hash = await hashPassword(password);
  store = openFaqStore();
  if (store.account(username)) throw new Error('Bu istifadəçi adı artıq mövcuddur.');
  store.createAccount(username, hash);
  console.log('Admin hesabı yaradıldı.');
} catch (error) {
  console.error(error instanceof SyntaxError ? 'Şifrəni yaratma skripti ilə daxil edin.' : error.message);
  process.exitCode = 1;
} finally {
  store?.close();
}
