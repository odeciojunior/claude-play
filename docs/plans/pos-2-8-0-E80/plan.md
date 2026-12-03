# Plano E80 -- Plano antigo recusado com a causa certa

**Roadmap:** docs/plans/roadmap-pos-2-8-0/

Duas tarefas: a primeira cobre o `plan-coordinator` (AC1) sem tocar o `.js` e registra a lacuna agy (AC4); a segunda cobre o `roadmap-release` e o `leanEmit` (AC2, AC3). Os rulings R1 a R4 do spec valem como estão. Caminhos abaixo são relativos à raiz do worktree do card; todo comando roda nela. Nenhum teste é removido.

## Tarefas

### Tarefa 1: progress.mjs diz a regra que recusou o plano antigo

1. Em `plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs`, escrever o teste novo: depois do `init`, a evidência de AC1 do plano vira `node --test a.test.mjs and node --test b.test.mjs`; `next` devolve `ask` com `evidence-connector` na pergunta e o `read` assinado traz `planAsk` com o mesmo código, não `plan-changed`. Ver falhar.
2. Em `progress.mjs`, `invalidPlanAsk(errors)` passa a reconhecer, além de `id-invalid` no topo, os códigos `evidence-connector` e `external-test-first`, no topo ou dentro de `spec-invalid.inner` (R1). Para eles a pergunta diz que o plano não passa numa regra nova do check, lista até 3 códigos com a mensagem e manda corrigir `plan.md` (ou `spec.md`), rodar `init --restart` e relançar sem answers. A pergunta continua curta (cabe no read assinado). O texto de `id-invalid` não muda (C2). Os demais erros do check seguem `plan-changed`, com os testes existentes intactos.
3. Atualizar o comentário acima de `invalidPlanAsk` e o parágrafo de `plan-changed` em `plugins/productivity-tools/skills/plan-coordinator/references/state.md`, citando as regras novas ao lado do id fora da regra.
4. AC4: em Open gaps de `plugins/productivity-tools/README.md`, um item novo em inglês: in agy, `plan_load_fail` still turns a plan refused by a new plan-tool rule into an infra failure and the frozen comparison still counts `covers` (C4); this half of the pair was not ported (DEC-004). Não tocar `roadmap-release-agy.py` nem `coordinator.js`.
5. Ver os testes passarem e commitar com prefixo `E80 T1:`.

### Tarefa 2: roadmap-release classifica a recusa por regra e libera covers no congelado

Teste antes do código, na ordem AC2, AC3.

1. AC2, teste em `flow.test.mjs`: plano reusado sem nota cuja carga sai com `emitExit: 1` e `checkStdout` em JSON de check com `evidence-connector`. Esperado: `failKind` `conteudo`, nenhuma op `infra`, o `doNow` não traz "Run again (the stages reuse", e das cargas do plano só roda `E1:plan-load1`. O teste existente de `checkPlanLoad` com `ERR x` (sem JSON) continua sem `rule` (C1).
2. AC2, código em `roadmap-release.js`:
   - `checkPlanLoad`: com `emitExit !== 0`, ler `checkStdout` como o JSON de `plan-tool check --json`; com `errors` não vazio, devolver `{ ok: false, rule: true, why }` com os códigos (R2). Sem JSON, sem `errors` ou sem `emitExit`, o resultado fica como hoje (C1).
   - `load3`: devolver o resultado de imediato quando `v.ok || v.rule`; esgotadas as tentativas, segue como hoje. A carga do spec (`checkSpecLoad`) não muda.
   - `planLoadFail`: recebe o resultado da carga. Com `rule`, `fail('conteudo', 'plan refused by a plan-tool rule (<códigos>): ...')`; sem `rule`, `fail('infra', ...)` com o texto de hoje. Todas as chamadas passam o objeto, e `planLoadErr` guarda o objeto.
   - Não acrescentar, remover nem reordenar chamada contada do caminho feliz (DEC-008).
