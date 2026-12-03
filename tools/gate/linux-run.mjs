#!/usr/bin/env node
// Roda o node --test num container Linux sobre uma foto da worktree (E100, DEC-037 e DEC-038).
// Uso, no host: node tools/gate/linux-run.mjs [--worktree <dir>] [globs do node --test...]
//
// A foto e um commit sem ref, montado num indice temporario: branch, indice e working tree do host
// ficam como estavam. O container ve o repositorio principal so para leitura e testa um clone proprio.
//
// Saida: o exit do node --test; 2 quando o gate nao chegou a rodar; 1 quando nenhum teste rodou.
// GATE_DOCKER troca o binario docker; GATE_NETWORK troca a rede do container (padrao: none).
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const DEFAULT_GLOBS = ['plugins/**/*.test.mjs', '.claude/hooks/*.test.mjs', 'tools/**/*.test.mjs'];

const HERE = path.dirname(fileURLToPath(import.meta.url));
const NAME = 'claude-play-gate';
const HOST_REPO = '/host/repo';
const RUNS = '/tmp/gate-runs';
const PROBE_TIMEOUT_MS = 30_000;
const SETUP_TIMEOUT_MS = 5 * 60_000;
const BUILD_TIMEOUT_MS = 15 * 60_000;
// Guarda contra travamento: vale dentro do container, porque matar o cliente docker nao mata o teste.
const TEST_TIMEOUT_S = 30 * 60;

class GateError extends Error {}

const hash = (text) => createHash('sha256').update(text).digest('hex').slice(0, 12);

export const newRunId = () => `run-${Date.now().toString(36)}-${process.pid}-${randomBytes(6).toString('hex')}`;

function hostGit(cwd, args, extraEnv = {}) {
  const env = { ...process.env };
  // Herdadas de um hook do git, apontariam para outro repositorio ou para o indice real.
  for (const key of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_COMMON_DIR']) delete env[key];
  try {
    return execFileSync('git', ['-C', cwd, ...args], {
      encoding: 'utf8', env: { ...env, ...extraEnv }, stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 32 * 1024 * 1024,
    }).trim();
  } catch (error) {
    throw new GateError(`git ${args[0]} falhou em ${cwd}: ${String(error.stderr || error.message).trim()}`);
  }
}

/** Commit sem ref com o estado atual da worktree, incluindo o que nao foi commitado nem ignorado. */
export function snapshotWorktree(dir) {
  const worktree = path.resolve(hostGit(dir, ['rev-parse', '--show-toplevel']));
  const revParse = (...args) => hostGit(worktree, ['rev-parse', '--path-format=absolute', ...args]);
  const common = path.resolve(revParse('--git-common-dir'));
  const mainRepo = path.basename(common) === '.git' ? path.dirname(common) : common;
  const head = hostGit(worktree, ['rev-parse', '--verify', 'HEAD']);
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'gate-index-'));
  try {
    const index = path.join(scratch, 'index');
    const real = path.resolve(revParse('--git-path', 'index'));
    if (fs.existsSync(real)) {
      // A copia reaproveita o cache de stat. A data recuada impede que o git tome por limpo um
      // arquivo alterado no mesmo instante em que o indice real foi gravado.
      fs.copyFileSync(real, index);
      const seconds = Math.floor(fs.statSync(real).mtimeMs / 1000) - 1;
      fs.utimesSync(index, seconds, seconds);
    }
    const env = {
      GIT_INDEX_FILE: index,
      GIT_AUTHOR_NAME: 'gate', GIT_AUTHOR_EMAIL: 'gate@example.invalid',
      GIT_COMMITTER_NAME: 'gate', GIT_COMMITTER_EMAIL: 'gate@example.invalid',
    };
    hostGit(worktree, ['add', '-A'], env);
    const tree = hostGit(worktree, ['write-tree'], env);
    const commit = hostGit(worktree, ['commit-tree', tree, '-p', head, '-m', 'gate: foto da worktree'], env);
    return { worktree, mainRepo, head, tree, commit };
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true });
  }
}

