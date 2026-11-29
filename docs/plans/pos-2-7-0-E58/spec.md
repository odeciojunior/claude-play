# Spec E58 -- Decisão do dono registrada como do dono

**Roadmap:** docs/plans/roadmap-pos-2-7-0/ (card E58 em `docs/plans/2026-11-29-roadmap-pos-2-7-0.md`; REQ-009, REQ-010, REQ-040, REQ-041; fonte SRC-08, issue #32)

## Intenção

Hoje, quando a spec de um entregável tem um ruling contra uma DEC vigente, o roadmap-release para com a ação `decision` e manda o dono "decidir e rodar de novo com a decisão em notes" (`roadmap-release.js:2715` e `:3377`). Na retomada, o spec-author anula o `contradicts` do ruling para passar pela parada de `stopOrCarry` (`:1185`). O registro grava então a escolha com `add-decision` (`:1030`), que sempre põe origem `executor`, status pendente e Contradiz `-` (`roadmap-tracker/scripts/roadmap.mjs:1180-1206`). A DEC contrariada continua vigente, e um item humano pede ao dono que ratifique o que ele já decidiu (issue #32).

Esta entrega fixa um caminho único (R1): **a decisão do dono entra no roadmap pelo roadmap-tracker, antes da retomada**. O workflow continua registrando só decisões do executor. A ação `decision` diz isso e deixa de sugerir decidir só em notes (REQ-010). A retomada não grava ruling para a escolha do dono, então não pede ratificação. A DEC contrariada fica marcada pelo próprio registro do tracker (§ 1, passo 2, "substituída por"), como pede o REQ-009 na sua segunda forma.

## Escopo

**Entra:**
- `plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js`: o texto e o modelo de notes da ação `decision` nos dois pontos (`:2715` e `:3377`), a regra comum das decisões registradas (`:2021`), uma regra nova nas "Fixed rules" da spec (`specRules`, `:2597-2603`) e um bloqueio novo na revisão da spec (`:2673`).
- `plugins/productivity-tools/agents/spec-author.md`: o passo 5 (`:36`), que hoje proíbe descartar um ruling já registrado.
- `plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs`: testes novos para AC1 e AC2.
- `plugins/productivity-tools/skills/roadmap-release/references/operator.md`: a linha da ação `decision` (`:28`), para não contradizer o novo `doNow`.

**Fica fora:**
- `roadmap-tracker/scripts/roadmap.mjs` e as referências do tracker: nenhum verbo ou opção nova (sem `--origin`, sem supersede pelo CLI). O tracker já registra decisões do dono por edição (§ 1), e o CLI não acrescenta linhas de origem `user` (`references/events/01-decision.md`, passo 1). A exceção é o `reject` do § 1, passo 2, que serve só a uma DEC do executor ainda pendente. Assim o E58 não entra na série do `roadmap.mjs` com o E61 (risco do card).
- `scripts/spec-tool.mjs` e o schema `spec/1`: sem campo `decidedBy` (R1).
- `roadmap-release-agy.py` e `roadmap-release-agy.test.mjs`: a paridade agy fica pendente (Paridade agy, abaixo).
- `tools/measure/fixtures/workflow-com-single/roadmap-release.js`: cópia congelada de uma versão antiga, lida como braço de medição por `tools/measure/review-loop.test.mjs` e `run-batch.test.mjs`; não acompanha o workflow atual.
- `recordCommands`, `rulingDecisions`, `recordVerdict` e `stopOrCarry` (bloco `pure`): não mudam. Um ruling com `contradicts` preenchido continua parando antes do plano, então nunca chega ao registro.
- Comentar ou fechar a issue #32: só o dono (DEC-007).

**Não fazer:**
- Não gravar decisão de origem do dono pelo workflow, nem marcar DEC alguma como substituída pelo workflow.
- Não mudar o texto dos critérios do card.
- Não executar agy, Antigravity, avaliação do context-mode, nem nada pago.
- Não passar do teto de R4.

## Design

**AC1 -- retomada depois da ação de decisão.** Três peças, no `roadmap-release.js`:

1. *Ação de decisão manda registrar antes.* Uma constante única `DECIDE`, declarada no corpo principal logo depois de `absFolder` (`:2154`, onde `RM` e `TARGET` já existem), com o sentido: "Para manter a decisão registrada, diga isso em notes. Para mudá-la, registre antes a decisão do dono com o roadmap-tracker em `${RM}decisions.md` no `${TARGET}` e faça o commit lá: uma DEC de origem user, e a DEC que ela substitui fica marcada como substituída por ela. Depois rode de novo citando essa DEC em notes. Sem o commit, o preflight para com o worktree de integração sujo (`:2071`, `:2089`). Esta execução registra só decisões do executor, então uma decisão dada só em notes seria gravada como do executor, pendente de ratificação." O texto sai em inglês, como os outros `doNow`. A parada da spec (`:2715`) passa a ser `The spec ... (${list}). ${DECIDE}`, e o padrão de `op('decision', ...)` (`:3377`), usado pelas paradas `decisao` das revisões sem `doNow` próprio, passa a ser `r.doNow || DECIDE`. O modelo de notes do `resumeWith` (`'<owner decision>'`, `:3377`) troca por um modelo que pede a DEC registrada pelo roadmap-tracker, ou a manutenção da DEC vigente. Continua entre `< >` para que `unfilledNotes` (`:1634`) recuse a retomada com o modelo sem resposta.
2. *A spec não grava a escolha do dono como ruling.* Uma regra nova em `specRules`, logo depois de "Record every external effect in externalEffects; never perform it.", diz três coisas. Um ruling contra uma decisão registrada ou um gate canônico mantém o `contradicts` preenchido. A instrução do dono só resolve esse ruling quando cita uma DEC registrada pelo roadmap-tracker, que pode existir só no `${TARGET}` (lida com `git -C "${wt}" show ${TARGET}:${RM}decisions.md`, porque o branch reaproveitado não é sincronizado antes da spec, `:2545`): então a spec cita essa DEC na prosa como base e descarta o ruling daquela escolha, mesmo que ele já tivesse id. Nenhum ruling registra uma decisão como do dono, e nenhum item de `needsPerson` pede para ratificá-la. O spec-author recebe a regra pelo `specRules` (`:2650`) junto com o `R_NOTE` (`:2574`). O passo 5 de `agents/spec-author.md` (`:36`) hoje diz "keep the ruling ids already registered; never renumber or drop one". Sem ajuste, o spec-author manteria o ruling com `contradicts` nulo, e `rulingDecisions` (`:1192`) gravaria a escolha do dono como do executor, que é o próprio bug da #32. O passo passa a dizer, em inglês: nunca renumerar; descartar só o ruling que uma DEC registrada pelo roadmap-tracker e citada no `ownerNote` resolve.
2b. *Os revisores leem as decisões do alvo.* A regra comum (`:2021`), que vale para todos os estágios (spec, plano, tarefa e final), passa de "Registered decisions (${RM}decisions.md and those cited in the PROJECT block, ...)" para algo como "Registered decisions (${RM}decisions.md, as committed on ${TARGET} when a branch copy is older, and those cited in the PROJECT block, ...)". Sem isso, a revisão da spec (`:2672`) e as seguintes leem o `decisions.md` antigo do branch reaproveitado, não veem a DEC registrada no alvo, e a retomada entra em laço.
3. *A revisão da spec barra o desvio.* Na lista "Blocks" da revisão da spec (`:2673`), depois de "an autonomous decision that contradicts a registered decision, or a canonical gate changed (decisao, critical);", entra: um ruling que registra uma decisão como do dono, ou cujo `contradicts` caiu sem uma DEC registrada pelo roadmap-tracker citada na instrução do dono (decisao, critical). A revisão usa `C()`, que traz a instrução do dono (`:2237`). Uma parada `decisao` nesse ponto volta à ação `decision` da peça 1.

Com essas peças, a retomada correta não tem ruling para a escolha do dono. O registro (`recordStatus`, que começa em `:2166`, chamada em `:2177` com `rulingDecisions(x.rulings)`) não emite `add-decision` nem `add-pending` de ratificação para ela. A DEC contrariada já está marcada pelo registro do tracker. Se a pessoa retomar sem registrar, a regra 2 e a revisão 3 mantêm o ruling contra a DEC, e a execução volta a parar com a ação da peça 1 em vez de gravar a decisão como do executor.

Testes em `flow.test.mjs`, no estilo de "AC5: a ruling that contradicts a registered decision stops the deliverable" (`:4537`), com `exec`, `specWith` e `ruling`:
- primeira execução com `ruling({ contradicts: 'DEC-12' })`: a ação `decision` de E1 traz no `doNow` o roadmap-tracker, `decisions.md` e o aviso de que a execução registra só decisões do executor, e o `resumeWith.notes.E1` é o novo modelo; o registro do bloqueio não tem `add-decision`;
- retomada com `notes: { E1: 'DEC-20, registrada pelo roadmap-tracker, substitui DEC-12' }` e uma spec sem ruling para a escolha: os comandos do registro não têm `add-decision` nem `add-pending` com ratificação, o prompt `E1:spec` traz a regra 2 (com o `git ... show` do alvo) e o prompt `E1:spec-review1` traz o bloqueio 3.

**AC2 -- texto da ação de decisão.** A constante `DECIDE` é a única fonte do texto nos dois pontos, e o modelo de notes deixa de ser `'<owner decision>'`. Testes em `flow.test.mjs`: nos dois caminhos (a parada da spec por `contradicts` e uma parada `decisao` vinda de revisão, sem `doNow` próprio), o `doNow` não contém "run again with the decision in notes", contém a etapa de registro pelo roadmap-tracker antes da retomada, e o modelo de notes do `resumeWith` não é `'<owner decision>'`. O teste existente "item 14: a closed BLQ yields a decision action and no correction round" (`:1618`) continua verde: o `doNow` próprio do BLQ fechado (`:2535`, "strategy revision") não muda. A linha `decision` do `operator.md` (`:28`) passa a dizer a mesma coisa: manter a DEC dizendo isso em `notes`, ou registrar a decisão pelo roadmap-tracker antes e citar a DEC em `notes`.

**Paridade agy (REQ-041).** Pendente com a issue #32. O agy tem cópias literais dos dois textos (`roadmap-release-agy.py:2368` e `:2716-2717`, com o modelo `'<owner decision>'`), além das próprias regras e da revisão da spec. Nada disso vem do bloco `pure` (`_pure_block`, `:185`), e as mudanças do E58 ficam fora do `pure`. A DEC-009 não autoriza agy para a #32 (agy só para #13, P08, #40, #15, #16 e o consumidor do E60). O fecho do E58 no tracker registra "paridade agy: pendente com a issue #32; roadmap-release-agy.py sem mudança".

**Tamanho (REQ-040, R4).** Medido na base `6eed4ec`: 277.232 caracteres LF (trava de 284.500 em `discovery-slices.test.mjs:125`, DEC-006). Um rascunho meu das peças 1 a 3 mediu +829. O rascunho do revisor, com as correções da rodada 1 (`:2021` e o commit em `DECIDE`), mediu +939. O teto é o de R4.

**Risco residual (fora dos critérios do card).** A ação `approve-ruling` (`:2722`, "To refuse, pass the decision in notes") e a `human-input` ("Provide the data (or the decision)") ainda podem levar uma escolha do dono a virar ruling do executor. O E58 não as muda: os critérios tratam só da ação `decision`. Fica para registro como pendência no fecho.

## Deixado para o plano

- A redação final, em inglês, de `DECIDE`, do novo modelo de notes, da regra 2, da regra comum de `:2021`, do passo 5 do `spec-author.md` e do bloqueio 3, dentro do teto de R4 e casando com as expressões dos testes.
- Os nomes e as expressões exatas dos testes novos em `flow.test.mjs`, e qual revisão (plano, tarefa ou final) devolve a parada `decisao` sem `doNow` no teste de AC2.
- Se a mudança do `operator.md` ganha uma asserção em `docs.test.mjs` (opcional; a evidência dos critérios é o `flow.test.mjs`).
- O plano roda isolados `flow.test.mjs`, `docs.test.mjs`, `prompts.test.mjs`, `review.test.mjs` e `discovery-slices.test.mjs` (tamanho), todos em `plugins/productivity-tools/skills/roadmap-release/workflow/`. A suíte completa (G1) fica com o orquestrador.

```json data
{
  "schema": "spec/1",
  "id": "E58",
  "title": "Decisão do dono registrada como do dono",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dada uma retomada depois de uma ação de decisão, quando o registro é gerado, então ele não pede ratificação de uma decisão do dono e marca a DEC contrariada, ou manda registrar pelo tracker antes {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dada a ação de decisão, quando ela é mostrada, então não sugere decidir em notes sem a etapa de registro {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Gravar a decisão do dono como do dono (campo de origem) ou mandar registrar pelo tracker antes de retomar?",
      "decision": "Registrar pelo roadmap-tracker antes de retomar. Uma constante DECIDE é o texto da ação decision em roadmap-release.js:2715 e :3377: manter a DEC dizendo isso em notes, ou registrar antes, pelo roadmap-tracker, a DEC de origem user no TARGET, com a DEC substituída marcada, fazer o commit lá e citá-la em notes. O texto avisa que a execução registra só decisões do executor. O modelo de notes deixa de ser '<owner decision>'. As specRules mandam manter o contradicts até a instrução citar a DEC registrada (lida por git show TARGET:RM/decisions.md), descartar o ruling daquela escolha mesmo que já tivesse id, e não pedir ratificação em needsPerson. O passo 5 de agents/spec-author.md passa a permitir descartar só esse ruling. A revisão da spec barra, como decisao crítica, um ruling que grava decisão do dono ou que perdeu o contradicts sem essa DEC. O workflow continua gravando só decisões do executor.",
      "basis": "REQ-009 e REQ-010 aceitam as duas formas, e a sugestão 3 da issue #32 é o mínimo. O card avisa que não há como provar que a nota veio do dono: o caminho do tracker põe a prova no próprio registro (origem user, feito pelo dono ou por seu delegado), em vez de confiar no texto de notes. O § 1 do roadmap-tracker já registra a decisão do dono e a substituição por edição, e o CLI não acrescenta linhas de origem user (events/01-decision.md, passo 1; o reject do passo 2 serve só a uma DEC do executor pendente). Não muda roadmap.mjs, spec-tool nem o schema spec/1, e custa cerca de 940 caracteres no .js (rascunho do revisor).",
      "alternative": "Campo decidedBy: owner no ruling, aceito pelo spec-tool quando há notes, com rulingDecisions passando contradicts e a origem, e recordCommands chamando add-decision --contradicts mais um --origin user com supersede novo no roadmap.mjs (sugestões 1 e 2 da issue). Muda o schema, o spec-tool, o CLI do tracker (mesmo arquivo do E61) e o .js, toma a nota como prova da origem e gasta mais da folga de 7.268 dividida com o E59.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Como o spec-author e os revisores da retomada veem a DEC que o dono registrou no alvo, se o branch do entregável é reaproveitado sem sincronizar?",
      "decision": "A regra das specRules diz que a DEC citada na instrução do dono pode existir só no TARGET e manda lê-la com git -C <wt> show <TARGET>:<RM>decisions.md. A regra comum de roadmap-release.js:2021, que vale para todos os estágios, passa a dizer que as decisões registradas são as de RM/decisions.md como estão commitadas no TARGET quando a cópia do branch é mais antiga. O workflow não sincroniza o branch antes da spec, e a ação não pede ao operador que faça merge do alvo no branch.",
      "basis": "O setup reaproveita o worktree e o branch existentes sem merge do alvo (roadmap-release.js:2545). O registro do roadmap roda no worktree de integração, que está no alvo (:1883 e recordStatus, :2166-2224). Sem a mudança em :2021, as revisões (spec em :2672, plano, tarefa e final) leem o decisions.md antigo do branch, não veem a DEC e a retomada entra em laço. Ler pelo alvo não muda o branch e custa cerca de 56 caracteres.",
      "alternative": "Pedir na ação decision que o operador faça merge do alvo no branch do entregável antes de retomar, ou sincronizar o branch no setup: muda o fluxo de sincronização e o que a revisão conta em TARGET..HEAD.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Manter a DEC vigente (o dono recusa o ruling) também exige uma etapa de registro?",
      "decision": "Não. Para manter a decisão registrada basta dizer isso em notes. A spec reescreve o ruling para seguir a DEC vigente, sem contradicts. A etapa de registro vale só para mudar a decisão.",
      "basis": "Manter não é decisão nova e não muda decisions.md. REQ-010 proíbe decidir em notes sem registro, e manter não decide nada novo. A ação approve-ruling já aceita a recusa em notes (roadmap-release.js:2722).",
      "alternative": "Exigir uma linha de log ou ratificação pelo tracker também para manter a DEC: um passo a mais sem efeito no estado das decisões.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Qual o teto de tamanho que as tarefas do E58 podem usar no roadmap-release.js?",
      "decision": "Acréscimo de no máximo 1.100 caracteres LF sobre os 277.232 medidos em 6eed4ec: o arquivo fica em até 278.332 depois do E58. Passar de 1.320 (teto + 20%, arquivo acima de 278.552) volta ao delegado. Se não couber, enxuga-se a redação; o teto não sobe por ajuste de texto.",
      "basis": "DEC-006 e DEC-015 pedem o teto na spec, aprovado pelo delegado opus. O delegado fixou este teto na revisão da spec, rodada 1. O rascunho do revisor, com as correções da rodada 1, mediu +939. Com 1.100, ficam ao menos 6.168 caracteres até 284.500 para o E59, que vem em série no mesmo arquivo (DEC-008).",
      "alternative": "Teto de 1.000, proposto na primeira versão da spec sobre um rascunho de +829, antes das correções da rodada 1.",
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
      "input": "Retomada com notes que dão a decisão do dono sem citar uma DEC registrada pelo roadmap-tracker, ou com o modelo entre < > sem resposta.",
      "expected": "Com o modelo sem resposta, unfilledNotes (roadmap-release.js:1634) recusa a execução, como hoje. Sem DEC citada, a spec mantém o contradicts do ruling, ou a revisão da spec dá decisao crítica, e a execução para de novo com a ação decision, sem gravar a escolha como decisão do executor."
    },
    {
      "id": "C2",
      "input": "Retomada com notes que mantêm a DEC vigente.",
      "expected": "A spec segue a DEC sem contradicts e sem ruling contra ela. O registro não grava nada para essa escolha, e o plano é escrito."
    },
    {
      "id": "C3",
      "input": "A spec tem dois rulings com contradicts, e a instrução do dono cita uma DEC registrada só para um deles.",
      "expected": "O ruling resolvido pela DEC citada é descartado. O outro mantém o contradicts, e a execução para de novo com a ação decision."
    },
    {
      "id": "C4",
      "input": "O dono registra a DEC no decisions.md do worktree de integração do TARGET, sem commit, e retoma.",
      "expected": "O preflight para com o worktree de integração sujo (roadmap-release.js:2071 e :2089, ação dirty). Por isso DECIDE manda fazer o commit no TARGET."
    },
    {
      "id": "C5",
      "input": "Ação decision que não vem da parada da spec: uma parada decisao de revisão (plano, tarefa ou final) sem doNow próprio, ou um card com {verify: blocked BLQ-n} e BLQ-n fechado no roadmap.",
      "expected": "A parada de revisão usa DECIDE, com a etapa de registro. No BLQ fechado, o doNow próprio (roadmap-release.js:2535, revisão da estratégia) não muda e só o modelo de notes do resumeWith troca. O novo modelo pede uma DEC registrada pelo roadmap-tracker e não combina com esse doNow, que pede uma revisão da estratégia; a divergência fica aceita porque esse doNow não muda."
    }
  ]
}
```
