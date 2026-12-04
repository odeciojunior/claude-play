# Plano E103 -- Remover o porte agy do plugin

Spec: `docs/plans/pos-2-10-4-E103/spec.md` (critérios AC1 a AC5, bordas C1 a C5, rulings R1 a R7 e `removedTests`). Três entradas de `removedTests` levam gate G8 (R7 da spec).

## Execução

Modo Agent, sem `roadmap-release` nem `plan-coordinator`: uma worktree própria criada a partir de `release/pos-2.10.4`, implementadores sonnet, tarefas seriais na ordem 1 a 5 e um commit por tarefa (1 a 4; a 5 não commita). Gates de integração em `docs/plans/pos-2-10-4-pre-merge-gates.json`. A spec e este plano precisam estar visíveis na worktree (commitados na base ou lidos por caminho absoluto).

Regras de todas as tarefas:

- Nunca rodar o CLI `agy`.
- Não tocar `roadmap-release.js`, `coordinator.js`, nenhuma lib em `plugins/productivity-tools/lib/` além de apagar `agy-routing.mjs`, o `embed.mjs`, o `lint-plugin.mjs`, o `tools/gate/Dockerfile`, o `progress.mjs`, o `CLAUDE.md` da raiz, os links `AGENTS.md`, `docs/plans/productivity-tools-agy/` nem o histórico.
- Não renomear teste que só cita agy no nome, em comentário ou em dado (spec R5).
- Não mudar versão (`plugin.json` e tabela do `README.md` da raiz).
- Remoção de teste só das entradas de `removedTests` do bloco de dados.
- Os números de linha citados são os da base; localizar pelo texto se uma tarefa anterior os tiver deslocado.

## Tarefas

### Tarefa 1: Preflight sem discover --page e sem isAutomatic

Arquivos em `plugins/productivity-tools/skills/roadmap-release/scripts/`.

Teste primeiro, em `preflight.test.mjs`:

- `E103: discover --page is refused as a bad argument with exit 2` (borda C1): sobre `discRepo()`, `--page 0` sai com 2, `tool` igual a `release-discovery` e `error` casando `bad argument: --page`.
- `E103: the declared text agy is stored like any other` (R6, borda C3): no molde de `preflight.test.mjs:1982-1990`, com `declCase()`, declarar `agy` grava o arquivo e uma execução seguinte sem a flag o devolve como `stored`.

Ver os dois falharem. Depois, em `preflight.mjs`:

- apagar `:899-917` (comentário, `DISCOVERY_PAGE_CHARS`, `discoveryPages`) e a linha em branco `:918`; a `:897` é o fecho de `runPreflight` e fica;
- `:919` e `:923`: o comentário e o `usage` terminam em `[--slice <k>]`;
- `:926`: tirar `page` do regex; `:930`: apagar a recusa de `--slice` com `--page`;
- `:947-953`: no lugar do ramo de páginas, `discoverRoadmap(opts)` dentro do mesmo `try`/`catch` (saída 1 com `{ tool, error }`) e o envelope `{ tool, nonce, digest, data }` com o digest calculado como hoje (R1, borda C2). O ramo `--slice` (`:931-946`) não muda;
- apagar `:361-362` (comentário e `isAutomatic`); em `:404` a condição fica `typeof text !== 'string' || text.trim() === ''`; em `:449-454` o `if (!isAutomatic(...))` some e o bloco interno passa a rodar sempre.

Em `preflight.test.mjs`, remover só: `discoveryPages` e `DISCOVERY_PAGE_CHARS` do import (`:11`); o comentário e `BASH_INLINE_SAFE` (`:1124-1125`, usada só pelos testes que saem); os testes de `:1126`, `:1144`, `:1220` e `:1982-1990`; os itens `'agy'` e `' AGY '` da lista de `:1882`. Os testes `E10 AC1` (`:1088-1122`) ficam sem edição.

Commit: `refactor(productivity-tools): E103 T1 preflight sem discover --page e isAutomatic`.

### Tarefa 2: Apagar o código do porte agy

