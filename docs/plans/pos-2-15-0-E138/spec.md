# Spec E138 -- Só uma decisão que existe desliga a parada da revisão final

## Intenção

Hoje a revisão final do roadmap-release desliga a parada por decisão (`decide`) sempre que a nota do dono contém qualquer texto no formato `DEC-<n>` (`plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js:2640`). Uma nota que cita um DEC inexistente, por engano ou por invenção, deixa um achado `decisao` seguir direto para o `final-fix`, sem a decisão registrada que o `OWNER_DEC` (`roadmap-release.js:1904`) exige. Este entregável faz a parada só desligar quando a nota cita um DEC que existe na tabela de decisões do roadmap (resíduo P7, REQ-024), e ajusta o literal que o arnês de medição confere (`STAGE_CALL`, REQ-025), dentro da regra de corte de SRC-01 T3.2 e sem subir teto (REQ-033).

## Escopo

Dentro:
- Parte (a), produto: `preflight.mjs` passa a informar, na saída do `discover`, a lista dos ids de decisão que existem na tabela de decisões lida do alvo; `roadmap-release.js` usa essa lista para decidir `decide` na revisão final; testes novos e ajuste só de dados nos testes que dependiam de "qualquer DEC desliga a parada".
- Parte (b), arnês: `tools/measure/run-batch.mjs` passa a conferir o literal novo de `final-review` e recusa o da 2.15.0; testes de `run-batch.test.mjs` acompanham.

Fora:
- Restringir os ids conhecidos por status ou origem (só vigentes, só origem dono): fica fora (ver R2).
- A etapa de spec e a de plano: a parada por regra que contradiz decisão registrada (`ruling.contradicts`) não usa a nota e não muda.
- `release-specplan.js` (o laço filho não tem `decide`), `coordinator.js` (DEC-007, restrição "não editar") e `fixtures/flow-exec.mjs`.
- O campo `pendingDecisions` da descoberta e o seu tratamento.

O que não fazer:
- Não rodar `run-batch.mjs`, `run-baseline.mjs`, `run-trigger.mjs`, `sonda-*.mjs` nem `claude -p` (BLQ-1); a parte (b) só roda os testes unitários de `run-batch.test.mjs`.
- Não mudar o sentido de nenhum teste existente: só dados do cenário ou a cópia do literal.
- Não acrescentar campo ao contrato entre o workflow pai e o filho (`childOf: 'release-workflow'`, `roadmap-release.js:2338`).
- Não editar a pasta `docs/plans/roadmap-pos-2-15-0/`.

## Desenho

**AC1 (parte a, produto).** A fonte dos ids conhecidos é a saída do `discover` do preflight (R1). Em `plugins/productivity-tools/skills/roadmap-release/scripts/preflight.mjs`, `discoverRoadmap` já faz o parse dos textos do roadmap lidos do alvo, ou da base quando o alvo não tem a pasta (`preflight.mjs:739-747`), e monta o objeto devolvido em `preflight.mjs:846-860`. Entra uma função pura exportada `decisionIdsOf(parsed)`, que devolve os ids da coluna 0 das linhas de `parsed.blocks.decisions.decisions.rows` que casam `^DEC-\d+$`, sem repetição, qualquer que seja o status (R2), e `[]` quando o bloco de decisões falta (acesso com encadeamento opcional, sem lançar). O objeto de `preflight.mjs:846` ganha `decisionIds: decisionIdsOf(parsed)` ao lado de `pendingDecisions`. A chave segue nas fatias assinadas da descoberta sem outra mudança (`roadmap-release.js:1629-1636`). Em `roadmap-release.js`, depois da validação de `pendingDecisions` (`roadmap-release.js:1647`), entra uma constante de escopo do script com os ids conhecidos, que vale `disc.decisionIds` quando é lista e `[]` em qualquer outro caso, sem recusar a descoberta (R3). Na chamada da revisão final (`roadmap-release.js:2640`), `decide` passa a ser falso só quando algum id casado por `/\bDEC-\d+\b/g` na nota (`noteE`, `roadmap-release.js:1994`) está nessa lista. O limite de palavra atual fica, então `ADEC-1` e `DEC-1a` seguem sem desligar a parada. O `halt('decide before a fix', ...)` de `runReviewLoop` (`roadmap-release.js:133-134`) não muda. O teste novo, em `plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs`, tem nome com prefixo `pos-2.15.0 T3.2`. Com a nota `DEC-999` e a descoberta com `decisionIds: ['DEC-12']` (por `discOver`, que `fixtures/flow-exec.mjs:265` e `:306` já aceitam) e um achado `decisao` em `E1:final-1-r1`, ele espera `E1:final-fix1` ausente, `failKind` `decisao` e o erro `decide before a fix` (hoje o fluxo segue para o fix). O mesmo teste chama `decisionIdsOf` sobre um `parsed` mínimo e confere a lista, a exclusão de id malformado e o `[]` sem bloco de decisões. O `flow.test.mjs` já testa exportações do preflight que moldam a descoberta (`commitTrailerOf` em `flow.test.mjs:5306-5313`, `compactCard` em `flow.test.mjs:9236`), e é por isso que `preflight.test.mjs` não muda (R4).

