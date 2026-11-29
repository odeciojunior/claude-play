# Spec E60 -- Contagem de testes pelo resumo do runner

## Intenção

Fazer o extrator de testes (`plugins/productivity-tools/scripts/test-extract.mjs`) tirar formato e contagens do resumo que o runner imprime no fim, e não da primeira linha que se parece com um resumo. Hoje `summary()` (linhas 27 a 37) para na primeira linha `# tests N` ou `ℹ tests N`, e `extractTests()` (linhas 139 a 150) escolhe o formato pela primeira família que aparece em qualquer lugar da saída, na ordem TAP, spec, vitest. Isso foi reproduzido no Node 26.13.1 ao escrever esta spec: um teste que faz `console.log('tests 998')` aparece no TAP como `# tests 998` antes do resumo real `# tests 2`, e o extrator devolve 998; no reporter spec, um teste que imprime `# tests 999` sai cru, e a saída inteira é lida como `node-tap` com total 999. A correção fica no extrator, e os dois consumidores (o `capture.mjs` no caminho js e o `agy-bridge.py` no caminho agy) passam a receber o total certo sem mudar o próprio código. Fontes: REQ-014, issue #39 itens 1 e 2 (SRC-22), DEC-009 (consumidor agy autorizado), DEC-010 (itens 3 e 4 fora).

## Escopo

**Dentro:**
- `plugins/productivity-tools/scripts/test-extract.mjs`: detecção do formato e leitura das contagens pelo resumo do runner, compartilhada por `extractTests()` e `allTestNames()`.
- Testes novos em `scripts/test-extract.test.mjs`, `scripts/capture.test.mjs` e `scripts/agy-bridge.test.mjs`.

**Fora:**
- Usar o total do vitest no portão (`gateFromCapture` de `roadmap-release.js`): itens 3 e 4 da #39, fora pela DEC-010, que mantém as decisões 022, 031 e 033 do pós-2.6.0. O vitest continua no fallback do agente no portão.
- Recusar mais de um bloco `Tests` do vitest como `unknown`, como a issue sugere: o critério 4 e a decisão 031 do pós-2.6.0 mandam usar a última linha.
- Nomes de falha falsificados por uma linha `not ok N - x` impressa por um teste (`tapNames`, `specNames`): a #39 trata só das contagens.
- O defeito do CLI de `test-extract.mjs` sem `--exit` (linha 416: com `i = -1`, o filtro `k !== i + 1` descarta o argumento de índice 0, que é o arquivo). Os dois chamadores passam `--exit`; ver R6.

**O que não fazer:**
- Não editar `plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js` nem `gates.test.mjs`: o arquivo é da série E55 a E59 (DEC-008), e o E55 corre em paralelo. Nenhum critério exige mexer nele (R5).
- Não editar `capture.mjs`, `agy-bridge.py` nem `roadmap-release-agy.py`: eles já chamam o extrator, e só ganham testes.
- Não mudar o formato do objeto devolvido (`format`, `exit`, `total`, `pass`, `fail`, `skipped`, `failedNames`) nem os nomes de formato (`node-tap`, `node-spec`, `vitest`, `unknown`).
- Não somar resumos de várias execuções na mesma saída.

## Design

**Detector único do resumo (base dos critérios 1 a 5).** Uma função nova em `test-extract.mjs`, por exemplo `runnerSummary(lines)`, percorre as linhas já sem ANSI e devolve a última linha de resumo válida e o tipo dela, em três passos.

