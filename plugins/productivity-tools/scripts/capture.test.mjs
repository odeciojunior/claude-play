import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { runCapture, runCaptureAsync, awaitJobAsync, runCommand, resolveWin32, shimCommand, spawnPlan, notFoundError } from './capture.mjs';
import { gitBash } from './git-bash.mjs';
import { MAX_COPY_BYTES, SLICE_BYTES, utf8Length, commandDigest, checkCapture, checkSlice, joinSlices, canon, fnv1a } from '../lib/plan-digest.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CAPTURE = path.join(HERE, 'capture.mjs');
const BASH = gitBash();
const fwd = (p) => p.replace(/\\/g, '/');

function cleanEnv() {
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  return env;
}

function makeRepo() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'capture-test-'));
  const r = spawnSync('git', ['init', '-q', dir], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return dir;
}

function gitDirOf(repo) {
  return fwd(path.join(repo, '.git'));
}

function runCli(args, opts = {}) {
  const r = spawnSync(process.execPath, [CAPTURE, ...args], { encoding: 'utf8', env: cleanEnv(), ...opts });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}

function withRepoAsync(fn) {
  const repo = makeRepo();
  return fn(repo).finally(() => fs.rmSync(repo, { recursive: true, force: true }));
}

function withRepo(fn) {
  const repo = makeRepo();
  try {
    return fn(repo);
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
}

function sha256Of(buf) {
  return createHash('sha256').update(buf).digest('hex');
}

function countLines(buf) {
  const s = buf.toString('utf8');
  if (s === '') return 0;
  return s.split('\n').length - 1 + (s.endsWith('\n') ? 0 : 1);
}

test('AC1: 400 linhas, bytes e sha256 iguais aos da execucao direta', () => {
  withRepo((repo) => {
    const script = path.join(repo, 'gen400.js');
    fs.writeFileSync(script, "for (let i = 0; i < 400; i++) console.log('line ' + String(i).padStart(3, '0') + ' ' + 'x'.repeat(22));\n");
    const direct = spawnSync(process.execPath, [script], { cwd: repo });
    assert.equal(direct.status, 0);
    const argv = ['node', script];
    const r = runCli(['run', '--nonce', 'N1', '--task', 'E41-T1', '--cwd', fwd(repo), '--', ...argv]);
    assert.equal(r.code, 0, r.stderr);
    const line = r.stdout.trimEnd();
    assert.ok(utf8Length(line) <= MAX_COPY_BYTES);
    const o = JSON.parse(line);
    assert.equal(o.tool, 'capture');
    assert.equal(o.exit, 0);
    assert.equal(o.bytes, direct.stdout.length);
    assert.ok(o.bytes > 12000);
    assert.equal(o.sha256, sha256Of(direct.stdout));
    assert.equal(o.lines, 400);
    assert.ok(!o.path.includes('\\'));
    assert.ok(o.path.startsWith(`${gitDirOf(repo)}/pt-evidence/E41-T1/`), o.path);
    const saved = fs.readFileSync(o.path);
    assert.equal(countLines(saved), 400);
    assert.equal(sha256Of(saved), o.sha256);
    assert.equal(o.stderrBytes, 0);
    assert.ok(fs.existsSync(o.stderrPath));
    const chk = checkCapture(r.stdout, { nonce: 'N1', cmdDigest: commandDigest({ argv }) });
    assert.equal(chk.ok, true, chk.why);
  });
});

test('AC5: par exit 1 / exit 0 do mesmo comando com saida de 7 KB ou mais', () => {
  withRepo((repo) => {
    const script = path.join(repo, 'flip.js');
    const control = path.join(repo, 'control.txt');
    fs.writeFileSync(script, [
      "const fs = require('fs');",
      "for (let i = 0; i < 200; i++) console.log('row ' + String(i).padStart(3, '0') + ' ' + 'y'.repeat(30));",
      // exitCode, not process.exit(): on Linux a write to a pipe is asynchronous and process.exit() cuts the output.
      `process.exitCode = fs.existsSync(${JSON.stringify(control)}) ? 0 : 1;`,
      '',
    ].join('\n'));
    const argv = ['node', script];
    const a = runCli(['run', '--nonce', 'TAG:E41:T1:a', '--task', 'E41-T1', '--cwd', fwd(repo), '--', ...argv]);
    fs.writeFileSync(control, 'ok');
    const b = runCli(['run', '--nonce', 'TAG:E41:T1:b', '--task', 'E41-T1', '--cwd', fwd(repo), '--', ...argv]);
    assert.equal(a.code, 1);
    assert.equal(b.code, 0);
    const oa = JSON.parse(a.stdout);
    const ob = JSON.parse(b.stdout);
    assert.ok(oa.bytes >= 7000);
    assert.equal(oa.exit, 1);
    assert.equal(ob.exit, 0);
    assert.equal(oa.cmdDigest, ob.cmdDigest);
    assert.notEqual(oa.path, ob.path);
    assert.match(path.basename(oa.path), /^0001-stdout\.txt$/);
    assert.match(path.basename(ob.path), /^0002-stdout\.txt$/);
    const opts = { noncePrefix: 'TAG:E41:T1:', cmdDigest: commandDigest({ argv }) };
    assert.equal(checkCapture(a.stdout, opts).ok, true);
    assert.equal(checkCapture(b.stdout, opts).ok, true);
    assert.equal(checkCapture(a.stdout, { ...opts, cmdDigest: commandDigest({ argv: ['node', 'outro.js'] }) }).ok, false);
    assert.equal(checkCapture(a.stdout, { ...opts, noncePrefix: 'TAG:E41:T2:' }).ok, false);
    const forged = JSON.stringify({ ...oa, exit: 0 });
    assert.equal(checkCapture(forged, opts).ok, false);
  });
});

const SUITE_63 = [
  "const { describe, it } = require('node:test');",
  "const assert = require('node:assert');",
  "describe('grupo', () => {",
  "  for (let i = 0; i < 30; i++) it('ok grupo ' + i, () => {});",
  "  it('FAIL_C', () => { assert.fail('c'); });",
  "  describe('interno', () => {",
  "    for (let i = 0; i < 30; i++) it('ok interno ' + i, () => {});",
  "    it('FAIL_A', () => { assert.fail('a'); });",
  '  });',
  '});',
  "it('FAIL_B', () => { assert.fail('b'); });",
  '',
].join('\n');

test('--tests: suite de 63 testes com 3 falhas vem do extrator', () => {
  withRepo((repo) => {
    const file = path.join(repo, 'big.test.js');
    fs.writeFileSync(file, SUITE_63);
    const r = runCli(['run', '--nonce', 'N2', '--task', 'E41-T2', '--cwd', fwd(repo), '--tests', '--', 'node', '--test', file]);
    assert.equal(r.code, 1, r.stderr);
    const o = JSON.parse(r.stdout);
    assert.equal(o.exit, 1);
    assert.deepEqual(o.extract.failedNames, ['FAIL_A', 'FAIL_B', 'FAIL_C']);
    assert.equal(o.extract.total, 63);
    assert.equal(o.extract.exit, 1);
    assert.equal(o.extract.failedNamesCut, 0);
    assert.ok(utf8Length(r.stdout.trimEnd()) <= SLICE_BYTES);
    assert.equal(checkCapture(r.stdout, { nonce: 'N2' }).ok, true);
  });
});

test('C4: nomes de falha demais sao cortados e o JSON continua dentro de SLICE_BYTES', () => {
  withRepo((repo) => {
    const file = path.join(repo, 'many.test.js');
    fs.writeFileSync(file, [
      "const { it } = require('node:test');",
      "const assert = require('node:assert');",
      "for (let i = 0; i < 200; i++) it('FAIL_' + String(i).padStart(3, '0') + '_' + 'nome-longo-'.repeat(8), () => { assert.fail('x'); });",
      '',
    ].join('\n'));
    const r = runCli(['run', '--nonce', 'N3', '--task', 'E41-T3', '--cwd', fwd(repo), '--tests', '--', 'node', '--test', file]);
    assert.equal(r.code, 1, r.stderr);
    const o = JSON.parse(r.stdout);
    assert.ok(o.extract.failedNamesCut > 0);
    assert.equal(o.extract.failedNames.length + o.extract.failedNamesCut, 200);
    assert.equal(o.extract.fail, 200);
    assert.ok(utf8Length(r.stdout.trimEnd()) <= SLICE_BYTES);
    assert.equal(checkCapture(r.stdout, { nonce: 'N3' }).ok, true);
  });
});

test('E60 AC2: --tests com saida que imita o resumo vale o resumo do runner, em tap e spec', () => {
  withRepo((repo) => {
    const file = path.join(repo, 'fake-summary.test.js');
    const fake = ['tests 999', 'suites 0', 'pass 999', 'fail 0'];
    fs.writeFileSync(file, [
      "const { it } = require('node:test');",
      `it('imita o resumo', () => { for (const l of ${JSON.stringify([...fake, ...fake.map((l) => `ℹ ${l}`)])}) console.log(l); });`,
      "it('segundo', () => {});",
      '',
    ].join('\n'));
    for (const [reporter, nonce, forged] of [['tap', 'E60T', /^# tests 999\r?$/m], ['spec', 'E60S', /^ℹ tests 999\r?$/m]]) {
      const argv = ['node', '--test', `--test-reporter=${reporter}`, file];
      const r = runCli(['run', '--nonce', nonce, '--task', 'E60-T2', '--cwd', fwd(repo), '--tests', '--', ...argv]);
      assert.equal(r.code, 0, r.stderr);
      const o = JSON.parse(r.stdout);
      assert.match(fs.readFileSync(o.path, 'utf8'), forged);
      assert.equal(o.extract.format, `node-${reporter}`);
      assert.equal(o.extract.total, 2);
      assert.equal(o.extract.pass, 2);
      const chk = checkCapture(r.stdout, { nonce, cmdDigest: commandDigest({ argv }) });
      assert.equal(chk.ok, true, chk.why);
    }
  });
});

test('C3: comando que nao e node:test e sai 1 tem extract.format unknown', () => {
  withRepo((repo) => {
    const r = runCli(['run', '--nonce', 'N4', '--task', 'E41-T4', '--cwd', fwd(repo), '--tests', '--', 'node', '-e', "console.log('ola'); process.exit(1)"]);
    assert.equal(r.code, 1, r.stderr);
    const o = JSON.parse(r.stdout);
    assert.equal(o.exit, 1);
    assert.equal(o.extract.format, 'unknown');
    assert.equal(o.extract.total, null);
    assert.deepEqual(o.extract.failedNames, []);
  });
});

test('tail: ultimas linhas inteiras e tailCut conta as demais', () => {
  withRepo((repo) => {
    const r = runCli(['run', '--nonce', 'N5', '--task', 'E41-T5', '--cwd', fwd(repo), '--', 'node', '-e',
      "for (let i = 0; i < 100; i++) console.log('l' + i)"]);
    const o = JSON.parse(r.stdout);
    const lines = o.tail.split('\n');
    assert.equal(lines.length, 40);
    assert.equal(lines.at(-1), 'l99');
    assert.equal(o.tailCut, 60);
    assert.equal(o.lines, 100);
  });
});

test('tail: linha unica gigante e cortada pelo comeco e cabe na linha JSON', () => {
  withRepo((repo) => {
    const r = runCli(['run', '--nonce', 'N6', '--task', 'E41-T6', '--cwd', fwd(repo), '--', 'node', '-e',
      "console.log('a'.repeat(9000) + 'FIM')"]);
    const o = JSON.parse(r.stdout);
    assert.ok(utf8Length(r.stdout.trimEnd()) <= SLICE_BYTES);
    assert.ok(o.tail.endsWith('FIM'));
    assert.equal(o.tailCut, 1);
  });
});

// Roda fn com PT_BASH trocada (undefined apaga) e devolve a variável ao estado anterior.
function withPtBash(value, fn) {
  const old = process.env.PT_BASH;
  const set = (v) => { if (v === undefined) delete process.env.PT_BASH; else process.env.PT_BASH = v; };
  set(value);
  try {
    return fn();
  } finally {
    set(old);
  }
}

test('gitBash: PT_BASH definida volta como está, mesmo sem o arquivo existir', () => {
  const missing = path.join(os.tmpdir(), 'nao-existe-pt-bash', 'bash.exe');
  assert.equal(fs.existsSync(missing), false);
  withPtBash(missing, () => assert.equal(gitBash(), missing));
});

test('gitBash: sem PT_BASH devolve o bash do Git no win32 (ou null) e bash fora dele', () => {
  const found = withPtBash(undefined, () => gitBash());
  if (process.platform !== 'win32') {
    assert.equal(found, 'bash');
  } else if (found !== null) {
    assert.ok(fs.existsSync(found), found);
    assert.match(found, /bash\.exe$/i);
    assert.doesNotMatch(found, /system32/i);
  }
});

function shellTest(name, spawnShell, options = {}) {
  test(name, options, (t) => {
    withRepo((repo) => {
      const probe = spawnShell(repo, ['node', '-e', 'process.exit(0)'], true);
      if (probe === null) {
        t.skip('shell indisponivel neste sistema');
        return;
      }
      const r = spawnShell(repo, ['node', '-e', 'process.exit(3)'], false);
      assert.equal(r.status, 3, `${r.stdout}${r.stderr}`);
      const o = JSON.parse(r.stdout);
      assert.equal(o.exit, 3);
      assert.equal(o.tool, 'capture');
    });
  });
}

function captureArgsText(repo, prog) {
  return `run --nonce S1 --task E41-T8 --cwd ${fwd(repo)} -- ${prog.join(' ')}`;
}

shellTest('AC8: Git Bash com --cwd C:/... preserva o exit 3', (repo, prog, probe) => {
  const cmd = `node '${fwd(CAPTURE)}' ${captureArgsText(repo, prog.slice(0, 2))} '${prog[2]}'`;
  if (probe && BASH === null) return null;
  const r = spawnSync(BASH, ['-c', probe ? 'exit 0' : cmd], { encoding: 'utf8', env: cleanEnv() });
  if (probe) return r.error ? null : r;
  return r;
}, { skip: BASH ? false : 'Git Bash não encontrado; instale o Git ou defina PT_BASH' });

shellTest('AC8: PowerShell com --cwd C:/... preserva o exit 3', (repo, prog, probe) => {
  const cmd = `node '${fwd(CAPTURE)}' ${captureArgsText(repo, prog.slice(0, 2))} '${prog[2]}'; exit $LASTEXITCODE`;
  const r = spawnSync('powershell', ['-NoProfile', '-Command', probe ? 'exit 0' : cmd], { encoding: 'utf8', env: cleanEnv() });
  if (probe) return r.error ? null : r;
  return r;
});

test('--bash com a string exit 4 sai 4', () => {
  withRepo((repo) => {
    const r = runCli(['run', '--nonce', 'N7', '--task', 'E41-T9', '--cwd', fwd(repo), '--bash', 'echo oi; exit 4']);
    assert.equal(r.code, 4, r.stderr + r.stdout);
    const o = JSON.parse(r.stdout);
    assert.equal(o.exit, 4);
    assert.equal(o.cmdDigest, commandDigest({ bash: 'echo oi; exit 4' }));
    assert.equal(o.tail, 'oi');
    assert.equal(checkCapture(r.stdout, { nonce: 'N7', cmdDigest: commandDigest({ bash: 'echo oi; exit 4' }) }).ok, true);
  });
});

test('AC8/C5: --cwd /tmp/x no Windows sai 2 e nada e executado nem gravado', () => {
  withRepo((repo) => {
    const marker = path.join(repo, 'ran.txt');
    const res = runCapture(['run', '--nonce', 'N8', '--task', 'E41-T10', '--cwd', '/tmp/x', '--', 'node', '-e',
      `require('fs').writeFileSync(${JSON.stringify(marker)}, 'x')`], { platform: 'win32', env: cleanEnv() });
    assert.equal(res.code, 2);
    assert.deepEqual(JSON.parse(res.line), {
      tool: 'capture',
      error: 'caminho no estilo msys (/tmp/...) não é aceito no Windows; use C:/...',
    });
    assert.equal(fs.existsSync(marker), false);
    assert.equal(fs.existsSync(path.join(repo, '.git', 'pt-evidence')), false);
  });
});

test('C5: --task com / sai 2 e nada e executado nem gravado', () => {
  withRepo((repo) => {
    const marker = path.join(repo, 'ran2.txt');
    const res = runCapture(['run', '--nonce', 'N9', '--task', 'a/b', '--cwd', fwd(repo), '--', 'node', '-e',
      `require('fs').writeFileSync(${JSON.stringify(marker)}, 'x')`], { platform: 'win32', env: cleanEnv() });
    assert.equal(res.code, 2);
    const o = JSON.parse(res.line);
    assert.equal(o.tool, 'capture');
    assert.match(o.error, /--task/);
    assert.equal(fs.existsSync(marker), false);
    assert.equal(fs.existsSync(path.join(repo, '.git', 'pt-evidence')), false);
    const cli = runCli(['run', '--nonce', 'N9', '--task', 'a/b', '--cwd', fwd(repo), '--', 'node', '-e', '1']);
    assert.equal(cli.code, 2);
  });
});

test('erros de uso e de ambiente saem 2 com JSON claro', () => {
  withRepo((repo) => {
    const noRepo = fs.mkdtempSync(path.join(os.tmpdir(), 'capture-norepo-'));
    try {
      const cases = [
        [['run', '--task', 't', '--', 'node'], /--nonce/],
        [['run', '--nonce', 'n', '--task', 't'], /comando/],
        [['run', '--nonce', 'bad nonce', '--task', 't', '--', 'node'], /--nonce/],
        [['run', '--nonce', 'n', '--task', 't', '--cwd', fwd(noRepo), '--', 'node', '-e', '1'], /git/],
        [['run', '--nonce', 'n', '--task', 't', '--cwd', fwd(repo), '--', 'programa-que-nao-existe-xyz'], /programa-que-nao-existe-xyz/],
        [['outro'], /uso/],
      ];
      for (const [args, re] of cases) {
        const res = runCapture(args, { env: cleanEnv() });
        assert.equal(res.code, 2, args.join(' '));
        const o = JSON.parse(res.line);
        assert.equal(o.tool, 'capture');
        assert.match(o.error, re);
      }
      assert.equal(fs.existsSync(path.join(repo, '.git', 'pt-evidence')), false);
    } finally {
      fs.rmSync(noRepo, { recursive: true, force: true });
    }
  });
});

test('limpeza de 14 dias: 15 dias some, 13 dias fica, pasta vazia some', () => {
  withRepo((repo) => {
    const root = path.join(repo, '.git', 'pt-evidence');
    fs.mkdirSync(path.join(root, 'velha'), { recursive: true });
    fs.mkdirSync(path.join(root, 'nova'), { recursive: true });
    const day = 24 * 3600 * 1000;
    const old = path.join(root, 'velha', '0001-stdout.txt');
    const young = path.join(root, 'nova', '0001-stdout.txt');
    const loose = path.join(root, 'solto.txt');
    for (const [p, days] of [[old, 15], [young, 13], [loose, 15]]) {
      fs.writeFileSync(p, 'x');
      const when = new Date(Date.now() - days * day);
      fs.utimesSync(p, when, when);
    }
    const r = runCli(['run', '--nonce', 'N10', '--task', 'E41-T11', '--cwd', fwd(repo), '--', 'node', '-e', '1']);
    assert.equal(r.code, 0, r.stderr);
    assert.equal(fs.existsSync(old), false);
    assert.equal(fs.existsSync(loose), false);
    assert.equal(fs.existsSync(path.join(root, 'velha')), false);
    assert.equal(fs.existsSync(young), true);
  });
});

test('capturas paralelas na mesma pasta de provas: todas gravam e imprimem a linha JSON', async () => {
  await withRepoAsync(async (repo) => {
    const root = path.join(repo, '.git', 'pt-evidence');
    for (let i = 0; i < 6; i++) fs.mkdirSync(path.join(root, `vazia${i}`), { recursive: true });
    const runOne = (k) => new Promise((resolve) => {
      const c = spawn(process.execPath, [CAPTURE, 'run', '--nonce', `P${k}`, '--task', 'E41-par', '--cwd', fwd(repo), '--', 'node', '-e', '1'], { env: cleanEnv() });
      let out = '';
      c.stdout.on('data', (d) => { out += d; });
      c.on('close', (code) => resolve({ code, out }));
    });
    const rs = await Promise.all(Array.from({ length: 8 }, (_, k) => runOne(k)));
    for (const r of rs) {
      assert.equal(r.code, 0, r.out);
      assert.equal(JSON.parse(r.out).tool, 'capture');
    }
    const files = fs.readdirSync(path.join(root, 'E41-par')).filter((n) => n.endsWith('-stdout.txt'));
    assert.equal(files.length, 8);
  });
});

function runBig(repo, task = 'E41-T1') {
  const script = path.join(repo, 'gen127.js');
  fs.writeFileSync(script, "for (let i = 0; i < 400; i++) console.log('line ' + String(i).padStart(3, '0') + ' ' + 'x'.repeat(22));\n");
  const r = runCli(['run', '--nonce', 'S0', '--task', task, '--cwd', fwd(repo), '--', 'node', script]);
  assert.equal(r.code, 0, r.stderr);
  return JSON.parse(r.stdout);
}

test('slice: fatias remontam com o mesmo sha256 do run e cada uma passa em checkSlice', () => {
  withRepo((repo) => {
    const o = runBig(repo);
    assert.ok(o.bytes > 12000);
    const envs = [];
    let slices = 1;
    for (let k = 0; k < slices; k++) {
      const r = runCli(['slice', '--nonce', 'S1', '--path', o.path, '--cwd', fwd(repo), '--sha', o.sha256, '--slice', String(k)]);
      assert.equal(r.code, 0, r.stderr + r.stdout);
      assert.ok(utf8Length(r.stdout.trimEnd()) <= SLICE_BYTES);
      const env = JSON.parse(r.stdout);
      assert.equal(checkSlice(env, { tool: 'capture', command: 'slice', nonce: 'S1', slice: k }).ok, true);
      slices = env.slices;
      envs.push(env);
    }
    assert.ok(envs.length > 3);
    const joined = joinSlices(envs);
    assert.equal(joined.ok, true, joined.why);
    assert.equal(sha256Of(Buffer.from(joined.text)), o.sha256);
    assert.equal(envs[0].total.sha256, o.sha256);
  });
});

test('slice: --sha diferente sai 1, --slice fora do intervalo sai 2, --path fora de pt-evidence sai 2', () => {
  withRepo((repo) => {
    const o = runBig(repo);
    const base = ['slice', '--nonce', 'S1', '--path', o.path, '--cwd', fwd(repo)];
    const bad = runCli([...base, '--sha', 'a'.repeat(64), '--slice', '0']);
    assert.equal(bad.code, 1);
    assert.equal(JSON.parse(bad.stdout).tool, 'capture');
    assert.ok(JSON.parse(bad.stdout).error);
    for (const k of ['999', '-1', 'x']) {
      const r = runCli([...base, '--sha', o.sha256, '--slice', k]);
      assert.equal(r.code, 2, k);
    }
    const outside = path.join(repo, 'fora.txt');
    fs.writeFileSync(outside, 'x');
    const r = runCli(['slice', '--nonce', 'S1', '--path', fwd(outside), '--cwd', fwd(repo), '--sha', sha256Of('x'), '--slice', '0']);
    assert.equal(r.code, 2);
    const trav = runCli(['slice', '--nonce', 'S1', '--path', `${gitDirOf(repo)}/pt-evidence/../config`, '--cwd', fwd(repo), '--sha', sha256Of('x'), '--slice', '0']);
    assert.equal(trav.code, 2);
  });
});

test('slice: --path /tmp/x no win32 injetado da o erro msys e saida 2', () => {
  withRepo((repo) => {
    const res = runCapture(['slice', '--nonce', 'S1', '--path', '/tmp/x', '--cwd', fwd(repo), '--sha', 'a'.repeat(64), '--slice', '0'],
      { platform: 'win32', env: cleanEnv() });
    assert.equal(res.code, 2);
    assert.deepEqual(JSON.parse(res.line), {
      tool: 'capture',
      error: 'caminho no estilo msys (/tmp/...) não é aceito no Windows; use C:/...',
    });
  });
});

test('prune: apaga so as pastas do prefixo e imprime a linha assinada', () => {
  withRepo((repo) => {
    const root = path.join(repo, '.git', 'pt-evidence');
    for (const d of ['E41-T1', 'E41-T2', 'E40-T1']) {
      fs.mkdirSync(path.join(root, d), { recursive: true });
      fs.writeFileSync(path.join(root, d, '0001-stdout.txt'), 'x');
    }
    const r = runCli(['prune', '--task-prefix', 'E41-', '--cwd', fwd(repo)]);
    assert.equal(r.code, 0, r.stderr + r.stdout);
    const o = JSON.parse(r.stdout);
    assert.deepEqual(o, { tool: 'capture', command: 'prune', removed: ['E41-T1', 'E41-T2'], removedReview: [], swept: [], digest: o.digest });
    assert.equal(fnv1a(JSON.stringify(canon({ tool: o.tool, command: o.command, removed: o.removed, removedReview: o.removedReview, swept: o.swept }))), o.digest);
    assert.equal(fs.existsSync(path.join(root, 'E41-T1')), false);
    assert.equal(fs.existsSync(path.join(root, 'E41-T2')), false);
    assert.equal(fs.existsSync(path.join(root, 'E40-T1')), true);
  });
});

test('prune: o prefixo api- apaga api-T1 e api-gate e mantem api-v2-T1; E4- nao toca E41-T1', () => {
  withRepo((repo) => {
    const root = path.join(repo, '.git', 'pt-evidence');
    for (const d of ['api-T1', 'api-gate', 'api-v2-T1', 'api-v2-gate', 'E41-T1']) {
      fs.mkdirSync(path.join(root, d), { recursive: true });
      fs.writeFileSync(path.join(root, d, '0001-stdout.txt'), 'x'); // pasta vazia seria apagada pela varredura
    }
    const r = runCli(['prune', '--task-prefix', 'api-', '--cwd', fwd(repo)]);
    assert.equal(r.code, 0, r.stderr + r.stdout);
    assert.deepEqual(JSON.parse(r.stdout).removed, ['api-T1', 'api-gate']);
    assert.equal(fs.existsSync(path.join(root, 'api-v2-T1')), true);
    assert.equal(fs.existsSync(path.join(root, 'api-v2-gate')), true);
    const r2 = runCli(['prune', '--task-prefix', 'E4-', '--cwd', fwd(repo)]);
    assert.equal(r2.code, 0, r2.stderr + r2.stdout);
    assert.deepEqual(JSON.parse(r2.stdout).removed, []);
    assert.equal(fs.existsSync(path.join(root, 'E41-T1')), true);
  });
});

test('prune: prefixo vazio ou com / sai 2 e nada e apagado', () => {
  withRepo((repo) => {
    const dir = path.join(repo, '.git', 'pt-evidence', 'E41-T1');
    fs.mkdirSync(dir, { recursive: true });
    for (const p of ['', 'E41/', '../x', 'a\b']) {
      const r = runCli(['prune', '--task-prefix', p, '--cwd', fwd(repo)]);
      assert.equal(r.code, 2, JSON.stringify(p));
      assert.equal(JSON.parse(r.stdout).tool, 'capture');
    }
    const none = runCli(['prune', '--cwd', fwd(repo)]);
    assert.equal(none.code, 2);
    assert.equal(fs.existsSync(dir), true);
  });
});

const DAY = 24 * 3600 * 1000;
const ago = (p, days) => { const w = new Date(Date.now() - days * DAY); fs.utimesSync(p, w, w); };
const put = (root, rel, text = 'x') => {
  const p = path.join(root, ...rel.split('/'));
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, text);
  return p;
};

test('prune: remove review/<p>final.txt e mantem review/<p>v2-final.txt e review/outro-final.txt', () => {
  withRepo((repo) => {
    const root = path.join(repo, '.git', 'pt-evidence');
    for (const f of ['E41-final.txt', 'E41-worktree.diff', 'E41-v2-final.txt', 'outro-final.txt']) put(root, `review/${f}`);
    fs.mkdirSync(path.join(root, 'review', 'E41-sub'), { recursive: true });
    put(root, 'review/E41-sub/a.txt');
    const r = runCli(['prune', '--task-prefix', 'E41-', '--cwd', fwd(repo)]);
    assert.equal(r.code, 0, r.stderr + r.stdout);
    const o = JSON.parse(r.stdout);
    assert.deepEqual(o.removedReview, ['E41-final.txt', 'E41-worktree.diff']);
    assert.deepEqual(o.removed, []);
    const left = fs.readdirSync(path.join(root, 'review')).sort();
    assert.deepEqual(left, ['E41-sub', 'E41-v2-final.txt', 'outro-final.txt']);
    assert.equal(fnv1a(JSON.stringify(canon({ tool: o.tool, command: o.command, removed: o.removed, removedReview: o.removedReview, swept: o.swept }))), o.digest);
  });
});

test('prune com prefixo tambem varre arquivos com mais de 14 dias', () => {
  withRepo((repo) => {
    const root = path.join(repo, '.git', 'pt-evidence');
    const old = put(root, 'velha/0001-stdout.txt');
    const young = put(root, 'nova/0001-stdout.txt');
    ago(old, 15);
    ago(young, 13);
    const r = runCli(['prune', '--task-prefix', 'E41-', '--cwd', fwd(repo)]);
    assert.equal(r.code, 0, r.stderr + r.stdout);
    assert.equal(fs.existsSync(old), false);
    assert.equal(fs.existsSync(path.join(root, 'velha')), false);
    assert.equal(fs.existsSync(young), true);
  });
});

test('prune --older-than 1 remove so o que e antigo e lista os caminhos relativos', () => {
  withRepo((repo) => {
    const root = path.join(repo, '.git', 'pt-evidence');
    const old = put(root, 'E41-T1/0001-stdout.txt');
    const old2 = put(root, 'review/a-final.txt');
    const fresh = put(root, 'E41-T2/0001-stdout.txt');
    ago(old, 2);
    ago(old2, 3);
    const r = runCli(['prune', '--older-than', '1', '--cwd', fwd(repo)]);
    assert.equal(r.code, 0, r.stderr + r.stdout);
    const o = JSON.parse(r.stdout);
    assert.deepEqual(o, { tool: 'capture', command: 'prune', olderThan: 1, removed: ['E41-T1/0001-stdout.txt', 'review/a-final.txt'], digest: o.digest });
    assert.equal(fnv1a(JSON.stringify(canon({ tool: o.tool, command: o.command, olderThan: o.olderThan, removed: o.removed }))), o.digest);
    assert.equal(fs.existsSync(fresh), true);
    assert.equal(fs.existsSync(old), false);
  });
});

test('prune: --older-than com --task-prefix, ou valor invalido, sai 2 e nada e apagado', () => {
  withRepo((repo) => {
    const keep = put(path.join(repo, '.git', 'pt-evidence'), 'E41-T1/0001-stdout.txt');
    ago(keep, 30);
    for (const args of [['--older-than', '1', '--task-prefix', 'E41-'], ['--older-than', '-1'], ['--older-than', '1.5'], ['--older-than', 'x']]) {
      const r = runCli(['prune', ...args, '--cwd', fwd(repo)]);
      assert.equal(r.code, 2, args.join(' '));
      assert.equal(JSON.parse(r.stdout).tool, 'capture');
    }
    assert.equal(fs.existsSync(keep), true);
  });
});

test('prune: no win32 o prefixo ignora a caixa; em linux nao', () => {
  withRepo((repo) => {
    const root = path.join(repo, '.git', 'pt-evidence');
    put(root, 'E41-T1/0001-stdout.txt');
    put(root, 'review/E41-final.txt');
    // Simulating win32 on a POSIX host: an absolute path there looks msys (/tmp/...) and is refused, so pass it relative.
    const cwd = process.platform === 'win32' ? repo : path.relative(process.cwd(), repo);
    const args = ['prune', '--task-prefix', 'e41-', '--cwd', fwd(cwd)];
    const lin = runCapture(args, { platform: 'linux', env: cleanEnv() });
    assert.equal(lin.code, 0);
    assert.deepEqual([JSON.parse(lin.line).removed, JSON.parse(lin.line).removedReview], [[], []]);
    assert.equal(fs.existsSync(path.join(root, 'E41-T1')), true);
    const win = runCapture(args, { platform: 'win32', env: cleanEnv() });
    assert.equal(win.code, 0);
    const o = JSON.parse(win.line);
    assert.deepEqual([o.removed, o.removedReview], [['E41-T1'], ['E41-final.txt']]);
    assert.equal(fs.existsSync(path.join(root, 'E41-T1')), false);
  });
});

test('list: tarefas e review com contagens, bytes e newest corretos', () => {
  withRepo((repo) => {
    const root = path.join(repo, '.git', 'pt-evidence');
    put(root, 'E41-T1/0001-stdout.txt', 'abc');
    put(root, 'E41-T1/0001-stderr.txt', 'de');
    const t2 = put(root, 'E41-T2/0001-stdout.txt', 'f');
    put(root, 'review/E41-final.txt', 'gggg');
    ago(t2, 3);
    const r = runCli(['list', '--cwd', fwd(repo)]);
    assert.equal(r.code, 0, r.stderr + r.stdout);
    const o = JSON.parse(r.stdout);
    assert.equal(o.tool, 'capture');
    assert.equal(o.command, 'list');
    assert.equal(o.cut, undefined);
    const by = Object.fromEntries(o.tasks.map((t) => [t.name, t]));
    assert.deepEqual(Object.keys(by).sort(), ['E41-T1', 'E41-T2', 'review']);
    assert.deepEqual([by['E41-T1'].files, by['E41-T1'].bytes], [2, 5]);
    assert.deepEqual([by['E41-T2'].files, by['E41-T2'].bytes], [1, 1]);
    assert.deepEqual([by.review.files, by.review.bytes], [1, 4]);
    assert.equal(by['E41-T2'].newest, new Date(fs.statSync(t2).mtimeMs).toISOString());
    assert.equal(o.tasks[o.tasks.length - 1].name, 'E41-T2');
    assert.equal(fnv1a(JSON.stringify(canon({ tool: o.tool, command: o.command, tasks: o.tasks }))), o.digest);
  });
});

test('list: sem pt-evidence devolve tasks vazio; passando do limite corta e informa cut', () => {
  withRepo((repo) => {
    const empty = JSON.parse(runCli(['list', '--cwd', fwd(repo)]).stdout);
    assert.deepEqual(empty.tasks, []);
    const root = path.join(repo, '.git', 'pt-evidence');
    for (let i = 0; i < 80; i++) {
      const p = put(root, `plano-longo-${String(i).padStart(3, '0')}-T1/0001-stdout.txt`);
      ago(p, i / 10);
    }
    const r = runCli(['list', '--cwd', fwd(repo)]);
    assert.equal(r.code, 0, r.stderr);
    const line = r.stdout.trim();
    assert.ok(utf8Length(line) <= MAX_COPY_BYTES);
    const o = JSON.parse(line);
    assert.ok(o.cut > 0);
    assert.equal(o.tasks.length + o.cut, 80);
    assert.equal(o.tasks[0].name, 'plano-longo-000-T1');
  });
});

test('prune --task-prefix: swept lista os arquivos que a varredura de 14 dias apagou', () => {
  withRepo((repo) => {
    const root = path.join(repo, '.git', 'pt-evidence');
    ago(put(root, 'velha/0001-stdout.txt'), 15);
    ago(put(root, 'review/outro-final.txt'), 20);
    put(root, 'nova/0001-stdout.txt');
    put(root, 'E41-T1/0001-stdout.txt');
    const o = JSON.parse(runCli(['prune', '--task-prefix', 'E41-', '--cwd', fwd(repo)]).stdout);
    assert.deepEqual(o.removed, ['E41-T1']);
    assert.deepEqual(o.swept, ['review/outro-final.txt', 'velha/0001-stdout.txt']);
    assert.equal(fnv1a(JSON.stringify(canon({ tool: o.tool, command: o.command, removed: o.removed, removedReview: o.removedReview, swept: o.swept }))), o.digest);
  });
});

test('sweep: pasta vazia recem-criada fica (corrida com mkdir); pasta vazia antiga some', () => {
  withRepo((repo) => {
    const root = path.join(repo, '.git', 'pt-evidence');
    fs.mkdirSync(path.join(root, 'fresca'), { recursive: true });
    fs.mkdirSync(path.join(root, 'review'), { recursive: true });
    fs.mkdirSync(path.join(root, 'antiga-vazia'), { recursive: true });
    ago(path.join(root, 'antiga-vazia'), 15);
    const r = runCli(['prune', '--task-prefix', 'E41-', '--cwd', fwd(repo)]);
    assert.equal(r.code, 0, r.stderr + r.stdout);
    assert.equal(fs.existsSync(path.join(root, 'fresca')), true);
    assert.equal(fs.existsSync(path.join(root, 'review')), true);
    assert.equal(fs.existsSync(path.join(root, 'antiga-vazia')), false);
    const r2 = runCli(['run', '--nonce', 'N1', '--task', 'E41-T1', '--cwd', fwd(repo), '--', 'node', '-e', '1']);
    assert.equal(r2.code, 0, r2.stderr);
    assert.equal(fs.existsSync(path.join(root, 'fresca')), true);
  });
});

const digestOk = (o) => { const { digest, ...rest } = o; return fnv1a(JSON.stringify(canon(rest))) === digest; };
function manyOld(root, n, days) {
  for (let i = 0; i < n; i++) ago(put(root, `sobra-${String(i).padStart(4, '0')}/arquivo-com-nome-comprido-${i}-stdout.txt`), days);
}

test('prune --task-prefix: swept passa do limite de copia e sai cortado com sweptCut e digest valido', () => {
  withRepo((repo) => {
    const root = path.join(repo, '.git', 'pt-evidence');
    manyOld(root, 400, 20);
    const line = runCli(['prune', '--task-prefix', 'E41-', '--cwd', fwd(repo)]).stdout.trim();
    assert.ok(utf8Length(line) <= MAX_COPY_BYTES);
    const o = JSON.parse(line);
    assert.ok(o.sweptCut > 0);
    assert.equal(o.swept.length + o.sweptCut, 400);
    assert.equal(o.swept[0], 'sobra-0000/arquivo-com-nome-comprido-0-stdout.txt');
    assert.ok(digestOk(o));
  });
});

test('prune --older-than: removed passa do limite de copia e sai cortado com removedCut e digest valido', () => {
  withRepo((repo) => {
    const root = path.join(repo, '.git', 'pt-evidence');
    manyOld(root, 400, 20);
    const line = runCli(['prune', '--older-than', '1', '--cwd', fwd(repo)]).stdout.trim();
    assert.ok(utf8Length(line) <= MAX_COPY_BYTES);
    const o = JSON.parse(line);
    assert.ok(o.removedCut > 0);
    assert.equal(o.removed.length + o.removedCut, 400);
    assert.ok(digestOk(o));
  });
});

test('prune: sem corte, sweptCut e removedCut nao aparecem', () => {
  withRepo((repo) => {
    const root = path.join(repo, '.git', 'pt-evidence');
    manyOld(root, 3, 20);
    const a = JSON.parse(runCli(['prune', '--task-prefix', 'E41-', '--cwd', fwd(repo)]).stdout);
    assert.equal(a.swept.length, 3);
    assert.ok(!('sweptCut' in a) && !('removedCut' in a) && !('removedReviewCut' in a));
    manyOld(root, 3, 20);
    const b = JSON.parse(runCli(['prune', '--older-than', '1', '--cwd', fwd(repo)]).stdout);
    assert.equal(b.removed.length, 3);
    assert.ok(!('removedCut' in b));
  });
});

test('prune e list: --nonce opcional entra no objeto assinado e e validado', () => {
  withRepo((repo) => {
    const root = path.join(repo, '.git', 'pt-evidence');
    put(root, 'E41-T1/0001-stdout.txt');
    const l = JSON.parse(runCli(['list', '--nonce', 'L:1', '--cwd', fwd(repo)]).stdout);
    assert.equal(l.nonce, 'L:1');
    assert.equal(fnv1a(JSON.stringify(canon({ tool: l.tool, command: l.command, nonce: l.nonce, tasks: l.tasks }))), l.digest);
    const noNonce = JSON.parse(runCli(['list', '--cwd', fwd(repo)]).stdout);
    assert.equal('nonce' in noNonce, false);
    assert.notEqual(noNonce.digest, l.digest);
    const p = JSON.parse(runCli(['prune', '--older-than', '1', '--nonce', 'P-1', '--cwd', fwd(repo)]).stdout);
    assert.equal(p.nonce, 'P-1');
    assert.equal(fnv1a(JSON.stringify(canon({ tool: p.tool, command: p.command, nonce: p.nonce, olderThan: p.olderThan, removed: p.removed }))), p.digest);
    const q = JSON.parse(runCli(['prune', '--task-prefix', 'E41-', '--nonce', 'P2', '--cwd', fwd(repo)]).stdout);
    assert.equal(q.nonce, 'P2');
    assert.equal(fnv1a(JSON.stringify(canon({ tool: q.tool, command: q.command, nonce: q.nonce, removed: q.removed, removedReview: q.removedReview, swept: q.swept }))), q.digest);
    for (const args of [['list'], ['prune', '--older-than', '1']]) {
      const bad = runCli([...args, '--nonce', 'a b', '--cwd', fwd(repo)]);
      assert.equal(bad.code, 2);
      assert.match(JSON.parse(bad.stdout).error, /--nonce/);
    }
  });
});

test('slice: prefixo de 12 caracteres confere, 64 continua valendo, saida traz total.sha256 completo', () => {
  withRepo((repo) => {
    const o = runBig(repo);
    const base = ['slice', '--nonce', 'S1', '--path', o.path, '--cwd', fwd(repo), '--slice', '0'];
    for (const sha of [o.sha256.slice(0, 12), o.sha256.slice(0, 40), o.sha256]) {
      const r = runCli([...base, '--sha', sha]);
      assert.equal(r.code, 0, r.stderr + r.stdout);
      assert.equal(JSON.parse(r.stdout).total.sha256, o.sha256);
    }
  });
});

test('slice: prefixo errado sai 1; menos de 12, maiusculas, nao-hex ou acima de 64 saem 2', () => {
  withRepo((repo) => {
    const o = runBig(repo);
    const base = ['slice', '--nonce', 'S1', '--path', o.path, '--cwd', fwd(repo), '--slice', '0'];
    const wrong = runCli([...base, '--sha', '0'.repeat(12)]);
    assert.equal(wrong.code, 1, wrong.stdout);
    assert.match(JSON.parse(wrong.stdout).error, /não confere/);
    for (const sha of [o.sha256.slice(0, 11), o.sha256.slice(0, 12).toUpperCase(), 'g'.repeat(12), `${o.sha256}0`]) {
      const r = runCli([...base, '--sha', sha]);
      assert.equal(r.code, 2, sha);
      assert.match(JSON.parse(r.stdout).error, /prefixo sha256 hexadecimal minúsculo de 12 a 64/);
    }
  });
});

test('run --brief: sem tail e tailCut, digest confere pela regra do workflow e cmdDigest nao depende do flag', () => {
  withRepo((repo) => {
    const gen = ['node', '-e', "for (let i = 0; i < 100; i++) console.log('l' + i)"];
    const plain = runCli(['run', '--nonce', 'B1', '--task', 'E39-B', '--cwd', fwd(repo), '--', ...gen]);
    const brief = runCli(['run', '--nonce', 'B1', '--task', 'E39-B', '--cwd', fwd(repo), '--brief', '--', ...gen]);
    const op = JSON.parse(plain.stdout);
    const ob = JSON.parse(brief.stdout);
    assert.ok('tail' in op && 'tailCut' in op);
    assert.ok(!('tail' in ob) && !('tailCut' in ob));
    assert.equal(ob.cmdDigest, op.cmdDigest);
    assert.equal(ob.cmdDigest, commandDigest({ argv: gen }));
    assert.equal(ob.lines, 100);
    assert.equal(ob.exit, 0);
    assert.ok(digestOk(ob));
    assert.equal(checkCapture(brief.stdout, { nonce: 'B1', cmdDigest: commandDigest({ argv: gen }) }).ok, true);
    const { tail, tailCut, digest, path: p1, stderrPath: e1, durationMs: ms1, ...rest } = op;
    const { digest: d2, path: p2, stderrPath: e2, durationMs: ms2, ...restBrief } = ob;
    for (const ms of [ms1, ms2]) assert.ok(Number.isInteger(ms) && ms >= 0, String(ms));
    assert.notEqual(digest, d2);
    assert.deepEqual(restBrief, rest);
  });
});

test('run --brief com --bash e com --tests: sem tail, cmdDigest igual ao sem --brief', () => {
  withRepo((repo) => {
    const a = JSON.parse(runCli(['run', '--nonce', 'B2', '--task', 'E39-B', '--cwd', fwd(repo), '--bash', 'echo oi; exit 4']).stdout);
    const b = JSON.parse(runCli(['run', '--nonce', 'B2', '--task', 'E39-B', '--cwd', fwd(repo), '--brief', '--bash', 'echo oi; exit 4']).stdout);
    assert.equal(b.exit, 4);
    assert.ok(!('tail' in b) && !('tailCut' in b));
    assert.equal(b.cmdDigest, a.cmdDigest);
    assert.equal(b.cmdDigest, commandDigest({ bash: 'echo oi; exit 4' }));
    assert.ok(digestOk(b));
    const file = path.join(repo, 'big.test.js');
    fs.writeFileSync(file, SUITE_63);
    const t = runCli(['run', '--nonce', 'B3', '--task', 'E39-B', '--cwd', fwd(repo), '--tests', '--brief', '--', 'node', '--test', file]);
    const ot = JSON.parse(t.stdout);
    assert.ok(!('tail' in ot) && !('tailCut' in ot));
    assert.deepEqual(ot.extract.failedNames, ['FAIL_A', 'FAIL_B', 'FAIL_C']);
    assert.ok(digestOk(ot));
    assert.equal(checkCapture(t.stdout, { nonce: 'B3' }).ok, true);
  });
});

function taskDirOf(repo, task) {
  return path.join(repo, '.git', 'pt-evidence', task);
}

test('E42 checkCapture: a wrong nonce and a wrong cmdDigest return expected and got', () => {
  withRepo((repo) => {
    const r = runCli(['run', '--nonce', 'E42N', '--task', 'E42-T3', '--cwd', fwd(repo), '--bash', 'echo oi']);
    assert.equal(r.code, 0, r.stderr);
    const o = JSON.parse(r.stdout);
    const cmdDigest = commandDigest({ bash: 'echo oi' });
    assert.equal(o.cmdDigest, cmdDigest);
    assert.deepEqual(checkCapture(r.stdout, { nonce: 'OUTRO', cmdDigest }), {
      ok: false, why: 'the nonce of the output is not the one of this run', expected: 'OUTRO', got: o.nonce,
    });
    const other = commandDigest({ bash: 'echo outro' });
    assert.notEqual(other, o.cmdDigest);
    assert.deepEqual(checkCapture(r.stdout, { nonce: 'E42N', cmdDigest: other }), {
      ok: false, why: 'the output is not from the expected command', expected: other, got: o.cmdDigest,
    });
  });
});

test('run grava <seq>-line.json igual a linha impressa, com e sem --brief', () => {
  withRepo((repo) => {
    const a = runCli(['run', '--nonce', 'L1', '--task', 'E39-L', '--cwd', fwd(repo), '--bash', 'echo oi']);
    const b = runCli(['run', '--nonce', 'L2', '--task', 'E39-L', '--cwd', fwd(repo), '--brief', '--bash', 'echo oi']);
    const dir = taskDirOf(repo, 'E39-L');
    assert.deepEqual(fs.readdirSync(dir).sort(), ['0001-line.json', '0001-stderr.txt', '0001-stdout.txt', '0002-line.json', '0002-stderr.txt', '0002-stdout.txt']);
    assert.equal(fs.readFileSync(path.join(dir, '0001-line.json'), 'utf8').replace(/\n$/, ''), a.stdout.replace(/\n$/, ''));
    assert.equal(fs.readFileSync(path.join(dir, '0002-line.json'), 'utf8').replace(/\n$/, ''), b.stdout.replace(/\n$/, ''));
  });
});

const lineCli = (repo, nonce, task = 'E43-L') => runCli(['line', '--nonce', nonce, '--task', task, '--cwd', fwd(repo)]);
const refusal = (nonce, task) => ({ tool: 'capture', command: 'line', nonce, task, error: `no signed line with this nonce in pt-evidence/${task}` });

test('E43 AC1: line reimprime em forma brief a linha gravada, com e sem --brief', () => {
  withRepo((repo) => {
    const file = path.join(repo, 'big.test.js');
    fs.writeFileSync(file, SUITE_63);
    const brief = runCli(['run', '--nonce', 'LB', '--task', 'E43-L', '--cwd', fwd(repo), '--brief', '--bash', 'echo oi; exit 4']);
    const full = runCli(['run', '--nonce', 'LF', '--task', 'E43-L', '--cwd', fwd(repo), '--tests', '--', 'node', '--test', file]);
    assert.equal(brief.code, 4, brief.stderr + brief.stdout);
    assert.equal(full.code, 1, full.stderr + full.stdout);
    const dir = taskDirOf(repo, 'E43-L');
    const reread = (nonce, cmdDigest) => {
      const r = lineCli(repo, nonce);
      assert.equal(r.code, 0, r.stderr + r.stdout);
      const chk = checkCapture(r.stdout, { nonce, cmdDigest });
      assert.equal(chk.ok, true, chk.why);
      const o = JSON.parse(r.stdout);
      assert.ok(!('tail' in o) && !('tailCut' in o), r.stdout);
      return r.stdout.replace(/\n$/, '');
    };
    const b = reread('LB', commandDigest({ bash: 'echo oi; exit 4' }));
    assert.equal(b, brief.stdout.replace(/\n$/, ''));
    assert.equal(b, fs.readFileSync(path.join(dir, '0001-line.json'), 'utf8'));
    const f = reread('LF', commandDigest({ argv: ['node', '--test', file] }));
    const saved = JSON.parse(fs.readFileSync(path.join(dir, '0002-line.json'), 'utf8'));
    assert.ok('tail' in saved && 'tailCut' in saved);
    const { digest, tail, tailCut, ...rest } = saved;
    assert.equal(f, JSON.stringify({ ...rest, digest: fnv1a(JSON.stringify(canon(rest))) }));
    assert.deepEqual(JSON.parse(f).extract.failedNames, ['FAIL_A', 'FAIL_B', 'FAIL_C']);
  });
});

test('E43 AC1: com o mesmo nonce vale a maior seq e o arquivo de digest errado é ignorado', () => {
  withRepo((repo) => {
    const run = (bash) => runCli(['run', '--nonce', 'LS', '--task', 'E43-L', '--cwd', fwd(repo), '--brief', '--bash', bash]);
    const first = run('echo um');
    const second = run('echo dois; exit 2');
    const dir = taskDirOf(repo, 'E43-L');
    const tamper = (name) => {
      const p = path.join(dir, name);
      const o = JSON.parse(fs.readFileSync(p, 'utf8'));
      fs.writeFileSync(p, JSON.stringify({ ...o, exit: o.exit + 1 }));
    };
    let r = lineCli(repo, 'LS');
    assert.equal(r.code, 0, r.stderr + r.stdout);
    assert.equal(r.stdout, second.stdout);
    tamper('0002-line.json');
    r = lineCli(repo, 'LS');
    assert.equal(r.code, 0, r.stderr + r.stdout);
    assert.equal(r.stdout, first.stdout);
    fs.writeFileSync(path.join(dir, '0003-line.json'), 'nao e json');
    fs.writeFileSync(path.join(dir, '0004-line.json'), 'null');
    assert.equal(lineCli(repo, 'LS').stdout, first.stdout);
    tamper('0001-line.json');
    r = lineCli(repo, 'LS');
    assert.equal(r.code, 1, r.stderr + r.stdout);
    assert.deepEqual(JSON.parse(r.stdout), refusal('LS', 'E43-L'));
  });
});

test('E43 AC1: nonce sem linha e task sem pasta saem 1 com o nonce do pedido', () => {
  withRepo((repo) => {
    runCli(['run', '--nonce', 'LA', '--task', 'E43-L', '--cwd', fwd(repo), '--brief', '--bash', 'echo oi']);
    for (const [nonce, task] of [['OUTRO', 'E43-L'], ['LA', 'sem-pasta']]) {
      const r = lineCli(repo, nonce, task);
      assert.equal(r.code, 1, r.stderr + r.stdout);
      assert.equal(r.stdout, `${JSON.stringify(refusal(nonce, task))}\n`);
    }
    assert.equal(fs.existsSync(taskDirOf(repo, 'sem-pasta')), false);
  });
});

test('E43 AC1: uso errado de line sai 2 sem nonce', () => {
  withRepo((repo) => {
    const cwd = ['--cwd', fwd(repo)];
    const cases = [
      [['line', '--nonce', 'bad nonce', '--task', 't', ...cwd], /--nonce/],
      [['line', '--task', 't', ...cwd], /--nonce/],
      [['line', '--nonce', 'n', '--task', 'a/b', ...cwd], /--task/],
      [['line', '--nonce', 'n', ...cwd], /--task/],
      [['line', '--nonce', 'n', '--task', 't', '--prefix', 'p', ...cwd], /argumento desconhecido/],
      [['line', '--nonce', 'n', '--task', 't', '--cwd', '/tmp/x'], /msys/],
      [['outro'], /line/],
    ];
    for (const [args, re] of cases) {
      const res = runCapture(args, { platform: 'win32', env: cleanEnv() });
      assert.equal(res.code, 2, args.join(' '));
      const o = JSON.parse(res.line);
      assert.deepEqual(Object.keys(o), ['tool', 'error']);
      assert.equal(o.tool, 'capture');
      assert.match(o.error, re);
    }
  });
});

const pairsRun = (repo, nonce, bash) => runCli(['run', '--nonce', nonce, '--task', 'E39-P', '--cwd', fwd(repo), '--brief', '--bash', bash]);
const pairsCli = (repo, prefix = 'P', extra = []) => {
  const r = runCli(['pairs', '--nonce', 'PN', '--task', 'E39-P', '--prefix', prefix, '--cwd', fwd(repo), ...extra]);
  assert.equal(r.code, 0, r.stderr + r.stdout);
  return { raw: r.stdout, o: JSON.parse(r.stdout) };
};

test('pairs: comandos diferentes nao fazem par e a linha e curta', () => {
  withRepo((repo) => {
    pairsRun(repo, 'P1', 'exit 1');
    pairsRun(repo, 'P2', 'exit 1');
    pairsRun(repo, 'P3', 'exit 0');
    const { o, raw } = pairsCli(repo);
    assert.equal(o.tool, 'capture');
    assert.equal(o.command, 'pairs');
    assert.equal(o.nonce, 'PN');
    assert.equal(o.task, 'E39-P');
    assert.equal(o.runs, 3);
    assert.equal(o.pair, false);
    assert.ok(utf8Length(raw) < MAX_COPY_BYTES / 4);
  });
});

test('pairs: dupla do mesmo comando e conferida pelo checkCapture e pela regra de digest', () => {
  withRepo((repo) => {
    pairsRun(repo, 'P1', 'exit 3');
    pairsRun(repo, 'P2', 'exit 0');
    const { o, raw } = pairsCli(repo);
    assert.equal(o.pair, false);
    // mesmo comando: usa um arquivo que muda de estado
    const flag = fwd(path.join(repo, 'flag'));
    const cmd = `test -f ${flag}`;
    pairsRun(repo, 'P3', cmd);
    fs.writeFileSync(flag, 'x');
    pairsRun(repo, 'P4', cmd);
    const r = pairsCli(repo);
    assert.equal(r.o.runs, 4);
    assert.equal(r.o.pair, true);
    assert.equal(r.o.red, 'P3');
    assert.equal(r.o.green, 'P4');
    assert.equal(r.o.cmdDigest, commandDigest({ bash: cmd }));
    assert.ok(digestOk(r.o));
    assert.equal(checkCapture(r.raw, { nonce: 'PN' }).ok, true);
    assert.ok(raw.length > 0);
  });
});

test('pairs: so verde, verde antes do vermelho e cmdDigest diferente nao fazem par', () => {
  withRepo((repo) => {
    const flag = fwd(path.join(repo, 'flag'));
    const cmd = `test -f ${flag}`;
    fs.writeFileSync(flag, 'x');
    pairsRun(repo, 'P1', cmd);
    assert.deepEqual([pairsCli(repo).o.runs, pairsCli(repo).o.pair, pairsCli(repo).o.red, pairsCli(repo).o.green, pairsCli(repo).o.cmdDigest], [1, false, null, null, null]);
    fs.rmSync(flag);
    pairsRun(repo, 'P2', cmd);
    assert.equal(pairsCli(repo).o.pair, false);
    pairsRun(repo, 'P3', 'exit 1');
    pairsRun(repo, 'P4', 'exit 0');
    assert.equal(pairsCli(repo).o.pair, false);
  });
});

test('pairs: linha de outro prefixo e line.json adulterado sao ignorados; pasta inexistente da runs 0', () => {
  withRepo((repo) => {
    const flag = fwd(path.join(repo, 'flag'));
    const cmd = `test -f ${flag}`;
    runCli(['run', '--nonce', 'X1', '--task', 'E39-P', '--cwd', fwd(repo), '--brief', '--bash', cmd]);
    fs.writeFileSync(flag, 'x');
    pairsRun(repo, 'P2', cmd);
    let o = pairsCli(repo).o;
    assert.equal(o.runs, 1);
    assert.equal(o.pair, false);
    fs.rmSync(flag);
    pairsRun(repo, 'P3', cmd);
    fs.writeFileSync(flag, 'x');
    pairsRun(repo, 'P4', cmd);
    const dir = taskDirOf(repo, 'E39-P');
    const file = path.join(dir, '0004-line.json');
    const text = fs.readFileSync(file, 'utf8');
    fs.writeFileSync(file, text.replace('"exit":0', '"exit":1'));
    o = pairsCli(repo).o;
    assert.equal(o.runs, 2);
    assert.equal(o.pair, false);
    fs.writeFileSync(file, 'nao e json');
    assert.equal(pairsCli(repo).o.runs, 2);
    const none = runCli(['pairs', '--nonce', 'PN', '--task', 'sem-pasta', '--prefix', 'P', '--cwd', fwd(repo)]);
    assert.equal(none.code, 0);
    const on = JSON.parse(none.stdout);
    assert.deepEqual([on.runs, on.pair, on.red, on.green, on.cmdDigest], [0, false, null, null, null]);
    assert.ok(digestOk(on));
  });
});

test('pairs: flags faltando saem 2 com {tool, error}', () => {
  withRepo((repo) => {
    for (const args of [['--task', 'T', '--prefix', 'P'], ['--nonce', 'N', '--prefix', 'P'], ['--nonce', 'N', '--task', 'T']]) {
      const r = runCli(['pairs', ...args, '--cwd', fwd(repo)]);
      assert.equal(r.code, 2);
      const o = JSON.parse(r.stdout);
      assert.equal(o.tool, 'capture');
      assert.ok(typeof o.error === 'string');
    }
  });
});

test('E44 AC2: tail sem ANSI e stdout.txt intacto', () => {
  withRepo((repo) => {
    const script = path.join(repo, 'color.js');
    fs.writeFileSync(script, "for (let i = 0; i < 3; i++) console.log('\x1b[32m✔ ok ' + i + '\x1b[39m');\n");
    const direct = spawnSync(process.execPath, [script], { cwd: repo });
    assert.equal(direct.status, 0);
    const r = runCli(['run', '--nonce', 'E44A', '--task', 'E44-T2', '--cwd', fwd(repo), '--', 'node', script]);
    assert.equal(r.code, 0, r.stderr);
    const o = JSON.parse(r.stdout);
    assert.ok(!o.tail.includes('\x1b'), JSON.stringify(o.tail));
    assert.equal(o.tail, '✔ ok 0\n✔ ok 1\n✔ ok 2');
    const saved = fs.readFileSync(o.path);
    assert.ok(saved.includes(0x1b));
    assert.equal(sha256Of(saved), o.sha256);
    assert.equal(o.sha256, sha256Of(direct.stdout));
    assert.equal(o.bytes, direct.stdout.length);
    assert.equal(o.lines, countLines(direct.stdout));
    const chk = checkCapture(r.stdout, { nonce: 'E44A' });
    assert.equal(chk.ok, true, chk.why);
  });
});

test('E44 C5: o filho recebe NO_COLOR=1 e FORCE_COLOR=0', () => {
  withRepo((repo) => {
    const script = path.join(repo, 'env.js');
    fs.writeFileSync(script, "console.log(process.env.NO_COLOR + ' ' + process.env.FORCE_COLOR);\n");
    const env = { ...cleanEnv(), FORCE_COLOR: '1' };
    const r = runCapture(['run', '--nonce', 'E44B', '--task', 'E44-T2', '--cwd', fwd(repo), '--', 'node', script], { env });
    assert.equal(r.code, 0, r.line);
    assert.equal(JSON.parse(r.line).tail, '1 0');
  });
});

test('E44 C4: portao vitest vermelho com --tests, com e sem --brief', () => {
  withRepo((repo) => {
    const script = path.join(repo, 'vitest-red.js');
    const summary = '      \x1b[2mTests \x1b[22m \x1b[1m\x1b[31m1 failed\x1b[39m\x1b[22m\x1b[2m | \x1b[22m\x1b[1m\x1b[32m2 passed\x1b[39m\x1b[22m'
      + '\x1b[2m | \x1b[22m\x1b[33m1 skipped\x1b[39m\x1b[2m | \x1b[22m\x1b[90m1 todo\x1b[39m\x1b[90m (5)\x1b[39m';
    fs.writeFileSync(script, `console.log(${JSON.stringify(summary)}); process.exitCode = 1;\n`);
    const direct = spawnSync(process.execPath, [script], { cwd: repo });
    assert.equal(direct.status, 1);
    for (const [nonce, extra] of [['E44C', []], ['E44D', ['--brief']]]) {
      const r = runCli(['run', '--nonce', nonce, '--task', 'E44-T2', '--cwd', fwd(repo), '--tests', ...extra, '--', 'node', script]);
      assert.equal(r.code, 1, r.stderr);
      const o = JSON.parse(r.stdout);
      assert.equal(o.exit, 1);
      assert.deepEqual(o.extract, { format: 'vitest', exit: 1, total: 5, pass: 2, fail: 1, skipped: 1, failedNames: null, failedNamesCut: 0 });
      assert.equal(o.bytes, direct.stdout.length);
      assert.equal(o.sha256, sha256Of(direct.stdout));
      assert.equal(o.lines, countLines(direct.stdout));
      const chk = checkCapture(r.stdout, { nonce });
      assert.equal(chk.ok, true, chk.why);
      if (extra.length) assert.ok(!('tail' in o));
      else {
        assert.ok(!o.tail.includes('\x1b'), JSON.stringify(o.tail));
        assert.match(o.tail, /Tests {2}1 failed \| 2 passed \| 1 skipped \| 1 todo \(5\)/);
      }
    }
  });
});

// E71: no win32 o programa sai do PATH e do PATHEXT; o que depende do cmd.exe fica num if de plataforma.
const WIN = process.platform === 'win32';

function withShims(files, fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'capture-shim-'));
  try {
    for (const [name, content] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), content);
    const env = cleanEnv();
    const old = Object.keys(env).filter((k) => k.toLowerCase() === 'path').map((k) => [k, env[k]]);
    for (const [k] of old) delete env[k];
    env.Path = [dir, ...old.map(([, v]) => v)].join(';');
    return fn(dir, env);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

const bat = (...lines) => ['@echo off', ...lines, ''].join('\r\n');
const runArgs = (repo, ...program) => ['run', '--nonce', 'E71', '--task', 'E71-T1', '--cwd', fwd(repo), '--', ...program];
const runWin = (repo, env, ...program) => runCapture(runArgs(repo, ...program), { env });

test('E71 AC1: shim .cmd e .bat achados no PATH rodam, com o cmdDigest do comando pedido', () => {
  withShims({ 'e71cmd.cmd': bat('echo saida-cmd %1'), 'e71bat.bat': bat('echo saida-bat %1') }, (dir, env) => {
    for (const [name, file, word] of [['e71cmd', 'e71cmd.cmd', 'saida-cmd'], ['e71bat', 'e71bat.bat', 'saida-bat']]) {
      const found = path.join(dir, file);
      assert.equal(resolveWin32(name, env), found);
      assert.equal(resolveWin32(file, env), found);
      assert.deepEqual(shimCommand(found, ['um', 'dois tres', ''], { comspec: 'X:/cmd.exe' }), {
        file: 'X:/cmd.exe', args: ['/d', '/s', '/v:off', '/c', `"call "${found}" "um" "dois tres" """`], windowsVerbatimArguments: true,
      });
      assert.equal(shimCommand(found, [], {}).file, 'cmd.exe');
      assert.deepEqual(spawnPlan([name, 'um'], { platform: 'win32', env }), shimCommand(found, ['um'], env));
      if (WIN) {
        withRepo((repo) => {
          const r = runWin(repo, env, name, 'um');
          assert.equal(r.code, 0, r.line);
          const o = JSON.parse(r.line);
          assert.equal(fs.readFileSync(o.path, 'utf8'), `${word} "um"\r\n`);
          assert.equal(o.cmdDigest, commandDigest({ argv: [name, 'um'] }));
        });
      }
    }
  });
});

test('E71 R3: PATH em ordem, so PATHEXT permitido, entrada com aspas, relativa ignorada e .exe pelo spawn cru', () => {
  withShims({ 'e71ord.exe': '', 'e71js.js': '' }, (first, env) => {
    withShims({ 'e71ord.cmd': bat(), 'e71two.cmd': bat(), 'e71two.bat': bat() }, (second) => {
      const e = { PATH: ['', '.', `"${first}"`, second].join(';') };
      assert.equal(resolveWin32('e71ord', e), path.join(first, 'e71ord.exe'));
      assert.deepEqual(spawnPlan(['e71ord', 'a%b'], { platform: 'win32', env: e }), { file: 'e71ord', args: ['a%b'], windowsVerbatimArguments: false });
      assert.equal(resolveWin32('e71two', { ...e, pathext: '.JS;.BAT;.CMD' }), path.join(second, 'e71two.bat'));
      assert.equal(resolveWin32('e71two', { ...e, PathExt: '.CMD;.BAT' }), path.join(second, 'e71two.cmd'));
      assert.equal(resolveWin32('e71js', { ...e, PATHEXT: '.JS' }), null);
      assert.equal(resolveWin32('e71nada', env), null);
      const cwd = process.cwd();
      process.chdir(second);
      try {
        assert.equal(resolveWin32('e71two', { Path: '.' }), null);
      } finally {
        process.chdir(cwd);
      }
    });
  });
});

test('E71 C1: argumento com metacaractere do cmd chega literal ao shim', () => {
  const echoArgs = 'console.log(JSON.stringify(process.argv.slice(2)));\n';
  withShims({ 'e71argv.cmd': bat(`"${process.execPath}" "%~dp0argv.js" %*`), 'argv.js': echoArgs }, (dir, env) => {
    const args = ['a&echo INJ', 'b|c<d>e f', '(x) y', ''];
    assert.ok(shimCommand(path.join(dir, 'e71argv.cmd'), args, env).args.at(-1).includes('"a&echo INJ"'));
    if (WIN) {
      withRepo((repo) => {
        const r = runWin(repo, env, 'e71argv', ...args);
        assert.equal(r.code, 0, r.line);
        const out = fs.readFileSync(JSON.parse(r.line).path, 'utf8');
        assert.equal(out, `${JSON.stringify(args)}\n`);
        assert.ok(!/^INJ/m.test(out));
      });
    }
  });
});

test('E71 C2: o que nao da para escapar e recusado sem rodar nem gravar nada', () => {
  withShims({ 'e71rec.cmd': bat('echo rodou> "%~dp0marcador.txt"') }, (dir, env) => {
    const shim = path.join(dir, 'e71rec.cmd');
    const bad = ['%PATH%', 'oi!', 'x^y', 'a"b', 'a\rb', 'a\nb', 'a\0b', 'fim\\'];
    for (const arg of bad) assert.throws(() => shimCommand(shim, ['ok', arg], env), /--bash/, JSON.stringify(arg));
    for (const c of ['"', '%', '!', '^', '\r', '\n', '\0']) assert.throws(() => shimCommand(`C:/a${c}b/x.cmd`, [], env), /--bash/, JSON.stringify(c));
    assert.doesNotThrow(() => shimCommand(shim, ['a\\b'], env));
    if (WIN) {
      withRepo((repo) => {
        for (const arg of bad) {
          const r = runWin(repo, env, 'e71rec', arg);
          assert.equal(r.code, 2, r.line);
          assert.match(JSON.parse(r.line).error, /--bash/);
        }
        assert.ok(!fs.existsSync(path.join(dir, 'marcador.txt')));
        assert.ok(!fs.existsSync(path.join(repo, '.git', 'pt-evidence')));
      });
    }
  });
});

// Sem call, o cmd /c perde a saida de um shim que termina em "|| exit /b" ou "|| goto :eof".
test('E71 AC1: a saida diferente de zero do shim chega a captura', { skip: !WIN && 'cmd.exe so no Windows' }, () => {
  const fail = (code, tail) => bat(`"${process.execPath}" -e "process.exit(${code})" ${tail}`);
  withShims({ 'e71exit.cmd': fail(4, '|| exit /b'), 'e71eof.cmd': fail(7, '|| goto :eof'), 'e71plain.cmd': fail(3, '') }, (dir, env) => {
    for (const [name, code] of [['e71exit', 4], ['e71eof', 7], ['e71plain', 3]]) {
      withRepo((repo) => {
        const r = runWin(repo, env, name);
        assert.equal(r.code, code, r.line);
        assert.equal(JSON.parse(r.line).exit, code);
      });
    }
  });
});

test('E71 C1: pasta do shim com espaco, & e parenteses roda com argumentos literais', { skip: !WIN && 'cmd.exe so no Windows' }, () => {
  withShims({}, (dir, env) => {
    const sub = path.join(dir, 'pasta a&b (x)');
    fs.mkdirSync(sub);
    fs.writeFileSync(path.join(sub, 'argv.js'), 'console.log(JSON.stringify(process.argv.slice(2)));\n');
    fs.writeFileSync(path.join(sub, 'e71dir.cmd'), bat(`"${process.execPath}" "%~dp0argv.js" %*`));
    env.Path = `${sub};${env.Path}`;
    const args = ['um dois', 'c&d', '(y)'];
    withRepo((repo) => {
      const r = runWin(repo, env, 'e71dir', ...args);
      assert.equal(r.code, 0, r.line);
      assert.equal(fs.readFileSync(JSON.parse(r.line).path, 'utf8'), `${JSON.stringify(args)}\n`);
    });
  });
});

test('E71 C3: arquivo sem extensao ao lado do .bat e ignorado', () => {
  withShims({ e71py: '#!/bin/sh\n', 'e71py.bat': bat('echo do-bat') }, (dir, env) => {
    assert.equal(resolveWin32('e71py', env), path.join(dir, 'e71py.bat'));
    if (WIN) {
      withRepo((repo) => {
        const r = runWin(repo, env, 'e71py');
        assert.equal(r.code, 0, r.line);
        assert.equal(fs.readFileSync(JSON.parse(r.line).path, 'utf8'), 'do-bat\r\n');
      });
    }
  });
});

test('E71 AC2: saida 9009 no win32 vira programa nao encontrado, sem evidencia', () => {
  const msg = notFoundError('e71falta', { platform: 'win32', bash: false, status: 9009 });
  assert.match(msg, /programa não encontrado: e71falta .*9009.*--bash/);
  assert.equal(notFoundError('e71falta', { platform: 'linux', bash: false, status: 9009 }), null);
  assert.equal(notFoundError('e71falta', { platform: 'win32', bash: true, status: 9009 }), null);
  assert.equal(notFoundError('e71falta', { platform: 'win32', bash: false, status: 1 }), null);
  withShims({ 'e71falta.cmd': bat('exit /b 9009') }, (dir, env) => {
    if (WIN) {
      withRepo((repo) => {
        const r = runWin(repo, env, 'e71falta');
        assert.equal(r.code, 2, r.line);
        assert.deepEqual(JSON.parse(r.line), { tool: 'capture', error: msg });
        assert.ok(!fs.existsSync(path.join(repo, '.git', 'pt-evidence', 'E71-T1')));
      });
    }
  });
});

test('E71 AC3: fora do win32 e com separador no nome o programa segue cru', () => {
  withShims({ 'e71cru.cmd': bat('echo nao') }, (dir, env) => {
    const raw = (file) => ({ file, args: ['%x%'], windowsVerbatimArguments: false });
    assert.deepEqual(spawnPlan(['e71cru', '%x%'], { platform: 'linux', env }), raw('e71cru'));
    for (const name of ['./e71cru', 'sub\\e71cru']) assert.deepEqual(spawnPlan([name, '%x%'], { platform: 'win32', env }), raw(name));
    withRepo((repo) => {
      const r = runCapture(runArgs(repo, 'e71cru'), { platform: 'linux', env });
      assert.equal(r.code, 2, r.line);
      assert.equal(JSON.parse(r.line).error, 'programa não encontrado: e71cru');
    });
  });
});

// ---- E83: prune limpa tambem <raiz>/.pt-review/
test('E83: prune --task-prefix also removes <root>/.pt-review/<prefix>* and lists them with the old review files', () => {
  withRepo((repo) => {
    const tree = path.join(repo, '.pt-review');
    for (const f of ['.gitignore', 'E41-final.txt', 'E41-T1.txt', 'E41-T1.txt.diff', 'E41-v2-final.txt', 'outro-T1.txt']) put(tree, f);
    put(tree, 'E41-sub/a.txt');
    put(path.join(repo, '.git', 'pt-evidence'), 'review/E41-old.txt');
    fs.mkdirSync(path.join(repo, 'sub'));
    const r = runCli(['prune', '--task-prefix', 'E41-', '--cwd', fwd(path.join(repo, 'sub'))]);
    assert.equal(r.code, 0, r.stderr + r.stdout);
    assert.deepEqual(JSON.parse(r.stdout).removedReview, ['E41-T1.txt', 'E41-T1.txt.diff', 'E41-final.txt', 'E41-old.txt']);
    assert.deepEqual(fs.readdirSync(tree).sort(), ['.gitignore', 'E41-sub', 'E41-v2-final.txt', 'outro-T1.txt']);
  });
});

test('E83: prune never removes the .gitignore of .pt-review, even with a prefix that matches it', () => {
  withRepo((repo) => {
    const tree = path.join(repo, '.pt-review');
    put(tree, '.gitignore', '*');
    const r = runCli(['prune', '--task-prefix', '.git', '--cwd', fwd(repo)]);
    assert.equal(r.code, 0, r.stderr + r.stdout);
    assert.deepEqual(JSON.parse(r.stdout).removedReview, []);
    assert.equal(fs.existsSync(path.join(tree, '.gitignore')), true);
  });
});

test('E83: prune without a work tree (cwd inside .git) changes nothing in .pt-review', () => {
  withRepo((repo) => {
    put(path.join(repo, '.pt-review'), 'E41-final.txt');
    const r = runCli(['prune', '--task-prefix', 'E41-', '--cwd', fwd(path.join(repo, '.git'))]);
    assert.equal(r.code, 0, r.stderr + r.stdout);
    assert.deepEqual(JSON.parse(r.stdout).removedReview, []);
    assert.equal(fs.existsSync(path.join(repo, '.pt-review', 'E41-final.txt')), true);
  });
});

// ---- E96: prune --older-than also sweeps <root>/.pt-review/ by age, behind a guard
const putOld = (root, rel, text = 'x', days = 3) => { const p = put(root, rel, text); ago(p, days); return p; };
function olderThanOne(cwd) {
  const r = runCli(['prune', '--older-than', '1', '--cwd', fwd(cwd)]);
  assert.equal(r.code, 0, r.stderr + r.stdout);
  return { line: r.stdout.trim(), o: JSON.parse(r.stdout) };
}
// A link, or false when the system refuses to create one (win32 without the privilege).
function tryLink(target, at, type) {
  try { fs.symlinkSync(target, at, type); return true; } catch (e) { if (e.code === 'EPERM') return false; throw e; }
}

for (const from of ['', 'sub']) {
  test(`E96: prune --older-than removes only the old direct files of .pt-review (cwd ${from || 'at the root'})`, () => {
    withRepo((repo) => {
      const tree = path.join(repo, '.pt-review');
      putOld(tree, '.gitignore', '*\n');
      putOld(tree, 'E41-final.txt');
      putOld(tree, 'another.diff');
      put(tree, 'fresh.txt');
      putOld(tree, 'folder/old.txt');
      ago(path.join(tree, 'folder'), 3);
      fs.mkdirSync(path.join(repo, 'sub'));
      const { o } = olderThanOne(path.join(repo, from));
      assert.deepEqual(o.removedReview, ['E41-final.txt', 'another.diff']);
      assert.deepEqual(o.removed, []);
      assert.equal('removedReviewCut' in o, false);
      assert.ok(digestOk(o));
      assert.deepEqual(fs.readdirSync(tree).sort(), ['.gitignore', 'folder', 'fresh.txt']);
      assert.deepEqual(fs.readdirSync(path.join(tree, 'folder')), ['old.txt']);
    });
  });
}

test('E96 C6: without the mark of the plugin .pt-review loses nothing, and the line is the one of before', () => {
  for (const mark of [null, '', '*\n!keep\n', '*.txt\n', 'node_modules\n']) {
    withRepo((repo) => {
      const tree = path.join(repo, '.pt-review');
      const old = putOld(tree, 'E41-final.txt');
      if (mark !== null) putOld(tree, '.gitignore', mark);
      const { o } = olderThanOne(repo);
      assert.equal(fs.existsSync(old), true, JSON.stringify(mark));
      assert.deepEqual(Object.keys(o).sort(), ['command', 'digest', 'olderThan', 'removed', 'tool'], JSON.stringify(mark));
    });
  }
  withRepo((repo) => {
    const tree = path.join(repo, '.pt-review');
    const old = putOld(tree, 'E41-final.txt');
    fs.mkdirSync(path.join(tree, '.gitignore'));
    assert.equal('removedReview' in olderThanOne(repo).o, false);
    assert.equal(fs.existsSync(old), true);
  });
});

test('E96 C6: .pt-review that is a link loses nothing', () => {
  withRepo((repo) => {
    const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'capture-outside-'));
    try {
      putOld(outside, '.gitignore', '*\n');
      const old = putOld(outside, 'E41-final.txt');
      fs.symlinkSync(outside, path.join(repo, '.pt-review'), 'junction');
      assert.equal('removedReview' in olderThanOne(repo).o, false);
      assert.equal(fs.existsSync(old), true);
    } finally {
      fs.rmSync(outside, { recursive: true, force: true });
    }
  });
});

