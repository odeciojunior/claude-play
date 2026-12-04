# Plano E120 -- Leituras em paralelo e limpeza dos ramos só-agy

**Roadmap:** docs/plans/roadmap-pos-2-10-4/

Spec: `docs/plans/pos-2-10-4-E120/spec.md` (commit `d514ab70`). Os números de linha abaixo são os dessa árvore. Tamanhos na base, em caracteres LF: pai 246506, filho 74735.

Caminhos abreviados: `WF/` = `plugins/productivity-tools/skills/roadmap-release/workflow/`; `PAI` = `WF/roadmap-release.js`; `FILHO` = `WF/release-specplan.js`; `EXEC` = `WF/fixtures/flow-exec.mjs`.

## Deixado para o plano

### Opção de latência do executor simulado (Tarefa 2)

- `exec({ ..., latency: true })` (`EXEC:240`). Sem a opção nada muda e `ticks` não existe no retorno.
- Com a opção, `exec` devolve também `ticks`: lista de `{ label, tick }` na ordem em que as chamadas terminam (lista, não mapa: rótulos se repetem).
- A espera entra no começo de `liveAgent` (`EXEC:246`), não no `agent` de `EXEC:244`: o `journal` mock que chama `live()` direto (`WF/flow.test.mjs:5942`) passa pela espera, e o resultado vindo do cache do `makeJournal` (`EXEC:43`) não espera tique.
- Bomba: a primeira chamada pendente agenda um `setImmediate`; ele avança o contador, grava o tique de todas as pendentes e as resolve na ordem de entrada. Sem relógio.
- Latências em série de uma leitura = número de tiques distintos entre as chamadas dela.

### `readSlices` (Tarefa 3, texto igual em `PAI:1597` e `FILHO:729`)

Assinatura e retorno não mudam. Por rodada:

1. Fatia 0 sozinha, com o mesmo nonce de hoje; falha ou `slices` inválido voltam como hoje.
2. Os nonces das fatias 1..n-1 são calculados todos, em k crescente, antes de despachar, com o ajuste de tamanho de `PAI:1619`.
3. Com `slices` maior que 1, um único `parallel` com uma tarefa por fatia 1..n-1, cada uma chamando o `one` atual sem mudança; com `slices` igual a 1 não há chamada de `parallel` (C1).
4. Os envelopes são juntados por índice k. A fatia falha de menor k dá o motivo; resultado nulo de `parallel` vale `slice k: no answer` (molde em `PAI:1946-1947`).
5. `joinSlices` e a rodada `-redo` não mudam.

### Testes que dependem de fatia k>0 falha (levantamento por leitura)

| Teste | Efeito do paralelismo | Ação |
|---|---|---|
| `WF/discovery-slices.test.mjs:74` (`a tampered envelope repeats only its own slice`) | afirma a lista exata: a repetição passa para depois de todas as primeiras tentativas | ajustar na Tarefa 3 |
| `WF/discovery-slices.test.mjs:83` (fatia que nunca confere) | filtra a fatia 1 e olha só os dois primeiros rótulos | continua; a Tarefa 3 acrescenta que as demais fatias saem uma vez |
| `WF/discovery-slices.test.mjs:93` (C2, `-redo`) | nenhuma tentativa falha dentro da rodada | sem mudança |
| `WF/flow.test.mjs:896` (fatia errada ou fora do JSON) | afirma o motivo da menor fatia e a contagem da fatia 1 | sem mudança |
| `WF/flow.test.mjs:5938` (carga recusada pelo capture) | a recusa é na fatia 0 | sem mudança |
| `WF/flow.test.mjs:6065` (releitura longa com falha) | usa `includes` | sem mudança |
| `WF/load-slices.test.mjs:191`, `:209`, `:223` | afirmam presença, filtros e contagens mínimas | sem mudança |

Se outro teste ficar vermelho só porque as fatias seguintes já saíram num caminho de falha (R3 da spec), ajusta-se apenas a expectativa de rótulos e o nome do teste vai no relato da tarefa.

### Remoção do ramo e saldo de tamanho (Tarefas 4 e 5)

A troca em `PAI:604` libera 24 caracteres LF. A Tarefa 5 mede pai e filho e relata os dois tamanhos e o saldo contra a base (246506 e 74735). Tetos inalterados: pai 255000 e orçamento 286500; filho 120000.

### Ordem

