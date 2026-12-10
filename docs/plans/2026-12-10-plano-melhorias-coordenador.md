# Plano de correções e melhorias: plan-coordinator depois de uma semana real (productivity-tools 2.15.2)

Data: 2026-12-10. Base lida: `release/pos-2.15.2` em `a2ea979f`; a pasta `plugins/productivity-tools/` é idêntica à tag `productivity-tools--v2.15.2` (`git diff --stat` vazio).
Fonte: uma semana de uso real num projeto de dados privado ("projeto-alvo"): uma sessão principal de dois dias, 230 subagentes, 12 execuções do `coordinator-workflow`. Sete frentes mineraram as transcrições, houve uma consolidação e uma estratégia escrita por um agente opus. Este plano é a revisão adversarial dessa estratégia contra o código e os dados, mais os entregáveis que sobraram dela. A análise bruta não é versionada (dados privados). Os números de linha são desta base; quem executar reconfere.

Convenções:

- **[V]** verificado nesta revisão (código lido, comando rodado ou reprodução feita); **[R]** relato das frentes, não reconferido; **[S]** suposição.
- Abreviações: `PT/` = `plugins/productivity-tools/`; **CO** = `PT/skills/plan-coordinator/workflow/coordinator.js`; **PS** = `PT/lib/progress-state.mjs` (embutida no CO); **PG** = `PT/skills/plan-coordinator/scripts/progress.mjs`; **CS** = `PT/skills/plan-coordinator/scripts/commit-step.mjs`; **PTL** = `PT/scripts/plan-tool.mjs`; **FT** = `PT/skills/plan-coordinator/workflow/flow.test.mjs`; **PGT** = `PT/skills/plan-coordinator/scripts/progress.test.mjs`; **DP** = `PT/skills/plan-coordinator/references/delegation-protocol.md`; **ST** = `PT/skills/plan-coordinator/references/state.md`.
- Tier conforme a política do dono: **T1** sonnet/medium; **T2** opus/medium; **T3** opus/high. Tamanho: **P** até cerca de 1 hora; **M** cerca de meio dia.
- Ids a partir de **E156** (E143 a E155 são do roadmap aberto). Conferido: nenhum arquivo do repositório cita E156 a E166.
- "Roadmap aberto" = `docs/plans/2026-12-07-roadmap-pos-2-15-2.md` e `docs/plans/roadmap-pos-2-15-2/`; "DEC-006" é a dele.

## 1. Objetivo e critérios de sucesso

**Objetivo.** Que o plan-coordinator (a) nunca marque um passo como entregue com o SHA de um commit que não contém os arquivos do passo, (b) tenha um canal por código para a resposta de uma parada chegar a quem executa, sem texto atribuído ao dono e sem mudar um efeito externo já revisado sem nova revisão e autorização, (c) mande cada achado da revisão final ao passo que pode corrigi-lo, ou pare na primeira rodada, e (d) mostre ao dono o que foi feito fora dos passos. Sem subir teto de tamanho e sem medição paga.

**Critérios de sucesso (todos verificáveis sem gasto).**

1. Cada entregável de código tem um teste com o id no nome (`E15x ...`, `E16x ...`) que falha antes e passa depois.
2. O caso reproduzido nesta revisão (arquivo declarado que nunca foi commitado) dá `ok:false` no CS, nunca o SHA de `HEAD` (E156).
3. Fase A não toca CO nem `PT/lib/`: o comando abaixo imprime "sem mudanca" e sai 0 ao fim de cada entregável da fase A.
   `node -e "const o=require('child_process').execFileSync('git',['diff','--name-only','productivity-tools--v2.15.2','--','plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js','plugins/productivity-tools/lib']).toString();console.log(o?o:'coordinator.js e lib/ sem mudanca');process.exit(o?1:0)"`
4. Fase B mantém o orçamento de 95.000 caracteres LF do CO (`FT:879-881`) e termina sem crescimento líquido: CO ≤ 90.392 (o tamanho de hoje), medido pelo comando do E161.
5. Um `progress.json` criado pela 2.15.2 (sem arquivo lateral de briefs, com `rounds` e `finalGate` como estão) continua retomável: há um teste nomeado para isso em E158, E162 e E164.
6. Portões G2 a G8 do repositório verdes na candidata e na branch de volta; `embed.mjs --check` nos 5 alvos; revisão T3 da candidata inteira.
7. Acompanhamento na próxima entrega real (não bloqueia): relançamentos por plano, idas à pessoa, rodadas de revisão final, SHAs de commit alheio (meta 0) e briefs editados fora da CLI (meta 0).

## 2. Evidência da semana

| Medida | Valor | Marca |
|---|---|---|
| Custo total a preço de API | US$ 59,27: sessão principal 26,42; subagentes 32,85 | [V] resumo por script |
| Execuções do workflow | 12: 1 `done`, 6 `ask`, 3 `authorize`, 2 `error`; 95,5 min e US$ 15,96 somados | [V] |
| Entrega de 9 tarefas (2 externas) | 17h28 do início ao relatório; cerca de 86% em espera pela pessoa (5 esperas de 18 min a 5h39) | [R] |
| Falso verde de commit | 1 passo (`commit:w6` de `wf_cc1c8ba5`) ficou `pass` com o SHA de um commit manual; a evidência do aceite ficou cerca de 2 h sem commit | [V] reproduzido |
| Revisão final | 4 rodadas opus, US$ 7,36; 3 delas na execução mais cara (`wf_cc1c8ba5`: 36 min, 40 agentes, US$ 6,88), que parou sem convergir | [V] |
| Revisão prévia de passo externo | 9 rodadas, US$ 2,29; 4 sobre brief inalterado, 2 delas na mesma execução em que a 1ª reprovou (US$ 0,51) | [V] rótulos e custos |
| Resposta que não chega ao executor | a mesma parada do passo T6 em 3 execuções seguidas (`wf_79e99132`, `wf_48912045`, `wf_45dea451`) | [V] |
| Brief editado à mão | 4 vezes, com o título "Nota do dono" escrito pela sessão; 0 das 6 paradas `ask` foi levada à pessoa | [V] consolidação |
| Resposta com valor errado | 2 execuções em `error` (`wf_be0332bd`, `wf_230cf334`), US$ 0,05 e cerca de 1 min | [V] |
| Relançamentos só para destravar | 7 execuções, cerca de US$ 1,44 e 8 min | [R] |
| Tempo mecânico (leituras, apply, commit, portões) | 24,5% do relógio do workflow, cerca de 23 min na semana | [R] |

