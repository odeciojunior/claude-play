# Plano E63 -- Paridade agy: captura e pacote de revisão

Spec: `docs/plans/pos-2-7-0-E63/spec.md`. Tudo sai em Python, testes, README e `agents/implementer.md`; `roadmap-release.js` e `coordinator.js` não mudam (R1 da spec). As seções "AC", "R" e "C" citadas abaixo são as da spec.

Caminhos usados abaixo (relativos à raiz do worktree):

- `RR` = `plugins/productivity-tools/skills/roadmap-release/workflow`
- `CO` = `plugins/productivity-tools/skills/plan-coordinator/workflow`

Regras de execução para todas as tarefas:

- Teste primeiro: escrever o teste, ver falhar, implementar, ver passar. Commit da tarefa: `E63 T<n>: <resumo>`, só com os arquivos da tarefa.
- O arquivo `RR/roadmap-release-agy.test.mjs` inteiro passa do limite do agente: rodar só os checks filtrados da tarefa. Cada check exige um mínimo de testes passando, porque um filtro que não casa nada passa em silêncio. Suíte pulada por falta de Python não conta.
- Todo teste novo começa com o prefixo indicado na tarefa, para o filtro casar.
- Nas Tarefas 1 a 3, toda asserção sobre `calls[].files` monta os caminhos com `/` (o `git rev-parse` já devolve `D:/...`) e exige `files.length >= 1` e tamanho maior que zero.

## Tarefas

### Tarefa 1: Driver de teste do release agy com captura real e registro de processos

Só `RR/roadmap-release-agy.test.mjs`; nenhum comportamento do `.py` muda.

No `DRIVER`:

- Guardar `_orig_run = subprocess.run` e trocar `subprocess.run` por um registrador (antes do `exec` do script), que acrescenta o argv à lista `procs` e chama o original. Os efeitos do próprio driver usam `_orig_run` e não entram em `procs`.
- `answer(role, prompt)` passa a receber o prompt.
- Efeito novo em `$effects`: `{ capture: { cwd, k, bash, report?, prefix?, edit? } }`. O driver lê do prompt a linha `CAPTURE: node "<capture.mjs>" run --nonce <prefixo><k> --task <id>`; roda `node <capture.mjs> run --nonce <prefix ou prefixo do prompt><k> --task <id> --cwd <cwd> --brief --bash <bash>` com `_orig_run`, sem `check` (a rodada vermelha é esperada). Com `report` diferente de `false`, acrescenta a uma cópia profunda de `$value`, em `checks`, `{ command: <bash>, output: <linha impressa sem espaços finais>, exit }`. `edit: [de, para]` troca o texto da linha antes de devolvê-la. Sem linha `CAPTURE:` no prompt, o efeito levanta erro.
- Cada registro de `calls` ganha `files`: para cada caminho absoluto citado no prompt que casa `(?:[A-Za-z]:)?/[^\s"'()]*pt-evidence/review/[A-Za-z0-9._-]+\.(?:txt|diff)`, o tamanho no momento da chamada, ou -1 se não existe.
- O arquivo de saída grava também `procs`; `runWorkflow` o devolve.

Teste novo `E63 driver: ...`, em modo snippet: um repositório git temporário, uma resposta simulada com efeito `capture` e um prompt com a linha `CAPTURE:` (o prompt inclui "Do not spawn subagents"). Confere o check acrescentado (JSON com `tool: capture`, exit da rodada), o tamanho registrado de um arquivo citado em `pt-evidence/review/` e que `procs` contém um subprocesso do script e não o do efeito.

Os testes existentes ficam iguais.

### Tarefa 2: Linha CAPTURE no implementador do release agy e par do test-first

`RR/roadmap-release-agy.py` e `RR/roadmap-release-agy.test.mjs`. O cap no `testFirstGap` e a troca dos fixtures ficam nesta mesma tarefa.

No `.py`:

- `run_impl` (`:1499-1501`) passa a `ctx_for` `capture={'path': R.root + '/scripts/capture.mjs', 'noncePrefix': '<R.run_tag>:<E>:T<n>:', 'task': '<E>-T<n>'}`. Os prompts de `task-fix` e das correções ficam sem `CAPTURE:`.
- Em `:1534`: `pure('testFirstGap(p.t, p.i, p.r, p.cap)', ...)` com `cap={'noncePrefix': prefixo}`.
- Se houver falta, uma única vez por subprocesso: `node <R.root>/scripts/capture.mjs pairs --nonce <R.run_tag>:<E>:pairs-T<n>-1 --task <E>-T<n> --prefix <R.run_tag>:<E>:T<n>: --cwd <wt>`. A saída vale só se `checkCapture(raw, { nonce }).ok` (pelo `pure`), `command == 'pairs'` e `task == '<E>-T<n>'`. Com `pair is True`, a falta some. Saída ilegível mantém a falta.

