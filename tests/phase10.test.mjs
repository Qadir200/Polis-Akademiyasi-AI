import assert from 'node:assert/strict';
import { readFileSync, unlinkSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { createAdminAuth, hashPassword } from '../src/admin-auth.mjs';
import { localDbFile } from '../src/faq-db-paths.mjs';
import { restoreFaqBackup } from '../src/faq-restore.mjs';
import { openFaqStore } from '../src/faq-store.mjs';

const day = 86_400_000;

test('Ehtiyat nüsxə növbə yükünü daşımır və bərpa dublikat yaratmır', t => {
  const source = openFaqStore({ memory: true });
  t.after(() => source.close());
  const payload = Buffer.from('synthetic-opaque-payload-snapshot-regression');
  const job = { key: 'synthetic-incoming', payload, expires: Date.now() + day };
  assert.equal(source.whatsappQueue.enqueue('demo', [job], Date.now(), 128), true);
  const backup = source.backup();
  t.after(() => unlinkSync(localDbFile(backup)));
  assert.equal(source.whatsappQueue.summary('demo').pending, 1);
  const bytes = readFileSync(localDbFile(backup));
  assert.equal(bytes.includes(payload), false);
  const snapshot = new DatabaseSync(localDbFile(backup), { readOnly: true });
  try {
    assert.equal(snapshot.prepare('SELECT payload FROM wa_queue').get().payload, null);
    assert.equal(snapshot.prepare('PRAGMA quick_check').get().quick_check, 'ok');
  } finally { snapshot.close(); }
  const restored = restoreFaqBackup(backup);
  t.after(() => unlinkSync(localDbFile(restored)));
  const target = openFaqStore({ restored });
  try {
    assert.equal(target.snapshot().faqs.length, 245);
    assert.equal(target.whatsappTotals('demo').failed, 1);
    assert.equal(target.whatsappQueue.enqueue('demo', [job], Date.now(), 128), true);
    assert.equal(target.whatsappTotals('demo').duplicates, 1);
    assert.equal(target.whatsappQueue.summary('demo').pending, 0);
  } finally { target.close(); }
});

test('SQLite növbəsi 500 təqdimetmədə limiti, davamlılığı və vaxtı bitmiş qeydlərin silinməsini qoruyur', t => {
  const seed = openFaqStore({ memory: true });
  const backup = seed.backup();
  seed.close();
  t.after(() => unlinkSync(localDbFile(backup)));
  const restored = restoreFaqBackup(backup);
  t.after(() => unlinkSync(localDbFile(restored)));
  const epoch = Date.now();
  const start = performance.now();
  let store = openFaqStore({ restored });
  try {
    let admitted = 0;
    for (let index = 0; index < 500; index++) {
      admitted += Number(store.whatsappQueue.enqueue('demo',
        [{ key: 'in-' + index, payload: Buffer.from([2]), expires: epoch + day }], epoch, 128));
    }
    assert.equal(admitted, 128);
    assert.equal(store.whatsappQueue.summary('demo').pending, 128);
    store.close();
    store = openFaqStore({ restored });
    const queue = store.whatsappQueue;
    assert.equal(queue.summary('demo').pending, 128);
    for (let index = 0; index < 128; index++) {
      const job = queue.claim('demo', epoch);
      assert.equal(job.digest, 'in-' + index);
      assert.ok(queue.sending(job, epoch, Buffer.from([3])));
      assert.ok(queue.complete(job, 'out-' + index, epoch, 'navigation'));
    }
    assert.equal(queue.summary('demo').pending, 0);
    assert.equal(store.whatsappTotals('demo').accepted, 128);
    queue.prune(epoch + 9 * day, epoch + day);
    const inspector = new DatabaseSync(localDbFile(restored), { readOnly: true });
    try {
      for (const sql of ['SELECT count(*) AS total FROM wa_queue', 'SELECT count(*) AS total FROM wa_events']) {
        assert.equal(inspector.prepare(sql).get().total, 0);
      }
    } finally { inspector.close(); }
    assert.equal(store.whatsappTotals('demo').accepted, 128);
    t.diagnostic('500 SQLite təqdimetməsi, 372 limit rəddi, 128 tamamlanmış iş: ' +
      (performance.now() - start).toFixed(1) + ' ms');
  } finally { store.close(); }
});

test('Admin sessiyası ikinci girişdə və çıxışda etibarsız olur', async () => {
  const store = openFaqStore({ memory: true });
  try {
    const password = 'Local-synthetic-test-password';
    const firstHash = await hashPassword(password);
    assert.notEqual(firstHash, await hashPassword(password));
    store.createAccount('audit-test', firstHash);
    const auth = createAdminAuth(store);
    let header;
    const response = { setHeader: (_name, value) => { header = value; } };
    const login = async () => {
      assert.equal(await auth.login({ headers: {} }, response, 'audit-test', password), 200);
      assert.match(header, /HttpOnly; SameSite=Strict; Max-Age=3600/u);
      return { headers: { cookie: header.split(';', 1)[0] } };
    };
    const first = await login();
    const second = await login();
    assert.equal(auth.username(first), undefined);
    assert.equal(auth.username(second), 'audit-test');
    auth.logout(second, response);
    assert.equal(auth.username(second), undefined);
    assert.match(header, /Max-Age=0/u);
  } finally { store.close(); }
});
