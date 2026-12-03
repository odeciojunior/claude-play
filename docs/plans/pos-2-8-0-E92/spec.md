# Spec E92 -- Ciclo da tarefa externa registrado

## Intenção

Fechar três lacunas do lançamento de tarefa externa do `roadmap-release` (REQ-047, REQ-048, REQ-049) e uma da revisão do E81 (achado 9), sem abrir caminho em que um efeito externo rode duas vezes com uma única autorização:

1. `authorizeExternal` aceita um item com payload (`{ item, round }`), e o identificador nu continua valendo.
2. Uma tarefa externa que rodou e falhou ganha um estado próprio ("rodou, falhou, nova rodada autorizada"): ela só roda de novo com uma autorização nova da rodada seguinte, e roda uma vez.
3. Em `DONE`, quando o implementador diz que o efeito não se aplica, `recordRun` e `closeEffect` não registram efeito feito.
4. `restoreFromLog` deixa de trazer de volta a linha `BLOCKED` de uma tarefa externa cujo efeito uma pessoa depois deu como concluído.

Quando houver dúvida, a regra é pedir a autorização de novo. A rodada autorizada se prende à contagem de marcas escritas pela pessoa, e nunca a um texto que uma retomada mecânica possa repetir.

## Escopo

Dentro:

- `plugins/productivity-tools/lib/external-auth.mjs` e as cópias embutidas em `roadmap-release.js` e `coordinator.js`, regeneradas por `scripts/embed.mjs` (DEC-016).
- `plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js`: leitura de progresso, retenção por autorização, `closeEffect`/`recordRun`, `restoreFromLog`, operação de dúvida e o comentário do argumento.
- `plugins/productivity-tools/agents/implementer.md`: a instrução do campo `effect`.
- Testes: `skills/plan-coordinator/scripts/progress.test.mjs` (AC1), `skills/roadmap-release/workflow/flow.test.mjs` (AC2, AC3 e a peça 4), e o orçamento em `skills/plan-coordinator/workflow/flow.test.mjs:856-858`, que passa de 90.000 para 91.000 (DEC-042).
- Documentação: `skills/roadmap-release/references/operator.md` (marca "ran and failed" e item de rodada), `skills/roadmap-release/references/config.md` (forma do item) e a lacuna agy em `plugins/productivity-tools/README.md`, seção Open gaps (REQ-101).

Fora:

- Porte ao agy (`roadmap-release-agy.py`, `coordinator-agy.py`). Nenhum porte (DEC-004); só a linha de lacuna no README.
- Rodadas no `plan-coordinator`. Ele continua recusando relançar passo externo (`external-relaunch` em `progress.mjs`) e recusa item com rodada.
- Encurtar ou extrair código existente do `.js` (DEC-023). Subir a trava de 284.500 ou usar a reserva de 340 sem decisão do delegado (DEC-041, DEC-044).

O que não fazer:

- Não pôr o item de rodada em nenhum `resumeWith` fora da operação `authorize-external` que o pede.
- Não aceitar o item nu `E:T<n>` como autorização de rodada nova.
- Não gravar linha em `externalRun` para efeito que não se aplica.

## Medidas e orçamento

Medidas em `e1c8e7e`, em caracteres LF: `roadmap-release.js` tem 283.210, e `coordinator.js` tem 89.761. A trava do `.js` é de 284.500 (`discovery-slices.test.mjs:122-125`). O teto deste card no `.js` é de +500, o que dá no máximo 283.710 (DEC-041, DEC-044). A reserva de 340 serve primeiro o E99 e não é usada aqui. O `coordinator.js` só cresce pela lib embutida e vai até 91.000 (DEC-042).

Orçamento por peça no `roadmap-release.js`, com estimativa de rascunho:

| Peça | Orçamento (LF) | Estimativa |
|---|---|---|
| P1, payload em `external-auth.mjs` (conta igual no `coordinator.js`) | 230 | cerca de 220 |
| P3, DONE sem efeito | 140 | cerca de 135 |
| P4, `restoreFromLog` | 30 | cerca de 20 |
| P2, estado de nova rodada | 100 restantes | cerca de 330 |

