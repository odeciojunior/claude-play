Estratégia v1.0 -- 2026-12-06

<!-- roadmap:now -->
1. Rodar G1 no Linux e G8 no Windows na candidata final e G8 na volta 2.15.1, nunca ao mesmo tempo (E12). Runs: executor. Approves: revisão opus. Depends on: -.
2. Medição paga até US$ 600 com a candidata final, após decisão nova com o SHA (DEC-018). Runs: executor. Approves: dono. Depends on: item 1.
3. Merge no main, tag, push e publicação só com o dono em pessoa (DEC-013). Runs: dono. Approves: dono. Depends on: item 2.
<!-- /roadmap:now -->
<!-- roadmap:panel -->
| Entregável | Status | Evidência | Próximo passo |
|---|---|---|---|
| E1 | integrado | `73492351cbff3e48ea06033ce937cc741f96d082`, `3047834aabe6` | E2 a E8 e E10 podem começar (E2 antes do E3) |
| E2 | integrado | `37b38a318f9f11d9f08fe5ac8594064551204e6d`, `3047834aabe6` | aguarda E11 |
| E3 | integrado | `a032348f7359d86dd018db3c050f5a7eead371ad`, `3047834aabe6` | aguarda E11 |
| E4 | integrado | `5f4bc4b4dd1e0fbbf5cb9e23a73c3a8ad962aca6`, `3047834aabe6` | aguarda E11 |
| E5 | integrado | `bb19c21c3af24970cdeafa634006842248b030d2`, `3047834aabe6` | aguarda E11 |
| E6 | integrado | `36700a8f64347d1a9c5a7b37a13f2938501a9fcc`, `3047834aabe6` | aguarda E11 |
| E7 | integrado | `fd4c5d90365f1acb00f548657e4dbdf5020a47fb`, `3047834aabe6` | aguarda E11 |
| E8 | integrado | `41dae3e12fceffea2cc4acc8c121a1d4d399c7c1`, `3047834aabe6` | aguarda E11 |
| E9 | integrado | `d1c72b1a3ba8d9015d9efcffad9c774847705e53`, `3047834aabe6` | aguarda E11 |
| E10 | integrado | `58fa084705bcf5786d83b8bde44e364368227f53`, `3047834aabe6` | aguarda E11 |
| E11 | integrado | `e09c342fdb5d4d401ec852e94dfd3ccc24e75e0a`, `3047834aabe6` | E12: reescrita do histórico e candidata |
| E12 | integrado | `f0310d51`, `3047834aabe6` | autorização do dono para main, tag, push e publicação |
<!-- /roadmap:panel -->
<!-- roadmap:blockers -->
| ID | Bloqueio | Afeta | Desde | Desbloqueia quando |
|---|---|---|---|---|
<!-- /roadmap:blockers -->
<!-- roadmap:pending -->
- (dono) Confirmar a branch de release do DEC-002 ou trocar pela opção B antes do E1
- (dono) Qualquer mudança de teto de tamanho dos workflows (REQ-057)
- (dono) Integrar a candidata no main por fast-forward, tag productivity-tools--v2.15.0, push atômico com a volta, publicação e cache (DEC-013)
- (dono) Medição paga da versão: decisão de gasto ou dispensa antes da publicação (.claude/rules/measure.md)
- (dono) Destino de release/pos-2.10.4 e de feat/evolucao-productivity-tools-p0-p3 depois da publicação
- (executor) Anotar no próximo relatório de lote a mudança de classifyRole (D12, REQ-030)
- (executor) Depois da publicação, tirar o literal antigo de STAGE_CALL em run-batch.mjs (D10)
- (executor) aggregate.json de run-batch não registra seedDefect nem withClaudeMd: lote com --seed-defect ou --with-claude-md não se distingue de lote simples; registrar antes de qualquer lote pago com essas opções (E8, achado menor)
- (dono) Revisor de tarefa em sonnet (antigo routedReview) foi removido no E9 por não ter chamador: decidir se a opção volta e como medi-la, ou encerrar a questão (REQ-035)
- (executor) Testes instáveis no Windows (G8): o teste do make-sandbox sobe a porta 48731 sem o bloqueio de tools/test-support, e um teste do roadmap.test falhou com EPERM ao gravar; investigar antes de a suíte virar gate sem repetição
- (dono) Branches locais antigos guardam os dados originais e não podem ser enviados: local-only/pre-reescrita-release-correcoes-p0-p3, fix/E1 a E10, fix/E11-achados-menores, fix/gate-teste-instavel e feat/evolucao-productivity-tools-p0-p3; apagar depois da publicação
- (executor) Depois da publicação, trocar release/pos-2.10.4 por release/correcoes-p0-p3 nos passos de publicação do CLAUDE.md da raiz e em .claude/rules/release.md
- (dono) Varredura de privacidade das linhas adicionadas desde origin/main, após a reescrita: sem achados (caminhos, projetos privados, ids de sessão, segredos, gastos); só o teto US$ 600 e o teto US$ 21, que são decisões
- (dono) Medição paga da 2.15.0 (teto US$ 600, DEC-018): precisa de entrada nova em BATCHES do lote-gate, decisão nova com o SHA 3047834a e a autorização do token numa pasta de configuração descartável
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
- Não mexer em release/pos-2.10.4 nem em feat/evolucao-productivity-tools-p0-p3 sem o dono (DEC-002)
<!-- /roadmap:donot -->
