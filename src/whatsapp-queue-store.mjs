import { randomUUID } from 'node:crypto';

export function initWhatsappQueue(db) {
  db.exec("CREATE TABLE IF NOT EXISTS wa_queue (seq INTEGER PRIMARY KEY, mode TEXT NOT NULL, digest TEXT NOT NULL, payload BLOB, received INTEGER NOT NULL, expires INTEGER NOT NULL, available INTEGER NOT NULL, state TEXT NOT NULL, lease TEXT, lease_until INTEGER, preparations INTEGER NOT NULL DEFAULT 0, attempts INTEGER NOT NULL DEFAULT 0, finished INTEGER, error TEXT, UNIQUE(mode, digest)) STRICT");
  db.exec('CREATE INDEX IF NOT EXISTS wa_queue_work ON wa_queue(mode, state, available, seq)');
  db.exec('CREATE TABLE IF NOT EXISTS wa_early_status (mode TEXT NOT NULL, digest TEXT NOT NULL, status TEXT NOT NULL, expires INTEGER NOT NULL, PRIMARY KEY(mode, digest, status)) STRICT');
}

// A snapshot cannot establish whether an outstanding message has since been sent.
export function redactSnapshotQueue(db, now) {
  const has = db.prepare("SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = ?");
  if (!has.get('wa_queue')) return;
  const outstanding = db.prepare('SELECT mode, count(*) AS total FROM wa_queue WHERE payload IS NOT NULL GROUP BY mode').all();
  const count = db.prepare("INSERT INTO wa_totals VALUES (?, 'failed', ?) ON CONFLICT(mode, kind) DO UPDATE SET count = count + excluded.count");
  for (const row of outstanding) count.run(row.mode, row.total);
  db.prepare("UPDATE wa_queue SET state = 'uncertain', error = 'restore-review', finished = ?, payload = NULL, lease = NULL, lease_until = NULL WHERE payload IS NOT NULL").run(now);
  if (has.get('wa_early_status')) db.exec('DELETE FROM wa_early_status');
}

