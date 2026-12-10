# Plano E165 -- Revisão prévia de todos os passos externos na primeira execução

Duas tarefas em sequência: a primeira muda `nextAction` (com a cópia embutida no `coordinator.js` e os testes), a segunda acrescenta a frase ao `preLaunchPrompt`. Cada teste novo falha antes da mudança da própria tarefa.

Spec: `spec.md` (AC1, AC2, R1 a R9, C1 a C6). Todos os caminhos são relativos a `/home/odecio/projects/claude-play-wt/E165`. Abaixo, PS é `plugins/productivity-tools/lib/progress-state.mjs`, CO é `plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js`, PGT é `plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs` e FT é `plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs`.

## Tarefas

### Tarefa 1: Revisar todos os passos externos antes do primeiro lançamento

Antes de editar, ler `.claude/rules/productivity-tools.md` e `.claude/rules/workflows-and-lib.md`, e medir o CO em caracteres LF (esperado: 87.401).

**1. Testes primeiro, em PGT.** Usar `stateFor`, `approved`, `withSteps` (PGT:26-42) e `ok` (PGT:210-217). No plano de fixture, T5 é externo da onda 2.

- `E165: external steps of later waves are pre-reviewed before the first launch`: com `run.wave` 1 e T1 não lançado, `nextAction` devolve `{ action: 'prelaunch-review', steps: [5] }`; depois do evento `prelaunch-review` `pass` em T5, devolve `launch` da onda 1 só com T1, e não `authorize`. Repetir num estado literal só com os campos que a 2.15.2 grava, no estilo de PGT:462-487 e PGT:650-682, com o passo externo da onda 2 `pending` e `preLaunchReview: null` enquanto a execução está na onda 1 (C1, REQ-013). No mesmo teste: com a execução na onda 1 e T5 já com `preLaunchReview` `pass`, aplicar o evento `card-changed` em T5 e conferir que `nextAction` volta a devolver `prelaunch-review` `[5]` antes de qualquer `launch` (C4). E: com uma dependência de T5 em `skip` com `outputs: false` e T5 sem revisão, `nextAction` não devolve `prelaunch-review` (R9 da spec).
- `E165: a later-wave step held by the early review does not stop the earlier waves`: afirmar primeiro que `nextAction` na onda 1 devolve `prelaunch-review` `[5]` (é isto que falha antes da mudança); aplicar `prelaunch-review` `defects` em T5; conferir T5 `skip-manual`, T6 `waiting-manual` e `launch` de T1; seguir os eventos até o fim das ondas: T2, T3 e T4 lançam, nenhuma ação é `authorize` e a última é `ask` com a entrada `prelaunch-failed` de T5 (C3).
- `E165: an early-reviewed step moved to waiting-manual does not deadlock the run`: afirmar `prelaunch-review` `[5]` na onda 1 e aplicar `pass`; reter uma dependência de T5 (pelos eventos, até T5 ficar `waiting-manual`); `card-changed` em T5 é recusado com `wrong-status` (é o status que o `brief --accept` não anula, `scripts/progress.mjs` perto da linha 706); seguindo os eventos, a execução chega à parada `ask` sem pedir `authorize` de T5 (C6).

**2. Reescrever no lugar três testes antigos de PGT** (R5 da spec), com o mesmo nome e sem perder nenhum assert:

- `nextAction order` (PGT:168 em diante): a onda 1 sem revisão passa a esperar `prelaunch-review` `[5]`; o `launch` de T1 é conferido com T5 com `preLaunchReview: 'pass'`.
- `nextAction advances to the next wave and never mutates` (PGT:197): o estado de partida ganha T5 com `preLaunchReview: 'pass'`.
- `skip with outputs lets dependents proceed` (PGT:374-381): idem.

**3. Teste primeiro, em FT.** Usar `withExternal` e `preLaunch` (FT:437-438), `implOf` (FT:228) e o campo `seq` das chamadas (FT:183). No fixture `workflow/fixtures/external-step/plan.md`, T3 é externo da onda 2 e depende de T1.

