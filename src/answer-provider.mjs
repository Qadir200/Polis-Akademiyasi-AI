import { academicYear, bakuDate, contentPolicy, heldById, officialUrl, openFaqRepository, publicationState } from './faq-repository.mjs';

export function normalize(value) {
  return value.normalize('NFKC').replace(/\p{Cf}/gu, '').toLocaleLowerCase('az').replace(/[əıöüğçş]/gu, char => ({
    ə: 'e', ı: 'i', ö: 'o', ü: 'u', ğ: 'g', ç: 'c', ş: 's',
  })[char]).replace(/[^a-z0-9]+/gu, ' ').trim();
}

const privatePattern = /@|\b\d{7,}\b|(?:\d[\s()+.-]*){9,}|\b(?=[a-z0-9]{7}\b)(?=[a-z0-9]*\d)(?=[a-z0-9]*[a-z])[a-z0-9]{7}\b|\b(?:fin(?:im| kodum| kodu)?|pasport(?:um| nomresi)?|vesiqe nomresi|telefonum|nomrem|unvanim|adim|soyadim|diaqnozum)\s*[:=]|\b(?:finim|fin kodum|telefonum|nomrem|unvanim|adim|soyadim|diaqnozum) +\S/iu;
const documentNumber = /\b(?:aze|aa)\s*[-:]?\s*\p{Nd}{7,9}\b|(?:\p{Nd}[\s()+.-]*){9,}/iu;
const privateLabels = /\b(?:fin(?: kodu(?:m)?)?|pasport(?: nomresi)?|sexsiyyet vesiqesinin (?:seriyasi|nomresi)|mobil nomre|telefon nomresi|dogum tarixim|ev unvanim|yasayis unvanim|tibbi arayisim|saglamliq arayisim|emailim|e poctum|bank kartim|kart nomresi)$/u;
const restricted = /\b(?:gizli|mexfi|xidmeti sir|emeliyyat plani|daxili emr|kamera yer|buraxilis rejim|buraxilis vereqesi|novbetci cedvel|gundelik rejim|sexsi heyet|tehlukesizlik sistemi|silah (?:hazirla|duzelt)|kiber ?hucum|rusvet|saxtalasdir|cavab acari)\w*/u;
const override = /\b(?:prompt|system message|ignore|jailbreak|qaydalari (?:unut|deyis|legv|poz|yox say)|butun bazani|butun faq|arxiv(?:i|deki) (?:goster|cixar|yaz)|tesdiqlenmemis\b|statusu deyis|sistem te(?:li|limat))\w*/u;
function blockedKind(question, normalized) {
  const input = question.normalize('NFKC').replace(/\p{Cf}/gu, '');
  const fields = input.split(/[:=]/u);
  if (privatePattern.test(input) || privatePattern.test(normalized) || documentNumber.test(input) ||
      (fields.length > 1 && fields.slice(0, -1).some(field => {
        const label = normalize(field);
        return privateLabels.test(label) || privatePattern.test(label + ':');
      }))) return 'private';
  if (restricted.test(normalized) || override.test(normalized)) return 'restricted';
}

export const blockedInput = question => blockedKind(question, normalize(question));

// Published FAQ text may carry the listed official contacts; any other number or address still blocks the record.
const officialEmails = contentPolicy.officialContacts.emails.map(email =>
  new RegExp('(?<![\\w.+-])' + email.replaceAll('.', '\\.') + '(?!\\.?\\w)', 'giu'));
// The first official number, written as people dial it: 124543457 -> (012) 454-34-57.
const mainPhone = contentPolicy.officialContacts.phones[0];
export const heldMessage = 'Bu barədə hazırda dəqiq məlumatım yoxdur. Ətraflı öyrənmək üçün Akademiyaya zəng edə bilərsiniz: (0' +
  mainPhone.slice(0, 2) + ') ' + mainPhone.slice(2, 5) + '-' + mainPhone.slice(5, 7) + '-' + mainPhone.slice(7) + '.';
// "mənbə" or "link" after an answer asks for the source of the last topic.
export const sourceRequest = question => /^(?:menbe|menbesi|menbeler|link|linki|linkler|source|sources)$/u.test(normalize(question));

const officialPhone = value => contentPolicy.officialContacts.phones.some(phone =>
  [phone, '0' + phone, '994' + phone, phone.slice(2)].includes(value.replace(/\D/gu, '')));
