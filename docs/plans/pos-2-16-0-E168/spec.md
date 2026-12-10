# Spec E168 -- Achados menores da 2.16.0 fechados

## Intenção

As revisões da 2.16.0 deixaram achados menores sem correção, listados em `docs/plans/2026-12-10-seguimentos-2-16-0.md` (SRC-06; DEC-011; REQ-030, REQ-031, REQ-032). Esta entrega decide cada um: corrige com teste nomeado `E168` o que tem custo baixo e ganho claro, recusa com motivo o que não compensa, e termina com o arquivo de seguimentos dizendo, item por item, "corrigido" com o commit ou "recusado" com o motivo.

Nenhum teto de tamanho sobe (DEC-002), nenhuma versão de plugin muda, `coordinator.js` e `lib/` não mudam, `externalEffects` fica vazio e nada é medido com gasto (DEC-006).

## Escopo

Dentro, em três blocos, nesta ordem (o bloco C é o último, para partir do merge do E165, que muda `coordinator.js`, `lib/progress-state.mjs`, o `flow.test.mjs` do plan-coordinator e `progress.test.mjs`):

- **Bloco A, roadmap-release** (`skills/roadmap-release/workflow/roadmap-release.js`, `workflow/release-specplan.js`, `workflow/maintainer-notes.md`, `scripts/preflight.mjs`, `references/config.md`, `plugins/productivity-tools/scripts/plan-tool.mjs` e os testes deles). Primeiro a folga de tamanho (R1), depois as correções.
- **Bloco B, rastreador e trava de gasto** (`skills/roadmap-tracker/scripts/roadmap.mjs`, `roadmap.test.mjs`, `tools/measure/lote-gate.test.mjs`, `.claude/rules/measure.md`, `CLAUDE.md` da raiz).
- **Bloco C, plan-coordinator** (`skills/plan-coordinator/scripts/progress.mjs`, `references/state.md`, `scripts/progress.test.mjs`, `workflow/flow.test.mjs`), depois que o E165 estiver na branch de release e com ela já mesclada nesta branch.
- **Fechamento**: `docs/plans/2026-12-10-seguimentos-2-16-0.md`, uma linha de veredito por achado, depois dos três blocos.

Fora:

- A pasta `docs/plans/roadmap-pos-2-16-0/` e a estratégia `docs/plans/2026-12-10-roadmap-pos-2-16-0.md`: a branch da entrega não as edita.
- A pasta fechada `docs/plans/roadmap-pos-2-15-0/` (R3).
- `coordinator.js`, `lib/`, `plugins/_template/`, `size.test.mjs` (nenhum teto muda), `plugin.json` e o `README.md` da raiz (nenhuma versão muda).
- A cópia de medição `tools/measure/fixtures/**/roadmap-release.js`: fixture, não muda.

O que não fazer:

- Não acrescentar a arquivos de `lib/` expressão regular com aspas, crase, chaves ou `//` (o lexer do embed não lê literais de regex); esta entrega não edita `lib/`.
- Não escrever em docs nem em testes caminho de home, nome de projeto privado ou id de sessão: o repositório é público.
- Não editar `AGENTS.md`: só o `CLAUDE.md`, de que ele é link.
- Não rodar G7, G8 nem medição paga.

## Design

### Veredito por item de SRC-06

