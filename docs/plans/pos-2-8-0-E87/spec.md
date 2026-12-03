# Spec E87 -- Autorização externa e test-first sem BLQ falso

**Roadmap:** docs/plans/roadmap-pos-2-8-0 (estratégia v1.6, `docs/plans/2026-11-30-roadmap-pos-2-8-0.md`)

## Intent

Tirar duas paradas falsas do roadmap-release. Primeira: a autorização externa de uma tarefa commitada que não mudou deixa de valer quando outra tarefa do plano muda e o `planFingerprint` muda junto (REQ-026, P26). Segunda: uma tarefa interna de verificação, medição ou conformidade marcada `testFirst: true` não consegue mostrar a falha antes da passagem e é reprovada pelo `testFirstGap` (REQ-027, P27). Para essa segunda, o card pede também uma pré-checagem no plano, antes da execução (REQ-086). O card cumpre o teto da DEC-041 no `roadmap-release.js` (REQ-062) e registra a lacuna agy (REQ-101).

## Scope

Dentro:
- Autorização de tarefa (`<E>:T<n>@<fp>`) de tarefa commitada e sem mudança volta a ser aceita depois que o fingerprint muda.
- Marca de isenção do test-first para verificação, medição interna e conformidade: a regra no `plan-author.md` e a conferência no `testFirstGap`, fixada por teste.
- Nova regra do `plan-tool.mjs`: uma tarefa `testFirst: true` sem teste próprio é recusada antes da execução.
- Peça de covers: em tarefa commitada, `covers` só pode perder id (achado 2 da revisão do E80). É a primeira peça a cortar se o teto não couber (DEC-041).
- Linha de lacuna agy no README do plugin (REQ-101).

Fora:
- Autorização de critério (`<E>:AC<k>@<fp>`): a linha de evidência roda de novo depois de cada correção dos gates e segue presa ao plano (R4).
- `lib/external-auth.mjs` e qualquer outra lib embutida no `coordinator.js`: só o E92 pode mudar (DEC-042, DEC-016).
- Porte ao `roadmap-release-agy.py` (DEC-004).
- Os itens do executor que ficaram fora dos cards pela folga do .js (state.md, pendências da revisão do E80, achados 1, 3 e 4).

O que não fazer:
- Não tirar do `.js` nada que já existe, nem encurtar comentários para ganhar folga (DEC-023, DEC-041).
- Não restringir o texto do motivo de `exempt`. Há 61 tarefas internas isentas nos planos do repositório, com motivos livres (medido nesta spec).
- Não subir a trava de 284.500 nem os testes de tamanho.

## Design

**Orçamento (DEC-041, REQ-062).** O `roadmap-release.js` tem 280.849 caracteres LF em 93c19b7 (medido de novo nesta spec com `git show HEAD:...`; a cópia de trabalho em CRLF tem 284.417 bytes, e o que conta é o LF). O teto do card é de 450, ou seja, no máximo 281.299 LF no fim. Fica bem abaixo da trava de 284.500, testada em `discovery-slices.test.mjs:122`. Divisão:
- peça 1 (autorização): até 320;
- peça 2 (isenção e pré-checagem): 0 no `.js`, porque a lógica nova vai para o `plan-tool.mjs` e o `plan-author.md` (DEC-041);
- peça 3 (covers): até 130.

O que sobrar vai para a reserva de 401, que serve primeiro o E99. Se a soma passar de 450, a peça 3 sai inteira antes de mexer nas outras (DEC-041). Nesse caso a regra de covers continua só no texto do `frozenRule` (`roadmap-release.js:2772`). Passar de 540, o teto mais 20%, volta ao delegado (DEC-041).