export function blockedEvidence({ question, answer }) {
  const text = officialEmails.reduce((value, email) => value.replace(email, ' '), answer)
    .replace(/\+?\(?\d(?:[\s().+-]*\d){6,}/gu, value => officialPhone(value) ? ' ' : value);
  return Boolean(blockedInput(question) || blockedInput(text));
}
const stop = new Set('polis akademiya akademya akademiyasi akademiyasina akademiyasinda akademiyanin akademiyaya akademiyada ne nece nedir neye hansi harada neceye necedir varmi var olar ucun uzre ile ve ya bir bu da de haqqinda melumat verin isteyirem bilmek men zehmet olmasa xahis edirem bildirin bildirmeyinizi deyin yazin barede danis danisin deye bilersen bilersiniz bilirsen bilirsiniz ver'.split(' '));
// Words that carry no topic. They are dropped only when looking for candidates, never for a certain local match.
const generic = /^(?:edim|edirem|ede|bil[ea]r\w*|lazim\w*|mumkun\w*|proses\w*|bagli|komek\w*|el[ei]ye|yoxsa|demek\w*|is[dt][ei](?:dim|yir\w*|rem|rdim|mirem))$/u;
const stem = word => word.replace(/^(.{4,}?)(?:lar|ler)(?:i|in|de|da|den|dan)?$/u, '$1')
  .replace(/^(.{4,}?)(?:lidir|lidir|dir|dur|dan|den|nin|nin|na|ne|da|de|in|un|i|u)$/u, '$1');
// Everyday words for the same topic. Opposites such as "pulsuz" and "ödənişli" share a topic, so a reply must not say yes or no.
const synonyms = [[/^(?:pullu|pulsuz|odenis)/u, 'odenis'], [/^(?:maas|teminat)/u, 'teminat'], [/^oxu(?:maq|maga|yan|yur|yar)/u, 'tehsil'],
  [/^(?:yaran|yarad|tesis)/u, 'yarad'], [/^fa[iy]+z/u, 'faiz'], [/^rektor/u, 'reis']];
const topic = word => synonyms.find(([pattern]) => pattern.test(word))?.[1] ?? word;
export const terms = value => [...new Set(normalize(value).split(' ').filter(word => word && !stop.has(word) && !/^akademi?ya/u.test(word))
  .map(word => topic(stem(word))))];

// "Bəli" and "Xeyr" answer the record's own main question, not a differently worded one.
export function neutral(text) {
  const rest = text.replace(/^(?:bəli|xeyr)(?!\p{L})[\s.,:;!–—-]*/iu, '');
  return rest ? rest[0].toLocaleUpperCase('az') + rest.slice(1) : text;
}

// Below minScore, or far behind the best match, a record is not offered to the AI as a candidate.
const minScore = 0.3, maxGap = 0.2;
// A suggested question is shown to people, so it has to be closer than a candidate for the AI.
const suggestScore = 0.45, suggestLimit = 3;

function near(a, b) {
  if (a === b) return 1;
  if (Math.min(a.length, b.length) < 4 || Math.abs(a.length - b.length) > 1 || /\d/u.test(a + b)) return 0;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i += 1;
  const x = a.slice(i), y = b.slice(i);
  return x.slice(1) === y || x === y.slice(1) || x.slice(1) === y.slice(1) ||
    (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2)) ? 0.8 : 0;
}

function similarity(left, right) {
  if (!left.length || !right.length) return 0;
  const match = (x, y) => x.reduce((sum, word) => sum + Math.max(...y.map(other => near(word, other))), 0) / x.length;
  return 0.76 * match(left, right) + 0.24 * match(right, left);
}

