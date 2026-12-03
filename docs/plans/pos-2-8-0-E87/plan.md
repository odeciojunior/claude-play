# Plano E87 -- Autorização externa e test-first sem BLQ falso

**Roadmap:** docs/plans/roadmap-pos-2-8-0/

Spec: `docs/plans/pos-2-8-0-E87/spec.md`. Todo o trabalho acontece no worktree da branch `e87-autorizacao`. Os testes das tarefas rodam no container Linux por `node tools/gate/linux-run.mjs` seguido do arquivo entre aspas (DEC-037, DEC-038).

**Orçamento do `roadmap-release.js` (DEC-041):** 280.849 caracteres LF antes da primeira tarefa. Só as tarefas 1 e 4 o tocam: no máximo 281.169 depois da tarefa 1 (peça 1, até 320) e 281.299 depois da tarefa 4 (peça 3, até 130). Nada existente sai do arquivo nem tem comentário encurtado (DEC-023).

**Achado deste plano:** o emit enxuto não leva `covers` (`plugins/productivity-tools/scripts/plan-tool.mjs:655-669`), e os dois planos comparados pelo `frozenTaskDiffs` no workflow vêm desse emit. Só o ramo novo no `.js` não acusaria nada em produção. Por isso a tarefa 4 também leva `covers` ao emit enxuto (R1).

## Tarefas

### Tarefa 1: Religar a autorização de tarefa commitada

Cobre AC1 e os casos C1, C2 e C3.

1. Em `plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs`, escrever os testes por `loadPure()`:
   - o item `<E>:T<n>@<fp A>` de tarefa commitada, depois de `rebindCommitted`, passa a casar no `externalHold` com o fingerprint B;
   - o item de tarefa não commitada continua sem casar e sai no `dropStaleBound`;
   - o item de outro entregável (`E88:T2@<fp>`) não muda, e o mesmo item do E87 nos fingerprints antigo e novo aparece uma vez só;
   - o item de critério `<E>:AC<k>@<fp antigo>` não muda;
   - teste de fonte: a chamada vem depois de `BOUND[E] = fp` e está sob `hasPlanFile`.
2. Ver falhar.
3. Em `plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js`, criar a função pura `rebindCommitted(items, E, fp, committed) -> items` na região `// <pure>`, ao lado de `dropStaleBound` (`:908-914`), fora do bloco embutido (`:800-823`). Ela troca `<E>:T<n>@<outro fp>` por `<E>:T<n>@<fp>` quando `n` está em `committed`, mantém os outros itens e tira repetições.
4. Chamar logo depois de `BOUND[E] = fp` (`:2904`), só quando `hasPlanFile`, atribuindo o resultado a `AUTH.items` com `committedTasks` (`:2750-2751`).
5. Ver passar e medir o tamanho em LF. Função, comentário e chamada somam no máximo 320 caracteres; se passar, enxugar só o código novo.

Commit: `E87 T1: autorização de tarefa commitada sobrevive à troca do fingerprint`.

### Tarefa 2: Pré-checagem de test-first no plan-tool

Cobre AC4 e o caso C4. Não toca o `roadmap-release.js`: a recusa por regra já chega ao workflow como `conteudo` (`roadmap-release.js:543-547`, `:2754`).

1. Em `plugins/productivity-tools/scripts/plan-tool.test.mjs`, ao lado de `:467-487`, escrever com `mutate` sobre o fixture:
   - tarefa com `testFirst: true` e `files.test: []` acusa `test-first-no-test` com a `ref` da tarefa;
   - a mesma tarefa com teste listado não acusa;
   - a mesma tarefa com `testFirst: { exempt }` não acusa;
   - tarefa com `testFirst: true`, `noCommit: true` e nenhum arquivo acusa.
