# Plano E83 -- plan-coordinator alinhado ao caminho corrigido

Três tarefas, em ordem: scripts de evidência, `coordinator.js`, contratos e documentação. Trabalho só no worktree do card. Os caminhos abaixo são relativos à raiz do repositório; `PT` abrevia `plugins/productivity-tools`. Não há `release.config.json` commitado neste roadmap: o gate do card é `node tools/gate/linux-run.mjs`.

## Tarefas

### Tarefa 1: Pacote da árvore de trabalho e limpeza de .pt-review

`PT/scripts/review-package.mjs`:

- Uso: `<repo> <base> <tip> <out>` para commits, inalterado, com exatamente 4 argumentos. Com `<tip>` igual a `WORKTREE`, aceita também `-- <arquivo>...` (ao menos um arquivo depois do `--`). Qualquer outra forma sai 2.
- Modo `WORKTREE`: resolve só a base, sem conferir ancestralidade; o diff é o de `git diff <baseSha>` na árvore de trabalho, restrito ao pathspec quando houver; cabeçalho com `Ponta: WORKTREE`, 0 commits e log vazio; o JSON mantém as mesmas chaves, com `tip: "WORKTREE"` e `commits: 0`. Arquivo não rastreado não entra (C2). Ref que não resolve sai 1 com `ok: false` e nada é gravado.
- `writePackage`: quando a pasta de `out` se chama `.pt-review`, grava nela um `.gitignore` com `*`, dentro do mesmo laço de nova tentativa por `ENOENT`.

`PT/scripts/capture.mjs`, só `prune --task-prefix` (e o comentário do cabeçalho): apaga também os arquivos de `<raiz>/.pt-review/` aceitos pela mesma regra de prefixo e resto sem hífen já usada (`mine`), com a raiz obtida por `git rev-parse --show-toplevel` a partir de `--cwd`; os nomes entram em `removedReview`, junto dos da pasta antiga, em ordem. O `.gitignore` fica. Sem árvore de trabalho ou sem a pasta, nada muda. `prune --older-than` e `capture.mjs run` não mudam.

Testes primeiro, em `review-package.test.mjs` e `capture.test.mjs`: modo `WORKTREE` com e sem pathspec; uso inválido; `.gitignore` criado e `git status --porcelain` e `git ls-files --others --exclude-standard` sem nada de `.pt-review/`; num worktree ligado, o pacote fica sob a raiz dele; base não ancestral sai 1 no modo de commits (C3, já coberto pelo teste existente); `prune` apaga `.pt-review/<prefixo>*` e preserva os de outro prefixo.

Commit: `feat(productivity-tools): E83 pacote da árvore de trabalho em .pt-review`.

### Tarefa 2: Prompts do coordinator.js

`PT/skills/plan-coordinator/workflow/coordinator.js`:

- Auxiliar `gitC()`, junto de `briefOf`, que devolve `git -C ${shq(ROOT)}`; usado em `reviewPrompt`, `preLaunchPrompt` e `finalPrompt`, inclusive nas linhas `Measure:` (`rev-parse HEAD`, `status --porcelain`). Nenhum texto desses prompts deixa `git ` sem `-C` logo depois (reescrever "instead of git diff").
- Auxiliar do comando de pacote, `pkgCmd(base, tip, name)`: `node "<REVIEW_PKG>" <raiz> <base> <tip> <arquivo>`, com `<arquivo>` = `shq` de `<raiz>/.pt-review/<taskId()>-<name>.txt`. Sem `$(`.
- `reviewPrompt`: troca `git diff HEAD -- <paths>` por `pkgCmd('HEAD', 'WORKTREE', 'T<n>')` seguido de `-- <paths>` (sem o `--` quando o passo não tem arquivos), mandando ler o arquivo por `offset`/`limit`; o `status --porcelain` do passo continua.
- `reviewPrompt`, checks: cada linha da saída que começa com `{"tool":"capture"` vai inteira; as demais seguem por `tailOf(..., 600)`.
- `finalPrompt`: o pacote do intervalo passa a `pkgCmd(base, 'HEAD', 'final')`. Com `S.run.commits === 'none'`, acrescenta `pkgCmd('HEAD', 'WORKTREE', 'worktree')` sem pathspec; senão, havendo passo `pass` com `noCommit` e arquivos, o mesmo comando com `--` e os arquivos desses passos, sem repetição; senão, nada. O `ls-files --others` continua. Sai o `evDir` com substituição de comando.
- `implPrompt`: a linha `CAPTURE:` ganha `--brief` antes do `--`.

