# Spec E150 -- A primeira publicação de um roadmap não exige editar à mão

## Intenção

REQ-018: a primeira publicação de um roadmap grava o registro sem edição à mão e sem inventar linha. Hoje o scaffold só grava o bloco `releases` de `state.md` quando o modelo já traz publicações (`plugins/productivity-tools/skills/roadmap-planner/scripts/scaffold.mjs:569-577`), e o comando `release` do rastreador recusa com `releases-missing` quando o bloco falta (`plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.mjs:1669-1671`); a receita do evento 12 manda então criar o bloco à mão, o que a regra do repositório proíbe para blocos marcados. Fonte: `docs/plans/2026-12-07-plano-correcoes-falhas-de-sessao.md`, seção E150 (achado C1).

## Escopo

Dentro:

- `scaffold.mjs` grava sempre o bloco `releases` (vazio quando o modelo não traz publicações) e sempre a linha "Um pacote é publicado" / "A package is published" na tabela "Quando atualizar" do README.
- `release`, sem bloco, cria o bloco no fim de `state.md` na mesma transação que grava a linha do pacote e o log, quando nenhum entregável fora de `--deliverable` está num status de publicado; havendo outros, recusa com a lista deles e não grava nada.
- Com o bloco presente desde o início, `set-status E<n> <publicado>` antes de `release` passa a ser recusado pelo checker (`released-no-package`); a recusa do rastreador acrescenta a dica de rodar `release` primeiro.
- Referências: `plugins/productivity-tools/skills/roadmap-planner/references/formats.md` §6 e §8, `plugins/productivity-tools/skills/roadmap-planner/references/model.md` §7 e `plugins/productivity-tools/skills/roadmap-tracker/references/events/12-package-published.md`.
- Testes nomeados com `E150` em `roadmap.test.mjs` e `scaffold.test.mjs`.

Fora:

- Preencher linhas antigas do bloco automaticamente (inventaria pacote, SHA ou data; SRC-01, C1).
- Mudar `check-roadmap.mjs` (o texto do `released-no-package` fica como está; ver R1), `lib/roadmap-format.mjs` ou `lib/roadmap-edit.mjs`.
- Editar o `README.md` de uma pasta existente pelo `release` (ver R3).
- A coluna Command de `formats.md` (é do E152, em paralelo) e qualquer seção de `formats.md` além da §6 e da §8.
- A nota da versão: a frase sobre `set-status` antes de `release` entra na nota da 2.16.0 durante a preparação da publicação, fora desta branch.

Não fazer:

- Não editar `coordinator.js` nem subir teto de tamanho (DEC-006).
- Não editar nenhuma pasta `docs/plans/roadmap-*` nesta branch.
- Não apagar nem renomear testes existentes; os casos afetados mudam só as asserções.

## Desenho

**AC1, parte do scaffold.** Em `renderState` (`scaffold.mjs:543-579`) o `if (arr(model.releases).length)` de `:569` sai: o bloco é sempre emitido com `table(t.cols.releases, rows)`, e `rows` é `[]` quando `model.releases` está ausente ou vazio, o que dá só o cabeçalho e o separador (as colunas vêm de `:427` e `:456`). Em `renderReadme` (`:651-675`) a linha `r.release` entra sempre (`:662` e `:667` deixam de depender de `hasReleases`), e o texto das linhas `release` em `TEXT.en.rows` (`:435`) e `TEXT.pt.rows` (`:464`) perde "(only if the folder has one)" / "(só se a pasta tiver um)". O checker já aceita bloco vazio: `tableRows('state', 'releases', ..., 6, false)` em `plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs:722`, e `released-no-package` (`:842-855`) não acusa nada quando nenhum entregável está publicado, que é o caso de uma pasta nova. Em `plugins/productivity-tools/skills/roadmap-planner/scripts/scaffold.test.mjs` a asserção de `:353` passa a exigir `state.releases.present` com 0 linhas (o nome do teste não muda), e entra o teste `E150: scaffold writes an empty releases block`, que confere em en e pt o bloco presente e vazio, a linha do README e 0 erros do checker em memória sobre a pasta gerada.

