# Plano de melhorias e correções: próxima versão do productivity-tools (pós-2.15.0)

Data: 2026-12-07. Base lida: `release/correcoes-p0-p3` em `3a2f1a07` (productivity-tools 2.15.0 publicado; `origin/main` um commit atrás, só documentação).
Fonte: inventário consolidado e conferido no código (ids M1–M8, P1–P17, D1–D8). Os locais de código abaixo foram reconferidos nesta base; números de linha são aproximados e devem ser reconfirmados por quem executar.

**Atualização (2026-12-07, depois de escrito o plano):** a T0.1 foi feita (`release/pos-2.15.0` criada, enviada e citada no `CLAUDE.md` e em `.claude/rules/release.md`), e a decisão 4i fica encerrada com os nomes propostos para a branch. A decisão 4g também está encerrada pelo dono: `release/correcoes-p0-p3` e `release/pos-2.10.4` apagadas (estavam contidas no `main`); as duas branches locais não integradas foram arquivadas fora do repositório e apagadas; as branches `volta/*` ficam no remoto. Com isso, as pendências 2 e 9 do roadmap antigo (tabela "Destino das pendências") encerram em vez de migrar, e o texto "`origin/main` um commit atrás" acima vale só para o momento em que o plano foi escrito.

Convenções deste documento:

- **[M]** medido em relatório público do repositório; **[R]** recalculado na consolidação do inventário a partir dos dados brutos dos lotes (não consta de relatório público; os dados ficam fora do repositório); **[E]** estimativa; **[S]** suposição não testada.
- Abreviações: `PT/` = `plugins/productivity-tools/`; **RR** = `PT/skills/roadmap-release/workflow/roadmap-release.js`; **SP** = `PT/skills/roadmap-release/workflow/release-specplan.js`; **CO** = `PT/skills/plan-coordinator/workflow/coordinator.js`; **RB** = `tools/measure/run-batch.mjs`.
- Tier de modelo, conforme a política de roteamento do dono: **T0** = haiku/low com conferência determinística; **T1** = sonnet/medium (spec escrita, até 4 arquivos); **T2** = opus/medium (julgamento, spec, revisão, raio de impacto alto); **T3** = opus/high (portão final da branch). Fable só se o dono pedir.
- Esforço: **P** = até cerca de 1 hora; **M** = cerca de meio dia; **G** = mais que isso (não há tarefa G neste plano; se uma virar G, dividir).

## 1. Objetivo e critérios de sucesso

**Objetivo.** Publicar uma versão de correção que (a) impeça a repetição do erro de montagem que contaminou a medição da 2.15.0, (b) corrija os defeitos pequenos confirmados no plugin e (c) feche os resíduos de documentação, sem mexer na arquitetura e sem subir nenhum teto de tamanho.

**Linhas de base (só o que foi medido).**

| Item | Valor | Grau |
|---|---|---|
| Custo por execução, 2.14.0 (3 execuções em `/tmp`) | US$ 4,8602 | [M] |
| Custo por execução, 2.15.0 (3 execuções com `--work` sob a pasta pessoal) | US$ 5,6889 (+17,1%) | [M] |
| 2.15.0 sem o bloco de `CLAUDE.md` injetado | ≈ US$ 5,02 (5,005 a 5,027) | [E] contrafactual; supõe anexo de 6,1 a 6,3 mil tokens e que retirá-lo não muda o comportamento [S] |
| Resíduo atribuível ao plugin | +US$ 0,156 (+3,2%), IC95% de −0,08 a +0,39 | [M]+[E]: indistinguível de zero com n=3 |
| Maior gasto por fase, 2.15.0 (com o bloco) | 1,3698 / 2,7255 / 1,7818 contra orçamentos 2,00 / 3,00 / 2,00 (68,5% / 90,9% / 89,1%) | [M] |
| Maior gasto por fase, 2.14.0 | 1,3039 / 2,4062 / 1,4241 (65% / 80% / 71% dos orçamentos, por cálculo) | [M]; percentuais [R] |
| Resposta prematura do `script-runner` | 3 de 541 despachos, todos em `status-executing` (3 de 44) | [R] |
| Leitura inteira de `operator.md` pela sessão principal | 2 de 6 retomadas na 2.15.0; cerca de US$ 0,17 a 0,18 por leitura | [M]; pode ser ruído |
| Tamanhos LF | RR 235.625 / 255.000; SP 76.486 / 120.000; CO 90.392 / 95.000 (folga 4.608) | [M] |

**Critérios de sucesso (todos verificáveis sem gasto).**

1. Cada tarefa de código tem um teste que **falha antes e passa depois**, nomeado na tarefa; cada tarefa de documentação tem uma conferência determinística (`grep` ou comando com código de saída).
2. `run-batch.mjs` recusa, antes de qualquer chamada paga, um `--work` com `CLAUDE.md` ou `.claude/CLAUDE.md` nele ou em qualquer pasta ancestral (teste em `tools/measure/run-batch.test.mjs`).
3. Toda execução medida grava a contagem de contextos com anexo `instructions`, e a trava `lote-gate.mjs` manda parar o lote quando a contagem é maior que zero num lote sem `--with-claude-md`.
4. `aggregate.json` registra `seedDefect` e `withClaudeMd`.
5. Tetos intactos: RR ≤ 255.000, SP ≤ 120.000, CO ≤ 95.000; nenhuma tarefa sobe teto. Nenhuma tarefa deste plano edita o CO (a folga de 4.608 fica como está). Meta interna: terminar com folga de RR ≥ 15.000 (se uma tarefa ameaçar isso, ela volta ao planejamento).
6. Portões G2 a G8 verdes na candidata e na branch de volta; `embed.mjs --check` nos 5 alvos; revisão opus da candidata inteira com veredito "publicar".
7. Pendências do rastreador corrigidas pela CLI (nenhum bloco marcado editado à mão), e `check-roadmap.mjs` com 0 erros.

**O que este plano NÃO promete.** Nenhuma meta de custo. O efeito em custo de P1 (leitura por seção) e de P3 (retry dirigido) é pequeno e só um lote pago o mostraria: no máximo cerca de US$ 0,1 por execução para P1 [E] e cerca de US$ 0,05 por ocorrência para P3 [R], abaixo do ruído de 3 execuções. Se o dono financiar o lote da seção 5, a expectativa de "cerca de US$ 5,0 por execução" é uma estimativa derivada do contrafactual, não um critério de aceite da versão.

## 2. Ondas e tarefas

Regras para todas as tarefas:

- Branch `feat/...` ou `fix/...` a partir da branch de release nova (tarefa T0.1), merge `--no-ff` depois dos portões da tarefa. **Sem mudança de versão em branch de tarefa.**
- Rodar só o arquivo de teste da tarefa durante o desenvolvimento. Os testes de `tools/measure` que sobem a suíte do sandbox usam a porta 48731: nunca rodar no WSL e no Windows ao mesmo tempo, nem durante um lote pago.
- Nunca rodar `run-batch.mjs`, `run-baseline.mjs`, `run-trigger.mjs`, `sonda-*.mjs` nem `claude -p` como parte de uma tarefa.
- Toda edição em RR, SP ou CO informa no commit o tamanho LF antes e depois (medido com `node`, depois de trocar CRLF por LF). Toda edição em `PT/lib/` roda `embed.mjs` e depois `embed.mjs --check` nos 5 alvos.
- Texto de prompt é fixado por testes (`prompts.test.mjs`, `flow.test.mjs`, `scripts/agent-contracts.test.mjs`); mudar prompt de revisão ou de correção exige atualizar `tools/measure/arms/*-atual.md` byte a byte. As tarefas deste plano não tocam prompts de revisão nem de correção.
- Revisão por tarefa no tier do executor ou acima; tarefas que mexem em paradas do fluxo (T3.2) têm revisão opus.
- Reversão padrão: `git revert` do merge da tarefa na branch de release (nada foi publicado até a seção 6).

### Onda 0: preparo (sem código de produto)

| id | O que muda | Arquivos | Conferência (falha antes, passa depois) | Risco | Esforço / tier | Depende de |
|---|---|---|---|---|---|---|
| T0.1 | Criar a branch de release nova `release/pos-2.15.0` (nome: decisão 4i) na ponta de `release/correcoes-p0-p3` e atualizar as duas linhas que nomeiam a branch atual. Editar o `CLAUDE.md`, nunca o `AGENTS.md`. | `.claude/rules/release.md`, `CLAUDE.md` | `grep -c "release/pos-2.15.0" CLAUDE.md .claude/rules/release.md` dá 1 em cada; `grep -c "now \`release/correcoes-p0-p3\`" .claude/rules/release.md` dá 0; `AGENTS.md` continua symlink (`git ls-files -s AGENTS.md` com modo 120000) | Baixo | P / T0 | decisão 4i (delegável) |
| T0.2 | Abrir a pasta de acompanhamento `docs/plans/roadmap-pos-2-15-0/` com o skill `roadmap-planner`, tendo este plano como fonte, e registrar nela as decisões da seção 4 (uma linha DEC por decisão, pela CLI). Atenção: os ids E recomeçam em cada roadmap e a tabela `BATCHES` do `lote-gate.mjs` é indexada por id de entregável; o cartão do lote pago (se houver) não pode se chamar E12, E53, E104, E121, E128 nem E131. | pasta nova | `node docs/plans/roadmap-pos-2-15-0/check-roadmap.mjs` sai 0 | Baixo | M / T2 (mapa, tiers e risco) | T0.1 |
| T0.3 | Dar destino, **só pela CLI** `PT/skills/roadmap-tracker/scripts/roadmap.mjs`, a **cada uma das 10 pendências** do `state.md` antigo (tabela "Destino das pendências" logo abaixo): na pasta antiga, `drop-pending --match` com `--what` dizendo para onde o item foi; na pasta nova, `add-pending` com o texto corrigido. Depois, na pasta antiga, `now --item` com um único item "2.15.0 publicada (DEC-020); pendências seguem em roadmap-pos-2-15-0". Acrescentar na pasta nova o risco de orçamento por fase 91% / 89% (saiu do estado antigo) e a pendência de seguimento da T2.2. O bloco `donot` não tem comando de edição: fica como registro histórico; não editar à mão (saída 1 da CLI é recusa, não convite a editar). | `docs/plans/roadmap-correcoes-p0-p3/{state,log}.md` e a pasta nova, sempre pela CLI | O bloco `roadmap:pending` do estado antigo fica com 0 itens; `grep -c "15 a 16" docs/plans/roadmap-correcoes-p0-p3/state.md` dá 0; na pasta nova, `grep -c` de cada um destes dá ≥ 1 no `state.md`: `91%`, `classifyRole`, `release/pos-2.10.4`, `REQ-057`, `REQ-035`, `15 a 17,5`; os dois `check-roadmap.mjs` saem 0 | Baixo; a CLI recusa o que não pode | P / T0 | T0.2 |

**Destino das pendências do `state.md` antigo (T0.3).**

| # | Pendência antiga (resumo) | Destino |
|---|---|---|
| 1 | (dono) Mudança de teto de tamanho dos workflows (REQ-057) | Migra como está; este plano não sobe teto |
| 2 | (dono) Destino de `release/pos-2.10.4` e de `feat/evolucao-productivity-tools-p0-p3` | Migra; decisão 4g |
| 3 | (executor) Anotar no próximo relatório de lote a mudança de `classifyRole` (D12, REQ-030) | Migra; cumpre-se no relatório do lote (seção 5, passo 6). Sem lote, continua pendente |
| 4 | (executor) Tirar o literal antigo de `STAGE_CALL` (D10) | Migra; fecha com a T1.5 |
| 5 | (executor) `aggregate.json` sem `seedDefect` nem `withClaudeMd` | Migra; fecha com a T1.4 |
| 6 | (dono) Revisor de tarefa em sonnet (REQ-035) | Migra; decisão 4h |
| 7 | (executor) Testes instáveis no Windows (G8) | Migra com o texto corrigido: "EADDRINUSE: causa desconhecida (o teste do make-sandbox já usa a trava); EPERM: gravação do rastreador sem nova tentativa"; T3.4 e T3.5 |
| 8 | (dono) Varredura de privacidade após a reescrita: sem achados | Encerra (não migra): registro de ato concluído antes da publicação (DEC-020) |
| 9 | (dono) Branch local com o plano de dados originais: apagar quando a sessão que a usa terminar | Migra; decisão 4g |
| 10 | (dono) Confirmação limpa do custo da 2.15.0 e trava no `run-batch` | Migra com o texto corrigido "US$ 15 a 17,5 (teto de cerca de US$ 22)"; decisão 4b e T1.1 |

### Onda 1: arnês de medição (`tools/measure`, não é distribuído no plugin)

