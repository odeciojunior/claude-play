# Spec E153 -- Cada ato humano vira uma pendência só

## Intenção

O mesmo ato humano chega ao bloco de pendências do `state.md` em duas ou três versões (SRC-01 W7; REQ-022): o `humanKey` do roadmap-release compara o texto exato, o filho de spec e plano descarta o `id` (`H<n>`) de cada item `needsPerson`, e o implementador devolve o mesmo ato reescrito, muitas vezes em inglês. Esta entrega guarda o `id` no item humano, deixa de gravar um item do implementador (ou do log retomado) que comece pelo `id` de um item já listado e faz o relatório final listar as pendências que ainda se sobrepõem, cada uma com o comando `drop-pending` pronto para o dono. Nenhum teto de tamanho sobe (REQ-027) e o `coordinator.js` não muda (REQ-034, DEC-006).

## Escopo

Dentro:

- `plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js` (RR): chave de deduplicação por `id`, campo `id` no esquema `HUMAN`, uma frase no prompt do implementador, deduplicação dos itens humanos que voltam do filho, função pura de sobreposições e a lista delas no relatório final.
- `plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js` (SP): o item humano montado do `needsPerson` passa a levar o `id`; o esquema `HUMAN` copiado recebe o mesmo campo.
- `plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs`: testes nomeados `E153` e `E153 report`.

Fora:

- Subcomando `now --drop` e qualquer mudança no `roadmap-tracker` (SRC-01 W7 o deixa de fora; `drop-pending` já existe em `plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.mjs:1592`).
- Deduplicar por semelhança de texto ou por tradução: só o mesmo `id` descarta um item (risco do card).
- Limpar pendências antigas já gravadas no `state.md` deste ou de outro roadmap.

Não fazer:

- Não tocar `plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js` (DEC-006, REQ-034).
- Não subir nenhum teto: `size.test.mjs` fica como está (255.000 para o RR, 120.000 para o SP) e o RR termina em até 243.000 caracteres LF (AC5).
- Não editar a pasta `docs/plans/roadmap-pos-2-15-2/` nesta branch.
- Não mexer no braço `plan-fix` nem no hash fixado dele (DEC-007).
- Não gravar caminho absoluto (da pasta pessoal ou do cache do plugin) no relatório commitado.

## Desenho

Tamanhos medidos agora nesta árvore (com E146 e E148 já presentes), em caracteres LF: RR = 240.304 e SP = 78.907. O SP já passa de 78.000 (DEC-011, pendente de ratificação); o teto em vigor dele é 120.000 (`size.test.mjs:27`) e esta entrega acrescenta a ele só poucas dezenas de caracteres. A folga do RR até o limite do AC5 é de 2.696 caracteres; o orçamento desta entrega no RR é de até 1.500.

**AC1 (o item do implementador com `H<n>:` de item já listado não vira segunda pendência).** O filho monta os itens humanos da spec em `release-specplan.js:931` e hoje copia só `blq`, `what`, `workaround` e `blocking`: passa a copiar também `id: h.id || undefined`. O esquema `HUMAN` (`release-specplan.js:726` e `roadmap-release.js:1486`) ganha `id: STR` como propriedade opcional, com o mesmo texto nos dois arquivos; como `S_SPEC`, `S_IMPL` (`roadmap-release.js:1501`) e `S_RESUMELOG` (`roadmap-release.js:1516`) usam `HUMAN`, o `id` também volta do log retomado. O `humanKey` (`roadmap-release.js:773`) passa a devolver `id:<H<n>>` quando o item tem `id` ou quando o texto começa por `H<n>:` (com espaços à esquerda); sem isso, mantém a chave de texto atual, inclusive o corte da marca `RAN_MARK`. O `missingFrom` (`roadmap-release.js:782`) não muda e já é chamado com `humanKey` nos três pontos onde itens chegam: log retomado (`:2062`), tarefa externa (`:2475`) e implementador (`:2547`). O ponto que hoje empurra os itens do filho sem conferir (`human.push(...sp.human)` em `:2374`) passa a usar `missingFrom(human, sp.human, humanKey)`, para que uma retomada que já leu o item `H1` do log não o grave de novo. O prompt do implementador (`roadmap-release.js:1778`, "report it in humanInputs") ganha uma frase: um item que repete um `needsPerson` da spec começa pelo `id` dele (`H1: ...`). As pendências são gravadas a partir de `human` em `:2178` e `:2400`, então um item descartado ali não chega ao `add-pending` de `recordCommands` (`:890`). Teste novo em `flow.test.mjs`, com o nome do card: `E153: an implementer item "H1: ..." does not add a second pending` — spec com `needsPerson` `H1`, implementador que devolve `humanInputs: [{ what: 'H1: same act in other words' }]`, e a conta de comandos `add-pending` do prompt de registro que citam o ato é 1. Mais um teste `E153` sobre o `humanKey` puro via `loadReleasePure()` (`load-pure.mjs:9`): `H1` por campo e por prefixo dão a mesma chave; `H10:` não colide com `H1`; texto sem prefixo mantém a chave atual.

