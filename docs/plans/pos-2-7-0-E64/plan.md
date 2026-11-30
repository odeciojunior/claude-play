# Plano E64 -- Paridade agy: testes removidos e blob da spec

**Roadmap:** docs/plans/roadmap-pos-2-7-0/

Spec: `docs/plans/pos-2-7-0-E64/spec.md`. Muda só `roadmap-release-agy.py`, o teste dele e o README do plugin (R1 da spec). As referências "AC", "R" e "C" abaixo são as da spec; as linhas citadas são as de antes da Tarefa 1.

Caminhos (relativos à raiz do worktree):

- `PY` = `plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.py`
- `TS` = `plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs`
- `JS` = `plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js` (só leitura)

Regras de execução para todas as tarefas:

- Teste primeiro: escrever o teste, ver falhar, implementar, ver passar. Commit da tarefa: `E64 T<n>: <resumo>`, só com os arquivos da tarefa. Exceção: `E64 C2 flash read` e `E64 AC3 clause absent` são guardas e podem passar antes da implementação; não forçar a falha.
- As tarefas rodam em série, uma de cada vez, cada uma com revisão.
- `TS` inteiro leva de 7 a 10 minutos: rodar só os checks filtrados da tarefa. Cada check exige um mínimo de testes passando e nenhum pulado, porque um filtro que não casa nada passa em silêncio. O mínimo de `"E64 "` é acumulado: 3, 9, 12, 14 e 17 nas Tarefas 1 a 5.
- Todo teste novo começa com `E64 ` e o nome não contém `T4 contract`, `T5 `, `T6 `, `T7 `, `C1:`, `guard:`, `static`, `E63 ` nem `E52`, para os filtros de regressão manterem a contagem.
- Bases medidas neste worktree antes da Tarefa 1: `T5 ` 17, `T6 ` 8, `T7 ` com `C1:` 7, `guard:` 13, `static` 4, `E63 ` 21, `T4 contract` 3, `E52 AC2` 6; `E52 AC1` em `agy-bridge.test.mjs` 3.
- Nenhum teste ou assert existente sai ou fica mais frouxo. A única mudança em asserção existente é a da Tarefa 1 (`FLASH_ANSWER`). Se outra parecer necessária, parar e relatar qual, onde e por quê.
- Funções do bloco `pure` são chamadas por `pure()`, nunca copiadas para Python.

## Tarefas

### Tarefa 1: Saída do portão de testes em arquivo, com outPath, outSha e marca fallback

`PY` e `TS`. Cobre a parte de medida do AC4, com a R2 e a R3.

No `PY`:

- Assinaturas: `read_tests_gate(d, r, out_dir=None)`, `measure_defs(defs, wt, rng, out_dir=None)`, `measure_all(wt, exp=None, rng=None, out_dir=None)`, `run_gates(wt, base=None, exp=None, rng=None, out_dir=None)`. Cada uma repassa `out_dir` à seguinte.
- `branch_gates` (`:1825`) passa `'%s/_tmp/%s-gates' % (R.wt, E)`. A linha de base do preflight e os portões do pós-merge ficam sem `out_dir`.
- Em `read_tests_gate`, só no ramo em que o extrator dá o resultado (formato conhecido, `ignoreFailuresWhenChanged` ausente, `None` ou `False`, `total` inteiro e `failedNames` lista) e com `out_dir`: criar a pasta e gravar `r['stdout']` em `<out_dir>/<seq>-<nome do gate saneado>.out` (UTF-8, `newline='\n'`, o mesmo texto entregue a `run_test_extract`). `<seq>` é um contador da run guardado em `R` (lido com `getattr` e padrão 0, porque o snippet não chama `init_run`); o nome saneado troca por `_` o que não casa `[A-Za-z0-9._-]`. `outSha` é o sha256 hexadecimal dos bytes gravados (`import hashlib`) e `outPath` o caminho com barras normais.
- `OSError` na criação ou na escrita não derruba a medida: o resultado sai sem `outPath` e sem `outSha`.
- O retorno do leitor flash ganha `fallback: True` e nunca tem `outPath`.
- Comentários novos em `measure_defs` não citam `capture.mjs`, e nenhuma linha nova junta `capture` e `tail` (o teste `E63 AC5 DEC-019` confere isso).

No `TS`:

- `FLASH_ANSWER` (`:1840`, usado por `assertFlashRead` nos testes `E52 AC2` de formato desconhecido, vitest e `ignoreFailuresWhenChanged`) ganha `fallback: true`. Motivo: a R3 muda o resultado observável do leitor flash; o `deepEqual` continua exato e passa a exigir também a marca.
- Teste `E64 AC4 outPath: ...`: snippet sobre `read_tests_gate` com `GREEN_TAP` e um `out_dir` temporário, chamado duas vezes com um nome de gate com espaço. `outPath` existe dentro de `out_dir`, os bytes são a saída entregue, o sha256 deles é `outSha`, as duas chamadas dão caminhos distintos e nenhum agente roda.
- Teste `E64 AC4 fallback: ...`: saída de formato desconhecido e gate com `ignoreFailuresWhenChanged` saem com `fallback: true`, sem `outPath` e sem arquivo em `out_dir`.
- Teste `E64 AC4 write: ...`: `out_dir` que é um arquivo; o resultado mantém `total`, `skipped` e `failedNames` e não tem `outPath` nem `outSha`.

Commit: `E64 T1: saída do portão com outPath e outSha e leitor flash como fallback`.

### Tarefa 2: Piso de testes removidos nos portões e no merge

`PY` e `TS`. Cobre AC1 (portões e merge), AC2, o argv do AC4 e os casos C1, C2 e C3. Decide se um merge com menos testes passa: revisão em opus.

No `PY`:

- `Deliverable.__init__` cria `self.spec_data = {}` e `self.plan_removed = []`. `load_spec` guarda em `self.spec_data` os dados de cada carga que deu certo; `plan_from` guarda `ld['plan'].get('removedTests') or []` em `self.plan_removed`.
- `declared(self)` devolve a lista `removedTests` de `self.spec_data` seguida de `self.plan_removed`.
- `unv_txt(d)`: porte literal de `unvTxt` (`JS:1782`).
- `removed_floor(self, g, tag, k)`, síncrono, repete `removedFloor` (`JS:3191-3205`) e devolve `{'ok': True, 'n': <mapa>, 'msg': <texto>}` ou `{'ok': False, 'msg': <texto>}`:
  - `one` é avaliado por `pure()` com a mesma expressão do `.js` sobre `R.gates` (assim um `ignoreFailuresWhenChanged` igual a `{}` conta como declarado).
  - Para cada nome em `g['failures']`: sem entrada de `declared()` sem `gate` ou com `gate` igual ao nome, motivo `none`; senão, gate sem `outPath` ou sem `outSha`, motivo `no output file`; nos dois casos o extrator não roda.
  - Senão, uma única chamada por `run_cli`: `node <R.root>/scripts/test-extract.mjs removed --nonce <nonce> --spec <self.spec_abs> --plan <self.plan_abs> --base <self.sync_at> --cwd <self.wt> --output <outPath> --sha <outSha> --gate <nome>`, mais `--single-tests-gate` quando `one`. O nonce é `<R.run_tag>:<E>:removed:<tag><gate>:<k+1>` com `_` no que não casa `[A-Za-z0-9:._@-]`.
  - A linha passa por `_check_run(stdout, 'test-extract', nonce)`. `n[gate]` é `verified` só com `outputSha == outSha`, `gate == nome`, `base == sync_at` e `verified` inteiro; senão 0 com o motivo (`wrong line` ou a recusa do extrator).
  - Nota por gate: `<gate>: baseline <total de self.my_base>, branch <total>, verified <n>` seguida de ` (<motivo>)` ou de `unv_txt(d)`. Mensagem: `only the total fell: <notas unidas por " | ">`. Veredito: `pure('allPass(p.d, p.m, p.b, p.c, p.n)', ...)`; na recusa a mensagem ganha `. Declare them in removedTests and resume, or restore them`.
- `branch_gates` segue `JS:3206-3219`: a cada rodada `o['removedN'] = {}`; depois do teste de `nullAgent`, se `g['ok']` é falso e toda falha está em `pure('totalOnlyGates(p.d, p.m, p.b, p.c)', ...)` com `self.my_base`, chamar `removed_floor`. Não ok devolve `{'ok': False, 'kind': 'conteudo', 'msg': ...}`; ok grava `o['removedN']`, acrescenta o concern `<tag>removed tests: <msg>` e trata o portão como verde. O concern `<tag>removedTests declared, not needed` fica no `elif` desse mesmo teste (`JS:3219`): só quando `g['ok']` já veio verdadeiro de `run_gates` e `declared()` não é vazio, nunca depois de `removed_floor`.
- `post_merge` (`:2067`): `pure('mergeFloor(p.b, p.m, p.n)', ...)` com `o.get('removedN')`.

