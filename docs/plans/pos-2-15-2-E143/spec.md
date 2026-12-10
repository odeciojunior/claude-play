# Spec E143 -- Evidência dos critérios medida por captura assinada

## Intenção

Hoje o `roadmap-release` pede a um agente sonnet que rode as linhas de evidência dos critérios executáveis e devolva `{ac, command, exit}` por conta própria (`plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js:2653-2684`). O Bash do Claude Code mostra o exit 1 de `grep` e `test` sem saída como "no output", e o agente relata 0: foi assim que o E136 integrou com o AC4 falso-verde (fonte: `docs/plans/2026-12-07-plano-correcoes-falhas-de-sessao.md`, seção 2, achado 1, e linha W1; REQ-001). Os portões já são medidos por linha assinada do `capture.mjs` (`measureTxt`, `roadmap-release.js:1566-1567`; `capturedMeasure`, `:352-362`; `rereadMeasure`, `:1568-1597`). Esta entrega faz a evidência dos critérios passar pelo mesmo caminho: o exit de cada critério é o da linha de captura assinada, e uma linha sem captura válida nunca conta como verde.

## Escopo

Dentro:

- Medição da evidência pelo `capture.mjs run ... --brief --bash <comando>`, com o exit lido da linha assinada e releitura por `capture.mjs line` quando a linha faltar ou não conferir.
- Critério sem captura válida conta como não rodado (problema, não verde); captura com exit diferente de 0 registra a falha e segue para a correção que já existe (`gates-fix`).
- Atualização do stub de testes `plugins/productivity-tools/skills/roadmap-release/workflow/fixtures/flow-exec.mjs` para que as respostas de evidência ganhem a linha de captura, e testes novos nomeados `E143` em `flow.test.mjs`.

Fora:

- `coordinator.js` (DEC-006); `release-specplan.js`; `lib/` (se o plano precisar tocar `lib/`, roda `node plugins/productivity-tools/scripts/embed.mjs --check` nos 5 alvos, mas a solução desenhada não precisa).
- A cópia congelada `tools/measure/fixtures/workflow-com-single/roadmap-release.js`, que é dado de medição, não código vivo.
- Os prompts fixados em `tools/measure/arms/*-atual.md`: o texto da evidência não está entre eles (conferido por busca), então nenhum braço muda.
- A pasta do roadmap (`docs/plans/roadmap-pos-2-15-2/`): a branch de entrega não a edita.

O que não fazer: não subir nenhum teto de tamanho (REQ-027, DEC-006); não aceitar o `exit` relatado pelo agente como prova quando falta a captura; não mudar o caminho dos portões (`measureTxt`, `capturedMeasure`, `gateFromCapture`) além de reutilizá-lo.

## Design

**AC1 (agente que relata exit 0 sem captura não passa).** Em `runEvidence` (`roadmap-release.js:2653`), cada linha de `acExec()` (`:2647`) vira uma definição `{ name: p.ac, kind: 'exit', cmd: p.command }` e o prompt de evidência (`:2657-2664`) passa a listar, sob cada linha `<ac>: <command>` (formato mantido, que os testes de `flow.test.mjs:754-777` conferem), o comando de captura no mesmo molde de `measureTxt`: `node "<plugin>/scripts/capture.mjs" run --nonce <nonce> --task <E>-evidence --cwd <wt> --brief --bash <shq(comando)>`. O agente devolve em cada resultado o campo `capture`, a linha JSON copiada literalmente. O schema `S_EVID` (`:1488`) ganha `capture: STR` nos itens (opcional, para que a linha que não é comando continue podendo voltar sem captura). Depois de `validEv` (`:2656`), o workflow monta uma medida `{ gates: results.map(r => ({ name: r.ac, ran: true, capture: r.capture })) }` casada por `matchEvidence` (`:452`) e passa por `rereadMeasure` (`:1568`), que chama `capturedMeasure` e, para cada linha sem captura válida, pede ao `script-runner` o `capture.mjs line` da mesma nonce. O exit de cada critério passa a ser o `exit` de `gateResult(medida, ac)`. Sem resultado capturado, o critério vira o problema `criterion <ac>: no valid capture line (<motivo de gateWhy>)`, e o fluxo segue como hoje com `command not run` (`:2678`): com `maxFixRounds: 0` a entrega não integra. Teste em `flow.test.mjs` com nome que começa por `E143`: o stub de evidência devolve `results: [{ ac: 'AC1', command: 'npm test -- a', exit: 0, capture: null }]`, a releitura recebe a recusa padrão do stub (`lineRefusal`, `fixtures/flow-exec.mjs:216-219`), e a asserção é `merged === false` com o erro casando `/no valid capture/`.

