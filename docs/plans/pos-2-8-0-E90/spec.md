# Spec E90 -- Correções finais e decisões dos rulings sem perda

## Intenção

O ciclo de revisão e correção do workflow `roadmap-release` gasta rodadas num vaivém de achados que já foram corrigidos, o `final-fix` tenta corrigir sozinho uma divergência entre spec e código que depende de uma decisão ainda pendente, e as decisões dos rulings da spec ou se perdem (só vão a registros que podem falhar ou nem rodar) ou, quando o texto muda, voltam como DEC nova. O E90 entrega três peças, cada uma utilizável sozinha: (1) parar e relatar a regressão de um achado já corrigido antes de esgotar `MAXFIX`; (2) o `final-fix` não começa diante de um achado de decisão; (3) cada ruling da entrega vira uma DEC gravada uma vez por ato. Fontes: card E90 da estratégia v1.6, REQ-033, REQ-034, REQ-037, REQ-040, REQ-062, REQ-101; DEC-004, DEC-005, DEC-023, DEC-037, DEC-041, DEC-042.

## Escopo

Dentro:

- `runReviewLoop` (`plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js:580`): checagem de regressão contra achados de rodadas anteriores e parada por achado de decisão quando a opção do estágio pede.
- Chamada do laço final (`roadmap-release.js:3167-3191`): liga a parada por decisão só no estágio `final`.
- `plugins/productivity-tools/agents/final-reviewer.md`: regra de classificação da divergência entre spec e código sobre ruling ou DEC pendente como `decisao`.
- `rulingDecisions` (`roadmap-release.js:1204`) e `recordCommands` (`roadmap-release.js:1039-1046`): chave de ato por ruling.
- `add-decision` do tracker (`plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.mjs:1190-1217`) e seu texto de referência `plugins/productivity-tools/skills/roadmap-tracker/references/events/18-executor-decision.md`: opção `--act`.
- Registro de bloqueio (`roadmap-release.js:3427`) e registro pós-merge (`roadmap-release.js:2416-2419`): levam os rulings conforme R4.
- Testes: `review.test.mjs`, `flow.test.mjs` e `fixtures/flow-exec.mjs` em `plugins/productivity-tools/skills/roadmap-release/workflow/`, e `plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs`.
- `plugins/productivity-tools/README.md`, seção Open gaps: lacuna agy das peças.

Fora:

- Porte para `roadmap-release-agy.py` (DEC-004): só a lacuna no README (REQ-101).
- Mudança no valor padrão de `MAXFIX` (`roadmap-release.js:1654`, `intArg(A.maxFixRounds, 2, 0)`), em `nextTier` ou na semântica de `sameFinding` (`roadmap-release.js:335-345`).
- Qualquer lib embutida no `coordinator.js` ou em `lib/` (DEC-042; o G5 fica verde sem tocar em `lib/`).
- `check-roadmap.mjs`: não muda; a linha 1 fica como está.

Não fazer:

- Não tirar do `.js` nada que já existe nem encurtar comentários para abrir espaço (DEC-023, DEC-041).
- Não mudar texto do briefing (`briefing`, `roadmap-release.js:627`) nem o prompt do `final-fix` (`roadmap-release.js:3188`): `tools/measure` tem rótulos e goldens que dependem deles, e `tools/measure/review-loop.test.mjs` exige a assinatura `async function runReviewLoop(` e o literal `intArg(A.maxFixRounds, 2, 0)`, que ficam iguais.
- Não rodar o CLI agy.

## Orçamento do roadmap-release.js

Medido no worktree em `e19bd76`: 281.990 caracteres LF (o planejador mede de novo antes da primeira tarefa). Teto do card: 550 (DEC-041), ou seja, no máximo 282.540; trava de 284.500 (DEC-005, REQ-062). Divisão por peça (R5): peça 1, regressão, até 240; peça 2, parada do `final-fix`, até 180; peça 3, rulings por ato, até 130 no `.js` (a lógica de deduplicação vai ao tracker, script já chamado pelo `.js`, sem custo aqui). A sobra de uma peça pode servir a outra dentro dos 550; a sobra do card vai à reserva, que serve primeiro o E99. Se o total passar de 550, corta-se a terceira peça inteira no `.js` (DEC-041), mantendo a opção `--act` do tracker, que não custa ao `.js`.

