# Plano E150 -- A primeira publicação de um roadmap não exige editar à mão

Spec: `spec.md`, nesta pasta. Três tarefas em sequência: o scaffold passa a gravar o bloco `releases` vazio, o `release` passa a criar o bloco quando falta (e a recusa do `set-status` ganha a dica), e as referências descrevem o comportamento novo. Todos os caminhos são relativos à raiz do repositório. Os números de linha são os da base da branch.

Abreviações usadas na prosa: `PT` = `plugins/productivity-tools`, `planner` = `PT/skills/roadmap-planner`, `tracker` = `PT/skills/roadmap-tracker`.

Gate de testes G1, antes de pedir revisão: `node --test "plugins/**/*.test.mjs" ".claude/hooks/*.test.mjs" "tools/**/*.test.mjs"` (não rodar na WSL e no Windows ao mesmo tempo). Nenhum teste é apagado nem renomeado.

## Tarefas

### Tarefa 1: Scaffold grava sempre o bloco releases e a linha do README

Teste primeiro, em `planner/scripts/scaffold.test.mjs`:

- Novo teste `E150: scaffold writes an empty releases block`: para en e pt (`model.language = 'pt-BR'`), com um modelo sem `releases` (e também com `releases: []`), conferir `state.releases.present` com 0 linhas, a linha "A package is published" / "Um pacote é publicado" no `README.md`, sem o trecho "only if the folder has one" / "só se a pasta tiver um" nessa linha, e 0 erros do checker em memória sobre a pasta gerada (`loadRoadmap` e `checkRoadmap`, já importados em `scaffold.test.mjs:15`).
- Em `scaffold.test.mjs:353` mudar só a asserção: `donot` continua ausente e `releases` passa a estar presente com 0 linhas. Os nomes dos testes (inclusive o de `:356`) não mudam.

Ver falhar. Depois, em `planner/scripts/scaffold.mjs`:

- `renderState`: sai o `if (arr(model.releases).length)` de `:569`; o bloco é sempre emitido com `table(t.cols.releases, rows)`, com `rows` = `[]` quando `model.releases` está ausente ou vazio.
- `renderReadme`: `r.release` entra sempre (`:662` e `:667`; `hasReleases` deixa de existir).
- `TEXT.en.rows.release` (`:435`) e `TEXT.pt.rows.release` (`:464`) perdem "(only if the folder has one)" / "(só se a pasta tiver um)". As linhas `donot` não mudam.

Ver passar. `check-roadmap.mjs` não muda: o bloco vazio já é aceito (`tracker/scripts/check-roadmap.mjs:722` e `:842-855`).

Commit: `feat(roadmap-planner): scaffold grava sempre o bloco releases (E150)`

### Tarefa 2: release cria o bloco que falta e set-status manda rodar release primeiro

Teste primeiro, em `tracker/scripts/roadmap.test.mjs` (auxiliares em `:1679-1683` e `:2679-2686`):

- Como chegar a "E1 já publicado" (casos C1 e C2): numa pasta com git (`makeFolder(t, { git: true })`) e sem bloco `releases`, rodar `set-status E1 released --evidence <f.shas.main>` antes do `release` (`released-no-package` só vale quando o bloco existe). Sem SHA integrado em Evidence o `set-status` recusa com `sha-not-integrated` (`tracker/scripts/roadmap.mjs:1057-1062`; o Evidence de E1 na fixture é só um documento), e uma linha publicada sem SHA daria `integrated-no-sha` no checker (`tracker/scripts/check-roadmap.mjs:864-865`).
- Em `E95 AC4/C4: release recusa sem escrever` (`:2734`), o caso de `:2736-2739` passa a usar essa pasta com E1 já publicado e `--deliverable E2`, com `--sha <f.shas.main>`; os bytes de referência são tirados depois do `set-status`; espera `releases-missing`, a mensagem citando E1, e nenhum byte mudado (caso de borda C1, com os papéis dos ids trocados).
- Novo teste `E150: release creates the missing releases block`: pasta com git e sem bloco; `release` sai com exit 0, `changed` é `['state.md', 'log.md']`, `blockCreated: true` no resultado, o bloco fica no fim de `state.md`, precedido de uma linha em branco, com cabeçalho, separador e a linha do pacote, e `checkerErrors(f)` é 0. Variações: repetir o mesmo comando é no-op, sem `blockCreated` (C5); E1 já publicado com `--deliverable E1` cria o bloco (C2); `state.md` com CRLF não ganha nenhum LF solto (C3); pasta pt (`toPortuguese`) recebe o cabeçalho em português (C3). Nas duas línguas, comparar a linha de cabeçalho criada com a do `state.md` que o scaffold gera: `renderFiles(applyDefaults({ ...full, language }).model)['state.md']`, em que `full` é o JSON de `planner/scripts/fixtures/model-full.json`, `language` é a do modelo no caso en e `'pt-BR'` no caso pt, e `renderFiles` e `applyDefaults` vêm de `planner/scripts/scaffold.mjs` (R2).
- Novo teste `E150: set-status publicado before release names release` (C4): pasta com git e bloco vazio (`releaseFolder`); `set-status E1 released --evidence <f.shas.main>` é recusado com `checker-errors`, exit 1, a mensagem contém `released-no-package` e `run release for E1 first (events/12-package-published.md)`; nada é gravado.

