# Plano E102 -- A medida antecipada usa a base já gravada

Spec: `spec.md` desta pasta. Trabalho somente no worktree do card (branch `e102-base-gravada`). Três tarefas de entrega, em ordem: primeiro o `run-record.mjs` passa a recusar prep vermelho, para que o `.js` nunca consulte a versão antiga; depois o `roadmap-release.js`; por fim o README e os gates do card. A publicação (AC4, X1) é a Tarefa 4, externa, executada só pelo orquestrador depois de H1 e H2.

Base de tamanho do `roadmap-release.js`: 286.173 caracteres LF (spec, R5). Estimativa da edição: cerca de 82 a mais (não medido). Teto: 286.293. A Tarefa 2 mede depois da edição e o executor anota o número medido no corpo do commit.

## C2 conferido no código

Pergunta: um prep escrito pelo próprio workflow, com o mesmo `gatesKey`, pode ser recusado por `recordedBaseline` (`roadmap-release.js:1180-1183`) depois de a medida antecipada ter pulado? Em uso normal, não (R6):

- o prep só nasce de `prepNow` (`roadmap-release.js:2140`), por `recAt` (`roadmap-release.js:2587`) e `prepRun` (`roadmap-release.js:2975`);
- no modo `run`, o `pre.baseline` já passou por `validMeasure` com as mesmas definições (`roadmap-release.js:2126`);
- com checkout alheio não autorizado não há baseline, mas cada entregável falha antes de qualquer registro (`roadmap-release.js:2324-2326`);
- no modo `plan-only`, o `recAt` não leva prep (`roadmap-release.js:2587`) e o retorno (`roadmap-release.js:2949`) vem antes do `prepRun`;
- as entradas trocadas depois do merge vêm de medida aceita (`roadmap-release.js:2156-2161`, `2395-2402`, `2430`), e `gateEffective` (`roadmap-release.js:272-280`) mantém a coerência entre `exit` e `failedNames`;
- o `run-record.mjs` só imprime quando `targetHead` é igual ao `rev-parse` completo do alvo (`run-record.mjs:123-125`).

Logo o AC2 não fica em risco por construção, e o `run-record.mjs` não ganha conferência além da R3 da spec. A Tarefa 2 prova a ida e volta por teste. Sobra a cópia infiel por um agente (do comando `prep` ou do `recorded`), tratada na R7.

## Tarefas

### Tarefa 1: run-record baseline recusa prep com gate vermelho

Test-first em `plugins/productivity-tools/scripts/run-record.test.mjs`, ao lado do teste do E99 (`run-record.test.mjs:121-147`), usando os auxiliares `run`, `payload` e `makeRepo`. Um teste novo com nome iniciado por `E102:`, com `targetHead` igual à HEAD do repositório de teste e `baseline.gates` como array:

- prep com um gate `exit: 1` (os outros `exit: 0`): `baseline` sai 1 e não imprime;
- prep com um gate `ran: false` e `exit: 0`: sai 1 e não imprime;
- o mesmo prep com todos `exit: 0`: sai 0 e imprime o prep;
- prep vermelho no `run.json` de um par `branch:dir` (gravado por `approve`), sem arquivo de prep que confira: sai 1.

Ver falhar. Depois mudar `matches` (`run-record.mjs:125`): quando `p.baseline.gates` for um array, toda entrada precisa de `ran !== false` e `exit === 0`; entrada nula não é verde e não pode derrubar o script. Baseline sem array de gates segue como hoje (fixtures de `run-record.test.mjs:38`, `99` e `125` ficam verdes sem mudança). Um prep de arquivo recusado cai no laço dos pares, como qualquer prep que não confere. Atualizar o comentário de uso (`run-record.mjs:6-8`) para citar a recusa. A saída 1 continua significando "mede de novo" para o preflight (`roadmap-release.js:2101`) e para o `roadmap-release-agy.py:848`, que não muda.

Commit: `fix(productivity-tools): run-record baseline recusa prep com gate vermelho`.

### Tarefa 2: A medida antecipada consulta o run-record baseline

Test-first em `plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs`, junto aos testes da medida antecipada (`flow.test.mjs:6666-6733`), reusando `earlyRun`, `earlyOf`, `callOf`, `rereads`, `payloadOf`, `fullHeadReread` (`flow.test.mjs:5665`) e `recordedPre` (`flow.test.mjs:5754`). A chave é `loadPure().fnv1a(JSON.stringify(loadPure().canon(GATES)))`, como em `flow.test.mjs:5757`.

