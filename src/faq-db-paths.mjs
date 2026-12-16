import { closeSync, chmodSync, lstatSync, openSync, renameSync, rmSync } from 'node:fs';
import { isAbsolute, join, parse, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

export const applicationDirectory = fileURLToPath(new URL('../', import.meta.url)).replace(/[\\/]$/u, '');

function safeDirectory(path) {
  const resolved = resolve(path);
  if (!isAbsolute(path) || resolved === parse(resolved).root) {
    throw new Error('POLIS_DATA_DIR mütləq və ayrıca data qovluğu olmalıdır.');
  }
  const info = lstatSync(resolved, { throwIfNoEntry: false });
  if (!info?.isDirectory() || info.isSymbolicLink()) {
    throw new Error('POLIS_DATA_DIR mövcud adi qovluq olmalıdır.');
  }
  return resolved;
}

export function dataDirectory(env = process.env) {
  const configured = env.POLIS_DATA_DIR?.trim();
  return configured ? safeDirectory(configured) : applicationDirectory;
}

function safeFilename(name) {
  if (typeof name !== 'string' || !name || name.includes('/') || name.includes('\\') || name === '.' || name === '..') {
    throw new Error('Data faylının adı uyğun deyil.');
  }
  return name;
}

export const localDbFile = (name, env = process.env) => join(dataDirectory(env), safeFilename(name));
export const legacyDbFile = name => join(applicationDirectory, safeFilename(name));

export function migrateLegacyDatabase(source, target) {
  const sourcePath = resolve(source);
  const targetPath = resolve(target);
  const sourceInfo = lstatSync(sourcePath, { throwIfNoEntry: false });
  if (!sourceInfo?.isFile() || sourceInfo.isSymbolicLink()) throw new Error('Köhnə SQLite bazası adi fayl deyil.');
  if (lstatSync(targetPath, { throwIfNoEntry: false })?.isFile()) return targetPath;
  if (resolve(targetPath, '..') === parse(targetPath).root || sourcePath === targetPath) {
    throw new Error('SQLite miqrasiya yolları uyğun deyil.');
  }
  const lock = targetPath + '.migration.lock';
  const stage = targetPath + '.migration-' + randomUUID();
  let lockHandle;
  try {
    lockHandle = openSync(lock, 'wx', 0o600);
    closeSync(lockHandle);
    lockHandle = undefined;
    if (lstatSync(targetPath, { throwIfNoEntry: false })?.isFile()) return targetPath;
    const db = new DatabaseSync(sourcePath, { readOnly: true });
    try {
      db.exec('PRAGMA trusted_schema = OFF');
      if (db.prepare('PRAGMA quick_check').get().quick_check !== 'ok') throw new Error('Köhnə SQLite bazası zədəlidir.');
      db.prepare('VACUUM INTO ?').run(stage);
    } finally { db.close(); }
    const copy = new DatabaseSync(stage, { readOnly: true });
    try {
      if (copy.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok') {
        throw new Error('Miqrasiya nüsxəsinin bütövlüyü təsdiqlənmədi.');
      }
    } finally { copy.close(); }
    chmodSync(stage, 0o600);
    renameSync(stage, targetPath);
    return targetPath;
  } finally {
    if (lockHandle !== undefined) closeSync(lockHandle);
    rmSync(stage, { force: true });
    rmSync(lock, { force: true });
  }
}

export function primaryDatabaseFile(env = process.env) {
  const target = localDbFile('faq-local.sqlite', env);
  if (!env.POLIS_DATA_DIR?.trim()) return target;
  const legacy = legacyDbFile('faq-local.sqlite');
  if (!lstatSync(target, { throwIfNoEntry: false }) && lstatSync(legacy, { throwIfNoEntry: false })?.isFile()) {
    return migrateLegacyDatabase(legacy, target);
  }
  return target;
}

export function createSnapshotStage(name, env = process.env) {
  const path = localDbFile(name, env);
  closeSync(openSync(path, 'wx', 0o600));
  return path;
}

export const snapshotName = (kind, name) => typeof name === 'string' &&
  new RegExp('^faq-' + kind + '-\\d{4}-\\d{2}-\\d{2}-[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\\.sqlite$', 'u').test(name);

export function existingSnapshot(kind, name, env = process.env) {
  if (!snapshotName(kind, name)) throw new Error('Etibarlı SQLite nüsxəsinin fayl adını göstərin.');
  const candidates = [localDbFile(name, env)];
  if (dataDirectory(env) !== applicationDirectory) candidates.push(legacyDbFile(name));
  for (const path of candidates) {
    const info = lstatSync(path, { throwIfNoEntry: false });
    if (info?.isFile() && !info.isSymbolicLink()) return path;
  }
  throw new Error('Adi SQLite faylı tapılmadı.');
}
