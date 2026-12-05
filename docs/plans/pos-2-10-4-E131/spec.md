# Spec E131 -- Retomada reaproveita a medida e a revisão final aprovada

Card E131 de `docs/plans/2026-12-04-roadmap-pos-2-10-4.md` (REQ-027, REQ-081; depende do E129; origem DEC-052, criado pela DEC-059 e priorizado pela DEC-060). Linhas citadas medidas na `release/pos-2.10.4` em `77444d11`.

## Intenção

Quando uma execução do `roadmap-release` falha depois da revisão final aprovada e chega ao relatório, o relatório e o status que ela mesma commita no alvo movem a ponta dele. Hoje isso basta para a retomada medir os portões de novo e refazer a revisão final (limite conhecido da 2.13.0, `docs/releases/2026-12-04-productivity-tools-2.13.0.md:94`). O E131 faz um script provar, só com objetos do git, que entre a árvore medida e revisada e a retomada nada mudou além desses commits da própria execução. Com a prova, reaproveita a medida verde dos portões e a aprovação da revisão final. Sem ela, ou diante de qualquer dúvida ou erro, segue o caminho de hoje (fail closed).

### Por que a retomada perde as duas coisas hoje (lido no código)

- **Aprovação final.** A falha grava `final` pelo `approve` com `at` (o commit revisado) e `target` = `sync.targetTip` da execução que falhou (`roadmap-release.js:2150`, `:2789-2790`; `run-record.mjs:189-204`). Depois o relatório é commitado no alvo (`roadmap-release.js:3074`, `:3099`), e o registro de status também, com assunto `docs(roadmap): <E> em|at <status>` e só arquivos da pasta do roadmap (`roadmap-release.js:893`, `:905`, `:2049-2052`). Na retomada, o sync faz merge da nova ponta T1 na branch (`:2743`) e lê `key` (`:2744`). `skipReview` (`lib/release-shared.mjs:167-171`, embutido em `roadmap-release.js:221-225`) exige `r.tree === k.tree` e `r.target === tip`. As duas falham: `treeKey` de HEAD (`run-record.mjs:65-72`) agora inclui o relatório e os arquivos de status trazidos pelo merge, e `final.target` (T0) difere de `sync.targetTip` (T1). Então `skipFin` (`roadmap-release.js:2756`) dá falso, e a integridade de testes (`:2757`) e a revisão final (`:2763`) rodam de novo.
- **Medida dos portões.** O prep (arquivo do diretório git comum gravado pelo E129, e `run.prep` no `run.json`) leva `targetHead` = T0 (`roadmap-release.js:1975`). `baseline` só aceita `p.targetHead === head` (`run-record.mjs:236`). Com o alvo em T1, a consulta do `preflight-early` (`roadmap-release.js:1722`) sai 1 e o passo mede. O mesmo vale para o passo 4 do `preflight` (`:1937`) e para `recordedBaseline` (`:1102-1105`). O relatório do lote da 2.13.0 confirma que, quando a ponta não se move, o reaproveitamento acontece (`docs/reports/2026-12-05-E128-lote-2-13-0.md:187`); o caso em que ela se move nunca foi exercitado.

## Escopo

Dentro:

- `plugins/productivity-tools/scripts/run-record.mjs`: predicado novo dos commits da própria execução; `approve` grava `at` em `final`; `key` aceita um terceiro argumento opcional `<tip>` e, com a prova, devolve `recorded.final` transportado; `baseline` transporta o prep verde com a mesma prova do lado do alvo; o comentário de uso no topo documenta tudo isso.
- `plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js`: só a passagem da ponta ao `key` do sync e à releitura dele (`:2433-2440`, `:2744`, `:2756`) e `roadmapDir: RM` em `prepNow` (`:1975`) e no payload de `recAt` (`:2441`).
- Testes: `plugins/productivity-tools/scripts/run-record.test.mjs` (prova com git real) e `plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs` (executor simulado).

Fora:

- `lib/release-shared.mjs` e as demais libs embutidas: `skipReview`, `recordedBaseline` e `validMeasure` não mudam, então `embed.mjs --check` (G5) não é afetado. `release-specplan.js`, `coordinator.js` e `preflight.mjs` também não mudam.
- Os portões medidos na branch depois da revisão final (`roadmap-release.js:2792` em diante) continuam rodando na retomada. A "medida dos portões" do card é a base do alvo gravada no prep (R5).
- `recordOnlyTip` e `staleStop` do E123 (`run-record.mjs:140-163`) ficam como estão.
- Lote pago, DEC de gasto, bump de versão, nota de versão, README, push e tag (REQ-027; DEC-060): o card termina com os critérios verdes na release branch.

O que não fazer:

- Não deixar resposta de modelo autorizar o reaproveitamento. A decisão sai do stdout do script; o agente só copia esse stdout, e a cópia é conferida pelo digest que `key` já imprime (`run-record.mjs:95`; `signedKey` em `roadmap-release.js:1085`) e por `recordedBaseline`. O digest é um checksum FNV da cópia feita pelo agente, não um segredo: detecta cópia corrompida, com a mesma confiança de hoje.
- Não aceitar "qualquer arquivo da pasta do roadmap": é a alternativa que a DEC-052 descartou por enfraquecer o portão final. Só valem os arquivos de status que o tracker grava e o caminho exato do relatório da execução (R2).
- Não subir nenhum teto de tamanho (reservado ao dono).
- Não mudar rótulo, modelo nem quantidade de chamadas fora da retomada que reaproveita.

## Design

### Commits da própria execução (peça 1; base dos critérios 1 e 2)

Em `run-record.mjs`, uma função nova `ownRecordsOnly(repo, from, to)` devolve verdadeiro só quando todas as condições abaixo valem, e em qualquer erro de git (pego por `try`/`gitOrNull`) devolve falso:

- `from` resolve para um commit e é ancestral de `to` (`merge-base --is-ancestor`).
- Todo commit de `from..to` tem um único pai (nenhum merge).
- A prova resolve `<tip>` uma vez com `rev-parse --verify --quiet --end-of-options <tip>^{commit}` e usa esse SHA completo dali em diante. Todas as chamadas git da prova rodam com `GIT_NO_REPLACE_OBJECTS=1`.
- O repositório não tem ref de substituição (`git replace -l`, que segue `GIT_REPLACE_REF_BASE`, e `git for-each-ref --count=1 refs/replace/` vazios), nem enxerto (`GIT_GRAFT_FILE` definido, mesmo vazio ou para arquivo ausente, ou arquivo em `git rev-parse --git-path info/grafts`), e não é raso (`git rev-parse --is-shallow-repository` imprime `false`); qualquer um recusa, porque `GIT_NO_REPLACE_OBJECTS` não desliga enxertos e o merge de entrega lê objetos substituídos.
- Cada commit é de um destes dois tipos, conferidos pelas entradas de `git -c diff.ignoreSubmodules=none diff-tree -r -z --raw --no-renames --no-commit-id --ignore-submodules=none <pai> <sha>`; todo arquivo aceito precisa ter modo novo `100644` (recusa symlink, gitlink, executável e mudança de tipo `T`):
  - **Status:** o assunto inteiro é um dos que a própria execução gera com `phrases(LANG).commit` (um entregável por commit): `docs(roadmap): E<n> em <palavra>` quando `language` começa com `pt` (sem distinguir caixa), senão `docs(roadmap): E<n> at <palavra>`, com `<palavra>` igual a um dos três status que `recordStatus` grava: `vocab.deliverableStatuses[2]`, `vocab.deliverableStatuses[3]` ou `vocab.blockedStatus` (ausente: `blocked`). `language` e `vocab` vêm do `roadmap.config.json` de `D` lido no pai do commit; config sem `vocab.deliverableStatuses` não transporta. Qualquer outro assunto, como o de uma decisão do dono, derruba a prova. Os arquivos são `A` ou `M`. A pasta `D` é a pasta do roadmap da execução, gravada pelo próprio workflow: `prepNow` leva `roadmapDir: RM`, e `recAt` passa `roadmapDir: RM` no payload, que `approve` grava em `final.roadmapDir`. `ownRecordsOnly(repo, from, to, D)` recebe essa `D`. Um registro ou prep sem `roadmapDir` (2.13.0) não transporta. Os nomes aceitos vêm de `files.state`, `files.log` e `files.decisions` do `roadmap.config.json` de `D` lido no pai do commit (`git show <pai>:${withSlash(roadmapDir)}roadmap.config.json`; uma barra dupla faz o git recusar o caminho), que são os arquivos que os comandos do tracker gravam (`recordCommands`, `roadmap-release.js:912-945`). Cada valor de `files.state`, `files.log` e `files.decisions` precisa casar com `^[^/\\]+\.md$`, e o caminho aceito é exatamente `D` + valor. Um nome `null` ou ausente no config não vale. Ficam de fora `check-roadmap.mjs`, `roadmap.config.json`, `requirements.md`, a estratégia e todo o resto.
  - **Relatório:** exatamente um arquivo, `A` ou `M`, que casa com `RUN_REPORT` (`run-record.mjs:136`, o caminho de `reportPathFor`, `roadmap-release.js:1106-1108`).

