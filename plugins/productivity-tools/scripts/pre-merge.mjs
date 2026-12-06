#!/usr/bin/env node
// Pre-merge do modo Agent (E74): escolhe os gates pelo diff, confere as checagens do Workflow antes do
// merge e decide se a medida do branch vale para o merge. Nao roda gate: o orquestrador roda cada um pelo
// capture.mjs, um de cada vez. Cada subcomando imprime uma linha JSON {tool:"pre-merge",command,...}.
// Uso: node pre-merge.mjs gates --repo <wt> --base <alvo> --card <E> --gates <arquivo>
//        gates: [{name, cmd, paths?, replaces?}]. Sem paths o gate entra sempre; com paths (regex sobre o
//        caminho do repositorio), quando algum arquivo do diff casa; replaces de um gate escolhido tira o nomeado.
//        Cada gate roda assim: node capture.mjs run --nonce <nonce> --task <E>-gate-<name> --cwd <wt> --tests --brief --bash '<cmd>'
//      node pre-merge.mjs check --repo <wt> --base <alvo> --card <E> --gates <arquivo> --spec <spec.md> --plan <plan.md> --release-js <roadmap-release.js>
//        Confere o par vermelho e verde das tarefas test-first, o pacote de revisao, a test-integrity (programa lido
//        do literal TEST_INTEGRITY_DEFAULT do --release-js) e um gate verde da arvore atual de HEAD.
//      node pre-merge.mjs reuse --repo <repo> --merge <sha> --validated <sha> [--record-dir <dir>]
//        Sem a opcao, as arvores tem de ser iguais. Com --record-dir docs/plans/<segmento>/ (DEC-047) so
//        <dir>reviews.md e <dir>run.json podem diferir, cada um blob 100644 onde existir; --repo tem de estar
//        com HEAD em --merge e a worktree limpa. Imprime tambem merge, validated e ignored (os que diferem).
// Sai com 0 (ok), 1 (falta algo, em missing; no reuse, mande medir) ou 2 (uso errado).
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readDataBlock } from '../lib/data-block.mjs';
import { commandDigest } from '../lib/plan-digest.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const NAME_RE = /^[A-Za-z0-9._-]+$/;
const MAX_BUFFER = 256 * 1024 * 1024;
const FLAGS = {
  gates: ['repo', 'base', 'card', 'gates'],
  check: ['repo', 'base', 'card', 'gates', 'spec', 'plan', 'release-js'],
  reuse: ['repo', 'merge', 'validated'],
  'verify-and-integrate': ['repo', 'base', 'card', 'gates', 'spec', 'plan', 'release-js'],
};
const OPTIONAL = {
  reuse: ['record-dir'],
  'verify-and-integrate': ['record-dir', 'roadmap-dir', 'roadmap-cli', 'integrate-repo', 'dry-run'],
};
const usageOf = ([c, f]) => [c, ...f.map((n) => `--${n} <v>`), ...(OPTIONAL[c] ?? []).map((n) => `[--${n} <v>]`)].join(' ');
const USAGE = `uso: node pre-merge.mjs ${Object.entries(FLAGS).map(usageOf).join(' | ')}`;

class UsageError extends Error {}

const fwd = (p) => String(p).replace(/\\/g, '/');

function git(repo, ...args) {
  return execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8', maxBuffer: MAX_BUFFER, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
}

function resolveRef(repo, ref, kind) {
  try {
    return git(repo, 'rev-parse', '--verify', '--end-of-options', `${ref}^{${kind}}`).trim();
  } catch (e) {
    throw new UsageError(`ref não resolve em ${fwd(repo)}: ${ref} (${String(e.stderr || e.message).trim()})`);
  }
}

