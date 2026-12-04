# Spec E129 -- Medida antecipada da retomada acha o prep que a parada gravou

## Intenção

Card E129 do roadmap pós-2.10.4 (REQ-027, REQ-080; causa em `docs/reports/2026-12-04-E104-linha-de-base-2-10-4.md:80`). Na sequência normal de parada e retomada, a parada grava o prep verde só no `run.json` da branch do card, e a medida antecipada da retomada (`preflight-early`) consulta `run-record.mjs baseline` sem pares `branch:dir`, que lê só o arquivo de prep do diretório git comum. Resultado: a retomada mede os portões de novo, e o reuso do E102 do roadmap anterior não acontece. O E129 faz a parada gravar também o arquivo de prep do diretório git comum, para que a consulta antecipada o ache.

## Escopo

Dentro:
- `plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js`: o passo que registra spec e plano no modo `run` passa a gravar também o prep do diretório git comum.
- Testes novos em `plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs` e `plugins/productivity-tools/scripts/run-record.test.mjs` que simulam parada e retomada.

Fora:
- O critério 3 (lote pago da 2.13.0, previsto pelo E124); esta spec não aprova nem gasta nada.
- `run-record.mjs` não muda: `baseline` sem pares já lê o arquivo do diretório git comum e recusa prep vermelho (`plugins/productivity-tools/scripts/run-record.mjs:124-146`).
- `coordinator.js` e as libs de `plugins/productivity-tools/lib/` não mudam; nenhuma lib embutida muda, então `embed.mjs --check` não é afetado.
- `release-specplan.js` não muda.

O que não fazer:
- Não passar pares `branch:dir` ao `preflight-early` (ver R1).
- Não afrouxar o casamento do prep: continua exigindo o mesmo `gatesKey`, `targetHead` igual à ponta do alvo e base verde.
- Não criar chamada de agente nova; o comando novo entra no prompt de um agente que já existe.
- Sem push, tag ou bump de versão.

## Desenho

**Por que a parada não grava o arquivo hoje.** No modo `run`, o agente que registra spec e plano roda `recAt('spec,plan')` quando a spec ou o plano foram feitos nesta invocação, e `prepRun()` só quando os dois foram pulados (`roadmap-release.js:2465`). `recAt` grava o prep dentro do `run.json` pelo `approve` (`roadmap-release.js:2370`, `run-record.mjs:98-122`); `prepRun` grava o arquivo `run-record-prep-<gatesKey>.json` do diretório git comum (`roadmap-release.js:1924`, `run-record.mjs:75-89`). Na parada, spec e plano são novos, então só o `run.json` recebe o prep; na retomada, os dois são pulados e o arquivo só aparece nesse passo, depois do `preflight-early` (relatório, linha 80).

**Onde o par `branch:dir` estaria disponível.** O `preflight-early` roda antes da discovery (`roadmap-release.js:1687-1699`). O par usa `order` e `disc.roadmapSlug` (`roadmap-release.js:1884`), e os dois só existem depois da discovery: `disc` vem de `preflight.mjs discover` (`roadmap-release.js:1712`), o slug é calculado lá (`skills/roadmap-release/scripts/preflight.mjs:696`, `:748`) e `order` sai da seleção sobre `disc.cards` (`roadmap-release.js:1771-1777`). Antes da discovery há só `A.deliverables`, que pode ser `"next"`, `"ready"` ou `"all"` (padrão `"next"`, `roadmap-release.js:27`), e `A.roadmap`, que é opcional. O par, então, só seria montável no caso de lista explícita com roadmap explícito. Por isso a saída escolhida é a segunda do card (R1).

