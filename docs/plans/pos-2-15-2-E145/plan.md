# Plano E145 -- A correção do plano não muda a spec

**Roadmap:** docs/plans/roadmap-pos-2-15-2/

Spec: `docs/plans/pos-2-15-2-E145/spec.md`. Duas tarefas em sequência, porque as duas editam os mesmos dois arquivos: a Tarefa 1 entrega a parada determinística (AC1) e a Tarefa 2 entrega a proibição no prompt (AC2).

Abreviações usadas abaixo:

- SP: `plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js`
- RR: `plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js`
- FT: `plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs`

Valem para as duas: RR, `coordinator.js`, `tools/measure/arms/` e a pasta do roadmap não mudam; nenhum teto de tamanho sobe; nenhum bloco `<embed>` do SP (SP:15-537) nem fonte em `plugins/productivity-tools/lib/` é editado. Se uma edição acabar tocando um deles, a tarefa também roda o embed check dos 5 alvos (comando em `.claude/rules/workflows-and-lib.md:12`).

## Tarefas

### Tarefa 1: Parar quando a correção do plano muda o blob da spec

**Testes primeiro**, em FT, logo depois dos testes E77 (FT:5285-5296), reusando `e77Run` (FT:5230-5244) com `P1: E77_P0`. O stub entra por `more`: responde a todo rótulo `E1:spec-load<k>` com `specLoadOk('E1', { acceptance: [{ id: 'AC1', text: 'works' }], rulings: [ruling({})] })` (ver `plugins/productivity-tools/skills/roadmap-release/workflow/fixtures/flow-exec.mjs:96-98`), trocando `blob` e `head` conforme um contador que avança ao ver `E1:plan-fix<k>`; para o rótulo do fix, `more` devolve `undefined`, para o stub do `e77Run` continuar valendo.

1. `E145: a plan fix that changes the spec blob stops before any ruling is recorded` (AC1, C4): depois de `E1:plan-fix1` o blob vira `B2`. Asserções: `failKind` é `decisao`; o erro contém `checkout a1 -- docs/plans/x-E1/spec.md`; há uma ação de operador `decision` cujo texto contém o mesmo comando; nenhum rótulo casa `/:t\d+:impl/`; nenhum prompt contém `add-decision`.
2. `E145: the restore command of a changed spec carries the trailer of the run`: mesma montagem com `args: { trailer }`; o comando contém `commit -m "E1: spec restore" -m "<trailer>" -- docs/plans/x-E1/spec.md`.
3. `E145: a spec changed by the second plan fix is restored from the head measured after the first` (C1): como o caso de duas rodadas de FT:5267-5277; a primeira correção mantém o blob e passa o `head` para `b2`, a segunda muda o blob. O comando usa `checkout b2`.
4. `E145: a plan fix that leaves the spec blob alone goes on` (C2): blob igual; o resultado não tem `failKind` e `E1:t2:impl` roda (stub de `E1:progress` como em FT:5291-5296).
5. `E145: a spec not measured after the plan fix stops with infra` (C3, R4 da spec): depois do fix o `blob` vem `''` nas cinco tentativas; `failKind` é `infra`, o erro cita `spec load`, nenhum prompt contém `add-decision`.
6. `E145: a spec change is reported even when the plan load after the fix fails`: depois do fix o blob muda e a carga do plano é recusada; `failKind` é `decisao` (R2 deste plano).
7. `E145: a spec not measured before the first plan fix stops with infra and the plan fix does not run` (R4 da spec): a carga da etapa da spec passa com o blob normal; a partir de `E1:plan-review1` o `blob` vem `''`. Asserções: `failKind` é `infra`; o erro cita `spec load`; não existe o rótulo `E1:plan-fix1`; nenhum prompt contém `add-decision`.

Ver os testes falharem.

**Implementação**, só em SP:

