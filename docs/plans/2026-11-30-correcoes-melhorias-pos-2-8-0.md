# Plano de correções e melhorias do productivity-tools após a 2.8.0

Data: 2026-11-30. Árvore lida: `plugins/productivity-tools` com `"version": "2.8.0"` em `plugins/productivity-tools/.claude-plugin/plugin.json`. A priorização mediu `roadmap-release.js` em 278566 caracteres LF e `coordinator.js` em 88569. A trava de 284500 e a folga de 5934 são as que os relatórios de 2026-11-30 já publicaram; este plano não mediu custo nem duração de novo.

O plano agenda correções e melhorias. Não altera o plugin, não cria roadmap, não sobe versão e não autoriza o acoplamento do agy. Esse acoplamento só entra com pedido direto do dono (regra de 2026-11-22). Onde um item tem par agy, o lado JS está agendado e o porte agy fica marcado.

## Comentário de 2026-11-30: decisões tomadas depois deste plano

O texto das demais seções é o retrato anterior ao roadmap e não foi reescrito. Onde ele divergir, vale o roadmap: a [estratégia v1.1](2026-11-30-roadmap-pos-2-8-0.md) e as [decisões](roadmap-pos-2-8-0/decisions.md).

Decisões do dono:

- **P23, dividir `roadmap-release.js`:** respondida. O arquivo não é dividido nem extraído neste roadmap (DEC-023). A [sonda de `workflow()`](../reports/2026-11-30-sonda-composicao-workflows.md) achou a composição viável com condições; ela vira candidata a um roadmap próprio quando o tamanho medido mais os tetos restantes passar de 289.999.
- **Ordem das ondas:** a onda B está liberada em paralelo com a A; dentro do `.js` a série segue na ordem dos IDs (DEC-024).
- **Item 15 da triagem:** entra no E78, junto do P12: a ação `decision` passa a pedir o ID da DEC. Vale no lugar do trecho que dá o caminho `notes` como coberto pela 2.8.0 (DEC-025).
- **Paralelismo de tarefas e fila de integração dentro do `.js`,** parte ligada ao P6: fora do escopo (DEC-026). A fila de integração do modo Agent segue no E74 (DEC-015).

Decisões do delegado (opus) que mudam itens deste plano:

- **Fora do escopo:** P28 (DEC-011), P51 (DEC-012) e a parte `add-decision --decision` do P19, que já existe (DEC-022).
- **P2 (E72):** aceito por número de chamadas, sem meta em dólar (DEC-018).
- **P11 (E77):** para quando a correção muda o conteúdo ou o número de uma tarefa commitada (DEC-013).
- **P13 (E83):** inclui também `--brief`, `tailOf` sobre JSON, o diff de passo `noCommit` e `final-reviewer.md` (DEC-014).
- **P14 (E79):** mira o diff cru da revisão final e o `git log -p` de reserva; `committed_before` já existe no agy (DEC-013).
- **P30 (E89):** payload em arquivo só se a falha for reproduzida neste repositório (DEC-010).
- **P55 (E95):** entra com prioridade Could, depois do C5 no E93 (DEC-017).
- **Publicação e agy:** duas versões, no E84 e no E97 (DEC-008); o acoplamento agy segue não autorizado (DEC-004).

## Fontes

As notas abaixo estão na ordem em que foram produzidas: quatro análises, a consolidação e a priorização. Ficavam num diretório temporário e não existem mais; aqui ficam só os nomes.

1. `analise-diagnostico-pos-2-7-0.md`
2. `analise-metricas-pos-2-8-0.md`
3. `analise-triagem-pendencias.md`
4. `analise-issues-github.md`
5. `consolidacao.md`
6. `priorizacao-2.8.0.md`

PT-* são itens do relatório de métricas. Não são issues do GitHub de `odeciojunior/claude-play`. As issues abertas lidas em 2026-11-30T12:37:37Z são 15, 16, 20, 32, 34, 36, 38, 39, 41 e 42.

## Pergunta ao dono

Dividir `roadmap-release.js` continua decisão do dono (DEC-006). Com 278566 caracteres LF e 5934 de folga até 284500, este plano não autoriza o split e não o usa como passo 1. O trabalho da onda A e da onda B segue sem essa resposta. O paralelismo dentro de `roadmap-release.js`, uma via de CAND-R6, espera a resposta. Se o teto de uma spec da onda C passar da folga, essa spec volta ao dono. CAND-R1 está agendado na prioridade 23 como essa pergunta, para "aumentar qualidade das entregas", "aumentar performance", "reduzir tempo de execução das entregas" e "reduzir custo das entregas".

## Como a ordem serve os quatro resultados

A onda A começa pelo que a árvore ainda faz fora do monólito e que a priorização ligou a "reduzir custo das entregas", "aumentar performance" ou "reduzir tempo de execução das entregas": o `spawn` de `capture.mjs` sem fallback de `.bat`, os cinco `script-runner` haiku por commit, a revisão serial `owed[0]` e o resumo de plano que mente o tier quando `gate` é falso.

A onda B protege o estado da entrega. CAND-C1 é o primeiro edit no `.js`: o `plan-fix` recarrega o plano sem `frozenTaskDiffs`. O objetivo dessa onda é "aumentar qualidade das entregas".

