# Plano E96 -- Operador vê o progresso e o preflight avisa antes

Spec: `spec.md` nesta pasta. Trabalho somente no worktree do card (branch `e96-operador`). Os caminhos abaixo são relativos à raiz do worktree; `PT` abrevia `plugins/productivity-tools`.

## Ordem e dependências

T1 (peça 5), T2 (AC2), T3 (AC1), T4 (peça 4, depois de T3 porque as duas editam `references/state.md`) e T5 (AC3 e AC4, por último: depende de T2, que edita o mesmo `preflight.mjs`, e de T1 e T4, porque fecha com os gates do card). A T5 tem cinco arquivos (aviso `task-too-wide` aceito, R13).

## Risco e portão de revisão

T5 persiste uma declaração de permissões: é decisão de segurança, risco alto. A T5 só é integrada depois de revisão no nível opus ou acima, que confere uma a uma: R4 (qualquer dúvida devolve `null`; nunca amplia o declarado), R5 (`agy` nunca gravado), R11 e R12 do bloco de dados, o lugar da gravação contra a DEC-050 (AC4) e a ausência de escrita em configuração do Claude ou em arquivo do repositório. O `digest` com `fnv1a` detecta corrupção e edição descuidada; não é autenticação, e o revisor trata o arquivo como entrada não confiável.

## Evidência do AC4

O AC4 é condicional. A spec grava em `<git-common-dir>/pt-declared-permissions.json`, fora da configuração do Claude e do repositório (DEC-050), logo a condição do critério não se aplica e nada espera o dono. A evidência é humana: o revisor confere no merge a DEC-050 em `docs/plans/roadmap-pos-2-8-0/decisions.md` contra o caminho que o código grava. Se a execução precisar de outro lugar, a gravação espera DEC nova (REQ-065).

## Tarefas

### Tarefa 1: commit-step.mjs com caminhos literais

Teste primeiro em `PT/skills/plan-coordinator/workflow/flow.test.mjs`, junto dos testes E72, pelos helpers de `flow.test.mjs:861-870` (`commitStep`, `put`, `commitAll`, `countCommits`): criar e commitar `a1.txt` e `a[1].txt`, modificar os dois, chamar o passo que lista só `a[1].txt`; esperar `ok`, `committed: true`, `git show --name-only` do sha só com `a[1].txt` e `a1.txt` ainda modificado no `git status --porcelain`. Ver falhar.

Depois, em `PT/skills/plan-coordinator/scripts/commit-step.mjs:37-47`, as três chamadas `status`, `add` e `commit` passam a rodar como `git --literal-pathspecs -C <root> ...`. `log` e `rev-parse` não recebem arquivos e ficam como estão. Ver passar.

Commit: `fix(productivity-tools): commit-step passa os arquivos ao git como caminhos literais (E96)`.

### Tarefa 2: Aviso de tests/ ausente no preflight

Testes primeiro em `PT/skills/roadmap-release/scripts/preflight.test.mjs`, com o helper `repoWithRoadmap` (`preflight.test.mjs:203-220`) e um `release.config.json` próprio: gate `kind: 'tests'` com `node --test tests/` sem a pasta (um aviso); com a pasta (nenhum); mesmo comando em gate `kind: 'exit'` (nenhum); gate com `invariant` (nenhum); `npm test` e `node --test "plugins/**/*.test.mjs"` (nenhum, C2). Cobrir também pedaço entre aspas com `./` inicial. Conferir que `errors` não muda por causa do aviso. Ver falhar.

Implementar em `PT/skills/roadmap-release/scripts/preflight.mjs`, dentro do bloco de config válida (`preflight.mjs:709-744`), para cada gate `kind: 'tests'` sem `invariant` (mesmo filtro de `roadmap-release.js:300-305`, sem editar o `.js`): partir `cmd` em espaços; de cada pedaço tirar aspas das pontas e `./` iniciais; cita pasta o pedaço igual a `tests` ou iniciado por `tests/` ou `test/`, e a pasta é o primeiro segmento. Se ela não é diretório em `root` (`preflight.mjs:659`), acrescentar a `warnings`, uma vez por gate e pasta, o texto exato: `gate <nome>: its command cites <seg>/, but <root>/<seg> does not exist, so the gate would measure 0 tests and fail any deliverable that adds none` (`<root>` com `/`). Ver passar.