Amostra: uma entrega, um projeto, um dono, dois passos externos. Tudo o que depende de padrão de comportamento (e não de defeito reproduzível) está marcado como tal na seção 4.

## 3. Achados desta revisão que mudam a estratégia

1. **O falso verde tem duas variantes, e a regra proposta só fecha uma.** [V] Reproduzido em repositório descartável: (a) caminho declarado com marcador (`<pasta>/resultado_<AAAAMMDD>.txt`) e o arquivo real com outro nome: `{"ok":true,"sha":<HEAD>,"subject":null,"committed":false}`, exit 0, arquivo real como `??`; (b) arquivo declarado que existe no disco mas está no `.gitignore`: mesma saída. A regra da estratégia ("falha se não existe no disco nem no índice") deixa (b) verde. Causa comum: `CS:106` só olha `git status`, e `CS:117` devolve `HEAD`; `CO:1647` aceita `subject: null` com `committed` falso.
2. **Com arquivos sujos o CS já é estrito.** [V] `git add -- a.txt faltando.txt` falha em `stage: add`. Só o caso "nada sujo" é permissivo; torná-lo estrito é coerente e não muda o caso decidido em `FT:910` (arquivos já commitados à mão sob outro assunto continuam aceitos).
3. **Regra nova no check do plano derruba execução em andamento se não entrar em `NEW_RULES`.** [V] `planChanged` (`PG:123-133`) trata plano que não passa no check como `plan-changed`, salvo os códigos de `NEW_RULES` (`PG:137`), que viram uma pergunta com a saída certa. A estratégia põe `file-placeholder` só no PTL.
4. **O `apply` não pode gravar no `progress.json` nada além do que a PS prevê.** [V] O CO confere cada escrita contra o estado que ele mesmo calcula com a cópia embutida (`checkWrite`, `CO:1653`). Resumo de brief dentro do estado daria `state-divergence`; tem de morar em arquivo lateral. A estratégia escolheu o arquivo lateral sem dizer por quê; aqui vira restrição de desenho.
5. **A resposta `value` com texto já anula revisão e autorização do passo externo.** [V] `PS:678-686`. Falta só o texto chegar ao brief; quem pode gravá-lo é o PG (um script, rodado por agente), não o workflow. Isso dispensa um comando novo no caminho comum.
6. **"Uma correção por grupo" exige mudar a PS, não só o CO.** [V] `final-gate` recusa com `steps-open` se houver passo pendente (`PS:534`), então dois eventos `defects` seguidos não passam. É preciso um evento com lista de passos.
7. **O modo de retirar comentários funciona e os números conferem.** [V] CO tem 90.392 caracteres LF; 46.528 em blocos embutidos, dos quais 5.344 em 60 linhas só de comentário; 1.243 em comentários próprios. Só o CO embute a PS (os workflows do release não mudam). Risco real: linha começada por `//` dentro de template literal multilinha; precisa de guarda.
8. **O marcador no nome não existe em nenhum plano do repositório.** [V] Em 110 planos e 496 tarefas sob `docs/plans/` e fixtures, nenhum caminho de `files.*` contém `<`, `>`, `*` ou `?`, e nenhum termina em `/`. A regra nova não quebra histórico. No Windows esses caracteres nem podem existir em nome de arquivo.
9. **`init --restart` sobrescreve o estado de outro plano sem aviso.** [V] `PG:336` só olha se o arquivo existe; o estado e os briefs moram na pasta do plano (`PG:335`, `PG:358`).
10. **O orçamento de prosa não aperta as referências.** [V] O teste conta `SKILL.md` (4.644 bytes) mais as referências citadas antes de "After the workflow returns"; DP e ST são citadas depois. Texto novo vai nelas.

## 4. Veredito sobre a estratégia

