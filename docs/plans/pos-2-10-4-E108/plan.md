# Plano E108 -- Coletor determinístico de custo e tempo

Spec: `spec.md` nesta pasta. Três tarefas em sequência: o leitor no plugin, o coletor com a fixture (critério 1) e a comparação com o `session-metrics.mjs` (preparo do critério 2). A execução ocorre numa worktree própria criada sobre `release/pos-2.10.4`; os gates de integração estão em `docs/plans/pos-2-10-4-pre-merge-gates.json`. O repositório é público.

Testes globais que alcançam os arquivos novos:

- `tools/measure/session-metrics.test.mjs:255-314` varre todo `tools/measure/` (fora de `out/`): só uuids `00000000-0000-4000-8000-*`, ids `agent-afab*`, nada que case com `PATHS`; em `fixtures/`, todo `.json` e `.jsonl` (fora `.meta.json`), inclusive `attempts.json`, precisa ser JSON válido (linha a linha no `.jsonl`) e exige `[fab]` no começo de todo string sob `text`, `description`, `prompt` ou `content`. Linha parcial e CRLF só se testam em arquivo temporário.
- `plugins/productivity-tools/scripts/independence.test.mjs:292-345`: arquivo do plugin que não é teste não cita `superpowers`, `agy`, `antigravity` nem `run_workflow`; o lint do plugin fica com 0 FAIL, 0 WARN e nomes de script únicos.
- `plugins/productivity-tools/scripts/copy-budget.test.mjs:244`: o literal `3500` não entra em arquivo novo do plugin.
- `plugins/productivity-tools/scripts/encoding.test.mjs`: arquivos em UTF-8 válido.

## Tarefas

### Tarefa 1: Leitor de transcrições no plugin

Arquivos: `plugins/productivity-tools/skills/roadmap-release/scripts/transcript-reader.mjs` e `transcript-reader.test.mjs` ao lado. Só `node:fs`, `node:path` e, se preciso, `node:crypto`. Não importa `tools/measure/` (R7 da spec) e não muda `session-metrics.mjs`.

Escrever primeiro o teste, com transcrições montadas em diretório temporário (texto `[fab]`, ids fabricados, caminhos montados com `join`), ver falhar, implementar, ver passar.

Contrato (spec, critério 1 e R8):

- `readJsonl(file)`: mesmo contrato de `tools/measure/session-metrics.mjs:10-21`.
- `requestsOf(lines)`: `[{ t, model, tokens: { input, cacheWrite5m, cacheWrite1h, cacheRead, output } }]`; dedupe de `session-metrics.mjs:30-41`, tokens de `:49-60`; `t` em ms (da cópia que ficou) ou `null`; ordem de `t`, as sem timestamp no fim na ordem do arquivo.
- `toolUsesOf(lines)`: `[{ name, model?, description? }]`, um por id (`session-metrics.mjs:118-129`).
- `spanOf(lines)`: `{ min, max }` em ms ou `null` (`session-metrics.mjs:142-149`).
- `findingsOf(lines)`: `{ critical, important, minor, other }` ou `null` (R4 da spec): o `input` do último `tool_use` `StructuredOutput`; sem ele, o último objeto JSON no texto final do assistente. Sem array `issues`, `null`; array vazio dá zeros.
- `pluginVersionOf(lines)`: `"x.y.z"` ou `null`, conforme R3 da spec e R5 deste plano; aceita `/` e a barra invertida como separador.
- `listSessions(root)`: `[{ sid }]` com `file` e `dir` não enumeráveis (R1 deste plano); mesma árvore e mesma ordem de `session-metrics.mjs:273-282`.
- `listAgents(sessionDir)`: `[{ id, meta: { description?, agentType? }, workflow }]` com `file` não enumerável; árvore de `session-metrics.mjs:284-305`; metadados ausentes ou ilegíveis dão `meta` vazio.