1. Teste `E102 AC1: a recorded baseline of the same commit and gates is used instead of the early measure`. A resposta de `preflight-early` é função do prompt: `{ skipped: true }` quando ele contém `run-record.mjs" baseline`, senão `earlyOf(gm('abc1234'))`. A resposta de `preflight` vem de `recordedPre` com `{ targetHead: FULL('abc1234'), gatesKey, baseline: gm('abc1234') }`. Conferir:
   - o prompt antecipado contém `run-record.mjs" baseline` seguido do repositório `/r`, do alvo `integracao/x` (com o quoting de `shq`) e do `GATES_KEY`;
   - os três primeiros rótulos são `preflight-early`, `discovery`, `preflight`, e `rereads` não traz nenhum `preflight:reread-g*`;
   - não há ação de operador de tipo `preflight:*`;
   - o prompt do `E1:setup` traz a base gravada (como em `flow.test.mjs:5765-5766`);
   - o prompt do `preflight` traz `run-record.mjs" baseline` e não traz `(skip: the gates were measured before the discovery)`.
2. Teste `E102 AC1: the prep the workflow writes is accepted back by the preflight` (conformidade da R6): uma primeira execução por `earlyRun` com `also: fullHeadReread()`; tirar o `prep` do prompt `E1:progress` (como em `flow.test.mjs:6728`); numa segunda execução, `preflight-early` devolve `{ skipped: true }` e o `preflight` devolve esse prep como `recorded`. Conferir que não há ação `preflight:*` e que há `E1:setup`.
3. Teste `E102 C2: a record refused by the preflight after a skipped early measure stops the run`: `preflight-early` devolve `{ skipped: true }` e o `recorded` tem o mesmo `targetHead` e `gatesKey`, mas só o primeiro gate. Conferir ação `preflight:other` e nenhum rótulo `E1:*`.
4. No teste atual `flow.test.mjs:6704-6713` (AC2), acrescentar a conferência de que o prompt antecipado traz `run-record.mjs" baseline`; os rótulos não mudam. O teste `flow.test.mjs:6715-6733` fica como está, inclusive a ausência do comando no prompt do preflight com medida antecipada.

Ver falhar (o 1 e o acréscimo do 4; o 2 e o 3 são conformidade e podem já passar). Depois, em `roadmap-release.js`:

- mover a linha `const RR` (`roadmap-release.js:1965`) para logo antes de `const EARLY_ON` (`roadmap-release.js:1903`), sem mudar o texto;
- no passo 1 do prompt antecipado (`roadmap-release.js:1909`), devolver `skipped=true` quando o `rev-parse` falhar ou quando `node "${RR}" baseline "${A.repo}" ${shq(PRE_TARGET)} ${GATES_KEY}` imprimir JSON; sem pares `branch:dir`. O texto novo não pode conter a palavra `commit`: `flow.test.mjs:6689` a proíbe nesse prompt.

Não mudar `recordedBaseline`, `prepNow` (`roadmap-release.js:2140`), `S_EARLY`, o bloco de `roadmap-release.js:1917-1924` nem o `SKIP` (`roadmap-release.js:2094`). Não tocar em `lib/`, `agents/`, `coordinator.js` nem em `roadmap-release-agy.py`. Se o arquivo passar de 286.293 caracteres LF, encurtar o texto novo; se ainda passar, parar e devolver ao delegado, sem subir a trava de `discovery-slices.test.mjs:122-126`.

Commit: `feat(productivity-tools): a medida antecipada usa o run-record baseline gravado`.

### Tarefa 3: Lacuna agy no README e gates do card

Em `plugins/productivity-tools/README.md`, na seção Open gaps (`README.md:85`), depois da linha do E99 (`README.md:107`), uma linha no formato das outras, em inglês como o resto da seção: no agy não há medida antecipada, então a consulta do `run-record baseline` antes dela (E102) não tem par; o preflight do `roadmap-release-agy.py` lê o mesmo `run-record.mjs baseline`, que agora recusa prep com gate vermelho, e essa metade do par não foi portada (DEC-004, DEC-057). Nenhuma versão muda neste card (DEC-042).

