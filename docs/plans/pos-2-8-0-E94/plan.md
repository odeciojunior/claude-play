# Plano E94 -- Referências alinhadas ao código e checklist de paridade

Spec: `spec.md`, na mesma pasta. São três tarefas: o CLI do `test-extract.mjs`, os textos do roadmap-release com o checklist de paridade, e as referências do planner e do tracker com os gates do card. Todos os testes rodam no container Linux por `node tools/gate/linux-run.mjs` (DEC-037, DEC-038). `roadmap-release.js`, `roadmap-release-agy.py`, `coordinator.js` e `lib/` não mudam (DEC-050).

## Tarefas

### Tarefa 1: CLI do test-extract sem --exit

Arquivos: `plugins/productivity-tools/scripts/test-extract.mjs` e `plugins/productivity-tools/scripts/test-extract.test.mjs`.

1. Teste primeiro. Ao lado de `CLI imprime o JSON` (`test-extract.test.mjs:227-239`), acrescentar um teste que usa o mesmo preparo (pasta temporária, arquivo com `nada`) e confere dois casos:
   - `[script, f]`, sem `--exit`: `status` 0, `exit` `null` e `format` `unknown` (C2);
   - `[script, '--exit', '1', f]`, com o arquivo depois da opção: `exit` 1 (C1).
2. Rodar o arquivo de teste no container e ver o primeiro caso falhar.
3. Em `test-extract.mjs:420-422`, trocar o filtro do `file` por `a !== '--exit' && (i < 0 || k !== i + 1)`. `exit` continua `null` sem a opção, como `extractTests` já aceita (`test-extract.mjs:159-168`).
4. Rodar de novo e ver passar.
5. Commit: `fix(productivity-tools): CLI do test-extract lê o arquivo sem --exit (E94)`, sem a linha `Claude-Session`.

### Tarefa 2: Textos do roadmap-release e checklist de paridade

Arquivos: `config.md` e `operator.md` em `plugins/productivity-tools/skills/roadmap-release/references/`, `.claude/rules/workflows-and-lib.md`, `plugins/productivity-tools/README.md` e `plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs`.

1. Testes primeiro, em `docs.test.mjs`, com o `read` e o `SKILL` das linhas 15-19:
   - `config.md` contém `local copy` (R3 da spec);
   - o trecho de `operator.md` que vai do título `\n## Known limits` até o próximo `\n## ` (ou o fim) não contém `read exactly` e contém `starts with`;
   - `.claude/rules/workflows-and-lib.md`, lido pelo caminho do repositório como em `docs.test.mjs:137`, tem a seção `## Delivery checklist: roadmap-release.js`, e o texto dessa seção cita `roadmap-release-agy.py` e `Open gaps`;
   - o `README.md` do plugin não contém `no delivery checklist item checks the parity`.
2. Rodar `docs.test.mjs` no container e ver os testes novos falharem.
3. `config.md:61`: a comparação do clone passa a ser "with the copy it just measured (the cache copy when preflight runs from a plugin cache install; the local copy in the development loop, that is, the development tree, which is not the one loaded by name)". O aviso nomeia essa cópia como `cache` ou `local`, e a cópia carregada por nome é a do cache instalado, como em `scripts/preflight.mjs:386-396`. A frase seguinte, do clone acima de 524.288 bytes, não muda (`preflight.mjs:370`, `preflight.mjs:399`).
4. `operator.md:132`: "Same stop, except for the exact subject of the next row." passa a "Same stop, except for a subject that starts with the next row's." A spec cita essa célula como `operator.md:134`; o texto está hoje na linha 132, a de `awaiting person (effect unknown)`.
5. `operator.md:139`: trocar a última frase ("The two closing subjects are read exactly: ...") por: "The marks are read by the start of the subject, with the whole `E<n> T<m>` prefix: a subject that starts with `E<n> T<m>: external effect completed` closes the task even with text after it, such as the `, clears the awaiting-person mark` suffix the workflow writes. A task commit whose subject does not start with `E<n> T<m>` is not a mark." Referências de leitura: `workflow/roadmap-release.js:2974` e `:3045` (C3). `flow.test.mjs:6990` não muda.
6. `.claude/rules/workflows-and-lib.md`: acrescentar no fim a seção `## Delivery checklist: roadmap-release.js`, em inglês e no tom do arquivo, para todo entregável que muda o comportamento de `roadmap-release.js`, com três itens:
   - a spec ou a nota de entrega lista cada mudança e diz se `roadmap-release-agy.py` recebeu a mesma;
   - sem porte, a lacuna entra em Open gaps de `plugins/productivity-tools/README.md` (REQ-101, DEC-004);
   - os testes `roadmap-release-agy-*.test.mjs` rodam no gate do card (G10).
