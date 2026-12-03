# Spec E86 -- Retomada sem retrabalho: baseline nomeado e nota que não apaga o reuso

## Intenção

Três paradas evitáveis da retomada saem do caminho (REQ-024, REQ-025, REQ-045): o baseline mostrado ao agente passa a trazer, por gate, os nomes das falhas e o caminho do log da captura; uma nota da entrega que declara alcance só de executor deixa a spec e o plano commitados serem reaproveitados sem regenerar; e o baseline usado pela execução fica gravado pelo `run-record.mjs` fora do histórico, de modo que a leitura seguinte (`run-record.mjs baseline`) o devolve sem depender de um novo `run-record approve` commitado. Tudo dentro do teto de 450 caracteres LF da DEC-041 no `roadmap-release.js` (REQ-062, DEC-005), com a lógica nova de gravação e leitura do baseline no `run-record.mjs` (DEC-041, DEC-023) e a lacuna do par agy registrada no README do plugin (REQ-101, DEC-004).

## Escopo

Dentro:

- `plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js`: campo `log` no resultado de gate capturado, texto do resultado com o caminho do log, prefixo de alcance da nota nos dois pontos de reuso, payload do prep montado do baseline vigente e duas linhas "Run first" que gravam o prep.
- `plugins/productivity-tools/scripts/run-record.mjs`: subcomando `prep` e leitura desse registro em `baseline`.
- Testes: `gates.test.mjs`, `flow.test.mjs` (pasta `workflow/`) e `plugins/productivity-tools/scripts/run-record.test.mjs`; ajustar asserções existentes que mudem de texto, sem apagar teste.
- Documentação: a linha de `notes` em `plugins/productivity-tools/skills/roadmap-release/references/operator.md:68` ganha o prefixo; a seção Open gaps de `plugins/productivity-tools/README.md:85` ganha a lacuna agy.

Fora:

- Nenhum porte ao `roadmap-release-agy.py` nem execução do CLI agy (DEC-004); só a linha de lacuna no README.
- A mensagem do stop `preflight:red-baseline` ao operador (`roadmap-release.js:2110`) continua listando só os gates: o critério fala do que é mostrado ao agente, e o teto da DEC-041 não cobre as duas coisas (ver R6).
- Nada sai do `.js` nem vai para lib embutida (DEC-023, DEC-042); `coordinator.js` não muda.
- As pendências do executor listadas em `state.md` (revisões do E73, E80 e E100) ficam fora.

O que não fazer:

- Não mudar a semântica de `outPath` e `outSha`, que alimentam `test-extract.mjs removed` (`roadmap-release.js:3221`) e o teste E36 (`gates.test.mjs:432`).
- Não gravar o prep em arquivo dentro de worktree (sujaria o `git status` que o preflight confere) nem em commit novo.
- Não relaxar a conferência do baseline lido: o que o `run-record.mjs` devolve continua passando por `recordedBaseline` e `validMeasure` (`roadmap-release.js:1165`, `:252`).
- Não citar caminho de perfil de usuário nem nome de outro projeto nos arquivos tocados (repositório público).

## Design

Medida de partida: `roadmap-release.js` tem 280.534 caracteres LF em `952fdd4` (base deste worktree, branch `e86-paradas`); o teto do card é 450 (DEC-041), logo o arquivo termina com no máximo 280.984, longe da trava de 284.500 (DEC-005). Orçamento por peça: AC1 até 100, AC2 até 90, AC3 até 230, margem de 30. O plano mede o arquivo em LF ao fim de cada tarefa que o toca; uma peça que passe do seu orçamento corta texto da própria peça antes de usar a margem, e o total acima de 450 volta ao delegado pela DEC-041.