| id | O que muda | Arquivos | Teste (falha antes, passa depois) | Risco | Esforço / tier | Depende de |
|---|---|---|---|---|---|---|
| T1.1 (M3) | Trava contra `--work` com instruções em ancestral. Função exportada e pura, por exemplo `ancestorInstructionFiles(dir, { exists })`, que sobe de `resolve(work)` até a raiz e devolve os caminhos de `CLAUDE.md` e `.claude/CLAUDE.md` encontrados (o próprio `work` incluído). `runBatch` a chama depois de todas as validações de uso e antes do primeiro cenário, com dependência injetável no segundo parâmetro, ativa por padrão só quando `exec === defaultExec` (mesmo padrão que `listProcs` já usa); recusa com `UsageError` (saída 2) citando só o nome do arquivo e a profundidade, sem caminho absoluto. | `tools/measure/run-batch.mjs`, `tools/measure/run-batch.test.mjs` | Novos testes em `run-batch.test.mjs`: (1) unidade da função com `exists` falso: pasta limpa devolve lista vazia; `CLAUDE.md` dois níveis acima é achado; `.claude/CLAUDE.md` num ancestral é achado. (2) `runBatch` em processo, com `exec` falso e a checagem real injetada sobre um diretório temporário com `CLAUDE.md` plantado no pai: rejeita com a mensagem e o `exec` falso recebe 0 chamadas. Hoje a função não existe e a execução segue. | Médio: no Windows a pasta temporária fica sob a pasta do usuário, onde costuma existir `.claude/CLAUDE.md`; por isso a trava **não** pode ficar ativa nos testes com `exec` injetado, e **não** se escreve teste de CLI em subprocesso cujo modo de falha seja uma execução real. Conferir se `CLAUDE.local.md` e `.claude/rules/` de ancestrais também são carregados (doc oficial) antes de decidir incluí-los [S]. | M / T1 (spec desta linha basta) | T0.1 |
| T1.2 (M4a) | Contador de anexos `instructions`. Função exportada em `tools/measure/session-metrics.mjs` (ou `collect.mjs`) que, para uma pasta de transcrições, devolve `{ contexts, withInstructions }` contando arquivos `.jsonl` com ao menos uma linha `attachment.type === "instructions"`. `run-batch.mjs` grava o resultado em cada `attempts[]` depois de `copyTranscripts` e a soma em `aggregate.instructionsContexts`. | `tools/measure/session-metrics.mjs`, `tools/measure/session-metrics.test.mjs`, `tools/measure/run-batch.mjs`, `tools/measure/run-batch.test.mjs` | `session-metrics.test.mjs`: fixture com 3 transcrições sintéticas (1 com o anexo) devolve `{contexts:3, withInstructions:1}`. `run-batch.test.mjs`: execução com `exec` falso que grava uma transcrição com o anexo resulta em `aggregate.instructionsContexts === 1`. Hoje os campos não existem. | Baixo; fixtures sintéticas, sem ids de sessão reais | M / T1 | T0.1 |
| T1.3 (M4b) | `lote-gate.mjs` manda `parar` quando o `aggregate.json` de uma execução tem `instructionsContexts > 0` e `withClaudeMd !== true`, em qualquer entrada de `BATCHES`. A ausência do campo não é falha nesta tarefa (as pastas de lotes antigos não o têm, e as entradas antigas ficam inalteradas); a exigência de presença entra só na entrada nova, pela T5.1 (marca `requireInstructionsCount: true`). | `tools/measure/lote-gate.mjs`, `tools/measure/lote-gate.test.mjs` | Teste novo ao lado dos de `E121`/`E128`: pasta de lote com `instructionsContexts: 2` dá saída 4 (`parar`) com motivo próprio; com 0 dá `pode-seguir`. Hoje dá `pode-seguir` nos dois. | Médio: é a trava de gasto; a mudança só pode acrescentar motivos de parada, nunca relaxar. Revisão opus. | P / T1, revisão T2 | T1.2, T1.4 |
| T1.4 (M5) | `aggregate.json` registra `seedDefect` (quando dado) e `withClaudeMd` (booleano). | `tools/measure/run-batch.mjs`, `tools/measure/run-batch.test.mjs` | `run-batch.test.mjs`: `runBatch` com `seedDefect` e `withClaudeMd` e `exec` falso; `aggregate.seedDefect` e `aggregate.withClaudeMd` presentes. Hoje ausentes (o literal do agregado, perto de RB:2974, não os inclui). | Baixo | P / T1 | T0.1 |
| T1.5 (M6) | Remover o literal antigo de `final-review` em `STAGE_CALL` (campo `literals`, RB:977-989) e o comentário que pede a remoção. | `tools/measure/run-batch.mjs`, `tools/measure/run-batch.test.mjs` | Teste novo: `checkLoopWorkflow` sobre um texto de workflow com o literal antigo (`decide: !/DEC-\d/.test(noteE)`) lança erro. Hoje aceita. | Baixo; efeito: o arnês novo deixa de medir a etapa `final-review` de cópias da 2.14.2 (usar o arnês da tag antiga se preciso). Não afeta o cenário `parada-retomada`. | P / T1 (escreve teste e muda código) | T0.1 |
| T1.6 (M7, opcional) | Sondagem silenciosa: antes do `git log <branch>` do laço de espera (RB:~2710), conferir a branch com `git rev-parse --verify -q refs/heads/<branch>`. | `tools/measure/run-batch.mjs`, `tools/measure/run-batch.test.mjs` | Com `exec` falso que registra chamadas e a branch ausente: nenhuma chamada `git log <branch>`. Hoje há uma por ciclo. | Baixo; cosmético. Primeiro corte se faltar tempo. | P / T1 | T0.1 |
| T1.7 | Atualizar `.claude/rules/measure.md`: a regra do diretório passa a citar a trava (T1.1) e o contador (T1.2/T1.3); trocar "about 13%" por "about 13% of the corrected baseline (US$ 0.673 of 5.016)" (D6). | `.claude/rules/measure.md` | `grep -c "about 13% of the corrected baseline" .claude/rules/measure.md` dá 1; `grep -c "instructionsContexts" .claude/rules/measure.md` ≥ 1 | Baixo | P / T0 | T1.1 a T1.3 |

### Onda 2: `script-runner` e leitura do `operator.md` (plugin)

