# Spec E134 -- Lote conta anexos instructions e a trava de gasto para

## Intenção

Dar ao lote pago uma prova automática de que nenhuma instrução de `CLAUDE.md` foi injetada nas sessões medidas e fazer a trava de gasto (`tools/measure/lote-gate.mjs`) parar o lote quando houver (critérios 3 e 4 de SRC-01; REQ-013, REQ-014, REQ-062). O E133, já integrado na release/pos-2.15.0 (merge `5217aeeb`), recusa o `--work` contaminado antes de gastar; o E134 conta o que chegou às transcrições, para pegar o que a recusa não vê. Junto vêm a sondagem silenciosa do laço de espera (REQ-015, peça opcional) e a atualização de `.claude/rules/measure.md` (REQ-016, REQ-017).

## Escopo

Dentro:
- Peça 1 (T1.2): função exportada de contagem em `tools/measure/session-metrics.mjs`, gravação da contagem em cada `attempts[]` e da soma em `aggregate.instructionsContexts` por `tools/measure/run-batch.mjs`, com testes novos em `tools/measure/session-metrics.test.mjs` e `tools/measure/run-batch.test.mjs`.
- Peça 2 (T1.6, opcional, primeiro corte): `git rev-parse --verify -q refs/heads/<branch>` antes do `git log <branch>` no laço de espera de `run-batch.mjs`, com teste novo.
- Peça 3 (T1.3): motivo de parada novo em `lote-gate.mjs` quando `instructionsContexts > 0` e `withClaudeMd !== true`, em qualquer entrada de `BATCHES`, com teste novo em `tools/measure/lote-gate.test.mjs`; revisão em opus.
- Peça 4 (T1.7): `.claude/rules/measure.md` cita a trava de `--work` (E133) e o contador `instructionsContexts`, e troca "about 13%" por "about 13% of the corrected baseline (US$ 0.673 of 5.016)".

Fora:
- Entrada nova em `BATCHES` e a marca `requireInstructionsCount` (T5.1, condicional, depois do E134; SRC-01). Aqui a ausência do campo não é falha.
- A parte (b) do E138 (STAGE_CALL), que vem depois desta série em `run-batch.mjs`.
- Qualquer arquivo de `plugins/`, em especial `coordinator.js` (DEC-007), e a pasta `docs/plans/roadmap-pos-2-15-0/`.

O que não fazer:
- Não rodar `run-batch.mjs`, `run-baseline.mjs`, `run-trigger.mjs`, `sonda-*.mjs` nem `claude -p` (BLQ-1, REQ-038); todo teste usa `exec` falso e transcrições sintéticas sem id de sessão real.
- Não relaxar nenhum motivo de parada existente do `lote-gate.mjs`; a peça 3 só acrescenta.
- Não rodar G1 junto com G7 ou G8 (REQ-039); G7 e G8 ficam retidos pelo dono nesta rodada.
- Não mudar o formato de `private/attempts.json` (o comentário de `run-batch.mjs:2656` já separa o que é só do `aggregate.json`).

## Design

**AC1 (contador).** `session-metrics.mjs` ganha a exportação `countInstructionContexts(dir)`, que devolve `{ contexts, withInstructions }`: `contexts` é o número de arquivos `.jsonl` sob `dir`, descendo em subpastas (a transcrição principal `<sid>.jsonl` e as de subagente em `<sid>/subagents/**/agent-*.jsonl`, layout de `listAgents` em `session-metrics.mjs:295`); `withInstructions` conta os que têm ao menos uma linha com `attachment.type === "instructions"` (forma dada em SRC-01, linha T1.2). A leitura reusa `readJsonl` (`session-metrics.mjs:10`), que já pula linha corrompida; pasta ausente devolve `{ contexts: 0, withInstructions: 0 }`; `.meta.json` e `journal.jsonl` de workflow não são contexto e ficam de fora (só nomes que terminam em `.jsonl` e não se chamam `journal.jsonl`). O teste novo "pos-2.15.0 T1.2 ..." em `session-metrics.test.mjs` monta numa pasta temporária 3 transcrições sintéticas (uma com a linha de anexo), sem id de sessão real, e espera `{ contexts: 3, withInstructions: 1 }`.

