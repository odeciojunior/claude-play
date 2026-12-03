# Plano E91 -- Paradas e verificações relatam o que houve

Spec: `spec.md` nesta pasta. Cinco tarefas em série, juntando o que toca os mesmos arquivos: textos dos agentes (1), `verify-run` (2) e três fatias do `roadmap-release.js` (3, 4 e 5). A peça 5 da R7 (`notes` em array) é a última no `.js`.

## Regras comuns

- Trabalhar só no worktree desta entrega. Teste: `node tools/gate/linux-run.mjs "<arquivo ou glob>"`, que fotografa a worktree, inclusive o não commitado (DEC-037, DEC-038). Na tarefa test-first, a execução vermelha e a verde usam o mesmo comando.
- `roadmap-release.js`: medido neste worktree antes da primeira tarefa, 282.714 caracteres LF (igual ao da spec, em `046629c`). Teto do card: 283.214. As tarefas 3 a 5 medem antes e depois pelo check de tamanho, e o relato de cada uma traz os dois números. Nenhum comentário novo no `.js`, e nada existente sai nem encurta (DEC-023, DEC-041).
- Estimativa em forma compacta: peça 1 cerca de 140, peça 2 cerca de 190, peça 3 cerca de 40, peça 4 cerca de 70, peça 5 cerca de 60, soma perto de 500. A peça 2 passa da cota de 150 e usa a sobra das outras (R7). A folga é mínima: escrever cada peça na menor forma que preserve o comportamento.
- As linhas de evidência guardam o comando da marca da spec (`node --test <arquivo>`), exigido pelo formato; durante as tarefas valem os checks pelo container.
- Mensagem de commit `type(scope): description`, no padrão pedido pelo workflow, sem a linha `Claude-Session:`.
- Repositório público: nenhum caminho de perfil de usuário nem nome de outro projeto em arquivo ou commit.

## Tarefas

### Tarefa 1: Regras novas nos arquivos de agente

Primeiro os testes em `plugins/productivity-tools/scripts/agent-contracts.test.mjs`, junto de `:130-150` e com o ajudante `section` de `:120-128`. Rodar e ver falhar. Depois inserir as frases, literais:

- `agents/implementer.md`, seção `## Report` (`:53-66`): ``When a name given by the plan or the spec (a file, a test, an export, a command, an option) does not match the code, put each one first in `concerns` as its own line `name: <given> -> <found>`; a `BLOCKED` over one name lists every mismatched name of the task, not only the first.``
- `agents/plan-author.md`, `## Fixed rules` (perto de `:50`): ``A measurement task (`testFirst.exempt` starting with `medição`) is preceded by a smoke of the CLI it uses (one minimal call that must print at least one line, in an earlier task or as the first check of the same task), and its measurement command prints one line per record, with no header, so that zero records show up as zero lines.``
- `agents/plan-author.md` (`## Fixed rules`, perto de `:53`) e `agents/spec-author.md` (`## Fixed rules`, perto de `:50`): a frase de `implementer.md:29`, ``Write scripts and helper files with the Write tool (or Edit), never with a heredoc or `echo >` in Bash.``

Os testes cobrem: a frase de nomes na seção Report do `implementer.md`; a do smoke nas Fixed rules do `plan-author.md` (AC7); a dos scripts nas Fixed rules dos dois autores. Não mudar o frontmatter nem a linha do passo 4 do `plan-author.md` (lida por `skills/plan-writer/adoption-text.test.mjs`). Testes globais que leem esses arquivos estão nos checks.

### Tarefa 2: verify-run confere o reviews.md e cancela os timers

AC3 (metade do script), em `skills/roadmap-release/scripts/verify-run.test.mjs` primeiro, com o `repo()` de `:25-35` e o `checkPayload` de `:36-41`: entrega mesclada sem `docs/plans/<slug>-<id>/reviews.md` no alvo acusa a divergência; com o arquivo commitado não acusa; entrega não mesclada cujo branch `prefix + id` não existe não acusa (C3); entrega não mesclada com branch existente sem o arquivo acusa; payload sem `slug` dá a mesma saída de hoje.

