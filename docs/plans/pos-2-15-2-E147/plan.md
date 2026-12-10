# Plano E147 -- As ferramentas dos autores aceitam a forma que os autores escrevem

Três fatias, uma por critério de aceite da spec (`docs/plans/pos-2-15-2-E147/spec.md`), cada uma com o teste antes. As tarefas 1 e 2 são independentes; a 3 vem depois porque mexe nos mesmos arquivos das duas. Os números de linha citados foram conferidos na árvore `0c8ef5a9`. Todos os caminhos são relativos à raiz do repositório.

Nenhum dos três scripts é fonte de um marcador `<embed>`, então os 5 alvos do embed não são afetados. O único teste que lê o código de `capture.mjs` como texto é `capture entry runs the synchronous path` (`plugins/productivity-tools/scripts/capture.test.mjs:2308`): ele exige a linha `const { code, line } = runCapture(argv);`, que não muda. O teste `usage text does not announce --max-width for check` (`plugins/productivity-tools/scripts/plan-tool.test.mjs:1277`) e os de exit 2 (`plan-tool.test.mjs:362`, `spec-tool.test.mjs:320`) continuam valendo sem mudança.

## Tarefas

### Tarefa 1: spec-tool aceita blq nulo em needsPerson

1. Em `plugins/productivity-tools/scripts/spec-tool.test.mjs`, junto de `AC2: closed blq -> needs-person-blq` (linha 406), escrever `E147: needsPerson with blq null is not an error`: `needsPerson[0].blq = null` sai sem erro em `checkSpec`, com e sem `roadmap` (`loadRoadmap(FIXTURE_ROADMAP)`). Escrever também um teste com prefixo `E147` para o caso C1: `""` e `"X-1"` continuam dando `field-type`.
2. Rodar e ver o primeiro falhar.
3. Em `plugins/productivity-tools/scripts/spec-tool.mjs:105`, trocar o teste de presença `'blq' in item` por um que trate `undefined` e `null` como ausente (spec, R1). A linha 106 não muda e os dados continuam saindo como o autor escreveu.
4. Rodar os checks e fazer o commit `fix(productivity-tools): spec-tool aceita blq nulo (E147)`.

### Tarefa 2: plan-tool ignora crases ao comparar títulos de tarefa

1. Em `plugins/productivity-tools/scripts/plan-tool.test.mjs`, depois de `prose: task-title-differs (whitespace is collapsed)` (linha 314), escrever `E147: backticks in a task heading are not a title difference`: crase só no cabeçalho e crase só no `title` do bloco, ambos sem erro. Escrever também um teste com prefixo `E147` para o caso C2: títulos que diferem além das crases ainda dão `task-title-differs`.
2. Rodar e ver o primeiro falhar.
3. Em `plugins/productivity-tools/scripts/plan-tool.mjs:376-377`, comparar os dois lados por uma chave local `titleKey(s)` que remove as crases e aplica `collapse` (`plan-tool.mjs:47`). A mensagem de erro continua usando os títulos originais (spec, R2). Nenhuma regra nova no check.
4. Rodar os checks e fazer o commit `fix(productivity-tools): plan-tool ignora crases no título de tarefa (E147)`.

### Tarefa 3: --help e -h saem com 0 nas três ferramentas

1. Escrever um teste `E147: --help exits 0` em cada arquivo:
   - `spec-tool.test.mjs`, com o helper `runMain`: `--help` e `-h` dão status 0 e stdout com `uso` e `node`.
   - `plan-tool.test.mjs`, com o helper `runMainCapture`: o mesmo.
   - `capture.test.mjs`: `runCapture(['--help'])` e `runCapture(['-h'])` dão `code` 0 e `line` com o uso de todos os subcomandos (`run`, `wait`, `line`, `pairs`, `prune`, `slice`, `list`).
