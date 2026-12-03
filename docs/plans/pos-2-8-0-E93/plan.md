# Plano E93 -- Tracker aceita o que o workflow manda e diz quando resumiu

Spec: `spec.md` desta pasta. Tudo se resolve no `plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.mjs` (abaixo, `CLI`), no `roadmap.test.mjs` ao lado dele (`TEST`) e na receita `references/events/14-plan-coordinator.md` do tracker. Trabalho somente no worktree do branch `e93-tracker`. `roadmap-release.js`, `roadmap-release-agy.py`, `coordinator.js`, `lib/`, `check-roadmap.mjs` e as versões do plugin não mudam (DEC-042, DEC-049).

Comando de teste (container Linux, DEC-037 e DEC-038): `node tools/gate/linux-run.mjs "plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs"`.

Em cada tarefa: escrever os testes, ver falhar, implementar, ver passar, conferir que os arquivos intocáveis seguem iguais à base `c186219` (check `git diff --exit-code`), commitar com `type(productivity-tools): descrição`, com a linha `Co-Authored-By` e sem a linha `Claude-Session`. Não mudar a saída de nenhum caso que hoje funciona: só acrescentar o campo onde dito. Nenhum teste é removido.

## Tarefas

### Tarefa 1: O CLI aceita pendência vazia e valor que começa com --

Testes primeiro, em `TEST`:

- `E93 AC1: ...`, junto do bloco `AC4: add-pending e inflight-add` (`roadmap.test.mjs:1148`): `add-pending --owner owner --text '   '` sai 0, `summary.warnings` 1 (aviso `pending-empty`), `result` igual a `{ item: null, skipped: 'empty-text' }`, `state.md` igual byte a byte (C1); em seguida, na mesma pasta, `inflight-add feat/E1 --note x` grava a linha. No mesmo teste, `add-pending --owner owner` sem `--text` continua exit 2 com `add-pending needs --text <text>` (C2).
- `E93 AC2: ...`, junto de `add-decision: --discarded, ...` (`roadmap.test.mjs:1041`): `add-decision --deliverable E1 --decision 'Usar X' --scope local --discarded '--no-spec sozinho'` e, em pasta nova, a mesma chamada com o token único `--discarded=--no-spec sozinho` saem 0 e a linha da DEC em `decisions.md` traz `--no-spec sozinho` na coluna descartada (`roadmap.mjs:1202`, `:1217`). Recusas com exit 2 (C3): `--discarded --json` e `--discarded` no fim dão `option --discarded needs a value`; `--discarded --evidence=x` idem; `--json=1` dá `flag --json takes no value`; `--desconhecido=x` dá `unknown option`; `--discarded=--x` junto de `--discarded '--x'` dá `option --discarded given more than once`.

Implementação em `CLI`:

- `parseArgs` (`roadmap.mjs:79-104`): um token `--nome=valor` é separado no primeiro `=`. Com `nome` em `VALUE_OPTIONS` (`roadmap.mjs:39-43`), leva o `valor` inteiro (pode ser vazio ou começar com `--`) e segue as mesmas regras de repetição de `roadmap.mjs:93-95`, sem consumir o token seguinte. Com `nome` em `FLAGS` (`roadmap.mjs:44`), `usage` `flag --<nome> takes no value`. Nome desconhecido continua `unknown option`.
- No valor separado, a recusa de `roadmap.mjs:91` passa a valer só quando o próximo token é `undefined` ou nomeia uma opção ou flag conhecida (com ou sem `=...`).
- Linha `Flags:` do `HELP` (`roadmap.mjs:73`): acrescentar `options take the next argument or --name=value`.
- `add-pending` (`roadmap.mjs:1237-1260`): quando `collapse(opts.text)` dá vazio (`roadmap.mjs:1244-1245`), no lugar do `usage`, empurrar em `ctx.warnings` o item `{ code: 'pending-empty', message: 'empty pending text; nothing written' }`, definir `ctx.result = { item: null, skipped: 'empty-text' }` e terminar com `commitWrites(ctx, new Map())`, como em `roadmap.mjs:1252-1254`. `--text` ausente (`roadmap.mjs:1241`) e dono vazio (`roadmap.mjs:1243`) não mudam.

### Tarefa 2: close-from-state diz quando resumiu