test('E96 C6: links inside .pt-review, or as its .gitignore, are never followed nor removed', (t) => {
  withRepo((repo) => {
    const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'capture-outside-'));
    try {
      const target = putOld(outside, 'keep.txt');
      const mark = putOld(outside, 'mark', '*\n');
      const tree = path.join(repo, '.pt-review');
      const old = putOld(tree, 'E41-final.txt');
      fs.symlinkSync(outside, path.join(tree, 'dirlink'), 'junction');
      if (!tryLink(mark, path.join(tree, '.gitignore'), 'file')) return t.skip('the system refuses to create a file link');
      assert.equal('removedReview' in olderThanOne(repo).o, false, 'a linked .gitignore is not the mark');
      assert.equal(fs.existsSync(old), true);
      fs.rmSync(path.join(tree, '.gitignore'));
      putOld(tree, '.gitignore', '*\n');
      const link = path.join(tree, 'filelink');
      assert.equal(tryLink(target, link, 'file'), true);
      const past = new Date(Date.now() - 3 * DAY);
      for (const p of [link, path.join(tree, 'dirlink')]) fs.lutimesSync(p, past, past);
      assert.deepEqual(olderThanOne(repo).o.removedReview, ['E41-final.txt']);
      assert.deepEqual(fs.readdirSync(tree).sort(), ['.gitignore', 'dirlink', 'filelink']);
      assert.deepEqual(fs.readdirSync(outside).sort(), ['keep.txt', 'mark']);
    } finally {
      fs.rmSync(outside, { recursive: true, force: true });
    }
  });
});

