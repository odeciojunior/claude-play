Estratégia v1.1 -- 2026-12-10

<!-- roadmap:now -->
1. Executar a primeira onda: E143, E144, E150, E152 e E156. Runs: roadmap-release. Approves: dono. Depends on: -.
<!-- /roadmap:now -->
<!-- roadmap:panel -->
| Entregável | Status | Evidência | Próximo passo |
|---|---|---|---|
| E143 | na-branch | `81f9a73a` | release/pos-2.15.2 entra na main na publicação |
| E144 | na-branch | `c78f1a91` | release/pos-2.15.2 entra na main na publicação |
| E145 | na-branch | `fabe5977` | release/pos-2.15.2 entra na main na publicação |
| E146 | na-branch | `4638073f` | release/pos-2.15.2 entra na main na publicação |
| E147 | na-branch | `2b20bcc1` | release/pos-2.15.2 entra na main na publicação |
| E148 | na-branch | `004d7314` | release/pos-2.15.2 entra na main na publicação |
| E149 | na-branch | `47f2748d` | release/pos-2.15.2 entra na main na publicação |
| E150 | na-branch | `25fe23d9` | release/pos-2.15.2 entra na main na publicação |
| E151 | na-branch | `0c2c8913` | release/pos-2.15.2 entra na main na publicação |
| E152 | na-branch | `5bc5357a` | release/pos-2.15.2 entra na main na publicação |
| E153 | na-branch | `9859e6c5` | release/pos-2.15.2 entra na main na publicação |
| E154 | na-branch | `59fc502c` | release/pos-2.15.2 entra na main na publicação |
| E155 | na-branch | `7cb02fe5` | release/pos-2.15.2 entra na main na publicação |
| E156 | na-branch | `b107cbfe` | release/pos-2.15.2 entra na main na publicação |
| E157 | na-branch | `4a96daed` | release/pos-2.15.2 entra na main na publicação |
| E158 | na-branch | `cd9aeb07` | release/pos-2.15.2 entra na main na publicação |
<!-- /roadmap:panel -->
<!-- roadmap:blockers -->
| ID | Bloqueio | Afeta | Desde | Desbloqueia quando |
|---|---|---|---|---|
<!-- /roadmap:blockers -->
<!-- roadmap:pending -->
- (dono) Sincronizar o relógio do WSL, ação de ambiente (SRC-01).
- (executor) Errata na nota da próxima versão: a nota 2.15.0 cita lote-gate.mjs:36 em vez de :37.
- (executor) Na primeira execução real depois da publicação, conferir que os reviews.md novos não têm caminho pessoal e que nenhum comando anexa o redirecionamento depois de heredoc.
- (executor) Antes de publicar, avaliador independente roda os critérios de cada entrega (a 2.15.2 instalada aceita exit relatado).
- (owner) ratify DEC-011: release-specplan.js acima de 78.000 LF depois do E145 (AC5 do E144 passa a sair 1)
- (owner) ratify DEC-012: como registrar gasto depois do E151 (a CLI recusa origem dono; confirmar se o dono pode editar decisions.md à mão para isso)
<!-- /roadmap:pending -->
<!-- roadmap:inflight -->
| Branch | Tipo | Nota |
|---|---|---|
| release/pos-2.15.2 | viva | branch de release |
<!-- /roadmap:inflight -->
<!-- roadmap:donot -->
- Não rodar run-batch.mjs, run-baseline.mjs, run-trigger.mjs, sonda-*.mjs nem claude -p (DEC-006)
- Não editar coordinator.js nem subir teto de tamanho nesta versão (DEC-006)
- Não autorizar gate:G8 numa execução no WSL (DEC-006)
<!-- /roadmap:donot -->
