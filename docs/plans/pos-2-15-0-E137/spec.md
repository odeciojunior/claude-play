# Spec E137 -- roadmap-release avisa a omissão de reviewLogs e grava uma pendência por ato

## Intenção

Fechar dois resíduos confirmados do roadmap-release (P8 e P6 do plano de melhorias, SRC-01 T3.3 e T3.1) sem subir nenhum teto: (1) quando a checagem de verdade do git deixa os `reviewLogs` de fora porque o comando passaria do `CMD_CAP`, o resultado do workflow passa a dizer "review logs not checked" em vez de omitir em silêncio; (2) quando uma entrada humana e um critério sem evidência automática nomeiam o mesmo critério, o registro de docs grava uma só linha `add-pending` para esse ato, não duas. As duas peças tocam só `roadmap-release.js` e `flow.test.mjs`, em série depois do E135 (já integrado na base desta branch: `isPrematureRun` existe em `roadmap-release.js`), com T3.3 antes de T3.1 (card E137, Definição de pronto).

## Escopo

Dentro:
- Peça 1 (T3.3): aviso de divergência quando os `reviewLogs` são cortados do comando de checagem por causa do `CMD_CAP`; teste `pos-2.15.0 T3.3` em `flow.test.mjs`.
- Peça 2 (T3.1): supressão da linha de critério sem evidência quando uma entrada humana pendente já nomeia o mesmo critério; teste `pos-2.15.0 T3.1` em `flow.test.mjs`.
- Medição do tamanho LF de `roadmap-release.js` antes e depois em cada commit que o edita (REQ-068).

Fora:
- `CMD_CAP` não muda (REQ-022); nenhum teto de `size.test.mjs` muda (REQ-033).
- `coordinator.js` não é editado (DEC-007, restrição "não fazer" do roadmap); `lib/` não é editado, então os embeds não mudam.
- A parada por decisão da revisão final (E138) e a descoberta de merges (E142) ficam nos seus cards.
- Nenhuma mudança em `verify-run`, no contrato pai-filho nem em campos novos do resultado.

Não fazer:
- Não alterar o sentido do teste `PT-027` existente (`flow.test.mjs:9359`): ele continua exigindo que `reviewLogs` saia do payload no estouro; o teste novo só acrescenta a exigência do aviso.
- Não mexer na pasta `docs/plans/roadmap-pos-2-15-0/` nesta branch.
- Não rodar `run-batch.mjs`, `run-baseline.mjs`, `run-trigger.mjs`, `sonda-*.mjs` nem `claude -p` (BLQ-1).

## Design

AC1 (aviso de reviewLogs omitidos). Hoje `roadmap-release.js:2914-2919` monta `checkWithLogs` com os `reviewLogs` e, se ele passa do `CMD_CAP` (`roadmap-release.js:984`), cai para `mkCheckCmd(checkBase)` sem avisar ninguém; o teste `flow.test.mjs:9359-9390` fixa só essa omissão. A mudança: no ramo `else if (MODE !== 'plan-only')` de `roadmap-release.js:2960-2964`, depois de `divergences` ser preenchido pela leitura do `verify-run` (ou pela mensagem de agente vazio), acrescentar uma divergência quando `checkFull !== checkWithLogs`, com o texto que começa por `review logs not checked:` e diz quantos logs ficaram de fora, o tamanho do comando com eles e o limite `CMD_CAP`, pedindo a conferência à mão de cada `reviews.md` na sua ref. O laço já existente `roadmap-release.js:2965` transforma cada divergência numa ação `divergence` em `operatorActions`, que é onde o resultado do workflow traz o aviso (R1). No ramo `checkTooBig` (`roadmap-release.js:2959`) nada muda: a mensagem de "not run" já cobre a checagem inteira, inclusive os logs. No modo `plan-only` os dois comandos são vazios e iguais, então nada é acrescentado. O teste novo `pos-2.15.0 T3.3` reaproveita o cenário de 24 entregáveis com slug longo de `flow.test.mjs:9376-9389`, confere que `reviewLogs` saiu do payload (como hoje) e exige uma ação `divergence` cujo `what` casa `/review logs not checked/`; no mesmo teste, o cenário de um entregável (`flow.test.mjs:9360`) não tem essa ação. Falha antes da mudança (nenhuma ação com esse texto) e passa depois.

AC2 (uma pendência por ato). O registro de docs monta `pending` em `roadmap-release.js:2146` juntando riscos aceitos, entradas humanas não executadas (`human.filter(h => !ranHuman(h))`) e `critPending`, que `roadmap-release.js:2143` gera para cada item de `out.acOpen` com a frase `critNoEvidence` (`roadmap-release.js:806` e `:818`). Uma entrada humana que nomeia AC4 e um AC4 humano em aberto (vindo de `criteriaOpen`, `roadmap-release.js:506-519`) geram hoje duas linhas `add-pending` (`recordCommands`, `roadmap-release.js:864-865`). A mudança: em `roadmap-release.js:2143`, filtrar de `out.acOpen` os itens cujo `ac` aparece como palavra inteira (limite de palavra antes e depois, para que AC1 não case AC10, como `matchesCriterion` em `roadmap-release.js:65-78` já garante para as linhas do plano) no `what` de alguma entrada humana que entra no mesmo `pending` (as não executadas, R3); fica a linha da entrada humana, que diz qual é o ato (R2). `ownerReview.criteriaOpen` (`roadmap-release.js:2905`) e a ação `human-act` (`roadmap-release.js:2907-2910`) continuam com todos os critérios abertos, porque só o registro de pendências tinha a duplicata. O teste novo `pos-2.15.0 T3.1` segue o molde de `AC2 documentação pela CLI` (`flow.test.mjs:3893-3902`): spec com `needsPerson` cujo `what` nomeia AC4 e linha de plano `{ ac: 'AC4', kind: 'human' }`; no prompt de `E1:docs1`, entre os comandos `add-pending`, exatamente um cita AC4. O teste existente de `flow.test.mjs:3893`, cuja entrada humana não nomeia AC1, continua exigindo as duas linhas.

