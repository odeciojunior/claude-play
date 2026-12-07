Estratégia v1.0 -- 2026-12-07

<!-- roadmap:now -->
1. Executar a peça 1 do E1 (T0.3): destino das 10 pendências antigas só pela CLI, ratificação da decisão 015 da pasta antiga (DEC-007) e pendências desta pasta na forma da DEC-011. Runs: executor. Approves: revisão da tarefa. Depends on: -.
2. Começar o E2 pela T1.5 (série de run-batch.mjs). Runs: executor. Approves: revisão por tarefa. Depends on: -.
3. Começar o E4 pela T2.1; o E5 pode andar em paralelo. Runs: executor. Approves: revisão por tarefa. Depends on: -.
4. E8 depois da peça 1 do E1, com a peça 3 numa sessão no Windows. Runs: executor. Approves: revisão por tarefa. Depends on: E1.
5. Decidir BLQ-1 (gasto do lote e cópia do token). Runs: dono. Approves: dono. Depends on: -.
<!-- /roadmap:now -->
<!-- roadmap:panel -->
| Entregável | Status | Evidência | Próximo passo |
|---|---|---|---|
| E1 | nao-iniciado | - | - |
| E2 | nao-iniciado | - | - |
| E3 | nao-iniciado | - | - |
| E4 | nao-iniciado | - | - |
| E5 | nao-iniciado | - | - |
| E6 | nao-iniciado | - | - |
| E7 | nao-iniciado | - | - |
| E8 | nao-iniciado | - | - |
| E9 | nao-iniciado | - | - |
| E10 | bloqueado (BLQ-1) | - | BLQ-1 |
<!-- /roadmap:panel -->
<!-- roadmap:blockers -->
| ID | Bloqueio | Afeta | Desde | Desbloqueia quando |
|---|---|---|---|---|
| BLQ-1 | Autorização do dono em pessoa para o gasto do lote de confirmação e a cópia do token (DEC-004) | E10 | 2026-12-07 | o dono registra decisão com o SHA da candidata e o teto; restaura E10 para nao-iniciado |
<!-- /roadmap:blockers -->
<!-- roadmap:pending -->
- (dono) Merge no main, tag, push e publicação da 2.15.2, só em pessoa
- (dono) omitClaudeMd nos 5 agentes: reabrir quando um cenário medir qualidade (DEC-003)
<!-- /roadmap:pending -->
<!-- roadmap:inflight -->
| Branch | Tipo | Nota |
|---|---|---|
<!-- /roadmap:inflight -->
<!-- roadmap:donot -->
- Não rodar run-batch.mjs, run-baseline.mjs, run-trigger.mjs, sonda-*.mjs nem claude -p antes de BLQ-1 fechar (BLQ-1)
- Não editar coordinator.js nesta versão (DEC-007)
<!-- /roadmap:donot -->
