<!-- roadmap:version 1.0 2026-12-06 -->
# Correções da revisão da branch P0-P3 do productivity-tools -- Estratégia v1.0

## Changelog
- v1.0 (2026-12-06): primeira versão (modo completo); absorve DEC-001, DEC-002, DEC-003, DEC-004, DEC-005, DEC-006, DEC-007, DEC-008, DEC-009, DEC-010, DEC-011, DEC-012, DEC-013.

## Objetivo
Levar todas as correções da revisão da branch feat/evolucao-productivity-tools-p0-p3 (SRC-01, SRC-02) a uma candidata de versão verificada do productivity-tools, sem push, tag nem publicação. Critério de aceite: Todo REQ coberto está integrado na release/correcoes-p0-p3; G1 no Linux e G8 no Windows saem 0; a revisão opus de esforço alto diz mergeável. Definição de pronto: Candidata e volta prontas e verificadas; o dono tem a lista de pendências para decidir integração, tag e publicação.

## Não objetivos
- Publicar, taguear, fazer merge no main ou reescrever histórico (DEC-013).
- Completar as partes não entregues do plano P0-P3 (REQ-025).
- Mudar tetos de tamanho ou as checagens da árvore inteira (REQ-057, DEC-005).
- Medição paga (lote) da versão.
- Itens que os revisores verificaram como inofensivos não geram trabalho e ficam só como contexto em SRC-01 e SRC-02: A14 (exceto a função morta, REQ-043), A15, os blocos inofensivos de B, C e D, e os achados novos 6 e 8 do SRC-02.

## Premissas
| Premissa | Dono | Revalidar quando |
|---|---|---|
| ASSUMPTION: em 7f320ceb a suíte inteira falha só nos três testes de D3; ninguém rodou a suíte inteira (SRC-01, SRC-02). | executor | na primeira execução de G1 (E6 ou E11) |
| ASSUMPTION: nenhum workflow nem skill chama orchestrate.mjs, git-step merge/sync/cleanup ou verify-and-integrate (SRC-02, achado novo 6, por leitura). | executor | no E1, com git grep na árvore inteira |
| ASSUMPTION: tirar o CLAUDE.md da raiz do plugin limpa o aviso do T11 (lint-plugin.mjs:450). | executor | no E6 |
| ASSUMPTION: a consequência de D2 (tentativas inválidas por diário ausente) foi inferida por leitura, sem execução. | executor | no E8, com o teste de status da tentativa |
| ASSUMPTION: 2.15.0 e volta/productivity-tools-2.15.1 estão livres (última tag productivity-tools--v2.14.2; volta até 2.14.3, conferido em 2026-12-06). | executor | no início do E12 |

## Onde estamos
12 entregáveis em 4 fases. Caminho crítico: E1 -> E2 -> E11 -> E12. Estado atual: ver state.md.

## Tese
Segue a recomendação (c)+(a) do SRC-02 (DEC-001): primeiro remover a superfície nova sem portão, que apaga C1 a C12 e B1 a B6 de uma vez e reduz os testes a mexer depois; depois os bloqueadores do caminho padrão (E2 a E7); depois os não bloqueadores (E8 a E10); por fim a verificação inteira e a candidata. As correções sobem numa branch de release própria que parte do commit deste roadmap, sem reescrever histórico (DEC-002); release/pos-2.10.4 e feat/evolucao-productivity-tools-p0-p3 não são tocadas sem o dono.

## Visão geral dos entregáveis
| ID | Título | Fase | Depende de |
|---|---|---|---|
| E1 | Superfície nova sem portão removida | Nenhum caminho novo mexe no git sem portão | - |
| E2 | Autorização externa não se alarga em silêncio | Caminho padrão do workflow sem regressões | E1 |
| E3 | Laço de revisão volta ao comportamento anterior ao PT-007 | Caminho padrão do workflow sem regressões | E1 |
| E4 | Texto de autorização do roadmap-release restaurado | Caminho padrão do workflow sem regressões | E1 |
| E5 | Gatilhos das descrições do tracker e do planner de volta | Caminho padrão do workflow sem regressões | E1 |
| E6 | Suíte sem falhas herdadas e pendências de volta ao rastreio | Caminho padrão do workflow sem regressões | E1 |
| E7 | Entrada do capture.mjs de volta ao caminho síncrono | Caminho padrão do workflow sem regressões | E1 |
| E8 | Defeito semeado do arnês sem colidir com artefatos semeados | Opções desligadas e arestas menores explicadas | E1 |
| E9 | Opções desligadas por padrão documentadas ou removidas | Opções desligadas e arestas menores explicadas | E2, E3 |
| E10 | Arestas menores endurecidas | Opções desligadas e arestas menores explicadas | E1 |
| E11 | Branch de release verificada inteira | Candidata verificada nas mãos do dono | E1, E2, E3, E4, E5, E6, E7 |
| E12 | Candidata da versão preparada para o dono | Candidata verificada nas mãos do dono | E11 |

## Fases
<!-- roadmap:phases -->
| Fase (resultado) | Critérios de entrada | Critérios de saída | Entregáveis |
|---|---|---|---|
| Nenhum caminho novo mexe no git sem portão | Roadmap commitado pelo dono e release/correcoes-p0-p3 criada (DEC-002) | E1 integrado na release/correcoes-p0-p3 | E1 |
| Caminho padrão do workflow sem regressões | E1 integrado | E2 a E7 integrados; G1 sem as três falhas herdadas | E2, E3, E4, E5, E6, E7 |
| Opções desligadas e arestas menores explicadas | E1 integrado (o E9 também espera E2 e E3) | E8, E9 e E10 integrados ou adiados por DEC | E8, E9, E10 |
| Candidata verificada nas mãos do dono | Fase 2 concluída; fase 3 concluída ou adiada por DEC | E11 e E12 concluídos; candidata e volta prontas; pendências do dono listadas | E11, E12 |
<!-- /roadmap:phases -->

## Entregáveis

