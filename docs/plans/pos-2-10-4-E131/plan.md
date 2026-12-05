# Plano E131 -- Retomada reaproveita a medida e a revisão final aprovada

Spec: `spec.md` nesta pasta (`spec/1`). Execução em modo Agent (um implementador e um revisor por tarefa), num worktree criado a partir de `release/pos-2.10.4` em `95ba7d83`, no WSL. O E130 já está integrado: as linhas de `roadmap-release.js` citadas na spec mudaram, então localize sempre por nome. As linhas abaixo foram medidas em `95ba7d83`.

É o card de maior risco do conjunto, porque permite que uma retomada pule a revisão final. Toda tarefa é test-first, toda dúvida ou erro da prova segue o caminho de hoje (fail closed), e os casos negativos usam repositório git real.

Caminhos abreviados:

- `RR` = `plugins/productivity-tools/scripts/run-record.mjs`
- `RRT` = `plugins/productivity-tools/scripts/run-record.test.mjs`
- `WF` = `plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js`
- `FT` = `plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs`

Cada tarefa termina com um commit `feat(productivity-tools): E131, <resumo>`, cuja mensagem acaba com a linha `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`, sem linha `Claude-Session:`. O repositório é público: fixtures só com dados fictícios. Sem bump de versão, push, tag, `claude -p` nem credenciais.

## Tarefas

### Tarefa 1: Prova dos commits da execução, approve com at e key com a ponta

Ler antes: `RR:41` (`withSlash`), `RR:54-72` (`readRecorded`, `treeKey`), `RR:77-101` (`key`, `printedKey`, `signed`, `treeAt`), `RR:112-143` (`fullSha`, `onlyRecordCommits`, `RUN_REPORT`, `recordOnlyTip`), `RR:189-204` (`approve`), `RR:255-261` (despacho da CLI); `RRT:16-38` (helpers), `RRT:437-473` (`head`, `keyOf`, `commitWith`, `onTarget`, `withRepo`); `skipReview` em `plugins/productivity-tools/lib/release-shared.mjs:167`.

Teste primeiro (em `RRT`, ver o positivo falhar):

- Helper novo sobre `makeRepo` e `commitWith`: pasta de roadmap `docs/plans/roadmap-x/` com `roadmap.config.json` (`files.state`, `files.log`, `files.decisions`), `state.md`, `log.md`, `requirements.md` e `check-roadmap.mjs`; branch `alvo`; branch de card com código e teste; `approve ... final <T0>` com payload `{ at, roadmapDir }`; no alvo, um commit `docs(roadmap): E1 em executando` que muda `state.md` e `log.md` e o commit do relatório `docs/reports/<data>-E1-run.md`; na branch, `merge --no-ff` do alvo e um commit `E9: review log` em `reviews.md`. Pontos de variação para os negativos (antes da aprovação, no alvo, na branch depois do merge).
- AC1 de ponta a ponta: `key <wt> <dir> <T1>` imprime `recorded.final` com `tree` igual ao `tree` impresso, `target` igual a T1, `carriedFrom: { tree, target }` com os valores antigos; o `digest` confere; `skipReview('final', saida, T1)`, importado de `../lib/release-shared.mjs`, dá verdadeiro. Sem o terceiro argumento a saída é a de hoje e `skipReview` dá falso. `key` não cria commit nem altera `run.json`.
- Variantes positivas: commit de status em inglês (`docs(roadmap): E1 at blocked`) que acrescenta (`A`) `decisions.md`; `approve` sem `payload.at` grava `final.at` igual ao HEAD anterior ao commit do registro.
- Negativos, um `test` por linha, todos conferindo `recorded.final` igual ao gravado em `run.json`, sem `carriedFrom`, e `skipReview` falso:
  - C1: commit de código no alvo depois de T0.
  - C2: commit `docs(roadmap): ...` que também toca `check-roadmap.mjs`; o mesmo com `roadmap.config.json`; o mesmo com `requirements.md`.
  - C2: arquivo em `docs/reports/` fora de `RUN_REPORT`; commit de relatório com dois arquivos.
  - C2: merge no alvo entre T0 e T1 com assunto de status.
  - C2: commit de status numa pasta de fixture com `roadmap.config.json`, fora de `roadmapDir`.
  - C2: `state.md` regravado como symlink (mudança de tipo) e `decisions.md` acrescentado como symlink; arquivo de status com modo `100755`. Gravar os modos com `git update-index --cacheinfo` ou `--chmod`, sem depender de `core.symlinks`.
  - C2: commit sem o prefixo `docs(roadmap): ` que muda `state.md`; commit de status vazio; arquivo de status apagado no alvo.
  - C2: `.gitmodules` com `ignore = all` e um gitlink commitados antes de T0; um commit de status no alvo que muda `state.md` e move o gitlink: sem `carriedFrom`, e `baseline` sai 1.
  - C3: correção de código commitada na branch depois de `at`; arquivo de status editado na branch com conteúdo diferente do alvo; arquivo de status apagado na branch.
  - C3: com `git config diff.ignoreSubmodules all` no repositório, um commit na branch depois de `at` que só move um gitlink: sem `carriedFrom`.
  - C4: `run.json` sem `final.at` (forma da 2.13.0); sem `final.roadmapDir`; `final.target` nulo (`approve` com `-`); `at` com a mesma árvore mas fora da história de HEAD (`commit-tree`); alvo reescrito, com T0 fora da história da ponta; `final.tree` diferente de `treeKey(at)`. Para adulterar `run.json`, commitar só esse arquivo com assunto `E9: run record (final)`, como em `RRT:651-660`, senão `readRecorded` o recusa.
  - C5: `<tip>` que não resolve; `roadmap.config.json` ilegível (JSON inválido) já no commit base; nome de arquivo ausente, `null` ou com `/` no config (o arquivo correspondente deixa de valer). Em todos, `key` sai 0 e imprime o registro sem mudança.

