#!/usr/bin/env node
// Roda um comando, grava stdout e stderr em <git-dir>/pt-evidence/<task>/ e imprime uma linha JSON
// assinada (bytes, sha256, linhas, cauda, extrato do node:test ou do vitest) que um agente copia literal.
// O comando roda com NO_COLOR=1 e FORCE_COLOR=0; cauda e extrato saem sem ANSI; stdout.txt, stderr.txt, bytes, sha256 e lines sao os bytes brutos.
// Uso: node capture.mjs run --nonce <n> --task <id> [--cwd <dir>] [--tests] [--brief] (-- <programa> [args...] | --bash "<string>")
//        --brief: a linha impressa omite tail e tailCut (com --tests, failedNames e cortado como sem --brief, com tail vazio); o digest assina o objeto impresso. cmdDigest nao depende dos flags.
//        Grava tambem <seq>-line.json, a linha assinada identica a impressa, ao lado de <seq>-stdout.txt.
//        A linha traz treeHash (hash da arvore de trabalho, igual antes e depois do comando; null se mudou ou nao deu para ler) e durationMs (so o comando).
//        [--wait-max <s>] [--total-max <s>]: espera em fatias. --wait-max (1 a 280) lanca um trabalhador destacado, que roda o comando
//        e grava pt-evidence/<task>/job-<id>/ (job.json, result.json). Terminado dentro do limite: a mesma linha assinada, com o exit do
//        comando. Senao: {tool,command:'run',nonce,task,id,running:true,waitedMs,error} sem digest, nunca gravado como <seq>-line.json,
//        e exit 3. --total-max (1 a 86400, padrao 3600) e o prazo total do trabalho. No win32, com PT_CAPTURE_DETACH=0 ou sem
//        /proc/self/stat legivel, --wait-max e aceito e ignorado: o run bloqueia como sem ele.
//        Prazo total: vencido, o trabalhador envia SIGTERM ao grupo do comando (SIGKILL 5 s depois) e nao assina linha. Colhido o
//        lider do comando, ele so sinaliza o grupo enquanto o ve vivo desde a colheita (no maximo a cada 100 ms) e nunca depois
//        de ve-lo vazio; no prazo grava o state e sai, mesmo com um descendente de fora do grupo segurando os pipes. Se o
//        trabalhador se perdeu (sumiu, zumbi ou outro inicio) ou o prazo passou ha 10 s, quem espera encerra os grupos gravados em
//        job.json, so com a identidade conferida em /proc (existe, lidera o grupo, mesmo inicio); com um trabalhador vivo que nao
//        confere, nem o comando e sinalizado. Estados: running (envelope acima), killed (encerrado) e lost (identidade nao
//        confirmada: nada e sinalizado ao processo); killed e lost saem 4 com {tool,command,nonce,task,id,error} sem digest.
//      node capture.mjs wait --id <id> --nonce <n> --task <t> [--cwd <dir>] [--wait-max <s>]
//        Continua a espera de um trabalho (--wait-max de 1 a 280, padrao 240). Terminado: imprime a linha gravada, depois de conferir
//        digest, nonce, task e cmdDigest, e sai com o exit do comando (repetir imprime de novo). Ainda rodando: o envelope acima, com
//        command:'wait', exit 3. Id desconhecido, nonce ou task que nao conferem ou resultado invalido: {tool,command:'wait',nonce,task,id,error}, exit 1.
//      node capture.mjs line --nonce <n> --task <id> [--cwd <dir>]
//        Reimprime em forma brief a linha gravada, sem rodar comando: le os *-line.json de pt-evidence/<task>, descarta os que nao parseiam,
//        de digest errado ou com outro nonce, e do de maior seq imprime o objeto sem digest, tail e tailCut, assinado de novo (exit 0).
//        Sem linha valida (ou pasta inexistente): {tool,command:'line',nonce,task,error} sem digest (exit 1).
//      node capture.mjs pairs --nonce <n> --task <id> --prefix <prefixo de nonce> [--cwd <dir>]
//        Le os *-line.json de pt-evidence/<task> em ordem de seq, descarta os que nao parseiam, de digest errado ou com nonce fora do prefixo,
//        e imprime {tool,command:'pairs',nonce,task,runs,pair,red,green,cmdDigest,digest} (exit 0). pair: um exit != 0 seguido (seq maior) de um
//        exit 0 com o mesmo cmdDigest; red/green/cmdDigest sao da primeira dupla (ou null). Pasta inexistente: runs 0, pair false.
//      node capture.mjs slice --nonce <n> --path <arquivo em pt-evidence> [--cwd <dir>] --sha <prefixo sha256> --slice <k>
//        --sha: prefixo hexadecimal minusculo do sha256 do arquivo, de 12 a 64 caracteres (a saida traz o total.sha256 completo).
//      node capture.mjs prune (--task-prefix <p> | --older-than <dias>) [--nonce <n>] [--cwd <dir>]
//        (os <seq>-line.json saem junto com a pasta da task ou, na varredura de 14 dias, como qualquer arquivo velho)
//        --task-prefix: apaga as pastas <p><resto> de pt-evidence e os arquivos <p><resto> de pt-evidence/review/ (resto sem hifen,
//        ex.: final.txt, worktree.diff; subpastas de review/ nunca) e varre o que tem mais de 14 dias. No win32 o prefixo ignora a caixa.
//        Apaga pela mesma regra os arquivos de <raiz da árvore de trabalho>/.pt-review/ (o .gitignore fica; sem varredura por idade);
//        os nomes entram em removedReview junto dos de review/. review/ ou .pt-review/ que seja link fica intocada, e a
//        varredura por idade nao segue nem apaga link abaixo da raiz de pt-evidence.
//        Antes de apagar uma pasta encerra os trabalhos vivos dela (job-<id> sem result.json), mesmo antes do prazo, com a mesma
//        conferencia de identidade. O run, com ou sem --wait-max, encerra os trabalhos vencidos de todas as pastas (fora do win32),
//        sem mudar a linha nem o exit dele.
//        Saida: {tool,command:'prune',[nonce],removed:[pastas],removedReview:[arquivos],swept:[caminhos relativos a pt-evidence
//        dos arquivos apagados pela varredura de 14 dias],digest}. Se a linha passar de MAX_COPY_BYTES corta swept (depois removedReview e
//        removed, se ainda assim passar), mantem as primeiras entradas em ordem e acrescenta sweptCut:<n omitidos> (removedReviewCut, removedCut).
//        --older-than: so a varredura, com corte em agora - <dias> (inteiro >= 0; 0 apaga tudo com mtime anterior a agora).
//        Com o mesmo corte apaga os arquivos antigos diretos de <raiz da árvore de trabalho>/.pt-review/, so quando ela e uma
//        pasta de verdade (nao link) com .gitignore comum de conteudo `*`; nunca o .gitignore, link ou subpasta.
//        Saida: {tool,command:'prune',[nonce],olderThan,removed:[caminhos relativos a pt-evidence],[removedReview:[nomes], so quando
//        algo saiu de .pt-review/],digest}; se passar de MAX_COPY_BYTES corta removed (depois removedReview, se ainda assim passar) e
//        acrescenta removedCut:<n omitidos> (removedReviewCut). Os dois juntos ou nenhum: exit 2.
//        --nonce (opcional, ^[A-Za-z0-9:._@-]{1,160}$): entra no objeto assinado, para que uma linha antiga copiada nao passe pelo digest.
//      node capture.mjs list [--nonce <n>] [--cwd <dir>]
//        Saida: {tool,command:'list',[nonce],tasks:[{name,files,bytes,newest}],digest}, uma entrada por pasta de pt-evidence (review/ inclusa),
//        mais recentes primeiro; se passar de MAX_COPY_BYTES corta tasks e acrescenta cut:<n omitidas>.
// No win32, nome simples depois de -- sai do PATH e do PATHEXT (.com .exe .bat .cmd, sem a pasta atual); shim .bat/.cmd roda
// pelo cmd.exe com cada argumento entre aspas (o que nao da para escapar e recusado) e a saida 9009 vira erro de uso.
// Sai com o exit do comando; sai com 2 e imprime {"tool":"capture","error":...} se o uso ou o ambiente estiver errado.
// Com --wait-max e no wait, sai 3 enquanto o trabalho segue rodando e 4 quando ele foi encerrado ou dado por perdido.
import { createHash, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { MAX_COPY_BYTES, SLICE_BYTES, utf8Length, commandDigest, canon, fnv1a, sliceEnvelopes } from '../lib/plan-digest.mjs';
import { extractTests, stripAnsi } from './test-extract.mjs';

const MAX_BUFFER = 512 * 1024 * 1024;
const KEEP_MS = 14 * 24 * 3600 * 1000;
const TAIL_LINES = 40;
const TASK_RE = /^[A-Za-z0-9._-]+$/;
const NONCE_RE = /^[A-Za-z0-9:._@-]{1,160}$/;
const WAIT_MAX = 280;
const WAIT_DEFAULT = 240;
const TOTAL_MAX = 86400;
const TOTAL_DEFAULT = 3600;
const POLL_MS = 250;
const GRACE_MS = 10000; // folga do trabalhador: para se gravar depois do lancamento e para agir depois do prazo
const KILL_MS = 5000; // do SIGTERM ao SIGKILL no prazo
const GONE_MS = 2000; // espera pelo fim de quem recebeu SIGKILL
const ENDED = {
  deadline: 'total deadline expired: process killed',
  gone: 'worker gone: process killed; run again without --wait-max',
  lost: 'process identity not confirmed: nothing signalled to it; run again without --wait-max',
};
const ID_RE = /^[0-9a-f]{12}$/;
const SELF = fileURLToPath(import.meta.url);
const USAGE = 'uso: node capture.mjs run --nonce <n> --task <id> [--cwd <dir>] [--tests] [--brief] [--wait-max <s>] [--total-max <s>] (-- <programa> [args...] | --bash "<string>")';
const WAIT_USAGE = 'uso: node capture.mjs wait --id <id> --nonce <n> --task <t> [--cwd <dir>] [--wait-max <s>]';
const PAIRS_USAGE = 'uso: node capture.mjs pairs --nonce <n> --task <id> --prefix <prefixo de nonce> [--cwd <dir>]';
const LINE_USAGE = 'uso: node capture.mjs line --nonce <n> --task <id> [--cwd <dir>]';
const PRUNE_USAGE = 'uso: node capture.mjs prune (--task-prefix <p> | --older-than <dias>) [--nonce <n>] [--cwd <dir>] (exatamente um dos dois)';

class UsageError extends Error {}

const fwd = (p) => String(p).replace(/\\/g, '/');
const sha256Of = (buf) => createHash('sha256').update(buf).digest('hex');

function countLines(buf) {
  if (buf.length === 0) return 0;
  let n = 0;
  for (let i = 0; i < buf.length; i++) if (buf[i] === 10) n++;
  return n + (buf[buf.length - 1] === 10 ? 0 : 1);
}

// Segundos de --wait-max e --total-max: so digitos, de 1 a max.
function seconds(flag, raw, max, usage) {
  const n = /^\d+$/.test(raw) ? Number(raw) : 0;
  if (n < 1 || n > max) throw new UsageError(`${flag} deve ser um inteiro de 1 a ${max} (segundos). ${usage}`);
  return n;
}

function parseArgs(argv) {
  if (argv[0] !== 'run') throw new UsageError(`${USAGE}; ou wait, line, slice, pairs, prune, list (ver o cabeçalho de capture.mjs)`);
  const opts = { nonce: null, task: null, cwd: null, tests: false, brief: false, program: null, bash: null, waitMax: null, totalMax: TOTAL_DEFAULT };
  let i = 1;
  const value = (flag) => {
    if (i + 1 >= argv.length) throw new UsageError(`${flag} sem valor. ${USAGE}`);
    return argv[++i];
  };
  for (; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--') { opts.program = argv.slice(i + 1); break; }
    if (a === '--nonce') opts.nonce = value(a);
    else if (a === '--task') opts.task = value(a);
    else if (a === '--cwd') opts.cwd = value(a);
    else if (a === '--tests') opts.tests = true;
    else if (a === '--brief') opts.brief = true;
    else if (a === '--bash') opts.bash = value(a);
    else if (a === '--wait-max') opts.waitMax = seconds(a, value(a), WAIT_MAX, USAGE);
    else if (a === '--total-max') opts.totalMax = seconds(a, value(a), TOTAL_MAX, USAGE);
    else throw new UsageError(`argumento desconhecido: ${a}. ${USAGE}`);
  }
  return opts;
}

function parseFlags(argv, spec) {
  const opts = {};
  for (let i = 1; i < argv.length; i++) {
    const a = argv[i];
    const key = spec[a];
    if (!key) throw new UsageError(`argumento desconhecido: ${a}`);
    if (i + 1 >= argv.length) throw new UsageError(`${a} sem valor`);
    opts[key] = argv[++i];
  }
  return opts;
}

function gitDirOrThrow(cwdOpt) {
  const cwd = path.resolve(cwdOpt ?? globalThis.process.cwd());
  const gitDir = gitOut(['-C', cwd, 'rev-parse', '--absolute-git-dir']);
  if (!gitDir) throw new UsageError(`${fwd(cwd)} não está dentro de um repositório git (git rev-parse --absolute-git-dir falhou)`);
  return { cwd, gitDir };
}

const MSYS_MSG = 'caminho no estilo msys (/tmp/...) não é aceito no Windows; use C:/...';
const isMsys = (p) => /^\/(?![/\\])/.test(p);

// Os <seq>-line.json de dir em ordem de seq, sem os que nao parseiam, nao sao linha do capture ou tem digest errado.
function savedLines(dir) {
  let names = [];
  try { names = fs.readdirSync(dir); } catch { /* sem pasta */ }
  const valid = [];
  for (const name of names.filter((n) => /^\d{4,}-line\.json$/.test(n)).sort((a, b) => parseInt(a, 10) - parseInt(b, 10))) {
    let line;
    try { line = JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8')); } catch { continue; }
    if (!line || typeof line !== 'object' || Array.isArray(line) || line.tool !== 'capture') continue;
    if (!digestOk(line)) continue;
    valid.push(line);
  }
  return valid;
}

function digestOk(line) {
  const { digest, ...rest } = line;
  return digest === fnv1a(JSON.stringify(canon(rest)));
}

function runLine(argv, platform) {
  const o = parseFlags(argv, { '--nonce': 'nonce', '--task': 'task', '--cwd': 'cwd' });
  if (o.nonce === undefined || !NONCE_RE.test(o.nonce)) throw new UsageError('--nonce ausente ou fora de ^[A-Za-z0-9:._@-]{1,160}$');
  if (o.task === undefined || !TASK_RE.test(o.task)) throw new UsageError(`--task ausente ou fora de ^[A-Za-z0-9._-]+$ (sem barras). ${LINE_USAGE}`);
  if (platform === 'win32' && o.cwd !== undefined && isMsys(o.cwd)) throw new UsageError(MSYS_MSG);
  const { gitDir } = gitDirOrThrow(o.cwd);
  const found = savedLines(path.join(gitDir, 'pt-evidence', o.task)).filter((l) => l.nonce === o.nonce).at(-1);
  if (!found) {
    return { code: 1, line: JSON.stringify({ tool: 'capture', command: 'line', nonce: o.nonce, task: o.task, error: `no signed line with this nonce in pt-evidence/${o.task}` }) };
  }
  const { digest, tail, tailCut, ...brief } = found;
  return { code: 0, line: JSON.stringify(sign(brief)) };
}

function runPairs(argv, platform) {
  const o = parseFlags(argv, { '--nonce': 'nonce', '--task': 'task', '--prefix': 'prefix', '--cwd': 'cwd' });
  if (o.nonce === undefined || !NONCE_RE.test(o.nonce)) throw new UsageError('--nonce ausente ou fora de ^[A-Za-z0-9:._@-]{1,160}$');
  if (o.task === undefined || !TASK_RE.test(o.task)) throw new UsageError(`--task ausente ou fora de ^[A-Za-z0-9._-]+$ (sem barras). ${PAIRS_USAGE}`);
  if (o.prefix === undefined || o.prefix === '') throw new UsageError(`--prefix ausente. ${PAIRS_USAGE}`);
  if (platform === 'win32' && o.cwd !== undefined && isMsys(o.cwd)) throw new UsageError(MSYS_MSG);
  const { gitDir } = gitDirOrThrow(o.cwd);
  const valid = savedLines(path.join(gitDir, 'pt-evidence', o.task))
    .filter((l) => typeof l.nonce === 'string' && l.nonce.startsWith(o.prefix));
  let red = null;
  let green = null;
  for (let i = 0; i < valid.length && green === null; i++) {
    if (valid[i].exit === 0) continue;
    const g = valid.slice(i + 1).find((l) => l.exit === 0 && l.cmdDigest === valid[i].cmdDigest);
    if (g) { red = valid[i]; green = g; }
  }
  const line = sign({
    tool: 'capture', command: 'pairs', nonce: o.nonce, task: o.task, runs: valid.length, pair: green !== null,
    red: red ? red.nonce : null, green: green ? green.nonce : null, cmdDigest: red ? red.cmdDigest : null,
  });
  return { code: 0, line: JSON.stringify(line) };
}

function runSlice(argv, platform) {
  const o = parseFlags(argv, { '--nonce': 'nonce', '--path': 'path', '--cwd': 'cwd', '--sha': 'sha', '--slice': 'slice' });
  if (o.nonce === undefined || !NONCE_RE.test(o.nonce)) throw new UsageError('--nonce ausente ou fora de ^[A-Za-z0-9:._@-]{1,160}$');
  if (o.path === undefined) throw new UsageError('--path ausente');
  if (platform === 'win32' && (isMsys(o.path) || (o.cwd !== undefined && isMsys(o.cwd)))) throw new UsageError(MSYS_MSG);
  if (o.sha === undefined || !/^[0-9a-f]{12,64}$/.test(o.sha)) throw new UsageError('--sha ausente ou não é um prefixo sha256 hexadecimal minúsculo de 12 a 64 caracteres');
  if (o.slice === undefined || !/^\d+$/.test(o.slice)) throw new UsageError('--slice ausente ou não é um inteiro >= 0');
  const { cwd, gitDir } = gitDirOrThrow(o.cwd);
  const root = path.join(gitDir, 'pt-evidence');
  const file = path.resolve(cwd, o.path);
  let realFile;
  let realRoot;
  try {
    realRoot = fs.realpathSync(root);
    realFile = fs.realpathSync(file);
  } catch {
    throw new UsageError(`arquivo não encontrado em ${fwd(root)}: ${fwd(o.path)}`);
  }
  const rel = path.relative(realRoot, realFile);
  if (rel === '' || rel.startsWith('..') || path.isAbsolute(rel)) throw new UsageError(`--path fora de ${fwd(root)}/`);
  const buf = fs.readFileSync(realFile);
  if (!sha256Of(buf).startsWith(o.sha)) return { code: 1, line: JSON.stringify({ tool: 'capture', error: 'o sha256 do arquivo não confere com --sha' }) };
  const envs = sliceEnvelopes({ tool: 'capture', command: 'slice', nonce: o.nonce }, buf.toString('utf8'));
  const k = Number(o.slice);
  if (k >= envs.length) throw new UsageError(`--slice ${k} fora do intervalo 0..${envs.length - 1}`);
  return { code: 0, line: JSON.stringify(envs[k]) };
}

// Only prefix + a suffix without hyphen is ours: the prefix `api-` must not reach `api-v2-T1` of another plan.
const SUFFIX_RE = /^[A-Za-z0-9._]+$/;

function checkOptionalNonce(nonce) {
  if (nonce !== undefined && !NONCE_RE.test(nonce)) throw new UsageError('--nonce fora de ^[A-Za-z0-9:._@-]{1,160}$');
}

const withNonce = (o) => (o.nonce === undefined ? {} : { nonce: o.nonce });

function runPrune(argv, platform, { now, procRoot }) {
  const o = parseFlags(argv, { '--task-prefix': 'prefix', '--older-than': 'older', '--nonce': 'nonce', '--cwd': 'cwd' });
  checkOptionalNonce(o.nonce);
  if ((o.prefix === undefined) === (o.older === undefined)) throw new UsageError(`informe --task-prefix ou --older-than, só um dos dois. ${PRUNE_USAGE}`);
  if (platform === 'win32' && o.cwd !== undefined && isMsys(o.cwd)) throw new UsageError(MSYS_MSG);
  if (o.older !== undefined && !/^\d{1,6}$/.test(o.older)) throw new UsageError('--older-than não é um inteiro >= 0 (dias)');
  if (o.prefix !== undefined) {
    if (!TASK_RE.test(o.prefix)) throw new UsageError('--task-prefix ausente ou fora de ^[A-Za-z0-9._-]+$ (sem barras)');
    if (o.prefix === '.' || o.prefix === '..') throw new UsageError('--task-prefix inválido');
  }
  const { cwd, gitDir } = gitDirOrThrow(o.cwd);
  const root = path.join(gitDir, 'pt-evidence');
  const cutoff = now() - KEEP_MS;
  if (o.older !== undefined) {
    const days = Number(o.older);
    const before = now() - days * 24 * 3600 * 1000;
    const removed = [];
    sweep(root, before, true, removed, '');
    removed.sort();
    const top = gitOut(['-C', cwd, 'rev-parse', '--show-toplevel']); // null sem árvore de trabalho
    const review = top ? sweepReview(path.join(top, '.pt-review'), before, platform) : [];
    const total = { removed: removed.length, removedReview: review.length };
    const keep = { ...total };
    // removedReview so aparece quando algo saiu de .pt-review/: sem isso a linha e a de sempre.
    const make = () => sign({
      tool: 'capture', command: 'prune', ...withNonce(o), olderThan: days,
      removed: removed.slice(0, keep.removed), ...(keep.removed < total.removed ? { removedCut: total.removed - keep.removed } : {}),
      ...(total.removedReview ? { removedReview: review.slice(0, keep.removedReview) } : {}),
      ...(keep.removedReview < total.removedReview ? { removedReviewCut: total.removedReview - keep.removedReview } : {}),
    });
    // Corta primeiro removed; removedReview so se a linha ainda passar.
    for (const key of ['removed', 'removedReview']) {
      keep[key] = fitCount((k) => { keep[key] = k; return make(); }, total[key]);
      if (utf8Length(JSON.stringify(make())) <= MAX_COPY_BYTES) break;
    }
    return { code: 0, line: JSON.stringify(make()) };
  }
  const norm = platform === 'win32' ? (x) => x.toLowerCase() : (x) => x;
  const mine = (name) => norm(name).startsWith(norm(o.prefix)) && SUFFIX_RE.test(name.slice(o.prefix.length));
  const list = (dir) => { try { return fs.readdirSync(dir, { withFileTypes: true }); } catch { return []; } };
  const removed = list(root).filter((d) => d.isDirectory() && mine(d.name)).map((d) => d.name).sort();
  for (const name of removed) {
    endJobs(path.join(root, name), { now, procRoot });
    fs.rmSync(path.join(root, name), { recursive: true, force: true });
  }
  const top = gitOut(['-C', cwd, 'rev-parse', '--show-toplevel']); // null sem árvore de trabalho
  const removedReview = [];
  for (const dir of [path.join(root, 'review'), ...(top ? [path.join(top, '.pt-review')] : [])]) {
    // So uma pasta de verdade: uma pasta de revisao que e link (ou juncao) levaria a remocao para fora.
    let real = false;
    try { real = fs.lstatSync(dir).isDirectory(); } catch { /* sem pasta */ }
    for (const d of real ? list(dir) : []) {
      if (!d.isFile() || d.name === '.gitignore' || !mine(d.name)) continue;
      fs.rmSync(path.join(dir, d.name), { force: true });
      removedReview.push(d.name);
    }
  }
  removedReview.sort();
  const swept = [];
  sweep(root, cutoff, true, swept);
  swept.sort();
  // Corta primeiro swept (o que cresce sem limite); so se mesmo sem ele passar do limite corta removedReview e removed.
  const keep = { swept: swept.length, removedReview: removedReview.length, removed: removed.length };
  const make = () => sign({
    tool: 'capture', command: 'prune', ...withNonce(o),
    removed: removed.slice(0, keep.removed), ...(keep.removed < removed.length ? { removedCut: removed.length - keep.removed } : {}),
    removedReview: removedReview.slice(0, keep.removedReview), ...(keep.removedReview < removedReview.length ? { removedReviewCut: removedReview.length - keep.removedReview } : {}),
    swept: swept.slice(0, keep.swept), ...(keep.swept < swept.length ? { sweptCut: swept.length - keep.swept } : {}),
  });
  const total = { swept: swept.length, removedReview: removedReview.length, removed: removed.length };
  for (const key of ['swept', 'removedReview', 'removed']) {
    keep[key] = fitCount((k) => { keep[key] = k; return make(); }, total[key]);
    if (utf8Length(JSON.stringify(make())) <= MAX_COPY_BYTES) break;
  }
  return { code: 0, line: JSON.stringify(make()) };
}

function walkStats(dir) {
  let files = 0;
  let bytes = 0;
  let newest = 0;
  const visit = (d) => {
    let names;
    try { names = fs.readdirSync(d); } catch { return; }
    for (const n of names) {
      const p = path.join(d, n);
      let st;
      try { st = fs.statSync(p); } catch { continue; }
      if (st.isDirectory()) visit(p);
      else { files++; bytes += st.size; newest = Math.max(newest, st.mtimeMs); }
    }
  };
  visit(dir);
  if (files === 0) { try { newest = fs.statSync(dir).mtimeMs; } catch { /* segue */ } }
  return { files, bytes, newest };
}

function runList(argv, platform) {
  const o = parseFlags(argv, { '--nonce': 'nonce', '--cwd': 'cwd' });
  checkOptionalNonce(o.nonce);
  if (platform === 'win32' && o.cwd !== undefined && isMsys(o.cwd)) throw new UsageError(MSYS_MSG);
  const { gitDir } = gitDirOrThrow(o.cwd);
  const root = path.join(gitDir, 'pt-evidence');
  let dirs = [];
  try { dirs = fs.readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory()); } catch { /* sem pasta */ }
  const all = dirs.map((d) => ({ name: d.name, ...walkStats(path.join(root, d.name)) }))
    .sort((a, b) => b.newest - a.newest || (a.name < b.name ? -1 : 1))
    .map((t) => ({ name: t.name, files: t.files, bytes: t.bytes, newest: new Date(t.newest).toISOString() }));
  const make = (k) => sign({ tool: 'capture', command: 'list', ...withNonce(o), tasks: all.slice(0, k), ...(k < all.length ? { cut: all.length - k } : {}) });
  return { code: 0, line: JSON.stringify(make(fitCount(make, all.length))) };
}

// Maior k em [0, n] tal que a linha de make(k) cabe em MAX_COPY_BYTES (make(k) mantem as k primeiras entradas e assina).
function fitCount(make, n) {
  let lo = 0;
  let hi = n;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (utf8Length(JSON.stringify(make(mid))) <= MAX_COPY_BYTES) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

function validate(opts, platform) {
  if (opts.nonce === null || !NONCE_RE.test(opts.nonce)) throw new UsageError('--nonce ausente ou fora de ^[A-Za-z0-9:._@-]{1,160}$');
  if (opts.task === null || !TASK_RE.test(opts.task)) throw new UsageError('--task ausente ou fora de ^[A-Za-z0-9._-]+$ (sem barras)');
  if (platform === 'win32' && opts.cwd !== null && /^\/(?![/\\])/.test(opts.cwd)) {
    throw new UsageError('caminho no estilo msys (/tmp/...) não é aceito no Windows; use C:/...');
  }
  const hasProgram = opts.program !== null && opts.program.length > 0;
  if (hasProgram === (opts.bash !== null)) throw new UsageError(`informe um comando: -- <programa> [args...] ou --bash "<string>". ${USAGE}`);
}

function gitOut(args) {
  const r = spawnSync('git', args, { encoding: 'utf8', windowsHide: true });
  return r.error || r.status !== 0 ? null : r.stdout.trim();
}

// Hash da arvore de trabalho (rastreados e nao ignorados) por um indice temporario copiado do real, que fica intocado.
// Qualquer falha devolve null: a captura nunca deixa de sair por causa do hash.
function treeHashOf(cwd, env) {
  let scratch = null;
  try {
    const git = (args, extra = {}) => {
      const r = spawnSync('git', args, { cwd, env: { ...env, ...extra }, encoding: 'utf8', maxBuffer: MAX_BUFFER, windowsHide: true });
      if (r.error || r.status !== 0) throw new Error(`git ${args[0]}`);
      return r.stdout.trim();
    };
    const real = path.resolve(cwd, git(['rev-parse', '--git-path', 'index']));
    scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'capture-index-'));
    const index = path.join(scratch, 'index');
    if (fs.existsSync(real)) {
      // A copia reaproveita o cache de stat. A data recuada impede que o git tome por limpo um
      // arquivo alterado no mesmo instante em que o indice real foi gravado.
      fs.copyFileSync(real, index);
      const seconds = Math.floor(fs.statSync(real).mtimeMs / 1000) - 1;
      fs.utimesSync(index, seconds, seconds);
    }
    git(['add', '-A'], { GIT_INDEX_FILE: index });
    return git(['write-tree'], { GIT_INDEX_FILE: index });
  } catch {
    return null;
  } finally {
    try { if (scratch) fs.rmSync(scratch, { recursive: true, force: true }); } catch { /* segue */ }
  }
}

