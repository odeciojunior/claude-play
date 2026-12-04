# Plano E125 -- Menos viagens no workflow

Spec: `spec.md` desta pasta. Base: `release/pos-2.10.4` (`0ec9f38e`, já com E122, E127, E129, E123 e E124). Execução no worktree `../claude-play-wt/E125`, branch `feat/pos-2-10-4-E125`, modo Agent: um implementador por tarefa com prova vermelha antes e verde depois, revisão por tarefa (card Pesado) e revisão final. Os caminhos abaixo são relativos a `plugins/productivity-tools/`, salvo os que começam por `docs/`; `workflow/` é `skills/roadmap-release/workflow/` e `rr-scripts/` é `skills/roadmap-release/scripts/`.

Medidas na base, conferidas neste plano: `workflow/roadmap-release.js` com 252.679 caracteres LF (teto do card: 254.600) e `workflow/release-specplan.js` com 76.448 (teto do card: 78.000). Os limites de `workflow/size.test.mjs:27` (255.000 e 120.000) não mudam. Os números de linha da spec continuam válidos na base.

As tarefas seguem as fatias da spec: Tarefas 1 a 3 são a fatia 1 (carga única), 4 e 5 a fatia 2 (antecipado com `envFacts`), 6 e 7 a fatia 3 (lentes em paralelo). Nenhuma tarefa das fatias 1 e 2 depende das 6 e 7, então a fatia 3 pode ser cortada (R10 da spec) revertendo só os commits das Tarefas 6 e 7. Cada fatia fecha com a suíte inteira, o lint do plugin e `claude plugin validate` como checks da sua última tarefa (3, 5 e 7).

## Tarefas

### Tarefa 1: Subcomando load no spec-tool

Primeiro os testes em `scripts/spec-tool.test.mjs`, ver falhar (`comando desconhecido: load`), depois `scripts/spec-tool.mjs`.

Implementação:

- `import { spawnSync } from 'node:child_process'` em `spec-tool.mjs`.
- Função exportada `loadGit(wt, file) -> { blob, head, porcelain: { exit, bytes } }`: o caminho relativo de `file` a partir de `wt` com `path.relative`, separado por `/` também no Windows (`.split(path.sep).join('/')`); roda `git -C <wt> rev-parse HEAD:<rel>`, `git -C <wt> rev-parse HEAD` e `git -C <wt> status --porcelain`. `blob` e `head` são o stdout aparado quando o comando sai 0, `""` quando não (spec não commitada: `rev-parse` sai 128 e `blob` fica `""`, C2). `porcelain.bytes` é o tamanho em bytes do stdout.
- Em `main` (`spec-tool.mjs:396-476`): `load` entra na lista de comandos (`:404`), aceita `--roadmap` e exige `--worktree <wt>` (sem ele, ou com `--json`, sai 2 com o USAGE); ler o arquivo como hoje (`:429-434`, ilegível sai 2). Roda `checkSpec` e `emitSpec` no mesmo processo e imprime uma linha JSON compacta `{ tool: 'spec-tool', command: 'load', path, check: { exit, out }, emit: { exit, out, errors }, blob, head, porcelain }`. `check.out` é o objeto que `check --json` imprime hoje (`:466-469`); `emit.out` é o objeto de `:460`, ou `null` quando o emit falha; `emit.errors` são as linhas que hoje vão para o stderr do emit (`:456-457`), sem `\n`. `check.exit` e `emit.exit` são os códigos que `check` e `emit` dariam. O subcomando sai 0 sempre que mediu.
- USAGE (`:390-394`) ganha `node spec-tool.mjs load <spec.md> [--roadmap <pasta>] --worktree <wt>`.

Testes novos em `spec-tool.test.mjs`, num repositório git temporário (`mkdtempSync` em `os.tmpdir()`, `git init`, commit com `-c user.name=t -c user.email=t@t`), chamando `main` com um `io` que guarda stdout e stderr:

- `E125 AC2: spec-tool load devolve check, emit, blob, head e porcelain iguais aos comandos separados`: compara `check.out` com o JSON de `main(['check', f, '--json'])`, `emit.out` com o de `main(['emit', f])`, `blob` com `git rev-parse HEAD:<rel>`, `head` com `git rev-parse HEAD` e `porcelain` com `{ exit: 0, bytes: 0 }`; um arquivo não rastreado no repositório dá `bytes > 0`.
- `E125 AC2: spec-tool load com check reprovado deixa check.exit 1 e o JSON válido`: spec com erro de esquema; `check.exit === 1`, `check.out.errors` não vazio, `emit.exit === 1`, `emit.out === null`, `emit.errors` com a linha `ERROR`; o processo sai 0.
- `E125 C2: spec-tool load de arquivo não commitado dá blob vazio`.
- `E125 AC2: spec-tool load sem --worktree, com --json ou com opção desconhecida sai 2`.
- `E125 AC2: spec-tool load de arquivo ilegível ou com --roadmap inválido sai 0 com check { exit: 2, out: null } e emit { exit: 2, out: null, errors: [mensagem] }`: no `load`, arquivo ilegível (`:429-434`) e `--roadmap` que `loadRoadmap` recusa (`:446-452`) não saem 2; ficam como medida com código 2 dentro do JSON, e `blob`, `head` e `porcelain` medidos como sempre. O código de saída 2 do processo fica só para erro de uso.

Commit: `feat(productivity-tools): E125, spec-tool load`.

### Tarefa 2: Subcomando load no plan-tool

Primeiro os testes em `scripts/plan-tool.test.mjs`, ver falhar, depois `scripts/plan-tool.mjs`.

- `plan-tool.mjs` importa `loadGit` de `./spec-tool.mjs` (a importação de `:11` já existe; acrescentar o nome).
- Em `main` (`plan-tool.mjs:732-846`): `load` entra na lista (`:740`), aceita `--spec <spec.md>` ou `--no-spec` (a regra de `:779` vale) e exige `--worktree <wt>`; `--json`, `--full`, `--max-width`, `--out`, `--task` e `--lang` saem 2 com `load`. Roda `checkPlan` e `emitPlan` no mesmo processo; `check.out` é o objeto de `:836-839`; `emit.out` é `leanEmit(e.out)` (`:830`), ou `null` com erro; `emit.errors` são as linhas de `:826`. Mesmo formato da Tarefa 1, com `tool: 'plan-tool'`.
- USAGE (`:730`) ganha `node plan-tool.mjs load <plan.md> [--spec <spec.md> | --no-spec] --worktree <wt>`.

Testes novos em `plan-tool.test.mjs`, no padrão da Tarefa 1 (o fixture `fixtures/plan-tool/plan.md` copiado para um repositório temporário com o spec de `fixtures/spec-tool/spec.md`):

