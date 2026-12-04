# Spec E115 -- Totais e nomes do vitest no test-extract

## Intenção

Hoje um gate de testes de projeto vitest sempre cai no número do agente: `extractTests` devolve `failedNames: null` para o vitest (`plugins/productivity-tools/scripts/test-extract.mjs:166`), e o `gateFromCapture` só usa o extrato quando `failedNames` é lista (`plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js:204`); sem lista, vale o que o agente disse, marcado `fallback` (`roadmap-release.js:207`). O E115 (REQ-014, REQ-064; plano N06) faz o `test-extract.mjs` ler os nomes dos testes que falharam no vitest e mantém os totais da última linha de resumo, para o gate usar o número do script. O gatilho da decisão 012 do pós-2.8.0 (vitest fora até um projeto vitest rodar o roadmap-release) está cumprido, como diz o card; esta spec reabre só a parte dos nomes que falharam.

## Escopo

Dentro:
- `plugins/productivity-tools/scripts/test-extract.mjs`: extração dos nomes do vitest e regra de quando a lista é confiável.
- `plugins/productivity-tools/scripts/test-extract.test.mjs`: fixtures sintéticas de vitest (sem e com cor) e testes do E115; ajuste do valor esperado de dois testes existentes (ver R2).
- Comentário de `plugins/productivity-tools/scripts/capture.mjs:541`, que passa a dizer que no vitest `failedNames` só é `null` quando a lista não é confiável.

Fora:
- `allTestNames` do vitest (todos os nomes, usado pelo `removed`) continua devolvendo lista vazia (R3).
- Saída de node seguida de vitest na mesma captura: continua valendo a última linha de resumo, como já faz `runnerSummary` (`test-extract.mjs:103-113`).
- Versão do plugin: não sobe (DEC-042; a versão sobe na publicação, E118).

Não fazer:
- Não mudar `roadmap-release.js`, `coordinator.js` nem nenhum módulo de `plugins/productivity-tools/lib/` (REQ-003, DEC-020). O `test-extract.mjs` é script, não lib embutida: nem `roadmap-release.js` nem `coordinator.js` contêm `runnerSummary` ou `VITEST_TESTS`; o `roadmap-release.js` só lê o JSON que o `capture.mjs` grava (`capture.mjs:49`, `capture.mjs:539`).
- Não usar saída de projeto privado como fixture: toda saída de vitest no teste é sintética, escrita à mão no formato do vitest (risco do card; repositório público).
- Não rodar suítes de teste durante a escrita da spec nem do plano fora do que o plano pedir (há uma execução paga usando a porta fixa do sandbox).

## Design

**AC1 (totais e `failedNames` do vitest).** Os totais já saem da última linha `Tests ... (N)` antes do corte (`test-extract.mjs:110-111`, `vitestSummary` em `test-extract.mjs:68-77`), coberto pelo teste "E60 AC4" (`test-extract.test.mjs:967`); isso fica como está. O que muda é o ramo `format === 'vitest'` de `extractTests` (`test-extract.mjs:166`), que passa a chamar uma função nova `vitestNames(lines, counts, exit)`:
- Lê só a seção de falhas de testes: começa na última linha que casa `/^\s*⎯+\s*Failed Tests\s+\d+\s*⎯+\s*$/` antes da linha de resumo, e termina na primeira linha seguinte que seja outro cabeçalho de seção (`/^\s*⎯+\s*[A-Za-z][A-Za-z ]*(?:\s+\d+)?\s*⎯+\s*$/`, por exemplo `Unhandled Errors`) ou a linha `Test Files`/`Tests` do resumo. Os separadores `⎯⎯[1/2]⎯` não casam o cabeçalho e não encerram a seção.
- Dentro da seção, cada linha `/^\s*FAIL\s+(.+?)\s*$/` dá um nome, o texto depois de `FAIL` aparado (forma `arquivo > describe > teste`, por exemplo `src/soma.test.ts > soma > falha um`). O ANSI já sai antes (`stripAnsi`, `test-extract.mjs:12-14`, chamada em `test-extract.mjs:160`), então a saída colorida dá o mesmo nome.
- Nomes repetidos (um teste com mais de um erro) contam uma vez; a lista sai ordenada, como no node (`test-extract.mjs:168`).
- A lista só sai quando é confiável (R1); senão `failedNames` continua `null` e o `roadmap-release.js` cai no número do agente como hoje.
O teste novo "E115 AC1" monta uma saída sintética do vitest 4 com dois testes falhando (lista de execução com `×`, seção `Failed Tests 2` com dois `FAIL`, um deles com dois erros, separadores `[1/2]` e `[2/2]`, e o resumo `Test Files  1 failed (1)` / `Tests  2 failed | 3 passed (5)`), em texto puro e com SGR como as constantes de `test-extract.test.mjs:126-149`, e confere `{ format: 'vitest', exit: 1, total: 5, pass: 3, fail: 2, skipped: 0, failedNames: [<dois nomes ordenados>] }` nas duas versões.

**AC2 (node --test não muda).** Os ramos `node-tap` e `node-spec` (`test-extract.mjs:167-168`, `tapNames`, `specNames`, `nodeBlocks`, `runnerSummary`) não são tocados; a função nova só roda quando `runnerSummary` já devolveu `vitest`. Os testes existentes de node (`test-extract.test.mjs:42-117`, as fixtures `SPEC_PLAIN`/`SPEC_SGR` em `test-extract.test.mjs:150-181` e os testes E60) ficam com os mesmos valores esperados, e o teste novo "E115 AC2" fixa o extrato completo de `SPEC_PLAIN`, `SPEC_SGR` e da suíte real em `tap` e `spec` (`run`, `test-extract.test.mjs:27-40`), com um `FAIL  x > y` solto e um cabeçalho `⎯⎯ Failed Tests 1 ⎯⎯` dentro da mensagem de erro, para provar que texto com cara de vitest numa saída node não muda o resultado.