Implementar em `RR`:

- `ownRecordsOnly(repo, from, to, roadmapDir) -> boolean`, exatamente como a seção "Commits da própria execução" da spec, com o corpo inteiro em `try` (qualquer erro devolve falso). `from` precisa ser SHA completo (R1) e ancestral de `to`; sem `roadmapDir` textual devolve falso; todo commit de `from..to` tem um único pai; entradas de cada commit por `git -c diff.ignoreSubmodules=none diff-tree -r -z --raw --no-renames --no-commit-id --ignore-submodules=none <pai> <sha>`, todas com modo novo `100644` e status `A` ou `M`; commit sem arquivo é recusado (R2); relatório é um único arquivo que casa com `RUN_REPORT`; status exige o prefixo `docs(roadmap): ` e só caminhos `D` + nome, com `D = withSlash(roadmapDir)` e os nomes lidos de `git show <pai>:${withSlash(roadmapDir)}roadmap.config.json` (sem barra dupla), filtrados por `^[^/\\]+\.md$`.
- Um helper único para os caminhos de status aceitos numa revisão, usado pela prova e pelo `carryFinal`.
- `carryFinal(wt, dir, k, tip) -> final | null`: condições 1 a 4 do "Critério 1" da spec, em `try`. `<tip>` é resolvido uma única vez, com `rev-parse --verify --quiet --end-of-options <tip>^{commit}`, e o SHA obtido vale para toda a prova. Na condição 4, os arquivos que diferem entre `final.at` e HEAD saem da comparação dos mapas de `git ls-tree -r -z --full-tree <final.at>` e `git ls-tree -r -z --full-tree HEAD` (caminho para modo, tipo e objeto): entra todo caminho com entrada diferente ou presente só de um lado, exceto `<dir>run.json` e `<dir>reviews.md`; nunca `git diff`. Os nomes são lidos do config em `tip` (R3) e a linha de `git ls-tree -z` do arquivo tem de ser igual em HEAD e em `tip`, as duas não vazias. Todas as chamadas git da prova (`ownRecordsOnly` e `carryFinal`, inclusive a resolução de `<tip>` e o `treeKey` da condição 2) rodam com `GIT_NO_REPLACE_OBJECTS=1`. Com a prova devolve `{ ...final, tree: k.tree, target: <tip completo>, carriedFrom: { tree, target } }`.
- `printedKey(wt, dir, tip)`: só aqui o `final` transportado substitui `k.recorded.final` (R4); `key()`, usado por `approve` e `stale`, nunca transporta. Calcula só quando há `<tip>`, há `recorded.final` e a árvore ou o alvo diferem. `staleStop` fica como está.
- `approve`: em `final`, gravar `at` (`payload.at`, senão `git rev-parse HEAD` antes do commit do registro) e `roadmapDir` (`payload.roadmapDir`; ausente não aparece no JSON).
- CLI: `key <wt> <dir> [<tip>]` (aridade 2 ou 3); atualizar `USAGE` e o comentário de uso do topo (`approve` e `key`).