**AC1 -- autorização de tarefa commitada que não mudou.** Hoje o fingerprint sai do blob do plano inteiro (`roadmap-release.js:790-799`) e vai para `BOUND[E]` (`:2903-2904`). `externalHold` só aceita o item nu ou o item no fingerprint atual (`:813-818`), e `settleAuth` descarta pelo `dropStaleBound` (`:909-914`, `:3462-3466`) o item de outro fingerprint. Por isso uma mudança em outra tarefa derruba a autorização. As chamadas afetadas são o `lateExternal` (`:2980-2984`), o `holdOf` e o `authorizedExt` (`:3040-3042`). A correção é uma função pura nova, `rebindCommitted(items, E, fp, committed)`, na região `// <pure>` (`:52`-`:1614`), ao lado de `dropStaleBound`. Ela troca `<E>:T<n>@<outro fp>` por `<E>:T<n>@<fp>` quando `n` está em `committed`, mantém os outros itens e tira repetições. A chamada fica logo depois de `BOUND[E] = fp`: `if (hasPlanFile) AUTH.items = rebindCommitted(AUTH.items, E, fp, committedTasks)`. `committedTasks` vem de `:2750` e `hasPlanFile` de `:2751`. Daí em diante `externalHold`, `boundItems` (`:1655`), `evidenceHolds` e `settleAuth` enxergam o item no fingerprint novo, sem mudar a lib embutida (`:800-823`). A tarefa continua igual nesse caminho porque o plano só muda com tarefa commitada de duas formas. Uma é a carga com nota, que confere o plano por `frozenTaskDiffs` quando `frozen` (`:2753`, `:2818`). A outra é a correção da revisão do plano (`:2884`). Sem nota o plano é reusado (`:2752`) e o fingerprint não muda. A condição `hasPlanFile` deixa de fora o plano escrito do zero com tarefas já commitadas, que não passa por essa conferência. Teste em `flow.test.mjs` por `loadPure()` (`load-pure.mjs:9`), com três casos:
- o item do fingerprint A de uma tarefa commitada passa a casar no `externalHold` com o fingerprint B;
- o item de tarefa não commitada continua sem casar e sai no `dropStaleBound`;
- o item de outro entregável não muda.

Um teste de fonte confere que a chamada vem depois de `BOUND[E] = fp` e fica sob `hasPlanFile`.

**AC2 -- isenção marcada.** A marca já existe no `plan/1`: `testFirst: { exempt: "<motivo>" }`, aceita pelo esquema (`plan-tool.mjs:79`), passada adiante por `tasksFromPlan` (`roadmap-release.js:519`) e respeitada por `testFirstGap` (`:873`, que só confere `testFirst === true`) e por `pre-merge.mjs:142`. Falta o autor do plano usar a marca nesses casos: hoje o `plan-author.md:48` só manda isentar a tarefa externa. Entra em `## Fixed rules` do `plan-author.md` uma regra nova. A tarefa interna que só verifica (roda gates ou suítes sem mudar código), só mede (tamanho, contagem, tempo) ou só acrescenta teste de conformidade a comportamento que já existe, e que portanto passa na primeira execução, declara `testFirst: { exempt: "<verificação|medição|conformidade>: <motivo>" }`. A tarefa que muda código continua `testFirst: true`. Teste em `flow.test.mjs`: `testFirstGap` de uma tarefa interna com arquivos, `status: 'DONE'`, sem checks e com `noncePrefix`, marcada `{ exempt: 'verificação: ...' }`, devolve `''`. O teste cobre também `medição` e `conformidade`. Um teste de texto em `agent-contracts.test.mjs`, que já lê `## Fixed rules` do `plan-author.md` (`:136`), confere a regra.

**AC3 -- tarefa interna comum segue reprovada.** `testFirstGap` não muda (`roadmap-release.js:872-882`). Teste em `flow.test.mjs`: uma tarefa interna `testFirst: true`, com arquivos, `DONE` e só um check verde devolve a mensagem de falta do par, com e sem `noncePrefix`. Com isso a reprovação continua a mesma da 2.8.0.

**AC4 -- pré-checagem no plan-tool.** Uma tarefa `testFirst: true` declara a falha que vai mostrar antes do código pelo teste que ela mesma escreve, listado em `files.test`. Na fase de regras do `plan-tool.mjs`, junto de `external-test-first` (`:438-440`), entra o erro `test-first-no-test`. Ele dispara quando `testFirst === true` e `files.test` está vazio (só quando `files` passou no esquema, `:84-101`). A mensagem manda listar o teste que falha antes do código ou declarar `testFirst: { exempt: "<verificação|medição|conformidade>: <motivo>" }`. Um erro faz o `emit` sair diferente de 0. O workflow já trata a recusa por regra como `conteudo` (`roadmap-release.js:543-547`, `:2754`), antes de qualquer tarefa rodar. Testes em `plan-tool.test.mjs`, ao lado de `:467-487`, com `mutate` sobre o fixture:
- `testFirst: true` com `files.test: []` acusa `test-first-no-test` com a `ref` da tarefa;
- a mesma tarefa com teste listado não acusa;
- a mesma tarefa com `exempt` não acusa.

