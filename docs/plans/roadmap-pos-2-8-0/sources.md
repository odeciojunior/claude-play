# Fontes

<!-- roadmap:sources -->
| ID | Fonte | O que é | Lida em | Confiabilidade |
|---|---|---|---|---|
| SRC-01 | `Pedido do dono de 2026-11-30 (abertura deste roadmap)` | Pedido literal do dono: seguir o plano na ordem A, B, C, D; P23 é decisão dele; agy não autorizado | 2026-11-30 | Primária: o dono |
| SRC-02 | `docs/plans/2026-11-30-correcoes-melhorias-pos-2-8-0.md` | Plano priorizado de 59 itens em quatro ondas (commitado em 2026-11-30, sem caminhos de perfil nem o nome do outro projeto; leitura feita antes disso) | 2026-11-30, inteiro | Secundária: consolidação de outra sessão; as 6 notas da seção Fontes não existem mais no diretório temporário (conferido em 2026-11-30) |
| SRC-03 | `docs/reports/2026-11-30-triagem-pendencias-owner.md` | Triagem das 20 pendências do pós-2.7.0 e candidatos C1 a C6 | 2026-11-30, inteiro | Primária: leitura do código em 28bbcf1 e duas reproduções |
| SRC-04 | `docs/plans/roadmap-pos-2-7-0/decisions.md` | Decisões 001 a 023 do pós-2.7.0 (em especial 006, 007, 008, 010, 011, 022 e 023) | 2026-11-30, inteiro | Primária: registro de decisões |
| SRC-05 | `docs/plans/2026-11-29-roadmap-pos-2-7-0.md` | Estratégia v1.5 do pós-2.7.0: gates, tese, entregáveis 55 a 58 | 2026-11-30, parcial: changelog, objetivo, entregáveis 55 a 58, gates | Primária |
| SRC-06 | `GitHub: issues abertas 15, 16, 20, 32, 34, 36, 38, 39, 41 e 42 (gh issue view --comments)` | Estado e comentários das issues abertas | 2026-11-30 | Primária: comentários do dono |
| SRC-07 | `docs/reports/2026-11-29-diagnostico-execucao-pos-2-7-0.md` | Diagnóstico da execução do pós-2.7.0 e recomendações R1 a R8 (não rastreado) | 2026-11-30, parcial: seções 3 e 4 | Não verificado; snapshot 8a23917, anterior ao fecho da 2.8.0 |
| SRC-08 | `docs/reports/ (relatório de métricas de 2026-11-30, não rastreado)` | Análise de execuções em outro projeto e crosswalk PT-001 a PT-045 | 2026-11-30, parcial: sumário, seções 2.2 e 3 | Não verificado: dados de outro projeto, não lidos aqui |
| SRC-09 | `plugins/productivity-tools em a9ef99d (leitura direta)` | Conferência das ondas A e B contra o código; tamanhos LF medidos | 2026-11-30, parcial: capture.mjs, coordinator.js, progress-state.mjs, plan-tool.mjs, progress.mjs, roadmap-release.js | Primária: roadmap-release.js 278.566 e coordinator.js 88.569 caracteres LF |
| SRC-10 | `CLAUDE.md e .claude/rules/workflows-and-lib.md` | Comandos de verificação e tetos de tamanho dos workflows | 2026-11-30, inteiro | Primária: regras do repositório |
| SRC-11 | `docs/reports/2026-12-03-investigacao-tempo-g1.md` | Investigação do tempo do G1: rodadas por card, tempo por arquivo, tokens e opções de corte | 2026-12-03, inteiro | Primária nas medidas de 33f4f58; os ganhos das opções são estimativas |
| SRC-12 | `docs/reports/2026-12-03-investigacao-teto-processos.md` | Teto de criação de processos no Windows e G1 num container Linux | 2026-12-03, inteiro | Primária nas medidas; a causa do teto é inferência |
<!-- /roadmap:sources -->

## Conflitos

<!-- roadmap:conflicts -->
- SRC-02 vs SRC-03: P11 para só se a tarefa commitada muda de número; a triagem trata também mudança de conteúdo -> DEC-013
- SRC-02 vs SRC-03: P14 diz não ter achado committed_before; a triagem o aponta em roadmap-release-agy.py:1322, e SRC-09 confere -> DEC-013
- SRC-02 vs SRC-03: P14 mira o git log -p da linha 671; a triagem aponta o diff cru da revisão final (linha 3131); SRC-09: a 671 só cai no git log -p fora da rodada restrita -> DEC-013
- SRC-02 vs SRC-03: P13 cita só -C e o git-dir; a triagem põe no C3a também --brief, tailOf sobre JSON, diff de passo noCommit e final-reviewer.md -> DEC-014
- SRC-02 vs SRC-03: P12 omite o item 15 (DECIDE sem pedir o ID da DEC), que a triagem anexou à #32 -> DEC-025
- SRC-02 vs SRC-09: P6 está na onda A, fora do .js, mas o sync merge do workflow fica em roadmap-release.js:3107 -> DEC-015
- SRC-02 vs SRC-04: P30 passa o comando longo a arquivo; a decisão 010 do pós-2.7.0 e a decisão 015 do pós-2.6.0 descartaram payload em arquivo sem falha reproduzida -> DEC-010
- SRC-02 vs SRC-04: P28 revê a escada haiku/sonnet; a decisão 009 do pós-2.7.0 deixa a #20 fora até o gatilho medido -> DEC-011
- SRC-02 vs SRC-04: P51 trata vitest e saída node seguida de vitest; a decisão 010 do pós-2.7.0 deixa esse caso fora -> DEC-012
- SRC-02 vs SRC-09: P47 mexe em lib/external-auth.mjs, embutido no roadmap-release.js e no coordinator.js; o plano não conta esse tamanho -> DEC-016
- SRC-02 vs SRC-07: P2 cita US$ 2,6212 de papéis sonnet; o diagnóstico dá ao haiku US$ 0,0540 e põe o sonnet no roadmap-release -> DEC-018
- SRC-02 vs SRC-04: P55 fica condicional ao dono; a decisão 012 do pós-2.7.0 manda revisitar no próximo roadmap do tracker -> DEC-017
- SRC-08 vs SRC-03: o relatório de métricas manda modularizar o .js antes de tudo; a triagem e o plano deixam a divisão ao dono -> DEC-023
- SRC-02 vs SRC-04: a decisão 006 do pós-2.7.0 deixa o delegado subir a trava até 290.000; o plano devolve ao dono a spec que passar da folga -> DEC-005
- SRC-02 vs SRC-04: a decisão 023 do pós-2.7.0 (dono) deixa os itens 3, 14, 15 e 16 nas issues #41, #32 e #34; o plano os põe em P53, P12 e P50 -> DEC-020
- SRC-02 vs SRC-09: o plano dá o caminho notes da ação decision (#32, item 15) como coberto pela 2.8.0; o DECIDE (roadmap-release.js:2156) não pede o ID da DEC que :2604 exige -> DEC-025
- SRC-01 vs DEC-006: o dono pediu "siga a ordem: onda A, depois B, C e D"; a DEC-006 deixava a série do .js (fase B) começar junto com a fase A -> DEC-006, DEC-024
<!-- /roadmap:conflicts -->