**Campos do extrato.** A forma do objeto não muda (`format`, `exit`, `total`, `pass`, `fail`, `skipped`, `failedNames`); `format` continua `vitest`; `total`, `pass`, `fail`, `skipped` continuam de `vitestSummary` (todo e expected fail fora, `test-extract.mjs:67`); só `failedNames` passa de sempre `null` a lista ou `null` (R1). O `capture.mjs` já corta listas grandes de `failedNames` (`capture.mjs:542-551`) e não precisa mudar; o comentário de `capture.mjs:541` e o cabeçalho de `test-extract.mjs:2-4` passam a descrever a regra nova.

## Deixado para o plano

- Ordem das tarefas (testes vermelhos primeiro) e o texto exato das fixtures sintéticas.
- Nome final da função nova e se os padrões de seção viram constantes ao lado de `VITEST_TESTS` (`test-extract.mjs:65`).
- Rodar, na branch, `node --test plugins/productivity-tools/scripts/test-extract.test.mjs` e `capture.test.mjs`, e os gates G7 e G2 a G6 da definição de pronto.

```json data
{
  "schema": "spec/1",
  "id": "E115",
  "title": "Totais e nomes do vitest no test-extract",
  "mode": "interactive",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dada uma saída sintética de vitest com falhas, quando o test-extract roda, então os totais batem e failedNames não é nulo {verify: test; evidence: node --test plugins/productivity-tools/scripts/test-extract.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dada saída de node --test, quando o test-extract roda, então o resultado não muda {verify: test; evidence: node --test plugins/productivity-tools/scripts/test-extract.test.mjs}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Quando a lista de nomes do vitest é confiável o bastante para o gate usá-la no lugar do número do agente?",
      "decision": "failedNames é a lista quando o número de nomes únicos da seção Failed Tests é igual a fail do resumo, não há cabeçalho Failed Suites nem Unhandled Errors (com ou sem contagem) nem linha de resumo Errors na saída e não é o caso de exit diferente de 0 com fail 0; nos outros casos fica null e o roadmap-release cai no número do agente como hoje.",
      "basis": "Com lista, o gate compara os nomes com a base por subconjunto (roadmap-release.js:186-188, coordinator.js:1114-1117); uma lista vazia com exit 1 (suíte que não carrega, que o vitest não conta em Tests) passaria por vácuo, e uma lista menor que fail esconderia falhas novas.",
      "alternative": "Devolver sempre a lista lida, mesmo vazia ou incompleta.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "O que fazer com os testes existentes que esperam failedNames null num vitest sem falhas?",
      "decision": "Os testes 'E44 AC1' (test-extract.test.mjs:188) e 'E60 AC3 (b)' (test-extract.test.mjs:939) passam a esperar failedNames [] (fail 0, exit 0); os que têm fail 1 sem seção de nomes ('E44 C1', 'E60 AC4') continuam esperando null. Nenhum teste é apagado.",
      "basis": "Com fail 0 e exit 0 a lista vazia é exata pela regra R1 e o gate deixa de cair no agente num vitest verde, que é o objetivo do card.",
      "alternative": "Manter null quando fail é 0.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "O allTestNames (todos os nomes, usado pelo test-extract removed) também lê o vitest?",
      "decision": "Não neste card: allTestNames continua devolvendo lista vazia no vitest, e o teste 'E44 allTestNames' (test-extract.test.mjs:221) fica como está.",
      "basis": "Os critérios do card cobrem só totais e failedNames; ler todos os nomes do vitest exige o repórter verbose, que a saída padrão não traz.",
      "alternative": "Ler também os nomes de testes que passaram a partir das linhas com ✓ e ×.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "De onde vêm os nomes que falharam: das linhas × da lista de execução ou das linhas FAIL da seção Failed Tests?",
      "decision": "Das linhas FAIL da seção Failed Tests, com o caminho do arquivo no nome.",
      "basis": "A seção traz o nome completo (arquivo > describe > teste) em todos os repórteres embutidos, enquanto as linhas × variam com o repórter e com o terminal e omitem o arquivo no repórter padrão.",
      "alternative": "Linhas × da lista de execução.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": [],
  "externalEffects": [],
  "edgeCases": [
    {
      "id": "C1",
      "input": "Saída de vitest com Tests 1 failed e a mesma linha FAIL repetida por dois erros do mesmo teste.",
      "expected": "failedNames tem um nome só e fail é 1."
    },
    {
      "id": "C2",
      "input": "Saída de vitest com exit 1, cabeçalho Failed Suites 1 e Tests 3 passed (3).",
      "expected": "failedNames é null e os totais saem da linha Tests."
    },
    {
      "id": "C3",
      "input": "Saída de vitest com Tests 2 failed e só uma linha FAIL na seção Failed Tests.",
      "expected": "failedNames é null."
    },
    {
      "id": "C4",
      "input": "Saída de vitest colorida com SGR na seção Failed Tests e no resumo.",
      "expected": "O extrato é igual ao da mesma saída sem cor."
    },
    {
      "id": "C5",
      "input": "Saída node --test spec com uma linha FAIL e um cabeçalho Failed Tests dentro da mensagem de erro.",
      "expected": "O extrato é o mesmo de antes do E115 (format node-spec, nomes do spec)."
    },
    {"id": "C6", "input": "Saída de vitest com exit 1, Tests 1 failed | 2 passed (3), a linha FAIL do teste, cabeçalho Unhandled Errors e a linha de resumo Errors 1 error.", "expected": "failedNames é null e os totais saem da linha Tests."}
  ]
}
```