Implementar em `verify-run.mjs`: em `measureTruth` (`:207-238`), só com `slug` presente, para cada item de `p.reported` o ref é `p.target` quando `merged` e `p.prefix + id` nos outros casos; ref que passa por `safeRef` e por `git rev-parse --verify -q`, mas falha em `git cat-file -e <ref>:docs/plans/<slug>-<id>/reviews.md`, entra em `truth.reviewsMissing` com id, caminho e ref. Sem `slug`, o objeto `truth` não ganha o campo. `truthDivergences` (`:43-58`) acrescenta por item `<id>: the review log <caminho> cited by the report is not on <ref>`. O caminho repete `artifactPaths` (`roadmap-release.js:1155-1158`). Atualizar o comentário do payload do `check` (`verify-run.mjs:18-20`).

AC6: teste novo no mesmo arquivo conta as entradas `Timeout` de `process.getActiveResourcesInfo()`, espera pelo ajudante `within` uma promessa que resolve na hora e confere que a contagem não cresceu; cobrir também a rejeição por prazo com a mensagem dada. Depois criar o ajudante local `within`, que chama `clearTimeout` quando a promessa resolve ou rejeita, e usá-lo nas esperas de porta (`:771` e `:811`) e no `Promise.race` de `:942`, com as mesmas mensagens e o prazo de 10 s. `waitGone` (`:647-668`) não muda. As esperas de `:771` e `:811` estão em testes só de Windows, pulados no container: conferir por leitura que os nomes e argumentos estão certos (R3).

### Tarefa 3: Violações agrupadas, CHECKERS e medição vazia no .js

Testes primeiro em `workflow/flow.test.mjs`, com `exec` de `fixtures/flow-exec.mjs`, `withPlan` e `tk` (`flow.test.mjs:1105-1109`):

- AC1: T1 devolve `DONE_WITH_CONCERNS` com `concerns` `name: a.mjs -> b.mjs`, T2 devolve `BLOCKED` com `name: x -> y`; o `error` traz as duas violações antes de `task 2 BLOCKED`. Sem concern de nome, o `error` começa por `task <n> BLOCKED` (C1).
- AC4: entrega que para em tarefa `BLOCKED` gera o prompt `report` cujo JSON de `result.checker` contém a entrega com o checker da leitura de volta da fixture (`flow-exec.mjs`, `makeRecordMock().read`), não `{}`.
- AC2: tarefa com `testFirst: { exempt: 'medição: ...' }` e check cujo `output` é uma linha de captura com `lines: 0` falha com `task <n>: measurement with zero lines` e `failKind` `conteudo`; a mesma com `lines: 3` segue; tarefa não isenta com `lines: 0` segue; tarefa de medição com check sem linha de captura segue (C2).

Implementar em `roadmap-release.js`:

- `BLOCKED` de tarefa (`:3092`): a mensagem passa a começar pelos itens de `out.concerns` que casam `/: name:/`, cada um seguido de `; `; o resto fica igual.
- `recordStatus` (`:2242`): depois do `readBack`, quando `read` existe, `CHECKERS[E]` recebe `parseCli(read.brief)?.result?.checker` (`parseCli` em `:1061`), mantendo o valor anterior quando não há checker. O estágio de docs (`:2460-2461`) não muda. Parada sem nenhum registro segue sem a entrega (C4).
- Depois do bloco do `testFirstGap` (`:3102-3111`) e antes das revisões: tarefa interna cujo `testFirst.exempt` começa por `medição`, com algum check do implementador cuja `captureLine` (`:668`) tem `lines === 0`, devolve `fail('conteudo', ...)` com a mensagem acima.

### Tarefa 4: reviews.md no check e falha do log como ação de operador

Testes primeiro em `workflow/flow.test.mjs`:

- AC3 (metade do workflow): o payload do comando `verify-run.mjs" check` no prompt `report` (decodificar com `decodeURIComponent`) traz `slug` igual ao `roadmapSlug` da descoberta (`x` na fixture) e `prefix` `feat/`.
- AC8: com o agente `review-log` nulo (padrão de `flow.test.mjs:364-367`), `operatorActions` traz ação `docs` da entrega com `review log not written`, `doNow` citando o branch, e o concern de hoje continua; a linha `docs` de `references/operator.md` cita o log de revisão não gravado.

Implementar:

- `roadmap-release.js:3468`: o payload do `check` ganha `slug: disc.roadmapSlug` e `prefix: PREFIX`.
- `persistReviews` (`roadmap-release.js:2298`): com `w == null`, além do concern, `op('docs', E, 'review log not written', 'Write it on <branch>', null)`, com o branch `br` (`op` em `:1639`).
- `references/operator.md:33`: a linha `docs` passa a ``Docs or roadmap are inconsistent after a merge, or the review log of a deliverable was not written. | Fix the record and run the roadmap checker on the target; for the review log, write it on the deliverable branch.``