P1, P3 e P4 cabem no teto. Pela estimativa, P2 passa o teto em cerca de 230 (H1).

Ordem de entrega: P1, P4, P3 e P2, medindo os dois arquivos depois de cada peça. Se a soma passar de 500, cortar nesta ordem:

1. O comentário novo da lib sai para `references/config.md`, e no código fica só a forma `{ item, round }`.
2. A frase nova da operação de dúvida vira uma remissão curta a `references/operator.md`.
3. O prefixo do status em `recordRun` encurta para `round <k> after a failure: `.
4. Se ainda passar de 500, a P2 para sem merge e espera H1. P1, P3 e P4 seguem.

O `coordinator.js` só tem a P1. Se passar de 91.000, isso volta ao delegado (DEC-042).

## Design

**AC1 (payload por item).** Em `lib/external-auth.mjs:2-9`, `parseAuthorizeExternal` passa a aceitar, além das strings de hoje, um objeto `{ item, round }`. `item` segue a gramática atual, e `round` é opcional. As chaves fora de `item` e `round` são recusadas pela mensagem de erro existente (`:7`). O objeto é normalizado para a string canônica `"<item>#<k>"`, ou para `item` puro quando não há `round`. A regex de `:5` ganha o sufixo opcional `(#[1-9]\d*)?` depois do `@<fp>`, e assim uma retomada que devolve a string normalizada passa de novo. `items` continua uma lista de strings. Por isso `isAuthorized` (`:10`), `settleAuth` (`roadmap-release.js:3483-3487`), `boundItems` (`:1670`) e `finalResume` (`:3488-3493`) não mudam.

Em `externalHold` (`:12-17`) entra um quinto parâmetro, `round = 1`. Com `round > 1`, a busca e o item pedido levam `#<round>`. O item nu, ou o item `@<fp>` sem sufixo, não satisfaz uma rodada, e um item de rodada não satisfaz a primeira execução. Em `bindAuthorizations` (`:18-21`), o item nu de rodada também se prende ao plano: `E18:T4#2` vira `E18:T4@<fp>#2`.

No `coordinator.js`, `validateArgs` (`:1127-1134`) continua aceitando só `plan:T<n>@<8 hex>`. Um objeto sem `round` entra como o item puro, e um item com `#k` é recusado pela mensagem atual (R4). A chamada de `:1816` não passa `round`.

O teste fica em `plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs`, que importa `../../../lib/external-auth.mjs`. Ele confere estes casos:

- O objeto com `round` é aceito como `"E18:T4#2"`.
- O objeto sem `round` é aceito como `"E18:T4"`.
- `"E18:T4"` nu e `"gate:G3"` continuam valendo.
- Uma chave desconhecida, um `round` não inteiro e um `round` em `gate:` são recusados.
- `externalHold` com `round = 2` pede `E18:T4@<fp>#2` e aceita `E18:T4#2` e `E18:T4@<fp>#2`.

O comentário do argumento em `roadmap-release.js:40` ganha `{ item, round }`. `config.md` descreve a forma.

**AC2 (rodou, falhou, nova rodada autorizada).** A pessoa registra o estado com um commit vazio de assunto `"<E> T<n> awaiting person: ran and failed"`. Esse assunto cai no prefixo `awaiting person:` já lido em `:2960`, e por isso a tarefa sai de `doneMap` e volta como lacuna (`:2968-2970`), como acontece com `confirmed not run`.

