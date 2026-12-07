# Plano E142 -- roadmap-release não confunde merges de roadmaps antigos com os do card

**Roadmap:** docs/plans/roadmap-pos-2-15-0/

Spec: `spec.md` (mesma pasta). Todas as tarefas rodam no worktree `/home/odecio/projects/claude-play-wt/E142`, branch `feat/E142`, antes do merge. Nenhuma tarefa precisa de navegador, de servidor, de porta, de trava (nenhuma configurada) nem de efeito externo; não há tarefa externa porque a spec não pede efeito externo (`externalEffects: []`). Nenhum teste é apagado. Os commits começam com `E142 T<n>:`; quem commita é o chamador.

Restrições (BLQ-1, DEC-007): não rodar `run-batch.mjs`, `run-baseline.mjs`, `run-trigger.mjs`, `sonda-*.mjs` nem `claude -p`; não tocar `coordinator.js`; não editar `docs/plans/roadmap-pos-2-15-0/`; não subir tetos de `size.test.mjs`; não mudar o assunto gravado pelo estágio de merge (`roadmap-release.js:2829`).

## Tarefas

### Tarefa 1: Descoberta escopada ao alvo em preflight.mjs

Arquivos: `plugins/productivity-tools/skills/roadmap-release/scripts/preflight.mjs`, `plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs`.

1. Teste primeiro: em `preflight.test.mjs`, novo teste com nome iniciando `pos-2.15.0 E142`, montado com `discRepo` e `disc` (`preflight.test.mjs:1003-1013`): branch `rel` com `merge: E1 in release/old` e `merge: E1 integrate it` -> E1 com `mergeFound` false e `onTarget` false (C1, C2); depois `merge: E1 in rel` -> `mergeFound` true, `mergeSha` igual a `git rev-parse HEAD`; branch `rel2` criada a partir de `rel` sem merge próprio, `disc(root, { ref: 'rel2' })` -> E1 com `mergeFound` false (C3, fronteira); em `rel`, `Revert "merge: E1 in rel"` -> `mergeFound` false (C4). Rodar e ver falhar na 2.15.0 (o primeiro assert falha porque `merge: E1 integrate it` hoje conta).
2. Implementar: `mergeOf(root, ref, id, target)` (`preflight.mjs:696-704`) casa `merge: ${id} in ${target}` seguido de fim de assunto ou espaço; o revert casa `Revert "merge: ${id} in ${target}` seguido de `"` ou espaço. O log continua lido de `ref` (`gitRef`, `preflight.mjs:746`); o escopo é `target` (`preflight.mjs:732`), também quando a leitura cai na base (R2 da spec). A chamada em `preflight.mjs:756` passa `target`. Atualizar o comentário de `preflight.mjs:695`. Os fallbacks de `preflight.mjs:766-767` não mudam (R1 da spec).
3. Ajustar os testes existentes sem apagar nenhum: `E10 AC1` (`preflight.test.mjs:1064` e `1072`) passa a gravar `merge: E1 in rel` e `Revert "merge: E1 in rel"`; `E126 C3 C6` (`preflight.test.mjs:2943`) passa a gravar `merge: ${id} in rel`.
4. Ver passar o teste novo e o arquivo inteiro; conferir com `git grep` que o único teste que ainda grava `merge: <id> integrate` é o caso C2 do teste novo `pos-2.15.0 E142` (passo 1, o literal `'merge: E1 integrate it'`, que prova que esse assunto não conta): o comando sai com exit 0 e exatamente essa linha, e nenhuma das linhas antigas do passo 3 aparece (os de `tools/measure/` e `verify-run.test.mjs` já usam `in <alvo>`).

Commit: `E142 T1: descoberta conta só merge: <id> in <alvo>`.

### Tarefa 2: Dica de reparo no mesmo escopo em roadmap-release.js

Arquivos: `plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js`, `plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs`.

1. Medir o tamanho LF de `roadmap-release.js` antes (comando de medição nos checks) e anotar.
2. Teste primeiro: em `flow.test.mjs`, novo teste `pos-2.15.0 E142 ...` no molde de `mergeFound without mergeSha sets integBroken` (`flow.test.mjs:503-508`) e da busca de ação de `flow.test.mjs:678`: card `E1` `executando` com `onTarget` e `mergeFound` true sem `mergeSha`; a ação `merge-rejected` de E1 (`doNow`) contém `--grep "^merge: E1 in <alvo>"`, com `<alvo>` o alvo usado pelo `exec` do teste (lido do próprio harness, por exemplo o `target` da descoberta de teste, sem hardcode divergente), e não contém `--grep "^merge: E1 "`. Ver falhar.
3. Implementar: em `roadmap-release.js:2242`, trocar `--grep "^merge: ${E} "` por `--grep "^merge: ${E} in ${TARGET}"`. Nada mais muda no arquivo.
4. Ver passar; medir o tamanho LF depois; conferir `size.test.mjs` e G9 (o arquivo é alvo de embed). A mensagem do commit informa o tamanho LF antes e depois (REQ-068).

