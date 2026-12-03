# Plano E77 -- Correção do plano não reescreve tarefa commitada

**Roadmap:** docs/plans/roadmap-pos-2-8-0/

Duas tarefas: o `.js` com os testes e a documentação (REQ-011, REQ-062, REQ-101, DEC-013). Trabalhar só no worktree do card. Linhas medidas sobre `f6bb76d`; localizar pelo texto citado. Não há porte agy: nenhum teste `roadmap-release-agy-*.test.mjs` compara o texto do prompt do plan-fix, e o `.py` mantém a cópia própria da frase de congelamento; a lacuna vai para o README (tarefa 2).

## Tarefas

### Tarefa 1: Checagem de tarefas congeladas depois do plan-fix

**Teste primeiro**, em `flow.test.mjs`, depois de `frozen tasks: a note that touches only the tasks not yet committed is committed` (`:5058`). Prefixo dos nomes: `E77`. Base comum, sem `notes`: `planSetup({ taskCommits: 1, committedTasks: [1], nativeSpec: true, nativePlan: true })`; `E1:plan-load1` devolve `planLoadOf(P0, 'E1')` na primeira vez e `planLoadOf(P1, 'E1')` depois; `E1:plan-review1` devolve um defeito `critical` com `headSha: 'a1', clean: true, commitsInRange: 2, measuredPlanBlob: B1`; `E1:plan-fix1` devolve `'plan fixed'`; `P0 = { ...OLD_DEFAULT_PLAN, tasks: [tk(1, false), tk(2, false)] }`.

| Caso | `P1` ou variação | Conferir |
|---|---|---|
| AC1 | tarefa 1 com outro `title` | ação `plan-frozen-tasks` de `E1`; `failKind` `conteudo`; o prompt de `E1:plan-commit` contém `git -C "/wt/E1" checkout a1 -- docs/plans/x-E1/plan.md` e `E1: plan restore`; nenhum rótulo `:t<n>:impl`; o prompt de `E1:plan-fix1` contém `Tasks already committed on this branch (1) are frozen` |
| AC1 com nota | `notes: { E1: 'add an edge case' }`; as cargas até o commit da autoria devolvem `P0`; o primeiro `E1:plan-commit` devolve `ok: true`, `head` e `commit` iguais a `'c'.repeat(40)`, `blob: B1`, `pending: ''` | o prompt do último `E1:plan-commit` contém `checkout ` seguido desse hash |
| AC2 | `committedTasks: [2]`, em dois testes: renumerada, `P1` com `tk(1, false)` e `tk(3, false, { title: 't2' })`; removida, `P1` só com `tk(1, false)` | as mesmas paradas do AC1 (restauração, `plan-frozen-tasks`, `conteudo`, nenhum `:t<n>:impl`) |
| AC3 e C1 | tarefa 2 com outro `title`; `E1:progress` devolve `done: [{ n: 1, firstParent: 'h0', last: 'c1' }]`, `head: 'c1'`, `clean: true` | há `E1:t2:impl`; não há `plan-frozen-tasks` nem `E1:plan-commit`; o caso C1 (só campos derivados) já está nos testes de `frozenTaskDiffs` (`:4580`) |
| C2 | AC1 com `E1:plan-commit` devolvendo `{ ok: false }` | a ação `plan-frozen-tasks` contém `WARNING: the restore could not be confirmed`; `failKind` `conteudo` |

Na contagem de cargas do caso com nota, contar pela ordem das chamadas (antes ou depois de `E1:plan-fix1`), não por número fixo.

**Mudanças em `roadmap-release.js`.**

1. Antes de `planAuthorOnce` (`:2759`), `const frozenRule` com a frase que hoje está dentro do ternário `frozen` do prompt do autor (`:2767`), texto idêntico, com a quebra de linha final. O prompt do autor passa a interpolar `frozenRule` quando `frozen`.
2. No mesmo ponto, função local `stopFrozen(diffs, who, tries, cmd, hint)`, com o comentário `// Restores the plan and stops.`. Ela absorve o bloco `if (diffs.length)` (`:2793-2805`):
   - só quando `cmd` não é vazio, chama o agente de restauração com o mesmo rótulo `E:plan-commit`, schema `S_COMMITTED`, `haiku`/`low` e o mesmo prompt, trocando o miolo depois de `RESTORE of the plan of deliverable ${E} (mechanical). ` por `${cmd}`;
   - `op('plan-frozen-tasks', ...)` com os textos de hoje, parametrizados:

```text
${who} for ${E} rewrote task(s) already committed on ${br}${tries}: ${list}
${hint} (committed: ...), or revert those task commits on ${br} first. The plan file ${AP.plan} was restored to its committed version[WARNING de hoje]; no task ran
```

   - retorna `fail('conteudo', ...)` com `${who} rewrote committed task(s) of the plan: ${list}`.
3. Autoria: `if (diffs.length) return stopFrozen(...)` com estes argumentos, que mantêm os textos atuais:

```text
who:   the owner instruction
tries: , in two author attempts
cmd:   The plan edit was refused and nothing is committed: restore the file to the committed version with this one command: git -C "${wt}" checkout -- ${AP.plan}
hint:  Reword the instruction in notes so that it only touches tasks not yet committed
```