export function whatsappQueue(db, transaction, saveEvent, bump) {
  const rank = ['accepted', 'sent', 'failed', 'delivered', 'read'];
  function updateStatus(mode, digest, status) {
    const row = db.prepare("SELECT status FROM wa_events WHERE mode = ? AND direction = 'out' AND digest = ?").get(mode, digest);
    if (!row || rank.indexOf(status) <= rank.indexOf(row.status)) return Boolean(row);
    db.prepare("UPDATE wa_events SET status = ? WHERE mode = ? AND direction = 'out' AND digest = ?").run(status, mode, digest);
    bump.run(mode, status === 'failed' ? 'deliveryFailed' : status);
    return true;
  }
  function end(row, state, now, error = null) {
    db.prepare('UPDATE wa_queue SET state = ?, finished = ?, error = ?, payload = NULL, lease = NULL, lease_until = NULL WHERE seq = ?')
      .run(state, now, error, row.seq);
    if (state === 'failed' || state === 'uncertain') {
      bump.run(row.mode, 'failed');
      if (error === 'processing') bump.run(row.mode, 'processingFailed');
    }
    if (state === 'skipped') bump.run(row.mode, error === 'sender-limit' ? 'rateLimited' : 'skipped');
  }
  const leased = (job, state) => db.prepare('SELECT * FROM wa_queue WHERE seq = ? AND lease = ? AND state = ?')
    .get(job.seq, job.lease, state);
  return {
    enqueue(mode, jobs, now, capacity) {
      return transaction(() => {
        const has = db.prepare("SELECT 1 FROM wa_events WHERE mode = ? AND direction = 'in' AND digest = ? UNION ALL SELECT 1 FROM wa_queue WHERE mode = ? AND digest = ?");
        const novel = new Set(jobs.filter(job => !has.get(mode, job.key, mode, job.key)).map(job => job.key));
        const pending = db.prepare('SELECT count(*) AS total FROM wa_queue WHERE mode = ? AND payload IS NOT NULL').get(mode).total;
        if (pending + novel.size > capacity && novel.size) return false;
        const insert = db.prepare("INSERT INTO wa_queue (mode, digest, payload, received, expires, available, state) VALUES (?, ?, ?, ?, ?, ?, 'pending')");
        for (const job of jobs) {
          if (has.get(mode, job.key, mode, job.key)) { bump.run(mode, 'duplicates'); continue; }
          saveEvent.run(mode, 'in', job.key, now, 'accepted');
          insert.run(mode, job.key, job.payload, now, job.expires, now);
          bump.run(mode, 'received');
        }
        return true;
      });
    },
    maintain(now) {
      transaction(() => {
        for (const row of db.prepare("SELECT seq, mode FROM wa_queue WHERE state = 'sending' AND lease_until <= ?").all(now)) {
          end(row, 'uncertain', now, 'send-uncertain');
        }
        for (const row of db.prepare("SELECT seq, mode FROM wa_queue WHERE expires <= ? AND (state = 'pending' OR (state = 'preparing' AND lease_until <= ?))").all(now, now)) {
          end(row, 'skipped', now, 'expired');
        }
        for (const row of db.prepare("SELECT seq, mode FROM wa_queue WHERE state = 'preparing' AND lease_until <= ? AND preparations >= 3").all(now)) {
          end(row, 'failed', now, 'processing');
        }
        db.prepare("UPDATE wa_queue SET state = 'pending', lease = NULL, lease_until = NULL WHERE state = 'preparing' AND lease_until <= ?").run(now);
      });
    },
    claim(mode, now) {
      return transaction(() => {
        // One worker at a time for each mode preserves the order of accepted messages.
        if (db.prepare("SELECT 1 FROM wa_queue WHERE mode = ? AND state IN ('preparing', 'sending') LIMIT 1").get(mode)) return;
        const row = db.prepare("SELECT * FROM wa_queue WHERE mode = ? AND state = 'pending' ORDER BY seq LIMIT 1").get(mode);
        if (!row || row.available > now) return;
        const lease = randomUUID();
        db.prepare("UPDATE wa_queue SET state = 'preparing', lease = ?, lease_until = ?, preparations = preparations + 1 WHERE seq = ?")
          .run(lease, now + 90_000, row.seq);
        return { ...row, lease, preparations: row.preparations + 1 };
      });
    },
    sending(job, now, payload) {
      return db.prepare("UPDATE wa_queue SET state = 'sending', lease_until = ?, attempts = attempts + 1, payload = ? WHERE seq = ? AND state = 'preparing' AND lease = ? AND lease_until > ? AND attempts < 2")
        .run(now + 30_000, payload, job.seq, job.lease, now).changes === 1;
    },
    retry(job, state, now, delay) {
      return transaction(() => {
        const row = leased(job, state);
        if (!row) return false;
        if (state === 'sending' && row.attempts >= 2) return false;
        if (state === 'preparing' && row.preparations >= 2 && delay > 0) return false;
        db.prepare("UPDATE wa_queue SET state = 'pending', available = ?, lease = NULL, lease_until = NULL WHERE seq = ?")
          .run(now + delay, row.seq);
        if (state === 'sending') bump.run(row.mode, 'apiRetries');
        return true;
      });
    },
    finish(job, leaseState, finalState, now, error) {
      return transaction(() => {
        const row = leased(job, leaseState);
        if (row) end(row, finalState, now, error);
      });
    },
    complete(job, digest, now, outcome) {
      return transaction(() => {
        const row = leased(job, 'sending');
        if (!row) return false;
        if (saveEvent.run(row.mode, 'out', digest, now, 'accepted').changes) {
          bump.run(row.mode, 'accepted');
          bump.run(row.mode, outcome);
        }
        const early = db.prepare('SELECT status FROM wa_early_status WHERE mode = ? AND digest = ? AND expires > ?')
          .all(row.mode, digest, now).sort((a, b) => rank.indexOf(a.status) - rank.indexOf(b.status));
        for (const item of early) updateStatus(row.mode, digest, item.status);
        db.prepare('DELETE FROM wa_early_status WHERE mode = ? AND digest = ?').run(row.mode, digest);
        end(row, 'accepted', now);
        return true;
      });
    },
    status(mode, digest, status, now) {
      return transaction(() => {
        if (!updateStatus(mode, digest, status) &&
            db.prepare("SELECT 1 FROM wa_queue WHERE mode = ? AND state = 'sending' LIMIT 1").get(mode)) {
          db.prepare('DELETE FROM wa_early_status WHERE expires <= ?').run(now);
          if (db.prepare('SELECT count(*) AS total FROM wa_early_status').get().total < 512) {
            db.prepare('INSERT OR IGNORE INTO wa_early_status VALUES (?, ?, ?, ?)').run(mode, digest, status, now + 30_000);
          }
        }
      });
    },
    prune(now, cutoff) {
      transaction(() => {
        db.prepare('DELETE FROM wa_early_status WHERE expires <= ?').run(now);
        db.prepare('DELETE FROM wa_queue WHERE finished < ?').run(cutoff);
        db.prepare('DELETE FROM wa_events WHERE created < ?').run(cutoff);
      });
    },
    summary(mode) {
      const metrics = db.prepare("SELECT count(CASE WHEN state = 'pending' THEN 1 END) AS pending, count(CASE WHEN state IN ('preparing', 'sending') THEN 1 END) AS active, count(CASE WHEN state = 'uncertain' THEN 1 END) AS uncertain, round(avg(CASE WHEN state = 'accepted' THEN max(0, finished - received) END)) AS meanMs FROM wa_queue WHERE mode = ?").get(mode);
      const errors = db.prepare("SELECT error, finished AS time FROM wa_queue WHERE mode = ? AND state IN ('failed', 'uncertain') ORDER BY finished DESC, seq DESC LIMIT 5")
        .all(mode).map(row => ({ ...row }));
      return { ...metrics, errors };
    },
  };
}
