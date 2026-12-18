'use strict';

const get = id => document.getElementById(id);
const root = get('panel');
const nav = [...get('nav').querySelectorAll('button')];
const labels = { published: 'Yayımlanıb', needs_review: 'Təsdiq gözləyir', archived: 'Arxivdə' };
const operations = { add: 'Əlavə', edit: 'Redaktə', approve: 'Təsdiq', archive: 'Arxivləşdirmə', import: 'İdxal' };
let data, view = 'home', busy = false;

function el(tag, text, parent, className) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (className) node.className = className;
  parent.append(node);
  return node;
}

// Decorative icons for the WhatsApp simulator. They look like the app's controls but do nothing.
const waIcons = {
  back: 'M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z',
  video: 'M17 10.5V7a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-3.5l4 4v-11l-4 4z',
  call: 'M6.62 10.79a15.05 15.05 0 0 0 6.59 6.59l2.2-2.2a1 1 0 0 1 1.02-.24c1.12.37 2.33.57 3.57.57a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1.02l-2.2 2.2z',
  more: 'M12 8a2 2 0 1 0 0-4 2 2 0 0 0 0 4zm0 2a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm0 6a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
  smile: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 18a8 8 0 1 1 0-16 8 8 0 0 1 0 16zm-3.5-9a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zm7 0a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM12 17.5c2.33 0 4.31-1.46 5.11-3.5H6.89c.8 2.04 2.78 3.5 5.11 3.5z',
  clip: 'M16.5 6v11.5a4 4 0 0 1-8 0V5a2.5 2.5 0 0 1 5 0v10.5a1 1 0 0 1-2 0V6H10v9.5a2.5 2.5 0 0 0 5 0V5a4 4 0 0 0-8 0v12.5a5.5 5.5 0 0 0 11 0V6h-1.5z',
  camera: 'M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4zM9 2 7.17 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-3.17L15 2H9zm3 15a5 5 0 1 1 0-10 5 5 0 0 1 0 10z',
  mic: 'M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zm5.3-3c0 3-2.54 5.1-5.3 5.1S6.7 14 6.7 11H5c0 3.41 2.72 6.23 6 6.72V21h2v-3.28c3.28-.48 6-3.3 6-6.72h-1.7z',
  send: 'M2.01 21 23 12 2.01 3 2 10l15 2-15 2z',
  signal: 'M2 22h20V2z',
  wifi: 'M12 21l3.6-4.8A6 6 0 0 0 12 15a6 6 0 0 0-3.6 1.2L12 21zM12 3C7.95 3 4.21 4.34 1.2 6.6L3 9a15 15 0 0 1 18 0l1.8-2.4C19.79 4.34 16.05 3 12 3zm0 6c-2.7 0-5.19.9-7.2 2.4l1.8 2.4A9 9 0 0 1 12 12a9 9 0 0 1 5.4 1.8l1.8-2.4A11.96 11.96 0 0 0 12 9z',
  battery: 'M15.67 4H14V2h-4v2H8.33C7.6 4 7 4.6 7 5.33v15.33C7 21.4 7.6 22 8.33 22h7.33c.74 0 1.34-.6 1.34-1.33V5.33C17 4.6 16.4 4 15.67 4z',
};

function waIcon(name, parent, className = 'wa-icon') {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', className);
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', waIcons[name]);
  svg.append(path);
  parent.append(svg);
  return svg;
}

function button(parent, text, action) {
  const node = el('button', text, parent);
  node.type = 'button';
  node.addEventListener('click', action);
  return node;
}

function notice(text = '', error = false) {
  const node = get('notice');
  node.textContent = text;
  node.hidden = !text;
  node.classList.toggle('error', error);
}

function signedIn(value) {
  get('dashboard').hidden = !value;
  get('identity').hidden = !value;
  get('login').hidden = value;
  if (!value) {
    data = undefined;
    root.replaceChildren();
  }
}

async function api(path, body, contentType = 'application/json') {
  const options = body === undefined ? undefined : {
    method: 'POST', headers: { 'Content-Type': contentType },
    body: contentType === 'application/json' ? JSON.stringify(body) : body,
  };
  const response = await fetch('/api/admin/' + path, options);
  const value = await response.json();
  if (!response.ok) {
    if (response.status === 401) signedIn(false);
    throw new Error(value.error);
  }
  return value;
}

async function refresh(next = view) {
  data = await api('state');
  get('account').textContent = data.account;
  signedIn(true);
  render(next);
}

async function run(action) {
  if (busy) return;
  busy = true;
  notice();
  try { await action(); }
  catch (error) { notice(error.message || 'Əməliyyat alınmadı.', true); }
  finally { busy = false; }
}

function table(parent, headings, rows) {
  const wrapper = el('div', null, parent, 'table card');
  const tbl = el('table', null, wrapper);
  const header = el('tr', null, el('thead', null, tbl));
  for (const name of headings) el('th', name, header).scope = 'col';
  const body = el('tbody', null, tbl);
  for (const row of rows) {
    const tr = el('tr', null, body);
    for (const item of row) {
      const td = el('td', typeof item === 'function' ? null : item, tr);
      if (typeof item === 'function') item(td);
    }
  }
}

