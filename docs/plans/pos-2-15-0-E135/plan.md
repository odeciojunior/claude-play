# Plano E135 -- Resposta prematura do script-runner recuperada no registro de status

**Roadmap:** docs/plans/roadmap-pos-2-15-0/

Spec: `spec.md` (mesma pasta). Worktree do entregável: `/home/odecio/projects/claude-play-wt/E135`, branch `feat/E135`; toda tarefa roda ali, antes do merge, sem tocar o worktree de integração. Nenhuma tarefa precisa de navegador, de servidor nem de porta (faixa 5230-5239 não usada), de trava (nenhuma configurada) nem de efeito externo: tudo é código e teste locais. Nenhuma tarefa roda `run-batch.mjs`, `run-baseline.mjs`, `run-trigger.mjs`, `sonda-*.mjs` ou `claude -p` (BLQ-1), nem edita `coordinator.js` (DEC-007) ou a pasta `docs/plans/roadmap-pos-2-15-0/`.

Abreviações: RR = `plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js`; SP = `plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js`.

Medição LF (REQ-068), usada antes de editar e depois de cada tarefa que mexe em RR ou SP; imprime uma linha por arquivo (`<caminho> <caracteres LF>`):

`node -e "for (const f of process.argv.slice(1)) console.log(f + ' ' + require('fs').readFileSync(f, 'utf8').replace(/\r\n/g, '\n').length)" plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js`

Cada commit que edita RR ou SP traz no corpo as duas linhas antes e depois (ex.: `RR LF: 235625 -> <depois>`, `SP LF: 76486 -> <depois>`), com os valores medidos de fato. Commits começam com `E135 T<n>:`, terminam com `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`, são feitos com `git commit -F <arquivo>` (arquivo em `/home/odecio/projects/claude-play-wt/_tmp/E135/`, apagado no fim) e só adicionam os arquivos da tarefa. O chamador faz os commits.

## Tarefas

### Tarefa 1: Predicado e constante no módulo compartilhado, embeds regenerados

1. Medir RR e SP com o comando acima e guardar as duas linhas (valores "antes").
2. Em `plugins/productivity-tools/skills/roadmap-release/workflow/split.test.mjs`: acrescentar `'isPrematureRun'` e `'PREMATURE_FIX'` à lista `SHARED` (split.test.mjs:17-20) e um teste novo `pos-2.15.0 T2.1: isPrematureRun is strictly boolean and PREMATURE_FIX is a non-empty string`, com o `shared` já importado (split.test.mjs:7): `assert.equal(shared.isPrematureRun({ exit: -1, stdout: '' }), true)`; `assert.equal(..., false)` para `null`, `{ exit: 0, stdout: '' }` e `{ exit: -1, stdout: 'x' }`; `typeof shared.PREMATURE_FIX === 'string'`, comprimento maior que zero e sem a palavra `no-bash`.
3. Rodar `node --test --test-name-pattern 'pos-2.15.0 T2.1' plugins/productivity-tools/skills/roadmap-release/workflow/split.test.mjs` e ver falhar (exportações ausentes).
4. Em `plugins/productivity-tools/lib/release-shared.mjs`, depois de `skipReview` (release-shared.mjs:167), acrescentar `export function isPrematureRun(out)` (booleano estrito, R2 da spec) e `export const PREMATURE_FIX` com a frase da spec (AC1, sem `no-bash`, sem crase nem aspas que precisem de escape).
5. Regenerar os embeds só com `node plugins/productivity-tools/scripts/embed.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js` (nunca à mão; marcador em RR:25 e o fixado em split.test.mjs:154).
6. Rodar as conferências da tarefa; medir RR e SP de novo (valores "depois"; orçamento até cerca de 400 caracteres por arquivo).
7. Commit `E135 T1: exporta isPrematureRun e PREMATURE_FIX e regenera os embeds` com os tamanhos LF antes e depois.

`plugins/productivity-tools/scripts/run-record.test.mjs:10` importa só `skipReview` e fica como está; entra nas conferências como guarda. O teste de pino "exports exactly the declarations shared by the two workflows" (split.test.mjs:22-24) é o teste global de enumeração que esta tarefa toca.

### Tarefa 2: Correção na tentativa seguinte a uma resposta prematura em recordStatus

1. Medir RR e SP (valores "antes" desta tarefa).
2. Em `plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs`, importar `PREMATURE_FIX` de `'../../../lib/release-shared.mjs'` e acrescentar, logo depois de "AC3 no-bash reprova" (flow.test.mjs:3583-3588), dois testes com o mesmo `exec` (fixtures/flow-exec.mjs:265, `calls` com `{ label, prompt, opts }`):
   - `pos-2.15.0 T2.2: a premature first status answer gets the fix on retry2 and the deliverable merges`: `over` devolve `{ exit: -1, stdout: '' }` só para rótulos que casam `/:status-[a-z]+$/` e `undefined` nos demais; filtra `calls` por `/:status-[a-z]+-retry2$/`, exige pelo menos uma, exige `prompt.includes(PREMATURE_FIX)` em cada uma, exige que as chamadas de `/:status-[a-z]+$/` não contenham a frase e que `r.results[0].merged === true`.
   - `pos-2.15.0 T2.2 (C2, C3): a bad copy gets no fix, a premature retry2 gives the fix to the sonnet retry3`: `over` devolve `{ exit: 0, stdout: 'x' }` para `/:status-[a-z]+$/`, `{ exit: -1, stdout: '' }` para `/:status-[a-z]+-retry2$/` e `undefined` nos demais; exige que os prompts de `-retry2` não contenham `PREMATURE_FIX`, que os de `-retry3` contenham e tenham `opts.model === 'sonnet'`, e `r.results[0].merged === true`.
