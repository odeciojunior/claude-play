# Plano E151 -- A origem de cada decisão é a de quem decidiu, e gasto antigo não autoriza de novo

Spec: `spec.md` desta pasta. Todo o trabalho acontece dentro do worktree do E151; os caminhos abaixo são relativos à raiz do repositório. Três tarefas: a CLI do rastreador, o lote-gate e o texto das receitas. As tarefas 1 e 2 são independentes; a 3 descreve a opção que a 1 cria.

## Quem chama os comandos cujos argumentos passam a ser obrigatórios

Busca feita em `plugins/`, `tools/` e `.claude/` por `reject`, `ratify` e `--amend`.

| Chamador | O que faz | Ação |
|---|---|---|
| `plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs:1237` | laço com `reject` | tarefa 1: `--origin user` |
| `roadmap.test.mjs:1477-1485` | laço `ratify`/`reject` e `reject` sem `--decision` | tarefa 1: `--origin user` nas chamadas de `reject` |
| `roadmap.test.mjs:1532`, `:1553`, `:1555` (testes `DEC-200`, linhas 1530-1556) | `ratify --amend` | tarefa 1: `--origin user` |
| `roadmap.test.mjs:1566`, `:1603`, `:1611`, `:1743`, `:3031` | `reject` | tarefa 1: `--origin user` |
| `plugins/productivity-tools/skills/roadmap-tracker/references/events/01-decision.md:13` | receita manda rodar `reject` | tarefa 3 |
| `plugins/productivity-tools/skills/roadmap-tracker/references/events/18-executor-decision.md:15-16` | receita manda rodar `ratify --amend` e `reject` | tarefa 3 |
| `roadmap.mjs:1651` | dica de recusa que sugere `reject <folder> DEC --decision <text>` | tarefa 1: a dica ganha `--origin <text>` |
| `roadmap.mjs:72-73` | linhas de `HELP` | tarefa 1 |
| `plugins/productivity-tools/skills/roadmap-tracker/references/rubric-contradiction.md:31` | só cita a emenda escrita por `ratify --amend`, não manda rodar | sem mudança (R9) |
| `plugins/productivity-tools/skills/roadmap-tracker/references/events/09-revision.md:40` | `ratify` sem `--amend` | sem mudança |
| `tools/measure/run-batch.mjs:1864` (e o fake em `tools/measure/run-batch.test.mjs:1321`, `:1344`) | `ratify` sem `--amend` | sem mudança |
| `tools/measure/roteiro-e17.test.mjs:146` | confere que um documento histórico cita `--amend`; não roda a CLI | sem mudança |
| `plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js` e `tools/measure/fixtures/workflow-com-single/roadmap-release.js` | chamam `add-decision` (sem `--origin`, comportamento igual); nunca `reject` nem `ratify --amend` | sem mudança |

`add-decision` não ganha argumento obrigatório, então seus chamadores atuais seguem como estão. Nenhum teste fixa o texto das linhas de `HELP`: `roadmap.test.mjs:456-461` e `:2426-2427` conferem só os nomes dos comandos no começo da linha.

## Tarefas

### Tarefa 1: --origin na CLI do rastreador

Arquivos: `plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.mjs` e `roadmap.test.mjs` ao lado.

Primeiro os testes, vistos falhar:

- `E151: reject without --origin is refused` (exit 2, código `origin-required`, bytes intactos; também com `DEC-099` inexistente, e com `--origin user` a recusa de `DEC-099` continua `not-found`, exit 1: C4).
- `E151: add-decision --origin writes an in-force row` (Origem = texto informado, Status = `vocab.decisionInForce`).
- `E151 amend: ratify --amend without --origin is refused` (exit 2, `origin-required`, bytes intactos).
- Testes `E151` para C1 (`executor`, vazio e só espaços em `reject` e `ratify --amend`), C2 (`--origin` sem `--amend`), C3 (`--origin` com `--act`), a repetição de R3 (`existing: true`, sem gravar) e a Origem gravada por `reject` e pela linha de emenda.

Os testes de C1, C2 e C3 conferem a mensagem nova inteira, além de exit 2 e bytes intactos. Hoje `--origin` é opção desconhecida, que também sai com exit 2, código `usage` e sem gravar; conferir só isso, ou só `/--origin/`, passaria antes da mudança. As mensagens:

| Caso | Mensagem exata |
|---|---|
| C1, vazio ou só espaços | `--origin is empty` |
| C1, `executor` | `--origin cannot be "executor": add-decision without --origin writes that row` |
| C2 | `--origin needs --amend` |
| C3 | `--origin cannot be used with --act` |

Depois o código, nesta ordem:

1. `origin: false` em `VALUE_OPTIONS` (`roadmap.mjs:40-46`).
2. Auxiliar `originArg(opts, required)`, com `collapse` (`roadmap.mjs:650`) e a classe `Refusal` (`roadmap.mjs:15`). Mensagens: `origin-required` com `<command> needs --origin <text>: who decided`; `usage('--origin is empty')`; `usage('--origin cannot be "executor": add-decision without --origin writes that row')`.
3. `reject` (`roadmap.mjs:1558-1587`): chamar o auxiliar junto das recusas de uso iniciais, antes de `executorPending` (`:1563`); a célula `'user'` de `:1574` vira o texto.
4. `ratify` (`roadmap.mjs:1509-1556`): ao lado de `:1515`, `--origin` sem `--amend` é `usage('--origin needs --amend')`, e com `--amend` o auxiliar é obrigatório; a célula `'user'` de `:1538` vira o texto. Os textos da emenda e do log não mudam.
5. `add-decision` (`roadmap.mjs:1373-1437`): com `--origin`, recusar `--act` com `usage('--origin cannot be used with --act')`; procurar a linha existente com a mesma Origem, o mesmo entregável e o mesmo texto; gravar com Origem = texto e Status = `v.decisionInForce`. `--scope` continua obrigatório. Sem `--origin`, nada muda; o filtro `mine` (`:1387`) fica como está.
6. `HELP` (`roadmap.mjs:68`, `:72`, `:73`) e a dica de `:1651`.

Nos testes existentes, acrescentar `--origin user` nas chamadas listadas na tabela acima, mantendo nomes e asserções. Não tocar `pendingDecisions` (`:238`) nem `executorPending` (`:734`).

Commit: `feat(roadmap-tracker): origem da decisão informada por quem chama (E151)`.

### Tarefa 2: lote-gate recusa autorização consumida

Arquivos: `tools/measure/lote-gate.mjs`, `tools/measure/lote-gate.test.mjs`, `.claude/rules/measure.md`. Não rodar `lote-gate.mjs` contra um lote real nem nenhuma ferramenta paga.

Primeiro os testes, vistos falhar:

- `E151: lote-gate refuses DEC-024 for E12`: cópia literal da linha DEC-024 (`docs/plans/roadmap-correcoes-p0-p3/decisions.md:29`, só leitura), com o commit citado nela; confere `DEC-024: autorização já consumida` em `checkAuthorization` e veredito `parar` em `gate`.
- Um segundo teste `E151`: linha nova do E12 de origem `dono` ainda autoriza; linha nova de origem `user` que cita o SHA e US$ 22 é recusada por origem (C5).

Ajustes nos testes existentes:

- forma de `BATCHES` (`lote-gate.test.mjs:699-713`): esperar `spent` em toda entrada (congelada) e o E12 sem `origins`;
- comentário de `:929` e `e12Row` (`:932`): origem `dono`;
- `:942`: mensagem sem `ou user`;
- `:965-985`: no lugar de `origins`, conferir `spent`, comparando os demais limites do E12 com os do E131 sem o campo `spent`;
- trocar, nesta mesma tarefa, os dois testes declarados em `removedTests`: `E12 accepts an authorization row with origin user` (`:935`) vira `E12 accepts an authorization row with origin dono` (aceita `dono` e `dono (delegado, opus)`), e `E12: gate on an empty batch with a user row is pode-seguir and offers the budgets 2/3/2` (`:958`) vira `E12: gate on an empty batch with a dono row is pode-seguir and offers the budgets 2/3/2`, com as mesmas asserções.

Depois o código: `spent: Object.freeze([...])` em cada entrada de `BATCHES` (`lote-gate.mjs:30-38`; `['DEC-022', 'DEC-024']` no E12, `[]` nas demais, inclusive `E104_LIMITS`, que E53 e E104 compartilham); remover `origins` do E12 (`:37`) e a leitura `limits.origins ?? ORIGINS` (`:106`) passa a usar `ORIGINS`; em `checkAuthorization` (`:95`), logo depois de achar os limites e antes de ler a tabela, devolver `<id>: autorização já consumida` quando o id está em `limits.spent`; reescrever o comentário de `:18-29`.

O comentário novo diz também duas coisas (R13):

- `spent` é chaveada pelo id da DEC dentro da pasta de roadmap da entrada (a do E12 é `roadmap-correcoes-p0-p3`). Os ids recomeçam em cada pasta, então uma colisão recusa a autorização, que é o lado seguro.
- A CLI agora consegue gravar uma linha de origem `dono` que o lote-gate aceita, então só o dono em pessoa registra linhas de gasto com `--origin dono`.

Em `.claude/rules/measure.md:15`, reescrever a linha "Spend guard":