1 paridade das leituras de várias fatias gravada na base; 2 latência no executor simulado; 3 `readSlices` em paralelo; 4 remoção do ramo; 5 conferência final e tamanhos.

## Tarefas

### Tarefa 1: Gravar na base a paridade das leituras de várias fatias

Antes de qualquer mudança de produção. No fim de `WF/flow.test.mjs` (depois de `LONG_READ`, `:6040`), criar uma função de arranjo `e120Arrange()` que devolve os argumentos de `exec` sem nenhuma tentativa falha e com três leituras de várias fatias:

- discovery com pelo menos 4 fatias: `cards: BIG(20)` (`WF/flow.test.mjs:882`), `deliverables: ['E1']`;
- releitura `E1:status-d-read` com pelo menos 3 fatias: `over` responde `readStdout(prompt, LONG_READ())` (`:6040-6049`), aumentando a lista de decisões: com `LONG_READ()` sem mudança a releitura tem só 2 fatias;
- carga `E1:spec-load1` com `tailCut > 0` e pelo menos 3 fatias: `over` responde `specLoadOk('E1', { acceptance: [{ id: 'AC1', text: 'works' }] })` com `checkStdout` trocado por `'x\n'.repeat(MAX_COPY_BYTES)` (artifício de `:5939`; o check com saída 0 não precisa ser JSON, `FILHO:687-690`).

Dois testes novos, de conformidade:

- `E120 T1: paridade das leituras de varias fatias`: entregável integrado; sem `-retry`, `-redo` nem `E1:spec-load2`; cada leitura com a contagem mínima de fatias; a sequência de `[label, model, effort]` da execução inteira igual a uma lista literal (molde `E119_HAPPY`, `:7401`); e o sha256 literal da concatenação dos prompts das chamadas das três leituras fatiadas (fixa nonces e comandos).
- `E120 T1: retomada depois de uma discovery de varias fatias`: com `e119Resume` (`:7423`), matar em `E1:t1:impl` e afirmar as listas literais `cached` e `labels` (vivas).

Os literais saem de uma execução desta árvore-base. `E119_HAPPY` e os casos `E119 AC2` não são editados.

Commit: `E120 T1: paridade das leituras de várias fatias gravada na base`.

### Tarefa 2: Latência em tempo lógico no executor simulado

Teste primeiro, em `WF/flow.test.mjs`, `E120 T2: o executor simulado conta latencias em serie`: `exec({ cards: [card('E1')], deliverables: ['E1'], latency: true })`; afirmar primeiro `assert.ok(Array.isArray(x.ticks))`, depois que há uma entrada por chamada, que `discovery` e `preflight` têm tiques diferentes e crescentes, que `E1:gates1-1` e `E1:gates1-2` têm o mesmo tique e que a sequência de `[label, model, effort]` é `E119_HAPPY`. Nesse caminho a discovery tem uma fatia só (C1): uma única chamada `discovery*`, um tique, nenhum `discovery-slice<k>`. Na base o vermelho é a asserção sobre `ticks`.

Depois implementar a opção em `EXEC`, como descrito em "Opção de latência do executor simulado".

Vermelho e verde, mesmo comando: `node --test --test-name-pattern="E120 T2" plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs`. `merge.test.mjs` também importa o executor e entra nos checks.

Commit: `E120 T2: latência em tempo lógico no executor simulado`.

### Tarefa 3: Despachar as fatias 1..n-1 juntas no pai e no filho

Testes primeiro. Em `WF/flow.test.mjs`, todos com o prefixo `E120 T3`:

- AC1: `exec({ ...e120Arrange(), latency: true })`; para cada uma das três leituras (discovery; `E1:status-d-read`; fatias `E1:spec-load1-slice<j>`), o número de tiques distintos é no máximo 2. Na base é um por fatia.
- C3: `discovery-slice1` e `discovery-slice3` nunca conferem (`'not json'`), com `BIG(20)`: o erro começa por `discovery failed: slice 1:`; as fatias 1 e 3 são tentadas 5 vezes cada, cada uma das outras sai uma vez e não há `-redo`.
- C4: releitura de pelo menos 3 fatias (a de `e120Arrange`), com a fatia 1 de outra leitura só na primeira rodada (molde `mix`, `:6076`), com `latency: true`: há `-redo`, o entregável integra e os tiques distintos de `E1:status-d-read*` são no máximo 4 (na base, pelo menos 6).
- C5: `over` lança erro em `discovery-slice2`; `const x = await exec({...}).catch((e) => ({ r: { status: 'rejected', error: String(e) } }))`, e afirmar `assert.equal(x.r.error, 'discovery failed: slice 2: no answer')`.