No teste:

- Helper `tfCommit(wt, probe, files, subject)`: efeito `capture` k=1 com `test -f <probe>` (vermelho), os efeitos de `commitEffects`, efeito `capture` k=2 com o mesmo comando (verde). `runResponses` usa o helper em T1 (`src/s1.mjs`) e T2 (`src/s2.mjs`), e o `implementer` do teste `T7 conflict` também. `IMPL_DONE` passa a nascer com `checks: []`; `CHECKS_FIRST` sai (é fixture, não asserção). Nenhum teste e nenhum assert sai ou fica mais frouxo.
- `E63 AC4 impl: ...`: o prompt do implementador tem `CAPTURE:`, `--brief`, `--task E1-T1` e o prefixo `:E1:T1:`; o prompt de `task-fix` não tem `CAPTURE:`.
- `E63 AC5 pairs: ...` (passa): as duas rodadas reais com `report: false` e checks sem linha de captura; a tarefa passa e `procs` mostra `capture.mjs pairs` com `--task E1-T1`.
- `E63 AC5 pairs: ...` (falha, C2): só capturas com `prefix` de outro token (`deadbeef:E1:T1:`) e `report: false`; a entrega falha com `test-first without a failing capture line`.

### Tarefa 3: Releitura por capture.mjs line dos checks do implementador

`RR/roadmap-release-agy.py` e `RR/roadmap-release-agy.test.mjs`.

No `.py`, um método de `Deliverable` aplicado a `impl['checks']` logo depois do retorno do implementador (tarefa não retomada), antes do `testFirstGap` e da revisão:

- Só é candidato o check cujo `output` é JSON objeto com `tool == 'capture'` e `nonce` texto que casa inteiro `[A-Za-z0-9:._@-]{1,160}` e começa por `<R.run_tag>:<E>:T<n>:`. A validação é em Python, antes de qualquer subprocesso.
- Candidato que falha em `checkCapture(output, { noncePrefix })`: rodar `capture.mjs line --nonce <nonce da linha> --task <E>-T<n> --cwd <wt>`. Se a reimpressão confere com `checkCapture(raw, { nonce })`, ela troca `output` e `exit`; senão o check fica como veio.
- JSON quebrado: o check fica como veio.

Testes:

- `E63 AC5 line: ...` (C1): `edit` troca `"path":"` por `"path":"X`; `procs` mostra `capture.mjs line` e o prompt do `task-reviewer` mostra o `path:` relido, sem o `X`.
- `E63 AC5 line: ...` (JSON quebrado): `edit` quebra o JSON; `procs` não tem `capture.mjs line` e o test-first passa pelo `pairs`.
- `E63 AC5 DEC-019: ...` (estático, sem Python): (1) os corpos de `load_spec`, `load_plan` e `measure_defs` usam `run_cli` ou `sh` e não citam `capture.mjs`; (2) o `.py` não tem `tailCut` nem linha que junte `capture` e uma ocorrência da regex `\btail\b` (os nomes `tail_text` e `tail_of` do `.py` não casam); (3) cada argumento `'slice'` que venha a aparecer junto de `capture.mjs` precisa de `'--sha'` e `[:12]` no mesmo comando.

### Tarefa 4: Linha CAPTURE e checks conferidos no coordinator-agy

`CO/coordinator-agy.py` e `CO/coordinator-agy.test.mjs`.

No `.py`:

- `task_id()` e `nonce_id()`: o mesmo cálculo de `taskId`/`nonceId` (`coordinator.js:1330-1332`), avaliado em Node por `lib(...)` (saneamento, corte em 55, `_`, `fnv1a(id|path)`).
- `impl_prompt`: depois do HANDOFF, `CAPTURE: node "<PLUGIN>/scripts/capture.mjs" run --nonce <RUN_TAG>:<nonce_id>:T<n>:<k> --task <task_id>-T<n> --cwd <shq(ROOT)> --brief -- <command>` (também no modo de correção, como no `coordinator.js`).
- Checks do `review_prompt`: porte pequeno do `fmtChecks`. Quando `checkCapture` da lib confere o `output` com `noncePrefix` `<RUN_TAG>:<nonce_id>:T<n>:`, mostrar `$ <command>`, `exit` da linha, `path:`, `sha256:` e `output: read the file at path (Read, offset/limit)`. Senão, como hoje (`tail_of(output, 600)`).

No teste: o `HARNESS` ganha o cenário `capture`, em que o implementador simulado lê a linha `CAPTURE:` do prompt, roda o `capture.mjs` de verdade (`-- node -e "process.exit(0)"`) com o processo original e devolve a linha como `output`. Teste `E63 AC1 capture: ...`: o implementador tem `CAPTURE:` com `--brief` e `--task`; o prompt do `task-reviewer` mostra `path:`, `sha256:` e a frase de leitura. Sem o cenário, o check simples continua aparecendo com a saída.

