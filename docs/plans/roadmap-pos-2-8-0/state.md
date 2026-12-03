Estratégia v1.5 -- 2026-12-03

<!-- roadmap:now -->
1. Revisar o fim das fases A e B (estratégia v1.6) e a folga do roadmap-release.js para a série das fases C e D. Runs: delegado (opus). Approves: delegado. Depends on: -.
2. Abrir a fase C pelo E86. Runs: executor. Approves: delegado. Depends on: item 1.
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
| E98 | publicado | `e98-release`, `7284f08`, `8edbac1` | - |
| E99 | nao-iniciado | - | - |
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
- (executor) commit-step.mjs: nome de arquivo vira pathspec mágico do git (usar --literal-pathspecs); teste do AC1 conta por rótulo e não por fase (revisão do E72)
- (executor) E83: coordinator.js em 88794 caracteres LF, flow.test.mjs limita a 90000; subir o limite pede decisão registrada
- (executor) E73: terceira perda de revisão junto de defeito no mesmo lote reimplementa o passo do zero (revisão do E73, achado 2)
- (executor) E76: regra de não reler em spec-author.md:33 e plan-author.md:35 fica ambígua para o próprio output (revisão do E75, achado 2)
- (executor) Série do .js: R_NOCOMMIT em roadmap-release.js segue sem a ordem de gravar scripts pela ferramenta de escrita (risco do card E76)
- (executor) E77: restauração do plano usa commit -m com o trailer e acusa aviso quando o corretor não commitou (revisão do E77, achado 2, risco aceito)
- (executor) agy: roadmap-release-agy.py:1452 ainda manda passar a decisão em notes na parada de tarefa (revisão do E78; fora por DEC-004)
- (executor) E83: sem regra explícita para quando o review-package.mjs falha na revisão final ou de tarefa (revisão do E79, achado 1)
- (executor) E86: com nota e tarefas commitadas, plano antigo recusado por evidence-connector para na carga com --no-spec; o caminho é corrigir o plan.md à mão (revisão do E80, achado 1)
- (executor) E87: covers saiu do hash authored e a regra de só tirar id é só texto do prompt; tarefa commitada pode ganhar covers sem ser acusada (revisão do E80, achado 2)
- (executor) E91: spec ilegível por erro de leitura para como conteudo sem repetir; progress.mjs não separa regra nova de plano editado (revisão do E80, achados 3 e 4)
- (executor) E86: block-close não tira o prefixo bloqueado por BLQ-n da nota inflight (revisão do E81, achado 8)
- (executor) E86: tarefa externa BLOCKED com efeito concluído depois fica BLOCKED e some do relatório; roadmap-release.js restoreFromLog, 22 caracteres (revisão do E81, achado 9)
- (executor) E96: a varredura de 14 dias não alcança .pt-review; só o prune por prefixo a limpa (E83)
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