- `E125 AC2: plan-tool load devolve check, emit enxuto, blob, head e porcelain iguais aos comandos separados` (com `--spec` e com `--no-spec`);
- `E125 AC2: plan-tool load com check reprovado deixa check.exit 1 e o JSON válido`;
- `E125 C2: plan-tool load de arquivo não commitado dá blob vazio`;
- `E125 AC2: plan-tool load sem --worktree, com --spec e --no-spec juntos ou com --full sai 2`;
- `E125 AC2: plan-tool load de arquivo ilegível sai 0 com check { exit: 2, out: null } e emit { exit: 2, out: null, errors: [mensagem] }` (mesma regra da Tarefa 1; `:781-786` deixa de sair 2 só no `load`).

A cópia dos fixtures no repositório temporário mantém `plan-tool/` e `spec-tool/` como pastas irmãs, porque o bloco do `plan.md` de exemplo cita o spec como `../spec-tool/spec.md`.

Commit: `feat(productivity-tools): E125, plan-tool load`.

### Tarefa 3: Uma chamada por tentativa de carga no release-specplan

Primeiro os testes (`workflow/load-slices.test.mjs` e o teste do AC1 em `workflow/flow.test.mjs`), ver falhar, depois `workflow/release-specplan.js` e `workflow/fixtures/flow-exec.mjs`.

Workflow (`release-specplan.js`):

- `loadVia` (`:830-847`) passa a receber um comando só e o nome da ferramenta esperada: uma chamada `script-runner` por tentativa, rótulo `E<n>:spec-load<k>` ou `E<n>:plan-load<k>`, modelo e esforço de hoje (haiku/low nas tentativas 1 e 2, sonnet/medium da 3 em diante, `:831` e `:834`; R4 da spec), comando `capture.mjs run --nonce ... --task <E>-load --cwd <wt> -- node <tool> load <abs> ... --worktree <wt>`, conferido por `checkCapture` com `cmdDigest` como hoje (`:835`). Saída cortada: `readSlices` de `:840-843` sem mudança; as fatias ficam `E<n>:spec-load<k>-slice<j>`.
- O texto lido é `JSON.parse`; se não é objeto, se `tool` não é a ferramenta esperada, se `command !== 'load'` ou se faltam `check`, `emit`, `porcelain` ou os inteiros `check.exit`, `emit.exit`, `porcelain.exit`, `porcelain.bytes`, a tentativa falha com `loadWhy`. Senão devolve `{ checkExit: check.exit, checkStdout: check.out == null ? '' : JSON.stringify(check.out), emitExit: emit.exit, emitStdout: emit.out == null ? '' : JSON.stringify(emit.out), blob, head, clean: porcelain.exit === 0 && porcelain.bytes === 0 }`. `blob` e `head` passam por `.trim()` como `top` fazia.
- `loadCmds` e `gitCmds` (`:848-849`) e os dois usos (`:850`, `:976`) viram um argv `['node', tool, 'load', abs, ...x, '--worktree', wt]`. `checkSpecLoad` (`:684-700`), `checkPlanLoad` (`:609-618`) e `load3` (`:852-861`) não mudam.

Executor simulado (`fixtures/flow-exec.mjs`):

- `LOAD_LABEL` (`:223`) passa a `/^(E\d+:(?:spec|plan)-load\d)(-slice\d+)?(-retry\d)?$/`. `loadTexts` dá lugar a `loadJson(label, t)`: o texto da linha de `load` montado da resposta antiga `{ checkExit, checkStdout, emitExit, emitStdout, blob, head, clean }`: `tool` pela família do rótulo (`spec-tool` ou `plan-tool`), `check.out` = `JSON.parse(checkStdout)` ou `null` quando não é JSON, `emit.out` idem, `emit.errors: []`, `blob: t.blob || ''`, `head: t.head ?? ''`, `porcelain: { exit: 0, bytes: t.clean === false ? 4 : 0 }`. `loadAnswer` e `loadSlice` (`:225-238`) usam esse texto; a resposta da chamada base continua sendo a linha de `capture.mjs` (inteira quando cabe, cortada com `tailCut` quando não), e `answerOf` (`:275-288`) só deriva as fatias.
- Comentário de `:220-222` atualizado.

`load-slices.test.mjs`:

- `FAKE_TOOL` (`:46-52`) responde a `load`: lê o emit preparado e mede `blob`, `head` e `porcelain` com `git -C <--worktree>` por `spawnSync` (o caminho relativo como na Tarefa 1).
- `sliceCount` (`:145`) e os rótulos `E1:spec-load1-emit-slice<j>` dos testes de `:147`, `:209` e `:223` passam a `E1:spec-load1-slice<j>`; nomes desses testes não mudam. No teste de `:209`, cada carga tem agora um arquivo de stdout só em `pt-evidence/E1-load`, então o gancho usa `.sort()[0]` (hoje `[1]`, o stdout do emit, `:213`) e o rótulo `E1:spec-load1-slice2`.
- Removidos (removedTests): `:162` e `:170`, cada um trocado neste mesmo commit:
  - `E125: os rótulos da carga única são spec-load<k> e plan-load<k>, com as fatias -slice<j>`: os rótulos sem fatia são exatamente `['E1:spec-load1', 'E1:plan-load1']`, há `E1:spec-load1-slice0` e `-slice1`, e nenhum rótulo termina em `-emit`, `-blob`, `-head` nem `-porcelain`.
  - `E125 C1: uma saída de load fatiada dá os mesmos blob, head e clean que uma inteira, e uma fatia com sha256 que não confere faz a tentativa falhar`: `drive` ganha a opção de um emit pequeno; as duas execuções aceitam a carga e o `plan-commit` vê o mesmo `head`; com um gancho que troca o texto de uma fatia de `E1:spec-load1` (sha256 da linha de captura, `release-specplan.js:841`), aparece `E1:spec-load2` e o `spec-commit` só depois dele. Nas duas execuções aceitas (inteira e fatiada), o teste junta o texto devolvido (o `tail` inteiro ou as fatias) e afirma que ele vira JSON com `blob === git rev-parse HEAD:<spec>` do repositório temporário, o mesmo `head` (`git rev-parse HEAD`) e `porcelain` limpo (`exit 0`, `bytes 0`).

`flow.test.mjs` (listas de rótulos e medidas que citam a carga antiga; nomes dos testes não mudam):

