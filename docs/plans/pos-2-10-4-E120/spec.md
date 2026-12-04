# Spec E120 -- Leituras em paralelo e limpeza dos ramos só-agy

## Intenção

Cada leitura fatiada (discovery, releituras de registro, cargas de spec e plano) hoje paga uma latência de agente por fatia, em série; numa retomada isso soma dezenas de agentes `script-runner` de cerca de 10 s um depois do outro (REQ-017, plano-fonte N13a em `docs/plans/2026-12-03-plano-release-pos-2-10-4.md:186`). Este card faz a fatia 0 continuar sozinha (ela traz a contagem) e despacha as fatias 1..n-1 juntas, no pai e no filho, sem acrescentar, remover, condicionar nem trocar o modelo de nenhuma chamada do caminho feliz (REQ-067, DEC-017). No mesmo card sai o único ramo de função pura que nenhum chamador vivo alcança, herança do porte agy.

## Escopo

Dentro:

- `readSlices` em paralelo depois da fatia 0, nas duas cópias idênticas: `plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js:1597` (pai) e `plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js:729` (filho). Isso cobre todos os chamadores: discovery (`roadmap-release.js:1715`), releituras de registro (`readBack`, `roadmap-release.js:1632-1637`, usado pelos `:status-*-read` e `:docs-read*`) e cargas fatiadas de spec e plano (`release-specplan.js:827`).
- Retirar o ramo sem `ctx.capture` de `buildImplPrompt` (`roadmap-release.js:604`), com a contagem de caracteres liberados.
- No executor simulado, uma latência fixa por chamada que conte quantas latências em série cada leitura leva (`fixtures/flow-exec.mjs:240`).
- Testes de paridade do caminho feliz com leituras de várias fatias, e de retomada pelo journal.

Fora:

- `preflight-early` em paralelo com a discovery: negado por esta spec (R1, abaixo); fica para um card que possa mudar chamadas com lote.
- As fatias em paralelo do `coordinator.js` (vão com o N10, DEC-010).
- Juntar as cinco chamadas da carga (`check`, `emit`, `blob`, `head`, `porcelain`, `release-specplan.js:819-831`) numa só: é o N13b, que muda contagem de chamadas.
- Os esquemas `S_COMMITTED`, `S_SPEC` e `S_PLANREVIEW` sem uso no pai (`roadmap-release.js:1544-1550`) e a função `cleanSlug` (`roadmap-release.js:227`), só usada por `selection.test.mjs:80`: código morto, mas não ramo do agy; ficam para outro card.

O que não fazer:

- Não subir nenhum teto: o pai fica em até 255000 caracteres LF (`size.test.mjs:27`) e 286500 de orçamento (`discovery-slices.test.mjs:124`); o filho em até 120000.
- Não mover `readSlices` para `lib/release-shared.mjs`: ela fecha sobre `agent`, `runPrompt`, `S_RUN`, `copyFits`, `checkSlice` e `joinSlices` do runtime, e a divisão do E119 a deixou como cópia literal conferida por `split.test.mjs:142-147`; as duas cópias mudam juntas, texto igual.
- Não mudar prompt, rótulo, modelo, esforço, nonce de caminho feliz nem a regra de repetição (tentativas 1-2 haiku/low, 3-5 sonnet/medium, `roadmap-release.js:1600-1602`).
- Sem medição paga, sem `claude -p`, sem CLI `agy`, sem push. Não rodar a suíte inteira: só os arquivos de teste citados.

## Desenho

### Conferência pedida: `preflight-early` e discovery leem o que o outro escreve?

Nos dados, não. A discovery é `preflight.mjs discover` (`roadmap-release.js:1710`), que só lê: refs e log do git e os textos do roadmap na ref alvo, na base ou na árvore do repositório (`skills/roadmap-release/scripts/preflight.mjs:671-761`); não grava nada. O `preflight-early` (`roadmap-release.js:1687-1697`) lê `run-record.mjs baseline` e grava só fora do que a discovery lê: a worktree `${WT}/_integracao` (fora do repositório; `git worktree add` não cria nem move ref), `${WT}/_tmp/preflight-early/` e a evidência do `capture.mjs` em `<git-dir>/pt-evidence/preflight-gates/` (`references/operator.md:153`). A única ressalva é que preparo, instalação e portões são comandos do projeto consumidor, rodados na worktree de integração.

