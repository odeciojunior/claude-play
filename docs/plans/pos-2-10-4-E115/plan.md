# Plano E115 -- Totais e execução verde do vitest no test-extract

O `test-extract.mjs` entrega `failedNames: []` numa execução verde e única do vitest e `null` com falha ou exit diferente de 0 (spec, R1; DEC-033). A saída de `node --test` não muda. São quatro tarefas em sequência: fixar o comportamento do node antes de mexer, implementar o vitest com teste primeiro, corrigir os achados da revisão final (spec, R5, R6) e reduzir a lista do vitest ao verde (DEC-033). As tarefas 2 e 3 já foram executadas e ficam como registro: no que falam da leitura dos nomes que falharam, a tarefa 4 as substitui.

## Execução

- Worktree própria criada sobre `release/pos-2.10.4`; todos os comandos rodam a partir da raiz dela.
- Entre E115, E111, E109 e E113, o E115 integra primeiro.
- Os gates de pronto, de `docs/plans/pos-2-10-4-pre-merge-gates.json` (G2 a G7), ficam com o orquestrador, na fila de integração.
- A suíte também roda no Windows: fixtures montadas como lista de linhas unida por `'\n'`, caminhos de arquivo reais com `path.join`, nenhum comando de shell nos testes novos.

## Tarefas

### Tarefa 1: Fixar o extrato do node --test antes da mudança

Só acrescenta o teste "E115 AC2" ao fim de `plugins/productivity-tools/scripts/test-extract.test.mjs`. Ele descreve o comportamento atual e passa na primeira execução, com o `test-extract.mjs` ainda intocado.

- `SPEC_PLAIN` e `SPEC_SGR` (`test-extract.test.mjs:150-181`), com exit 1: conferir com `assert.deepEqual` o extrato completo, igual nos dois: `format: 'node-spec'`, `total: 3`, `pass: 1`, `fail: 2`, `skipped: 0`, `failedNames: ['falha dois', 'falha um']`.
- Suíte real em `tap` e em `spec`, pelo `run(reporter, source)` (`test-extract.test.mjs:27-40`). A fonte é uma variante de `SUITE` (`test-extract.test.mjs:12-25`) em que a mensagem de erro de `FAIL_C` tem várias linhas, entre elas o texto abaixo. A constante `SUITE` original não muda.

```text
⎯⎯ Failed Tests 1 ⎯⎯
 FAIL  x > y
```

- Esperado nos dois repórteres, igual ao teste `test-extract.test.mjs:42-51`: `exit: 1`, `total: 63`, `pass: 60`, `fail: 3`, `skipped: 0`, `failedNames: ['FAIL_A', 'FAIL_B', 'FAIL_C']`, com o `format` de cada repórter.
- Conferir também, com `assert.match` sobre `stripAnsi(text)`, que a linha `FAIL  x > y` aparece na saída, para o teste não passar sem o texto com cara de vitest.

Commit: `test(productivity-tools): E115 fixa o extrato do node --test`.

### Tarefa 2: Ler os nomes que falharam no vitest

Arquivos: `plugins/productivity-tools/scripts/test-extract.mjs`, o teste dele e o comentário de `plugins/productivity-tools/scripts/capture.mjs:541`.

**Passo 1, testes vermelhos.** No fim de `test-extract.test.mjs`, escrever as fixtures sintéticas à mão (repositório público: nada copiado de projeto privado). A fixture sem cor do "E115 AC1" é:

