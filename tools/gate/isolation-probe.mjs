// As sondas do portao isolado (E167), uma por teste (doze). So passam dentro do portao:
//   node tools/gate/isolated-run.mjs tools/gate/isolation-probe.mjs
// O nome nao termina em .test.mjs para os globs padrao nao o pegarem fora do portao.
import test from 'node:test';

import { PROBES } from './isolated-run.mjs';

for (const probe of PROBES) test(probe.name, () => probe.check());