Casos do teste: dedupe por id com a maior saída e `<synthetic>` fora; divisão 5 min e 1 h, e `cache_creation` ausente contando como 5 min; ordem por `t`; CRLF e linha parcial ou corrompida (C1); `findingsOf` por `StructuredOutput`, por JSON no texto final, sem retorno (`null`) e com severidade desconhecida em `other`; `pluginVersionOf` devolvendo só o semver, inclusive com barra invertida, e ignorando texto comum do usuário; `JSON.stringify` do retorno de `listSessions` e `listAgents` sem o nome da pasta de projeto, e `meta` sem chaves além das duas.

### Tarefa 2: Coletor e fixture sintética

Arquivos: `tools/measure/collect.mjs`, `tools/measure/collect.test.mjs` e `tools/measure/fixtures/collector/` (`attempts.json` e a raiz `transcripts/fab-collector-proj/`). A documentação de uso fica no cabeçalho de `collect.mjs`.

Escrever a fixture e o teste, ver falhar, implementar, ver passar. Importa o leitor da Tarefa 1 por caminho relativo (como `tools/measure/run-batch.mjs:20-22`) e, de `session-metrics.mjs`, só `classifyRole`, `normalizeLabel`, `family`, `costOf` e `loadPrices`. Exporta `collect({ root, runs, prices })` (objeto `collect/1`) e `main(argv)` (devolve o código de saída). CLI: `--root`, `--out`, `--runs`, `--prices`; erro de uso sai `2`; a trava de `--out` repete a regra de `session-metrics.mjs:436-460`; grava `collect.json` em `--out`.

Sem `--runs`, cada sessão é uma execução, na ordem de `listSessions`, como `session-metrics.mjs:317`. As linhas `isSidechain` da sessão principal ficam fora de `totals.main`, das pausas e da versão (`session-metrics.mjs:175-176`).

Formato: o da spec (critério 1), com `{ schema: "collect/1", runs, unpriced }`, e as decisões R2, R3, R4 e R6 deste plano. `totals.agents` e `totals.main` seguem `session-metrics.mjs:175-195` e `:307-308`; a duração da execução segue `:342-379`. Pausas pela R5 da spec, com vão estritamente maior que o limiar, calculadas dentro de cada agente e de cada sessão principal; o limiar é 3600 s quando a requisição anterior tem `cacheWrite1h > 0` e `cacheWrite5m = 0`, senão 300 s. `context` é `input + cacheWrite5m + cacheWrite1h + cacheRead`; `cacheWrite` é a soma das duas escritas. Média sem requisição e duração sem timestamp dão `null`.

Fixture (horários de um mesmo dia fabricado; ids de sessão `00000000-0000-4000-8000-0000000c0001` a `...0c0003`; agentes `agent-afabc01` a `agent-afabc05`; linhas principais com `cwd` `/fab/fab-collector-proj` e `gitBranch` `fab-branch-collector`; todo texto com `[fab]`). Tokens na ordem entrada / escrita 5 min / escrita 1 h / leitura / saída. Preços: `tools/measure/fixtures/prices.json`.

`attempts.json`: `attempts` com `{ n: 1, sessions: [c0001, c0002] }` e `{ n: 2, sessions: [c0003], version: "1.2.3" }`, com os ids completos.