Commit: `feat(productivity-tools): preflight avisa quando um gate de testes cita pasta ausente (E96)`.

### Tarefa 3: progress.mjs show --current

Teste primeiro em `PT/skills/plan-coordinator/scripts/progress.test.mjs`, ao lado de `progress.test.mjs:1045-1052`: `init`, `apply approve-map` e `apply launch` com passos da onda 1 (lidos do estado gravado); `show <progress.json> --current --json` devolve `run.wave` 1 e os passos lançados em `current`; os bytes e o `mtime` de `progress.json` são iguais antes e depois e não há arquivo `.progress-*.tmp` na pasta. Cobrir: sem `--json`, a linha `Execução:` e a tabela só com os passos filtrados; um passo de outra onda em `waiting-manual` (estado editado no sandbox) aparece; nenhum passo atual imprime a linha `Execução:` e o cabeçalho; `show --json` sem `--current` sai 2. O teste atual de `show` sem flags não muda. Ver falhar.

Implementar em `PT/skills/plan-coordinator/scripts/progress.mjs`: o parse de `show` (`progress.mjs:279`) aceita as flags `--current` e `--json`; no ramo `show` (`progress.mjs:377-384`), com `--current`, entram os passos com `s.wave === state.run.wave` ou status `launched`, `review-owed` ou `waiting-manual`. Sem `--json`: mesma linha e mesma tabela de hoje, filtrada. Com `--json`: uma linha só (sem indentação) `{tool:'progress', command:'show', path, ok:true, run:{status, wave}, current:[{n, title, wave, status, attempts, sha}], errors:[], warnings:[]}`; os campos e a ordem são os do `result` (`progress.mjs:291-294`), que hoje indenta com 2, então o helper ganha o modo compacto sem mudar a saída dos outros comandos; `sha` ausente é `null`. `show` sem flags fica igual. Citar a opção na linha de uso (`progress.mjs:23`) e em `PT/skills/plan-coordinator/references/state.md:3`. Não editar o SKILL.md do plan-coordinator, `coordinator.js` nem `lib/progress-state.mjs`. Ver passar.

Commit: `feat(productivity-tools): progress show --current mostra a onda e os passos em curso (E96)`.

### Tarefa 4: prune --older-than alcança .pt-review/

Testes primeiro em `PT/scripts/capture.test.mjs`, ao lado de `capture.test.mjs:1318-1352`: com `.gitignore` de conteúdo `*`, arquivo antigo direto sai e entra em `removedReview`, arquivo novo, `.gitignore` antigo e arquivo antigo em subpasta ficam; a partir de uma subpasta do repositório funciona igual; pasta sem `.gitignore`, com outro conteúdo, ou `.pt-review` como link (criar com tipo `junction`) não perde nada (C6); link simbólico dentro da pasta não é seguido nem apagado (pular só se o sistema recusar criar o link); `cwd` dentro de `.git` não muda nada; com nomes demais a linha cabe em `MAX_COPY_BYTES`, com `removedReviewCut` e `digest` válido. Ver falhar.