function findBash(platform, env) {
  if (env.PT_BASH) return env.PT_BASH;
  if (platform !== 'win32') return 'bash';
  const exec = gitOut(['--exec-path']);
  if (!exec) throw new UsageError('Git Bash não encontrado: git --exec-path falhou; defina PT_BASH');
  const bash = `${path.posix.dirname(path.posix.dirname(path.posix.dirname(fwd(exec))))}/bin/bash.exe`;
  if (!fs.existsSync(bash)) throw new UsageError(`Git Bash não encontrado em ${bash}; defina PT_BASH`);
  return bash;
}

const WIN_EXTS = ['.com', '.exe', '.bat', '.cmd'];
// Dentro de aspas o cmd.exe ainda expande % (e ! com expansao atrasada), aspas e quebras de linha encerram o argumento, e o call dobra ^.
const CMD_UNSAFE = /["%!^\r\n\0]/;

function envGet(env, name) {
  const key = Object.keys(env).find((k) => k.toLowerCase() === name.toLowerCase());
  return key === undefined ? undefined : env[key];
}

function isFile(p) {
  try { return !fs.statSync(p).isDirectory(); } catch { /* alias da Microsoft Store: stat falha, lstat le */ }
  try { return !fs.lstatSync(p).isDirectory(); } catch { return false; }
}

// Primeiro arquivo que o nome simples alcanca nas entradas absolutas do PATH, em ordem, ou null.
export function resolveWin32(name, env) {
  if (!name) return null;
  const exts = (envGet(env, 'PATHEXT') || WIN_EXTS.join(';')).split(';').map((e) => e.trim().toLowerCase()).filter((e) => WIN_EXTS.includes(e));
  const names = [...(WIN_EXTS.includes(path.extname(name).toLowerCase()) ? [name] : []), ...exts.map((e) => name + e)];
  for (const entry of String(envGet(env, 'Path') ?? '').split(';')) {
    const dir = entry.replace(/"/g, '');
    if (!path.isAbsolute(dir)) continue;
    const found = names.map((n) => path.join(dir, n)).find(isFile);
    if (found) return found;
  }
  return null;
}

// Spawn de um .bat/.cmd pelo cmd.exe: /s tira so o par de aspas externo; cada parte segue entre aspas.
// O call e o que traz a saida do shim: sem ele, um shim que termina em "|| exit /b" sai com 0 mesmo tendo falhado.
export function shimCommand(shimPath, args, env) {
  if ([shimPath, ...args].some((a) => CMD_UNSAFE.test(a)) || args.some((a) => a.endsWith('\\'))) {
    throw new UsageError(`não dá para passar com segurança ao cmd.exe o shim ${fwd(shimPath)}: o caminho ou um argumento tem aspas, %, !, ^, quebra de linha ou NUL, ou um argumento termina em barra invertida; use --bash "<string>"`);
  }
  const quoted = [shimPath, ...args].map((a) => `"${a}"`).join(' ');
  return { file: envGet(env, 'ComSpec') || 'cmd.exe', args: ['/d', '/s', '/v:off', '/c', `"call ${quoted}"`], windowsVerbatimArguments: true };
}

export function spawnPlan(program, { platform, env }) {
  const [name, ...args] = program;
  if (platform === 'win32' && !/[\\/]/.test(name)) {
    const found = resolveWin32(name, env);
    if (found && /\.(bat|cmd)$/i.test(found)) return shimCommand(found, args, env);
  }
  return { file: name, args, windowsVerbatimArguments: false };
}

export function notFoundError(name, { platform, bash, status }) {
  if (platform !== 'win32' || bash || status !== 9009) return null;
  return `programa não encontrado: ${name} (saída 9009 do Windows); se ele depende do shell, use --bash "<string>"`;
}

// Apaga arquivos de pt-evidence com mtime anterior a cutoff e pastas vazias que sobrarem; acrescenta a removed (se dado)
// os caminhos relativos (com /) dos arquivos apagados.
// Corrida: uma pasta recem-criada (mkdirSync de outra captura ou de review-package.mjs, antes do writeFile) esta vazia e com mtime
// novo. Por isso uma pasta que JA estava vazia antes da varredura so some se o proprio mtime for anterior ao corte. Uma pasta que
// esvaziou porque a varredura apagou arquivos velhos dela some sempre (apagar atualiza o mtime da pasta, entao o mtime nao serve
// de criterio ai); quem escreve nela ao mesmo tempo cobre o resto com o retry de ENOENT (saveEvidence, writePackage).
function sweep(dir, cutoff, isRoot, removed, rel = '') {
  let names;
  try { names = fs.readdirSync(dir); } catch { return; }
  const wasEmpty = names.length === 0;
  let dirMtime = Infinity;
  if (!isRoot && wasEmpty) { try { dirMtime = fs.statSync(dir).mtimeMs; } catch { return; } }
  for (const name of names) {
    const p = path.join(dir, name);
    let st;
    try { st = fs.lstatSync(p); } catch { continue; }
    if (st.isSymbolicLink()) continue; // link (ou juncao) abaixo da raiz: nao desce nem apaga
    if (st.isDirectory()) sweep(p, cutoff, false, removed, `${rel}${name}/`);
    else if (st.mtimeMs < cutoff) { try { fs.unlinkSync(p); removed?.push(`${rel}${name}`); } catch { /* segue */ } }
  }
  if (!isRoot && (!wasEmpty || dirMtime < cutoff)) {
    try { if (fs.readdirSync(dir).length === 0) fs.rmdirSync(dir); } catch { /* segue */ }
  }
}

// Varredura por idade de <raiz>/.pt-review/, separada de sweep (que desce em pasta). So mexe numa pasta de verdade
// com a marca que review-package.mjs grava (.gitignore comum de conteudo `*`) e so apaga arquivos comuns diretos dela, nunca o
// .gitignore: tudo conferido por lstat, para nenhum link levar a limpeza para fora. Devolve os nomes apagados, em ordem.
function sweepReview(dir, cutoff, platform) {
  const lstat = (p) => { try { return fs.lstatSync(p); } catch { return null; } };
  if (!lstat(dir)?.isDirectory()) return [];
  const mark = path.join(dir, '.gitignore');
  if (!lstat(mark)?.isFile()) return [];
  let names;
  try {
    if (fs.readFileSync(mark, 'utf8').trim() !== '*') return [];
    names = fs.readdirSync(dir);
  } catch { return []; }
  // Onde o sistema de arquivos ignora a caixa, .GitIgnore e a propria marca.
  const norm = platform === 'win32' || platform === 'darwin' ? (x) => x.toLowerCase() : (x) => x;
  const removed = [];
  for (const name of names) {
    if (norm(name) === '.gitignore') continue;
    const p = path.join(dir, name);
    const st = lstat(p);
    if (!st?.isFile() || !(st.mtimeMs < cutoff)) continue;
    try { fs.unlinkSync(p); removed.push(name); } catch { /* segue */ }
  }
  return removed.sort();
}

// Reserva <seq>-stdout.txt (abertura wx) e grava os dois arquivos; devolve os caminhos com barras normais.
// Outra captura em paralelo pode apagar a pasta vazia entre o mkdir e a abertura (sweep): ENOENT recria a pasta e tenta de novo.
function saveEvidence(taskDir, stdout, stderr) {
  for (let attempt = 0; ; attempt++) {
    try {
      return saveEvidenceOnce(taskDir, stdout, stderr);
    } catch (e) {
      if (e.code !== 'ENOENT' || attempt >= 20) throw e;
    }
  }
}

function saveEvidenceOnce(taskDir, stdout, stderr) {
  fs.mkdirSync(taskDir, { recursive: true });
  let seq = 0;
  for (const name of fs.readdirSync(taskDir)) {
    const m = /^(\d{4})-/.exec(name);
    if (m) seq = Math.max(seq, Number(m[1]));
  }
  for (;;) {
    seq++;
    const prefix = String(seq).padStart(4, '0');
    const outPath = path.join(taskDir, `${prefix}-stdout.txt`);
    let fd;
    try {
      fd = fs.openSync(outPath, 'wx');
    } catch (e) {
      if (e.code === 'EEXIST') continue;
      throw e;
    }
    try { fs.writeSync(fd, stdout, 0, stdout.length); } finally { fs.closeSync(fd); }
    const errPath = path.join(taskDir, `${prefix}-stderr.txt`);
    fs.writeFileSync(errPath, stderr);
    return { stdoutPath: fwd(outPath), stderrPath: fwd(errPath), linePath: path.join(taskDir, `${prefix}-line.json`) };
  }
}

function sign(rest) {
  return { ...rest, digest: fnv1a(JSON.stringify(canon(rest))) };
}

const fits = (obj) => utf8Length(JSON.stringify(obj)) <= SLICE_BYTES;

function tailLines(text) {
  const lines = text.split('\n');
  if (lines[lines.length - 1] === '') lines.pop();
  return lines.map((l) => l.replace(/\r$/, ''));
}

function buildLine(base, text, tests, exit, brief = false) {
  const lines = tailLines(text);
  const n = lines.length;
  let extract;
  if (tests) {
    extract = { ...extractTests(text, exit), failedNamesCut: 0 };
    const withTail = (ex) => sign({ ...base, tail: '', tailCut: n, extract: ex });
    // No vitest failedNames e [] (execucao verde e unica) ou null: sem lista nao ha o que cortar.
    if (Array.isArray(extract.failedNames) && !fits(withTail(extract))) {
      const all = extract.failedNames;
      let lo = 0;
      let hi = all.length;
      while (lo < hi) {
        const mid = Math.ceil((lo + hi) / 2);
        if (fits(withTail({ ...extract, failedNames: all.slice(0, mid), failedNamesCut: all.length - mid }))) lo = mid;
        else hi = mid - 1;
      }
      extract = { ...extract, failedNames: all.slice(0, lo), failedNamesCut: all.length - lo };
    }
  }
  if (brief) return sign({ ...base, ...(extract ? { extract } : {}) });
  const make = (tail, tailCut) => sign({ ...base, tail, tailCut, ...(extract ? { extract } : {}) });
  for (let k = Math.min(TAIL_LINES, n); k >= 1; k--) {
    const obj = make(lines.slice(n - k).join('\n'), n - k);
    if (fits(obj)) return obj;
  }
  if (n >= 1) {
    const cps = Array.from(lines[n - 1]);
    let lo = 0;
    let hi = cps.length;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if (fits(make(cps.slice(cps.length - mid).join(''), n))) lo = mid;
      else hi = mid - 1;
    }
    return make(cps.slice(cps.length - lo).join(''), n);
  }
  return make('', 0);
}

// ---- Espera em fatias: o trabalhador destacado e o estado dele em pt-evidence/<task>/job-<id>/.

// Campos 3 (estado), 5 (grupo) e 22 (inicio) de <procRoot>/<pid>/stat, contados depois do ultimo ")" (o nome do processo
// pode ter espacos e parenteses); null se nao der para ler.
function procIdentity(pid, procRoot = '/proc') {
  try {
    const text = fs.readFileSync(path.join(procRoot, String(pid), 'stat'), 'utf8');
    const fields = text.slice(text.lastIndexOf(')') + 2).split(' ');
    return fields[19] ? { state: fields[0], pgrp: Number(fields[2]), start: fields[19] } : null;
  } catch {
    return null;
  }
}

const readJson = (file) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; } };