```text
 RUN  v4.1.12 /proj

 ❯ src/soma.test.ts (5 tests | 2 failed) 8ms
     ✓ passa um 1ms
     × falha um 3ms
     × falha dois 1ms
     ✓ passa dois 0ms
     ✓ passa três 0ms

⎯⎯⎯⎯⎯⎯⎯ Failed Tests 2 ⎯⎯⎯⎯⎯⎯⎯

 FAIL  src/soma.test.ts > soma > falha um
AssertionError: expected 2 to be 3
 ❯ src/soma.test.ts:8:20

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[1/2]⎯

 FAIL  src/soma.test.ts > soma > falha dois
AssertionError: expected 1 to be 0
 ❯ src/soma.test.ts:12:20

 FAIL  src/soma.test.ts > soma > falha dois
Error: segundo erro do mesmo teste
 ❯ src/soma.test.ts:13:11

⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[2/2]⎯

 Test Files  1 failed (1)
      Tests  2 failed | 3 passed (5)
   Start at  10:00:00
   Duration  200ms
```

A versão colorida tem as mesmas linhas com SGR, no estilo das constantes de `test-extract.test.mjs:126-149`: ao menos o cabeçalho `Failed Tests 2` (traços em `\x1b[31m`, título em `\x1b[1m\x1b[41m`), cada linha `FAIL` (selo em `\x1b[41m\x1b[1m`, os ` > ` em `\x1b[2m`), os separadores e as duas linhas do resumo. Cada sequência aberta é fechada, e `stripAnsi` da versão colorida tem de dar exatamente o texto sem cor (conferir isso no próprio teste).

Testes novos:

- "E115 AC1" (cobre C4): nas duas versões, exit 1, extrato completo `{ format: 'vitest', exit: 1, total: 5, pass: 3, fail: 2, skipped: 0, failedNames: ['src/soma.test.ts > soma > falha dois', 'src/soma.test.ts > soma > falha um'] }`.
- Toda fixture de C1, C2, C2b, C3, C6 e R1 traz o cabeçalho `⎯⎯⎯⎯⎯⎯⎯ Failed Tests N ⎯⎯⎯⎯⎯⎯⎯` com N igual a `fail` sempre que `fail` for maior que 0. Cada teste que espera `null` confere antes um controle: a mesma fixture sem a condição testada dá a lista (ou `[]` com fail 0 e exit 0). Assim o `null` vem da condição, e não da contagem.
- "E115 C1": `Tests  1 failed | 2 passed (3)`, seção `Failed Tests 1` com a mesma linha `FAIL` duas vezes; `fail` 1 e um nome só.
- "E115 C2": exit 1, cabeçalho `Failed Suites 1` com a linha `FAIL` do arquivo, `Tests  3 passed (3)`; `failedNames` null e totais da linha `Tests`.
- "E115 C2b": exit 1, cabeçalho `Failed Suites 1` com a linha `FAIL` de outro arquivo, seguido da seção `Failed Tests 1` com uma linha `FAIL` e `Tests  1 failed | 2 passed (3)`; `failedNames` null. Controle: sem o bloco `Failed Suites`, a lista tem o nome.
- "E115 C3": `Tests  2 failed | 1 passed (3)` com uma só linha `FAIL` na seção; `failedNames` null.
- "E115 C6": exit 1, `Tests  1 failed | 2 passed (3)`, a seção `Failed Tests 1` com a linha `FAIL` do teste, cabeçalho `Unhandled Errors` e a linha de resumo `     Errors  1 error`; `failedNames` null e totais da linha `Tests`. O cabeçalho `Unhandled Errors` e a linha `     Errors  1 error` são conferidos juntos e um de cada vez, cada um contra o controle sem os dois, que dá a lista.
- "E115 R1": `Tests  3 passed (3)` sem seção de falhas; exit 1 dá `null` e a mesma saída com exit 0 dá `[]`.
- "E115 limites da seção": a fixture sem cor do AC1, com uma linha ` FAIL  src/soma.test.ts > soma > antes` antes do cabeçalho `Failed Tests 2` (como saída `stdout |` de um teste) e uma linha ` FAIL  src/soma.test.ts > soma > depois` depois de `   Duration  200ms`. O extrato é idêntico ao do AC1.

