import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');

test('VPS xidməti loopback backend-i avtomatik yenidən başladır və sərtləşdirir', () => {
  const unit = read('../deploy/polis-ai.service');
  assert.match(unit, /Environment=PORT=49213/u);
  assert.match(unit, /EnvironmentFile=\/opt\/polis-akademiyasi-ai\/\.env/u);
  assert.match(unit, /Restart=always/u);
  assert.match(unit, /NoNewPrivileges=true/u);
  assert.match(unit, /ProtectSystem=strict/u);
});

test('SQLite backup xidməti gündəlik və davamlı timer ilə işləyir', () => {
  const service = read('../deploy/polis-ai-backup.service');
  const timer = read('../deploy/polis-ai-backup.timer');
  assert.match(service, /backup-operations\.mjs create/u);
  assert.match(service, /backup-operations\.mjs check/u);
  assert.match(service, /EnvironmentFile=\/etc\/polis-ai\/backup\.env/u);
  assert.match(service, /UMask=0077/u);
  assert.match(timer, /OnCalendar=/u);
  assert.match(timer, /Persistent=true/u);
});

test('Domen yalnız təhlükəsiz webhook və health endpoint-lərini yayımlayır', () => {
  const caddy = read('../Caddyfile.production.example');
  assert.match(caddy, /https:\/\/\{\$WHATSAPP_PUBLIC_HOST\}/u);
  assert.match(caddy, /path \/webhooks\/whatsapp\s+method GET POST/u);
  assert.match(caddy, /path \/healthz\s+method GET HEAD/u);
  assert.match(caddy, /X-Polis-Public-Ingress 1/u);
  assert.match(caddy, /respond "Not found" 404/u);
  assert.match(caddy, /Strict-Transport-Security/u);
});

test('Production mühiti icazəyə qədər WhatsApp-ı deaktiv saxlayır', () => {
  const example = read('../.env.example');
  assert.match(example, /^WHATSAPP_ENABLED=0$/mu);
  assert.match(example, /^WHATSAPP_REAL_AUTHORIZED=0$/mu);
  for (const key of ['WHATSAPP_ACCESS_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID', 'WHATSAPP_BUSINESS_ACCOUNT_ID',
    'WHATSAPP_VERIFY_TOKEN', 'WHATSAPP_APP_SECRET']) assert.match(example, new RegExp('^' + key + '=$', 'mu'));
});

