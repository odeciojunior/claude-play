# Spec E127 -- coordinator: commit de vários passos, corpo de commit e fatias em paralelo

## Intenção

Card E127 do roadmap `docs/plans/roadmap-pos-2-10-4/` (fase 2.13.0; REQ-018, REQ-024, REQ-027, REQ-052, REQ-053; plano-fonte `docs/plans/2026-12-03-plano-release-pos-2-10-4.md`, N10, linha 202). Hoje o `plan-coordinator` gasta duas chamadas `script-runner` por passo commitado (o commit e a gravação do evento), uma chamada por passo na varredura de retomada, lê as fatias do estado assinado em série e grava commits só com o assunto, perdendo o corpo que o plano exige (PT-046, por exemplo a linha `Co-Authored-By`). Este card junta os commits de uma onda e a gravação dos seus eventos num só processo, faz a varredura com um `git status` só, leva o corpo do commit até o git e lê as fatias 1..n-1 em paralelo.

## Escopo

Dentro:

- `plugins/productivity-tools/skills/plan-coordinator/scripts/commit-step.mjs`: modo de lote (vários passos, corpo, evento aplicado no mesmo processo) e modo de varredura (um `git status`).
- `plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js`: `commitSteps`, `sweepCommitted`, `readSigned`, `validateArgs` e o argumento novo `commitBody`. Todo o código novo fica fora dos blocos `<embed>` (`coordinator.js:32-1107`).
- `plugins/productivity-tools/skills/plan-coordinator/SKILL.md` (linha 27): uma frase sobre `commitBody`.
- Testes: `workflow/flow.test.mjs` e `scripts/progress.test.mjs`.
- `workflow/slices.test.mjs` roda sem regressão depois da mudança em `readSigned`; o único ajuste é a ordem esperada no teste da fatia resumida (`slices.test.mjs:261`), que passa a ser 0..n-1 seguida da repetição de K, porque as primeiras tentativas das fatias 1..n-1 saem juntas antes da repetição (DEC-037, DEC-047); as outras asserções desse teste não mudam. A frase nova do `SKILL.md` passa pelo teste de comportamento de `.claude/rules/skills.md`: um subagente segue o `SKILL.md` ao pé da letra sobre um plano de `docs/plans/` cujas `constraints` exigem a linha `Co-Authored-By` e monta `commitBody` com ela. Esse é o elo de "Dado um plano que exige corpo de commit" que o teste de fixture não cobre.

Fora:

- Nenhuma mudança em `plugins/productivity-tools/lib/`. O `commit-step.mjs` só importa `lib/plan-digest.mjs` para ler, então nenhum alvo precisa de re-embed e o teto do `roadmap-release.js` (255.000) e o do `release-specplan.js` não são tocados.
- Nenhuma mudança no formato `plan/1` (`scripts/plan-tool.mjs:16-17`), no `progress.mjs` nem no `plan-author`.
- O lote pago que mede a mudança de chamadas fica no E128 (REQ-027); este card não roda execução paga.
- Sem push, tag nem bump de versão (DEC-015, DEC-042).

O que não fazer: não subir o orçamento do `coordinator.js` além de 95.000 caracteres LF (DEC-044; `flow.test.mjs:856-859`). Se o card não couber, pare e peça DEC, não mova código para lib compartilhada. Não remova o modo de passo único do `commit-step.mjs`, que os testes E72 (`flow.test.mjs:862-912`) exercem. Não troque modelo nem esforço de nenhuma chamada.

## Design

**Teto (REQ-018).** O teto já está decidido pela DEC-044: orçamento de 95.000 caracteres LF, conferido em `flow.test.mjs:856-859`. O teto duro de 120.000 continua em `size.test.mjs:14`. Medido hoje: 90.087 caracteres LF, então a folga é de 4.913. O plano mede o tamanho depois de cada tarefa que toca o `.js`. O código de varredura e de lote vai para o `commit-step.mjs`, que não é embutido, e o `.js` fica só com a montagem do comando e a conferência da saída.