**AC2 (captura com exit 1 registra a falha e despacha a correção).** Quando a captura válida traz `exit` 1, `problems` (`:2676-2682`) recebe `criterion <ac>: "<comando>" exited 1: <log>`, com o exit da captura e não o relatado. `red`, `out.externalRun` (`:2668-2673`) e `stale` (`:2683`) passam a usar o mesmo exit capturado. O retorno `ok: false` leva `branchGates` (`:2715-2732`) a compor `gates green, but the evidence failed` e despachar o `gates-fix` com esse texto. Teste `E143 red capture: ...` em `flow.test.mjs`: o stub de evidência devolve `exit: 0` relatado com uma captura assinada de exit 1 para o mesmo comando, a primeira rodada falha, a chamada `E1:gates-fix1` existe e o seu prompt contém `exited 1`; a segunda rodada de evidência volta com captura de exit 0 e a entrega integra.

**AC3 (teto de tamanho).** O arquivo `roadmap-release.js` mede 236.713 caracteres antes da entrega; a mudança reutiliza `rereadMeasure`, `capturedMeasure` e o molde do comando de `measureTxt`, sem duplicar texto, para caber nos 6.287 caracteres até 243.000. `plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs` (tetos de 300.000 com folga de 10.000 e 255.000 do E119) continua verde e nenhum teto é alterado. Cada commit que mexe no arquivo informa o tamanho LF antes e depois (regra da fonte, seção 4).

**Stubs (risco do card).** Em vez de editar cada uma das 18 respostas `results: [...]` de `flow.test.mjs` e `prompts.test.mjs`, `fixtures/flow-exec.mjs` ganha, ao lado de `withCapture` (`:203-213`), um passo em `liveAgent` (`:272-285`, junto da normalização de `headSha` em `:283`) que, para cada resultado sem a chave `capture`, procura no prompt a linha de captura (`CAP_LINE`, `:196`) cujo `--bash` desfeito é o comando do resultado e anexa `captureLine` (`:198-202`) com o `exit` relatado. Um resultado com a chave `capture` presente (inclusive `null`) fica como veio, e é assim que os testes E143 simulam a falta de captura ou a captura divergente.

**Comando com `&&` (risco do card).** A linha inteira vai em `--bash`, como nos portões; a instrução de rodar a linha unida por `&&` numa chamada só fica. A regra da linha que não é um comando (`exit 2`, `:2662`) continua: sem captura, esse resultado falha como `no valid capture line`, e a mensagem mantém o exit relatado quando ele é diferente de 0 (`exited 2 (not captured)`), para que o teste E56 AC2 (`flow.test.mjs:761-771`) siga verde.

## Deixado para o plano

- A ordem das tarefas (stub primeiro, depois os testes vermelhos E143, depois `roadmap-release.js`) e o texto exato do prompt de evidência, dentro do orçamento de tamanho.
- Ajustes nos testes existentes que conferem o prompt de evidência ou chamam `staleRun` (`flow.test.mjs:6130-6339`), se o passo central do stub não bastar.
- Medir o tamanho LF depois de cada tarefa que toque `roadmap-release.js`.

