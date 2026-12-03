# Plano E72 -- Passo do coordinator commitado por um script só

Duas tarefas em série: primeiro o script com os testes dele, depois a troca no coordinator. Todo o trabalho acontece no worktree do card (branch do E72). Os caminhos abaixo são relativos à raiz do repositório; `PC` abrevia `plugins/productivity-tools/skills/plan-coordinator`.

Medida de partida: `PC/workflow/coordinator.js` tem 88.569 caracteres LF. O teto do card é 120.000 (`size.test.mjs`), mas `flow.test.mjs` já tem um teste mais apertado, de 90.000. A tarefa 2 deve terminar com o arquivo em 88.569 ou menos.

## Tarefas

### Tarefa 1: Script commit-step.mjs e testes diretos dele

Escrever primeiro, em `PC/workflow/flow.test.mjs`, os testes que rodam o script de verdade (`spawnSync` com `process.execPath`) num `sandbox()`, ver falhar, criar `PC/scripts/commit-step.mjs`, ver passar.

Contrato do script:

- Uso: `node commit-step.mjs --root <dir> --subject <assunto> --grep <regex> -- <arquivos...>`. O git roda por `spawnSync` com argv, sem shell, sempre com `-C <root>`.
- Sequência: `status --porcelain -- <arquivos>`; se houver mudança, `add -- <arquivos>` e `commit -m <assunto> -- <arquivos>`; `log -1 --format=%H %s --grep <regex>`; se o log não achar commit do passo e os arquivos estavam limpos, `rev-parse HEAD`.
- O commit do log só vale quando o assunto dele começa pelo prefixo do passo, tirado de `--subject` (do início até o primeiro ` T<n>:`, inclusive). O commit achado vence o HEAD.
- Sucesso: uma linha `{"ok":true,"sha":"<40-64 hex>","subject":<assunto ou null>,"committed":true|false}`, exit 0. `subject` é null quando o SHA veio do HEAD e é cortado em 300 caracteres.
- Falha: uma linha `{"ok":false,"stage":"status|add|commit|log|head","error":"<últimos 400 caracteres de stderr e stdout do git>"}`, exit 1. Arquivos que estavam sujos e cujo commit não aparece no log são falha de `stage` `log`.
- Uso errado (opção ou arquivos ausentes): mensagem em stderr, exit 2, nenhum comando git.

Testes (nomes novos com prefixo `E72`):

- arquivos sujos: commit novo com o assunto pedido e só os arquivos listados, `committed:true`;
- AC2: arquivos já commitados à mão com outro assunto: `committed:false`, `subject:null`, `sha` igual a `git rev-parse HEAD`, número de commits igual;
- C2: commit do passo já existe, arquivos limpos e HEAD adiante dele: devolve o SHA do commit do passo, sem commit novo;
- erro de git (`.git/index.lock` criado antes): exit 1, `ok:false`, `stage` `add`, número de commits igual.

Commit da tarefa: `feat(productivity-tools): E72 script commit-step`.

### Tarefa 2: commitSteps faz uma chamada por passo

Ajustar primeiro os testes em `PC/workflow/flow.test.mjs`, ver falhar, mudar `PC/workflow/coordinator.js`, ver passar.

Testes:

- "AC1: per-step commits run in series after the wave with each step's files" (manter o nome): exatamente uma chamada de runner com label `T<n>:commit` para T1, T2 e T3, nenhuma com label `T<n>:git-add`, `git-commit`, `git-log` ou `git-head`, nenhuma para T4; chamadas fora de `parallel()`, depois dos retornos e da revisão da onda 1, na ordem de n; o SHA no estado é o commit de assunto `FX T<n>: <título>` com só os arquivos do passo.
- "AC3: a kill after git commit and before its commit event resumes by finding the existing commit" (manter o nome): o runner simulado passa a lançar no label `T1:commit` (o script já rodou); o resto das asserções fica.
- "E41 T3 N1: a git status with exit 0 and null stdout ..." (manter o nome): mira o label `T1:commit` com `stdout: null`; o resultado não é `done`, o erro cita `T1` e o passo fica sem `sha`. Repetir o caso com uma linha que não é JSON (C1).
- Novo, AC2 pelo coordinator: no `over.review` da onda 1, commitar à mão os arquivos de T1 com outro assunto; o SHA de T1 no estado é o HEAD daquele momento e nenhum commit tem assunto `FX T1:`.
- Novo, AC3: `.git/index.lock` criado antes do commit; o resultado não é `done`, o erro cita `T1` e `add`, o passo fica sem `sha` e o histórico sem evento `commit`.
- Novo, conferência da saída: o runner simulado devolve `ok:true` com `subject` de outro passo, e `committed:true` com `subject:null`; nos dois casos o coordinator para citando `T1`, sem `sha` no estado.

Mudança no coordinator:

- Constante `COMMIT_STEP`, derivada de `PROGRESS` como `CAPTURE` e `REVIEW_PKG`, apontando para `skills/plan-coordinator/scripts/commit-step.mjs`.
- Em `commitSteps`, por passo, um só `runCmd` com label `T<n>:commit`, `phase: 'Commit'`, `writes: true`, `json: true`; argumentos `--root`, `--subject` de `commitSubject`, `--grep` de `commitGrep` e os arquivos depois de `--`, todos com `shq`.
- Aceitar só com: stdout string que cabe em `copyFits` e é JSON; exit 0; `ok` true; `sha` casando `^[0-9a-f]{40,64}$`; `subject` null ou string começando por `<plan.id> T<n>:`; `committed` true só com `subject` não null. Fora disso, `failWith` com `T<n>`, o `stage` (ou `output` quando a linha não é legível ou não passa na conferência) e o fim do erro, sem `queue` nem `flush`.
- Aceita a saída, segue como hoje: `queue({ type: 'commit', ... })`, `again.delete`, `flush`.
- Remover `parseLogLine`, que fica sem uso. `sweepCommitted` não muda.

Fechamento: conferir o tamanho do `coordinator.js` (88.569 ou menos) e rodar o gate do card, `node tools/gate/linux-run.mjs`.

Commit da tarefa: `feat(productivity-tools): E72 passo commitado por um script só`.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E72",
  "title": "Passo do coordinator commitado por um script só",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-8-0/",
  "constraints": [
    "Trabalhar só no worktree do card E72.",
    "coordinator.js termina com 88.569 caracteres LF ou menos; os testes limitam em 90.000 (flow.test.mjs) e 120.000 (size.test.mjs).",
    "Não rodar a suíte inteira no Windows; o gate do card é node tools/gate/linux-run.mjs.",
    "Nada de porte agy (DEC-004): coordinator-agy.py não muda.",
    "sweepCommitted, sliceNonce, revisões, portão de onda e roadmap-release ficam fora.",
    "Repositório público: nenhum caminho de perfil de usuário em arquivo.",
    "Sem bump de versão na branch do card.",
    "Não editar a pasta do roadmap."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "Script commit-step.mjs e testes diretos dele",
      "deps": [],
      "files": {
        "create": [
          "plugins/productivity-tools/skills/plan-coordinator/scripts/commit-step.mjs"
        ],
        "modify": [],
        "test": [
          "plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "commit-step.mjs --root <dir> --subject <assunto> --grep <regex> -- <arquivos...> -> linha JSON {ok,sha,subject,committed} | {ok:false,stage,error}"
      ],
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
        "reasoning": 1,
        "blast": 1,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node --test plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 2,
      "title": "commitSteps faz uma chamada por passo",
      "deps": [
        1
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js"
        ],
        "test": [
          "plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs"
        ]
      },
      "writes": [],
      "produces": [],
      "consumes": [
        {
          "task": 1,
          "sig": "commit-step.mjs --root <dir> --subject <assunto> --grep <regex> -- <arquivos...> -> linha JSON {ok,sha,subject,committed} | {ok:false,stage,error}"
        }
      ],
      "covers": [
        "AC1",
        "AC2",
        "AC3",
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
        "reasoning": 1,
        "blast": 1,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node --test plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs plugins/productivity-tools/skills/plan-coordinator/workflow/size.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools",
          "expect": "exit 0"
        },
        {
          "cmd": "node tools/gate/linux-run.mjs",
          "expect": "exit 0"
        }
      ]
    }
  ],
  "evidence": [
    {
      "ac": "AC1",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC3",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Em quantas tarefas dividir o card?",
      "decision": "Duas tarefas em série: o script com os testes diretos dele, depois o coordinator com os testes de fluxo.",
      "basis": "A spec pede o script primeiro e o dono pediu uma ou duas tarefas.",
      "alternative": "Uma tarefa única com os três arquivos.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Como o script mantém a regra de hoje, que só aceita o commit do log quando o assunto é o do passo?",
      "decision": "O script tira o prefixo do passo de --subject (até o primeiro ' T<n>:') e trata como não achado um commit cujo assunto não começa por ele.",
      "basis": "O --grep também casa linhas do corpo da mensagem; a spec manda manter a regra de escolha do SHA e não acrescenta argumento.",
      "alternative": "Deixar a conferência só no coordinator, que pararia num caso em que hoje o HEAD é gravado.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Os testes existentes que miram os comandos git antigos são renomeados?",
      "decision": "Os nomes ficam; só o corpo passa a mirar o label T<n>:commit.",
      "basis": "Renomear contaria como teste removido, e o roadmap não tem release.config.json commitado para declarar o portão.",
      "alternative": "Renomear o teste E41 T3 N1 e declará-lo em removedTests.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "O que o script faz com uso errado?",
      "decision": "Mensagem em stderr e exit 2, sem rodar git; o coordinator trata como saída ilegível.",
      "basis": "Os stages da spec cobrem só falhas de git, e review-package.mjs já usa exit 2 para uso errado.",
      "alternative": "Um stage novo na linha JSON.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
