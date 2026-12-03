# Plano E82 -- Autores conferem invariantes e campos da fonte

**Roadmap:** docs/plans/roadmap-pos-2-8-0/

Card de prosa em dois agentes do productivity-tools, numa só tarefa (REQ-021, REQ-022).

## Tarefas

### Tarefa 1: Regras de conferência nos autores e testes de contrato

**Teste primeiro.** Em `plugins/productivity-tools/scripts/agent-contracts.test.mjs`, depois dos testes `E76`, acrescentar dois testes `E82` com a função `section` já existente no arquivo. Rodar, ver falhar, editar os agentes e rodar de novo.

| Teste | Arquivo | Trecho | Frase exigida |
|---|---|---|---|
| `E82 AC1` | `plan-author.md` | de `## Process` a `## Fixed rules` | F1 |
| `E82 AC2` | `spec-author.md` | de `## Process` a `## Fixed rules` | F2 |

- F1, acrescentada ao fim do passo 2 de `plan-author.md`: `Before listing the files of a task, search the repository for global tests of invariants and of enumerations (a test that counts, lists or scans what the task touches) and put each one that applies in the task.`
- F2, acrescentada ao fim do passo 2 de `spec-author.md`: `When the source lists fields (a table, a schema, an enumeration), check that list item by item and say in the Design where each item lands.`

**Commit.** `feat(productivity-tools): E82 autores conferem invariantes e campos da fonte`.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E82",
  "title": "Autores conferem invariantes e campos da fonte",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-8-0/",
  "constraints": ["Trabalhar só no worktree do card.", "Sem porte agy (DEC-004) e sem bump de versão (DEC-042)."],
  "tasks": [
    {
      "n": 1,
      "title": "Regras de conferência nos autores e testes de contrato",
      "deps": [],
      "files": {
        "create": [],
        "modify": ["plugins/productivity-tools/agents/plan-author.md", "plugins/productivity-tools/agents/spec-author.md"],
        "test": ["plugins/productivity-tools/scripts/agent-contracts.test.mjs"]
      },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": ["AC1", "AC2", "C1"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 0, "reasoning": 0, "blast": 1, "verifiability": 0 },
      "checks": [
        { "cmd": "node --test plugins/productivity-tools/scripts/agent-contracts.test.mjs", "expect": "exit 0" },
        { "cmd": "node tools/gate/linux-run.mjs", "expect": "exit 0" }
      ]
    }
  ],
  "evidence": [
    { "ac": "AC1", "kind": "test", "command": "node --test plugins/productivity-tools/scripts/agent-contracts.test.mjs", "external": false, "externalDedupe": null, "blq": null },
    { "ac": "AC2", "kind": "test", "command": "node --test plugins/productivity-tools/scripts/agent-contracts.test.mjs", "external": false, "externalDedupe": null, "blq": null }
  ],
  "rulings": [],
  "needsPerson": []
}
```
