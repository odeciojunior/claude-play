// Relator do node --test usado pelo linux-run.mjs: so as falhas reais e as linhas de totais.
// O linux-run.mjs copia este arquivo para o diretorio da execucao no container, entao ele nao pode
// importar nada do repositorio.
import path from 'node:path';

const TOTALS = /^(tests|suites|pass|fail|cancelled|skipped|todo|duration_ms) [\d.]+$/;
const STDERR_LINES = 15;

export default async function* failuresReporter(source) {
  const stderr = new Map();
  for await (const { type, data } of source) {
    if (type === 'test:stderr') {
      const lines = (stderr.get(data.file) ?? []).concat(data.message.split('\n').filter(Boolean));
      stderr.set(data.file, lines.slice(-STDERR_LINES));
    } else if (type === 'test:fail') {
      const error = data.details?.error;
      // Uma suite que falha so porque um subteste falhou repetiria a falha.
      if (data.todo !== undefined || error?.failureType === 'subtestsFailed') continue;
      const file = data.file ? path.relative(process.cwd(), data.file).split(path.sep).join('/') : '?';
      const message = String(error?.cause?.message ?? error?.cause ?? error?.message ?? '');
      let text = `FAIL ${file}:${data.line ?? 0} ${data.name}\n`;
      text += `    ${message.split('\n').filter(Boolean).slice(0, 3).join(' | ').slice(0, 400)}\n`;
      // Arquivo que quebra fora de um teste so se explica pelo stderr dele.
      if (data.file && path.resolve(data.name) === path.resolve(data.file)) {
        for (const line of stderr.get(data.file) ?? []) text += `    stderr: ${line}\n`;
      }
      yield text;
    } else if (type === 'test:diagnostic' && !data.file && data.nesting === 0 && TOTALS.test(data.message)) {
      yield `# ${data.message}\n`;
    }
  }
}