A onda C guarda o restante que a leitura da 2.8.0 ainda mostrou aberto, inclusive os cortes de custo e de tempo que moram no monólito (baseline sem nome de teste, nota que apaga o reuso da spec, `testFirstGap` interno, cópias haiku). A onda D fecha documentação e CLI.

Números de dólar e de minuto, quando aparecem num item, são os do diagnóstico de 2026-11-29 ou do relatório de métricas de 2026-11-30. Não são medida nova.

## Onda A

Fora de `roadmap-release.js`. Cada item desta onda corta custo, tempo ou performance da entrega sem esperar a divisão do monólito.

### P1. CAND-PT-031

- Prioridade: 1
- Candidato de origem: CAND-PT-031
- Área: plugins/productivity-tools/scripts/capture.mjs
- Eixo: reduzir custo das entregas, aumentar performance
- Trabalho: Resolver `.bat` / `PATHEXT` no `spawnSync` de `capture.mjs` e cair para `--bash` no exit 9009. O relatório de métricas de 2026-11-30 afirma que toda primeira captura `python` da E12 (T10–T25) e da E13 (T1–T10) falhou com 9009.
- Árvore 2.8.0: não há `9009`, `PATHEXT` nem queda para `--bash` nesse spawn.

### P2. CAND-R2

- Prioridade: 2
- Candidato de origem: CAND-R2
- Área: plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js
- Eixo: reduzir custo das entregas, aumentar performance, aumentar qualidade das entregas
- Trabalho: Trocar a sequência haiku de status, add, commit, log e `rev-parse` em `commitSteps` por um script com saída curta. O diagnóstico de 2026-11-29 afirma que, no E11, papéis `sonnet` de cerimônia somaram US$ 2,6212 de US$ 2,9510.
- Árvore 2.8.0: a citação 1604–1628 não está velha; cada passo a commitar ainda dispara vários `script-runner` haiku (status, add, commit, log e, se limpo, `rev-parse`).

### P3. CAND-R5a

- Prioridade: 3
- Candidato de origem: CAND-R5a
- Área: plugins/productivity-tools/lib/progress-state.mjs
- Eixo: reduzir tempo de execução das entregas
- Trabalho: Fazer `nextAction` devolver a onda de `review-owed`, não só `owed[0].n`.
- Árvore 2.8.0: `owed` filtrado e ordenado, e o retorno é só `owed[0].n`. A linha 151 da consolidação continua certa.

### P4. CAND-PT-044

- Prioridade: 4
- Candidato de origem: CAND-PT-044
- Área: plugins/productivity-tools/scripts/plan-tool.mjs
- Eixo: aumentar qualidade das entregas, reduzir custo das entregas
- Trabalho: Parar de imprimir tier de revisão quando `gate` é falso, e alinhar o passo que hoje vai a `pass` sem revisão. O relatório de métricas afirma que, na emenda-e13-caso1, forçar `gate: true` pagou `opus` nas 4 tarefas.
- Árvore 2.8.0: o resumo imprime `reviewTier` e não carrega `gate`; com `gate` falso o passo vai a `pass` sem revisão.

### P5. CAND-R3

- Prioridade: 5
- Candidato de origem: CAND-R3
- Área: plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js
- Eixo: reduzir tempo de execução das entregas, aumentar performance
- Trabalho: No portão da onda, rodar a suíte ligada aos arquivos alterados e deixar a suíte longa para o `finalGate`. O diagnóstico de 2026-11-29 afirma portões de 4–9 min, um alvo abaixo de 1 min e uma economia de 15–35 min em planos de 4–7 ondas. O relatório de métricas de 2026-11-30 soma essa mesma faixa a R3 e a R5a.
- Árvore 2.8.0: o portão da onda roda o comando de teste inteiro (`testCmd()`); não há suíte ligada aos arquivos da onda nem suíte longa só no `finalGate`.

### P6. CAND-R6

- Prioridade: 6
- Candidato de origem: CAND-R6
- Área: plugins/productivity-tools/skills/roadmap-release/SKILL.md
- Eixo: reduzir tempo de execução das entregas, aumentar performance, reduzir custo das entregas
- Trabalho: Documentar execução na árvore de desenvolvimento (`--plugin-dir` não está no preflight) e trocar os sync merges por uma fila de integração. O paralelismo dentro de `roadmap-release.js` espera a pergunta de CAND-R1. O diagnóstico afirma 9 sync merges na onda de 4 branches e 14 no total.
- Árvore 2.8.0: não localizei `--plugin-dir`. Delegar ondas ao coordinator e a fila de integração seguem por fazer. O paralelismo dentro de `roadmap-release.js` espera a pergunta de CAND-R1; o resto deste id não espera.

### P7. CAND-R4

- Prioridade: 7
- Candidato de origem: CAND-R4
- Área: plugins/productivity-tools/skills/roadmap-tracker/ e plugins/productivity-tools/skills/plan-coordinator/
- Eixo: aumentar qualidade das entregas, reduzir tempo de execução das entregas
- Trabalho: Criar o pré-merge do modo Agent que recupere as checagens do Workflow. O bloco `roadmap:pending` do pós-2.7.0 já está vazio; esse dreno não entra de novo.
- Árvore 2.8.0: o pending da 2.7.0 esvaziou; não há pré-merge do modo Agent que recupere as checagens do Workflow.