Teste primeiro, em `plugins/productivity-tools/scripts/independence.test.mjs`: teste `E103: no file name under plugins/ or .agents/ contains agy`, no molde do E13 (`:288-301`), declarado depois de `const REPO` (`:304`), com um percorredor recursivo a partir de `REPO` (ou `filesUnder('../..')`, `:32-40`) e `existsSync` para `.agents/`: percorre `plugins/` inteiro e `.agents/` quando existir (pasta ausente conta como vazia, borda C4) e falha listando cada caminho cujo nome de arquivo casa `/agy/i`. Ver falhar.

Depois:

- `git rm` dos 15 arquivos listados em `files` desta tarefa (os de `plugins/` com agy no nome) e de `.agents/skills.json`; a pasta `.agents/` some junto. Apagar também sobras não rastreadas, se houver (por exemplo `__pycache__`);
- em `independence.test.mjs:303-314`, remover o teste `T11: .agents/skills.json registers the skills dir for agy discovery` e ajustar o comentário de `:303`; o segundo T11 (`:316-322`) fica. `const REPO` não sai junto com o teste removido, porque o segundo T11 a usa. Tirar imports que fiquem sem uso;
- em `plugins/productivity-tools/scripts/plan-tool.test.mjs`, remover o import de `:71`, `AGY_EXPECTED` (`:73-83`), o laço `AC1: agy route row` (`:85-95`), `agy helpers` (`:97`) e `agy-routing is pure` (`:113-116`). Nada mais muda no arquivo.

As menções em prosa e na regra do repositório saem nas tarefas 3 e 4.

Commit: `chore(productivity-tools): E103 T2 apaga o porte agy e .agents/skills.json`.

### Tarefa 3: Tirar as menções ao agy do plugin

Teste primeiro, em `independence.test.mjs`: teste `E103: no non-test file of the plugin mentions agy, antigravity or run_workflow outside the README note` (borda C5): percorre `plugins/productivity-tools`, pula os `.test.mjs`, falha listando `caminho:linha` para cada linha que casa `/agy|antigravity|run_workflow/i`. Única exceção: as linhas da seção `## Antigravity` do `README.md` do plugin (do título até o próximo `## `); o teste afirma também que essa seção existe e tem exatamente duas linhas de texto não vazias além do título (R2). Ver falhar.

Antes de editar, medir os bytes LF de `skills/plan-coordinator/SKILL.md`; medir de novo no fim e registrar os dois valores e a diferença na nota de entrega.

Edições, caminhos relativos a `plugins/productivity-tools/`:

- `README.md:78-108`: a seção inteira vira o título `## Antigravity` e estas duas linhas: `The Antigravity (agy) port of this plugin was removed in 2.11.0.` e ``The last version with it is 2.10.4, tag `productivity-tools--v2.10.4`.``
- `skills/plan-coordinator/SKILL.md:13`: a guarda vira ``**Requires the `Workflow` tool:** without it, stop before any command below, say that this skill needs the Claude Code `Workflow` tool and ask nothing.`` O parágrafo de `:31` sai; em `:35` sai o parêntese sobre Antigravity.
- `skills/plan-coordinator/references/routing.md:54-63`: a seção 6 sai inteira.
- `skills/plan-coordinator/references/delegation-protocol.md:33`: sai a oração sobre `agyRequestedBy`; a frase sobre `runToken`, `authorizeExternal` e `answers` fica.
- `skills/roadmap-release/SKILL.md`: `:17` sai o parêntese final; `:25` sai o parêntese do `run_command`; `:29` a guarda do começo do passo 1 vira ``Without the `Workflow` tool, stop before any command, say that this skill needs the Claude Code `Workflow` tool and ask nothing.`` (R3), e o resto do passo fica; `:30` sai o período inteiro do `--declare-permissions "agy"`, de "Only when the `Workflow` tool is absent, `run_workflow` exists" até "in `dry-run`).", saem também o trecho "(or automatically as ... on Antigravity as above)", e "A declared text other than `agy` is stored" vira "A declared text is stored"; `:46` sai a oração do `run_workflow`, mantendo as frases vizinhas sobre negação; `:51` sai a oração do `agyRequestedBy`.
- `skills/roadmap-release/references/config.md:65`: sai "The text `agy` is never stored.".
- `skills/roadmap-release/references/operator.md:79`: sai "(except `agy`)".
- `skills/roadmap-planner/SKILL.md:93` e `:139`: saem "(agy: `flash`)" e "(agy: `pro`)".
- `skills/roadmap-tracker/references/events/07-new-source.md:5`: sai "(agy: `flash`)".
- `skills/deep-researcher/SKILL.md:15`: sai o parêntese do `search_web`.
- `scripts/fixtures/slice-prose/progress-at-fail.json:173` e `:176`: sai só " (agy)" das duas strings, com Edit, sem reformatar o arquivo.
- `skills/roadmap-release/workflow/flow.test.mjs:5636`: sai só o `assert` sobre o README (e a constante `readme` da linha anterior, sem outro uso nesse teste); o teste `E86 AC3` fica com as demais asserções.
- `skills/roadmap-release/workflow/docs.test.mjs:209-215`: remover o teste `E94: the README keeps open only the parity checklist gap of the plan coordinator`.

