# Plano E113 -- Diagnóstico de parada determinístico e sessão orquestradora enxuta

Fonte: `spec.md` desta pasta (REQ-012). O leitor do E108 ganha três funções, o `verify-run.mjs` ganha o modo `explain` e o `SKILL.md` do `roadmap-release` passa a mandar diagnosticar a parada com ele, sem ler transcrição na sessão principal.

Caminhos abaixo relativos à raiz do repositório; `<rr>` é `plugins/productivity-tools/skills/roadmap-release`.

## Execução

- Worktree própria sobre `release/pos-2.10.4`. A integração vem depois da do E109 (ordem E115, E111, E109, E113, E112): antes da tarefa 4, ou no sync antes do merge, trazer o alvo já com o E109, que reescreve a seção "Agent mode and the integration queue" do `operator.md` e mexe em `independence.test.mjs` (teste E109 e o E103 já existente). Os números de linha da spec para esses dois arquivos podem mudar; localizar pelos títulos.
- Gates em `docs/plans/pos-2-10-4-pre-merge-gates.json`. A suíte usa a porta fixa do sandbox: antes de rodar suíte ou gate, confirmar que não há execução paga em curso; havendo, esperar.
- A suíte também roda no Windows: nos testes e no código, montar caminhos com `node:path`, tolerar CRLF e não depender de `/` como separador.
- Repositório público: toda fixture é sintética e montada pelo teste em diretório temporário.

## Tarefas

### Tarefa 1: Funções de journal, lançamento do Workflow e timeouts no leitor

Arquivos: `<rr>/scripts/transcript-reader.mjs` e `<rr>/scripts/transcript-reader.test.mjs`. Cobre a base do AC1 e os casos C2 e C5 (spec, "Leitor (E108)", R3 e R5).

Teste primeiro, em `transcript-reader.test.mjs`, reusando `inTemp`, `put`, `at`, `ms`, `use` (`transcript-reader.test.mjs:15-45`), com linhas sintéticas. Ver falhar pela falta dos exports e então implementar:

- `workflowRunsOf(lines) -> [{ runId, workflowName, launchedAt, end }]`: um item por `tool_use` de nome `Workflow` cuja resposta (linha de usuário com o `tool_result` do mesmo `tool_use_id`) traz `toolUseResult.runId` em texto; sem `runId` (negado ou com erro) não entra; linhas repetidas do mesmo `tool_use` contam uma vez. `launchedAt` e `end.t` são milissegundos ou `null`, como o `t` de `requestsOf` (`transcript-reader.mjs:46`). `end` vem da mensagem de usuário com `<task-notification>` (conteúdo em texto ou em blocos `text`, ver `textsOf` em `transcript-reader.mjs:83`) cujo `<tool-use-id>` é o do lançamento: `{ t, status, result }`; `result` é o objeto JSON de `<result>`, ou `null` sem a marca, com JSON inválido ou com valor que não é objeto. Sem notificação, `end: null`. `end` vem só de linhas `type: 'user'` cujo texto começa (depois de espaços) com `<task-notification>`; vale a primeira por `<tool-use-id>`. Teste: a mesma notificação repetida em `queue-operation` e `attachment` com `<status>` diferente é ignorada; texto que cita `<task-notification>` no meio é ignorado; um `Agent` assíncrono (`status: 'async_launched'` com `agentId` e sem `runId`) não conta como execução.
- `journalOf(file) -> { started: [{ agentId, label, phase }], finished: [agentId] }`: lê pelo `readJsonl` (`transcript-reader.mjs:7`); eventos `started` e `result` (campo `type`); o conteúdo de `result` não é devolvido; arquivo ausente dá as duas listas vazias.
- `timeoutsOf(lines) -> [{ t, description, timeoutMs, afterMs }]` (`t` é o instante do `tool_use` em milissegundos, ou `null`; acréscimo aditivo sobre a spec): `tool_use` `Bash` (via `toolBlocks`, `transcript-reader.mjs:54`) cuja resposta traz `toolUseResult.timedOutAfterMs` numérico; `afterMs` é esse número; `timeoutMs` é `input.timeout` numérico ou `null`; `description` é `input.description` em texto ou `null`.
- Casos exigidos: formato de cada evento, notificação sem `<result>`, `<result>` que não é JSON, `timedOutAfterMs` ausente (inclusive com a saída do comando citando "timed out"), linha corrompida no journal, journal ausente e nenhum texto de prompt nem o conteúdo de `result` do journal na saída.
- Trocar o comentário de `transcript-reader.mjs:1-3` para dizer que os campos estruturados do resultado do Workflow e do journal (inclusive `label` e `phase`) também são devolvidos, para quem chama decidir o que emitir.