Asserções existentes que mudam de propósito (R6): `RRT:72`, o `deepEqual` de `run.final`, passa a incluir `at` igual ao `rev-parse HEAD` tomado antes desse `approve`; `RRT:128` passa a afirmar `withAt.final.at === at`, mantendo que `at` não vai para a raiz de `run.json`, e a passar `roadmapDir` no payload e conferir `final.roadmapDir`. Nenhum teste é removido.

Testes globais que alcançam o arquivo: `scripts/encoding.test.mjs` e `scripts/independence.test.mjs`.

### Tarefa 2: baseline transporta o prep verde

Ler antes: `RR:173-187` (`prep`, `readPrep`), `RR:231-253` (`baseline`), `RR:22-25` (comentário de uso); `RRT:256-334` (testes `E129`).

Teste primeiro (em `RRT`, ver o positivo falhar):

- AC1: no helper da Tarefa 1, gravar com `prep` o payload `{ targetHead: T0, gatesKey: 'k1', roadmapDir, baseline: { headSha: T0, clean: true, gates: GREEN_GATES } }`; `baseline <repo> alvo k1` sai 0 e imprime o prep com `targetHead` T1, `baseline.headSha` T1 e `carriedFrom` T0. O mesmo pelo `run.prep` de um par `branch:dir`, sem arquivo de prep. O arquivo de prep no diretório git comum não é reescrito.
- Acrescentar aos negativos da Tarefa 1 cuja mudança está no alvo (C1, C2, alvo reescrito, config ilegível ou nome inválido) a asserção de que `baseline` sai 1 com stdout vazio.
- C4: prep sem `roadmapDir` (forma da 2.13.0) com alvo que só ganhou status e relatório.
- C5: prep transportável com portão vermelho (`exit` diferente de 0 ou `ran: false`); sem array `baseline.gates`; com array vazio; `gatesKey` diferente; `targetHead` que não é SHA completo (um nome de ref); `targetHead` que não resolve.
- Os testes `E99`, `E102`, `E86` e `E129` existentes continuam passando sem edição: o casamento exato não muda, inclusive para prep sem array de portões.

Implementar em `RR`, dentro de `baseline`: o casamento passa a devolver o objeto a imprimir ou `null`. Casamento exato de hoje devolve o próprio prep. Senão, com o mesmo `gatesKey`, `baseline.gates` array não vazio e todo verde, `targetHead` diferente da ponta e `ownRecordsOnly(repo, p.targetHead, head, p.roadmapDir)`, devolve `{ ...p, targetHead: head, baseline: { ...p.baseline, headSha: head }, carriedFrom: p.targetHead }`. A ordem das fontes não muda (arquivo, depois os pares) (R5). Documentar o transporte no comentário de uso do topo.

### Tarefa 3: Workflow passa a ponta ao key do sync e grava roadmapDir

Inclui a retomada provada de ponta a ponta.

Ler antes, em `WF`, localizando por nome: `prepNow` (linha 1933), `readKey` e `recAt` (linhas 2387-2395), `syncBranch` e a constante `skipFin` (linhas 2705-2724), `RM` (linha 1740). Em `FT`: `RUN_REC`, `recordedSetup`, `FINAL_REC`, `withSync` (linhas 5625-5634); `reviewedAt`, `lintRedNoFix`, `finalApproveOf` e o teste `E122 AC1` (linhas 5852-5869); `realKey` do E123 (linha 6052) como modelo de script real em repositório temporário; o teste `E122 T5 AC2` do sync (linha 6296); `fullHeadReread`, `recordedPre`, `earlyRun`, `prepOf` e os testes `E129 AC1` e `E129 AC2` (linhas 7473-7570).

