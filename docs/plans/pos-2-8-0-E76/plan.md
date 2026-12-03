# Plano E76 -- Implementer grava scripts por escrita e teste externo é conferido antes da cota

Card de prosa em agentes do productivity-tools, numa só tarefa (REQ-009, REQ-010, REQ-082, e a pendência do achado 2 da revisão do E75). Todo o trabalho acontece no worktree do card.

## Tarefas

### Tarefa 1: Regras de prosa nos agentes e testes de contrato

**Teste primeiro.** Acrescentar testes com prefixo `E76` em `plugins/productivity-tools/scripts/agent-contracts.test.mjs`, depois de `agent-contracts.test.mjs:110`, usando o `read` de `agent-contracts.test.mjs:8`. Rodar o comando do arquivo, ver falhar, editar os agentes e rodar o mesmo comando até passar.

| Teste | Arquivo conferido | O que confere |
|---|---|---|
| `E76 AC1` | `implementer.md` | o trecho entre `## Implementation mode` e `## Fix mode` contém a frase F1 inteira |
| `E76 AC2` | `plan-author.md`, `task-reviewer.md` | F2 no trecho a partir de `## Fixed rules`; F4 no trecho entre `## Rules for every mode` e `## Reading a range` |
| `E76 AC3` | `plan-author.md` | F3 no trecho a partir de `## Fixed rules` |
| `E76 qualificador` | `spec-author.md`, `plan-author.md` | cada um contém F5 |

**Frases, texto exato e posição.**

- F1, item novo de `## Implementation mode`, logo depois de `implementer.md:28` (a regra de `git add`, `implementer.md:28`, e as vizinhas ficam intactas):
  `- Write scripts and helper files with the Write tool (or Edit), never with a heredoc or `` `echo >` `` in Bash.`
- F2 e F3 formam um só item novo em `## Fixed rules`, logo depois de `plan-author.md:48` (regra de tarefa externa):
  - F2: `A task that runs an external test lists in its `` `checks` `` the verification of each ruling the test exercises, one by one.`
  - F3: `A task that spends quota (a paid API, an external test) is preceded by a cheap probe task (one minimal call or a dry-run) that checks credential, target and format first.`
- F4, item novo em `## Rules for every mode`, logo depois de `task-reviewer.md:31`:
  `- In an external test, check the reported result ruling by ruling and treat a ruling without its verification as a defect.`
- F5, qualificador acrescentado logo depois de `never re-read a file already read in this call`, em `spec-author.md:33` e `plan-author.md:35`, sem alterar o resto da linha:
  `never re-read a file already read in this call (code of the repository; your own `` `output` `` may be re-read to fix a `` `check` `` error)`

O teste `E75 AC3` (`agent-contracts.test.mjs:100`) continua passando sem alteração (caso C1).

**Conferências finais.** Rodar o lint do plugin e o gate do card no container (DEC-037, DEC-038). Não há `release.config.json` commitado neste roadmap.

**Commit.** `feat(productivity-tools): E76 scripts por escrita e sonda antes da cota`, só com os cinco arquivos da tarefa.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E76",
  "title": "Implementer grava scripts por escrita e teste externo é conferido antes da cota",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-8-0/",
  "constraints": [
    "Trabalhar só no worktree do card.",
    "Não editar a pasta do roadmap.",
    "Fora do escopo: roadmap-release.js e o resto do workflow, porte agy (DEC-004) e bump de versão (DEC-042).",
    "Frases curtas, dentro dos orçamentos de prosa dos agentes.",
    "Repositório público: nenhum caminho de perfil de usuário nos arquivos.",
    "A frase 'never re-read a file already read in this call' permanece; o qualificador vem depois dela."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "Regras de prosa nos agentes e testes de contrato",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/agents/implementer.md",
          "plugins/productivity-tools/agents/plan-author.md",
          "plugins/productivity-tools/agents/task-reviewer.md",
          "plugins/productivity-tools/agents/spec-author.md"
        ],
        "test": [
          "plugins/productivity-tools/scripts/agent-contracts.test.mjs"
        ]
      },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": [
        "AC1",
        "AC2",
        "AC3",
        "C1"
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
          "cmd": "node --test plugins/productivity-tools/scripts/agent-contracts.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools",
          "expect": "exit 0"
        },
        {
          "cmd": "node tools/gate/linux-run.mjs",
          "expect": "exit 0"
        }
      ]
    }
  ],
  "evidence": [
    {
      "ac": "AC1",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/scripts/agent-contracts.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/scripts/agent-contracts.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC3",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/scripts/agent-contracts.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Em quantas tarefas dividir o card, que toca cinco arquivos?",
      "decision": "Uma só tarefa, com os quatro agentes e o arquivo de testes de contrato.",
      "basis": "ownerNote (uma só tarefa, card de prosa em agentes); as edições são de uma linha e compartilham o mesmo arquivo de teste.",
      "alternative": "Uma tarefa por critério de aceite, em série sobre o mesmo arquivo de teste.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Como escrever no plan-author as regras de conferência ruling a ruling e de sonda barata?",
      "decision": "Um só item em Fixed rules, com as duas frases, logo depois da regra de tarefa externa.",
      "basis": "Spec, Design (AC3 na mesma regra, perto de plan-author.md:48) e ruling R2 da spec.",
      "alternative": "Dois itens separados em Fixed rules.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