AC3 (tetos). As duas mudanças somam algumas centenas de caracteres em `roadmap-release.js`, que mede hoje 235.940 caracteres LF contra o teto de 255.000 (REQ-033; folga que a E140 AC6 exige ainda acima de 15.000). `coordinator.js` não é tocado. Cada commit que edita `roadmap-release.js` informa o tamanho LF antes e depois, medido com node depois de trocar CRLF por LF (REQ-068). Verificação: `size.test.mjs` e o `flow.test.mjs` do plan-coordinator (G10).

Requisitos: REQ-022 (AC1, `CMD_CAP` intacto), REQ-023 (AC2), REQ-033 (AC3), REQ-036 (testes `pos-2.15.0 T3.3` e `pos-2.15.0 T3.1`, cada um falha antes e passa depois), REQ-068 (mensagens de commit).

## Deixado para o plano

- Ordem das tarefas: T3.3 primeiro, T3.1 depois, cada uma com teste primeiro (vermelho) e depois o código.
- Texto exato da divergência depois do prefixo `review logs not checked:` e a forma da expressão regular do limite de palavra, desde que respeitem R1 a R3.
- Rodar G10 e o `flow.test.mjs` do roadmap-release inteiro antes de entregar; G1 antes do merge, nunca junto com G7 ou G8 (porta 48731).

```json data
{
  "schema": "spec/1",
  "id": "E137",
  "title": "roadmap-release avisa a omissão de reviewLogs e grava uma pendência por ato",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dada uma checagem de reviewLogs omitida por passar do CMD_CAP, quando a etapa termina, então o resultado traz o aviso review logs not checked. {verify: test; evidence: grep -q 'pos-2.15.0 T3.3' plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs && node --test --test-name-pattern 'pos-2.15.0 T3.3' plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dada uma entrega com entrada humana que nomeia AC4 e AC4 humano em aberto, quando o registro de docs é montado, então há um só add-pending que cita AC4. {verify: test; evidence: grep -q 'pos-2.15.0 T3.1' plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs && node --test --test-name-pattern 'pos-2.15.0 T3.1' plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    },
    {
      "id": "AC3",
      "text": "Dadas as mudanças em roadmap-release.js, quando se medem os tetos, então passam. {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Onde o resultado do workflow traz o aviso review logs not checked?",
      "decision": "Como mais uma divergência, acrescentada depois da leitura do verify-run quando o comando com reviewLogs passou do CMD_CAP; o laço existente a converte numa ação divergence em operatorActions.",
      "basis": "SRC-01 T3.3 aceita concern ou divergência; a divergência usa o caminho já existente de roadmap-release.js:2959-2965, sem campo novo no resultado, e o run vira needs-operator, como no caso irmão checkTooBig, porque alguém precisa conferir os logs à mão.",
      "alternative": "Um campo novo concerns no nível do resultado (mkResult), sem mudar o status do run.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Quando a entrada humana e o critério sem evidência nomeiam o mesmo critério, qual linha de pendência fica?",
      "decision": "Fica a linha da entrada humana; a linha critNoEvidence daquele critério sai do pending do registro de docs, e ownerReview.criteriaOpen e a ação human-act continuam com todos os critérios.",
      "basis": "A entrada humana diz qual é o ato e já cita o critério; a frase critNoEvidence é genérica. Só o registro de pendências tinha a duplicata (REQ-023).",
      "alternative": "Fundir as duas numa só linha com o texto humano e a frase do critério, arriscando cortes por fitCell.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Quais entradas humanas contam para dizer que um critério já está nomeado, e como se reconhece o nome?",
      "decision": "Só as entradas humanas que entram no mesmo pending (as não marcadas como efeito já executado), com o id do critério casado como palavra inteira no what, para que AC1 não case AC10.",
      "basis": "Uma entrada marcada como executada vai para docsMaybe (roadmap-release.js:2150-2151) e pode sair do pending; se ela suprimisse a linha do critério, o ato ficaria sem pendência. O limite de palavra segue a regra de matchesCriterion (roadmap-release.js:65-78).",
      "alternative": "Contar todas as entradas humanas, inclusive as executadas, e casar o id por substring simples.",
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
      "input": "Comando de checagem grande demais mesmo sem reviewLogs (checkTooBig).",
      "expected": "Só a divergência já existente de comando não executado; nenhum aviso extra de review logs."
    },
    {
      "id": "C2",
      "input": "Modo plan-only.",
      "expected": "Nenhuma checagem e nenhum aviso de review logs."
    },
    {
      "id": "C3",
      "input": "Entrada humana que cita AC10 e AC1 humano em aberto.",
      "expected": "As duas linhas de pendência continuam, porque AC1 não é nomeado."
    },
    {
      "id": "C4",
      "input": "Entrada humana que não cita critério nenhum e AC1 humano em aberto (teste AC2 documentação pela CLI).",
      "expected": "As duas linhas de pendência continuam, como hoje."
    }
  ]
}
```