### Tarefa 5: notes em array recusado, lacuna agy e gate do card

Teste primeiro em `workflow/flow.test.mjs`, junto de `:4358-4363`: `notes: { E1: ['a', 'b'] }` devolve `status: 'error'` com `a list` e `E1` na mensagem e nenhuma chamada de agente (AC5); array cujos itens têm o texto do modelo entre `< >` é recusado pela mesma mensagem (C5).

Implementar em `roadmap-release.js:1655-1656`: o filtro de `unfilledNotes` passa a pegar também `Array.isArray(A.notes[k])`, e a mensagem passa a `notes still hold the template text or a list instead of one text, without the owner's answer: <ids>`. O prefixo não muda (`flow.test.mjs:4362`, `roadmap-release-agy-contract.test.mjs:55`).

Teto: se a peça não couber em 283.214, primeiro compactar as linhas deste card sem mudar comportamento nem tocar no que já existia. Se ainda não couber, seguir a R4 deste plano. Registrar no relato o tamanho final e a sobra (283.214 menos o medido), que vai para a reserva da DEC-041 e serve primeiro o E99.

`plugins/productivity-tools/README.md`, fim de `Open gaps` (depois de `:104`), item novo literal: ``in agy, `notes` given as a list still pass, the task `BLOCKED` does not group the name violations, a measurement with zero lines does not fail, the roadmap checker result reaches the report only after the docs stage, a review log that was not written stays only a concern, and the `check` of `verify-run.mjs` does not verify the cited `reviews.md` because `roadmap-release-agy.py` passes no `slug` (E91); this half of the pair was not ported (DEC-004).``

