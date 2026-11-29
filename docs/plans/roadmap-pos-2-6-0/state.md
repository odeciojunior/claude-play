Estratégia v1.4 -- 2026-11-28

<!-- roadmap:now -->
Roadmap pós-2.6.0 concluído: productivity-tools 2.7.0 (`productivity-tools--v2.7.0`) e marketplace-tools 1.4.0 (`marketplace-tools--v1.4.0`) publicados em `fb25469` (E42 a E54), nada em execução.
<!-- /roadmap:now -->
<!-- roadmap:panel -->
| Entregável | Status | Evidência | Próximo passo |
|---|---|---|---|
| E42 | publicado | `f30b247`, `docs/plans/pos-2-6-0-E42/spec.md`, `docs/plans/pos-2-6-0-E42/plan.md`, `docs/plans/pos-2-6-0-E42/progress.json`, `38651fb`, `5a48b37`, `f011922`, `13fa3a2`, `fb25469` | - |
| E43 | publicado | `docs/plans/pos-2-6-0-E43/spec.md`, `45f08d5`, `docs/plans/pos-2-6-0-E43/plan.md`, `docs/plans/pos-2-6-0-E43/progress.json`, `c55df7c`, `5525bf6`, `18b8e18`, `fb25469` | - |
| E44 | publicado | `8d50af4`, `docs/plans/pos-2-6-0-E44/spec.md`, `docs/plans/pos-2-6-0-E44/plan.md`, `docs/plans/pos-2-6-0-E44/progress.json`, `354392a`, `b88669e`, `5fcf32a`, `fb25469` | - |
| E45 | publicado | `bc74c70`, `docs/plans/pos-2-6-0-E45/spec.md`, `docs/plans/pos-2-6-0-E45/plan.md`, `docs/plans/pos-2-6-0-E45/progress.json`, `8b559c8`, `fb25469` | - |
| E46 | publicado | `docs/plans/pos-2-6-0-E46/spec.md`, `16a1d81`, `docs/plans/pos-2-6-0-E46/plan.md`, `docs/plans/pos-2-6-0-E46/progress.json`, `26cfb3c`, `fb25469` | - |
| E47 | publicado | `docs/plans/pos-2-6-0-E47/spec.md`, `53f28be`, `docs/plans/pos-2-6-0-E47/plan.md`, `docs/plans/pos-2-6-0-E47/progress.json`, `37294bd`, `fb25469` | - |
| E48 | publicado | `docs/plans/pos-2-6-0-E48/spec.md`, `92b224f`, `docs/plans/pos-2-6-0-E48/plan.md`, `docs/plans/pos-2-6-0-E48/progress.json`, `9b6f08a`, `fb25469` | - |
| E49 | publicado | `docs/plans/pos-2-6-0-E49/spec.md`, `b43f5bd`, `docs/plans/pos-2-6-0-E49/plan.md`, `docs/plans/pos-2-6-0-E49/progress.json`, `44da934`, `fb25469` | - |
| E50 | publicado | `6f69b0c`, `docs/plans/pos-2-6-0-E50/spec.md`, `docs/plans/pos-2-6-0-E50/plan.md`, `docs/plans/pos-2-6-0-E50/progress.json`, `e05e78d`, `6b0814f`, `857624a`, `fb25469` | - |
| E51 | publicado | `e65a0aa`, `docs/plans/pos-2-6-0-E51/spec.md`, `docs/plans/pos-2-6-0-E51/plan.md`, `docs/plans/pos-2-6-0-E51/progress.json`, `4329c5e`, `fb25469` | - |
| E52 | publicado | `docs/plans/pos-2-6-0-E52/spec.md`, `97db7d7`, `docs/plans/pos-2-6-0-E52/plan.md`, `docs/plans/pos-2-6-0-E52/progress.json`, `0d737f0`, `0b072ac`, `9f62dff`, `9062783`, `fb25469` | - |
| E53 | medido | `docs/plans/pos-2-6-0-E53/spec.md`, `d4ac4ee`, `docs/reports/2026-11-26-E53-revisao-final.md`, `docs/reports/2026-11-28-E53-linha-de-base-parada-retomada.md`, `docs/plans/roadmap-pos-2-6-0/measurements.md`, `DEC-043`, `fb25469` | - |
| E54 | publicado | `docs/plans/pos-2-6-0-E54/spec.md`, `a442446`, `docs/reports/2026-11-28-E54-roteiro-publicacao.md`, `fb25469` | - |
<!-- /roadmap:panel -->
<!-- roadmap:blockers -->
| ID | Bloqueio | Afeta | Desde | Desbloqueia quando |
|---|---|---|---|---|
<!-- /roadmap:blockers -->
<!-- roadmap:pending -->
- (executor) registrar o shq do coordinator.js como pendente fora do escopo (DEC-015)
- (executor) teste 'discover --page prints each signed page' (preflight.test.mjs:1027) falhou 1 vez no G1 da revisão final do E42 e passou sozinho; investigar se repetir
- (executor) fora do escopo: o summary() do test-extract usa a primeira linha de contagem, e stdout de teste pode inflar o total nos caminhos .js e agy (revisão do E52)
- (executor) fora do escopo: close-from-state recusa plano com muitos commits (célula de evidência acima de 300 caracteres, visto no E51)
- (executor) E43: sem caso de teste para agente de releitura que devolve null (revisão final, achado F2)
- (executor) verify-run.test.mjs:648 (processos, neto do listener): a espera fixa de 500 ms após taskkill /T falhou 1x num gate sob carga. Trocar por espera até o processo sumir (prazo de cerca de 5 s), conferindo a data de criação do PID; o finally pode matar um PID reaproveitado.
- (executor) fora do escopo: no dev loop, o aviso de clone do preflight chama o arquivo do repositório de cópia do cache (revisão final do E45, achado F3; segue o ruling R6 da spec)
- (executor) fora do escopo (#13): no caminho agy o without_approve do .py não tira parallelOk, que pode voltar em resumeArgs (revisão final do E48, achado F1)
- (executor) comentário de scripts/preflight.mjs (perto da linha 699) ainda diz que a primeira chamada de agente é a descoberta; com a medida antecipada é preflight-early (revisão final do E49, achado F1)
- (executor) fora do escopo (T3): o lote-gate ignora subpasta de --out sem o prefixo parada-retomada- e informa custo zero em pasta sem transcrições (achados 2 e 3, aceitos)
- (executor) fora do escopo (T3): rereadMeasure gasta as cinco tentativas em recusa determinística; a medida antecipada deixa o worktree _integracao quando o alvo é o integrationBranch sem allowIntegrationBranch (achados 4 e 5)
- (executor) E53: o preflight-early do E49 segue sem medida paga; os limites da base não cobrem alvo explícito nem retomada por resumeArgs (DEC-042)
- (executor) #8: a medida antecipada não liga com releaseBranch só no roadmap.config.json, mas o resumeArgs leva targetBranch e liga na retomada; decidir passar o alvo ou documentar (mexe na DEC-018; candidato novo)
<!-- /roadmap:pending -->
<!-- roadmap:inflight -->
| Branch | Tipo | Nota |
|---|---|---|
| release/pos-2.6.0 | viva | branch de release no worktree D:/projects/claude-play-wt/pos-2-6-0 (DEC-020) |
| plan/pos-2-6-0-E44 | viva | integrado em release/pos-2.6.0 (5fcf32a); branch e worktree pos-2-6-0-E44 ainda existem |
| plan/pos-2-6-0-E42 | viva | integrado em release/pos-2.6.0 (b31ba00); branch e worktree pos-2-6-0-E42 ainda existem |
| plan/pos-2-6-0-E50 | viva | integrado em release/pos-2.6.0 (857624a); branch e worktree pos-2-6-0-E50 ainda existem |
| plan/pos-2-6-0-E51 | viva | integrado em release/pos-2.6.0 (4329c5e); branch e worktree pos-2-6-0-E51 ainda existem |
| plan/pos-2-6-0-E43 | viva | integrado em release/pos-2.6.0 (18b8e18); branch e worktree pos-2-6-0-E43 ainda existem |
| plan/pos-2-6-0-E52 | viva | integrado em release/pos-2.6.0 (9062783); branch e worktree pos-2-6-0-E52 ainda existem |
| plan/pos-2-6-0-E45 | viva | integrado em release/pos-2.6.0 (8b559c8); branch e worktree pos-2-6-0-E45 ainda existem |
| plan/pos-2-6-0-E46 | viva | integrado em release/pos-2.6.0 (26cfb3c); branch e worktree pos-2-6-0-E46 ainda existem |
| plan/pos-2-6-0-E47 | viva | integrado em release/pos-2.6.0 (37294bd); branch e worktree pos-2-6-0-E47 ainda existem |
| plan/pos-2-6-0-E48 | viva | integrado em release/pos-2.6.0 (9b6f08a); branch e worktree pos-2-6-0-E48 ainda existem |
| plan/pos-2-6-0-E49 | viva | integrado em release/pos-2.6.0 (44da934); branch e worktree pos-2-6-0-E49 ainda existem |
| plan/pos-2-6-0-E53 | viva | lote-gate integrado em release/pos-2.6.0 (d4ac4ee); branch e worktree pos-2-6-0-E53 ainda existem |
| volta/productivity-tools-2.7.1 | viva | branch de volta da 2.7.0 (a11f369; conteúdo da 2.6.0) |
| volta/marketplace-tools-1.4.1 | viva | branch de volta da 1.4.0 (8b9cab3; conteúdo da 1.3.0) |
<!-- /roadmap:inflight -->
<!-- roadmap:releases -->
| Pacote | Entregáveis | Estado | SHA carimbado | Data | Ambiente |
|---|---|---|---|---|---|
| productivity-tools 2.7.0 (tag `productivity-tools--v2.7.0`) | E42 E43 E44 E45 E46 E47 E48 E49 E50 E51 E52 E53 E54 | publicado; E53 medido (DEC-043, US$ 15,23/18); exceção R1 (DEC-044); cache 2.7.0 conferido | `fb25469` | 2026-11-28 | marketplace claude-play (GitHub) |
| marketplace-tools 1.4.0 (tag `marketplace-tools--v1.4.0`) | E50 E54 | publicado; D2a (#29, DEC-013, DEC-024); cache 1.4.0 conferido em config descartável | `fb25469` | 2026-11-28 | marketplace claude-play (GitHub) |
<!-- /roadmap:releases -->