**AC1, corpo de commit (REQ-052, PT-046).** O plano `plan/1` não tem campo para o corpo do commit (`plan-tool.mjs:16-17`). Nos planos deste repositório, a exigência vem como texto em `constraints` (por exemplo "terminam com a linha Co-Authored-By"). Por isso entra um argumento opcional de lançamento, `commitBody` (R1). `validateArgs` (`coordinator.js:1121-1146`) aceita uma string de até 1.000 caracteres, com `encodeURIComponent(JSON.stringify(commitBody)).length` até 3.000, sem caracteres de controle, exceto `\n`, e recusa o resto com `status: 'error'`, como faz com `args.test` (`:1144`). `resumeArgs` (`:1357-1361`) já devolve o argumento na retomada, porque só retira `runToken`, `authorizeExternal` e `answers`. O `commit-step.mjs` recebe o corpo e chama `git commit -m <assunto> -m <corpo>` no lugar do `-m` único de `commit-step.mjs:48`; sem corpo, o comando fica como hoje. O modo de passo único ganha `--body` opcional. O `SKILL.md:27` passa a listar `commitBody` em `{ plan, state, runToken, progress, test, commitBody }`: o corpo que as `constraints` do plano exigem nos commits de tarefa, literal, omitido quando o plano não exige nenhum. O teste de prosa (`scripts/prose-budget.test.mjs`) continua abaixo de 6.000 bytes (hoje 4.062). Teste em `flow.test.mjs`: um plano de fixture lançado com `commitBody` produz commits de passo cujo `git log --format=%b` traz o corpo, e um lançamento sem ele mantém o corpo vazio. Teste em `progress.test.mjs`: o estado criado por `init` e relido depois de commits com corpo registra o mesmo `sha` que o git.

**AC2, vários passos num processo (REQ-024).** O `commit-step.mjs` ganha o modo de lote: `--root <dir> --batch <carga> --progress <progress.mjs> --state <progress.json> --nonce <n>`. A carga é JSON codificado em URI, como `eventsPayload` (`coordinator.js:1245-1248`), com os campos `{ expect, events, at, body, steps: [{ n, subject, grep, files }] }`. O script commita os passos em ordem crescente de `n`, cada um com a função `run` de hoje (`commit-step.mjs:36-57`) e o corpo. Na primeira falha ele para, e nenhum passo depois dela roda. Em seguida, no mesmo processo, monta a carga de `apply` com `expect`, os `events` recebidos (os eventos já enfileirados no coordinator) e um `{ type: 'commit', step, sha, at }` por passo commitado. O digest é calculado com `fnv1a` e `canon` de `lib/plan-digest.mjs`. O script roda `node <progress.mjs> apply <state> --events <carga> --nonce <n> --json` (`progress.mjs:440-452`) como filho e imprime uma linha: `{ ok, commits: [{ n, sha, subject, committed }], failed: { n, stage, error } | null, apply: <objeto assinado do progress, literal> | null }`. No lote, `subject` vem cortado ao tamanho do prefixo do passo (R3), para a linha caber em `MAX_COPY_BYTES` (`coordinator.js:822`). No `coordinator.js`, `commitSteps` (`:1622-1644`) passa a mandar uma chamada por lote, com o rótulo `commit:w<onda>` (sufixo `-<k>` quando o lote se divide). Ela confere cada commit como faz hoje em `:1635` e enfileira localmente os eventos `commit` dos passos confirmados. Depois compara o `apply` com `checkSigned` (`:1059-1067`) e o `stateDigest` esperado, calculado por `applyEvents(DISK, ...)`. Se conferir, atualiza `DISK`, `NOW` e a fila como `written` em `flushChunk` (`:1431`). Se não conferir, relê o estado como o ramo de releitura de `flushChunk` (`:1446-1451`): com o digest esperado, a gravação é aceita; com o digest de antes, faz `flush` normal; com qualquer outro, para com `state-divergence`. Uma falha em `failed` vira `failWith` com o passo e o estágio, como em `:1636`, depois que os eventos dos passos anteriores já estão gravados. Havendo eventos na fila (o veredito de revisão da onda, por exemplo), o coordinator faz `flush` antes do lote e manda o lote sem eventos prévios: uma morte, recusa ou divergência depois dos commits nunca deixa no disco um passo commitado como `review-owed`. Quando o lote não cabe em `CMD_CAP`, ou quando a saída estimada não cabe em `MAX_COPY_BYTES`, divide os passos em lotes consecutivos (R4). A retomada depois de uma morte entre o commit e o evento continua achando o commit pelo assunto (`commit-step.mjs:50-54`; `flow.test.mjs:557-568`). Testes em `flow.test.mjs`: o teste de `:285-299` deixa de contar um `T<n>:commit` e um `apply:commit-T<n>` por passo. Ele passa a conferir uma chamada `commit:w1` com T1 e T2 e uma `commit:w2` com T3, cada uma fora de `parallel` e depois dos retornos e da revisão da sua onda, sem chamada `apply` de commit depois delas, cada commit com exatamente os arquivos do seu passo e na ordem de `n`, e o `sha` de cada passo no estado relido. O teste de `:557-568` passa a matar a chamada `commit:w1` e, antes de lançar o erro, devolve ao `progress.json` os bytes que ele tinha antes dessa chamada, porque o executor simulado (`flow.test.mjs:186-187`) roda o lote inteiro, `apply` incluído, antes do gancho `runner`. O teste continua conferindo que o estado morto não tem `sha` em T1 e que a retomada não cria commit duplicado. Em `flow.test.mjs` entra também um caso direto do modo de lote com `expect` vencido: os commits saem, o `apply` devolve `concurrent-change` sem gravar, e um segundo lote acha os mesmos commits com `committed: false`. Os dois mantêm o nome (nenhum teste é removido). Entram também casos novos do modo de lote: falha no segundo passo grava o evento do primeiro e não commita o terceiro; uma saída de `apply` adulterada cai na releitura. Em `progress.test.mjs`: um `apply --events` com eventos `commit` de vários passos, montados como o lote monta, grava o `sha` de cada um. Um `apply` do lote que confere em `checkSigned` mas traz `ok: false` segue `flushChunk` (`coordinator.js:1439-1442`) literalmente: `concurrent-change` vira `state-divergence`, e qualquer outro código vira `failWith`. Os commits já feitos ficam para a retomada achar pelo assunto.

