# Spec E79 -- Revisão final e lista de commits pelo pacote de revisão

**Roadmap:** docs/plans/roadmap-pos-2-8-0/ (card E79; REQ-014, REQ-062, REQ-063, REQ-068, REQ-084, REQ-097, REQ-101; DEC-004, DEC-005, DEC-008, DEC-013)

## Intent

A revisão final e a revisão de tarefa fora da rodada restrita passam a ler o pacote de `review-package.mjs` em vez de um diff cru (`git diff TARGET...HEAD`, `git log -p`). A ação de autorização externa deixa de listar como "to run before it on resume" uma tarefa local sem arquivos que já fechou nesta execução.

## Scope

- Dentro: `plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js` (`buildTaskReviewPrompt` :666-677, `opTasks` :2960-2965 e a chamada :3032, linha `Diff:` da revisão final :3145); `plugins/productivity-tools/agents/task-reviewer.md` (linha do `Range:`, :58); o braço `tools/measure/arms/final-review-atual.md` e o preenchimento dele em `tools/measure/run-batch.mjs` (`buildFinalLoopScript`, :1242-1249, e a chamada :2519); os testes que hoje afirmam o texto antigo; uma linha em Open gaps de `plugins/productivity-tools/README.md`.
- Fora: `roadmap-release-agy.py` (DEC-004); `agents/final-reviewer.md` (E83, DEC-014); `coordinator.js` (C3a); a revisão do sync tardio (:3302) e a de conflitos.
- Não fazer: não acrescentar, remover nem reordenar chamada de agente; não mexer nos goldens de tarefa do harness (`GOLDEN_SINGLE_TASK_A`, `GOLDEN_TASK_LOOP_*`); não dividir o `.js` (DEC-023).

Tamanho do `.js`: 279.407 caracteres LF medidos em `3e543b2` (igual a `c0bfe3c`). Estimativa do card: cerca de +125. Teto: 279.550 (R5).

Caminho feliz (DEC-008, decisão 022 do pós-2.7.0): o card não acrescenta, remove nem reordena chamada contada. Muda só o texto de dois prompts do caminho feliz (`Diff:` da revisão final e `Range:` da revisão de tarefa); o revisor passa a rodar o script do pacote e ler o arquivo por páginas em vez de ler a saída do git. O delegado avalia o lote antes de publicar, como a DEC-008 manda.

## Design

**AC1 (revisão final).** Em `roadmap-release.js:3145` a linha passa a `Diff: node "${pluginRoot}/scripts/review-package.mjs" "${wt}" ${sync.targetTip} HEAD "${WT}/_tmp/${E}-final-${lens}.diff"` (R1, R2). A base é a ponta do alvo que o sync acabou de mesclar, ancestral de HEAD; `final-reviewer.md` já manda usar o pacote e ler por páginas, e a medida `commitsInRange` dele usa a base dessa linha. O braço `final-review-atual.md` é recopiado do workflow (linha `Copied from` com o commit novo), com `{{pluginRoot}}` e `{{diffPath}}` a mais; `buildFinalLoopScript` os preenche (`opts.pluginRoot`, com `<plugin>` quando ausente; `diffPath` em `<pasta-pai do sandbox>/_tmp/E5-final.diff`, fora do worktree), e a chamada :2519 passa `pluginRoot: plugin.installPath` (R4). Ajustes: a lista de placeholders em `run-batch.test.mjs` (teste B3) e a asserção de `review-loop.test.mjs:392`. Teste novo em `prompts.test.mjs`: o prompt `E1:final-1-r1` de uma execução simulada tem `review-package.mjs` com a base do sync e não tem `diff ...HEAD`; como esse prompt só sai do fluxo, o teste reusa o executor simulado de `flow.test.mjs` (extraído para `workflow/fixtures/` se preciso), e a evidência continua `prompts.test.mjs`.

**AC2 (lista na ação de autorização).** `opTasks(held, committed, alsoHeld, from = 0)` filtra "to run before it on resume" com `x.n >= from`; a chamada no laço (:3032) passa `t.n`, porque toda tarefa anterior a `t` já passou nesta execução; a chamada tardia (:2973) fica com 0 (R3). O caso do E55 (`heldT1T3`, "to run before it on resume: T2") continua igual. Em `flow.test.mjs:2841` o teste "a local task with no files that ran leaves no commit to name" ganha `assert.doesNotMatch(a.doNow, /before it on resume/)`.

**AC3 (revisão de tarefa).** `buildTaskReviewPrompt` (:671) passa a `Range: ${ctx.diffPath ? `node "${ctx.pluginRoot}/scripts/review-package.mjs" "${w}" ${rr ? ctx.was.head : ctx.start} HEAD "${ctx.diffPath}"` : `git -C "${w}" log -p ${ctx.start}..HEAD`}`. O produto sempre passa `diffPath` e `pluginRoot` (:3086), então nenhum prompt do workflow usa `git log -p`; só os contextos do harness sem `diffPath` mantêm o texto antigo (R6). `task-reviewer.md:58` passa a dizer que o `Range:` é o comando do pacote (base = início da tarefa; em `restricted`, a cabeça da rodada anterior). Testes com o texto antigo passam a afirmar o pacote: `prompts.test.mjs:237-238` (contexto com `diffPath` e `pluginRoot`), `review.test.mjs:567-584`, `flow.test.mjs:2045` (`rerunRange` reconhece ` p HEAD "`) e `flow.test.mjs:5437-5446`.