function metrics(entries) {
  const box = el('div', null, root, 'grid');
  for (const [label, value] of entries) {
    const card = el('div', label, box, 'card');
    el('strong', value, card, 'metric');
  }
}

function topicChart() {
  const rows = data.request.topics;
  if (!rows.length) return;
  const chart = el('section', null, root, 'card topic-chart');
  el('h2', 'Sorğuların mövzu bölgüsü', chart);
  const max = Math.max(...rows.map(row => row.count));
  for (const row of rows) {
    const label = el('label', data.categories[row.category] + ' · ' + row.count, chart);
    const bar = el('meter', null, label);
    bar.max = max;
    bar.value = row.count;
  }
}

const stats = () => {
  const counts = data.request.counts;
  const answered = (counts.answered ?? 0) + (counts.partial ?? 0);
  return [
    ['Ümumi sorğu', Object.values(counts).reduce((sum, count) => sum + count, 0)],
    ['Cavablandırılıb', answered], ['Qismən cavablandırılıb', counts.partial ?? 0],
    ['Cavabsız qalıb', counts.unanswered ?? 0], ['Məxfilik və ya təhlükəsizlik filtri', counts.blocked ?? 0],
  ];
};

function categories() {
  table(root, ['Kateqoriya', 'FAQ', 'Aktiv FAQ'], Object.entries(data.categories).map(([code, label]) => {
    const entries = data.records.filter(row => row.category_code === code);
    return [label, entries.length, entries.filter(row => row.active).length];
  }));
}

