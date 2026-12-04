# Spec E108 -- Coletor determinístico de custo e tempo

## Intenção

Card E108 do roadmap pós-2.10.4 (REQ-006, REQ-036, REQ-060; item N01 do plano de release). Hoje cada análise de custo reescreve scripts sobre as transcrições do Claude Code, e as metas estimadas do plano não se medem. O card entrega duas fatias, cada uma utilizável sozinha:

1. um leitor de transcrições como módulo do plugin `productivity-tools`, ao lado do `verify-run.mjs`, que o `tools/measure` importa como já faz em `tools/measure/run-batch.mjs:20-22` e que o N08 poderá reusar;
2. um coletor no `tools/measure` que emite, em JSON, por execução, versão do plugin, papel e rótulo: tokens por tipo e custo, pausas acima do TTL do cache, duração, spawns por entrega e achados por revisor.

## Escopo

Dentro:

- `plugins/productivity-tools/skills/roadmap-release/scripts/transcript-reader.mjs` (novo) e seu teste ao lado.
- `tools/measure/collect.mjs` (novo), seu teste `tools/measure/collect.test.mjs` e uma fixture sintética versionada em `tools/measure/fixtures/collector/`.
- Métricas do card: tokens por tipo (entrada, escrita de cache de 5 min e de 1 h, leitura de cache, saída) e custo; primeira requisição; pausas acima do TTL com a perda em reescrita de cache; `duration_ms` por agente e por execução; spawns por entrega; achados por revisor; sessão orquestradora (custo e contexto médio por requisição).
- Uma comparação determinística dos totais do coletor com o `metrics.json` do `session-metrics.mjs`, para o critério 2.

Fora:

- Os itens extras do N01 que o card não cita (custo e minutos por nível e executor, partes por projeto, leitura de cache na primeira requisição de pares, reexecuções de revisor retomada versus não retomada, itens de `authorizeExternal`, fingerprints por entrega, minutos entre invocações). Ficam para quem os medir (ver R6).
- Qualquer mudança em `.js` de workflow ou nas libs embutidas de `plugins/productivity-tools/lib/` (DEC-020: nada disso antes do E119).
- Subir versão do plugin (DEC-042: só na publicação).
- Rodar `run-batch.mjs`, `run-baseline.mjs` ou qualquer `claude -p` pago.

O que não fazer:

- Não mudar `tools/measure/session-metrics.mjs`: ele é a referência do critério 2 e, se mudasse junto, a comparação ficaria circular.
- Não copiar para o repositório (público) conteúdo, nomes ou caminhos da execução 2.8.0 guardada; ela fica fora do git e é indicada pelo orquestrador na hora de medir.
- Não pôr em saída commitada nenhum caminho, nome de projeto, id de sessão ou texto de transcrição.

## Design

### Critério 1 -- JSON por execução, versão, papel e rótulo, sem conteúdo nem pasta de projeto

**Leitor (plugin).** `transcript-reader.mjs` fica em `plugins/productivity-tools/skills/roadmap-release/scripts/`, junto do `verify-run.mjs` (REQ-060, N01). Não é lib embutida nem `.js` de workflow, então a DEC-020 não o barra; usa só `node:fs`, `node:path` e `node:crypto`. Exporta funções sem estado:

- `readJsonl(file)`: linhas JSON e tolerância a CRLF e a linha parcial, com o mesmo contrato de `tools/measure/session-metrics.mjs:10-21`;
- `requestsOf(lines)`: uma requisição por `message.id` (senão `requestId`), ficando a cópia com maior `output_tokens` e saindo `<synthetic>`, como em `session-metrics.mjs:30-41`. Cada requisição vira `{ t, model, tokens: { input, cacheWrite5m, cacheWrite1h, cacheRead, output } }`, com a regra de `cache_creation` ausente de `session-metrics.mjs:49-60`, em ordem de `t` (as sem timestamp vão ao fim, na ordem do arquivo);
- `toolUsesOf(lines)`: cada `tool_use` uma vez por id (`session-metrics.mjs:117-129`), devolvendo `{ name, model?, description? }`; o `description` só segue para quem chama, que decide o que emitir;
- `spanOf(lines)`: `{ min, max }` dos timestamps válidos (`session-metrics.mjs:141-149`) ou `null`;
- `findingsOf(lines)`: achados do último retorno estruturado do agente, contados por severidade (ver R4), ou `null`;
- `pluginVersionOf(lines)`: o primeiro semver que aparece logo depois de `productivity-tools/` em entradas de `tool_use` e em textos de sistema; devolve só o semver, nunca o caminho (ver R3);
- `listSessions(root)` e `listAgents(sessionDir)`: a mesma árvore lida por `session-metrics.mjs:273-305` (`<root>/<pasta>/<sid>.jsonl`, `subagents/agent-*.jsonl` com `.meta.json`, e `subagents/workflows/wf_*/`). O nome da pasta de projeto é usado só para abrir arquivos e nunca sai no retorno.

