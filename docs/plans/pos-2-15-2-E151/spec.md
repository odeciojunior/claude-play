# Spec E151 -- A origem de cada decisão é a de quem decidiu, e gasto antigo não autoriza de novo

## Intenção

Hoje a CLI do rastreador presume quem decidiu: `ratify --amend` e `reject` gravam Origem `user` fixa e `add-decision` grava sempre `executor`. Decisões delegadas a um subagente aparecem como do dono, e decisões do dono em pessoa só entram por edição à mão. Do lado do gasto, `tools/measure/lote-gate.mjs` aceita `user` no lote E12, e por isso a DEC-024 de `roadmap-correcoes-p0-p3`, uma autorização já gasta, ainda autoriza uma execução paga no mesmo commit (SRC-01 W8). Esta entrega faz a CLI gravar na coluna Origem o texto que quem chama informa (REQ-019), exige esse texto em `reject` e `ratify --amend` (REQ-033, DEC-003) e faz o lote-gate recusar uma autorização consumida (REQ-020).

Fonte: `docs/plans/2026-12-07-plano-correcoes-falhas-de-sessao.md`, seção E151, e o card E151 da estratégia `docs/plans/2026-12-07-roadmap-pos-2-15-2.md`. O E149, de que este card depende, já está nesta árvore: os números de linha abaixo são do código atual, não os do documento-fonte.

## Escopo

**Dentro:**

- Opção `--origin <texto>` em `add-decision`, `ratify` (só com `--amend`) e `reject` de `plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.mjs`, gravada literalmente na coluna Origem. Obrigatória em `reject` e em `ratify --amend`.
- Lista `spent` de autorizações consumidas em cada entrada de `BATCHES` de `tools/measure/lote-gate.mjs`. O E12 deixa de aceitar `user`.
- Testes nomeados com `E151` em `roadmap.test.mjs` e `tools/measure/lote-gate.test.mjs`, e o ajuste dos testes existentes que chamam `reject` ou `ratify --amend` sem a opção, ou que fixam `user` no E12.
- Texto: `references/events/01-decision.md` e `references/events/18-executor-decision.md` do roadmap-tracker, a frase de Origem em `plugins/productivity-tools/skills/roadmap-planner/references/formats.md` §6 e a linha "Spend guard" de `.claude/rules/measure.md`.

**Fora:**

- `plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js`: o texto `OWNER_DEC` (linha 1906, "a DEC of origin user") está fixado em `flow.test.mjs:4837` e continua válido, porque `--origin user` segue aceito. `coordinator.js` não muda.
- `roadmap-planner/references/clarify.md`: o planejador grava Origem `user` à mão na entrevista, sem passar pela CLI.
- O checador `check-roadmap.mjs`: ele não confere o valor da coluna Origem, só `executor` com pendente (linhas 1043-1056).
- Preencher `spent` das entradas antigas além do E12 (R4).

**Não fazer:**

- Não editar a pasta `docs/plans/roadmap-pos-2-15-2/` nem nenhuma outra pasta de roadmap: a branch de entrega não a toca.
- Não subir teto de tamanho, inclusive o `TARGET_LF` de `plugins/productivity-tools/scripts/prose-budget.test.mjs`. A carga do evento 1 tem hoje 26.971 bytes LF para um teto de 29.096. O texto novo de `01-decision.md` e de `formats.md` §6 cabe nessa folga, cerca de 2,1 KB.
- Não rodar `lote-gate.mjs` contra um lote real nem nenhuma ferramenta paga (DEC-006).
- Não mudar as conferências de linha pendente do executor: `pendingDecisions` (`roadmap.mjs:238`), `executorPending` (`roadmap.mjs:734`) e o filtro `mine` de `add-decision` (`roadmap.mjs:1387`).

## Desenho

**AC1: `reject` sem `--origin` é recusado; `add-decision --origin` grava a linha vigente.** Em `roadmap.mjs` entra `origin: false` em `VALUE_OPTIONS` (linhas 40-46). Um auxiliar novo `originArg(opts, required)` faz `collapse` (`roadmap.mjs:650`) do valor:
- ausente quando obrigatório: `new Refusal('origin-required', ..., 2)`, com a classe da linha 15. Exit 2 é o código de uso, como manda o documento-fonte.
- vazio depois do `collapse`: `usage('--origin is empty')`.
- igual a `executor`: `usage`, porque a CLI só grava `executor` em `add-decision` sem a opção.
- `user` continua aceito. Quem chama decide o texto, por exemplo `dono em pessoa` ou `delegado ao opus`.

