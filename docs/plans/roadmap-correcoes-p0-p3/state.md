Estratégia v1.0 -- 2026-12-06

<!-- roadmap:now -->
1. (dono) Decidir o histórico da base antes do E1, se possível (BLQ-1). Runs: dono. Approves: dono. Depends on: -.
2. Commitar este roadmap e criar release/correcoes-p0-p3 a partir dele (DEC-002). Runs: dono. Approves: dono. Depends on: -.
3. Iniciar E1 com spec-writer pelo card E1. Runs: executor. Approves: revisão final opus. Depends on: item 2.
<!-- /roadmap:now -->
<!-- roadmap:panel -->
| Entregável | Status | Evidência | Próximo passo |
|---|---|---|---|
| E1 | na-branch | `73492351cbff3e48ea06033ce937cc741f96d082` | E2 a E8 e E10 podem começar (E2 antes do E3) |
| E2 | na-branch | `37b38a318f9f11d9f08fe5ac8594064551204e6d` | aguarda E11 |
| E3 | na-branch | `a032348f7359d86dd018db3c050f5a7eead371ad` | aguarda E11 |
| E4 | na-branch | `5f4bc4b4dd1e0fbbf5cb9e23a73c3a8ad962aca6` | aguarda E11 |
| E5 | na-branch | `bb19c21c3af24970cdeafa634006842248b030d2` | aguarda E11 |
| E6 | na-branch | `36700a8f64347d1a9c5a7b37a13f2938501a9fcc` | aguarda E11 |
| E7 | na-branch | `fd4c5d90365f1acb00f548657e4dbdf5020a47fb` | aguarda E11 |
| E8 | na-branch | `41dae3e12fceffea2cc4acc8c121a1d4d399c7c1` | aguarda E11 |
| E9 | na-branch | `d1c72b1a3ba8d9015d9efcffad9c774847705e53` | aguarda E11 |
| E10 | na-branch | `58fa084705bcf5786d83b8bde44e364368227f53` | aguarda E11 |
| E11 | na-branch | `e09c342fdb5d4d401ec852e94dfd3ccc24e75e0a` | E12 aguarda BLQ-1 |
| E12 | bloqueado (BLQ-1) | - | BLQ-1 |
<!-- /roadmap:panel -->
<!-- roadmap:blockers -->
| ID | Bloqueio | Afeta | Desde | Desbloqueia quando |
|---|---|---|---|---|
| BLQ-1 | Dono não decidiu o histórico da base: Co-Authored-By nos 6 commits (A9) e dados privados do plano P0-P3 (K2) | E12 | 2026-12-06 | o dono decide e a decisão é registrada pelo tracker; restaura E12 para nao-iniciado |
<!-- /roadmap:blockers -->
<!-- roadmap:pending -->
- (dono) Histórico da base: reescrever para pôr Co-Authored-By nos 6 commits de c2a856f8..7f320ceb ou publicar como está (A9, BLQ-1)
- (dono) Dados privados nas linhas do plano P0-P3 sinalizadas pelos revisores: redigir num commit novo (fica no histórico) ou reescrever histórico, antes de qualquer push (K2, BLQ-1)
- (dono) Confirmar a branch de release do DEC-002 ou trocar pela opção B antes do E1
- (dono) edge-case-untested: erro duro para planos da 2.14.2 ou aviso (D8, REQ-036); afeta a versão do DEC-008
- (dono) Qualquer mudança de teto de tamanho dos workflows (REQ-057)
- (dono) Integrar a candidata no main por fast-forward, tag productivity-tools--v2.15.0, push atômico com a volta, publicação e cache (DEC-013)
- (dono) Medição paga da versão: decisão de gasto ou dispensa antes da publicação (.claude/rules/measure.md)
- (dono) Destino de release/pos-2.10.4 e de feat/evolucao-productivity-tools-p0-p3 depois da publicação
- (executor) Anotar no próximo relatório de lote a mudança de classifyRole (D12, REQ-030)
- (executor) Depois da publicação, tirar o literal antigo de STAGE_CALL em run-batch.mjs (D10)
- (executor) aggregate.json de run-batch não registra seedDefect nem withClaudeMd: lote com --seed-defect ou --with-claude-md não se distingue de lote simples; registrar antes de qualquer lote pago com essas opções (E8, achado menor)
- (dono) Revisor de tarefa em sonnet (antigo routedReview) foi removido no E9 por não ter chamador: decidir se a opção volta e como medi-la, ou encerrar a questão (REQ-035)
- (executor) Testes instáveis no Windows (G8): o teste do make-sandbox sobe a porta 48731 sem o bloqueio de tools/test-support, e um teste do roadmap.test falhou com EPERM ao gravar; investigar antes de a suíte virar gate sem repetição
<!-- /roadmap:pending -->
<!-- roadmap:inflight -->
| Branch | Tipo | Nota |
|---|---|---|
<!-- /roadmap:inflight -->
<!-- roadmap:donot -->
- Não rodar verify-and-integrate com --dry-run false, git-step merge, sync ou cleanup, nem orchestrate run neste repositório até o E1 integrar (DEC-001)
- Não carregar o plugin de um checkout em feat/evolucao-productivity-tools-p0-p3 ou na release antes do E1 integrar (DEC-001)
- Não rodar G1 no WSL e G8 no Windows ao mesmo tempo (DEC-011)
- Não fazer merge no main, tag, push nem publicação (DEC-013)
- Não montar a candidata antes da decisão do dono sobre o histórico (BLQ-1)
- Não mexer em release/pos-2.10.4 nem em feat/evolucao-productivity-tools-p0-p3 sem o dono (DEC-002)
<!-- /roadmap:donot -->
