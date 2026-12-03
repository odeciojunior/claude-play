# Plano E75 -- Sessão medida e specs e planos mais curtos

Duas tarefas, a medida primeiro (REQ-077, REQ-104), depois o texto dos agentes (REQ-008). Todo o trabalho é feito no worktree do card.

## Tarefas

### Tarefa 1: Duração e contagem por ferramenta em session-metrics

Cobre AC1, AC2, C1 e C2. Testes primeiro em `tools/measure/session-metrics.test.mjs`, com transcript montado em pasta temporária (modelo: `session-metrics.test.mjs:335`), ids de sessão no padrão fabricado já usado no arquivo (a varredura de privacidade de `session-metrics.test.mjs:312` continua verde). As fixtures de `tools/measure/fixtures/transcripts/` não mudam.

Testes novos:

- `E75 AC1: duration_ms sums max-min timestamp per session, over main and agents`: execução com duas sessões (via `runs`), `timestamp` conhecidos, com o menor ou o maior de uma sessão vindo de um agente e uma linha de `timestamp` inválido; a pausa entre as sessões não conta.
- `E75 C1: duration_ms is null without any timestamp`: sobre as fixtures atuais.
- `E75 AC2: counts tool_use by name, once per id, in main and agents`: sessão com Bash, Read e Agent e um `tool_use` repetido em duas linhas; confere `main.toolCalls` e `toolCalls` da execução como `{ Bash, Read, Agent }`, somando um agente.

Implementação em `tools/measure/session-metrics.mjs`:

- No laço de `session-metrics.mjs:154`, contar todo `tool_use` por `name`, desduplicado por `id`, em `toolCalls`; `agentCalls` continua só com Agent/Task e com o mesmo resultado. `measureAgent` (`session-metrics.mjs:117`) conta do mesmo jeito; vale reaproveitar uma função auxiliar.
- Em `extract` (`session-metrics.mjs:283`), cada execução ganha `duration_ms` (soma, por sessão, do maior `timestamp` válido menos o menor, entre as linhas do transcript principal, inclusive sidechain, e dos agentes de `listAgents`; `null` sem nenhum válido), `toolCalls` (principal mais agentes) e `main.toolCalls`. Não calcular o mínimo e o máximo espalhando o array inteiro em `Math.min`/`Math.max`.
- `toCsv` e `CSV_HEADER` não mudam (R1 da spec).

Commit: `feat(measure): E75 duração e contagem por ferramenta`.

### Tarefa 2: spec-author e plan-author citam arquivo:linha

Cobre AC3 e prepara AC4. Primeiro o teste `E75 AC3: spec-author and plan-author cite file:line instead of re-reading the code` em `plugins/productivity-tools/scripts/agent-contracts.test.mjs`: nos dois arquivos, `includes` de ``cite `file:line` instead of paraphrasing or pasting code``, de ``Read with `offset`/`limit` `` (sem o espaço final) e de `never re-read a file already read in this call`; `doesNotMatch` de `/Read the code the (card|spec) touches until/`. Ver falhar.

Depois, trocar só o passo 2, mantendo cada um numa única linha:

- `plugins/productivity-tools/agents/spec-author.md:33`:
  ``2. Read only the parts of the code the card touches (Grep, then Read with `offset`/`limit`) until every acceptance criterion has a place in the code, and never re-read a file already read in this call. In the Design, cite `file:line` instead of paraphrasing or pasting code. Always read before deciding.``
- `plugins/productivity-tools/agents/plan-author.md:35`:
  ``2. Start from the `file:line` citations of the spec and read only the parts of the code the spec touches (Grep, then Read with `offset`/`limit`) until every acceptance criterion has real tasks and files, and never re-read a file already read in this call. In the tasks, cite `file:line` instead of paraphrasing or pasting code (in `adopt` mode the literal copy of step 4 prevails). Always read before deciding.``

Nenhum outro passo muda (o E76 edita `plan-author.md` depois). Sem bump de versão na branch do card (DEC-042).

AC4 é conferência de pessoa delegada: o delegado (opus) lê `plugins/productivity-tools/skills/spec-writer/SKILL.md` e `plugins/productivity-tools/skills/plan-writer/SKILL.md` contra as frases novas e o resultado é citado no `log.md` do roadmap por quem conduz o card, não pelo executor desta tarefa. Só se houver contradição a frase do `SKILL.md` é corrigida junto, sem mudar o fluxo.

Commit: `feat(productivity-tools): E75 specs e planos citam arquivo:linha`.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E75",
  "title": "Sessão medida e specs e planos mais curtos",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-8-0/",
  "constraints": [
    "Trabalhar só no worktree do card.",
    "Gate por card: node tools/gate/linux-run.mjs; não rodar a suíte inteira no Windows.",
    "Não mudar metrics.csv, os consumidores de session-metrics nem as fixtures de tools/measure/fixtures/transcripts/.",
    "Sem execuções pagas e sem porte agy (DEC-004); seguir .claude/rules/measure.md.",
    "Repositório público: nenhum caminho de perfil de usuário nem id de sessão real em arquivo."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "Duração e contagem por ferramenta em session-metrics",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "tools/measure/session-metrics.mjs"
        ],
        "test": [
          "tools/measure/session-metrics.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "extract(...).runs[i].duration_ms -> number | null",
        "extract(...).runs[i].toolCalls -> { [name]: count }",
        "extract(...).runs[i].main.toolCalls -> { [name]: count }"
      ],
      "consumes": [],
      "covers": [
        "AC1",
        "AC2",
        "C1",
        "C2"
      ],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": {
        "ambiguity": 0,
        "reasoning": 1,
        "blast": 0,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node --test tools/measure/session-metrics.test.mjs",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 2,
      "title": "spec-author e plan-author citam arquivo:linha",
      "deps": [
        1
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/agents/spec-author.md",
          "plugins/productivity-tools/agents/plan-author.md"
        ],
        "test": [
          "plugins/productivity-tools/scripts/agent-contracts.test.mjs"
        ]
      },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": [
        "AC3",
        "AC4"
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
        "verifiability": 1
      },
      "checks": [
        {
          "cmd": "node --test plugins/productivity-tools/scripts/agent-contracts.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/scripts/independence.test.mjs plugins/productivity-tools/skills/plan-writer/adoption-text.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools",
          "expect": "exit 0"
        }
      ]
    }
  ],
  "evidence": [
    {
      "ac": "AC1",
      "kind": "test",
      "command": "node --test tools/measure/session-metrics.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "test",
      "command": "node --test tools/measure/session-metrics.test.mjs",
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
    },
    {
      "ac": "AC4",
      "kind": "human",
      "command": null,
      "external": false,
      "externalDedupe": null,
      "blq": null
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Como dividir o card?",
      "decision": "Duas tarefas em série: a medida em session-metrics primeiro, depois o texto dos dois agentes e o teste de contrato.",
      "basis": "REQ-077 e REQ-104 pedem medir antes de enxugar; o dono pediu no máximo duas tarefas.",
      "alternative": "Uma tarefa por critério de aceite.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "A citação arquivo:linha vale no modo adopt do plan-author, que copia o texto antigo literalmente?",
      "decision": "A frase nova do passo 2 diz que no modo adopt prevalece a cópia literal do passo 4.",
      "basis": "O card só muda o passo 2; sem a ressalva os passos 2 e 4 se contradizem na adoção.",
      "alternative": "Não fazer ressalva e deixar o executor do plano interpretar.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
