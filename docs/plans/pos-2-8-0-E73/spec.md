# Spec E73 -- Revisões e portão de onda do coordinator sem espera serial

## Intenção

O plan-coordinator revisa um passo por vez, o resumo do plano anuncia tier de revisão para passo sem portão e o portão de cada onda roda o comando de teste inteiro. O E73 corta essa espera: as revisões devidas de uma onda saem juntas, o resumo só mostra revisão onde ela existe, e a onda intermediária roda só a suíte ligada aos arquivos dela (REQ-003, REQ-004, REQ-005).

## Escopo

Dentro: `lib/progress-state.mjs` (nextAction e init), a cópia embutida em `skills/plan-coordinator/workflow/coordinator.js` (regerada por `scripts/embed.mjs`), o laço do coordinator (review e wave-gate), `scripts/plan-tool.mjs` (chave `waveTest` e resumo), `skills/plan-coordinator/references/state.md`, a seção Open gaps do `README.md` do plugin, e os testes citados nos critérios.

Fora: tier de revisão (DEC-206 e o risco do card: nada muda o revisor opus de passo com portão); o `coordinator-agy.py` (DEC-004: só a lacuna no README); o roadmap-release.js (DEC-023); as outras pendências do state.md (tools/gate, commit-step.mjs).

Não fazer: não gravar nenhum veredito antes de todas as revisões da onda voltarem; não rodar a suíte inteira no Windows (gate por card: `node tools/gate/linux-run.mjs`, DEC-037); não passar de 120.000 caracteres LF no coordinator.js (hoje cerca de 89.500; o E83 vem depois).

## Design

AC1. Em `lib/progress-state.mjs`, `nextAction` devolve `{ action: 'review', step: owed[0].n, steps: owed.map(n), reviewTier: 'opus' }`. O `step` fica para o `coordinator-agy.py`, que chama a mesma lib e continua serial (R1). Depois, `node plugins/productivity-tools/scripts/embed.mjs` regera a cópia no coordinator.js e `--check` fecha o G5.

AC5. No `case 'review'` do coordinator.js, um único `parallel()` lança um task-reviewer por passo de `act.steps`. Os vereditos só entram na fila depois que todos voltam, em ordem de `n`, com a mesma regra de hoje para `lost` (3 perdas param o passo), `pass` e `defects`. Os passos com defeito que voltam a `launched` são corrigidos juntos num segundo `parallel()`, e só então há o flush (R4). O flow.test confere que as duas chamadas ao revisor caem no mesmo `parallel()`, antes de qualquer retorno.

AC2. Em `summarizePlan` (`scripts/plan-tool.mjs`), `reviewTier` vira `null` quando `routeOf(...).gate` é falso, e `formatPlanSummary` mostra `-`. Passo com portão fica como está (R5).

AC3 e AC4. O plano declara a suíte por onda com uma chave opcional de topo, `waveTest`: um comando com o marcador `{files}` (R2). `plan-tool.mjs` aceita a chave em `TOP`, recusa string sem `{files}` e leva a chave ao plano enxuto de `emitPlan`, de modo que o digest muda só nos planos que a usam. `initState` grava `run.waveTest` (ou `null`) e `waves[].tests`, a união dos `files.test` das tarefas da onda. No coordinator.js, uma função pura `waveGateCmd(state, wave)` devolve o comando inteiro (`testCmd()`) quando não há `waveTest`, quando a onda é a última (o portão final de testes, R3) ou quando a onda não tem arquivo de teste. Nos outros casos, devolve `waveTest` com `{files}` trocado pelos arquivos citados com `shq`. `runTest` passa a receber o comando. Um estado antigo, sem os campos, cai no comando inteiro, como na 2.8.0. Uma falha mantém o caminho de hoje: `wave-gate fail`, `block` e pergunta. O gate.test cobre `waveGateCmd` por `loadPure`.

Pendência do state.md (não é critério do card, R6): `validateArgs` passa a recusar `runToken` com menos de 16 caracteres. Assim `sliceNonce` sempre completa o número até o tamanho do token, e as fatias não mudam de corte. Os tokens curtos do gate.test (`'abc'`, `'c'`) passam a ter 16 caracteres ou mais.

Lacuna agy (DEC-004): uma linha na seção Open gaps do `plugins/productivity-tools/README.md` diz que o `coordinator-agy.py` ainda revisa em série, roda o comando inteiro em toda onda e não exige o tamanho mínimo do token.

## Fica para o plano

Ordem das tarefas (lib e embed antes do coordinator.js), o texto do `state.md` de referência para `waveTest` e `waves[].tests`, a medida do tamanho do coordinator.js (size.test.mjs) e o registro no log de que o caminho medido do roadmap-release não muda.

