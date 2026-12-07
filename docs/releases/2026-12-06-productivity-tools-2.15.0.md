# Nota de atualização: productivity-tools 2.15.0

Data: 2026-12-06. Sobre a 2.14.2.

Versão menor que reúne o trabalho dos itens P0 a P3 do plano de evolução do `productivity-tools` (feito por outro agente de IA, em 6 commits, mantido depois de revisão) e as entregas do roadmap de correções que o revisou. As correções tiraram do plano o que não tinha caminho revisável até o merge ou o push, devolveram o que regredia e documentaram o que ficou.

**Medida num lote pago depois da publicação:** veja a seção "Medição".

**Por que 2.15.0 e não 2.14.3:** o número 2.14.3 já é o de uma branch de volta, e a versão traz recursos novos compatíveis (`workflow-status.mjs`, avisos do preflight, tratamento do trailer).

**A versão mínima do Claude Code não muda.** O `roadmap-release` continua pedindo a 2.1.332 ou mais recente (o `compatibility` do skill não foi tocado).

## Antes e depois de atualizar

- Para atualizar: `claude plugin marketplace update claude-play`, `claude plugin update productivity-tools@claude-play` e `/reload-plugins` (ou reinicie).
- **Rode `/reload-plugins` ou reinicie a sessão antes de qualquer execução.** Os dois workflows, vários scripts, o texto de agentes e o `SKILL.md` do `roadmap-release` mudaram.
- **Uma entrega do `roadmap-release` em andamento, vinda da 2.14.2:** vale o mesmo critério das versões anteriores, de que a aprovação final gravada e um registro de parada `stale-evidence` só valem para a mesma versão do plugin; a revisão final já aprovada roda de novo. Retomar na 2.15.0 uma execução parada na 2.14.2 não foi medido nem exercitado.
- **Plano `plan/1` escrito na 2.14.2:** continua passando em `plan-tool check`. A regra nova `edge-case-untested` é um aviso para esses planos (veja "Resultado do D8").
- **Usa `attribution.commit` vazio nas configurações, ou `trailer: ""`:** agora isso significa nenhum trailer. Veja "Mudanças de comportamento".
- Para relançar uma execução do `plan-coordinator` em andamento, vale o de sempre (seção "Relaunch" do `delegation-protocol.md`): carregue o skill de novo depois da atualização e troque o `progress` dos args pelo `scripts/progress.mjs` da pasta nova.

## O que sai

Nenhum dos itens abaixo estava na 2.14.2 (conferido por busca no código da tag): saem de uma árvore de trabalho, não de uma versão publicada.

### Scripts e comandos removidos

- `scripts/orchestrate.mjs` (e seu teste).
- `skills/roadmap-release/scripts/git-step.mjs` (e seu teste).
- O subcomando `verify-and-integrate` de `pre-merge.mjs`. Chamá-lo agora é erro de uso e o `HEAD` não muda; o `check` continua.
- Motivo: eram do trabalho do agente `agy` e faziam merge, removiam worktrees ou mexiam no rastreador sem um caminho revisável até o merge ou o push, e nada os chamava. O fluxo suportado continua sendo o Workflow (`productivity-tools:release-workflow` e `coordinator-workflow`).

### Opções de workflow removidas

- `parallelTasks`, `fastResync`, `routedReview`, `serializeReviewWithLocks`, `authorModel` e a opção `slow` dos gates.
- Nenhuma estava documentada nem era chamada por um skill; `waveTest` não sai e continua como campo do plano.
- O workflow lê só os argumentos da tabela nova `Run arguments` de `references/config.md`.

## O que fica e é novo

