# Spec E164 -- Uma rodada de revisão prévia e valores aceitos à vista

## Intenção

Hoje a revisão prévia de um passo externo só retém o passo na segunda reprovação: `prelaunch-review` em `plugins/productivity-tools/lib/progress-state.mjs:572-587` soma `rounds` e só chama `psHoldStep` quando `s.rounds >= 2` (linha 582). Entre as duas rodadas, na mesma execução, ninguém pode mudar o brief, então a segunda rodada opus só repete a primeira (na semana medida, 2 rodadas repetidas, US$ 0,51; SRC-01, E164). Além disso, a recusa de `answer` não diz quais valores o passo aceita (`progress-state.mjs:683`, `:701`, `:704`) e a parada `ask` do coordenador (`plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js:1783-1784`) devolve as entradas `manual` sem esses valores, o que levou a 2 execuções em `error` por resposta com valor errado (SRC-01, seção 2). Este entregável retém o passo na primeira reprovação, faz a recusa nomear os valores aceitos e põe em cada entrada `manual` da parada `ask` um campo `accepts`. Cumpre REQ-009, REQ-010 e REQ-013 e respeita REQ-005 (DEC-002).

## Escopo

Dentro:

- `plugins/productivity-tools/lib/progress-state.mjs` (PS): o evento `prelaunch-review`, um auxiliar novo `psAccepts`, a checagem de valor do evento `answer` e a mensagem de valor inválido do evento `refuse`.
- `plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js` (CO): o bloco embutido da PS regenerado por `embed.mjs` e uma única linha editada à mão, o caso `ask` (`coordinator.js:1783-1784`).
- `plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs` (PGT): testes `E164: ...` e a reescrita do teste antigo de duas rodadas (declarado em `removedTests`).
- `plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs` (FT): testes `E164: ...`.
- `plugins/productivity-tools/skills/plan-coordinator/references/state.md` (ST) e `references/delegation-protocol.md` (DP): uma frase cada (R7).

Fora:

- A revisão prévia antecipada de passos de outras ondas (E165) e qualquer mudança em `nextAction` (`progress-state.mjs:141-200`).
- `scripts/progress.mjs` (PG), o `report` do E159, os prompts de revisor e `preLaunchPrompt` (`coordinator.js:1485`).
- Os eventos `final-gate`, `review-result`, `hold`, `release` e `unblock`: as mensagens deles não mudam.
- Versão do plugin, `README.md`, a pasta do roadmap e o arquivo de estratégia.

O que não fazer:

- Não gravar `accepts` no `progress.json` nem nas entradas de `state.manual`: o CO confere cada escrita contra a PS embutida (`checkWrite`, SRC-01 achado 4), e o campo vive só na parada devolvida (R4).
- Não mudar `STATE_SCHEMA` (`progress-state.mjs:5`) nem o formato dos passos: um `progress.json` da 2.15.2 tem de continuar retomável sem migração (REQ-013).
- Não pôr em `lib/` expressão regular com aspas, crase, chave ou `//`: o léxico do `embed.mjs` não lê literais de regex. O desenho abaixo não usa regex nenhuma em `lib/`.
- Não editar à mão as linhas 18-760 do CO: são a cópia da PS, regenerada com `node plugins/productivity-tools/scripts/embed.mjs` e conferida com o `--check` dos 5 alvos (`.claude/rules/workflows-and-lib.md:11-13`).
- Não subir o orçamento de 95.000 (`flow.test.mjs:888`) nem o teto de 120.000.

## Desenho