- `E119_HAPPY` (`:8182`), `E119_A_CACHED` (`:8211`), `E119_B_CACHED` (`:8252-8257`), `E120_HAPPY` (`:8297`) e `E120_CACHED` (`:8324`) perdem os rótulos `-emit`, `-blob`, `-head` e `-porcelain`. `e120Arrange` (`:8285-8293`) passa a dar uma saída de check grande em JSON válido (por exemplo `JSON.stringify({ tool: 'spec-tool', errors: [], warnings: [...], summary: { exitCode: 0 } })` com mais de `MAX_COPY_BYTES`), porque o `load` carrega `check.out` como objeto. Em `E120_HAPPY` e `E120_CACHED` os rótulos `E1:spec-load1-slice<j>` são gravados de novo pela contagem nova de fatias (o JSON do `load` tem outro tamanho), e `E120_PROMPTS` (`:8312`) também; o comentário diz por quê.
- `E37 T7: a load slice refused by capture is one call, and no -retry2` (`:6611-6617`): a resposta `big` passa a dar a mesma saída de check grande em JSON válido de `e120Arrange`, para que a carga ainda saia fatiada e o primeiro rótulo de fatia seja `E1:spec-load1-slice0`.
- `E10 AC3` (`:3536-3544`): a conta vira `ANTES - 1 + 1` mais as chamadas que ainda existem, sem os 8 rótulos de comando; o comentário de `:3540-3541` diz que E125 juntou os cinco comandos de cada carga.
- `E37 T5 (b)` (`:5638-5648`): a afirmação sobre `E1:spec-load1-blob` passa a afirmar que o prompt de `E1:spec-load1` contém `spec-tool.mjs`, ` load ` e `--worktree`.
- Teste novo `E125 AC1: o caminho feliz de 5 tarefas faz 51 chamadas e corta as latências`: `exec` com a resposta de `E1:plan` trocada por um plano de 5 tarefas (`{ ...OLD_DEFAULT_PLAN, tasks: [1..5] com tier sonnet }`) e `latency: true`; afirma `calls.length === 51`, nenhum rótulo com `-emit`, `-blob`, `-head` ou `-porcelain` e `new Set(ticks.map(t => t.tick)).size <= E125_MAX_TICKS`, com `const E125_MAX_TICKS = 48` (a fatia 3 baixa para 43 na Tarefa 7).

Teto: `release-specplan.js` até 78.000 caracteres LF; `roadmap-release.js` não muda nesta tarefa.

Commit: `feat(productivity-tools): E125, carga única de spec e plano no workflow`.

### Tarefa 4: Subcomando recheck no preflight.mjs

Primeiro os testes em `rr-scripts/preflight.test.mjs`, ver falhar, depois `rr-scripts/preflight.mjs` (script não embutido).

- Despacho em `preflight.mjs:1189`: `process.argv[2] === 'recheck'` vai para `recheckCli(argv)` antes do ramo geral.
- `recheckCli` exige `--repo`, `--worktree`, `--branch` e `--expect` (sem um deles, ou com argumento a mais, imprime o USAGE no stderr e sai 2). Na ordem: `git -C <repo> config rerere.enabled true` (R7 da spec); `git -C <wt> rev-parse HEAD`; `git -C <wt> symbolic-ref --short HEAD`; `git -C <wt> status --porcelain`; `git -C <wt> rev-parse -q --verify MERGE_HEAD`. Imprime uma linha JSON `{ tool: 'release-preflight', command: 'recheck', ok, targetHead, clean, merging, why }`, com `ok` verdadeiro só quando a cabeça é `--expect`, o ramo é `--branch`, `clean` e `!merging`; `why` diz a primeira condição que falhou (`""` com `ok`). Sai 0 quando mediu. `symbolic-ref` que falha (HEAD destacado) é medida, não falha: `ok: false`, `why: "detached HEAD"`, saída 0. Sai 1 só quando `rev-parse HEAD` ou `status --porcelain` falham (com `ok: false` e o motivo).
- `USAGE` (`:1167`) ganha a linha do `recheck`.

Testes em `preflight.test.mjs` (repositório temporário com uma worktree de um ramo `alvo`, `execFileSync` no script):

- `E125 AC3: recheck dá ok no caso limpo e grava rerere.enabled`;
- `E125 C3: recheck dá ok false com cabeça diferente, arquivo sujo, MERGE_HEAD, ramo diferente ou HEAD destacado`, um caso por condição, cada um com o `why` dele e saída 0;
- `E125 AC3: recheck sem --expect sai 2`.

Commit: `feat(productivity-tools): E125, preflight.mjs recheck`.

### Tarefa 5: Medida antecipada com envFacts e conferência no lugar do preflight

Primeiro os testes em `workflow/flow.test.mjs`, ver falhar, depois `workflow/roadmap-release.js` e `workflow/fixtures/flow-exec.mjs`.

Workflow (`roadmap-release.js`):

- O texto do passo 5 do `preflight` (`:1913`) vira uma constante (`ENV_FACTS`) usada nos dois prompts. A medida antecipada (`:1718-1727`) ganha o passo `envFacts` com essa constante e devolve `envFacts`; `S_EARLY` (`:1561`) ganha `envFacts: STR`. A aceitação de `:1729` exige também `typeof r.envFacts === 'string' && r.envFacts.trim()` (R6 da spec). `integrationWorktree` e `envFacts` da medida aceita ficam em variáveis próprias, `EARLY_WT` e `EARLY_ENV`, nunca dentro de `EARLY` (que continua sendo só a medida devolvida por `rereadPreflight`, `:1731`); `envFacts` sai da medida antes de `rereadPreflight`, como `skipped` e `integrationWorktree` saem hoje (`:1730`).
- Uma marca `EARLY_ANSWERED` guarda que a chamada `preflight-early` respondeu `skipped: false`. Sempre que `EARLY_ANSWERED` e `EARLY` termina nulo (recusa por R6, resposta fora da worktree própria, ou recheck recusado), o `preflight` completo, o seu `measureTxt` e o `rereadPreflight` usam `gateNonce('preflight-full', i)` e a tarefa `preflight-full-gates` (`rereadPreflight` de `:1711` ganha o rótulo de nonce e a tarefa como parâmetros): a linha da medida antecipada nunca serve de medida do `preflight`. Sem resposta `skipped: false` (medida desligada, pulada ou nula), nada muda: nonces `preflight` de hoje. O teste `E49 AC2: a skipped, null, empty or outside-worktree early answer keeps the current order` (`:7685`) só conta as linhas de captura e continua valendo.
- Com `EARLY` aceita, no lugar do `preflight` (`:1906-1915`) roda `preflight-recheck`. `NO_ASK` (`:1990`) e `CAP` (`:2452`) ainda não existem nesse ponto: o comando de captura é montado ali de `pluginRootOf(A.trackerCli)` (como `RR`, `:1714`), e o prompt é `runPrompt(cmd)` sem `NO_ASK`, como em `askRemoved` (`:1612`). Até 3 tentativas com `agentType: 'productivity-tools:script-runner'`, rótulos `preflight-recheck`, `preflight-recheck-retry2` e `-retry3`, fase `Preflight`, `schema: S_RUN`, haiku/low nas tentativas 1 e 2 e sonnet/medium na 3. O argv é `['node', <plugin>/skills/roadmap-release/scripts/preflight.mjs, 'recheck', '--repo', REPO, '--worktree', EARLY_WT, '--branch', TARGET, '--expect', EARLY.headSha]` e o comando, `node "<plugin>/scripts/capture.mjs" run --nonce <RUN_TAG>:recheck<t> --task preflight-recheck --cwd <EARLY_WT> -- <argv com shq>`; a cópia é conferida por `checkCapture(raw, { nonce, cmdDigest: commandDigest({ argv }) })` (`commandDigest`, `:1387`).
- Uma linha de captura que confere encerra as tentativas, diga o script `ok` ou não; só uma cópia ruim (linha que não confere) repete. O `tail` é lido como JSON seja qual for o `exit` da captura; `ok` só vale com `tool: 'release-preflight'`, `command: 'recheck'` e `ok === true`.
- Com `ok`: `pre = { ok: true, integrationWorktree: EARLY_WT, targetHead, clean: true, envFacts: EARLY_ENV, baseline: EARLY }`, e o fluxo segue em `:1916`. Sem `ok`: `EARLY = null` e o `preflight` roda completo, com medida, nos nonces `preflight-full`.
- Saem o ramo `(skip: the gates were measured before the discovery)` de `SKIP` (`:1905`) e a linha `if (pre && EARLY)` (`:1919`). `validMeasure`, a linha de base vermelha, `prepNow` e `prepRun` (`:1937-1952`) não mudam.

