# Plano E148 -- Texto dos agentes sem as armadilhas que geram erro

Spec: `spec.md` (mesma pasta). Só muda texto: o corpo dos agentes de `plugins/productivity-tools/agents/`, dois trechos de `release-specplan.js` e os testes de contrato que fixam cada frase. Todos os caminhos são relativos à raiz do repositório.

## Regras para todas as tarefas

- Teste primeiro: escrever ou ajustar o teste, ver falhar, mudar o texto, ver passar.
- Cada frase nova entra como acréscimo; toda substring já fixada por teste continua no lugar. Em especial: E46 (`plugins/productivity-tools/scripts/agent-contracts.test.mjs:94-104`), DEC-052 (`:114-124`), E144 (`:201-204` e `plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs:677-679`) e as linhas de `workflowAgent` (`agent-contracts.test.mjs:320-336`).
- Não mudam: `coordinator.js`, os tetos de `size.test.mjs:27`, `tools/measure/arms/*`, `tools/measure/fixtures/` e a pasta `docs/plans/roadmap-pos-2-15-2/`.
- Não rodar a suíte completa dentro das tarefas (porta 48731); os `checks` rodam os arquivos de teste que leem o que a tarefa toca. A suíte completa é o portão G1.
- Comparação com a base usa `git merge-base release/pos-2.15.2 HEAD`.
- Editar só com Edit ou Write.

## Tarefas

### Tarefa 1: Regra de stdin nos agentes com Bash e linha de timeout

Mudança mecânica: a mesma frase nos 9 agentes, mais uma linha em três deles. Passa de 4 arquivos porque o laço de `agent-contracts.test.mjs:275-288` exige a mesma `STDIN_RULE` em todos os agentes com Bash, então os 9 mudam no mesmo commit.

Teste primeiro, em `plugins/productivity-tools/scripts/agent-contracts.test.mjs`:

- A constante `STDIN_RULE` (`:273`) troca o parêntese pela forma nova (abaixo); o resto da frase não muda.
- Teste novo cujo nome começa com `E148 stdin`: percorre os agentes com Bash (mesmo filtro de `:276-278`), exige a forma nova e a ausência de `or wrap a compound command as`, com o nome do arquivo na mensagem do assert; exige em `script-runner.md` a frase nova do passo 1.
- Teste novo cujo nome começa com `E148 timeout`: a linha do timeout aparece exatamente uma vez em `implementer.md`, `task-reviewer.md` e `final-reviewer.md`.

Texto, em `plugins/productivity-tools/agents/`:

- Frase de stdin em `implementer.md:19`, `task-reviewer.md:39`, `final-reviewer.md:26`, `script-runner.md:24`, `test-integrity.md:25`, `spec-author.md:52`, `plan-author.md:57`, `workflow-step.md:21` e `workflow-reviewer.md:21`. O trecho "(append `< /dev/null`, or wrap a compound command as `{ ...; } < /dev/null`)" vira "(append `< /dev/null`; wrap a compound command, or one with a heredoc or a pipe, as `{ ...; } < /dev/null`; never append the redirect after a heredoc or to a pipeline)".
- `script-runner.md:20`: "a compound command is wrapped as `{ <command>; } < /dev/null`" vira "a compound command, or one with a heredoc or a pipe, is wrapped as `{ <command>; } < /dev/null`". A substring "except the stdin redirect of the rule below" continua.
- Linha nova, logo depois da frase de stdin, em `implementer.md` (seção `## Working directory`), `task-reviewer.md` e `final-reviewer.md` (seção `## Rules for every mode`): "- A long command (a suite): set the Bash `timeout` to 600000 in the first call; never `sleep`, never `run_in_background`; there is no Monitor nor TaskStop."

Testes que precisam continuar verdes: `agent-contracts.test.mjs`, `independence.test.mjs`, `spec-tool.test.mjs`, `adoption-text.test.mjs`, `prompts.test.mjs`, `review.test.mjs` e `flow.test.mjs` (todos leem algum destes agentes).