AC1 (baseline vermelho com nomes e log). O agente vê o baseline pela linha `CURRENT BASELINE OF THE TARGET` do briefing (`roadmap-release.js:627`), montada por `baseTxt` (`:2117`) com `resultTxt` (`:749`). `resultTxt` já imprime `failing [...]` e o `+N cut` quando o gate de testes tem `total`, mas nunca o caminho do log: `gateFromCapture` (`:193`) guarda `outPath` só para gate de testes que não é fallback (`:204`), e um gate `exit` ou um fallback sai sem caminho e, no caso `exit`, sem nomes. Peça: em `gateFromCapture`, o objeto base `r` (`:200`) ganha `log: o.path` quando a linha da captura traz `path` string (toda linha do `capture.mjs` traz, `scripts/capture.mjs:530`), para todo tipo de gate; `resultTxt` acrescenta `, log <caminho>` quando `r.log` existe. Com isso um gate de testes vermelho mostra nomes e log, e um gate `exit` vermelho mostra o log onde estão as falhas. `outPath`/`outSha` não mudam (R2). Como `resultTxt` está no bloco puro, `gateSummary` (`:750`) também passa a mostrar o log, e o teste novo em `gates.test.mjs` usa `gateFromCapture` mais `gateSummary` (exportados por `load-pure.mjs`) para conferir que um baseline vermelho traz os nomes e o caminho; o teste E36 continua valendo sem mudança. O baseline gravado (`prep`) carrega o campo `log` junto, já que é o mesmo objeto.

AC2 (nota só de executor mantém spec e plano). Hoje `reusedAsIs = setup.nativeSpec === true && !noteE` (`roadmap-release.js:2652`) e `reusedPlanAsIs = hasPlanFile && !noteE` (`:2747`): qualquer nota desliga o reuso. A nota declara o alcance por um prefixo no próprio texto: uma nota que começa por `executor:` (sem distinção de maiúsculas, espaços iniciais ignorados) instrui só o executor (R1). Peça: uma constante perto de `noteE` (`:2255`), `execNote`, testa o prefixo; as duas linhas passam a `!noteE || execNote`. `frozen` (`:2748`) fica como está, porque só vale no ramo que reescreve o plano. Sem spec ou plano no branch, a nota segue para o autor como hoje (`R_NOTE`, `:2584`), porque não há o que reaproveitar. A nota continua no briefing de todo agente que recebe `C()` (`:2246`), que é onde o executor a lê. Com spec e plano reaproveitados, `NOTES_READ` não recebe a entrega (`:2893`), e a nota fica no `resumeArgs`, como já acontece com uma nota que não mudou arquivo (teste F2/I-A, `flow.test.mjs:2801`). Teste novo em `flow.test.mjs`: com `nativeSpec` e `nativePlan` verdadeiros e nota `executor: ...`, nenhum rótulo `E1:spec` nem `E1:plan` de autor é chamado e a spec e o plano são carregados; com a mesma nota sem prefixo, o autor da spec roda, como hoje. `references/operator.md:68` documenta o prefixo.

AC3 (prep.baseline acompanha o baseline). Hoje o prep só é gravado por `run-record approve` (`scripts/run-record.mjs:61`, `:72`), chamado por `recAt` (`roadmap-release.js:2551`) com `pre.targetHead` e `pre.baseline`, isto é, o baseline do preflight mesmo depois do refresh pós-merge (`:2393`). Numa retomada em que as revisões de spec e plano são puladas (`skipRev`, `:2565`), o prompt de progresso (`:2935`) não roda `recAt`, e o prep fica velho; a próxima execução mede o baseline de novo. Peças: (a) `run-record.mjs` ganha `prep <repo> <payload>`, que decodifica o payload como `approve` faz (`:65`), confere que traz `targetHead`, `gatesKey` e `baseline`, e grava o JSON em `run-record-prep-<gatesKey>.json` no diretório git comum do repositório (`git -C <repo> rev-parse --path-format=absolute --git-common-dir`), sem commit e sem tocar worktree (R3); payload inválido sai 2 sem gravar. (b) `baseline` (`run-record.mjs:86`) lê primeiro esse arquivo e o imprime quando `targetHead` é o `rev-parse` do alvo e `gatesKey` confere; arquivo ausente, ilegível ou de outro alvo cai na leitura atual dos `run.json` dos branches. (c) No `.js`, uma função `prepNow` monta o prep do baseline vigente: `targetHead: lastGood` (`:2102`, `:2394`), `gatesKey: GATES_KEY` e o `pre.baseline` com `headSha: lastGood` e `gates` tirados de `BASE` (R4); `recAt` passa a usar `prepNow()` no lugar do objeto literal. (d) Uma função `prepRun` monta `node "<run-record.mjs>" prep "<REPO>" '<payload>'` (`REPO` em `:1943`) com a mesma codificação de `recordCmd` (`:1158`); ela entra como "Run first ... (ignore a failure)" no prompt de progresso quando as duas revisões foram puladas (no lugar do ramo `Read-only.`) e no prompt do docs stage (`:2414`), que roda depois do refresh pós-merge (R5). O `.js` não ganha chamada de agente nova. Testes novos em `run-record.test.mjs`: depois de um `approve` com prep do alvo antigo, o alvo avança, `prep` grava o baseline novo, `baseline` devolve o novo, a contagem de commits não muda e o `run.json` do branch continua o antigo; `prep` com payload inválido sai 2; `baseline` com arquivo de outro `gatesKey` volta ao `run.json`. Em `flow.test.mjs`, o prompt de progresso com as revisões puladas traz a linha `prep`.