| id | O que muda | Arquivos | Teste (falha antes, passa depois) | Risco | Esforço / tier | Depende de |
|---|---|---|---|---|---|---|
| T2.1 (P3a opção 1, parte lib) | Em `PT/lib/release-shared.mjs` (módulo puro, já embutido inteiro em RR e SP): um predicado para a assinatura de resposta prematura (`out && out.exit === -1 && out.stdout === ''`) e a constante com a correção, curta, por exemplo: "Your previous answer came in the same message as the Bash call. Call Bash alone, wait for its result, then answer." Regenerar os embeds. Orçamento de texto: até 400 caracteres por arquivo embutido [E]; medir (folgas atuais: RR 19.375, SP 43.514). No SP o auxiliar fica embutido sem chamador nesta versão; é o custo de mantê-lo no módulo compartilhado para adoção posterior. | `PT/lib/release-shared.mjs`, RR e SP (só o bloco embutido, por `embed.mjs`), `PT/skills/roadmap-release/workflow/split.test.mjs` | **Falha antes:** teste novo de unidade em `split.test.mjs` (que já importa o módulo como `shared`): o predicado é verdadeiro só para `{exit:-1, stdout:''}` e falso para `null`, `{exit:0, stdout:''}`, `{exit:-1, stdout:'x'}`; a constante é texto não vazio. Hoje a exportação não existe. **Pino a atualizar** (passa hoje, falha com a mudança até ser ajustado): a lista de exportações do teste "exports exactly the declarations shared by the two workflows". Depois: `embed.mjs --check` nos 5 alvos sai 0 e `size.test.mjs` passa | Baixo; módulo sem imports nem APIs de Node | P / T1 | T0.1 |
| T2.2 (P3a opção 1, chamada) | Só em `recordStatus` de RR (laço de 5 tentativas, ~1942), onde ocorreram os 3 casos observados: quando a tentativa anterior tem a assinatura prematura, passar a correção no parâmetro `extra` de `runPrompt` da tentativa seguinte (junto do texto fixo que essa chamada já passa). A escada de modelos não muda (haiku nas tentativas 1 e 2, sonnet depois): escalar direto para sonnet custa mais no caso esperado [E]. Os outros laços (`askRemoved` ~1500, `readSlices` ~1516, `rereadMeasure` ~1575, recheck do preflight ~1795, e `readSlices` do SP ~743) **não** mudam: 0 casos em 497 despachos [R]; ficam como pendência de seguimento na pasta nova (T0.3), a adotar o mesmo auxiliar se um caso aparecer. Orçamento em RR: até cerca de 200 caracteres além do embed [E]; medir. | RR, `PT/skills/roadmap-release/workflow/flow.test.mjs` | Teste novo em `flow.test.mjs`, ao lado de "AC3 no-bash reprova": `over` devolve `{exit:-1, stdout:''}` só na primeira tentativa de `E1:status-<palavra>`; exige que o prompt da chamada `...-retry2` contenha a correção e que a entrega integre. Falha hoje porque o prompt do retry2 é idêntico ao da tentativa 1. Continuam passando sem alteração: "AC3 no-bash reprova" (`null record agent`) e os testes que fixam a cláusula de `BASH_RUN` e a ausência de `no-bash` nos prompts de registro (`flow.test.mjs` ~3814-3815 e ~3957), porque a correção não contém essa palavra. | Médio: RR é o arquivo mais sensível; a mudança só acrescenta texto ao prompt de uma repetição. Revisão no tier sonnet ou acima. | P / T1 | T2.1 |
| T2.5 (P1) | Orientação de leitura no `SKILL.md` do roadmap-release: uma frase junto à primeira menção (linha ~11), por exemplo: "Never Read operator.md whole: find the section named here with Grep (or its Contents list) and Read only that section." Não dividir o arquivo nesta versão (decisão 4c). Limite autoimposto: `SKILL.md` cresce no máximo 300 bytes (hoje 18.499). | `PT/skills/roadmap-release/SKILL.md`, `PT/skills/roadmap-release/workflow/docs.test.mjs` | Teste novo em `docs.test.mjs`: o `SKILL.md` contém a regra de leitura por seção e cada seção de `operator.md` citada entre aspas no `SKILL.md` existe como título em `operator.md`. A primeira parte falha hoje. Os demais testes de `docs.test.mjs` e `scripts/independence.test.mjs` seguem passando. | Baixo; efeito em custo não verificável sem lote ([E] até cerca de US$ 0,1 por execução; 2 eventos em 6 podem ser ruído) | P / T1 | T0.1 |

### Onda 3: defeitos pequenos do plugin e portões

| id | O que muda | Arquivos | Teste (falha antes, passa depois) | Risco | Esforço / tier | Depende de |
|---|---|---|---|---|---|---|
| T3.1 (P6, PT-010) | Um mesmo ato não gera mais de uma linha de pendência: ao montar `pending` do registro de docs (RR ~2139-2142), unir a entrada humana e o critério sem evidência que nomeiam o mesmo critério. | RR, `flow.test.mjs` | Entrega com entrada humana que nomeia AC4 e `acOpen` AC4 (humano): o registro de docs tem **um** `add-pending` que cita AC4 (hoje dois) | Baixo; medir RR | P / T1 | T0.1 |
| T3.2 (P7, PT-026 residual) | Só um `DEC-<n>` que exista de fato desliga a parada por decisão na revisão final (RR ~2634, `decide: !/\bDEC-\d+\b/...`). A spec (T2) decide de onde vêm os ids conhecidos (saída do preflight ou leitura já feita pelo discovery). Como o literal de `final-review` muda, atualizar `STAGE_CALL` (um literal só). Duas tarefas: (a) produto, (b) arnês. **Testes existentes que dependem de "qualquer DEC desliga a parada" e têm de mudar:** `flow.test.mjs` ~1046 (nota "follow DEC-12 on retry"), ~4602 ("E58 AC1", nota com DEC-20 e DEC-12) e ~4681 (nota com DEC-21); em nenhum o cenário declara a decisão. A spec lista esses três e diz como o cenário de teste passa a fornecer os ids conhecidos. Isso põe a parte (a) no limite de 4 arquivos e, se o cenário simulado (`fixtures/`) precisar mudar, passa do limite. **Regra de corte:** se a parte (a) pedir mais de 4 arquivos, mais de cerca de 1.500 caracteres em RR, campo novo no contrato pai-filho, ou mudança de sentido (não só de dados) em algum dos três testes, **sai desta versão** e fica como pendência. | (a) `PT/skills/roadmap-release/scripts/preflight.mjs` e `preflight.test.mjs` se a fonte for o preflight, RR, `flow.test.mjs`; (b) `tools/measure/run-batch.mjs`, `tools/measure/run-batch.test.mjs` | (a) `flow.test.mjs`, perto do teste de nota com DEC: nota "DEC-999" sem tal decisão e um achado `decisao`: espera parada antes de `final-fix` (hoje segue); os três testes citados passam com a decisão declarada no cenário. (b) `checkLoopWorkflow` aceita o literal novo e recusa o da 2.15.0 | **Alto** para o tamanho: mexe numa parada de segurança do fluxo e reescreve o preparo de três testes que hoje a exercitam; spec e revisão opus. É o primeiro item do núcleo a cortar. | M / spec T2, execução T1, revisão T2 | (a) T2.2, T3.3 e T3.1; (b) a parte (a) e toda a série da onda 1 em `run-batch.mjs` |
| T3.3 (P8, PT-027 residual) | Quando a checagem de `reviewLogs` é omitida por passar do `CMD_CAP` (RR ~2912-2913), o resultado diz isso (um `concern` ou divergência "review logs not checked"), em vez de omitir em silêncio. `CMD_CAP` não muda. | RR, `flow.test.mjs` | Variante do teste que hoje fixa a omissão (perto de `flow.test.mjs`:9330): com a omissão, exige o aviso. Falha hoje. | Baixo; medir RR | P / T1 | T0.1 |
| T3.4 (P9) | Nova tentativa na gravação do rastreador: `renameSync` (e a escrita do temporário) repetem até 3 vezes com espera curta quando o erro é `EPERM`, `EBUSY` ou `EACCES` (`PT/skills/roadmap-tracker/scripts/roadmap.mjs` ~330-341). A causa do EPERM do G8 é provável, não reproduzida: a tarefa é endurecimento, não promete o fim da instabilidade. | `PT/skills/roadmap-tracker/scripts/roadmap.mjs`, `PT/skills/roadmap-tracker/scripts/roadmap.test.mjs` | `renameSync` simulado lança `EPERM` uma vez e depois funciona: saída 0 e arquivo gravado (hoje `write-failed`, saída 2). Segundo teste, com um comando que grava um só arquivo: falha em todas as tentativas continua dando `write-failed`, saída 2, o arquivo de destino intacto e o temporário removido. O auxiliar `cli()` do teste roda em processo e o `fs` é simulável. Em comando de vários arquivos a gravação já pode ficar parcial hoje (a mensagem lista `already written: ...`) e isso não muda: o teste não afirma o contrário. A espera entre tentativas é síncrona (`Atomics.wait` é aceitável: o arquivo não é de `lib/`). | Baixo a médio: é o caminho de escrita de todos os comandos do rastreador; a ordem e a atomicidade não mudam | M / T1 | T0.1 |
| T3.5 (P10) | Investigação com prazo fixo (meio dia) do `EADDRINUSE` do G8. Sem código, salvo causa achada. Entregas: (1) lista, por `grep`, de todo teste que sobe a suíte do sandbox ou usa a porta 48731 e se chama `serializeSandboxSuites()`; (2) hipóteses testadas (processo WSL e Windows simultâneos, porta ainda presa do teste anterior, trava velha em `os.tmpdir()`); (3) registro no `log.md` do roadmap novo pela CLI (`log`). Não alterar o teste do sandbox (faz parte do cenário medido). | nenhum de produto; registro pela CLI | A lista do item 1 anexada ao registro; a pendência do G8 atualizada com "causa achada: ..." ou "não reproduzido em N execuções" | Baixo | M / T1, executado numa sessão no Windows (um subagente do WSL não roda a suíte do Windows); **nunca** junto com testes no WSL, com o G7 (Docker, mesmo host e mesma porta 48731) nem com lote pago | T0.3 |
| T3.6 (P11) | Portão G5 com os 5 alvos de embed: acrescentar `release-specplan.js`. | `docs/plans/pos-2-10-4-pre-merge-gates.json`; `.claude/rules/release.md` (tirar "the gates file lists 4") | `node -e` que lê o JSON e conta 5 caminhos no comando do G5 sai 0 (hoje conta 4); o comando do G5 roda e sai 0; `grep -rn "pre-merge-gates.json" plugins tools .claude --include=*.test.mjs` para achar teste que fixe o conteúdo | Baixo | P / T0 | T0.1 |
| T3.7 (P16) | Tornar `PT/scripts/workflow-status.mjs` descobrível: duas ou três linhas no `PT/README.md` (o que é, o comando com `--progress`, `--run`, `--journal`, `--json`, e que só lê). Não citar no `SKILL.md` do roadmap-release, cuja sessão não lê diário nem transcrição. | `PT/README.md` | `grep -c "workflow-status.mjs" plugins/productivity-tools/README.md` ≥ 1 (hoje 0); `scripts/independence.test.mjs` e `scripts/encoding.test.mjs` passam | Baixo | P / T0 | T0.1 |
| T3.8 (P17, verificação) | Conferir na documentação oficial do Claude Code se a chave legada `includeCoAuthoredBy: false` ainda vale. Se valer, tarefa de 2 arquivos: `preflight.mjs` lê a chave e devolve `trailerDisabled: true` (teste em `preflight.test.mjs`). Se não valer ou não houver confirmação, encerrar a pendência com a fonte. | (se confirmado) `PT/skills/roadmap-release/scripts/preflight.mjs`, `preflight.test.mjs` | (se confirmado) `includeCoAuthoredBy:false` nas configurações dá `trailerDisabled === true`; hoje não | Baixo; não tratar como defeito antes da conferência | P / T1 (pesquisa) | T0.1 |

