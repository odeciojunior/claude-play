# Plano E127 -- coordinator: commit de vários passos, corpo de commit e fatias em paralelo

Spec: `spec.md` (mesma pasta). Card E127, implementado em worktree própria a partir de `release/pos-2.10.4`. O E122 corre em paralelo noutra worktree (`roadmap-release.js`, `run-record.mjs`), sem arquivo em comum.

Abreviações: `PC` = `plugins/productivity-tools/skills/plan-coordinator`.

Regras para toda tarefa: prova vermelha antes e verde depois. Casos de caracterização ficam verdes antes e são marcados assim no teste: `apply --events` de vários commits, `commitBody` em `resumeArgs`, `%b` vazio sem `commitBody`; a prova vermelha da tarefa é dada pelos demais. Também: nada em `plugins/productivity-tools/lib/` nem nos blocos `<embed>` de `coordinator.js:32-1107`; sem bump de versão, push ou tag; `AGENTS.md` é symlink (não editar); repositório público; comandos com `< /dev/null`. `PC/workflow/size.test.mjs` proíbe no `coordinator.js` as palavras `process`, `Buffer` e `crypto` fora de comentários (inclusive em strings). Depois de cada tarefa que toca o `coordinator.js` (2, 3 e 4), medir o tamanho em caracteres LF (último check da tarefa): teto 95.000 (DEC-044; partida 90.087). Se não couber, parar com BLOCKED pedindo DEC, sem mover código para lib compartilhada.

## Tarefas

### Tarefa 1: commit-step com corpo e modo de lote

Arquivo base: `PC/scripts/commit-step.mjs` (`parseArgs` em `:22-34`, `run` em `:36-57`). Testes primeiro: casos diretos do script em `PC/workflow/flow.test.mjs`, junto dos E72 (`:861-943`, mesmos ajudantes `put`, `headSha`, `countCommits`), e dois casos em `PC/scripts/progress.test.mjs` (ajudantes `sandbox`, `initSandbox`, `payloadOf` em `:1469-1476`).

Interface:

- Modo de passo único: ganha `--body <texto>` opcional. Com corpo não vazio, `git commit -m <assunto> -m <corpo>` no lugar do `-m` único de `:48`; sem ele, o comando e a saída ficam como hoje.
- Modo de lote: `--root <dir> --batch <carga> --progress <progress.mjs> --state <progress.json> --nonce <n>`. Carga: JSON codificado em URI com `{ expect, events, at, body, steps: [{ n, subject, grep, files }], digest }`, `digest` = `fnv1a(JSON.stringify(canon(resto)))` (R1). Carga ilegível, digest errado, `steps` vazio ou passo sem prefixo ou arquivos: uso errado (saída 2), nenhum git roda.
- Passos em ordem crescente de `n`, cada um pela `run` de hoje com o corpo; na primeira falha para.
- Depois: `events` recebidos mais um `{ type: 'commit', step, sha, at }` por passo commitado; lista vazia dá `apply: null`; senão roda `node <progress> apply <state> --events <carga> --nonce <n> --json` como filho (`progress.mjs:440-466`), com a carga `{ expect, events, digest }` calculada por `fnv1a` e `canon` de `lib/plan-digest.mjs` (só importar).
- Saída, uma linha: `{ ok, commits: [{ n, sha, subject, committed }], failed: { n, stage, error } | null, apply }`. `subject` cortado ao tamanho do prefixo do passo (`null` continua `null`); `apply` é o objeto assinado do filho, literal, ou `null` se o filho não imprimiu JSON. Linha acima de `MAX_COPY_BYTES` sai com `apply: null` (R2). `ok` é verdadeiro sem `failed` e com `apply.ok === true` (ou sem eventos); saída 0 se `ok`, 1 se não.
- Atualizar o cabeçalho de comentários e a mensagem de uso (`:2-5`, `:13`).