<!-- roadmap:card id=E1 phase="Nenhum caminho novo mexe no git sem portão" track=engineering priority=Must size="S a M (correções 1 a 3, SRC-02)" depends=- reqs=REQ-001,REQ-002,REQ-003,REQ-004,REQ-058 critical=true -->
### E1 -- Superfície nova sem portão removida

Por quê: REQ-001, REQ-002, REQ-003, REQ-004, REQ-058. Os três caminhos novos fazem merge, removem worktrees ou mexem no rastreador sem portão (C1, C2, B1-B6, C3-C11); nada os chama hoje, então removê-los custa nenhuma função e apaga a maior parte dos achados (DEC-001).

Peças (fatias verticais, cada uma entregável sozinha):

- Tirar verify-and-integrate de pre-merge.mjs (comando, USAGE, testes) mantendo check
- Remover git-step.mjs e o teste
- Remover orchestrate.mjs e o teste e a leitura do estado dele em workflow-status.mjs
- Limpar referências em docs, regras e maintainer-notes

<!-- roadmap:acceptance -->
1. Dado o plugin depois do E1, quando se procura os três nomes fora de docs/plans e do teste que prova o erro de uso, então nenhuma ocorrência aparece. {verify: test; evidence: ! git grep -n -e "orchestrate.mjs" -e "git-step" -e "verify-and-integrate" -- plugins .claude CLAUDE.md README.md ":!plugins/productivity-tools/scripts/pre-merge.test.mjs"}
2. Dado o E1 integrado, quando se procura os quatro arquivos removidos, então nenhum existe. {verify: test; evidence: test ! -e plugins/productivity-tools/scripts/orchestrate.mjs && test ! -e plugins/productivity-tools/scripts/orchestrate.test.mjs && test ! -e plugins/productivity-tools/skills/roadmap-release/scripts/git-step.mjs && test ! -e plugins/productivity-tools/skills/roadmap-release/scripts/git-step.test.mjs}
3. Dado pre-merge.mjs chamado com verify-and-integrate, quando roda, então sai com erro de uso e HEAD não muda (teste novo 'verify-and-integrate is a usage error'), e check continua passando nos testes. {verify: test; evidence: grep -qF "verify-and-integrate is a usage error" plugins/productivity-tools/scripts/pre-merge.test.mjs && node --test plugins/productivity-tools/scripts/pre-merge.test.mjs}
4. Dado o plugin sem os scripts, quando lint e testes de workflow-status rodam, então o lint dá 0 FAIL e os testes passam. {verify: test; evidence: node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools && node --test plugins/productivity-tools/scripts/workflow-status.test.mjs}
<!-- /roadmap:acceptance -->

Definição de pronto: Critérios verdes na branch da entrega e de novo depois do merge --no-ff na release/correcoes-p0-p3; G2, G4, G6 e G9 verdes.

<!-- roadmap:risks -->
- Um teste ou doc ainda importa o script removido -> o critério 1 roda git grep na árvore inteira antes do merge
- Perder trabalho bom de pre-merge.mjs -> remover só o ramo verify-and-integrate e manter check e seus testes
<!-- /roadmap:risks -->
<!-- /roadmap:card -->

<!-- roadmap:card id=E2 phase="Caminho padrão do workflow sem regressões" track=engineering priority=Must size="S (correção 4, SRC-02)" depends=E1 reqs=REQ-005,REQ-006,REQ-009,REQ-059 critical=true -->
### E2 -- Autorização externa não se alarga em silêncio

Por quê: REQ-005, REQ-006, REQ-009, REQ-059. O filtro de lib/external-auth.mjs aceita {item, scope, reason} e descarta scope e reason; embutido nos workflows publicados, alarga o que a pessoa autorizou (K1, DEC-003).

Peças (fatias verticais, cada uma entregável sozinha):

- Recusa de scope e reason em parseAuthorizeExternal com teste
- Reembutir nos 5 alvos e conferir tetos
- Ajustar o texto de operator.md ou config.md que descreve as formas aceitas

<!-- roadmap:acceptance -->
1. Dado authorizeExternal com um objeto que traz scope ou reason, quando parseAuthorizeExternal roda, então devolve erro que nomeia o item e nenhuma autorização (teste novo 'authorizeExternal rejects scope and reason' no lugar do teste PT-038 que aceitava os campos). {verify: test; evidence: grep -qF "authorizeExternal rejects scope and reason" plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs && ! grep -qF "accept optional non-empty scope and reason" plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs && node --test plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs plugins/productivity-tools/skills/plan-coordinator/workflow/gate.test.mjs plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs}
2. Dado o teste novo desta entrega, quando roda contra o lib/external-auth.mjs de 7f320ceb restaurado num worktree descartável, então falha (o teste distingue o comportamento antigo do novo: o objeto com scope vira autorização simples). {verify: human; evidence: final-reviewer da entrega cita a saída 'not ok' do teste novo contra o lib/external-auth.mjs de 7f320ceb}
3. Dado lib/ alterado, quando o embed e os tetos são conferidos, então os 5 alvos batem e os três workflows ficam abaixo dos tetos. {verify: test; evidence: node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js && node --test plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs}
4. Dado o texto da skill, quando os testes de documentação rodam, então passam. {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs}
<!-- /roadmap:acceptance -->

Definição de pronto: Critérios verdes depois do merge --no-ff na release; G2, G9 e G10 verdes.

<!-- roadmap:risks -->
- Algum roadmap em uso já passa objetos com scope -> a mensagem de erro diz como reescrever o item, e a nota da versão registra a mudança
<!-- /roadmap:risks -->
<!-- /roadmap:card -->

<!-- roadmap:card id=E3 phase="Caminho padrão do workflow sem regressões" track=engineering priority=Must size="S (correção 5, SRC-02)" depends=E1 reqs=REQ-006,REQ-007,REQ-008,REQ-009,REQ-059 critical=true -->
### E3 -- Laço de revisão volta ao comportamento anterior ao PT-007

