# Plano E134 -- Lote conta anexos instructions e a trava de gasto para

**Roadmap:** docs/plans/roadmap-pos-2-15-0/

Spec: `spec.md` nesta pasta. Todas as tarefas rodam no worktree `/home/odecio/projects/claude-play-wt/E134`, branch `feat/E134`, antes do merge; nenhuma toca o worktree de integração, a branch alvo ou `main`. Nenhuma tarefa precisa de navegador: tudo é Node com `exec` falso e transcrições sintéticas sem id de sessão real. Nenhuma tarefa roda `run-batch.mjs`, `run-baseline.mjs`, `run-trigger.mjs`, `sonda-*.mjs` nem `claude -p` (BLQ-1, REQ-038); os testes chamam `runBatch` com `exec` falso. Nenhuma trava configurada: `locks` vazio em todas as tarefas. Não há efeito externo nesta entrega (`externalEffects` da spec vazio), logo nenhuma tarefa externa. Commits das tarefas começam com `E134 T<n>:`; o chamador faz os commits.

Ordem da série de SRC-01: T1.2 (tarefas 1 e 2), T1.6 (tarefa 3), T1.3 (tarefa 4), T1.7 (tarefa 5), cada uma na ponta da anterior; depois os portões (tarefa 6). Revisor opus na tarefa 4 (trava de gasto); T1 nas demais.

## Tarefas

### Tarefa 1: Contador countInstructionContexts (T1.2, parte 1)

Escrever em `tools/measure/session-metrics.test.mjs` o teste "pos-2.15.0 T1.2 countInstructionContexts ..." que monta numa pasta temporária 3 transcrições sintéticas (principal `<sid>.jsonl` e duas de subagente em `<sid>/subagents/workflows/wf_x/agent-*.jsonl`, uma delas com uma linha `{"type":"attachment","attachment":{"type":"instructions"}}`), mais um `agent-*.meta.json` e um `journal.jsonl` que não contam, e espera `{ contexts: 3, withInstructions: 1 }`; e um caso de pasta ausente que espera `{ contexts: 0, withInstructions: 0 }`. Ver falhar (a exportação não existe). Implementar `export function countInstructionContexts(dir)` em `tools/measure/session-metrics.mjs`: percorre `dir` recursivamente, só nomes que terminam em `.jsonl` e não são `journal.jsonl`, lê cada um com `readJsonl` (`session-metrics.mjs:10`) e conta os que têm alguma linha com `attachment?.type === 'instructions'`. Layout de subagente conforme `listAgents` (`session-metrics.mjs:295`). Ver passar. Sem navegador.

Commit: `E134 T1: countInstructionContexts conta contextos com anexo instructions`.

### Tarefa 2: attempts[].instructions e aggregate.instructionsContexts (T1.2, parte 2)

Em `tools/measure/run-batch.test.mjs`: dar a `makeFake` (`run-batch.test.mjs:54`) a opção `instructionsOn` (número da execução ou `true`) que, em `writeSession` (`run-batch.test.mjs:59`), acrescenta a linha de anexo `instructions` ao fim da transcrição principal. Escrever os testes "pos-2.15.0 T1.2 attempts registra a contagem" (1 execução com a opção; `r.aggregate.attempts[0].instructions` tem `withInstructions` 1 e `contexts` igual ao número de `.jsonl` copiados) e "pos-2.15.0 T1.2 aggregate.instructionsContexts" (1 execução com a opção: `r.aggregate.instructionsContexts === 1` e o mesmo valor no `aggregate.json` do disco; 1 execução sem a opção: 0). Ver falhar.