### Onda 4: resíduos de documentação

| id | O que muda | Arquivos | Conferência | Esforço / tier | Depende de |
|---|---|---|---|---|---|
| T4.1 (D2) | Na nota da 2.15.0, corrigir "(`lote-gate.mjs` não mudou)": o lote mudou `BATCHES` (entrada E12, teto 21 → 22). A frase original fica como está; acrescenta-se ao fim da nota uma seção `## Errata (<data>)` com a correção. | `docs/releases/2026-12-06-productivity-tools-2.15.0.md` | `grep -c "^## Errata (2026-12-" <arquivo>` dá 1 (hoje 0) e `grep -c "E12" <arquivo>` aumenta em pelo menos 1 em relação a antes | P / T0 | T0.1 |
| T4.2 (D3, D7) | No relatório da investigação: corrigir `script-runner (40)` para 41 na tabela da execução 1 da 2.15.0; adendo datado com (a) turnos da etapa `review-log` na retomada 15,3 → 19,0 (+US$ 0,027; execução inteira 21,7 → 25,0, +US$ 0,031), (b) a mecânica da resposta prematura do `script-runner` (3 de 541; sem efeito duplo; custo cerca de US$ 0,053 por ocorrência), marcada como recontagem [R] e com o método em uma frase (censo dos subagentes `script-runner` de todos os lotes medidos; prematura = `Bash` e a resposta na mesma mensagem; custo pela tabela `tools/measure/prices.json`), (c) o desconto da leitura parcial grande da 2.14.0 (líquido cerca de US$ 0,094 por execução). Só números do inventário; nada de caminhos, ids de sessão ou dados de outros projetos. | `docs/reports/2026-12-07-investigacao-custo-2-15-0.md` | `grep -c "script-runner\` (41)" <arquivo>` ≥ 1; `grep -c "## Adendo" <arquivo>` dá 1; varredura de privacidade das linhas adicionadas sem achados | P / T1 | T0.1 |
| T4.3 (D8 resto, P12) | `.claude/rules/workflows-and-lib.md`: atualizar os tamanhos medidos de RR e SP depois das ondas 2 e 3 (o CO não muda). `docs.test.mjs` exige que a regra cite 286,500 e 95,000: não remover. | `.claude/rules/workflows-and-lib.md` | números da regra iguais aos medidos com `node` na candidata; `docs.test.mjs` passa | P / T0 | ondas 2 e 3 |

(D1, D4 e D5 são a T0.3; D6 é a T1.7; D8 é a T0.1. A ratificação de DEC-015, parte de D4, é do dono: seção 4e.)

### Ordem e paralelismo