### P8. CAND-R8

- Prioridade: 8
- Candidato de origem: CAND-R8
- Área: plugins/productivity-tools/skills/spec-writer/SKILL.md, plugins/productivity-tools/skills/plan-writer/SKILL.md e tools/measure/session-metrics.mjs
- Eixo: reduzir custo das entregas, aumentar qualidade das entregas, aumentar performance
- Trabalho: Enxugar o que `spec-writer` e `plan-writer` obrigam a reler e gravar `duration_ms` e contagem de ferramentas em `tools/measure/session-metrics.mjs`. O diagnóstico afirma 73,4% das linhas inseridas em spec e plano.
- Árvore 2.8.0: não localizei `duration_ms` nem contagem de ferramentas em `session-metrics.mjs`. O CLI ao vivo de `journal.jsonl` é CAND-PT-012, não este.

### P9. CAND-PT-043

- Prioridade: 9
- Candidato de origem: CAND-PT-043
- Área: plugins/productivity-tools/agents/implementer.md
- Eixo: aumentar performance
- Trabalho: Mandar o implementer gravar o script pela ferramenta de escrita. A proibição solta de heredoc em `R_NOCOMMIT` não chega a `buildImplPrompt`.
- Árvore 2.8.0: não localizei proibição de heredoc em `implementer.md`, e o arquivo também não manda gravar o script pela ferramenta de escrita. `R_NOCOMMIT` ainda diz "no heredoc" sem essa ordem, no texto de spec e de plano. `RULE_TMP` na linha 2014 já junta as duas frases, mas entra no briefing comum, não em `buildImplPrompt` (linha 639).

### P10. CAND-PT-018

- Prioridade: 10
- Candidato de origem: CAND-PT-018
- Área: plugins/productivity-tools/agents/
- Eixo: reduzir custo das entregas, aumentar qualidade das entregas
- Trabalho: Pedir conferência ruling a ruling do teste externo e uma sonda barata antes de gastar cota.
- Árvore 2.8.0: não localizei conferência ruling a ruling do teste externo nem sonda barata antes da cota.

## Onda B

Correções pequenas de estado e de qualidade alta. CAND-C1 abre a onda. Nenhuma espera a resposta sobre dividir o arquivo.

### P11. CAND-C1

- Prioridade: 11
- Candidato de origem: CAND-C1
- Área: plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js
- Eixo: aumentar qualidade das entregas
- Trabalho: No `plan-fix`, reutilizar `frozenTaskDiffs` e parar se uma tarefa já commitada mudar de número. O lado agy só com pedido do dono.
- Árvore 2.8.0: a faixa 2836–2865 da triagem andou. O laço do autor, linha 2790, ainda chama `frozenTaskDiffs` quando `frozen`. O reload do `plan-fix` faz `planLoad = again` sem esse diff e pode renumerar tarefa já commitada. agy: só com pedido do dono.

### P12. CAND-C2

- Prioridade: 12
- Candidato de origem: CAND-C2
- Área: plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js:2156
- Eixo: aumentar qualidade das entregas
- Trabalho: Gravar a decisão do dono vinda de `approve-ruling` e de `human-input` com origem do dono e `Contradiz` preenchido. O caminho `notes` da ação `decision` já manda registrar a DEC no tracker antes. Lado agy só com pedido do dono.
- Árvore 2.8.0: o caminho `notes` da ação `decision` já manda gravar DEC do dono no tracker antes. `approve-ruling` e `human-input` ainda devolvem a decisão em `notes`, e `DECIDE` diz que decisão só em `notes` seria gravada como do executor. agy: só com pedido do dono.

### P13. CAND-C3a

- Prioridade: 13
- Candidato de origem: CAND-C3a
- Área: plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js
- Eixo: aumentar qualidade das entregas
- Trabalho: Passar `-C` nas medidas de `coordinator.js` que ainda chamam `git` solto e tirar a evidência do git-dir compartilhado. Lado agy só com pedido do dono.
- Árvore 2.8.0: o prompt final já aponta `review-package` e `pt-evidence` no git-dir; a revisão de passo e as medidas ainda misturam `git` sem `-C`. agy: só com pedido do dono.

### P14. CAND-C3b

- Prioridade: 14
- Candidato de origem: CAND-C3b
- Área: plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js:671
- Eixo: aumentar qualidade das entregas
- Trabalho: Trocar o `git log -p` cru pelo pacote de revisão e incluir `committed_before`. A frase "to run before it on resume" sai junto. Lado agy só com pedido do dono.
- Árvore 2.8.0: não localizei `committed_before`. O diff cru e a frase da pendência 4 continuam. A triagem põe este item depois de C2. agy: só com pedido do dono.

### P15. CAND-C4

- Prioridade: 15
- Candidato de origem: CAND-C4
- Área: plugins/productivity-tools/skills/plan-coordinator/scripts/progress.mjs:123-135 e plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js:2741
- Eixo: aumentar qualidade das entregas
- Trabalho: Quando `emitPlan` recusar um plano antigo, dizer a regra nova em `progress.mjs`. A mensagem `infra` de `planLoadFail` é o outro lado do mesmo card, distinta de CAND-PT-013.
- Árvore 2.8.0: erro de check que não é `id-invalid` segue como plano mudado (`planChanged`). A linha 2741 não está velha: qualquer falha de carga, inclusive `cover-unknown` de `plan-tool.mjs:487`, vira falha `infra`. Não é o mesmo defeito que CAND-PT-013: aqui o sintoma é a classificação; lá é o plano antigo no diff congelado.

