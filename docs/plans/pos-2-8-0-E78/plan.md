# Plano E78 -- Decisão do dono gravada como do dono em approve-ruling e human-input

**Roadmap:** docs/plans/roadmap-pos-2-8-0/

Uma só tarefa. Trabalhar só no worktree do card (`e78`); os caminhos abaixo são relativos à raiz do repositório.

Medição do tamanho (caracteres LF de `roadmap-release.js`): 279.309 antes; com os textos exatos abaixo, simulados em memória, 279.393 (+84). Teto do ruling R1 da spec: 279.559 (+250).

Paridade com `tools/measure/arms`: conferido; nenhum braço espelha `DECIDE` nem os textos de `approve-ruling` e `human-input` (são textos de ação ao operador, não prompts de agente). `tools/measure/fixtures/` guarda cópia congelada do workflow e não muda. Não há mudança em `tools/`.

## Tarefas

### Tarefa 1: Passo único de registro da decisão do dono

Arquivos: `W = plugins/productivity-tools/skills/roadmap-release/workflow`.

**1. Testes primeiro, em `W/flow.test.mjs`.**

- Em `assertDecideStep` (bloco E58), acrescentar a asserção de que `act.doNow` casa `/To keep the registered decision, cite its DEC id in notes\./`.
- Logo depois do teste `AC7: a costly irreversible ruling stops after the spec commit without writing the plan`, acrescentar testes `E78`:
  - AC1, parada: com o mesmo `over` de ruling caro e irreversível do `AC7`, o `doNow` de `approve-ruling` casa `/To refuse, first record the owner's decision with the roadmap-tracker/`, `/docs\/plans\/roadmap-x\/decisions\.md on integracao\/x and commit it/`, `/a DEC of origin user/`, `/Contradicts field naming any DEC it goes against/` e `/citing that DEC in notes/`; `resumeWith` segue sem `approveRulings`.
  - AC1, retomada: com notes citando a DEC registrada (molde de `E58 AC1: a resume citing the recorded DEC`, com `recordRuns`), nenhum comando de registro traz `add-decision`.
  - AC2, parada: com `specWith({ needsPerson: [np({ id: 'H1', what: 'key', blocking: true })] })`, o `doNow` de `human-input` casa `/for a decision, first record the owner's decision with the roadmap-tracker/`, `/a DEC of origin user/` e `/Never put a secret in notes/`; `resumeWith.notes.E1` segue `<owner answer>`.
  - AC2, retomada: com notes citando a DEC, nenhum `add-decision`.
  - Em `references/operator.md`, as linhas `human-input` e `approve-ruling` casam `/roadmap-tracker/`, `/origin `user`/`, `/commit/` e `/citing that DEC in `notes`/`.
- Rodar `node --test W/flow.test.mjs` e ver os testes novos de texto falharem (os de retomada já passam: são guarda).

**2. `W/roadmap-release.js`, três trocas de texto exato.**

a) Substituir a linha `const DECIDE = ...` (o comentário acima dela fica) por estas duas linhas:

```js
const OWNER_DEC = `first record the owner's decision with the roadmap-tracker in ${RM}decisions.md on ${TARGET} and commit it: a DEC of origin user, its Contradicts field naming any DEC it goes against, the replaced DEC marked as superseded by it. Then run again citing that DEC in notes. This run records only executor decisions: one given only in notes would be recorded as the executor's, pending ratification.`
const DECIDE = `To keep the registered decision, cite its DEC id in notes. To change it, ${OWNER_DEC}`
```

b) No `op('human-input', E, ...)` do bloco `stopsOfKind('humano')`, o terceiro argumento, hoje `'Provide the data (or the decision) and run again passing the answer in notes. Never put a secret in notes: set an environment variable and name it'`, vira:

```js
`Provide the data and run again passing it in notes; for a decision, ${OWNER_DEC} Never put a secret in notes: set an environment variable and name it`
```