**Varredura com um `git status` (REQ-024).** `sweepCommitted` (`coordinator.js:1610-1620`) hoje roda um `git status --porcelain` por passo commitado (rótulo `T<n>:git-status`). Passa a mandar uma chamada só, `sweep:git-status`, ao modo `--dirty <carga>` do `commit-step.mjs`. A carga é `[{ n, files }]`. O script roda, num só processo, um `git --literal-pathspecs status --porcelain -- <arquivos do passo>` por passo, como a varredura por passo de antes, e marca o passo cuja saída não é vazia. Quem casa os caminhos é o git, então `./a`, `dir`, `dir/`, `a//b` e caminho absoluto dentro da raiz contam como antes. Imprime `{ ok, dirty: [n...] }` (R2); uma falha do git em qualquer passo dá `{ ok: false, stage: 'status', error }`, saída 1. O coordinator põe em `again` os passos de `dirty`. Um arquivo listado por dois passos commitados e alterado põe os dois em `again`, como a varredura por passo de hoje. Em falha ou saída fora do formato, todos os passos daquela parte vão para `again`. O lote de commit não acha nada a commitar num passo sem mudança, acha o commit dele pelo assunto (`committed: false`, mesmo `sha`) e não cria commit duplicado. Uma falha real do git para a execução com `failWith` em vez de passar calada (DEC-046). Se a carga passar de `CMD_CAP`, ela se divide em partes. Teste em `flow.test.mjs`: uma retomada com dois passos commitados e um arquivo alterado faz uma só chamada `sweep:git-status`, e só o passo dono do arquivo volta a ser commitado. Direto no script, um passo com `./src/a.mjs`, `src/dir/` ou caminho absoluto e arquivo alterado sai em `dirty`; uma saída ilegível da varredura recommita os passos da parte sem commit novo.