test('E101: sweep não segue nem apaga link de pasta dentro de pt-evidence (--older-than e --task-prefix)', () => {
  for (const mode of [['--older-than', '1'], ['--task-prefix', 'E41-']]) {
    withRepo((repo) => {
      const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'capture-outside-'));
      try {
        const old = putOld(outside, 'keep.txt', 'x', 20);
        const root = path.join(repo, '.git', 'pt-evidence');
        fs.mkdirSync(root, { recursive: true });
        const link = path.join(root, 'E41-T1');
        fs.symlinkSync(outside, link, 'junction');
        const r = runCli(['prune', ...mode, '--cwd', fwd(repo)]);
        assert.equal(r.code, 0, r.stderr + r.stdout);
        const o = JSON.parse(r.stdout);
        assert.equal(fs.existsSync(old), true, mode[0]);
        assert.equal(fs.lstatSync(link).isSymbolicLink(), true, mode[0]);
        assert.deepEqual(o.removed, [], mode[0]);
        assert.deepEqual(o.swept ?? [], [], mode[0]);
      } finally {
        fs.rmSync(outside, { recursive: true, force: true });
      }
    });
  }
});

for (const at of [['.git', 'pt-evidence', 'review'], ['.pt-review']]) {
  test(`E101: prune --task-prefix não segue ${at.join('/')} quando é um link de pasta`, () => {
    withRepo((repo) => {
      const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'capture-outside-'));
      try {
        const file = put(outside, 'E41-T1.diff');
        const link = path.join(repo, ...at);
        fs.mkdirSync(path.dirname(link), { recursive: true });
        fs.symlinkSync(outside, link, 'junction');
        const r = runCli(['prune', '--task-prefix', 'E41-', '--cwd', fwd(repo)]);
        assert.equal(r.code, 0, r.stderr + r.stdout);
        const o = JSON.parse(r.stdout);
        assert.equal(fs.existsSync(file), true);
        assert.equal(fs.lstatSync(link).isSymbolicLink(), true);
        assert.deepEqual(o.removedReview, []);
        assert.deepEqual(o.removed, []);
        assert.deepEqual(o.swept, []);
      } finally {
        fs.rmSync(outside, { recursive: true, force: true });
      }
    });
  });
}