Testes primeiro, em `flow.test.mjs`: varredura dos três prompts que falha em qualquer `git ` sem `-C` logo depois; plano per-step com passo noCommit com arquivos, conferindo a linha `Diff:`; linha de captura com mais de 600 caracteres inteira no prompt de revisão; todo caminho de evidência nos prompts sob a raiz (inclusive raiz com espaço, entre aspas, C1) e sem `$(`; comando `CAPTURE:` com `--brief`. Reescrever, sem apagar, as asserções de caminho antigo (testes `B2 T5` do CAPTURE e de commits none, e `E41 prefix` do id com `$x` ou `../`).

- `PT/skills/plan-coordinator/references/state.md`, linha da evidência: revisão em `<raiz>/.pt-review/` (`<taskId>-T<n>.txt`, `<taskId>-final.txt`, `<taskId>-worktree.txt`), pasta autoignorada; a evidência de passo segue em `<absolute git-dir>/pt-evidence/`; o `prune --task-prefix` limpa as duas e a varredura de 14 dias vale só para `pt-evidence`.

Orçamento: 88.794 caracteres LF antes; no máximo 90.000 depois, sem mexer no limite do teste. Medir depois da edição; se passar, encurtar o texto novo.

Commit: `feat(productivity-tools): E83 coordinator usa git -C, --brief e pacote em .pt-review`.

### Tarefa 3: Contratos dos revisores, referências e gate

- `PT/agents/final-reviewer.md` e `PT/agents/task-reviewer.md`, seção "Reading a range": o pacote do `review-package.mjs` (comando do prompt; imprime `path`, `sha256` e `lines`), na pasta `.pt-review/` da raiz do repositório, é o arquivo lido por `Read` com `offset`/`limit` de até 400 linhas, citando caminho e sha256; diff e log de intervalo continuam nunca lidos numa saída única de Bash; sem prompt com comando, a saída vai para um arquivo em `.pt-review/`. Regra de falha: citar o erro e o exit; se as refs resolvem, gravar o mesmo intervalo com `git -C <raiz> diff` num arquivo em `.pt-review/` (nome do pacote mais `.diff`, criando a pasta com um `.gitignore` contendo `*` se faltar) e lê-lo do mesmo modo; se não resolvem, devolver um achado de categoria `decisao` com o erro, e nunca aprovar sem ler o diff. A frase final sobre o modo `restricted` do `task-reviewer.md` fica.
- `PT/scripts/agent-contracts.test.mjs`, primeiro: trocar as asserções de `pt-evidence/review/` e `--absolute-git-dir` por asserções de `.pt-review/`, do arquivo de pacote e da regra de falha.
- `PT/README.md`, "Open gaps": um item em inglês dizendo que as mudanças do E83 (git com `-C`, `--brief`, linha JSON da captura inteira, pacote de revisão de passo e da árvore em `.pt-review/`, diff noCommit ao revisor final) não foram portadas ao `coordinator-agy.py` (C3a, DEC-004).
- Fechar com o lint do plugin e o gate do card.

