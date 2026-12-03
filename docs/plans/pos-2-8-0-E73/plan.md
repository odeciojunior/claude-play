# Plano E73 -- Revisões e portão de onda do coordinator sem espera serial

Três tarefas: o plan-tool e a lib de estado (arquivos disjuntos, mesma onda) e depois o coordinator. Todo o trabalho acontece no worktree do card. Os caminhos abaixo são relativos à raiz do repositório; `PT` abrevia `plugins/productivity-tools` e `PC` abrevia `plugins/productivity-tools/skills/plan-coordinator`.

Medida de partida: `PC/workflow/coordinator.js` tem 87.459 caracteres LF. O teto do card é 120.000 (`size.test.mjs`), mas `flow.test.mjs` tem um teto mais apertado, de 90.000. Sobram cerca de 2.500 caracteres para a cópia embutida e para o laço.

Nomes novos de teste levam o prefixo `E73`. Em cada tarefa: escrever o teste, ver falhar, implementar, ver passar.

## Tarefas

### Tarefa 1: plan-tool aceita waveTest e o resumo só mostra revisão com portão

Testes em `PT/scripts/plan-tool.test.mjs`:

- AC2: tarefa com `gate` falso sai de `summarizePlan` com `reviewTier` `null` e a tabela de `formatPlanSummary` mostra `-`; tarefa com portão mantém o `reviewTier` do roteamento. Ajustar a linha esperada da tabela e o que mais o teste atual do resumo exigir.
- C5: `waveTest` sem `{files}`, vazio ou que não é string é erro do `check`.
- `waveTest` válido não gera `field-unknown`, aparece no plano de `emitPlan` e no de `leanEmit`; sem a chave, o plano enxuto não a tem (o digest de plano antigo não muda).

Mudança em `PT/scripts/plan-tool.mjs`:

- `waveTest` entra em `TOP`; no `check`, chave presente que não seja string contendo `{files}` é erro `field-type` com referência `waveTest`.
- `leanEmit` copia `waveTest` só quando o plano a declara.
- `summarizePlan` devolve `reviewTier: null` quando `routeOf(data, t).gate` é falso; `formatPlanSummary` escreve `-` nesse caso. `reviewLabel`, `waveLine` e `buildBriefs` não mudam.

Commit da tarefa: `feat(productivity-tools): E73 plan-tool aceita waveTest`.

### Tarefa 2: Lib de estado devolve todas as revisões devidas e grava a suíte da onda

Testes em `PC/scripts/progress.test.mjs`:

- AC1: estado com dois passos `review-owed`; `nextAction` devolve `{ action: 'review', step, steps, reviewTier: 'opus' }`, com `steps` em ordem de `n` e `step` igual ao primeiro.
- `initState`: `run.waveTest` recebe `plan.waveTest` ou `null`; cada item de `waves` ganha `tests`, a união sem repetição dos `files.test` das tarefas da onda (lista vazia quando não há).
- Ajustar os `deepEqual` existentes da ação `review` para incluir `steps`.

Mudança em `PT/lib/progress-state.mjs` (`nextAction` e `initState`), sem import novo (fonte pura). Atualizar em `PC/references/state.md` as linhas de `run` (campo `waveTest`), de `waves` (`{n, tasks[], tests[]}`; estado da 2.8.0 não tem os campos) a ação `review` em "Next action" (`step` e `steps`). No mesmo arquivo, descrever `waveTest` (chave opcional de topo do plan/1, comando com `{files}`), quando o portão do coordinator usa a suíte da onda ou o comando inteiro (regras da tarefa 3) e o tamanho mínimo de 16 caracteres do `runToken`.

Regerar a cópia embutida com `node plugins/productivity-tools/scripts/embed.mjs plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js` e conferir com `--check` nos 4 alvos de `.claude/rules/workflows-and-lib.md`.

Commit da tarefa: `feat(productivity-tools): E73 lib devolve as revisões da onda`.

### Tarefa 3: Coordinator revisa em paralelo e roda a suíte da onda

Testes em `PC/workflow/gate.test.mjs` (por `loadPure`):

- AC3: com `run.waveTest` e `waves[].tests`, onda intermediária devolve `waveTest` com `{files}` trocado pelos arquivos citados com `shq` e separados por espaço; a última onda devolve o comando inteiro.
- AC4 e C3: sem `run.waveTest` (ou estado sem os campos), toda onda devolve o comando inteiro.
- C2: onda intermediária sem arquivo de teste devolve o comando inteiro.
- Retrabalho: onda anterior a um passo já `gated` devolve o comando inteiro. Comando inteiro `none` devolve `none`.
- C1: `validateArgs` recusa `runToken` de 3 caracteres e o erro cita `progress.mjs token`. Os tokens curtos já usados no arquivo (`'abc'`, `'c'`) passam a ter 16 caracteres ou mais.

