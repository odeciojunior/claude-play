# Plano E149 -- A CLI do rastreador diz o motivo da recusa e não grava no ensaio

Spec: `spec.md` (mesma pasta). Três tarefas em série, porque todas mudam os mesmos dois arquivos:

- TR: `plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.mjs`
- Testes: `plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs`

As linhas citadas valem para a base (`git merge-base release/pos-2.15.2 HEAD`); depois da tarefa 1 elas se deslocam, então localize pelo nome da função.

Consumidores da CLI conferidos: o workflow chama sempre com `--json` (`plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js:917`), `verify-run.mjs` lê o JSON (`plugins/productivity-tools/skills/roadmap-release/scripts/verify-run.test.mjs:208-235`) e `preflight.mjs:12` só importa `pendingDecisions`. Textos fixados em teste: o resumo sem erro (`roadmap.test.mjs:448` e `:1139`) e a mensagem de `fitEvidence` (`:2139` e `:2370`); os quatro continuam sem mudança. Nenhuma chamada passa `--dry-run` a outro comando além de `close-from-state` (`roadmap.test.mjs:1974`).

Durante o desenvolvimento rode só os testes das `checks`; a suíte inteira é o portão G1 (`node --test "plugins/**/*.test.mjs" ".claude/hooks/*.test.mjs" "tools/**/*.test.mjs"`).

## Tarefas

### Tarefa 1: Recusar --dry-run e mostrar o código da recusa

Cobre AC1, AC2 e os casos C1 a C3. Desenho na spec, parágrafos AC1 e AC2.

1. Escrever em `roadmap.test.mjs` os dois testes, ambos com pasta de `makeFolder`:
   - `E149 dry-run: log --dry-run exits 2 and writes nothing`: `snapshot` (`roadmap.test.mjs:190`) antes e depois de `cli(f.dir, 'log', '--deliverable', 'E1', '--what', 'x', '--evidence', 'a.md', '--dry-run')`; exit 2, código `usage`, `changed` vazio, pasta idêntica.
   - `E149 stderr: a refusal names its code in the summary and on stderr`: `spawnCli` (`roadmap.test.mjs:188`) de `log` sem `--evidence`; exit 1, a última linha do stdout casa `1 error(s) [evidence-missing]`, o stderr contém `ERROR evidence-missing:`. A mesma chamada com `--json` tem stderr vazio e o JSON de hoje. Conferir também, via `formatText`, que dois códigos diferentes aparecem entre colchetes, na ordem e sem repetição (C2), e que uma chamada sem erro não escreve nada no stderr (C3).
2. Rodar os dois e ver falhar.
3. Em `run` (`roadmap.mjs:1782`), logo depois da checagem de comando conhecido (`roadmap.mjs:1797`) e antes de resolver a pasta: lançar `usage` quando `flags['dry-run']` e o comando não é `close-from-state`, com a mensagem `--dry-run is accepted only by close-from-state; nothing was written`.
4. Em `formatText` (`roadmap.mjs:1849-1860`): com pelo menos um erro, o resumo vira `roadmap <cmd>: changed N file(s), K error(s) [code-a, code-b], W warning(s)`; sem erro, a linha fica byte a byte igual.
5. No bloco `isMain` (`roadmap.mjs:1871-1883`): no modo texto e com `exitCode !== 0`, repetir cada `ERROR <code>: <message>` com `console.error`. Com `--json`, nada no stderr. O stdout do modo texto mantém as linhas `ERROR`.
6. Rodar as `checks` e ver passar.
7. Commit: `fix(roadmap-tracker): recusa --dry-run fora de close-from-state e mostra o código da recusa (E149)`.

### Tarefa 2: Dizer o máximo do argumento e aceitar o block-open que cabe

Cobre AC3, AC4, REQ-032 e os casos C4 e C5. Desenho na spec, parágrafos AC3, AC4 e "Textos padrão por fitWhat".

1. Escrever em `roadmap.test.mjs`, com pasta de `makeFolder`:
   - `E149 max: a size refusal states the argument maximum`: `log` com `--what` de 301 recusa com `cell-too-long` e mensagem que contém `accepts up to 300` e `it has 301`; depois de um `block-open`, `block-close` com `--how` longo recusa com `--how accepts up to <300 menos o tamanho do prefixo>` e `it has <tamanho do --how>`.
   - `E149 block-open: block-open accepts a --what that fits the blocker cell`: `--what` de exatamente 300 caracteres (`cellChars` da fixture) sai 0, a célula do bloqueio tem o texto inteiro, a célula do log tem no máximo 300 caracteres e termina em `…`, e `brief` mostra 0 erros do checker; um `--what` de 301 é recusado com `cell-too-long` e nada muda (C4). No mesmo teste, `release` sem `--what` e com `--environment` de 300 caracteres (argumentos de `releaseArgs`, usado em `roadmap.test.mjs:2757`) sai 0 com o texto padrão cortado, e `release` com `--what` de 301 é recusado com `cell-too-long` (C5).