**AC2 (campo novo entre os dois workflows mantém verdes os testes de divisão e de tamanho).** O `split.test.mjs:151` exige que `const HUMAN = ` tenha o mesmo texto no pai e no filho; a mudança é feita igual nos dois arquivos, na mesma posição (`blq: STR, id: STR, what: STR, ...` ou depois de `blocking`, desde que idêntico). Nenhum símbolo novo vai para `lib/release-shared.mjs`, então o teste de exports (`split.test.mjs:32`) não muda. O `size.test.mjs` não é editado; os acréscimos cabem nos tetos de `size.test.mjs:12` e `:27`.

**AC3 (o relatório final lista pendências sobrepostas com `drop-pending` pronto).** Função pura nova no RR, declarada com `function` no topo para que o `loadPure` a exponha (`load-pure.mjs:21`): `pendingOverlaps(results, rm)`. Ela percorre o `human` de cada resultado (os itens marcados com `RAN_MARK` ficam de fora, como em `:2171`), calcula uma chave solta (texto sem o prefixo `H<n>:` e sem a marca, em minúsculas, com cada sequência que não é letra nem dígito reduzida a um espaço) e agrupa entre todos os entregáveis da execução. Cada grupo com dois ou mais itens vira `{ keep: { id, text }, drop: [{ id, text, command }] }`, com o primeiro item mantido e, para cada outro, o comando `node "<trackerCli>" drop-pending '<rm>' --match '<até 80 caracteres iniciais do texto>' --deliverable '<E>' --json`, montado com `shq` (`roadmap-release.js:204`). O comando nunca descarta nada sozinho: o `drop-pending` recusa um `--match` ambíguo ou ausente (`roadmap.mjs:1603-1607`). O `ownerReview` (`roadmap-release.js:2946`) ganha `pendingOverlaps` só quando a lista não é vazia, para não mudar a forma do resultado padrão (`:1377`); ele já entra no prompt do relatório em `:2994` e no retorno em `:3014`. O item (3) do conteúdo do relatório (`:2997`) passa a citar as pendências sobrepostas com seus comandos, literais. Teste novo `E153 report: overlapping pending items are listed with a ready drop-pending command`: dois entregáveis com o mesmo ato em textos que só diferem em caixa, pontuação e prefixo `H2:`; o prompt do relatório traz `pendingOverlaps` com um comando `drop-pending` com `--match` e `--deliverable` do segundo, e sem nenhum caminho absoluto; mais um caso puro em que itens diferentes não formam grupo.

**AC4 (`coordinator.js` igual ao da tag 2.15.2).** Nenhum arquivo de `plugins/productivity-tools/skills/plan-coordinator/` entra nesta entrega; o comando do card compara com `productivity-tools--v2.15.2`.

**AC5 (RR em até 243.000 LF).** Orçamento no RR de até 1.500 caracteres, para terminar perto de 241.800 e manter a folga de 12.000 sobre o teto de 255.000 pedida por SRC-01. Se a medida passar do orçamento, encurtar primeiro a frase do relatório e a do implementador, nunca a lógica.

## Deixado para o plano

- Ordem das tarefas: esquema e `id` no SP primeiro (AC2), depois `humanKey`, dedupe do retorno do filho e frase do implementador (AC1), depois `pendingOverlaps` e relatório (AC3); cada tarefa com o teste que falha antes.
- Fixtures exatas dos testes em `flow.test.mjs` (reaproveitar `exec`, `card`, `specWith`/`specLoadOk` de `fixtures/flow-exec.mjs`) e o rótulo do passo de registro onde contar os `add-pending`.
- Medir RR e SP depois de cada tarefa com o comando do AC5.
- Rodar `node plugins/productivity-tools/scripts/embed.mjs --check` só se algum arquivo de `lib/` mudar (não está previsto).