**AC1, parte do `release`.** Em `roadmap.mjs` o bloco de `:1669-1671` deixa de recusar sempre. O comando conserva as validações de uso e o `deliverable-unknown` (`:1673-1674`); quando `blockLines(rawText(ctx, 'state'), 'releases')` é nulo, lê o painel com `readPanel` e as palavras de `vocab.releasedStatuses` (padrão `['released', 'measured']`, como em `pendingDecisions`, `:233`) e junta os ids com algum segmento publicado que não estejam em `--deliverable`. Lista não vazia: `Refusal('releases-missing', ...)` com os ids e o caminho (o bloco à mão, com uma linha por entregável já publicado e evidência citada, evento 12), sem gravar. Lista vazia: as edições de `state` são cinco `insertAfter` sobre a última linha de `state.md` (`applyEdits`, `plugins/productivity-tools/lib/roadmap-edit.mjs:46`, que herda o fim de linha do arquivo): abertura `<!-- roadmap:releases -->`, cabeçalho, separador, a linha do pacote e o fechamento; o log entra como hoje (`:1691-1697`) e tudo passa por `commitEdits` numa só transação, com o checker antes e depois (`commitWrites`, `:305-359`). Com bloco ausente não há `ctx.parsed.blocks.state.releases.rows` a comparar, então o caminho de pacote repetido (`:1680-1689`) só roda quando o bloco já existe. `ctx.result` ganha `blockCreated: true` quando o bloco foi criado. O cabeçalho vem de uma constante local por língua, igual a `scaffold.mjs:427`/`:456` (ver R2). Em `plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs` o caso de `:2737` (dentro de `E95 AC4/C4: release recusa sem escrever`) passa a usar uma pasta sem bloco com E1 já publicado e `--deliverable E2`, e espera `releases-missing` sem bytes mudados. Entra o teste `E150: release creates the missing releases block`: pasta com git e sem bloco, `release` cria o bloco com a linha do pacote, `changed` é `['state.md', 'log.md']`, o checker segue com 0 erros; variações em pt (cabeçalho em português), com CRLF, e com o entregável carregado já publicado (cria). O teste `E150: set-status publicado before release names release` cobre a dica de R1.

**AC1, dica do `set-status`.** O `set-status` grava o painel e o checker em memória acusa `released-no-package` quando o bloco existe e o entregável não está em nenhum pacote; a recusa sai como `checker-errors` em `commitWrites` (`roadmap.mjs:325-329`). Nesse ponto, quando um dos erros novos tem código `released-no-package`, a mensagem ganha "run release for <E> first (events/12-package-published.md)". O código da recusa (`checker-errors`) e o exit 1 não mudam.

**AC1, referências.** `formats.md` §6: a frase de `:268` passa a dizer que `releases` é gravado vazio pelo scaffold e criado pelo `release` quando falta, e o item de `:313` não muda de regra (custo em bytes mínimo: a §6 entra na carga do evento 1, que tem cerca de 2,1 KB de folga sob `TARGET_LF`). `formats.md` §8: a linha de `:405` perde "(only if the folder has one)" e a frase de `:409` deixa de dizer que a linha do pacote cai sem bloco. `model.md:68`: `releases[]` continua opcional; a frase diz que sem ele o bloco sai vazio. Evento 12: o "Optional block" de `:3` e o passo 2 (`:6`) passam a dizer que `release` cria o bloco quando falta e nada mais está publicado; quando recusa com a lista, o bloco é preenchido à mão com evidência citada, como hoje; a linha do README continua à mão (R3). O passo 3 (`:7`) diz que, com bloco, `set-status` para publicado antes de `release` é recusado e que a ordem é `release` primeiro. Nenhuma edição toca a coluna Command (E152).

**AC2.** `plugins/productivity-tools/scripts/prose-budget.test.mjs` soma, por evento, o arquivo da receita e as seções de `formats.md` que ela cita (`loadFor`, `:162-178`) contra `TARGET_LF` = 29.096 (`:125`). Folgas medidas na base: evento 1 (carrega §6) 2.176 bytes; eventos 12 e 13 (§6 e §8) cerca de 7.000; evento 6 (§7 e §8) cerca de 11.000. As edições de §6 e §8 devem ser líquidas próximas de zero e as do evento 12 trocam texto em vez de somar; `model.md` é contado em `plugins/productivity-tools/skills/roadmap-planner/scripts/prose-budget.test.mjs:22` e a edição de `:68` fica no mesmo tamanho. Nenhuma referência nova a `formats.md` sem seção (teste (c)).

## Deixado para o plano