REQ-101 (lacuna agy). O `roadmap-release-agy.py` tem o par das três peças: o reuso por nota em `roadmap-release-agy.py:2487` e `:2595`, o prep do `approve` em `:1143` e o `resultTxt` chamado pelo `pure` em `:773` (que passa a mostrar o log só quando o resultado tiver `log`, o que a captura do agy, `:669`, não grava). A seção Open gaps de `plugins/productivity-tools/README.md` ganha um item: no agy, a nota com `executor:` ainda desliga o reuso, o prep não é gravado pelo `run-record.mjs prep` nem segue o baseline depois do merge, e o baseline mostrado ao agente não traz o caminho do log (E86, DEC-004).

Gates do card: G10 por `node tools/gate/linux-run.mjs` (DEC-037), G2 (`lint-plugin.mjs plugins/productivity-tools`) e G5 (`embed.mjs --check`), este para confirmar que nenhuma lib embutida mudou.

## Deixado para o plano

- A ordem das tarefas e qual teste de `flow.test.mjs` muda de texto pela troca do ramo `Read-only.` do prompt de progresso.
- O texto exato da linha do README e do parágrafo de `operator.md`.
- A medida LF do `.js` ao fim de cada tarefa e o corte dentro da peça se ela passar do orçamento.

```json data
{
  "schema": "spec/1",
  "id": "E86",
  "title": "Retomada sem retrabalho: baseline nomeado e nota que não apaga o reuso",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dado um baseline vermelho, quando mostrado ao agente, então traz os nomes das falhas e o caminho do log {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/gates.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dada uma nota da entrega que só instrui o executor, quando a retomada carrega spec e plano, então eles são reaproveitados sem regenerar {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    },
    {
      "id": "AC3",
      "text": "Dado um baseline que mudou, quando o run-record é lido, então prep.baseline reflete o novo baseline sem novo approve commitado {verify: test; evidence: node --test plugins/productivity-tools/scripts/run-record.test.mjs}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Como a nota da entrega declara que só instrui o executor e não muda spec nem plano?",
      "decision": "Por um prefixo no texto da nota: começa por 'executor:' (sem distinção de maiúsculas, espaços iniciais ignorados). Com o prefixo, spec e plano existentes no branch são reaproveitados em roadmap-release.js:2652 e :2747; sem ele, o comportamento atual (regenerar) continua.",
      "basis": "Mantém notes como mapa de strings, sem mudar a validação dos args, o resumeArgs nem os textos '<owner answer>' das ações; cabe no orçamento de 90 LF do AC2 dentro do teto da DEC-041; o padrão é regenerar, o lado seguro do risco do card.",
      "alternative": "Um campo novo nos args (por exemplo noteScope: { E86: 'executor' }), que exigiria validação, documentação no SKILL.md, passagem no resumeArgs e mais caracteres no .js.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Onde o resultado de gate guarda o caminho do log para mostrar ao agente?",
      "decision": "Num campo novo 'log' no objeto base de gateFromCapture, preenchido para todo gate capturado; resultTxt imprime ', log <caminho>' quando ele existe. outPath e outSha não mudam.",
      "basis": "outPath/outSha alimentam test-extract removed (roadmap-release.js:3221) e o teste E36 exige que gate exit e fallback não os tenham; um campo à parte dá o log a todos sem mexer nesse contrato.",
      "alternative": "Estender outPath a gates exit e fallback, mudando o contrato de removedFloor e o teste E36.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Onde o run-record grava o prep para que a leitura o veja sem novo approve commitado?",
      "decision": "Num arquivo run-record-prep-<gatesKey>.json no diretório git comum do repositório, gravado pelo subcomando novo 'run-record.mjs prep' e lido primeiro por 'run-record.mjs baseline'; o run.json dos branches continua como segunda fonte.",
      "basis": "Fica fora do histórico e de qualquer worktree (não suja o status que o preflight confere), é compartilhado por todos os worktrees do repositório e põe a lógica no script já chamado pelo .js (DEC-041); o .js continua conferindo o que lê por recordedBaseline e validMeasure.",
      "alternative": "Um blob apontado por uma ref própria (refs/run-record/prep) via hash-object e update-ref; ou um commit de prep no branch, que é o que o REQ-045 quer evitar.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Que baseline o prep grava depois de um merge na mesma execução?",
      "decision": "O vigente: targetHead = lastGood e o pre.baseline com headSha = lastGood e gates de BASE (já refrescado em roadmap-release.js:2393), montado por prepNow; recAt passa a usar o mesmo prepNow.",
      "basis": "Depois do refresh pós-merge, pre.baseline e pre.targetHead ficam velhos, e o prep gravado com eles nunca confere com o alvo novo na leitura seguinte.",
      "alternative": "Manter recAt com pre.baseline e gravar só pelo subcomando prep.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Em que pontos o .js manda gravar o prep, e com que guarda de tamanho?",
      "decision": "Como linha 'Run first ... (ignore a failure)' no prompt de progresso quando as revisões de spec e plano foram puladas (no lugar do ramo Read-only.) e no prompt do docs stage depois do refresh pós-merge; sem guarda de CMD_CAP: um comando cortado falha ao decodificar, não grava nada e a próxima execução mede de novo.",
      "basis": "Reaproveita chamadas de agente que já existem, sem chamada nova, dentro do orçamento de 230 LF do AC3; a falha do comando só devolve o comportamento atual.",
      "alternative": "Uma chamada própria de script-runner depois do preflight e depois de cada merge, com guarda de CMD_CAP como em recordCmd, que custaria mais que o orçamento.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "A mensagem do stop preflight:red-baseline ao operador também passa a trazer nomes e log?",
      "decision": "Não neste card: ela continua listando só os gates vermelhos (roadmap-release.js:2110); o agente vê nomes e log pelo briefing.",
      "basis": "O critério fala do que é mostrado ao agente; a mudança custaria cerca de 35 LF a mais, fora do orçamento por peça dentro do teto de 450 (DEC-041).",
      "alternative": "Imprimir resultTxt de cada gate vermelho na mensagem do stop.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": [],
  "externalEffects": [],
  "edgeCases": [
    {
      "id": "C1",
      "input": "Nota 'Executor: rode o passo X' com spec e plano já commitados no branch.",
      "expected": "O prefixo é reconhecido sem distinção de maiúsculas; spec e plano são reaproveitados e a nota segue no briefing e no resumeArgs."
    },
    {
      "id": "C2",
      "input": "Nota com prefixo 'executor:' numa entrega sem spec no branch.",
      "expected": "O autor da spec roda com a nota, como hoje, porque não há o que reaproveitar."
    },
    {
      "id": "C3",
      "input": "Gate de kind exit vermelho no baseline.",
      "expected": "O texto mostrado ao agente traz o exit e o caminho do log, sem lista de nomes, que gate exit não tem."
    },
    {
      "id": "C4",
      "input": "Arquivo de prep no diretório git comum com outro gatesKey, outro targetHead ou JSON ilegível.",
      "expected": "run-record baseline ignora o arquivo e cai nos run.json dos branches; sem prep que confira, sai 1 e o preflight mede."
    },
    {
      "id": "C5",
      "input": "Comando prep maior que o limite do Git Bash, cortado antes de chegar ao node.",
      "expected": "O decode falha, nada é gravado, a falha é ignorada pelo agente e a próxima execução mede o baseline de novo."
    }
  ]
}
```
