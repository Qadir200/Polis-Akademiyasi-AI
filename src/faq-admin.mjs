import { readFileSync, realpathSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openFaqStore } from './faq-store.mjs';

const [command, first, second] = process.argv.slice(2);
function readDraft(filename) {
  if (!filename) throw new Error('Layihə qovluğundakı JSON faylını göstərin.');
  const root = realpathSync(fileURLToPath(new URL('../', import.meta.url)));
  const location = resolve(root, filename);
  if (dirname(location) !== root) throw new Error('Dəyişiklik faylı layihə qovluğunda olmalıdır.');
  const file = realpathSync(location);
  if (dirname(file) !== root) throw new Error('Dəyişiklik faylı layihə qovluğunda olmalıdır.');
  let draft;
  try {
    draft = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/u, ''));
  } catch {
    throw new Error('FAQ faylını düzgün UTF-8 JSON kimi oxumaq mümkün olmadı.');
  }
  if (!draft || typeof draft !== 'object' || Array.isArray(draft)) throw new Error('FAQ JSON obyekti tələb olunur.');
  return draft;
}

let store;
try {
  store = openFaqStore();
  switch (command) {
    case 'stats': {
      const { revision, faqs } = store.snapshot();
      const byStatus = {};
      for (const row of faqs) byStatus[row.status] = (byStatus[row.status] ?? 0) + 1;
      console.log(JSON.stringify({ revision, total: faqs.length, byStatus }, null, 2));
      break;
    }
    case 'unanswered': console.log(JSON.stringify(store.unansweredTotals(), null, 2)); break;
    case 'add': store.add(readDraft(first)); break;
    case 'edit': store.edit(first, readDraft(second)); break;
    case 'approve':
      if (second !== '--public-reviewed') throw new Error('Rəsmi mənbə və ictimai dərc yoxlamasını --public-reviewed ilə təsdiqləyin.');
      store.approve(first);
      break;
    case 'archive': store.archive(first); break;
    case 'backup': console.log(store.backup()); break;
    default: throw new Error('Əmrlər: stats, unanswered, add, edit, approve, archive, backup.');
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  store?.close();
}