Ver falhar. Depois, em `tracker/scripts/roadmap.mjs`:

- `release` (`:1654-1698`): a ordem passa a ser validações de uso, `sha-unknown`, `deliverable-unknown`, e só então a decisão sobre o bloco ausente (`blockLines(rawText(ctx, 'state'), 'releases')` nulo, hoje em `:1669-1671`).
- Bloco ausente: ler o painel com `readPanel` e as palavras de `vocab.releasedStatuses` (padrão `['released', 'measured']`, como em `:233`) e juntar os ids com algum segmento publicado que não estejam em `--deliverable`. Lista não vazia: `Refusal('releases-missing', ...)` com a mensagem `state.md has no releases block and these deliverables are already released: <ids>; nothing was written. Add the block by hand with one row per released deliverable, citing the evidence (events/12-package-published.md), then run release again`.
- Lista vazia: o bloco é precedido de uma linha em branco, como os outros blocos. São seis `insertAfter` sobre a última linha de `state.md`, nesta ordem no array: linha vazia, `<!-- roadmap:releases -->`, cabeçalho, separador, a linha do pacote, `<!-- /roadmap:releases -->`; se a última linha do arquivo já for vazia, a linha vazia é omitida (R7). `applyEdits` (`PT/lib/roadmap-edit.mjs:46`) herda o fim de linha do arquivo; o `lib` não muda. O log segue como em `:1691-1696` e tudo passa por um único `commitEdits`.
- O cabeçalho vem de uma constante local por `ctx.lang`, igual a `planner/scripts/scaffold.mjs:427` e `:456`.
- A leitura de `ctx.parsed.blocks.state.releases.rows` e o caminho de pacote repetido (`:1680-1689`) só rodam quando o bloco existe. `ctx.result` ganha `blockCreated: true` só quando o bloco foi criado.
- `commitWrites` (`:325-329`): quando algum erro novo tem código `released-no-package`, a mensagem de `checker-errors` ganha uma única dica `; run release for <ids> first (events/12-package-published.md)`, em que `<ids>` são os ids tirados das mensagens desses erros, sem repetição e separados por vírgula e espaço (`run release for E1 first (...)` com um, `run release for E1, E2 first (...)` com dois). O código da recusa e o exit não mudam.

Ver passar.

Commit: `feat(roadmap-tracker): release cria o bloco releases que falta (E150)`

### Tarefa 3: Referências descrevem o bloco sempre presente

Só prosa; o texto novo é em inglês, como o resto das referências. Trocar texto em vez de somar: a carga do evento 1 (que inclui a §6) tem cerca de 2,1 KB de folga sob `TARGET_LF` em `PT/scripts/prose-budget.test.mjs:125`.

- `planner/references/formats.md` §6, só a frase de `:268`: `releases` é gravado vazio pelo scaffold e criado pelo `release` quando falta; `donot` segue opcional. O item de `:313` não muda de regra.
- `planner/references/formats.md` §8: a linha de `:405` perde "(only if the folder has one)"; a frase de `:409` passa a dizer que só a linha "do not do now" cai quando não há bloco `donot` (e a da medição, quando `files.measurements` é `null`).
- Nada mais em `formats.md`: a coluna Command é do E152, em paralelo.
- `planner/references/model.md:68`: `releases[]` continua opcional; sem ele o bloco sai vazio. Manter o tamanho da frase próximo do atual.
- `tracker/references/events/12-package-published.md`: o "Optional block" de `:3` e o passo 2 (`:6`) passam a dizer que `release` cria o bloco quando falta e nenhum outro entregável está publicado (devolve `blockCreated`); quando recusa com `releases-missing` e a lista, o bloco é preenchido à mão, uma linha por entregável já publicado, com a evidência citada (`-` no que não se sabe), como hoje; a linha "package is published" do README continua à mão quando o `release` devolve `blockCreated` ou o bloco foi feito à mão. O passo 3 (`:7`) diz que, com o bloco, `set-status` para publicado antes de `release` é recusado: `release` vem primeiro. Toda menção a `formats.md` mantém o `§`.

Medir as cargas depois das edições (o teste de orçamento imprime a maior) e rodar o G1 antes de pedir revisão.

