# Spec E161 -- Blocos embutidos do coordinator.js sem linhas de comentário

## Intenção

O `coordinator.js` do plan-coordinator mede 90.392 caracteres LF nesta base, contra o orçamento de 95.000 que DEC-002 mantém (e o teto de 120.000 que também não sobe). A fase B (E162 a E164) precisa de folga para crescer sem subir orçamento. Quase 5.000 desses caracteres são linhas inteiras de comentário copiadas dos três módulos de `lib/` embutidos. Esta entrega dá ao `embed.mjs` um atributo opcional `comments="strip"` que retira essas linhas na cópia, aplica o atributo só aos três marcadores do `coordinator.js` e atualiza os números da regra (REQ-004, REQ-005; fonte: `docs/plans/2026-12-10-plano-melhorias-coordenador.md`, seção E161, achado 7, decisão 8b (i)).

## Escopo

Dentro:

- `plugins/productivity-tools/scripts/embed.mjs`: atributo opcional `comments="strip"` no marcador `// <embed ...>`, com a guarda de template literal.
- `plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js`: o atributo nos três marcadores e o arquivo regenerado pelo `embed.mjs`.
- `plugins/productivity-tools/skills/plan-coordinator/workflow/size.test.mjs`: testes nomeados `E161`.
- `.claude/rules/workflows-and-lib.md`: o tamanho medido do `coordinator.js` e a folga, e uma frase sobre o atributo.

Fora:

- Os outros 4 alvos do `embed.mjs` (`check-roadmap.mjs`, `roadmap-release.js`, `release-specplan.js`, `workflow-copy.js`): não recebem o atributo e não mudam um byte.
- Os módulos de `lib/`: os comentários continuam na fonte; só a cópia embutida os perde.
- O orçamento de 95.000 (`plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs:887-890`) e o teto de 120.000 (`size.test.mjs:14`): não mudam (DEC-002).
- A pasta do roadmap e o arquivo de estratégia: a branch de entrega não os edita.
- Versões de plugin: não mudam.

Não fazer:

- Não retirar comentários de bloco (`/* ... */`) nem comentários no fim de uma linha de código; só linhas que são só comentário (`^\s*//`).
- Não mudar a linha de aviso `// Gerado de <src> por plugins/productivity-tools/scripts/embed.mjs; não editar aqui.` (`embed.mjs:46`): ela conta no tamanho e a margem do AC2 é pequena.
- Não tocar o `progress.mjs` do plan-coordinator: a entrega E159, em paralelo, muda esse arquivo.

## Design

**AC1 (atributo, guarda e comportamento igual ao de lib/).** Em `embedText` (`plugins/productivity-tools/scripts/embed.mjs:25-50`), ler um terceiro atributo com o `attr` que já existe (`embed.mjs:20-23`): `const com = attr(open.groups.attrs, 'comments')`. Valores aceitos: ausente (`null`) ou `"strip"`; qualquer outro valor lança `${src}: comments deve ser "strip"`, como já faz o `exports` (`embed.mjs:37`) (R1). Quando `com === 'strip'`, depois da conferência de pureza (`embed.mjs:42-43`) e antes da retirada de `export ` (`embed.mjs:45`), o corpo passa por uma função nova `stripCommentLines(body, src)`, exportada para os testes. Ela percorre o corpo uma vez com um leitor léxico mínimo que conhece aspas simples e duplas, template literals com `${...}` aninhados (pilha de profundidade de chaves), comentários de bloco e de linha (R2). Para cada linha que casa `^\s*\/\/`: se o leitor está em código no início da linha, a linha some inteira (com o seu `\n`); se está dentro de um template literal aberto, lança `${src}: linha <n> parece comentário mas está dentro de um template literal` e nada é gravado, porque `embedFile` (`embed.mjs:52-59`) só grava depois que `embedText` volta, e `main` (`embed.mjs:77-79`) devolve 2. Linhas dentro de comentário de bloco não são retiradas. Linhas de código com comentário no fim ficam iguais. Sem o atributo, o caminho atual não muda, e a saída é byte a byte a de hoje. No `coordinator.js`, as linhas 18, 777 e 1068 (`// <embed src="../../../lib/progress-state.mjs" exports="strip">`, `plan-digest.mjs` e `external-auth.mjs`) ganham ` comments="strip"` depois de `exports="strip"`, e o arquivo é regenerado com `node plugins/productivity-tools/scripts/embed.mjs plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js`. A regex de abertura (`embed.mjs:6`) já aceita atributos a mais, e a do teste de orçamento de cópia (`plugins/productivity-tools/scripts/copy-budget.test.mjs:231`) também. Em `size.test.mjs` entram, com `embedText` importado ao lado de `embedFile` (`size.test.mjs:7`), os testes `E161: comments="strip" drops whole-line comments and keeps code and trailing comments`, `E161: a comment-looking line inside a template literal is an error` (com uma fonte cujo template literal tem várias linhas e uma delas começa com `//`; o teste confere também que um `// ` com crase só dentro de um comentário, como em `lib/plan-digest.mjs:4` e `lib/progress-state.mjs:743`, não abre template), `E161: without the attribute the embed is byte for byte the source` e `E161: only the three coordinator markers carry comments="strip"` (lê o `coordinator.js` e conta três marcadores com o atributo). O teste já existente `embedded functions behave like the ones in lib/` (`size.test.mjs:28-48`) cobre o comportamento depois da retirada, e `embedded blocks are not stale` (`size.test.mjs:24-26`) prova que a cópia gravada é a que o `embed.mjs` gera.

