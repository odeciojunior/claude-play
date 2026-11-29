# Plano E57 -- Tarefa externa com uma regra cumprível

Implementa a spec `spec.md` desta pasta (card E57, REQ-006, REQ-007, REQ-008, REQ-040, REQ-041, issue #31). A regra é uma só: tarefa externa é isenta de test-first, o plan-tool recusa `testFirst: true` nela, as instruções dizem o que conta como efeito e o workflow não a reprova por não repetir o efeito.

## Ordem

A recusa nova invalida três planos de teste. Por isso a ordem é: primeiro os dois que podem ser trocados sozinhos (`exempt` já é válido no plan-tool atual), depois a recusa junto com o fixture do próprio plan-tool, depois o workflow e por fim o plan-author. Cada tarefa termina com os testes que toca verdes, então nenhum commit intermediário fica vermelho. As dez entradas da spec ficam em quatro tarefas, cada uma com no máximo 4 arquivos. Nenhuma tarefa é externa.

Todos os caminhos são relativos à raiz do worktree. Os arquivos fazem checkout em CRLF: edite com Edit ou Write.

## Tarefas

### Tarefa 1: Planos externos de teste do coordinator e do agy declaram exempt

Só dados de teste, sem comportamento novo.

1. Em `plugins/productivity-tools/skills/plan-coordinator/workflow/fixtures/external-step/plan.md`, tarefa 3 do bloco de dados (externa, linha 82), trocar `"testFirst": true` por `"testFirst": { "exempt": "passo externo: o efeito roda uma vez, sem execução vermelha antes da verde" }`. As tarefas 1, 2 e 4 e a prosa não mudam.
2. Em `plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs`, só o objeto `t2` da linha 1118 (teste "T6 run: an external task that is not authorized holds the deliverable before its implementer runs") ganha `testFirst: { exempt: 'the external effect runs once' }`, na mesma linha. O `taskOf` espalha `extra` depois de `testFirst: true`, então o valor do `t2` vence. Nada mais muda nesse arquivo: nem `taskOf`, nem asserções, nem nomes, nem outros testes; nada é apagado, pulado ou acrescentado.
3. Conferir com `git diff --numstat 9d4073d` (o commit base, check abaixo) que o arquivo do agy tem 1 linha adicionada e 1 removida. A comparação é da árvore de trabalho com o commit base, então o mesmo comando vale antes e depois do commit. Nesta execução o implementador não commita: quem commita é o orquestrador, depois da revisão.
4. Rodar os checks. Eles usam dublês; nenhum agy nem Antigravity é executado. Uma falha em `roadmap-release-agy.test.mjs` ou `coordinator-agy.test.mjs` que não se resolva dentro destas duas trocas volta ao delegado: devolver NEEDS_HUMAN com a saída.

### Tarefa 2: plan-tool recusa tarefa externa com test-first

Test-first.

1. Em `plugins/productivity-tools/scripts/plan-tool.test.mjs`, junto de "external task without dedupe -> external-dedupe-missing" (linha 460), usando `check`, `mutate` e `find`, três testes:
   - `external task with testFirst true -> external-test-first`: `mutate` com `d.tasks[4].testFirst = true` dá o erro; com `e = find(r, 'external-test-first')`, vem primeiro `assert.ok(e, 'external-test-first ausente')` e só depois a conferência de `e.ref` igual a `T5`; a mensagem casa com `/exempt/` e com `/tarefa interna anterior/`.
   - `external task exempt from test-first -> no external-test-first`: com `d.tasks[4].testFirst = { exempt: 'efeito externo' }` não há o erro (caso C2).
   - `internal task with testFirst true -> no external-test-first`: com `d.tasks[0].testFirst === true` e `external` falso, como no fixture, não há o erro em `T1`.
2. Rodar `node --test plugins/productivity-tools/scripts/plan-tool.test.mjs` e relatar a falha do primeiro teste.
3. Em `plugins/productivity-tools/scripts/plan-tool.mjs`, no `tasks.forEach` de `checkPlan` (linhas 417-443), ao lado da checagem de `externalDedupe` (linhas 428-435) e independente dela: tarefa com `external === true` e `testFirst === true` gera `err('external-test-first', ref, <mensagem>)`. Mensagem:
   `tarefa externa com "testFirst": true: o efeito roda uma vez, então não há execução vermelha antes da verde; declare "testFirst": { "exempt": "<motivo>" }; se a tarefa entrega código, ele e o teste dele vão numa tarefa interna anterior`
4. Em `plugins/productivity-tools/scripts/fixtures/plan-tool/plan.md`, tarefa 5 (externa, linha 235), trocar `"testFirst": true` por `"testFirst": { "exempt": "efeito externo roda uma vez: não há execução vermelha antes da verde" }`. Nada mais muda no fixture. Sem essa troca o teste-base "example plan passes check with zero errors and zero warnings" fica vermelho.
5. Rodar os checks, que cobrem os consumidores dos dois fixtures. Se uma asserção que dependa deles quebrar fora dos arquivos desta tarefa, não ampliar a tarefa em silêncio: relatar a asserção. Falha em `roadmap-release-agy.test.mjs` ou `coordinator-agy.test.mjs` volta ao delegado (NEEDS_HUMAN).

Caso C3 (retomada de plano antigo): não há código novo além da recusa. `checkPlanLoad` e `frozenTaskDiffs` do roadmap-release e `emitPlan` e `planChanged` do `progress.mjs` já produzem o comportamento descrito na spec; nenhum deles muda.

### Tarefa 3: roadmap-release não reprova a tarefa externa que cumpre a regra

Test-first. As três mudanças de código ficam no bloco `// <pure>` de `plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js`, que o agy lê; `roadmap-release-agy.py` não é tocado.

1. Testes, todos sob `plugins/productivity-tools/skills/roadmap-release/workflow/`:
   - `flow.test.mjs`, um teste novo junto de "authorized external task runs and the authorization survives fix rounds" (linha 1350). O plano vem de um emit montado com `planEmitOf` (como `tfPlanLoad`, linha 5974), respondido em `E1:plan-load1`, com uma tarefa `external: true`, `externalDedupe` preenchido e `testFirst: true`; `args: { authorizeExternal: ['E1:T1'] }`; o implementador `E1:t1:impl` devolve DONE com uma única checagem verde. Conferir: o resultado não traz "test-first without"; os rótulos incluem `E1:t1:spec1`; o prompt de `E1:t1:impl` não casa com `/test-first task/` e casa com `/The effect is what the task changes or sends outside the branch/`. No mesmo teste, o mesmo cenário com a tarefa interna (`external: false`, `externalDedupe: null`) continua reprovado com "test-first without" (caso C1).
   - `prompts.test.mjs` (perto das linhas 295 e 348): `buildImplPrompt` com `authorizedExternal: true`, tarefa externa e `testFirst: true` não traz "test-first task" e traz a definição do efeito; com `testFirst: { exempt: 'only the effect' }` traz "This task is exempt from test-first: only the effect" junto da definição (caso C2). As asserções existentes, inclusive o caso interno da linha 348, não mudam.
   - `review.test.mjs` (perto das linhas 422-446): `testFirstGap({ ...tfTask, external: true }, { status: 'DONE', checks: [ck('t', 0)] }, false)` e a mesma chamada com um quarto argumento `{ noncePrefix: 'p:' }` devolvem `''`.
2. Rodar os três arquivos e relatar as falhas dos testes novos.
3. `externalNote(authorizedExternal, task, mark)` (linhas 628-633): somar ao fim do texto autorizado, depois de "Tests on a fixture or a fake target are not the effect.", separado por um espaço, sem retirar nem reescrever nenhuma frase atual:

   ```text
   The effect is what the task changes or sends outside the branch (the real target). A task check that runs the effect, or a script that runs it against the real target, is not a pre-check or a test but the single run of the effect: run it once, after the duplicate check; its output is that check's result. Never repeat it, not even to confirm or after a failure (then return NEEDS_HUMAN). Checks that only read, or that run on a fixture or a fake target, may run as often as needed. This task is exempt from test-first.
   ```

   O ramo não autorizado não muda.
4. `buildImplPrompt(ctx, task)` (linha 645): a linha "This is a test-first task: ..." só sai quando `task.testFirst === true` e `ctx.authorizedExternal` é falso. A linha de `exempt` continua como está.
5. `testFirstGap(task, impl, resumed, cap)` (linha 867): a guarda inicial devolve `''` também quando `task.external === true` (comparação estrita). A chamada da linha 3051 e o laço de `capture.mjs pairs` não mudam. O prompt de correção (linha 3073) e as "Plan rules of this run" (linha 2746) não mudam.
6. Rodar os checks. O comando de medida imprime o tamanho LF e falha acima de 277359 (hoje 276659, acréscimo máximo de 700). Registrar o número no relato. Se passar de 277359, enxugar a redação nova mantendo os trechos que os testes casam; acima de 277499, devolver NEEDS_HUMAN para o delegado. O teto não sobe.
7. O `--check` do embed (G5) deve sair com 0; `lib/` não muda, então não há embed a regenerar. Falha em `roadmap-release-agy.test.mjs` volta ao delegado (NEEDS_HUMAN); o arquivo não é editado nesta tarefa.

Registro para o fecho do E57 no tracker (não é desta tarefa editar o roadmap): "paridade agy: portada pelo bloco pure e pelo plan-tool; roadmap-release-agy.py sem mudança; t2 do teste T6 do agy com exempt (autorizado pelo delegado)".

### Tarefa 4: plan-author declara a regra da tarefa externa

Só texto de instrução, em inglês.

1. Em `plugins/productivity-tools/agents/plan-author.md`, no item de "Fixed rules" da linha 48 ("An external effect is marked on the task ..."), acrescentar no mesmo item, depois do ponto final, esta frase:

   ```text
   An external task declares `testFirst: { exempt: "<reason>" }`, because its effect runs once; if it delivers code, that code and its test go in an earlier internal task.
   ```

   O frontmatter e o passo 4 (modo `adopt`, linha 37) não mudam.
2. Rodar os checks, que cobrem o texto do agent e o lint do plugin (G2).

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E57",
  "title": "Tarefa externa com uma regra cumprível",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-7-0/",
  "constraints": [
    "Ler e escrever só no worktree do branch e/pos-2.7.0-E57; nunca editar a pasta do roadmap.",
    "Cada tarefa termina com os testes que toca verdes; rodar só os arquivos de teste dos checks, nunca a suíte inteira (G1 completo fica nos portões do entregável, com G2 e G5).",
    "Nunca encerrar processo que a própria tarefa não criou; não executar agy nem Antigravity.",
    "Em roadmap-release-agy.test.mjs só o objeto t2 da linha 1118 muda; roadmap-release-agy.py, coordinator-agy.py e coordinator-agy.test.mjs não mudam.",
    "roadmap-release.js fica em até 277359 caracteres LF; acima de 277499 volta ao delegado.",
    "Texto de arquivos distribuídos em inglês, exceto as mensagens do plan-tool.mjs, em português.",
    "Sem mudança em lib/ e sem bump de versão neste branch."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "Planos externos de teste do coordinator e do agy declaram exempt",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/plan-coordinator/workflow/fixtures/external-step/plan.md"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs"
        ]
      },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": [
        "AC1"
      ],
      "testFirst": {
        "exempt": "só troca de dados de teste, válida no plan-tool atual; não há comportamento novo para falhar antes"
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
          "cmd": "git diff --numstat 9d4073d -- plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs",
          "expect": "exit 0 com 1 linha adicionada e 1 removida, antes e depois do commit"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator-agy.test.mjs",
          "expect": "exit 0, sem testes pulados por falta de Python"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs",
          "expect": "exit 0, com o teste T6 da tarefa externa executado (não pulado)"
        }
      ]
    },
    {
      "n": 2,
      "title": "plan-tool recusa tarefa externa com test-first",
      "deps": [
        1
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/scripts/plan-tool.mjs",
          "plugins/productivity-tools/scripts/fixtures/plan-tool/plan.md"
        ],
        "test": [
          "plugins/productivity-tools/scripts/plan-tool.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "plan-tool check/emit: erro external-test-first (ref T<n>) para external === true com testFirst === true"
      ],
      "consumes": [],
      "covers": [
        "AC1",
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
          "cmd": "node --test plugins/productivity-tools/scripts/plan-tool.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/scripts/copy-budget.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator-agy.test.mjs",
          "expect": "exit 0, sem testes pulados por falta de Python"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs",
          "expect": "exit 0, com o teste T6 da tarefa externa executado (não pulado)"
        }
      ]
    },
    {
      "n": 3,
      "title": "roadmap-release não reprova a tarefa externa que cumpre a regra",
      "deps": [
        2
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/review.test.mjs"
        ]
      },
      "writes": [],
      "produces": [],
      "consumes": [],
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
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/review.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/discovery-slices.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs",
          "expect": "exit 0, sem testes pulados por falta de Python"
        },
        {
          "cmd": "node -e \"const s=require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js','utf8').split(String.fromCharCode(13,10)).join(String.fromCharCode(10));console.log(s.length);process.exit(s.length<=277359?0:1)\"",
          "expect": "exit 0 e o tamanho LF impresso, no máximo 277359"
        },
        {
          "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 4,
      "title": "plan-author declara a regra da tarefa externa",
      "deps": [
        2
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/agents/plan-author.md"
        ],
        "test": []
      },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": [
        "AC1"
      ],
      "testFirst": {
        "exempt": "uma frase de instrução num agent; a spec não prevê teste de texto para ela"
      },
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": {
        "ambiguity": 0,
        "reasoning": 0,
        "blast": 1,
        "verifiability": 1
      },
      "checks": [
        {
          "cmd": "node -e \"const t=require('fs').readFileSync('plugins/productivity-tools/agents/plan-author.md','utf8');process.exit(t.includes('go in an earlier internal task')?0:1)\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/scripts/agent-contracts.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/scripts/independence.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/plan-writer/adoption-text.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools",
          "expect": "exit 0"
        }
      ]
    }
  ],
  "evidence": [
    {
      "ac": "AC1",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/scripts/plan-tool.test.mjs",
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
      "question": "Em que ordem entram a recusa nova e a troca dos planos de teste que dependem dela?",
      "decision": "T1 troca o fixture external-step e o t2 do teste do agy; T2 acrescenta a recusa e troca o fixture do plan-tool no mesmo commit; T3 muda o workflow; T4 muda o plan-author. T2 depende de T1, T3 e T4 dependem de T2.",
      "basis": "exempt já é válido no plan-tool atual, então T1 fica verde sozinha. O fixture do plan-tool vai com a recusa porque as duas mudanças e o teste cabem em 3 arquivos. T3 edita o flow.test.mjs que T2 roda, por isso vem depois.",
      "alternative": "Uma tarefa única com a recusa e os três planos de teste, que passaria de 4 arquivos.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Quais tarefas são isentas de test-first, se o pedido é test-first?",
      "decision": "T2 e T3, que mudam comportamento, são test-first. T1 (dados de teste) e T4 (uma frase de instrução) são isentas, com verificação determinística nos checks.",
      "basis": "T1 não muda comportamento e passa antes e depois. Um teste para a frase de T4 exigiria um arquivo fora do escopo da spec.",
      "alternative": "Acrescentar um teste de texto em agent-contracts.test.mjs para T4 e uma checagem inventada em script para T1.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Qual a redação da definição do efeito, da mensagem do erro e da frase do plan-author?",
      "decision": "Os textos literais das tarefas 2, 3 e 4. A definição começa por 'The effect is what the task changes or sends outside the branch', não usa a expressão 'test-first task', crase nem interpolação, e se soma ao externalNote autorizado sem retirar frases.",
      "basis": "R2, R5 e R7 da spec; a definição tem cerca de 500 caracteres e, com as duas guardas, cabe no teto de 700. O teste novo nega 'test-first task' no prompt.",
      "alternative": "Deixar a redação ao implementador, com risco de estourar o teto ou de chocar com as expressões dos testes.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "A prosa dos fixtures e o código na tarefa externa do exemplo são ajustados à regra nova?",
      "decision": "Não: nos dois fixtures só o campo testFirst da tarefa externa muda.",
      "basis": "R4 da spec limita a troca ao testFirst; mexer na divisão das tarefas dos fixtures mudaria mapas, rotas e asserções de vários consumidores.",
      "alternative": "Mover o script do exemplo para uma tarefa interna anterior e reescrever a prosa.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