4. Depois da linha `planBlobNow = planCommitted ? ...` (`:2809`): `planLoad.head = cm.head` (a recarga que vem em seguida, quando ocorre, sobrescreve com o mesmo HEAD).
5. Junto de `let planLoadErr = ''`: `let fixDiffs` e `const base`, que vale `{ plan: planLoad.plan, head: hd(planLoad.head) }` só quando `hasPlanFile && committedTasks.length`; não depende de nota.
6. Prompt do plan-fix: entre a linha `${fmt(iss)}` e `Every ac of the evidence list`, interpolar `frozenRule` quando há `base` (sem `base`, o prompt fica igual ao de hoje).
7. No callback, depois do teste de `again.ok` e antes de `planLoad = again`: com `base`, rodar `frozenTaskDiffs(base.plan, again.plan, committedTasks)`; com diferença, guardar em `fixDiffs` e retornar `null`.
8. Depois do `reviewLoop`, antes de `if (planLoadErr)`: com `fixDiffs`, `return stopFrozen(...)`. `cmd` só existe quando `base.head` não é vazio (vazio cai no aviso de C2):

```text
who:   the plan fix
tries: (vazio)
cmd:   Run: git -C "${wt}" checkout ${base.head} -- ${AP.plan} and then: git -C "${wt}" commit -m "${E}: plan restore" -m "${TRAILER}" -- ${AP.plan}
hint:  Answer the plan review in notes
```

**Tamanho.** Teto de 279.366 caracteres LF (R1 da spec). Uma simulação em memória deste desenho deu 279.287 (+721). Conferir com:

`node -e "console.log(require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js','utf8').replace(/\r\n/g,'\n').length)"`

Commit: `E77 T1: plan-fix confere tarefas commitadas`.

### Tarefa 2: Linha do operator.md e lacuna agy no README

1. `plugins/productivity-tools/skills/roadmap-release/references/operator.md:39`, substituir a linha inteira por:

```text
| `plan-frozen-tasks` | The owner instruction, or the plan fix of the plan review, rewrote tasks already committed on the branch; the plan file was restored. No task ran. | Reword `notes` to touch only uncommitted tasks (after a plan fix, answer the plan review there), or revert those task commits, then run again. |
```

2. `plugins/productivity-tools/README.md`, seção Open gaps (`:85`): trocar o ponto final do último item por `;` e acrescentar depois dele:

```text
  - in agy, the plan fix of the plan review does not check the committed tasks (C1, REQ-011): `roadmap-release-agy.py` checks them only in the plan authoring, and this half of the pair was not ported.
```

3. AC4 é ato do delegado (opus): conferir o README e citar no `log.md` do roadmap depois do merge; a tarefa não edita a pasta do roadmap.

Ao final, rodar o gate completo do card: `node tools/gate/linux-run.mjs`.

Commit: `E77 T2: operator.md e lacuna agy do plan-fix`.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E77",
  "title": "Correção do plano não reescreve tarefa commitada",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-8-0/",
  "constraints": [
    "Trabalhar só no worktree do card.",
    "Não editar a pasta do roadmap.",
    "Fora do escopo: porte agy (DEC-004), revisão final e fallback git log -p (E79), cover-unknown (E80), bump de versão (DEC-042).",
    "roadmap-release.js com no máximo 279366 caracteres LF (R1 da spec).",
    "Sem git reset nem reescrita de histórico; nenhuma chamada de agente nova no caminho feliz (DEC-008).",
    "Gate do card: node tools/gate/linux-run.mjs (DEC-037, DEC-038).",
    "Repositório público: nenhum caminho de perfil de usuário nos arquivos."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "Checagem de tarefas congeladas depois do plan-fix",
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
        "stopFrozen(diffs, who, tries, cmd, hint) -> resultado de fail('conteudo')"
      ],
      "consumes": [],
      "covers": [
        "AC1",
        "AC2",
        "AC3",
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
          "cmd": "node tools/gate/linux-run.mjs plugins/productivity-tools/skills/roadmap-release/workflow/*.test.mjs",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 2,
      "title": "Linha do operator.md e lacuna agy no README",
      "deps": [
        1
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/references/operator.md",
          "plugins/productivity-tools/README.md"
        ],
        "test": []
      },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": [
        "AC4"
      ],
      "testFirst": {
        "exempt": "só documentação; a linha do operator.md já é conferida por docs.test.mjs"
      },
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": {
        "ambiguity": 0,
        "reasoning": 0,
        "blast": 0,
        "verifiability": 1
      },
      "checks": [
        {
          "cmd": "node tools/gate/linux-run.mjs",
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
      "kind": "human",
      "command": null,
      "external": false,
      "externalDedupe": null,
      "blq": null
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Como nomear a função, as variáveis e o commit de restauração?",
      "decision": "stopFrozen, frozenRule, base e fixDiffs; assunto '<E>: plan restore' com o TRAILER; o mesmo rótulo plan-commit da autoria.",
      "basis": "O assunto não casa ^E<n> T<n>:, usado na contagem de committedTasks; reutilizar rótulo e prompt mantém o acréscimo dentro do teto (simulação: +721).",
      "alternative": "Rótulo próprio plan-restore e commit por arquivo de mensagem.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "O que acontece se o corretor não tiver commitado a correção recusada?",
      "decision": "O checkout restaura o arquivo, o commit sem mudança falha e a parada sai com o aviso de conferir o git status.",
      "basis": "O prompt do plan-fix manda commitar; o caso restante cai no aviso do C2 sem gastar caracteres com um condicional.",
      "alternative": "Commit condicionado à saída de git status --porcelain.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Como dividir o card e que comando usar nos checks?",
      "decision": "Uma tarefa de código com testes e uma de documentação; checks pelo gate Linux; as linhas de evidência mantêm o comando da tag verify da spec.",
      "basis": "Pedido de plano enxuto com no máximo 2 tarefas; DEC-037 e DEC-038; o comando da tag verify não pode ser trocado.",
      "alternative": "Uma tarefa única.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
