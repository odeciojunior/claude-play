# Spec E154 -- A descoberta de merges ignora merges de antes do roadmap

## Intenção

A descoberta do `roadmap-release` marca um card como integrado quando acha, na história first-parent do alvo, um commit com assunto `merge: <id> in <alvo>` (`mergeOf`, `plugins/productivity-tools/skills/roadmap-release/scripts/preflight.mjs:727-737`). Como os ids recomeçam a cada roadmap e o alvo pode ser reutilizado (por exemplo `main`), um merge de um roadmap antigo com o mesmo id e o mesmo alvo dá `mergeFound: true` e `onTarget: true` falsos (REQ-023; W6 de `docs/plans/2026-12-07-plano-correcoes-falhas-de-sessao.md`). Esta entrega limita a busca aos commits a partir do commit que trouxe a pasta do roadmap para o alvo; sem esse commit, mantém o comportamento atual e avisa.

## Escopo

Dentro:

- Em `plugins/productivity-tools/skills/roadmap-release/scripts/preflight.mjs`: uma função exportada que acha o commit de início do roadmap no alvo, o corte da lista de `mergeOf` nesse commit, a menção ao merge ignorado em `onTargetEvidence` e o aviso de `runPreflight` quando o commit não existe.
- Em `plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs`: testes nomeados `E154 ...`.

Fora:

- `roadmap-release.js`, `release-specplan.js` e `coordinator.js` não mudam; nenhum teto de tamanho sobe (DEC-006).
- O caminho de `onTarget` pela célula de status do painel (`preflight.mjs:799-800`) não muda: ele continua valendo para um card cujo merge ficou antes da pasta.
- A pasta do roadmap (`docs/plans/roadmap-pos-2-15-2/`) não é editada nesta branch.

O que não fazer: não usar a sintaxe de intervalo `<commit>..<ref>` (ver R1); não ler a data do commit; não mexer no texto de nenhum prompt do workflow; não acrescentar campo novo ao topo dos dados da descoberta.

## Desenho

**Início do roadmap no alvo.** Uma função nova `roadmapStartOf(root, ref, rel)` roda `git log --first-parent --follow --diff-filter=A --format=%H <ref> -- <rel>/roadmap.config.json` (com `gitTry`, `preflight.mjs:678-680`) e devolve o SHA da última linha (a mais antiga), ou `''` quando não há linha, quando o `git log` falha ou quando o repositório é raso (`git rev-parse --is-shallow-repository` dá `true`). Numa sonda descartável feita para esta spec, essa combinação de opções achou o commit first-parent que trouxe a pasta de uma branch lateral (o merge) e seguiu a pasta renomeada até a criação original; sem `--follow` ela parava no commit da renomeação. `rel` é o mesmo caminho relativo da pasta que `discoverRoadmap` já calcula (`preflight.mjs:753`).

**AC1: merge anterior à pasta não conta.** `mergeOf` (`preflight.mjs:727`) ganha o parâmetro `since` (o SHA acima). Com `since` não vazio, a lista `lines` lida em `preflight.mjs:728-729` é cortada logo depois da posição de `since` (o próprio commit de início fica dentro, os mais antigos saem); a busca do assunto e a do `Revert` (`preflight.mjs:731-734`) passam a olhar só a lista cortada. Quando o assunto existia só na parte cortada, `mergeOf` devolve `{ found: false, reverted: false, sha: '', ignored: <sha do merge antigo> }`, e `discoverRoadmap` acrescenta ao `why` do card (`preflight.mjs:801`, e aos ramos de `:795-800` quando não dão `onTarget`) o trecho `; merge commit <sha> is older than the roadmap folder and does not count`. `discoverRoadmap` chama `roadmapStartOf(root, gitRef, rel)` uma vez antes do `map` dos cards (`preflight.mjs:784`) e passa o resultado a cada `mergeOf` (`preflight.mjs:789`). O teste `E154: a merge subject from before the roadmap folder existed is not this card's merge` monta um repositório com `merge: E1 in rel` commitado antes do commit que cria a pasta (como `discRepo`, `preflight.test.mjs:1060-1069`, mas com o merge antes) e confere `mergeFound: false`, `onTarget: false` e a menção ao SHA em `onTargetEvidence`; depois acrescenta um `merge: E1 in rel` novo e confere `mergeFound: true` com o SHA do novo. Outros testes com o prefixo `E154` cobrem a pasta trazida por merge de branch lateral, a pasta renomeada (o início é o da criação original, então um merge entre a criação e a renomeação conta) e o card que continua `onTarget` pela célula de status integrada com `mergeCommit` ancestral do alvo.

**Peça 2: sem commit de início, comportamento atual com aviso.** Com `since` vazio, `mergeOf` lê a lista inteira, como hoje. O aviso nasce em `runPreflight` (`preflight.mjs:1064`), que é o que o skill roda com `--ref <alvo>` e cujos `warnings` vão para o relatório (`plugins/productivity-tools/skills/roadmap-release/SKILL.md:26`): logo depois da leitura dos textos (`preflight.mjs:1113`), quando `ref` foi dado e existe (`refExists`, `preflight.mjs:681`) e `roadmapStartOf` dá `''`, entra o aviso `merge discovery is not limited to this roadmap: no first-parent commit of <ref> adds <rel>/roadmap.config.json (folder not committed there, or shallow clone), so a merge: <id> in <ref> of an older roadmap with the same id counts`. Sem `ref`, ou com `ref` inexistente, nada muda nos avisos, o que preserva os testes que conferem a lista exata de avisos (por exemplo `preflight.test.mjs:485`). Teste `E154 no start: ...` com a pasta só na árvore de trabalho e `rel` existente: o merge antigo continua contando e o aviso aparece uma vez.

