# Plano de projeto do próximo release do productivity-tools (depois da 2.10.4)

Data: 2026-12-03. Base lida: `main` em `a12dbee`, `plugins/productivity-tools` com `"version": "2.10.4"`. Estado: revisado em duas rodadas. A primeira (decisões por opus, revisão final fable, 2026-12-03) e a segunda (três revisões adversariais opus e revisão final fable, 2026-12-04) estão aplicadas. Incorpora a decisão do dono de 2026-12-04 de remover o porte agy.

Este plano não altera o plugin, não cria pasta de roadmap e não sobe versão. Não propõe porte nem execução do agy; o que ele planeja é a remoção do porte (N00). A seção 5 é a lista que o `roadmap-planner` decompõe em entregáveis `E<n>`; os IDs `N01`… são provisórios.

## 1. Resumo

**Objetivo:** cortar custo e tempo de cada entrega sem perder os achados que a cerimônia produz hoje.

O que as execuções mostram:

1. **Custo:** 53% do gasto dos subagentes é escrita de cache de 5 minutos. A revisão em opus é 37,8%. A primeira requisição de cada agente (prefixo frio) é 14,1%.
2. **Tempo:** numa entrega com paradas, o caminho crítico fica entre as invocações. Na E33 de um consumidor (WSL, 15 invocações) foram 401 min de workflow e cerca de 710 min entre o fim de uma invocação e o lançamento da seguinte. Dentro do workflow, as fases fixas de cada invocação foram 56% do relógio (18% do calendário) e os `script-runner` 29%. As autorizações cresceram de 0 para 2, 4 e 15 itens porque o fingerprint do plano mudou duas vezes; o workflow já pede todos os itens externos do plano numa pergunta desde a 2.5.0.
3. **Estrutura:** uma entrega de 5 tarefas dispara 59 agentes no executor simulado dos testes (47 com 1 tarefa, mais 3 por tarefa; cerca de 52 pela contagem estática), cerca de 30 mecânicos. 41 dos 55 `agent()` do `roadmap-release.js` não têm `agentType` e começam com cerca de 55 mil tokens, contra cerca de 21 mil dos agentes do plugin.
4. **Bloqueio:** `roadmap-release.js` está em 286.255 de 286.500 caracteres LF (folga 245). `coordinator.js` está em 90.087 de 91.000. Quase nada novo cabe antes da divisão.
5. **Lacuna de evidência:** o workflow das versões 2.9.0 a 2.10.4 **nunca rodou de verdade**. E71 a E102 foram feitos pelo modo Agent (DEC-029). A última execução real de workflow é da 2.8.0.
6. **Modo Agent:** no executor em uso (DEC-029), os subagentes de duas sessões custaram US$ 409,86: decisões delegadas 23%, revisões em `general-purpose` 20%, spec 18%. Um agente `general-purpose` começa com 44 a 49 mil tokens, contra 14 a 16 mil dos agentes do plugin. Num card pequeno o custo é parecido com o do Workflow: mediana de US$ 3,90 em subagentes, contra US$ 3,78 a 3,88 do cenário fixo de 1 tarefa com parada e retomada (E53).
7. **Porte agy:** removido por decisão do dono de 2026-12-04. Os testes agy eram cerca de 60% do G1 no Windows (690 s sem eles, contra 1.465 a 1.713 s), e toda mudança no `.js` pedia lista de paridade e registro de lacuna.

Ordem: remover o agy (1º card); medir a linha de base da 2.10.4 no cenário fixo; entregar os cortes que moram fora dos `.js` enquanto a divisão do `roadmap-release.js` (DEC-056) é especificada em paralelo; dividir e pôr as leituras em paralelo; cortar dentro. Três versões: 2.11.0 sem lote pago, 2.12.0 com a divisão e os cortes que só mudam concorrência, 2.13.0 com os cortes de chamada contada e um lote.

## 2. Linha de base medida

### 2.1 Custo (execuções de workflow 2.7.0 e 2.8.0 em três repositórios consumidores; 1.564 agentes, US$ 226,76 a preço de API, `tools/measure/prices.json`)

São 30 execuções com versão identificada (12 do `release-workflow`, US$ 154,87, e 18 do `coordinator-workflow`, US$ 71,88) mais uma que terminou em erro. As 15 execuções da E33 no WSL (US$ 95,08) ficam numa pasta de transcrições separada e **não** entram nestas tabelas.

| Componente | US$ | Parte |
|---|---|---|
| Escrita de cache de 5 min | 120,79 | 53% |
| Saída | 58,32 | 26% |
| Leitura de cache | 47,61 | 21% |
| Escrita de cache de 1 h | 0 | 0% |

| Papel | Agentes | US$ | Primeira requisição (tokens) | Parte em prefixo frio |
|---|---|---|---|---|
| `implementer` | 95 | 102,84 | ~21k | 4% |
| `task-reviewer` (opus) | 120 | 53,18 | ~21k | 20% |
| `agent()` sem `agentType` | 120 | 35,50 | ~55k | 42% |
| `final-reviewer` (opus) | 9 | 21,61 | ~20k | 4% |
| `spec-author` e `plan-author` | 9 | 10,72 | ~21k | 8% |
| `script-runner` e `test-integrity` (haiku) | 1.213 | 2,90 | ~5k | 13% |

Outras medidas da mesma amostra:

- Perda de cache por pausa acima de 5 min dentro de um agente: US$ 19,17 (8,5%). Há 46 chamadas de Bash acima de 5 min, quase todas suíte completa dentro do implementador (US$ 9,37 reescritos) ou do revisor (US$ 5,56 e cerca de 4 h de Bash).
- Rendimento das revisões (achados do `StructuredOutput`): lente spec 38% sem achado, 28 achados todos `minor`; lente quality 29% sem achado, 44 `minor` e 1 `important`; revisão de tarefa do coordinator 71% sem achado; revisão antes de lançar tarefa 29 achados (5 `important`) a US$ 0,09 cada.
- Cache de 1 h para todos **sai mais caro**: no implementador custaria US$ 28,88 a mais para evitar US$ 12,04; no revisor, US$ 20,62 para evitar US$ 5,56.
- Sessão orquestradora: contexto médio de 176k a 317k tokens por requisição; numa sessão da E33, cerca de metade dos US$ 20,66 foi só leitura de contexto.
- Nenhuma entrega da amostra terminou numa execução só. Custo fixo por relançamento: cerca de US$ 2 a 3.

### 2.2 Tempo

- **Calendário contra workflow (E33, WSL, 15 invocações):** cerca de 1.109 min de calendário, 401 min de workflow e cerca de 710 min entre invocações. E25: 1,9 h de workflow contra 308 min de intervalos; E26 e E27: 3,8 h contra 140 min.
- **Workflow 2.8.0, E33 do mesmo consumidor:** 21 invocações, 1.257 agentes, 12,4 h de workflow em cerca de 26 h de calendário; só a última mesclou, e ainda terminou pedindo o operador na etapa de docs. No WSL, as fases fixas (Preflight, Setup, Discovery, Spec, Plan, Report) foram 825 de 963 agentes e 224 de 400 min; cada invocação paga cerca de 55 agentes e 15 min fixos. Causa principal: leituras assinadas fatiadas em 3.072 bytes (`lib/plan-digest.mjs:31`), um agente por fatia.
- **Paradas da E33:** autorização externa em 4 invocações (1,8 h); gates-fix bloqueado por evidência externa obsoleta em 3 (2,1 h, com a revisão final inteira refeita sem mudança de código); efeito externo falho ou incerto em 4 (1,7 h).
- **Modo Agent (E71 a E102, agentes do plugin 2.8.0 a 2.10.2):** mediana de 17 min por card na fase da 2.9.0 e 36 min na da 2.10.0. No pós-2.7.0, também em modo Agent, cerca de 50 min. Uma entrega de 1 tarefa custa 47 chamadas de agente no workflow (DEC-060) contra 4 a 6 no modo Agent. A comparação junta projetos e cards diferentes; não é um A/B.
- **Onde o relógio foi no roadmap pós-2.8.0** (sessão de 24,5 h): implementação 27%, G1 no Windows sem outra atividade cerca de 16%, decisões delegadas 10%, revisões 9%, spec 7%, plano 6%, espera pelo dono 6%. Só 10% do tempo com agentes teve mais de um agente.
- **Atritos medidos:** 166 de 411 min dos implementadores em teste, com 17 a 22 s de preparação por chamada de `linux-run`; cerca de 35 min em dois comandos presos esperando stdin; G1 4 vezes mais rápido depois de um reinício (1.373 s contra 336 s no mesmo conteúdo), causa não provada.
- **Rendimento por tamanho de card** (revisão de card, classificado pelo log e pelo git): 1 a 3 tarefas, 5 defeitos reais em 17 cards; 4 ou mais tarefas, 8 em 10; cards que tocam estado, efeito externo ou segurança, 9 em 9. G1 no Windows: 18 rodadas, 0 defeitos reais. Revisão final por publicação: 1 defeito real em 4.

