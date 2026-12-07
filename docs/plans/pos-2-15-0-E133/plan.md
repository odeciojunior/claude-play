# Plano E133 -- run-batch recusa --work contaminado e grava o lote completo

**Roadmap:** docs/plans/roadmap-pos-2-15-0/

Spec: `spec.md` (mesma pasta). Todas as tarefas rodam no worktree do entregável `/home/odecio/projects/claude-play-wt/E133`, branch `feat/E133`, antes do merge; nenhuma precisa do alvo nem do worktree de integração. Nenhuma tarefa é externa, nenhuma precisa de navegador e nenhuma usa trava (nenhuma configurada). Os commits de cada tarefa começam com `E133 T<n>:`; quem chama faz o commit. Um comando simples por chamada: sem heredoc, sem laço, sem `&&` nem `;` nos comandos que o executor roda (os comandos de evidência com `&&` vêm literalmente das tags `{verify: ...}` da spec e são mantidos).

Restrições do roadmap que valem em todas as tarefas: não rodar `run-batch.mjs`, `run-baseline.mjs`, `run-trigger.mjs`, `sonda-*.mjs` nem `claude -p` (BLQ-1, REQ-038); todos os testes usam `exec` falso. Não editar `coordinator.js` nem qualquer arquivo do plugin (DEC-007), nem a pasta `docs/plans/roadmap-pos-2-15-0/`. Não rodar G1 junto com G7 ou G8 (porta 48731; G7 e G8 ficam retidos nesta rodada por ordem do dono).

As três peças mexem no mesmo par de arquivos (`tools/measure/run-batch.mjs`, `tools/measure/run-batch.test.mjs`) e por isso correm em série, na ordem do card: T1.5, T1.4, T1.1.

## Tarefas

### Tarefa 1: Tirar o literal antigo de final-review (T1.5)

Teste primeiro: em `tools/measure/run-batch.test.mjs`, um teste novo com nome que começa por `pos-2.15.0 T1.5`. Ele pega o mesmo texto de workflow `wf` que os testes de final-review já carregam (perto de `tools/measure/run-batch.test.mjs:3190-3212`), troca o literal novo pelo antigo (`decide: !/DEC-\d/.test(noteE)`) dentro da chamada `reviewLoop('final',` e confere que `checkLoopWorkflow(text, 'final-review')` lança `UsageError` com `options drift`. Ver falhar (hoje o `literals` de `tools/measure/run-batch.mjs:985` aceita o antigo).

Implementação: na entrada `final-review` do `STAGE_CALL` (`tools/measure/run-batch.mjs:981-986`) deixar só `literal` (o novo, igual a `plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js:2634`, que só é lido), sem `literals`; apagar o comentário da linha 979 que pede a remoção. `checkLoopWorkflow` (`tools/measure/run-batch.mjs:1021`) não muda. Ver passar, mais `tools/measure/review-loop.test.mjs`, que chama `checkLoopWorkflow(WF, 'final-review')` (`tools/measure/review-loop.test.mjs:168` e `:337`).

Commit: `E133 T1: run-batch deixa de aceitar o literal antigo de final-review`.

### Tarefa 2: seedDefect e withClaudeMd no aggregate.json (T1.4)

Teste primeiro: `pos-2.15.0 T1.4` em `tools/measure/run-batch.test.mjs`, com `setup()` e `makeFake()` (`tools/measure/run-batch.test.mjs:22` e `:54`) e o mesmo formato de chamada de `tools/measure/run-batch.test.mjs:5632` (`variant: 'completo', runs: 1, seedDefect: 'code-points', withClaudeMd: true`, `exec: fake.exec`). Confere `aggregate.seedDefect === 'code-points'` e `aggregate.withClaudeMd === true` no retorno e no `aggregate.json` lido do disco; um segundo `runBatch` sem as opções dá `withClaudeMd === false` e nenhuma chave `seedDefect` (C4). Ver falhar.

Implementação: no literal do agregado (`tools/measure/run-batch.mjs:2974-3005`), logo depois de `permissionMode` (linha 2990), `withClaudeMd: opts.withClaudeMd === true` e `...(opts.seedDefect !== undefined ? { seedDefect: opts.seedDefect } : {})`. Valores de opção, sem caminho nem id de sessão (regra de `tools/measure/run-batch.mjs:15`; os testes de UUID em `tools/measure/run-batch.test.mjs:3755` e `:5505` continuam valendo). Ver passar, mais `tools/measure/lote-gate.test.mjs`, que lê agregados de `runBatch` (`tools/measure/lote-gate.test.mjs:12`).

Commit: `E133 T2: aggregate.json grava seedDefect e withClaudeMd`.

### Tarefa 3: Recusar --work com CLAUDE.md de ancestral (T1.1)