**AC1 (retenção na primeira reprovação, estado da 2.15.2 e recusa com valores aceitos).** Em `progress-state.mjs:579-582`, o ramo `defects` de `prelaunch-review` continua somando `s.rounds += 1` e zerando `preLaunchReview`, e passa a chamar sempre `psHoldStep(state, s, 'prelaunch-failed', ev.text ?? 'revisão prévia do passo ' + s.n + ' com defeitos')`, sem a condição `s.rounds >= 2` (R1). `psHoldStep` (`progress-state.mjs:257-261`) já põe o passo em `skip-manual`, abre a entrada `manual` e marca os dependentes `waiting-manual`; depois disso `nextAction` não pede outra revisão, porque o passo deixou de ser `pending` (`progress-state.mjs:164-173`), e devolve `ask` com a entrada aberta (`progress-state.mjs:192-194`). Um estado da 2.15.2 parado entre as duas rodadas tem o passo externo `pending`, `rounds: 1` e `preLaunchReview: null`: `nextAction` pede `prelaunch-review` de novo e a próxima reprovação retém o passo (com `rounds: 2`), enquanto um `pass` segue para `authorize` como hoje; nenhum campo novo é lido, então nada mais muda na retomada. Os valores aceitos vêm de um auxiliar novo, sem `export`, ao lado de `psRefuse` (`progress-state.mjs:210`): `psAccepts(s)` devolve `['done', 'no', 'rerun']` para passo `stopped` externo, `['done', 'no']` para `stopped` não externo, `['done', 'no', 'value']` para `skip-manual` e `[]` para os demais (R2). No handler `answer` (`progress-state.mjs:645-707`), logo depois de resolver o passo, uma única checagem recusa com `wrong-status` e a mensagem `'valor inválido para passo ' + s.status + ': ' + v + '; aceitos: ' + (lista separada por vírgula, ou 'nenhum')` quando `v` não está em `psAccepts(s)`; com isso saem as quatro recusas espalhadas (`:657`, `:682-684`, `:700-702`, `:703-705`) e os ramos ficam só com as transições (R3). O código de recusa não muda, e nenhum teste de hoje confere o texto dessas mensagens (conferido em todo o plugin). No `refuse` (`progress-state.mjs:614`) a mensagem de valor inválido ganha `'; aceitos: refused, not-named'` (R6). Testes novos em PGT, no estilo do teste `E162: the single-step event and a 2.15.2 state keep working` (`progress.test.mjs:462-487`), com estado literal só com os campos que a 2.15.2 grava: `E164: the first pre-launch review with defects holds the step` (substitui `prelaunch defects twice holds the step as prelaunch-failed`, `progress.test.mjs:633-643`: uma reprovação deixa o passo 5 em `skip-manual`, `rounds` 1, entrada `prelaunch-failed` aberta, passo 6 `waiting-manual`, e `prelaunch-review` seguinte é recusado), `E164: a state left with one defect round by 2.15.2 holds at the next one` (o mesmo estado antigo com `rounds: 1`: `nextAction` pede a revisão, `defects` retém e `pass` leva a `authorize`) e `E164: a refused answer names the accepted values` (cada combinação de status e valor errado devolve `wrong-status` com a lista certa, inclusive `rerun` em `stopped` não externo e `aceitos: nenhum` num passo `pending`, e o `refuse` com valor errado nomeia `refused, not-named`). O critério roda o arquivo inteiro, então os testes antigos que dependem de duas rodadas têm de estar reescritos; o único é o de `progress.test.mjs:633`.

**AC2 (valores aceitos na parada ask).** O caso `ask` do CO (`coordinator.js:1783-1784`) passa a devolver `manual: (act.manual || []).map((m) => ({ ...m, accepts: psAccepts(stepOf(m.step) || {}) }))`, mantendo o `question` montado como hoje. `psAccepts` está ao alcance do CO porque o bloco da PS é embutido com `exports="strip"` no mesmo escopo (`coordinator.js:18`), e `stepOf` é o de `coordinator.js:1319`; o `|| {}` dá `[]` a uma entrada cujo passo não exista, em vez de quebrar. O campo existe só na parada devolvida por `stopWith` (`coordinator.js:1302`), nunca no estado nem no `summaryOf` (`coordinator.js:1642-1649`) (R4). Testes novos em FT: `E164: an ask stop lists the accepted answer values of each step`, com `withExternal` e o padrão de `flow.test.mjs:494-513` (implementador de T3 morre depois de escrever, a retomada para em `ask` com T3 `stopped`): a entrada de T3 traz `accepts` `['done', 'no', 'rerun']`; um segundo caso com `over.review` (`flow.test.mjs:203-204`) devolvendo defeitos só para o rótulo `T3:prelaunch` para em `ask` com T3 `skip-manual` e `accepts` `['done', 'no', 'value']`, com uma única chamada do revisor prévio (`preLaunch`, `flow.test.mjs:438`), e o `progress.json` lido depois não tem `accepts` em nenhuma entrada de `manual`. ST e DP ganham uma frase cada (R7): em `references/state.md:48` "2 defect rounds hold it" vira "a defect round holds it", e depois da tabela de `references/delegation-protocol.md:33-36` entra "Each `manual` entry of an `ask` stop carries these values in `accepts`, and a refused `answer` names them.".