Commit: `docs(productivity-tools): E83 contratos de revisão e lacuna agy`.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E83",
  "title": "plan-coordinator alinhado ao caminho corrigido",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-8-0/",
  "constraints": [
    "coordinator.js não passa de 90.000 caracteres LF; o limite do flow.test.mjs não sobe.",
    "Não alterar coordinator-agy.py, roadmap-release.js nem tools/measure/arms.",
    "Não apagar teste: asserções de caminho antigo são reescritas.",
    "Não rodar a suíte inteira no Windows; gate do card: node tools/gate/linux-run.mjs.",
    "Repositório público: nenhum caminho de perfil de usuário em arquivo do repositório.",
    "Sem bump de versão nesta branch."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "Pacote da árvore de trabalho e limpeza de .pt-review",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/scripts/review-package.mjs",
          "plugins/productivity-tools/scripts/capture.mjs"
        ],
        "test": [
          "plugins/productivity-tools/scripts/review-package.test.mjs",
          "plugins/productivity-tools/scripts/capture.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "node review-package.mjs <repo> <base> WORKTREE <out> [-- <arquivo>...]",
        "capture.mjs prune --task-prefix <p> limpa <raiz>/.pt-review/<p>*"
      ],
      "consumes": [],
      "covers": ["AC5", "C2", "C3"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 0, "reasoning": 1, "blast": 1, "verifiability": 0 },
      "checks": [
        { "cmd": "node --test plugins/productivity-tools/scripts/review-package.test.mjs plugins/productivity-tools/scripts/capture.test.mjs", "expect": "exit 0" }
      ]
    },
    {
      "n": 2,
      "title": "Prompts do coordinator.js",
      "deps": [1],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js",
          "plugins/productivity-tools/skills/plan-coordinator/references/state.md"
        ],
        "test": ["plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs"]
      },
      "writes": [],
      "produces": [],
      "consumes": [
        { "task": 1, "sig": "node review-package.mjs <repo> <base> WORKTREE <out> [-- <arquivo>...]" }
      ],
      "covers": ["AC1", "AC2", "AC3", "AC5", "AC6", "C1"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 0, "reasoning": 1, "blast": 1, "verifiability": 0 },
      "checks": [
        { "cmd": "node --test plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs", "expect": "exit 0" },
        { "cmd": "node --test plugins/productivity-tools/skills/plan-coordinator/workflow/size.test.mjs plugins/productivity-tools/scripts/agy-bridge.test.mjs", "expect": "exit 0" },
        { "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js", "expect": "exit 0" }
      ]
    },
    {
      "n": 3,
      "title": "Contratos dos revisores, referências e gate",
      "deps": [1, 2],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/agents/final-reviewer.md",
          "plugins/productivity-tools/agents/task-reviewer.md",
          "plugins/productivity-tools/README.md"
        ],
        "test": ["plugins/productivity-tools/scripts/agent-contracts.test.mjs"]
      },
      "writes": [],
      "produces": [],
      "consumes": [
        { "task": 1, "sig": "capture.mjs prune --task-prefix <p> limpa <raiz>/.pt-review/<p>*" }
      ],
      "covers": ["AC4", "AC7", "C3"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 0, "reasoning": 1, "blast": 1, "verifiability": 1 },
      "checks": [
        { "cmd": "node --test plugins/productivity-tools/scripts/agent-contracts.test.mjs", "expect": "exit 0" },
        { "cmd": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools", "expect": "exit 0" },
        { "cmd": "node tools/gate/linux-run.mjs", "expect": "exit 0" }
      ]
    }
  ],
  "evidence": [
    { "ac": "AC1", "kind": "test", "command": "node --test plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs", "external": false, "externalDedupe": null, "blq": null },
    { "ac": "AC2", "kind": "test", "command": "node --test plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs", "external": false, "externalDedupe": null, "blq": null },
    { "ac": "AC3", "kind": "test", "command": "node --test plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs", "external": false, "externalDedupe": null, "blq": null },
    { "ac": "AC4", "kind": "test", "command": "node --test plugins/productivity-tools/scripts/agent-contracts.test.mjs", "external": false, "externalDedupe": null, "blq": null },
    { "ac": "AC5", "kind": "test", "command": "node --test plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs", "external": false, "externalDedupe": null, "blq": null },
    { "ac": "AC6", "kind": "test", "command": "node --test plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs", "external": false, "externalDedupe": null, "blq": null },
    { "ac": "AC7", "kind": "human", "command": null, "external": false, "externalDedupe": null, "blq": null }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Como o trabalho é dividido dentro do limite de três tarefas?",
      "decision": "Scripts de evidência, depois coordinator.js, depois contratos, documentação e gate do card.",
      "basis": "Nota do dono: plano enxuto, no máximo 3 tarefas; o coordinator.js consome a forma de comando que a primeira tarefa entrega.",
      "alternative": "Uma tarefa por critério de aceite.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Qual a forma do argumento WORKTREE e do -- no review-package.mjs?",
      "decision": "WORKTREE ocupa o lugar da ponta; o -- com ao menos um arquivo é opcional e só vale nesse modo; o modo de commits segue com 4 argumentos.",
      "basis": "Spec, AC2, R2 e Deixado para o plano.",
      "alternative": "Uma flag separada para a árvore de trabalho.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Qual o nome e a posição dos auxiliares no coordinator.js?",
      "decision": "gitC() e pkgCmd(base, tip, name), junto de briefOf.",
      "basis": "Um ponto único para o git -C e para a pasta de evidência paga os caracteres do limite.",
      "alternative": "Repetir o texto em cada prompt.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Que nome leva o diff gravado à mão quando o review-package.mjs falha?",
      "decision": "O nome do pacote do prompt mais o sufixo .diff, em .pt-review/.",
      "basis": "Mantém o prefixo do plano e o resto sem hífen, então o prune do fim do plano o apaga.",
      "alternative": "Nome livre escolhido pelo revisor.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