- manter as origens literais que o lote-gate aceita, `dono` e `dono (delegado, opus)`, e deixar claro que são comparadas por igualdade: uma autorização gravada com `--origin "dono em pessoa"` não passa;
- no lugar de "or, for E12 only, `user`", pôr a regra da lista `spent`: quando um lote fecha, sua autorização entra em `spent` da entrada, com teste;
- dizer as mesmas duas coisas do comentário: `spent` é chaveada pelo id da DEC dentro da pasta de roadmap da entrada (colisão recusa), e só o dono em pessoa registra linhas de gasto com `--origin dono`.

Commit: `fix(measure): lote-gate recusa autorização consumida e o E12 deixa de aceitar user (E151)`.

### Tarefa 3: Receitas e formato citam --origin

Arquivos, todos em `plugins/productivity-tools/skills/`:

- `roadmap-tracker/references/events/01-decision.md:10`: no item Origin, a frase "the CLI does not append rows of Origin `user`, so this is an edit" vira `add-decision --origin "<who decided>"`, que grava a linha vigente; avisar que `--origin` é autodeclaração e não prova presença do dono. Na mesma linha, a lista de origens (`user`, `executor`, `SRC-NN` ou `REQ-NNN`) ganha o texto de `--origin`. Em `:13`, o comando `reject` ganha `--origin "<who decided>"`, e a frase que diz que a linha nova tem Origem `user` passa a dizer que ela leva o texto de `--origin`.
- `roadmap-tracker/references/events/18-executor-decision.md:7`: a busca da DEC de autonomia passa de "Origin `user`" a "Origin other than `executor`". Em `:15-16`, `ratify --amend` e `reject` ganham `--origin "<who decided>"`, e a frase que diz que a linha nova tem Origem `user` passa a citar o texto de `--origin`. Manter `drop-pending` e `` `now` `` no arquivo (`roadmap.test.mjs:3046-3058`).
- `roadmap-planner/references/formats.md:315` (§6): a lista de origens ganha "or the `--origin` text".

Texto curto: a carga do evento 1 mede hoje 26.971 bytes LF para o teto de 29.096, e `TARGET_LF` não sobe. Depois de editar, rodar o `prose-budget.test.mjs` e conferir na saída a maior carga; medir também a do evento 18. `roadmap-release.js`, `coordinator.js`, `check-roadmap.mjs`, `clarify.md` e `rubric-contradiction.md` não mudam; o último check compara com a base `git merge-base release/pos-2.15.2 HEAD`.