**AC3 (tamanho do coordinator.js).** Hoje o CO tem 87.429 caracteres LF (medido nesta branch, depois do E163). O desenho quase não cresce: `psAccepts` soma cerca de 150 caracteres e a mudança do `ask` cerca de 60; a checagem única do `answer` tira cerca de 200 (quatro recusas viram uma) e a retenção na primeira rodada tira cerca de 40 (a condição e "após duas rodadas"); a frase do `refuse` soma cerca de 30. Linhas só de comentário em `lib/` não contam, porque o marcador usa `comments="strip"`. Alvo deste entregável: CO em até 87.700 caracteres LF (esperado perto de 87.430), deixando pelo menos 2.692 de folga para o E165 sob o limite de 90.392 da fase B (R5). O commit informa o tamanho LF antes e depois (SRC-01, seção 5), e o critério é o comando do card.

Lista de campos do card conferida item por item: as duas peças do card (retenção na primeira reprovação com estado antigo de uma rodada; valores aceitos nas recusas e em `accepts` da parada `ask`) estão em AC1 e AC2; os quatro testes que o SRC-01 nomeia estão em AC1 (três) e AC2 (um); os arquivos que o SRC-01 lista (PS, CO, PGT, FT, ST) estão no escopo, e DP entra pela frase do SRC-01 "ST e DP: ajustar" (R7).

## Deixado para o plano

- A ordem das tarefas (PS com PGT primeiro, depois a linha do CO com FT, depois ST e DP) e o tier de cada uma.
- O texto exato das asserções de mensagem nos testes (o desenho fixa só o formato `aceitos: ...`).
- Como montar no FT o revisor prévio que reprova só `T3:prelaunch` sem mudar os outros revisores.
- Rodar o `embed.mjs` e o `--check` dos 5 alvos depois de editar a PS, `size.test.mjs` e o teste de orçamento do FT como regressão.

