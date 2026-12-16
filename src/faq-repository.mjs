import { readFileSync } from 'node:fs';

export function openFaqRepository() {
  const data = JSON.parse(readFileSync(new URL('../data/FAQ_MASTER.json', import.meta.url), 'utf8').replace(/^\uFEFF/, ''));
  const { faqs, metadata } = data;
  if (faqs.length !== metadata.total_faqs || new Set(faqs.map(row => row.id)).size !== faqs.length ||
      faqs.some(row => !row.id || !row.question || !row.answer || !Array.isArray(row.keywords) ||
        !Array.isArray(row.alternative_questions) || !(row.category_code in metadata.category_codes))) {
    throw new Error('FAQ bazasının strukturu uyğun deyil.');
  }
  return data;
}

const admissionDeadlines = {
  '2026/2027': { '57': '2026-02-22', '58': '2026-02-14', '59': '2026-06-30', '61': '2026-06-30' },
};

const withheld = new Set(['FAQ-142', 'FAQ-166']);
const admissionCycle = new Set(['FAQ-085', 'FAQ-101', 'FAQ-106', 'FAQ-107', 'FAQ-145', 'FAQ-203', 'FAQ-213', 'FAQ-214', 'FAQ-239', 'FAQ-244']);
const cycleExceptions = new Set(['FAQ-032', 'FAQ-033', 'FAQ-076', 'FAQ-077']);

export function officialUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password && !url.port &&
      /(^|\.)(pa\.edu\.az|mia\.gov\.az|dim\.gov\.az|e-qanun\.az)$/u.test(url.hostname);
  } catch {
    return false;
  }
}

export function bakuDate() {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Baku' }).format(new Date());
}

export function academicYear(today) {
  const start = Number(today.slice(0, 4)) - Number(Number(today.slice(5, 7)) < 9);
  return start + '/' + (start + 1);
}

export function publicationState(row, metadata, today) {
  if (!row || row.confidence !== 'verified' || row.status !== 'published' || row.public_content === false) return 'withheld';
  if (withheld.has(row.id) || !row.source_name || !officialUrl(row.source_url) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(row.last_verified) || row.last_verified > today) return 'withheld';
  if (row.academic_year && row.academic_year !== academicYear(today)) return 'stale';
  if (row.admission_scope === 'cycle') {
    return row.valid_from <= today && row.valid_through >= today ? 'public' : 'stale';
  }
  if (row.admission_scope === 'general') return 'public';
  if (row.academic_year && row.academic_year !== metadata.current_academic_year) return 'stale';
  if (row.id === 'FAQ-032' && today !== row.last_verified) return 'stale';
  const announcement = row.source_url.match(/(?:\/announces\/view\/)(\d+)\//)?.[1];
  const intake = row.category_code === 'B' || admissionCycle.has(row.id);
  if (intake && (announcement || row.academic_year) && !cycleExceptions.has(row.id)) {
    const deadline = admissionDeadlines[row.academic_year]?.[announcement ?? '57'];
    if (!deadline || today > deadline) return 'stale';
  }
  return 'public';
}
