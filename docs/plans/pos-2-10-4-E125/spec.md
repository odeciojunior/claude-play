# Spec E125 -- Menos viagens no workflow

Card E125 de `docs/plans/2026-12-04-roadmap-pos-2-10-4.md` (REQ-022, REQ-027, REQ-050, REQ-051, REQ-077, REQ-078; plano `docs/plans/2026-12-03-plano-release-pos-2-10-4.md`, N13b; DEC-012). Base: `release/pos-2.10.4`, que já tem E122, E127, E129, E123 e E124. Os números de linha abaixo foram medidos nessa base.

## Intenção

Cada passo determinístico do `roadmap-release` custa um agente. Este card corta viagens em três fatias verticais, cada uma entregável sozinha:

1. **Carga única.** Os subcomandos `spec-tool load` e `plan-tool load` entregam numa só saída o que hoje pedem cinco chamadas por carga: check, emit, blob, head e porcelain.
2. **Antecipado com `envFacts`.** A medida antecipada passa a trazer `envFacts`. Quando ela é aceita, uma conferência de `targetHead` e `status` por `script-runner` toma o lugar do `preflight` sonnet.
3. **Lentes em paralelo.** As lentes spec e quality da revisão de tarefa correm juntas. Quando a spec pede correção, a quality roda de novo em modo `restricted` (DEC-012).

Medida de hoje no executor simulado, no caminho feliz com 5 tarefas (`exec` de `fixtures/flow-exec.mjs` com um plano de 5 tarefas): **59 chamadas e 56 latências em série**. Esse número é igual ao da base antiga, citado no card. Meta realista: **51 chamadas** (−4 na carga da spec e −4 na do plano) e **43 latências** (−8 das cargas e −5 das lentes). Veja R1.

## Escopo

Dentro:

- `plugins/productivity-tools/scripts/spec-tool.mjs` e `plugins/productivity-tools/scripts/plan-tool.mjs`: subcomando `load`, com testes em `spec-tool.test.mjs` e `plan-tool.test.mjs`.
- `plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js`: `loadVia` faz uma chamada por tentativa.
- `plugins/productivity-tools/skills/roadmap-release/scripts/preflight.mjs`: subcomando `recheck` (script não embutido), com teste em `preflight.test.mjs`.
- `plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js`: `envFacts` na medida antecipada, conferência no lugar do `preflight`, lentes em paralelo e quality em modo `restricted` depois de correção da spec.
- `plugins/productivity-tools/skills/roadmap-release/workflow/fixtures/flow-exec.mjs`, `flow.test.mjs` e `load-slices.test.mjs`: o executor simulado responde à carga única e à conferência; testes novos dos cinco critérios; listas de rótulos atualizadas.

Fora:

- `coordinator.js` e qualquer módulo de `plugins/productivity-tools/lib/`. Nenhuma lib muda, então nenhuma cópia embutida é regenerada e o G5 não é afetado. `runReviewLoop` (`lib/release-shared.mjs:89-140`) fica como está.
- A tabela de roteamento: nenhuma chamada que continua existindo muda de modelo ou de esforço (item 5 de "Só o dono em pessoa decide" do plano).
- Revisão combinada das lentes (N19, só com lote, DEC-012) e pular `test-integrity` (descartado na DEC-012).
- Execução paga. A medida real fica para o lote do E128 (REQ-027).
- Bump de versão, push, tag, `README.md` e `plugin.json`.

O que não fazer:

- Não passar de 255.000 caracteres LF em `roadmap-release.js` (`size.test.mjs:27`) sem decisão do dono (H1). O teto próprio deste card é menor (R9).
- Não mudar rótulo, modelo nem esforço de chamada que continua existindo. Chamada nova ou fundida declara modelo e esforço, e esta spec diz de onde vêm (R4, R5, R8).
- Não deixar um revisor ler enquanto um implementador commita na mesma worktree (R8).
- Não aceitar medida antecipada com alvo que andou. Esse é o risco do card, e a conferência existe para isso (R5).

## Design

### Critério 1 -- 59 para cerca de 50 chamadas no caminho feliz com 5 tarefas

