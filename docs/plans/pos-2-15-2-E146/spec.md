# Spec E146 -- Registros commitados sem o caminho da pasta pessoal

## Intenção

Os registros que o `roadmap-release` commita (o `reviews.md` de cada entrega e o motivo gravado pelo rastreador quando a entrega para) recebem hoje caminhos absolutos do repositório e das worktrees e citam logs de portão que o CLEANUP apaga. O repositório é público (REQ-005; SRC-01 W9 e W10). Esta entrega troca os dois prefixos por `<repo>` e `<wt>` nos dados que vão para os registros e cita cada log de portão por `sha256` e caminho relativo ao git-dir (REQ-035), sem mover arquivo nenhum, sem subir teto (REQ-027) e sem tocar o `coordinator.js` (REQ-034, DEC-006).

## Escopo

Dentro:

- Uma função pura nova na seção `// <pure>` de `plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js` (marcadores em `roadmap-release.js:24` e `:1332`) que devolve uma cópia de um valor (texto, lista ou objeto) com os caminhos de `pt-evidence` reduzidos ao trecho relativo ao git-dir e os prefixos do repositório e da raiz de worktrees trocados por `<repo>` e `<wt>`.
- Uma função pura que monta a lista `gateLogs` (`{ gate, sha256, path }`) a partir da medição dos portões.
- Uso das duas nos prompts que escrevem o `reviews.md` e no motivo do status bloqueado.
- Testes nomeados `E146` em `plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs`.

Fora:

- `plugins/productivity-tools/lib/` (nenhum arquivo muda; em particular `lib/progress-state.mjs`, que E156 e E157 exigem igual à tag `productivity-tools--v2.15.2`) e `release-specplan.js`.
- `plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js`.
- Mover os arquivos de `pt-evidence` antes do CLEANUP (fora do plano de propósito, seção 7 do plano de origem).
- Os textos ao operador (`op(...)`, relatório final da execução, prompts de correção que precisam ler o log pelo caminho absoluto): não são commitados e continuam com caminhos absolutos.
- A conferência do critério 2 do plano de origem (`git grep` nos `reviews.md` da próxima execução real): já é pendência do executor no `state.md` do roadmap.

Não fazer: não subir nenhum teto de `size.test.mjs`; não editar a pasta do roadmap; não mudar `resultTxt` (`roadmap-release.js:629`), que os prompts de correção usam para ler o log; não alterar textos fixados em `tools/measure/arms/` (o prompt do registro de revisões não está fixado lá).

## Design