- **Aviso do preflight.** Avisa quando `includeGitInstructions` não é `false` nas configurações (quebra o prefixo do cache dos prompts depois de um `git commit`); avisa quando um gate de testes não cita diretório de testes e nenhum diretório ou arquivo de teste é achado na raiz; e devolve um resumo `checkerSummary` do checker do roadmap (erros, avisos, códigos).
- **Trailer dos commits.** O preflight devolve `trailer` e `trailerDisabled`; o workflow aceita `trailer` e `trailerDisabled`. Sem nenhum dos dois, vale o padrão `Co-Authored-By: Claude <noreply@anthropic.com>`.
- **`scripts/workflow-status.mjs`.** Resume `progress.json`, `run.json` e o diário numa fotografia JSON ou em texto, só leitura (não altera nenhum arquivo de estado), com limites de tamanho nos campos e na lista de bloqueios e avisos.
- **`--payload-file`** em `verify-run.mjs` (`group`, `read`, `check`, `procs`) e em `run-record.mjs` (`approve`, `stale`, `prep`): o JSON vem de um arquivo, não da linha de comando. Aceita JSON puro ou `encodeURIComponent(JSON)`. O `CMD_CAP` dos workflows continua existindo.
- **`reviewLogs` no `verify-run check` (decisão DEC-014 do roadmap de correções).** Recusa `reviewLogs` que não é lista, entrada que não é objeto, `sha256` que não é texto e caminho inseguro. A checagem é nova (a 2.14.2 não examinava `reviewLogs`): entrada sem `sha256` só tem a existência do arquivo conferida, porque o único produtor (`roadmap-release.js`) não envia `sha256`; com `sha256`, ele é conferido. O arquivo é lido no alvo quando a entrega já foi integrada e, antes disso, na branch da entrega.
- **Autorização endurecida.** `authorizeExternal` recusa item-objeto com `scope` ou `reason` (a autorização nunca fica mais larga do que a pessoa escreveu); o erro nomeia o item. O `SKILL.md` do `roadmap-release` volta a dizer que um delegado de decisão também não autoriza pela pessoa.
- **Entrada do `capture.mjs` continua síncrona.** A tentativa de torná-la assíncrona foi desfeita; o `Atomics.wait` segue no arquivo. O caminho de execução bloqueante só foi isolado numa função.
- **`seedDefects` no cenário de medição.** `make-scenario.mjs` e `run-batch.mjs` ganham `--with-claude-md` e `--seed-defect <code-points|quality-restricted>`; o defeito semeado vai para `scenario.seedDefects` (não colide mais com `scenario.seeded`).
- **`tools/measure`:** o classificador de papel de `session-metrics.mjs` só aplica as regras de papel a execuções de workflow e ganhou padrões novos.
- **`config.md`:** tabela "Run arguments" com os argumentos do `Workflow`.
- **`--help` / `--help --json`** em `preflight.mjs`, `verify-run.mjs`, `run-record.mjs` e `pre-merge.mjs`.
- **Texto de agentes:** `test-integrity` passa a ter `omitClaudeMd: true`; `task-reviewer` ganhou regras para a lente `spec` ao lado de `quality` (leitura estática, sem rodar comandos que mudam estado) e para tarefa retomada.
- **Descrições e instruções mais curtas:** as descrições dos skills `roadmap-release` e `roadmap-planner` e o corpo do `SKILL.md` do `roadmap-release` foram enxugados (o E4 devolveu as frases de autorização). Os comentários longos do `roadmap-release.js` e do `coordinator.js` foram para `workflow/maintainer-notes.md`; isso explica a queda de tamanho abaixo.
- **Reversões do plano:** o laço de revisão volta ao comportamento anterior ao PT-007 (`closedIds` revertido, E3); a entrada do `capture.mjs` volta à síncrona (E7).

## Entregas parciais do plano