No fluxo, sim: os dois não são independentes. Quando a medida antecipada é inválida, o workflow volta `needs-operator` antes de pagar a discovery (`roadmap-release.js:1699-1705`, e o comentário de `:1638`). Em paralelo, as chamadas da discovery já teriam saído nesse caminho, o que acrescenta chamadas e contraria REQ-067 e DEC-017. Além disso, o `rereadPreflight` (`:1701`) encadeia mais chamadas atrás da medida antecipada. Como a conferência não fecha, fica só a parte das fatias, como o próprio card prevê (R1).

### AC1: até duas latências em série por leitura fatiada

`readSlices` passa a ter duas etapas por rodada (`roadmap-release.js:1613-1627` e a cópia `release-specplan.js:745-759`):

1. A fatia 0 roda como hoje, sozinha: ela traz `slices`, e com `firstNonce` é a chamada que leva o run token (`roadmap-release.js:1709`, `:1715`). A recusa do próprio script na fatia 0 continua encerrando a leitura numa chamada (teste `flow.test.mjs:5932`).
2. Antes de despachar, os nonces das fatias 1..n-1 são calculados em ordem crescente de k, uma chamada de `nonceOf` por fatia, com o mesmo ajuste de tamanho de hoje (`:1619`). No caminho feliz isso dá exatamente os nonces da versão em série, porque `nonceOf` já era chamado uma vez por fatia, nessa ordem. Duas releituras simultâneas que compartilham `readSeq` (`roadmap-release.js:1631`) reservam os seus nonces de uma vez, então nenhum nonce se repete.
3. As fatias 1..n-1 saem num único `parallel(...)` (o mesmo do runtime usado em `roadmap-release.js:1946`), cada uma com o seu `one(sn(pre, k), k, nonce)` intacto: a mesma regra de repetição por fatia, com os mesmos rótulos `-sliceK` e `-sliceK-retryT`.
4. Os envelopes são juntados por índice k, nunca por ordem de chegada; `joinSlices` e a rodada `-redo` não mudam.

Um resultado nulo de `parallel` (a tarefa lançou erro; o executor simulado espelha isso em `fixtures/flow-exec.mjs:329`) conta como fatia falha, com o motivo `slice k: no answer`, como faz `gates` em `roadmap-release.js:1947`. Havendo fatias falhas, a leitura volta o motivo da de menor k, para a mensagem ser determinística.

Medida: `exec` de `fixtures/flow-exec.mjs:240` ganha uma opção de latência fixa por chamada em tempo lógico (R5). Cada chamada viva espera um tique; uma bomba em `setImmediate` resolve de uma vez todas as chamadas pendentes, o que avança o tique, e grava o tique em que cada rótulo terminou. Assim, latências em série de uma leitura = número de tiques distintos entre as suas chamadas. O teste de `flow.test.mjs` monta, sem nenhuma tentativa falha, uma discovery com pelo menos 4 fatias (cartões grandes via `discOver`, já que `MAX_COPY_BYTES` é 3500, `roadmap-release.js:1145`), uma releitura `E1:status-d-read` de várias fatias e uma carga `E1:spec-load1` com `tailCut > 0` (o mesmo artifício de `flow.test.mjs:5940`). Ele afirma no máximo 2 tiques para cada uma. Com o código atual, o mesmo teste dá um tique por fatia, e esse é o vermelho.

### AC2: mesmos rótulos, modelos e esforços; prompts vivos sem mudança

- A lista `E119_HAPPY` (`flow.test.mjs:7401-7413`), de leituras de uma fatia só, continua igual, e o teste `flow.test.mjs:7415` continua verde sem edição.
- Uma lista nova de paridade, com as leituras de várias fatias do AC1, é gravada na árvore-base antes de mudar `readSlices` (como o E119 T1 fez) e conferida depois. A comparação é de multiconjunto de `[label, model, effort]`, e também de sequência, porque no executor simulado o despacho sai na ordem crescente de k.
- Prompts: `parallel` só muda quando cada chamada sai. `runPrompt(cmdOf(nonce, k))` recebe os mesmos nonces no caminho feliz, então o texto é o mesmo. O ramo retirado de `buildImplPrompt` (abaixo) só existia sem `ctx.capture`. O único chamador vivo sempre o passa (`roadmap-release.js:2575`, conferido por `prompts.test.mjs:557-560`), então o prompt do implementador fica byte a byte igual. `prompts.test.mjs` passa a comparar o prompt montado com `capture` contra o texto da versão anterior com `capture`.

### Ramos que só o porte agy alcançava

