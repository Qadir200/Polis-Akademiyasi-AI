import { createHmac, randomUUID } from 'node:crypto';

export function createWhatsappTransport(config, fetchImpl = fetch) {
  const base = 'https://graph.facebook.com/' + config.version + '/';
  const appSecret = config.appSecret ?? config.secret;
  async function graph(path, body) {
    const url = new URL(path, base);
    // Prove possession of the matching App Secret without transmitting it.
    // Meta can require this proof for every server-side Graph request.
    if (appSecret && config.accessToken) {
      url.searchParams.set('appsecret_proof', createHmac('sha256', appSecret)
        .update(config.accessToken).digest('hex'));
    }
    let response;
    try {
      response = await fetchImpl(url, {
        method: body ? 'POST' : 'GET', redirect: 'error', signal: AbortSignal.timeout(6500),
        headers: { Authorization: 'Bearer ' + config.accessToken, ...(body ? { 'Content-Type': 'application/json' } : {}) },
        body: body && JSON.stringify(body),
      });
    } catch {
      throw new Error('whatsapp-transport');
    }
    if (!response.ok) {
      await response.body?.cancel();
      throw Object.assign(new Error('whatsapp-api'), { status: response.status, kind: 'api' });
    }
    return response.json();
  }
  return {
    async check() {
      const list = await graph(config.businessId + '/phone_numbers?fields=id&limit=100');
      return Array.isArray(list?.data) && list.data.some(row => row.id === config.phoneId);
    },
    async send(recipient, text, interactive) {
      const data = await graph(config.phoneId + '/messages', {
        messaging_product: 'whatsapp', recipient_type: 'individual', ...recipient,
        ...(interactive ? { type: 'interactive', interactive } : { type: 'text', text: { preview_url: false, body: text } }),
      });
      const id = data?.messages?.[0]?.id;
      if (typeof id !== 'string' || !id.startsWith('wamid.') || id.length > 256) throw new Error('whatsapp-response');
      return id;
    },
  };
}

export function createWhatsappDemoTransport() {
  return { async check() { return true; }, async send() { return 'wamid.demo.' + randomUUID(); } };
}