### Tarefa 5: Diff do passo, pacote do revisor final e prune no coordinator-agy

`CO/coordinator-agy.py` e `CO/coordinator-agy.test.mjs`.

`review_prompt` (R4):

- Passo com arquivos: `git diff HEAD -- <arquivos>` por subprocesso, gravado em `<git-dir absoluto>/pt-evidence/review/<task_id>-T<n>.diff` (`os.makedirs` e escrita num `try`). O sha256 sai de um subprocesso `node -e` sobre o arquivo (sem `hashlib`) e o número de linhas é contado do texto. A linha `Range:` diz: `the step is not committed yet. Its diff against HEAD is in <path> (sha256 <h>, <N> lines): read that file (Read, offset/limit), never git diff in a Bash output. List new files with git -C <raiz> status --porcelain -- <arquivos>, then read each file of the step.`
- `OSError` ou exit diferente de 0: `log()` e `Range: the step is not committed yet and its diff file could not be written. Run git -C <raiz> status --porcelain -- <arquivos>, then read each file of the step.`
- Passo sem arquivos: nenhum `.diff`; `Range: this step writes no file: there is no diff to read.`

`final_prompt` (R6):

- `node <PLUGIN>/scripts/review-package.mjs <ROOT> <base> HEAD <git-dir>/pt-evidence/review/<task_id>-final.txt` por subprocesso, `base = S['run'].get('base') or 'HEAD'`. A linha: `Diff: the review package <path> (written by review-package.mjs: read it with Read offset/limit, never git diff in a Bash output), and git -C <raiz> ls-files --others --exclude-standard.` Saem as frases `git -C ... diff <base>` e `log -p`.
- Exit diferente de 0 ou qualquer `Exception`: `Diff: run node "<PLUGIN>/scripts/review-package.mjs" <raiz> <base> HEAD "<path>" and read that file with Read offset/limit (never git diff in a Bash output), and git -C <raiz> ls-files --others --exclude-standard.` Se o git-dir não foi resolvido, o caminho usa `<git-dir>` e o prompt manda rodar antes `git -C <raiz> rev-parse --absolute-git-dir` e usar a saída literal.
- Com `commits: none`: gravar também o `git diff HEAD` em `<task_id>-worktree.diff`, com a mesma proteção, e citar o caminho; na falha, mandar listar por `git status --porcelain` e ler cada arquivo alterado.
- DEC-020: sem `commits: none`, com algum passo `noCommit: true` que tem arquivos, gravar e citar o mesmo `-worktree.diff` só desses arquivos (união ordenada), com o rótulo `noCommit steps T<n>[, T<m>]` no lugar de `commits: none`.

Fim `done` (R7): depois do `finish`, e só com resultado `done`, `node <PLUGIN>/scripts/capture.mjs prune --task-prefix <task_id>- --cwd <ROOT>` dentro de um `try`; falha ou exceção não muda o resultado.

Testes (o `HARNESS` grava em cada chamada `files` = caminho citado de `pt-evidence/review` e tamanho no momento, ou -1; `sandbox` aceita `commits`). As asserções de texto olham só o prompt do estágio (a partir do último `\nMode: `), não o corpo do agente.

- `E63 AC1 package: ...` fluxo completo: `task-reviewer` e `final-reviewer` citam arquivos que existiam com tamanho maior que zero; sem `diff HEAD --`, `git -C <raiz> diff <base>` nem `log -p`; depois do `done` os arquivos sumiram.
- `E63 AC1 package: ...` com `commits: none`: o prompt final cita o `-worktree.diff`, que existia com tamanho maior que zero.
- `E63 AC1 package: ...` (DEC-020): `commits: per-step` com um passo `noCommit: true` que altera arquivo rastreado do seed: o prompt final cita o `-worktree.diff` com o rótulo `noCommit steps T<n>`, o arquivo contém o caminho alterado e some depois do `done`.
- `E63 AC1 package: ...` (C3): `pt-evidence/review` criado como arquivo no git-dir; a execução termina `done`, o revisor de tarefa recebe o texto sem diff gravado e o final recebe o comando do pacote.
- `E63 AC1 package: ...` passo sem arquivos: chamada direta de `review_prompt` por um trecho Python no molde do teste `main() resets` (com a bridge carregada); o texto diz que o passo não grava arquivo e nenhum `.diff` é criado.

### Tarefa 6: Pacote do revisor final no release agy

`RR/roadmap-release-agy.py` e `RR/roadmap-release-agy.test.mjs`.

No `.py`, `final_stage` (`:1662-1667`): o `review` de cada rodada gera um pacote uma vez, antes do laço das lentes.