Testes primeiro, em `TEST`, com nomes `E93 AC3: ...` ou como asserções nos testes existentes:

- Cenário de 20 commits de `E61 AC1` (`roadmap.test.mjs:1731`): `result.summarized === true`. `closedEvidence` (`roadmap.test.mjs:1719-1729`) hoje devolve só as células; acrescentar o `result` ao retorno.
- `AC5: close-from-state closes a completed plan` (`roadmap.test.mjs:1607`), que cabe sem marcador: `false`.
- `close-from-state --dry-run` (`roadmap.test.mjs:1671`): `false`.
- Ramo não fechado (`roadmap.test.mjs:1650`): `false`.
- C4, no bloco E61: célula do painel do E1 que já tem marcador de outro arquivo de estado e evidência nova que cabe sem resumir: `false`.

Implementação em `closeFromState` (`roadmap.mjs:731-805`): o `ctx.result` de `roadmap.mjs:768` ganha `summarized: false`. No ramo fechado, depois de `roadmap.mjs:786` e `:790`, passa a `true` quando a evidência do painel (`cells[2]`) ou do log (`evidence[0]`) tem um item `+K SHAs in|em <wrapTick(stateRef)>`, o marcador que `fitEvidence` monta em `roadmap.mjs:699`; reaproveitar o critério de `roadmap.mjs:690`, preso ao próprio arquivo de estado. A assinatura de `fitEvidence` e o `integrate` (`roadmap.mjs:965`) não mudam. Os campos `decision`, `deliverable`, `piece`, `word` e `reasons` ficam iguais.

Receita `references/events/14-plan-coordinator.md`, passo 2 (linha 6): trocar o trecho que vai de "When it would pass `limits.cellChars`" até "(the tracker does not commit: `SKILL.md` rule 1)." por duas frases: "When it would pass `limits.cellChars`, the state's SHAs that are not branch tips become `+K SHAs in` followed by the state path (`em` in a Portuguese folder). When `summarized` is `true`, report to the caller that `the state file must land in the same commit as state.md and log.md` (the tracker does not commit: `SKILL.md` rule 1)." O resto do passo fica como está. O orçamento de prosa é conferido por `prose-budget.test.mjs`.

### Tarefa 3: block-close tira o prefixo do próprio BLQ e fecha o gate do card

Testes primeiro, em `TEST`, ao lado de `E81 AC4/C2` e `AC4/C3` (`roadmap.test.mjs:899-927`), com nomes `E93 peça 4: ...`:

- `block-open --affects E1` sobre `| feat/E1 | live | E1 em execução pelo release |`, depois `block-close BLQ-1 --how x` sai 0, a nota volta a `E1 em execução pelo release` e `result` continua `{ id, restored }`.
- Pasta `pt-BR`: o prefixo `bloqueado por BLQ-1; ` também sai.
- Linha com status `deleted` cuja nota começa com o prefixo: o prefixo sai.
- C5: `block-close BLQ-1` com uma linha de nota `blocked by BLQ-10; ...`: sai 0 e o prefixo de BLQ-10 fica.
- `BLQ-1` no meio de uma nota: continua `blocker-cited` e nenhum arquivo muda (`snapshot`).

Implementação em `block-close` (`roadmap.mjs:1042-1101`), antes da conferência de citação (`roadmap.mjs:1085`): para cada linha de `inflightRows(ctx).rows` cuja nota (`cells[2]`) começa com `bloqueado por <blq>; ` ou `blocked by <blq>; `, empilhar em `stateEdits` um `replace` com a nota sem esse prefixo (`serializeRow`). Só o prefixo exato do próprio BLQ no começo sai, em qualquer status da linha; a parte cortada pelo `cellChars` em `roadmap.mjs:1030` não volta; `ctx.result` de `roadmap.mjs:1100` não muda.

