# Plano de correções: falhas de sessão ainda vigentes no productivity-tools 2.15.2

Data: 2026-12-07. Base lida: `main` em `5742fd9a` (tag `productivity-tools--v2.15.2`); pasta de rastreamento atual em `release/pos-2.15.0` (`41e53f98`, um commit de documentação à frente).
Fonte: seis frentes de análise de erros de ferramenta das sessões (cerca de 83 mil chamadas, 1.925 erros, WSL e Windows) e a consolidação delas. Cada candidato foi reconferido no código desta base e, quando barato, reproduzido em cópia descartável. Os números de linha são desta base; quem executar reconfere.

Convenções:

- **[V]** verificado nesta validação (código lido ou reprodução feita); **[F]** afirmação da frente, conferida só por leitura parcial; **[S]** suposição não testada.
- Abreviações: `PT/` = `plugins/productivity-tools/`; **RR** = `PT/skills/roadmap-release/workflow/roadmap-release.js`; **SP** = `PT/skills/roadmap-release/workflow/release-specplan.js`; **PF** = `PT/skills/roadmap-release/scripts/preflight.mjs`; **TR** = `PT/skills/roadmap-tracker/scripts/roadmap.mjs`; **PTL** = `PT/scripts/plan-tool.mjs`; **STL** = `PT/scripts/spec-tool.mjs`.
- Tier conforme a política do dono: **T1** sonnet/medium; **T2** opus/medium; **T3** opus/high. Esforço: **P** até cerca de 1 hora; **M** cerca de meio dia.
- Os ids de entregável começam em **E143** (o roadmap pós-2.15.0 vai até E142; ids repetidos confundem a descoberta de merges, ver W6).

## 1. Objetivo e critérios de sucesso

**Objetivo.** Uma versão de correção que (a) nunca integre uma entrega com critério executável falso-verde, (b) não trave entregas por contradições entre spec, plano, regras da branch e decisões gravadas, (c) não publique caminhos da pasta pessoal num repositório público e (d) corte os erros repetidos de autores e da CLI do rastreador que custam rodadas, sem subir teto de tamanho.

**Critérios de sucesso (todos verificáveis sem gasto).**

1. Cada entregável de código tem um teste nomeado com o id (`E14x ...`) que falha antes e passa depois.
2. A evidência dos critérios do RR é lida de linha de captura assinada: um agente que relata `exit 0` sem linha válida é recusado (E143).
3. Tetos intactos: RR ≤ 255.000 (hoje 236.713 LF), SP ≤ 120.000 (hoje 76.711 LF). Meta interna: RR termina com folga ≥ 12.000. O `coordinator.js` não é tocado.
4. Portões G2 a G8 verdes na candidata e na branch de volta; `embed.mjs --check` nos 5 alvos; revisão opus em effort high da candidata inteira.
5. Nenhum bloco marcado da pasta de roadmap editado à mão durante a execução.

## 2. Achados da validação que mudam a leitura das frentes

1. **O Bash do Claude Code esconde o exit 1 de `grep` e `test` sem saída.** [V] Nesta validação, `grep -Eq 'x' arquivo` e `test 1 -eq 2` com exit 1 voltam como "(Bash completed with no output)", sem "Exit code"; `sh -c 'exit 3'` volta "Exit code 3". Quem relata exit por conta própria (sem `echo $?` nem captura) relata 0. É a causa do W1.
2. **A entrada padrão do Bash não é `/dev/null` em todo contexto.** [V] Na sessão principal desta validação, `readlink /proc/self/fd/0` deu um socket e um `cat` sem argumentos ficou preso até ir para segundo plano aos 180 s. A afirmação da frente 3 ("a ferramenta já roda tudo com `< /dev/null`") vale no máximo para alguns subagentes; a regra de stdin do E110 protege contra um travamento real.
3. **`{ ...; } < /dev/null` preserva heredoc e pipe internos; só o redirecionamento anexado no fim os anula.** [V] `cat <<'EOF' < /dev/null` imprime nada e sai 0; `{ cat <<'EOF' ... EOF; } < /dev/null` imprime o corpo.
4. **Node 24.23 ignora argumentos de `node --test` que não casam com arquivo.** [V] `node --test "a.test.mjs" no Git Bash do Windows` roda `a.test.mjs` e sai 0. Confirma o falso verde latente do W3.

## 3. Veredito de cada candidato