Teste primeiro (em `FT`, ver falhar):

- AC1 simulado: o sync responde uma chave assinada cujo `final` foi transportado (com `carriedFrom`) e o `preflight-early` responde `skipped`. Asserções: o prompt de `E1:sync` contém `key "/wt/E1" docs/plans/x-E1/ <ref>`, com `<ref>` igual ao do `merge --no-ff` do mesmo prompt; nenhum rótulo `E1:final-*` nem `E1:test-integrity`; nenhum `preflight:reread-g*` nem `preflight-recheck`; `concerns` com `final review skipped`; o prompt de `E1:setup` pede `key` sem a ponta.
- AC1, parada que chega ao relatório seguida de retomada, com o `run-record.mjs` real num repositório temporário:
  1. Parada simulada com `earlyRun`, revisão final aprovada e portões vermelhos sem correção (`reviewedAt`, `lintRedNoFix`, `fullHeadReread`, `withSync(null, ...)`); conferir que o rótulo `report` rodou e que o payload do `approve final` de `E1:review-log-failed` leva `roadmapDir: 'docs/plans/roadmap-x/'` e `prep.roadmapDir` igual, e que o comando `prep` de `E1:progress` leva `roadmapDir`.
  2. No repositório: pasta de roadmap com `roadmap.config.json`, `state.md` e `log.md`; alvo `integracao/x`; branch do card. Executar o script real com os payloads que o workflow escreveu, trocando só os SHAs fictícios (`at`, `prep.targetHead`, `prep.baseline.headSha`) pelos reais; commitar no alvo o status bloqueado e o relatório (T1); rodar `baseline <repo> integracao/x <gatesKey>`. Depois, commitar no alvo o `docs(roadmap): E1 em executando` da retomada (fecha o BLQ; muda só `state.md` e `log.md`), produzindo T2.
  3. Retomada simulada alimentada por essas saídas: `preflight-early` responde `skipped` só porque o `baseline` real saiu 0; o `preflight` devolve o stdout dele em `recorded` com `targetHead` T1; a releitura do registro da retomada devolve head T2. A resposta de `E1:sync` extrai `<ref>` do prompt real desse rótulo, afirma `<ref>` igual a T2, faz o `merge --no-ff <ref>` na branch do repositório temporário, roda `key <wt> <dir> <ref>` com esse valor e devolve `targetTip` T2 e o stdout em `record`. Asserções: entregável mergeado, sem `E1:final-*`, sem `E1:test-integrity`, sem releitura nem medida de portões no `preflight`, sem ação de operador `preflight:*`.
- AC2, variante do mesmo cenário com um commit de código a mais no alvo: `baseline` real sai 1, o `preflight-early` responde com a medida (como em `E129 AC2`), `key` real vem sem `carriedFrom` e a retomada tem `E1:final-1-r1`.
- Releitura: no teste `E122 T5 AC2` do sync, o prompt de `E1:sync-key-r1` passa a ter o comando `key` com a ponta na mesma linha (mudança deliberada, R6); a releitura do setup (`E1:record-key-r1`) continua sem a ponta.

Implementar em `WF`, e nada além disto:

- `readKey(copy, name, phase, tip)`: o comando da releitura por `script-runner` leva a ponta quando `tip` existe.
- `syncBranch`: o comando `key` do prompt termina em ` ${ref}`. O prompt é compartilhado com o `resync`, cuja saída `record` não é lida; rótulos, modelos e número de chamadas não mudam.
- Na linha de `skipFin`: a chamada a `readKey` passa `syncAt`.
- `prepNow` ganha `roadmapDir: RM`; o payload de `recAt` ganha `roadmapDir: RM`.

Tamanho: `WF` mede 249.766 caracteres LF em `95ba7d83`; o crescimento aceito é de até 200 (estimativa 90) e o teto de 255.000 não sobe. Acima disso, mover lógica para `RR`.

