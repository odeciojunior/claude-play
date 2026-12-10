# Plano E153 -- Cada ato humano vira uma pendência só

Três tarefas em sequência, cada uma com o teste que falha antes. Todos os caminhos são relativos à raiz da worktree da entrega. Abreviações:

- RR = `plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js`
- SP = `plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js`
- FT = `plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs`

## Orçamento de tamanho (caracteres LF)

Medido nesta árvore antes de qualquer mudança: RR = 240.304 e SP = 78.907. O limite do AC5 é 243.000 (folga de 2.696). O orçamento desta entrega no RR é de 1.500.

| Tarefa | Orçamento no RR | RR no fim da tarefa, no máximo |
|---|---|---|
| 1 | 20 | 240.324 |
| 2 | 480 | 240.804 |
| 3 | 1.000 | 241.804 |

O SP ganha menos de 50 caracteres (teto de 120.000). Se uma tarefa passar do orçamento, cortar nesta ordem, nunca a lógica: (1) o trecho novo do item (3) do relatório, até restar `, pendingOverlaps commands verbatim (run at the repo root; ambiguous groups cannot be dropped by CLI)`; (2) comentários novos no código (não escrever nenhum). A frase nova das regras comuns já é a forma mínima. O que sobrar de uma tarefa pode ser usado pela seguinte, desde que o total fique em 241.804; 243.000 é limite duro.

Medida (usada nos checks): `node -e` que lê o arquivo, remove os CR e imprime `length`.

## Testes que fixam texto ou esquema e que esta entrega toca

- `split.test.mjs:151`: `const HUMAN = ` tem de ser idêntico no RR e no SP.
- `size.test.mjs:12` e `:27`, `discovery-slices.test.mjs:123`: tetos de tamanho. Nenhum é editado.
- `prompts.test.mjs:341`: fixa o trecho `the workflow asks the person for it when it reaches a plan task or an acceptance-evidence row declared external. Open roadmap blockers`. A frase nova das regras fixas comuns entra antes de `Authorization of an external effect`, nunca dentro desse trecho.
- `tools/measure/checkpoint.test.mjs:299-318`: braços de medição e hash do `plan-fix`; nada em `tools/measure/` é editado.
- `.claude/rules/workflows-and-lib.md`: cópias embutidas só mudam quando `lib/` muda, o que não está previsto.

## Tarefas

### Tarefa 1: O id do needsPerson chega ao roadmap-release

Cobre AC2. Arquivos: RR, SP, FT.

1. Teste primeiro, no fim de FT: `E153: the id of a spec needsPerson item reaches the roadmap-release`. Usar `exec`, `card('E1')`, `specWith({ needsPerson: [np({ id: 'H1', what: 'precisa de credencial' })] })`; conferir que o prompt da chamada `E1:review-log` contém `"id":"H1"`. Conferir também, via `resumedRun` (`flow.test.mjs:2004`), que `opts.schema.properties.humanInputs.items.properties.id` existe na chamada `E1:resume-review-log`. Ver falhar.
2. Em `HUMAN` (`roadmap-release.js:1486` e `release-specplan.js:726`) acrescentar a propriedade opcional `id: STR` logo depois de `blq: STR`, com o mesmo texto nos dois arquivos. `required` continua `['what']`.
3. Em `release-specplan.js:931` o item montado do `needsPerson` passa a levar também `id: h.id || undefined`.
4. Ver passar, rodar `split.test.mjs` e `size.test.mjs`, medir RR (até 240.324) e SP.
5. Commit: `E153 T1: o id do needsPerson chega ao roadmap-release`.

### Tarefa 2: Item com o mesmo id não vira segunda pendência

Cobre AC1 e os casos C1, C2 e C3 da spec. Arquivos: RR, FT.