**Critério 1 (reaproveita a base gravada).** Em `roadmap-release.js:2465`, quando a spec ou o plano rodaram nesta invocação e há base (`MODE !== 'plan-only' && pre.baseline`, a mesma condição que põe o prep no `approve` em `:2370`), o prompt pede, como dois comandos separados e cada um com falha ignorada, primeiro `recAt('spec,plan')` e depois `prepRun()`. Se `prepRun()` passa de CMD_CAP, ele sai do prompt e `out.concerns` recebe `run record: prep file left out, the prep command had <n> characters, above CMD_CAP; the next run measures the baseline again`. Um teste em `flow.test.mjs` cobre esse corte (C2) e a falta de base (C1): nos dois, o prompt de `E1:progress` não traz `run-record.mjs" prep`. Quando os dois foram pulados, fica como hoje (só `prepRun()`). Na retomada, a consulta do `preflight-early` (`roadmap-release.js:1693`) acha o arquivo e imprime o JSON; o passo 1 devolve `skipped=true` e não mede. A discovery corre, e o passo 4 do `preflight` (`roadmap-release.js:1884`) roda `baseline` com os pares, lê primeiro o mesmo arquivo (`run-record.mjs:131-135`) e devolve `recorded`, que `recordedBaseline` valida contra a ponta e o `gatesKey` (`roadmap-release.js:1076-1079`, `:1892`). Esse caminho de leitura já está coberto pelo teste `E102 AC1` (`flow.test.mjs:6732-6747`, `:6749`). O teste novo em `flow.test.mjs` roda duas invocações com o executor simulado. A asserção que fica vermelha antes da mudança é esta: no prompt de `E1:progress` da parada, com spec e plano feitos, aparece `run-record.mjs" prep "/r"` com payload de `gatesKey` igual a `gatesKeyOf()` e `targetHead` igual ao da base. Na retomada, o prompt de `preflight-early` consulta `baseline "/r" <alvo> <gatesKey>` com o mesmo `gatesKey` e o mesmo repositório do `prep` gravado. Os testes de `run-record.test.mjs` e os de AC2 são de caracterização (verdes antes) e ficam declarados assim. Na primeira, a parada: spec e plano feitos, e o prompt do agente de `:2465` contém tanto o `approve` quanto o `run-record.mjs" prep` com o `gatesKey` e o `targetHead` da base. Na segunda, a retomada: o `preflight-early` responde `skipped` à consulta, `preflight` devolve o `recorded`, e não há rótulo `preflight:reread-g*` nem medida de portões. O teste novo em `run-record.test.mjs` faz a sequência real: `approve` com prep na branch do card, `prep` com o mesmo payload e `baseline <repo> <target> <gatesKey>` sem pares, que imprime o prep.

**Critério 2 (prep que não serve mede como hoje).** Nada muda no casamento: `baseline` sai 1 quando o `gatesKey` difere, quando o `targetHead` não é a ponta do alvo ou quando algum portão está vermelho (`run-record.mjs:128-129`, `:145`). Nesse caso, o `preflight-early` mede os portões (`roadmap-release.js:1695`), e a medida antecipada vence (`:1891`). Os testes novos cobrem os três casos com um arquivo de prep gravado pela parada: `gatesKey` diferente, alvo que avançou depois da parada e base com portão vermelho. Em `run-record.test.mjs`, `baseline` sem pares sai 1; em `flow.test.mjs`, a retomada simulada tem o rótulo `preflight-early` com medida (sem `skipped`), como no teste do caminho sem registro (`flow.test.mjs:6724-6726`).

**Critério 3 (lote pago).** Conferido pelo revisor opus delegado, no relatório do lote pago que o E124 prevê, fora desta spec. O desenho deixa o sinal observável: na retomada, o `preflight-early` devolve `skipped` e não há medida de portões antes da discovery.

**Chamadas contadas da retomada (REQ-027).** Nenhuma chamada de agente é criada nem removida do código. Na parada, o agente de `:2465` roda um comando a mais no mesmo turno. Na retomada com prep que serve, o `preflight-early` continua sendo uma chamada, mas devolve `skipped` em vez de medir. Com isso, as chamadas `preflight:reread-g<i>` que a medida antecipada pode disparar (`roadmap-release.js:1652-1683`, `:1703`) deixam de ocorrer, e o `preflight` pula a medida dos portões. A contagem e o custo medidos ficam para o lote pago; esta spec não estima números.

**Tamanho.** Só `roadmap-release.js` cresce, pelo texto de um comando a mais e da sua condição no prompt de `:2465`. O teto que vale para ele é 255.000 caracteres LF (`skills/roadmap-release/workflow/size.test.mjs:27`), e também 286.500 (`discovery-slices.test.mjs`). `coordinator.js` e as libs embutidas nele não crescem.

**Pontos de contato com E122, E123 e E124 (specs em paralelo).**
- E122 (run-record key assinado e repetido; revisão final na falha): mexe no `key` de `run-record.mjs:57-64` e na leitura de `record` do setup (`roadmap-release.js:2378`). Também pode tocar `recordCmd`/`recAt` (`:1068-1075`, `:2370`) e `persistReviews` (`:2076-2093`). O E129 não toca esses pontos, mas edita a mesma linha `:2465`, que chama `recAt`: conflito textual provável se o E122 mudar a assinatura de `recAt`.
- E123 (evidência externa obsoleta): mexe no caminho de `gates-fix` e na resposta da retomada (`roadmap-release.js:2790-2806`). Não há sobreposição de linha; o ponto comum é só o teste de retomada em `flow.test.mjs`.
- E124 (agentType nas chamadas inline): o agente de `:2465` é uma chamada inline e ganha `agentType` no E124. Conflito textual na mesma chamada; quem integrar depois refaz o texto do outro.

