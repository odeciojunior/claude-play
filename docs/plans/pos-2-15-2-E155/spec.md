# Spec E155 -- Teste sensível ao relógio corrigido e resíduos fechados

## Intenção

Um teste do `capture` falha quando o relógio de parede do WSL salta cerca de 9 s entre o momento em que o teste calcula o prazo e o momento em que o `capture` lê o relógio (três falhas desde 25/11: E121, E138, E140; seção E155 de `docs/plans/2026-12-07-plano-correcoes-falhas-de-sessao.md`, SRC-01). Esta entrega tira esse teste do relógio de parede injetando um relógio fixo (REQ-024), separa a linha do teste do preflight que tem duas instruções (REQ-025) e faz a regra de publicação e o `CLAUDE.md` apontarem a branch de release desta versão, `release/pos-2.15.2` (REQ-026, DEC-005). Só testes e documentação mudam; o comportamento do `capture` não muda (risco do card).

## Escopo

Dentro:

- `plugins/productivity-tools/scripts/capture.test.mjs`: relógio fixo injetado no teste `E111 AC2: without a readable /proc wait signals nothing and gives the job up 10 s after the deadline` e um teste novo nomeado `E155 ...` que roda o mesmo cenário com o relógio de parede deslocado em 9.500 ms.
- `plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs`: a linha com duas instruções do teste `E10 AC1` passa a ser duas linhas.
- `.claude/rules/release.md` e `CLAUDE.md`: a branch de release atual passa a ser `release/pos-2.15.2`.

Fora:

- `plugins/productivity-tools/scripts/capture.mjs` não muda, nem `runWorker` (seção 7 da fonte), nem `coordinator.js`; nenhum teto de tamanho sobe (DEC-006).
- A errata da nota da 2.15.0 (`lote-gate.mjs:36` em vez de `:37`) fica para a nota da próxima versão, escrita na publicação (ver R2); a nota publicada `docs/releases/2026-12-06-productivity-tools-2.15.0.md` não é editada.
- A sincronização do relógio do WSL é ação de ambiente do dono (decisão 4f da fonte) e não bloqueia esta entrega.
- A pasta do roadmap (`docs/plans/roadmap-pos-2-15-2/`) não é editada nesta branch.

O que não fazer: não aumentar a folga `GRACE_MS` nem mexer em `reapJob`; não trocar `Date.now` de forma global sem restaurar no `finally`; não editar `AGENTS.md` (é link para o `CLAUDE.md`); não mudar o texto "2.15.2 is published" das duas linhas, que continua verdadeiro.

## Desenho

**AC1: teste E155 com o relógio deslocado e o teste antigo estável.** A causa está em `plugins/productivity-tools/scripts/capture.test.mjs:2117`: o caso `0000000000e1` grava `deadlineAt: Date.now() - 1000` e espera `running`, e o `runCapture` da linha 2113 não recebe `now`, então usa o padrão `now = Date.now` (`plugins/productivity-tools/scripts/capture.mjs:1009`). Sem `/proc` legível, `reapJob` devolve `lost` assim que `now() > job.deadlineAt + GRACE_MS` (`capture.mjs:730-731`, `GRACE_MS = 10000` em `capture.mjs:82`); um salto de 9 s somado ao segundo de recuo passa a folga e o teste vê `LOST` em vez de `running`. A mudança: no início do teste, `const t = Date.now()`; os prazos passam a `t - 1000` e `t - 30000` (`capture.test.mjs:2117-2118`); o `waitBlind` (`capture.test.mjs:2111-2116`) passa `now: () => t` ao `runCapture`. O helper sai do corpo do teste para o nível do módulo (junto de `handJob`, `capture.test.mjs:1967-1975`) recebendo `ctx`, a pasta sem `/proc`, `worker`, `command`, `id`, `deadlineAt` e `now`, para que o teste E155 use o mesmo cenário sem duplicar código. O teste novo `E155: wait without a readable /proc keeps the job running when the wall clock jumps 9.5 s after the deadline was taken` (com `{ skip: NO_DETACH }`, `capture.test.mjs:1650`, dentro de `withJobs`, `capture.test.mjs:1730`) toma `t`, grava os dois trabalhos com os mesmos prazos e então troca `Date.now` por `() => real() + 9500` só durante as duas chamadas ao helper, restaurando-o num `finally` (R1); confere `running: true` no primeiro e `LOST` (`capture.test.mjs:1904`) no segundo, e que o comando-isca segue vivo, como o teste antigo (`capture.test.mjs:2119-2120`). Na forma antiga (sem `now` injetado) esse teste falha, porque o `capture` lê o `Date.now` deslocado; é o teste que falha primeiro. Os outros testes `E111 AC2` não mudam (R3). O critério roda o padrão `E155` uma vez e o padrão `111 AC2` três vezes seguidas.

**AC2: branch de release na regra e no CLAUDE.md.** Em `.claude/rules/release.md:12` e em `CLAUDE.md:36`, o trecho `(now \`release/pos-2.15.0\`; 2.15.2 is published)` passa a `(now \`release/pos-2.15.2\`; 2.15.2 is published)`, como fixa DEC-005 e aponta o conflito SRC-01 vs SRC-03 de `docs/plans/roadmap-pos-2-15-2/sources.md:18`. A troca é de uma palavra por linha, então o `CLAUDE.md` continua abaixo de 200 linhas e de 24 KB, e o `AGENTS.md`, link para ele, acompanha sem edição.

