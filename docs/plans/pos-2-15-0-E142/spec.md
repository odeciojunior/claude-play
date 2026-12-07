# Spec E142 -- roadmap-release não confunde merges de roadmaps antigos com os do card

## Intenção

Os ids E recomeçam em cada roadmap, e a descoberta do roadmap-release procura o assunto `merge: <id> ` em todo o histórico first-parent do alvo (`plugins/productivity-tools/skills/roadmap-release/scripts/preflight.mjs:696-704`). Na execução de 2026-12-07 os cards novos apareceram como mergeados por assuntos `merge:` de roadmaps antigos (SRC-11), e o resumeWith oferecido marcaria cards sem código como feitos. Este entregável restringe a descoberta aos merges feitos no alvo atual e faz a dica de reparo do workflow procurar no mesmo escopo (REQ-069, REQ-070), sem subir teto de tamanho (REQ-068, G10).

## Escopo

Dentro:
- Peça 1: `mergeOf` de `preflight.mjs` passa a contar só o assunto `merge: <id> in <alvo>` (e o revert correspondente), com teste `pos-2.15.0 E142` em `preflight.test.mjs` que falha na 2.15.0.
- Peça 2: a dica de reparo de `roadmap-release.js:2242` passa a usar `--grep "^merge: <id> in <alvo>"`, com teste `pos-2.15.0 E142` em `flow.test.mjs`.
- Ajuste dos dois testes existentes de `preflight.test.mjs` que criam o assunto `merge: E1 integrate it` (linhas 1064, 1072 e 2943) para o formato que o workflow grava.

Fora:
- `coordinator.js` (DEC-007, restrição do state.md): não é tocado.
- `verify-run.mjs:263`, que já usa `merge: ${id} in ${p.target}`: não muda.
- A conferência manual de `SKILL.md:35` do roadmap-release e o `operator.md` (DEC-005: muitos testes de docs fixam o texto): não mudam.
- Reescrever histórico, renomear merges antigos ou editar a pasta `docs/plans/roadmap-pos-2-15-0/` (só nas etapas do alvo).

O que não fazer: não rodar `run-batch.mjs`, `run-baseline.mjs`, `run-trigger.mjs`, `sonda-*.mjs` nem `claude -p` (BLQ-1); não subir os tetos de `size.test.mjs`; não mudar o assunto que o estágio de merge grava (`roadmap-release.js:2829`).

## Design

AC1 (descoberta escopada ao alvo). Em `preflight.mjs:696-704`, `mergeOf(root, ref, id)` ganha o nome do alvo como parâmetro (`target`, calculado em `preflight.mjs:732`) e passa a procurar o prefixo `merge: ${id} in ${target}` seguido de fim de assunto ou de espaço; o revert procurado vira `Revert "merge: ${id} in ${target}` seguido de `"` ou espaço. O histórico lido continua o de `gitRef` (`preflight.mjs:746`), mas o escopo é o nome do alvo, não o de `gitRef`: quando o alvo não existe e a leitura cai na branch base, só contam os merges gravados com o nome do alvo, que é o que o estágio de merge grava (`roadmap-release.js:2829`: `-m "merge: ${E} in ${TARGET}"`) e o que `verify-run.mjs:263` já confere. A fronteira depois do nome impede que `release/x` case `release/x2`. A chamada em `preflight.mjs:756` passa `target`. Os ramos de fallback de `preflight.mjs:766-767` (palavra de código integrada com a integrationBranch ancestral, ou SHA do painel ancestral do alvo) não mudam e continuam reconhecendo merges feitos à mão ou em alvo renomeado quando o painel registra o SHA (R1). O teste novo `pos-2.15.0 E142` em `plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs`, montado com `discRepo` e `disc` (`preflight.test.mjs:1003-1013`), cria na branch `rel` um commit `merge: E1 in release/old` e um `merge: E1 integrate it`: E1 fica com `mergeFound` false e `onTarget` false; depois um `merge: E1 in rel`: `mergeFound` true e `mergeSha` igual ao HEAD; e um alvo `rel2` com `merge: E1 in rel` não conta (fronteira). Os testes `E10 AC1` (`preflight.test.mjs:1061-1080`) e `E126 C3 C6` (`preflight.test.mjs:2943`) trocam `merge: E1 integrate it` por `merge: ${id} in rel` e o revert por `Revert "merge: E1 in rel"`; nenhum teste é apagado.