A prova vale sobre o conteúdo, não sobre a autoria: nenhum commit aceito muda código, teste, config de gate, checker vendorizado nem arquivo fora desse conjunto. O assunto do status e o caminho do relatório só restringem a forma àquela que a própria execução produz (R2).

### Critério 1 -- reaproveita a medida e a aprovação

**Aprovação final.** `approve` grava `final.at`: o `payload.at` quando dado, senão `git rev-parse HEAD` no momento do `approve` (gravação de sucesso, `roadmap-release.js:2903`). Grava também `final.roadmapDir` a partir de `payload.roadmapDir`. `key <wt> <dir> <tip>`, com o terceiro argumento, calcula `carryFinal(wt, dir, k, tip)` quando `recorded.final` existe e `final.tree !== k.tree` ou `final.target` difere de `rev-parse <tip>`. O transporte só acontece com todas estas condições:

HEAD é resolvido uma vez (`rev-parse --verify --quiet --end-of-options HEAD^{commit}`) e esse SHA vale para as condições 1 a 4.

1. `final.at` tem 40 hexadecimais, é commit e é ancestral de HEAD.
2. `treeKey(wt, dir, final.at) === final.tree`: a árvore gravada é a do commit revisado. Além disso, o `treeKey` desse HEAD lido com `GIT_NO_REPLACE_OBJECTS=1` é igual a `k.tree`: a árvore impressa é a que a prova leu.
3. `<tip>` resolvido é ancestral de HEAD (o sync já o mesclou) e `ownRecordsOnly(wt, final.target, tip, final.roadmapDir)`. `final.target` nulo (approve com `-`) não transporta.
4. Os arquivos diferentes entre `final.at` e HEAD vêm da comparação dos mapas de `git ls-tree -r -t -z --full-tree final.at` e `git ls-tree -r -t -z --full-tree HEAD` (caminho → modo, tipo, objeto): todo caminho com entrada diferente ou presente só de um lado, tirando `<dir>run.json` e `<dir>reviews.md`. Nunca `git diff`. Um caminho repetido no mesmo commit, de arquivo ou de pasta (`-t` lista as pastas), recusa; as entradas de pasta saem do mapa antes da comparação. Cada um passa no predicado de arquivos da peça 1 (status de `final.roadmapDir`, ou `RUN_REPORT`). Além disso, a linha de `git ls-tree -z HEAD -- <f>` é igual à de `git ls-tree -z <tip> -- <f>` (modo, tipo e objeto), e as duas não são vazias: o arquivo veio do alvo pelo sync e não foi editado nem apagado na branch.

Com a prova, `key` imprime `recorded.final = { ...final, tree: k.tree, target: <tip completo>, carriedFrom: { tree, target } }` (os valores antigos). O `digest` de `signed` (checksum FNV, não segredo) cobre esse objeto. Assim `skipReview` passa sem mudar uma linha, e `version`, `spec` e `plan` continuam conferidos por ele. Sem o terceiro argumento, ou sem prova, a saída de `key` é a de hoje.