**AC2: os casos existentes continuam verdes.** Os testes de descoberta atuais criam a pasta no primeiro commit (`discRepo`, `preflight.test.mjs:1060-1069`) e fazem os merges depois, inclusive o do E142 (`preflight.test.mjs:1137-1153`) e o do E10 (`preflight.test.mjs:1118-1135`), então o corte não os afeta. `repoWithRoadmap` (`preflight.test.mjs:271-288`) commita a pasta antes de criar `rel`, então `runPreflight` com `ref: 'rel'` acha o início e não ganha aviso novo. Os testes que rodam `runPreflight` sem `ref` (`rmRepo`, `preflight.test.mjs:739-749`, com a pasta não commitada) não entram na condição do aviso. O critério é medido rodando `preflight.test.mjs` inteiro.

## Deixado para o plano

- A ordem dos testes que falham primeiro e o nome exato de cada caso `E154 ...` além do nome fixado pelo AC1.
- Se o corte da lista é feito por índice ou por filtro, desde que a semântica acima valha (commit de início incluso, mais antigos fora).
- Conferir, antes de commitar, os testes de fatias da descoberta (`preflight.test.mjs:1349-1381`) e os do E126 (`preflight.test.mjs:2980-3023`), que comparam dados inteiros da descoberta, rodando o arquivo de teste completo.

```json data
{
  "schema": "spec/1",
  "id": "E154",
  "title": "A descoberta de merges ignora merges de antes do roadmap",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dado um merge com o mesmo id anterior à criação da pasta do roadmap, quando o preflight descobre os merges, então não o conta para o card. {verify: test; evidence: grep -c 'E154' plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs && node --test --test-name-pattern 'E154' plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dados os casos que já existem, quando o teste do preflight roda inteiro, então continua verde. {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Como limitar a história: intervalo <commit>..<ref> ou corte da lista first-parent na posição do commit de início?",
      "decision": "Corte da lista first-parent já lida por mergeOf, na posição do commit first-parent que trouxe roadmap.config.json (git log --first-parent --follow --diff-filter=A), com esse commit incluso.",
      "basis": "Com a pasta trazida por merge de branch lateral, o intervalo <commit da branch lateral>..<ref> ainda incluiria merges antigos que não são ancestrais desse commit; o corte na lista first-parent exclui tudo o que o alvo tinha antes de receber a pasta, e a sonda feita para esta spec mostrou que --follow acha a criação original de uma pasta renomeada.",
      "alternative": "git log --first-parent <commit que adicionou>..<ref>, como escrito na fonte.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Onde nasce o aviso de que o commit de início não existe?",
      "decision": "Em runPreflight, só quando --ref foi dado e existe; a descoberta não ganha campo novo de topo, e o card com merge ignorado diz isso em onTargetEvidence.",
      "basis": "Os warnings de runPreflight já vão para o relatório pelo skill (SKILL.md, passo 2) e discoverRoadmap não devolve os seus; limitar a --ref existente evita aviso novo nos testes que conferem a lista exata de avisos sem ref.",
      "alternative": "Acrescentar um campo warnings aos dados da descoberta e mostrá-lo pelo workflow.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Num clone raso, o commit enxertado que mostra a pasta como adicionada serve de início?",
      "decision": "Não: com git rev-parse --is-shallow-repository true, não há início, a história visível conta inteira e o aviso sai.",
      "basis": "A fonte trata clone raso como 'sem esse commit'; o commit enxertado aparece como adição sem ter criado a pasta.",
      "alternative": "Usar o commit enxertado como início.",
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
      "input": "merge: E1 in rel commitado antes do commit que cria a pasta do roadmap, e nenhum outro.",
      "expected": "mergeFound false, onTarget false, onTargetEvidence cita o SHA do merge antigo."
    },
    {
      "id": "C2",
      "input": "Pasta criada numa branch lateral e trazida ao alvo por merge; merge: E1 in rel antigo antes desse merge na linha first-parent.",
      "expected": "O merge antigo não conta; um merge: E1 in rel depois do merge da pasta conta."
    },
    {
      "id": "C3",
      "input": "Pasta renomeada depois de criada, com merge: E1 in rel entre a criação e a renomeação.",
      "expected": "O merge conta: o início é a criação original, seguida por --follow."
    },
    {
      "id": "C4",
      "input": "Pasta só na árvore de trabalho (não commitada no alvo) e merge antigo no alvo.",
      "expected": "Comportamento atual (o merge conta) e um aviso em runPreflight com --ref."
    },
    {
      "id": "C5",
      "input": "Card com merge antes da pasta e célula de status integrada cujo mergeCommit é ancestral do alvo.",
      "expected": "onTarget true pelo caminho do painel, mergeFound false."
    }
  ]
}
```