**AC2 (tamanho em LF até 85.500).** Medido nesta base: as três fontes têm 57 linhas que são só comentário dentro dos blocos (28 em `lib/progress-state.mjs`, 27 em `lib/plan-digest.mjs`, 2 em `lib/external-auth.mjs`), 5.012 caracteres com as quebras de linha; o `coordinator.js` passa de 90.392 para cerca de 85.380, abaixo de 85.500 com margem de cerca de 120 caracteres (a fonte estimava cerca de 85.100). Nenhuma das três fontes tem comentário de bloco nem linha começada por `//` dentro de template literal hoje (os template literais de `lib/plan-digest.mjs:121-282` e `lib/external-auth.mjs:7-31` são de uma linha), então a guarda não dispara na regeneração. Por causa da margem pequena, a entrega não acrescenta texto ao `coordinator.js` além dos três atributos (36 caracteres).

**AC3 (os outros 4 alvos sem stale e o orçamento de cópia verde).** Os outros 4 alvos não têm o atributo, então passam pelo caminho atual de `embedText` sem mudança e o `--check` dos 5 alvos sai 0 sem `stale`. O `coordinator.js` regenerado também sai sem `stale`, porque é a saída do próprio `embed.mjs`. O teste de orçamento de cópia (`copy-budget.test.mjs:225-233`) só tira o bloco de `plan-digest.mjs` pelo marcador e aceita o atributo novo. O teste `AC5: embedded parser copy is current` do `check-roadmap.test.mjs` (alvo `check-roadmap.mjs`, `exports="keep"`, sem o atributo) continua igual.

**Regra.** Em `.claude/rules/workflows-and-lib.md:14`, trocar "it is at about `90,392` (about `4,600` chars of headroom, measured 2026-12-06)" pelo número medido depois da regeneração, com a data da medição e a folga contra 95.000 (cerca de 9.600). Os números de 95.000 e 120.000 ficam. No item "Embed sync" (`workflows-and-lib.md:11-12`), uma frase: o atributo opcional `comments="strip"` retira as linhas que são só comentário da cópia e recusa uma linha assim dentro de template literal; só os três marcadores do `coordinator.js` o usam.

## Deixado para o plano

- A divisão em tarefas (sugestão da fonte: uma tarefa T1, revisão T2) e a ordem teste primeiro.
- O formato exato da mensagem de erro da guarda, desde que nomeie a fonte e a linha.
- A data e o número exatos escritos na regra, tirados da medição depois da regeneração.
- Portões da definição de pronto: G1 (testes), G2, G4, G6, G5 e G9; G7 e G8 não rodam sem o dono em pessoa (DEC-006).

