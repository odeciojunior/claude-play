# Spec E115 -- Totais e execução verde do vitest no test-extract

## Intenção

Hoje um gate de testes de projeto vitest sempre cai no número do agente: `extractTests` devolve `failedNames: null` para o vitest (`plugins/productivity-tools/scripts/test-extract.mjs:166`), e o `gateFromCapture` só usa o extrato quando `failedNames` é lista (`plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js:204`); sem lista, vale o que o agente disse, marcado `fallback` (`roadmap-release.js:207`). O E115 (REQ-014; plano N06) faz o gate de um vitest verde usar o número do script: `failedNames` passa a ser `[]` numa execução verde e única, e continua `null` com falha ou exit diferente de 0, que segue no número do agente (DEC-033). O gatilho da decisão 012 do pós-2.8.0 (vitest fora até um projeto vitest rodar o roadmap-release) está cumprido, como diz o card; esta spec reabre só a lista de nomes que falharam, e só no verde.

## Escopo

Dentro:
- `plugins/productivity-tools/scripts/test-extract.mjs`: regra de quando `failedNames` é `[]` no vitest (R1).
- `plugins/productivity-tools/scripts/test-extract.test.mjs`: fixtures sintéticas de vitest (sem e com cor) e testes do E115; ajuste do valor esperado de dois testes existentes (ver R2).
- Comentário de `plugins/productivity-tools/scripts/capture.mjs:541`, que passa a dizer que no vitest `failedNames` é `[]` (execução verde e única) ou `null`.
- Subcomando `removed` de `plugins/productivity-tools/scripts/test-extract.mjs`: quando a saída gravada não é de `node --test`, cada par fica não verificado (R6).
- `plugins/productivity-tools/scripts/capture.test.mjs`: teste com a seção de falhas em stderr e o resumo em stdout, como o vitest 4 escreve, com tudo em stdout e com o vitest verde (R5).
- `plugins/productivity-tools/skills/roadmap-release/references/config.md`: uma frase no item `kind` sobre quando um gate vitest usa os números do script (R5).

Fora:
- `allTestNames` do vitest (todos os nomes, usado pelo `removed`) continua devolvendo lista vazia (R3).
- Saída de node seguida de vitest na mesma captura: os totais continuam saindo da última linha de resumo, como já faz `runnerSummary`, mas `failedNames` fica `null` (R1).
- Ler os nomes dos testes que falharam no vitest (DEC-033).
- Ler o stderr no `capture.mjs`: o extrato continua lendo só o stdout.
- Casar a forma de nome do agente (`arquivo::nome`) com a do script: fica como está (R7).
- Versão do plugin: não sobe (DEC-042; a versão sobe na publicação, E118).

Não fazer:
- Não mudar `roadmap-release.js`, `coordinator.js` nem nenhum módulo de `plugins/productivity-tools/lib/` (REQ-003, DEC-020). O `test-extract.mjs` é script, não lib embutida: nem `roadmap-release.js` nem `coordinator.js` contêm `runnerSummary` ou `VITEST_TESTS`; o `roadmap-release.js` só lê o JSON que o `capture.mjs` grava (`capture.mjs:49`, `capture.mjs:539`).
- Não usar saída de projeto privado como fixture: toda saída de vitest no teste é sintética, escrita à mão no formato do vitest (risco do card; repositório público).
- Não rodar suítes de teste durante a escrita da spec nem do plano fora do que o plano pedir (há uma execução paga usando a porta fixa do sandbox).

## Design

**AC1 (totais e `failedNames` do vitest).** Os totais já saem da última linha `Tests ... (N)` antes do corte (`test-extract.mjs:110-111`, `vitestSummary` em `test-extract.mjs:68-77`), coberto pelo teste "E60 AC4" (`test-extract.test.mjs:967`); isso fica como está. O que muda é o ramo `format === 'vitest'` de `extractTests` (`test-extract.mjs:166`), que passa a chamar uma função nova `vitestNames(lines, counts, exit)`:
- `vitestNames(lines, counts, exit)` devolve `[]` quando valem todas: exit 0; `fail` 0; nenhum cabeçalho `Failed Suites` ou `Unhandled Errors` nem linha de resumo `Errors`; no máximo uma linha `Tests`, uma linha `Test Files` e um cabeçalho `RUN` ou `DEV` com versão; nenhum bloco de resumo do `node --test` (`nodeBlocks`). Em qualquer outro caso devolve `null`, e o `roadmap-release.js` cai no número do agente como hoje. As linhas `FAIL` não são lidas.
- O ANSI já sai antes (`stripAnsi`, `test-extract.mjs:12-14`, chamada em `test-extract.mjs:160`), então a saída colorida dá o mesmo resultado.
- O vitest 4 escreve os cabeçalhos `Failed Suites`, `Failed Tests` e `Unhandled Errors`, as linhas `FAIL` e as mensagens de erro em stderr, e a lista de execução e o resumo (`Test Files`, `Tests`, `Errors`) em stdout. O `capture.mjs` passa só o stdout ao extrato: com ou sem `2>&1` no comando, um gate vitest verde dá `[]` e um vermelho dá `null` (R5).