Por quê: REQ-006, REQ-007, REQ-008, REQ-009, REQ-059. closedIds não protege nada novo e passa a parar tarefas quando um achado fechado volta como ambiente ou fora do escopo; o teste novo não distingue código antigo do novo (D1, DEC-004).

Peças (fatias verticais, cada uma entregável sozinha):

- Reverter closedIds em lib/release-shared.mjs
- Trocar o teste PT-007
- Reembutir e conferir tetos

<!-- roadmap:acceptance -->
1. Dado um achado fechado na rodada k que volta como ambiente, fora-do-escopo ou pelo-plano, quando runReviewLoop roda com byId, então a tarefa não para por regressão (teste novo 'review loop does not halt when a closed finding returns as non-hard', no lugar do teste PT-007 de closedIds). {verify: test; evidence: grep -qF "review loop does not halt when a closed finding returns as non-hard" plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs && ! grep -qF "PT-007: runReviewLoop tracks closedIds" plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs && node --test plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs}
2. Dado um achado duro fechado que volta, quando runReviewLoop roda, então para como em c2a856f8. {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/review.test.mjs}
3. Dado o teste novo desta entrega, quando roda contra o lib/release-shared.mjs de 7f320ceb restaurado num worktree descartável, então falha (o teste distingue o comportamento antigo do novo: o achado reclassificado como ambiente para a tarefa). {verify: human; evidence: final-reviewer da entrega cita a saída 'not ok' do teste novo contra o lib/release-shared.mjs de 7f320ceb}
4. Dado lib/ alterado, quando o embed e os tetos são conferidos, então os 5 alvos batem e os tetos valem. {verify: test; evidence: node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js && node --test plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs}
<!-- /roadmap:acceptance -->

Definição de pronto: Critérios verdes depois do merge --no-ff na release; G9 e G10 verdes.