Testes existentes com DEC na nota, conferidos um a um:
- `PT-026` (`flow.test.mjs:1042-1060`), caso `realDec` (`:1053-1059`). Depende da regra antiga: o achado `decisao` vai ao fix com `DEC-12` na nota. O cenário passa a declarar `discOver: { decisionIds: ['DEC-12'] }`. O caso `fakeDec` (`:1044-1051`) não muda.
- `E58 AC1` (`flow.test.mjs:4655-4672`), nota com DEC-20 e DEC-12. O cenário passa a declarar `decisionIds: ['DEC-20', 'DEC-12']`. Ele não passa por achado `decisao` na revisão final (a revisão padrão é limpa, `fixtures/flow-exec.mjs:323`), então a declaração só alinha o cenário ao AC1.
- `e78NoDecision` (`flow.test.mjs:4734-4739`), nota com DEC-21. Passa a declarar `decisionIds: ['DEC-21']`, pelo mesmo motivo.
- `E90 AC2` (`flow.test.mjs:4987-5007`), que SRC-01 não listou. Depende da regra antiga: a retomada `keep DEC-21 as registered` vai ao `final-fix1`. O `exec` de `run` passa a declarar `discOver: { decisionIds: ['DEC-21'] }`; os casos de parada (`undefined`, `''`, `keep it as registered`) e todas as asserções ficam como estão.
Nenhum desses testes muda de sentido: só os dados do cenário.

O pino do literal em `plugins/productivity-tools/skills/roadmap-release/workflow/review.test.mjs:739-743` (o `includes` da linha 742) passa a conter o trecho novo de `decide`. A contagem de uma só ocorrência de `decide: ` (linha 740) e o nome do teste ficam (R5).

**AC2 (parte b, arnês).** Em `tools/measure/run-batch.mjs:996`, o `literal` de `STAGE_CALL['final-review']` passa a ser cópia exata, com os escapes de string JS, do último argumento da chamada `reviewLoop('final', ...)` gravado pela parte (a). Fica um só `literal`, sem `literals`, para que o da 2.15.0 seja recusado por `checkLoopWorkflow` com `options drift` (`run-batch.mjs:1042-1045`). Em `tools/measure/run-batch.test.mjs`, entra um teste com prefixo `pos-2.15.0 T3.2`, no molde do `pos-2.15.0 T1.5` (`run-batch.test.mjs:3250-3259`). Ele lê o `WORKFLOW` real, espera `checkLoopWorkflow(wf, 'final-review')` sem erro e, trocando o literal novo pelo da 2.15.0 (`decide: !/\bDEC-\d+\b/.test(String(noteE || ''))`), espera `UsageError` com `options drift`. Duas cópias do literal da 2.15.0 nesse arquivo passam ao literal novo, só como dado (R5): a do caso do teste `B3: startup refusals on the final slice` (`run-batch.test.mjs:3220`) e a constante `NEW` do teste `T1.5` (`run-batch.test.mjs:3252`), cujo `OLD` anterior à 2.15.0 segue recusado. O uso `decide: true` do arnês em `run-batch.mjs:2377` não muda. Depois da parte (a) e antes da parte (b), `run-batch.test.mjs` falha nesses dois testes, porque eles leem o `roadmap-release.js` real. As duas partes fecham na mesma branch antes dos portões.

