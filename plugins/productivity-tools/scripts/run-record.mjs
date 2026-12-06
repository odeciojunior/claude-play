#!/usr/bin/env node
// E23: registro da execucao (run.json) na branch do entregavel.
//   approve <wt> <dir> <E> <stages> <tip|-> (<payload> | --payload-file <file>)  grava e commita so run.json (fusao); final
//                                                      leva a versao do plugin e, com payload.at (SHA
//                                                      completo, ancestral de HEAD), a arvore desse
//                                                      commit em vez da de HEAD; at invalido sai 2
//                                                      sem gravar nada. final leva tambem at (o
//                                                      payload.at, senao o HEAD anterior ao commit do
//                                                      registro) e roadmapDir (payload.roadmapDir)
//   stale <wt> <dir> <E> <payload>                      grava run.stale (a evidencia externa que falhou:
//                                                      { headSha, br, target, targetTip, roadmapDir,
//                                                      beforeKey, fp, rows: [{ ac, command, exit }], why }
//                                                      mais E e a versao do plugin) e commita so run.json;
//                                                      payload invalido sai 2 sem gravar nada
//   key <wt> <dir> [<tip>]                              imprime { recorded, spec, plan, tree, version,
//                                                      digest }; digest e o FNV do JSON canonico do
//                                                      resto, para conferir a copia feita por agente.
//                                                      Leva ainda staleStop { tip, what, doNow } so quando
//                                                      o run.stale vale: mesma versao, nenhum commit alem
//                                                      de registro desde headSha e o alvo so mudou sob
//                                                      roadmapDir, ou em docs/reports/<data>-<ids>-run.md,
//                                                      desde targetTip.
//                                                      Com <tip> (a ponta atual do alvo), recorded.final
//                                                      sai com tree e target atuais e carriedFrom { tree,
//                                                      target } quando se prova que o alvo so ganhou
//                                                      commits de status e de relatorio da propria
//                                                      execucao e que HEAD so difere de final.at nesses
//                                                      arquivos, iguais aos de <tip>; sem prova, ou sem
//                                                      <tip>, sai o final gravado. <tip> fora da
//                                                      historia de HEAD, repositorio raso, enxertos, ref
//                                                      de substituicao ou arvore com nome repetido nao
//                                                      provam. Nada e persistido
//   prep <repo> <payload>                              grava o prep no diretorio git comum, sem commit
//   baseline <repo> <target> <gatesKey> [<branch:dir>...] imprime o prep que confere (o do arquivo
//                                                      gravado por prep, senao o dos run.json dos pares
//                                                      dados), ou sai 1; sem par, le so o arquivo;
//                                                      prep com gate vermelho (ran false ou exit != 0
//                                                      em baseline.gates) e recusado. Confere o de mesmo
//                                                      gatesKey cujo targetHead e a ponta de <target>.
//                                                      Tambem o de baseline.gates nao vazio quando se
//                                                      prova que, desde targetHead, o alvo so ganhou
//                                                      commits de status e de relatorio da propria
//                                                      execucao (pasta p.roadmapDir): sai com targetHead
//                                                      e baseline.headSha na ponta e carriedFrom (o
//                                                      targetHead gravado). Nada e persistido
// Uso invalido sai 2. Git por execFileSync, sem shell.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, writeFileSync, rmSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { canon, fnv1a } from '../lib/plan-digest.mjs';

const USAGE = 'usage: run-record.mjs approve <wt> <dir> <E> <stages> <tip|-> (<payload> | --payload-file <file>) | stale <wt> <dir> <E> (<payload> | --payload-file <file>) | key <wt> <dir> [<tip>] | prep <repo> (<payload> | --payload-file <file>) | baseline <repo> <target> <gatesKey> [<branch:dir>...]';
const STAGES = ['spec', 'plan', 'final'];

