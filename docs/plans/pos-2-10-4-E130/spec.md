# Spec E130 -- Lentes spec e quality em paralelo, com quality restrita

## Intenção

Entregar a fatia 3 do E125, cortada da 2.13.0 por tamanho (DEC-051) e passada a este card pelo dono (DEC-059, priorizado na DEC-060). Na revisão de cada tarefa, a rodada 1 das lentes spec e quality sai junta, em vez de uma depois da outra (REQ-051). Quando a lente spec pede correção, a quality roda de novo em modo `restricted` e revê só as correções da spec e os achados que ainda estavam abertos (REQ-078, DEC-012). O ganho é de latência: uma rodada de revisão a menos em série por tarefa. Nenhuma revisão some.

O `roadmap-release.js` não tem espaço hoje. Medido em `77444d11`: 254.408 caracteres LF, com limite de 255.000 em `size.test.mjs:27`, ou seja, 592 de folga. Subir o limite é só do dono (H1 da spec do E125, risco do card). Por isso a primeira tarefa deste card libera espaço sem mudar comportamento. A meta é deixar pelo menos 3.000 caracteres de folga depois do card, para o E131, que mexe no mesmo arquivo e vem depois.

## Escopo

Dentro:

- `plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js`:
  - liberar espaço movendo comentários de linha inteira, fora dos blocos `<embed>`, para um arquivo de notas do mantenedor;
  - `restrictedRound` aceita a rodada depois da spec;
  - a rodada 1 das duas lentes sai por `parallel`;
  - chamada nova `E<n>:t<k>:quality-restricted1`.
- `plugins/productivity-tools/skills/roadmap-release/workflow/maintainer-notes.md` (novo): os comentários movidos, com o texto original.
- `plugins/productivity-tools/skills/roadmap-release/workflow/fixtures/flow-exec.mjs`: resposta padrão de `quality-restricted1`.
- `plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs` e `review.test.mjs`: testes novos; um teste existente ganha afirmações novas.
- `plugins/productivity-tools/skills/roadmap-release/references/config.md`: a frase da linha 22 que ficaria falsa.

Fora:

- Lote pago, DEC de gasto, subida de versão, push e tag. O card muda chamadas contadas (REQ-027), então a publicação pede o dono e o lote (H1). O card termina com os critérios verdes na release branch.
- Revisão combinada das lentes (N19), que só entra com lote (DEC-012).
- Pular a `test-integrity` (descartado na DEC-012).
- Retomada que reaproveita a medida e a revisão final (E131).
- `release-specplan.js` (76.328 de 120.000) e `coordinator.js` (94.551 de 95.000) não mudam.

O que não fazer:

- Subir ou baixar qualquer teto de teste. Não acrescentar teste de teto novo, que tiraria do E131 a folga deixada por este card.
- Mudar texto de prompt, rótulo, modelo ou esforço de uma chamada que continua existindo.
- Mudar um byte dentro de `<embed>` (o G5 confere com `embed.mjs --check`).
- Mudar um módulo de `lib/`.
- Tirar revisão de qualquer caminho.
- Encurtar comentários reescrevendo-os: o texto que sai do `.js` vai igual para as notas.

## Design

### Espaço no roadmap-release.js (pré-requisito dos dois critérios)

Medida em `77444d11`, com o script descartável da revisão (linhas `//` inteiras, contadas com a quebra de linha):

| Parte | Caracteres LF |
|---|---|
| Arquivo inteiro | 254.408 |
| Comentários dentro de `<embed>` (`:53-226`, `:750-775`, `:1140-1430`) | 4.855, intocáveis |
| Comentários na região `<pure>` fora de `<embed>` | 10.230 |
| Comentários fora de `<pure>` | 16.172 |
| Cabeçalho ARGS e RETURN (`:22-50`) | 3.202 |

A Tarefa 1 move comentários de linha inteira fora de `<embed>` para `workflow/maintainer-notes.md` (R1). O texto vai igual, sob um título com o nome da função ou constante que o comentário precede. O cabeçalho ARGS e RETURN vai inteiro. Parte dele não está em `SKILL.md` nem em `references/`: `minBudgetPerDeliverable` e `keepBranches` só aparecem ali. Nas notas, ele continua sendo a referência dos argumentos.

No `.js` ficam três coisas:

- as linhas 20 e 21;
- os marcadores `// <pure>`, `// </pure>`, `// <embed ...>` e `// </embed>` (que `load-pure.mjs:15-16` e `embed.mjs` leem);
- os separadores `// ----` de seção.

Uma linha nova, logo depois da 21, aponta para as notas.

