# Spec E113 -- Diagnóstico de parada determinístico e sessão orquestradora enxuta

## Intenção

Hoje, quando uma execução do `roadmap-release` (ou uma entrega em modo Agent, DEC-023) para, a sessão principal investiga a parada lendo transcrições e journals à mão: cerca de 30 comandos de diagnóstico na E33 e de US$ 8 a 10 por sessão pesada (N08 do plano `docs/plans/2026-12-03-plano-release-pos-2-10-4.md:174`). O E113 (REQ-012) troca isso por um script determinístico, `verify-run.mjs explain`, que resume a execução parada (execução, fase, causa, agentes mais longos e comandos com timeout) usando só o leitor de transcrições do E108, e por uma orientação no `SKILL.md` do `roadmap-release` para diagnosticar e relançar de uma sessão limpa, sem ler a transcrição na sessão principal.

## Escopo

Dentro:

- Modo novo `explain` em `plugins/productivity-tools/skills/roadmap-release/scripts/verify-run.mjs`, com testes em `verify-run.test.mjs` (evidência do critério 1).
- Funções novas, sem estado, em `plugins/productivity-tools/skills/roadmap-release/scripts/transcript-reader.mjs` (o leitor do E108) para ler o journal do workflow, o lançamento e a notificação de fim do Workflow na sessão principal e os timeouts de Bash; testes em `transcript-reader.test.mjs`.
- Texto em `plugins/productivity-tools/skills/roadmap-release/SKILL.md` (passo 6) e uma seção curta "Diagnosing a stop" em `references/operator.md`, com a entrada no `## Contents`.

Fora:

- `workflow/roadmap-release.js`, `coordinator.js` e as libs embutidas de `plugins/productivity-tools/lib/` (DEC-020; restrição em `state.md`).
- `tools/measure/collect.mjs` e `session-metrics.mjs`: o coletor não muda; as funções existentes do leitor (`readJsonl`, `requestsOf`, `toolUsesOf`, `spanOf`, `findingsOf`, `pluginVersionOf`, `listSessions`, `listAgents`) mantêm assinatura e retorno (contrato R8 da spec do E108).
- Versão do plugin: não sobe neste card (DEC-042: o bump é da publicação, no E118).
- A medida depois de publicar (tempo entre parada e relançamento, meta de até 15 min) é do N01/E108 e da medição pós-publicação, não deste card.

O que não fazer:

- Não criar um segundo parser de JSONL: todo acesso a transcrição passa por `transcript-reader.mjs` (risco do card: "Dois leitores de transcrição divergirem -> usar só o leitor do E108").
- Não devolver prompts, texto de mensagens, `cwd`, branch nem nome de pasta de projeto na saída do `explain`. Todo texto livre que sai (`label`, `description`, `workflow`, `cause.status`, `cause.error`) passa por uma única função de limpeza. Ela troca por `<redacted>` os caminhos absolutos (`/…`, `~/…`, `<letra>:\…`, `\\…`), o `os.homedir()`, o `--cwd`, o basename dele e o nome da pasta de projeto derivada, e corta o texto em 120 caracteres (o `error` em 300).
- Não versionar transcrição real como fixture (repositório público): as fixtures são sintéticas, montadas pelo teste num diretório temporário.
- Não mexer nos modos `group`, `read`, `check` e `procs` do `verify-run.mjs`, que o workflow usa com payload assinado.
- Não acrescentar pergunta ao skill: o limite de quatro perguntas de `SKILL.md:17` continua.

## Desenho

### Critério 1: o script resume a execução parada

**Onde.** O `explain` entra em `verify-run.mjs`, que já é o script de conferência pós-execução do `roadmap-release` (`verify-run.mjs:2`), já está na lista `SKILL_SCRIPTS` do preflight (`preflight.mjs:228`) e já tem regra de permissão própria (`Bash(node *verify-run.mjs" *)`, citada em `workflow/docs.test.mjs:133`); a evidência do card é `verify-run.test.mjs` (R1). Como quem chama é uma pessoa ou uma sessão limpa, e não o workflow, o `explain` não usa o payload assinado: o `cli` (`verify-run.mjs:449-487`) ganha um desvio no começo para `argv[0] === 'explain'`, antes do teste `argv.length !== 2` e do `REQUIRED` (`verify-run.mjs:442-463`), que ficam iguais para os outros quatro modos (R2). A mensagem de uso de `verify-run.mjs:457` passa a citar `explain`, e o cabeçalho (`verify-run.mjs:2-29`) documenta o modo novo.

