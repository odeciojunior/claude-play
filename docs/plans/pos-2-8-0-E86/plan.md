# Plano E86 -- Retomada sem retrabalho: baseline nomeado e nota que não apaga o reuso

Spec: `spec.md` (nesta pasta). Trabalho somente no worktree da branch `e86-paradas`. Quatro tarefas em série, test-first. Os caminhos abaixo são relativos à raiz do repositório; `WF` abrevia `plugins/productivity-tools/skills/roadmap-release/workflow`. As linhas citadas valem na base `952fdd4`; depois de uma tarefa, localize pelo texto citado.

## Regras de todas as tarefas

- Testes pelo container: `node tools/gate/linux-run.mjs "<arquivo ou glob>"` (DEC-037, DEC-038). Ver o teste novo falhar antes de implementar. As linhas de evidência repetem o comando `node --test` das marcas da spec; execute o mesmo arquivo pelo container.
- Tamanho do `WF/roadmap-release.js` em LF: base 280.534, teto do card 280.984 (450, DEC-041). Orçamento por peça: AC1 100, AC2 90, AC3 230, margem 30. Toda tarefa que toca o arquivo roda o check de tamanho dela; peça acima do orçamento corta texto da própria peça antes de usar margem ou sobra das anteriores; total acima de 450 não é commitado e volta ao delegado.
- Nenhum teste apagado; asserção que muda de texto é ajustada sem ser relaxada.
- Commit `type(scope): description` ao fim de cada tarefa, com a linha `Co-Authored-By` e sem a linha `Claude-Session`.
- Repositório público: nenhum caminho de perfil de usuário nem nome de outro projeto nos arquivos tocados. Sem porte ao agy, sem rodar o CLI agy, nada pago.

## Tarefas

### Tarefa 1: Caminho do log no baseline mostrado ao agente

Teste primeiro em `WF/gates.test.mjs` (junto do E36, `gates.test.mjs:432`, que não muda): um baseline vermelho montado com `gateFromCapture` mais `gateSummary` traz os nomes em `failing [...]` e `log <path>`; um gate `exit` vermelho traz o exit e o log, sem lista de nomes (C3); um fallback também traz o log; captura sem `path` string não ganha o campo.

Implementação em `WF/roadmap-release.js`: o objeto base `r` de `gateFromCapture` (`:200`) ganha `log` quando `o.path` é string, para todo kind; `resultTxt` (`:749`) acrescenta `, log <caminho>` quando `r.log` existe. `outPath` e `outSha` (`:204`) não mudam.

As capturas simuladas já trazem `path` (`WF/fixtures/flow-exec.mjs:190`), então asserções que comparam o texto ou o objeto inteiro de um gate podem mudar: conferir `WF/merge.test.mjs:214` e a pasta `WF` inteira, inclusive os testes do agy, que usam as funções puras do `.js`.

Commit: `fix(productivity-tools): baseline mostra o caminho do log da captura (E86)`.

### Tarefa 2: Nota com alcance de executor mantém spec e plano

Teste primeiro em `WF/flow.test.mjs` (montagem como em `recordedSetup`, `flow.test.mjs:5268`, com `nativeSpec` e `nativePlan` verdadeiros): com nota `executor: ...`, nenhum rótulo de autor `E1:spec` nem `E1:plan`, os rótulos `E1:spec-load1` e `E1:plan-load1` presentes e a nota no briefing de um agente que recebe `C()`; com `  Executor: ...` o mesmo (C1); com a mesma nota sem prefixo, o autor da spec roda; com o prefixo e sem spec no branch, o autor da spec roda com a nota (C2). Conferir também que a nota fica no `resumeArgs`, como no teste F2/I-A (`flow.test.mjs:2801`).

Implementação em `WF/roadmap-release.js`: constante `execNote` junto de `noteE` (`:2255`), verdadeira quando a nota começa por `executor:` sem distinção de maiúsculas e ignorando espaços iniciais; `reusedAsIs` (`:2652`) e `reusedPlanAsIs` (`:2747`) trocam `!noteE` por `!noteE || execNote`, com parênteses onde há `&&`. `frozen` (`:2748`), `R_NOTE` (`:2584`) e `NOTES_READ` (`:2893`) não mudam.

