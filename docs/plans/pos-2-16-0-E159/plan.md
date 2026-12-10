# Plano E159 -- Relatório final gerado pelo código

Cria `progress.mjs report <progress.json>`, só de leitura, e muda a referência de delegação para mandar rodá-lo e repassar a saída inteira. Três tarefas em série: o comando com passos, commits e entradas manuais (AC1); os briefs, aceites e respostas gravadas (AC2); a referência (AC3). Nas tarefas 1 e 2 o teste é escrito primeiro e visto falhar antes do código.

Siglas, relativas a `plugins/productivity-tools/skills/plan-coordinator/`: PG = `scripts/progress.mjs`, PGT = `scripts/progress.test.mjs`, DP = `references/delegation-protocol.md`.

## Tarefas

### Tarefa 1: Comando report com passos, commits e entradas manuais

Testes primeiro, em PGT, num bloco `E159` no fim do arquivo. Usar `withSandbox` (PGT:719-726, repositório git em PGT:701-703), `initSandbox` (PGT:1509-1512), `patchSteps` (PGT:1969-1973) e a configuração de autor de PGT:1643-1647 para criar os commits.

- `E159: report lists a commit in base..HEAD that belongs to no step`: um commit `docs: ...` e outro `E1 T99: ...` aparecem com SHA e assunto inteiros na seção de commits fora dos passos (C4); o commit `E1 T1: ...` não aparece nela. Sem commit alheio, a seção diz `nenhum`.
- `E159: report marks a step whose sha has another subject`: um passo com o SHA do próprio commit sai com `assunto do passo`; com o `sha` trocado para um commit de outro assunto sai `ASSUNTO DE OUTRO COMMIT: <assunto>`; com 40 caracteres hexadecimais que o git não conhece sai `sha desconhecido do git` (C2); com `sha` null sai `sem commit`. Ainda neste teste (C2): com o `sha` de um passo e `run.base` iguais a `--output=<arquivo temporário>`, o comando sai 0, o arquivo não é criado (nem um com esse nome acrescido de `..HEAD`), o passo sai com `sha inválido` e a seção de commits diz `commits não conferidos: base inválida`.
- `E159: report prints the open manual entries in full`: texto acima de 600 caracteres e com quebra de linha aparece inteiro; entrada com `open: false` não aparece; sem entrada aberta, `nenhuma`.
- `E159: report says when git was not checked and still exits 0` (C1): `run.base` null no estado, e depois a pasta sem `.git`, rodando a CLI com `GIT_CEILING_DIRECTORIES` igual à pasta mãe da sandbox (`fs.realpathSync(path.dirname(sb.dir))`), por uma variante de `cli()` (PGT:714-717) que aceita `env`, para o git não achar um repositório acima; as seções de passos e de commits dizem que o git não foi conferido e o motivo; a seção de entradas manuais sai normalmente. Com `run.base` igual a `--output=<arquivo temporário>`, o comando sai 0 e o arquivo não é criado.
- `E159: report refuses an unreadable or foreign state and writes nothing` (C5): arquivo que não é JSON sai 2 com `progress.json ilegível` no stderr; outro `schema` sai 1 com `state-schema` no stderr; os bytes do arquivo não mudam. Posicional extra sai 2 com `argumento extra` no stderr e `--json` sai 2 com `opção desconhecida: --json` no stderr. As asserções sobre o stderr são obrigatórias: antes da mudança o comando já sai 2, por `comando desconhecido`.

Rodar `node --test --test-name-pattern 'E159' plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs` e ver falhar.

Depois, em PG:

- Acrescentar a linha `node progress.mjs report <progress.json>` ao `USAGE` (PG:16-26), `report` à lista de comandos (PG:365) e um `parseArgs(rest, [], [])` próprio (junto de PG:374-380).
- Tratar `report` depois da leitura do estado (PG:473-480). A raiz git é a mesma de `read` (PG:518-519). Só `rev-parse` e `log`. Todas as chamadas git do `report` têm `timeout` no `spawnSync` (10 s), por um parâmetro opcional na função `git` (PG:160-168) ou um auxiliar próprio; estouro do prazo conta como falha do git. A função devolve null na falha e string vazia quando `log` não tem linhas; o `trim` dela não pode fazer sumir o commit de assunto vazio na última linha (no `log` da faixa, não aparar o tab).
- Nada vindo do `progress.json` pode virar opção do git: o evento `commit` aceita qualquer string (`plugins/productivity-tools/lib/progress-state.mjs:492`), `init --base` também, o estado pode ser editado à mão, e `git log --output=x` grava arquivo. `step.sha` só vai ao git se casa `/^[0-9a-f]{40,64}$/` (como `scripts/commit-step.mjs:19`); senão a marca é `sha inválido` e o git não é chamado para ele. `run.base` começando por `-` é recusado: a seção de commits diz `commits não conferidos: base inválida`. Em todo `log`, `--end-of-options` vem antes do argumento de revisão.
- Montar o texto numa função `reportText(state, stateFile)` que devolve a string; cabeçalho com `plan.id` e `run.status`.
- Seção `## Passos`: uma linha por passo com `n`, título, status, `attempts`, `sha` ou `-`, e a marca (`git log -1 --no-show-signature --format=%s --end-of-options <sha> --`). O prefixo do passo é `<plan.id> T<n>:` (`scripts/commit-step.mjs:24` e `:51`).
- Seção `## Commits fora dos passos`: `git log --no-show-signature --format=%H%x09%s --end-of-options <run.base>..HEAD --`; linhas sem tab são ignoradas; é de passo o assunto que casa `^<plan.id escapado> T(\d+):` com um número de passo do estado. Escapar com `plan.id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')`.
- Sem repositório, sem `run.base` ou com o `log` falhando: a seção de commits diz `commits não conferidos: <motivo>`; sem repositório ou sem `run.base`, a marca de cada passo com `sha` é `git não conferido: <motivo>` (R2). Saída 0.
- Seção `## Entradas manuais abertas`: cada item de `state.manual` com `open` verdadeiro (`plugins/productivity-tools/lib/progress-state.mjs:259`), uma linha com `kind` e passo e abaixo o `text` sem corte nem reindentação.

Nenhum rótulo usa "dono", "owner" ou "person". Rodar o arquivo de testes inteiro e ver passar. Commit: `feat(productivity-tools): comando progress.mjs report com passos, commits e entradas manuais`.

### Tarefa 2: Briefs com texto ou aceite e respostas gravadas no report

Testes primeiro, em PGT, no mesmo bloco, com `accept` (PGT:1977), `answerCli` (PGT:2184), `editBrief`, `digestsFile` e `bytesOf` (PGT:1928-1934):

- `E159 briefs: report lists the text appended by an answer and each recorded answer`: passo em `skip-manual`, resposta `value` com texto de várias linhas pela CLI; `report` mostra o brief, o título fixo com passo, valor e data, o texto inteiro, e a linha da resposta em `## Respostas gravadas`. Incluir um `rerun` com texto num passo `stopped`: o brief compartilhado pelo passo substituído e pelo novo aparece uma vez só. Duas respostas no mesmo brief saem separadas, cada uma com o seu texto.
- `E159 briefs: report lists a brief accepted with brief --accept and its date`: `editBrief` e `accept` em T5 com revisão e autorização; `digests.json` ganha `accepted` com `{ brief: 'briefs/T5.md', step: 5, at, voided: [5] }`; `report` mostra brief, passo, data e passos anulados. Um segundo aceite acrescenta sem apagar o primeiro; uma resposta com texto depois do aceite (que regrava os resumos) preserva a lista; `init --restart` grava o arquivo sem `accepted`.
- `E159 briefs: a state without accepted in digests.json reports no accepts` (C3): `digests.json` sem `accepted`, com um arquivo que não é JSON, com `null`, com `accepted` que não é lista, com uma entrada sem os campos, e depois sem o arquivo; em todos o comando sai 0, a parte de aceites diz `nenhum aceite registrado` e os textos anexados ainda aparecem.
- `E159 briefs: report writes nothing and labels no text as from the owner`: gravar uma resposta e um aceite com texto neutro. Primeiro afirmar que a saída contém, sob `## Respostas gravadas`, a linha da resposta gravada (evento `answer`, passo, valor e data) e, na parte de aceites, a linha do aceite (brief, passo e data), o que falha antes do código desta tarefa; só depois conferir que os bytes de `progress.json`, dos briefs e de `digests.json` são iguais antes e depois do `report` e que a saída não casa `/dono|owner|person/i`.