As oito chamadas a menos saem da fatia 1. Hoje `loadVia` (`release-specplan.js:830-847`) faz uma chamada `script-runner` por comando de `loadCmds` e `gitCmds` (`:848-850`, `:976`), com os rótulos `E<n>:spec-load<k>`, `-emit`, `-blob`, `-head` e `-porcelain`. Isso dá cinco chamadas por carga, e o caminho feliz faz uma carga de spec e uma de plano.

Com a carga única fica uma chamada por tentativa. A fatia 2 não muda a contagem: troca uma chamada sonnet por uma `script-runner`, e só no caminho em que a medida antecipada é aceita. A fatia 3 não muda a contagem do caminho feliz, só as latências.

Teste novo em `flow.test.mjs`: o caminho feliz com plano de 5 tarefas (sobrescrevendo a resposta de `E1:plan`, como faz o script de medida descrito na Intenção) com `latency: true`. Ele afirma:

- 51 chamadas;
- nenhum rótulo `-emit`, `-blob`, `-head` nem `-porcelain`;
- no máximo 43 latências distintas, o que cobre também a fatia 3.

Se a fatia 3 for cortada (R10), o limite de latências passa a 48.

### Critério 2 -- carga única em spec-tool e plan-tool

`spec-tool.mjs` ganha `load <spec.md> [--roadmap <pasta>] --worktree <wt>` no `main` (`spec-tool.mjs:390-476`). O subcomando roda no mesmo processo o que `check --json` e `emit` fazem hoje (`checkSpec`, `emitSpec`). Ele também roda três comandos git: `git -C <wt> rev-parse HEAD:<caminho relativo>`, `git -C <wt> rev-parse HEAD` e `git -C <wt> status --porcelain`. O caminho relativo é calculado de `<wt>` com `/` também no Windows.

A saída é uma linha JSON compacta: `{ tool, command: "load", path, check: { exit, out }, emit: { exit, out, errors }, blob, head, porcelain: { exit, bytes } }`. O campo `out` traz o objeto que `check --json` e `emit` imprimiriam, ou `null` quando o comando falha. O campo `errors` traz as linhas de erro que hoje vão para o stderr do `emit`. O formato está em R2.

O subcomando sai com 0 sempre que conseguiu medir. Os códigos de saída de check e emit ficam dentro do JSON. Ele sai com 2 em erro de uso, como os outros subcomandos.

Spec ainda não commitada: `rev-parse` sai com 128 e `blob` fica `""`, sem falhar a carga. Esse é o comportamento de hoje, coberto por `flow.test.mjs:5661`.

Os três comandos git ficam numa função exportada de `spec-tool.mjs`, que passa a importar `spawnSync`. `plan-tool.mjs` já importa de `spec-tool.mjs` (`plan-tool.mjs:11`) e ganha `load <plan.md> [--spec <spec.md> | --no-spec] --worktree <wt>` (`plan-tool.mjs:730-846`), com o mesmo formato e o emit enxuto de hoje (`leanEmit`, `:830`). O texto de USAGE das duas ferramentas ganha a linha nova.

No workflow, `loadVia` passa a ter um comando só por tentativa: `capture.mjs run ... -- node <tool> load <abs> ... --worktree <wt>`. A saída cortada continua sendo lida por `readSlices` (`:839-843`). O workflow remonta a forma que `checkSpecLoad` (`:684-700`) e `checkPlanLoad` (`:609-618`) já leem, `{ checkExit, checkStdout, emitExit, emitStdout, blob, head, clean }`, com `checkStdout = JSON.stringify(check.out)`, `emitStdout = JSON.stringify(emit.out)` (`""` quando `out` é `null`) e `clean = porcelain.exit === 0 && porcelain.bytes === 0`. Essas duas funções e `load3` (`:852-861`) não mudam.

A carga lida que não é do comando `load` da ferramenta esperada, ou que não tem esses campos, conta como tentativa falha (`loadWhy`), como hoje.

Testes:

- `spec-tool.test.mjs` e `plan-tool.test.mjs`, num repositório git temporário:
  - o `load` devolve check, emit, blob, head e porcelain iguais aos dos comandos separados;
  - check reprovado fica em `check.exit` 1, com `out` e o JSON ainda válido;
  - arquivo não commitado dá `blob ""`;
  - erro de uso sai com 2.
