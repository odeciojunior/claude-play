# Spec E122 -- Retomadas sem repetição

Card E122 de `docs/plans/2026-12-04-roadmap-pos-2-10-4.md` (REQ-018, REQ-019, REQ-027, REQ-048, REQ-049; plano `docs/plans/2026-12-03-plano-release-pos-2-10-4.md`, N15). Os números de linha citados abaixo foram medidos na base `release/pos-2.10.4` com a 2.12.0 publicada; os do N15 (`:1164`, `:3187`, `:3322`) são anteriores à divisão do workflow e não valem mais.

## Intenção

Uma invocação do `roadmap-release` que cai no meio não deve, ao ser retomada, pagar de novo o que já foi aprovado. Três peças, todas sobre mecanismo que já existe: (1) a aprovação da revisão final passa a ser gravada também quando a invocação falha depois dela; (2) a saída de `run-record key`, copiada por um agente, passa a ser assinada e, quando a cópia não confere, a leitura é repetida em vez de refazer spec e plano, e o motivo de não reaproveitar spec ou plano fica registrado; (3) o registro no roadmap reprova só erro novo do checker, comparado com uma linha de base guardada no chamador, sem mudar o checker vendorizado.

## Escopo

Dentro:

- `plugins/productivity-tools/scripts/run-record.mjs`: `key` assinada e com a versão do plugin; `approve` com a versão e com a árvore de um commit dado.
- `plugins/productivity-tools/lib/release-shared.mjs` (`skipReview`) e a regeneração das cópias embutidas em `roadmap-release.js` e `release-specplan.js`.
- `plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js`: gravação da aprovação final na falha, leitura assinada e repetida da chave, linha de base do checker.
- `plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js`: motivo de não reaproveitar spec ou plano.
- Testes: `workflow/flow.test.mjs` (evidência dos três critérios) e `scripts/run-record.test.mjs` (contrato do script).

Fora:

- O pedido único de autorizações: saiu do card (N15; existe desde a 2.5.0).
- `check-roadmap.mjs` (o do plugin e as cópias vendorizadas em cada roadmap) e `roadmap.mjs` do tracker: nada muda neles.
- `coordinator.js` e as libs embutidas nele (`progress-state.mjs`, `plan-digest.mjs`, `external-auth.mjs`): nenhuma peça os altera.
- Medir fingerprints distintos por entrega (N01) e o lote pago: são do E128.
- Bump de versão, tag, push, `README.md` e `plugin.json`.

O que não fazer:

- Não reaproveitar aprovação final sobre árvore diferente da revisada: a comparação de árvore de `run-record.mjs:48-55` continua a guarda, com `run.json` e `reviews.md` fora dela.
- Não mudar rótulo, modelo nem quantidade de chamadas no caminho feliz (ver "Chamadas contadas").
- Não aceitar erro do checker que não estava na linha de base, nem afrouxar a recusa de erro novo que o tracker já faz por escrita (`roadmap.mjs:306-314`).

## Design

### Critério 1 -- aprovação final gravada na falha

Hoje a aprovação final só é gravada em `roadmap-release.js:2812`, depois de `branchGates` (`:2810`); toda falha entre a revisão aprovada (`:2684`) e esse ponto passa por `fail` (`:2091-2095`), que chama `persistReviews('failed')` sem estágio, e a retomada refaz a revisão inteira porque `skipReview` (`lib/release-shared.mjs:167-171`, embutido em `roadmap-release.js:221-225`) não acha `recorded.final`.

Mudança: quando `finalLoop` termina `ok` sem ter sido pulado (`skipFin` falso, `:2677`), o workflow guarda o par `{ at: <headSha da última rodada aprovada>, tip: sync.targetTip }`; `fail` passa a chamar `persistReviews('failed', 'final', tip)` enquanto esse par existir e a gravação de `:2812` ainda não tiver ocorrido. O `approve` sai pelo mesmo `recAt` (`:2370`), dentro do agente de review-log que a falha já lança (`:2082`, "Run first ... ignore a failure"), então nenhuma chamada nova. Sem `headSha` de 40 hexadecimais na revisão aprovada, nada é gravado (fail safe).

Em `run-record.mjs`, `approve` aceita no payload um campo opcional `at` (SHA completo): a árvore gravada em `final.tree` é a de `git ls-tree -r <at>` com as mesmas exclusões de `treeKey` (`:48-55`), em vez de `HEAD`. `approve` com `at` calcula a árvore antes de gravar qualquer coisa. Ele sai com código diferente de 0 e não grava nem commita nada quando `at` não tem 40 hexadecimais, não resolve para um commit ou não é ancestral de `HEAD` (`git merge-base --is-ancestor <at> HEAD`). O teste de `run-record.test.mjs` cobre os três casos. Assim uma correção de gates commitada depois da revisão muda a árvore e a retomada revisa de novo; uma falha sem commit novo (gate vermelho por ambiente, evidência externa, orçamento) preserva a árvore e a revisão não é refeita. Sem `at`, o comportamento de hoje (árvore de `HEAD`) fica igual, e é o que a gravação de sucesso de `:2812` continua usando.

