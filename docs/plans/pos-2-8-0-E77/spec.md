# Spec E77 -- Correção do plano não reescreve tarefa commitada

## Intent

O plan-fix da revisão do plano (`roadmap-release.js:2850-2866`) recarrega o plano sem conferir as tarefas já commitadas; `frozenTaskDiffs` (`:527`) só roda na autoria (`:2790`). Como o `doneMap` (`:2924`) é por número, uma correção que muda ou renumera tarefa commitada faz a retomada pular ou repetir tarefa sem parar. Este card aplica a mesma checagem depois de cada plan-fix e para com `plan-frozen-tasks` (REQ-011, DEC-013). Primeiro card da série do `.js` (DEC-005, REQ-062).

## Scope

- Dentro: checagem depois de cada plan-fix quando há tarefas commitadas; volta ao plano commitado antes da correção; parada `plan-frozen-tasks`; frase de tarefas congeladas no prompt do corretor; linha do `operator.md`; lacuna agy no README.
- Fora: porte ao agy (`roadmap-release-agy.py`, DEC-004); a revisão final e o fallback `git log -p` (E79, DEC-013); o plano antigo em cover-unknown (E80).
- Não fazer: `git reset` ou reescrita de histórico do branch; nova chamada de agente no caminho feliz (DEC-008); dividir o `.js` (DEC-023); rodar testes no Windows nesta sessão (há suíte em curso). O gate do card é `node tools/gate/linux-run.mjs` (DEC-037, DEC-038).

## Design

**Tamanho (REQ-062).** Medido em `f6bb76d`: 278.566 caracteres LF; folga 5.934 até a trava de 284.500 (`discovery-slices.test.mjs:122`). Teto deste card: +800 (máximo 279.366), ver R1. Para caber, o bloco de restauração e parada da autoria (`:2793-2805`) vira uma função local reutilizada pelos dois caminhos.

**AC1 e AC2 (conteúdo ou número muda).** Com `hasPlanFile` e `committedTasks.length > 0` (com ou sem nota do dono), guarde a base antes do `reviewLoop` (`:2841`): o plano carregado (`planLoad.plan`) e o HEAD em que ele está commitado (`cm.head` quando a autoria commitou, senão `planLoad.head`). No callback de correção, depois de `loadPlan()` (`:2861`), rode `frozenTaskDiffs(base, again.plan, committedTasks)`; `frozenTaskDiffs` já trata conteúdo mudado e tarefa ausente, que cobre renumerar e remover (DEC-013). Com diferença: grave os diffs numa variável (como `planLoadErr`), devolva `null` e, depois do laço, restaure o plano (R2), emita `op('plan-frozen-tasks', ...)` e `fail('conteudo', ...)`; nenhuma tarefa roda. O prompt do plan-fix ganha a mesma frase de tarefas congeladas da autoria (`:2767`) quando há tarefas commitadas. Testes novos em `flow.test.mjs` no molde de `frozen tasks: an owner note that rewrites a committed task...` (`:5040`), com o `plan-review1` devolvendo um defeito e o `plan-load` seguinte trazendo o plano mudado (AC1) e o plano renumerado ou sem a tarefa (AC2); conferem `plan-frozen-tasks`, `failKind` `conteudo`, o comando de restauração e nenhum rótulo `:t<n>:impl`.

**AC3 (só tarefas não commitadas).** Diferença vazia: o callback segue como hoje (`planLoad = again`, `plan = planFrom(...)`, `DONE`). Sem tarefas commitadas a checagem não roda. Teste em `flow.test.mjs`: correção que só muda tarefa não commitada termina com as tarefas executadas e sem `plan-frozen-tasks`. Os testes existentes do plan-fix e do congelamento seguem verdes.

**AC4 (lacuna agy).** Em `plugins/productivity-tools/README.md`, seção Open gaps (`:85`), um item novo: no agy, o plan-fix não confere as tarefas commitadas (C1); `roadmap-release-agy.py:2596-2653` só confere na autoria. A linha `plan-frozen-tasks` de `references/operator.md:39` passa a citar também a correção do plano na revisão (`docs.test.mjs:55` continua achando a linha). O delegado opus confere e cita no `log.md`.

## Left for the plan

Nome da função local e da variável; texto exato do commit de restauração (o assunto não pode casar `^E<n> T\d+:`, que a contagem de `committedTasks` usa em `:2550`); conferir se testes de paridade `.js`/`.py` (`roadmap-release-agy-*.test.mjs`) comparam o texto do prompt do plan-fix e, se compararem, registrar a diferença como lacuna, sem portar.

```json data
{
  "schema": "spec/1",
  "id": "E77",
  "title": "Correção do plano não reescreve tarefa commitada",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dada uma retomada com tarefas commitadas, quando a correção do plano muda o conteúdo de uma delas, então a execução para com plan-frozen-tasks e nenhuma tarefa roda {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dada a mesma retomada, quando a correção renumera ou remove uma tarefa commitada, então a execução para do mesmo jeito {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    },
    {
      "id": "AC3",
      "text": "Dada uma correção que só toca tarefas não commitadas, quando o plano recarrega, então a execução segue como na 2.8.0 {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    },
    {
      "id": "AC4",
      "text": "Dado o README do productivity-tools, quando lido depois do merge, então a seção Open gaps cita a lacuna agy do C1 e o par agy que não foi portado {verify: human; evidence: delegado (opus) confere plugins/productivity-tools/README.md e cita no log.md do roadmap}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Qual o teto de tamanho do roadmap-release.js neste card?",
      "decision": "Até 800 caracteres LF a mais sobre os 278.566 medidos em f6bb76d (máximo 279.366); passar 20% disso volta ao delegado.",
      "basis": "DEC-005 pede teto por spec; folga de 5.934 para 13 cards da série (E77 a E81, E86 a E92, E99); reutilizar o bloco de restauração da autoria mantém o acréscimo pequeno.",
      "alternative": "Teto de 1.500, cópia do bloco de restauração no plan-fix.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Como voltar ao plano commitado quando o corretor já commitou a correção?",
      "decision": "Agente mecânico (haiku, low) roda git checkout <HEAD da base> -- <plano> e commita a restauração com assunto que não casa ^E<n> T<n>:; só no caminho da parada.",
      "basis": "Sem a volta, a próxima execução sem nota reusa o plano corrigido (reusedPlanAsIs, :2739) sem checagem; commit novo não reescreve histórico e não acrescenta chamada no caminho feliz (DEC-008).",
      "alternative": "git reset --hard para o HEAD da base, que reescreve o branch e pode descartar outro commit; ou parar sem restaurar.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "A checagem depende de nota do dono, como na autoria?",
      "decision": "Não: roda sempre que há plano no branch e tarefas commitadas.",
      "basis": "O card trata a retomada com tarefas commitadas; o plan-fix corre com ou sem nota.",
      "alternative": "Só com nota do dono, igual à variável frozen (:2740).",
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
      "input": "Correção que só muda wave, fileCount ou route de uma tarefa commitada.",
      "expected": "Não para: authoredTask ignora esses campos derivados."
    },
    {
      "id": "C2",
      "input": "Restauração que o agente não confirma.",
      "expected": "Para do mesmo jeito, com o aviso de conferir o git status, como na autoria."
    }
  ]
}
```
