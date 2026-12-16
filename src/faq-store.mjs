import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { renameSync, rmSync } from 'node:fs';
import { createSnapshotStage, existingSnapshot, localDbFile, primaryDatabaseFile } from './faq-db-paths.mjs';
import { bakuDate, officialUrl, openFaqRepository } from './faq-repository.mjs';
import { normalize } from './answer-provider.mjs';
import { initWhatsappQueue, redactSnapshotQueue, whatsappQueue } from './whatsapp-queue-store.mjs';

export const validDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/u.test(value) &&
  !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
export const unansweredKinds = Object.freeze(['unavailable', 'stale', 'conflict']);
const compatibleText = value => !/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uD800-\uDFFF\uFFFE\uFFFF]/u.test(value);

export function validateFaqRow(row, metadata, { allowLegacy = false } = {}) {
  const text = (key, limit) => typeof row?.[key] === 'string' && row[key].trim().length > 0 &&
    row[key].length <= limit && compatibleText(row[key]);
  const validText = text('question', 500) && text('answer', 4000) && text('source_name', 500) && text('source_url', 2000);
  if (!validText) throw new Error('FAQ mətn sahələri və uzunluqlarını yoxlayın.');
  const timeSensitive = row.category_code === 'B' &&
    (/\/announces\/view\//u.test(row.source_url) ||
      /\b(?:kecid bal|yer say|qebul tarix|sened qebulu|son tarix)\w*/u.test(normalize(row.question)));
  if (!/^FAQ-\d{3,}$/u.test(row.id) || !Object.hasOwn(metadata.category_codes, row.category_code) ||
      row.category !== metadata.category_codes[row.category_code] || !normalize(row.question) ||
      !['published', 'needs_review', 'archived'].includes(row.status) ||
      !(allowLegacy ? ['verified', 'partially_verified', 'unverified'] : ['verified', 'unverified']).includes(row.confidence) ||
      (!allowLegacy && row.public_content !== undefined && typeof row.public_content !== 'boolean') ||
      !['keywords', 'alternative_questions'].every(key => Array.isArray(row[key]) &&
        row[key].length <= 60 && row[key].every(value => typeof value === 'string' && value.trim() && value.length <= 500 && compatibleText(value))) ||
      !['subcategory', 'notes'].every(key => row[key] == null ||
        (typeof row[key] === 'string' && row[key].length <= 4000 && compatibleText(row[key]))) ||
      !officialUrl(row.source_url) || !validDate(row.last_verified) ||
      (row.admission_scope != null && !['general', 'cycle'].includes(row.admission_scope)) ||
      (!allowLegacy && timeSensitive && row.admission_scope !== 'cycle') ||
      (row.academic_year != null && !/^20\d{2}\/20\d{2}$/u.test(row.academic_year)) ||
      (row.admission_scope === 'cycle' && (!row.academic_year || !validDate(row.valid_from) ||
        !validDate(row.valid_through) || row.valid_from > row.valid_through))) {
    throw new Error('FAQ sahələri, mənbə və qüvvədəolma tarixlərini yoxlayın.');
  }
  return row;
}

