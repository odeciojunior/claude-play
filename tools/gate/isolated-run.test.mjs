// Testes do portao Linux isolado (E167) e do relator dos testes pulados. So rodam em Linux: o portao
// usa unshare, setpriv e montagens.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SKIPS_REPORTER = path.join(HERE, 'skips-reporter.mjs');
const SKIP = process.platform === 'linux' ? false : 'o portão isolado só roda em Linux';

function tempDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gate-isolated-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));
  return dir;
}

test('o relator imprime cada teste pulado com o motivo, e nada para o que passa', { skip: SKIP }, (t) => {
  const dir = tempDir(t);
  fs.writeFileSync(path.join(dir, 'sample.test.mjs'), `
import test from 'node:test';
test('pulado com motivo', { skip: 'motivo' }, () => {});
test('pulado sem motivo', (t) => { t.skip(); });
test('passa', () => {});
`);
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const result = spawnSync(process.execPath, [
    '--test', `--test-reporter=${pathToFileURL(SKIPS_REPORTER).href}`, '--test-reporter-destination=stdout',
    'sample.test.mjs',
  ], { cwd: dir, encoding: 'utf8', env });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /^SKIP sample\.test\.mjs:3 pulado com motivo -- motivo$/m);
  assert.match(result.stdout, /^SKIP sample\.test\.mjs:4 pulado sem motivo -- sem motivo$/m);
  assert.equal(result.stdout.match(/^SKIP /gm).length, 2);
});