/** Chama o docker sem shell. Nunca rejeita: quem chama decide o que e falha. */
function call(docker, args, { input, timeoutMs, inherit = false } = {}) {
  return new Promise((resolve) => {
    const [bin, ...prefix] = docker;
    const out = [];
    const err = [];
    let timer;
    let done = false;
    const finish = (code, problem) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      const stderr = Buffer.concat(err).toString('utf8');
      resolve({ code, stdout: Buffer.concat(out).toString('utf8'), stderr, problem });
    };
    const child = spawn(bin, [...prefix, ...args], {
      stdio: [input === undefined ? 'ignore' : 'pipe', inherit ? 2 : 'pipe', inherit ? 2 : 'pipe'],
      windowsHide: true,
    });
    child.stdout?.on('data', (chunk) => out.push(chunk));
    child.stderr?.on('data', (chunk) => err.push(chunk));
    child.on('error', (error) => finish(null, error.message));
    child.on('close', (code, signal) => finish(code, signal ? `encerrado por ${signal}` : undefined));
    if (timeoutMs) {
      timer = setTimeout(() => {
        child.kill('SIGKILL');
        child.stdout?.destroy();
        child.stderr?.destroy();
        finish(null, `sem resposta em ${timeoutMs} ms`);
      }, timeoutMs);
    }
    if (input !== undefined) {
      child.stdin.on('error', () => {});
      child.stdin.end(input);
    }
  });
}

const why = (result) => result.problem ?? (result.stderr.trim() || `exit ${result.code}`);

async function must(docker, args, options = {}) {
  const result = await call(docker, args, { timeoutMs: SETUP_TIMEOUT_MS, ...options });
  if (result.code !== 0) throw new GateError(`docker ${args.slice(0, 4).join(' ')} falhou: ${why(result)}`);
  return result;
}

async function ensureImage(docker, log) {
  // Fim de linha normalizado: o checkout CRLF do Windows e o LF do container dao a mesma tag.
  const dockerfile = fs.readFileSync(path.join(HERE, 'Dockerfile'), 'utf8').replace(/\r\n/g, '\n');
  const image = `${NAME}:${hash(dockerfile)}`;
  const found = await call(docker, ['image', 'inspect', '--format', '{{.Id}}', image], { timeoutMs: SETUP_TIMEOUT_MS });
  if (found.code !== 0) {
    log(`construindo a imagem ${image}`);
    await must(docker, ['build', '--tag', image, '-'], { input: dockerfile, inherit: true, timeoutMs: BUILD_TIMEOUT_MS });
  }
  return image;
}

/** Cria ou reusa o container de longa duracao. O nome muda com a imagem, o repositorio e a rede. */
async function ensureContainer(docker, { image, mainRepo, network }, log) {
  const name = `${NAME}-${hash([image, mainRepo, network].join('\n'))}`;
  const inspect = () => call(docker, ['container', 'inspect', '--format', '{{.State.Running}}', name],
    { timeoutMs: SETUP_TIMEOUT_MS });
  let state = await inspect();
  if (state.code !== 0) {
    log(`criando o container ${name}`);
    const created = await call(docker, [
      'run', '--detach', '--init', '--name', name, '--label', `${NAME}=1`, '--network', network, '--user', 'node',
      '--mount', `type=bind,source=${mainRepo},target=${HOST_REPO},readonly`, image, 'sleep', 'infinity',
    ], { timeoutMs: SETUP_TIMEOUT_MS });
    if (created.code === 0) return name;
    // Outra execucao pode ter criado o mesmo nome entre o inspect e o run.
    state = await inspect();
    if (state.code !== 0) throw new GateError(`nao foi possivel criar o container ${name}: ${why(created)}`);
  }
  if (state.stdout.trim() !== 'true') await must(docker, ['start', name]);
  return name;
}