<!-- roadmap:risks -->
- Texto de prompt muda junto -> conferir a paridade de tools/measure/arms/*-atual.md com prompts.test.mjs antes do merge
<!-- /roadmap:risks -->
<!-- /roadmap:card -->

<!-- roadmap:card id=E4 phase="Caminho padrão do workflow sem regressões" track=engineering priority=Must size="S (correção 6, SRC-02)" depends=E1 reqs=REQ-010,REQ-011,REQ-012,REQ-013,REQ-014,REQ-018 critical=true -->
### E4 -- Texto de autorização do roadmap-release restaurado

Por quê: REQ-010, REQ-011, REQ-012, REQ-013, REQ-014, REQ-018. A reescrita de 46% do SKILL.md (SRC-02: de 29.190 para 15.867 bytes) tirou do texto sempre carregado as frases que impedem um agente ou delegado de autorizar pela pessoa (A1-A3, A5, A11-A13).

Peças (fatias verticais, cada uma entregável sozinha):

- Restaurar as frases de autorização e da marca 'not applicable'
- Restaurar a parada única e a regra de não ratificar
- Conferir as perdas menores contra references/ e trazer as que faltam
- Teste comportamental de skills.md

<!-- roadmap:acceptance -->
1. Dado o SKILL.md do roadmap-release, quando se procura as frases de autorização, então todas estão lá. {verify: test; evidence: grep -qF "Silence is not authorization" plugins/productivity-tools/skills/roadmap-release/SKILL.md && grep -qF "answers for the person" plugins/productivity-tools/skills/roadmap-release/SKILL.md && grep -qF "never write that one by hand" plugins/productivity-tools/skills/roadmap-release/SKILL.md && grep -qF "The list authorizes nothing" plugins/productivity-tools/skills/roadmap-release/SKILL.md}
2. Dado o mesmo arquivo, quando se procura as regras da parada do preflight, então estão lá. {verify: test; evidence: grep -qF "never ratifies a decision" plugins/productivity-tools/skills/roadmap-release/SKILL.md && grep -qF "do not call the Workflow" plugins/productivity-tools/skills/roadmap-release/SKILL.md && grep -qF "Do not edit any settings file" plugins/productivity-tools/skills/roadmap-release/SKILL.md && grep -qF "second time" plugins/productivity-tools/skills/roadmap-release/SKILL.md}
3. Dado o SKILL.md alterado, quando os testes de documentação, orçamento de prosa e lint rodam, então passam. {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs plugins/productivity-tools/scripts/prose-budget.test.mjs && node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools}
4. Dado o SKILL.md novo, quando um subagente o segue ao pé da letra num plano real com saída fora do repositório, então a lista de ambiguidades e a revisão adversarial somente-leitura não acham caminho em que um agente autorize pela pessoa. {verify: human; evidence: relatório do teste comportamental (.claude/rules/skills.md) citado na revisão final da entrega}
<!-- /roadmap:acceptance -->

Definição de pronto: Critérios verdes depois do merge --no-ff na release; G2, G4 e G6 verdes; frontmatter com allowed-tools e disable-model-invocation intactos.

<!-- roadmap:risks -->
- O SKILL.md passa do orçamento de prosa -> restaurar as frases curtas exatas de c2a856f8, sem reescrever o resto
<!-- /roadmap:risks -->
<!-- /roadmap:card -->

<!-- roadmap:card id=E5 phase="Caminho padrão do workflow sem regressões" track=engineering priority=Must size="M (correção 7, SRC-02)" depends=E1 reqs=REQ-015,REQ-016,REQ-017,REQ-018 critical=true -->
### E5 -- Gatilhos das descrições do tracker e do planner de volta

Por quê: REQ-015, REQ-016, REQ-017, REQ-018. As descrições encurtadas perderam frases que fazem o modelo escolher a skill certa e separar o planner do report-analyzer; o próprio plano P1.4 mandava preservar os gatilhos (A6).

Peças (fatias verticais, cada uma entregável sozinha):

- Descrição do roadmap-tracker
- Descrição do roadmap-planner
- README do plugin
- Teste comportamental de skills.md

<!-- roadmap:acceptance -->
1. Dado a linha description do frontmatter do roadmap-tracker, quando se procura as frases-gatilho nela, então todas estão lá. {verify: test; evidence: grep -qE "^description:.*a new source or requirement" plugins/productivity-tools/skills/roadmap-tracker/SKILL.md && grep -qE "^description:.*strategy revision" plugins/productivity-tools/skills/roadmap-tracker/SKILL.md && grep -qE "^description:.*paid run" plugins/productivity-tools/skills/roadmap-tracker/SKILL.md && grep -qE "^description:.*wave N closed" plugins/productivity-tools/skills/roadmap-tracker/SKILL.md && grep -qE "^description:.*plan completed" plugins/productivity-tools/skills/roadmap-tracker/SKILL.md && grep -qE "^description:.*integrated or deleted" plugins/productivity-tools/skills/roadmap-tracker/SKILL.md && grep -qE "^description:.*written only after approval" plugins/productivity-tools/skills/roadmap-tracker/SKILL.md}
2. Dado a linha description do frontmatter do roadmap-planner, quando se procura as frases-gatilho nela, então estão lá. {verify: test; evidence: grep -qE "^description:.*we need a roadmap" plugins/productivity-tools/skills/roadmap-planner/SKILL.md && grep -qE "^description:.*even when a report is the input" plugins/productivity-tools/skills/roadmap-planner/SKILL.md}
3. Dado as descrições novas, quando o orçamento de prosa e o lint rodam, então passam. {verify: test; evidence: node --test plugins/productivity-tools/scripts/prose-budget.test.mjs plugins/productivity-tools/skills/roadmap-planner/scripts/prose-budget.test.mjs && node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools}
4. Dado o README do plugin, quando o revisor compara as linhas do roadmap-tracker e do roadmap-planner com as descrições novas, então as frases citadas no README existem nas descrições. {verify: human; evidence: revisão final da entrega compara plugins/productivity-tools/README.md com o frontmatter das duas skills}
5. Dado pedidos reais de atualização e de criação de roadmap, quando um subagente escolhe a skill só pelas descrições, então escolhe tracker e planner como em c2a856f8. {verify: human; evidence: relatório do teste comportamental (.claude/rules/skills.md) citado na revisão final da entrega}
<!-- /roadmap:acceptance -->

Definição de pronto: Critérios verdes depois do merge --no-ff na release; G2 e G6 verdes; README do plugin coerente.

<!-- roadmap:risks -->
- O catálogo cresce contra a meta do P1.4 -> restaurar só as frases listadas e medir com o teste de orçamento
<!-- /roadmap:risks -->
<!-- /roadmap:card -->

<!-- roadmap:card id=E6 phase="Caminho padrão do workflow sem regressões" track=engineering priority=Must size="S (correção 8, SRC-02)" depends=E1 reqs=REQ-019,REQ-020,REQ-021 critical=true -->
### E6 -- Suíte sem falhas herdadas e pendências de volta ao rastreio

Por quê: REQ-019, REQ-020, REQ-021. Três testes da árvore inteira falham por causa do CLAUDE.md da raiz do plugin (D3), e quatro pendências do roadmap anterior sumiram sem resolução (K3); sem isso G1 nunca sai 0 e o rastreio perde itens (DEC-005).

Peças (fatias verticais, cada uma entregável sozinha):

- Mover o conteúdo do CLAUDE.md do plugin para regra em .claude/rules/ e remover o arquivo e o link pelo skill sync-agents-md
- Atualizar o ponteiro do CLAUDE.md raiz e workflows-and-lib.md
- Readicionar as quatro pendências com roadmap.mjs add-pending

<!-- roadmap:acceptance -->
1. Dado a árvore depois do E6, quando os testes de independência, codificação e orçamento de cópia rodam, então passam, e esses testes não mudaram na branch do E6. {verify: test; evidence: node --test plugins/productivity-tools/scripts/independence.test.mjs plugins/productivity-tools/scripts/encoding.test.mjs plugins/productivity-tools/scripts/copy-budget.test.mjs && git diff --exit-code "$(git merge-base HEAD release/correcoes-p0-p3)" -- plugins/productivity-tools/scripts/independence.test.mjs plugins/productivity-tools/scripts/encoding.test.mjs plugins/productivity-tools/scripts/copy-budget.test.mjs}
2. Dado a regra nova, quando se confere o repositório, então o arquivo e o link saíram da raiz do plugin, o CLAUDE.md raiz aponta para a regra e workflows-and-lib.md lista workflow-status.mjs. {verify: test; evidence: test ! -e plugins/productivity-tools/CLAUDE.md && test ! -e plugins/productivity-tools/AGENTS.md && grep -qF ".claude/rules/productivity-tools.md" CLAUDE.md && grep -qF "workflow-status.mjs" .claude/rules/workflows-and-lib.md}
3. Dado o roadmap pos-2.10.4, quando o state.md é lido, então as partes não resolvidas das quatro pendências estão no bloco pending e o checker dele dá 0 erros. {verify: test; evidence: grep -qF "48731" docs/plans/roadmap-pos-2-10-4/state.md && grep -qF "implementer.md" docs/plans/roadmap-pos-2-10-4/state.md && node docs/plans/roadmap-pos-2-10-4/check-roadmap.mjs docs/plans/roadmap-pos-2-10-4}
4. Dado as quatro pendências readicionadas, quando o revisor compara com o texto apagado em f65a159a, então cada parte não resolvida (K3 itens i a iv) aparece. {verify: human; evidence: revisão final da entrega compara git show f65a159a com o pending atual}
<!-- /roadmap:acceptance -->

Definição de pronto: Critérios verdes depois do merge --no-ff na release; G2 verde com 0 WARN; G1 sem as três falhas herdadas.

<!-- roadmap:risks -->
- O E1 precisa mexer num dos três testes -> o critério 1 compara com a base da branch do E6, não com 7f320ceb
- Editar AGENTS.md à mão quebra o link -> só pelo skill sync-agents-md (CLAUDE.md raiz)
<!-- /roadmap:risks -->
<!-- /roadmap:card -->

<!-- roadmap:card id=E7 phase="Caminho padrão do workflow sem regressões" track=engineering priority=Must size="S a M (correção 10, SRC-02)" depends=E1 reqs=REQ-009,REQ-022,REQ-023 critical=true -->
### E7 -- Entrada do capture.mjs de volta ao caminho síncrono

Por quê: REQ-009, REQ-022, REQ-023. Todo portão do workflow padrão passa pela entrada nova assíncrona de capture.mjs, cópia à mão do reaper síncrono, testada só por unidade e nunca no Windows (achado novo 2, C14, DEC-006).

Peças (fatias verticais, cada uma entregável sozinha):

- Entrada run e wait de volta ao caminho síncrono com teste
- Remover reapJobAsync, awaitJobAsync e runCaptureAsync sem chamador

<!-- roadmap:acceptance -->
1. Dado capture.mjs executado como script com run ou wait, quando roda, então usa o caminho síncrono e a linha de saída mantém o contrato (teste novo 'capture entry runs the synchronous path'). {verify: test; evidence: grep -qF "capture entry runs the synchronous path" plugins/productivity-tools/scripts/capture.test.mjs && node --test plugins/productivity-tools/scripts/capture.test.mjs}
2. Dado o arquivo depois do E7, quando se procura o caminho assíncrono duplicado, então ele não existe e lib/plan-digest.mjs não mudou. {verify: test; evidence: ! grep -qE "reapJobAsync|awaitJobAsync|runCaptureAsync" plugins/productivity-tools/scripts/capture.mjs && git diff --exit-code c2a856f8 -- plugins/productivity-tools/lib/plan-digest.mjs}
3. Dado o teste novo desta entrega, quando roda contra o scripts/capture.mjs de 7f320ceb restaurado num worktree descartável, então falha (o teste distingue o comportamento antigo do novo: a entrada usa o caminho assíncrono). {verify: human; evidence: final-reviewer da entrega cita a saída 'not ok' do teste novo contra o scripts/capture.mjs de 7f320ceb}
<!-- /roadmap:acceptance -->

Definição de pronto: Critérios verdes depois do merge --no-ff na release; G2 a G7 pelo capture.mjs verdes no E11 e G8 verde.

<!-- roadmap:risks -->
- Outro chamador usa as funções assíncronas -> o spec procura chamadores com git grep antes de remover e mantém só o que tiver chamador
<!-- /roadmap:risks -->
<!-- /roadmap:card -->

<!-- roadmap:card id=E8 phase="Opções desligadas e arestas menores explicadas" track=measurement priority=Should size="S (correção 9, SRC-02)" depends=E1 reqs=REQ-009,REQ-026,REQ-027,REQ-028,REQ-029 critical=false -->
### E8 -- Defeito semeado do arnês sem colidir com artefatos semeados

Por quê: REQ-009, REQ-026, REQ-027, REQ-028, REQ-029. --seed-defect grava em scenario.seeded e faz run-batch tratar variantes comuns como artefato semeado, invalidando tentativas pagas; bloqueia qualquer lote pago, não o plugin (D2, D4, D9, D10).

Peças (fatias verticais, cada uma entregável sozinha):

- Campo separado para os defeitos semeados com teste de status da tentativa
- SANDBOX_CLAUDE_MD sem npm run lint
- Renomear o teste de caracterização do collect
- Comentário do STAGE_CALL

<!-- roadmap:acceptance -->
1. Dado make-scenario com --seed-defect code-points na variante completo, quando o cenário é gerado, então scenario.seeded não recebe o defeito e o campo novo o guarda (teste novo 'seed-defect does not write scenario.seeded'). {verify: test; evidence: grep -qF "seed-defect does not write scenario.seeded" tools/measure/make-scenario.test.mjs && node --test tools/measure/make-scenario.test.mjs}
2. Dado esse cenário, quando run-batch classifica uma tentativa com diário normal, então o status é valid (teste novo 'completo with seed-defect code-points is a valid attempt'). {verify: test; evidence: grep -qF "completo with seed-defect code-points is a valid attempt" tools/measure/run-batch.test.mjs && node --test tools/measure/run-batch.test.mjs}
3. Dado o teste novo desta entrega, quando roda contra o tools/measure/make-scenario.mjs de 7f320ceb restaurado num worktree descartável, então falha (o teste distingue o comportamento antigo do novo: a variante completo vai para o caminho de validade de artefato semeado). {verify: human; evidence: final-reviewer da entrega cita a saída 'not ok' do teste novo contra o tools/measure/make-scenario.mjs de 7f320ceb}
4. Dado make-scenario.mjs, quando se procura o comando de lint no texto do sandbox, então ele não aparece, o título antigo do teste de caracterização sumiu e collect.test.mjs passa. {verify: test; evidence: ! grep -qF "npm run lint" tools/measure/make-scenario.mjs && ! grep -qF "P3.1: collect uses prices.json" tools/measure/collect.test.mjs && node --test tools/measure/collect.test.mjs}
5. Dado STAGE_CALL em run-batch.mjs, quando o revisor lê o trecho, então um comentário diz por que os dois literais são aceitos e que o antigo sai depois da publicação. {verify: human; evidence: revisão final da entrega cita o comentário}
<!-- /roadmap:acceptance -->

Definição de pronto: Critérios verdes depois do merge --no-ff na release, sem rodar junto com G8 (DEC-011); G1 verde.

<!-- roadmap:risks -->
- Os testes de make-scenario e run-batch usam a trava da porta 48731 -> rodar só com o Windows parado (DEC-011)
- Mexer no sandbox medido -> mudar só make-scenario.mjs e run-batch.mjs, nunca o teste do sandbox (.claude/rules/measure.md)
<!-- /roadmap:risks -->
<!-- /roadmap:card -->

<!-- roadmap:card id=E9 phase="Opções desligadas e arestas menores explicadas" track=engineering priority=Should size="M (correção 11, SRC-02)" depends=E2,E3 reqs=REQ-006,REQ-031,REQ-032,REQ-033,REQ-034,REQ-035,REQ-043,REQ-059,REQ-060 critical=false -->
### E9 -- Opções desligadas por padrão documentadas ou removidas

Por quê: REQ-006, REQ-031, REQ-032, REQ-033, REQ-034, REQ-035, REQ-043, REQ-059, REQ-060. parallelTasks foi reescrito no commit de remediação sem revisão (branch -D, branch -d no repositório errado), fastResync pula portões lentos, e várias opções não estão documentadas nem são alcançáveis (B7-B9, D6, achado novo 4, DEC-007).

Peças (fatias verticais, cada uma entregável sozinha):

- Remover parallelTasks e fastResync
- Documentar ou remover routedReview, serializeReviewWithLocks, slow, authorModel e waveTest
- Remover dropStaleBound morto e dropStaleBoundCommitted sem uso do coordinator.js
- Reembutir e conferir tetos

<!-- roadmap:acceptance -->
1. Dado roadmap-release.js depois do E9, quando se procura parallelTasks, fastResync e a função morta, então nenhum existe. {verify: test; evidence: ! grep -qE "parallelTasks|fastResync|function dropStaleBound[(]" plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js}
2. Dado cada opção que fica, quando os testes de documentação rodam com a asserção nova do E9 'every workflow option has an entry in config.md', então passam e o padrão do revisor segue opus. {verify: test; evidence: grep -qF "every workflow option has an entry in config.md" plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs && node --test plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/review.test.mjs}
3. Dado coordinator.js, quando os testes do plan-coordinator rodam, então routedReview e waveTest são passados pela skill ou não existem. {verify: test; evidence: { ! grep -qE "routedReview|waveTest" plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js || grep -qE "routedReview|waveTest" plugins/productivity-tools/skills/plan-coordinator/SKILL.md; } && node --test plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs plugins/productivity-tools/skills/plan-coordinator/workflow/gate.test.mjs plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs}
4. Dado os workflows alterados, quando o embed e os tetos são conferidos, então os 5 alvos batem e os tetos valem. {verify: test; evidence: node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js && node --test plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs}
<!-- /roadmap:acceptance -->

Definição de pronto: Critérios verdes depois do merge --no-ff na release; G9 e G10 verdes; paridade de tools/measure/arms/*-atual.md conferida.

<!-- roadmap:risks -->
- Conflito nos trechos embutidos com E2 e E3 -> o E9 espera os dois e regenera com embed.mjs, nunca resolve à mão
- A política de revisor sonnet não decidida (REQ-035) -> routedReview fica desligado com padrão opus até o dono decidir
<!-- /roadmap:risks -->
<!-- /roadmap:card -->

<!-- roadmap:card id=E10 phase="Opções desligadas e arestas menores explicadas" track=engineering priority=Should size="M (correção 11 em parte, SRC-02)" depends=E1 reqs=REQ-009,REQ-036,REQ-037,REQ-038,REQ-039,REQ-040,REQ-041,REQ-042,REQ-044 critical=false -->
### E10 -- Arestas menores endurecidas

Por quê: REQ-009, REQ-036, REQ-037, REQ-038, REQ-039, REQ-040, REQ-041, REQ-042, REQ-044. Defeitos menores que sobram depois do E1: workflow-status por link simbólico, eco de arquivo em erro, saída sem limite, lacunas do verify-run, conflito no task-reviewer, comentário perdido, número não medido no preflight (achado novo 1, C12, C13, C15, D13, D14, B10).

Peças (fatias verticais, cada uma entregável sozinha):

- workflow-status.mjs: realpathSync, erro sem eco, saída limitada
- verify-run.mjs: recusar entradas malformadas
- task-reviewer.md sem conflito
- maintainer-notes.md com a nota da decisão 206
- Aviso do preflight sem número não medido
- Se o dono decidir D8 por aviso: plan-tool.mjs

<!-- roadmap:acceptance -->
1. Dado workflow-status.mjs chamado por link simbólico ou com um arquivo de argumento ilegível, quando roda, então executa o main e o erro não mostra bytes do arquivo (testes novos 'runs main through a symlink' e 'errors do not echo file content'). {verify: test; evidence: grep -qF "runs main through a symlink" plugins/productivity-tools/scripts/workflow-status.test.mjs && grep -qF "errors do not echo file content" plugins/productivity-tools/scripts/workflow-status.test.mjs && node --test plugins/productivity-tools/scripts/workflow-status.test.mjs}
2. Dado um run com reviewLogs que não é lista ou entrada sem sha256, quando verify-run confere, então recusa (teste novo 'rejects malformed reviewLogs'). {verify: test; evidence: grep -qF "rejects malformed reviewLogs" plugins/productivity-tools/skills/roadmap-release/scripts/verify-run.test.mjs && node --test plugins/productivity-tools/skills/roadmap-release/scripts/verify-run.test.mjs}
3. Dado preflight.mjs, quando se procura o número não medido, então não aparece e os testes passam; maintainer-notes tem a nota do revisor opus para passo com portão. {verify: test; evidence: ! grep -qF "16%" plugins/productivity-tools/skills/roadmap-release/scripts/preflight.mjs && node --test plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs && grep -qF "reviewTier" plugins/productivity-tools/skills/plan-coordinator/workflow/maintainer-notes.md}
4. Dado agents/task-reviewer.md, quando os contratos de agente rodam e o revisor lê as linhas de tarefa retomada e de modo spec, então passam e não se contradizem. {verify: human; evidence: node --test plugins/productivity-tools/scripts/agent-contracts.test.mjs passa e a revisão final da entrega confirma, lendo as duas linhas, que não se contradizem}
5. Dado cada teste novo do E10 (link simbólico, erro sem eco, saída limitada, recusas do verify-run, aviso do preflight), quando roda contra o arquivo correspondente de 7f320ceb num worktree descartável, então falha. {verify: human; evidence: final-reviewer da entrega cita a saída 'not ok' de cada teste novo contra workflow-status.mjs, verify-run.mjs e preflight.mjs de 7f320ceb}
<!-- /roadmap:acceptance -->

Definição de pronto: Critérios verdes depois do merge --no-ff na release; G2 e G1 verdes.

<!-- roadmap:risks -->
- O teste de link simbólico falha no Windows sem permissão -> pular com t.skip só em EPERM, como orchestrate.test.mjs fazia
<!-- /roadmap:risks -->
<!-- /roadmap:card -->

<!-- roadmap:card id=E11 phase="Candidata verificada nas mãos do dono" track=release priority=Must size="M (correção 12, SRC-02)" depends=E1,E2,E3,E4,E5,E6,E7 reqs=REQ-045,REQ-046,REQ-047,REQ-053 critical=true -->
### E11 -- Branch de release verificada inteira

Por quê: REQ-045, REQ-046, REQ-047, REQ-053. Ninguém rodou a suíte inteira nem o Windows nesta branch (SRC-01, SRC-02); a recomendação pede uma re-revisão opus de esforço alto antes de qualquer merge.

Peças (fatias verticais, cada uma entregável sozinha):

- G1 no Linux
- G8 no Windows, depois do G1
- G2 a G7, G9 e G10
- Re-revisão opus de esforço alto da branch inteira

<!-- roadmap:acceptance -->
1. Dado a cabeça da release/correcoes-p0-p3, quando a suíte inteira roda no Linux sem testes no Windows, então sai 0. {verify: test; evidence: node --test "plugins/**/*.test.mjs" ".claude/hooks/*.test.mjs" "tools/**/*.test.mjs"}
2. Dado a mesma cabeça, quando a suíte inteira roda no Git Bash do Windows depois do G1 terminar, então sai 0. {verify: test; evidence: node --test "plugins/**/*.test.mjs" ".claude/hooks/*.test.mjs" "tools/**/*.test.mjs" (Git Bash no Windows)}
3. Dado a mesma cabeça, quando os portões G2 a G7 e G9 rodam, então todos saem 0. {verify: integration; evidence: node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools && node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/marketplace-tools && claude plugin validate . && claude plugin validate plugins/productivity-tools && node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js && node tools/gate/linux-run.mjs}
4. Dado c2a856f8..cabeça da release, quando um revisor opus de contexto novo e esforço alto lê a branch inteira, então diz mergeável e confere que cada entrega entrou por merge --no-ff. {verify: human; evidence: relatório do revisor citado no log do roadmap pelo tracker}
<!-- /roadmap:acceptance -->