| id | Afirmação (resumo) | Veredito | Motivo em uma linha |
|---|---|---|---|
| W1 | E136 integrado com evidência do AC4 que saía 1 | confirmado com ajuste | [V] `log.md` sem a linha em `e6c6157a`, `be17a836` e no merge `003387db` (linha só entra em `cdc86eb2`, 2,5 h depois); a 1ª medição relatou 1 (usou `echo $?`), a 2ª relatou 0 sobre a mesma árvore porque o Bash mostrou "no output" (achado 2.1). A DEC-027 decidiu deixar o AC4 aberto até o registro no alvo, não integrar com ele verde: o merge sobre exit falso não é comportamento decidido. Causa: autorrelato em RR:2654-2690, sem captura. |
| W2 | `plan-fix` reescreveu a spec do E132 e a DEC-017 saiu com o texto antigo | confirmado | [V] `ce5c48be` (etapa de plano) muda `spec.md` e inverte o R2; `673abfeb` grava a DEC-017 com o "Sim" antigo; o prompt de SP:1081-1092 não proíbe editar a spec e só o plano é recarregado. |
| W3 | `release.config.json` copia prosa para o comando do G8; falso verde | confirmado com ajuste | [V] PF:141-153 copia a célula inteira; reproduzido o exit 0. Latente: o G8 é `restricted`, ficou retido e rodou à mão no Windows; só autorizar `gate:G8` no WSL dá o falso verde. O G5 com 4 alvos é dado do roadmap, não do plugin. |
| W4 | ato reservado ao dono em `externalEffects` trava a execução | confirmado | [V] SP:823 manda registrar todo efeito; PTL:522-523 recusa efeito sem tarefa externa; DEC-056/DEC-058 mostram o laço. Já pendente no roadmap. |
| W5 | critério que exige escrever na pasta do roadmap conflita com a branch | confirmado com ajuste | [V] E132 AC2/AC3 e E136 AC4. A correção vai no PTL (que já conhece a pasta: `roadmap-edit`, PTL:451), não no checker do roadmap. |
| W6 | merges antigos de mesmo id e mesmo alvo confundem a descoberta | confirmado (baixa) | [V] PF:703-713 percorre toda a história first-parent. Não ocorreu nesta release (a DEC-013 renumerou os ids). |
| W7 | pendências duplicadas, já cumpridas, bloco `now` | confirmado com ajuste | [V] `humanKey` (RR:746) compara texto exato. Entram a dedupe por id `H<n>` e a lista no relatório; o subcomando `now --drop` fica fora (o dono atualiza o `now` pela CLI; custo M por efeito cosmético). |
| W8 | origem `user` para decisões delegadas; lote-gate aceita a DEC-024 antiga | confirmado | [V] TR:1501 e TR:1537 gravam `user`, TR:1395 grava `executor`; a coluna Origem já tem texto livre na prática ("delegado ao opus ...", "dono em pessoa"); `tools/measure/lote-gate.mjs:37` aceita `user` no E12. Desenho escolhido na seção 4 (E151). |
| W9 | registros commitados levam o caminho da pasta pessoal | confirmado | [V] `docs/plans/pos-2-15-0-E136/reviews.md` (seção Gates) cita caminhos absolutos; o dono teve de aceitar o achado (DEC-062). Repositório público. |
| W10 | evidência apagada com a worktree enquanto documentos a citam | confirmado com ajuste | Comportamento documentado. Resolvido junto com o W9: o registro cita `sha256` e caminho relativo ao git-dir, sem mover arquivos. |
| A1 | regra `< /dev/null` anula heredoc e pipe | confirmado com ajuste | [V] defeito real (achado 2.3). **Remover a regra está rejeitado**: ela veio do E110 (`8a3c5f5b`, `004cb31d`, `4bcd0f73`; spec em `docs/plans/pos-2-10-4-E110/spec.md`: cerca de 35 min em dois comandos presos) e o stdin da sessão principal é um socket (achado 2.2). Correção: exceção para heredoc e pipe, que usam a forma `{ ...; }`. |
| A2 | autores leem `release.config.json` sem caminho | confirmado | [V] `PT/agents/spec-author.md:35` e `plan-author.md:36` não dizem que o arquivo mora na pasta do roadmap. |
| A3 | SP pede `testRef`, que o PTL recusa | confirmado | [V] SP:970 "(plus testRef)"; `EVIDENCE_FIELDS` (PTL:23) não o tem. |
| A4 | regras não ditas aos autores (título, `kind`, `blq`, limites, `covers`, `R<n>`) | confirmado com ajuste | [V] STL:104 recusa `blq: null`; PTL:363 compara título com crases. Corrige-se no código o que é só forma (crases, `blq: null`); no texto, só o enum de `kind` e os limites numéricos. |
| A5 | `run-record prep` "invalid payload" por `}` copiado a mais | rejeitado | 2 ocorrências, sem efeito (o `approve` anterior leva o mesmo prep); reordenar chaves só reduz a chance de um erro de cópia do haiku. |
| A6 | caminho do exemplo `fixtures/` e leituras grandes | confirmado com ajuste | Caminho: a frase está certa ("beside specTool") mas ambígua; ajuste de texto barato no mesmo entregável. Leituras grandes: rejeitado (cada erro custa uma chamada; o "400" é fixado em 3 testes; sem evidência de que o texto mude o hábito). |
| A7 | implementer e revisores usam `sleep`, Monitor, TaskStop | confirmado | [F] 19 desde 25/11; o `script-runner` parou de errar depois de ganhar `timeout 600000` (evidência de que a frase funciona). |
| A8 | sonda git de spec/plano em HEAD gera ruído | rejeitado | Só ruído: exit 128 esperado, sem repetição nem custo medido. |
| C1 | `release` recusa sem bloco `releases`; scaffold não o cria | confirmado com ajuste | [V] reproduzido `releases-missing` numa cópia; o bloco da pasta atual foi acrescentado à mão em `41e53f98`. Sem preenchimento automático de linhas antigas (inventaria dado). |
| C2 | motivo da recusa some com saída filtrada | confirmado | [V] `... 2>/dev/null | tail -1` mostra só "1 error(s)". |
| C3 | `log --dry-run` grava; opções alheias ignoradas | confirmado com ajuste | [V] `log ... --dry-run` alterou `log.md`. Entra só a recusa de `--dry-run` fora de `close-from-state`; a tabela de opções por comando fica fora (risco de recusar chamada hoje tolerada). |
| C4 | `cell-too-long` conta o prefixo do próprio CLI | confirmado | [F, reproduzido pela frente] mensagem não diz o máximo do argumento; `block-open` recusa `--what` que cabe na célula. |
| C5 | dicas de recusa (`unknown-id`, ordem do `next-id`) | confirmado com ajuste | Dica do `unknown-id` entra (4 casos desde 25/11). Ordem trocada do `next-id`: rejeitado (0 desde 25/11). |
| C6 | `verify-run explain` de subpasta; ferramentas sem `--help` | confirmado com ajuste | [V] PTL, STL e `capture.mjs` saem 2 com `--help`. `verify-run` de subpasta: rejeitado (1 caso real; `--cwd` resolve). |
| T1 | `capture.test.mjs` (E111 AC2) depende do relógio de parede | confirmado | [V] `capture.test.mjs:2105-2118` usa `Date.now()` contra `GRACE_MS` de 10 s (`capture.mjs:81`, `:726`); o relógio do WSL salta cerca de 9 s a cada 30 s. Corrige-se o teste; a mudança em `runWorker` fica fora (impacto de produto pequeno). |
| T2 | EADDRINUSE 48731 no Windows com a trava | não verificável | Sem Windows nesta validação; o roteiro do E139 (AC3) é a via. `SANDBOX_PORT=0` conflita com o REQ-029: decisão do dono (4c). |
| P1 | pendências já no roadmap: `preflight.test.mjs:1081` com duas instruções numa linha; errata da nota 2.15.0 (`lote-gate.mjs:36` por `:37`); preflight não lê `attribution: false`; auxiliar de correção prematura nos outros laços | confirmado (as duas primeiras) | [V] linha 1081 tem `git(...)` e `d = disc(...)` na mesma linha. `attribution: false` e o auxiliar ficam como estão no roadmap (sem caso observado). |

