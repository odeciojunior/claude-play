# Spec E133 -- run-batch recusa --work contaminado e grava o lote completo

## Intenção

A medição da 2.15.0 foi contaminada porque o `--work` ficou sob a pasta do usuário, e o Claude Code carregou o `CLAUDE.md` de um ancestral em cada contexto (SRC-02). Este entregável faz o arnês `tools/measure/run-batch.mjs` recusar esse `--work` antes de qualquer chamada paga (REQ-012), registrar no `aggregate.json` se o lote teve defeito semeado ou `CLAUDE.md` de propósito (REQ-011) e deixar de aceitar o literal antigo de `final-review` (REQ-010). As três peças seguem a ordem do card, em série no mesmo arquivo: T1.5, T1.4, T1.1.

## Escopo

Dentro:
- Peça 1 (T1.5): tirar o literal antigo de `final-review` do `STAGE_CALL` e o comentário que pede a remoção.
- Peça 2 (T1.4): `seedDefect` (quando dado) e `withClaudeMd` (booleano) no `aggregate.json`.
- Peça 3 (T1.1): função exportada e pura `ancestorInstructionFiles` e recusa em `runBatch` antes do primeiro cenário.
- Um teste novo por peça em `tools/measure/run-batch.test.mjs`, com o prefixo `pos-2.15.0 T1.5`, `pos-2.15.0 T1.4` e `pos-2.15.0 T1.1` (REQ-036), que falha antes e passa depois.

Fora:
- `.claude/rules/measure.md` (é a T1.7 do E134), o contador de anexos `instructions` e o `lote-gate.mjs` (E134).
- `CLAUDE.local.md` e `.claude/rules/` de ancestrais (ver R1).
- Qualquer arquivo do plugin, `coordinator.js` incluído (DEC-007), e a pasta `docs/plans/roadmap-pos-2-15-0/`.

O que não fazer:
- Não rodar `run-batch.mjs`, `run-baseline.mjs`, `run-trigger.mjs`, `sonda-*.mjs` nem `claude -p` (REQ-038; BLQ-1). Todos os testes usam `exec` falso.
- Não escrever teste de CLI em subprocesso cujo modo de falha seja uma execução real (risco do card): a trava fica ativa por padrão só com o `exec` real.
- Não rodar G1 ao mesmo tempo que G7 ou G8 (REQ-039; porta 48731 compartilhada, `tools/test-support/sandbox-port-lock.mjs`).

## Design

**AC1 (T1.5).** O `STAGE_CALL` em `tools/measure/run-batch.mjs:981-986` dá a `final-review` um `literal` e um `literals` com o novo e o antigo (`decide: !/DEC-\d/.test(noteE)`); o comentário em `tools/measure/run-batch.mjs:979` pede a remoção depois da publicação, e a 2.15.0 já está publicada. A entrada passa a ter só `literal` (o novo, igual ao que o produto passa em `plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js:2634`), sem `literals`, e a linha 979 do comentário sai. `checkLoopWorkflow` (`tools/measure/run-batch.mjs:1034`) já usa `sc.literals || [sc.literal]`, então nada mais muda nela; o `literals` continua aceito no código para outras etapas, mas nenhuma o usa. Teste novo `pos-2.15.0 T1.5`: pega o texto do workflow que os testes de final-review já carregam (o mesmo `wf` usado perto de `tools/measure/run-batch.test.mjs:3190-3212`), troca o literal novo pelo antigo dentro da chamada `reviewLoop('final',` e confere que `checkLoopWorkflow(text, 'final-review')` lança `UsageError` com `options drift`. Nenhum teste atual depende do literal antigo (a busca por `test(noteE)` em `tools/` só acha a linha 985). O efeito aceito pela fonte (SRC-01, linha T1.5): o arnês novo deixa de medir a etapa `final-review` de cópias da 2.14.2.