Em `WF/discovery-slices.test.mjs`: no teste de `:74`, a lista esperada passa a ser `[...sliceLabels(SLICES), 'discovery-slice2-retry2']`; no de `:83`, acrescentar que cada fatia diferente da 1 foi chamada uma vez.

C1 e C2 continuam cobertos pelos testes que já existem (`E119 AC1`, `WF/flow.test.mjs:7415`; `E37 T7`, `:5932` e `:5938`), que não mudam.

Implementação: reescrever o laço de `readSlices` (`PAI:1613-1627`) como em "`readSlices`" e copiar o bloco inteiro, byte a byte, para `FILHO:745-759` (conferido por `WF/split.test.mjs:142-147`). Se o comentário acima da função mudar no pai, mudar igual no filho. Não mover a função para `lib/`, não mudar `one`, prompt, rótulo, modelo, esforço nem a regra de repetição, e não pôr teto de concorrência.

Vermelho e verde, mesmo comando: `node --test --test-name-pattern="E120 T3|a tampered envelope repeats only its own slice" plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/discovery-slices.test.mjs`.

Commit: `E120 T3: fatias 1..n-1 das leituras em paralelo, pai e filho`.

### Tarefa 4: Retirar o ramo sem ctx.capture de buildImplPrompt

Teste primeiro, em `WF/prompts.test.mjs`. O teste de `:546` (`E41 T3: with ctx.capture ... (agy) the prompt is unchanged`) sai e dá lugar a `E120 T4: o prompt do implementador sempre leva a linha CAPTURE`, que afirma:

- com `capture`, a linha literal de `:551`;
- `p.replace(/\nCAPTURE: [^\n]*/, '')` igual a um literal com o prompt inteiro sem a linha, impresso pela árvore-base com `ctx` e `task` do arquivo;
- `assert.throws(() => P.buildImplPrompt({ ...ctx, capture: undefined }, task), TypeError)`. Na base este é o vermelho, por asserção.

Acrescentar `capture` ao contexto de todas as outras chamadas de `buildImplPrompt` do arquivo (`:34`, `:46`, `:54`, `:210`, `:211`, `:331`, `:339`, `:395`, `:396`, `:398`, `:401`, `:484`, `:492`), de preferência uma vez no `ctx` comum (`:10-13`), sem mudar nenhum texto esperado. O teste de fonte de `:557-560`, que fixa o literal `capture` no único chamador (`PAI:2575`), não muda.

Implementação em `PAI:604`: a expressão condicional sobre `ctx.capture` vira o texto direto da linha `CAPTURE`, com o mesmo conteúdo. `buildTaskReviewPrompt` e as outras funções do inventário da spec ficam como estão.

Vermelho e verde, mesmo comando: `node --test --test-name-pattern="E120 T4" plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs`.

Commit: `E120 T4: prompt do implementador sempre com a linha CAPTURE`.

### Tarefa 5: Conferência final e tamanhos

