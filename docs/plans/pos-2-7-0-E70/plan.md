# Plano E70 -- Correção do plano atualiza os testes removidos declarados

**Roadmap:** docs/plans/roadmap-pos-2-7-0/

Spec: `docs/plans/pos-2-7-0-E70/spec.md`. Worktree: `D:/projects/claude-play-wt/E70`, branch `e/pos-2.7.0-E70`. Base do entregável: `673583b`.

Duas tarefas em série, cada uma com revisão e commit próprios. A T1 muda uma linha do `roadmap-release.js` com os testes do `flow.test.mjs` escritos antes (DEC-021). A T2 acrescenta os testes do caminho agy, sem mudar o `roadmap-release-agy.py`.

## Regras para as duas tarefas

- Nenhum teste ou assert existente é removido ou enfraquecido; os arquivos de teste só ganham linhas.
- Caminhos abaixo relativos à raiz do worktree. `W` = `plugins/productivity-tools/skills/roadmap-release/workflow`.
- Rodar os checks no Git Bash, a partir da raiz do worktree. Não rodar a suíte completa, não executar o CLI `agy` nem o Antigravity, não encerrar processo alheio, nada pago.
- No Windows, nada de heredoc para conteúdo com barra invertida; editar arquivos só com a ferramenta de edição.
- Os testes agy precisam do Python 3.12 no PATH (`/c/Users/odeci/.pyenv/pyenv-win/versions/3.12.10`); teste pulado por falta de Python não conta como verde.

## Tarefas

### Tarefa 1: Recarregar planLoad na correção do plano (js)

Arquivos: `W/roadmap-release.js` e `W/flow.test.mjs`.

Passo 1, testes antes do código. No `flow.test.mjs`, depois do último teste do bloco E36 (`E36 R12: ...`) e antes do bloco `E39 DEC-056`, acrescentar quatro testes com o harness `exec`, reaproveitando `RM_ENT`, `removedOver`, `rmCalls`, `specWith`, `both`, `OLD_DEFAULT_PLAN` e `B1`. Todos reprovam `E1:plan-review1` (um achado `critical` / `defeito`, `headSha: 'a1'`, `clean: true`, `commitsInRange: 2`, `measuredPlanBlob: B1`) e deixam `E1:plan-review2` na resposta padrão do harness. A resposta de `E1:plan-fix1` é o plano antigo, com ou sem `removedTests`; o harness a guarda e a carga seguinte a devolve.

- `E70 AC1 clause added: ...`: autor sem entradas, correção com `removedTests: RM_ENT`. Afirma `merged: true`; `E1:plan-review1` sem `removedTests declared`; o prompt de `E1:plan-review2` e o de cada chamada `E1:final-*` (ao menos uma) contêm `removedTests declared (` seguido do JSON de `RM_ENT`.
- `E70 AC2 clause removed: ...`: `E1:plan` responde o plano com `removedTests: RM_ENT`, a correção responde o plano sem `removedTests`. Afirma `merged: true`; `E1:plan-review1` com a cláusula; `E1:plan-review2` e cada `E1:final-*` sem `removedTests declared`.
- `E70 AC3 floor added: ...`: autor sem entradas, correção com `RM_ENT`, portões com `removedOver()` (só o total cai). Afirma `merged: true`, o rótulo `E1:removed-unit`, nenhum rótulo com `gates-fix` e um aviso que contém `removed tests: only the total fell: unit: baseline 10, branch 8, verified 2`.
- `E70 C3 clause order: ...`: spec com uma entrada própria (distinta de `RM_ENT`) via `specWith`, correção do plano com `RM_ENT`. Afirma que a cláusula de `E1:plan-review2` e das finais lista a entrada da spec seguida da do plano corrigido.

Passo 2, ver falhar. Rodar `node --test --test-name-pattern "E70 " W/flow.test.mjs` sobre o `.js` sem mudança: os quatro testes falham, cada um pelo motivo esperado (cláusula antiga ou ausente; no AC3, a parada que manda declarar em `removedTests`). Guardar a saída vermelha no relatório da tarefa. Falha por erro do próprio teste não vale como vermelho.

Passo 3, a correção. No callback de correção do `reviewLoop('plan', ...)`, acrescentar a linha `planLoad = again` depois do retorno de `!again.ok` e antes de `plan = planFrom(again, again.blob, false)`. Nada mais muda no `.js`: não levar `removedTests` para o objeto `plan`, não mexer em `planFrom`, `planFingerprint`, no texto da cláusula, na ordem spec antes de plano nem na regra do `removedFloor`, e nenhuma chamada de agente nova. Com a recarga falha, `planLoad` fica como estava (C2); correção que não mexe em `removedTests` mantém a mesma lista e a mesma sequência de chamadas (C1). A única mudança de sequência aceita é a do test-extract `removed`, que passa a existir ou deixa de existir conforme a lista corrigida (DEC-005).

