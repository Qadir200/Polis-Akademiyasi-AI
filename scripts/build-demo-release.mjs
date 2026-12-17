import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';

const [stageArg, backupArg] = process.argv.slice(2);
if (!stageArg || !backupArg) throw new Error('Stage qovluğu və backup yolu tələb olunur.');
const root = resolve(import.meta.dirname, '..');
const stage = resolve(stageArg);
const backup = resolve(backupArg);
if (existsSync(stage)) throw new Error('Release stage artıq mövcuddur; üzərinə yazılmadı.');
const frozen = join(root, 'release-artifacts');
if (existsSync(frozen)) {
  // Real paths, so links and letter case cannot hide a target inside the frozen folder.
  const path = relative(realpathSync.native(frozen), join(realpathSync.native(dirname(stage)), basename(stage)));
  if (path !== '..' && !path.startsWith('..' + sep) && !isAbsolute(path)) {
    throw new Error('release-artifacts qovluğuna yazmaq olmaz.');
  }
}
if (!existsSync(backup)) throw new Error('Backup tapılmadı.');
mkdirSync(stage, { recursive: false });

for (const name of ['START.bat', 'package.json', 'package-lock.json', '.env.example', 'VERSION',
  'START-MVP.bat', 'START-WIFI.bat', 'Caddyfile.production.example', 'README.md', 'ARCHITECTURE.md', 'DEVELOPER_GUIDE.md',
  'ADMIN_GUIDE.md', 'DEPLOYMENT_GUIDE.md', 'WHATSAPP_ACTIVATION_GUIDE.md', 'RELEASE_BLOCKERS.md', 'CHANGELOG.md']) {
  copyFileSync(join(root, name), join(stage, name));
}
for (const directory of ['src', 'public', 'data', 'config', 'scripts', 'deploy', 'node_modules']) {
  cpSync(join(root, directory), join(stage, directory), {
    recursive: true, filter: source => resolve(source) !== import.meta.filename,
  });
}

const databasePath = join(stage, 'faq-local.sqlite');
copyFileSync(backup, databasePath);
const database = new DatabaseSync(databasePath);
try {
  database.exec(`PRAGMA trusted_schema=OFF; PRAGMA secure_delete=ON; BEGIN IMMEDIATE;
    DELETE FROM admin_account; DELETE FROM faq_history; DELETE FROM request_totals; DELETE FROM topic_totals;
    DELETE FROM unanswered_totals; DELETE FROM ai_answer_totals; DELETE FROM ai_daily; DELETE FROM ai_minutes;
    DROP TABLE IF EXISTS ai_latency;
    DELETE FROM wa_events; DELETE FROM wa_totals;
    UPDATE ai_settings SET body=json_set(body,'$.enabled',json('false'));
    UPDATE gemini_settings SET body=json_set(body,'$.enabled',json('false'));
    UPDATE wa_settings SET enabled=0, mode='demo'; COMMIT; VACUUM;`);
} finally { database.close(); }

function files(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? files(path) : [path];
  });
}
const packaged = files(stage).sort();
const secrets = existsSync(join(root, '.env')) ? readFileSync(join(root, '.env'), 'utf8').split(/\r?\n/u)
  .filter(line => /^[A-Z][A-Z0-9_]*=/u.test(line)).map(line => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)])
  .map(([name, value]) => [name, value.trim().replace(/^(["'])(.*?)\1.*$/u, '$2')])
  .filter(([, value]) => value.length >= 8 && !/^change-|^your-|^example/iu.test(value)) : [];
for (const path of packaged) {
  const content = readFileSync(path);
  // Report the variable name only, never its value.
  for (const [name, value] of secrets) if (content.includes(Buffer.from(value))) throw new Error('Paketdə məxfi dəyər aşkarlandı: ' + name);
}
const manifest = packaged.map(path => createHash('sha256').update(readFileSync(path)).digest('hex') + '  ' +
  relative(stage, path).replaceAll('\\', '/')).join('\n') + '\n';
writeFileSync(join(stage, 'PACKAGE_MANIFEST.sha256'), manifest, 'utf8');
const size = files(stage).reduce((sum, path) => sum + statSync(path).size, 0);
console.log(JSON.stringify({ stage, files: packaged.length + 1, bytes: size }));