Commit: `docs(roadmap-tracker): receitas informam --origin (E151)`.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E151",
  "title": "A origem de cada decisão é a de quem decidiu, e gasto antigo não autoriza de novo",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-15-2/",
  "constraints": [
    "Trabalhar só dentro do worktree do E151.",
    "Não editar nenhuma pasta de roadmap em docs/plans/.",
    "coordinator.js, roadmap-release.js e check-roadmap.mjs não mudam.",
    "Nenhum teto de tamanho sobe, inclusive o TARGET_LF de plugins/productivity-tools/scripts/prose-budget.test.mjs.",
    "Não rodar lote-gate.mjs contra um lote real nem nenhuma ferramenta paga.",
    "Comparação com a base usa git merge-base release/pos-2.15.2 HEAD, nunca main.",
    "O gate de testes é G1: node --test \"plugins/**/*.test.mjs\" \".claude/hooks/*.test.mjs\" \"tools/**/*.test.mjs\".",
    "O repositório é público: nenhum caminho de pasta pessoal em arquivo versionado."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "--origin na CLI do rastreador",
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
      "produces": [
        "add-decision --origin <text> (optional; row in force with that Origin)",
        "ratify <DEC-NNN> --amend <text> --origin <text> (required with --amend)",
        "reject <DEC-NNN> --decision <text> --origin <text> (required)"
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
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "grep -c 'E151' plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs && node --test --test-name-pattern 'E151' plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "grep -c 'E151 amend' plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs && node --test --test-name-pattern 'E151 amend' plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 2,
      "title": "lote-gate recusa autorização consumida",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "tools/measure/lote-gate.mjs",
          ".claude/rules/measure.md"
        ],
        "test": [
          "tools/measure/lote-gate.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "BATCHES[<entregavel>].spent -> frozen list of consumed DEC ids"
      ],
      "consumes": [],
      "covers": [
        "AC3",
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
          "cmd": "node --test tools/measure/lote-gate.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "grep -c 'E151' tools/measure/lote-gate.test.mjs && node --test --test-name-pattern 'E151' tools/measure/lote-gate.test.mjs",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 3,
      "title": "Receitas e formato citam --origin",
      "deps": [
        1
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-tracker/references/events/01-decision.md",
          "plugins/productivity-tools/skills/roadmap-tracker/references/events/18-executor-decision.md",
          "plugins/productivity-tools/skills/roadmap-planner/references/formats.md"
        ],
        "test": []
      },
      "writes": [],
      "produces": [],
      "consumes": [
        {
          "task": 1,
          "sig": "reject <DEC-NNN> --decision <text> --origin <text> (required)"
        }
      ],
      "covers": [
        "AC4"
      ],
      "testFirst": {
        "exempt": "só documentação: muda o texto de receitas e do formato, conferido pelos testes de prosa que já existem"
      },
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": {
        "ambiguity": 0,
        "reasoning": 0,
        "blast": 1,
        "verifiability": 1
      },
      "checks": [
        {
          "cmd": "node --test plugins/productivity-tools/scripts/prose-budget.test.mjs plugins/productivity-tools/skills/roadmap-planner/scripts/prose-budget.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node docs/plans/roadmap-pos-2-15-0/check-roadmap.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "git diff --exit-code --stat \"$(git merge-base release/pos-2.15.2 HEAD)\" -- plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/scripts/prose-budget.test.mjs docs/plans/roadmap-pos-2-15-0 docs/plans/roadmap-pos-2-15-2",
          "expect": "exit 0"
        }
      ]
    }
  ],
  "evidence": [
    {
      "ac": "AC1",
      "kind": "test",
      "command": "grep -c 'E151' plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs && node --test --test-name-pattern 'E151' plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "test",
      "command": "grep -c 'E151 amend' plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs && node --test --test-name-pattern 'E151 amend' plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC3",
      "kind": "test",
      "command": "grep -c 'E151' tools/measure/lote-gate.test.mjs && node --test --test-name-pattern 'E151' tools/measure/lote-gate.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC4",
      "kind": "test",
      "command": "node docs/plans/roadmap-pos-2-15-0/check-roadmap.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    }
  ],
  "removedTests": [
    {
      "file": "tools/measure/lote-gate.test.mjs",
      "name": "E12 accepts an authorization row with origin user",
      "why": "O E12 deixa de aceitar a origem user (REQ-020); um teste equivalente com origem dono o substitui na tarefa 2.",
      "gate": "G1"
    },
    {
      "file": "tools/measure/lote-gate.test.mjs",
      "name": "E12: gate on an empty batch with a user row is pode-seguir and offers the budgets 2/3/2",
      "why": "Uma linha user do E12 passa a ser recusada; o mesmo teste com uma linha dono o substitui na tarefa 2.",
      "gate": "G1"
    }
  ],
  "rulings": [
    {
      "id": "R9",
      "question": "rubric-contradiction.md:31, que cita ratify --amend, ganha --origin?",
      "decision": "Não muda.",
      "basis": "A frase descreve a linha que a emenda grava e como classificá-la, não manda rodar o comando; a spec não a lista nas referências e o arquivo entra na carga do evento 1, que tem teto.",
      "alternative": "Acrescentar --origin à citação.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R10",
      "question": "A dica de recusa em roadmap.mjs:1651, que sugere o comando reject, muda?",
      "decision": "Ganha --origin <text>, na tarefa 1.",
      "basis": "Sem a opção, o comando sugerido passaria a ser recusado com origin-required.",
      "alternative": "Deixar a dica como está.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R11",
      "question": "Como dividir o trabalho em tarefas?",
      "decision": "Três tarefas: CLI com seus testes, lote-gate com seus testes e a regra de medição, e as três referências em texto.",
      "basis": "Cada tarefa fica com no máximo três arquivos, a troca dos testes removidos fica na mesma tarefa da remoção e o texto só descreve a opção depois que ela existe.",
      "alternative": "Uma tarefa por critério de aceite.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R12",
      "question": "O texto padrão do log de reject muda conforme --origin?",
      "decision": "Não: estende o R7 da spec a reject. O texto padrão do log fica como é hoje, dizendo que o dono rejeitou, e quem decidiu se lê na coluna Origem. É um limite conhecido: com uma origem delegada, o log ainda cita o dono.",
      "basis": "Os testes de roadmap.test.mjs fixam o texto atual e o card pede só a origem; --what já permite substituir o texto.",
      "alternative": "Derivar o texto do log do valor de --origin.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R13",
      "question": "Como spent identifica uma autorização, e quem pode registrar uma linha de gasto que o lote-gate aceita?",
      "decision": "spent é chaveada pelo id da DEC dentro da pasta de roadmap da entrada E12; como os ids recomeçam em cada pasta, uma colisão recusa. A CLI agora grava linha de origem dono que o lote-gate aceita, então só o dono em pessoa registra linhas de gasto com --origin dono. As duas coisas ficam ditas no comentário de lote-gate.mjs e em .claude/rules/measure.md.",
      "basis": "Uma recusa por colisão é o lado seguro de uma trava de gasto, e --origin é autodeclaração que a ferramenta não consegue conferir.",
      "alternative": "Chavear spent por pasta e id, ou fazer a CLI recusar --origin dono.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