**AC1 (nenhum prefixo no prompt de registro).** O prompt do registro é montado em `persistReviews` (`roadmap-release.js:2009-2022`): a linha `:2016` serializa `reviews`, `acceptedRisks`, `concerns`, `gates`, `tasks`, `humanInputs`, `failure`, `externalRun` e `recordCuts` com `JSON.stringify`. A troca é feita no objeto, antes da serialização (o `JSON.stringify` dobra as barras invertidas de caminhos do Windows, e uma troca no texto serializado não casaria com elas). A função pura nova, por exemplo `recordSafe(value, roots)`, percorre o valor e, em cada texto: (1) troca qualquer trecho absoluto terminado em `/pt-evidence/` por `pt-evidence/`; (2) troca o prefixo mais longo primeiro entre `WT` (`roadmap-release.js:1561`) e `REPO` (`roadmap-release.js:1666`), porque a raiz de worktrees padrão é `<repo>-wt` e começa com o texto do repositório; (3) só troca o prefixo quando ele é seguido de `/`, `\`, fim do texto ou caractere que não é de caminho, para não cortar `/x/proj2` com a raiz `/x/proj`; (4) aceita as duas formas de barra e, com letra de unidade, compara sem distinguir maiúsculas, como já faz `isOwnWorktree` (`roadmap-release.js:658-662`). Os campos de cada item mantêm o nome; só os textos mudam. As mesmas chamadas valem para os outros dois prompts que escrevem o `reviews.md`: `persistMergeRisks` (`roadmap-release.js:2085`, lista `fresh`) e `persistMergeEffects` (`roadmap-release.js:2097`, lista `ran`). O prompt de `persistReviews` ganha uma frase curta: os caminhos dos dados usam `<repo>` e `<wt>` e os logs de portão vêm por `sha256` e caminho relativo ao git-dir em `gateLogs`; manter assim e nunca escrever caminho absoluto no arquivo. O motivo do status bloqueado (`roadmap-release.js:2896`, texto com `r.worktree` e `r.error`), que o rastreador grava na pasta do roadmap commitada, passa pela mesma função; o `op(...)` ao operador (`roadmap-release.js:2890-2893`) não. O cabeçalho de localização (`Cs()`, `roadmap-release.js:1994`, e `INTWT` nas linhas `:2085` e `:2097`) continua com o caminho real, porque o agente precisa dele para trabalhar (R2). O teste `E146: the review-log prompt never contains the repo or worktree root` em `flow.test.mjs` roda `exec` (`fixtures/flow-exec.mjs:276`, opção `args`) com `repo` e `wtRoot` absolutos distintos dos valores padrão da fixture (`/r` e `/wt`, curtos demais para uma busca de substring), injeta por `over` um implementador que devolve `concerns` com os dois prefixos, e afirma que o trecho do prompt `E1:review-log` depois de `Data: ` não contém nenhum dos dois e contém `<repo>` e `<wt>`. Um teste pequeno da função pura, também com `E146` no nome, cobre a ordem do prefixo mais longo, a fronteira e o caminho do Windows.

**AC2 (testes de divisão e de tamanho).** Nada muda em `lib/` nem em `release-specplan.js` (R1), então a lista `SHARED` de `split.test.mjs` e os alvos de `embed.mjs` ficam como estão; `split.test.mjs` e `size.test.mjs` rodam sem edição.

**AC3 (log de portão por sha256 e caminho relativo ao git-dir).** O `capture.mjs` grava a saída em `<git-dir>/pt-evidence/<task>/` (`plugins/productivity-tools/scripts/capture.mjs:2`, git-dir obtido em `:154`) e devolve `path` e `sha256` da saída padrão (`capture.mjs:1057-1059`). `gateFromCapture` (`roadmap-release.js:325-340`) guarda hoje só `r.log = o.path` (`:331`); passa a guardar também `r.logSha = o.sha256` quando é texto (campo novo e aditivo: `validMeasure` em `:381-384` e `gateCoherent` em `:376-380` não olham esse campo). Uma função pura, por exemplo `gateLogRefs(defs, m)`, devolve um item `{ gate, sha256, path }` por portão medido com log, com `path` relativo ao git-dir (`pt-evidence/<task>/<arquivo>`, R3); portão sem captura, `ran: false` ou sem `log` fica fora. Em `branchGates`, logo depois de `out.gates = g.summary` (`roadmap-release.js:2717`), grava-se `out.gateLogs = gateLogRefs(GATES, g.m)` (lista vazia quando `g.m` é nulo). `persistReviews` inclui `gateLogs` nos dados, e o texto `out.gates` (montado por `gateSummary`, `roadmap-release.js:630-633`, com `, log <caminho absoluto>`) passa por `recordSafe`, que reduz o caminho a `pt-evidence/...`. O teste `E146 sha256` faz a medição dos portões devolver linhas de captura com `path` absoluto sob a raiz de worktrees (`.../pt-evidence/<task>/<arquivo>`) e `sha256` em hex, e afirma que o prompt `E1:review-log` traz `gateLogs` com esse `sha256` e o caminho começando em `pt-evidence/`, sem o prefixo absoluto.

**AC4 (coordinator.js igual à tag 2.15.2).** Nenhuma tarefa toca `plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js`; o comando do critério compara com `productivity-tools--v2.15.2`.

**AC5 (tamanho do roadmap-release.js).** O arquivo mede hoje 238.028 caracteres em LF (medido nesta spec, depois do E143). As duas funções, o campo `logSha`, a frase do prompt e as chamadas cabem em menos de 2.000 caracteres, longe do limite de 243.000 do critério e do teto 255.000 de `size.test.mjs:27`. Nenhum teto sobe.

## Deixado para o plano

- O nome final das duas funções e a forma exata da frase acrescentada ao prompt.
- Que nomes de portão da fixture `GATES` (`fixtures/flow-exec.mjs`) o teste `E146 sha256` usa e como a resposta de medição é injetada por `over` (linhas de captura prontas, que `withCapture` não reescreve).
- Medir e informar no commit o tamanho LF antes e depois de cada edição do `roadmap-release.js`.

```json data
{
  "schema": "spec/1",
  "id": "E146",
  "title": "Registros commitados sem o caminho da pasta pessoal",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dado um registro de revisões com caminhos do repositório e das worktrees, quando o workflow monta o prompt de registro, então nenhum dos dois prefixos aparece. {verify: test; evidence: grep -c 'E146' plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs && node --test --test-name-pattern 'E146' plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dado o código partilhado ou os workflows alterados, quando os testes de divisão e de tamanho rodam, então continuam verdes. {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/split.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs}"
    },
    {
      "id": "AC3",
      "text": "Dado um registro de portões, quando o workflow o escreve, então cita cada log por sha256 e caminho relativo ao git-dir (teste nomeado E146 sha256). {verify: test; evidence: grep -c 'E146 sha256' plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs && node --test --test-name-pattern 'E146 sha256' plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    },
    {
      "id": "AC4",
      "text": "Dada a entrega, quando se compara o coordinator.js com a tag da 2.15.2, então não mudou. {verify: test; evidence: node -e \"const o=require('child_process').execFileSync('git',['diff','--name-only','productivity-tools--v2.15.2','--','plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js']).toString();console.log(o?o:'coordinator.js sem mudanca');process.exit(o?1:0)\"}"
    },
    {
      "id": "AC5",
      "text": "Dado o roadmap-release.js depois desta entrega, quando se mede o tamanho em LF, então continua em até 243.000, com a folga de 12.000 pedida (SRC-01). {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs && node -e \"const s=require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js','utf8').split(String.fromCharCode(13)).join('');console.log(s.length);process.exit(s.length>243000?1:0)\"}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "As funções novas vão para o roadmap-release.js ou para lib/release-shared.mjs?",
      "decision": "Ficam na seção // <pure> do roadmap-release.js; lib/ não muda.",
      "basis": "O risco do card diz que levar a função para lib muda também o release-specplan.js; E156 e E157 pedem lib/progress-state.mjs igual à tag, e sem lib não há embed nem alteração da lista SHARED de split.test.mjs.",
      "alternative": "Pôr a função em lib/release-shared.mjs e embuti-la nos dois workflows com embed.mjs.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "O AC1 exige que o prompt inteiro fique sem os prefixos, inclusive a linha que diz ao agente em que worktree trabalhar?",
      "decision": "Não: a troca vale para os dados que o agente transcreve (tudo depois de 'Data: ' e as listas dos prompts de risco e efeito do merge); o cabeçalho de localização (Cs() e INTWT) mantém o caminho real, e o prompt manda não escrever caminho absoluto no arquivo.",
      "basis": "Sem o caminho real o agente não acha a worktree onde grava e commita o reviews.md; o defeito W9 vem da transcrição fiel dos dados, e o plano de origem pede a troca 'nos dados (gates, concerns, reviews)'.",
      "alternative": "Tirar o caminho também do cabeçalho e fazer o agente descobrir a worktree pela branch com git worktree list.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Relativo a qual git-dir é o caminho do log citado?",
      "decision": "Ao git-dir da worktree onde a captura rodou, isto é, o trecho a partir de pt-evidence/ (pt-evidence/<task>/<arquivo>).",
      "basis": "É onde capture.mjs grava (capture.mjs:2 e :154, git rev-parse --absolute-git-dir); o prefixo .git/worktrees/<nome> repetiria o nome local da worktree sem ajudar a achar um arquivo que o CLEANUP apaga, e o sha256 identifica o conteúdo.",
      "alternative": "Caminho relativo ao git-dir comum (worktrees/<nome>/pt-evidence/...).",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Além do reviews.md, que textos commitados passam pela troca?",
      "decision": "Também todo texto livre que o rastreador grava na pasta do roadmap: o motivo do status bloqueado (roadmap-release.js:2896), as decisões e pendências de recordStatus (:1927) e as da etapa de documentação (:2148-2155: riscos aceitos, pedidos humanos e rulings não gravados), trocados antes do corte das células; os textos ao operador e o relatório final da execução, que não são commitados, continuam com caminho absoluto.",
      "basis": "REQ-005 vale para todo registro commitado; esse motivo leva r.worktree para a pasta do roadmap, e as decisões e pendências levam texto dos agentes para o state.md; o operador precisa do caminho absoluto para agir.",
      "alternative": "Limitar a troca aos prompts do reviews.md.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Como trocar dois prefixos quando um começa com o texto do outro?",
      "decision": "Trocar primeiro o prefixo mais longo, só em fronteira de caminho, com as duas formas de barra e sem distinguir maiúsculas quando há letra de unidade.",
      "basis": "A raiz de worktrees padrão é <repo>-wt (roadmap-release.js:1360), que começa com o texto do repositório; isOwnWorktree (roadmap-release.js:658-662) já normaliza barras e letra de unidade assim.",
      "alternative": "Trocar sempre o repositório primeiro, sem conferir fronteira.",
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
      "input": "Raiz de worktrees igual ao repositório seguido de -wt (o prefixo do repositório é início do prefixo das worktrees).",
      "expected": "Um caminho dentro das worktrees vira <wt>/..., nunca <repo>-wt/..."
    },
    {
      "id": "C2",
      "input": "Um texto com um caminho irmão que começa com o texto do repositório, como <repo>2/arquivo.",
      "expected": "O texto não é alterado nesse ponto, porque o prefixo não termina em fronteira de caminho."
    },
    {
      "id": "C3",
      "input": "Caminhos do Windows com barra invertida e letra de unidade em maiúscula ou minúscula.",
      "expected": "São trocados do mesmo modo, antes da serialização em JSON."
    },
    {
      "id": "C4",
      "input": "Portão com ran false, sem linha de captura válida ou sem path.",
      "expected": "Não entra em gateLogs; o resumo dos portões continua dizendo que não foi medido."
    },
    {
      "id": "C5",
      "input": "Medição nula (g.m nulo) numa rodada de portões.",
      "expected": "gateLogs fica como lista vazia e o registro é escrito sem erro."
    }
  ]
}
```
