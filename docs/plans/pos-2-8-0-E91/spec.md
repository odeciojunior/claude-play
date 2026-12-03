# Spec E91 -- Paradas e verificações relatam o que houve

## Intenção

Quando o workflow `roadmap-release` para ou fecha uma entrega, o relato tem de mostrar o que de fato houve. Hoje: um `BLOCKED` de tarefa sai só com o resumo da última tarefa, sem as violações de nome já vistas nas anteriores; uma medição que devolve zero linhas passa como `DONE`; a conferência final (`verify-run check`) não confere se o `reviews.md` citado no relato existe; `CHECKERS` só é preenchido no estágio de docs, então uma parada antes dele relata `{}`; `notes` com um array no lugar do texto passa; uma falha de `persistReviews` vira só um concern; e os testes de processos de `verify-run.test.mjs` deixam timers de 10 s pendurados. O E91 corrige cada um em fatias entregáveis sozinhas, e acrescenta a peça da v1.6: `spec-author.md` e `plan-author.md` mandam gravar scripts pela ferramenta de escrita. Fontes: card E91 da estratégia v1.6 (`docs/plans/2026-11-30-roadmap-pos-2-8-0.md:602-632`), REQ-036, REQ-039, REQ-041, REQ-043, REQ-046, REQ-053, REQ-062, REQ-087, REQ-088, REQ-101; P36, P39, P41, P43, P46 e P53 de `docs/plans/2026-11-30-correcoes-melhorias-pos-2-8-0.md`; DEC-004, DEC-005, DEC-023, DEC-037, DEC-041, DEC-042, DEC-044.

## Escopo

Dentro:

- `plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js`: validação de `notes` (`:1655-1656`), leitura de volta de `recordStatus` (`:2242`), `persistReviews` (`:2288-2300`), `BLOCKED` de tarefa (`:3092`), checagem de medição depois do `testFirstGap` (`:3102`) e payload do `verify-run check` (`:3468`).
- `plugins/productivity-tools/skills/roadmap-release/scripts/verify-run.mjs`: `measureTruth` e `truthDivergences` (`:43-58`, `:215-244`) conferem o `reviews.md` citado.
- `plugins/productivity-tools/skills/roadmap-release/scripts/verify-run.test.mjs`: timers das linhas 771, 811 e 942 e teste do `reviews.md`.
- Arquivos de agente: `agents/implementer.md` (violações de nome em `concerns`), `agents/plan-author.md` (smoke da CLI antes da medição; scripts pela ferramenta de escrita), `agents/spec-author.md` (scripts pela ferramenta de escrita).
- Testes: `workflow/flow.test.mjs` (e `workflow/fixtures/` se o plano precisar), `scripts/agent-contracts.test.mjs`.
- Documentação: `skills/roadmap-release/references/operator.md:33` (ação `docs` cobre o log de revisão não gravado) e a seção Open gaps de `plugins/productivity-tools/README.md` (`:85` em diante).

Fora:

- Porte para `roadmap-release-agy.py` (DEC-004): só a lacuna no README (REQ-101).
- Qualquer lib embutida no `coordinator.js` ou em `lib/` (DEC-042; só o E92 muda lib embutida).
- `check-roadmap.mjs` e o teste de tempo `r2-3` de `check-roadmap.test.mjs:1032-1040` (R8).
- `tools/measure`: nenhuma linha que ele fixa muda (os trechos tocados não aparecem fora da cópia `tools/measure/fixtures/workflow-com-single/roadmap-release.js`, que fica como está); o briefing e o prompt do relatório não mudam de texto.

Não fazer:

- Não tirar do `.js` nada que já existe nem encurtar comentários para abrir espaço (DEC-023, DEC-041); o concern atual de `persistReviews` fica.
- Não mudar o `R_NOCOMMIT` do `.js` (`roadmap-release.js:2606`).
- Não rodar o CLI agy.

## Orçamento do roadmap-release.js

Medido no worktree em `046629c`: 282.714 caracteres LF (o planejador mede de novo antes da primeira tarefa). Teto do card: 500 (DEC-041, DEC-044), ou seja, no máximo 283.214; trava de 284.500 (DEC-005, REQ-062). A reserva (336) não é usada por este card e serve primeiro o E99; a sobra do E91 vai para ela. Divisão por peça (R7):