| Item da estratégia | Veredito | Motivo em uma linha |
|---|---|---|
| Diagnóstico em quatro causas | aceito | [V] as três causas de plugin conferem no código (seção 3); a quarta é conteúdo de plano. |
| CS sem SHA alheio | aceito com mudança | A regra certa é "caminho declarado que nunca foi commitado é erro" (fecha o `.gitignore` e poupa arquivo apagado em commit anterior); ver E156. |
| Campo `foreign:true` na saída do CS | rejeitado | Ninguém o lê sem editar o CO, e ele encosta a linha do lote no limite de cópia; o relatório (E159) deriva o mesmo dado do git. |
| `file-placeholder` no PTL | aceito com mudança | Só em `files.*` (o que é commitado), não em `writes`; e o código entra em `NEW_RULES` do PG (achado 3). |
| Resumo dos briefs em arquivo lateral, conferido no `read` | aceito | É a única forma compatível com o achado 4; estado antigo sem o arquivo não é conferido. |
| `amend-brief --origin session\|person\|delegate` | mudado | O caminho comum vira automático: o `apply` anexa ao brief o texto de `answer` (achado 5). Sobra um comando só para aceitar edição feita por fora. |
| Parâmetro `--origin` | rejeitado | Autodeclaração que o código não confere; o título passa a ser fixo e neutro, gerado pelo código, e a palavra "dono" não aparece em nenhum caso. |
| Tabela status × `answer` em DP e ST | aceito | Informação que faltava ao modelo (2 execuções em `error`); custo de texto fora do orçamento de prosa. |
| `progress.mjs report` | aceito, rebaixado a Should | Só imprime (não grava arquivo); depende de a sessão repassar, o que código não garante. |
| Recusar pasta de plano com outros planos | mudado | Basta recusar `--restart` sobre estado de outro plano (achado 9); pasta com vários planos sem estado é legítima. |
| Mover o plano na adoção | rejeitado | A adoção no mesmo caminho é comportamento decidido e elogiado na semana; nenhum dano medido. |
| Modo do `embed.mjs` que retira comentários | aceito com guarda | Achado 7; erro quando a linha retirada está dentro de template literal. |
| Mover comentários próprios do CO para notas | adiado | 1.243 caracteres; só se um card medido não couber. |
| Revisão final roteada por dono | aceito com mudança | Precisa do evento com lista na PS (achado 6); dono = passo `pass` de maior número que lista o arquivo. |
| Corretor "no mínimo sonnet" | rejeitado | Um caso, e o corretor haiku não falhou por capacidade: os achados estavam fora dos arquivos dele. |
| Revisor final recebe achados anteriores | rejeitado | Sem caso em que isso mudaria o resultado; as rodadas 2 e 3 repetiram achados porque nada podia corrigi-los. Muda prompt de revisor sem medição. |
| "Corretor `BLOCKED` para sem nova revisão" | rejeitado | Nos dados o `BLOCKED` já parou a execução (3ª tentativa); sem caso de desperdício. |
| Ressalvas e achados menores visíveis | aceito com mudança | A ressalva tem de aparecer onde decide: na parada `authorize` do passo dependente, não no prompt do revisor final. |
| Revisão prévia reprova na 1ª rodada | aceito | Entre as duas rodadas da mesma execução ninguém pode mudar o brief; a 2ª só pode repetir ou virar por ruído. |
| Autorização única no início (E164 da estratégia) | mudado, decisão do dono | Amostra de um dono; autoriza efeito sobre código que ainda não existe. Fica só a revisão prévia antecipada; ver decisão 8c. |
| `rerun` herda a autorização (O4) | rejeitado | Nesta semana a sessão respondeu às paradas sozinha; herdar deixaria um efeito externo repetir sem a pessoa. |
| Emendar o roadmap aberto com a onda 1 | aceito, reduzido | Entram só E156 a E158 (o que aprova errado ou muda efeito externo); ver seção 7. |
| Otimizações mecânicas fora | aceito | Teto de 4 a 10 min por semana contra risco na ordem do estado. |
| Texto novo sobre stdin, heredoc e comandos simples | aceito (fora) | Sem dano medido; o E148 já muda a forma. |

Também faltou à estratégia: a saída para a pessoa quando o E156 passa a falhar (mensagem com o caminho e o que fazer), e a retomada de estados antigos em cada mudança da PS.

## 5. Entregáveis, por prioridade

Regras para todos:

- Branch de entrega a partir da branch de release; sem mudança de versão em branch de entrega.
- Rodar só o arquivo de teste do entregável; nunca a suíte inteira no WSL e no Windows ao mesmo tempo (porta 48731).
- Toda edição no CO informa no commit o tamanho LF antes e depois. Depois de editar `PT/lib/`, rodar `embed.mjs` e conferir os 5 alvos.
- Nenhum critério executável lê ou escreve pasta de roadmap.
- Os comandos de verificação imprimem saída. O par `grep -c ... && node --test --test-name-pattern ...` existe porque `node --test` sai 0 quando nenhum teste casa com o padrão.

### Fase A: integridade sem tocar o CO nem `PT/lib/`

### E156. O commit de um passo nunca registra o SHA de um commit que não tem os arquivos dele (Must)

- **Problema.** `CS:106` decide por `git status --porcelain` com `--literal-pathspecs` (`CS:101`); sem nada sujo e sem commit do passo, `CS:117` devolve `HEAD`. `CO:1647` aceita. Evidência: seção 2 (falso verde) e achado 1, nas duas variantes.
- **Mudança.** No ramo "nada sujo e sem commit do passo": para cada caminho declarado, se não está rastreado (`git ls-files -- <caminho>` vazio) e nunca apareceu no histórico (`git log -1 --format=%H -- <caminho>` vazio), falhar com `{ok:false, stage:"files", error}`; o erro nomeia o caminho e diz a saída (o arquivo tem outro nome, está ignorado ou não foi escrito: criar ou commitar no caminho declarado e relançar; nome com marcador pede corrigir o plano e `init --restart`). Com todos os caminhos conhecidos do git, devolver o SHA do último commit que os tocou (`git log -1 --format=%H -- <arquivos>`), não `HEAD`; forma da saída inalterada (`subject:null`, `committed:false`). Vale para o modo de um passo e para o lote. Uma linha em DP sobre esse erro.
- **Arquivos.** CS, FT, DP.
- **Teste que falha primeiro.** `E156: a declared path that was never committed is an error, not HEAD` (caminho com marcador e arquivo real de outro nome); `E156: a declared file that is ignored is an error`; `E156: clean tracked files give the last commit that touched them`; `E156: a file deleted by an earlier commit is not an error`; `E156: the batch stops at the step whose path was never committed`.
- **Critérios de aceite.**
  1. `grep -c 'E156' plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs && node --test --test-name-pattern 'E156' plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs` sai 0 (hoje imprime 0 e sai 1).
  2. Regressão (já verde hoje): `node --test --test-name-pattern 'E72|E127' plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs` sai 0, incluídos os dois `E72 AC2`.
  3. O comando do critério de sucesso 3 sai 0.