**AC2 (attempts[]).** Em `runBatch`, logo depois de `copyTranscripts(...)` (`run-batch.mjs:2784`), a contagem da pasta `private/transcripts/<k>` vai para uma variável da tentativa e entra no objeto público pelo mesmo caminho dos campos só do agregado: `published()` (`run-batch.mjs:2656`) passa a incluir `instructions: { contexts, withInstructions }`, e a entrada da tentativa negada (`run-batch.mjs:2787`, que usa só `extraCount()`) também o recebe. Assim toda tentativa que chegou a copiar transcrições (válida em `run-batch.mjs:2949`, inválida em cada `attempts.push` com `published()` entre 2804 e 2929, e negada) registra a contagem. A tentativa barrada no preflight (`run-batch.mjs:2611`) não tem transcrição e fica sem o campo. O import da linha `run-batch.mjs:24` ganha `countInstructionContexts`. O teste "pos-2.15.0 T1.2 attempts ..." usa `makeFake` (`run-batch.test.mjs:54`) com uma opção nova que acrescenta a linha de anexo à transcrição principal da sessão escrita por `writeSession` (as transcrições da fixture `fab-project` não têm anexo `instructions`, conferido por grep), e confere `attempts[0].instructions` com `withInstructions` 1.

**AC3 (agregado).** O objeto `aggregate` (`run-batch.mjs:2989`) ganha `instructionsContexts`, a soma de `attempts[].instructions.withInstructions` de todas as tentativas (a ausente conta 0), sempre presente, ao lado de `withClaudeMd` e `seedDefect` (`run-batch.mjs:3006`). Soma todas as tentativas, não só as válidas, porque contaminação numa tentativa inválida também invalida a premissa do lote. O teste "pos-2.15.0 T1.2 ..." em `run-batch.test.mjs` roda 1 execução com o mesmo `exec` falso e confere `instructionsContexts === 1` em `r.aggregate` e no `aggregate.json` do disco; uma execução sem a opção dá 0.

**AC4 (lote-gate).** O motivo novo entra em `contractFaults` (`lote-gate.mjs:204`), que já roda para todo `aggregate.json` legível de cada pasta (`lote-gate.mjs:282`), qualquer que seja a entrada de `BATCHES` (inclusive com `limits` nulo): quando `instructionsContexts` é número maior que 0 e `withClaudeMd !== true`, acrescenta `instructionsContexts <n> > 0 sem withClaudeMd`, o que leva o veredito a `parar` (`lote-gate.mjs:396`) e a saída a 4 (`lote-gate.mjs:419`). Campo ausente não acrescenta nada (pastas de lotes antigos). Campo presente que não é inteiro não negativo acrescenta `instructionsContexts não é uma contagem`, no molde de `extraSessions` (`lote-gate.mjs:239`). O teste "pos-2.15.0 T1.3 ..." em `lote-gate.test.mjs` usa `writeRun` (`lote-gate.test.mjs:84`) com `aggregate: { instructionsContexts: 2 }` sobre um lote que daria `pode-seguir` e espera saída 4 e o motivo próprio; com `instructionsContexts: 0` espera `pode-seguir`; com 2 e `withClaudeMd: true` não há o motivo novo. A revisão desta peça é em opus (card; trava de gasto).

**AC5 (sondagem, opcional).** No laço de espera (`run-batch.mjs:2721`-`2735`), antes do `exec('git', ['log', stop.stopWhen.branch, ...])` de `run-batch.mjs:2725`, uma chamada `exec('git', ['rev-parse', '--verify', '-q', `refs/heads/${stop.stopWhen.branch}`], { cwd: scenario.dir })`; código diferente de 0 encerra o ciclo sem o `git log` (o `finally` de `run-batch.mjs:2732` zera `polling`). Os fakes que dirigem a parada respondem hoje só ao `git log` (`run-batch.test.mjs:94`); o ramo `stopResume` de `makeFake` passa a responder também ao `rev-parse` dessa branch com código 0, e os `exec` próprios de testes de parada (por exemplo em `run-batch.test.mjs:999` e `:5389`) são conferidos para o mesmo, senão a parada nunca chega. O teste "pos-2.15.0 T1.6 ..." usa um `exec` falso que registra chamadas, responde ao `rev-parse` com código 1 e conclui a sessão depois de alguns ciclos (`pollMs: 1`), e confere que nenhuma chamada foi `git log feat/E5`.