| Peça | Critérios | Teto no `.js` | Lógica fora do `.js` |
|---|---|---|---|
| 1. Violações de nome agrupadas e CHECKERS antes de writeDocs | AC1, AC4 | 150 | `implementer.md` |
| 2. Medição com zero linhas falha | AC2, AC7 | 150 | `plan-author.md` |
| 3. verify-run exige o reviews.md citado | AC3 | 50 | `verify-run.mjs` |
| 4. Falha de persistReviews como falha de registro | AC8 | 80 | `operator.md` |
| 5. notes em array recusado | AC5 | 70 | - |
| 6. Timers dos testes de processos | AC6 | 0 | `verify-run.test.mjs` |
| 7. Scripts pela ferramenta de escrita | - | 0 | `spec-author.md`, `plan-author.md` |

A sobra de uma peça serve outra dentro dos 500. Ordem de corte se a soma passar de 500: primeiro a peça 5, notes em array (DEC-041); depois a parte `.js` da peça 4 (a peça 3 ainda acusa o log ausente como divergência); depois a parte `.js` da peça 2 (a regra de smoke e de uma linha por registro no `plan-author.md` fica). Passar de 600 (teto mais 20%) volta ao delegado (DEC-005, DEC-044). A peça 5 entra por último no `.js`, para ser a primeira a sair.

## Design

**AC1, violações de nome agrupadas antes do BLOCKED.** A violação de nome é o desencontro entre um nome que o plano ou a spec dá (arquivo, teste, export, comando, opção) e o que existe no código; hoje cada implementador a relata solta e o `BLOCKED` da tarefa (`roadmap-release.js:3092`) sai só com o `summary` dela. Duas partes (R1). No `agents/implementer.md`, seção Report (`:53-66`), uma regra nova: cada nome dado que não confere com o código vai em `concerns` como linha `name: <dado> -> <encontrado>`, e um `BLOCKED` por nome lista todos os nomes da tarefa, não só o primeiro. No `.js`, os concerns de tarefa já entram em `out.concerns` como `T<n>: ...` antes do teste de `BLOCKED` (`roadmap-release.js:3089`); a mensagem de `fail('conteudo', ...)` da linha 3092 passa a começar pelos concerns de `out.concerns` que casam `/: name:/`, cada um seguido de `; `, e só depois `task <n> BLOCKED: ...`. Assim as violações de todas as tarefas da execução saem juntas e antes, também no `reason` do registro de bloqueio, que corta em 400 caracteres (`roadmap-release.js:3434`). Teste em `flow.test.mjs`: T1 devolve `DONE_WITH_CONCERNS` com `name: a.mjs -> b.mjs`, T2 devolve `BLOCKED` com `name: x -> y`; o `error` do resultado tem as duas violações antes de `task 2 BLOCKED`; sem concern de nome a mensagem fica como hoje.

**AC2 e AC7, medição com zero linhas falha e smoke antes.** A tarefa de medição é a tarefa interna com `testFirst.exempt` começando por `medição` (regra do `plan-author.md:49`). Logo depois do bloco do `testFirstGap` (`roadmap-release.js:3102-3111`) e antes das revisões, se a tarefa é de medição e algum check do implementador tem linha de captura (`captureLine`, `roadmap-release.js:668`) com `lines === 0` (o campo `lines` vem de `capture.mjs:529`), a entrega para com `fail('conteudo', 'task <n>: measurement with zero lines')` (R3). No `agents/plan-author.md`, Fixed rules (perto da linha 50), uma regra nova: uma tarefa de medição é precedida por um smoke da CLI que ela usa (uma chamada mínima que precisa imprimir ao menos uma linha, numa tarefa anterior ou como primeiro check da mesma tarefa), e o comando de medição imprime uma linha por registro, sem cabeçalho, para que zero registros apareçam como zero linhas. Testes: em `flow.test.mjs`, tarefa com `testFirst: { exempt: 'medição: ...' }` e check com linha de captura `lines: 0` falha com a mensagem; a mesma com `lines: 3` segue; tarefa não isenta com `lines: 0` segue. Em `agent-contracts.test.mjs`, a seção Fixed rules do `plan-author.md` traz a frase do smoke antes da medição (padrão de `agent-contracts.test.mjs:142-150`).

