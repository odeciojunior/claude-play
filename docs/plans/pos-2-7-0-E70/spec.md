# Spec E70 -- Correção do plano atualiza os testes removidos declarados

**Roadmap:** docs/plans/roadmap-pos-2-7-0/

## Intenção

No `roadmap-release.js`, a correção do plano (callback de correção do `reviewLoop('plan', ...)`, hoje em `plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js:2850-2865`) recarrega o plano em `again` e reconstrói `plan`, mas não reatribui `planLoad`. A função `declared()` (linha 2838) lê `planLoad.plan.removedTests`, e por isso a cláusula `RM_CLAUSE()` da revisão do plano seguinte (linha 2846) e da revisão final (linha 3131), e o pré-filtro `can` do `removedFloor` (linha 3195), continuam com a lista anterior à correção (DEC-021, REQ-059). O E70 faz a correção reatribuir `planLoad` e cobre o comportamento com testes no `flow.test.mjs` e, para o caminho agy, no `roadmap-release-agy.test.mjs`.

## Escopo

Dentro:
- Uma linha no callback de correção do plano do `roadmap-release.js`: `planLoad = again`, depois de `again.ok` e antes de `plan = planFrom(again, again.blob, false)`.
- Testes novos no `plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs` para AC1, AC2 e AC3, escritos antes da correção e vermelhos sobre o código atual (DEC-021).
- Testes novos no `plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs` para AC4.

Fora:
- Qualquer mudança no `roadmap-release-agy.py`: o `plan_from` já atualiza `self.plan_removed` a cada carga desde o E64 (`roadmap-release-agy.py:1266-1267`), e o `plan_fix` chama `plan_from` com a carga nova (linha 2708).
- A correção da spec: o callback dela já faz `specLoad = again` (`roadmap-release.js:2692`), e `specData` só é lido depois do laço.
- O braço de medição `tools/measure/fixtures/workflow-com-single/roadmap-release.js`: cópia congelada do E29, sem `removedTests` nem `declared()`; não tem a classe de erro.
- O `coordinator.js` do plan-coordinator: não carrega `removedTests` nem recarrega o plano numa correção.

O que não fazer:
- Não levar `removedTests` para o objeto `plan` nem mudar `planFrom`, `planFingerprint` ou a forma de `plan`.
- Não mudar o texto da cláusula, a ordem spec antes de plano, nem a regra do `removedFloor`.
- Não acrescentar chamadas de agente; a única mudança de sequência aceita é a chamada do test-extract `removed`, que passa a existir quando a correção acrescenta uma entrada e deixa de existir quando a correção remove a única entrada que cobria o portão (risco do card, DEC-005).
- O `roadmap-release.js` cresce no máximo 200 caracteres LF; acima de 240 volta ao delegado; a trava de 284.500 (DEC-006) segue conferida pelo `discovery-slices.test.mjs`. Hoje o arquivo tem 278.543 caracteres LF, e a correção prevista soma cerca de 23.

## Design

AC1 (entrada acrescentada aparece nas revisões seguintes). Com `planLoad = again` no callback de correção, `declared()` passa a ler o `removedTests` da carga corrigida, e `RM_CLAUSE()` o inclui no prompt de `E1:plan-review2` e nos prompts `E1:final-*`. O teste no `flow.test.mjs` usa o harness `exec`: `E1:plan-review1` reprovado (com `measuredPlanBlob: B1`), `E1:plan-fix1` respondendo o plano antigo com `removedTests: RM_ENT` (o harness grava em `planOf` e a carga seguinte devolve o emit com a entrada, `flow.test.mjs:245` e `:279`); afirma que o prompt de `E1:plan-review2` e o de cada revisão final contêm a cláusula com a entrada. Sobre o código atual o teste falha, porque `planLoad` é a carga do autor, sem entrada.

AC2 (entrada removida some das revisões seguintes). Mesmo caminho ao contrário: `E1:plan` responde o plano com `removedTests: RM_ENT`, `E1:plan-review1` reprova, `E1:plan-fix1` responde o plano sem `removedTests`; o teste afirma que `E1:plan-review1` tem a cláusula e que `E1:plan-review2` e as revisões finais não têm `removedTests declared`. Sobre o código atual a cláusula antiga continua, e o teste falha.

AC3 (piso na mesma invocação). Plano do autor sem entradas, correção do plano que acrescenta `RM_ENT`, portões com `removedOver()` (só o total cai). Com `planLoad` atualizado, o pré-filtro `can` do `removedFloor` (`roadmap-release.js:3195`) aceita o portão, o test-extract roda e a queda verificada é descontada do piso, sem o erro `Declare them in removedTests and resume, or restore them`; o teste afirma `merged: true`, a chamada `E1:removed-unit`, nenhum `gates-fix` e o aviso `removed tests: only the total fell: unit: baseline 10, branch 8, verified 2`. Sobre o código atual `can` é falso, o test-extract não roda e o entregável para com esse erro. O test-extract continua lendo o arquivo do plano por `--plan`, que já tinha a lista nova; só o pré-filtro estava errado.