```json data
{
  "schema": "spec/1",
  "id": "E153",
  "title": "Cada ato humano vira uma pendência só",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dado um item do implementador que começa por um id de item humano já listado, quando o workflow monta as pendências, então não grava a segunda. {verify: test; evidence: grep -c 'E153' plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs && node --test --test-name-pattern 'E153' plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dado um campo novo entre os dois workflows, quando os testes de divisão e de tamanho rodam, então continuam verdes. {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/split.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs}"
    },
    {
      "id": "AC3",
      "text": "Dadas pendências sobrepostas, quando o relatório final é montado, então as lista com o comando drop-pending pronto (teste nomeado E153 report). {verify: test; evidence: grep -c 'E153 report' plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs && node --test --test-name-pattern 'E153 report' plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    },
    {
      "id": "AC4",
      "text": "Dada a entrega, quando se compara o coordinator.js com a tag da 2.15.2, então não mudou. {verify: test; evidence: node -e \"const o=require('child_process').execFileSync('git',['diff','--name-only','productivity-tools--v2.15.2','--','plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js']).toString();console.log(o?o:'coordinator.js sem mudanca');process.exit(o?1:0)\"}"
    },
    {
      "id": "AC5",
      "text": "Dado o roadmap-release.js depois desta entrega, quando se mede o tamanho em LF, então continua em até 243.000, com a folga de 12.000 pedida (SRC-01). {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs && node -e \"const s=require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js','utf8').split(String.fromCharCode(13)).join('');console.log(s.length);process.exit(s.length>243000?1:0)\"}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Como reconhecer que um item humano repete outro já listado?",
      "decision": "Pelo id: o humanKey devolve id:H<n> quando o item tem o campo id ou o texto começa por H<n>:; sem id, mantém a chave de texto atual. O retorno do filho de spec e plano passa pelo mesmo missingFrom.",
      "basis": "SRC-01 W7 e o risco do card pedem deduplicar só pelo mesmo id; o missingFrom já é chamado com humanKey nos três pontos de entrada (roadmap-release.js:2062, :2475, :2547).",
      "alternative": "Comparar textos por semelhança ou normalização agressiva, que descartaria itens diferentes.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Por onde o id do needsPerson chega ao roadmap-release?",
      "decision": "Campo opcional id no esquema HUMAN, com o mesmo texto no pai e no filho, e o filho copia h.id ao montar o item humano (release-specplan.js:931).",
      "basis": "O split.test.mjs:151 exige HUMAN idêntico nos dois arquivos; o campo também faz o id voltar do log retomado por S_RESUMELOG.",
      "alternative": "Embutir o id no texto (H1: ...) dentro do filho, sem mudar o esquema.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Como o implementador passa a marcar um item que repete um needsPerson?",
      "decision": "Uma frase no prompt do implementador (roadmap-release.js:1778): o item que repete um needsPerson da spec começa pelo id dele (H1: ...).",
      "basis": "A deduplicação por id só funciona se o implementador citar o id; uma frase curta cabe no orçamento de tamanho.",
      "alternative": "Não mudar o prompt e contar só com o hábito do implementador.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "O que conta como pendência sobreposta no relatório e como o comando é escrito?",
      "decision": "Função pura pendingOverlaps: agrupa os itens humanos de todos os entregáveis por texto sem prefixo H<n>:, sem caixa e sem pontuação; cada item além do primeiro recebe node \"<trackerCli>\" drop-pending com a pasta relativa do roadmap, --match dos 80 primeiros caracteres e --deliverable, em ownerReview.pendingOverlaps só quando houver.",
      "basis": "O relatório é commitado em docs/reports/ de um repositório público (W9) e os resume args já omitem o trackerCli (roadmap-release.js:671); o drop-pending recusa --match ambíguo, então o comando nunca descarta o item errado.",
      "alternative": "Comando com o caminho absoluto do trackerCli e da pasta, ou leitura do bloco de pendências do state.md pelo agente do relatório.",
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
      "input": "Item do implementador com texto 'H10: ...' quando só H1 está listado.",
      "expected": "Não é descartado: H10 e H1 são ids diferentes."
    },
    {
      "id": "C2",
      "input": "Item do implementador com 'H1: ...' e um texto diferente do item H1 da spec.",
      "expected": "É descartado, porque o id é o mesmo; nada é descartado por semelhança de texto."
    },
    {
      "id": "C3",
      "input": "Retomada em que o log já trouxe o item H1 e o filho devolve de novo o H1 da spec.",
      "expected": "Uma pendência só."
    },
    {
      "id": "C4",
      "input": "Dois entregáveis com pendências de textos idênticos no relatório.",
      "expected": "O grupo aparece em pendingOverlaps; se o --match casar com mais de um item, o drop-pending recusa por ambiguidade e não descarta nada."
    },
    {
      "id": "C5",
      "input": "Item humano marcado com RAN_MARK.",
      "expected": "Fica fora do agrupamento de sobreposições."
    }
  ]
}
```
