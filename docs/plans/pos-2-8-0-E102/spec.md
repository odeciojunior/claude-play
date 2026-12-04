# Spec E102 -- A medida antecipada usa a base já gravada

## Intenção

O reuso do run-record baseline existe no preflight desde o E86 (`roadmap-release.js:2101`, `2109`), mas a medida antecipada mede sempre (`roadmap-release.js:1903-1925`) e, com ela presente, o preflight pula o passo de baseline (`roadmap-release.js:2094`). O reuso fica inalcançável no caminho normal (DEC-065). O card devolve o critério 3 do E99 (REQ-113) a pedido direto do dono (DEC-070): quando há um registro do mesmo commit e dos mesmos gates, a medida antecipada não mede e o preflight usa o registro pelo caminho do E86. Sai na 2.10.4, com a volta 2.10.5.

## Escopo

Dentro:

- `roadmap-release.js`: o passo 1 do prompt antecipado consulta `run-record.mjs baseline` e devolve `skipped=true` quando ele imprime JSON; o `const RR` sobe para antes do bloco antecipado;
- `run-record.mjs baseline`: recusa o prep com gate vermelho;
- testes em `flow.test.mjs` e `run-record.test.mjs`;
- uma linha de lacuna agy na seção Open gaps do `plugins/productivity-tools/README.md`;
- publicação da 2.10.4 com a volta 2.10.5, feita pelo orquestrador.

Fora:

- `coordinator.js`, `lib/` e `agents/` não mudam (diff vazio);
- sem porte agy (DEC-004, DEC-057); o `roadmap-release-agy.py` não muda;
- prep gravado no fim da execução, `measuredSha` no prep e cache de medida (alternativas rejeitadas na DEC-049 e na DEC-065);
- a divisão do `.js` (DEC-023, DEC-056).

O que não fazer: não subir a trava de 286.500; não devolver o registro pela medida antecipada (`recorded` no `S_EARLY`), que custaria caracteres e duplicaria o caminho do E86; não mudar `recordedBaseline` (`roadmap-release.js:1180-1183`) nem o `prepNow` (`roadmap-release.js:2140`).

## Desenho

**Critério 1 (registro que serve é usado).** No passo 1 do prompt antecipado (`roadmap-release.js:1909`), a condição passa a ser: se o `rev-parse` falhar, ou se `node "${RR}" baseline "${A.repo}" ${shq(PRE_TARGET)} ${GATES_KEY}` imprimir JSON, `skipped=true`. Sem pares `branch:dir`, o script lê só o prep do diretório git comum (`run-record.mjs:6-8`, `122-131`, `148`; já entregue no E99). Com o passo 1 pulando, a medida antecipada não cria worktree, não roda setup nem mede, e `EARLY` fica nulo (`roadmap-release.js:1917`). Então `SKIP` fica vazio (`roadmap-release.js:2094`), e o preflight faz o setup, a instalação e o passo 4 do E86. Ele roda `baseline` de novo com o próprio `TARGET` e os pares, devolve `recorded`, e o `.js` aceita por `recordedBaseline` (`roadmap-release.js:2109`). Essa função confere `targetHead` contra a HEAD do worktree de integração, `gatesKey` e `validMeasure`. A conferência repete no preflight: um alvo que se mova entre as duas chamadas não passa. O `const RR` (`roadmap-release.js:1965`) sobe para logo antes do `EARLY_ON` (`roadmap-release.js:1903`), sem mudar o texto, porque `pluginRootOf` e `A` já existem ali (R2). Teste em `flow.test.mjs`, junto aos da medida antecipada (`flow.test.mjs:6666-6725`) e aos do E86 (`flow.test.mjs:5754-5790`). A resposta de `preflight-early` é `{ skipped: true }` quando o prompt traz o comando `baseline`, e a de `preflight` vem de `recordedPre` com o prep do mesmo `headSha` e do mesmo `GATES_KEY`. O teste confere:

- o prompt antecipado contém `run-record.mjs" baseline` com o alvo e o `GATES_KEY`;
- os rótulos seguem `preflight-early`, discovery, `preflight`, sem `preflight:reread-g*`;
- não há ação `preflight:*`;
- o prompt do `E1:setup` traz a base gravada.

**Critério 2 (sem registro, mede como antes).** Quando o script sai 1 (sem prep, outro `gatesKey`, outro alvo ou gate vermelho, R3) ou 2, o passo 1 não pula, e os passos 2 e 3 seguem como hoje. O teste atual da medida antecipada (`flow.test.mjs:6712`, rótulos `preflight-early`, `preflight:reread-g0`, `preflight:reread-g1`, discovery) fica verde sem mudança de rótulos. Ele ganha a conferência de que o prompt antecipado traz o comando `baseline`. O teste do preflight com medida antecipada (`flow.test.mjs:6724`, sem `run-record.mjs" baseline` no prompt do preflight) também fica.

**Quando o registro foi medido naquele commit.** O prep é gravado por `recAt` (`roadmap-release.js:2587`, no `run.json` pelo `approve`) e por `prepRun` (`roadmap-release.js:2975`, no diretório git comum). Os dois usam `prepNow` (`roadmap-release.js:2140`), que grava `targetHead = lastGood`, sobrescreve `baseline.headSha` com `lastGood` e grava os gates do `BASE`. O `lastGood` vem de quatro lugares:

1. Preflight: `pre.targetHead` (`roadmap-release.js:2124`). Os gates foram medidos nesse commit, ou vieram de um prep aceito nele.
2. Depois do merge: `g.m.headSha` (`roadmap-release.js:2430-2431`). Os gates que a medida pós-merge trouxe foram medidos nesse commit, ou reusados da medida da branch com a mesma árvore (E99). O `refreshBaseline` (`roadmap-release.js:724-731`) mantém a entrada anterior de um gate que essa medida não trouxe.
3. Commit só de registro de status: `read.head` (`roadmap-release.js:2256`). Não foi medido.
4. Commit do estágio de docs: `meas.head` (`roadmap-release.js:2486`). Não foi medido pelos gates.

O registro só confere quando o alvo não andou desde a gravação, ou seja, na retomada com o alvo parado (DEC-067). Nesse caso o `targetHead` costuma ser do tipo 3 ou 4, com gates medidos num commit anterior do tipo 1 ou 2. O dado gravado não guarda o commit medido, porque o `headSha` foi sobrescrito. Nem o `.js` nem o `run-record.mjs` podem distinguir os quatro casos sem campo novo, que custaria caracteres do `.js` e foi rejeitado (DEC-049, DEC-065). O script não promete o que o dado não dá. Ele só recusa o prep com gate vermelho (R3), e o limite que sobra fica registrado (R4).

**Recusa do prep vermelho (R3).** Em `run-record.mjs`, `matches` (`run-record.mjs:125`) passa a exigir que, quando `p.baseline.gates` for um array, toda entrada tenha `ran !== false` e `exit === 0`. Um baseline sem array de gates segue como hoje: o `.js` o recusa depois por `validMeasure`, e as fixtures do E86 (`run-record.test.mjs:38`, `99`, `125`) usam esse formato. A regra vale para o prep do arquivo e para o do `run.json` dos pares, e o comentário de uso (`run-record.mjs:6-8`) cita a recusa. Prep vermelho sai 1: a medida antecipada mede, e o preflight do caminho do E86 também. O E86 não quebra, porque a saída 1 sempre foi "mede de novo". Em `run-record.test.mjs`, ao lado do teste do E99 (`run-record.test.mjs:121-147`), entram três casos: prep com um gate `exit: 1` sai 1; com `ran: false` sai 1; o mesmo prep com todos `exit: 0` imprime. O `roadmap-release-agy.py` chama o mesmo `baseline` (`roadmap-release-agy.py:848`) e passa a medir quando o prep é vermelho, o lado seguro.