Ajustar o valor esperado de `failedNames` de `null` para `[]` em "E44 AC1" (`test-extract.test.mjs:188-192`) e em "E60 AC3 (b)" (`test-extract.test.mjs:939-944`) (spec, R2). "E44 C1" (`:194`), "E60 AC4" (`:967`), "E44 allTestNames" (`:221`) e "E44 C4" de `capture.test.mjs:1113` ficam como estão. Nenhum teste é apagado nem renomeado. Rodar o arquivo e ver falhar.

**Passo 2, implementação.** Em `test-extract.mjs`:

- Função nova `vitestNames(lines, counts, exit)`, que devolve lista ordenada sem repetição ou `null`. O ramo `format === 'vitest'` (`test-extract.mjs:166`) passa a usá-la.
- Os padrões de seção viram constantes ao lado de `VITEST_TESTS` (`test-extract.mjs:65`): os dois padrões de cabeçalho e o de `FAIL` são os da spec (seção Design, AC1); mais o da linha de resumo `Test Files`, o dos cabeçalhos `Failed Suites` e `Unhandled Errors` (com ou sem contagem) e o da linha de resumo `Errors N error(s)`.
- A linha de resumo é a última que casa `VITEST_TESTS`, achada dentro da função (R2 deste plano). A seção começa na última linha `Failed Tests N` antes dela e termina no primeiro cabeçalho de seção ou linha `Test Files`/`Tests` seguinte.
- A lista só sai quando as condições de R1 da spec valem: nomes únicos em número igual a `counts.fail`, nenhum cabeçalho `Failed Suites` ou `Unhandled Errors` nem linha de resumo `Errors` na saída, e não ser o caso de exit diferente de 0 com fail 0.
- `runnerSummary` (`test-extract.mjs:103-113`), `vitestSummary`, os ramos do node e `allTestNames` (`test-extract.mjs:151-157`) não mudam.
- Atualizar o cabeçalho (`test-extract.mjs:2-4`) e o comentário de `capture.mjs:541`: no vitest `failedNames` só é `null` quando a lista não é confiável. Em `capture.mjs` muda só o comentário.

Rodar os checks e ver passar.

Commit: `feat(productivity-tools): E115 test-extract le os nomes que falharam no vitest`.

### Tarefa 3: Corrigir os achados da revisão final

Arquivos: `plugins/productivity-tools/scripts/test-extract.mjs`, `plugins/productivity-tools/scripts/test-extract.test.mjs`, `plugins/productivity-tools/scripts/capture.test.mjs` e `plugins/productivity-tools/skills/roadmap-release/references/config.md`. `capture.mjs`, `roadmap-release.js`, `coordinator.js` e `lib/` não mudam.

**Passo 1, testes vermelhos.** No fim de `test-extract.test.mjs`, depois do teste "E115 limites da secao", acrescentar os quatro testes abaixo, com os helpers que já existem no arquivo (`vtOutput`, `vtSection`, `vtCounts`, `VT_UM`, `VT_ONE`, `removedRepo`, `SPEC_ENTRIES`, `PLAN_ENTRIES`):

