# Plano E144 -- Critério impossível na branch vira erro e ato do dono sai de externalEffects

Spec: `docs/plans/pos-2-15-2-E144/spec.md`. Três tarefas: a regra nova do plan-tool (com testes), a frase nova no prompt da spec e no agente spec-author (com testes) e a conferência de que o checador da pasta e o exemplo continuam aceitos, seguida do portão G1. Todos os caminhos são relativos à raiz do repositório e todos os comandos rodam nela.

O portão de testes é o G1: `node --test "plugins/**/*.test.mjs" ".claude/hooks/*.test.mjs" "tools/**/*.test.mjs"`. Esta entrega não remove testes. `coordinator.js` não muda, nenhum teto de tamanho sobe e nenhuma tarefa edita `docs/plans/roadmap-pos-2-15-2/`.

## Tarefas

### Tarefa 1: Regra evidence-roadmap-folder no plan-tool

1. Em `plugins/productivity-tools/scripts/plan-tool.test.mjs`, escrever os testes no estilo de `roadmap-edit` (`plugins/productivity-tools/scripts/plan-tool.test.mjs:638-648`, com `check(mutate(...))` e `find`, helpers em `:84-95`):
   - `E144: plan-tool check rejects an evidence command that reads the roadmap folder`: `grep -c x docs/plans/roadmap-exemplo/log.md` numa linha `test` dá o erro com `ref` igual ao `ac`; conferir também `state.md` e `decisions.md`.
   - `E144 C1: ...`: linhas `human` e `blocked` que citam `docs/plans/roadmap-exemplo/log.md` não dão o erro.
   - `E144 C2: ...`: linha `test` que lê `docs/plans/roadmap-exemplo-2/log.md` não dá o erro.
   - `E144 C3: ...`: com `roadmap` `null`, linha `test` que lê `docs/plans/roadmap-exemplo/state.md` não dá o erro.
   - `E144 C4: ...`: `git show main:docs/plans/roadmap-exemplo/decisions.md` e `./docs/plans/roadmap-exemplo/log.md` entre aspas dão o erro nas duas formas.
2. Rodar `node --test --test-name-pattern 'E144' plugins/productivity-tools/scripts/plan-tool.test.mjs` e ver falhar o teste principal e o C4.
3. Em `plugins/productivity-tools/scripts/plan-tool.mjs`, no laço das linhas de evidência (`:463-480`), ao lado de `evidence-connector`, aplicar a regra descrita no parágrafo AC1 do Design do spec:
   - função auxiliar `roadmapDataRead(command, root) -> string | null`, que devolve o nome do arquivo lido (`state.md`, `log.md` ou `decisions.md`) ou `null`;
   - só roda quando `data.roadmap` é string, com a raiz calculada como em `roadmap-edit` (`:448-452`, `normPath` em `:54`);
   - só linhas com `command` string e `kind` em `EXECUTABLE_KINDS` (`:11`);
   - o comando é partido em espaços, aspas e nos operadores `;`, `|`, `&`, `<`, `>`, `(`, `)`; cada pedaço passa por `normPath` e conta quando é igual a `<raiz><nome>` ou termina em `/<raiz><nome>` ou em `:<raiz><nome>`;
   - erro `err('evidence-roadmap-folder', row.ac, ...)`, com a mensagem: `a evidência lê <nome> da pasta do roadmap, que a branch da entrega não edita, então o critério nunca passa nela; use a evidência num arquivo da entrega ou kind: human com item H<n> (a correção vai no critério do spec)`.
4. Rodar os checks da tarefa e ver passar.
5. Commit: `feat(productivity-tools): E144 T1 recusa evidência que lê a pasta do roadmap`.

### Tarefa 2: Ato reservado ao dono vai para needsPerson

A frase, igual nos dois lugares (sem o marcador de lista no agente):

`An act the card reserves to the person (merge into the integration branch, tag, push, publication) is never an externalEffects entry: it goes in needsPerson with a human criterion.`

1. Escrever os testes:
   - em `plugins/productivity-tools/scripts/agent-contracts.test.mjs`, `E144: spec-author keeps reserved acts out of externalEffects`, que lê a seção `## Process` de `spec-author.md` como o teste de `:196-199` (helper `section` em `:138`) e exige a frase;
   - em `plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs`, `E144: spec prompt keeps reserved acts out of externalEffects`, que procura a frase em `childText()` (`:16`).
