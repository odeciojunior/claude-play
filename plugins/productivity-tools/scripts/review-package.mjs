#!/usr/bin/env node
// Gera um único arquivo de revisão para um intervalo de commits: cabeçalho (base, ponta,
// log do intervalo) seguido de `git diff base tip`. Uso: node review-package.mjs <repo> <base> <tip> <out>
// Com <tip> igual a WORKTREE o diff é `git diff base` na árvore de trabalho (0 commits, log vazio, sem arquivo não
// rastreado, sem conferir ancestralidade) e aceita `-- <arquivo>...` como pathspec.
// Numa pasta de saída chamada .pt-review grava um .gitignore com `*`, para nada dela aparecer no git.
// Sai com 0 e imprime JSON ok; sai com 1 e imprime {"ok":false,"error":...} se a ref não
// resolve ou a base não é ancestral da ponta (nada é gravado); sai com 2 se o uso estiver errado.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const GIT_OPTS = { encoding: 'utf8', maxBuffer: 1024 * 1024 * 512, stdio: ['ignore', 'pipe', 'pipe'] };

function git(repo, args) {
  return execFileSync('git', ['-C', repo, ...args], GIT_OPTS);
}

function resolveCommit(repo, ref) {
  return git(repo, ['rev-parse', '--verify', `${ref}^{commit}`]).trim();
}

function fail(message) {
  process.stdout.write(`${JSON.stringify({ ok: false, error: message })}\n`);
  process.exit(1);
}

// Another capture.mjs prune/sweep may remove the (empty) parent folder between the mkdir and the write: ENOENT recreates
// the folder and tries again, as saveEvidence in capture.mjs does. `io` is injectable for the test.
export function writePackage(out, text, io = { mkdirSync, writeFileSync }) {
  for (let attempt = 0; ; attempt++) {
    try {
      io.mkdirSync(dirname(out), { recursive: true });
      if (basename(dirname(out)) === '.pt-review') io.writeFileSync(join(dirname(out), '.gitignore'), '*\n', 'utf8');
      io.writeFileSync(out, text, 'utf8');
      return;
    } catch (e) {
      if (e.code !== 'ENOENT' || attempt >= 20) throw e;
    }
  }
}

export function buildPackage(repo, base, tip, out, files = []) {
  const worktree = tip === 'WORKTREE';
  let baseSha;
  let tipSha;
  try {
    baseSha = resolveCommit(repo, base);
  } catch {
    fail(`ref base não resolve: ${base}`);
  }
  if (worktree) tipSha = tip;
  else {
    try {
      tipSha = resolveCommit(repo, tip);
    } catch {
      fail(`ref ponta não resolve: ${tip}`);
    }
    try {
      git(repo, ['merge-base', '--is-ancestor', baseSha, tipSha]);
    } catch {
      fail(`a base ${base} não é ancestral da ponta ${tip}`);
    }
  }

  const range = `${baseSha}..${tipSha}`;
  const log = worktree ? '' : git(repo, ['log', '--format=%h %s', range]);
  const commits = worktree ? 0 : Number(git(repo, ['rev-list', '--count', range]).trim());
  const diff = git(repo, worktree ? ['diff', baseSha, '--', ...files] : ['diff', baseSha, tipSha]);

  const text = [
    '# Pacote de revisão',
    '',
    `Base: ${baseSha}`,
    `Ponta: ${tipSha}`,
    `Commits: ${commits}`,
    '',
    '## Log do intervalo',
    '',
    log.trimEnd(),
    '',
    '## Diff',
    '',
    diff,
  ].join('\n');

  writePackage(out, text);
  const data = Buffer.from(text, 'utf8');
  const bytes = data.length;
  const sha256 = createHash('sha256').update(data).digest('hex');
  const newlines = text.split('\n').length - 1;
  const lines = newlines + (text.endsWith('\n') ? 0 : 1);
  return { ok: true, path: out, base: baseSha, tip: tipSha, commits, bytes, sha256, lines };
}

function main(argv) {
  const [repo, base, tip, out, sep, ...files] = argv;
  const paths = tip === 'WORKTREE' && sep === '--' && files.length > 0;
  if (argv.length !== 4 && !paths) {
    process.stderr.write('uso: node review-package.mjs <repo> <base> <tip> <out> | <repo> <base> WORKTREE <out> [-- <arquivo>...]\n');
    process.exit(2);
  }
  const result = buildPackage(repo, base, tip, out, files);
  process.stdout.write(`${JSON.stringify(result)}\n`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main(process.argv.slice(2));
}
