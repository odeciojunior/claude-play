# Spec E116 -- Dieta de contexto e de saída do implementador

## Intenção

O E116 (card do roadmap pós-2.10.4, REQ-003 e REQ-015, plano N21 do SRC-02) reduz o contexto e a saída que o agente `implementer` gasta por tarefa, sem tocar o `roadmap-release.js`, o `coordinator.js` nem lib embutida. São duas fatias, cada uma entregável sozinha:

1. `plugins/productivity-tools/agents/implementer.md` ganha regras de leitura parcial (Grep e depois `Read` com `offset`/`limit`), de leitura da captura `--brief` pelo arquivo, de Edit antes de Write e de relatório que aponta a linha de captura em vez de colar a saída.
2. `plugins/productivity-tools/scripts/plan-tool.mjs` passa a avisar, no `check`, a tarefa grande demais por volume de trabalho (critérios cobertos e checagens), além do aviso de largura por arquivos que já existe.

## Escopo

Dentro:

- Nova seção `## Reading and editing` em `agents/implementer.md`, uma frase nova na seção `## Report` e testes de contrato novos em `scripts/agent-contracts.test.mjs`.
- Aviso novo `task-too-big` em `checkPlan` de `scripts/plan-tool.mjs`, com teste em `scripts/plan-tool.test.mjs`.

Fora:

- `roadmap-release.js`, `coordinator.js` e as libs embutidas de `plugins/productivity-tools/lib/` (REQ-003, DEC-020); a linha `CAPTURE:` que esses arquivos montam já leva `--brief`.
- `scripts/capture.mjs`: o estado de partida é o do branch do E111 (`--wait-max`, `wait`, prazo total), e este card não muda nada nele nem no que o E111 entrega.
- `agents/plan-author.md`, `references/routing.md` e a tabela de roteamento (DEC-018): o aviso novo só aparece na saída do `check`.
- A medição do contexto final por implementador: é feita pelo E108 depois da publicação (definição de pronto do card), não por um critério desta spec.

O que não fazer:

- Não mudar o código, a mensagem nem o limite do aviso `task-too-wide` (`plan-tool.mjs:450-451`), nem o teste que o cobre (`plan-tool.test.mjs:571-575`).
- Não transformar o aviso novo em erro: `check` continua saindo 0 com avisos.
- Não reescrever as frases do `implementer.md` que os testes de contrato já fixam (`agent-contracts.test.mjs:33-45`, `:51`, `:139`, `:144`, `:250`, `:256`, `:269`); as regras novas entram como linhas novas.
- Não mandar o implementador acrescentar `--brief` por conta própria nem mudar a linha `CAPTURE:` (a regra "run it unchanged" de `implementer.md:48` fica).
- Não mudar a regra de checagem sem linha `CAPTURE:` (`implementer.md:55`, `:59-63`).

## Design

### AC1 -- regras de leitura, captura e relatório no implementer.md

Estado de partida: `agents/implementer.md` é o mesmo na release e no branch do E111 (o E111 só muda `scripts/capture.mjs` e `scripts/capture.test.mjs`). As três origens da linha `CAPTURE:` já levam `--brief`: o Workflow (`skills/roadmap-release/workflow/roadmap-release.js:2653`), o coordenador (`skills/plan-coordinator/workflow/coordinator.js:1508`) e o modo Agent (`skills/roadmap-release/references/operator.md:180`). Por isso a regra de captura do card é a de ler o arquivo apontado pela linha, não a de acrescentar a flag (R2). A frase de `implementer.md:49` ("When the `CAPTURE:` line carries `--brief` ... read the file at its `path`") continua igual.

Nova seção `## Reading and editing`, entre `## Fix mode` (`implementer.md:36-43`) e `## CAPTURE` (`implementer.md:45`), valendo nos dois modos. Ela traz, uma por linha, as regras abaixo (texto final em inglês, como o resto do arquivo; o plano fixa as frases exatas e o teste as compara literalmente):

- Leitura parcial: num arquivo de mais de 400 linhas, achar o trecho com Grep (`-n`) e ler com `Read` usando `offset`/`limit` de até 400 linhas; ler o arquivo inteiro só quando a tarefa muda a maior parte dele (R3). O limite de 400 linhas é o mesmo que os revisores já usam (`agent-contracts.test.mjs:63`).
- Sem releitura: não ler de novo um trecho já lido na mesma chamada, a menos que ele tenha mudado desde então; o resultado do Edit já confirma a troca.
- Captura `--brief`: para ver a saída de uma checagem capturada, achar a falha com Grep no arquivo do `path` da linha e ler só aquele trecho com `offset`/`limit`; nunca o arquivo inteiro quando passa de 400 linhas, e nunca por pipe (a proibição de `implementer.md:53` continua).
- Edit antes de Write: em arquivo que já existe, usar Edit; Write só cria arquivo novo ou substitui um arquivo que a tarefa reescreve por inteiro (R4).