Versão do plugin: `run-record.mjs` lê `version` de `../.claude-plugin/plugin.json` relativo ao próprio arquivo; `approve` grava `final.version` e `key` imprime `version`. `skipReview` passa a exigir, para `final`, `r.version === k.version` além de spec, plano, árvore e ponta do alvo. Um `run.json` gravado antes desta versão não tem `version` e a revisão final é refeita uma vez depois da atualização (R8).

Teste em `flow.test.mjs`: executor simulado com revisão final aprovada e gates reprovando sem commit; confere que o review-log da falha recebeu o `approve ... final <tip>` com `at`; na retomada, a chave lida traz `recorded.final` igual e nenhum rótulo `E*:final-*` é lançado. Variante: correção de gates commitada antes da falha faz a árvore divergir e a revisão roda.

### Critério 2 -- chave assinada e leitura repetida

A chave é copiada literalmente por agentes: o de setup (`roadmap-release.js:2378`, haiku) e o de sync (`:2665`, sonnet), e lida por `runKey` (`:1062-1064`), que só faz `JSON.parse`. Uma cópia alterada que ainda é JSON passa; uma que não é vira `null`, e então `K0` (`:2383`) some, `skipRev` de spec e plano (`release-specplan.js:879`, `:1057`) dá falso e spec e plano são revistos e corrigidos, trocando o fingerprint.

Mudança em `run-record.mjs`: `key` imprime `{ recorded, spec, plan, tree, version, digest }`, com `digest = fnv1a(JSON.stringify(canon(resto)))`, importando `canon` e `fnv1a` de `lib/plan-digest.mjs` (mesma assinatura das fatias, `plan-digest.mjs:178-180`, e de `capture.mjs`). No workflow, uma função pura nova `signedKey(s)` devolve `{ key, why }`: `why` é `empty`, `not-json` ou `digest-mismatch`; `runKey` fica como está, porque também lê saídas de `pre-merge.mjs reuse` (`:2181`) e de `baseline` (`:1077`), que não são assinadas.

Repetição: quando `signedKey` falha, o workflow relança só a leitura, `node "<RR>" key "<wt>" <dir>`, por `productivity-tools:script-runner`, até 2 vezes (haiku low, depois sonnet medium), com rótulos `<E>:record-key-r<n>` (setup) e `<E>:sync-key-r<n>` (sync). A primeira cópia que confere vira `K0` ou a chave do sync de `:2677`; se nenhuma confere, segue o caminho de hoje (`K0` nulo) com o motivo registrado. Essas chamadas só existem quando a cópia veio corrompida.

Motivo do não reaproveitamento: `release-specplan.js` recebe, além de `K0`, `keyWhy` (o `why` da última leitura, ou vazio) e, quando `specSkip` ou `planSkip` dá falso, empurra em `out.concerns` uma linha `spec review not reused: <motivo>` / `plan review not reused: <motivo>`, com o primeiro motivo que se aplica, calculado por uma função pura: chave ilegível (`keyWhy`), nenhum registro do estágio, blob diferente do registrado, spec ou plano reescrito nesta invocação (nota do dono), falha de `check` na carga, lacunas do plano (`planGaps`). `out.concerns` já chega ao `reviews.md` por `persistReviews` (`roadmap-release.js:2082`) e ao relatório.

Teste em `flow.test.mjs`: setup devolve uma chave com um caractere trocado; a repetição devolve a chave assinada; nenhum rótulo `E*:spec`, `E*:plan` nem de revisão de spec ou plano é lançado. Variante: as duas repetições também corrompidas levam ao caminho de hoje e a concern `spec review not reused: digest-mismatch`. Em `run-record.test.mjs`: `key` assinada confere com `fnv1a(canon(...))` e traz `version`; os testes existentes que comparam a saída de `key` (`:76`) passam a ignorar ou conferir `digest` e `version`.

### Critério 3 -- linha de base do checker no chamador

Hoje `recordVerdict` (`roadmap-release.js:973`) reprova qualquer `checker.errors > 0` (`:1026`), lido de `brief --json` pelo read-back (`verify-run.mjs` `buildRead`, `:175-191`, que já devolve `errors` e até 10 `errorCodes`). Um erro antigo do roadmap reprova todo registro e o docs fecha com `docsOk: false` (`:2268`).