2. Em `capture.test.mjs`, escrever também um teste com prefixo `E147` para o caso C3: `run ... -- node --help` num repositório temporário (helpers `withRepo` e `runCli`, linhas 35-45) roda o programa e não imprime a ajuda do capture. Esse já passa antes da mudança.
3. Rodar e ver os três `--help exits 0` falharem.
4. Em `spec-tool.mjs:434-442` e `plan-tool.mjs:782-790`, antes do teste da lista de comandos: se `cmd` é `--help` ou `-h`, `out(USAGE)` e `return 0`. Sem argumento algum o exit continua 2 (caso C4, já coberto pelos testes existentes).
5. Em `capture.mjs`, no começo de `runCapture` (linha 1005): se `argv[0]` é `--help` ou `-h`, devolver `{ code: 0, line }`, com `line` em texto simples juntando por quebra de linha `USAGE`, `WAIT_USAGE`, `LINE_USAGE`, `PAIRS_USAGE`, `PRUNE_USAGE` (linhas 91-95) e uma linha de uso para `slice` (sintaxe do comentário da linha 33) e outra para `list` (`node capture.mjs list [--nonce <n>] [--cwd <dir>]`). Não mudar o bloco `isMain` nem o `runWorker`.
6. No comentário de cabeçalho de `capture.mjs` (perto da linha 60), mencionar que `--help`/`-h` como primeiro argumento imprime o uso e sai com 0.
7. Rodar os checks e fazer o commit `fix(productivity-tools): --help sai com 0 em spec-tool, plan-tool e capture (E147)`.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E147",
  "title": "As ferramentas dos autores aceitam a forma que os autores escrevem",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-15-2/",
  "constraints": [
    "Não editar a pasta do roadmap (docs/plans/roadmap-pos-2-15-2/).",
    "Não tocar plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js nem subir teto de tamanho.",
    "Não adicionar regra nova ao check do plano nem mudar NEW_RULES de progress.mjs.",
    "Não editar os textos dos agentes spec-author e plan-author nem o runWorker de capture.mjs.",
    "Não remover testes; os testes novos têm o prefixo E147 e nomes em inglês.",
    "Comparação com a base usa git merge-base release/pos-2.15.2 HEAD, nunca main.",
    "Não subir versão do plugin."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "spec-tool aceita blq nulo em needsPerson",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/scripts/spec-tool.mjs"
        ],
        "test": [
          "plugins/productivity-tools/scripts/spec-tool.test.mjs"
        ]
      },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": [
        "AC1",
        "C1"
      ],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": {
        "ambiguity": 0,
        "reasoning": 0,
        "blast": 0,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "grep -c 'E147' plugins/productivity-tools/scripts/spec-tool.test.mjs && node --test --test-name-pattern 'E147' plugins/productivity-tools/scripts/spec-tool.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/scripts/spec-tool.test.mjs",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 2,
      "title": "plan-tool ignora crases ao comparar títulos de tarefa",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/scripts/plan-tool.mjs"
        ],
        "test": [
          "plugins/productivity-tools/scripts/plan-tool.test.mjs"
        ]
      },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": [
        "AC2",
        "C2"
      ],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": {
        "ambiguity": 0,
        "reasoning": 0,
        "blast": 0,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "grep -c 'E147' plugins/productivity-tools/scripts/plan-tool.test.mjs && node --test --test-name-pattern 'E147' plugins/productivity-tools/scripts/plan-tool.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/scripts/plan-tool.test.mjs",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 3,
      "title": "--help e -h saem com 0 nas três ferramentas",
      "deps": [
        1,
        2
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/scripts/spec-tool.mjs",
          "plugins/productivity-tools/scripts/plan-tool.mjs",
          "plugins/productivity-tools/scripts/capture.mjs"
        ],
        "test": [
          "plugins/productivity-tools/scripts/spec-tool.test.mjs",
          "plugins/productivity-tools/scripts/plan-tool.test.mjs",
          "plugins/productivity-tools/scripts/capture.test.mjs"
        ]
      },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": [
        "AC3",
        "C3",
        "C4"
      ],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": {
        "ambiguity": 0,
        "reasoning": 1,
        "blast": 0,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node plugins/productivity-tools/scripts/plan-tool.mjs --help && node plugins/productivity-tools/scripts/spec-tool.mjs --help && node plugins/productivity-tools/scripts/capture.mjs --help",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/scripts/spec-tool.test.mjs plugins/productivity-tools/scripts/plan-tool.test.mjs plugins/productivity-tools/scripts/capture.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/scripts/encoding.test.mjs plugins/productivity-tools/scripts/independence.test.mjs plugins/productivity-tools/scripts/copy-budget.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/load-slices.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "git diff --quiet \"$(git merge-base release/pos-2.15.2 HEAD)\" -- plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js",
          "expect": "exit 0"
        }
      ]
    }
  ],
  "evidence": [
    {
      "ac": "AC1",
      "kind": "test",
      "command": "grep -c 'E147' plugins/productivity-tools/scripts/spec-tool.test.mjs && node --test --test-name-pattern 'E147' plugins/productivity-tools/scripts/spec-tool.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "test",
      "command": "grep -c 'E147' plugins/productivity-tools/scripts/plan-tool.test.mjs && node --test --test-name-pattern 'E147' plugins/productivity-tools/scripts/plan-tool.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC3",
      "kind": "test",
      "command": "node plugins/productivity-tools/scripts/plan-tool.mjs --help && node plugins/productivity-tools/scripts/spec-tool.mjs --help && node plugins/productivity-tools/scripts/capture.mjs --help",
      "external": false,
      "externalDedupe": null,
      "blq": null
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Como dividir as três fatias em tarefas?",
      "decision": "Uma tarefa por critério de aceite; a do --help depende das outras duas.",
      "basis": "Cada critério tem teste e comando próprios; a tarefa 3 modifica spec-tool.mjs e plan-tool.mjs, que as tarefas 1 e 2 também modificam.",
      "alternative": "Uma tarefa única para as três mudanças.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Qual é o texto do uso agregado do capture.mjs?",
      "decision": "As cinco constantes de uso já existentes, uma por linha, mais uma linha de uso para slice e outra para list, com a sintaxe do comentário de cabeçalho.",
      "basis": "A spec deixa o texto para o plano; reaproveitar as constantes evita duas versões do mesmo uso.",
      "alternative": "Escrever um texto de ajuda novo e independente das constantes.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "As tarefas rodam a conferência do embed e a suíte inteira?",
      "decision": "Não: rodam os testes dos arquivos tocados, os testes de árvore inteira e o que copia capture.mjs; a suíte completa fica no portão G1.",
      "basis": "Nenhum dos três scripts é fonte de marcador embed e nenhum alvo é editado; G1 já roda a suíte completa.",
      "alternative": "Rodar o embed --check dos 5 alvos e a suíte completa na tarefa 3.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
