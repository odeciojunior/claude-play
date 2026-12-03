# Plano E79 -- Revisão final e lista de commits pelo pacote de revisão

Duas tarefas, em série, no worktree do card. O `.js` é `plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js`, com teto de 279.550 caracteres LF (R5 da spec; 279.407 antes do card). Nenhum teste é removido: os de texto antigo são reescritos com o mesmo título.

## Tarefas

### Tarefa 1: Os três textos do workflow e os testes dele

Testes primeiro, ver falhar, depois o código.

1. AC2: em `flow.test.mjs` (teste "ledger: a local task with no files that ran leaves no commit to name") acrescentar `assert.doesNotMatch(a.doNow, /before it on resume/)`. No `.js`, `opTasks(held, committed, alsoHeld, from = 0)` filtra "to run before it on resume" também por `x.n >= from`; a chamada no laço passa `t.n`; a chamada tardia fica com 0. O caso `heldT1T3` e o caso C3 da spec (tarefa pendente antes da retida no caminho tardio) continuam listados.
2. AC3: `buildTaskReviewPrompt` usa, quando há `ctx.diffPath`, o comando `node "<pluginRoot>/scripts/review-package.mjs" "<wt>" <base> HEAD "<diffPath>"`, com base `ctx.was.head` na rodada restrita e `ctx.start` fora dela; sem `diffPath` mantém `git -C "<wt>" log -p <start>..HEAD`. Reescrever as asserções antigas em `prompts.test.mjs` (contexto com `diffPath` e `pluginRoot`), `review.test.mjs` (testes AC2 de re-revisão) e `flow.test.mjs` (`rerunRange` passa a reconhecer ` p HEAD "`; o teste AC2 de `taskReview.restricted`). Em `agents/task-reviewer.md`, a linha do `Range:` passa a dizer que é o comando do pacote (base = início da tarefa; em `restricted`, a cabeça da rodada anterior).
3. AC1: teste novo em `prompts.test.mjs`: o prompt `E1:final-1-r1` de uma execução simulada contém `review-package.mjs` com a base do sync e não contém `diff ...HEAD`. Para isso, mover o executor simulado de `flow.test.mjs` (`exec` e o que ele usa) para `workflow/fixtures/flow-exec.mjs`, importado pelos dois arquivos, sem tirar nem renomear teste. No `.js`, a linha `Diff:` da revisão final passa a `Diff: node "${pluginRoot}/scripts/review-package.mjs" "${wt}" ${sync.targetTip} HEAD "${WT}/_tmp/${E}-final-${lens}.diff"`.

Medir o `.js` e commitar. Os testes do braço congelado em `tools/measure` ficam vermelhos até a Tarefa 2.

### Tarefa 2: Braço congelado da revisão final, harness e lacuna agy