Ver falhar com `--test-name-pattern 'E159 briefs'`.

Depois, em PG:

- `writeDigests` (PG:92-94) passa a preservar a lista `accepted` que já está no arquivo e a omite quando vazia. `init` (PG:462) passa lista vazia explicitamente, para que `--restart` não herde os aceites da execução anterior. `readDigests` (PG:81-90) não muda.
- A lista `accepted` é lida por um leitor próprio, `readAccepted(stateFile)`, usado pelo `report` e por `writeDigests`. Ele nunca lança: arquivo ausente ou que não é JSON, conteúdo `null` ou `accepted` que não é lista dão lista vazia, e entrada sem `brief`, `step`, `at` ou `voided` (lista) é descartada. `writeDigests` também não lança por causa do conteúdo do arquivo existente. No `report`, lista vazia é `nenhum aceite registrado`.
- `brief --accept` (PG:569-585) acrescenta `{ brief: target.brief, step: n, at, voided }` na mesma gravação dos resumos, depois da conferência de concorrência (PG:580); uma recusa não registra aceite.
- Seção `## Briefs que receberam texto ou aceite`, entre as entradas manuais e as respostas, com duas partes. Textos: para cada `briefKey` distinto (PG:71), ler com `readBrief` (PG:96-102), normalizar com `toLF` e procurar os títulos no formato que `appendAnswers` grava (PG:128); imprimir o brief, o título (que traz passo, valor e data) e o texto até o próximo título desse formato ou o fim do arquivo, sem corte. Sem nenhum: `nenhum texto recebido`. Aceites: cada item de `readAccepted` com brief, passo, data e passos anulados, ou `nenhum aceite registrado`.
- Seção `## Respostas gravadas`: entradas de `state.history` com `event` em `answer`, `unblock`, `release`, `hold`, `refuse`, `authorize` (`plugins/productivity-tools/lib/progress-state.mjs:733-738`), na ordem do histórico, com evento, `step` ou `steps`, `value` e `at`; ou `nenhuma`.

Rodar o arquivo de testes inteiro (inclui os testes E158 de `digests.json`) e ver passar. Commit: `feat(productivity-tools): report lista briefs com texto ou aceite e respostas gravadas`.

### Tarefa 3: Relatório final da referência manda rodar o report

Substituir o corpo da seção "Final report" (DP:53-55), mantendo o título e o índice "Contents". O texto, em inglês como o resto do arquivo, manda: depois de a execução voltar `done` (ou ao parar de vez), rodar `node <skill folder>/scripts/progress.mjs report <progress.json>` e repassar a saída inteira, sem resumir nem cortar; se, por ser longa, a ferramenta salvou a saída num arquivo, a sessão lê o arquivo inteiro antes de repassar; acrescentar depois dela só o que o comando não sabe: o que aconteceu a cada passo externo e os itens pendentes do rastreador (DP:49-51). A frase final fica como está: "Do not push unless asked, except an authorized external step." A linha do comando precisa conter literalmente `progress.mjs report`. Não escrever "Step lifecycle" (PGT:1323).

