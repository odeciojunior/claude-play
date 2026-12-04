# Plano E110 -- Suíte completa fora do revisor, com hash de árvore, duração e stdin

Spec: `spec.md` nesta pasta. Cinco tarefas de código em sequência e uma de verificação. As tarefas 2 a 5 mexem em arquivos comuns (`implementer.md`, `task-reviewer.md`, `agent-contracts.test.mjs`), por isso a cadeia é linear.

Execução em worktree própria sobre a branch `release/pos-2.10.4`. A integração vem depois do E108 e do E114: o E114 também acrescenta um item em "Fixed rules" do `plan-author.md` e um teste no fim do `agent-contracts.test.mjs`; no conflito, os dois itens e os dois testes ficam. Gates em `docs/plans/pos-2-10-4-pre-merge-gates.json`.

## Tarefas

### Tarefa 1: treeHash e durationMs na linha de captura

Arquivos: `plugins/productivity-tools/scripts/capture.mjs` e `capture.test.mjs`. Cobre o AC1 e os casos C1, C2 e C3 (spec, "AC1 -- treeHash e durationMs na linha de captura").

Teste primeiro, em `capture.test.mjs`, sobre `makeRepo` (`capture.test.mjs:24-29`), `runCli` (`capture.test.mjs:35-38`) e `digestOk` (`capture.test.mjs:705`). Nomes:

- `E110 AC1: treeHash e o da arvore intocada, na linha impressa, na gravada e na de line`: com um arquivo já no índice real e outro solto; o valor esperado é o `git write-tree` de um índice temporário (`GIT_INDEX_FILE` numa pasta de `os.tmpdir()`) após `git add -A`, calculado pelo próprio teste. Inclui o C2: comando que grava só em `.pt-review/` (com `.gitignore` de conteúdo `*`) mantém o hash.
- `E110 AC1: treeHash nulo quando o comando grava arquivo nao ignorado`: um nome de arquivo diferente em cada execução, para a árvore mudar nas duas.
- `E110 AC1: treeHash nulo com o indice real corrompido`: grava bytes inválidos em `.git/index` antes da captura.
- `E110 AC1: durationMs mede so o comando com o now injetado`: `runCapture` com `now` falso; as chamadas, em ordem, são a da varredura, a de antes e a de depois do comando, e a diferença das duas últimas é um valor conhecido.

Os três primeiros rodam com comando de exit 0 e de exit 3 e conferem que `code` e `exit` são os do comando e que o digest confere.

O teste existente `run --brief: sem tail e tailCut, ...` (`capture.test.mjs:802-822`) compara duas execuções com `deepEqual` (`capture.test.mjs:820`): passa a retirar `durationMs` dos dois restos, como já retira `path`, e a conferir que cada um é inteiro não negativo. Se outro teste comparar linhas de execuções distintas, o mesmo ajuste vale; nenhum teste é apagado.

Implementação em `capture.mjs`:

- `treeHashOf(cwd, env) -> string | null`, perto de `gitOut` (`capture.mjs:336-339`), no desenho de `tools/gate/linux-run.mjs:55-72` sem o `commit-tree`: índice real por `git -C <cwd> rev-parse --git-path index` resolvido contra `cwd`, cópia em pasta temporária de `os.tmpdir()` com a data recuada em 1 s, `add -A` e `write-tree` com `GIT_INDEX_FILE`, pasta apagada no `finally`; sem índice real, índice vazio. `spawnSync('git', ...)` próprio com `env`, `cwd` e `windowsHide: true`. Qualquer falha devolve `null`, nunca lança. Falta importar `node:os`.
- Em `runCapture` (`capture.mjs:543-593`): hash antes, `now()`, o `spawnSync` de `capture.mjs:563`, `now()`, hash depois. `treeHash` só quando os dois são iguais e não nulos; `durationMs` inteiro não negativo. Os dois entram na `base` (`capture.mjs:572-585`) depois de `exit`. `sign`, `buildLine`, `runLine` e `runPairs` não mudam.
- Uma linha no comentário de uso (`capture.mjs:2-40`) descrevendo os dois campos.

Não tocar em `lib/` nem em `.js` de workflow. Commit: `feat(productivity-tools): treeHash e durationMs na linha de captura (E110)`.

### Tarefa 2: Revisor confia na captura e implementador roda a suíte uma vez