### P16. CAND-PT-013

- Prioridade: 16
- Candidato de origem: CAND-PT-013
- Área: plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js:2741 e o load congelado nas linhas 2779–2789
- Eixo: reduzir tempo de execução das entregas
- Trabalho: Não usar o plano antigo como diff congelado quando o emit seguinte cai em `cover-unknown`.
- Árvore 2.8.0: a linha 2741 é a mesma de CAND-C4, e o defeito não é o mesmo. O plano velho entra no diff congelado; se o emit seguinte cai em `cover-unknown`, `planLoadFail` aborta em `infra`.

### P17. CAND-PT-042

- Prioridade: 17
- Candidato de origem: CAND-PT-042
- Área: plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js
- Eixo: aumentar qualidade das entregas
- Trabalho: Gravar `reviews.md` depois que `branchGates` preencher os portões.
- Árvore 2.8.0: o log de revisão é gravado antes de os portões da branch encherem `out.gates`.

### P18. CAND-PT-039

- Prioridade: 18
- Candidato de origem: CAND-PT-039
- Área: plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js:3015-3048
- Eixo: aumentar qualidade das entregas
- Trabalho: Registrar o estado antes de sair por autorização ou por `BLOCKED` numa tarefa externa.
- Árvore 2.8.0: a espera de autorização (`:3021`) e o `BLOCKED` (`:3045`) saem antes de `recordRun`; não há `recordStatus` nem `planOnly` nem `verify-run` nesse retorno.

### P19. CAND-PT-015

- Prioridade: 19
- Candidato de origem: CAND-PT-015
- Área: plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js:2902 e a montagem de inflight-add na linha 1037
- Eixo: aumentar qualidade das entregas
- Trabalho: Não rebaixar a falha de gravação do estado para `concern` sem deixar o `inflight-add` feito, e aceitar `add-decision --decision`.
- Árvore 2.8.0: falha do registro "executing" vira `concern` e a nota diz que a entrada in-flight ainda não foi gravada.

### P20. CAND-PT-033

- Prioridade: 20
- Candidato de origem: CAND-PT-033
- Área: plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.mjs
- Eixo: aumentar qualidade das entregas
- Trabalho: Fazer `block-open` atualizar a nota da tabela `inflight`.
- Árvore 2.8.0: atualiza o painel, o blocker e o log; não mexe na nota da tabela `inflight`.

### P21. CAND-PT-016

- Prioridade: 21
- Candidato de origem: CAND-PT-016
- Área: plugins/productivity-tools/agents/plan-author.md
- Eixo: aumentar qualidade das entregas
- Trabalho: Incluir em `plan-author.md` a busca de testes globais de invariantes e de enumerações.
- Árvore 2.8.0: não localizei regra para buscar testes globais de invariantes ou enumerações.

### P22. CAND-PT-040

- Prioridade: 22
- Candidato de origem: CAND-PT-040
- Área: plugins/productivity-tools/agents/spec-author.md
- Eixo: aumentar qualidade das entregas
- Trabalho: Conferir no `spec-author` a lista de campos da fonte, item a item.
- Árvore 2.8.0: não localizei conferência item a item da lista de campos da fonte no agente. O workflow compara id, texto e tag do card, não a lista de campos.

## Onda C

O restante que a priorização ainda viu aberto no `.js` e no tracker. CAND-R1 é a pergunta ao dono e não trava o que vem depois nesta onda, salvo o paralelismo interno de CAND-R6.

### P23. CAND-R1

- Prioridade: 23
- Candidato de origem: CAND-R1
- Área: plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js
- Eixo: aumentar qualidade das entregas, aumentar performance, reduzir tempo de execução das entregas, reduzir custo das entregas
- Trabalho: Perguntar ao dono se divide ou extrai `roadmap-release.js`. Não implementar o split neste ciclo enquanto a DEC-006 não responder. Não bloqueia as prioridades 1 a 22.
- Árvore 2.8.0: o monólito não foi extraído nem dividido. Pergunta ao dono (DEC-006). Não é o passo 1 e não trava as ondas A e B. agy: só com pedido do dono. Esta ordem não autoriza a divisão.

### P24. CAND-PT-030

- Prioridade: 24
- Candidato de origem: CAND-PT-030
- Área: plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js
- Eixo: reduzir custo das entregas, reduzir tempo de execução das entregas
- Trabalho: Incluir `failedNames` e o caminho do log quando o baseline vermelho é mostrado ao agente. O relatório de métricas afirma 285.609 tokens, 11 agentes e cerca de 4,5 min manuais na rodada `wf_02488f67-0e1`.
- Árvore 2.8.0: o baseline vermelho ainda pode sair sem nomes e sem caminho de log para o agente; a nota de métricas lista este item depois de R1, e esta ordem não o segura na divisão.

### P25. CAND-PT-037