**AC3 (regra de corte de SRC-01, revisão opus).** Medição desta spec contra a regra de SRC-01 T3.2:
- Arquivos da parte (a): quatro (`preflight.mjs`, `roadmap-release.js`, `flow.test.mjs`, `review.test.mjs`). SRC-01 previa `preflight.test.mjs` no lugar de `review.test.mjs`, mas não viu o pino de `review.test.mjs:742`. O teste da função nova fica em `flow.test.mjs` (R4), e é isso que mantém a conta em quatro. Com o teste em `preflight.test.mjs`, seriam cinco e o E138 sairia.
- Em `roadmap-release.js`: cerca de 150 a 250 caracteres (uma constante e a troca da expressão de `decide`), longe de 1.500. O arquivo tem hoje 236.606 bytes, abaixo do teto de 255.000 (REQ-033).
- Contrato pai-filho: nenhum campo novo. A chave nova é só da saída do preflight, fonte que SRC-01 T3.2 prevê.
- Testes: nenhuma mudança de sentido, só dados (lista acima).
O revisor opus confere e registra o veredito. Se discordar, o E138 é descartado por DEC com a pendência registrada, como diz o card.

## Deixado para o plano

- A forma exata da constante e da expressão de `decide` em `roadmap-release.js`, desde que a semântica acima valha. A parte (b) copia o texto que a parte (a) commitar.
- A ordem: tarefa da parte (a), depois tarefa da parte (b), na mesma branch. G1 só fica verde depois da (b), porque `run-batch.test.mjs:3220` e `:3252` leem o workflow real.
- Teste primeiro em cada parte (REQ-036): os testes `pos-2.15.0 T3.2` falham antes e passam depois.
- Cada commit que edita `roadmap-release.js` informa o tamanho LF antes e depois, medido com node depois de trocar CRLF por LF (REQ-068).
- Portões ao fim: G1, G9 e G10 (o `size.test.mjs` confere os tetos), G2, G5 e G11.