| Arquivo | Linhas |
|---|---|
| principal c0001 (opus) | usuário 10:00:00; em seguida, antes das demais no arquivo, req de assistente com `isSidechain: true`, 10:05:00 `9/9/9/9/9` (`cache_creation` com 9 e 9), com `tool_use` `Bash` cujo `input.command` cita `/fab/cache/claude-play/productivity-tools/5.5.5/scripts/plan-tool.mjs`; req 10:00:00 `10/100/0/200/5` com `tool_use` `Bash` cujo `input.command` é `node /fab/cache/claude-play/productivity-tools/9.8.7/scripts/plan-tool.mjs`; req 10:10:00 `2/400/0/0/3` |
| `afabc01`, em `workflows/wf_fabc01`, meta `e108:t1:impl` (sonnet) | req 10:01:00 `5/0/1000/0/10`; req 10:11:00 `1/0/100/1000/20`, precedida no arquivo por uma cópia com o mesmo `message.id`, mesmo horário e mesmo uso, salvo saída 3; req 11:21:00 `1/0/500/0/4` |
| `afabc02`, no mesmo workflow, meta `e108:t1:quality1` (sonnet) | req 10:12:00 `4/200/0/100/6` com `StructuredOutput` de `issues` com severidades critical, minor, minor (cada item leva só `severity` e, se tiver `description`, ela começa com `[fab]`); req 10:20:00 `1/0/0/300/2` |
| `afabc03`, em `subagents/`, meta `E109 [fab] notas livres`, `agentType` `general-purpose` (haiku) | usuário 10:01:30; req 10:02:00 entrada 100, `cache_creation_input_tokens` 80 sem `cache_creation`, leitura 0, saída 50 |
| `afabc04`, em `subagents/`, sem meta (modelo `claude-mystery-1`) | req 10:03:00 `1/0/0/0/1` |
| principal c0002 (opus) | usuário 11:59:00; req 12:00:00 `3/0/0/50/4` |
| principal c0003 (opus) | usuário 13:00:00; req 13:00:00 `1/0/0/0/1` |
| `afabc05`, em `workflows/wf_fabc02` de c0003, meta `e108:final1` (sonnet) | req 13:00:10 `2/0/0/0/3`, texto `[fab]` seguido de objeto JSON com `issues` de severidades important e nit |

Esperados calculados à mão (custos em USD, comparados com tolerância de 1e-9):

| Item | `attempt-1` | `attempt-2` |
|---|---|---|
| `sessions`, `version`, `durationMs` | 2, `9.8.7`, 4920000 | 1, `1.2.3`, 10000 |
| `totals.main`: requests, tokens, cost | 3, `15/500/0/250/12`, 0.00285 | 1, `1/0/0/0/1`, 0.000024 |
| `totals.main`: avgContext, pauses | 255, `{1, 0.002}` | 1, `{0, 0}` |
| `totals.agents`: requests, tokens, cost | 7, `113/280/1600/1400/93`, 0.007934 | 1, `2/0/0/0/3`, 0.000034 |

| Papel (rótulo) de `attempt-1` | agents, requests | cost | durationMs | firstRequest (context, cacheRead, cacheWrite) | pauses | findings (c, i, m, o) |
|---|---|---|---|---|---|---|
| `implementer` (`t1:impl`) | 1, 3 | 0.006854 | 4800000 | 1005, 0, 1000 | `{1, 0.002}` | `null` |
| `task-quality-review` (`t1:quality1`) | 1, 2 | 0.00063 | 480000 | 304, 100, 200 | `{0, 0}` | 1, 0, 2, 0 |
| `agent:general-purpose` (`free:<hash>`) | 1, 1 | 0.00045 | 30000 | 180, 0, 80 | `{0, 0}` | `null` |
| `agent:general` (rótulo vazio) | 1, 1 | `null` | 0 | 1, 0, 0 | `{0, 0}` | `null` |

Em `attempt-2`: `final-review` (`final1`) com findings 0, 1, 0, 1. `deliveries` de `attempt-1`: `E108` `{2, 0.007484, 5280000}`, `E109` `{1, 0.00045, 30000}`, `-` `{1, null, 0}`; de `attempt-2`: `E108` `{1, 0.000034, 0}`. `unpriced` é `["other"]`.

A requisição `isSidechain` de c0001 não muda nenhum esperado (10:05:00 cai dentro do intervalo já medido), e o teste prova a exclusão: `totals.main` fica com 3 requisições e os tokens da tabela, a pausa de 10:00:00 a 10:10:00 continua contada (incluída a linha, os dois vãos seriam de 300 s e ela sumiria) e `version` é `9.8.7`, não `5.5.5`. A cópia duplicada de `afabc01` também não muda os esperados: `implementer` fica com 3 requisições e os mesmos tokens, e a comparação da Tarefa 3 passa a cobrir o dedupe.