// maxBuffer: a listagem da arvore de um repositorio grande passa do padrao de 1 MiB (ENOBUFS).
const gitRun = (wt, a, options) => execFileSync('git', ['-C', wt, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 256 * 1024 * 1024, ...options });
const git = (wt, ...a) => gitRun(wt, a);
// Git da prova do E131: sem refs/replace, que trocam o conteudo lido sob o mesmo SHA.
const proofRun = (wt, a, options) => gitRun(wt, a, { ...options, env: { ...process.env, GIT_NO_REPLACE_OBJECTS: '1' } });
const proofGit = (wt, ...a) => proofRun(wt, a);
const gitOrNull = (wt, ...a) => { try { return git(wt, ...a).trim(); } catch { return null; } };
const fail = (code, msg) => { if (msg) process.stderr.write(`${msg}\n`); process.exit(code); };
const withSlash = (d) => (d.endsWith('/') ? d : `${d}/`);

// Origem: o ultimo commit que tocou run.json tem assunto "<E>: run record (" e mudou so esse arquivo.
function fromRecordCommit(wt, ref, dir) {
  const file = `${dir}run.json`;
  const sha = gitOrNull(wt, 'log', '-1', '--format=%H', ref, '--', file);
  if (!sha) return false;
  const subject = gitOrNull(wt, 'log', '-1', '--format=%s', sha);
  const files = gitOrNull(wt, 'show', '--name-only', '--format=', sha);
  return /^\S+: run record \(/.test(subject || '') && files === file;
}

// Le <ref>:<dir>run.json; so aceita JSON valido com schema run/1 vindo de um commit de run-record.
function readRecorded(wt, ref, dir) {
  if (!fromRecordCommit(wt, ref, dir)) return null;
  const txt = gitOrNull(wt, 'show', `${ref}:${dir}run.json`);
  if (txt === null) return null;
  try {
    const o = JSON.parse(txt);
    return o && typeof o === 'object' && o.schema === 'run/1' ? o : null;
  } catch { return null; }
}

// sha256 de git ls-tree -r <ref> sem as linhas de <dir>run.json e <dir>reviews.md.
function treeKey(wt, dir, ref = 'HEAD', run = git) {
  const skip = new Set([`${dir}run.json`, `${dir}reviews.md`]);
  const lines = run(wt, 'ls-tree', '-r', ref).split('\n').filter((l) => {
    const p = l.split('\t')[1];
    return l !== '' && !skip.has(p);
  });
  return createHash('sha256').update(lines.join('\n')).digest('hex');
}

// Versao do plugin dono deste script, ou seja, a que esta executando.
const pluginVersion = () => JSON.parse(readFileSync(new URL('../.claude-plugin/plugin.json', import.meta.url), 'utf8')).version;

function key(wt, dir) {
  return {
    recorded: readRecorded(wt, 'HEAD', dir),
    spec: gitOrNull(wt, 'rev-parse', `HEAD:${dir}spec.md`),
    plan: gitOrNull(wt, 'rev-parse', `HEAD:${dir}plan.md`),
    tree: treeKey(wt, dir),
    version: pluginVersion(),
  };
}

// A saida impressa por key: staleStop so aparece quando vale, e entra no digest. So aqui o final
// transportado substitui o gravado; approve e stale leem key, e run.json nunca o recebe.
function printedKey(wt, dir, tip) {
  const k = key(wt, dir);
  const carried = tip !== undefined && k.recorded?.final ? carryFinal(wt, dir, k, tip) : null;
  const out = carried ? { ...k, recorded: { ...k.recorded, final: carried } } : k;
  const stop = staleStop(wt, dir, k.recorded?.stale);
  return stop ? { ...out, staleStop: stop } : out;
}

// A saida do comando key e copiada por um agente: o digest cobre o objeto impresso inteiro.
const signed = (o) => ({ ...o, digest: fnv1a(JSON.stringify(canon(o))) });

// Arvore do commit revisado; sai antes de qualquer escrita quando at nao serve.
function treeAt(wt, dir, at) {
  if (typeof at !== 'string' || !/^[0-9a-f]{40}$/i.test(at)) fail(2, 'invalid at: expected a full commit sha');
  if (gitOrNull(wt, 'rev-parse', '--verify', '--quiet', `${at}^{commit}`) === null) fail(2, 'invalid at: not a commit');
  if (gitOrNull(wt, 'merge-base', '--is-ancestor', at, 'HEAD') === null) fail(2, 'invalid at: not an ancestor of HEAD');
  return treeKey(wt, dir, at);
}

function decodePayload(rawPayload) {
  let payload;
  try { payload = JSON.parse(decodeURIComponent(rawPayload)); } catch { fail(2, 'invalid payload'); }
  if (!payload || typeof payload !== 'object') fail(2, 'invalid payload');
  return payload;
}

function readPayloadFile(filePath) {
  let raw;
  try { raw = readFileSync(filePath, 'utf8').trim(); } catch (e) { fail(2, `cannot read payload file: ${e.message}`); }
  try {
    const p = raw.startsWith('{') ? JSON.parse(raw) : JSON.parse(decodeURIComponent(raw));
    if (!p || typeof p !== 'object' || Array.isArray(p)) fail(2, 'invalid payload');
    return p;
  } catch {
    fail(2, 'invalid payload');
  }
}

const text = (v) => typeof v === 'string' && v !== '';
const fullSha = (v) => typeof v === 'string' && /^[0-9a-f]{40}([0-9a-f]{24})?$/.test(v);

// Forma do registro stale, a mesma para o payload recebido e para o run.stale lido de volta.
const validStale = (s) => !!s && typeof s === 'object'
  && fullSha(s.headSha) && fullSha(s.targetTip)
  && [s.br, s.target, s.roadmapDir, s.beforeKey, s.fp].every(text)
  && Array.isArray(s.rows) && s.rows.length > 0 && s.rows.every((r) => !!r && text(r.ac) && text(r.command));

// Todo commit de <from>..HEAD e de registro do entregavel E: assunto de registro, sem merge, e so
// run.json ou reviews.md (sem deteccao de rename, que esconderia o arquivo de origem).
function onlyRecordCommits(wt, dir, E, from) {
  if (gitOrNull(wt, 'merge-base', '--is-ancestor', from, 'HEAD') === null) return false;
  const records = new Set([`${dir}run.json`, `${dir}reviews.md`]);
  return git(wt, 'rev-list', `${from}..HEAD`).split('\n').filter(Boolean).every((sha) => {
    const [parents, subject] = git(wt, 'log', '-1', '--format=%P%x00%s', sha).trim().split('\0');
    if (parents.includes(' ')) return false;
    if (!subject?.startsWith(`${E}: run record (`) && !subject?.startsWith(`${E}: review log`)) return false;
    return git(wt, 'diff-tree', '-r', '--no-commit-id', '--no-renames', '--name-only', '-z', sha)
      .split('\0').filter(Boolean).every((f) => records.has(f));
  });
}

// O relatorio que a propria execucao commita no alvo ao chegar ao resultado (DEC-048).
const RUN_REPORT = /^docs\/reports\/\d{4}-\d{2}-\d{2}-[^/]+-run\.md$/;

// A ponta atual do alvo quando, desde <from>, ele so mudou sob a pasta do roadmap ou em relatorios de
// execucao; senao null.
function recordOnlyTip(wt, target, from, roadmapDir) {
  const tip = gitOrNull(wt, 'rev-parse', '--verify', '--quiet', '--end-of-options', `${target}^{commit}`);
  if (!tip || gitOrNull(wt, 'merge-base', '--is-ancestor', from, tip) === null) return null;
  const files = git(wt, 'diff', '--no-renames', '--name-only', '-z', from, tip).split('\0').filter(Boolean);
  return files.every((f) => f.startsWith(withSlash(roadmapDir)) || RUN_REPORT.test(f)) ? tip : null;
}

// { tip, what, doNow } quando a parada antecipada por evidencia externa obsoleta pode valer; senao null.
function staleStop(wt, dir, s) {
  if (!validStale(s) || !text(s.E) || s.version !== pluginVersion()) return null;
  if (!onlyRecordCommits(wt, dir, s.E, s.headSha)) return null;
  const tip = recordOnlyTip(wt, s.target, s.targetTip, s.roadmapDir);
  if (!tip) return null;
  const rows = s.rows.map((r) => `${r.ac}: \`${r.command}\` exit ${r.exit}`).join('; ');
  return {
    tip,
    what: `external acceptance evidence failed at ${s.headSha}: ${rows}`,
    doNow: `The external evidence of ${s.rows.map((r) => r.ac).join(', ')} failed at ${s.headSha} with the gates green, `
      + `the gates-fix came back blocked${text(s.why) ? ` (${s.why})` : ''} and nothing but run records was committed since then. `
      + 'Update the external state those commands check, running first the beforeEvidence commands of the configuration, if any. '
      + `Then, only after the person confirms it, add an empty commit on ${s.br} with the subject "${s.E}: external state refreshed" `
      + `and run again with the resumeWith of this action. If the failure is a defect of the branch, commit the fix on ${s.br} and run again.`,
  };
}

// E131: prova, so por objetos do git, de que o que mudou veio dos commits de status e de relatorio da
// propria execucao. Toda chamada usa proofGit, e qualquer erro recusa a prova.

// Nome de arquivo de status aceito no config: um .md direto na pasta do roadmap.
const STATUS_NAME = /^[^/\\]+\.md$/;

// <sha> e o SHA completo de um commit: um ref com essa forma, ou uma tag, resolveria para outro.
const isCommit = (wt, sha) => proofGit(wt, 'rev-parse', '--verify', '--quiet', '--end-of-options', `${sha}^{commit}`).trim() === sha;

// O config de <roadmapDir> na revisao <rev>.
const roadmapConfig = (wt, rev, roadmapDir) => JSON.parse(proofGit(wt, 'show', `${rev}:${withSlash(roadmapDir)}roadmap.config.json`));

// Os arquivos de status aceitos: os que o config nomeia.
function statusPaths({ files }, roadmapDir) {
  return new Set([files?.state, files?.log, files?.decisions]
    .filter((n) => typeof n === 'string' && STATUS_NAME.test(n)).map((n) => `${withSlash(roadmapDir)}${n}`));
}

// O assunto e um dos que o workflow gera (phrases(LANG).commit em roadmap-release.js, um entregavel por
// commit): "docs(roadmap): <E> em|at <palavra>", em quando language comeca com pt, e a palavra de um dos tres
// status que recordStatus grava: deliverableStatuses[2] (plano), [3] (executando) ou blockedStatus (sem ele,
// blocked). Outro assunto, como o de uma decisao do dono, nao e da execucao. Config sem vocab lanca.
function isStatusSubject(subject, { language, vocab }) {
  const { deliverableStatuses: ds, blockedStatus } = vocab;
  const preposition = /^pt/i.test(String(language || '')) ? 'em' : 'at';
  const word = new RegExp(`^docs\\(roadmap\\): E\\d+ ${preposition} (.+)$`).exec(subject)?.[1];
  return text(word) && [ds[2], ds[3], blockedStatus || 'blocked'].includes(word);
}

// Um commit e da propria execucao quando tem um unico pai, todo arquivo e A ou M em modo 100644 (o
// gitlink aparece mesmo escondido por config), e ele e um relatorio sozinho ou um commit de status.
function ownRecord(repo, sha, roadmapDir) {
  const [parent, subject] = proofGit(repo, 'log', '-1', '--no-show-signature', '--format=%P%x00%s', sha).trim().split('\0');
  if (!fullSha(parent)) return false;
  const fields = proofGit(repo, '-c', 'diff.ignoreSubmodules=none', 'diff-tree', '-r', '-z', '--raw', '--no-renames',
    '--no-commit-id', '--ignore-submodules=none', parent, sha).split('\0').slice(0, -1);
  if (!fields.length || fields.length % 2) return false;
  const paths = [];
  for (let i = 0; i < fields.length; i += 2) {
    const [, mode, , , status] = fields[i].split(' ');
    if (mode !== '100644' || (status !== 'A' && status !== 'M')) return false;
    paths.push(fields[i + 1]);
  }
  if (paths.length === 1 && RUN_REPORT.test(paths[0])) return true;
  const config = roadmapConfig(repo, parent, roadmapDir);
  if (!isStatusSubject(subject, config)) return false;
  const accepted = statusPaths(config, roadmapDir);
  return paths.every((p) => accepted.has(p));
}

// Ref de substituicao na base padrao, ou na de GIT_REPLACE_REF_BASE (a que replace -l lista). Trocar um
// pai, uma arvore ou um blob muda o que se entrega sem mudar o que a prova le: com qualquer uma, recusa.
const hasReplaceRefs = (repo) => proofGit(repo, 'replace', '-l') !== ''
  || proofGit(repo, 'for-each-ref', '--count=1', 'refs/replace/') !== '';

// Enxertos (info/grafts, ou o arquivo de GIT_GRAFT_FILE) trocam os pais que a historia mostra, e
// GIT_NO_REPLACE_OBJECTS nao os desliga: movem a base do merge de entrega.
const hasGrafts = (repo) => process.env.GIT_GRAFT_FILE !== undefined
  || existsSync(resolve(repo, proofGit(repo, 'rev-parse', '--git-path', 'info/grafts').replace(/\n$/, '')));

// Num repositorio raso a historia esta cortada.
const isShallow = (repo) => proofGit(repo, 'rev-parse', '--is-shallow-repository') !== 'false\n';

// Verdadeiro so quando o repositorio nao tem ref de substituicao nem enxerto e nao e raso, <from>, o SHA
// completo gravado, e ancestral de <to> e todo commit de <from>..<to> e da propria execucao com a pasta de
// roadmap <roadmapDir>.
function ownRecordsOnly(repo, from, to, roadmapDir) {
  try {
    if (hasReplaceRefs(repo) || hasGrafts(repo) || isShallow(repo)) return false;
    if (!text(roadmapDir) || !fullSha(from) || !isCommit(repo, from)) return false;
    proofGit(repo, 'merge-base', '--is-ancestor', from, to);
    return proofGit(repo, 'rev-list', `${from}..${to}`).split('\n').filter(Boolean).every((sha) => ownRecord(repo, sha, roadmapDir));
  } catch { return false; }
}

// caminho -> "modo tipo objeto" de toda entrada de <ref>. latin1 guarda os bytes do caminho, entao dois
// nomes que nao sao UTF-8 nao se confundem. Arvore com nome repetido, de arquivo ou de pasta (-t as
// lista), lanca: o mapa ficaria so com uma das entradas.
function treeEntries(wt, ref) {
  const list = proofRun(wt, ['ls-tree', '-r', '-t', '-z', '--full-tree', ref], { encoding: 'latin1' })
    .split('\0').filter(Boolean).map((l) => { const i = l.indexOf('\t'); return [l.slice(i + 1), l.slice(0, i)]; });
  if (new Set(list.map(([path]) => path)).size !== list.length) throw new Error(`duplicate tree entry in ${ref}`);
  return new Map(list.filter(([, entry]) => entry.split(' ')[1] !== 'tree'));
}

// Caminhos com entrada diferente, ou presente so de um lado. Um nome que nao e UTF-8 lanca.
function changedPaths(wt, a, b) {
  const [x, y] = [treeEntries(wt, a), treeEntries(wt, b)];
  const utf8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
  return [...new Set([...x.keys(), ...y.keys()])].filter((p) => x.get(p) !== y.get(p))
    .map((p) => utf8.decode(Buffer.from(p, 'latin1')));
}

// O final gravado, transportado para a arvore de HEAD e a ponta <tip>; null quando nada mudou ou quando
// a prova nao fecha.
function carryFinal(wt, dir, k, tip) {
  try {
    const { final } = k.recorded;
    const to = proofGit(wt, 'rev-parse', '--verify', '--quiet', '--end-of-options', `${tip}^{commit}`).trim();
    if (final.tree === k.tree && final.target === to) return null;
    // HEAD resolvido uma vez: toda leitura daqui em diante e do mesmo commit
    const head = proofGit(wt, 'rev-parse', '--verify', '--quiet', '--end-of-options', 'HEAD^{commit}').trim();
    // 1: o commit revisado esta na historia de HEAD
    if (!fullSha(final.at) || final.at.length !== 40 || !isCommit(wt, final.at)) return null;
    proofGit(wt, 'merge-base', '--is-ancestor', final.at, head);
    // 2: a arvore gravada e a dele
    if (treeKey(wt, dir, final.at, proofGit) !== final.tree) return null;
    // a arvore impressa, a que leva a aprovacao, e a de HEAD como a prova a le
    if (treeKey(wt, dir, head, proofGit) !== k.tree) return null;
    // 3: a ponta ja esta mesclada em HEAD, e o alvo so ganhou commits da propria execucao
    proofGit(wt, 'merge-base', '--is-ancestor', to, head);
    if (!ownRecordsOnly(wt, final.target, to, final.roadmapDir)) return null;
    // 4: HEAD so difere do revisado em arquivos de status ou relatorio, com a mesma entrada do alvo
    const records = new Set([`${dir}run.json`, `${dir}reviews.md`]);
    const accepted = statusPaths(roadmapConfig(wt, to, final.roadmapDir), final.roadmapDir);
    const entry = (ref, f) => proofGit(wt, 'ls-tree', '-z', '--full-tree', ref, '--', f);
    const fromTarget = (f) => {
      if (!accepted.has(f) && !RUN_REPORT.test(f)) return false;
      const here = entry(head, f);
      return here.startsWith('100644 blob ') && here === entry(to, f);
    };
    if (!changedPaths(wt, final.at, head).filter((f) => !records.has(f)).every(fromTarget)) return null;
    return { ...final, tree: k.tree, target: to, carriedFrom: { tree: final.tree, target: final.target } };
  } catch { return null; }
}

// Arquivo do prep no diretorio git comum: um por gatesKey, visto por todos os worktrees e fora do
// historico. null quando o gatesKey nao serve de nome de arquivo ou <repo> nao e um repositorio.
function prepFile(repo, gatesKey) {
  if (!/^[A-Za-z0-9_-]+$/.test(gatesKey)) return null;
  const common = gitOrNull(repo, 'rev-parse', '--path-format=absolute', '--git-common-dir');
  return common && join(common, `run-record-prep-${gatesKey}.json`);
}

function prep(repo, rawPayload, payloadFile) {
  const p = payloadFile !== undefined && payloadFile !== null ? readPayloadFile(payloadFile) : decodePayload(rawPayload);
  const object = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
  if (!text(p.targetHead) || !text(p.gatesKey) || !object(p.baseline)) fail(2, 'invalid payload');
  const file = prepFile(repo, p.gatesKey);
  if (!file) fail(2, 'invalid gatesKey or repository');
  writeFileSync(file, `${JSON.stringify(p)}\n`);
}

// Arquivo ausente ou ilegivel e o mesmo que nenhum.
function readPrep(repo, gatesKey) {
  const file = prepFile(repo, gatesKey);
  if (!file) return null;
  try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; }
}

