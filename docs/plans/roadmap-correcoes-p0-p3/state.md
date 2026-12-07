Estratégia v1.0 -- 2026-12-06

<!-- roadmap:now -->
1. 2.15.0 publicada (DEC-020); pendências seguem em roadmap-pos-2-15-0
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