Em `reject` (linhas 1558-1587), a conferência vai junto das recusas de uso iniciais, antes de `executorPending`. A célula 8 da linha nova (linha 1574, hoje `'user'`) passa a ser o texto informado.

Em `add-decision` (linhas 1373-1436), com `--origin` presente:
- a linha nova leva Origem = texto e Status = `v.decisionInForce`, em vez de `'executor', v.decisionPending` (linhas 1428-1433);
- `--scope` continua obrigatório, porque a frase de alcance é lida por `decisionScope`;
- `--act` junto com `--origin` é erro de uso (R2);
- repetir a mesma Origem, entregável e texto devolve a linha existente sem gravar (R3).

Sem `--origin`, `add-decision` faz o que faz hoje. As células passam por `checkCell` (`roadmap.mjs:665`), que já recusa célula longa. As linhas de `HELP` (68, 72 e 73) ganham a opção. Os testes novos levam nomes como `E151: reject without --origin is refused` e `E151: add-decision --origin writes an in-force row`. O primeiro confere exit 2, o código `origin-required` e bytes intactos. O segundo confere Origem e Status da linha gravada. Os testes que já chamam `reject` passam a passar `--origin user` e mantêm nome e asserções: linhas 1237, 1477-1485, 1566, 1603, 1611, 1743 e 3031 de `roadmap.test.mjs`.

**AC2: `ratify --amend` sem `--origin` é recusado.** Em `ratify` (linhas 1509-1556), `originArg(opts, true)` roda quando há `--amend`, ao lado da conferência `--revisit needs --amend` (linha 1515). A célula 8 da linha de emenda (linha 1538) passa a ser o texto. `--origin` sem `--amend` é `usage('--origin needs --amend')` (R1). `ratify` simples continua sem a opção: ele só muda o Status de uma linha `executor`. O texto "Emenda do dono a ..." e o texto padrão do log ficam como estão (R7). O teste novo `E151 amend: ratify --amend without --origin is refused` confere exit 2, `origin-required` e bytes intactos. Os testes `DEC-200` das linhas 1530-1556 passam `--origin user` e mantêm as asserções.

**AC3: o lote-gate recusa uma autorização consumida.** Em `tools/measure/lote-gate.mjs`, cada entrada de `BATCHES` (linhas 31-38) ganha `spent: Object.freeze([...])`. O E12 recebe `['DEC-022', 'DEC-024']`, as duas autorizações de `roadmap-correcoes-p0-p3` já gastas pelo lote da 2.15.0, e perde o campo `origins` (linha 37). Assim cai para a lista global `ORIGINS` (linha 46), que não tem `user` (R6). As demais entradas recebem `[]` (R4). Em `checkAuthorization` (linha 95), logo depois de achar os limites, um id em `limits.spent` devolve `no(\`${id}: autorização já consumida\`)` antes de ler a tabela (R5). O comentário de cabeçalho das linhas 18-30, que diz que só o E12 aceita `user`, é reescrito. Em `tools/measure/lote-gate.test.mjs`:
- o teste novo `E151: lote-gate refuses DEC-024 for E12` usa a cópia literal da linha DEC-024 e confere o motivo em `checkAuthorization` e o veredito `parar` em `gate`;
- um segundo teste `E151` mostra que uma linha nova do E12 de origem `dono` ainda autoriza;
- o teste de forma de `BATCHES` (linhas 699-713) passa a esperar `spent` e o E12 sem `origins`;
- `e12Row` (linha 932) passa a usar origem `dono`;
- a mensagem esperada em 'E12 refuses an executor row and a pendente row' (linha 942) fica sem `ou user`;
- o teste das linhas 965-985 deixa de conferir `origins` e passa a conferir `spent`;
- os dois testes cujo nome cita `user` no E12 são trocados por equivalentes com `dono`, declarados em `removedTests`.