- Base: `git -C <wt> merge-base <R.target> HEAD`, aceita só se casar inteiro `[0-9a-f]{40,64}`. Pacote: `node <R.root>/scripts/review-package.mjs <wt> <base> HEAD <git-dir absoluto do wt>/pt-evidence/review/<E>-final<rnd>.txt`.
- O trecho `Diff: git -C "<wt>" diff <target>...HEAD` vira `Diff: the review package <path> (written by review-package.mjs: read it with Read offset/limit, never git diff in a Bash output)`; o resto do prompt não muda.
- Base inválida, exit diferente de 0 ou qualquer `Exception`: `Diff: run node "<R.root>/scripts/review-package.mjs" "<wt>" <base> HEAD "<path>" and read that file with Read offset/limit (never git diff in a Bash output)`. Sem base válida, o texto usa `<base>` e manda rodar antes `git -C "<wt>" merge-base <target> HEAD` e usar a saída literal; sem git-dir, o mesmo com `<git-dir>` e `rev-parse --absolute-git-dir`. Nunca vira erro da execução.

No teste:

- No teste `T6 run: test-integrity ...`, o assert que exige `Diff: git -C ".*E1" diff release/sample...HEAD` é trocado, no mesmo lugar, por um que exige `Mode: review, lens: correctness. Diff: the review package .*E1-final1.txt` e é acrescentado um `doesNotMatch` de `diff release/sample...HEAD`. É a única asserção cujo texto muda, exigida pelo AC4.
- `E63 AC4 final: ...`: cada prompt do `final-reviewer` cita um pacote que, por `files`, existia com tamanho maior que zero; nenhum tem `diff release/sample...HEAD`.
- `E63 AC4 final: ...` (C3): o efeito do último implementador cria `<repo>/.git/worktrees/E1/pt-evidence/review` como arquivo; o prompt traz o comando do pacote e a entrega segue até o merge.

### Tarefa 7: Limpeza com prune e parallelOk fora das retomadas

`RR/roadmap-release-agy.py` e `RR/roadmap-release-agy.test.mjs`.

No `.py`:

- `without_approve` (`:129`) tira `approveRulings` e `parallelOk`, em Python (R12); atualizar a docstring.
- `cleanup` (`:2120`): se o worktree da entrega está registrado, `node <R.root>/scripts/capture.mjs prune --task-prefix <E>- --cwd <wt>` antes do `git worktree remove`; depois o mesmo comando com `--cwd <R.int_wt>`. Exit diferente de 0 ou exceção acrescenta a `self.out['concerns']` o texto `capture evidence not pruned (exit N)` (na exceção, `exit none`), como no js; nunca vira erro.

No teste:

- `E63 AC2: ...`: execução com `parallelOk: true` até o merge, com pastas `pt-evidence/E1-T9` plantadas por efeito no git-dir de `.git/worktrees/E1` e de `.git/worktrees/_integracao`. A pasta `pt-evidence/E1-T9` plantada em `.git/worktrees/_integracao` sumiu; `procs` mostra `prune --task-prefix E1- --cwd <wt>` antes de `worktree remove --force <wt>`; nem `resumeArgs` nem `resumeWith` têm `parallelOk`.
- `E63 AC3: ...`: três cenários com `parallelOk: true`, conferindo `resumeArgs` e cada `operatorActions[].resumeWith`: retorno antecipado (gate restrito em modo run e em dry-run), merge inacabado fora da seleção (cenário do teste C1) e queda por `$crash`.
- No teste `T7 resume: a run interrupted after the Plan ...`, passar `parallelOk: true` na primeira execução e acrescentar o assert de que `infra.resumeWith` não o traz.

### Tarefa 8: Texto do authorize-external sem commits que não existem

`RR/roadmap-release-agy.py` e `RR/roadmap-release-agy.test.mjs`.

No `.py` (R8):

- `op_tasks(held, committed, also_held, awaiting)` monta o `doNow` como `roadmap-release.js:2945-2949`: `Authorize it by running again with authorizeExternal including "<item>" (externalDedupe: <d>); ` seguido de `tasks already committed on <br>: T..` ou, sem nenhuma, `no task of <E> is committed yet on <br>` (`complete` quando há tarefa à espera de pessoa) mais `; marked by a stopped run, to rerun: T..`; depois `; to run before it on resume: T..` (tarefas anteriores fora de `committed` e fora das retidas) e `; each also awaits its own authorization: T..` (as de `also_held`, ou anteriores e retidas).
- Método novo `committed_before(done, n)`: números das tarefas em `done` ou anteriores a `n` e não (sem arquivos e local), com `noFiles` lido do `pure`.
- Chamada de `:1459`: `committed` = tarefas em `done_map`, `also_held` = as de `late`, `awaiting`. Chamada de `:1492`: `committed_before(done_map, t['n'])`, `also_held` vazio, `awaiting`.

Testes:

- `E63 AC6: ...` sem commits: plano com a tarefa 1 externa não autorizada; o `doNow` tem `no task of E1 is committed yet` e não tem `already committed`.
- `E63 AC6: ...` (C4), execução real: plano de 3 tarefas (T3 externa); primeira execução com T1 commitada e T2 sem retorno; plano regravado e commitado no worktree declarando T1 externa; segunda execução. O plano regravado muda o blob, então a segunda execução volta a rodar a `plan-review`: o teste fornece `REVIEW_OK({ measuredPlanBlob: gitBlob(<novo plano>) })` e um `authorizeExternal` casado com o novo fp que não libera T1 nem T3, retidas pelas asserções (o item nu `E1:T2`, que o script amarra ao fp novo). O `doNow` de T3 tem `tasks already committed on feat/E1: T1`, `to run before it on resume: T2` e `each also awaits its own authorization: T1`.
- `E63 AC6: ...` (C5), em modo snippet sobre `committed_before` e `op_tasks`: T2 local sem arquivos antes de uma externa retida aparece em `to run before it on resume`, igual ao js; com `awaiting` não vazio o texto usa `complete` e `marked by a stopped run, to rerun`.

### Tarefa 9: README das lacunas agy e agents/implementer.md

`plugins/productivity-tools/README.md` e `plugins/productivity-tools/agents/implementer.md`.

- README, seção "Antigravity (agy)", lista "Open gaps" (em inglês, como o arquivo): sai a linha da #13. Ficam: testes removidos, pisos e a retomada `finish-merge` com remoções declaradas no `roadmap-release-agy.py` (#15); sem pacote nativo (#16); `spec-writer` e `plan-writer` leem o arquivo do agente do disco sem nota de ferramentas; sem medida antecipada da base antes da descoberta; a escolha do dono é gravada como ruling do executor (#32); CAPTURE e pacote de revisão provados só em runtime simulado (R10).
- `agents/implementer.md:49`: tirar só ` (used by agy)` (R9).