7. `plugins/productivity-tools/README.md:91`: apagar só o item "no delivery checklist item checks the parity between the `.js` and `.py` workflows;". `flow.test.mjs:5635-5636` prende outro item do mesmo bloco, que fica igual.
8. Rodar no container `docs.test.mjs`, `flow.test.mjs` e `independence.test.mjs` e ver passar.
9. Commit: `docs(productivity-tools): config.md, operator.md e checklist de paridade .js x .py (E94)`, sem a linha `Claude-Session`.

### Tarefa 3: Referências do planner e do tracker e gates do card

Arquivos: `plugins/productivity-tools/skills/roadmap-planner/references/formats.md` e `plugins/productivity-tools/skills/roadmap-tracker/references/events/09-revision.md`. Não há teste próprio: os critérios são de revisão do delegado, e os testes existentes de orçamento e de contrato guardam os dois arquivos.

1. Antes de escrever, medir as cargas dos eventos com `plugins/productivity-tools/scripts/prose-budget.test.mjs` no container (teto `TARGET_LF`, linha 126; teste `(b)`, linhas 216-225), atento aos eventos 2, 3, 9 e 17.
2. `formats.md:127` (§ 4): "Panel Evidence holds references only (SHAs, gate IDs, paths) plus the summary marker the tracker CLI writes, `+K SHAs in` or `em` followed by the list path; other counts and lists of resolved items belong in `log.md`." O marcador é o de `roadmap-tracker/scripts/roadmap.mjs:756-762`, aceito em `roadmap-tracker/references/events.md:33`. A linha cresce menos de 120 bytes.
3. `formats.md:262` (§ 5): "never with `;` or a word such as `and` or `e`" passa a "never with `;`, `+` or a connector word (`and`, `e`, `or`, `ou`)", e "refuse the word with `evidence-connector`" passa a "refuse it with `evidence-connector`". O resto da frase fica. Não citar ID de DEC no arquivo. Referência: `proseConnector` em `plugins/productivity-tools/scripts/spec-tool.mjs:174`.
4. `09-revision.md`: logo depois da linha 8, na lista "Review before proposing", acrescentar "- In-force decisions of Origin `executor` with Contradicts `-`, ratified since the last strategy version and not yet cited by it: list them in `Absorbs`." A frase de regeneração (linha 35 antes da mudança) não muda. Os acréscimos dos passos 3 e 4 somam menos de 400 bytes LF.
5. Rodar no container os dois `prose-budget.test.mjs` (o de `scripts/` e o de `roadmap-planner/scripts/`) e `check-roadmap.test.mjs`, que lê `formats.md`.
6. Commit: `docs(productivity-tools): marcador de resumo, conectores e DEC ratificada na revisão (E94)`, sem a linha `Claude-Session`.
7. Gates do card, depois do commit: G2, G5 (só confirmação) e G10, a suíte inteira no container.