1. Ajustar primeiro os testes: a lista de placeholders do teste B3 em `run-batch.test.mjs` ganha `diffPath` e `pluginRoot`; a asserção da linha `Diff:` em `review-loop.test.mjs` passa a esperar o comando do pacote. Ver falhar.
2. Recopiar `tools/measure/arms/final-review-atual.md` do workflow, com `{{pluginRoot}}` e `{{diffPath}}` a mais (a base continua `{{TARGET}}`) e a linha `Copied from` com o commit da Tarefa 1.
3. Em `tools/measure/run-batch.mjs`, `buildFinalLoopScript` preenche `pluginRoot` (`opts.pluginRoot`, ou `<plugin>` quando ausente) e `diffPath` (`<pasta-pai do sandbox>/_tmp/E5-final.diff`, fora do worktree); a chamada do estágio `final-review` passa `pluginRoot: plugin.installPath`. Se `review-package.mjs` não criar a pasta do arquivo, criar `_tmp` no mesmo ponto que o estágio `task-review` já cria.
4. AC4: novo item em Open gaps de `plugins/productivity-tools/README.md`: "in agy, the final review still reads the raw diff, the task review outside the restricted round still uses `git log -p`, and `committed_before` still lists a closed local task with no files as to run before (C3b); this half of the pair was not ported (DEC-004)."
5. Commitar e rodar o gate do card.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E79",
  "title": "Revisão final e lista de commits pelo pacote de revisão",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-8-0/",
  "constraints": [
    "Trabalhar só no worktree do card.",
    "roadmap-release.js com no máximo 279.550 caracteres LF.",
    "Não acrescentar, remover nem reordenar chamada de agente.",
    "Não tocar roadmap-release-agy.py, agents/final-reviewer.md, coordinator.js nem os goldens de tarefa do harness.",
    "Nenhum teste é removido.",
    "Repositório público: nenhum caminho de perfil de usuário em arquivo commitado.",
    "A suíte inteira não roda no Windows; o gate do card é node tools/gate/linux-run.mjs."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "Os três textos do workflow e os testes dele",
      "deps": [],
      "files": {
        "create": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/fixtures/flow-exec.mjs"
        ],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js",
          "plugins/productivity-tools/agents/task-reviewer.md"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/review.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "opTasks(held, committed, alsoHeld, from = 0)",
        "linha Diff: da revisão final com review-package.mjs"
      ],
      "consumes": [],
      "covers": [
        "AC1",
        "AC2",
        "AC3",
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
          "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/**/*.test.mjs\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node -e \"const n=require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js','utf8').replace(/\\r\\n/g,'\\n').length;console.log(n);process.exit(n<=279550?0:1)\"",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 2,
      "title": "Braço congelado da revisão final, harness e lacuna agy",
      "deps": [
        1
      ],
      "files": {
        "create": [],
        "modify": [
          "tools/measure/arms/final-review-atual.md",
          "tools/measure/run-batch.mjs",
          "plugins/productivity-tools/README.md"
        ],
        "test": [
          "tools/measure/run-batch.test.mjs",
          "tools/measure/review-loop.test.mjs"
        ]
      },
      "writes": [],
      "produces": [],
      "consumes": [
        {
          "task": 1,
          "sig": "linha Diff: da revisão final com review-package.mjs"
        }
      ],
      "covers": [
        "AC4"
      ],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": {
        "ambiguity": 0,
        "reasoning": 1,
        "blast": 0,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node tools/gate/linux-run.mjs",
          "expect": "exit 0"
        }
      ]
    }
  ],
  "evidence": [
    {
      "ac": "AC1",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs",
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
      "command": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC4",
      "kind": "human",
      "command": null,
      "external": false,
      "externalDedupe": null,
      "blq": null
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Como dividir o card em no máximo duas tarefas?",
      "decision": "Tarefa 1 faz as três mudanças do .js com os testes do workflow; Tarefa 2 recopia o braço, ajusta o harness e o README.",
      "basis": "O pedido do dono limita a duas tarefas, e a linha Copied from do braço precisa do commit que já tem a linha Diff nova.",
      "alternative": "Uma tarefa por critério de aceite, na ordem AC2, AC3, AC1, AC4.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Pode haver teste vermelho entre as duas tarefas?",
      "decision": "Sim, só os de tools/measure ligados ao braço da revisão final; a Tarefa 1 roda o gate nos testes do productivity-tools e a Tarefa 2 roda o gate inteiro.",
      "basis": "O braço é comparado com o workflow e só pode ser recopiado depois do commit da linha Diff.",
      "alternative": "Dois commits dentro de uma única tarefa.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Como o teste de AC1 em prompts.test.mjs obtém o prompt da revisão final?",
      "decision": "Extrair o executor simulado de flow.test.mjs para workflow/fixtures/flow-exec.mjs e importá-lo nos dois arquivos.",
      "basis": "A spec manda reusar o executor e manter a evidência em prompts.test.mjs; importar flow.test.mjs rodaria os testes dele de novo.",
      "alternative": "Um executor mínimo duplicado em prompts.test.mjs.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
