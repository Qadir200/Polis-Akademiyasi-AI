import { randomUUID } from 'node:crypto';
import { renameSync, rmSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { bakuDate } from './faq-repository.mjs';
import { createSnapshotStage, existingSnapshot, localDbFile } from './faq-db-paths.mjs';
import { pathToFileURL } from 'node:url';
import { redactSnapshotQueue } from './whatsapp-queue-store.mjs';
import { openFaqRepository } from './faq-repository.mjs';
import { normalize } from './answer-provider.mjs';
import { validateFaqRow } from './faq-store.mjs';

function inspect(source) {
  source.exec('PRAGMA trusted_schema = OFF');
  const valid = source.prepare('PRAGMA quick_check').all().every(row => row.quick_check === 'ok') &&
    source.prepare('PRAGMA integrity_check').all().every(row => row.integrity_check === 'ok');
  const required = ['faq', 'revision', 'admin_account', 'ai_settings', 'gemini_settings', 'wa_settings'];
  const tables = new Set(source.prepare("SELECT name FROM sqlite_schema WHERE type = 'table'").all().map(row => row.name));
  if (!valid || required.some(name => !tables.has(name))) throw new Error('FAQ ehtiyat nüsxəsi uyğun deyil.');
  const revision = source.prepare('SELECT value FROM revision WHERE slot = 1').get()?.value;
  const seed = openFaqRepository();
  const rows = source.prepare('SELECT id, question_key, body FROM faq').all();
  const ids = new Set(rows.map(row => row.id));
  if (!Number.isSafeInteger(revision) || revision < 1 || !Array.from({ length: 245 }, (_, index) =>
    ids.has('FAQ-' + String(index + 1).padStart(3, '0'))).every(Boolean)) {
    throw new Error('İlkin FAQ qeydləri və ya reviziya uyğun deyil.');
  }
  for (const row of rows) {
    let body;
    try { body = JSON.parse(row.body); } catch { throw new Error('Zədələnmiş FAQ qeydi var.'); }
    if (body?.id !== row.id || normalize(body.question) !== row.question_key) throw new Error('Zədələnmiş FAQ qeydi var.');
    validateFaqRow(body, seed.metadata, { allowLegacy: true });
  }
  for (const table of ['ai_settings', 'gemini_settings']) {
    const body = source.prepare('SELECT body FROM ' + table + ' WHERE slot = 1').get()?.body;
    if (body !== undefined) {
      let value;
      try { value = JSON.parse(body); } catch { throw new Error('AI parametrləri zədələnib.'); }
      if (!value || typeof value !== 'object' || typeof value.enabled !== 'boolean') throw new Error('AI parametrləri zədələnib.');
    }
  }
  const whatsapp = source.prepare('SELECT enabled, mode FROM wa_settings WHERE slot = 1').get();
  if (whatsapp && (![0, 1].includes(whatsapp.enabled) || !['demo', 'real'].includes(whatsapp.mode))) {
    throw new Error('WhatsApp parametrləri zədələnib.');
  }
  for (const account of source.prepare('SELECT username, password_hash FROM admin_account').all()) {
    if (!/^[a-z0-9._-]{3,40}$/u.test(account.username) ||
        !/^scrypt-32768-8-1\$[a-f0-9]{32}\$[a-f0-9]{128}$/u.test(account.password_hash)) {
      throw new Error('Admin hesabı zədələnib.');
    }
  }
  return { revision, total: rows.length };
}

export function validateFaqBackupFile(path) {
  const source = new DatabaseSync(path, { readOnly: true });
  try { return inspect(source); } finally { source.close(); }
}

export function restoreFaqBackup(backup, env = process.env) {
  const source = new DatabaseSync(existingSnapshot('backup', backup, env), { readOnly: true });
  try {
    inspect(source);
    const suffix = bakuDate() + '-' + randomUUID() + '.sqlite';
    const name = 'faq-restored-' + suffix;
    const path = createSnapshotStage('faq-restore-stage-' + suffix, env);
    try {
      source.prepare('VACUUM INTO ?').run(path);
      const target = new DatabaseSync(path);
      try {
        target.exec('PRAGMA trusted_schema = OFF; PRAGMA secure_delete = ON; BEGIN IMMEDIATE');
        const has = target.prepare("SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = ?");
        if (has.get('ai_settings')) target.exec("UPDATE ai_settings SET body = json_set(body, '$.enabled', json('false'))");
        if (has.get('gemini_settings')) target.exec("UPDATE gemini_settings SET body = json_set(body, '$.enabled', json('false'))");
        if (has.get('wa_settings')) target.exec('UPDATE wa_settings SET enabled = 0');
        redactSnapshotQueue(target, Date.now());
        target.exec('COMMIT');
      } finally { target.close(); }
      renameSync(path, localDbFile(name, env));
      return name;
    } finally { rmSync(path, { force: true }); }
  } finally { source.close(); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { console.log(restoreFaqBackup(process.argv[2])); }
  catch {
    console.error('Bərpa tamamlanmadı. Layihə qovluğundakı etibarlı FAQ ehtiyat nüsxəsini seçin.');
    process.exitCode = 1;
  }
}