| # | Item | Veredito | Onde | Teste `E168` |
|---|---|---|---|---|
| A1 | `roadmap-release.js` perto do número 243.000 | corrigir (R1) | comentários de linha inteira fora dos blocos `<embed>` de `roadmap-release.js` vão para `maintainer-notes.md` | conferência de tamanho no plano; `size.test.mjs` intacto |
| A2 | E144: regra `evidence-roadmap-folder` recusa comando que só cita arquivo da pasta | corrigir (R2) | `plan-tool.mjs:61-67` (`roadmapDataRead`) | `plan-tool.test.mjs` |
| A3 | E145: correção de plano com resposta nula não mede a spec | corrigir | `release-specplan.js:1107` (`if (!fx) return null` antes de `specMeasure`) | `roadmap-release/workflow/flow.test.mjs` |
| A4 | E146: item do log com `<repo>`/`<wt>` não casa com o vivo na retomada | corrigir | `restoreFromLog`, `roadmap-release.js:2086-2092` | `roadmap-release/workflow/flow.test.mjs` |
| A5 | E146: `recordSafe` apaga texto antes de um caminho `pt-evidence` relativo | corrigir | regex `<repo>/<wt>` de `roadmap-release.js:39` | `flow.test.mjs` (função pura) |
| A6 | E146: recusa de `trackerCli` mal configurado grava o caminho | corrigir (R4) | `roadmap-release.js:2386` | `flow.test.mjs` |
| A7 | E152: `references/config.md` não descreve a recusa em prosa | corrigir | seção Gates de `roadmap-release/references/config.md:35-44` | `workflow/docs.test.mjs` |
| A8 | E152: nome de sistema colado a pontuação passa | corrigir | `proseEnvironment`, `preflight.mjs:128-144` | `preflight.test.mjs` |
| A9 | E153: prompt que relê o log não pede o `id` | corrigir | `readPersistedLog`, `roadmap-release.js:2084`, e `S_RESUMELOG`, `roadmap-release.js:1541` | `flow.test.mjs` |
| A10 | E153: `pendingOverlaps` mantém como principal item que nunca virou pendência | corrigir (R5) | `pendingOverlaps`, `roadmap-release.js:795-810` | `flow.test.mjs` |
| A11 | E154: sem aviso quando um merge é ignorado e o card não está no alvo | corrigir | `discoverRoadmap`, `preflight.mjs:832` | `preflight.test.mjs` |
| A12 | mensagem "a DEC of origin user" | corrigir (R6) | `OWNER_DEC`, `roadmap-release.js:1959` | `flow.test.mjs` (reescreve o auxiliar de `flow.test.mjs:4835-4840`) |
| A13 | relatório não explica `<trackerCli>` | corrigir | item (3) do prompt do relatório, `roadmap-release.js:3026` | `flow.test.mjs` |
| A14 | `roadmap-pos-2-15-0/release.config.json` com prosa no G8 | recusar (R3) | - | - |
| C1 | E156: falta teste do corte de caminho em 120 caracteres | corrigir | teste novo junto dos de E156, `plan-coordinator/workflow/flow.test.mjs:983-1050`; `PATH_CAP` em `commit-step.mjs:21` e `:111` | `plan-coordinator/workflow/flow.test.mjs` |
| C2 | E158: filtro do próprio passo em `appendAnswers` desnecessário | recusar (R7) | - | - |
| C3 | E158: resumo antigo só barra o lançamento seguinte | recusar (R8) | - | - |
| C4 | E158: saída `apply <estado> release --step <n>` para `external-not-voidable` não documentada | corrigir | mensagem de `progress.mjs:708` e `references/state.md:79` | `progress.test.mjs` |
| C5 | E158: falha ao anexar a resposta ao brief e a execução segue | corrigir (R9) | `progress.mjs:773-774`, `references/state.md:79` | `progress.test.mjs` |
| T1 | E149: `--environment` longo esconde frase proibida do log | corrigir | comando `release`, `roadmap.mjs:1750-1769` | `roadmap.test.mjs` |
| T2 | E151: falta teste de link de arquivo no caminho esperado | corrigir | teste ao lado de `lote-gate.test.mjs:1034`; código em `lote-gate.mjs:353-355` | `tools/measure/lote-gate.test.mjs` |
| T3 | E151: `measure.md` não diz de qual checkout rodar `lote-gate.mjs` | corrigir | item Spend guard, `.claude/rules/measure.md:15` | - (texto) |
| T4 | E151: pasta recém-gerada pelo planejador com linha de origem do dono | recusar (R10) | - | - |
| T5 | exceção da DEC-013 de roadmap-pos-2-15-2 fora do `CLAUDE.md` | corrigir | `CLAUDE.md:53` | - (texto) |

### Critério 1 (testes `E168` dos achados que mudam código)

Cada linha "corrigir" com teste acima ganha ao menos um teste cujo nome começa por `E168` e cita o item (por exemplo `E168 A5: ...`), que falha antes da correção e passa depois, exceto os de A1 e C1, que fixam comportamento já correto (regressão). Detalhe das correções:

- **A1 (R1).** Os comentários de linha inteira fora dos três blocos `// <embed ...>` ... `// </embed>` de `roadmap-release.js` (cerca de 54 linhas, perto de 4.700 caracteres, medidos nesta árvore) vão para `maintainer-notes.md`, com o texto original sob o nome da função ou constante que precediam, como a seção existente de ARGS e RETURN (`maintainer-notes.md:1-40`). Ficam no arquivo: as linhas `// <pure>`/`// </pure>`, os marcadores `<embed>` e `Gerado de`, as linhas 20-22 do cabeçalho e qualquer comentário que um teste leia. É o primeiro passo do bloco A, para que as correções seguintes caibam. Orçamento: `roadmap-release.js` termina em até 240.000 caracteres LF (começa em 242.141).
- **A2 (R2).** `roadmapDataRead` (`plan-tool.mjs:61-67`) passa a ignorar os pedaços de um segmento de comando (separado por `&&`, `||`, `;`, `|` fora de aspas) que começa por `git diff`, `git log` ou `git status`, e só quando a saída do segmento não vai para um pipe (`|`) e ele não tem `-p`, `--patch`, `--no-index`, `$(` nem crase: assim ele só compara histórico, sem ler o conteúdo do arquivo, e passa na branch da entrega. Os outros segmentos desses três comandos, `git show <ref>:<pasta>/state.md`, `cat`, `grep` e o resto seguem recusados; os testes de E144 (`plan-tool.test.mjs:660-690`) não mudam.
- **A3.** Em `release-specplan.js:1107`, quando a correção do plano devolve nulo, a spec é medida como em `:1110-1112` antes de devolver nulo: blob mudado preenche `specMoved` e a entrega para com `decisao` e o comando de restauração (`:1123-1128`); não medida preenche `specUnread`.
- **A4.** `restoreFromLog` compara itens do log e vivos na forma gravada: `recSafe` (`roadmap-release.js:1719`) é aplicado aos dois lados só para calcular a chave de `missingHuman`, de `acceptedRisks` e de `externalRun`; o texto do item vivo não muda.
- **A5.** No primeiro `replace` de `recordSafe` (`roadmap-release.js:39`), os segmentos entre `<repo>`/`<wt>` e `pt-evidence` deixam de aceitar espaço em branco, de modo que uma frase com um caminho anterior e depois um caminho `.../pt-evidence/x` relativo perde só o caminho; um caminho com espaço continua marcado por `<repo>`, sem vazar a raiz.
- **A6 (R4).** A mensagem de `roadmap-release.js:2386` deixa de interpolar `A.trackerCli`; diz só que o caminho passado como `trackerCli` não termina em `skills/roadmap-tracker/scripts/roadmap.mjs`.
- **A7.** A seção Gates de `config.md` ganha uma frase: `cmd` leva só o comando; uma palavra inteira fora de aspas que nomeia um sistema (`windows`, `macos`, `linux`), sozinha ou colada a pontuação, é erro do preflight; o ambiente vai na célula Environment da tabela de portões. O teste lê o arquivo e procura a frase.
- **A8.** `proseEnvironment` compara a palavra sem pontuação de borda (abre parêntese no início; fecha parêntese, vírgula, ponto, dois-pontos, ponto e vírgula, exclamação e interrogação no fim). Barra não é pontuação de borda: `linux/amd64` e `tools/gate/linux-run.mjs` seguem aceitos (teste `E152 quoted`, `preflight.test.mjs:166`, intacto).
- **A9.** O prompt de `readPersistedLog` pede, em `humanInputs`, também `id` quando o item tem id `H<n>`; `S_RESUMELOG` ganha `id: STR` nesses itens. `missingHuman` com `specIds` (`roadmap-release.js:792-794`) já usa o id quando ele é da spec.
- **A10 (R5).** `pendingOverlaps` deixa de fora os itens com `blocking === true`, que nunca viram pendência (`recordExtra`, `roadmap-release.js:2427`, e o registro de `:2204`); o principal (`keep`) passa a ser sempre um item gravado como pendência.
- **A11.** Em `discoverRoadmap`, quando `!onTarget && merge.ignored` (`preflight.mjs:832`), além do texto em `onTargetEvidence`, entra uma linha na lista `warnings` (`preflight.mjs:783`) com o id do card, o SHA ignorado e o motivo.
- **A12 (R6).** `OWNER_DEC` troca "a DEC of origin user" por texto que manda gravar a origem com `--origin` dizendo que o dono decidiu em pessoa, com data e palavras. O auxiliar `assertOwnerStep` (`flow.test.mjs:4835-4840`) troca a expressão `/a DEC of origin user/` pela nova; os dois testes E78 que o usam estão em `removedTests`.
- **A13.** O item (3) do prompt do relatório (`roadmap-release.js:3026`) diz que `<trackerCli>` nos comandos de `pendingOverlaps` é o caminho do `roadmap.mjs` do plugin instalado, o mesmo passado em `trackerCli`.
- **C1.** Teste com caminho declarado de mais de 120 caracteres sem rastro: a mensagem traz os primeiros 120 e não o 121º.
- **C4.** A recusa `external-not-voidable` (`progress.mjs:708`) acrescenta a saída: devolver o passo a `pending` com `progress.mjs apply <progress.json> release --step <n>` e aceitar o brief de novo; `references/state.md` diz o mesmo junto do código.
- **C5 (R9).** No caminho `apply --events` (`progress.mjs:773-774`), uma falha de `appendAnswers` devolve a resposta assinada com `ok: false` e o código novo `answer-not-appended`, com a mensagem; o `coordinator.js` já para com `failWith` em `ok !== true` (`coordinator.js:1380-1382`), sem mudar. O estado continua gravado e o resumo do brief continua apagado (`progress.mjs:155-164`), então o próximo `read` pergunta. O código entra na lista de `references/state.md:79`. O caminho de evento único (`progress.mjs:804-805`) fica como está: quem o roda é a pessoa, que lê a mensagem.
- **T1.** O comando `release` chama `refuseBanned` sobre `--environment` e `--package-state` inteiros (`roadmap.mjs:1750-1751`), antes de `fitWhat` cortar o texto do log.
- **T2.** Teste ao lado de `lote-gate.test.mjs:1034`: um `decisions.md` que é link de arquivo no caminho esperado é recusado. Onde o sistema não deixa criar o link (Windows sem privilégio), o teste se marca como pulado.

