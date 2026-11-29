# Plano E60 -- Contagem de testes pelo resumo do runner

Spec: `spec.md` (nesta pasta). Card E60 do roadmap `docs/plans/roadmap-pos-2-7-0/`, REQ-014, issue #39 itens 1 e 2. Raiz do trabalho: `D:/projects/claude-play-wt/E60`, branch `e/pos-2.7.0-E60`. Os comandos deste plano rodam a partir dessa raiz, no Git Bash.

A correção fica em `plugins/productivity-tools/scripts/test-extract.mjs`. Os consumidores (`capture.mjs`, `agy-bridge.py`, `roadmap-release-agy.py`, `gateFromCapture` do `roadmap-release.js`) não mudam; os dois caminhos só ganham testes. A mudança não toca `plugins/productivity-tools/lib/` nem arquivo com cópia embutida, então não pede `embed.mjs --check`.

Não rodar a suíte inteira: só os comandos listados em cada tarefa. O G1 completo e os demais gates ficam para antes do merge na release, por conta de quem integra.

## Tarefas

### Tarefa 1: Extrator lê formato e contagens pelo resumo do runner

Arquivos: `plugins/productivity-tools/scripts/test-extract.mjs` e `plugins/productivity-tools/scripts/test-extract.test.mjs`.

**1. Testes primeiro.** Em `test-extract.test.mjs`, com nomes começando por `E60`. O helper `run(reporter)` passa a aceitar a fonte do arquivo de teste como segundo parâmetro, com `SUITE` por padrão, para os casos de saída real; os testes existentes não mudam.

Vermelhos antes da correção:

- AC1, caso TAP fixo: `# tests 999` e `# pass 999` antes do bloco real (`# tests 2`, `# pass 2`, `# fail 0`) espera `total` 2 e `pass` 2 (C1). Incluir também uma linha `# pass 999` solta, separada de qualquer linha `tests`.
- AC1, caso spec fixo: `ℹ tests 999` e `ℹ pass 999` antes do bloco real `ℹ tests 2` espera `total` 2 e `pass` 2.
- AC1, caso real: arquivo de teste em pasta temporária com `console.log('tests 998')`, rodado com `--test-reporter=tap`; `total` é o número real de testes.
- AC3 (a): saída spec fixa com a linha crua `# tests 999` antes de `ℹ tests 3`; espera `format` `node-spec` e `total` 3 (C2).
- AC3 (b): saída vitest com `# tests 999` antes de `Tests  97 passed (97)`; espera `format` `vitest`, `total` 97 e `failedNames` `null` (C4).
- AC3 (d): `allTestNames()` da saída (a) devolve os nomes do spec, não a lista vazia.
- C5, variante spec: bloco spec de texto fixo, de 2 testes, seguido das linhas soltas `# tests 800` e `ℹ tests 800`; espera `format` `node-spec` e `total` 2.

De preservação (já passam antes e continuam passando):

- AC3 (c): saída spec real de um arquivo com um teste que passa e um que falha com `new Error('saída:\n      Tests  5 passed (5)')`; espera `node-spec`, o total real, o nome da falha em `failedNames` e `allTestNames()` com os nomes do spec (C3). Repetir a conferência de formato e total com `ℹ tests 50` dentro da mensagem do erro.
- AC4: duas linhas `Tests` (`Tests  3 passed (3)` e depois `Tests  1 failed | 4 passed (5)`); espera `format` `vitest`, `total` 5, `fail` 1 e `failedNames` `null`.
- C5, variante TAP: bloco TAP de texto fixo, de 2 testes, seguido das linhas soltas `# tests 800` e `ℹ tests 800`; espera `node-tap` e `total` 2.

Rodar `node --test plugins/productivity-tools/scripts/test-extract.test.mjs` e ver falhar exatamente nos casos da primeira lista.

**2. Implementar o detector.** Função interna (não exportada) `runnerSummary(lines) -> { format, counts } | null`, sobre as linhas já sem ANSI, com `format` em `node-tap`, `node-spec` ou `vitest` e `counts` com `total`, `pass`, `fail` e `skipped`:

