#!/usr/bin/env node
// Le o resultado da CI (.github/workflows/tests.yml) para um commit (E167). So le o GitHub.
// Uso: node tools/gate/ci-status.mjs [<commit>]   (padrao: HEAD)
//
// Saida: 0 so com a execucao e os quatro jobs em success; 1 quando ela ou um deles falhou ou foi
// cancelado, um job falta ou aparece duas vezes, ou nao ha execucao para o SHA; 3 quando a execucao
// ainda nao terminou; 2 quando o git ou o gh falham.
// GATE_GH troca o binario gh.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

export const REQUIRED_JOBS = ['linux (node 24)', 'linux (node 26)', 'windows (node 24)', 'windows (node 26)'];

const WORKFLOW = 'tests.yml';
// Um run de pull_request testa um commit de merge, nao o SHA que vai ser publicado.
const EVENTS = ['push', 'workflow_dispatch'];
const TIMEOUT_MS = 60_000;

/** Chama sem shell e devolve o stdout; lanca com o motivo quando nao sai com 0. */
function output([bin, ...prefix], args, cwd) {
  const result = spawnSync(bin, [...prefix, ...args], {
    cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: TIMEOUT_MS, windowsHide: true,
    maxBuffer: 8 * 1024 * 1024,
  });
  if (result.status !== 0) {
    throw new Error(`${bin} ${args.slice(0, 2).join(' ')} falhou: ${result.error?.message ?? result.stderr.trim()}`);
  }
  return result.stdout;
}

export async function run({
  sha = 'HEAD', gh = [process.env.GATE_GH || 'gh'], git = ['git'], cwd = process.cwd(), log = console.log,
} = {}) {
  try {
    // Um argumento comecado por - seria lido como opcao.
    if (sha.startsWith('-')) throw new Error(`commit inválido: ${sha}`);
    const full = output(git, ['rev-parse', '--verify', '--end-of-options', `${sha}^{commit}`], cwd).trim();
    if (!/^[0-9a-f]{40}$/.test(full)) throw new Error(`o git não devolveu um SHA para ${sha}`);
    const runs = JSON.parse(output(gh, [
      'run', 'list', '--commit', full, '--workflow', WORKFLOW,
      '--json', 'databaseId,status,conclusion,url,event', '--limit', '20',
    ], cwd));
    const latest = runs.filter((item) => EVENTS.includes(item.event)).sort((a, b) => b.databaseId - a.databaseId)[0];
    if (!latest) {
      log(`nenhuma execução de ${WORKFLOW} por ${EVENTS.join(' ou ')} para ${full}`);
      return 1;
    }
    const { jobs } = JSON.parse(output(gh, ['run', 'view', String(latest.databaseId), '--json', 'jobs'], cwd));
    const results = REQUIRED_JOBS.map((name) => {
      const [job, ...others] = jobs.filter((item) => item.name === name);
      if (others.length) return { name, result: `duplicado (${others.length + 1} jobs)` };
      return { name, result: job ? job.conclusion || job.status : 'faltando' };
    });
    for (const { name, result } of results) log(`${name}: ${result}`);
    log(latest.url);
    if (latest.status !== 'completed') {
      log('a execução ainda não terminou');
      return 3;
    }
    // Um job fora dos quatro pode reprovar a execucao inteira.
    if (latest.conclusion !== 'success') {
      log(`a execução terminou com ${latest.conclusion}`);
      return 1;
    }
    return results.every((item) => item.result === 'success') ? 0 : 1;
  } catch (error) {
    log(`não consegui ler a CI: ${error.message}`);
    return 2;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  const args = process.argv.slice(2);
  if (args.length > 1) {
    console.error('uso: node tools/gate/ci-status.mjs [<commit>]');
    process.exitCode = 2;
  } else {
    process.exitCode = await run(args.length ? { sha: args[0] } : {});
  }
}