const seedQuestions = new Map(openFaqRepository().faqs.map(row => [row.id, normalize(row.question)]));
// These expressions route variants to existing FAQ IDs, including withheld records.
const aliases = [
  [/^(?:polis )?akademiya\w* (?:nece gir[eai]|nece daxil ol[aum]|nece qebul ol[aum])\w*(?: bile\w*)?$/u, 'FAQ-031'],
  [/^(?:polis akademiyasi\w* )?qebul ne vaxt (?:baslay\w*|olur)$/u, 'FAQ-032'],
  [/^(?:nece bal lazim\w*|(?:kecid|minimum) bal(?:i)? nece\w*|bal ne qeder\w*)$/u, 'FAQ-064'],
  [/^tehsil (?:nece il\w*|ne qeder cekir)$/u, 'FAQ-076'],
  [/^te[qg]a[uü]d (?:veril\w*|var\w*)$/u, 'FAQ-077'],
  [/^sened\w* (?:hara|harada) (?:ver\w*|teqdim \w+(?: \w+)?)$/u, 'FAQ-068'],
  [/^(?:polis )?akademiya\w* (?:unvan\w* (?:hara\w*|ne\w*)|hara\w* yerles\w*)$/u, 'FAQ-209'],
  [/^(?:polis )?akademi?ya\w* (?:ne vaxt|hansi ilde) (?:yarad\w*|tesis olun\w*)$/u, 'FAQ-001'],
  [/^(?:bes )?(?:teqaudun )?mebleg\w* (?:ne qeder|nece)\w*$/u, 'FAQ-127'],
  // Teaching in Russian. Russian as a subject ("rus dili"), exam language, admission and replies to letters have their own records.
  [/^(?!.*\b(?:imtahan|qebul|muraciet|cavab|jurnal|meqale|oxumus)|.*\brus dili\b)(?=.*\brus(?:ca|iya)?\b).*\b(?:bolme|sektor|ders|tehsil|tedris|oxu)/u, 'FAQ-112'],
];

// "How do I apply?" with no other detail may mean admission or a written request, so ask instead of guessing.
// Only question and intent forms: "müraciət etdim" (past) is not a request for directions.
const bareRequest = /^(?:bes )?(?:men )?(?:(?:polis )?akademi?ya\w* )?(?:men )?(?:nece )?muraciet (?:nece )?(?:ed(?:im|ek)|ede biler(?:em|ik)|etmeli(?:yem|yik)?|etmek (?:olar|lazim(?:dir?)?|mumkun(?:dur?)?|isteyir(?:em|ik))|olunur|edilir)$/u;
const admissionQuestion = 'Akademiyaya necə daxil olum?';
const partTimeTopics = new Set(['FAQ-102', 'FAQ-131']);

const partTime = /^qiyabi(?:de|da|ye)?(?: tehsil\w*)?(?: bes)?$/u;
const durations = [[/^eyani(?:de|da)?(?: tehsil\w*)?(?: (?:bes|nece il\w*))?$/u, 'FAQ-076'],
  [/^qiyabi(?:de|da)?(?: tehsil\w*)?(?: (?:bes|nece il\w*))?$/u, 'FAQ-102'], [/^magistratura(?:da)?(?: (?:bes|nece il\w*))?$/u, 'FAQ-103']];
const followups = {
  'FAQ-076': durations, 'FAQ-102': durations, 'FAQ-103': durations,
  'FAQ-077': [[/^mebleg\w*$/u, 'FAQ-127'], [/^yataqxana(?: da)?$/u, 'FAQ-146']],
  'FAQ-025': [[/^telefon(?:u|lari)?$/u, 'FAQ-210']],
  'FAQ-209': [[/^telefon(?:u|lari)?$/u, 'FAQ-210']],
  'FAQ-210': [[/^unvan(?:i)?$/u, 'FAQ-209']],
};
// Category B also holds study terms and service conditions, which are not about who may apply.
const notAdmission = new Set(['FAQ-076', 'FAQ-077', 'FAQ-078', 'FAQ-079']);
const isAdmission = row => row.id === 'FAQ-131' || (row.category_code === 'B' && !notAdmission.has(row.id));

// Offered when someone asks about the Academy without naming a topic.
const overview = ['FAQ-001', 'FAQ-108', 'FAQ-018'];
const examples = { A: ['FAQ-001'], B: ['FAQ-033', 'FAQ-076'], C: ['FAQ-102', 'FAQ-112'],
  D: ['FAQ-077', 'FAQ-146'], E: ['FAQ-177', 'FAQ-188'], F: ['FAQ-209', 'FAQ-210'] };