Documentação em `plugins/productivity-tools/skills/roadmap-release/references/operator.md:68`, no item `notes`, sem remover frases existentes: acrescentar ``A note that starts with `executor:` (any case) instructs only the executor: a spec and a plan already on the branch are reused as they are; without the prefix the spec and plan agents take the note into account.``

Commit: `fix(productivity-tools): nota de executor reaproveita spec e plano (E86)`.

### Tarefa 3: Subcomando prep no run-record e leitura em baseline

Teste primeiro em `plugins/productivity-tools/scripts/run-record.test.mjs`, com os auxiliares `makeRepo`, `rr` e `payload` (`:14-30`):

- depois de um `approve` com prep do alvo antigo, o alvo avança, `prep` grava o baseline novo, `baseline` imprime o novo, `git rev-list --count HEAD` não muda, `git status --porcelain` continua vazio e o `run.json` do branch continua o antigo;
- `prep` chamado de um worktree ligado é lido por `baseline` no repositório principal;
- `prep` com payload que não decodifica (inclusive um payload cortado no meio, C5), sem `targetHead`, sem `gatesKey` ou sem `baseline`, ou com `gatesKey` que não serve de nome de arquivo, sai 2 e não grava;
- arquivo de prep com outro `gatesKey`, outro `targetHead` ou JSON ilegível é ignorado: `baseline` volta ao `run.json` dos branches e sai 1 quando nenhum confere (C4).

Implementação em `plugins/productivity-tools/scripts/run-record.mjs`:

- `prep <repo> <payload>`: decodifica como `approve` (`:64-66`); exige `targetHead` e `gatesKey` strings não vazias (`gatesKey` só com letras, dígitos, `_` e `-`) e `baseline` objeto; grava o JSON em `run-record-prep-<gatesKey>.json` no diretório de `git -C <repo> rev-parse --path-format=absolute --git-common-dir`; sem commit e sem escrever em worktree.
- `baseline` (`:86`): antes do laço dos branches, lê esse arquivo e o imprime quando `targetHead` é o `rev-parse` do alvo e `gatesKey` confere; arquivo ausente, ilegível ou que não confere segue para a leitura atual.
- Atualizar o cabeçalho (`:2-6`), `USAGE` (`:13`) e o despacho (`:102-106`).

Commit: `feat(productivity-tools): run-record prep grava o baseline fora do histórico (E86)`.

### Tarefa 4: O workflow grava o baseline vigente e README registra a lacuna agy

Testes primeiro em `WF/flow.test.mjs`:

- com as revisões de spec e plano puladas, o prompt `E1:progress` começa por `Run first: node "<RR_PATH>" prep "` e não contém `approve`; o payload decodificado traz `targetHead` igual a `baseline.headSha`, o `gatesKey` dos gates e os gates do baseline;
- o prompt `E1:docs1` traz a linha `prep` com o `targetHead` e os gates do refresh pós-merge, e o veredito do registro não falha se o agente listar esse comando em `runs`.

Asserções existentes que mudam pela troca do ramo `Read-only.`: `flow.test.mjs:5386` (AC1 da retomada) e `:5434-5435` (E23, progress), que passam a exigir a linha `prep` e a ausência de `approve`. Em `:5429-5432`, `targetHead` e `headSha` esperados passam a ser os de `lastGood` no momento do prompt (o head relido depois de um registro, `roadmap-release.js:2231`, quando a simulação o devolver).

Implementação em `WF/roadmap-release.js`:

