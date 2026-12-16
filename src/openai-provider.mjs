export function createOpenAIProvider(apiKey, fetchImpl = fetch) {
  let client, sdk;
  return async (payload, { timeoutMs = 8000 } = {}) => {
    if (!client) {
      const { default: OpenAI } = await import('openai');
      sdk = OpenAI;
      client = new OpenAI({
        apiKey, baseURL: 'https://api.openai.com/v1', logLevel: 'off', timeout: 8000, maxRetries: 0,
        fetch: (url, options) => fetchImpl(url, { ...options, redirect: 'error' }),
      });
    }
    let response;
    try { response = await client.responses.create(payload, { timeout: timeoutMs }); }
    catch (error) {
      // SDK connection errors keep the generic name 'Error'; callers classify by name.
      if (error instanceof sdk.APIConnectionTimeoutError) error.name = 'APIConnectionTimeoutError';
      else if (error instanceof sdk.APIConnectionError) error.name = 'APIConnectionError';
      throw error;
    }
    const outputText = response.output_text ?? response.output?.flatMap(item => item.type === 'message'
      ? item.content.filter(part => part.type === 'output_text').map(part => part.text) : []).join('');
    return { status: response.status, usage: response.usage, output_text: outputText };
  };
}