Implementar em `PT/scripts/capture.mjs`, no ramo `--older-than` de `runPrune` (`capture.mjs:213-220`), com a mesma data de corte, uma função própria (não reusar `sweep`, `capture.mjs:385-401`) sobre `<show-toplevel>/.pt-review/`: `lstat` da pasta é diretório e não link; `.gitignore` é arquivo comum no `lstat` e seu conteúdo sem espaços nas pontas é `*` (marca de `review-package.mjs:36`); só entradas diretas que no `lstat` são arquivo comum; nunca o `.gitignore` (no win32 sem distinguir caixa), nunca subpasta. `removedReview` (e `removedReviewCut`) só aparece na saída quando houve remoção, para manter a linha de hoje (`capture.test.mjs:588` e `:763`). No corte, `removed` encolhe primeiro e `removedReview` só se ainda passar, ambos por `fitCount` (`capture.mjs:291-300`). `run` e `prune --task-prefix` não mudam. Atualizar o cabeçalho (`capture.mjs:18-28`) e `PT/skills/plan-coordinator/references/state.md:79`. Ver passar.

Commit: `fix(productivity-tools): prune --older-than varre .pt-review por idade, com guarda (E96)`.

### Tarefa 5: Declaração de permissões persistida no diretório git comum

Testes primeiro em `PT/skills/roadmap-release/scripts/preflight.test.mjs`. As duas chamadas de cada caso usam o mesmo `home` e `configDir: null` (por `runPreflight`) ou o mesmo `HOME`/`USERPROFILE` sem `CLAUDE_CONFIG_DIR` (pelo CLI; o `cliJson` de `preflight.test.mjs:822-825` cria um `HOME` novo a cada chamada e não serve). Casos:

- declara com regra faltante e roda sem a flag: mesmo `permissionsDeclared`, `permissionsSource: 'stored'`, `permissionsDeclaredAt` preenchido; o arquivo está no diretório comum (também rodando de um worktree ligado), `git status --porcelain` vazio, nenhum `settings*.json` criado, nenhum temporário sobrando;
- cada dúvida devolve `null`, `permissionsSource: null` e o aviso do motivo, sem apagar nem regravar o arquivo: JSON corrompido, `digest` errado, 8 dias, `declaredAt` no futuro além de 5 minutos (C4), outro `HOME`, regra faltante nova (C3), pasta faltante nova, repositório diferente, config com `errors`;
- regra que faltava e deixou de faltar: continua valendo;
- `--forget-permissions` apaga só o arquivo e devolve `null`, também junto de `--declare-permissions`;
- texto `agy` volta como `permissionsSource: 'flag'` e não é gravado nem apaga um arquivo existente;
- flag vazia devolve `null` e não lê nem grava;
- falha de gravação (um diretório no lugar do arquivo) vira aviso e a declaração vale nesta execução;
- sem arquivo: `null` sem aviso.

Ver falhar.

Implementar em `PT/skills/roadmap-release/scripts/preflight.mjs`, em `runPreflight` (`preflight.mjs:656`), depois de `missing` e `missingD` (`preflight.mjs:734-752`):

- opções novas `forgetPermissions = false` e `now = Date.now()` (milissegundos);
- diretório pelo `git rev-parse --path-format=absolute --git-common-dir` de `mainCheckout` (`preflight.mjs:340-345`), sem fallback: fora de git não há leitura nem gravação (na gravação, aviso);
- arquivo `pt-declared-permissions.json`: `{schema:'declared-permissions/1', declaredAt, text, repo, env:{platform, config}, unmet:{rules, dirs}, digest}`, com `repo = fnv1a(<diretório comum com />)`, `config = fnv1a(userBase)` e `digest = fnv1a(JSON.stringify(canon(<resto>)))`;
- gravação por temporário no mesmo diretório (flag `wx`) e `renameSync`; em falha, remover o temporário;
- leitura só de arquivo comum (`lstat`), com todas as conferências de R4 da spec;
- resultado ganha `permissionsSource` (`'flag'`, `'stored'` ou `null`) e `permissionsDeclaredAt` (data quando `'stored'`, senão `null`);
- CLI (`preflight.mjs:821-834`): `--forget-permissions` é flag sem valor, retirada de `argv` depois de `--declare-permissions` e antes de ler a pasta; entra na linha de uso (`preflight.mjs:832`).

Textos exatos dos avisos:

- dúvida: `stored permission declaration ignored: <motivo>; declare again with --declare-permissions "<text>"`, com `<motivo>` igual a `the file is not readable JSON`, `unknown schema`, `digest does not match`, `it holds no usable text`, `declaredAt is not a valid date`, `it is older than 7 days (declared <data>)`, `declaredAt is in the future (<data>)`, `it was made for another repository`, `it was made in another environment (platform or Claude configuration folder)`, `it does not cover the missing rule(s) <lista>`, `it does not cover the missing folder(s) <lista>` ou `the permission rules were not computed in this run`;
- gravação: `permission declaration not stored: <causa>; it applies to this run only`;
- as duas flags juntas: `--forget-permissions wins over --declare-permissions: the stored declaration was removed and none applies to this run`;
- falha ao apagar: `stored permission declaration not removed: <causa>`.

Documentação: comentário de cabeçalho (`preflight.mjs:2-3`; deixa de dizer "Read-only: it never writes any file or setting" e passa a dizer que só grava a declaração no diretório git comum e nunca uma configuração); `PT/skills/roadmap-release/SKILL.md:30` (campos novos dentro das chaves da lista de saída, mantendo `trailer`; "never writes anything" passa a dizer que só grava a declaração no diretório git comum; `--forget-permissions`) e `:34` (declaração `stored` vale como a da flag e o relatório cita a data; manter as frases conferidas por `workflow/docs.test.mjs:63-73`); `references/config.md:61-63`; `references/operator.md:79` (manter `--declare-permissions`, `docs.test.mjs:45-51`). Registrar validade de 7 dias, o que invalida, `agy` e como esquecer. Não editar `roadmap-release.js` nem `roadmap-release-agy.py`; o frontmatter do SKILL.md não muda.

Ver passar e rodar os gates do card (G10, G2, G5). G5 sai 0 sem mudança de lib; `roadmap-release.js` e `coordinator.js` não aparecem no diff.