- Onda 0 primeiro.
- **Onda 1 é serial em tudo que toca `tools/measure/run-batch.mjs` e `run-batch.test.mjs`** (um arquivo de mais de 3.000 linhas e o seu teste): T1.5 → T1.4 → T1.1 → T1.2 → T1.6 → T3.2(b). Cada uma parte da ponta da anterior já integrada. T1.3 (`lote-gate.mjs`) vem depois de T1.2 e T1.4; T1.7 depois de T1.3; T5.1, se houver, depois de T1.3.
- A onda 1 como um todo pode andar ao lado da onda 2 e das tarefas (a) da onda 3, porque não toca o plugin; a onda 4 também. A exceção é a T3.2(b), que espera a T3.2(a) (o literal novo) e o fim da série acima.
- Onda 2: T2.1 → T2.2; T2.5 é independente.
- T3.3, T3.1 e T3.2(a) tocam RR e `flow.test.mjs`: em série, nessa ordem (do menor risco para o maior), depois de T2.2, para não disputar os mesmos arquivos.
- Cortes, se preciso, nesta ordem: T1.6, T3.8, T3.2. Os demais são o núcleo.

## 3. Fora do escopo desta versão

| Item | Motivo |
|---|---|
| Propostas estruturais da outra análise: motor `pt-engine.mjs`, `hooks/hooks.json` de guardrails no plugin, execução headless com `--bare`, paralelismo dentro de uma entrega (P14, P15) | São estimativas nunca medidas; parte contraria a DEC-001 (remoção de scripts que não fechavam portões) e a DEC-007 (paralelismo de tarefas desligado até haver medição). No máximo um estudo separado (ADR ou sonda), fora desta versão. |
| Remover `CMD_CAP`, `SLICE_BYTES`, `MAX_COPY_BYTES`, o `Atomics.wait` e o `treeHashOf` duplo do `capture.mjs` (P13) | É o resto do item P2.3, que a DEC-006 devolveu ao caminho síncrono; volta só num roadmap próprio, com G8 no Windows e portão real. |
| `hooks` no frontmatter do `script-runner` | Inválido: agentes de plugin ignoram essa chave e o `lint-plugin.mjs` reprova. Um `hooks/hooks.json` do plugin valeria para toda sessão do usuário. |
| Revisor de tarefa em modelo mais barato (P5, REQ-035) | Decisão do dono (4h); os ganhos citados são estimativas sobre a base contaminada; exige lote pago com defeito semeado. |
| `omitClaudeMd` nos 5 agentes que hoje carregam o `CLAUDE.md` (P4) | Não é regressão; decisão de produto com risco de qualidade não medido (4a). |
| Dividir o `operator.md` | Muitos testes de `docs.test.mjs` fixam o texto dele; primeiro a orientação de leitura (T2.5) e, se houver lote, observar (4c). |
| Subir qualquer teto de tamanho ou orçamento de fase | Decisão do dono (REQ-057 e 4d); este plano cabe nos tetos atuais. |
| Trocar a resposta "sem Bash" do `script-runner` por um marcador `no-bash` (opção 3 de P3a) | As 3 respostas prematuras observadas foram a cópia literal da resposta de reserva `{exit:-1, stdout:''}`; se a reserva mudar, o haiku apressado tende a copiar a nova, e o predicado da T2.1 deixa de reconhecer o caso: a distinção "sem Bash" contra "prematuro" não é observável. Além disso, o E37 tirou `no-bash` desses prompts de propósito (`docs/plans/pos-2-3-0-E37/spec.md`), e `flow.test.mjs` (~3814-3815, ~3957) fixa a cláusula atual e a ausência da palavra. O CO, por consequência, não é tocado. |
| Riscos laterais de P3: `null record agent` depois de 5 tentativas mesmo com o efeito gravado (RR ~1959); `merge-reuse` (~2102), `prune-evidence` (~2208) e `key` (~2288) usam o `exit` relatado pelo agente | 0 ocorrências em 28 despachos desses rótulos [R]. Todos falham para o lado seguro: nova medição completa dos portões, um aviso falso de evidência não podada, ou parada sem confirmar; nenhum grava estado errado. Dar repetição a despachos de tentativa única é comportamento novo em RR sem caso observado. Fica como pendência na pasta nova, junto com a adoção do auxiliar da T2.1 nos outros laços. |
| Escalar o `script-runner` direto para sonnet | Custo esperado maior que o do retry dirigido [E]. |
| Comando novo no rastreador para editar o bloco `donot` | Fora do objetivo; o bloco antigo fica como histórico. |
| Metas de custo ("pós-F0 ≤ ...") da outra análise | Partem de US$ 5,69 contaminado; nenhuma meta de custo é afirmada sem lote novo. |

## 4. Decisões do dono

Como se decide, pela regra permanente do dono e pelas regras do repositório:

- **Decisões delegáveis (4a, 4c, 4d, 4e, 4g, 4h, 4i, e a escolha de opção e de commit em 4b):** vão ao agente `decision-delegate` do repositório (opus, só leitura), com o pacote de decisão que ele define (pergunta, opções, caminhos, trechos); a recomendação dele é seguida. As recomendações da tabela abaixo são a proposta do planejamento, insumo desse pacote, não a decisão.
- **Só o dono em pessoa:** merge no `main`, tag, push e publicação (4f; `CLAUDE.md` e `.claude/rules/release.md`), e a autorização de gasto pago e da cópia do token (parte de 4b; `.claude/rules/measure.md`). Nenhum agente, nem o delegado, responde por essas.
- **Registro:** cada decisão vira linha DEC pela CLI do rastreador na pasta nova, com a origem verdadeira (delegada ao opus ou dada pelo dono). A decisão de gasto precisa de uma origem que a entrada de `BATCHES` aceite (T5.1).