O teste "E115 AC1" confere a fixture sintética do vitest 4 com duas falhas (lista de execução com `×`, seção `Failed Tests 2`, resumo `Tests  2 failed | 3 passed (5)`), sem cor e com SGR como as constantes de `test-extract.test.mjs:126-149`, com `failedNames: null` e totais 5/3/2/0, e `VITEST_PASS`/`VITEST_PASS_SGR` com exit 0 e `failedNames: []`.

**AC2 (node --test não muda).** Os ramos `node-tap` e `node-spec` (`test-extract.mjs:167-168`, `tapNames`, `specNames`, `nodeBlocks`, `runnerSummary`) não são tocados; a função nova só roda quando `runnerSummary` já devolveu `vitest`. Os testes existentes de node (`test-extract.test.mjs:42-117`, as fixtures `SPEC_PLAIN`/`SPEC_SGR` em `test-extract.test.mjs:150-181` e os testes E60) ficam com os mesmos valores esperados, e o teste novo "E115 AC2" fixa o extrato completo de `SPEC_PLAIN`, `SPEC_SGR` e da suíte real em `tap` e `spec` (`run`, `test-extract.test.mjs:27-40`), com um `FAIL  x > y` solto e um cabeçalho `⎯⎯ Failed Tests 1 ⎯⎯` dentro da mensagem de erro, para provar que texto com cara de vitest numa saída node não muda o resultado.

**Campos do extrato.** A forma do objeto não muda (`format`, `exit`, `total`, `pass`, `fail`, `skipped`, `failedNames`); `format` continua `vitest`; `total`, `pass`, `fail`, `skipped` continuam de `vitestSummary` (todo e expected fail fora, `test-extract.mjs:67`); só `failedNames` passa de sempre `null` a `[]` ou `null` (R1). O corte de listas grandes de `failedNames` no `capture.mjs` (`capture.mjs:542-551`) não precisa mudar, porque no vitest não há nome a cortar; o comentário de `capture.mjs:541` e o cabeçalho de `test-extract.mjs:2-4` passam a descrever a regra nova.

## Deixado para o plano

- Ordem das tarefas (testes vermelhos primeiro) e o texto exato das fixtures sintéticas.
- Nome final da função nova e se os padrões de seção viram constantes ao lado de `VITEST_TESTS` (`test-extract.mjs:65`).
- Rodar, na branch, `node --test plugins/productivity-tools/scripts/test-extract.test.mjs` e `capture.test.mjs`, e os gates G7 e G2 a G6 da definição de pronto.

