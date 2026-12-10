# Spec E165 -- Revisão prévia de todos os passos externos na primeira execução

## Intenção

Hoje `nextAction` só pede a revisão prévia de um passo externo quando ele fica pronto na onda corrente: `plugins/productivity-tools/lib/progress-state.mjs:170-173` filtra `ready` (passos `pending` da onda `run.wave` com dependências ok) antes de olhar `preLaunchReview`. Na semana medida, os defeitos de brief de T6 e T8 apareceram em execuções diferentes, 4h40 uma da outra, cada um numa parada própria (SRC-01, E165). Este entregável faz `nextAction` pedir primeiro a revisão prévia de todo passo externo `pending` ainda não revisado, de qualquer onda; o passo reprovado fica retido como já acontece desde o E164 (`progress-state.mjs:583-586`), o resto do plano segue, e as perguntas saem juntas na parada `ask`. A autorização não muda: continua pedida por passo, só quando o passo fica pronto (DEC-003, decisão 8c (i); DEC-004 para o `rerun`). O `preLaunchPrompt` ganha uma frase dizendo que arquivos produzidos por passos anteriores podem ainda não existir. Cumpre REQ-011 e REQ-013.

## Escopo

Dentro:

- `plugins/productivity-tools/lib/progress-state.mjs` (PS): o trecho de `nextAction` em `progress-state.mjs:164-175`.
- `plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js` (CO): o bloco embutido da PS regenerado por `embed.mjs` e uma frase em `preLaunchPrompt` (`coordinator.js:1485-1491`).
- `plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs` (PGT): testes `E165: ...` e a reescrita de três asserções antigas (declaradas em `removedTests`).
- `plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs` (FT): testes `E165: ...`.

Fora:

- Os eventos de `applyEvent` (`prelaunch-review`, `authorize`, `refuse`, `answer`, `card-changed`): nenhuma transição muda.
- O caso `prelaunch-review` do CO (`coordinator.js:1789-1812`) e o caso `authorize` (`coordinator.js:1813` em diante): já tratam uma lista de passos de qualquer onda e não mudam.
- `scripts/progress.mjs` (PG), as referências `references/*.md`, o `plan-author` (E166), a versão do plugin, `README.md`, a pasta do roadmap e o arquivo de estratégia.
- Uma parada única de autorização no início (alternativa descartada pela DEC-003).

O que não fazer:

- Não pedir nem gravar autorização de passo que ainda não está pronto: `unauthorized` continua calculado só sobre `ready` (DEC-003).
- Não mudar `STATE_SCHEMA` (`progress-state.mjs:5`), os campos do passo (`progress-state.mjs:79-105`) nem acrescentar campo de execução: um `progress.json` da 2.15.2 tem de continuar retomável sem migração (REQ-013).
- Não pôr em `lib/` expressão regular com aspas, crase, chave ou `//`: o léxico do `embed.mjs` não lê literais de regex. O desenho não usa regex em `lib/`.
- Não editar à mão a cópia da PS dentro do CO (marcador em `coordinator.js:18`): regenerar com `node plugins/productivity-tools/scripts/embed.mjs plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js` e conferir com o `--check` dos 5 alvos (`.claude/rules/workflows-and-lib.md:12`).
- Não subir o orçamento de 95.000 nem o teto de 120.000 do CO (DEC-002).

## Desenho

