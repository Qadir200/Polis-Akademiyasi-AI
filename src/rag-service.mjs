import { readFileSync } from 'node:fs';
import { blockedEvidence, createLocalProvider } from './answer-provider.mjs';
import { bakuDate } from './faq-repository.mjs';

export const modes = Object.freeze({ LOCAL_FAQ: 'LOCAL_FAQ', MINI_AI: 'MINI_AI', MAIN_AI: 'MAIN_AI' });
export function readModelConfig() {
  const config = JSON.parse(readFileSync(new URL('../config/model-config.json', import.meta.url), 'utf8'));
  if (!Number.isInteger(config.evidenceLimit) || config.evidenceLimit < 1 || config.evidenceLimit > 8 ||
      !Number.isInteger(config.evidenceCharacters) || config.evidenceCharacters < 1 || config.evidenceCharacters > 8000 ||
      !Number.isSafeInteger(config.maxInputTokens) || config.maxInputTokens < 128 || config.maxInputTokens > 20000 ||
      !Number.isSafeInteger(config.maxApiAttemptsPerMinute) || config.maxApiAttemptsPerMinute < 1 ||
      config.maxApiAttemptsPerMinute > 120 ||
      !config.models || !config.gemini?.models ||
      ![...Object.values(config.models), ...Object.values(config.gemini.models)].every(model => [modes.MINI_AI, modes.MAIN_AI].includes(model.mode) &&
        Number.isSafeInteger(model.maxOutputTokens) && model.maxOutputTokens >= 32 && model.maxOutputTokens <= 1000 &&
        [model.inputCostPerMillion, model.outputCostPerMillion].every(value => Number.isFinite(value) && value > 0))) {
    throw new Error('Model konfiqurasiyasında sübut hədləri uyğun deyil.');
  }
  return config;
}

function splitQuestions(question) {
  return question.split(/(?:\?|\n|;)\s*|(?:,?\s+)(?:həmçinin|və)(?=\s+(?:necə|nə vaxt|neçə|hara|harada|hansı|niyə|bəs)(?!\p{L}))/iu)
    .map(value => value.trim()).filter(Boolean);
}