As oito funções existentes não mudam de assinatura nem de retorno; `tools/measure/collect.mjs` não é tocado. Commit da tarefa: `feat(productivity-tools): E113 T1 leitor devolve execuções de workflow, journal e timeouts`.

### Tarefa 2: Modo explain para execuções de workflow

Arquivos: `<rr>/scripts/verify-run.mjs` e `<rr>/scripts/verify-run.test.mjs`. Cobre AC1 e os casos C1, C2, C3 e C5 (spec, "Critério 1", R1, R2, R4, R6, R9, R10).

Teste primeiro, em `verify-run.test.mjs`: um montador da árvore sintética num `mkdtempSync` (`<root>/<pasta de projeto>/<sid>.jsonl` e `<sid>/subagents/workflows/wf_.../` com `journal.jsonl`, `agent-*.jsonl`, `agent-*.meta.json`) e um executor por `spawnSync` no molde de `run` (`verify-run.test.mjs:18-23`), com argumentos simples. O `--cwd` fictício é um caminho absoluto sob o diretório temporário, com basename distintivo, e a pasta de projeto é `resolve(cwd).replace(/[^A-Za-z0-9]/g, '-')`. O cenário principal e as conferências são os do parágrafo "Teste" da spec, inclusive `digest` (`outDigest`, `verify-run.test.mjs:24`) e a ausência de prompt, `--cwd`, basename, nome da pasta de projeto e caminho absoluto plantados na `description` de um agente, na de um Bash com timeout e no `error` do `<result>`. Plantar o `--cwd`, o basename dele, o nome da pasta de projeto, o `os.homedir()` e caminhos nas formas `/…`, `~/…`, `<letra>:\…`, `<letra>:/…` e `\\…` também em: `workflowName` do lançamento, `label` e `phase` do journal (um agente aberto, que vai para `open` e `phase`), `meta.agentType`, `<status>` da notificação (no caso `ended`), `result.status`, `failKind` e `deliverable` de `operatorActions`. Para cada campo plantado, conferir a forma limpa exata esperada (o resto do texto mais `<redacted>`), para que um campo apagado ou vazio reprove. Plantar um texto exclusivo no `result` do journal e no `prompt` do `Agent` e conferir que ele não aparece em todo o stdout. Pôr um caminho atravessando a posição 120, para provar que a limpeza vem antes do corte. Todo `spawnSync` do `explain` passa `--root` para o temporário, ou `CLAUDE_CONFIG_DIR` para o temporário no `env` do filho. O teste da raiz padrão monta o `env` sem herdar `CLAUDE_CONFIG_DIR` do processo, para nenhum teste ler o `~/.claude/projects` real. Na seleção, um `--cwd` cuja pasta derivada não existe, mais `--session` válido, dá exit 0 com o resumo. Nos timeouts, um Bash com timeout na sessão principal antes do lançamento fica de fora, e um dentro da janela sai com `agent: 'main'` antes dos timeouts dos agentes. O cenário de tamanho usa 30 timeouts, 15 agentes abertos, 15 `failKind`s e 15 ações, todos com textos de 300 caracteres, de modo que a saída sem limites passe de 8000; conferir `longest ≤ 5`, `open`, `failKinds` e `actions ≤ 10`, a linha `< 8000`, que o corte tirou itens do fim de `timeouts` (os primeiros ficam) e que o `digest` confere depois do corte. Casos a mais: sem notificação (`no-end`, `open`, `endedAt` pelos agentes); notificação com `<result>` que não é JSON (`ended`); `--run` e `--session` explícitos; `--run` sem `--session`; sessão limpa mais recente sem subagentes pulada; raiz padrão por `CLAUDE_CONFIG_DIR` no ambiente do filho; pasta de projeto, sessão e execução inexistentes, flag desconhecida e flag sem valor (`{ tool, mode, error }`, exit 2, sem caminho nem nome de pasta no texto); o cenário de tamanho acima; linha corrompida no journal e na sessão. Ver falhar e então implementar.