Sem bump de versão (é da publicação).

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E63",
  "title": "Paridade agy: captura e pacote de revisão",
  "spec": "spec.md",
  "roadmap": "D:/projects/claude-play-wt/E63/docs/plans/roadmap-pos-2-7-0/",
  "constraints": [
    "roadmap-release.js e coordinator.js não mudam.",
    "Nenhum teste ou assert existente é removido nem enfraquecido; a única asserção de texto trocada é a do diff do revisor final (Tarefa 6), por uma equivalente exigida pelo AC4.",
    "Não executar o CLI agy nem o Antigravity; nada pago; sem context-mode; não encerrar processo que a tarefa não criou.",
    "Não rodar a suíte completa nem o arquivo roadmap-release-agy.test.mjs inteiro numa tarefa; usar os checks filtrados. O orquestrador roda ambos antes do merge.",
    "Suíte pulada por falta de Python não conta como verde; Python é o comando python (3.12).",
    "Ler e escrever só no worktree D:/projects/claude-play-wt/E63; não editar a pasta do roadmap.",
    "Não copiar lógica do .js para Python quando o bloco pure ou a lib já a têm, salvo o texto do opTasks e a apresentação dos checks no coordinator-agy.",
    "Sem bump de versão nesta entrega.",
    "Cada tarefa termina com os checks dela verdes."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "Driver de teste do release agy com captura real e registro de processos",
      "deps": [],
      "files": {
        "create": [],
        "modify": [],
        "test": ["plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs"]
      },
      "writes": [],
      "produces": ["efeito capture { cwd, k, bash, report?, prefix?, edit? } do driver; runWorkflow devolve procs e calls[].files"],
      "consumes": [],
      "covers": ["AC5"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 0, "reasoning": 2, "blast": 0, "verifiability": 1 },
      "checks": [
        { "cmd": "node --test --test-name-pattern \"E63 driver\" plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs", "expect": "exit 0 e pelo menos 1 teste passando" },
        { "cmd": "node --test --test-name-pattern \"T6 \" plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs", "expect": "exit 0 e pelo menos 8 testes passando" }
      ]
    },
    {
      "n": 2,
      "title": "Linha CAPTURE no implementador do release agy e par do test-first",
      "deps": [1],
      "files": {
        "create": [],
        "modify": ["plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.py"],
        "test": ["plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs"]
      },
      "writes": [],
      "produces": ["helper de teste tfCommit(wt, probe, files, subject)", "implementador do release agy com CAPTURE e prefixo <run_tag>:<E>:T<n>:"],
      "consumes": [{ "task": 1, "sig": "efeito capture { cwd, k, bash, report?, prefix?, edit? } do driver; runWorkflow devolve procs e calls[].files" }],
      "covers": ["AC4", "AC5", "C2"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 0, "reasoning": 2, "blast": 1, "verifiability": 0 },
      "checks": [
        { "cmd": "node --test --test-name-pattern \"E63 AC4 impl\" --test-name-pattern \"E63 AC5 pairs\" plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs", "expect": "exit 0 e pelo menos 3 testes passando" },
        { "cmd": "node --test --test-name-pattern \"T6 \" --test-name-pattern \"rules:\" plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs", "expect": "exit 0 e pelo menos 9 testes passando" },
        { "cmd": "node --test --test-name-pattern \"T7 \" --test-name-pattern \"C1:\" plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs", "expect": "exit 0 e pelo menos 7 testes passando" },
        { "cmd": "node --test --test-name-pattern \"guard:\" plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs", "expect": "exit 0 e pelo menos 13 testes passando" },
        { "cmd": "node --test --test-name-pattern \"static\" plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs", "expect": "exit 0 e pelo menos 4 testes passando" },
        { "cmd": "node --test --test-name-pattern \"E52 AC1\" plugins/productivity-tools/scripts/agy-bridge.test.mjs", "expect": "exit 0 e pelo menos 3 testes passando" }
      ]
    },
    {
      "n": 3,
      "title": "Releitura por capture.mjs line dos checks do implementador",
      "deps": [2],
      "files": {
        "create": [],
        "modify": ["plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.py"],
        "test": ["plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs"]
      },
      "writes": [],
      "produces": [],
      "consumes": [
        { "task": 1, "sig": "efeito capture { cwd, k, bash, report?, prefix?, edit? } do driver; runWorkflow devolve procs e calls[].files" },
        { "task": 2, "sig": "implementador do release agy com CAPTURE e prefixo <run_tag>:<E>:T<n>:" }
      ],
      "covers": ["AC5", "C1"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 0, "reasoning": 1, "blast": 1, "verifiability": 0 },
      "checks": [
        { "cmd": "node --test --test-name-pattern \"E63 AC5\" plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs", "expect": "exit 0 e pelo menos 5 testes passando" },
        { "cmd": "node --test --test-name-pattern \"T6 \" plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs", "expect": "exit 0 e pelo menos 8 testes passando" },
        { "cmd": "node --test --test-name-pattern \"E63 \" plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs", "expect": "exit 0 e pelo menos 7 testes passando" },
        { "cmd": "node --test --test-name-pattern \"E52 AC1\" plugins/productivity-tools/scripts/agy-bridge.test.mjs", "expect": "exit 0 e pelo menos 3 testes passando" }
      ]
    },
    {
      "n": 4,
      "title": "Linha CAPTURE e checks conferidos no coordinator-agy",
      "deps": [],
      "files": {
        "create": [],
        "modify": ["plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator-agy.py"],
        "test": ["plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator-agy.test.mjs"]
      },
      "writes": [],
      "produces": ["task_id() -> str e nonce_id() -> str em coordinator-agy.py"],
      "consumes": [],
      "covers": ["AC1"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 0, "reasoning": 1, "blast": 1, "verifiability": 0 },
      "checks": [
        { "cmd": "node --test plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator-agy.test.mjs", "expect": "exit 0 e pelo menos 20 testes passando" },
        { "cmd": "node --test --test-name-pattern \"E52 AC1\" plugins/productivity-tools/scripts/agy-bridge.test.mjs", "expect": "exit 0 e pelo menos 3 testes passando" }
      ]
    },
    {
      "n": 5,
      "title": "Diff do passo, pacote do revisor final e prune no coordinator-agy",
      "deps": [4],
      "files": {
        "create": [],
        "modify": ["plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator-agy.py"],
        "test": ["plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator-agy.test.mjs"]
      },
      "writes": [],
      "produces": [],
      "consumes": [{ "task": 4, "sig": "task_id() -> str e nonce_id() -> str em coordinator-agy.py" }],
      "covers": ["AC1", "C3"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 0, "reasoning": 2, "blast": 1, "verifiability": 0 },
      "checks": [
        { "cmd": "node --test plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator-agy.test.mjs", "expect": "exit 0 e pelo menos 24 testes passando" },
        { "cmd": "node --test --test-name-pattern \"E52 AC1\" plugins/productivity-tools/scripts/agy-bridge.test.mjs", "expect": "exit 0 e pelo menos 3 testes passando" }
      ]
    },
    {
      "n": 6,
      "title": "Pacote do revisor final no release agy",
      "deps": [3],
      "files": {
        "create": [],
        "modify": ["plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.py"],
        "test": ["plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs"]
      },
      "writes": [],
      "produces": [],
      "consumes": [{ "task": 1, "sig": "efeito capture { cwd, k, bash, report?, prefix?, edit? } do driver; runWorkflow devolve procs e calls[].files" }],
      "covers": ["AC4", "C3"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 0, "reasoning": 1, "blast": 1, "verifiability": 0 },
      "checks": [
        { "cmd": "node --test --test-name-pattern \"E63 AC4\" plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs", "expect": "exit 0 e pelo menos 3 testes passando" },
        { "cmd": "node --test --test-name-pattern \"T6 \" --test-name-pattern \"static\" plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs", "expect": "exit 0 e pelo menos 10 testes passando" },
        { "cmd": "node --test --test-name-pattern \"T7 \" --test-name-pattern \"C1:\" plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs", "expect": "exit 0 e pelo menos 7 testes passando" },
        { "cmd": "node --test --test-name-pattern \"guard:\" plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs", "expect": "exit 0 e pelo menos 13 testes passando" },
        { "cmd": "node --test --test-name-pattern \"E63 \" plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs", "expect": "exit 0 e pelo menos 9 testes passando" },
        { "cmd": "node --test --test-name-pattern \"E52 AC1\" plugins/productivity-tools/scripts/agy-bridge.test.mjs", "expect": "exit 0 e pelo menos 3 testes passando" }
      ]
    },
    {
      "n": 7,
      "title": "Limpeza com prune e parallelOk fora das retomadas",
      "deps": [6],
      "files": {
        "create": [],
        "modify": ["plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.py"],
        "test": ["plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs"]
      },
      "writes": [],
      "produces": [],
      "consumes": [{ "task": 1, "sig": "efeito capture { cwd, k, bash, report?, prefix?, edit? } do driver; runWorkflow devolve procs e calls[].files" }],
      "covers": ["AC2", "AC3"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 0, "reasoning": 1, "blast": 1, "verifiability": 0 },
      "checks": [
        { "cmd": "node --test --test-name-pattern \"E63 AC2\" plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs", "expect": "exit 0 e pelo menos 1 teste passando" },
        { "cmd": "node --test --test-name-pattern \"E63 AC3\" plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs", "expect": "exit 0 e pelo menos 1 teste passando" },
        { "cmd": "node --test --test-name-pattern \"T4 contract\" --test-name-pattern \"static\" plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs", "expect": "exit 0 e pelo menos 7 testes passando" },
        { "cmd": "node --test --test-name-pattern \"T7 \" --test-name-pattern \"C1:\" plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs", "expect": "exit 0 e pelo menos 7 testes passando" },
        { "cmd": "node --test --test-name-pattern \"guard:\" plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs", "expect": "exit 0 e pelo menos 13 testes passando" },
        { "cmd": "node --test --test-name-pattern \"E63 \" plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs", "expect": "exit 0 e pelo menos 11 testes passando" },
        { "cmd": "node --test --test-name-pattern \"T6 \" plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs", "expect": "exit 0 e pelo menos 8 testes passando" },
        { "cmd": "node --test --test-name-pattern \"E52 AC1\" plugins/productivity-tools/scripts/agy-bridge.test.mjs", "expect": "exit 0 e pelo menos 3 testes passando" }
      ]
    },
    {
      "n": 8,
      "title": "Texto do authorize-external sem commits que não existem",
      "deps": [7],
      "files": {
        "create": [],
        "modify": ["plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.py"],
        "test": ["plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs"]
      },
      "writes": [],
      "produces": [],
      "consumes": [{ "task": 2, "sig": "helper de teste tfCommit(wt, probe, files, subject)" }],
      "covers": ["AC6", "C4", "C5"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 0, "reasoning": 2, "blast": 1, "verifiability": 0 },
      "checks": [
        { "cmd": "node --test --test-name-pattern \"E63 AC6\" plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs", "expect": "exit 0 e pelo menos 3 testes passando" },
        { "cmd": "node --test --test-name-pattern \"T6 \" --test-name-pattern \"static\" plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs", "expect": "exit 0 e pelo menos 10 testes passando" },
        { "cmd": "node --test --test-name-pattern \"E63 \" plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs", "expect": "exit 0 e pelo menos 14 testes passando" },
        { "cmd": "node --test --test-name-pattern \"E52 AC1\" plugins/productivity-tools/scripts/agy-bridge.test.mjs", "expect": "exit 0 e pelo menos 3 testes passando" }
      ]
    },
    {
      "n": 9,
      "title": "README das lacunas agy e agents/implementer.md",
      "deps": [5, 8],
      "files": {
        "create": [],
        "modify": ["plugins/productivity-tools/README.md", "plugins/productivity-tools/agents/implementer.md"],
        "test": []
      },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": [],
      "testFirst": { "exempt": "só documentação e o texto de um agente já coberto por testes existentes" },
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 0, "reasoning": 0, "blast": 0, "verifiability": 1 },
      "checks": [
        { "cmd": "node --test plugins/productivity-tools/scripts/agent-contracts.test.mjs plugins/productivity-tools/scripts/independence.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs", "expect": "exit 0" },
        { "cmd": "node --test --test-name-pattern \"AC7: load_agent_body\" --test-name-pattern \"E52 AC1\" plugins/productivity-tools/scripts/agy-bridge.test.mjs", "expect": "exit 0 e pelo menos 4 testes passando" },
        { "cmd": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools", "expect": "exit 0" }
      ]
    }
  ],
  "evidence": [
    { "ac": "AC1", "kind": "test", "command": "node --test plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator-agy.test.mjs", "external": false, "externalDedupe": null, "blq": null },
    { "ac": "AC2", "kind": "test", "command": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs", "external": false, "externalDedupe": null, "blq": null },
    { "ac": "AC3", "kind": "test", "command": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs", "external": false, "externalDedupe": null, "blq": null },
    { "ac": "AC4", "kind": "test", "command": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs", "external": false, "externalDedupe": null, "blq": null },
    { "ac": "AC5", "kind": "test", "command": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs", "external": false, "externalDedupe": null, "blq": null },
    { "ac": "AC6", "kind": "test", "command": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs", "external": false, "externalDedupe": null, "blq": null }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Como dividir e ordenar o trabalho?",
      "decision": "Nove tarefas de até 2 arquivos: driver de teste; captura e par no release agy com os fixtures do R11; releitura por line; captura no coordinator-agy; pacote no coordinator-agy; pacote no release agy; limpeza e retomada; texto do authorize-external; documentação. As tarefas do release agy vão em série; as do coordinator-agy formam outra série.",
      "basis": "Ordem sugerida pelo revisor da spec e a exigência de que a troca dos fixtures fique na tarefa que liga o cap no testFirstGap.",
      "alternative": "Três tarefas, uma por fatia do card.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Como o implementador simulado devolve linhas de captura reais, se o prefixo do nonce depende do runToken?",
      "decision": "O efeito capture do driver lê a linha CAPTURE do próprio prompt, roda o capture.mjs de verdade e acrescenta a linha impressa aos checks de uma cópia do valor; subprocess.run é interceptado antes do exec para registrar os processos.",
      "basis": "O agy-bridge.py roda em globals() e chama subprocess.run pelo módulo; ler o prompt prova também a linha CAPTURE.",
      "alternative": "Calcular fnv1a do token no teste e fixar o prefixo.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "O que fazer com o assert existente do teste T6 de test-integrity que exige o diff bruto no prompt final?",
      "decision": "Trocar no mesmo lugar por um assert que exige o pacote E1-final1.txt e acrescentar a negação do diff bruto.",
      "basis": "O AC4 proíbe o texto que o assert exige; a troca mantém a prova da lente e do worktree e acrescenta uma negação.",
      "alternative": "Manter o texto antigo no prompt ao lado do pacote, contra o AC4.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Como obter o sha256 do diff do passo no coordinator-agy?",
      "decision": "Por um subprocesso node -e com crypto sobre o arquivo gravado.",
      "basis": "O teste estático de coordinator-agy.test.mjs proíbe hashlib no script e o teste de processos aceita node, git e bash.",
      "alternative": "hashlib em Python, que quebra o teste existente.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Onde calcular task_id e nonce_id?",
      "decision": "A expressão inteira roda em Node pela lib (saneamento, corte e fnv1a), e o Python só recebe o texto.",
      "basis": "Fica idêntico ao coordinator.js também para caracteres fora do plano básico, onde o corte em Python divergiria.",
      "alternative": "Sanear em Python e pedir só o hash à lib.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "Qual o texto do fallback do pacote e a forma do concern do prune?",
      "decision": "O fallback dá o comando do review-package.mjs com caminhos literais e manda ler o arquivo, com marcadores <base> e <git-dir> e o comando git que os resolve quando faltam; o concern é capture evidence not pruned (exit N), com none na exceção.",
      "basis": "Spec, Deixado para o plano, R6 e R7; texto do concern de roadmap-release.js:2461; run_command do agy não aceita $(...).",
      "alternative": "Encerrar a entrega com erro quando o pacote falha, contra o R6 da spec.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R7",
      "question": "Como testar C4 e C5 do texto do authorize-external?",
      "decision": "C4 por duas execuções reais com o plano regravado entre elas; C5 por snippet sobre op_tasks e o método novo committed_before, usado também pela chamada de produção.",
      "basis": "C4 depende do cálculo das chamadas; C5 é um canto cujo texto se prova sem montar a marca de espera no repositório.",
      "alternative": "Só snippets, sem provar o cálculo das chamadas.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R8",
      "question": "Que checks cada tarefa roda, se o arquivo agy do release passa do limite do agente?",
      "decision": "Filtros por nome com mínimo de testes passando; coordinator-agy.test.mjs inteiro nas tarefas do coordinator; a evidência por critério mantém o comando da spec, que o orquestrador roda antes do merge.",
      "basis": "Contexto do orquestrador sobre a duração de 7 a 10 minutos e a seção Não fazer da spec.",
      "alternative": "Rodar o arquivo inteiro em cada tarefa.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