- `load-slices.test.mjs`: os testes de `:162` e `:170` saem (removedTests).
  - O de `:162` é trocado por um que afirma os rótulos `E1:spec-load1`, `E1:plan-load1` e as fatias `-slice<j>`.
  - O de `:170` é trocado por um teste de C1. Uma saída de `load` longa o bastante para ser fatiada dá os mesmos `blob`, `head` e `clean` que uma inteira. Uma fatia cujo sha256 não confere com o da linha de captura (`release-specplan.js:841`) faz aquela tentativa falhar.

### Critério 3 -- antecipado com envFacts e conferência por script-runner

A medida antecipada (`roadmap-release.js:1715-1737`) ganha um passo `envFacts`, com o mesmo texto do passo 5 do `preflight` (`:1913`). Esse texto vira uma constante usada nos dois prompts. `S_EARLY` (`:1561`) ganha `envFacts: STR`. A medida só é aceita como hoje (`:1729`) e, além disso, só quando `envFacts` não é vazio (R6).

Com `EARLY` aceita, o `preflight` sonnet (`:1906-1915`) não é chamado. Em seu lugar entra a chamada `preflight-recheck`: `productivity-tools:script-runner` com `runPrompt` (`:1608`) e o comando `capture.mjs run --nonce <RUN_TAG>:recheck<t> --task preflight-recheck --cwd <wt> -- node <plugin>/skills/roadmap-release/scripts/preflight.mjs recheck --repo <repo> --worktree <wt> --branch <TARGET> --expect <EARLY.headSha>`. São até 3 tentativas, conferidas por `checkCapture` com nonce e `cmdDigest`, como em `:1705`.

O subcomando `recheck` de `preflight.mjs` (despacho em `preflight.mjs:1189`) faz o seguinte:

- mede `git -C <wt> rev-parse HEAD`, o ramo da worktree, `status --porcelain` e a presença de `MERGE_HEAD`;
- grava `git -C <repo> config rerere.enabled true`, que hoje é o passo 1 do `preflight` (R7);
- imprime `{ tool: "release-preflight", command: "recheck", ok, targetHead, clean, merging, why }`, com `ok` verdadeiro só quando a cabeça é igual a `--expect`, o ramo é `--branch`, a worktree está limpa e não há merge em curso.

A decisão fica no script, não no `.js`.

Com `ok`, o workflow monta `pre = { ok: true, integrationWorktree, targetHead, clean: true, envFacts: EARLY.envFacts, baseline: EARLY }` e segue em `:1932`. A partir daí, `validMeasure` (`:1937`), a linha de base vermelha, `prepNow` e `prepRun` (`:1951-1952`, prep gravado do E129) não mudam.

Sem `ok` (alvo andou, worktree suja, merge em curso, ramo diferente ou três cópias que não conferem), `EARLY` é descartada e o `preflight` sonnet roda completo, com medida dos gates (R5). Assim, o ramo `(skip: the gates were measured before the discovery)` de `SKIP` (`:1905`) e a linha `if (pre && EARLY)` (`:1919`) saem.

A medida antecipada (`:1723`) e o `preflight` (`:1912`, releitura em `:1711`) usam hoje os mesmos nonces de captura, `gateNonce('preflight', i)` (`:1674`), com a tarefa `preflight-gates`. A leitura de `capture.mjs line` devolve a linha de maior seq de um nonce (`capture.mjs:27`). Depois de um `recheck` recusado, um agente poderia copiar a linha antecipada, e a medida de uma cabeça que andou passaria. Por isso, depois de um `recheck` recusado, o `preflight` completo, o seu `measureTxt` e o `rereadPreflight` usam um rótulo de nonce separado, `gateNonce('preflight-full', i)`, com a tarefa `preflight-full-gates`. Sem `EARLY` (medida antecipada desligada ou pulada), o `preflight` mantém os nonces de hoje.

Teste: o `recheck` devolve outra cabeça e o `preflight` responde com a linha de captura da medida antecipada (nonce `preflight`). Essa medida é recusada e não vira linha de base.

Testes em `flow.test.mjs`, com `args.repo` e a resposta de `preflight-early` aceita trazendo `envFacts: 'bash 5; node 24'`:

- o caso aceito tem `preflight-recheck` (agentType `script-runner`, haiku/low) e não tem `preflight`;
- o prompt de `E1:t1:impl` contém `bash 5; node 24`;
- uma variante com `recheck` devolvendo outra cabeça roda `preflight` com medida e segue com a linha de base nova;
- uma variante sem `envFacts` roda `preflight`.