No `TS`, fixtures novos:

- Config com um só portão `tests`: `env -u NODE_TEST_CONTEXT node --test --test-reporter=tap tests/`. Sem o `env -u`, o `node --test` aninhado não roda arquivo nenhum.
- Repositório: `makeRunRepo` mais um commit com `tests/e1.test.mjs` (um teste `x`, para o comando de evidência do AC1 do plano simulado) e `tests/x.test.mjs` (importa `test` de `node:test`; testes `kept` e `retired`).
- Respostas: plano de duas tarefas com `removedTests` (`file: tests/x.test.mjs`, `name: retired`, `why`, `gate: tests`), com o `measuredPlanBlob` correspondente; a T1 simulada grava `src/s1.mjs` e reescreve `tests/x.test.mjs` sem `retired`, sem acrescentar teste; a T2 não cria `BROKEN.txt`.

Testes:

- `E64 AC1 floor declared: ...` (cenário (a)): um snippet embrulha `Deliverable.removed_floor`, guarda o gate recebido, o sha256 do arquivo de `outPath` no momento da chamada e o retorno, e roda `main()`. A entrega faz o merge; há um concern `removed tests: ... verified 1`; o piso do pós-merge sai descontado (o merge só passa assim); `R.deliv['E1'].out['removedN']` é `{tests: 1}`; `procs` tem uma chamada `test-extract.mjs removed` com nonce `^[0-9a-f]{8}:E1:removed:tests:1$`, `--output` e `--sha` iguais ao `outPath` e ao `outSha` do gate, `--gate tests` e `--single-tests-gate`. Nenhum concern contém `removedTests declared, not needed`.
- `E64 AC1 floor undeclared: ...` (cenário (b)): o mesmo sem `removedTests`; falha `conteudo` com `verified 0 (none)` e o fim `Declare them in removedTests and resume, or restore them`, sem `gates-fix` e sem chamada ao extrator.
- `E64 C1 tampered output: ...`: depois do portão de testes, um portão `kind: exit` que acrescenta um byte a cada `<wtRoot>/_tmp/E1-gates/*.out` existente e sempre sai 0 (na linha de base a pasta não existe). O extrator recusa, `verified 0` com o motivo do sha na nota e a mensagem de recusa; sem merge.
- `E64 AC2 refusal: ...`: snippet com `D = Deliverable.__new__(Deliverable)` (precedente em `TS:2092`), com `E`, `wt`, `spec_abs`, `plan_abs`, `sync_at` (sha real de um repositório temporário), `my_base = {'tests': {'total': 4, 'skipped': 0, 'failedNames': [], 'exit': 0}}`, `spec_data = {}` e `plan_removed` com uma entrada de `gate` `tests`; `R.gates = [{'name': 'tests', 'kind': 'tests', 'cmd': 'x'}]`, `R.run_tag = 'deadbeef'`, `R.root = ROOT`; `g = {'m': {'gates': [gate], 'changedFiles': []}, 'failures': ['tests']}`. Chama `removed_floor` uma vez com arquivo real e `outSha` trocado (recusa) e uma vez com gate sem `outPath` (motivo `no output file`); `procs` tem uma só chamada `removed`.
- `E64 C2 flash read: ...` (guarda): config com um só portão `{ name: 'tests', cmd: 'echo "tests 3 pass 3"', kind: 'tests' }`, plano com `removedTests` e respostas explícitas: `gates: [{...GATE_READ}, {...GATE_READ, total: 2}, {...GATE_READ}]` (base, branch, depois); `gates-fix: { $effects: commitEffects(wt, { 'src/fix.mjs': 'export default 0;\n' }, 'E1 gates-fix: x'), $value: IMPL_DONE() }`; `gates-fix-review: REVIEW_OK({ commitsInRange: 1 })`. Roda `gates-fix` e nenhuma chamada `test-extract.mjs removed`.
- `E64 C3 declared: ...`: `removedTests` declarado com portões verdes deixa o concern `removedTests declared, not needed` e nenhuma chamada `removed`.

Commit: `E64 T2: piso de testes removidos nos portões e no merge do release agy`.

### Tarefa 3: Retomada finish-merge com removed --merge

`PY` e `TS`. Cobre a retomada do AC1 (R5) e o caso C4. Decide se um merge com arquivo de teste apagado passa: revisão em opus.

No `PY`, em `finish_block`, o passo de `JS:2508-2521`:

- Condição: `integ` medido (`removedAsserts >= 0`), `deletedTests` não vazio e `integrityAckMatches` falso para esse merge.
- Uma chamada por `run_cli`: `node <R.root>/scripts/test-extract.mjs removed --merge <sha> --nonce <RUN_TAG>:<E>:removed-merge --spec <self.ap['spec']> --plan <self.ap['plan']> --cwd <R.int_wt>` (nonce saneado como na Tarefa 2), conferida por `_check_run`. Vale só com `merge` igual ao sha e `deletedCovered` lista de strings; senão o motivo é a recusa ou `wrong line`.
- `net = pure('integrityNetOfDeclared(p.i, p.c)', ...)`; os alertas heurísticos e duros passam a sair de `net`.
- Arquivos cobertos viram o concern `resume: deleted test files declared in removedTests and verified at the merge <sha>: <lista>`.
- A nota entra no texto do `mark_broken` como no `.js`: `; removed --merge verified deletedCovered: <lista ou none><unv_txt>` ou `; removed --merge not verified: <motivo>`.

No `TS`, uma variante de `makeInterruptedMerge`:

- `tests/x.test.mjs`, com o conteúdo `import test from 'node:test';` e `test('retired', () => {});` (sem asserção e sem laço), commitado antes da branch de release.
- A branch `feat/E1` só apaga `tests/x.test.mjs` e, conforme o parâmetro, commita `docs/plans/x-E1/spec.md` e `docs/plans/x-E1/plan.md`. Ela não toca `tests/old.test.mjs`: o enfraquecimento herdado de `makeInterruptedMerge` geraria o alerta duro `1 assertions removed`, que `integrityNetOfDeclared` não desconta, e o cenário coberto ficaria `broken`.
- A spec e o plano commitados precisam do bloco `json data` (sem ele o `--merge` recusa com `data-block-missing`): spec = `dataDoc('Spec E1', SPEC_OBJ)` e plano = `dataDoc('Plan E1', PLAN_OBJ)`. Com declaração, os dois ganham `removedTests: [{ file: 'tests/x.test.mjs', name: 'retired', why: 'retired on purpose' }]` (só no plano já bastaria), sem `gate`, que não vale para `--merge`.

Testes:

- `E64 AC1 resume covered: ...` (cenário (c), C4): com a declaração, a linha não fica `broken`, a entrega segue ao pós-merge, há o concern dos arquivos cobertos e `procs` mostra `removed --merge <sha>`.
- `E64 AC1 resume undeclared: ...`: spec e plano sem a declaração; fica `broken`, com `deleted test files: tests/x.test.mjs` e `removed --merge verified deletedCovered: none` no texto da ação `merge-rejected`.
- `E64 AC1 resume refused: ...`: sem spec e plano no merge; fica `broken` com `removed --merge not verified:` e o motivo da recusa.

Commit: `E64 T3: retomada finish-merge confere remoções declaradas`.

### Tarefa 4: Cláusula de testes removidos nas revisões de plano e final

`PY` e `TS`. Cobre AC3 (R9) e a conferência do C3 no mesmo cenário.

No `PY`:

- `rm_clause(self)`: com `declared()` não vazio, o texto literal de `RM_CLAUSE` (`JS:2839`), com o JSON de `pure('JSON.stringify(p)', self.declared())`; vazio, `''`.
- `plan_review`: a cláusula entra depois do JSON das tarefas e do bloco `Issues from the previous round`, antes de `Measure:` (`JS:2846`).
- `review` do `final_stage`: depois de `Alerts` e antes de `Previous issues` (`JS:3131`).

Testes:

- `E64 AC3 clause declared: ...`: a spec declara uma entrada e o plano outra, uma delas com `why` não ASCII; o prompt de `plan-review` e o de cada `final-reviewer` contêm `removedTests declared (`, e o JSON entre os parênteses, lido, é igual à lista spec seguida de plano, com o texto não ASCII sem escape; com portões verdes há o concern `removedTests declared, not needed` e `procs` não tem `test-extract.mjs removed`. Posição: no prompt de `plan-review`, o índice de `removedTests declared (` é maior que o de `THE TASKS THE CODE ACTS ON` e menor que o de `\nMeasure:`; em cada `final-reviewer`, é maior que o de `\nAlerts:` (os três marcadores precisam existir no prompt).
- `E64 AC3 clause absent: ...` (guarda): sem declaração, nenhum dos prompts contém `removedTests declared`.

Commit: `E64 T4: cláusula de testes removidos nas revisões do release agy`.

### Tarefa 5: Plano congelado com --no-spec e pulo de revisão pelo blob