Contagem: 12 confirmados, 12 confirmados com ajuste, 2 rejeitados, 1 não verificável (27 linhas; P1 conta como confirmado). Partes rejeitadas dentro de itens com ajuste: remoção da regra de stdin (A1), leituras grandes (A6), `now --drop` (W7), tabela de opções (C3), ordem do `next-id` (C5), `verify-run` de subpasta (C6), mudança no `runWorker` (T1).

## 4. Entregáveis, por prioridade

Regras para todos:

- Branch de entrega a partir da branch de release nova; sem mudança de versão em branch de entrega.
- Rodar só o arquivo de teste do entregável durante o desenvolvimento; nunca a suíte inteira no WSL e no Windows ao mesmo tempo (porta 48731).
- Toda edição em RR ou SP informa no commit o tamanho LF antes e depois. Texto fixado: mudar prompt de revisão ou de correção exige atualizar `tools/measure/arms/*-atual.md` byte a byte (`.claude/rules/productivity-tools.md`).
- Nenhum critério executável lê a pasta do roadmap (é exatamente o defeito do W5).

### E143. Evidência dos critérios medida por captura assinada (W1)

- **Problema.** RR:2654-2690 pede a um agente sonnet que rode as linhas de evidência e devolva `{ac, command, exit}`; `validEvidence` (RR:385-387) confere só árvore limpa, SHA e preparo. O Bash mostra exit 1 de `grep`/`test` como "no output" (achado 2.1), e o E136 integrou com o AC4 falso-verde. Os portões já usam `capture.mjs run` com linha assinada (`measureTxt`, RR:1567; `capturedMeasure`, RR:352; `rereadMeasure`).
- **Mudança.** Cada linha de evidência vira uma definição `kind: exit` medida pelo mesmo caminho dos portões: `capture.mjs run --nonce <RUN_TAG>:<E>:ev<i> --task <E>-evidence --cwd <wt> --brief --bash <comando>`, exit lido da linha assinada (`capturedMeasure`, com `rereadMeasure` quando faltar). Linha sem captura válida conta como "não rodado" (problema, não verde). A regra de "linha que não é um comando" continua.
- **Arquivos.** RR; `PT/skills/roadmap-release/workflow/fixtures/flow-exec.mjs` (stub da evidência passa a devolver linha de captura); `flow.test.mjs` ou `gates.test.mjs`; `prompts.test.mjs` se fixar o texto da evidência.
- **Teste que falha primeiro.** `E143: an evidence agent that reports exit 0 without a valid capture line does not pass the criterion` (o stub devolve `results` com `exit: 0` e sem `capture`; hoje o fluxo integra).
- **Critérios de aceite.**
  1. O teste acima passa: `node --test --test-name-pattern 'E143' PT/skills/roadmap-release/workflow/flow.test.mjs` sai 0.
  2. Uma evidência com captura de exit 1 gera "exited 1" e despacha a correção, como hoje: mesmo comando, teste `E143 red capture`.
  3. Teto: `node --test PT/skills/roadmap-release/workflow/size.test.mjs` sai 0 e RR fica ≤ 243.000 LF.
  4. `node plugins/productivity-tools/scripts/embed.mjs --check <5 alvos>` sai 0 se `lib/` mudar.
