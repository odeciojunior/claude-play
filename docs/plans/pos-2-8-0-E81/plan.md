# Plano E81 -- Estado gravado antes de parar e coerente no tracker

Três tarefas, na ordem AC4, depois AC3 com AC2, depois AC1. Trabalho só na worktree do card. Os caminhos abaixo são relativos à raiz do repositório; `S` abrevia `plugins/productivity-tools/skills` na prosa. O desenho e os casos de borda estão na spec (`spec.md`).

## Tarefas

### Tarefa 1: block-open atualiza a nota inflight

Em `S/roadmap-tracker/scripts/roadmap.mjs`, comando `block-open` (:988), seguindo o ruling R4 da spec. Escrever primeiro o teste em `roadmap.test.mjs` e vê-lo falhar:

- com a linha `feat/E1 | viva | E1 em execução pelo release`, `block-open --affects E1` faz a nota começar com `bloqueado por BLQ-n; ` seguido da nota anterior;
- a linha que cita só `E10` fica igual (C2);
- nota perto de `cellChars`: a nota nova é cortada no limite e o comando não recusa (C3);
- pasta em inglês: prefixo `blocked by BLQ-n; `.

Implementar: ler as linhas por `inflightRows(ctx)`; para cada linha viva (`vocab.branchLive`) cuja nota cita algum id de `--affects` como palavra inteira, prefixar uma vez e cortar em `config.limits.cellChars`; as edições entram em `stateEdits`, na mesma gravação de `state.md`. `block-close` não muda.

Commit: `E81 T1: fix(roadmap-tracker): block-open atualiza a nota da linha inflight`.

### Tarefa 2: Estado antes de sair e inflight-add primeiro

Em `S/roadmap-release/workflow/roadmap-release.js`, testes em `flow.test.mjs` escritos e vistos falhar antes.

AC3 (ruling R3):

- em `recordCommands` (:997, bloco do inflight em :1041-1045), o `inflight-add` passa a ser o primeiro comando da lista; `inflight-remove` fica onde está;
- a concern de :2921 diz a falha (`failedRecord(recRun)`), mantém o trecho `"executing" roadmap record failed`, e manda conferir o bloco inflight de `${br}` e rodar `inflight-add` se faltar; deixa de afirmar que a entrada não foi gravada;
- teste novo: `status-executando` cujo `set-status` sai 1 tem o `inflight-add` como passo 1 do grupo com saída 0 e a concern no relato com a falha;
- os testes de ordem em `flow.test.mjs` :3211, :3602 e :3676 passam a esperar o `inflight-add` primeiro. Nenhum teste é removido.

AC2 (ruling R2):

- na espera de autorização (:3036-3040), antes do `fail('externo')`, `taskLog` recebe `{ n, title, status: 'AWAITING AUTHORIZATION' }`;
- no `BLOCKED` (:3064), com `authorizedExt`, `recordRun(t, 'BLOCKED')` antes do `fail`;
- `persistReviews` (:2265) deixa de pular a gravação quando `out.tasks` tem itens (`out.tasks` pode ainda não existir);
- testes novos: tarefa 1 externa sem autorização grava `E1:review-log-failed` com a tarefa em `tasks`; tarefa externa autorizada que volta `BLOCKED` grava o log com `E1:T1` em `externalRun` e status `BLOCKED`.

Conferir se os testes `roadmap-release-agy*.test.mjs` passam com a nova ordem (o agy avalia o `recordCommands` do `.js`; sem porte no `.py`, DEC-004). Medir o `.js` em caracteres LF ao fim (teto 280.550).

Commit: `E81 T2: fix(roadmap-release): estado gravado antes de sair e inflight-add primeiro`.

### Tarefa 3: reviews.md gravado depois dos portões

Em `roadmap-release.js`, ruling R1. Teste em `merge.test.mjs` com o executor de `fixtures/flow-exec.mjs`, escrito e visto falhar antes:

- `pre-merge` com `branchHasTarget: true`: `E1:review-log` vem depois de `E1:gates1-1`, o `Data` do prompt traz `gates` igual ao resumo medido, e o merge com `secondParent` igual ao `head` devolvido pelo log passa;
- log que devolve um arquivo fora de `AP.dir` termina `conteudo`;
- log nulo depois dos portões (C1): concern como hoje e `validatedHead` fica `bg.head`.