`PY` e `TS`. Cobre REQ-029 (R6), REQ-057 (R7) e o caso C5.

No `PY`:

- `load_plan(False)` manda `--no-spec` ao `check` e ao `emit` do `plan-tool.mjs`, como `JS:2755`.
- `load_spec` mede `git rev-parse HEAD:<self.ap['spec']>` e devolve `blob` só quando casa `^[0-9a-f]{40,64}$`, senão vazio.
- `skip_ok(self, stage, blob, k0)` devolve verdadeiro só com `blob` não vazio e igual a `k0['recorded'][stage][stage]`; aceita `k0` `None`, `recorded` nulo e etapa ausente.
- O pulo da spec (`:2394`) passa a exigir também `self.skip_ok('spec', spec_load.get('blob'), k0)`, escrito na própria linha `spec_skip = self.skip_rev('spec', ...)`; o do plano (`:2562`), `self.skip_ok('plan', self.plan.get('planBlob'), k0)`, na própria linha `plan_skip = self.skip_rev('plan', ...)`. As demais condições ficam.

Testes:

- `E64 REQ-029 frozen: ...`: snippet sobre `load_plan`; com `False` o argv de `check` e de `emit` tem `--no-spec` e não tem `--spec`; sem argumento tem `--spec` e não tem `--no-spec`.
- `E64 REQ-057 blob: ...`: snippet sobre `load_spec` num repositório temporário; com a spec commitada o `blob` é o de `git rev-parse`, sem ela é vazio.
- `E64 REQ-057 skip: ...` (C5): `k0` `None`, `recorded` nulo, blob vazio e blob diferente não pulam; blobs iguais pulam, para `spec` e para `plan`. O mesmo teste confere no fonte do `PY` que a linha com `spec_skip = self.skip_rev('spec'` contém `self.skip_ok('spec', spec_load.get('blob'), k0)` e a linha com `plan_skip = self.skip_rev('plan'` contém `self.skip_ok('plan', self.plan.get('planBlob'), k0)`.

O teste `T7 resume` que já pula as revisões e o `T5 plan-only` da segunda run continuam verdes.

Commit: `E64 T5: plano congelado sem spec e pulo de revisão pelo blob`.

### Tarefa 6: README, lacunas do agy

`plugins/productivity-tools/README.md`, seção "Open gaps" (inglês, R10). Sem mudança de versão.

Linhas literais (números de antes da edição; cada linha começa por dois espaços):