## Design

**AC1, regressão antes de esgotar MAXFIX.** Em `runReviewLoop` (`roadmap-release.js:594-618`), um acumulador local guarda os achados enviados a correção nas rodadas anteriores à que acabou de rodar (o `fixable` de cada volta entra nele no fim da volta). Logo depois da re-revisão (`roadmap-release.js:607`), antes do teste de `sameFinding` da linha 608, os achados duros de `iss` que `sameFinding` casa contra esse acumulador (mesmos `blqIds` e `opt.byId`) são uma regressão: o laço grava a revisão (`record`) e devolve `{ ok: false, kind: kindOf(...), msg }`, com `msg` dizendo `${stage}: regression` após o fix `k`, listando os achados que voltaram (`fmt`) e a ação (o achado já corrigido numa rodada anterior voltou; ler o log de revisão e ajustar spec ou plano). A comparação com a rodada imediatamente anterior continua a cargo de `sameFinding` e `nextTier`, sem mudança. Com `MAXFIX` 2, a regressão só é visível depois do segundo fix, que é o momento em que o laço esgotaria; com rodada bônus ou `maxFixRounds` maior, o laço para antes de gastar as rodadas restantes. A parada chega ao dono pelo caminho que já existe: `fail(kind, msg)` (`roadmap-release.js:2296`) e `op('defect'|'decision', ...)` (`roadmap-release.js:3422-3423`). Vale para todo estágio que usa `reviewLoop` (`roadmap-release.js:2316`), porque `MAXFIX` é um só (R1). Teste em `review.test.mjs`, junto aos testes de `runReviewLoop` (`review.test.mjs:530`, `:633`, `:677`): achado A na rodada 1, B na 2, A de novo na 3 com `maxFix` 2 para com `regression` e A no `msg`, e com `maxFix` 3 para sem chamar o terceiro fix; os testes existentes de escalada continuam verdes.

**AC2, final-fix para diante de ruling ou DEC pendente.** `runReviewLoop` ganha a opção `decide`: antes de chamar `fix` (`roadmap-release.js:597`), se `opt.decide` e algum achado de `fixable` tem `category === 'decisao'`, o laço grava a revisão e devolve `{ ok: false, kind: 'decisao', msg }` com os achados de decisão e sem chamar o fix. A chamada do laço final (`roadmap-release.js:3191`) passa `decide: true`; os outros estágios não passam a opção e seguem como hoje. O `fail('decisao', ...)` já leva ao `op('decision', ...)` com `DECIDE` (`roadmap-release.js:3423`), que pede a DEC pelo roadmap-tracker. Para que a divergência chegue como `decisao`, `agents/final-reviewer.md` (bloco de review, perto da regra de `Previous issues`, linha 39) passa a dizer: quando spec e código divergem sobre um ruling da spec ou sobre uma DEC pendente da entrega (status pendente em `decisions.md`), o achado é `category: decisao`, `severity: critical`, citando o id do ruling ou da DEC; essa regra fica no arquivo de agente, sem custo ao `.js` (DEC-041). Teste em `review.test.mjs`: estágio `final` com `decide: true` e achado `decisao` devolve `kind: 'decisao'` e o contador de fixes fica em zero; o mesmo achado sem a opção segue para o fix.

