Estratégia v1.3 -- 2026-12-03

<!-- roadmap:now -->
1. Medir o G1 na base com duração por teste. Runs: executor. Approves: -. Depends on: -.
2. Start E98: dividir os testes agy. Runs: executor. Approves: delegado. Depends on: item 1.
3. Start E74: pré-merge com gate pelo diff e reuso por árvore. Runs: executor. Approves: delegado. Depends on: item 2.
4. Start E71, depois E72 e E73 em série, um card por vez. Runs: executor. Approves: delegado. Depends on: item 3.
5. Fixar o candidato do E84 e pedir a publicação. Runs: delegado. Approves: dono. Depends on: E71 a E83 e E98 integrados.
<!-- /roadmap:now -->
<!-- roadmap:panel -->
| Entregável | Status | Evidência | Próximo passo |
|---|---|---|---|
| E71 | nao-iniciado | - | - |
| E72 | nao-iniciado | - | - |
| E73 | nao-iniciado | - | - |
| E74 | nao-iniciado | - | - |
| E75 | nao-iniciado | - | - |
| E76 | nao-iniciado | - | - |
| E77 | nao-iniciado | - | - |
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
| E98 | executando | `e98-release` | Dividir os dois arquivos de teste agy e comparar o G1 |
| E99 | nao-iniciado | - | - |
<!-- /roadmap:panel -->
<!-- roadmap:blockers -->
| ID | Bloqueio | Afeta | Desde | Desbloqueia quando |
|---|---|---|---|---|
<!-- /roadmap:blockers -->
<!-- roadmap:pending -->
- (dono) As fontes SRC-07 e SRC-08 ficam fora do git: worktrees não as enxergam; limpar e commitar se um card precisar delas
- (dono) Acoplamento agy: pedir explicitamente se quiser portar C1, C2, C3a, C3b e C4 (DEC-004)
<!-- /roadmap:pending -->
<!-- roadmap:inflight -->
| Branch | Tipo | Nota |
|---|---|---|
| release/pos-2.8.0 | viva | Branch de release, criado de 33f4f58 (main); alvo do roadmap-release; sem push |
| e98-release | viva | E98, divisão de roadmap-release-agy.test.mjs |
| e98-coord | viva | E98, divisão de coordinator-agy.test.mjs |
<!-- /roadmap:inflight -->
<!-- roadmap:donot -->
- Não dividir nem extrair o roadmap-release.js neste roadmap (DEC-023)
- Não portar ao agy nem rodar o CLI agy sem pedido do dono (DEC-004)
- Não começar card das fases C e D antes do E84 publicado (DEC-008)
<!-- /roadmap:donot -->