Executor simulado: resposta padrão de `preflight-recheck` (e `-retry<t>`) como linha de `capture.mjs` assinada (`signedOut`, `commandDigest` do argv lido no prompt, como `loadAnswer`), com o `tail` `{ tool: 'release-preflight', command: 'recheck', ok: expect === FULL('abc1234'), targetHead: FULL('abc1234'), clean: true, merging: false, why }`: o alvo do executor simulado está em `abc1234`, a cabeça que o `preflight` padrão (`flow-exec.mjs:297`) devolve.

Testes novos em `flow.test.mjs`, com `args.repo` e `earlyOf` trazendo `envFacts`:

- `E125 AC3: medida antecipada aceita com envFacts troca o preflight por preflight-recheck`: há `preflight-recheck` com `agentType` `productivity-tools:script-runner`, haiku/low, e não há `preflight`; o prompt de `E1:t1:impl` contém `bash 5; node 24`; o prompt de `preflight-recheck` contém `--expect` com a cabeça da medida.
- `E125 AC3: recheck com outra cabeça descarta a medida antecipada e o preflight mede com nonces preflight-full`: o `preflight` roda com medida, as linhas de captura do seu prompt têm `--task preflight-full-gates`, e a execução segue com a linha de base nova (`E1:setup` presente, `merged: true`).
- `E125 AC3 R6: medida antecipada sem envFacts roda o preflight`: sem `preflight-recheck`, e as linhas de captura do prompt do `preflight` têm `--task preflight-full-gates`.
- `E125 C3: depois de recheck recusado, a linha de captura da medida antecipada copiada pelo preflight é recusada`: o `preflight` responde com a linha da medida antecipada (nonce `preflight`); a medida não vira linha de base (parada `preflight:baseline-invalid`, nenhum rótulo `E1:`).

Testes existentes cujo comportamento a spec muda (nomes iguais, afirmações novas):

- `earlyOf` (`:7352`) passa a pôr `envFacts: 'bash 5; node 24'` quando o teste não dá outro.
- `E49 AC1: with a valid early measure ...` (`:7545`): afirma `preflight-recheck` no lugar de `preflight` em `labels.slice(0, 3)` e nenhuma chamada `preflight`.
- `E129 AC2` (`:7503-7527`): em `resumeOver` (`:7489-7500`), `also` responde `preflight-recheck` com a linha de captura de um recheck `ok` com `targetHead: FULL(tip)`, e o auxiliar aceita `preflight` ausente. Nos três casos (`:7508-7512`), as afirmações sobre o texto `(skip: ...)` (`:7517-7518`) passam a afirmar `preflight-recheck` presente, nenhuma chamada `preflight` e nenhuma ação `preflight:` (`:7519` continua). O controle (`:7521-7526`) não muda: medida pulada, `preflight` com o `run-record.mjs" baseline`.
- `E49 AC1: a red early baseline does not stop before the discovery` (`:7578-7583`): afirma `preflight-recheck` no lugar de `preflight` em `:7580`; a parada `preflight:red-baseline` continua.
- `E49 AC1: a target that moved after the early measure stops after the discovery` (`:7565`) e `E88 C5: the stop after the discovery has no checkout notice` (`:7655`): o `recheck` padrão recusa a cabeça `fff0001`; para a parada continuar depois da discovery, o `preflight` completo responde com uma linha de base de outra cabeça (`baseline: gm('fff0001')`, `targetHead` `abc1234`), e `validMeasure` para como hoje.
- `E124 AC1 dinâmico` (`:8530`): `preflight-recheck` é `script-runner`, já aceito por `E124_OLDER`; a entrada `preflight` continua atingida pelo caminho padrão.

Teto: `roadmap-release.js` até 254.600; a fatia tira o ramo de `SKIP` e o texto duplicado de `envFacts`. A fatia 2 não tem corte: se esta tarefa sozinha passar de 254.600, a execução para no item H1 do dono. Depois do commit, o orquestrador mede o arquivo e decide a fatia 3 pela regra R7 do plano.

Commit: `feat(productivity-tools): E125, medida antecipada com envFacts e conferência por script-runner`.

### Corte da fatia 3 (R7), aplicado em 2026-12-04

Depois da Tarefa 5 o `roadmap-release.js` mediu 254.383 caracteres LF, acima de 253.500. Pela R7 do plano e pela R10 da spec, as Tarefas 6 e 7 não foram implementadas e ficam no bloco como isentas e não executadas. Os critérios AC4 e AC5 e os casos C4 e C5 não são entregues por este card (DEC-051): o `flow.test.mjs` passar não os prova. `E125_MAX_TICKS` fica 48.

### Tarefa 6: Cortada (R7): Rodada restricted da quality depois da spec

Primeiro os testes em `workflow/review.test.mjs`, ver falhar, depois a região `<pure>` de `workflow/roadmap-release.js`.

- `restrictedRound` (`roadmap-release.js:538-541`): com `c.afterSpec === true`, aceita `was.iss` vazio (e continua exigindo `id` em todo achado); sem `afterSpec`, o comportamento de hoje (`review.test.mjs:592` continua valendo).
- `taskIssues` (`:543-550`) não muda: com `afterSpec`, os achados da quality 1 que nenhum veredito fechou ficam.
- `buildTaskReviewPrompt` (`:622-633`) não muda: com `rr` verdadeiro o intervalo já parte de `ctx.was.head` (`:627`).