test('E101: pt-evidence que é um link continua varrido pela raiz', () => {
  withRepo((repo) => {
    const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'capture-outside-'));
    try {
      const old = putOld(outside, 'E41-T1/old.txt', 'x', 20);
      fs.symlinkSync(outside, path.join(repo, '.git', 'pt-evidence'), 'junction');
      assert.deepEqual(olderThanOne(repo).o.removed, ['E41-T1/old.txt']);
      assert.equal(fs.existsSync(old), false);
    } finally {
      fs.rmSync(outside, { recursive: true, force: true });
    }
  });
});

test('E96: prune --older-than without a work tree (cwd inside .git) changes nothing in .pt-review', () => {
  withRepo((repo) => {
    const tree = path.join(repo, '.pt-review');
    putOld(tree, '.gitignore', '*\n');
    const old = putOld(tree, 'E41-final.txt');
    assert.equal('removedReview' in olderThanOne(path.join(repo, '.git')).o, false);
    assert.equal(fs.existsSync(old), true);
  });
});

test('E96: too many names are cut to fit the copy limit, removed first and removedReview only when still over', () => {
  const reviewMany = (repo, n) => {
    const tree = path.join(repo, '.pt-review');
    putOld(tree, '.gitignore', '*\n');
    for (let i = 0; i < n; i++) putOld(tree, `revisao-com-nome-bem-comprido-${String(i).padStart(4, '0')}-final.txt`);
  };
  withRepo((repo) => {
    reviewMany(repo, 3);
    manyOld(path.join(repo, '.git', 'pt-evidence'), 400, 20);
    const { line, o } = olderThanOne(repo);
    assert.ok(utf8Length(line) <= MAX_COPY_BYTES);
    assert.ok(o.removedCut > 0);
    assert.equal(o.removed.length + o.removedCut, 400);
    assert.equal(o.removedReview.length, 3);
    assert.equal('removedReviewCut' in o, false);
    assert.ok(digestOk(o));
  });
  withRepo((repo) => {
    reviewMany(repo, 400);
    manyOld(path.join(repo, '.git', 'pt-evidence'), 5, 20);
    const { line, o } = olderThanOne(repo);
    assert.ok(utf8Length(line) <= MAX_COPY_BYTES);
    assert.deepEqual([o.removed, o.removedCut], [[], 5]);
    assert.ok(o.removedReviewCut > 0);
    assert.equal(o.removedReview.length + o.removedReviewCut, 400);
    assert.equal(o.removedReview[0], 'revisao-com-nome-bem-comprido-0000-final.txt');
    assert.ok(digestOk(o));
    assert.deepEqual(fs.readdirSync(path.join(repo, '.pt-review')), ['.gitignore']);
  });
});