```js
test('E115 C7: duas execucoes do vitest na mesma captura dao null', () => {
  const runA = vtOutput({ sections: vtSection('Failed Tests 1', 'src/a.test.ts > nova falha'), tests: '1 failed | 9 passed (10)' });
  const runB = vtOutput({ sections: vtSection('Failed Tests 1', VT_UM), tests: VT_ONE });
  assert.deepEqual(extractTests(runB, 1).failedNames, [VT_UM]);
  assert.deepEqual(extractTests([runA, runB].join('\n'), 1), { ...vtCounts(3, 2, 1), failedNames: null });
  const greenA = vtOutput({ tests: '10 passed (10)' });
  assert.deepEqual(extractTests([greenA, runB].join('\n'), 1), { ...vtCounts(3, 2, 1), failedNames: null });
  const crashed = [' RUN  v4.1.12 /proj', '', 'Error: configuracao invalida'].join('\n');
  assert.deepEqual(extractTests([crashed, runB].join('\n'), 1), { ...vtCounts(3, 2, 1), failedNames: null });
});

test('E115 C8: resumo do node --test antes do vitest da null', () => {
  const runB = vtOutput({ sections: vtSection('Failed Tests 1', VT_UM), tests: VT_ONE });
  const spec = ['✖ nova falha do node (1ms)', 'ℹ tests 3', 'ℹ suites 0', 'ℹ pass 2', 'ℹ fail 1', 'ℹ skipped 0'];
  const tap = ['TAP version 13', 'not ok 1 - nova falha do node', '1..1', '# tests 1', '# pass 0', '# fail 1'];
  for (const [label, node] of [['spec', spec], ['tap', tap]]) {
    assert.deepEqual(extractTests([...node, runB].join('\n'), 1), { ...vtCounts(3, 2, 1), failedNames: null }, label);
  }
});

test('E115 C9: contagem do cabecalho Failed Tests diferente de fail da null', () => {
  const output = (title) => vtOutput({ sections: vtSection(title, VT_UM), tests: VT_ONE });
  assert.deepEqual(extractTests(output('Failed Tests 1'), 1).failedNames, [VT_UM]);
  assert.deepEqual(extractTests(output('Failed Tests 2'), 1), { ...vtCounts(3, 2, 1), failedNames: null });
});

test('E115 C11: removed com saida do vitest marca cada par como nao verificado', () => {
  const green = vtOutput({ tests: '2 passed (2)' });
  const r = removedRepo(SPEC_ENTRIES, PLAN_ENTRIES, { output: green });
  try {
    const { code, json, stdout } = r.call(['--single-tests-gate']);
    assert.equal(code, 0, stdout);
    assert.equal(json.verified, 0);
    const why = Object.fromEntries(json.unverified.map((u) => [u.name, u.reason]));
    const notListed = 'a saída gravada não lista os testes que rodam (só node --test lista)';
    for (const name of ['single removed', 'g1', 'g2', 'g3', 'com "aspas" e \\ barra', 'crlf one', 'moved']) assert.equal(why[name], notListed, name);
    assert.match(why.stays, /continua no arquivo em HEAD/);
    assert.match(why.dup, /2 vezes/);
  } finally {
    fs.rmSync(r.dir, { recursive: true, force: true });
  }
});
```

No fim de `capture.test.mjs`, acrescentar o teste abaixo (cobre C10; usa `withRepo`, `runCli` e `fwd`, que o arquivo já tem; nenhum comando de shell):

```js
test('E115 C10: o vitest escreve a secao Failed Tests em stderr e o resumo em stdout', () => {
  withRepo((repo) => {
    const section = ['', '⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯', '', ' FAIL  src/soma.test.ts > soma > falha um', 'AssertionError: expected 2 to be 3', '', '⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[1/1]⎯', ''].join('\n');
    const summary = (tests) => ['', ' Test Files  1 failed (1)', `      Tests  ${tests}`, '   Start at  10:00:00', '   Duration  200ms', ''].join('\n');
    const cases = [
      ['dividido', 'process.stderr.write', '1 failed | 2 passed (3)', 1, null],
      ['junto', 'process.stdout.write', '1 failed | 2 passed (3)', 1, ['src/soma.test.ts > soma > falha um']],
      ['verde', null, '3 passed (3)', 0, []],
    ];
    for (const [label, sink, tests, exit, names] of cases) {
      const script = path.join(repo, `vitest-${label}.js`);
      const body = [
        `process.stdout.write(${JSON.stringify(' RUN  v4.1.12 /proj\n')});`,
        sink ? `${sink}(${JSON.stringify(section)});` : '',
        `process.stdout.write(${JSON.stringify(summary(tests))});`,
        `process.exitCode = ${exit};`,
        '',
      ].join('\n');
      fs.writeFileSync(script, body);
      const r = runCli(['run', '--nonce', `E115-${label}`, '--task', 'E115-T3', '--cwd', fwd(repo), '--tests', '--brief', '--', 'node', script]);
      assert.equal(r.code, exit, r.stderr);
      const o = JSON.parse(r.stdout);
      assert.deepEqual(o.extract.failedNames, names, label);
      if (label === 'dividido') assert.ok(o.stderrBytes > 0);
    }
  });
});
```

