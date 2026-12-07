Estratégia v1.1 -- 2026-12-07

<!-- roadmap:now -->
1. Executar a peça 1 do E132 (T0.3): destino das 10 pendências antigas só pela CLI, ratificação da decisão 015 da pasta antiga (DEC-007) e pendências desta pasta na forma da DEC-011. Runs: executor. Approves: revisão da tarefa. Depends on: -.
2. Começar o E133 pela T1.5 (série de run-batch.mjs). Runs: executor. Approves: revisão por tarefa. Depends on: -.
3. Começar o E135 pela T2.1; o E136 pode andar em paralelo. Runs: executor. Approves: revisão por tarefa. Depends on: -.
4. E139 depois da peça 1 do E132, com a peça 3 numa sessão no Windows. Runs: executor. Approves: revisão por tarefa. Depends on: E132.
5. Decidir BLQ-1 (gasto do lote e cópia do token). Runs: dono. Approves: dono. Depends on: -.
<!-- /roadmap:now -->
<!-- roadmap:panel -->
| Entregável | Status | Evidência | Próximo passo |
|---|---|---|---|
| E132 | bloqueado (BLQ-2) | `docs/plans/pos-2-15-0-E132/spec.md`, `docs/plans/pos-2-15-0-E132/plan.md` | E132: seguir o fluxo do release após executando |
| E133 | na-branch | `docs/plans/pos-2-15-0-E133/spec.md`, `docs/plans/pos-2-15-0-E133/plan.md`, `5217aeeb78a7b7084784a1c245e7e1f072809043` | E133: seguir o fluxo do release após na-branch |
| E134 | na-branch | `docs/plans/pos-2-15-0-E134/spec.md`, `docs/plans/pos-2-15-0-E134/plan.md`, `c15b3efc0ae723848796b796ec391c957d7dcf01` | E134: seguir o fluxo do release após na-branch |
| E135 | na-branch | `docs/plans/pos-2-15-0-E135/spec.md`, `docs/plans/pos-2-15-0-E135/plan.md`, `4a307f09172793f0f8cd7a968ab88801f64dfdeb` | E135: seguir o fluxo do release após na-branch |
| E136 | na-branch | `docs/plans/pos-2-15-0-E136/spec.md`, `docs/plans/pos-2-15-0-E136/plan.md`, `003387db081cd830d422e7256f16a1647ed4f653` | E136: seguir o fluxo do release após na-branch |
| E137 | na-branch | `docs/plans/pos-2-15-0-E137/spec.md`, `docs/plans/pos-2-15-0-E137/plan.md`, `156998e11217d7f93c44278618090baa106713b8` | E137: seguir o fluxo do release após na-branch |
| E138 | na-branch | `docs/plans/pos-2-15-0-E138/spec.md`, `docs/plans/pos-2-15-0-E138/plan.md`, `6f5f11263b1c059de620c1c0e050d31ee655d406` | E138: seguir o fluxo do release após na-branch |
| E139 | nao-iniciado | - | - |
| E140 | nao-iniciado | - | - |
| E141 | bloqueado (BLQ-1) | - | BLQ-1 |
| E142 | na-branch | `docs/plans/pos-2-15-0-E142/spec.md`, `docs/plans/pos-2-15-0-E142/plan.md`, `be0c5f8733189296eea93d40179f1eb745cbd69b` | E142: seguir o fluxo do release após na-branch |
<!-- /roadmap:panel -->
<!-- roadmap:blockers -->
| ID | Bloqueio | Afeta | Desde | Desbloqueia quando |
|---|---|---|---|---|
| BLQ-1 | Autorização do dono em pessoa para o gasto do lote de confirmação e a cópia do token (DEC-004) | E141 | 2026-12-07 | o dono registra decisão com o SHA da candidata e o teto; restaura E141 para nao-iniciado |
| BLQ-2 | E132 bloqueado: automatic execution stopped (decisao): final: decide before a fix: 1. [critical/decisao] docs/plans/roadmap-pos-2-15-0/state.md [F1] The branch does not follow DEC-017, a pending E132 DEC on [...] texto completo em docs/plans/pos-2-15-0-E132/reviews.md | E132 | 2026-12-07 | quando o bloqueio de E132 for resolvido; restaura E132 para executando |
<!-- /roadmap:blockers -->
<!-- roadmap:pending -->
- (dono) Merge no main, tag, push e publicação da 2.15.2, só em pessoa
- (dono) omitClaudeMd nos 5 agentes: reabrir quando um cenário medir qualidade (DEC-003)
- (dono) Depois do merge, registrar no log.md de docs/plans/roadmap-pos-2-15-0/, no alvo release/pos-2.15.0, a linha do resultado da pesquisa pela CLI do roadmap-tracker (roadmap.mjs log --deliverable E136 --what 'includeCoAuthoredBy [...] texto completo em docs/plans/pos-2-15-0-E136/reviews.md
- (dono) Se a leitura de includeCoAuthoredBy entrar, escolher o número da candidata entre 2.15.2 e 2.16.0.
- (dono) H2: choose the candidate version, 2.15.2 or 2.16.0, because the preflight now reads includeCoAuthoredBy (new, compatible behavior).
- (dono) H1: after the merge, record on release/pos-2.15.0, with the roadmap-tracker CLI, the log line 'includeCoAuthoredBy vale: https://code.claude.com/docs/en/settings-reference' for deliverable E136.
- (dono) E138: critério AC3 sem evidência automática (human)
<!-- /roadmap:pending -->
<!-- roadmap:inflight -->
| Branch | Tipo | Nota |
|---|---|---|
| feat/E132 | viva | bloqueado por BLQ-2; E132 em execução pelo release |
<!-- /roadmap:inflight -->
<!-- roadmap:donot -->
- Não rodar run-batch.mjs, run-baseline.mjs, run-trigger.mjs, sonda-*.mjs nem claude -p antes de BLQ-1 fechar (BLQ-1)
- Não editar coordinator.js nesta versão (DEC-007)
<!-- /roadmap:donot -->
