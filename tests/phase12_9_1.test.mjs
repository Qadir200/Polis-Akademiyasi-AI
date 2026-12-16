import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync,
  utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { applyRetention, checkBackupHealth, createManagedBackup, verifyEncryptedBackup } from '../src/backup-operations.mjs';
import { createIntegrityManifest, verifyIntegrityManifest } from '../src/deployment-integrity.mjs';
import { localDbFile, migrateLegacyDatabase } from '../src/faq-db-paths.mjs';
import { restoreFaqBackup, validateFaqBackupFile } from '../src/faq-restore.mjs';
import { openFaqStore } from '../src/faq-store.mjs';

function temporary(t) {
  const path = mkdtempSync(join(tmpdir(), 'polis-hardening-'));
  t.after(() => rmSync(path, { recursive: true, force: true }));
  return path;
}

test('Legacy SQLite miqrasiyası mənbəni saxlayır və uğursuzluqda rollback edir', t => {
  const root = temporary(t);
  const source = join(root, 'legacy.sqlite');
  const target = join(root, 'data.sqlite');
  const db = new DatabaseSync(source);
  db.exec('CREATE TABLE marker(value INTEGER) STRICT; INSERT INTO marker VALUES (7)');
  db.close();
  assert.equal(migrateLegacyDatabase(source, target), target);
  assert.equal(existsSync(source), true);
  const copy = new DatabaseSync(target, { readOnly: true });
  assert.equal(copy.prepare('SELECT value FROM marker').get().value, 7);
  copy.close();
  assert.equal(migrateLegacyDatabase(source, target), target);

  const broken = join(root, 'broken.sqlite');
  const failed = join(root, 'failed.sqlite');
  writeFileSync(broken, 'not-sqlite');
  assert.throws(() => migrateLegacyDatabase(broken, failed));
  assert.equal(existsSync(failed), false);
  assert.equal(readdirSync(root).some(name => name.includes('migration.lock') || name.includes('failed.sqlite.migration-')), false);
});

test('POLIS_DATA_DIR köhnə bazanı silmədən köçürür, backup və restore yeni yolda işləyir', t => {
  const data = temporary(t);
  const env = { POLIS_DATA_DIR: data };
  const store = openFaqStore({ env });
  const backup = store.backup();
  store.close();
  assert.equal(existsSync(localDbFile('faq-local.sqlite', env)), true);
  assert.equal(validateFaqBackupFile(localDbFile(backup, env)).total, 245);
  const restored = restoreFaqBackup(backup, env);
  const copy = openFaqStore({ env, restored });
  assert.equal(copy.snapshot().faqs.length, 245);
  copy.close();
});

test('Restore semantik zədələnmiş, amma SQLite-valid FAQ backup-ını rədd edir', t => {
  const data = temporary(t);
  const env = { POLIS_DATA_DIR: data };
  const store = openFaqStore({ env });
  const backup = store.backup();
  store.close();
  const path = localDbFile(backup, env);
  const db = new DatabaseSync(path);
  const row = db.prepare("SELECT body FROM faq WHERE id = 'FAQ-001'").get();
  const body = JSON.parse(row.body);
  body.source_url = 'http://example.invalid/';
  db.prepare("UPDATE faq SET body = ? WHERE id = 'FAQ-001'").run(JSON.stringify(body));
  db.close();
  assert.throws(() => validateFaqBackupFile(path), /mənbə|sahə/iu);
  assert.throws(() => restoreFaqBackup(backup, env));
});

test('Managed backup şifrələnir, autentifikasiya olunur və köhnə backup aşkarlanır', async t => {
  const data = temporary(t);
  const key = join(data, 'backup.key');
  writeFileSync(key, randomBytes(32), { mode: 0o600 });
  const env = { POLIS_DATA_DIR: data, POLIS_BACKUP_KEY_FILE: key, POLIS_BACKUP_OUTBOX: join(data, 'offsite'),
    POLIS_BACKUP_RETENTION_APPLY: '0', POLIS_BACKUP_MAX_AGE_HOURS: '36' };
  const result = await createManagedBackup(env);
  assert.equal(result.validation.total, 245);
  const encrypted = join(data, 'offsite', result.encrypted);
  assert.equal((await verifyEncryptedBackup(encrypted, readFileSync(key))).total, 245);
  assert.equal((await checkBackupHealth(env)).validation.total, 245);
  const old = new Date(Date.now() - 48 * 3_600_000);
  utimesSync(localDbFile(result.name, env), old, old);
  await assert.rejects(checkBackupHealth(env), /köhnə/iu);
  const bytes = readFileSync(encrypted);
  bytes[bytes.length - 1] ^= 1;
  writeFileSync(encrypted, bytes);
  await assert.rejects(verifyEncryptedBackup(encrypted, readFileSync(key)), /autentifikasiya/iu);
});

test('Retention əvvəlcə dry-run edir və yalnız minimum saydan köhnə temp backup-ı silir', t => {
  const data = temporary(t);
  const outbox = join(data, 'offsite');
  mkdirSync(outbox);
  const names = Array.from({ length: 3 }, (_, index) =>
    'faq-backup-2026-01-0' + (index + 1) + '-' + randomUUID() + '.sqlite');
  const old = new Date('2026-01-01T00:00:00Z');
  for (const name of names) {
    const path = join(data, name);
    writeFileSync(path, name);
    utimesSync(path, old, old);
  }
  const dry = applyRetention({ directory: data, outbox, now: Date.parse('2026-03-01T00:00:00Z'), keep: 2, days: 30 });
  assert.equal(dry.candidates.length, 1);
  assert.equal(dry.deleted, 0);
  assert.equal(names.every(name => existsSync(join(data, name))), true);
  const applied = applyRetention({ directory: data, outbox, now: Date.parse('2026-03-01T00:00:00Z'), keep: 2, days: 30, apply: true });
  assert.equal(applied.deleted, 1);
  assert.equal(names.filter(name => existsSync(join(data, name))).length, 2);
});

test('Deployment manifesti dəyişmiş runtime faylını aşkarlayır', t => {
  const root = temporary(t);
  const manifest = join(root, 'manifest.json');
  const runtime = join(root, 'runtime.mjs');
  writeFileSync(runtime, 'export const ready = true;\n');
  createIntegrityManifest(manifest, root, ['runtime.mjs']);
  assert.equal(verifyIntegrityManifest(manifest, root, ['runtime.mjs']), true);
  writeFileSync(runtime, 'export const ready = false;\n');
  assert.throws(() => verifyIntegrityManifest(manifest, root, ['runtime.mjs']), /integrity/iu);
});

test('Systemd kodu read-only, data qovluğunu ayrıca writable və backup monitorinqini aktiv saxlayır', () => {
  const read = name => readFileSync(new URL(name, import.meta.url), 'utf8');
  const service = read('../deploy/polis-ai.service');
  const backup = read('../deploy/polis-ai-backup.service');
  const check = read('../deploy/polis-ai-backup-check.timer');
  for (const unit of [service, backup]) {
    assert.match(unit, /Environment=POLIS_DATA_DIR=\/var\/lib\/polis-ai/u);
    assert.match(unit, /ReadOnlyPaths=\/opt\/polis-akademiyasi-ai/u);
    assert.match(unit, /ReadWritePaths=\/var\/lib\/polis-ai/u);
    assert.doesNotMatch(unit, /ReadWritePaths=\/opt\/polis-akademiyasi-ai/u);
    assert.match(unit, /deployment-integrity\.mjs verify/u);
  }
  assert.match(backup, /backup-operations\.mjs create/u);
  assert.match(check, /OnUnitActiveSec=6h/u);
});