Casos em `flow.test.mjs`: `--body` no passo único aparece em `git log --format=%b`; lote com `expect` vencido (os commits saem, `apply.code` é `concurrent-change`, o arquivo de estado não muda) e um segundo lote acha os mesmos `sha` com `committed: false`; falha no segundo de três passos (o primeiro commitado e com evento gravado, o terceiro não roda, `failed` com `n: 2` e o estágio); digest de carga errado não commita. Nos casos que gravam eventos, os passos chegam a `pass` pelos `events` da própria carga ou por um `apply` anterior (o evento `commit` é recusado fora de `pass`, `progress-state.mjs:492`).

Casos em `progress.test.mjs`: `init`, passos levados a `pass`, lote com corpo, e o `sha` relido de cada passo é o do git, com o corpo em `%b`; `apply --events` com eventos `commit` de vários passos montados como o lote monta grava cada `sha`.

Commit: `feat(plan-coordinator): commit-step com corpo e modo de lote (E127)`.

### Tarefa 2: o coordinator commita a onda num lote e leva o commitBody

Arquivos: `PC/workflow/coordinator.js` e `PC/workflow/flow.test.mjs`.

`validateArgs` (`coordinator.js:1121-1146`): `args.commitBody` opcional, string de até 1.000 caracteres sem caractere de controle além de `\n` e com `encodeURIComponent(JSON.stringify(commitBody)).length` até 3.000; acima disso, `error` antes de qualquer chamada; o resto também dá erro antes de qualquer chamada, como `args.test` (`:1144`). `resumeArgs` (`:1357-1361`) não muda. Listar `commitBody` em `ARGS` (`coordinator.js:17-25`) e em `meta.whenToUse`.

Orçamento: extrair de `flushChunk` a conferência (`checkSigned` -> `ok`/digest -> releitura) num ajudante usado pelos dois (`flushChunk` e o lote), sem mudar rótulos. Se o tamanho do `coordinator.js` passar de 93.500 ao fim da tarefa 2, parar com BLOCKED antes da tarefa 3.

`commitSteps` (`:1622-1644`) passa a mandar `commit:w<S.run.wave>` (R3), com `writes`, `json`, fase `Commit`, haiku low. O comando leva a carga da tarefa 1 com `expect = stateDigest(DISK)`, `events: []` (a fila é gravada antes, DEC-045), `at = NOW`, `body = A.commitBody` ou string vazia; a codificação é a de `eventsPayload` (`:1244-1248`), reaproveitada num ajudante comum.

Divisão (R4 da spec, R4 deste plano): com eventos na fila, `flush` antes (rótulo `apply:commit-w<onda>`) e lote sem eventos prévios (DEC-045). Se o lote não cabe em `CMD_CAP`, ou a saída estimada `1200 + soma(100 + utf8Length(prefixo))` passa de `MAX_COPY_BYTES`, lotes consecutivos `commit:w<onda>-<k>` (k a partir de 1), só a partição dos passos é calculada antes do primeiro envio; `expect`, `at` e `events` de cada lote saem de `DISK`, `NOW` e da fila no momento do envio, depois da conferência do lote anterior; nenhum lote leva eventos prévios. Um passo que sozinho não cabe é enviado e recusado pelo `runCmd` (`:1349-1354`).

Conferência de cada lote (R5):

1. A linha só é legível se cabe em `copyFits`, tem `commits` em lista e `exit` é 0 com `ok: true` ou 1 com `ok` diferente de `true`.
2. Os commits são confirmados em ordem contra os passos enviados (mesmo `n`, e a regra de `:1635` para `sha`, `subject` e `committed`); para no primeiro não confirmado. Cada confirmado entra na fila com `queue({ type: 'commit', step, sha })` e sai de `again`.
3. Sem nenhum evento na fila, não há o que conferir. Senão `want` vem de `applyEvents(DISK, fila, NOW)`.
4. `checkSigned(apply, nonce, 'apply')` confere: `ok` diferente de `true` segue `:1439-1442` literalmente (`concurrent-change` vira `state-divergence`, outro código vira `failWith`); `stateDigest` diferente de `want` vira `state-divergence`; igual atualiza `DISK`, `NOW` e a fila como `written` (`:1431`).
5. Não confere: relê como `:1446-1451`. Digest `want`: aceita; digest de antes: atualiza `NOW` e faz `flush` normal; outro: `state-divergence`; releitura falha: `failWith`.
6. Só então, havendo `failed` ou passo não confirmado, devolve `failWith` com o passo e o estágio (`output` quando não há `failed` legível), na forma de `:1636`, e não manda os lotes seguintes.