AC4 (caminho agy). Sem mudança de código: `plan_fix` chama `plan_from(again, ...)`, que reatribui `self.plan_removed`, e `declared()`, `rm_clause()` e o pré-filtro de `removed_floor` (`roadmap-release-agy.py:1881`) leem dele. Nenhum teste do E64 passa por uma correção do plano (os testes `E64 AC1 floor ...` e `E64 AC3 clause ...` usam só a carga do autor). O E70 acrescenta testes `pyTest` no bloco do E64 do `roadmap-release-agy.test.mjs`, reaproveitando `makeFloorRepo`, `removingPlan`, `TAP_CONFIG`, `CLAUSE`, `planReviews`, `finalCalls` e `removedRuns`: (a) plano do autor sem entradas, `plan-review` reprovado e depois aprovado com o `measuredPlanBlob` do texto corrigido, `plan-fix` gravando `removingPlan()`; afirma a cláusula com `RETIRED` na segunda revisão do plano e nas finais, e uma chamada do `test-extract removed` com o piso descontado; (b) plano do autor `removingPlan()`, correção que grava o plano sem a entrada; afirma a cláusula ausente na segunda revisão e nas finais e, com a mesma remoção do teste `retired`, a parada no piso com `verified 0 (none)` sem chamar o extractor. Esses testes já passam sobre o código atual: eles fixam o comportamento, não pedem correção (R1).

## Casos de borda

- Correção do plano que não mexe em `removedTests`: `declared()` devolve a mesma lista e a sequência de chamadas não muda.
- Recarga falha na correção (`again.ok` falso): `planLoad` não é reatribuído; o caminho `planLoadErr` segue igual.
- Spec e plano com entradas: a ordem da cláusula continua spec primeiro, plano depois.

## Deixado para o plano

- Posição exata dos testes nos dois arquivos e os nomes (sugestão: prefixo `E70 AC<n>`).
- Rodar só os testes por nome: `node --test --test-name-pattern "E70" plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs` e o mesmo filtro no `roadmap-release-agy.test.mjs` (a suíte agy inteira leva cerca de 10 min, e suíte agy pulada por falta de Python não conta como verde).
- Medir o tamanho LF antes e depois e rodar o `discovery-slices.test.mjs`.

```json data
{
  "schema": "spec/1",
  "id": "E70",
  "title": "Correção do plano atualiza os testes removidos declarados",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dada uma revisão do plano reprovada, quando a correção acrescenta uma entrada em removedTests, então a cláusula com essa entrada aparece na revisão do plano seguinte e na revisão final {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dada uma correção do plano que remove a única entrada declarada, quando as revisões seguintes são montadas, então a cláusula deixa de listá-la {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    },
    {
      "id": "AC3",
      "text": "Dado um portão que só perdeu no total e uma entrada acrescentada pela correção do plano na mesma invocação, quando os portões rodam, então o test-extract é chamado e a queda verificada é descontada do piso, sem a falha que manda declarar em removedTests {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    },
    {
      "id": "AC4",
      "text": "Dado um plano agy cuja revisão foi reprovada, quando a correção acrescenta ou remove uma entrada em removedTests, então a cláusula das revisões seguintes e o pré-filtro do piso usam a lista nova {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "O caminho agy precisa de mudança de código para o AC4?",
      "decision": "Não: o roadmap-release-agy.py fica como está e o AC4 vira testes que fixam o comportamento atual, passando já sobre o código do E64.",
      "basis": "plan_from reatribui self.plan_removed a cada carga (roadmap-release-agy.py:1266-1267) e plan_fix chama plan_from com a carga corrigida (linha 2708); declared(), rm_clause() e o pré-filtro de removed_floor leem dessa lista.",
      "alternative": "Mudar o .py para espelhar a forma nova do .js (reatribuir uma variável de carga), o que não corrige nada e mexe num arquivo fora da correção.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Como testar AC1 a AC3 no js, sendo declared() um fechamento interno?",
      "decision": "Pelo harness exec do flow.test.mjs: a resposta de E1:plan-fix1 traz o plano com ou sem removedTests (o harness a guarda em planOf e a carga seguinte a devolve), e os testes leem os prompts de E1:plan-review2 e das revisões finais e os rótulos E1:removed-unit, reaproveitando RM_ENT e removedOver do bloco E36 T5.",
      "basis": "É o caminho real da correção; o harness já converte a resposta do corretor em emit do plan-tool, e os testes ficam vermelhos sobre o código atual, como pede a DEC-021.",
      "alternative": "Expor declared() pelo bloco pure e testá-la isolada, o que não exercita a reatribuição e aumenta o .js.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Os testes agy do AC4 usam portão real ou injetam a lista?",
      "decision": "Portão real node:test (makeFloorRepo, TAP_CONFIG) com a correção do plano gravando o arquivo pelo $effects, um teste para entrada acrescentada e outro para entrada removida.",
      "basis": "O critério fala do pré-filtro do piso depois da correção; injetar D.plan_removed num snippet pularia o plan_fix, que é o que se quer cobrir.",
      "alternative": "Snippet que atribui D.plan_removed e chama removed_floor e rm_clause direto, mais rápido mas sem passar pela correção.",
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
      "input": "Correção do plano que não altera removedTests.",
      "expected": "declared() devolve a mesma lista e a sequência de chamadas contadas não muda."
    },
    {
      "id": "C2",
      "input": "Recarga do plano falha durante a correção (again.ok falso).",
      "expected": "planLoad não é reatribuído e o fluxo segue pelo planLoadErr como hoje."
    },
    {
      "id": "C3",
      "input": "Spec e plano corrigido declaram entradas.",
      "expected": "A cláusula lista as entradas da spec seguidas das do plano corrigido."
    }
  ]
}
```
