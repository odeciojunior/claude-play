Estratégia v1.7 -- 2026-12-03

<!-- roadmap:now -->
1. E97: fixar o candidato 2.10.0 e a volta 2.10.1, G1 no Windows e G2 a G6, revisão final da branch, varredura e decisão do lote (DEC-052, DEC-055). Runs: executor. Approves: delegado. Depends on: -.
<!-- /roadmap:now -->
<!-- roadmap:panel -->
| Entregável | Status | Evidência | Próximo passo |
|---|---|---|---|
| E71 | publicado | `docs/plans/pos-2-8-0-E71/spec.md`, `573cff7`, `8edbac1` | - |
| E72 | publicado | `docs/plans/pos-2-8-0-E72/spec.md`, `cc2727d`, `8edbac1` | - |
| E73 | publicado | `docs/plans/pos-2-8-0-E73/spec.md`, `f0a704b`, `8edbac1` | - |
| E74 | publicado | `e74-pre-merge`, `d9bded9`, `8edbac1` | - |
| E75 | publicado | `docs/plans/pos-2-8-0-E75/spec.md`, `2c1a92a`, `8edbac1` | - |
| E76 | publicado | `docs/plans/pos-2-8-0-E76/spec.md`, `04d9ffe`, `8edbac1` | - |
| E77 | publicado | `docs/plans/pos-2-8-0-E77/spec.md`, `e77-congelamento`, `f025e57`, `8edbac1` | - |
| E78 | publicado | `docs/plans/pos-2-8-0-E78/spec.md`, `c0bfe3c`, `8edbac1` | - |
| E79 | publicado | `docs/plans/pos-2-8-0-E79/spec.md`, `57e017a`, `8edbac1` | - |
| E80 | publicado | `docs/plans/pos-2-8-0-E80/spec.md`, `3705c9d`, `8edbac1` | - |
| E81 | publicado | `docs/plans/pos-2-8-0-E81/spec.md`, `d7c8121`, `8edbac1` | - |
| E82 | publicado | `docs/plans/pos-2-8-0-E82/spec.md`, `7f4f22e`, `8edbac1` | - |
| E83 | publicado | `docs/plans/pos-2-8-0-E83/spec.md`, `e5bd902`, `8edbac1` | - |
| E84 | publicado | `release/pos-2.8.0`, `80cd65d`, `8edbac1` | - |
| E85 | integrado | `docs/plans/roadmap-pos-2-8-0/decisions.md`, `86283a2` | - |
| E86 | na-branch | `docs/plans/pos-2-8-0-E86/spec.md`, `935e5fc`, `197d745` | Em release/pos-2.8.0; vai para main com o release |
| E87 | na-branch | `docs/plans/pos-2-8-0-E87/spec.md`, `b2f6aef`, `8f5c73e` | Em release/pos-2.8.0; vai para main com o release |
| E88 | na-branch | `docs/plans/pos-2-8-0-E88/spec.md`, `69e1c00`, `27e0fee` | Em release/pos-2.8.0; vai para main com o release |
| E89 | na-branch | `docs/plans/pos-2-8-0-E89/spec.md`, `ae8de5e`, `b10de6b` | Em release/pos-2.8.0; vai para main com o release |
| E90 | na-branch | `docs/plans/pos-2-8-0-E90/spec.md`, `b6e55da`, `a312978` | Em release/pos-2.8.0; vai para main com o release |
| E91 | na-branch | `docs/plans/pos-2-8-0-E91/spec.md`, `98a4db6`, `e23febc` | Em release/pos-2.8.0; vai para main com o release |
| E92 | na-branch | `docs/plans/pos-2-8-0-E92/spec.md`, `962f5f7`, `8cbb5c7` | Em release/pos-2.8.0; vai para main com o release |
| E93 | na-branch | `docs/plans/pos-2-8-0-E93/spec.md`, `c49129a`, `3df3abf` | Em release/pos-2.8.0; vai para main com o release |
| E94 | na-branch | `docs/plans/pos-2-8-0-E94/spec.md`, `4a2aa9d`, `2d64b69` | Em release/pos-2.8.0; vai para main com o release |
| E95 | na-branch | `docs/plans/pos-2-8-0-E95/spec.md`, `6e4f9f3`, `d6d4517` | Em release/pos-2.8.0; vai para main com o release |
| E96 | na-branch | `docs/plans/pos-2-8-0-E96/spec.md`, `5e94c96`, `8c3688b` | Em release/pos-2.8.0; vai para main com o release |
| E97 | executando | `1ad6be4` | Candidato 2.10.0, volta 2.10.1, revisão final e gates (DEC-052) |
| E98 | publicado | `e98-release`, `7284f08`, `8edbac1` | - |
| E99 | na-branch | `docs/plans/pos-2-8-0-E99/spec.md`, `44daa23`, `43c2272` | Em release/pos-2.8.0; vai para main com o release |
| E100 | publicado | `e100-runner`, `02eda7f`, `8edbac1` | - |
<!-- /roadmap:panel -->
<!-- roadmap:blockers -->
| ID | Bloqueio | Afeta | Desde | Desbloqueia quando |
|---|---|---|---|---|
<!-- /roadmap:blockers -->
<!-- roadmap:pending -->
- (dono) As fontes SRC-07 e SRC-08 ficam fora do git: worktrees não as enxergam; limpar e commitar se um card precisar delas
- (dono) Acoplamento agy: pedir explicitamente se quiser portar C1, C2, C3a, C3b e C4 (DEC-004)
- (executor) tools/gate: matar o processo no container no Ctrl+C; Docker caindo deve sair 2; caminho com vírgula no --mount (revisão do E100, achados 1 a 3)
- (executor) E73: terceira perda de revisão junto de defeito no mesmo lote reimplementa o passo do zero (revisão do E73, achado 2)
- (executor) Fora dos cards pela folga do .js (DEC-041): com nota e tarefas commitadas, plano antigo recusado por evidence-connector para na carga com --no-spec; corrigir o plan.md à mão (revisão do E80, achado 1)
- (executor) Fora dos cards pela folga do .js (DEC-041): spec ilegível por erro de leitura para como conteúdo sem repetir; progress.mjs não separa regra nova de plano editado (revisão do E80, achados 3 e 4)
- (executor) check-roadmap.test.mjs r2-3 (parsing linear) tem limite de 1000 ms e falhou sob carga no pré-merge do E86
- (executor) E86: o run.json commitado leva o caminho local em outPath (repositório público) e o prep por gatesKey vale para todos os alvos e não é gravado de forma atômica (achado 6)
- (executor) Fora dos cards pela folga do .js (DEC-041): covers de tarefa commitada pode ganhar id sem ser acusada (peça cortada do E87)
- (executor) E92: o consumo do item # vive só em memória e uma leitura errada pode relançar; textos depois de not applicable, stopForPerson (autorização que continua válida) e BLOCKED sem a saída ran and failed (preocupações do E92; cobre o achado 4 da revisão do E87)
- (executor) E87: plano em andamento com tarefa commitada recusada por test-first-no-test só sai editando o plan.md à mão, e nenhum doNow diz isso (revisão do E87, achado 3)
- (executor) E88: a regra do trailer barra texto livre, mas aceita uma instrução no formato de trailer; uma lista de tokens permitidos fecharia (revisão do E88)
- (executor) E89: o delta-fix roda sem a linha CAPTURE e o braço final-fix-atual de tools/measure também não a tem; recopiar antes de medir essa etapa (revisão do E89, achados 1 e 3)
- (executor) E90: id de DEC na nota desliga a parada antes do final-fix e resposta sem id continua parando; regressão com outra redação escapa e byId com id reaproveitado acusa falsa (achado 5); --act em DEC pendente não atualiza o item de ratificação já gravado
- (executor) E91: o concern name: pode cortar o resumo do BLOCKED em 400 caracteres e falhas de gravação do log repetem a ação docs (revisão do E91, achados 3 e 4)
- (dono) agy: com authorizeExternal em forma de objeto item e mark, o .py quebra ao montar a retomada; a correção no .py é porte e pede o seu pedido (DEC-004, revisão do E92, achado 5)
- (executor) Fora dos cards pela folga do .js (DEC-050): dropStaleBound mantém item # antigo, sem autorizar; o teste do consumo não prova o limite à tarefa (E92); recordCommands falha com texto igual a nome de opção (E93, achado 4)
- (executor) E95: drop-pending, supersede, reject e ratify deixam órfã uma continuação sem recuo na lista pending, e now sem --json não imprime a lista anterior (revisão do E95)
- (executor) E96: a varredura de pt-evidence segue link com statSync e apaga fora dela se alguém plantar um link no .git (DEC-059); trocar por lstat e testar com junction
- (executor) E97: o reuso pós-merge leva caminhos de log já apagados, prepRun não tem o limite CMD_CAP e ruling longa da 2.9.0 pode duplicar (revisão final, achados 2 e 3; limite na nota)
<!-- /roadmap:pending -->
<!-- roadmap:inflight -->
| Branch | Tipo | Nota |
|---|---|---|
| volta/productivity-tools-2.9.1 | viva | No remoto; volta da 2.9.0: conteúdo da 2.8.0 numerado 2.9.1 |
| release/pos-2.8.0 | viva | Branch de release; 2.9.0 publicada de 8edbac1; recebe as fases C e D |
<!-- /roadmap:inflight -->
<!-- roadmap:releases -->
| Pacote | Entregáveis | Estado | SHA carimbado | Data | Ambiente |
|---|---|---|---|---|---|
| productivity-tools 2.9.0 (tag `productivity-tools--v2.9.0`) | E71 E72 E73 E74 E75 E76 E77 E78 E79 E80 E81 E82 E83 E84 E98 E100 | publicado; sem lote pago (DEC-039); cache 2.9.0 conferido; volta `93f184b` | `8edbac1` | 2026-12-03 | marketplace claude-play (GitHub) |
<!-- /roadmap:releases -->
<!-- roadmap:donot -->
- Não dividir nem extrair o roadmap-release.js neste roadmap (DEC-023)
- Não portar ao agy nem rodar o CLI agy sem pedido do dono (DEC-004)
<!-- /roadmap:donot -->