- **Tamanho** M. **Risco** médio (muitos stubs devolvem `results` simples; comandos com `&&` vão inteiros em `--bash`). Revisão T2. **Depende de** nada.

### E144. Critério impossível na branch e ato do dono fora de `externalEffects` (W5, W4)

- **Problema.** (a) Um critério `{verify: test}` cujo comando lê `state.md`/`log.md`/`decisions.md` da pasta do roadmap nunca passa na branch, que não pode editar essa pasta (E132 AC2/AC3 parados em BLQ-2; E136 AC4 gerou `gates-fix1` inútil). (b) SP:823 manda registrar todo efeito externo; PTL:522-523 recusa efeito sem tarefa externa; ato reservado ao dono (merge no alvo, tag, push, publicação) vira tarefa sem passos que para a execução (T10 do E140, DEC-056 a DEC-058).
- **Mudança.** (a) PTL `check`: erro `evidence-roadmap-folder` quando uma linha de evidência executável cita um arquivo sob a pasta do roadmap do cabeçalho (mesmo cálculo de raiz da regra `roadmap-edit`, PTL:451); a mensagem manda usar evidência em arquivo da entrega ou `kind: human` com item `H<n>`. (b) SP, depois da linha 823, uma frase nova (sem tocar o texto fixado de `flow.test.mjs` e `prompts.test.mjs`): "An act the card reserves to the person (merge into the integration branch, tag, push, publication) is never an externalEffects entry: it goes in needsPerson with a human criterion." A mesma frase em `PT/agents/spec-author.md` (passo 4).
- **Arquivos.** PTL, `PT/scripts/plan-tool.test.mjs`, SP, `PT/agents/spec-author.md`, `PT/scripts/agent-contracts.test.mjs`, `prompts.test.mjs`.
- **Teste que falha primeiro.** `E144: plan-tool check rejects an evidence command that reads the roadmap folder` (fixture com `grep ... <pasta>/log.md`); `E144: spec prompt and spec-author keep reserved acts out of externalEffects`.
- **Critérios de aceite.**
  1. `node --test --test-name-pattern 'E144' PT/scripts/plan-tool.test.mjs PT/scripts/agent-contracts.test.mjs PT/skills/roadmap-release/workflow/prompts.test.mjs` sai 0.
  2. A fixture `PT/scripts/fixtures/plan-tool/plan.md` continua passando: `node PT/scripts/plan-tool.mjs check PT/scripts/fixtures/plan-tool/plan.md --spec PT/scripts/fixtures/spec-tool/spec.md` sai 0.
  3. SP ≤ 78.000 LF (`size.test.mjs` sai 0).
- **Tamanho** M. **Risco** médio: um card legítimo pode só ler a pasta (decisão 4e: erro ou aviso). Revisão T2. **Depende de** nada.

### E145. A correção do plano não muda a spec (W2)

- **Problema.** O `plan-fix` (SP:1081-1092) não proíbe editar a spec e, depois dele, só o plano é recarregado; `out.rulings`, `needsPerson` e a revisão da spec ficam os de antes. No E132 o R2 foi invertido dentro da etapa de plano e a DEC-017 foi gravada com o texto antigo; a revisão final barrou a branch e E139 e E140 foram pulados.
- **Mudança.** Determinística: medir o blob da spec (`git rev-parse HEAD:<spec>`) antes e depois de cada `plan-fix`; se mudou, parar com `fail('decisao', 'the plan fix changed the spec ...')` e o comando de restauração (`git checkout <head anterior> -- <spec>` + commit), no mesmo molde de `stopFrozen`. Texto: acrescentar ao prompt do `plan-fix` a proibição ("Never edit the spec ...; if a finding needs it, stop and say so in concerns") e atualizar `tools/measure/arms/plan-fix-atual.md` byte a byte.
- **Arquivos.** SP, `flow.test.mjs`, `review.test.mjs` (fixa "Fix the plan ... ONLY the criterion id"), `tools/measure/arms/plan-fix-atual.md`.
- **Teste que falha primeiro.** `E145: a plan fix that changes the spec blob stops before any ruling is recorded`.
- **Critérios de aceite.**
  1. `node --test --test-name-pattern 'E145' PT/skills/roadmap-release/workflow/flow.test.mjs` sai 0.
  2. `node --test PT/skills/roadmap-release/workflow/review.test.mjs` sai 0.
  3. `git diff --stat` da branch mostra `tools/measure/arms/plan-fix-atual.md` mudado junto com o prompt.
- **Tamanho** P a M. **Risco** baixo. Revisão T2 (muda uma parada do fluxo). **Depende de** E144 (mesmo arquivo SP; serializar).

### E146. Registros commitados sem caminho da pasta pessoal (W9, W10)