3. Rodar `node --test --test-name-pattern 'pos-2.15.0 T2.2' plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs` e ver falhar (o prompt do retry é idêntico ao da tentativa 1).
4. Em RR, no laço de `recordStatus` (RR:1940-1951): declarar `let prev = null` dentro do laço por parte `k` e antes do `for (let a = 1; a <= 5; a++)` (C4: a parte seguinte não herda); na chamada de RR:1943 passar em `extra` o texto fixo atual seguido de `(isPrematureRun(prev) ? PREMATURE_FIX + '\n' : '')` (R3, R4 da spec); atribuir `prev = out` logo depois da chamada. Escada de modelos, rótulos, `checkRun` (RR:1945) e os dois `break` (RR:1946, RR:1950) não mudam; nenhum outro laço de repetição muda.
5. Rodar as conferências da tarefa; medir RR e SP (orçamento de cerca de 200 caracteres em RR; SP não muda).
6. Commit `E135 T2: recordStatus passa PREMATURE_FIX na tentativa seguinte a uma resposta prematura` com os tamanhos LF antes e depois.

C1 (prematura em todas as tentativas) é coberto por "AC3 no-bash reprova", que segue sem mudança; C4 (registro em partes) é garantido pela declaração por parte e conferido na revisão do diff, sem teste próprio (montar um registro dividido no simulador sai do orçamento da spec). Os testes de flow.test.mjs:3815 e 3955 (cláusula de `BASH_RUN`, ausência de `no-bash`) entram nas conferências como guarda.

### Tarefa 3: Conferência final dos critérios e dos portões G9 e G10

Só verificação, sem mudar código: rodar os três comandos de evidência da spec (AC1, AC2, AC3), G9 e G10, o lint do plugin (G2) e conferir que `coordinator.js` e a pasta do roadmap não mudaram em relação a `release/pos-2.15.0`. G1 inteiro fica para a etapa de portões do workflow e nunca roda junto com G7 ou G8 (retidos). Sem commit (nada muda); se algo falhar, a correção volta para a tarefa de origem.

## Evidência

| Critério | Tipo | Comando | testRef |
|---|---|---|---|
| AC1 | test | o `verify` da spec (AC1), literal | `split.test.mjs`: `pos-2.15.0 T2.1` |
| AC2 | test | o `verify` da spec (AC2), literal | `flow.test.mjs`: `pos-2.15.0 T2.2`, `AC3 no-bash reprova` |
| AC3 | test | o `verify` da spec (AC3), literal (G9 + G10) | `size.test.mjs`, `plan-coordinator/workflow/flow.test.mjs` |