- Ordem exata das validações em `release` (o bloco ausente é decidido depois de `deliverable-unknown`; `sha-unknown` continua antes) e o texto final das mensagens.
- Se a dica de R1 é composta dentro de `commitWrites` ou num auxiliar chamado por ele.
- Conferir outros testes do plugin que geram pasta pelo scaffold e contam blocos ou linhas do README (por exemplo os do `roadmap-release`), e ajustar só asserções.
- Medir os bytes das cargas de evento depois das edições, antes de pedir revisão.

```json data
{
  "schema": "spec/1",
  "id": "E150",
  "title": "A primeira publicação de um roadmap não exige editar à mão",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dada uma pasta sem o bloco releases e sem outro entregável publicado, quando release roda, então cria o bloco; e o scaffold passa a gravar o bloco vazio. {verify: test; evidence: grep -c 'E150' plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs && grep -c 'E150' plugins/productivity-tools/skills/roadmap-planner/scripts/scaffold.test.mjs && node --test --test-name-pattern 'E150' plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs plugins/productivity-tools/skills/roadmap-planner/scripts/scaffold.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dadas as referências atualizadas, quando o teste de orçamento de prosa roda, então continua verde. {verify: test; evidence: node --test plugins/productivity-tools/scripts/prose-budget.test.mjs}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Onde entra a dica de rodar release primeiro quando set-status para publicado é recusado por released-no-package?",
      "decision": "Na recusa checker-errors de commitWrites em roadmap.mjs, acrescentada quando um erro novo tem código released-no-package; check-roadmap.mjs não muda.",
      "basis": "Mudar o checker obriga a renovar a versão da linha 1 e as cópias do checker nas pastas de roadmap; a dica só interessa a quem grava pela CLI, e o código e o exit da recusa ficam iguais.",
      "alternative": "Mudar a mensagem de released-no-package em check-roadmap.mjs.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "De onde o release tira o cabeçalho localizado do bloco que cria?",
      "decision": "Constante local em roadmap.mjs, en e pt, igual a scaffold.mjs:427 e :456, com o teste E150 comparando o cabeçalho criado com o que o scaffold gera na mesma língua.",
      "basis": "Mover o cabeçalho para lib/roadmap-format.mjs exigiria embed.mjs --check nos 5 alvos e mexeria num módulo compartilhado por mais workflows, sem ganho para esta entrega.",
      "alternative": "Mover as colunas de releases para lib/roadmap-format.mjs e importar nos dois scripts.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "O release que cria o bloco também acrescenta a linha do pacote publicado no README da pasta?",
      "decision": "Não; o evento 12 continua mandando acrescentar a linha à mão quando o release informa blockCreated.",
      "basis": "O README não é papel de escrita do rastreador (WRITE_ORDER em roadmap.mjs:255) nem bloco marcado, então editá-lo à mão não fere a regra do repositório; pastas novas já recebem a linha do scaffold.",
      "alternative": "Ensinar o release a editar o README.md da pasta.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Que código a recusa usa quando falta o bloco e há outros entregáveis já publicados?",
      "decision": "Mantém releases-missing, com a lista dos ids publicados fora de --deliverable na mensagem.",
      "basis": "Nenhum consumidor do plugin compara o código, e o significado (falta o bloco com as linhas devidas) é o mesmo; um código novo só aumentaria a superfície documentada.",
      "alternative": "Código novo, por exemplo releases-backfill-needed.",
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
      "input": "Pasta sem bloco releases, E2 já publicado no painel, release com --deliverable E1.",
      "expected": "Recusa releases-missing citando E2; nenhum arquivo muda."
    },
    {
      "id": "C2",
      "input": "Pasta sem bloco releases, E1 já publicado, release com --deliverable E1.",
      "expected": "Cria o bloco com a linha do pacote que lista E1; o checker segue com 0 erros."
    },
    {
      "id": "C3",
      "input": "state.md com CRLF ou numa pasta pt-BR, sem bloco releases.",
      "expected": "O bloco criado usa o fim de linha do arquivo e o cabeçalho na língua da pasta."
    },
    {
      "id": "C4",
      "input": "Pasta com bloco releases vazio; set-status E1 com a palavra de publicado antes de release.",
      "expected": "Recusa checker-errors com exit 1, a mensagem cita released-no-package e manda rodar release primeiro; nada é gravado."
    },
    {
      "id": "C5",
      "input": "Release repetido com a mesma linha logo depois de criar o bloco.",
      "expected": "No-op, como no comportamento atual de pacote repetido."
    }
  ]
}
```