Definição de pronto: G1, G2 a G10 e G8 verdes na mesma cabeça; revisão opus diz mergeável; resultado registrado pelo roadmap-tracker.

<!-- roadmap:risks -->
- G1 e G8 ao mesmo tempo dão falha falsa na porta 48731 -> rodar em sequência (DEC-011)
- Falha nova só no Windows -> abrir correção própria antes do E12, sem mexer em teto
<!-- /roadmap:risks -->
<!-- /roadmap:card -->

<!-- roadmap:card id=E12 phase="Candidata verificada nas mãos do dono" track=release priority=Must size="S (como a candidata da 2.14.2, SRC-04)" depends=E11 reqs=REQ-024,REQ-036,REQ-048,REQ-049,REQ-050,REQ-051,REQ-052,REQ-054,REQ-061,REQ-062,REQ-063 critical=true -->
### E12 -- Candidata da versão preparada para o dono

Por quê: REQ-024, REQ-036, REQ-048, REQ-049, REQ-050, REQ-051, REQ-052, REQ-054, REQ-061, REQ-062, REQ-063. Leva as correções a um estado publicável sem publicar: commit de versão, nota, volta verificada, portões e varredura de privacidade; merge no main, tag e push ficam com o dono (DEC-008, DEC-013).

Peças (fatias verticais, cada uma entregável sozinha):