2. Rodar os dois com `--test-name-pattern 'E144'` e ver falhar.
3. Em `plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js`, acrescentar a linha `- <frase>` logo depois da linha 823 (`- Record every external effect in externalEffects; never perform it.`), dentro de `specRules` (`:819-827`). A linha existente não muda.
4. Em `plugins/productivity-tools/agents/spec-author.md:35` (passo 4 do `## Process`), acrescentar a frase depois de ``List every external effect the card requires in `externalEffects`.``, sem crases dentro da frase, para o texto ficar idêntico ao testado. A regra fixa de `:47` não muda.
5. Rodar os checks da tarefa: o critério AC3, o teto de 78.000 do AC5, o `embed.mjs --check` dos 5 alvos e a suíte do plugin, que inclui os testes globais que leem esses arquivos (`size.test.mjs`, `docs.test.mjs`, `flow.test.mjs`, `spec-tool.test.mjs`, `independence.test.mjs`, `prose-budget.test.mjs`, `encoding.test.mjs`).
6. Commit: `fix(productivity-tools): E144 T2 ato reservado ao dono vai para needsPerson`.

### Tarefa 3: Checador da pasta e exemplo continuam aceitos

1. Em `plugins/productivity-tools/scripts/plan-tool.test.mjs`, escrever `E144 checker: running the roadmap folder checker is not refused`: evidência `node docs/plans/roadmap-exemplo/check-roadmap.mjs docs/plans/roadmap-exemplo` numa linha `test` não dá nenhum `evidence-roadmap-folder`. É teste de conformidade: passa na primeira execução depois da Tarefa 1.
2. Rodar o `check` do exemplo `plugins/productivity-tools/scripts/fixtures/plan-tool/plan.md` com `--spec` (critério AC4), sem mudar o exemplo.
3. Rodar o portão G1 inteiro. Não rodar a suíte no WSL e no Windows ao mesmo tempo (porta do sandbox compartilhada, `.claude/rules/measure.md`).
4. Commit: `test(productivity-tools): E144 T3 checador da pasta continua aceito`.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E144",
  "title": "Critério impossível na branch vira erro e ato do dono sai de externalEffects",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-15-2/",
  "constraints": [
    "Não editar a pasta do roadmap docs/plans/roadmap-pos-2-15-2/.",
    "Não editar coordinator.js e não subir nenhum teto de tamanho; release-specplan.js fica em até 78.000 caracteres em LF.",
    "O portão de testes é o G1: node --test \"plugins/**/*.test.mjs\" \".claude/hooks/*.test.mjs\" \"tools/**/*.test.mjs\"; nenhum teste é removido.",
    "A frase nova é acrescentada: a linha release-specplan.js:823 e a regra fixa spec-author.md:47 não mudam.",
    "A regra evidence-roadmap-folder é erro, não aviso, e cobre só os três nomes literais state.md, log.md e decisions.md.",
    "Não mudar tools/measure/fixtures/workflow-com-single/roadmap-release.js, o spec-tool nem o exemplo de plano.",
    "Cada tarefa termina com os testes dela passando."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "Regra evidence-roadmap-folder no plan-tool",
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
      "score": {
        "ambiguity": 0,
        "reasoning": 1,
        "blast": 1,
        "verifiability": 0
      },
      "produces": [
        "roadmapDataRead(command, root) -> string | null",
        "erro de check evidence-roadmap-folder com ref = ac da linha"
      ],
      "consumes": [],
      "covers": [
        "AC1",
        "C1",
        "C2",
        "C3",
        "C4"
      ],
      "testFirst": true,
      "checks": [
        {
          "cmd": "grep -c 'E144' plugins/productivity-tools/scripts/plan-tool.test.mjs && node --test --test-name-pattern 'E144' plugins/productivity-tools/scripts/plan-tool.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/scripts/plan-tool.test.mjs plugins/productivity-tools/scripts/pre-merge.test.mjs plugins/productivity-tools/scripts/spec-tool.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/scripts/independence.test.mjs plugins/productivity-tools/scripts/copy-budget.test.mjs plugins/productivity-tools/scripts/encoding.test.mjs plugins/productivity-tools/scripts/prose-budget.test.mjs",
          "expect": "exit 0"
        }
      ],
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false
    },
    {
      "n": 2,
      "title": "Ato reservado ao dono vai para needsPerson",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js",
          "plugins/productivity-tools/agents/spec-author.md"
        ],
        "test": [
          "plugins/productivity-tools/scripts/agent-contracts.test.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs"
        ]
      },
      "writes": [],
      "score": {
        "ambiguity": 0,
        "reasoning": 0,
        "blast": 1,
        "verifiability": 0
      },
      "produces": [],
      "consumes": [],
      "covers": [
        "AC3",
        "AC5"
      ],
      "testFirst": true,
      "checks": [
        {
          "cmd": "grep -c 'E144' plugins/productivity-tools/scripts/agent-contracts.test.mjs && grep -c 'E144' plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs && node --test --test-name-pattern 'E144' plugins/productivity-tools/scripts/agent-contracts.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node -e \"const s=require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js','utf8').split(String.fromCharCode(13)).join('');console.log(s.length);process.exit(s.length>78000?1:0)\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test \"plugins/productivity-tools/**/*.test.mjs\"",
          "expect": "exit 0"
        }
      ],
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false
    },
    {
      "n": 3,
      "title": "Checador da pasta e exemplo continuam aceitos",
      "deps": [
        1,
        2
      ],
      "files": {
        "create": [],
        "modify": [],
        "test": [
          "plugins/productivity-tools/scripts/plan-tool.test.mjs"
        ]
      },
      "writes": [],
      "score": {
        "ambiguity": 0,
        "reasoning": 0,
        "blast": 0,
        "verifiability": 0
      },
      "produces": [],
      "consumes": [
        {
          "task": 1,
          "sig": "erro de check evidence-roadmap-folder com ref = ac da linha"
        }
      ],
      "covers": [
        "AC2",
        "AC4"
      ],
      "testFirst": {
        "exempt": "conformidade: o teste do checador e o check do exemplo cobrem comportamento que já existe depois da Tarefa 1 e passam na primeira execução"
      },
      "checks": [
        {
          "cmd": "grep -c 'E144 checker' plugins/productivity-tools/scripts/plan-tool.test.mjs && node --test --test-name-pattern 'E144 checker' plugins/productivity-tools/scripts/plan-tool.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/productivity-tools/scripts/plan-tool.mjs check plugins/productivity-tools/scripts/fixtures/plan-tool/plan.md --spec plugins/productivity-tools/scripts/fixtures/spec-tool/spec.md",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test \"plugins/**/*.test.mjs\" \".claude/hooks/*.test.mjs\" \"tools/**/*.test.mjs\"",
          "expect": "exit 0"
        }
      ],
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false
    }
  ],
  "evidence": [
    {
      "ac": "AC1",
      "kind": "test",
      "command": "grep -c 'E144' plugins/productivity-tools/scripts/plan-tool.test.mjs && node --test --test-name-pattern 'E144' plugins/productivity-tools/scripts/plan-tool.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "test",
      "command": "grep -c 'E144 checker' plugins/productivity-tools/scripts/plan-tool.test.mjs && node --test --test-name-pattern 'E144 checker' plugins/productivity-tools/scripts/plan-tool.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC3",
      "kind": "test",
      "command": "grep -c 'E144' plugins/productivity-tools/scripts/agent-contracts.test.mjs && grep -c 'E144' plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs && node --test --test-name-pattern 'E144' plugins/productivity-tools/scripts/agent-contracts.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC4",
      "kind": "test",
      "command": "node plugins/productivity-tools/scripts/plan-tool.mjs check plugins/productivity-tools/scripts/fixtures/plan-tool/plan.md --spec plugins/productivity-tools/scripts/fixtures/spec-tool/spec.md",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC5",
      "kind": "test",
      "command": "node -e \"const s=require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js','utf8').split(String.fromCharCode(13)).join('');console.log(s.length);process.exit(s.length>78000?1:0)\"",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "C1",
      "kind": "test",
      "command": "grep -c 'E144 C1' plugins/productivity-tools/scripts/plan-tool.test.mjs && node --test --test-name-pattern 'E144 C1' plugins/productivity-tools/scripts/plan-tool.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "C2",
      "kind": "test",
      "command": "grep -c 'E144 C2' plugins/productivity-tools/scripts/plan-tool.test.mjs && node --test --test-name-pattern 'E144 C2' plugins/productivity-tools/scripts/plan-tool.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "C3",
      "kind": "test",
      "command": "grep -c 'E144 C3' plugins/productivity-tools/scripts/plan-tool.test.mjs && node --test --test-name-pattern 'E144 C3' plugins/productivity-tools/scripts/plan-tool.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "C4",
      "kind": "test",
      "command": "grep -c 'E144 C4' plugins/productivity-tools/scripts/plan-tool.test.mjs && node --test --test-name-pattern 'E144 C4' plugins/productivity-tools/scripts/plan-tool.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Como dividir o trabalho em no máximo três tarefas sem passar de cinco itens cobertos por tarefa?",
      "decision": "Tarefa 1: regra do plan-tool com AC1 e C1 a C4; Tarefa 2: frase no prompt e no agente (AC3, AC5); Tarefa 3: conformidade do checador e do exemplo (AC2, AC4) mais o portão G1.",
      "basis": "O spec pede plan-tool.mjs e release-specplan.js em tarefas separadas, e AC2 e AC4 são comportamento que já vale depois da regra, então cabem numa tarefa de conformidade.",
      "alternative": "Duas tarefas, com AC2 e AC4 junto da regra, cobrindo sete itens numa só.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