Testes em `review.test.mjs`, no bloco de `:580`:

- `E125 AC5: com afterSpec, was.iss vazio ainda é rodada restricted e o intervalo parte de was.head`: `buildTaskReviewPrompt(rCtx({ taskReview: { restricted: true }, afterSpec: true, was: { iss: [], head: 'h9' } }), rTask, 'quality', rImpl)` contém `Mode: restricted, quality` e `review-package.mjs" "/wt/E9" h9 HEAD`.
- `E125 C4: com afterSpec, achado sem id leva a revisão completa` (guarda: já passa antes da mudança);
- `E125 AC5: com afterSpec, taskIssues mantém os achados da quality 1 sem veredito que os feche` (guarda: já passa antes da mudança).

A prova vermelha da tarefa é o primeiro teste (`was.iss` vazio com `afterSpec`), que falha hoje por `p.length` em `:540`; os dois guardas são declarados como tais no relatório do implementador.

Teto: `roadmap-release.js` até 254.600.

Commit: `feat(productivity-tools): E125, rodada restricted da quality depois da spec`.

### Tarefa 7: Cortada (R7): Lentes spec e quality em paralelo e quality-restricted1

Primeiro os testes em `workflow/flow.test.mjs` e a resposta padrão em `workflow/fixtures/flow-exec.mjs`, ver falhar, depois o laço de tarefas de `workflow/roadmap-release.js` e `skills/roadmap-release/references/config.md`.

Antes de começar (R7 do plano): medir `roadmap-release.js` depois da Tarefa 5. As Tarefas 6 e 7 só começam com no máximo 253.500 caracteres LF; acima disso a fatia 3 é cortada sem ser implementada.

Workflow (`roadmap-release.js:2680-2699`):

- Antes dos dois `reviewLoop`, a rodada 1 das duas lentes sai por `parallel([spec, quality])`, nessa ordem, com os rótulos, `revAgent`, `reviewModelFor` e `effortFor` de hoje (`:2684-2685`), cada uma com o seu `ctxFor` guardado. O workflow espera as duas antes de qualquer correção (R8 da spec).
- O `reviewLoop` da spec recebe uma função de revisão que devolve o resultado guardado na rodada `1` e chama ao vivo em `1b` e nas seguintes; resposta nula de `parallel` cai no `1b` de `runReviewLoop` (`lib/release-shared.mjs:89-140`, sem mudança). Falha ou parada da spec: a tarefa termina como hoje e a quality 1 é descartada.
- "A spec corrigiu algo" é: o `reviewLoop` da spec chamou a sua função de correção ao menos uma vez (um contador na função de correção de `:2686`; `runReviewLoop` devolve só `{ ok, r }`, `lib/release-shared.mjs:135-139`). Sem correção: o `reviewLoop` da quality usa a quality 1 como está, com o contexto da própria rodada em `taskIssues` e `reviewTruth`. Com correção: a rodada 1 da quality é `E<n>:t<k>:quality-restricted1` (e `quality-restricted1b` na repetição), com `ctxFor({ ..., prev: fmt(achados da quality 1), taskReview: { restricted: true }, afterSpec: true, was: { iss: achados da quality 1, head: headSha da quality 1 }, diffPath: '${WT}/_tmp/${E}-t${t.n}-quality-restricted1.diff' })` (`fmt`, `:119`); com achado sem `id`, `restrictedRound` dá falso e a chamada sai como revisão quality completa, com o mesmo rótulo. Modelo e esforço: `reviewModelFor(t)` e `effortFor`. As rodadas 2 em diante e as correções seguem o `reviewLoop` de hoje.
- Quality 1 nula (resposta nula de `parallel`): não há rodada `restricted`; o `reviewLoop` da quality chama `quality1b` ao vivo como revisão completa, como faz hoje depois de uma rodada 1 nula.

Executor simulado (`fixtures/flow-exec.mjs:307`): a resposta padrão de `E<n>:t<k>:quality-restricted1` tem o mesmo `commitsInRange: 3` das rodadas `spec<k>` e `quality<k>`, porque o padrão de `:308` (2) não é o de uma revisão de tarefa.

`config.md:22`: a frase "It is off by default (two loops, today's model)" fica falsa para a rodada depois da spec; acrescentar que a rodada 1 de spec e quality sai junta e que, quando a spec corrigiu algo, a quality revê só as correções da spec em modo restricted mesmo com `restricted` desligado.

Testes novos em `flow.test.mjs`:

- `E125 AC4: as lentes spec1 e quality1 saem na mesma latência, spec antes`: `latency: true`, `tickOf('E1:t1:spec1') === tickOf('E1:t1:quality1')` e `labels.indexOf('E1:t1:spec1') < labels.indexOf('E1:t1:quality1')`.
- `E125 AC5: correção da spec leva a quality-restricted1 em modo restricted a partir da cabeça da quality 1`: `E1:t1:spec1` pede correção, `E1:t1:spec2` limpa com `headSha` novo; os rótulos `E1:t1:spec-fix1`, `E1:t1:spec2` e `E1:t1:quality-restricted1` aparecem nessa ordem, depois de `E1:t1:quality1`; o prompt contém `Mode: restricted, quality` e o intervalo parte da cabeça da quality 1; modelo e esforço iguais aos de `E1:t1:quality1`.
- `E125 AC5: sem correção da spec não há quality-restricted` (guarda: já passa antes da mudança).
- `E125 C4: achado sem id na quality 1 leva quality-restricted1 em revisão completa`.
- `E125 AC5: falha da spec descarta a quality 1 sem quality-restricted nem correção de quality` (guarda: já passa antes da mudança).
- `E125 AC5: quality 1 nula leva quality1b ao vivo em revisão completa, sem quality-restricted`.

A prova vermelha da tarefa são os testes do AC4, do AC5 com correção e do C5 (b); os guardas são declarados como tais no relatório do implementador.
- `E125 C5 (a): morte em spec-fix1 retoma com spec1 e quality1 do diário`: `makeJournal` (`fixtures/flow-exec.mjs:31-53`), morte em `E1:t1:spec-fix1`; na retomada `cached` tem `E1:t1:spec1` e `E1:t1:quality1`, e nenhuma chamada `impl` ou de correção aparece duas vezes ao vivo.
- `E125 C5 (b): morte em quality1 roda as duas lentes ao vivo de novo e nada que commita se repete`.
- `E125_MAX_TICKS` do teste do AC1 (Tarefa 3) passa de 48 a 43.

Testes existentes cujo comportamento a spec muda (nomes iguais): `a fix round that ends in NEEDS_HUMAN stops an authorized external task at once` (`:1789`) afirma hoje que não há `E1:t1:quality1` (`:1800`); passa a afirmar que não há `E1:t1:quality-fix1`, `E1:t1:quality2` nem `quality-restricted`. `AC2: the default configuration rereads the task range ...` (`:5492`) e os testes com `spec-fix1` listados por `grep -n "spec-fix1" flow.test.mjs` são conferidos; qualquer ajuste de ordem de rótulos fica com o nome do teste.