Mudança, só no chamador: `recordVerdict` recebe `checkerBase` (`{ errors, errorCodes }` ou `null`) e troca a linha de `:1026` por: erro novo quando `errors > base.errors` ou quando algum código de `errorCodes` não está em `base.errorCodes`; sem base, a regra de hoje. Quando a lista de códigos chega ao corte de 10 (`buildRead`), vale só a contagem, mais os códigos visíveis. A falha passa a nomear os códigos novos.

Origem da base: um valor por invocação, `CHECK_BASE`, ao lado de `CHECKERS` (`:1978`). No primeiro `recordStatus` (`:1982`) da invocação, a base é o checker desse próprio read-back (`:2029-2030`): as escritas do grupo são só comandos do tracker, que já recusa erro novo por escrita (`roadmap.mjs:306-314`), logo todo erro visto ali já existia, desde que o read-back não seja nulo e traga `checker.errors` numérico. Se não trouxer, `CHECK_BASE` continua vazio, aquele registro usa a regra de hoje e o próximo read-back válido define a base. Os registros seguintes e o docs (`:2255`) comparam com `CHECK_BASE`, que não é atualizado depois (um erro que um registro introduzisse à mão nunca entra na base). No caminho que recupera uma fusão interrompida (`:2358`), o docs pode ser o primeiro registro da invocação: só então, antes do agente de docs, um `readBack` (`:1634`) com rótulo `<E>:docs-base-read` mede a base. O checker vendorizado e o do plugin não mudam.

Teste em `flow.test.mjs`: um roadmap simulado com um erro antigo (código presente na base) e registro que não adiciona nada passa em `recordStatus` e no docs (`docsOk: true`); um código novo, ou a contagem maior, reprova nomeando o código. Testes puros de `recordVerdict` (`:3271-3353`) ganham o parâmetro `checkerBase`.

### Chamadas contadas (REQ-027)

Caminho feliz: nenhuma mudança de rótulo, modelo ou quantidade de chamadas. A peça 1 só altera o texto do agente de review-log no caminho de falha; a peça 2 só lança chamadas quando a cópia da chave não confere; a peça 3 usa read-backs que já existem, e só o caminho de recuperação de fusão interrompida sem registro anterior ganha `<E>:docs-base-read`. Rótulos novos, todos fora do caminho feliz: `<E>:record-key-r1`, `<E>:record-key-r2`, `<E>:sync-key-r1`, `<E>:sync-key-r2`, `<E>:docs-base-read` (e as fatias do read-back). Nas retomadas o efeito esperado é menos chamadas (revisão final, revisões de spec e plano e reautorização deixam de se repetir); medir isso é do lote pago da 2.13.0 (E128).

### Tamanho e coordinator.js (REQ-018)

Nenhuma peça cresce `coordinator.js` nem lib embutida nele: `release-shared.mjs` é embutido só em `roadmap-release.js` (`:53-226`) e `release-specplan.js` (`:15`), e `plan-digest.mjs` só é importado, não editado. A DEC do teto do `coordinator.js` já está registrada (DEC-044, orçamento de 95.000 LF; `coordinator.js` mede 90.087), o que cumpre a definição de pronto; nenhuma peça deste card cresce esse arquivo. `roadmap-release.js` mede 246.928 caracteres LF contra o teto de 255.000 de `size.test.mjs:27`; `release-specplan.js` mede 75.181 contra 120.000. O crescimento cabe nessa folga; código que não couber vai para `run-record.mjs` (script, não embutido).

## Deixado para o plano

- Divisão em tarefas por peça (cada uma entregável sozinha) e ordem: a peça 1 depende da versão em `key` e `approve`, que a peça 2 também toca em `run-record.mjs`.
- Ponto exato onde o par `{ at, tip }` é guardado e limpo no fluxo de `roadmap-release.js` entre `:2684` e `:2812`.
- Embed: `node plugins/productivity-tools/scripts/embed.mjs` nas cópias de `release-shared.mjs` e `--check` nos 5 alvos.
- Medir o tamanho final de `roadmap-release.js` contra os tetos de `size.test.mjs` e `discovery-slices.test.mjs`.
- Ajustar os testes existentes que fixam a forma de `key` ou o texto do prompt do review-log, sem remover nenhum.

