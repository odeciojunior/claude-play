// Relator do node --test usado pelo isolated-run.mjs: uma linha por teste pulado. Nao ha evento
// test:skip: o pulado chega como test:pass (ou test:fail) com data.skip igual a true ou ao motivo.
// Marca tambem com VAZIO o arquivo sem nenhum teste, que o node conta como um teste que passa e que
// leva o proprio caminho como nome.
// O portao copia este arquivo para a pasta da execucao, entao ele nao pode importar nada do repositorio.
import path from 'node:path';

export default async function* skipsReporter(source) {
  for await (const { type, data } of source) {
    if (type !== 'test:pass' && type !== 'test:fail') continue;
    const file = data.file ? path.relative(process.cwd(), data.file).split(path.sep).join('/') : '?';
    if (data.skip === undefined || data.skip === false) {
      if (type === 'test:pass' && data.nesting === 0 && data.file && path.resolve(data.name) === path.resolve(data.file)) {
        yield `VAZIO ${file}\n`;
      }
      continue;
    }
    const given = typeof data.skip === 'string' ? data.skip.split('\n').filter(Boolean).join(' | ') : '';
    yield `SKIP ${file}:${data.line ?? 0} ${data.name} -- ${given || 'sem motivo'}\n`;
  }
}
