# Plano E157 -- Marcador ou curinga em files é recusado no check do plano

Spec: `docs/plans/pos-2-15-2-E157/spec.md`. Todos os caminhos são relativos à raiz do repositório. O card E147 também edita `plugins/productivity-tools/scripts/plan-tool.mjs` e entra antes deste: localize o código pelo nome da função, os números de linha são os da base atual e podem ter andado.

São duas tarefas, em ordem: primeiro a regra no `check` (Tarefa 1), depois a pergunta de regra nova no coordenador (Tarefa 2), cujo teste de `file-placeholder` depende da regra existir. Em cada uma, o teste que falha vem antes do código. Nenhum teste é removido.

## Tarefas

### Tarefa 1: Erro file-placeholder no check do plano

Cobre AC1, AC4, C1 e C2 (decisão R1 do spec).

1. Em `plugins/productivity-tools/scripts/plan-tool.test.mjs`, escrever três testes no estilo de `test('roadmap-edit', ...)` (`plan-tool.test.mjs:638`), com os auxiliares `mutate` (`:84`), `check`, `find` (`:95`) e `codes` (`:374`):
   - `E157: plan-tool check rejects a placeholder or a glob in files`: para cada um de `<`, `>`, `*` e `?` e para cada tipo `create`, `modify` e `test`, acrescentar um caminho com o caractere à lista da tarefa; `codes(r)` é exatamente `['file-placeholder']` e o `ref` é o da tarefa.
   - `E157: brackets, parentheses and $ in a file name are accepted`: `src/[id]/page.tsx`, `app/(grupo)/a.ts` e `a$b.md` nos três tipos, sem `file-placeholder`, `field-type` nem `field-missing`; no mesmo teste, o controle positivo de um caminho recusado (como `assertRoadmapReadRefused`, `plan-tool.test.mjs:657`).
   - `E157 C2: a placeholder in writes is accepted`: `docs/relatorio-<AAAAMMDD>.md` só em `writes`, sem `file-placeholder`; com o mesmo controle positivo em `files`.
2. Ver falhar: `node --test --test-name-pattern 'E157' plugins/productivity-tools/scripts/plan-tool.test.mjs`.
3. Em `checkTaskSchema` (`plugins/productivity-tools/scripts/plan-tool.mjs:70`), no bloco `// files` (`:99-117`): para cada tipo de `FILE_KINDS` (`:21`) cuja lista passa em `isStrList`, cada caminho que casa com `/[<>*?]/` gera `err('file-placeholder', ref, ...)`, um erro por caminho. `writes` não é conferido. A mensagem, em português, nomeia `files.<tipo>` e o caminho logo no começo (a pergunta do coordenador corta a mensagem em 100 caracteres, ver `invalidPlanAsk`), diz que o commit usa o nome literal, então marcador ou curinga nunca casa, e manda usar nome fixo (a data vai no conteúdo do arquivo).
4. Ver passar o arquivo de teste inteiro e conferir que o exemplo `plugins/productivity-tools/scripts/fixtures/plan-tool/plan.md` continua com 0 erros, sem mudar o exemplo.

Colchetes, parênteses e `$` continuam aceitos. Não vira aviso (DEC-009).

### Tarefa 2: Pergunta de regra nova para estado antigo

Cobre AC2, AC3, AC5 e C3 (decisão R2 do spec).

1. Em `plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs`, escrever dois testes copiando a forma do teste de `test-first-no-test` (`progress.test.mjs:1006`: `withSandbox`, `init`, edição do plano, `next --json`, `read --nonce N --json`, estado intacto byte a byte), cada um com `assert.match` ou `assert.ok` provando que a edição do plano encontrou o texto a trocar:
   - `E157: an old state whose plan has a placeholder gets the new-rule question, not plan-changed`: trocar `src/store.mjs` em `files.create` do plano do sandbox por um caminho com `<AAAAMMDD>`; exigir `action: 'ask'`, a pergunta com `regra nova do check (file-placeholder: `, `planChanged` verdadeiro, `planAsk` com `file-placeholder` e menos de 600 caracteres.
   - `E157: an old state whose plan reads the roadmap folder gets the new-rule question (evidence-roadmap-folder)`: trocar a evidência `node --test tests/e1.test.mjs` por `grep -c x docs/plans/roadmap-exemplo/log.md`; mesmas asserções com `evidence-roadmap-folder`. A troca também gera `evidence-command-differs`, que não é regra nova e não impede a pergunta.