Rodar `node --test plugins/productivity-tools/scripts/test-extract.test.mjs` e ver falhar exatamente C7, C8, C9 e C11. O C10 de `capture.test.mjs` já passa antes da mudança (ele fixa a divisão dos fluxos, R5).

**Passo 2, implementação.** Em `test-extract.mjs`, só estas mudanças:

1. Na constante `VITEST_FAILED_TESTS`, capturar a contagem: `/^\s*⎯+\s*Failed Tests\s+(\d+)\s*⎯+\s*$/`.
2. Logo depois de `VITEST_ERRORS`, acrescentar:

```js
// Cabecalho de uma execucao do vitest (RUN ou DEV seguido da versao).
const VITEST_RUN = /^\s*(?:RUN|DEV)\s+v\d/;
```

3. Em `vitestNames`, trocar o comentário de cima por `// Nomes da unica secao Failed Tests antes do resumo, ou null quando a lista nao e confiavel: nomes unicos em numero diferente de fail` e `// ou da contagem do cabecalho, falha que fail nao conta, exit diferente de 0 com fail 0, mais de uma execucao do vitest ou resumo do node na saida.` e, depois da linha `if (lines.some((l) => VITEST_UNCOUNTED.test(l) || VITEST_ERRORS.test(l))) return null;`, acrescentar:

```js
  const count = (re) => lines.filter((l) => re.test(l)).length;
  if (count(VITEST_TESTS) > 1 || count(VITEST_FILES) > 1 || count(VITEST_RUN) > 1 || count(VITEST_FAILED_TESTS) > 1) return null;
  if (nodeBlocks(lines).length > 0) return null;
```

e, depois da linha `const start = ...`, acrescentar:

```js
  if (start >= 0 && Number(VITEST_FAILED_TESTS.exec(lines[start])[1]) !== counts.fail) return null;
```

4. Em `removedCommand`, trocar `const running = new Set(allTestNames(outBuf.toString('utf8')).map(nameKey));` por:

```js
  const outText = outBuf.toString('utf8');
  // So o node --test lista os testes que rodaram (allTestNames); em outra saida a checagem abaixo nao vale (spec, R6).
  const listsRunning = ['node-tap', 'node-spec'].includes(runnerSummary(stripAnsi(outText).split(/\r?\n/))?.format);
  const running = new Set(allTestNames(outText).map(nameKey));
```

e, logo antes da linha `if (running.has(nameKey(p.name))) { bad('o teste ainda roda na saída da branch'); continue; }`, acrescentar:

```js
    if (!listsRunning) { bad('a saída gravada não lista os testes que rodam (só node --test lista)'); continue; }
```

Em `config.md`, no fim do item que começa com `` - `kind` is `exit` ``, depois de `` `{ name, ran, exit, total, skipped, failedNames }`). ``, acrescentar na mesma linha: `` For a vitest `tests` gate, end `cmd` with `2>&1`: vitest 4 writes the failed-test names to stderr and the summary to stdout, and the extract reads stdout only, so without it a red vitest gate falls back to the agent's figures (a green one still uses the script's). ``

Nenhum teste existente muda de valor esperado. Rodar os checks e ver passar.

Commit: `fix(productivity-tools): E115 nomes do vitest so com uma execucao e removed sem lista do vitest`.

Conferir com `git diff --name-only release/pos-2.10.4...HEAD` que só mudaram `plugins/productivity-tools/scripts/test-extract.mjs`, `plugins/productivity-tools/scripts/test-extract.test.mjs`, `plugins/productivity-tools/scripts/capture.mjs`, `plugins/productivity-tools/scripts/capture.test.mjs`, `plugins/productivity-tools/skills/roadmap-release/references/config.md` e os arquivos de `docs/plans/pos-2-10-4-E115/`.