Em `preflight.test.mjs`: o `recheck` num repositório temporário dá `ok` no caso limpo e `ok: false` com cabeça diferente, arquivo sujo, `MERGE_HEAD` ou ramo diferente.

### Critério 4 -- lentes spec e quality se sobrepõem

No laço de tarefas (`roadmap-release.js:2680-2699`), antes dos dois `reviewLoop`, a rodada 1 das duas lentes sai por `parallel`, nesta ordem: spec, depois quality. Os rótulos e o modelo são os de hoje: `E<n>:t<k>:spec1` e `E<n>:t<k>:quality1`, com `revAgent` (`:1992`), `reviewModelFor` e `effortFor` (`:2685`). O workflow espera as duas antes de qualquer correção, então nenhum implementador commita enquanto um revisor lê (R8).

O `reviewLoop` da spec recebe a rodada 1 já pronta: a função de revisão devolve o resultado guardado na rodada `1` e chama ao vivo em `1b` e nas seguintes. Uma resposta nula de `parallel` cai no `1b` de `runReviewLoop`, como hoje. Se o `reviewLoop` da spec falhar, a tarefa falha como hoje e a quality 1 é descartada: nesse caminho há uma chamada a mais que hoje. Quando a spec não pede correção, a quality 1 é usada e não há chamada `quality-restricted`.

Teste em `flow.test.mjs` com `latency: true`: `tickOf('E1:t1:spec1') === tickOf('E1:t1:quality1')`, e a ordem de despacho é spec antes de quality.

### Critério 5 -- quality de novo em modo restricted depois de correção da spec

Depois do `reviewLoop` da spec, o workflow compara `loop.r.headSha` com o `headSha` da quality da rodada 1.

- **Iguais** (a spec não corrigiu nada): o `reviewLoop` da quality usa essa rodada 1 como está.
- **Diferentes:** a rodada 1 da quality passa a ser uma chamada nova, `E<n>:t<k>:quality-restricted1` (`1b` em `quality-restricted1b`). O prompt vem de `buildTaskReviewPrompt` (`:622-633`) com `taskReview: { restricted: true }`, `afterSpec: true` e `was = { iss: achados da quality 1, head: headSha da quality 1 }`. O intervalo do pacote de revisão vai de `was.head` a `HEAD`, que são só as correções da spec.

`restrictedRound` (`:538-541`) passa a aceitar `was.iss` vazio quando `afterSpec` é verdadeiro. Com isso, a quality 1 limpa também produz uma rodada `restricted`. `taskIssues` (`:543-550`) mantém os achados da quality 1 que nenhum veredito fechou.

Se algum achado da quality 1 não tiver `id`, a chamada sai sem modo `restricted` (revisão quality completa), com o mesmo rótulo.

Quando a quality 1 é reaproveitada como está, `taskIssues` e `reviewTruth` usam o contexto da própria rodada 1, sem modo `restricted`. Só a `quality-restricted1` leva `{ taskReview: { restricted: true }, afterSpec: true, was }`. Modelo e esforço são os das rodadas quality: `reviewModelFor`, que dá opus, com `effortFor` (R8). As correções da quality seguem o `reviewLoop` de hoje.

Teste em `flow.test.mjs`:

- `E1:t1:spec1` pede correção;
- os rótulos `E1:t1:spec-fix1`, `E1:t1:spec2` e `E1:t1:quality-restricted1` aparecem nessa ordem, depois de `E1:t1:quality1`;
- o prompt contém `Mode: restricted, quality` e o intervalo parte da cabeça da quality 1;
- uma variante sem correção da spec não tem `quality-restricted`.

### Garantias de E122, E123, E129 e E124