1. Testes primeiro, no fim de FT. Os dois primeiros e o terceiro falham hoje; os dois últimos já passam hoje e são guardas de regressão (dizer isso num comentário de uma linha em cada um):
   - `E153: an implementer item "H1: ..." does not add a second pending`: spec como na Tarefa 1; `E1:t1:impl` devolve `{ status: 'DONE', summary: 's', checks: [{ command: 'x', output: 'y', exit: 0 }], humanInputs: [{ what: 'H1: same act in other words' }] }` (compor com `both`, `flow.test.mjs:540`). Entre os `promptCommands` do prompt `E1:docs1` (o passo de registro) que casam `add-pending`, exatamente 1 cita `precisa de credencial` ou `same act in other words`.
   - `E153: humanKey joins by id only when the id is a listed one`, sobre `PURE_X.humanKey(h, real)`: com `real = new Set(['H1'])`, `{ id: 'H1', what: 'a' }` e `{ what: '  H1: b' }` dão a mesma chave e `{ what: 'H10: b' }` dá outra; com `real` vazio, `{ what: 'H1: a' }` e `{ what: 'H1: b' }` dão chaves diferentes; um item sem id nem prefixo dá o texto com espaços colapsados e sem a marca `[already authorized and run in this run...`.
   - `E153: a resume that logged H1 under another text does not record it twice`: `resumedRun` com a spec `H1` e `E1:resume-review-log` devolvendo `humanInputs: [{ id: 'H1', what: 'outro texto' }]`; um só `add-pending` entre os dois textos (caso C3).
   - Guarda de regressão, `E153: two implementer items "H1: a" and "H1: b" with no spec H1 are both recorded`: spec sem `needsPerson`; o implementador devolve `[{ what: 'H1: a' }, { what: 'H1: b' }]`; os dois têm o seu `add-pending`.
   - Guarda de regressão, `E153: an exact copy of a spec item without the prefix is still dropped`: o implementador devolve `{ what: 'precisa de credencial' }`; um só `add-pending`.
2. Em `roadmap-release.js:773-777`, separar a chave de texto atual em `function humanText(h)` (mesmo corpo de hoje, com o corte do `RAN_MARK`). `function humanKey(h, real)` toma como id o `h.id` que casa `^H\d+$` ou, sem isso, o prefixo `^\s*(H\d+):` de `what`; devolve `'id:' + id` só quando `real.has(id)`; senão devolve `humanText(h)`. Um prefixo que não corresponde a nenhum item listado não junta nada: esses itens seguem pela chave de texto.
3. Junto de `missingFrom` (`:782`, que não muda), criar `function missingHuman(list, items)`: `real` é o conjunto dos campos `id` que casam `^H\d+$` entre os itens de `list` (os `needsPerson` reais da spec; nunca o prefixo de texto, nunca o lote que está chegando); devolve `missingFrom(list, missingFrom(list, items, humanText), h => humanKey(h, real))`: descarta o texto idêntico (comportamento atual) e o item cujo id ou prefixo é um id real já listado.
4. Usar `missingHuman(human, ...)` nos três pontos que hoje chamam `missingFrom(human, ..., humanKey)` (`:2062` log retomado, `:2475` tarefa externa, `:2547` implementador) e em `:2374`, onde `human.push(...sp.human)` passa a ser `human.push(...missingHuman(human, sp.human))`. Em `:2374` a lista `human` ainda está vazia, então a chamada só remove repetições dentro do próprio lote do filho; o caso C3 é resolvido depois, na restauração do log (`restoreFromLog`, chamada em `:2442`), quando os itens da spec com `id` já estão na lista.
5. Em `roadmap-release.js:1778`, que é parte das regras fixas comuns (`COMMON_BASE`) recebidas por todo agent, não um prompt só do implementador, trocar `report it in humanInputs.` por `report it in humanInputs; start one that repeats a spec needsPerson item with its id (H1: ...).`
6. Ver passar, rodar `prompts.test.mjs` e o FT inteiro, medir RR (até 240.804).
7. Commit: `E153 T2: item humano com o mesmo id não vira segunda pendência`.