function parseArgs(argv) {
  const [command, ...rest] = argv;
  if (!Object.hasOwn(FLAGS, command ?? '')) throw new UsageError(USAGE);
  const opts = {};
  for (let i = 0; i < rest.length; i += 2) {
    const name = rest[i].startsWith('--') ? rest[i].slice(2) : null;
    if (!FLAGS[command].includes(name) && !OPTIONAL[command]?.includes(name)) throw new UsageError(`argumento desconhecido: ${rest[i]}. ${USAGE}`);
    if (i + 1 >= rest.length || rest[i + 1] === '') throw new UsageError(`${rest[i]} sem valor. ${USAGE}`);
    opts[name] = rest[i + 1];
  }
  const absent = FLAGS[command].filter((n) => opts[n] === undefined);
  if (absent.length) throw new UsageError(`falta --${absent.join(', --')}. ${USAGE}`);
  if (opts.card !== undefined && !NAME_RE.test(opts.card)) throw new UsageError('--card fora de ^[A-Za-z0-9._-]+$');
  return { command, opts };
}

function readGates(file) {
  let list;
  try {
    list = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    throw new UsageError(`arquivo de gates ilegível: ${fwd(file)} (${e.message})`);
  }
  if (!Array.isArray(list) || !list.length) throw new UsageError('o arquivo de gates deve ser uma lista não vazia');
  const seen = new Set();
  return list.map((g, i) => {
    const bad = (why) => { throw new UsageError(`gate ${i + 1} do arquivo de gates: ${why}`); };
    if (!g || typeof g !== 'object') bad('não é um objeto');
    if (typeof g.name !== 'string' || !NAME_RE.test(g.name)) bad('name fora de ^[A-Za-z0-9._-]+$');
    if (seen.has(g.name)) bad(`name repetido: ${g.name}`);
    seen.add(g.name);
    if (typeof g.cmd !== 'string' || !g.cmd.trim()) bad('cmd vazio');
    if (g.replaces !== undefined && typeof g.replaces !== 'string') bad('replaces não é string');
    if (g.paths === undefined) return { ...g, patterns: null };
    if (!Array.isArray(g.paths) || !g.paths.length) bad('paths não é uma lista não vazia');
    try {
      return { ...g, patterns: g.paths.map((p) => new RegExp(p)) };
    } catch (e) {
      return bad(`regex inválida em paths: ${e.message}`);
    }
  });
}

// Arvore de HEAD, arquivos do diff (commitado contra o alvo, mais o nao commitado) e os gates que ele pede.
// --no-renames: um arquivo movido conta pelo caminho velho e pelo novo.
function selectGates(opts) {
  const base = resolveRef(opts.repo, opts.base, 'commit');
  const tree = resolveRef(opts.repo, 'HEAD', 'tree');
  const names = (...range) => git(opts.repo, 'diff', '--name-only', '--no-renames', '-z', ...range, '--').split('\0').filter(Boolean);
  let changed;
  try {
    changed = [...new Set([...names(`${base}...HEAD`), ...names('HEAD')])].sort();
  } catch (e) {
    throw new UsageError(`git diff contra ${opts.base} falhou: ${String(e.stderr || e.message).trim()}`);
  }
  const picked = [];
  for (const g of readGates(opts.gates)) {
    if (!g.patterns) {
      picked.push({ ...g, why: 'sempre' });
      continue;
    }
    const hit = changed.find((f) => g.patterns.some((re) => re.test(f)));
    if (hit !== undefined) picked.push({ ...g, why: `o diff toca ${hit}` });
  }
  const replaced = new Set(picked.map((g) => g.replaces));
  const gates = picked.filter((g) => !replaced.has(g.name)).map(({ name, cmd, why }) => ({ name, cmd, why }));
  return { base, tree, nonce: `${opts.card}:${tree}`, changed, gates };
}

// Roda um script vizinho e devolve a ultima linha JSON dele; sem linha legivel, {error}.
function sibling(script, args) {
  const r = spawnSync(process.execPath, [path.join(HERE, script), ...args], { encoding: 'utf8', maxBuffer: MAX_BUFFER, windowsHide: true });
  const out = lastJson(r.stdout);
  if (out) return { code: r.status, out };
  return { code: r.status, out: { error: `${script} saiu com ${r.status}: ${String(r.stderr || r.error?.message || '').trim().slice(-2000)}` } };
}