2. Ver falhar.
3. Em `plugins/productivity-tools/scripts/plan-tool.mjs`, na fase de regras, junto de `external-test-first` (`:438-440`), emitir o erro `test-first-no-test` quando `testFirst === true` e `files.test` está vazio (só quando `files` passou no esquema, `:84-101`). Texto da mensagem: `tarefa com "testFirst": true sem teste em "files.test": liste o teste que falha antes do código ou declare "testFirst": { "exempt": "<verificação|medição|conformidade>: <motivo>" }`.
4. Em `plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs:555`, a substituição do fixture deixa a T3 `testFirst: true` com `"test": []`, que a regra nova recusa. Manter `"test": ["tests/c.test.mjs"]` no texto substituto, sem mudar o resto do teste.
5. Ver passar nos dois arquivos.

Commit: `E87 T2: plan-tool recusa testFirst sem teste próprio`.

### Tarefa 3: Marca de isenção para verificação, medição e conformidade

Cobre AC2 e AC3. O `testFirstGap` (`roadmap-release.js:870-882`) não muda.

1. Em `plugins/productivity-tools/scripts/agent-contracts.test.mjs`, ao lado de `:135-145`, escrever o teste de texto que exige em `## Fixed rules` do `plan-author.md` a frase do passo 3.
2. Ver falhar.
3. Em `plugins/productivity-tools/agents/plan-author.md`, acrescentar em `## Fixed rules`, depois da regra de efeito externo (`:48`), a regra: ``An internal task that only verifies (runs gates or suites without changing code), only measures (size, count, time) or only adds a conformance test for behaviour that already exists, and so passes on its first run, declares `testFirst: { exempt: "<verificação|medição|conformidade>: <motivo>" }`; a task that changes code stays `testFirst: true`.``
4. Em `plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs`, acrescentar os testes de conformidade do `testFirstGap`, que passam já na primeira execução (o vermelho e verde desta tarefa é o do teste de texto):
   - tarefa interna com arquivos, `status: 'DONE'`, sem checks e com `noncePrefix`, marcada `{ exempt: 'verificação: ...' }`, devolve `''`; o mesmo para `medição` e `conformidade`;
   - tarefa interna `testFirst: true`, com arquivos, `DONE` e só um check verde devolve a mensagem de falta do par, com e sem `noncePrefix`.
5. Ver passar nos dois arquivos e rodar o G2.

Commit: `E87 T3: plan-author isenta verificação, medição e conformidade do test-first`.

### Tarefa 4: covers de tarefa commitada só perde id

Cobre o caso C5 e a peça 3 da spec. É a primeira peça a cortar (DEC-041).

1. Em `plugins/productivity-tools/scripts/plan-tool.test.mjs`, incluir `covers` em `LEAN_TASK_KEYS` (`:642`) e conferir que o emit enxuto leva a lista de cada tarefa e que `authored` continua igual quando só `covers` muda (`:686-691`).
2. Em `plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs`, ao lado de `:4269-4289`, partindo do plano enxuto de `fixtureEmit()`: conferir que `covers` chega como lista; ganhar id em tarefa commitada acusa `task <n> is committed but gained a covers id`; perder id não acusa; perder um id e trocar a ordem dos restantes não acusa; ganho em tarefa não commitada não acusa.
3. Ver falhar.
4. Em `plugins/productivity-tools/scripts/plan-tool.mjs`, `leanEmit` (`:655-675`) passa a levar `covers` em cada tarefa; ajustar o comentário `:655-658`. `covers` continua fora do `authored`.
5. Em `plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js`, `frozenTaskDiffs` (`:528-539`) ganha um ramo: tarefa commitada presente nos dois planos cujo `b.covers` tem um id que `a.covers` não tem produz `task <n> is committed but gained a covers id`. `authoredTask` (`:527`) não muda.
6. Ver passar, medir o tamanho em LF e rodar o G5.