- **E122:** a retomada sem repetição depende de chaves de diário encadeadas pela ordem de despacho (`fixtures/flow-exec.mjs:31-53`). As duas chamadas de `parallel` são despachadas em ordem fixa, como as fatias do E120 (DEC-037, DEC-047). No executor simulado, um resultado só vai para o diário se a execução não morreu (`fixtures/flow-exec.mjs:47`), e spec1 e quality1 saem na mesma latência. Por isso há dois testes de retomada:
  - (a) morte em `E1:t1:spec-fix1`: na retomada, `E1:t1:spec1` e `E1:t1:quality1` vêm do diário e nenhuma chamada `impl` ou de correção se repete;
  - (b) morte em `E1:t1:quality1`: as duas lentes rodam ao vivo de novo e nada que commita se repete.

  Se o runtime real grava no diário uma chamada do mesmo lote `parallel` que terminou antes da morte, isso não é verificável no repositório e fica para o lote do E128.
- **E123 e E129:** a evidência obsoleta e o prep gravado leem `pre.baseline` e `lastGood`, que a conferência preenche com os mesmos valores que o `preflight` preenchia.
- **E124:** a chamada nova usa `productivity-tools:script-runner` e a nova revisão usa `productivity-tools:task-reviewer`, ambos com arquivo de agente. Os testes estáticos de `flow.test.mjs:8471-8490` continuam valendo sem mudança.
- A suíte de `flow.test.mjs` inteira, que contém os testes desses cards, é a evidência dos critérios 1, 3, 4 e 5.

### Tamanho

Medido hoje:

| Arquivo | Tamanho atual (LF) | Limite do teste | Teto deste card (R9) |
|---|---|---|---|
| `roadmap-release.js` | 252.679 | 255.000 | 254.600 |
| `release-specplan.js` | 76.448 | 120.000 | 78.000 |

A fatia 1 não toca `roadmap-release.js` e encolhe `loadVia`. A fatia 2 tira do `.js` a decisão da conferência, que vai para `preflight.mjs recheck` (script não embutido). Ela também tira o ramo de `SKIP` da medida antecipada e o texto duplicado de `envFacts`, que vira constante. A fatia 3 é a que mais cresce no `.js`.

O plano mede o tamanho depois de cada fatia. Se o teto não couber depois das fatias 1 e 2 com a 3, a fatia 3 é cortada para uma versão seguinte (R10).

## Deixado para o plano

- Nome exato dos testes novos e ajuste do `LOAD_LABEL` e de `loadAnswer` em `fixtures/flow-exec.mjs:223-238` para responder à carga única com a linha de `capture.mjs`.
- Atualização das listas de rótulos que citam `-emit`, `-blob`, `-head` e `-porcelain` (por exemplo `flow.test.mjs:8325-8335`).
- Resposta padrão de `preflight-recheck` no executor simulado.
- Medir com `node -e` o tamanho LF dos dois workflows depois de cada fatia contra o teto de R9.
- Conferir se `references/config.md` ou `references/operator.md` citam rótulos ou o passo do `preflight` que mudam, e ajustar só o texto que ficar falso.
- A ordem das tarefas segue as fatias 1, 2 e 3. Cada fatia fecha com G7 e G2 a G6 verdes.

