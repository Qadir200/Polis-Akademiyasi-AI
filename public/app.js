'use strict';

const get = id => document.getElementById(id);
const messages = get('messages');
const question = get('question');
const typing = get('typing');
const send = get('send');
const topics = get('topics');
const questions = get('questions');
let previousId;
let pending;

function element(tag, content, parent) {
  const node = document.createElement(tag);
  node.textContent = content;
  parent.append(node);
  return node;
}

function button(parent, label, action) {
  const node = element('button', label, parent);
  node.type = 'button';
  node.addEventListener('click', action);
  return node;
}

function sourceLine(parent, source) {
  if (!source) return;
  const line = element('small', 'Mənbə · ', parent);
  const link = element('a', source.name, line);
  link.href = source.url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  if (source.checked) line.append(' · Bazadakı yoxlama tarixi ' + source.checked.split('-').reverse().join('.'));
}

function bubble(message, outgoing = false) {
  const node = element('article', '', messages);
  node.className = outgoing ? 'bubble out' : 'bubble';
  element('p', message, node);
  return node;
}

function showResponse(data) {
  const node = bubble(data.message);
  if (data.year) element('small', 'Tədris ili · ' + data.year, node);
  // A record that cannot be shown names the phone in its text; its source appears only when asked for ("mənbə").
  if (!data.held || data.showSource) for (const source of data.sources ?? [data.source]) sourceLine(node, source);
  if (data.contact?.tel) {
    const line = element('small', 'Akademiyanın telefonu · ', node);
    element('a', data.contact.label, line).href = 'tel:' + data.contact.tel;
  }
  sourceLine(node, data.contact?.source);
  if (data.kind === 'answer') {
    const rating = element('div', '', node);
    rating.className = 'actions rating';
    rating.setAttribute('aria-label', 'Cavabı qiymətləndirin');
    for (const label of ['Faydalı oldu', 'Faydalı olmadı']) {
      const choice = button(rating, label, () => {
        for (const peer of rating.children) peer.setAttribute('aria-pressed', String(peer === choice));
      });
      choice.setAttribute('aria-pressed', 'false');
    }
  }
  messages.scrollTop = messages.scrollHeight;
}

function setBusy(value) {
  send.disabled = value;
  typing.hidden = !value;
}

function resetChat() {
  pending?.abort();
  pending = undefined;
  previousId = undefined;
  messages.replaceChildren();
  questions.replaceChildren();
  questions.hidden = true;
  for (const topic of topics.children) topic.setAttribute('aria-pressed', 'false');
  question.value = '';
  setBusy(false);
  bubble('Salam! Polis Akademiyası haqqında sual yaza və ya yuxarıdan mövzu seçə bilərsiniz.');
}

async function ask(value) {
  value = value.trim();
  if (!value || pending) return;
  const controller = new AbortController();
  pending = controller;
  question.value = '';
  setBusy(true);
  try {
    const [response] = await Promise.all([
      fetch('/api/answer', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: value, previousId }), signal: controller.signal,
      }),
      new Promise(resolve => window.setTimeout(resolve, 330)),
    ]);
    if (!response.ok) throw new Error();
    const data = await response.json();
    if (pending !== controller) return;
    bubble(data.kind === 'private' ? 'Şəxsi məlumat gizlədildi.' : value, true);
    previousId = data.id ?? data.topicId;
    for (const answer of data.answers ?? [data]) showResponse(answer);
  } catch {
    if (pending === controller) showResponse({
      message: 'Bağlantı alınmadı. Yenidən cəhd edin və ya Akademiyanın əlaqə səhifəsinə baxın.',
      source: { name: 'Polis Akademiyasının Əlaqə səhifəsi', url: 'https://www.pa.edu.az/?/az/menu/contact/' },
    });
  } finally {
    if (pending === controller) {
      pending = undefined;
      setBusy(false);
    }
  }
}

get('form').addEventListener('submit', event => {
  event.preventDefault();
  ask(question.value);
});
get('reset').addEventListener('click', () => {
  resetChat();
  question.focus();
});
const theme = get('theme');
function setTheme(dark) {
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  theme.setAttribute('aria-pressed', String(dark));
  theme.textContent = dark ? 'Açıq rejim' : 'Qaranlıq rejim';
}
theme.addEventListener('click', () => setTheme(document.documentElement.dataset.theme !== 'dark'));
setTheme(window.matchMedia('(prefers-color-scheme: dark)').matches);
resetChat();

fetch('/api/topics').then(response => {
  if (!response.ok) throw new Error();
  return response.json();
}).then(items => {
  for (const item of items) {
    const chip = button(topics, item.label, () => {
      const active = chip.getAttribute('aria-pressed') === 'true';
      for (const peer of topics.children) peer.setAttribute('aria-pressed', String(peer === chip && !active));
      questions.replaceChildren();
      questions.hidden = active;
      if (!active) {
        for (const text of item.questions) button(questions, text, () => ask(text));
        if (!item.questions.length) element('span', 'Sualınızı aşağıda yaza bilərsiniz.', questions);
      }
    });
    chip.setAttribute('aria-pressed', 'false');
  }
}).catch(() => element('p', 'Mövzu menyusu yüklənmədi. Sualınızı aşağıda yaza bilərsiniz.', topics));