**AC3, verify-run exige o reviews.md citado.** O relatório cita o `reviews.md` de cada entrega no branch (`roadmap-release.js:3499`). O payload do `check` (`roadmap-release.js:3468`) ganha `slug: disc.roadmapSlug` e `prefix: PREFIX`; a lógica fica no `verify-run.mjs` (R4). Em `measureTruth` (`verify-run.mjs:215-240`), com `slug` presente, para cada item de `reported` o ref é o alvo quando `merged` e `prefix + id` nos outros casos; se o ref existe (`git rev-parse --verify -q`) e `git cat-file -e <ref>:docs/plans/<slug>-<id>/reviews.md` falha, o id entra em `truth.reviewsMissing` com o caminho e o ref. `truthDivergences` (`verify-run.mjs:43`) acrescenta uma divergência por item: `<id>: the review log <caminho> cited by the report is not on <ref>`, que o `.js` já transforma em ação `divergence` (`roadmap-release.js:3518`). Sem `slug` (o `.py`, `roadmap-release-agy.py:20`) nada muda. O caminho repete `artifactPaths` (`roadmap-release.js:1155-1158`). Teste em `verify-run.test.mjs`: repositório temporário com uma entrega mesclada sem `reviews.md` acusa a divergência; com o arquivo, não acusa; branch inexistente de entrega não mesclada não acusa; payload sem `slug` dá a mesma saída de hoje.

**AC4, CHECKERS preenchido antes de writeDocs.** `CHECKERS` (`roadmap-release.js:2191`) só é preenchido no estágio de docs (`:2460-2461`), e o relatório o envia na linha 3505. Em `recordStatus`, logo depois de `const read = await readBack(...)` (`roadmap-release.js:2242`), quando `read` existe, `CHECKERS[E]` recebe `parseCli(read.brief)?.result?.checker`, mantendo o valor anterior quando o brief não traz checker (R2). Como os registros de plano, de execução e de bloqueio (`roadmap-release.js:3434`) passam por `recordStatus`, toda parada `conteudo` ou `decisao` em modo run leva o checker ao relato; o estágio de docs continua sobrescrevendo com a leitura final. Teste em `flow.test.mjs`: uma entrega que para numa tarefa `BLOCKED` gera o prompt do relatório com `CHECKERS` contendo a entrega e o resultado do checker da fixture, não `{}`.

**AC5, notes em array recusado.** A checagem de `notes` (`roadmap-release.js:1655-1656`) passa a pegar também o valor que é array (`Array.isArray(A.notes[k]) || ...`), e a mensagem passa a `notes still hold the template text or a list instead of one text, without the owner's answer: <ids>` (R6). O prefixo fica igual, então `flow.test.mjs:4362` e o contrato `roadmap-release-agy-contract.test.mjs:55` seguem verdes. A recusa sai antes de qualquer agente. Teste em `flow.test.mjs`: `notes: { E1: ['a', 'b'] }` devolve `status: 'error'` com `a list` e `E1` na mensagem, sem chamada de agente.

**AC6, timers dos testes de processos cancelados.** Em `verify-run.test.mjs`, um ajudante local espera uma promessa com prazo e chama `clearTimeout` quando ela resolve ou rejeita; as esperas das linhas 771 e 811 (porta) e o `Promise.race` da linha 942 passam a usá-lo, com as mesmas mensagens de erro e o mesmo prazo de 10 s. `waitGone` (`:647-668`) não muda (é prazo de relógio em passos de 100 ms). Teste novo no mesmo arquivo: conta as entradas `Timeout` de `process.getActiveResourcesInfo()` antes, espera pelo ajudante uma promessa que resolve na hora e confere que a contagem depois não é maior. Custo zero no `.js`.

**AC8, falha de persistReviews é falha de registro.** Em `persistReviews` (`roadmap-release.js:2298`), quando o agente devolve nulo, além do concern que já existe, o workflow abre a ação `op('docs', E, 'review log not written', 'Write it on <branch>', null)` (R5), que vai para "Operator actions" do relatório. O `operator.md:33` passa a dizer que `docs` cobre também o log de revisão não gravado. A peça 3 complementa: se o arquivo não existir no fim, o `check` acusa a divergência. Teste em `flow.test.mjs`: a fixture devolve nulo no agente `review-log`; o resultado traz em `operatorActions` uma ação `docs` da entrega com `review log not written`, e o concern continua.

**Scripts pela ferramenta de escrita (peça da v1.6, risco do E76).** `agents/spec-author.md` (Fixed rules, junto da linha 50) e `agents/plan-author.md` (Fixed rules, junto da linha 53) ganham a frase do `implementer.md:29`: escrever scripts e arquivos auxiliares com a ferramenta Write (ou Edit), nunca com heredoc ou `echo >` no Bash. O `R_NOCOMMIT` do `.js` (`roadmap-release.js:2606`) não muda; ele já proíbe heredoc. Teste em `agent-contracts.test.mjs`, ao lado de `:130-133`: os dois arquivos trazem a frase na seção Fixed rules. Este item não tem critério próprio no card; a evidência é o mesmo arquivo de teste do AC7.

