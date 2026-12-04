#!/usr/bin/env node
// E23: registro da execucao (run.json) na branch do entregavel.
//   approve <wt> <dir> <E> <stages> <tip|-> <payload>  grava e commita so run.json (fusao); final
//                                                      leva a versao do plugin e, com payload.at (SHA
//                                                      completo, ancestral de HEAD), a arvore desse
//                                                      commit em vez da de HEAD; at invalido sai 2
//                                                      sem gravar nada
//   key <wt> <dir>                                      imprime { recorded, spec, plan, tree, version,
//                                                      digest }; digest e o FNV do JSON canonico do
//                                                      resto, para conferir a copia feita por agente
//   prep <repo> <payload>                              grava o prep no diretorio git comum, sem commit
//   baseline <repo> <target> <gatesKey> [<branch:dir>...] imprime o prep que confere (o do arquivo
//                                                      gravado por prep, senao o dos run.json dos pares
//                                                      dados), ou sai 1; sem par, le so o arquivo;
//                                                      prep com gate vermelho (ran false ou exit != 0
//                                                      em baseline.gates) e recusado
// Uso invalido sai 2. Git por execFileSync, sem shell.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, writeFileSync, rmSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { canon, fnv1a } from '../lib/plan-digest.mjs';

const USAGE = 'usage: run-record.mjs approve <wt> <dir> <E> <stages> <tip|-> <payload> | key <wt> <dir> | prep <repo> <payload> | baseline <repo> <target> <gatesKey> [<branch:dir>...]';
const STAGES = ['spec', 'plan', 'final'];

const git = (wt, ...a) => execFileSync('git', ['-C', wt, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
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
function treeKey(wt, dir, ref = 'HEAD') {
  const skip = new Set([`${dir}run.json`, `${dir}reviews.md`]);
  const lines = git(wt, 'ls-tree', '-r', ref).split('\n').filter((l) => {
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

// Arquivo do prep no diretorio git comum: um por gatesKey, visto por todos os worktrees e fora do
// historico. null quando o gatesKey nao serve de nome de arquivo ou <repo> nao e um repositorio.
function prepFile(repo, gatesKey) {
  if (!/^[A-Za-z0-9_-]+$/.test(gatesKey)) return null;
  const common = gitOrNull(repo, 'rev-parse', '--path-format=absolute', '--git-common-dir');
  return common && join(common, `run-record-prep-${gatesKey}.json`);
}

function prep(repo, rawPayload) {
  const p = decodePayload(rawPayload);
  const text = (v) => typeof v === 'string' && v !== '';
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

function approve(wt, dir, E, stages, tip, rawPayload) {
  const list = stages.split(',').filter(Boolean);
  if (!list.length || list.some((s) => !STAGES.includes(s))) fail(2, USAGE);
  const payload = decodePayload(rawPayload);
  const k = key(wt, dir);
  const tree = payload.at === undefined ? k.tree : treeAt(wt, dir, payload.at);
  const run = k.recorded ?? { schema: 'run/1' };
  if (list.includes('spec')) run.spec = { spec: k.spec };
  if (list.includes('plan')) run.plan = { spec: k.spec, plan: k.plan };
  if (list.includes('final')) run.final = { spec: k.spec, plan: k.plan, tree, target: tip === '-' ? null : tip, version: k.version };
  if (payload.prep) run.prep = payload.prep;
  // log e outPath dos gates sao caminhos locais: ficam no prep do diretorio git comum, nunca no run.json commitado.
  const gates = run.prep?.baseline?.gates;
  if (Array.isArray(gates)) for (const g of gates) { delete g?.log; delete g?.outPath; }
  const file = `${dir}run.json`;
  mkdirSync(join(wt, dir), { recursive: true });
  writeFileSync(join(wt, file), `${JSON.stringify(run, null, 2)}\n`);
  git(wt, 'add', '--', file);
  const tmp = mkdtempSync(join(tmpdir(), 'run-record-msg-'));
  try {
    const msgFile = join(tmp, 'msg.txt');
    const trailer = typeof payload.trailer === 'string' && payload.trailer ? `\n\n${payload.trailer}` : '';
    writeFileSync(msgFile, `${E}: run record (${list.join(',')})${trailer}\n`);
    git(wt, 'commit', '-q', '-F', msgFile, '--', file);
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}

function baseline(repo, target, gatesKey, specs) {
  const head = gitOrNull(repo, 'rev-parse', target);
  if (!head) process.exit(1);
  // base com array de gates so serve inteira verde; sem array, quem consome a julga
  const green = (gates) => !Array.isArray(gates) || gates.every((g) => !!g && g.ran !== false && g.exit === 0);
  const matches = (p) => !!p && p.targetHead === head && p.gatesKey === gatesKey && green(p.baseline?.gates);
  const print = (p) => process.stdout.write(`${JSON.stringify(p)}\n`);
  const saved = readPrep(repo, gatesKey);
  if (matches(saved)) {
    print(saved);
    return;
  }
  for (const s of specs) {
    const i = s.indexOf(':');
    if (i < 1) fail(2, USAGE);
    const rec = readRecorded(repo, s.slice(0, i), withSlash(s.slice(i + 1)));
    if (matches(rec && rec.prep)) {
      print(rec.prep);
      return;
    }
  }
  process.exit(1);
}

const [cmd, ...a] = process.argv.slice(2);
if (cmd === 'approve' && a.length === 6) approve(a[0], withSlash(a[1]), a[2], a[3], a[4], a[5]);
else if (cmd === 'key' && a.length === 2) process.stdout.write(`${JSON.stringify(signed(key(a[0], withSlash(a[1]))))}\n`);
else if (cmd === 'prep' && a.length === 2) prep(a[0], a[1]);
else if (cmd === 'baseline' && a.length >= 3) baseline(a[0], a[1], a[2], a.slice(3));
else fail(2, USAGE);