1. Bloco do node (R2, R3). Uma linha `^# tests (\d+)\s*$` (node-tap) ou `^ℹ tests (\d+)\s*$` (node-spec), sem espaço antes, abre um bloco: as linhas seguintes com o mesmo prefixo, no padrão `^<prefixo> (\w+) ([\d.]+)\s*$` (o que cobre `suites`, `pass`, `fail`, `cancelled`, `skipped`, `todo` e `duration_ms`), até a primeira linha que não casa. O bloco só é candidato se tiver a chave `pass`, que o resumo real do Node sempre imprime; dentro dele vale a primeira ocorrência de cada chave, e `fail` ou `skipped` ausentes continuam `null`, como hoje. A coluna 0 tira de jogo os blocos YAML do TAP e as mensagens de erro recuadas; a exigência de `pass` tira de jogo uma linha `tests N` solta, mesmo que venha depois do resumo real. Exigir também `fail` foi descartado: o guarda de base com 0 testes do plan-coordinator (`baselineProblem`, `plan-coordinator/workflow/coordinator.js:1203-1205`, que lê `extract.total === 0` e `extract.pass === 0` da linha do `capture.mjs`) é testado com saídas que têm só `# tests` e `# pass` (`plan-coordinator/workflow/flow.test.mjs:671`, teste "2.0.1 AC1: a baseline that runs 0 tests stops before any implementer"; `plan-coordinator/workflow/slices.test.mjs:354`), e esses testes passariam a falhar.
2. Corte da seção de falhas do spec (R1). Se houver uma linha `✖ failing tests:` em coluna 0 depois do último bloco node-spec candidato, ela e tudo o que vem depois saem da disputa. O reporter spec reimprime ali as mensagens de erro, recuadas, depois do resumo; sem o corte, a linha `Tests ... (N)` do vitest, que aceita espaço antes (`VITEST_TESTS`, linha 76), ganharia de uma mensagem como `new Error('saída:\n      Tests  5 passed (5)')`, conferida no Node 26.13.1: o formato viraria `vitest`, `failedNames` viraria `null` e `allTestNames()` devolveria `[]`, o que cegaria a checagem "o teste ainda roda" do subcomando `removed`. O vitest não imprime `✖ failing tests:` (as falhas dele vêm antes da linha `Tests`), então o corte não muda as saídas do vitest.
3. Escolha (R1). Entre os blocos node candidatos e as linhas `Tests ... (N)` do vitest que sobraram, vence a de maior índice, e o formato é o tipo dela. A linha do vitest continua aceita sozinha, como nas fixtures `VITEST_MIXED` de `test-extract.test.mjs` e no teste `E44 C4` de `capture.test.mjs`.

`summary()` passa a ler só o bloco escolhido, em vez de varrer a saída inteira. `extractTests()` e `allTestNames()` usam o mesmo detector (R4), e o `some()` com prioridade fixa das linhas 129, 130, 139 e 143 sai. Todas as fixtures node do repositório lidas pelo extrator (diretamente ou pelo `capture.mjs`) têm `pass` no bloco e continuam valendo sem edição: `test-extract.test.mjs` linhas 65, 85, 101, 156, 172 e 306; `plan-coordinator/workflow/flow.test.mjs` linhas 50 e 671; `plan-coordinator/workflow/gate.test.mjs` linha 110; `plan-coordinator/workflow/slices.test.mjs` linha 354; `roadmap-release/workflow/roadmap-release-agy.test.mjs` linha 1816. A única sem `pass`, em `agy-bridge.test.mjs` linha 474, roda com uma raiz sem CLI e espera `None` de qualquer jeito. As fixtures de `tools/measure/run-batch.test.mjs` passam por um leitor próprio (`coordinatorGateVazio`), não pelo extrator.

**Limites conhecidos (registrados, não corrigidos).**
- A premissa de que o stdout dos testes sai antes do resumo só vale com isolamento por processo (`node --test` padrão). Com `--test-isolation=none` ou `node arquivo.test.mjs`, o que um teste imprime em `process.on('exit')` sai em coluna 0 depois do resumo; isso foi conferido no Node 26.13.1. Uma linha `tests 800` solta ali é descartada pela exigência de `pass` (o total continua 2). Um bloco falso com `tests` e `pass` ainda ganha (C5). Exigir também `fail` ou `suites` foi avaliado e descartado: `plan-coordinator/workflow/flow.test.mjs:671` e `slices.test.mjs:354` não têm `fail`, as fixtures das linhas 65 e 85 de `test-extract.test.mjs` não têm `suites`, e não foi conferido se todas as versões do Node 18 imprimem `suites`.
- Em saídas concatenadas (comandos com `&&` ou `;`), o total passa a ser o da última execução, e não mais o da primeira. Numa retomada, uma base medida pelo extrator antigo e comparada em `gatePasses` (`roadmap-release.js:269`, `total >= base - removidos`) pode diferir do total novo: uma base inflada por linha falsa, ou tirada da primeira de duas execuções, pode reprovar o portão sem regressão real, e então a base é medida de novo. Com `;`, se a primeira execução for spec e tiver falhas, seguida de uma execução TAP ou vitest, o corte da seção `✖ failing tests:` apaga a segunda, e vale o resumo da primeira. A DEC-016 já pede um comando por célula de portão.
- O formato das saídas foi conferido só no Node 22.17.1 (pelo revisor) e no 26.13.1. O README exige Node >= 18, então a faixa 18.x, 19 a 21, 22.0 a 22.16 e 23 a 25 não foi coberta.

