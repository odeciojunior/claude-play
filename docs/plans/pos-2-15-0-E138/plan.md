# Plano E138 -- Só uma decisão que existe desliga a parada da revisão final

**Roadmap:** docs/plans/roadmap-pos-2-15-0/

Spec: `spec.md` (nesta pasta). Tudo roda no worktree `/home/odecio/projects/claude-play-wt/E138`, branch `feat/E138`, antes do merge. Nenhuma tarefa precisa de navegador, de servidor, de porta nem de trava (nenhuma trava configurada). Nenhuma tarefa é externa: não há push, deploy, envio nem medição paga; `run-batch.mjs`, `run-baseline.mjs`, `run-trigger.mjs`, `sonda-*.mjs` e `claude -p` não rodam (BLQ-1), só os testes unitários. `coordinator.js` (DEC-007), `release-specplan.js`, `fixtures/flow-exec.mjs`, `preflight.test.mjs` e a pasta `docs/plans/roadmap-pos-2-15-0/` não são editados. Cada commit começa com `E138 T<n>:` e o chamador commita.

## Tarefas

### Tarefa 1: Parte (a), produto: a parada só desliga com DEC que existe

Teste primeiro (REQ-036). Em `plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs`, escrever o teste `pos-2.15.0 T3.2` descrito na spec (AC1): nota `DEC-999`, `discOver: { decisionIds: ['DEC-12'] }`, achado `decisao` em `E1:final-1-r1`; espera `E1:final-fix1` ausente, `failKind` `decisao` e o erro `decide before a fix` (C1). No mesmo teste, chamar `decisionIdsOf` importado de `../scripts/preflight.mjs` (molde de `commitTrailerOf`, `flow.test.mjs:5306-5313`) sobre um `parsed` mínimo: lista sem repetição, id malformado fora, linha de status substituída dentro, `[]` sem bloco de decisões (C5). Pelo R1 deste plano, o mesmo teste cobre ainda C2 (nota `ADEC-1 DEC-1a`, `decisionIds: ['DEC-1']`: para), C3 (nota `DEC-999 DEC-12`, `decisionIds: ['DEC-12']`: vai a `E1:final-fix1`) e C4 (descoberta sem `decisionIds` e com `decisionIds: 'DEC-12'`: nenhum erro de descoberta, para). Rodar e ver falhar.

Depois, implementar:
- `plugins/productivity-tools/skills/roadmap-release/scripts/preflight.mjs`: função pura exportada `decisionIdsOf(parsed) -> string[]` (ids da coluna 0 de `parsed.blocks.decisions.decisions.rows` que casam `^DEC-\d+$`, sem repetição, encadeamento opcional) e a chave `decisionIds: decisionIdsOf(parsed)` ao lado de `pendingDecisions` em `preflight.mjs:858`.
- `plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js`: depois de `roadmap-release.js:1647`, uma constante de escopo do script com os ids conhecidos (lista quando `disc.decisionIds` é lista, `[]` senão, sem recusar); em `roadmap-release.js:2640`, `decide` é falso só quando algum casamento de `/\bDEC-\d+\b/g` em `noteE` está nessa lista (forma em R2 deste plano). A constante não contém o texto `decide: ` (o pino de `review.test.mjs:740` conta uma só ocorrência).
- Ajuste só de dados nos cenários listados na spec: `PT-026` caso `realDec` (`flow.test.mjs:1053-1059`), `E58 AC1` (`flow.test.mjs:4655-4672`), `e78NoDecision` (`flow.test.mjs:4734-4739`), `E90 AC2` (`flow.test.mjs:4987-5007`, `exec` de `run`).
- `plugins/productivity-tools/skills/roadmap-release/workflow/review.test.mjs:742`: o `includes` passa ao trecho novo de `decide`; linha 740 e nome ficam.

Testes globais de invariantes que tocam esta tarefa e rodam nos checks: `preflight.test.mjs:1132` (lista de chaves da descoberta, por `in`; a chave nova não quebra), `size.test.mjs` (tetos de `roadmap-release.js`: 255.000 e folga de 10.000), `discovery-slices.test.mjs` (fatias assinadas da descoberta) e `review.test.mjs`. `run-batch.test.mjs` falha depois desta tarefa e antes da Tarefa 2 (lê o workflow real, `run-batch.test.mjs:3220` e `:3252`); por isso ele não é check desta tarefa.