- **P2.3 (parcial).** Entregue: `--payload-file` em `verify-run.mjs` e `run-record.mjs`. Não entregue: a troca do `Atomics.wait` do `capture.mjs` por espera orientada a eventos (revertida) e a retirada do `CMD_CAP` dos workflows (ele segue em 13 linhas do `roadmap-release.js` e 8 do `coordinator.js`).
- **P2.1 (não entregue).** O runner Node que substituiria a orquestração por `Workflow(...)` era o `orchestrate.mjs`, que saiu. O fluxo é só o Workflow.
- **P1.2 (não entregue).** O script composto de git, `git-step.mjs`, saiu; os passos `setup`, `sync`, `merge` e `cleanup` seguem como passos de agente, sem script composto (os de `sync` e `merge` só ganham a linha de trailer quando há uma). O subcomando de `docs` e `review-log` e a troca de modelo de `spec-author` e `plan-author` não constam do código desta versão.
- **P3.1 (parcial, só a parte offline).** Entregue: classificação de papéis em `session-metrics.mjs`, variantes de cenário (`--with-claude-md`, `--seed-defect`) e os testes. Não entregue: a entrada nova em `BATCHES` de `lote-gate.mjs` e qualquer lote pago (`lote-gate.mjs` não mudou).
- Os demais itens (P0.1 a P0.4, P1.1, P1.3 a P1.5, P2.2) entraram em maior ou menor parte; esta nota não afirma o alcance de cada um nem ganho medido.
- Fora do escopo desta versão, segundo o roadmap: o que sobra de P2.3, P2.1, P1.2 e dos cenários do `lote-gate.mjs` fica para um roadmap futuro.

## Resultado do D8: `edge-case-untested`

- Decisão do dono, registrada como DEC-017 no roadmap de correções: `edge-case-untested` é um **aviso** para planos, não um erro duro, e a versão fica 2.15.0.
- A regra, vinda do P1.5, apontaria um caso de borda coberto só por tarefas sem `files.test` (ou sem `checks` em tarefa isenta ou `noCommit`).
- Planos escritos na 2.14.2 continuam passando em `plan-tool check`.

## Mudanças de comportamento que você pode notar

- **Trailer (mudança).** Na 2.14.2, `attribution.commit` vazio nas configurações dava o trailer padrão mais um aviso. Agora `attribution.commit` vazio, ou `trailer: ""`, significa **nenhum trailer**, sem aviso; o preflight devolve `trailerDisabled: true`. Um `attribution.commit` não vazio e fora do formato seguro continua sendo descartado com aviso, e vale o padrão.
- **Preflight.** Mais avisos (veja acima).
- **`verify-run check`.** Passa a examinar `reviewLogs` e pode recusar um malformado ou com caminho inseguro, o que a 2.14.2 não fazia.
- **`authorizeExternal`.** Um item-objeto com `scope` ou `reason` é recusado com erro.
- **Revisão por tarefa.** O texto do `task-reviewer` e o do laço de revisão mudaram; nenhum efeito medido.
- **`plan-tool check`.** Veja "Resultado do D8". O P1.5 também trouxe o aviso `acceptance-no-test-file`, para um critério executável coberto só por tarefas sem arquivo em `files.test`; é só aviso.

## Compatibilidade

- Os `compatibility` dos skills, o conjunto de agentes (dois deles com texto novo, veja acima), os argumentos dos workflows (menos as opções removidas acima e mais o novo `trailerDisabled`), os formatos `spec/1`, `plan/1` e `run/1` e o checker do roadmap não mudam. A versão mínima do Claude Code segue 2.1.332 para o `roadmap-release` e 2.1.322 para o `plan-coordinator`.
- Tamanho em caracteres LF (conferido com `node -e`, contando só LF) no `HEAD`, com o limite entre parênteses:
  - `roadmap-release.js`: 235.625 (255.000); na 2.14.2 eram 249.907.
  - `release-specplan.js`: 76.486 (120.000); na 2.14.2 eram 76.328.
  - `coordinator.js`: 90.392 (95.000); na 2.14.2 eram 94.551.

## Medição

Medida num lote pago depois da publicação, sobre o commit publicado: [relatório do lote](../reports/2026-12-06-lote-2-15-0.md).