Na linha "Spend guard" de `.claude/rules/measure.md` (linha 15), "or, for E12 only, `user`" vira a regra da lista `spent`: quando um lote fecha, sua autorização entra em `spent` da entrada, com teste.

**AC4: a pasta de roadmap anterior continua sem erros.** Nada nesta entrega toca `docs/plans/roadmap-pos-2-15-0/` nem `plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs`, e o checador não confere o valor de Origem. `node docs/plans/roadmap-pos-2-15-0/check-roadmap.mjs` sai hoje com 0 erros e 1 aviso, e continua assim.

**Referências.**
- `references/events/01-decision.md`, passo 1, item Origin: "the CLI does not append rows of Origin `user`, so this is an edit" vira `add-decision --origin "<who decided>"`, que grava a linha vigente. O texto avisa que `--origin` é autodeclaração e não prova presença do dono.
- `01-decision.md`, item de rejeição: o comando ganha `--origin`.
- `references/events/18-executor-decision.md`, linhas 15-16: `ratify --amend` e `reject` ganham `--origin`.
- `18-executor-decision.md`, passo 0 (linha 7): a busca da DEC de autonomia passa de "Origin `user`" a "Origin other than `executor`" (R8).
- `formats.md` §6 (linha 315): a lista de origens ganha "or the `--origin` text".

## Deixado para o plano

- A ordem das tarefas dentro de `roadmap.mjs`: auxiliar, depois `reject`, `ratify` e `add-decision`. Também conferir se algum teste fixa o texto de `HELP`.
- Rodar `node --test plugins/productivity-tools/scripts/prose-budget.test.mjs` depois das edições de texto e medir a carga dos eventos 1 e 18.
- Rodar `node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs`, que não deve quebrar porque `roadmap-release.js` não muda.
- O texto exato das mensagens de recusa em inglês, no estilo das existentes.