Commit: `docs(productivity-tools): E103 T3 tira os ramos de Antigravity dos skills`.

Depois deste commit, o orquestrador faz o teste de comportamento do AC5 (`.claude/rules/skills.md`): um subagent segue cada um dos dois `SKILL.md` de workflow ao pé da letra sem a ferramenta `Workflow`, sobre um plano e um roadmap reais de `docs/plans/`, grava a saída com cada ambiguidade num diretório temporário fora do repositório, e um revisor opus só leitura confere que ele parou sem lançar nada, sem preflight, sem `progress.mjs select` e sem perguntar. Achado do revisor volta como correção desta tarefa.

### Tarefa 4: Regra do repositório sem o checklist de paridade

Teste primeiro, em `plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs`: no lugar do teste `E94: the delivery checklist of roadmap-release.js checks the parity with the .py workflow` (`:200-207`), o teste `E103: the workflow rule has no delivery checklist or agy mention and cites both size budgets`, que lê a regra pelo mesmo caminho de `:202` e afirma: não contém `Delivery checklist: roadmap-release.js`, não casa `/agy|antigravity/i`, contém `286,500` e `91,000`. Ver falhar.

Depois, em `.claude/rules/workflows-and-lib.md`:

- `:10`: sai o item `agy-routing.mjs` da lista, com o parêntese;
- `:11`: sai o item "agy bridge";
- `:14`: o item de tetos passa a citar também os orçamentos cobrados: `roadmap-release.js` até `286,500` caracteres LF (`skills/roadmap-release/workflow/discovery-slices.test.mjs:122-125`) e `coordinator.js` até `91,000` (`skills/plan-coordinator/workflow/flow.test.mjs:856-858`), mantendo os tetos duros de `300,000` e `120,000` de `size.test.mjs`;
- `:18-24`: sai a seção "Delivery checklist: roadmap-release.js" inteira.

Commit: `docs(rules): E103 T4 regra dos workflows sem agy`.

### Tarefa 5: Verificação final da branch

Não altera arquivo e não commita. Rodar os `checks` um a um: AC1 a AC4, os gates G2 a G7 e o `pre-merge.mjs gates` do modo Agent (seção "Agent mode and the integration queue" de `skills/roadmap-release/references/operator.md`).

O `pre-merge.mjs check` completo exige o par vermelho e verde das tarefas test-first, o pacote de revisão e todos os gates capturados sob o nonce impresso por `gates`, por isso não cabe nos `checks` desta tarefa sem commit: ele é do orquestrador. Esta tarefa roda o `test-extract removed` contra a saída capturada do G7: capturar com `node plugins/productivity-tools/scripts/capture.mjs run --nonce <nonce> --task E103-gate-G7 --cwd <wt> --tests --brief --bash 'node tools/gate/linux-run.mjs'` e depois `node plugins/productivity-tools/scripts/test-extract.mjs removed --nonce <nonce> --spec <spec.md> --plan <plan.md> --base release/pos-2.10.4 --cwd <wt> --output <caminho da captura> --sha <sha256 da captura> --gate G7 --single-tests-gate`, onde nonce, caminho e sha256 são os impressos pelos comandos anteriores. Exigir `unverified` vazio, `unverifiedCut` 0 e `verified` maior que 0; as três entradas G8 não são conferidas aqui (R7).

Se o G7 cair só em `tools/gate/linux-run.test.mjs` (a asserção `/999/` de `:262`, que também casa com um `duration_ms`), rodar o G7 de novo uma vez, sem tratar como defeito do E103.

