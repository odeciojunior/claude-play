#!/usr/bin/env node
// Roda o node --test num Linux isolado, sem Docker, sobre uma foto da worktree (E167).
// Uso: node tools/gate/isolated-run.mjs [--worktree <dir>] [globs do node --test...]
//
// A foto e um commit sem ref, montado num indice temporario: branch, indice e working tree do host
// ficam como estavam.
//
// Tres etapas: no host, a foto e um clone numa pasta temporaria; dentro de um namespace proprio de
// usuario, rede e montagem (unshare), o modo --inside esconde o HOME real, monta o repositorio e o
// Node so para leitura e cobre os canais para o host (socket do Docker, interop e discos do Windows,
// /run/user/<uid>); sem capacidades e com o ambiente limpo (setpriv, env -i), as sondas conferem o
// isolamento e so entao a suite roda. Nunca recai em execucao sem isolamento. O /tmp do host fica
// aberto de proposito.
//
// Saida: o exit do node --test; 2 quando o portao nao chegou a rodar; 1 quando nenhum teste rodou;
// 130 quando interrompido. GATE_UNSHARE, GATE_SETPRIV e GATE_IP trocam os binarios.
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const DEFAULT_GLOBS = ['plugins/**/*.test.mjs', '.claude/hooks/*.test.mjs', 'tools/**/*.test.mjs'];

const HERE = path.dirname(fileURLToPath(import.meta.url));
// Copiados para a pasta da execucao: a worktree pode morar no HOME, que o tmpfs esconde.
const GATE_FILES = ['isolated-run.mjs', 'failures-reporter.mjs', 'skips-reporter.mjs'];
const TEST_TIMEOUT_S = 30 * 60;
const CONNECT_TIMEOUT_MS = 3000;
const ENV_KEYS = ['GIT_CONFIG_GLOBAL', 'GIT_CONFIG_NOSYSTEM', 'HOME', 'LANG', 'PATH', 'TMPDIR'];
const GITCONFIG = '[user]\n\tname = gate\n\temail = gate@example.invalid\n[init]\n\tdefaultBranch = main\n';
const SIGNALS = ['SIGINT', 'SIGTERM'];
// Sockets que dao acesso ao daemon do Docker, que fica fora do namespace.
const DOCKER_SOCKETS = ['/var/run/docker.sock', '/run/docker.sock', '/run/docker-cli.sock'];
// No WSL, /mnt tem os discos do Windows e /run/WSL os sockets do interop: sem cobrir os dois, um
// .exe copiado para qualquer pasta ainda roda no Windows.
const WINDOWS_DRIVES = '/mnt';
const WSL_INTEROP = '/run/WSL';
const CMD_EXE = `${WINDOWS_DRIVES}/c/Windows/System32/cmd.exe`;
const userRuntime = () => `/run/user/${process.getuid()}`;
const coveredDirs = () => [WINDOWS_DRIVES, WSL_INTEROP, userRuntime()];

const mountedPath = (runDir) => `${runDir}/node/bin:/usr/local/bin:/usr/bin:/bin`;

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
    throw new Error(`git ${args[0]} falhou em ${cwd}: ${String(error.stderr || error.message).trim()}`);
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

/** `child` e `parent` absolutos: verdadeiro se child e o proprio parent ou fica dentro dele. */
function isInside(child, parent) {
  const rel = path.relative(parent, child);
  return rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel);
}

/** realpath que tambem resolve um caminho cujo final ainda nao existe. */
function realPath(target) {
  const full = path.resolve(target);
  try {
    return fs.realpathSync(full);
  } catch {
    const parent = path.dirname(full);
    return parent === full ? full : path.join(realPath(parent), path.basename(full));
  }
}

const gitOutput = (...args) => execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const cloneDir = () => gitOutput('-C', process.cwd(), 'rev-parse', '--show-toplevel');
// O clone tem como origin o caminho do repositorio principal.
const originRepo = () => gitOutput('-C', process.cwd(), 'remote', 'get-url', 'origin');