Commit: `feat(productivity-tools): preflight persiste a declaração de permissões no diretório git comum (E96)`.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E96",
  "title": "Operador vê o progresso e o preflight avisa antes",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-8-0/",
  "constraints": [
    "Trabalhar somente no worktree do card, na branch e96-operador.",
    "Testes das tarefas num container Linux: node tools/gate/linux-run.mjs seguido do arquivo ou glob entre aspas (DEC-037, DEC-038).",
    "Gates do card: G10 (node tools/gate/linux-run.mjs, suíte inteira), G2 e G5.",
    "roadmap-release.js, roadmap-release-agy.py, coordinator.js, coordinator-agy.py e lib/progress-state.mjs não mudam (DEC-050, DEC-042, DEC-057).",
    "Não editar o SKILL.md do plan-coordinator nem a pasta do roadmap.",
    "A declaração de permissões nunca é gravada em configuração do Claude nem em arquivo do repositório (DEC-050, REQ-065).",
    "Mensagens de commit sem a linha Claude-Session.",
    "Repositório público: nenhum caminho de perfil de usuário nem nome de outro projeto em arquivo versionado.",
    "Sem push, tag, bump de versão, uso do CLI agy nem gasto."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "commit-step.mjs com caminhos literais",
      "deps": [],
      "files": {
        "create": [],
        "modify": ["plugins/productivity-tools/skills/plan-coordinator/scripts/commit-step.mjs"],
        "test": ["plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs"]
      },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": ["C7"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 0, "reasoning": 0, "blast": 1, "verifiability": 0 },
      "checks": [
        { "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs\"", "expect": "exit 0" }
      ]
    },
    {
      "n": 2,
      "title": "Aviso de tests/ ausente no preflight",
      "deps": [],
      "files": {
        "create": [],
        "modify": ["plugins/productivity-tools/skills/roadmap-release/scripts/preflight.mjs"],
        "test": ["plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs"]
      },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": ["AC2", "C2"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 0, "reasoning": 1, "blast": 0, "verifiability": 0 },
      "checks": [
        { "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs\"", "expect": "exit 0" }
      ]
    },
    {
      "n": 3,
      "title": "progress.mjs show --current",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/plan-coordinator/scripts/progress.mjs",
          "plugins/productivity-tools/skills/plan-coordinator/references/state.md"
        ],
        "test": ["plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs"]
      },
      "writes": [],
      "produces": ["progress.mjs show <progress.json> [--current [--json]]"],
      "consumes": [],
      "covers": ["AC1"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 0, "reasoning": 1, "blast": 0, "verifiability": 0 },
      "checks": [
        { "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs\"", "expect": "exit 0" },
        { "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/scripts/independence.test.mjs\"", "expect": "exit 0" },
        { "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/skills/plan-coordinator/scripts/prose-budget.test.mjs\"", "expect": "exit 0" }
      ]
    },
    {
      "n": 4,
      "title": "prune --older-than alcança .pt-review/",
      "deps": [3],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/scripts/capture.mjs",
          "plugins/productivity-tools/skills/plan-coordinator/references/state.md"
        ],
        "test": ["plugins/productivity-tools/scripts/capture.test.mjs"]
      },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": ["C6"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 0, "reasoning": 1, "blast": 1, "verifiability": 0 },
      "checks": [
        { "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/scripts/capture.test.mjs\"", "expect": "exit 0" },
        { "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/scripts/copy-budget.test.mjs\"", "expect": "exit 0" }
      ]
    },
    {
      "n": 5,
      "title": "Declaração de permissões persistida no diretório git comum",
      "deps": [1, 2, 4],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/scripts/preflight.mjs",
          "plugins/productivity-tools/skills/roadmap-release/SKILL.md",
          "plugins/productivity-tools/skills/roadmap-release/references/config.md",
          "plugins/productivity-tools/skills/roadmap-release/references/operator.md"
        ],
        "test": ["plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs"]
      },
      "writes": [],
      "produces": ["runPreflight(folder, { forgetPermissions, now }) -> { permissionsDeclared, permissionsSource, permissionsDeclaredAt }"],
      "consumes": [],
      "covers": ["AC3", "AC4", "C3", "C4"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 1, "reasoning": 2, "blast": 2, "verifiability": 1 },
      "checks": [
        { "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs\"", "expect": "exit 0" },
        { "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs\"", "expect": "exit 0" },
        { "cmd": "node tools/gate/linux-run.mjs", "expect": "exit 0" },
        { "cmd": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools", "expect": "exit 0" },
        { "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js", "expect": "exit 0" }
      ]
    }
  ],
  "evidence": [
    {
      "ac": "AC1",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC3",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC4",
      "kind": "human",
      "command": null,
      "external": false,
      "externalDedupe": null,
      "blq": null
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Como dividir e ordenar o trabalho em no máximo 5 tarefas?",
      "decision": "Uma tarefa por peça: commit-step, aviso de tests/, show --current, limpeza de .pt-review/ e persistência com a documentação dela; a última roda os gates do card.",
      "basis": "Ordem sugerida na spec com a documentação junto de cada peça; limite de 5 tarefas do ownerNote.",
      "alternative": "Uma tarefa só de documentação no fim.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Como marcar o risco e o portão de revisão da persistência de permissões?",
      "decision": "A tarefa 5 é de risco alto no score e só é integrada depois de revisão no nível opus ou acima, com a lista de conferências da seção de risco do plano.",
      "basis": "ownerNote: persistir permissão é decisão de segurança.",
      "alternative": "Revisão no nível padrão.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "O AC4 espera autorização do dono?",
      "decision": "Não: a gravação fica no diretório git comum, e o revisor confere a DEC-050 no merge. Outro lugar exige DEC nova antes de gravar.",
      "basis": "A condição do critério só vale para configuração do Claude ou do repositório; DEC-050 e REQ-065.",
      "alternative": "Parar o card à espera do dono.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "O que faz show --json sem --current, e show --current sem passo em curso?",
      "decision": "show --json sem --current é uso inválido (saída 2), como hoje; sem passo em curso, sem --json, sai a linha Execução e o cabeçalho da tabela, e com --json, current vazio.",
      "basis": "A spec pede --json com --current e show sem flags igual; deixou o cabeçalho para o plano.",
      "alternative": "Dar a show --json a lista de todos os passos, ou omitir o cabeçalho.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Quando removedReview aparece na saída de prune --older-than?",
      "decision": "Só quando algum arquivo de .pt-review/ foi apagado; no corte, removed encolhe antes de removedReview.",
      "basis": "Os testes em capture.test.mjs:588 e :763 conferem a linha e o digest sem o campo; a spec diz que sem a marca nada muda.",
      "alternative": "Emitir sempre removedReview, mesmo vazio, e ajustar os testes.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "O que faz a flag --declare-permissions com texto vazio?",
      "decision": "Devolve permissionsDeclared null e não lê nem grava o arquivo.",
      "basis": "A spec só lê sem a flag e só grava com texto não vazio; na dúvida volta a exigir a declaração.",
      "alternative": "Tratar a flag vazia como ausente e ler o arquivo.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R7",
      "question": "E --forget-permissions junto de --declare-permissions?",
      "decision": "Esquecer vence: apaga o arquivo, nada é gravado, nenhuma declaração vale na execução e um aviso diz isso.",
      "basis": "A spec diz que com --forget-permissions a execução segue sem declaração; é a leitura mais restritiva.",
      "alternative": "Apagar e gravar o texto novo.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R8",
      "question": "O que fazer com a declaração quando as regras faltantes não foram calculadas (config com erros)?",
      "decision": "Com a flag, o texto vale para a execução mas não é gravado, com aviso; sem a flag, um arquivo existente é ignorado com aviso.",
      "basis": "Sem a lista de regras faltantes não há como conferir que a declaração gravada não amplia o declarado (preflight.mjs:709).",
      "alternative": "Gravar com listas vazias e aceitar a leitura.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R9",
      "question": "Como ler o arquivo gravado sem confiar nele?",
      "decision": "Só arquivo comum no lstat; texto vazio ou agy, lista com forma errada ou qualquer conferência falha vale como dúvida; o arquivo não é apagado nem regravado na dúvida.",
      "basis": "C4 da spec e R5 dela (agy nunca gravado); o digest fnv1a não autentica quem escreveu.",
      "alternative": "Seguir link e apagar o arquivo inválido.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R10",
      "question": "Quais os textos dos avisos de dúvida da declaração?",
      "decision": "Um prefixo e um fim fixos, com um motivo por conferência, na lista da tarefa 5, em inglês como os demais avisos do preflight.",
      "basis": "A spec deixa o texto para o plano.",
      "alternative": "Um aviso genérico único.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R11",
      "question": "A flag agy apaga uma declaração gravada?",
      "decision": "Não grava nem apaga; vale só para a execução, com permissionsSource flag.",
      "basis": "R5 da spec: o texto agy nunca é gravado; apagar não é pedido.",
      "alternative": "Apagar o arquivo em execuções agy.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R12",
      "question": "O que compõe as listas conferidas contra unmet?",
      "decision": "missingRules e missingDirs como saem no resultado (a pasta ausente já substituída por wtRoot), comparados por texto exato; wtRoot diferente do declarado vira dúvida.",
      "basis": "Nunca ampliar o declarado (R4 da spec).",
      "alternative": "Normalizar caminhos antes de comparar.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R13",
      "question": "A tarefa 5 com cinco arquivos deve ser dividida?",
      "decision": "Não: a persistência e a documentação dela ficam numa tarefa só; o aviso task-too-wide é aceito.",
      "basis": "O ownerNote limita a 5 tarefas, e três dos arquivos são frases de documentação do mesmo comportamento, revistas no mesmo portão.",
      "alternative": "Sexta tarefa só de documentação, ou juntar duas peças sem relação para abrir a vaga.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