**Lacuna agy (REQ-101, DEC-004).** O `roadmap-release-agy.py` tem o par de cinco peças: a checagem de `notes` (`:311-313`), o `BLOCKED` de tarefa (`:1623`), o ponto do `testFirstGap` (`:1633`), `R.checkers` só no docs (`:639`, `:2123`) e `persist_reviews` (`:1111-1137`); o `check` do `.py` não passa `slug`. Sem porte: um item novo na seção Open gaps de `plugins/productivity-tools/README.md` diz que no agy `notes` em array ainda passa, o `BLOCKED` não traz as violações de nome agrupadas, a medição com zero linhas não falha, o checker só entra no relato depois do docs, a falha do log de revisão fica só como concern e o `check` não confere o `reviews.md`.

**Gate.** G10 (`node tools/gate/linux-run.mjs`, DEC-037), G2 (lint do productivity-tools) e G5 (`embed.mjs --check`, verde porque `lib/` não muda), no branch de release; `size.test.mjs` continua verde e o planejador confere o teto de 500.

## Deixado para o plano

- A ordem das tarefas, com a peça 5 (notes em array) como última no `.js`, para ser a primeira cortada.
- O texto exato das frases novas nos arquivos de agente e do item do README, dentro do que o Design fixa.
- Medir o `.js` antes e depois de cada tarefa e registrar a sobra que vai à reserva.
- Ajustes nas fixtures de `flow.test.mjs` para o agente `review-log` nulo, o checker no brief da leitura de volta e as linhas de captura com `lines`.