function approve(wt, dir, E, stages, tip, rawPayload, payloadFile) {
  const list = stages.split(',').filter(Boolean);
  if (!list.length || list.some((s) => !STAGES.includes(s))) fail(2, USAGE);
  const payload = payloadFile !== undefined && payloadFile !== null ? readPayloadFile(payloadFile) : decodePayload(rawPayload);
  const k = key(wt, dir);
  const tree = payload.at === undefined ? k.tree : treeAt(wt, dir, payload.at);
  const run = k.recorded ?? { schema: 'run/1' };
  if (list.includes('spec')) run.spec = { spec: k.spec };
  if (list.includes('plan')) run.plan = { spec: k.spec, plan: k.plan };
  if (list.includes('final')) {
    // at e o commit revisado e roadmapDir a pasta de status: sem os dois, key nao transporta o final
    const at = payload.at ?? git(wt, 'rev-parse', 'HEAD').trim();
    run.final = { spec: k.spec, plan: k.plan, tree, target: tip === '-' ? null : tip, version: k.version, at, roadmapDir: payload.roadmapDir };
  }
  if (payload.prep) run.prep = payload.prep;
  // log e outPath dos gates sao caminhos locais: ficam no prep do diretorio git comum, nunca no run.json commitado.
  const gates = run.prep?.baseline?.gates;
  if (Array.isArray(gates)) for (const g of gates) { delete g?.log; delete g?.outPath; }
  writeRun(wt, dir, run, `${E}: run record (${list.join(',')})`, payload.trailer);
}