Em `tools/measure/run-batch.mjs`: o import de `run-batch.mjs:24` ganha `countInstructionContexts`; logo depois de `copyTranscripts(...)` (`run-batch.mjs:2784`) contar `join(priv, 'transcripts', String(k))` numa variável da tentativa; `published()` (`run-batch.mjs:2656`) passa a incluir `instructions`; a entrada negada (`run-batch.mjs:2787`) também; a tentativa barrada no preflight (`run-batch.mjs:2611`) fica sem o campo (C2). O `aggregate` (`run-batch.mjs:2989`) ganha `instructionsContexts`, soma de `attempts[].instructions?.withInstructions ?? 0` de todas as tentativas, sempre presente, ao lado de `withClaudeMd` (`run-batch.mjs:3006`). `private/attempts.json` não muda. Ver passar.

Rodar o arquivo inteiro `run-batch.test.mjs` e acolher os campos novos nas asserções de forma exata sem apagar teste; a conhecida é `run-batch.test.mjs:3869` (entrada negada com `deepEqual`), que passa a esperar também `instructions: { contexts: <n>, withInstructions: 0 }`. Conferir também `tools/measure/lote-gate.test.mjs` inteiro, que roda `runBatch` com `exec` próprio e lê o `aggregate.json`. Sem navegador.

Commit: `E134 T2: attempts[] e aggregate gravam a contagem de anexos instructions`.

### Tarefa 3: Sondagem silenciosa do laço de espera (T1.6, opcional)

Escrever em `tools/measure/run-batch.test.mjs` o teste "pos-2.15.0 T1.6 ..." com um `exec` falso que registra chamadas, responde ao `git rev-parse --verify -q refs/heads/feat/E5` com código 1 e conclui a sessão `claude` depois de alguns ciclos (`pollMs: 1`), e confere que nenhuma chamada foi `git log feat/E5`. Ver falhar (hoje o `git log` roda em todo ciclo, `run-batch.mjs:2725`). Em `run-batch.mjs`, dentro do laço (`run-batch.mjs:2721`-`2735`), antes do `git log`, chamar `exec('git', ['rev-parse', '--verify', '-q', `refs/heads/${stop.stopWhen.branch}`], { cwd: scenario.dir })`; código diferente de 0 encerra o ciclo (o `finally` de `run-batch.mjs:2732` zera `polling`).

Ajustar os fakes que dirigem a parada para responder ao `rev-parse` dessa branch com código 0, senão a parada nunca chega (C5): o ramo `stopResume` de `makeFake` (`run-batch.test.mjs:94`), os `exec` próprios de `run-batch.test.mjs:995` e `:5385` (conferir também `:5266` e `:5612`), e o `makeFake` de `tools/measure/lote-gate.test.mjs:1338`, que responde ao `git log` em `lote-gate.test.mjs:1363` e manda o resto ao git real. Rodar os dois arquivos inteiros. Primeiro corte se faltar prazo; cortá-la deixa o AC5 sem cumprir por decisão registrada. Sem navegador.

Commit: `E134 T3: laço de espera confere a branch com rev-parse antes do git log`.

### Tarefa 4: lote-gate para com instructionsContexts sem withClaudeMd (T1.3)

Escrever em `tools/measure/lote-gate.test.mjs` os testes "pos-2.15.0 T1.3 ..." com `writeRun` (`lote-gate.test.mjs:84`) sobre um lote que daria `pode-seguir`: `aggregate: { instructionsContexts: 2 }` dá saída 4 e o motivo `instructionsContexts 2 > 0 sem withClaudeMd`; `instructionsContexts: 0` dá `pode-seguir`; 2 com `withClaudeMd: true` não traz o motivo novo (C4); campo ausente não traz motivo (C3); valor `'x'` ou `-1` traz `instructionsContexts não é uma contagem`. Ver falhar. Em `tools/measure/lote-gate.mjs`, dentro de `contractFaults` (`lote-gate.mjs:204`), que roda para todo `aggregate.json` legível (`lote-gate.mjs:282`) em qualquer entrada de `BATCHES`, acrescentar os dois motivos no molde de `extraSessions` (`lote-gate.mjs:239`); veredito `parar` (`lote-gate.mjs:396`) e saída 4 (`lote-gate.mjs:419`) vêm do caminho existente. Nenhum motivo existente muda. Rodar o arquivo inteiro. Revisão em opus. Sem navegador.