2. Ver falhar: `node --test --test-name-pattern 'E157' plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs`.
3. Em `plugins/productivity-tools/skills/plan-coordinator/scripts/progress.mjs:137`, a linha passa a ser `const NEW_RULES = ['evidence-connector', 'external-test-first', 'test-first-no-test', 'dep-forward', 'evidence-roadmap-folder', 'file-placeholder'];`. `invalidPlanAsk` e `planChanged` não mudam.
4. Em `plugins/productivity-tools/skills/plan-coordinator/references/state.md:63`, acrescentar `evidence-roadmap-folder` e `file-placeholder` à lista entre parênteses, antes de "at the top"; o resto da frase não muda.
5. Ver passar, rodar o portão G1 inteiro (inclui `independence.test.mjs`, `encoding.test.mjs`, `copy-budget.test.mjs` e os testes de teto de tamanho) e conferir que `coordinator.js`, `lib/progress-state.mjs` e a pasta do roadmap não mudaram. Não rodar o G1 no WSL e no Windows ao mesmo tempo.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E157",
  "title": "Marcador ou curinga em files é recusado no check do plano",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-15-2/",
  "constraints": [
    "Não editar plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js nem plugins/productivity-tools/lib/progress-state.mjs.",
    "Não subir teto de tamanho nenhum.",
    "Não editar a pasta docs/plans/roadmap-pos-2-15-2/.",
    "file-placeholder é erro, nunca aviso (DEC-009).",
    "O repositório é público: só caminhos relativos à raiz, nenhum caminho de pasta pessoal.",
    "Comparação com commit base usa git merge-base release/pos-2.15.2 HEAD, nunca main.",
    "O portão de testes é o G1: node --test \"plugins/**/*.test.mjs\" \".claude/hooks/*.test.mjs\" \"tools/**/*.test.mjs\"."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "Erro file-placeholder no check do plano",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/scripts/plan-tool.mjs"
        ],
        "test": [
          "plugins/productivity-tools/scripts/plan-tool.test.mjs"
        ]
      },
      "writes": [],
      "score": {
        "ambiguity": 0,
        "reasoning": 1,
        "blast": 1,
        "verifiability": 0
      },
      "produces": [
        "check: erro file-placeholder, ref T<n>, um por caminho de files com <, >, * ou ?"
      ],
      "consumes": [],
      "covers": [
        "AC1",
        "AC4",
        "C1",
        "C2"
      ],
      "testFirst": true,
      "checks": [
        {
          "cmd": "grep -c 'E157' plugins/productivity-tools/scripts/plan-tool.test.mjs && node --test --test-name-pattern 'E157' plugins/productivity-tools/scripts/plan-tool.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/scripts/plan-tool.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/productivity-tools/scripts/plan-tool.mjs check plugins/productivity-tools/scripts/fixtures/plan-tool/plan.md --spec plugins/productivity-tools/scripts/fixtures/spec-tool/spec.md",
          "expect": "exit 0, 0 erros"
        }
      ],
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false
    },
    {
      "n": 2,
      "title": "Pergunta de regra nova para estado antigo",
      "deps": [
        1
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/plan-coordinator/scripts/progress.mjs",
          "plugins/productivity-tools/skills/plan-coordinator/references/state.md"
        ],
        "test": [
          "plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs"
        ]
      },
      "writes": [],
      "score": {
        "ambiguity": 0,
        "reasoning": 1,
        "blast": 1,
        "verifiability": 0
      },
      "produces": [],
      "consumes": [
        {
          "task": 1,
          "sig": "check: erro file-placeholder, ref T<n>, um por caminho de files com <, >, * ou ?"
        }
      ],
      "covers": [
        "AC2",
        "AC3",
        "AC5",
        "C3"
      ],
      "testFirst": true,
      "checks": [
        {
          "cmd": "grep -c 'E157' plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs && node --test --test-name-pattern 'E157' plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "grep -c 'file-placeholder' plugins/productivity-tools/skills/plan-coordinator/scripts/progress.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "grep -c 'evidence-roadmap-folder.*file-placeholder.*at the top' plugins/productivity-tools/skills/plan-coordinator/references/state.md",
          "expect": "exit 0"
        },
        {
          "cmd": "git diff --exit-code --stat \"$(git merge-base release/pos-2.15.2 HEAD)\" -- plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/lib/progress-state.mjs docs/plans/roadmap-pos-2-15-2",
          "expect": "exit 0, sem diferenças"
        },
        {
          "cmd": "node --test \"plugins/**/*.test.mjs\" \".claude/hooks/*.test.mjs\" \"tools/**/*.test.mjs\"",
          "expect": "exit 0"
        }
      ],
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false
    }
  ],
  "evidence": [
    {
      "ac": "AC1",
      "kind": "test",
      "command": "grep -c 'E157' plugins/productivity-tools/scripts/plan-tool.test.mjs && node --test --test-name-pattern 'E157' plugins/productivity-tools/scripts/plan-tool.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "test",
      "command": "grep -c 'E157' plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs && node --test --test-name-pattern 'E157' plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC3",
      "kind": "test",
      "command": "grep -c 'file-placeholder' plugins/productivity-tools/skills/plan-coordinator/scripts/progress.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC4",
      "kind": "test",
      "command": "node plugins/productivity-tools/scripts/plan-tool.mjs check plugins/productivity-tools/scripts/fixtures/plan-tool/plan.md --spec plugins/productivity-tools/scripts/fixtures/spec-tool/spec.md",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC5",
      "kind": "test",
      "command": "node -e \"const o=require('child_process').execFileSync('git',['diff','--name-only','productivity-tools--v2.15.2','--','plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js','plugins/productivity-tools/lib/progress-state.mjs']).toString();console.log(o?o:'coordinator.js e progress-state.mjs sem mudanca');process.exit(o?1:0)\"",
      "external": false,
      "externalDedupe": null,
      "blq": null
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Como dividir o trabalho em tarefas?",
      "decision": "Duas tarefas: a regra no plan-tool com seus testes; depois NEW_RULES, a frase de references/state.md e os testes do progress.mjs, com o G1 ao fim.",
      "basis": "O teste de file-placeholder em progress.test.mjs só fica verde com a regra no check já presente, e cada tarefa termina com os próprios testes passando; a nota do dono pede no máximo duas.",
      "alternative": "Uma tarefa única com todos os testes primeiro.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Algum plano ou teste existente declara <, >, * ou ? em files e passaria a ser recusado?",
      "decision": "Não: a regra entra sem ajustar fixture nem teste existente.",
      "basis": "Varredura na redação deste plano dos arquivos versionados: 115 blocos de dados com tasks e as listas literais create, modify e test dos .mjs e .js, sem nenhuma ocorrência.",
      "alternative": "Prever na Tarefa 1 a correção de fixtures afetadas.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Contra qual base as verificações de arquivo intocado comparam?",
      "decision": "A verificação da Tarefa 2 compara com git merge-base release/pos-2.15.2 HEAD; a evidência do AC5 fica copiada exatamente do spec, contra a tag productivity-tools--v2.15.2.",
      "basis": "A nota do dono fixa o merge-base para verificações contra commit base e manda copiar cada comando {verify} do spec sem alteração.",
      "alternative": "Usar só a comparação com a tag.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