- Prioridade: 25
- Candidato de origem: CAND-PT-037
- Área: plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js:2644
- Eixo: reduzir custo das entregas, reduzir tempo de execução das entregas
- Trabalho: Deixar uma `note` instruir o executor sem apagar `reusedAsIs` e `reusedPlanAsIs`. O relatório de métricas afirma 27 min para regenerar spec e plano na rodada `wf_a7b6d38e-272`.
- Árvore 2.8.0: qualquer `note` da entrega desliga o reuso da spec e do plano. Não é CAND-C1.

### P26. CAND-PT-014

- Prioridade: 26
- Candidato de origem: CAND-PT-014
- Área: plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js:784
- Eixo: reduzir custo das entregas, reduzir tempo de execução das entregas
- Trabalho: Soltar a autorização externa já dada do `planFingerprint` quando a tarefa commitada não mudou. O relatório de métricas afirma 6 tarefas externas reautorizadas na E05.
- Árvore 2.8.0: a autorização de tarefa continua presa ao fingerprint; item de outro fingerprint não casa (`dropStaleBound`, linha 902).

### P27. CAND-testfirst

- Prioridade: 27
- Candidato de origem: CAND-testfirst
- Área: plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js:866
- Eixo: reduzir tempo de execução das entregas
- Trabalho: Dar a `testFirstGap` pré-checagem e isenção para `verification`, medição interna e teste de conformidade. A isenção de `external: true` já está na árvore. O relatório de métricas atribui 4 BLQs (BLQ-1, 4, 11 e 14) a esse grupo.
- Árvore 2.8.0: tarefa interna com `testFirst === true` ainda exige captura vermelha e depois a mesma verde. Há isenção de retomada, de `external === true` e de tarefa sem arquivo. Não há isenção `verification`, nem de medição interna, nem de teste de conformidade.

### P28. CAND-GH20

- Prioridade: 28
- Candidato de origem: CAND-GH20
- Área: plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js:1774-1794
- Eixo: reduzir custo das entregas
- Trabalho: Rever a escada haiku/sonnet das cópias `plan-load2` e `discovery-retry3` sem tratar isso como os cinco haiku de CAND-R2.
- Árvore 2.8.0: a cópia do `script-runner` começa em haiku e a terceira tentativa sobe a sonnet. Defeito diferente dos cinco haiku de CAND-R2.

### P29. CAND-maxParallel

- Prioridade: 29
- Candidato de origem: CAND-maxParallel
- Área: plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js:1640
- Eixo: reduzir tempo de execução das entregas
- Trabalho: Honrar `locks` no config gerado para não forçar `maxParallel` 1. O relatório de métricas afirma 13 de 13 rodadas do roadmap-release em outro projeto com `maxParallel` 1.
- Árvore 2.8.0: config gerado sem `locks` continua em `maxParallel` 1. `parallelOk` no args solta o teto, e não está no config. Não é a fila de sync de CAND-R6.

### P30. CAND-GH36-PT041

- Prioridade: 30
- Candidato de origem: CAND-GH36-PT041
- Área: plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js:1151
- Eixo: reduzir custo das entregas, aumentar performance, aumentar qualidade das entregas
- Trabalho: Tirar o comando longo de inline até `CMD_CAP` e passá-lo em arquivo. Não tratar a aspa omitida como causa confirmada. O `shq` que aspeia sempre só volta se uma falha real for reproduzida.
- Árvore 2.8.0: comando longo segue inline até o teto, com novas tentativas por digest. A aspa omitida no payload não é tratada como causa confirmada.

### P31. CAND-PT-005-029

- Prioridade: 31
- Candidato de origem: CAND-PT-005-029
- Área: plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js:3077
- Eixo: aumentar qualidade das entregas
- Trabalho: Levar `--cwd` e o JSON de exit e sha256 ao `task-fix` e ao shell fora de `CAPTURE:`. O lado `coordinator.js` está em CAND-C3a.
- Árvore 2.8.0: o lado `coordinator.js` está em CAND-C3a. Aqui o `task-fix` e o shell fora de `CAPTURE:` seguem sem o par `--cwd` mais JSON de exit e sha256 que o caminho `CAPTURE:` já tem (`buildImplPrompt`, linha 645). A citação `:642` da nota é a linha do cwd no prompt de implementação, não a do fix.

### P32. CAND-PT-006

- Prioridade: 32
- Candidato de origem: CAND-PT-006
- Área: plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js:622 e :645
- Eixo: aumentar qualidade das entregas
- Trabalho: Parar de chamar o BASE do alvo de BASELINE no briefing da worktree.
- Árvore 2.8.0: o agente da worktree ainda lê "CURRENT BASELINE OF THE TARGET" e trata falha pré-existente como o que está nessa BASELINE.

### P33. CAND-PT-007

- Prioridade: 33
- Candidato de origem: CAND-PT-007
- Área: plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js:1639
- Eixo: aumentar qualidade das entregas, reduzir tempo de execução das entregas
- Trabalho: Checar regressão contra achados anteriores antes de esgotar `MAXFIX` em 2. O relatório de métricas afirma 4 BLQs (BLQ-2, 3, 5 e 15) e 22 commits `final-fix`.
- Árvore 2.8.0: o teto de fixes continua 2. `sameFinding` (linha 602) pega repetição da mesma frase, não regressão contra achados anteriores.