export async function run({
  worktree = process.cwd(), globs = [], docker = ['docker'], network = 'none',
  log = console.log, probeTimeoutMs = PROBE_TIMEOUT_MS, handleSignals = false,
} = {}) {
  const started = Date.now();
  const seconds = () => ((Date.now() - started) / 1000).toFixed(1);
  try {
    const probe = await call(docker, ['version', '--format', '{{.Server.Version}}'], { timeoutMs: probeTimeoutMs });
    if (probe.code !== 0) {
      throw new GateError(`Docker não responde (${docker.join(' ')}): ${why(probe)}\nLigue o Docker Desktop e rode de novo.`);
    }
    const shot = snapshotWorktree(worktree);
    log(`foto ${shot.commit} (árvore ${shot.tree}, HEAD ${shot.head.slice(0, 7)}) de ${shot.worktree}`);
    const image = await ensureImage(docker, log);
    const container = await ensureContainer(docker, { image, mainRepo: shot.mainRepo, network }, log);
    const dir = `${RUNS}/${newRunId()}`;
    const repo = `${dir}/repo`;
    const inside = (...args) => ['exec', container, ...args];
    const remove = inside('rm', '-rf', dir);
    const interrupted = () => {
      spawnSync(docker[0], [...docker.slice(1), ...remove], { timeout: probeTimeoutMs, windowsHide: true });
      process.exit(130);
    };
    if (handleSignals) for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, interrupted);
    log(`execução em ${container}:${dir}`);
    try {
      await must(docker, inside('mkdir', '-p', `${dir}/home`, `${dir}/tmp`));
      await must(docker, inside('git', 'clone', '--quiet', '--no-local', '--no-checkout', HOST_REPO, repo));
      // Fetch pelo SHA: o protocolo v2 entrega um commit sem ref, sem criar nada no host.
      await must(docker, inside('git', '-C', repo, 'fetch', '--quiet', '--no-tags', 'origin', shot.commit));
      await must(docker, inside('git', '-C', repo, 'checkout', '--quiet', '--detach', shot.commit));
      await must(docker, ['exec', '-i', container, 'sh', '-c', 'cat > "$1"', 'sh', `${dir}/reporter.mjs`],
        { input: fs.readFileSync(path.join(HERE, 'failures-reporter.mjs'), 'utf8') });
      log(`preparo em ${seconds()} s; rodando node --test ${(globs.length ? globs : DEFAULT_GLOBS).join(' ')}`);
      const result = await call(docker, [
        'exec', '-w', repo, '-e', `HOME=${dir}/home`, '-e', `TMPDIR=${dir}/tmp`, container,
        'timeout', '--kill-after=10', String(TEST_TIMEOUT_S),
        'node', '--test', `--test-reporter=${dir}/reporter.mjs`, '--test-reporter-destination=stdout',
        ...(globs.length ? globs : DEFAULT_GLOBS),
      ], { timeoutMs: (TEST_TIMEOUT_S + 60) * 1000 });
      const lines = result.stdout.split('\n');
      const totals = lines.filter((line) => line.startsWith('# '));
      const failures = lines.filter((line) => line && !line.startsWith('# '));
      if (failures.length) log(`\nTestes que falharam:\n${failures.join('\n')}`);
      if (totals.length) log(`\n${totals.join('\n')}`);
      if (result.code !== 0 && result.stderr.trim()) log(`\nstderr:\n${result.stderr.trim().slice(-4000)}`);
      if (result.code === null) throw new GateError(`node --test não terminou: ${why(result)}`);
      let code = result.code;
      if (code === 124) log(`node --test passou de ${TEST_TIMEOUT_S} s e foi encerrado`);
      if (code === 0 && !totals.some((line) => /^# tests [1-9]\d*$/.test(line))) {
        log('nenhum teste rodou: confira os globs');
        code = 1;
      }
      log(`\nexit ${code} em ${seconds()} s`);
      return code;
    } finally {
      if (handleSignals) for (const signal of ['SIGINT', 'SIGTERM']) process.removeListener(signal, interrupted);
      const removed = await call(docker, remove, { timeoutMs: SETUP_TIMEOUT_MS });
      if (removed.code !== 0) log(`aviso: não apaguei ${container}:${dir}: ${why(removed)}`);
    }
  } catch (error) {
    if (!(error instanceof GateError)) throw error;
    log(`gate Linux não rodou: ${error.message}`);
    return 2;
  }
}

function parseArgs(argv) {
  const options = { globs: [] };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--worktree') {
      options.worktree = argv[++i];
      if (!options.worktree) throw new Error('--worktree pede um diretório');
    } else if (argv[i].startsWith('-')) {
      throw new Error(`opção desconhecida: ${argv[i]}`);
    } else options.globs.push(argv[i]);
  }
  return options;
}

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  try {
    process.exitCode = await run({
      ...parseArgs(process.argv.slice(2)),
      docker: [process.env.GATE_DOCKER || 'docker'],
      network: process.env.GATE_NETWORK || 'none',
      handleSignals: true,
    });
  } catch (error) {
    console.error(`gate Linux não rodou: ${error.message}`);
    process.exitCode = 2;
  }
}