**AC1 (todos os externos revisados antes do primeiro lançamento; retido não para as ondas anteriores).** Em `progress-state.mjs:170-175`, antes de calcular `ready`, entra `const unreviewed = pendingAll.filter((s) => s.external && s.preLaunchReview !== 'pass').sort(psByN);` e, se houver algum, `return { action: 'prelaunch-review', steps: unreviewed.map((s) => s.n) }`; `pendingAll` já existe (`progress-state.mjs:164`). Depois vêm `ready` como hoje e `const unauthorized = ready.filter((s) => s.external && !s.authorized);`, sem a variável `externals`. A checagem fica depois de `await`, `review`, `wave-gate` e `hold` (`progress-state.mjs:151-168`), então na primeira execução, com nada em voo, ela é a primeira ação depois de `approve-map`, antes de qualquer `launch` (R1). O caso `prelaunch-review` do CO (`coordinator.js:1789-1812`) já roda os revisores em `parallel` sobre `act.steps` e grava um evento por passo, sem supor onda nenhuma, então não muda. Um passo reprovado vai a `skip-manual` com entrada `prelaunch-failed` aberta e seus dependentes a `waiting-manual` (`psHoldStep`, `progress-state.mjs:261-265`); como nenhum passo de onda anterior depende de um de onda posterior, `held` (`progress-state.mjs:167`) não pega ninguém das ondas anteriores, que lançam e avançam como hoje, e a entrada aberta sai na parada `ask` quando não resta `pending` (`progress-state.mjs:192-194`). Um passo que já passou não é revisado de novo; um passo que volta a `pending` com a revisão anulada (`card-changed`, `rerun`, `brief --accept`, `progress-state.mjs:644`, `:676`, `:702`) é revisado no laço seguinte, como hoje. Testes novos em PGT, com `stateFor`, `approved`, `withSteps` e `ok` (`progress.test.mjs:26-42`, `:210-228`), sobre o plano de fixture em que T5 é externo da onda 2 (`progress.test.mjs:77`): `E165: external steps of later waves are pre-reviewed before the first launch` (com `run.wave` 1 e T1 não lançado, `nextAction` devolve `prelaunch-review` `[5]`; depois de `prelaunch-review pass` em T5 devolve `launch` da onda 1 com só T1, e não `authorize`; o mesmo vale para um estado literal só com os campos que a 2.15.2 grava, no estilo de `progress.test.mjs:462-487` e `:650-682`) e `E165: a later-wave step held by the early review does not stop the earlier waves` (`prelaunch-review defects` em T5 na onda 1: T5 `skip-manual`, T6 `waiting-manual`, `nextAction` devolve `launch` de T1; seguindo os eventos até o fim das ondas, T2, T3 e T4 lançam, nenhuma ação é `authorize` e a última é `ask` com a entrada `prelaunch-failed` de T5). O critério roda só o padrão `E165`, mas o arquivo inteiro tem de continuar verde (portão de testes): as três asserções antigas que esperavam `launch` ou `advance` com T5 não revisado são reescritas (R5).

**AC2 (autorização só quando o passo fica pronto).** `unauthorized` continua filtrado de `ready` (passos da onda corrente com dependências `pass`), então um passo revisado cedo só gera `authorize` quando sua onda chega e suas dependências passaram, e o caso `authorize` do CO (`coordinator.js:1813` em diante) continua montando um item por passo pronto, preso ao digest do plano (DEC-003). Em `preLaunchPrompt` (`coordinator.js:1488`), depois de "needs nothing that is not written there.", entra a frase "Files that earlier steps create may not exist yet." (R3), para o revisor não reprovar um brief por arquivo que um passo anterior ainda vai criar (risco do card). Testes novos em FT, com `withExternal` e `preLaunch` (`flow.test.mjs:437-438`) sobre o fixture em que T3 é externo da onda 2 e depende de T1 (`workflow/fixtures/external-step/plan.md`): `E165: authorization is still asked only when the step is ready` (sem `authorizeExternal`, a revisão prévia de T3 tem `seq` menor que a do implementador de T1, a parada é `authorize` com o item de T3 só depois de T1 e T2 passarem, e o `progress.json` lido nela tem T3 com `preLaunchReview` `pass` e `authorized` `null`; o prompt da revisão prévia contém "Files that earlier steps create may not exist yet."); e `E165: an early pre-launch hold lets the earlier waves run` (revisor que reprova só o rótulo `T3:prelaunch`, como em `flow.test.mjs:2023`: os implementadores de T1, T2 e T4 rodam, T3 nunca, uma só chamada de `preLaunch`, e a parada é `ask` com a entrada de T3). O teste AC2 de hoje (`flow.test.mjs:449-480`) continua verde sem mudança: só a ordem entre a revisão de T3 e a onda 1 muda, e ele não a confere (conferido rodando FT inteiro num protótipo fora da árvore).

**Tamanho do coordinator.js.** Hoje 87.401 caracteres LF. Num protótipo deste desenho (PS editada, `embed.mjs` rodado, frase do prompt), o CO mediu 87.436 e o `--check` saiu 0. Alvo deste entregável: até 87.600 caracteres LF, deixando pelo menos 2.792 de folga sob o limite de 90.392 da fase B para o E168 (R4). O commit informa o tamanho antes e depois (SRC-01, seção 5).