- Perto de `loadSpec` (SP:864), uma função pequena `specMeasure()` que usa `load3(specLoadOnce, ...)` e devolve `{ ok, blob, head, why }`: `ok` só quando `blob` casa o mesmo padrão hexadecimal de SP:864 e `head` não é vazio (R1 deste plano).
- Ao lado de `fixDiffs` (SP:1052), três variáveis: a referência `{ blob, head }`, `specMoved` e o motivo de uma medição que falhou.
- No callback de correção do plano (SP:1084-1102): antes do agente, medir a referência só se ainda não houver uma (R3 da spec). Se essa primeira medição falhar ou vier sem blob, guardar o motivo e devolver `null` antes de chamar o agente `plan-fix`, de modo que a execução pare com `infra` (R4 da spec). Depois do `loadPlan` de SP:1095 e antes de olhar `again.ok`, medir de novo. Medição falha ou sem blob: guardar o motivo e devolver `null`. Blob diferente: guardar blob antigo, blob novo e `head` da referência em `specMoved` e devolver `null`. Blob igual: a medição nova vira a referência.
- Depois do laço e antes de `if (fixDiffs)` (SP:1105): se `specMoved`, atribuir `null` a `out.rulings` e `out.decisions` (o pai testa a verdade do valor em `roadmap-release.js:2349`, e uma lista vazia passaria), gravar em `out.doNow` o comando de restauração no formato de SP:1106 (`git -C "<wt>" checkout <head> -- <spec>`, depois `git -C "<wt>" commit -m "E<n>: spec restore"`, com `-m "<TRAILER>"` quando houver, `-- <spec>`) e devolver `fail('decisao', ...)` com `the plan fix changed the spec <spec> (blob <antigo> -> <novo>)` e o mesmo comando. Se a medição falhou, `fail('infra', ...)` começando por `spec load:`.
- O workflow não restaura nada sozinho (R2 da spec). Nenhuma chamada nova de `agent(`.

Ver os testes passarem, e o FT inteiro: uma execução sem `plan-fix` não ganha chamada, então as sequências de rótulos fixadas não mudam.

**Commit:** `E145 T1: ...`, com o tamanho do SP antes e depois, em caracteres LF, no corpo da mensagem. Os dois valores saem do comando de medição abaixo: antes com `<rev>` = `HEAD:<SP>`, depois com `<rev>` = `:<SP>` (o índice, após o `git add`).

Comando de medição (o mesmo cálculo de `workflowChars`, `size.test.mjs:15`):

`git show <rev> | node -e "console.log(require('fs').readFileSync(0,'utf8').replace(/\r\n/g,'\n').length)"`

### Tarefa 2: Proibir no prompt do plan-fix a edição da spec

**Teste primeiro**, em FT, junto de `the plan fixer keeps its text and adds the block sentence` (FT:5406): `E145: the plan fix prompt forbids editing the spec`, com `over: noHeader`; o prompt de `E1:plan-fix1` contém `Never edit the spec docs/plans/x-E1/spec.md` e `never stage or commit it (commit only the plan file)`. Ver falhar.

**Implementação**, uma linha nova no prompt do `plan-fix`, entre a linha `Return planPath, ...` (SP:1090 antes da Tarefa 1) e a linha `The plan ends with a json data block ...` (SP:1091 antes da Tarefa 1):

`Never edit the spec ${spec.specPath}, and never stage or commit it (commit only the plan file): if a finding needs a spec change, leave the spec as it is and say so in your answer; the workflow stops the run when the committed spec changes.`

Os braços `tools/measure/arms/plan-fix-atual.md` e `plan-fix-check-atual.md` não mudam (DEC-007): a linha fica entre os dois trechos copiados, e o hash fixado em `tools/measure/checkpoint.test.mjs:311-315` continua o mesmo. Os textos fixados em `review.test.mjs:159` e FT:5409 também não mudam.

Ver o teste passar e rodar o gate G1 inteiro (cerca de 5 a 7 minutos; nunca ao mesmo tempo no WSL e no Windows).

