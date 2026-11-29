# Plano E55 -- Autorização de efeito externo diz o que foi commitado

Spec: `spec.md` nesta pasta. Duas tarefas em série, ambas test-first, ambas nos mesmos dois arquivos, em `plugins/productivity-tools/skills/roadmap-release/workflow/`: `roadmap-release.js` e `flow.test.mjs`. A tarefa 1 entrega o AC1 (a frase sobre o que está commitado); a tarefa 2 entrega o AC2 (o que ainda roda antes e o que também aguarda autorização).

## Frases do `doNow`

O final do `doNow` da ação `authorize-external` de tarefa (depois de `externalDedupe: ...); `) é montado nesta ordem. `<E>` é o id do entregável, `<br>` o branch, e cada lista é escrita como `T1, T2`, sem compactar em faixas.

| Parte | Quando aparece | Texto |
|---|---|---|
| Base A | há tarefas em `committed` | `tasks already committed on <br>: T1, T2` |
| Base B | `committed` vazio e `awaitingPerson` vazio | `no task of <E> is committed yet on <br>` |
| Base C | `committed` vazio e `awaitingPerson` não vazio | `no task of <E> is complete yet on <br>; marked by a stopped run, to rerun: T1` |
| Pendentes | há anterior fora de `committed` e não retida | `; to run before it on resume: T2` |
| Retidas | há retida anterior ou tarefa em `alsoHeld` | `; each also awaits its own authorization: T1` |

Cada rótulo de grupo aparece uma única vez por ação, e um grupo vazio não escreve nada.

## Tamanho

Partida: 275.671 caracteres LF. Teto do E55: 276.371 (mais 700). Acima de 276.511 (mais 840) volta ao delegado. Um protótipo descartável com as duas tarefas e as frases acima mediu mais 699, com um nome local de quatro letras para os números de `held` e testando só a veracidade de `external` no filtro da tarefa 1; comparar com `false` custa cerca de 10 a mais, a compensar com nomes mais curtos. A margem é mínima e a forma precisa ser compacta:

- um único auxiliar para obter os números das tarefas do plano que passam num filtro, usado nas duas chamadas e nos dois grupos;
- um único auxiliar para escrever `<rótulo>: T1, T2`, devolvendo vazio para lista vazia, usado pelas bases A e C e pelos dois grupos;
- nas bases B e C, a única parte alternada é `committed` ou `complete`; `<br>` é escrito uma vez só;
- a frase vai direto no texto do `doNow` (sem constante intermediária), o laço sobre `held` não é reindentado, nomes locais curtos e nenhum comentário novo.

Cada tarefa mede o arquivo ao terminar e registra o número no relato. A tarefa 1 mira no máximo 276.071 (mais 400), para sobrar espaço à tarefa 2. Se passar do teto, enxugar a redação do código antes de qualquer outra coisa; persistindo, o caso volta ao delegado.

## Tarefas

### Tarefa 1: A ação diz o que de fato está commitado

O protótipo mediu mais 699 contra o teto de mais 700: a implementação não deve acrescentar prosa extra.

Testes primeiro, em `flow.test.mjs`, junto dos testes `ledger:` (depois das definições de `ext1`, `pendingProgress` e `resumedRun`, de que dependem), reaproveitando `tk`, `withPlan`, `ext` e `exec`. Todos olham o `doNow` da ação `authorize-external`:

1. Plano `[tk(1, true), tk(2, false)]` sem autorização: há uma única ação; não casa com `/already committed/`, casa com `/no task of E1 is committed yet/` e não cita tarefas antes dela (`assert.doesNotMatch(a[0].doNow, /before it on resume|also awaits/)`).
2. Plano `[tk(1, false), tk(2, true)]` sem autorização: casa com `/tasks already committed on [^;:]*: T1/` (T1 rodou nesta execução, com `doneMap` vazio).
3. `exec` com `withPlan(ext1, pendingProgress)` sem autorização: a ação de T1 não casa com `/no task of E1 is committed yet/` e casa com `/no task of E1 is complete yet on [^;]*; marked by a stopped run, to rerun: T1/`.
4. Plano `[tk(1, false, { files: [], noCommit: true }), tk(2, true)]`, com as revisões de T1 respondendo zero commits (auxiliar `rev(0)` dos testes `B5:`, definido mais abaixo no arquivo; o teste novo que o usa fica depois dele): a ação de T2 casa com `/no task of E1 is committed yet/` e não casa com `/already committed/`.