```json data
{
  "schema": "spec/1",
  "id": "E161",
  "title": "Blocos embutidos do coordinator.js sem linhas de comentário",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dado o atributo comments=\"strip\", quando o teste de tamanho roda, então retira só linhas inteiras de comentário, recusa linha dentro de template literal e as funções embutidas se comportam como as de lib/. {verify: test; evidence: grep -c 'E161' plugins/productivity-tools/skills/plan-coordinator/workflow/size.test.mjs && node --test plugins/productivity-tools/skills/plan-coordinator/workflow/size.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dado o coordinator.js regenerado, quando se mede o tamanho em LF, então fica em até 85.500 (SRC-01). {verify: test; evidence: node -e \"const s=require('fs').readFileSync('plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js','utf8').replace(/\\r\\n/g,'\\n').length;console.log('coordinator.js LF:',s);process.exit(s<=85500?0:1)\"}"
    },
    {
      "id": "AC3",
      "text": "Dados os outros 4 alvos, quando o embed --check e o teste de orçamento de cópia rodam, então continuam verdes sem stale (regressão, verde hoje). {verify: test; evidence: node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js && node --test plugins/productivity-tools/scripts/copy-budget.test.mjs}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Que valores o atributo comments aceita?",
      "decision": "Ausente ou \"strip\"; qualquer outro valor é erro que nomeia a fonte, sem gravar, como já acontece com exports.",
      "basis": "Mantém o padrão de validação de exports em embed.mjs:37 e evita que um erro de digitação deixe os comentários passarem em silêncio.",
      "alternative": "Ignorar valores desconhecidos e tratar como ausente.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Como saber se uma linha começada por // está dentro de um template literal?",
      "decision": "Um leitor léxico mínimo, sem dependências, que percorre o corpo uma vez e acompanha aspas simples e duplas, template literals com ${} aninhados e comentários de bloco e de linha; literais de regex não são interpretados.",
      "basis": "lib/ e scripts não têm dependências; contar crases por linha erra com crases dentro de comentários (lib/plan-digest.mjs:4, lib/progress-state.mjs:743). As regex das três fontes não têm crase nem aspas, e o teste que compara as funções embutidas com as de lib/ pega uma retirada errada.",
      "alternative": "Usar um parser JavaScript completo (acorn ou similar) ou contar crases linha a linha.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Em que ponto do embedText a retirada acontece e o que fica de fora?",
      "decision": "Depois da conferência de pureza e antes da retirada de export; só linhas ^\\s*//, nunca comentários de bloco, comentários no fim de linha nem a linha de aviso gerada.",
      "basis": "A conferência de pureza já ignora comentários, então a ordem não muda o resultado dela; a fonte define o alvo como linhas ^\\s*// e as três fontes não têm comentário de bloco.",
      "alternative": "Retirar também comentários de bloco e de fim de linha.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Como provar que só os três marcadores do coordinator.js usam o atributo?",
      "decision": "Um teste E161 em size.test.mjs conta três marcadores com comments=\"strip\" no coordinator.js; o --check dos 5 alvos do AC3 prova que os outros 4 não mudam.",
      "basis": "O risco do card é o embed.mjs servir 5 alvos; o teste fixa a aplicação e o --check fixa os bytes.",
      "alternative": "Confiar só no --check dos 5 alvos.",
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
      "input": "Fonte com template literal de várias linhas em que uma linha começa com //.",
      "expected": "embedText lança erro com o nome da fonte e a linha; embedFile não grava e a CLI sai 2."
    },
    {
      "id": "C2",
      "input": "Comentário de linha que contém uma crase, como `<` em lib/plan-digest.mjs:4.",
      "expected": "A linha é retirada e o leitor não entra em template literal."
    },
    {
      "id": "C3",
      "input": "Linha de código com comentário no fim.",
      "expected": "A linha fica igual na cópia."
    },
    {
      "id": "C4",
      "input": "Marcador com comments=\"keep\" ou outro valor.",
      "expected": "Erro que nomeia a fonte, sem gravar."
    },
    {
      "id": "C5",
      "input": "Alvo com CRLF no disco.",
      "expected": "embedFile continua gravando com CRLF, como em embed.mjs:57."
    }
  ]
}
```