**AC3: linha do preflight separada.** Em `plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs:1129` (linha 1081 na base da fonte; o E154 deslocou o arquivo), `git(root, 'commit', '-q', '--allow-empty', '-m', 'Revert "merge: E1 in rel"');  d = disc(root, { ref: 'rel' });` vira duas linhas com a mesma indentação, a do `git(...)` e a do `d = disc(...)`. `d` já é `let` (`preflight.test.mjs:1122`), então nada mais muda. As outras linhas com duas instruções do arquivo (por exemplo `preflight.test.mjs:53`, `const a = good(); a.gates[0].kind = 'weird';`) são o padrão de montagem de casos do arquivo e ficam como estão; a fonte cita só a linha do `Revert`. O critério roda o arquivo inteiro.

## Deixado para o plano

- O nome exato dos parâmetros do helper extraído e a ordem das tarefas (o teste E155 primeiro, conferindo que falha na forma antiga, depois a injeção).
- Conferir que `node --test --test-name-pattern '111 AC2'` também pega o teste refeito e que o tempo das três rodadas cabe no portão G1.

```json data
{
  "schema": "spec/1",
  "id": "E155",
  "title": "Teste sensível ao relógio corrigido e resíduos fechados",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dado um teste nomeado E155 que roda o cenário com o relógio de parede deslocado em 9.500 ms (SRC-01), quando roda, então passa, e o teste antigo do AC2 passa três vezes seguidas. {verify: test; evidence: grep -c 'E155' plugins/productivity-tools/scripts/capture.test.mjs && node --test --test-name-pattern 'E155' plugins/productivity-tools/scripts/capture.test.mjs && node --test --test-name-pattern '111 AC2' plugins/productivity-tools/scripts/capture.test.mjs && node --test --test-name-pattern '111 AC2' plugins/productivity-tools/scripts/capture.test.mjs && node --test --test-name-pattern '111 AC2' plugins/productivity-tools/scripts/capture.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dada a regra de publicação e o CLAUDE.md, quando se procura a branch de release, então os dois citam release/pos-2.15.2. {verify: test; evidence: grep -c 'release/pos-2.15.2' .claude/rules/release.md && grep -c 'release/pos-2.15.2' CLAUDE.md}"
    },
    {
      "id": "AC3",
      "text": "Dada a linha separada no teste do preflight, quando o arquivo roda, então continua verde. {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Como o teste E155 simula o relógio de parede deslocado em 9.500 ms?",
      "decision": "Dentro do processo do teste: depois de tomar t e gravar os prazos, troca Date.now por uma função que soma 9.500 ms ao relógio real só durante as chamadas ao helper, e restaura no finally; o capture roda no mesmo processo (runCapture importado), então sem now injetado ele lê o relógio deslocado e o teste falha.",
      "basis": "runCapture é importado pelo teste (capture.test.mjs:9) e seu padrão now = Date.now é avaliado na chamada (capture.mjs:1009), então a troca alcança exatamente a leitura que falha no WSL; é determinística e não depende de processo filho.",
      "alternative": "Um preload (--import) que desloca Date.now num processo filho, como sugere a fonte para o desenvolvimento.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "A errata da nota da 2.15.0 (lote-gate.mjs:36 em vez de :37) entra nesta entrega?",
      "decision": "Não: fica na nota da próxima versão, escrita na publicação; a pendência do executor em state.md continua aberta.",
      "basis": "As peças do card são só o relógio, a linha e a branch, e nenhum critério a cobre; a nota da versão nasce com o candidato (.claude/rules/release.md, item Candidate) e a versão ainda não está decidida (decisão 4a da fonte).",
      "alternative": "Criar agora em docs/releases uma nota nova só com a errata.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Os testes irmãos E111 AC2 que usam prazo relativo ao relógio também recebem now injetado?",
      "decision": "Não: só o teste sem /proc legível muda; os irmãos ficam como estão.",
      "basis": "Os outros não dependem de uma margem menor que o salto: o de 2021 já injeta now com 60 s à frente, o de 2053 tem trabalhador zumbi (perdido em qualquer hora), o de 2091 só fica mais vencido com salto para a frente e roda o capture em processo filho, onde now não é injetável, e os que esperam o prazo real usam processos reais. O risco do card pede mudar só o necessário.",
      "alternative": "Injetar now: () => t em todos os testes E111 AC2 com deadlineAt relativo ao relógio, como diz a fonte entre parênteses.",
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
      "input": "Relógio de parede salta 9.500 ms entre a gravação do prazo t - 1000 e o wait sem /proc legível.",
      "expected": "Com now: () => t injetado, o envelope é running (exit 3); na forma antiga seria LOST."
    },
    {
      "id": "C2",
      "input": "Prazo t - 30000 com o mesmo salto.",
      "expected": "LOST (exit 4) e o comando-isca não recebe sinal."
    },
    {
      "id": "C3",
      "input": "O teste E155 lança erro no meio da chamada com Date.now trocado.",
      "expected": "O finally restaura Date.now e os testes seguintes do arquivo veem o relógio real."
    }
  ]
}
```