## Deixado para o plano

- A forma exata do texto em `:2465` (dois comandos numa frase ou uma lista), contanto que fique claro que são dois comandos separados e que a falha de cada um é ignorada.
- Os nomes dos testes e as fixtures do executor simulado para a sequência parada e retomada em `flow.test.mjs`.
- Ordem de integração com E122 e E124 e quem refaz o texto de `:2465`.

```json data
{
  "schema": "spec/1",
  "id": "E129",
  "title": "Medida antecipada da retomada acha o prep que a parada gravou",
  "mode": "interactive",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dada uma parada simulada que gravou spec, plano e um prep verde, quando a retomada roda sobre o mesmo gatesKey e o mesmo alvo, então a medida antecipada reaproveita a base gravada e não mede os portões de novo {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs plugins/productivity-tools/scripts/run-record.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dado um prep gravado com gatesKey ou targetHead diferente, ou com base que não está verde, quando a retomada roda, então os portões são medidos como hoje {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs plugins/productivity-tools/scripts/run-record.test.mjs}"
    },
    {
      "id": "AC3",
      "text": "Dado o lote pago que o E124 prevê, quando a retomada do cenário fixo roda no candidato com este card, então o relatório mostra a base da parada reaproveitada, sem nova medida dos portões pelo preflight-early {verify: human; evidence: revisor opus delegado, no relatório do lote}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Qual saída o E129 usa: passar o par branch:dir na chamada baseline do preflight-early, ou gravar o prep no diretório git comum quando a parada registra spec e plano?",
      "decision": "Gravar o prep no diretório git comum (prepRun) no mesmo agente que registra spec e plano em roadmap-release.js:2465, sempre que houver base no modo run.",
      "basis": "O par depende de order e disc.roadmapSlug, que só existem depois da discovery (roadmap-release.js:1712-1777, preflight.mjs:696); antes dela A.deliverables pode ser next/ready/all e A.roadmap é opcional. A gravação no diretório git comum não depende da seleção, não cria chamada e não muda run-record.mjs.",
      "alternative": "Montar pares branch:dir no preflight-early a partir de A.deliverables explícito e do nome da pasta de A.roadmap, só quando os dois existem.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Como o comando novo entra no agente de roadmap-release.js:2465 sem passar do limite do Git Bash?",
      "decision": "Como um segundo comando separado depois do approve, com falha ignorada; o prepRun só é incluído quando o seu tamanho não passa de CMD_CAP, como o corte que recordCmd já faz.",
      "basis": "CMD_CAP existe porque o Git Bash corta bash -c em 8186 caracteres (roadmap-release.js:1065-1066); juntar os dois comandos numa linha poderia passar do limite. Sem prep no arquivo, a retomada só mede como hoje.",
      "alternative": "Juntar approve e prep numa linha só, com &&.",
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
      "input": "Modo plan-only, ou invocação sem base (checkout de outra pessoa sem autorização).",
      "expected": "Quando a spec ou o plano rodaram nesta invocação, nenhum prep novo é gravado, nem no run.json nem no diretório git comum (mesma condição `MODE !== 'plan-only' && pre.baseline` de roadmap-release.js:2370). O caminho em que spec e plano foram pulados fica como hoje: chama `prepRun()` sem essa condição (roadmap-release.js:2465)."
    },
    {
      "id": "C2",
      "input": "O comando prep falha ou passa de CMD_CAP na parada.",
      "expected": "A falha é ignorada e o arquivo não é gravado; a retomada mede os portões como hoje."
    },
    {
      "id": "C3",
      "input": "Duas paradas de cards diferentes gravam o prep com o mesmo gatesKey e pontas diferentes.",
      "expected": "Fica o último arquivo gravado; a retomada só o usa se o targetHead dele é a ponta atual do alvo, senão mede."
    },
    {
      "id": "C4",
      "input": "Retomada em que a spec ou o plano mudaram e são refeitos.",
      "expected": "O agente de :2465 roda o approve e o prep de novo, com o lastGood atual."
    }
  ]
}
```