Passo 4, ver passar e conferir tamanho. O arquivo tinha 278.543 caracteres LF; o esperado é cerca de +23. O teto é +200 (acima de +240 volta ao delegado) e a trava é 284.500. Anotar no relatório o tamanho antes e depois. Rodar os checks; `flow.test.mjs`, `discovery-slices.test.mjs` e `size.test.mjs` juntos levaram cerca de 2 s na base (566 testes).

Passo 5, commit só dos dois arquivos: `fix(productivity-tools): E70 correção do plano recarrega planLoad`.

Revisão: opus (bloco de dados, `score.blast: 2`).

### Tarefa 2: Testes agy da correção do plano (AC4)

Arquivo: `W/roadmap-release-agy.test.mjs`. O `roadmap-release-agy.py` não muda: `plan_from` já reatribui `self.plan_removed` a cada carga e `plan_fix` o chama com a carga corrigida. Por isso estes testes PASSAM já sobre o código atual: fixam o comportamento e não pedem correção. Não existe passo vermelho no código do worktree; a prova de que conseguem falhar é a mutação do passo 3.

Passo 1. No bloco do E64, depois do teste `E64 AC3 clause absent` e antes do bloco do plano congelado, acrescentar dois `pyTest` com portão real (`makeFloorRepo`, `TAP_CONFIG`, `floorResponses`, `removingPlan`, `plan2Text`, `CLAUSE`, `RETIRED`, `planReviews`, `finalCalls`, `removedRuns`). Em cada um, `plan-review` é uma lista: primeiro reprovado (`ISSUE`) com o `gitBlob` do texto do autor, depois aprovado com o `gitBlob` do texto corrigido; `plan-fix` usa `$effects` para gravar o texto corrigido em `path.join(artDir(repo, 'E1'), 'plan.md')` (o script faz o commit). Nomes começam com `E70 ` e não usam a palavra `static`. Limpar com `rmAll(repo)` em `finally`.

- `E70 AC4 added: ...`: autor `plan2Text()`, correção grava `removingPlan()`. Afirma `merged: true`; duas revisões do plano, a primeira sem a cláusula e a segunda com `CLAUSE` cujo JSON é `[RETIRED]`; as duas revisões finais com a mesma cláusula; exatamente uma execução de `test-extract removed`; o aviso `removed tests: only the total fell: tests: baseline N, branch N-1, verified 1` (queda de 1 conferida pelos números capturados); nenhum papel `gates-fix` nem `merge-fix`.
- `E70 AC4 removed: ...`: autor `removingPlan()`, correção grava `plan2Text()`. Afirma a cláusula na primeira revisão do plano e ausente na segunda e nas duas finais (que rodam antes dos portões: afirmar que são duas, para a ausência não passar vazia); `merged: false`, `failKind: 'conteudo'`, erro igual ao do teste `E64 AC1 floor undeclared` (`only the total fell: tests: ... verified 0 (none)` seguido de `FLOOR_REFUSED`); `removedRuns` vazio; nenhum `gates-fix`; `feat/E1` não integrada em `release/sample`.

Passo 2. Rodar o filtro `E70 ` (2 testes, 2 pass, 0 skipped) e o filtro de regressão `E64 ` (19 pass na base, cerca de 2 min 25 s).

Passo 3, prova por mutação numa cópia temporária. Copiar a pasta `plugins` do worktree para um diretório temporário novo, fora de qualquer repositório. Só na cópia, no `roadmap-release-agy.py`, fazer `plan_from` atribuir `self.plan_removed` apenas na primeira carga do entregável (reproduz no agy o defeito do `.js`). Rodar na cópia o filtro `E70 ` do arquivo de teste copiado: os 2 testes devem falhar, nas asserções da cláusula ou do piso, e não por erro de caminho ou de ambiente. Como controle, desfazer a mutação na cópia e ver os 2 passarem ali. Registrar no relatório da tarefa o trecho mutado e as duas saídas; apagar o diretório temporário. Ao fim, `git status` do worktree não mostra mudança no `.py`.

Passo 4, commit só do arquivo de teste: `test(productivity-tools): E70 testes agy da correção do plano`.

