# Log

<!-- roadmap:log -->
| Data | Entregável | O que aconteceu | Evidência |
|---|---|---|---|
| 2026-12-10 | E100 | DEC-038 substituída por DEC-073 | `decisions.md` |
| 2026-12-10 | E100 | DEC-037 substituída por DEC-073 | `decisions.md` |
| 2026-12-03 | - | DEC-072 recorded: 9fc1006 e a v1.12 vão ao main por push fast-forward de e08340c, sem tag | `decisions.md` |
| 2026-12-03 | - | strategy v1.12: fecha a fase F e o roadmap; absorve DEC-070 e DEC-071; aprovada pelo delegado (opus) | `docs/plans/2026-11-30-roadmap-pos-2-8-0.md` |
| 2026-12-03 | E102 | E102 criteria compared: none changed (AC1 e AC2 pelos testes no G1 de 344 s e no G10, AC3 README, AC4 cache 2.10.4) | `e08340c` |
| 2026-12-03 | E102 | AC4: 2.10.4 publicada por push atômico de main, tag e volta (DEC-070, DEC-071); cache 2.10.4 conferido igual ao candidato, só .in_use a mais | `e08340c` |
| 2026-12-03 | E102 | Revisão final adversarial (opus, high) sem bloqueante: a base só é reaproveitada na retomada de execução interrompida; guia e nota corrigidos; tokens 157588 | `e08340c` |
| 2026-12-03 | E102 | Gates da 2.10.4 em e08340c: G1 no Windows 3363 testes, 3361 pass, 0 fail, 2 skipped, 344 s; G2 a G6 verdes; G10 3363/3355/0/8, 71 s; checker 0 erros; volta 5a88172 com G1 verde | `e08340c` |
| 2026-12-03 | E102 | pacote productivity-tools 2.10.4 (tag `productivity-tools--v2.10.4`) publicado em marketplace claude-play (GitHub) | `e08340c` |
| 2026-12-03 | E102 | AC3 conferido pelo delegado (opus): Open gaps do README cita a lacuna agy do E102, verdadeira contra roadmap-release-agy.py:848 e run-record.mjs:128-129; tokens 80233 | `plugins/productivity-tools/README.md` |
| 2026-12-03 | E102 | Tokens informados, último valor: spec 89253, plano 118641, implementação 109280 e 131325, revisão 110427; volta 2.10.5 com G1 3359/3357/0/2 em 5a88172 | `5a88172` |
| 2026-12-03 | E102 | Pré-merge verde na árvore 3ceaf5b: G2, G4, G6 e G10 (3363 testes, 0 falhas, 8 pulados); roadmap-release.js em 286255 LF (+82, teto 286293); merge reusa a medida | `3a58a24` |
| 2026-12-03 | E102 | Revisão das tarefas (sonnet): sem defeito no código; operator.md falso em dois pontos, saída do C2 e asserção do AC1, corrigidos | `4c41fea` |
| 2026-12-03 | E102 | E102 execution started: plano de 4 tarefas; spec 89253 tokens, plano 118641 tokens | `docs/plans/pos-2-8-0-E102/plan.md` |
| 2026-12-03 | E102 | E102 spec started no branch e102-base-gravada | `ea2991b` |
| 2026-12-03 | - | strategy v1.11: reabre com a fase F (E102) a pedido direto do dono (DEC-070) | `docs/plans/2026-11-30-roadmap-pos-2-8-0.md` |
| 2026-12-03 | E99 | DEC-065 substituída por DEC-070; 1 pendência retirada | `decisions.md` |
| 2026-12-03 | E99 | DEC-067 substituída por DEC-070 | `decisions.md` |
| 2026-12-03 | E99 | DEC-067 a DEC-069 recorded depois do segundo parecer do verificador: opus manteve AC3, faixa de duplicata e pendências; fable concordou nos dois primeiros; tokens 110570 e 83728 | `decisions.md` |
| 2026-12-03 | - | DEC-066 recorded: 044c250 e a v1.10 vão ao main por push fast-forward de c5da5a9, sem tag | `decisions.md` |
| 2026-12-03 | - | strategy v1.10: fecha a fase E e o roadmap; absorve DEC-063 a DEC-065; aprovada pelo delegado (opus) | `docs/plans/2026-11-30-roadmap-pos-2-8-0.md` |
| 2026-12-03 | E101 | E101 criteria compared: none changed (AC1 a AC4 pelos testes no G1 de 340 s e no G10, AC5 cache 2.10.2) | `c5da5a9` |
| 2026-12-03 | E101 | 2 pendências retiradas: (executor) E96: a varredura de pt-evidence segue link com statSync e apaga fora dela se alguém plantar um link no .git (DEC-059); trocar por lstat e testar com junction antes de nova publicação de capture.mjs; (executor) E97: o reuso pós-merge leva caminhos de log já… | `c5da5a9` |
| 2026-12-03 | E101 | AC5: 2.10.2 publicada sob a DEC-064 por push atômico de main, tag e volta; cache 2.10.2 conferido igual ao candidato, só .in_use a mais | `c5da5a9` |
| 2026-12-03 | E101 | Revisão final adversarial (opus, high) de 42ccd19..c5da5a9 sem bloqueante; diff protegido vazio; varredura limpa (só o nome da linha Claude-Session em spec e plano); tokens 178672 | `c5da5a9` |
| 2026-12-03 | E101 | Gates da 2.10.2 em c5da5a9: G1 no Windows 3359 testes, 3357 pass, 0 fail, 2 skipped, 340 s; G2 a G6 verdes; G10 3359/3351/0/8; checker 0 erros; volta bd882ad com G1 3352/3350/0/2 | `c5da5a9` |
| 2026-12-03 | E101 | pacote productivity-tools 2.10.2 (tag `productivity-tools--v2.10.2`) publicado em marketplace claude-play (GitHub) | `c5da5a9` |
| 2026-12-03 | E101 | Tokens informados, último valor: spec 81312, plano 119957, implementação 73436 e 107964, revisão 94862; delegados opus 111595 e fable 117116 | `docs/plans/pos-2-8-0-E101/plan.md` |
| 2026-12-03 | E101 | Pré-merge verde na árvore 11dc2d0: G2, G4, G6 e G10 (3359 testes, 0 falhas, 8 pulados); G5 verde; merge reusa a medida; .js, coordinator, lib e agents sem mudança | `1ae978b` |
| 2026-12-03 | E101 | Revisão por tarefa (sonnet) achou F1: prune --task-prefix apagava fora por junção em review; a exclusão do plano caiu (AC4); corrigido com teste antes | `dcdc5c4` |
| 2026-12-03 | E101 | E101 execution started: plano de 5 tarefas; spec 81312 tokens, plano 119957 tokens | `01f8fe4` |
| 2026-12-03 | E99 | DEC-065 recorded: o fable manteve o AC3 fora (sem ganho expressivo) e achou o reuso do E86 inalcançável com a medida antecipada; tokens 117116 | `decisions.md` |
| 2026-12-03 | E101 | E101 spec started no branch e101-patch | `a4645a1` |
| 2026-12-03 | - | strategy v1.9: reabre com a fase E (E101), absorve DEC-063 e DEC-064, decididas pelo delegado opus (111595 tokens) | `docs/plans/2026-11-30-roadmap-pos-2-8-0.md` |
| 2026-12-03 | E97 | E97 criteria compared: none changed (AC1 G1 326 s, AC2 DEC-060, AC3 cache 2.10.0, AC4 issues DEC-061) | `b94f026` |
| 2026-12-03 | - | strategy v1.8: fecha a fase D e o roadmap; absorve DEC-052 a DEC-061; aprovada pelo delegado (opus) | `docs/plans/2026-11-30-roadmap-pos-2-8-0.md` |
| 2026-12-03 | E97 | AC4: comentário da 2.10.0 na #15 (E94), fechada | `https://github.com/odeciojunior/claude-play/issues/15#issuecomment-7395267394` |
| 2026-12-03 | E97 | AC4: comentário da 2.10.0 na #41 (E91 e E94), aberta | `https://github.com/odeciojunior/claude-play/issues/41#issuecomment-7395266857` |
| 2026-12-03 | E97 | AC4: comentário da 2.10.0 na #38 (E95), fechada | `https://github.com/odeciojunior/claude-play/issues/38#issuecomment-7395266361` |
| 2026-12-03 | E97 | AC4: comentário da 2.10.0 na #34 (E88), aberta | `https://github.com/odeciojunior/claude-play/issues/34#issuecomment-7395265945` |
| 2026-12-03 | E97 | Volta 2.10.1 em 39c3544: G1 no Windows 3134 testes, 3132 pass, 0 fail, 2 skipped, 336 s; G2 a G6 verdes; varredura de 163 commits e 92 arquivos sem conteúdo pessoal; revisão final opus high libera b94f026 | `39c3544` |
| 2026-12-03 | E97 | AC1 e AC3: candidato b94f026 com G1 no Windows 3352 testes, 3350 pass, 0 fail, 2 skipped, 326 s; G2 58 OK, G3 15 OK, G4 a G6 verdes; push atômico; cache 2.10.0 igual ao candidato | `b94f026` |
| 2026-12-03 | E85, E86, E87, E88, E89, E90, E91, E92, E93, E94, E95, E96, E97, E99 | pacote productivity-tools 2.10.0 (tag `productivity-tools--v2.10.0`) publicado em marketplace claude-play (GitHub) | `b94f026` |
| 2026-12-03 | E97 | Revisão final opus high de 8edbac1..78dc4ab: libera com correções, sem bloqueio; duplicata de ruling com --act e textos corrigidos; tokens 272819 e 132207 | `fc95faf` |
| 2026-12-03 | E97 | E97 AC2: DEC-060 recorded, lote pago dispensado; candidato 2.10.0 em c3fd757 (container 3350 testes, 0 falhas) e volta 2.10.1 em 39c3544 | `c3fd757` |
| 2026-12-03 | E97 | E97 execution started: versão 2.10.0, nota, decisão do lote e volta 2.10.1 | `1ad6be4` |
| 2026-12-03 | E96 | branch e96-operador deleted (merged at `8c3688b`) | `8c3688b` |
| 2026-12-03 | E96 | Tokens informados por agente: spec 118570, plano 130949, implementação 301112, revisão 112271 | `docs/plans/pos-2-8-0-E96/plan.md` |
| 2026-12-03 | E96 | Pré-merge na árvore b5a84d6: G2, G4, G6 e G10 verdes (3350 testes, 0 falhas, 8 pulados, 71 s) e G5 verde; check reprovou só a integridade dos 2 t.skip; merge reusa a medida | `8c3688b` |
| 2026-12-03 | E96 | Revisão de segurança opus: nenhum bloqueio nem correção antes do merge; exceção de integridade dos 2 t.skip aceita pela DEC-059 | `decisions.md` |
| 2026-12-03 | E96 | AC4: a declaração é gravada só no diretório git comum (pt-declared-permissions.json, troca atômica), fora de .claude/ e de arquivo rastreado, como fixa a DEC-050; conferido pelo delegado (opus) | `321b37b` |
| 2026-12-03 | E96 | E96 spec e plano commitados; execução iniciada | `5e94c96` |
| 2026-12-03 | E96 | E96 spec started no branch e96-operador | `2d64b69` |
| 2026-12-03 | E94 | branch e94-referencias deleted (merged at `2d64b69`) | `2d64b69` |
| 2026-12-03 | E94 | Tokens informados por agente, último valor: spec 97606, plano 82829, implementação 153624, revisão 102472; valores de agente retomado parecem acumulados | `docs/plans/pos-2-8-0-E94/plan.md` |
| 2026-12-03 | E94 | Pré-merge verde na árvore 9223764: G2, G4, G6 e G10 (3319 testes, 0 falhas, 8 pulados); G5 verde; merge reusa a medida; roadmap-release.js sem mudança | `2d64b69` |
| 2026-12-03 | E94 | Revisão opus: corrigidos antes do merge a lacuna de paridade do coordinator devolvida ao README, o texto dos conectores, o ID de gate na regra e a frase final das marcas | `519c5fd` |
| 2026-12-03 | E94 | E94: delegado (opus) conferiu AC2 (config.md cache/local = preflight.mjs), AC3 (formats.md, marcador +K SHAs), AC4 (formats.md cita +), AC5 (09-revision.md) e AC7 (operator.md = leitura das marcas no roadmap-release.js): atendidos | `f39e27b` |
| 2026-12-03 | E94 | E94 spec e plano commitados; execução iniciada | `4a2aa9d` |
| 2026-12-03 | E94 | E94 spec started no branch e94-referencias | `d6d4517` |
| 2026-12-03 | E95 | branch e95-cli deleted (merged at `d6d4517`) | `d6d4517` |
| 2026-12-03 | E95 | Tokens informados por agente, último valor: spec 119007, plano 156072, implementação 285003, revisão 123640; valores de agente retomado parecem acumulados | `docs/plans/pos-2-8-0-E95/plan.md` |
| 2026-12-03 | E95 | Pré-merge verde na árvore aa82ecb: G2, G4, G6 e G10 (3312 testes, 0 falhas, 8 pulados, 69 s); G5 verde; merge reusa a medida; roadmap-release.js sem mudança | `d6d4517` |
| 2026-12-03 | E95 | Revisão opus: nenhum bloqueio; corrigidos antes do merge a sobra de texto do now, quatro receitas, a recusa de marcador do roadmap dentro de valor, dropped no supersede e o sha do release de 7 a 40, o intervalo que o checker lê | `b3d0b8d` |
| 2026-12-03 | E95 | E95 spec e plano commitados; execução iniciada | `6e4f9f3` |
| 2026-12-03 | E97 | DEC-052 a DEC-058: o dono delegou ao opus publicação, envio, issues, gasto, divisão do .js e agy; publicação 2.10.0 sob condições; nada enviado nem gasto agora; delegado 106484 tokens | `decisions.md` |
| 2026-12-03 | E95 | E95 spec started no branch e95-cli | `844c3f9` |
| 2026-12-03 | - | strategy v1.7: fecha a fase C e absorve DEC-043 a DEC-051; aprovada pelo delegado (opus, 125976 tokens) | `docs/plans/2026-11-30-roadmap-pos-2-8-0.md` |
| 2026-12-03 | E93 | Fim da fase C no Windows em 9bc681f: G1 3276 testes, 3274 pass, 0 fail, 2 skipped, 342 s; G2 58 OK; G3 15 OK; G4, G5 e G6 verdes; .js 286173 de 286500, coordinator 90087 de 91000 | `9bc681f` |
| 2026-12-03 | E93 | branch e93-tracker deleted (merged at `3df3abf`) | `3df3abf` |
| 2026-12-03 | E93 | Tokens informados por agente: spec 99767, plano 90969, implementação 128202, revisão 106496 | `docs/plans/pos-2-8-0-E93/plan.md` |
| 2026-12-03 | E93 | Pré-merge verde na árvore 2590fbb: G2, G4, G6 e G10 (3276 testes, 0 falhas, 8 pulados, 69 s); G5 verde; merge reusa a medida; roadmap-release.js sem mudança | `3df3abf` |
| 2026-12-03 | E93 | Revisão opus: nenhum bloqueio nem correção antes do merge; podem ficar cinco pontos, entre eles recordCommands do .js falhar com texto igual a nome de opção e block-close com prefixos empilhados | `336f6c5` |
| 2026-12-03 | E93 | E93 spec e plano commitados; execução iniciada | `c49129a` |
| 2026-12-03 | E93 | E93 spec started no branch e93-tracker | `43c2272` |
| 2026-12-03 | E99 | branch e99-reuso deleted (merged at `43c2272`) | `43c2272` |
| 2026-12-03 | E99 | Tokens informados por agente, último valor: spec 147606, decisões 125038, plano 205752, implementação 280401, revisão 155477; valores de agente retomado parecem acumulados | `docs/plans/pos-2-8-0-E99/plan.md` |
| 2026-12-03 | E99 | roadmap-release.js em 286173 caracteres LF (+1129 do teto de 1.140 da DEC-049); folga de 327 até a trava; coordinator.js sem mudança | `43c2272` |
| 2026-12-03 | E99 | Pré-merge verde na árvore 7d55516: G2, G4, G6 e G10 (3268 testes, 0 falhas, 8 pulados, 69 s); G5 verde; merge reusa a medida | `43c2272` |
| 2026-12-03 | E99 | AC4 do E99 conferido pelo delegado (opus) em fbb98a7: Open gaps do README cita a lacuna agy do E99 (o .py ainda mede os gates depois de todo merge; DEC-004), e a linha do roadmap-release traz a condição do reuso | `plugins/productivity-tools/README.md` |
| 2026-12-03 | E99 | AC1 e AC2 entregues; AC3 aberto pela DEC-049: a cobertura formal na tarefa 2 do plano não o prova; volta num card depois da divisão do .js (DEC-023) | `fbb98a7` |
| 2026-12-03 | E99 | DEC-049 recorded: peça 1 fica (teto 1.140), peça 2 sai com AC3 aberto; reuso só sem install; prep do E86 aceito; tokens da implementação 249112 e do delegado 139053 | `decisions.md` |
| 2026-12-03 | E99 | E99 spec revista e plano commitados; execução iniciada | `44daa23` |
| 2026-12-03 | E99 | DEC-048 recorded: teto do E99 850 no roadmap-release.js, as duas peças ficam, reserva em pelo menos 606; tokens do delegado 113237 e 125038 | `decisions.md` |
| 2026-12-03 | E99 | DEC-047 recorded: o pós-merge reusa a medida quando só os dois arquivos de registro do card diferem, com cinco condições; a spec volta ao autor | `decisions.md` |
| 2026-12-03 | E92 | Conferência opus das correções: nenhum caminho de efeito repetido ou dado como feito; podem ficar: operator.md diz read exactly, dropStaleBound mantém item # antigo (não autoriza), teste do consumo não prova o limite à tarefa; 118959 tokens | `3e69680` |
| 2026-12-03 | E99 | E99 spec started no branch e99-reuso | `8cbb5c7` |
| 2026-12-03 | E92 | branch e92-externo deleted (merged at `8cbb5c7`) | `8cbb5c7` |
| 2026-12-03 | E92 | pendências do E87 (stopForPerson) e do E91 (achados 3 e 4) juntadas em duas linhas por causa do limite | `state.md` |
| 2026-12-03 | E92 | Tokens de subagentes informados pela ferramenta: spec 125257 e 147012, delegado 85810, plano 167628, implementação 244282 e 351437, revisão 239622 | `docs/plans/pos-2-8-0-E92/plan.md` |
| 2026-12-03 | E92 | roadmap-release.js em 285044 caracteres LF (+1834 do teto de 1.850 da DEC-046); reserva em 1.006; coordinator.js em 90087 do limite de 91.000 | `8cbb5c7` |
| 2026-12-03 | E92 | Pré-merge verde na árvore 8b188df: G2, G4, G5, G6 e G10 (3252 testes, 0 falhas, 8 pulados, 69 s); merge reusa a medida | `8cbb5c7` |
| 2026-12-03 | E92 | Revisão de segurança (opus, esforço alto): a marca ran and failed como na spec faria a versão publicada e o agy relançarem o efeito; corrigida junto com mais quatro achados antes do merge | `fd08c92` |
| 2026-12-03 | E92 | DEC-046 recorded: P2 inteira, teto do E92 a 1.850 com a reserva; revisão de segurança achou um caminho de segunda execução, a corrigir antes do merge | `decisions.md` |
| 2026-12-03 | E92 | E92 spec revista e plano commitados; execução iniciada | `962f5f7` |
| 2026-12-03 | E92 | DEC-045 recorded: teto do E92 850 pela subida única da trava a 286.500; nova rodada presa ao sha da marca; a spec volta ao autor | `decisions.md` |
| 2026-12-03 | E92 | E92 spec started no branch e92-externo | `e23febc` |
| 2026-12-03 | E91 | branch e91-medida deleted (merged at `e23febc`) | `e23febc` |
| 2026-12-03 | E91 | Tokens de subagentes informados pela ferramenta: spec 153634, plano 156193, implementação 196829, revisão 133016, correções 76457; total 716129 | `docs/plans/pos-2-8-0-E91/plan.md` |
| 2026-12-03 | E91 | roadmap-release.js em 283210 caracteres LF (+496 do teto de 500); reserva em 340 | `e23febc` |
| 2026-12-03 | E91 | Pré-merge verde na árvore 0c999f6: G2, G4, G6 e G10 (3229 testes, 0 falhas, 8 pulados, 70 s); G5 verde; merge reusa a medida | `e23febc` |
| 2026-12-03 | E91 | Revisão opus: nenhum bloqueio; corrigida a divergência falsa de reviews.md ausente em entrega que não rodou ou parou por pessoa, e o plan-author passa a deixar check mudo fora da tarefa de medição | `209865a` |
| 2026-12-03 | E91 | E91 spec e plano commitados; execução iniciada | `98a4db6` |
| 2026-12-03 | E91 | E91 spec started no branch e91-medida | `a312978` |
| 2026-12-03 | E90 | branch e90-revisao deleted (merged at `a312978`) | `a312978` |
| 2026-12-03 | E90 | Tokens de subagentes informados pela ferramenta: spec 108985, plano 170602, implementação 286604, revisão 159860, correções 237451; total 963502 | `docs/plans/pos-2-8-0-E90/plan.md` |
| 2026-12-03 | E90 | roadmap-release.js em 282714 caracteres LF (+724 do teto de 740 da DEC-044); reserva em 336 | `a312978` |
| 2026-12-03 | E90 | Pré-merge verde na árvore 3ad6e06: G2, G4, G6 e G10 (3214 testes, 0 falhas, 8 pulados, 78 s); G5 verde; merge reusa a medida | `a312978` |
| 2026-12-03 | E90 | Revisão opus: não liberava; o final-fix parava para sempre diante de decisão já em vigor, corrigido no .js porque o briefing contradizia o arquivo do agente (a retomada cuja nota cita um id de DEC volta a corrigir); mais três correções da revisão | `447dcac` |
| 2026-12-03 | E90 | DEC-044 recorded: a peça 3 volta ao .js e o teto do E90 passa a 740, com o excedente tirado da reserva | `decisions.md` |
| 2026-12-03 | E90 | E90 spec e plano commitados; execução iniciada | `b6e55da` |
| 2026-12-03 | E90 | E90 spec started no branch e90-revisao | `b10de6b` |
| 2026-12-03 | E89 | branch e89-cwd deleted (merged at `b10de6b`) | `b10de6b` |
| 2026-12-03 | E89 | Tokens de subagentes informados pela ferramenta: 544609 (spec, plano, implementação retomada e revisão) | `docs/plans/pos-2-8-0-E89/plan.md` |
| 2026-12-03 | E89 | roadmap-release.js em 281990 caracteres LF (+277 do teto de 350); sobra de 73 vai para a reserva da DEC-041, agora 510 | `b10de6b` |
| 2026-12-03 | E89 | Pré-merge verde na árvore 72fe77a: G2, G4, G6 e G10 (3193 testes, 0 falhas, 8 pulados, 82 s); G5 verde; merge reusa a medida | `b10de6b` |
| 2026-12-03 | E89 | DEC-043 recorded: REQ-030 descartado, PT-041 não reproduzido; o critério 5 não se aplica e fica sem código | `decisions.md` |
| 2026-12-03 | E89 | Revisão opus: aprovado para o merge, sem correção obrigatória; o implementador foi retomado depois de um reinício do Windows | `bbcd65a` |
| 2026-12-03 | E89 | E89 spec e plano commitados; execução iniciada | `ae8de5e` |
| 2026-12-03 | E89 | E89 spec started no branch e89-cwd | `27e0fee` |
| 2026-12-03 | E88 | branch e88-config deleted (merged at `27e0fee`) | `27e0fee` |
| 2026-12-03 | E88 | Tokens de subagentes informados pela ferramenta: 779461 (spec, plano, implementação, revisão e correções) | `docs/plans/pos-2-8-0-E88/plan.md` |
| 2026-12-03 | E88 | roadmap-release.js em 281713 caracteres LF (+448 do teto de 450); sobra de 2 vai para a reserva da DEC-041, agora 437 | `27e0fee` |
| 2026-12-03 | E88 | Pré-merge verde na árvore 024811d: G2, G4, G6 e G10 (3187 testes, 0 falhas, 8 pulados, 72 s); G5 verde; merge reusa a medida | `27e0fee` |
| 2026-12-03 | E88 | Revisão opus: libera com correções; o trailer de commit passava sem validação para um git commit de agente e para prompts, agora só aceita linhas no formato de trailer; aviso de locks sem gate; frase de merge e push com a ressalva de que a execução não fez nenhum dos dois | `aa72d66` |
| 2026-12-03 | E88 | E88 spec e plano commitados; execução iniciada | `69e1c00` |
| 2026-12-03 | E88 | E88 spec started no branch e88-config | `8f5c73e` |
| 2026-12-03 | E87 | branch e87-autorizacao deleted (merged at `8f5c73e`) | `8f5c73e` |
| 2026-12-03 | E87 | Tokens de subagentes informados pela ferramenta: 648862 (spec, plano, implementação, revisão e correções) | `docs/plans/pos-2-8-0-E87/plan.md` |
| 2026-12-03 | E87 | roadmap-release.js em 281265 caracteres LF (+416 do teto de 450); sobra de 34 vai para a reserva da DEC-041, agora 435 | `8f5c73e` |
| 2026-12-03 | E87 | Pré-merge verde na árvore 6ac4bb1: G2, G4, G6 e G10 (3162 testes, 0 falhas, 8 pulados, 78 s); G5 verde; merge reusa a medida | `8f5c73e` |
| 2026-12-03 | E87 | Peça de covers cortada para a correção caber no teto, na ordem da DEC-041; a regra volta a existir só no texto do frozenRule | `799a53c` |
| 2026-12-03 | E87 | Revisão opus: libera com correções; corrigidos o furo em que a autorização religada valia para plano editado e commitado entre execuções e a parada plan-changed falsa do plan-coordinator | `3f0b601` |
| 2026-12-03 | E87 | E87 spec e plano commitados; execução iniciada | `b2f6aef` |
| 2026-12-03 | E87 | E87 spec started no branch e87-autorizacao | `197d745` |
| 2026-12-03 | E86 | branch e86-paradas deleted (merged at `197d745`) | `197d745` |
| 2026-12-03 | E86 | Tokens de subagentes informados pela ferramenta: 757026 (spec, plano, implementação, revisão e correções) | `docs/plans/pos-2-8-0-E86/plan.md` |
| 2026-12-03 | E86 | roadmap-release.js em 280849 caracteres LF (+315 do teto de 450); sobra de 135 vai para a reserva da DEC-041, agora 401 | `197d745` |
| 2026-12-03 | E86 | Um G10 anterior falhou no teste de tempo r2-3 de check-roadmap.test.mjs (4994 ms, limite 1000), com a revisão rodando ao lado; o arquivo sozinho passou com 207 de 207 e o G10 seguinte passou inteiro | `510a6aa` |
| 2026-12-03 | E86 | Pré-merge verde na árvore 24d8491: G2, G4, G6 e G10 (3144 testes, 0 falhas, 8 pulados, 80 s); G5 verde; merge reusa a medida (árvore igual) | `197d745` |
| 2026-12-03 | E86 | Revisão opus: libera com correções; corrigidos o log do pós-merge apagado pelo prune, o log local no run.json commitado e dois testes afrouxados; o prep saiu do docs stage (muda a R5 da spec), pela recomendação do revisor | `577b9dd` |
| 2026-12-03 | E86 | E86 spec e plano commitados; execução iniciada | `935e5fc` |
| 2026-12-03 | E86 | E86 spec started no branch e86-paradas | `a597960` |
| 2026-12-03 | - | pendências retiradas: resolvidas em dc52940 e 6dbe527, risco aceito do E77, agy já no README, tamanho do coordinator coberto pela DEC-042; as demais movidas para E87, E91, E92, E93 e E96 | `state.md` |
| 2026-12-03 | - | estratégia v1.6 escrita, aprovada pelo delegado (opus, DEC-034) | `../2026-11-30-roadmap-pos-2-8-0.md` |
| 2026-12-03 | - | DEC-041 e DEC-042 recorded: tetos por card do roadmap-release.js e orçamento do coordinator.js | `decisions.md` |
| 2026-12-03 | - | critérios de saída das fases A e B conferidos com evidência pelo delegado (opus): f6bb76d, 9330019 e publicação | `8edbac1` |
| 2026-12-03 | E73 | pendência do sliceNonce retirada: o coordinator recusa runToken com menos de 16 caracteres desde o E73 | `f0a704b` |
| 2026-12-03 | - | removido de não fazer agora: começar card das fases C e D (E84 publicado) | `DEC-008` |
| 2026-12-03 | E84 | E84 criteria compared: none changed (sem spec; aceite do card cumprido: G1 no candidato, DEC-039, cache e comentário) | `../2026-11-30-roadmap-pos-2-8-0.md` |
| 2026-12-03 | E84 | comentário publicado na issue #32, que segue aberta pelo porte agy | `https://github.com/odeciojunior/claude-play/issues/32#issuecomment-7381752549` |
| 2026-12-03 | - | pacote productivity-tools 2.9.0 publicado no marketplace claude-play: main 8edbac1, tag productivity-tools--v2.9.0 (ee5454d), volta 93f184b, push atômico; cache 2.9.0 igual à pasta do repositório; E71 a E84, E98 e E100 publicados | `8edbac1` |
| 2026-12-03 | E84 | dono autorizou: "autorizo a publicação, autorizo o comentário" | `state.md` |
| 2026-12-03 | E71, E72, E73, E74, E75, E76, E77, E78, E79, E80, E81, E82, E83, E98, E100 | E71, E72, E73, E74, E75, E76, E77, E78, E79, E80, E81, E82, E83, E98, E100 integrada(s) em main via release/pos-2.8.0 | `8edbac1` |
| 2026-12-03 | E84 | DEC-040 recorded: publicar os commits como estão; sem a linha de sessão daqui em diante | `decisions.md` |
| 2026-12-03 | E84 | Branch volta/productivity-tools-2.9.1 (conteúdo da 2.8.0): G1 no Windows com 3007 testes, 3005 passaram, 0 falhas, 2 pulados (1571448 ms); G2 a G6 verdes | `93f184b` |
| 2026-12-03 | E84 | Revisão final adversarial do candidato (opus): libera com correções; duas afirmações sobre o agy e o reviewTier null corrigidos antes do G1 | `80cd65d` |
| 2026-12-03 | E84 | Candidato 2.9.0: G1 no Windows com 3134 testes, 3132 passaram, 0 falhas, 2 pulados (1373176 ms); G2 58 OK; G3 15 OK; G4, G5 e G6 verdes; checker 0 erros | `80cd65d` |
| 2026-12-03 | - | Tokens de subagentes na fase B, em milhares: E77 380, E78 183, E79 437, E80 418, E81 633, E82 47, E83 427; sessão principal não medida | `log.md` |
| 2026-12-03 | E84 | E84 execution started: versão 2.9.0 e nota de atualização no release | `9330019` |
| 2026-12-03 | E84 | DEC-039 recorded: lote pago dispensado para a 2.9.0 pelo delegado opus | `decisions.md` |
| 2026-12-03 | - | Fase B fechada em 9330019: G1 Windows 3134/3132/0/2, 1331444 ms; G2 58 OK, G3 15 OK, G4 e G6 passam, G5 exit 0 | `9330019` |
| 2026-12-03 | E83 | branch e83-coordinator deleted (merged at e5bd902) | `e5bd902` |
| 2026-12-03 | E83 | E83 merged into release/pos-2.8.0; árvore do merge igual à validada, medida reusada; critérios comparados: spec igual ao card; arquivos de revisão passam a .pt-review/ ignorada pelo git | `e5bd902` |
| 2026-12-03 | E83 | E83 AC7 atendido: delegado opus conferiu a lacuna agy do C3a na seção Open gaps do README; E82 revisado junto, sem contradição nos agentes | `e5bd902` |
| 2026-12-03 | E83 | Pré-merge verde na árvore 1e483f0: pares E83-T1 a T3, G2, G4, G6 exit 0, G10 3134 testes, 0 falhas, 8 pulados, 71 s; coordinator.js 89761 caracteres LF (limite 90000); revisão opus: duas correções de texto aplicadas | `e5bd902` |
| 2026-12-03 | E83 | E83 spec started no branch e83-coordinator | `7f4f22e` |
| 2026-12-03 | E82 | branch e82-autores deleted (merged at 7f4f22e) | `7f4f22e` |
| 2026-12-03 | E82 | E82 merged into release/pos-2.8.0; árvore do merge igual à validada, medida reusada; critérios comparados: spec igual ao card | `7f4f22e` |
| 2026-12-03 | E82 | Pré-merge verde na árvore 46b0752: par E82-T1, G2, G4, G6 exit 0, G10 3119 testes, 0 falhas, 8 pulados, 70 s; duas frases em agentes, plano escrito pelo orquestrador; revisão junto da revisão final do E83 | `7f4f22e` |
| 2026-12-03 | E82 | E82 spec started no branch e82-autores | `d7c8121` |
| 2026-12-03 | E81 | branch e81-estado deleted (merged at d7c8121) | `d7c8121` |
| 2026-12-03 | E81 | E81 merged into release/pos-2.8.0; árvore do merge igual à validada, medida reusada; critérios comparados: spec igual ao card | `d7c8121` |
| 2026-12-03 | E81 | Para a decisão de lote (DEC-008): no caminho feliz o review-log final passa para depois de gates1 e evidence1 e ganha schema head e files; nenhuma chamada acrescentada ou removida, mesmo modelo | `d7c8121` |
| 2026-12-03 | E81 | E81 revisão opus: aceitos os riscos do R1 (gates-fix já revisado em opus; falha de portões repete a revisão final); nenhum merge ou retomada passa sem revisão de código | `d7c8121` |
| 2026-12-03 | E81 | Pré-merge verde na árvore dabfeb0: pares E81-T1 a T3, G2, G4, G6 exit 0, G10 3117 testes, 0 falhas, 8 pulados, 80 s; roadmap-release.js 280534 caracteres LF (teto 280550) | `d7c8121` |
| 2026-12-03 | E81 | E81 spec started no branch e81-estado | `3705c9d` |
| 2026-12-03 | E80 | branch e80-planoantigo deleted (merged at 3705c9d) | `3705c9d` |
| 2026-12-03 | E80 | E80 merged into release/pos-2.8.0; árvore do merge igual à validada, medida reusada; critérios comparados: spec igual ao card | `3705c9d` |
| 2026-12-03 | E80 | E80 AC4 atendido: delegado opus conferiu a lacuna agy do C4 na seção Open gaps do README do productivity-tools; a linha pedida pela spec foi corrigida pelo implementador | `3705c9d` |
| 2026-12-03 | E80 | Pré-merge verde na árvore cf1d3c3: pares E80-T1 e T2, G2, G4, G6 exit 0, G10 3109 testes, 0 falhas, 8 pulados, 72 s; roadmap-release.js 279854 caracteres LF (teto 279900); revisão opus aprovou com registros | `3705c9d` |
| 2026-12-03 | E80 | E80 spec started no branch e80-planoantigo | `57e017a` |
| 2026-12-03 | E79 | branch e79-pacote deleted (merged at 57e017a) | `57e017a` |
| 2026-12-03 | E79 | E79 merged into release/pos-2.8.0; árvore do merge igual à validada, medida reusada; critérios comparados: spec igual ao card; tarefa noCommit rodada nesta execução sai da lista a rodar antes | `57e017a` |
| 2026-12-03 | E79 | E79 AC4 atendido: delegado opus conferiu a lacuna agy do C3b na seção Open gaps do README do productivity-tools | `57e017a` |
| 2026-12-03 | E79 | Para a decisão de lote (DEC-008): E79 não acrescenta nem reordena chamada de agente no caminho feliz; muda o texto do Diff da revisão final e do Range da revisão de tarefa, e cada revisor roda um review-package.mjs e lê o arquivo em partes | `57e017a` |
| 2026-12-03 | E79 | Pré-merge verde na árvore 25f62c6: pares E79-T1 e T2, G2, G4, G6 exit 0, G10 3104 testes, 0 falhas, 8 pulados, 69 s; roadmap-release.js 279543 caracteres LF (teto 279550); revisão opus aprovou | `57e017a` |
| 2026-12-03 | E79 | E79 spec started no branch e79-pacote | `c0bfe3c` |
| 2026-12-03 | E78 | branch e78-decisao deleted (merged at c0bfe3c) | `c0bfe3c` |
| 2026-12-03 | E78 | E78 merged into release/pos-2.8.0; árvore do merge igual à validada, medida reusada; critérios comparados: spec igual ao card | `c0bfe3c` |
| 2026-12-03 | E78 | E78 AC3 atendido: delegado opus conferiu a lacuna agy do C2 na seção Open gaps do README do productivity-tools | `c0bfe3c` |
| 2026-12-03 | E78 | Pré-merge verde na árvore b1260c6: par E78-T1, G2, G4, G6 exit 0, G10 3102 testes, 0 falhas, 8 pulados, 69 s; roadmap-release.js 279407 caracteres LF (teto 279559); revisão opus: a parada de tarefa também passa a mandar registrar a decisão, fora da spec | `c0bfe3c` |
| 2026-12-03 | E78 | E78 spec started no branch e78-decisao | `f025e57` |
| 2026-12-03 | E77 | branch e77-congelamento deleted (merged at f025e57) | `f025e57` |
| 2026-12-03 | E77 | E77 merged into release/pos-2.8.0; árvore do merge igual à validada, medida reusada; critérios comparados: spec igual ao card | `f025e57` |
| 2026-12-03 | E77 | E77 AC4 atendido: delegado opus conferiu a lacuna agy do C1 na seção Open gaps do README do productivity-tools | `f025e57` |
| 2026-12-03 | E77 | Pré-merge verde na árvore cd04e25: par E77-T1, G2, G4, G6 exit 0, G10 3097 testes, 0 falhas, 8 pulados, 69 s; roadmap-release.js 279309 caracteres LF (teto 279366); revisão opus: restauração passa a voltar ao último plano aceito | `f025e57` |
| 2026-12-03 | E77 | E77 execution started; spec e plano em 67a2fbd, teto do .js 279366 caracteres LF (R1 da spec) | `67a2fbd` |
| 2026-12-03 | - | Tokens de subagentes por card, em milhares: E98 329, E100 387, E74 463, E71 327, E72 329, E73 454, E75 295, E76 154; investigações de tempo cerca de 700; sessão principal não medida | `log.md` |
| 2026-12-03 | - | Fase A fechada em f6bb76d: G1 Windows 3090/3088/0/2, 1481747 ms; G2 58 OK, G3 15 OK, G4 e G6 passam, G5 exit 0 | `f6bb76d` |
| 2026-12-03 | E77 | E77 spec started no branch e77-congelamento | `04d9ffe` |
| 2026-12-03 | E76 | branch e76-sonda deleted (merged at 04d9ffe) | `04d9ffe` |
| 2026-12-03 | E76 | E76 merged into release/pos-2.8.0; árvore do merge igual à validada, medida reusada; critérios comparados: spec igual ao card; o card não mexe no R_NOCOMMIT do roadmap-release.js, que segue sem a ordem de escrita | `04d9ffe` |
| 2026-12-03 | E76 | Pré-merge verde na árvore 9d10141: par E76-T1, G2, G4, G6 exit 0, G10 3090 testes, 0 falhas, 8 pulados, 69 s; revisão opus aprovou | `04d9ffe` |
| 2026-12-03 | E76 | E76 spec started no branch e76-sonda | `2c1a92a` |
| 2026-12-03 | E75 | branch e75-metricas deleted (merged at 2c1a92a) | `2c1a92a` |
| 2026-12-03 | E75 | E75 merged into release/pos-2.8.0; árvore do merge igual à validada, medida reusada; critérios comparados: spec igual ao card | `2c1a92a` |
| 2026-12-03 | E75 | E75 AC4 atendido: delegado opus revisou spec-writer/SKILL.md e plan-writer/SKILL.md, sem contradição com a regra dos agentes | `e5ae6b7` |
| 2026-12-03 | E75 | Pré-merge verde na árvore dab94e6: pares E75-T1 e T2, G2, G4, G6 exit 0, G10 3086 testes, 0 falhas, 8 pulados, 69 s; revisão opus aprovou | `e5ae6b7` |
| 2026-12-03 | E75 | E75 spec started no branch e75-metricas | `f0a704b` |
| 2026-12-03 | E73 | branch e73-revisoes deleted (merged at f0a704b) | `f0a704b` |
| 2026-12-03 | E73 | E73 merged into release/pos-2.8.0; árvore do merge igual à validada, medida reusada; critérios comparados: spec igual ao card; sliceNonce corrigido por recusa de runToken curto; roadmap-release.js intocado | `f0a704b` |
| 2026-12-03 | E73 | Pré-merge verde na árvore d48b2ec: pares E73-T1 a T3, G2, G4, G5, G6 exit 0, G10 3082 testes, 0 falhas, 8 pulados, 68 s; revisão opus: suíte de onda longa demais passa a rodar o comando inteiro | `8707776` |
| 2026-12-03 | E73 | E73 spec started no branch e73-revisoes | `cc2727d` |
| 2026-12-03 | E72 | branch e72-commit deleted (merged at cc2727d) | `cc2727d` |
| 2026-12-03 | E72 | E72 merged into release/pos-2.8.0; árvore do merge igual à validada, medida reusada; critérios comparados: spec igual ao card | `cc2727d` |
| 2026-12-03 | E72 | E72 não muda o caminho do roadmap-release medido pela decisão 022 do pós-2.7.0: só o plan-coordinator troca as chamadas de commit | `cc2727d` |
| 2026-12-03 | E72 | Pré-merge verde na árvore 1c8490d: pares E72-T1 e T2, G2, G4, G6 exit 0, G10 3066 testes, 0 falhas, 8 pulados, 68 s; revisão opus: lacuna agy registrada no README e no REQ-101 | `ec803f4` |
| 2026-12-03 | E72 | E72 spec started no branch e72-commit | `573cff7` |
| 2026-12-03 | E71 | branch e71-captura deleted (merged at 573cff7) | `573cff7` |
| 2026-12-03 | E71 | E71 merged into release/pos-2.8.0; árvore do merge igual à validada, medida reusada; critérios comparados: spec igual ao card | `573cff7` |
| 2026-12-03 | E71 | Pré-merge verde na árvore 05e9efe: par E71-T1, G2, G4, G6 exit 0, G10 3057 testes, 0 falhas, 8 pulados, 67 s; revisão opus achou saída de shim perdida (falso verde), corrigida | `54557cf` |
| 2026-12-03 | E71 | E71 spec started no branch e71-captura | `e5204bd` |
| 2026-12-03 | E74 | branch e74-pre-merge deleted (merged at d9bded9) | `d9bded9` |
| 2026-12-03 | E100 | Critérios 3 e 4 do E100 conferidos como atendidos pelo delegado opus | `02eda7f` |
| 2026-12-03 | E74 | E74 criteria compared: spec igual ao card; desvio: dois arquivos de gates, o principal com G10 e a reserva com G7 a G9 | `../pos-2-8-0-E74/spec.md` |
| 2026-12-03 | E74 | E74 merged into release/pos-2.8.0 (árvore igual à validada, DEC-031); revisão opus: duas correções aplicadas; critério 3 atendido (delegado opus, operator.md) | `d9bded9` |
| 2026-12-03 | E74 | Gates na árvore 50bb121: G10 3048 testes, 3042 pass, 0 fail, 6 skip, 68,1 s; G2 58 OK, G3 15 OK, G4 e G6 passam, G5 exit 0 | `c8d5d2d` |
| 2026-12-03 | E74 | E74 execution started; spec e plano em 80f5318 | `80f5318` |
| 2026-12-03 | E100 | branches e100-runner e e100-linux deleted (merged at 02eda7f) | `02eda7f` |
| 2026-12-03 | E98 | Critérios 2 a 5 do E98 conferidos como atendidos pelo delegado opus; a décima falha do G1 Linux em 7284f08 era o AC5 do capture, corrigido no E100 | `02eda7f` |
| 2026-12-03 | E100 | E100 merged into release/pos-2.8.0; árvore do merge igual à validada, medida reusada (DEC-031); revisão opus aprovou; critérios comparados: o card foi o critério | `02eda7f` |
| 2026-12-03 | E100 | Gates na árvore ec30af0: G1 Windows 3022/3020/0/2, 1434668 ms; G10 3022 testes, 3016 pass, 0 fail, 6 skip, 77,9 s; G2 58 OK, G3 15 OK, G4 e G6 passam, G5 exit 0 | `39fcf9d` |
| 2026-12-03 | E100 | E100 execution started | `e100-runner` |
| 2026-12-03 | E98 | branches e98-release e e98-coord deleted (merged at 7284f08); E98 criteria compared: o card foi o próprio critério, sem spec separada | `7284f08` |
| 2026-12-03 | E98 | E98 merged into release/pos-2.8.0; fora de docs a árvore é a validada; G1 Linux no merge: 3007 testes, 2991 pass, 10 fail já conhecidas, 6 skip, 49230 ms | `7284f08` |
| 2026-12-03 | E98 | G1 Windows na árvore 3c1871d: 3007/3005/0/2, 1323571 ms, sem estouro de tempo, nomes iguais aos da base; G2 58 OK, G3 15 OK, G4 e G6 passam, G5 exit 0 | `4332c04` |
| 2026-12-03 | E100 | strategy v1.5: absorve DEC-038, execução híbrida; sondagem: git status em montagem do disco Windows 12,9 s contra 30 ms no clone do container | `../2026-11-30-roadmap-pos-2-8-0.md` |
| 2026-12-03 | - | strategy v1.4: absorve DEC-034 a DEC-037; card E100; DEC-030 e DEC-033 substituídas | `../2026-11-30-roadmap-pos-2-8-0.md` |
| 2026-12-03 | E98 | Teto de criação de processos no Windows medido: cerca de 50/s com 1 a 16 trabalhadores; concorrência fica no padrão | `../../reports/2026-12-03-investigacao-teto-processos.md` |
| 2026-12-03 | E98 | G1 num container Linux em 4332c04: 3007 testes, 2992 pass, 9 fail só de plataforma (iguais às de 99f73b4), 6 skip, teste de 59 s | `4332c04` |
| 2026-12-03 | - | DEC-035 recorded: segundo escalonamento ao fable quando o opus não resolver ou não trouxer ganho expressivo | `decisions.md` |
| 2026-12-03 | E98 | E98: G1 na árvore ca521a2 com 9 falhas por ETIMEDOUT (3007 testes, 2996 pass), 1464855 ms; nomes iguais aos da base; causa em análise pelo delegado opus | `99f73b4` |
| 2026-12-03 | E98 | E98 execution started | `e98-release` |
| 2026-12-03 | - | Linha de base com duração por teste em d27412e: G1 3007/3005/0/2, 1713073 ms; 139 testes de release agy e 36 de coordinator agy | `d27412e` |
| 2026-12-03 | - | DEC-034 recorded: o que pediria o dono passa ao delegado opus, pelo objetivo definido pelo dono | `decisions.md` |
| 2026-12-03 | - | SRC-11 e REQ-106 a REQ-110 registrados; DEC-027 e DEC-028 substituídas por DEC-029 | `../../reports/2026-12-03-investigacao-tempo-g1.md` |
| 2026-12-03 | - | strategy v1.3 aprovada pelo dono no plano de implementação: absorve DEC-029 a DEC-033; cards E98 e E99; E74 ampliado e Must | `../2026-11-30-roadmap-pos-2-8-0.md` |
| 2026-12-02 | - | strategy v1.2 aprovada pelo dono: absorve DEC-027 e DEC-028 e a linha de base do G1 | `../2026-11-30-roadmap-pos-2-8-0.md` |
| 2026-12-02 | - | A pedido do dono, as configurações locais do Claude passam a liberar a pasta de worktrees e a ampliar o tempo do Bash | `state.md` |
| 2026-12-02 | - | Linha de base em 33f4f58: G1 3007 testes, 3005 pass, 0 fail, 2 skipped, 1553793 e 1573807 ms em 2 rodadas; G2 58 OK; G3 15 OK; G4 e G6 passam; G5 exit 0 | `33f4f58` |
| 2026-12-02 | - | DEC-027 e DEC-028 recorded: executor roadmap-release; primeira leva E71 a E83, dry-run antes; lista agora refeita | `decisions.md` |
| 2026-12-02 | - | branch release/pos-2.8.0 criado de 33f4f58 (local, sem push) | `33f4f58` |
| 2026-11-30 | - | Comentário no plano de entrada (SRC-02) com as decisões tomadas depois dele | `../2026-11-30-correcoes-melhorias-pos-2-8-0.md` |
| 2026-11-30 | - | Plano de entrada (SRC-02) commitado sem caminhos de perfil nem o nome do outro projeto | `../2026-11-30-correcoes-melhorias-pos-2-8-0.md` |
| 2026-11-30 | - | strategy v1.1 aprovada pelo dono: absorve DEC-023, DEC-024, DEC-025 e DEC-026 | `../2026-11-30-roadmap-pos-2-8-0.md` |
| 2026-11-30 | E85 | E85 fechado: critério 1 cumprido pela DEC-023; critério 2 não se aplica (divisão não autorizada); sem spec para comparar | `86283a2` |
| 2026-11-30 | - | Retirado de não fazer agora: fase B antes da A integrada (sim do dono na DEC-024) | `state.md` |
| 2026-11-30 | - | DEC-024, DEC-025 e DEC-026 recorded: fase B em paralelo, item 15 no E78, REQ-064 e REQ-105 fora; DEC-021 substituída | `decisions.md` |
| 2026-11-30 | E85 | DEC-023 recorded: dono mantém não dividir o roadmap-release.js neste roadmap (P23) | `decisions.md` |
| 2026-11-30 | E85 | Sonda paga de workflow() autorizada pelo dono: viável com condições, 16 sessões, US$ 0,0416 de teto US$ 2 | `docs/reports/2026-11-30-sonda-composicao-workflows.md` |
| 2026-11-30 | - | Roadmap criado | `../2026-11-30-roadmap-pos-2-8-0.md` |
<!-- /roadmap:log -->