Ver os testes falharem. Depois, em `roadmap-release.js`:

- `opTasks(held)` (hoje na linha 2940) passa a `opTasks(held, committed)`, com `committed` sendo números de tarefas; `awaitingPerson` é lido direto. O final fixo `the tasks before it are already committed on <br>` sai, e entra a base A, B ou C.
- Chamada do caminho da tarefa commitada que o replano declarou externa (linha 2952): `committed` são as tarefas do plano presentes em `doneMap`.
- Chamada do laço (linha 3011): `committed` são as tarefas presentes em `doneMap`, mais as de número menor que `t.n`, exceto a tarefa local sem arquivos e sem commit (`noFiles` verdadeiro e `external === false`), que rodou mas não deixou commit. Não ler `taskLog` dentro de `opTasks` (zona morta temporal na primeira chamada).
- O texto das ações de `lateExternal`, o `held`, o `item`, o `resumeWith` e a ordem de execução não mudam.

Ver os testes passarem (o arquivo `flow.test.mjs` inteiro, incluindo o teste `ledger:` do replano), medir o tamanho e commitar só os dois arquivos: `fix(roadmap-release): authorize-external states only the commits that exist`.

### Tarefa 2: A ação diz o que roda antes e o que também aguarda autorização

O protótipo mediu mais 699 contra o teto de mais 700: a implementação não deve acrescentar prosa extra.

Testes primeiro, em `flow.test.mjs`, junto dos da tarefa 1:

1. Plano `[tk(1, true), tk(2, false), tk(3, true)]` sem autorização. A ação do item `E1:T3@<fp>` casa com `/to run before it on resume: T2/` e com `/each also awaits its own authorization: T1/`. A ação de `E1:T1@<fp>` não casa com `/before it on resume|also awaits/`. Nenhuma das duas casa com `/already committed/`.
2. `resumedRun(withPlan([tk(1, true), tk(2, false), tk(3, true)]))` (T1 feita e declarada externa pelo replano). A ação de `E1:T3@<fp>` casa com `/tasks already committed on [^;:]*: T1;/`, com `/to run before it on resume: T2/` e com `/each also awaits its own authorization: T1/`. A ação de `E1:T1@<fp>` continua casando com `/already committed[^.]*not run again/`.

O teste da linha 2165 não é alterado. Ver os testes novos falharem. Depois, em `roadmap-release.js`:

- `opTasks(held, committed)` passa a `opTasks(held, committed, alsoHeld)`, com `alsoHeld` sendo números de tarefas retidas fora de `held`: na chamada da linha 2952, as de `lateExternal`; na do laço, lista vazia.
- Para cada `h` de `held`: o grupo de pendentes são as tarefas do plano com número menor que `h.x.n`, fora de `committed` e fora de `held`; o grupo de retidas são as tarefas de `alsoHeld` (todas, mesmo commitadas) mais as de `held` com número menor que `h.x.n`.

Ver os testes passarem (arquivo inteiro), medir o tamanho (até 276.371) e commitar só os dois arquivos: `fix(roadmap-release): authorize-external lists what runs first and what else is held`.

## Paridade agy (REQ-041)