**AC2 (T1.4).** `runBatch` já recebe `opts.withClaudeMd` e `opts.seedDefect` e os repassa ao cenário (`tools/measure/run-batch.mjs:2602-2609`), e `parseCli` os lê (`tools/measure/run-batch.mjs:3055` e `3063-3066`), mas o literal do agregado (`tools/measure/run-batch.mjs:2974-3005`) não os inclui. Entram no objeto `aggregate`, logo depois de `permissionMode`: `withClaudeMd: opts.withClaudeMd === true` (sempre presente, booleano) e `...(opts.seedDefect !== undefined ? { seedDefect: opts.seedDefect } : {})` (só quando dado, como pede REQ-011). Os dois são valores de opção, sem caminho nem id de sessão, então a regra de `tools/measure/run-batch.mjs:15` continua valendo. Teste novo `pos-2.15.0 T1.4`: `setup()` e `makeFake()` de `tools/measure/run-batch.test.mjs:22` e `:54`, `runBatch(baseOpts(s, { runs: 1, seedDefect: 'code-points', withClaudeMd: true }), { exec: fake.exec, now })`; confere `aggregate.seedDefect === 'code-points'` e `aggregate.withClaudeMd === true` no retorno e no `aggregate.json`; um segundo `runBatch` sem as opções dá `withClaudeMd === false` e nenhuma chave `seedDefect`.

**AC3 (T1.1).** Função nova exportada em `tools/measure/run-batch.mjs`, ao lado de `UsageError` (`tools/measure/run-batch.mjs:77-82`): `ancestorInstructionFiles(dir, { exists = existsSync } = {})`. Ela parte de `resolve(dir)` (o próprio `--work` é a profundidade 0), sobe com `dirname` até a raiz (para quando `dirname(d) === d`) e, em cada nível, testa `join(d, 'CLAUDE.md')` e `join(d, '.claude', 'CLAUDE.md')` com `exists`. Devolve a lista `{ file, depth }` na ordem da subida, com `file` igual a `'CLAUDE.md'` ou `'.claude/CLAUDE.md'`, sem caminho absoluto (R2). Só lê o sistema de arquivos pelo `exists` injetado, por isso é pura nos testes. Em `runBatch` (`tools/measure/run-batch.mjs:2521`) entra um parâmetro injetável no segundo argumento, `instructionFiles = exec === defaultExec ? ancestorInstructionFiles : () => []`, no mesmo padrão do `listProcs` da mesma assinatura. A chamada fica depois de todas as validações de uso (o bloco que termina em `tools/measure/run-batch.mjs:2576`) e antes da criação da pasta de saída na linha 2577, logo antes do `exec('claude', ['--version'])` da linha 2582 e do primeiro `scenarioFn` da linha 2602 (R3). Com lista não vazia, lança `UsageError` com uma mensagem só de nomes e profundidades, por exemplo `--work has instruction files Claude Code would load: CLAUDE.md at depth 1; move --work outside (e.g. /tmp/<batch>-work)`. A CLI já converte `UsageError` em saída 2 (`tools/measure/run-batch.mjs:3114-3116`), como pede REQ-012. Testes novos `pos-2.15.0 T1.1`: (1) unidade com `exists` falso sobre um conjunto de caminhos: pasta limpa devolve `[]`; `CLAUDE.md` dois níveis acima dá `[{ file: 'CLAUDE.md', depth: 2 }]`; `.claude/CLAUDE.md` num ancestral é achado com o seu nível. (2) Em processo: `setup()`, `CLAUDE.md` plantado em `s.base` (pai de `s.work`), `runBatch(baseOpts(s, { runs: 1 }), { exec: fake.exec, now, instructionFiles: ancestorInstructionFiles })` rejeita com `UsageError` cuja mensagem cita `CLAUDE.md` e `depth 1` e não contém `s.base` nem `tmpdir()`; o `exec` falso recebe 0 chamadas (`fake.calls.length === 0`) e a pasta `s.out` não é criada. No Windows a pasta temporária fica sob a pasta do usuário, que pode ter `.claude/CLAUDE.md`; o teste (2) continua válido porque só exige a entrada de profundidade 1, e o "pasta limpa" é feito com `exists` falso. Todos os testes atuais passam `exec` falso a `runBatch` (inclusive `tools/measure/lote-gate.test.mjs:1385`), então a trava fica desligada neles.

## Deixado para o plano