Inventário: o porte removido (`roadmap-release-agy.py`, em `eabb9f86^`) avaliava funções do bloco `// <pure>` (`roadmap-release.js:52-1413`) por `call_pure`. Foram levantadas as 84 expressões distintas que ele avaliava. Para cada parâmetro opcional ou ramo condicional das funções citadas, procuraram-se os chamadores vivos: o pai, o filho, `scripts/preflight.mjs` (`LIST_PURE`, `preflight.mjs:1007`) e `tools/measure/run-batch.mjs`. Um ramo conta como só-agy quando nenhum chamador vivo o alcança; os testes não contam como chamador. A prova de que fica inalcançável no Claude Code é por chamador: todo chamador vivo passa o argumento que fecha o ramo, e um teste de fonte fixa isso.

| Ramo | Quem alcança | Resultado |
|---|---|---|
| `buildImplPrompt` sem `ctx.capture` (`roadmap-release.js:604`) | Nenhum chamador vivo: `:2575` sempre passa `capture`; a última versão do `.py` também passava (`agy.py:1596-1597` em `eabb9f86^`); só os testes de `prompts.test.mjs` o alcançam | Sai. A prova é `prompts.test.mjs:557-560`, que fixa o literal `capture: { path: ... }` no único chamador |
| `buildTaskReviewPrompt` sem `ctx.diffPath` (`roadmap-release.js:627`) | `tools/measure/run-batch.mjs:1470-1479` monta o contexto sem `diffPath`, e `prompts.test.mjs:267` documenta isso como caminho do arnês | Fica: não é só-agy, ao contrário do exemplo do plano-fonte |
| `externalNote` sem `mark` (`:588`) | O pai, em `:2632` (`externalNote(false, t)`) | Fica |
| `allPass` sem `removed` (`:456`) | O pai, em `:1952` e `:2182` | Fica |
| `checkCapture` com `noncePrefix` (`:1366`) | O pai, em `:797` | Fica |
| `checkPlanLoad` sem segundo argumento (`release-specplan.js:609`) | Só um padrão de parâmetro; o filho sempre passa (`:964`) | Fica: não há ramo a tirar |

Caracteres liberados: a troca de `${ctx.capture ? \`\nCAPTURE: ...<command>\` : ''}` (172 caracteres) pelo texto direto `\nCAPTURE: ...<command>` (148) libera 24 caracteres LF no pai, de 246506 para 246482, antes do acréscimo do paralelismo. O ganho é simbólico; o valor da remoção é fechar o contrato de que o implementador sempre recebe a linha de captura. O saldo líquido do card (paralelismo menos remoção) é medido e registrado pelo plano. Ele fica bem abaixo dos tetos: hoje a folga é de cerca de 8500 caracteres no pai e de cerca de 45000 no filho.

### Limite de taxa (risco do card)

Com `MAX_COPY_BYTES` de 3500, uma discovery grande tem dezenas de fatias, e elas passam a sair juntas como rajada de haiku. A guarda é a repetição por fatia que já existe, sem mudança: resposta nula, fora do JSON ou com assinatura errada é tentativa falha. Repete até 5 vezes, e as tentativas 3-5 vão para sonnet, outro modelo, com limite próprio (`roadmap-release.js:1600-1609`). Não há espera entre tentativas, porque o script de Workflow não tem relógio nem shell. A spec não põe teto próprio de concorrência (R2), porque um teto menor que n-1 quebraria o AC1. Se o runtime limitar a concorrência por conta própria, a medida real fica acima de 2 latências sem mudar chamada nenhuma. Quem confere isso em execução real é o cenário fixo do E121, depois da 2.12.0.

### Ordem do journal e retomada (`resumeFromRunId`)

- A primeira chamada da invocação continua a mesma: o `preflight-early` quando roda, senão a fatia 0 da discovery com o run token (`roadmap-release.js:1416-1417`, `:1709`). O run token na primeira chamada faz a retomada nunca usar o cache (`references/operator.md:217`); este card não mexe nisso.
- Ordem de despacho determinística: as primeiras tentativas das fatias 1..n-1 entram em `agent()` de forma síncrona, em k crescente, dentro do mesmo `parallel`. O journal do executor simulado encadeia a chave pela ordem de chamada (`fixtures/flow-exec.mjs:27-49`), então a cadeia do caminho feliz é a mesma da versão em série. As repetições de uma fatia dependem da ordem de chegada, mas só existem em caminho de falha, onde o cache não se aplica.
- Teste: o caso `E119 AC2` (`flow.test.mjs:7448`) continua igual. Um caso novo mata a invocação depois de uma discovery de várias fatias e confere as listas `cached` e `live` da retomada (o mesmo molde de `e119Resume`, `:7423`).

