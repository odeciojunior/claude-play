# Plano E122 -- Retomadas sem repetição

**Roadmap:** docs/plans/roadmap-pos-2-10-4/

Spec em `spec.md`, ao lado deste arquivo. Implementação na worktree própria do E122, criada a partir de `release/pos-2.10.4`. O E123 e o E129 mexem depois nas mesmas regiões de `roadmap-release.js`: localize cada ponto pelo trecho de código citado; os números de linha são só orientação, medidos em `2c68d830`.

Caminhos usados nas tarefas (todos sob `plugins/productivity-tools/`):

- `WF` = `skills/roadmap-release/workflow/`
- `RRJ` = `WF/roadmap-release.js`; `SPJ` = `WF/release-specplan.js`

Em toda tarefa de código: escrever o teste, ver falhar, implementar, ver passar. Teste existente que muda de forma é ajustado, nunca removido nem enfraquecido.

## Tarefas

### Tarefa 1: approve com versão do plugin e árvore de um commit dado

Arquivos: `scripts/run-record.mjs`, `scripts/run-record.test.mjs`.

Teste primeiro, em `run-record.test.mjs`:

- `final` gravado por `approve` e a saída de `key` trazem a versão de `.claude-plugin/plugin.json` (o teste lê o arquivo, não fixa o número). Ajustar o `assert.deepEqual(run.final, ...)` do teste `run-record approve merges stages and keeps prep` (`scripts/run-record.test.mjs:76`).
- `approve ... final <tip>` com `at` no payload: depois de um commit novo sobre `at`, `final.tree` é igual ao `tree` que `key` imprimia em `at` e diferente do de `HEAD`.
- Três recusas, cada uma com saída diferente de 0, sem commit novo e sem `run.json` alterado: `at` sem 40 hexadecimais; 40 hexadecimais que não resolvem para commit; commit que não é ancestral de `HEAD`.
- Sem `at`, `final.tree` continua sendo o de `HEAD`.

Implementação:

- `function treeKey(wt, dir)` (`scripts/run-record.mjs:48`) ganha o parâmetro da referência, com `HEAD` por omissão; as exclusões não mudam.
- Leitura de `version` de `../.claude-plugin/plugin.json` relativo ao próprio script (`import.meta.url`).
- `function key(wt, dir)` imprime também `version`.
- `function approve(...)`: quando o payload traz `at`, validar formato (40 hexadecimais), resolução para commit e `merge-base --is-ancestor <at> HEAD`, e calcular a árvore, tudo antes de `mkdirSync`/`writeFileSync`. `run.final` passa a ser `{ spec, plan, tree, target, version }`. `at` não é gravado no `run.json`.
- Atualizar o comentário de cabeçalho (linhas de `approve` e `key`).

### Tarefa 2: skipReview exige a versão no estágio final

Arquivos: `lib/release-shared.mjs`, `RRJ`, `SPJ`, `WF/flow.test.mjs`.

Teste primeiro: no teste `E23: runKey and skipReview compare every recorded value` (`WF/flow.test.mjs:5390`), a chave e `recorded.final` ganham `version`; acrescentar os casos versão diferente e versão ausente em `recorded.final` (ambos `false` para `final`), e conferir que `spec` e `plan` não dependem de versão. Nas fixtures `recordedSetup`, `FINAL_REC`, `withSync` e no mock de `E1:sync` com `tree: 't2'` (`WF/flow.test.mjs:5455-5600`), acrescentar a mesma `version` à chave e ao registro final, para os testes de revisão pulada continuarem valendo.

Implementação: em `export function skipReview(stage, k, tip)` (`lib/release-shared.mjs:167`), a condição de `final` passa a exigir `r.version === k.version` (texto não vazio), além de spec, plano, árvore e ponta do alvo. Regenerar as cópias embutidas: `node plugins/productivity-tools/scripts/embed.mjs` sobre `RRJ` e `SPJ`; não editar o bloco embutido à mão.

### Tarefa 3: Aprovação final gravada quando a invocação falha depois dela

Arquivos: `RRJ`, `WF/flow.test.mjs`.

Teste primeiro, em `flow.test.mjs`:

- Revisão final (`E1:final-1-r1`) aprovada com `headSha` de 40 hexadecimais (`FULL(...)`), gates da branch reprovando sem commit (correção de gates devolvendo `BLOCKED`): o prompt de `E1:review-log-failed` começa o `approve ... E1 final abc1234` com `at` igual ao `headSha` revisado. O `at` vai no payload codificado por `qJson` (`encodeURIComponent`): o teste lê como em `WF/merge.test.mjs:310`, captura o trecho `'...'` depois de `approve` e aplica `JSON.parse(decodeURIComponent(...))`.
- Os testes de retomada montam as chaves com `recordedSetup` e `withSync`, para a Tarefa 5 convertê-los para `signedOut` num só lugar.
- Retomada: `E1:sync` devolve chave com `recorded.final` igual à árvore, ponta e versão: nenhum rótulo `E1:final-*` nem `E1:test-integrity`.
- Variante (C1): correção de gates commitada antes da falha: o `at` continua o do commit revisado; na retomada a chave traz `tree` diferente de `recorded.final.tree` e `E1:final-1-r1` roda.
- C3: revisão aprovada com `headSha` curto e falha logo depois: o review-log da falha não tem `approve` de `final`.
- Revisão final pulada (`skipFin`) seguida de falha: sem `approve` de `final`.
- Falha depois de a gravação de sucesso ter ocorrido: o review-log da falha não repete o `approve`.

Implementação, ancorada por trecho:

- Dentro de `runDeliverable`, junto de `let setupOk = false`, declarar o par pendente (`let finalOk = null`).
- `const recAt = (stages, tip) => recordCmd(` ganha um terceiro parâmetro `at`; quando presente entra no payload (ao lado de `trailer`, portanto sobrevive ao corte de `prep` de `recordCmd`).
- `const persistReviews = async (tag, stages, tip, from)` ganha o parâmetro `at` e o repassa em `recAt(stages, tip, at)`.
- `const fail = async (kind, msg)`: com o par pendente, chama `persistReviews('failed', 'final', finalOk.tip, undefined, finalOk.at)`; sem par, como hoje.
- Logo depois de `if (!finalLoop.ok) return fail(finalLoop.kind, finalLoop.msg)`: se `!skipFin` e `fullRef(finalLoop.r && finalLoop.r.headSha)` tiver 40 hexadecimais, guardar `{ at, tip: sync.targetTip }` (`r` é a última rodada, devolvido por `runReviewLoop`, `lib/release-shared.mjs:81`).
- Em `const lg = await persistReviews('', !skipFin && 'final', sync.targetTip, bg.head)`: limpar o par quando `lg` não for nulo, antes do teste de `stray`. Essa gravação continua sem `at`.

### Tarefa 4: Saída de run-record key assinada

Arquivos: `scripts/run-record.mjs`, `scripts/run-record.test.mjs`.

Teste primeiro: `key` imprime `{ recorded, spec, plan, tree, version, digest }`, e `digest` é igual a `fnv1a(JSON.stringify(canon(resto)))` com `canon` e `fnv1a` importados de `../lib/plan-digest.mjs`; trocar um caractere de qualquer campo faz a conferência falhar. O digest cobre o objeto impresso inteiro menos `digest`, nunca uma lista fixa de campos. Conferir que nenhum teste existente compara a saída inteira de `key`; onde comparar, ignorar ou conferir `digest`.

Implementação: importar `canon` e `fnv1a` de `../lib/plan-digest.mjs` (mesma assinatura de `signEnv`, `lib/plan-digest.mjs:177`, que não é editado). Assinar só a saída do comando `key` (ramo `cmd === 'key'`); o uso interno de `key()` por `approve` segue igual. Atualizar o comentário de cabeçalho.

### Tarefa 5: Chave conferida no workflow e leitura repetida

Arquivos: `RRJ`, `WF/flow.test.mjs`, `WF/fixtures/flow-exec.mjs`, `WF/split.test.mjs`.

Teste primeiro:

- Em `split.test.mjs`, acrescentar `keyWhy` ao fim de `ARGS_KEYS` e renomear o teste do caminho feliz de 33 para 34 campos (declarado em `removedTests`); `keyWhy` é texto vazio quando a chave confere.
- Puro: `signedKey` devolve `why` `empty`, `not-json`, `digest-mismatch` com `key` nulo, e `why` vazio com a chave (sem o campo `digest`) quando confere.
- AC2: `E1:setup` devolve a chave assinada com um caractere trocado (ainda JSON), com `nativeSpec` e `nativePlan` verdadeiros; `E1:record-key-r1` devolve a chave correta: nenhum rótulo `E1:spec`, `E1:plan`, `E1:spec-review*` ou `E1:plan-review*`.
- Primeira repetição corrompida e segunda correta: `r1` em haiku low, `r2` em sonnet medium, ambas `productivity-tools:script-runner`, com o comando `node "<RR>" key "/wt/E1" docs/plans/x-E1/`.
- Sync: cópia corrompida em `E1:sync` com `recorded.final` válido; `E1:sync-key-r1` correta: nenhum `E1:final-*`.
- Caminho feliz: nenhum rótulo `:record-key-r` nem `:sync-key-r`.