### P34. CAND-PT-010

- Prioridade: 34
- Candidato de origem: CAND-PT-010
- Área: plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js:1192
- Eixo: aumentar qualidade das entregas
- Trabalho: Deduplicar a decisão por ato, não só por string exata.
- Árvore 2.8.0: a decisão gravada continua identificada pelo texto; não localizei deduplicação que não seja string exata.

### P35. CAND-PT-011

- Prioridade: 35
- Candidato de origem: CAND-PT-011
- Área: plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js
- Eixo: aumentar qualidade das entregas
- Trabalho: Ler a DEC-009 na frase de merge e push, em vez de deixar o texto fixo.
- Árvore 2.8.0: a frase de merge e push segue fixa. Não localizei leitura da DEC-009 nesse texto.

### P36. CAND-PT-017

- Prioridade: 36
- Candidato de origem: CAND-PT-017
- Área: plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js (BLOCKED, linha 3045)
- Eixo: aumentar qualidade das entregas
- Trabalho: Agrupar violações de nome e propagá-las antes do `BLOCKED`.
- Árvore 2.8.0: não há propagação nem agrupamento das violações de nome antes de `BLOCKED`.

### P37. CAND-PT-021

- Prioridade: 37
- Candidato de origem: CAND-PT-021
- Área: plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js:1192
- Eixo: aumentar qualidade das entregas
- Trabalho: Fazer o pipeline `rulingDecisions` gravar as DECs que hoje só monta. O relatório de métricas afirma 1/16 DECs na E07 e 0/23 na E11.
- Árvore 2.8.0: o pipeline monta decisões a partir dos rulings e as manda ao CLI; a nota de métricas registra que as DECs não foram gravadas. Não é CAND-C2 (lá a DEC do dono entra como se fosse do executor).

### P38. CAND-PT-024

- Prioridade: 38
- Candidato de origem: CAND-PT-024
- Área: plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.mjs:1217
- Eixo: aumentar qualidade das entregas
- Trabalho: Filtrar pendência vazia antes de `roadmap.mjs` abortar com `--text is empty`.
- Árvore 2.8.0: pendência vazia não é filtrada; o aborto trava o `inflight-add` que dependia do mesmo lote.

### P39. CAND-PT-025

- Prioridade: 39
- Candidato de origem: CAND-PT-025
- Área: fluxo de medição em plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js
- Eixo: aumentar qualidade das entregas
- Trabalho: Falhar quando a medição devolve zero linhas e exigir smoke da CLI.
- Árvore 2.8.0: não localizei smoke check de CLI nem falha quando a medição devolve zero linhas.

### P40. CAND-PT-026

- Prioridade: 40
- Candidato de origem: CAND-PT-026
- Área: plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js
- Eixo: aumentar qualidade das entregas
- Trabalho: Impedir `final-fix` de seguir com ruling ou DEC pendente quando spec e código divergem.
- Árvore 2.8.0: o `final-fix` não para diante de ruling ou DEC pendente quando spec e código divergem.

### P41. CAND-PT-027

- Prioridade: 41
- Candidato de origem: CAND-PT-027
- Área: plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js:2268
- Eixo: aumentar qualidade das entregas
- Trabalho: Fazer `verify-run` exigir o `reviews.md` citado e não converter falha de `persistReviews` em `concern` sozinho.
- Árvore 2.8.0: `verify-run` não confere se o `reviews.md` citado existe.

### P42. CAND-PT-028

- Prioridade: 42
- Candidato de origem: CAND-PT-028
- Área: plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.mjs:91
- Eixo: aumentar qualidade das entregas
- Trabalho: Passar `--discarded` num token só, para o CLI não recusar valor que começa com `--`.
- Árvore 2.8.0: `--discarded` separado por espaço continua capaz de produzir um valor que o CLI recusa porque começa com `--`.

### P43. CAND-PT-032

- Prioridade: 43
- Candidato de origem: CAND-PT-032
- Área: plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js:2164
- Eixo: aumentar qualidade das entregas
- Trabalho: Preencher `CHECKERS` antes de `writeDocs`, para uma parada antecipada não relatar objeto vazio.
- Árvore 2.8.0: parada antes de `writeDocs` deixa o objeto vazio no relato (linha 3455).

### P44. CAND-PT-034

- Prioridade: 44
- Candidato de origem: CAND-PT-034
- Área: plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js:1642
- Eixo: aumentar qualidade das entregas
- Trabalho: Deixar de fixar `Co-Authored-By: Claude <noreply@anthropic.com>` quando o ambiente do harness já traz outro trailer.
- Árvore 2.8.0: o trailer padrão continua fixo quando o args não traz outro.

### P45. CAND-PT-035

- Prioridade: 45
- Candidato de origem: CAND-PT-035
- Área: plugins/productivity-tools/scripts/run-record.mjs
- Eixo: aumentar qualidade das entregas
- Trabalho: Atualizar `prep.baseline` quando o baseline muda, sem depender de um novo `run-record approve` commitado.
- Árvore 2.8.0: `prep.baseline` no branch só muda se um novo `run-record approve` for commitado; não localizei outro gatilho.

### P46. CAND-PT-036