No workflow, o prompt do sync (`roadmap-release.js:2744`) passa a pedir `node "${RR}" key "${wt}" ${AP.dir} ${ref}`, e `readKey` (`:2433-2440`) ganha o parâmetro `tip`, repassado na releitura por `script-runner`. A chamada de `:2756` passa `syncAt`. A chamada do setup (K0) fica sem `tip`. Com `skipFin` verdadeiro, a integridade de testes e a revisão final não rodam (`:2757`, `:2763`), como já acontece quando a chave confere, e `skipRev` registra `final review skipped` em `out.concerns` (`:2455`).

**Medida dos portões.** Em `baseline` (`run-record.mjs:231-253`), `matches(p)` passa a aceitar, além do casamento exato de hoje, um prep verde com o mesmo `gatesKey` e `p.targetHead !== head` quando `ownRecordsOnly(repo, p.targetHead, head, p.roadmapDir)`. O transporte exige `Array.isArray(p.baseline.gates)` não vazio, com todos verdes, e `p.roadmapDir` presente. Nesse caso imprime `{ ...p, targetHead: head, baseline: { ...p.baseline, headSha: head }, carriedFrom: p.targetHead }`. A regra vale para o arquivo do diretório git comum e para o `run.prep` dos pares `branch:dir`. Na retomada, o `preflight-early` recebe JSON e responde `skipped` (`roadmap-release.js:1722`). O passo 4 do `preflight` devolve `recorded`, e `recordedBaseline` aceita, porque `targetHead` e `baseline.headSha` já são a ponta (`:1102-1105`, `validMeasure` em `:427-430`). Nenhum portão é medido antes das tarefas.

**Testes.** Em `run-record.test.mjs`, um teste de ponta a ponta com git real: uma branch de card com spec, plano e código; `approve ... final <T0>` com `at`; `prep` com `targetHead` T0 e base verde. No alvo entram um commit `docs(roadmap): E1 em executando` que muda `state.md` e `log.md` de uma pasta com `roadmap.config.json`, e o commit do relatório em `docs/reports/<data>-E1-run.md`. A branch faz `merge --no-ff` do alvo e grava `review log`. Asserções: `key <wt> <dir> <T1>` traz `recorded.final` com `tree` igual ao `tree` impresso, `target` T1 e `carriedFrom`, e `skipReview('final', key, T1)` (importado de `lib/release-shared.mjs`) dá verdadeiro; `baseline <repo> <alvo> <gatesKey>` imprime o prep com `targetHead` T1 e `carriedFrom` T0. Em `flow.test.mjs`, junto aos testes `E122 AC1` (`:5857`) e `E129 AC1` (`:7470`): o executor simulado responde ao sync com uma chave assinada cujo `final` foi transportado e ao `preflight-early` com `skipped`. Asserções: o prompt de `E1:sync` contém `key "<wt>" <dir> <tip>`; não há rótulo `E1:final-*` nem `E1:test-integrity`; não há `preflight:reread-g*` nem medida de portões no `preflight`. A releitura `E1:sync-key-r1` também leva o `tip`.

### Critério 2 -- qualquer outra mudança mede e revisa como hoje

Cada condição que falha faz `key` imprimir o `final` gravado sem mudança (e `skipReview` dá falso) e faz `baseline` sair 1. Casos em `run-record.test.mjs`, um teste por linha, todos com `key` sem `carriedFrom` e, quando a mudança está no alvo, `baseline` saindo 1:

- Commit de código no alvo depois de T0 (C1).
- Commit `docs(roadmap): ...` que também toca `check-roadmap.mjs`, `roadmap.config.json` ou `requirements.md` da pasta; arquivo `docs/reports/...` fora de `RUN_REPORT` ou commit de relatório com dois arquivos; merge no alvo entre T0 e T1, mesmo com assunto de status (C2).
- Commit de status dentro de uma pasta de fixture que tem `roadmap.config.json`, fora de `roadmapDir`; `state.md` gravado como symlink (C2).
- Correção commitada na branch depois de `at`, arquivo de status editado na branch com conteúdo diferente do alvo, ou arquivo de status apagado na branch: a árvore entregue difere da revisada (C3).
- Prep sem `roadmapDir` (gravado pela 2.13.0) com alvo que só ganhou commits de status e relatório (C4).
- `.gitmodules` com `ignore = all` e gitlink commitados antes de T0; commit de status no alvo que muda `state.md` e move o gitlink: sem `carriedFrom`, `baseline` sai 1 (C2).
- `git config diff.ignoreSubmodules all` no repositório; commit na branch depois de `at` que só move um gitlink: sem `carriedFrom` (C3).
- Ref de substituição (de HEAD, de um blob, em `refs/replace/` ou na base de `GIT_REPLACE_REF_BASE`), enxerto (`info/grafts`, mesmo vazio e visto de um worktree ligado, ou `GIT_GRAFT_FILE`), clone raso, árvore entregue com nome repetido de arquivo ou de pasta, arquivo de código já em T0 que o commit revisado não tem, ponta não mesclada em HEAD ou que andou depois do sync (C3).
- `run.json` sem `final.at` (gravado pela 2.13.0), `at` que não é ancestral de HEAD, ou T0 que não é ancestral da ponta (alvo reescrito) (C4).
- Prep com portão vermelho ou `gatesKey` diferente, recusado como hoje; erro de git durante a prova, que devolve falso (C5).

Em `flow.test.mjs`, a variante do teste do critério 1 com a chave sem transporte leva aos rótulos `E1:final-1-r1` e ao `preflight-early` com medida, como no teste `E129 AC2` (`:7537`).

### Critério 3 -- o portão final não fica mais fraco

O reaproveitamento da aprovação exige as condições 1, 2 e 4: o commit revisado tem exatamente a árvore gravada, e a árvore entregue (HEAD) só difere dela em arquivos de status do roadmap e no relatório da execução, idênticos aos do alvo. Logo nenhum arquivo de código ou de teste difere do que o revisor final leu. O lado do alvo (condição 3) impede que o sync tenha trazido outra coisa. O transporte da medida só aceita prep verde, e uma base verde nunca afrouxa a conferência de saída e de nomes de testes falhos: em `gatePasses` (`roadmap-release.js:436-440`), a base só absolve portão que já falhava nela. Os limiares de total e de pulados, porém, vêm das contagens da árvore medida (T0). Limite conhecido: num projeto em que a contagem de testes depende de arquivos `.md` do roadmap ou do relatório, a conferência de total pode ficar um pouco mais frouxa. Toda dúvida cai no caminho de hoje. O revisor opus delegado confere isso na revisão final do card.

### Chamadas contadas (REQ-027)

O caminho feliz e a retomada sem prova não mudam: o argumento novo vai no prompt de agentes que já existem. Na retomada com prova deixam de rodar a medida do `preflight-early` e as releituras `preflight:reread-g*`, `E<n>:test-integrity` e as chamadas `E<n>:final-*` (opus). Isso muda chamadas contadas, então publicar pede o lote pago com DEC de gasto (DEC-060), fora deste card.

### Tamanho de `roadmap-release.js`

Mede 254.408 caracteres LF contra o teto de 255.000 (`size.test.mjs:27`); nenhum teto sobe. Custo estimado deste card no arquivo: cerca de 90 caracteres (` ${ref}` no prompt do sync, o parâmetro `tip` e seu uso em `readKey`, `, syncAt` em `:2756`, e `roadmapDir: RM` em `prepNow` e `recAt`), teto de 200. Cabe na folga atual (592) e na folga de pelo menos 3.000 que o E130, implementado antes, deixa. Por isso o card não traz passo próprio de liberar espaço. Se a medida do plano der mais de 200, a lógica a mais vai para `run-record.mjs`, nunca para o workflow. `run-record.mjs` é script não embutido e não tem teto.

## Deixado para o plano

- Ordem das tarefas: predicado e `approve`/`key` primeiro, depois `baseline`, depois o workflow e o `flow.test.mjs`.
- Nomes e fixtures dos testes; reaproveitar `withRepo` de `run-record.test.mjs`.
- `run-record.test.mjs:72` (o `deepEqual` da forma de `final`) passa a incluir `at` igual a `rev-parse HEAD`; `:128`, que hoje afirma que `final` não leva `at`, passa a afirmar `withAt.final.at === at` (e `final.roadmapDir`). É uma mudança deliberada do contrato do E122, não um afrouxamento.
- Medir `roadmap-release.js` depois do E130 e deste card contra `size.test.mjs` e `discovery-slices.test.mjs`.
- Rodar G2 a G7 na release branch antes de integrar.