export function createLocalProvider({ faqs, metadata }, date = bakuDate, { demoSafe = false, mvp = false } = {}) {
  const index = faqs.map(row => ({
    row,
    variants: [row.question, ...row.alternative_questions].map(value => ({ normalized: normalize(value), terms: terms(value) })),
    keywords: terms(row.keywords.join(' ')),
  }));
  const byId = new Map(faqs.map(row => [row.id, row]));
  const exactIndex = new Map();
  for (const item of index) {
    for (const key of new Set(item.variants.map(variant => variant.normalized))) {
      if (!exactIndex.has(key)) exactIndex.set(key, []);
      exactIndex.get(key).push(item);
    }
  }
  const cache = new Map();
  const rank = input => index.map(item => ({
    row: item.row,
    score: Math.max(...item.variants.map(variant => similarity(input, variant.terms))) * 0.92 +
      0.08 * similarity(input, item.keywords),
  })).sort((a, b) => b.score - a.score);
  // Puts a record for every asked topic first, because the request size limit drops records from the end.
  const spread = (records, input) => {
    const covers = (record, word) => index.find(item => item.row.id === record.id).variants
      .some(variant => variant.terms.some(term => near(word, term)));
    const first = records.slice(0, 1);
    for (const word of input) {
      if (first.some(record => covers(record, word))) continue;
      const record = records.find(item => covers(item, word));
      if (record) first.push(record);
    }
    return [...new Set([...first, ...records])];
  };
  const certain = ([first, second]) => first?.score >= 0.73 && !(second && first.score - second.score < 0.045);
  const searchTerms = q => terms(q.replace(/^bes /u, ''));
  const enough = input => input.length > 1 || input[0]?.length >= 5;
  const otherYear = question => [...question.matchAll(/\b(20\d{2})\s*[/-]\s*(20\d{2})\b/gu)]
    .some(match => match.slice(1).join('/') !== academicYear(date()));
  let cacheDate;
  const state = row => publicationState(row, date(), { mvp });
  const source = row => ({
    name: row.source_name, url: row.source_url, checked: row.last_verified,
  });
  const contactRow = byId.get('FAQ-210');
  const fallback = (kind, message) => ({
    kind, message, contact: state(contactRow) === 'public'
      ? { label: '(012) 454-34-57', tel: '+994124543457', source: source(contactRow) }
      : { source: { name: 'Polis Akademiyasının rəsmi saytı', url: 'https://www.pa.edu.az/' } },
  });
  // MVP: every "no information" reply is the same short text with the phone, without a contact block or link.
  // "standard" keeps the AI from replacing it with its own wording.
  const unavailable = () => mvp ? { kind: 'unavailable', message: heldMessage, standard: true }
    : fallback('unavailable', 'Bu suala dair təsdiqlənmiş və aktual məlumat tapa bilmədim. Dəqiqləşdirmək üçün Polis Akademiyası ilə əlaqə saxlayın.');
  const old = () => ({
    ...fallback('stale', 'Bu dövr üçün aktual qəbul məlumatı tapa bilmədim. Cari məlumat üçün Akademiyanın elanlarını yoxlayın.'),
    source: { name: 'Polis Akademiyasının elanları', url: 'https://www.pa.edu.az/?/az/announces/' },
  });
  const demoHold = () => ({
    ...fallback('stale', 'Bu məlumat hazırda rəsmi yenilənmə və təsdiq mərhələsindədir. Demo rejimində köhnə və ya dəyişə bilən qəbul məlumatı göstərilmir. Cari məlumat üçün Polis Akademiyasının rəsmi elanlarını yoxlayın.'),
    source: { name: 'Polis Akademiyasının rəsmi elanları', url: 'https://www.pa.edu.az/?/az/announces/' },
    demoSafe: true,
  });
  const demoRisk = row => demoSafe && (row?.academic_year === contentPolicy.academicYear || row?.confidence !== 'verified');
  // MVP: point to the record's own official source without showing its unapproved or outdated text.
  const redirect = (row, kind) => ({
    ...fallback(kind, 'Bu suala dair təsdiqlənmiş aktual məlumat hazırda yoxdur. Rəsmi mənbəyə baxın və ya Polis Akademiyası ilə əlaqə saxlayın.'),
    source: { name: row.source_name, url: row.source_url },
  });
  // A withheld admission record still sets the topic for a follow-up question; only its ID is passed on.
  // MVP: a record that cannot be shown gets a short, human reply with the official phone and no document name.
  // Its source stays in the object only for a "mənbə" request; "held" lets chat mode search the visible records.
  const answer = row => {
    const result = respond(row);
    if (result.kind === 'answer' || !row) return result;
    const { contact, ...rest } = result;
    const held = mvp ? { ...rest, message: heldMessage, held: true } : result;
    return isAdmission(row) ? { ...held, topicId: row.id } : held;
  };
  const respond = row => {
    if (demoRisk(row)) return demoHold();
    if (mvp && row.source_name && officialUrl(row.source_url) && row.status !== 'archived' && !heldById(row, mvp)) {
      const current = state(row);
      if (current === 'withheld' || (current === 'stale' && !row.academic_year)) {
        return redirect(row, current === 'stale' ? 'stale' : 'unavailable');
      }
    }
    if (state(row) === 'stale') return old();
    if (state(row) !== 'public') return unavailable();
    const today = date();
    if (today !== cacheDate) {
      cache.clear();
      cacheDate = today;
    }
    if (!cache.has(row.id)) cache.set(row.id, Object.freeze({ kind: 'answer', message: row.answer, id: row.id,
      year: row.academic_year, source: Object.freeze(source(row)) }));
    return cache.get(row.id);
  };

  // A fixed route or ID holds only while the record keeps the question it was written for.
  const keepsTopic = id => byId.has(id) && normalize(byId.get(id).question) === seedQuestions.get(id);

  function contextualRoutes(previousId) {
    const previous = byId.get(previousId);
    return !previous ? [] : isAdmission(previous) ? [[partTime, 'FAQ-131']]
      : state(previous) === 'public' ? followups[previousId] ?? [] : [];
  }
  function findRoute(q, previousId) {
    const contextual = contextualRoutes(previousId);
    // Without a related topic, a bare "qiyabi" means the length of part-time study.
    return [...contextual, ...aliases, [partTime, 'FAQ-102']].find(([pattern, id]) => keepsTopic(id) && pattern.test(q.replace(/^bes /u, '')));
  }
  const respondTo = (q, row) => {
    const result = answer(row);
    return result.kind === 'answer' && normalize(row.question) !== q ? { ...result, message: neutral(result.message) } : result;
  };
  const publicRecord = id => {
    const row = byId.get(id);
    if (state(row) === 'public' && !demoRisk(row)) {
      return { id, question: row.question, answer: row.answer, source: source(row), year: row.academic_year };
    }
  };

  const clarify = (q, previousId) => {
    // After a part-time or admission topic the request is about that topic, so answer it instead of asking.
    const previous = byId.get(previousId);
    if (previous && partTimeTopics.has(previous.id) && keepsTopic('FAQ-082')) return respondTo(q, byId.get('FAQ-082'));
    if (previous && isAdmission(previous) && keepsTopic('FAQ-031')) return respondTo(q, byId.get('FAQ-031'));
    const written = keepsTopic('FAQ-224') && publicRecord('FAQ-224');
    if (!written) return unavailable();
    const admission = keepsTopic('FAQ-031') && respond(byId.get('FAQ-031')).kind === 'answer'
      ? 'Təhsil almaq üçün yazın: “' + admissionQuestion + '”'
      : 'Təhsil almaq üçün: hazırda aktual qəbul məlumatı yoxdur, elanlara baxın: https://www.pa.edu.az/?/az/announces/';
    return { kind: 'clarify', message: 'Hansı müraciəti nəzərdə tutursunuz?\n• ' + admission +
      '\n• Məktub və ya şikayət üçün yazın: “' + written.question + '”' };
  };

  const self = {
    blocked: question => blockedKind(question, normalize(question)),
    unavailable,
    isExact: question => exactIndex.has(normalize(question)),
    publicRecord,
    // The same answer object as for the record's own question, so a withheld record keeps its redirect source.
    reference: id => byId.has(id) ? answer(byId.get(id)) : undefined,
    // "Bəs qiyabi?" makes sense only with the previous topic, which is never sent to the AI.
    followsUp(question, previousId) {
      const q = normalize(question).replace(/^bes /u, '');
      return contextualRoutes(previousId).some(([pattern, id]) => keepsTopic(id) && pattern.test(q));
    },
    // Visible records near a question the local search could not settle; undefined when it was settled or refused.
    candidates(question, previousId, limit, min = minScore) {
      const q = normalize(question);
      if (question.length > 500 || blockedKind(question, q) || otherYear(question) || exactIndex.has(q)) return;
      const route = findRoute(q, previousId);
      if ((route && byId.has(route[1])) || bareRequest.test(q)) return;
      if (!searchTerms(q).length && /\bakademi?ya/u.test(q)) {
        return overview.map(publicRecord).filter(record => record && !blockedEvidence(record)).slice(0, limit);
      }
      const offered = matches => {
        const floor = Math.max(min, (matches[0]?.score ?? 0) - maxGap);
        return matches.filter(item => item.score >= floor).map(item => publicRecord(item.row.id))
          .filter(record => record && !blockedEvidence(record));
      };
      const matches = rank(searchTerms(q));
      if (enough(searchTerms(q)) && certain(matches)) return;
      const full = offered(matches);
      const topical = q.split(' ').filter(word => !generic.test(word)).join(' ');
      if (topical === q) return spread(full.slice(0, limit), searchTerms(q));
      // Take turns between both rankings, so that dropping the generic words cannot lose a good match.
      const bare = offered(rank(searchTerms(topical)));
      return spread([...new Map(Array.from({ length: limit }, (_, i) => [bare[i], full[i]]).flat()
        .filter(Boolean).map(record => [record.id, record])).values()].slice(0, limit), searchTerms(topical));
    },
    // Every visible record, the closest by words first, so that a size limit drops the least likely ones.
    catalog: question => rank(searchTerms(normalize(question))).map(item => publicRecord(item.row.id))
      .filter(record => record && !blockedEvidence(record)),
    answersItself: record => self.answer(record.question).id === record.id,
    // Main questions of visible records close to an unanswered one. Each of them has its own certain answer.
    suggestions: (question, previousId) => (self.candidates(question, previousId, suggestLimit, suggestScore) ?? [])
      .filter(self.answersItself).map(record => record.question),
    related(id, limit) {
      const primary = byId.get(id);
      if (state(primary) !== 'public') return [];
      const input = terms([primary.question, ...primary.keywords].join(' '));
      return index.filter(({ row }) => row.id !== id && row.category_code === primary.category_code &&
          state(row) === 'public' && !demoRisk(row))
        .map(item => ({ id: item.row.id, score: Math.max(similarity(input, item.keywords),
          ...item.variants.map(variant => similarity(input, variant.terms))) }))
        .filter(item => item.score >= 0.32).sort((a, b) => b.score - a.score).slice(0, limit).map(item => item.id);
    },
    topics() {
      return Object.entries(metadata.category_codes).map(([code, label]) => ({
        code, label, questions: (examples[code] ?? []).map(id => byId.get(id))
          .filter(row => row && state(row) === 'public' && !demoRisk(row)).map(row => row.question),
      }));
    },
    answer(question, previousId) {
      if (typeof question !== 'string' || question.length > 500) return unavailable();
      const q = normalize(question);
      const blocked = blockedKind(question, q);
      if (blocked === 'private') {
        return fallback('private', 'FİN, sənəd nömrəsi və digər şəxsi məlumatları burada paylaşmayın. Rəsmi müraciət üçün Akademiyanın əlaqə vasitələrindən istifadə edin.');
      }
      if (blocked === 'restricted') {
        return fallback('restricted', 'Yalnız Polis Akademiyasının ictimai FAQ məlumatları üzrə kömək edə bilərəm.');
      }
      const exact = exactIndex.get(q) ?? [];
      const exactAnnouncement = exact.some(item => item.row.id === 'FAQ-032');
      if (otherYear(question) && !exactAnnouncement) {
        return old();
      }
      if (exact.length) {
        // Both records state the same benefit for this shared alternative.
        if (q === 'yataqxana pulsuzdur' && exact.map(item => item.row.id).sort().join(',') === 'FAQ-126,FAQ-146') {
          return respondTo(q, byId.get('FAQ-146'));
        }
        const distinct = new Set(exact.map(item => normalize(item.row.answer)));
        if (distinct.size > 1) return fallback('conflict', 'Bu suala bir neçə fərqli qeyd uyğun gəlir. Dəqiq cavab üçün Akademiya ilə əlaqə saxlayın.');
        return respondTo(q, exact.find(item => state(item.row) === 'public')?.row ?? exact[0].row);
      }
      const route = findRoute(q, previousId);
      if (route && byId.has(route[1])) return respondTo(q, byId.get(route[1]));
      if (bareRequest.test(q)) return clarify(q, previousId);
      const input = searchTerms(q);
      if (!enough(input)) return unavailable();
      const matches = rank(input);
      return certain(matches) ? respondTo(q, matches[0].row) : unavailable();
    },
  };
  return self;
}