### DEC-017 no caminho de falha (com destaque)

**No caminho feliz nenhuma chamada é acrescentada, removida, condicionada ou trocada de modelo.** **No caminho de falha de uma leitura com mais de uma fatia há uma diferença inevitável: em série, a leitura parava na primeira fatia falha (`roadmap-release.js:1620`). Em paralelo, as fatias seguintes já foram despachadas, cada uma com a sua regra de repetição completa. Então uma leitura que falha pode gastar mais chamadas haiku/sonnet `script-runner` do que hoje.** O gatilho da DEC-017 ("o executor simulado mostrar rótulo, modelo ou esforço diferente") é medido no caminho feliz e não dispara. A diferença do caminho de falha fica registrada em R3, com `contradicts` preenchido, para o delegado confirmar junto com a DEC do D11 que a definição de pronto do card pede.

Teto por leitura inalterado: no máximo 5·n chamadas `script-runner` por rodada (n fatias × 5 tentativas), o mesmo pior caso da versão em série. Numa falha concreta da fatia k (a de menor índice), o acréscimo sobre a versão em série é de no máximo 5·(n−1−k) chamadas, e de pelo menos n−1−k. Uma leitura com fatia falha nunca abre a rodada `-redo`.

## Fica para o plano

- Registrar uma nota na DEC-017, junto com a DEC do D11 pedida na definição de pronto: o gatilho 'rótulo, modelo ou esforço diferente' é medido no caminho feliz. No caminho de falha, as fatias 1..n-1 já despachadas aparecem a mais nos testes de rótulos (R3), dentro do teto de 5·n por rodada, e não acionam lote.
- Gravar, na árvore-base e antes de qualquer mudança, a lista de paridade das leituras de várias fatias (vermelho/verde no molde da DEC-036).
- A opção de latência em `fixtures/flow-exec.mjs`: nome, formato de saída (tique por rótulo) e o que fazer com o `journal` mock, que chama `live()` direto (`flow.test.mjs:5942`).
- Levantar os testes de `flow.test.mjs`, `discovery-slices.test.mjs` e `load-slices.test.mjs` que afirmam a lista exata de rótulos de uma fatia k>0 falha. Eles passam a ver as fatias seguintes despachadas e precisam de ajuste (R3); listar cada um no plano.
- Ajustar o `ctx` de `prompts.test.mjs` para levar `capture` nos testes que chamam `buildImplPrompt` sem ele (`:34`, `:46`, `:54`, `:210`, `:395-401`, `:484`, `:492`), sem mudar o texto esperado do caminho vivo.
- Medir e registrar o tamanho final do pai e do filho em caracteres LF.
- Comandos de verificação: `node --test` só em `flow.test.mjs`, `prompts.test.mjs`, `split.test.mjs`, `size.test.mjs`, `discovery-slices.test.mjs` e `load-slices.test.mjs`; mais `node plugins/productivity-tools/scripts/embed.mjs --check` nos dois `.js`. A suíte inteira fica com os portões G7 e G2 a G6 na branch de release.