Sem mudança de arquivo e sem commit. Rodar os checks da tarefa, um a um, e relatar a saída: os seis arquivos de teste da spec, mais `merge.test.mjs` e `independence.test.mjs` (R2), o `embed.mjs --check` dos dois `.js` e o tamanho em caracteres LF de pai e filho, com o saldo contra 246506 e 74735. Conferir na saída de `flow.test.mjs` que os casos `E37 T7` (recusa do script na fatia 0, uma chamada só, C2) seguem verdes sem edição. Não rodar a suíte inteira: G7 e G2 a G6 ficam na branch de release.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E120",
  "title": "Leituras em paralelo e limpeza dos ramos só-agy",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-10-4/",
  "constraints": [
    "No caminho feliz, não acrescentar, remover, condicionar nem trocar modelo ou esforço de nenhuma chamada agent(); não mudar prompt, rótulo, nonce nem a regra de repetição por fatia.",
    "readSlices fica nas duas cópias, com texto idêntico em roadmap-release.js e release-specplan.js; não vai para lib/. O módulo lib/release-shared.mjs é embutido nos dois arquivos e este card não o edita.",
    "Tetos de tamanho nunca sobem: pai até 255000 caracteres LF e orçamento de 286500; filho até 120000.",
    "preflight-early não roda em paralelo com a discovery; coordinator.js e a junção das cinco chamadas da carga ficam fora.",
    "Não rodar claude -p, a CLI agy, push ou tag; não mudar versão; sem medição paga.",
    "Não rodar a suíte inteira: só os arquivos de teste citados nas tarefas.",
    "Repositório público: nenhum caminho local nem nome de projeto privado em arquivo commitado.",
    "Não editar a pasta do roadmap; editar CLAUDE.md, nunca AGENTS.md."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "Gravar na base a paridade das leituras de várias fatias",
      "deps": [],
      "files": {
        "create": [],
        "modify": [],
        "test": ["plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs"]
      },
      "writes": [],
      "produces": ["e120Arrange() -> argumentos de exec com três leituras de várias fatias", "literais de paridade e de retomada das leituras de várias fatias"],
      "consumes": [],
      "covers": ["AC2"],
      "testFirst": { "exempt": "conformidade: grava o comportamento atual das leituras de várias fatias e passa na primeira execução" },
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 1, "reasoning": 2, "blast": 0, "verifiability": 0 },
      "checks": [
        { "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs", "expect": "exit 0" }
      ]
    },
    {
      "n": 2,
      "title": "Latência em tempo lógico no executor simulado",
      "deps": [1],
      "files": {
        "create": [],
        "modify": [],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/fixtures/flow-exec.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs"
        ]
      },
      "writes": [],
      "produces": ["exec({ latency: true }) -> { r, calls, labels, ticks: [{ label, tick }] }"],
      "consumes": [],
      "covers": ["AC1", "C1"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 1, "reasoning": 2, "blast": 0, "verifiability": 0 },
      "checks": [
        { "cmd": "node --test --test-name-pattern=\"E120 T2\" plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs", "expect": "exit 0" },
        { "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs", "expect": "exit 0" },
        { "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/merge.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/split.test.mjs", "expect": "exit 0" }
      ]
    },
    {
      "n": 3,
      "title": "Despachar as fatias 1..n-1 juntas no pai e no filho",
      "deps": [1, 2],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js",
          "plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/discovery-slices.test.mjs"
        ]
      },
      "writes": [],
      "produces": ["readSlices: fatia 0 sozinha, fatias 1..n-1 num único parallel"],
      "consumes": [
        { "task": 1, "sig": "e120Arrange() -> argumentos de exec com três leituras de várias fatias" },
        { "task": 2, "sig": "exec({ latency: true }) -> { r, calls, labels, ticks: [{ label, tick }] }" }
      ],
      "covers": ["AC1", "AC2", "C3", "C4", "C5"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 1, "reasoning": 2, "blast": 2, "verifiability": 0 },
      "checks": [
        { "cmd": "node --test --test-name-pattern=\"E120 T3|a tampered envelope repeats only its own slice\" plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/discovery-slices.test.mjs", "expect": "exit 0" },
        { "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/discovery-slices.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/load-slices.test.mjs", "expect": "exit 0" },
        { "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/split.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/merge.test.mjs", "expect": "exit 0" },
        { "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js", "expect": "exit 0" }
      ]
    },
    {
      "n": 4,
      "title": "Retirar o ramo sem ctx.capture de buildImplPrompt",
      "deps": [3],
      "files": {
        "create": [],
        "modify": ["plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js"],
        "test": ["plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs"]
      },
      "writes": [],
      "produces": ["buildImplPrompt(ctx, task) com ctx.capture obrigatório"],
      "consumes": [],
      "covers": ["AC2"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 0, "reasoning": 2, "blast": 1, "verifiability": 0 },
      "checks": [
        { "cmd": "node --test --test-name-pattern=\"E120 T4\" plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs", "expect": "exit 0" },
        { "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs", "expect": "exit 0" },
        { "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/split.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/discovery-slices.test.mjs", "expect": "exit 0" },
        { "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js", "expect": "exit 0" }
      ]
    },
    {
      "n": 5,
      "title": "Conferência final e tamanhos",
      "deps": [3, 4],
      "files": { "create": [], "modify": [], "test": [] },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": ["AC1", "AC2", "C2"],
      "testFirst": { "exempt": "verificação: roda testes e confere tamanhos sem mudar código" },
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": true,
      "score": { "ambiguity": 0, "reasoning": 0, "blast": 0, "verifiability": 0 },
      "checks": [
        { "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs", "expect": "exit 0" },
        { "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/split.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/discovery-slices.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/load-slices.test.mjs", "expect": "exit 0" },
        { "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/merge.test.mjs plugins/productivity-tools/scripts/independence.test.mjs", "expect": "exit 0" },
        { "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js", "expect": "exit 0" },
        { "cmd": "node -e \"for (const f of ['roadmap-release.js','release-specplan.js']) console.log(f, require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/'+f,'utf8').replace(/\\r\\n/g,'\\n').length)\"", "expect": "exit 0; duas linhas, pai até 255000 e filho até 120000" }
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
      "command": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    }
  ],
  "removedTests": [
    {
      "file": "plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs",
      "name": "E41 T3: with ctx.capture the implementer prompt carries the CAPTURE line; without it (agy) the prompt is unchanged",
      "why": "O ramo sem ctx.capture sai de buildImplPrompt (R4 da spec); o teste é trocado por E120 T4, que afirma que o prompt do implementador sempre leva a linha CAPTURE e que ela é a única diferença para o texto-base fixado como literal.",
      "gate": "G7"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Como o trabalho é dividido?",
      "decision": "Cinco tarefas em série: paridade gravada na base, latência no executor simulado, readSlices em paralelo nas duas cópias, remoção do ramo e conferência final. Nenhuma passa de 4 arquivos.",
      "basis": "A paridade precisa ser gravada antes da mudança; a medida precisa existir para o vermelho do AC1; as duas cópias de readSlices só passam no split.test.mjs se mudarem no mesmo commit.",
      "alternative": "Uma tarefa única para executor, testes e os dois arquivos .js.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Quais testes rodam além dos seis arquivos que a spec cita?",
      "decision": "Também merge.test.mjs (importa o executor simulado) e independence.test.mjs (varre os arquivos não-teste do plugin), um a um, sem rodar a suíte inteira.",
      "basis": "São testes que alcançam o que as tarefas tocam e custam pouco; a regra de caminho de workflows lista independence.test.mjs como obrigatório.",
      "alternative": "Só os seis arquivos e deixar o resto para G7 na branch de release.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Qual pendência registrada do roadmap entra neste plano e como?",
      "decision": "Só a da DEC-017, que a spec abrange. Não vira tarefa: na integração, quem coordena registra pelo tracker a DEC do delegado com a nota de que o gatilho 'rótulo, modelo ou esforço diferente' é medido no caminho feliz; no caminho de falha as fatias 1..n-1 já despachadas aparecem a mais (R3 da spec), dentro do teto de 5·n chamadas por rodada, e não acionam lote (D11). As demais pendências ficam onde estão.",
      "basis": "A definição de pronto do card e a seção 'Fica para o plano' da spec pedem essa DEC; tarefas não editam a pasta do roadmap.",
      "alternative": "Uma tarefa do plano que edite decisions.md, ou incluir a pendência do conselho de reverter commits, que a spec não abrange.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Qual o formato da opção de latência do executor simulado?",
      "decision": "Opção latency: true; retorno ticks como lista de { label, tick }; a espera fica em liveAgent, então chamadas respondidas pelo cache do journal não esperam.",
      "basis": "Rótulos se repetem numa execução; o journal mock que chama live() direto passa por liveAgent; sem a opção os testes existentes não mudam.",
      "alternative": "Mapa por rótulo e espera no invólucro agent, antes do journal.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Como a paridade dos prompts das leituras de várias fatias é fixada?",
      "decision": "Um sha256 literal da concatenação dos prompts das chamadas das três leituras fatiadas, gravado na base, junto da lista de rótulo, modelo e esforço.",
      "basis": "O AC2 pede prompts dos caminhos vivos sem mudança; o digest cobre comandos e nonces sem copiar dezenas de prompts no teste. Um card futuro que mude esses comandos regrava o literal.",
      "alternative": "Conferir só a lista de rótulo, modelo e esforço.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "Qual nome de gate vai no teste removido?",
      "decision": "G7, o gate do arquivo canônico de pré-merge que roda os testes `node --test` (DEC-024; precedente do E103). A spec declara G1; como `declared()` junta spec e plano, a entrada G7 é a que `removedFloor` casa.",
      "basis": "DEC-024 e o precedente do E103; o arquivo de gates de pré-merge deste roadmap lista só G2 a G7.",
      "alternative": "Repetir o G1 que a spec declara.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