// Arvore de trabalho calculada pelo proprio teste: indice temporario vazio, add -A e write-tree.
function expectedTree(repo) {
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'capture-tree-'));
  try {
    const env = { ...cleanEnv(), GIT_INDEX_FILE: path.join(scratch, 'index') };
    const git = (...args) => {
      const r = spawnSync('git', ['-C', repo, ...args], { encoding: 'utf8', env });
      assert.equal(r.status, 0, r.stderr);
      return r.stdout.trim();
    };
    git('add', '-A');
    return git('write-tree');
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true });
  }
}

function treeRun(repo, nonce, script, ...args) {
  const r = runCli(['run', '--nonce', nonce, '--task', 'E110-T1', '--cwd', fwd(repo), '--', 'node', '-e', script, ...args]);
  const o = JSON.parse(r.stdout);
  assert.ok(digestOk(o), r.stdout);
  return { r, o };
}

const savedLine = (o) => JSON.parse(fs.readFileSync(o.path.replace(/-stdout\.txt$/, '-line.json'), 'utf8'));

test('E110 AC1: treeHash e o da arvore intocada, na linha impressa, na gravada e na de line', () => {
  withRepo((repo) => {
    fs.writeFileSync(path.join(repo, 'no-indice.txt'), 'a\n');
    const added = spawnSync('git', ['-C', repo, 'add', 'no-indice.txt'], { encoding: 'utf8' });
    assert.equal(added.status, 0, added.stderr);
    fs.writeFileSync(path.join(repo, 'solto.txt'), 'b\n');
    fs.mkdirSync(path.join(repo, '.pt-review'));
    fs.writeFileSync(path.join(repo, '.pt-review', '.gitignore'), '*\n');
    const tree = expectedTree(repo);
    const indexBefore = fs.readFileSync(path.join(repo, '.git', 'index'));
    const scripts = [
      'process.exit(Number(process.argv[1]))',
      "require('fs').writeFileSync('.pt-review/rascunho-' + process.argv[1] + '.txt', 'x'); process.exit(Number(process.argv[1]))",
    ];
    let k = 0;
    for (const script of scripts) {
      for (const exit of [0, 3]) {
        const nonce = `TH${k++}`;
        const { r, o } = treeRun(repo, nonce, script, String(exit));
        assert.deepEqual([r.code, o.exit], [exit, exit]);
        assert.equal(o.treeHash, tree);
        assert.equal(savedLine(o).treeHash, tree);
        const again = JSON.parse(runCli(['line', '--nonce', nonce, '--task', 'E110-T1', '--cwd', fwd(repo)]).stdout);
        assert.equal(again.treeHash, tree);
        assert.equal(again.durationMs, o.durationMs);
        assert.ok(digestOk(again));
      }
    }
    assert.deepEqual(fs.readFileSync(path.join(repo, '.git', 'index')), indexBefore);
  });
});