- **Tamanho** P. **Risco** médio: uma execução em andamento cujo plano declara caminho inexistente passa a parar em `error` até a pessoa agir (é o comportamento desejado; a mensagem tem de bastar). **Execução** T1. **Revisão** T2. **Depende de** nada.

### E157. Marcador ou curinga em `files` é recusado no check do plano (Must)

- **Problema.** `PTL:86-103` aceita qualquer texto como caminho; o commit usa nomes literais, então `<AAAAMMDD>` ou `*` nunca casam (achados 1 e 8).
- **Mudança.** PTL `check`: erro `file-placeholder` quando um caminho de `files.create`, `files.modify` ou `files.test` contém `<`, `>`, `*` ou `?`; a mensagem manda usar nome fixo (a data vai no conteúdo) e lembra que o nome é literal. `writes` fica como está. No PG, acrescentar `file-placeholder` a `NEW_RULES` (`PG:137`), para que um estado antigo receba a pergunta com a saída certa em vez de `plan-changed`. Uma frase em `PT/agents/plan-author.md` não é necessária: o autor já roda o check.
- **Arquivos.** PTL, `PT/scripts/plan-tool.test.mjs`, PG, PGT.
- **Teste que falha primeiro.** `E157: plan-tool check rejects a placeholder or a glob in files`; `E157: brackets, parentheses and $ in a file name are accepted`; `E157: an old state whose plan has a placeholder gets the new-rule question, not plan-changed`.
- **Critérios de aceite.**
  1. `grep -c 'E157' plugins/productivity-tools/scripts/plan-tool.test.mjs && node --test --test-name-pattern 'E157' plugins/productivity-tools/scripts/plan-tool.test.mjs` sai 0.
  2. `grep -c 'E157' plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs && node --test --test-name-pattern 'E157' plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs` sai 0.
  3. `grep -c 'file-placeholder' plugins/productivity-tools/skills/plan-coordinator/scripts/progress.mjs` imprime 1 ou mais (hoje 0, exit 1).
  4. Regressão (já verde hoje): `node plugins/productivity-tools/scripts/plan-tool.mjs check plugins/productivity-tools/scripts/fixtures/plan-tool/plan.md --spec plugins/productivity-tools/scripts/fixtures/spec-tool/spec.md` imprime "0 errors" e sai 0.
- **Tamanho** P. **Risco** baixo (achado 8: 0 de 496 tarefas afetadas). **Execução** T1. **Revisão** T1. **Depende de** E147 se for integrado na mesma branch do roadmap aberto (mesmo arquivo PTL).

### E158. A resposta chega ao brief por código, e brief mudado por fora não executa sem nova revisão (Must)

- **Problema.** (a) O texto de `answer --value value` vai para `s.note` (`PS:679`); `preLaunchPrompt` (`CO:1525-1531`) não lê a nota e `implPrompt` só a lê com `attempts > 1` (`CO:1494`): num passo externo o texto não chega a ninguém, e a mesma parada se repetiu em 3 execuções. (b) Sem canal, a sessão anexou texto aos briefs à mão, 4 vezes, como "Nota do dono". (c) A autorização é `plan:T<n>@<resumo do plano>` (`CO:1853`); o brief não entra no resumo e nada emite `card-changed` (`PS:620-630`): mudar o brief muda o efeito externo sem nova revisão nem autorização. (d) DP:31 e ST:52 listam `done`, `no`, `rerun`, `value` juntos, mas `stopped` aceita `done|no|rerun` (`PS:637-671`) e `skip-manual` aceita `done|no|value` (`PS:672-689`): 2 execuções em `error`.
- **Mudança.** Tudo no PG e nas referências.
  1. `init` grava `briefs/digests.json` com o sha256 (sobre o texto em LF) de cada brief.
  2. `apply` (lote e evento único): depois de aplicar com sucesso um `answer` de valor `value` ou `rerun` que traz `text`, anexa o texto ao brief do passo sob um título fixo gerado pelo código (data, "texto recebido em answers", aviso de que a origem não é conferida), sem as palavras "dono", "owner" ou "person", e atualiza o resumo. O `progress.json` gravado continua exatamente o que a PS calcula (achado 4).
  3. `read` e `next`: com `digests.json` presente, se o brief de um passo que não está `pass` nem `skip` difere do resumo, devolvem a pergunta no campo que o CO já trata (`planAsk`, `CO:1699`), nomeando os passos e o comando do item 4. Sem `digests.json` (estado da 2.15.2), nada é conferido.
  4. Comando novo `progress.mjs brief <progress.json> --step <n> --accept`: grava o resumo novo e, se o passo é externo e está `pending` ou `skip-manual`, aplica `card-changed` (revisão prévia e autorização refeitas).
  5. DP e ST: tabela "Step status | `answer` values" com as duas linhas acima, a frase de que o texto da resposta é anexado ao brief pelo código, e a proibição de editar `briefs/` à mão com o que acontece se editar.
- **Arquivos.** PG, PGT, DP, ST.
- **Teste que falha primeiro.** `E158: the text of an answer is appended to the brief under a fixed heading`; `E158: a brief changed outside the CLI makes read ask before anything runs`; `E158: brief --accept voids the review and the authorization of an external step`; `E158: a 2.15.2 state without digests.json reads as before`; `E158: the state written by apply equals the one the library computes`.
- **Critérios de aceite.**
  1. `grep -c 'E158' plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs && node --test --test-name-pattern 'E158' plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs` sai 0.
  2. `grep -c 'Step status' plugins/productivity-tools/skills/plan-coordinator/references/delegation-protocol.md` imprime 1 ou mais (hoje 0, exit 1).
  3. Regressão (já verde hoje): `node --test plugins/productivity-tools/skills/plan-coordinator/scripts/prose-budget.test.mjs plugins/productivity-tools/skills/plan-coordinator/workflow/slices.test.mjs` sai 0.
  4. O comando do critério de sucesso 3 sai 0.