**Critério 1 (linha de contagem antes do resumo).** Em `test-extract.test.mjs`, um teste com saída TAP em que `# tests 999` e `# pass 999` aparecem antes do bloco real (`# tests 2`, `# pass 2`, `# fail 0`) espera `total` 2 e `pass` 2; o mesmo para o reporter spec, com `ℹ tests 999` antes de `ℹ tests 2`. Um terceiro caso usa saída real: um arquivo de teste gravado numa pasta temporária faz `console.log('tests 998')` e roda com `node --test --test-reporter=tap` pelo helper `run()` do arquivo (ou um helper igual), e o total esperado é o número real de testes. O detector de R1 com o bloco de R2 cobre os três casos.

**Critério 2 (captura com saída que imita o resumo).** Em `capture.test.mjs`, um teste grava num repositório temporário (`withRepo`) um arquivo de teste cujo primeiro teste imprime um resumo completo falso nas duas formas (`tests 999`, `suites 0`, `pass 999`, `fail 0`, e as mesmas linhas com o prefixo `ℹ `), roda `capture.mjs run --tests -- node --test --test-reporter=<r> <arquivo>` para `tap` e para `spec`, e confere que `extract.total` e `extract.pass` são os reais (não 999), que `extract.format` é o do reporter e que `checkCapture` aceita a linha. Essa linha assinada é o que o `gateFromCapture` do `roadmap-release.js` lê, então o portão recebe o total certo sem mudar o workflow. `capture.mjs` (linha 394) já chama `extractTests(text, exit)` sobre o stdout sem ANSI, e por isso não muda.

**Critério 3 (linha `# tests 999` na saída de outro runner).** Em `test-extract.test.mjs`, dois casos: (a) saída spec, real ou fixa, com uma linha crua `# tests 999` impressa por um teste antes do resumo `ℹ tests N`: hoje dá `node-tap` com total 999, e passa a dar `node-spec` com total N; (b) saída vitest com `# tests 999` antes da linha `Tests  97 passed (97)`: passa a dar `vitest` com total 97. Os dois casos saem da regra de R1, porque a última linha de resumo é a do runner que rodou. Um terceiro caso, (c), usa a saída spec real de um arquivo em que um teste falha com `new Error('saída:\n      Tests  5 passed (5)')`: o esperado é `node-spec`, com o total real e o nome da falha em `failedNames`, e `allTestNames()` com os nomes do spec (passo 2 do detector). Um quarto caso confere que `allTestNames()` da saída (a) devolve os nomes do spec, não a lista vazia que o leitor TAP daria; sem isso, `test-extract.mjs removed` acharia que um teste ainda rodando sumiu (R4).

**Critério 4 (vitest com várias linhas `Tests`).** O comportamento atual de `vitestSummary()` (linhas 76 a 89, `findLast`) fica: vale a última linha, sem somar, como diz a decisão 031 do pós-2.6.0. Este é um teste de preservação: ele já passaria antes da mudança e serve para garantir que o detector novo não altera esse comportamento. Um teste novo em `test-extract.test.mjs` fixa isso com duas linhas `Tests` (por exemplo `Tests  3 passed (3)` e depois `Tests  1 failed | 4 passed (5)`), esperando `format` `vitest`, `total` 5, `fail` 1 e `failedNames` `null`. Com R1, a última linha `Tests` também é a última linha de resumo, então a escolha do formato não muda para essa saída.

