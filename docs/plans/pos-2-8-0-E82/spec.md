# Spec E82 -- Autores conferem invariantes e campos da fonte

**Roadmap:** docs/plans/roadmap-pos-2-8-0/ (card E82; REQ-021, REQ-022; DEC-004, DEC-037, DEC-038)

## Intent

O plan-author passa a buscar os testes globais de invariantes e de enumerações antes de listar os arquivos das tarefas, e o spec-author passa a conferir item a item a lista de campos da fonte que o card ou a intake cita. As duas regras ficam presas por testes de contrato.

## Scope

- Dentro: `plugins/productivity-tools/agents/plan-author.md` (passo 2 do Process, :35), `plugins/productivity-tools/agents/spec-author.md` (passo 2 do Process, :33) e `plugins/productivity-tools/scripts/agent-contracts.test.mjs` (dois testes novos, no estilo de :100-110).
- Fora: `roadmap-release.js` e qualquer workflow; o porte agy (DEC-004); os demais agentes.
- Não fazer: não reescrever os passos existentes nem as frases que os testes de :68-145 já exigem; uma frase nova por agente, em inglês como o resto do arquivo.

## Design

**AC1 (plan-author).** No passo 2 de `plan-author.md:35`, antes de "Always read before deciding.", entra a frase (R1): "Before listing a task's files, Grep the repository for global tests of invariants and enumerations (tests that scan every file of a kind, or list every value of a set) that the change touches, and add those files to the task." Teste novo em `agent-contracts.test.mjs`: `section('plan-author.md', '## Process', '## Fixed rules')` contém a frase.

**AC2 (spec-author).** No passo 2 de `spec-author.md:33`, a frase (R1): "When the card or the intake cites a list of fields of a source, check that list item by item against the source and name in the Design where each item lands or why it is left out." Teste novo em `agent-contracts.test.mjs`: `section('spec-author.md', '## Process', '## Fixed rules')` contém a frase.

## Left for the plan

- Uma tarefa basta (dois `.md` e um teste). Rodar `node --test plugins/productivity-tools/scripts/agent-contracts.test.mjs` e `independence.test.mjs`/`spec-tool.test.mjs`, que também leem esses agentes.
- Gate do card: `node tools/gate/linux-run.mjs` (DEC-037, DEC-038). Nenhum teste é removido.

```json data
{
  "schema": "spec/1",
  "id": "E82",
  "title": "Autores conferem invariantes e campos da fonte",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dado o plan-author.md, quando lido, então manda buscar testes globais de invariantes e de enumerações antes de listar os arquivos {verify: test; evidence: node --test plugins/productivity-tools/scripts/agent-contracts.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dado o spec-author.md, quando lido, então manda conferir item a item a lista de campos da fonte {verify: test; evidence: node --test plugins/productivity-tools/scripts/agent-contracts.test.mjs}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Onde entram as regras novas e como o teste as prende?",
      "decision": "Uma frase no passo 2 do Process de cada agente; o teste exige a frase literal dentro da seção Process.",
      "basis": "O passo 2 é o da leitura do código, onde a busca e a conferência acontecem; frase literal segue o padrão dos testes E75/E76 do mesmo arquivo.",
      "alternative": "Regra em Fixed rules com teste por regex mais solta.",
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
      "input": "Card sem lista de campos da fonte.",
      "expected": "A regra do spec-author não se aplica; nada muda no Design."
    }
  ]
}
```
