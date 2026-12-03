# Spec E80 -- Plano antigo recusado com a causa certa

**Roadmap:** docs/plans/roadmap-pos-2-8-0/ (card E80; REQ-015, REQ-016, REQ-062, REQ-063, REQ-068, REQ-085, REQ-101; DEC-004, DEC-005, DEC-008, DEC-013, DEC-023)

## Intent

Um plano antigo que uma regra nova do `plan-tool` recusa deixa de aparecer como "plano mudou" no `plan-coordinator` e como falha infra no `roadmap-release`: as duas saídas dizem a regra e pedem a correção do plano, não a repetição da mesma execução. Uma tarefa já commitada cujo `covers` cita um critério que o spec novo não tem deixa de travar o diff congelado.

## Scope

- Dentro: `plugins/productivity-tools/skills/plan-coordinator/scripts/progress.mjs` (`invalidPlanAsk`, :137) e `references/state.md` (:63); `plugins/productivity-tools/scripts/plan-tool.mjs` (`leanEmit`, :667, e o comentário :655-657); `plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js` (`authoredTask` :526, `checkPlanLoad` :539-547, `load3` :2634-2643, `planLoadFail` :2742 e chamadas :2791, :2797, :2805, :2819, :2871, :2883, `frozenRule` :2760); os testes `progress.test.mjs`, `plan-tool.test.mjs` e `flow.test.mjs`; uma linha em Open gaps de `plugins/productivity-tools/README.md`.
- Fora: `roadmap-release-agy.py` (`plan_load_fail` :2598, DEC-004); `coordinator.js`; a carga do spec (`checkSpecLoad`), que já trata a recusa do check como achado do corretor.
- Não fazer: não acrescentar, remover nem reordenar chamada contada do caminho feliz (DEC-008); não dividir o `.js` (DEC-023); não afrouxar outra regra do congelamento além de `covers` (DEC-013).

Tamanho do `.js`: 279.543 caracteres LF medidos em `a9a6dad` (igual a `57e017a`). Estimativa do card: cerca de +300. Teto: 279.900 (R4).

## Design

**AC1 (progress.mjs).** `invalidPlanAsk` passa a reconhecer, além de `id-invalid` no topo, os códigos das regras que entraram na 2.8.0 (`evidence-connector`, `external-test-first`; conferido em `git show productivity-tools--v2.7.0:.../plan-tool.mjs` contra `v2.8.0`), no topo ou dentro de `spec-invalid.inner` (R1). Para esses códigos a pergunta diz que o plano não passa numa regra nova do check, lista até 3 códigos com a mensagem e manda corrigir `plan.md` (ou `spec.md`), rodar `init --restart` e relançar sem answers; o texto de `id-invalid` fica igual. Os demais erros do check seguem como `plan-changed` (testes :915-959 intactos). Teste novo em `progress.test.mjs`: depois do `init`, a evidência de AC1 do plano vira `node --test a.test.mjs and node --test b.test.mjs`; `next` devolve `ask` com `evidence-connector` e o `read` traz `planAsk` com o mesmo código, não `plan-changed`. `references/state.md:63` cita as regras novas ao lado do id fora da regra.

**AC2 (planLoadFail).** `checkPlanLoad`, com `emitExit !== 0`, lê `checkStdout` como o JSON de `plan-tool check --json`; se tem `errors` não vazio, devolve `{ ok: false, rule: true, why }` com os códigos (R2). `load3` para na primeira recusa por regra (`if (v.ok || v.rule) return v`), porque repetir a carga dá o mesmo resultado. `planLoadFail` recebe o resultado da carga: com `rule`, `fail('conteudo', 'plan refused by a plan-tool rule (<códigos>): ...')`, cuja ação (`defect`, :3394) pede ajustar o plano ou passar instrução em notes; sem `rule`, `fail('infra', ...)` como hoje. As chamadas passam o objeto e `planLoadErr` guarda o objeto. Teste em `flow.test.mjs`: plano reusado sem nota cuja carga sai com `emitExit: 1` e check com `evidence-connector`: `failKind` `conteudo`, nenhuma op `infra`, o `doNow` não traz "Run again (the stages reuse", e só `E1:plan-load1` roda. O teste :4944-4945 (`ERR x` sem JSON) continua sem `rule`.

**AC3 (diff congelado e cover-unknown).** `leanEmit` deixa `covers` fora do hash `authored` e `authoredTask` passa a ignorar `covers` (R3). `frozenRule` acrescenta que uma tarefa commitada só pode mudar `covers` para tirar um id que o spec não tem mais. Assim a correção com nota que retira um critério do spec reescreve o plano sem `cover-unknown`; se o autor ainda deixa o id, a carga recusa por regra e AC2 a classifica como `conteudo`, nunca `infra`. Testes: em `plan-tool.test.mjs`, `authored` não muda quando só `covers` muda (o teste :673-684 segue); em `flow.test.mjs`, execução com plano no branch, nota e tarefa 1 commitada cujo `covers` cita AC2 que o spec novo removeu: a tarefa sem AC2 passa sem `plan-frozen-tasks`, e a variante cuja carga cai em `cover-unknown` termina `conteudo`, não `infra`.