- **Tamanho** M. **Risco** médio: parada nova no início da execução (falso positivo se um editor regravar o brief; a saída é um comando); a ordem "aplicar, anexar, gravar" precisa ser definida na spec para que uma recusa não deixe texto anexado. **Risco residual** (dizer ao dono): o item de autorização continua o mesmo texto depois de o brief mudar, e o código não prova quem respondeu. **Spec** T2 (toca autorização de efeito externo). **Execução** T1. **Revisão** T2. **Depende de** E157 (mesmo arquivo PG).

### E159. Relatório final gerado pelo código (Should)

- **Problema.** O relatório final é escrito pela sessão a partir de `steps` (`CO:1682-1689`, DP:45-47). Nesta semana houve 5 ou mais commits da sessão fora de passos, um deles afrouxando um critério de aceite, e nada obriga a mostrá-los [R no conteúdo]. `show` não imprime as entradas manuais abertas nem as notas (`PG:379-391`).
- **Mudança.** Comando `progress.mjs report <progress.json>` que só imprime: por passo, status, tentativas, SHA e se o assunto do commit é do passo; os commits de `base..HEAD` cujo assunto não começa por `<id do plano> T<n>:`; os briefs que receberam texto ou aceite (E158), com data; as entradas manuais abertas, inteiras; as notas que trazem ressalva (E163, quando existir). DP, seção "Final report": rodar o comando e repassar a saída inteira.
- **Arquivos.** PG, PGT, DP.
- **Teste que falha primeiro.** `E159: report lists a commit in base..HEAD that belongs to no step`; `E159: report marks a step whose sha has another subject`; `E159: report prints the open manual entries in full`.
- **Critérios de aceite.**
  1. `grep -c 'E159' plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs && node --test --test-name-pattern 'E159' plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs` sai 0.
  2. `grep -c 'progress.mjs report' plugins/productivity-tools/skills/plan-coordinator/references/delegation-protocol.md` imprime 1 ou mais (hoje 0, exit 1).
- **Tamanho** M. **Risco** baixo (só leitura). **Execução** T1. **Revisão** T1. **Depende de** E158 (PG e o arquivo lateral).

### E160. `init --restart` não sobrescreve o estado de outro plano (Should)

- **Problema.** Achado 9: numa pasta com vários planos, `init <outro plano> --restart` apaga o estado e os briefs do plano anterior. Risco latente; nenhum dano medido.
- **Mudança.** `init`: se o `progress.json` existente registra outro `plan.path`, recusar com `state-other-plan` mesmo com `--restart`, dizendo de quem é o estado e que cada plano precisa de pasta própria; a mensagem de `state-exists` passa a nomear o plano dono. ST: o código novo na lista de recusas.
- **Arquivos.** PG, PGT, ST.
- **Teste que falha primeiro.** `E160: init --restart refuses to replace the state of another plan`; `E160: init --restart of the same plan still rebuilds the state`.
- **Critérios de aceite.** `grep -c 'E160' plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs && node --test --test-name-pattern 'E160' plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs` sai 0.
- **Tamanho** P. **Risco** baixo. **Execução** T1. **Revisão** T1. **Depende de** E159 (mesmo arquivo PG).

### Fase B: o CO, depois de abrir folga (fora do roadmap aberto)

### E161. Blocos embutidos do CO sem linhas de comentário (Must, abre a fase)

- **Problema.** CO tem 90.392 de 95.000 caracteres; folga de 4.608 para mudanças estimadas em 2.000 a 3.500. Achado 7.
- **Mudança.** `PT/scripts/embed.mjs`: atributo opcional `comments="strip"` no marcador `<embed>`, que retira do corpo as linhas que são só comentário (`^\s*//`); erro, sem gravar, quando a linha retirada está dentro de um template literal aberto. Aplicar aos três marcadores do CO e a nenhum outro alvo. Atualizar os números em `.claude/rules/workflows-and-lib.md`. O orçamento de 95.000 e o teto de 120.000 não mudam.
- **Arquivos.** `PT/scripts/embed.mjs`, CO (regenerado), `PT/skills/plan-coordinator/workflow/size.test.mjs`, `.claude/rules/workflows-and-lib.md`.
- **Teste que falha primeiro.** `E161: comments="strip" drops whole-line comments and keeps code and trailing comments`; `E161: a comment-looking line inside a template literal is an error`; `E161: without the attribute the embed is byte for byte the source`.
- **Critérios de aceite.**
  1. `grep -c 'E161' plugins/productivity-tools/skills/plan-coordinator/workflow/size.test.mjs && node --test plugins/productivity-tools/skills/plan-coordinator/workflow/size.test.mjs` sai 0 (inclui "embedded functions behave like the ones in lib/").
  2. `node -e "const s=require('fs').readFileSync('plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js','utf8').replace(/\r\n/g,'\n').length;console.log('coordinator.js LF:',s);process.exit(s<=85500?0:1)"` sai 0 (hoje imprime 90392 e sai 1; esperado cerca de 85.100).
  3. Regressão (já verde hoje): o `embed.mjs --check` dos 5 alvos (comando em `.claude/rules/workflows-and-lib.md`) sai 0 sem imprimir `stale`; `node --test plugins/productivity-tools/scripts/copy-budget.test.mjs` sai 0.
- **Tamanho** P. **Risco** médio (o `embed.mjs` serve 5 alvos; os outros 4 não podem mudar um byte). **Execução** T1. **Revisão** T2. **Depende de** a fase B estar liberada (seção 7).

### E162. Cada achado da revisão final vai ao passo que pode corrigi-lo, ou a execução para na primeira rodada (Must)