```json data
{
  "schema": "spec/1",
  "id": "E151",
  "title": "A origem de cada decisão é a de quem decidiu, e gasto antigo não autoriza de novo",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dado reject sem --origin, quando roda, então é recusado; dado add-decision com --origin, grava a linha vigente com o texto informado. {verify: test; evidence: grep -c 'E151' plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs && node --test --test-name-pattern 'E151' plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dado ratify --amend sem --origin, quando roda, então é recusado (teste nomeado E151 amend). {verify: test; evidence: grep -c 'E151 amend' plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs && node --test --test-name-pattern 'E151 amend' plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs}"
    },
    {
      "id": "AC3",
      "text": "Dada a autorização de gasto já consumida, quando o lote-gate a confere, então recusa. {verify: test; evidence: grep -c 'E151' tools/measure/lote-gate.test.mjs && node --test --test-name-pattern 'E151' tools/measure/lote-gate.test.mjs}"
    },
    {
      "id": "AC4",
      "text": "Dada uma pasta de roadmap anterior, quando o checador dela roda, então continua sem erros. {verify: test; evidence: node docs/plans/roadmap-pos-2-15-0/check-roadmap.mjs}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "O que ratify faz com --origin quando não há --amend?",
      "decision": "Recusa com erro de uso '--origin needs --amend', como já faz com --revisit sem --amend.",
      "basis": "ratify simples só muda o Status de uma linha de origem executor e não grava linha nova, então não há célula Origem a preencher; recusar evita que quem chama pense que a origem foi gravada.",
      "alternative": "Aceitar e ignorar a opção, ou gravar o texto no log.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "add-decision aceita --origin junto com --act?",
      "decision": "Não: a combinação é erro de uso.",
      "basis": "--act identifica um ato do executor cuja linha pendente pode ser reescrita; uma linha com --origin já nasce vigente e não pode ser reescrita (formats.md §6 só permite reescrever linha executor pendente).",
      "alternative": "Permitir e gravar o ato marcado como vigente.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Repetir add-decision --origin com o mesmo texto grava outra linha?",
      "decision": "Não: mesma Origem, mesmo entregável e mesmo texto devolvem a linha existente com existing true, sem gravar.",
      "basis": "Mantém a idempotência que add-decision já tem para linhas do executor (roadmap.mjs:1387-1410), o que protege contra registro repetido numa retomada.",
      "alternative": "Gravar sempre uma linha nova.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Quais autorizações entram em spent?",
      "decision": "Toda entrada de BATCHES ganha spent; o E12 recebe DEC-022 e DEC-024 (gastas no lote da 2.15.0) e as demais começam vazias.",
      "basis": "O documento-fonte nomeia só a DEC-024 do E12 como ainda aceita. A DEC-064 do E131 está fixada em testes de leitura literal da tabela, e marcá-la exigiria reescrevê-los sem caso observado.",
      "alternative": "Preencher também a DEC-064 do E131 e as autorizações dos lotes E53, E104, E121 e E128.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Em que ponto checkAuthorization confere spent?",
      "decision": "Logo depois de achar os limites da entrega, antes de ler a tabela, com o motivo '<id>: autorização já consumida'.",
      "basis": "O motivo nomeia a causa real; se viesse depois da origem, a DEC-024 (origem user) cairia por origem e o teste não provaria a lista.",
      "alternative": "Conferir depois da origem e do status.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "Como o E12 deixa de aceitar user?",
      "decision": "O campo origins sai da entrada E12, que passa a usar a lista global ORIGINS (dono e dono (delegado, opus)).",
      "basis": "origins só existia para aceitar user (comentário de lote-gate.mjs:27-29); sem ele a entrada fica igual às demais.",
      "alternative": "Manter origins no E12 só com as duas origens globais.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R7",
      "question": "O texto 'Emenda do dono a ...' e o texto padrão do log mudam conforme --origin?",
      "decision": "Não; só a célula Origem passa a vir de --origin.",
      "basis": "Os testes DEC-200 de roadmap.test.mjs fixam esses textos e o card pede só a origem; quem decidiu fica legível na coluna Origem.",
      "alternative": "Derivar o texto da emenda e do log do valor de --origin.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R8",
      "question": "O passo 0 de 18-executor-decision.md continua procurando a DEC de autonomia por Origem user?",
      "decision": "Passa a procurar por Origem diferente de executor.",
      "basis": "Com --origin as decisões do dono deixam de ter Origem user (a DEC-004 desta pasta já tem outro texto); sem o ajuste a busca não acharia a regra e o executor trataria a autonomia como permitida.",
      "alternative": "Deixar o passo 0 como está.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    }
  ],
  "needsPerson": [],
  "externalEffects": [],
  "edgeCases": [
    {
      "id": "C1",
      "input": "reject ou ratify --amend com --origin executor, vazio ou só espaços",
      "expected": "Erro de uso (exit 2); nada é gravado."
    },
    {
      "id": "C2",
      "input": "ratify DEC-NNN --origin 'dono em pessoa' sem --amend",
      "expected": "Erro de uso '--origin needs --amend' (exit 2); a decisão continua pendente."
    },
    {
      "id": "C3",
      "input": "add-decision --origin 'dono em pessoa' --act R1",
      "expected": "Erro de uso (exit 2); nada é gravado."
    },
    {
      "id": "C4",
      "input": "reject DEC-099 inexistente sem --origin",
      "expected": "Recusa origin-required (exit 2), antes da busca da linha; com --origin, a recusa continua not-found (exit 1)."
    },
    {
      "id": "C5",
      "input": "lote-gate E12 com a linha literal da DEC-024, ou com uma linha nova de origem user que cita o SHA e US$ 22",
      "expected": "A DEC-024 dá 'DEC-024: autorização já consumida' e veredito parar (exit 4); a linha user nova é recusada por origem."
    }
  ],
  "removedTests": [
    {
      "file": "tools/measure/lote-gate.test.mjs",
      "name": "E12 accepts an authorization row with origin user",
      "why": "O E12 deixa de aceitar a origem user (REQ-020); um teste equivalente com origem dono o substitui.",
      "gate": "G1"
    },
    {
      "file": "tools/measure/lote-gate.test.mjs",
      "name": "E12: gate on an empty batch with a user row is pode-seguir and offers the budgets 2/3/2",
      "why": "Uma linha user do E12 passa a ser recusada; o mesmo teste com uma linha dono o substitui.",
      "gate": "G1"
    }
  ]
}
```
