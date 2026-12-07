# Plano E139 -- Rastreador e portões mais confiáveis no Windows

**Roadmap:** docs/plans/roadmap-pos-2-15-0/

Spec: `docs/plans/pos-2-15-0-E139/spec.md`. Todas as tarefas rodam no worktree `/home/odecio/projects/claude-play-wt/E139`, branch `feat/E139`, antes do merge; nenhuma usa o worktree de integração nem o alvo. Nenhuma tarefa precisa de navegador. Nenhuma trava está configurada nesta execução, então nenhuma tarefa declara trava. Nenhuma tarefa tem efeito externo (sem push, sem produção, sem lote pago); a peça 3 no Windows é ato humano (H1). Commits das tarefas começam com `E139 T<n>:` e quem commita é o chamador; arquivos temporários só em `/home/odecio/projects/claude-play-wt/_tmp/E139/`. Nunca rodar testes no WSL ao mesmo tempo que G7 ou que uma sessão no Windows (porta 48731, REQ-039), nem `run-batch.mjs`, `run-baseline.mjs`, `run-trigger.mjs`, `sonda-*.mjs` ou `claude -p` (BLQ-1). `coordinator.js` não é tocado (DEC-007).

## Tarefas

### Tarefa 1: Nova tentativa curta na gravação do rastreador

Peça 1 (T3.4, AC1, C1, C2, C3). Primeiro os testes, em `plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs`, todos com o prefixo `pos-2.15.0 T3.4`, usando o auxiliar `cli` (`roadmap.test.mjs:186`), `makeFolder` e `t.mock.method(fs, ...)` sobre o `fs` importado em `roadmap.test.mjs:3`:

- `pos-2.15.0 T3.4: EPERM uma vez e depois grava`: `renameSync` simulado lança um erro com `code: 'EPERM'` na primeira chamada e delega à função real depois; afirma saída 0 e o destino com o texto novo.
- `pos-2.15.0 T3.4: EPERM em todas as tentativas dá write-failed`: `set-status` (grava só `state.md`, como em `roadmap.test.mjs:725`), `renameSync` lança EPERM sempre; afirma `write-failed`, saída 2, `state.md` com os bytes de antes, nenhum nome com `.tmp-` na pasta (padrão de `roadmap.test.mjs:728`) e exatamente 3 chamadas ao `renameSync` simulado.
- `pos-2.15.0 T3.4: EBUSY na escrita do temporário repete e grava` (C1): `writeFileSync` simulado lança EBUSY só na primeira chamada cujo caminho contém `.tmp-`; afirma saída 0 e destino gravado.
- `pos-2.15.0 T3.4: ENOSPC não repete` (C2): `renameSync` lança ENOSPC; afirma `write-failed`, saída 2, uma única chamada, nenhum `.tmp-` na pasta.
- `pos-2.15.0 T3.4: EPERM sempre no segundo arquivo mantém already written` (C3): `ratify DEC-002 --date 2026-01-07` sobre `makeFolder(t, { mutate: withDec2() })` (grava `decisions.md`, `state.md` e `log.md`, nesta ordem); `renameSync` simulado lança EPERM em toda chamada cujo destino tem `path.basename` igual a `state.md` e delega à função real nas outras; afirma `write-failed`, saída 2, mensagem com `already written: decisions.md`, `decisions.md` com o texto novo, `state.md` e `log.md` com os bytes de antes, nenhum nome com `.tmp-` na pasta e exatamente 4 chamadas ao `renameSync` simulado (1 de `decisions.md` e 3 de `state.md`).