test('E110 AC1: treeHash nulo quando o comando grava arquivo nao ignorado', () => {
  withRepo((repo) => {
    for (const exit of [0, 3]) {
      const { r, o } = treeRun(repo, `TD${exit}`, "require('fs').writeFileSync(process.argv[1], 'x'); process.exit(Number(process.argv[2]))", `novo-${exit}.txt`, String(exit));
      assert.deepEqual([r.code, o.exit], [exit, exit]);
      assert.equal(o.treeHash, null);
      assert.equal(savedLine(o).treeHash, null);
    }
  });
});

test('E110 AC1: treeHash nulo com o indice real corrompido', () => {
  withRepo((repo) => {
    fs.writeFileSync(path.join(repo, '.git', 'index'), 'isto nao e um indice do git');
    for (const exit of [0, 3]) {
      const { r, o } = treeRun(repo, `TC${exit}`, 'process.exit(Number(process.argv[1]))', String(exit));
      assert.deepEqual([r.code, o.exit], [exit, exit]);
      assert.equal(o.treeHash, null);
      assert.equal(savedLine(o).treeHash, null);
    }
  });
});

test('E110 AC1: durationMs mede so o comando com o now injetado', () => {
  withRepo((repo) => {
    const times = [1000, 5000, 5750];
    let calls = 0;
    const res = runCapture(['run', '--nonce', 'DU', '--task', 'E110-T1', '--cwd', fwd(repo), '--', 'node', '-e', '1'], { env: cleanEnv(), now: () => times[calls++] });
    const o = JSON.parse(res.line);
    assert.equal(res.code, 0, res.line);
    assert.equal(o.durationMs, 750);
    assert.equal(calls, 3);
    assert.ok(digestOk(o));
    assert.equal(savedLine(o).durationMs, 750);
  });
});

// ---- E111: espera em fatias (run --wait-max e wait)
const NO_DETACH = (WIN || !fs.existsSync('/proc/self/stat')) && 'detaching needs a POSIX system with /proc';
const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
const readJson = (file) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; } };
const readPid = (file) => { try { const t = fs.readFileSync(file, 'utf8'); return /^\d+$/.test(t) ? Number(t) : null; } catch { return null; } };

function detachEnv() {
  const env = cleanEnv();
  delete env.PT_CAPTURE_DETACH;
  return env;
}

// Fields 3 (state), 5 (pgrp) and 22 (start time) of /proc/<pid>/stat, or null.
function statOf(pid) {
  try {
    const text = fs.readFileSync(`/proc/${pid}/stat`, 'utf8');
    const fields = text.slice(text.lastIndexOf(')') + 2).split(' ');
    return { state: fields[0], pgrp: Number(fields[2]), start: fields[19] };
  } catch {
    return null;
  }
}

function cmdlineOf(pid) {
  try { return fs.readFileSync(`/proc/${pid}/cmdline`, 'utf8'); } catch { return ''; }
}

function signalIfThere(target) {
  try { process.kill(target, 'SIGKILL'); } catch (e) { if (e.code !== 'ESRCH') throw e; }
}

// Signals only what is provably a leftover of this test: pid above 1, not the runner, outside the group of the runner and with
// the temporary repository in its command line (a reused pid fails that last check).
function killOwned(pid, repo) {
  if (!Number.isInteger(pid) || pid <= 1 || pid === process.pid) return;
  const st = statOf(pid);
  if (!st || st.pgrp === statOf(process.pid)?.pgrp || !cmdlineOf(pid).includes(repo)) return;
  signalIfThere(-pid);
  signalIfThere(pid);
}

const ownedPids = (repo) => fs.readdirSync('/proc').filter((n) => /^\d+$/.test(n)).map(Number)
  .filter((pid) => pid !== process.pid && cmdlineOf(pid).includes(repo));

function jobDirs(repo) {
  const root = path.join(repo, '.git', 'pt-evidence');
  const list = (dir) => { try { return fs.readdirSync(dir); } catch { return []; } };
  return list(root).flatMap((task) => list(path.join(root, task)).filter((n) => n.startsWith('job-')).map((n) => path.join(root, task, n)));
}