**Linha de comando.** `node verify-run.mjs explain [--root <dir>] [--cwd <dir>] [--session <sid>] [--run <wf_id>]`. `--root` é a pasta de transcrições (padrão `$CLAUDE_CONFIG_DIR/projects`, senão `~/.claude/projects`). A pasta de projeto é derivada de `--cwd` (padrão `process.cwd()`) trocando todo caractere fora de `[A-Za-z0-9]` por `-`, a convenção observada nas pastas locais (por exemplo `-home-...-claude-play`). Sem `--session`, a sessão escolhida é a mais recente, pelo maior timestamp de `spanOf`, que tem pelo menos uma execução de workflow ou um subagente: a própria sessão limpa, que só roda Bash, fica de fora (R10). Sem `--run`, a execução escolhida é a última lançada na sessão. Saída: uma linha JSON `{ tool: 'verify-run', mode: 'explain', run, phase, cause, open, longest, timeouts, digest }`, exit 0; argumento inválido, pasta ausente ou nada encontrado dá `{ tool, mode, error }` com exit 2, como o `refuse` de `verify-run.mjs:456`.

**Leitor (E108).** `transcript-reader.mjs` ganha funções exportadas e sem estado, e o comentário de `transcript-reader.mjs:1-3` passa a dizer que os campos estruturados do resultado do Workflow e do journal também são devolvidos (R3):

- `workflowRunsOf(lines)`: para cada `tool_use` de nome `Workflow` da sessão principal, `{ runId, workflowName, launchedAt, end }`. `runId` e `workflowName` vêm do `toolUseResult` da resposta (formato medido nas transcrições locais: `status: "async_launched"`, `runId: "wf_..."`, `workflowName`); `end` vem da mensagem de usuário com `<task-notification>` cujo `<tool-use-id>` é o mesmo do lançamento: `{ t, status, result }`, com `status` o texto de `<status>` e `result` o objeto JSON de `<result>` ou `null` quando não há ou não é JSON. Sem notificação, `end` é `null`.
- `journalOf(file)`: lê `journal.jsonl` da pasta `subagents/workflows/<runId>/` pelo `readJsonl` existente (`transcript-reader.mjs:7`) e devolve `{ started: [{ agentId, label, phase }], finished: [agentId] }`, com os eventos `started` e `result` (formato medido: `started` tem `agentId`, `key`, `label`, `phase`; `result` tem `agentId` e `result`). O conteúdo de `result` não é devolvido.
- `timeoutsOf(lines)`: para cada `tool_use` `Bash` cuja resposta traz `toolUseResult.timedOutAfterMs` numérico (campo medido nas transcrições locais), `{ description, timeoutMs, afterMs }`, com `timeoutMs` de `input.timeout` ou `null` (R5).

Os agentes da execução saem do `listAgents` existente (`transcript-reader.mjs:208-221`), filtrados pela pasta do caminho não enumerável `file` igual a `subagents/workflows/<runId>`; o `listAgents` não muda.

**Campos da saída, item a item.**