Fechar com o gate do card: G10 (suíte inteira), G2 e G5, nos checks. Não rodar o CLI agy; `tools/measure` não muda.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E91",
  "title": "Paradas e verificações relatam o que houve",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-8-0/",
  "constraints": [
    "Trabalhar só no worktree da entrega; testes por node tools/gate/linux-run.mjs seguido do arquivo ou glob entre aspas (DEC-037, DEC-038).",
    "roadmap-release.js com no máximo 283.214 caracteres LF (teto de 500 sobre 282.714, DEC-041, DEC-044); ordem de corte na R7 da spec; acima de 600 de crescimento volta ao delegado.",
    "Nada existente sai do roadmap-release.js nem comentários são encurtados (DEC-023, DEC-041); o R_NOCOMMIT não muda.",
    "Não mudar lib embutida, check-roadmap.mjs, tools/measure nem roadmap-release-agy.py; não bumpar versão no branch.",
    "Não editar a pasta do roadmap.",
    "Mensagens de commit sem a linha Claude-Session.",
    "Repositório público: nenhum caminho de perfil de usuário nem nome de outro projeto; não rodar o CLI agy; nada pago."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "Regras novas nos arquivos de agente",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/agents/implementer.md",
          "plugins/productivity-tools/agents/plan-author.md",
          "plugins/productivity-tools/agents/spec-author.md"
        ],
        "test": [
          "plugins/productivity-tools/scripts/agent-contracts.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "implementer.md: linha de concerns 'name: <given> -> <found>', primeiro em concerns"
      ],
      "consumes": [],
      "covers": [
        "AC7"
      ],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": {
        "ambiguity": 0,
        "reasoning": 0,
        "blast": 1,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/scripts/agent-contracts.test.mjs\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/scripts/independence.test.mjs\" \"plugins/productivity-tools/scripts/agy-bridge.test.mjs\" \"plugins/productivity-tools/skills/plan-writer/adoption-text.test.mjs\" \"plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator-agy-flow-package.test.mjs\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 2,
      "title": "verify-run confere o reviews.md e cancela os timers",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/scripts/verify-run.mjs"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/scripts/verify-run.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "verify-run check payload: slug?, prefix? -> truth.reviewsMissing e uma divergência por reviews.md ausente",
        "within(promise, ms, message) -> Promise (ajudante local do teste)"
      ],
      "consumes": [],
      "covers": [
        "AC3",
        "AC6",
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
          "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/skills/roadmap-release/scripts/verify-run.test.mjs\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/scripts/copy-budget.test.mjs\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node --check plugins/productivity-tools/skills/roadmap-release/scripts/verify-run.test.mjs",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 3,
      "title": "Violações agrupadas, CHECKERS e medição vazia no .js",
      "deps": [
        1
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs"
        ]
      },
      "writes": [],
      "produces": [],
      "consumes": [
        {
          "task": 1,
          "sig": "implementer.md: linha de concerns 'name: <given> -> <found>', primeiro em concerns"
        }
      ],
      "covers": [
        "AC1",
        "AC2",
        "AC4",
        "C1",
        "C2",
        "C4"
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
          "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs\" \"plugins/productivity-tools/skills/roadmap-release/workflow/discovery-slices.test.mjs\" \"plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node -e \"const n=require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js','utf8').split(String.fromCharCode(13)).join('').length;console.log(n);process.exit(n>283214?1:0)\"",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 4,
      "title": "reviews.md no check e falha do log como ação de operador",
      "deps": [
        2,
        3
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
      "produces": [],
      "consumes": [
        {
          "task": 2,
          "sig": "verify-run check payload: slug?, prefix? -> truth.reviewsMissing e uma divergência por reviews.md ausente"
        }
      ],
      "covers": [
        "AC3",
        "AC8"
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
          "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs\" \"plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs\" \"plugins/productivity-tools/skills/roadmap-release/workflow/discovery-slices.test.mjs\" \"plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node -e \"const n=require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js','utf8').split(String.fromCharCode(13)).join('').length;console.log(n);process.exit(n>283214?1:0)\"",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 5,
      "title": "notes em array recusado, lacuna agy e gate do card",
      "deps": [
        4
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js",
          "plugins/productivity-tools/README.md"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs"
        ]
      },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": [
        "AC5",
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
          "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node -e \"const n=require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js','utf8').split(String.fromCharCode(13)).join('').length;console.log(n);process.exit(n>283214?1:0)\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node tools/gate/linux-run.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js",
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
      "command": "node --test plugins/productivity-tools/skills/roadmap-release/scripts/verify-run.test.mjs",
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
    },
    {
      "ac": "AC6",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/roadmap-release/scripts/verify-run.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC7",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/scripts/agent-contracts.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC8",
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
      "question": "Como agrupar as sete peças em no máximo cinco tarefas?",
      "decision": "Arquivos de agente numa tarefa, verify-run (conferência e timers) noutra, e três fatias em série do roadmap-release.js: peças 1 e 2 com AC4; peças 3 e 4 com operator.md; peça 5 com o README e o gate do card.",
      "basis": "Instrução do dono de juntar o que toca os mesmos arquivos e a R7 da spec, que põe notes em array por último no .js.",
      "alternative": "Uma tarefa por peça, sete no total.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Onde o implementador põe as linhas de nome dentro de concerns?",
      "decision": "Primeiro em concerns, cada uma em sua linha; a frase do implementer.md diz isso.",
      "basis": "O workflow grava o concern como 'T<n>: <texto>' (roadmap-release.js:3089) e o filtro /: name:/ da spec só casa a linha de nome que vem logo depois do prefixo.",
      "alternative": "Filtrar no .js linha a linha, com custo maior no teto.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Como verificar as esperas alteradas em testes só de Windows se os testes rodam no container Linux?",
      "decision": "Nas tarefas, o container mais node --check no host e leitura das duas esperas; a execução delas fica com o G1 no Windows no fim da fase.",
      "basis": "A instrução do dono e a DEC-038 põem os testes das tarefas no container; a DEC-037 mantém o G1 no Windows no fim de cada fase.",
      "alternative": "Rodar verify-run.test.mjs também no host Windows na tarefa 2.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "O que a tarefa 5 faz se a peça 5 não couber no teto mesmo depois de compactar?",
      "decision": "Aplica o corte da R7: não muda o .js nem deixa o teste do AC5, grava o item do README, e devolve BLOCKED com os tamanhos medidos e a citação da R7 para o delegado registrar o AC5 como cortado. A estimativa indica que cabe.",
      "basis": "A DEC-041 manda cortar notes em array primeiro; uma tarefa test-first sem o par vermelho e verde não fecha como concluída, e o corte deixa um critério aberto que precisa de registro.",
      "alternative": "Fechar a tarefa como concluída sem o AC5.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
