Estratégia v1.0 -- 2026-12-10

<!-- roadmap:now -->
1. Aguardar BLQ-1: publicação de pos-2-15-2 e abertura de release/pos-2.16.0 da main. Runs: dono. Approves: dono. Depends on: BLQ-1.
2. Depois de BLQ-1, executar a primeira onda: E159, E161 e E166. Runs: roadmap-release. Approves: dono. Depends on: BLQ-1.
<!-- /roadmap:now -->
<!-- roadmap:panel -->
| Entregável | Status | Evidência | Próximo passo |
|---|---|---|---|
| E159 | bloqueado (BLQ-1) | - | BLQ-1 |
| E160 | bloqueado (BLQ-1) | - | BLQ-1 |
| E161 | bloqueado (BLQ-1) | - | BLQ-1 |
| E162 | bloqueado (BLQ-1) | - | BLQ-1 |
| E163 | bloqueado (BLQ-1) | - | BLQ-1 |
| E164 | bloqueado (BLQ-1) | - | BLQ-1 |
| E165 | bloqueado (BLQ-1) | - | BLQ-1 |
| E166 | bloqueado (BLQ-1) | - | BLQ-1 |
<!-- /roadmap:panel -->
<!-- roadmap:blockers -->
| ID | Bloqueio | Afeta | Desde | Desbloqueia quando |
|---|---|---|---|---|
| BLQ-1 | pos-2-15-2 não publicado e release/pos-2.16.0 inexistente; E159 precisa do entregável 158 de roadmap-pos-2-15-2, E166 do entregável 148 de roadmap-pos-2-15-2, e todos da publicação inteira | E159, E160, E161, E162, E163, E164, E165, E166 | 2026-12-10 | pos-2-15-2 publicado, branch aberta; restaura E159 para nao-iniciado; restaura E160 para nao-iniciado; restaura E161 para nao-iniciado; restaura E162 para nao-iniciado; restaura E163 para nao-iniciado; restaura E164 para nao-iniciado; restaura E165 para nao-iniciado; restaura E166 para nao-iniciado |
<!-- /roadmap:blockers -->
<!-- roadmap:pending -->
- (executor) Ao abrir release/pos-2.16.0, medir coordinator.js com o comando do E161 e revalidar a premissa de 90.392.
- (executor) Na próxima entrega real, acompanhar relançamentos, idas à pessoa, rodadas de revisão final, SHAs alheios e briefs editados fora da CLI (REQ-019).
- (executor) Depois de 2 ou 3 execuções reais, levar ao opus o portão de revisão por passo de raciocínio 2 com os dados do report (DEC-008).
<!-- /roadmap:pending -->
<!-- roadmap:inflight -->
| Branch | Tipo | Nota |
|---|---|---|
<!-- /roadmap:inflight -->
<!-- roadmap:donot -->
- Não integrar E159 a E166 em release/pos-2.15.2 (DEC-007).
- Não subir o orçamento de 95.000 do coordinator.js nem o teto de 120.000 (DEC-002).
- Não rodar medição paga nem os portões G7 e G8 sem o dono em pessoa (DEC-006).
<!-- /roadmap:donot -->