Rodar o teste de orçamento de prosa, o de independência e o arquivo de testes do progress. Commit: `docs(productivity-tools): relatório final do plan-coordinator pelo progress.mjs report`.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E159",
  "title": "Relatório final gerado pelo código",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-16-0/",
  "constraints": [
    "Trabalhar só dentro do worktree desta entrega.",
    "A branch da entrega nunca edita a pasta do roadmap nem o arquivo de estratégia.",
    "Teste primeiro: os testes novos falham antes da mudança e passam depois.",
    "plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js não muda (o E161 o altera em paralelo).",
    "Nada em plugins/productivity-tools/lib/ muda, em especial lib/progress-state.mjs.",
    "Não mudar versões de plugin nem escrever nota de release.",
    "O repositório é público: nenhum caminho de pasta pessoal, nome de projeto privado, id de sessão ou segredo em arquivo algum.",
    "Mensagens de commit no formato type(scope): description.",
    "O report nunca grava progress.json, briefs/ nem digests.json, e do git só roda log e rev-parse.",
    "Nenhum valor lido do progress.json chega ao git como opção: sha conferido por formato, base iniciada por hífen recusada, --end-of-options antes da revisão.",
    "Nenhum rótulo do relatório usa as palavras dono, owner ou person; texto de entrada manual e de resposta nunca é truncado.",
    "Nomes de teste e comentários de código em inglês, com o id E159 no nome do teste."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "Comando report com passos, commits e entradas manuais",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/plan-coordinator/scripts/progress.mjs"
        ],
        "test": [
          "plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "progress.mjs report <progress.json> -> texto em seções, saída 0",
        "reportText(state, stateFile) -> string"
      ],
      "consumes": [],
      "covers": [
        "AC1",
        "C1",
        "C2",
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
          "cmd": "node --test --test-name-pattern 'E159' plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/scripts/independence.test.mjs plugins/productivity-tools/scripts/copy-budget.test.mjs plugins/productivity-tools/scripts/encoding.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "git diff --quiet HEAD -- plugins/productivity-tools/lib plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 2,
      "title": "Briefs com texto ou aceite e respostas gravadas no report",
      "deps": [
        1
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/plan-coordinator/scripts/progress.mjs"
        ],
        "test": [
          "plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "briefs/digests.json accepted: [{ brief, step, at, voided }]"
      ],
      "consumes": [
        {
          "task": 1,
          "sig": "reportText(state, stateFile) -> string"
        }
      ],
      "covers": [
        "AC2",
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
          "cmd": "node --test --test-name-pattern 'E159 briefs' plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/scripts/independence.test.mjs plugins/productivity-tools/scripts/copy-budget.test.mjs plugins/productivity-tools/scripts/encoding.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "git diff --quiet HEAD -- plugins/productivity-tools/lib plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 3,
      "title": "Relatório final da referência manda rodar o report",
      "deps": [
        2
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/plan-coordinator/references/delegation-protocol.md"
        ],
        "test": []
      },
      "writes": [],
      "produces": [],
      "consumes": [
        {
          "task": 1,
          "sig": "progress.mjs report <progress.json> -> texto em seções, saída 0"
        }
      ],
      "covers": [
        "AC3"
      ],
      "testFirst": {
        "exempt": "só documentação"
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
          "cmd": "grep -c 'progress.mjs report' plugins/productivity-tools/skills/plan-coordinator/references/delegation-protocol.md",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/plan-coordinator/scripts/prose-budget.test.mjs plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/scripts/independence.test.mjs plugins/productivity-tools/scripts/encoding.test.mjs",
          "expect": "exit 0"
        }
      ]
    }
  ],
  "evidence": [
    {
      "ac": "AC1",
      "kind": "test",
      "command": "grep -c 'E159' plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs && node --test --test-name-pattern 'E159' plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "test",
      "command": "grep -c 'E159 briefs' plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs && node --test --test-name-pattern 'E159 briefs' plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC3",
      "kind": "test",
      "command": "grep -c 'progress.mjs report' plugins/productivity-tools/skills/plan-coordinator/references/delegation-protocol.md",
      "external": false,
      "externalDedupe": null,
      "blq": null
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Como dividir o trabalho em tarefas?",
      "decision": "Três tarefas em série: comando com a parte de AC1, briefs e respostas de AC2, referência de AC3; nas duas primeiras o teste e o código ficam na mesma tarefa, com o teste visto falhar antes.",
      "basis": "Cada tarefa fecha um critério com checagem própria e as duas primeiras mexem nos mesmos dois arquivos, então não rodam em paralelo.",
      "alternative": "Uma tarefa só de testes seguida de uma só de código, que deixaria um commit com a suíte vermelha.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Com run.base null mas git disponível, a seção de passos ainda confere os assuntos?",
      "decision": "Não: as seções de passos e de commits dizem que o git não foi conferido e o motivo.",
      "basis": "O caso C1 da spec pede isso para as duas seções, com run.base null ou fora de um repositório.",
      "alternative": "Conferir os assuntos dos passos mesmo sem base, já que git log -1 não precisa dela.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Como init --restart evita herdar a lista accepted se writeDigests passa a preservá-la?",
      "decision": "writeDigests recebe a lista como parâmetro opcional, por padrão a que está no arquivo; init passa lista vazia, e lista vazia não é gravada. O campo brief de cada aceite é o caminho step.brief.",
      "basis": "A spec manda init gravar o arquivo sem accepted e os outros escritores preservarem a lista.",
      "alternative": "init apagar digests.json antes de gravar.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
