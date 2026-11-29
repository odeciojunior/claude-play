# Spec E55 -- Autorização de efeito externo diz o que foi commitado

## Intenção

A ação `authorize-external` de tarefa do roadmap-release termina sempre com o texto fixo "the tasks before it are already committed on <branch>" (issue #30, SRC-06; REQ-001 e REQ-002). Em duas execuções da 2.6.0 a parada foi na tarefa 1 e nenhum commit de tarefa existia; na mesma lista, a ação da tarefa 12 dizia o mesmo embora as tarefas 2 a 11 nunca tivessem rodado. Esta entrega faz o final do `doNow` sair do que de fato está commitado e, para o item retido que não é o próximo, dizer quais tarefas anteriores ainda vão rodar e quais também aguardam autorização. Também registra a paridade agy (REQ-041) e fixa o teto de tamanho desta entrega no `roadmap-release.js` (REQ-040, DEC-006, DEC-015).

## Escopo

Dentro:
- `plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js`: a função `opTasks` (hoje na linha 2940) e as suas duas chamadas (linha 2952, no caminho da tarefa já commitada que o replano declarou externa, e linha 3011, no laço de tarefas).
- `plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs`: testes novos dos dois critérios, na seção "external-effect authorization (Task 4)" (perto da linha 1309) e junto dos testes "ledger:" (perto da linha 2160), reaproveitando `tk`, `planWith`, `withPlan`, `ext`, `fpOf`, `exec`, `resumedRun` (linha 2015) e `pendingProgress` (linha 1895).

Fora:
- O texto equivalente do caminho agy (`roadmap-release-agy.py`, linha 1277): fica como lacuna registrada, fechada no E63 (REQ-026), pela DEC-008 (ver R2).
- A cópia congelada `tools/measure/fixtures/workflow-com-single/roadmap-release.js`, que é fixture de medição e não muda.
- O texto da ação da tarefa já commitada que o replano declarou externa (linhas 2949-2950), que já diz a verdade e tem teste próprio (`flow.test.mjs:2165`, "ledger: a replan that makes a committed task external ...").
- A ordem de execução, o `held`, o `externalHold`, o `resumeWith` e o `item` de cada ação: nada disso muda.

O que não fazer:
- Não mudar a lógica de quais tarefas são retidas nem a de quando a execução para; só o texto.
- Não criar helper de compactação de faixas ("T1-T4"); a lista simples basta (R1).
- Não tocar em `lib/` (o G5 deve continuar em dia sem novo embed).
- Não passar do teto de tamanho de R3.

## Design

**Dados que `opTasks` recebe.** `opTasks(held)` passa a `opTasks(held, committed, alsoHeld)`. Os parâmetros são explícitos porque `opTasks` é definida antes de `const taskLog = []` (linha 2992): ler `taskLog` dentro dela na chamada da linha 2952 cairia na zona morta temporal. `committed` são os números das tarefas concluídas: na linha 2952, as do plano presentes em `doneMap`; na linha 3011, as presentes em `doneMap` ou já registradas em `taskLog` nesta execução (tarefas locais que rodaram antes da retida contam). `alsoHeld` são os números de tarefas retidas fora de `held`: na linha 2952, as de `lateExternal`; na linha 3011, nenhuma. O conjunto de retidas de cada ação é `held` mais `alsoHeld`, e `awaitingPerson` (linha 2918) é lido direto, porque é definido antes de `opTasks`.

**Critério AC1 (sem commit, a ação diz que nenhum foi feito).** O final fixo "; the tasks before it are already committed on ${br}" é trocado por uma frase derivada de `committed` e `awaitingPerson`. Com `committed` vazio e nenhuma tarefa em `awaitingPerson`, a frase é "no task of ${E} is committed yet on ${br}". Com `committed` vazio e alguma tarefa em `awaitingPerson`, a frase não nega commits: diz "no task of ${E} is complete yet on ${br}" e acrescenta que essas tarefas têm commits de uma execução parada para uma pessoa e rodam de novo. Isso procede no código: `doneMap` (linha 2920) exclui `awaitingPerson`, e essas tarefas têm commits `E<n> T<m>:` no branch (linha 2910). Com itens em `committed`, a frase é "tasks already committed on ${br}: T1, T2". O teste novo em `flow.test.mjs` usa o plano `[tk(1, true), tk(2, false)]` sem autorização e confere que a única ação `authorize-external` não casa com `/already committed/` e casa com `/no task of E1 is committed yet/`. Um segundo caso, `[tk(1, false), tk(2, true)]`, confere que a ação diz "tasks already committed on ...: T1", para provar que o texto sai da lista e não de uma constante. Um terceiro usa `exec` com `withPlan(ext1, pendingProgress)` sem autorização, como o teste da linha 1915: T1 externa, em `awaitingPerson` e com commits. Ele confere que a ação de `E1:T1@<fp>` não casa com `/no task of E1 is committed yet/` e que cita T1 como tarefa com commits de uma execução parada.

**Critério AC2 (item retido que não é o próximo diz o que ainda vai rodar).** Para cada `h` de `held`, `opTasks` separa as tarefas do plano com número menor que `h.x.n` e fora de `committed` em dois grupos. As não retidas recebem "T2 before it has not run yet and runs before it on resume". As retidas (em `held` ou em `alsoHeld`) recebem "T1 also awaits its own authorization". O segundo grupo também lista as tarefas commitadas que estão em `alsoHeld`, porque a retomada para nelas de novo se só o item de `h` for autorizado: o `resumeWith.authorizeExternal` da ação traz só `[...boundItems(E), h.item]` (linha 2943), e um sim parcial retoma só com os itens nomeados (SKILL.md, passo 6.4). No laço, a primeira retida nunca tem pendentes antes dela, porque o laço só para nela depois de commitar as anteriores. Na linha 2952 isso não vale, e os dois grupos podem aparecer já na primeira ação. Dois testes novos:
- `[tk(1, true), tk(2, false), tk(3, true)]` sem autorização. A ação de `E1:T3@<fp>` cita T1 como retida, com "also awaits its own authorization", e T2 como ainda não rodada. Ela não casa com `/already committed/`. A ação de `E1:T1@<fp>` não cita tarefas antes dela.
- `resumedRun(withPlan([tk(1, true), tk(2, false), tk(3, true)]))`, com T1 feita e declarada externa pelo replano. A ação de `E1:T3@<fp>` cita T1 como commitada e também retida, e T2 como pendente. A ação de T1 continua casando com `/already committed[^.]*not run again/` (o teste da linha 2165 não muda).

**Paridade agy (REQ-041).** Pendente, com a issue #30 e o E63 (REQ-026): `roadmap-release-agy.py` linha 1277 mantém o texto fixo até o E63. Esta spec é o registro; o fecho do E55 no tracker repete "paridade agy: pendente, #30, E63" na evidência.

**Tamanho (REQ-040).** Medido hoje no worktree (`7d310e8`): 275.671 caracteres LF, folga de 8.829 até a trava de 284.500 da DEC-006, conferida por `discovery-slices.test.mjs` no G1. O teto do E55 está em R3 e foi aprovado na revisão da spec (DEC-015).

## Deixado para o plano

- A redação exata em inglês das frases, desde que case com as expressões regulares dos testes acima e que um nome de grupo apareça uma vez só.
- Se a lista de commitadas no laço sai de `taskLog` ou de "todas as tarefas com número menor que `t.n` mais as de `doneMap`" (equivalentes no laço); escolher a mais curta.
- Medir o tamanho LF depois de cada tarefa e registrar no relato. Se a medida passar de 700, enxugar a redação antes de qualquer outra coisa; passar de 840 volta ao delegado (R3).

```json data
{
  "schema": "spec/1",
  "id": "E55",
  "title": "Autorização de efeito externo diz o que foi commitado",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dado um plano cuja primeira tarefa é externa e não autorizada, quando a execução para, então a ação não afirma commits e diz que nenhum foi feito {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dado um item retido que não é a próxima tarefa, quando a ação é mostrada, então ela diz quais tarefas ainda vão rodar depois da autorização {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "De onde sai e como se escreve o final do doNow da ação authorize-external de tarefa?",
      "decision": "opTasks(held, committed, alsoHeld) escreve 'no task of E is committed yet on br' (ou, havendo awaitingPerson, 'no task of E is complete yet', dizendo que essas tarefas têm commits de uma execução parada e rodam de novo) ou 'tasks already committed on br: T1, T2'. Para as tarefas anteriores fora de committed, separa as não retidas ('has not run yet and runs before it on resume') das retidas em held ou alsoHeld ('also awaits its own authorization'), e as commitadas em alsoHeld (lateExternal) também entram no segundo grupo.",
      "basis": "A issue #30 mostra que o texto fixo ignora doneMap. O resumeWith de cada ação autoriza só o próprio item (roadmap-release.js:2943) e um sim parcial retoma só com os itens nomeados (SKILL.md 6.4), então uma retida anterior para a retomada de novo. doneMap exclui awaitingPerson, que tem commits no branch. A lista simples cobre REQ-001 e REQ-002 com o menor acréscimo.",
      "alternative": "Compactar em faixas ('T1-T4') como sugere a issue, com um helper novo; ou dizer só 'rodam depois da autorização' sem separar as retidas.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "O texto igual do caminho agy entra no E55?",
      "decision": "Não: paridade agy pendente, registrada com a issue #30 e fechada no E63 (REQ-026); roadmap-release-agy.py não muda.",
      "basis": "A DEC-008 põe o agy depois de E55 a E59 e o risco do card manda registrar a lacuna; corrigir junto contraria a DEC-008.",
      "alternative": "Portar o texto ao roadmap-release-agy.py nesta entrega.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Qual o teto de tamanho que as tarefas do E55 podem usar no roadmap-release.js?",
      "decision": "Acréscimo de no máximo 700 caracteres LF sobre os 275.671 medidos em 7d310e8: o arquivo fica em até 276.371 caracteres LF depois do E55. Passar de 840 (teto + 20%, arquivo acima de 276.511) volta ao delegado. O teto foi aprovado na revisão da spec e não sobe por causa dos ajustes de R1: se não couber, enxuga-se a redação e, persistindo, o caso volta ao delegado.",
      "basis": "DEC-015 e DEC-006 pedem o teto na spec. A mudança estimada, com o parâmetro novo, os dois grupos de pendentes e o caso awaitingPerson, fica perto de 600 caracteres; 700 deixa 8.129 para E56 a E59.",
      "alternative": "Teto de 1.500 caracteres, mais folgado para o E55 e mais apertado para o E59 ampliado.",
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
      "input": "Primeira tarefa do plano externa e não autorizada, nenhuma execução anterior.",
      "expected": "A ação diz que nenhuma tarefa está commitada e não cita tarefas antes dela."
    },
    {
      "id": "C2",
      "input": "Tarefa local T1 roda nesta execução e a T2 externa é retida.",
      "expected": "A ação de T2 diz que T1 está commitada, embora doneMap esteja vazio."
    },
    {
      "id": "C3",
      "input": "Plano com T1 e T3 externas, T2 local, sem autorização.",
      "expected": "A ação de T3 diz que T1 também aguarda a própria autorização e que T2 ainda não rodou e roda antes dela na retomada; nenhuma ação afirma commits."
    },
    {
      "id": "C4",
      "input": "Retomada com T1 commitada que o replano declarou externa, T2 local não feita e T3 externa não feita.",
      "expected": "A ação da T1 mantém o texto atual; a de T3 cita T1 como commitada e também retida, e T2 como pendente."
    },
    {
      "id": "C5",
      "input": "Retomada com T1 externa em awaitingPerson (commits de uma execução parada para uma pessoa), sem autorização.",
      "expected": "A ação de T1 não diz que nenhuma tarefa tem commit; diz que nenhuma está concluída e que T1 tem commits de uma execução parada e roda de novo."
    }
  ]
}
```