// Ends the workers and commands of the jobs, the commands that wrote a pid file, the decoys and, as a fallback, whatever has
// the repository in its command line. The pids of a hand-made job.json are never signalled from here.
async function cleanupJobs({ repo, decoys, handMade }) {
  try {
    const proc = fs.existsSync('/proc/self/stat');
    if (proc) {
      for (const dir of jobDirs(repo)) {
        if (handMade.has(dir)) continue;
        const job = readJson(path.join(dir, 'job.json'));
        for (const p of [job?.worker, job?.command]) if (p) killOwned(p.pid, repo);
      }
      const gitDir = path.join(repo, '.git');
      for (const name of fs.readdirSync(gitDir).filter((n) => n.endsWith('.pid'))) killOwned(readPid(path.join(gitDir, name)), repo);
    }
    for (const child of decoys) {
      // While node has not reaped its child the pid, and so the group it leads, cannot have been reused.
      if (child.exitCode === null && child.signalCode === null) signalIfThere(-child.pid);
    }
    if (proc) {
      const end = Date.now() + 5000;
      while (ownedPids(repo).length && Date.now() < end) {
        for (const pid of ownedPids(repo)) killOwned(pid, repo);
        await sleep(100);
      }
    }
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
}

// A temporary repository whose processes are ended even when the test fails. The real path, so that it shows in command lines.
async function withJobs(fn) {
  const ctx = { repo: fs.realpathSync(makeRepo()), decoys: [], handMade: new Set() };
  try {
    return await fn(ctx);
  } finally {
    await cleanupJobs(ctx);
  }
}

// A slow command: writes its pid to <repo>/.git/<name>.pid and ends by itself after ms.
const pidFileOf = (repo, name) => path.join(repo, '.git', `${name}.pid`);
const slowCommand = (repo, name, ms) => ['node', '-e', `require('fs').writeFileSync(process.argv[1], String(process.pid)); setTimeout(() => {}, ${ms})`, pidFileOf(repo, name)];

const jobCli = (args, env = detachEnv()) => runCli(args, { env, timeout: 20000 });
const runJob = (repo, task, flags, argv, env) => jobCli(['run', '--nonce', 'E111', '--task', task, '--cwd', fwd(repo), ...flags, '--', ...argv], env);
const waitJob = (repo, task, id, ...flags) => jobCli(['wait', '--nonce', 'E111', '--task', task, '--id', id, '--cwd', fwd(repo), ...flags]);
const lineFiles = (repo, task) => fs.readdirSync(taskDirOf(repo, task)).filter((n) => n.endsWith('-line.json'));

// An envelope that is not a result: exit code as given, an error, no digest, refused by checkCapture.
function refusedEnvelope(r, code) {
  assert.equal(r.code, code, r.stdout + r.stderr);
  const o = JSON.parse(r.stdout);
  assert.equal(o.tool, 'capture');
  assert.equal(typeof o.error, 'string', r.stdout);
  assert.ok(!('digest' in o), r.stdout);
  assert.equal(checkCapture(r.stdout, { nonce: o.nonce }).ok, false);
  return o;
}

test('E111 AC1: a command slower than --wait-max gives an unsigned envelope and wait ends with the same signed line', { skip: NO_DETACH }, async () => {
  await withJobs(({ repo }) => {
    const argv = slowCommand(repo, 'ac1', 4000);
    const r = runJob(repo, 'E111-T1', ['--wait-max', '1', '--total-max', '30'], argv);
    const env = refusedEnvelope(r, 3);
    assert.deepEqual(Object.keys(env).sort(), ['command', 'error', 'id', 'nonce', 'running', 'task', 'tool', 'waitedMs']);
    assert.deepEqual([env.command, env.nonce, env.task, env.running], ['run', 'E111', 'E111-T1', true]);
    assert.match(env.id, /^[0-9a-f]{12}$/);
    assert.ok(env.waitedMs >= 1000, r.stdout);
    assert.ok(env.error.startsWith(`still running: node capture.mjs wait --id ${env.id} --nonce E111 --task E111-T1`), env.error);
    assert.deepEqual(lineFiles(repo, 'E111-T1'), []);
    let w;
    for (let i = 0; i < 15; i++) {
      w = waitJob(repo, 'E111-T1', env.id, '--wait-max', '1');
      if (w.code !== 3) break;
      assert.equal(refusedEnvelope(w, 3).command, 'wait');
    }
    assert.equal(w.code, 0, w.stdout + w.stderr);
    const chk = checkCapture(w.stdout, { nonce: 'E111', cmdDigest: commandDigest({ argv }) });
    assert.equal(chk.ok, true, chk.why);
    assert.deepEqual(lineFiles(repo, 'E111-T1'), ['0001-line.json']);
    assert.equal(w.stdout, `${fs.readFileSync(path.join(taskDirOf(repo, 'E111-T1'), '0001-line.json'), 'utf8')}\n`);
    assert.equal(waitJob(repo, 'E111-T1', env.id).stdout, w.stdout);
  });
});

test('E111 AC1: a quick command under --wait-max returns the signed line at once, and a missing program stays a usage error', { skip: NO_DETACH }, async () => {
  await withJobs(({ repo }) => {
    const argv = ['node', '-e', 'console.log("quick"); process.exitCode = 5'];
    const r = runJob(repo, 'E111-T1', ['--wait-max', '60', '--total-max', '30', '--tests', '--brief'], argv);
    assert.equal(r.code, 5, r.stdout + r.stderr);
    const chk = checkCapture(r.stdout, { nonce: 'E111', cmdDigest: commandDigest({ argv }) });
    assert.equal(chk.ok, true, chk.why);
    const o = JSON.parse(r.stdout);
    assert.deepEqual([o.exit, o.lines, 'tail' in o, o.extract.format], [5, 1, false, 'unknown']);
    assert.equal(r.stdout, `${fs.readFileSync(path.join(taskDirOf(repo, 'E111-T1'), '0001-line.json'), 'utf8')}\n`);
    assert.equal(jobDirs(repo).length, 1);

    const missing = runJob(repo, 'E111-T2', ['--wait-max', '60', '--total-max', '30'], ['e111-no-such-program']);
    assert.equal(missing.code, 2, missing.stdout + missing.stderr);
    assert.deepEqual(JSON.parse(missing.stdout), { tool: 'capture', error: 'programa não encontrado: e111-no-such-program' });
    const [dir] = jobDirs(repo).filter((d) => d.includes('E111-T2'));
    const again = waitJob(repo, 'E111-T2', path.basename(dir).slice(4));
    assert.deepEqual([again.code, again.stdout], [2, missing.stdout]);
  });
});

test('E111 C1 C2: wait refuses an unknown id, another nonce or task, and a result that is not the signed line of the job', { skip: NO_DETACH }, async () => {
  await withJobs(({ repo }) => {
    const r = runJob(repo, 'E111-T1', ['--wait-max', '60', '--total-max', '30'], ['node', '-e', '1']);
    assert.equal(r.code, 0, r.stdout + r.stderr);
    const [dir] = jobDirs(repo);
    const id = path.basename(dir).slice(4);
    const wait = (nonce, task, jobId) => jobCli(['wait', '--nonce', nonce, '--task', task, '--id', jobId, '--cwd', fwd(repo), '--wait-max', '1']);
    const refused = (nonce, task, jobId) => {
      const o = refusedEnvelope(wait(nonce, task, jobId), 1);
      assert.deepEqual(Object.keys(o).sort(), ['command', 'error', 'id', 'nonce', 'task', 'tool']);
      assert.deepEqual([o.command, o.nonce, o.task, o.id], ['wait', nonce, task, jobId]);
    };
    refused('E111', 'E111-T1', id === '0123456789ab' ? 'ba9876543210' : '0123456789ab');
    refused('OTHER', 'E111-T1', id);
    refused('E111', 'E111-T2', id);
    for (const bad of ['XYZ', `${id}0`, '../../config']) assert.equal(wait('E111', 'E111-T1', bad).code, 2, bad);

    const file = path.join(dir, 'result.json');
    const original = fs.readFileSync(file, 'utf8');
    const result = JSON.parse(original);
    const signedAgain = (changes) => {
      const { digest, ...rest } = { ...JSON.parse(result.line), ...changes };
      return JSON.stringify({ ...rest, digest: fnv1a(JSON.stringify(canon(rest))) });
    };
    for (const forged of [
      JSON.stringify({ ...result, line: JSON.stringify({ ...JSON.parse(result.line), exit: 1 }) }),
      JSON.stringify({ code: 0, line: signedAgain({ cmdDigest: commandDigest({ argv: ['other'] }) }) }),
      JSON.stringify({ code: 0, line: signedAgain({ nonce: 'OTHER' }) }),
      JSON.stringify({ code: 0, line: signedAgain({ task: 'E111-T2' }) }),
      JSON.stringify({ ...result, code: 1 }),
      JSON.stringify({ code: 2, line: result.line }),
      'not json',
    ]) {
      fs.writeFileSync(file, forged);
      refused('E111', 'E111-T1', id);
    }
    fs.writeFileSync(file, original);
    assert.equal(wait('E111', 'E111-T1', id).stdout, r.stdout);
  });
});

test('E111 C3: --wait-max and --total-max out of range exit 2 and write nothing; the limits are accepted', () => {
  withRepo((repo) => {
    const env = { ...cleanEnv(), PT_CAPTURE_DETACH: '0' };
    const cli = (args) => runCli(args, { env, timeout: 20000 });
    const run = (...flags) => cli(['run', '--nonce', 'E111', '--task', 'E111-T1', '--cwd', fwd(repo), ...flags, '--', 'node', '-e', '1']);
    const cases = [
      ['--wait-max', '0', '1 a 280', ['--total-max', '30']],
      ['--wait-max', '281', '1 a 280', ['--total-max', '30']],
      ['--wait-max', '1.5', '1 a 280', ['--total-max', '30']],
      ['--total-max', '0', '1 a 86400', ['--wait-max', '1']],
      ['--total-max', '86401', '1 a 86400', ['--wait-max', '1']],
    ];
    const outOfRange = (r, flag, range) => {
      assert.equal(r.code, 2, r.stdout);
      const o = refusedEnvelope(r, 2);
      assert.ok(o.error.startsWith(`${flag} `) && o.error.includes(range), o.error);
      assert.equal(fs.existsSync(taskDirOf(repo, 'E111-T1')), false);
    };
    for (const [flag, value, range, other] of cases) outOfRange(run(flag, value, ...other), flag, range);
    outOfRange(cli(['wait', '--nonce', 'E111', '--task', 'E111-T1', '--id', '0123456789ab', '--cwd', fwd(repo), '--wait-max', '281']), '--wait-max', '1 a 280');
    const ok = run('--wait-max', '280', '--total-max', '86400');
    assert.equal(ok.code, 0, ok.stdout + ok.stderr);
    assert.equal(checkCapture(ok.stdout, { nonce: 'E111' }).ok, true);
  });
});

test('E111 C4: PT_CAPTURE_DETACH=0 and win32 ignore --wait-max: the run blocks and creates no job', () => {
  withRepo((repo) => {
    // Simulating win32 on a POSIX host: an absolute path there looks msys and is refused, so pass it relative.
    const relative = fwd(WIN ? repo : path.relative(process.cwd(), repo));
    for (const [task, cwd, options] of [
      ['E111-T1', fwd(repo), { env: { ...cleanEnv(), PT_CAPTURE_DETACH: '0' } }],
      ['E111-T2', relative, { platform: 'win32', env: detachEnv() }],
    ]) {
      const res = runCapture(['run', '--nonce', 'E111', '--task', task, '--cwd', cwd, '--wait-max', '1', '--total-max', '30', '--', 'node', '-e', '1'], options);
      assert.equal(res.code, 0, res.line);
      const chk = checkCapture(res.line, { nonce: 'E111' });
      assert.equal(chk.ok, true, chk.why);
    }
    assert.deepEqual(jobDirs(repo), []);
  });
});

test('E111 AC1: without a readable /proc the run does not detach', { skip: WIN }, async () => {
  await withJobs(({ repo }) => {
    const empty = path.join(repo, '.git', 'no-proc');
    fs.mkdirSync(empty);
    const res = runCapture(['run', '--nonce', 'E111', '--task', 'E111-T1', '--cwd', fwd(repo), '--wait-max', '5', '--total-max', '30', '--', 'node', '-e', '1'],
      { env: detachEnv(), procRoot: empty });
    assert.equal(res.code, 0, res.line);
    assert.equal(checkCapture(res.line, { nonce: 'E111' }).ok, true);
    assert.deepEqual(jobDirs(repo), []);
  });
});

const DEADLINE = 'total deadline expired: process killed';
const GONE = 'worker gone: process killed; run again without --wait-max';
const LOST = 'process identity not confirmed: nothing signalled to it; run again without --wait-max';
const jobDirOf = (repo, task, id) => path.join(taskDirOf(repo, task), `job-${id}`);
const jobOf = (dir) => readJson(path.join(dir, 'job.json'));

// Gone: no such process, or a zombie that its init never collects.
function isGone(pid) {
  try { process.kill(pid, 0); } catch (e) { if (e.code === 'ESRCH') return true; throw e; }
  return statOf(pid)?.state === 'Z';
}

async function until(check, deadline, what) {
  for (;;) {
    const found = check();
    if (found) return found;
    assert.ok(Date.now() <= deadline, `timed out: ${what}`);
    await sleep(50);
  }
}

const soon = () => Date.now() + 10000;

// Starts a job with --wait-max 1 and waits until the worker recorded the command and the command wrote its pid.
async function startSlow(repo, name, totalMax, argv = slowCommand(repo, name, 60000), env = undefined) {
  const { id } = refusedEnvelope(runJob(repo, 'E111-T1', ['--wait-max', '1', '--total-max', String(totalMax)], argv, env), 3);
  const dir = jobDirOf(repo, 'E111-T1', id);
  const job = await until(() => (jobOf(dir)?.command ? jobOf(dir) : null), soon(), 'command recorded');
  const pid = await until(() => readPid(pidFileOf(repo, name)), soon(), 'pid file');
  assert.equal(pid, job.command.pid);
  return { id, dir, job, pid };
}

// The envelope of a job that was ended: exit 4, the given error, no digest.
function endedBy(r, error) {
  const o = refusedEnvelope(r, 4);
  assert.deepEqual(Object.keys(o).sort(), ['command', 'error', 'id', 'nonce', 'task', 'tool']);
  assert.equal(o.error, error);
}

// A pid that this test spawned and node already collected.
function reapedPid() {
  const r = spawnSync(process.execPath, ['-e', ''], { timeout: 20000 });
  assert.equal(r.status, 0);
  return r.pid;
}

// A decoy that leads a group of its own.
function decoyLeader(ctx, name) {
  const [, ...args] = slowCommand(ctx.repo, name, 30000);
  const child = spawn(process.execPath, args, { detached: true, stdio: 'ignore' });
  ctx.decoys.push(child);
  return child.pid;
}

// A decoy that is not the leader: a child of a detached bash, so that its group is disposable and never the one of the runner.
async function decoyMember(ctx, name) {
  const [, , script, file] = slowCommand(ctx.repo, name, 30000);
  ctx.decoys.push(spawn('bash', ['-c', '"$0" -e "$1" "$2" & wait', process.execPath, script, file], { detached: true, stdio: 'ignore' }));
  return until(() => readPid(file), soon(), 'decoy pid');
}

const identityOf = (pid) => ({ pid, start: statOf(pid).start });

// A job.json written by the test, by default past its deadline.
function handJob(ctx, id, fields, task = 'E111-T1') {
  const dir = jobDirOf(ctx.repo, task, id);
  fs.mkdirSync(dir, { recursive: true });
  const now = Date.now();
  const job = { id, nonce: 'E111', task, flags: { tests: false, brief: false }, cmd: { argv: ['node', '-e', '1'] }, cwd: ctx.repo, startedAt: now - 60000, deadlineAt: now - 30000, ...fields };
  ctx.handMade.add(dir);
  fs.writeFileSync(path.join(dir, 'job.json'), JSON.stringify(job));
  return dir;
}

test('E111 AC2: with nobody waiting, the worker ends the command at the total deadline', { skip: NO_DETACH }, async () => {
  await withJobs(async ({ repo }) => {
    // The command also leaves a descendant outside its group holding the pipes: the worker still has to end.
    const held = "require('fs').writeFileSync(process.argv[1], String(process.pid)); setTimeout(() => {}, 30000)";
    const script = `const [own, other] = process.argv.slice(1);
      require('child_process').spawn(process.execPath, ['-e', ${JSON.stringify(held)}, other], { detached: true, stdio: 'inherit' }).unref();
      require('fs').writeFileSync(own, String(process.pid)); setTimeout(() => {}, 60000)`;
    const argv = ['node', '-e', script, pidFileOf(repo, 'ac2'), pidFileOf(repo, 'holder')];
    const { id, dir, job, pid } = await startSlow(repo, 'ac2', 2, argv);
    const limit = job.deadlineAt + 10000;
    await until(() => isGone(pid), limit, 'command gone');
    await until(() => isGone(job.worker.pid), limit, 'worker gone');
    assert.equal(isGone(await until(() => readPid(pidFileOf(repo, 'holder')), soon(), 'holder pid')), false);
    assert.deepEqual([jobOf(dir).state, jobOf(dir).reason], ['killed', 'deadline']);
    const w = waitJob(repo, 'E111-T1', id, '--wait-max', '5');
    endedBy(w, DEADLINE);
    assert.equal(waitJob(repo, 'E111-T1', id).stdout, w.stdout);
    assert.equal(fs.existsSync(path.join(dir, 'result.json')), false);
    assert.deepEqual(lineFiles(repo, 'E111-T1'), []);
  });
});

test('E111 AC2: with the worker killed, wait ends the command by the id after the deadline', { skip: NO_DETACH }, async () => {
  await withJobs(async ({ repo }) => {
    const { id, dir, job, pid } = await startSlow(repo, 'orphan', 3);
    assert.ok(cmdlineOf(job.worker.pid).includes(repo));
    killOwned(job.worker.pid, repo);
    await until(() => isGone(job.worker.pid), soon(), 'worker killed');
    assert.equal(isGone(pid), false);
    await until(() => Date.now() > job.deadlineAt, job.deadlineAt + 10000, 'deadline');
    const w = waitJob(repo, 'E111-T1', id, '--wait-max', '10');
    endedBy(w, GONE);
    await until(() => isGone(pid), soon(), 'command gone');
    assert.equal(jobOf(dir).state, 'killed');
    assert.equal(waitJob(repo, 'E111-T1', id).stdout, w.stdout);
  });
});

test('E111 AC2: a worker that is alive but stopped past the deadline is ended with its command', { skip: NO_DETACH }, async () => {
  await withJobs(async ({ repo }) => {
    const { id, dir, job, pid } = await startSlow(repo, 'stopped', 20);
    assert.ok(job.worker.pid > 1 && cmdlineOf(job.worker.pid).includes(repo));
    process.kill(job.worker.pid, 'SIGSTOP');
    const res = runCapture(['wait', '--nonce', 'E111', '--task', 'E111-T1', '--id', id, '--cwd', fwd(repo), '--wait-max', '5'],
      { env: detachEnv(), now: () => Date.now() + 60000 });
    endedBy({ code: res.code, stdout: res.line, stderr: '' }, DEADLINE);
    await until(() => isGone(job.worker.pid) && isGone(pid), soon(), 'worker and command gone');
    assert.equal(jobOf(dir).state, 'killed');
  });
});

test('E111 AC2: the worker never writes over a state already recorded', { skip: NO_DETACH }, async () => {
  await withJobs(async ({ repo }) => {
    // The command ends when the test says so, after the state was recorded.
    const go = path.join(repo, '.git', 'go');
    const script = `const fs = require('fs'); const [own, go] = process.argv.slice(1); fs.writeFileSync(own, String(process.pid));
      setInterval(() => { if (fs.existsSync(go)) process.exit(0); }, 20); setTimeout(() => process.exit(1), 30000)`;
    const { dir, job } = await startSlow(repo, 'recorded', 30, ['node', '-e', script, pidFileOf(repo, 'recorded'), go]);
    fs.writeFileSync(path.join(dir, 'job.json'), JSON.stringify({ ...job, state: 'lost' }));
    fs.writeFileSync(go, '');
    await until(() => isGone(job.worker.pid), soon(), 'worker gone');
    assert.equal(jobOf(dir).state, 'lost');
    assert.equal(fs.existsSync(path.join(dir, 'result.json')), false);
    assert.deepEqual(lineFiles(repo, 'E111-T1'), []);
  });
});

test('E111 AC2: a zombie worker counts as gone', { skip: NO_DETACH }, async () => {
  await withJobs(async (ctx) => {
    const file = pidFileOf(ctx.repo, 'zombie');
    // sleep takes the place of bash and never collects the node child.
    ctx.decoys.push(spawn('bash', ['-c', '"$0" -e "$1" "$2" & exec sleep 20', process.execPath, "require('fs').writeFileSync(process.argv[1], String(process.pid))", file], { detached: true, stdio: 'ignore' }));
    const zombie = await until(() => readPid(file), soon(), 'zombie pid');
    await until(() => statOf(zombie)?.state === 'Z', soon(), 'zombie state');
    const command = decoyLeader(ctx, 'victim');
    const now = Date.now();
    const dir = handJob(ctx, '0000000000dd', { startedAt: now, deadlineAt: now + 30000, worker: identityOf(zombie), command: identityOf(command) });
    endedBy(waitJob(ctx.repo, 'E111-T1', '0000000000dd', '--wait-max', '5'), GONE);
    await until(() => isGone(command), soon(), 'command gone');
    assert.equal(jobOf(dir).state, 'killed');
  });
});

// A job folder whose job.json cannot be used: cleaning must step over it.
function brokenJob(repo, task, id, text) {
  const dir = jobDirOf(repo, task, id);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'job.json'), text);
  return dir;
}

test('E111 C5: prune --task-prefix ends a live job before deleting its folder', { skip: NO_DETACH }, async () => {
  await withJobs(async ({ repo }) => {
    const { job, pid } = await startSlow(repo, 'pruned', 30);
    brokenJob(repo, 'E111-T9', '0000000000f1', 'not json');
    const r = jobCli(['prune', '--task-prefix', 'E111-', '--cwd', fwd(repo)]);
    assert.equal(r.code, 0, r.stdout + r.stderr);
    const o = JSON.parse(r.stdout);
    assert.deepEqual(o, { tool: 'capture', command: 'prune', removed: ['E111-T1', 'E111-T9'], removedReview: [], swept: [], digest: o.digest });
    assert.ok(digestOk(o));
    await until(() => isGone(pid) && isGone(job.worker.pid), soon(), 'command and worker gone');
    assert.equal(fs.existsSync(taskDirOf(repo, 'E111-T1')), false);
  });
});

test('E111 AC2: a plain run in another task ends the command of an expired job whose worker died, and only that one', { skip: NO_DETACH }, async () => {
  await withJobs(async (ctx) => {
    const { repo } = ctx;
    const live = await startSlow(repo, 'live', 30);
    const orphan = await startSlow(repo, 'orphaned', 30);
    assert.ok(cmdlineOf(orphan.job.worker.pid).includes(repo));
    killOwned(orphan.job.worker.pid, repo);
    await until(() => isGone(orphan.job.worker.pid), soon(), 'worker killed');
    // With its only writer dead, the test brings the deadline of the orphan to the past instead of waiting for it.
    fs.writeFileSync(path.join(orphan.dir, 'job.json'), JSON.stringify({ ...orphan.job, deadlineAt: Date.now() - 1 }));
    assert.equal(isGone(orphan.pid), false);
    for (const [id, text] of [['0000000000f1', 'not json'], ['0000000000f2', 'null']]) brokenJob(repo, 'E111-T9', id, text);
    const r = jobCli(['run', '--nonce', 'E111', '--task', 'E111-T2', '--cwd', fwd(repo), '--', 'node', '-e', 'process.exitCode = 6']);
    assert.equal(r.code, 6, r.stdout + r.stderr);
    const chk = checkCapture(r.stdout, { nonce: 'E111' });
    assert.equal(chk.ok, true, chk.why);
    await until(() => isGone(orphan.pid), soon(), 'orphan gone');
    assert.equal(jobOf(orphan.dir).state, 'killed');
    await sleep(200);
    assert.deepEqual([isGone(live.pid), isGone(live.job.worker.pid), jobOf(live.dir).state], [false, false, undefined]);
  });
});

test('E111 AC2: without a readable /proc wait signals nothing and gives the job up 10 s after the deadline', { skip: NO_DETACH }, async () => {
  await withJobs(async (ctx) => {
    const empty = path.join(ctx.repo, '.git', 'no-proc');
    fs.mkdirSync(empty);
    const command = identityOf(decoyLeader(ctx, 'blind'));
    const worker = { pid: reapedPid(), start: '1' };
    const waitBlind = (id, deadlineAt) => {
      const dir = handJob(ctx, id, { deadlineAt, worker, command });
      const res = runCapture(['wait', '--nonce', 'E111', '--task', 'E111-T1', '--id', id, '--cwd', fwd(ctx.repo), '--wait-max', '1'], { env: detachEnv(), procRoot: empty });
      assert.equal(jobOf(dir).state, undefined);
      return { code: res.code, stdout: res.line, stderr: '' };
    };
    assert.equal(refusedEnvelope(waitBlind('0000000000e1', Date.now() - 1000), 3).running, true);
    endedBy(waitBlind('0000000000e2', Date.now() - 30000), LOST);
    await sleep(200);
    assert.equal(isGone(command.pid), false);
  });
});

