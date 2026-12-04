# Plano E116 -- Dieta de contexto e de saída do implementador

Spec: `spec.md` (`spec/1`). Duas fatias independentes, cada uma entregável sozinha: as regras novas no `implementer.md` (AC1) e o aviso `task-too-big` no `check` do `plan-tool` (AC2). Caminhos relativos à raiz do repositório.

Estado de partida: a release `release/pos-2.10.4` com o E111 integrado. O E111 muda só `scripts/capture.mjs` e `scripts/capture.test.mjs`; `agents/implementer.md`, `scripts/plan-tool.mjs` e os testes deles são os mesmos na release e em `feat/pos-2-10-4-E111`. A execução é em worktree própria sobre `release/pos-2.10.4`. Os gates antes de integrar (G7 e G2 a G6, `docs/plans/pos-2-10-4-pre-merge-gates.json`) rodam pelo orquestrador (DEC-024).

Os testes novos só leem arquivos do repositório e escrevem em pasta temporária: precisam passar também no Windows (o `read` de `agent-contracts.test.mjs:10` já normaliza CRLF; caminhos com `path.join`) e num contêiner sem rede.

## Tarefas

### Tarefa 1: Regras de leitura, captura e relatório no implementer

Arquivos: `plugins/productivity-tools/agents/implementer.md` e `plugins/productivity-tools/scripts/agent-contracts.test.mjs`.

1. Teste primeiro. Acrescentar no fim de `agent-contracts.test.mjs` um teste `E116 AC1: implementer reads by passage, reads the capture file, edits before writing and points to the capture line`, usando o `section` do arquivo (o mesmo de `agent-contracts.test.mjs:138-146`). Ele confere:
   - em `read('implementer.md')`, a posição de `## Reading and editing` fica depois de `## Fix mode` e antes de `## CAPTURE`;
   - `section('implementer.md', '## Reading and editing', '## CAPTURE')` contém, literalmente, as quatro linhas do passo 2;
   - `section('implementer.md', '## Report')` contém, literalmente, a linha do passo 3.
2. Rodar `node --test --test-name-pattern="E116 AC1" plugins/productivity-tools/scripts/agent-contracts.test.mjs` e ver falhar. Depois inserir em `implementer.md`, entre o fim de `## Fix mode` (`implementer.md:36-43`) e `## CAPTURE` (`implementer.md:45`), a seção `## Reading and editing`, com a frase de abertura `These rules apply in both modes.` e estas linhas:
   - `- Partial reading: in a file of more than 400 lines, find the passage with Grep (`-n`) and read it with `Read` using `offset`/`limit` of up to 400 lines; read the whole file only when the task changes most of it.`
   - `- No rereading: do not read again a passage already read in this call unless it changed since; the result of an Edit already confirms the replacement.`
   - `- Captured output: to see the output of a captured check, find the failure with Grep in the file at the `path` of the printed line and read only that passage with `offset`/`limit`; never the whole file when it has more than 400 lines, and never through a pipe.`
   - `- Edit before Write: on a file that already exists use Edit; Write only creates a new file or replaces a file that the task rewrites entirely.`
3. Em `## Report`, logo depois da linha de `implementer.md:64`, no mesmo recuo de sub-item, acrescentar:
   - `- With a `CAPTURE:` line in the prompt, the text report and `concerns` point to the capture line (its `path`, `sha256` and `exit`) instead of pasting the test output or passages of the captured file; `checks[].output` stays the printed JSON line, whole.`
4. Rodar o mesmo comando do passo 2 até passar e depois as checagens da tarefa.

Cuidados: não reescrever nenhuma frase existente (`implementer.md:49`, `:53`, `:55`, `:59-64` ficam como estão); o texto novo não contém o literal `## CAPTURE` nem `## Report` e não repete a regra de stdin (`agent-contracts.test.mjs:260-273`). Além do arquivo de contratos, leem o `implementer.md`: `skills/roadmap-release/workflow/prompts.test.mjs` (`:402`, `:492`, `:605`) e `skills/roadmap-release/workflow/flow.test.mjs:7056`; o lint do plugin confere o frontmatter, que não muda.

Commit: `feat(agents): E116 dieta de leitura e de relatório do implementer`.

### Tarefa 2: Aviso task-too-big no check do plan-tool

