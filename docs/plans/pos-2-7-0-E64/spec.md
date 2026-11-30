# Spec E64 -- Paridade agy: testes removidos e blob da spec

**Roadmap:** docs/plans/roadmap-pos-2-7-0/ (card E64 em `docs/plans/2026-11-29-roadmap-pos-2-7-0.md`; REQ-027, REQ-028, REQ-029, REQ-030, REQ-056, REQ-057; fontes SRC-03 (issue #15) e SRC-14 (bloco G3b); DEC-006, DEC-007, DEC-009, DEC-016, DEC-019)

## Intenção

O `roadmap-release-agy.py` chama `allPass` e `mergeFloor` do bloco `pure` sem o argumento `removed` (`roadmap-release-agy.py:749` e `:2067`). O padrão `{}` (`roadmap-release.js:281` e `:316`) desliga em silêncio o piso de testes removidos: um plano agy que declara `removedTests` nunca tem o desconto, e um total menor nunca é conferido pelo `test-extract.mjs removed`. O caminho agy também não tem o `RM_CLAUSE` nas revisões de plano e final (`roadmap-release.js:2838-2839`, usado em `:2846` e `:3131`), não devolve `outPath`/`outSha` no resultado do portão (`roadmap-release.js:204`) e não trata a retomada `finish-merge` com remoções declaradas (`roadmap-release.js:2508-2521`; no agy, `finish_block`, `roadmap-release-agy.py:2296-2323`). É a issue #15 e a primeira linha de "Open gaps" do README do plugin (`plugins/productivity-tools/README.md:86`).

Esta entrega porta esse comportamento ao agy sobre as funções do `pure` que já existem (`allPass`, `mergeFloor`, `totalOnlyGates`, `integrityNetOfDeclared`) e decide, com evidência, os três requisitos "a-esclarecer": REQ-029 e REQ-057 são implementados (R6, R7); o REQ-030 é registrado, porque o agy já está em paridade ou o item não se aplica (R8). Nenhum arquivo `.js` muda (R1). A leitura do código não achou ponto que exija mudar o caminho js; pela DEC-009, um achado assim no plano ou na execução volta ao delegado opus antes de seguir.

O que só os testes cobrem: nada aqui roda no Antigravity (DEC-009 autoriza código e testes). Os testes rodam o `.py` com `agent()` simulado sobre repositórios git reais, com `test-extract.mjs`, `run-record.mjs` e o bloco `pure` rodando de verdade.

## Escopo

Entra:
- `plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.py`: saída do portão de testes gravada em arquivo com `outPath`/`outSha` (R2), números do leitor flash marcados `fallback` (R3), `removed_floor` e o laço de `branch_gates` com `totalOnlyGates` (R4), `removedN` em `allPass` e `mergeFloor`, `removed --merge` na retomada (R5), `RM_CLAUSE` nas revisões de plano e final (R9), `--no-spec` no plano congelado (R6), blob da spec medido e comparado no pulo (R7).
- `roadmap-release-agy.test.mjs`: testes novos com prefixo `E64`.
- `plugins/productivity-tools/README.md`, "Open gaps": tirar a linha da #15 e registrar o REQ-030 (R10).

Fica fora:
- `roadmap-release.js`, `coordinator.js`, `coordinator-agy.py` e `scripts/agy-bridge.py` (R1). A trava da DEC-006 vale só para o `.js`, que não muda.
- O pacote nativo agy (E65, #16), a #32 no agy e os achados do E63 registrados em `state.md` (diff bruto no js, `committed_before`, menores do revisor final).
- O item 3 da #15 (paridade `.js` x `.py` como item de checklist de entrega): é processo, não código; fica no README como nota da R10 só se couber numa linha, sem regra nova.

Não fazer:
- Não executar o CLI agy nem o Antigravity; nada pago; nenhuma avaliação do context-mode.
- Não rodar a suíte G1 inteira nem a suíte agy inteira dentro de uma tarefa: filtrar por `--test-name-pattern "E64"`. O orquestrador roda a suíte agy no merge. Pulo por falta de Python não conta como verde: rodar com o Python 3.12 local e conferir que os testes `E64` não saem como `# SKIP`.
- Não copiar para Python lógica que o `pure` já tem; só `unvTxt` e o texto do `RM_CLAUSE` vivem fora dele no `.js` (`roadmap-release.js:1782`, `:2839`) e são portados literalmente.
- Não editar a pasta do roadmap.

## Design

**AC1 -- piso nos portões e no merge.** `branch_gates` (`roadmap-release-agy.py:1820`) passa a seguir `branchGates` de `roadmap-release.js:3205-3220`. A cada rodada zera `o['removedN'] = {}`. Quando `g['ok']` é falso e toda falha está em `pure('totalOnlyGates(p.d, p.m, p.b, p.c)', ...)` com `self.my_base`, chama `self.removed_floor(g, tag, k)`. Um resultado não ok devolve `{ok: False, kind: 'conteudo', msg}`; um ok grava `o['removedN'] = n`, acrescenta o concern `<tag>removed tests: <msg>` e trata o portão como verde. Com o portão verde e `declared()` não vazio, sai o concern `<tag>removedTests declared, not needed`. `removed_floor` repete `removedFloor` (`roadmap-release.js:3191-3205`): `one` é verdadeiro quando há exatamente um portão `kind: tests` sem `invariant` nem `ignoreFailuresWhenChanged`; para cada gate em falha, `can` exige uma entrada de `declared()` sem `gate` ou com `gate` igual ao nome; o veredito final é `pure('allPass(p.d, p.m, p.b, p.c, p.n)', ...)` com o mapa `n`, e a mensagem de recusa termina em `. Declare them in removedTests and resume, or restore them`. `post_merge` (`:2067`) passa `o.get('removedN')` a `mergeFloor(p.b, p.m, p.n)`, como `roadmap-release.js:2364`.

A retomada `finish-merge` (`finish_block`, `:2296`) ganha o passo de `roadmap-release.js:2508-2521` (R5): com `integ` medido, `deletedTests` não vazio e sem `acceptIntegrityAlerts` para esse merge, roda `node <R.root>/scripts/test-extract.mjs removed --merge <sha> --nonce <RUN_TAG>:<E>:removed-merge --spec <ap.spec> --plan <ap.plan> --cwd <R.int_wt>` por subprocesso, confere por `_check_run(stdout, 'test-extract', nonce)` que `merge` é o sha e `deletedCovered` é lista de strings, e calcula `net = pure('integrityNetOfDeclared(p.i, p.c)', ...)`. Os alertas heurísticos e duros passam a sair de `net`, não de `integ`; os arquivos cobertos viram o concern `resume: deleted test files declared in removedTests and verified at the merge <sha>: ...`, e a recusa do `removed --merge` entra no texto do `mark_broken` como `; removed --merge not verified: <why>`. Testes em `roadmap-release-agy.test.mjs`: (a) um plano com `removedTests` (gate `tests`, um único portão de testes) cuja tarefa apaga um teste de verdade, com o portão `node --test --test-reporter=tap tests/` em `RUN_CONFIG` próprio, chega ao merge com o concern `removed tests: ... verified 1` e o piso do pós-merge descontado; (b) o mesmo sem a declaração para no portão com a mensagem de recusa; (c) uma retomada `finish-merge` (sobre `makeInterruptedMerge`) que apagou um arquivo de teste declarado não vira `mark_broken` e traz o concern dos arquivos cobertos.

**AC2 -- resultado assinado do extrator chega ao workflow.** `removed_floor` monta o comando `test-extract.mjs removed` com `--nonce <RUN_TAG>:<E>:removed:<tag><gate>:<k+1>` saneado como no `.js`, `--spec <spec_abs> --plan <plan_abs> --base <self.sync_at> --cwd <wt> --output <outPath> --sha <outSha> --gate <nome>` e `--single-tests-gate` quando `one`. Roda por `run_cli` com argv (sem shell), uma vez, porque não há cópia por agente (R4). A linha passa por `_check_run(stdout, 'test-extract', nonce)`, que confere o digest pelo `checkRun` do `pure`. `n[gate]` é `verified` só se `outputSha == outSha`, `gate == nome`, `base == sync_at` e `verified` inteiro; senão é 0 com o motivo (`wrong line`, a recusa do extrator ou `none` quando nada foi declarado para o gate). Um gate sem `outPath` ou sem `outSha` não chama o extrator (o `run_cli` passaria o texto `None`): `n[gate]` é 0 com o motivo `no output file`. A nota de cada gate repete o `.js`: `<gate>: baseline <b>, branch <t>, verified <n>` mais o motivo ou `unv_txt(d)` (porte literal de `unvTxt`, `roadmap-release.js:1782`). Teste: no cenário (a) do AC1, o log de subprocessos do driver mostra uma chamada `test-extract.mjs removed` com o nonce do run, e `o['removedN']` traz `{tests: 1}`. Não há chamada de agente entre a medida e `removed_floor`, então a adulteração é feita por um destes mecanismos: um portão `kind: exit`, depois do de testes, cujo comando acrescenta um byte ao `.out` em `<wtRoot>/_tmp/E1-gates/`; ou um snippet que chama `removed_floor` com `outSha` trocado. Nos dois, o extrator recusa, o portão não passa e a nota diz o motivo; um snippet com gate sem `outPath` confere o motivo `no output file` e nenhuma chamada ao extrator.

**AC3 -- cláusula nas revisões de plano e final.** `declared()` é a soma de `removedTests` dos dados da spec carregada por último (`state['spec_load']['data']`, guardado em `self.spec_data` depois de cada carga) e de `removedTests` do plano carregado por último (`plan_from` passa a guardar `ld['plan'].get('removedTests') or []`). `rm_clause()` devolve, com `declared()` não vazio, o texto literal de `roadmap-release.js:2839`, com o JSON calculado por `pure('JSON.stringify(p)', declared())` para sair igual ao do `.js`; vazio, devolve `''`. No `plan_review` (`:2565`) a cláusula entra depois do JSON das tarefas e do bloco `Issues from the previous round`, no fim desse trecho e antes de `Measure:`, como em `roadmap-release.js:2846`; no `review` do `final_stage` (`:1742`) entra depois de `Alerts` e antes de `Previous issues`, como em `:3131` (R9). Teste: com `removedTests` declarado no plano, os prompts de `plan-review` e de cada `final-reviewer` contêm `removedTests declared (` e o JSON da entrada; sem declaração, nenhum dos dois contém `removedTests declared`. No mesmo cenário declarado, com portões verdes, o resultado traz o concern `removedTests declared, not needed` e o log de subprocessos não tem `test-extract.mjs removed` (C3).

**AC4 -- outPath e outSha no resultado do portão.** O agy não usa `capture.mjs` nos portões: `measure_defs` roda cada comando por `run_shell` e `read_tests_gate` lê o `stdout` em memória (`:665-715`). A "captura" do critério é lida como a saída que o script capturou, gravada por ele num arquivo, por analogia com a DEC-019, sem DEC nova: o resultado observável do critério é cumprido literalmente, sem mudar o texto do card (R2). `run_gates` ganha o parâmetro opcional `out_dir`, levado por `measure_all` e `measure_defs` até `read_tests_gate`. `branch_gates` passa `'%s/_tmp/%s-gates' % (R.wt, E)`, que a limpeza do entregável já apaga (prefixo `<E>-` em `cleanup`, `:2239-2246`). Quando o extrator dá o resultado (formato conhecido, sem `ignoreFailuresWhenChanged`, `total` e `failedNames` válidos), o script grava o `stdout` em `<out_dir>/<seq>-<gate saneado>.out` (UTF-8, `newline='\n'`, o mesmo texto entregue a `run_test_extract`), calcula o sha256 dos bytes gravados e devolve `outPath` (caminho com barras normais) e `outSha` junto de `total`, `skipped` e `failedNames`, como `gateFromCapture` (`roadmap-release.js:204`). Uma falha de escrita (`OSError`) não derruba a medida: o resultado sai sem `outPath`/`outSha`, e `removed_floor` não chama o extrator (motivo `no output file`), o que mantém o piso. O leitor flash e os portões com `ignoreFailuresWhenChanged` não ganham `outPath` e passam a sair com `fallback: True` (R3), o que os tira de `totalOnlyGates` e do desconto em `allPass`, como no `.js`. Teste: um snippet sobre `read_tests_gate` com `GREEN_TAP` e um `out_dir` temporário devolve `outPath` existente cujo sha256 é `outSha`; com saída de formato desconhecido, o resultado tem `fallback: True` e não tem `outPath`; e no cenário (a) do AC1 o argv do `test-extract.mjs removed` tem `--output` e `--sha` iguais a `outPath` e `outSha` do gate medido.

**REQ-029 -- plano congelado com `--no-spec`.** `load_plan(use_spec=False)` (`:1217`) passa a mandar `--no-spec` ao `plan-tool.mjs check` e `emit`, como `planLoadOnce` (`roadmap-release.js:2755`). Sem a flag o `plan-tool.mjs` lê a spec de `data.spec` (`scripts/plan-tool.mjs:329-331`), e um plano congelado conferido contra uma spec já editada pode falhar em `plan_load_fail` antes do `frozenTaskDiffs` (`:2513`). Teste: um snippet que chama `load_plan(False)` registra o argv com `--no-spec` e sem `--spec` (R6).

**REQ-057 -- pulo da spec pelo blob.** `load_spec` (`:1208`) mede `git rev-parse HEAD:<ap.spec>` e devolve `blob` só quando casa `^[0-9a-f]{40,64}$`, como `loadSpec` (`roadmap-release.js:2631`, `:2643`). O pulo da revisão da spec (`:2394`) exige, além do que já exige, `blob` não vazio e igual a `k0['recorded']['spec']['spec']`, como `roadmap-release.js:2671`; o do plano (`:2562`) exige `self.plan['planBlob']` igual a `k0['recorded']['plan']['plan']`, como `:2840` (R7). Para testar sem simular um HEAD que anda entre o setup e a carga, a condição vira o método `skip_ok(stage, ...)`, chamado por um snippet. Ele tolera registro ausente: `k0` pode ser `None` e `recorded` pode ser `null` (`scripts/run-record.mjs:54`), então o acesso é tolerante como no `.js` (`(K0 && K0.recorded && K0.recorded.spec) || {}`), ou a condição inteira vai num `pure(...)`. Casos do teste: `k0=None` e `recorded` nulo não pulam; blob vazio ou diferente do registrado não pula; os dois iguais pulam. O teste T7 de retomada que já pula as revisões continua verde.

**REQ-030 -- execução de comandos e registro de veredito.** Nada muda no código (R8). `BASH_RUN` (`roadmap-release.js:1768-1772`) é texto para um agente `script-runner` sem Bash; o agy roda cada comando por subprocesso (`run_cli`, `sh`) e não tem `runPrompt`. O código de recusa do `recordVerdict` (`roadmap-release.js:1088-1091`) usa `read.exits.status`; o agy chama o mesmo `recordVerdict` do `pure` (`roadmap-release-agy.py:995`) com a leitura do `verify-run.mjs read`, que traz `exits` (`skills/roadmap-release/scripts/verify-run.mjs:180`). O `CMD_CAP` existe no agy (`roadmap-release-agy.py:396`) e protege o registro (`:955`, `:967`); `rec_approve` (`:1112-1118`) e `_read_back` passam argv a `run_cli`, sem `bash -c`, então o corte de 8186 caracteres do Git Bash que o `CMD_CAP` evita não se aplica. O README registra isso numa linha.

**README.** Em "Open gaps" sai a linha da #15; a última linha passa a dizer que CAPTURE, o pacote de revisão e o piso de testes removidos são provados só em runtime simulado; entra uma linha curta: no agy, `BASH_RUN` e o `CMD_CAP` do `run-record approve` não se aplicam porque os comandos rodam por subprocesso (R10).

## Deixado para o plano

- Fatias na ordem do card: piso de removidos (AC1, AC2, AC4, com o `fallback` da R3 e a retomada da R5), cláusula nas revisões (AC3), spec e registro (REQ-029, REQ-057, README).
- Risco: as tarefas do piso (AC1, AC2, AC4 e a retomada) decidem se um merge com menos testes passa, então têm raio de impacto 2 e `reviewTier` opus; a definição de pronto do card exige revisão do bloco em opus. As de prompt, `--no-spec`, blob e README têm raio 1.
- O fixture do cenário (c) do AC1 é uma variante de `makeInterruptedMerge` que commita `ap.spec` e `ap.plan` com `removedTests` e apaga um arquivo `tests/x.test.mjs` com um só `test('nome', ...)` importado de `node:test`, sem laço: o `removed --merge` recusa sem spec e plano no commit, e `deletedCovered` exige `coverageGap` vazio (`scripts/test-extract.mjs:278-311`).
- O fixture dos outros cenários: a tarefa simulada que apaga um teste de verdade em `tests/`, o `RUN_CONFIG` com portão TAP real e como forçar a linha adulterada do AC2. Conferir quais testes existentes afirmam o texto de `gateSummary` de um portão lido pelo flash, que ganha `(fallback: ...)` pela R3, e ajustar a asserção sem apagar o teste.
- Os nomes exatos dos testes, todos começando por `E64`, e o comando filtrado de cada tarefa.
- A atualização de REQ-029, REQ-030 e REQ-057 em `requirements.md` fica com o orquestrador pelo roadmap-tracker, não com uma tarefa do plano.

```json data
{
  "schema": "spec/1",
  "id": "E64",
  "title": "Paridade agy: testes removidos e blob da spec",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dado um plano agy que declara testes removidos, quando portões e merge rodam, então o piso é aplicado nos dois {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dado o mesmo plano, quando o extrator mede os removidos, então o resultado assinado chega ao workflow agy {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs}"
    },
    {
      "id": "AC3",
      "text": "Dado um plano agy com testes removidos declarados, quando os prompts das revisões de plano e final são montados, então a cláusula de testes removidos aparece nos dois {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs}"
    },
    {
      "id": "AC4",
      "text": "Dado um portão agy lido da captura, quando o resultado é montado, então ele traz outPath e outSha, e o comando test-extract removed recebe --output e --sha com esses valores {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Quais arquivos de código mudam?",
      "decision": "Só roadmap-release-agy.py e seu teste, mais o README do plugin; roadmap-release.js, coordinator.js, coordinator-agy.py e agy-bridge.py não mudam, e o porte usa as funções do bloco pure por pure() e o test-extract.mjs por subprocesso.",
      "basis": "DEC-009 manda devolver ao delegado um achado que exija mudar o .js; allPass, mergeFloor, totalOnlyGates, integrityNetOfDeclared e checkRun já estão no pure (roadmap-release.js:52-1607). agy-bridge.py é compartilhado com o coordinator-agy.",
      "alternative": "Estender run_test_extract do agy-bridge.py para manter o arquivo de saída.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "De onde vêm outPath e outSha no agy, que não lê portões por capture.mjs?",
      "decision": "O script grava o stdout do portão de testes lido pelo extrator em <wtRoot>/_tmp/<E>-gates/<seq>-<gate>.out e devolve o caminho e o sha256 dos bytes gravados; a captura do AC4 é lida como essa saída capturada pelo script, por analogia com a DEC-019, sem DEC nova: o resultado observável do critério é cumprido literalmente, sem mudar o texto do card.",
      "basis": "measure_defs roda o comando por run_shell e read_tests_gate lê o stdout em memória (roadmap-release-agy.py:665-715); test-extract removed exige --output e --sha (scripts/test-extract.mjs:366-372); cleanup já apaga _tmp/<E>-* (roadmap-release-agy.py:2239-2246).",
      "alternative": "Rodar os portões agy por capture.mjs run, mudando a medida inteira.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Os números do leitor flash e dos portões com ignoreFailuresWhenChanged ficam marcados como fallback?",
      "decision": "Sim: saem com fallback true e sem outPath, como em gateFromCapture.",
      "basis": "gateFromCapture marca fallback os números do agente (roadmap-release.js:206); allPass, totalOnlyGates e mergeFloor excluem fallback do desconto (roadmap-release.js:284, :310, :321). Sem a marca, um total menor lido pelo flash cairia em removed_floor e sairia com o motivo enganoso no output file.",
      "alternative": "Deixar sem marca e confiar no motivo no output file de removed_floor.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Como o agy roda test-extract removed e confere a linha?",
      "decision": "Por run_cli com argv, uma vez, conferindo a linha por _check_run (checkRun do pure) e os campos outputSha, gate, base e verified como removedFloor do .js; um gate sem outPath ou outSha não chama o extrator e fica com 0 e o motivo no output file.",
      "basis": "askRemoved repete até três vezes porque um agente copia a linha (roadmap-release.js:1774-1781); no agy o script lê o stdout direto, como faz com verify-run.mjs (roadmap-release-agy.py:228).",
      "alternative": "Repetir até três vezes como askRemoved.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "A retomada finish-merge com remoções declaradas entra no E64?",
      "decision": "Entra: finish_block roda test-extract removed --merge e calcula os alertas sobre integrityNetOfDeclared, como roadmap-release.js:2508-2521.",
      "basis": "O AC1 pede o piso no merge, e o README lista essa retomada na linha da #15 (plugins/productivity-tools/README.md:86), que a fase do card manda resolver ou listar.",
      "alternative": "Deixar a retomada como lacuna no README.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "REQ-029: o plano congelado passa --no-spec no agy?",
      "decision": "Sim: load_plan(use_spec=False) manda --no-spec ao check e ao emit do plan-tool.",
      "basis": "Sem a flag o plan-tool lê a spec de data.spec (scripts/plan-tool.mjs:329-331) e pode recusar o plano congelado contra a spec editada; o .js passa --no-spec (roadmap-release.js:2755).",
      "alternative": "Registrar como lacuna, já que data.tasks não muda.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R7",
      "question": "REQ-057: o pulo de revisão compara blobs no agy, e só o da spec ou também o do plano?",
      "decision": "load_spec mede o blob da spec e o pulo da spec exige esse blob igual ao registrado em run.json; o pulo do plano também exige planBlob igual ao registrado, como o .js.",
      "basis": "roadmap-release.js:2671 e :2840 comparam os dois; roadmap-release-agy.py:2394 e :2562 não comparam nenhum, e o plano já tem planBlob medido (:2546).",
      "alternative": "Comparar só o blob da spec, como diz o REQ-057.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R8",
      "question": "REQ-030: BASH_RUN, código de recusa do recordVerdict e CMD_CAP entram como código?",
      "decision": "Não: ficam registrados no README como em paridade ou não aplicáveis, sem código.",
      "basis": "O agy não tem runPrompt e roda comandos por subprocesso; recordVerdict vem do pure (roadmap-release-agy.py:995) com exits do verify-run read (verify-run.mjs:180); CMD_CAP existe e protege o registro (roadmap-release-agy.py:396, :955, :967); rec_approve e _read_back usam argv sem bash -c (:1112-1118).",
      "alternative": "Portar o corte de prep do recordCmd para rec_approve.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R9",
      "question": "Como o texto do RM_CLAUSE é gerado no agy?",
      "decision": "Texto literal de roadmap-release.js:2839, com o JSON por pure('JSON.stringify(p)'), nos mesmos pontos dos prompts do .js: na revisão de plano depois do bloco Issues from the previous round e antes de Measure (:2846), na final depois de Alerts e antes de Previous issues (:3131); declared() soma removedTests da última carga da spec e do plano.",
      "basis": "Mesma cláusula nos dois caminhos evita divergência de revisão; json.dumps do Python formata diferente do JSON.stringify.",
      "alternative": "Gerar o JSON com json.dumps compacto.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R10",
      "question": "O que muda em Open gaps do README?",
      "decision": "Sai a linha da #15; a linha do runtime simulado inclui o piso de testes removidos; entra uma linha dizendo que BASH_RUN e o CMD_CAP do run-record approve não se aplicam ao agy.",
      "basis": "A fase do card exige as lacunas restantes listadas no README; o contexto do E63 deixou a linha da #15 para este entregável.",
      "alternative": "Só apagar a linha da #15.",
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
      "input": "Plano agy com removedTests e total menor no portão, mas o arquivo de saída mudou depois da medida (um portão exit seguinte acrescenta um byte ao .out, ou outSha trocado num snippet).",
      "expected": "test-extract removed recusa, verified fica 0, o portão não passa e a mensagem termina em 'Declare them in removedTests and resume, or restore them' com o motivo na nota do gate."
    },
    {
      "id": "C2",
      "input": "Portão de testes lido pelo leitor flash com total menor que a base.",
      "expected": "O resultado sai com fallback true e sem outPath; totalOnlyGates não o inclui e o caminho é o gates-fix normal, sem chamar test-extract removed."
    },
    {
      "id": "C3",
      "input": "removedTests declarados e portões verdes sem desconto.",
      "expected": "Concern 'removedTests declared, not needed'; nenhum test-extract removed roda."
    },
    {
      "id": "C4",
      "input": "Retomada finish-merge cujo merge apagou um arquivo de teste declarado e verificado por removed --merge.",
      "expected": "O arquivo sai dos alertas duros por integrityNetOfDeclared, entra no concern dos arquivos cobertos e o entregável segue ao pós-merge."
    },
    {
      "id": "C5",
      "input": "Retomada com spec reaproveitada cujo blob em HEAD não pôde ser medido, ou sem registro (k0 None ou recorded nulo).",
      "expected": "A revisão da spec não é pulada, sem exceção no acesso ao registro."
    }
  ]
}
```