O leitor não lê nem devolve `cwd`, `gitBranch`, `content` de texto ou prompts, exceto pelo `description` dos `tool_use` e dos metadados, que o coletor trata pela R2.

**Coletor (`tools/measure/collect.mjs`).** Importa o leitor por caminho relativo, como `run-batch.mjs:20-22`, e reusa de `session-metrics.mjs` só o que já é exportado e puro: `classifyRole` e `normalizeLabel` (`session-metrics.mjs:199-238`), `family` (`:23-27`), `costOf` e `loadPrices` (`:43-77`) com `tools/measure/prices.json`. CLI: `node tools/measure/collect.mjs --root <dir> --out <dir> [--runs <manifesto.json>] [--prices <arquivo>] [--against <metrics.json>]`, com a mesma trava de `--out` dentro do repositório só sob `tools/measure/out/` (`session-metrics.mjs:455-460`). Grava `collect.json` em `--out`. Saída `2` para uso errado, como `session-metrics.mjs:462-471`.

Formato de `collect.json` (`schema: "collect/1"`), um item por execução em `runs`:

- `run`: `attempt-<n>` quando `--runs` é dado (o mesmo `attempts.json` que o `session-metrics.mjs --runs` lê: `attempts[].n`, `attempts[].sessions` e, opcional, `attempts[].version`), ou `run-<n>` pela ordem de `listSessions` sem manifesto (nunca o id de sessão, R1); `sessions`: só a contagem;
- `version`: a versão do plugin (R3) ou `null`;
- `durationMs`: soma, por sessão, de último menos primeiro timestamp, como `session-metrics.mjs:325` e `:379`;
- `totals.agents` e `totals.main`: `{ requests, tokens, cost }` com as mesmas definições do `total` e do `main` do `session-metrics.mjs` (`total` só agentes, `main` só a sessão orquestradora fora de `isSidechain`, `session-metrics.mjs:175-195` e `:307-308`); `totals.main.avgContext` é a média de `input + cacheWrite5m + cacheWrite1h + cacheRead` por requisição;
- `roles.<papel>` e `labels.<rótulo>`: `{ role, agents, requests, tokens, cost, durationMs, firstRequest, pauses, findings }`. `durationMs` é a soma do vão de cada agente (R8 do relatório de 2026-11-30, pelo N01); `firstRequest` é `{ context, cacheRead, cacheWrite }` médios da primeira requisição dos agentes do grupo; `pauses` é `{ count, lossUsd }` pela R5; `findings` é `{ critical, important, minor, other }` somados ou `null` quando nenhum agente do grupo tem retorno estruturado; agentes de papéis diferentes com o mesmo rótulo: `labels.<rótulo>.role` é `mixed`;
- `deliveries.<Eid>`: `{ spawns, cost, durationMs }`, onde o id da entrega sai de `^e(\d+)\b` no rótulo bruto, sem diferença de maiúsculas (cobre `e108:` dos workflows e `E108 …` do modo Agent), em maiúscula; agentes sem prefixo caem em `deliveries["-"]`;
- `unpriced`: famílias sem preço, como `session-metrics.mjs:385`.

Teste (`tools/measure/collect.test.mjs`, evidência do critério): roda `main` sobre a fixture para um diretório temporário e confere: um item por execução do manifesto; `version`, `roles`, `labels`, `deliveries`, `pauses` e `findings` com os valores calculados à mão para a fixture; e que o texto de `collect.json` não contém o nome da pasta de projeto da fixture, nenhum id de sessão da fixture, nenhum texto com o prefixo `[fab]` e nenhum valor de `cwd`. A fixture põe de propósito um `cwd` e um nome de pasta reconhecíveis e fabricados (ex.: `cwd` `/fab/fab-collector-proj`, pasta `fab-collector-proj`), que não casam com os padrões `PATHS` de `session-metrics.test.mjs:254-258`; o `collect.test.mjs` não escreve caminho pessoal literal (monta com `join`, como `session-metrics.test.mjs:316-318`). Ela segue as regras de privacidade já testadas em `tools/measure/session-metrics.test.mjs:286-314` (uuids `00000000-0000-4000-8000-*`, ids `agent-afab*`, texto com `[fab]`), e assim o teste de privacidade existente continua verde sobre ela.

Teste do leitor (`transcript-reader.test.mjs`, ao lado dele, rodado por `node --test "plugins/**/*.test.mjs"`): dedupe por id com a maior saída, divisão de cache 5 min e 1 h, CRLF e linha parcial, `findingsOf` com e sem retorno estruturado, `pluginVersionOf` devolvendo só o semver, e listagem que não devolve o nome da pasta.