```json data
{
  "schema": "spec/1",
  "id": "E115",
  "title": "Totais e execução verde do vitest no test-extract",
  "mode": "interactive",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dada uma saída sintética de vitest, quando o test-extract roda, então os totais batem, failedNames é [] na execução verde e é null na execução com falhas {verify: test; evidence: node --test plugins/productivity-tools/scripts/test-extract.test.mjs}"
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
      "decision": "vitestNames(lines, counts, exit) devolve [] quando valem todas: exit 0; fail 0; nenhum cabeçalho Failed Suites ou Unhandled Errors nem linha de resumo Errors; no máximo uma linha Tests, uma linha Test Files e um cabeçalho RUN ou DEV com versão; nenhum bloco de resumo do node --test. Em qualquer outro caso devolve null. As linhas FAIL não são lidas.",
      "basis": "Com exit diferente de 0 a lista só serviria se provasse que os nomes explicam o exit inteiro, e o texto de um comando qualquer não prova (outro runner, workspace que falha na partida, limiar de cobertura). Com null o gate fica como antes do card (roadmap-release.js:204-207); com exit 0 o gatePasses não usa os nomes.",
      "alternative": "Ler a seção Failed Tests e listar condições de confiança.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "O que fazer com os testes existentes que esperam failedNames null num vitest sem falhas?",
      "decision": "Os testes 'E44 AC1' (test-extract.test.mjs:188) e 'E60 AC3 (b)' (test-extract.test.mjs:939) passam a esperar failedNames [] (fail 0, exit 0); os que têm fail 1 ('E44 C1', 'E60 AC4') continuam esperando null. Nenhum teste é apagado.",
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
      "decision": "De lugar nenhum: os nomes que falharam não são lidos (R1).",
      "basis": "Com a redução (DEC-033) nenhum nome é usado: com falha ou exit diferente de 0 o gate fica com o número do agente, e na execução verde a lista é vazia.",
      "alternative": "Ler as linhas FAIL da seção Failed Tests, com o caminho do arquivo no nome.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "O capture.mjs passa a ler o stderr para achar os nomes do vitest?",
      "decision": "Não: o extrato lê só o stdout. Com ou sem 2>&1, vitest verde dá [] e vermelho dá null. O config.md diz isso no item kind.",
      "basis": "O vitest 4 escreve a seção Failed Tests em stderr e o resumo em stdout. Juntar o stderr no capture põe a seção depois do resumo, mexe no extrato do node, que hoje só lê o stdout, e no outPath que o removed relê. O único resultado não nulo é [] numa execução verde, e o resumo, com a linha Errors, sai em stdout.",
      "alternative": "Extrair os nomes do vitest de stdout mais stderr no capture.mjs.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "O test-extract removed confere se o teste ainda roda numa saída do vitest?",
      "decision": "Não confere: quando a saída gravada não é de node --test (runnerSummary diferente de node-tap e node-spec), cada par que passa pelas outras checagens fica em unverified com o motivo 'a saída gravada não lista os testes que rodam (só node --test lista)'.",
      "basis": "Com R2 um gate vitest verde deixa de ser fallback e o removedFloor roda o removed; o allTestNames do vitest é vazio (R3), então a checagem do teste que ainda roda nunca dispararia e um teste movido de arquivo baixaria o piso. Antes do E115 o gate vitest era fallback e a queda de total reprovava; o motivo novo mantém esse resultado.",
      "alternative": "Ler os nomes que rodaram a partir das linhas com ✓ e × do vitest.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R7",
      "question": "O que fazer quando a base tem nomes do agente (arquivo::nome) e a branch tem nomes do script, ou o contrário?",
      "decision": "Nada neste card; no vitest não ocorre mais, porque o vermelho é do agente na base e na branch.",
      "basis": "No vitest o script só entrega a lista vazia, na execução verde. Corrigir o caso geral exige mudar o nameKey do roadmap-release.js, fora do escopo (REQ-003).",
      "alternative": "Normalizar as duas formas no nameKey do roadmap-release.js.",
      "costIfWrong": "low",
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
      "input": "Saída de vitest com dois erros do mesmo teste, cabeçalho Failed Tests 1, Tests 1 failed | 2 passed (3) e exit 1.",
      "expected": "failedNames é null e fail é 1."
    },
    {
      "id": "C2",
      "input": "Saída de vitest com exit 1, cabeçalho Failed Suites 1 e Tests 3 passed (3).",
      "expected": "failedNames é null e os totais saem da linha Tests."
    },
    {
      "id": "C3",
      "input": "Saída de vitest com Tests 2 failed, as duas linhas FAIL na seção Failed Tests e exit 1.",
      "expected": "failedNames é null."
    },
    {
      "id": "C4",
      "input": "Saída de vitest colorida com SGR, vermelha (seção Failed Tests e resumo) ou verde (resumo).",
      "expected": "O extrato é igual ao da mesma saída sem cor: failedNames null no vermelho e [] no verde."
    },
    {
      "id": "C5",
      "input": "Saída node --test spec com uma linha FAIL e um cabeçalho Failed Tests dentro da mensagem de erro.",
      "expected": "O extrato é o mesmo de antes do E115 (format node-spec, nomes do spec)."
    },
    {"id": "C6", "input": "Saída de vitest verde com exit 0 e cabeçalho Unhandled Errors ou linha de resumo Errors 1 error.", "expected": "failedNames é null e os totais saem da linha Tests."},
    {"id": "C7", "input": "Duas execuções verdes do vitest na mesma captura, ou só outra linha Tests, só outra linha Test Files ou só outro cabeçalho RUN v antes de uma execução verde, com exit 0.", "expected": "failedNames é null e os totais saem da última linha Tests."},
    {"id": "C8", "input": "Resumo verde do node --test (spec ou tap) seguido de uma saída de vitest verde, com exit 0.", "expected": "format vitest, totais da linha Tests do vitest e failedNames null."},
    {"id": "C9", "input": "Saída de vitest com a seção Failed Tests 1 completa, Tests 1 failed | 2 passed (3) e exit 0.", "expected": "failedNames é null."},
    {"id": "C10", "input": "Comando de gate rodado pelo capture.mjs com --tests que escreve a seção Failed Tests 1 em stderr e o resumo Tests 1 failed | 2 passed (3) em stdout, com exit 1; o mesmo com tudo em stdout; e só o resumo Tests 3 passed (3) em stdout, com exit 0.", "expected": "extract.failedNames é null, null e [], nessa ordem."},
    {"id": "C11", "input": "test-extract removed com a saída gravada de um vitest verde e pares que passam pelas checagens de base e HEAD.", "expected": "verified 0 e cada um desses pares em unverified com o motivo 'a saída gravada não lista os testes que rodam (só node --test lista)'."},
    {"id": "C12", "input": "Captura com exit 1 em que a partida do vitest falha num workspace, uma config não carrega, um jest falha antes, depois ou no meio, ou o limiar de cobertura não é atingido, antes ou depois de uma execução de vitest vermelha ou verde.", "expected": "failedNames é null e os totais saem da linha Tests do vitest."}
  ]
}
```