```json data
{
  "schema": "spec/1",
  "id": "E73",
  "title": "Revisões e portão de onda do coordinator sem espera serial",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dada uma onda com dois passos review-owed, quando nextAction é chamado, então devolve os dois passos {verify: test; evidence: node --test plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dado um passo com gate falso, quando o resumo do plano é impresso, então ele não anuncia tier de revisão para esse passo {verify: test; evidence: node --test plugins/productivity-tools/scripts/plan-tool.test.mjs}"
    },
    {
      "id": "AC3",
      "text": "Dado um plano que declara a suíte de cada onda, quando o portão de uma onda intermediária roda, então roda essa suíte, e o portão final roda o comando de teste inteiro {verify: test; evidence: node --test plugins/productivity-tools/skills/plan-coordinator/workflow/gate.test.mjs}"
    },
    {
      "id": "AC4",
      "text": "Dado um plano sem suíte por onda, quando o portão da onda roda, então roda o comando de teste inteiro, como na 2.8.0 {verify: test; evidence: node --test plugins/productivity-tools/skills/plan-coordinator/workflow/gate.test.mjs}"
    },
    {
      "id": "AC5",
      "text": "Dada uma onda com dois passos review-owed, quando o coordinator revisa, então lança as duas revisões antes de esperar qualquer uma {verify: test; evidence: node --test plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Que forma tem a ação review com vários passos?",
      "decision": "Acrescentar steps (todos os review-owed em ordem de n) e manter step = owed[0].n.",
      "basis": "O coordinator-agy.py chama a mesma lib e lê act['step']; manter a chave evita portar o agy (DEC-004).",
      "alternative": "Trocar step por steps e ajustar o .py.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Como o plano declara a suíte de cada onda?",
      "decision": "Chave opcional de topo waveTest no plan/1, um comando com {files}, preenchido com os files.test das tarefas da onda.",
      "basis": "As ondas são calculadas pelo plan-tool a partir das dependências, não declaradas; os arquivos de teste já estão em cada tarefa.",
      "alternative": "Uma lista de comandos por número de onda no plano.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Onde roda o comando inteiro no fim e o que acontece se falhar?",
      "decision": "O portão da última onda roda o comando inteiro; a falha segue o caminho de hoje (wave-gate fail, block, pergunta).",
      "basis": "Roda a suíte uma vez só antes da revisão final, sem evento novo no estado e com plano de uma onda coberto.",
      "alternative": "Rodar o comando inteiro dentro do final-gate, antes do revisor final, e mandar a falha ao passo dono.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Há teto de revisões em paralelo, e como seguem as correções?",
      "decision": "Sem teto próprio; as correções dos passos com defeito saem num segundo parallel() depois de todos os vereditos.",
      "basis": "Os passos devidos são da mesma onda, já limitada pela largura do mapa (maxWidth); os revisores são só leitura.",
      "alternative": "Teto fixo de revisões simultâneas.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "O que o resumo mostra na coluna de revisão?",
      "decision": "Hífen quando gate é falso; com gate verdadeiro, o reviewTier do roteamento, sem mudança.",
      "basis": "O card não muda tier (risco da decisão 206); só alinha o resumo ao passo que vai a pass sem revisão.",
      "alternative": "Mostrar opus para todo passo com portão.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "Como corrigir o sliceNonce com runToken curto (pendência do state.md, não é critério do card)?",
      "decision": "validateArgs recusa runToken com menos de 16 caracteres.",
      "basis": "sliceEnvelopes corta pelo tamanho do nonce; com o token de 16 ou mais, sliceNonce sempre tem o tamanho do token. progress.mjs token gera 32.",
      "alternative": "Recalcular o corte das fatias para nonces de tamanho variável.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    }
  ],
  "needsPerson": [],
  "externalEffects": [],
  "edgeCases": [
    {
      "id": "C1",
      "input": "runToken de 3 caracteres no lançamento do coordinator.",
      "expected": "validateArgs devolve erro antes de qualquer agente, pedindo o token do progress.mjs token."
    },
    {
      "id": "C2",
      "input": "Plano com waveTest e uma onda intermediária sem arquivo de teste.",
      "expected": "O portão dessa onda roda o comando inteiro."
    },
    {
      "id": "C3",
      "input": "Estado gravado pela 2.8.0, sem run.waveTest nem waves[].tests.",
      "expected": "Todo portão de onda roda o comando inteiro."
    },
    {
      "id": "C4",
      "input": "Duas revisões em paralelo: uma volta vazia, a outra com pass.",
      "expected": "O pass é gravado, a perdida conta um lost, e a revisão dela volta na próxima volta do laço."
    },
    {
      "id": "C5",
      "input": "waveTest sem o marcador {files}.",
      "expected": "plan-tool check recusa o plano."
    }
  ]
}
```