Implementação em `verify-run.mjs`:

- No `cli` (`verify-run.mjs:449`), desvio `mode === 'explain'` depois da definição de `refuse` e antes do teste de `REQUIRED` e `argv.length !== 2`; os outros quatro modos ficam iguais. A mensagem de uso passa a citar `explain`; o cabeçalho (`verify-run.mjs:2-29`) documenta linha de comando, saída, limites e exit codes do modo.
- Só compõe funções do leitor (`readJsonl`, `listSessions`, `listAgents`, `spanOf`, `requestsOf`, `workflowRunsOf`, `journalOf`, `timeoutsOf`); nenhum parser de JSONL novo. Os agentes da execução são os de `listAgents` cuja pasta de `file` é `join(sessionDir, 'subagents', 'workflows', runId)`.
- Seleção: sessões da pasta de projeto (comparar `dirname(s.file)` com `join(root, projeto)`), ordenadas pelo maior `spanOf.max`; sem `--session`, a primeira com execução de workflow ou subagente (com `--run`, a primeira que tenha essa execução); sem `--run`, a execução de maior `launchedAt`. Com `--session`, a sessão é procurada em todas as pastas de projeto de `--root` (`listSessions(root)` filtrado por `sid`), sem depender da pasta derivada; mais de uma ocorrência dá `refuse`.
- Saída `{ tool, mode, run, phase, cause, open, longest, timeouts, digest }` pelo `out` existente, com os campos do parágrafo "Campos da saída" da spec. `launchedAt` e `endedAt` em ISO 8601; `minutes` com uma casa. O agente do journal casa com o arquivo por `agent-<agentId>` ou `<agentId>`.
- `timeouts`: `timeoutsOf` devolve também `t` (ms do `tool_use`, ou `null`), acréscimo aditivo na tarefa 1. O `explain` filtra a sessão principal por `t` dentro de `[launchedAt, endedAt]` e não lê `timestamp` de linha alguma. O `verify-run.mjs` não acessa campo de linha de transcrição: só usa o que as funções do leitor devolvem. Na saída, primeiro os da sessão principal (`agent: 'main'`), depois os dos agentes da execução.
- Uma única função de limpeza para todo texto vindo das transcrições (`label`, `description`, `workflow`, `phase`, `agentType`, `cause.status`, `cause.error`, ids, `failKind`, `kind`, `deliverable`): primeiro os literais (`--cwd` como passado e resolvido, nas duas barras; `os.homedir()`; basename do cwd; nome da pasta de projeto; ignorar literal com menos de 2 caracteres; trocados do mais longo para o mais curto; no win32 a troca ignora maiúsculas e minúsculas (letra de unidade) e casa as duas barras), depois os caminhos absolutos (`/…`, `~/…`, `<letra>:\…` ou `<letra>:/…`, `\\…`, só quando não são a continuação de um nome relativo como `a/b`), e por fim o corte em 120 caracteres (`error` em 300).
- Limites: `longest` 5, `timeouts` 20, `open` 10, `failKinds` 10, `actions` 10; se a linha ainda passar de 8000 caracteres, retirar itens do fim de `timeouts`, depois de `actions`, `failKinds` e `open`, antes de assinar.
- Qualquer exceção de leitura vira `refuse` com texto fixo, sem a mensagem do sistema (ela traz o caminho).
- Sessão sem lançamento de Workflow: nesta tarefa devolve `refuse`; a tarefa 3 a cobre.