- **Problema.** Os prompts de registro (`persistReviews`, perto de RR:2005-2020) recebem `gates` e `concerns` com caminhos absolutos do repositório e das worktrees e mandam transcrever fielmente; os `reviews.md` publicados os levam, e os arquivos citados somem no CLEANUP (`capture.mjs prune`, RR:2213).
- **Mudança.** Antes de montar os prompts de registro, plano e relatório, trocar o prefixo do repositório por `<repo>` e o da raiz de worktrees por `<wt>` nos dados (`gates`, `concerns`, `reviews`); o log de cada portão é citado como `sha256` mais caminho relativo ao git-dir. Uma função pura pequena, testada isolada.
- **Arquivos.** RR (ou `PT/lib/release-shared.mjs` se a função for embutida; então `embed.mjs` e `split.test.mjs`), `flow.test.mjs`.
- **Teste que falha primeiro.** `E146: the review-log prompt never contains the repo or worktree root`.
- **Critérios de aceite.**
  1. `node --test --test-name-pattern 'E146' PT/skills/roadmap-release/workflow/flow.test.mjs` sai 0.
  2. Na primeira execução real seguinte, `git grep -nE '/(home|Users)/[^/ ]+/' -- 'docs/plans/*/reviews.md'` não acha linha nova da entrega.
- **Tamanho** P. **Risco** baixo. Revisão T1. **Depende de** E143 (mesmo arquivo RR).

### E147. Forma aceita pelas ferramentas dos autores (A4 código, C6)

- **Problema.** `blq: null` em `needsPerson` é recusado (STL:104), embora seja o formato normal na evidência do plano (12 execuções do spec-author); crases no cabeçalho `### Tarefa N:` dão `task-title-differs` (PTL:363; o erro mais frequente do plan-author, 19 desde 25/11); PTL, STL e `capture.mjs` tratam `--help` como comando desconhecido (exit 2).
- **Mudança.** STL aceita `blq: null` como ausente; PTL remove crases dos dois lados antes de comparar títulos; `--help`/`-h` imprime o uso e sai 0 nas três ferramentas (no `capture.mjs`, só antes de `--`). Conferir antes quem lê `needsPerson[].blq` em SP/RR.
- **Arquivos.** STL, PTL, `PT/scripts/capture.mjs` e os três `.test.mjs`.
- **Teste que falha primeiro.** `E147: needsPerson with blq null is not an error`; `E147: backticks in a task heading are not a title difference`; `E147: --help exits 0` (um por ferramenta).
- **Critérios de aceite.** `node --test --test-name-pattern 'E147' PT/scripts/spec-tool.test.mjs PT/scripts/plan-tool.test.mjs PT/scripts/capture.test.mjs` sai 0; `node PT/scripts/plan-tool.mjs --help` sai 0.
- **Tamanho** P. **Risco** baixo. Revisão T1. **Depende de** E144 (mesmo arquivo PTL).

### E148. Contrato de texto dos agentes (A1, A2, A3, A4 texto, A6 caminho, A7)

- **Problema.** (A1) A frase de stdin dos 9 agentes manda anexar `< /dev/null` a todo comando, o que anula heredoc e pipe: scripts `python3 -` que não rodaram e mensagens de commit vazias, com exit 0 (achado 2.3). (A2) `release.config.json` sem caminho. (A3) SP:970 pede `testRef`. (A4) enum de `kind` e limites (5 casos de borda, 4 arquivos, 5 `covers`, 5 `checks`) só no código. (A6) o caminho do exemplo de formato é ambíguo. (A7) implementer e revisores tentam `sleep`/Monitor/TaskStop quando um comando passa do tempo.
- **Mudança.**
  - A1: na frase `STDIN_RULE`, trocar "(append `< /dev/null`, or wrap a compound command as `{ ...; } < /dev/null`)" por "(append `< /dev/null`; wrap a compound command, or one with a heredoc or a pipe, as `{ ...; } < /dev/null`; never append the redirect after a heredoc or to a pipeline)". A regra continua; muda só a forma. Ajustar `script-runner.md:20`, `test-integrity.md:21` e `workflow-step.md:14` se citarem a forma antiga.
  - A2: "`release.config.json` of the roadmap folder (never the repository root); without it, the names are the `ID` column of the `roadmap:gates` table of the strategy".
  - A3: tirar "(plus testRef)" de SP:970 (não mexer em SP:595).
  - A4: uma frase com o enum de `kind` e os limites, em `spec-author.md` e `plan-author.md`.
  - A6: "`scripts/fixtures/spec-tool/spec.md` (the `fixtures` folder beside `specTool`)", idem plan-author.
  - A7: em `implementer.md`, `task-reviewer.md` e `final-reviewer.md`: "a long command (a suite): set the Bash `timeout` to 600000 in the first call; never `sleep`, never `run_in_background`; there is no Monitor nor TaskStop".
- **Arquivos.** Os 9 `PT/agents/*.md` com Bash, SP, `PT/scripts/agent-contracts.test.mjs` (`STDIN_RULE` em `:268`, `:281`, `:329`, `:335`), `prompts.test.mjs`. Nenhum prompt de revisão ou de correção do workflow muda, então `tools/measure/arms` não muda.
- **Teste que falha primeiro.** `E148: the stdin rule forbids appending the redirect after a heredoc or a pipe`; `E148: authors name the roadmap folder for release.config.json`; `E148: the plan-author prompt has no testRef`.
- **Critérios de aceite.**
  1. `node --test PT/scripts/agent-contracts.test.mjs PT/scripts/independence.test.mjs` sai 0.
  2. `node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools` sai 0 com 0 WARN.
  3. `grep -c 'testRef' PT/skills/roadmap-release/workflow/release-specplan.js` cai de 3 para 2.
  4. Seguimento (não bloqueia): na execução seguinte, 0 comandos com `<<` e `< /dev/null` anexado no fim da mesma linha nas transcrições dos agentes.