Corte: o ramo no `.js` soma no máximo 130 caracteres e o total do arquivo fica em até 281.299. Se não couber depois de enxugar só a linha nova, a peça sai inteira (`.js`, `leanEmit` e os testes desta tarefa voltam ao estado anterior), sem mexer nas outras peças, e o relatório da tarefa diz que foi cortada. Total acima de 281.389 (teto mais 20%) volta ao delegado.

Commit: `E87 T4: covers de tarefa commitada só pode perder id`.

### Tarefa 5: Lacuna agy no README e gate do card

REQ-101 e os gates do card.

1. Em `plugins/productivity-tools/README.md`, na lista `Open gaps` de `## Antigravity (agy)` (`:85-100`), acrescentar um item no formato da linha do E86 (`:100`): no agy, a autorização de tarefa commitada que não mudou ainda cai quando o fingerprint muda (E87), porque o `roadmap-release-agy.py` não chama `rebindCommitted` e essa metade do par não foi portada (DEC-004); a pré-checagem `test-first-no-test` do `plan-tool.mjs` já vale no agy.
2. Se a tarefa 4 entrou, o item diz também que o ramo de covers do `frozenTaskDiffs` já vale no agy. Se foi cortada, não cita o ramo como existente.
3. Rodar G10, G2 e G5.

