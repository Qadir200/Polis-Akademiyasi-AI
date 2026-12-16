import { freemem, loadavg, totalmem } from 'node:os';
import { statfsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { checkBackupHealth } from './backup-operations.mjs';
import { dataDirectory } from './faq-db-paths.mjs';
import { openFaqStore } from './faq-store.mjs';

async function localStatus(path, env = process.env) {
  const port = env.PORT ?? '49213';
  const response = await fetch(`http://127.0.0.1:${port}${path}`, { signal: AbortSignal.timeout(3000) });
  if (!response.ok) throw new Error(path + ' status ' + response.status);
  return true;
}

export async function operationalSnapshot(env = process.env) {
  const disk = statfsSync(dataDirectory(env));
  const store = openFaqStore({ env });
  try {
    const settings = store.whatsappSettings();
    const memory = { freeBytes: freemem(), totalBytes: totalmem() };
    const diskState = { freeBytes: disk.bavail * disk.bsize, totalBytes: disk.blocks * disk.bsize };
    const queue = store.whatsappQueue.summary(settings.mode);
    const alerts = [];
    if (memory.freeBytes / memory.totalBytes < 0.05) alerts.push('memory-low');
    if (diskState.freeBytes / diskState.totalBytes < 0.10) alerts.push('disk-low');
    if (queue.uncertain > 0) alerts.push('queue-uncertain');
    return {
      ok: true,
      alerts,
      memory,
      load1m: loadavg()[0],
      disk: diskState,
      database: store.readiness(),
      queue,
      whatsapp: { enabled: settings.enabled, mode: settings.mode, totals: store.whatsappTotals(settings.mode) },
    };
  } finally { store.close(); }
}

export async function runOperationsCheck(command, env = process.env, waitMs = 30_000) {
  if (command === 'liveness') return { ok: await localStatus('/healthz', env) };
  if (command === 'readiness') return { ready: await localStatus('/readyz', env) };
  // Right after start the server is not listening yet, so systemd waits for it here.
  if (command === 'wait-ready') {
    for (const deadline = Date.now() + waitMs; ;) {
      try { return { ready: await localStatus('/readyz', env) }; }
      catch (error) {
        if (Date.now() >= deadline) throw error;
        await new Promise(done => setTimeout(done, 500));
      }
    }
  }
  if (command === 'backup') return { ok: true, backup: await checkBackupHealth(env) };
  if (command === 'snapshot') return operationalSnapshot(env);
  throw new Error('Əmrlər: liveness | readiness | wait-ready | backup | snapshot.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const result = await runOperationsCheck(process.argv[2]);
    console.log(JSON.stringify(result));
    if (Array.isArray(result.alerts) && result.alerts.length) process.exitCode = 2;
  }
  catch (error) { console.error(JSON.stringify({ ok: false, error: error.message })); process.exitCode = 1; }
}