```json data
{
  "schema": "spec/1",
  "id": "E120",
  "title": "Leituras em paralelo e limpeza dos ramos só-agy",
  "mode": "interactive",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dada latência fixa por chamada no executor simulado, quando uma leitura fatiada roda, então leva até duas latências em série (SRC-02) {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dado o caminho feliz, quando roda antes e depois, então o conjunto de rótulos, modelos e esforços é o mesmo e os prompts dos caminhos vivos não mudam {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "O preflight-early roda em paralelo com a discovery?",
      "decision": "Não. Fica só a parte das fatias: nos dados os dois não leem o que o outro escreve, mas a medida antecipada inválida volta needs-operator antes da discovery (roadmap-release.js:1699-1705), e em paralelo as chamadas da discovery já teriam saído nesse caminho.",
      "basis": "REQ-067 e DEC-017 proíbem acrescentar ou condicionar chamada; o card condiciona esta peça à confirmação da spec, que não fecha no fluxo.",
      "alternative": "Rodar os dois em parallel e aceitar as chamadas da discovery a mais no caminho de baseline inválido.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "As fatias 1..n-1 saem com teto próprio de concorrência?",
      "decision": "Sem teto próprio: todas num único parallel; a guarda contra limite de taxa é a repetição por fatia que já existe (3+ em sonnet).",
      "basis": "Um teto menor que n-1 quebra o AC1 (até duas latências); o risco do card aponta a repetição por fatia e o cenário fixo do E121 como guarda.",
      "alternative": "Limitar a concorrência por maxParallel ou por um número fixo, em ondas.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "O que acontece com as outras fatias quando uma falha de vez?",
      "decision": "Cada fatia segue a sua regra de repetição completa, sem sinal de parada entre fatias; a leitura volta o motivo da fatia falha de menor k.",
      "basis": "Mantém a mesma regra de repetição por fatia pedida no plano-fonte e não condiciona a chamada de uma fatia ao resultado de outra; a mensagem fica determinística. Vai contra a DEC-017 e o REQ-067 só no caminho de falha: em série a leitura parava na primeira fatia falha; em paralelo as fatias seguintes já foram despachadas, então uma leitura que falha pode gastar mais chamadas script-runner que hoje. O caminho feliz não muda. Teto por leitura inalterado: no máximo 5·n chamadas `script-runner` por rodada (n fatias × 5 tentativas), o mesmo pior caso da versão em série. Numa falha concreta da fatia k (a de menor índice), o acréscimo sobre a versão em série é de no máximo 5·(n−1−k) chamadas, e de pelo menos n−1−k. Uma leitura com fatia falha nunca abre a rodada `-redo`.",
      "alternative": "Um sinal compartilhado que corta as repetições das outras fatias depois da primeira falha definitiva.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": "DEC-017"
    },
    {
      "id": "R4",
      "question": "Quais ramos só-agy saem das funções puras?",
      "decision": "Sai só o ramo sem ctx.capture de buildImplPrompt (24 caracteres LF); o ramo sem ctx.diffPath de buildTaskReviewPrompt fica.",
      "basis": "O inventário pelas 84 expressões do porte removido achou um único ramo sem chamador vivo; o sem diffPath é usado por tools/measure/run-batch.mjs:1470-1479 e documentado em prompts.test.mjs:267.",
      "alternative": "Tirar também o ramo sem diffPath, como no exemplo do plano-fonte, mudando o prompt do arnês de medição.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Como o executor simulado mede latências em série?",
      "decision": "Tempo lógico: cada chamada espera um tique, uma bomba em setImmediate resolve todas as pendentes por tique, e a medida é o número de tiques distintos entre as chamadas de uma leitura.",
      "basis": "Determinístico e sem depender do relógio da máquina; mede exatamente a profundidade em série que o critério pede.",
      "alternative": "Latência real com setTimeout e comparação de tempo de parede com folga.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": [],
  "externalEffects": [],
  "removedTests": [
    {
      "file": "plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs",
      "name": "E41 T3: with ctx.capture the implementer prompt carries the CAPTURE line; without it (agy) the prompt is unchanged",
      "why": "O ramo sem ctx.capture sai de buildImplPrompt (R4); o teste é trocado por outro que afirma que o prompt do implementador sempre leva a linha CAPTURE e que o texto do caminho vivo não muda. O teste novo mantém a afirmação de que a linha CAPTURE é a única diferença para o texto-base sem ela (hoje `prompts.test.mjs:553`), fixando esse texto como literal da árvore-base.",
      "gate": "G1"
    }
  ],
  "edgeCases": [
    {
      "id": "C1",
      "input": "A fatia 0 informa slices igual a 1.",
      "expected": "Nenhum parallel com chamadas; a leitura leva uma latência e os rótulos são os de hoje."
    },
    {
      "id": "C2",
      "input": "A fatia 0 é recusada pelo próprio script (mesmo tool, com error).",
      "expected": "A leitura acaba numa chamada, sem -retry2 e sem despachar outras fatias, como no teste flow.test.mjs:5932."
    },
    {
      "id": "C3",
      "input": "Uma fatia k maior que 0 falha nas 5 tentativas enquanto outras passam.",
      "expected": "A leitura volta o motivo 'slice k: ...' da menor fatia falha; as outras fatias já despachadas terminam a sua própria regra de repetição (R3)."
    },
    {
      "id": "C4",
      "input": "O total muda entre fatias (joinSlices falha).",
      "expected": "Uma rodada -redo, com a mesma forma: fatia 0 sozinha, depois as demais juntas; até quatro latências no total."
    },
    {
      "id": "C5",
      "input": "Uma tarefa do parallel lança erro e volta nula.",
      "expected": "A fatia conta como falha com o motivo 'slice k: no answer', e a leitura falha sem lançar."
    }
  ]
}
```