```json data
{
  "schema": "spec/1",
  "id": "E91",
  "title": "Paradas e verificações relatam o que houve",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dadas violações de nome em várias tarefas, quando BLOCKED sai, então as violações vêm agrupadas antes {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dada uma medição que devolve zero linhas, quando avaliada, então falha {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    },
    {
      "id": "AC3",
      "text": "Dado um run cujo reviews.md citado não existe, quando verify-run confere, então acusa {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/scripts/verify-run.test.mjs}"
    },
    {
      "id": "AC4",
      "text": "Dada uma parada antes de writeDocs, quando o relato sai, então CHECKERS não vem vazio {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    },
    {
      "id": "AC5",
      "text": "Dado notes do entregável em forma de array, quando a execução lê os args, então recusa com mensagem {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    },
    {
      "id": "AC6",
      "text": "Dada a espera de processo nos testes de verify-run, quando ela resolve, então o teste novo do card confere que não sobra Timeout em process.getActiveResourcesInfo() {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/scripts/verify-run.test.mjs}"
    },
    {
      "id": "AC7",
      "text": "Dado o plan-author.md, quando lido, então manda um smoke da CLI antes da tarefa de medição {verify: test; evidence: node --test plugins/productivity-tools/scripts/agent-contracts.test.mjs}"
    },
    {
      "id": "AC8",
      "text": "Dada uma falha de persistReviews, quando a entrega fecha, então o relato a mostra como falha de registro e não só como concern {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "O que é uma violação de nome e como ela chega agrupada antes do BLOCKED?",
      "decision": "É o desencontro entre um nome dado pelo plano ou pela spec e o código; o implementer.md manda relatá-lo em concerns como linha 'name: <dado> -> <encontrado>', e a mensagem do BLOCKED de tarefa começa pelos concerns de out.concerns que casam /: name:/, de todas as tarefas da execução.",
      "basis": "out.concerns já acumula os concerns de cada tarefa antes do teste de BLOCKED (roadmap-release.js:3089-3092); a regra no arquivo de agente não custa ao .js (DEC-041) e o prefixo cabe em cerca de 70 caracteres.",
      "alternative": "Conferir no .js, antes da primeira tarefa, os nomes de arquivos e testes do plano contra o repositório.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Como CHECKERS fica preenchido antes de writeDocs?",
      "decision": "recordStatus grava em CHECKERS[E] o checker do brief da leitura de volta que já faz (roadmap-release.js:2242), mantendo o valor anterior quando não há checker; o docs continua sobrescrevendo.",
      "basis": "Os registros de plano, execução e bloqueio passam por recordStatus, que já lê o brief pelo verify-run read; não há chamada nova, só cerca de 80 caracteres.",
      "alternative": "Preencher no relatório um texto fixo 'não medido' para cada entrega sem checker.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Como o workflow reconhece uma medição que devolveu zero linhas?",
      "decision": "Tarefa com testFirst.exempt começando por 'medição' e algum check com linha de captura de lines 0 falha como conteudo; o plan-author.md exige smoke da CLI antes e uma linha por registro, sem cabeçalho.",
      "basis": "O plan-author.md já classifica a medição como exempt 'medição' (linha 49) e a linha de captura já traz lines (capture.mjs:529); usar a linha assinada evita julgar texto livre.",
      "alternative": "Falhar todo comando de evidência de aceite que sai 0 com log vazio.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Onde fica a conferência do reviews.md citado?",
      "decision": "No verify-run.mjs check: o .js passa slug e prefix; o script confere docs/plans/<slug>-<id>/reviews.md no alvo para entregas mescladas e em prefix+id para as outras quando o branch existe, e acusa uma divergência por arquivo ausente; sem slug nada muda.",
      "basis": "DEC-041 manda a lógica nova para script já chamado pelo .js; o custo no .js cai para cerca de 45 caracteres e o .py, que não passa slug, segue igual.",
      "alternative": "O .js montar e passar a lista de pares (ref, caminho) por entrega.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Como a falha de persistReviews aparece como falha de registro?",
      "decision": "Além do concern atual, abre a ação de operador docs da entrega com 'review log not written' e o que fazer; operator.md descreve o caso.",
      "basis": "A ação docs já é a de registro inconsistente (operator.md:33) e vai para Operator actions do relatório sem tipo novo; o concern fica porque nada existente sai do .js (DEC-041).",
      "alternative": "Criar um tipo novo de ação 'record' com linha própria no operator.md e no SKILL.md.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "Como recusar notes em array?",
      "decision": "Estender o filtro de unfilledNotes (roadmap-release.js:1655) com Array.isArray e inserir 'or a list instead of one text' na mensagem, mantendo o prefixo 'notes still hold the template text'.",
      "basis": "Custa cerca de 60 caracteres contra cerca de 120 de uma checagem separada, e o prefixo mantém verdes flow.test.mjs:4362 e o contrato do agy (roadmap-release-agy-contract.test.mjs:55).",
      "alternative": "Uma checagem separada com mensagem própria para o array.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R7",
      "question": "Como dividir o teto de 500 caracteres LF do .js entre as peças e o que cortar?",
      "decision": "Peça 1 até 150, peça 2 até 150, peça 3 até 50, peça 4 até 80, peça 5 até 70, peças 6 e 7 sem custo; acima de 500 corta-se primeiro notes em array, depois a parte .js da falha de persistReviews, depois a parte .js da medição com zero linhas; acima de 600 volta ao delegado.",
      "basis": "DEC-041 e DEC-044 fixam o teto de 500 do E91 e notes em array como primeiro corte; as estimativas somam cerca de 475 depois de levar lógica ao verify-run.mjs e aos arquivos de agente; a sobra vai à reserva que serve primeiro o E99.",
      "alternative": "Teto único sem divisão por peça, cortando só notes em array.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R8",
      "question": "O teste de tempo instável r2-3 de check-roadmap.test.mjs entra neste card?",
      "decision": "Fica fora; a pendência do executor no state.md continua aberta.",
      "basis": "Não está nos REQs nem nos critérios do card; subir o limite de 1000 ms enfraquece o teste de linearidade, e trocar por contagem de passos exige instrumentar readBlocks, trabalho próprio do tracker.",
      "alternative": "Trocar o limite fixo por uma razão entre tamanhos no mesmo card, sem custo no .js.",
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
      "input": "Tarefa BLOCKED sem nenhum concern de nome na execução.",
      "expected": "A mensagem é a de hoje, começando por 'task <n> BLOCKED'."
    },
    {
      "id": "C2",
      "input": "Tarefa de medição cujo check não tem linha de captura (sem CAPTURE).",
      "expected": "A checagem de zero linhas não se aplica; a tarefa segue como hoje."
    },
    {
      "id": "C3",
      "input": "Entrega não mesclada cujo branch nunca foi criado (pulada ou parada antes do worktree).",
      "expected": "verify-run check não acusa reviews.md ausente para ela."
    },
    {
      "id": "C4",
      "input": "Parada infra ou externo antes de qualquer registro do roadmap.",
      "expected": "Nenhuma leitura de volta rodou, então CHECKERS pode seguir sem a entrega; o relato não inventa checker."
    },
    {
      "id": "C5",
      "input": "notes com valor array cujos itens têm o texto do modelo entre < >.",
      "expected": "Recusado pela mesma mensagem, citando o id."
    }
  ]
}
```