Os fixtures de `scripts/fixtures/plan-tool/plan.md` e de `skills/plan-coordinator/workflow/fixtures/*/plan.md` já listam teste nas tarefas `testFirst: true`, conferido nesta spec.

**Peça 3 -- covers de tarefa commitada.** `authoredTask` (`roadmap-release.js:527`) ignora `covers`, e por isso `frozenTaskDiffs` (`:528-539`) não vê quando uma tarefa commitada ganha um id em `covers`. O `frozenRule` (`:2772`) só proíbe isso no texto. Entra em `frozenTaskDiffs` mais um ramo: quando a tarefa commitada existe nos dois planos e `b.covers` tem um id que `a.covers` não tem, sai `task <n> is committed but gained a covers id`. Perder id continua permitido. Teste em `flow.test.mjs`, ao lado de `:4269-4288`: ganhar id acusa, perder id não acusa e a mesma lista em outra ordem não acusa. O agy roda o mesmo `frozenTaskDiffs` pelas funções puras (`roadmap-release-agy.py:2643`) e recebe o ramo sem porte.

**REQ-101 -- lacuna agy.** O par existe: o agy liga e descarta autorizações pelas funções puras do `.js` (`roadmap-release-agy.py:366`, `:1304-1310`, `:2727`), mas não chama `rebindCommitted`. Entra um item novo na lista de lacunas da seção `## Antigravity (agy)` do `plugins/productivity-tools/README.md` (`:78-100`), no formato das linhas do E86. Ele diz que no agy a autorização de tarefa commitada que não mudou ainda cai quando o fingerprint muda (E87), que essa metade do par não foi portada (DEC-004), e que a pré-checagem do `plan-tool.mjs` e o ramo de covers do `frozenTaskDiffs` já valem no agy.

**Gates do card.** G10 (`node tools/gate/linux-run.mjs`, DEC-037), G2 (lint do productivity-tools) e G5 (`embed.mjs --check`). O G5 fica verde sem `embed` porque nenhuma lib muda.

## Left for the plan

- Ordem e corte das tarefas. Sugestão: a peça 3 numa tarefa própria e por último, para poder cortá-la sem refazer as outras.
- Texto exato da mensagem de `test-first-no-test` e da regra do `plan-author.md`.
- Medir o LF do `.js` no fim de cada tarefa que o toca e parar a peça 3 se o total passar de 450.