A revisão do delegado (opus) dos critérios AC2, AC3, AC4, AC5 e AC7, citada no `log.md` do roadmap, fica com quem orquestra o card; nenhuma tarefa edita a pasta do roadmap.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E94",
  "title": "Referências alinhadas ao código e checklist de paridade",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-8-0/",
  "constraints": [
    "Trabalhar somente no worktree do card, na branch e94-referencias.",
    "Testes rodam no container Linux: node tools/gate/linux-run.mjs seguido do glob ou arquivo entre aspas (DEC-037, DEC-038).",
    "roadmap-release.js, roadmap-release-agy.py, agy-bridge.py, coordinator.js e lib/ não mudam (DEC-050, DEC-004).",
    "Não mudar mensagens de erro do spec-tool.mjs nem do plan-tool.mjs.",
    "Não citar ID de DEC de outro roadmap em formats.md.",
    "Repositório público: nenhum caminho de perfil de usuário nem nome de outro projeto em arquivo algum.",
    "Não rodar o CLI agy nem nada pago.",
    "Não editar a pasta do roadmap.",
    "Mensagens de commit sem a linha Claude-Session.",
    "Gates do card: G10, G2 e G5."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "CLI do test-extract sem --exit",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/scripts/test-extract.mjs"
        ],
        "test": [
          "plugins/productivity-tools/scripts/test-extract.test.mjs"
        ]
      },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": [
        "AC1",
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
        "reasoning": 0,
        "blast": 0,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/scripts/test-extract.test.mjs\"",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 2,
      "title": "Textos do roadmap-release e checklist de paridade",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/references/config.md",
          "plugins/productivity-tools/skills/roadmap-release/references/operator.md",
          ".claude/rules/workflows-and-lib.md",
          "plugins/productivity-tools/README.md"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs"
        ]
      },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": [
        "AC2",
        "AC6",
        "AC7",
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
        "verifiability": 1
      },
      "checks": [
        {
          "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/scripts/independence.test.mjs\"",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 3,
      "title": "Referências do planner e do tracker e gates do card",
      "deps": [
        1,
        2
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-planner/references/formats.md",
          "plugins/productivity-tools/skills/roadmap-tracker/references/events/09-revision.md"
        ],
        "test": []
      },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": [
        "AC3",
        "AC4",
        "AC5"
      ],
      "testFirst": {
        "exempt": "só prosa de referência; os critérios são de revisão do delegado e os testes existentes de orçamento e de contrato guardam os dois arquivos"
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
          "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/scripts/prose-budget.test.mjs\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/skills/roadmap-planner/scripts/prose-budget.test.mjs\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.test.mjs\"",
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
      "command": "node --test plugins/productivity-tools/scripts/test-extract.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "human",
      "command": null,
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
      "kind": "human",
      "command": null,
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC5",
      "kind": "human",
      "command": null,
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC6",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC7",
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
      "question": "Como o card se divide em no máximo três tarefas?",
      "decision": "Tarefa 1 com o CLI do test-extract; tarefa 2 com tudo que o docs.test.mjs prende (config.md, operator.md, regra e README); tarefa 3 com formats.md, 09-revision.md e os gates do card.",
      "basis": "O dono pediu no máximo três tarefas; assim docs.test.mjs fica numa tarefa só e a tarefa sem teste próprio fica isolada. O aviso task-too-wide da tarefa 2 (cinco arquivos, quase todos de prosa) é aceito.",
      "alternative": "Separar o checklist de paridade numa quarta tarefa, para nenhuma passar de quatro arquivos.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Com que comando os testes e a evidência rodam, já que a spec cita node --test?",
      "decision": "Os checks das tarefas usam node tools/gate/linux-run.mjs com o arquivo entre aspas, que roda o node --test do mesmo arquivo no container; as linhas de evidência repetem o comando da marca da spec.",
      "basis": "Instrução do dono para este card, DEC-037 e DEC-038; o plan-tool exige na evidência o mesmo comando da marca (evidence-command-differs).",
      "alternative": "node --test direto no Windows também nos checks.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "A célula que a spec cita como operator.md:134 é qual?",
      "decision": "A que contém o texto 'Same stop, except for the exact subject of the next row.', hoje na linha 132.",
      "basis": "A leitura do arquivo mostra a frase na linha 132; a linha 134 é a de 'external effect completed'. O texto citado pela spec identifica a célula.",
      "alternative": "Editar a linha 134.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
