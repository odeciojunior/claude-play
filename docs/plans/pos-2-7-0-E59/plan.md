# Plano E59 -- Releitura e medida antecipada sem desperdício

**Roadmap:** docs/plans/roadmap-pos-2-7-0/

Fonte: `spec.md` desta pasta (card E59, REQ-011, REQ-012, REQ-013, REQ-040, REQ-041, issues #35 e #34, item 3). A releitura passa a parar na primeira linha literal com o nonce pedido; o erro do alvo igual ao `integrationBranch` diz o worktree e o comando de remoção quando a medida antecipada está ligada; um teste cobre a releitura com agente que devolve `null`.

## Como executar

- Worktree `D:/projects/claude-play-wt/E59`, branch `e/pos-2.7.0-E59`, base `ab55d43`. Nada é lido nem escrito em `D:/projects/claude-play`.
- Tarefas em série (1, 2, 3), porque dividem `flow.test.mjs`. Cada uma é commitada pelo orquestrador depois de aprovada, e cada commit fica verde.
- Os caminhos abaixo são relativos à raiz do worktree. `W` é `plugins/productivity-tools/skills/roadmap-release/workflow`.
- Os comandos dos `checks` rodam na raiz do worktree. A suíte completa (G1) fica com o orquestrador, e `roadmap-release-agy.test.mjs` (7 a 10 min) não é check de tarefa.
- Os números de linha são os da base e servem só para localizar o trecho.

## Tamanho do roadmap-release.js

Teto: 278.753 caracteres LF (R5 da spec; acima de 278.843 volta ao delegado). Base: 278.303. A redação deste plano foi aplicada a uma cópia em memória e mediu +85 na Tarefa 1 (278.388) e +240 no total (278.543), com 210 de folga para correções de revisão. Se uma correção estourar a folga, enxugar a redação sem perder as expressões que os testes conferem; o teto não sobe. O check de tamanho está nas Tarefas 1 e 2.

## Braços de medição

Nenhum braço `tools/measure/arms/*-atual.md` copia os trechos alterados, então o corpo deles não muda e o SHA do cabeçalho também não (ruling R1). `checkpoint.test.mjs` e `run-batch.test.mjs` confirmam isso nos checks.

## Para o fecho (orquestrador)

- Registrar no tracker: "paridade agy: sem equivalente no agy, nada a portar (captura por subprocesso, sem releitura nem medida antecipada)". `roadmap-release-agy.py` não muda.
- Registrar o efeito nas chamadas contadas, para o E66: num gate cuja linha relida é literal com o nonce pedido, mas recusada pelo `cmdDigest` ou pelo `exit`, a releitura cai de cinco chamadas (2 haiku/low e 3 sonnet/medium) para uma (haiku/low). Nos outros casos, inclusive a resposta nula, e no caminho feliz, a contagem não muda. Os rótulos não mudam.
- Registrar o tamanho LF final do `roadmap-release.js`.
- G1 e G5 verdes antes de integrar (definição de pronto do card). Se `roadmap-release-agy.test.mjs` falhar no G1, ele e o `.py` não são editados sem nova autorização: a falha é registrada no retorno.
- Não comentar nem fechar as issues #34 e #35.

## Tarefas

### Tarefa 1: A releitura para na primeira linha literal com o nonce pedido

Arquivos: `W/roadmap-release.js`, `W/flow.test.mjs`, `plugins/productivity-tools/skills/roadmap-release/references/operator.md`.

1. Testes em `W/flow.test.mjs`, logo depois do teste "E43 AC2: the read-back stops on a refusal with its nonce and otherwise tries 5 times" (`:460-485`), usando `exec`, `preflightOf`, `unreadable`, `reread`, `rereads`, `invalidBaseline` e `UNIT_COUNTS`. A linha com o digest errado é a de `reread` com o campo `digest` do JSON de `stdout` trocado por `'ffffffff'` (como em `miscopied`, `:378-381`). A releitura do preflight é a que casa `/^preflight:reread-g(\d)(-retry\d)?$/`, sobre `preflightOf(unreadable(gm('abc1234')))`. "Cinco por gate" é o rótulo base seguido de `-retry2` a `-retry5`, com a escada `haiku/low`, `haiku/low` e três `sonnet/medium`.
   - `E59 AC1: a literal read-back of another cmdDigest ends on the first try`. Entrada: `reread(p, GATES[i], UNIT_COUNTS, { bash: 'npm run other' })`. `status` é `needs-operator`; os rótulos de releitura são só `preflight:reread-g0` e `preflight:reread-g1`, em `haiku/low`; o `what` de `preflight:baseline-invalid` casa `/gate lint missing from the measure: the output is not JSON; reread: the output is not from the expected command, expected \w+, got \w+/`.
   - `E59 AC1: a literal read-back with an exit that is not an integer ends on the first try` (C1). Entrada: `reread(p, GATES[i], { ...UNIT_COUNTS, exit: null })`. Os mesmos dois rótulos; o motivo casa `/reread: the capture exit is not an integer/`.
   - `E59 AC1: on a branch gate the literal read-back of another cmdDigest ends on the first try and the retry measure runs`. Entrada: `unreadable(gm('a2'))` em `/^E1:gates1-2(-retry)?$/` e `reread(p, GATES[1], UNIT_COUNTS, { bash: 'npm run other' })` nas releituras desses rótulos. Os rótulos de releitura são `E1:gates1-2:reread-g0` e `E1:gates1-2-retry:reread-g0`; há o label `E1:gates1-2-retry`; E1 não é mesclado.
   - `E59 AC2: a read-back with a wrong line digest repeats up to five times`. Toda releitura devolve a linha certa com o digest errado. Cinco por gate, com a escada; o motivo casa `/reread: the digest of the output does not match/`.
   - `E59 AC2: a right line on the second read-back is accepted` (C3). A primeira tentativa de cada gate vem com o digest errado e a segunda com a linha certa. Não há `preflight:baseline-invalid`, E1 é mesclado e os rótulos são `preflight:reread-g0`, `preflight:reread-g0-retry2`, `preflight:reread-g1` e `preflight:reread-g1-retry2`.
   - `E59 AC2: a read-back of another nonce repeats up to five times` (C2). Entrada: `reread(p, GATES[i], UNIT_COUNTS, { nonce: 'other:nonce' })`. Cinco por gate; o motivo casa `/reread: the nonce of the output is not the one of this run/`. No gate do branch, o teste "E43 AC2: a read-back of another nonce or cmdDigest is refused with both reasons" continua como guarda, sem mudança.
2. Rodar e ver os três testes de AC1 falharem. Os três de AC2 já passam antes e ficam como guardas.
3. Em `W/roadmap-release.js`, em `rereadMeasure` (`:1867`), a condição de parada do laço passa a ser exatamente:

   > `if (checkCapture(raw, { nonce: nonceOf(i) }).ok || (o && o.tool === 'capture' && o.command === 'line' && o.error !== undefined && o.nonce === nonceOf(i))) break`

   `checkCapture` já está embutido no bloco `pure` e é chamado sem `cmdDigest`. O bloco `pure` não muda.
4. No comentário (`:1840-1841`), a segunda frase passa a: `A refusal of line carrying the nonce asked, or a literal line with that nonce, ends the tries of that gate.`
5. Em `references/operator.md` (`:102`), depois da frase que termina em "in the reason of that gate.", acrescentar na mesma linha:

   > The read-back of a gate ends on a refusal of `line` carrying the nonce asked or on the first literal line with that nonce; every other failure (a copy that is not literal, an empty or missing answer) repeats, up to five tries.

6. Ver os testes passarem e rodar os checks.
7. Commit da tarefa pelo orquestrador depois da aprovação.

### Tarefa 2: Erro do alvo igual ao integrationBranch diz o worktree e o comando

Arquivos: `W/roadmap-release.js`, `W/flow.test.mjs`, `plugins/productivity-tools/skills/roadmap-release/references/operator.md`.

1. Testes em `W/flow.test.mjs`, logo depois de "E49 AC1: the integrationBranch as target errors after a valid early measure and an invalid one stops first" (`:6480`), com `earlyRun`, `exec`, `card` e `isDisc`. O teste existente não muda.
   - `E59 AC3: the integrationBranch error after an early measure names the _integracao path and the removal command` (inclui C5). Dois casos: `earlyRun({ args: { targetBranch: 'main' } })` e o mesmo com `early: { skipped: true }`. Em cada um: `r.status` é `error`; `r.error` contém `targetBranch (main) is the integrationBranch`, `If /wt/_integracao exists, the early measure may have left it` e `git -C "/r" worktree remove "/wt/_integracao"`; não contém `--force`; todo label é `preflight-early` ou passa em `isDisc` (nenhuma chamada de agente nova depois da descoberta).
   - `E59 AC3: without the early measure the integrationBranch error is unchanged` (C4). Entrada: `exec({ cards: [card('E1')], deliverables: ['E1'], args: { targetBranch: 'main' } })`, sem `args.repo`. Não há label `preflight-early` e `r.error` é igual, por `assert.equal`, a `targetBranch (main) is the integrationBranch; pass allowIntegrationBranch: true to merge into it.`
2. Rodar e ver o primeiro falhar. O segundo já passa antes e fica como guarda.
3. Em `W/roadmap-release.js` (`:1953`), a linha passa a ser exatamente:

   ```js
   if (TARGET === INTEG && !A.allowIntegrationBranch) return { status: 'error', error: `targetBranch (${TARGET}) is the integrationBranch; pass allowIntegrationBranch: true to merge into it.${EARLY_ON ? ` If ${WT}/_integracao exists, the early measure may have left it; to remove it: git -C "${A.repo}" worktree remove "${WT}/_integracao"` : ''}` }
   ```

   Sem `--force` e sem ponto depois do comando. O workflow não remove worktree algum, não há chamada de agente nova e o prompt da medida antecipada (`:1879-1887`) não muda.
4. Em `references/operator.md` (`:106`), no fim do parágrafo (depois de "or the token budget is below the minimum."), acrescentar na mesma linha:

   > When the target is the `integrationBranch` without `allowIntegrationBranch`, the error of a run with the early measure on names the `<wtRoot>/_integracao` path and the `git worktree remove` command for it; the workflow does not remove it.

5. Ver os testes passarem e rodar os checks.
6. Commit da tarefa pelo orquestrador depois da aprovação.

### Tarefa 3: Teste do agente de releitura sem resposta

Arquivos: `W/flow.test.mjs`. Nenhuma mudança de código: com `out` nulo, `rereadMeasure` já produz `raw = ''` (`:1854`), e a condição de parada da Tarefa 1 é falsa para a linha vazia.

1. Testes em `W/flow.test.mjs`, depois dos testes de AC2 da Tarefa 1. O `over` de `exec` devolve `null` a todo label que contém `:reread-`.
   - `E59 AC4: a read-back agent with no answer counts as a failed try up to five times`. O preflight devolve `preflightOf(unreadable(gm('abc1234')))`. A execução termina sem exceção, com `status` `needs-operator`; a releitura faz cinco rótulos por gate (`preflight:reread-g0` e `preflight:reread-g1`, cada um seguido de `-retry2` a `-retry5`), com a escada `haiku/low`, `haiku/low` e três `sonnet/medium`; o `what` de `preflight:baseline-invalid` casa `/gate lint missing from the measure: the output is not JSON; reread: no capture line/`; há uma só chamada com o label `preflight`.
   - `E59 AC4: on a branch gate a read-back with no answer goes on to the retry measure`. Entrada: `unreadable(gm('a2'))` em `/^E1:gates1-2(-retry)?$/`. Os rótulos de releitura são os cinco de `E1:gates1-2:reread-g0` seguidos dos cinco de `E1:gates1-2-retry:reread-g0`; há o label `E1:gates1-2-retry`; E1 não é mesclado.
2. Os dois passam sobre o código atual (a tarefa é só de teste). Rodar os checks, que incluem a conferência dos braços de medição contra o workflow final.
3. Commit da tarefa pelo orquestrador depois da aprovação.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E59",
  "title": "Releitura e medida antecipada sem desperdício",
  "spec": "spec.md",
  "roadmap": "D:/projects/claude-play-wt/E59/docs/plans/roadmap-pos-2-7-0/",
  "constraints": [
    "Trabalhar só no worktree D:/projects/claude-play-wt/E59 (branch e/pos-2.7.0-E59, base ab55d43); nunca ler nem escrever D:/projects/claude-play.",
    "Tarefas em série; cada commit fica verde.",
    "roadmap-release.js termina com no máximo 278753 caracteres LF; acima de 278843 volta ao delegado.",
    "Não mudar o bloco pure, lib/plan-digest.mjs, readSlices, askRemoved, o prompt da medida antecipada nem quando EARLY_ON liga.",
    "Não remover worktree algum pelo workflow, não sugerir --force no comando de remoção e não acrescentar chamada de agente.",
    "Não editar roadmap-release-agy.py, arquivos *-agy.test.mjs, preflight.mjs, tools/measure/fixtures nem os braços tools/measure/arms.",
    "Não executar agy, Antigravity, avaliação do context-mode nem nada pago.",
    "Não editar a pasta do roadmap nem o texto dos critérios do card; não comentar nem fechar as issues #34 e #35.",
    "Não rodar a suíte completa (G1); ela é do orquestrador.",
    "Não encerrar processo que a própria tarefa não criou."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "A releitura para na primeira linha literal com o nonce pedido",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js",
          "plugins/productivity-tools/skills/roadmap-release/references/operator.md"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "rereadMeasure: encerra as tentativas de um gate quando checkCapture(raw, { nonce: nonceOf(i) }).ok"
      ],
      "consumes": [],
      "covers": [
        "AC1",
        "AC2",
        "C1",
        "C2",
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
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node -e \"const n=require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js','utf8').replace(/\\r\\n/g,'\\n').length;console.log(n);process.exit(n>278753?1:0)\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test tools/measure/lote-gate.test.mjs",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 2,
      "title": "Erro do alvo igual ao integrationBranch diz o worktree e o comando",
      "deps": [
        1
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js",
          "plugins/productivity-tools/skills/roadmap-release/references/operator.md"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "erro do alvo igual ao integrationBranch com o caminho ${WT}/_integracao e o comando de remoção quando EARLY_ON"
      ],
      "consumes": [],
      "covers": [
        "AC3",
        "C4",
        "C5"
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
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node -e \"const n=require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js','utf8').replace(/\\r\\n/g,'\\n').length;console.log(n);process.exit(n>278753?1:0)\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/discovery-slices.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 3,
      "title": "Teste do agente de releitura sem resposta",
      "deps": [
        2
      ],
      "files": {
        "create": [],
        "modify": [],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs"
        ]
      },
      "writes": [],
      "produces": [],
      "consumes": [
        {
          "task": 1,
          "sig": "rereadMeasure: encerra as tentativas de um gate quando checkCapture(raw, { nonce: nonceOf(i) }).ok"
        }
      ],
      "covers": [
        "AC4"
      ],
      "testFirst": {
        "exempt": "só acrescenta teste de comportamento que o código atual já tem (R4 da spec)"
      },
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": {
        "ambiguity": 0,
        "reasoning": 0,
        "blast": 0,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test tools/measure/run-batch.test.mjs tools/measure/checkpoint.test.mjs",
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
      "command": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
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
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "O plano precisa de tarefa para atualizar o SHA do cabeçalho dos braços de medição depois dos commits do .js?",
      "decision": "Não. Os braços não mudam, nem o corpo nem a linha Copied from; os testes de medição entram como check da última tarefa.",
      "basis": ".claude/rules/measure.md exige que o corpo de arms/*-atual.md bata byte a byte com o workflow, e o E59 não toca trecho copiado (spec, Fica fora). run-batch.test.mjs exige só que o SHA exista e tenha mudado o script, e checkpoint.test.mjs que os braços de spec e o fragmento batam e dividam um SHA. Os commits do E55 ao E57 no .js não atualizaram cabeçalho; o E58 atualizou porque mudou uma linha copiada.",
      "alternative": "Tarefa que troca o SHA de spec-review-atual.md, spec-fix-atual.md e plan-fix-check-atual.md pelo último commit do .js.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Que testes existentes entram como check de tarefa?",
      "decision": "flow.test.mjs nas três; o comando de tamanho nas Tarefas 1 e 2; docs.test.mjs e prompts.test.mjs nas que mudam operator.md; lote-gate.test.mjs na Tarefa 1, que muda a contagem de releituras; discovery-slices.test.mjs e o G5 na Tarefa 2; run-batch.test.mjs e checkpoint.test.mjs uma vez, na Tarefa 3. roadmap-release-agy.test.mjs e a suíte completa ficam no G1.",
      "basis": "A spec cita lote-gate.test.mjs:187 e pede conferir docs.test.mjs, prompts.test.mjs e run-batch.test.mjs. run-batch.test.mjs leva mais de 3 minutos na base, por isso roda uma só vez, depois de todas as mudanças no .js. O teste agy leva de 7 a 10 minutos e a regra que a spec cita dele (:334) depende de texto que não muda.",
      "alternative": "Repetir run-batch.test.mjs em cada tarefa que muda o .js.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Como dividir o trabalho em tarefas?",
      "decision": "Três tarefas em série, uma por peça do card: parada da releitura (AC1 e AC2), erro com o worktree (AC3) e teste do agente sem resposta (AC4), esta com test-first dispensado.",
      "basis": "Cada peça é uma fatia entregável sozinha no card, e as três dividem flow.test.mjs. O AC4 não muda código, então o teste dele não tem como falhar antes.",
      "alternative": "Uma tarefa única para as três peças.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Qual a redação final em inglês do comentário, do erro e das frases do operator.md?",
      "decision": "A das Tarefas 1 e 2. A frase do erro começa por ' If <WT>/_integracao exists, the early measure may have left it; to remove it: ' e termina no comando, sem ponto final.",
      "basis": "Segue a intenção da spec (AC3, R3 e R7). Sem ponto final, o comando pode ser copiado inteiro. As três mudanças no .js mediram +240 em memória, dentro do teto de 278.753.",
      "alternative": "Frase mais longa, explicando por que o workflow não remove o worktree.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