- Execução (`run`): `{ id, workflow, launchedAt, endedAt, minutes, agents }`. `id` e `workflow` de `workflowRunsOf`; `launchedAt` é o timestamp do lançamento; `endedAt` é o `t` da notificação ou, sem ela, o maior `spanOf.max` dos agentes da execução; `agents` é a contagem. Em modo Agent (sessão sem `Workflow`, R7), `id` é `null`, `workflow` é `'agent-mode'` e as datas vêm do `spanOf` dos subagentes diretos.
- Fase (`phase`): `{ phase, label }` do último evento `started` do journal. Em modo Agent, `phase` é `null` e `label` é o `meta.description` do subagente mais recente.
- Causa (`cause`), em ordem de precedência (R4): com notificação e `result`, `{ kind: 'result', status: result.status, failKinds: [{ id, failKind }] dos itens de result.results com failKind, actions: [{ kind, deliverable }] de result.operatorActions, error: result.error cortado em 300 caracteres }`; com notificação sem `result`, `{ kind: 'ended', status }` com o texto de `<status>`; sem notificação, `{ kind: 'no-end', status: null }` (a execução ou a sessão morreu). Em modo Agent, `{ kind: 'agent-mode', status: null }`.
- Agentes abertos (`open`): rótulos dos `started` sem `result` no journal (em modo Agent, vazio). É o sinal mais direto de onde a execução morreu.
- Agentes mais longos (`longest`): até 5, por minutos de `spanOf` decrescente, `{ label, agentType, minutes, requests }`, com `label` de `meta.description` (senão o `label` do journal), `agentType` de `meta.agentType` e `requests` de `requestsOf(...).length`.
- Comandos com timeout (`timeouts`): até 20, `{ agent, description, timeoutMs, afterMs }`, de `timeoutsOf` sobre cada agente da execução e sobre a sessão principal dentro da janela da execução (`agent` é `'main'` nesse caso).

A saída leva o `digest` de `signDigest` (`verify-run.mjs:41`), como os outros modos, e fica abaixo de 8000 caracteres pelos limites acima (R9).

**Teste (`verify-run.test.mjs`, evidência do critério 1).** O teste monta num `mkdtempSync` uma árvore sintética `<root>/<pasta de projeto>/<sid>.jsonl` com um lançamento de `Workflow`, uma notificação `<task-notification>` com `<result>` `{ status: 'needs-operator', results: [...failKind], operatorActions: [...] }`, e `<sid>/subagents/workflows/wf_.../` com `journal.jsonl` (um agente iniciado sem `result`), agentes `agent-*.jsonl` com timestamps de durações conhecidas, `meta.json` e um `Bash` com `timedOutAfterMs`. Roda `node verify-run.mjs explain --root <tmp> --cwd <dir fictício>` por `spawnSync` (como `run` em `verify-run.test.mjs:18-23`) e confere: `run.id`, `phase`, `cause.kind === 'result'` com `status`, `failKinds` e `actions`, `open`, a ordem de `longest`, `timeouts`, o `digest`, e que nenhum texto de prompt da fixture aparece na saída, nem o `--cwd`, o basename dele, o nome da pasta de projeto e um caminho absoluto plantados de propósito na `description` de um agente, na de um Bash com timeout e no `error` do `<result>`. Casos a mais: sem notificação (`cause.kind === 'no-end'`), sessão em modo Agent, `--run` e `--session` explícitos, e a sessão limpa mais recente sem subagentes sendo pulada. Os testes das funções novas do leitor vão em `transcript-reader.test.mjs` (formato de cada evento, notificação sem `<result>`, `<result>` que não é JSON, `timedOutAfterMs` ausente).

### Critério 2: o agente usa o script e não lê a transcrição na sessão principal

`SKILL.md` ganha, no passo 6 (`SKILL.md:58`), um item curto: quando o resultado não é `done`, ou a execução morreu sem resultado, o diagnóstico é uma chamada de Bash a `node <dir>/scripts/verify-run.mjs explain` (com `<dir>` resolvido como no passo 2, `SKILL.md:30`), e o relatório traz a saída dele; esta sessão não lê transcrição, journal nem arquivos de `subagents/`. O relançamento (a retomada do passo 4, `SKILL.md:51`) é recomendado a partir de uma sessão limpa só quando não há pergunta (4) pendente ou a resposta da pessoa já está nos args da retomada; a fonte é o relatório commitado (`reportPath`), como o item 5 do passo 6 já prevê depois de uma compactação (`SKILL.md:63`), ou o item 6 quando `reportPath` é null; a saída do `explain` é diagnóstico, nunca fonte de args. O item não cria pergunta nova (limite de `SKILL.md:17`).