**AC4 (lacuna agy).** Novo item em Open gaps de `plugins/productivity-tools/README.md`: in agy, the final review still reads the raw diff, the task review outside the restricted round still uses `git log -p`, and `committed_before` still lists a closed local task with no files as to run before (C3b); this half of the pair was not ported (DEC-004).

## Left for the plan

- Ordem sugerida: AC2, AC3, AC1 (o braço recopia depois do commit da linha `Diff:`), AC4.
- Medir o `.js` depois de cada tarefa que o toca; o gate do card é `node tools/gate/linux-run.mjs` (DEC-037, DEC-038); a suíte inteira não roda no Windows.
- Nenhum teste é removido; os testes de texto antigo são reescritos e a integridade de testes deve vê-los como alterados, não apagados.

```json data
{
  "schema": "spec/1",
  "id": "E79",
  "title": "Revisão final e lista de commits pelo pacote de revisão",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dada uma entrega com commits, quando a revisão final é lançada, então o prompt manda ler o arquivo do review-package.mjs e não um diff cru {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dada uma tarefa local sem arquivos já fechada, quando a ação de autorização externa é mostrada, então ela não aparece como tarefa a rodar antes na retomada {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    },
    {
      "id": "AC3",
      "text": "Dada uma revisão de tarefa fora da rodada restrita, quando o prompt é montado, então manda ler o arquivo do review-package.mjs e não usa git log -p {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs}"
    },
    {
      "id": "AC4",
      "text": "Dado o README do productivity-tools, quando lido depois do merge, então a seção Open gaps cita a lacuna agy do C3b e o par agy que não foi portado {verify: human; evidence: delegado (opus) confere plugins/productivity-tools/README.md e cita no log.md do roadmap}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Qual base o pacote da revisão final usa?",
      "decision": "sync.targetTip, a ponta do alvo que o sync mesclou, ancestral de HEAD.",
      "basis": "review-package.mjs recusa base que não é ancestral da ponta; o nome do alvo pode ter andado depois do sync (repositório compartilhado), e a ponta mesclada dá o mesmo intervalo que TARGET...HEAD no caso comum.",
      "alternative": "O nome do alvo (TARGET) como base, ou um git merge-base no prompt.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Onde o pacote da revisão final é gravado?",
      "decision": "${WT}/_tmp/${E}-final-${lens}.diff, um arquivo por lente, sobrescrito a cada rodada.",
      "basis": "As duas lentes de card crítico rodam em paralelo e não podem gravar o mesmo arquivo; as rodadas são em série; _tmp fica fora do worktree, como os pacotes de tarefa (:3086).",
      "alternative": "Um arquivo por lente e rodada.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Como tirar a tarefa local sem arquivos já fechada da lista de tarefas a rodar antes?",
      "decision": "opTasks ganha o corte from (padrão 0); a parada no laço passa t.n, porque toda tarefa anterior já passou nesta execução.",
      "basis": "É a menor mudança (cerca de 20 caracteres) e mantém o caso do E55 e o caminho tardio (:2973), onde as tarefas anteriores não feitas ainda rodam na retomada.",
      "alternative": "Uma lista closed separada passada a opTasks, ou tirar a frase inteira como o texto do P14 sugere (perderia a informação certa do caminho tardio).",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Como manter a paridade do braço congelado da revisão final?",
      "decision": "Recopiar final-review-atual.md do workflow com {{pluginRoot}} e {{diffPath}} e preenchê-los em buildFinalLoopScript; final-reviewer.md fica intocado.",
      "basis": "armMatches compara o braço com o workflow e o teste B3 de run-batch.test.mjs fica vermelho sem a recópia; final-reviewer.md já cobre o pacote e é do E83 (DEC-014).",
      "alternative": "Deixar o braço defasado (comparação inconclusiva e G1 vermelho).",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Qual teto de tamanho para o roadmap-release.js neste card?",
      "decision": "279.550 caracteres LF (279.407 medidos mais cerca de 143; estimativa de +125).",
      "basis": "DEC-005 pede o menor teto que o card precise; sobram cerca de 4.950 até 284.500 para os outros 10 cards da série.",
      "alternative": "Teto de 279.700, com folga maior para correções.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "O que fazer com os contextos do harness de medida que montam a revisão de tarefa sem diffPath?",
      "decision": "buildTaskReviewPrompt usa o pacote quando o contexto traz diffPath e cai no git log -p só sem ele; o produto sempre o passa (:3086), e o harness e os goldens de tarefa ficam como estão.",
      "basis": "Passar pluginRoot e diffPath em run-batch.mjs:1446-1455 e :1199-1205 poria o caminho absoluto do plugin no golden GOLDEN_SINGLE_TASK_A, que exige nenhum caminho Windows; o custo não cabe num card enxuto.",
      "alternative": "Mudar o harness e recalcular os goldens de tarefa.",
      "costIfWrong": "medium",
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
      "input": "O alvo anda depois do sync da revisão final.",
      "expected": "O pacote usa a ponta mesclada (sync.targetTip) e review-package.mjs não falha por base não ancestral."
    },
    {
      "id": "C2",
      "input": "Card crítico com as lentes correctness e security em paralelo.",
      "expected": "Cada lente grava o próprio arquivo de pacote."
    },
    {
      "id": "C3",
      "input": "Replano declara externa uma tarefa já commitada (caminho tardio, :2973) com tarefa local pendente antes da retida.",
      "expected": "A pendente continua em to run before it on resume."
    }
  ]
}
```
