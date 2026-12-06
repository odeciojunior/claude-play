# Log

<!-- roadmap:log -->
| Data | Entregável | O que aconteceu | Evidência |
|---|---|---|---|
| 2026-12-06 | - | Esclarecimento: a linha do E6 que retirou a pendência sobre o G8 tratava de uma duplicata com erro de digitação; o item segue pendente com a redação corrigida | `f95f7459` |
| 2026-12-06 | - | pendência retirada: (executor) Não rodar G8 no Windows com testes do WSL em paralelo: o trava da porta 48731 do sandbox fica em os.tmpdir(), pasta diferente no WSL e no Windows, e não serializa os dois; rede espelhada divide a porta | `3b59a950` |
| 2026-12-06 | - | pendência retirada: (executor) Residuos E123/E124/E126/E127: parada cedo absorveria estrategia na pasta do roadmap; doNow impreciso; commit sem assunto grava HEAD; config.md e ponteiro do CLAUDE.md; medir o '23 agentes, 250 mil tokens' dos docs | `3b59a950` |
| 2026-12-06 | - | drena pendências resolvidas ou consolidadas no plano P0-P3 (P0.1, P0.3, P1.4, P3.1) | `docs/plans/2026-12-06-plano-evolucao-productivity-tools-p0-p3.md`, `c2a856f8` |
| 2026-12-06 | - | corrigidos | `6d17c29f` |
| 2026-12-06 | - | dois testes instaveis no Windows corrigidos (grafts do E131 C3 sem ciclo; bloqueio entre processos para a porta 48731, endurecido apos revisao opus); Linux 3778/3770 e Windows 3778/3748, 0 falhas; so testes, sem versao nova nem publicacao | `6d17c29f` |
| 2026-12-05 | - | correcao publicada na 2.14.2 | `2b57e820` |
| 2026-12-05 | - | Windows na candidata: 1a execucao 3737 de 3769 com 2 falhas de teste (porta 48731 ocupada; grafts do E131 C3 com ciclo, resultado depende das datas); 2a execucao 3739/0/30; volta 3738/0/30 | `2b57e820` |
| 2026-12-05 | - | 2.14.2 publicada: main, tag, release branch e volta 2.14.3 (b47e84a2) no remoto; cache igual a tag, so .in_use a mais; Linux 3769/3762 e 3768/3761, 0 falhas; revisao final opus: publicar | `2b57e820` |
| 2026-12-05 | E131 | pacote productivity-tools 2.14.2 (tag productivity-tools--v2.14.2) publicado em marketplace claude-play | `docs/releases/2026-12-05-productivity-tools-2.14.2.md` |
| 2026-12-05 | - | DEC-066: dono aprovou envio, correcao 2.14.x e publicacao | `decisions.md` |
| 2026-12-05 | - | medida da 2.14.0 feita | `docs/reports/2026-12-05-lote-2-14-0.md` |
| 2026-12-05 | E131 | medida da 2.14.0 relatada e revisada: E131 reaproveitou 3 de 3 (economia estimada US$ 0,23 e 50 s por retomada); E130 em paralelo 18 de 18, par de 40 s para 21 s; important 0; sem indicacao de volta; E130 AC2 e E131 AC2 so em teste | `docs/reports/2026-12-05-lote-2-14-0.md` |
| 2026-12-05 | E131 | lote pago da 2.14.0: 3 validas, 0 invalidas, US$ 14,580652 de 21; trava fechou; E131 disparou nas 3; copia do token apagada (DEC-065) | `bc26712d` |
| 2026-12-05 | E131 | arnes do lote da 2.14.0 integrado: falha de merge apos a revisao final, terceira fase e orcamento 2/3/2 por fase; revisor opus liberou o lote; G2 a G7 verdes (3768 testes, 0 falhas) | `c9d7b0fc` |
| 2026-12-05 | E131 | DEC-064 e DEC-065: gasto e login do lote da 2.14.0 aprovados pelo dono | `decisions.md` |
| 2026-12-05 | - | estrategia v1.5: absorve DEC-060, DEC-062 e DEC-063; fase de backlog cumprida; lote pago vira condicao de publicacao, dispensada so na 2.14.0; medida da 2.14.0 devida | `../2026-12-04-roadmap-pos-2-10-4.md` |
| 2026-12-05 | - | pendência retirada: (user) approve strategy v1.5: fase de backlog cumprida; E130 e E131 saíram na 2.14.0 sem o lote que o critério de entrada e os riscos dos cards pedem (DEC-060, DEC-062) | `decisions.md` |
| 2026-12-05 | - | DEC-063 registrada: estrategia v1.5 aprovada pelo dono em pessoa ("Estratégia v1.5: aprovada, Medir a 2.14.0") | `decisions.md` |
| 2026-12-05 | - | pendencias de pre-publicacao e da v1.5 reescritas depois da publicacao | `bc26712d` |
| 2026-12-05 | E130, E131 | pacote productivity-tools 2.14.0 (tag productivity-tools--v2.14.0) publicado em marketplace claude-play | `docs/releases/2026-12-05-productivity-tools-2.14.0.md` |
| 2026-12-05 | E130, E131 | E130, E131 integrada(s) em main via release/pos-2.10.4 | `bc26712d3673` |
| 2026-12-05 | - | publicada por ordem do dono (DEC-062): main, tag productivity-tools--v2.14.0, volta e release branch no remoto; cache 2.14.0 igual a tag, so .in_use a mais | `bc26712d` |
| 2026-12-05 | - | 2.14.0: portoes na candidata e na volta 2.14.1 (788df4a6): Linux G2 a G7 e embed verdes (3734 e 3623 testes, 0 falhas); Windows 3734/3704 e 3623/3593, 0 falhas; revisao final da versao sem bloqueio de codigo | `bc26712d` |
| 2026-12-05 | - | DEC-062: publicacao de E130 e E131 sem lote pago, por ordem do dono em pessoa | `decisions.md` |
| 2026-12-05 | - | pendência retirada: (owner) DEC-018, tabela de roteamento: N24, adoção do N19 e esforço do revisor no Leve; esforço da revisão do card no Leve; Pesado herda o plan-author em sonnet; esforço do task-reviewer no modo Agent | `state.md` |
| 2026-12-05 | - | achado para a estrategia: criterio de entrada da fase de backlog pede gasto do lote aprovado, e E130/E131 foram implementados so com a priorizacao (DEC-060); revisao v1.5 aguarda o dono | `docs/plans/2026-12-04-roadmap-pos-2-10-4.md` |
| 2026-12-05 | - | pendencias reunidas e reescritas; retirado 'agentes novos apos reload', conferido depois do /reload-plugins | `docs/plans/roadmap-pos-2-10-4/state.md` |
| 2026-12-05 | E131 | E131 criteria compared: none changed (3 criterios do card iguais na spec) | `docs/plans/pos-2-10-4-E131/spec.md` |
| 2026-12-05 | E130 | E130 criteria compared: none changed (2 criterios do card iguais na spec) | `docs/plans/pos-2-10-4-E130/spec.md` |
| 2026-12-05 | E131 | E131 integrado na release/pos-2.10.4: G2 a G7 verdes (3734 testes, 0 falhas); AC1, AC2 e AC3 atendidos pelo revisor final opus, depois de corrigir o transporte sobre commit de decisao do dono; R2 da spec estreitada na correcao | `ed057d81` |
| 2026-12-05 | E131 | plano revisado por opus: furo de gitlink na prova e teste incompleto da cadeia real, corrigidos na spec e no plano; execucao iniciada | `21aabe16` |
| 2026-12-05 | E130 | E130 integrado na release/pos-2.10.4: G2 a G7 verdes (3641 testes, 0 falhas), AC1 e AC2 conferidos na revisao final; roadmap-release.js 249766 LF | `849b821f` |
| 2026-12-05 | E130 | DEC-061: emenda de escopo do achado F1 da revisao da tarefa 3 | `decisions.md` |
| 2026-12-05 | E130 | plano revisado por opus (uma correcao bloqueante aplicada); execucao iniciada | `87de66d3` |
| 2026-12-05 | E131 | spec aprovada pelo delegado opus (esforco alto) com sete ajustes aplicados | `docs/plans/pos-2-10-4-E131/spec.md` |
| 2026-12-05 | E130 | spec aprovada pelo delegado opus com tres ajustes aplicados | `docs/plans/pos-2-10-4-E130/spec.md` |
| 2026-12-05 | - | DEC-060: E130 e E131 priorizados pelo dono | `decisions.md` |
| 2026-12-05 | - | estrategia v1.4: absorve DEC-042, DEC-051, DEC-052, DEC-058 e DEC-059; E106 Won't; E125 sem AC4 e AC5; cards E130 e E131 em fase de backlog | `../2026-12-04-roadmap-pos-2-10-4.md` |
| 2026-12-05 | - | pendência retirada: (user) Aprovar estratégia v1.4: absorve DEC-058 e DEC-042, descarta E106; cards novos para E125 AC4/AC5 (lentes spec e quality em paralelo, DEC-051) e para a retomada reaproveitar medida e revisão final (DEC-052) | `decisions.md` |
| 2026-12-05 | - | DEC-059 registrada: estrategia v1.4 aprovada pelo dono em pessoa ("Aprovar, com cards novos"); ratify da DEC-051 recusado pelo CLI (not-pending, ja vigente) | `decisions.md` |
| 2026-12-05 | - | BLQ-1 resolvido: condicao medida e nao atendida; E106 descartado | `DEC-058` |
| 2026-12-05 | - | dois pedidos de card novo reunidos no item de aprovacao da v1.4 | `DEC-058` |
| 2026-12-05 | E106 | DEC-058 registrada: E106 descartado (delegado opus); REQ-025 e REQ-069 fora de escopo | `decisions.md` |
| 2026-12-05 | E106 | DEC-028 substituída por DEC-058 | `decisions.md` |
| 2026-12-05 | E106 | condicao do BLQ-1 conferida (delegado opus): preparo do linux-run no WSL 1,1 s de 72,9 s no G7 da candidata; 37 rodadas de G7, mediana 1,0 s, maximo 3,8 s; nao pesa, E106 segue bloqueado; medida pela linha de log do linux-run, com imagem e conteiner quentes | `cff3d716` |
| 2026-12-05 | E122, E123, E124, E125, E126, E127, E129, E128 | pacote productivity-tools 2.13.0 (tag productivity-tools--v2.13.0) publicado em marketplace claude-play | `docs/reports/2026-12-05-E128-lote-2-13-0.md` |
| 2026-12-05 | E122, E123, E124, E125, E126, E127, E128, E129 | E122, E123, E124, E125, E126, E127, E128, E129 integrada(s) em main via release/pos-2.10.4 | `cff3d7160b5f` |
| 2026-12-05 | E128 | publicada: main e tag productivity-tools--v2.13.0 em cff3d716, volta no remoto; cache 2.13.0 igual a tag, so .in_use a mais | `cff3d716` |
| 2026-12-05 | E128 | AC3: publicacao autorizada pelo dono em pessoa, volta 2.13.1 verificada e suite no Windows verde nos dois SHAs | `DEC-057` |
| 2026-12-05 | E128 | lote da 2.13.0 feito e relatado | `docs/reports/2026-12-05-E128-lote-2-13-0.md` |
| 2026-12-05 | E128 | relatorio do lote: custo -15,4% da base (meta 20 a 30% nao atingida), important 0 contra 1 da base e 0 da 2.12.0; revisor opus: AC1 e AC2 atendidos, publicar com condicoes | `docs/reports/2026-12-05-E128-lote-2-13-0.md` |
| 2026-12-04 | E128 | copia do token apagada ao fim do lote (DEC-054) | `DEC-054` |
| 2026-12-04 | E128 | lote pago na candidata: 3 validas, 0 invalidas, US$ 10,362109 de 18; trava fechou; custos 3,4430 3,4662 3,4529; sonnet 12 opus 5 haiku 34 a 36 | `cff3d716` |
| 2026-12-04 | E128 | trava de gasto com limites do E128 (18, 6, reserva 7, 3 validas, 2 invalidas); revisao opus achou 1 teste fragil, trocado; G2-G7 3630 testes, 0 falhas | `a5f2fab0` |
| 2026-12-04 | E128 | correcao: a coluna Contradiz da DEC-056 foi gravada com DEC-053 por engano; ela complementa e nao contradiz | `DEC-056` |
| 2026-12-04 | E128 | limites do lote fixados pelo delegado (DEC-056): teto 18, 6 por execucao, reserva 7, 3 validas, 2 invalidas fecham | `DEC-056` |
| 2026-12-04 | E128 | dono respondeu em pessoa: gasto ate US$ 18, token copiado so para o lote, publicacao depois do relatorio, historico como esta | `DEC-053` |
| 2026-12-04 | E128 | volta 2.13.1 local com conteudo da 2.12.0: G2-G7 3437 testes, 0 falhas; G8 Windows 3437, 3407 passam, 0 falhas | `fc990c1f` |
| 2026-12-04 | E128 | candidata 2.13.0: G2-G7 3623 testes, 0 falhas; G8 Windows 3623, 3593 passam, 0 falhas; revisao de publicacao opus sem bloqueio | `cff3d716` |
| 2026-12-04 | - | 2 pendências retiradas: (executor) Lote da 2.13.0 (até US$ 18) pede DEC de gasto (SRC-02); (user) E129: a retomada só reaproveita a medida se a execução foi cortada antes do relatório; paradas que chegam ao resultado final movem o alvo (relatório, registro de bloqueio) e medem de novo; cobrir pede… | `state.md` |
| 2026-12-04 | E128 | revisao da candidata 2.13.0 (opus alto) sem bloqueio; docs corrigidos (relancamento do coordinator, config.md); DEC-052: revisao final repetida na retomada real fica como limite | `f3519aaa` |
| 2026-12-04 | - | pendência retirada: (executor) Residuos E123/E124/E127: parada cedo absorveria estrategia na pasta do roadmap; doNow impreciso; commit sem assunto grava HEAD; coordinator.js folga 449; config.md nao avisa que passos mecanicos ignoram o ponteiro do CLAUDE.md; conferir agentes novos na sessao apos… | `state.md` |
| 2026-12-04 | E126 | discovery compacta na release branch: 11 para 4 fatias no roadmap real; 8 chamadas a menos por caminho de retomada no teste; revisao final opus sem bloqueio; G2-G7 3623 testes, 0 falhas; criterio 2 dado pelo delegado na spec | `1da5f8bc` |
| 2026-12-04 | E126 | spec aprovada pelo delegado do dono (opus) com 5 ajustes; criterio 2: a lista por caminho fecha e o escopo e a discovery compacta | `7696ac94` |
| 2026-12-04 | - | 2 pendências retiradas: (executor) E111: duas corridas raras no capture.mjs (trabalhador lento regrava job.json sem o estado do reapJob; prune entre o spawn e o registro do comando deixa orfao); (executor) E110: medir na primeira execucao real da 2.11.0 se o redirecionamento de stdin ainda casa com… | `state.md` |
| 2026-12-04 | E125 | DEC-051: fatia 3 cortada por tamanho (254.383 > 253.500); AC4 e AC5 nao entregues, mesmo com flow.test.mjs verde | `DEC-051` |
| 2026-12-04 | E125 | fatias 1 e 2 na release branch: carga unica, recheck por script no lugar do preflight, 59 para 51 chamadas no teste; revisao final opus sem bloqueio; G2-G7 3606 testes, 0 falhas; AC4 e AC5 nao entregues | `c4fa6c23` |
| 2026-12-04 | E125 | spec aprovada pelo delegado do dono (opus) com 4 ajustes: nonce separado na medida depois de conferencia recusada, retomada em dois casos, teste C1 mais forte, contexto da quality reaproveitada | `602d02d9` |
| 2026-12-04 | E124 | juntado aos residuos do E124 numa pendencia so (limite de pendencias) | `78e6e91c` |
| 2026-12-04 | E124 | 4 tarefas com revisao por tarefa, 2 testes de comportamento e revisao final opus sem bloqueio; AC3 humano atendido; DEC-050 (agente ausente do registro: so aviso no operator.md); G2-G7 3576 testes, 0 falhas; roadmap-release.js 252.679, release-specplan.js 76.448; publica na 2.13.0 | `78e6e91c` |
| 2026-12-04 | E124 | spec aprovada pelo delegado do dono (opus) com 7 ajustes: ressalva de leitura do CLAUDE.md, linhas de seguranca nos agentes novos, escrita do workflow-step, caso C4, citacao do roteamento, prompt da revisao de plano e teste estatico | `fcb63dc5` |
| 2026-12-04 | E123 | residuo do E123 juntado ao do E127 numa pendencia so (limite de pendencias) | `d1da3638` |
| 2026-12-04 | E127 | residuo do E127 juntado ao do E123 numa pendencia so (limite de pendencias) | `3d9e2d27` |
| 2026-12-04 | E123 | 4 tarefas com revisão por tarefa, 1 teste de comportamento do SKILL.md e revisão final opus sem bloqueio; DEC-048 (relatório no alvo não invalida) e DEC-049 (guarda só com nota ausente, só em run); G2-G7 3567 testes, 0 falhas; roadmap-release.js 252.016; publica na 2.13.0 | `d1da3638` |
| 2026-12-04 | E129 | 3 tarefas com revisão por tarefa e revisão final opus sem bloqueio; G2-G7 3526 testes, 0 falhas; roadmap-release.js 250.322; publica na 2.13.0; AC3 no lote pago | `8ea1191e` |
| 2026-12-04 | E127 | 5 tarefas com revisão por tarefa, 2 testes de comportamento do SKILL.md e revisão final opus (2 achados corrigidos); G2-G7 3516 testes, 0 falhas; coordinator.js 94.551 de 95.000; publica na 2.13.0 depois do lote pago | `3d9e2d27` |
| 2026-12-04 | E127 | DEC-047: ordem esperada de um teste das fatias ajustada à leitura paralela | `DEC-047` |
| 2026-12-04 | E127 | DEC-046: varredura com git status por passo e resposta ilegível devolve os passos ao commit | `DEC-046` |
| 2026-12-04 | E127 | Desvio do operator.md: E122 e E127, os dois Pesados, correram em paralelo sem arquivos em comum; a partir do E129 um card Pesado por vez | `feat/pos-2-10-4-E127` |
| 2026-12-04 | E129 | Plano de 3 tarefas aprovado pelo opus com 6 ajustes; card Pesado (roadmap-release.js) | `299707e2` |
| 2026-12-04 | E127 | DEC-045: fila gravada antes de cada lote; fecha a retomada com passo commitado e revisão pendente | `DEC-045` |
| 2026-12-04 | E122 | Notas menores adiadas pela revisão final: motivo spec-not-reused na linha do plano e parâmetro specSkip sem uso; base do checker tardia; falso novo com lista cortada em 10; comentário perto de roadmap-release.js:2258; record opcional em S_SETUP e S_SYNC | `docs/plans/pos-2-10-4-E122/plan.md` |
| 2026-12-04 | E122 | 9 tarefas com revisão por tarefa e revisão final opus sem bloqueio; G2-G7 3481 testes, 0 falhas; roadmap-release.js 249.993 de 251.000; publica na 2.13.0 | `73684f1f` |
| 2026-12-04 | E127 | Plano de 6 tarefas aprovado pelo opus com 9 ajustes; spec corrigida (ondas do critério 2 e limite codificado de 3.000 no commitBody) | `7e88b882` |
| 2026-12-04 | E127 | Spec aprovada pelo delegado opus com 3 ajustes (teste de morte no lote, apply com ok false, teste de comportamento do SKILL.md) | `28a21135` |
| 2026-12-04 | E122 | Nível: Pesado (reaproveita aprovação de revisão final gravada em estado) | `08ac999b` |
| 2026-12-04 | E122 | Plano aprovado pelo revisor opus com 9 ajustes aplicados; teto do card em 251.000 LF no roadmap-release.js | `08ac999b` |
| 2026-12-04 | E123 | Spec aprovada pelo delegado opus com 6 ajustes; sem os dois primeiros a parada cedo quase nunca dispararia; C4 removido por redundante | `f4c4d66f` |
| 2026-12-04 | E122 | Spec aprovada pelo delegado opus com 3 ajustes (teto ja decidido, guarda do campo at, base do checker nula) | `f760590c` |
| 2026-12-04 | E129 | Spec aprovada pelo delegado opus com 3 ajustes; plano depois da integracao do E122 (mesma linha) | `7e8de91d` |
| 2026-12-04 | E120 | confirmado pela DEC-037 | `DEC-037` |
| 2026-12-04 | E127 | teto decidido | `DEC-044` |
| 2026-12-04 | E127 | DEC-044: orcamento do coordinator.js em 95.000 LF; teste, regra e teste de documentacao mudados juntos, 82 testes, 0 falhas | `DEC-044` |
| 2026-12-04 | E121 | cenario fixo da 2.12.0 feito; resta o lote da 2.13.0 | `docs/reports/2026-12-04-E121-cenario-fixo-2-12-0.md` |
| 2026-12-04 | E121 | pacote publicacao 2.12.0 (E121) publicado em marketplace claude-play | `docs/reports/2026-12-04-E121-cenario-fixo-2-12-0.md` |
| 2026-12-04 | E121 | E121 integrada(s) em main via release/pos-2.10.4 | `4dd5e51aa700` |
| 2026-12-04 | E125 | Insumo do E121: no cenario fixo so a discovery sobrepos fatias; leitura com 2 fatias nao ganha com paralelismo | `docs/reports/2026-12-04-E121-cenario-fixo-2-12-0.md` |
| 2026-12-04 | E121 | AC3 passa (revisor opus) depois de 11 ajustes; E121 nao tem spec propria, criterios do card conferidos direto | `docs/reports/2026-12-04-E121-cenario-fixo-2-12-0.md` |
| 2026-12-04 | E121 | AC2 passa com ressalva (revisor opus): custo +1,2% na media e +3,8% na mediana da base; +6,6% contra so as limpas; retomada mais lenta | `docs/reports/2026-12-04-E121-cenario-fixo-2-12-0.md` |
| 2026-12-04 | E121 | AC1: publicacao autorizada pelo dono em pessoa, volta verificada e suite no Windows verde nos dois SHAs | `DEC-038` |
| 2026-12-04 | E121 | Cenario fixo na 2.12.0: 2 execucoes validas, US$ 8,266691 de 12, trava fechou o lote, sem sobras; copia do token apagada | `docs/reports/2026-12-04-E121-cenario-fixo-2-12-0.md` |
| 2026-12-04 | E112 | Criterio 3 cumprido: operator.md recomenda includeGitInstructions false; revisor opus aprovou com 3 ajustes; G2-G7 3450 testes, 0 falhas; publica na 2.13.0 | `4222a1df` |
| 2026-12-04 | E112 | DEC-043: criterio 3 passou a valer com o E105 e nao estava atendido na 2.11.0, que o deu como nao aplicavel; cumprimento tardio na release | `DEC-043` |
| 2026-12-04 | E105 | pacote tools do E105 na tag productivity-tools--v2.11.0 publicado em repositorio claude-play | `docs/reports/2026-12-04-sonda-prefixo-cache.md` |
| 2026-12-04 | E105 | E105 integrada(s) em main via release/pos-2.10.4 | `4dd5e51aa700` |
| 2026-12-04 | E105 | Copias do token apagadas ao fim do E121 e do E105 | `DEC-040` |
| 2026-12-04 | E105 | AC1 aprovado pelo revisor opus delegado com ajustes aplicados; criteria compared: none changed | `docs/reports/2026-12-04-sonda-prefixo-cache.md` |
| 2026-12-04 | E105 | Retrato do git e a causa: aciona o criterio 3 do E112 e o criterio 3 do E124; N12 deixa de depender fraco do N23 (DEC-027) | `docs/reports/2026-12-04-sonda-prefixo-cache.md` |
| 2026-12-04 | E105 | Sonda paga: 8 sessoes haiku, US$ 0,0153 de 1 (DEC-026); a piloto confirmou que a CLI funciona com a lista de ambiente | `docs/reports/2026-12-04-sonda-prefixo-cache.md` |
| 2026-12-04 | E121 | Execucao 1: uma repeticao, spec-load1-emit-slice0-retry2; trava pode-seguir com 3.00 | `DEC-042` |
| 2026-12-04 | E121 | Execucao paga 1 valida: US$ 4,109494, card integrado, haiku 51 sonnet 12 opus 5, peso 491 | `4dd5e51a` |
| 2026-12-04 | E121 | Limite: run-batch nao grava costUsd em tentativa invalida ou negada; a trava as soma pelo preco de tabela | `8ccb311c` |
| 2026-12-04 | E121 | G2-G7: 3449 testes, 0 falhas na 2a rodada; na 1a falhou capture.test.mjs:1999 (tempo, nao tocado) | `ab3833bc` |
| 2026-12-04 | E121 | Trava de gasto com limites por entregavel (E121: 12, 6, reserva 7, 2 validas); revisao opus pass | `74c9e7de` |
| 2026-12-04 | E105 | BLQ-2 resolvido: dono autorizou copiar o token de acesso para E121 e E105 | `DEC-040` |
| 2026-12-04 | E105 | coberta pela copia autorizada do token | `DEC-040` |
| 2026-12-04 | E121 | 2.12.0 publicada: main, tag e volta no GitHub; cache 2.12.0 igual a tag | `4dd5e51a` |
| 2026-12-04 | E119, E120 | pacote productivity-tools 2.12.0 (tag productivity-tools--v2.12.0) publicado em marketplace claude-play | `DEC-038` |
| 2026-12-04 | E119, E120 | E119, E120 integrada(s) em main via release/pos-2.10.4 | `4dd5e51a` |
| 2026-12-04 | E121 | Roteiro de publicacao escrito; publicacao, gasto e login aguardam o dono em pessoa | `be0d2b45` |
| 2026-12-04 | E121 | Volta 2.12.1: G2-G7 3399 testes, 0 falhas; G8 Windows 3399, 3369 passam, 0 falhas | `603c92e2` |
| 2026-12-04 | E121 | Candidata: G2-G7 3437 testes, 0 falhas; G8 Windows 3437, 3407 passam, 0 falhas, 30 pulados | `4dd5e51a` |
| 2026-12-04 | E121 | Revisao de publicacao: 2 achados na nota, confirmados e corrigidos; codigo sem bloqueante | `4dd5e51a` |
| 2026-12-04 | E121 | Level: Release (candidata 2.12.0) | `a1f4207c` |
| 2026-12-04 | E120 | Integrado na release; pai 246928 e filho 75181 caracteres LF; nada rodou no Workflow real | `7a9c07eb` |
| 2026-12-04 | E120 | Limite: spec diz sem medir que sonnet tem limite de taxa proprio; o cenario fixo do E121 e a guarda | `12ff53f3` |
| 2026-12-04 | E120 | Limite: sem orcamento de tokens, a discovery em paralelo sai como slice k: no answer e esconde a causa | `12ff53f3` |
| 2026-12-04 | E120 | Pares vermelho/verde de T2, T3 e T4 capturados na execucao, vermelho em assercao | `12ff53f3` |
| 2026-12-04 | E120 | Revisao por tarefa e do card (opus alto) sem bloqueante; G2-G7: 3437 testes, 0 falhas, 8 pulados | `12ff53f3` |
| 2026-12-04 | E120 | Level: Heavy (workflow, 5 tarefas) | `e4876d4c` |
| 2026-12-04 | E120 | Plano revisado (opus): aprovado com 4 ajustes menores, aplicados | `e4876d4c` |
| 2026-12-04 | E120 | Spec aprovada pelo delegado com 3 ajustes; preflight-early segue em serie (R1) | `d514ab70` |
| 2026-12-04 | E119 | coberta pelo nao fazer agora e pela DEC-015 | `DEC-015` |
| 2026-12-04 | E119 | Ressalva para o E121: run-batch recusa plugin sem release-specplan.js em todo estagio que confere bracos | `418259f2` |
| 2026-12-04 | E119 | Integrado na release; pai 246506 e filho 74735 caracteres LF; nada rodou no Workflow real | `433c679e` |
| 2026-12-04 | E119 | T5 vermelho 40 de 389 sem erro de importacao; T6 1 falha (AC4); T7 3 falhas (E25 AC3) | `DEC-036` |
| 2026-12-04 | E119 | T4 prova em assercao 0003/0004: 10 de 14 falham por assercao ou ENOENT do filho; verde exit 0 | `E119:T4:red-reconstructed-split-size` |
| 2026-12-04 | E119 | T4 dupla 0001/0002 (a que o gate le): em 4 arquivos falha de importacao do produto da tarefa, prova so a ausencia | `E119:T4:red-reconstructed` |
| 2026-12-04 | E119 | T2 e T3: o vermelho mostra so a ausencia do modulo criado, o mesmo que o plano espera | `DEC-036` |
| 2026-12-04 | E119 | Pares reconstruidos depois: os briefs dos implementadores sairam sem a linha CAPTURE | `DEC-036` |
| 2026-12-04 | E119 | Revisao por tarefa e do card (opus) sem bloqueante; G2-G7 no contêiner: 3430 testes, 0 falhas | `59f10ebe` |
| 2026-12-04 | E119 | Level: Heavy (workflow dividido e lib embutida, 8 tarefas) | `11ec15e4` |
| 2026-12-04 | E118 | Issues #16 e #32 fechadas com comentario; nota declara a remocao do agy | `DEC-035` |
| 2026-12-04 | E103, E104, E107, E108, E109, E110, E111, E112, E113, E114, E115, E116, E117, E118 | pacote productivity-tools 2.11.0 (tag productivity-tools--v2.11.0) publicado em marketplace claude-play | `DEC-035` |
| 2026-12-04 | E103, E104, E107, E108, E109, E110, E111, E112, E113, E114, E115, E116, E117 | E103, E104, E107, E108, E109, E110, E111, E112, E113, E114, E115, E116, E117 integrada(s) em main via release/pos-2.10.4 | `82c1935a8e69` |
| 2026-12-04 | E119 | Plano de 8 tarefas na branch; revisor opus aprovou com 3 bloqueantes e 5 menores, aplicados | `11ec15e4` |
| 2026-12-04 | E119 | DEC-034: plano do E119 liberado na branch, sem implementar nem integrar | `DEC-034` |
| 2026-12-04 | E119 | Spec aprovada pelo delegado com 3 ajustes; ganho medido 41360 caracteres LF, acima dos 15000 da DEC-008 | `18193f28` |
| 2026-12-04 | E118 | Volta 2.11.1 local com conteudo da 2.10.4: G2-G7 no Linux e G8 no Windows (3363 testes, 0 falhas) | `021e212b` |
| 2026-12-04 | E118 | Candidata 2.11.0 revisada e verde: G2-G7 no Linux e G8 no Windows (3399 testes, 0 falhas) | `82c1935a` |
| 2026-12-04 | - | pendência retirada: (executor) Passo 6 do SKILL.md: resumeWith mostrado carrega fingerprint que nao se mostra; retomada sem resumeWith nao tem pergunta que cubra o sinal da pessoa | `state.md` |
| 2026-12-04 | - | pendência retirada: (executor) Restos de texto para card futuro: comentário '--page stays for the agy bridge' em flow.test.mjs e fallback ask_question em spec-writer e plan-writer | `state.md` |
| 2026-12-04 | E118 | Correcoes da revisao Release integradas; re-revisao opus aprovou; criterio 4 cumprido nos dois documentos; gates 3399/3391/0; teste de comportamento do passo 6 passou nos 5 criterios | `e2de45f9` |
| 2026-12-04 | E118 | Verificacao confirmou os tres bloqueios; delegado opus decidiu as correcoes e aprovou, com ajustes, as revisoes de spec e plano do E107 e do E113 (DEC-021) | `0cc13724` |
| 2026-12-04 | - | pendência retirada: (dono) O relatório de métricas de 2026-11-30 fica fora do git; no WSL está excluído em .git/info/exclude | `state.md` |
| 2026-12-04 | - | pendência retirada: (dono) E111 H1: sonda de destacamento no Git Bash do Windows (no win32 o capture bloqueia como antes) | `state.md` |
| 2026-12-04 | E118 | Revisao Release em tres leituras opus: E111, E105 e E115 aprovados por tarefa; tres bloqueios (criterio 4, decision-delegate e DEC-019, textos E113 x E112) em verificacao | `29e6c7ec` |
| 2026-12-04 | E118 | Candidata 29e6c7ec: criterios 1 e 3 verdes; suite no Windows (G8) 3398 testes, 0 falhas, 30 pulados, 294 s | `29e6c7ec` |
| 2026-12-04 | E112 | R7: a duracao G1 do N07 fica fora do card; coberta pelo durationMs do capture.mjs lido pelo coletor do N01, senao backlog | `712a3f47` |
| 2026-12-04 | E112 | Teste de comportamento nos textos finais: nenhum item sem nome, sem quinta pergunta, sem vetor pronto. AC3 nao se aplica (E105 bloqueado) | `712a3f47` |
| 2026-12-04 | E112 | Delegado opus aprovou a segunda revisao do plano (tarefa ja commitada na lista, run seguinte) | `3e32c25c` |
| 2026-12-04 | E112 | Integrado; final opus aprovou na terceira rodada e as 4 revisoes por tarefa passaram; gates 3398/3390/0 | `712a3f47` |
| 2026-12-04 | E112 | Delegado opus aprovou a revisao de spec e plano apos a final (run seguinte, nomeacao, sondas fora da raiz, verificacao da tarefa 5 trocada pelo teste da CLI: sem release.config.json o roadmap real sai 1) | `03068fb9` |
| 2026-12-04 | - | Cobertura do desvio (delegado opus): a revisao Release do E118 revisa tarefa a tarefa esses diffs (E107 teve a por tarefa dentro da final); prioridade E111, E105, E115, E107, E109, E113. E112 recebe task-reviewer antes de integrar | `af44e375` |
| 2026-12-04 | - | Desvio do nivel Pesado: E105, E107, E109, E111, E113 e E115 integraram sem task-reviewer por tarefa | `af44e375` |
| 2026-12-04 | E116 | Integrado; revisao final opus sem bloqueios; gates 3349/3341/0; observacao: falha impressa so em stderr nao e coberta pela regra de ler o arquivo de stdout (ja era assim) | `6a47c629` |
| 2026-12-04 | E116 | Plano aprovado pelo delegado opus; nivel Leve (2 tarefas, sem caminho sensivel nem efeito externo) | `abfa3992` |
| 2026-12-04 | - | pendência retirada: (dono) E105: sessões pagas da sonda pedem login numa configuração descartável; a DEC-032 valia só para o E104 (cópia já apagada). Falta sua autorização (copiar o token da sessão de novo, ou fazer o login em pessoa) | `state.md` |
| 2026-12-04 | E105 | BLQ-2 aberto: H1: login da configuracao descartavel da sonda do prefixo, so o dono (a copia de token autorizada pelo DEC-032 nao se estende a este card) | `28acf3fd` |
| 2026-12-04 | E105 | Arnes da sonda integrado na release; revisoes opus (correcao e seguranca) aprovaram apos duas rodadas; gates 3343/3335/0; nenhuma sessao paga rodou; a lista de ambiente omite SHELL, USER e proxy, a sessao piloto precisa confirmar que a CLI funciona | `28acf3fd` |
| 2026-12-04 | E105 | Revisao da spec e do plano apos as revisoes finais aprovada pelo delegado opus com 7 ajustes aplicados | `2376ff85` |
| 2026-12-04 | E111 | Integrado; revisao final opus aprovou na terceira rodada (sinal a grupo alheio e orfao no grupo corrigidos); residuos: descendente fora do grupo sobrevive ao prazo, membros restantes se o trabalhador morre apos o lider (R10); H1 no Git Bash do Windows pendente | `20dc7b0d` |
| 2026-12-04 | E107 | AC1 verde apos o ajuste do R4: contexto do primeiro pedido do decision-delegate caiu para 5610 tokens (teto 16000); antes 17092 e 17224 | `88065945` |
| 2026-12-04 | E107 | Ajuste do R4 integrado (omitClaudeMd e linha que manda ler o CLAUDE.md quando a questao pede), revisao opus sem bloqueio; AC1 a medir de novo na proxima decisao delegada | `bddc4807` |
| 2026-12-04 | E107 | AC1 medido pelo coletor: contexto do primeiro pedido 17092 tokens, acima de 16000 (vermelho); segue o ajuste do ruling R4, omitClaudeMd | `5569f413` |
| 2026-12-04 | E116 | Spec aprovada pelo delegado com 1 ajuste aplicado (caso c do AC2) | `e5692a94` |
| 2026-12-04 | E112 | Plano aprovado pelo revisor opus com 4 ajustes aplicados; execucao em worktree propria | `29d00c8c` |
| 2026-12-04 | E115 | Integrado reduzido (DEC-033): revisao final opus sem bloqueio; residuo aceito, gate verde com outro runner na mesma captura conta so o vitest | `28a56a75` |
| 2026-12-04 | E107 | Integrado; revisao final opus cobrindo as duas tarefas aprovou sem bloqueio (a revisao por tarefa do nivel Pesado foi feita na mesma chamada); AC1 pendente da proxima decisao delegada | `0a1fe607` |
| 2026-12-04 | E113 | Integrado; revisao final opus aprovou na terceira rodada (resultado cortado e limpeza de caminhos corrigidos); AC2 aprovado por teste de comportamento com juiz opus; residuos aceitos: apostrofo encerra o caminho, nome final com espaco mostra a cauda | `74657891` |
| 2026-12-04 | E105 | Plano aprovado pelo revisor opus com ajustes aplicados; tarefa 6 so pelo orquestrador depois do login do dono | `9aab9ccc` |
| 2026-12-04 | E107 | Plano aprovado pelo revisor opus com ajustes aplicados; execucao em worktree propria | `6f046b83` |
| 2026-12-04 | E111 | Sonda de destacamento passou: run com wait-max 1 saiu 3, trabalhador e comando vivos apos a chamada, wait posterior saiu 0 com a linha assinada; H1 no Git Bash do Windows segue pendente | `5f88f6f8` |
| 2026-12-04 | E115 | Nível: Pesado (test-extract.mjs, script de evidência) | `a6f1e475` |
| 2026-12-04 | E113 | Nível: Pesado (4 tarefas ou mais, SKILL.md e operator.md) | `70b334b2` |
| 2026-12-04 | E112 | Nível: Pesado (autorizações e efeitos externos) | `9a959e40` |
| 2026-12-04 | E111 | Nível: Pesado (capture.mjs, script de evidência) | `c9855b59` |
| 2026-12-04 | E107 | Nível: Pesado (definição de agente, caminho sensível) | `d1973930` |
| 2026-12-04 | E105 | Nível: Pesado (efeito externo X1) | `43b2aa34` |
| 2026-12-04 | E112 | Spec aprovada pelo delegado opus com 9 ajustes aplicados | `9a959e40` |
| 2026-12-04 | - | strategy v1.3: absorbs DEC-033; E115 reduzido, REQ-064 fora de escopo | `docs/plans/2026-12-04-roadmap-pos-2-10-4.md` |
| 2026-12-04 | E115 | DEC-033 recorded: vitest só no verde no test-extract | `decisions.md` |
| 2026-12-04 | E129 | strategy v1.2: card novo E129 (Should, nao bloqueante), E124 depende dele; aprovada pelo delegado do dono (revisor opus do documento do E104); absorve nenhuma DEC | `docs/plans/2026-12-04-roadmap-pos-2-10-4.md` |
| 2026-12-04 | - | REQ-080 added: a medida antecipada da retomada reaproveita o prep que a parada gravou | `requirements.md` |
| 2026-12-04 | - | SRC-06 added: relatório da linha de base da 2.10.4 (E104) | `docs/reports/2026-12-04-E104-linha-de-base-2-10-4.md` |
| 2026-12-04 | E105 | Spec aprovada pelo delegado opus com ajustes; H1 (login) reservado ao dono | `43b2aa34` |
| 2026-12-04 | E104 | E104 integrado; AC2 aprovado pelo delegado opus com ajustes aplicados; reuso do E102 nao observado tem causa apurada, card novo E129 a abrir | `9f6c499e` |
| 2026-12-04 | E107 | Spec aprovada pelo delegado opus com ajustes: o agente de decisoes fica sem Bash | `d1973930` |
| 2026-12-04 | E104 | Lote pago fechado: 3 validas, US$ 12,254656 de 18, sobras 0, lote-gate fechar (exit 3); copia do token apagada e worktree da tag removida | `e08340c8` |
| 2026-12-04 | E113 | Plano do E113 aprovado pelo delegado opus com ajustes aplicados | `e75f9634` |
| 2026-12-04 | E111 | Plano do E111 aprovado pelo delegado opus com ajustes aplicados | `e75f9634` |
| 2026-12-04 | E109 | E109 integrado; revisão final sem bloqueio; AC2 passou no teste de comportamento e reteste; a linha Heavy diverge da letra do desenho (as duas lentes substituem lens: all) | `2d5f232c` |
| 2026-12-04 | E109 | strategy v1.1: nível do E109 no card | `docs/plans/2026-12-04-roadmap-pos-2-10-4.md` |
| 2026-12-04 | E115 | Plano do E115 aprovado pelo delegado opus com ajustes aplicados | `9818e2b9` |
| 2026-12-04 | E111 | Specs E111, E113 e E115 aprovadas pelo delegado opus com ajustes aplicados; E111 H1 fica sem bloqueio (sonda no Git Bash do Windows com a pessoa) | `9ee299f4` |
| 2026-12-04 | E109 | Plano do E109 aprovado pelo delegado opus com ajustes aplicados; ele aprova a revisão v1.1 da estratégia (linha do nível no card) depois do merge | `6d052f45` |
| 2026-12-04 | E110 | E110 merged into release/pos-2.10.4; pre-merge ok, G2-G7 verdes (G7 3222/3214/0/8), reuse true; revisão final opus achou 2 defeitos nos contratos dos agentes, corrigidos em 27dc9623 | `ef79c784` |
| 2026-12-04 | E114 | E114 merged into release/pos-2.10.4; pre-merge ok, G2-G7 verdes (G7 3213/3205/0/8), reuse true; revisão passou sem achado bloqueante | `d01dcf40` |
| 2026-12-04 | E108 | Revisão achou F1 (--against ok sem nada lido) e F2-F4; delegado opus mandou aplicar os quatro, com desvio R9 (diferença relativa \|a-b\|/\|b\|) | `ae110f58` |
| 2026-12-04 | E108 | E108 merged into release/pos-2.10.4; pre-merge ok, G2-G7 verdes (G7 3204/3196/0/8), reuse true. Critério 2 sobre a execução 2.8.0 guardada: maxRelDiff 0, ok true | `5a77a9b7` |
| 2026-12-04 | E110 | Plano do E110 aprovado com ajustes aplicados; E108, E110 e E114 em execução em worktrees próprias | `9de5e6d5` |
| 2026-12-04 | E108 | Planos do E108 e do E114 revisados pelo delegado opus (aprovados com ajustes), ajustes aplicados; execução iniciada | `71017e75` |
| 2026-12-04 | E109 | Spec E109 aprovada pelo delegado opus com 4 ajustes aplicados; H1 (esforço do revisor no Leve) fica com a pessoa, contorno: esforço alto | `71fde01f` |
| 2026-12-04 | E108 | Specs E108, E110 e E114 aprovadas pelo delegado opus com ajustes aplicados; spec-tool 0 erros. Os três rodam em paralelo; integração E108, E114, E110, E109 | `98432f11` |
| 2026-12-04 | E104 | E104 tarefas 7 e 8: superpowers 7.0.0 bb92a777 na configuração descartável; roteiro sem custo 15/15 verde (tools 677/675/0/2); lote pago iniciado sob a DEC-031 | `cea1ff05` |
| 2026-12-04 | E104 | E104 Parte 1 (tarefas 1-6, tools/measure) merged into release/pos-2.10.4; pre-merge ok, G2-G7 verdes (G7 3175/3167/0/8), reuse true; revisão achou F1 e F2 (bloqueantes), F3, F5, F6 e F7, todos corrigidos. Faltam as tarefas 7-9 (superpowers fixo, roteiro sem custo, lote pago) | `6a9ff9da` |
| 2026-12-04 | E117 | E117 merged into release/pos-2.10.4; pre-merge ok, G2-G7 verdes (G7 3150/3142/0/8), reuse true; smoke AC1 exit 0; revisão da tarefa passou com um achado menor (comando de versão que falha escrevendo em stdout não vira erro) | `de695580` |
| 2026-12-04 | E103 | pendência retirada: (executor) Conferir os testes pulados em cada ambiente (ver a linha de base dos gates) e regravar as linhas de base depois do primeiro card | `e3e07de6` |
| 2026-12-04 | E103 | Linhas de base pós-E103: G1 3142 testes, 3135 pass, 0 fail, 7 skipped, 42 s; G2 58 OK; G7 3134 pass, 8 pulados, 41 s; G8 3140 pass, 2 skipped, 296 s. 1ª rodada do G8 deu EADDRINUSE com testes do WSL em paralelo | `d110d4446ad99430e1affad0edcd83242e0b9ee8` |
| 2026-12-04 | E117 | AC2 do E117 conferido: health-report --wsl mostra 'WSL version: 3.0.5.0' e lista /mnt/c e /mnt/d | `4beb5086` |
| 2026-12-04 | E103 | E103 merged into release/pos-2.10.4; G2-G7 verdes e pre-merge ok; reuse true, árvores 5439310b iguais; revisão final opus passou, AC1-AC5; remoção conferida (R7: 3 arquivos pyTest ausentes no HEAD, nomes fora da saída do G7); SKILL.md do coordinator 5814 -> 4062 B | `e3e07de6` |
| 2026-12-04 | E103 | E103 plano revisado por opus, ruling R7 do delegado aplicada, execução iniciada | `docs/plans/pos-2-10-4-E103/plan.md` |
| 2026-12-04 | E104 | E104 e E117: planos escritos e execução iniciada em worktrees próprias | `docs/plans/pos-2-10-4-E104/plan.md` |
| 2026-12-04 | E104 | E104 spec aprovada pelo delegado opus com ajustes; DEC-031 e DEC-032 registradas; configuração descartável autenticada com o token copiado | `docs/plans/pos-2-10-4-E104/spec.md` |
| 2026-12-04 | E117 | E117 spec escrita e aprovada pelo delegado opus | `docs/plans/pos-2-10-4-E117/spec.md` |
| 2026-12-04 | E103 | E103 spec escrita e aprovada pelo delegado opus | `docs/plans/pos-2-10-4-E103/spec.md` |
| 2026-12-04 | E108 | Execução 2.8.0 legível para a conferência de totais: existe, com cópia privada fora do git | `docs/plans/2026-12-03-plano-release-pos-2-10-4.md` |
| 2026-12-04 | - | G7 e G8 medidos sobre 51b2047 e transporte do SHA candidato do WSL ao Windows sondado sem remoto; linhas de base na tabela de gates | `51b2047` |
| 2026-12-04 | - | Roadmap criado | `../2026-12-04-roadmap-pos-2-10-4.md` |
<!-- /roadmap:log -->
