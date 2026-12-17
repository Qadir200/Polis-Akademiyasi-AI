import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openFaqStore } from '../src/faq-store.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const appPrefix = '/opt/polis-akademiyasi-ai/';

test('Unit fayllarının Exec sətirlərindəki hər layihə faylı mövcuddur', () => {
  const units = readdirSync(join(root, 'deploy')).filter(name => name.endsWith('.service'));
  assert.ok(units.length > 0);
  const missing = [];
  let checked = 0;
  for (const unit of units) {
    for (const line of readFileSync(join(root, 'deploy', unit), 'utf8').split(/\r?\n/u)) {
      if (!/^Exec\w+=/u.test(line)) continue;
      for (const path of line.slice(line.indexOf('=') + 1).split(/\s+/u).filter(part => part.startsWith(appPrefix))) {
        checked += 1;
        if (!statSync(join(root, path.slice(appPrefix.length)), { throwIfNoEntry: false })?.isFile()) missing.push(unit + ': ' + path);
      }
    }
  }
  assert.ok(checked > 0);
  assert.deepEqual(missing, []);
});

const rootFiles = ['START.bat', 'package.json', 'package-lock.json', '.env.example', 'VERSION',
  'START-MVP.bat', 'START-WIFI.bat', 'Caddyfile.production.example', 'README.md', 'ARCHITECTURE.md', 'DEVELOPER_GUIDE.md',
  'ADMIN_GUIDE.md', 'DEPLOYMENT_GUIDE.md', 'WHATSAPP_ACTIVATION_GUIDE.md', 'RELEASE_BLOCKERS.md', 'CHANGELOG.md'];

// A throwaway project: the script takes its root from its own location, so the real .env is never read.
function fixture(context) {
  const base = mkdtempSync(join(tmpdir(), 'polis-release-'));
  context.after(() => rmSync(base, { recursive: true, force: true }));
  const project = join(base, 'project');
  for (const name of ['src', 'public', 'data', 'config', 'scripts', 'deploy', 'node_modules', 'tests', 'release-artifacts']) {
    mkdirSync(join(project, name), { recursive: true });
    writeFileSync(join(project, name, 'sample.txt'), name);
  }
  for (const name of rootFiles) {
    writeFileSync(join(project, name), name);
  }
  const script = join(project, 'scripts', 'build-demo-release.mjs');
  copyFileSync(join(root, 'scripts', 'build-demo-release.mjs'), script);
  const store = openFaqStore({ memory: true, env: { POLIS_DATA_DIR: base } });
  let backup;
  try { backup = join(base, store.backup()); } finally { store.close(); }
  const run = stage => spawnSync(process.execPath, [script, stage, backup], { cwd: project, encoding: 'utf8' });
  return { base, project, run };
}

test('Release skripti yeni strukturu paketləyir, test və .env fayllarını kənarda saxlayır', context => {
  const { base, project, run } = fixture(context);
  writeFileSync(join(project, '.env'), 'OPENAI_API_KEY=saxta-deyer-12345\n');
  const stage = join(base, 'stage');
  const result = run(stage);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(readdirSync(stage).sort(), [...rootFiles, 'PACKAGE_MANIFEST.sha256', 'config',
    'data', 'deploy', 'faq-local.sqlite', 'node_modules', 'public', 'scripts', 'src'].sort());
  assert.deepEqual(readdirSync(join(stage, 'scripts')), ['sample.txt']);
  assert.match(readFileSync(join(stage, 'PACKAGE_MANIFEST.sha256'), 'utf8'), /  src\/sample\.txt\n/u);
  assert.doesNotMatch(result.stdout + result.stderr, /saxta-deyer/u);
});

test('Release skripti release-artifacts qovluğuna və mövcud qovluğa yazmır', context => {
  const { base, project, run } = fixture(context);
  const frozen = join(project, 'release-artifacts');
  for (const stage of [join(frozen, 'stage'), join(project, 'src', '..', 'release-artifacts', 'stage')]) {
    const result = run(stage);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /release-artifacts/u);
    assert.deepEqual(readdirSync(frozen), ['sample.txt']);
  }
  mkdirSync(join(base, 'existing'));
  assert.notEqual(run(join(base, 'existing')).status, 0);
  assert.deepEqual(readdirSync(join(base, 'existing')), []);
});

test('Məxfi dəyər tapılanda yalnız dəyişənin adı göstərilir', context => {
  const { base, project, run } = fixture(context);
  const secret = 'saxta-deyer-67890';
  writeFileSync(join(project, 'src', 'leak.mjs'), 'const key = `' + secret + '`;\n');
  // Plain, double-quoted, single-quoted, quoted with a comment, quoted with "=" inside.
  const forms = [secret, `"${secret}"`, `'${secret}'`, `"${secret}" # qeyd`, `"${secret}=="`];
  for (const [index, form] of forms.entries()) {
    if (index === 4) writeFileSync(join(project, 'src', 'leak.mjs'), 'const key = `' + secret + '==`;\n');
    writeFileSync(join(project, '.env'), 'PORT=49213\nGEMINI_API_KEY=' + form + '\n');
    const stage = join(base, 'stage-' + index);
    const result = run(stage);
    assert.notEqual(result.status, 0, 'forma ' + index);
    assert.match(result.stderr, /GEMINI_API_KEY/u);
    assert.doesNotMatch(result.stdout + result.stderr, /saxta-deyer|leak\.mjs/u);
    assert.equal(existsSync(join(stage, 'PACKAGE_MANIFEST.sha256')), false);
  }
});