Arquivos: `plugins/productivity-tools/scripts/plan-tool.mjs` e `plugins/productivity-tools/scripts/plan-tool.test.mjs`.

1. Teste primeiro, em `plan-tool.test.mjs` logo depois de `task-too-wide is a warning` (`plan-tool.test.mjs:571-575`), com nomes começando em `E116 AC2`, usando `check(mutate(...))`, sempre sobre `d.tasks[5]` do plano de exemplo:
   - (a) `covers = Array(6).fill('AC1')` (id repetido do spec do exemplo, sem `cover-unknown`): `errors` vazio e um `task-too-big` com `ref` `T6`;
   - (b) `checks` com 6 entradas `{ cmd: 'node --version', expect: 'exit 0' }`: `errors` vazio e o aviso em `T6`;
   - (c, caso C1) `files = { create: [], modify: [], test: [] }`, `noCommit = true` e as 6 checagens: `errors` vazio e nenhum `task-too-big`;
   - (d, caso C3) `covers = Array(5).fill('AC1')` e 5 checagens: nenhum `task-too-big`;
   - (caso C2) `files.modify` com mais `a.md`, `b.md`, `c.md`, `d.md` (5 arquivos), 6 em `covers` e 6 checagens: `errors` vazio, `task-too-wide` e um só `task-too-big` em `T6`, com a mensagem citando os dois limites e terminando em `divida a tarefa`; gravar o mesmo texto numa pasta de `tmpDir()` e rodar `runCli(['check', <arquivo>, '--spec', SPEC_PATH])`, que sai 0 e imprime `WARN task-too-big T6`; apagar a pasta no `finally`.
2. Rodar `node --test --test-name-pattern="E116 AC2" plugins/productivity-tools/scripts/plan-tool.test.mjs` e ver falhar.
3. Em `plan-tool.mjs`, junto de `TASK_FIELDS` (`plan-tool.mjs:17`), declarar `const MAX_TASK_COVERS = 5;` e `const MAX_TASK_CHECKS = 5;`. Logo depois do `warn('task-too-wide', ...)` (`plan-tool.mjs:450-451`), no mesmo laço por tarefa, quando `distinct.size > 0`, juntar as partes que passaram do limite, contando as entradas de `t.covers` e de `t.checks`: `<n> critérios em "covers" (mais de 5)` e `<n> checagens em "checks" (mais de 5)`, unidas por ` e `; havendo ao menos uma, emitir um único `warn('task-too-big', ref, ...)` com a mensagem `tarefa grande demais: <partes>; divida a tarefa`. Os números dos limites na mensagem vêm das constantes.
4. Rodar o comando do passo 2 até passar e depois as checagens da tarefa.

Cuidados: não mudar o código, a mensagem nem o limite de `task-too-wide`, nem o teste dele; o aviso novo nunca vira erro; a saída de texto e a `--json` (`plan-tool.mjs:807-835`) já imprimem `warnings` sem mudança. Os testes que exigem `warnings` vazio (`plan-tool.test.mjs:104`, `:113`, `:1263`) continuam verdes. Também usam o `plan-tool` sobre planos do repositório: `skills/plan-coordinator/scripts/progress.test.mjs:16` e `tools/measure/make-scenario.test.mjs:1240`.

