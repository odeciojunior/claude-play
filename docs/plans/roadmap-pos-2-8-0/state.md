Estratégia v1.11 -- 2026-12-03

<!-- roadmap:now -->
1. E102: a medida antecipada usa o run-record baseline do mesmo commit e dos mesmos gates (DEC-070). Runs: executor. Approves: -. Depends on: -.
2. Publicar a 2.10.4 com a volta 2.10.5, depois do lote pago decidido (DEC-070). Runs: executor. Approves: delegado. Depends on: item 1.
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
| E85 | publicado | `docs/plans/roadmap-pos-2-8-0/decisions.md`, `86283a2`, `b94f026` | - |
| E86 | publicado | `docs/plans/pos-2-8-0-E86/spec.md`, `935e5fc`, `197d745`, `b94f026` | - |
| E87 | publicado | `docs/plans/pos-2-8-0-E87/spec.md`, `b2f6aef`, `8f5c73e`, `b94f026` | - |
| E88 | publicado | `docs/plans/pos-2-8-0-E88/spec.md`, `69e1c00`, `27e0fee`, `b94f026` | - |
| E89 | publicado | `docs/plans/pos-2-8-0-E89/spec.md`, `ae8de5e`, `b10de6b`, `b94f026` | - |
| E90 | publicado | `docs/plans/pos-2-8-0-E90/spec.md`, `b6e55da`, `a312978`, `b94f026` | - |
| E91 | publicado | `docs/plans/pos-2-8-0-E91/spec.md`, `98a4db6`, `e23febc`, `b94f026` | - |
| E92 | publicado | `docs/plans/pos-2-8-0-E92/spec.md`, `962f5f7`, `8cbb5c7`, `b94f026` | - |
| E93 | publicado | `docs/plans/pos-2-8-0-E93/spec.md`, `c49129a`, `3df3abf`, `b94f026` | - |
| E94 | publicado | `docs/plans/pos-2-8-0-E94/spec.md`, `4a2aa9d`, `2d64b69`, `b94f026` | - |
| E95 | publicado | `docs/plans/pos-2-8-0-E95/spec.md`, `6e4f9f3`, `d6d4517`, `b94f026` | - |
| E96 | publicado | `docs/plans/pos-2-8-0-E96/spec.md`, `5e94c96`, `8c3688b`, `b94f026` | - |
| E97 | publicado | `1ad6be4`, `b94f026` | - |
| E98 | publicado | `e98-release`, `7284f08`, `8edbac1` | - |
| E99 | publicado | `docs/plans/pos-2-8-0-E99/spec.md`, `44daa23`, `43c2272`, `b94f026` | - |
| E100 | publicado | `e100-runner`, `02eda7f`, `8edbac1` | - |
| E101 | publicado | `docs/plans/pos-2-8-0-E101/spec.md`, `docs/plans/pos-2-8-0-E101/plan.md`, `1ae978b`, `c5da5a9` | - |
| E102 | publicado | `docs/plans/pos-2-8-0-E102/spec.md`, `docs/plans/pos-2-8-0-E102/plan.md`, `3a58a24`, `e08340c` | - |
<!-- /roadmap:panel -->
<!-- roadmap:blockers -->
| ID | Bloqueio | Afeta | Desde | Desbloqueia quando |
|---|---|---|---|---|
<!-- /roadmap:blockers -->
<!-- roadmap:pending -->
- (dono) Próximo roadmap: o primeiro card divide o roadmap-release.js por workflow() numa etapa contígua, com as mesmas chamadas contadas e retomada equivalente (DEC-023, DEC-056); destrava dropStaleBound e recordCommands; a REQ-113 (peça 2 do E99) não depende dela (DEC-065)
- (dono) agy (DEC-004, DEC-057): porte de C1, C2, C3a, C3b e C4 e a quebra do .py com authorizeExternal em objeto (revisão do E92, achado 5) só com pedido direto do dono
- (dono) As fontes SRC-07 e SRC-08 ficam fora do git: worktrees não as enxergam; limpar e commitar se um card precisar delas
- (executor) Issues depois da 2.10.0: #34 (item 1) e #41 (medição paga do caminho antecipado, P02) abertas; #32 pelo agy; #16, #20, #36, #39 e #42 sem comentário (DEC-054, DEC-061)
- (executor) tools/gate: matar o processo no container no Ctrl+C; Docker caindo deve sair 2; caminho com vírgula no --mount (revisão do E100, achados 1 a 3)
- (executor) E73: terceira perda de revisão junto de defeito no mesmo lote reimplementa o passo do zero (revisão do E73, achado 2)
- (executor) Depois da divisão do .js (DEC-041): plano antigo recusado por evidence-connector para na carga com --no-spec; spec ilegível para como conteúdo; progress.mjs não separa regra nova de plano editado (E80, achados 1, 3 e 4); covers de tarefa commitada ganha id sem acusação (E87)
- (executor) check-roadmap.test.mjs r2-3 (parsing linear) tem limite de 1000 ms e falhou sob carga no pré-merge do E86
- (executor) E86: o prep por gatesKey vale para todos os alvos e não é gravado de forma atômica (achado 6; o outPath no run.json saiu no E101)
- (executor) E92: o consumo do item # vive só em memória e uma leitura errada pode relançar; textos depois de not applicable, stopForPerson (autorização que continua válida) e BLOCKED sem a saída ran and failed (preocupações do E92; cobre o achado 4 da revisão do E87)
- (executor) E87: plano em andamento com tarefa commitada recusada por test-first-no-test só sai editando o plan.md à mão, e nenhum doNow diz isso (revisão do E87, achado 3)
- (executor) E88: a regra do trailer barra texto livre, mas aceita uma instrução no formato de trailer; uma lista de tokens permitidos fecharia (revisão do E88)
- (executor) E89: o delta-fix roda sem a linha CAPTURE e o braço final-fix-atual de tools/measure também não a tem; recopiar antes de medir essa etapa (revisão do E89, achados 1 e 3)
- (executor) E90: id de DEC na nota desliga a parada antes do final-fix e resposta sem id continua parando; regressão com outra redação escapa e byId com id reaproveitado acusa falsa (achado 5); --act em DEC pendente não atualiza o item de ratificação já gravado
- (executor) E91: o concern name: pode cortar o resumo do BLOCKED em 400 caracteres e falhas de gravação do log repetem a ação docs (revisão do E91, achados 3 e 4)
- (executor) Depois da divisão do .js (DEC-050): dropStaleBound mantém item # antigo, sem autorizar; o teste do consumo não prova o limite à tarefa (E92); recordCommands falha com texto igual a nome de opção (E93, achado 4)
- (executor) E95: drop-pending, supersede, reject e ratify deixam órfã uma continuação sem recuo na lista pending, e now sem --json não imprime a lista anterior (revisão do E95)
- (executor) E97: o reuso pós-merge leva caminhos de log já apagados e prepRun não tem o limite CMD_CAP (revisão final do E97, achados 2 e 3)
- (executor) E101: limites aceitos na nota 2.10.2: pasta trocada por link entre conferência e remoção, corte com [...] literal e ruling na janela entre os cortes ainda repete
- (executor) E102: apagar o prep só força nova medida com alvo explícito; sem ele, o run.json de um par ainda pode ser reaproveitado (revisão final, delta; já valia desde a 2.9.0)
<!-- /roadmap:pending -->
<!-- roadmap:inflight -->
| Branch | Tipo | Nota |
|---|---|---|
| volta/productivity-tools-2.9.1 | viva | No remoto; volta da 2.9.0: conteúdo da 2.8.0 numerado 2.9.1 |
| volta/productivity-tools-2.10.1 | viva | No remoto; volta da 2.10.0: conteúdo de 8edbac1 (2.9.0) numerado 2.10.1, G1 verde em 39c3544 |
| release/pos-2.8.0 | viva | Só local (DEC-053); 2.9.0 de 8edbac1, 2.10.0 de b94f026 e 2.10.2 de c5da5a9; igual a main depois do envio da v1.10 (DEC-066); apagar ao abrir o próximo roadmap |
| volta/productivity-tools-2.10.3 | viva | No remoto; volta da 2.10.2: conteúdo de 42ccd19 (2.10.0) numerado 2.10.3, G1 verde em bd882ad |
| volta/productivity-tools-2.10.5 | viva | No remoto; volta da 2.10.4: conteúdo de ea3289f (2.10.2) numerado 2.10.5, G1 verde em 5a88172 |
<!-- /roadmap:inflight -->
<!-- roadmap:releases -->
| Pacote | Entregáveis | Estado | SHA carimbado | Data | Ambiente |
|---|---|---|---|---|---|
| productivity-tools 2.9.0 (tag `productivity-tools--v2.9.0`) | E71 E72 E73 E74 E75 E76 E77 E78 E79 E80 E81 E82 E83 E84 E98 E100 | publicado; sem lote pago (DEC-039); cache 2.9.0 conferido; volta `93f184b` | `8edbac1` | 2026-12-03 | marketplace claude-play (GitHub) |
| productivity-tools 2.10.0 (tag `productivity-tools--v2.10.0`) | E85 E86 E87 E88 E89 E90 E91 E92 E93 E94 E95 E96 E97 E99 | publicado; sem lote pago (DEC-060); cache 2.10.0 conferido; volta `39c3544` | `b94f026` | 2026-12-03 | marketplace claude-play (GitHub) |
| productivity-tools 2.10.2 (tag `productivity-tools--v2.10.2`) | E101 | publicado; sem lote pago (DEC-064); cache 2.10.2 conferido; volta `bd882ad` | `c5da5a9` | 2026-12-03 | marketplace claude-play (GitHub) |
| productivity-tools 2.10.4 (tag `productivity-tools--v2.10.4`) | E102 | publicado; sem lote pago (DEC-071); cache 2.10.4 conferido; volta `5a88172` | `e08340c` | 2026-12-03 | marketplace claude-play (GitHub) |
<!-- /roadmap:releases -->
<!-- roadmap:donot -->
- Não dividir nem extrair o roadmap-release.js neste roadmap (DEC-023)
- Não portar ao agy nem rodar o CLI agy sem pedido do dono (DEC-004)
<!-- /roadmap:donot -->