A leitura de progresso (`marksTxt`, `:2959`) passa a devolver `ranFailed`: o `n` repetido uma vez por commit com esse assunto no intervalo, só para as tarefas cuja marca mais nova é essa. O campo é obrigatório em `S_PROGRESS_EXT` (`:1771`). A rodada exigida é `rnd(n) = ocorrências de n em ranFailed + 1`. Ela entra como quinto argumento de `externalHold` nas três chamadas: `holdOf` (`:2998`), `authorizedExt` (`:3060`) e `held` (`:3062`). Sem o item `#<rnd>`, a tarefa fica em `AWAITING AUTHORIZATION`. A operação `authorize-external` existente (`opTasks`, `:2992-2997`) pede `"<E>:T<n>@<fp>#<k>"` e o põe no `resumeWith`.

Com o item, a marca de lançamento é escrita (`:3078`) e o implementador roda uma vez. `recordRun` (`:3039-3043`) prefixa o status com `ran, failed, round <k> authorized: ` quando `rnd > 1`. O log da branch e o resultado dizem o estado.

A operação de dúvida (`:2982-2984`) ganha a terceira saída: se rodou e falhou, a pessoa adiciona a marca, e uma autorização nova é pedida. `operator.md` explica o caso.

Os testes em `roadmap-release/workflow/flow.test.mjs` conferem:

- Com `ranFailed: [1]` e `authorizeExternal: [{ item: 'E1:T1', round: 2 }]`, o rótulo `E1:t1:impl` é chamado uma vez, e `externalRun` de `E1:T1` começa com `ran, failed, round 2 authorized`.
- Com só `'E1:T1'`, nenhum implementador roda, a tarefa fica em `AWAITING AUTHORIZATION`, e a operação pede `E1:T1@<fp>#2`.
- Com `ranFailed: [1, 1]` e o item `#2`, a operação pede `#3`.
- `S_PROGRESS_EXT.required` inclui `ranFailed`.

Os casos de borda principais estão em `edgeCases`. Há mais quatro:

- Uma rodada lançada que cai antes de concluir deixa a marca de lançamento aberta, e a retomada para em dúvida sem relançar, como hoje.
- Um item de rodada não vale como primeira execução de tarefa sem a marca.
- O item nu `E18:T4#2` se prende ao plano no primeiro uso.
- Um item com `#k` passado ao `plan-coordinator` é recusado.

**AC3 (DONE sem efeito).** `S_IMPL` (`:1769`) ganha `effect: STR`. Em `externalNote` (`:643`), a frase "report DONE or DONE_WITH_CONCERNS only when the effect finished" passa a dizer "finished or does not apply". `agents/implementer.md`, junto do `:65`, explica o caso: quando o efeito não se aplica, o implementador não roda o efeito, devolve `effect: "not-applicable"` e diz o motivo no resumo (R6).

Em `:3095-3100`, com `na = impl.effect === 'not-applicable'`, `recordRun` não roda. `closeEffect` recebe `na`, e `closeSubject` (`:3029`) escreve `"<E> T<n>: external effect not applicable"`. Essa marca fecha a marca de lançamento sem dizer que o efeito foi feito. Ela entra em `doneMap` pelo `^<E> T<n>:`, então nunca relança.

Para a leitura a reconhecer, a entrada `"${TN}: external effect completed"` passa a ser o prefixo `"${TN}: external effect"`. A troca vale na lista de marca mais nova (`:2959`) e na lista que encerra `awaitingPerson` (`:2960`). `effectCompleted` continua exigindo `completed`. As asserções que fixam o texto antigo, `roadmap-release/workflow/flow.test.mjs:2228` e `:2798`, passam a fixar o prefixo, com a mesma garantia (R7).

Teste: o implementador devolve `DONE` com `effect: 'not-applicable'`. A tarefa não tem linha em `externalRun`, e a marca escrita é a de "not applicable", nunca "external effect completed". Uma retomada com essa marca como a mais nova não para em dúvida e não relança.

**Peça 4 (achado 9 do E81).** Em `:2975`, a lista `unsettled` passada a `restoreFromLog` (`:2312-2318`) ganha `...effectCompleted`. A linha `BLOCKED` restaurada do log some, e `:2977` grava `confirmed by mark`. `annotateHuman` (`:2978`) refaz a marca humana a partir dessa linha.