`references/operator.md` ganha a seção "Diagnosing a stop", depois de "Resuming a run" (`operator.md:63`), com a linha de comando, os campos da saída e a regra de sessão limpa, e a entrada correspondente no `## Contents` (`operator.md:5-15`). A própria seção "Diagnosing a stop" diz que, numa parada em modo Agent, o mesmo `explain` sem `--run` resume os subagentes da sessão; a seção "Agent mode and the integration queue" não muda (o E109 a reescreve).

A verificação é humana, pela regra de `.claude/rules/skills.md` para mudança de comportamento de skill: um subagente segue o `SKILL.md` literalmente numa parada simulada (a fixture sintética do critério 1, copiada para um diretório de rascunho fora do repositório), e um revisor opus delegado (DEC-021) confere que ele chamou o `explain` e não abriu transcrição na sessão principal.

## Deixado para o plano

- Divisão em tarefas (leitor, depois `explain`, depois texto do skill) e ordem dos commits.
- Nomes exatos dos helpers internos do `explain` e forma de montar a fixture sintética no teste.
- Conferir se `workflow/docs.test.mjs` ou `flow.test.mjs` testam o texto do `operator.md` ou do `SKILL.md` que muda, e ajustar só o necessário.
- Comandos de verificação na entrega: `node --test` dos dois arquivos de teste, `node --test "plugins/**/*.test.mjs"` e `node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools`; a suíte usa a porta fixa do sandbox, então não roda em paralelo com outra execução.
- Nível da cerimônia (N09): o card toca `SKILL.md` e `operator.md`, caminhos sensíveis.