- **Problema.** `owningStep` (`CO:1281-1289`) devolve o menor número entre os passos que listam qualquer arquivo citado, e esse passo recebe todos os achados (`CO:1807-1810`), mas só pode editar os próprios arquivos (`CO:1474`). Em `wf_cc1c8ba5`: três revisões finais opus, correções em T2, T3 e T3, parada em `BLOCKED`; dos 4 achados, um exigia repetir um efeito externo, um era o commit ausente (E156) e dois estavam em arquivo de outro passo. A sessão corrigiu por fora, sem revisão por tarefa.
- **Mudança.** PS: `final-gate --value defects` aceita `steps` (lista de passos `pass` não externos): cada um volta como falha, a onda recua para a menor, `rounds` soma 1; `step` continua aceito. CO: dono de um achado = o passo `pass` de maior número que lista o arquivo; agrupar por dono e entregar a cada um só os seus achados. Se algum achado não tem arquivo, não tem dono ou o dono é externo, não despachar correção nenhuma: parar com `ask` já na rodada em que aparece, com os achados agrupados ("T<n>: ...", "sem dono: ..."). O limite de 3 rodadas fica. ST: a linha do evento.
- **Arquivos.** PS, CO (regenerado e editado), FT, PGT, ST.
- **Teste que falha primeiro.** `E162: findings in files of two steps go back to each step with only its own findings`; `E162: a finding that no step owns stops at once and dispatches no fix`; `E162: a finding owned by an external step stops at once`; `E162: final-gate defects with steps reopens each step and counts one round`; `E162: the single-step event and a 2.15.2 state keep working`.
- **Critérios de aceite.**
  1. `grep -c 'E162' plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs && node --test --test-name-pattern 'E162' plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs` sai 0.
  2. `grep -c 'E162' plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs && node --test --test-name-pattern 'E162' plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs` sai 0.
  3. Regressão: `node --test plugins/productivity-tools/skills/plan-coordinator/workflow/size.test.mjs` e `node --test --test-name-pattern 'budget of 95000' plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs` saem 0.
- **Ganho esperado na semana medida.** Duas revisões finais a menos (cerca de US$ 3,4 e 15 min) e a parada cerca de 30 min mais cedo. A espera pela pessoa para repetir o efeito externo não some. Um caso só.
- **Tamanho** M (cerca de 900 caracteres no CO). **Risco** médio (laço principal; passos reabertos em ondas diferentes). **Execução** T1 em duas tarefas (PS com PGT; CO com FT). **Revisão** T2. **Depende de** E161.

### E163. Ressalvas e achados menores chegam a quem decide (Should)

- **Problema.** `reportEvent` (`CO:1251-1256`) guarda só o `summary` de um `DONE_WITH_CONCERNS`. Um passo avisou que as consultas de aceite nunca tinham rodado no sistema real; o passo externo seguinte foi autorizado sem esse aviso e falhou na primeira execução. Achados `minor` e `pelo-plano` da revisão final são filtrados (`CO:1265-1272`) e `summaryOf` (`CO:1682-1689`) não os devolve [R no conteúdo dos achados menores].
- **Mudança.** CO: a nota do passo passa a levar `CONCERNS: <texto>` dentro do limite atual de 400 caracteres; a parada `authorize` (`CO:1849-1858`) lista, por item, as ressalvas das dependências diretas; o retorno `done` leva `notes` com as ressalvas por passo e os achados não bloqueantes da última revisão final (até 1.200 caracteres). PG `report` (E159) imprime as notas com ressalva. Nenhum prompt de revisor muda.
- **Arquivos.** CO, FT, PG, PGT.
- **Teste que falha primeiro.** `E163: the concerns of a DONE_WITH_CONCERNS step are kept in its note`; `E163: the authorize stop shows the concerns of the dependencies`; `E163: done returns the non-blocking findings of the final review`.
- **Critérios de aceite.** `grep -c 'E163' plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs && node --test --test-name-pattern 'E163' plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs` sai 0; `node --test plugins/productivity-tools/skills/plan-coordinator/workflow/size.test.mjs` sai 0.
- **Tamanho** P a M (cerca de 350 caracteres no CO). **Risco** baixo. Evidência de 1 a 2 casos; vale por integridade. **Execução** T1. **Revisão** T2. **Depende de** E162 (CO e FT) e E159 (parte do `report`).

### E164. Miudezas do estado: uma rodada de revisão prévia e valores aceitos à vista (Could)

- **Problema.** (a) `prelaunch-review` só retém o passo na 2ª reprovação (`PS:569`); entre as duas, na mesma execução, nada muda o brief: 2 rodadas opus repetidas (US$ 0,51). (b) A recusa de `answer` não diz os valores aceitos (`PS:670`, `PS:688`) e a parada `ask` (`CO:1821`) não os lista.
- **Mudança.** PS: reter na 1ª reprovação; mensagens de recusa com "aceitos: ...". CO: cada entrada `manual` da parada `ask` ganha `accepts` conforme o status do passo. ST e DP: ajustar "2 defect rounds hold it".
- **Arquivos.** PS, CO, PGT, FT, ST.
- **Teste que falha primeiro.** `E164: the first pre-launch review with defects holds the step`; `E164: a state left with one defect round by 2.15.2 holds at the next one`; `E164: a refused answer names the accepted values`; `E164: an ask stop lists the accepted answer values of each step`.
- **Critérios de aceite.** `grep -c 'E164' plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs && node --test plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs` sai 0 (o arquivo inteiro: testes antigos de duas rodadas são reescritos); `grep -c 'E164' plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs && node --test --test-name-pattern 'E164' plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs` sai 0.
- **Tamanho** P. **Risco** baixo a médio (muda o ciclo de vida do passo externo). **Execução** T1. **Revisão** T2. **Depende de** E163 (CO, PS).

### Fase C: menos idas à pessoa (depende da decisão 8c)