c) No `doNow` de `op('approve-ruling', ...)`, o trecho `To refuse, pass the decision in notes. The resume args leave approveRulings out on purpose` vira:

```js
To refuse, ${OWNER_DEC} The resume args leave approveRulings out on purpose
```

Não mudar `DECIDE_NOTES`, os `resumeWith`, as ações `human-input` de tarefa externa nem o `.py`.

**3. `plugins/productivity-tools/skills/roadmap-release/references/operator.md`, três linhas da tabela.**

- `decision`: `To keep the DEC, say so in `notes` and run again.` vira `To keep the DEC, cite its id in `notes` and run again.`; o resto da linha fica.
- `human-input`: a terceira coluna vira `Provide data in `notes`. For a decision, first record it with the roadmap-tracker in `decisions.md` on the target and commit it there (origin `user`, Contradicts naming any DEC it goes against, the replaced DEC marked superseded), then run again citing that DEC in `notes`. For an open launch (the `doNow` names an empty commit) write that commit instead.`
- `approve-ruling`: a frase final `To refuse, answer in `notes`.` vira `To refuse, first record the owner's decision with the roadmap-tracker in `decisions.md` on the target and commit it there (origin `user`, Contradicts naming any DEC it goes against, the replaced DEC marked superseded), then run again citing that DEC in `notes`.`

**4. `plugins/productivity-tools/README.md`, seção Open gaps.** O item `  - the owner's choice is recorded as a ruling of the executor (#32);` vira:

```markdown
  - in agy, `approve-ruling` and `human-input` still ask for the decision only in notes, and the decision stop (`roadmap-release-agy.py`) neither tells to record it through the roadmap-tracker nor asks for the DEC id (C2, #32): this half of the pair was not ported (DEC-004);
```

**5. Conferir.** Rodar os checks da tarefa; o teste de tamanho em `discovery-slices.test.mjs` deve passar e o arquivo deve medir 279.393 caracteres LF (máximo 279.559; passar 20% do teto de +250 volta ao delegado, conforme R1). Não rodar a suíte inteira no Windows: o gate do card é `node tools/gate/linux-run.mjs`. Sem bump de versão (branch de feature).

**6. Commit.** `fix(roadmap-release): E78 decisão do dono gravada como do dono em approve-ruling e human-input`.

**AC3 (humano).** Depois do merge, o delegado (opus) confere o item novo em `plugins/productivity-tools/README.md` e cita no `log.md` do roadmap; a tarefa não edita a pasta do roadmap.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E78",
  "title": "Decisão do dono gravada como do dono em approve-ruling e human-input",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-8-0/",
  "constraints": [
    "Não editar a pasta do roadmap.",
    "roadmap-release.js fica em no máximo 279.559 caracteres LF (R1 da spec).",
    "Não portar ao agy, não dividir o .js, não mudar prompt de agente nem tools/measure.",
    "Não rodar a suíte inteira no Windows; o gate do card é node tools/gate/linux-run.mjs."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "Passo único de registro da decisão do dono",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js",
          "plugins/productivity-tools/skills/roadmap-release/references/operator.md",
          "plugins/productivity-tools/README.md"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs"
        ]
      },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": ["AC1", "AC2", "AC3", "AC4", "C1", "C2"],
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
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/discovery-slices.test.mjs",
          "expect": "exit 0"
        },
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
      "kind": "human",
      "command": null,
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
      "question": "Como o texto único trata a coluna Contradiz quando a recusa ou a decisão não contraria DEC alguma?",
      "decision": "OWNER_DEC pede o campo Contradicts nomeando qualquer DEC que a decisão contrarie (naming any DEC it goes against), sem citar a flag da CLI.",
      "basis": "O mesmo texto serve às três ações; em approve-ruling e human-input pode não haver DEC contrariada.",
      "alternative": "Exigir sempre uma DEC contrariada, ou citar add-decision --contradicts no texto.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
