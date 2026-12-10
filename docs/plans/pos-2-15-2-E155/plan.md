# Plano E155 -- Teste sensível ao relógio corrigido e resíduos fechados

Spec: `spec.md` desta pasta. Só testes e documentação mudam; `capture.mjs` e `coordinator.js` ficam como estão. As três tarefas não dependem umas das outras e cada uma fecha um critério com o seu commit.

## Tarefas

### Tarefa 1: Relógio fixo no teste sem /proc e teste E155

Arquivo: `plugins/productivity-tools/scripts/capture.test.mjs`. Cobre AC1 e C1 a C3.

1. Tirar o helper `waitBlind` do corpo do teste (`capture.test.mjs:2111-2116`) para o nível do módulo, junto de `handJob` (`capture.test.mjs:1967-1975`), com a assinatura `waitBlind(ctx, { procRoot, worker, command, id, deadlineAt, now })`, devolvendo `{ code, stdout, stderr }` e mantendo o `assert.equal(jobOf(dir).state, undefined)`. `now` é repassado ao `runCapture`; quando é `undefined`, vale o padrão `now = Date.now` (`capture.mjs:1009`). O teste antigo (`capture.test.mjs:2105-2123`) passa a chamar o helper, ainda sem `now`.
2. Escrever, logo depois dele, o teste `E155: wait without a readable /proc keeps the job running when the wall clock jumps 9.5 s after the deadline was taken`, com `{ skip: NO_DETACH }` (`capture.test.mjs:1650`) e dentro de `withJobs` (`capture.test.mjs:1730`). Mesmo cenário do teste antigo: `const t = Date.now()`, prazos `t - 1000` (id `0000000000e1`) e `t - 30000` (id `0000000000e2`); `Date.now` trocado por uma função que soma 9.500 ms ao relógio real só durante as duas chamadas ao helper e restaurado num `finally` (R1 da spec, C3). Conferir `running: true` com exit 3 no primeiro (C1), `LOST` (`capture.test.mjs:1904`) com exit 4 no segundo e o comando-isca vivo (C2).
3. Rodar `node --test --test-name-pattern 'E155' plugins/productivity-tools/scripts/capture.test.mjs` e ver falhar: sem `now` injetado o primeiro trabalho sai `LOST` (`capture.mjs:730-731`).
4. Injetar `now: () => t` nas chamadas ao helper dos dois testes; no antigo, `const t = Date.now()` no início e prazos `t - 1000` e `t - 30000`. A espera de `--wait-max` continua terminando, porque `awaitJob` mede o tempo com `Date.now`, não com `now` (`capture.mjs:792`, `capture.mjs:808`).
5. Ver passar: os checks da tarefa, que incluem o padrão `111 AC2` três vezes seguidas (ele casa com o nome do teste refeito) e o arquivo inteiro.

Os outros testes `E111 AC2` não mudam (R3 da spec).

Commit: `fix(productivity-tools): E155 tira do relógio de parede o teste do wait sem /proc`

### Tarefa 2: Separar a linha do Revert no teste do preflight

Arquivo: `plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs`. Cobre AC3.

Em `preflight.test.mjs:1129`, quebrar a linha em duas com a mesma indentação: uma com o `git(...)` do commit `Revert "merge: E1 in rel"` e outra com a atribuição `d = disc(...)`. `d` já é `let` (`preflight.test.mjs:1122`). As outras linhas com duas instruções do arquivo ficam como estão. Rodar o arquivo inteiro.

Commit: `chore(productivity-tools): E155 separa as duas instruções da linha do Revert no teste do preflight`

### Tarefa 3: Apontar a branch de release desta versão

Arquivos: `.claude/rules/release.md` e `CLAUDE.md`. Cobre AC2.

Em `.claude/rules/release.md:12` e em `CLAUDE.md:36`, trocar só `release/pos-2.15.0` por `release/pos-2.15.2`; o texto "2.15.2 is published" fica. Editar o `CLAUDE.md`, nunca o `AGENTS.md` (é link simbólico para ele).