### E165. Revisão prévia de todos os passos externos na primeira execução (Could)

- **Problema.** `nextAction` só pede a revisão prévia de um passo externo quando ele fica pronto na onda corrente (`PS:170-173`). Os defeitos de brief de T6 e T8 apareceram em execuções diferentes (`wf_79e99132` e `wf_9d706fd9`, 4h40 depois), cada um numa parada própria.
- **Mudança.** PS: com a execução em andamento, pedir primeiro a revisão prévia de todo passo externo `pending` ainda não revisado, de qualquer onda. O passo reprovado fica retido (como hoje), o resto do plano segue, e as perguntas saem juntas na primeira parada. A autorização não muda: continua pedida quando o passo fica pronto. CO: uma frase no `preLaunchPrompt` dizendo que arquivos produzidos por passos anteriores podem ainda não existir.
- **Arquivos.** PS, CO, PGT, FT.
- **Teste que falha primeiro.** `E165: external steps of later waves are pre-reviewed before the first launch`; `E165: a later-wave step held by the early review does not stop the earlier waves`; `E165: authorization is still asked only when the step is ready`.
- **Critérios de aceite.** `grep -c 'E165' plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs && node --test --test-name-pattern 'E165' plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs` sai 0; o mesmo par sobre `plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs` sai 0.
- **Tamanho** P a M. **Risco** médio: o revisor pode reprovar um brief por depender de arquivo que um passo anterior ainda vai criar [S]; a mudança é uma condição, reversível. Amostra fina. **Execução** T1. **Revisão** T2. **Depende de** E164 e da decisão 8c.

### E166. O autor do plano sabe o que a revisão prévia vai exigir (Could)

- **Problema.** As duas paradas por defeito de brief pediam o que o `preLaunchPrompt` exige ("lists the checks that prove the result", `CO:1528`) e que `PT/agents/plan-author.md:49` não diz: uma verificação que era só ensaio; um efeito futuro ou de terceiro posto como tarefa externa [R].
- **Mudança.** Uma frase em `PT/agents/plan-author.md`: a tarefa externa lista em `checks` ao menos um comando que lê o efeito depois de feito (ensaio não conta), e efeito futuro ou de terceiro vai em `needsPerson`. É informação que o autor não tinha, não reforço de regra existente.
- **Arquivos.** `PT/agents/plan-author.md`, `PT/scripts/agent-contracts.test.mjs`.
- **Teste que falha primeiro.** `E166: plan-author says an external task proves its effect after it is done`.
- **Critérios de aceite.** `grep -c 'E166' plugins/productivity-tools/scripts/agent-contracts.test.mjs && node --test --test-name-pattern 'E166' plugins/productivity-tools/scripts/agent-contracts.test.mjs` sai 0; `node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools` sai 0 com 0 WARN.
- **Tamanho** P. **Risco** baixo. **Execução** T1. **Revisão** T1. **Depende de** E148 do roadmap aberto (mesmo arquivo e mesmo teste de contrato).

## 6. Ordem segura

| Cadeia | Ordem | Arquivo comum |
|---|---|---|
| CS | E156 | `commit-step.mjs` (só ele) |
| PTL | E144 → E147 → E157 | `plan-tool.mjs` (os dois primeiros são do roadmap aberto) |
| PG | E157 → E158 → E159 → E160 → E163 | `progress.mjs`, `progress.test.mjs` |
| DP e ST | E156 → E158 → E159 → E160 → E162 → E164 | as duas referências |
| FT | E156 → E162 → E163 → E164 → E165 | `flow.test.mjs` do coordenador |
| CO e PS | E161 → E162 → E163 → E164 → E165 | `coordinator.js`, `lib/progress-state.mjs` |
| Agentes | E148 → E166 | `plan-author.md`, `agent-contracts.test.mjs` |

Sequência recomendada: fase A = E156 e E157 em paralelo, depois E158, E159, E160; fase B = E161, E162, E163, E164, um por vez, medindo o CO depois de cada merge; fase C = E165 e E166. A fase B é serial por construção (um arquivo).

## 7. Relação com o roadmap aberto (E143 a E155, não executado)

- O roadmap aberto trata do `roadmap-release`, das ferramentas dos autores e do rastreador; da semana medida só encostam E144, E148 e E151. A DEC-006 dele proíbe editar o CO e subir teto, e dois cards (linhas 139 e 313 da estratégia dele) têm critério que compara o CO com a tag 2.15.2.
- A fase A deste plano respeita tudo isso por construção (critério de sucesso 3). As fases B e C não: editam o CO e a PS.

**Recomendação.** Emendar o roadmap aberto só com **E156, E157 e E158**, como Must da primeira fase dele ("nenhuma entrega passa com falso verde"), pelo `roadmap-tracker` (fonte nova e revisão da estratégia, com aprovação do dono). Todo o resto (E159 a E166) forma o roadmap seguinte, criado pelo `roadmap-planner` a partir deste plano, com branch de release aberta da `main` **depois** da publicação do roadmap aberto.

Motivos: (1) são os três que impedem aprovar errado ou mudar efeito externo sem autorização, no fluxo que o dono usa hoje; (2) cabem nas restrições já decididas, sem revogar a DEC-006 nem reescrever critério; (3) uma publicação só fecha os dois falsos verdes (E143 no release, E156 no coordenador), em vez de dois ciclos de portões, volta e G8; (4) o roadmap aberto ainda não começou, que é o momento mais barato de emendar. Custo: 3 cards a mais (2 P e 1 M) e a entrada do E157 na cadeia do PTL.

Alternativas: tudo no roadmap aberto (rejeitada: exige revogar a DEC-006 e reescrever dois critérios); tudo num roadmap novo depois do aberto (aceitável se o dono não quiser mexer no aberto; o falso verde do commit fica publicado por mais um ciclo); roadmap novo antes do aberto (rejeitada: atrasa correções já planejadas e as cadeias de PTL e agentes ficariam invertidas).