Arquivos: `plugins/productivity-tools/agents/task-reviewer.md`, `agents/implementer.md` e `scripts/agent-contracts.test.mjs`. Cobre o AC2 e os casos C4 e C5.

Teste primeiro, no fim de `agent-contracts.test.mjs`, com o auxiliar `section` (`agent-contracts.test.mjs:121-128`):

- `E110 AC2: task-reviewer confia na captura de arvore igual e a retomada reexecuta`: os itens do contrato listados na spec, "AC2 -- revisor confia na captura de árvore igual; retomada reexecuta" (trechos, ordem das três regras e ausência de `pt-evidence` e `absolute-git-dir`).
- `E110 AC2: implementer roda o teste direcionado no vermelho-verde e a suite completa uma vez`: a frase abaixo dentro de "## Implementation mode".

Implementação: em `task-reviewer.md`, a regra "Trusted capture" com o texto literal da spec (mesma seção AC2), em "Rules for every mode", imediatamente antes de `task-reviewer.md:32`; as linhas `task-reviewer.md:32-33` ficam intactas (`prompts.test.mjs:458-466` as fixa). Em `implementer.md`, logo depois do item de teste primeiro (`implementer.md:26`), o item literal da spec: "- In the red-green cycle run only the targeted test of the task (its test file or test name), red and green with the identical command; run the full suite once, after the last change, through the `CAPTURE:` line when the prompt has one."

Commit: `feat(productivity-tools): revisor confia na captura de arvore igual (E110)`.

### Tarefa 3: Regra de stdin no implementador e nos revisores

Arquivos: `agents/implementer.md`, `agents/task-reviewer.md`, `agents/final-reviewer.md` e `scripts/agent-contracts.test.mjs`. Cobre parte do AC3. As tarefas 3, 4 e 5 inserem a mesma frase literal da spec, "AC3 -- regra de stdin nos agentes que usam Bash" (o item que começa em "- Stdin: every Bash command you run yourself"), sem alteração, uma vez por arquivo.

Teste primeiro, no fim de `agent-contracts.test.mjs`: `E110 AC3: os agentes com Bash trazem a regra de stdin`, com a frase literal numa constante e, por ora, a lista dos três agentes desta tarefa. A lista `names` (`agent-contracts.test.mjs:9`) não muda, e o teste não usa o número do limite de cópia nem a palavra proibida (`agent-contracts.test.mjs:207-213`).

Implementação:

- `implementer.md`: em "## Working directory" (`implementer.md:15-17`), que vale nos dois modos. Logo depois da frase de stdin, acrescentar um item próprio com "`command` reports the string with the redirect", sem mudar a frase literal que o teste confere.
- `task-reviewer.md`: último item de "## Rules for every mode", antes de "## Reading a range" (`task-reviewer.md:37`).
- `final-reviewer.md`: último item de "## Rules for every mode" (`final-reviewer.md:22-25`).

Commit: `feat(productivity-tools): regra de stdin no implementador e nos revisores (E110)`.

### Tarefa 4: Regra de stdin no script-runner, no test-integrity e no spec-author

Arquivos: `agents/script-runner.md`, `agents/test-integrity.md`, `agents/spec-author.md` e `scripts/agent-contracts.test.mjs`. Cobre parte do AC3.

Teste primeiro: acrescentar os três à lista do teste da tarefa 3 e conferir no `script-runner.md` e no `test-integrity.md` o trecho `except the stdin redirect of the rule below`.

Implementação:

- `script-runner.md`: em "## Steps", item solto depois da lista numerada (`script-runner.md:20-22`) e antes do parágrafo do wrapper; o passo 1 (`script-runner.md:20`) troca "or run anything else." por "or run anything else, except the stdin redirect of the rule below; a compound command is wrapped as `{ <command>; } < /dev/null`." As frases fixadas em `agent-contracts.test.mjs:198-205` e `prompts.test.mjs:469-477` ficam.
- `test-integrity.md`: em "## Steps", item solto depois do passo 4 (`test-integrity.md:22`); o passo 2 (`test-integrity.md:20`), que tem "Run exactly the command given, once", passa a terminar com ", except the stdin redirect of the rule below": "The program calls git in the current directory. Run exactly the command given, once, in the Bash tool, except the stdin redirect of the rule below." As frases fixadas em `agent-contracts.test.mjs:22-25` e `prompts.test.mjs:439-444` ficam.
- `spec-author.md`: último item de "## Fixed rules" (`spec-author.md:41`).