Teste em `flow.test.mjs`, ao lado de `E81 AC2` (`:6936`): o log tem `E1:T1` `BLOCKED`, e a marca mais nova é "external effect completed". Na retomada, `externalRun` de `E1:T1` tem o status `confirmed by mark` e nenhuma linha `BLOCKED`.

`dropStaleBound` (`:915-920`) não muda. Um item de rodada de plano velho nunca casa com o `fp` novo e só sobra inerte, o que é seguro.

**Gates.** O card fecha com estes gates:

- G10: `node tools/gate/linux-run.mjs` (DEC-037).
- G2: `lint-plugin.mjs plugins/productivity-tools`.
- G5: `embed.mjs --check` sobre os quatro alvos.

A medida dos dois arquivos entra no relato.

**REQ-101.** Uma linha nova em Open gaps de `plugins/productivity-tools/README.md` (`:85-97`) registra que, no agy, `roadmap-release-agy.py` e `coordinator-agy.py` não têm o item com `round`, o estado "ran and failed" nem o efeito "not applicable". O par não foi portado (DEC-004).

## Deixado para o plano

- A divisão em tarefas (no máximo 4 arquivos por tarefa) e a ordem P1, P4, P3, P2, com a medida depois de cada uma.
- O nome exato dos testes e dos fakes de progresso. Os fakes existentes não têm `ranFailed`, e o código lê `prog.ranFailed || []`. Em produção, o campo obrigatório do schema garante a leitura.
- O texto final das frases novas em inglês, dentro do orçamento.