Em qualquer opção, as fases B e C nunca integram em `release/pos-2.15.2`.

## 8. Decisões do dono

- **8a. Onde entra a fase A.** (i) E156 a E158 no roadmap aberto, o resto no seguinte; (ii) tudo no roadmap seguinte; (iii) roadmap novo antes do aberto. **Recomendação: (i)**, pelos motivos da seção 7.
- **8b. Folga do CO.** (i) E161 e orçamento de 95.000 mantido; (ii) subir o orçamento para cerca de 105.000; (iii) os dois. **Recomendação: (i)**; (ii) só por decisão nova se um card medido não couber. O teto de 120.000 não entra em discussão.
- **8c. Autorização dos efeitos externos.** (i) como hoje, por passo quando fica pronto, mais a revisão prévia antecipada (E165); (ii) uma parada única no início para todos os passos externos; (iii) nada muda. **Recomendação: (i)**. A (ii) reduziria 3 esperas a 1 nesta semana, mas autoriza um efeito antes de existir o código que ele vai rodar, e a amostra é de um dono e uma entrega; reabrir depois de 2 ou 3 entregas reais.
- **8d. Repetição de passo externo (`rerun`).** (i) nova autorização a cada repetição, como hoje; (ii) a repetição com o mesmo brief herda a autorização. **Recomendação: (i)**: nesta semana a sessão respondeu às paradas sem a pessoa, e (ii) deixaria um efeito externo repetir sem ela.
- **8e. Quem responde às paradas `ask`.** O plugin manda perguntar à pessoa; o código não prova quem respondeu. (i) o texto do plugin continua "a pessoa", e o E158 garante que nenhum texto é rotulado como do dono e que o relatório (E159) mostra toda resposta gravada; (ii) o plugin passa a prever resposta da sessão ou de um delegado. **Recomendação: (i)**. Delegar é regra do projeto de quem usa, não do plugin; o risco residual (a sessão responder sozinha) é aceito e fica visível no relatório.
- **8f. Portão de revisão por passo para tarefa de raciocínio 2.** (i) mudar `lib/routing.mjs` agora; (ii) observar no relatório quais passos sem revisão tiveram achado final e decidir depois de 2 ou 3 execuções; (iii) não mudar. **Recomendação: (ii)**: um plano de amostra, e a mudança afeta também o `release-specplan`.
- **8g. `file-placeholder`: erro ou aviso (E157).** **Recomendação: erro** (0 de 496 tarefas existentes afetadas; o aviso não teria evitado o falso verde).
- **8h. Versão.** Ver seção 10.

## 9. Fora deste plano, de propósito

- Rejeitados na seção 4: `--origin`, campo `foreign`, mover o plano na adoção, corretor no mínimo sonnet, achados anteriores no prompt do revisor final, herança de autorização, parada única de autorização (até a decisão 8c).
- Otimizações mecânicas (leitura em uma fase, estado enxuto em arquivo lateral, unir apply e commit, sobrepor portão e onda): 4 a 10 min por semana; reabrir se o tempo mecânico passar de 15% de uma entrega inteira.
- Rebaixar revisores ou trocar o modelo dos autores: sem medição, e a regra do dono proíbe.
- Mais texto sobre stdin, heredoc e comandos simples no implementer: 45 de 64 comandos sem `< /dev/null` e nenhum travamento [R]; o E148 já muda a forma.
- Custo da sessão principal (45% do total): contexto longo; o plugin só contribui pelo número de relançamentos, que E158 e E162 reduzem.
- Prender o item de autorização ao resumo do brief (exigiria o `read` assinado levar os resumos e mudar `externalHold`): o E158 cobre o caso por outra via; reabrir se o acompanhamento mostrar brief aceito sem nova autorização.
- Limite de 600 caracteres no texto da parada: o `report` (E159) imprime o texto guardado.
- Caminho direto de um desenho em prosa de outro plugin para `plan/1`, agentes do workflow utilizáveis fora dele, agente de decisão distribuído no plugin: escolhas de fluxo de quem usa, com 1 a 4 casos na semana.
- CLI do rastreador além do que o roadmap aberto já tem (E149 a E151): o relato de marcador quebrado que o checador não acusou [R] precisa de reprodução antes de virar card.
- Nenhuma medição paga; nenhum teto sobe.

## 10. Política de versão e publicação

- A versão sobe só na publicação, nos dois lugares (`PT/.claude-plugin/plugin.json` e a tabela do `README.md` da raiz) e na asserção de `PT/skills/roadmap-release/workflow/flow.test.mjs` (`.claude/rules/release.md`).
- Com a decisão 8a (i): E156 a E158 saem na versão do roadmap aberto (2.16.0 recomendada lá, volta 2.16.1). O roadmap seguinte publica **2.17.0** (minor: comando `report`, evento `final-gate` com lista, paradas com campos novos), com volta `volta/productivity-tools-<n>` na próxima patch livre acima da candidata e o conteúdo da versão publicada anterior, conferido por `git diff` contra a tag.
- Com a decisão 8a (ii): tudo sai na 2.17.0, nas mesmas condições.
- Compatibilidade exigida em cada publicação: `progress.json` da 2.15.2 retomável (critério de sucesso 5); a aprovação da revisão final vale só para a mesma versão do plugin, então uma execução em andamento repete a revisão final depois da atualização.
- Portões G2 a G7 no Linux e G8 no Windows, na candidata e na volta; revisão T3 da candidata inteira; push e tag só com autorização do dono em pessoa.
- A nota da versão diz o que muda para quem usa: o commit de um passo pode agora parar com erro que antes passava (E156), planos com marcador em `files` são recusados (E157), e editar `briefs/` à mão gera uma pergunta (E158).