```json data
{
  "schema": "spec/1",
  "id": "E131",
  "title": "Retomada reaproveita a medida e a revisão final aprovada",
  "mode": "interactive",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dada uma parada que gravou a medida verde dos portões e a revisão final aprovada, e um alvo que depois só ganhou os commits de relatório e de status da própria execução, quando a retomada roda, então reaproveita a medida e a aprovação e não as refaz {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs plugins/productivity-tools/scripts/run-record.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dado um alvo que ganhou qualquer outro commit ou arquivo, ou uma árvore revisada diferente da árvore entregue, quando a retomada roda, então mede os portões e faz a revisão final como hoje {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs plugins/productivity-tools/scripts/run-record.test.mjs}"
    },
    {
      "id": "AC3",
      "text": "Dada a revisão final, quando o card é revisado, então o portão final não fica mais fraco: nenhuma mudança de código ou de teste do entregável passa sem revisão final aprovada sobre a árvore que ela leu {verify: human; evidence: revisor opus delegado, na revisão final do card}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Onde mora a prova de que só os commits da própria execução moveram o alvo?",
      "decision": "Em run-record.mjs: key com terceiro argumento opcional <tip> e baseline decidem e imprimem o registro já transportado; o workflow só passa a ponta ao key do sync e grava roadmapDir no prep e no approve.",
      "basis": "O roadmap-release.js tem 592 caracteres de folga e o pedido manda a lógica para scripts; o stdout do script, conferido por um checksum FNV da cópia (não um segredo, mesma confiança de hoje), é a única fonte da decisão, sem afirmação de modelo.",
      "alternative": "Comparar árvores e commits no workflow a partir de saídas de agentes.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Quais commits contam como relatório e status da própria execução?",
      "decision": "Commit sem merge, com todo arquivo em modo 100644 nas entradas de git -c diff.ignoreSubmodules=none diff-tree -r -z --raw --no-renames --no-commit-id --ignore-submodules=none <pai> <sha> (com GIT_NO_REPLACE_OBJECTS=1 e <tip> resolvido uma vez para SHA completo), que é: status (assunto inteiro igual a docs(roadmap): E<n> em <palavra> quando language começa com pt, senão docs(roadmap): E<n> at <palavra>, palavra igual a vocab.deliverableStatuses[2], vocab.deliverableStatuses[3] ou vocab.blockedStatus (ausente: blocked), com language e vocab do config lido no pai; muda, A ou M, só D + files.state, files.log ou files.decisions, cada valor casando com ^[^/\\\\]+\\.md$, onde D é o roadmapDir que o workflow grava em final.roadmapDir e no prep, e o config é lido em D no pai) ou relatório (um único arquivo A ou M que casa com RUN_REPORT). Registro ou prep sem roadmapDir não transporta. Qualquer outro commit ou arquivo derruba a prova. Repositório com ref de substituição, enxerto ou raso não prova.",
      "basis": "São as formas que recordStatus e o relatório produzem (roadmap-release.js:893, :905, :2052, :3099); a prova recai sobre o conteúdo, e nenhum desses arquivos é código, teste, gate ou checker.",
      "alternative": "Aceitar qualquer arquivo da pasta do roadmap e o relatório, como recordOnlyTip do E123 (descartada pela DEC-052), ou exigir um trailer com o token da execução nos commits.",
      "costIfWrong": "high",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Como provar que a árvore entregue é a revisada se o run.json só guarda o hash da árvore?",
      "decision": "approve grava final.at (payload.at ou HEAD) e final.roadmapDir; o transporte exige treeKey(at) igual a final.tree, at ancestral de HEAD, final.target não nulo, e que todo caminho com entrada diferente entre os mapas de git ls-tree -r -t -z --full-tree (HEAD resolvido uma vez; caminho repetido recusa) de at e de HEAD, ou presente só de um lado (fora run.json e reviews.md; nunca git diff), seja de status ou relatório com a linha de git ls-tree -z (modo, tipo e objeto) igual em HEAD e na ponta do alvo, as duas não vazias. Registro sem at ou sem roadmapDir não transporta. A ponta é ancestral de HEAD e o treeKey de HEAD sem substituição é igual a k.tree.",
      "basis": "Sem o commit revisado não há como listar o que mudou desde a revisão; exigir a mesma entrada de árvore do alvo impede edição, apagamento ou troca de tipo desses arquivos na branch.",
      "alternative": "Recalcular a árvore de HEAD excluindo os arquivos de status e relatório e comparar só hashes.",
      "costIfWrong": "high",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Em que forma o script entrega o reaproveitamento ao workflow?",
      "decision": "key reescreve recorded.final com tree e target atuais mais carriedFrom; baseline reescreve targetHead e baseline.headSha para a ponta mais carriedFrom. skipReview, recordedBaseline e as libs embutidas não mudam.",
      "basis": "Mantém o workflow quase intacto (cerca de 90 caracteres) e evita regenerar embeds; o digest de key cobre o objeto reescrito.",
      "alternative": "Campo novo carry na saída e lógica nova em skipReview na lib embutida.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Qual medida dos portões o card reaproveita?",
      "decision": "A base do alvo gravada no prep (arquivo do diretório git comum e run.prep); os portões medidos na branch depois da revisão final continuam rodando na retomada.",
      "basis": "Só o prep é gravado pela parada; uma base verde nunca afrouxa a conferência de saída e de nomes falhos em gatePasses (roadmap-release.js:436-440). Limite conhecido: os limiares de total e de pulados vêm das contagens da árvore medida, então um projeto cuja contagem de testes depende de .md do roadmap ou do relatório pode ver a conferência de total um pouco mais frouxa.",
      "alternative": "Gravar e reaproveitar também a medida dos portões na branch.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "O card precisa de passo próprio para liberar espaço em roadmap-release.js?",
      "decision": "Não: custo estimado de cerca de 90 caracteres (inclui roadmapDir: RM em prepNow e recAt), teto de 200, dentro da folga atual de 592 e da de 3.000 que o E130 deixa; acima de 200, a lógica vai para run-record.mjs.",
      "basis": "Medida em 77444d11: 254.408 de 255.000 (size.test.mjs:27); subir teto é reservado ao dono.",
      "alternative": "Incluir uma tarefa de enxugar texto do workflow antes da mudança.",
      "costIfWrong": "low",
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
      "input": "Commit de código no alvo depois da ponta gravada.",
      "expected": "key não transporta final, baseline sai 1; a retomada mede e revisa."
    },
    {
      "id": "C2",
      "input": "Commit docs(roadmap) que também toca check-roadmap.mjs, roadmap.config.json ou requirements.md; relatório fora de docs/reports/<data>-<ids>-run.md ou com mais de um arquivo; merge no alvo entre a ponta gravada e a atual; commit de status numa pasta de fixture com roadmap.config.json fora do roadmapDir; state.md gravado como symlink; .gitmodules com ignore = all e commit de status que muda state.md e move um gitlink.",
      "expected": "Prova recusada; caminho de hoje."
    },
    {
      "id": "C3",
      "input": "Correção commitada na branch depois do commit revisado, arquivo de status editado na branch com conteúdo diferente do alvo, arquivo de status apagado na branch, ou, com diff.ignoreSubmodules all no config, commit na branch depois de at que só move um gitlink; ref de substituição, enxerto ou clone raso; árvore com nome repetido; arquivo de código de T0 ausente do commit revisado; ponta não mesclada em HEAD ou que andou depois do sync.",
      "expected": "A árvore entregue difere da revisada; a revisão final roda."
    },
    {
      "id": "C4",
      "input": "run.json gravado pela 2.13.0, sem final.at ou final.roadmapDir; prep sem roadmapDir; final.target nulo; at que não é ancestral de HEAD; ou alvo reescrito, com a ponta gravada fora da história da atual.",
      "expected": "Sem transporte; mede e revisa."
    },
    {
      "id": "C5",
      "input": "Prep com portão vermelho, sem array de gates ou com array vazio, ou gatesKey diferente, ou erro de git durante a prova (ref ausente, config ilegível).",
      "expected": "baseline recusa como hoje e a prova devolve falso (fail closed)."
    }
  ]
}
```