**AC3, fatias em paralelo (REQ-053).** `readSigned` (`coordinator.js:1389-1419`) lê a fatia 0 sozinha, porque é ela que traz `slices`. Depois despacha as fatias 1..n-1 num único `parallel(...)`. Cada fatia mantém o seu laço de três tentativas (`:1395-1407`), os mesmos rótulos `-slice<k>` e `-slice<k>-retry<t>`, o mesmo modelo (haiku nas tentativas 1 e 2, sonnet na 3) e o mesmo esforço. Os nonces das primeiras tentativas são tirados de `sliceNonce()` (`:1348`) de forma síncrona e em k crescente, antes do primeiro `await`, então os comandos do caminho feliz são os mesmos da versão em série. Com uma fatia só, nenhum `parallel` sai com chamadas e a leitura é a de hoje. Um resultado nulo de `parallel` conta como fatia falha com o motivo `slice k: no answer`. Havendo falhas, a leitura devolve o motivo da de menor k, e a rodada de releitura (`:1391`) continua como está. É o desenho que o E120 aplicou ao `readSlices` do `roadmap-release.js` (`docs/plans/pos-2-10-4-E120/spec.md`, seção 3), sob a DEC-037. Teste em `flow.test.mjs`: no estado grande do teste de `:636-646`, as chamadas `read-slice1..n-1` estão no mesmo `par` do executor simulado (`flow.test.mjs:167-214`), e `read-slice0` está fora dele e antes. O teste de `:396-398` (só a fatia que voltou errada se repete) continua verde sem mudança de rótulo.

**Chamadas contadas (REQ-027), declaradas.** No caminho feliz, todas as chamadas que mudam são `script-runner` em haiku com esforço low, e nenhum modelo ou esforço muda.

- Commits de uma onda com N passos: saem N chamadas `T<n>:commit` e as N chamadas `apply:commit-T<n>` que vinham depois de cada uma. Entra 1 chamada `commit:w<onda>`, ou mais quando o lote se divide (R4), e mais 1 `apply:commit-w<onda>` antes do lote quando há eventos na fila (na prática, em toda onda com passo revisado).
- Varredura de retomada com K passos commitados: saem K chamadas `T<n>:git-status` e entra 1 `sweep:git-status`.
- Fatias: mesmos rótulos, modelos, esforços e quantidade; só a concorrência muda (DEC-037). No caminho de falha de uma leitura com mais de uma fatia, as fatias seguintes já foram despachadas e podem gastar até 3·(n−1−k) chamadas a mais numa rodada, como a DEC-037 aceitou no `roadmap-release`.

As mudanças de rótulo e de quantidade são mudança em chamada contada. Pelo REQ-027, elas entram no lote pago da 2.13.0 (E128), e o card não publica nada antes dele.

## Deixado para o plano

- Quebra em tarefas, a ordem entre `commit-step.mjs`, `coordinator.js` e testes, e a medida do tamanho do `coordinator.js` depois de cada tarefa que o toca.
- A fórmula de estimativa da saída do lote contra `MAX_COPY_BYTES`, para decidir quando dividir (R4), medida na fixture `two-waves`.
- O texto exato da frase do `SKILL.md` e a nota de versão sobre `commitBody`.