- `E165: an early pre-launch hold lets the earlier waves run`: revisor que reprova só o rótulo `T3:prelaunch` com `DEFECT` (FT:1246, como em FT:2023); a revisão de T3 tem `seq` menor que a do implementador de T1 (é isto que falha antes da mudança); os implementadores de T1, T2 e T4 rodam, o de T3 nunca; há uma só chamada de `preLaunch`; a parada é `ask` com a entrada de T3.

O teste `AC2: an external step stops before its implementer and returns the item to authorize` (FT:449-480) fica sem mudança.

**4. Ver falhar.** Rodar PGT e FT com `--test-name-pattern 'E165'`: os quatro testes novos falham.

**5. Implementar em PS** (PS:170-175, R1 da spec). Antes de calcular `ready`: `const unreviewed = pendingAll.filter((s) => s.external && s.preLaunchReview !== 'pass' && !psDepHeld(state, s)).sort(psByN);` (o último termo é a R9 da spec) e, se houver algum, `return { action: 'prelaunch-review', steps: unreviewed.map((s) => s.n) };`. Depois `ready` como hoje e `const unauthorized = ready.filter((s) => s.external && !s.authorized);`, sem a variável `externals`.

**6. Regenerar a cópia embutida:** `node plugins/productivity-tools/scripts/embed.mjs plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js`. Não editar a cópia à mão.

**7. Ver passar:** rodar todas as verificações da tarefa.

**8. Commit:** `feat(plan-coordinator): revisão prévia de todos os passos externos na primeira execução (E165)`, com o tamanho do CO antes e depois no corpo da mensagem.

### Tarefa 2: Avisar o revisor prévio sobre arquivos ainda não criados

**1. Testes primeiro, em FT.** Com os mesmos apoios da tarefa 1:

- `E165: authorization is still asked only when the step is ready`: sem `authorizeExternal`, a revisão prévia de T3 tem `seq` menor que a do implementador de T1; a parada é `authorize` com o item de T3, só depois de T1 e T2 passarem (C2); o `progress.json` lido nela tem T3 com `preLaunchReview` `pass` e `authorized` `null`; o prompt da revisão prévia contém `Files that earlier steps create may not exist yet.`.
- `E165: a lost early reviewer blocks before wave 1 and unblock retries it`: o revisor de `T3:prelaunch` devolve `'nothing'` (como em FT:1283-1293); a parada é `ask` com `the pre-launch reviewer of external step T3 returned nothing 3 times`; nenhum implementador foi chamado; no `progress.json`, `run.status` é `blocked`, T3 segue `pending` com `preLaunchReview` e `authorized` `null` e não há entrada `prelaunch-failed`; relançar com `answers: [{ event: 'unblock' }]` (como em FT:701) e revisor normal chama a revisão de T3 de novo. O prompt da revisão contém a frase nova (C5, R8 da spec).

**2. Ver falhar** com `--test-name-pattern 'E165'` em FT: os dois testes novos falham na frase do prompt.

**3. Frase no prompt** (CO, `preLaunchPrompt`, em torno da linha 1488; R3 da spec): depois de `needs nothing that is not written there.`, inserir ` Files that earlier steps create may not exist yet.`. O tratamento de revisor sem resposta (CO:1798-1806, C5) não muda.

**4. Ver passar:** rodar todas as verificações da tarefa. O CO deve ficar em até 87.600 caracteres LF (R4 da spec; o protótipo mediu 87.436).