### Critério 2 -- Totais iguais aos do `session-metrics.mjs` em até 1% sobre a execução 2.8.0 guardada

A verificação é humana, feita pelo orquestrador contra a cópia privada da 2.8.0, que fica fora do git. A spec prepara o caminho determinístico para isso:

- `compareTotals(collected, metrics)` em `collect.mjs` casa as execuções por ordem (custo `null` dos dois lados conta como igual; `null` de um lado só dá `ok: false`) e, para `totals.agents` contra `total` e `totals.main` contra `main` do `metrics.json`, calcula a diferença relativa de cada tipo de token e do custo (`|a - b| / |b|`, conforme a R9, que substituiu a fórmula anterior com piso de 1 no denominador); execução sem nenhum token dos dois lados, ou zero execuções, dá `ok: false`. Devolve `{ maxRelDiff, ok: maxRelDiff <= 0.01, rows }`, onde `rows` traz só os números, sem nomes de execução nem de sessão;
- com `--against <metrics.json>`, a CLI imprime esse objeto em stdout e sai `0` com `ok` verdadeiro e `1` com falso;
- o orquestrador roda `session-metrics.mjs` e `collect.mjs --against` sobre a mesma raiz e o mesmo agrupamento por execução, com `--out` fora do repositório, e registra no `log.md` só a linha `maxRelDiff` e o `ok`, sem caminho nem nome.

O teste do critério 1 cobre também `compareTotals` sobre a fixture (diferença `0` contra o `metrics.json` que `session-metrics.mjs` gera da mesma fixture, e um caso plantado acima de 1% que dá `ok: false`), para o critério 2 depender só da execução humana sobre os dados guardados.

## Deixado para o plano

- Ordem das tarefas (leitor antes do coletor, fixture junto do primeiro teste do coletor) e divisão em arquivos.
- Valores exatos da fixture e os esperados calculados à mão.
- Rodar, além de `node --test "tools/measure/**/*.test.mjs"`, `node --test "plugins/**/*.test.mjs"` (o leitor novo passa pelos testes de independência, codificação e orçamento de texto do plugin) e `node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools`.
- Uma linha no comentário de cabeçalho de `tools/measure/run-batch.mjs` não é necessária; a documentação do coletor fica no cabeçalho do próprio `collect.mjs`.