export function createRagService(store, { date = bakuDate, config = readModelConfig(), demoSafe = false, mvp = false } = {}) {
  let snapshot, provider, categories;
  const counts = { outcomes: {}, planned: {}, usage: { inputTokens: 0, outputTokens: 0, estimatedCost: 0 } };
  const add = (bucket, key) => { bucket[key] = (bucket[key] ?? 0) + 1; };
  function current() {
    if (!snapshot || store.revision() !== snapshot.revision) {
      snapshot = store.snapshot();
      provider = createLocalProvider(snapshot, date, { demoSafe, mvp });
      categories = new Map(snapshot.faqs.map(row => [row.id, row.category_code]));
    }
    return provider;
  }
  function plan(question, previousId, { candidates = false, chat = false } = {}) {
    const local = current();
    const fragments = local.blocked(question) || local.isExact(question) ? [question] : splitQuestions(question);
    const parts = fragments.length >= 2 && fragments.length <= 4 ? fragments : [question];
    let context = previousId;
    const groups = [], suggestions = [], hints = [];
    const answers = parts.map(part => {
      const result = local.answer(part, context);
      // In chat mode only the record's own wording is certain; any other match is a hint for the AI.
      const hint = chat && candidates && result.kind === 'answer' && !local.isExact(part) &&
        !local.followsUp(part, context) && local.publicRecord(result.id);
      if (hint) {
        hints.push(result.id);
        groups.push([hint]);
      } else if (chat && candidates && result.held) {
        // The held record is never offered: the AI looks among the visible questions only.
        groups.push([]);
      } else if (candidates && result.kind !== 'answer') {
        groups.push(result.kind === 'unavailable' ? local.candidates(part, context, config.evidenceLimit) : undefined);
      }
      suggestions.push(result.kind === 'unavailable' && !result.held ? local.suggestions(part, context) : []);
      context = result.id ?? result.topicId ?? context;
      return result;
    });
    const matched = answers.filter(result => result.kind === 'answer').map(result => result.id);
    const related = matched.length
      ? [...new Set(matched.flatMap(id => local.related(id, config.evidenceLimit)))].filter(id => !matched.includes(id))
        .slice(0, config.evidenceLimit)
      : [];
    const evidence = [];
    let size = 0;
    if (matched.length && matched.length === answers.length) {
      for (const id of new Set([...matched, ...related])) {
        const record = local.publicRecord(id);
        if (!record || blockedEvidence(record)) continue;
        const characters = JSON.stringify(record).length;
        if (size + characters > config.evidenceCharacters) continue;
        evidence.push(record);
        size += characters;
        if (evidence.length >= config.evidenceLimit) break;
      }
    }
    const hasEvidence = matched.length > 0 && matched.every(id => evidence.some(record => record.id === id));
    // Offer candidates only when every unanswered part was merely unmatched, never when it was withheld or refused.
    let offered;
    // Chat mode also sends certain matches, exact ones included, and messages that match no record at all.
    if (groups.every(Boolean) && (chat || groups.some(group => group.length))) {
      const required = [...new Set(matched)].filter(id => !hints.includes(id));
      const known = required.map(id => local.publicRecord(id));
      if (known.every(record => record && !blockedEvidence(record))) {
        const queue = Array.from({ length: config.evidenceLimit }, (_, i) => groups.map(group => group[i])).flat().filter(Boolean);
        offered = { required, hints, groups: groups.map(group => group.map(record => record.id)),
          records: [...new Map([...known, ...queue].map(record => [record.id, record])).values()] };
      }
    }
    const complex = parts.length > 1 || question.trim().split(/\s+/u).length >= 22;
    const plannedMode = !hasEvidence || (parts.length === 1 && local.isExact(question))
      ? modes.LOCAL_FAQ : complex ? modes.MAIN_AI : modes.MINI_AI;
    return { answers, suggestions, related, evidence, plannedMode, revision: snapshot.revision, date: date(), ...(offered ? { offered } : {}),
      apiEligible: hasEvidence && !parts.every(part => local.isExact(part)) };
  }
  function finish({ answers, related, plannedMode }, mode = modes.LOCAL_FAQ, presentation = answers, record = true) {
    if (record) {
      const outcomes = answers.map(result => result.kind);
      store.recordRequest(outcomes, answers.filter(item => item.kind === 'answer').map(item => categories.get(item.id)), mode);
      for (const kind of outcomes) add(counts.outcomes, kind);
      add(counts.planned, plannedMode);
    }
    const routing = { mode, plannedMode, related };
    if (presentation.length === 1) return { ...presentation[0], ...routing };
    const last = answers.filter(result => result.id ?? result.topicId).at(-1);
    return { kind: 'multiple', answers: presentation, id: last?.id ?? last?.topicId, ...routing };
  }
  // Replies for a plan that the AI did not answer: name close questions instead of only reporting that nothing was found.
  const suggest = ({ answers, suggestions }) => answers.map((item, i) => suggestions[i].length ? { ...item,
    message: 'Dəqiq cavab seçə bilmədim. Bunlardan birini nəzərdə tutursunuzsa, həmin sualı yazın:\n' +
      suggestions[i].map(question => '• ' + question).join('\n') } : item);
  return {
    topics: () => current().topics(),
    plan,
    suggest,
    catalog: question => current().catalog(question),
    answersItself: record => current().answersItself(record),
    reference: id => current().reference(id),
    finish,
    unavailable: () => current().unavailable(),
    answer(question, previousId) {
      const result = plan(question, previousId);
      return finish(result, undefined, suggest(result));
    },
    metrics: () => structuredClone(counts),
  };
}