// Grava <dir>run.json e commita so esse arquivo.
function writeRun(wt, dir, run, subject, trailer) {
  const file = `${dir}run.json`;
  mkdirSync(join(wt, dir), { recursive: true });
  writeFileSync(join(wt, file), `${JSON.stringify(run, null, 2)}\n`);
  git(wt, 'add', '--', file);
  const tmp = mkdtempSync(join(tmpdir(), 'run-record-msg-'));
  try {
    const msgFile = join(tmp, 'msg.txt');
    writeFileSync(msgFile, `${subject}${text(trailer) ? `\n\n${trailer}` : ''}\n`);
    git(wt, 'commit', '-q', '-F', msgFile, '--', file);
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}

// So os campos nomeados entram no run.json commitado: nada de log de linha nem de comandos de preparo.
function stale(wt, dir, E, rawPayload, payloadFile) {
  const p = payloadFile !== undefined && payloadFile !== null ? readPayloadFile(payloadFile) : decodePayload(rawPayload);
  if (!validStale(p)) fail(2, 'invalid payload');
  const { headSha, br, target, targetTip, roadmapDir, beforeKey, fp, why } = p;
  const rows = p.rows.map(({ ac, command, exit }) => ({ ac, command, exit }));
  const run = key(wt, dir).recorded ?? { schema: 'run/1' };
  run.stale = { headSha, br, target, targetTip, roadmapDir, beforeKey, fp, rows, why, E, version: pluginVersion() };
  writeRun(wt, dir, run, `${E}: run record (stale)`, p.trailer);
}

function baseline(repo, target, gatesKey, specs) {
  const head = gitOrNull(repo, 'rev-parse', target);
  if (!head) process.exit(1);
  // base com array de gates so serve inteira verde; sem array, quem consome a julga
  const green = (gates) => !Array.isArray(gates) || gates.every((g) => !!g && g.ran !== false && g.exit === 0);
  // o prep a imprimir: o proprio quando targetHead e a ponta; transportado quando o alvo so ganhou
  // commits da propria execucao desde targetHead, o que exige uma base com gates medidos; senao null
  const match = (p) => {
    const gates = p?.baseline?.gates;
    if (!p || p.gatesKey !== gatesKey || !green(gates)) return null;
    if (p.targetHead === head) return p;
    if (!Array.isArray(gates) || !gates.length || !ownRecordsOnly(repo, p.targetHead, head, p.roadmapDir)) return null;
    return { ...p, targetHead: head, baseline: { ...p.baseline, headSha: head }, carriedFrom: p.targetHead };
  };
  const print = (p) => process.stdout.write(`${JSON.stringify(p)}\n`);
  const saved = match(readPrep(repo, gatesKey));
  if (saved) {
    print(saved);
    return;
  }
  for (const s of specs) {
    const i = s.indexOf(':');
    if (i < 1) fail(2, USAGE);
    const found = match(readRecorded(repo, s.slice(0, i), withSlash(s.slice(i + 1)))?.prep);
    if (found) {
      print(found);
      return;
    }
  }
  process.exit(1);
}

const [cmd, ...a] = process.argv.slice(2);
if (cmd === '--help' || cmd === '-h') {
  const out = a.includes('--json') ? JSON.stringify({ tool: 'run-record', commands: ['approve', 'stale', 'key', 'prep', 'baseline'], flags: ['--payload-file', '--help', '--json'] }) : USAGE;
  process.stdout.write(`${out}\n`);
} else if (cmd === 'approve' && a.length === 6) approve(a[0], withSlash(a[1]), a[2], a[3], a[4], a[5]);
else if (cmd === 'approve' && a.length === 7 && a[5] === '--payload-file') approve(a[0], withSlash(a[1]), a[2], a[3], a[4], null, a[6]);
else if (cmd === 'stale' && a.length === 4) stale(a[0], withSlash(a[1]), a[2], a[3]);
else if (cmd === 'stale' && a.length === 5 && a[3] === '--payload-file') stale(a[0], withSlash(a[1]), a[2], null, a[4]);
else if (cmd === 'key' && (a.length === 2 || a.length === 3)) process.stdout.write(`${JSON.stringify(signed(printedKey(a[0], withSlash(a[1]), a[2])))}\n`);
else if (cmd === 'prep' && a.length === 2) prep(a[0], a[1]);
else if (cmd === 'prep' && a.length === 3 && a[1] === '--payload-file') prep(a[0], null, a[2]);
else if (cmd === 'baseline' && a.length >= 3) baseline(a[0], a[1], a[2], a.slice(3));
else fail(2, USAGE);