### 2.3 Estado das issues

- GitHub: 42 issues, 8 abertas: #16 (agy), #20 (cópias haiku, reproduz), #32 (parte agy), #34 (item 1 persiste, falta medição do caminho antecipado), #36 (`shq` do coordinator reproduz), #39 (vitest segue no fallback), #41 (quase resolvida), #42 (higiene do `tools/measure`, reproduz).
- Pendências do roadmap pós-2.8.0: 20 de 20 vagas ocupadas (`state.md`).
- Itens do consumidor A (catálogo `PT-*`) ainda abertos na 2.10.4: 046 (corpo de commit perdido no `commit-step.mjs:48`), 047 (efeito externo da sessão exige duas retomadas), 048 (`verify-commit` devolve refs consultadas), 049 e 012 parciais, 037, 002/003/022 e 014 parciais.
- Achados do consumidor da E33 fora dos catálogos, confirmados no código: F1 a ordem de execução ignora `deps` (o laço percorre `plan.tasks` na ordem, `roadmap-release.js:3063`; uma tarefa de efeito externo rodou antes da dependência); F2 saída do `run-record key` copiada sem assinatura (cópia corrompida refez spec e plano e derrubou autorizações); F3 erro antigo do checker reprova todo registro e fecha com `docsOk: false`; F5 evidência externa invalidada por correção posterior; F6 projeto vitest cai sempre no total do agente (o gatilho da DEC-012 ocorreu); F7 checagens de tarefa sem linha de base nem duração.

## 3. Restrições

