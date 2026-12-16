import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createAdminAuth } from './admin-auth.mjs';
import { bakuDate, publicationState } from './faq-repository.mjs';

const xlsxType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const limit = 5_000_000;

function excel(action, input) {
  return new Promise((resolve, reject) => {
    const process = spawn('python', ['-I', '-B', fileURLToPath(new URL('../scripts/faq_excel.py', import.meta.url)), action],
      { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
    let bytes = 0;
    const chunks = [];
    const timeout = setTimeout(() => process.kill(), 12000);
    process.stdout.on('data', chunk => {
      bytes += chunk.length;
      if (bytes > limit) process.kill();
      else chunks.push(chunk);
    });
    process.stdin.on('error', () => {});
    process.on('error', () => reject(new Error('Excel əməliyyatı üçün python əmri tələb olunur.')));
    process.on('close', status => {
      clearTimeout(timeout);
      if (status === 0 && bytes <= limit) resolve(Buffer.concat(chunks));
      else reject(new Error('Excel faylı və ya məlumat formatı uyğun deyil.'));
    });
    process.stdin.end(input);
  });
}

async function readBody(req, maximum) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > maximum) return undefined;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function state(store, account, mvp) {
  const { faqs, metadata, revision } = store.snapshot();
  const date = bakuDate();
  const records = faqs.map(row => ({ ...row, active: publicationState(row, date, { mvp }) === 'public' }));
  return {
    account, revision, records, categories: metadata.category_codes,
    faq: { total: records.length, active: records.filter(row => row.active).length,
      pending: records.filter(row => row.status === 'needs_review').length,
      archived: records.filter(row => row.status === 'archived').length },
    request: store.requestStats(), unanswered: store.unansweredTotals(), history: store.history(),
  };
}

export function createAdminApi(store, ai, whatsapp, { mvp = false } = {}) {
  const auth = createAdminAuth(store);
  let excelBusy = false;
  async function convert(action, input) {
    if (excelBusy) throw new Error('Excel əməliyyatı davam edir.');
    excelBusy = true;
    try { return await excel(action, input); } finally { excelBusy = false; }
  }
  return async (req, res, path, origin, send) => {
    const fail = (status, error) => send(status, { error });
    const post = req.method === 'POST';
    const login = post && path === '/api/admin/login';
    const username = auth.username(req);
    if (!login && !username) return fail(401, 'Admin hesabı ilə daxil olun.');
    if (post && (req.headers.origin !== origin || req.headers['sec-fetch-site'] === 'cross-site')) {
      return fail(403, 'Sorğunun mənşəyinə icazə verilmir.');
    }
    if (req.method === 'GET' && path === '/api/admin/state') {
      return send(200, { ...state(store, username, mvp), mvp, ai: ai?.admin(), whatsapp: whatsapp?.admin() });
    }
    if (req.method === 'GET' && path === '/api/admin/export.xlsx') {
      try {
        const workbook = await convert('export', JSON.stringify(store.snapshot().faqs));
        res.setHeader('Content-Disposition', 'attachment; filename="faq-export.xlsx"');
        return send(200, workbook, xlsxType);
      } catch (error) { return fail(400, error.message); }
    }
    if (req.method === 'GET' && path === '/api/admin/export.json') {
      res.setHeader('Content-Disposition', 'attachment; filename="faq-export.json"');
      return send(200, store.snapshot().faqs);
    }
    if (!post) return fail(404, 'Admin marşrutu tapılmadı.');
    const xlsx = path === '/api/admin/import.xlsx';
    if (req.headers['content-type'] !== (xlsx ? xlsxType : 'application/json')) {
      return fail(415, 'Sorğu formatı uyğun deyil.');
    }
    let input;
    try {
      const buffer = await readBody(req, login ? 2048 : path === '/api/admin/whatsapp-simulate' ? 4096 : limit);
      if (!buffer) {
        res.setHeader('Connection', 'close');
        return fail(413, 'Sorğu ölçüsü həddi keçib.');
      }
      input = xlsx ? buffer : JSON.parse(buffer.toString('utf8').replace(/^\uFEFF/u, ''));
    } catch {
      return fail(400, 'Sorğunu oxumaq mümkün olmadı.');
    }
    try {
      if (login) {
        const code = await auth.login(req, res, input?.username, input?.password);
        if (code === 200) return send(200, { ok: true });
        return fail(code, code === 429 ? 'Bir qədər sonra yenidən cəhd edin.' : 'Giriş məlumatları yanlışdır.');
      }
      if (path === '/api/admin/logout') {
        auth.logout(req, res);
      } else if (path === '/api/admin/ai-settings' && ai) {
        ai.configure(input);
      } else if (path === '/api/admin/whatsapp-settings' && whatsapp) {
        whatsapp.configure(input);
      } else if (path === '/api/admin/whatsapp-check' && whatsapp) {
        return send(200, await whatsapp.check());
      } else if (path === '/api/admin/whatsapp-simulate' && whatsapp) {
        const { status, ...result } = await whatsapp.simulate(username, input);
        return send(status, result);
      } else if (path === '/api/admin/backup') {
        return send(201, { filename: store.backup() });
      } else if (path === '/api/admin/import.json' || xlsx) {
        const rows = xlsx ? JSON.parse((await convert('import', input)).toString('utf8')) : input?.faqs ?? input;
        return send(201, { imported: store.importRows(rows, username) });
      } else if (path === '/api/admin/add') {
        store.add(input, username);
      } else if (['/api/admin/edit', '/api/admin/approve', '/api/admin/archive'].includes(path)) {
        if (typeof input?.id !== 'string' || !Number.isSafeInteger(input.revision)) {
          return fail(400, 'FAQ ID-si və baza reviziyası tələb olunur.');
        }
        if (path.endsWith('/edit')) store.edit(input.id, input, username, input.revision);
        if (path.endsWith('/archive')) store.archive(input.id, username, input.revision);
        if (path.endsWith('/approve')) {
          if (input.reviewed !== true) return fail(400, 'Rəsmi mənbə və ictimai dərc yoxlamasını təsdiqləyin.');
          store.approve(input.id, username, input.revision);
        }
      } else {
        return fail(404, 'Admin marşrutu tapılmadı.');
      }
      return send(200, { ok: true });
    } catch (error) {
      if (error.code?.startsWith('ERR_SQLITE') || error instanceof SyntaxError) {
        return fail(400, 'Əməliyyat tamamlanmadı. FAQ ID-lərini və fayl formatını yoxlayın.');
      }
      return fail(400, error.message);
    }
  };
}