**Critério 5 (bridge agy via CLI).** `run_test_extract` (`agy-bridge.py`, linhas 246 a 263) grava o texto num arquivo temporário e chama `node <root>/scripts/test-extract.mjs <arquivo> --exit <n>`; `read_tests_gate` de `roadmap-release-agy.py` (linha 672) usa o resultado. Nenhum dos dois muda. Em `agy-bridge.test.mjs`, um `pyTest` novo ao lado do `E52 AC2` chama `run_test_extract(args['root'], texto, 0)` com `root` igual à pasta real do plugin (`PLUGIN`) e um texto TAP com `# tests 999` antes do resumo `# tests 2`, e espera `format` `node-tap` e `total` 2. O `pyTest` pula sem Python 3.8 ou mais novo; pela definição de pronto do card, pulo não conta como verde, então o executor roda o arquivo com o Python 3.12 desta máquina e confere na saída que o teste rodou (não aparece como `# SKIP`).

## Deixado para o plano

- O nome e a assinatura exatos do detector, e se `summary()` vira um leitor de bloco ou some.
- A divisão em tarefas (sugestão: uma tarefa para o extrator com os testes dos critérios 1, 3 e 4; outra para os testes de consumidor dos critérios 2 e 5).
- Rodar só os três arquivos de teste citados, não a suíte inteira, enquanto outra execução usa a suíte; o G1 completo fica para antes do merge na release.

