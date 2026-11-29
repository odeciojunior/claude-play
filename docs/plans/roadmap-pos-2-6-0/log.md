# Log

<!-- roadmap:log -->
| Data | Entregável | O que aconteceu | Evidência |
|---|---|---|---|
| 2026-11-29 | - | branches integrados removidos (release/pos-2.6.0, release/pos-2.3.0 e plan/pos-2-6-0-E42 a E53) com seus worktrees | `state.md` |
| 2026-11-28 | - | strategy v1.4: absorbs DEC-039 a DEC-044, ratifica DEC-038 e fecha o roadmap pós-2.6.0 | `docs/plans/2026-11-25-roadmap-pos-2-6-0.md` |
| 2026-11-28 | E45 | DEC-038 ratificada pelo dono | `decisions.md` |
| 2026-11-28 | E54 | 23 issues fechadas (#1-#12, #14, #17-#19, #21-#23, #25, #26, #28, #29); #13/#15/#16/#20 abertas fora do escopo | `https://github.com/odeciojunior/claude-play/issues` |
| 2026-11-28 | E53 | issue #25 comentada (DEC-043) e fechada (productivity-tools--v2.7.0) | `https://github.com/odeciojunior/claude-play/issues/25` |
| 2026-11-28 | E52 | issues #9 #11 #12 #14 comentadas e fechadas (productivity-tools--v2.7.0) | `https://github.com/odeciojunior/claude-play/issues/9` |
| 2026-11-28 | E51 | issues #21 #22 #23 #26 comentadas (em main) e fechadas | `https://github.com/odeciojunior/claude-play/issues/21` |
| 2026-11-28 | E50 | issues #10 (productivity-tools--v2.7.0) e #29 (marketplace-tools--v1.4.0) fechadas | `https://github.com/odeciojunior/claude-play/issues/29` |
| 2026-11-28 | E49 | issue #8 comentada (DEC-018, DEC-042) e fechada (productivity-tools--v2.7.0) | `https://github.com/odeciojunior/claude-play/issues/8` |
| 2026-11-28 | E48 | issue #28 comentada e fechada (productivity-tools--v2.7.0) | `https://github.com/odeciojunior/claude-play/issues/28` |
| 2026-11-28 | E47 | issue #17 comentada e fechada (productivity-tools--v2.7.0) | `https://github.com/odeciojunior/claude-play/issues/17` |
| 2026-11-28 | E46 | issues #1 #18 #19 comentadas e fechadas (productivity-tools--v2.7.0) | `https://github.com/odeciojunior/claude-play/issues/1` |
| 2026-11-28 | E45 | issues #4 #5 #7 comentadas e fechadas (productivity-tools--v2.7.0) | `https://github.com/odeciojunior/claude-play/issues/4` |
| 2026-11-28 | E43 | issue #3 comentada e fechada (productivity-tools--v2.7.0) | `https://github.com/odeciojunior/claude-play/issues/3` |
| 2026-11-28 | E42 | issues #2 #6 comentadas e fechadas (productivity-tools--v2.7.0) | `https://github.com/odeciojunior/claude-play/issues/2` |
| 2026-11-28 | E54 | E54 criteria compared: AC1 e AC2 atendidos | `docs/reports/2026-11-28-E54-roteiro-publicacao.md` |
| 2026-11-28 | E54 | productivity-tools 2.7.0 (tag productivity-tools--v2.7.0 e456b8b) e marketplace-tools 1.4.0 (tag marketplace-tools--v1.4.0 5446ce8) publicados em main (fb25469); cache 2.7.0 e 1.4.0 conferido | `fb25469` |
| 2026-11-28 | E42, E43, E44, E45, E46, E47, E48, E49, E50, E51, E52, E53 | E42, E43, E44, E45, E46, E47, E48, E49, E50, E51, E52, E53 integrada(s) em main via release/pos-2.6.0 | `fb25469` |
| 2026-11-28 | - | checker atualizado 1.7.0 -> 2.7.0 | `check-roadmap.mjs` |
| 2026-11-28 | E54 | DEC-044 recorded: exceção R1 aprovada pelo dono (check-roadmap.mjs 2.7.0, flow.test.mjs 1/1, check-roadmap.test.mjs 8/8 sem invalidar lote E53) | `decisions.md` |
| 2026-11-28 | E53 | E53 criteria compared: AC1 e AC2 atendidos; pendências de E43 (runToken), DEC-033 (vitest) e E51 (--model) fechadas | `docs/plans/pos-2-6-0-E53/spec.md` |
| 2026-11-28 | E53 | measurements.md created and E53 batch total recorded (US$ 15,23 / 18,00; 3 válidas, 1 inválida) | `docs/reports/2026-11-28-E53-linha-de-base-parada-retomada.md` |
| 2026-11-28 | E53 | DEC-043 recorded: limites definitivos da 2.7.0 (opus 5, sonnet 11, pond. s/ haiku 420, alerta haiku 52; n=3, sem antecipação DEC-042) | `decisions.md` |
| 2026-11-28 | E53 | execução 4 válida: US$ 3,88, opus 5, sonnet 11, haiku 47, pond. s/ haiku 420, 0 repetições, preflight-early 0, SHA256SUMS ok (161), DEC-039 ok (8/8); lote-gate fechar (3 válidas, 1 inválida, US$ 15,23/18) | `D:/claude-e53-out/parada-retomada-20261128-235712` |
| 2026-11-28 | E53 | DEC-041 ratificada pelo dono | `decisions.md` |
| 2026-11-28 | E53 | Agora atualizado: preparação do lote e login concluídos; segue a execução 4 | `state.md` |
| 2026-11-28 | E53 | pendência de login da config descartável retirada: as execuções 1 a 3 já rodaram | `state.md` |
| 2026-11-26 | E53 | execução 3 inválida (retomada-incompleta, 429 limite semanal): US$ 3,73 (transcrições), SHA256SUMS ok (152), DEC-039 ok (6/6); acumulado US$ 11,34/18; lote-gate pode-seguir 3.00 | `D:/claude-e53-out/parada-retomada-20261127-004948` |
| 2026-11-26 | E53 | execução 2 válida: US$ 3,78, opus 5, sonnet 11, haiku 45, pond. s/ haiku 420, 0 repetições, preflight-early 0, SHA256SUMS ok (158), DEC-039 ok (4/4) | `D:/claude-e53-out/parada-retomada-20261127-003401` |
| 2026-11-26 | E53 | execução 1 válida: US$ 3,83, opus 5, sonnet 11, haiku 46, ponderado sem haiku 420, 1 rótulo de repetição, sem sessão fora do custo; preflight-early 0; DEC-042 recorded; lançada sem as variáveis CLAUDE* e chaves do shell | `D:/claude-e53-out/parada-retomada-20261127-001415` |
| 2026-11-26 | E53 | preparação do lote sem gasto: worktree destacado no candidato e limpo; config descartável nova com superpowers 7.0.0 (bb92a77) e autoUpdate falso; claude 2.1.332; settings.json sha256 7a4ce0b8...099adb (o do E39 indisponível); lote-gate com saída vazia: pode-seguir 3.00; falta o login | `d4ac4ee` |
| 2026-11-26 | E53 | DEC-040 recorded: o dono autorizou no chat o lote pago do candidato d4ac4ee, teto US$ 18; plugins/ e tools/measure/ sem mudança entre d4ac4ee e c02bbe5; falta o login na config descartável | `decisions.md` |
| 2026-11-26 | E54 | E54 spec written (só o documento); aprovada por opus por delegação (DEC-021) com três ajustes aplicados; push, tag, main e issues só com autorização do próprio dono (ruling R7) | `a442446` |
| 2026-11-26 | E53 | DEC-039 recorded: conferência contra o E39 aceita pelo delegado, com a comparação de sessões depois de cada execução; testes do lote-gate 67 de 67 no candidato; pedido de autorização do lote feito ao dono | `d4ac4ee` |
| 2026-11-26 | E53 | revisão final T3 (opus high, rodada 1) do candidato d4ac4ee: zero bloqueantes, um importante de operação já coberto pelo plano e quatro menores aceitos; AC1 atendido; relatório docs/reports/2026-11-26-E53-revisao-final.md | `89ff92b` |
| 2026-11-26 | E53 | conferência offline contra o E39: lote-gate dá 4,3731 e 4,3386; metrics.json dá 2,9626 e 2,9756 (execuções sem transcrições); os quatro iguais aos registrados; a lacuna vai ao delegado antes do pedido de gasto | `d4ac4ee` |
| 2026-11-26 | E53 | G1 a G5 no candidato verdes: G1 é o do merge (mesma árvore d9548e3), G2 58 OK, G3 15 OK, G4 válido, G5 em dia | `d4ac4ee` |
| 2026-11-26 | E53 | candidato d4ac4ee1b1201a8232f7df135f47c5e532bc3892; E42 a E52 na-branch, E47, E48 e E49 integrados; esperado pelo E49: preflight-early na parada e na retomada, sonnet cerca de 2 maior, ponderado cerca de 40 maior; E47 e E48 sem efeito no sandbox | `d4ac4ee` |
| 2026-11-26 | E53 | lote-gate integrado em release/pos-2.6.0; G1 na árvore do merge: exit 0, tests 2826, pass 2824, fail 0, skipped 2 | `d4ac4ee` |
| 2026-11-26 | E53 | plano do E53 escrito (plan-tool check: 0 erros) e aprovado por opus por delegação (DEC-021) com três ajustes; a Tarefa 2, paga, é pulada no coordinator e não está autorizada | `8b3536e` |
| 2026-11-26 | E49 | E49 criteria compared: none changed | `docs/plans/pos-2-6-0-E49/spec.md` |
| 2026-11-26 | E49 | E49 merged into release/pos-2.6.0; G1 na árvore do merge: exit 0, tests 2759, pass 2757, fail 0, skipped 2; paridade agy: pendente #13 | `44da934` |
| 2026-11-26 | E49 | plano do E49 escrito (plan-tool check: 0 erros) e aprovado por opus por delegação (DEC-021) com dois ajustes aplicados pelo autor | `f0e1fac` |
| 2026-11-26 | E48 | E48 criteria compared: none changed | `docs/plans/pos-2-6-0-E48/spec.md` |
| 2026-11-26 | E48 | E48 merged into release/pos-2.6.0; G1 na árvore do merge: exit 0, tests 2740, pass 2738, fail 0, skipped 2; paridade agy: pendente #13 | `9b6f08a` |
| 2026-11-26 | E48 | plano do E48 escrito (plan-tool check: 0 erros) e aprovado por opus por delegação (DEC-021) com dois ajustes aplicados pelo autor | `a3465b7` |
| 2026-11-26 | E47 | E47 criteria compared: none changed | `docs/plans/pos-2-6-0-E47/spec.md` |
| 2026-11-26 | E47 | E47 merged into release/pos-2.6.0; G1 na árvore do merge: exit 0, tests 2736, pass 2734, fail 0, skipped 2; inclui agy e run-batch, que valem pela conferência de antes do merge (código igual ao da branch); paridade agy: pendente #13 | `37294bd` |
| 2026-11-26 | E53 | E53 spec written; aprovada por opus por delegação (DEC-021) com doze ajustes aplicados pelo autor; a aprovação não autoriza o gasto do lote | `57ea4ca` |
| 2026-11-26 | E47 | plano do E47 escrito (plan-tool check: 0 erros) e aprovado por opus por delegação (DEC-021) com dois ajustes aplicados pelo autor | `51887b1` |
| 2026-11-26 | E46 | E46 criteria compared: none changed | `docs/plans/pos-2-6-0-E46/spec.md` |
| 2026-11-26 | E46 | E46 merged into release/pos-2.6.0; G1 na árvore do merge: exit 0, tests 2713, pass 2711, fail 0, skipped 2; claude plugin validate válido; paridade agy: pendente #13 | `26cfb3c` |
| 2026-11-26 | - | strategy v1.3: absorbs DEC-036, DEC-038; aprovada por opus por delegação (DEC-021, DEC-029) com quatro ajustes aplicados | `docs/plans/2026-11-25-roadmap-pos-2-6-0.md` |
| 2026-11-26 | E45 | E45 criteria compared: critério 3 revisto pela v1.3 (DEC-038 e ruling R7 da spec); a spec fica sem edição | `docs/plans/pos-2-6-0-E45/spec.md` |
| 2026-11-26 | E45 | E45 merged into release/pos-2.6.0; G1 na árvore do merge: exit 0, tests 2704, pass 2702, fail 0, skipped 2; claude plugin validate válido | `8b559c8` |
| 2026-11-26 | E45 | confirmação headless: LOADED_BY_NAME=cache (sessão 5fbf13cf); registrada como DEC-038, porque o id DEC-035 proposto em confirmacao.md já estava ocupado | `docs/plans/pos-2-6-0-E45/confirmacao.md` |
| 2026-11-26 | E45 | DEC-037 recorded: gate da onda 2 falhou só no teste de processos with its subtree (ocorrência 1 de 3; isolado passou 6 de 6, arquivo fora do diff); gate relançado por unblock | `1b22814` |
| 2026-11-26 | E49 | E49 spec written; aprovada por opus por delegação (DEC-021) com quatro ajustes aplicados pelo autor | `b43f5bd` |
| 2026-11-26 | E48 | E48 spec written; aprovada com dois ajustes por opus por delegação (DEC-021) | `92b224f` |
| 2026-11-26 | E45 | DEC-036 recorded: gate de onda sem três arquivos lentos; E45 relançado com a autorização do dono | `decisions.md` |
| 2026-11-26 | E45 | o dono autorizou na conversa o item plan:T1@cda5b9f6 (sessão headless paga); pendência removida | `docs/plans/pos-2-6-0-E45/plan.md` |
| 2026-11-26 | E46 | DEC-035 recorded: coordinator parou na Tarefa 1; guarda das variantes legadas ajustada no teste, fora dos arquivos da tarefa | `d028632` |
| 2026-11-26 | E46 | correção: a linha anterior de execução do E46 citou por engano a branch do E52; a branch do E46 é plan/pos-2-6-0-E46 | `plan/pos-2-6-0-E46` |
| 2026-11-26 | E46 | E46 execution started (plan-coordinator) | `plan/pos-2-6-0-E52` |
| 2026-11-26 | E47 | E47 spec written; aprovada com seis ajustes por opus por delegação (DEC-021) | `53f28be` |
| 2026-11-26 | E52 | E52 criteria compared: none changed | `docs/plans/pos-2-6-0-E52/spec.md` |
| 2026-11-26 | E52 | E52 merged into release/pos-2.6.0; G1 na árvore do merge: exit 0, tests 2680, pass 2678, fail 0, skipped 2; G2 58 OK; G4 válido | `9062783` |
| 2026-11-26 | E52 | E52 fechada pelo estado do coordinator: plano concluído e portão final aprovado | `docs/plans/pos-2-6-0-E52/progress.json`, `0d737f0838c8d85d0a6934fe77786d27eff36277`, `0b072ac1b7c3745226255bebdfd8951e93ba165e`, `9f62dff3289a66a6ad71812ee462395a89afd3fc` |
| 2026-11-26 | E52 | AC3: wsl-health-check pela variante pwsh (pwsh 7.6.10, WSL ubuntu) saiu com exit 0; HEALTH SUMMARY presente | `9f62dff` |
| 2026-11-26 | E46 | E46 plan written; aprovado com dois ajustes por opus por delegação (DEC-021) | `docs/plans/pos-2-6-0-E46/plan.md` |
| 2026-11-26 | E52 | E52 execution started (plan-coordinator) | `plan/pos-2-6-0-E52` |
| 2026-11-26 | E43 | E43 criteria compared: none changed | `docs/plans/pos-2-6-0-E43/spec.md` |
| 2026-11-26 | E43 | E43 merged into release/pos-2.6.0; G1 na árvore do merge: exit 0, tests 2670, pass 2668, fail 0, skipped 2; G2 58 OK; G4 válido; G5 em dia; roadmap-release.js 269471 LF | `18b8e18` |
| 2026-11-26 | E43 | E43 fechada pelo estado do coordinator: plano concluído e portão final aprovado | `docs/plans/pos-2-6-0-E43/progress.json`, `c55df7cf21127d85f94fdaec7134750489731d08`, `5525bf64ac5fbdcc388eb51c50a112c9ea0f6ed7` |
| 2026-11-26 | E46 | E46 spec written; aprovada com seis ajustes por opus por delegação (DEC-021) | `16a1d81` |
| 2026-11-26 | E43 | E43 execution started (plan-coordinator) | `plan/pos-2-6-0-E43` |
| 2026-11-26 | E51 | E51 criteria compared: none changed | `docs/plans/pos-2-6-0-E51/spec.md` |
| 2026-11-26 | E51 | E51 merged into release/pos-2.6.0; G1 na árvore do merge: exit 0, tests 2660, pass 2658, fail 0, skipped 2; claude plugin validate válido | `4329c5e` |
| 2026-11-26 | E51 | E51 fechada pelo estado do coordinator: plano concluído e portão final aprovado; commits no progress.json | `docs/plans/pos-2-6-0-E51/progress.json` |
| 2026-11-26 | E51 | DEC-034 recorded: gate da onda 4 falhou na guarda do manifest legado; correção estreita no teste | `f74efd4` |
| 2026-11-25 | E52 | E52 plan written; aprovado com quatro ajustes por opus por delegação (DEC-021) | `docs/plans/pos-2-6-0-E52/plan.md` |
| 2026-11-25 | E52 | E52 spec written; aprovada com seis ajustes por opus por delegação (DEC-021) | `97db7d7` |
| 2026-11-25 | E43 | E43 plan written; aprovado com três ajustes por opus por delegação (DEC-021) | `docs/plans/pos-2-6-0-E43/plan.md` |
| 2026-11-25 | E50 | E50 criteria compared: none changed | `docs/plans/pos-2-6-0-E50/spec.md` |
| 2026-11-25 | E50 | E50 merged into release/pos-2.6.0; G1 na árvore do merge: exit 0, tests 2636, pass 2634, fail 0, skipped 2; G2 58 OK; G3 15 OK; G4 válido | `857624a` |
| 2026-11-25 | E50 | E50 fechada pelo estado do coordinator: plano concluído e portão final aprovado | `docs/plans/pos-2-6-0-E50/progress.json`, `e05e78dca19aab0fc5b70abfb4e02ec047110065`, `6b0814f435f24979765c548d774d1af76af29881` |
| 2026-11-25 | E43 | DEC-033 recorded: total do vitest no gateFromCapture fora do E43 e deste roadmap; spec escrita saiu de Agora | `decisions.md` |
| 2026-11-25 | E50 | E50 execution started (plan-coordinator); plano ajustado para worktree próprio e piso do G1 2630/2628 | `02d3ec6` |
| 2026-11-25 | E43 | E43 spec written; aprovada com dois ajustes por opus por delegação (DEC-021) | `45f08d5` |
| 2026-11-25 | E43 | spec do E43 incluída em Agora, a pedido do dono | `docs/plans/roadmap-pos-2-6-0/state.md` |
| 2026-11-25 | - | tracker atualizado depois do E42: próximos passos de E43, E50 e E52 sem a espera pelas dependências | `b31ba00` |
| 2026-11-25 | E42 | E42 executado em plan/pos-2-6-0-E42, a pedido do dono; plano ajustado antes da execução (worktree e piso do G1 2625/2623) | `5a558e3` |
| 2026-11-25 | E42 | F1 da revisão final (commits T2-T4 sem a linha de paridade agy) tratado na mensagem do merge, sem reescrever os SHAs | `b31ba00` |
| 2026-11-25 | E42 | E42 merged into release/pos-2.6.0; G1 em dbc59e0 (árvore igual à do merge): exit 0, tests 2630, pass 2628, fail 0, skipped 2; lint productivity-tools 57 OK | `b31ba00` |
| 2026-11-25 | E42 | DEC-032 recorded: medida diz onde ler a saída com --brief; paridade agy: pendente #13 | `b7f0dc9` |
| 2026-11-25 | E42 | E42 criteria compared: none changed; o AC2 é provado também por gates.test.mjs (F2 da revisão final) | `docs/plans/pos-2-6-0-E42/spec.md` |
| 2026-11-25 | E42 | E42 fechada pelo estado do coordinator: plano concluído e portão final aprovado | `docs/plans/pos-2-6-0-E42/progress.json`, `38651fb3c74d84d65aa97fde1e5713e54f68bb9f`, `5a48b37e21ec8620603cc5431dbb53041dfb68bc`, `f0119227f102952b3d3aa2502f0e2910be247560`, `13fa3a2e7559e68f98965bc6ad3944d430dbb1fe` |
| 2026-11-25 | E44 | F1 da revisão final tratado no merge com mensagem no padrão, sem reescrever os SHAs; pendência removida | `5fcf32a` |
| 2026-11-25 | - | estratégia v1.2: questão aberta do E44 respondida e a do E51 anotada; aprovada por opus por delegação | `docs/plans/2026-11-25-roadmap-pos-2-6-0.md` |
| 2026-11-25 | E44 | DEC-030 ratificada com emenda (DEC-031) por opus por delegação | `decisions.md` |
| 2026-11-25 | E44 | E44 merged into release/pos-2.6.0; G1 no merge: exit 0, tests 2625, pass 2623, fail 0, skipped 2; lint productivity-tools 57 OK | `5fcf32a` |
| 2026-11-25 | E44 | DEC-030 recorded (pending ratification) | `decisions.md` |
| 2026-11-25 | E44 | E44 criteria compared: none changed; branch plan/pos-2-6-0-E44 em voo | `docs/plans/pos-2-6-0-E44/spec.md` |
| 2026-11-25 | E44 | E44 fechada pelo estado do coordinator: plano concluído e portão final aprovado | `docs/plans/pos-2-6-0-E44/progress.json`, `354392a8dac1cebc1ab5cfefdc4ca0d6bef844c4`, `b88669e2e49cd1d623d6bccc86d24eafb78708e1` |
| 2026-11-25 | - | DEC-027 a DEC-029 registradas (tarefa de 5 arquivos do E42; ordem de merge; revisão da estratégia no desfecho cache do E45) | `decisions.md` |
| 2026-11-25 | - | planos de E42, E44, E45, E50 e E51 escritos (plan-tool check: 0 erros; aviso task-too-wide no E42) e aprovados por opus por delegação, com ajustes em E42, E45 e E50 | `docs/plans/pos-2-6-0-E42/plan.md` |
| 2026-11-25 | - | release/pos-2.6.0 em voo; pendência de comentar #13 #15 #16 #20 removida (feita; ficou no commit 1ee2fa7 por falha da edição); pendência do vitest no E43 aberta | `state.md` |
| 2026-11-25 | - | DEC-022 a DEC-026 registradas (contrato do E44 e do E50; gasto e credencial da confirmação do E45) | `decisions.md` |
| 2026-11-25 | - | specs de E42, E44, E45, E50 e E51 escritas e aprovadas por opus por delegação (E45 com 2 ajustes); G1 de base: exit 0, tests 2616, pass 2614, skipped 2 | `docs/plans/pos-2-6-0-E42/spec.md` |
| 2026-11-25 | - | estratégia v1.1: absorve DEC-020 e DEC-021 (delegação a opus), aprovada pelo dono | `docs/plans/2026-11-25-roadmap-pos-2-6-0.md` |
| 2026-11-25 | - | #24 fechada como not planned (DEC-014); adiamento comentado em #13, #15, #16 e #20 | `https://github.com/odeciojunior/claude-play/issues/24` |
| 2026-11-25 | - | DEC-020 e DEC-021 registradas (DEC-002 substituída); release/pos-2.6.0 criado em 82de357 no worktree | `decisions.md` |
| 2026-11-25 | - | Roadmap criado | `../2026-11-25-roadmap-pos-2-6-0.md` |
<!-- /roadmap:log -->