- Três tarefas em série no mesmo par de arquivos (`tools/measure/run-batch.mjs`, `tools/measure/run-batch.test.mjs`): T1.5, depois T1.4, depois T1.1, cada uma a partir da anterior.
- O texto exato da mensagem de recusa, desde que cite só nome e profundidade.
- Conferência final: os três comandos de evidência e G1 (nunca junto com G7 ou G8).

```json data
{
  "schema": "spec/1",
  "id": "E133",
  "title": "run-batch recusa --work contaminado e grava o lote completo",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dado um texto de workflow com o literal antigo de final-review, quando checkLoopWorkflow o lê, então lança erro. {verify: test; evidence: grep -q 'pos-2.15.0 T1.5' tools/measure/run-batch.test.mjs && node --test --test-name-pattern 'pos-2.15.0 T1.5' tools/measure/run-batch.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dado runBatch com seedDefect e withClaudeMd e exec falso, quando termina, então aggregate.seedDefect e aggregate.withClaudeMd estão presentes. {verify: test; evidence: grep -q 'pos-2.15.0 T1.4' tools/measure/run-batch.test.mjs && node --test --test-name-pattern 'pos-2.15.0 T1.4' tools/measure/run-batch.test.mjs}"
    },
    {
      "id": "AC3",
      "text": "Dado um diretório temporário com CLAUDE.md plantado no pai e a checagem real injetada, quando runBatch roda, então rejeita com UsageError sem caminho absoluto e o exec falso recebe 0 chamadas; pasta limpa devolve lista vazia. {verify: test; evidence: grep -q 'pos-2.15.0 T1.1' tools/measure/run-batch.test.mjs && node --test --test-name-pattern 'pos-2.15.0 T1.1' tools/measure/run-batch.test.mjs}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "A trava procura também CLAUDE.local.md e .claude/rules/ nos ancestrais, além de CLAUDE.md e .claude/CLAUDE.md?",
      "decision": "Não: só CLAUDE.md e .claude/CLAUDE.md, no próprio --work e em cada ancestral.",
      "basis": "REQ-012 e o card nomeiam só esses dois arquivos; a fonte (SRC-01, linha T1.1) deixa os outros como dúvida [S] a conferir, e incluí-los agora amplia o escopo sem critério que os verifique.",
      "alternative": "Incluir CLAUDE.local.md e .claude/rules/*.md de ancestrais na mesma lista.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "O que ancestorInstructionFiles devolve para cada arquivo achado?",
      "decision": "Objetos { file, depth }, com file 'CLAUDE.md' ou '.claude/CLAUDE.md' e depth contado a partir do --work (0), sem caminho absoluto.",
      "basis": "A recusa só pode citar nome e profundidade (REQ-012); devolver isso já pronto impede que um caminho pessoal vaze por outro uso da função.",
      "alternative": "Devolver caminhos absolutos e calcular nome e profundidade só na mensagem.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Em que ponto de runBatch a trava roda?",
      "decision": "Depois de todas as validações de uso e da conferência do plugin, antes de criar a pasta de saída e antes do claude --version.",
      "basis": "AC3 exige 0 chamadas ao exec falso, e o claude --version é a primeira; recusar antes do mkdir também não deixa pasta de lote vazia em --out.",
      "alternative": "Logo antes do primeiro scenarioFn, depois do claude --version e da pasta de saída.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": [],
  "externalEffects": [],
  "edgeCases": [
    {
      "id": "C1",
      "input": "--work ainda não existe no disco (runBatch cria as subpastas por cenário).",
      "expected": "A subida parte de resolve(work) e testa os ancestrais que existem; um CLAUDE.md num deles é recusado do mesmo jeito."
    },
    {
      "id": "C2",
      "input": "CLAUDE.md no próprio --work.",
      "expected": "Recusa com CLAUDE.md at depth 0."
    },
    {
      "id": "C3",
      "input": "runBatch chamado com exec falso e sem instructionFiles injetado.",
      "expected": "A trava fica desligada (lista vazia), como nos testes atuais."
    },
    {
      "id": "C4",
      "input": "runBatch sem seedDefect e sem withClaudeMd.",
      "expected": "aggregate.withClaudeMd é false e não há chave seedDefect."
    }
  ]
}
```