Teste primeiro: `pos-2.15.0 T1.1` em `tools/measure/run-batch.test.mjs`. (1) Unidade de `ancestorInstructionFiles` com `exists` falso sobre um conjunto de caminhos: pasta limpa dá `[]`; `CLAUDE.md` dois níveis acima dá `[{ file: 'CLAUDE.md', depth: 2 }]`; `.claude/CLAUDE.md` num ancestral sai com o seu nível; `CLAUDE.md` no próprio `--work` sai com `depth: 0` (C2); `--work` que não existe ainda sobe a partir de `resolve(work)` (C1). (2) Em processo: `setup()`, `CLAUDE.md` plantado em `s.base` (pai de `s.work`), `runBatch(baseOpts(s, { runs: 1 }), { exec: fake.exec, now, instructionFiles: ancestorInstructionFiles })` rejeita com `UsageError` cuja mensagem cita `CLAUDE.md` e `depth 1` e não contém `s.base` nem `tmpdir()`; `fake.calls.length === 0`; `s.out` não é criada. (3) `runBatch` com `exec` falso e sem `instructionFiles` não recusa mesmo com o `CLAUDE.md` plantado (C3). Ver falhar (a função não existe).

Implementação: `export function ancestorInstructionFiles(dir, { exists = existsSync } = {})` ao lado de `UsageError` (`tools/measure/run-batch.mjs:77-82`), subindo de `resolve(dir)` com `dirname` até `dirname(d) === d`, testando `join(d, 'CLAUDE.md')` e `join(d, '.claude', 'CLAUDE.md')`, devolvendo `{ file, depth }` sem caminho absoluto (spec R2). Na assinatura de `runBatch` (`tools/measure/run-batch.mjs:2521`), `instructionFiles = exec === defaultExec ? ancestorInstructionFiles : () => []`, no padrão do `listProcs`. A chamada `instructionFiles(opts.work)` fica depois da linha 2576 e antes da linha 2577 (spec R3), antes de `mkdirSync(priv)` e do `exec('claude', ['--version'])`; lista não vazia lança `UsageError` com, por exemplo, `--work has instruction files Claude Code would load: CLAUDE.md at depth 1; move --work outside (e.g. /tmp/<batch>-work)` (só nomes e profundidades, várias entradas separadas por vírgula). A CLI já transforma `UsageError` em saída 2 (`tools/measure/run-batch.mjs:3114-3116`). Nenhum teste chama a CLI em subprocesso. Ver passar, mais `tools/measure/lote-gate.test.mjs` (chama `runBatch` com `exec` falso, `tools/measure/lote-gate.test.mjs:1385`).

Commit: `E133 T3: run-batch recusa --work com CLAUDE.md de ancestral`.

### Tarefa 4: Conferência final

Referência de teste de cada evidência (testRef): AC1 -> `tools/measure/run-batch.test.mjs`, teste `pos-2.15.0 T1.5`; AC2 -> mesmo arquivo, `pos-2.15.0 T1.4`; AC3 -> mesmo arquivo, `pos-2.15.0 T1.1`.