```json data
{
  "schema": "spec/1",
  "id": "E60",
  "title": "Contagem de testes pelo resumo do runner",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dada uma saída em que um teste imprime uma linha de contagem antes do resumo, quando o total é extraído, então vale o resumo do runner {verify: test; evidence: node --test plugins/productivity-tools/scripts/test-extract.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dada uma captura com saída que imita o resumo, quando o portão é montado, então o total não é inflado {verify: test; evidence: node --test plugins/productivity-tools/scripts/capture.test.mjs}"
    },
    {
      "id": "AC3",
      "text": "Dada uma saída de outro runner em que um teste imprime uma linha # tests 999, quando o formato é detectado, então formato e total vêm do resumo do runner e o total não é 999 {verify: test; evidence: node --test plugins/productivity-tools/scripts/test-extract.test.mjs}"
    },
    {
      "id": "AC4",
      "text": "Dada uma saída vitest com várias linhas Tests, quando o total é extraído, então vale a última, como diz a decisão 031 do pós-2.6.0 {verify: test; evidence: node --test plugins/productivity-tools/scripts/test-extract.test.mjs}"
    },
    {
      "id": "AC5",
      "text": "Dada uma saída com linha de contagem antes do resumo passada pelo bridge agy, quando o extrator roda via CLI, então devolve o resumo do runner {verify: test; evidence: node --test plugins/productivity-tools/scripts/agy-bridge.test.mjs}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Como escolher o formato quando a saída tem linhas de resumo de mais de uma família?",
      "decision": "Vence a última linha de resumo válida entre as três famílias (bloco # tests N ou ℹ tests N de R2 e R3, ou linha Tests do vitest); o formato é o tipo dela. Antes da escolha, uma linha ✖ failing tests: em coluna 0 posterior ao último bloco ℹ tests candidato e tudo o que vem depois dela saem da disputa.",
      "basis": "O runner imprime o resumo no fim, depois do que os testes imprimem (com o limite de R3); o risco do card diz que uma linha falsa troca o formato se só a última linha do formato já escolhido for lida. O corte foi pedido pela revisão e conferido no Node 26.13.1: sem ele, uma mensagem de erro com '      Tests  5 passed (5)', reimpressa recuada na seção de falhas do spec, faria o formato virar vitest.",
      "alternative": "Manter a prioridade fixa TAP, spec, vitest e ler só a última linha dentro do formato escolhido, como a issue sugere; para o corte, aceitar a linha Tests do vitest só depois de uma linha Test Files, o que quebraria as fixtures VITEST_MIXED e o teste E44 C4 do capture, que têm só a linha Tests.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "De onde vêm pass, fail e skipped no node?",
      "decision": "Só do bloco contíguo de linhas com o mesmo prefixo que começa na linha tests escolhida. O bloco só é candidato a resumo se tiver pass; fail e skipped ausentes ficam null.",
      "basis": "Um teste pode imprimir # pass 999 sem a linha tests, e ler cada chave na saída inteira deixaria essa linha valer. O resumo real do Node sempre imprime pass, e exigir pass descarta uma linha tests N solta impressa depois do resumo (process.on('exit') sem isolamento, conferido no Node 26.13.1). Exigir também fail quebraria o guarda de base com 0 testes do plan-coordinator (baselineProblem, coordinator.js:1203-1205): plan-coordinator/workflow/flow.test.mjs:671 imprime só # tests 0 e # pass 0, e slices.test.mjs:354 só # tests 3 e # pass 3. Todas as fixtures node do repositório lidas pelo extrator têm pass.",
      "alternative": "Última ocorrência de cada chave em qualquer lugar da saída; ou exigir pass e fail (reprova flow.test.mjs:671 e slices.test.mjs:354 do plan-coordinator) ou também suites (reprova as fixtures das linhas 65 e 85 de test-extract.test.mjs).",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Como impedir que texto impresso depois do resumo real seja lido como resumo?",
      "decision": "As linhas de resumo do node só contam sem espaço antes (coluna 0, depois de tirar o ANSI).",
      "basis": "Verificado no Node 26.13.1 (e pelo revisor no 22.17.1): a seção failing tests do spec reimprime as mensagens de erro recuadas depois do resumo, e o YAML do TAP também é recuado; o resumo real e o stdout dos testes saem em coluna 0. O stdout sai antes do resumo só com isolamento por processo: com --test-isolation=none ou node arquivo.test.mjs, o que é impresso em process.on('exit') sai depois do resumo, e só a exigência de pass de R2 o descarta; um bloco falso completo ali ainda ganha (C5). Node 18 a 21, 22.0 a 22.16 e 23 a 25 não foram conferidos.",
      "alternative": "Cortar a saída na última linha ✖ failing tests: antes de procurar o resumo.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "allTestNames usa o mesmo detector?",
      "decision": "Sim: allTestNames e extractTests escolhem o formato pela mesma função.",
      "basis": "Com a prioridade fixa, uma linha # tests numa saída spec faz allTestNames devolver lista vazia, e o subcomando removed acharia que um teste que ainda roda sumiu.",
      "alternative": "Deixar allTestNames como está, fora da #39.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Os consumidores (capture.mjs, agy-bridge.py, roadmap-release-agy.py, gateFromCapture do roadmap-release.js) mudam?",
      "decision": "Não; os dois caminhos chamam o extrator e só ganham testes. O roadmap-release.js não é tocado, então o E60 não depende da ordem de merge com o E55.",
      "basis": "capture.mjs linha 394 e agy-bridge.py linha 254 já usam extractTests e o CLI; a DEC-008 põe o roadmap-release.js em série no E55 a E59.",
      "alternative": "Validar o total também no gateFromCapture.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "Corrigir o CLI de test-extract.mjs, que descarta o arquivo quando --exit não vem?",
      "decision": "Não neste entregável; o executor registra o defeito como pendência no tracker.",
      "basis": "Os dois chamadores passam --exit, e o card trata só da contagem; corrigir aumenta o escopo sem critério que o cubra.",
      "alternative": "Corrigir a linha 416 junto, com um teste do CLI sem --exit.",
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
      "input": "Saída TAP com # tests 998 (stdout de um teste) antes do resumo # tests 2.",
      "expected": "format node-tap, total 2."
    },
    {
      "id": "C2",
      "input": "Saída spec com a linha crua # tests 999 antes de ℹ tests 3.",
      "expected": "format node-spec, total 3; allTestNames devolve os nomes do spec."
    },
    {
      "id": "C3",
      "input": "Saída spec real com um teste que falha com new Error('saída:\\n      Tests  5 passed (5)') ou com ℹ tests 50 na mensagem, reimpressa recuada na seção ✖ failing tests: depois do resumo real.",
      "expected": "format node-spec com o total real, o nome da falha em failedNames e allTestNames com os nomes do spec; nunca vitest nem total 5 ou 50."
    },
    {
      "id": "C4",
      "input": "Saída vitest com # tests 999 antes da linha Tests  97 passed (97).",
      "expected": "format vitest, total 97, failedNames null."
    },
    {
      "id": "C5",
      "input": "node --test --test-isolation=none (ou node arquivo.test.mjs) com dois testes e process.on('exit') imprimindo # tests 800 e ℹ tests 800 depois do resumo.",
      "expected": "total 2, porque as linhas soltas não têm pass. Limite registrado: um bloco falso com tests e pass impresso no exit ainda ganharia."
    }
  ]
}
```