```json data
{
  "schema": "spec/1",
  "id": "E87",
  "title": "Autorização externa e test-first sem BLQ falso",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dada uma tarefa externa autorizada e commitada, quando o plano muda em outras tarefas e o fingerprint muda, então a autorização dessa tarefa continua valendo {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dada uma tarefa interna de verificação, medição ou conformidade com testFirst e a marca de isenção, quando o workflow confere o test-first, então ela não é reprovada por faltar captura vermelha {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    },
    {
      "id": "AC3",
      "text": "Dada uma tarefa interna comum com testFirst sem par vermelho e verde, quando conferida, então segue reprovada como na 2.8.0 {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    },
    {
      "id": "AC4",
      "text": "Dado um plano com tarefa testFirst cujo teste não declara como falhar antes, quando plan-tool confere o plano, então acusa antes da execução {verify: test; evidence: node --test plugins/productivity-tools/scripts/plan-tool.test.mjs}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Qual marca do plan/1 isenta verificação, medição interna e conformidade do test-first?",
      "decision": "A marca que já existe, testFirst: { exempt: \"<motivo>\" }, com o motivo começando por verificação, medição ou conformidade, por regra do plan-author.md; o texto do motivo não é restringido pelo plan-tool.",
      "basis": "plan-tool.mjs:79 já aceita a forma, testFirstGap (roadmap-release.js:873) e pre-merge.mjs:142 já a respeitam, e 61 tarefas internas do repositório já a usam com motivo livre; falta só o autor ser instruído a usá-la nesses casos.",
      "alternative": "Um campo novo do plan/1 com a categoria enumerada (verification, measurement, conformance), conferido pelo plan-tool e pelo testFirstGap.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Como o plan-tool reconhece que o teste de uma tarefa testFirst não declara como falhar antes?",
      "decision": "Erro test-first-no-test quando testFirst é true e files.test está vazio.",
      "basis": "Sem teste próprio a tarefa não tem o que falhar antes do código, que é o caso das tarefas de verificação, medição e conformidade que deram BLQ; nos planos do repositório só três tarefas históricas (E41 plano-b T8, plano-b2 T6, E68 T2) cairiam, todas de entregas fechadas.",
      "alternative": "Exigir também um check cujo comando nomeie um arquivo de files.test: acusaria 15 tarefas válidas de planos recentes que rodam a suíte por glob.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Onde vive a regra que mantém a autorização de tarefa commitada sem mudança?",
      "decision": "Função pura rebindCommitted no roadmap-release.js, chamada depois de BOUND[E] = fp quando hasPlanFile, que religa ao fingerprint novo os itens <E>:T<n>@<fp> das tarefas commitadas.",
      "basis": "Com plano em arquivo, a tarefa commitada só chega a outro fingerprint pela conferência de frozenTaskDiffs (roadmap-release.js:2818, :2884); a regra usa estado da execução e não cabe em script chamado pelo .js; a lib embutida external-auth.mjs só muda no E92 (DEC-042, DEC-016).",
      "alternative": "Fingerprint por tarefa dentro de lib/external-auth.mjs (bindAuthorizations e externalHold), proibido neste card pela DEC-042.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "A religação vale também para a autorização de critério <E>:AC<k>@<fp>?",
      "decision": "Não: só itens de tarefa.",
      "basis": "O card e o REQ-026 falam de tarefa commitada; a linha de evidência roda de novo depois de cada correção dos gates e de cada sync tardio (roadmap-release.js:2908), então mudar o plano pode mudar o que ela executa.",
      "alternative": "Religar também os itens de critério quando a linha de evidência não mudou entre os planos.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Como dividir o teto de 450 caracteres LF entre as peças no roadmap-release.js?",
      "decision": "Autorização até 320, covers até 130, isenção e pré-checagem 0 (no plan-tool.mjs e no plan-author.md); sobra vai à reserva; acima de 450 a peça de covers sai inteira.",
      "basis": "DEC-041 manda lógica nova para script já chamado pelo .js ou arquivo de agente e corta covers do E87 primeiro; medido 280.849 LF em 93c19b7.",
      "alternative": "Pôr a pré-checagem de test-first também no .js, antes da primeira tarefa, gastando o teto que a peça de covers usa.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "Como a regra de covers de tarefa commitada é conferida?",
      "decision": "Ramo novo em frozenTaskDiffs que acusa id ganho em covers de tarefa commitada; perder id continua permitido.",
      "basis": "authoredTask (roadmap-release.js:527) ignora covers e o frozenRule (:2772) só proíbe no texto (revisão do E80, achado 2); o agy usa a mesma função pura.",
      "alternative": "Deixar só no texto do frozenRule, como na 2.9.0, e economizar os 130 caracteres para a reserva.",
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
      "input": "Item E87:T3@<fp antigo> com T3 ainda não commitada e o plano mudou.",
      "expected": "O item não é religado, externalHold pede de novo a autorização no fingerprint novo e settleAuth o descarta como na 2.8.0."
    },
    {
      "id": "C2",
      "input": "Item <E>:T<n>@<fp antigo> com tarefas commitadas, mas sem arquivo de plano na branch (plano escrito do zero).",
      "expected": "Nenhuma religação: hasPlanFile é false e a autorização é pedida de novo."
    },
    {
      "id": "C3",
      "input": "AUTH.items com o mesmo item no fingerprint antigo e no novo, mais um item de outro entregável (E88:T2@<fp>).",
      "expected": "Depois da religação o item do E87 aparece uma vez só e o do E88 fica como está."
    },
    {
      "id": "C4",
      "input": "Tarefa testFirst true com noCommit true e nenhum arquivo.",
      "expected": "plan-tool acusa test-first-no-test, e o autor declara exempt."
    },
    {
      "id": "C5",
      "input": "Tarefa commitada cujo covers perdeu um id que a spec tirou e trocou a ordem dos restantes.",
      "expected": "frozenTaskDiffs não acusa."
    }
  ]
}
```