Nenhuma linha de código muda nessa tarefa. Nenhum teste lê o texto desses comentários. A busca em `workflow/*.test.mjs` mostrou só leituras de prompts e de `meta`, além da varredura de `agent(` fora de comentários em `flow.test.mjs:8635`.

Orçamento (R2):

- Tarefa 1: o arquivo fica em no máximo 249.000 caracteres LF, ou seja, sai pelo menos 5.408 (3.202 do cabeçalho e cerca de 2.200 de outros blocos).
- Tarefas 2 e 3 juntas: crescem no máximo 3.000. O E125 estimou cerca de 1.100 para a mesma fatia (`docs/plans/pos-2-10-4-E125/plan.md:755`).
- Depois do card: no máximo 252.000, com pelo menos 3.000 de folga sob 255.000 para o E131.

Cada tarefa mede com `node -e` o tamanho LF e informa o número no relatório. Os testes de teto (`size.test.mjs:18-31` e `discovery-slices.test.mjs`) continuam como estão.

### Critério 1 -- as lentes spec e quality se sobrepõem

Hoje o laço `for (const kind of ['spec', 'quality'])` (`roadmap-release.js:2705-2723`) roda o `reviewLoop` da spec inteiro e só depois o da quality. A mudança: antes do laço, a rodada 1 das duas lentes sai por `parallel` (`:21`, já usado em `:1650`, `:2000` e `:2765`), nesta ordem: spec, depois quality (R3).

Cada chamada usa o que se usa hoje:

- o mesmo rótulo, `E<n>:t<k>:spec1` e `E<n>:t<k>:quality1`;
- o mesmo `revAgent` (`:2016`, `productivity-tools:task-reviewer`);
- o mesmo `buildTaskReviewPrompt` sobre `ctxFor` (`:2111`) com `round: 1`, o `diffPath` de hoje, `reviewModelFor(t)` e `effortFor` (`:2708-2709`).

O contexto de cada lente fica guardado para o `truth` dela (`taskIssues(r, cx)`, `:2718`). O workflow espera as duas antes de qualquer correção. As duas são só leitura e escrevem `.diff` com nomes diferentes, então nenhum implementador commita enquanto um revisor lê.

O `reviewLoop` de cada lente recebe uma função de revisão que devolve o resultado guardado na rodada `1` e chama ao vivo em `1b` e nas seguintes. Uma resposta nula de `parallel` cai no `1b` de `runReviewLoop` (`lib/release-shared.mjs:96-98`, sem mudança), como hoje. As rodadas 2 em diante, as correções, a escalada de modelo, `haltOn` e `byId` continuam como estão (`:2710-2719`).

Se o `reviewLoop` da spec falhar ou parar para a pessoa (`:2720-2721`), a tarefa termina como hoje e a quality 1 é descartada. Nesse caminho há uma chamada a mais que hoje.

Contagem: o caminho feliz mantém as 51 chamadas do E125 AC1 e perde uma latência por tarefa. `E125_MAX_TICKS` (`flow.test.mjs:8390`) passa de 48 para 43 no plano de 5 tarefas, como previa a Tarefa 7 do E125 (`plan.md:191`). Essa mudança aperta a afirmação e não sobe teto.

Teste em `flow.test.mjs` com `exec({ latency: true })` (`fixtures/flow-exec.mjs:264-266`): `tickOf('E1:t1:spec1') === tickOf('E1:t1:quality1')`, e spec é despachada antes de quality.

### Critério 2 -- a quality roda de novo em modo restricted depois de correção da spec

"A spec pediu correção" quer dizer que o `reviewLoop` da spec chamou a sua função de correção ao menos uma vez (R4). Um contador na função de correção (`:2710`) registra isso, porque `runReviewLoop` devolve só `{ ok, r }` (`lib/release-shared.mjs:135-139`).

- **Sem correção:** o `reviewLoop` da quality usa a quality 1 como está, com o contexto da própria rodada 1. Não há chamada `quality-restricted`.
- **Com correção:** a rodada 1 da quality passa a ser uma chamada ao vivo, `E<n>:t<k>:quality-restricted1`, com `quality-restricted1b` na repetição por resposta nula. O contexto é o `ctxFor` com `prev: fmt(achados da quality 1)`, `taskReview: { restricted: true }`, `afterSpec: true` e `was: { iss: achados da quality 1, head: headSha da quality 1 }`. O `diffPath` próprio é `${WT}/_tmp/${E}-t${t.n}-quality-restricted1.diff`. Modelo e esforço são `reviewModelFor(t)` e `effortFor`, os das rodadas quality.

