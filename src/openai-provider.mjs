export function createOpenAIProvider(apiKey, fetchImpl = fetch) {
  let client;
  return async payload => {
    if (!client) {
      const { default: OpenAI } = await import('openai');
      client = new OpenAI({
        apiKey, baseURL: 'https://api.openai.com/v1', logLevel: 'off', timeout: 8000, maxRetries: 0,
        fetch: (url, options) => fetchImpl(url, { ...options, redirect: 'error' }),
      });
    }
    const response = await client.responses.create(payload);
    const outputText = response.output_text ?? response.output?.flatMap(item => item.type === 'message'
      ? item.content.filter(part => part.type === 'output_text').map(part => part.text) : []).join('');
    return { status: response.status, usage: response.usage, output_text: outputText };
  };
}