```json data
{
  "schema": "spec/1",
  "id": "E164",
  "title": "Uma rodada de revisão prévia e valores aceitos à vista",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dado um passo externo reprovado uma vez, quando o arquivo de testes do progress roda inteiro, então o passo fica retido, o estado antigo de uma rodada retém na próxima e a recusa nomeia os valores aceitos. {verify: test; evidence: grep -c 'E164' plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs && node --test plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dada uma parada ask, quando o coordenador a monta, então cada entrada manual lista os valores aceitos. {verify: test; evidence: grep -c 'E164' plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs && node --test --test-name-pattern 'E164' plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs}"
    },
    {
      "id": "AC3",
      "text": "Dado o fim da fase B, quando se mede o coordinator.js em LF, então não passou de 90.392 (SRC-01, critério de sucesso 4; verde hoje). {verify: test; evidence: node -e \"const s=require('fs').readFileSync('plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js','utf8').replace(/\\r\\n/g,'\\n').length;console.log('coordinator.js LF:',s);process.exit(s<=90392?0:1)\"}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Como reter na primeira reprovação sem quebrar um estado da 2.15.2 com uma rodada já gasta?",
      "decision": "O ramo defects de prelaunch-review sempre chama psHoldStep e continua somando rounds; a condição rounds >= 2 e o texto 'após duas rodadas' saem.",
      "basis": "Reter sempre cobre o estado novo (rounds 0) e o antigo (rounds 1) com o mesmo código, sem ler campo novo; rounds segue contando rodadas com defeito para o rótulo prelaunch<n> do CO e para o report.",
      "alternative": "Reter quando rounds >= 1 depois de somar, ou zerar rounds e usar um campo novo para a retenção.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Onde mora a lista de valores aceitos por status?",
      "decision": "Num auxiliar psAccepts(s) em lib/progress-state.mjs, sem export, usado pela recusa do answer e, pela cópia embutida, pelo caso ask do coordinator.js.",
      "basis": "Uma fonte só para a recusa e para a parada; o bloco embutido com exports=strip deixa o auxiliar no escopo do CO sem custo de import.",
      "alternative": "Uma tabela própria no coordinator.js, ou exportar o auxiliar para o progress.mjs.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Como a recusa do answer nomeia os valores aceitos?",
      "decision": "Uma checagem única no início do handler answer: valor fora de psAccepts(s) recusa com wrong-status e a mensagem 'valor inválido para passo <status>: <v>; aceitos: <lista, ou nenhum>'; as quatro recusas espalhadas saem.",
      "basis": "Encolhe o CO em vez de crescer (folga para o E165), mantém o código de recusa e nenhum teste confere o texto das mensagens antigas.",
      "alternative": "Acrescentar o sufixo 'aceitos: ...' a cada uma das quatro mensagens de hoje.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "O campo accepts vai para o estado ou só para a parada?",
      "decision": "Só para a parada ask devolvida pelo CO; progress.json, state.manual e nextAction da PS não mudam.",
      "basis": "O CO confere cada escrita contra a PS embutida (SRC-01 achado 4), e um campo derivado no estado seria redundante e quebraria a igualdade com estados da 2.15.2; nextAction igual mantém os testes do PGT.",
      "alternative": "Gravar accepts em cada entrada manual, ou devolvê-lo no ask de nextAction.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Qual alvo de tamanho do coordinator.js para este card, sabendo que o E165 também o muda?",
      "decision": "Até 87.700 caracteres LF depois do E164 (hoje 87.429, esperado perto de 87.430), deixando pelo menos 2.692 de folga para o E165 sob 90.392.",
      "basis": "REQ-005 e DEC-002 fixam 90.392 no fim da fase B; o desenho troca código por código e quase não cresce.",
      "alternative": "Usar só o limite de 90.392 do critério, sem alvo próprio.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "Quais recusas passam a nomear os valores aceitos?",
      "decision": "As do evento answer (R3) e a de valor inválido do evento refuse, que ganha '; aceitos: refused, not-named'; final-gate, prelaunch-review e review-result não mudam.",
      "basis": "REQ-010 fala de resposta recusada; answer e refuse são os eventos que a sessão manda em answers com um value; os outros só o workflow emite.",
      "alternative": "Só o answer, como cita o SRC-01, ou todos os eventos com value.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R7",
      "question": "Que texto das referências muda?",
      "decision": "state.md:48 passa a dizer que uma rodada com defeito retém o passo; delegation-protocol.md ganha, depois da tabela de valores do answer, uma frase sobre accepts e sobre a recusa que nomeia os valores.",
      "basis": "SRC-01 pede ajustar ST e DP; as duas referências ficam fora do orçamento de prosa (SRC-01 achado 10).",
      "alternative": "Mudar só state.md, como lista a linha de arquivos do SRC-01.",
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
      "input": "progress.json da 2.15.2 com um passo externo pending, rounds 1 e preLaunchReview null.",
      "expected": "nextAction pede prelaunch-review; defects retém o passo como prelaunch-failed com rounds 2; pass leva a authorize."
    },
    {
      "id": "C2",
      "input": "progress.json da 2.15.2 com um passo já retido depois de duas rodadas (skip-manual, entrada prelaunch-failed aberta).",
      "expected": "A parada ask traz a entrada com accepts done, no e value, e answer value reabre o passo como hoje."
    },
    {
      "id": "C3",
      "input": "answer rerun num passo stopped não externo.",
      "expected": "Recusa wrong-status com 'aceitos: done, no'."
    },
    {
      "id": "C4",
      "input": "answer num passo pending ou pass.",
      "expected": "Recusa wrong-status com 'aceitos: nenhum'."
    },
    {
      "id": "C5",
      "input": "Entrada manual aberta cujo passo não existe no estado.",
      "expected": "A parada ask devolve a entrada com accepts vazio, sem erro."
    }
  ],
  "removedTests": [
    {
      "file": "plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs",
      "name": "prelaunch defects twice holds the step as prelaunch-failed",
      "why": "A revisão prévia passa a reter o passo na primeira reprovação (REQ-009); o teste E164: the first pre-launch review with defects holds the step o substitui.",
      "gate": "G1"
    }
  ]
}
```