O AC3 depende da leitura do diff pelo revisor: anexar ao relatório a saída inteira do `git diff -U0` de `preflight.test.mjs` contra a tag. Conferir ainda:

- nesse diff, as únicas remoções são casos de `--page` e de `isAutomatic` (AC3);
- os testes removidos na branch são os de `removedTests`, e a queda de contagem no G7 se explica por eles;
- `CLAUDE.md` da raiz, versões e `docs/plans/productivity-tools-agy/` sem mudança.

Fica com o orquestrador, fora desta tarefa: G8 no Windows no SHA candidato, com a duração no log; regravar no log as linhas de base de G1, G2, G7 e G8; antes do commit final, `/marketplace-tools:validate-plugin` conforme `.claude/rules/skills.md`.

## Nota ao orquestrador

Antes do merge, rodar a fila do modo Agent com `pre-merge.mjs gates` e `pre-merge.mjs check` sobre `docs/plans/pos-2-10-4-pre-merge-gates.json`, exigindo saída 0 e nenhuma pendência de integridade em `missing`. Se o G7 cair só em `tools/gate/linux-run.test.mjs` (asserção `/999/` que casa com `duration_ms`), rodar o G7 de novo uma vez, sem tratar como defeito do E103.

### Conferência antes do merge (R7)

Registrar no log do roadmap o resultado de cada item, para `coordinator-agy-capture-guards.test.mjs`, `roadmap-release-agy-guard.test.mjs` e `roadmap-release-agy-plan.test.mjs`:

1. nos três arquivos, `git show <base>:<arquivo>` funciona e `git cat-file -e HEAD:<arquivo>` falha; `deletedTests` lista os três;
2. `git grep -n pyTest -- plugins/` sai vazio e as fixtures `coordinator-agy-harness.mjs` e `release-agy-harness.mjs` não existem;
3. cada `name` das três entradas G8 aparece uma vez na base como `pyTest('<name>'` e não aparece nas saídas do G7 e do G8;
4. o `pre-merge` passa com `integrity.verified` maior que 0, sem `unverified`;
5. a queda na contagem de testes do G7 e do G8 bate com os nove arquivos apagados (somada às demais entradas de `removedTests` e descontados os testes novos).

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E103",
  "title": "Remover o porte agy do plugin",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-10-4/",
  "constraints": [
    "Nunca rodar o CLI agy.",
    "roadmap-release.js, coordinator.js e as libs embutidas neles ficam idênticos byte a byte à tag productivity-tools--v2.10.4.",
    "Não mudar versão, o CLAUDE.md da raiz, os links AGENTS.md, docs/plans/productivity-tools-agy/ nem o histórico.",
    "Não renomear teste que só cita agy no nome, em comentário ou em dado.",
    "Não editar a pasta do roadmap.",
    "Uma worktree própria a partir de release/pos-2.10.4, tarefas seriais, um commit por tarefa que altera arquivo."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "Preflight sem discover --page e sem isAutomatic",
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
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": ["AC3", "C1", "C2", "C3"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 0, "reasoning": 1, "blast": 1, "verifiability": 0 },
      "checks": [
        { "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs", "expect": "exit 0" },
        { "cmd": "node --test \"plugins/**/*.test.mjs\" \".claude/hooks/*.test.mjs\" \"tools/**/*.test.mjs\"", "expect": "exit 0" }
      ]
    },
    {
      "n": 2,
      "title": "Apagar o código do porte agy",
      "deps": [1],
      "files": {
        "create": [],
        "modify": [
          ".agents/skills.json",
          "plugins/productivity-tools/lib/agy-routing.mjs",
          "plugins/productivity-tools/scripts/agy-bridge.py",
          "plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator-agy.py",
          "plugins/productivity-tools/skills/plan-coordinator/workflow/fixtures/coordinator-agy-harness.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.py",
          "plugins/productivity-tools/skills/roadmap-release/workflow/fixtures/release-agy-harness.mjs"
        ],
        "test": [
          "plugins/productivity-tools/scripts/independence.test.mjs",
          "plugins/productivity-tools/scripts/plan-tool.test.mjs",
          "plugins/productivity-tools/scripts/agy-bridge.test.mjs",
          "plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator-agy-capture-guards.test.mjs",
          "plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator-agy-flow-package.test.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy-contract.test.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy-evidence.test.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy-guard.test.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy-merge.test.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy-plan.test.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy-run.test.mjs"
        ]
      },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": ["AC1", "AC4", "C4"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 0, "reasoning": 1, "blast": 1, "verifiability": 0 },
      "checks": [
        { "cmd": "node --test plugins/productivity-tools/scripts/independence.test.mjs plugins/productivity-tools/scripts/plan-tool.test.mjs", "expect": "exit 0" },
        { "cmd": "test ! -e .agents/skills.json && test -d docs/plans/productivity-tools-agy", "expect": "exit 0" },
        { "cmd": "node --test \"plugins/**/*.test.mjs\" \".claude/hooks/*.test.mjs\" \"tools/**/*.test.mjs\"", "expect": "exit 0" }
      ]
    },
    {
      "n": 3,
      "title": "Tirar as menções ao agy do plugin",
      "deps": [2],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/README.md",
          "plugins/productivity-tools/skills/plan-coordinator/SKILL.md",
          "plugins/productivity-tools/skills/plan-coordinator/references/routing.md",
          "plugins/productivity-tools/skills/plan-coordinator/references/delegation-protocol.md",
          "plugins/productivity-tools/skills/roadmap-release/SKILL.md",
          "plugins/productivity-tools/skills/roadmap-release/references/config.md",
          "plugins/productivity-tools/skills/roadmap-release/references/operator.md",
          "plugins/productivity-tools/skills/roadmap-planner/SKILL.md",
          "plugins/productivity-tools/skills/roadmap-tracker/references/events/07-new-source.md",
          "plugins/productivity-tools/skills/deep-researcher/SKILL.md",
          "plugins/productivity-tools/scripts/fixtures/slice-prose/progress-at-fail.json"
        ],
        "test": [
          "plugins/productivity-tools/scripts/independence.test.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs"
        ]
      },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": ["AC1", "AC5", "C5"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 1, "reasoning": 1, "blast": 1, "verifiability": 1 },
      "checks": [
        { "cmd": "node --test plugins/productivity-tools/scripts/independence.test.mjs plugins/productivity-tools/scripts/slice-prose.test.mjs plugins/productivity-tools/scripts/prose-budget.test.mjs", "expect": "exit 0" },
        { "cmd": "node --test plugins/productivity-tools/skills/plan-coordinator/scripts/prose-budget.test.mjs plugins/productivity-tools/skills/roadmap-planner/scripts/prose-budget.test.mjs", "expect": "exit 0" },
        { "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs", "expect": "exit 0" },
        { "cmd": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools", "expect": "exit 0" },
        { "cmd": "node --test \"plugins/**/*.test.mjs\" \".claude/hooks/*.test.mjs\" \"tools/**/*.test.mjs\"", "expect": "exit 0" }
      ]
    },
    {
      "n": 4,
      "title": "Regra do repositório sem o checklist de paridade",
      "deps": [3],
      "files": {
        "create": [],
        "modify": [
          ".claude/rules/workflows-and-lib.md"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs"
        ]
      },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": ["AC1"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 0, "reasoning": 0, "blast": 0, "verifiability": 0 },
      "checks": [
        { "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs", "expect": "exit 0" },
        { "cmd": "node --test \"plugins/**/*.test.mjs\" \".claude/hooks/*.test.mjs\" \"tools/**/*.test.mjs\"", "expect": "exit 0" }
      ]
    },
    {
      "n": 5,
      "title": "Verificação final da branch",
      "deps": [4],
      "files": {
        "create": [],
        "modify": [],
        "test": []
      },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": ["AC1", "AC2", "AC3", "AC4"],
      "testFirst": { "exempt": "verificação: só roda gates e comparações, sem mudar código" },
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": true,
      "score": { "ambiguity": 0, "reasoning": 0, "blast": 0, "verifiability": 0 },
      "checks": [
        { "cmd": "node --test plugins/productivity-tools/scripts/independence.test.mjs", "expect": "exit 0" },
        { "cmd": "git diff --exit-code productivity-tools--v2.10.4 -- plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js", "expect": "exit 0" },
        { "cmd": "git diff -U0 productivity-tools--v2.10.4 -- plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs", "expect": "exit 0" },
        { "cmd": "node plugins/productivity-tools/scripts/pre-merge.mjs gates --repo . --base release/pos-2.10.4 --card E103 --gates docs/plans/pos-2-10-4-pre-merge-gates.json", "expect": "exit 0" },
        { "cmd": "test ! -e .agents/skills.json && test -d docs/plans/productivity-tools-agy", "expect": "exit 0" },
        { "cmd": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools", "expect": "exit 0" },
        { "cmd": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/marketplace-tools", "expect": "exit 0" },
        { "cmd": "claude plugin validate .", "expect": "exit 0" },
        { "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js", "expect": "exit 0" },
        { "cmd": "claude plugin validate plugins/productivity-tools", "expect": "exit 0" },
        { "cmd": "node tools/gate/linux-run.mjs", "expect": "exit 0" }
      ]
    }
  ],
  "evidence": [
    { "ac": "AC1", "kind": "test", "command": "node --test plugins/productivity-tools/scripts/independence.test.mjs", "external": false, "externalDedupe": null, "blq": null },
    { "ac": "AC2", "kind": "test", "command": "git diff --exit-code productivity-tools--v2.10.4 -- plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js && node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js", "external": false, "externalDedupe": null, "blq": null },
    { "ac": "AC3", "kind": "test", "command": "node --test plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs && git diff productivity-tools--v2.10.4 -- plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs", "external": false, "externalDedupe": null, "blq": null },
    { "ac": "AC4", "kind": "test", "command": "test ! -e .agents/skills.json && test -d docs/plans/productivity-tools-agy", "external": false, "externalDedupe": null, "blq": null },
    { "ac": "AC5", "kind": "human", "command": null, "external": false, "externalDedupe": null, "blq": null }
  ],
  "removedTests": [
    { "file": "plugins/productivity-tools/scripts/agy-bridge.test.mjs", "name": "AC7: agy-bridge.py exists, is stdlib only and never uses a shell string", "why": "Arquivo apagado inteiro: testa a ponte do porte agy, que sai (DEC-002).", "gate": "G7" },
    { "file": "plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator-agy-capture-guards.test.mjs", "name": "E63 AC1 capture: the implementer gets the brief CAPTURE line and the task reviewer sees path and sha256 of the real line", "why": "Arquivo apagado inteiro: testa o coordinator-agy.py, que sai (DEC-002). Testes declarados por pyTest, que o test-extract não confere; conferência manual do orquestrador (R7).", "gate": "G8" },
    { "file": "plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator-agy-flow-package.test.mjs", "name": "AC4: coordinator-agy.py exists, never uses a shell string, cmd.exe or a script-runner and keeps only Claude tiers", "why": "Arquivo apagado inteiro: testa o coordinator-agy.py, que sai (DEC-002).", "gate": "G7" },
    { "file": "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy-contract.test.mjs", "name": "T5 static: subprocesses only through the bridge, the ladder through call_lib, nothing of the shell", "why": "Arquivo apagado inteiro: testa o roadmap-release-agy.py, que sai (DEC-002).", "gate": "G7" },
    { "file": "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy-evidence.test.mjs", "name": "E63 AC5 DEC-019: spec, plan and gates are read by subprocess, nothing asks for the tail of a capture and a capture.mjs slice needs a --sha cut to 12", "why": "Arquivo apagado inteiro: testa o roadmap-release-agy.py, que sai (DEC-002).", "gate": "G7" },
    { "file": "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy-guard.test.mjs", "name": "guard: a crash outside agent() in a stage outside a deliverable (discovery-donot, via $crash) still ends in one JSON result with status error", "why": "Arquivo apagado inteiro: testa o roadmap-release-agy.py, que sai (DEC-002). Testes declarados por pyTest, que o test-extract não confere; conferência manual do orquestrador (R7).", "gate": "G8" },
    { "file": "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy-merge.test.mjs", "name": "T7 static: merge, rollback, docs, cleanup and the truth check are git and subprocesses; the judgement stages keep their Gemini model", "why": "Arquivo apagado inteiro: testa o roadmap-release-agy.py, que sai (DEC-002).", "gate": "G7" },
    { "file": "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy-plan.test.mjs", "name": "T5 review log: an agent that answers but writes no file leaves a concern, not a silent loss", "why": "Arquivo apagado inteiro: testa o roadmap-release-agy.py, que sai (DEC-002). Testes declarados por pyTest, que o test-extract não confere; conferência manual do orquestrador (R7).", "gate": "G8" },
    { "file": "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy-run.test.mjs", "name": "T6 static: the run mode reuses the pure functions and the bridge, with no tier of Claude and no parallel()", "why": "Arquivo apagado inteiro: testa o roadmap-release-agy.py, que sai (DEC-002).", "gate": "G7" },
    { "file": "plugins/productivity-tools/scripts/independence.test.mjs", "name": "T11: .agents/skills.json registers the skills dir for agy discovery", "why": "Lê o .agents/skills.json, apagado pela DEC-005; os testes E103 novos cobrem a independência.", "gate": "G7" },
    { "file": "plugins/productivity-tools/scripts/plan-tool.test.mjs", "name": "agy helpers", "why": "Testa lib/agy-routing.mjs, que sai.", "gate": "G7" },
    { "file": "plugins/productivity-tools/scripts/plan-tool.test.mjs", "name": "agy-routing is pure", "why": "Testa lib/agy-routing.mjs, que sai.", "gate": "G7" },
    { "file": "plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs", "name": "E10 final-fix: discoveryPages keeps the whole data in one page when it fits, else splits the cards", "why": "Caso de --page: discoveryPages sai do preflight.mjs.", "gate": "G7" },
    { "file": "plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs", "name": "E10 final-fix: discover --page prints each signed page of the project roadmap under a size cap", "why": "Caso de --page: o modo sai do preflight.mjs.", "gate": "G7" },
    { "file": "plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs", "name": "E41 T9: --slice with --page is refused with exit 2", "why": "Caso de --page: sem a opção, a combinação deixa de existir.", "gate": "G7" },
    { "file": "plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs", "name": "E96 AC3: the agy text applies to the run only: never stored, and a stored declaration is left alone", "why": "Caso de isAutomatic, que sai do preflight.mjs (R6 da spec).", "gate": "G7" },
    { "file": "plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs", "name": "E94: the delivery checklist of roadmap-release.js checks the parity with the .py workflow", "why": "A seção Delivery checklist sai de .claude/rules/workflows-and-lib.md; o teste E103 novo confere a regra.", "gate": "G7" },
    { "file": "plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs", "name": "E94: the README keeps open only the parity checklist gap of the plan coordinator", "why": "As lacunas de paridade saem do README do plugin com a seção do agy.", "gate": "G7" }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Como dividir o card mantendo a suíte verde a cada commit?",
      "decision": "Quatro tarefas seriais que alteram arquivo (preflight; deleção do código; menções em prosa e testes que as leem; regra do repositório) e uma de verificação sem commit.",
      "basis": "Cada teste removido cai no mesmo commit que tira o que ele lê; independence.test.mjs e docs.test.mjs são tocados por mais de uma tarefa, por isso a ordem é serial. As tarefas 2 e 3 passam de 4 arquivos de propósito: são deleções e cortes mecânicos que o pedido manda manter em poucas tarefas.",
      "alternative": "Uma tarefa única para o card inteiro.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "O teste E103 de independência fica num teste só?",
      "decision": "Dois testes com prefixo E103 em independence.test.mjs: nomes de arquivo (tarefa 2) e menções no conteúdo (tarefa 3).",
      "basis": "Cada um fica vermelho antes e verde depois dentro da própria tarefa, e juntos cobrem os itens (a) e (b) do desenho do AC1.",
      "alternative": "Um teste só, que ficaria vermelho entre as tarefas 2 e 3.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Quem executa o teste de comportamento do AC5?",
      "decision": "O orquestrador, depois do commit da tarefa 3, com um subagent seguidor e um revisor opus só leitura; a evidência é do tipo human.",
      "basis": "A spec marca o AC5 como revisão delegada, e o implementador não é o revisor do próprio texto.",
      "alternative": "Uma tarefa de implementador que se autoconfere.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Entram testes novos além dos E103 de independência e da regra?",
      "decision": "Sim, dois em preflight.test.mjs: --page sai com 2, e o texto agy declarado é gravado como outro qualquer.",
      "basis": "A tarefa 1 muda comportamento e precisa de execução vermelha antes da verde; a spec permite o acréscimo, que não conta como remoção.",
      "alternative": "Marcar a tarefa 1 como isenta de test-first.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