**Retomada de um estado da 2.15.2 (REQ-013).** O desenho não lê nem grava campo novo: `preLaunchReview`, `authorized`, `status`, `wave` e `deps` já existem em todo `progress.json` da 2.15.2. Um estado antigo parado no meio da execução, com passo externo de onda posterior ainda não revisado, recebe a revisão prévia desse passo no próximo laço, antes do próximo lançamento; um estado com o passo já revisado ou autorizado segue igual (R2).

Lista de campos do card conferida item por item: as duas peças do card (`nextAction` pede antes a revisão de todo externo pendente; frase no `preLaunchPrompt`) estão em AC1 e AC2; os três testes que o SRC-01 nomeia estão em AC1 (dois, em PGT) e AC2 (um, em FT), mais um teste FT de ponta a ponta para o retido; os arquivos do SRC-01 (PS, CO, PGT, FT) são exatamente o escopo; REQ-011 em AC1 e AC2, REQ-013 no parágrafo de retomada.

## Deixado para o plano

- A ordem das tarefas (PS com PGT primeiro, depois a frase do CO com FT) e o tier de cada uma.
- O texto exato das asserções e o laço de eventos do teste do retido em PGT.
- Rodar `embed.mjs`, o `--check` dos 5 alvos, `size.test.mjs`, o teste `budget of 95000` do FT e o PGT inteiro como regressão.