Commit: `E87 T5: lacuna agy do E87 no README`.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E87",
  "title": "Autorização externa e test-first sem BLQ falso",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-8-0/",
  "constraints": [
    "Trabalhar somente no worktree da branch e87-autorizacao.",
    "Testes das tarefas pelo container Linux: node tools/gate/linux-run.mjs seguido do arquivo ou glob entre aspas (DEC-037, DEC-038). Gate do card: G10, G2 e G5.",
    "roadmap-release.js: no máximo 450 caracteres LF de crescimento sobre 280.849 (DEC-041); a peça de covers é a primeira a cortar. Não tirar nada existente nem encurtar comentários (DEC-023).",
    "Não mudar lib embutida no coordinator.js, incluindo lib/external-auth.mjs (DEC-042, DEC-016); não portar ao roadmap-release-agy.py (DEC-004).",
    "Não restringir o texto do motivo de exempt; não subir a trava de 284.500 nem mudar os testes de tamanho.",
    "Sem bump de versão nesta branch (DEC-042 das regras do roadmap-checker).",
    "Commits das tarefas começam com \"E87 T<n>:\" e não levam a linha Claude-Session.",
    "Repositório público: nenhum caminho de perfil de usuário nem nome de outro projeto; não rodar o CLI agy; nada pago.",
    "Não editar a pasta do roadmap."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "Religar a autorização de tarefa commitada",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs"
        ]
      },
      "writes": [],
      "score": {
        "ambiguity": 0,
        "reasoning": 1,
        "blast": 2,
        "verifiability": 0
      },
      "produces": [
        "rebindCommitted(items, E, fp, committed) -> items"
      ],
      "consumes": [],
      "covers": [
        "AC1",
        "C1",
        "C2",
        "C3"
      ],
      "testFirst": true,
      "checks": [
        {
          "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node -e \"const n=require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js','utf8').split(String.fromCharCode(13)).join('').length;console.log(n);process.exit(n<=281169?0:1)\"",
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
      "title": "Pré-checagem de test-first no plan-tool",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/scripts/plan-tool.mjs"
        ],
        "test": [
          "plugins/productivity-tools/scripts/plan-tool.test.mjs",
          "plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs"
        ]
      },
      "writes": [],
      "score": {
        "ambiguity": 0,
        "reasoning": 1,
        "blast": 1,
        "verifiability": 0
      },
      "produces": [
        "test-first-no-test (erro de regra do plan-tool check)"
      ],
      "consumes": [],
      "covers": [
        "AC4",
        "C4"
      ],
      "testFirst": true,
      "checks": [
        {
          "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/scripts/plan-tool.test.mjs\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs\"",
          "expect": "exit 0"
        }
      ],
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false
    },
    {
      "n": 3,
      "title": "Marca de isenção para verificação, medição e conformidade",
      "deps": [
        1
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/agents/plan-author.md"
        ],
        "test": [
          "plugins/productivity-tools/scripts/agent-contracts.test.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs"
        ]
      },
      "writes": [],
      "score": {
        "ambiguity": 0,
        "reasoning": 0,
        "blast": 1,
        "verifiability": 0
      },
      "produces": [],
      "consumes": [],
      "covers": [
        "AC2",
        "AC3"
      ],
      "testFirst": true,
      "checks": [
        {
          "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/scripts/agent-contracts.test.mjs\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs\"",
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
      "n": 4,
      "title": "covers de tarefa commitada só perde id",
      "deps": [
        2,
        3
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js",
          "plugins/productivity-tools/scripts/plan-tool.mjs"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
          "plugins/productivity-tools/scripts/plan-tool.test.mjs"
        ]
      },
      "writes": [],
      "score": {
        "ambiguity": 1,
        "reasoning": 1,
        "blast": 1,
        "verifiability": 0
      },
      "produces": [
        "leanEmit(full) -> emit com covers por tarefa"
      ],
      "consumes": [],
      "covers": [
        "C5"
      ],
      "testFirst": true,
      "checks": [
        {
          "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/scripts/plan-tool.test.mjs\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node -e \"const n=require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js','utf8').split(String.fromCharCode(13)).join('').length;console.log(n);process.exit(n<=281299?0:1)\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js",
          "expect": "exit 0"
        }
      ],
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false
    },
    {
      "n": 5,
      "title": "Lacuna agy no README e gate do card",
      "deps": [
        4
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/README.md"
        ],
        "test": []
      },
      "writes": [],
      "score": {
        "ambiguity": 0,
        "reasoning": 0,
        "blast": 0,
        "verifiability": 1
      },
      "produces": [],
      "consumes": [],
      "covers": [],
      "testFirst": {
        "exempt": "verificação: só documentação e o gate do card, sem código nem teste próprio"
      },
      "checks": [
        {
          "cmd": "node tools/gate/linux-run.mjs",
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
      "command": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC3",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC4",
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
      "question": "Como o ramo de covers do frozenTaskDiffs enxerga covers, se o emit enxuto não o leva?",
      "decision": "leanEmit passa a levar covers em cada tarefa, fora do authored, na mesma tarefa que cria o ramo; se a peça de covers for cortada, o emit também não muda.",
      "basis": "plan-tool.mjs:655-669 deixa covers de fora do emit enxuto, e os planos comparados no workflow vêm dele; sem a mudança o ramo da spec nunca acusaria. A lógica fica num script e não gasta o teto do .js.",
      "alternative": "Pôr só o ramo no .js, como a spec descreve, com um teste sobre objetos montados à mão: passaria no teste e não teria efeito na execução.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Como dividir e ordenar as tarefas?",
      "decision": "Autorização, pré-checagem, marca de isenção, covers e por último o README com o gate do card; a peça de covers é uma tarefa própria, e o README, que depende do destino dela, vem depois.",
      "basis": "A spec pede covers separada e cortável; as dependências evitam duas tarefas escrevendo no mesmo arquivo ao mesmo tempo e mantêm cada tarefa com até quatro arquivos.",
      "alternative": "Juntar pré-checagem e marca de isenção numa tarefa de seis arquivos.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "A regra nova entra na lista NEW_RULES do progress.mjs do plan-coordinator?",
      "decision": "Não: progress.mjs fica como está.",
      "basis": "O escopo da spec é fechado e não cita o plan-coordinator; um plano antigo recusado pela regra nova continua parando, com a mensagem genérica de plano mudado.",
      "alternative": "Acrescentar test-first-no-test a NEW_RULES (progress.mjs:137) com um teste em progress.test.mjs, para a pergunta nomear a regra.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