Commit: `E134 T4: lote-gate para com instructionsContexts sem withClaudeMd`.

### Tarefa 5: measure.md cita a trava de --work e o contador (T1.7)

Na linha da regra de diretório (`.claude/rules/measure.md:10`): "about 13%" vira "about 13% of the corrected baseline (US$ 0.673 of 5.016)", uma só ocorrência; a mesma linha diz que `run-batch.mjs` recusa com erro de uso um `--work` com `CLAUDE.md` ou `.claude/CLAUDE.md` nele ou num ancestral antes de qualquer `claude` (E133, só com exec real), que cada tentativa grava `attempts[].instructions` e o lote `instructionsContexts`, que o `lote-gate.mjs` trata como parada quando passa de 0 sem `withClaudeMd`, e que a conferência manual depois da primeira fase fica como complemento. Conferência determinística (REQ-037) é o comando do AC6. Sem navegador.

Commit: `E134 T5: measure.md cita a trava de --work e instructionsContexts`.

### Tarefa 6: Portões no fim

Rodar G1, G2, G4, G6, G9, G10 e G11 no worktree do entregável, um por vez; G1 sozinho no WSL (REQ-039). G7 e G8 ficam retidos pelo dono nesta rodada e não rodam. Falha só é pré-existente se constar na lista da base do alvo. Sem commit; sem navegador.

## Evidência

Uma linha por critério, de tipo `test`, com o comando literal da tag `verify` da spec; nenhuma é externa (só lê arquivos da branch e roda `node --test` local). Referência de teste (testRef):

| Critério | Teste | Tarefa |
|---|---|---|
| AC1 | `tools/measure/session-metrics.test.mjs`, "pos-2.15.0 T1.2 countInstructionContexts ..." | 1 |
| AC2 | `tools/measure/run-batch.test.mjs`, "pos-2.15.0 T1.2 attempts registra a contagem" | 2 |
| AC3 | `tools/measure/run-batch.test.mjs`, "pos-2.15.0 T1.2 aggregate.instructionsContexts" | 2 |
| AC4 | `tools/measure/lote-gate.test.mjs`, "pos-2.15.0 T1.3 ..." | 4 |
| AC5 | `tools/measure/run-batch.test.mjs`, "pos-2.15.0 T1.6 ..." | 3 |
| AC6 | `.claude/rules/measure.md:10` (grep do critério) | 5 |