/** Entradas de uma pasta; uma pasta que nao existe esta vazia. */
function entries(dir) {
  try {
    return fs.readdirSync(dir);
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
}

const connects = (file) => new Promise((resolve) => {
  const socket = net.connect({ path: file });
  socket.once('connect', () => {
    socket.destroy();
    resolve(true);
  });
  socket.once('error', () => resolve(false));
});

export const PROBES = [
  {
    name: 'capacidades zeradas',
    check() {
      const found = /^CapEff:\s*([0-9a-f]+)$/m.exec(fs.readFileSync('/proc/self/status', 'utf8'));
      if (!found || BigInt(`0x${found[1]}`) !== 0n) throw new Error(`CapEff é ${found?.[1] ?? 'desconhecido'}`);
    },
  },
  {
    name: 'rede: interfaces',
    check() {
      const names = Object.keys(os.networkInterfaces());
      if (names.join() !== 'lo') throw new Error(`esperava só lo, achei: ${names.join(', ') || 'nenhuma'}`);
    },
  },
  {
    name: 'rede: conexão externa',
    check: () => new Promise((resolve, reject) => {
      const socket = net.connect({ host: '1.1.1.1', port: 443 });
      const done = (error) => {
        socket.destroy();
        if (error) reject(error);
        else resolve();
      };
      socket.setTimeout(CONNECT_TIMEOUT_MS, () => done());
      socket.once('error', () => done());
      socket.once('connect', () => done(new Error('conectou a 1.1.1.1:443')));
    }),
  },
  {
    name: 'repositório principal só para leitura',
    check() {
      // access() nao escreve nada: fora do portao a sonda nao pode sujar o repositorio real.
      const repo = originRepo();
      try {
        fs.accessSync(repo, fs.constants.W_OK);
      } catch (error) {
        if (error.code === 'EROFS') return;
        throw new Error(`esperava EROFS em ${repo}, veio ${error.code}`);
      }
      throw new Error(`${repo} aceita escrita`);
    },
  },
  {
    name: 'gh e claude não rodam',
    check() {
      for (const name of ['gh', 'claude']) {
        const result = spawnSync(name, ['--version'], { stdio: 'ignore', timeout: 10_000 });
        if (!['ENOENT', 'EACCES'].includes(result.error?.code)) throw new Error(`${name} --version rodou`);
      }
    },
  },
  {
    name: 'HOME temporário e HOME real escondido',
    check() {
      const runDir = path.dirname(cloneDir());
      const home = os.homedir();
      if (path.basename(path.dirname(runDir)) !== 'gate-isolated' || !isInside(home, runDir)) {
        throw new Error(`HOME ${home} não está na pasta da execução`);
      }
      // No HOME real so pode existir a cadeia de pastas ate o ponto de montagem do repositorio.
      const realHome = realPath(os.userInfo().homedir);
      const repo = originRepo();
      const chain = isInside(repo, realHome) ? path.relative(realHome, repo).split(path.sep) : [];
      let dir = realHome;
      for (const next of chain) {
        const extra = fs.readdirSync(dir).filter((name) => name !== next);
        if (extra.length) throw new Error(`o HOME real não está escondido: ${dir} tem ${extra.length} entradas a mais`);
        dir = path.join(dir, next);
      }
      if (!chain.length && fs.readdirSync(realHome).length) throw new Error(`o HOME real ${realHome} não está vazio`);
    },
  },
  {
    name: 'ambiente limpo',
    check() {
      // O proprio node --test cria as NODE_TEST_*.
      const keys = Object.keys(process.env).filter((key) => !key.startsWith('NODE_TEST_')).sort();
      // So os nomes: os valores de um ambiente nao isolado podem ser segredos.
      if (keys.join() !== ENV_KEYS.join()) throw new Error(`esperava só ${ENV_KEYS.join(', ')}; achei ${keys.join(', ')}`);
    },
  },
  {
    name: 'arquivo sem permissão não é lido',
    check() {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'probe-'));
      try {
        const file = path.join(dir, 'sem-permissao');
        fs.writeFileSync(file, 'x');
        fs.chmodSync(file, 0o000);
        try {
          fs.readFileSync(file);
        } catch (error) {
          if (error.code === 'EACCES') return;
          throw error;
        }
        throw new Error('um arquivo chmod 000 foi lido');
      } finally {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    },
  },
  // As quatro abaixo tambem nao gravam nada quando rodam fora do portao.
  {
    name: 'socket do Docker recusa conexão',
    async check() {
      for (const file of DOCKER_SOCKETS) {
        if (await connects(file)) throw new Error(`${file} aceitou a conexão`);
      }
    },
  },
  {
    name: 'cmd.exe não roda',
    check() {
      // Primeiro os sockets: com eles a vista, qualquer .exe roda, esteja onde estiver.
      if (entries(WSL_INTEROP).length) throw new Error(`há sockets de interop em ${WSL_INTEROP}`);
      const result = spawnSync(CMD_EXE, ['/c', 'exit 0'], { stdio: 'ignore', timeout: 10_000 });
      if (!['ENOENT', 'EACCES'].includes(result.error?.code)) throw new Error(`${CMD_EXE} rodou`);
    },
  },
  {
    name: 'discos do Windows sem escrita',
    check() {
      let writable = true;
      try {
        fs.accessSync(`${WINDOWS_DRIVES}/c`, fs.constants.W_OK);
      } catch {
        writable = false;
      }
      if (writable) throw new Error(`${WINDOWS_DRIVES}/c aceita escrita`);
      if (entries(WINDOWS_DRIVES).length) throw new Error(`${WINDOWS_DRIVES} não está coberto`);
    },
  },
  {
    name: 'pasta de runtime do usuário escondida',
    check() {
      if (entries(userRuntime()).length) throw new Error(`${userRuntime()} não está coberto`);
    },
  },
];