- **Teto do `.js`** (seção 1). A DEC-056 (vigente) manda a divisão por `workflow()` ser o primeiro card do próximo roadmap, com as mesmas chamadas contadas no caminho feliz e retomada equivalente. A DEC-023 (do dono) decidiu o split para um roadmap próprio.
- **O script de Workflow não roda shell** (sonda de 2026-11-30). Todo passo determinístico custa um agente; o ganho vem de juntar N chamadas em 1 e de trocar agente sonnet com muitos turnos por `script-runner`.
- **Retomada não usa o cache do journal** (o run token entra na primeira chamada).
- **Gasto pago:** mudança em chamada contada pede lote (DEC-055, DEC-060, DEC-071). Mudança que só altera concorrência não acrescenta, remove, condiciona nem troca modelo de chamada; uma DEC do delegado confirma isso para o N13a. Todo gasto deste plano pede DEC nova (seção 9).
- **TTL:** subagentes e agentes de workflow usam 5 min por padrão; há `experimental.cacheTtl` no frontmatter ([sub-agents](https://code.claude.com/docs/en/sub-agents), [prompt caching](https://code.claude.com/docs/en/prompt-caching)). A medição da seção 2.1 desaconselha 1 h para implementador e revisor.
- **agy:** o porte sai do plugin no N00, por decisão do dono de 2026-12-04. Deixam de valer a lista de paridade e o registro de lacuna em "Open gaps". Continua proibido rodar o CLI `agy` e portar qualquer coisa sem pedido direto do dono.
- **context-mode:** fora de avaliação (regra de 2026-11-24).

## 4. Abordagens

| | O que é | A favor | Contra |
|---|---|---|---|
| **A. Medir, cortar fora do `.js`, dividir, cortar dentro** (escolhida) | 2.11.0 a 2.13.0, seção 6 | Respeita a DEC-056; ganha antes da divisão; cada onda se mede contra a anterior | Os maiores cortes do Workflow só chegam depois da divisão |
| B. Apertar cortes na folga atual antes de dividir | Um wrapper de agente enxuto e poucas trocas | Ganho de prefixo frio mais cedo | Contraria a DEC-056; 245 caracteres não comportam o que importa; repete a cerimônia de teto (8 DECs e cerca de 60 a 80 min no roadmap passado, estimado) |
| C. Congelar o Workflow e investir no modo Agent | Modo Agent vira o caminho oficial | Mais rápido hoje (medido em projetos diferentes) | Perde o journal determinístico e a execução sem acompanhamento, que é o que os consumidores usam |

Escolhida: **A** (D1), com a divisão especificada em paralelo à 2.11.0, porque o aceite dela é paridade nos testes e não depende de medição paga. O modo Agent vira caminho rápido num entregável pequeno (N09), sem substituir o Workflow.

## 5. Entregas candidatas

Esforço: S (até 1 card pequeno), M, L (precisa dividir). Referências: F<n> = achado de consumidor (seção 2.3), PT = catálogo, # = issue do GitHub. Ganho "medido" é a perda observada que a entrega ataca; "estimado" é a projeção.

### 5.0 Visão geral

| ID | Entrega | Versão | Pilar | Toca `.js` | Chamada contada | Esforço | Depende de |
|---|---|---|---|---|---|---|---|
| N00 | Remoção do porte agy (absorve o I4) | 2.11.0, primeiro card | ambos, habilitador | não | não | M | DEC do dono |
| N02 | Linha de base da 2.10.4 no cenário fixo, com a higiene da #42 | sem versão | ambos | não | não | M | DEC de gasto |
| N23 | Sonda do prefixo compartilhado | sem versão | custo | não | não | S | DEC de gasto |
| N01 | Coletor determinístico de custo e tempo | 2.11.0 (leitor no plugin) | ambos | não | não | M | - |
| N09 | Modo Agent como caminho rápido, com níveis, agentes fixos e esteira | 2.11.0 | tempo, custo | não | não | M | N00, N01 |
| N03 | Suíte completa fora do revisor, hash de árvore, duração e stdin | 2.11.0 | custo, tempo | não | não | M | N00 |
| N22 | Espera em fatias no `capture.mjs` | 2.11.0 | custo | não | não | S/M | N03, sonda local |
| N07 | Sonda de ambiente, saúde de processos e lista antecipada de autorizações | 2.11.0 | tempo | não | não | M | N00, N09 |
| N08 | Diagnóstico de parada determinístico e sessão orquestradora enxuta | 2.11.0 | custo, tempo | não | não | M | N01 |
| N05 | `plan-tool` recusa dependência para frente; PT-048 e PT-049 | 2.11.0 | tempo, qualidade | não | não | M | N00 |
| N06 | Totais e nomes do vitest no `test-extract` | 2.11.0 | custo, qualidade | não | não | M | - |
| N21 | Dieta de contexto e de saída do implementador | 2.11.0 | custo | não | não | M | N01, N03, N22 |
| N11 | Divisão do `roadmap-release.js` (filho Spec+Plan) | 2.12.0, primeiro card do `.js` | habilitador | sim | não (paridade) | L | N00 |
| N13a | Leituras em paralelo e limpeza dos ramos só-agy | 2.12.0 | tempo | sim | não (só concorrência, com DEC) | S/M | N11 |
| N15 | Retomadas sem repetição | 2.13.0 | ambos | sim | sim | M | N11 |
| N16 | Evidência externa obsoleta: parar cedo e atualizar | 2.13.0 | tempo | sim | sim | M | N11 |
| N12 | Agente enxuto para as etapas inline | 2.13.0 | custo | sim | sim | S | N11, N23 |
| N13b | Menos viagens: carga única, antecipado com `envFacts`, lentes em paralelo | 2.13.0 | ambos | sim | sim | M | N13a |
| N14 | Retomada barata | 2.13.0 | ambos | sim | sim | M | N13b |
| N10 | `coordinator`: `commit-step` com vários passos, corpo de commit e fatias em paralelo | 2.13.0 | tempo | `coordinator.js` | sim | M | teto novo do coordinator |
| N17 | Scripts no lugar de agentes sonnet, parte 1 | backlog | custo | sim | sim | L | N11 |
| N18 | Scripts no lugar de agentes sonnet, parte 2 | backlog | custo, tempo | sim | sim | L | N17 |
| N19 | Revisão por tarefa combinada em raio de impacto baixo | backlog | custo | sim | sim | M | N11, N02 |
| N20 | Fatia da tarefa no lugar de `plan.md` e `spec.md` inteiros | backlog | custo | sim | não | S | N11, N02 |
| N24 | Esforço `low` do implementador em tarefa de pontuação baixa | backlog, só com o dono | custo | sim | sim | M | lote |
| N25 | Perfil Leve no Workflow e gates em paralelo à revisão final | backlog | tempo | sim | sim | M | N13b |
| N26 | Estudo de tarefas em paralelo (REQ-064) e `locks` propostos pelo preflight | backlog | tempo | sim | sim | L | N11, N05 |

Infraestrutura deste repositório, sem versão do plugin:

| ID | Item | Ganho | Esforço |
|---|---|---|---|
| I1 | Contêiner quente no `tools/gate/linux-run.mjs`, logo depois do N00 | 65 a 80 min por roadmap deste porte (estimado) | M |
| I5 | Agente do repositório para decisões delegadas, com pacote de decisão | cerca de US$ 0,32 por chamada opus, cerca de US$ 31 por roadmap deste porte com o N09 (estimado sobre prefixos medidos) | S |
| I3 | G1 completo da volta só quando o diff passa de versão, README e nota | 5 a 11 min por publicação depois do N00 (estimado) | S, só com o dono |
| I6 | G1 no Windows só na publicação, em paralelo com a revisão final | cerca de 11 min por fim de fase depois do N00 (estimado) | S, só com o dono |

O I4 deixa de existir como item: a correção dos tetos em `.claude/rules/workflows-and-lib.md` vai no N00, que já edita o arquivo.

O **N00 é o primeiro card do plano** (escolha do dono). N02, N23, I1 e I5 não têm versão do plugin e correm em paralelo a ele. O N04 (guarda contra stdin) foi incorporado ao N03, sem hook: agente de plugin ignora `hooks` no frontmatter, e um hook de plugin valeria para todo Bash de toda sessão do consumidor. I3 e I6 mudam o gate canônico, então só entram com o dono em pessoa.

**O `.js` fica congelado na 2.11.0:** nenhum card antes do N11 muda o `roadmap-release.js` nem o `coordinator.js`, e nenhuma lib embutida muda, para a base de paridade da divisão não se mover.

### 5.1 Sem versão do plugin

**N02. Linha de base da 2.10.4 no cenário fixo.** Roda em paralelo ao N00, sobre a tag publicada da 2.10.4. É a primeira execução real do workflow depois da 2.8.0, feita no arnês do `tools/measure`, variante parada-retomada, que já lança por `claude -p` com `--max-budget-usd`, em sandbox e com configuração descartável. Antes de gastar, a higiene da #42 (ambiente do `run-batch.mjs` sem `CLAUDE*` e `ANTHROPIC*`, `E53` fixo no `lote-gate.mjs`) e as conferências sem custo do arnês sobre a 2.10.4. Parâmetros da DEC-055: 3 execuções válidas, uma por vez, teto de US$ 18, parada acima de US$ 6 por execução. A sessão passa `targetBranch`, para o caminho antecipado ligar (#34), e o sandbox fica sem `install`, para o reuso do E99 aparecer; a retomada mostra o reuso do E102 e as fases fixas por invocação. Mede também o gatilho da #20. Aceite: relatório com contagens por modelo, custo e duração por fase, sem nomes de projeto nem caminhos; todo defeito bloqueante vira card antes do N12. Ganho: base comparável com a 2.12.0 e a 2.13.0 por até US$ 18, no lugar de uma entrega dedicada de até US$ 60 que não seria A/B (o E53 mediu US$ 3,78 a 3,88 por execução válida, com contagens estáveis). O que o cenário pequeno não mostra (contexto do implementador, pausas de Bash, vitest) vem das execuções reais que os consumidores fizerem na 2.10.4 por necessidade própria, lidas pelo N01. Se o delegado ainda quiser uma execução real dedicada, ela usa `plan-only` e depois `run`, `targetBranch`, teto de US$ 45 por invocação e US$ 60 no total, depois de uma sonda de centavos do `--max-budget-usd` com workflow em segundo plano. Risco: o arnês não rodar na 2.10.4 sem ajuste (não verificado); guarda: as conferências sem custo vêm antes. Pede DEC de gasto (D6).

**N23. Sonda do prefixo compartilhado.** Agentes do mesmo papel lançados a menos de 30 s leem do cache só parte do prefixo (8,9 mil de 62 mil tokens nos agentes sem `agentType`; 6,8 mil de 19,9 mil nos revisores). A documentação diz que o prefixo só é compartilhado quando o retrato do git status coincide, e o workflow faz commits entre agentes. A sonda lança pares de agentes haiku do mesmo tipo, com e sem commit no meio e com e sem `includeGitInstructions: false`, e lê o `cache_read` da primeira requisição. Teto de US$ 1 (a sonda de composição custou US$ 0,04). Aceite: tabela com os quatro braços e a conclusão. Se o retrato for a causa, o N07 passa a recomendar a configuração na sessão que lança o workflow e o N12 usa um tipo de agente só para todos os passos mecânicos. Ganho: US$ 9 ou mais na amostra (4%, estimado, só se a hipótese se confirmar). Se a causa for a posição dos pontos de cache, a sonda fecha sem mudança.

**I1. Contêiner quente no gate.** Contêiner quente no `tools/gate/linux-run.mjs`, logo depois do N00: um clone persistente por worktree, reaproveitando a foto da árvore do `linux-run`, com conferência do hash da árvore testada e trava contra dois gates ao mesmo tempo. Ganho: 65 a 80 min por roadmap deste porte (estimado; os implementadores gastaram 166 de 411 min em teste, com 17 a 22 s de preparação por chamada).

**I5. Agente do repositório para decisões delegadas.** Em `.claude/agents/`, modelo opus, só leitura (Read, Grep, Glob e Bash para git), sem skills. As 52 decisões delegadas de duas sessões rodaram em `general-purpose`, com 45 mil tokens de contexto inicial e 27 requisições em média, e custaram US$ 93,52. O orquestrador entrega um pacote de decisão (pergunta, opções, caminhos e trechos), para o delegado não refazer a exploração. A regra do dono (decisões pelo opus) não muda; muda o tipo de agente. Aceite: um script lê o primeiro `usage` de cada subagente e confere contexto inicial de até 16 mil tokens. Ganho: cerca de US$ 0,32 por chamada (estimado sobre prefixos medidos).

### 5.2 Versão 2.11.0: remover o agy e cortar fora dos `.js`

**N00. Remoção do porte agy.** Decisão do dono de 2026-12-04; é o primeiro card do plano e da 2.11.0, antes dos cards que ele destrava. Escopo: apagar os 15 arquivos com agy no nome (`lib/agy-routing.mjs`, `scripts/agy-bridge.py` e seu teste, `coordinator-agy.py` com 2 testes e a fixture, `roadmap-release-agy.py` com 6 testes e a fixture; 564 KB); tirar os ramos de Antigravity dos `SKILL.md` e das referências de `roadmap-release`, `plan-coordinator`, `roadmap-planner`, `roadmap-tracker` e `deep-researcher`, deixando nos dois `SKILL.md` de workflow uma linha neutra ("sem a ferramenta `Workflow`, pare"); tirar do `preflight.mjs` o modo `discover --page` e o `isAutomatic`; ajustar os testes que citam agy (`plan-tool.test`, `independence.test` T11, `docs.test`, `flow.test`, `prompts.test`, `preflight.test`); trocar a seção "Antigravity (agy)" do README do plugin por duas linhas (porte removido na 2.11.0, última versão com ele 2.10.4); em `.claude/rules/workflows-and-lib.md`, tirar `agy-routing.mjs`, o item "agy bridge" e a seção "Delivery checklist: roadmap-release.js", e escrever os tetos de 286.500 e 91.000 que os testes cobram (o antigo I4). Não remove os links `AGENTS.md`, o histórico de decisões, logs, notas e relatórios, nem a pasta `docs/plans/productivity-tools-agy/`. O `.agents/skills.json` sai se o dono confirmar. Aceite: nenhum arquivo com agy no nome em `plugins/` e `.agents/`; teste novo em `independence.test.mjs` com zero menções a `agy`, `antigravity` e `run_workflow` nos arquivos do plugin que não são teste, salvo a nota do README; `roadmap-release.js` e `coordinator.js` idênticos byte a byte aos da 2.10.4; saída de `discover --slice` igual antes e depois nas fixtures; `removedTests` declarado na spec para os 9 arquivos de teste; G10 e G1 no Windows com 0 falhas e a duração do G1 gravada; `claude plugin validate`, lint e `embed --check` verdes; teste de comportamento dos dois skills seguindo o `SKILL.md` ao pé da letra, como manda `.claude/rules/skills.md`. Ganho: G1 no Windows de 1.465 a 1.713 s para cerca de 690 s (medido sem os arquivos agy em 2026-12-03); fim da lista de paridade e do registro de lacuna em todo card do `.js`; menos prosa nos `SKILL.md` (o do `plan-coordinator` está em 5.814 de 6.000 bytes LF; medir quanto libera). Risco: quem usa o plugin pelo Antigravity perde o caminho; guarda: nota de versão em destaque e a tag `productivity-tools--v2.10.4`. Substitui a DEC-004 e a DEC-057 do roadmap pós-2.8.0 e encerra o REQ-101; as issues #16 e #32 fecham com autorização do dono.

**N01. Coletor determinístico de custo e tempo.** Hoje cada análise reescreve scripts sobre as transcrições. Levar ao `tools/measure` um coletor que, por execução, versão do plugin, papel e rótulo, emita: tokens por tipo e custo; escrita de cache de 5 min e 1 h; primeira requisição; perdas por pausa acima do TTL; `duration_ms` por agente (a R8 do relatório de 2026-11-30); spawns por entrega; achados por revisor. O leitor de transcrições é um módulo do plugin (junto do `verify-run.mjs`), que o `tools/measure` importa como já faz em `run-batch.mjs:20-22` e que o N08 reusa; por isso sai na 2.11.0. A #42 passa para o N02. Mede também a sessão orquestradora (custo e contexto médio por requisição), o contexto final por implementador e as invocações por entrega. Emite ainda: custo e minutos por card, nível e executor; partes por projeto e a ordenação dos papéis deixando cada projeto de fora, sem nomes (um consumidor responde por 70% da amostra); leitura de cache na primeira requisição de pares do mesmo papel; pausas acima de 300 s seguidas de reescrita, por papel; reexecuções de revisor separadas entre tarefa retomada e não retomada; minutos entre invocações e itens de `authorizeExternal` por invocação; fingerprints distintos por entrega. Aceite: sobre uma execução 2.8.0 guardada, os totais conferem com o `session-metrics.mjs` com diferença até 1%; fixture sintética versionada; saída em JSON sem conteúdo das transcrições nem nomes de pasta de projeto. Risco: formato de transcrição muda; guarda: fixture mínima versionada.

**N09. Modo Agent como caminho rápido.** Estender a seção "Agent mode and the integration queue" do `operator.md` com o pipeline que rodou E71 a E102 e seus níveis. É o primeiro card de cerimônia da 2.11.0, logo depois do N00 e do leitor do N01.

| Nível | Quando | Cerimônia |
|---|---|---|
| Leve | só docs e texto, ou até 2 tarefas sem caminho sensível | spec e plano num agente só (opus, esforço médio), revisão curta do plano, um implementador, revisão opus do card inteiro com esforço médio, gate |
| Padrão | 3 tarefas, sem caminho sensível | spec opus, plano sonnet com revisão, um implementador, revisão opus, até 1 correção |
| Pesado | 4 tarefas ou mais, ou qualquer caminho sensível | padrão, mais revisão por tarefa, revisão opus de esforço alto e revisão de segurança quando houver efeito externo |
| Publicação | sempre | revisão final adversarial opus e G1 no candidato |

Regras que valem em todos os níveis. Cada papel usa o agente do plugin, nunca `general-purpose`: `spec-author`, `plan-author`, `implementer`, `task-reviewer` e `final-reviewer` (contexto inicial de 14 a 16 mil tokens contra 44 a 49 mil). O prompt do implementador leva a linha `CAPTURE:`, senão o N03 e o N21 não valem neste modo. Os gates são rodados pelo orquestrador direto no Bash, em segundo plano, com a saída em arquivo, como o passo 3 da seção já manda; agente só entra quando um gate falha (12 agentes de gate custaram US$ 12,54 em duas sessões). O registro no roadmap usa a CLI do tracker numa chamada, sem agente. Decisões delegadas rodam em segundo plano e, quando independentes, numa chamada só por fase. A sessão orquestradora recomeça a cada fase, com o estado nos arquivos do roadmap. A revisão do card inteiro fica em todos os níveis: cards de 1 a 3 tarefas tiveram 5 defeitos reais em 17. A revisão do plano fica também no Leve: foi a de menor custo por achado (US$ 0,09, com 5 `important`). Caminhos sensíveis, que sobem para Pesado: `roadmap-release.js`, `coordinator.js` e o filho da divisão, `agents/*.md`, `SKILL.md` e `operator.md`, `capture.mjs`, `pre-merge.mjs`, `plan-tool.mjs`, as libs embutidas, autorização, efeito externo, apagamento ou `prune`, registro de estado. Esteira opcional de 2 cards: o card seguinte faz spec, plano e implementação no próprio worktree enquanto o atual está em revisão, gate ou merge, só quando o grafo de dependências e os arquivos não se cruzam; card Pesado roda sozinho; os gates continuam um por vez; a esteira volta ao modo em série no primeiro conflito de sync ou retrabalho. Baixar o esforço do revisor no Leve só com medição e com o dono, pela tabela de roteamento. Aceite: regra escrita, sem citar pacotes de terceiros (`independence.test`), e o nível anotado no card em texto livre, sem mudar `roadmap-format.mjs` nem o checker; pelo N01, nas duas publicações seguintes: custo e minutos por card e por nível, escapes por nível, conflitos de sync na esteira, contexto inicial dos agentes. Ganho: cerca de US$ 35 por roadmap deste porte em sessão e gates (estimado); 15% a 30% do calendário por card com a esteira (estimado; só 88,7 de 901,8 min com agentes tiveram mais de um ao mesmo tempo). Reabre se um defeito real escapar no nível Leve.

**N03. Suíte completa fora do revisor, hash de árvore, duração e stdin.** `agents/task-reviewer.md` manda reexecutar checagens "de que duvida" (linha 32) e, em tarefa retomada, todas (linha 33). Mudar: o `capture.mjs` grava na linha de captura `treeHash` e `durationMs`; o revisor lê o `<seq>-line.json` ao lado do arquivo que o prompt já mostra em `path:`, confia na captura quando o hash é igual ao da árvore do head medido e o arquivo mostra pelo menos 1 teste executado, e reexecuta só a checagem estreita. A regra vale já na 2.11.0 nos dois executores, sem mudar o `.js`: o `checkCapture` assina o objeto inteiro e aceita os campos novos. Desenho do hash: cópia do índice real, `add -A` e `write-tree`, como em `tools/gate/linux-run.mjs:62-72`; calculado antes e depois do comando, `null` se divergir ou se o git falhar, sem mudar o exit nem a linha. Tarefa retomada continua reexecutando (D4); confiar em linha de execução anterior com o mesmo `cmdDigest` e a mesma árvore só entra se o N01 medir que mais da metade das reexecuções vem de retomada, com decisão do delegado. `agents/implementer.md` com teste direcionado no ciclo vermelho-verde e suíte completa uma vez. Nos agentes que usam Bash, a regra de stdin: entrada de `/dev/null` e script gravado em `.pt-review/` ou fora da árvore, para não mudar o hash (cerca de 35 min medidos em dois comandos presos). Aceite de publicação, determinístico: `capture.test` para hash igual, diferente e nulo, `agent-contracts.test` para o texto dos agentes. Medida depois de publicar, pelo N01: pausas de Bash acima de 300 s em revisor. Ganho: US$ 5,56 de cache reescrito no revisor (medido) e cerca de US$ 4 no implementador (estimado); cerca de 4 h de Bash de revisor. A primeira pausa da suíte completa no implementador (US$ 7,97 dos US$ 12,04) continua e é do N22. Reabre se a revisão final ou o gate pegar um defeito que a reexecução teria pego. Cobre parte do F7.

**N22. Espera em fatias no `capture.mjs`.** Uma pausa de Bash acima de 5 min faz o agente reescrever o contexto inteiro (US$ 0,31 em sonnet com 125 mil tokens); uma consulta curta dentro do prazo custa cerca de US$ 0,0125 e renova o cache. `capture.mjs run --wait-max 240` devolve um envelope "ainda rodando" com um id quando o comando passa do limite, e `capture.mjs wait <id>` continua a espera, sempre abaixo de 5 min por chamada. Antes da spec, uma sonda local sem custo de modelo: o processo destacado sobrevive ao fim da chamada de Bash no Git Bash, no WSL e no contêiner? Onde não sobreviver, o `run` bloqueia como hoje. O envelope "ainda rodando" não pode passar por resultado: sai sem `digest` e com `error`, para o `captureLine` do `.js` recusar. Aceite: `capture.test` com comando lento simulado e com processo órfão; contrato dos agentes; pelo N01, depois de publicar, pausas acima de 300 s seguidas de reescrita iguais a 0 em todo papel que usa `CAPTURE`. Ganho: com o N03, cerca de US$ 15 dos US$ 19,17 perdidos em pausas (6,8%, estimado); sozinho, cerca de US$ 6. Risco: processo de teste órfão; guarda: `wait` com prazo total e limpeza pelo id.

**N07. Sonda de ambiente, de saúde e de autorizações.** `preflight.mjs` mede no Windows `flock`, `jq` com `\r` e `core.fileMode`, e a taxa de criação de processos numa medição própria (o modo `procs` do `verify-run.mjs` só lista), grava a duração do G1 e recomenda WSL ou reinício. A saída vai em `warnings` ou num campo próprio do `preflight.mjs`; `envFacts` é escrito pelo agente de preflight dentro do Workflow e não muda aqui. Vira `errors` quando um gate configurado usa a ferramenta quebrada: o aviso sozinho não teria evitado a primeira execução da E33 (4,5 h em série), que caiu por CRLF do `jq`. Com o plano já existente, a opção nova `--authorize-external` recebe a lista atual, calcula o fingerprint do plano e lista, antes do lançamento, as tarefas externas, as evidências de critério e os gates restritos ainda sem autorização, no formato `@fingerprint`, e as evidências que vão parar a execução. `SKILL.md` e `operator.md` passam a recomendar, quando o plano tem efeito externo: `plan-only`, a lista, uma resposta da pessoa, `run`. A pessoa continua autorizando item a item; nada entra em `authorizeExternal` sem a resposta dela. A saída de `discover` não muda. Aceite: testes com ambiente e plano simulados. Ganho: evita a primeira parada por autorização, isto é, uma retomada (cerca de 15 min e US$ 2 a 3 no porte da E33, medido) mais a espera pela pessoa. As outras duas levas de autorização da E33 vieram da troca de fingerprint, que é do N15.

**N08. Diagnóstico de parada.** Um script (`verify-run.mjs explain` ou `operator-digest.mjs`) resume execução, fase, causa, agentes mais longos e comandos com timeout; o `SKILL.md` orienta lançar de sessão limpa e não investigar a transcrição na principal. Ganho: cerca de US$ 8 a 10 por sessão pesada (estimado); cerca de 30 comandos manuais de diagnóstico na E33 (medido). O script usa o leitor de transcrições do N01, sem um segundo parser. Medida depois de publicar: tempo entre uma parada e o relançamento quando não há espera por pessoa (73 e 102 min em dois intervalos da E33; meta de até 15).

**N05. Dependência para frente e tracker.** O `plan-tool` aceita `deps` com número maior que o da tarefa, e o laço do `roadmap-release` percorre o array na ordem (F1). O `plan-tool` passa a recusar sempre, sem tocar o `.js`; a spec confere antes as fixtures do modo de adoção e o coordinator, que hoje aceita qualquer ordem (`topoLevels`, `plan-tool.mjs:201`). No mesmo card: `verify-commit` devolve as refs que contêm o commit (PT-048) e a saída em texto mostra o ID criado (PT-049). Aceite: testes por item. O código da regra nova entra em `NEW_RULES` do `progress.mjs` (linha 136), para um plano do coordinator em andamento parar como plano antigo e não como "plano mudou". `agents/plan-author.md` ganha a regra, porque 4 dos 78 planos `plan/1` deste repositório têm dependência para frente e a recusa viraria rodada paga de correção. A nota de versão avisa: feche as entregas em andamento antes de atualizar, porque tarefas já commitadas não se renumeram. A regra mora no `plan-tool.mjs`, que não é lib embutida.

**N06. vitest.** `test-extract.mjs` usa a última linha de resumo e extrai nomes do vitest, para o gate parar de cair no número do agente. Aceite: fixtures sintéticas no formato da saída do vitest, pela regra de privacidade do repositório público; `failedNames` não nulo. Reabre a DEC-012 pelo gatilho cumprido.

**N21. Dieta de contexto e de saída do implementador.** O implementador é 45% do gasto da amostra (US$ 102,84, sendo US$ 48,13 em escrita de cache), com 22,6 requisições e 125 mil tokens de contexto final por agente, 217 resultados de ferramenta acima de 20 mil caracteres e 158 leituras repetidas. Fora do `.js`: `agents/implementer.md` manda rodar checagens por `capture.mjs run --brief` e ler com `offset` e `limit`; `plan-tool` avisa tarefa grande demais. Aceite: testes de contrato do agente e do `plan-tool`; depois de publicar, contexto final por implementador medido pelo N01 contra a base. Ganho não estimado: medir. Risco: leitura parcial perder contexto; guarda: achados da revisão por tarefa sem aumento. No Workflow o `--brief` já está ativo (`roadmap-release.js:657`); no modo Agent ele depende da linha `CAPTURE:` que o N09 passa a exigir. `agents/implementer.md` também manda preferir Edit a Write em arquivo existente e, no relatório, apontar a linha de captura em vez de colar a saída do teste (cerca de US$ 2, estimado; a saída é 26% a 30% do gasto e cerca de 70% dela é raciocínio). Não ordenar este card contra o N12 antes do N02 e do N01.

### 5.3 Versão 2.12.0: dividir e pôr as leituras em paralelo

**N11. Filho Spec+Plan.** É o primeiro card que toca o `.js` (DEC-056; DEC nova registra que os cards fora do `.js` correm em paralelo). Extrair o trecho contíguo de spec e plano (linhas 2613 a 2939, 29.154 caracteres medidos) para `productivity-tools:release-specplan`, levando `loadVia`, `commitChecked` e as funções puras usadas só ali: `checkSpecLoad`, `checkPlanLoad`, `tasksFromPlan`, `evidenceFromPlan`, `evidenceGaps`, `stopOrCarry` e as auxiliares só delas (cerca de 5.400 caracteres as seis). Com o agy removido no N00, nada mais lê essas funções do pai. `fail()` e `persistReviews` ficam no pai. O primeiro passo da spec é medir o ganho líquido: o trecho usa `reviewLoop`, o mesmo `runReviewLoop` das revisões de tarefa, final e delta, e `readSlices`, além de `op`, `fail`, `BOUND` e `AUTH`; sem `import`, o filho recebe cópias geradas por `embed.mjs`, com `--check`. Contrato de entrada e saída como na análise de código (entrada: contexto da entrega, flags do setup, textos já montados; saída: `{failKind, msg, doNow, ops, specData, plan, reviews, concerns, acceptedRisks, skips}`). Condições da sonda: um nível de aninhamento, filho visível ao usuário (guarda em `args`), sem `import`, locks só no pai. Também no escopo: registrar o filho em `workflows` do `plugin.json`; descrição mínima com "never call directly"; subir o `compatibility` e reescrever o lançamento de reserva por `scriptPath` do `SKILL.md`, que não chega ao filho; o `preflight.mjs` confere o limite de 524.288 bytes de cada arquivo de `workflows`; os cinco executores de teste que montam o script sem `workflow` ganham o stub; o `tools/measure` (`assertArmsCurrent`, `checkLoopWorkflow`, `extractPure`) passa a ler também o filho. Aceite: mesma sequência de rótulos, modelos e esforços no caminho feliz antes e depois; casos de retomada com spec e plano reaproveitados e tarefas congeladas; stub de `workflow()` que reproduz a sonda; limite de tamanho por arquivo; `flow.test` com a lista de `workflows`; conferências sem custo do arnês verdes. Ganho: libera cerca de 30 mil caracteres no pai (estimado: 29.154 do trecho mais as puras, menos a cola do contrato; medir) e destrava REQ-113 peça 2, `dropStaleBound`, `recordCommands`; o roadmap anterior gastou 8 DECs e cerca de 60 a 80 min só com o teto. Risco: retomada divergir, e a composição com o plugin instalado pelo marketplace não foi sondada; guarda: os testes acima e 1 ou 2 execuções do cenário fixo com parada e retomada depois da publicação. Reabre se o ganho líquido medido ficar abaixo de 15k caracteres.

**N13a. Leituras em paralelo e limpeza.** Logo depois do N11, na 2.12.0. `readSlices` (`roadmap-release.js:1816`) lê as fatias em série, um `script-runner` por fatia; passa a ler em paralelo depois da fatia 0, no pai e na cópia do filho, com o mesmo nonce por fatia e a mesma regra de repetição. O `preflight-early` roda em paralelo com a discovery, se a spec confirmar que nenhum dos dois lê o que o outro escreve; se não confirmar, fica só a parte das fatias. No mesmo card, sem mudar chamada: saem das funções puras os ramos que só o `.py` alcançava (por exemplo o prompt sem `ctx.capture` e a revisão sem `ctx.diffPath`), com a contagem de caracteres liberados. Nenhuma chamada é acrescentada, removida, condicionada ou trocada de modelo; uma DEC do delegado registra que o gatilho da DEC-071 não se aplica. A parte do `coordinator.js` vai com o N10. Aceite: no executor simulado, o mesmo conjunto de rótulos, modelos e esforços, e cada leitura fatiada em até 2 latências em série, medido com latência fixa por chamada (`flow-exec.mjs:241`); testes de prompt sem mudança de texto nos caminhos vivos. Ganho: 5 a 7 min por invocação no porte da E33, que gasta 47 a 50 agentes de cerca de 10 s em série nas leituras de cada retomada (estimado sobre tempos medidos). Risco: rajada de chamadas haiku bater em limite de taxa; guarda: a repetição por fatia que já existe e a execução do cenário fixo depois da 2.12.0.

### 5.4 Versão 2.13.0: cortes de chamada contada

**Primeiro item da versão: o teto do `coordinator.js`.** `external-auth.mjs` e `plan-digest.mjs` são embutidas nos dois arquivos (`coordinator.js:791` e `:1082`), então os cards desta versão podem crescer o coordinator, com 913 caracteres de folga. Antes deles: uma DEC (DEC-042) subindo o teto, ou a exigência de que o código novo vá para scripts não embutidos.

**N15. Retomadas sem repetição.** Três peças, todas sobre mecanismo que já existe. (1) A aprovação da revisão final já é reaproveitada (`skipReview`, `roadmap-release.js:1164` e `:3187`), mas só é gravada depois de gates e evidência (`:3322`); quando a invocação cai antes, a retomada refaz a revisão inteira. Gravar a aprovação também no registro de falha, com a chave atual (spec, plano, árvore e ponta do alvo) mais a versão do plugin. (2) Assinar e repetir o `run-record key` (F2): a cópia corrompida refez spec e plano, trocou o fingerprint e derrubou as autorizações; registrar também por que spec ou plano não foram reaproveitados. (3) Linha de base do checker no chamador: comparar as listas de erro de antes e depois e reprovar só erro novo (F3), sem mudar o checker, que é cópia vendorizada em cada roadmap. Sai deste card o pedido único de autorizações: ele existe desde a 2.5.0 (`:3078-3081`). Ganho: na E33, 3 ciclos extras de revisão final (cerca de US$ 18 e 45 min, medido o evento) e duas levas de reautorização por troca de fingerprint. Aceite: testes de retomada por peça; pelo N01, fingerprints distintos por entrega sem mudança de tarefa iguais a 0. Risco: reaproveitar aprovação de árvore diferente; guarda: a comparação de árvore que já existe, com os arquivos de registro fora dela.

**N16. Evidência obsoleta.** Evidência externa grava o `headSha`; quando o gates-fix volta bloqueado pela mesma evidência externa, a retomada não relança revisão nem correção e responde com a ação de atualizar o estado externo; opcional: passo de atualização declarado no plano. Ganho: na E33, 3 invocações, 2,1 h, US$ 35 (medido o evento). Risco: parar cedo demais; guarda: só com a mesma falha apenas em linhas externas e sem commit novo.

**N12. Agente enxuto.** Novo agente de passos mecânicos (Bash, Read, Write, `omitClaudeMd`) e um revisor somente leitura para spec, plano e conflitos; `agentType` em todas as chamadas inline. Ganho: cerca de US$ 10 se a primeira requisição cair só para 25 mil tokens; US$ 13 a 17 (5,7% a 7,6%) pedem os agentes mecânicos em 10 mil ou menos (estimado; o `script-runner` começa com 5 mil). Trocar o `agentType` muda o prompt de sistema, então conta como mudança de chamada contada. Aceite: contagem de rótulos e `agentType` no executor simulado; depois de publicar, primeira requisição até 10 mil nos mecânicos e até 25 mil no revisor, pelo N01. Risco: etapa que precisa de regra do `CLAUDE.md`. O bloco PROJECT derivado é só um ponteiro para o `CLAUDE.md`, e um agente com `omitClaudeMd` iria lê-lo; por isso os prompts dos passos mecânicos saem sem o bloco, ou com a instrução de não ler o `CLAUDE.md`, e o aceite mede a primeira requisição assim. Se a sonda N23 confirmar o retrato do git como causa, todos os passos mecânicos usam um tipo de agente só, para compartilhar prefixo.

**N13b. Menos viagens.** Na 2.13.0, com lote. Subcomando de carga única em `spec-tool` e `plan-tool` (5 chamadas viram 1). O antecipado passa a devolver `envFacts` (hoje `S_EARLY` só tem `skipped`, `integrationWorktree` e a medida); quando ele é aceito, o `preflight` sonnet dá lugar a uma conferência de `targetHead` e `status` por `script-runner`, que continua existindo porque o alvo pode ter andado durante a discovery. Lentes spec e quality em paralelo, sem fundir; quando a lente spec pedir correção, a quality roda de novo em modo `restricted`. Aceite: contagem de rótulos no executor simulado no caminho feliz (de 59 para cerca de 50 com 5 tarefas) e no caminho de correção. Ganho: 8 ou mais spawns por entrega e um agente sonnet a menos por invocação (estimado).

**N14. Retomada barata.** O `.js` não guarda estado entre invocações (`operator.md:124`) e precisa sempre de `plan.tasks` (`roadmap-release.js:3063`), então só se dispensa a leitura que o caminho retomado não consome. A spec começa listando, por caminho de retomada, quais são; onde houver, o script responde um envelope curto, sempre com o run token no nonce. Também discovery compacta para cartões fora de candidatura. Ganho: hipótese; a análise do consumidor estimou cerca de 40 agentes e 9 a 11 min por retomada, sem demonstrar quais leituras saem. Aceite: contagem de rótulos numa retomada simulada. Se a lista não fechar, o card se reduz à discovery compacta. Risco: leitura obsoleta; guarda: o digest é calculado pelo script, não pelo agente. Depende do N13b; os minutos da retomada são meta do N13a, os agentes são meta deste card.

**N10. `coordinator`.** `commit-step.mjs` recebe vários passos e aplica o evento de commit no mesmo processo; `sweepCommitted` usa um `git status` só; o chamador (`coordinator.js:1631`) passa o corpo do commit exigido pelo plano (PT-046). Mecânicos caem de cerca de 2N + 3W para N + 4W por plano (N passos, W ondas; estimado). Entra no lote da 2.13.0, quando o teto do E92 sobe uma vez (por exemplo 95.000, com DEC). Aceite: `progress.test` e `flow.test` do coordinator. Pode voltar antes se um bloqueante do coordinator, como a #36, não couber nos 913 caracteres de folga. O pilar é tempo, porque os agentes cortados são haiku de cerca de US$ 0,0024. Entram também as fatias em paralelo do `coordinator.js`, que o N13a deixa de fora por causa do teto.

### 5.5 Backlog: depois de medir

**N17. Scripts no lugar de sonnet, parte 1.** `preflight` por script, relatório renderizado do resultado, leitura e escrita do registro de revisões por script, marcas de progresso de tarefa externa por código. Ganho: cerca de US$ 15 na amostra (6,6%, estimado; custo medido hoje nessas etapas). Risco alto nas marcas de efeito externo; guarda: revisão T3 e os testes de guarda e evidência. Sem o porte agy, deixa de pedir lista de paridade e registro de lacuna.

**N18. Scripts no lugar de sonnet, parte 2.** Gates e evidência num script que devolve o envelope (volta ao agente quando o runner não for reconhecido); pre-merge, merge e reuso numa chamada, com o agente só em conflito; sync com integridade de testes; setup e cleanup por script; comandos do roadmap no docs via `verify-run group`. Ganho com N13b e N17: mecânicos de cerca de 30 para 10 a 12 por entrega de 5 tarefas e piso de 200 mil tokens por entrega (estimado). Dividir em pelo menos dois cards.

**N19. Revisão combinada em raio de impacto baixo.** Há evidência para os dois lados: a DEC-773 (revisor sonnet, sementes) viu a revisão única achar 18 de 40 contra 20 de 40 e custar mais; em campo, com opus, as duas lentes acham quase só `minor`. Só com lote de sementes, e só adotar se a combinada achar pelo menos o mesmo número de achados `important`. Ganho: cerca de US$ 12 na amostra (5,5%, estimado). O N01 passa a dar, sem custo, quantos achados de cada lente a outra lente ou a revisão final também pegaram na amostra existente, como evidência prévia ao lote.

**N20. Fatia da tarefa.** O prompt do implementador, montado no `.js`, leva a fatia da tarefa e evita ler `plan.md` e `spec.md` inteiros. Ganho: US$ 3 a 4 na amostra (estimado). Fazer só se o N02 confirmar as leituras.

**N24, N25, N26 (backlog).** N24: lote com esforço `low` do implementador em tarefa de pontuação baixa no roteamento, até cerca de US$ 11 na amostra (5%, estimado); contraria a tabela de roteamento, então só com o dono. N25: perfil Leve dentro do Workflow (spec e plano num autor só para até 2 tarefas sem efeito externo) e gates em paralelo à revisão final quando nenhum gate tem `needsLock`; 5 a 10 min por entrega pequena (estimado). N26: estudo de tarefas em paralelo (REQ-064) depois do N11 e do N05, e `locks` propostos pelo preflight a partir dos gates.

As marcas de efeito externo do N17 só entram depois que o N15 medir as retomadas.

### 5.6 O que não fazer neste release

- Cache de 1 h para implementador e revisor (medido: sai mais caro).
- Baratear `script-runner` por custo (US$ 2,90 em 1.213 agentes). O problema é tempo, tratado por N13a, N13b e N18.
- Fundir lentes de revisão ou trocar o revisor para sonnet sem lote.
- Pular `test-integrity` quando o diff não tem teste: o agente é haiku, ganho irrisório.
- Hook de plugin para barrar stdin (ver N03).
- Pré-autorização condicional de publicação, que afrouxaria o portão; só o dono em pessoa (D8).
- Autorização presa ao digest de cada item, e não ao do plano: mexe em efeito externo; esperar N15 e medir se as autorizações repetidas continuam.
- context-mode e hooks como canal de dados de volta ao workflow.
- Trocar o executor dos consumidores pelo modo Agent por custo: em card pequeno os dois custam parecido (seção 1, item 6).
- Portar ou manter o agy: removido no N00.
- Subir o tamanho da fatia de leitura assinada: o limite existe por causa da cópia literal em haiku (#20); o ganho de tempo vem do N13a.

## 6. Publicações

| Versão | Conteúdo, na ordem | Condição |
|---|---|---|
| (sem versão, em paralelo ao N00) | DECs de abertura; N02; N23; I1; I5 | N02 e N23 com DEC de gasto (até US$ 18 e até US$ 1) |
| 2.11.0 | N00, N01, N09, N03, N22, N07, N08, N05, N06, N21 | Sem lote pago: `roadmap-release.js` e `coordinator.js` idênticos byte a byte aos da 2.10.4, nenhuma lib embutida muda, a saída de `discover --slice` não muda. Nota de versão declara a remoção do agy |
| 2.12.0 | N11, N13a | Mesmos rótulos, modelos e esforços no executor simulado; DEC do delegado de que o N13a não aciona lote; depois de publicar, 1 ou 2 execuções válidas do cenário fixo (até US$ 12, até US$ 6 cada), com DEC de gasto |
| 2.13.0 | DEC do teto do `coordinator.js`; N15, N16, N12, N13b, N14, N10 | Um lote pago do cenário fixo com DEC nova, nos parâmetros da DEC-055 (até US$ 18) |
| backlog | N17 a N20, N24 a N26, autorização presa a cada item | Medição da 2.13.0; N24 e a autorização por item só com o dono |

Gasto pago previsto: até US$ 49 em três momentos, todos no mesmo cenário e comparáveis.

O roadmap novo cobre até a 2.13.0 (D2). Push, tag e publicação seguem o `CLAUDE.md` do repositório: exigem autorização explícita do dono.

## 7. Metas e verificação

Contagem e profundidade de chamadas se medem no executor simulado dos testes (`fixtures/flow-exec.mjs`), determinístico e sem custo. Custo se compara no cenário fixo do `tools/measure`, variante parada-retomada: base no N02 (2.10.4), conferência depois da 2.12.0 e lote na 2.13.0. As execuções reais dos consumidores, lidas pelo N01, servem de acompanhamento: uma execução contra outra, com cards diferentes, não é A/B. São metas estimadas, não promessa.

| Métrica | Hoje | Meta | Como se mede |
|---|---|---|---|
| G1 no Windows | 1.465 a 1.713 s | até 720 s depois do N00 | duração gravada pelo gate; 690 s medidos sem os arquivos agy |
| Tamanho do `roadmap-release.js` | 286.255 de 286.500 | pai até 255.000 depois do N11 | teste de tamanho; 29.154 do trecho mais cerca de 5.400 das seis puras, menos a cola (estimado) |
| Chamadas de agente, entrega de 5 tarefas, caminho feliz | 59 | até 50 depois da 2.13.0 | executor simulado |
| Latências em série das leituras fatiadas de discovery, spec e plano | uma por fatia | até 2 por leitura depois do N13a | executor simulado com latência fixa por chamada (`flow-exec.mjs:241`) |
| Custo fixo de uma retomada | cerca de 55 agentes e 15 min (E33, WSL, 2.8.0) | até 8 min depois da 2.12.0; até 40 agentes depois da 2.13.0, até 20 se a lista do N14 fechar | N01 sobre execuções reais |
| Paradas por autorização numa entrega com efeito externo | 3 levas na E33 | 1, antes do `run`, mais as que o plano pedir | N01; contagem de `authorizeExternal` por invocação |
| Reautorização por troca de fingerprint sem mudança de tarefa | 2 na E33 | 0 | N01; fingerprints distintos por entrega |
| Invocações por entrega | 2 a 21 | até 2; até 3 com efeito externo | N01 |
| Minutos entre uma parada e o relançamento, sem espera por pessoa | 73 e 102 (E33) | até 15 | N01 sobre a sessão orquestradora |
| Custo por card no modo Agent | mediana de US$ 3,90 em subagentes e cerca de US$ 7,8 no total (31 cards, sem nível) | Leve até US$ 5 e Padrão até US$ 9, no total | N01, nas duas publicações seguintes |
| Minutos por card no modo Agent | mediana de 17 (fase da 2.9.0) e 36 (fase da 2.10.0) | 15% a menos por nível | N01 |
| Contexto inicial de agentes de decisão e de revisão no modo Agent | 44 a 49 mil tokens | até 16 mil | N01; primeiro `usage` de cada subagente |
| Contexto médio da sessão orquestradora | 176k a 317k no Workflow; cerca de 428k no modo Agent | abaixo de 120k e até 150k | N01 |
| Primeira requisição das etapas inline | cerca de 55k tokens | até 10k nos mecânicos, até 25k no revisor | N01 sobre o lote da 2.13.0 |
| Pausas de Bash acima de 300 s seguidas de reescrita de cache | 46 na amostra, 22 em revisor | 0 em revisor (N03); 0 em todo papel que usa `CAPTURE` (N22) | N01 |
| Custo no cenário fixo | base do N02; US$ 3,78 a 3,88 na 2.6.0 (E53) | 2.12.0: mesmas contagens por modelo e custo dentro de 5%; 2.13.0: 20% a 30% a menos | arnês do `tools/measure` |
| Custo projetado na amostra real | US$ 226,76 | 8% a 12% a menos depois da 2.13.0 | N01 sobre execuções reais; acompanhamento |
| Achados `important` por tarefa e na revisão final | base do N02 e do N01 | sem queda | N01 |

## 8. Riscos do plano

- **A divisão atrasa tudo o que vem depois** e pode liberar menos do que o estimado. Mitigação: ela começa já, a spec mede o ganho líquido, e a 2.11.0 entrega ganho sem ela.
- **Cortar cerimônia reduz achado.** Mitigação: nenhum corte de revisão sem lote (N19); caminhos sensíveis sempre no nível pesado.
- **A amostra de custo é da 2.7.0 e 2.8.0.** A 2.9.0 a 2.10.4 mudaram reuso de gates e preflight; o N02 pode reordenar prioridades.
- **Os ganhos estimados se sobrepõem** (N03 com N22 e N21; N12 com N17 e N23; N13a com N14). Não somar.
- **Gasto pago.** Previsto até US$ 49: N02 (US$ 18), N23 (US$ 1), cenário fixo depois da 2.12.0 (US$ 12) e lote da 2.13.0 (US$ 18). Cada um pede DEC.
- **Privacidade (repositório público).** Nenhum relatório novo leva nomes de projeto privado, caminhos ou dado de negócio (precedente da SRC-02). Não usar `git add -A`: o relatório de métricas de 2026-11-30 (SRC-08 do roadmap pós-2.8.0) continua fora do git.
- **Remoção do agy.** Quem usa o plugin pelo Antigravity fica na 2.10.4. Mitigação: nota de versão em destaque e README.
- **Duas mudanças no `.js` na 2.12.0.** Uma regressão pode vir do N11 ou do N13a. Mitigação: cards separados, cada um com paridade no executor simulado, e a execução do cenário fixo depois dos dois.
- **O cenário fixo é pequeno.** Ele não mostra contexto de implementador, pausas de Bash nem leituras com muitas fatias. Mitigação: essas medidas vêm do executor simulado e das execuções reais lidas pelo N01.

## 9. Decisões

D1 a D9: dono delegado (opus), 2026-12-03, com as revisões das duas rodadas. D10: dono. D11 a D13: segunda revisão final (fable), 2026-12-04, a registrar como DEC do delegado.

| ID | Decisão | Descartado | Reabre se |
|---|---|---|---|
| D1 | Abordagem A; o N11 é especificado em paralelo à 2.11.0 | B e C | A spec do N11 medir menos de 15k caracteres líquidos liberados |
| D2 | O roadmap cobre 2.11.0 a 2.13.0; N17 a N20 e N24 a N26 no backlog | Roadmap só da 2.11.0 | O N02 ou o N01 reordenarem o custo dominante |
| D3 | Não subir o teto do `coordinator.js` agora; N10 vai para o lote da 2.13.0 com o PT-046 | Subir já | Mecânicos dominantes medidos no coordinator, ou bloqueante (#36) acima da folga |
| D4 | O revisor confia na captura com guarda por hash de árvore; retomada reexecuta; confiar em linha de execução anterior só com medição do N01 e decisão do delegado | Guarda por head | Revisão final ou gate pegar defeito que a reexecução pegaria |
| D5 | Lentes em paralelo no N13b, com a quality rodando de novo em modo `restricted` quando a spec pedir correção; revisão combinada só com lote (N19); pular `test-integrity` descartado | Fundir sem medir | Gatilhos da DEC-773 |
| D6 | N02 na 2.10.4, no cenário fixo do `tools/measure`, variante parada-retomada: 3 válidas, teto de US$ 18, parada acima de US$ 6 por execução; execução real dedicada só se o delegado pedir, com teto de US$ 45 por invocação e US$ 60 no total | Entrega real dedicada como base | O arnês não rodar na 2.10.4 ou o lote passar do teto |
| D7 | N09 como extensão da seção de modo Agent do `operator.md` | Skill nova; guia só do repositório | Escape de defeito real no nível Leve |
| D8 | Não adotar pré-autorização de publicação sem o dono em pessoa (o mesmo vale para o I3 e o I6) | Delegar ao opus | Pedido direto do dono |
| D9 | N16 na 2.13.0; marcas de efeito externo do N17 depois | Tudo na 2.13.0 | N15 medir as retomadas |
| D10 | **Dono, 2026-12-04:** remover o porte agy do plugin (N00), como 1º card do plano, na 2.11.0 | Remover fora do roadmap; manter congelado; pular ou isolar os testes | Pedido direto do dono |
| D11 | N13a na 2.12.0 sem lote, porque só muda concorrência | Esperar a 2.13.0 | O executor simulado mostrar rótulo, modelo ou esforço diferente |
| D12 | N22 e N23 entram; N24 a N26 no backlog; I6 e N24 só com o dono | - | Sonda do N22 falhar em todos os ambientes |
| D13 | A lista antecipada de autorizações (N07) não é pré-autorização: os itens são presos ao fingerprint de um plano existente e a pessoa responde | Autorização por item, item nu antes do plano, resposta pelo delegado (ficam com o dono) | Pedido direto do dono |

### Só o dono em pessoa decide

1. Na DEC da remoção do agy: o número da versão (recomendado: 2.11.0 com nota em destaque), o fechamento das issues #16 e #32 no GitHub, o destino de `.agents/skills.json` (recomendado: remover) e de `docs/plans/productivity-tools-agy/` (recomendado: manter como histórico).
2. Push, tag e publicação de cada versão e das branches de volta.
3. I3 (G1 completo da volta só quando o diff passa de versão, README e nota) e I6 (G1 no Windows só na publicação): mudam o gate canônico.
4. Qualquer autorização de efeito externo sem a pessoa.
5. Tabela de roteamento: N24, esforço do revisor no nível Leve, adoção do N19.
6. Pré-autorização condicional de publicação (D8) e exclusão no antivírus.

DECs a abrir junto com o roadmap: (1) remoção do agy, de autoria do dono, substituindo a DEC-004 e a DEC-057 e encerrando o REQ-101; (2) ordem do N11 frente à DEC-056 e à DEC-023; (3) gasto do N02; (4) gasto da sonda N23; (5) N13a sem lote; (6) gasto das execuções do cenário fixo depois da 2.12.0; (7) lote pago da 2.13.0; (8) teto do `coordinator.js`.

## 10. Fontes

- Segunda rodada, 2026-12-04: revisões adversariais opus nas lentes de custo, desempenho e viabilidade, e revisão final fable. A revisão final conferiu no código, nos dados ou na documentação os achados que mais mudaram o plano. Não verificou: se o arnês roda na 2.10.4 sem ajuste; se um processo destacado sobrevive ao fim da chamada de Bash em cada ambiente; a causa do prefixo não compartilhado; a composição das chamadas sonnet do cenário fixo, de que depende a meta de 20% a 30%; quantos caracteres os ramos só-agy liberam. Nenhum teste foi rodado e nada foi gasto.
- Revisão final adversarial (fable), 2026-12-03: aprovado com correções, todas aplicadas. Não reconferiu os tempos do modo Agent, a decomposição da sessão de 24,5 h, o rendimento por tamanho de card, os itens `PT-*` nem as páginas web.
- Análises de 2026-12-03 feitas para este plano (somente leitura): issues do GitHub; catálogos dos consumidores; custo e tempo sobre transcrições; a E33 do consumidor (Windows e WSL); análise estática do plugin; pesquisa web.
- Repositório: `docs/plans/roadmap-pos-2-8-0/{state,decisions,log}.md`, `docs/plans/2026-11-30-correcoes-melhorias-pos-2-8-0.md`, `docs/reports/2026-11-30-sonda-composicao-workflows.md`, `docs/releases/`.
- Web: [prompt caching no Claude Code](https://code.claude.com/docs/en/prompt-caching), [workflows](https://code.claude.com/docs/en/workflows), [subagentes](https://code.claude.com/docs/en/sub-agents), [preços da API](https://platform.claude.com/docs/en/about-claude/pricing).
- Os valores em dólar são equivalentes de API pelo `prices.json` de 2026-11-10, conferido com a página oficial na segunda rodada. O acréscimo de contexto longo, que ele não cobra, só se aplica ao Haiku acima de 100k tokens.