function lastJson(text) {
  try {
    const value = JSON.parse(String(text ?? '').trim().split('\n').at(-1));
    return value && typeof value === 'object' ? value : null;
  } catch {
    return null;
  }
}

function loadPlan(opts, miss) {
  const r = spawnSync(process.execPath, [path.join(HERE, 'plan-tool.mjs'), 'emit', opts.plan, '--spec', opts.spec], { encoding: 'utf8', maxBuffer: MAX_BUFFER, windowsHide: true });
  const plan = r.status === 0 ? lastJson(r.stdout)?.plan : null;
  if (!plan) miss('pair', `o plan-tool não emitiu o plano, as tarefas test-first não foram conferidas: ${String(r.stderr || '').trim().slice(0, 2000)}`);
  return plan ?? null;
}

function checkPairs(opts, plan, miss) {
  return (plan?.tasks ?? []).filter((t) => t.testFirst === true).map((t) => {
    const task = `${opts.card}-T${t.n}`;
    const { out } = sibling('capture.mjs', ['pairs', '--nonce', `${opts.card}:pairs`, '--task', task, '--prefix', `${opts.card}:`, '--cwd', opts.repo]);
    const pair = out.pair === true;
    if (!pair) miss('pair', `sem par vermelho e verde na task ${task}${out.error ? `: ${out.error}` : ''}`);
    return { task, pair };
  });
}

function checkReview(opts, base, miss) {
  const gitDir = git(opts.repo, 'rev-parse', '--absolute-git-dir').trim();
  const dir = path.join(gitDir, 'pt-evidence', 'review');
  const paths = [];
  const committed = path.join(dir, `${opts.card}-premerge.diff`);
  const { out } = sibling('review-package.mjs', [opts.repo, base, 'HEAD', committed]);
  if (out.ok === true) paths.push(fwd(committed));
  else miss('review', `pacote de revisão não gerado: ${out.error}`);
  // O passo noCommit fica fora do intervalo: o revisor recebe o diff do worktree a parte.
  const dirty = git(opts.repo, 'diff', 'HEAD');
  if (dirty) {
    const worktree = path.join(dir, `${opts.card}-worktree.diff`);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(worktree, dirty);
    paths.push(fwd(worktree));
  }
  return paths;
}

function checkGates(opts, selection, miss) {
  return selection.gates.map((g) => {
    const task = `${opts.card}-gate-${g.name}`;
    const { out } = sibling('capture.mjs', ['line', '--nonce', selection.nonce, '--task', task, '--cwd', opts.repo]);
    let problem = null;
    if (out.error) problem = `sem linha gravada da árvore atual (${selection.tree}): ${out.error}`;
    else if (out.nonce !== selection.nonce) problem = 'a linha é de outra árvore';
    else if (out.cmdDigest !== commandDigest({ bash: g.cmd })) problem = `a linha é de outro comando, não de ${g.cmd}`;
    else if (out.exit !== 0) problem = `gate vermelho: exit ${out.exit}, saída em ${out.path}`;
    if (problem) miss('gate', `${g.name}: ${problem}`, { gate: g.name });
    return { name: g.name, ok: !problem, line: out.error ? null : out };
  });
}