Depois rodar os gates do card sobre a árvore completa: G10 (a suíte inteira no container Linux, que inclui os testes do `.py` sem o CLI agy; nenhum pode esperar prep vermelho aceito), G2 e G5, e confirmar que o diff de `lib/`, `agents/`, da pasta do `plan-coordinator` e do `roadmap-release-agy.py` está vazio desde `9130ac7`. A conferência do AC3 é do delegado (opus), que a cita no `log.md` do roadmap; o executor não edita a pasta do roadmap.

Commit: `docs(productivity-tools): lacuna agy do E102 em Open gaps`.

### Tarefa 4: Publicar a 2.10.4 (somente o orquestrador)

Efeito externo X1, sem commit nesta tarefa; não é tarefa de entrega e nenhum executor a roda. Antes de qualquer push, conferir no remoto se a tag `productivity-tools--v2.10.4` já existe (`git ls-remote --tags origin refs/tags/productivity-tools--v2.10.4`); se existe, não publicar de novo e só conferir o cache. Depois de H1 (lote pago) e H2 (autorização), o orquestrador publica a 2.10.4 com a volta `volta/productivity-tools-2.10.5` no rito da DEC-064, com a versão subindo só no branch de release (DEC-042): push de `main`, da tag anotada e da branch de volta. Depois confere o cache `~/.claude/plugins/cache/claude-play/productivity-tools/2.10.4/`, e o delegado registra a conferência no `log.md` (AC4).

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E102",
  "title": "A medida antecipada usa a base já gravada",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-8-0/",
  "constraints": [
    "Trabalhar somente no worktree do card, na branch e102-base-gravada.",
    "Testes das tarefas rodam no container Linux por node tools/gate/linux-run.mjs seguido do arquivo ou glob entre aspas (DEC-037, DEC-038). Gates do card: G10, G2 e G5.",
    "coordinator.js, lib/, agents/ e roadmap-release-agy.py não mudam.",
    "roadmap-release.js em até 286.293 caracteres LF; a trava de 286.500 não sobe; passar do teto volta ao delegado.",
    "Versão não muda no card (DEC-042).",
    "Mensagens de commit no formato type(scope): description, sem a linha Claude-Session.",
    "Repositório público: nenhum caminho de perfil de usuário nem nome de outro projeto; não ler fora deste repositório, não rodar o CLI agy, nada pago.",
    "Nenhum comando que leia stdin sem entrada e nada deixado em segundo plano.",
    "Não editar a pasta do roadmap; push, tag e publicação são do orquestrador."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "run-record baseline recusa prep com gate vermelho",
      "deps": [],
      "files": {
        "create": [],
        "modify": ["plugins/productivity-tools/scripts/run-record.mjs"],
        "test": ["plugins/productivity-tools/scripts/run-record.test.mjs"]
      },
      "writes": [],
      "produces": ["run-record.mjs baseline <repo> <target> <gatesKey> [<branch:dir>...] -> exit 1 para prep com gate vermelho"],
      "consumes": [],
      "covers": ["AC2", "C1", "C4"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 0, "reasoning": 1, "blast": 1, "verifiability": 0 },
      "checks": [
        { "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/scripts/run-record.test.mjs\"", "expect": "exit 0" }
      ]
    },
    {
      "n": 2,
      "title": "A medida antecipada consulta o run-record baseline",
      "deps": [1],
      "files": {
        "create": [],
        "modify": ["plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js"],
        "test": ["plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs"]
      },
      "writes": [],
      "produces": [],
      "consumes": [
        { "task": 1, "sig": "run-record.mjs baseline <repo> <target> <gatesKey> [<branch:dir>...] -> exit 1 para prep com gate vermelho" }
      ],
      "covers": ["AC1", "AC2", "C2", "C3", "C4"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 0, "reasoning": 1, "blast": 1, "verifiability": 0 },
      "checks": [
        { "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/skills/roadmap-release/**/*.test.mjs\"", "expect": "exit 0" },
        { "cmd": "node -e \"const s=require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js','utf8').split(String.fromCharCode(13)).join('').length;console.log(s);process.exit(s<=286293?0:1)\"", "expect": "exit 0" },
        { "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js", "expect": "exit 0" }
      ]
    },
    {
      "n": 3,
      "title": "Lacuna agy no README e gates do card",
      "deps": [1, 2],
      "files": {
        "create": [],
        "modify": ["plugins/productivity-tools/README.md"],
        "test": []
      },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": ["AC3"],
      "testFirst": { "exempt": "só documentação: uma linha em Open gaps, conferida pelo delegado" },
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 0, "reasoning": 0, "blast": 0, "verifiability": 1 },
      "checks": [
        { "cmd": "node tools/gate/linux-run.mjs", "expect": "exit 0" },
        { "cmd": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools", "expect": "exit 0" },
        { "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js", "expect": "exit 0" },
        { "cmd": "git diff --exit-code 9130ac7 -- plugins/productivity-tools/lib plugins/productivity-tools/agents plugins/productivity-tools/skills/plan-coordinator/workflow plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.py", "expect": "exit 0" }
      ]
    },
    {
      "n": 4,
      "title": "Publicar a 2.10.4 (somente o orquestrador)",
      "deps": [3],
      "files": {
        "create": [],
        "modify": [],
        "test": []
      },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": ["X1", "AC4"],
      "testFirst": { "exempt": "efeito externo roda uma vez: não há execução vermelha antes da verde" },
      "locks": [],
      "external": true,
      "externalDedupe": "git ls-remote --tags origin refs/tags/productivity-tools--v2.10.4 antes do push; se a tag existe no remoto, não publica de novo",
      "noCommit": true,
      "score": { "ambiguity": 0, "reasoning": 1, "blast": 1, "verifiability": 1 },
      "checks": [
        { "cmd": "git ls-remote --exit-code --tags origin refs/tags/productivity-tools--v2.10.4", "expect": "exit 0 depois da publicação" }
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
      "command": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC3",
      "kind": "human",
      "command": null,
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
      "id": "R6",
      "question": "No caso C2, um prep escrito pelo próprio workflow com o mesmo gatesKey pode ser recusado por recordedBaseline em uso normal?",
      "decision": "Não: o prep só nasce de baseline já validado com as mesmas definições, e plan-only e checkout alheio não autorizado não gravam prep. Nenhuma conferência nova no run-record.mjs além da R3 da spec; a Tarefa 2 prova a ida e volta por teste.",
      "basis": "Leitura de roadmap-release.js:1180-1183, 2126, 2140, 2156-2161, 2324-2326, 2395-2402, 2430, 2587, 2949, 2975 e run-record.mjs:123-125.",
      "alternative": "Repetir no run-record.mjs as conferências de validMeasure (clean, headSha completo, gates), o que exigiria as definições dos gates para cobrir gate faltando e coerência.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R7",
      "question": "E a cópia infiel por um agente, do comando prep na gravação ou do recorded no preflight?",
      "decision": "Aceitar como limite: o preflight para com ação de operador (C2 da spec) e nenhuma base recusada é usada. Se a recusa se repetir na retomada, o operador apaga o arquivo run-record-prep-<gatesKey>.json do diretório git comum e a execução volta a medir. Sem código novo.",
      "basis": "É falha de transporte, não de construção do prep, e o caminho do E86 já para assim (roadmap-release.js:2109, 2114); o teto de caracteres do .js não comporta uma queda para medir de novo, e o script não recebe as definições dos gates.",
      "alternative": "Fazer o preflight medir quando recordedBaseline recusar, gastando caracteres do .js e contrariando o C2 da spec.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R8",
      "question": "Qual a ordem das tarefas e quem executa a publicação?",
      "decision": "run-record.mjs, depois roadmap-release.js, depois README com os gates do card; a publicação (AC4, X1) é uma quarta tarefa externa, sem commit, executada só pelo orquestrador depois de H1 e H2. A evidência de AC1 e AC2 mantém o comando da marca da spec; a execução é no container pelos checks das tarefas.",
      "basis": "Com a recusa do prep vermelho antes, nenhum commit intermediário reusa base vermelha pela medida antecipada; o ownerNote atribui a publicação ao orquestrador.",
      "alternative": "Uma tarefa única de código com o run-record.mjs e o roadmap-release.js.",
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
      "what": "Decisão do lote pago antes da publicação da 2.10.4.",
      "why": "Na retomada com prep verde as chamadas preflight:reread-g* deixam de existir, o que é gatilho da DEC-060; o caminho feliz não muda.",
      "blocking": false,
      "workaround": "AC1 a AC3 entram no branch sem a decisão; só a publicação espera."
    },
    {
      "id": "H2",
      "kind": "decision",
      "what": "Autorização da publicação da 2.10.4 com a volta 2.10.5 (push de main, tag e branch de volta).",
      "why": "AC4 depende da publicação, delegada ao opus pela DEC-058 e pedida pela DEC-070.",
      "blocking": false,
      "workaround": "AC1 a AC3 entram no branch de release sem a publicação."
    }
  ]
}
```