- `prepNow()`, junto de `baseTxt` (`:2117`): `{ targetHead: lastGood, gatesKey: GATES_KEY, baseline }`, com `baseline` igual a `pre.baseline` mais `headSha: lastGood` e `gates` tirados de `BASE`.
- `prepRun()`: `node "<pluginRootOf(A.trackerCli)>/scripts/run-record.mjs" prep "<REPO>" '<payload>'` (`REPO` em `:1943`), com a mesma codificação de `recordCmd` (`:1158`); reaproveitar a codificação em vez de repeti-la, se isso encurtar o arquivo. Sem guarda de `CMD_CAP`.
- `recAt` (`:2551`) passa a usar `prepNow()` no lugar do objeto literal, mantendo a condição de `MODE` e `pre.baseline` e o aviso de corte.
- Prompt de progresso (`:2935`): com as duas revisões puladas, `Run first: <prepRun()> (ignore a failure). Then, read-only:`; senão `recAt('spec,plan')`, como hoje.
- Prompt do docs stage (`:2414`), antes do item 1: linha `Run first: <prepRun()> (ignore a failure; leave it out of runs).`; o comando entra no conjunto filtrado de `runs` antes de `recordVerdict` (o mesmo filtro de `docsMaybe`), para não contar como comando além da lista (`:1077`).
- Nenhuma chamada de agente nova.

Documentação: na seção Open gaps de `plugins/productivity-tools/README.md` (`:85`), ao fim da lista, o item ``in agy, a delivery note that starts with `executor:` still turns off the reuse of spec and plan, the prep is not written by `run-record.mjs prep` nor follows the baseline after the merge, and the baseline shown to the agent has no capture log path (E86); this half of the pair was not ported (DEC-004).``

Fechamento do card: G2, G5 (confirma que nenhuma lib embutida mudou) e G10 (suíte inteira no container), além do tamanho final em LF.