O commit informa o tamanho LF de `roadmap-release.js` antes e depois (REQ-068), medido pelo último check (o valor antes é medido do mesmo jeito antes de editar). Commit: `E138 T1: decisionIds na descoberta e parada da revisão final só com DEC conhecido`.

### Tarefa 2: Parte (b), arnês: literal novo de final-review

Teste primeiro. Em `tools/measure/run-batch.test.mjs`, escrever o teste `pos-2.15.0 T3.2` no molde de `run-batch.test.mjs:3250-3259`: lê o `WORKFLOW` real, `checkLoopWorkflow(wf, 'final-review')` sem erro; trocando o literal novo pelo da 2.15.0 (`decide: !/\bDEC-\d+\b/.test(String(noteE || ''))`), `UsageError` com `options drift`. Ver falhar.

Depois, `tools/measure/run-batch.mjs:996`: o `literal` de `STAGE_CALL['final-review']` passa a cópia exata, com escapes JS, do último argumento de `reviewLoop('final', ...)` commitado na Tarefa 1; um só `literal`, sem `literals`. As cópias do literal da 2.15.0 em `run-batch.test.mjs:3220` (teste `B3: startup refusals on the final slice`) e `:3252` (constante `NEW` do `T1.5`) passam ao literal novo, só como dado; o `OLD` do `T1.5` fica. `run-batch.mjs:2377` não muda. Commit: `E138 T2: run-batch confere o literal novo de final-review`.

### Tarefa 3: Portões ao fim

Só verificação, sem mudar código e sem commit: G1, G9, G10, G2, G5 e G11 com os comandos canônicos, todos com saída 0. G1 precisa das duas tarefas anteriores. Se um portão falhar, a correção volta à tarefa dona do arquivo.

### Critério AC3 (ato humano)