Testes em `PC/workflow/flow.test.mjs`, sobre a fixture `two-waves` com o texto do plano alterado no próprio teste:

- AC5: dar à T1 o mesmo `score` da T2 para a onda 1 ter dois passos com portão; as duas chamadas ao revisor têm o mesmo `par` não nulo e as duas veem os dois passos `review-owed` no `snap`.
- C4: uma revisão volta vazia (valor falso que não seja descartado pelo `||` do simulador, por exemplo uma string) e a outra com pass; o pass é gravado, a perdida é relançada na volta seguinte e o resultado é `done`.
- Duas revisões com defeito: as duas correções caem num mesmo `parallel()`, depois das duas revisões.
- AC3 na ligação: plano com `waveTest`; o runner do portão da onda 1 leva os arquivos de teste da onda e o da onda 2 leva o comando inteiro.

Mudança em `PC/workflow/coordinator.js`:

- `case 'review'`: um só `parallel()` com um task-reviewer por passo de `act.steps` (labels, prompt, modelo e effort de hoje). Depois que todos voltam, enfileirar os vereditos em ordem de `n`, com a regra atual para `lost`, `pass` e `defects`. Se algum passo chegar a 3 perdas, enfileirar antes todos os vereditos, depois um `block` com a pergunta de hoje e parar sem correções. Senão, os passos com defeito que voltaram a `launched` fazem um `flush('review')`, são corrigidos juntos num segundo `parallel()` de `implStep`, passam por `recordReports` e por um `flush('fix')`.
- Função pura `waveGateCmd(state, wave, full)` entre os marcadores `// <pure>`. Devolve `full` quando: `full` é `none`; não há `state.run.waveTest`; `wave` é a maior de `state.waves`; a onda não tem `tests`; ou algum passo de onda posterior já está `gated`. Nos outros casos devolve `waveTest` com todas as ocorrências de `{files}` trocadas, sem interpretar `$` no nome do arquivo.
- `runTest(label, cmd)` passa a receber o comando; a linha de base usa `testCmd()` e o `case 'wave-gate'` usa `waveGateCmd(S, act.wave, testCmd())`, pulando o teste quando o resultado é `none`. O caminho de falha (`wave-gate fail`, `block`, pergunta) não muda.
- `validateArgs` recusa `runToken` com menos de 16 caracteres, pedindo o token de `progress.mjs token`.

Documentação: em `PT/README.md`, uma linha na seção Open gaps: o `coordinator-agy.py` ainda revisa em série, roda o comando inteiro em toda onda e não exige o tamanho mínimo do token.

Fechamento: `coordinator.js` com 90.000 caracteres LF ou menos, `embed.mjs --check` e o gate do card. No relatório final, informar o tamanho medido e que o caminho medido do roadmap-release não muda (`roadmap-release.js` intocado; plano sem `waveTest` emite o mesmo conteúdo), para o orquestrador registrar no log.