```json data
{
  "schema": "spec/1",
  "id": "E165",
  "title": "Revisão prévia de todos os passos externos na primeira execução",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dados passos externos de ondas posteriores, quando a execução começa, então todos recebem a revisão prévia antes do primeiro lançamento e um passo retido não para as ondas anteriores. {verify: test; evidence: grep -c 'E165' plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs && node --test --test-name-pattern 'E165' plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dado um passo externo revisado cedo, quando o coordenador chega a ele, então a autorização só é pedida quando o passo fica pronto (DEC-003). {verify: test; evidence: grep -c 'E165' plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs && node --test --test-name-pattern 'E165' plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Onde e com que condição nextAction pede a revisão prévia antecipada?",
      "decision": "Logo depois do hold e antes de ready: todo passo de pendingAll com external, preLaunchReview diferente de pass e sem dependência retida (R9), de qualquer onda, ordenado por n; unauthorized passa a ser ready.filter(external e não autorizado).",
      "basis": "Depois de await, review e wave-gate nada em voo é atropelado; na primeira execução é a primeira ação após approve-map; troca uma condição por outra, sem campo novo, e o caso prelaunch-review do CO já aceita passos de qualquer onda.",
      "alternative": "Um bloco antes de await, ou uma bandeira run.earlyReview gravada no estado para revisar uma vez só.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Como fica um progress.json da 2.15.2 retomado no meio da execução?",
      "decision": "Sem migração: passo externo pending ainda não revisado, de qualquer onda, é revisado no próximo laço; passos revisados ou autorizados seguem como estão.",
      "basis": "O desenho só lê campos que a 2.15.2 já grava (REQ-013); revisar cedo um passo antigo é o mesmo efeito que o card pede para a primeira execução.",
      "alternative": "Só antecipar a revisão em estados criados pela versão nova, marcando-os com um campo.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Qual frase entra no preLaunchPrompt?",
      "decision": "'Files that earlier steps create may not exist yet.', depois de 'needs nothing that is not written there.' em coordinator.js:1488.",
      "basis": "É o risco nomeado no card (revisor reprova brief por arquivo ainda não criado) dito em 51 caracteres; não relaxa as outras exigências da revisão.",
      "alternative": "Listar no prompt os arquivos dos passos anteriores ainda não lançados.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Qual alvo de tamanho do coordinator.js para este card, sabendo que o E168 ainda pode mexer nele?",
      "decision": "Até 87.600 caracteres LF (hoje 87.401; protótipo mediu 87.436), deixando pelo menos 2.792 de folga sob 90.392.",
      "basis": "REQ-005 e DEC-002 fixam 90.392 no fim da fase B; o desenho é a menor mudança possível (uma condição e uma frase).",
      "alternative": "Usar só o limite de 90.392, sem alvo próprio.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Como tratar os testes antigos do PGT que esperavam launch ou advance com o passo externo 5 ainda não revisado?",
      "decision": "Editar no lugar, com o mesmo nome e sem perder assert: em 'nextAction order' (progress.test.mjs:168) a onda 1 sem revisão passa a esperar prelaunch-review [5] e o launch de T1 é conferido com T5 revisado; em 'nextAction advances to the next wave and never mutates' (:197) e 'skip with outputs lets dependents proceed' (:376-379) o estado de partida ganha T5 com preLaunchReview pass. Não é remoção de teste: removedTests fica vazio.",
      "basis": "São as três únicas falhas do PGT no protótipo (498 de 501 verdes em PGT, FT, size e roadmap); os três continuam cobrindo comportamento vivo (ordem, advance, skip com saídas) e os testes novos acrescentam ao arquivo muito mais asserts do que qualquer edição tira.",
      "alternative": "Trocar o fixture de plano para não ter passo externo, o que tiraria a cobertura de externos de outros testes.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "As referências do plan-coordinator mudam?",
      "decision": "Não: nenhuma descreve em que onda a revisão prévia roda, e routing.md:48 ('runs before the authorization question and launch') continua verdadeiro.",
      "basis": "O card lista só PS, CO, PGT e FT; mudar texto sem afirmação falsa a corrigir só gasta revisão.",
      "alternative": "Acrescentar em references/state.md uma frase sobre a revisão antecipada.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R7",
      "question": "Em que parada sai a pergunta de uma revisão prévia antecipada que reprovou?",
      "decision": "Na parada ask da mesma execução, mesmo que uma parada authorize venha antes. A fonte do card diz que as perguntas saem juntas na primeira parada; registra-se a diferença e nada muda no código.",
      "basis": "A reprovação não para as ondas anteriores; a entrada sai na mesma execução, o que resolve o problema medido de duas execuções separadas por horas; uma parada authorize não aceita answers; a DEC-003 mantém a autorização por passo.",
      "alternative": "Juntar as entradas abertas à parada authorize, ou parar com ask logo depois da revisão prévia.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R8",
      "question": "O que acontece quando o revisor prévio de um passo de onda posterior se perde três vezes?",
      "decision": "A regra de hoje fica: a execução é bloqueada, agora antes da onda 1. Nada foi lançado nem autorizado, e unblock repete a revisão. Revisor perdido não é gravado como defeito do brief.",
      "basis": "Gravar defeito reteria um passo por falha do revisor, não do brief; o bloqueio antes de qualquer lançamento não perde trabalho.",
      "alternative": "Gravar a terceira perda como defects e seguir com as ondas anteriores.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R9",
      "question": "A revisão antecipada inclui um passo cuja dependência já está retida?",
      "decision": "Não: o filtro de unreviewed ganha && !psDepHeld(state, s). Prevalece sobre a expressão sem esse termo no Desenho.",
      "basis": "O passo seria retido de qualquer forma quando a onda dele chegasse, e a revisão seria gasta à toa.",
      "alternative": "Revisar todo passo externo pending, com dependência retida ou não.",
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
      "input": "progress.json da 2.15.2 parado na onda 1 com passo externo da onda 2 pending e preLaunchReview null.",
      "expected": "nextAction devolve prelaunch-review com o passo antes de qualquer launch; pass leva ao launch da onda 1, não a authorize."
    },
    {
      "id": "C2",
      "input": "Passo externo revisado cedo cuja dependência ainda não passou.",
      "expected": "Nenhum authorize até a onda dele chegar e as dependências passarem."
    },
    {
      "id": "C3",
      "input": "Revisão prévia antecipada reprova passo externo da onda 2 que tem dependente na onda 3.",
      "expected": "O passo fica skip-manual, o dependente waiting-manual, a onda 1 lança e a entrada prelaunch-failed sai na parada ask."
    },
    {
      "id": "C4",
      "input": "Passo externo que volta a pending com a revisão anulada (card-changed, rerun ou brief --accept) numa onda posterior.",
      "expected": "É revisado de novo no laço seguinte, antes do próximo launch; a autorização continua pedida só quando ele fica pronto."
    },
    {
      "id": "C5",
      "input": "Revisor prévio sem resposta para um passo de onda posterior.",
      "expected": "A revisão é repetida e, na terceira perda, a execução para com ask (coordinator.js:1798-1806), agora antes da onda 1: nada foi lançado nem autorizado, e unblock repete a revisão. A perda não é gravada como defeito do brief (R8)."
    },
    {
      "id": "C6",
      "input": "Passo externo de onda posterior revisado cedo e depois movido para waiting-manual porque uma dependência foi retida.",
      "expected": "brief --accept recusa anular a revisão nesse status (external-not-voidable, scripts/progress.mjs perto da linha 706); não há impasse, a execução segue até a parada ask, e o texto das referências continua correto."
    }
  ],
  "removedTests": []
}
```