Testes em `flow.test.mjs`, mantendo todos os nomes:

- `:285-314`: uma chamada `commit:w1` com T1 e T2 e uma `commit:w2` com T3, cada uma fora de `parallel` e depois dos retornos e da revisão da sua onda, uma `apply:commit-w1` antes de `commit:w1` (veredito de T2 na fila), nenhuma antes de `commit:w2` e nenhuma depois de lote algum; arquivos exatos por commit, ordem de `n` e `sha` relido.
- `:557-569`: matar `commit:w1`, devolvendo antes ao `progress.json` os bytes que tinha antes da chamada (o executor simulado já rodou o lote, `:186-187`; um gancho de runner que guarda os bytes depois de cada chamada basta). T1 sem `sha` no estado morto, retomada sem commit duplicado.
- `:708-721`, `:945-958` e `:973-993`: rótulo `commit:w1` e linhas falsas no formato do lote; nos casos de saída ruim, restaurar os bytes do estado do mesmo modo (R5), que são os de depois do `flush`, com o veredito já gravado.
- Novos: morte dentro de um lote numa onda com passo revisado (estado devolvido aos bytes de depois do `flush`): a retomada não despacha revisão de passo já commitado e não cria commit duplicado; falha no segundo passo (evento do primeiro gravado, terceiro não commitado, erro com T2 e o estágio); `apply` adulterado cai na releitura e a execução termina; `apply` assinado com `ok: false` (`concurrent-change` dá `state-divergence`; outro código dá `error`); fixture `two-waves` lançada com `commitBody` de duas linhas (corpo em `%b` de cada commit de passo; sem o argumento, `%b` vazio); `commitBody` de 1.001 caracteres, com `\r` ou de 1.000 caracteres `ç` (codificado acima de 3.000) devolve `error` sem chamada; uma parada devolve `commitBody` em `resumeArgs`; com `sandbox({ plan: widePlan(8), id: 'P'.repeat(1000) })` (ondas de até 4 passos; só o id longo estoura os 6.000 do comando e a estimativa de saída) o lote se divide em `-1`, `-2` com todo comando até 6.000 caracteres; na `two-waves`, a linha real do lote não passa da estimativa.

Commit: `feat(plan-coordinator): commits da onda num lote, com commitBody (E127)`.

### Tarefa 3: varredura de retomada com um git status

Arquivos: `PC/scripts/commit-step.mjs`, `PC/workflow/coordinator.js`, `PC/workflow/flow.test.mjs`.

Script: `--root <dir> --dirty <carga>`, carga `[{ n, files }]` codificada em URI. Para cada passo, roda `git --literal-pathspecs status --porcelain -- <arquivos do passo>` e marca o passo se a saída não for vazia. O git casa os caminhos, então entradas com `./`, pasta, `//` ou caminho absoluto dentro da raiz contam como antes, e uma renomeação marca o passo que lista qualquer um dos dois caminhos. Imprime `{ ok: true, dirty: [n...] }`, sem repetição e em ordem (DEC-046). Erro do git: `{ ok: false, stage: 'status', error }`, saída 1. Carga inválida: saída 2.

`sweepCommitted` (`coordinator.js:1610-1620`): mantém os filtros de `:1615-1616`, junta os candidatos e manda uma chamada `sweep:git-status` (fase `Commit`, `json`), dividida em partes consecutivas `sweep:git-status-<k>` quando passa de `CMD_CAP`; sem candidatos, nenhuma chamada. Com `exit` 0, `ok: true` e `dirty` em lista, só os passos de `dirty` vão para `again`. Com qualquer outra saída, todos os passos daquela parte vão para `again`, e o lote de commit os confirma pelo assunto sem commit novo.