AC3 é o veredito do revisor opus sobre a spec contra a regra de corte de SRC-01 T3.2, registrado no registro da revisão. Este plano mantém a parte (a) em quatro arquivos (`preflight.mjs`, `roadmap-release.js`, `flow.test.mjs`, `review.test.mjs`), sem campo novo no contrato pai-filho (`roadmap-release.js:2338`) e sem mudança de sentido em teste. Nenhuma tarefa registra esse veredito; se o revisor discordar, o E138 é descartado por DEC, fora deste plano.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E138",
  "title": "Só uma decisão que existe desliga a parada da revisão final",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-15-0/",
  "constraints": [
    "Não rodar run-batch.mjs, run-baseline.mjs, run-trigger.mjs, sonda-*.mjs nem claude -p (BLQ-1); a parte (b) só roda testes unitários.",
    "Não editar coordinator.js (DEC-007), release-specplan.js, fixtures/flow-exec.mjs nem preflight.test.mjs.",
    "Não editar a pasta docs/plans/roadmap-pos-2-15-0/.",
    "Não mudar o sentido de nenhum teste existente: só dados do cenário ou a cópia do literal.",
    "Não acrescentar campo ao contrato entre o workflow pai e o filho (childOf: 'release-workflow').",
    "roadmap-release.js fica abaixo de 255000 caracteres com folga acima de 10000 (REQ-033, size.test.mjs); cada commit que o edita informa o tamanho LF antes e depois (REQ-068).",
    "Commits começam com 'E138 T<n>:'; uma tarefa sem navegador, sem servidor e sem trava."
  ],
  "tasks": [
    {
      "writes": [],
      "produces": [
        "decisionIdsOf(parsed) -> string[] (export de preflight.mjs)",
        "discover -> { ..., decisionIds: string[] }",
        "literal de reviewLoop('final', ...) em roadmap-release.js com decide só por DEC conhecido"
      ],
      "consumes": [],
      "covers": [
        "AC1",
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
      "n": 1,
      "title": "Parte (a), produto: a parada só desliga com DEC que existe",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/scripts/preflight.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/review.test.mjs"
        ]
      },
      "score": {
        "ambiguity": 1,
        "reasoning": 2,
        "blast": 2,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node --test --test-name-pattern \"pos-2.15.0 T3.2\" plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/review.test.mjs plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/discovery-slices.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node -e \"console.log(require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js','utf8').replace(/\\r\\n/g,'\\n').length)\"",
          "expect": "imprime um número menor que 245000 (tamanho LF depois, citado no commit)"
        }
      ]
    },
    {
      "writes": [],
      "produces": [
        "STAGE_CALL['final-review'].literal igual ao literal novo"
      ],
      "consumes": [
        {
          "task": 1,
          "sig": "literal de reviewLoop('final', ...) em roadmap-release.js com decide só por DEC conhecido"
        }
      ],
      "covers": [
        "AC2"
      ],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "n": 2,
      "title": "Parte (b), arnês: literal novo de final-review",
      "deps": [
        1
      ],
      "files": {
        "create": [],
        "modify": [
          "tools/measure/run-batch.mjs"
        ],
        "test": [
          "tools/measure/run-batch.test.mjs"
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
          "cmd": "node --test --test-name-pattern \"pos-2.15.0 T3.2\" tools/measure/run-batch.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test tools/measure/run-batch.test.mjs",
          "expect": "exit 0"
        }
      ]
    },
    {
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": [],
      "testFirst": {
        "exempt": "verificação: só roda os portões canônicos, sem mudar código"
      },
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": true,
      "n": 3,
      "title": "Portões ao fim",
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
          "cmd": "node --test \"plugins/**/*.test.mjs\" \".claude/hooks/*.test.mjs\" \"tools/**/*.test.mjs\"",
          "expect": "exit 0 (G1)"
        },
        {
          "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js",
          "expect": "exit 0 (G9)"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs",
          "expect": "exit 0 (G10)"
        },
        {
          "cmd": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools",
          "expect": "exit 0 (G2)"
        },
        {
          "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js",
          "expect": "exit 0 (G5)"
        },
        {
          "cmd": "node docs/plans/roadmap-pos-2-15-0/check-roadmap.mjs",
          "expect": "exit 0 (G11)"
        }
      ]
    }
  ],
  "evidence": [
    {
      "ac": "AC1",
      "kind": "test",
      "command": "grep -q 'pos-2.15.0 T3.2' plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs && node --test --test-name-pattern 'pos-2.15.0 T3.2' plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs && node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
      "testRef": "plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs: pos-2.15.0 T3.2",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "test",
      "command": "grep -q 'pos-2.15.0 T3.2' tools/measure/run-batch.test.mjs && node --test --test-name-pattern 'pos-2.15.0 T3.2' tools/measure/run-batch.test.mjs",
      "testRef": "tools/measure/run-batch.test.mjs: pos-2.15.0 T3.2",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC3",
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
      "question": "O teste pos-2.15.0 T3.2 de flow.test.mjs cobre só C1 e C5, como a spec descreve, ou também C2, C3 e C4?",
      "decision": "Cobre também C2, C3 e C4, como cenários adicionais dentro do mesmo teste, sem criar outro teste nem tocar fixtures/flow-exec.mjs.",
      "basis": "Os casos de borda C2 a C4 são da spec e só o teste novo pode exercê-los sem mudar o sentido de testes existentes; ficam no mesmo arquivo, então a conta de quatro arquivos da regra de corte (AC3) não muda.",
      "alternative": "Testar só C1 e C5 e deixar C2 a C4 sem teste dedicado.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Qual a forma da constante e da expressão de decide em roadmap-release.js (deixada ao plano pela spec)?",
      "decision": "Uma constante curta de escopo do script depois de roadmap-release.js:1647, com valor disc.decisionIds quando Array.isArray, senão []; na linha 2640, decide é a negação de 'algum casamento de /\\bDEC-\\d+\\b/g em String(noteE || '') está na constante'. A constante não contém o texto 'decide: ' e o literal inteiro fica numa linha, para que run-batch.mjs:996 copie um só literal.",
      "basis": "Mantém a semântica da spec (limite de palavra, R3 do lado seguro), cabe em cerca de 150 a 250 caracteres e preserva o pino de uma só ocorrência de 'decide: ' em review.test.mjs:740.",
      "alternative": "Calcular os ids conhecidos dentro da própria expressão de decide, sem constante.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Quais testes globais de invariantes entram nos checks da Tarefa 1?",
      "decision": "preflight.test.mjs (lista de chaves da descoberta em preflight.test.mjs:1132), discovery-slices.test.mjs (fatias assinadas), size.test.mjs (tetos de roadmap-release.js) e review.test.mjs; run-batch.test.mjs só na Tarefa 2.",
      "basis": "São os testes que contam, listam ou leem o que a Tarefa 1 toca; run-batch.test.mjs só fica verde depois da parte (b), como a spec diz.",
      "alternative": "Rodar só flow.test.mjs na Tarefa 1 e deixar o resto para G1.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