**AC4 (lacuna agy).** Novo item em Open gaps de `plugins/productivity-tools/README.md`: in agy, `plan_load_fail` still turns a plan refused by a new plan-tool rule into an infra failure and the frozen comparison still counts `covers` (C4); this half of the pair was not ported (DEC-004).

## Left for the plan

- A peça do `progress.mjs` não toca o `.js`: pode ser a primeira tarefa. Ordem sugerida: AC1, AC2, AC3, AC4.
- Medir o `.js` em caracteres LF depois de cada tarefa que o toca; o gate do card é `node tools/gate/linux-run.mjs` (DEC-037, DEC-038); a suíte inteira não roda no Windows.
- Nenhum teste é removido.

```json data
{
  "schema": "spec/1",
  "id": "E80",
  "title": "Plano antigo recusado com a causa certa",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dado um plano da 2.7.0 com conector em prosa, quando progress.mjs confere o estado, então diz a regra que recusou e não que o plano mudou {verify: test; evidence: node --test plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dado um plano antigo recusado por regra nova no roadmap-release, quando a carga falha, então a falha não é infra e a ação não manda repetir a mesma execução {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    },
    {
      "id": "AC3",
      "text": "Dado um plano anterior que cai em cover-unknown, quando a correção com nota autora o plano novo, então o diff congelado não aborta em infra {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    },
    {
      "id": "AC4",
      "text": "Dado o README do productivity-tools, quando lido depois do merge, então a seção Open gaps cita a lacuna agy do C4 e o par agy que não foi portado {verify: human; evidence: delegado (opus) confere plugins/productivity-tools/README.md e cita no log.md do roadmap}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Quais erros do check o progress.mjs trata como regra nova, e não como plano mudado?",
      "decision": "id-invalid no topo (como hoje) mais evidence-connector e external-test-first, no topo ou dentro de spec-invalid.inner; os demais seguem plan-changed.",
      "basis": "São os códigos que existem na v2.8.0 e não na v2.7.0 do plan-tool; os testes de progress.test.mjs:915-959 exigem plan-changed para edições que quebram o plano.",
      "alternative": "Toda recusa do check vira pergunta com os códigos (quebraria os testes de plan-changed e perderia a distinção edição/regra).",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Como o roadmap-release distingue recusa por regra de falha infra na carga do plano?",
      "decision": "emitExit diferente de 0 com checkStdout em JSON e errors não vazio é recusa por regra: failKind conteudo e load3 não repete; o resto segue infra.",
      "basis": "A recusa do check é determinística e o capture.mjs assina a saída; conteudo leva à ação defect (ajustar o plano ou passar notes), e a carga do spec já trata recusa do check como conteúdo.",
      "alternative": "Novo failKind ou nova op para plano antigo (mais texto no .js e mais um caminho para o tracker).",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Como o diff congelado aceita uma tarefa commitada que cita critério removido do spec?",
      "decision": "covers sai do hash authored do leanEmit e de authoredTask; frozenRule permite tirar de covers só um id que o spec não tem mais.",
      "basis": "covers é só rastreio: não muda o código commitado nem o que a tarefa roda, e o check do plano continua exigindo cobertura de cada critério; filtrar pelos ids do spec custaria mais caracteres no .js.",
      "alternative": "Não usar o plano antigo como base congelada quando o emit cai em cover-unknown (perderia a proteção do E77), ou só reclassificar como conteudo (a correção com nota ficaria impossível).",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Qual teto de tamanho para o roadmap-release.js neste card?",
      "decision": "279.900 caracteres LF (279.543 medidos em a9a6dad mais 357; estimativa de +300).",
      "basis": "DEC-005 pede o menor teto que o card precise; a folga até 284.500 é de 4.957 para 10 cards, com E81, E90 e E91 grandes.",
      "alternative": "Teto de 280.100, com folga maior para correções.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": [],
  "externalEffects": [],
  "removedTests": [],
  "edgeCases": [
    {
      "id": "C1",
      "input": "checkStdout da carga do plano não é JSON (ERR x) ou a carga não devolve emitExit.",
      "expected": "Continua falha infra, com as mesmas tentativas de hoje."
    },
    {
      "id": "C2",
      "input": "Plano antigo com id fora da regra no plan-coordinator.",
      "expected": "A pergunta de id-invalid fica com o texto de hoje."
    },
    {
      "id": "C3",
      "input": "Correção com nota que muda o texto ou os checks de uma tarefa commitada, além de covers.",
      "expected": "frozenTaskDiffs ainda acusa a tarefa e a parada plan-frozen-tasks segue igual."
    }
  ]
}
```
