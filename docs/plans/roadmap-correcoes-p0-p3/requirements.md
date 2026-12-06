# Requisitos

<!-- roadmap:requirements -->
| ID | Requisito | Tipo | Fontes | Entregáveis | Cobertura |
|---|---|---|---|---|---|
| REQ-001 | O comando verify-and-integrate de pre-merge.mjs deixa de existir: código, linha USAGE e testes (C1, C2, achado novo 5, correção 1) | functional | SRC-01, SRC-02, SRC-06, DEC-001 | E1 | coberto |
| REQ-002 | git-step.mjs e git-step.test.mjs saem do plugin (B1 a B6, correção 2) | functional | SRC-01, SRC-02, DEC-001 | E1 | coberto |
| REQ-003 | orchestrate.mjs e orchestrate.test.mjs saem do plugin (K4, C3 a C11, correção 3) | functional | SRC-01, SRC-02, DEC-001 | E1 | coberto |
| REQ-004 | Nenhuma skill, agente, regra ou doc vigente cita os três caminhos removidos (C16 parte, achado novo 6) | constraint | SRC-01, SRC-02 | E1 | coberto |
| REQ-005 | parseAuthorizeExternal recusa item-objeto com scope ou reason, com erro que nomeia o item (K1, que reúne A4, C6 e D11; correção 4) | functional | SRC-01, SRC-02, DEC-003 | E2 | coberto |
| REQ-006 | Toda mudança em lib/ embutida passa embed --check nos 5 alvos (G9) | constraint | SRC-04, SRC-05 | E2, E3, E9 | coberto |
| REQ-007 | runReviewLoop não para a tarefa quando um achado fechado volta numa categoria não dura (ambiente, fora-do-escopo, pelo-plano) (D1, correção 5) | functional | SRC-01, SRC-02, DEC-004 | E3 | coberto |
| REQ-008 | O teste PT-007 que não distingue o código antigo do novo é substituído por um que falha em 7f320ceb (D1) | constraint | SRC-01, SRC-02 | E3 | coberto |
| REQ-009 | Cada teste novo de uma correção falha no comportamento de 7f320ceb, e a prova fica na revisão final da entrega (D1, D9, pedido SRC-08) | constraint | SRC-01, SRC-08 | E2, E3, E7, E8, E10 | coberto |
| REQ-010 | O SKILL.md do roadmap-release volta a dizer 'Silence is not authorization' e 'neither an agent nor a delegate answers for the person' (A1) | constraint | SRC-01, SRC-02 | E4 | coberto |
| REQ-011 | O SKILL.md do roadmap-release volta a proibir escrever à mão a marca 'external effect not applicable' (A2) | constraint | SRC-01, SRC-02 | E4 | coberto |
| REQ-012 | Na parada do preflight o SKILL.md volta a dizer que a skill nunca ratifica decisão, não edita settings e não chama o Workflow (A3) | constraint | SRC-01, SRC-02, DEC-012 | E4 | coberto |
| REQ-013 | O SKILL.md do roadmap-release volta a ter uma só parada de preflight por regra, pasta ou decisão (A5) | constraint | SRC-01 | E4 | coberto |
| REQ-014 | Voltam ao SKILL.md do roadmap-release as perdas menores que não sobrevivem em references/ (A11 a A13; ex.: 'The list authorizes nothing') | constraint | SRC-01 | E4 | coberto |
| REQ-015 | A descrição do roadmap-tracker recupera as frases-gatilho perdidas: fonte ou requisito novo, fim de peça ou fase, execução paga, 'wave N closed', 'plan completed', branch integrada ou removida, 'written only after approval' (A6) | constraint | SRC-01, SRC-02 | E5 | coberto |
| REQ-016 | A descrição do roadmap-planner recupera 'we need a roadmap' e 'even when a report is the input' (A6) | constraint | SRC-01, SRC-02 | E5 | coberto |
| REQ-017 | O README do plugin cita as descrições como elas ficam (A6) | constraint | SRC-01 | E5 | coberto |
| REQ-018 | As mudanças de texto de skill passam pelo teste comportamental de .claude/rules/skills.md (A16, correção 7) | constraint | SRC-01, SRC-02, SRC-04 | E4, E5 | coberto |
| REQ-019 | As partes não resolvidas das quatro pendências apagadas do roadmap pos-2.10.4 voltam pela CLI do tracker (add-pending): G8 com WSL em paralelo, implementer.md sem comando nem trava, medições do trailer, resíduos sem a folga do coordinator.js (K3, que reúne A8 e D7; correção 8) | data | SRC-01, SRC-02, SRC-07 | E6 | coberto |
| REQ-020 | A suíte inteira deixa de falhar nos três testes herdados de plugins/productivity-tools/CLAUDE.md (superpowers, literal 3500, aviso do lint) sem mudar os testes (D3) | constraint | SRC-01, SRC-02, SRC-05, DEC-005 | E6 | coberto |
| REQ-021 | .claude/rules/workflows-and-lib.md lista os scripts novos que ficam (workflow-status.mjs) (C16 parte) | constraint | SRC-01 | E6 | coberto |
| REQ-022 | A entrada de capture.mjs (run e wait) volta ao caminho síncrono (achado novo 2, correção 10) | functional | SRC-02, DEC-006 | E7 | coberto |
| REQ-023 | O caminho assíncrono duplicado de capture.mjs sai quando não tiver outro chamador (C14) | constraint | SRC-01, DEC-006 | E7 | coberto |
| REQ-024 | A nota da candidata lista o que o plano P0-P3 entregou só em parte ou não entregou (achados novos 3 e 7) | constraint | SRC-02, SRC-03 | E12 | coberto |
| REQ-025 | Completar P2.3 (Atomics.wait, CMD_CAP), P2.1, P1.2 e os cenários de lote-gate.mjs do P3.1 (achados novos 3 e 7) | functional | SRC-02, SRC-03 | - | fora-de-escopo: evolução do plano, não correção; P2.1 e P1.2 saem com o E1; o resto vai a um roadmap futuro |
| REQ-026 | --seed-defect grava os defeitos num campo separado de scenario.seeded, e uma variante sem artefato semeado continua com tentativa válida (D2, correção 9) | functional | SRC-01, SRC-02 | E8 | coberto |
| REQ-027 | O SANDBOX_CLAUDE_MD de make-scenario.mjs não manda rodar npm run lint (D4) | constraint | SRC-01 | E8 | coberto |
| REQ-028 | O teste P3.1 de collect.test.mjs é renomeado como caracterização ou passa a falhar no código antigo (D9) | constraint | SRC-01 | E8 | coberto |
| REQ-029 | STAGE_CALL de run-batch.mjs explica por que aceita os dois literais e quando o antigo sai (D10) | constraint | SRC-01 | E8 | coberto |
| REQ-030 | Anotar no próximo relatório de lote que classifyRole mudou e os grupos antigos não são comparáveis (D12) | measurement | SRC-01 | - | fora-de-escopo: não há lote pago neste roadmap; fica pendência do executor para o próximo relatório |
| REQ-031 | parallelTasks sai do roadmap-release.js, com o branch -D e o branch -d no repositório errado (B7, achado novo 4) | functional | SRC-01, SRC-02, DEC-007 | E9 | coberto |
| REQ-032 | fastResync sai do roadmap-release.js (B8) | functional | SRC-01, DEC-007 | E9 | coberto |
| REQ-033 | routedReview, serializeReviewWithLocks, slow e authorModel ficam documentados em references/config.md ou saem (B9, correção 11) | constraint | SRC-01, SRC-02, DEC-007 | E9 | coberto |
| REQ-034 | Os argumentos routedReview e waveTest do coordinator.js passam a ser passados pelo plan-coordinator ou saem (D6) | constraint | SRC-01, SRC-02 | E9 | coberto |
| REQ-035 | Revisores de tarefa sonnet sob routedReview são aceitos ou proibidos (rebaixamento sem medição, D6) | constraint | SRC-01, SRC-02 | E9 | a-esclarecer |
| REQ-036 | edge-case-untested continua erro duro para planos escritos na 2.14.2 ou vira aviso (D8) | constraint | SRC-01, SRC-02 | E10, E12 | a-esclarecer |
| REQ-037 | workflow-status.mjs reconhece a execução direta mesmo por link simbólico (realpathSync) (achado novo 1, correção 11) | functional | SRC-02 | E10 | coberto |
| REQ-038 | Mensagens de erro de workflow-status.mjs não ecoam o conteúdo de um arquivo passado como argumento (C12) | non-functional | SRC-01 | E10 | coberto |
| REQ-039 | A saída de workflow-status.mjs é limitada como a regra de saída copiada do plugin pede (C15) | non-functional | SRC-01, SRC-05 | E10 | coberto |
| REQ-040 | verify-run.mjs recusa reviewLogs que não é lista, entradas que não são objeto e entradas sem sha256 (C13) | functional | SRC-01 | E10 | coberto |
| REQ-041 | agents/task-reviewer.md não manda ao mesmo tempo rodar e não rodar os comandos de verificação numa tarefa retomada (D13) | constraint | SRC-01 | E10 | coberto |
| REQ-042 | O comentário da decisão 206 do roadmap anterior (revisor opus para passo com portão) volta em maintainer-notes.md do plan-coordinator (D14) | constraint | SRC-01 | E10 | coberto |
| REQ-043 | A função morta dropStaleBound sai de roadmap-release.js (nit de A14) | constraint | SRC-01 | E9 | coberto |
| REQ-044 | O aviso do preflight não cita o número não medido '~16%' (B10; os outros nits de B10 somem com o E1 ou já estão documentados) | constraint | SRC-01 | E10 | coberto |
| REQ-045 | A suíte inteira (G1) sai 0 no Linux na cabeça da release/correcoes-p0-p3 (correção 12) | constraint | SRC-01, SRC-02, SRC-04 | E11 | coberto |
| REQ-046 | A suíte inteira no Windows (G8) sai 0, nunca ao mesmo tempo que testes no WSL (correção 12) | constraint | SRC-02, SRC-04, DEC-011 | E11 | coberto |
| REQ-047 | Uma revisão opus de esforço alto da branch inteira diz mergeável antes da candidata (recomendação do SRC-02) | constraint | SRC-02 | E11 | coberto |
| REQ-048 | A versão só muda na candidata: plugin.json, linha do README e o teste de versão em flow.test.mjs (SRC-04) | constraint | SRC-04, DEC-008 | E12 | coberto |
| REQ-049 | A nota docs/releases/<data>-productivity-tools-<versão>.md tem Como voltar, Medição e Compatibilidade, com os scripts removidos e o desfecho de D8 | data | SRC-04 | E12 | coberto |
| REQ-050 | A branch volta/productivity-tools-<n> é filha da candidata | constraint | SRC-04, DEC-008 | E12 | coberto |
| REQ-051 | G2 a G10 passam na candidata e na volta (SRC-04) | constraint | SRC-04 | E12 | coberto |
| REQ-052 | A varredura de privacidade das linhas adicionadas entrega ao dono a lista do que achou, sem reescrever nada (K2, SRC-04) | constraint | SRC-01, SRC-02, SRC-04 | E12 | coberto |
| REQ-053 | Cada entrega entra na release/correcoes-p0-p3 por merge --no-ff depois dos seus portões pré-merge | constraint | SRC-04, DEC-002 | E11 | coberto |
| REQ-054 | Merge no main, tag, push e publicação são só do dono e aparecem só como pendências (SRC-04, SRC-07) | constraint | SRC-04, SRC-07, DEC-013 | E12 | coberto |
| REQ-055 | Redigir os dados privados do plano P0-P3 (linhas sinalizadas pelos revisores) antes de qualquer push (K2, que reúne A10 e D5) | constraint | SRC-01, SRC-02, SRC-03 | - | fora-de-escopo: o dono decidiu reescrever o histórico (DEC-016); feito como preparação do E12, sem card próprio |
| REQ-056 | Pôr Co-Authored-By nos 6 commits de c2a856f8..7f320ceb (A9) | constraint | SRC-01, SRC-02 | - | fora-de-escopo: o dono decidiu reescrever o histórico (DEC-016); feito como preparação do E12, sem card próprio |
| REQ-057 | Mudar um teto de tamanho dos workflows | constraint | SRC-04, SRC-05 | - | fora-de-escopo: só o dono muda teto; se uma entrega não couber, vira pendência do dono |
| REQ-058 | pre-merge.mjs check continua com o comportamento de 7f320ceb depois da remoção de verify-and-integrate | constraint | SRC-02, DEC-001 | E1 | coberto |
| REQ-059 | Os workflows ficam abaixo dos tetos em LF: roadmap-release.js 255.000, release-specplan.js 120.000, coordinator.js 95.000 (G10) | constraint | SRC-04, SRC-05 | E2, E3, E9 | coberto |
| REQ-060 | dropStaleBoundCommitted não fica embutido sem uso no coordinator.js (D6) | constraint | SRC-01 | E9 | coberto |
| REQ-061 | Uma revisão opus da candidata inteira diz publicar antes de o dono decidir a publicação (SRC-04) | constraint | SRC-04 | E12 | coberto |
| REQ-062 | A volta usa o próximo patch livre acima da candidata (volta/productivity-tools-2.15.1 pelo DEC-008) | constraint | SRC-04, DEC-008 | E12 | coberto |
| REQ-063 | A volta tem o conteúdo da 2.14.2 e difere da tag productivity-tools--v2.14.2 só nas linhas de versão | constraint | SRC-04 | E12 | coberto |
| REQ-064 | O aviso includeGitInstructions do preflight aparece em toda execução sem a configuração (B10) | constraint | SRC-01 | - | fora-de-escopo: é o aviso passivo escolhido no P0.4 do plano; fica, sem o número não medido (REQ-044) |
| REQ-065 | O ramo em disco de verify-run.mjs:312 é inalcançável para check, que exige alvo (C13) | constraint | SRC-01 | - | fora-de-escopo: código morto sem efeito no comportamento; sai só se o spec do E10 mexer no trecho |
<!-- /roadmap:requirements -->