Commit da tarefa: `feat(productivity-tools): E73 revisões em paralelo e suíte por onda`.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E73",
  "title": "Revisões e portão de onda do coordinator sem espera serial",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-8-0/",
  "constraints": [
    "Trabalhar só no worktree do card E73.",
    "coordinator.js termina com 90.000 caracteres LF ou menos (flow.test.mjs); o teto do card é 120.000 (size.test.mjs).",
    "Depois de editar lib/, regerar com embed.mjs e conferir com embed.mjs --check; não editar a cópia embutida à mão.",
    "Não rodar a suíte inteira no Windows; o gate do card é node tools/gate/linux-run.mjs.",
    "Nada de porte agy (DEC-004): coordinator-agy.py não muda.",
    "roadmap-release.js, tier de revisão, commit-step.mjs e tools/gate ficam fora.",
    "Nenhum veredito é gravado antes de todas as revisões da onda voltarem.",
    "Repositório público: nenhum caminho de perfil de usuário em arquivo.",
    "Sem bump de versão na branch do card.",
    "Não editar a pasta do roadmap."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "plan-tool aceita waveTest e o resumo só mostra revisão com portão",
      "deps": [],
      "files": {
        "create": [],
        "modify": ["plugins/productivity-tools/scripts/plan-tool.mjs"],
        "test": ["plugins/productivity-tools/scripts/plan-tool.test.mjs"]
      },
      "writes": [],
      "score": { "ambiguity": 0, "reasoning": 1, "blast": 1, "verifiability": 0 },
      "produces": ["plan/1 waveTest?: string com {files}"],
      "consumes": [],
      "covers": ["AC2", "C5"],
      "testFirst": true,
      "checks": [
        { "cmd": "node --test plugins/productivity-tools/scripts/plan-tool.test.mjs", "expect": "exit 0" }
      ],
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false
    },
    {
      "n": 2,
      "title": "Lib de estado devolve todas as revisões devidas e grava a suíte da onda",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/lib/progress-state.mjs",
          "plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js",
          "plugins/productivity-tools/skills/plan-coordinator/references/state.md"
        ],
        "test": ["plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs"]
      },
      "writes": [],
      "score": { "ambiguity": 0, "reasoning": 1, "blast": 1, "verifiability": 0 },
      "produces": [
        "nextAction(state) -> { action: 'review', step, steps, reviewTier: 'opus' }",
        "initState -> run.waveTest: string|null; waves[].tests: string[]"
      ],
      "consumes": [],
      "covers": ["AC1"],
      "testFirst": true,
      "checks": [
        { "cmd": "node --test plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs", "expect": "exit 0" },
        { "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js", "expect": "exit 0" }
      ],
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false
    },
    {
      "n": 3,
      "title": "Coordinator revisa em paralelo e roda a suíte da onda",
      "deps": [1, 2],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js",
          "plugins/productivity-tools/README.md"
        ],
        "test": [
          "plugins/productivity-tools/skills/plan-coordinator/workflow/gate.test.mjs",
          "plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs"
        ]
      },
      "writes": [],
      "score": { "ambiguity": 1, "reasoning": 2, "blast": 1, "verifiability": 1 },
      "produces": ["waveGateCmd(state, wave, full) -> string"],
      "consumes": [
        { "task": 1, "sig": "plan/1 waveTest?: string com {files}" },
        { "task": 2, "sig": "nextAction(state) -> { action: 'review', step, steps, reviewTier: 'opus' }" },
        { "task": 2, "sig": "initState -> run.waveTest: string|null; waves[].tests: string[]" }
      ],
      "covers": ["AC3", "AC4", "AC5", "C1", "C2", "C3", "C4"],
      "testFirst": true,
      "checks": [
        { "cmd": "node --test plugins/productivity-tools/skills/plan-coordinator/workflow/gate.test.mjs plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs plugins/productivity-tools/skills/plan-coordinator/workflow/slices.test.mjs plugins/productivity-tools/skills/plan-coordinator/workflow/size.test.mjs", "expect": "exit 0" },
        { "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js", "expect": "exit 0" },
        { "cmd": "node tools/gate/linux-run.mjs", "expect": "exit 0" }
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
      "command": "node --test plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/scripts/plan-tool.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC3",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/plan-coordinator/workflow/gate.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC4",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/plan-coordinator/workflow/gate.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC5",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Como dividir o trabalho em no máximo três tarefas?",
      "decision": "plan-tool e lib de estado em tarefas paralelas; coordinator, testes de fluxo e documentação na terceira.",
      "basis": "O dono pediu plano enxuto; a spec pede lib e embed antes do coordinator.js, e as duas primeiras não compartilham arquivo.",
      "alternative": "Uma tarefa por critério de aceite.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Qual a assinatura de waveGateCmd, se a função é pura e o comando inteiro depende dos argumentos do lançamento?",
      "decision": "waveGateCmd(state, wave, full), com full igual a testCmd(); quando full é none, devolve none.",
      "basis": "testCmd lê S e os argumentos, fora do trecho puro carregado por loadPure; sem comando inteiro não há linha de base medida para comparar a suíte da onda.",
      "alternative": "Gravar o comando inteiro no estado antes do portão.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "O que roda no portão quando uma onda anterior é refeita depois que uma onda posterior já passou pelo portão?",
      "decision": "O comando inteiro, quando algum passo de onda posterior já está gated.",
      "basis": "Uma correção pedida pela revisão final ou um passo liberado depois não volta ao portão da última onda; sem essa regra o comando inteiro não rodaria sobre o código final. Complementa o R3 da spec.",
      "alternative": "Seguir só a regra da última onda.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Se uma revisão do lote chega à terceira perda, o que acontece com os outros vereditos?",
      "decision": "Todos os vereditos são enfileirados, depois o block, e o run para sem lançar correções.",
      "basis": "Os vereditos já voltaram e não devem ser pagos de novo; um passo com defeito fica launched e segue o caminho de hoje na retomada.",
      "alternative": "Parar na primeira terceira perda e descartar os vereditos seguintes.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Quem registra no log que o caminho medido do roadmap-release não muda?",
      "decision": "A tarefa 3 informa isso no relatório; quem integra o card grava no log do roadmap.",
      "basis": "O executor não edita a pasta do roadmap.",
      "alternative": "A tarefa 3 editar o log.md.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