- **3 execuções válidas, 0 inválidas**, do mesmo cenário do lote da 2.14.0 (`parada-retomada` com a falha de merge, modelo `opus`). A regra da reserva da trava de gasto fechou o lote com duas, e a terceira coube depois de o dono subir o teto do lote de US$ 21 para US$ 22.
- **Custo:** em média US$ 5,69 por execução, contra US$ 4,86 na 2.14.0 (**+17,1%**), com contagem de agentes quase igual. A [investigação posterior](../reports/2026-12-07-investigacao-custo-2-15-0.md) atribui cerca de 81% do aumento à montagem da medição, não ao plugin: o lote rodou com os sandboxes sob a pasta pessoal e o Claude Code carregou ali os `CLAUDE.md` do usuário (cerca de 6,2 mil tokens por contexto, em 69 contextos). Sem esse bloco, o custo seria cerca de US$ 5,02 por execução (+3,2%, dentro do ruído). A mudança do plugin economiza cerca de US$ 0,08 por execução (`SKILL.md` menor) e pode custar em média US$ 0,12 em leituras variáveis do `operator.md` (cada leitura inteira custou cerca de US$ 0,17 a 0,18, em 2 de 6 sessões retomadas).
- **Tempo:** a parada, a retomada e a retomada2 levaram em média 3,6%, 6,0% e 3,8% a menos que na 2.14.0; a velocidade do serviço não foi controlada, então isso não é atribuído ao plugin.
- **O reaproveitamento do E131 disparou nas 3 de 3 retomadas**, sem revisão final nem integridade de testes depois da falha, como na 2.14.0.
- **A retomada usa até 91% do orçamento da fase** (US$ 2,73 de US$ 3,00) e a retomada2, até 89%: um aumento de cerca de 10% a mais tornaria a execução inválida por orçamento.

## Como voltar (volta 2.15.1)

Prefira corrigir adiante numa `2.15.x`. Em último caso, a volta é a branch `volta/productivity-tools-2.15.1`, com o conteúdo da 2.14.2 numerado 2.15.1; **publicá-la pede autorização explícita do dono**. Depois de publicada, atualize com `claude plugin marketplace update claude-play`, `claude plugin update productivity-tools@claude-play` e `/reload-plugins` (ou reinicie) e, numa execução do `plan-coordinator` em andamento, carregue o skill de novo antes de relançar, trocando o `progress` pelo `scripts/progress.mjs` da pasta nova.

Ao voltar, perdem-se os avisos do preflight, o `workflow-status.mjs`, o `--payload-file` e o tratamento novo de trailer. Como a versão muda, a aprovação final e o registro de parada gravados pela 2.15.0 não valem na 2.15.1.

## Limites conhecidos

- Ao verificar esta versão, a suíte do Windows (G8) teve duas falhas de ambiente diferentes em duas execuções (porta 48731 em uso, e `EPERM` ao gravar um arquivo de estado) e passou na terceira; as causas seguem registradas como pendência do roadmap.
- Só o cenário fixo do lote (parada, retomada com falha de merge e retomada2, 3 execuções) foi exercitado num runtime real; os demais caminhos dos prompts novos ou alterados, não.
- Entregas parciais: P2.3, P2.1, P1.2 e P3.1 (veja acima).
- `aggregate.json` do `run-batch.mjs` não registra `seedDefect` nem `withClaudeMd`: um lote com essas opções não se distingue de um lote simples.
- A opção de revisor de tarefa em modelo mais barato (antigo `routedReview`) saiu sem medição; a questão segue aberta.
- Os [limites da nota da 2.14.0](2026-12-05-productivity-tools-2.14.0.md#limites-conhecidos) continuam valendo.

## Errata (2026-12-07)

Depois da publicação, o lote de medição da 2.15.0 mudou `BATCHES` em `tools/measure/lote-gate.mjs` (arnês, não distribuído no plugin): a entrada E12 foi criada (commit `bf87957a`) e o teto do lote subiu de US$ 21 para US$ 22 (commit `eedd3741`), como se vê em `tools/measure/lote-gate.mjs:36`. A frase "(`lote-gate.mjs` não mudou)" da seção de entregas parciais vale para o código publicado, não para o arnês atual. Os dois commits não são ancestrais da tag `productivity-tools--v2.15.0`.