- **Tamanho** M (texto em 9 arquivos mais o teste de contrato). **Risco** baixo no WSL; ver decisão 4d para o Windows. Revisão T2 (texto que todo agente lê). **Depende de** E144 (spec-author) e E145 (SP).

### E149. Mensagens e opções da CLI do rastreador (C2, C3, C4, C5)

- **Problema.** (C2) `formatText` (TR:1815-1826) põe `ERROR` só no stdout e a linha de resumo não traz o código: com `| tail -1` ou `2>/dev/null` o motivo some (10 chamadas, 2 repetiram a recusa). (C3) `log ... --dry-run` grava. (C4) `cell-too-long` informa o total com o prefixo do próprio CLI e não o máximo do argumento; `block-open` recusa `--what` que cabe na célula (só `drop-pending` usa `fitWhat`, TR:626). (C5) `unknown-id` não diz o que fazer com id de outro roadmap.
- **Mudança.** Resumo `... 1 error(s) [evidence-missing] ...` e, com exit ≠ 0, as linhas `ERROR` repetidas no stderr (o `--json` não muda); `--dry-run` fora de `close-from-state` dá `usage` (exit 2) sem gravar; mensagem de tamanho com o máximo do argumento ("--text aceita até N; tem M") e `fitWhat` na cópia do log de `block-open` e nos textos padrão de `integrate`, `ratify`, `supersede` e `release`; dica no `unknown-id`. Antes, conferir em RR e nos testes quem compara a linha de resumo ou exige stderr vazio.
- **Arquivos.** TR, `PT/skills/roadmap-tracker/scripts/roadmap.test.mjs`.
- **Teste que falha primeiro.** `E149: log --dry-run exits 2 and writes nothing`; `E149: a refusal names its code in the summary and on stderr`; `E149: block-open accepts a --what that fits the blocker cell`.
- **Critérios de aceite.** `node --test --test-name-pattern 'E149' PT/skills/roadmap-tracker/scripts/roadmap.test.mjs` sai 0; `node --test PT/skills/roadmap-release/workflow/flow.test.mjs` sai 0 (nenhum consumidor quebrado).
- **Tamanho** M. **Risco** baixo a médio (consumidores da linha de resumo). Revisão T1. **Depende de** nada.

### E150. Bloco `releases` criado pelo scaffold e pelo `release` (C1)

- **Problema.** `scaffold.mjs:569-576` só grava o bloco `releases` quando já há publicação; `release` recusa sem ele (TR:1669-1671) e o evento 12 manda criar à mão, o que a regra do repositório proíbe para blocos marcados. Na pasta pós-2.15.0 o bloco foi acrescentado à mão (`41e53f98`).
- **Mudança.** O scaffold grava sempre o bloco vazio e a linha do README; `release`, sem bloco, cria-o no fim de `state.md` na mesma transação quando nenhum outro entregável está publicado; havendo outros, recusa com a lista deles (sem inventar linha de pacote). Atualizar `formats.md` §6 e §8, `model.md` (dentro do orçamento de `prose-budget.test.mjs`) e `references/events/12-package-published.md`.
- **Arquivos.** TR, `PT/skills/roadmap-planner/scripts/scaffold.mjs`, `roadmap.test.mjs` (reescrever o caso de `:2737`), `scaffold.test.mjs` (`:353`), as três referências.
- **Teste que falha primeiro.** `E150: release creates the missing releases block`; `E150: scaffold writes an empty releases block`.
- **Critérios de aceite.** `node --test --test-name-pattern 'E150' PT/skills/roadmap-tracker/scripts/roadmap.test.mjs PT/skills/roadmap-planner/scripts/scaffold.test.mjs` sai 0; `node --test PT/scripts/prose-budget.test.mjs` sai 0. Efeito a registrar na nota: com o bloco desde o início, `set-status E<n> publicado` antes de `release` passa a ser recusado (`released-no-package`); a mensagem diz "rode release primeiro".
- **Tamanho** M. **Risco** médio (muda o que o scaffold gera). Revisão T2. **Depende de** E149 (mesmo arquivo TR).

### E151. Origem das decisões gravada pela CLI e autorização de gasto encerrada (W8)