/** Roda as sondas em ordem e para na primeira que falha. */
export async function assertIsolated() {
  for (const probe of PROBES) {
    try {
      await probe.check();
    } catch (error) {
      throw new Error(`sonda "${probe.name}" falhou: ${error.message}`);
    }
  }
}

/** Um filho por vez, sem shell. `signals` guarda o filho atual para repassar SIGINT e SIGTERM. */
function childRunner(handleSignals) {
  let current = null;
  let interrupted = false;
  const forward = (signal) => {
    interrupted = true;
    current?.kill(signal);
  };
  if (handleSignals) for (const signal of SIGNALS) process.on(signal, forward);
  return {
    interrupted: () => interrupted,
    release() {
      if (handleSignals) for (const signal of SIGNALS) process.removeListener(signal, forward);
    },
    /** Resolve so no evento close: o filho terminou e ninguem mais segura a saida dele. Nunca rejeita. */
    exec(bin, args, options = {}) {
      return new Promise((resolve) => {
        if (interrupted) {
          resolve({ code: null, stdout: '', stderr: '', problem: 'interrompido' });
          return;
        }
        const out = [];
        const err = [];
        let problem;
        const child = spawn(bin, args, { stdio: ['ignore', 'pipe', 'pipe'], ...options });
        current = child;
        child.stdout?.on('data', (chunk) => out.push(chunk));
        child.stderr?.on('data', (chunk) => err.push(chunk));
        child.on('error', (error) => { problem = error.message; });
        child.on('close', (code, signal) => {
          current = null;
          resolve({
            code: problem ? null : code,
            signal,
            stdout: Buffer.concat(out).toString('utf8'),
            stderr: Buffer.concat(err).toString('utf8'),
            problem: problem ?? (signal ? `encerrado por ${signal}` : undefined),
          });
        });
      });
    },
  };
}

const why = (result) => result.problem ?? (result.stderr.trim().slice(-4000) || `exit ${result.code}`);

function findBinary(bin) {
  const candidates = bin.includes('/')
    ? [path.resolve(bin)]
    : (process.env.PATH ?? '').split(path.delimiter).filter(Boolean).map((dir) => path.join(dir, bin));
  return candidates.find((file) => {
    try {
      fs.accessSync(file, fs.constants.X_OK);
      return fs.statSync(file).isFile();
    } catch {
      return false;
    }
  });
}

