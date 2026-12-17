import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const runtimeFiles = Object.freeze([
  'src/server.mjs', 'src/lan-access.mjs', 'src/admin-api.mjs', 'src/admin-auth.mjs', 'src/faq-store.mjs', 'src/faq-db-paths.mjs',
  'src/faq-repository.mjs', 'src/answer-provider.mjs', 'src/rag-service.mjs', 'src/hybrid-ai.mjs', 'src/grounded-answer.mjs',
  'src/openai-provider.mjs', 'src/gemini-provider.mjs', 'src/whatsapp-service.mjs', 'src/whatsapp-menu.mjs',
  'src/whatsapp-transport.mjs', 'src/whatsapp-queue-store.mjs', 'src/faq-admin.mjs', 'src/faq-restore.mjs',
  'src/backup-operations.mjs', 'src/deployment-integrity.mjs', 'src/production-config.mjs', 'src/operations-check.mjs',
  'scripts/faq_excel.py', 'data/FAQ_MASTER.json', 'config/model-config.json', 'config/content-policy.json',
  'public/index.html', 'public/app.js', 'public/style.css', 'public/admin.html', 'public/admin.js', 'public/admin.css',
  'package.json', 'package-lock.json',
]);

const digest = bytes => createHash('sha256').update(bytes).digest('hex');

function inspect(root, names) {
  const base = resolve(root);
  return names.map(name => {
    if (typeof name !== 'string' || !name.split(/[\\/]/u).every(segment =>
      segment && segment !== '.' && segment !== '..' && /^[a-zA-Z0-9_.-]+$/u.test(segment))) {
      throw new Error('Integrity fayl siyahısı uyğun deyil.');
    }
    const path = resolve(base, name);
    if (path !== base && !path.startsWith(base + '\\') && !path.startsWith(base + '/')) {
      throw new Error('Integrity fayl yolu uyğun deyil.');
    }
    const info = lstatSync(path, { throwIfNoEntry: false });
    if (!info?.isFile() || info.isSymbolicLink()) throw new Error('Integrity faylı tapılmadı: ' + name);
    const bytes = readFileSync(path);
    return { path: name, bytes: bytes.length, sha256: digest(bytes) };
  });
}

export function createIntegrityManifest(manifest, root = fileURLToPath(new URL('../', import.meta.url)), names = runtimeFiles) {
  if (!isAbsolute(manifest)) throw new Error('Integrity manifest yolu mütləq olmalıdır.');
  const parent = lstatSync(dirname(manifest), { throwIfNoEntry: false });
  if (!parent?.isDirectory() || parent.isSymbolicLink()) throw new Error('Integrity manifest qovluğu uyğun deyil.');
  const body = JSON.stringify({ version: 1, files: inspect(root, names) }, null, 2) + '\n';
  writeFileSync(manifest, body, { encoding: 'utf8', flag: 'wx', mode: 0o644 });
  return body.length;
}

export function verifyIntegrityManifest(manifest, root = fileURLToPath(new URL('../', import.meta.url)), names = runtimeFiles) {
  const info = lstatSync(manifest, { throwIfNoEntry: false });
  if (!info?.isFile() || info.isSymbolicLink() || info.size > 1_000_000) throw new Error('Integrity manifest uyğun deyil.');
  let value;
  try { value = JSON.parse(readFileSync(manifest, 'utf8')); } catch { throw new Error('Integrity manifest JSON deyil.'); }
  const expectedNames = [...names];
  if (value?.version !== 1 || !Array.isArray(value.files) || value.files.length !== expectedNames.length ||
      value.files.some((item, index) => item?.path !== expectedNames[index] || !Number.isSafeInteger(item.bytes) ||
        !/^[a-f0-9]{64}$/u.test(item.sha256))) throw new Error('Integrity manifest sxemi uyğun deyil.');
  const actual = inspect(root, expectedNames);
  for (let index = 0; index < actual.length; index += 1) {
    if (actual[index].bytes !== value.files[index].bytes || actual[index].sha256 !== value.files[index].sha256) {
      throw new Error('Deployment integrity yoxlaması uğursuz oldu: ' + actual[index].path);
    }
  }
  return true;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [command, manifest] = process.argv.slice(2);
    if (command === 'create') createIntegrityManifest(resolve(manifest ?? ''));
    else if (command === 'verify') verifyIntegrityManifest(resolve(manifest ?? ''));
    else throw new Error('Əmrlər: create <manifest> | verify <manifest>.');
    console.log(command === 'create' ? 'Integrity manifest yaradıldı.' : 'Deployment integrity təsdiqləndi.');
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