Testes globais que leem `WF`: `size.test.mjs`, `discovery-slices.test.mjs`, `prompts.test.mjs`, `scripts/pre-merge.test.mjs` e `tools/measure/run-batch.test.mjs` (recorta o workflow por literais; nenhum teste fora do planejado pode ficar vermelho). Fechar a tarefa com a suíte inteira e os demais portões das `checks` verdes. `lib/` não muda.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E131",
  "title": "Retomada reaproveita a medida e a revisão final aprovada",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-10-4/",
  "constraints": [
    "Toda tarefa é test-first; toda dúvida ou erro da prova segue o caminho de hoje (fail closed).",
    "Não editar plugins/productivity-tools/lib/, release-specplan.js, coordinator.js nem preflight.mjs.",
    "Nenhum teto de tamanho sobe; roadmap-release.js cresce no máximo 200 caracteres LF sobre 249766.",
    "Não mudar rótulo, modelo nem quantidade de chamadas fora da retomada que reaproveita.",
    "Resposta de modelo não autoriza o reaproveitamento: a decisão sai do stdout de run-record.mjs, conferido por digest e por recordedBaseline.",
    "Sem bump de versão, nota de versão, README, push, tag, lote pago, claude -p ou credenciais; repositório público.",
    "Todo commit termina com a linha Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>, sem linha Claude-Session.",
    "Não editar a pasta do roadmap."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "Prova dos commits da execução, approve com at e key com a ponta",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/scripts/run-record.mjs"
        ],
        "test": [
          "plugins/productivity-tools/scripts/run-record.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "ownRecordsOnly(repo, from, to, roadmapDir) -> boolean",
        "run-record.mjs key <wt> <dir> [<tip>] -> recorded.final transportado com carriedFrom",
        "approve: final.at e final.roadmapDir"
      ],
      "consumes": [],
      "covers": [
        "AC1",
        "AC2",
        "AC3",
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
      "score": {
        "ambiguity": 1,
        "reasoning": 2,
        "blast": 2,
        "verifiability": 1
      },
      "checks": [
        {
          "cmd": "node --test plugins/productivity-tools/scripts/run-record.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/scripts/encoding.test.mjs plugins/productivity-tools/scripts/independence.test.mjs",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 2,
      "title": "baseline transporta o prep verde",
      "deps": [
        1
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/scripts/run-record.mjs"
        ],
        "test": [
          "plugins/productivity-tools/scripts/run-record.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "run-record.mjs baseline <repo> <target> <gatesKey> [<branch:dir>...] -> prep transportado com targetHead, baseline.headSha e carriedFrom"
      ],
      "consumes": [
        {
          "task": 1,
          "sig": "ownRecordsOnly(repo, from, to, roadmapDir) -> boolean"
        }
      ],
      "covers": [
        "AC1",
        "AC2",
        "C1",
        "C2",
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
        "blast": 2,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node --test plugins/productivity-tools/scripts/run-record.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/scripts/encoding.test.mjs plugins/productivity-tools/scripts/independence.test.mjs",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 3,
      "title": "Workflow passa a ponta ao key do sync e grava roadmapDir",
      "deps": [
        1,
        2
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
      "writes": [],
      "produces": [],
      "consumes": [
        {
          "task": 1,
          "sig": "run-record.mjs key <wt> <dir> [<tip>] -> recorded.final transportado com carriedFrom"
        },
        {
          "task": 1,
          "sig": "approve: final.at e final.roadmapDir"
        },
        {
          "task": 2,
          "sig": "run-record.mjs baseline <repo> <target> <gatesKey> [<branch:dir>...] -> prep transportado com targetHead, baseline.headSha e carriedFrom"
        }
      ],
      "covers": [
        "AC1",
        "AC2"
      ],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": {
        "ambiguity": 1,
        "reasoning": 2,
        "blast": 2,
        "verifiability": 1
      },
      "checks": [
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs plugins/productivity-tools/scripts/run-record.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node -e \"const n=require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js','utf8').replace(/\\r\\n/g,'\\n').length;console.log(n);process.exit(n<=249966?0:1)\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test \"plugins/**/*.test.mjs\" \".claude/hooks/*.test.mjs\" \"tools/**/*.test.mjs\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js",
          "expect": "exit 0"
        },
        {
          "cmd": "claude plugin validate . && claude plugin validate plugins/productivity-tools && node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools",
          "expect": "exit 0"
        }
      ]
    }
  ],
  "evidence": [
    {
      "ac": "AC1",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs plugins/productivity-tools/scripts/run-record.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs plugins/productivity-tools/scripts/run-record.test.mjs",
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
      "question": "Que forma de SHA a prova aceita como ponta gravada (prep.targetHead e final.target)?",
      "decision": "Só SHA completo (40 ou 64 hexadecimais); nome de ref ou SHA abreviado não transporta.",
      "basis": "Um targetHead que fosse nome de ref resolveria para a própria ponta e deixaria o intervalo vazio, provando por vacuidade; o casamento exato de hoje já exige o SHA completo que rev-parse imprime.",
      "alternative": "Aceitar qualquer revisão que resolva para commit.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Um commit de status sem arquivo nenhum conta como commit da própria execução?",
      "decision": "Não: commit sem entrada no diff derruba a prova.",
      "basis": "recordStatus só commita o que mudou sob a pasta do roadmap; uma forma que a execução não produz cai no caminho de hoje.",
      "alternative": "Aceitar, porque não muda conteúdo.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Em que revisão a condição 4 do transporte lê os nomes de status do roadmap.config.json?",
      "decision": "Na ponta atual do alvo (tip).",
      "basis": "A condição 3 já provou que nenhum commit entre final.target e tip muda o config, e o tip é a origem exigida dos arquivos comparados.",
      "alternative": "Ler no commit revisado ou em HEAD, que a branch pode ter editado.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Onde o final transportado é aplicado, para não ser persistido?",
      "decision": "Só em printedKey; key(), usado por approve e stale, continua lendo o registro gravado.",
      "basis": "run.json nunca deve receber carriedFrom nem um alvo reescrito; uma segunda retomada refaz a prova a partir do registro original.",
      "alternative": "Transportar dentro de key() e filtrar na gravação.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Quando o arquivo de prep é transportável e um run.json tem casamento exato, qual vale?",
      "decision": "A ordem das fontes não muda: o primeiro que casar, exato ou transportado, na ordem arquivo e depois os pares.",
      "basis": "Os dois são medidas verdes dos mesmos portões válidas para a ponta; a spec só amplia o que casa.",
      "alternative": "Duas passadas, todos os exatos antes de qualquer transporte.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "Que asserções existentes mudam com o contrato novo?",
      "decision": "Em run-record.test.mjs o deepEqual de final passa a incluir at e o teste do approve com at passa a afirmar final.at; em flow.test.mjs o prompt de E1:sync-key-r1 passa a levar a ponta na linha do comando key. Nenhum teste é removido.",
      "basis": "A spec muda o contrato do E122 de propósito, e o comando da releitura ganha o argumento.",
      "alternative": "Manter as asserções e gravar at ou passar a ponta só em alguns caminhos.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R7",
      "question": "Como o teste de AC1 simula uma parada que chega ao relatório seguida de retomada?",
      "decision": "Em flow.test.mjs, executor simulado nas duas execuções e, entre elas, o run-record.mjs real num repositório git temporário alimentado pelos payloads que o próprio workflow escreveu; só os SHAs fictícios são trocados.",
      "basis": "Prova a ligação entre o roadmapDir gravado pelo workflow, a prova do script e o consumo na retomada, o que mocks isolados não provam.",
      "alternative": "Só chaves assinadas escritas à mão no executor simulado.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R8",
      "question": "Os portões do repositório viram uma tarefa própria de verificação?",
      "decision": "Não: são checks da última tarefa, e o plano tem três tarefas, todas test-first.",
      "basis": "O pedido manda toda tarefa ser test-first, e a última tarefa é a que fecha o entregável.",
      "alternative": "Uma quarta tarefa isenta de teste, só para rodar os portões.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
