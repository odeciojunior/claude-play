# Spec E78 -- Decisão do dono gravada como do dono em approve-ruling e human-input

## Intent

O E58 do pós-2.7.0 fez a ação `decision` mandar registrar a decisão do dono pelo roadmap-tracker antes da retomada (`DECIDE`, `roadmap-release.js:2156`). As ações `approve-ruling` (`:2725`, "To refuse, pass the decision in notes") e `human-input` (`:2713`, "Provide the data (or the decision)") ainda pedem a decisão só em notes, e a regra da spec (`:2604`) faz dela um ruling do executor (REQ-012, REQ-102, #32). Além disso, `DECIDE` pede "say so in notes" para manter a DEC, sem o ID que `:2604` exige (item 15, DEC-025, REQ-060). Card da série do `.js` (DEC-005, DEC-006, REQ-062).

## Scope

- Dentro: um texto único do passo de registro pelo roadmap-tracker (origem `user`, Contradiz citando a DEC contrariada, commit no alvo, retomada citando a DEC) usado por `decision`, `approve-ruling` (recusa) e `human-input` (decisão); `DECIDE` pede o ID da DEC também para manter; linhas de `references/operator.md`; lacuna agy no README.
- Fora: porte ao agy (`roadmap-release-agy.py:2572-2590`, DEC-004); as ações `human-input` de tarefa externa (`:2949`, `:2989`), que não tratam decisão; gravar a DEC pelo próprio workflow.
- Não fazer: dividir o `.js` (DEC-023); mudar texto de prompt de agente (nenhum braço de `tools/measure/arms` muda); rodar a suíte inteira no Windows. O gate do card é `node tools/gate/linux-run.mjs`.

## Design

**Tamanho (REQ-062).** Medido em `f025e57`: 279.309 caracteres LF; trava 284.500. Teto do card: +250 (máximo 279.559), ver R1. Estimativa do acréscimo: cerca de +100, porque o passo vira uma constante reaproveitada pelas três ações.

**AC1 (recusa em approve-ruling).** Antes de `DECIDE` (`:2156`) nasce `OWNER_DEC`: registrar a decisão do dono com o roadmap-tracker em `${RM}decisions.md` no `${TARGET}` e commitar (DEC de origem `user`, Contradiz citando a DEC que ela contraria, a DEC substituída marcada como substituída), depois rodar de novo citando essa DEC em notes; esta execução só grava decisões do executor. `DECIDE` passa a ser "To keep ... To change it, ${OWNER_DEC}". No `doNow` de `approve-ruling` (`:2725`), "To refuse, pass the decision in notes" vira "To refuse, ${OWNER_DEC}"; o `resumeWith` segue sem `approveRulings` e sem modelo de notes. Na retomada citando a DEC, a regra de `:2604` já faz a spec citar a DEC e largar o ruling, e nenhum `add-decision` sai (molde do teste `E58 AC1: a resume citing the recorded DEC`, `flow.test.mjs:4694`). Testes novos em `flow.test.mjs`, junto ao `AC7` (`:4744`): o `doNow` de `approve-ruling` cita roadmap-tracker, origem `user` e a DEC contrariada; a retomada com a DEC em notes não grava `add-decision`.

**AC2 (human-input).** O `doNow` de `:2713` vira "Provide the data and run again passing it in notes; for a decision, ${OWNER_DEC}", mantendo a frase de segredos (teste `item 7`, `:1743`) e o modelo `<owner answer>`. Teste novo: com `needsPerson` bloqueante, o `doNow` traz o passo de registro com origem `user`; a retomada citando a DEC não grava `add-decision`.

**AC4 (ID da DEC para manter).** O início de `DECIDE` passa a pedir que notes cite o ID da DEC registrada também para mantê-la. `assertDecideStep` (`flow.test.mjs:4644`) ganha essa asserção, que cobre a parada da spec e a da revisão (fonte única, `:4665`). O modelo `DECIDE_NOTES` não muda.

**AC3 (lacuna agy).** Em `plugins/productivity-tools/README.md`, Open gaps (`:89`), o item "the owner's choice is recorded as a ruling of the executor (#32)" vira a lacuna agy do C2: no agy, `approve-ruling` e `human-input` ainda pedem a decisão só em notes e a parada de decisão (`roadmap-release-agy.py:2578`) não manda registrar pelo tracker nem pede o ID da DEC; esse par não foi portado (DEC-004). Em `references/operator.md`, as linhas `decision` (`:29`), `human-input` (`:30`) e `approve-ruling` (`:38`) recebem o mesmo passo; `docs.test.mjs:53` e o teste `E58 AC2: operator.md` (`flow.test.mjs:4674`) continuam passando. O delegado opus confere e cita no `log.md`.

## Left for the plan

Texto exato de `OWNER_DEC` em inglês (o termo do Contradiz no tracker é a coluna de `add-decision --contradicts`); medir o tamanho depois da edição e registrar no plano.

```json data
{
  "schema": "spec/1",
  "id": "E78",
  "title": "Decisão do dono gravada como do dono em approve-ruling e human-input",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dada a recusa de um ruling pelo dono em approve-ruling, quando a retomada registra a decisão, então ela fica com origem do dono e Contradiz cita a DEC contrariada {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dada uma decisão do dono vinda de human-input, quando registrada, então tem origem do dono {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    },
    {
      "id": "AC3",
      "text": "Dado o README do productivity-tools, quando lido depois do merge, então a seção Open gaps cita a lacuna agy do C2 e o par agy que não foi portado {verify: human; evidence: delegado (opus) confere plugins/productivity-tools/README.md e cita no log.md do roadmap}"
    },
    {
      "id": "AC4",
      "text": "Dada uma entrega parada na ação decision, quando o texto da ação é montado, então ele pede que notes cite o ID da DEC registrada também para mantê-la {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Qual o teto de tamanho do roadmap-release.js neste card?",
      "decision": "Até 250 caracteres LF a mais sobre os 279.309 medidos em f025e57 (máximo 279.559); passar 20% disso volta ao delegado.",
      "basis": "DEC-005 pede teto por spec; folga de cerca de 5.190 para 12 cards, média perto de 430, com E81, E90 e E91 grandes; uma constante reaproveitada pelas três ações estima cerca de +100.",
      "alternative": "Teto de 430 (a média), que tira folga dos cards grandes.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Como a decisão do dono ganha origem do dono em approve-ruling e human-input?",
      "decision": "O texto das duas ações manda registrar pelo roadmap-tracker (origem user, Contradiz citando a DEC contrariada) e commitar no alvo antes da retomada, que cita a DEC em notes; o mesmo texto de DECIDE, numa constante.",
      "basis": "Risco do card: não há prova de que a nota veio do dono, então vale a regra do E58 do pós-2.7.0; a regra da spec (:2604) já resolve um ruling com DEC citada.",
      "alternative": "O workflow gravar a nota como DEC de origem user, sem prova de autoria.",
      "costIfWrong": "medium",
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
      "input": "Retomada de approve-ruling com approveRulings e sem notes.",
      "expected": "Segue como hoje: o plano é escrito e nenhuma DEC é pedida."
    },
    {
      "id": "C2",
      "input": "Retomada de human-input com dado comum (não decisão) em notes.",
      "expected": "Segue como hoje: a nota vai ao autor da spec sem exigir DEC."
    }
  ]
}
```