```json data
{
  "schema": "spec/1",
  "id": "E122",
  "title": "Retomadas sem repetição",
  "mode": "interactive",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dada uma falha depois da revisão final aprovada, quando a invocação retoma sobre a mesma árvore, então a revisão não é refeita {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dada uma cópia corrompida do run-record key, quando a retomada lê, então repete a leitura sem refazer spec e plano {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    },
    {
      "id": "AC3",
      "text": "Dado um erro antigo do checker, quando o registro roda, então só erro novo reprova {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Que árvore a aprovação final gravada na falha deve guardar?",
      "decision": "A árvore do commit revisado (campo opcional at no payload de approve), com as exclusões de treeKey; sem at, a árvore de HEAD como hoje.",
      "basis": "Risco do card: não reaproveitar aprovação de árvore diferente; uma correção de gates commitada depois da revisão não foi vista pelo revisor final.",
      "alternative": "Gravar a árvore de HEAD no momento da falha, como a gravação de sucesso.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "De onde vem a versão do plugin que entra na chave da aprovação final?",
      "decision": "run-record.mjs lê version do plugin.json do próprio plugin; approve grava final.version, key imprime version e skipReview a exige só no estágio final.",
      "basis": "O workflow não lê arquivos; o script roda da mesma pasta do plugin em execução, então a versão lida é a que executa.",
      "alternative": "Passar a versão como argumento do workflow.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Como assinar a saída de run-record key?",
      "decision": "Campo digest = fnv1a(JSON.stringify(canon(resto))), com canon e fnv1a de lib/plan-digest.mjs.",
      "basis": "É a assinatura já usada nas fatias e em capture.mjs, e as duas funções já estão embutidas em roadmap-release.js.",
      "alternative": "sha256Hex do mesmo texto.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Quantas vezes repetir a leitura da chave quando a cópia não confere?",
      "decision": "Até 2 repetições por script-runner, a primeira em haiku low e a segunda em sonnet medium; depois, o caminho de hoje com o motivo registrado.",
      "basis": "A repetição só roda com cópia corrompida; duas tentativas com troca de modelo seguem o padrão de repetição de cópia do registro de status, com menos gasto.",
      "alternative": "Até 5 tentativas, como o registro de status.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Mudar runKey ou criar uma leitura nova para a chave assinada?",
      "decision": "Função pura nova signedKey(s) devolvendo key e why; runKey fica como está.",
      "basis": "runKey também lê as saídas de pre-merge reuse e de baseline, que não são assinadas.",
      "alternative": "Exigir digest dentro de runKey.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "De onde vem a linha de base do checker que o registro compara?",
      "decision": "Um valor por invocação: o checker do read-back do primeiro recordStatus, nunca atualizado depois; só quando o docs é o primeiro registro (recuperação de fusão interrompida) um read-back antes do docs mede a base. Erro novo = contagem maior ou código fora da base.",
      "basis": "As escritas do recordStatus são só comandos do tracker, que já recusa erro novo por escrita, então o caminho feliz não ganha chamada (REQ-027).",
      "alternative": "Um read-back antes de cada registro, com uma chamada a mais no caminho feliz.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R7",
      "question": "Onde registrar por que spec ou plano não foram reaproveitados?",
      "decision": "Em out.concerns de release-specplan.js, uma linha por estágio com o primeiro motivo que se aplica, que já chega ao reviews.md e ao relatório.",
      "basis": "Sem campo novo no run.json nem chamada nova; o log de revisões é onde a pessoa lê a retomada.",
      "alternative": "Um campo reason no run.json.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R8",
      "question": "Um run.json gravado antes desta versão, sem version em final, vale como aprovação?",
      "decision": "Não: sem version a revisão final é refeita uma vez depois da atualização.",
      "basis": "A chave pedida inclui a versão do plugin; aceitar ausência reaproveitaria aprovação feita por outra versão.",
      "alternative": "Tratar version ausente como igual.",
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
      "input": "Correção de gates commitada depois da revisão final aprovada, e a invocação cai antes da gravação de sucesso.",
      "expected": "A aprovação é gravada com a árvore do commit revisado; na retomada a árvore diverge e a revisão final roda de novo."
    },
    {
      "id": "C2",
      "input": "As duas repetições da leitura da chave também vêm corrompidas.",
      "expected": "K0 fica nulo como hoje e o reviews.md registra spec review not reused e plan review not reused com o motivo digest-mismatch."
    },
    {
      "id": "C3",
      "input": "Revisão final aprovada sem headSha de 40 hexadecimais e falha logo depois.",
      "expected": "Nada é gravado para o estágio final; a retomada revisa de novo."
    },
    {
      "id": "C4",
      "input": "Roadmap com mais de 10 códigos de erro antigos, cortados no read-back.",
      "expected": "Vale a contagem mais os códigos visíveis; contagem maior que a base reprova."
    },
    {
      "id": "C5",
      "input": "Retomada que recupera uma fusão interrompida, sem recordStatus antes do docs.",
      "expected": "Um read-back antes do docs mede a base; só erro fora dela reprova o docs."
    }
  ]
}
```