### Tarefa 3: Relatório final lista pendências sobrepostas com drop-pending pronto

Cobre AC3, AC4, AC5 e os casos C4 e C5. Arquivos: RR, FT.

1. Testes primeiro, no fim de FT:
   - `E153 report: overlapping pending items are listed with a ready drop-pending command`: `cards: [card('E1'), card('E2')]`; `E1:t1:impl` devolve `humanInputs: [{ what: 'Rotate the API key.' }]` e `E2:t1:impl` devolve `[{ what: 'H2: rotate the api key' }]`. Ler o JSON da linha `Owner review: ` do prompt `report`: um grupo, `keep.id` = `E1`, `drop[0].id` = `E2`, e `drop[0].command` começa por `node "<trackerCli>" drop-pending ` e contém `--match 'H2: rotate the api key'`, `--deliverable E2` e `--json`; o grupo não tem `ambiguous`; o JSON de `pendingOverlaps` não contém `TOOL_PATH` nem caminho que comece por `/`; o prompt `report` contém `from the repository root` e `cannot be dropped through the CLI`. `r.ownerReview.pendingOverlaps` é igual ao do prompt.
   - `E153 report: different items form no group`, sobre `PURE_X.pendingOverlaps`: textos diferentes dão `[]`; itens com a marca `RAN_MARK` ficam fora; um texto com mais de 80 caracteres gera `--match` só com os 80 primeiros; dois entregáveis com texto idêntico dão um grupo com `ambiguous: true` (caso C4), e o mesmo vale quando o `--match` do item a descartar é um trecho do texto mantido; e, numa execução com um só item humano, `r.ownerReview` não tem a chave `pendingOverlaps`.