**Critério 3 (README).** Na seção Open gaps (`plugins/productivity-tools/README.md:85`), depois da linha do E99, entra uma linha no formato das outras. Ela diz que, no agy, não há medida antecipada, então a consulta do `run-record baseline` antes dela (E102) não tem par. Diz também que o preflight do `roadmap-release-agy.py` lê o mesmo `run-record.mjs baseline`, que agora recusa prep com gate vermelho, e que essa metade do par não foi portada (DEC-004, DEC-057). O delegado (opus) confere e cita no `log.md` do roadmap.

**Critério 4 (publicação).** O orquestrador publica a 2.10.4 com a volta `volta/productivity-tools-2.10.5`, no rito da DEC-064, e confere o cache `~/.claude/plugins/cache/claude-play/productivity-tools/2.10.4/`. O delegado registra a conferência no `log.md`. A versão sobe só no branch de release (DEC-042).

**Tamanho do `.js` (R5).** Medido em 286.173 caracteres LF, estimativa de cerca de 82 a mais (não medido). O teto do card é de 120 LF, com o arquivo em até 286.293. Passar disso volta ao delegado, e a trava de 286.500 não sobe (DEC-056). O `size.test.mjs` segue abaixo de 290.000.

**Chamadas contadas (DEC-060).** No caminho feliz sem registro que sirva, as chamadas não mudam em número, modelo nem esforço: `preflight-early` (sonnet medium), as releituras e o preflight. Na retomada com o alvo parado e o prep verde, `preflight-early` continua e devolve `skipped`. As chamadas `preflight:reread-g*`, uma por gate, deixam de existir, e o preflight (sonnet medium) faz setup, instalação e consulta, sem medir. A troca condiciona chamadas contadas, gatilho da DEC-060, então o lote pago é decidido pelo delegado antes da publicação (H1).

## Deixado para o plano

- A ordem das tarefas e o texto exato do teste novo de `flow.test.mjs` (resposta de `preflight-early` em função do prompt, como em `flow.test.mjs:6669-6671`).
- Medir o `.js` depois da edição (contagem LF) e registrar o número no plano.
- Rodar os testes do `.py` sem o CLI agy dentro do G10, para confirmar que nenhum deles espera prep vermelho aceito.
- Gates do card: G10 (`node tools/gate/linux-run.mjs`, DEC-037), G2 e G5.

