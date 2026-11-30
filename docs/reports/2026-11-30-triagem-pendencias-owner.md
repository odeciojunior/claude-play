# Triagem das 20 pendências `(owner)` do roadmap pós-2.7.0

Data: 2026-11-30. Base: `main` em `28bbcf1` (productivity-tools 2.8.0, tag `productivity-tools--v2.8.0`). Fonte das pendências: `docs/plans/roadmap-pos-2-7-0/state.md:31-50`, bloco `roadmap:pending`. Conferência feita por leitura do código atual, `gh issue view` (só leitura) e duas reproduções em arquivo temporário (itens 5 e 6). Nenhum arquivo do repositório foi alterado além deste.

Aplicado em 2026-11-30, com autorização do dono (DEC-023): comentários publicados nas issues #32, #34, #39 e #41 e as 20 linhas retiradas do `state.md`. As seções abaixo registram a recomendação como foi feita, antes da aplicação.

## Resumo

Veredito: nenhuma das 20 pendências justifica uma versão de correção 2.8.x por si só. Nenhuma quebra o caminho feliz do `roadmap-release` nem do `plan-coordinator`. A mais séria é a 19: a correção do plano numa retomada com nota pode reescrever ou renumerar uma tarefa já commitada sem parar. Ela abre o próximo roadmap. Das 20, 19 foram confirmadas, todas ou em parte. Na restante (item 4), só a lógica foi confirmada, porque o cenário exato não foi reproduzido. Nenhuma "não procede".