Commit: `docs(release): E155 aponta a branch de release release/pos-2.15.2`

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E155",
  "title": "Teste sensível ao relógio corrigido e resíduos fechados",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-15-2/",
  "constraints": [
    "Não editar a pasta do roadmap (docs/plans/roadmap-pos-2-15-2/).",
    "plugins/productivity-tools/scripts/capture.mjs e coordinator.js não mudam; nenhum teto de tamanho sobe.",
    "Não aumentar GRACE_MS nem mexer em reapJob.",
    "Date.now só é trocado com restauração num finally.",
    "CLAUDE.md fica abaixo de 24 KB e de 200 linhas; editar CLAUDE.md, nunca AGENTS.md.",
    "Não editar a nota publicada docs/releases/2026-12-06-productivity-tools-2.15.0.md.",
    "Comparações com a base usam git merge-base release/pos-2.15.2 HEAD, nunca main.",
    "Não há release.config.json neste roadmap; o portão de testes é o G1: node --test \"plugins/**/*.test.mjs\" \".claude/hooks/*.test.mjs\" \"tools/**/*.test.mjs\"."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "Relógio fixo no teste sem /proc e teste E155",
      "deps": [],
      "files": {
        "create": [],
        "modify": [],
        "test": [
          "plugins/productivity-tools/scripts/capture.test.mjs"
        ]
      },
      "writes": [],
      "produces": [],
      "consumes": [],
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
        "ambiguity": 0,
        "reasoning": 1,
        "blast": 0,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "grep -c 'E155' plugins/productivity-tools/scripts/capture.test.mjs && node --test --test-name-pattern 'E155' plugins/productivity-tools/scripts/capture.test.mjs && node --test --test-name-pattern '111 AC2' plugins/productivity-tools/scripts/capture.test.mjs && node --test --test-name-pattern '111 AC2' plugins/productivity-tools/scripts/capture.test.mjs && node --test --test-name-pattern '111 AC2' plugins/productivity-tools/scripts/capture.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/scripts/capture.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "git diff --quiet $(git merge-base release/pos-2.15.2 HEAD) -- plugins/productivity-tools/scripts/capture.mjs ':(glob)**/coordinator.js'",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 2,
      "title": "Separar a linha do Revert no teste do preflight",
      "deps": [],
      "files": {
        "create": [],
        "modify": [],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs"
        ]
      },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": [
        "AC3"
      ],
      "testFirst": {
        "exempt": "conformidade: só quebra uma linha de um teste que já passa; o comportamento não muda"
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
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "! grep -nE \"Revert \\\"merge: E1 in rel\\\"'\\); +d = disc\" plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 3,
      "title": "Apontar a branch de release desta versão",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          ".claude/rules/release.md",
          "CLAUDE.md"
        ],
        "test": []
      },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": [
        "AC2"
      ],
      "testFirst": {
        "exempt": "só documentação"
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
          "cmd": "grep -c 'release/pos-2.15.2' .claude/rules/release.md && grep -c 'release/pos-2.15.2' CLAUDE.md",
          "expect": "exit 0"
        },
        {
          "cmd": "! grep -n 'release/pos-2.15.0' .claude/rules/release.md CLAUDE.md",
          "expect": "exit 0"
        },
        {
          "cmd": "test $(wc -l < CLAUDE.md) -lt 200 && test $(wc -c < CLAUDE.md) -lt 24576 && test -L AGENTS.md",
          "expect": "exit 0"
        }
      ]
    }
  ],
  "evidence": [
    {
      "ac": "AC1",
      "kind": "test",
      "command": "grep -c 'E155' plugins/productivity-tools/scripts/capture.test.mjs && node --test --test-name-pattern 'E155' plugins/productivity-tools/scripts/capture.test.mjs && node --test --test-name-pattern '111 AC2' plugins/productivity-tools/scripts/capture.test.mjs && node --test --test-name-pattern '111 AC2' plugins/productivity-tools/scripts/capture.test.mjs && node --test --test-name-pattern '111 AC2' plugins/productivity-tools/scripts/capture.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "test",
      "command": "grep -c 'release/pos-2.15.2' .claude/rules/release.md && grep -c 'release/pos-2.15.2' CLAUDE.md",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC3",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Qual a assinatura do helper extraído e em que ordem o teste que falha é escrito?",
      "decision": "waitBlind(ctx, { procRoot, worker, command, id, deadlineAt, now }) no nível do módulo; primeiro o helper é extraído e o teste E155 é escrito sem now, visto falhar, e só então now: () => t é injetado nos dois testes.",
      "basis": "A spec deixa ao plano os nomes e a ordem; com now undefined o runCapture usa Date.now (capture.mjs:1009), então a forma antiga se reproduz sem código descartável.",
      "alternative": "Passar os parâmetros por posição e escrever o teste já com now injetado.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Como o trabalho se divide em tarefas?",
      "decision": "Uma tarefa por critério de aceite, sem dependência entre elas, cada uma com o seu commit.",
      "basis": "Os arquivos não se cruzam, cada critério tem verificação própria e o pedido limita o plano a três tarefas.",
      "alternative": "Juntar a linha do preflight e a documentação numa só tarefa de resíduos.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "A suíte inteira (G1) entra nos checks de alguma tarefa?",
      "decision": "Não: cada tarefa roda os arquivos que toca e o G1 fica para o portão antes do merge.",
      "basis": "Só dois arquivos de teste e duas linhas de documentação mudam; o tempo das três rodadas do padrão 111 AC2 é de um único arquivo filtrado.",
      "alternative": "Rodar o G1 como check da última tarefa.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