export function openFaqStore({ memory = false, env = process.env, restored = env.POLIS_FAQ_RESTORE_FILE } = {}) {
  const seed = openFaqRepository();
  const path = memory ? ':memory:' : restored ? existingSnapshot('restored', restored, env) : primaryDatabaseFile(env);
  const store = new DatabaseSync(path);
  store.exec('PRAGMA busy_timeout = 5000; PRAGMA trusted_schema = OFF; PRAGMA secure_delete = ON');
  if (!memory) store.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL');
  function transaction(action, mode = 'IMMEDIATE') {
    store.exec('BEGIN ' + mode);
    try {
      const result = action();
      store.exec('COMMIT');
      return result;
    } catch (error) {
      store.exec('ROLLBACK');
      throw error;
    }
  }
  transaction(() => {
    store.exec('CREATE TABLE IF NOT EXISTS faq (id TEXT PRIMARY KEY NOT NULL, question_key TEXT UNIQUE NOT NULL, body TEXT NOT NULL) STRICT');
    store.exec('CREATE TABLE IF NOT EXISTS revision (slot INTEGER PRIMARY KEY CHECK(slot = 1), value INTEGER NOT NULL) STRICT');
    store.exec("CREATE TABLE IF NOT EXISTS unanswered_totals (kind TEXT PRIMARY KEY NOT NULL CHECK(kind IN ('unavailable', 'stale', 'conflict')), count INTEGER NOT NULL CHECK(count >= 0)) STRICT");
    store.exec('CREATE TABLE IF NOT EXISTS admin_account (username TEXT PRIMARY KEY NOT NULL, password_hash TEXT NOT NULL) STRICT');
    store.exec('CREATE TABLE IF NOT EXISTS faq_history (seq INTEGER PRIMARY KEY, changed_at TEXT NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, faq_id TEXT NOT NULL, before_json TEXT, after_json TEXT) STRICT');
    store.exec('CREATE TABLE IF NOT EXISTS request_totals (kind TEXT PRIMARY KEY NOT NULL, count INTEGER NOT NULL) STRICT');
    store.exec('CREATE TABLE IF NOT EXISTS topic_totals (category TEXT PRIMARY KEY NOT NULL, count INTEGER NOT NULL) STRICT');
    store.exec('CREATE TABLE IF NOT EXISTS ai_settings (slot INTEGER PRIMARY KEY CHECK(slot = 1), body TEXT NOT NULL) STRICT');
    store.exec('CREATE TABLE IF NOT EXISTS gemini_settings (slot INTEGER PRIMARY KEY CHECK(slot = 1), body TEXT NOT NULL) STRICT');
    store.exec('CREATE TABLE IF NOT EXISTS ai_answer_totals (mode TEXT PRIMARY KEY NOT NULL, count INTEGER NOT NULL) STRICT');
    store.exec('CREATE TABLE IF NOT EXISTS ai_daily (day TEXT PRIMARY KEY NOT NULL, committed INTEGER NOT NULL, measured INTEGER NOT NULL, input_tokens INTEGER NOT NULL, output_tokens INTEGER NOT NULL, calls INTEGER NOT NULL) STRICT');
    store.exec('CREATE TABLE IF NOT EXISTS ai_latency (day TEXT NOT NULL, model TEXT NOT NULL, responses INTEGER NOT NULL, total_ms INTEGER NOT NULL, max_ms INTEGER NOT NULL, timeouts INTEGER NOT NULL, PRIMARY KEY(day, model)) STRICT');
    store.exec('CREATE TABLE IF NOT EXISTS ai_minutes (minute INTEGER PRIMARY KEY, calls INTEGER NOT NULL) STRICT');
    store.exec('CREATE TABLE IF NOT EXISTS wa_settings (slot INTEGER PRIMARY KEY CHECK(slot = 1), enabled INTEGER NOT NULL, mode TEXT NOT NULL) STRICT');
    store.exec('CREATE TABLE IF NOT EXISTS wa_events (mode TEXT NOT NULL, direction TEXT NOT NULL, digest TEXT NOT NULL, created INTEGER NOT NULL, status TEXT NOT NULL, PRIMARY KEY(mode, direction, digest)) STRICT');
    store.exec('CREATE INDEX IF NOT EXISTS wa_events_created ON wa_events(created)');
    store.exec('CREATE TABLE IF NOT EXISTS wa_totals (mode TEXT NOT NULL, kind TEXT NOT NULL, count INTEGER NOT NULL, PRIMARY KEY(mode, kind)) STRICT');
    initWhatsappQueue(store);
    if (!store.prepare('SELECT value FROM revision WHERE slot = 1').get()) {
      const insert = store.prepare('INSERT INTO faq VALUES (?, ?, ?)');
      for (const row of seed.faqs) insert.run(row.id, normalize(row.question), JSON.stringify(row));
      store.exec('INSERT INTO revision VALUES (1, 1)');
    }
  });
  const readRevision = store.prepare('SELECT value FROM revision WHERE slot = 1');
  const revision = () => readRevision.get().value;
  const select = store.prepare('SELECT body FROM faq WHERE id = ?');
  const increment = store.prepare('INSERT INTO unanswered_totals VALUES (?, ?) ON CONFLICT(kind) DO UPDATE SET count = count + excluded.count');
  const validate = row => validateFaqRow(row, seed.metadata);
  function history(actor, action, id, before, after) {
    store.prepare('INSERT INTO faq_history (changed_at, actor, action, faq_id, before_json, after_json) VALUES (?, ?, ?, ?, ?, ?)')
      .run(new Date().toISOString(), actor, action, id, before, after);
  }
  function change(type, id, input, actor, expected) {
      if (typeof id !== 'string' || !/^FAQ-\d{3,}$/u.test(id)) throw new Error('FAQ ID-si uyğun deyil.');
      const existing = select.get(id);
      const old = existing && JSON.parse(existing.body);
      if (type === 'add' || type === 'import' ? existing : !existing) throw new Error('FAQ ID-si uyğun deyil və ya artıq mövcuddur.');
      if (expected !== undefined && expected !== revision()) throw new Error('Baza dəyişib. Siyahını yeniləyin və yenidən cəhd edin.');
      if (type === 'approve' && old.status !== 'needs_review') throw new Error('Yalnız baxış gözləyən qeyd təsdiqlənə bilər.');
      let row;
      if (type === 'add' || type === 'edit' || type === 'import') {
        if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('FAQ obyekti tələb olunur.');
        const draft = { ...old };
        for (const key of ['question', 'answer', 'category_code', 'subcategory', 'source_name', 'source_url',
          'last_verified', 'academic_year', 'keywords', 'alternative_questions', 'notes',
          'admission_scope', 'valid_from', 'valid_through']) {
          if (Object.hasOwn(input, key)) draft[key] = input[key];
        }
        row = { ...draft, id, category: seed.metadata.category_codes[draft.category_code],
          status: 'needs_review', confidence: 'unverified', public_content: false };
        validate(row);
      } else if (type === 'approve') {
        validate(old);
        if (old.last_verified > bakuDate()) throw new Error('Yoxlama tarixi gələcəkdə ola bilməz.');
        row = { ...old, confidence: 'verified', status: 'published', public_content: true };
      } else if (type === 'archive') {
        row = { ...old, status: 'archived' };
      } else {
        throw new Error('Naməlum FAQ əməliyyatı.');
      }
      const key = normalize(row.question);
      if (store.prepare('SELECT id FROM faq WHERE question_key = ? AND id <> ?').get(key, id)) {
        throw new Error('Normallaşdırılmış əsas sual artıq mövcuddur.');
      }
      if (type === 'add' || type === 'import') store.prepare('INSERT INTO faq VALUES (?, ?, ?)').run(id, key, JSON.stringify(row));
      else store.prepare('UPDATE faq SET question_key = ?, body = ? WHERE id = ?').run(key, JSON.stringify(row), id);
      store.exec('UPDATE revision SET value = value + 1 WHERE slot = 1');
      history(actor, type, id, existing?.body ?? null, JSON.stringify(row));
  }
  function countUnanswered(kinds) {
    for (const kind of unansweredKinds) {
      const count = kinds.filter(value => value === kind).length;
      if (count) increment.run(kind, count);
    }
  }
  const countRequest = store.prepare('INSERT INTO request_totals VALUES (?, 1) ON CONFLICT(kind) DO UPDATE SET count = count + 1');
  const countTopic = store.prepare('INSERT INTO topic_totals VALUES (?, 1) ON CONFLICT(category) DO UPDATE SET count = count + 1');
  const countMode = store.prepare('INSERT INTO ai_answer_totals VALUES (?, 1) ON CONFLICT(mode) DO UPDATE SET count = count + 1');
  const daySpend = store.prepare('SELECT committed FROM ai_daily WHERE day = ?');
  const sumUsage = store.prepare('SELECT COALESCE(SUM(committed), 0) AS committed, COALESCE(SUM(measured), 0) AS measured, COALESCE(SUM(input_tokens), 0) AS inputTokens, COALESCE(SUM(output_tokens), 0) AS outputTokens, COALESCE(SUM(calls), 0) AS calls FROM ai_daily WHERE day LIKE ?');
  const saveWa = store.prepare('INSERT OR IGNORE INTO wa_events VALUES (?, ?, ?, ?, ?)');
  const bumpWa = store.prepare('INSERT INTO wa_totals VALUES (?, ?, 1) ON CONFLICT(mode, kind) DO UPDATE SET count = count + 1');
  return {
    revision,
    readiness() {
      const check = store.prepare('PRAGMA quick_check(1)').get()?.quick_check;
      const current = revision();
      return { database: check === 'ok', revision: Number.isSafeInteger(current) && current > 0 };
    },
    snapshot() {
      return transaction(() => ({
        revision: revision(), metadata: seed.metadata,
        faqs: store.prepare('SELECT body FROM faq ORDER BY id').all().map(row => JSON.parse(row.body)),
      }), 'DEFERRED');
    },
    add: (input, actor = 'local-cli') => transaction(() => change('add', input?.id, input, actor)),
    edit: (id, input, actor = 'local-cli', expected) => transaction(() => change('edit', id, input, actor, expected)),
    approve: (id, actor = 'local-cli', expected) => transaction(() => change('approve', id, null, actor, expected)),
    archive: (id, actor = 'local-cli', expected) => transaction(() => change('archive', id, null, actor, expected)),
    importRows(rows, actor) {
      if (!Array.isArray(rows) || !rows.length || rows.length > 1000) throw new Error('İmport üçün 1–1000 FAQ qeydi tələb olunur.');
      return transaction(() => {
        for (const row of rows) change('import', row?.id, row, actor);
        return rows.length;
      });
    },
    history: () => store.prepare('SELECT seq, changed_at, actor, action, faq_id, before_json, after_json FROM faq_history ORDER BY seq DESC LIMIT 100').all(),
    account: username => store.prepare('SELECT password_hash FROM admin_account WHERE username = ?').get(username)?.password_hash,
    createAccount(username, hash) {
      store.prepare('INSERT INTO admin_account VALUES (?, ?)').run(username, hash);
    },
    recordRequest(outcomes, categories, mode = 'LOCAL_FAQ') {
      const answers = outcomes.filter(kind => kind === 'answer').length;
      const kind = outcomes.some(value => value === 'private' || value === 'restricted') ? 'blocked'
        : answers === outcomes.length ? 'answered' : answers ? 'partial' : 'unanswered';
      transaction(() => {
        countRequest.run(kind);
        countMode.run(mode);
        countUnanswered(outcomes);
        for (const code of new Set(categories)) {
          if (Object.hasOwn(seed.metadata.category_codes, code)) countTopic.run(code);
        }
      });
    },
    requestStats() {
      return {
        counts: Object.fromEntries(store.prepare('SELECT kind, count FROM request_totals').all().map(row => [row.kind, row.count])),
        topics: store.prepare('SELECT category, count FROM topic_totals ORDER BY count DESC, category').all(),
      };
    },
    aiSettings(provider) {
      const table = provider === 'gemini' ? 'gemini_settings' : 'ai_settings';
      const row = store.prepare('SELECT body FROM ' + table + ' WHERE slot = 1').get();
      return row && JSON.parse(row.body);
    },
    saveAiSettings(settings, provider) {
      const table = provider === 'gemini' ? 'gemini_settings' : 'ai_settings';
      store.prepare('INSERT INTO ' + table + ' VALUES (1, ?) ON CONFLICT(slot) DO UPDATE SET body = excluded.body')
        .run(JSON.stringify(settings));
    },
    countAi: kind => countMode.run(kind),
    aiMinuteUsed(minute) {
      return store.prepare('SELECT calls FROM ai_minutes WHERE minute = ?').get(minute)?.calls ?? 0;
    },
    reserveAi(day, amount, dayCap, monthCap, expectedSettings, rate, provider) {
      return transaction(() => {
        const table = provider === 'gemini' ? 'gemini_settings' : 'ai_settings';
        if (expectedSettings !== undefined &&
            store.prepare('SELECT body FROM ' + table + ' WHERE slot = 1').get()?.body !== expectedSettings) return false;
        const daily = daySpend.get(day)?.committed ?? 0;
        const monthly = sumUsage.get(day.slice(0, 7) + '-%').committed;
        if (daily + amount > dayCap || monthly + amount > monthCap) return false;
        if (rate) {
          const used = store.prepare('SELECT calls FROM ai_minutes WHERE minute = ?').get(rate.minute)?.calls ?? 0;
          if (used >= rate.limit) return false;
          store.prepare('DELETE FROM ai_minutes WHERE minute < ?').run(rate.minute - 2);
          store.prepare('INSERT INTO ai_minutes VALUES (?, 1) ON CONFLICT(minute) DO UPDATE SET calls = calls + 1').run(rate.minute);
        }
        store.prepare('INSERT INTO ai_daily VALUES (?, ?, 0, 0, 0, 1) ON CONFLICT(day) DO UPDATE SET committed = committed + excluded.committed, calls = calls + 1')
          .run(day, amount);
        return true;
      });
    },
    settleAi(day, reserved, cost, input, output) {
      store.prepare('UPDATE ai_daily SET committed = committed + ?, measured = measured + ?, input_tokens = input_tokens + ?, output_tokens = output_tokens + ? WHERE day = ?')
        .run(cost - reserved, cost, input, output, day);
    },
    // Daily totals per model only. Omit ms for a call that timed out.
    recordAiLatency(day, model, ms) {
      const answered = ms !== undefined, value = answered ? Math.max(0, Math.round(ms)) : 0;
      store.prepare('INSERT INTO ai_latency VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(day, model) DO UPDATE SET responses = responses + excluded.responses, total_ms = total_ms + excluded.total_ms, max_ms = MAX(max_ms, excluded.max_ms), timeouts = timeouts + excluded.timeouts')
        .run(day, model, Number(answered), value, value, Number(!answered));
    },
    aiUsage(day) {
      return {
        latency: store.prepare('SELECT model, responses, total_ms AS totalMs, max_ms AS maxMs, timeouts FROM ai_latency WHERE day = ? ORDER BY model').all(day).map(row => ({ ...row })),
        day: sumUsage.get(day), month: sumUsage.get(day.slice(0, 7) + '-%'), all: sumUsage.get('%'),
        modes: Object.fromEntries(store.prepare('SELECT mode, count FROM ai_answer_totals').all().map(row => [row.mode, row.count])),
      };
    },
    whatsappSettings() {
      const row = store.prepare('SELECT enabled, mode FROM wa_settings WHERE slot = 1').get();
      return row ? { enabled: row.enabled === 1, mode: row.mode } : { enabled: false, mode: 'demo' };
    },
    saveWhatsappSettings(enabled, mode) {
      store.prepare('INSERT INTO wa_settings VALUES (1, ?, ?) ON CONFLICT(slot) DO UPDATE SET enabled = excluded.enabled, mode = excluded.mode')
        .run(Number(enabled), mode);
    },
    whatsappQueue: whatsappQueue(store, transaction, saveWa, bumpWa),
    whatsappSimulation(outcome) {
      transaction(() => {
        bumpWa.run('simulation', 'received');
        bumpWa.run('simulation', outcome === 'failed' ? 'failed' : 'answered');
        if (outcome !== 'failed') bumpWa.run('simulation', outcome);
      });
    },
    whatsappCount: (mode, kind) => bumpWa.run(mode, kind),
    whatsappTotals(mode) {
      return Object.fromEntries(store.prepare('SELECT kind, count FROM wa_totals WHERE mode = ?').all(mode).map(row => [row.kind, row.count]));
    },
    countUnanswered(kinds) {
      transaction(() => countUnanswered(kinds));
    },
    unansweredTotals() {
      const counts = store.prepare('SELECT kind, count FROM unanswered_totals').all();
      return Object.fromEntries(unansweredKinds.map(kind => [kind, counts.find(row => row.kind === kind)?.count ?? 0]));
    },
    backup() {
      const suffix = bakuDate() + '-' + randomUUID() + '.sqlite';
      const name = 'faq-backup-' + suffix;
      const stage = createSnapshotStage('faq-backup-stage-' + suffix, env);
      try {
        store.prepare('VACUUM INTO ?').run(stage);
        const copy = new DatabaseSync(stage);
        try {
          copy.exec('PRAGMA trusted_schema = OFF; PRAGMA secure_delete = ON; BEGIN IMMEDIATE');
          redactSnapshotQueue(copy, Date.now());
          copy.exec('COMMIT');
        } finally { copy.close(); }
        renameSync(stage, localDbFile(name, env));
        return name;
      } finally {
        rmSync(stage, { force: true });
      }
    },
    close: () => store.close(),
  };
}