`buildTaskReviewPrompt` (`:622-633`) não muda: com `restrictedRound` verdadeiro, ele já escreve `Mode: restricted, quality` e parte o intervalo de `ctx.was.head` (`:626-627`). A quality 1 revisou `start..cabeça da quality 1`, e a rodada restrita revê da cabeça da quality 1 até `HEAD`. Juntas, cobrem a tarefa inteira, e o veredito da quality vale sobre o código corrigido.

`restrictedRound` (`:538-541`, região `<pure>` fora de `<embed>`) passa a aceitar `was.iss` vazio quando `c.afterSpec === true` (R5). Continua exigindo `id` em todo achado. Sem `afterSpec`, o comportamento é o de hoje, e o teste de `review.test.mjs` sobre `was.iss` vazio continua valendo. `taskIssues` (`:543-550`) não muda: mantém os achados da quality 1 que nenhum veredito fechou.

Casos de borda:

- Um achado da quality 1 sem `id`: `restrictedRound` dá falso e a chamada sai como revisão quality completa, com o mesmo rótulo (C1).
- Quality 1 nula: não há rodada restrita. O `reviewLoop` da quality chama `quality1b` ao vivo, como revisão completa (C4, R7).
- As rodadas 2 em diante e as correções da quality seguem o `reviewLoop` de hoje.

O modo restrito vale para essa rodada mesmo com `taskReview.restricted` desligado na configuração. A permissão não muda: todo `buildTaskReviewPrompt` de tarefa já usa `review-package.mjs`, porque `diffPath` está sempre presente (`:2708`), e `Bash(node:*)` é exigido em toda execução (`references/config.md:67`). A regra própria do `review-package.mjs` continua condicionada como em `scripts/preflight.mjs:986-987`.

Executor simulado: a resposta padrão de `:t\d+:(spec|quality)\d+$` (`fixtures/flow-exec.mjs:320`) não casa com `quality-restricted1`. Uma resposta padrão nova dá a ela o mesmo `commitsInRange: 3`.

`references/config.md:22`: a frase "It is off by default (two loops, today's model)" fica falsa para a rodada depois da spec. O texto passa a dizer duas coisas: que a rodada 1 de spec e quality sai junta, e que, quando a spec corrigiu algo, a quality revê só as correções da spec em modo restricted, mesmo com `restricted` desligado.

Testes em `flow.test.mjs`:

- `E1:t1:spec1` pede correção e `E1:t1:spec2` limpa com `headSha` novo. Os rótulos `E1:t1:spec-fix1`, `E1:t1:spec2` e `E1:t1:quality-restricted1` aparecem nessa ordem, depois de `E1:t1:quality1`. O prompt traz `Mode: restricted, quality` e o intervalo parte da cabeça da quality 1. Modelo e esforço são iguais aos de `E1:t1:quality1`.
- Sem correção da spec, não há `quality-restricted` (guarda).
- C1, C4 e C5 (abaixo).

Teste em `review.test.mjs`: `buildTaskReviewPrompt` com `afterSpec: true` e `was.iss` vazio sai em modo restrito a partir de `was.head`.

### Garantias que continuam (E122, E124, E129 e registro assinado)

- **Retomada (E122):** as chaves do diário se encadeiam pela ordem de despacho (`fixtures/flow-exec.mjs:28-53`), e as duas chamadas de `parallel` saem em ordem fixa, como as fatias do E120. Dois testes de retomada cobrem o caso (C5): (a) morte em `E1:t1:spec-fix1`: na retomada, `spec1` e `quality1` vêm do diário e nenhuma chamada `impl` ou de correção se repete; (b) morte em `E1:t1:quality1`: as duas lentes rodam ao vivo de novo e nada que commita se repete. Se o runtime real grava no diário uma chamada de um lote `parallel` que terminou antes da morte, isso só se verifica no lote pago (H1).
- **Registro assinado e relatório:** o estágio de revisão continua `T<n>:spec` e `T<n>:quality` (`:2707`), e as rodadas entram em `out.reviews` por `runReviewLoop` como hoje. `scripts/run-record.mjs` e `scripts/verify-run.mjs` não leem rótulos de lente (busca sem ocorrência). A retomada de E129 e E126 lê o prep e a medida, que este card não toca.
- **E124:** a chamada nova passa por `revAgent`, então leva `agentType: productivity-tools:task-reviewer`. Os testes estáticos de `agentType` e o teste de `model` com `effort` na mesma linha (`prompts.test.mjs:305-311`) continuam valendo. A contagem de `effort: 'high'` fica em 4.
- **Comportamento anterior à 2.13.0:** nenhum caminho perde revisão. O teste `a fix round that ends in NEEDS_HUMAN stops an authorized external task at once` (`flow.test.mjs:1789-1803`) afirma hoje que não há `E1:t1:quality1` (`:1800`). Com as lentes juntas, a quality 1 roda, só leitura, antes da correção. Mesmo nome, afirmação nova: `E1:t1:quality1` aparece antes de `E1:t1:spec-fix1`; depois de `E1:t1:spec-fix1` não há nenhum rótulo `E1:t1:(spec|quality)` de revisão ou correção (inclusive `quality1b`, `quality-fix1`, `quality2` e `quality-restricted1`); a parada imediata e o registro do efeito continuam afirmados (R6).
- **Forma do laço:** os testes estáticos de forma do laço continuam sem mudança: `review.test.mjs:755-764` e `:900` (`for (const kind of ['spec', 'quality'])`, `revAgent(`, `model: rvModel || reviewModelFor(t)` e `effort: effortFor(...)` dentro do trecho `reviewLoop` até `if (loop.halted)`), `prompts.test.mjs:522-531` e `:305-311` (`model` e `effort` na mesma linha, também na chamada nova por `parallel`).

