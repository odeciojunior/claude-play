# Plano E137 -- roadmap-release avisa a omissão de reviewLogs e grava uma pendência por ato

**Roadmap:** docs/plans/roadmap-pos-2-15-0/

Spec: `spec.md` (mesma pasta). Branch `feat/E137`, worktree `/home/odecio/projects/claude-play-wt/E137`; toda tarefa roda ali, antes do merge, e nenhuma precisa do worktree de integração nem do alvo. Faixa de portas 5250-5259 (nenhuma tarefa sobe servidor). Nenhuma tarefa precisa de navegador; nenhuma tem efeito externo; nenhuma trava (nenhuma configurada). Ordem fixada pela spec: T3.3 (Tarefa 1) antes de T3.1 (Tarefa 2), as duas em série porque editam os mesmos dois arquivos.

Medição LF (REQ-068), antes e depois de cada edição de `roadmap-release.js`, com o resultado nas duas linhas da mensagem de commit ("tamanho LF antes: N; depois: M"):

`node -e "console.log(require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js','utf8').replace(/\r\n/g,'\n').length)"`

Ponto de partida medido pela spec: 235.940 caracteres LF, teto 255.000 em `size.test.mjs` (REQ-033). Nenhum teto e nenhum `CMD_CAP` mudam.

Testes globais que varrem `roadmap-release.js` e se aplicam: `size.test.mjs` (tetos), `docs.test.mjs` (opções lidas por `A.x`; as mudanças não leem opção nova), `integrity.test.mjs` e `split.test.mjs` (embed de `lib/release-shared.mjs`, que não muda). Estão nos checks da Tarefa 3.

## Tarefas

### Tarefa 1: Aviso review logs not checked no estouro do CMD_CAP

Peça T3.3, cobre AC1.

Teste primeiro: em `plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs`, logo depois de `PT-027` (`flow.test.mjs:9359-9390`, que não muda), criar o teste `pos-2.15.0 T3.3` que reaproveita o cenário de 24 entregáveis com slug longo (`flow.test.mjs:9376-9386`): confere que `reviewLogs` saiu do payload de `check` e exige em `operatorActions` uma ação `divergence` cujo `what` casa `/review logs not checked/`; no mesmo teste, o cenário de um entregável (`flow.test.mjs:9360`) não tem essa ação. Rodar e ver falhar (nenhuma ação com esse texto).

Código: em `roadmap-release.js`, no ramo `else if (MODE !== 'plan-only')` (`roadmap-release.js:2960-2964`), depois de `divergences` ser preenchido, acrescentar a divergência quando `checkFull !== checkWithLogs` (`roadmap-release.js:2916-2917`): texto começando por `review logs not checked:` com o número de logs de fora (`reviewLogs.length`), o tamanho de `checkWithLogs` e `CMD_CAP` (`roadmap-release.js:984`), pedindo a conferência à mão de cada `reviews.md` na sua ref. O laço `roadmap-release.js:2965` a converte em ação `divergence` (spec R1). O ramo `checkTooBig` (`roadmap-release.js:2959`, C1) e o modo `plan-only` (C2) não ganham aviso. Rodar e ver passar; medir o tamanho LF antes e depois.

Commit: `E137 T1: avisa review logs not checked no estouro do CMD_CAP`, com as linhas de tamanho LF.

### Tarefa 2: Uma pendência por ato no registro de docs

Peça T3.1, cobre AC2.

Teste primeiro: em `flow.test.mjs`, criar `pos-2.15.0 T3.1` no molde de `AC2 documentação pela CLI` (`flow.test.mjs:3893-3902`, que continua exigindo as duas linhas, C4): spec com `needsPerson` cujo `what` nomeia AC4 e linha de plano `{ ac: 'AC4', kind: 'human' }`; no prompt de `E1:docs1`, entre os comandos `add-pending`, exatamente um cita AC4. No mesmo teste, o caso C3 (entrada humana que cita AC10 e AC1 humano em aberto) mantém as duas linhas. Rodar e ver falhar (dois `add-pending` citam AC4).

Código: em `roadmap-release.js:2143`, filtrar de `out.acOpen` os itens cujo `ac` aparece como palavra inteira (limite de palavra antes e depois, na regra de `matchesCriterion`, `roadmap-release.js:65-78`) no `what` de alguma entrada humana não executada (`human.filter(h => !ranHuman(h))`, a mesma de `roadmap-release.js:2146`; spec R2 e R3). `ownerReview.criteriaOpen` (`roadmap-release.js:2905`) e a ação `human-act` (`roadmap-release.js:2907-2910`) não mudam. Rodar e ver passar; medir o tamanho LF antes e depois.

Commit: `E137 T2: grava uma só pendência por ato humano`, com as linhas de tamanho LF.

### Tarefa 3: Conferência final dos tetos e das suítes

Cobre AC3. Referências de teste das evidências: AC1 em `flow.test.mjs` teste `pos-2.15.0 T3.3`; AC2 em `flow.test.mjs` teste `pos-2.15.0 T3.1`; AC3 em `size.test.mjs` e no `flow.test.mjs` do plan-coordinator.