- A linha 86 (começa por `roadmap-release-agy.py` e cita a #15) sai.
- A linha 91 vira exatamente:

```markdown
  - CAPTURE, the review package and the removed tests floor are proven only in simulated runtime.
```

- Logo antes dela entram, nesta ordem, exatamente:

```markdown
  - in agy, commands run by subprocess, so `BASH_RUN` and the `CMD_CAP` limit of `run-record approve` do not apply; verdicts go through the same `recordVerdict` as the `.js`;
  - no delivery checklist item checks the parity between the `.js` and `.py` workflows;
```

- A lista fica coerente: cada item termina em `;` e só o último em `.`. As linhas 87 a 90 já terminam em `;` e não mudam.

Commit: `E64 T6: lacunas do agy no README`.

## Revisão e fecho (orquestrador, fora das tarefas)

As Tarefas 1 a 3 saem com `reviewTier` opus pelo `score.blast` 2. A definição de pronto do card pede ainda a revisão do bloco em opus. No merge, o orquestrador roda o comando de evidência (o `TS` inteiro, com o Python 3.12 local e sem `# SKIP` nos testes `E64`), G1 e G2, e atualiza REQ-029, REQ-030 e REQ-057 pelo roadmap-tracker.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E64",
  "title": "Paridade agy: testes removidos e blob da spec",
  "spec": "spec.md",
  "roadmap": "D:/projects/claude-play-wt/E64/docs/plans/roadmap-pos-2-7-0/",
  "constraints": [
    "Mudam só roadmap-release-agy.py, roadmap-release-agy.test.mjs e plugins/productivity-tools/README.md; nenhum .js, nem coordinator-agy.py ou scripts/agy-bridge.py. Um achado que exija mudar o caminho js para a execução e volta ao delegado opus (DEC-009).",
    "Funções do bloco pure são chamadas por pure(); só unvTxt e o texto do RM_CLAUSE são portados literalmente.",
    "Nenhum teste ou assert existente é removido ou enfraquecido; a única asserção existente que muda é FLASH_ANSWER, que ganha fallback: true (Tarefa 1).",
    "Testes novos começam com 'E64 ' e o nome não contém os padrões dos filtros de regressão. Nunca rodar a suíte G1 nem o arquivo agy inteiro dentro de uma tarefa; teste pulado não conta como verde.",
    "Teste primeiro, com exceção de 'E64 C2 flash read' e 'E64 AC3 clause absent': são guardas, podem passar antes da implementação e a falha não é forçada.",
    "Não executar o CLI agy nem o Antigravity, nada pago, sem context-mode, não encerrar processo alheio.",
    "Trabalhar só no worktree D:/projects/claude-play-wt/E64 (branch e/pos-2.7.0-E64); não editar a pasta do roadmap.",
    "Não subir versão de plugin (DEC-042).",
    "A revisão do bloco antes do merge roda em opus (definição de pronto do card E64).",
    "No Windows, não montar caminhos com barra invertida em heredoc ou argv de shell."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "Saída do portão de testes em arquivo, com outPath, outSha e marca fallback",
      "deps": [],
      "files": {
        "create": [],
        "modify": ["plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.py"],
        "test": ["plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs"]
      },
      "writes": [],
      "produces": ["run_gates(wt, base=None, exp=None, rng=None, out_dir=None); gate de testes com outPath e outSha, ou fallback True"],
      "consumes": [],
      "covers": ["AC4"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 0, "reasoning": 1, "blast": 2, "verifiability": 0 },
      "checks": [
        { "cmd": "node --test --test-name-pattern \"E64 \" plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs", "expect": "exit 0, pelo menos 3 testes passando e 0 pulados" },
        { "cmd": "node --test --test-name-pattern \"E52 AC2\" plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs", "expect": "exit 0, pelo menos 6 testes passando e 0 pulados" },
        { "cmd": "node --test --test-name-pattern \"T6 \" plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs", "expect": "exit 0, pelo menos 8 testes passando e 0 pulados" },
        { "cmd": "node --test --test-name-pattern \"T7 \" --test-name-pattern \"C1:\" plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs", "expect": "exit 0, pelo menos 7 testes passando e 0 pulados" },
        { "cmd": "node --test --test-name-pattern \"guard:\" plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs", "expect": "exit 0, pelo menos 13 testes passando e 0 pulados" },
        { "cmd": "node --test --test-name-pattern \"static\" plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs", "expect": "exit 0, pelo menos 4 testes passando e 0 pulados" },
        { "cmd": "node --test --test-name-pattern \"E63 \" plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs", "expect": "exit 0, pelo menos 21 testes passando e 0 pulados" },
        { "cmd": "node --test --test-name-pattern \"E52 AC1\" plugins/productivity-tools/scripts/agy-bridge.test.mjs", "expect": "exit 0, pelo menos 3 testes passando e 0 pulados" }
      ]
    },
    {
      "n": 2,
      "title": "Piso de testes removidos nos portões e no merge",
      "deps": [1],
      "files": {
        "create": [],
        "modify": ["plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.py"],
        "test": ["plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs"]
      },
      "writes": [],
      "produces": [
        "Deliverable.declared(self) -> lista de removedTests da spec seguida do plano",
        "unv_txt(d) -> str",
        "Deliverable.removed_floor(self, g, tag, k) -> {ok, n, msg} ou {ok: False, msg}"
      ],
      "consumes": [
        { "task": 1, "sig": "run_gates(wt, base=None, exp=None, rng=None, out_dir=None); gate de testes com outPath e outSha, ou fallback True" }
      ],
      "covers": ["AC1", "AC2", "AC4", "C1", "C2", "C3"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 0, "reasoning": 2, "blast": 2, "verifiability": 1 },
      "checks": [
        { "cmd": "node --test --test-name-pattern \"E64 \" plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs", "expect": "exit 0, pelo menos 9 testes passando e 0 pulados" },
        { "cmd": "node --test --test-name-pattern \"E52 AC2\" plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs", "expect": "exit 0, pelo menos 6 testes passando e 0 pulados" },
        { "cmd": "node --test --test-name-pattern \"T5 \" plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs", "expect": "exit 0, pelo menos 17 testes passando e 0 pulados" },
        { "cmd": "node --test --test-name-pattern \"T6 \" plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs", "expect": "exit 0, pelo menos 8 testes passando e 0 pulados" },
        { "cmd": "node --test --test-name-pattern \"T7 \" --test-name-pattern \"C1:\" plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs", "expect": "exit 0, pelo menos 7 testes passando e 0 pulados" },
        { "cmd": "node --test --test-name-pattern \"guard:\" plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs", "expect": "exit 0, pelo menos 13 testes passando e 0 pulados" },
        { "cmd": "node --test --test-name-pattern \"static\" plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs", "expect": "exit 0, pelo menos 4 testes passando e 0 pulados" },
        { "cmd": "node --test --test-name-pattern \"E63 \" plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs", "expect": "exit 0, pelo menos 21 testes passando e 0 pulados" }
      ]
    },
    {
      "n": 3,
      "title": "Retomada finish-merge com removed --merge",
      "deps": [2],
      "files": {
        "create": [],
        "modify": ["plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.py"],
        "test": ["plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs"]
      },
      "writes": [],
      "produces": [],
      "consumes": [
        { "task": 2, "sig": "unv_txt(d) -> str" }
      ],
      "covers": ["AC1", "C4"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 0, "reasoning": 1, "blast": 2, "verifiability": 0 },
      "checks": [
        { "cmd": "node --test --test-name-pattern \"E64 \" plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs", "expect": "exit 0, pelo menos 12 testes passando e 0 pulados" },
        { "cmd": "node --test --test-name-pattern \"T7 \" --test-name-pattern \"C1:\" plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs", "expect": "exit 0, pelo menos 7 testes passando e 0 pulados" },
        { "cmd": "node --test --test-name-pattern \"E63 \" plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs", "expect": "exit 0, pelo menos 21 testes passando e 0 pulados" },
        { "cmd": "node --test --test-name-pattern \"guard:\" plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs", "expect": "exit 0, pelo menos 13 testes passando e 0 pulados" },
        { "cmd": "node --test --test-name-pattern \"static\" plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs", "expect": "exit 0, pelo menos 4 testes passando e 0 pulados" }
      ]
    },
    {
      "n": 4,
      "title": "Cláusula de testes removidos nas revisões de plano e final",
      "deps": [3],
      "files": {
        "create": [],
        "modify": ["plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.py"],
        "test": ["plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs"]
      },
      "writes": [],
      "produces": [],
      "consumes": [
        { "task": 2, "sig": "Deliverable.declared(self) -> lista de removedTests da spec seguida do plano" }
      ],
      "covers": ["AC3", "C3"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 0, "reasoning": 1, "blast": 1, "verifiability": 0 },
      "checks": [
        { "cmd": "node --test --test-name-pattern \"E64 \" plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs", "expect": "exit 0, pelo menos 14 testes passando e 0 pulados" },
        { "cmd": "node --test --test-name-pattern \"T5 \" plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs", "expect": "exit 0, pelo menos 17 testes passando e 0 pulados" },
        { "cmd": "node --test --test-name-pattern \"T6 \" plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs", "expect": "exit 0, pelo menos 8 testes passando e 0 pulados" },
        { "cmd": "node --test --test-name-pattern \"E63 \" plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs", "expect": "exit 0, pelo menos 21 testes passando e 0 pulados" },
        { "cmd": "node --test --test-name-pattern \"static\" plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs", "expect": "exit 0, pelo menos 4 testes passando e 0 pulados" }
      ]
    },
    {
      "n": 5,
      "title": "Plano congelado com --no-spec e pulo de revisão pelo blob",
      "deps": [4],
      "files": {
        "create": [],
        "modify": ["plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.py"],
        "test": ["plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs"]
      },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": ["C5"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 0, "reasoning": 1, "blast": 1, "verifiability": 0 },
      "checks": [
        { "cmd": "node --test --test-name-pattern \"E64 \" plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs", "expect": "exit 0, pelo menos 17 testes passando e 0 pulados" },
        { "cmd": "node --test --test-name-pattern \"T5 \" plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs", "expect": "exit 0, pelo menos 17 testes passando e 0 pulados" },
        { "cmd": "node --test --test-name-pattern \"T7 \" --test-name-pattern \"C1:\" plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs", "expect": "exit 0, pelo menos 7 testes passando e 0 pulados" },
        { "cmd": "node --test --test-name-pattern \"T4 contract\" plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs", "expect": "exit 0, pelo menos 3 testes passando e 0 pulados" },
        { "cmd": "node --test --test-name-pattern \"E63 \" plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs", "expect": "exit 0, pelo menos 21 testes passando e 0 pulados" },
        { "cmd": "node --test --test-name-pattern \"guard:\" plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs", "expect": "exit 0, pelo menos 13 testes passando e 0 pulados" },
        { "cmd": "node --test --test-name-pattern \"static\" plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs", "expect": "exit 0, pelo menos 4 testes passando e 0 pulados" }
      ]
    },
    {
      "n": 6,
      "title": "README, lacunas do agy",
      "deps": [5],
      "files": {
        "create": [],
        "modify": ["plugins/productivity-tools/README.md"],
        "test": []
      },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": [],
      "testFirst": { "exempt": "só documentação" },
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 0, "reasoning": 0, "blast": 1, "verifiability": 1 },
      "checks": [
        { "cmd": "! grep -q \"does not handle declared removed tests\" plugins/productivity-tools/README.md", "expect": "exit 0" },
        { "cmd": "grep -q \"removed tests floor are proven only in simulated runtime\" plugins/productivity-tools/README.md", "expect": "exit 0" },
        { "cmd": "grep -q \"BASH_RUN\" plugins/productivity-tools/README.md", "expect": "exit 0" },
        { "cmd": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools", "expect": "exit 0" },
        { "cmd": "claude plugin validate plugins/productivity-tools", "expect": "exit 0" }
      ]
    }
  ],
  "evidence": [
    { "ac": "AC1", "kind": "test", "command": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs", "external": false, "externalDedupe": null, "blq": null },
    { "ac": "AC2", "kind": "test", "command": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs", "external": false, "externalDedupe": null, "blq": null },
    { "ac": "AC3", "kind": "test", "command": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs", "external": false, "externalDedupe": null, "blq": null },
    { "ac": "AC4", "kind": "test", "command": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs", "external": false, "externalDedupe": null, "blq": null }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Como o trabalho é dividido em tarefas?",
      "decision": "Seis tarefas em série: saída do portão em arquivo, piso nos portões e no merge, retomada finish-merge, cláusula nas revisões, spec e blob, README.",
      "basis": "Segue a ordem das fatias da spec; as cinco primeiras editam os mesmos dois arquivos, então não há paralelismo seguro.",
      "alternative": "Uma só tarefa para o piso inteiro, com a retomada junto.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Qual campo do bloco de dados faz a revisão sair em opus?",
      "decision": "score.blast 2 nas Tarefas 1 a 3 (reviewTier opus pelo roteamento); as Tarefas 4 a 6 ficam com blast 1, e a revisão do bloco em opus vai em constraints.",
      "basis": "plan/1 não tem campo reviewTier; a spec fixa blast 2 para o piso e a retomada e blast 1 para prompts, --no-spec, blob e README.",
      "alternative": "blast 2 em todas as tarefas.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Qual asserção existente precisa mudar por causa da marca fallback?",
      "decision": "Só FLASH_ANSWER em roadmap-release-agy.test.mjs (linha 1840), que ganha fallback: true; o deepEqual de assertFlashRead continua exato.",
      "basis": "A R3 da spec faz o leitor flash devolver fallback true; nenhuma outra asserção do arquivo compara o resultado do flash nem o sufixo de fallback do gateSummary.",
      "alternative": "Comparar o resultado sem a chave fallback, o que enfraqueceria o assert.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Como o fixture mede uma queda real de testes?",
      "decision": "Portão env -u NODE_TEST_CONTEXT node --test --test-reporter=tap tests/, com e1.test.mjs e x.test.mjs já na base e uma T1 simulada que só remove o teste declarado.",
      "basis": "Medido em Node 26.13.1: com NODE_TEST_CONTEXT herdado o node --test aninhado não roda arquivos; sem ele a pasta tests/ sai em TAP com o total. O implementador padrão acrescenta um teste, o que anularia a queda.",
      "alternative": "Portão com echo de um resumo TAP falso, que não exercita o extrator sobre testes reais.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "O item 3 da #15 entra no README?",
      "decision": "Entra como uma linha em Open gaps, descrita como lacuna, sem regra nova.",
      "basis": "A spec admite a nota se couber numa linha; sem ela o item sumiria junto com a linha da #15.",
      "alternative": "Omitir a nota.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "Qual a forma de removed_floor, skip_ok e da conta de portões de testes único?",
      "decision": "removed_floor é síncrono; skip_ok recebe stage, blob e k0 e só decide o blob, ficando as demais condições na chamada; a conta one é avaliada por pure() com a expressão do .js.",
      "basis": "Não há chamada de agente em removed_floor no agy; um método pequeno é testável por snippet; a veracidade de {} difere entre JavaScript e Python.",
      "alternative": "Contar os portões em Python e mover o pulo inteiro para skip_ok.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