Só verifica, sem mudar código e sem commit: os três comandos de evidência e G1 (`node --test "plugins/**/*.test.mjs" ".claude/hooks/*.test.mjs" "tools/**/*.test.mjs"`, cerca de 70 s), nunca junto com G7 ou G8. O G1 da base tem 3833 testes, 7 pulados e nenhuma falha; o esperado é 3833 mais os testes novos, nenhuma falha. Ao fim, `git status --porcelain` vazio (conferido pelo chamador, fora dos checks).

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E133",
  "title": "run-batch recusa --work contaminado e grava o lote completo",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-15-0/",
  "constraints": [
    "Não rodar run-batch.mjs, run-baseline.mjs, run-trigger.mjs, sonda-*.mjs nem claude -p (BLQ-1, REQ-038); todos os testes usam exec falso.",
    "Não editar coordinator.js nem arquivo do plugin (DEC-007); roadmap-release.js só é lido.",
    "Não editar docs/plans/roadmap-pos-2-15-0/ na branch do entregável.",
    "Não rodar G1 junto com G7 ou G8 (porta 48731); G7 e G8 retidos nesta rodada.",
    "Nenhum teste de CLI em subprocesso cujo modo de falha seja uma execução real.",
    "Commits das tarefas começam com 'E133 T<n>:'; o chamador faz o commit."
  ],
  "tasks": [
    {
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": ["AC1"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "n": 1,
      "title": "Tirar o literal antigo de final-review (T1.5)",
      "deps": [],
      "files": {
        "create": [],
        "modify": ["tools/measure/run-batch.mjs"],
        "test": ["tools/measure/run-batch.test.mjs", "tools/measure/review-loop.test.mjs"]
      },
      "score": { "ambiguity": 0, "reasoning": 1, "blast": 0, "verifiability": 0 },
      "checks": [
        { "cmd": "node --test --test-name-pattern \"pos-2.15.0 T1.5\" tools/measure/run-batch.test.mjs", "expect": "exit 0" },
        { "cmd": "node --test tools/measure/review-loop.test.mjs", "expect": "exit 0" }
      ]
    },
    {
      "writes": [],
      "produces": ["aggregate.json: withClaudeMd (boolean), seedDefect (string, só quando dado)"],
      "consumes": [],
      "covers": ["AC2", "C4"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "n": 2,
      "title": "seedDefect e withClaudeMd no aggregate.json (T1.4)",
      "deps": [1],
      "files": {
        "create": [],
        "modify": ["tools/measure/run-batch.mjs"],
        "test": ["tools/measure/run-batch.test.mjs", "tools/measure/lote-gate.test.mjs"]
      },
      "score": { "ambiguity": 0, "reasoning": 1, "blast": 0, "verifiability": 0 },
      "checks": [
        { "cmd": "node --test --test-name-pattern \"pos-2.15.0 T1.4\" tools/measure/run-batch.test.mjs", "expect": "exit 0" },
        { "cmd": "node --test tools/measure/lote-gate.test.mjs", "expect": "exit 0" }
      ]
    },
    {
      "writes": [],
      "produces": [
        "ancestorInstructionFiles(dir, { exists } = {}) -> Array<{ file: 'CLAUDE.md' | '.claude/CLAUDE.md', depth: number }>",
        "runBatch(opts, { ..., instructionFiles }) rejeita com UsageError antes do primeiro exec"
      ],
      "consumes": [],
      "covers": ["AC3", "C1", "C2", "C3"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "n": 3,
      "title": "Recusar --work com CLAUDE.md de ancestral (T1.1)",
      "deps": [2],
      "files": {
        "create": [],
        "modify": ["tools/measure/run-batch.mjs"],
        "test": ["tools/measure/run-batch.test.mjs", "tools/measure/lote-gate.test.mjs"]
      },
      "score": { "ambiguity": 1, "reasoning": 1, "blast": 1, "verifiability": 0 },
      "checks": [
        { "cmd": "node --test --test-name-pattern \"pos-2.15.0 T1.1\" tools/measure/run-batch.test.mjs", "expect": "exit 0" },
        { "cmd": "node --test tools/measure/run-batch.test.mjs", "expect": "exit 0" },
        { "cmd": "node --test tools/measure/lote-gate.test.mjs", "expect": "exit 0" }
      ]
    },
    {
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": [],
      "testFirst": { "exempt": "verificação: só roda os testes de evidência e G1, sem mudar código" },
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": true,
      "n": 4,
      "title": "Conferência final",
      "deps": [3],
      "files": { "create": [], "modify": [], "test": [] },
      "score": { "ambiguity": 0, "reasoning": 0, "blast": 0, "verifiability": 0 },
      "checks": [
        { "cmd": "node --test tools/measure/run-batch.test.mjs tools/measure/review-loop.test.mjs tools/measure/lote-gate.test.mjs", "expect": "exit 0" },
        { "cmd": "node --test \"plugins/**/*.test.mjs\" \".claude/hooks/*.test.mjs\" \"tools/**/*.test.mjs\"", "expect": "exit 0" }
      ]
    }
  ],
  "evidence": [
    {
      "ac": "AC1",
      "kind": "test",
      "command": "grep -q 'pos-2.15.0 T1.5' tools/measure/run-batch.test.mjs && node --test --test-name-pattern 'pos-2.15.0 T1.5' tools/measure/run-batch.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "test",
      "command": "grep -q 'pos-2.15.0 T1.4' tools/measure/run-batch.test.mjs && node --test --test-name-pattern 'pos-2.15.0 T1.4' tools/measure/run-batch.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC3",
      "kind": "test",
      "command": "grep -q 'pos-2.15.0 T1.1' tools/measure/run-batch.test.mjs && node --test --test-name-pattern 'pos-2.15.0 T1.1' tools/measure/run-batch.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    }
  ],
  "rulings": [
    {
      "id": "R4",
      "question": "Como dividir as três peças em tarefas?",
      "decision": "Três tarefas em série (T1.5, T1.4, T1.1), uma por peça, cada uma a partir da anterior, mais uma tarefa final só de verificação sem commit.",
      "basis": "A spec pede a ordem do card e as três tocam o mesmo par de arquivos; em paralelo haveria conflito de merge no mesmo arquivo.",
      "alternative": "Uma tarefa única com as três peças.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Qual o texto da recusa de --work contaminado?",
      "decision": "'--work has instruction files Claude Code would load: <file> at depth <n>[, ...]; move --work outside (e.g. /tmp/<batch>-work)', só com nomes e profundidades.",
      "basis": "A spec deixa o texto ao plano desde que cite só nome e profundidade (REQ-012, spec R2); o exemplo da spec já cumpre isso.",
      "alternative": "Mensagem em português ou com o caminho relativo ao --work.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "Os testes de T1.4 usam variant 'completo' como o teste existente de seedDefect?",
      "decision": "Sim: seguir o formato de tools/measure/run-batch.test.mjs:5632, que já roda runBatch com seedDefect e withClaudeMd e exec falso.",
      "basis": "É a combinação já aceita pela validação de uso de runBatch; outra variante poderia ser recusada por motivo alheio ao critério.",
      "alternative": "Usar o baseOpts padrão sem variant.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