Testes em `flow.test.mjs`: retomada com dois passos commitados e um arquivo alterado faz uma só chamada `sweep:git-status`, nenhuma `T<n>:git-status`, e só o dono volta a ser commitado; direto no script, arquivo listado por dois passos marca os dois, renomeação (feita no teste com `git mv`) marca pelos dois caminhos, nome com caracteres de glob é literal; entradas `./src/a.mjs`, `src/dir`, `src/dir/`, `src//a.mjs` e caminho absoluto, com o arquivo alterado, marcam o passo; saída ilegível da varredura manda os passos da parte ao lote, que não cria commit duplicado.

Commit: `feat(plan-coordinator): varredura de retomada com um git status (E127)`.

### Tarefa 4: fatias do estado assinado em paralelo

Arquivos: `PC/workflow/coordinator.js`, `PC/workflow/flow.test.mjs` e `PC/workflow/slices.test.mjs`.

`readSigned` (`coordinator.js:1389-1419`): o laço de três tentativas de uma fatia (`:1395-1407`) vira uma função de `k` e do nonce da primeira tentativa, com os mesmos rótulos, modelos e esforços. A fatia 0 é lida sozinha. Com `slices` maior que 1, os nonces das fatias 1..n-1 saem de `sliceNonce()` (`:1348`) de forma síncrona em k crescente antes do primeiro `await`, e as fatias vão num único `parallel(...)`. Resultado nulo conta como falha `slice k: no answer`; havendo falhas, devolve o motivo da de menor k; a rodada de releitura (`:1391`) não muda. Com uma fatia só, nenhum `parallel` com chamadas.

Teste em `flow.test.mjs`, sobre o estado grande de `:636-650`: `read-slice1..n-1` no mesmo `par` não nulo, `read-slice0` com `par` nulo e `seq` menor. Os testes `:396-398` passam sem mudança. Em `PC/workflow/slices.test.mjs`, só a ordem esperada do teste da fatia resumida (`:261`) muda para `[...Array.from({ length: total }, (_, k) => k), K]`, porque a repetição de K sai depois das primeiras tentativas de todas as fatias (DEC-037, DEC-047); as outras asserções dele ficam.

Commit: `feat(plan-coordinator): fatias do estado lidas em paralelo (E127)`.

### Tarefa 5: SKILL.md passa o commitBody

Arquivos: `PC/SKILL.md` e `PC/scripts/prose-budget.test.mjs`.

Teste primeiro: em `prose-budget.test.mjs`, a lista de argumentos do lançamento contém `commitBody`, e o `SKILL.md` diz antes da fronteira que ele vem das `constraints` e é omitido quando o plano não exige corpo. Depois, no `SKILL.md:27`: a lista vira `{ plan, state, runToken, progress, test, commitBody }`, e a frase que termina em "full test command as `test`" ganha a continuação: ", and as `commitBody` the commit body the plan's `constraints` require on task commits, copied literally (omit it when the plan requires none; at most 1,000 characters and 3,000 once URI-encoded as JSON, no control characters but newlines)". O orçamento de 6.000 bytes LF continua valendo (hoje 4.062).

Commit: `docs(plan-coordinator): commitBody no lançamento (E127)`.

Passo do orquestrador, não do implementador (`.claude/rules/skills.md`), depois desta tarefa e sem `claude -p`: um subagente segue o `PC/SKILL.md` ao pé da letra sobre um plano de `docs/plans/` cujas `constraints` exigem a linha `Co-Authored-By` (por exemplo `docs/plans/pos-2-2-0-E32/plan.md`, conferindo que a exigência está nas `constraints`), monta os argumentos do lançamento com `commitBody` sem lançar o workflow, grava a saída num diretório descartável fora do repositório com cada ambiguidade encontrada; depois, uma revisão adversarial somente leitura do resultado.

### Tarefa 6: Verificação final