- **Problema.** `ratify --amend` e `reject` gravam Origem `user` fixa (TR:1501, TR:1537); `add-decision` grava sempre `executor` (TR:1395). Resultado invertido: decisões delegadas a um subagente aparecem como `user`, e decisões do dono em pessoa aparecem como `executor`. O evento 1 manda editar à mão para gravar decisão do dono. `tools/measure/lote-gate.mjs:37` aceita `user` no E12, então a DEC-024 antiga ainda autoriza gasto.
- **Mudança (desenho único).** Opção `--origin <texto>` em `ratify`, `reject` e `add-decision`, gravada literalmente na coluna Origem (que já é texto livre na prática). Valor `executor` é recusado nessa opção. Em `ratify --amend` e `reject` a opção é obrigatória (`origin-required`, exit 2): a CLI deixa de presumir o dono. Em `add-decision`, `--origin` grava a linha já vigente; sem ela, tudo como hoje (`executor`, pendente). As conferências de linha pendente (TR:238, TR:702, TR:1350) não mudam. No lote-gate, o E12 deixa de aceitar `user` e cada entrada ganha a lista `spent` de DEC consumidas, recusadas. O `--origin` é autodeclaração e não prova presença do dono; o texto da referência diz isso.
- **Por que não `add-decision --origin user`.** Gravar `user` mantém a ambiguidade que causou o problema (não distingue dono em pessoa de delegado) e o lote-gate continuaria sem saber o que aceitar.
- **Arquivos.** TR, `roadmap.test.mjs`, `references/events/01-decision.md`, `tools/measure/lote-gate.mjs`, `tools/measure/lote-gate.test.mjs`.
- **Teste que falha primeiro.** `E151: reject without --origin is refused`; `E151: add-decision --origin writes an in-force row`; `E151: lote-gate refuses DEC-024 for E12`.
- **Critérios de aceite.** `node --test --test-name-pattern 'E151' PT/skills/roadmap-tracker/scripts/roadmap.test.mjs tools/measure/lote-gate.test.mjs` sai 0; `node docs/plans/roadmap-pos-2-15-0/check-roadmap.mjs` continua com 0 erros.
- **Tamanho** M. **Risco** médio (autoria de decisões; documentação que fixa `user`). Revisão T2. **Depende de** E150 (mesmo arquivo TR) e da decisão 4b.

### E152. Comando de portão com prosa (W3)

- **Problema.** `deriveConfig` (PF:141-153) copia a célula Command inteira; a estratégia pós-2.15.0 pôs "no Git Bash do Windows" dentro dos backticks do G8; no Node 24 o comando sai 0 no Linux (achado 2.4).
- **Mudança.** Em `deriveConfig` e `validateReleaseConfig`: erro quando uma palavra da célula Environment que nomeia sistema (Windows, macOS, Linux) aparece fora de aspas no comando, pedindo só o comando. `roadmap-planner/references/formats.md`: a coluna Command leva só o comando.
- **Arquivos.** PF, `PT/skills/roadmap-release/scripts/preflight.test.mjs`, `PT/skills/roadmap-planner/references/formats.md`.
- **Teste que falha primeiro.** `E152: a gate command that carries its Environment in prose is an error`.
- **Critérios de aceite.** `node --test --test-name-pattern 'E152' PT/skills/roadmap-release/scripts/preflight.test.mjs` sai 0.
- **Tamanho** P. **Risco** baixo a médio (falso positivo em comando que cite o sistema entre aspas; o teste cobre esse caso). Revisão T1. **Depende de** nada.

### E153. Pendências humanas duplicadas (W7)

- **Problema.** `humanKey` (RR:746) compara texto exato; SP descarta o `id` (`H<n>`) do `needsPerson`; o implementador devolve o mesmo ato reescrito em inglês. `state.md` pós-2.15.0 teve pendências do E136 e do E139 em duas e três versões.
- **Mudança.** Guardar o `id` no item humano e ignorar item de implementador cujo texto comece por `H<n>:` de um item já listado; o relatório final lista pendências sobrepostas com o comando `drop-pending` pronto para o dono.
- **Arquivos.** RR, SP (se o `id` for descartado lá), `docs.test.mjs` ou `flow.test.mjs`.
- **Teste que falha primeiro.** `E153: an implementer item "H1: ..." does not add a second pending`.
- **Critérios de aceite.** `node --test --test-name-pattern 'E153' PT/skills/roadmap-release/workflow/flow.test.mjs` sai 0; `size.test.mjs` sai 0.
- **Tamanho** P. **Risco** baixo. Revisão T1. **Depende de** E146 (RR) e E148 (SP).

### E154. Descoberta de merges limitada ao roadmap atual (W6)

- **Problema.** `mergeOf` (PF:703-713) aceita qualquer `merge: <id> in <alvo>` da história; um alvo reutilizado (por exemplo `main`) com ids que recomeçam dá `onTarget: true` falso.
- **Mudança.** Limitar o `log` a `<commit que adicionou roadmap.config.json>..<ref>`; sem esse commit (pasta não commitada, clone raso), comportamento atual com aviso.
- **Arquivos.** PF, `preflight.test.mjs`.
- **Teste que falha primeiro.** `E154: a merge subject from before the roadmap folder existed is not this card's merge`.
- **Critérios de aceite.** `node --test PT/skills/roadmap-release/scripts/preflight.test.mjs` sai 0.
- **Tamanho** P. **Risco** médio (pasta criada depois de merges reais, ou renomeada; conferir as fixtures). Revisão T2. **Depende de** E152 (mesmo arquivo PF).

### E155. Teste do capture fora do relógio de parede e resíduos (T1, P1)