Commit: `feat(productivity-tools): regra de stdin no script-runner, test-integrity e spec-author (E110)`.

### Tarefa 5: Regra de stdin no plan-author e contrato sobre todo agente com Bash

Arquivos: `agents/plan-author.md` e `scripts/agent-contracts.test.mjs`. Fecha o AC3.

Teste primeiro: o teste da tarefa 3 deixa a lista fixa, lê todos os `agents/*.md` (importar `readdirSync`), filtra os que têm `Bash` na linha `tools:` do frontmatter, confere que o conjunto contém ao menos os 7 nomes da spec e que cada um contém a frase literal; as conferências do `script-runner.md` e do `test-integrity.md` ficam. Falha enquanto o `plan-author.md` não tem a frase.

Implementação: último item de "## Fixed rules" do `plan-author.md` (`plan-author.md:42`).

Commit: `feat(productivity-tools): regra de stdin em todo agente com Bash (E110)`.

### Tarefa 6: Verificação geral

Sem mudar código: rodar as checagens do bloco de dados (spec, "Verificação geral"), que incluem os testes globais que leem os agentes ou medem a linha de captura, o lint do plugin e o `embed.mjs --check` nos 4 alvos. Os gates G2 a G7 de `docs/plans/pos-2-10-4-pre-merge-gates.json` rodam no pré-merge da release branch. Falha aqui volta para a tarefa que a causou. Sem commit. A versão do plugin não sobe.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E110",
  "title": "Suíte completa fora do revisor, com hash de árvore, duração e stdin",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-10-4/",
  "constraints": [
    "Repositório público: nenhum caminho pessoal, nome de projeto privado, id de sessão ou texto de transcrição em arquivo commitado.",
    "Execução em worktree própria sobre a branch release/pos-2.10.4; integra depois do E108 e do E114, mantendo no conflito os itens de Fixed rules do plan-author.md e os testes no fim de agent-contracts.test.mjs dos dois cards.",
    "Gates em docs/plans/pos-2-10-4-pre-merge-gates.json.",
    "Não mudar roadmap-release.js, coordinator.js nem lib embutida (DEC-020, REQ-003).",
    "Não subir a versão do plugin (DEC-042).",
    "Não editar a pasta do roadmap.",
    "Os revisores continuam sem pt-evidence e sem absolute-git-dir no texto; a regra de tarefa retomada do task-reviewer.md não muda.",
    "Editar sempre CLAUDE.md, nunca AGENTS.md."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "treeHash e durationMs na linha de captura",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/scripts/capture.mjs"
        ],
        "test": [
          "plugins/productivity-tools/scripts/capture.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "linha de run do capture.mjs: treeHash (string | null), durationMs (inteiro >= 0)"
      ],
      "consumes": [],
      "covers": [
        "AC1",
        "C1",
        "C2",
        "C3"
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
          "cmd": "node --test plugins/productivity-tools/scripts/capture.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/scripts/copy-budget.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/review.test.mjs plugins/productivity-tools/scripts/pre-merge.test.mjs",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 2,
      "title": "Revisor confia na captura e implementador roda a suíte uma vez",
      "deps": [
        1
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/agents/task-reviewer.md",
          "plugins/productivity-tools/agents/implementer.md"
        ],
        "test": [
          "plugins/productivity-tools/scripts/agent-contracts.test.mjs"
        ]
      },
      "writes": [],
      "produces": [],
      "consumes": [
        {
          "task": 1,
          "sig": "linha de run do capture.mjs: treeHash (string | null), durationMs (inteiro >= 0)"
        }
      ],
      "covers": [
        "AC2",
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
          "cmd": "node --test plugins/productivity-tools/scripts/agent-contracts.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/review.test.mjs",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 3,
      "title": "Regra de stdin no implementador e nos revisores",
      "deps": [
        2
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/agents/implementer.md",
          "plugins/productivity-tools/agents/task-reviewer.md",
          "plugins/productivity-tools/agents/final-reviewer.md"
        ],
        "test": [
          "plugins/productivity-tools/scripts/agent-contracts.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "teste 'E110 AC3: os agentes com Bash trazem a regra de stdin' em agent-contracts.test.mjs"
      ],
      "consumes": [],
      "covers": [
        "AC3"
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
          "cmd": "node --test plugins/productivity-tools/scripts/agent-contracts.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/review.test.mjs",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 4,
      "title": "Regra de stdin no script-runner, no test-integrity e no spec-author",
      "deps": [
        3
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/agents/script-runner.md",
          "plugins/productivity-tools/agents/test-integrity.md",
          "plugins/productivity-tools/agents/spec-author.md"
        ],
        "test": [
          "plugins/productivity-tools/scripts/agent-contracts.test.mjs"
        ]
      },
      "writes": [],
      "produces": [],
      "consumes": [
        {
          "task": 3,
          "sig": "teste 'E110 AC3: os agentes com Bash trazem a regra de stdin' em agent-contracts.test.mjs"
        }
      ],
      "covers": [
        "AC3"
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
          "cmd": "node --test plugins/productivity-tools/scripts/agent-contracts.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/scripts/spec-tool.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 5,
      "title": "Regra de stdin no plan-author e contrato sobre todo agente com Bash",
      "deps": [
        4
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/agents/plan-author.md"
        ],
        "test": [
          "plugins/productivity-tools/scripts/agent-contracts.test.mjs"
        ]
      },
      "writes": [],
      "produces": [],
      "consumes": [
        {
          "task": 3,
          "sig": "teste 'E110 AC3: os agentes com Bash trazem a regra de stdin' em agent-contracts.test.mjs"
        }
      ],
      "covers": [
        "AC3"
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
          "cmd": "node --test plugins/productivity-tools/scripts/agent-contracts.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/scripts/independence.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/plan-writer/adoption-text.test.mjs",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 6,
      "title": "Verificação geral",
      "deps": [
        1,
        2,
        3,
        4,
        5
      ],
      "files": {
        "create": [],
        "modify": [],
        "test": []
      },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": [],
      "testFirst": {
        "exempt": "verificação: só roda suítes e gates, sem mudar código"
      },
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": true,
      "score": {
        "ambiguity": 0,
        "reasoning": 0,
        "blast": 0,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node --test \"plugins/**/*.test.mjs\" \".claude/hooks/*.test.mjs\" \"tools/**/*.test.mjs\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js",
          "expect": "exit 0"
        }
      ]
    }
  ],
  "evidence": [
    {
      "ac": "AC1",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/scripts/capture.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/scripts/agent-contracts.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC3",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/scripts/agent-contracts.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Como cortar o card em tarefas?",
      "decision": "capture.mjs com seus testes; revisor e implementador; regra de stdin em três tarefas de no máximo 4 arquivos; verificação geral. Cadeia linear.",
      "basis": "É o corte sugerido na spec, com a regra de stdin dividida porque passa de 4 arquivos; um só teste cresce até o filtro final, e as tarefas 2 a 5 escrevem em arquivos comuns.",
      "alternative": "Uma só tarefa para todos os textos de agente.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Em qual seção do implementer.md entra a regra de stdin?",
      "decision": "Em Working directory.",
      "basis": "É a seção que rege como todo comando roda e vale nos dois modos; em Implementation mode a regra deixaria o modo de correção de fora.",
      "alternative": "Em Implementation mode, citada na spec como exemplo.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Onde entra a regra em script-runner.md e test-integrity.md, que não têm seção de regras?",
      "decision": "Como item solto na seção Steps, depois da lista numerada.",
      "basis": "Steps é a única seção de regras gerais desses dois agentes; a spec aceita seção equivalente.",
      "alternative": "Criar uma seção Rules nova em cada um.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "O que fazer com o teste de --brief que compara duas execuções campo a campo, agora que durationMs varia?",
      "decision": "Retirar durationMs da comparação e conferir em cada linha que é inteiro não negativo; treeHash continua comparado.",
      "basis": "capture.test.mjs:820 usa deepEqual sobre os restos de duas execuções; a duração não é determinística e o hash de uma árvore intocada é.",
      "alternative": "Injetar now por runCapture nesse teste, que hoje usa a CLI.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Em que ordem ficam a varredura, o hash e o relógio em runCapture?",
      "decision": "Varredura, hash de antes, now, comando, now, hash de depois.",
      "basis": "Deixa os dois now colados no comando, como pede a R1 da spec, e dá ao teste de duração uma sequência fixa de chamadas.",
      "alternative": "Calcular o primeiro hash antes da varredura.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