```json data
{
  "schema": "spec/1",
  "id": "E125",
  "title": "Menos viagens no workflow",
  "mode": "interactive",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dada uma entrega de 5 tarefas no caminho feliz, quando roda no executor simulado, então a contagem de chamadas cai de 59 para cerca de 50 (SRC-02) {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dados spec-tool e plan-tool, quando a carga única roda, então um subcomando entrega o que hoje pede várias chamadas {verify: test; evidence: node --test plugins/productivity-tools/scripts/spec-tool.test.mjs plugins/productivity-tools/scripts/plan-tool.test.mjs}"
    },
    {
      "id": "AC3",
      "text": "Dada a medida antecipada aceita, quando roda no executor simulado, então ela traz envFacts e uma conferência de targetHead e status por script-runner substitui o preflight sonnet {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    },
    {
      "id": "AC4",
      "text": "Dada latência fixa por chamada no executor simulado, quando as lentes spec e quality rodam, então se sobrepõem {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    },
    {
      "id": "AC5",
      "text": "Dada a lente spec pedindo correção, quando o ciclo segue, então a quality roda de novo em modo restricted {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Qual é a contagem de hoje e a meta realista do AC1?",
      "decision": "Medido hoje na release branch: 59 chamadas e 56 latências no caminho feliz com 5 tarefas (igual ao número antigo do card). A meta é 51 chamadas exatas, afirmadas no teste, e no máximo 43 latências (48 se a fatia 3 for cortada); 51 é o 'cerca de 50' do card.",
      "basis": "Medida no executor simulado (fixtures/flow-exec.mjs, exec com plano de 5 tarefas): a fatia 1 tira 4 chamadas de cada carga; as fatias 2 e 3 não mudam a contagem do caminho feliz padrão.",
      "alternative": "Afirmar só 'menos de 55' ou manter a meta de 50 sem medida.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Qual o formato da saída de load?",
      "decision": "Uma linha JSON compacta com check e emit embutidos como objetos (out) mais blob, head e porcelain; o workflow remonta checkStdout e emitStdout com JSON.stringify, e checkSpecLoad, checkPlanLoad e load3 ficam iguais.",
      "basis": "Objetos não pagam o escape de strings JSON aninhadas, o que deixa menos fatias de cópia; o digest do plano é calculado sobre objetos, não sobre texto (release-specplan.js:566).",
      "alternative": "Imprimir checkStdout e emitStdout como strings, na forma exata do retorno de loadVia.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Onde rodam os comandos git da carga única?",
      "decision": "Numa função exportada de spec-tool.mjs com spawnSync, importada por plan-tool.mjs, que já importa de spec-tool.mjs.",
      "basis": "O card e o REQ-022 pedem o subcomando nas duas ferramentas; lib/ não pode usar APIs do Node (DEC-058).",
      "alternative": "Script novo load-artifact.mjs; ou fundir só check e emit, deixando três chamadas git (5 para 3).",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Que rótulo, modelo e esforço tem a carga fundida?",
      "decision": "O rótulo E<n>:spec-load<k> e E<n>:plan-load<k> de hoje (o primeiro comando já não tinha sufixo) e o modelo por tentativa de hoje: haiku/low nas tentativas 1 e 2, sonnet/medium da 3 em diante.",
      "basis": "release-specplan.js:831 e :834 (loadVia com effortFor); a chamada que continua não muda de modelo nem de esforço.",
      "alternative": "Rótulo novo spec-load<k>-all.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Como é a conferência que substitui o preflight e o que acontece quando ela falha?",
      "decision": "Chamada nova preflight-recheck (script-runner, haiku/low nas tentativas 1 e 2, sonnet/medium na 3, rótulos -retry2 e -retry3) de preflight.mjs recheck por capture.mjs run; sem ok, a medida antecipada é descartada e o preflight sonnet roda completo, com medida, e ele e sua releitura usam o rótulo de nonce gateNonce('preflight-full', i) (tarefa preflight-full-gates), para que a linha de captura da medida antecipada (mesmo nonce preflight hoje, roadmap-release.js:1674, :1711, :1723, :1912) não seja aceita como medida da cabeça nova.",
      "basis": "Modelo e esforço vêm da convenção de script-runner do workflow (roadmap-release.js:1612 e :1630). O risco do card é alvo que andou; hoje esse caso termina em needs-operator por validMeasure (:1937), e medir de novo é a saída que não para a execução.",
      "alternative": "Subcomando em run-record.mjs; ou manter needs-operator quando o alvo andou.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "Medida antecipada sem envFacts é aceita?",
      "decision": "Não: sem envFacts não vazio ela não é aceita e o preflight sonnet roda como hoje.",
      "basis": "Os implementadores e revisores recebem envFacts no briefing (roadmap-release.js:581); aceitar sem eles perderia o que o preflight dava.",
      "alternative": "Aceitar e mandar '(not reported)'.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R7",
      "question": "Quem grava rerere.enabled quando o preflight não roda?",
      "decision": "preflight.mjs recheck, antes de medir.",
      "basis": "É o passo 1 do preflight (roadmap-release.js:1909) e não depende de julgamento.",
      "alternative": "Passo novo no prompt da medida antecipada, cuja regra diz que o histórico é só leitura.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R8",
      "question": "Como as lentes correm em paralelo sem quebrar a verdade do git?",
      "decision": "A rodada 1 de spec e quality sai junta por parallel (spec primeiro) e o workflow espera as duas antes de qualquer correção. Quando a cabeça da spec final difere da cabeça da quality 1, a quality roda de novo em quality-restricted1 (task-reviewer, reviewModelFor e effortFor, iguais às rodadas quality), com o intervalo das correções da spec. Achado sem id leva a quality completa. Quality 1 reaproveitada como está usa na verdade (taskIssues, reviewTruth) o contexto da própria rodada, sem modo restricted; só quality-restricted1 leva { taskReview: { restricted: true }, afterSpec: true, was }.",
      "basis": "DEC-012 (lentes em paralelo, quality de novo em restricted); roadmap-release.js:2681-2699 e :538-550. Esperar as duas impede que um revisor leia enquanto o corretor commita.",
      "alternative": "Começar a quality enquanto a spec corrige; ou rodar a quality completa de novo sempre.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R9",
      "question": "Qual é o teto de tamanho deste card?",
      "decision": "roadmap-release.js até 254.600 caracteres LF e release-specplan.js até 78.000, medidos pelo plano depois de cada fatia; os limites de size.test.mjs (255.000 e 120.000) não mudam.",
      "basis": "Hoje 252.679 e 76.448; deixar 400 de folga abaixo do teste para o E126, que depende deste card. Quanto o E126 faz o workflow crescer não foi medido, então a folga de 400 é estimativa.",
      "alternative": "Apertar o limite no size.test.mjs.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R10",
      "question": "Qual fatia sai se o tamanho não couber?",
      "decision": "A fatia 3 (lentes em paralelo, AC4 e AC5), que vai para uma versão seguinte; as fatias 1 e 2 seguem.",
      "basis": "É a que mais cresce no roadmap-release.js e não corta chamadas, só latência; o card é Should (DEC-027).",
      "alternative": "Cortar a fatia 2.",
      "costIfWrong": "low",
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
      "workaround": "Cortar a fatia 3 (R10) e entregar as fatias 1 e 2."
    }
  ],
  "externalEffects": [],
  "removedTests": [
    {
      "file": "plugins/productivity-tools/skills/roadmap-release/workflow/load-slices.test.mjs",
      "name": "the labels follow the commands: spec-load<k>, -emit, -blob (E37 R3), -head, -porcelain, plan-load<k>, -emit, -blob, -head, -porcelain and -emit-slice<j>",
      "why": "A carga única tira os rótulos -emit, -blob, -head e -porcelain; o teste é trocado por um que afirma os rótulos spec-load<k>, plan-load<k> e as fatias -slice<j>.",
      "gate": "G1"
    },
    {
      "file": "plugins/productivity-tools/skills/roadmap-release/workflow/load-slices.test.mjs",
      "name": "head, blob and porcelain come from the checked tail (tailCut 0): they have no slices",
      "why": "head, blob e porcelain deixam de ser chamadas próprias e vêm dentro da saída única de load. É trocado por um teste de C1 em load-slices.test.mjs: uma saída de load fatiada dá os mesmos blob, head e clean que uma inteira, e uma fatia cujo sha256 não confere faz aquela tentativa falhar.",
      "gate": "G1"
    }
  ],
  "edgeCases": [
    {
      "id": "C1",
      "input": "A saída de load passa do limite de cópia.",
      "expected": "A leitura por fatias de capture.mjs slice de hoje junta o texto; a carga segue com os mesmos campos."
    },
    {
      "id": "C2",
      "input": "Spec ou plano ainda não commitado no load.",
      "expected": "blob vazio, sem falha de carga; a revisão roda (como flow.test.mjs:5661)."
    },
    {
      "id": "C3",
      "input": "O recheck vê o alvo com outra cabeça, worktree suja ou merge em curso, ou as três cópias não conferem.",
      "expected": "A medida antecipada é descartada e o preflight sonnet roda completo, com medida, com nonces gateNonce('preflight-full', i); uma resposta que copia a linha de captura da medida antecipada é recusada."
    },
    {
      "id": "C4",
      "input": "A quality 1 tem achado sem id e a spec corrigiu.",
      "expected": "A chamada quality-restricted1 sai em revisão quality completa."
    },
    {
      "id": "C5",
      "input": "Execução morta em E1:t1:spec-fix1, ou em E1:t1:quality1, e retomada.",
      "expected": "Morte em spec-fix1: spec1 e quality1 vêm do diário e nenhuma chamada impl ou de correção se repete. Morte em quality1: as duas lentes rodam ao vivo de novo e nada que commita se repete (E122). O diário do runtime real para o mesmo lote parallel fica para o E128."
    }
  ]
}
```