AC2 (dica de reparo no mesmo escopo). Em `roadmap-release.js:2242`, o `doNow` de `markBroken` (`roadmap-release.js:2072-2075`, que o entrega em `op('merge-rejected', ...)`) troca `--grep "^merge: ${E} "` por `--grep "^merge: ${E} in ${TARGET}"`, o mesmo prefixo da descoberta. O teste novo `pos-2.15.0 E142` em `plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs`, no molde de `mergeFound without mergeSha sets integBroken` (`flow.test.mjs:503-508`), executa um card `executando` com `onTarget` e `mergeFound` true sem `mergeSha` e confere que a ação `merge-rejected` de E1 contém `--grep "^merge: E1 in <alvo do teste>"` e não contém `--grep "^merge: E1 "` sem o sufixo.

AC3 (tetos). A mudança em `roadmap-release.js` acrescenta cerca de 12 caracteres; `size.test.mjs` e `plan-coordinator/workflow/flow.test.mjs` (G10) passam sem subir teto. `preflight.mjs` não é alvo de embed (G5 e G9 não o listam) e `roadmap-release.js` não embute `mergeOf`. Cada commit que edita `roadmap-release.js` informa o tamanho LF antes e depois, medido com node depois de trocar CRLF por LF (REQ-068).

## Deixado para o plano

- Ordem das tarefas: peça 1 (preflight e seus testes) antes da peça 2 (workflow e flow.test.mjs), cada uma com G1 parcial do arquivo tocado e G10 no fim.
- Medir o tamanho LF de `roadmap-release.js` antes e depois para a mensagem do commit.
- Conferir, ao rodar G1, que nenhum outro teste que passa pela descoberta grava `merge: <id>` sem `in <alvo>`; os de `tools/measure/` e `verify-run.test.mjs` já usam o formato do workflow.

```json data
{
  "schema": "spec/1",
  "id": "E142",
  "title": "roadmap-release não confunde merges de roadmaps antigos com os do card",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dado um histórico com merge de mesmo id feito em outra branch alvo, quando a descoberta lê o card, então ele não conta como mergeado; dado um merge do id no alvo atual, então conta. {verify: test; evidence: grep -q 'pos-2.15.0 E142' plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs && node --test --test-name-pattern 'pos-2.15.0 E142' plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dado um merge não identificado, quando o workflow monta a dica de reparo, então a busca sugerida usa o mesmo escopo da descoberta. {verify: test; evidence: grep -q 'pos-2.15.0 E142' plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs && node --test --test-name-pattern 'pos-2.15.0 E142' plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    },
    {
      "id": "AC3",
      "text": "Dadas as mudanças em roadmap-release.js, quando se medem os tetos, então passam. {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Como tratar merges feitos à mão sem o sufixo \"in <alvo>\" e alvos renomeados (questão aberta do E142 na estratégia)?",
      "decision": "Pelo assunto só conta \"merge: <id> in <alvo atual>\" seguido de fim ou espaço; merges à mão sem o sufixo e merges com o nome antigo de um alvo renomeado não contam pelo assunto e seguem reconhecidos só pelos fallbacks existentes de preflight.mjs:766-767 (palavra de código integrada ou SHA do painel ancestral do alvo). Um teste cobre o caso sem sufixo.",
      "basis": "É o assunto que o estágio de merge grava (roadmap-release.js:2829) e o que verify-run.mjs:263 já confere; aceitar qualquer \"merge: <id> \" é justamente o defeito de SRC-11, e o painel já tem campo para o SHA de um merge feito fora do workflow.",
      "alternative": "Aceitar também \"merge: <id> \" sem sufixo quando o commit não é ancestral da integrationBranch (escopo por ancestralidade).",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "O escopo usa o nome do alvo ou o ref efetivamente lido (gitRef, que cai na base quando o alvo não existe)?",
      "decision": "O nome do alvo (target de preflight.mjs:732), também quando a leitura cai na branch base.",
      "basis": "Os merges do card são gravados com o nome do alvo; depois de um ff-only do alvo na base eles continuam com esse nome, e um merge com o nome da base seria de outro fluxo.",
      "alternative": "Usar o nome de gitRef.",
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
      "input": "Histórico do alvo com \"merge: E1 in release/old\" (outro alvo) e nenhum merge de E1 no alvo atual.",
      "expected": "E1 com mergeFound false e onTarget false (salvo fallback do painel)."
    },
    {
      "id": "C2",
      "input": "Merge à mão \"merge: E1 integrate it\", sem o sufixo do alvo.",
      "expected": "Não conta pelo assunto; só conta se o painel registrar o SHA ancestral do alvo."
    },
    {
      "id": "C3",
      "input": "Alvo rel2 com \"merge: E1 in rel\" no histórico.",
      "expected": "Não conta: a fronteira depois do nome do alvo impede casar prefixo de outro nome."
    },
    {
      "id": "C4",
      "input": "\"merge: E1 in rel\" seguido de \"Revert \\\"merge: E1 in rel\\\"\".",
      "expected": "mergeFound false e reverted true, como hoje."
    }
  ]
}
```