O teste roda `main` sobre a fixture para um diretório temporário e confere os valores acima; calcula o `free:<hash>` com `node:crypto` sobre o rótulo normalizado; e confere que o texto de `collect.json` não contém `fab-collector-proj`, `fab-branch-collector`, `/fab/`, `[fab]`, `notas livres` nem nenhum dos três ids de sessão (C4). Casos em diretório temporário: sem `--runs` os nomes são `run-<n>`; transcrição sem timestamp dá `durationMs` `null` e zero pausas (C3); `agentType` fora da lista da R3 e rótulo de workflow sem regra não aparecem em texto; `version` do manifesto que não é semver não é copiada; uso errado e `--out` dentro do repositório fora de `tools/measure/out/` saem `2`. O teste não escreve caminho pessoal literal (monta com `join`, como `session-metrics.test.mjs:316-319`).

### Tarefa 3: Comparação com o session-metrics.mjs

Arquivos: `tools/measure/collect.mjs` e `tools/measure/collect.test.mjs`.

Escrever o teste, ver falhar, implementar, ver passar. Exporta `compareTotals(collected, metrics)` com retorno `{ maxRelDiff, ok, rows }`, conforme o critério 2 da spec e a R7 deste plano; a CLI ganha `--against <metrics.json>`, imprime o objeto em stdout e sai `0` ou `1` (`collect.json` continua gravado em `--out`). `--against` ilegível sai `2`.

Teste: gerar o `metrics.json` com o `main` de `session-metrics.mjs` sobre a fixture, com o mesmo `--runs` e `--prices`, num diretório temporário; `compareTotals` dá `maxRelDiff` 0 e `ok` verdadeiro, com e sem `--runs`; token alterado em mais de 1% dá `ok: false` e saída `1`; custo `null` dos dois lados é igual e de um lado só dá `ok: false`; número de execuções diferente dá `ok: false`; a saída em stdout não contém nome de execução nem id de sessão.