Paridade agy: pendente, #30, E63. `roadmap-release-agy.py` (linha 1277) mantém o texto fixo até o E63; nenhuma tarefa deste plano o toca. O fecho do E55 no tracker repete essa frase na evidência.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E55",
  "title": "Autorização de efeito externo diz o que foi commitado",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-7-0/",
  "constraints": [
    "Ler e escrever só no worktree do E55 (branch e/pos-2.7.0-E55); não editar a pasta do roadmap nas tarefas.",
    "Rodar só os arquivos de teste que a tarefa toca, nunca a suíte inteira.",
    "roadmap-release.js em até 276.371 caracteres LF (mais 700 sobre 275.671); acima de 276.511 volta ao delegado; o teto não sobe.",
    "Só texto muda: a retenção das tarefas, a parada, held, externalHold, resumeWith, item e o texto das ações de lateExternal ficam como estão.",
    "Não criar helper de compactação de faixas; listas simples no formato T1, T2.",
    "Não tocar em plugins/productivity-tools/lib/, em roadmap-release-agy.py nem em tools/measure/fixtures/.",
    "Sem bump de versão no branch (DEC-042).",
    "Paridade agy: pendente, #30, E63 (REQ-041); repetir essa frase na evidência do fecho do E55."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "A ação diz o que de fato está commitado",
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
        "opTasks(held, committed)"
      ],
      "consumes": [],
      "covers": [
        "AC1",
        "C1",
        "C2",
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
          "cmd": "node -e \"const n=require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js','utf8').replace(/\\r\\n/g,'\\n').length;console.log(n);process.exit(n>276371?1:0)\"",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 2,
      "title": "A ação diz o que roda antes e o que também aguarda autorização",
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
      "produces": [
        "opTasks(held, committed, alsoHeld)"
      ],
      "consumes": [
        {
          "task": 1,
          "sig": "opTasks(held, committed)"
        }
      ],
      "covers": [
        "AC2",
        "C3",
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
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node -e \"const n=require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js','utf8').replace(/\\r\\n/g,'\\n').length;console.log(n);process.exit(n>276371?1:0)\"",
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
      "question": "Qual a frase para a tarefa anterior ainda não commitada e não retida?",
      "decision": "'; to run before it on resume: T2', no lugar de 'has not run yet and runs before it on resume'.",
      "basis": "A tarefa pode ter commits de uma execução parada, ou ter rodado sem deixar commit; a frase só afirma o que a retomada fará, verdadeiro nos dois casos, serve a um ou a vários números e é mais curta. A spec deixa a redação ao plano.",
      "alternative": "'is not done yet', mais longa e discutível para a tarefa sem commit que rodou nesta execução.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Que motivo a ação dá para as tarefas de awaitingPerson quando nada está concluído?",
      "decision": "'no task of E is complete yet on br; marked by a stopped run, to rerun: T1': o motivo é a marca gravada pela execução parada, sem afirmar commit de tarefa.",
      "basis": "awaitingPerson sai da marca '<E> T<n> awaiting person' (roadmap-release.js:2910), e uma execução parada pode não ter deixado nenhum commit de tarefa (teste 'a first run with no commits still gets its completion cleared'). Atende o caso C5 sem afirmar o que pode não existir.",
      "alternative": "Dizer que essas tarefas têm commits de tarefa de uma execução parada, como na prosa do design da spec.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "A tarefa local sem arquivos e sem commit, que rodou no laço, entra em committed?",
      "decision": "Não: no laço ficam de fora as tarefas com noFiles verdadeiro e external false; a externa autorizada continua, pois a marca de efeito concluído é um commit com o prefixo da tarefa. A lista sai de doneMap mais os números menores que t.n, sem ler taskLog.",
      "basis": "REQ-001 só permite afirmar commits que existem; a tarefa noCommit local não faz commit e a retomada a roda de novo, o que o grupo de pendentes diz. A spec deixa ao plano a forma de montar a lista.",
      "alternative": "Contar toda tarefa registrada em taskLog, afirmando um commit inexistente.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Como dividir o trabalho dentro do teto de 700 caracteres?",
      "decision": "Duas tarefas em série, uma por critério; a primeira mira no máximo mais 400 e as duas conferem o teto de 276.371 por comando.",
      "basis": "Cada critério tem testes próprios; o protótipo descartável mediu mais 699 para o conjunto, então a medida a cada tarefa é obrigatória (DEC-008, DEC-015).",
      "alternative": "Uma tarefa só para os dois critérios.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