Contagem por destino: 12 viram entregável (ou parte de um) no próximo roadmap, 5 são anexadas a issue aberta (#32, #34, #39, #41) e 3 são aceitas e descartadas. Nenhuma vai para 2.8.x, nenhuma pede issue nova e nenhuma já está resolvida.

| # | Origem | Situação | Destino | Prioridade |
|---|---|---|---|---|
| 1 | E62 | confirmado | entregável C6 (docs) | baixa |
| 2 | E62 | confirmado (texto incompleto, não falso) | aceitar e descartar | - |
| 3 | E62 | confirmado | anexar à #41 | baixa |
| 4 | E55 | lógica confirmada, cenário não reproduzido | entregável C3b | baixa |
| 5 | E60 | confirmado e reproduzido | entregável C6 | baixa |
| 6 | E60 | confirmado e reproduzido | anexar à #39 | baixa |
| 7 | E61 | confirmado | entregável C6 (docs) | baixa |
| 8 | E61 | confirmado | entregável C5 (tracker) | média |
| 9 | E56 | confirmado | entregável C6 (docs) | baixa |
| 10 | E56 | confirmado | entregável C4 | média |
| 11 | E68 | confirmado (leitura) | aceitar e descartar | - |
| 12 | E68 | confirmado (leitura) | entregável C6 (docs) | baixa |
| 13 | E57 | confirmado | aceitar e descartar | - |
| 14 | E58 | confirmado em parte | anexar à #32 (já registrado lá) | média |
| 15 | E58 | confirmado em parte | anexar à #32 | média |
| 16 | E59 | confirmado | anexar à #34 | baixa |
| 17 | E63 | confirmado em parte | entregável C3a/C3b | média |
| 18 | E63 | confirmado em parte | entregável C3a | baixa |
| 19 | E70 | confirmado (js e agy) | entregável C1 | alta |
| 20 | E67 | confirmado | entregável C4 | média |

Folga do `roadmap-release.js` medida como a DEC-006 define (conteúdo com CRLF trocado por LF, `length` da string, igual ao teste de `discovery-slices.test.mjs:122-126`): 278.566 caracteres, a mesma medida no working tree e no blob de `HEAD`. Faltam 5.934 para a trava de 284.500 e 11.434 para o teto de 290.000 que só uma DEC do delegado libera. O `coordinator.js` tem 88.569 caracteres LF, abaixo do limite de 120.000 do `size.test.mjs`.

## Itens

### 1. "cache copy" em `config.md` (E62)
Confirmado. `skills/roadmap-release/references/config.md:54` ainda diz que o clone é comparado "with the cache copy it just measured". O `preflight.mjs:376-399` (corrigido no E62) já chama de "local copy" o arquivo medido fora do cache. Efeito: no ciclo de desenvolvimento, quem lê a referência é induzido a crer que mediu o cache. Só documentação. Correção trivial. Destino: C6.

### 2. Mensagem "run token is in the discovery read" (E62)
Confirmado, hoje em `roadmap-release.js:3029`. O texto está incompleto, mas não está errado: o token também vai na fatia 0 da descoberta (`:1900`), e o cabeçalho (`:25`, `:1611`) já explica a medida antecipada. A mensagem só aparece numa tarefa externa sem `runToken`. Para corrigir, seria preciso gastar caracteres sob a DEC-006 sem ganho para o usuário. Destino: aceitar e descartar.

### 3. Timers de 10 s nos testes de procs no Windows (E62)
Confirmado. Em `skills/roadmap-release/scripts/verify-run.test.mjs:771` e `:811`, o `setTimeout(..., 10000)` do `Promise` não é cancelado depois do `res`. O `:942` tem o mesmo desenho com `Promise.race`. Efeito: o processo do arquivo de teste fica vivo até 10 s a mais. O usuário do plugin não é afetado e o suite passa (49/49 em 49 s nesta máquina; o atraso não foi isolado). Correção trivial (`clearTimeout` ou `.unref()`). É o mesmo teste do item 1 da #41. Destino: anexar à #41.

### 4. "to run before it on resume" para tarefa local sem arquivos (E55)
Lógica confirmada; o cenário não foi reproduzido. O texto está em `roadmap-release.js:2949` (função `opTasks`) e em `roadmap-release-agy.py:1341`. A lista "committed" passada em `:3018` (e `committed_before` do agy, `:1322-1324`) exclui toda tarefa local sem arquivos. Uma dessas tarefas que não está no `doneMap` cai em "to run before it". Para uma tarefa sem arquivos que ainda vai rodar, o texto está certo. Ele só erra se ela já foi fechada por pessoa e mesmo assim não entrou no `doneMap`, o que não confirmei. O efeito fica só no texto de uma ação rara. A mesma lista é tocada pelo último ponto do item 17. Destino: parte de C3b, junto com o `committed_before`; se C3b não entrar, descartar.

### 5. CLI do `test-extract.mjs` sem `--exit` (E60)
Confirmado e reproduzido. Em `scripts/test-extract.mjs:420-422`, com `i = -1`, o filtro `k !== i + 1` exclui o índice 0. Rodar `node test-extract.mjs <arquivo>` derruba o processo com erro do `readFileSync(undefined)`; com `--exit 0` funciona. Os consumidores reais (`agy-bridge.py:254`, o import em `capture.mjs:38`) sempre passam `--exit` ou importam a função, então só o uso manual quebra. A correção é de uma linha. Destino: C6.

### 6. `allTestNames` vazio com saída node seguida de vitest (E60)
Confirmado e reproduzido. `allTestNames` (`test-extract.mjs:151-157`) usa o formato do último resumo; com vitest no fim, devolve `[]` (`extractTests` dá `vitest`). O único uso é o subcomando `removed` (`:392`, `:407`): perde-se a checagem "o teste ainda roda na saída da branch", e a checagem de nome ausente em `HEAD` (`:406`) continua. Só ocorre num portão que concatena node e vitest, caso que a DEC-010 deixou fora. Destino: anexar à #39 (itens de vitest).

### 7. `formats.md` sem a exceção do marcador de resumo (E61)
Confirmado. `skills/roadmap-planner/references/formats.md:127` diz "Panel Evidence holds references only (SHAs, gate IDs, paths)". Já `roadmap-tracker/references/events.md:33` aceita também o marcador `+K SHAs in/em` (DEC-014). O efeito é uma divergência de documentação. O checker não recusa o marcador; isso foi deduzido do E61 publicado e não rodado agora. Correção curta, sujeita ao `prose-budget.test.mjs`, porque seções do `formats.md` contam na carga do tracker. Destino: C6.

### 8. JSON do `close-from-state` não diz se resumiu (E61)
Confirmado. `roadmap.mjs:768` monta `ctx.result` com `decision`, `deliverable`, `piece`, `word` e `reasons`; `fitEvidence` (`:658`) não devolve se trocou SHAs pelo marcador. A receita (`events/14-plan-coordinator.md:6`) manda avisar que "the state file must land in the same commit", e para isso o agente precisa inferir o resumo lendo a célula. Efeito: se o aviso falhar, a evidência aponta para um `progress.json` que pode não ser commitado. A correção é pequena, num script fora do `.js`. Destino: C5.

### 9. `formats.md` fala em recusar "a palavra", mas os checkers recusam também `+` (E56)
Confirmado. `formats.md:262` cita só "a word such as `and` or `e`". `proseConnector` (`scripts/spec-tool.mjs:174`) recusa `e`, `+`, `and`, `or` e `ou`, e as mensagens de `spec-tool.mjs:243` e `plan-tool.mjs:461` citam `'or', '+'`. Efeito: um autor de roadmap pode escrever `+` numa evidência e só descobrir na spec. Só documentação. Destino: C6.

### 10. Plano antigo com conector vira "plano mudou" no `plan-coordinator` (E56)
Confirmado. `skills/plan-coordinator/scripts/progress.mjs:131`: se `emitPlan` recusa o plano, `changed: true`, e `invalidPlanAsk` (`:137`) só dá pergunta própria para `id-invalid`. Um plano da 2.7.0 com `evidence-connector` aparece como "plano mudou", sem dizer a regra nova. Efeito: quem retoma um plano antigo vê uma causa errada. A nota da 2.8.0 avisa, e o caso some à medida que os planos antigos acabam. A correção é pequena, fora do `.js`. Destino: C4.

### 11. `## Changelog` dentro de comentário HTML (E68)
Confirmado por leitura. `stripHistorySections` (`skills/roadmap-tracker/scripts/check-roadmap.mjs:443-455`) usa `scanFences` (`:84-101`), que apaga cercas de código, mas não comentários HTML. Efeito: num caso patológico, o aviso `[markers]` conta menos; é só aviso, nunca erro. Corrigir mexe no checker que é vendorizado em toda pasta de roadmap. Destino: aceitar e descartar.

### 12. Decisão do executor com Contradicts `-` ratificada depois sai da proposta (E68)
Confirmado por leitura de `roadmap-tracker/references/events/09-revision.md`. O item de aprovação omite a DEC pendente (§ 2), e a proposta regenerada vem "from the DEC rows that item names and the review list above". A lista de revisão só pega DEC em vigor com Contradicts preenchido ou DEC pendente. Uma DEC ratificada com `-` não entra em nenhuma das duas. Efeito: a revisão pode deixar de citar uma decisão que o dono ratificou. Correção de uma frase na receita, sujeita ao orçamento de 29.096 B por evento. Destino: C6.

### 13. Fixtures com tarefa externa que entrega código (E57)
Confirmado. `scripts/fixtures/plan-tool/plan.md:237-262` (T5 cria `scripts/sync-backend.mjs`) e `skills/plan-coordinator/workflow/fixtures/external-step/plan.md:85` (T3 escreve `src/c.mjs`). As fixtures passam no checker e existem para exercitar o caminho externo. Usadas por `plan-tool.test.mjs`, `flow.test.mjs` e `coordinator-agy.test.mjs`. Mudar desloca asserções sem ganho para o usuário. Destino: aceitar e descartar.

### 14. Resíduo da #32: `approve-ruling` e `human-input` gravam a escolha do dono como do executor (E58)
Confirmado em parte, por leitura. `rulingDecisions` (`roadmap-release.js:1192-1194`) não tem origem. A ação `approve-ruling` (`:2721-2727`) manda recusar "in notes", e o caminho de registro do tracker (`add-decision`, `roadmap.mjs:1202`) sempre grava `executor` e `pendente`. O `human-input` não foi seguido até o registro. Efeito: a decisão do dono aparece como pendente do executor e pede `ratify`. O comentário de fechamento da #32 já diz exatamente isso, incluindo o porte agy pendente. Destino: anexar à #32 (já registrado; a pendência pode sair do `state.md` citando a issue).

### 15. Manter a DEC sem citá-la em notes repete a parada (E58)
Confirmado em parte. A regra está em `roadmap-release.js:2604` (dentro de `specRules`, que começa em `:2599`): só uma instrução do dono "citing a DEC recorded by the roadmap-tracker" resolve o `contradicts`. Já o `DECIDE` (`:2156`) diz "To keep the registered decision, say so in notes", sem pedir o ID. O resultado depende do `spec-author` e não há teste. Efeito provável: uma rodada a mais parada em `decision`. Correção de texto pequena no `.js` e no agy. Destino: anexar à #32, que trata o mesmo fluxo.

### 16. Erro de alvo igual ao `integrationBranch` e medida antecipada inválida (E59)
Confirmado. `roadmap-release.js:1953` cita `${WT}/_integracao` sem dizer que é um checkout do alvo. Com medida antecipada inválida, o retorno `needs-operator` (`:1893-1896`) vem antes do `:1953`, então não há aviso do worktree. Efeito: worktree órfão sem aviso, num caso raro (alvo `main` não aberto em outro checkout). É o item 3 da #34. Destino: anexar à #34.

### 17. Achados do E63 no caminho js (E63)
Confirmado em parte. `coordinator.js` está idêntico entre as tags 2.7.0 e 2.8.0 (`git diff --stat` vazio).
- Sem `--brief` na `CAPTURE`: confirmado (`coordinator.js:1486`).
- Diff bruto: confirmado no revisor de passo (`:1503`, `git diff HEAD`). No final, só em parte: ele já usa `review-package.mjs` (`:1524`); o diff bruto aparece só com `commits === 'none'`.
- `tailOf` sobre JSON: confirmado (`:1497`, `tailOf(c.output, 600)` pode cortar a linha JSON da captura).
- Passo `noCommit` com arquivos invisível ao final quando há commits: confirmado (`:1524` só escreve `-worktree.diff` com `commits === 'none'`; DEC-020).
- `roadmap-release.js`: o final usa `git -C ... diff ${TARGET}...HEAD`, hoje em `:3131`, enquanto a revisão de tarefa já usa `review-package.mjs` (`:671`).
- `committed_before` conta tarefa parada sem commit: confirmado no agy (`roadmap-release-agy.py:1322-1324`) e no js (`:3018`); é a mesma lista do item 4.

Efeito: mais tokens e saída truncada nas revisões do `plan-coordinator`, e um final que não vê mudança não commitada. Nada quebra a execução. Destino: C3a (`coordinator.js`) e C3b (`roadmap-release.js:3131`, lista de commits).

### 18. Menores do E63 no agy (E63)
Confirmado em parte.
- Passo sem arquivos sem status da árvore: confirmado (`coordinator-agy.py:695-696`).
- `reread_checks` não confere o `command`: confirmado (`roadmap-release-agy.py:1482-1498` troca `output` e `exit` sem comparar a linha reimpressa com `c['command']`).
- `agents/final-reviewer.md:35` e `:48`: desatualizados. O agente fala em "Diff: command" e "Read the whole diff", e mede `commitsInRange` contra o alvo da linha `Diff:`. Os prompts novos dão um arquivo de pacote para ler por offset/limit.
- "Pacote antigo legível no fallback": não verificado.

Efeito baixo. Destino: C3a.

### 19. Correção do plano sem `frozenTaskDiffs` (E70)
Confirmado nos dois caminhos. No js, o `fix` da revisão do plano (`roadmap-release.js:2836-2865`, `planLoad = again` em `:2863`) recarrega o plano sem dizer que há tarefas congeladas e sem chamar `frozenTaskDiffs` (`:527`), usado só na autoria (`:2790`). No agy, `plan_fix` (`roadmap-release-agy.py:2692-2709`) faz o mesmo; a checagem existe só na autoria (`:2643-2653`). Efeito: numa retomada com nota e tarefas commitadas, se a revisão do plano pedir correção, o corretor pode mudar ou renumerar uma tarefa commitada. O `doneMap` é por número de tarefa (assunto `E<n> T<n>:`), então o laço pode pular ou repetir a tarefa errada, sem parar. A correção é pequena no `.js` (reaproveitar a frase de congelamento e a mesma checagem com parada `plan-frozen-tasks`) e tem par no agy. Destino: C1.

### 20. Retomada de plano 2.7.0 com test-first em tarefa externa (E67)
Confirmado. `roadmap-release.js:2741`, `planLoadFail` → `fail('infra', 'plan load: integrity digest not confirmed (...)')`, chamado em `:2775`, `:2781` e `:2789`. A regra `external-test-first` está em `plan-tool.mjs:437`. No `plan-coordinator`, cai no mesmo `progress.mjs:131` do item 10. Não li o texto exato da ação "rodar de novo". Efeito: quem retoma um plano da 2.7.0 vê "infra" e uma ação que repete a falha; a nota 2.8.0 avisa. Destino: C4.

## Agrupamento em candidatos a entregável

A ordem segue a DEC-008 (o que toca `roadmap-release.js` vai em série, medindo o tamanho a cada entregável) e a DEC-006 (cada spec fixa um teto aprovado pelo delegado; passar 20% volta a ele). Pelo `log.md`, três entregáveis pós-2.7.0 que mexeram no `.js` usaram +1.071 (E58, teto +1.100), +240 (E59, teto +450) e +23 (E70) caracteres. Os candidatos abaixo são do mesmo tipo (texto curto, uma checagem a mais, troca de um comando por outro). Não estimei caracteres: o teto de cada um sai da spec.

| Candidato | Itens | Arquivos | Toca `.js`? | Agy | Ordem / dependência |
|---|---|---|---|---|---|
| C1 Congelamento na correção do plano | 19 | `roadmap-release.js`, `roadmap-release-agy.py`, `flow.test.mjs` | sim | porte no mesmo entregável | 1º da série js |
| C2 Decisão do dono fora de notes (#32 residual) | 14, 15 | `roadmap-release.js`, agy, `operator.md` | sim | porte pendente desde o E58 | depois de C1 |
| C3b Final do js com pacote de revisão e lista de commits | 17 (`:3131`, `committed_before`), 4 | `roadmap-release.js`, agy | sim | `committed_before` já existe no agy | depois de C2 |
| C4 Plano antigo recusado pelas regras da 2.8.0 | 10, 20 | `progress.mjs` (fora do js) e a mensagem de `:2741` | só a mensagem | agy tem `plan_load_fail` equivalente | parte `progress.mjs` livre; parte js depois de C3b |
| C3a `plan-coordinator` alinhado ao agy | 17 (`coordinator.js`), 18 | `coordinator.js`, `coordinator-agy.py`, `agents/final-reviewer.md`, `roadmap-release-agy.py` (`reread_checks`) | não | sim | livre (em paralelo à série js) |
| C5 Tracker | 8 (e, se o dono quiser, o item 2 da #38) | `roadmap.mjs`, `events/14-plan-coordinator.md` | não | não | livre |
| C6 Docs e CLI pequenas | 1, 5, 7, 9, 12 | `config.md`, `formats.md`, `09-revision.md`, `test-extract.mjs` | não | não | livre; rodar `prose-budget.test.mjs` |

Notas:
- C1 é o único com risco real de estado errado. Os outros são qualidade de mensagem ou de revisão.
- Nenhum candidato acrescenta, remove ou reordena chamada contada no caminho feliz medido (DEC-022). C3b muda o prompt da revisão final, que está no caminho feliz, mas só o texto do `Diff:`; a DEC-022 já diz que os limites não cobrem os tokens dos prompts. Não vejo motivo para lote pago.
- Paridade: C1, C2 e C3b têm par no `roadmap-release-agy.py`, e C3a é paridade por definição. Pela regra global do dono, o acoplamento do agy só roda com solicitação direta dele ou de um subagent a quem ele tenha delegado poder de decisão (ver autorizações).
- Sobreposição com o relatório da outra sessão: C3a cobre parte do R7 e encosta no PT-045 (`coordinator.js:1520`, `evDir` em `--absolute-git-dir`, confirmado na leitura) e no PT-005/PT-029 (falta de `CAPTURE` com `--brief` no coordinator). C1 é o "#19" que aquele relatório cita. Os PT-* não foram conferidos (ver o fim).

## Como esvaziar a lista do `state.md`

O que a CLI permite (`roadmap.mjs --help` e leitura do código):
- Não há comando que remova um item arbitrário de `pending`. `ratify` e `reject` removem só itens que citam exclusivamente a DEC tratada (`dropPendingFor`, `roadmap.mjs:564-576`). `prune` só remove linhas `removida` do `inflight` e itens `donot` (`:1093-1122`).
- `add-decision` sempre grava origem `executor` e status pendente (`:1202`). Uma decisão do dono é uma edição manual de `decisions.md` (`events/01-decision.md` passo 1).
- A regra do tracker para o limite (`events.md:33`): retirar os itens que já têm dono em outro lugar (BLQ, DEC, card), registrando no log; nunca apagar item sem dono.
- O limite é só aviso: o checker dá `pending-limit` acima de 20 (`check-roadmap.mjs:821-822`). Com a lista cheia, a próxima pendência já gera aviso.

Passos, sem executar:
1. Antes de tudo, commitar o diff local já existente em `state.md` (saída do `release/pos-2.7.0` do `inflight`) e `log.md` (+1 linha). É o registro da limpeza local de 2026-11-30, que apagou esse branch; não descartar.
2. Com o aval do dono a esta triagem, registrar uma decisão de origem do dono por edição em `decisions.md`, com ID de `node plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.mjs next-id docs/plans/roadmap-pos-2-7-0 DEC` (será DEC-023 se nada mudar). Texto: os itens 2, 11 e 13 são aceitos e descartados (motivos acima), e os itens 1, 4, 5, 7 a 10, 12 e 17 a 20 vão como insumo do próximo roadmap pelos candidatos C1 a C6 deste relatório. Revisit when: o próximo roadmap não absorver C1 a C6.
3. Depois dos comentários autorizados nas issues (#32 com 14 e 15, #34 com 16, #39 com 6, #41 com 3), esses itens têm dono.
4. Editar o bloco `roadmap:pending` e remover as 20 linhas. Edição manual: nenhum comando faz isso.
5. Registrar a retirada: `node plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.mjs log docs/plans/roadmap-pos-2-7-0 --deliverable - --what "20 pendências (owner) retiradas: 12 para o próximo roadmap, 5 em issues (#32, #34, #39, #41), 3 descartadas (DEC-023)" --evidence docs/reports/2026-11-30-triagem-pendencias-owner.md`. O `--what` está curto para caber nos 300 caracteres de `limits.cellChars`.
6. Rodar `node docs/plans/roadmap-pos-2-7-0/check-roadmap.mjs` e exigir 0 erros.
7. Commitar `state.md`, `log.md`, `decisions.md` e este relatório num commit `docs(roadmap): ...` em `main`, o que pela DEC-007 só o dono autoriza.

Alternativa mais leve, caso o dono não queira DEC: o próprio roadmap-planner do próximo ciclo cria os cards C1 a C6 e, nessa hora, os itens ganham dono e saem pelo passo 4. Até lá a lista fica cheia, e qualquer pendência nova dispara `pending-limit`.

## Autorizações do dono

| Ação | Recomendação |
|---|---|
| Comentar na #32 os itens 14 e 15 | Sim: um comentário curto, citando `roadmap-release.js:2156` e `:2604` para o 15. O 14 já está no comentário da 2.8.0 e basta citá-lo. |
| Comentar na #34 o item 16 | Sim: o worktree órfão sem aviso no caminho `needs-operator` (`:1893-1896`) e a falta de "checkout do alvo" no `:1953`. |
| Comentar na #39 o item 6 | Sim: `allTestNames` vazio com vitest no fim afeta o `removed`. |
| Comentar na #41 o item 3 | Sim: timers não cancelados em `verify-run.test.mjs:771`, `:811` e `:942`. |
| Abrir issue nova | Não: C1 a C6 viram cards; para o item 19 o card basta. |
| Registrar a DEC do passo 2 e commitar a limpeza em `main` | Sim, como nos passos acima. |
| Versão 2.8.x | Não por estas pendências. Se uma 2.8.1 sair por outro motivo, o item 5 e a parte `progress.mjs` de C4 podem ir junto sem tocar no `.js`. |
| Push, tag, publicação | Nada a fazer agora. |
| Acoplamento do agy (C1, C2, C3a, C3b) | Pedir explicitamente ao abrir o próximo roadmap (o dono ou um subagent com poder de decisão delegado); sem isso, C1 sai só no js e o porte vira pendência, o que repetiria a deriva. Recomendo autorizar junto. |
| Dividir o `roadmap-release.js` (DEC-006) | Não antes de C1 e C2; avaliar num roadmap próprio. |
| Lote pago | Não: nenhum candidato muda a sequência de chamadas contadas (DEC-022). |
| Branch remoto `volta/productivity-tools-2.8.1` | Manter por ora; remover é decisão do dono (DEC-007). |

## Onde discordo do relatório da outra sessão

Relatório de outra sessão, de 2026-11-30, sobre execuções do plugin em outro projeto (não rastreado neste repositório):
- Ele diz que o próximo roadmap deve começar "obrigatoriamente" pela modularização do `roadmap-release.js` (R1) antes de qualquer correção interna. Discordo. Dividir o arquivo é decisão do dono (DEC-006). As correções desta lista que tocam o `.js` são do mesmo porte das últimas (teto de +23 a +1.100 caracteres), e a folga medida é 5.934. R1 é uma refatoração grande que mexe no `_pure_block` do agy e no `embed.mjs`, e não deveria segurar C1.
- Ele propõe extrair lógica para `lib/` sem embutir de volta no workflow. Isso contraria a premissa da DEC-058 (`lib/` é embutido verbatim, sem imports). Não conferi se o runtime do Workflow aceita import; até alguém conferir, a proposta não deve entrar em spec.
- Ele trata as 20 pendências como algo a "migrar" para o backlog. Recomendo retirar cada uma com um dono (issue, card ou DEC de descarte); 3 não valem o custo.
- Confere com o código: `coordinator.js` idêntico entre 2.7.0 e 2.8.0; `roadmap-release.js` com 278.566 caracteres LF e folga de 5.934; `coordinator.js:1520` usando `--absolute-git-dir`.

## O que não verifiquei

- Os 45 PT-* e os números de custo e tempo do relatório da outra sessão: vêm de outro projeto, que eu não podia ler.
- Item 4: o cenário exato (tarefa sem arquivos fechada por pessoa e fora do `doneMap`).
- Item 18: "pacote antigo legível no fallback".
- Item 20: o texto exato da ação devolvida com `failKind` `infra`.
- Item 14: o caminho `human-input` até o registro da decisão.
- Item 3: quanto tempo os timers somam de fato ao suite.
- Itens 7, 9 e 12: a folga dos orçamentos de prosa (`prose-budget.test.mjs`) não foi medida.
- Nenhum suite completo foi rodado; só `verify-run.test.mjs` (49/49) e as reproduções dos itens 5 e 6 em um diretório temporário da sessão.