test('E111 C6: a pid that does not confirm the identity is never signalled and the job is lost', { skip: NO_DETACH }, async () => {
  await withJobs(async (ctx) => {
    const leader = decoyLeader(ctx, 'decoy-a');
    const member = await decoyMember(ctx, 'decoy-b');
    assert.notEqual(statOf(member).pgrp, member);
    const worker = { pid: reapedPid(), start: '1' };
    const reused = { pid: leader, start: `${Number(statOf(leader).start) + 1}` };
    for (const [id, command] of [['0000000000aa', reused], ['0000000000bb', identityOf(member)]]) {
      const dir = handJob(ctx, id, { worker, command });
      const w = waitJob(ctx.repo, 'E111-T1', id, '--wait-max', '5');
      endedBy(w, LOST);
      assert.equal(jobOf(dir).state, 'lost');
      assert.equal(waitJob(ctx.repo, 'E111-T1', id).stdout, w.stdout);
      await sleep(200);
      assert.equal(isGone(command.pid), false, id);
    }
    const dir = handJob(ctx, '0000000000cc', { worker, command: reused }, 'E111-P1');
    const r = jobCli(['prune', '--task-prefix', 'E111-P', '--cwd', fwd(ctx.repo)]);
    assert.equal(r.code, 0, r.stdout + r.stderr);
    assert.equal(fs.existsSync(dir), false);
    await sleep(200);
    assert.equal(isGone(leader), false);
  });
});

// A preload for the detached processes that records, in <repo>/.git/signals.log, every signal the worker sends (probes with
// signal 0 left out).
function signalSpy(repo) {
  const preload = path.join(repo, '.git', 'spy.cjs');
  const log = path.join(repo, '.git', 'signals.log');
  fs.writeFileSync(preload, `const fs = require('fs');
const real = process.kill;
const note = (entry) => { if (process.argv.includes('__worker')) fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify(entry) + '\\n'); };
process.kill = function (pid, signal) { if (signal !== 0) note([pid, signal]); return real.call(this, pid, signal); };
note('spying');
`);
  const env = detachEnv();
  env.NODE_OPTIONS = [env.NODE_OPTIONS, `--require ${JSON.stringify(preload)}`].filter(Boolean).join(' ');
  const sent = () => {
    const [first, ...rest] = fs.readFileSync(log, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    assert.equal(first, 'spying');
    return rest;
  };
  return { env, sent };
}

// A command that writes its pid, starts a child with the given spawn options and script on the same pipes, and goes on with `then`.
function parentCommand(repo, name, child, options, then = '') {
  const script = `const [own, other, ...rest] = process.argv.slice(1);
    require('child_process').spawn(process.execPath, ['-e', ${JSON.stringify(child)}, other, ...rest], ${JSON.stringify(options)}).unref();
    require('fs').writeFileSync(own, String(process.pid)); ${then}`;
  return ['node', '-e', script, pidFileOf(repo, name), pidFileOf(repo, `${name}-child`)];
}

const OWN_SESSION = { detached: true, stdio: 'inherit' };

test('E111 AC2: after the leader was reaped and its group emptied, the deadline records the state and ends without signalling', { skip: NO_DETACH }, async () => {
  await withJobs(async ({ repo }) => {
    const holds = "require('fs').writeFileSync(process.argv[1], String(process.pid)); setTimeout(() => {}, 30000)";
    const spy = signalSpy(repo);
    const { id, dir, job, pid } = await startSlow(repo, 'quitter', 3, parentCommand(repo, 'quitter', holds, OWN_SESSION), spy.env);
    await until(() => statOf(pid) === null, job.deadlineAt, 'leader reaped before the deadline');
    const holder = await until(() => readPid(pidFileOf(repo, 'quitter-child')), soon(), 'holder pid');
    await until(() => isGone(job.worker.pid), job.deadlineAt + 10000, 'worker gone');
    assert.deepEqual(spy.sent(), []);
    assert.deepEqual([jobOf(dir).state, jobOf(dir).reason], ['killed', 'deadline']);
    assert.equal(isGone(holder), false);
    endedBy(waitJob(repo, 'E111-T1', id, '--wait-max', '5'), DEADLINE);
    assert.equal(fs.existsSync(path.join(dir, 'result.json')), false);
  });
});

test('E111 AC2: a child of the group that ignores SIGTERM still gets the SIGKILL after the leader was reaped', { skip: NO_DETACH }, async () => {
  await withJobs(async ({ repo }) => {
    // The child stays in the group of the command and ignores SIGTERM; the leader dies of it.
    const stubborn = "process.on('SIGTERM', () => {}); require('fs').writeFileSync(process.argv[1], String(process.pid)); setTimeout(() => {}, 30000)";
    const spy = signalSpy(repo);
    const argv = parentCommand(repo, 'termed', stubborn, { stdio: 'inherit' }, 'setTimeout(() => {}, 60000)');
    const { dir, job, pid } = await startSlow(repo, 'termed', 3, argv, spy.env);
    const member = await until(() => readPid(pidFileOf(repo, 'termed-child')), job.deadlineAt, 'child ready before the deadline');
    assert.equal(statOf(member).pgrp, pid);
    await until(() => isGone(job.worker.pid), job.deadlineAt + 10000, 'worker gone');
    assert.deepEqual(spy.sent(), [[-pid, 'SIGTERM'], [-pid, 'SIGKILL']]);
    await until(() => isGone(member), soon(), 'child gone');
    assert.equal(isGone(pid), true);
    assert.deepEqual([jobOf(dir).state, jobOf(dir).reason], ['killed', 'deadline']);
  });
});

test('E111 AC2: a member of the group that outlives the leader is ended at the deadline', { skip: NO_DETACH }, async () => {
  await withJobs(async ({ repo }) => {
    // A non-interactive bash leaves its background job in its own group and exits at once.
    const file = fwd(pidFileOf(repo, 'left'));
    const command = `node -e "require('fs').writeFileSync(process.argv[1], String(process.pid)); setTimeout(() => {}, 30000)" "${file}" & exit 0`;
    const r = jobCli(['run', '--nonce', 'E111', '--task', 'E111-T1', '--cwd', fwd(repo), '--wait-max', '1', '--total-max', '3', '--bash', command]);
    const { id } = refusedEnvelope(r, 3);
    const dir = jobDirOf(repo, 'E111-T1', id);
    const job = await until(() => (jobOf(dir)?.command ? jobOf(dir) : null), soon(), 'command recorded');
    const member = await until(() => readPid(file), job.deadlineAt, 'member pid before the deadline');
    await until(() => statOf(job.command.pid) === null, job.deadlineAt, 'leader reaped before the deadline');
    assert.equal(statOf(member).pgrp, job.command.pid);
    await until(() => isGone(member), job.deadlineAt + 10000, 'member gone');
    await until(() => isGone(job.worker.pid), job.deadlineAt + 10000, 'worker gone');
    assert.deepEqual([jobOf(dir).state, jobOf(dir).reason], ['killed', 'deadline']);
    endedBy(waitJob(repo, 'E111-T1', id, '--wait-max', '5'), DEADLINE);
    assert.equal(fs.existsSync(path.join(dir, 'result.json')), false);
  });
});

test('E111 AC2: output over the limit after the group emptied cuts the output, signals nothing and resolves', { skip: NO_DETACH }, async () => {
  await withJobs(async ({ repo }) => {
    const go = path.join(repo, '.git', 'go');
    // The child writes past the limit only when told to, after the leader is gone.
    const writes = "const fs = require('fs'); const [own, go] = process.argv.slice(1); fs.writeFileSync(own, String(process.pid)); setInterval(() => { if (fs.existsSync(go)) process.stdout.write('x'.repeat(100)); }, 20); setTimeout(() => process.exit(), 30000)";
    const [, ...args] = [...parentCommand(repo, 'short', writes, OWN_SESSION), go];
    const sent = [];
    const real = process.kill;
    process.kill = function (pid, signal) { if (signal !== 0) sent.push([pid, signal]); return real.call(this, pid, signal); };
    try {
      let leader;
      let gaveUp = null;
      let result = null;
      runCommand({ file: process.execPath, args }, {
        cwd: repo, env: cleanEnv(), deadlineAt: Date.now() + 15000, maxBuffer: 10,
        onSpawn: (who) => { leader = who; }, onGiveUp: (patch) => { gaveUp = patch; },
      }).then((r) => { result = r; });
      await until(() => statOf(leader) === null, soon(), 'leader reaped');
      await until(() => readPid(pidFileOf(repo, 'short-child')), soon(), 'writer pid');
      assert.equal(result, null);
      fs.writeFileSync(go, '');
      await until(() => gaveUp || result, soon(), 'output over the limit');
      assert.deepEqual(sent, []);
      assert.equal(gaveUp, null);
      assert.deepEqual([result.error, result.status], [undefined, 0]);
      // Cut at the chunk that crossed the limit: the writer never stops by itself.
      assert.match(String(result.stdout), /^x+$/);
      assert.ok(result.stdout.length > 10 && result.stdout.length < 10000, String(result.stdout.length));
    } finally {
      process.kill = real;
    }
  });
});

test('E111 C6: with a live worker that cannot be confirmed, the command is not signalled either', { skip: NO_DETACH }, async () => {
  await withJobs(async (ctx) => {
    // Alive and with the recorded start, but not the leader of its group.
    const worker = identityOf(await decoyMember(ctx, 'unconfirmed'));
    const command = identityOf(decoyLeader(ctx, 'bystander'));
    const dir = handJob(ctx, '0000000000f3', { worker, command });
    endedBy(waitJob(ctx.repo, 'E111-T1', '0000000000f3', '--wait-max', '5'), LOST);
    await sleep(200);
    assert.deepEqual([isGone(worker.pid), isGone(command.pid), jobOf(dir).state], [false, false, undefined]);
  });
});

test('E115 C10: vitest vermelho da null com a secao Failed Tests em stderr ou em stdout, e verde da lista vazia', () => {
  withRepo((repo) => {
    const section = ['', '⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯', '', ' FAIL  src/soma.test.ts > soma > falha um', 'AssertionError: expected 2 to be 3', '', '⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[1/1]⎯', ''].join('\n');
    const summary = (tests) => ['', ' Test Files  1 failed (1)', `      Tests  ${tests}`, '   Start at  10:00:00', '   Duration  200ms', ''].join('\n');
    const cases = [
      ['dividido', 'process.stderr.write', '1 failed | 2 passed (3)', 1, null],
      ['junto', 'process.stdout.write', '1 failed | 2 passed (3)', 1, null],
      ['verde', null, '3 passed (3)', 0, []],
    ];
    for (const [label, sink, tests, exit, names] of cases) {
      const script = path.join(repo, `vitest-${label}.js`);
      const body = [
        `process.stdout.write(${JSON.stringify(' RUN  v4.1.12 /proj\n')});`,
        sink ? `${sink}(${JSON.stringify(section)});` : '',
        `process.stdout.write(${JSON.stringify(summary(tests))});`,
        `process.exitCode = ${exit};`,
        '',
      ].join('\n');
      fs.writeFileSync(script, body);
      const r = runCli(['run', '--nonce', `E115-${label}`, '--task', 'E115-T3', '--cwd', fwd(repo), '--tests', '--brief', '--', 'node', script]);
      assert.equal(r.code, exit, r.stderr);
      const o = JSON.parse(r.stdout);
      assert.deepEqual(o.extract.failedNames, names, label);
      if (label === 'dividido') assert.ok(o.stderrBytes > 0);
    }
  });
});

test('P2.3: awaitJobAsync wakes via fs.watch on result.json without Atomics.wait and honors timeout', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cap-watch-'));
  try {
    const cmd = { argv: ['node', '-e', 'console.log(1)'] };
    const job = {
      id: '0123456789ab',
      nonce: 'P23-W1',
      task: 'E9-T1',
      cmd,
      cwd: dir,
      startedAt: Date.now(),
      deadlineAt: Date.now() + 30000,
    };
    const body = { tool: 'capture', nonce: job.nonce, task: job.task, cmdDigest: commandDigest(cmd), exit: 0, treeHash: null, durationMs: 5, bytes: 2, sha256: sha256Of(Buffer.from('1\n')), lines: 1, path: 'p', stderrBytes: 0, stderrSha256: sha256Of(Buffer.alloc(0)), stderrPath: 'e' };
    const line = JSON.stringify({ ...body, digest: fnv1a(JSON.stringify(canon(body))) });
    fs.writeFileSync(path.join(dir, 'job.json'), JSON.stringify(job));

    const timer = setTimeout(() => {
      fs.writeFileSync(path.join(dir, 'result.json'), JSON.stringify({ code: 0, line }));
    }, 35);
    const emptyProc = fs.mkdtempSync(path.join(os.tmpdir(), 'cap-proc-'));
    try {
      const res = await awaitJobAsync(dir, { waitMs: 3000, command: 'wait', job, now: Date.now, procRoot: emptyProc });
      clearTimeout(timer);
      assert.equal(res.code, 0);
      assert.equal(JSON.parse(res.line).nonce, job.nonce);

      const dirTimeout = fs.mkdtempSync(path.join(os.tmpdir(), 'cap-to-'));
      try {
        fs.writeFileSync(path.join(dirTimeout, 'job.json'), JSON.stringify({ ...job, id: 'fedcba987654' }));
        const tout = await awaitJobAsync(dirTimeout, { waitMs: 60, command: 'wait', job: { ...job, id: 'fedcba987654' }, now: Date.now, procRoot: emptyProc });
        assert.equal(tout.code, 3);
        assert.equal(JSON.parse(tout.line).running, true);
      } finally {
        fs.rmSync(dirTimeout, { recursive: true, force: true });
      }
    } finally {
      fs.rmSync(emptyProc, { recursive: true, force: true });
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('P2.3: awaitJobAsync handles jobDir deletion and FSWatcher error without unhandled error crash', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cap-del-'));
  const emptyProc = fs.mkdtempSync(path.join(os.tmpdir(), 'cap-proc-'));
  try {
    const job = {
      id: 'abcdef012345',
      nonce: 'P23-DEL',
      task: 'E9-T2',
      cmd: { argv: ['node', '-e', 'console.log(1)'] },
      cwd: dir,
      startedAt: Date.now(),
      deadlineAt: Date.now() + 30000,
    };
    fs.writeFileSync(path.join(dir, 'job.json'), JSON.stringify(job));
    setTimeout(() => {
      fs.rmSync(dir, { recursive: true, force: true });
    }, 30);
    const res = await awaitJobAsync(dir, { waitMs: 3000, command: 'wait', job, now: Date.now, procRoot: emptyProc });
    assert.equal(res.code, 1);
    assert.equal(JSON.parse(res.line).error, 'the job folder is gone');
  } finally {
    fs.rmSync(emptyProc, { recursive: true, force: true });
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('P2.3: runCaptureAsync supports blocking, win32/no-detach fallback, detached --wait-max, and invalid usage', async () => {
  await withJobs(async ({ repo }) => {
    // 1. Invalid command never creates .git/pt-evidence
    const bad = await runCaptureAsync(['run', '--nonce', 'P23-BAD', '--task', 'E9-T1', '--cwd', fwd(repo), '--', 'no-such-program-p23'], { env: cleanEnv() });
    assert.equal(bad.code, 2);
    assert.equal(fs.existsSync(path.join(repo, '.git', 'pt-evidence')), false);

    // 2. Non-detached fallback (PT_CAPTURE_DETACH=0 and win32) runs blocking without creating job dirs
    const rel = fwd(WIN ? repo : path.relative(process.cwd(), repo));
    for (const [task, cwd, opts] of [
      ['E9-A1', fwd(repo), { env: { ...cleanEnv(), PT_CAPTURE_DETACH: '0' } }],
      ['E9-A2', rel, { platform: 'win32', env: detachEnv() }],
    ]) {
      const r = await runCaptureAsync(['run', '--nonce', 'P23-FB', '--task', task, '--cwd', cwd, '--wait-max', '2', '--total-max', '30', '--', 'node', '-e', 'console.log("ok")'], opts);
      assert.equal(r.code, 0, r.line);
      assert.equal(checkCapture(r.line, { nonce: 'P23-FB' }).ok, true);
    }
    assert.deepEqual(jobDirs(repo), []);

    // 3. Detached --wait-max run via runCaptureAsync
    if (!NO_DETACH) {
      const r = await runCaptureAsync(['run', '--nonce', 'P23-DET', '--task', 'E9-A3', '--cwd', fwd(repo), '--wait-max', '10', '--total-max', '30', '--', 'node', '-e', 'console.log("async-det")'], { env: detachEnv() });
      assert.equal(r.code, 0, r.line);
      assert.equal(checkCapture(r.line, { nonce: 'P23-DET' }).ok, true);
      assert.equal(jobDirs(repo).length, 1);
    }
  });
});