Sem mudança de código. Rodar a suíte inteira, o `embed.mjs --check` dos 5 alvos, o lint e a validação do plugin e conferir que nada em `lib/`, nas versões ou fora do escopo mudou. Antes do commit de qualquer correção, o orquestrador também roda `/marketplace-tools:validate-plugin`. A mudança de rótulos e quantidade de chamadas fica para o lote pago do E128; nada é publicado antes dele.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E127",
  "title": "coordinator: commit de vários passos, corpo de commit e fatias em paralelo",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-10-4/",
  "constraints": [
    "node --test; comandos que podem esperar stdin rodam com < /dev/null.",
    "coordinator.js até 95.000 caracteres LF (DEC-044), medido depois de cada tarefa que o toca; se não couber, parar e pedir DEC.",
    "Se o coordinator.js passar de 93.500 caracteres LF ao fim da tarefa 2, parar com BLOCKED antes da tarefa 3.",
    "Casos de caracterização (apply --events de vários commits, commitBody em resumeArgs, %b vazio sem commitBody) ficam verdes antes e são marcados assim no teste; a prova vermelha da tarefa é dada pelos demais.",
    "Nenhuma mudança em plugins/productivity-tools/lib/ nem nos blocos <embed> do coordinator.js; nenhuma mudança em progress.mjs, no formato plan/1 nem no plan-author.",
    "Prose budget do plan-coordinator até 6.000 bytes LF antes do lançamento (prose-budget.test.mjs).",
    "Não remover o modo de passo único do commit-step.mjs; não trocar modelo nem esforço de nenhuma chamada; nenhum teste removido.",
    "Sem bump de versão, sem push nem tag; AGENTS.md é symlink; repositório público.",
    "Cada tarefa tem no máximo 4 arquivos e prova vermelha antes e verde depois.",
    "Mensagens de commit no formato type(scope): description, terminando com a linha Co-Authored-By."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "commit-step com corpo e modo de lote",
      "deps": [],
      "files": {
        "create": [],
        "modify": ["plugins/productivity-tools/skills/plan-coordinator/scripts/commit-step.mjs"],
        "test": [
          "plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs",
          "plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs"
        ]
      },
      "writes": [],
      "score": { "ambiguity": 0, "reasoning": 2, "blast": 1, "verifiability": 0 },
      "produces": ["commit-step.mjs --root --batch --progress --state --nonce -> { ok, commits, failed, apply }"],
      "consumes": [],
      "covers": ["AC1", "AC2", "C1", "C2"],
      "testFirst": true,
      "checks": [
        { "cmd": "node --test plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs < /dev/null", "expect": "exit 0" }
      ],
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false
    },
    {
      "n": 2,
      "title": "o coordinator commita a onda num lote e leva o commitBody",
      "deps": [1],
      "files": {
        "create": [],
        "modify": ["plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js"],
        "test": ["plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs"]
      },
      "writes": [],
      "score": { "ambiguity": 1, "reasoning": 2, "blast": 2, "verifiability": 0 },
      "produces": ["args.commitBody -> corpo dos commits de passo"],
      "consumes": [{ "task": 1, "sig": "commit-step.mjs --root --batch --progress --state --nonce -> { ok, commits, failed, apply }" }],
      "covers": ["AC1", "AC2", "C3", "C4", "C5"],
      "testFirst": true,
      "checks": [
        { "cmd": "node --test plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs plugins/productivity-tools/skills/plan-coordinator/workflow/gate.test.mjs plugins/productivity-tools/skills/plan-coordinator/workflow/size.test.mjs plugins/productivity-tools/skills/plan-coordinator/workflow/slices.test.mjs plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs < /dev/null", "expect": "exit 0" },
        { "cmd": "node -p \"require('fs').readFileSync('plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js','utf8').replace(/\\r\\n/g,'\\n').length\" < /dev/null", "expect": "número até 93500; acima disso, BLOCKED antes da tarefa 3" }
      ],
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false
    },
    {
      "n": 3,
      "title": "varredura de retomada com um git status",
      "deps": [2],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/plan-coordinator/scripts/commit-step.mjs",
          "plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js"
        ],
        "test": ["plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs"]
      },
      "writes": [],
      "score": { "ambiguity": 0, "reasoning": 1, "blast": 1, "verifiability": 0 },
      "produces": [],
      "consumes": [],
      "covers": ["AC2"],
      "testFirst": true,
      "checks": [
        { "cmd": "node --test plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs plugins/productivity-tools/skills/plan-coordinator/workflow/gate.test.mjs plugins/productivity-tools/skills/plan-coordinator/workflow/size.test.mjs plugins/productivity-tools/skills/plan-coordinator/workflow/slices.test.mjs < /dev/null", "expect": "exit 0" },
        { "cmd": "node -p \"require('fs').readFileSync('plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js','utf8').replace(/\\r\\n/g,'\\n').length\" < /dev/null", "expect": "número até 95000" }
      ],
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false
    },
    {
      "n": 4,
      "title": "fatias do estado assinado em paralelo",
      "deps": [3],
      "files": {
        "create": [],
        "modify": ["plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js"],
        "test": ["plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs", "plugins/productivity-tools/skills/plan-coordinator/workflow/slices.test.mjs"]
      },
      "writes": [],
      "score": { "ambiguity": 0, "reasoning": 1, "blast": 1, "verifiability": 0 },
      "produces": [],
      "consumes": [],
      "covers": ["AC3"],
      "testFirst": true,
      "checks": [
        { "cmd": "node --test plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs plugins/productivity-tools/skills/plan-coordinator/workflow/slices.test.mjs plugins/productivity-tools/skills/plan-coordinator/workflow/size.test.mjs plugins/productivity-tools/skills/plan-coordinator/workflow/gate.test.mjs < /dev/null", "expect": "exit 0" },
        { "cmd": "node -p \"require('fs').readFileSync('plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js','utf8').replace(/\\r\\n/g,'\\n').length\" < /dev/null", "expect": "número até 95000" }
      ],
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false
    },
    {
      "n": 5,
      "title": "SKILL.md passa o commitBody",
      "deps": [2],
      "files": {
        "create": [],
        "modify": ["plugins/productivity-tools/skills/plan-coordinator/SKILL.md"],
        "test": ["plugins/productivity-tools/skills/plan-coordinator/scripts/prose-budget.test.mjs"]
      },
      "writes": [],
      "score": { "ambiguity": 0, "reasoning": 0, "blast": 1, "verifiability": 1 },
      "produces": [],
      "consumes": [{ "task": 2, "sig": "args.commitBody -> corpo dos commits de passo" }],
      "covers": ["AC1"],
      "testFirst": true,
      "checks": [
        { "cmd": "node --test plugins/productivity-tools/skills/plan-coordinator/scripts/prose-budget.test.mjs plugins/productivity-tools/scripts/independence.test.mjs < /dev/null", "expect": "exit 0" }
      ],
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false
    },
    {
      "n": 6,
      "title": "Verificação final",
      "deps": [1, 2, 3, 4, 5],
      "files": { "create": [], "modify": [], "test": [] },
      "writes": [],
      "score": { "ambiguity": 0, "reasoning": 0, "blast": 0, "verifiability": 0 },
      "produces": [],
      "consumes": [],
      "covers": ["AC1", "AC2", "AC3"],
      "testFirst": { "exempt": "verificação: só roda suítes e conferências, sem mudar código" },
      "checks": [
        { "cmd": "node --test \"plugins/**/*.test.mjs\" \".claude/hooks/*.test.mjs\" \"tools/**/*.test.mjs\" < /dev/null", "expect": "exit 0" },
        { "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js < /dev/null", "expect": "exit 0" },
        { "cmd": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools < /dev/null", "expect": "exit 0" },
        { "cmd": "claude plugin validate plugins/productivity-tools < /dev/null", "expect": "exit 0" },
        { "cmd": "git diff --stat release/pos-2.10.4...HEAD -- plugins/productivity-tools/lib plugins/productivity-tools/.claude-plugin README.md < /dev/null", "expect": "exit 0 e saída vazia" }
      ],
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": true
    }
  ],
  "evidence": [
    {
      "ac": "AC1",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC3",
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
      "question": "A carga do lote leva digest próprio?",
      "decision": "Sim: além dos campos da spec, um digest fnv1a do resto, conferido pelo script antes de qualquer git.",
      "basis": "A spec pede a codificação como eventsPayload (coordinator.js:1244-1248), que assina a carga; sem o digest, uma cópia errada do comando pelo runner poderia commitar com assunto ou corpo alterado.",
      "alternative": "Carga só com expect, events, at, body e steps.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "O que o script imprime se a linha do lote passar de MAX_COPY_BYTES?",
      "decision": "A mesma linha com apply nulo; o coordinator então relê o estado e aceita pelo digest.",
      "basis": "O objeto apply inclui a próxima ação, de tamanho que o coordinator não prevê; sem os commits legíveis a execução pararia em state-divergence.",
      "alternative": "Imprimir a linha inteira e deixar a cópia falhar.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Que número de onda vai no rótulo do lote quando há passos de ondas anteriores a recommitar?",
      "decision": "A onda corrente do estado (S.run.wave), num lote só com todos os passos de stepsToCommit.",
      "basis": "stepsToCommit (coordinator.js:1260-1262) já mistura ondas e ordena por n; um lote por onda de origem criaria chamadas a mais.",
      "alternative": "Um lote por onda de origem dos passos.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Como estimar a saída de um lote antes de enviá-lo?",
      "decision": "1200 bytes de reserva mais 100 bytes e o prefixo em UTF-8 por passo, comparados com MAX_COPY_BYTES; um teste na fixture two-waves confere que a linha real não passa da estimativa. O commitBody é aceito só com até 1.000 caracteres e com encodeURIComponent(JSON.stringify(commitBody)).length até 3.000; acima disso, error antes de qualquer chamada. Um passo que mesmo assim não caiba sozinho no comando é recusado e a execução para com erro.",
      "basis": "Uma entrada de commit tem cerca de 85 bytes mais o prefixo, o apply de sucesso cerca de 250 e o erro é cortado em 400 caracteres (commit-step.mjs:9); o excesso raro é coberto por R2. O limite de 1.000 caracteres do commitBody é o da spec; o de 3.000 codificados vem da revisão do plano, porque texto acentuado cresce até seis vezes na codificação e o comando tem 6.000 caracteres.",
      "alternative": "Número fixo de passos por lote.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "O que fazer quando a linha inteira do lote é ilegível ou um commit não confere?",
      "decision": "Confirmar só o que confere, conferir o estado em disco pela regra do apply (releitura: aceita, flush normal ou state-divergence) e só então falhar com o passo e o estágio output. Os testes E41 T3 N1 e E72 R3 restauram os bytes do estado para simular o script que não gravou, mantendo nomes e asserções de erro.",
      "basis": "O lote grava o estado no mesmo processo; falhar sem reconciliar faria o flush final escrever sobre um digest vencido. No executor simulado o script roda inteiro antes do gancho (flow.test.mjs:186-187).",
      "alternative": "Falhar direto e descartar a fila.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "Como a varredura casa caminhos exatos quando há diretório não rastreado?",
      "decision": "Substituído pela DEC-046: com um git status por passo, qualquer saída não vazia marca o passo, e o modo --dirty não precisa de --untracked-files=all.",
      "basis": "Sem a opção o porcelain pode resumir um diretório não rastreado numa entrada só, que não é igual a nenhum arquivo listado.",
      "alternative": "Casar por prefixo de diretório.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R7",
      "question": "Qual a nota de versão sobre commitBody e onde ela fica?",
      "decision": "Texto para o release da 2.13.0, sem arquivo editado neste card: \"plan-coordinator: argumento opcional commitBody leva o corpo exigido pelo plano aos commits de passo; os commits de uma onda saem num lote (commit:w<onda>), a retomada faz um git status só e as fatias do estado são lidas em paralelo.\"",
      "basis": "O card não faz bump de versão nem publica (DEC-015, DEC-042) e o roadmap não é editado pelo plano.",
      "alternative": "Editar o README agora.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
