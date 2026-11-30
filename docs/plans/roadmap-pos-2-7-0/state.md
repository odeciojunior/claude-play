Estratégia v1.5 -- 2026-11-30

<!-- roadmap:now -->
1. Responder ao item 0 (BLQ-1) e às autorizações A e B do roteiro do E67; a parte local está pronta. Runs: dono. Approves: dono. Depends on: -.
<!-- /roadmap:now -->
<!-- roadmap:panel -->
| Entregável | Status | Evidência | Próximo passo |
|---|---|---|---|
| E55 | na-branch | `docs/plans/pos-2-7-0-E55/plan.md`, `20ce418` | release/pos-2.7.0 entra em main só com o sim do dono no E67 (DEC-007) |
| E56 | na-branch | `docs/plans/pos-2-7-0-E56/plan.md`, `a3fee33` | release/pos-2.7.0 entra em main só com o sim do dono no E67 (DEC-007) |
| E57 | na-branch | `docs/plans/pos-2-7-0-E57/plan.md`, `b261a41` | release/pos-2.7.0 entra em main só com o sim do dono no E67 (DEC-007) |
| E58 | na-branch | `docs/plans/pos-2-7-0-E58/plan.md`, `17e2117` | release/pos-2.7.0 entra em main só com o sim do dono no E67 (DEC-007) |
| E59 | na-branch | `docs/plans/pos-2-7-0-E59/plan.md`, `4a0d848` | release/pos-2.7.0 entra em main só com o sim do dono no E67 (DEC-007) |
| E60 | na-branch | `docs/plans/pos-2-7-0-E60/plan.md`, `dbf0604` | release/pos-2.7.0 entra em main só com o sim do dono no E67 (DEC-007) |
| E61 | na-branch | `docs/plans/pos-2-7-0-E61/plan.md`, `be5f03a` | release/pos-2.7.0 entra em main só com o sim do dono no E67 (DEC-007) |
| E62 | na-branch | `239a079` | release/pos-2.7.0 entra em main só com o sim do dono no E67 (DEC-007) |
| E63 | na-branch | `docs/plans/pos-2-7-0-E63/plan.md`, `22ffebf` | release/pos-2.7.0 entra em main só com o sim do dono no E67 (DEC-007) |
| E64 | na-branch | `docs/plans/pos-2-7-0-E64/plan.md`, `673583b` | release/pos-2.7.0 entra em main só com o sim do dono no E67 (DEC-007) |
| E65 | na-branch | `docs/plans/pos-2-7-0-E65/spec.md`, `1420ae7` | release/pos-2.7.0 entra em main só com o sim do dono no E67 (DEC-007) |
| E66 | code: na-branch; acceptance: bloqueado (BLQ-1) | `docs/plans/roadmap-pos-2-7-0/decisions.md`, `c975e56` | O dono aceita o critério 2 do E66 (a DEC-022 como DEC de lote dispensado) antes da publicação do E67 |
| E67 | executando | `docs/plans/pos-2-7-0-E67/spec.md`, `a6d8a3c`, `docs/reports/2026-11-30-E67-roteiro-publicacao.md` | O dono responde ao item 0 (BLQ-1) e às autorizações A e B do roteiro |
| E68 | na-branch | `docs/plans/pos-2-7-0-E68/plan.md`, `2768f15` | release/pos-2.7.0 entra em main só com o sim do dono no E67 (DEC-007) |
| E69 | descartado | DEC-022 | - |
| E70 | na-branch | `docs/plans/pos-2-7-0-E70/plan.md`, `9e7669d` | release/pos-2.7.0 entra em main só com o sim do dono no E67 (DEC-007) |
<!-- /roadmap:panel -->
<!-- roadmap:blockers -->
| ID | Bloqueio | Afeta | Desde | Desbloqueia quando |
|---|---|---|---|---|
| BLQ-1 | Aceite do dono no critério 2 do E66 (DEC-022 como DEC de lote dispensado) | E66 | 2026-11-30 | O dono confirmar o aceite do critério 2 do E66; restaura E66 (acceptance) para executando |
<!-- /roadmap:blockers -->
<!-- roadmap:pending -->
- (owner) E62 fora do escopo: plugins/productivity-tools/skills/roadmap-release/references/config.md:54 usa 'cache copy' de forma imprecisa no ciclo de desenvolvimento
- (owner) E62 fora do escopo: roadmap-release.js:3022 diz 'run token is in the discovery read', incompleto com a medida antecipada (DEC-011)
- (owner) E62 fora do escopo (pré-existente, opcional): os testes Windows de procs não cancelam o setTimeout de 10 s da espera pela porta (verify-run.test.mjs)
- (owner) E55 canto raro: plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js:2979 e :3014, a ação pode dizer 'to run before it on resume' para tarefa local sem arquivos já fechada por pessoa
- (owner) E60 fora do escopo: CLI de plugins/productivity-tools/scripts/test-extract.mjs sem --exit descarta o argumento 0
- (owner) E60 canto raro: em saída concatenada com vitest depois do node, allTestNames de plugins/productivity-tools/scripts/test-extract.mjs devolve lista vazia
- (owner) E61 fora do escopo: plugins/productivity-tools/skills/roadmap-planner/references/formats.md:127 diverge da exceção do marcador de resumo em roadmap-tracker/references/events.md (DEC-014)
- (owner) E61 melhoria futura: o JSON de close-from-state não diz se a evidência foi resumida (roadmap-tracker/references/events/14-plan-coordinator.md:6)
- (owner) E56 melhoria futura: plugins/productivity-tools/skills/roadmap-planner/references/formats.md:262 fala em recusar a palavra, mas os checkers recusam também '+'
- (owner) E56 melhoria futura: um plano antigo com conector retomado pelo plan-coordinator aparece como 'plano mudou' (plan-coordinator/scripts/progress.mjs:131)
- (owner) E68 canto raro: um '## Changelog' dentro de comentário HTML de várias linhas abriria seção de histórico e deixaria de contar marcadores (check-roadmap.mjs, stripHistorySections)
- (owner) E68 melhoria futura: em roadmap-tracker/references/events/09-revision.md, uma decisão do executor com Contradicts '-' ratificada em sessão posterior pode ficar fora da proposta regenerada
- (owner) E57 melhoria futura: fixtures plan-tool/plan.md e external-step/plan.md têm tarefa externa que entrega código; criar sync-backend.mjs e o teste numa tarefa interna anterior
- (owner) E58 resíduo da #32: approve-ruling (recusa em notes) e human-input com a decisão ainda gravam a escolha do dono como ruling do executor; porte agy pendente
- (owner) E58 caso sem teste: manter a DEC sem citá-la em notes pode repetir a parada, porque specRules só trata DEC citada (roadmap-release.js:2604)
- (owner) E59 nota não bloqueante: o erro do alvo igual ao integrationBranch não diz que o _integracao é do alvo; medida antecipada inválida com alvo main também deixa o worktree sem aviso
- (owner) E63 achados no js (fora do escopo, nenhum .js mudou): coordinator.js sem --brief na CAPTURE, diff bruto no revisor e no final, tailOf sobre JSON, passo noCommit invisível ao final (DEC-020); roadmap-release.js:3130 diff bruto; committed_before conta NEEDS_HUMAN sem commit (nos dois)
- (owner) E63 menores no agy (revisão final): passo sem arquivos sem status da árvore; pacote antigo legível no fallback; reread_checks não confere o command; agents/final-reviewer.md:35 e :48 desatualizados
- (owner) E70 achado fora do escopo: a correção do plano (roadmap-release.js:2861 e plan_fix do roadmap-release-agy.py) recarrega o plano sem frozenTaskDiffs e sem avisar das tarefas congeladas; numa retomada com nota, pode mudar ou renumerar tarefa já commitada sem parar
- (owner) E67 revisão final: retomada de plano da 2.7.0 com test-first em tarefa externa para como infra e a ação manda rodar de novo (roadmap-release.js:2741); no plan-coordinator vira plan-changed (progress.mjs:123); mensagem melhor fica para depois (nota 2.8.0 avisa)
<!-- /roadmap:pending -->
<!-- roadmap:inflight -->
| Branch | Tipo | Nota |
|---|---|---|
| release/pos-2.7.0 | viva | branch de release, base bd516a1 (DEC-002); local, sem push; worktree pos-2-7-0 no próprio branch, usado para integrar os entregáveis (DEC-018) |
<!-- /roadmap:inflight -->
