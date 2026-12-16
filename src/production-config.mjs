import { accessSync, constants, lstatSync } from 'node:fs';
import { isAbsolute } from 'node:path';
import { pathToFileURL } from 'node:url';
import { contentMode } from './faq-repository.mjs';

const present = value => typeof value === 'string' && value.trim().length > 0;
const enabled = value => value === '1';

export function validateProductionConfig(env = process.env, mode = 'app') {
  const errors = [];
  const requireValue = (name, test = present) => { if (!test(env[name])) errors.push(name); };
  if (mode === 'app') {
    if (env.NODE_ENV !== 'production') errors.push('NODE_ENV');
    requireValue('PORT', value => /^\d{1,5}$/u.test(value ?? '') && Number(value) > 0 && Number(value) <= 65535);
    requireValue('POLIS_DATA_DIR', value => present(value) && isAbsolute(value));
    const data = env.POLIS_DATA_DIR;
    const info = data && lstatSync(data, { throwIfNoEntry: false });
    if (!info?.isDirectory() || info.isSymbolicLink()) errors.push('POLIS_DATA_DIR_DIRECTORY');
    else try { accessSync(data, constants.R_OK | constants.W_OK); } catch { errors.push('POLIS_DATA_DIR_ACCESS'); }
    // Without it the server would silently start in demo mode.
    requireValue('POLIS_CONTENT_MODE');
    try { contentMode(env); } catch { errors.push('POLIS_CONTENT_MODE'); }
    requireValue('POLIS_AI_PROVIDER', value => ['openai', 'gemini'].includes(value));
    if (enabled(env.POLIS_OPENAI_AUTHORIZED)) requireValue('OPENAI_API_KEY');
    if (enabled(env.POLIS_GEMINI_AUTHORIZED)) requireValue('GEMINI_API_KEY');
    if (enabled(env.WHATSAPP_ENABLED)) {
      for (const name of ['WHATSAPP_PHONE_NUMBER_ID', 'WHATSAPP_BUSINESS_ACCOUNT_ID', 'WHATSAPP_PUBLIC_HOST',
        'WHATSAPP_VERIFY_TOKEN', 'WHATSAPP_APP_SECRET']) requireValue(name);
      requireValue('WHATSAPP_PHONE_NUMBER_ID', value => /^[0-9]{5,32}$/u.test(value ?? ''));
      requireValue('WHATSAPP_BUSINESS_ACCOUNT_ID', value => /^[0-9]{5,32}$/u.test(value ?? ''));
      requireValue('WHATSAPP_PUBLIC_HOST', value => /^(?=.{4,253}$)(?!-)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/iu.test(value ?? ''));
      requireValue('WHATSAPP_VERIFY_TOKEN', value => /^(?=.{16,256}$)\S+$/u.test(value ?? ''));
      requireValue('WHATSAPP_APP_SECRET', value => /^(?=.{16,256}$)\S+$/u.test(value ?? ''));
      if (enabled(env.WHATSAPP_REAL_AUTHORIZED)) requireValue('WHATSAPP_ACCESS_TOKEN',
        value => /^(?=.{20,4096}$)\S+$/u.test(value ?? ''));
    }
  } else if (mode === 'backup') {
    for (const name of ['POLIS_DATA_DIR', 'POLIS_BACKUP_KEY_FILE', 'POLIS_BACKUP_OUTBOX']) requireValue(name);
  } else if (mode === 'offsite') {
    requireValue('POLIS_BACKUP_OUTBOX', value => present(value) && isAbsolute(value));
    requireValue('POLIS_BACKUP_REMOTE', value => /^[a-zA-Z0-9._-]+:[^\s]+$/u.test(value ?? ''));
  } else errors.push('MODE');
  if (errors.length) throw new Error('Production konfiqurasiyası natamamdır: ' + [...new Set(errors)].join(', '));
  return true;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { validateProductionConfig(process.env, process.argv[2]); console.log('Production konfiqurasiyası uyğundur.'); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
