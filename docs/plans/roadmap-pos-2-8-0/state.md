Estratégia v1.5 -- 2026-12-03

<!-- roadmap:now -->
1. Publicar o E84 com a autorização do dono para main, tag e push. Runs: executor. Approves: dono. Depends on: -.
2. Comentar a issue #32 com a autorização do dono. Runs: executor. Approves: dono. Depends on: item 1.
3. Conferir o cache do plugin e fechar o E84 no tracker. Runs: executor. Approves: delegado. Depends on: item 1.
4. Abrir a fase C pelo E86, depois do E84 publicado. Runs: executor. Approves: delegado. Depends on: item 3.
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
| E77 | na-branch | `docs/plans/pos-2-8-0-E77/spec.md`, `e77-congelamento`, `f025e57` | Em release/pos-2.8.0; vai para main com o release |
| E78 | na-branch | `docs/plans/pos-2-8-0-E78/spec.md`, `c0bfe3c` | Em release/pos-2.8.0; vai para main com o release |
| E79 | na-branch | `docs/plans/pos-2-8-0-E79/spec.md`, `57e017a` | Em release/pos-2.8.0; vai para main com o release |
| E80 | na-branch | `docs/plans/pos-2-8-0-E80/spec.md`, `3705c9d` | Em release/pos-2.8.0; vai para main com o release |
| E81 | na-branch | `docs/plans/pos-2-8-0-E81/spec.md`, `d7c8121` | Em release/pos-2.8.0; vai para main com o release |
| E82 | na-branch | `docs/plans/pos-2-8-0-E82/spec.md`, `7f4f22e` | Em release/pos-2.8.0; vai para main com o release |
| E83 | na-branch | `docs/plans/pos-2-8-0-E83/spec.md`, `e5bd902` | Em release/pos-2.8.0; vai para main com o release |
| E84 | executando | `release/pos-2.8.0`, `80cd65d` | Pedir ao dono a autorização para main, tag, push e o comentário na #32 |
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
| release/pos-2.8.0 | viva | Branch de release, criado de 33f4f58 (main); alvo do roadmap-release; sem push |
| volta/productivity-tools-2.9.1 | viva | Volta da 2.9.0: conteúdo da 2.8.0 numerado 2.9.1, de 33f4f58; sem push |
<!-- /roadmap:inflight -->
<!-- roadmap:donot -->
- Não dividir nem extrair o roadmap-release.js neste roadmap (DEC-023)
- Não portar ao agy nem rodar o CLI agy sem pedido do dono (DEC-004)
- Não começar card das fases C e D antes do E84 publicado (DEC-008)
<!-- /roadmap:donot -->