Commit: `feat(plan-tool): E116 aviso task-too-big por critérios e checagens`.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E116",
  "title": "Dieta de contexto e de saída do implementador",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-10-4/",
  "constraints": [
    "Não editar a pasta do roadmap.",
    "Não mudar roadmap-release.js, coordinator.js, as libs de plugins/productivity-tools/lib/, scripts/capture.mjs, agents/plan-author.md, references/routing.md nem a tabela de roteamento.",
    "Não mudar o código, a mensagem nem o limite do aviso task-too-wide, nem o teste que o cobre.",
    "O aviso task-too-big nunca é erro: check continua saindo 0 com avisos.",
    "Não reescrever frases existentes do implementer.md; as regras novas entram como linhas novas, e a linha CAPTURE e a regra de checagem sem ela ficam como estão.",
    "Repositório público: nenhum dado pessoal, credencial ou caminho local em código, teste ou commit.",
    "Os testes passam no Linux, no Windows e num contêiner sem rede.",
    "Não mudar versão de plugin nesta branch (DEC-042)."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "Regras de leitura, captura e relatório no implementer",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/agents/implementer.md"
        ],
        "test": [
          "plugins/productivity-tools/scripts/agent-contracts.test.mjs"
        ]
      },
      "writes": [],
      "score": {
        "ambiguity": 0,
        "reasoning": 1,
        "blast": 2,
        "verifiability": 0
      },
      "produces": [],
      "consumes": [],
      "covers": [
        "AC1"
      ],
      "testFirst": true,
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
          "cmd": "node --test --test-name-pattern=\"E92 AC3\" plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/scripts/independence.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools",
          "expect": "exit 0"
        }
      ],
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false
    },
    {
      "n": 2,
      "title": "Aviso task-too-big no check do plan-tool",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/scripts/plan-tool.mjs"
        ],
        "test": [
          "plugins/productivity-tools/scripts/plan-tool.test.mjs"
        ]
      },
      "writes": [],
      "score": {
        "ambiguity": 0,
        "reasoning": 1,
        "blast": 2,
        "verifiability": 0
      },
      "produces": [],
      "consumes": [],
      "covers": [
        "AC2",
        "C1",
        "C2",
        "C3"
      ],
      "testFirst": true,
      "checks": [
        {
          "cmd": "node --test plugins/productivity-tools/scripts/plan-tool.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test --test-name-pattern=\"passes plan-tool check\" tools/measure/make-scenario.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/scripts/independence.test.mjs",
          "expect": "exit 0"
        }
      ],
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false
    }
  ],
  "evidence": [
    {
      "ac": "AC1",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/scripts/agent-contracts.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/scripts/plan-tool.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Como o plano divide o card?",
      "decision": "Duas tarefas sem dependência entre si, uma por critério de aceite, cada uma com o teste e o código no mesmo commit; sem tarefa final de verificação.",
      "basis": "A spec define duas fatias entregáveis sozinhas, sem arquivo em comum, e deixa os gates G7 e G2 a G6 com o orquestrador (DEC-024).",
      "alternative": "Acrescentar uma terceira tarefa que roda os gates.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Que raio de impacto as tarefas recebem, se o nível do card ficou para o plano?",
      "decision": "blast 2 nas duas tarefas: implementador na rota sonnet, revisor opus e portão.",
      "basis": "A spec registra que agents/*.md e plan-tool.mjs são caminhos sensíveis no SRC-02 e sobem o card para Pesado; pela tabela de lib/routing.mjs o total 4 com blast 2 fica em sonnet.",
      "alternative": "blast 1, com revisor sonnet e sem portão.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "O limite de critérios conta entradas de covers ou ids distintos, e conta casos de borda e efeitos?",
      "decision": "Conta as entradas de t.covers, de qualquer tipo de id, sem remover repetidos.",
      "basis": "A spec fala em cobrir mais de 5 critérios em covers e admite montar o caso (a) do AC2 com ids repetidos, o que só dá o aviso se as entradas forem contadas.",
      "alternative": "Contar só os ids distintos de critérios de aceite, o que exigiria um spec de teste com 6 critérios.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Quando os dois limites passam na mesma tarefa, saem um ou dois avisos task-too-big?",
      "decision": "Um só aviso por tarefa, com a mensagem citando os dois limites e os números.",
      "basis": "A spec pede um segundo aviso task-too-big com a ref da tarefa, cuja mensagem diz qual dos dois limites passou.",
      "alternative": "Um aviso por limite estourado.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Quais testes que leem os arquivos tocados entram como checagem?",
      "decision": "Na tarefa 1, os contratos, prompts.test.mjs, o teste E92 AC3 de flow.test.mjs, independence.test.mjs e o lint do plugin; na tarefa 2, plan-tool.test.mjs, progress.test.mjs, o teste do fixture nativo em make-scenario.test.mjs e independence.test.mjs. A suíte inteira fica com a execução e os gates.",
      "basis": "São os testes que leem implementer.md ou importam e rodam o plan-tool sobre planos do repositório; os fixtures lidos têm no máximo 3 critérios e 1 checagem por tarefa.",
      "alternative": "Rodar flow.test.mjs e make-scenario.test.mjs inteiros em cada tarefa.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
