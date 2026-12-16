export function createGeminiProvider(apiKey, fetchImpl = fetch) {
  return async payload => {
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
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(8000),
        headers: { 'x-goog-api-key': apiKey, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      });
      data = await response.json().catch(() => undefined);
    } catch {
      throw Object.assign(new Error('Gemini bağlantısı uğursuz oldu.'), { name: 'APIConnectionError' });
    }
    if (!response.ok) {
      const details = data?.error?.details;
      const invalidKey = Array.isArray(details) && details.some(item => item?.reason === 'API_KEY_INVALID');
      throw Object.assign(new Error('Gemini sorğunu qəbul etmədi.'), { status: invalidKey ? 401 : response.status });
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