Commit: `E142 T2: dica de reparo busca merge: <id> in <alvo>` com o corpo `roadmap-release.js LF: <antes> -> <depois> caracteres`.

### Tarefa 3: Conferência final dos portões

Só verificação, sem mudar código e sem commit: G10, G1, G2, G5, G9 e G11 no worktree. Uma falha volta à tarefa que tocou o arquivo; nenhum teto sobe.

## Evidência

Referência de teste de cada critério (o formato não tem campo para ela): AC1 em `plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs` (teste `pos-2.15.0 E142`); AC2 em `plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs` (teste `pos-2.15.0 E142`); AC3 em `plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs` e `plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs`. Os comandos são os das tags `{verify}` da spec, locais e não externos. Tudo roda neste ambiente; nenhuma etapa exige navegador.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E142",
  "title": "roadmap-release não confunde merges de roadmaps antigos com os do card",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-15-0/",
  "constraints": [
    "Não rodar run-batch.mjs, run-baseline.mjs, run-trigger.mjs, sonda-*.mjs nem claude -p (BLQ-1).",
    "Não editar coordinator.js (DEC-007).",
    "Não editar docs/plans/roadmap-pos-2-15-0/ na branch de entrega.",
    "Não subir tetos de size.test.mjs nem do G10.",
    "Não mudar o assunto gravado pelo estágio de merge (roadmap-release.js:2829).",
    "Nenhum teste é apagado; os testes de preflight.test.mjs:1064, 1072 e 2943 são ajustados ao formato merge: <id> in <alvo>.",
    "Commits começam com E142 T<n>: e o chamador commita."
  ],
  "tasks": [
    {
      "writes": [],
      "produces": [
        "mergeOf(root, ref, id, target) -> { found, reverted, sha }"
      ],
      "consumes": [],
      "covers": [
        "AC1",
        "C1",
        "C2",
        "C3",
        "C4"
      ],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "n": 1,
      "title": "Descoberta escopada ao alvo em preflight.mjs",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/scripts/preflight.mjs"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs"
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
          "cmd": "node --test --test-name-pattern \"pos-2.15.0 E142\" plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "git grep -n -E \"merge: (E[0-9]+|[$][{]id[}]) integrate\" -- \"*.test.mjs\"",
          "expect": "exit 0 com exatamente uma linha: o 'merge: E1 integrate it' do caso C2 no teste pos-2.15.0 E142 de preflight.test.mjs"
        }
      ]
    },
    {
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": [
        "AC2",
        "AC3"
      ],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "n": 2,
      "title": "Dica de reparo no mesmo escopo em roadmap-release.js",
      "deps": [
        1
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs"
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
          "cmd": "node -e \"console.log(require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js','utf8').replace(/\\r\\n/g,'\\n').length)\"",
          "expect": "exit 0; imprime o tamanho LF (antes e depois, para a mensagem do commit)"
        },
        {
          "cmd": "node --test --test-name-pattern \"pos-2.15.0 E142\" plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js",
          "expect": "exit 0"
        }
      ]
    },
    {
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": [
        "AC1",
        "AC2",
        "AC3"
      ],
      "testFirst": {
        "exempt": "verificação: só roda os portões, sem mudar código"
      },
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": true,
      "n": 3,
      "title": "Conferência final dos portões",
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
          "cmd": "node --test \"plugins/**/*.test.mjs\" \".claude/hooks/*.test.mjs\" \"tools/**/*.test.mjs\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js",
          "expect": "exit 0"
        },
        {
          "cmd": "node docs/plans/roadmap-pos-2-15-0/check-roadmap.mjs",
          "expect": "exit 0"
        }
      ]
    }
  ],
  "evidence": [
    {
      "ac": "AC1",
      "kind": "test",
      "command": "grep -q 'pos-2.15.0 E142' plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs && node --test --test-name-pattern 'pos-2.15.0 E142' plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "test",
      "command": "grep -q 'pos-2.15.0 E142' plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs && node --test --test-name-pattern 'pos-2.15.0 E142' plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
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
      "id": "R3",
      "question": "Como dividir o trabalho em tarefas?",
      "decision": "Peça 1 (preflight.mjs e testes) na Tarefa 1, peça 2 (roadmap-release.js e flow.test.mjs) na Tarefa 2, e uma Tarefa 3 só de verificação dos portões, sem commit.",
      "basis": "A spec manda a peça 1 antes da peça 2 e G10 no fim; as duas peças tocam arquivos distintos e cada uma tem seu critério.",
      "alternative": "Uma tarefa única com as duas peças.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Qual alvo o teste novo de flow.test.mjs espera na dica de reparo?",
      "decision": "O alvo que o harness exec do próprio flow.test.mjs entrega ao workflow (a descoberta de teste usa integracao/x), lido do harness e não fixado de forma divergente.",
      "basis": "A dica usa TARGET, que vem da descoberta; o teste confere o mesmo valor que o workflow recebe.",
      "alternative": "Fixar a string do alvo no teste.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