### Tarefa 4: Reduzir a lista do vitest ao verde (DEC-033)

Arquivos: `plugins/productivity-tools/scripts/test-extract.mjs`, `plugins/productivity-tools/scripts/test-extract.test.mjs`, `plugins/productivity-tools/scripts/capture.test.mjs`, o comentário de `plugins/productivity-tools/scripts/capture.mjs:541` e `plugins/productivity-tools/skills/roadmap-release/references/config.md`. `roadmap-release.js`, `coordinator.js` e `lib/` não mudam.

**Passo 1, testes vermelhos.** Em `test-extract.test.mjs`, reescrever o trecho que vai de `const VT_AC1_EXTRACT = ` até a linha anterior a `test('E115 C11:`. As fixtures `VT_AC1` e `VT_AC1_SGR` ficam, e o comentário de seção acima delas passa a falar da lista vazia só no verde.

- `VT_AC1_EXTRACT` passa a ter `failedNames: null`. Entram os helpers `VT_GREEN` (resumo `3 passed (3)`), `vtGreen(total)` (extrato verde sem `failedNames`) e `VT_RED` (`Failed Tests 1` com `Tests  1 failed | 2 passed (3)`).
- "E115 AC1" (cobre C4): a fixture com duas falhas, sem cor e com SGR, com exit 1, dá `failedNames: null` e totais 5/3/2/0; `VITEST_PASS`, `VITEST_PASS_SGR` e `VT_GREEN`, com exit 0, dão `failedNames: []`.
- "E115 C1" (cobre C1, C3 e C9): `VT_RED` com exit 1, 0 e `null`, dois erros do mesmo teste e `Failed Tests 2` com as duas linhas `FAIL`: sempre `null`.
- "E115 C2" e "E115 R1" não mudam.
- "E115 C6": `VT_GREEN` dá `[]`; com o cabeçalho `Unhandled Errors`, a linha `Errors  1 error` ou os dois, exit 0, dá `null`.
- "E115 C7": duas execuções verdes, ou só outra linha `Tests`, só outra `Test Files` ou só outro `RUN v` antes de `VT_GREEN`, exit 0, dão `null`.
- "E115 C8": resumo verde do node (spec e tap) antes de `VT_GREEN`, exit 0, dá `null`.
- "E115 C12": exit 1 com partida do vitest que falha num workspace, config que não carrega, jest que falha antes, depois ou no meio, e limiar de cobertura, junto de `VT_RED` ou `VT_GREEN`: `null`, com os totais da linha `Tests` do vitest.
- Somem "E115 C2b", "E115 C3", "E115 C9" e "E115 limites da secao", que só existem nesta branch e ficam cobertos por "E115 C1" e "E115 C12".

Em `capture.test.mjs`, no teste C10: o título passa a ser `E115 C10: vitest vermelho da null com a secao Failed Tests em stderr ou em stdout, e verde da lista vazia` e o caso `junto` passa a esperar `null`.

Falham antes da implementação: AC1, C1, C12 e o C10. C2, R1, C6, C7 e C8 passam antes e depois, porque fixam condições que a tarefa 3 já pôs no código.

**Passo 2, implementação.** Em `test-extract.mjs`:

- Apagar `VITEST_FAILED_TESTS`, `VITEST_SECTION`, `VITEST_FAIL` e o comentário delas.
- Trocar `vitestNames` e o comentário dela por:

```js
// Lista vazia so quando a saida e de uma unica execucao verde do vitest: exit 0, nenhum teste falhou, nenhuma falha que a linha Tests nao conta
// e nenhum resumo do node. Com exit diferente de 0 ou teste que falhou devolve null: o texto nao prova que os nomes lidos explicam o exit.
function vitestNames(lines, counts, exit) {
  if (exit !== 0 || counts.fail !== 0) return null;
  if (lines.some((l) => VITEST_UNCOUNTED.test(l) || VITEST_ERRORS.test(l))) return null;
  const count = (re) => lines.filter((l) => re.test(l)).length;
  if (count(VITEST_TESTS) > 1 || count(VITEST_FILES) > 1 || count(VITEST_RUN) > 1) return null;
  if (nodeBlocks(lines).length > 0) return null;
  return [];
}
```

