# Plano E152 -- Comando de portão com o ambiente em prosa é recusado

Spec: `docs/plans/pos-2-15-2-E152/spec.md`. São duas tarefas: a conferência no preflight, com teste primeiro, e depois o texto da referência de formatos junto com os portões da definição de pronto. Os caminhos são relativos à raiz do worktree do card.

## Tarefas

### Tarefa 1: Preflight recusa o sistema em prosa no comando do portão

Arquivos: `plugins/productivity-tools/skills/roadmap-release/scripts/preflight.mjs` e `preflight.test.mjs` na mesma pasta.

Primeiro os testes, vistos falhar, em `preflight.test.mjs` (os imports de `validateReleaseConfig`, `deriveConfig` e `parseGatesTable` já existem em `preflight.test.mjs:7-16`; os auxiliares `good()` e `gatesMd` estão em `preflight.test.mjs:27` e `:96`):

- `E152: a gate command that carries its Environment in prose is an error`. Casos: a linha `| G8 | `node --test "a.test.mjs" no Git Bash do Windows` | Windows, Git Bash | ... |` passada por `parseGatesTable`, `deriveConfig` e `validateReleaseConfig` dá o erro, que cita `Windows`; uma configuração escrita à mão com o mesmo `cmd` dá o erro; `macOS` e `linux` soltos também. Use `.some(...)` sobre a lista de erros: a linha derivada sozinha é restrita e traz também o erro de `preflight.mjs:74`.
- `E152 quoted: a system name inside quotes or inside a path is accepted`. `validateReleaseConfig` devolve `[]` para `node -e "console.log('Windows')"`, `node --test 'Windows tests/a.test.mjs'`, `node tools/gate/linux-run.mjs` e `docker run --platform linux/amd64 img`; e a tabela de portões G1 a G10 de `docs/plans/2026-12-07-roadmap-pos-2-15-2.md:453-466`, copiada literalmente como fixture no teste (o teste não lê o arquivo), deriva sem o erro novo.

Depois o código:

- Função pura exportada `proseEnvironment(cmd) -> string | null`, ao lado de `classifyGate` (`preflight.mjs:124`). Separa as palavras do shell por espaço fora de aspas, com a regra de aspas e de barra invertida de `findClose` (`preflight.mjs:157-169`), e devolve a primeira palavra inteira igual, sem diferenciar maiúsculas, a `windows`, `macos` ou `linux`, como foi escrita; senão `null`. Palavra com aspas nunca casa.
- Em `validateReleaseConfig`, no laço dos portões, logo depois da conferência de `cmd` (`preflight.mjs:65`), e só quando `cmd` é texto, empurrar: `gates[i].cmd carries its environment in prose ("<palavra>" outside quotes): put only the command in the Command column (or cmd) and the system in the Environment column; quote the word if it is an argument`.
- `deriveConfig` (`preflight.mjs:141-154`) não muda: `loadReleaseConfig` já valida a configuração derivada.
- `preflight.mjs` é lido como texto por `preflight.test.mjs:660` e por `plugins/productivity-tools/skills/roadmap-release/workflow/review.test.mjs:901`; os dois ficam nos checks.

Commit: `feat(roadmap-release): preflight recusa comando de portão com o ambiente em prosa (E152)`.

### Tarefa 2: Coluna Command na referência de formatos e portões do card

Arquivo: `plugins/productivity-tools/skills/roadmap-planner/references/formats.md`.

Na linha do modelo da tabela de portões (`formats.md:200`), trocar só o texto da célula Command para `` `<the exact command only, copied from the project CLAUDE.md or a source; the system goes in Environment>` ``. Nenhuma outra linha nem célula muda: o E150 edita em paralelo as seções do bloco `releases` deste arquivo, e o parágrafo do § 5 sobre portões fica como está.

Quem lê o arquivo em teste: `plugins/productivity-tools/scripts/prose-budget.test.mjs` (orçamento por seção), `skills/roadmap-planner/scripts/prose-budget.test.mjs`, `skills/roadmap-tracker/scripts/check-roadmap.test.mjs:900` (monta um roadmap com os modelos literais) e `skills/roadmap-release/workflow/docs.test.mjs:252`.

Ao fim, rodar os portões da definição de pronto: G1, G2, G4 e G6. O G1 é o portão de testes; não rodar junto com outra suíte completa (porta 48731).

Commit: `docs(roadmap-planner): coluna Command leva só o comando (E152)`.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E152",
  "title": "Comando de portão com o ambiente em prosa é recusado",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-15-2/",
  "constraints": [
    "Trabalhar só dentro do worktree do card E152.",
    "Nenhuma tarefa edita a pasta do roadmap docs/plans/roadmap-pos-2-15-2/ nem as configurações de roadmaps fechados.",
    "coordinator.js, os workflows e lib/ não mudam, e nenhum teto de tamanho sobe.",
    "Em formats.md a edição fica restrita ao texto da célula Command do modelo da tabela de portões; o E150 edita em paralelo as seções do bloco releases.",
    "Não há release.config.json neste roadmap; o portão de testes é o G1.",
    "O repositório é público: nenhum caminho de pasta pessoal nos arquivos; usar caminhos relativos ao repositório."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "Preflight recusa o sistema em prosa no comando do portão",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/scripts/preflight.mjs"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "proseEnvironment(cmd) -> string | null"
      ],
      "consumes": [],
      "covers": [
        "AC1",
        "AC2",
        "C1",
        "C2",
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
        "blast": 1,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "grep -c 'E152' plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs && node --test --test-name-pattern 'E152' plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "grep -c 'E152 quoted' plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs && node --test --test-name-pattern 'E152 quoted' plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/review.test.mjs",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 2,
      "title": "Coluna Command na referência de formatos e portões do card",
      "deps": [
        1
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-planner/references/formats.md"
        ],
        "test": []
      },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": [
        "AC3"
      ],
      "testFirst": {
        "exempt": "só texto de documentação: os testes que leem o arquivo já passam antes da mudança"
      },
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
          "cmd": "node --test plugins/productivity-tools/scripts/prose-budget.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-planner/scripts/prose-budget.test.mjs plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test \"plugins/**/*.test.mjs\" \".claude/hooks/*.test.mjs\" \"tools/**/*.test.mjs\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools",
          "expect": "exit 0"
        },
        {
          "cmd": "claude plugin validate . && claude plugin validate plugins/productivity-tools",
          "expect": "exit 0"
        }
      ]
    }
  ],
  "evidence": [
    {
      "ac": "AC1",
      "kind": "test",
      "command": "grep -c 'E152' plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs && node --test --test-name-pattern 'E152' plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "test",
      "command": "grep -c 'E152 quoted' plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs && node --test --test-name-pattern 'E152 quoted' plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC3",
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
      "question": "Como dividir o trabalho em tarefas?",
      "decision": "Duas tarefas: a conferência no preflight com os testes, e depois o texto de formats.md junto com os portões G1, G2, G4 e G6.",
      "basis": "O dono pediu no máximo duas tarefas; os portões rodam uma vez, depois das duas mudanças.",
      "alternative": "Uma tarefa única com código e documentação.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Qual o nome da função e o texto do erro, deixados pela spec para o plano?",
      "decision": "proseEnvironment(cmd), que devolve a palavra como foi escrita ou null; a mensagem é a proposta no Design da spec.",
      "basis": "A mensagem cita a palavra encontrada e manda mover o sistema para a coluna Environment, como a spec exige.",
      "alternative": "Devolver um booleano e usar uma mensagem sem a palavra.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
