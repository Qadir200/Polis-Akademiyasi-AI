import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createManagedBackup, decryptBackup } from '../src/backup-operations.mjs';
import { localDbFile } from '../src/faq-db-paths.mjs';
import { restoreFaqBackup, validateFaqBackupFile } from '../src/faq-restore.mjs';
import { openFaqStore } from '../src/faq-store.mjs';
import { createRagService } from '../src/rag-service.mjs';
import { operationalSnapshot } from '../src/operations-check.mjs';
import { validateProductionConfig } from '../src/production-config.mjs';

const temporary = t => {
  const path = mkdtempSync(join(tmpdir(), 'polis-production-'));
  t.after(() => rmSync(path, { recursive: true, force: true }));
  return path;
};

test('Demo-safe policy köhnə dövr və qismən təsdiqli məzmunu saxlayır, stabil FAQ-nı göstərir', async t => {
  const store = openFaqStore({ memory: true });
  t.after(() => store.close());
  const demo = createRagService(store, { date: () => '2026-12-14', demoSafe: true });
  const risky = await demo.answer('Tehsil nece ildi?');
  assert.equal(risky.kind, 'stale');
  assert.equal(risky.demoSafe, true);
  assert.match(risky.message, /rəsmi yenilənmə və təsdiq/u);
  const partial = await demo.answer('Orta ixtisas təhsilim var, əyani bakalavriata müraciət edə bilərəm?');
  assert.equal(partial.kind, 'stale');
  assert.equal(demo.plan('Tehsil nece ildi?').evidence.length, 0);
  const stable = await demo.answer('Polis Akademiyası nə vaxt yaradılıb?');
  assert.equal(stable.kind, 'answer');
  assert.equal(stable.id, 'FAQ-001');
});

test('Production validator məcburi sahələri və şərti sirləri yoxlayır', t => {
  const data = temporary(t);
  const base = { NODE_ENV: 'production', PORT: '49213', POLIS_DATA_DIR: data, POLIS_AI_PROVIDER: 'gemini', POLIS_CONTENT_MODE: 'mvp',
    POLIS_GEMINI_AUTHORIZED: '0', POLIS_OPENAI_AUTHORIZED: '0', WHATSAPP_ENABLED: '0' };
  assert.equal(validateProductionConfig(base, 'app'), true);
  assert.throws(() => validateProductionConfig({ ...base, POLIS_GEMINI_AUTHORIZED: '1' }, 'app'), /GEMINI_API_KEY/u);
  assert.throws(() => validateProductionConfig({ ...base, WHATSAPP_ENABLED: '1' }, 'app'), /WHATSAPP_/u);
  const whatsapp = { ...base, WHATSAPP_ENABLED: '1', WHATSAPP_REAL_AUTHORIZED: '1',
    WHATSAPP_PHONE_NUMBER_ID: '12345601', WHATSAPP_BUSINESS_ACCOUNT_ID: '12345602',
    WHATSAPP_PUBLIC_HOST: 'whatsapp.test.example', WHATSAPP_VERIFY_TOKEN: 'synthetic-verify-token',
    WHATSAPP_APP_SECRET: 'synthetic-app-secret', WHATSAPP_ACCESS_TOKEN: 'synthetic-access-token-for-mock' };
  assert.equal(validateProductionConfig(whatsapp, 'app'), true);
  assert.throws(() => validateProductionConfig({ ...whatsapp, WHATSAPP_PUBLIC_HOST: 'https://bad.example/path',
    WHATSAPP_ACCESS_TOKEN: 'short' }, 'app'), /WHATSAPP_PUBLIC_HOST.*WHATSAPP_ACCESS_TOKEN/u);
  assert.equal(validateProductionConfig({ POLIS_BACKUP_OUTBOX: data, POLIS_BACKUP_REMOTE: 'archive:polis-ai' }, 'offsite'), true);
  assert.throws(() => validateProductionConfig({ POLIS_BACKUP_OUTBOX: data, POLIS_BACKUP_REMOTE: 'bad remote' }, 'offsite'));
});

test('Readiness və əməliyyat snapshot-u PII-siz əsas vəziyyəti qaytarır', async t => {
  const data = temporary(t);
  const env = { POLIS_DATA_DIR: data };
  const store = openFaqStore({ env });
  assert.deepEqual(store.readiness(), { database: true, revision: true });
  store.close();
  const snapshot = await operationalSnapshot(env);
  assert.equal(snapshot.ok, true);
  assert.equal(Array.isArray(snapshot.alerts), true);
  assert.equal(snapshot.database.database, true);
  assert.equal(typeof snapshot.disk.freeBytes, 'number');
  assert.equal(JSON.stringify(snapshot).includes('API_KEY'), false);
});

test('Şifrəli off-host nüsxədən test bərpası 245 FAQ-nı və təhlükəsiz sazlamaları qoruyur', async t => {
  const data = temporary(t);
  const keyPath = join(data, 'backup.key');
  const key = randomBytes(32);
  writeFileSync(keyPath, key, { mode: 0o600 });
  const env = { POLIS_DATA_DIR: data, POLIS_BACKUP_KEY_FILE: keyPath, POLIS_BACKUP_OUTBOX: join(data, 'offsite') };
  const backup = await createManagedBackup(env);
  const plain = localDbFile(backup.name, env);
  rmSync(plain);
  await decryptBackup(join(data, 'offsite', backup.encrypted), plain, key);
  assert.equal(validateFaqBackupFile(plain).total, 245);
  const restored = restoreFaqBackup(backup.name, env);
  assert.equal(existsSync(localDbFile(restored, env)), true);
  const copy = openFaqStore({ env, restored });
  assert.equal(copy.snapshot().faqs.length, 245);
  assert.equal(copy.whatsappSettings().enabled, false);
  copy.close();
});

test('Systemd, monitor, off-host və Caddy production müqavilələri mövcuddur', () => {
  const read = name => readFileSync(new URL(name, import.meta.url), 'utf8');
  const app = read('../deploy/polis-ai.service');
  const monitor = read('../deploy/polis-ai-monitor.service');
  const offsite = read('../deploy/polis-ai-offsite-backup.service');
  const caddy = read('../Caddyfile.production.example');
  assert.match(app, /Restart=always/u);
  assert.match(app, /production-config\.mjs app/u);
  assert.match(app, /operations-check\.mjs wait-ready/u);
  assert.match(monitor, /operations-check\.mjs snapshot/u);
  assert.match(offsite, /rclone copy/u);
  assert.match(offsite, /--immutable/u);
  assert.match(caddy, /protocols tls1\.2 tls1\.3/u);
  assert.doesNotMatch(caddy, /path \/readyz/u);
});