// Arquivo temporario seguido de rename: quem le nunca ve a metade.
function writeJson(file, value) {
  const tmp = `${file}.${globalThis.process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value));
  fs.renameSync(tmp, file);
}

// Cria pt-evidence/<task>/job-<id>/ com job.json. Outra captura pode apagar a pasta vazia entre o mkdir e a gravacao (sweep):
// ENOENT tenta de novo, como em saveEvidence.
function createJob({ opts, cmd, cwd, evidence, now }) {
  for (let attempt = 0; ; attempt++) {
    const id = randomBytes(6).toString('hex');
    const taskDir = path.join(evidence, opts.task);
    const jobDir = path.join(taskDir, `job-${id}`);
    const startedAt = now();
    const job = { id, nonce: opts.nonce, task: opts.task, flags: { tests: opts.tests, brief: opts.brief }, cmd, cwd, startedAt, deadlineAt: startedAt + opts.totalMax * 1000 };
    try {
      fs.mkdirSync(taskDir, { recursive: true });
      fs.mkdirSync(jobDir);
      writeJson(path.join(jobDir, 'job.json'), job);
      return { jobDir, job };
    } catch (e) {
      if ((e.code !== 'ENOENT' && e.code !== 'EEXIST') || attempt >= 20) throw e;
    }
  }
}

// Depois deste lancamento so o trabalhador escreve em job.json.
function startJob({ env, ...spec }) {
  const created = createJob(spec);
  const worker = spawn(globalThis.process.execPath, [SELF, '__worker', created.jobDir], { detached: true, stdio: 'ignore', env, windowsHide: true });
  worker.on('error', () => {}); // sem trabalhador o resultado nunca aparece e o envelope segue "rodando"
  worker.unref();
  return created;
}

const jobEnvelope = (command, job, extra) => JSON.stringify({ tool: 'capture', command, nonce: job.nonce, task: job.task, id: job.id, ...extra });

// result.json so vale se traz a linha assinada deste trabalho, ou o erro de uso de dentro do trabalhador (sem digest).
function checkResult(job, text) {
  try {
    const { code, line } = JSON.parse(text);
    const o = JSON.parse(line);
    if (o.tool !== 'capture') return null;
    if (code === 2 && o.digest === undefined && typeof o.error === 'string') return { code, line };
    if (!digestOk(o) || o.error !== undefined || o.exit !== code) return null;
    if (o.nonce !== job.nonce || o.task !== job.task || o.cmdDigest !== commandDigest(job.cmd)) return null;
    return { code, line };
  } catch {
    return null;
  }
}

const sleepSync = (ms) => { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms); };

const signalGroup = (pid, signal) => { try { globalThis.process.kill(-pid, signal); } catch { /* grupo ja sumiu */ } };

// O trabalhador se perdeu: o processo gravado sumiu, e zumbi ou tem outro inicio; sem registro, so GRACE_MS depois do lancamento.
function workerLost(job, now, procRoot) {
  if (!job.worker) return now() >= job.startedAt + GRACE_MS;
  const found = procIdentity(job.worker.pid, procRoot);
  return !found || found.state === 'Z' || (job.worker.start !== null && found.start !== job.worker.start);
}

// SIGKILL no grupo do pid gravado, so com a identidade confirmada: o processo existe, lidera o proprio grupo e tem o mesmo
// inicio. Nunca pid 0 ou 1, nem o grupo de quem limpa (kill(-1) alcancaria todos os processos).
function killConfirmed({ pid, start }, procRoot) {
  if (!Number.isInteger(pid) || pid <= 1) return false;
  const found = procIdentity(pid, procRoot);
  if (!found || start === null || found.start !== start || found.pgrp !== pid || pid === procIdentity('self', procRoot)?.pgrp) return false;
  signalGroup(pid, 'SIGKILL');
  return true;
}

// Segunda camada do prazo total, fora do trabalhador: num trabalho sem result.json cujo trabalhador se perdeu, cujo prazo
// passou ha mais de GRACE_MS ou com force, encerra pelo job.json o que sobrou. Devolve 'done', 'running', 'killed' ou 'lost'.
// state so e gravado depois que o trabalhador sumiu, para nunca haver dois escritores de job.json.
function reapJob(jobDir, { now = Date.now, force = false, procRoot = '/proc' } = {}) {
  const jobFile = path.join(jobDir, 'job.json');
  const finished = () => fs.existsSync(path.join(jobDir, 'result.json'));
  const read = () => JSON.parse(fs.readFileSync(jobFile, 'utf8'));
  if (finished()) return 'done';
  let job = read();
  if (job.state) return job.state;
  const late = () => now() > job.deadlineAt + GRACE_MS;
  if (!procIdentity('self', procRoot)) return late() ? 'lost' : 'running';
  if (!force && !late() && !workerLost(job, now, procRoot)) return 'running';
  // Antes de agir rele: o trabalhador pode ter terminado, ou gravado mais, enquanto se olhava para ele.
  if (finished()) return 'done';
  job = read();
  if (job.state) return job.state;
  const wasLost = workerLost(job, now, procRoot);
  let workerEnded = wasLost;
  if (!wasLost && job.worker) {
    // Trabalhador vivo sem identidade confirmada: nada e sinalizado, nem o comando.
    if (!killConfirmed(job.worker, procRoot)) return 'lost';
    const limit = Date.now() + GONE_MS;
    while (!(workerEnded = workerLost(job, now, procRoot))) {
      if (Date.now() >= limit) return 'running';
      sleepSync(20);
    }
    // O que ele gravou ate morrer (o pid do comando, o resultado) conta.
    if (finished()) return 'done';
    job = read();
    if (job.state) return job.state;
  }
  const commandEnded = job.command ? killConfirmed(job.command, procRoot) : true;
  const state = workerEnded && commandEnded ? 'killed' : 'lost';
  if (!workerEnded) return state;
  // Outra limpeza em paralelo pode ter gravado primeiro, ja com o comando encerrado: vale a dela.
  const recorded = read().state;
  if (recorded) return recorded;
  const reason = state === 'lost' ? 'identity' : !wasLost && now() >= job.deadlineAt ? 'deadline' : 'worker gone';
  writeJson(jobFile, { ...job, state, reason });
  return state;
}

const sleepAsync = (ms) => new Promise((r) => setTimeout(r, ms));

// Versao assincrona de reapJob sem Atomics.wait para uso em awaitJobAsync / runCaptureAsync.
async function reapJobAsync(jobDir, { now = Date.now, force = false, procRoot = '/proc' } = {}) {
  const jobFile = path.join(jobDir, 'job.json');
  const finished = () => fs.existsSync(path.join(jobDir, 'result.json'));
  const read = () => JSON.parse(fs.readFileSync(jobFile, 'utf8'));
  if (finished()) return 'done';
  let job = read();
  if (job.state) return job.state;
  const late = () => now() > job.deadlineAt + GRACE_MS;
  if (!procIdentity('self', procRoot)) return late() ? 'lost' : 'running';
  if (!force && !late() && !workerLost(job, now, procRoot)) return 'running';
  if (finished()) return 'done';
  job = read();
  if (job.state) return job.state;
  const wasLost = workerLost(job, now, procRoot);
  let workerEnded = wasLost;
  if (!wasLost && job.worker) {
    if (!killConfirmed(job.worker, procRoot)) return 'lost';
    const limit = Date.now() + GONE_MS;
    while (!(workerEnded = workerLost(job, now, procRoot))) {
      if (Date.now() >= limit) return 'running';
      await sleepAsync(20);
    }
    if (finished()) return 'done';
    job = read();
    if (job.state) return job.state;
  }
  const commandEnded = job.command ? killConfirmed(job.command, procRoot) : true;
  const state = workerEnded && commandEnded ? 'killed' : 'lost';
  if (!workerEnded) return state;
  const recorded = read().state;
  if (recorded) return recorded;
  const reason = state === 'lost' ? 'identity' : !wasLost && now() >= job.deadlineAt ? 'deadline' : 'worker gone';
  writeJson(jobFile, { ...job, state, reason });
  return state;
}

// As pastas de dir, sem seguir link abaixo dele.
function subdirs(dir) {
  try { return fs.readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => path.join(dir, d.name)); } catch { return []; }
}

const jobsOf = (taskDir) => subdirs(taskDir).filter((d) => path.basename(d).startsWith('job-'));

// Antes de o prune apagar a pasta de uma task: encerra o que os trabalhos dela deixaram vivo. A pasta sai em qualquer caso.
function endJobs(taskDir, { now, procRoot }) {
  for (const jobDir of jobsOf(taskDir)) {
    try { reapJob(jobDir, { now, force: true, procRoot }); } catch { /* job.json ilegivel: a pasta sai assim mesmo */ }
  }
}

// Passagem do run por todas as tasks: os trabalhos vencidos que ninguem mais espera. A limpeza nunca derruba a captura.
function reapExpired(evidence, { now, procRoot }) {
  for (const jobDir of subdirs(evidence).flatMap(jobsOf)) {
    try {
      const job = readJson(path.join(jobDir, 'job.json'));
      if (!job || job.state || fs.existsSync(path.join(jobDir, 'result.json')) || !(now() > job.deadlineAt)) continue;
      reapJob(jobDir, { now, procRoot });
    } catch { /* trabalho ilegivel ou sem como gravar: segue */ }
  }
}

async function reapExpiredAsync(evidence, { now, procRoot }) {
  for (const jobDir of subdirs(evidence).flatMap(jobsOf)) {
    try {
      const job = readJson(path.join(jobDir, 'job.json'));
      if (!job || job.state || fs.existsSync(path.join(jobDir, 'result.json')) || !(now() > job.deadlineAt)) continue;
      await reapJobAsync(jobDir, { now, procRoot });
    } catch { /* trabalho ilegivel ou sem como gravar: segue */ }
  }
}

// Espera sincrona por result.json durante waitMs, limpando o trabalho que passou do prazo ou perdeu o trabalhador.
function awaitJob(jobDir, { waitMs, command, job = readJson(path.join(jobDir, 'job.json')), now, procRoot }) {
  const jobFile = path.join(jobDir, 'job.json');
  const refuse = (code, error) => ({ code, line: jobEnvelope(command, job, { error }) });
  const started = Date.now();
  for (;;) {
    let text = null;
    try { text = fs.readFileSync(path.join(jobDir, 'result.json'), 'utf8'); } catch (e) { if (e.code !== 'ENOENT') throw e; }
    if (text !== null) return checkResult(job, text) ?? refuse(1, 'the saved result of this job is not its signed line');
    let state;
    try {
      state = reapJob(jobDir, { now, procRoot });
    } catch (e) {
      if (readJson(jobFile)) throw e;
      return refuse(1, 'the job folder is gone');
    }
    if (state === 'done') continue;
    if (state !== 'running') {
      return refuse(4, state === 'lost' ? ENDED.lost : readJson(jobFile)?.reason === 'deadline' ? ENDED.deadline : ENDED.gone);
    }
    const waitedMs = Date.now() - started;
    if (waitedMs >= waitMs) {
      const error = `still running: node capture.mjs wait --id ${job.id} --nonce ${job.nonce} --task ${job.task} [--cwd <dir>]`;
      return { code: 3, line: jobEnvelope(command, job, { running: true, waitedMs, error }) };
    }
    sleepSync(Math.min(POLL_MS, waitMs - waitedMs));
  }
}

// Event-driven wait for result.json during waitMs without synchronous Atomics.wait busy polling.
export async function awaitJobAsync(jobDir, { waitMs, command, job = readJson(path.join(jobDir, 'job.json')), now = Date.now, procRoot = '/proc' }) {
  const jobFile = path.join(jobDir, 'job.json');
  const refuse = (code, error) => ({ code, line: jobEnvelope(command, job, { error }) });
  const started = Date.now();
  const checkOnce = async () => {
    for (;;) {
      let text = null;
      try { text = fs.readFileSync(path.join(jobDir, 'result.json'), 'utf8'); } catch (e) { if (e.code !== 'ENOENT') throw e; }
      if (text !== null) return checkResult(job, text) ?? refuse(1, 'the saved result of this job is not its signed line');
      let state;
      try {
        state = await reapJobAsync(jobDir, { now, procRoot });
      } catch (e) {
        if (readJson(jobFile)) throw e;
        return refuse(1, 'the job folder is gone');
      }
      if (state === 'done') continue;
      if (state !== 'running') {
        return refuse(4, state === 'lost' ? ENDED.lost : readJson(jobFile)?.reason === 'deadline' ? ENDED.deadline : ENDED.gone);
      }
      return null;
    }
  };
  const immediate = await checkOnce();
  if (immediate) return immediate;
  return await new Promise((resolve) => {
    let settled = false;
    let reaping = false;
    let rerun = false;
    let watcher = null;
    let deadlineTimer = null;
    let healthTimer = null;
    const finish = (res) => {
      if (settled) return;
      settled = true;
      if (deadlineTimer) clearTimeout(deadlineTimer);
      if (healthTimer) clearInterval(healthTimer);
      try { watcher?.close(); } catch { /* */ }
      resolve(res);
    };
    const poll = async () => {
      if (settled) return;
      if (reaping) { rerun = true; return; }
      reaping = true;
      try {
        do {
          rerun = false;
          const res = await checkOnce();
          if (res) { finish(res); return; }
        } while (rerun && !settled);
      } catch (e) {
        finish(refuse(1, e.message));
      } finally {
        reaping = false;
      }
    };
    try {
      watcher = fs.watch(jobDir, (_ev, fname) => { if (!fname || fname === 'result.json' || fname === 'job.json') poll(); });
      watcher.on('error', () => {
        try { watcher?.close(); } catch { /* */ }
        poll();
      });
      watcher.unref?.();
    } catch { /* fallback to coarse health timer */ }
    healthTimer = setInterval(poll, 2000);
    healthTimer.unref?.();
    const remain = Math.max(1, waitMs - (Date.now() - started));
    deadlineTimer = setTimeout(async () => {
      try {
        const done = await checkOnce();
        if (done) return finish(done);
        const waitedMs = Date.now() - started;
        const error = `still running: node capture.mjs wait --id ${job.id} --nonce ${job.nonce} --task ${job.task} [--cwd <dir>]`;
        finish({ code: 3, line: jobEnvelope(command, job, { running: true, waitedMs, error }) });
      } catch (e) {
        finish(refuse(1, e.message));
      }
    }, remain);
  });
}

function runWait(argv, platform, { now, procRoot }) {
  const o = parseFlags(argv, { '--id': 'id', '--nonce': 'nonce', '--task': 'task', '--cwd': 'cwd', '--wait-max': 'waitMax' });
  if (o.nonce === undefined || !NONCE_RE.test(o.nonce)) throw new UsageError('--nonce ausente ou fora de ^[A-Za-z0-9:._@-]{1,160}$');
  if (o.task === undefined || !TASK_RE.test(o.task)) throw new UsageError(`--task ausente ou fora de ^[A-Za-z0-9._-]+$ (sem barras). ${WAIT_USAGE}`);
  if (o.id === undefined || !ID_RE.test(o.id)) throw new UsageError(`--id ausente ou fora de ^[0-9a-f]{12}$. ${WAIT_USAGE}`);
  const waitMax = o.waitMax === undefined ? WAIT_DEFAULT : seconds('--wait-max', o.waitMax, WAIT_MAX, WAIT_USAGE);
  if (platform === 'win32' && o.cwd !== undefined && isMsys(o.cwd)) throw new UsageError(MSYS_MSG);
  const { gitDir } = gitDirOrThrow(o.cwd);
  const jobDir = path.join(gitDir, 'pt-evidence', o.task, `job-${o.id}`);
  const job = readJson(path.join(jobDir, 'job.json'));
  const refuse = (error) => ({ code: 1, line: jobEnvelope('wait', { nonce: o.nonce, task: o.task, id: o.id }, { error }) });
  if (!job) return refuse(`no job with this id in pt-evidence/${o.task}`);
  if (job.nonce !== o.nonce || job.task !== o.task) return refuse('nonce or task does not match this job');
  return awaitJob(jobDir, { waitMs: waitMax * 1000, command: 'wait', job, now, procRoot });
}

const groupAlive = (pid) => { try { globalThis.process.kill(-pid, 0); return true; } catch (e) { return e.code !== 'ESRCH'; } };

// Prazo vencido no proprio trabalhador: SIGTERM no grupo do comando e, KILL_MS depois, SIGKILL no que restar. So enquanto
// o grupo ainda e o do comando (ours, ver runCommand).
function expireCommand(pid, ours, ended) {
  if (!ours()) {
    ended();
    return;
  }
  if (globalThis.process.platform === 'win32') {
    spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true });
    ended();
    return;
  }
  signalGroup(pid, 'SIGTERM');
  const killAt = Date.now() + KILL_MS;
  const check = () => {
    if (!ours()) ended();
    else if (Date.now() < killAt) setTimeout(check, 100);
    else {
      signalGroup(pid, 'SIGKILL');
      ended();
    }
  };
  check();
}

// O comando do trabalhador, em grupo proprio, com o resultado no formato do spawnSync do caminho bloqueante e o mesmo
// limite por fluxo. Vencido deadlineAt antes do close, encerra o grupo e chama onGiveUp com o state a gravar, sem resolver.
export function runCommand({ file, args, windowsVerbatimArguments }, { cwd, env, deadlineAt, onSpawn, onGiveUp, maxBuffer = MAX_BUFFER }) {
  return new Promise((resolve, reject) => {
    let child;
    try {
      child = spawn(file, args, { cwd, env, shell: false, windowsVerbatimArguments, windowsHide: true, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (error) {
      resolve({ error, status: null });
      return;
    }
    let error;
    let timer;
    let expired = false; // prazo vencido: a promessa nao resolve mais
    // O pid P do lider nomeia o grupo do comando. Depois de colhido o lider, P so continua reservado enquanto o grupo P
    // existe (kernel/pid.c do Linux; fork no POSIX): o grupo so e sinalizado se foi visto vivo desde a colheita, no maximo a
    // cada 100 ms, e nunca mais depois da primeira vez em que estiver vazio.
    let reaped = false;
    let groupHeld = true;
    let watch;
    const ours = () => {
      if (!reaped) return true;
      if (groupHeld && !groupAlive(child.pid)) {
        groupHeld = false;
        clearInterval(watch);
      }
      return groupHeld;
    };
    const closePipes = () => {
      child.stdout?.destroy();
      child.stderr?.destroy();
    };
    const giveUp = (patch) => {
      clearTimeout(timer);
      clearInterval(watch);
      closePipes();
      onGiveUp(patch);
    };
    const [out, err] = [child.stdout, child.stderr].map((stream) => {
      const chunks = [];
      let size = 0;
      stream?.on('data', (chunk) => {
        if (size > maxBuffer) return;
        chunks.push(chunk);
        size += chunk.length;
        if (size <= maxBuffer) return;
        if (ours()) signalGroup(child.pid, 'SIGTERM');
        closePipes(); // o 'close' chega e a linha sai como no spawnSync
      });
      return chunks;
    });
    const done = (status) => {
      if (expired) return;
      clearTimeout(timer); // depois do close o trabalhador nao envia mais sinal
      clearInterval(watch);
      resolve({ error, status: error ? null : status, stdout: Buffer.concat(out), stderr: Buffer.concat(err) });
    };
    child.on('error', (e) => { error = e; if (child.pid === undefined) done(null); });
    // 'close' espera os pipes, que um descendente pode segurar; 'exit' diz que o lider foi colhido.
    child.on('exit', () => {
      reaped = true;
      if (ours()) {
        watch = setInterval(ours, 100);
        watch.unref();
      }
    });
    child.on('close', done);
    if (child.pid === undefined) return;
    try {
      onSpawn(child.pid);
    } catch (e) {
      signalGroup(child.pid, 'SIGKILL'); // sem o pid gravado ninguem mais encerraria o comando
      reject(e);
      return;
    }
    timer = setTimeout(() => {
      expired = true;
      expireCommand(child.pid, ours, () => giveUp({ state: 'killed', reason: 'deadline' }));
    }, Math.max(0, deadlineAt - Date.now()));
  });
}

// Subcomando interno __worker, no processo destacado: roda o comando de job.json e grava result.json. Com a pasta apagada
// ou um state ja gravado por fora, nao grava mais nada.
async function runWorker(jobDir) {
  const jobFile = path.join(jobDir, 'job.json');
  const job = readJson(jobFile);
  const { env, platform, pid } = globalThis.process;
  const open = () => { const current = readJson(jobFile); return current && !current.state ? current : null; };
  const record = (patch) => {
    const current = open();
    if (current) writeJson(jobFile, { ...current, ...patch });
    return current !== null;
  };
  const identify = (who) => ({ pid: who, start: procIdentity(who)?.start ?? null });
  if (!job || !record({ worker: identify(pid) })) return;
  const opts = { nonce: job.nonce, task: job.task, ...job.flags, bash: job.cmd.bash ?? null, program: job.cmd.argv ?? null };
  const childEnv = childEnvOf(env);
  let outcome;
  try {
    const plan = planCommand(opts, platform, env, childEnv);
    const treeBefore = treeHashOf(job.cwd, env);
    if (!open()) return;
    const startedAt = Date.now();
    const result = await runCommand(plan, {
      cwd: job.cwd,
      env: childEnv,
      deadlineAt: job.deadlineAt,
      onSpawn: (who) => {
        if (record({ command: identify(who) })) return;
        signalGroup(who, 'SIGKILL');
        globalThis.process.exit(0);
      },
      // Sai mesmo que um descendente fora do grupo ainda segure os pipes.
      onGiveUp: (patch) => {
        try { record(patch); } finally { globalThis.process.exit(0); }
      },
    });
    const durationMs = Math.max(0, Math.round(Date.now() - startedAt));
    const treeHash = treeBefore !== null && treeHashOf(job.cwd, env) === treeBefore ? treeBefore : null;
    if (!open()) return;
    const requested = opts.bash !== null ? plan.file : opts.program[0];
    outcome = finishRun({ opts, cmd: job.cmd, requested, result, treeHash, durationMs, evidence: path.dirname(path.dirname(jobDir)), platform });
  } catch (e) {
    if (!(e instanceof UsageError)) throw e;
    outcome = usageResult(e);
  }
  if (open()) writeJson(path.join(jobDir, 'result.json'), outcome);
}

const childEnvOf = (env) => ({ ...env, NO_COLOR: '1', FORCE_COLOR: '0' });

// O que sera lancado, no caminho bloqueante e no trabalhador.
function planCommand(opts, platform, env, childEnv) {
  return opts.bash !== null
    ? { file: findBash(platform, env), args: ['-c', opts.bash], windowsVerbatimArguments: false }
    : spawnPlan(opts.program, { platform, env: childEnv });
}

function execBlockingRun({ opts, cmd, cwd, file, args, windowsVerbatimArguments, env, childEnv, evidence, platform, now }) {
  const treeBefore = treeHashOf(cwd, env);
  const startedAt = now();
  const r = spawnSync(file, args, { cwd, env: childEnv, shell: false, windowsVerbatimArguments, maxBuffer: MAX_BUFFER, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  const durationMs = Math.max(0, Math.round(now() - startedAt));
  const treeHash = treeBefore !== null && treeHashOf(cwd, env) === treeBefore ? treeBefore : null;
  const requested = opts.bash !== null ? file : opts.program[0];
  return finishRun({ opts, cmd, requested, result: r, treeHash, durationMs, evidence, platform });
}

export async function runCaptureAsync(argv, { platform = process.platform, env = process.env, now = Date.now, procRoot = '/proc' } = {}) {
  try {
    if (argv[0] === 'wait') {
      const o = parseFlags(argv, { '--id': 'id', '--nonce': 'nonce', '--task': 'task', '--cwd': 'cwd', '--wait-max': 'waitMax' });
      if (o.nonce === undefined || !NONCE_RE.test(o.nonce)) throw new UsageError('--nonce ausente ou fora de ^[A-Za-z0-9:._@-]{1,160}$');
      if (o.task === undefined || !TASK_RE.test(o.task)) throw new UsageError(`--task ausente ou fora de ^[A-Za-z0-9._-]+$ (sem barras). ${WAIT_USAGE}`);
      if (o.id === undefined || !ID_RE.test(o.id)) throw new UsageError(`--id ausente ou fora de ^[0-9a-f]{12}$. ${WAIT_USAGE}`);
      const waitMax = o.waitMax === undefined ? WAIT_DEFAULT : seconds('--wait-max', o.waitMax, WAIT_MAX, WAIT_USAGE);
      if (platform === 'win32' && o.cwd !== undefined && isMsys(o.cwd)) throw new UsageError(MSYS_MSG);
      const { gitDir } = gitDirOrThrow(o.cwd);
      const jobDir = path.join(gitDir, 'pt-evidence', o.task, `job-${o.id}`);
      const job = readJson(path.join(jobDir, 'job.json'));
      const refuse = (error) => ({ code: 1, line: jobEnvelope('wait', { nonce: o.nonce, task: o.task, id: o.id }, { error }) });
      if (!job) return refuse(`no job with this id in pt-evidence/${o.task}`);
      if (job.nonce !== o.nonce || job.task !== o.task) return refuse('nonce or task does not match this job');
      return await awaitJobAsync(jobDir, { waitMs: waitMax * 1000, command: 'wait', job, now, procRoot });
    }
    if (['slice', 'pairs', 'line', 'prune', 'list'].includes(argv[0])) return runCapture(argv, { platform, env, now, procRoot });
    const opts = parseArgs(argv);
    validate(opts, platform);
    const cwd = path.resolve(opts.cwd ?? process.cwd());
    const gitDir = gitOut(['-C', cwd, 'rev-parse', '--absolute-git-dir']);
    if (!gitDir) throw new UsageError(`${fwd(cwd)} não está dentro de um repositório git (git rev-parse --absolute-git-dir falhou)`);
    const cmd = opts.bash !== null ? { bash: opts.bash } : { argv: opts.program };
    const childEnv = childEnvOf(env);
    // Antes da varredura e da gravacao: um argumento recusado nao roda nem grava nada.
    const { file, args, windowsVerbatimArguments } = planCommand(opts, platform, env, childEnv);
    const evidence = path.join(gitDir, 'pt-evidence');
    sweep(evidence, now() - KEEP_MS, true);
    if (platform !== 'win32') await reapExpiredAsync(evidence, { now, procRoot });
    if (opts.waitMax !== null && platform !== 'win32' && env.PT_CAPTURE_DETACH !== '0' && procIdentity('self', procRoot)) {
      const { jobDir, job } = startJob({ opts, cmd, cwd, evidence, env, now });
      return await awaitJobAsync(jobDir, { waitMs: opts.waitMax * 1000, command: 'run', job, now, procRoot });
    }
    return execBlockingRun({ opts, cmd, cwd, file, args, windowsVerbatimArguments, env, childEnv, evidence, platform, now });
  } catch (e) {
    if (!(e instanceof UsageError)) throw e;
    return usageResult(e);
  }
}

export function runCapture(argv, { platform = process.platform, env = process.env, now = Date.now, procRoot = '/proc' } = {}) {
  try {
    if (argv[0] === 'wait') return runWait(argv, platform, { now, procRoot });
    if (argv[0] === 'slice') return runSlice(argv, platform);
    if (argv[0] === 'pairs') return runPairs(argv, platform);
    if (argv[0] === 'line') return runLine(argv, platform);
    if (argv[0] === 'prune') return runPrune(argv, platform, { now, procRoot });
    if (argv[0] === 'list') return runList(argv, platform);
    const opts = parseArgs(argv);
    validate(opts, platform);
    const cwd = path.resolve(opts.cwd ?? process.cwd());
    const gitDir = gitOut(['-C', cwd, 'rev-parse', '--absolute-git-dir']);
    if (!gitDir) throw new UsageError(`${fwd(cwd)} não está dentro de um repositório git (git rev-parse --absolute-git-dir falhou)`);
    const cmd = opts.bash !== null ? { bash: opts.bash } : { argv: opts.program };
    const childEnv = childEnvOf(env);
    // Antes da varredura e da gravacao: um argumento recusado nao roda nem grava nada.
    const { file, args, windowsVerbatimArguments } = planCommand(opts, platform, env, childEnv);
    const evidence = path.join(gitDir, 'pt-evidence');
    sweep(evidence, now() - KEEP_MS, true);
    if (platform !== 'win32') reapExpired(evidence, { now, procRoot });
    // Sem /proc nao ha como confirmar depois a identidade dos processos: bloqueia como sem --wait-max.
    if (opts.waitMax !== null && platform !== 'win32' && env.PT_CAPTURE_DETACH !== '0' && procIdentity('self', procRoot)) {
      const { jobDir, job } = startJob({ opts, cmd, cwd, evidence, env, now });
      return awaitJob(jobDir, { waitMs: opts.waitMax * 1000, command: 'run', job, now, procRoot });
    }
    return execBlockingRun({ opts, cmd, cwd, file, args, windowsVerbatimArguments, env, childEnv, evidence, platform, now });
  } catch (e) {
    if (!(e instanceof UsageError)) throw e;
    return usageResult(e);
  }
}

const usageResult = (e) => ({ code: 2, line: JSON.stringify({ tool: 'capture', error: e.message }) });

// O que vem depois do comando: programa nao encontrado (UsageError), evidencia gravada e linha assinada.
function finishRun({ opts, cmd, requested, result, treeHash, durationMs, evidence, platform }) {
  if (result.error && result.error.code === 'ENOENT') throw new UsageError(`programa não encontrado: ${requested}`);
  const notFound = notFoundError(requested, { platform, bash: opts.bash !== null, status: result.status });
  if (notFound) throw new UsageError(notFound);
  const stdout = result.stdout ?? Buffer.alloc(0);
  const stderr = result.stderr ?? Buffer.alloc(0);
  const exit = result.status ?? 1;
  const saved = saveEvidence(path.join(evidence, opts.task), stdout, stderr);
  const base = {
    tool: 'capture',
    nonce: opts.nonce,
    task: opts.task,
    cmdDigest: commandDigest(cmd),
    exit,
    treeHash,
    durationMs,
    bytes: stdout.length,
    sha256: sha256Of(stdout),
    lines: countLines(stdout),
    path: saved.stdoutPath,
    stderrBytes: stderr.length,
    stderrSha256: sha256Of(stderr),
    stderrPath: saved.stderrPath,
  };
  const line = JSON.stringify(buildLine(base, stripAnsi(stdout.toString('utf8')), opts.tests, exit, opts.brief));
  fs.writeFileSync(saved.linePath, line);
  return { code: exit, line };
}

function isMain() {
  try {
    return fileURLToPath(import.meta.url) === fs.realpathSync(globalThis.process.argv[1] ?? '');
  } catch {
    return false;
  }
}

if (isMain()) {
  const argv = globalThis.process.argv.slice(2);
  if (argv[0] === '__worker') {
    runWorker(argv[1]).catch(() => { globalThis.process.exit(1); });
  } else {
    runCaptureAsync(argv).then(({ code, line }) => {
      globalThis.process.stdout.write(`${line}\n`);
      globalThis.process.exitCode = code;
    });
  }
}