Ver os testes falharem (hoje o primeiro e o terceiro dão `write-failed`, a contagem do segundo dá 1 em vez de 3 e a do quinto dá 2 em vez de 4). Depois, em `plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.mjs`, logo acima de `commitWrites` (`roadmap.mjs:290`), acrescentar o auxiliar local síncrono `retryTransient(fn)`: até 3 chamadas no total (spec R1), repete só `EPERM`, `EBUSY` e `EACCES` (spec R3), espera com `Atomics.wait` sobre `new Int32Array(new SharedArrayBuffer(4))` de 50 ms e depois 100 ms (150 ms somados por passo, dentro dos 200 ms de spec R2; plano R5); outro código ou a última falha relança o erro original. As linhas 332 e 333 passam a `retryTransient(() => fs.writeFileSync(tmp, p.next))` e `retryTransient(() => fs.renameSync(tmp, p.file))`. O `catch` de `roadmap.mjs:335-341`, `WRITE_ORDER` (`roadmap.mjs:255`) e a releitura (`roadmap.mjs:316-326`) ficam iguais, o que preserva C3 (gravação parcial com `already written`). Ver passar o arquivo de teste inteiro. `check-roadmap.mjs` e as cópias embutidas não mudam. Commit: `E139 T1: nova tentativa curta para EPERM, EBUSY e EACCES na gravação do rastreador`.

### Tarefa 2: G5 do arquivo de portões com os 5 alvos

Peça 2 (T3.6, AC2, C4). Em `docs/plans/pos-2-10-4-pre-merge-gates.json:5`, acrescentar ao fim do comando do G5 o caminho `plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js`, ficando igual a `.claude/rules/workflows-and-lib.md:12` e ao G9 de `release.config.json`. Em `.claude/rules/release.md:17`, o item passa a dizer que o G5 do arquivo de portões roda `embed.mjs --check` nos 5 alvos (ver `.claude/rules/workflows-and-lib.md`), sem o parêntese "the gates file lists 4". O G5 de `docs/plans/roadmap-pos-2-15-0/release.config.json` não muda, nem os arquivos `pos-2-8-0-*` lidos por `plugins/productivity-tools/scripts/pre-merge.test.mjs:18-19` (único teste que lê arquivos de portões; nenhum teste fixa este arquivo). Rodar o comando novo do G5 e ver sair 0. Commit: `E139 T2: G5 do arquivo de portões cita os 5 alvos de embed`.

### Tarefa 3: Roteiro da investigação do EADDRINUSE

Peça 3 (T3.5, preparo de AC3, spec R4). Criar `docs/plans/pos-2-15-0-E139/investigacao-eaddrinuse.md`, em pt-BR, com:

1. A lista dos testes que sobem a suíte do sandbox, todos chamando `serializeSandboxSuites()` (`tools/test-support/sandbox-port-lock.mjs:90`): `plugins/productivity-tools/skills/roadmap-release/scripts/make-sandbox.test.mjs`, `tools/measure/native-code.test.mjs`, `tools/measure/run-batch.test.mjs`, `tools/measure/defects/native-sentinels.test.mjs` e `tools/measure/make-scenario.test.mjs`; o único uso direto da porta, `make-sandbox.mjs:42`; e o comando que refaz a lista: `grep -rln --include=*.test.mjs serializeSandboxSuites plugins tools`.
2. As hipóteses: processos WSL e Windows simultâneos na porta 48731; porta ainda presa pelo teste anterior; trava velha em `os.tmpdir()`.
3. O procedimento: Git Bash no Windows, sozinho (sem G1, G7, sessão WSL de testes nem lote pago), prazo de meio dia, número N de execuções anotado.
4. O texto pronto do registro, a rodar no alvo `release/pos-2.15.0` depois do merge, com um dos dois desfechos: `node plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.mjs log docs/plans/roadmap-pos-2-15-0/ --deliverable E139 --what 'EADDRINUSE do G8: testes com serializeSandboxSuites (make-sandbox.test.mjs, native-code.test.mjs, run-batch.test.mjs, native-sentinels.test.mjs, make-scenario.test.mjs); causa achada: <causa>'` ou o mesmo com `não reproduzido em <N> execuções` no lugar da causa, e a atualização da pendência do G8.

A tarefa não edita `docs/plans/roadmap-pos-2-15-0/` nem roda a suíte no Windows; a linha do log é H1. Commit: `E139 T3: roteiro da investigação do EADDRINUSE no Windows`.

### Tarefa 4: Portões finais na branch