2. Dentro do bloco `// <pure>` do RR, declarar com `function` no topo `pendingOverlaps(results, rm)`: percorre `r.human` de cada resultado, pula os itens cujo `what` contém `'[' + RAN_MARK + ':'`, calcula a chave solta (`what` sem o prefixo `H<n>:`, em minúsculas, cada sequência que não é letra nem dígito, com `\p{L}` e `\p{N}`, reduzida a um espaço, `trim`; chave vazia é ignorada) e agrupa entre todos os entregáveis na ordem de chegada. Cada grupo com dois ou mais itens vira `{ keep: { id, text }, drop: [{ id, text, command }] }`, em que `id` é o do entregável, `text` é `collapseWs(what)` e `command` é `cliCmd('<trackerCli>', 'drop-pending', rm, ['--match ' + shq(text.slice(0, 80).trim()), '--deliverable ' + shq(id)])` (`cliCmd` em `:819`, `shq` em `:204`). O grupo ganha `ambiguous: true` quando o texto do `--match` de algum item de `drop` está contido em `keep.text`: o `drop-pending` procura o `--match` em todas as pendências do roadmap (o `--deliverable` só rotula a linha do log) e recusaria por ambiguidade.
3. No bloco do relatório (`roadmap-release.js:2946-2950`), calcular `pendingOverlaps(recSafe(RESULTS.map(r => ({ id: r.id, human: r.human }))), RM)` e acrescentar `pendingOverlaps` ao `ownerReview` só quando a lista não for vazia. O `recSafe` (`:1694`) roda antes do corte em 80, para o `--match` bater com o texto gravado no `state.md`. `RM` é a pasta relativa. O resultado padrão (`:1377`) não muda.
4. No item (3) do conteúdo do relatório (`:2997`), acrescentar, depois do trecho de `criteriaOpen`, em inglês e curto: as pendências de `pendingOverlaps`, quando houver, cada uma com o comando copiado literalmente; os comandos rodam a partir da raiz do repositório (`run from the repository root`); um grupo com `ambiguous: true` não pode ser descartado pela CLI (`cannot be dropped through the CLI`).
5. Ver passar; medir RR (até 241.804); rodar o gate G1 inteiro; conferir que `coordinator.js` e a pasta do roadmap não mudaram desde `git merge-base release/pos-2.15.2 HEAD`.
6. Commit: `E153 T3: relatório lista pendências sobrepostas com drop-pending pronto`.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E153",
  "title": "Cada ato humano vira uma pendência só",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-15-2/",
  "constraints": [
    "Trabalhar só dentro da worktree da entrega.",
    "Não editar a pasta docs/plans/roadmap-pos-2-15-2/.",
    "Não mudar plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js.",
    "Nenhum teto de tamanho sobe; roadmap-release.js termina em até 243.000 caracteres LF (orçamento: 241.804).",
    "const HUMAN fica com o mesmo texto em roadmap-release.js e release-specplan.js.",
    "Não mexer no braço plan-fix nem em tools/measure/.",
    "Nenhum caminho absoluto no que vai para registro commitado.",
    "Comparação de arquivos com a base usa git merge-base release/pos-2.15.2 HEAD, nunca main (o comando do AC4 é o da spec, contra a tag)."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "O id do needsPerson chega ao roadmap-release",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js",
          "plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "HUMAN.items.properties.id (string opcional)",
        "item humano do filho: { id, blq, what, workaround, blocking }"
      ],
      "consumes": [],
      "covers": [
        "AC2"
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
          "cmd": "node --test --test-name-pattern 'E153' plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/split.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node -e \"const s=require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js','utf8').split(String.fromCharCode(13)).join('');console.log(s.length);process.exit(s.length>240324?1:0)\"",
          "expect": "exit 0; acima disso, só se o total das três tarefas ainda couber em 241804"
        }
      ]
    },
    {
      "n": 2,
      "title": "Item com o mesmo id não vira segunda pendência",
      "deps": [
        1
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "humanText(h) -> string",
        "humanKey(h, real: Set<id>) -> 'id:H<n>' | humanText(h)",
        "missingHuman(list, items) -> items novos"
      ],
      "consumes": [
        {
          "task": 1,
          "sig": "item humano do filho: { id, blq, what, workaround, blocking }"
        }
      ],
      "covers": [
        "AC1",
        "C1",
        "C2",
        "C3"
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
          "cmd": "grep -c 'E153' plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs && node --test --test-name-pattern 'E153' plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/split.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node -e \"const s=require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js','utf8').split(String.fromCharCode(13)).join('');console.log(s.length);process.exit(s.length>240804?1:0)\"",
          "expect": "exit 0; acima disso, só se o total das três tarefas ainda couber em 241804"
        }
      ]
    },
    {
      "n": 3,
      "title": "Relatório final lista pendências sobrepostas com drop-pending pronto",
      "deps": [
        2
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "pendingOverlaps(results, rm) -> [{ keep: { id, text }, drop: [{ id, text, command }], ambiguous?: true }]",
        "ownerReview.pendingOverlaps (só quando não vazia)"
      ],
      "consumes": [
        {
          "task": 2,
          "sig": "missingHuman(list, items) -> items novos"
        }
      ],
      "covers": [
        "AC3",
        "AC4",
        "AC5",
        "C4",
        "C5"
      ],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": {
        "ambiguity": 1,
        "reasoning": 1,
        "blast": 1,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "grep -c 'E153 report' plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs && node --test --test-name-pattern 'E153 report' plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node -e \"const s=require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js','utf8').split(String.fromCharCode(13)).join('');console.log(s.length);process.exit(s.length>241804?1:0)\"",
          "expect": "exit 0; entre 241805 e 243000, cortar o texto na ordem da seção de orçamento antes de aceitar"
        },
        {
          "cmd": "node --test \"plugins/**/*.test.mjs\" \".claude/hooks/*.test.mjs\" \"tools/**/*.test.mjs\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node -e \"const cp=require('child_process');const git=a=>cp.execFileSync('git',a).toString().trim();const base=git(['merge-base','release/pos-2.15.2','HEAD']);const o=git(['diff','--name-only',base,'--','plugins/productivity-tools/skills/plan-coordinator','docs/plans/roadmap-pos-2-15-2','tools/measure']);console.log(o?o:'arquivos protegidos sem mudanca');process.exit(o?1:0)\"",
          "expect": "exit 0"
        }
      ]
    }
  ],
  "evidence": [
    {
      "ac": "AC1",
      "kind": "test",
      "command": "grep -c 'E153' plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs && node --test --test-name-pattern 'E153' plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/split.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC3",
      "kind": "test",
      "command": "grep -c 'E153 report' plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs && node --test --test-name-pattern 'E153 report' plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC4",
      "kind": "test",
      "command": "node -e \"const o=require('child_process').execFileSync('git',['diff','--name-only','productivity-tools--v2.15.2','--','plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js']).toString();console.log(o?o:'coordinator.js sem mudanca');process.exit(o?1:0)\"",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC5",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs && node -e \"const s=require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js','utf8').split(String.fromCharCode(13)).join('');console.log(s.length);process.exit(s.length>243000?1:0)\"",
      "external": false,
      "externalDedupe": null,
      "blq": null
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Com o item da spec passando a ter chave por id, como evitar que uma cópia de texto idêntico sem o prefixo H<n>: volte a virar segunda pendência?",
      "decision": "Função missingHuman: aplica missingFrom pela chave de texto atual (humanText) e depois pela humanKey com os ids reais da lista; os quatro pontos de entrada dos itens humanos a usam. O missingFrom não muda.",
      "basis": "Hoje o texto idêntico é descartado (roadmap-release.js:773-785); com a chave id:H1 no item da spec, só a humanKey deixaria a cópia passar.",
      "alternative": "Chamar missingFrom só com humanKey, como no texto da spec, e aceitar a duplicata de texto idêntico.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Quando um id, no campo ou no prefixo do texto, descarta um item?",
      "decision": "Só quando o id, no formato H<n>, é o campo id de um item já na lista (um needsPerson real). Itens que só têm o prefixo no texto, sem esse item, comparam pela chave de texto.",
      "basis": "O AC1 fala em id de item humano já listado; sem essa condição, dois itens do implementador H1: need API key e H1: need DNS record virariam um e o segundo se perderia em silêncio. Restringe o R1 da spec.",
      "alternative": "Dar a chave id:H<n> a todo texto que comece por H<n>:.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Como o comando drop-pending nomeia o trackerCli no relatório commitado, e sobre qual texto é calculado o --match?",
      "decision": "O comando usa o marcador literal <trackerCli> (montado com cliCmd) e a pasta relativa do roadmap; os textos passam por recSafe antes do corte em 80 caracteres.",
      "basis": "A spec proíbe caminho absoluto no relatório; o state.md recebe o texto já passado por recSafe (roadmap-release.js:2178), então o --match precisa partir do mesmo texto.",
      "alternative": "Escrever o caminho real do trackerCli.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "As maintainer-notes.md e a regra de workflows são atualizadas com o campo novo e o tamanho medido?",
      "decision": "Não: a entrega fica nos três arquivos do escopo da spec.",
      "basis": "O escopo da spec lista só RR, SP e flow.test.mjs; o docs.test.mjs só exige que o tamanho citado na regra fique abaixo do teto.",
      "alternative": "Acrescentar uma quarta edição em maintainer-notes.md com ownerReview.pendingOverlaps.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "O que o relatório faz quando o drop-pending recusaria o comando por ambiguidade?",
      "decision": "O grupo leva ambiguous: true quando o texto do --match de um item a descartar está contido no texto mantido; o relatório diz que esse grupo não pode ser descartado pela CLI e que os comandos rodam a partir da raiz do repositório.",
      "basis": "O drop-pending procura o --match em todas as pendências do roadmap e o --deliverable só rotula a linha do log (roadmap.mjs:1592-1611); textos idênticos são sempre recusados.",
      "alternative": "Listar o comando sem aviso e deixar a CLI recusar.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