Implementar:

- `persistReviews(tag, stages, tip, from)`: com `from`, o prompt pede também `head` (git rev-parse HEAD depois do commit) e `files` (git diff --name-only `from`..HEAD), com schema `{ head, files }`, e a função devolve a resposta. O trecho `Data: {...}` seguido da linha `Commit only that file` continua adjacente, porque testes o leem assim;
- a chamada de :3272 passa para depois do `if (!bg.ok)`: `persistReviews('', !skipFin && 'final', sync.targetTip, bg.head)`; com `head` na resposta, algum item de `files` fora de `AP.dir` leva a `fail('conteudo', ...)`; senão `validatedHead` vira esse `head`; sem `head`, `validatedHead` fica `bg.head`;
- as gravações `'gates'` (:3268) e `'resync'` (:3321) não mudam; nenhuma chamada contada nova no caminho feliz.

Se algum teste existente depender da posição antiga do log final, ajustar a expectativa sem remover teste. Medir o `.js` (teto 280.550) e rodar o gate do card inteiro.

Commit: `E81 T3: fix(roadmap-release): reviews.md gravado depois dos portões`.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E81",
  "title": "Estado gravado antes de parar e coerente no tracker",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-8-0/",
  "constraints": [
    "Trabalhar só na worktree do card.",
    "roadmap-release.js com no máximo 280550 caracteres LF (R5 da spec); não dividir o arquivo (DEC-023).",
    "Não editar roadmap-release-agy.py (DEC-004) nem a pasta do roadmap; block-close não muda.",
    "Nenhuma chamada contada nova no caminho feliz; a única reordenação é a do R1 da spec (DEC-008).",
    "Nenhum teste é removido; sem bump de versão neste card.",
    "O gate do card é node tools/gate/linux-run.mjs (DEC-037, DEC-038); a suíte inteira não roda no Windows."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "block-open atualiza a nota inflight",
      "deps": [],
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
      "produces": [],
      "consumes": [],
      "covers": [
        "AC4",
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
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 2,
      "title": "Estado antes de sair e inflight-add primeiro",
      "deps": [],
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
        "recordCommands(...) -> commands com inflight-add primeiro",
        "persistReviews grava quando out.tasks tem itens"
      ],
      "consumes": [],
      "covers": [
        "AC2",
        "AC3"
      ],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": {
        "ambiguity": 0,
        "reasoning": 1,
        "blast": 2,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/skills/roadmap-release/workflow/*.test.mjs\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node -e \"const n=require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js','utf8').split(String.fromCharCode(13,10)).join(String.fromCharCode(10)).length;console.log(n);process.exit(n<=280550?0:1)\"",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 3,
      "title": "reviews.md gravado depois dos portões",
      "deps": [
        2
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/merge.test.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs"
        ]
      },
      "writes": [],
      "produces": [],
      "consumes": [
        {
          "task": 2,
          "sig": "persistReviews grava quando out.tasks tem itens"
        }
      ],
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
        "ambiguity": 1,
        "reasoning": 2,
        "blast": 2,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node tools/gate/linux-run.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node -e \"const n=require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js','utf8').split(String.fromCharCode(13,10)).join(String.fromCharCode(10)).length;console.log(n);process.exit(n<=280550?0:1)\"",
          "expect": "exit 0"
        }
      ]
    }
  ],
  "evidence": [
    {
      "ac": "AC1",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/merge.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC3",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC4",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Como dividir o card em no máximo três tarefas?",
      "decision": "AC4 sozinho; AC3 e AC2 juntos; AC1 por último, dependendo da tarefa 2.",
      "basis": "A spec sugere a ordem AC4, AC3, AC2, AC1; AC3 e AC2 são mudanças pequenas no mesmo .js e no mesmo arquivo de teste, e o dono pediu plano enxuto.",
      "alternative": "Uma tarefa por critério (quatro tarefas, acima do limite pedido).",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Onde rodar as verificações das tarefas?",
      "decision": "A tarefa 1 roda o teste do tracker; a tarefa 2 roda os testes do workflow no gate Linux; a tarefa 3 roda o gate inteiro do card.",
      "basis": "O gate do card é node tools/gate/linux-run.mjs e a suíte inteira não roda no Windows.",
      "alternative": "Gate inteiro em todas as tarefas (mais tempo sem ganho antes da última).",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
