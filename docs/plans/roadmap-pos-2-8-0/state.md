Estratégia v1.0 -- 2026-11-30

<!-- roadmap:now -->
1. Criar release/pos-2.8.0 de base explícita e medir G1 na base. Runs: executor. Approves: -. Depends on: -.
2. Start E71. Runs: executor. Approves: delegado. Depends on: -.
3. Start E72. Runs: executor. Approves: delegado. Depends on: -.
4. Start E74, E75 e E76 em worktrees próprios. Runs: executor. Approves: delegado. Depends on: -.
5. Start E77, primeiro da série do .js, em paralelo à fase A (DEC-024). Runs: executor. Approves: delegado. Depends on: -.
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
| E85 | executando | `docs/plans/roadmap-pos-2-8-0/decisions.md` | Fechar o card quando o commit desta pasta integrar a DEC-023 (critério 2 não se aplica) |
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
<!-- /roadmap:panel -->
<!-- roadmap:blockers -->
| ID | Bloqueio | Afeta | Desde | Desbloqueia quando |
|---|---|---|---|---|
<!-- /roadmap:blockers -->
<!-- roadmap:pending -->
- (dono) Aprovar a estratégia v1.1 antes de o E78 começar: absorve DEC-024, DEC-025 e DEC-026
- (dono) O plano de entrada (SRC-02) e as fontes SRC-07 e SRC-08 ficam fora do git: worktrees não os enxergam; limpar e commitar se um card precisar deles
- (dono) Acoplamento agy: pedir explicitamente se quiser portar C1, C2, C3a, C3b e C4 (DEC-004)
<!-- /roadmap:pending -->
<!-- roadmap:inflight -->
| Branch | Tipo | Nota |
|---|---|---|
<!-- /roadmap:inflight -->
<!-- roadmap:donot -->
- Não dividir nem extrair o roadmap-release.js neste roadmap (DEC-023)
- Não portar ao agy nem rodar o CLI agy sem pedido do dono (DEC-004)
- Não começar card das fases C e D antes do E84 publicado (DEC-008)
<!-- /roadmap:donot -->