Commit: `fix(productivity-tools): E148 regra de stdin para heredoc e pipe e timeout do Bash nos agentes`.

### Tarefa 2: Config, ato reservado, tipos, limites e caminho do exemplo nos autores

Teste primeiro, em `plugins/productivity-tools/scripts/agent-contracts.test.mjs`:

- Teste novo cujo nome começa com `E148 config`: os dois autores têm a frase do `release.config.json`; `spec-author.md` tem a frase do ato reservado sem critério humano.
- Teste novo cujo nome começa com `E148 limits`: cada autor tem a sua frase de tipos e limites e o caminho novo do exemplo; nenhum dos dois contém ``the format example `fixtures/``.

Texto em `plugins/productivity-tools/agents/spec-author.md`:

- Passo 4 (`:35`), depois da frase do E144 (que fica inteira): "When the card has no human criterion for that act, add none: the criteria stay the card's, and the needsPerson item (blocking false) stands alone."
- Passo 4, depois de "or take them from the brief.": "`release.config.json` is the one of the roadmap folder (never the repository root); without it, the gate names are the `ID` column of the `roadmap:gates` table of the strategy."
- Passo 5, no fim: "needsPerson `kind` is data, credential, acceptance or decision; the `{verify: ...}` kind is test, smoke, integration, human or blocked; at most 5 `edgeCases`."
- `:49`: "the format example `fixtures/spec-tool/spec.md` beside `specTool`" vira "the format example `scripts/fixtures/spec-tool/spec.md` (the `fixtures` folder beside `specTool`)".

Texto em `plugins/productivity-tools/agents/plan-author.md`:

- Passo 3 (`:36`), depois de "or take them from the brief.": a mesma frase do `release.config.json`.
- Passo 3, depois da frase que lista os campos da tarefa (a que termina em "with the same mark as the spec."): "A task has at most 4 distinct files, 5 `covers` and 5 `checks` (`check` warns above that: split the task); the keys of `files` are create, modify and test."
- `:54`: "the format example `fixtures/plan-tool/plan.md` beside `planTool`" vira "the format example `scripts/fixtures/plan-tool/plan.md` (the `fixtures` folder beside `planTool`)", e o segundo caminho, `fixtures/spec-tool/spec.md`, vira `scripts/fixtures/spec-tool/spec.md`. A lista de `kind` da evidência não se repete.

Testes que precisam continuar verdes: `agent-contracts.test.mjs` (E46, DEC-052, E144, E75, E82), `independence.test.mjs` (lê os dois autores, `:42-89` e `:285`), `spec-tool.test.mjs:580-620`, `adoption-text.test.mjs` (passo 4 do plan-author) e `flow.test.mjs` (`:4799`, lê o spec-author). O lint do plugin também passa.

Commit: `fix(productivity-tools): E148 caminho do config, tipos, limites e exemplo de formato nos autores`.

### Tarefa 3: Prompts da spec e do plano no release-specplan

Antes de editar, medir o tamanho LF do arquivo (hoje 78775) e repetir depois; os dois números vão no corpo da mensagem de commit:

`node -e "console.log(require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js','utf8').replace(/\r\n/g,'\n').length)"`

Teste primeiro, em `plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs`, sobre `childText()`:

- `E148: the plan-author prompt has no testRef`: o trecho de `const planRules = ` até `const planLoadOnce` não contém `testRef` e ainda contém "the exact command that exits 0 only if that criterion holds". O teste confere antes que os dois marcadores existem.
- `E148: spec prompt adds no human criterion the card lacks`: o prompt da spec contém a frase do E144 seguida da frase nova.

Texto em `plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js`:

- `:976` (regras do plano): sai " (plus testRef)".
- `:824` (regras da spec), depois da frase do E144, que fica inteira: "When the card has no human criterion for that act, add none: the criteria stay the card's, and the needsPerson item (blocking false) stands alone." O texto está dentro de um template literal; a frase não leva crase.
- `:538` (comentário) e `:595` (projeção com `testRef`) não mudam: sobram 2 linhas com `testRef`.

Testes que precisam continuar verdes: `prompts.test.mjs` (inclusive E144 em `:677-679`), `flow.test.mjs`, `review.test.mjs`, `split.test.mjs`, `size.test.mjs`, `docs.test.mjs`, `tools/measure/checkpoint.test.mjs` e `tools/measure/review-loop.test.mjs`. Nenhum prompt de revisão ou de correção muda, então `tools/measure/arms/*` fica como está.

Commit: `fix(productivity-tools): E148 prompt do plano sem testRef e ato reservado sem critério humano`.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E148",
  "title": "Texto dos agentes sem as armadilhas que geram erro",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-15-2/",
  "constraints": [
    "Não editar a pasta do roadmap docs/plans/roadmap-pos-2-15-2/.",
    "coordinator.js não muda e nenhum teto de tamanho sobe (release-specplan.js continua com 120000).",
    "tools/measure/arms e tools/measure/fixtures não mudam.",
    "As frases já fixadas por testes de contrato continuam como substrings; só a constante STDIN_RULE muda.",
    "Só texto: nenhum comportamento de ferramenta nem frontmatter de agente muda.",
    "Comparação com a base usa git merge-base release/pos-2.15.2 HEAD, nunca main.",
    "O repositório é público: só caminhos relativos ao repositório."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "Regra de stdin nos agentes com Bash e linha de timeout",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/agents/implementer.md",
          "plugins/productivity-tools/agents/task-reviewer.md",
          "plugins/productivity-tools/agents/final-reviewer.md",
          "plugins/productivity-tools/agents/script-runner.md",
          "plugins/productivity-tools/agents/test-integrity.md",
          "plugins/productivity-tools/agents/spec-author.md",
          "plugins/productivity-tools/agents/plan-author.md",
          "plugins/productivity-tools/agents/workflow-step.md",
          "plugins/productivity-tools/agents/workflow-reviewer.md"
        ],
        "test": [
          "plugins/productivity-tools/scripts/agent-contracts.test.mjs"
        ]
      },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": [
        "AC1",
        "AC4",
        "AC5",
        "C1",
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
        "blast": 1,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "grep -c 'E148 stdin' plugins/productivity-tools/scripts/agent-contracts.test.mjs && node --test --test-name-pattern 'E148 stdin' plugins/productivity-tools/scripts/agent-contracts.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "grep -c 'E148 timeout' plugins/productivity-tools/scripts/agent-contracts.test.mjs && node --test --test-name-pattern 'E148 timeout' plugins/productivity-tools/scripts/agent-contracts.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/scripts/agent-contracts.test.mjs plugins/productivity-tools/scripts/independence.test.mjs plugins/productivity-tools/scripts/spec-tool.test.mjs plugins/productivity-tools/skills/plan-writer/adoption-text.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/review.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 2,
      "title": "Config, ato reservado, tipos, limites e caminho do exemplo nos autores",
      "deps": [
        1
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/agents/spec-author.md",
          "plugins/productivity-tools/agents/plan-author.md"
        ],
        "test": [
          "plugins/productivity-tools/scripts/agent-contracts.test.mjs"
        ]
      },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": [
        "AC2",
        "AC3",
        "AC5",
        "AC6"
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
          "cmd": "grep -c 'E148 config' plugins/productivity-tools/scripts/agent-contracts.test.mjs && node --test --test-name-pattern 'E148 config' plugins/productivity-tools/scripts/agent-contracts.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "grep -c 'E148 limits' plugins/productivity-tools/scripts/agent-contracts.test.mjs && node --test --test-name-pattern 'E148 limits' plugins/productivity-tools/scripts/agent-contracts.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/scripts/agent-contracts.test.mjs plugins/productivity-tools/scripts/independence.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/scripts/spec-tool.test.mjs plugins/productivity-tools/skills/plan-writer/adoption-text.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 3,
      "title": "Prompts da spec e do plano no release-specplan",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs"
        ]
      },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": [
        "AC7"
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
          "cmd": "node -e \"const n=require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js','utf8').split(String.fromCharCode(10)).filter(l=>l.includes('testRef')).length;console.log(n);process.exit(n===2?0:1)\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/review.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/split.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test tools/measure/checkpoint.test.mjs tools/measure/review-loop.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "git diff --quiet \"$(git merge-base release/pos-2.15.2 HEAD)\" -- plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs tools/measure/arms tools/measure/fixtures docs/plans/roadmap-pos-2-15-2",
          "expect": "exit 0"
        }
      ]
    }
  ],
  "evidence": [
    {
      "ac": "AC1",
      "kind": "test",
      "command": "grep -c 'E148 stdin' plugins/productivity-tools/scripts/agent-contracts.test.mjs && node --test --test-name-pattern 'E148 stdin' plugins/productivity-tools/scripts/agent-contracts.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "test",
      "command": "grep -c 'E148 config' plugins/productivity-tools/scripts/agent-contracts.test.mjs && node --test --test-name-pattern 'E148 config' plugins/productivity-tools/scripts/agent-contracts.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC3",
      "kind": "test",
      "command": "grep -c 'E148 limits' plugins/productivity-tools/scripts/agent-contracts.test.mjs && node --test --test-name-pattern 'E148 limits' plugins/productivity-tools/scripts/agent-contracts.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC4",
      "kind": "test",
      "command": "grep -c 'E148 timeout' plugins/productivity-tools/scripts/agent-contracts.test.mjs && node --test --test-name-pattern 'E148 timeout' plugins/productivity-tools/scripts/agent-contracts.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC5",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/scripts/agent-contracts.test.mjs plugins/productivity-tools/scripts/independence.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC6",
      "kind": "test",
      "command": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC7",
      "kind": "test",
      "command": "node -e \"const n=require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js','utf8').split(String.fromCharCode(10)).filter(l=>l.includes('testRef')).length;console.log(n);process.exit(n===2?0:1)\"",
      "external": false,
      "externalDedupe": null,
      "blq": null
    }
  ],
  "rulings": [
    {
      "id": "R6",
      "question": "Como dividir 12 arquivos em no máximo 3 tarefas?",
      "decision": "Tarefa 1 leva a mudança mecânica (stdin nos 9 agentes e a linha de timeout em três deles) com 10 arquivos; a tarefa 2 leva os dois autores; a tarefa 3 leva o release-specplan.js e o teste dele.",
      "basis": "A constante STDIN_RULE é conferida em todos os agentes com Bash de uma vez, então dividir os 9 deixaria o teste vermelho entre commits; a linha de timeout cai em arquivos que a tarefa 1 já abre. A spec permite declarar a mudança mecânica numa tarefa só.",
      "alternative": "Mais tarefas de até 4 arquivos, com a constante aceitando as duas formas durante a transição.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R7",
      "question": "Em que ponto do passo 3 do plan-author entra a frase dos limites?",
      "decision": "Depois da frase que lista os campos da tarefa, a que termina em 'with the same mark as the spec.'.",
      "basis": "A spec pede a frase depois da lista de campos; no fim da frase ela não parte nenhuma substring fixada.",
      "alternative": "Dentro do parêntese da lista de campos.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R8",
      "question": "Quais testes cada tarefa roda, sem a suíte completa?",
      "decision": "Os arquivos de teste que leem os agentes ou o release-specplan.js alterados; a suíte completa fica para o portão G1.",
      "basis": "A spec deixa a suíte completa de fora por causa da porta 48731; os arquivos listados rodaram verdes na base em poucos segundos.",
      "alternative": "Rodar o comando do G1 em cada tarefa.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