## Deixado para o plano

- Tarefas, nesta ordem, cada uma com a suíte inteira, `embed.mjs --check` nos cinco alvos, o lint do plugin e a medida LF:
  - Tarefa 1: espaço, sem mudança de comportamento.
  - Tarefa 2: `restrictedRound` com `review.test.mjs`.
  - Tarefa 3: `parallel`, `quality-restricted1`, `flow-exec.mjs`, `config.md`, testes de fluxo e `E125_MAX_TICKS` em 43.
- O check mecânico da Tarefa 1:
  - toda linha removida do `.js` é comentário `//` de linha inteira, fora de `<embed>`, e aparece igual em `maintainer-notes.md`;
  - toda linha acrescentada é comentário;
  - `embed.mjs --check` passa.
- Que blocos, além do cabeçalho, completam os cerca de 2.200 caracteres. Preferir os comentários de justificativa e histórico mais longos a contratos curtos de assinatura, que ficam perto do código.
- Nome exato dos testes novos e conferência dos 42 usos de `spec-fix1` em `flow.test.mjs`. Um teste existente só pode mudar para inserir `E<n>:t<k>:quality1` antes da correção da spec ou acrescentar `quality-restricted1`; nenhuma afirmação sai, e nenhum `deepEqual` vira `includes` ou afirmação mais frouxa. O relatório lista cada teste ajustado, com antes e depois.
- O comando da medida LF e o relatório com os números depois de cada tarefa.