2. Rodar os dois e ver falhar.
3. `logRow` (`roadmap.mjs:384-396`): ganha os campos opcionais `added` (padrão 0) e `label` (padrão `--what`). A recusa de tamanho passa a `<label> accepts up to <cellChars - added> characters; it has <what.length - added>`. A da evidência segue a mesma forma e diz que o limite vale para as referências já entre crases e separadas por vírgula (`wrapTick`, `roadmap.mjs:372`).
4. `checkCell` (`roadmap.mjs:653-657`): mesma forma `<label> accepts up to <N> characters; it has <M>`. Não mudar `fitEvidence` (`roadmap.mjs:853`).
5. `block-close` (`roadmap.mjs:1262-1264`): passar `label: '--how'` e `added` igual ao tamanho do prefixo (nos dois idiomas). A cópia do log não passa por `fitWhat`.
6. `block-open`: trocar o `refuseMarker('--what', ...)` de `roadmap.mjs:1146` por `checkCell(ctx, '--what', opts.what)`; a cópia do log (`roadmap.mjs:1191`) passa por `fitWhat` (`roadmap.mjs:646`).
7. Passar por `fitWhat` só o texto padrão de `--what` em `integrate` (`roadmap.mjs:1135-1137`), `ratify` (`roadmap.mjs:1530-1531`), `supersede` (`roadmap.mjs:1645`) e `release` (`roadmap.mjs:1727-1728`), como `drop-pending` já faz (`roadmap.mjs:1601`). O `--what` informado pelo usuário continua medido sem corte.
8. Rodar as `checks` e ver passar.
9. Commit: `fix(roadmap-tracker): mensagem de tamanho diz o máximo do argumento e block-open corta a cópia do log (E149)`.

### Tarefa 3: Dizer como citar id de outro roadmap

Cobre AC5 e AC6. Desenho na spec, parágrafos AC5 e AC6.

1. Escrever em `roadmap.test.mjs` o teste `E149 unknown-id: an unknown id refusal says how to cite another roadmap`, com pasta de `makeFolder`: `log --deliverable - --what 'see DEC-999' --evidence a.md` recusa com `checker-errors`, a mensagem contém `unknown-id` e `an id of another roadmap is cited without the hyphen`, e nada é gravado; com `--what 'see DEC 999 of roadmap-x'` a chamada passa.
2. Rodar e ver falhar.
3. Em `commitWrites` (`roadmap.mjs:329-332`), ao lado da dica de `released-no-package`: se algum erro novo tem código `unknown-id`, acrescentar `; an id of another roadmap is cited without the hyphen and with its folder, as in "DEC 152 of roadmap-<folder>"`. As duas dicas podem aparecer juntas. Não tocar `check-roadmap.mjs`.
4. Rodar as `checks` e ver passar. `flow.test.mjs` e `roadmap-release.js` não mudam (AC6), nem `coordinator.js`, `check-roadmap.mjs` ou a versão do plugin.
5. Commit: `fix(roadmap-tracker): recusa unknown-id diz como citar id de outro roadmap (E149)`.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E149",
  "title": "A CLI do rastreador diz o motivo da recusa e não grava no ensaio",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-15-2/",
  "constraints": [
    "Não editar nenhuma pasta de roadmap (docs/plans/roadmap-*/).",
    "Não mudar plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js nem subir nenhum teto de tamanho.",
    "Não mudar check-roadmap.mjs nem a versão do plugin.",
    "A saída --json, o exitCode e os códigos das recusas não mudam.",
    "Comparação de arquivos com a base usa git merge-base release/pos-2.15.2 HEAD, nunca main.",
    "Nomes de teste e comentários de código em inglês."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "Recusar --dry-run e mostrar o código da recusa",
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
      "produces": [],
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
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/scripts/verify-run.test.mjs",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 2,
      "title": "Dizer o máximo do argumento e aceitar o block-open que cabe",
      "deps": [
        1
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
        "AC3",
        "AC4",
        "C4",
        "C5"
      ],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": {
        "ambiguity": 1,
        "reasoning": 1,
        "blast": 1,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 3,
      "title": "Dizer como citar id de outro roadmap",
      "deps": [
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
        "AC5",
        "AC6"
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
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/scripts/encoding.test.mjs plugins/productivity-tools/scripts/independence.test.mjs plugins/productivity-tools/scripts/copy-budget.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "git diff --quiet \"$(git merge-base release/pos-2.15.2 HEAD)\" -- plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/.claude-plugin/plugin.json",
          "expect": "exit 0"
        }
      ]
    }
  ],
  "evidence": [
    {
      "ac": "AC1",
      "kind": "test",
      "command": "grep -c 'E149 dry-run' plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs && node --test --test-name-pattern 'E149 dry-run' plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "test",
      "command": "grep -c 'E149 stderr' plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs && node --test --test-name-pattern 'E149 stderr' plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC3",
      "kind": "test",
      "command": "grep -c 'E149 block-open' plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs && node --test --test-name-pattern 'E149 block-open' plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC4",
      "kind": "test",
      "command": "grep -c 'E149 max' plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs && node --test --test-name-pattern 'E149 max' plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC5",
      "kind": "test",
      "command": "grep -c 'E149 unknown-id' plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs && node --test --test-name-pattern 'E149 unknown-id' plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC6",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Como dividir as correções em tarefas?",
      "decision": "Três tarefas em série: --dry-run e resumo com stderr; mensagens de tamanho com fitWhat; dica de unknown-id com a conferência dos consumidores.",
      "basis": "Todas mudam roadmap.mjs e roadmap.test.mjs, então não rodam em paralelo; a spec sugere AC1 e AC2 primeiro e AC4 antes de AC3, e o pedido limita a três tarefas.",
      "alternative": "Uma tarefa por critério de aceite.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Como testar os textos padrão por fitWhat e a recusa sem corte do --what informado?",
      "decision": "Pelo comando release dentro do teste E149 block-open: --environment de 300 caracteres faz o texto padrão passar da célula, e um --what de 301 continua recusado.",
      "basis": "A spec diz que REQ-032 é coberto pelo teste de AC3 e pela suíte existente; release é o comando em que um argumento válido já estoura o texto padrão.",
      "alternative": "Confiar só na suíte existente de integrate, ratify, supersede e release.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