```json data
{
  "schema": "spec/1",
  "id": "E92",
  "title": "Ciclo da tarefa externa registrado",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dado authorizeExternal com payload por item, quando lido, então o item é aceito com seu payload e o identificador nu continua valendo {verify: test; evidence: node --test plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dada uma tarefa externa que rodou, falhou e recebeu nova autorização, quando a execução retoma, então o estado diz isso e a tarefa roda uma vez {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    },
    {
      "id": "AC3",
      "text": "Dada uma tarefa externa em DONE cujo efeito não se aplica, quando registrada, então recordRun e closeEffect não marcam efeito feito {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Que forma tem o payload por item em authorizeExternal e como ele anda pelo workflow?",
      "decision": "Objeto { item, round } com chaves desconhecidas recusadas, normalizado em parseAuthorizeExternal para a string \"<item>#<k>\"; items continua lista de strings e a regex aceita o sufixo #k para a retomada.",
      "basis": "Mantém intactos isAuthorized, settleAuth, boundItems e finalResume, que operam sobre strings, e cabe no orçamento do .js e do coordinator.js (DEC-041, DEC-042).",
      "alternative": "Manter objetos em AUTH.items e ensinar settleAuth, bindAuthorizations e dropStaleBound a lidar com eles.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Como impedir que uma autorização de rodada nova valha para mais de uma execução do efeito?",
      "decision": "A rodada exigida é 1 + o número de marcas \"<E> T<n> awaiting person: ran and failed\" escritas pela pessoa no intervalo, lido como ranFailed obrigatório no schema; um item #k velho não casa depois de nova falha marcada.",
      "basis": "A marca é escrita só pela pessoa e fica no git; um resumeWith ou args repetidos não avançam a contagem, então nenhum efeito roda de novo sem autorização nova.",
      "alternative": "Rodada fixa (#2 para toda nova rodada) ou item preso ao sha da marca.",
      "costIfWrong": "high",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Como o workflow sabe que o efeito não se aplica e como fecha o lançamento?",
      "decision": "Campo effect: \"not-applicable\" no resultado do implementador; sem recordRun, e closeEffect escreve \"<E> T<n>: external effect not applicable\", reconhecida pela leitura com o prefixo \"T<n>: external effect\".",
      "basis": "Fecha a marca de lançamento sem declarar efeito feito, não relança (entra em doneMap) e não deixa annotateHuman dar o efeito como rodado.",
      "alternative": "recordRun com status NOT APPLICABLE ou reconhecer o caso por texto no resumo.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "O plan-coordinator aceita item com rodada?",
      "decision": "Não: validateArgs continua aceitando só plan:T<n>@<8 hex>; objeto sem round entra como o item puro e item com #k é recusado.",
      "basis": "O coordinator já recusa relançar passo externo (external-relaunch) e a DEC-042 limita sua mudança à lib embutida.",
      "alternative": "Ensinar rodadas ao coordinator.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Como restoreFromLog deixa de devolver a linha BLOCKED de tarefa cujo efeito concluiu depois?",
      "decision": "Incluir os itens de effectCompleted na lista unsettled passada em roadmap-release.js:2975; a linha confirmed by mark de :2977 passa a valer.",
      "basis": "Reusa o filtro existente com cerca de 20 caracteres.",
      "alternative": "Trocar o status da linha restaurada em :2977.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "Onde vai a instrução do efeito que não se aplica ao implementador?",
      "decision": "Em agents/implementer.md, com só a troca de \"only when the effect finished\" por \"finished or does not apply\" no prompt de externalNote.",
      "basis": "DEC-041: lógica nova que cabe num arquivo de agente vai para lá; a frase do prompt precisa mudar porque o prompt vence o arquivo.",
      "alternative": "A instrução inteira no prompt do .js.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R7",
      "question": "As asserções de flow.test.mjs:2228 e :2798 que fixam \"external effect completed\" nas listas da leitura mudam?",
      "decision": "Sim: passam a fixar o prefixo \"T<n>: external effect\", que cobre completed e not applicable; nenhum teste é removido.",
      "basis": "Encurtar a entrada da lista custa menos que acrescentar outra e mantém a garantia.",
      "alternative": "Acrescentar a entrada \"not applicable\" às duas listas, com cerca de 90 caracteres a mais.",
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
      "what": "Se a P2 medida passar o teto de 500 do E92 depois da ordem de corte da spec: subir o teto do E92 pela subida única da trava até 286.500 (DEC-041) ou tirar da reserva de 340 que serve primeiro o E99. Recomendação: subida da trava, preservando a reserva do E99.",
      "why": "A estimativa de rascunho dá cerca de 715 no .js para as quatro peças; a DEC-044 manda rever quando o E92 passa do próprio teto, e só o delegado decide teto e trava.",
      "blocking": false,
      "workaround": "P1, P3 e P4 cabem no teto e seguem; a P2 (AC2) para sem merge até a decisão."
    }
  ],
  "externalEffects": [],
  "edgeCases": [
    {
      "id": "C1",
      "input": "Tarefa com marca \"ran and failed\" mais nova e só o item nu ou @fp sem #k em authorizeExternal.",
      "expected": "Nada roda; AWAITING AUTHORIZATION pedindo \"<E>:T<n>@<fp>#2\"."
    },
    {
      "id": "C2",
      "input": "A rodada 2 roda, falha, a pessoa escreve outra marca \"ran and failed\" e repassa os mesmos args com #2.",
      "expected": "ranFailed tem n duas vezes; exige #3; o #2 velho não autoriza e o efeito não roda."
    },
    {
      "id": "C3",
      "input": "A rodada volta BLOCKED e a pessoa marca confirmed not run.",
      "expected": "A marca mais nova não é \"ran and failed\"; a tarefa relança sob o item que já a autorizava, porque nenhum efeito aconteceu."
    },
    {
      "id": "C4",
      "input": "O plano muda (fingerprint novo) depois de autorizada a rodada.",
      "expected": "O item @<fp velho>#k não casa; a autorização é pedida de novo para o fp novo."
    },
    {
      "id": "C5",
      "input": "O implementador devolve DONE com effect not-applicable depois de escrever a marca started.",
      "expected": "A marca \"external effect not applicable\" é mais nova e fecha o lançamento; sem linha em externalRun; a retomada não relança."
    }
  ]
}
```
