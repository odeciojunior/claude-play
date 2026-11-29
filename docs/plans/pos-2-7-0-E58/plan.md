# Plano E58 -- Decisão do dono registrada como do dono

**Roadmap:** docs/plans/roadmap-pos-2-7-0/

Fonte: `spec.md` desta pasta (card E58, REQ-009, REQ-010, REQ-040, REQ-041, issue #32). Caminho único: a decisão do dono entra no roadmap pelo roadmap-tracker antes da retomada, e o workflow continua gravando só decisões do executor.

## Como executar

- Worktree `D:/projects/claude-play-wt/E58`, branch `e/pos-2.7.0-E58`, base `6eed4ec`. Nada é lido nem escrito em `D:/projects/claude-play`.
- Tarefas em série (1, 2, 3), pela ferramenta Agent. Cada uma é commitada pelo orquestrador depois de aprovada, e cada commit fica verde.
- Os caminhos abaixo são relativos à raiz do worktree. `W` é `plugins/productivity-tools/skills/roadmap-release/workflow`.
- Os comandos dos `checks` rodam na raiz do worktree. A suíte completa (G1) fica com o orquestrador.

## Tamanho do roadmap-release.js

Teto: 278.332 caracteres LF (R4 da spec; acima de 278.552 volta ao delegado). Base: 277.232. A redação deste plano foi aplicada a uma cópia em memória e mediu +351 na Tarefa 1 (277.583) e +1.024 no total (278.256), com 76 de folga para correções de revisão. Se uma correção estourar a folga, enxugar a redação sem perder as expressões que os testes conferem; o teto não sobe.

## Paridade agy (REQ-041)

Pendente com a issue #32: `roadmap-release-agy.py` e `roadmap-release-agy.test.mjs` não mudam. O bloco `pure` não muda, e na busca feita para este plano nenhum teste agy compara os textos alterados (o teste agy só carrega o `.js` por `loadPure`), por isso o teste agy não é check de tarefa. O agy lê o corpo de `agents/spec-author.md`, então o novo passo 5 chega ao prompt dele sem a regra nova das `specRules` e sem o bloqueio da revisão; o passo só restringe o descarte a um ruling resolvido por DEC citada. O fecho do E58 no tracker registra "paridade agy: pendente com a issue #32; roadmap-release-agy.py sem mudança" e essa diferença. Se algum `*-agy.test.mjs` falhar no G1, ele e o `.py` não são editados sem nova autorização: a falha é registrada no retorno.

## Pendência para o fecho

Risco residual da spec, fora dos critérios do card: as ações `approve-ruling` e `human-input` ainda podem levar uma escolha do dono a virar ruling do executor. Registrar como pendência.

## Tarefas

### Tarefa 1: Ação de decisão manda registrar pelo tracker antes de retomar

Arquivos: `W/roadmap-release.js`, `W/flow.test.mjs`, `plugins/productivity-tools/skills/roadmap-release/references/operator.md`.

1. Testes em `W/flow.test.mjs`, junto de "AC5: a ruling that contradicts a registered decision stops the deliverable", com `exec`, `specWith`, `ruling` e `B1`. Escrever e ver falhar (o terceiro já passa antes e fica como guarda do novo modelo):
   - `E58 AC2: the spec stop shows the roadmap-tracker registration step, never a decision given only in notes`. Entrada: `specWith({ rulings: [ruling({ contradicts: 'DEC-12' })] })`. Na ação `decision` de E1: `doNow` não casa `/run again with the decision in notes/`; casa `/roadmap-tracker/`, `/docs\/plans\/roadmap-x\/decisions\.md on integracao\/x and commit it/` e `/records only executor decisions/`; `resumeWith.notes.E1` é `<DEC recorded by the roadmap-tracker, or keep the current one>`.
   - `E58 AC2: a review stop without its own doNow shows the same decision text`. Entrada: `args: { maxFixRounds: 0 }` e `over` que, em `E1:plan-review1`, devolve `{ issues: [{ severity: 'critical', category: 'decisao', description: 'contradicts DEC-12' }], headSha: 'a1', clean: true, commitsInRange: 2, measuredPlanBlob: B1 }`. `failKind` é `decisao`; as mesmas asserções de texto e de modelo; o `doNow` da parada da spec termina com o `doNow` desta parada (fonte única).
   - `E58 AC2: the decision notes template is refused while unfilled`. Entrada: `args.notes.E1` igual ao modelo. O resultado tem `status` `error` e `error` casa `/template text/`.
   - `E58 AC2: operator.md gives the same decision step`. A linha de `operator.md` que começa com ``| `decision` |`` casa `/roadmap-tracker/`, `/commit/`, `/citing that DEC in `notes`/` e não casa `/Decide \(new DEC or revision\)/`.
2. Em `W/roadmap-release.js`, logo depois de `const absFolder = ...`, declarar a constante `DECIDE` (template literal, com `RM` e `TARGET`), com um comentário de uma linha (`// Text of the decision action (spec and review stops).`) e exatamente este texto:

   > To keep the registered decision, say so in notes. To change it, first record the owner's decision with the roadmap-tracker in ${RM}decisions.md on ${TARGET} and commit it: a DEC of origin user, the replaced DEC marked as superseded by it. Then run again citing that DEC in notes. This run records only executor decisions: one given only in notes would be recorded as the executor's, pending ratification.

3. Na parada `decisao` da spec (`out.doNow`, perto de `:2715`), trocar a frase que começa em `Decide (a new DEC ...` por `${DECIDE}`, mantendo o começo `The spec ... (${list}). `.
4. Em `op('decision', ...)` (perto de `:3377`), o padrão passa a `r.doNow || DECIDE` e o modelo de notes passa de `'<owner decision>'` a `'<DEC recorded by the roadmap-tracker, or keep the current one>'`. O `doNow` do BLQ fechado (`:2535`) não muda.
5. Em `references/operator.md`, a linha `decision` fica:

   > | `decision` | The work would contradict a recorded decision (DEC). | To keep the DEC, say so in `notes` and run again. To change it, first record the owner's decision with the roadmap-tracker in `decisions.md` on the target and commit it there (origin `user`, the replaced DEC marked superseded; without the commit the preflight stops on a dirty integration worktree), then run again citing that DEC in `notes`. The run records only executor decisions. |

6. Ver os testes passarem, incluindo "item 14: a closed BLQ yields a decision action and no correction round" e "ledger: the closed-blocker doNow names every closed blocker in both remedies". Rodar os checks.
7. Commit da tarefa pelo orquestrador depois da aprovação.

### Tarefa 2: Retomada não grava a escolha do dono como ruling do executor

Arquivos: `W/roadmap-release.js`, `W/flow.test.mjs`, `plugins/productivity-tools/agents/spec-author.md`, `tools/measure/arms/spec-review-atual.md`.

1. Testes em `W/flow.test.mjs`. Escrever e ver falhar (o primeiro e o terceiro já passam depois da Tarefa 1 e ficam como guardas):
   - `E58 AC1: the first run stops with the registration step and the blocked record adds no decision`. Entrada: ruling com `contradicts: 'DEC-12'`. Há ação `decision`; os comandos (`promptCommands`) dos prompts `E1:status-*` existem e nenhum casa `/ add-decision /`.
   - `E58 AC1: a resume citing the recorded DEC records no decision and asks no ratification`. Entrada: `args: { notes: { E1: 'DEC-20, registered by the roadmap-tracker, replaces DEC-12' } }` e spec sem ruling. E1 é mesclado; a lista de comandos dos prompts `E1:status-*` e `E1:docs<n>` não é vazia, não tem `add-decision` e nenhum `add-pending` casa `/ratif/i`. O prompt `E1:spec` contém `A ruling against a registered decision or a canonical gate keeps contradicts filled` e `git -C "/wt/E1" show integracao/x:docs/plans/roadmap-x/decisions.md`. O prompt `E1:spec-review1` contém a nota do dono, `records a decision as the owner's`, `lost its contradicts without a roadmap-tracker DEC cited in the owner instruction (decisao, critical)`. Os prompts `E1:spec-review1`, `E1:plan-review1`, `E1:t1:spec1` e `E1:final-1-r1` contêm `docs/plans/roadmap-x/decisions.md, as committed on integracao/x, and those cited in the PROJECT block`.
   - `E58 AC1: a resume without a recorded DEC stops again and records no decision`. Dois caminhos: (a) notes sem DEC e spec que mantém o ruling com `contradicts`; (b) notes sem DEC, spec sem `contradicts`, `args.maxFixRounds: 0` e `E1:spec-review1` devolvendo um achado `critical`/`decisao`. Nos dois há ação `decision` com `/roadmap-tracker/` no `doNow`, não há label `E1:plan` e nenhum comando de registro tem `add-decision`.
   - `E58 AC1: spec-author.md drops only the ruling a recorded DEC resolves`. O arquivo `agents/spec-author.md` contém a frase nova do passo 5 e não contém `never renumber or drop one`.
2. Em `specRules` (`W/roadmap-release.js`, perto de `:2597`), nova linha logo depois de `- Record every external effect in externalEffects; never perform it.`, com `${wt}`, `${TARGET}` e `${RM}`:

   > - A ruling against a registered decision or a canonical gate keeps contradicts filled. Only an owner instruction citing a DEC recorded by the roadmap-tracker resolves it; that DEC may exist only on ${TARGET} (git -C "${wt}" show ${TARGET}:${RM}decisions.md). Then cite it in the prose as the basis and drop the ruling of that choice, even one with an id. No ruling records a decision as the owner's, and no needsPerson item asks to ratify it.

3. Na regra comum de `COMMON_BASE` (perto de `:2021`), `(${RM}decisions.md and those cited` passa a `(${RM}decisions.md, as committed on ${TARGET}, and those cited`; o resto da linha não muda.
4. Na lista `Blocks:` da revisão da spec (perto de `:2673`), logo depois de `an autonomous decision that contradicts a registered decision, or a canonical gate changed (decisao, critical);`, inserir:

   > a ruling that records a decision as the owner's, or one against a registered decision or gate that lost its contradicts without a roadmap-tracker DEC cited in the owner instruction (decisao, critical);

5. Em `tools/measure/arms/spec-review-atual.md`, copiar a linha `Blocks:` nova, byte a byte, do `.js`. O arquivo fica em LF. A primeira linha (`Copied from: ... at commit ...`) não muda nesta tarefa (Tarefa 3).
6. Em `plugins/productivity-tools/agents/spec-author.md`, passo 5, a última frase passa a ser:

   > When an `ownerNote` or the intake answers a choice, merge it into the design and keep the ruling ids already registered; never renumber one, and drop only a ruling that a DEC recorded by the roadmap-tracker and cited in the `ownerNote` resolves.

   O passo continua numa linha só, com `{verify: ...}` e `both modes` (conferidos por `spec-tool.test.mjs`).
7. Não tocar em `recordCommands`, `rulingDecisions`, `recordVerdict` nem `stopOrCarry`. Ver os testes passarem e rodar os checks.
8. Commit da tarefa pelo orquestrador depois da aprovação.

### Tarefa 3: Cabeçalho de origem dos braços de medição

Arquivos: `tools/measure/arms/spec-review-atual.md`, `tools/measure/arms/spec-fix-atual.md`, `tools/measure/arms/plan-fix-check-atual.md`. Roda só depois do commit da Tarefa 2.

1. Obter o SHA de 40 hex com `git log -1 --format=%H -- plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js` (o último commit que mudou o workflow, incluídas correções da Tarefa 2).
2. Trocar só o SHA na primeira linha (`Copied from: ... at commit <sha>`) dos três arquivos; os três ficam com o mesmo SHA. O corpo não muda. `plan-fix-atual.md` e `plan-review-atual.md` não são tocados (os testes fixam o conteúdo deles por hash).
3. Rodar os checks e conferir com `git diff --stat` que cada arquivo mudou uma linha.
4. Commit da tarefa pelo orquestrador depois da aprovação.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E58",
  "title": "Decisão do dono registrada como do dono",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-7-0/",
  "constraints": [
    "Trabalhar só no worktree D:/projects/claude-play-wt/E58 (branch e/pos-2.7.0-E58, base 6eed4ec); nunca ler nem escrever D:/projects/claude-play.",
    "Tarefas em série; cada commit fica verde.",
    "roadmap-release.js termina com no máximo 278332 caracteres LF; acima de 278552 volta ao delegado.",
    "Não mudar recordCommands, rulingDecisions, recordVerdict, stopOrCarry nem o bloco pure; não mudar roadmap.mjs, spec-tool.mjs nem o schema spec/1.",
    "Não editar roadmap-release-agy.py nem arquivos *-agy.test.mjs; não executar agy, Antigravity, avaliação do context-mode nem nada pago.",
    "Não editar a pasta do roadmap, tools/measure/fixtures nem o texto dos critérios do card; não comentar nem fechar a issue #32.",
    "Não rodar a suíte completa (G1); ela é do orquestrador.",
    "Não encerrar processo que a própria tarefa não criou."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "Ação de decisão manda registrar pelo tracker antes de retomar",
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
        "const DECIDE (string, texto único da ação decision)"
      ],
      "consumes": [],
      "covers": [
        "AC2",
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
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/review.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/discovery-slices.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node -e \"const n=require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js','utf8').split(String.fromCharCode(13,10)).join(String.fromCharCode(10)).length;console.log(n);process.exit(n<=278332?0:1)\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 2,
      "title": "Retomada não grava a escolha do dono como ruling do executor",
      "deps": [
        1
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js",
          "plugins/productivity-tools/agents/spec-author.md",
          "tools/measure/arms/spec-review-atual.md"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "linha Blocks da revisão da spec copiada no braço spec-review-atual.md"
      ],
      "consumes": [
        {
          "task": 1,
          "sig": "const DECIDE (string, texto único da ação decision)"
        }
      ],
      "covers": [
        "AC1",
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
        "ambiguity": 1,
        "reasoning": 1,
        "blast": 1,
        "verifiability": 1
      },
      "checks": [
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/review.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/discovery-slices.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/scripts/spec-tool.test.mjs plugins/productivity-tools/scripts/agent-contracts.test.mjs plugins/productivity-tools/scripts/independence.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test --test-name-pattern=\"current arms\" tools/measure/run-batch.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test tools/measure/checkpoint.test.mjs tools/measure/review-loop.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node -e \"const n=require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js','utf8').split(String.fromCharCode(13,10)).join(String.fromCharCode(10)).length;console.log(n);process.exit(n<=278332?0:1)\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 3,
      "title": "Cabeçalho de origem dos braços de medição",
      "deps": [
        2
      ],
      "files": {
        "create": [],
        "modify": [
          "tools/measure/arms/spec-review-atual.md",
          "tools/measure/arms/spec-fix-atual.md",
          "tools/measure/arms/plan-fix-check-atual.md"
        ],
        "test": []
      },
      "writes": [],
      "produces": [],
      "consumes": [
        {
          "task": 2,
          "sig": "linha Blocks da revisão da spec copiada no braço spec-review-atual.md"
        }
      ],
      "covers": [],
      "testFirst": {
        "exempt": "só o SHA de origem no cabeçalho dos braços; os testes existentes conferem o formato, o commit e o corpo"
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
          "cmd": "node --test --test-name-pattern=\"current arms\" tools/measure/run-batch.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test tools/measure/checkpoint.test.mjs tools/measure/review-loop.test.mjs",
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
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Como a redação de DECIDE, da regra da spec e do bloqueio da revisão cabe no teto de tamanho?",
      "decision": "Redação enxuta, fixada nas Tarefas 1 e 2, medida em +1024 caracteres LF (278256). A frase sobre o preflight parar sem o commit sai de DECIDE e vai para a linha decision do operator.md; DECIDE continua mandando fazer o commit no alvo.",
      "basis": "R4 da spec limita o acréscimo a 1100. A primeira redação deste plano mediu +1202. O revisor da spec indicou essa frase como primeiro corte, e o caso C4 pede que DECIDE mande fazer o commit, o que permanece.",
      "alternative": "Manter a frase em DECIDE e cortar mais a regra da spec ou o bloqueio da revisão.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "A regra comum mantém a condição 'when a branch copy is older'?",
      "decision": "Não. A regra diz 'as committed on ${TARGET}', sem a condição.",
      "basis": "Melhoria opcional aceita pelo orquestrador se couber; é mais curta e o agente não precisa decidir qual cópia é mais antiga. R2 da spec já aponta o alvo como o lugar onde o dono registra.",
      "alternative": "Texto da spec com 'when a branch copy is older'.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Como o bloqueio novo da revisão evita barrar a retomada que mantém a DEC vigente?",
      "decision": "O bloqueio fala do ruling contra uma decisão ou gate que perdeu o contradicts sem DEC do roadmap-tracker citada. Um ruling reescrito para seguir a DEC vigente não é contra ela e não é barrado.",
      "basis": "R3 e o caso C2 da spec: manter a DEC reescreve o ruling sem contradicts e sem etapa de registro.",
      "alternative": "Barrar qualquer ruling cujo contradicts caiu sem DEC citada, o que pararia a retomada que mantém a DEC.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Os braços de medição que copiam a revisão da spec acompanham a mudança?",
      "decision": "Sim. O corpo de spec-review-atual.md muda na Tarefa 2, no mesmo commit do .js; o SHA de origem dos três braços que o dividem é atualizado na Tarefa 3, num commit seguinte.",
      "basis": "checkpoint.test.mjs e run-batch.test.mjs exigem a linha Blocks igual à do workflow e o mesmo SHA nos três cabeçalhos; .claude/rules/measure.md pede cópia byte a byte. O SHA só existe depois do commit da Tarefa 2.",
      "alternative": "Deixar o cabeçalho com o SHA antigo, que passaria nos testes mas diria uma origem falsa; ou atualizar tudo num commit, impossível porque o SHA ainda não existe.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Que revisão devolve a parada decisao sem doNow próprio no teste de AC2, e onde fica a asserção do operator.md?",
      "decision": "A revisão do plano com maxFixRounds 0. A asserção do operator.md fica em flow.test.mjs, não em docs.test.mjs.",
      "basis": "A spec deixa as duas escolhas para o plano. Com maxFixRounds 0 uma resposta basta para a parada, e manter a asserção em flow.test.mjs mantém a tarefa em três arquivos.",
      "alternative": "Parada na revisão final ou de tarefa; asserção em docs.test.mjs.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