Quando um passo não puder ser exercitado aqui, a evidência aceitável é a saída do `node --test` do teste nomeado com `exec` falso; nenhuma tarefa depende de sessão real.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E134",
  "title": "Lote conta anexos instructions e a trava de gasto para",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-15-0/",
  "constraints": [
    "Não rodar run-batch.mjs, run-baseline.mjs, run-trigger.mjs, sonda-*.mjs nem claude -p antes de BLQ-1 fechar (BLQ-1, REQ-038); testes só com exec falso e transcrições sintéticas.",
    "Não editar coordinator.js nem arquivo algum de plugins/ (DEC-007).",
    "Não editar a pasta docs/plans/roadmap-pos-2-15-0/.",
    "Não relaxar motivo de parada existente do lote-gate.mjs; só acrescentar.",
    "Não mudar o formato de private/attempts.json.",
    "G1 roda sozinho; G7 e G8 retidos pelo dono nesta rodada (REQ-039).",
    "Commits das tarefas começam com E134 T<n>: e o chamador faz os commits; nunca push."
  ],
  "tasks": [
    {
      "writes": [],
      "produces": [
        "countInstructionContexts(dir) -> { contexts, withInstructions }"
      ],
      "consumes": [],
      "covers": [
        "AC1"
      ],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "n": 1,
      "title": "Contador countInstructionContexts (T1.2, parte 1)",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "tools/measure/session-metrics.mjs"
        ],
        "test": [
          "tools/measure/session-metrics.test.mjs",
          "tools/measure/collect.test.mjs"
        ]
      },
      "score": {
        "ambiguity": 0,
        "reasoning": 1,
        "blast": 0,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node --test --test-name-pattern 'pos-2.15.0 T1.2' tools/measure/session-metrics.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test tools/measure/session-metrics.test.mjs tools/measure/collect.test.mjs",
          "expect": "exit 0"
        }
      ]
    },
    {
      "writes": [],
      "produces": [
        "attempts[].instructions = { contexts, withInstructions }",
        "aggregate.instructionsContexts: number"
      ],
      "consumes": [
        {
          "task": 1,
          "sig": "countInstructionContexts(dir) -> { contexts, withInstructions }"
        }
      ],
      "covers": [
        "AC2",
        "AC3",
        "C1",
        "C2"
      ],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "n": 2,
      "title": "attempts[].instructions e aggregate.instructionsContexts (T1.2, parte 2)",
      "deps": [
        1
      ],
      "files": {
        "create": [],
        "modify": [
          "tools/measure/run-batch.mjs"
        ],
        "test": [
          "tools/measure/run-batch.test.mjs",
          "tools/measure/lote-gate.test.mjs",
          "tools/measure/review-loop.test.mjs"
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
          "cmd": "node --test --test-name-pattern 'pos-2.15.0 T1.2' tools/measure/run-batch.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test tools/measure/run-batch.test.mjs tools/measure/lote-gate.test.mjs tools/measure/review-loop.test.mjs",
          "expect": "exit 0"
        }
      ]
    },
    {
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": [
        "AC5",
        "C5"
      ],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "n": 3,
      "title": "Sondagem silenciosa do laço de espera (T1.6, opcional)",
      "deps": [
        2
      ],
      "files": {
        "create": [],
        "modify": [
          "tools/measure/run-batch.mjs"
        ],
        "test": [
          "tools/measure/run-batch.test.mjs",
          "tools/measure/lote-gate.test.mjs"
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
          "cmd": "node --test --test-name-pattern 'pos-2.15.0 T1.6' tools/measure/run-batch.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test tools/measure/run-batch.test.mjs tools/measure/lote-gate.test.mjs",
          "expect": "exit 0"
        }
      ]
    },
    {
      "writes": [],
      "produces": [],
      "consumes": [
        {
          "task": 2,
          "sig": "aggregate.instructionsContexts: number"
        }
      ],
      "covers": [
        "AC4",
        "C3",
        "C4"
      ],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "n": 4,
      "title": "lote-gate para com instructionsContexts sem withClaudeMd (T1.3)",
      "deps": [
        3
      ],
      "files": {
        "create": [],
        "modify": [
          "tools/measure/lote-gate.mjs"
        ],
        "test": [
          "tools/measure/lote-gate.test.mjs"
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
          "cmd": "node --test --test-name-pattern 'pos-2.15.0 T1.3' tools/measure/lote-gate.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test tools/measure/lote-gate.test.mjs",
          "expect": "exit 0"
        }
      ]
    },
    {
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": [
        "AC6"
      ],
      "testFirst": {
        "exempt": "só documentação: conferência determinística por grep (REQ-037)"
      },
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "n": 5,
      "title": "measure.md cita a trava de --work e o contador (T1.7)",
      "deps": [
        4
      ],
      "files": {
        "create": [],
        "modify": [
          ".claude/rules/measure.md"
        ],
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
          "cmd": "test \"$(grep -c 'about 13% of the corrected baseline (US\\$ 0.673 of 5.016)' .claude/rules/measure.md)\" -eq 1",
          "expect": "exit 0"
        },
        {
          "cmd": "grep -c instructionsContexts .claude/rules/measure.md",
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
      "n": 6,
      "title": "Portões no fim",
      "deps": [
        5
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
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools",
          "expect": "exit 0"
        },
        {
          "cmd": "claude plugin validate .",
          "expect": "exit 0"
        },
        {
          "cmd": "claude plugin validate plugins/productivity-tools",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs",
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
      "command": "grep -q 'pos-2.15.0 T1.2' tools/measure/session-metrics.test.mjs && node --test --test-name-pattern 'pos-2.15.0 T1.2' tools/measure/session-metrics.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "test",
      "command": "grep -q 'pos-2.15.0 T1.2 attempts' tools/measure/run-batch.test.mjs && node --test --test-name-pattern 'pos-2.15.0 T1.2 attempts' tools/measure/run-batch.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC3",
      "kind": "test",
      "command": "grep -q 'pos-2.15.0 T1.2' tools/measure/run-batch.test.mjs && node --test --test-name-pattern 'pos-2.15.0 T1.2' tools/measure/run-batch.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC4",
      "kind": "test",
      "command": "grep -q 'pos-2.15.0 T1.3' tools/measure/lote-gate.test.mjs && node --test --test-name-pattern 'pos-2.15.0 T1.3' tools/measure/lote-gate.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC5",
      "kind": "test",
      "command": "grep -q 'pos-2.15.0 T1.6' tools/measure/run-batch.test.mjs && node --test --test-name-pattern 'pos-2.15.0 T1.6' tools/measure/run-batch.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC6",
      "kind": "test",
      "command": "test \"$(grep -c 'about 13% of the corrected baseline' .claude/rules/measure.md)\" -eq 1 && grep -q instructionsContexts .claude/rules/measure.md",
      "external": false,
      "externalDedupe": null,
      "blq": null
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "A peça T1.2 vira uma tarefa ou duas?",
      "decision": "Duas: o contador em session-metrics.mjs (AC1) e a gravação em run-batch.mjs (AC2, AC3), esta dependente daquela.",
      "basis": "Cada uma tem critério e arquivo de teste próprios; a segunda consome a exportação da primeira e roda o run-batch.test.mjs inteiro, que é a parte mais cara.",
      "alternative": "Uma tarefa única para toda a T1.2.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Como acolher a asserção de forma exata da tentativa negada em run-batch.test.mjs:3869?",
      "decision": "Ajustar o deepEqual para incluir instructions, sem apagar o teste nem afrouxá-lo para subconjunto.",
      "basis": "A spec põe instructions na entrada negada (run-batch.mjs:2787) e manda ajustar sem apagar teste; manter o deepEqual preserva a guarda de forma.",
      "alternative": "Trocar o deepEqual por conferências campo a campo.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "A T1.6 mexe também no fake de lote-gate.test.mjs?",
      "decision": "Sim: o makeFake de lote-gate.test.mjs:1338 passa a responder ao rev-parse da branch de parada com código 0.",
      "basis": "Ele responde só ao git log (lote-gate.test.mjs:1363) e manda o resto ao git real; se a branch ainda não existe no sandbox na hora da sondagem, a parada nunca chega e o teste trava.",
      "alternative": "Deixar o fake como está e confiar no git real do sandbox.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Quais portões a tarefa final roda?",
      "decision": "G1, G2, G4, G6, G9, G10 e G11, um por vez, G1 sozinho; G7 e G8 não rodam.",
      "basis": "Lista da spec (Deixado para o plano) e retenção de G7 e G8 pelo dono nesta rodada; G3 e G5 cobrem marketplace-tools e um subconjunto do G9, que esta entrega não toca.",
      "alternative": "Rodar também G3 e G5.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "A tarefa de measure.md segue teste primeiro?",
      "decision": "Isenta: é só documentação, conferida pelo comando determinístico do AC6 (REQ-037).",
      "basis": "Não muda código; o critério é um grep que já define o estado esperado.",
      "alternative": "Rodar o grep antes para vê-lo falhar como passo vermelho.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