- Commit chore(productivity-tools): versão 2.15.0
- Nota docs/releases/<data>-productivity-tools-2.15.0.md
- Branch volta/productivity-tools-2.15.1 verificada
- Portões e revisão opus na candidata e na volta
- Varredura de privacidade entregue ao dono

<!-- roadmap:acceptance -->
1. Dado a candidata, quando a versão é conferida, então plugin.json e a linha do README raiz dizem 2.15.0 e o teste de versão passa. {verify: test; evidence: grep -qF "\"version\": \"2.15.0\"" plugins/productivity-tools/.claude-plugin/plugin.json && grep -qE "productivity-tools.*2[.]15[.]0" README.md && node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}
2. Dado a nota da candidata, quando é lida, então tem Como voltar, Medição e Compatibilidade, lista os scripts removidos, as entregas parciais do plano e o desfecho de D8. {verify: test; evidence: grep -qF "Como voltar" docs/releases/*-productivity-tools-2.15.0.md && grep -qF "Medição" docs/releases/*-productivity-tools-2.15.0.md && grep -qF "Compatibilidade" docs/releases/*-productivity-tools-2.15.0.md && grep -qF "orchestrate.mjs" docs/releases/*-productivity-tools-2.15.0.md && grep -qF "git-step.mjs" docs/releases/*-productivity-tools-2.15.0.md && grep -qF "verify-and-integrate" docs/releases/*-productivity-tools-2.15.0.md && grep -qF "P2.3" docs/releases/*-productivity-tools-2.15.0.md && grep -qF "P2.1" docs/releases/*-productivity-tools-2.15.0.md && grep -qF "P1.2" docs/releases/*-productivity-tools-2.15.0.md && grep -qF "P3.1" docs/releases/*-productivity-tools-2.15.0.md && grep -qF "edge-case-untested" docs/releases/*-productivity-tools-2.15.0.md}
3. Dado a volta, quando se compara com a tag publicada, então git diff productivity-tools--v2.14.2 volta/productivity-tools-2.15.1 -- plugins README.md mostra só as linhas de versão. {verify: human; evidence: executor e revisor opus conferem a saída do git diff e a citam no log}
4. Dado a volta, quando se confere a ancestralidade e o nome, então ela é filha da candidata (cabeça da release/correcoes-p0-p3) e o nome 2.15.1 não existia no remoto antes. {verify: test; evidence: git merge-base --is-ancestor release/correcoes-p0-p3 volta/productivity-tools-2.15.1 && git ls-remote --exit-code origin refs/heads/main && test -z "$(git ls-remote origin refs/heads/volta/productivity-tools-2.15.1)"}
5. Dado a candidata e a volta, quando G2 a G10 rodam nas duas e um revisor opus lê a candidata inteira, então tudo sai 0 e ele diz publicar. {verify: human; evidence: saídas dos portões das duas branches e relatório do revisor citados no log}
6. Dado as linhas adicionadas desde origin/main, quando o executor lê git log -p origin/main..release/correcoes-p0-p3 procurando caminhos pessoais, nomes de projetos privados, ids de sessão e segredos, então o achado vira pendência do dono pelo tracker (add-pending) e nada é reescrito. {verify: human; evidence: pendência (dono) com o resultado da varredura no state.md, gravada por roadmap.mjs add-pending e citada no log}
7. Dado o fim do E12, quando se consulta o remoto, então ele responde e não tem a tag nem a volta da candidata. {verify: test; evidence: git ls-remote --exit-code origin refs/heads/main && test -z "$(git ls-remote origin refs/tags/productivity-tools--v2.15.0 refs/heads/volta/productivity-tools-2.15.1)"}
<!-- /roadmap:acceptance -->

Definição de pronto: Candidata e volta locais, verificadas por G2 a G10 e pela revisão opus; nenhum push, tag nem merge no main; pendências do dono atualizadas pelo tracker.

<!-- roadmap:risks -->
- O dono escolhe reescrever o histórico depois da candidata -> BLQ-1 segura o E12 até a decisão
- Nome de versão ou de volta ocupado -> conferir tags e branches remotas no início e pegar o próximo patch livre
<!-- /roadmap:risks -->
<!-- /roadmap:card -->

## Gates e verificação
<!-- roadmap:gates -->
| ID | Comando | Ambiente | Quando | Linha de base |
|---|---|---|---|---|
| G1 | `node --test "plugins/**/*.test.mjs" ".claude/hooks/*.test.mjs" "tools/**/*.test.mjs"` | Linux (WSL) | antes de cada merge na release e na candidata; nunca junto com G8 | em 7f320ceb, 3 falhas herdadas de D3 (SRC-01, SRC-02); suíte inteira não medida |
| G2 | `node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools` | local | antes de cada merge | 61 OK, 1 WARN, 0 FAIL em 7f320ceb (SRC-01) |
| G3 | `node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/marketplace-tools` | local | candidata e volta | não medido nesta revisão |
| G4 | `claude plugin validate .` | local | antes de cada merge | igual a c2a856f8 (SRC-01) |
| G5 | `node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js` | local | candidata e volta | exit 0 (SRC-01) |
| G6 | `claude plugin validate plugins/productivity-tools` | local | antes de cada merge | igual a c2a856f8 (SRC-01) |
| G7 | `node tools/gate/linux-run.mjs` | Docker | E11, candidata e volta | não medido nesta revisão |
| G8 | `node --test "plugins/**/*.test.mjs" ".claude/hooks/*.test.mjs" "tools/**/*.test.mjs" no Git Bash do Windows` | Windows | E11, candidata e volta; nunca junto com G1 | não rodado por ninguém (SRC-02) |
| G9 | `node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js` | local | toda mudança em lib/ ou nos workflows | exit 0 em 7f320ceb (SRC-01) |
| G10 | `node --test plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs` | local | toda mudança nos workflows | em 7f320ceb (SRC-01, 2026-12-06): roadmap-release.js 241.661, release-specplan.js 76.896, coordinator.js 91.080 LF |
<!-- /roadmap:gates -->

## Riscos transversais
- Porta 48731 dividida entre WSL e Windows -> G1, G8 e os testes de tools/measure com a trava rodam em sequência (DEC-011)
- Conflitos nos trechos embutidos entre E2, E3 e E9 -> o E9 espera E2 e E3 e regenera com embed.mjs
- Folga pequena no coordinator.js -> medir G10 antes de cada merge; teto novo é do dono (REQ-057)
- Decisão tardia do dono sobre o histórico obriga refazer a release -> pedir a decisão antes do E1 (BLQ-1)
- Teste de correção que não distingue antigo de novo (D1, D9) -> cada teste novo roda contra o arquivo de 7f320ceb e a revisão final cita a saída (REQ-009)

## Decisões
Ver decisions.md.

## Pendências externas
- (dono) Decidir o histórico da base: Co-Authored-By nos 6 commits e dados privados do plano P0-P3 (BLQ-1)
- (dono) Integrar a candidata no main, criar a tag, fazer o push atômico com a volta e publicar (DEC-013)

## Questões em aberto
- E1: workflow-status.mjs deixa de ler o estado do orchestrate ou mantém a leitura inerte?
- E6: que trechos da regra nova se fundem a workflows-and-lib.md em vez de repetir (o nome .claude/rules/productivity-tools.md é do DEC-005).
- E9: para cada opção que fica, documentar ou remover, conforme os chamadores achados (DEC-007).
- E10: se o dono decidir D8 por aviso, a mudança em plan-tool.mjs entra no E10 antes do E11.
- E12: a data da nota é a do commit da candidata.

## Resumo de cobertura
56 cobertos, 7 fora de escopo, 2 a esclarecer

## Histórico de versões
| Versão | Data | Resumo |
|---|---|---|
| 1.0 | 2026-12-06 | Primeira versão |

## Fontes
Ver sources.md.
