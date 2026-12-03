Estratégia v1.5 -- 2026-12-03

<!-- roadmap:now -->
1. Fechar a fase A: G1 no Windows no release. Runs: executor. Approves: delegado. Depends on: -.
2. Start E77, primeiro da série do roadmap-release.js, medindo o tamanho. Runs: executor. Approves: delegado. Depends on: -.
3. Rodar E78 a E83, um card por vez, com pré-merge. Runs: executor. Approves: delegado. Depends on: item 2.
4. Rodar o G1 no Windows no fim da fase B. Runs: executor. Approves: delegado. Depends on: item 3.
5. Fixar o candidato do E84 e pedir a publicação. Runs: delegado. Approves: dono. Depends on: item 4.
<!-- /roadmap:now -->
<!-- roadmap:panel -->
| Entregável | Status | Evidência | Próximo passo |
|---|---|---|---|
| E71 | na-branch | `docs/plans/pos-2-8-0-E71/spec.md`, `573cff7` | Em release/pos-2.8.0; vai para main com o release |
| E72 | na-branch | `docs/plans/pos-2-8-0-E72/spec.md`, `cc2727d` | Em release/pos-2.8.0; vai para main com o release |
| E73 | na-branch | `docs/plans/pos-2-8-0-E73/spec.md`, `f0a704b` | Em release/pos-2.8.0; vai para main com o release |
| E74 | na-branch | `e74-pre-merge`, `d9bded9` | Em release/pos-2.8.0; o pré-merge roda antes de cada merge do modo Agent daqui em diante |
| E75 | na-branch | `docs/plans/pos-2-8-0-E75/spec.md`, `2c1a92a` | Em release/pos-2.8.0; vai para main com o release |
| E76 | na-branch | `docs/plans/pos-2-8-0-E76/spec.md`, `04d9ffe` | Em release/pos-2.8.0; vai para main com o release |
| E77 | executando | `docs/plans/pos-2-8-0-E77/spec.md`, `e77-congelamento` | Implementar o plano; teto de 800 caracteres LF no roadmap-release.js |
| E78 | nao-iniciado | - | - |
| E79 | nao-iniciado | - | - |
| E80 | nao-iniciado | - | - |
| E81 | nao-iniciado | - | - |
| E82 | nao-iniciado | - | - |
| E83 | nao-iniciado | - | - |
| E84 | nao-iniciado | - | - |
| E85 | integrado | `docs/plans/roadmap-pos-2-8-0/decisions.md`, `86283a2` | - |
| E86 | nao-iniciado | - | - |
| E87 | nao-iniciado | - | - |
| E88 | nao-iniciado | - | - |
| E89 | nao-iniciado | - | - |
| E90 | nao-iniciado | - | - |
| E91 | nao-iniciado | - | - |
| E92 | nao-iniciado | - | - |
| E93 | nao-iniciado | - | - |
| E94 | nao-iniciado | - | - |
| E95 | nao-iniciado | - | - |
| E96 | nao-iniciado | - | - |
| E97 | nao-iniciado | - | - |
| E98 | na-branch | `e98-release`, `7284f08` | Em release/pos-2.8.0; vai para main com o release |
| E99 | nao-iniciado | - | - |
| E100 | na-branch | `e100-runner`, `02eda7f` | Em release/pos-2.8.0; vai para main com o release |
<!-- /roadmap:panel -->
<!-- roadmap:blockers -->
| ID | Bloqueio | Afeta | Desde | Desbloqueia quando |
|---|---|---|---|---|
<!-- /roadmap:blockers -->
<!-- roadmap:pending -->
- (dono) As fontes SRC-07 e SRC-08 ficam fora do git: worktrees não as enxergam; limpar e commitar se um card precisar delas
- (dono) Acoplamento agy: pedir explicitamente se quiser portar C1, C2, C3a, C3b e C4 (DEC-004)
- (executor) E73: sliceNonce (coordinator.js:1335) completa até o tamanho do runToken e validateArgs não exige tamanho mínimo; token curto quebra a leitura em fatias (revisão do E100)
- (executor) tools/gate: matar o processo no container no Ctrl+C; Docker caindo deve sair 2; caminho com vírgula no --mount (revisão do E100, achados 1 a 3)
- (executor) commit-step.mjs: nome de arquivo vira pathspec mágico do git (usar --literal-pathspecs); teste do AC1 conta por rótulo e não por fase (revisão do E72)
- (executor) E83: coordinator.js em 88794 caracteres LF, flow.test.mjs limita a 90000; subir o limite pede decisão registrada
- (executor) E73: terceira perda de revisão junto de defeito no mesmo lote reimplementa o passo do zero (revisão do E73, achado 2)
- (executor) E76: regra de não reler em spec-author.md:33 e plan-author.md:35 fica ambígua para o próprio output (revisão do E75, achado 2)
- (executor) Série do .js: R_NOCOMMIT em roadmap-release.js segue sem a ordem de gravar scripts pela ferramenta de escrita (risco do card E76)
<!-- /roadmap:pending -->
<!-- roadmap:inflight -->
| Branch | Tipo | Nota |
|---|---|---|
| release/pos-2.8.0 | viva | Branch de release, criado de 33f4f58 (main); alvo do roadmap-release; sem push |
| e77-congelamento | viva | E77, correção do plano não reescreve tarefa commitada |
<!-- /roadmap:inflight -->
<!-- roadmap:donot -->
- Não dividir nem extrair o roadmap-release.js neste roadmap (DEC-023)
- Não portar ao agy nem rodar o CLI agy sem pedido do dono (DEC-004)
- Não começar card das fases C e D antes do E84 publicado (DEC-008)
<!-- /roadmap:donot -->
