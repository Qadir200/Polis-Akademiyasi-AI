import { createCipheriv, createDecipheriv, randomBytes, randomUUID } from 'node:crypto';
import { appendFileSync, chmodSync, createReadStream, createWriteStream, lstatSync, mkdirSync,
  openSync, closeSync, readFileSync, readSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, relative, resolve } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { pathToFileURL } from 'node:url';
import { dataDirectory, localDbFile, snapshotName } from './faq-db-paths.mjs';
import { openFaqStore } from './faq-store.mjs';
import { validateFaqBackupFile } from './faq-restore.mjs';

const magic = Buffer.from('PAIBAK01', 'ascii');
const headerSize = magic.length + 12 + 8;
const tagSize = 16;

function integer(value, fallback, minimum, maximum) {
  const parsed = value === undefined || value === '' ? fallback : Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < minimum || parsed > maximum) throw new Error('Backup limit parametri uyğun deyil.');
  return parsed;
}

export function readBackupKey(path) {
  const info = lstatSync(path, { throwIfNoEntry: false });
  if (!info?.isFile() || info.isSymbolicLink() || (process.platform !== 'win32' && (info.mode & 0o077) !== 0)) {
    throw new Error('Backup açar faylı adi və yalnız sahibi üçün oxuna bilən olmalıdır.');
  }
  const raw = readFileSync(path);
  const text = raw.toString('utf8').trim();
  const key = /^[a-f0-9]{64}$/iu.test(text) ? Buffer.from(text, 'hex') : raw.length === 32 ? raw : undefined;
  if (!key || key.length !== 32) throw new Error('Backup açarı 32 bayt və ya 64 hex simvol olmalıdır.');
  return key;
}

export async function encryptBackup(source, target, key) {
  const sourceInfo = lstatSync(source, { throwIfNoEntry: false });
  if (!sourceInfo?.isFile() || sourceInfo.isSymbolicLink() || key.length !== 32) throw new Error('Şifrələmə girişi uyğun deyil.');
  if (lstatSync(target, { throwIfNoEntry: false })) throw new Error('Şifrəli backup artıq mövcuddur.');
  const iv = randomBytes(12);
  const size = Buffer.alloc(8);
  size.writeBigUInt64BE(BigInt(sourceInfo.size));
  const header = Buffer.concat([magic, iv, size]);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(header);
  const stage = target + '.stage-' + randomUUID();
  try {
    const output = createWriteStream(stage, { flags: 'wx', mode: 0o600 });
    output.write(header);
    await pipeline(createReadStream(source), cipher, output);
    appendFileSync(stage, cipher.getAuthTag());
    chmodSync(stage, 0o600);
    renameSync(stage, target);
    return target;
  } finally { rmSync(stage, { force: true }); }
}

export async function decryptBackup(source, target, key) {
  const info = lstatSync(source, { throwIfNoEntry: false });
  if (!info?.isFile() || info.isSymbolicLink() || info.size <= headerSize + tagSize || key.length !== 32) {
    throw new Error('Şifrəli backup formatı uyğun deyil.');
  }
  if (lstatSync(target, { throwIfNoEntry: false })) throw new Error('Deşifrə hədəfi artıq mövcuddur.');
  const handle = openSync(source, 'r');
  const header = Buffer.alloc(headerSize);
  const tag = Buffer.alloc(tagSize);
  try {
    readSync(handle, header, 0, header.length, 0);
    readSync(handle, tag, 0, tag.length, info.size - tagSize);
  } finally { closeSync(handle); }
  if (!header.subarray(0, magic.length).equals(magic)) throw new Error('Şifrəli backup başlığı uyğun deyil.');
  const expected = Number(header.readBigUInt64BE(magic.length + 12));
  if (!Number.isSafeInteger(expected) || expected < 1 || expected !== info.size - headerSize - tagSize) {
    throw new Error('Şifrəli backup ölçüsü uyğun deyil.');
  }
  const decipher = createDecipheriv('aes-256-gcm', key, header.subarray(magic.length, magic.length + 12));
  decipher.setAAD(header);
  decipher.setAuthTag(tag);
  try {
    await pipeline(createReadStream(source, { start: headerSize, end: info.size - tagSize - 1 }), decipher,
      createWriteStream(target, { flags: 'wx', mode: 0o600 }));
    if (statSync(target).size !== expected) throw new Error('Deşifrə ölçüsü uyğun deyil.');
    return target;
  } catch (error) {
    rmSync(target, { force: true });
    throw new Error('Şifrəli backup autentifikasiyası uğursuz oldu.', { cause: error });
  }
}

export async function verifyEncryptedBackup(path, key) {
  const directory = join(tmpdir(), 'polis-backup-' + randomUUID());
  mkdirSync(directory, { mode: 0o700 });
  const restored = join(directory, 'verify.sqlite');
  try {
    await decryptBackup(path, restored, key);
    return validateFaqBackupFile(restored);
  } finally { rmSync(directory, { recursive: true, force: true }); }
}