Fixtures:

- Em `fixtures/flow-exec.mjs`, quando a resposta de `:setup` ou `:sync` é um objeto sem a propriedade `record`, `liveAgent` acrescenta uma chave assinada com `signedOut` (`recorded: null`), no molde do que já faz com `withCapture`. Os rótulos `:record-key-r<n>` e `:sync-key-r<n>` sem `over` respondem `{ exit: 1, stdout: '' }`.
- Em `flow.test.mjs`, as chaves escritas à mão (`recordedSetup`, `withSync`, `planRecSetup`, o mock com `tree: 't2'`) passam a usar `signedOut`.

Implementação:

- Função pura `signedKey(s)` devolvendo `{ key, why }`, logo depois de `function runKey(s)`; `runKey` não muda, porque também lê `pre-merge.mjs reuse` e `baseline`.
- Dentro de `runDeliverable`, um só leitor, que serve setup e sync e reaproveita `runPrompt`, confere a cópia recebida e, falhando, relança só a leitura até 2 vezes com `runPrompt`, `S_RUN` e os rótulos `${E}:record-key-r<n>` (fase `Setup`) ou `${E}:sync-key-r<n>` (fase `Final review`); saída com `exit` diferente de 0 conta como vazia. Devolve `{ key, why }` da última leitura.
- Trocar `const K0 = runKey(setup.record)` pela chave desse leitor, guardando o `why`.
- No objeto de `workflow('productivity-tools:release-specplan', {`, acrescentar `keyWhy` depois de `K0` (o `why` da última leitura, ou texto vazio quando a chave conferiu).
- Em `const skipFin = skipRev('final', true, runKey(sync.record), sync.targetTip)`, usar a chave do leitor; passar `null`, nunca `undefined`, quando nenhuma confere (o padrão de `k` em `skipRev` é `K0`).

### Tarefa 6: Motivo de não reaproveitar spec ou plano

Arquivos: `SPJ`, `WF/flow.test.mjs`, `WF/merge.test.mjs`.

Assinatura: `notReusedWhy({ stage, keyWhy, rec, blob, reused, checkFailed, gaps, specSkip })`; `rewritten` = `!specReused` (spec) ou `!plan.reused` (plano).

Teste primeiro:

- Puro: `notReusedWhy` devolve o primeiro motivo que se aplica, nesta ordem: `keyWhy`; `no-record`; `blob-differs`; `rewritten`; `check-failed`; `plan-gaps`; `spec-not-reused` (quando nada mais se aplica; no plano, o caso em que a revisão da spec não foi pulada). Um teste cobre `rewritten` com blob igual ao registrado.
- C2: `E1:setup`, `E1:record-key-r1` e `E1:record-key-r2` corrompidos: as revisões rodam como hoje e `results[0].concerns` tem `spec review not reused: digest-mismatch` e `plan review not reused: digest-mismatch`; o prompt do review-log carrega as duas linhas.
- Caminho sem registro: aparecem as linhas `spec review not reused: no-record` e `plan review not reused: no-record`, e o número de chamadas e os rótulos não mudam.
- Revisão pulada: nenhuma linha `review not reused`.
- As asserções existentes `assert.deepEqual(r.results[0].concerns, [])` que passarem a ver essas linhas, em `flow.test.mjs` e em `merge.test.mjs:218`, filtram somente os prefixos `spec review not reused:` / `plan review not reused:` e continuam exigindo lista vazia no resto.

Implementação, em `SPJ`:

- Ler `keyWhy` (entregue pela Tarefa 5) na desestruturação de `args`.
- `notReusedWhy` no bloco `<pure>`; `rec` é `K0.recorded[stage]` (ou nulo), `blob` é `specLoad.blob` ou `plan.planBlob`, `checkFailed` é `specLoad.checkFailed` e `gaps` diz se `planGaps()` tem itens.
- Depois de `const specSkip = skipRev('spec', ...)` e de `const planSkip = skipRev('plan', ...)`, quando falso, empurrar a linha correspondente em `out.concerns`. As condições de `specSkip` e `planSkip` não mudam.
- Não tocar nos blocos copiados do pai que `split.test.mjs` compara.

### Tarefa 7: Registro reprova só erro novo do checker

Arquivos: `RRJ`, `WF/flow.test.mjs`.

Teste primeiro:

- Puros de `recordVerdict` (`WF/flow.test.mjs:3253` em diante): `briefOut` aceita `errorCodes`; com `checkerBase` igual ao lido, passa; contagem maior reprova; código fora da base reprova e a falha nomeia o código; contagem menor sem código novo passa; sem base (`null`), a regra de hoje.
- C4: base e leitura com 10 códigos visíveis e contagem acima de 10: contagem igual passa, contagem maior reprova, código visível fora da base reprova.
- Fluxo (AC3): todos os read-backs com um erro antigo: `recordStatus` passa e o docs fecha com `docsOk: true`. Código novo, ou contagem maior, só nos read-backs `docs-read`: `docsOk: false` com o código na falha. Primeiro read-back sem `checker.errors` numérico: aquele registro usa a regra de hoje e o seguinte válido define a base.
- Testes existentes que esperavam reprovação por erro já presente no primeiro read-back passam a introduzir o erro depois da base, mantendo o que provam.

Implementação:

- Funções puras junto de `recordVerdict`: uma extrai `{ errors, errorCodes }` de um read-back (`null` sem read-back ou sem `errors` numérico), outra julga o checker contra a base.
- `function recordVerdict({ expected, results, read, E, word, piece, blockedStatus })` recebe `checkerBase`; trocar o ramo `else if (checker.errors > 0) failures.push(` pelo julgamento. A mensagem mantém o começo `checker reports N error(s)` e, com base, acrescenta a contagem da base e os códigos novos.
- Ao lado de `const CHECKERS = {}`, declarar `let CHECK_BASE = null`.
- Em `recordStatus`, depois de `const read = await readBack(E, ...status-${status}-read...`, definir a base só se ainda vazia, e passar `checkerBase: CHECK_BASE` ao `recordVerdict`. A base nunca é atualizada depois de definida.
- No `verdict = recordVerdict({ expected: cmds, ...` do docs, passar `checkerBase: CHECK_BASE`; o read-back do docs não define a base.
- Não editar `check-roadmap.mjs` nem `roadmap.mjs`.

### Tarefa 8: Base medida antes do docs na recuperação de fusão interrompida

Arquivos: `RRJ`, `WF/flow.test.mjs`, `WF/fixtures/flow-exec.mjs`.

Teste primeiro (C5): com `interrupted()` (`WF/flow.test.mjs:1338`): `E2:docs-base-read` antes de `E2:docs1`; um erro presente nele não reprova o docs; um código que só aparece em `docs-read1` reprova nomeando o código. Caminho feliz, e qualquer docs fora da recuperação, mesmo com a base vazia: nenhum rótulo `:docs-base-read`.

Fixture: em `fixtures/flow-exec.mjs`, responder `:docs-base-read` (com fatias e retries) com o read-back do `recMock`, como `:docs-read<n>`, e incluir o rótulo em `isRead`. Ajustar listas de rótulos de testes de retomada que passem a ver a leitura nova.

Implementação: a leitura é só do ramo de recuperação de fusão interrompida (`if (resumeAction(card, STATUSES) === 'finish-merge' && MODE === 'run')`). Esse ramo marca o entregável antes de `return postMerge(card.mergeSha, 0, markBroken, null)`; em `postMerge`, antes do laço `for (let k = 0; k < 2; k++)` do docs (depois de `const docsFirst = ...` e `docsMaybe`), com a marca e `CHECK_BASE` vazio, chamar `readBack(E, `${E}:docs-base-read`, 'Docs', INTWT, absFolder, docPiece)` e definir a base com a função da Tarefa 7. Leitura nula deixa a base vazia e vale a regra de hoje.

### Tarefa 9: Conferência final de embeds, tetos e suíte

