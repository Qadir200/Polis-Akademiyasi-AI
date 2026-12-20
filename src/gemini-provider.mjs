// A 429 says how long to wait, and whether the daily quota is used up (waiting a few seconds cannot help then).
function rateLimit(details) {
  const items = Array.isArray(details) ? details : [];
  if (items.some(item => Array.isArray(item?.violations) && item.violations.some(one => /PerDay/iu.test(one?.quotaId)))) {
    return { code: 'insufficient_quota' };
  }
  const seconds = items.map(item => /^(\d+(?:\.\d+)?)s$/u.exec(item?.retryDelay)?.[1]).find(Boolean);
  return seconds ? { retryAfterMs: Math.ceil(Number(seconds) * 1000) } : {};
}

export function createGeminiProvider(apiKey, fetchImpl = fetch) {
  return async (payload, { timeoutMs = 8000 } = {}) => {
    if (!/^gemini-[a-z0-9.-]+$/u.test(payload.model)) throw new Error('Gemini model identifikatoru uyğun deyil.');
    const url = 'https://generativelanguage.googleapis.com/v1beta/models/' + payload.model + ':generateContent';
    const body = {
      systemInstruction: { parts: [{ text: payload.instructions }] },
      contents: [{ role: 'user', parts: [{ text: payload.input }] }],
      generationConfig: {
        candidateCount: 1, maxOutputTokens: payload.max_output_tokens,
        responseMimeType: 'application/json', responseJsonSchema: payload.text.format.schema,
        thinkingConfig: { thinkingLevel: payload.reasoning.effort },
      },
    };
    let response, data;
    try {
      response = await fetchImpl(url, {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(timeoutMs),
        headers: { 'x-goog-api-key': apiKey, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      });
      data = await response.json().catch(error => { if (error?.name === 'TimeoutError') throw error; });
    } catch (error) {
      throw Object.assign(new Error('Gemini bağlantısı uğursuz oldu.'),
        { name: error?.name === 'TimeoutError' ? 'APIConnectionTimeoutError' : 'APIConnectionError' });
    }
    if (!response.ok) {
      const details = data?.error?.details;
      const invalidKey = Array.isArray(details) && details.some(item => item?.reason === 'API_KEY_INVALID');
      throw Object.assign(new Error('Gemini sorğunu qəbul etmədi.'), { status: invalidKey ? 401 : response.status,
        ...(response.status === 429 ? rateLimit(details) : {}) });
    }
    const candidate = data?.candidates?.[0];
    const tokens = data?.usageMetadata;
    return {
      status: candidate?.finishReason === 'STOP' ? 'completed' : 'incomplete',
      usage: tokens && { input_tokens: tokens.promptTokenCount,
        output_tokens: (tokens.candidatesTokenCount ?? 0) + (tokens.thoughtsTokenCount ?? 0) },
      output_text: candidate?.content?.parts?.filter(part => !part.thought && typeof part.text === 'string')
        .map(part => part.text).join(''),
    };
  };
}