**AC6 (measure.md).** Na linha da regra de diretório (`.claude/rules/measure.md:10`), "about 13%" vira "about 13% of the corrected baseline (US$ 0.673 of 5.016)" (D6 de SRC-01), uma só ocorrência; a mesma linha passa a dizer que `run-batch.mjs` recusa com erro de uso um `--work` com `CLAUDE.md` ou `.claude/CLAUDE.md` nele ou num ancestral, antes de qualquer `claude` (E133, só com exec real), e que cada tentativa grava `attempts[].instructions` e o lote `instructionsContexts`, que o `lote-gate.mjs` trata como parada quando passa de 0 sem `withClaudeMd`; a conferência manual depois da primeira fase fica como complemento. A conferência é o próprio comando do critério (REQ-037).

**REQ-036 e REQ-039.** Cada peça de código tem seu teste com o prefixo `pos-2.15.0` e o id da tarefa, que falha antes (a função, o campo e o motivo não existem hoje) e passa depois. G1 roda sozinho no WSL.

## Deixado para o plano

- A ordem das tarefas segue a série de SRC-01: T1.2, T1.6, T1.3, T1.7, cada uma na ponta da anterior em `feat/E134`; T1.6 é o primeiro corte se faltar tempo, e cortá-la deixa o AC5 sem cumprir por decisão registrada.
- Quais asserções de forma exata de `attempts[]` ou do agregado em `run-batch.test.mjs` precisam acolher os campos novos (rodar o arquivo inteiro depois da T1.2 e ajustar sem apagar teste).
- Revisor opus para a tarefa da T1.3; T1 para as demais.
- Portões no fim: G1, G2, G4, G6, G9, G10, G11; G7 e G8 retidos.

