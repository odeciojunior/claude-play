# Spec E81 -- Estado gravado antes de parar e coerente no tracker

**Roadmap:** docs/plans/roadmap-pos-2-8-0/ (card E81; REQ-017, REQ-018, REQ-019, REQ-020, REQ-062; DEC-004, DEC-005, DEC-008, DEC-022, DEC-023, DEC-037, DEC-038)

## Intent

O `reviews.md` da branch passa a trazer os portões medidos; a saída por autorização ou por `BLOCKED` numa tarefa externa deixa o estado da tarefa no log antes de voltar; uma falha no registro "executing" não leva junto o `inflight-add`; e `block-open` atualiza a nota da linha inflight do entregável.

## Scope

- Dentro: `plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js` (`persistReviews` :2265, a chamada :2272-2275, o laço de tarefas :3036-3064, `recordCommands` :1041-1045, a concern :2921); `plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.mjs` (`block-open` :988); os testes `merge.test.mjs`, `flow.test.mjs` e `roadmap.test.mjs`.
- Fora: a parte `add-decision --decision` do P19 (DEC-022); `roadmap-release-agy.py` (DEC-004); `block-close`, que não mexe na nota inflight.
- Não fazer: não dividir o `.js` (DEC-023); não acrescentar chamada contada no caminho feliz; a única reordenação é a do R1 (DEC-008).

Tamanho do `.js`: 279.854 caracteres LF medidos em `3705c9d`. Estimativa: cerca de +650. Teto: 280.550 (R5).

## Design

**AC1 (reviews.md depois de branchGates).** A gravação de :2272 passa para depois de `branchGates('', null)` (R1). `persistReviews` ganha o 4º parâmetro `from`: com ele, o prompt pede também `head` (git rev-parse HEAD depois do commit) e `files` (git diff --name-only `from`..HEAD), com um schema `{ head, files }`. Depois de `bg.ok`, `persistReviews('', !skipFin && 'final', sync.targetTip, bg.head)`; com `head`, se algum arquivo de `files` fica fora de `AP.dir` (o log e o `run.json` do `recAt`), `fail('conteudo', ...)`; senão `validatedHead` vira esse `head`. Sem resposta, segue a concern de hoje e `validatedHead` fica `bg.head`. As gravações `'gates'` (:3268) e `'resync'` (:3321) ficam onde estão. Teste em `merge.test.mjs` com `exec` de `fixtures/flow-exec.mjs`, `pre-merge` com `branchHasTarget: true`: `E1:review-log` vem depois de `E1:gates1-1`, o `Data` do prompt traz `gates` igual ao resumo medido, e o merge com `secondParent` igual ao `head` do log passa; um log com arquivo fora de `AP.dir` termina `conteudo`.

**AC2 (estado antes de sair).** Na espera de autorização (:3036-3040), antes do `fail('externo')`, `taskLog` recebe `{ n, title, status: 'AWAITING AUTHORIZATION' }`. No `BLOCKED` (:3064), com `authorizedExt`, `recordRun(t, 'BLOCKED')` antes do `fail`; a linha não volta numa retomada, porque a marca de lançamento fica aberta e `restoreFromLog` filtra os itens em `launchOpen`. `persistReviews` deixa de pular a gravação quando `out.tasks` tem itens (R2). Testes em `flow.test.mjs`: tarefa 1 externa sem autorização grava `E1:review-log-failed` com a tarefa em `tasks`; tarefa externa autorizada que volta `BLOCKED` grava o log com `E1:T1` em `externalRun` e status `BLOCKED`.

**AC3 (falha do executing).** Em `recordCommands`, o `inflight-add` passa a ser o primeiro comando da lista (R3): uma falha em `set-status`, `add-decision` ou `add-pending` para o grupo depois dele. A concern de :2921 deixa de afirmar que a entrada inflight não foi gravada: diz a falha e manda conferir o bloco inflight de `${br}` e rodar `inflight-add` se faltar. Testes em `flow.test.mjs`: `status-executando` cujo `set-status` sai 1 tem o `inflight-add` como passo 1 do grupo com saída 0 e a concern no relato com a falha; os testes :3211, :3602 e :3676 passam a esperar o `inflight-add` primeiro.

**AC4 (block-open e a nota inflight).** Em `block-open`, para cada id de `--affects`, cada linha inflight viva cuja nota cita o id como palavra inteira (`E1` não casa `E10`) recebe a nota `bloqueado por BLQ-n; <nota anterior>` (`blocked by BLQ-n; ...` em inglês), cortada no `cellChars` (R4), na mesma gravação de `state.md`. Teste em `roadmap.test.mjs`: com a linha `feat/E1 | viva | E1 em execução pelo release`, `block-open --affects E1` muda a nota para começar com o BLQ aberto; a linha de `E10` fica igual.

