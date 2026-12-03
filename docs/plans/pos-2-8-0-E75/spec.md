# Spec E75 -- Sessão medida e specs e planos mais curtos

## Intenção

Medir antes de enxugar (REQ-077, REQ-104): `tools/measure/session-metrics.mjs` passa a gravar a duração e a contagem de chamadas por ferramenta de cada execução. Depois, `spec-author.md` e `plan-author.md` trocam a releitura e a paráfrase do código por citação `arquivo:linha` (REQ-008). Nenhuma meta numérica de custo ou tempo.

## Escopo

- Dentro: `tools/measure/session-metrics.mjs` e o teste dele; o passo 2 de `plugins/productivity-tools/agents/spec-author.md` e de `plan-author.md`; `plugins/productivity-tools/scripts/agent-contracts.test.mjs`; a revisão delegada dos dois `SKILL.md` (spec-writer, plan-writer), registrada no `log.md` do roadmap.
- Fora: CSV (`metrics.csv` mantém as 15 colunas que o teste fixa), consumidores (`run-batch.mjs`, `lote-gate.mjs`, `sonda-e41-ac2b.mjs`), execuções pagas, porte agy (DEC-004).
- Não fazer: mexer em outros passos de `plan-author.md` (o E76 edita o mesmo arquivo depois); mudar as fixtures `tools/measure/fixtures/transcripts/`; rodar a suíte inteira no Windows (o gate do card é `node tools/gate/linux-run.mjs`); gravar caminho de perfil de usuário em arquivo; desviar de `.claude/rules/measure.md`.

## Desenho

AC1. Em `extract` (`session-metrics.mjs:283`), cada execução ganha `duration_ms`: para cada sessão, o maior `timestamp` menos o menor, entre as linhas do transcript principal e dos agentes (`listAgents`, linha 258); soma das sessões da execução; `null` quando nenhuma linha tem `timestamp` válido. O teste novo monta um transcript em pasta temporária com `timestamp` conhecidos (R1, R2).

AC2. `measureMain` (`session-metrics.mjs:141`) já desduplica `tool_use` de Agent/Task por `id` (linhas 151-164); o mesmo laço passa a contar todos os `tool_use` por `name` em `main.toolCalls`, e `measureAgent` (linha 117) conta os dos agentes; a execução recebe `toolCalls` = principal + agentes. O teste usa uma sessão com Bash, Read e Agent e confere `{ Bash, Read, Agent }` (R3).

AC3. O passo 2 de `spec-author.md:33` e de `plan-author.md:35` passa a mandar ler só os trechos tocados (Grep e Read com `offset`/`limit`), citar `arquivo:linha` no Desenho ou nas tarefas em vez de parafrasear ou colar código, e não reler arquivo já lido na chamada; no `plan-author`, partir das citações `arquivo:linha` da spec. Um teste novo em `agent-contracts.test.mjs` confere a frase da citação nos dois e `doesNotMatch` para `Read the code the (card|spec) touches until`. Os testes que fixam outras frases desses arquivos (`independence.test.mjs`, `spec-tool.test.mjs`, `flow.test.mjs:4730`, `adoption-text.test.mjs`) não tocam o passo 2.

AC4. `skills/spec-writer/SKILL.md:13` manda ler o código só para formular perguntas e `skills/plan-writer/SKILL.md` só despacha; nenhum dos dois manda reler código. O delegado (opus) confere e cita o resultado no `log.md`; só se achar contradição, a frase vai junto, sem mudar o fluxo.

## Fica para o plano

Ordem das tarefas (medida primeiro), texto exato das frases novas, nome dos testes.

```json data
{
  "schema": "spec/1",
  "id": "E75",
  "title": "Sessão medida e specs e planos mais curtos",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dada uma sessão com chamadas, quando session-metrics.mjs roda, então a saída traz duration_ms {verify: test; evidence: node --test tools/measure/session-metrics.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dada uma sessão com chamadas a Bash, Read e Agent, quando session-metrics.mjs roda, então a saída traz a contagem por ferramenta {verify: test; evidence: node --test tools/measure/session-metrics.test.mjs}"
    },
    {
      "id": "AC3",
      "text": "Dados spec-author.md e plan-author.md, quando lidos, então mandam citar arquivo:linha e não mandam reler o código inteiro {verify: test; evidence: node --test plugins/productivity-tools/scripts/agent-contracts.test.mjs}"
    },
    {
      "id": "AC4",
      "text": "Dados os SKILL.md de spec-writer e plan-writer, quando lidos, então não contradizem a regra dos agentes {verify: human; evidence: delegado (opus) revisa os dois SKILL.md e cita no log.md do roadmap}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Onde a duração e a contagem aparecem na saída?",
      "decision": "Só em metrics.json (campos novos por execução); metrics.csv fica igual.",
      "basis": "session-metrics.test.mjs fixa o cabeçalho e 15 colunas do CSV; campo novo no JSON não quebra run-batch, lote-gate nem sonda-e41-ac2b.",
      "alternative": "Colunas novas no CSV.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Como se calcula duration_ms de uma execução com várias sessões?",
      "decision": "Soma, por sessão, do maior timestamp menos o menor (principal e agentes); null sem timestamp; nome literal duration_ms, como no REQ-077.",
      "basis": "Somar por sessão não conta a pausa entre sessões retomadas; o nome segue o texto do requisito.",
      "alternative": "Do primeiro ao último timestamp da execução inteira, em campo camelCase durationMs.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Quais chamadas entram na contagem por ferramenta?",
      "decision": "Todo tool_use, por name, desduplicado por id: main.toolCalls e toolCalls da execução (principal mais agentes).",
      "basis": "Reaproveita a desduplicação já usada para Agent/Task e separa o custo do contexto principal do dos agentes.",
      "alternative": "Contar só no contexto principal.",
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
      "input": "Transcript sem nenhum timestamp (como as fixtures atuais).",
      "expected": "duration_ms é null e os demais contadores não mudam."
    },
    {
      "id": "C2",
      "input": "Mesmo tool_use repetido em várias linhas de streaming.",
      "expected": "Conta uma vez."
    }
  ]
}
```