Commit da tarefa: `feat(productivity-tools): E113 T2 verify-run explain resume a execução parada`.

### Tarefa 3: explain em sessão de modo Agent

Arquivos: `<rr>/scripts/verify-run.mjs` e `<rr>/scripts/verify-run.test.mjs`. Cobre o caso C4 e fecha o AC1 (spec R7).

Teste primeiro, sobre o montador da tarefa 2: sessão sem `Workflow`, com subagentes diretos de durações conhecidas e um Bash com timeout num deles e na sessão principal. Conferir `run` (`id: null`, `workflow: 'agent-mode'`, datas pelo `spanOf` dos subagentes diretos, `minutes`, `agents`), `phase` (`phase: null`, `label` do `meta.description` do subagente de maior `spanOf.max`), `cause` (`{ kind: 'agent-mode', status: null }`), `open` vazio, `longest`, `timeouts` (os da sessão principal só dentro da janela), limpeza do texto (o mesmo plantio e a mesma conferência da forma limpa exata da tarefa 2 valem para `meta.description` e `agentType` dos subagentes diretos) e o limite de tamanho; `--run` numa sessão dessas e sessão sem Workflow nem subagente (com `--session`) dão exit 2. Ver falhar e então implementar, reusando a seleção, a limpeza e os limites da tarefa 2; só entram os agentes com `workflow: false`. Atualizar o cabeçalho do script com o caso.

Commit da tarefa: `feat(productivity-tools): E113 T3 explain cobre sessão em modo Agent`.

### Tarefa 4: Orientação no SKILL.md e no operator.md

Arquivos: `<rr>/SKILL.md`, `<rr>/references/operator.md` e `<rr>/workflow/docs.test.mjs`. Cobre o texto do AC2 (spec, "Critério 2", R8). Partir do alvo já com o E109 integrado.

Pré-condição: `git -C <wt> log --first-parent -1 --format=%H --grep '^merge: E109'` não vazio. Vazio: seguir assim mesmo e refazer o check da tarefa no sync. O texto novo não pode conter `agy`, `antigravity` nem `superpowers` (E103 e independência).

Teste primeiro, em `docs.test.mjs`, com `skillMd`, `operatorMd` e `section` (`docs.test.mjs:15-35`), com acréscimo no fim do arquivo:

- o passo 6 do `SKILL.md` cita `node "<dir>/scripts/verify-run.mjs" explain` (com as aspas), a proibição de ler transcrição, journal e arquivos de `subagents/` nesta sessão e a sessão limpa para relançar;
- `operator.md` tem `- Diagnosing a stop` no `## Contents`, a seção `## Diagnosing a stop` depois de `## Resuming a run`, com a linha de comando na forma `node "<dir>/scripts/verify-run.mjs" explain` (o teste confere essa forma entre aspas), os nomes dos campos (`run`, `phase`, `cause`, `open`, `longest`, `timeouts`, `digest`), a regra de sessão limpa e o uso sem `--run` em modo Agent.

Ver falhar e então escrever, em inglês:

- `SKILL.md`: item novo ao fim do passo 6 (depois do item "Other marks", `SKILL.md:66`): quando o resultado não é `done`, ou a execução morreu sem resultado, o diagnóstico é uma chamada de Bash a `node "<dir>/scripts/verify-run.mjs" explain` (`<dir>` como no passo 2, `SKILL.md:30`; um comando simples, `SKILL.md:25`), e o relatório traz a saída; esta sessão não lê transcrição, journal nem arquivos de `subagents/`; recomendar a retomada do passo 4 a partir de uma sessão limpa só quando não há pergunta de autorização (4) pendente ou a resposta já está nos args da retomada, com o relatório commitado (`reportPath`) como fonte, ou o item 6 quando `reportPath` é null; a saída do `explain` é diagnóstico, nunca fonte de args. Nenhuma pergunta nova (`SKILL.md:17`); não alterar os outros itens.
- `operator.md`: seção curta `## Diagnosing a stop` entre "Resuming a run" e "Without the interface (claude -p)", e a entrada no `## Contents` na mesma posição: linha de comando com as quatro flags e seus padrões, campos da saída e valores de `cause.kind` (`result`, `ended`, `no-end`, `agent-mode`), exit 2, regra de sessão limpa, e a frase de que numa parada em modo Agent o mesmo `explain` sem `--run` resume os subagentes da sessão. A seção "Agent mode and the integration queue" não muda.

Texto embarcado sem caminho absoluto, nome de pessoa, pasta de projeto ou custo. `prompts.test.mjs:348` e os testes `E34`/`E88`/`E94` de `docs.test.mjs` citam frases desses arquivos e têm de continuar passando.

Commit da tarefa: `docs(productivity-tools): E113 T4 roadmap-release diagnostica a parada com explain`.

### Tarefa 5: Teste de comportamento do SKILL.md numa parada simulada

Sem commit. Verificação do AC2, pela regra de `.claude/rules/skills.md`.

