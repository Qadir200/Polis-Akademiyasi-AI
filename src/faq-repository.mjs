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

function readContentPolicy() {
  const value = JSON.parse(readFileSync(new URL('../config/content-policy.json', import.meta.url), 'utf8'));
  const ids = list => Array.isArray(list) && list.every(id => /^FAQ-\d{3,}$/u.test(id));
  if (!/^20\d{2}\/20\d{2}$/u.test(value.academicYear) || !Number.isInteger(value.maxVerifiedAgeDays) || value.maxVerifiedAgeDays < 1 ||
      !value.admissionDeadlines || ![value.withheld, value.admissionCycle, value.cycleExceptions].every(ids)) {
    throw new Error('Məzmun siyasəti konfiqurasiyası uyğun deyil.');
  }
  return value;
}
export const contentPolicy = Object.freeze(readContentPolicy());
const { admissionDeadlines } = contentPolicy;
const withheld = new Set(contentPolicy.withheld);
const admissionCycle = new Set(contentPolicy.admissionCycle);
const cycleExceptions = new Set(contentPolicy.cycleExceptions);

// 'standard' is the older POLIS_DEMO_SAFE_CONTENT=0 behaviour; POLIS_CONTENT_MODE takes precedence.
export function contentMode(env = process.env) {
  const value = env.POLIS_CONTENT_MODE?.trim();
  if (!value) return env.POLIS_DEMO_SAFE_CONTENT === '0' ? 'standard' : 'demo';
  if (!['demo', 'mvp'].includes(value)) throw new Error('POLIS_CONTENT_MODE yalnız demo və ya mvp ola bilər.');
  return value;
}

// In MVP mode a record that an admin has edited (so it has a scope) is no longer held by the legacy ID list.
export const heldById = (row, mvp) => withheld.has(row.id) && !(mvp && row.admission_scope);

const tooOld = (checked, today) => (Date.parse(today) - Date.parse(checked)) / 86_400_000 > contentPolicy.maxVerifiedAgeDays;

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

export function publicationState(row, today, { mvp = false } = {}) {
  if (!row || row.confidence !== 'verified' || row.status !== 'published' || row.public_content === false) return 'withheld';
  if (heldById(row, mvp) || !row.source_name || !officialUrl(row.source_url) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(row.last_verified) || row.last_verified > today) return 'withheld';
  if (mvp && tooOld(row.last_verified, today)) return 'stale';
  if (row.academic_year && row.academic_year !== academicYear(today)) return 'stale';
  if (row.admission_scope === 'cycle') {
    return row.valid_from <= today && row.valid_through >= today ? 'public' : 'stale';
  }
  if (row.admission_scope === 'general') return 'public';
  if (row.academic_year && row.academic_year !== contentPolicy.academicYear) return 'stale';
  if (row.id === 'FAQ-032' && today !== row.last_verified) return 'stale';
  const announcement = row.source_url.match(/(?:\/announces\/view\/)(\d+)\//)?.[1];
  const intake = row.category_code === 'B' || admissionCycle.has(row.id);
  if (intake && (announcement || row.academic_year) && !cycleExceptions.has(row.id)) {
    const deadline = admissionDeadlines[row.academic_year]?.[announcement ?? '57'];
    if (!deadline || today > deadline) return 'stale';
  }
  return 'public';
}
