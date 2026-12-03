# Plano E89 -- Comandos dos agentes com cwd e briefing sem falso BASELINE

Spec: `docs/plans/pos-2-8-0-E89/spec.md`. Todo o trabalho acontece no worktree da branch `e89-cwd`. Os testes das tarefas rodam no container Linux por `node tools/gate/linux-run.mjs` seguido do arquivo entre aspas (DEC-037, DEC-038). A foto que o script monta inclui o que ainda não foi commitado (`tools/gate/linux-run.mjs:48`). Mensagens de commit sem a linha `Claude-Session`.

Caminhos curtos usados abaixo, todos sob `plugins/productivity-tools/`:

- `JS` = `skills/roadmap-release/workflow/roadmap-release.js`
- `PT` = `skills/roadmap-release/workflow/prompts.test.mjs`
- `AGY` = `skills/roadmap-release/workflow/roadmap-release-agy-run.test.mjs`
- `IMPL` = `agents/implementer.md`

## Orçamento do roadmap-release.js

Base: 281.713 caracteres LF. Teto do card: 282.063 (DEC-041, 350 de crescimento). Previsto por peça: briefing cerca de -10, helper `capOf` cerca de 130, task-fix cerca de 45, final-fix cerca de 35, gates-fix cerca de 45. As Tarefas 1 e 2 medem o arquivo em LF (o comando está nos `checks` e imprime o tamanho) e anotam o número e o crescimento. Não tirar nem encurtar o que já existe, não dividir o arquivo, não usar a reserva da DEC-041 e não subir a trava de 284.500.

Ordem de corte (R7 da spec), aplicada na Tarefa 2 se a medida passar de 282.063: primeiro sai a linha `CAPTURE:` do gates-fix, com o teste dele; depois encurta-se o nonce do helper. Task-fix, briefing e final-fix ficam.

## Tarefas

### Tarefa 1: O briefing chama o BASE do alvo pelo nome certo

1. Em `PT`, escrever o teste novo: `P.briefing(ctx)`, `P.buildImplPrompt(ctx, task)` e `P.buildTaskReviewPrompt(ctx, task, 'spec', impl)` (`prompts.test.mjs:10-17`) não contêm `BASELINE` e contêm `BASE OF THE TARGET`; o prompt de implementação contém `in the BASE of the target`. Trocar em `prompts.test.mjs:471` o texto procurado por `GATES AT THE BASE OF THE TARGET`. Exigir também que `IMPL` fale dos resultados de gate do alvo no briefing.
2. Em `AGY`, trocar a expressão de `roadmap-release-agy-run.test.mjs:62` para o rótulo novo: o prompt conferido ali é o de implementação, que o agy monta com o `buildImplPrompt` do `JS` (`roadmap-release-agy.py:1598`, `roadmap-release.js:646`). O `.py` não muda.
3. Ver falhar.
4. No `JS`: em `roadmap-release.js:628` o rótulo passa a `GATES AT THE BASE OF THE TARGET (a failure is pre-existing only if it is listed here): `; em `:651`, `in the BASELINE` passa a `in the BASE of the target`. Nada mais muda em `buildImplPrompt`; `ctx.baseline` e o comentário de `:626` ficam.
5. `IMPL:30`: a segunda frase passa a `A failure is pre-existing only if the target's gate results in the briefing list it or the plan names it as expected.`
6. Ver passar os dois arquivos de teste, medir o `JS` e commitar.

### Tarefa 2: As correções na worktree do entregável levam CAPTURE com --cwd

1. Em `PT`, com `exec` e `card` (`prompts.test.mjs:7`, `fixtures/flow-exec.mjs:231`) e uma opção `over` que falha uma única vez:
   - revisão `E1:t1:spec1` com um achado critical e `E1:t1:spec-fix1` com `{ status: 'DONE', summary: 'f', checks: [] }` (forma de `flow.test.mjs:1136`): o prompt de `E1:t1:spec-fix1` contém a linha `CAPTURE:` com `run --nonce <RUN_TAG>:E1:t1-spec1:<k> --task E1-T1 --cwd /wt/E1 --brief -- <command>`, e o nonce não começa pelo prefixo `:E1:T1:` (C2);
   - revisão `E1:final-1-r1` com um achado uma vez: o prompt de `E1:final-fix1` leva a linha com `:E1:final1:<k>`, `--task E1-final` e `--cwd /wt/E1`;
   - gates vermelhos uma vez (forma de `flow.test.mjs:347-357`): o prompt de `E1:gates-fix1` leva a linha com `:E1:gates1:<k>`, `--task E1-gates` e `--cwd /wt/E1`;
   - guarda no fonte do `JS`: o helper usa `--cwd ${shq(wt)}` (C1) e o nonce do gates-fix leva o `tag` (C3);
   - a seção `## CAPTURE` de `IMPL` diz que a linha vale também no modo de correção.