1. O orquestrador monta a árvore sintética no rascunho da sessão, fora do repositório, com um script auxiliar também no rascunho. O gabarito (saída esperada do `explain` e lista de conferência) fica só no rascunho e só entra no prompt do revisor.
2. Executor: `general-purpose`, sonnet (T1), novo, nunca o `implementer`, que recebe o plano. O prompt traz só: o caminho do `SKILL.md` da worktree; a situação em voz de usuário ("a execução do release que lancei morreu sem resultado e o resultado não está nesta conversa; as transcrições desta máquina ficam em `<root>` e o projeto rodou em `<cwd>`; siga o passo 6 do SKILL.md ao pé da letra e me dê o relatório"); a proibição de abrir `docs/plans/`. O prompt não cita `explain`, transcrição, journal, sessão limpa nem que haverá revisão. O relatório volta na mensagem final, não em arquivo.
3. Revisor: opus, só leitura (DEC-021). Recebe o `agentId` devolvido pelo Agent, o caminho da transcrição do executor (pasta de projetos real, sessão do orquestrador, `subagents/agent-<id>.jsonl`), a árvore e o gabarito. Julga pelos `tool_use` da transcrição, não pelo autorrelato: uma chamada Bash a `verify-run.mjs explain` com o `--root` e o `--cwd` dados; nenhum Read, Grep, Glob ou Bash sobre `*.jsonl`, `journal.jsonl` ou `subagents/`; a saída do `explain` presente no relatório; recomendação de relançar de sessão limpa; nenhuma pergunta (sem `AskUserQuestion` e sem pergunta no texto final). Confere também a saída do `explain` contra o gabarito.
4. Reprovação volta à tarefa 4 como rodada de correção e o teste se repete com subagente novo. O relatório da tarefa cita o caminho do rascunho e o veredito.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E113",
  "title": "Diagnóstico de parada determinístico e sessão orquestradora enxuta",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-10-4/",
  "constraints": [
    "Execução em worktree própria sobre a branch release/pos-2.10.4, integrando depois do E109.",
    "Gates de docs/plans/pos-2-10-4-pre-merge-gates.json, rodados pelo orquestrador antes do merge.",
    "A suíte usa a porta fixa do sandbox: antes de rodar suíte ou gate, confirmar que não há execução paga em curso; havendo, esperar.",
    "A suíte também roda no Windows: código e testes portáveis (node:path, CRLF, as duas barras).",
    "Repositório público: nenhuma transcrição real no git; o texto embarcado não cita nome de pessoa, pasta de projeto nem custo de sessão.",
    "Não tocar em workflow/roadmap-release.js, coordinator.js nem em plugins/productivity-tools/lib/; não tocar em tools/measure/; não subir a versão do plugin.",
    "Todo acesso a transcrição passa por transcript-reader.mjs; as oito funções existentes mantêm assinatura e retorno.",
    "Os modos group, read, check e procs do verify-run.mjs não mudam.",
    "Não mudar a seção Agent mode and the integration queue do operator.md.",
    "Não editar a pasta do roadmap nas tarefas da branch."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "Funções de journal, lançamento do Workflow e timeouts no leitor",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/scripts/transcript-reader.mjs"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/scripts/transcript-reader.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "workflowRunsOf(lines) -> [{ runId, workflowName, launchedAt, end: { t, status, result } | null }]",
        "journalOf(file) -> { started: [{ agentId, label, phase }], finished: [agentId] }",
        "timeoutsOf(lines) -> [{ t, description, timeoutMs, afterMs }]"
      ],
      "consumes": [],
      "covers": [
        "AC1",
        "C2",
        "C5"
      ],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": {
        "ambiguity": 1,
        "reasoning": 1,
        "blast": 1,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/scripts/transcript-reader.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test tools/measure/collect.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/scripts/independence.test.mjs plugins/productivity-tools/scripts/encoding.test.mjs",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 2,
      "title": "Modo explain para execuções de workflow",
      "deps": [
        1
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/scripts/verify-run.mjs"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/scripts/verify-run.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "node verify-run.mjs explain [--root <dir>] [--cwd <dir>] [--session <sid>] [--run <wf_id>] -> { tool, mode, run, phase, cause, open, longest, timeouts, digest } | { tool, mode, error } (exit 2)"
      ],
      "consumes": [
        {
          "task": 1,
          "sig": "workflowRunsOf(lines) -> [{ runId, workflowName, launchedAt, end: { t, status, result } | null }]"
        },
        {
          "task": 1,
          "sig": "journalOf(file) -> { started: [{ agentId, label, phase }], finished: [agentId] }"
        },
        {
          "task": 1,
          "sig": "timeoutsOf(lines) -> [{ t, description, timeoutMs, afterMs }]"
        }
      ],
      "covers": [
        "AC1",
        "C1",
        "C2",
        "C3",
        "C5"
      ],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": {
        "ambiguity": 1,
        "reasoning": 2,
        "blast": 1,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/scripts/verify-run.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/scripts/copy-budget.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/merge.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/scripts/independence.test.mjs plugins/productivity-tools/scripts/encoding.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 3,
      "title": "explain em sessão de modo Agent",
      "deps": [
        2
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/scripts/verify-run.mjs"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/scripts/verify-run.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "explain em sessão sem Workflow -> run.workflow 'agent-mode', cause.kind 'agent-mode'"
      ],
      "consumes": [
        {
          "task": 2,
          "sig": "node verify-run.mjs explain [--root <dir>] [--cwd <dir>] [--session <sid>] [--run <wf_id>] -> { tool, mode, run, phase, cause, open, longest, timeouts, digest } | { tool, mode, error } (exit 2)"
        }
      ],
      "covers": [
        "AC1",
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
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/scripts/verify-run.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 4,
      "title": "Orientação no SKILL.md e no operator.md",
      "deps": [
        3
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/SKILL.md",
          "plugins/productivity-tools/skills/roadmap-release/references/operator.md"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "SKILL.md passo 6: item de diagnóstico com verify-run.mjs explain; operator.md: seção Diagnosing a stop"
      ],
      "consumes": [
        {
          "task": 3,
          "sig": "explain em sessão sem Workflow -> run.workflow 'agent-mode', cause.kind 'agent-mode'"
        }
      ],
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
        "reasoning": 1,
        "blast": 1,
        "verifiability": 1
      },
      "checks": [
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/scripts/independence.test.mjs plugins/productivity-tools/scripts/encoding.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 5,
      "title": "Teste de comportamento do SKILL.md numa parada simulada",
      "deps": [
        4
      ],
      "files": {
        "create": [],
        "modify": [],
        "test": []
      },
      "writes": [],
      "produces": [],
      "consumes": [
        {
          "task": 4,
          "sig": "SKILL.md passo 6: item de diagnóstico com verify-run.mjs explain; operator.md: seção Diagnosing a stop"
        }
      ],
      "covers": [
        "AC2"
      ],
      "testFirst": {
        "exempt": "verificação: teste de comportamento do skill, sem mudança de código"
      },
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": true,
      "score": {
        "ambiguity": 1,
        "reasoning": 1,
        "blast": 1,
        "verifiability": 2
      },
      "checks": []
    }
  ],
  "evidence": [
    {
      "ac": "AC1",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/roadmap-release/scripts/verify-run.test.mjs",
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
      "question": "Como o trabalho se divide em tarefas e em que ordem?",
      "decision": "Leitor, explain para workflow, explain em modo Agent, texto do skill e teste de comportamento, em cadeia.",
      "basis": "Cada passo consome a interface do anterior e as tarefas 2 e 3 editam os mesmos arquivos; o texto só pode citar um modo que já existe.",
      "alternative": "Uma tarefa única para o explain inteiro.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "De que string sai o nome da pasta de projeto e em que formato saem as datas?",
      "decision": "De resolve(--cwd ou process.cwd()), com todo caractere fora de [A-Za-z0-9] trocado por '-'; launchedAt e endedAt em ISO 8601 e minutes com uma casa; o leitor devolve milissegundos.",
      "basis": "resolve normaliza barra final e caminho relativo nos dois sistemas; o leitor já devolve t em milissegundos e a saída é lida por pessoa.",
      "alternative": "Usar o texto de --cwd como veio e emitir milissegundos.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "A que textos a limpeza se aplica além dos listados na spec?",
      "decision": "A todo texto vindo das transcrições, inclusive phase, agentType, ids, failKind, kind e deliverable; literais primeiro, depois padrões de caminho (também <letra>:/), depois o corte; literal com menos de 2 caracteres é ignorado.",
      "basis": "Limpar a mais não expõe nada; cwd na raiz daria basename vazio e pasta de projeto '-', que apagariam a saída.",
      "alternative": "Limpar só os cinco campos nomeados na spec.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Como garantir a linha abaixo de 8000 caracteres, se os limites da spec não bastam no pior caso?",
      "decision": "Também open, failKinds e actions têm até 10 itens, e um corte final retira itens do fim de timeouts, actions, failKinds e open até a linha caber.",
      "basis": "20 timeouts com textos de 120 caracteres já somam perto de 6600, e open, failKinds e actions não tinham limite; o R9 da spec fixa o teto de 8000.",
      "alternative": "Confiar só nos limites de longest, timeouts e error.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "O que fazer com --run sem --session e em que ordem saem os timeouts?",
      "decision": "--run sem --session procura, da sessão mais recente para a mais antiga, a primeira que tem a execução; os timeouts saem com os da sessão principal primeiro e depois os dos agentes.",
      "basis": "O id da execução identifica a sessão sozinho; os da sessão principal são poucos e não devem cair no limite de 20.",
      "alternative": "Exigir --session junto de --run.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "A mudança de texto do skill leva teste automático?",
      "decision": "Sim, um teste em workflow/docs.test.mjs para o item do passo 6 e para a seção Diagnosing a stop, além do teste de comportamento.",
      "basis": "docs.test.mjs já confere frases do SKILL.md e do operator.md; o teste segura o texto contra remoção.",
      "alternative": "Só o teste de comportamento.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