Commit: `fix(productivity-tools): prep acompanha o baseline vigente na retomada (E86)`.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E86",
  "title": "Retomada sem retrabalho: baseline nomeado e nota que não apaga o reuso",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-8-0/",
  "constraints": [
    "Trabalhar somente no worktree da branch e86-paradas.",
    "Testes no container Linux por node tools/gate/linux-run.mjs (DEC-037, DEC-038).",
    "roadmap-release.js cresce no máximo 450 caracteres LF sobre 280534, ou seja, termina com no máximo 280984 (DEC-041); trava de 284500 (DEC-005).",
    "Nada sai do roadmap-release.js nem vai para lib embutida; coordinator.js não muda (DEC-023, DEC-042).",
    "Sem porte ao agy e sem rodar o CLI agy (DEC-004); nada pago.",
    "Não mudar a semântica de outPath e outSha, nem relaxar recordedBaseline e validMeasure.",
    "Nenhum teste apagado.",
    "Repositório público: sem caminho de perfil de usuário nem nome de outro projeto.",
    "Mensagens de commit sem a linha Claude-Session.",
    "Não editar a pasta do roadmap nas tarefas."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "Caminho do log no baseline mostrado ao agente",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/gates.test.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/merge.test.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/discovery-slices.test.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "gateFromCapture(def, g, expect) -> GateResult com log?: string",
        "resultTxt(r) -> texto com ', log <caminho>' quando r.log existe"
      ],
      "consumes": [],
      "covers": [
        "AC1",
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
          "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/skills/roadmap-release/workflow/*.test.mjs\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node -e \"const n=require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js','utf8').split('\\r\\n').join('\\n').length;console.log(n);process.exit(n<=280664?0:1)\"",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 2,
      "title": "Nota com alcance de executor mantém spec e plano",
      "deps": [
        1
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js",
          "plugins/productivity-tools/skills/roadmap-release/references/operator.md"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/discovery-slices.test.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "execNote: boolean (nota que começa por 'executor:')"
      ],
      "consumes": [],
      "covers": [
        "AC2",
        "C1",
        "C2"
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
          "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/skills/roadmap-release/workflow/*.test.mjs\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node -e \"const n=require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js','utf8').split('\\r\\n').join('\\n').length;console.log(n);process.exit(n<=280754?0:1)\"",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 3,
      "title": "Subcomando prep no run-record e leitura em baseline",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/scripts/run-record.mjs"
        ],
        "test": [
          "plugins/productivity-tools/scripts/run-record.test.mjs",
          "plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "run-record.mjs prep <repo> <payload> -> grava run-record-prep-<gatesKey>.json no diretório git comum; payload inválido sai 2",
        "run-record.mjs baseline <repo> <target> <gatesKey> <branch:dir>... -> prep do arquivo quando confere, senão o dos run.json, senão sai 1"
      ],
      "consumes": [],
      "covers": [
        "AC3",
        "C4",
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
          "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/scripts/run-record.test.mjs\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs\"",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 4,
      "title": "O workflow grava o baseline vigente e README registra a lacuna agy",
      "deps": [
        1,
        2,
        3
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js",
          "plugins/productivity-tools/README.md"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/discovery-slices.test.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "prepNow() -> { targetHead, gatesKey, baseline }",
        "prepRun() -> comando 'run-record.mjs prep' com o payload codificado"
      ],
      "consumes": [
        {
          "task": 3,
          "sig": "run-record.mjs prep <repo> <payload> -> grava run-record-prep-<gatesKey>.json no diretório git comum; payload inválido sai 2"
        },
        {
          "task": 1,
          "sig": "gateFromCapture(def, g, expect) -> GateResult com log?: string"
        }
      ],
      "covers": [
        "AC3"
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
          "cmd": "node -e \"const n=require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js','utf8').split('\\r\\n').join('\\n').length;console.log(n);process.exit(n<=280984?0:1)\"",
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
      "command": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/gates.test.mjs",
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
      "command": "node --test plugins/productivity-tools/scripts/run-record.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Como dividir e ordenar o trabalho?",
      "decision": "Quatro tarefas: log no baseline, prefixo da nota, subcomando prep no run-record e ligação no .js com a linha do README. As que tocam o .js ficam em série (1, 2, 4); a 3 é independente e precede a 4.",
      "basis": "Uma tarefa por critério, com o script antes de quem o chama, e poucas tarefas como pede o dono.",
      "alternative": "Uma tarefa única para o AC3, com script e .js juntos, e outra só para o README.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Que teto de tamanho cada tarefa confere?",
      "decision": "Tarefa 1 até 280664 e tarefa 2 até 280754 (orçamentos acumulados mais a margem de 30); tarefa 4 até 280984, o teto do card. O orçamento sem margem continua sendo o alvo de cada peça.",
      "basis": "A spec fixa orçamento por peça e margem comum; o único limite duro é o total de 450 da DEC-041.",
      "alternative": "Conferir cada tarefa contra o orçamento sem margem.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Como impedir que a linha prep do docs stage derrube o veredito do registro?",
      "decision": "O prompt manda deixar o comando fora de runs e o filtro que já trata docsMaybe também retira o comando prep antes de recordVerdict.",
      "basis": "O prompt pede em runs cada comando rodado e recordVerdict reprova comando além da lista (roadmap-release.js:1077).",
      "alternative": "Só a instrução no prompt, sem o filtro.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "O prep do docs stage, chaveado no head do merge, fica velho quando o próprio docs stage commita no alvo; mudar o ponto de gravação neste card?",
      "decision": "Não: seguir a R5 da spec. Se o alvo andar depois da gravação, a leitura seguinte não confere e o preflight mede de novo; a gravação no prompt de progresso de uma entrega seguinte usa o lastGood já atualizado pelo docs stage. A limitação deve ser considerada na revisão do card.",
      "basis": "A spec decide os dois pontos de gravação, proíbe relaxar a conferência do baseline lido e não admite chamada de agente nova; a falha só devolve o comportamento atual.",
      "alternative": "Gravar o prep depois do commit de docs, por uma chamada própria ou pelo agente do relatório.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Que validação o subcomando prep faz sobre gatesKey, que entra no nome do arquivo?",
      "decision": "Aceitar só letras, dígitos, sublinhado e hífen; fora disso sai 2 sem gravar, e baseline não procura o arquivo.",
      "basis": "O gatesKey do .js é um hash curto; a restrição impede escrita fora do diretório git comum.",
      "alternative": "Aceitar qualquer string não vazia.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