2. Ver falhar.
3. No `JS`: helper `capOf(n, task) -> string` logo depois de `const CAP` (`roadmap-release.js:2630`), que devolve `\nCAPTURE: ${CAP} run --nonce ${RUN_TAG}:${E}:${n}:<k> --task ${task} --cwd ${shq(wt)} --brief -- <command>`. Uso, antes de `${fmt(iss)}` ou no fim do texto do prompt:
   - task-fix (`:3114-3117`): `capOf(`t${t.n}-${kind}${k}`, `${E}-T${t.n}`)`;
   - final-fix (`:3186-3188`): `capOf(`final${k}`, `${E}-final`)`;
   - gates-fix (`:3270-3276`): `capOf(`${tag}gates${k + 1}`, `${E}-gates`)`.
4. `buildImplPrompt`, merge-fix, resume-merge-fix e delta-fix não mudam. As contagens de `prompts.test.mjs:362-379` continuam valendo.
5. Em `IMPL`, na seção `## CAPTURE` (`implementer.md:41-50`), linha nova: `The CAPTURE: line also applies in fix mode: run every verification of the fix through it.` (com `CAPTURE:` entre crases, como nas outras linhas). Os trechos conferidos por `scripts/agent-contracts.test.mjs:27-46` ficam.
6. Medir o `JS`; se passar de 282.063, aplicar a ordem de corte.
7. Em `plugins/productivity-tools/README.md`, item novo no fim de "Open gaps" (depois de `README.md:102`): no agy, o briefing próprio do `.py` (`roadmap-release-agy.py:1076`) ainda chama o BASE do alvo de `CURRENT BASELINE OF THE TARGET` (os prompts que o agy monta com funções do `JS` já levam o rótulo novo), e os prompts de task-fix, final-fix e gates-fix não levam `--cwd` nem pedem a linha JSON de `exit` e `sha256` (E89); essa metade do par não foi portada (DEC-004). Se o gates-fix sair pela ordem de corte, o texto não muda para o agy; anotar o corte no relato da tarefa.
8. Ver passar, rodar G10, G2 e G5, medir o `JS` uma última vez e commitar. Sem bump de versão (DEC-042).

### Tarefa 3: Reprodução do PT-041 sem chamada paga

Tarefa sem código entregue: roda as duas provas grátis de R5 e escreve o resultado com as medidas em `docs/reports/2026-12-03-e89-reproducao-pt-041.md`. Nenhum workflow pago, lote pago nem chamada de modelo só para reproduzir. A DEC não é escrita aqui: o orquestrador a registra depois pelo delegado (opus) e pelo roadmap-tracker.

1. Prova (a): escrever com a ferramenta Write um teste temporário `tools/pt041-probe.test.mjs`, que não é commitado. Ele:
   - carrega `recordCmd` por `loadPure` (`skills/roadmap-release/workflow/load-pure.mjs:9`, `roadmap-release.js:1164-1170`);
   - grava numa pasta temporária um script que devolve os argumentos recebidos, e passa o caminho dele (com `/`) como `RR`;
   - monta um payload sem `prep` que deixa o comando com exatamente 6000 caracteres (`CMD_CAP`, `roadmap-release.js:1162`), com no conteúdo aspas simples e duplas, `$`, crase, barra invertida, `%`, `&`, `;` e quebra de linha, para passar por `qJson` (`:1163`);
   - roda o comando como `bash -c`, uma vez puro e uma vez com um prefixo inócuo de cerca de 500 caracteres que imita o invólucro (`:1161`), usando o bash de `PT041_BASH` ou `bash`;
   - afirma o tamanho de cada comando, exit 0 e que cada argumento chegou idêntico (comprimento e sha256 do payload).