```json data
{
  "schema": "spec/1",
  "id": "E143",
  "title": "Evidência dos critérios medida por captura assinada",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dado um agente de evidência que relata exit 0 sem linha de captura válida, quando o workflow mede o critério, então o critério não passa. {verify: test; evidence: grep -c 'E143' plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs && node --test --test-name-pattern 'E143' plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dado uma captura com exit 1, quando o workflow a lê, então registra a falha e despacha a correção (teste nomeado E143 red capture). {verify: test; evidence: grep -c 'E143 red capture' plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs && node --test --test-name-pattern 'E143 red capture' plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    },
    {
      "id": "AC3",
      "text": "Dado o roadmap-release.js alterado, quando se mede o tamanho em LF, então fica em até 243.000 e os tetos continuam verdes (SRC-01). {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs && node -e \"const s=require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js','utf8').split(String.fromCharCode(13)).join('');console.log(s.length);process.exit(s.length>243000?1:0)\"}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Quando a captura e o exit relatado pelo agente divergem, qual vale?",
      "decision": "Vale o exit da linha de captura assinada; o exit relatado só entra na mensagem quando não há captura válida e ele é diferente de 0.",
      "basis": "REQ-001 manda ler a evidência da linha assinada; o relato é justamente o que falhou no W1 da fonte.",
      "alternative": "Exigir que os dois coincidam e tratar divergência como falha de infraestrutura.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "O que acontece com um critério cuja captura falta ou não confere depois da releitura?",
      "decision": "Conta como não rodado: entra em problems como 'no valid capture line' e segue o laço de correção existente, como 'command not run' hoje; antes, rereadMeasure tenta capture.mjs line com rótulo '<E>:ev<n>' (sem ':evidence', para não colidir com os stubs que casam /:evidence/).",
      "basis": "A fonte (seção 4, E143) diz que linha sem captura válida conta como não rodado, problema e não verde; reutilizar rereadMeasure evita texto novo no arquivo com teto.",
      "alternative": "Parar a entrega como infraestrutura (infra) na primeira captura ausente.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Qual nonce e qual task cada linha de evidência usa?",
      "decision": "Nonce derivada do rótulo da tentativa e do índice da linha ('<RUN_TAG>:<rótulo>:a<i>', saneada como gateNonce) e task '<E>-evidence', para que a tentativa -retry não reuse a nonce da primeira.",
      "basis": "gateNonce (roadmap-release.js:1564) já usa rótulo e índice; a fonte cita '<RUN_TAG>:<E>:ev<i>' e --task '<E>-evidence', e o rótulo da tentativa contém o E e a rodada.",
      "alternative": "Nonce só por rodada (evRound), repetida na tentativa -retry.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Como atualizar os stubs de teste que devolvem results simples?",
      "decision": "Um passo central em fixtures/flow-exec.mjs anexa a captura a todo resultado sem a chave capture, a partir da linha de captura do prompt; os testes E143 passam capture explicitamente.",
      "basis": "É o mesmo desenho de withCapture para os portões (flow-exec.mjs:203-213) e cobre o risco do card sem editar 18 stubs.",
      "alternative": "Editar cada stub de evidência em flow.test.mjs e prompts.test.mjs.",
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
      "input": "Linha de evidência que não é um único comando (dois comandos unidos por 'e'), devolvida pelo agente com exit 2 e sem captura.",
      "expected": "O critério falha com 'exited 2 (not captured)'; nunca conta como verde."
    },
    {
      "id": "C2",
      "input": "Captura válida mas com nonce de outra tentativa ou de outro comando (cmdDigest diferente).",
      "expected": "checkCapture recusa, a releitura por capture.mjs line é tentada e, sem linha válida, o critério conta como não rodado."
    },
    {
      "id": "C3",
      "input": "Linha de evidência unida por && cuja primeira parte sai 1 sem saída.",
      "expected": "O comando inteiro roda em --bash e a captura registra exit 1; o critério falha e a correção é despachada."
    }
  ]
}
```