/** So o host apaga, depois que o filho terminou. Com uma montagem a vista, nao apaga nada. */
function removeRun(runDir, log) {
  try {
    const mounted = fs.readFileSync('/proc/self/mountinfo', 'utf8').split('\n')
      .map((line) => (line.split(' ')[4] ?? '').replace(/\\([0-7]{3})/g, (_, n) => String.fromCharCode(parseInt(n, 8))))
      .some((point) => point && isInside(point, runDir));
    if (mounted) {
      log(`aviso: há uma montagem sob ${runDir}; não apaguei`);
      return;
    }
    fs.rmSync(runDir, { recursive: true, force: true });
  } catch (error) {
    log(`aviso: não apaguei ${runDir}: ${error.message}`);
  }
}

/** Imprime o resultado da suite e decide o exit. */
function report(result, runDir, log, seconds) {
  const lines = result.stdout.split('\n');
  const totals = lines.filter((line) => line.startsWith('# '));
  const failures = lines.filter((line) => line && !line.startsWith('# '));
  const skipsFile = path.join(runDir, 'skips.txt');
  const marks = fs.existsSync(skipsFile) ? fs.readFileSync(skipsFile, 'utf8').split('\n') : [];
  const skips = marks.filter((line) => line.startsWith('SKIP '));
  const empty = marks.filter((line) => line.startsWith('VAZIO ')).length;
  if (failures.length) log(`\nTestes que falharam:\n${failures.join('\n')}`);
  if (totals.length) log(`\n${totals.join('\n')}`);
  log(`\nTestes pulados (${skips.length}):${skips.map((line) => `\n${line}`).join('')}`);
  if (result.code !== 0 && result.stderr.trim()) log(`\nstderr:\n${result.stderr.trim().slice(-4000)}`);
  if (result.code === null) {
    log(`portão isolado não rodou: node --test não terminou: ${why(result)}`);
    return 2;
  }
  let { code } = result;
  if (code === 124) log(`node --test passou de ${TEST_TIMEOUT_S} s e foi encerrado`);
  // Um arquivo sem nenhum teste conta como um teste que passa; o relator o marca como VAZIO.
  const tests = Number(totals.map((line) => /^# tests (\d+)$/.exec(line)?.[1]).find(Boolean) ?? 0);
  if (code === 0 && tests <= empty) {
    log('nenhum teste rodou: confira os globs');
    code = 1;
  }
  log(`\nexit ${code} em ${seconds()} s`);
  return code;
}

export async function run({
  worktree = process.cwd(), globs = [], unshare = 'unshare', setpriv = 'setpriv', ip = 'ip',
  tmpRoot = os.tmpdir(), realHome = os.userInfo().homedir, platform = process.platform,
  log = console.log, handleSignals = false,
} = {}) {
  const started = Date.now();
  const seconds = () => ((Date.now() - started) / 1000).toFixed(1);
  const refuse = (reason) => {
    log(`portão isolado não rodou: ${reason}`);
    return 2;
  };
  if (platform !== 'linux') return refuse(`só roda em Linux (plataforma ${platform})`);
  const children = childRunner(handleSignals);
  let runDir;
  const attempt = async () => {
    const home = realPath(realHome);
    const tmp = realPath(tmpRoot);
    // O tmpfs sobre o HOME esconderia a pasta da execucao.
    if (isInside(tmp, home)) return refuse(`a pasta temporária ${tmp} fica dentro do HOME real`);
    const covered = (what, target) => {
      const dir = coveredDirs().find((item) => isInside(target, item));
      return dir && `${what} ${target} fica em ${dir}, que o portão cobre`;
    };
    const nodePrefix = path.dirname(path.dirname(fs.realpathSync(process.execPath)));
    // Montar um prefixo que contem o HOME traria o HOME de volta.
    if (isInside(home, nodePrefix)) return refuse(`o prefixo do Node ${nodePrefix} não pode ser nem conter o HOME real`);
    const hidden = covered('a pasta temporária', tmp) || covered('o prefixo do Node', nodePrefix) || covered('o HOME real', home);
    if (hidden) return refuse(hidden);
    const tools = {};
    for (const [name, bin] of Object.entries({ unshare, setpriv, ip })) {
      tools[name] = findBinary(bin);
      if (!tools[name]) return refuse(`${name} não encontrado: ${bin}`);
    }
    const shot = snapshotWorktree(worktree);
    const mainRepo = realPath(shot.mainRepo);
    // Remontar um repositorio que e (ou contem) o HOME traria o HOME de volta.
    if (isInside(home, mainRepo)) return refuse(`o repositório principal ${mainRepo} não pode ser nem conter o HOME real`);
    const hiddenRepo = covered('o repositório principal', mainRepo);
    if (hiddenRepo) return refuse(hiddenRepo);
    log(`foto ${shot.commit} (árvore ${shot.tree}, HEAD ${shot.head.slice(0, 7)}) de ${shot.worktree}`);

    runDir = path.join(tmp, 'gate-isolated', newRunId());
    for (const dir of ['home', 'tmp', 'gate']) fs.mkdirSync(path.join(runDir, dir), { recursive: true });
    const gitconfig = path.join(runDir, 'gitconfig');
    fs.writeFileSync(gitconfig, GITCONFIG);
    for (const file of GATE_FILES) fs.copyFileSync(path.join(HERE, file), path.join(runDir, 'gate', file));
    log(`execução em ${runDir}`);

    const env = { ...process.env, GIT_CONFIG_GLOBAL: gitconfig, GIT_CONFIG_NOSYSTEM: '1' };
    for (const key of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_COMMON_DIR']) delete env[key];
    const repo = path.join(runDir, 'repo');
    for (const args of [
      ['clone', '--quiet', '--no-local', '--no-checkout', mainRepo, repo],
      // Fetch pelo SHA: entrega o commit sem ref, sem criar nada no host.
      ['-C', repo, 'fetch', '--quiet', '--no-tags', 'origin', shot.commit],
      ['-C', repo, 'checkout', '--quiet', '--detach', shot.commit],
    ]) {
      const result = await children.exec('git', args, { env });
      if (result.code !== 0) return refuse(`git ${args.join(' ')} falhou: ${why(result)}`);
    }

    const planFile = path.join(runDir, 'plano.json');
    const used = globs.length ? globs : DEFAULT_GLOBS;
    fs.writeFileSync(planFile, JSON.stringify({
      runDir,
      realHome: home,
      mainRepo,
      nodePrefix,
      setpriv: tools.setpriv,
      ip: tools.ip,
      globs: used,
      hostMountNs: fs.readlinkSync('/proc/self/ns/mnt'),
    }));
    log(`preparo em ${seconds()} s; rodando node --test ${used.join(' ')}`);
    const result = await children.exec(tools.unshare, [
      '--net', '--mount', '--map-current-user', '--keep-caps',
      process.execPath, path.join(runDir, 'gate', 'isolated-run.mjs'), '--inside', planFile,
    ], { cwd: runDir });
    if (children.interrupted()) return 130;
    for (const [marker, stage] of [['setup-ok', 'o preparo do namespace'], ['isolated-ok', 'a conferência do isolamento']]) {
      if (!fs.existsSync(path.join(runDir, marker))) return refuse(`${stage} falhou:\n${why(result)}`);
    }
    return report(result, runDir, log, seconds);
  };
  let code;
  try {
    code = await attempt();
  } catch (error) {
    code = refuse(error.message);
  } finally {
    // Os sinais continuam tratados ate a pasta sumir.
    if (runDir) removeRun(runDir, log);
    children.release();
  }
  if (!children.interrupted()) return code;
  log('interrompido');
  return 130;
}

function must(bin, args) {
  const result = spawnSync(bin, args, { encoding: 'utf8' });
  if (result.status !== 0) {
    throw new Error(`${bin} ${args.join(' ')} falhou: ${result.error?.message ?? result.stderr.trim()}`);
  }
}

/** Dentro do namespace: monta, confere e roda a suite. Nunca apaga nada. */
async function inside(planFile) {
  const plan = JSON.parse(fs.readFileSync(planFile, 'utf8'));
  // Antes de qualquer montagem: no namespace do host, o tmpfs cairia sobre o HOME verdadeiro.
  if (!plan.hostMountNs || fs.readlinkSync('/proc/self/ns/mnt') === plan.hostMountNs) {
    console.error('sem um namespace de montagem próprio; nada foi montado');
    return 2;
  }
  const { runDir, realHome, mainRepo, nodePrefix, setpriv, ip, globs } = plan;
  const children = childRunner(true);
  const node = path.join(runDir, 'node', 'bin', 'node');
  const hostRepo = path.join(runDir, 'host-repo');
  const repo = path.join(runDir, 'repo');

  must(ip, ['link', 'set', 'lo', 'up']);
  fs.mkdirSync(path.join(runDir, 'node'));
  fs.mkdirSync(hostRepo);
  must('mount', ['--bind', '-o', 'ro', nodePrefix, path.join(runDir, 'node')]);
  must('mount', ['--bind', '-o', 'ro', mainRepo, hostRepo]);
  must('mount', ['-t', 'tmpfs', 'tmpfs', realHome]);
  fs.mkdirSync(mainRepo, { recursive: true });
  must('mount', ['--bind', '-o', 'ro', hostRepo, mainRepo]);
  // Fora do HOME, o tmpfs nao esconde a instalacao real do Node. Antes de cobrir gh e claude, que
  // este bind descobriria.
  if (!isInside(nodePrefix, realHome)) must('mount', ['--bind', '-o', 'ro', nodePrefix, nodePrefix]);
  for (const dir of coveredDirs()) {
    if (fs.existsSync(dir)) must('mount', ['-t', 'tmpfs', '-o', 'ro', 'tmpfs', dir]);
  }
  for (const socket of DOCKER_SOCKETS) {
    if (fs.existsSync(socket)) must('mount', ['--bind', '/dev/null', socket]);
  }
  for (const dir of mountedPath(runDir).split(':')) {
    for (const name of ['gh', 'claude']) {
      const target = path.join(dir, name);
      if (fs.existsSync(target)) must('mount', ['--bind', '/dev/null', target]);
    }
  }
  fs.writeFileSync(path.join(runDir, 'setup-ok'), '');

  const unprivileged = [
    '--inh-caps=-all', '--ambient-caps=-all', '--bounding-set=-all', 'env', '-i',
    `HOME=${runDir}/home`, `TMPDIR=${runDir}/tmp`, `PATH=${mountedPath(runDir)}`, 'LANG=C.UTF-8',
    `GIT_CONFIG_GLOBAL=${runDir}/gitconfig`, 'GIT_CONFIG_NOSYSTEM=1',
  ];
  const checked = await children.exec(
    setpriv, [...unprivileged, node, path.join(runDir, 'gate', 'isolated-run.mjs'), '--assert-isolated'],
    { cwd: repo, stdio: ['ignore', 2, 2] },
  );
  if (checked.code !== 0) return 2;
  fs.writeFileSync(path.join(runDir, 'isolated-ok'), '');

  const result = await children.exec(setpriv, [
    ...unprivileged, 'timeout', '--kill-after=10', String(TEST_TIMEOUT_S), node, '--test',
    `--test-reporter=${runDir}/gate/failures-reporter.mjs`, '--test-reporter-destination=stdout',
    `--test-reporter=${runDir}/gate/skips-reporter.mjs`, `--test-reporter-destination=${runDir}/skips.txt`,
    ...globs,
  ], { cwd: repo, stdio: ['ignore', 'inherit', 'inherit'] });
  if (result.signal) return 128 + os.constants.signals[result.signal];
  return result.code ?? 2;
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

async function main(argv) {
  if (argv[0] === '--inside') return inside(argv[1]);
  if (argv[0] === '--assert-isolated') {
    await assertIsolated();
    return 0;
  }
  return run({
    ...parseArgs(argv),
    unshare: process.env.GATE_UNSHARE || 'unshare',
    setpriv: process.env.GATE_SETPRIV || 'setpriv',
    ip: process.env.GATE_IP || 'ip',
    handleSignals: true,
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  try {
    process.exitCode = await main(process.argv.slice(2));
  } catch (error) {
    console.error(`portão isolado não rodou: ${error.message}`);
    process.exitCode = 2;
  }
}