// O programa de test-integrity tem uma fonte so: o literal do roadmap-release.js (DEC-015).
function measureIntegrity(opts, base) {
  const source = fs.readFileSync(opts['release-js'], 'utf8').replace(/\r\n/g, '\n');
  const literal = /^const TEST_INTEGRITY_DEFAULT = String\.raw`([^`]*)`/m.exec(source)?.[1];
  if (!literal) throw new Error('literal TEST_INTEGRITY_DEFAULT não encontrado no --release-js');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pre-merge-integrity-'));
  try {
    const program = path.join(dir, 'integrity.cjs');
    fs.writeFileSync(program, literal);
    const r = spawnSync(process.execPath, [program, base], { cwd: opts.repo, encoding: 'utf8', maxBuffer: MAX_BUFFER, windowsHide: true });
    const out = r.status === 0 ? lastJson(r.stdout) : null;
    if (!out || !Array.isArray(out.deletedTests) || !Number.isInteger(out.removedAsserts)) {
      throw new Error(`o programa saiu com ${r.status} sem saída legível: ${String(r.stderr || '').trim().slice(-2000)}`);
    }
    return out;
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// Remocao so passa declarada em removedTests e confirmada pelo test-extract em cada gate de testes gravado.
function confirmRemoved(opts, selection, plan, integrity, gates) {
  let spec = [];
  try {
    spec = readDataBlock(fs.readFileSync(opts.spec, 'utf8')).data?.removedTests ?? [];
  } catch (e) {
    return { why: `spec ilegível: ${e.message}` };
  }
  const declared = [...(Array.isArray(spec) ? spec : []), ...(plan?.removedTests ?? [])];
  if (!declared.length) return { why: 'sem removedTests declarados na spec nem no plano' };
  const uncovered = integrity.deletedTests.filter((f) => !declared.some((e) => e?.file === f));
  if (uncovered.length) return { why: `arquivo de teste apagado sem entrada em removedTests: ${uncovered.join(', ')}` };
  const testGates = gates.filter((g) => g.line?.extract && g.line.extract.format !== 'unknown');
  if (!testGates.length) return { why: 'nenhum gate de testes gravado para confirmar os removedTests' };
  let verified = 0;
  for (const g of testGates) {
    const { out } = sibling('test-extract.mjs', [
      'removed', '--nonce', selection.nonce, '--spec', opts.spec, '--plan', opts.plan, '--base', selection.base,
      '--cwd', opts.repo, '--output', g.line.path, '--sha', g.line.sha256, '--gate', g.name,
      ...(testGates.length === 1 ? ['--single-tests-gate'] : []),
    ]);
    if (out.error) return { why: `test-extract removed no gate ${g.name}: ${out.error}` };
    if (out.unverified?.length || out.unverifiedCut !== 0) {
      const list = (out.unverified ?? []).map((u) => `${u.file} "${u.name}": ${u.reason}`).join('; ');
      return { why: `removedTests não confirmados no gate ${g.name}: ${list || `${out.unverifiedCut} omitidos`}` };
    }
    verified += out.verified;
  }
  return verified > 0 ? { verified } : { why: 'o test-extract removed não confirmou nenhuma remoção' };
}

function checkIntegrity(opts, selection, plan, gates, miss) {
  let integrity;
  try {
    integrity = measureIntegrity(opts, selection.base);
  } catch (e) {
    miss('integrity', `a test-integrity não foi medida: ${e.message}`);
    return null;
  }
  // removedTests declara remocao, nao teste pulado: um skip acrescentado reprova sempre.
  if (integrity.skipsAdded > 0) miss('integrity', `testes pulados, só ou comentados acrescentados: ${integrity.skipsAdded}`);
  if (!integrity.deletedTests.length && integrity.removedAsserts === 0) return integrity;
  const { why, verified } = confirmRemoved(opts, selection, plan, integrity, gates);
  if (why) miss('integrity', `testes apagados: ${integrity.deletedTests.join(', ') || 'nenhum'}; asserções removidas: ${integrity.removedAsserts}; ${why}`);
  return { ...integrity, verified: verified ?? 0 };
}

function check(opts) {
  const selection = selectGates(opts);
  const missing = [];
  const miss = (piece, detail, extra = {}) => missing.push({ piece, ...extra, detail });
  const plan = loadPlan(opts, miss);
  const pairs = checkPairs(opts, plan, miss);
  const review = checkReview(opts, selection.base, miss);
  // O nonce e a arvore de HEAD: um gate que testa a worktree mediria conteudo que o merge nao leva.
  if (git(opts.repo, 'status', '--porcelain', '--untracked-files=all').trim()) {
    miss('gate', 'worktree com mudança não commitada: o gate mediu conteúdo fora da árvore de HEAD; commite ou descarte e rode os gates de novo');
  }
  const gates = checkGates(opts, selection, miss);
  const integrity = checkIntegrity(opts, selection, plan, gates, miss);
  const ok = missing.length === 0;
  return {
    code: ok ? 0 : 1,
    out: { ok, card: opts.card, tree: selection.tree, missing, pairs, review, integrity, gates: gates.map(({ name, ok: green }) => ({ name, ok: green })) },
  };
}

// Os dois arquivos de registro do card; --record-dir so vale escrito como docs/plans/<segmento>/.
function recordFiles(dir) {
  const segment = /^docs\/plans\/([^/\\]+)\/$/.exec(dir)?.[1];
  if (segment === undefined || segment === '.' || segment === '..') throw new UsageError(`--record-dir fora de docs/plans/<segmento>/: ${dir}`);
  return [`${dir}reviews.md`, `${dir}run.json`];
}

// Uma entrada "modo tipo objeto<TAB>caminho" por arquivo. latin1 guarda os bytes: dois nomes fora do UTF-8
// nao viram o mesmo texto.
function treeEntries(repo, commit) {
  const out = execFileSync('git', ['-C', repo, 'ls-tree', '-r', '-z', '--full-tree', commit], { encoding: 'latin1', maxBuffer: MAX_BUFFER, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  return out.split('\0').filter(Boolean).map((entry) => ({ entry, path: entry.slice(entry.indexOf('\t') + 1) }));
}

// DEC-047: as arvores conferem entrada por entrada fora dos dois arquivos de registro, e o checkout de repo
// e o do merge, limpo (a medida pos-merge conferiria os dois).
function reuseButRecords(repo, merge, validated, files) {
  const records = files.map((file) => ({ file, key: Buffer.from(file).toString('latin1') }));
  const sides = [merge, validated].map((commit) => treeEntries(repo, commit));
  const only = (entries, key) => entries.filter((e) => e.path === key).map((e) => e.entry);
  const others = (entries) => entries.filter((e) => !records.some((r) => r.key === e.path)).map((e) => e.entry).join('\0');
  const plain = records.every((r) => sides.every((entries) => only(entries, r.key).every((e) => e.startsWith('100644 blob '))));
  const ignored = records.filter((r) => only(sides[0], r.key).join('\0') !== only(sides[1], r.key).join('\0')).map((r) => r.file);
  const checkedOut = resolveRef(repo, 'HEAD', 'commit') === merge
    && git(repo, 'status', '--porcelain', '--untracked-files=all', '--ignore-submodules=none') === '';
  return { reuse: plain && checkedOut && others(sides[0]) === others(sides[1]), ignored };
}

// Compara os objetos de arvore, nao o diff: um merge-fix muda a arvore e manda medir.
function reuse(opts) {
  const dir = opts['record-dir'];
  const files = dir === undefined ? null : recordFiles(dir);
  if (!files) {
    const mergeTree = resolveRef(opts.repo, opts.merge, 'tree');
    const validatedTree = resolveRef(opts.repo, opts.validated, 'tree');
    const same = mergeTree === validatedTree;
    return { code: same ? 0 : 1, out: { reuse: same, mergeTree, validatedTree } };
  }
  const merge = resolveRef(opts.repo, opts.merge, 'commit');
  const validated = resolveRef(opts.repo, opts.validated, 'commit');
  const mergeTree = resolveRef(opts.repo, merge, 'tree');
  const validatedTree = resolveRef(opts.repo, validated, 'tree');
  const { reuse: same, ignored } = reuseButRecords(opts.repo, merge, validated, files);
  return { code: same ? 0 : 1, out: { reuse: same, merge, validated, mergeTree, validatedTree, ignored } };
}

function gatesCommand(opts) {
  const { tree, nonce, changed, gates } = selectGates(opts);
  return { code: 0, out: { tree, nonce, changed, gates } };
}

function isAncestor(repo, a, b) {
  try {
    git(repo, 'merge-base', '--is-ancestor', a, b);
    return true;
  } catch {
    return false;
  }
}

function gitCommonDir(dir) {
  try {
    const p = git(dir, 'rev-parse', '--path-format=absolute', '--git-common-dir').trim();
    try { return fs.realpathSync(p); } catch { return path.resolve(p); }
  } catch {
    return null;
  }
}

function runTrackerBrief(roadmapDir, roadmapCli) {
  const b = spawnSync(process.execPath, [roadmapCli, 'brief', roadmapDir, '--json'], { encoding: 'utf8', windowsHide: true });
  let parsed = null;
  try { parsed = JSON.parse(b.stdout || '{}'); } catch { parsed = null; }
  return { exit: b.status ?? 1, errors: parsed?.result?.checker?.errors ?? null };
}

function verifyAndIntegrate(opts) {
  const rawDry = opts['dry-run'];
  if (rawDry !== undefined && !['true', 'false', '1', '0'].includes(rawDry)) {
    throw new UsageError(`--dry-run deve ser true, false, 1 ou 0 (recebido: ${rawDry})`);
  }
  const dryRun = rawDry === undefined || rawDry === 'true' || rawDry === '1';
  if (!dryRun && !opts['integrate-repo']) {
    throw new UsageError('--integrate-repo é obrigatório quando --dry-run é false');
  }

  const chk = check(opts);
  if (chk.code !== 0) {
    return { code: 1, out: { ok: false, stage: 'check', dryRun, ...chk.out, integrated: false } };
  }

  if (dryRun) {
    let reuseOut = null;
    if (opts['integrate-repo']) {
      const integrateHead = resolveRef(opts['integrate-repo'], 'HEAD', 'commit');
      const dirty = git(opts['integrate-repo'], 'status', '--porcelain', '--untracked-files=all', '--ignore-submodules=none').trim();
      if (dirty) {
        return { code: 1, out: { ok: false, stage: 'integrate', dryRun: true, check: chk.out, integrated: false, error: 'integrate-repo com mudanças não commitadas' } };
      }
      const featureHead = resolveRef(opts.repo, 'HEAD', 'commit');
      if (opts['record-dir'] && isAncestor(opts['integrate-repo'], featureHead, integrateHead)) {
        reuseOut = reuse({ repo: opts['integrate-repo'], merge: integrateHead, validated: featureHead, 'record-dir': opts['record-dir'] }).out;
      }
    }
    let briefOut = null;
    if (opts['roadmap-dir'] && opts['roadmap-cli']) {
      briefOut = runTrackerBrief(opts['roadmap-dir'], opts['roadmap-cli']);
      if (briefOut.exit !== 0) {
        return { code: 1, out: { ok: false, stage: 'tracker-brief', dryRun: true, check: chk.out, ...(reuseOut ? { reuse: reuseOut } : {}), brief: briefOut, integrated: false } };
      }
    }
    return {
      code: 0,
      out: {
        ok: true,
        stage: 'verified',
        dryRun: true,
        check: chk.out,
        ...(reuseOut ? { reuse: reuseOut } : {}),
        ...(briefOut ? { brief: briefOut } : {}),
        integrated: false,
      },
    };
  }

  const integrateRepo = opts['integrate-repo'];
  const dirty = git(integrateRepo, 'status', '--porcelain', '--untracked-files=all', '--ignore-submodules=none').trim();
  if (dirty) {
    return { code: 1, out: { ok: false, stage: 'integrate', dryRun: false, check: chk.out, integrated: false, error: 'integrate-repo com mudanças não commitadas' } };
  }

  const featureHead = resolveRef(opts.repo, 'HEAD', 'commit');
  const targetBefore = resolveRef(integrateRepo, 'HEAD', 'commit');
  let hasFeature = false;
  try {
    git(integrateRepo, 'rev-parse', '--verify', '--quiet', `${featureHead}^{commit}`);
    hasFeature = true;
  } catch { hasFeature = false; }
  if (!hasFeature) {
    try {
      git(integrateRepo, 'fetch', '--no-tags', opts.repo, featureHead);
    } catch (e) {
      return { code: 1, out: { ok: false, stage: 'merge', dryRun: false, check: chk.out, integrated: false, error: `fetch falhou: ${String(e.stderr || e.message).trim()}` } };
    }
  }

  try {
    git(integrateRepo, 'merge', '--no-ff', featureHead, '-m', `merge: ${opts.card} in ${opts.base}`);
  } catch (e) {
    try { git(integrateRepo, 'merge', '--abort'); } catch { /* ignore */ }
    return { code: 1, out: { ok: false, stage: 'merge', dryRun: false, check: chk.out, integrated: false, error: String(e.stderr || e.message).trim() } };
  }

  const mergeCommit = resolveRef(integrateRepo, 'HEAD', 'commit');
  const reuseOut = reuse({
    repo: integrateRepo,
    merge: mergeCommit,
    validated: featureHead,
    ...(opts['record-dir'] ? { 'record-dir': opts['record-dir'] } : {}),
  }).out;
  if (reuseOut.reuse !== true) {
    git(integrateRepo, 'reset', '--hard', targetBefore);
    return { code: 1, out: { ok: false, stage: 'reuse', dryRun: false, check: chk.out, reuse: reuseOut, integrated: false } };
  }

  let briefOut = null;
  let trackerOut = null;
  if (opts['roadmap-dir'] && opts['roadmap-cli']) {
    briefOut = runTrackerBrief(opts['roadmap-dir'], opts['roadmap-cli']);
    if (briefOut.exit !== 0) {
      git(integrateRepo, 'reset', '--hard', targetBefore);
      return { code: 1, out: { ok: false, stage: 'tracker-brief', dryRun: false, check: chk.out, reuse: reuseOut, brief: briefOut, integrated: false } };
    }

    const rmCommon = gitCommonDir(opts['roadmap-dir']);
    const intCommon = gitCommonDir(integrateRepo);
    const sameRepo = Boolean(rmCommon && intCommon && rmCommon === intCommon);
    if (!sameRepo) {
      trackerOut = { skipped: true, reason: 'roadmap outside integrate-repo' };
    } else {
      let cfg;
      try {
        cfg = JSON.parse(fs.readFileSync(path.join(opts['roadmap-dir'], 'roadmap.config.json'), 'utf8'));
      } catch (e) {
        git(integrateRepo, 'reset', '--hard', targetBefore);
        return { code: 1, out: { ok: false, stage: 'tracker-update', dryRun: false, check: chk.out, reuse: reuseOut, brief: briefOut, tracker: { error: e.message }, integrated: false } };
      }
      const intBranch = git(integrateRepo, 'rev-parse', '--abbrev-ref', 'HEAD').trim();
      const onIntegration = Boolean(cfg.integrationBranch && (
        intBranch === cfg.integrationBranch
        || isAncestor(integrateRepo, mergeCommit, cfg.integrationBranch)
        || isAncestor(integrateRepo, mergeCommit, `origin/${cfg.integrationBranch}`)
      ));
      const onRelease = Boolean(cfg.releaseBranch && (
        intBranch === cfg.releaseBranch
        || isAncestor(integrateRepo, mergeCommit, cfg.releaseBranch)
      ));
      if (!onIntegration && !onRelease) {
        trackerOut = { skipped: true, reason: 'integrate-repo branch is not integrationBranch or releaseBranch' };
      } else {
        const stRes = spawnSync(process.execPath, [opts['roadmap-cli'], 'status', opts['roadmap-dir'], '--deliverable', opts.card, '--json'], { encoding: 'utf8', windowsHide: true });
        let stJson = null;
        try { stJson = JSON.parse(stRes.stdout || '{}'); } catch { stJson = null; }
        if ((stRes.status ?? 1) !== 0 || !stJson?.result?.panel?.[0]) {
          git(integrateRepo, 'reset', '--hard', targetBefore);
          return { code: 1, out: { ok: false, stage: 'tracker-update', dryRun: false, check: chk.out, reuse: reuseOut, brief: briefOut, tracker: { exit: stRes.status ?? 1, errors: stJson?.errors || stRes.stderr }, integrated: false } };
        }
        const segs = stJson.result.panel[0].segments || [];
        let piece = null;
        if (segs.length > 1) {
          piece = segs.find((s) => /^(code|c[oó]digo)$/i.test(s.label))?.label || segs.find((s) => s.label)?.label || null;
        } else if (segs.length === 1 && segs[0].label) {
          piece = segs[0].label;
        }
        const word = onIntegration
          ? (cfg.vocab?.integratedStatuses?.[0] || cfg.vocab?.deliverableStatuses?.[5] || 'integrated')
          : (cfg.vocab?.deliverableStatuses?.[4] || 'on-branch');
        const setArgs = [opts['roadmap-cli'], 'set-status', opts['roadmap-dir'], opts.card, word, ...(piece ? ['--piece', piece] : []), '--evidence', mergeCommit, '--json'];
        const setRes = spawnSync(process.execPath, setArgs, { encoding: 'utf8', windowsHide: true });
        let setJson = null;
        try { setJson = JSON.parse(setRes.stdout || '{}'); } catch { setJson = null; }
        if ((setRes.status ?? 1) !== 0) {
          git(integrateRepo, 'reset', '--hard', targetBefore);
          return { code: 1, out: { ok: false, stage: 'tracker-update', dryRun: false, check: chk.out, reuse: reuseOut, brief: briefOut, tracker: { exit: setRes.status ?? 1, word, piece, errors: setJson?.errors || setRes.stderr }, integrated: false } };
        }
        let recordedCommit = null;
        const relRm = path.relative(fs.realpathSync(integrateRepo), fs.realpathSync(opts['roadmap-dir']));
        if (!relRm.startsWith('..') && !path.isAbsolute(relRm)) {
          const rmTarget = relRm || '.';
          if (git(integrateRepo, 'status', '--porcelain', '--', rmTarget).trim()) {
            git(integrateRepo, 'add', '--', rmTarget);
            git(integrateRepo, 'commit', '-q', '-m', `docs: record ${opts.card}`);
            recordedCommit = resolveRef(integrateRepo, 'HEAD', 'commit');
          }
        }
        trackerOut = { exit: 0, word, ...(piece ? { piece } : {}), changed: setJson?.changed || [], ...(recordedCommit ? { recordedCommit } : {}) };
      }
    }
  }

  return {
    code: 0,
    out: {
      ok: true,
      stage: 'integrated',
      dryRun: false,
      check: chk.out,
      mergeCommit,
      reuse: reuseOut,
      ...(briefOut ? { brief: briefOut } : {}),
      ...(trackerOut ? { tracker: trackerOut } : {}),
      integrated: true,
    },
  };
}

const COMMANDS = { gates: gatesCommand, check, reuse, 'verify-and-integrate': verifyAndIntegrate };

export function runPreMerge(argv) {
  let command = argv[0] ?? null;
  if (argv.includes('--help') || argv.includes('-h')) {
    const schema = {
      tool: 'pre-merge',
      commands: Object.entries(FLAGS).map(([name, required]) => ({ name, required, optional: OPTIONAL[name] ?? [] })),
      flags: ['--repo', '--base', '--card', '--gates', '--spec', '--plan', '--release-js', '--merge', '--validated', '--record-dir', '--roadmap-dir', '--roadmap-cli', '--integrate-repo', '--dry-run', '--help'],
    };
    return { code: 0, line: argv.includes('--json') ? JSON.stringify(schema) : USAGE };
  }
  try {
    const parsed = parseArgs(argv);
    command = parsed.command;
    const { code, out } = COMMANDS[command](parsed.opts);
    return { code, line: JSON.stringify({ tool: 'pre-merge', command, ...out }) };
  } catch (e) {
    if (!(e instanceof UsageError)) throw e;
    return { code: 2, line: JSON.stringify({ tool: 'pre-merge', command, error: e.message }) };
  }
}

function isMain() {
  try {
    return fileURLToPath(import.meta.url) === fs.realpathSync(process.argv[1] ?? '');
  } catch {
    return false;
  }
}

if (isMain()) {
  const { code, line } = runPreMerge(process.argv.slice(2));
  process.stdout.write(`${line}\n`);
  process.exitCode = code;
}