Só verifica, sem mudar código e sem commit: `size.test.mjs` e o `flow.test.mjs` do plan-coordinator (G10), o `flow.test.mjs` do roadmap-release inteiro e os testes que varrem `roadmap-release.js` (`docs.test.mjs`, `integrity.test.mjs`, `split.test.mjs`). G1 fica para antes do merge, no estágio do workflow, nunca junto com G7 ou G8 (porta 48731). Evidência aceitável: saída `node --test` com `fail 0`.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E137",
  "title": "roadmap-release avisa a omissão de reviewLogs e grava uma pendência por ato",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-15-0/",
  "constraints": [
    "Não editar a pasta docs/plans/roadmap-pos-2-15-0/ nesta branch.",
    "Não editar coordinator.js nem lib/ (DEC-007).",
    "CMD_CAP e os tetos de size.test.mjs não mudam (REQ-022, REQ-033).",
    "O teste PT-027 de flow.test.mjs:9359 não muda de sentido.",
    "Não rodar run-batch.mjs, run-baseline.mjs, run-trigger.mjs, sonda-*.mjs nem claude -p (BLQ-1).",
    "Cada commit que edita roadmap-release.js informa o tamanho LF antes e depois (REQ-068).",
    "Commits começam com 'E137 T<n>:'; um comando simples por chamada."
  ],
  "tasks": [
    {
      "writes": [],
      "produces": [
        "operatorActions: ação divergence com what 'review logs not checked: ...' quando checkFull !== checkWithLogs"
      ],
      "consumes": [],
      "covers": [
        "AC1",
        "C1",
        "C2"
      ],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "n": 1,
      "title": "Aviso review logs not checked no estouro do CMD_CAP",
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
      "score": {
        "ambiguity": 0,
        "reasoning": 1,
        "blast": 1,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node --test --test-name-pattern \"pos-2.15.0 T3.3|PT-027\" plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node -e \"console.log(require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js','utf8').replace(/\\r\\n/g,'\\n').length)\"",
          "expect": "exit 0"
        }
      ]
    },
    {
      "writes": [],
      "produces": [
        "pending do registro de docs sem a linha critNoEvidence de critério já nomeado por entrada humana não executada"
      ],
      "consumes": [],
      "covers": [
        "AC2",
        "C3",
        "C4"
      ],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "n": 2,
      "title": "Uma pendência por ato no registro de docs",
      "deps": [
        1
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs"
        ]
      },
      "score": {
        "ambiguity": 0,
        "reasoning": 1,
        "blast": 1,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node --test --test-name-pattern \"pos-2.15.0 T3.1|AC2 documentação pela CLI\" plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node -e \"console.log(require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js','utf8').replace(/\\r\\n/g,'\\n').length)\"",
          "expect": "exit 0"
        }
      ]
    },
    {
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": [
        "AC3"
      ],
      "testFirst": {
        "exempt": "verificação: só roda suítes e tetos sobre o código das tarefas 1 e 2, sem mudar código"
      },
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": true,
      "n": 3,
      "title": "Conferência final dos tetos e das suítes",
      "deps": [
        1,
        2
      ],
      "files": {
        "create": [],
        "modify": [],
        "test": []
      },
      "score": {
        "ambiguity": 0,
        "reasoning": 0,
        "blast": 0,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/integrity.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/split.test.mjs",
          "expect": "exit 0"
        }
      ]
    }
  ],
  "evidence": [
    {
      "ac": "AC1",
      "kind": "test",
      "command": "grep -q 'pos-2.15.0 T3.3' plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs && node --test --test-name-pattern 'pos-2.15.0 T3.3' plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "test",
      "command": "grep -q 'pos-2.15.0 T3.1' plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs && node --test --test-name-pattern 'pos-2.15.0 T3.1' plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC3",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    }
  ],
  "rulings": [
    {
      "id": "R4",
      "question": "Como dividir o trabalho entre tarefas?",
      "decision": "Uma tarefa por peça (T3.3 e depois T3.1, em série porque editam os mesmos arquivos) e uma tarefa final só de verificação, sem commit, para AC3.",
      "basis": "A spec fixa T3.3 antes de T3.1 e teste primeiro em cada uma; AC3 é a soma das duas edições, medida depois da última.",
      "alternative": "Uma tarefa única para as duas peças.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Os checks das tarefas incluem os testes antigos que fixam o comportamento vizinho?",
      "decision": "Sim: a Tarefa 1 roda também PT-027 e a Tarefa 2 roda também AC2 documentação pela CLI, para provar que o sentido deles não mudou (C4 e a restrição sobre PT-027).",
      "basis": "A spec proíbe mudar o sentido de PT-027 e exige que o teste de flow.test.mjs:3893 continue com as duas linhas.",
      "alternative": "Deixar essa conferência só para a Tarefa 3.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