Sem mudança de código. Rodar `embed.mjs --check` nos 5 alvos (o G5 de `docs/plans/pos-2-10-4-pre-merge-gates.json` mais `release-specplan.js`), os testes de teto (`size.test.mjs`, `discovery-slices.test.mjs`), a suíte inteira e os gates G2, G4 e G6. Informar o tamanho LF final de `roadmap-release.js` e `release-specplan.js`. Teto deste card: `roadmap-release.js` até 251.000 caracteres LF; acima disso, mover texto para `run-record.mjs` antes de fechar. `coordinator.js` e as libs embutidas só nele não podem aparecer no diff. Falha aqui volta para a tarefa dona do código.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E122",
  "title": "Retomadas sem repetição",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-10-4/",
  "constraints": [
    "Não editar a pasta do roadmap, check-roadmap.mjs (plugin e cópias vendorizadas) nem roadmap.mjs do tracker.",
    "Não editar coordinator.js nem as libs progress-state.mjs, plan-digest.mjs e external-auth.mjs.",
    "Sem bump de versão, sem tag, sem push; README.md e plugin.json ficam como estão.",
    "Repositório público: nenhum dado pessoal, credencial ou caminho local nos arquivos commitados.",
    "AGENTS.md é link simbólico: editar só CLAUDE.md.",
    "Depois de mudar plugins/productivity-tools/lib/, regenerar com embed.mjs e conferir com --check os 5 alvos, release-specplan.js incluído.",
    "Tetos: roadmap-release.js até 255000 caracteres LF e release-specplan.js até 120000 (size.test.mjs).",
    "Teto deste card: roadmap-release.js até 251.000 caracteres LF; acima disso, mover texto para run-record.mjs antes de fechar. Na T5 um só leitor serve setup e sync e reaproveita runPrompt.",
    "Caminho feliz sem mudança de rótulo, modelo ou quantidade de chamadas.",
    "Ancorar edições em roadmap-release.js pelo trecho de código, não só pelo número de linha.",
    "Nenhum teste existente é removido ou enfraquecido; a única troca de nome é a declarada em removedTests.",
    "Cada tarefa tem prova vermelha antes e verde depois."
  ],
  "removedTests": [
    {
      "file": "plugins/productivity-tools/skills/roadmap-release/workflow/split.test.mjs",
      "name": "E119 T4 R2: on the happy path the child receives the 33 fields and returns the 21, none undefined",
      "why": "Troca de nome: o filho passa a receber keyWhy, 34 campos; o corpo do teste continua e passa a exigir o campo novo."
    }
  ],
  "tasks": [
    {
      "n": 1,
      "title": "approve com versão do plugin e árvore de um commit dado",
      "deps": [],
      "files": {
        "create": [],
        "modify": ["plugins/productivity-tools/scripts/run-record.mjs"],
        "test": ["plugins/productivity-tools/scripts/run-record.test.mjs"]
      },
      "writes": [],
      "produces": ["run-record approve payload.at -> final.tree do commit at", "run-record key.version e run.final.version"],
      "consumes": [],
      "covers": ["AC1", "C1"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 0, "reasoning": 1, "blast": 1, "verifiability": 0 },
      "checks": [
        { "cmd": "node --test plugins/productivity-tools/scripts/run-record.test.mjs", "expect": "exit 0" },
        { "cmd": "node --test plugins/productivity-tools/scripts/signed-output.test.mjs plugins/productivity-tools/scripts/copy-budget.test.mjs", "expect": "exit 0" }
      ]
    },
    {
      "n": 2,
      "title": "skipReview exige a versão no estágio final",
      "deps": [1],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/lib/release-shared.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js",
          "plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js"
        ],
        "test": ["plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs"]
      },
      "writes": [],
      "produces": ["skipReview(stage, k, tip) exige recorded.final.version === k.version"],
      "consumes": [{ "task": 1, "sig": "run-record key.version e run.final.version" }],
      "covers": ["AC1"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 0, "reasoning": 1, "blast": 1, "verifiability": 0 },
      "checks": [
        { "cmd": "node --test \"plugins/productivity-tools/skills/roadmap-release/workflow/*.test.mjs\"", "expect": "exit 0" },
        { "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js", "expect": "exit 0" }
      ]
    },
    {
      "n": 3,
      "title": "Aprovação final gravada quando a invocação falha depois dela",
      "deps": [1, 2],
      "files": {
        "create": [],
        "modify": ["plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js"],
        "test": ["plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs"]
      },
      "writes": [],
      "produces": ["review-log-failed roda approve final <tip> com at depois de revisão final aprovada"],
      "consumes": [
        { "task": 1, "sig": "run-record approve payload.at -> final.tree do commit at" },
        { "task": 2, "sig": "skipReview(stage, k, tip) exige recorded.final.version === k.version" }
      ],
      "covers": ["AC1", "C1", "C3"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 0, "reasoning": 2, "blast": 1, "verifiability": 0 },
      "checks": [
        { "cmd": "node --test \"plugins/productivity-tools/skills/roadmap-release/workflow/*.test.mjs\"", "expect": "exit 0" }
      ]
    },
    {
      "n": 4,
      "title": "Saída de run-record key assinada",
      "deps": [1],
      "files": {
        "create": [],
        "modify": ["plugins/productivity-tools/scripts/run-record.mjs"],
        "test": ["plugins/productivity-tools/scripts/run-record.test.mjs"]
      },
      "writes": [],
      "produces": ["run-record key -> { recorded, spec, plan, tree, version, digest }"],
      "consumes": [{ "task": 1, "sig": "run-record key.version e run.final.version" }],
      "covers": ["AC2"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 0, "reasoning": 1, "blast": 1, "verifiability": 0 },
      "checks": [
        { "cmd": "node --test plugins/productivity-tools/scripts/run-record.test.mjs", "expect": "exit 0" },
        { "cmd": "node --test plugins/productivity-tools/scripts/signed-output.test.mjs plugins/productivity-tools/scripts/copy-budget.test.mjs", "expect": "exit 0" }
      ]
    },
    {
      "n": 5,
      "title": "Chave conferida no workflow e leitura repetida",
      "deps": [2, 3, 4],
      "files": {
        "create": [],
        "modify": ["plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js"],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/fixtures/flow-exec.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/split.test.mjs"
        ]
      },
      "writes": [],
      "produces": ["signedKey(s) -> { key, why }", "args.keyWhy do release-specplan"],
      "consumes": [{ "task": 4, "sig": "run-record key -> { recorded, spec, plan, tree, version, digest }" }],
      "covers": ["AC2"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 0, "reasoning": 2, "blast": 1, "verifiability": 0 },
      "checks": [
        { "cmd": "node --test \"plugins/productivity-tools/skills/roadmap-release/workflow/*.test.mjs\"", "expect": "exit 0" }
      ]
    },
    {
      "n": 6,
      "title": "Motivo de não reaproveitar spec ou plano",
      "deps": [5],
      "files": {
        "create": [],
        "modify": ["plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js"],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/merge.test.mjs"
        ]
      },
      "writes": [],
      "produces": ["notReusedWhy({ stage, keyWhy, rec, blob, reused, checkFailed, gaps, specSkip })", "concerns spec|plan review not reused: <motivo>"],
      "consumes": [{ "task": 5, "sig": "args.keyWhy do release-specplan" }],
      "covers": ["AC2", "C2"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 1, "reasoning": 1, "blast": 1, "verifiability": 0 },
      "checks": [
        { "cmd": "node --test \"plugins/productivity-tools/skills/roadmap-release/workflow/*.test.mjs\"", "expect": "exit 0" }
      ]
    },
    {
      "n": 7,
      "title": "Registro reprova só erro novo do checker",
      "deps": [6],
      "files": {
        "create": [],
        "modify": ["plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js"],
        "test": ["plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs"]
      },
      "writes": [],
      "produces": ["recordVerdict({ ..., checkerBase })", "CHECK_BASE por invocação"],
      "consumes": [],
      "covers": ["AC3", "C4"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 1, "reasoning": 2, "blast": 1, "verifiability": 0 },
      "checks": [
        { "cmd": "node --test \"plugins/productivity-tools/skills/roadmap-release/workflow/*.test.mjs\"", "expect": "exit 0" }
      ]
    },
    {
      "n": 8,
      "title": "Base medida antes do docs na recuperação de fusão interrompida",
      "deps": [7],
      "files": {
        "create": [],
        "modify": ["plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js"],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/fixtures/flow-exec.mjs"
        ]
      },
      "writes": [],
      "produces": ["rótulo <E>:docs-base-read"],
      "consumes": [
        { "task": 7, "sig": "recordVerdict({ ..., checkerBase })" },
        { "task": 7, "sig": "CHECK_BASE por invocação" }
      ],
      "covers": ["AC3", "C5"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 0, "reasoning": 1, "blast": 1, "verifiability": 0 },
      "checks": [
        { "cmd": "node --test \"plugins/productivity-tools/skills/roadmap-release/workflow/*.test.mjs\"", "expect": "exit 0" }
      ]
    },
    {
      "n": 9,
      "title": "Conferência final de embeds, tetos e suíte",
      "deps": [3, 6, 8],
      "files": { "create": [], "modify": [], "test": [] },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": ["AC1", "AC2", "AC3"],
      "testFirst": { "exempt": "verificação: só roda gates e suítes, sem mudar código" },
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": true,
      "score": { "ambiguity": 0, "reasoning": 0, "blast": 0, "verifiability": 0 },
      "checks": [
        { "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js", "expect": "exit 0" },
        { "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/discovery-slices.test.mjs", "expect": "exit 0" },
        { "cmd": "node -e \"const n=require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js','utf8').replace(/\\r\\n/g,'\\n').length;console.log(n);process.exit(n<=251000?0:1)\"", "expect": "exit 0" },
        { "cmd": "node --test \"plugins/**/*.test.mjs\" \".claude/hooks/*.test.mjs\" \"tools/**/*.test.mjs\"", "expect": "exit 0" },
        { "cmd": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools", "expect": "exit 0" },
        { "cmd": "claude plugin validate . < /dev/null", "expect": "exit 0" },
        { "cmd": "claude plugin validate plugins/productivity-tools < /dev/null", "expect": "exit 0" }
      ]
    }
  ],
  "evidence": [
    { "ac": "AC1", "kind": "test", "command": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs", "external": false, "externalDedupe": null, "blq": null },
    { "ac": "AC2", "kind": "test", "command": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs", "external": false, "externalDedupe": null, "blq": null },
    { "ac": "AC3", "kind": "test", "command": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs", "external": false, "externalDedupe": null, "blq": null }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Como dividir o card em tarefas?",
      "decision": "Peça 1 nas tarefas 1 a 3, peça 2 nas tarefas 4 a 6, peça 3 nas tarefas 7 e 8, e uma conferência final; as que editam roadmap-release.js ficam em cadeia.",
      "basis": "Cada tarefa tem no máximo 4 arquivos e entrega testável; a versão em key e approve precede skipReview e a assinatura.",
      "alternative": "Uma tarefa por critério de aceite.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Onde guardar e limpar o par da aprovação final?",
      "decision": "Variável de runDeliverable definida depois do finalLoop ok não pulado e limpa quando a gravação de sucesso do review-log devolve resposta; resposta nula mantém o par.",
      "basis": "Com agente nulo não há sinal de que o approve rodou; repetir o approve com at é inofensivo porque a árvore é a do commit revisado.",
      "alternative": "Limpar o par logo antes da gravação de sucesso, com ou sem resposta.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Que motivo registrar para o plano quando só a revisão da spec não foi pulada?",
      "decision": "Um último motivo spec-not-reused, usado quando nenhum dos motivos listados na spec se aplica; na prática, ao plano quando só a revisão da spec não foi pulada.",
      "basis": "planSkip exige specSkip; sem esse motivo a linha ficaria vazia.",
      "alternative": "Repetir o motivo da spec na linha do plano.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Como tratar a lista de códigos cortada em 10?",
      "decision": "Sem ramo próprio: vale a contagem e todo código visível fora da base reprova; os códigos cortados são cobertos só pela contagem.",
      "basis": "É o texto da spec (contagem mais códigos visíveis) e o lado seguro de não aceitar erro fora da base.",
      "alternative": "Ignorar os códigos quando a base está cortada.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Quando lançar docs-base-read?",
      "decision": "Só no ramo de recuperação de fusão interrompida e com a base vazia; fora dele, base vazia usa a regra de hoje; o read-back posterior ao docs nunca define a base.",
      "basis": "A spec limita a leitura antes do docs à recuperação de fusão interrompida.",
      "alternative": "Medir a base sempre que o docs começar com ela vazia.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "Como manter os testes de fluxo sem chamadas extras depois da assinatura?",
      "decision": "O executor simulado acrescenta uma chave assinada sem registro às respostas de setup e sync que não trazem record.",
      "basis": "Chave vazia passa a disparar repetição; o caminho feliz real sempre traz a saída assinada.",
      "alternative": "Editar cada mock de setup e sync em flow.test.mjs.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