- Prioridade: 46
- Candidato de origem: CAND-PT-036
- Área: plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js:2248
- Eixo: aumentar qualidade das entregas
- Trabalho: Recusar `notes` quando o valor do entregável é um array.
- Árvore 2.8.0: não há recusa quando `notes` do entregável é um array.

### P47. CAND-PT-038

- Prioridade: 47
- Candidato de origem: CAND-PT-038
- Área: plugins/productivity-tools/lib/external-auth.mjs:5
- Eixo: aumentar qualidade das entregas
- Trabalho: Aceitar payload por item em `authorizeExternal`, não só identificador nu.
- Árvore 2.8.0: o item aceito é identificador nu, com `@` e oito hex opcionais, ou `gate:` / `checkout:`. Não há payload por item.

### P48. CAND-PT-019

- Prioridade: 48
- Candidato de origem: CAND-PT-019
- Área: plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js:3031
- Eixo: aumentar qualidade das entregas
- Trabalho: Registrar o estado "rodou, falhou, nova rodada autorizada" no lançamento externo. Este item é o PT-019 do relatório de métricas. A pendência 19 da triagem é CAND-C1.
- Árvore 2.8.0: não localizei estado que registre "rodou, falhou, nova rodada autorizada". Este é o PT-019 do relatório de métricas, não a pendência 19 (essa é CAND-C1).

### P49. CAND-PT-020

- Prioridade: 49
- Candidato de origem: CAND-PT-020
- Área: plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js:3047-3051
- Eixo: aumentar qualidade das entregas
- Trabalho: Não chamar `recordRun` e `closeEffect` em `DONE` quando o efeito externo não se aplica.
- Árvore 2.8.0: em `DONE` os dois rodam para tarefa externa sem marca de "não aplicável" quando o efeito não cabe.

### P50. CAND-GH34

- Prioridade: 50
- Candidato de origem: CAND-GH34
- Área: plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js:1893-1896 e :1953
- Eixo: aumentar qualidade das entregas
- Trabalho: Dizer, no aviso da linha 1953, que `${WT}/_integracao` é um checkout do alvo, e fazer esse aviso chegar também quando `needs-operator` (linhas 1893–1896) retorna antes. A DEC-011 permanece: `PRE_TARGET` continua `A.targetBranch || CFG.releaseBranch`.
- Árvore 2.8.0: a linha 1953 cita `${WT}/_integracao` e o `git worktree remove` sem dizer que é um checkout do alvo. Com medida antecipada inválida, `needs-operator` nas linhas 1893–1896 retorna antes. `PRE_TARGET` na linha 1766 continua `A.targetBranch || CFG.releaseBranch || ''`. A 2.8.0 documentou essa assimetria e a deixou (DEC-011).

### P51. CAND-GH39

- Prioridade: 51
- Candidato de origem: CAND-GH39
- Área: plugins/productivity-tools/scripts/test-extract.mjs:151
- Eixo: aumentar qualidade das entregas
- Trabalho: Fazer `allTestNames` e o vitest deixarem de devolver lista vazia ou `failedNames: null` quando a saída do node vem concatenada à do vitest. O `summary()` de primeiro match já foi trocado na E60 e fica de fora.
- Árvore 2.8.0: formato que não é `node-tap` nem `node-spec` devolve lista vazia; vitest em `extractTests` (linha 166) continua com `failedNames: null`. O `summary()` de primeiro match é a E60 e não entra.

### P52. CAND-C5

- Prioridade: 52
- Candidato de origem: CAND-C5
- Área: plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.mjs:731
- Eixo: aumentar qualidade das entregas
- Trabalho: Incluir no JSON de `close-from-state` se `fitEvidence` trocou SHAs pelo marcador.
- Árvore 2.8.0: o JSON diz `decision`, `deliverable`, `piece`, `word` e `reasons`. Não diz se `fitEvidence` (linha 786) trocou SHAs pelo marcador. O item 2 da `#38` é CAND-GH38, não um segundo C5.

### P53. CAND-GH41

- Prioridade: 53
- Candidato de origem: CAND-GH41
- Área: plugins/productivity-tools/skills/roadmap-release/scripts/verify-run.test.mjs:771, :811 e :942
- Eixo: aumentar qualidade das entregas
- Trabalho: Cancelar o `setTimeout` de 10 s que rejeita a espera da porta nas linhas 771 e 811, e o do `Promise.race` na linha 942, quando a espera resolve. `waitGone` (linha 652) só compara um prazo de 10 s em passos de 100 ms. A triagem afirma que o processo do arquivo de teste fica vivo até 10 s a mais. A falha única de `discover --page` continua adiada até uma segunda falha e não é trabalho desta prioridade.
- Árvore 2.8.0: nas linhas 771 e 811 o `setTimeout(..., 10000)` do `Promise` segue depois do `res`. A linha 942 tem o mesmo desenho com `Promise.race`. `waitGone` na linha 652 usa `timeoutMs = 10000` como prazo de relógio e `stepMs = 100`. `discover --page` segue adiado dentro deste id, até segunda falha, e não entra na ordem como trabalho.

## Onda D

Documentação, CLI e o que a nota de métricas já tinha deixado para o fim. CAND-GH38 só entra se o dono quiser, atrás de CAND-C5.

### P54. CAND-C6