function exchange(parent) {
  const actions = el('div', null, parent, 'actions');
  for (const type of ['json', 'xlsx']) {
    const link = el('a', type.toUpperCase() + ' ixrac et', actions, 'download');
    link.href = '/api/admin/export.' + type;
  }
  const label = el('label', 'Fayldan yeni FAQ əlavə edin', actions);
  const fileInput = el('input', null, label);
  fileInput.type = 'file';
  fileInput.accept = '.json,.xlsx';
  button(actions, 'İdxal et', () => run(async () => {
    const file = fileInput.files[0];
    const type = file?.name.split('.').at(-1).toLowerCase();
    if (!['json', 'xlsx'].includes(type)) throw new Error('JSON və ya XLSX faylı seçin.');
    if (file.size > 5_000_000) throw new Error('Fayl 5 MB həddini keçir.');
    const result = type === 'json'
      ? await api('import.json', JSON.parse((await file.text()).replace(/^\uFEFF/u, '')))
      : await api('import.xlsx', file, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    await refresh('pending');
    notice(result.imported + ' qeyd redaksiya yoxlamasına göndərildi.');
  }));
}

function faqList(mode) {
  if (mode === 'faq') exchange(root);
  const filters = el('div', null, root, 'filters');
  const query = el('input', null, el('label', 'Sual, açar söz və ya ID', filters));
  query.type = 'search';
  const category = select(el('label', 'Kateqoriya', filters), { '': 'Hamısı', ...data.categories });
  const status = select(el('label', 'Status', filters), { '': 'Hamısı', ...labels, active: data.mvp ? 'Hazırda görünən' : 'Demo üçün aktiv' });
  status.value = mode === 'pending' ? 'needs_review' : mode === 'archived' ? 'archived' : '';
  status.disabled = mode !== 'faq';
  const list = el('div', null, root, 'faq-results');
  function show() {
    const needle = query.value.trim().toLocaleLowerCase('az');
    const rows = data.records.filter(row =>
      (!category.value || row.category_code === category.value) &&
      (!status.value || (status.value === 'active' ? row.active : row.status === status.value)) &&
      [row.id, row.question, ...row.alternative_questions, ...row.keywords].some(item => item.toLocaleLowerCase('az').includes(needle)));
    list.replaceChildren();
    el('p', 'Nəticə sayı · ' + rows.length, list, 'muted');
    if (!rows.length) return;
    table(list, ['Sual', 'Kateqoriya', 'Status', 'Əməliyyatlar'], rows.map(row => [
      td => { el('strong', row.question, td); el('div', row.id, td, 'muted'); },
      data.categories[row.category_code], labels[row.status] + (row.active ? ' · Aktiv' : ''),
      td => {
        button(td, 'Redaktə', () => render('edit', row));
        if (row.status === 'needs_review') {
          button(td, 'Təsdiqlə və yayımla', () => run(async () => {
            if (!confirm('Rəsmi mənbəni və məlumatın ictimai dərcə uyğunluğunu yoxladığınızı təsdiqləyirsiniz?')) return;
            await api('approve', { id: row.id, revision: data.revision, reviewed: true });
            await refresh(mode);
            notice('Qeyd təsdiqləndi.');
          }));
        }
        if (row.status !== 'archived') {
          button(td, 'Arxivlə', () => run(async () => {
            if (!confirm('Bu FAQ qeydini arxivləşdirmək istəyirsiniz?')) return;
            await api('archive', { id: row.id, revision: data.revision });
            await refresh(mode);
            notice('Qeyd arxivləşdirildi.');
          }));
        }
      },
    ]));
  }
  query.addEventListener('input', show);
  category.addEventListener('change', show);
  status.addEventListener('change', show);
  show();
}

function select(parent, entries) {
  const field = el('select', null, parent);
  for (const [key, text] of Object.entries(entries)) el('option', text, field).value = key;
  return field;
}

function editor(row = {}) {
  const form = el('form', null, root, 'card fields');
  const add = (name, title, type = 'text', required = false, wide = false, options) => {
    const label = el('label', title, form, wide ? 'wide' : undefined);
    const field = options ? select(label, options) : el(type === 'textarea' ? 'textarea' : 'input', null, label);
    field.name = name;
    if (!options && type !== 'textarea') field.type = type;
    if (type === 'textarea') field.rows = name === 'answer' ? 5 : 3;
    field.required = required;
    const value = row[name];
    if (value != null) field.value = Array.isArray(value) ? value.join('\n') : value;
    return field;
  };
  const id = add('id', 'FAQ ID-si', 'text', true);
  id.pattern = 'FAQ-[0-9]{3,}';
  id.readOnly = Boolean(row.id);
  add('category_code', 'Kateqoriya', 'text', true, false, data.categories);
  add('question', 'Sual', 'text', true, true).maxLength = 500;
  add('answer', 'Cavab', 'textarea', true, true).maxLength = 4000;
  add('alternative_questions', 'Alternativ suallar · hər sətirdə bir sual', 'textarea', false, true);
  add('keywords', 'Açar sözlər · hər sətirdə bir söz və ya ifadə', 'textarea', false, true);
  add('source_name', 'Mənbənin adı', 'text', true);
  add('source_url', 'Rəsmi mənbə URL-si', 'url', true);
  add('academic_year', 'Tədris ili · YYYY/YYYY').placeholder = 'YYYY/YYYY';
  add('last_verified', 'Mənbənin son yoxlama tarixi', 'date', true);
  const scope = add('admission_scope', 'Aktuallıq növü', 'text', true, true,
    { '': 'Növü seçin', general: 'Ümumi məlumat', cycle: 'Qəbul dövrünə bağlı məlumat' });
  const start = add('valid_from', 'Qüvvəyə minmə tarixi', 'date');
  const end = add('valid_through', 'Qüvvədə olduğu son tarix', 'date');
  function sync() { start.required = end.required = scope.value === 'cycle'; }
  scope.addEventListener('change', sync);
  sync();
  add('subcategory', 'Alt kateqoriya');
  add('notes', 'Redaksiya qeydi');
  el('button', 'Baxış üçün saxla', form, 'primary');
  button(form, 'Siyahıya qayıt', () => render('faq'));
  form.addEventListener('submit', event => {
    event.preventDefault();
    run(async () => {
      const record = Object.fromEntries(new FormData(form));
      for (const key of ['alternative_questions', 'keywords']) record[key] = record[key].split('\n').map(part => part.trim()).filter(Boolean);
      for (const key of ['academic_year', 'valid_from', 'valid_through']) record[key] ||= null;
      if (row.id) record.revision = data.revision;
      await api(row.id ? 'edit' : 'add', record);
      await refresh('pending');
      notice('Qeyd baxış üçün saxlanıldı.');
    });
  });
}

function historyView() {
  el('h2', 'Son dəyişikliklər', root);
  if (!data.history.length) return el('p', 'Hələ dəyişiklik qeydə alınmayıb.', root);
  table(root, ['Tarix', 'Admin', 'Əməliyyat', 'FAQ', 'Tarixçə'], data.history.map(item => [
    new Date(item.changed_at).toLocaleString('az-AZ', { timeZone: 'Asia/Baku' }), item.actor,
    operations[item.action], item.faq_id,
    td => {
      const details = el('details', null, td);
      el('summary', 'Dəyişikliyə bax', details);
      for (const [label, payload] of [['Əvvəl', item.before_json], ['Sonra', item.after_json]]) {
        if (payload) {
          el('strong', label, details);
          el('pre', JSON.stringify(JSON.parse(payload), null, 2), details);
        }
      }
    },
  ]));
}

function aiSettings() {
  if (!data.ai) return;
  const { settings, connection, models, usage } = data.ai;
  const form = el('form', null, root, 'card fields');
  el('h2', 'AI parametrləri', form, 'wide');
  const stateLabels = { disabled: 'Deaktiv', 'approval-required': 'Təşkilat icazəsi tələb olunur',
    'key-missing': 'API açarı serverdə qurulmayıb', unverified: 'Qurulub, bağlantı yoxlanmayıb',
    ready: 'Son API sorğusu cavablandı', unavailable: 'Son API sorğusu uğursuz oldu',
    paused: 'Ardıcıl xətalara görə AI 1 dəqiqəlik dayandırılıb, sonra özü yoxlayacaq',
    timeout: 'Provayder vaxtında cavab vermədi',
    'request-rejected': 'Provayder sorğunu qəbul etmədi',
    'budget-limited': 'Xərc limiti API sorğusunu dayandırdı',
    'rate-limited': 'Tətbiqin dəqiqəlik sorğu limiti dolub', 'provider-rate-limited': 'Provayder sorğu limiti tətbiq edib',
    'key-rejected': 'Provayder açarı qəbul etmədi', 'access-denied': 'API layihəsinin icazəsi çatışmır',
    'model-unavailable': 'Model bu layihə üçün əlçatan deyil', 'quota-exhausted': 'API kvotası bitib',
    'provider-invalid': 'Serverdə provayder seçimi uyğun deyil',
    'response-usage-invalid': 'API token statistikası uyğun deyil',
    'response-token-limit': 'API cavabı token təhlükəsizlik həddini keçdi',
    'response-incomplete': 'API cavabı tamamlanmadı',
    'response-schema-invalid': 'API cavabı tələb olunan sxemə uyğun deyil',
    'response-rejected': 'AI cavabı yoxlamadan keçmədi, FAQ mətni göstərildi',
    'response-review': 'API cavabı əlavə baxış tələb etdi' };
  el('p', 'API bağlantısı · ' + (stateLabels[connection] ?? connection), form, 'wide');
  el('p', 'Provayder · ' + ({ gemini: 'Google Gemini', openai: 'OpenAI' }[data.ai.provider] ?? 'Naməlum'), form, 'wide');
  el('p', 'Tətbiq limiti · dəqiqədə ' + data.ai.attemptsPerMinute + ' API cəhdi', form, 'wide');
  const fields = {};
  for (const [key, title] of [['enabled', 'AI aktivdir'], ['autoRouting', 'Avtomatik model yönləndirməsi']]) {
    fields[key] = el('input', null, el('label', title, form));
    fields[key].type = 'checkbox';
    fields[key].checked = settings[key];
  }
  for (const [key, title, mode] of [['miniModel', 'Mini model', 'MINI_AI'], ['mainModel', 'Əsas model', 'MAIN_AI']]) {
    fields[key] = select(el('label', title, form), Object.fromEntries(models.filter(model => model.mode === mode)
      .map(model => [model.id, model.id])));
    fields[key].value = settings[key];
  }
  fields.answerMode = select(el('label', 'Cavab rejimi', form), { presentation: 'Hazır FAQ mətni', grounded: 'AI cavabı (FAQ əsasında)',
    chat: 'Söhbət (AI hər mesaja cavab verir)' });
  fields.answerMode.value = settings.answerMode ?? 'presentation';
  for (const [key, title] of [['dailyUsd', 'Gündəlik limit · USD'], ['monthlyUsd', 'Aylıq limit · USD']]) {
    fields[key] = el('input', null, el('label', title, form));
    fields[key].type = 'number';
    fields[key].min = '0';
    fields[key].max = '10000';
    fields[key].step = '0.01';
    fields[key].required = true;
    fields[key].value = settings[key];
  }
  el('button', 'AI parametrlərini saxla', form, 'primary');
  form.addEventListener('submit', event => {
    event.preventDefault();
    run(async () => {
      const values = Object.fromEntries(Object.entries(fields).map(([key, field]) =>
        [key, field.type === 'checkbox' ? field.checked : field.type === 'number' ? field.valueAsNumber : field.value]));
      await api('ai-settings', values);
      await refresh('settings');
      notice('AI parametrləri saxlanıldı.');
    });
  });
  const usd = value => '$' + (value / 1_000_000).toFixed(6);
  el('h2', 'AI istifadəsi', root);
  const rejected = Object.entries(usage.modes).filter(([key]) => key.startsWith('GROUNDED_REJECTED_'));
  const reasonLabels = { SCHEMA: 'format', IDS: 'FAQ ID', NUMBER: 'rəqəm', LINK: 'link', LENGTH: 'uzunluq', CONDITION: 'şərt buraxılıb', TOPIC: 'əsassız cavab', TIMEOUT: 'vaxt bitdi',
    NETWORK: 'şəbəkə', RATE_LIMIT: 'provayder limiti', SERVER: 'provayder xətası', ACCESS: 'açar və ya model icazəsi',
    REQUEST: 'sorğu qəbul edilmədi', INCOMPLETE: 'yarımçıq cavab', PROVIDER: 'provayder (köhnə qeyd)' };
  const seconds = ms => (ms / 1000).toFixed(1).replace('.', ',') + ' s';
  metrics([
    ['Bu gün: API cəhdləri', usage.day.calls],
    ...usage.latency.flatMap(row => [
      ['Bu gün: orta cavab müddəti · ' + row.model, row.responses ? seconds(row.totalMs / row.responses) : '—'],
      ['Bu gün: maksimum cavab müddəti · ' + row.model, row.responses ? seconds(row.maxMs) : '—'],
      ['Bu gün: cavab / vaxtı bitən cəhd · ' + row.model, row.responses + ' / ' + row.timeouts]]),
    ['Bu gün: giriş / çıxış tokenləri', usage.day.inputTokens + ' / ' + usage.day.outputTokens],
    ['Giriş tokenləri (cəmi)', usage.all.inputTokens], ['Çıxış tokenləri (cəmi)', usage.all.outputTokens],
    ['Ölçülmüş təxmini xərc (cəmi)', usd(usage.all.measured)],
    ['Bu gün limitə hesablanan xərc', usd(usage.day.committed)],
    ['Bu ay limitə hesablanan xərc', usd(usage.month.committed)],
    ['API cəhdləri (cəmi)', usage.all.calls], ['Çat və WhatsApp: lokal cavablar (cəmi)', usage.modes.LOCAL_FAQ ?? 0],
    ['Çat və WhatsApp: mini model cavabları (cəmi)', usage.modes.MINI_AI ?? 0], ['Çat və WhatsApp: əsas model cavabları (cəmi)', usage.modes.MAIN_AI ?? 0],
    ['AI cavabı: qəbul edilən (cəmi, simulyator daxil)', usage.modes.GROUNDED_ACCEPTED ?? 0],
    ['Söhbət: ümumi cavab / məlumat yoxdur (cəmi)', (usage.modes.CHAT_TALK ?? 0) + ' / ' + (usage.modes.CHAT_UNKNOWN ?? 0)],
    ['AI namizəd seçimi: seçildi / uyğun yox (cəmi)', (usage.modes.CANDIDATE_SELECTED ?? 0) + ' / ' + (usage.modes.CANDIDATE_NONE ?? 0)],
    ['AI cavabı: rədd edilən (cəmi, simulyator daxil)', rejected.reduce((sum, [, count]) => sum + count, 0)],
    ['AI cavabı: rədd səbəbləri', rejected.map(([key, count]) => {
      const reason = key.slice('GROUNDED_REJECTED_'.length);
      return (reasonLabels[reason] ?? reason) + ': ' + count;
    }).join(', ') || '—'],
  ]);
}

function whatsappSettings() {
  const wa = data.whatsapp;
  if (!wa) return;
  const { mvp } = data;
  el('p', mvp ? 'Qeyd: simulyator real WhatsApp bağlantısı deyil, mesajlar göndərilmir. Təsdiqlənməmiş və köhnəlmiş məlumat əvəzinə rəsmi mənbə göstərilir.'
    : 'Demo qeydi: lokal imitasiya real WhatsApp bağlantısı deyil; dəyişə bilən qəbul məlumatları rəsmi təsdiqədək məhdud göstərilir.', root, 'card muted');
  const status = {
    disabled: 'Deaktiv', 'backend-disabled': 'Server parametrlərində deaktivdir',
    'configuration-required': 'Webhook parametrləri çatışmır',
    'real-authorization-required': 'Real rejim üçün icazə və açar tələb olunur',
    unchecked: 'Bağlantı yoxlanılmayıb', 'demo-ready': 'Lokal imitasiya hazırdır',
    connected: 'Meta konfiqurasiyası yoxlanılıb', 'account-mismatch': 'Nömrə WABA siyahısında tapılmadı',
    'authentication-failed': 'Access Token və ya App Secret qəbul edilmədi',
    'configuration-error': 'Meta konfiqurasiyası uyğun deyil', 'api-error': 'Meta API xətası',
    disconnected: 'Meta bağlantısı əlçatan deyil', unavailable: 'Son sorğu uğursuz olub',
  };
  const connectionState = {
    connected: 'Qoşulub', disconnected: 'Qoşulmayıb', 'demo-mode': mvp ? 'Lokal sınaq' : 'Demo rejimi',
    'configuration-error': 'Konfiqurasiya xətası',
  };
  const form = el('form', null, root, 'card fields');
  el('p', 'Vəziyyət · ' + (connectionState[wa.connectionState] ?? 'Qoşulmayıb'), form, 'wide');
  el('p', 'Detallar · ' + (status[wa.status] ?? wa.status), form, 'wide muted');
  const readiness = el('section', null, form, 'wide');
  el('h2', 'Server hazırlığı', readiness);
  for (const [key, title] of [['demo', 'Lokal webhook'], ['webhook', 'Açıq webhook'], ['real', 'Real WhatsApp']]) {
    const check = wa.readiness[key];
    const reasons = [...check.missing];
    if (key !== 'webhook' && !check.backendEnabled) reasons.push('WHATSAPP_ENABLED');
    if (key === 'real' && !check.authorized) reasons.push('WHATSAPP_REAL_AUTHORIZED');
    el('p', title + ' · ' + (check.ready ? 'Konfiqurasiya hazırdır' : reasons.join(', ')), readiness, 'muted');
  }
  el('p', 'Hazırlıq yoxlaması yalnız lokal konfiqurasiyaya əsaslanır.', readiness, 'muted');
  const enabled = el('input', null, el('label', 'WhatsApp aktivdir', form));
  enabled.type = 'checkbox';
  enabled.checked = wa.enabled;
  const mode = select(el('label', 'Bağlantı rejimi', form), { demo: mvp ? 'Lokal sınaq' : 'Lokal demo', real: 'Real Meta Cloud API' });
  mode.value = wa.mode;
  const actions = el('div', null, form, 'wide actions');
  el('button', 'Parametrləri saxla', actions, 'primary');
  button(actions, 'Bağlantını yoxla', () => run(async () => {
    const result = await api('whatsapp-check', {});
    await refresh('whatsapp');
    notice(status[result.status] ?? result.status);
  }));
  form.addEventListener('submit', event => {
    event.preventDefault();
    run(async () => {
      await api('whatsapp-settings', { enabled: enabled.checked, mode: mode.value });
      await refresh('whatsapp');
      notice('WhatsApp parametrləri saxlanıldı.');
    });
  });
  el('h2', wa.mode === 'demo' ? 'Lokal imitasiya statistikası' : 'Meta Cloud API statistikası', root);
  const count = wa.counts;
  const queue = wa.queue;
  el('p', 'Növbə · ' + (queue.active > 0 ? 'Emal gedir' : queue.pending > 0
    ? (wa.enabled && !['backend-disabled', 'configuration-required', 'real-authorization-required'].includes(wa.status)
      ? 'Gözləyir' : 'Pauzadadır') : 'Boşdur'), root, 'muted');
  metrics([
    ['Gözləyən mesajlar', queue.pending],
    ['Emal olunan mesajlar', queue.active],
    ['Nəticəsi naməlum göndərişlər', queue.uncertain],
    ['Orta cavab müddəti · son 8 gün', queue.meanMs == null ? '—' : queue.meanMs + ' ms'],
    ['Qəbul edilən unikal mesajlar', count.received ?? 0],
    [wa.mode === 'demo' ? (mvp ? 'Cavablandırılan sınaq mesajları' : 'Cavablandırılan demo mesajları') : 'API-nin qəbul etdiyi cavablar', count.accepted ?? 0],
    ['FAQ ilə cavablandırılan mesajlar', count.faqAnswered ?? 0],
    ['Mənbəyə yönləndirmə və qoruyucu cavablar', count.fallback ?? 0],
    ['Göndərildiyi bildirilib', count.sent ?? 0], ['Çatdırıldığı bildirilib', count.delivered ?? 0],
    ['Oxunduğu bildirilib', count.read ?? 0], ['Dublikat bildirişlər', count.duplicates ?? 0],
    ['Uğursuz mesajlar', count.failed ?? 0], ['Emal xətaları', count.processingFailed ?? 0],
    ['Bağlantı yoxlaması xətaları', count.checkFailed ?? 0],
    ['Çatdırılma xətaları', count.deliveryFailed ?? 0], ['Rədd edilmiş webhook sorğuları', wa.rejected],
    ['Limitə düşən mesajlar', count.rateLimited ?? 0], ['Göndərilmədən keçilən mesajlar', count.skipped ?? 0],
  ]);
  if (queue.errors.length) {
    const errors = el('div', null, root, 'card');
    el('h2', 'Son növbə xətaları', errors);
    const labels = { processing: 'Emal xətası', 'queue-payload': 'Şifrəli yük oxunmadı',
      'transport-rejected': 'Göndəriş rədd edildi', 'send-uncertain': 'Göndərişin nəticəsi naməlumdur',
      'restore-review': 'Ehtiyat nüsxədəki göndəriş yoxlama gözləyir' };
    for (const item of queue.errors) {
      const time = new Intl.DateTimeFormat('az-AZ', { dateStyle: 'short', timeStyle: 'medium', timeZone: 'Asia/Baku' })
        .format(item.time);
      el('p', time + ' · ' + (labels[item.error] ?? 'Növbə xətası'), errors);
    }
  }
  const showcase = el('section', null, root, 'wa-showcase');
  const intro = el('aside', null, showcase, 'wa-demo-intro');
  el('span', mvp ? 'WHATSAPP SİMULYATORU · MVP' : 'WHATSAPP-FIRST DEMO · V1.0', intro, 'wa-eyebrow');
  el('h2', 'Polis Akademiyası məlumat köməkçisi', intro);
  el('p', 'Real WhatsApp təcrübəsinə yaxın lokal təqdimat. Mesajlar Meta-ya göndərilmir və yalnız sintetik mətnlə sınaqdan keçirilməlidir.', intro, 'muted');
  const capabilities = el('div', null, intro, 'wa-capabilities');
  for (const [icon, title, body] of [
    mvp ? ['✓', 'Yoxlanılan məzmun', 'Təsdiqlənməmiş və köhnəlmiş məlumat əvəzinə rəsmi mənbə göstərilir.']
      : ['✓', 'Demo-safe məzmun', 'Dəyişə bilən qəbul məlumatları avtomatik məhdudlaşdırılır.'],
    ['⌁', 'Mənbəli cavab', 'Uyğun FAQ və rəsmi mənbə eyni cavabda göstərilir.'],
    ['◈', 'Məxfilik', 'Şəxsi və xidməti məlumat sorğuları qoruyucu cavaba keçir.'],
  ]) {
    const item = el('div', null, capabilities, 'wa-capability');
    el('span', icon, item, 'wa-capability-icon');
    const copy = el('div', null, item);
    el('strong', title, copy);
    el('small', body, copy);
  }
  const demoStats = el('div', null, intro, 'wa-demo-stats');
  const countLabel = el('p', null, demoStats, 'muted');
  const phoneWrap = el('div', null, showcase, 'wa-device-stage');
  const deviceTools = el('div', null, phoneWrap, 'wa-device-tools');
  el('span', 'Canlı lokal önizləmə', deviceTools);
  const phoneTheme = button(deviceTools, 'Qaranlıq görünüş', () => {
    const dark = phone.classList.toggle('wa-dark');
    phoneTheme.textContent = dark ? 'Açıq görünüş' : 'Qaranlıq görünüş';
    phoneTheme.setAttribute('aria-pressed', String(dark));
  });
  phoneTheme.className = 'wa-theme-toggle';
  phoneTheme.setAttribute('aria-pressed', 'false');
  const phone = el('div', null, phoneWrap, 'wa-phone');
  phone.setAttribute('aria-label', mvp ? 'WhatsApp simulyatorunun telefon görünüşü' : 'WhatsApp demo telefon görünüşü');
  const notch = el('div', null, phone, 'wa-notch');
  notch.setAttribute('aria-hidden', 'true');
  const now = () => new Intl.DateTimeFormat('az-AZ', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Baku' }).format(new Date());
  const top = el('div', null, phone, 'wa-top');
  const statusBar = el('div', null, top, 'wa-status');
  statusBar.setAttribute('aria-hidden', 'true');
  const clock = el('span', now(), statusBar);
  const clockTimer = setInterval(() => {
    if (!clock.isConnected) clearInterval(clockTimer); else clock.textContent = now();
  }, 30_000);
  const statusIcons = el('span', null, statusBar, 'wa-status-icons');
  for (const name of ['signal', 'wifi', 'battery']) waIcon(name, statusIcons);
  const phoneBar = el('div', null, top, 'wa-phone-bar');
  waIcon('back', phoneBar, 'wa-icon wa-back');
  el('span', 'PA', phoneBar, 'wa-avatar');
  const profile = el('div', null, phoneBar, 'wa-profile');
  el('strong', 'Polis Akademiyası', profile);
  el('small', mvp ? 'məlumat köməkçisi' : 'məlumat köməkçisi · demo', profile);
  const phoneActions = el('div', null, phoneBar, 'wa-phone-actions');
  for (const name of ['video', 'call', 'more']) waIcon(name, phoneActions);
  phoneActions.setAttribute('aria-hidden', 'true');
  const chat = el('div', null, phone, 'wa-chat');
  chat.setAttribute('role', 'log');
  chat.setAttribute('aria-live', 'polite');
  const dayLabel = el('span', 'Bu gün', chat, 'wa-day-label');
  dayLabel.setAttribute('aria-hidden', 'true');
  const encryption = el('p', mvp ? '🔒 Bu lokal sınaq söhbətidir. Real WhatsApp bağlantısı aktiv deyil.'
    : '🔒 Bu lokal demo söhbətidir. Real WhatsApp bağlantısı aktiv deyil.', chat, 'wa-encryption');
  function bubble(text, outgoing = false, label = '') {
    const row = el('div', null, chat, outgoing ? 'wa-message-row wa-outgoing' : 'wa-message-row');
    const node = el('div', null, row, outgoing ? 'wa-bubble wa-bubble-out' : 'wa-bubble wa-bubble-in');
    if (label) el('span', label, node, 'wa-message-label');
    el('p', text, node);
    const meta = el('small', now() + (outgoing ? '  ✓✓' : ''), node, 'wa-message-time');
    if (outgoing) meta.classList.add('wa-read');
    chat.scrollTop = chat.scrollHeight;
    return node;
  }
  bubble('Salam! Mən Polis Akademiyasının məlumat köməkçisiyəm. Aşağıdakı mövzulardan birini seçin və ya sualınızı yazın.', false, 'Polis Akademiyası');
  const topics = el('div', null, chat, 'wa-topic-card');
  el('strong', 'Sürətli mövzular', topics);
  const quick = [
    ['Akademiya haqqında', 'Polis Akademiyası nə vaxt yaradılıb?'],
    ['Təhsil istiqamətləri', 'Akademiyada təhsil hansı səviyyələr üzrə həyata keçirilir?'],
    ['Ümumi qəbul prosesi', 'Qəbul nə vaxt başlayır?'],
    ['Əlaqə və müraciət', 'Akademiyaya yazılı müraciəti necə göndərə bilərəm?'],
  ];
  const quickGrid = el('div', null, topics, 'wa-quick-grid');
  const typing = el('div', null, chat, 'wa-typing');
  typing.hidden = true;
  typing.innerHTML = '<span></span><span></span><span></span>';
  const composer = el('form', null, phone, 'wa-composer');
  const composeBox = el('div', null, composer, 'wa-compose-box');
  waIcon('smile', composeBox, 'wa-icon wa-compose-icon');
  const sample = el('textarea', null, composeBox, 'wa-compose-input');
  sample.placeholder = 'Mesaj';
  sample.setAttribute('aria-label', 'Sınaq mesajı');
  sample.maxLength = 500;
  sample.rows = 1;
  sample.required = true;
  sample.spellcheck = false;
  sample.autocomplete = 'off';
  waIcon('clip', composeBox, 'wa-icon wa-compose-icon');
  waIcon('camera', composeBox, 'wa-icon wa-compose-icon');
  const send = el('button', null, composer, 'wa-send');
  send.setAttribute('aria-label', 'Mesajı göndər');
  // As in WhatsApp: a microphone while the field is empty, the send arrow once something is typed.
  const micIcon = waIcon('mic', send);
  const sendIcon = waIcon('send', send);
  const sendState = () => {
    const typed = sample.value.trim() !== '';
    micIcon.classList.toggle('wa-hidden', typed);
    sendIcon.classList.toggle('wa-hidden', !typed);
  };
  sample.addEventListener('input', sendState);
  sendState();
  function showTotals(totals = {}) {
    countLabel.textContent = 'Sınaq mesajları: ' + (totals.received ?? 0) + ' · Cavab: ' +
      (totals.answered ?? 0) + ' · FAQ: ' + (totals.faqAnswered ?? 0) + ' · Xəta: ' + (totals.failed ?? 0);
  }
  showTotals(wa.simulation);
  async function submitMessage(text) {
    const value = text.trim();
    if (!value) return;
    bubble(value, true);
    sample.value = '';
    sendState();
    typing.hidden = false;
    chat.append(typing);
    chat.scrollTop = chat.scrollHeight;
    try {
      const reply = await api('whatsapp-simulate', { text: value });
      typing.hidden = true;
      bubble(reply.text, false, reply.mockMode === 'LOCAL_FAQ' ? 'Rəsmi FAQ bazası' : reply.mockMode === 'GROUNDED_AI' ? 'AI cavabı' : mvp ? 'Sınaq cavabı' : 'Demo cavabı');
      showTotals((await api('state')).whatsapp.simulation);
    } catch (error) {
      typing.hidden = true;
      bubble((mvp ? 'Cavab' : 'Demo cavabı') + ' hazırda göstərilə bilmir. Yenidən cəhd edin.');
      throw error;
    }
  }
  for (const [title, question] of quick) {
    const item = button(quickGrid, title, () => run(() => submitMessage(question)));
    item.className = 'wa-quick-button';
  }
  composer.addEventListener('submit', event => {
    event.preventDefault();
    run(() => submitMessage(sample.value));
  });
  // Enter sends, Shift+Enter adds a new line.
  sample.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
    event.preventDefault();
    composer.requestSubmit();
  });
}