**5. Commit:** `feat(plan-coordinator): revisor prévio sabe que arquivos de passos anteriores podem não existir (E165)`, com o tamanho do CO antes e depois no corpo da mensagem.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E165",
  "title": "Revisão prévia de todos os passos externos na primeira execução",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-16-0/",
  "constraints": [
    "Trabalhar só em /home/odecio/projects/claude-play-wt/E165.",
    "A branch de entrega não edita a pasta do roadmap nem o arquivo de estratégia.",
    "Test-first: todo teste novo falha antes da mudança e passa depois.",
    "coordinator.js em até 87.600 caracteres LF; o orçamento de 95.000 e o teto de 120.000 não sobem.",
    "Testes antigos reescritos no lugar mantêm o nome e não perdem asserts; nenhuma linha adicionada usa .skip, .only ou .todo.",
    "Nenhuma expressão regular com aspas, crase, chave ou // em arquivos de lib/.",
    "A cópia de progress-state.mjs dentro do coordinator.js só é regenerada por embed.mjs, nunca editada à mão.",
    "STATE_SCHEMA, os campos do passo e as transições de applyEvent não mudam; um progress.json da 2.15.2 continua retomável sem migração.",
    "unauthorized continua calculado só sobre os passos prontos (DEC-003).",
    "Não mudar a versão do plugin.",
    "O repositório é público; mensagens de commit seguem type(scope): description."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "Revisar todos os passos externos antes do primeiro lançamento",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/lib/progress-state.mjs",
          "plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js"
        ],
        "test": [
          "plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs",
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
        "nextAction(state) -> prelaunch-review de todo passo externo pending não revisado, de qualquer onda"
      ],
      "consumes": [],
      "covers": [
        "AC1",
        "C1",
        "C3",
        "C4",
        "C6"
      ],
      "testFirst": true,
      "checks": [
        {
          "cmd": "node --test plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/plan-coordinator/workflow/size.test.mjs plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs plugins/productivity-tools/scripts/independence.test.mjs plugins/productivity-tools/skills/plan-coordinator/scripts/prose-budget.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js",
          "expect": "exit 0"
        },
        {
          "cmd": "node -e \"const n=require('fs').readFileSync('plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js','utf8').split(String.fromCharCode(13,10)).join(String.fromCharCode(10)).length;console.log(n);process.exit(n<=87600?0:1)\"",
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
      "title": "Avisar o revisor prévio sobre arquivos ainda não criados",
      "deps": [
        1
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js"
        ],
        "test": [
          "plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs"
        ]
      },
      "writes": [],
      "score": {
        "ambiguity": 0,
        "reasoning": 1,
        "blast": 0,
        "verifiability": 0
      },
      "produces": [],
      "consumes": [
        {
          "task": 1,
          "sig": "nextAction(state) -> prelaunch-review de todo passo externo pending não revisado, de qualquer onda"
        }
      ],
      "covers": [
        "AC2",
        "C2",
        "C5"
      ],
      "testFirst": true,
      "checks": [
        {
          "cmd": "node --test plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/plan-coordinator/workflow/size.test.mjs plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs plugins/productivity-tools/scripts/independence.test.mjs plugins/productivity-tools/skills/plan-coordinator/scripts/prose-budget.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js",
          "expect": "exit 0"
        },
        {
          "cmd": "node -e \"const n=require('fs').readFileSync('plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js','utf8').split(String.fromCharCode(13,10)).join(String.fromCharCode(10)).length;console.log(n);process.exit(n<=87600?0:1)\"",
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
      "command": "grep -c 'E165' plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs && node --test --test-name-pattern 'E165' plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "test",
      "command": "grep -c 'E165' plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs && node --test --test-name-pattern 'E165' plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    }
  ],
  "removedTests": [],
  "rulings": [
    {
      "id": "R1",
      "question": "Em quantas tarefas o trabalho se divide?",
      "decision": "Duas tarefas: a primeira muda nextAction (PS, cópia no CO, PGT e o teste de fluxo do passo retido); a segunda põe a frase no preLaunchPrompt com o teste de fluxo da autorização.",
      "basis": "Cada teste novo falha antes da mudança da própria tarefa; a cópia embutida muda junto com a PS; uma tarefa só passaria de 5 itens em covers.",
      "alternative": "Uma tarefa única com PS, CO, PGT e FT, num commit só.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Como os dois testes do passo retido falham antes da mudança, se o comportamento de retenção já existe desde o E164?",
      "decision": "Cada um afirma também a ordem nova: em PGT, prelaunch-review [5] já na onda 1; em FT, a revisão de T3 com seq menor que a do implementador de T1.",
      "basis": "A instrução do dono exige que todo teste novo falhe antes da mudança; sem essa afirmação o cenário passaria com o código atual.",
      "alternative": "Deixar os testes do retido só como conformidade, verdes desde o início.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