```json data
{
  "schema": "spec/1",
  "id": "E138",
  "title": "Só uma decisão que existe desliga a parada da revisão final",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dada uma nota que cita um DEC inexistente e um achado de decisão, quando a revisão final roda, então o fluxo para antes de final-fix; os três testes antigos passam com a decisão declarada no cenário. {verify: test; evidence: grep -q 'pos-2.15.0 T3.2' plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs && node --test --test-name-pattern 'pos-2.15.0 T3.2' plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs && node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dado o literal novo de final-review, quando checkLoopWorkflow roda, então o aceita e recusa o da 2.15.0. {verify: test; evidence: grep -q 'pos-2.15.0 T3.2' tools/measure/run-batch.test.mjs && node --test --test-name-pattern 'pos-2.15.0 T3.2' tools/measure/run-batch.test.mjs}"
    },
    {
      "id": "AC3",
      "text": "Dada a spec da parte (a), quando a revisão opus a lê, então confirma que cabe na regra de corte de SRC-01 (até 4 arquivos, cerca de 1.500 caracteres em RR, sem campo novo no contrato, sem mudança de sentido em teste); senão o E138 é descartado por DEC. {verify: human; evidence: revisor opus da spec do E138, no registro da revisão}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "De onde vêm os ids de decisão conhecidos que a revisão final consulta?",
      "decision": "Da saída do discover do preflight: uma chave nova decisionIds com os ids da tabela de decisões lida do alvo (preflight.mjs:739-747), calculada por uma função pura exportada decisionIdsOf(parsed).",
      "basis": "SRC-01 T3.2 prevê a saída do preflight como fonte. A descoberta atual só traz pendingDecisions (decisões do executor pendentes, preflight.mjs:600-615), que não inclui a decisão de origem dono que o OWNER_DEC (roadmap-release.js:1904) manda registrar no alvo antes da retomada. O preflight já lê e faz o parse desse arquivo no alvo, e o workflow não lê arquivos sem um agente.",
      "alternative": "Uma leitura nova da tabela de decisões pelo workflow (um agente a mais antes da revisão final), sem tocar o preflight.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Quais linhas da tabela de decisões contam como decisão que existe?",
      "decision": "Toda linha cujo id casa ^DEC-\\d+$, qualquer que seja o status (vigente, pendente ou substituída).",
      "basis": "O card e REQ-024 pedem só que o DEC exista. A regra de não reabrir decisões registradas fica com os revisores e com a parada de spec, que não mudam. Filtrar por status ou origem mudaria o sentido de mais testes e pediria mais código em RR.",
      "alternative": "Contar só decisões vigentes, ou só as de origem dono.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "O que o workflow faz quando a descoberta não traz decisionIds ou traz um valor que não é lista?",
      "decision": "Trata como lista vazia, sem recusar a descoberta: nenhum DEC é conhecido e a parada por decisão segue ligada.",
      "basis": "É o lado seguro, porque a falha só pode manter a parada. Recusar, como faz pendingDecisions (roadmap-release.js:1647), pediria decisionIds no dado padrão de fixtures/flow-exec.mjs:306, um quinto arquivo além da regra de corte.",
      "alternative": "Recusar a descoberta quando decisionIds não é lista, como pendingDecisions.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Onde fica o teste da função nova do preflight?",
      "decision": "Em flow.test.mjs, dentro do teste pos-2.15.0 T3.2, ao lado dos testes que já importam exportações do preflight (commitTrailerOf em flow.test.mjs:5306, compactCard em flow.test.mjs:9236); preflight.test.mjs não muda.",
      "basis": "Mantém a parte (a) em quatro arquivos, porque o pino de review.test.mjs:742, que SRC-01 não previu, é obrigatório. A função é pura e molda a descoberta que o workflow lê, como as já testadas ali. A escolha fica exposta para o revisor opus de AC3.",
      "alternative": "Teste em preflight.test.mjs sobre discoverRoadmap com o repositório de fixture (cinco arquivos na parte a, acima da regra de corte, e o E138 sairia).",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "O que fazer com as cópias do literal da 2.15.0 que testes existentes conferem (review.test.mjs:742, run-batch.test.mjs:3220 e :3252)?",
      "decision": "Atualizar cada cópia para o literal novo, só como dado, e manter os nomes, as asserções e o OLD anterior à 2.15.0 do teste T1.5.",
      "basis": "Esses testes leem o workflow real e falhariam com o literal antigo. Atualizar só o dado preserva a cobertura sem mudar o sentido, e o teste T3.2 novo cobre a recusa do literal da 2.15.0.",
      "alternative": "Remover os testes T1.5 e o pino E90 AC2 de review.test.mjs como superados pelo teste T3.2.",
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
      "input": "Nota DEC-999, descoberta com decisionIds sem DEC-999 e achado decisao na revisão final.",
      "expected": "Para antes de final-fix com decide before a fix e failKind decisao."
    },
    {
      "id": "C2",
      "input": "Nota com ADEC-1 ou DEC-1a e DEC-1 entre os decisionIds.",
      "expected": "A parada segue ligada: o limite de palavra não casa esses textos."
    },
    {
      "id": "C3",
      "input": "Nota que cita um DEC conhecido e um desconhecido.",
      "expected": "Basta o conhecido: a parada desliga e o achado vai ao final-fix."
    },
    {
      "id": "C4",
      "input": "Descoberta sem a chave decisionIds, ou com valor que não é lista.",
      "expected": "Nenhum erro de descoberta; a parada por decisão segue ligada."
    },
    {
      "id": "C5",
      "input": "decisionIdsOf sobre parsed sem bloco de decisões, ou com linha de id malformado.",
      "expected": "Devolve [] sem lançar, ou a lista sem o id malformado; uma linha com status substituída conta como conhecida (R2)."
    }
  ]
}
```