3. AC3, testes: em `plugins/productivity-tools/scripts/plan-tool.test.mjs`, `authored` do `leanEmit` não muda quando só `covers` muda (o teste DEC-640 de `checks` e `produces` segue). Em `flow.test.mjs`, execução com plano no branch, nota e tarefa 1 commitada cujo `covers` cita AC2 que o spec novo removeu: a tarefa sem AC2 passa sem `plan-frozen-tasks`; a variante cuja carga depois do autor cai em `cover-unknown` termina `conteudo`, não `infra`. Mudança de texto ou de checks em tarefa commitada continua acusada (C3).
4. AC3, código: em `plan-tool.mjs`, tirar `covers` do hash `authored` de `leanEmit` e ajustar o comentário acima da função; em `roadmap-release.js`, `authoredTask` passa a ignorar `covers` e `frozenRule` acrescenta que uma tarefa commitada só pode mudar `covers` para tirar um id que o spec não tem mais (R3). Nenhuma outra regra do congelamento afrouxa (DEC-013).
5. Tamanho: `roadmap-release.js` fica em no máximo 279.900 caracteres LF (R4; 279.543 em `a9a6dad`). O segundo check mede; se passar, encurtar o texto novo. Não dividir o arquivo (DEC-023).
6. Embed: nenhuma mudança em `plugins/productivity-tools/lib/` é prevista; o check `embed.mjs --check` nos 4 alvos confirma que os blocos embutidos seguem iguais. Não editar dentro de blocos `<embed>`.
7. Commitar com prefixo `E80 T2:` e rodar o gate do card, `node tools/gate/linux-run.mjs` (DEC-037, DEC-038); a suíte inteira não roda no Windows.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E80",
  "title": "Plano antigo recusado com a causa certa",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-8-0/",
  "constraints": [
    "Não editar a pasta do roadmap.",
    "Trabalhar só no worktree do card.",
    "Não acrescentar, remover nem reordenar chamada contada do caminho feliz (DEC-008).",
    "roadmap-release.js com no máximo 279.900 caracteres LF (R4); não dividir o arquivo (DEC-023).",
    "Não portar para o agy (DEC-004).",
    "Repositório público: nenhum caminho de perfil de usuário em arquivo versionado.",
    "Gate do card: node tools/gate/linux-run.mjs."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "progress.mjs diz a regra que recusou o plano antigo",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/plan-coordinator/scripts/progress.mjs",
          "plugins/productivity-tools/skills/plan-coordinator/references/state.md",
          "plugins/productivity-tools/README.md"
        ],
        "test": [
          "plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs"
        ]
      },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": ["AC1", "AC4", "C2"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 0, "reasoning": 1, "blast": 0, "verifiability": 0 },
      "checks": [
        { "cmd": "node --test plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs", "expect": "exit 0" }
      ]
    },
    {
      "n": 2,
      "title": "roadmap-release classifica a recusa por regra e libera covers no congelado",
      "deps": [1],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js",
          "plugins/productivity-tools/scripts/plan-tool.mjs"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
          "plugins/productivity-tools/scripts/plan-tool.test.mjs"
        ]
      },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": ["AC2", "AC3", "C1", "C3"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 0, "reasoning": 1, "blast": 1, "verifiability": 0 },
      "checks": [
        { "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs plugins/productivity-tools/scripts/plan-tool.test.mjs", "expect": "exit 0" },
        { "cmd": "node -e \"const n=require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js','utf8').replace(/\\r\\n/g,'\\n').length;console.log(n);process.exit(n<=279900?0:1)\"", "expect": "exit 0" },
        { "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js", "expect": "exit 0" },
        { "cmd": "node tools/gate/linux-run.mjs", "expect": "exit 0" }
      ]
    }
  ],
  "evidence": [
    { "ac": "AC1", "kind": "test", "command": "node --test plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs", "external": false, "externalDedupe": null, "blq": null },
    { "ac": "AC2", "kind": "test", "command": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs", "external": false, "externalDedupe": null, "blq": null },
    { "ac": "AC3", "kind": "test", "command": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs", "external": false, "externalDedupe": null, "blq": null },
    { "ac": "AC4", "kind": "human", "command": null, "external": false, "externalDedupe": null, "blq": null }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Como dividir o card no teto de 2 tarefas pedido pelo dono?",
      "decision": "Tarefa 1 com o progress.mjs e a linha de Open gaps (AC1, AC4); tarefa 2 com roadmap-release.js e leanEmit (AC2, AC3).",
      "basis": "O progress.mjs não toca o .js; AC2 e AC3 mudam os mesmos arquivos e a variante cover-unknown de AC3 depende de AC2; a linha do README vai na tarefa 1 para nenhuma tarefa passar de 4 arquivos.",
      "alternative": "Uma tarefa por critério.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