### Critério 2 (arquivo de seguimentos)

No fechamento, `docs/plans/2026-12-10-seguimentos-2-16-0.md` passa a ter uma linha por achado (os itens com vários achados, como E146, E151, E153 e E158, viram uma linha por achado), cada uma terminando em "corrigido em `<sha curto>`" (o commit da branch da entrega que traz a correção) ou "recusado: <motivo>" (o resumo da regra correspondente desta spec). O cabeçalho ganha uma linha dizendo que o E168 fechou a lista. O dono confere.

### Critério 3 (lint e testes de tamanho)

`lint-plugin.mjs` sem WARN nem FAIL e `size.test.mjs` mais o `flow.test.mjs` do plan-coordinator verdes. A folga do R1 mantém `roadmap-release.js` abaixo do teto de 255.000 (`size.test.mjs:27`); `release-specplan.js` ganha poucas dezenas de caracteres (teto 120.000); `coordinator.js` não muda.

## Deixado para o plano

- A ordem fina das tarefas dentro de cada bloco e a medida de `roadmap-release.js` depois de cada uma.
- Quais comentários um teste lê (a suíte inteira decide; um comentário lido fica).
- O texto exato das mensagens novas (A6, A7, A11, A12, A13, C4, C5) e de cada motivo de recusa no arquivo de seguimentos.
- O merge da branch de release (com o E165) antes do bloco C e a conferência de que `coordinator.js` e `lib/` não diferem dela.