- Linha 4 do cabeçalho: `// Puro: o exit vem de quem chama. No vitest failedNames e [] numa execucao verde e unica, e null em qualquer outro caso: os nomes que falharam nao sao lidos (vitestNames).`
- Comentário de `VITEST_UNCOUNTED`: `// Falhas que a linha Tests nao conta: com uma delas na saida nao ha lista.`

Em `capture.mjs:541`, só o comentário: `// No vitest failedNames e [] (execucao verde e unica) ou null: sem lista nao ha o que cortar.`

Em `config.md`, trocar a frase que começa em "For a vitest `tests` gate, end `cmd` with `2>&1`" por: `` For a vitest `tests` gate the extract supplies the figures only for a green run (exit 0, no failed test, a single vitest run in the output); a red vitest gate always uses the agent's figures. ``

O `removed` (spec, R6) e o teste C11 ficam como estão. Rodar os checks e ver passar.

Commit: `fix(productivity-tools): E115 vitest so entrega lista vazia no verde`.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E115",
  "title": "Totais e execução verde do vitest no test-extract",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-10-4/",
  "constraints": [
    "Executar numa worktree própria sobre release/pos-2.10.4; entre E115, E111, E109 e E113, o E115 integra primeiro.",
    "Não mudar roadmap-release.js, coordinator.js nem módulo algum de plugins/productivity-tools/lib/ (REQ-003, DEC-020).",
    "Repositório público: toda saída de vitest usada em teste é sintética, escrita à mão; nada de saída de projeto privado.",
    "Não subir a versão do plugin (DEC-042).",
    "Não editar a pasta do roadmap.",
    "A suíte também roda no Windows: os testes novos não dependem de shell, de separador de caminho nem de fim de linha da plataforma.",
    "Rodar apenas os testes que as tarefas pedem; os gates G2 a G7 ficam com o orquestrador, na fila de integração."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "Fixar o extrato do node --test antes da mudança",
      "deps": [],
      "files": {
        "create": [],
        "modify": [],
        "test": ["plugins/productivity-tools/scripts/test-extract.test.mjs"]
      },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": ["AC2", "C5"],
      "testFirst": { "exempt": "conformidade: o teste fixa o extrato do node --test que já existe e passa na primeira execução" },
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 1, "reasoning": 1, "blast": 0, "verifiability": 1 },
      "checks": [
        { "cmd": "node --test plugins/productivity-tools/scripts/test-extract.test.mjs", "expect": "exit 0" }
      ]
    },
    {
      "n": 2,
      "title": "Ler os nomes que falharam no vitest",
      "deps": [1],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/scripts/test-extract.mjs",
          "plugins/productivity-tools/scripts/capture.mjs"
        ],
        "test": ["plugins/productivity-tools/scripts/test-extract.test.mjs"]
      },
      "writes": [],
      "produces": ["vitestNames(lines, counts, exit) -> string[] | null"],
      "consumes": [],
      "covers": ["AC1", "C1", "C2", "C3", "C4", "C6"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 0, "reasoning": 1, "blast": 1, "verifiability": 1 },
      "checks": [
        { "cmd": "node --test plugins/productivity-tools/scripts/test-extract.test.mjs", "expect": "exit 0" },
        { "cmd": "node --test plugins/productivity-tools/scripts/capture.test.mjs", "expect": "exit 0" },
        { "cmd": "node --test plugins/productivity-tools/scripts/encoding.test.mjs plugins/productivity-tools/scripts/independence.test.mjs", "expect": "exit 0" }
      ]
    },
    {
      "n": 3,
      "title": "Corrigir os achados da revisão final",
      "deps": [2],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/scripts/test-extract.mjs",
          "plugins/productivity-tools/skills/roadmap-release/references/config.md"
        ],
        "test": [
          "plugins/productivity-tools/scripts/test-extract.test.mjs",
          "plugins/productivity-tools/scripts/capture.test.mjs"
        ]
      },
      "writes": [],
      "produces": [],
      "consumes": [{ "task": 2, "sig": "vitestNames(lines, counts, exit) -> string[] | null" }],
      "covers": ["C7", "C8", "C9", "C10", "C11"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 0, "reasoning": 1, "blast": 1, "verifiability": 1 },
      "checks": [
        { "cmd": "node --test plugins/productivity-tools/scripts/test-extract.test.mjs", "expect": "exit 0" },
        { "cmd": "node --test plugins/productivity-tools/scripts/capture.test.mjs", "expect": "exit 0" },
        { "cmd": "node --test plugins/productivity-tools/scripts/encoding.test.mjs plugins/productivity-tools/scripts/independence.test.mjs", "expect": "exit 0" },
        { "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs", "expect": "exit 0" }
      ]
    },
    {
      "n": 4,
      "title": "Reduzir a lista do vitest ao verde (DEC-033)",
      "deps": [3],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/scripts/test-extract.mjs",
          "plugins/productivity-tools/scripts/capture.mjs",
          "plugins/productivity-tools/skills/roadmap-release/references/config.md"
        ],
        "test": [
          "plugins/productivity-tools/scripts/test-extract.test.mjs",
          "plugins/productivity-tools/scripts/capture.test.mjs"
        ]
      },
      "writes": [],
      "produces": [],
      "consumes": [{ "task": 2, "sig": "vitestNames(lines, counts, exit) -> string[] | null" }],
      "covers": ["AC1", "C1", "C3", "C4", "C6", "C7", "C8", "C9", "C10", "C12"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 0, "reasoning": 1, "blast": 1, "verifiability": 1 },
      "checks": [
        { "cmd": "node --test plugins/productivity-tools/scripts/test-extract.test.mjs", "expect": "exit 0" },
        { "cmd": "node --test plugins/productivity-tools/scripts/capture.test.mjs", "expect": "exit 0" },
        { "cmd": "node --test plugins/productivity-tools/scripts/encoding.test.mjs plugins/productivity-tools/scripts/independence.test.mjs", "expect": "exit 0" },
        { "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs", "expect": "exit 0" }
      ]
    }
  ],
  "evidence": [
    {
      "ac": "AC1",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/scripts/test-extract.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/scripts/test-extract.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Como dividir e ordenar o trabalho?",
      "decision": "Primeiro o teste de conformidade do node --test, depois o vitest com testes vermelhos antes da implementação; os gates ficam com o orquestrador, na fila de integração.",
      "basis": "O teste do AC2 passando antes da mudança prova que o resultado do node não mudou; os dois testes mexem no mesmo arquivo, então as tarefas são sequenciais.",
      "alternative": "Uma tarefa única com todos os testes e a implementação.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Como a vitestNames acha a linha de resumo sem mudar o runnerSummary?",
      "decision": "Depois da tarefa 4 (DEC-033) ela não precisa localizar a linha de resumo: usa as contagens que recebe e só conta linhas; o runnerSummary continua devolvendo só formato e contagens.",
      "basis": "A spec pede a assinatura vitestNames(lines, counts, exit) e lista runnerSummary entre o que não é tocado (AC2).",
      "alternative": "Fazer o runnerSummary devolver também o índice da linha de resumo.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "A condição de exit de R1 da spec, no caso de fail 0, ganha teste próprio?",
      "decision": "Sim, o teste E115 R1 usa um resumo verde sem cabeçalhos de erro: exit 1 dá null e a mesma saída com exit 0 dá lista vazia.",
      "basis": "Em C2 o cabeçalho Failed Suites já força null, então a condição de exit ficaria sem prova isolada.",
      "alternative": "Confiar na cobertura de C2.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