Teto: `roadmap-release.js` até 254.600. Se não couber, a fatia 3 sai (R10 da spec): reverter os commits das Tarefas 6 e 7, deixar `E125_MAX_TICKS = 48` e informar no relatório; nunca subir teto de teste (H1).

Commit: `feat(productivity-tools): E125, lentes spec e quality em paralelo`.

## Notas de integração

- O G7 (gate em contêiner) e a conferência de G2 a G6 ao fim de cada fatia são passos do orquestrador depois das Tarefas 3, 5 e 7; as tarefas rodam a suíte inteira, o lint do plugin e `claude plugin validate` como checks.
- Nenhum módulo de `lib/` muda; o `embed.mjs --check` nos cinco alvos fica como check das tarefas que tocam os workflows, para provar que as cópias embutidas continuam iguais.
- `SKILL.md` e `operator.md` não mudam: a linha `preflight:baseline-invalid` (`operator.md:25`) continua verdadeira, e nenhum dos dois cita os rótulos `-emit`, `-blob`, `-head`, `-porcelain` nem o passo pulado do `preflight`. Por isso não há teste de comportamento de `.claude/rules/skills.md` neste card; `config.md` muda só na Tarefa 7.
- As chamadas novas (`preflight-recheck` e `quality-restricted1`) levam `agentType` (`script-runner` e `task-reviewer` por `revAgent`); os testes estáticos `E124 AC1` (`flow.test.mjs:8471-8490`) continuam passando sem mudança.
- O check de fumaça da Tarefa 2 lê `docs/plans/pos-2-10-4-E125/plan.md` no worktree: o orquestrador commita este plano na base antes de criar o worktree.
- Corte da fatia 3 (R7 do plano): depois da Tarefa 5, medir `roadmap-release.js`; com mais de 253.500 caracteres LF, as Tarefas 6 e 7 não são implementadas, `E125_MAX_TICKS` fica 48 e o relatório diz que AC4 e AC5 vão para uma versão seguinte (R10 da spec).
- O campo `clean` remontado da carga (`porcelain`) é devolvido por `loadVia`, mas nenhum leitor de hoje o usa (`checkSpecLoad`, `checkPlanLoad` e os usos de `loadSpec`/`loadPlan` leem `head` e `blob`); fica anotado para o E126 decidir se o lê ou se o tira.
- Execução paga, medida real e REQ-027 ficam para o lote do E128. Informar na revisão final a medida final dos dois workflows e a contagem de chamadas e latências do teste do AC1.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E125",
  "title": "Menos viagens no workflow",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-10-4/",
  "constraints": [
    "roadmap-release.js termina cada tarefa com no máximo 254.600 caracteres LF (mede 252.679 antes) e release-specplan.js com no máximo 78.000 (mede 76.448); nenhum limite de size.test.mjs ou discovery-slices.test.mjs sobe.",
    "Nenhuma chamada que continua existindo muda rótulo, modelo ou esforço; preflight-recheck é script-runner haiku/low nas tentativas 1 e 2 e sonnet/medium na 3; quality-restricted1 usa reviewModelFor e effortFor.",
    "coordinator.js e plugins/productivity-tools/lib/ ficam fora; runReviewLoop não muda.",
    "Só os dois testes de load-slices.test.mjs declarados na spec são removidos, cada um trocado no mesmo commit; testes existentes cujo comportamento a spec muda mantêm o nome.",
    "A fatia 3 (Tarefas 6 e 7) pode ser cortada sem desfazer as fatias 1 e 2.",
    "Cada tarefa que muda código tem prova vermelha antes e verde depois; cada tarefa toca no máximo 4 arquivos; commits type(scope): description com a linha Co-Authored-By da sessão.",
    "Sem bump de versão, sem push, sem tag; o repositório é público: só caminhos relativos e nenhum dado privado em texto commitado; AGENTS.md é link simbólico e não se edita.",
    "Comandos que podem esperar stdin rodam com < /dev/null.",
    "Não editar a pasta do roadmap."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "Subcomando load no spec-tool",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/scripts/spec-tool.mjs"
        ],
        "test": [
          "plugins/productivity-tools/scripts/spec-tool.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "spec-tool load <spec.md> [--roadmap <pasta>] --worktree <wt> -> { tool, command: 'load', path, check: { exit, out }, emit: { exit, out, errors }, blob, head, porcelain: { exit, bytes } }",
        "loadGit(wt, file) -> { blob, head, porcelain: { exit, bytes } }"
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
          "cmd": "node --test plugins/productivity-tools/scripts/spec-tool.test.mjs < /dev/null",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/productivity-tools/scripts/spec-tool.mjs load docs/plans/pos-2-10-4-E125/spec.md --roadmap docs/plans/roadmap-pos-2-10-4/ --worktree . < /dev/null",
          "expect": "exit 0, uma linha JSON com \"command\":\"load\" e check.exit 0"
        }
      ]
    },
    {
      "n": 2,
      "title": "Subcomando load no plan-tool",
      "deps": [
        1
      ],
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
      "produces": [
        "plan-tool load <plan.md> [--spec <spec.md> | --no-spec] --worktree <wt> -> { tool, command: 'load', path, check: { exit, out }, emit: { exit, out, errors }, blob, head, porcelain: { exit, bytes } }"
      ],
      "consumes": [
        {
          "task": 1,
          "sig": "loadGit(wt, file) -> { blob, head, porcelain: { exit, bytes } }"
        }
      ],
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
          "cmd": "node --test plugins/productivity-tools/scripts/plan-tool.test.mjs plugins/productivity-tools/scripts/spec-tool.test.mjs < /dev/null",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/productivity-tools/scripts/plan-tool.mjs load docs/plans/pos-2-10-4-E125/plan.md --spec docs/plans/pos-2-10-4-E125/spec.md --worktree . < /dev/null",
          "expect": "exit 0, uma linha JSON com \"command\":\"load\" e check.exit 0"
        }
      ]
    },
    {
      "n": 3,
      "title": "Uma chamada por tentativa de carga no release-specplan",
      "deps": [
        1,
        2
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js",
          "plugins/productivity-tools/skills/roadmap-release/workflow/fixtures/flow-exec.mjs"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/load-slices.test.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "loadVia(E, base, k, argv, tool): uma chamada script-runner por tentativa, rótulo E<n>:<base><k>"
      ],
      "consumes": [
        {
          "task": 1,
          "sig": "spec-tool load <spec.md> [--roadmap <pasta>] --worktree <wt> -> { tool, command: 'load', path, check: { exit, out }, emit: { exit, out, errors }, blob, head, porcelain: { exit, bytes } }"
        },
        {
          "task": 2,
          "sig": "plan-tool load <plan.md> [--spec <spec.md> | --no-spec] --worktree <wt> -> { tool, command: 'load', path, check: { exit, out }, emit: { exit, out, errors }, blob, head, porcelain: { exit, bytes } }"
        }
      ],
      "covers": [
        "AC1",
        "AC2",
        "C1",
        "C2"
      ],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": {
        "ambiguity": 1,
        "reasoning": 2,
        "blast": 1,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node --test \"plugins/productivity-tools/skills/roadmap-release/workflow/*.test.mjs\" < /dev/null",
          "expect": "exit 0"
        },
        {
          "cmd": "node -e \"const f=require('fs');let ok=true;for(const [n,c] of [['roadmap-release.js',254600],['release-specplan.js',78000]]){const s=f.readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/'+n,'utf8').split('\\r\\n').join('\\n').length;console.log(n,s,c);ok=ok&&s<=c}process.exit(ok?0:1)\" < /dev/null",
          "expect": "exit 0, imprime uma linha por arquivo com a medida até o teto"
        },
        {
          "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js < /dev/null",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test \"plugins/**/*.test.mjs\" \".claude/hooks/*.test.mjs\" \"tools/**/*.test.mjs\" < /dev/null",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools < /dev/null && claude plugin validate plugins/productivity-tools < /dev/null && claude plugin validate . < /dev/null",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 4,
      "title": "Subcomando recheck no preflight.mjs",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/scripts/preflight.mjs"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "preflight.mjs recheck --repo <repo> --worktree <wt> --branch <alvo> --expect <sha> -> { tool: 'release-preflight', command: 'recheck', ok, targetHead, clean, merging, why }"
      ],
      "consumes": [],
      "covers": [
        "AC3",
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
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs < /dev/null",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 5,
      "title": "Medida antecipada com envFacts e conferência no lugar do preflight",
      "deps": [
        3,
        4
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js",
          "plugins/productivity-tools/skills/roadmap-release/workflow/fixtures/flow-exec.mjs"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "chamada preflight-recheck (script-runner) no lugar do preflight quando a medida antecipada com envFacts é aceita",
        "gateNonce('preflight-full', i) e tarefa preflight-full-gates depois de recheck recusado"
      ],
      "consumes": [
        {
          "task": 4,
          "sig": "preflight.mjs recheck --repo <repo> --worktree <wt> --branch <alvo> --expect <sha> -> { tool: 'release-preflight', command: 'recheck', ok, targetHead, clean, merging, why }"
        }
      ],
      "covers": [
        "AC3",
        "C3"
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
          "cmd": "node --test \"plugins/productivity-tools/skills/roadmap-release/workflow/*.test.mjs\" < /dev/null",
          "expect": "exit 0"
        },
        {
          "cmd": "node -e \"const f=require('fs');let ok=true;for(const [n,c] of [['roadmap-release.js',254600],['release-specplan.js',78000]]){const s=f.readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/'+n,'utf8').split('\\r\\n').join('\\n').length;console.log(n,s,c);ok=ok&&s<=c}process.exit(ok?0:1)\" < /dev/null",
          "expect": "exit 0, imprime uma linha por arquivo com a medida até o teto"
        },
        {
          "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js < /dev/null",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test \"plugins/**/*.test.mjs\" \".claude/hooks/*.test.mjs\" \"tools/**/*.test.mjs\" < /dev/null",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools < /dev/null && claude plugin validate plugins/productivity-tools < /dev/null && claude plugin validate . < /dev/null",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 6,
      "title": "Cortada (R7): Rodada restricted da quality depois da spec",
      "deps": [
        5
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/review.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "restrictedRound(c) aceita was.iss vazio quando c.afterSpec === true"
      ],
      "consumes": [],
      "covers": [
        "AC5",
        "C4"
      ],
      "testFirst": {
        "exempt": "conformidade: cortada pela R7 do plano (254.383 > 253.500), não implementada; AC4 e AC5 não entregues (DEC-051)"
      },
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
          "cmd": "node --test \"plugins/productivity-tools/skills/roadmap-release/workflow/*.test.mjs\" < /dev/null",
          "expect": "exit 0"
        },
        {
          "cmd": "node -e \"const f=require('fs');let ok=true;for(const [n,c] of [['roadmap-release.js',254600],['release-specplan.js',78000]]){const s=f.readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/'+n,'utf8').split('\\r\\n').join('\\n').length;console.log(n,s,c);ok=ok&&s<=c}process.exit(ok?0:1)\" < /dev/null",
          "expect": "exit 0, imprime uma linha por arquivo com a medida até o teto"
        },
        {
          "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js < /dev/null",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 7,
      "title": "Cortada (R7): Lentes spec e quality em paralelo e quality-restricted1",
      "deps": [
        6
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js",
          "plugins/productivity-tools/skills/roadmap-release/workflow/fixtures/flow-exec.mjs",
          "plugins/productivity-tools/skills/roadmap-release/references/config.md"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "rodada 1 de spec e quality por parallel e chamada E<n>:t<k>:quality-restricted1 (task-reviewer)"
      ],
      "consumes": [
        {
          "task": 6,
          "sig": "restrictedRound(c) aceita was.iss vazio quando c.afterSpec === true"
        }
      ],
      "covers": [
        "AC1",
        "AC4",
        "AC5",
        "C4",
        "C5"
      ],
      "testFirst": {
        "exempt": "conformidade: cortada pela R7 do plano (254.383 > 253.500), não implementada; AC4 e AC5 não entregues (DEC-051)"
      },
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
          "cmd": "node --test \"plugins/productivity-tools/skills/roadmap-release/workflow/*.test.mjs\" < /dev/null",
          "expect": "exit 0"
        },
        {
          "cmd": "node -e \"const f=require('fs');let ok=true;for(const [n,c] of [['roadmap-release.js',254600],['release-specplan.js',78000]]){const s=f.readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/'+n,'utf8').split('\\r\\n').join('\\n').length;console.log(n,s,c);ok=ok&&s<=c}process.exit(ok?0:1)\" < /dev/null",
          "expect": "exit 0, imprime uma linha por arquivo com a medida até o teto"
        },
        {
          "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js < /dev/null",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test \"plugins/**/*.test.mjs\" \".claude/hooks/*.test.mjs\" \"tools/**/*.test.mjs\" < /dev/null",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools < /dev/null && claude plugin validate plugins/productivity-tools < /dev/null && claude plugin validate . < /dev/null",
          "expect": "exit 0"
        }
      ]
    }
  ],
  "evidence": [
    {
      "ac": "AC1",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/scripts/spec-tool.test.mjs plugins/productivity-tools/scripts/plan-tool.test.mjs",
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
      "command": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC5",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    }
  ],
  "removedTests": [
    {
      "file": "plugins/productivity-tools/skills/roadmap-release/workflow/load-slices.test.mjs",
      "name": "the labels follow the commands: spec-load<k>, -emit, -blob (E37 R3), -head, -porcelain, plan-load<k>, -emit, -blob, -head, -porcelain and -emit-slice<j>",
      "why": "A carga única tira os rótulos -emit, -blob, -head e -porcelain; trocado na Tarefa 3 por 'E125: os rótulos da carga única são spec-load<k> e plan-load<k>, com as fatias -slice<j>'.",
      "gate": "G1"
    },
    {
      "file": "plugins/productivity-tools/skills/roadmap-release/workflow/load-slices.test.mjs",
      "name": "head, blob and porcelain come from the checked tail (tailCut 0): they have no slices",
      "why": "head, blob e porcelain vêm dentro da saída única de load; trocado na Tarefa 3 pelo teste de C1 'E125 C1: uma saída de load fatiada dá os mesmos blob, head e clean que uma inteira, e uma fatia com sha256 que não confere faz a tentativa falhar'.",
      "gate": "G1"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Como o executor simulado responde à carga única sem reescrever os testes que dão a resposta antiga de carga?",
      "decision": "Os testes continuam respondendo ao rótulo base com { checkExit, checkStdout, emitExit, emitStdout, blob, head, clean }; flow-exec.mjs monta dali o JSON de load (check.out e emit.out por JSON.parse, null quando não é JSON; tool pela família do rótulo) e a linha de capture.mjs, inteira ou cortada. e120Arrange passa a dar uma saída de check grande em JSON válido, e E120_PROMPTS é gravado de novo.",
      "basis": "Dezenas de testes de flow.test.mjs respondem com specLoadOk e planLoadOf (fixtures/flow-exec.mjs:85-98); trocar só o tradutor de flow-exec.mjs:220-238 mantém esses testes. O load carrega check.out como objeto (R2 da spec), então um texto que não é JSON deixa de ser uma saída grande.",
      "alternative": "Reescrever cada resposta de carga dos testes no formato novo.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "O que fazer com testes existentes cujo comportamento a spec muda, se só dois testes podem sair?",
      "decision": "Mantêm o nome e ganham afirmações novas no mesmo commit da mudança: E10 AC3, E37 T5 (b), E37 T7 da fatia recusada e as listas E119/E120 (E119_B_CACHED incluída) na Tarefa 3; earlyOf, E49 AC1 com medida válida, E49 AC1 da linha de base vermelha, E129 AC2, E49 AC1 do alvo que andou e E88 C5 na Tarefa 5; o teste de NEEDS_HUMAN de flow.test.mjs:1789 na Tarefa 7. Nos dois testes de parada depois da discovery, o preflight completo devolve uma linha de base de outra cabeça, e a parada continua sendo a de validMeasure.",
      "basis": "Spec, removedTests com só dois itens; os nomes desses testes continuam verdadeiros com as afirmações novas, e a regra 'um nome que some é teste removido' fica respeitada.",
      "alternative": "Declarar mais testes removidos e escrever substitutos com nomes novos.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Qual é a resposta padrão de preflight-recheck no executor simulado?",
      "decision": "A linha de capture.mjs assinada com recheck ok quando --expect é FULL('abc1234'), a cabeça que o preflight padrão devolve (flow-exec.mjs:297), e ok false com targetHead FULL('abc1234') quando não é.",
      "basis": "O alvo simulado está em abc1234; uma medida antecipada de outra cabeça (gm('fff0001'), flow.test.mjs:7566) é o caso de alvo que andou, que o recheck tem de recusar (R5 da spec).",
      "alternative": "Responder sempre ok e só recusar nos testes que pedem.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Como o teste do AC1 fica válido se a fatia 3 for cortada?",
      "decision": "O teste entra na Tarefa 3 com 51 chamadas e a constante E125_MAX_TICKS = 48; a Tarefa 7 só baixa a constante para 43. O nome do teste não cita o número.",
      "basis": "Spec, critério 1: 48 latências sem a fatia 3; cortar a fatia 3 é reverter os commits das Tarefas 6 e 7, o que devolve a constante a 48 sem mexer no nome.",
      "alternative": "Escrever o teste só na Tarefa 7.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "A fatia 3 entra em uma tarefa ou em duas?",
      "decision": "Duas: a Tarefa 6 muda só restrictedRound na região pura com testes de unidade em review.test.mjs; a Tarefa 7 liga parallel, quality-restricted1, config.md e os testes de fluxo. As duas são cortadas juntas se o teto não couber.",
      "basis": "O limite de 4 arquivos por tarefa; a mudança pura é pequena e se prova sozinha, e a ligação no laço é a de maior risco (R8 da spec).",
      "alternative": "Uma tarefa só com 5 arquivos.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "Com que código sai preflight.mjs recheck?",
      "decision": "0 quando mediu (ok fica no JSON; symbolic-ref que falha é HEAD destacado, ok false com why 'detached HEAD' e saída 0), 1 só quando rev-parse HEAD ou status --porcelain falham (ok false com o motivo), 2 em erro de uso. No load das Tarefas 1 e 2, arquivo ilegível ou --roadmap inválido também é medida: saída 0 com check e emit de exit 2 e out null.",
      "basis": "A decisão fica no script e o workflow lê ok do JSON; o padrão dos subcomandos load da Tarefa 1 (0 quando mediu, 2 em uso) e do discover.",
      "alternative": "Sair 1 sempre que ok for falso, ou sair 1 também com HEAD destacado.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R7",
      "question": "Quando a fatia 3 é cortada e quando a execução para no dono?",
      "decision": "Depois da Tarefa 5, medir roadmap-release.js: com no máximo 253.500 caracteres LF, seguem as Tarefas 6 e 7; acima disso, a fatia 3 é cortada sem ser implementada e E125_MAX_TICKS fica 48. Se a Tarefa 5 sozinha passar de 254.600, a execução para no item H1; a fatia 2 não tem corte.",
      "basis": "R9 e R10 da spec; a fatia 3 é a que mais cresce o arquivo e precisa de cerca de 1.100 caracteres de folga abaixo do teto de 254.600; decidir antes de implementar evita escrever e reverter duas tarefas.",
      "alternative": "Implementar as Tarefas 6 e 7 e reverter se passarem do teto.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": [
    {
      "id": "H1",
      "kind": "decision",
      "what": "Subir o limite de 255.000 caracteres LF do roadmap-release.js, se as três fatias não couberem.",
      "why": "Passar de 255.000 é decisão do dono (size.test.mjs:27, DEC-034).",
      "blocking": false,
      "workaround": "Cortar a fatia 3 (Tarefas 6 e 7, R10 da spec) e entregar as fatias 1 e 2."
    }
  ]
}
```