```json data
{
  "schema": "spec/1",
  "id": "E127",
  "title": "coordinator: commit de vários passos, corpo de commit e fatias em paralelo",
  "mode": "interactive",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dado um plano que exige corpo de commit, quando o passo é commitado, então o corpo chega ao commit {verify: test; evidence: node --test plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dados vários passos de uma onda, quando commit-step roda, então commita num processo e aplica o evento de cada um {verify: test; evidence: node --test plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs}"
    },
    {
      "id": "AC3",
      "text": "Dada uma leitura fatiada no coordinator, quando roda no executor simulado, então as fatias são lidas em paralelo {verify: test; evidence: node --test plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "De onde o coordinator tira o corpo de commit que o plano exige?",
      "decision": "De um argumento opcional de lançamento, commitBody (string de até 1.000 caracteres e com encodeURIComponent(JSON.stringify(commitBody)).length até 3.000), que o SKILL.md preenche a partir das constraints do plano. A validação fica em validateArgs, e resumeArgs já o devolve na retomada.",
      "basis": "O plan/1 não tem campo para o corpo (plan-tool.mjs:16-17), e os planos o exigem em texto livre nas constraints. O argumento não toca plan-tool, progress.mjs nem lib embutida, e custa poucas linhas no coordinator.js.",
      "alternative": "Campo novo commitBody no plan/1, gravado no estado por progress.mjs init: muda o formato, o plan-author, a progress-state embutida e o estado de planos em andamento.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Como a varredura usa um git status só e liga cada caminho ao seu passo?",
      "decision": "Por um modo --dirty do commit-step.mjs: um git --literal-pathspecs status --porcelain por passo, num só processo, marcando o passo de saída não vazia, numa só chamada sweep:git-status. O casamento de caminhos fica com o git.",
      "basis": "Um git status cru copiado pelo runner traria caminhos entre aspas e sem NUL, e o casamento ficaria no coordinator.js, que tem folga de 4.913 caracteres. No script não embutido, o casamento é exato e não pesa no teto. Igualdade exata no script não achava ./a, dir/, a//b nem caminho absoluto, que o plan-tool aceita (revisão da tarefa 3; DEC-046).",
      "alternative": "Uma chamada git status --porcelain crua com todos os arquivos e o casamento das linhas no coordinator.js. Ou normalizar as entradas no script e deixar uma pasta casar o que fica abaixo dela: reimplementa o pathspec do git (absolutos, core.ignorecase no Windows) e pode divergir dele.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Como a saída de um lote de vários passos cabe no limite de cópia de 3.500 bytes?",
      "decision": "No modo de lote, o subject de cada commit vem cortado ao tamanho do prefixo do passo, que é o que o coordinator confere com startsWith. O objeto assinado do apply vem literal.",
      "basis": "A conferência do coordinator (coordinator.js:1635) só usa o prefixo. Com o subject inteiro (até 300 caracteres por passo, commit-step.mjs:8), uma onda larga passaria de MAX_COPY_BYTES (coordinator.js:822).",
      "alternative": "Manter o subject de até 300 caracteres e dividir em mais lotes.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "O que fazer quando um lote não cabe no comando ou na saída?",
      "decision": "Fazer flush da fila antes do lote sempre que houver eventos enfileirados. Se o lote não couber em CMD_CAP, ou se a saída estimada passar de MAX_COPY_BYTES, dividir os passos em lotes consecutivos com rótulo commit:w<onda>-<k>.",
      "basis": "Mantém o caminho comum numa chamada e não muda os limites de 6.000 caracteres de comando nem de 3.500 bytes de cópia, que outros testes conferem (flow.test.mjs:594). O veredito de revisão nunca viaja só no apply do lote: se ele não gravar depois dos commits, a retomada acharia o passo review-owed com diff HEAD..WORKTREE vazio (DEC-045).",
      "alternative": "Falhar o lote e voltar ao commit de passo único: devolve as 2N chamadas justamente nos planos grandes.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "As mudanças de rótulo e de quantidade de chamadas no caminho feliz pedem lote pago próprio do E127?",
      "decision": "Não. O card fica na fase 2.13.0, e o lote pago dessa fase (E128) mede a mudança. As fatias em paralelo seguem a DEC-037: o caminho feliz não muda rótulo, modelo nem esforço.",
      "basis": "REQ-027 cita o E127 e o E128. A fase 2.13.0 fecha com o lote pago lido, e a DEC-037 já classificou as fatias em paralelo no roadmap-release.",
      "alternative": "Rodar um lote pago só do E127 antes do E128.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": [],
  "externalEffects": [],
  "edgeCases": [
    {
      "id": "C1",
      "input": "Lote de três passos em que o commit do segundo falha no estágio add.",
      "expected": "O primeiro passo fica commitado e com o evento commit gravado, o terceiro não roda, e o run devolve error com o passo T2 e o estágio add."
    },
    {
      "id": "C2",
      "input": "O processo morre depois dos commits do lote e antes de o apply gravar os eventos.",
      "expected": "Na retomada, o lote acha os commits pelo assunto (committed false), grava os eventos e não cria commit duplicado."
    },
    {
      "id": "C3",
      "input": "A saída do lote volta com o objeto apply adulterado ou cortado.",
      "expected": "O coordinator relê o estado: aceita a gravação se o digest for o esperado, faz flush normal se for o de antes, e para com state-divergence em qualquer outro caso."
    },
    {
      "id": "C4",
      "input": "Lançamento sem commitBody.",
      "expected": "Os commits saem só com o assunto, como hoje."
    },
    {
      "id": "C5",
      "input": "commitBody com mais de 1.000 caracteres, com caractere de controle diferente de \\n, ou com encodeURIComponent(JSON.stringify(commitBody)).length acima de 3.000.",
      "expected": "O workflow devolve status error antes de qualquer chamada."
    }
  ]
}
```