```json data
{
  "schema": "spec/1",
  "id": "E134",
  "title": "Lote conta anexos instructions e a trava de gasto para",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dadas 3 transcrições sintéticas, 1 com anexo instructions, quando o contador roda, então devolve contexts 3 e withInstructions 1. {verify: test; evidence: grep -q 'pos-2.15.0 T1.2' tools/measure/session-metrics.test.mjs && node --test --test-name-pattern 'pos-2.15.0 T1.2' tools/measure/session-metrics.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dada uma execução com exec falso que grava uma transcrição com o anexo, quando termina, então o attempts[] dessa execução registra a contagem. {verify: test; evidence: grep -q 'pos-2.15.0 T1.2 attempts' tools/measure/run-batch.test.mjs && node --test --test-name-pattern 'pos-2.15.0 T1.2 attempts' tools/measure/run-batch.test.mjs}"
    },
    {
      "id": "AC3",
      "text": "Dada uma execução com exec falso que grava uma transcrição com o anexo, quando o lote termina, então aggregate.instructionsContexts vale 1. {verify: test; evidence: grep -q 'pos-2.15.0 T1.2' tools/measure/run-batch.test.mjs && node --test --test-name-pattern 'pos-2.15.0 T1.2' tools/measure/run-batch.test.mjs}"
    },
    {
      "id": "AC4",
      "text": "Dada uma pasta de lote com instructionsContexts 2 e sem withClaudeMd, quando o lote-gate roda, então sai 4 (parar) com motivo próprio; com 0 dá pode-seguir. {verify: test; evidence: grep -q 'pos-2.15.0 T1.3' tools/measure/lote-gate.test.mjs && node --test --test-name-pattern 'pos-2.15.0 T1.3' tools/measure/lote-gate.test.mjs}"
    },
    {
      "id": "AC5",
      "text": "Dado o laço de espera com a branch ausente e exec falso que registra chamadas, quando roda (peça opcional), então não há chamada git log da branch. {verify: test; evidence: grep -q 'pos-2.15.0 T1.6' tools/measure/run-batch.test.mjs && node --test --test-name-pattern 'pos-2.15.0 T1.6' tools/measure/run-batch.test.mjs}"
    },
    {
      "id": "AC6",
      "text": "Dada a regra do arnês, quando a peça 4 termina, então ela cita o 13% sobre a base corrigida e o campo instructionsContexts. {verify: test; evidence: test \"$(grep -c 'about 13% of the corrected baseline' .claude/rules/measure.md)\" -eq 1 && grep -q instructionsContexts .claude/rules/measure.md}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Quais arquivos o contador trata como contexto?",
      "decision": "Todo .jsonl sob a pasta, descendo em subpastas (principal e subagentes), exceto journal.jsonl de workflow; .meta.json fica de fora.",
      "basis": "O CLAUDE.md de ancestral entra na sessão principal e em cada subagente sem omitClaudeMd (.claude/rules/measure.md:10); contar só o nível de cima esconderia a contaminação dos subagentes, onde está a maior parte dos contextos.",
      "alternative": "Contar só os .jsonl do primeiro nível (transcrições principais).",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Com que nome e forma a contagem entra em attempts[]?",
      "decision": "Campo instructions: { contexts, withInstructions } no objeto público da tentativa, pelo published() e na entrada negada; private/attempts.json não muda.",
      "basis": "Reusa a forma devolvida pelo contador (SRC-01 T1.2) e o caminho já existente de campos só do agregado (run-batch.mjs:2656), sem mudar o arquivo privado que o lote-gate lê.",
      "alternative": "Um número solto instructionsContexts por tentativa, só com withInstructions.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "aggregate.instructionsContexts soma quais tentativas e quando aparece?",
      "decision": "Soma withInstructions de todas as tentativas (válidas, inválidas e negadas; ausente conta 0) e o campo está sempre presente, 0 quando nada foi achado.",
      "basis": "REQ-013 fala da soma do lote; contaminação numa tentativa inválida também compromete o lote, e a presença constante prepara a exigência futura da T5.1 sem mudar o formato de novo.",
      "alternative": "Somar só as tentativas válidas e omitir o campo quando for 0.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "O lote-gate faz o que com instructionsContexts presente mas que não é um inteiro não negativo?",
      "decision": "Para, com o motivo instructionsContexts não é uma contagem; ausência do campo segue sem motivo.",
      "basis": "Só acrescenta motivo de parada (REQ-014), no molde de extraSessions (lote-gate.mjs:239); um valor malformado não pode passar como 0 numa trava de gasto.",
      "alternative": "Ignorar valor não numérico como se fosse ausente.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "A peça 2 opcional (T1.6) entra nesta entrega?",
      "decision": "Entra, como penúltima tarefa da série, e é a primeira a sair se o prazo apertar.",
      "basis": "É pequena (uma chamada e um teste), o card a inclui com critério próprio e SRC-01 só a corta por prazo, que não há indício de faltar.",
      "alternative": "Cortar a peça 2 já na spec.",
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
      "input": "Tentativa sem sessão (pasta private/transcripts/<k> ausente ou vazia).",
      "expected": "instructions vale { contexts: 0, withInstructions: 0 } e a soma não muda."
    },
    {
      "id": "C2",
      "input": "Tentativa barrada no preflight do processo matador.",
      "expected": "Sem campo instructions; conta 0 na soma do agregado."
    },
    {
      "id": "C3",
      "input": "aggregate.json de lote antigo sem instructionsContexts.",
      "expected": "lote-gate não acrescenta motivo; o veredito segue como hoje."
    },
    {
      "id": "C4",
      "input": "instructionsContexts 2 com withClaudeMd true.",
      "expected": "Sem o motivo novo: o lote pareado com CLAUDE.md é intencional."
    },
    {
      "id": "C5",
      "input": "Laço de espera com a branch já criada.",
      "expected": "rev-parse sai 0 e o git log roda como antes, mantendo a parada."
    }
  ]
}
```