Commit: `docs(roadmap): bloco releases criado pelo scaffold e pelo release (E150)`

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E150",
  "title": "A primeira publicação de um roadmap não exige editar à mão",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-15-2/",
  "constraints": [
    "Não editar nenhuma pasta docs/plans/roadmap-*.",
    "Não editar coordinator.js nem subir teto de tamanho (DEC-006).",
    "Não mudar check-roadmap.mjs, lib/roadmap-format.mjs nem lib/roadmap-edit.mjs.",
    "Não apagar nem renomear testes existentes; os casos afetados mudam só as asserções.",
    "Em formats.md, editar só a §6 e a §8; não tocar a coluna Command (E152 em paralelo).",
    "Não preencher linhas antigas do bloco releases automaticamente.",
    "Não editar o README.md de uma pasta existente pelo comando release.",
    "Sem bump de versão nem nota de versão nesta branch.",
    "Repositório público: nenhum caminho de pasta pessoal nos arquivos."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "Scaffold grava sempre o bloco releases e a linha do README",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-planner/scripts/scaffold.mjs"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-planner/scripts/scaffold.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "renderFiles(model) -> state.md sempre com o bloco releases"
      ],
      "consumes": [],
      "covers": [
        "AC1"
      ],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": {
        "ambiguity": 0,
        "reasoning": 0,
        "blast": 1,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-planner/scripts/scaffold.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.test.mjs",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 2,
      "title": "release cria o bloco que falta e set-status manda rodar release primeiro",
      "deps": [
        1
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.mjs"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "release sem bloco releases -> cria o bloco e devolve blockCreated: true, ou recusa releases-missing com os ids"
      ],
      "consumes": [
        {
          "task": 1,
          "sig": "renderFiles(model) -> state.md sempre com o bloco releases"
        }
      ],
      "covers": [
        "AC1",
        "C1",
        "C2",
        "C3",
        "C4",
        "C5"
      ],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": {
        "ambiguity": 0,
        "reasoning": 1,
        "blast": 1,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test --test-name-pattern 'E150' plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs plugins/productivity-tools/skills/roadmap-planner/scripts/scaffold.test.mjs",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 3,
      "title": "Referências descrevem o bloco sempre presente",
      "deps": [
        1,
        2
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-planner/references/formats.md",
          "plugins/productivity-tools/skills/roadmap-planner/references/model.md",
          "plugins/productivity-tools/skills/roadmap-tracker/references/events/12-package-published.md"
        ],
        "test": []
      },
      "writes": [],
      "produces": [],
      "consumes": [
        {
          "task": 2,
          "sig": "release sem bloco releases -> cria o bloco e devolve blockCreated: true, ou recusa releases-missing com os ids"
        }
      ],
      "covers": [
        "AC2"
      ],
      "testFirst": {
        "exempt": "conformidade: só referências em prosa; os testes de orçamento e de formato já existem e passam antes e depois"
      },
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": {
        "ambiguity": 0,
        "reasoning": 0,
        "blast": 0,
        "verifiability": 1
      },
      "checks": [
        {
          "cmd": "node --test plugins/productivity-tools/scripts/prose-budget.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-planner/scripts/prose-budget.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.test.mjs plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs",
          "expect": "exit 0"
        }
      ]
    }
  ],
  "evidence": [
    {
      "ac": "AC1",
      "kind": "test",
      "command": "grep -c 'E150' plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs && grep -c 'E150' plugins/productivity-tools/skills/roadmap-planner/scripts/scaffold.test.mjs && node --test --test-name-pattern 'E150' plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs plugins/productivity-tools/skills/roadmap-planner/scripts/scaffold.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/scripts/prose-budget.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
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
      "basis": "Mover o cabeçalho para lib/roadmap-format.mjs exigiria embed.mjs --check nos alvos e mexeria num módulo compartilhado por mais workflows, sem ganho para esta entrega.",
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
    },
    {
      "id": "R5",
      "question": "Em que ordem o release valida quando o bloco falta?",
      "decision": "Validações de uso, sha-unknown, deliverable-unknown e só então a decisão sobre o bloco ausente.",
      "basis": "A spec deixa a ordem ao plano e fixa que o bloco ausente é decidido depois de deliverable-unknown e que sha-unknown continua antes; assim nenhum bloco é montado para um pedido inválido.",
      "alternative": "Manter a conferência do bloco antes de sha-unknown, como hoje.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "A dica de rodar release primeiro é composta dentro de commitWrites ou num auxiliar?",
      "decision": "Dentro de commitWrites, junto da montagem da recusa checker-errors, com os ids tirados das mensagens dos erros released-no-package.",
      "basis": "São poucas linhas com um único ponto de uso, onde os erros novos já estão filtrados.",
      "alternative": "Função auxiliar chamada por commitWrites.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R7",
      "question": "O bloco que o release cria é precedido de uma linha em branco?",
      "decision": "Sim, uma linha em branco antes da abertura do bloco, omitida quando a última linha de state.md já é vazia; com isso são seis inserções em vez das cinco citadas no desenho da spec.",
      "basis": "Mantém o bloco criado com o mesmo espaçamento dos outros blocos de state.md; os critérios de aceite não fixam o número de inserções.",
      "alternative": "Cinco inserções, com o bloco colado à linha anterior.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