Na seção `## Report` (`implementer.md:57-72`), uma linha nova depois da de `implementer.md:64`: com a linha `CAPTURE:`, o relatório em texto e `concerns` apontam a linha de captura (`path`, `sha256` e `exit`, como manda `implementer.md:52`) em vez de colar a saída do teste ou trechos do arquivo capturado; `checks[].output` continua sendo a linha JSON impressa, inteira (R5). Sem a linha `CAPTURE:`, vale a regra atual de citar a saída cortada com `[...]` (`implementer.md:63`).

Teste: um teste novo em `scripts/agent-contracts.test.mjs`, nomeado com `E116 AC1`, usa o `section` já existente no arquivo para conferir que `## Reading and editing` existe entre `## Fix mode` e `## CAPTURE` e que contém as frases de leitura parcial (com `offset`/`limit` e 400 linhas), de sem releitura, de leitura da captura pelo `path` e de Edit antes de Write; e que `## Report` contém a frase que aponta a captura. Os testes existentes do arquivo continuam passando sem mudança, inclusive a regra de stdin que precisa aparecer uma vez só (`agent-contracts.test.mjs:268-270`): as linhas novas não repetem essa frase.

### AC2 -- plan-tool check avisa tarefa grande demais

Estado de partida: `checkPlan` já avisa `task-too-wide` quando a tarefa lista mais de 4 arquivos distintos em `files` (`plan-tool.mjs:450-451`), coberto por `plan-tool.test.mjs:571-575`. Esse aviso mede largura, não volume: nos planos do roadmap pós-2.10.4 e do pós-2.8.0 há tarefas com 2 arquivos que cobrem 6 ou 7 critérios, e é esse o caso que o aviso atual não pega (R1).

Mudança: logo depois da linha `plan-tool.mjs:451`, dentro do mesmo laço por tarefa, um segundo aviso `task-too-big` com a mesma `ref` (`T<n>`) quando a tarefa tem ao menos um arquivo em `files` (`create`, `modify` ou `test`) e cobre mais de 5 critérios em `covers` ou tem mais de 5 entradas em `checks`. A mensagem, em português como as demais, diz qual dos dois limites passou, com os números, e termina em "divida a tarefa". Os dois limites ficam como constantes nomeadas no topo do módulo, perto de `TASK_FIELDS` (`plan-tool.mjs:17`). A tarefa sem arquivos (a de verificação final, `noCommit`, que nos planos reais junta de 6 a 15 checagens) nunca recebe o aviso. Os dois avisos podem sair juntos na mesma tarefa. O aviso só entra em `warnings`: a saída de texto (`plan-tool.mjs:807-808`, `:834-835`) e a `--json` (`plan-tool.mjs:829-830`) já os imprimem e o código de saída não muda.

O plano de exemplo (`scripts/fixtures/plan-tool/plan.md`) tem no máximo 1 critério e 1 checagem por tarefa, então os testes que exigem `warnings` vazio (`plan-tool.test.mjs:104`, `:113`, `:1263`) continuam verdes.

Teste: um teste novo em `scripts/plan-tool.test.mjs`, nomeado com `E116 AC2`, perto do de `task-too-wide`, usa `check(mutate(...))`: (a) uma tarefa com arquivos e 6 critérios em `covers` dá `task-too-big` com a `ref` dela e nenhum erro; (b) uma tarefa com arquivos e 6 checagens dá o aviso; (c) a tarefa 6 do exemplo, com `files` esvaziado (`create`, `modify` e `test` vazios), `noCommit: true` e 6 checagens, não dá o aviso nem erro (a tarefa 6 do exemplo modifica `README.md`, e sem `noCommit: true` uma tarefa sem arquivos dá `field-missing`, `plan-tool.mjs:102-103`); (d) uma tarefa com 5 critérios e 5 checagens não dá o aviso. Os ids citados em `covers` precisam existir no spec do exemplo, ou o caso (a) usa ids repetidos dos que existem, para não disparar `cover-unknown` (`plan-tool.mjs:496-497`); o plano escolhe a forma depois de ler o spec do exemplo.

## Deixado para o plano

- As frases exatas, em inglês, das linhas novas do `implementer.md` e do teste que as compara.
- A forma de montar o caso (a) do AC2 sem erro de `cover-unknown`.
- O nível do card: `agents/*.md` e `plan-tool.mjs` são caminhos sensíveis no SRC-02 (sobem para Pesado).
- Os gates antes de integrar: G7 e G2 a G6 (DEC-024), pelo orquestrador.
- O risco do card: se os achados da revisão por tarefa subirem contra a base do E108 depois de publicar, a regra de leitura parcial é revertida.

