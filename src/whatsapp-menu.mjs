import { createHash } from 'node:crypto';

const copy = {
  az: ['Mövzular', 'Baş menyu', 'Sürətli suallar', 'Rəsmi əlaqə', 'Dil', 'Sual seçin və ya öz sualınızı yazın.', '', 'Şəxsi məlumat göndərməyin. Dəqiq məlumat üçün rəsmi əlaqə səhifəsinə baxın.', ['Ümumi məlumat','Qəbul','Təhsil','Kursant həyatı','Karyera','Əlaqə']],
  en: ['Topics', 'Main menu', 'Quick questions', 'Official contact', 'Language', 'Choose a topic or type a question.', 'Official FAQ answer in Azerbaijani', 'Please avoid sharing personal information. For help, use the official contact page.', ['About the Academy','Admissions','Education','Cadet life','Careers','Contact']],
  ru: ['Темы', 'Главное меню', 'Быстрые вопросы', 'Официальные контакты', 'Язык', 'Выберите тему или напишите вопрос.', 'Ответ из официальной базы на азербайджанском', 'Не отправляйте персональные данные. Для уточнения обратитесь по официальным контактам.', ['Об Академии','Поступление','Обучение','Жизнь курсантов','Карьера','Контакты']],
};
// Replies for en/ru when the Azerbaijani FAQ has no answer to show: [no approved answer, please clarify].
const missing = {
  en: ['No approved answer was found. Please see the official contact page.', 'Please make your question more specific. Options (in Azerbaijani):'],
  ru: ['Подтверждённый ответ не найден. Пожалуйста, посмотрите официальную страницу контактов.', 'Пожалуйста, уточните вопрос. Варианты (на азербайджанском):'],
};
const languages =[['az','Azərbaycan dili'], ['en','English'], ['ru','Русский']];
const aliases = [
  [/^(?:how long (?:is the program|are the studies)|сколько длится обучение)[?!.]*$/iu, 'Tehsil nece ildi?'],
  [/^(?:what about part.time|а заочно)[?!.]*$/iu, 'Bəs qiyabi?'],
  [/^(?:is there a scholarship|есть ли стипендия)[?!.]*$/iu, 'Teqaud verilir?'],
  [/^(?:where is the academy|где находится академия)[?!.]*$/iu, 'Polis Akademiyasinin unvani haradadir?'],
  [/^(?:when does admission start|когда начинается прием)[?!.]*$/iu, 'Qebul ne vaxt baslayir?'],
];
export const contactUrl = 'https://www.pa.edu.az/?/az/menu/contact/';
export const locale = (text, previous) => languages.some(([id]) => text.toLowerCase() === id)
  ? text.toLowerCase() : /\p{Script=Cyrillic}/u.test(text) ? 'ru'
    : /^(?:hello|hi|help|how|where|when|what|is there|contact|english)\b/iu.test(text) ? 'en' : previous ?? 'az';
export const routeText = text => aliases.find(([pattern]) => pattern.test(text))?.[1] ?? text;
export const questionId = question => 'q:' + createHash('sha256').update(question).digest('hex').slice(0, 24);
export const labelAnswer = (lang, body, kind) => lang === 'az' ? body
  : kind === 'talk' ? body : ['answer','multiple'].includes(kind) ? copy[lang][6] + '\n\n' + body
    : kind === 'clarify' ? missing[lang][1] + '\n\n' + body
      : (kind === 'private' ? copy[lang][7] : missing[lang][0]) + '\n' + contactUrl;
export const contact = lang => copy[lang][3] + '\n' + contactUrl;
export function menu(lang, view, topics, text, questions = []) {
  const [button, home, popular, help, language, prompt] = copy[lang];
  const row = (id, title, description) => ({ id, title: title.slice(0, 24),
    ...(description ? { description: description.slice(0, 72) } : {}) });
  const rows = view === 'lang' ? languages.map(([id, title]) => row('lang:' + id, title))
    : view === 'home' ? [...topics.map(topic => row('topic:' + topic.code, copy[lang][8]['ABCDEF'.indexOf(topic.code)] ?? topic.label)),
      row('popular', popular), row('contact', help), row('lang', language)]
      : questions.slice(0, 8).map((question, i) => row(questionId(question), lang === 'az' ? question : (i + 1) + '. FAQ', question));
  if (view !== 'home') rows.push(row('home', home), ...(view === 'lang' ? [] : [row('contact', help)]));
  return { type: 'list', body: { text: (text || prompt).slice(0, 1024) },
    action: { button, sections: [{ title: button, rows }] } };
}