function render(next, row) {
  view = next;
  root.replaceChildren();
  get('section-title').textContent = next === 'edit' ? 'FAQ redaktəsi' : nav.find(node => node.dataset.view === next).textContent;
  get('refresh').hidden = next === 'edit' || next === 'add';
  for (const item of nav) {
    if (item.dataset.view === next) item.setAttribute('aria-current', 'page');
    else item.removeAttribute('aria-current');
  }
  if (next === 'home') {
    metrics([['Ümumi FAQ', data.faq.total], ['Aktiv FAQ', data.faq.active],
      ['Təsdiq gözləyir', data.faq.pending], ['Arxivdə', data.faq.archived], ...stats().slice(0, 1)]);
    el('p', 'Lokal giriş · FAQ bazasının reviziyası ' + data.revision, root, 'muted');
    topicChart();
    historyView();
  } else if (['faq', 'pending', 'archived'].includes(next)) faqList(next);
  else if (next === 'add' || next === 'edit') editor(row);
  else if (next === 'categories') categories();
  else if (next === 'unanswered') {
    metrics([['Uyğun məlumat yoxdur', data.unanswered.unavailable], ['Köhnəlmiş məlumat', data.unanswered.stale],
      ['Ziddiyyətli qeydlər', data.unanswered.conflict]]);
    el('p', 'Say hər cavabsız sual hissəsi üzrə hesablanır. Sorğu mətnləri saxlanmır.', root, 'muted');
  } else if (next === 'stats') {
    metrics(stats());
    el('h2', 'Ən çox uyğunlaşdırılan mövzular', root);
    if (data.request.topics.length) {
      table(root, ['Mövzu', 'Sorğu sayı'], data.request.topics.map(row => [data.categories[row.category], row.count]));
    } else el('p', 'Hələ mövzu üzrə statistika yoxdur.', root);
    el('h2', 'Kateqoriyalar üzrə FAQ bölgüsü', root);
    categories();
  } else if (next === 'settings') {
    aiSettings();
    const card = el('div', null, root, 'card');
    el('p', 'Baza reviziyası · ' + data.revision, card);
    button(card, 'SQLite ehtiyat nüsxəsi yarat', () => run(async () => {
      const result = await api('backup', {});
      notice('Data qovluğunda yaradıldı · ' + result.filename);
    }));
  } else if (next === 'whatsapp') whatsappSettings();
}

const theme = get('admin-theme');
function setTheme(dark) {
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  theme.setAttribute('aria-pressed', String(dark));
  theme.textContent = dark ? 'Açıq rejim' : 'Qaranlıq rejim';
}
setTheme(matchMedia('(prefers-color-scheme: dark)').matches);
theme.addEventListener('click', () => setTheme(theme.getAttribute('aria-pressed') !== 'true'));
for (const node of nav) node.addEventListener('click', () => { if (!busy) render(node.dataset.view); });
get('refresh').addEventListener('click', () => run(() => refresh()));
get('logout').addEventListener('click', () => run(async () => {
  await api('logout', {});
  signedIn(false);
}));
get('login-form').addEventListener('submit', event => {
  event.preventDefault();
  run(async () => {
    const password = get('password');
    try {
      await api('login', { username: get('username').value, password: password.value });
      await refresh('home');
    } finally { password.value = ''; }
  });
});
refresh('home').catch(() => signedIn(false));