Nenhuma linha é externa: todas só leem e testam arquivos do worktree. Quando um passo não pode ser exercido aqui, evidência aceitável é a saída do comando com exit 0 registrada pelo executor; não há passo assim neste plano.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E135",
  "title": "Resposta prematura do script-runner recuperada no registro de status",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-15-0/",
  "constraints": [
    "Não editar plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js (DEC-007).",
    "Não rodar run-batch.mjs, run-baseline.mjs, run-trigger.mjs, sonda-*.mjs nem claude -p (BLQ-1).",
    "Não editar a pasta docs/plans/roadmap-pos-2-15-0/.",
    "Não editar o bloco embutido de RR ou SP à mão: só scripts/embed.mjs o regenera.",
    "Não mudar a escada de modelos, o número de tentativas nem os rótulos do laço de recordStatus.",
    "Não escrever a palavra no-bash no texto da correção.",
    "Cada commit que edita RR ou SP informa o tamanho LF de cada um antes e depois (REQ-068).",
    "Commits começam com E135 T<n>: e só adicionam os arquivos da tarefa; uma chamada simples por comando."
  ],
  "tasks": [
    {
      "writes": [],
      "produces": [
        "isPrematureRun(out) -> boolean",
        "PREMATURE_FIX: string"
      ],
      "consumes": [],
      "covers": [
        "AC1",
        "AC3"
      ],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "n": 1,
      "title": "Predicado e constante no módulo compartilhado, embeds regenerados",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/lib/release-shared.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js",
          "plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/split.test.mjs"
        ]
      },
      "score": {
        "ambiguity": 0,
        "reasoning": 1,
        "blast": 1,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node --test --test-name-pattern 'pos-2.15.0 T2.1' plugins/productivity-tools/skills/roadmap-release/workflow/split.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/split.test.mjs plugins/productivity-tools/scripts/run-record.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node -e \"for (const f of process.argv.slice(1)) console.log(f + ' ' + require('fs').readFileSync(f, 'utf8').replace(/\\r\\n/g, '\\n').length)\" plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js",
          "expect": "exit 0; duas linhas, RR abaixo de 255000 e SP abaixo de 120000, cada uma até cerca de 400 acima do valor antes"
        }
      ]
    },
    {
      "writes": [],
      "produces": [],
      "consumes": [
        {
          "task": 1,
          "sig": "isPrematureRun(out) -> boolean"
        },
        {
          "task": 1,
          "sig": "PREMATURE_FIX: string"
        }
      ],
      "covers": [
        "AC2",
        "C1",
        "C2",
        "C3",
        "C4"
      ],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "n": 2,
      "title": "Correção na tentativa seguinte a uma resposta prematura em recordStatus",
      "deps": [
        1
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs"
        ]
      },
      "score": {
        "ambiguity": 0,
        "reasoning": 1,
        "blast": 1,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node --test --test-name-pattern 'pos-2.15.0 T2.2' plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
          "expect": "exit 0 (inclui AC3 no-bash reprova e os testes de flow.test.mjs:3815 e 3955)"
        },
        {
          "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node -e \"for (const f of process.argv.slice(1)) console.log(f + ' ' + require('fs').readFileSync(f, 'utf8').replace(/\\r\\n/g, '\\n').length)\" plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js",
          "expect": "exit 0; duas linhas, RR até cerca de 200 acima do valor antes desta tarefa e abaixo de 255000, SP igual"
        }
      ]
    },
    {
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": [
        "AC1",
        "AC2",
        "AC3"
      ],
      "testFirst": {
        "exempt": "verificação: só roda os comandos de evidência e os portões G2, G9 e G10, sem mudar código"
      },
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": true,
      "n": 3,
      "title": "Conferência final dos critérios e dos portões G9 e G10",
      "deps": [
        1,
        2
      ],
      "files": {
        "create": [],
        "modify": [],
        "test": []
      },
      "score": {
        "ambiguity": 0,
        "reasoning": 0,
        "blast": 0,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node --test --test-name-pattern 'pos-2.15.0 T2.1' plugins/productivity-tools/skills/roadmap-release/workflow/split.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools",
          "expect": "exit 0"
        },
        {
          "cmd": "git diff --exit-code release/pos-2.15.0...HEAD -- plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js docs/plans/roadmap-pos-2-15-0",
          "expect": "exit 0"
        },
        {
          "cmd": "git status --porcelain",
          "expect": "saída vazia"
        }
      ]
    }
  ],
  "evidence": [
    {
      "ac": "AC1",
      "kind": "test",
      "command": "grep -q 'pos-2.15.0 T2.1' plugins/productivity-tools/skills/roadmap-release/workflow/split.test.mjs && node --test --test-name-pattern 'pos-2.15.0 T2.1' plugins/productivity-tools/skills/roadmap-release/workflow/split.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "test",
      "command": "grep -q 'pos-2.15.0 T2.2' plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs && node --test --test-name-pattern 'pos-2.15.0 T2.2' plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs && node --test --test-name-pattern 'AC3 no-bash' plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC3",
      "kind": "test",
      "command": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js && node --test plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    }
  ],
  "rulings": [
    {
      "id": "R5",
      "question": "Como medir o tamanho LF de RR e SP para os commits (REQ-068)?",
      "decision": "Um único node -e que lê cada arquivo, troca CRLF por LF e imprime uma linha por arquivo com caminho e caracteres, rodado antes e depois de cada tarefa que edita RR ou SP.",
      "basis": "É a mesma medida de size.test.mjs (texto LF commitado), cabe numa chamada simples sem encadeamento e imprime uma linha por registro.",
      "alternative": "wc -c depois de tr -d, que exige pipe e mede bytes, não caracteres.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "Os casos de borda C2 e C3 ganham teste próprio além do teste T2.2 pedido pela spec?",
      "decision": "Sim, um segundo teste com prefixo pos-2.15.0 T2.2 no mesmo lugar de flow.test.mjs cobre C2 e C3; C1 fica com AC3 no-bash reprova e C4 com a declaração por parte, conferida na revisão.",
      "basis": "C2 e C3 são baratos de montar com o mesmo over e fixam R4 (só a tentativa seguinte) e a escada de modelos; C4 exige um registro dividido que o simulador não monta sem fixture nova.",
      "alternative": "Só o teste T2.2 da spec, deixando C2 e C3 sem teste.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R7",
      "question": "Os commits das peças são um por tarefa ou separados entre teste e código?",
      "decision": "Um commit por tarefa (T1 e T2), cada um com teste, código e, em T1, os embeds regenerados; T3 não faz commit.",
      "basis": "O embed regenerado precisa entrar junto com o módulo para G9 passar em cada commit, e REQ-068 pede o tamanho em cada commit que edita RR ou SP.",
      "alternative": "Commits separados de teste vermelho e de código.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