```json data
{
  "schema": "spec/1",
  "id": "E102",
  "title": "A medida antecipada usa a base já gravada",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dado um run-record baseline do mesmo commit e dos mesmos gates, quando a medida antecipada começaria, então ele é usado {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dada a falta de um run-record baseline que sirva, quando a medida antecipada começa, então os gates são medidos como antes {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    },
    {
      "id": "AC3",
      "text": "Dado o README do productivity-tools, quando lido depois do merge, então a seção Open gaps cita a lacuna agy deste card {verify: human; evidence: delegado (opus) confere plugins/productivity-tools/README.md e cita no log.md do roadmap}"
    },
    {
      "id": "AC4",
      "text": "Dado o candidato 2.10.4, quando publicado, então o cache do plugin mostra a versão nova {verify: human; evidence: delegado (opus) confere o cache; conferência no log.md do roadmap}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Como a medida antecipada usa o registro?",
      "decision": "O passo 1 do prompt antecipado devolve skipped=true quando run-record.mjs baseline <repo> <alvo> <gatesKey> imprime JSON; o preflight usa o registro pelo caminho do E86 (roadmap-release.js:2101, 2109).",
      "basis": "Desenho anotado da DEC-065 e do ownerNote: cerca de 82 LF, sem campo novo no S_EARLY, e a conferência do registro roda de novo no preflight contra a HEAD do worktree de integração.",
      "alternative": "Devolver recorded na medida antecipada e aceitar por recordedBaseline no bloco da linha 1917 (critério 3 do E99), com mais caracteres no .js.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Como o prompt antecipado acessa o caminho do run-record.mjs, declarado depois dele?",
      "decision": "Subir o const RR (roadmap-release.js:1965) para logo antes do EARLY_ON (roadmap-release.js:1903), sem mudar o texto.",
      "basis": "Custa 0 caracteres; pluginRootOf e A já existem nesse ponto (R7 do E99).",
      "alternative": "Repetir o caminho por extenso no prompt antecipado.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "O run-record.mjs baseline recusa prep com gate vermelho?",
      "decision": "Sim: quando baseline.gates é um array, toda entrada precisa de ran !== false e exit === 0; senão sai 1. Baseline sem array segue como hoje.",
      "basis": "Base vermelha não medida naquele commit pode esconder uma falha corrigida por commit de docs e depois regredida; base verde não medida só reprova o card seguinte (DEC-065). A saída 1 já é mede de novo, então o E86 não quebra, e as fixtures sem array seguem verdes.",
      "alternative": "Copiar isRedBaseline com as definições dos gates, que o script não recebe; ou recusar no .js, gastando caracteres.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "O que fazer com o prep verde cujo targetHead é commit de status ou de docs não medido?",
      "decision": "Aceitar, como limite registrado: o prep não guarda o commit medido (prepNow sobrescreve headSha com lastGood, roadmap-release.js:2140), e o card seguinte é medido contra essa base verde.",
      "basis": "Com base verde, uma regressão trazida por commits não medidos aparece como falha nova do card seguinte (reprova, não deixa passar); campo de commit medido no prep custa caracteres do .js e foi rejeitado na DEC-049 e na DEC-065.",
      "alternative": "Gravar measuredSha no prep e exigir árvore igual (cerca de 380 LF, DEC-065).",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Qual o teto do roadmap-release.js neste card?",
      "decision": "120 LF a mais, arquivo em até 286.293 caracteres LF; passar volta ao delegado; a trava de 286.500 não sobe.",
      "basis": "Estimativa de cerca de 82 LF sobre 286.173 medidos; folga de 327 (DEC-056, DEC-005).",
      "alternative": "Usar a folga inteira de 327.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": [
    {
      "id": "H1",
      "kind": "decision",
      "what": "Decisão do lote pago antes da publicação da 2.10.4.",
      "why": "Na retomada com prep verde as chamadas preflight:reread-g* deixam de existir, o que é gatilho da DEC-060; o caminho feliz não muda.",
      "blocking": false,
      "workaround": "AC1 a AC3 entram no branch sem a decisão; só a publicação espera."
    },
    {
      "id": "H2",
      "kind": "decision",
      "what": "Autorização da publicação da 2.10.4 com a volta 2.10.5 (push de main, tag e branch de volta).",
      "why": "AC4 depende da publicação, delegada ao opus pela DEC-058 e pedida pela DEC-070.",
      "blocking": false,
      "workaround": "AC1 a AC3 entram no branch de release sem a publicação."
    }
  ],
  "externalEffects": [
    {
      "id": "X1",
      "what": "Push de main, da tag anotada productivity-tools--v2.10.4 e da branch volta/productivity-tools-2.10.5.",
      "target": "repositório remoto origin (GitHub)"
    }
  ],
  "edgeCases": [
    {
      "id": "C1",
      "input": "Prep do mesmo alvo e gatesKey com um gate exit 1 ou ran false.",
      "expected": "run-record.mjs baseline sai 1; a medida antecipada mede como antes."
    },
    {
      "id": "C2",
      "input": "O prep confere na medida antecipada, mas recordedBaseline o recusa no preflight (gates fora das definições).",
      "expected": "O preflight para com ação de operador, como já faz o caminho do E86 (roadmap-release.js:2109, 2114); nenhuma base recusada é usada."
    },
    {
      "id": "C3",
      "input": "O alvo anda entre a medida antecipada e o preflight.",
      "expected": "O baseline do preflight não confere o novo targetHead e o preflight mede."
    },
    {
      "id": "C4",
      "input": "Prep de outro gatesKey ou de outro targetHead.",
      "expected": "run-record.mjs baseline sai 1; a medida antecipada mede como antes."
    }
  ]
}
```