## Left for the plan

- AC4 não toca o `.js`: pode ser a primeira tarefa. Ordem sugerida: AC4, AC3, AC2, AC1.
- Medir o `.js` em caracteres LF depois de cada tarefa que o toca. O gate do card é `node tools/gate/linux-run.mjs` (DEC-037, DEC-038); a suíte inteira não roda no Windows.
- Nenhum teste é removido; três testes de ordem do `recordCommands` mudam de expectativa (AC3).

```json data
{
  "schema": "spec/1",
  "id": "E81",
  "title": "Estado gravado antes de parar e coerente no tracker",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dada uma entrega com portões, quando reviews.md é gravado, então traz os portões e não 'Nenhum portão informado' {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/merge.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dada uma tarefa externa que espera autorização ou volta BLOCKED, quando a execução sai, então o estado da entrega foi registrado antes {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    },
    {
      "id": "AC3",
      "text": "Dada uma falha ao gravar o estado executing, quando a execução segue, então o inflight-add não se perde em silêncio e a falha aparece no relato {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    },
    {
      "id": "AC4",
      "text": "Dado block-open de um entregável com linha inflight, quando roda, então a nota dessa linha muda {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Como o reviews.md traz os portões sem gravar o log numa cabeça que os portões não mediram?",
      "decision": "A gravação final do log passa para depois de branchGates; o agente devolve head e files desde bg.head; só arquivos de AP.dir são aceitos e validatedHead vira esse head. Reordena chamada contada no caminho feliz: registrado para a avaliação do lote antes da publicação (DEC-008).",
      "basis": "O merge exige segundo pai igual a validatedHead (:3353) e os portões pós-merge medem o merge com o log; um commit só de AP.dir não muda código nem testes.",
      "alternative": "Medir os portões de novo depois do log (dobra o custo do gate) ou gravar os portões no log do alvo depois do merge (chamada a mais no caminho feliz).",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Que estado a saída por autorização ou BLOCKED registra antes de voltar?",
      "decision": "O log da branch, gravado por fail: a tarefa em tasks com AWAITING AUTHORIZATION, ou em externalRun com BLOCKED quando autorizada; persistReviews grava quando out.tasks tem itens. O tracker segue sem status bloqueado para externo.",
      "basis": "fail já grava o log antes de voltar, mas pulava quando não havia revisões; o escalonador não registra bloqueio para externo por desenho (:3396).",
      "alternative": "Gravar status bloqueado no tracker também para externo (mudaria a espera de autorização em defeito).",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Como a falha do registro executing deixa de levar junto o inflight-add?",
      "decision": "inflight-add vira o primeiro comando de recordCommands; a concern diz a falha e manda conferir o bloco inflight. O agy, que avalia recordCommands do .js, ganha a mesma ordem sem porte (DEC-004).",
      "basis": "O grupo do verify-run para no primeiro passo que falha e o inflight-add era o último; o inflight-add não depende dos outros passos.",
      "alternative": "Repetir um registro só com o inflight-add depois da falha (o veredito confere o status do painel e recusaria a repetição).",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Qual linha inflight o block-open atualiza e com que nota?",
      "decision": "Toda linha viva cuja nota cita o id como palavra inteira; a nota vira 'bloqueado por BLQ-n; <nota anterior>', cortada no cellChars.",
      "basis": "A nota que o release grava é '<E> em execução pelo release' (:974) e o nome da branch não segue padrão fixo; cortar evita recusar o block-open por célula longa.",
      "alternative": "Casar pelo nome da branch ou trocar a nota inteira (perde o texto anterior).",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Qual teto de tamanho para o roadmap-release.js neste card?",
      "decision": "280.550 caracteres LF (279.854 medidos em 3705c9d mais 696; estimativa de +650).",
      "basis": "DEC-005 pede o menor teto que o card precise; a folga até 284.500 é de 4.646 para 9 cards, com E90 e E91 grandes.",
      "alternative": "Teto de 280.900, com folga maior para correções.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": [],
  "externalEffects": [],
  "removedTests": [],
  "edgeCases": [
    {
      "id": "C1",
      "input": "O agente do log final volta nulo depois dos portões.",
      "expected": "Concern como hoje e validatedHead fica bg.head; se o commit saiu, a conferência do segundo pai no merge desfaz e termina conteudo."
    },
    {
      "id": "C2",
      "input": "block-open de E1 com linhas inflight de E10 ou sem nota que cite E1.",
      "expected": "Essas linhas ficam iguais."
    },
    {
      "id": "C3",
      "input": "Nota inflight perto do limite de cellChars.",
      "expected": "A nota anterior é cortada para caber; o block-open não recusa."
    }
  ]
}
```