- **Problema.** `capture.test.mjs:2105-2118` usa `Date.now() - 1000` contra a folga de 10 s; o relógio do WSL salta cerca de 9 s (3 falhas desde 25/11: E121, E138, E140). `preflight.test.mjs:1081` tem duas instruções numa linha; a nota da 2.15.0 cita `lote-gate.mjs:36` em vez de `:37`.
- **Mudança.** Fixar `const t = Date.now()` e injetar `now: () => t` no `runCapture` desse teste (e nos irmãos que usam `deadlineAt` relativo ao relógio); separar a linha 1081; errata numa nota nova, sem editar a nota publicada.
- **Arquivos.** `PT/scripts/capture.test.mjs`, `preflight.test.mjs`, nota da versão.
- **Teste que falha primeiro.** O próprio teste E111 AC2 com um `now` deslocado de +9.500 ms na forma atual (preload, só durante o desenvolvimento).
- **Critérios de aceite.** `node --test --test-name-pattern 'E111' PT/scripts/capture.test.mjs` sai 0 três vezes seguidas no WSL.
- **Tamanho** P. **Risco** baixo. Revisão T1. **Depende de** E147 (`capture.test.mjs`) e E154 (`preflight.test.mjs`).

## 5. Ordem segura

Arquivos compartilhados decidem a ordem; o resto corre em paralelo.

| Cadeia | Ordem | Arquivo comum |
|---|---|---|
| RR | E143 → E146 → E153 | `roadmap-release.js` |
| SP e agentes | E144 → E145 → E148 → E153 | `release-specplan.js`, `spec-author.md` |
| PTL e capture | E144 → E147 → E155 | `plan-tool.mjs`, `capture.test.mjs` |
| TR | E149 → E150 → E151 | `roadmap.mjs` |
| PF | E152 → E154 → E155 | `preflight.mjs`, `preflight.test.mjs` |

Sequência recomendada: onda 1 = E143, E144, E149, E152 (independentes); onda 2 = E145, E146, E147, E150, E154; onda 3 = E148, E151, E155; onda 4 = E153. Medir RR e SP depois de cada merge que os toque.

## 6. Decisões do dono

- **4a. Versão.** (i) 2.16.0, minor: há opções novas na CLI (`--origin`, `--help`), muda o que o scaffold gera e o modo de medir evidência; volta `volta/productivity-tools-2.16.1`. (ii) 2.15.4, patch (2.15.3 está ocupado pela volta da 2.15.2); volta `volta/productivity-tools-2.15.5`. **Recomendação: (i).** A versão sobe só na publicação, e a mudança de versão repete a revisão final de execuções em andamento.
- **4b. `--origin` obrigatório em `reject` e `ratify --amend` (E151).** (i) obrigatório; (ii) opcional, com padrão `user` como hoje. **Recomendação: (i)**: o padrão atual é o que inverteu as origens; o custo é uma opção a mais nas chamadas à mão.
- **4c. EADDRINUSE no Windows.** (i) seguir o roteiro do E139 numa sessão Windows antes de mudar código; (ii) `SANDBOX_PORT=0` nos testes, contra o REQ-029. **Recomendação: (i)**; (ii) só se a sessão não achar a causa.
- **4d. Regra de stdin (E148).** (i) manter a regra com a exceção de heredoc e pipe; (ii) remover a regra. **Recomendação: (i)**: o stdin da sessão principal é um socket e um `cat` ficou preso 180 s nesta validação; remover só depois de medir em sessão Windows (Git Bash) e em subagente que `readlink /proc/self/fd/0` dá `/dev/null` nos dois.
- **4e. `evidence-roadmap-folder` (E144): erro ou aviso.** (i) erro, salvo em evidência `human` ou `blocked`; (ii) aviso. **Recomendação: (i)**: o aviso não teria evitado o E132 nem o E136.
- **4f. Relógio do WSL.** Ação de ambiente, fora do código: sincronizar o relógio do host (por exemplo, reiniciar a distro). Não bloqueia o E155.

## 7. Fora deste plano, de propósito

- Remover a regra de stdin (A1, ver 4d); mudar `runWorker` do `capture.mjs` (T1); subcomando `now --drop` (W7); tabela de opções por comando no TR (C3); ordem trocada do `next-id` (C5); `verify-run explain` de subpasta (C6); leituras grandes (A6); reordenar o payload do `run-record prep` (A5); sonda git em HEAD (A8); mover `pt-evidence` antes do CLEANUP (W10, resolvido pelo E146 sem mover arquivos).
- Classes descartadas pelas frentes e não reabertas: heredoc longo no Windows, StructuredOutput, `rm` relativo, EPERM do rastreador (corrigido na 2.15.2), exit de comando composto, sondas negativas, recusas normais dos validadores, vermelho de TDD.
- Pendências que ficam no roadmap atual sem entregável: `attribution: false` no preflight e o auxiliar de correção prematura nos outros laços (nenhum caso observado).
- Nenhum teto de tamanho sobe.
- Nenhuma medição paga. O ganho do E148 é conferido por contagem nas transcrições da próxima execução real.

## 8. Política de versão e publicação

- Versão sobe só na publicação, nos dois lugares (`PT/.claude-plugin/plugin.json` e a tabela do `README.md` da raiz) e na asserção de `flow.test.mjs` do `roadmap-release` (`.claude/rules/release.md`).
- Volta: próxima patch livre acima da candidata (decisão 4a), com o conteúdo da 2.15.2 conferido por `git diff` contra a tag.
- Portões G2 a G7 no Linux e G8 no Windows, na candidata e na volta; revisão opus em effort high da candidata inteira; push e tag só com autorização do dono em pessoa.
- Um roadmap novo para este plano usa ids a partir de **E143** e não reaproveita alvo com merges de ids iguais enquanto o E154 não estiver publicado.