| # | Decisão | Opções | Recomendação e motivo |
|---|---|---|---|
| a | `omitClaudeMd` em `task-reviewer`, `spec-author`, `plan-author`, `final-reviewer` e `implementer` (P4) | (1) manter como está; (2) medir antes com lote pareado `--with-claude-md` (depende de T1.4); (3) ligar já | **(1) manter nesta versão** e deixar como pendência. Em uso real esses agentes são os que precisam das convenções do projeto; o lote pareado mediria só o custo (cerca de 6 execuções, na casa de US$ 30 a 35 [E]) e não a qualidade, porque o cenário fixo não tem defeito que dependa de uma convenção do `CLAUDE.md` [S]. Reabrir quando existir um cenário que meça isso. O lote pareado, se escolhido, é gasto: autorização do dono em pessoa. |
| b | Lote pago de confirmação | (1) 3 execuções com `--work` em `/tmp`, cerca de US$ 15 a 17,5, teto de cerca de US$ 22; (2) cerca de 8 execuções por versão, intercaladas, cerca de US$ 80; (3) nenhum | **(1), sobre o SHA da candidata desta versão**, depois dos portões. Serve de teste real da trava e do contador, dá a base limpa da versão nova e fecha a pendência da "confirmação limpa" com um gasto só. Limite: com n=3 não separa diferenças de US$ 0,15; se o resultado destoar (seção 5), aí sim decidir uma repetição sobre o commit da 2.15.0. A opção (2) só vale se o dono quiser resolver o resíduo de +3,2%. Como na 2.14.0 e na 2.15.0, o dono pode publicar antes e medir depois. Exige entrada nova em `BATCHES` com teste (T5.1), decisão com o SHA e o teto, e a cópia do token apagada ao fim. A escolha entre as opções pode ser delegada; **autorizar o gasto e a cópia do token é do dono em pessoa**. |
| c | `operator.md`: dividir ou só orientar | (1) só a frase do `SKILL.md` (T2.5); (2) dividir o arquivo em partes por tema | **(1)**. Barato, reversível, não mexe nos textos fixados. Reavaliar (2) se um lote ainda mostrar leitura inteira. |
| d | Orçamento por fase do lote (P2) | (1) manter 2,00 / 3,00 / 2,00; (2) subir a retomada e a retomada2 | **(1) manter**, com o risco de volta às pendências (T0.3). Os 91% e 89% incluem o bloco injetado; sem ele o máximo por fase não foi calculado, e na 2.14.0 foi 65% / 80% / 71% [R]. Subir a retomada passaria o limite de US$ 7 por execução e pediria teto maior. Rever só se o lote novo voltar a passar de 85% numa fase. |
| e | Ratificar a DEC-015 (função `dropStaleBoundCommitted` segue embutida no `coordinator.js`) | (1) ratificar; (2) rejeitar e criar módulo próprio | **(1) ratificar** com `ratify DEC-015`. Custa cerca de 400 caracteres dentro do teto; este plano não toca o CO. O "revisitar quando o teto apertar" continua valendo. |
| f | Publicação e número da versão | 2.15.2 (volta 2.15.3) ou 2.16.0 (volta 2.16.1) | **2.15.2**: só correções e mudanças de comportamento de prompt e de agente, mais arnês e documentos (seção 6). O número pode ser delegado; merge no `main`, tag, push e publicação **só o dono em pessoa**. |
| g | Destino de três branches: a branch local com a outra análise; `feat/evolucao-productivity-tools-p0-p3` (local, guarda o plano com dados originais); `release/pos-2.10.4` | Para as duas primeiras: (1) manter só local e apagar depois de abrir o roadmap novo; (2) publicar um extrato redigido; (3) merge como está. Para `release/pos-2.10.4`: (i) manter como histórico; (ii) apagar a local depois de conferir que o `main` a contém | **(1)** para as duas locais: contêm dados privados e não entram no repositório público como estão; o aproveitável já está no inventário e neste plano. Nunca fazer push delas; apagar só quando nenhuma sessão as tiver em checkout. (3) está descartada. Para `release/pos-2.10.4`: **(ii)**, com `git merge-base --is-ancestor release/pos-2.10.4 main` saindo 0 antes; apagar a branch remota é push, logo só o dono em pessoa. |
| h | Revisor de tarefa por tier / `routedReview` (REQ-035) | (1) encerrar; (2) adiar até haver lote com defeito semeado financiado; (3) reintroduzir agora | **(2) adiar** (ou encerrar, se o dono preferir limpar a pendência). Sem lote `--seed-defect` não há como medir perda de qualidade; a política do dono pede evidência medida para rebaixar revisor. |
| i | Nome da branch de release e da pasta do roadmap | `release/pos-2.15.0` e `roadmap-pos-2-15-0`, ou outros | Os nomes propostos seguem o padrão das anteriores. |

## 5. Plano de medição (só se o dono aprovar a decisão 4b)

Tarefa condicional **T5.1** (M8): entrada nova em `BATCHES` de `tools/measure/lote-gate.mjs`, indexada pelo id do cartão do lote no roadmap novo (sem colidir com as entradas existentes), com os limites da `E12`: teto US$ 22, US$ 7 por execução, reserva US$ 10,50, meta de 3 válidas, 2 inválidas fecham, fases `parada`, `retomada`, `retomada2`, falha `merge-after-review`, orçamento por fase 2,00 / 3,00 / 2,00 `origins` com `user` (o rastreador não grava `dono`) e `requireInstructionsCount: true` (para esta entrada, `aggregate.json` sem `instructionsContexts` dá `parar`). Testes em `tools/measure/lote-gate.test.mjs` no molde dos da `E128`: a autorização cita o SHA da candidata e o teto; valores diferentes são recusados; 3 válidas fecham; agregado sem o campo dá saída 4. O teste existente "BATCHES is frozen..." compara a tabela inteira e tem de receber a entrada nova. Em `.claude/rules/measure.md` (Spend guard): acrescentar a entrada à lista e trocar "for E12 only, `user`" por um texto que cubra as duas entradas que aceitam `user`. Arquivos: 3. Tier: T1 com revisão T2 (é a trava de gasto). Depende de T1.3.

Roteiro:

1. **Pré-requisitos sem custo:** T1.1 a T1.4 e T5.1 integradas e com a suíte verde; decisão do dono registrada com o SHA da candidata e o teto; plugin conferido na cópia destacada (versão e commit); `claude plugin validate`.
2. **Diretórios:** `--work /tmp/<lote>-work/rN`, uma pasta por execução, nunca sob a pasta pessoal nem sob qualquer pasta com `CLAUDE.md` em ancestral; `--config-dir` descartável, fora do repositório; `--out` fora do repositório ou em `tools/measure/out/`.
3. **Antes de cada execução:** rodar `lote-gate.mjs --out <pasta do lote> --commit <sha> --autorizacao <DEC> --entregavel <E> --decisions <decisions.md>`; só seguir com `pode-seguir`; copiar para `--max-budget-usd` os valores de `nextPhaseBudgetsUsd` (parada, retomada, retomada2).
4. **Execução:** `--variant parada-retomada --fault merge-after-review --model opus --runs 1`, uma por vez, em ambiente limpo; nenhuma outra suíte de testes rodando no WSL nem no Windows (porta 48731).
5. **Conferência depois da primeira execução, antes de pagar a segunda:** `instructionsContexts` igual a 0 no `aggregate.json` (a trava T1.3 para o lote se não for) e, à mão, nenhuma linha de anexo `instructions` nas transcrições da fase `parada`; `sha256sum -c SHA256SUMS` dentro da pasta.
6. **Fim:** apagar a cópia do token; conferir que não sobrou processo do arnês; `lote-gate.mjs` deve dizer `fechar`; relatório em `docs/reports/` sem ids de sessão nem caminhos pessoais, **com a nota da mudança de `classifyRole` (D12, REQ-030), pendência herdada do roadmap antigo**, e dizendo que o arnês passou a ter a trava e o contador; registrar com `measurement` na CLI e fechar essa pendência com `drop-pending`.

Custos e limites: cerca de US$ 5,0 a 5,8 por execução [E, pela faixa observada]; 3 execuções ≈ US$ 15 a 17,5; teto do lote US$ 22; a trava para em US$ 7 numa execução.

O que confirma ou refuta:

| Observação | Confirma | Refuta ou pede investigação |
|---|---|---|
| Contextos com anexo `instructions` | 0 em todos | qualquer valor acima de 0: a montagem ainda injeta instruções; parar |
| Contexto da primeira chamada | cerca de 9,6 mil tokens nos revisores de tarefa, 10,2 mil nos implementadores, 37 mil na sessão principal (valores do relatório; tolerância de cerca de ±0,3 mil [S]; na candidata a sessão principal pode subir cerca de 0,1 mil pela frase nova do `SKILL.md` [E]) | salto na casa de 6 mil tokens em algum grupo |
| Custo médio por execução | perto de US$ 5,0 [E]; como referência grosseira, entre US$ 4,8 e 5,25 é coerente com o contrafactual dado o desvio de US$ 0,09 a 0,11 [E] | média de US$ 5,5 ou mais: o contrafactual não se sustenta (efeito de comportamento ou outra causa); decidir repetição sobre o commit da 2.15.0 |
| Maior gasto por fase contra 2,00 / 3,00 / 2,00 | abaixo de 85% nas três | 85% ou mais: reabrir a decisão 4d |
| Leituras inteiras de `operator.md` pela sessão principal; respostas prematuras do `script-runner` e se o `retry2` recuperou | registrar a contagem | observação apenas: n=3 não conclui nada sobre T2.5 nem T2.2 |

Nada disto decide o resíduo de +3,2%: para isso só a opção de cerca de US$ 80.

## 6. Caminho de publicação (`.claude/rules/release.md`)

**Versão: 2.15.2, com volta em `volta/productivity-tools-2.15.3`.** Motivo: `volta/productivity-tools-2.15.1` já existe (é a volta da 2.15.0, com o conteúdo da 2.14.2), então a candidata não pode ser 2.15.1. O conteúdo é de correção: retry dirigido do `script-runner` no registro de status, até três resíduos de PT, nova tentativa de escrita no rastreador, uma frase de orientação no `SKILL.md`; o arnês e os documentos não são distribuídos. Não há recurso novo nem opção nova para o usuário, logo patch pelo semver, como foi a 2.14.2. **Passa a 2.16.0 (volta 2.16.1)** se o dono aprovar algo que mude comportamento visível: `omitClaudeMd` nos 5 agentes (4a), revisor por tier (4h) ou a leitura de `includeCoAuthoredBy` (T3.8, que é compatível mas é comportamento novo; nesse caso o dono escolhe).

Passos:

1. **Candidata**, na branch de release nova, só depois de todas as tarefas integradas: commit `chore(productivity-tools): versão 2.15.2` com os três lugares (`PT/.claude-plugin/plugin.json`, linha da tabela do `README.md` da raiz, e a asserção de versão em `PT/skills/roadmap-release/workflow/flow.test.mjs`, hoje `'2.15.0'` perto da linha 4150) e a nota `docs/releases/<data>-productivity-tools-2.15.2.md` com as seções "Como voltar", "Medição" e "Compatibilidade". A nota deve dizer: aprovações de revisão final e registros de parada valem só para a mesma versão (uma execução em andamento repete a revisão final); a medição da 2.15.0 foi contaminada pela montagem e a base corrigida é uma estimativa.
2. **Volta:** `volta/productivity-tools-2.15.3`, filha da candidata, com o conteúdo da 2.15.0 numerado 2.15.3. Conferir que `git diff productivity-tools--v2.15.0 volta/productivity-tools-2.15.3 -- plugins README.md` mostra só o número da versão nos três arquivos.
3. **Portões, na candidata e na volta:**
   - `claude plugin validate .` e `claude plugin validate plugins/productivity-tools`;
   - `node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools` (0 FAIL, 0 WARN);
   - `node plugins/productivity-tools/scripts/embed.mjs --check` nos 5 alvos (`check-roadmap.mjs`, RR, CO, `scripts/fixtures/plan-tool/workflow-copy.js`, SP);
   - tetos de tamanho (`size.test.mjs` do roadmap-release e `flow.test.mjs` do plan-coordinator);
   - G2 a G7 de `docs/plans/pos-2-10-4-pre-merge-gates.json` por `PT/scripts/capture.mjs`; o G7 é `node tools/gate/linux-run.mjs` (a suíte inteira `node --test "plugins/**/*.test.mjs" ".claude/hooks/*.test.mjs" "tools/**/*.test.mjs"` no Docker);
   - G8: a mesma suíte no Windows (Git Bash), **nunca ao mesmo tempo** que testes no WSL ou no Docker (porta 48731).
4. **Revisão opus/high da candidata inteira** (T3 da política), com veredito publicar ou não. Falhou: uma repetição com o retorno do revisor; segunda falha, parar e avisar o dono.
5. **Varredura de privacidade** das linhas adicionadas (`git log -p origin/main..<candidata>`): caminhos pessoais, nomes de projetos privados, ids de sessão, segredos, gastos de sessões reais. Achou algo: parar e perguntar ao dono; o histórico não é reescrito por padrão.
6. **Só com o dono em pessoa:** `git fetch`; conferir o SHA de `origin/main` e a ausência da tag; `git merge --ff-only <candidata>` no `main`; tag anotada `productivity-tools--v2.15.2`; `git push --atomic origin main refs/tags/productivity-tools--v2.15.2 refs/heads/volta/productivity-tools-2.15.3`; push da branch de release. Agentes delegados nunca fazem push, tag nem publicação.
7. **Depois:** `claude plugin marketplace update claude-play`, `claude plugin update productivity-tools@claude-play`, `/reload-plugins`; comparar a pasta do cache com `git archive` da tag (só `.in_use` pode diferir); registrar com `release`, `log` e `set-status` na CLI do rastreador.

## 7. Rastreabilidade

| Tarefa do plano | Ids do inventário |
|---|---|
| T0.1 | D8 |
| T0.2 | (acompanhamento; decisões de P4, P5, M8, P2) |
| T0.3 | D1, D4, D5, P2, P10 (texto); as 10 pendências do estado antigo |
| T1.1 | M3, M1 |
| T1.2, T1.3 | M4, M1 |
| T1.4 | M5 |
| T1.5 | M6 |
| T1.6 | M7 |
| T1.7 | D6, M3, M4 |
| T2.1, T2.2 | P3, P3a (opção 1, só `recordStatus`) |
| T2.5 | P1 |
| T3.1 | P6 |
| T3.2 | P7, M6 |
| T3.3 | P8 |
| T3.4 | P9 |
| T3.5 | P10 |
| T3.6 | P11 |
| T3.7 | P16 |
| T3.8 | P17 |
| T4.1 | D2 |
| T4.2 | D3, D7 |
| T4.3 | P12, D8 |
| T5.1 e seção 5 (condicional) | M8, M2, P2 |
| Decisões 4a a 4i | P4, M8/M2, P1, P2, D4 (DEC-015), D8, P15, P5; pendências 2 e 9 do estado antigo |
| Fora do escopo (seção 3) | P5, P13, P14, P15, P4; de P3/P3a: hooks, opção 3 (marcador), riscos laterais e os outros laços de repetição |