function backupFiles(directory) {
  return readdirSync(directory, { withFileTypes: true }).filter(entry => entry.isFile() && snapshotName('backup', entry.name))
    .map(entry => ({ name: entry.name, path: join(directory, entry.name), modified: statSync(join(directory, entry.name)).mtimeMs }))
    .sort((a, b) => b.modified - a.modified);
}

function encryptedFiles(directory) {
  const info = lstatSync(directory, { throwIfNoEntry: false });
  if (!info) return [];
  if (!info.isDirectory() || info.isSymbolicLink()) throw new Error('Off-site outbox qovluğu uyğun deyil.');
  return readdirSync(directory, { withFileTypes: true }).filter(entry => entry.isFile() &&
      snapshotName('backup', entry.name.replace(/\.enc$/u, '')) && entry.name.endsWith('.enc'))
    .map(entry => ({ name: entry.name, path: join(directory, entry.name), modified: statSync(join(directory, entry.name)).mtimeMs }))
    .sort((a, b) => b.modified - a.modified);
}

export function applyRetention({ directory, outbox, now = Date.now(), keep = 14, days = 30, apply = false }) {
  const safeKeep = integer(keep, 14, 2, 365);
  const safeDays = integer(days, 30, 1, 3650);
  const cutoff = now - safeDays * 86_400_000;
  const candidates = [...backupFiles(directory), ...encryptedFiles(outbox)]
    .filter((item, index, all) => {
      const group = item.name.endsWith('.enc');
      const position = all.filter(other => other.name.endsWith('.enc') === group).findIndex(other => other.path === item.path);
      return position >= safeKeep && item.modified < cutoff;
    });
  if (apply) for (const item of candidates) rmSync(item.path);
  return { candidates: candidates.map(item => item.name), deleted: apply ? candidates.length : 0 };
}

function outboxDirectory(env = process.env) {
  const data = dataDirectory(env);
  const outbox = resolve(env.POLIS_BACKUP_OUTBOX?.trim() || join(data, 'offsite'));
  const rel = relative(data, outbox);
  if (!rel || rel.startsWith('..') || rel.includes(':')) throw new Error('Backup outbox data qovluğunun daxilində olmalıdır.');
  mkdirSync(outbox, { recursive: true, mode: 0o700 });
  const info = lstatSync(outbox);
  if (!info.isDirectory() || info.isSymbolicLink()) throw new Error('Backup outbox uyğun deyil.');
  return outbox;
}

export async function createManagedBackup(env = process.env) {
  const store = openFaqStore({ env });
  let name;
  try { name = store.backup(); } finally { store.close(); }
  const source = localDbFile(name, env);
  const validation = validateFaqBackupFile(source);
  const outbox = outboxDirectory(env);
  let encrypted;
  if (env.POLIS_BACKUP_KEY_FILE?.trim()) {
    const key = readBackupKey(env.POLIS_BACKUP_KEY_FILE.trim());
    encrypted = join(outbox, name + '.enc');
    await encryptBackup(source, encrypted, key);
    await verifyEncryptedBackup(encrypted, key);
  }
  const retention = applyRetention({ directory: dataDirectory(env), outbox,
    keep: env.POLIS_BACKUP_KEEP, days: env.POLIS_BACKUP_RETENTION_DAYS,
    apply: env.POLIS_BACKUP_RETENTION_APPLY === '1' });
  return { name, encrypted: encrypted && basename(encrypted), validation, retention };
}

export async function checkBackupHealth(env = process.env, now = Date.now()) {
  const directory = dataDirectory(env);
  const [latest] = backupFiles(directory);
  if (!latest) throw new Error('Yoxlanacaq backup tapılmadı.');
  const maxAge = integer(env.POLIS_BACKUP_MAX_AGE_HOURS, 36, 1, 24 * 30);
  if (latest.modified < now - maxAge * 3_600_000) throw new Error('Son backup köhnədir.');
  const validation = validateFaqBackupFile(latest.path);
  if (env.POLIS_BACKUP_KEY_FILE?.trim()) {
    const key = readBackupKey(env.POLIS_BACKUP_KEY_FILE.trim());
    const encrypted = join(outboxDirectory(env), latest.name + '.enc');
    await verifyEncryptedBackup(encrypted, key);
  }
  return { name: latest.name, ageHours: Math.max(0, (now - latest.modified) / 3_600_000), validation };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const command = process.argv[2];
    const result = command === 'create' ? await createManagedBackup() : command === 'check' ? await checkBackupHealth() : undefined;
    if (!result) throw new Error('Əmrlər: create | check.');
    console.log(JSON.stringify(result));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