```json data
{
  "schema": "spec/1",
  "id": "E113",
  "title": "Diagnóstico de parada determinístico e sessão orquestradora enxuta",
  "mode": "interactive",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dada uma execução parada simulada, quando o script roda, então resume execução, fase, causa, agentes mais longos e comandos com timeout {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/scripts/verify-run.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dado o SKILL.md depois do card, quando um agente o segue numa parada, então usa o script e não lê a transcrição na sessão principal {verify: human; evidence: revisor opus delegado, no teste de comportamento do skill}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "O script de diagnóstico é um modo novo do verify-run.mjs ou um arquivo novo (operator-digest.mjs)?",
      "decision": "Modo explain do verify-run.mjs.",
      "basis": "A evidência do card é verify-run.test.mjs; o verify-run.mjs já está em SKILL_SCRIPTS do preflight (preflight.mjs:228) e tem regra de permissão própria, então o explain não pede regra nova.",
      "alternative": "Arquivo novo operator-digest.mjs com teste próprio.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "O explain usa o payload assinado (encodeURIComponent(JSON) com digest) dos outros modos?",
      "decision": "Não: argumentos simples (--root, --cwd, --session, --run), num desvio no começo do cli antes da conferência de payload; os outros quatro modos ficam iguais.",
      "basis": "Quem chama é uma pessoa ou uma sessão limpa, não o workflow; o modo só lê, e o digest de payload serve para o workflow provar o que mandou rodar.",
      "alternative": "Exigir payload com nonce e digest também no explain.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Onde mora a leitura do journal, da notificação do Workflow e dos timeouts?",
      "decision": "Em funções novas exportadas do transcript-reader.mjs do E108 (workflowRunsOf, journalOf, timeoutsOf), sem mudar as oito funções existentes; o verify-run.mjs só compõe.",
      "basis": "Risco do card: dois leitores de transcrição divergirem, guarda usar só o leitor do E108; R8 da spec do E108 fixa o contrato existente, que fica intacto.",
      "alternative": "Parser próprio dentro do verify-run.mjs.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "De onde sai a causa da parada?",
      "decision": "Do <result> JSON da notificação <task-notification> do Workflow na sessão principal (status, failKind por entrega, kind e deliverable das operatorActions, error cortado em 300 caracteres); sem result, do <status>; sem notificação, kind no-end com os agentes abertos do journal.",
      "basis": "O formato medido nas transcrições locais traz o resultado do workflow só nessa notificação; o journal tem started e result por agente, mas sem o resultado final.",
      "alternative": "Ler o relatório commitado no alvo (reportPath) com git.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Como reconhecer um comando com timeout?",
      "decision": "Resposta de Bash com toolUseResult.timedOutAfterMs numérico; timeoutMs vem de input.timeout.",
      "basis": "Campo medido nas transcrições locais; casar texto de saída como 'timed out' pega falsos positivos em código e prosa (medido no mesmo levantamento).",
      "alternative": "Expressão regular sobre o texto do tool_result.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "A execução parada simulada é fixture versionada ou montada no teste?",
      "decision": "Montada pelo teste num diretório temporário, com dados sintéticos.",
      "basis": "Repositório público: nenhuma transcrição real entra no git; o verify-run.test.mjs já monta repositórios temporários.",
      "alternative": "Fixture sintética versionada em scripts/fixtures/.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R7",
      "question": "O explain cobre entregas em modo Agent, sem Workflow?",
      "decision": "Sim: numa sessão sem lançamento de Workflow, resume os subagentes diretos (fase pelo meta.description do mais recente, cause.kind agent-mode, mais longos e timeouts).",
      "basis": "DEC-023 fixa o modo Agent como executor deste roadmap, então as paradas reais deste ciclo são dessas sessões.",
      "alternative": "Só execuções do roadmap-release, com erro em sessão sem Workflow.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R8",
      "question": "Onde vai a orientação de sessão limpa?",
      "decision": "Um item curto no passo 6 do SKILL.md e a seção Diagnosing a stop no operator.md (com entrada no Contents; o caso do modo Agent fica na própria seção nova).",
      "basis": "O card pede o SKILL.md; o detalhe vai para a referência, como pede .claude/rules/skills.md.",
      "alternative": "Todo o texto no SKILL.md.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R9",
      "question": "Quais limites a saída tem?",
      "decision": "Até 5 agentes mais longos, até 20 timeouts, error cortado em 300 caracteres, sem prompts, texto, cwd, branch nem nome de pasta de projeto; a linha fica abaixo de 8000 caracteres.",
      "basis": "O objetivo é poupar contexto da sessão que lê a saída; o leitor do E108 já exclui texto e caminhos.",
      "alternative": "Saída completa com todos os agentes.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R10",
      "question": "Qual sessão o explain escolhe sem --session?",
      "decision": "Na pasta de projeto derivada de --cwd (caracteres fora de [A-Za-z0-9] viram '-'), a sessão mais recente com execução de workflow ou subagente; a sessão limpa que só roda Bash fica de fora.",
      "basis": "O explain roda da sessão limpa, que seria a mais recente; a convenção do nome de pasta foi observada nas pastas locais, e --session cobre o caso em que ela não vale.",
      "alternative": "Exigir sempre --session.",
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
      "input": "Execução sem notificação de fim (sessão ou workflow morreu).",
      "expected": "cause.kind é no-end, open lista os agentes iniciados sem result e endedAt vem do último timestamp dos agentes."
    },
    {
      "id": "C2",
      "input": "Notificação com <result> que não é JSON válido.",
      "expected": "cause.kind é ended com o texto de <status>; nada quebra."
    },
    {
      "id": "C3",
      "input": "Pasta de projeto ou sessão inexistente, ou nenhuma sessão com execução.",
      "expected": "Saída { tool, mode, error } com exit 2, sem caminho da pasta de projeto no texto."
    },
    {
      "id": "C4",
      "input": "Sessão em modo Agent, sem lançamento de Workflow.",
      "expected": "run.workflow é agent-mode, run.id é null, cause.kind é agent-mode, e longest e timeouts vêm dos subagentes diretos."
    },
    {
      "id": "C5",
      "input": "Linha parcial ou corrompida no journal ou nas transcrições.",
      "expected": "A linha é pulada pelo readJsonl existente e o resumo sai com o resto."
    }
  ]
}
```
