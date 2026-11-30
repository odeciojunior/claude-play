# Spec E63 -- Paridade agy: captura e pacote de revisão

**Roadmap:** docs/plans/roadmap-pos-2-7-0/ (card E63 em `docs/plans/2026-11-29-roadmap-pos-2-7-0.md`; REQ-020 a REQ-026; fontes SRC-02 (issue #13), SRC-06 (issue #30), SRC-10 (pendência P08 do pós-2.6.0), SRC-14 (bloco G3a), SRC-23 (issue #40); DEC-005, DEC-008, DEC-009, DEC-019)

## Intenção

Os dois workflows do caminho agy (`coordinator-agy.py` e `roadmap-release-agy.py`) ainda trabalham como antes da 2.5.0. O implementador não recebe a linha `CAPTURE:` e cai na regra antiga de `agents/implementer.md:49`, com recópia bruta. Os revisores finais recebem `git -C ... diff` direto (`coordinator-agy.py:642`, `roadmap-release-agy.py:1665`), e o revisor de tarefa do coordinator recebe `git diff HEAD -- <arquivos>` (`coordinator-agy.py:611`), contra a regra de `agents/task-reviewer.md:38` e `agents/final-reviewer.md:29`. A limpeza do roadmap-release agy não chama `capture.mjs prune` (`roadmap-release-agy.py:2120-2160`). O `without_approve` só tira `approveRulings` (`roadmap-release-agy.py:129-133`), então um `parallelOk` digitado pela pessoa volta no `resumeArgs` de um retorno antecipado, de um merge inacabado e de uma queda (#40, P08). O texto do `authorize-external` de tarefa ainda afirma commits que não existem (`roadmap-release-agy.py:1277`, #30, deixado pelo E55 para cá).

Esta entrega porta ao agy o que o caminho js corrigido faz, sem mudar `roadmap-release.js` nem `coordinator.js` (R1). Ela também resolve o REQ-024 item a item (R2) e lista no README do plugin as lacunas que sobram.

O que só os testes cobrem: nada aqui roda no Antigravity de verdade (DEC-009 autoriza só código e testes). Os testes simulam `agent()`, `phase()` e `log()` sobre repositórios git reais, com `capture.mjs`, `review-package.mjs` e o bloco `pure` rodando de verdade. Ficam sem prova real: um modelo Gemini seguindo a linha `CAPTURE:` com `--brief` e copiando a linha literal; o `run_command` do agy (pwsh no Windows) aceitando as aspas simples de `shq` na linha `CAPTURE:`; o `read_file` do agy lendo o pacote por páginas.

## Escopo

Entra:
- `plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator-agy.py`: linha `CAPTURE:` breve no implementador, diff do passo em arquivo para o revisor de tarefa, pacote do `review-package.mjs` para o revisor final e `capture.mjs prune` no fim `done`.
- `plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.py`: `capture` no `buildImplPrompt`, releitura por `capture.mjs line`, par do test-first por `capture.mjs pairs`, pacote do revisor final, `prune` na limpeza, `parallelOk` fora do `without_approve` e o texto do `authorize-external` igual ao do js.
- `coordinator-agy.test.mjs` e `roadmap-release-agy.test.mjs`: testes novos e o ajuste dos fixtures test-first (R11).
- `plugins/productivity-tools/agents/implementer.md:49`: tirar "(used by agy)" (R9).
- `plugins/productivity-tools/README.md`, seção "Antigravity (agy)", lista "Open gaps": tirar a linha da #13 e listar as lacunas restantes (R10).

Fica fora:
- `roadmap-release.js` e `coordinator.js` (R1). A trava da DEC-006 não muda: o arquivo segue em 278.543 de 284.500 caracteres LF.
- Testes removidos, pisos de teste, `removed --merge` e blob da spec no agy: são do E64 (#15, REQ-027 a REQ-030, REQ-056, REQ-057).
- O pacote nativo agy e `tools/agy-pack` (E65, #16). A #32 (resíduo do E58), que a DEC-009 não autoriza no agy.
- A rodada normal do revisor de tarefa do roadmap-release, que lê `git log -p` igual ao js (`buildTaskReviewPrompt`, no `pure`).

Não fazer:
- Não executar o CLI agy nem o Antigravity: nada de sessão, chamada de modelo ou gasto. Nada pago, nenhuma avaliação do context-mode.
- Não rodar a suíte G1 inteira por tarefa nem a suíte agy inteira dentro de uma tarefa. Rodar testes filtrados por nome; o orquestrador roda a suíte agy no merge.
- Não copiar lógica do `.js` para Python quando o `pure` ou a lib já a têm. As exceções são duas. O texto do `opTasks` (R8) vive fora do `pure`. A apresentação dos checks no `coordinator-agy.py` é um porte pequeno do `fmtChecks`, que lá não está disponível: o coordinator-agy só tem a lib, e o hash e a conferência vêm de `checkCapture` (`lib/plan-digest.mjs:251`) pela lib.

## Design

**AC1 -- prompts do coordinator-agy.** Em `coordinator-agy.py` entram `task_id()` e `nonce_id()`, iguais a `taskId`/`nonceId` de `coordinator.js:1330-1333`: o id do plano saneado, cortado em 55, mais `_` e `fnv1a(id|path)`, com o hash calculado por `lib('fnv1a(p)')` e nunca em Python. `impl_prompt` (`:576-594`) passa a ter, depois do HANDOFF, a linha `CAPTURE: node "<PLUGIN>/scripts/capture.mjs" run --nonce <RUN_TAG>:<nonce_id>:T<n>:<k> --task <task_id>-T<n> --cwd <shq(ROOT)> --brief -- <command>` (R5).

Nenhum prompt de revisor manda ler um diff numa saída de terminal; os caminhos são literais, porque o `run_command` do agy é pwsh e não aceita `$(...)` (`agy-bridge.py:167`). Antes de cada revisão de tarefa, `review_prompt` (`:597-616`) faz o script gravar por subprocesso o `git diff HEAD -- <arquivos>` do passo em `<git-dir absoluto>/pt-evidence/review/<task_id>-T<n>.diff`. O prompt dá o caminho, o sha256 e o número de linhas do arquivo, manda lê-lo com Read e offset/limit, listar os arquivos novos por `git status --porcelain -- <arquivos>` e ler cada arquivo do passo (R4).

Nas falhas, a gravação é protegida (R4):
- O `os.makedirs` e a escrita ficam num `try`. Um `OSError`, como um caminho acima de 260 caracteres no Windows, não pode cair no `except` de `coordinator-agy.py:1087`, que encerra a execução. Nesse caso sai um `log()`, e o prompt manda ler cada arquivo do passo e rodar `git status --porcelain -- <arquivos>`.
- Um passo sem arquivos não gera `.diff`, porque `git diff HEAD --` sem caminhos pegaria a onda toda. O prompt diz que o passo não grava arquivo.

Os checks do relatório passam pelo porte pequeno do `fmtChecks`. Uma linha mostra `exit`, `path`, `sha256` e "output: read the file at path (Read, offset/limit)" só quando `checkCapture` da lib (`lib/plan-digest.mjs:251`) confere a linha com `noncePrefix` `<RUN_TAG>:<nonce_id>:T<n>:`. Senão a saída aparece como hoje (`tail_of(output, 600)`).

`final_prompt` (`:630-648`) faz o script rodar `node <PLUGIN>/scripts/review-package.mjs <ROOT> <base> HEAD <git-dir>/pt-evidence/review/<task_id>-final.txt` por subprocesso. O prompt dá o caminho do pacote, mantém `git -C <raiz> ls-files --others --exclude-standard` e tira as frases `git -C ... diff <base>` e `log -p`. Com `commits: none`, o script grava também o `git diff HEAD` em `<task_id>-worktree.diff`, com a mesma proteção; o mesmo vale quando há passo `noCommit` com arquivos, só para esses arquivos (DEC-020). Se o pacote, a gravação ou o `prune` falharem por exceção ou exit, isso vira concern ou fallback (R6, R7), nunca erro da execução.

O teste fica em `coordinator-agy.test.mjs`, sobre o fluxo completo e um fluxo com `commits: none`. O driver grava junto de cada prompt se cada caminho de `pt-evidence/review` citado existe e o tamanho dele no momento da chamada. No fim, o `prune` e o `worktree remove` já apagaram esses arquivos. As asserções:
- o implementador tem `CAPTURE:` com `--brief`;
- os prompts de `task-reviewer` e `final-reviewer` citam arquivos que existiam, com tamanho maior que zero, na hora da chamada;
- esses prompts não têm `diff HEAD --`, `git -C <raiz> diff <base>` nem `log -p`;
- depois do `done`, os arquivos sumiram, o que prova o `prune`;
- no fluxo `commits: none`, o prompt final cita o `-worktree.diff`.

**AC2 -- limpeza e retomada do roadmap-release agy.** `cleanup` (`roadmap-release-agy.py:2120`) roda `node <R.root>/scripts/capture.mjs prune --task-prefix <E>- --cwd <wt>` por subprocesso, antes do `worktree remove` e só se o worktree estiver registrado. Depois roda o mesmo `prune` com `--cwd <R.int_wt>`, como faz `roadmap-release.js:2459`. Um exit diferente de 0 vira o concern `capture evidence not pruned (exit N)`, com o texto do js (R7). `without_approve` (`:129`) tira `approveRulings` e `parallelOk`, como `withoutApprove` (`roadmap-release.js:755-758`) (R12). Na retomada, as capturas de uma execução morta não contam, porque o prefixo do nonce (`<RUN_TAG>:<E>:T<n>:`, com `RUN_TAG = fnv1a(runToken)`, `:608`) muda a cada token. O teste fica em `roadmap-release-agy.test.mjs`. Uma execução com `parallelOk: true` vai até o merge, com pastas antigas `E1-T9` plantadas no `pt-evidence` do worktree da entrega e do de integração. As asserções:
- depois da limpeza, a pasta do worktree de integração sumiu;
- o log de processos do driver mostra `capture.mjs prune --task-prefix E1- --cwd <wt>` antes do `git worktree remove` desse worktree, já que o git-dir do worktree some com ele;
- nem o `resumeArgs` nem um `resumeWith` trazem `parallelOk`. A retomada do teste T7 resume, com `parallelOk: true`, também não o devolve.

**AC3 -- retorno antecipado, merge inacabado e queda.** A correção é a mesma do AC2: todo caminho de saída passa por `without_approve`. São eles o `mk_result` padrão (`:144`), o `unfinished-merge` (`:2920`), o fallback do `crash_result` (`:2952`) e o `op()` de toda ação (`:137`). O `PURE_RESUME_JS` já usa o `withoutApprove` do `pure`. O teste roda três cenários com `parallelOk: true` e confere `resumeArgs` e cada `operatorActions[].resumeWith`: um retorno antecipado (gate restrito em modo run e `dry-run`), o merge inacabado fora da seleção (cenário do teste C1) e uma queda fora de `agent()` (`$crash`).

**AC4 -- prompts do roadmap-release agy.** `run_impl` (`:1499-1501`) passa a `ctx_for` o `capture = { path: '<R.root>/scripts/capture.mjs', noncePrefix: '<R.run_tag>:<E>:T<n>:', task: '<E>-T<n>' }`, igual a `roadmap-release.js:3023`. O `buildImplPrompt` do `pure` monta a linha `CAPTURE:` com `--brief`. Os prompts de correção ficam sem `CAPTURE:`, como no js. Em `final_stage` (`:1662-1667`), o `review` de cada rodada faz o script calcular a base por `git -C <wt> merge-base <R.target> HEAD`. O script só aceita uma base que case `^[0-9a-f]{40,64}$`; senão vale o fallback do R6. Em seguida o script roda `review-package.mjs <wt> <base> HEAD <git-dir do wt>/pt-evidence/review/<E>-final<rnd>.txt`, um pacote por rodada, com o mesmo diff do atual `<target>...HEAD`. O prompt troca `Diff: git -C "<wt>" diff <target>...HEAD` por `Diff: the review package <caminho> (written by review-package.mjs: read it with Read offset/limit, never git diff in a Bash output)`, mais o resto igual. Se o pacote falhar, o prompt traz o comando do pacote para o revisor rodar e ler o arquivo, a forma do modo `restricted` (R6). Uma exceção ao gerar ou gravar o pacote também leva a esse fallback, nunca a um erro. O teste confere os prompts gravados do implementador e do `final-reviewer`. Precisam aparecer `CAPTURE:`, `--brief`, `--task E1-T1` e um caminho de pacote que, pelo registro do driver, existia com tamanho maior que zero no momento da chamada. Não pode aparecer `diff release/sample...HEAD`.

**AC5 -- releitura e par (corte não se aplica, DEC-019).** O par do test-first passa a vir das linhas de captura. A chamada vira `testFirstGap(t, impl, resumed, { noncePrefix })` (`:1534`). Se ela acusar falta, o script roda uma vez por subprocesso `capture.mjs pairs --nonce <tag>:<E>:pairs-T<n>-1 --task <E>-T<n> --prefix <tag>:<E>:T<n>: --cwd <wt>`. A saída vale só se três coisas conferirem, como em `roadmap-release.js:3061-3062`: `checkCapture(raw, { nonce })` do `pure`, `command === 'pairs'` e `task === '<E>-T<n>'`. Com `pair === true`, a falta some (R3).

Antes do `testFirstGap` e da revisão, cada check do implementador é conferido. O script só relê um check cujo `output` seja JSON com `tool === 'capture'` e um `nonce` que case `^[A-Za-z0-9:._@-]{1,160}$` e comece pelo prefixo da tarefa. Essa validação roda em Python antes do subprocesso, porque esse nonce é o único argumento não confiável da linha de comando. Se o check passar e falhar em `checkCapture`, o script o relê com `capture.mjs line --nonce <nonce da linha> --task <E>-T<n> --cwd <wt>`. Quando a reimpressão confere, ela troca `output` e `exit`; senão o check fica como veio. Um JSON quebrado deixa o check como veio, e o test-first decide pelo `pairs`.

Reler os checks do implementador põe o agy à frente do js, que só relê gates (`roadmap-release.js:1849`). O corte por `capture.mjs slice` não se aplica, pela DEC-019. O script lê spec, plano e gates por subprocesso, sem cópia de agente para cortar, e o critério 5 se cumpre por `line` e `pairs`, com o texto do card inalterado.

O teste tem três partes:
- uma tarefa test-first cujo implementador simulado roda o `capture.mjs` de verdade (vermelho e depois verde) mas devolve checks sem linha de captura: a tarefa passa, e o log de processos mostra o `pairs`;
- um check com a linha adulterada, ainda JSON válido: o `line` roda e o prompt do `task-reviewer` mostra o `path` relido. Um check com JSON quebrado não dispara o `line`.
- uma prova negativa estática para a DEC-019, com três asserções:
  - `load_spec`, `load_plan` e `measure_defs` usam `run_cli`/`sh` direto, sem `capture.mjs`;
  - nenhum prompt montado no `.py` pede a um agente copiar a cauda (`tail`) de uma captura;
  - como guarda para o futuro, um `slice` de `capture.mjs` que venha a aparecer no `.py` precisa levar `--sha` cortado em 12 (`[:12]`).

**AC6 -- parada externa sem commits.** `op_tasks` (`:1272-1278`) passa a receber `committed`, `also_held` e `awaiting` (as tarefas à espera de pessoa) e monta o fim do `doNow` como o `opTasks` de `roadmap-release.js:2945-2949` (R8). As partes são: `tasks already committed on <br>: T..`; ou `no task of <E> is committed yet on <br>`, que vira `complete` quando há tarefa à espera de pessoa, seguido de `; marked by a stopped run, to rerun: T..`; depois `; to run before it on resume: T..` e `; each also awaits its own authorization: T..`. As chamadas passam o mesmo que o js. Em `:1459` vão `committed` = tarefas em `done_map` e `also_held` = as tarefas de `late`. Em `:1492` vai `committed` = em `done_map` ou `n < t.n` e não (`noFiles` e local), com `noFiles` lido do `pure`. O teste usa um plano cuja tarefa 1 é externa e não autorizada. Sem nenhum commit de tarefa, o `doNow` diz `no task of E1 is committed yet` e não tem `already committed`. Os casos C4 e C5 cobrem o caminho tardio e o canto raro do E55.

**README e contrato.** A lista "Open gaps" de `plugins/productivity-tools/README.md` perde a linha da #13 e fica com estas lacunas:
- testes removidos, pisos e a retomada `finish-merge` com remoções declaradas (#15, E64);
- sem pacote nativo (#16, E65);
- `spec-writer` e `plan-writer` sem nota de ferramentas;
- sem medida antecipada da base antes da descoberta (E49);
- a escolha do dono gravada como ruling do executor (resíduo da #32);
- CAPTURE e pacote de revisão provados só em runtime simulado.

## Achados para o dono

Com o AC1 e o AC4, o agy fica à frente do js nestes pontos. Corrigir o js fica fora da DEC-009 e é decisão de escopo do dono; o fecho registra cada um como pendência.
- `roadmap-release.js:3130`: o revisor final recebe diff bruto (`Diff: git -C "${wt}" diff ${TARGET}...HEAD`). Corrigir aqui gastaria caracteres da trava da DEC-006, que vale só para esse arquivo (278.543 de 284.500).
- `coordinator.js:1486`: a linha `CAPTURE:` não tem `--brief`. O `coordinator.js` usa cerca de 88.569 de 120.000 caracteres.
- `coordinator.js:1503`: o revisor de tarefa recebe `git diff HEAD --` bruto, contra `agents/task-reviewer.md:38`.
- `coordinator.js:1524`: o prompt final cita `log -p`.
- O `tailOf(output, 600)` do `reviewPrompt` do coordinator corta a linha JSON de uma captura sem `--brief`, e o revisor recebe JSON cortado.

Critério 5: o corte por `slice` não se aplica, pela DEC-019 (R3); o texto do critério segue o do card.
- DEC-005: nada muda nas chamadas contadas. O lote mede o caminho js, e o js não muda.

## Deixado para o plano

- Divisão em três fatias, na ordem do card: captura no implementador (AC4, AC5 e a linha do AC1), pacote nos revisores (AC1 e AC4) e limpeza e retomada (AC2, AC3, AC6), mais README e `implementer.md` na última.
- O efeito do driver do teste do release agy que roda um processo durante uma resposta simulada (por exemplo `{ node: [argv] }`, junto de `write` e `git`). Também o jeito de registrar os subprocessos e, junto de cada prompt, a existência e o tamanho dos caminhos citados. O `agy-bridge.py` roda em `globals()`, então o driver precisa interceptar `subprocess.run` antes do `exec`.
- Os nomes exatos dos testes novos, para filtrar por `--test-name-pattern`, e quais testes T6/T7 ganham linhas de captura reais (R11).
- O texto exato do fallback quando o `review-package.mjs` falha e a forma do concern.

```json data
{
  "schema": "spec/1",
  "id": "E63",
  "title": "Paridade agy: captura e pacote de revisão",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dados os prompts gerados no caminho agy, quando o implementador e os revisores são montados, então há a linha de captura breve e o pacote de revisão, sem diff bruto {verify: test; evidence: node --test plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator-agy.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dada uma execução agy do roadmap-release, quando ela limpa e quando é retomada, então remove capturas antigas e não reintroduz a liberação de paralelo {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs}"
    },
    {
      "id": "AC3",
      "text": "Dada uma execução agy encerrada por retorno antecipado, merge inacabado ou queda simulada, quando é retomada, então a liberação de paralelo não volta {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs}"
    },
    {
      "id": "AC4",
      "text": "Dados os prompts do roadmap-release agy, quando o implementador e o revisor final são montados, então o implementador recebe a linha de captura breve e o revisor final lê o pacote de revisão, sem diff bruto {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs}"
    },
    {
      "id": "AC5",
      "text": "Dadas uma saída relida e uma tarefa test-first no roadmap-release agy, quando a saída é relida e o test-first é conferido, então o corte usa capture.mjs slice com --sha de 12 hexadecimais, a releitura usa capture.mjs line e o par vem de capture.mjs pairs {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs}"
    },
    {
      "id": "AC6",
      "text": "Dada uma execução agy parada por tarefa externa sem nenhum commit, quando a ação é mostrada, então ela não afirma commits que não existem {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Algum critério exige mudar roadmap-release.js ou coordinator.js?",
      "decision": "Não. Tudo sai em Python e testes: buildImplPrompt com ctx.capture, testFirstGap com cap, checkCapture, fmtChecks e withoutApprove já estão no bloco pure (roadmap-release.js:52-1607) que o agy avalia, e o hash de task_id/nonce_id vem da lib. Custo no .js: 0 caracteres; o arquivo segue em 278.543 de 284.500 (DEC-006).",
      "basis": "Leitura de roadmap-release.js (buildImplPrompt :639-646, testFirstGap :866-876, checkCapture :1564, withoutApprove :755-758, todos antes de // </pure> em :1607) e de roadmap-release-agy.py (_pure_block :185, call_pure :198). O pacote do revisor final e o prune são montados no .py (:1665, :2120), fora do .js.",
      "alternative": "Mover o opTasks ou o prompt do revisor final para o bloco pure, o que gasta caracteres do .js e volta ao delegado pela DEC-008 e pela DEC-006.",
      "costIfWrong": "high",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "REQ-024: o que a 2.7.0 acrescentou à captura e à retomada do caminho js é portado ao agy ou fica como lacuna?",
      "decision": "Item a item. Já igual por construção: E42 (gates exit na base com captura --brief e o motivo por gate) e E43 (releitura por capture.mjs line da medida), porque o agy mede os gates por subprocesso, sem cópia de agente; E44 (vitest e ANSI), porque o agy usa o mesmo test-extract.mjs; E45 (diagnósticos da descoberta), porque o agy roda o preflight discover por subprocesso; E46 T6 (shq sem aspas em valores seguros), herdado pelo pure, o que deixa o --cwd da linha CAPTURE: sem aspas e reduz o risco no pwsh. Portado aqui: E48 na parte do parallelOk fora das retomadas (#40, P08); a liberação do maxParallel não se aplica, porque o agy roda em série. À frente do js: a releitura por line dos checks do implementador (o js só relê gates, roadmap-release.js:1849). Lacuna listada no README: E47 (finish-merge com remoções declaradas), que depende dos testes removidos do E64 (#15); E49 (medida antecipada), sem equivalente no agy, como o E59 registrou. Do pós-2.7.0: E55 (#30) portado aqui; E57 herdado pelo pure; E56 e E59 sem nada a portar; E58 (#32) segue lacuna.",
      "basis": "docs/releases/2026-11-28-productivity-tools-2.7.0.md (E42 a E49); roadmap-release-agy.py measure_defs e read_tests_gate (:667-720) e run_test_extract; log.md do roadmap (paridade agy de E55 a E59); a DEC-009 põe a #15 no E64 e não autoriza a #32 no agy.",
      "alternative": "Portar só o que o G3a lista (SRC-14), sem levantar o que a 2.7.0 acrescentou e sem registrar o resto como lacuna.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Como o critério 5 (slice, line e pairs) se aplica ao agy, que lê spec, plano e gates por subprocesso?",
      "decision": "O pairs roda por subprocesso, uma vez, quando testFirstGap com cap acusa falta. A saída vale só com checkCapture (nonce), command === 'pairs' e task === '<E>-T<n>'. O line relê, por subprocesso, um check do implementador cujo JSON tenha tool 'capture' e um nonce validado em Python (^[A-Za-z0-9:._@-]{1,160}$ e com o prefixo da tarefa) e que falhe em checkCapture; um JSON quebrado fica como veio. O corte por slice não se aplica, pela DEC-019. A prova é negativa: load_spec, load_plan e measure_defs usam run_cli ou sh direto, e nenhum prompt pede a um agente copiar a cauda de uma captura. A regra do --sha [:12] fica como guarda para o futuro. O texto do critério fica o do card.",
      "basis": "DEC-019 (delegado, decisions.md). roadmap-release.js usa slice só no carregamento por agente (:2607-2624), line só na releitura dos gates (:1840-1870) e pairs no test-first (:3054-3063, conferido em :3061-3062). O agy carrega e mede por subprocesso (load_spec :1208, measure_defs :692). Um subprocesso é determinístico, então a escada de duas tentativas do js não faz falta.",
      "alternative": "Ler pelo slice a saída do check vermelho para o revisor, o que acrescenta passos que o js não tem; ou pedir a troca do texto do critério, contra a instrução de manter os seis textos.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "O que o revisor de tarefa do coordinator-agy lê, se o passo ainda não tem commit e o review-package.mjs só aceita intervalo de commits?",
      "decision": "O script grava por subprocesso o git diff HEAD -- <arquivos do passo> em <git-dir>/pt-evidence/review/<task_id>-T<n>.diff, com caminho literal. O prompt dá o caminho, o sha256 e o número de linhas, manda ler o arquivo por páginas, ver os arquivos novos por git status e ler cada arquivo do passo. A criação da pasta e a escrita ficam num try. Num OSError o script faz log(), e o prompt manda ler cada arquivo do passo e rodar git status --porcelain -- <arquivos>; a execução não cai no except final (coordinator-agy.py:1087). Um passo sem arquivos não gera .diff, e o prompt diz que o passo não grava arquivo.",
      "basis": "review-package.mjs exige base ancestral da ponta (buildPackage :41-60); o coordinator commita depois da revisão (commit_steps :738). agents/task-reviewer.md:38 aceita um arquivo em pt-evidence/review. O prune --task-prefix <task_id>- apaga esse arquivo (capture.mjs, cabeçalho).",
      "alternative": "Manter git diff HEAD -- <arquivos> como o coordinator.js:1503, o que deixa diff bruto no prompt; ou mandar o revisor redirecionar o diff, o que depende do modelo e do pwsh.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "A linha CAPTURE: do coordinator-agy leva --brief, se a do coordinator.js não leva?",
      "decision": "Leva --brief (REQ-020 pede a forma breve). A revisão mostra exit, path e sha256 da linha e manda ler o arquivo, como o fmtChecks. A falta do --brief no coordinator.js:1486 fica como achado para o dono.",
      "basis": "REQ-020 e o comentário do dono na #13 (run --brief na linha CAPTURE); agents/implementer.md:44 já trata o --brief.",
      "alternative": "Copiar a linha sem --brief do coordinator.js, contra o REQ-020.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "Quem gera o pacote do revisor final no agy, e o que acontece se ele falhar?",
      "decision": "O script gera por subprocesso (review-package.mjs, base por merge-base no roadmap-release e S.run.base no coordinator), com caminho literal em pt-evidence/review. O prompt dá o caminho. A base do merge-base só vale se casar ^[0-9a-f]{40,64}$. Se a base for inválida, o pacote falhar por exit ou qualquer exceção escapar ao gerá-lo, o prompt traz o comando do pacote para o revisor rodar e ler, a forma do modo restricted. Isso nunca vira erro da execução. O final_prompt do coordinator mantém ls-files --others --exclude-standard; com commits: none, o script grava também o <task_id>-worktree.diff, coberto por um teste.",
      "basis": "O agy faz o trabalho determinístico por subprocesso (cabeçalho de roadmap-release-agy.py :7-8). O run_command do agy é pwsh e não aceita $(...) (agy-bridge.py:167). O js usa diff bruto no revisor final (roadmap-release.js:3130), então o agy fica à frente do js.",
      "alternative": "Dar o comando do pacote ao revisor em toda rodada, como o coordinator.js:1524, o que gasta uma chamada de ferramenta e depende do pwsh.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R7",
      "question": "Onde e como o prune roda na limpeza agy?",
      "decision": "No roadmap-release agy: prune --task-prefix <E>- por subprocesso, no worktree da entrega (antes do worktree remove, se registrado) e no de integração (como o js); falha por exit ou por exceção vira o concern capture evidence not pruned (exit N), nunca erro. No coordinator-agy: prune --task-prefix <task_id>- --cwd ROOT no fim done; uma falha ou exceção não muda o done, como no js. O teste confere no log de processos o prune com --cwd <wt> antes do worktree remove.",
      "basis": "roadmap-release.js:2459-2461 e coordinator.js:1774. O pt-evidence vem de --absolute-git-dir, que num worktree é próprio dele (capture.mjs gitDirOrThrow :96), então as capturas do implementador ficam no git-dir do worktree da entrega.",
      "alternative": "Só no worktree de integração, como o js, o que deixa as capturas da entrega quando o worktree sujo é mantido.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R8",
      "question": "Como portar o texto do authorize-external (#30), que no js vive fora do pure?",
      "decision": "Portar a montagem do opTasks (roadmap-release.js:2945-2949) para op_tasks(held, committed, also_held, awaiting) em Python, com os mesmos argumentos das duas chamadas, noFiles lido do pure. O canto raro registrado no E55 (to run before it on resume para tarefa local sem arquivos já fechada por pessoa) fica igual nos dois caminhos.",
      "basis": "REQ-026 pede o mesmo texto do js; opTasks é uma closure do estágio de tarefas, fora do bloco pure, e movê-lo gastaria caracteres do .js (R1).",
      "alternative": "Mover opTasks para o pure e chamá-lo pelo call_pure.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R9",
      "question": "O que fazer com a frase de agents/implementer.md:49 que diz que o agy usa a regra sem CAPTURE?",
      "decision": "Tirar só o parêntese (used by agy). A frase testada em agent-contracts.test.mjs:44 continua.",
      "basis": "Depois desta entrega o implementador agy recebe CAPTURE:; a frase ficaria falsa. agent-contracts.test.mjs confere a frase sem o parêntese.",
      "alternative": "Deixar a frase como está.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R10",
      "question": "Em qual README ficam as lacunas restantes, e quais são?",
      "decision": "Na lista Open gaps da seção Antigravity (agy) de plugins/productivity-tools/README.md: sai a linha da #13. Ficam testes removidos, pisos e finish-merge com remoções (#15, E64); pacote nativo (#16, E65); spec-writer e plan-writer sem nota de ferramentas; sem medida antecipada (E49); escolha do dono gravada como ruling do executor (#32); CAPTURE e pacote provados só em runtime simulado.",
      "basis": "O comentário de adiamento da #13 aponta essa seção (E52) como o lugar das lacunas; a fase do card sai com as lacunas restantes listadas no README.",
      "alternative": "Listar as lacunas no README da pasta do roadmap, que nenhum usuário do plugin lê.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R11",
      "question": "Os testes T6 e T7 do release agy usam checks copiados sem captura em tarefas test-first; o que fazer com eles quando o testFirstGap passa a exigir linhas de captura?",
      "decision": "O driver do teste ganha um efeito que roda um processo durante a resposta simulada, e o implementador desses testes roda o capture.mjs de verdade (vermelho e depois verde) e devolve as linhas. Nenhum teste é removido, e nenhuma asserção fica mais frouxa.",
      "basis": "Com cap, testFirstGap só aceita linhas que conferem (roadmap-release.js:869-872), e o pairs só lê o pt-evidence da tarefa; os fixtures atuais (CHECKS_FIRST, roadmap-release-agy.test.mjs:904) não teriam par.",
      "alternative": "Marcar as tarefas desses testes como exempt de test-first, o que muda o que eles provam.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R12",
      "question": "O without_approve do agy tira o parallelOk em Python ou pelo withoutApprove do pure?",
      "decision": "Em Python, no próprio without_approve: tira approveRulings e parallelOk.",
      "basis": "O fallback do crash_result (:2952) roda quando o call_pure pode ter falhado; um ajuste em Python vale em todas as saídas. O PURE_RESUME_JS já usa o withoutApprove do pure, que tira os dois.",
      "alternative": "Trocar o without_approve por call_pure('withoutApprove(p)'), que falha junto com o Node no caminho de queda.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": [],
  "externalEffects": [],
  "edgeCases": [
    {
      "id": "C1",
      "input": "O implementador agy copia a linha de captura com um caractere trocado.",
      "expected": "Se o JSON segue válido, com tool capture e nonce do prefixo da tarefa, o script relê pelo capture.mjs line e a reimpressão que confere substitui o output. Se a troca quebra o JSON, o check fica como veio e o test-first decide pelo pairs."
    },
    {
      "id": "C2",
      "input": "Retomada com capturas de uma execução morta no pt-evidence da tarefa.",
      "expected": "O pairs e o line filtram pelo prefixo do RUN_TAG novo, então as linhas antigas não formam par nem são relidas."
    },
    {
      "id": "C3",
      "input": "review-package.mjs falha (base inválida ou não ancestral, ref que não resolve, exceção ao gravar).",
      "expected": "O prompt do revisor final traz o comando do pacote para ele rodar e ler, nunca um git diff para ler na saída, e a execução segue."
    },
    {
      "id": "C4",
      "input": "Caminho tardio: T1 já commitada e agora declarada externa sem autorização, T2 local por rodar, T3 externa retida.",
      "expected": "Para T3, o doNow diz tasks already committed on <br>: T1, to run before it on resume: T2 e each also awaits its own authorization: T1, como o js em :2958."
    },
    {
      "id": "C5",
      "input": "Canto raro do E55: T2 local sem arquivos e já fechada por pessoa, antes de uma tarefa externa retida.",
      "expected": "O texto sai igual ao do js, inclusive o to run before it on resume dessa tarefa, a pendência já registrada do E55."
    }
  ]
}
```