Só verificação, depois das tarefas 1 a 3 e nunca ao mesmo tempo que G7 ou uma sessão no Windows: G1, G10, G2, G9 e G11 na branch, comandos de `release.config.json`. Evidência aceitável: saída 0 de cada um; uma falha só é pré-existente se constar da lista de portões da base do alvo. Sem commit.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E139",
  "title": "Rastreador e portões mais confiáveis no Windows",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-15-0/",
  "constraints": [
    "Não editar docs/plans/roadmap-pos-2-15-0/ na branch de entrega.",
    "Não editar coordinator.js (DEC-007), check-roadmap.mjs, as cópias embutidas nem tools/test-support/sandbox-port-lock.mjs e make-sandbox.mjs.",
    "Não rodar run-batch.mjs, run-baseline.mjs, run-trigger.mjs, sonda-*.mjs nem claude -p (BLQ-1).",
    "Não rodar testes no WSL ao mesmo tempo que G7 ou que uma sessão no Windows (porta 48731, REQ-039).",
    "O G5 de docs/plans/roadmap-pos-2-15-0/release.config.json não muda.",
    "Commits das tarefas começam com 'E139 T<n>:'; o chamador commita."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "Nova tentativa curta na gravação do rastreador",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.mjs"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "retryTransient(fn) -> retorno de fn; até 3 chamadas, repete só EPERM, EBUSY e EACCES"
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
          "cmd": "node --test --test-name-pattern \"pos-2.15.0 T3.4\" plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs",
          "expect": "exit 0, 5 testes pos-2.15.0 T3.4 passando"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "git diff --stat HEAD -- plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs",
          "expect": "saída vazia"
        }
      ]
    },
    {
      "n": 2,
      "title": "G5 do arquivo de portões com os 5 alvos",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "docs/plans/pos-2-10-4-pre-merge-gates.json",
          ".claude/rules/release.md"
        ],
        "test": []
      },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": [
        "AC2",
        "C4"
      ],
      "testFirst": {
        "exempt": "configuração e documentação: nenhum código muda; a conferência grep de AC2 roda antes (falha) e depois (passa)"
      },
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": {
        "ambiguity": 0,
        "reasoning": 0,
        "blast": 1,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "grep -c release-specplan.js docs/plans/pos-2-10-4-pre-merge-gates.json",
          "expect": "1"
        },
        {
          "cmd": "grep -c \"the gates file lists 4\" .claude/rules/release.md",
          "expect": "0 (exit 1)"
        },
        {
          "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/scripts/pre-merge.test.mjs",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 3,
      "title": "Roteiro da investigação do EADDRINUSE",
      "deps": [],
      "files": {
        "create": [
          "docs/plans/pos-2-15-0-E139/investigacao-eaddrinuse.md"
        ],
        "modify": [],
        "test": []
      },
      "writes": [],
      "produces": [
        "roteiro docs/plans/pos-2-15-0-E139/investigacao-eaddrinuse.md com a lista, as hipóteses, o procedimento e o comando log pronto"
      ],
      "consumes": [],
      "covers": [
        "AC3"
      ],
      "testFirst": {
        "exempt": "só documentação: roteiro para a sessão humana H1, sem código"
      },
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": {
        "ambiguity": 1,
        "reasoning": 1,
        "blast": 0,
        "verifiability": 1
      },
      "checks": [
        {
          "cmd": "grep -rln --include=*.test.mjs serializeSandboxSuites plugins tools",
          "expect": "exatamente os 5 testes listados no roteiro"
        },
        {
          "cmd": "grep -c serializeSandboxSuites docs/plans/pos-2-15-0-E139/investigacao-eaddrinuse.md",
          "expect": "1 ou mais"
        },
        {
          "cmd": "grep -c -e \"causa achada\" -e \"não reproduzido em\" docs/plans/pos-2-15-0-E139/investigacao-eaddrinuse.md",
          "expect": "1 ou mais"
        }
      ]
    },
    {
      "n": 4,
      "title": "Portões finais na branch",
      "deps": [
        1,
        2,
        3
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
        "exempt": "verificação: só roda portões, sem mudar código"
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
          "expect": "exit 0, nenhum teste falhando"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools",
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
      "command": "grep -q 'pos-2.15.0 T3.4' plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs && node --test --test-name-pattern 'pos-2.15.0 T3.4' plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs",
      "testRef": "plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs (pos-2.15.0 T3.4)",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "test",
      "command": "grep -q release-specplan.js docs/plans/pos-2-10-4-pre-merge-gates.json && ! grep -q 'the gates file lists 4' .claude/rules/release.md",
      "testRef": "docs/plans/pos-2-10-4-pre-merge-gates.json e .claude/rules/release.md",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "smoke",
      "command": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js",
      "testRef": "comando novo do G5 de docs/plans/pos-2-10-4-pre-merge-gates.json",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC3",
      "kind": "test",
      "command": "grep -q serializeSandboxSuites docs/plans/roadmap-pos-2-15-0/log.md && grep -Eq 'causa achada|não reproduzido em' docs/plans/roadmap-pos-2-15-0/log.md",
      "testRef": "docs/plans/roadmap-pos-2-15-0/log.md (linha escrita por H1 no alvo, pela CLI)",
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
      "id": "R5",
      "question": "Quais esperas e que nome usar no auxiliar de nova tentativa?",
      "decision": "retryTransient(fn), esperas de 50 ms e 100 ms com Atomics.wait (150 ms somados por passo).",
      "basis": "Spec R2 limita a 200 ms somados por passo e sugere 50 ms e depois 100 ms; o nome é o do design da spec.",
      "alternative": "Esperas de 50, 50 ms ou 100, 100 ms.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "Os casos C1 (EBUSY na escrita), C2 (ENOSPC sem nova tentativa) e C3 (falha no segundo arquivo) ganham teste?",
      "decision": "Sim, três testes a mais com o prefixo pos-2.15.0 T3.4 no mesmo arquivo, além dos dois da spec; o de C3 usa ratify com renameSync falhando sempre em state.md.",
      "basis": "Os casos estão na spec; roadmap.test.mjs não tem hoje teste que afirme write-failed ou already written nem que simule renameSync, então sem teste novo a lista de códigos, o passo de escrita e a gravação parcial ficariam sem verificação; o filtro de AC1 os pega pelo prefixo.",
      "alternative": "Só os dois testes do design.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R7",
      "question": "Como fica a evidência de AC3, se a linha do log só entra no alvo depois do merge?",
      "decision": "Duas linhas: o comando do verify da spec, que passa só depois de H1, e uma linha human para a sessão no Windows; AC3 fica aberto até lá.",
      "basis": "A regra manda manter o comando do verify; spec R4 e H1 deixam a execução para uma pessoa, como o AC4 do E136 (DEC-027).",
      "alternative": "Só a linha human.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R8",
      "question": "Em que ordem rodar as tarefas e os portões?",
      "decision": "Tarefas 1, 2 e 3 independentes; tarefa 4 roda os portões no fim, sem commit, nunca junto com G7 ou com uma sessão no Windows.",
      "basis": "Spec deixa a ordem ao plano e manda rodar G1 e G10 só depois da peça 1, nunca com G7 (REQ-039).",
      "alternative": "Rodar G1 dentro da tarefa 1.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": [
    {
      "id": "H1",
      "kind": "data",
      "what": "Abrir uma sessão no Windows (Git Bash) sobre release/pos-2.15.0 já com o E139, seguir o roteiro docs/plans/pos-2-15-0-E139/investigacao-eaddrinuse.md por até meio dia, sozinha (sem G1, G7 nem lote pago), e registrar o resultado no log.md de docs/plans/roadmap-pos-2-15-0/ pela CLI do roadmap-tracker (comando log, deliverable E139), atualizando a pendência do G8.",
      "why": "AC3 exige execuções da suíte no Windows, que um agente no WSL não roda, e a linha do log só entra no alvo, nunca na branch de entrega.",
      "blocking": false,
      "workaround": "As peças 1 e 2 entregam sozinhas; AC3 fica como critério aberto até a sessão no Windows."
    }
  ]
}
```