```json data
{
  "schema": "spec/1",
  "id": "E130",
  "title": "Lentes spec e quality em paralelo, com quality restrita",
  "mode": "interactive",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dada latência fixa por chamada no executor simulado, quando as lentes spec e quality rodam, então se sobrepõem {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dada a lente spec pedindo correção, quando o ciclo segue, então a quality roda de novo em modo restricted {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Como liberar espaço no roadmap-release.js sem subir o limite e sem perder informação?",
      "decision": "Mover comentários de linha inteira fora de <embed> (o cabeçalho ARGS e RETURN inteiro e outros blocos longos) para workflow/maintainer-notes.md, com o texto igual, sob o nome da função ou constante; no .js ficam os marcadores, os separadores de seção e uma linha que aponta para as notas.",
      "basis": "Risco do card E130 (liberar espaço sem subir o limite, que é só do dono); 26.402 caracteres de comentário fora de <embed> medidos em 77444d11; nenhum teste lê esse texto; texto movido igual não perde informação e se confere linha a linha.",
      "alternative": "Reescrever comentários mais curtos, ou levar código a um script não embutido (pede chamada de agente a mais, o que muda chamadas contadas).",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Qual o orçamento de tamanho do card?",
      "decision": "Tarefa 1 deixa o arquivo em no máximo 249.000 caracteres LF; as tarefas das lentes crescem no máximo 3.000; o card fecha em no máximo 252.000, com pelo menos 3.000 de folga sob 255.000 para o E131; nenhum teto de teste muda nem é criado.",
      "basis": "Medida de 254.408 em 77444d11 contra o limite de 255.000 (size.test.mjs:27); estimativa de cerca de 1.100 para a mesma fatia no plano do E125; DEC-051.",
      "alternative": "Acrescentar um teste com teto de 252.000, que tiraria do E131 a folga.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Como as lentes correm em paralelo sem quebrar a verdade do git nem a retomada?",
      "decision": "Só a rodada 1 das duas lentes sai por parallel, spec antes de quality, com rótulo, agente, modelo e esforço de hoje; o workflow espera as duas antes de qualquer correção; cada reviewLoop recebe a rodada 1 guardada.",
      "basis": "DEC-012; roadmap-release.js:2705-2723; despacho em ordem fixa mantém as chaves do diário do E122 (fixtures/flow-exec.mjs:28-53).",
      "alternative": "Rodar os dois reviewLoop inteiros em paralelo, com correções da quality concorrendo com as da spec no mesmo worktree.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Como o workflow sabe que a spec pediu correção?",
      "decision": "Por um contador na função de correção do reviewLoop da spec: uma correção chamada ao menos uma vez leva à quality-restricted1.",
      "basis": "runReviewLoop devolve só { ok, r } (lib/release-shared.mjs:135-139), e lib/ não muda; o contador nunca deixa de revisar uma correção, mesmo sem commit novo.",
      "alternative": "Comparar o headSha da spec final com o da quality 1 (spec do E125), que pula a revisão quando uma correção não muda a cabeça medida.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Como a rodada depois da spec fica restrita quando a quality 1 não teve achados?",
      "decision": "restrictedRound aceita was.iss vazio quando c.afterSpec === true e continua exigindo id em todo achado; sem afterSpec, nada muda.",
      "basis": "roadmap-release.js:538-541 recusa hoje was.iss vazio por p.length; buildTaskReviewPrompt já parte o intervalo de was.head (:627).",
      "alternative": "Revisão quality completa depois de toda correção da spec, que relê a tarefa inteira.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "O que fazer com o teste que afirma que a quality 1 não roda quando uma correção de tarefa externa autorizada pede a pessoa?",
      "decision": "Mesmo nome, afirmação nova: `E1:t1:quality1` aparece antes de `E1:t1:spec-fix1`; depois de `E1:t1:spec-fix1` não há nenhum rótulo `E1:t1:(spec|quality)` de revisão ou correção (inclusive `quality1b`, `quality-fix1`, `quality2` e `quality-restricted1`); a parada imediata e o registro do efeito continuam afirmados.",
      "basis": "Com as lentes juntas, a quality 1 roda só leitura antes da correção (flow.test.mjs:1789-1803); nada que commita nem efeito externo se repete.",
      "alternative": "Não lançar a quality 1 em paralelo em tarefa externa autorizada, o que deixa dois caminhos de revisão no laço.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R7",
      "question": "O que acontece quando a quality 1 volta nula do parallel?",
      "decision": "Não há rodada restrita: o reviewLoop da quality chama quality1b ao vivo em revisão completa, como hoje depois de uma rodada 1 nula.",
      "basis": "lib/release-shared.mjs:96-98; sem quality 1 não há cabeça nem achados para restringir.",
      "alternative": "Repetir a quality 1 junto com a spec.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": [
    {
      "id": "H1",
      "kind": "decision",
      "what": "Lote pago do cenário fixo com DEC de gasto e autorização de publicação da versão que leva este card.",
      "why": "O card muda chamadas contadas (REQ-027); nenhum corte nem mudança de revisão é publicado sem lote pago comparando os achados com a base (risco do card).",
      "blocking": false,
      "workaround": "O card termina com os critérios verdes na release branch, sem subida de versão, push nem tag."
    }
  ],
  "externalEffects": [],
  "edgeCases": [
    {
      "id": "C1",
      "input": "A spec pede correção e um achado da quality 1 não tem id.",
      "expected": "A chamada quality-restricted1 sai em revisão quality completa, com o mesmo rótulo."
    },
    {
      "id": "C2",
      "input": "O reviewLoop da spec falha ou para pela pessoa.",
      "expected": "A tarefa termina como hoje; a quality 1 é descartada sem quality-restricted nem correção de quality."
    },
    {
      "id": "C3",
      "input": "A spec não pede correção.",
      "expected": "A quality 1 é usada como está e não há chamada quality-restricted; o caminho feliz de 5 tarefas faz 51 chamadas e no máximo 43 latências em série."
    },
    {
      "id": "C4",
      "input": "A quality 1 volta nula do parallel.",
      "expected": "quality1b roda ao vivo em revisão completa, sem quality-restricted."
    },
    {
      "id": "C5",
      "input": "A execução morre em E1:t1:spec-fix1, ou em E1:t1:quality1, e é retomada.",
      "expected": "Morte em spec-fix1: spec1 e quality1 vêm do diário e nenhuma chamada impl ou de correção se repete. Morte em quality1: as duas lentes rodam ao vivo de novo e nada que commita se repete."
    }
  ]
}
```