```json data
{
  "schema": "spec/1",
  "id": "E116",
  "title": "Dieta de contexto e de saída do implementador",
  "mode": "interactive",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dado o implementer.md depois do card, quando os contratos rodam, então as regras de leitura, captura e relatório estão presentes {verify: test; evidence: node --test plugins/productivity-tools/scripts/agent-contracts.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dado um plano com tarefa grande demais, quando plan-tool check roda, então avisa {verify: test; evidence: node --test plugins/productivity-tools/scripts/plan-tool.test.mjs}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "O que é tarefa grande demais, se o plan-tool já avisa task-too-wide acima de 4 arquivos?",
      "decision": "Aviso novo task-too-big para tarefa com ao menos um arquivo em files que cobre mais de 5 critérios ou tem mais de 5 checagens; task-too-wide fica como está.",
      "basis": "O aviso de arquivos já existe (plan-tool.mjs:450-451) e não pega as tarefas de 2 arquivos com 6 ou 7 critérios vistas nos planos reais; critérios e checagens vêm do próprio plano, então o check continua determinístico. A tarefa sem arquivos é a verificação final, que junta checagens por natureza.",
      "alternative": "Medir o tamanho em disco dos arquivos da tarefa (o resultado do check passaria a depender da árvore de trabalho) ou considerar o aviso de arquivos já suficiente (o card ficaria sem entrega).",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "A regra de captura --brief manda o implementador acrescentar --brief à linha CAPTURE?",
      "decision": "Não. A regra nova é ler o arquivo do path pelo trecho; a linha CAPTURE continua rodada sem mudança.",
      "basis": "As três origens da linha CAPTURE já levam --brief (roadmap-release.js:2653, coordinator.js:1508, operator.md:180), e implementer.md:48 manda rodar a linha sem mudança.",
      "alternative": "Mandar acrescentar --brief quando faltar, mudando o contrato da linha CAPTURE.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "A partir de que tamanho o implementador lê com offset e limit?",
      "decision": "Arquivo de mais de 400 linhas: Grep primeiro, depois Read com offset/limit de até 400 linhas; inteiro só quando a tarefa muda a maior parte dele.",
      "basis": "É o mesmo limite que os revisores já seguem (agent-contracts.test.mjs:63), e a amostra do N21 mostra 217 resultados acima de 20 mil caracteres e 158 leituras repetidas.",
      "alternative": "Sempre ler com offset/limit, qualquer tamanho.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Quando o implementador pode usar Write?",
      "decision": "Só para criar arquivo novo ou substituir um arquivo que a tarefa reescreve por inteiro; em arquivo existente, Edit.",
      "basis": "Write reenvia o arquivo inteiro como saída, que é a parte cara do gasto (SRC-02, N21).",
      "alternative": "Proibir Write em arquivo existente sem exceção.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Como o relatório aponta a captura?",
      "decision": "Com a linha CAPTURE, o texto do relatório e concerns citam path, sha256 e exit da linha em vez de colar saída; checks[].output continua a linha JSON inteira; sem CAPTURE vale a regra atual.",
      "basis": "implementer.md:52 e :64 já fixam o que a linha cita e o que vai em output; a frase nova só estende isso ao texto livre, sem mudar o que o Workflow confere.",
      "alternative": "Também tirar a saída de checks[].output sem CAPTURE, o que muda a regra de checagem do modo sem captura.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "Onde entram as regras novas no implementer.md?",
      "decision": "Numa seção nova ## Reading and editing entre ## Fix mode e ## CAPTURE, mais uma linha em ## Report; nenhuma frase fixada por teste existente muda.",
      "basis": "As regras valem nos dois modos, e os testes existentes leem por seção (agent-contracts.test.mjs:139, :249, :255), então inserir uma seção nova não quebra nenhum deles.",
      "alternative": "Espalhar as regras dentro de ## Implementation mode e ## Fix mode, repetindo-as.",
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
      "input": "Tarefa sem nenhum arquivo em files e com noCommit true, com 6 ou mais checagens (verificação final).",
      "expected": "plan-tool check não dá task-too-big."
    },
    {
      "id": "C2",
      "input": "Tarefa com 5 arquivos, 6 critérios e 6 checagens.",
      "expected": "check dá task-too-wide e task-too-big para a mesma tarefa, sem erro, e sai 0."
    },
    {
      "id": "C3",
      "input": "Tarefa com exatamente 5 critérios e 5 checagens.",
      "expected": "Nenhum aviso task-too-big."
    }
  ]
}
```