2. Rodar no Git Bash com `node --test tools/pt041-probe.test.mjs`, com `PT041_BASH` apontando para o `bash.exe` do Git (nunca o do WSL), e no container com `node tools/gate/linux-run.mjs "tools/pt041-probe.test.mjs"`. Apagar o teste temporário.
3. Prova (b): listar com `git ls-files` os `run.json` e `reviews.md` sob `docs/plans/pos-2-8-0-E77` a `E88` e procurar neles novas tentativas por digest ou `bad copy` de um comando `run-record` `approve`. Na escrita deste plano, essas pastas só tinham `spec.md` e `plan.md` commitados: com 0 arquivos, o relatório diz que a prova (b) não teve material e que isso não é evidência de ausência da falha.
4. Escrever o relatório, em pt-BR, com: uma linha `Resultado: não reproduzido` ou `Resultado: reproduzido`; os comandos rodados e o exit de cada um; as medidas (tamanhos dos comandos, comprimento do payload, onde rodou); o número de arquivos procurados em (b) e o que foi achado; o limite da reprodução (a cópia do comando por um modelo no script-runner não é exercida sem chamada paga). Sem caminho de perfil de usuário no texto.
5. Se qualquer prova mostrar a falha, parar aí (R6 da spec): nenhum código de payload em arquivo; o relatório leva a medida e o custo estimado em caracteres do `JS` e em chamadas contadas, e a decisão volta ao delegado. O AC5 só ganha código e teste nesse caminho, por decisão nova.
6. Commitar só o relatório.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E89",
  "title": "Comandos dos agentes com cwd e briefing sem falso BASELINE",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-8-0/",
  "constraints": [
    "Trabalhar somente no worktree da branch e89-cwd.",
    "Testes das tarefas pelo container Linux: node tools/gate/linux-run.mjs seguido do arquivo ou glob entre aspas (DEC-037, DEC-038). Gate do card: G10, G2 e G5.",
    "roadmap-release.js com no máximo 282063 caracteres LF (DEC-041, 350 sobre 281713); ordem de corte da R7 da spec; sem usar a reserva, sem tirar nem encurtar o que existe e sem subir a trava de 284500.",
    "roadmap-release-agy.py não muda (DEC-004); coordinator.js e as libs embutidas nele não mudam (DEC-042); nenhuma chamada contada de agente nova (DEC-039).",
    "Nada pago: nenhum workflow, lote ou chamada de modelo só para reproduzir o PT-041; não rodar o CLI agy.",
    "Repositório público: nenhum caminho de perfil de usuário nem nome de outro projeto nos arquivos.",
    "Mensagens de commit sem a linha Claude-Session. Sem push e sem bump de versão (DEC-042)."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "O briefing chama o BASE do alvo pelo nome certo",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js",
          "plugins/productivity-tools/agents/implementer.md"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy-run.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "briefing(ctx) -> string com o rótulo GATES AT THE BASE OF THE TARGET"
      ],
      "consumes": [],
      "covers": [
        "AC2"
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
          "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy-run.test.mjs\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node -e \"const n=require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js','utf8').replace(/\\r\\n/g,'\\n').length;console.log(n);process.exit(n<=282063?0:1)\"",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 2,
      "title": "As correções na worktree do entregável levam CAPTURE com --cwd",
      "deps": [
        1
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js",
          "plugins/productivity-tools/agents/implementer.md",
          "plugins/productivity-tools/README.md"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/discovery-slices.test.mjs",
          "plugins/productivity-tools/scripts/agent-contracts.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "capOf(n, task) -> linha CAPTURE dos prompts de correção"
      ],
      "consumes": [],
      "covers": [
        "AC1",
        "AC4",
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
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs\"",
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
        },
        {
          "cmd": "node -e \"const n=require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js','utf8').replace(/\\r\\n/g,'\\n').length;console.log(n);process.exit(n<=282063?0:1)\"",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 3,
      "title": "Reprodução do PT-041 sem chamada paga",
      "deps": [],
      "files": {
        "create": [
          "docs/reports/2026-12-03-e89-reproducao-pt-041.md"
        ],
        "modify": [],
        "test": []
      },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": [
        "AC3",
        "AC5"
      ],
      "testFirst": {
        "exempt": "tarefa sem código: roda duas provas grátis e registra as medidas num relatório; não há comportamento novo para um teste vermelho antes do verde"
      },
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": {
        "ambiguity": 1,
        "reasoning": 1,
        "blast": 0,
        "verifiability": 1
      },
      "checks": [
        {
          "cmd": "node -e \"const t=require('fs').readFileSync('docs/reports/2026-12-03-e89-reproducao-pt-041.md','utf8');process.exit(/^Resultado: .*reproduzido/m.test(t)?0:1)\"",
          "expect": "exit 0"
        },
        {
          "cmd": "git status --porcelain -- tools",
          "expect": "saída vazia: o teste temporário foi apagado"
        }
      ]
    }
  ],
  "evidence": [
    {
      "ac": "AC1",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs",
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
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC5",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Como dividir o trabalho em poucas tarefas?",
      "decision": "Três tarefas: o rótulo do BASE; as linhas CAPTURE com a lacuna agy e o gate do card; a reprodução do PT-041.",
      "basis": "As duas mudanças de código mexem nos mesmos arquivos e rodam em sequência, com o JS medido depois de cada uma; a reprodução não depende delas.",
      "alternative": "Uma única tarefa de código, ou uma tarefa por prompt de correção.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "O que fazer com roadmap-release-agy-run.test.mjs:62, que a spec dá como inalterado?",
      "decision": "A Tarefa 1 atualiza a expressão da linha 62 para o rótulo novo; roadmap-release-agy.py não muda, e o item da lacuna agy diz que só o briefing próprio do .py guarda o rótulo antigo.",
      "basis": "O prompt conferido na linha 62 é o do implementer, que o agy monta avaliando buildImplPrompt do .js (roadmap-release-agy.py:1598), e buildImplPrompt abre com briefing() (roadmap-release.js:646): com o rótulo novo a expressão antiga falha no G10. A premissa da spec sobre essa linha está errada; a DEC-004 segue respeitada.",
      "alternative": "Manter o teste como está, o que deixa o G10 vermelho, ou manter o rótulo antigo, o que deixa o AC2 aberto.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Como rodar o bash -c da prova (a) no container, se o linux-run só roda node --test?",
      "decision": "Um teste temporário tools/pt041-probe.test.mjs, não commitado, roda no Git Bash por node --test e no container pelo linux-run; as medidas ficam em asserts, porque o relator do gate só imprime falhas e totais.",
      "basis": "A foto do linux-run inclui arquivos não commitados (tools/gate/linux-run.mjs:48) e o script só executa node --test (tools/gate/linux-run.mjs:193-198).",
      "alternative": "Entrar no container por docker exec fora do gate, ou commitar a sonda como teste permanente.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "E se a prova (b) não tiver arquivo algum para procurar?",
      "decision": "O relatório registra a contagem de arquivos (0 na escrita do plano) e diz que a prova (b) não teve material; o resultado se apoia na prova (a) e o delegado decide com essa ressalva. A busca não é ampliada para outras entregas.",
      "basis": "git ls-files não mostra run.json nem reviews.md sob docs/plans/pos-2-8-0-E77 a E88; R5 da spec delimita onde procurar.",
      "alternative": "Procurar nos registros de roadmaps anteriores, fora do que R5 pede.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Que evidência tem o AC5 se a reprodução não reproduzir a falha?",
      "decision": "A linha de evidência mantém a marca de teste da spec com o comando de prompts.test.mjs; o plano não escreve teste nem código do AC5, e a DEC do AC3 descarta o REQ-030. Se reproduzir, a tarefa para e volta ao delegado.",
      "basis": "A spec (critério 5 e R6) só prevê o teste no caminho reproduzido; a marca da evidência segue a da spec.",
      "alternative": "Marcar o AC5 como human ou escrever de antemão o payload em arquivo.",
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
      "what": "DEC de descarte do REQ-030 (ou de seguir com o payload em arquivo) a partir de docs/reports/2026-12-03-e89-reproducao-pt-041.md, decidida pelo delegado (opus) e registrada pelo roadmap-tracker em decisions.md do roadmap.",
      "why": "O critério 3 é verificado por pessoa (delegado opus) e a DEC-010 faz do resultado da reprodução uma decisão.",
      "blocking": false,
      "workaround": "As peças do briefing e das linhas CAPTURE seguem sem essa DEC."
    }
  ]
}
```
