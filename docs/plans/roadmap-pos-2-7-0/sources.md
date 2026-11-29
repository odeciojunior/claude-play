# Fontes

<!-- roadmap:sources -->
| ID | Fonte | O que é | Lida em | Confiabilidade |
|---|---|---|---|---|
| SRC-01 | `pedido do dono no chat, 2026-11-29` | Triar issues, encerrar as resolvidas, selecionar as pendentes e planejar o próximo roadmap | 2026-11-29 | dono, primária |
| SRC-02 | `https://github.com/odeciojunior/claude-play/issues/13` | Issue #13: paridade agy da captura e do pacote de revisão (2.5.0 e 2.6.0) | 2026-11-29 | conta do dono, 2026-11-25, linhas anteriores à 2.7.0 |
| SRC-03 | `https://github.com/odeciojunior/claude-play/issues/15` | Issue #15: paridade agy dos testes removidos e do blob da spec | 2026-11-29 | conta do dono, 2026-11-25, primária |
| SRC-04 | `https://github.com/odeciojunior/claude-play/issues/16` | Issue #16: empacotamento agy e invocação do roadmap-release | 2026-11-29 | conta do dono, 2026-11-25, sondas agy não reproduzidas depois |
| SRC-05 | `https://github.com/odeciojunior/claude-play/issues/20` | Issue #20: repetição de cópias do haiku | 2026-11-29 | conta do dono, 2026-11-25, primária |
| SRC-06 | `https://github.com/odeciojunior/claude-play/issues/30` | Issue #30: authorize-external afirma commits inexistentes | 2026-11-29 | medida em 2 execuções da 2.6.0, primária |
| SRC-07 | `https://github.com/odeciojunior/claude-play/issues/31` | Issue #31: tarefa externa com efeito único, test-first e checks em conflito | 2026-11-29 | transcrições e código da 2.6.0, primária |
| SRC-08 | `https://github.com/odeciojunior/claude-play/issues/32` | Issue #32: decisão do dono em notes vira decisão do executor | 2026-11-29 | saída e registro da 2.6.0, primária |
| SRC-09 | `https://github.com/odeciojunior/claude-play/issues/33` | Issue #33: evidência com comandos unidos por conector em prosa | 2026-11-29 | spec e transcrição da 2.6.0, primária |
| SRC-10 | `docs/plans/roadmap-pos-2-6-0/state.md` | 13 pendências do executor (P01 a P13, na ordem do arquivo) | 2026-11-29 | registro do tracker, conferido no código em bd516a1 |
| SRC-11 | `docs/plans/roadmap-pos-2-6-0/decisions.md` | DEC vigentes que restringem trabalho futuro | 2026-11-29 | registro do tracker, primária |
| SRC-12 | `docs/reports/ (2026-11-28, linha de base parada-retomada)` | Linha de base paga do pós-2.6.0 e limites vigentes | 2026-11-29 | medição paga, n=3 válidas, um cenário |
| SRC-13 | `docs/reports/ (2026-11-26, revisão final)` | Achados aceitos sem correção da revisão final | 2026-11-29 | revisão opus, só leitura |
| SRC-14 | `docs/plans/2026-11-25-correcoes-issues-plan.md` | Blocos G3a, G3b e G4 (paridade e empacotamento agy) | 2026-11-29 | secundária, linhas anteriores à 2.7.0 |
| SRC-15 | `docs/plans/2026-11-25-roadmap-pos-2-6-0.md` | Gates, riscos e não objetivos do roadmap anterior | 2026-11-29 | estratégia v1.4, primária |
| SRC-16 | `docs/reports/ (2026-11-28, roteiro de publicação)` | Roteiro de publicação da 2.7.0 e contagens dos gates | 2026-11-29 | registro do executor, gates não repetidos |
| SRC-17 | `https://github.com/odeciojunior/claude-play/issues/34` | Issue #34: medida antecipada não liga com releaseBranch só no roadmap.config.json, diverge na retomada e deixa worktree órfão | 2026-11-29 | conta do dono, 2026-11-29, conferida no código em bd516a1 |
| SRC-18 | `https://github.com/odeciojunior/claude-play/issues/35` | Issue #35: releitura gasta as cinco tentativas em recusa determinística e falta teste de agente sem resposta | 2026-11-29 | conta do dono, 2026-11-29, conferida no código |
| SRC-19 | `https://github.com/odeciojunior/claude-play/issues/36` | Issue #36: cópia longa do comando de grupo pelo haiku e shq do coordinator | 2026-11-29 | conta do dono; a premissa das aspas no payload não confere com o código |
| SRC-20 | `https://github.com/odeciojunior/claude-play/issues/37` | Issue #37: fecho pelo estado grava SHAs longos e estoura o limite de célula | 2026-11-29 | conta do dono, 2026-11-29, conferida no código |
| SRC-21 | `https://github.com/odeciojunior/claude-play/issues/38` | Issue #38: falso positivo de marcadores e comandos que faltam na CLI do tracker | 2026-11-29 | conta do dono; o marcador falso está no histórico de versões |
| SRC-22 | `https://github.com/odeciojunior/claude-play/issues/39` | Issue #39: primeira linha de contagem infla o total e vitest segue no fallback | 2026-11-29 | conta do dono, 2026-11-29, reproduzida em memória |
| SRC-23 | `https://github.com/odeciojunior/claude-play/issues/40` | Issue #40: without_approve do agy não remove parallelOk | 2026-11-29 | conta do dono, 2026-11-29, conferida no código |
| SRC-24 | `https://github.com/odeciojunior/claude-play/issues/41` | Issue #41: testes instáveis no Windows e aviso de cópia do cache no ciclo de desenvolvimento | 2026-11-29 | conta do dono; cita linha antiga do teste de descoberta |
| SRC-25 | `https://github.com/odeciojunior/claude-play/issues/42` | Issue #42: ambiente herdado, sessões extras e lacunas da conferência do lote em tools/measure | 2026-11-29 | conta do dono, 2026-11-29, conferida no código |
<!-- /roadmap:sources -->

## Conflitos

<!-- roadmap:conflicts -->
- SRC-02 vs SRC-14: o comentário da #13 pede portar o comportamento posterior à 2.6.0; o G3a descreve o anterior -> open question: E63 alcance
- SRC-03 vs SRC-14: a #15 pede portar --no-spec, BASH_RUN, recordVerdict e CMD_CAP; o plano manda conferir o --no-spec e omite os outros -> open question: E64 alcance
- SRC-04 vs SRC-14: a #16 exclui agents/*.md do pacote; o plano registra que skills leem esses arquivos do disco -> open question: E65 agents
- SRC-05 vs SRC-11: a #20 pede mudar a escada de cópia; a decisão 019 do pós-2.6.0 adia com gatilho que não disparou -> DEC-009
<!-- /roadmap:conflicts -->