- Bloco do node: cabeçalho `^# tests (\d+)\s*$` ou `^ℹ tests (\d+)\s*$`, em coluna 0; seguem as linhas contíguas do mesmo prefixo no padrão `^<prefixo> (\w+) ([\d.]+)\s*$`, até a primeira que não casa. Só é candidato com a chave `pass`; vale a primeira ocorrência de cada chave; `fail` e `skipped` ausentes ficam `null`. Não exigir `fail` nem `suites`.
- Corte: se houver uma linha `✖ failing tests:` em coluna 0 depois do último bloco node-spec candidato, ela e tudo o que vem depois saem da disputa.
- Escolha: entre os blocos candidatos e as linhas que casam `VITEST_TESTS` fora do corte, vence a de maior índice (para o bloco, o índice do cabeçalho); o formato é o tipo dela. A linha do vitest vale sozinha, e as contagens dela são lidas como hoje.

`summary()` sai, substituída pelo leitor do bloco; `vitestSummary()` passa a ser a leitura de uma linha `Tests` dentro do detector, mantendo a regra da última linha. `extractTests()` e `allTestNames()` escolhem o formato só por `runnerSummary`, e o `some()` com prioridade fixa sai das duas. O objeto devolvido por `extractTests` mantém as mesmas chaves e os mesmos nomes de formato, com o caso `unknown` como hoje. `tapNames`, `specNames`, `tapAllNames`, `specAllNames` e o CLI não mudam. Atualizar o comentário do topo do arquivo se ele deixar de descrever a escolha do formato.

**3. Ver passar** todos os comandos de verificação da tarefa. As fixtures dos consumidores (`plan-coordinator` em `flow.test.mjs`, `slices.test.mjs` e `gate.test.mjs`, `capture.test.mjs`, `copy-budget.test.mjs`, `agy-bridge.test.mjs`, `gates.test.mjs` do `roadmap-release` e os testes E52 de `roadmap-release-agy.test.mjs`) têm de continuar verdes sem edição. O `gates.test.mjs` só é rodado, nunca editado (DEC-008). Nos comandos de `agy-bridge.test.mjs` e do filtro E52, a saída TAP não pode ter nenhum `# SKIP`: sem Python os testes são pulados e o exit continua 0.

**4. Commit:** `fix(productivity-tools): contagem de testes pelo resumo do runner`.

### Tarefa 2: Testes dos consumidores js e agy

Arquivos: `plugins/productivity-tools/scripts/capture.test.mjs` e `plugins/productivity-tools/scripts/agy-bridge.test.mjs`. Nenhum arquivo de produção muda.

**1. Teste do caminho js (AC2).** Em `capture.test.mjs`, um teste de nome começando por `E60 AC2`: dentro de `withRepo`, gravar um arquivo de teste com dois testes que passam, o primeiro imprimindo um resumo completo falso nas duas formas (`tests 999`, `suites 0`, `pass 999`, `fail 0`, e as mesmas linhas com o prefixo `ℹ `). Para `tap` e para `spec`, rodar `capture.mjs run --tests -- node --test --test-reporter=<r> <arquivo>` com nonce próprio e conferir `extract.total` 2, `extract.pass` 2, `extract.format` igual ao do reporter e `checkCapture` aceitando a linha.

**2. Teste do caminho agy (AC5).** Em `agy-bridge.test.mjs`, ao lado do `E52 AC2`, um `pyTest` de nome começando por `E60 AC5`: chamar `run_test_extract(args['root'], texto, 0)` com `root` igual a `PLUGIN` e um texto TAP com `# tests 999` antes do bloco real (`# tests 2`, `# pass 2`, `# fail 0`); esperar `format` `node-tap` e `total` 2.

**3. Ver o vermelho com o extrator antigo.** Trocar temporariamente só o extrator pela versão de antes da Tarefa 1 (commit `7d310e8`):

`git show 7d310e8:plugins/productivity-tools/scripts/test-extract.mjs > plugins/productivity-tools/scripts/test-extract.mjs`

`node --test --test-name-pattern="E60" plugins/productivity-tools/scripts/capture.test.mjs plugins/productivity-tools/scripts/agy-bridge.test.mjs`