Depois da integração, o critério 2 é humano: o orquestrador roda `session-metrics.mjs` e `collect.mjs --against` sobre a cópia privada da 2.8.0, com a mesma raiz e o mesmo `--runs`, `--out` fora do repositório, e registra no `log.md` só a linha `maxRelDiff` e o `ok`.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E108",
  "title": "Coletor determinístico de custo e tempo",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-10-4/",
  "constraints": [
    "Executar numa worktree própria sobre a branch release/pos-2.10.4; gates de integração em docs/plans/pos-2-10-4-pre-merge-gates.json.",
    "Repositório público: nenhum caminho pessoal, nome de projeto, id de sessão ou texto de transcrição em arquivo ou saída commitada; nada da execução 2.8.0 guardada entra no repositório.",
    "Não mudar tools/measure/session-metrics.mjs.",
    "Não mudar .js de workflow nem as libs de plugins/productivity-tools/lib/ (DEC-020).",
    "Não subir versão do plugin (DEC-042).",
    "Não rodar run-batch.mjs, run-baseline.mjs, run-trigger.mjs nem claude -p pago.",
    "Não editar a pasta do roadmap nas tarefas."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "Leitor de transcrições no plugin",
      "deps": [],
      "files": {
        "create": [
          "plugins/productivity-tools/skills/roadmap-release/scripts/transcript-reader.mjs"
        ],
        "modify": [],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/scripts/transcript-reader.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "readJsonl(file) -> lines",
        "requestsOf(lines) -> [{ t, model, tokens }]",
        "toolUsesOf(lines) -> [{ name, model?, description? }]",
        "spanOf(lines) -> { min, max } | null",
        "findingsOf(lines) -> { critical, important, minor, other } | null",
        "pluginVersionOf(lines) -> semver | null",
        "listSessions(root) -> [{ sid }] (file, dir não enumeráveis)",
        "listAgents(sessionDir) -> [{ id, meta, workflow }] (file não enumerável)"
      ],
      "consumes": [],
      "covers": [
        "C1"
      ],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": {
        "ambiguity": 0,
        "reasoning": 2,
        "blast": 0,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/scripts/transcript-reader.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test \"plugins/**/*.test.mjs\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 2,
      "title": "Coletor e fixture sintética",
      "deps": [
        1
      ],
      "files": {
        "create": [
          "tools/measure/collect.mjs",
          "tools/measure/fixtures/collector/attempts.json",
          "tools/measure/fixtures/collector/transcripts/fab-collector-proj/00000000-0000-4000-8000-0000000c0001.jsonl",
          "tools/measure/fixtures/collector/transcripts/fab-collector-proj/00000000-0000-4000-8000-0000000c0001/subagents/agent-afabc03.jsonl",
          "tools/measure/fixtures/collector/transcripts/fab-collector-proj/00000000-0000-4000-8000-0000000c0001/subagents/agent-afabc03.meta.json",
          "tools/measure/fixtures/collector/transcripts/fab-collector-proj/00000000-0000-4000-8000-0000000c0001/subagents/agent-afabc04.jsonl",
          "tools/measure/fixtures/collector/transcripts/fab-collector-proj/00000000-0000-4000-8000-0000000c0001/subagents/workflows/wf_fabc01/agent-afabc01.jsonl",
          "tools/measure/fixtures/collector/transcripts/fab-collector-proj/00000000-0000-4000-8000-0000000c0001/subagents/workflows/wf_fabc01/agent-afabc01.meta.json",
          "tools/measure/fixtures/collector/transcripts/fab-collector-proj/00000000-0000-4000-8000-0000000c0001/subagents/workflows/wf_fabc01/agent-afabc02.jsonl",
          "tools/measure/fixtures/collector/transcripts/fab-collector-proj/00000000-0000-4000-8000-0000000c0001/subagents/workflows/wf_fabc01/agent-afabc02.meta.json",
          "tools/measure/fixtures/collector/transcripts/fab-collector-proj/00000000-0000-4000-8000-0000000c0002.jsonl",
          "tools/measure/fixtures/collector/transcripts/fab-collector-proj/00000000-0000-4000-8000-0000000c0003.jsonl",
          "tools/measure/fixtures/collector/transcripts/fab-collector-proj/00000000-0000-4000-8000-0000000c0003/subagents/workflows/wf_fabc02/agent-afabc05.jsonl",
          "tools/measure/fixtures/collector/transcripts/fab-collector-proj/00000000-0000-4000-8000-0000000c0003/subagents/workflows/wf_fabc02/agent-afabc05.meta.json"
        ],
        "modify": [],
        "test": [
          "tools/measure/collect.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "collect({ root, runs, prices }) -> collect/1",
        "main(argv) -> exit code"
      ],
      "consumes": [
        {
          "task": 1,
          "sig": "requestsOf(lines) -> [{ t, model, tokens }]"
        },
        {
          "task": 1,
          "sig": "listSessions(root) -> [{ sid }] (file, dir não enumeráveis)"
        },
        {
          "task": 1,
          "sig": "listAgents(sessionDir) -> [{ id, meta, workflow }] (file não enumerável)"
        },
        {
          "task": 1,
          "sig": "findingsOf(lines) -> { critical, important, minor, other } | null"
        },
        {
          "task": 1,
          "sig": "pluginVersionOf(lines) -> semver | null"
        },
        {
          "task": 1,
          "sig": "spanOf(lines) -> { min, max } | null"
        },
        {
          "task": 1,
          "sig": "readJsonl(file) -> lines"
        }
      ],
      "covers": [
        "AC1",
        "C2",
        "C3",
        "C4",
        "C5",
        "C6",
        "C7"
      ],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": {
        "ambiguity": 1,
        "reasoning": 1,
        "blast": 0,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node --test tools/measure/collect.test.mjs tools/measure/session-metrics.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test \"tools/measure/**/*.test.mjs\"",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 3,
      "title": "Comparação com o session-metrics.mjs",
      "deps": [
        2
      ],
      "files": {
        "create": [],
        "modify": [
          "tools/measure/collect.mjs"
        ],
        "test": [
          "tools/measure/collect.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "compareTotals(collected, metrics) -> { maxRelDiff, ok, rows }"
      ],
      "consumes": [
        {
          "task": 2,
          "sig": "collect({ root, runs, prices }) -> collect/1"
        },
        {
          "task": 2,
          "sig": "main(argv) -> exit code"
        }
      ],
      "covers": [
        "AC1",
        "AC2"
      ],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": {
        "ambiguity": 0,
        "reasoning": 2,
        "blast": 0,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node --test \"tools/measure/**/*.test.mjs\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test \"plugins/**/*.test.mjs\"",
          "expect": "exit 0"
        }
      ]
    }
  ],
  "evidence": [
    {
      "ac": "AC1",
      "kind": "test",
      "command": "node --test \"tools/measure/**/*.test.mjs\"",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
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
      "question": "Como listSessions e listAgents permitem abrir arquivos sem devolver o nome da pasta de projeto?",
      "decision": "Os caminhos (file e dir) vão como propriedades não enumeráveis do item devolvido; a parte enumerável e serializável traz só sid, ou id, meta (description e agentType) e workflow.",
      "basis": "A spec pede que o nome da pasta seja usado só para abrir arquivos e nunca saia no retorno, e o coletor precisa abrir os arquivos listados.",
      "alternative": "Devolver os caminhos como campos comuns e confiar que o chamador não os emita.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Qual chave recebe o agente sem rótulo?",
      "decision": "O rótulo normalizado vazio sai como chave vazia em labels, sem hash.",
      "basis": "O caso C2 da spec pede rótulo vazio e uma string vazia não expõe texto.",
      "alternative": "Emitir free:<hash da string vazia>.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Como impedir que o nome do papel leve texto livre para a saída?",
      "decision": "Papel other:<texto> de classifyRole sai como other:<chave do rótulo já tratada pela R2 da spec>; papel agent:<tipo> sai como está só para general, general-purpose, Explore, Plan, claude, fork, workflow-subagent e tipos productivity-tools:<nome em a-z e hífen>; os demais saem como agent:free:<8 hex do sha256 do tipo>.",
      "basis": "classifyRole (session-metrics.mjs:233-238) copia o rótulo ou o agentType para o nome do papel, e o card proíbe conteúdo de transcrição e nome de projeto.",
      "alternative": "Emitir o papel de classifyRole sem tratamento.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Onde saem as pausas da sessão principal e o que vale lossUsd sem preço?",
      "decision": "totals.main ganha pauses com o mesmo formato dos grupos; lossUsd é 0 sem pausa, a soma das perdas com preço quando há alguma, e null quando há pausas e nenhuma tem preço.",
      "basis": "A R5 da spec conta pausas também na sessão principal, e o formato descrito não lhes dá outro lugar; null segue a regra de custo do session-metrics.mjs.",
      "alternative": "Criar um papel main dentro de roles.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Quais linhas são textos de sistema para pluginVersionOf e qual versão vale numa execução com várias sessões?",
      "decision": "Contam os valores de texto do input dos tool_use, o conteúdo de linhas type system e o de linhas de usuário com isMeta; na execução vale a primeira versão achada, na ordem das sessões, nas linhas principais fora de isSidechain.",
      "basis": "As linhas isMeta são injetadas pelo Claude Code, como o diretório base de um skill, e não são prompt da pessoa; só o semver é copiado.",
      "alternative": "Olhar somente linhas type system e tool_use.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "O campo version do manifesto é copiado sem conferência?",
      "decision": "Só é aceito quando casa com ^\\d+\\.\\d+\\.\\d+$; senão vale a versão lida da transcrição, ou null.",
      "basis": "O manifesto é entrada livre e a saída não pode levar caminho nem nome.",
      "alternative": "Copiar o valor do manifesto como está.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R7",
      "question": "Como compareTotals trata contagens de execuções diferentes, custo null de um lado só e o formato das linhas?",
      "decision": "Contagem diferente de execuções ou custo null de um lado só dão ok false com maxRelDiff pelo menos 1; cada linha de rows tem o índice da execução, o escopo (agents ou main), o campo, os dois valores e a diferença relativa.",
      "basis": "A spec pede ok false no null de um lado e linhas sem nome de execução nem de sessão; um valor finito sobrevive à serialização em JSON.",
      "alternative": "Lançar erro quando as contagens diferem.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