**Commit:** `E145 T2: ...`, com o tamanho do SP antes e depois desta tarefa no corpo da mensagem, medido com o mesmo comando da Tarefa 1 (`<rev>` = `HEAD:<SP>` antes e `:<SP>` depois do `git add`).

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E145",
  "title": "A correção do plano não muda a spec",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-15-2/",
  "constraints": [
    "Nenhuma tarefa edita a pasta docs/plans/roadmap-pos-2-15-2/.",
    "coordinator.js, roadmap-release.js e tools/measure/arms/ não mudam.",
    "Nenhum teto de tamanho sobe: release-specplan.js fica em até 120000 caracteres LF.",
    "A frase nova do prompt do plan-fix fica fora do trecho copiado no braço de medição (DEC-007).",
    "Uma edição que toque um bloco embed ou a fonte em lib/ roda o embed check dos 5 alvos.",
    "Comparação com a base usa git merge-base release/pos-2.15.2 HEAD, nunca main."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "Parar quando a correção do plano muda o blob da spec",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "specMeasure() -> { ok, blob, head, why }"
      ],
      "consumes": [],
      "covers": [
        "AC1",
        "C1",
        "C2",
        "C3",
        "C4"
      ],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": {
        "ambiguity": 0,
        "reasoning": 1,
        "blast": 1,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "grep -c 'E145' plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs && node --test --test-name-pattern 'E145' plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test \"plugins/productivity-tools/skills/roadmap-release/workflow/*.test.mjs\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs plugins/productivity-tools/scripts/prose-budget.test.mjs plugins/productivity-tools/scripts/copy-budget.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "git diff --quiet \"$(git merge-base release/pos-2.15.2 HEAD)\" -- plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js tools/measure/arms",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 2,
      "title": "Proibir no prompt do plan-fix a edição da spec",
      "deps": [
        1
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs"
        ]
      },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": [
        "AC2"
      ],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": {
        "ambiguity": 0,
        "reasoning": 0,
        "blast": 1,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "grep -c 'Never edit the spec' plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js && node --test tools/measure/checkpoint.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test --test-name-pattern 'E145' plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs plugins/productivity-tools/scripts/prose-budget.test.mjs plugins/productivity-tools/scripts/copy-budget.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "git diff --quiet \"$(git merge-base release/pos-2.15.2 HEAD)\" -- plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js tools/measure/arms",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test \"plugins/**/*.test.mjs\" \".claude/hooks/*.test.mjs\" \"tools/**/*.test.mjs\"",
          "expect": "exit 0"
        }
      ]
    }
  ],
  "evidence": [
    {
      "ac": "AC1",
      "kind": "test",
      "command": "grep -c 'E145' plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs && node --test --test-name-pattern 'E145' plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "test",
      "command": "grep -c 'Never edit the spec' plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js && node --test tools/measure/checkpoint.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "A medição da spec em volta do plan-fix exige que a carga passe pela conferência contra o card, como loadSpec() faz?",
      "decision": "Não. specMeasure() usa a mesma carga assinada (specLoadOnce e load3) e exige só blob e head medidos.",
      "basis": "checkSpecLoad devolve ok false, sem blob, quando a spec emitida difere do card (release-specplan.js:700-701). Com loadSpec() puro, um plan-fix que alterasse um critério de aceite pararia com infra e sem o comando de restauração, contra o AC1. O mecanismo de medição do R1 da spec continua o mesmo.",
      "alternative": "Chamar loadSpec() e tratar qualquer falha como infra.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "A spec é medida antes ou depois de conferir se a carga do plano após o fix deu certo?",
      "decision": "Logo depois do loadPlan e antes de olhar o resultado dele.",
      "basis": "A carga do plano confere o plano contra a spec; uma spec mudada pode fazê-la falhar, e a parada sairia como falha do plano, com os rulings antigos ainda no resultado do filho.",
      "alternative": "Medir só quando a carga do plano passa.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "A carga da spec feita dentro da etapa de plano precisa aparecer na fase Plan?",
      "decision": "Não. loadVia fica como está e a carga aparece na fase Spec.",
      "basis": "A fase é só agrupamento de exibição (release-specplan.js:833); mudá-la exigiria um parâmetro novo em loadVia sem efeito no comportamento.",
      "alternative": "Passar a fase como argumento de loadVia.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Como dividir o trabalho em tarefas?",
      "decision": "Duas tarefas em sequência, uma por critério de aceite, com o gate G1 inteiro no fim da segunda.",
      "basis": "Cada critério tem um comando de verificação próprio e o dono pediu no máximo três tarefas.",
      "alternative": "Uma tarefa só para os dois critérios.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "A linha nova do prompt do plan-fix proíbe só a edição da spec?",
      "decision": "Proíbe editar, preparar (stage) e commitar a spec, e manda commitar só o arquivo do plano. O texto começa por Never edit the spec.",
      "basis": "A parada compara a spec commitada em HEAD, então o commit é o que a dispara. O texto inicial é o que o comando do AC2 procura, e a linha continua fora do trecho copiado no braço (DEC-007).",
      "alternative": "Usar a frase do desenho da spec, que só fala em editar.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": [],
  "removedTests": []
}
```
