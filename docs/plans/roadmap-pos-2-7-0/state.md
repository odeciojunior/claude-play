Estratégia v1.3 -- 2026-11-29

<!-- roadmap:now -->
1. Integrar o E55 no release: sincronizar o branch, rodar os gates e o tamanho do workflow, merge e G1 de novo. Runs: executor. Approves: opus por delegação. Depends on: -.
2. Fechar o E60 (revisão final, gates, merge) e executar as 3 tarefas do E61. Runs: executor. Approves: opus por delegação. Depends on: -.
3. Escrever spec e plano do E68 depois do merge do E61, por mexerem no mesmo checker. Runs: executor. Approves: opus por delegação. Depends on: -.
<!-- /roadmap:now -->
<!-- roadmap:panel -->
| Entregável | Status | Evidência | Próximo passo |
|---|---|---|---|
| E55 | executando | `docs/plans/pos-2-7-0-E55/plan.md`, `e/pos-2.7.0-E55` | Executar as 2 tarefas do plano; integrar depois do E62 |
| E56 | nao-iniciado | - | - |
| E57 | nao-iniciado | - | - |
| E58 | nao-iniciado | - | - |
| E59 | nao-iniciado | - | - |
| E60 | executando | `e/pos-2.7.0-E60` | Executar as 2 tarefas do plano (docs/plans/pos-2-7-0-E60/plan.md); integrar depois do E62 |
| E61 | executando | `docs/plans/pos-2-7-0-E61/plan.md`, `e/pos-2.7.0-E61` | Executar as 3 tarefas do plano (docs/plans/pos-2-7-0-E61/plan.md); o E68 só depois do merge |
| E62 | na-branch | `239a079` | release/pos-2.7.0 entra em main só com o sim do dono no E67 (DEC-007) |
| E63 | nao-iniciado | - | - |
| E64 | nao-iniciado | - | - |
| E65 | nao-iniciado | - | - |
| E66 | nao-iniciado | - | - |
| E67 | nao-iniciado | - | - |
| E68 | nao-iniciado | - | - |
| E69 | nao-iniciado | - | - |
<!-- /roadmap:panel -->
<!-- roadmap:blockers -->
| ID | Bloqueio | Afeta | Desde | Desbloqueia quando |
|---|---|---|---|---|
<!-- /roadmap:blockers -->
<!-- roadmap:pending -->
- (owner) E62 fora do escopo: plugins/productivity-tools/skills/roadmap-release/references/config.md:54 usa 'cache copy' de forma imprecisa no ciclo de desenvolvimento
- (owner) E62 fora do escopo: roadmap-release.js:3022 diz 'run token is in the discovery read', incompleto com a medida antecipada (DEC-011)
- (owner) E62 fora do escopo (pré-existente, opcional): os testes Windows de procs não cancelam o setTimeout de 10 s da espera pela porta (verify-run.test.mjs)
<!-- /roadmap:pending -->
<!-- roadmap:inflight -->
| Branch | Tipo | Nota |
|---|---|---|
| release/pos-2.7.0 | viva | branch de release, base bd516a1 (DEC-002); local, sem push; worktree pos-2-7-0 no próprio branch, usado para integrar os entregáveis (DEC-018) |
| e/pos-2.7.0-E55 | viva | - |
| e/pos-2.7.0-E60 | viva | - |
| e/pos-2.7.0-E61 | viva | - |
<!-- /roadmap:inflight -->