**AC3, decisões dos rulings gravadas uma vez por ato.** O ato é o par entrega e id do ruling (os ids de ruling não são renumerados entre revisões da spec). `rulingDecisions` (`roadmap-release.js:1204-1206`) passa a levar `act: r.id`; `recordCommands` (`roadmap-release.js:1039-1046`) acrescenta `--act <id>` ao `add-decision` quando `d.act` existe e desconta o tamanho do marcador do espaço do texto na conta de `fit`, para a célula não passar de `cellChars`. No tracker, `add-decision` (`roadmap.mjs:1190-1217`) aceita `--act <id>` e grava o marcador `[<id>]` entre o texto e a frase de alcance (`scopePhrase`, `roadmap.mjs:528`), para `SCOPE_TAIL_RE` (`roadmap.mjs:519`) continuar casando no fim da célula. A deduplicação com `--act` procura linha de origem `executor`, mesma entrega e mesmo marcador: texto igual devolve `{ id, existing: true }` sem escrita; texto diferente com status pendente reescreve as células de decisão e de alternativa descartada na mesma linha e devolve `existing: true` com `decisions.md` em `changed`; linha já ratificada ou rejeitada com texto diferente recebe uma DEC nova (R3). Sem `--act`, o comportamento atual por texto exato fica igual. O `.py` usa `rulingDecisions` e `recordCommands` do `.js` por `pure` (`roadmap-release-agy.py:324`, `:1024`), então recebe o `--act` sem porte. Contra a perda: o registro de bloqueio (`roadmap-release.js:3427`) passa `rulings: r.rulings`, e o registro pós-merge (`docsRc`, `roadmap-release.js:2416-2417`) troca `decisions: []` pelos rulings apenas quando o registro de `executing` falhou (`roadmap-release.js:2937-2940`) (R4). O `recordVerdict` (`roadmap-release.js:1064-1128`) já lê `existing` e `changed`, então `holdIds` e `dynContract` seguem iguais. A fixture `fixtures/flow-exec.mjs:157-161` passa a deduplicar por entrega e `--act` quando o comando o traz. Teste em `flow.test.mjs`, perto de `flow.test.mjs:4627`: uma execução `plan-only` e outra completa com o texto do ruling R1 reescrito geram uma única DEC, e todo `add-decision` traz `--act`; uma entrega que para antes de `executing` grava os rulings no registro de bloqueio. Teste de unidade do `--act` em `roadmap.test.mjs` (gravação do marcador, as três regras de deduplicação e o caso sem `--act`), mais a atualização de `references/events/18-executor-decision.md`.

**Lacuna agy (REQ-101, DEC-004).** O `roadmap-release-agy.py` tem o par das peças 1 e 2 (`run_review_loop`, `roadmap-release-agy.py:498-578`, e a chamada do laço final em `:1818-1819`) e do registro de bloqueio. Sem porte: um item novo na seção Open gaps de `plugins/productivity-tools/README.md` (linha 85 em diante) diz que no agy o laço de revisão ainda não para por regressão contra rodadas anteriores, o `final-fix` ainda corrige um achado `decisao` e os registros de bloqueio e pós-merge ainda não levam os rulings; o `--act` chega ao agy pelas funções do `.js`.

**Gate.** G10 (`node tools/gate/linux-run.mjs`, DEC-037), G2 (lint do productivity-tools) e G5 (`embed.mjs --check`, verde porque `lib/` não muda), no branch de release; `size.test.mjs` continua verde e o planejador confere o teto de 550.

## Deixado para o plano

- A ordem das tarefas e qual peça entra primeiro, desde que a terceira peça seja a última no `.js`, para ser a cortada se o orçamento estourar.
- A forma exata do texto de `msg` das paradas e da frase em `final-reviewer.md`, dentro do que o Design fixa.
- Ajustes nos testes existentes de `docs.test.mjs` ou `flow.test.mjs` que contam comandos do registro pós-merge e do bloqueio.
- Medir o `.js` antes e depois de cada tarefa.