Fechamento do card, depois de ver os testes passarem: G10 (`node tools/gate/linux-run.mjs`, suíte inteira, que inclui os testes de tamanho em `discovery-slices.test.mjs` e `flow.test.mjs` e os de orçamento de prosa), G2 e G5, nos checks. O G5 deve sair igual porque `lib/` não muda. Não rodar o CLI agy; nada pago. Sem bump de versão (DEC-042). Não há lacuna agy nova para o `README.md` do plugin.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E93",
  "title": "Tracker aceita o que o workflow manda e diz quando resumiu",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-8-0/",
  "constraints": [
    "Trabalhar somente no worktree do branch e93-tracker.",
    "Não mudar roadmap-release.js, roadmap-release-agy.py, coordinator.js, lib/, check-roadmap.mjs, plugin.json nem o README.md da raiz.",
    "Testes das tarefas pelo container Linux: node tools/gate/linux-run.mjs seguido do arquivo ou glob entre aspas (DEC-037, DEC-038). Gate do card: G10, G2 e G5.",
    "Não mudar a saída de nenhum caso que hoje funciona: só acrescentar campo.",
    "Mensagens de commit sem a linha Claude-Session.",
    "Repositório público: nada de caminho de perfil de usuário nem nome de outro projeto; não ler fontes fora do git, não rodar o CLI agy e nada pago."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "O CLI aceita pendência vazia e valor que começa com --",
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
        "parseArgs(argv) aceita --nome=valor e valor separado iniciado por -- que não nomeia opção ou flag conhecida",
        "add-pending com texto vazio -> result { item: null, skipped: 'empty-text' } e aviso pending-empty, exit 0"
      ],
      "consumes": [],
      "covers": [
        "AC1",
        "AC2",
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
          "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs\"",
          "expect": "exit 0"
        },
        {
          "cmd": "git diff --exit-code c186219 -- plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.py plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/lib",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 2,
      "title": "close-from-state diz quando resumiu",
      "deps": [
        1
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.mjs",
          "plugins/productivity-tools/skills/roadmap-tracker/references/events/14-plan-coordinator.md"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "close-from-state result.summarized: boolean"
      ],
      "consumes": [],
      "covers": [
        "AC3",
        "C4"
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
          "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/scripts/{prose-budget,copy-budget,independence}.test.mjs\"",
          "expect": "exit 0"
        },
        {
          "cmd": "git diff --exit-code c186219 -- plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.py plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/lib",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 3,
      "title": "block-close tira o prefixo do próprio BLQ e fecha o gate do card",
      "deps": [
        1,
        2
      ],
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
      "produces": [],
      "consumes": [],
      "covers": [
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
          "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs\"",
          "expect": "exit 0"
        },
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
        },
        {
          "cmd": "git diff --exit-code c186219 -- plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.py plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/lib",
          "expect": "exit 0"
        }
      ]
    }
  ],
  "evidence": [
    {
      "ac": "AC1",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC3",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Como dividir o trabalho em no máximo 3 tarefas?",
      "decision": "Tarefa 1 junta a entrada do CLI (AC1 e AC2), tarefa 2 é o AC3 com a receita 14, tarefa 3 é a peça 4 mais o gate do card; as três são seriais porque editam o mesmo roadmap.mjs e o mesmo roadmap.test.mjs.",
      "basis": "Nota do dono (mudança pequena, no máximo 3 tarefas) e a spec, que deixa a ordem para o plano.",
      "alternative": "Uma tarefa por peça, quatro no total.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Qual comando roda os testes, se a marca da spec cita node --test no host?",
      "decision": "As linhas de evidência repetem o comando da marca da spec, como o formato exige; na execução, os checks das tarefas rodam o mesmo arquivo de teste por node tools/gate/linux-run.mjs.",
      "basis": "Nota do dono e DEC-037, DEC-038: os testes das tarefas rodam no container Linux.",
      "alternative": "node --test direto no Windows.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Como conferir que o roadmap-release.js e o coordinator.js mantêm o tamanho?",
      "decision": "Check git diff --exit-code contra a base c186219 nos arquivos intocáveis e em lib/, em cada tarefa; os tetos de tamanho seguem cobertos pelo G10.",
      "basis": "A spec pede a conferência antes de cada commit; arquivo sem diferença tem o mesmo tamanho em LF.",
      "alternative": "Medir wc -c em LF e comparar com o número da base.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "E quando há prefixos empilhados de dois bloqueios na mesma nota?",
      "decision": "block-close tira só o prefixo do próprio BLQ quando ele está no começo da nota; um prefixo do BLQ mais antigo, atrás do mais novo, conta como citação no meio e continua recusado com blocker-cited.",
      "basis": "A spec manda tirar o prefixo com que a nota começa e manter a recusa da citação no meio.",
      "alternative": "Procurar e tirar o prefixo em qualquer posição da cadeia de prefixos.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