Os dois testes novos devem falhar com total 999. Restaurar com `git checkout -- plugins/productivity-tools/scripts/test-extract.mjs` e conferir em `git status --short` que só os dois arquivos de teste desta tarefa estão modificados.

**4. Ver passar** os comandos de verificação da tarefa. Os testes de `agy-bridge.test.mjs` precisam rodar de fato com o Python 3.12 desta máquina: a saída TAP não tem nenhum `# SKIP`, e o `E60 AC5` aparece como `ok`. Pulo não conta como verde.

**5. Commit:** `test(productivity-tools): consumidores js e agy usam o resumo do runner`.

## Fechamento

Ao fechar o entregável, quem atualiza o tracker registra como pendência o defeito do CLI de `test-extract.mjs` sem `--exit` (o argumento de índice 0, que é o arquivo, é descartado), conforme a R6 da spec. Nenhuma tarefa corrige esse defeito.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E60",
  "title": "Contagem de testes pelo resumo do runner",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-7-0/",
  "constraints": [
    "Trabalhar só em D:/projects/claude-play-wt/E60, no branch e/pos-2.7.0-E60.",
    "Não editar roadmap-release.js nem gates.test.mjs (DEC-008; o E55 corre em paralelo).",
    "Não editar capture.mjs, agy-bridge.py nem roadmap-release-agy.py: eles só ganham testes.",
    "Não mudar as chaves do objeto de extractTests (format, exit, total, pass, fail, skipped, failedNames) nem os nomes de formato (node-tap, node-spec, vitest, unknown).",
    "Não somar resumos de várias execuções na mesma saída; nas linhas Tests do vitest vale a última.",
    "Fora do escopo: itens 3 e 4 da issue #39, nomes de falha falsificados por linha not ok e o CLI sem --exit.",
    "Não rodar a suíte inteira nas tarefas; o G1 completo fica para antes do merge na release.",
    "Não alterar versão em plugin.json nem no README.md neste branch.",
    "Cada tarefa termina com os comandos de verificação dela passando; teste agy pulado por falta de Python não conta como verde.",
    "A evidência do AC5 só vale com a saída sem nenhum # SKIP: rodar o comando dela com --test-reporter=tap, como nos checks.",
    "No fechamento, registrar no tracker a pendência do CLI de test-extract.mjs sem --exit (R6 da spec); nenhuma tarefa edita a pasta do roadmap."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "Extrator lê formato e contagens pelo resumo do runner",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/scripts/test-extract.mjs"
        ],
        "test": [
          "plugins/productivity-tools/scripts/test-extract.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "extractTests(text, exit) -> { format, exit, total, pass, fail, skipped, failedNames }",
        "allTestNames(text) -> string[]"
      ],
      "consumes": [],
      "covers": [
        "AC1",
        "AC3",
        "AC4",
        "C1",
        "C2",
        "C3",
        "C4",
        "C5"
      ],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": {
        "ambiguity": 0,
        "reasoning": 1,
        "blast": 1,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node --test plugins/productivity-tools/scripts/test-extract.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/scripts/capture.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test --test-reporter=tap plugins/productivity-tools/scripts/agy-bridge.test.mjs",
          "expect": "exit 0, nenhum # SKIP na saída"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs plugins/productivity-tools/skills/plan-coordinator/workflow/slices.test.mjs plugins/productivity-tools/skills/plan-coordinator/workflow/gate.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/gates.test.mjs plugins/productivity-tools/scripts/copy-budget.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test --test-reporter=tap --test-name-pattern=\"E52\" plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs",
          "expect": "exit 0, nenhum # SKIP na saída"
        },
        {
          "cmd": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 2,
      "title": "Testes dos consumidores js e agy",
      "deps": [
        1
      ],
      "files": {
        "create": [],
        "modify": [],
        "test": [
          "plugins/productivity-tools/scripts/capture.test.mjs",
          "plugins/productivity-tools/scripts/agy-bridge.test.mjs"
        ]
      },
      "writes": [],
      "produces": [],
      "consumes": [
        {
          "task": 1,
          "sig": "extractTests(text, exit) -> { format, exit, total, pass, fail, skipped, failedNames }"
        }
      ],
      "covers": [
        "AC2",
        "AC5"
      ],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": {
        "ambiguity": 0,
        "reasoning": 2,
        "blast": 0,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node --test plugins/productivity-tools/scripts/capture.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test --test-reporter=tap plugins/productivity-tools/scripts/agy-bridge.test.mjs",
          "expect": "exit 0, nenhum # SKIP na saída"
        },
        {
          "cmd": "node --test --test-reporter=tap --test-name-pattern=\"E60 AC5\" plugins/productivity-tools/scripts/agy-bridge.test.mjs",
          "expect": "exit 0, o teste E60 AC5 aparece como ok e sem # SKIP"
        }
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
      "command": "node --test plugins/productivity-tools/scripts/capture.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC3",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/scripts/test-extract.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC4",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/scripts/test-extract.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC5",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/scripts/agy-bridge.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Como dividir o trabalho em tarefas?",
      "decision": "Duas tarefas em série: o extrator com os testes dele (critérios 1, 3 e 4) e depois os testes dos consumidores js e agy (critérios 2 e 5), cada uma com 2 arquivos.",
      "basis": "É a divisão sugerida pela spec e cada tarefa fica dentro do limite de 4 arquivos.",
      "alternative": "Uma tarefa única com os 4 arquivos.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Como a tarefa só de testes dos consumidores mostra o vermelho, se a correção entra na Tarefa 1?",
      "decision": "O executor troca temporariamente test-extract.mjs pela versão do commit 7d310e8, vê os testes E60 falharem, restaura o arquivo e confere o git status antes do commit.",
      "basis": "Tarefas de código são test-first, e 7d310e8 é o HEAD do worktree antes de qualquer mudança no extrator.",
      "alternative": "Marcar a Tarefa 2 como isenta de test-first.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Qual o nome e a assinatura do detector, e o que acontece com summary() e vitestSummary()?",
      "decision": "runnerSummary(lines) -> { format, counts } | null, interna ao módulo; summary() vira o leitor do bloco dentro dele e vitestSummary() passa a ler a linha Tests escolhida.",
      "basis": "A spec deixa o nome para o plano; extractTests e allTestNames são as únicas entradas usadas fora do módulo, e os testes passam por elas.",
      "alternative": "Exportar o detector e testá-lo direto.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Quais testes de consumidor a Tarefa 1 roda?",
      "decision": "Os arquivos capture.test.mjs, copy-budget.test.mjs, agy-bridge.test.mjs, flow.test.mjs, slices.test.mjs e gate.test.mjs do plan-coordinator, gates.test.mjs do roadmap-release (só rodado, sem edição), os testes E52 de roadmap-release-agy.test.mjs filtrados por nome e o lint do plugin (G2); nos arquivos agy a saída TAP não pode ter # SKIP; a suíte inteira não roda.",
      "basis": "São os testes que o extrator afeta, apontados pelas revisões da spec e do plano: gates.test.mjs roda o capture com --tests, o reporter padrão e falhas, e copy-budget.test.mjs confere o total de uma suíte real de 63 testes; a DEC-008 proíbe editar o gates.test.mjs, não rodá-lo; sem Python os testes agy são pulados com exit 0. O G1 fica para antes do merge na release.",
      "alternative": "Rodar o G1 completo na tarefa.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "O plano precisa do embed --check (G5)?",
      "decision": "Não nas tarefas: nenhuma toca plugins/productivity-tools/lib/ nem arquivo com cópia embutida.",
      "basis": "test-extract.mjs não é alvo do embed.mjs, e a busca por summary(lines e vitestSummary em plugins/ só acha o próprio extrator.",
      "alternative": "Rodar o embed --check dos quatro alvos mesmo sem mudança em lib/.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "Como a evidência do AC5 recusa um teste pulado, se o comando dela é o da marca da spec?",
      "decision": "O comando da linha de evidência fica igual ao da spec; a ausência de # SKIP é cobrada nos checks das tarefas, com --test-reporter=tap, e numa restrição do plano.",
      "basis": "O check do plan-tool recusa comando diferente do da marca (evidence-command-differs), e a spec não é editada.",
      "alternative": "Pôr --test-reporter=tap no comando da evidência e mudar a marca na spec.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
