Estratégia v1.0 -- 2026-12-07

<!-- roadmap:now -->
1. Commitar este roadmap e criar a branch release/pos-2.15.2. Runs: dono. Approves: dono. Depends on: -.
2. Executar a primeira onda: E143, E144, E150 e E152. Runs: roadmap-release. Approves: dono. Depends on: -.
<!-- /roadmap:now -->
<!-- roadmap:panel -->
| Entregável | Status | Evidência | Próximo passo |
|---|---|---|---|
| E143 | nao-iniciado | - | - |
| E144 | nao-iniciado | - | - |
| E145 | nao-iniciado | - | - |
| E146 | nao-iniciado | - | - |
| E147 | nao-iniciado | - | - |
| E148 | nao-iniciado | - | - |
| E149 | nao-iniciado | - | - |
| E150 | nao-iniciado | - | - |
| E151 | nao-iniciado | - | - |
| E152 | nao-iniciado | - | - |
| E153 | nao-iniciado | - | - |
| E154 | nao-iniciado | - | - |
| E155 | nao-iniciado | - | - |
<!-- /roadmap:panel -->
<!-- roadmap:blockers -->
| ID | Bloqueio | Afeta | Desde | Desbloqueia quando |
|---|---|---|---|---|
<!-- /roadmap:blockers -->
<!-- roadmap:pending -->
- (dono) Escolher a versão na publicação: 2.16.0 (recomendada) ou 2.15.4.
- (dono) Sincronizar o relógio do WSL, ação de ambiente (SRC-01).
- (executor) Errata na nota da próxima versão: a nota 2.15.0 cita lote-gate.mjs:36 em vez de :37.
- (executor) Na primeira execução real depois da publicação, conferir que os reviews.md novos não têm caminho pessoal e que nenhum comando anexa o redirecionamento depois de heredoc.
- (executor) Antes de publicar, avaliador independente roda os critérios de cada entrega (a 2.15.2 instalada aceita exit relatado).
<!-- /roadmap:pending -->
<!-- roadmap:inflight -->
| Branch | Tipo | Nota |
|---|---|---|
<!-- /roadmap:inflight -->
<!-- roadmap:donot -->
- Não rodar run-batch.mjs, run-baseline.mjs, run-trigger.mjs, sonda-*.mjs nem claude -p (DEC-006)
- Não editar coordinator.js nem subir teto de tamanho nesta versão (DEC-006)
- Não autorizar gate:G8 numa execução no WSL (DEC-006)
<!-- /roadmap:donot -->