```json data
{
  "schema": "spec/1",
  "id": "E90",
  "title": "Correções finais e decisões dos rulings sem perda",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dado um achado que repete um achado anterior já corrigido, quando o final-fix vai esgotar MAXFIX, então o workflow para e relata a regressão {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/review.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dado um ruling ou DEC pendente com spec e código divergentes, quando o final-fix começa, então ele não segue {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/review.test.mjs}"
    },
    {
      "id": "AC3",
      "text": "Dados rulings da entrega, quando o registro roda, então cada decisão vira uma DEC gravada uma vez por ato {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Como e onde detectar a regressão contra achados anteriores?",
      "decision": "Em runReviewLoop, para todo estágio: um achado duro da re-revisão que sameFinding casa com um achado enviado a correção numa rodada anterior à última para o laço na hora, com msg de regressão, os achados e a ação; sameFinding e nextTier ficam iguais para a rodada imediatamente anterior.",
      "basis": "MAXFIX é um só para todos os estágios (roadmap-release.js:1654, :2316) e o vaivém é o mesmo em qualquer um; parar na hora cumpre o AC1 com MAXFIX 2 e economiza rodadas quando há bônus ou maxFixRounds maior.",
      "alternative": "Checar só no estágio final e só no ponto de esgotar o laço, trocando apenas a mensagem de 'open issues'.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Como o final-fix reconhece a divergência ligada a ruling ou DEC pendente?",
      "decision": "O final-reviewer.md classifica a divergência entre spec e código sobre ruling da spec ou DEC pendente como decisao crítica citando o id, e runReviewLoop com a opção decide, ligada só no estágio final, para antes do fix diante de qualquer achado decisao.",
      "basis": "A categoria decisao já existe no schema (roadmap-release.js:1751) e já leva ao op decision (roadmap-release.js:3423); a regra no arquivo de agente não custa ao .js (DEC-041).",
      "alternative": "Filtrar no .js só os achados decisao que citam um id de ruling carregado ou de DEC pendente da entrega.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Qual é a chave do ato para deduplicar a decisão gravada?",
      "decision": "O par entrega e id do ruling, passado por --act ao add-decision do tracker, gravado como [id] antes da frase de alcance; mesmo ato e texto igual devolve a DEC existente, texto diferente com DEC pendente reescreve a linha, DEC já ratificada ou rejeitada recebe DEC nova; sem --act nada muda.",
      "basis": "Os ids de ruling não são renumerados entre revisões da spec; o tracker é um script já chamado pelo .js, então a lógica não custa ao .js (DEC-041), e o .py recebe o --act pelas funções do .js.",
      "alternative": "Normalizar o texto no .js (espaços, ponto final, caixa) e seguir deduplicando por texto no tracker.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Em quais registros os rulings passam a ir, além de plan e executing?",
      "decision": "No registro de bloqueio sempre, e no registro pós-merge só quando o registro de executing falhou.",
      "basis": "Hoje uma entrega que para antes de executing ou cujo executing falha (roadmap-release.js:2940) nunca grava os rulings, e o pós-merge passa decisions vazio (roadmap-release.js:2417); com a chave de ato a repetição não duplica.",
      "alternative": "Levar os rulings em todo registro pós-merge.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Como dividir o teto de 550 caracteres LF do .js entre as peças?",
      "decision": "Peça 1 até 240, peça 2 até 180, peça 3 até 130; sobra de uma peça serve outra dentro dos 550; acima do teto corta-se a parte .js da terceira peça inteira, mantendo o --act do tracker.",
      "basis": "DEC-041 fixa o teto de 550 do E90 e a terceira peça como corte; as estimativas vêm do tamanho dos trechos tocados.",
      "alternative": "Teto único sem divisão por peça.",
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
      "input": "Achado com id igual e texto diferente, com byId ligado, reaparece duas rodadas depois.",
      "expected": "Conta como regressão pelo id, como sameFinding já faz com byId."
    },
    {
      "id": "C2",
      "input": "Achado decisao no estágio de uma tarefa ou da spec.",
      "expected": "Sem a opção decide, o laço segue para o fix como hoje."
    },
    {
      "id": "C3",
      "input": "Decisão de ruling longa com o marcador do ato.",
      "expected": "recordCommands desconta o marcador e a célula não passa de cellChars; o texto inteiro vai em cuts."
    }
  ]
}
```