- Prioridade: 54
- Candidato de origem: CAND-C6
- Área: plugins/productivity-tools/skills/roadmap-release/references/config.md:54
- Eixo: aumentar qualidade das entregas
- Trabalho: Corrigir `config.md:54` ("with the cache copy it just measured"), `formats.md`, `09-revision.md` e o CLI de `test-extract.mjs`: sem `--exit`, `i` vale -1 e o filtro `k !== i + 1` exclui o índice 0.
- Árvore 2.8.0: o resíduo de `#41` no `config.md` continua. O CLI de `test-extract` já lê `--exit` (linha 420); isso não fecha o pacote das pendências 1, 7, 9 e 12. Sem `roadmap-release.js`.

### P55. CAND-GH38

- Prioridade: 55
- Candidato de origem: CAND-GH38
- Área: plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.mjs:34-35
- Eixo: aumentar qualidade das entregas
- Trabalho: Se o dono quiser, acrescentar em `roadmap.mjs` os comandos de measurement, release, pending e now, com `drop-pending` e `supersede`. Fica atrás de CAND-C5.
- Árvore 2.8.0: não há comando de measurement, release, pending nem now, nem `drop-pending` / `supersede`. Itens 1 e 3 da issue já mudaram. Condicional do dono, atrás de CAND-C5, como a triagem pediu.

### P56. CAND-PT-012

- Prioridade: 56
- Candidato de origem: CAND-PT-012
- Área: plugins/productivity-tools/skills/plan-coordinator/scripts/progress.mjs
- Eixo: reduzir tempo de execução das entregas
- Trabalho: Oferecer leitura ao vivo de `journal.jsonl` ou de `progress.json`. É vizinho de CAND-R8 e não o substitui.
- Árvore 2.8.0: não localizei CLI de progresso ao vivo sobre `journal.jsonl`. Separado de CAND-R8. Onda 3 na nota de métricas.

### P57. CAND-PT-004

- Prioridade: 57
- Candidato de origem: CAND-PT-004
- Área: plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js:299
- Eixo: aumentar qualidade das entregas
- Trabalho: Fazer o preflight acusar a ausência do diretório `tests/`. `zeroTestGates` hoje olha total zero no baseline.
- Árvore 2.8.0: `zeroTestGates` olha total zero no baseline, não a ausência do diretório `tests/`. Onda 3 na nota de métricas.

### P58. CAND-PT-008

- Prioridade: 58
- Candidato de origem: CAND-PT-008
- Área: plugins/productivity-tools/skills/roadmap-release/scripts/preflight.mjs:772
- Eixo: reduzir tempo de execução das entregas
- Trabalho: Persistir as permissões já declaradas para não exigir `--declare-permissions` à mão em toda execução que contorna a permissão.
- Árvore 2.8.0: quem contorna a permissão ainda passa o flag à mão. Onda 3 na nota de métricas.

### P59. CAND-GH15

- Prioridade: 59
- Candidato de origem: CAND-GH15
- Área: plugins/productivity-tools/skills/roadmap-release/SKILL.md e plugins/productivity-tools/skills/roadmap-release/references/operator.md
- Eixo: aumentar qualidade das entregas
- Trabalho: Incluir no checklist de entrega a checagem de paridade `.js` × `.py`. Itens 1 e 2 da issue #15 já estão na 2.8.0. Porte de código agy só com pedido do dono.
- Árvore 2.8.0: não localizei checagem de paridade `.js` × `.py` no checklist de entrega. Itens 1 e 2 da issue não entram. agy: só com pedido do dono, se o item pedir porte.

## Não entram no cronograma

Estes grupos ficam registrados para não sumirem. Não têm prioridade e não são trabalho deste plano.

- Pendências 2, 11 e 13 da triagem: aceitar e descartar. A pendência 2 está em `roadmap-release.js:3029`. A 11 está em `stripHistorySections`. A 13 está nas fixtures de plano externo. Nenhuma nota as liga a "reduzir custo das entregas", "aumentar qualidade das entregas", "aumentar performance" ou "reduzir tempo de execução das entregas".
- Issue #42 e a higiene do roadmap pós-2.7.0 (`log.md`, `state.md`, branch `volta/productivity-tools-2.8.1`): a nota de issues e a nota de métricas não lhes dão um dos quatro eixos.
- Errata do diagnóstico de 2026-11-29: fora dos quatro eixos.
- Empacotamento agy (`#16` e o código da E65): adiado até pedido do dono. A spec da E65 já saiu na 2.8.0.
- Troca de `reviewModelFor()` para `sonnet`: adiada até experimento pago que supere o piso que o diagnóstico já cita. O relatório de métricas afirma um contrafactual de US$ 133,81 em 7 dias (15,88%). Este plano não marca esse lote.
- Spool de outro projeto e as revisões preventivas dos planos daquele repositório: o alvo não é o plugin.
- `discover --page` da issue #41: adiado até segunda falha. O timer de 10 s está em P53.
- O que a 2.8.0 já cobre não volta: parte externa do PT-003, `runnerSummary`, `fitEvidence`, `stripHistorySections` nas seções de histórico, `planLoad = again`, itens 1 e 3 da #38, o `summary()` de primeiro match da #39, a espera de 500 ms e o rótulo em `preflight.mjs` da #41, e o caminho `notes` da ação `decision` da #32.