```json data
{
  "schema": "spec/1",
  "id": "E168",
  "title": "Achados menores da 2.16.0 fechados",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dados os achados de SRC-06 que mudam código, quando os testes do plugin rodam, então há testes com E168 no nome e eles passam. {verify: test; evidence: grep -rq \"E168\" plugins/productivity-tools --include=\"*.test.mjs\" && node --test --test-name-pattern \"E168\" \"plugins/productivity-tools/**/*.test.mjs\"}"
    },
    {
      "id": "AC2",
      "text": "Dado cada item de SRC-06, quando o card fecha, então o arquivo diz se foi corrigido, com o commit, ou recusado, com o motivo. {verify: human; evidence: o dono confere docs/plans/2026-12-10-seguimentos-2-16-0.md}"
    },
    {
      "id": "AC3",
      "text": "Dado o plugin alterado, quando o lint e os testes de tamanho rodam, então continuam verdes (regressão, verde hoje). {verify: test; evidence: node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools | grep \" 0 WARN, 0 FAIL\" && node --test plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Como fechar a folga de tamanho de roadmap-release.js, que está a menos de mil caracteres do número 243.000, se as correções do bloco A o fazem crescer?",
      "decision": "Mover para maintainer-notes.md os comentários de linha inteira fora dos blocos embed (cerca de 4.700 caracteres), como primeiro passo do bloco A; o arquivo termina em até 240.000 caracteres LF; size.test.mjs e o teto de 255.000 não mudam.",
      "basis": "É o mesmo recurso já usado neste arquivo (maintainer-notes.md, seção ARGS e RETURN) e no coordinator.js pelo E161 (DEC-002); não toca lógica nem os blocos gerados de lib/.",
      "alternative": "Mover funções de roadmap-release.js para release-specplan.js, ou só registrar que 243.000 era critério do roadmap anterior.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Como evitar que evidence-roadmap-folder recuse um comando que só cita um arquivo de dados da pasta do roadmap?",
      "decision": "Ignorar os pedaços de um segmento que começa por git diff, git log ou git status só quando a saída dele não vai para um pipe e ele não tem -p, --patch, --no-index, $( nem crase; todo outro comando que nomeia state.md, log.md ou decisions.md da pasta segue recusado.",
      "basis": "Sem essas formas, o comando compara histórico e passa na branch que não edita a pasta; com elas, ele pode ler o conteúdo do arquivo, que é a falha que a regra de E144 barra. A regra continua erro, como quis a DEC-002 de roadmap-pos-2-15-2, e os testes de E144 não mudam.",
      "alternative": "Transformar a regra em aviso, ou recusar o item e deixar o autor reescrever a evidência.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Corrigir a prosa do comando do G8 em docs/plans/roadmap-pos-2-15-0/release.config.json?",
      "decision": "Recusado: a pasta é de um roadmap fechado e publicado, nenhuma execução futura lê esse arquivo, e o erro do preflight é o comportamento pretendido pelo E152 se alguém o rodar ali.",
      "basis": "A spec do E152 já deixou esse arquivo fora; editar a pasta de outro roadmap a partir desta entrega reescreve um registro histórico sem ganho para quem usa o plugin.",
      "alternative": "Tirar a prosa do cmd do G8 no arquivo antigo.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Como impedir que a recusa de trackerCli mal configurado grave o caminho dele no registro?",
      "decision": "Tirar o valor de A.trackerCli da mensagem de roadmap-release.js:2386; ela diz só o sufixo esperado.",
      "basis": "O caminho do plugin instalado fica fora de REPO e WT, então recordSafe não o marca; sem o valor, nada vaza e a mensagem fica menor.",
      "alternative": "Acrescentar a raiz do plugin às raízes de recordSafe.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Qual item pendingOverlaps deve manter como principal quando um item do grupo nunca virou pendência?",
      "decision": "Itens com blocking true ficam fora dos grupos; o principal é sempre um item gravado como pendência.",
      "basis": "Só os itens não bloqueantes e não executados viram pendência (roadmap-release.js:2204 e :2427); um comando drop-pending sobre o outro apagaria a única pendência real.",
      "alternative": "Manter os grupos e só reordenar para pôr um item gravado primeiro.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "Que texto substitui a DEC of origin user na mensagem que pede a decisão do dono?",
      "decision": "Mandar gravar a DEC com --origin dizendo que o dono decidiu em pessoa, com a data e as palavras dele, e reescrever o auxiliar assertOwnerStep dos testes E78.",
      "basis": "Desde o E151 a CLI grava a origem informada e o lote-gate recusa origem user; a mensagem antiga manda usar uma origem que não serve.",
      "alternative": "Manter o texto e só explicar user no relatório.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R7",
      "question": "Tirar de appendAnswers o filtro que exclui o próprio passo respondido?",
      "decision": "Recusado: o filtro não muda o resultado hoje e só depende de a resposta limpar revisão e autorização em lib/progress-state.mjs, que o E165 está mudando agora.",
      "basis": "Tirá-lo não traz ganho para quem usa o plugin; mantê-lo explícito protege contra uma mudança nesse invariante.",
      "alternative": "Tirar o filtro com um teste de regressão.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R8",
      "question": "Mudar o caso em que um resumo antigo de brief só barra o lançamento seguinte?",
      "decision": "Recusado: é o comportamento escrito pelo E158 (progress.mjs:145-147); o resumo antigo faz o próximo read perguntar antes de qualquer lançamento, o único momento em que o texto do brief importa.",
      "basis": "Barrar antes, no próprio apply, pediria outra parada à pessoa sem evitar nenhum lançamento a mais.",
      "alternative": "Recusar o apply quando o resumo fica antigo.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R9",
      "question": "Como fazer a execução em curso parar quando a resposta não chega ao brief?",
      "decision": "Em apply --events, a falha de appendAnswers vira resposta assinada ok false com o código answer-not-appended; o coordinator.js já para em ok diferente de true, sem mudar.",
      "basis": "Corrige só em progress.mjs, fora dos arquivos do E165 e sem gastar folga do coordinator.js (DEC-002); o estado gravado e o resumo apagado já fazem o próximo read perguntar.",
      "alternative": "Ensinar o coordinator.js a ler a mensagem de falha do anexo.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R10",
      "question": "Impedir que uma pasta de roadmap recém-gerada pelo planejador traga uma linha com origem do dono?",
      "decision": "Recusado: o lote-gate só lê pastas citadas na tabela BATCHES do código, e uma entrada nova pede commit com teste e decisão do dono com SHA e teto; o caso que sobra exige saber quem digitou a linha, o que nenhuma conferência de arquivo sabe.",
      "basis": "As linhas legítimas do dono são escritas à mão (DEC-013 de roadmap-pos-2-15-2); uma regra no checador recusaria também essas.",
      "alternative": "Uma regra do checador que recusa origem dono em pasta nova.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R11",
      "question": "Em que ordem e onde ficam as peças do plan-coordinator, que dividem arquivos com o E165?",
      "decision": "Bloco C por último, depois de o E165 estar na branch de release, com release/pos-2.16.0 mesclada (merge, não rebase) nesta branch; os testes ficam em progress.test.mjs e no flow.test.mjs do plan-coordinator, ao lado dos de E156 e E158.",
      "basis": "Pedido do dono no ownerNote e risco do card; o merge mantém os SHAs que o arquivo de seguimentos cita; nenhuma peça do bloco C muda coordinator.js nem lib/.",
      "alternative": "Rebasear a branch sobre o E165, o que troca os SHAs dos blocos A e B, ou criar um arquivo de teste novo só para o E168.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": [
    {
      "id": "H1",
      "kind": "acceptance",
      "what": "O dono confere docs/plans/2026-12-10-seguimentos-2-16-0.md: cada achado diz corrigido com o commit ou recusado com o motivo.",
      "why": "AC2 é verificado por pessoa.",
      "blocking": false,
      "workaround": "As correções entram na branch de release; a conferência fecha o card."
    }
  ],
  "externalEffects": [],
  "removedTests": [
    {
      "file": "plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
      "name": "E78 AC1: approve-ruling tells to record the refusal through the roadmap-tracker",
      "why": "Reescrito: o auxiliar assertOwnerStep que ele usa deixa de exigir 'a DEC of origin user' e passa a exigir o texto novo de OWNER_DEC (R6).",
      "gate": "G1"
    },
    {
      "file": "plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
      "name": "E78 AC2: human-input tells to record a decision through the roadmap-tracker",
      "why": "Reescrito: o auxiliar assertOwnerStep que ele usa deixa de exigir 'a DEC of origin user' e passa a exigir o texto novo de OWNER_DEC (R6).",
      "gate": "G1"
    }
  ],
  "edgeCases": [
    {
      "id": "C1",
      "input": "Evidência 'git show main:docs/plans/roadmap-x/state.md | grep y', 'git diff main -- docs/plans/roadmap-x/state.md && cat docs/plans/roadmap-x/log.md', 'git log -p -- docs/plans/roadmap-x/state.md | grep x', 'git diff --no-index /dev/null docs/plans/roadmap-x/state.md' ou 'git log $(cat docs/plans/roadmap-x/log.md)'.",
      "expected": "Todas continuam recusadas com evidence-roadmap-folder: no segundo caso só o segmento git diff é ignorado; os três últimos não se enquadram na exceção (pipe ou -p, --no-index, $()."
    },
    {
      "id": "C2",
      "input": "Comando de portão 'docker run --platform linux/amd64 img' e 'npm test (Linux)'.",
      "expected": "O primeiro é aceito; o segundo é erro com a palavra Linux."
    },
    {
      "id": "C3",
      "input": "Texto '<repo>/docs/a.md e o log em logs/pt-evidence/g.log' passado a recordSafe.",
      "expected": "'<repo>/docs/a.md e o log em ' continua no texto; nada entre <repo> e pt-evidence é apagado."
    },
    {
      "id": "C4",
      "input": "decisions.md como link de arquivo num sistema que não deixa criar o link.",
      "expected": "O teste T2 se marca como pulado, sem falhar a suíte."
    }
  ]
}
```