A evidência do AC4 é a suíte agy inteira (7 a 10 min; usar timeout de 600 s ou segundo plano, com o Python 3.12 no PATH).

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E70",
  "title": "Correção do plano atualiza os testes removidos declarados",
  "spec": "spec.md",
  "roadmap": "D:/projects/claude-play-wt/E70/docs/plans/roadmap-pos-2-7-0/",
  "constraints": [
    "Nenhum teste ou assert existente é removido ou enfraquecido.",
    "O roadmap-release.js cresce no máximo 200 caracteres LF sobre 278.543; acima de 240 volta ao delegado; a trava é 284.500.",
    "O roadmap-release-agy.py, o coordinator.js e o braço de medição em tools/measure não mudam.",
    "Não mudar planFrom, planFingerprint, a forma de plan, o texto da cláusula, a ordem spec antes de plano nem a regra do removedFloor; nenhuma chamada de agente nova.",
    "Não editar a pasta do roadmap.",
    "Suíte agy pulada por falta de Python não conta como verde."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "Recarregar planLoad na correção do plano (js)",
      "deps": [],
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
      "produces": [
        "planLoad = again no callback de correção do reviewLoop do plano"
      ],
      "consumes": [],
      "covers": [
        "AC1",
        "AC2",
        "AC3",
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
        "blast": 2,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node --test --test-name-pattern \"E70 \" plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
          "expect": "exit 0, pass 4 ou mais, fail 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/discovery-slices.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs",
          "expect": "exit 0, fail 0, skipped 0"
        },
        {
          "cmd": "node -e \"const n=require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js','utf8').split(String.fromCharCode(13)).join('').length;console.log(n,n-278543);process.exit(n-278543<=200&&n<=284500?0:1)\"",
          "expect": "exit 0, imprime o tamanho LF e o crescimento"
        },
        {
          "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools",
          "expect": "exit 0, 0 FAIL"
        },
        {
          "cmd": "git diff --numstat 673583b -- plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
          "expect": "exit 0, segunda coluna (linhas removidas) igual a 0"
        }
      ]
    },
    {
      "n": 2,
      "title": "Testes agy da correção do plano (AC4)",
      "deps": [
        1
      ],
      "files": {
        "create": [],
        "modify": [],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs"
        ]
      },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": [
        "AC4"
      ],
      "testFirst": {
        "exempt": "os testes fixam comportamento que o roadmap-release-agy.py já tem desde o E64 e passam sobre o código atual; a capacidade de falhar é provada por mutação numa cópia temporária"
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
          "cmd": "PATH=\"/c/Users/odeci/.pyenv/pyenv-win/versions/3.12.10:$PATH\" node --test --test-name-pattern \"E70 \" plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs",
          "expect": "exit 0, pass 2 ou mais, fail 0, skipped 0"
        },
        {
          "cmd": "PATH=\"/c/Users/odeci/.pyenv/pyenv-win/versions/3.12.10:$PATH\" node --test --test-name-pattern \"E64 \" plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs",
          "expect": "exit 0, pass 19 ou mais, fail 0, skipped 0"
        },
        {
          "cmd": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools",
          "expect": "exit 0, 0 FAIL"
        },
        {
          "cmd": "git diff --numstat 673583b -- plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.py",
          "expect": "exit 0, uma linha só (o arquivo de teste), com 0 linhas removidas; o .py não aparece"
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
      "command": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Como dividir o trabalho em tarefas?",
      "decision": "Duas tarefas em série: a T1 com a linha no roadmap-release.js e os testes no flow.test.mjs, test-first; a T2 só com os testes agy do AC4, dependente da T1.",
      "basis": "A T1 é a única que muda código de produção; a T2 mexe em outro arquivo, passa sobre o código atual e tem verificação própria; o orquestrador roda as tarefas em série, cada uma com revisão.",
      "alternative": "Uma tarefa única com a correção e os dois arquivos de teste.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Como fazer a revisão do .js sair em opus, como pede a definição de pronto do card?",
      "decision": "A T1 declara score.blast 2, que leva a revisão da tarefa a opus.",
      "basis": "Definição de pronto do card E70 (revisão em opus); a regra do roadmap-release reserva reviewTier opus ao raio de impacto 2, e a lista de removedTests alimenta o piso dos portões que decide o merge.",
      "alternative": "Manter blast menor e pedir a revisão opus por fora do bloco de dados.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "O caso de borda C3 (spec e plano corrigido com entradas) ganha teste próprio?",
      "decision": "Sim: um quarto teste E70 no flow.test.mjs afirma a ordem spec seguida do plano corrigido.",
      "basis": "C3 está no bloco de dados da spec e nenhum teste atual passa por uma correção do plano com entradas dos dois lados; o teste fica vermelho sobre o código atual.",
      "alternative": "Confiar no teste E64 de ordem do agy e na leitura do declared() do js.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Como provar que os testes agy, já verdes, conseguem falhar?",
      "decision": "Mutação numa cópia temporária da pasta plugins: plan_from passa a atribuir plan_removed só na primeira carga; os 2 testes E70 falham ali e passam depois de desfeita a mutação; nada da cópia é commitado.",
      "basis": "A mutação reproduz no agy o defeito que o card corrige no js, e a cópia deixa o roadmap-release-agy.py do worktree intacto.",
      "alternative": "Mutar o .py no próprio worktree e restaurá-lo com git, com risco de a mutação ir para o commit.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "A chamada passou a pasta do roadmap como caminho absoluto do worktree; o que vai no campo roadmap e no cabeçalho?",
      "decision": "O campo roadmap do bloco de dados recebe o valor literal da chamada; a linha Roadmap do cabeçalho usa o caminho relativo à raiz do repositório, igual ao da spec.",
      "basis": "O contrato do autor do plano manda escrever o valor recebido sem alterá-lo, e o cabeçalho segue a spec do E70 (docs/plans/roadmap-pos-2-7-0/).",
      "alternative": "Converter o campo para o caminho relativo.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