```json data
{
  "schema": "spec/1",
  "id": "E108",
  "title": "Coletor determinístico de custo e tempo",
  "mode": "interactive",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dada uma fixture sintética de transcrição, quando o coletor roda, então emite JSON por execução, versão, papel e rótulo, sem conteúdo de transcrição nem nome de pasta de projeto {verify: test; evidence: node --test \"tools/measure/**/*.test.mjs\"}"
    },
    {
      "id": "AC2",
      "text": "Dada uma execução 2.8.0 guardada, quando os totais são comparados com os do session-metrics.mjs, então a diferença é de até 1% (SRC-02) {verify: human; evidence: orquestrador, saída registrada no log}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Como identificar execuções e sessões no JSON sem vazar ids de sessão nem nomes de pasta?",
      "decision": "A execução usa o nome dado no manifesto --runs, ou run-<n> pela ordem; das sessões só sai a contagem; o nome da pasta de projeto nunca entra no retorno do leitor.",
      "basis": "O card proíbe nome de pasta de projeto na saída e .claude/rules/measure.md proíbe commitar ids de sessão; run-batch.mjs já mantém o agregado sem ids de sessão.",
      "alternative": "Repetir o id de sessão como o session-metrics.mjs faz em run e sessions.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Como emitir o rótulo do agente sem copiar texto livre da transcrição?",
      "decision": "O rótulo normalizado sai como está só quando casa com ^[a-z0-9:_-]{1,40}$, quando classifyRole o reconhece por uma regra da tabela de papéis, e quando cada segmento separado por :, - ou _ é um índice (t<n>, e<n>, r<n>, g<n> ou número) ou uma palavra do vocabulário fechado dos rótulos do plugin, com dígitos finais opcionais. Senão sai free:<hash>.",
      "basis": "Os rótulos dos workflows do plugin são estruturados (t1:impl, spec-review1), mas descrições de agentes em modo Agent são texto livre e podem conter nomes de projeto; o card proíbe conteúdo de transcrição. As regras por prefixo (^docs, ^merge, ^status-, exec:) casariam docs-<projeto>.",
      "alternative": "Emitir todo rótulo normalizado como está.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "De onde vem a versão do plugin de cada execução?",
      "decision": "Do campo version do manifesto --runs quando existe; senão do primeiro semver depois de productivity-tools/ nos tool_use e textos de sistema da sessão principal; senão null.",
      "basis": "A transcrição traz a versão do Claude Code, não a do plugin; o caminho do cache do plugin (cache/claude-play/productivity-tools/<versão>/) aparece nos argumentos que os workflows passam, e só o semver é copiado.",
      "alternative": "Exigir sempre a versão no manifesto.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Como contar achados por revisor?",
      "decision": "Pelo array issues do último retorno estruturado do agente (entrada do último tool_use StructuredOutput, senão o último objeto JSON no texto final), somando por severity em critical, important, minor e other; sem retorno estruturado o valor é null, nunca zero.",
      "basis": "agents/task-reviewer.md e agents/final-reviewer.md devolvem achados numerados com severidade em issues; null distingue 'não medido' de 'nenhum achado'.",
      "alternative": "Contar marcadores de severidade no texto livre da resposta.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "O que conta como pausa acima do TTL e como medir a perda?",
      "decision": "Dentro de um agente (e da sessão principal), um vão entre requisições consecutivas acima de 300 s, ou acima de 3600 s quando a requisição anterior escreveu só em cache de 1 h, seguido de requisição com escrita de cache; a perda é o custo da escrita de cache dessa requisição seguinte.",
      "basis": "O N01 pede perdas por pausa acima do TTL, e o N03 e o N22 usam o limiar de 300 s; o TTL de 1 h vale para a escrita ephemeral_1h.",
      "alternative": "Medir só vãos acima de 300 s sem olhar a escrita seguinte.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "O coletor cobre todos os extras do N01 ou só as métricas do card?",
      "decision": "Só as métricas do card (tokens, custo, primeira requisição, pausas, duração, spawns, achados, sessão orquestradora); os extras do N01 ficam fora e entram quando o card que os mede precisar.",
      "basis": "O card E108 lista essas peças e dois critérios; os extras (nível, executor, authorizeExternal, fingerprints, reexecuções retomadas) dependem de E109, E110 e E112, que ainda não existem.",
      "alternative": "Implementar o N01 inteiro neste card.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R7",
      "question": "O session-metrics.mjs passa a importar o leitor novo?",
      "decision": "Não; session-metrics.mjs fica intacto e o leitor reimplementa as mesmas regras de dedupe e tokens; o coletor só reusa dele as funções puras de papel, família e preço.",
      "basis": "O critério 2 compara o coletor com o session-metrics.mjs; se ambos lessem pelo mesmo código, a comparação seria circular e não pegaria regressão do leitor.",
      "alternative": "Refatorar session-metrics.mjs para usar o leitor do plugin.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R8",
      "question": "Qual é o contrato público do leitor que o N08 vai reusar?",
      "decision": "Funções exportadas readJsonl, requestsOf, toolUsesOf, spanOf, findingsOf, pluginVersionOf, listSessions e listAgents, sem estado, devolvendo só números, nomes de ferramenta, modelo, timestamps, metadados de agente e semver.",
      "basis": "REQ-060 põe o leitor no plugin para reuso (N08); um contrato estreito evita que outro consumidor passe a depender de texto de transcrição.",
      "alternative": "Um único extract() que devolve o resultado agregado.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R9",
      "question": "Qual diferença relativa o critério 2 mede?",
      "decision": "|a-b|/|b|. Valores iguais, null incluído, dão 0. Referência zero, ausente ou não finita diante de valor diferente dá 1.",
      "basis": "O card exige até 1%, e o piso de 1 virava tolerância absoluta de US$ 0,01 para custo abaixo de US$ 1.",
      "alternative": "Manter max(|b|,1).",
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
      "input": "Linha JSONL parcial ou corrompida, com CRLF.",
      "expected": "A linha é ignorada e o resto do arquivo é lido, como no session-metrics.mjs."
    },
    {
      "id": "C2",
      "input": "Agente sem .meta.json ou com metadados ilegíveis.",
      "expected": "O agente conta com papel agent:general e rótulo vazio; não derruba a execução."
    },
    {
      "id": "C3",
      "input": "Transcrição sem nenhum timestamp válido.",
      "expected": "durationMs fica null e nenhuma pausa é contada."
    },
    {
      "id": "C4",
      "input": "Linha com cwd, gitBranch ou texto que contém o nome da pasta de projeto.",
      "expected": "Nenhum desses valores aparece em collect.json."
    },
    {
      "id": "C5",
      "input": "Revisor sem retorno estruturado.",
      "expected": "findings é null para ele, não zero."
    },
    {
      "id": "C6",
      "input": "--root sem sessão ou sessão do manifesto ausente.",
      "expected": "Saída 2, nada gravado."
    },
    {
      "id": "C7",
      "input": "Agentes de papéis diferentes com o mesmo rótulo.",
      "expected": "labels.<rótulo>.role é mixed."
    }
  ]
}
```
