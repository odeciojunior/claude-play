# Spec E92 -- Ciclo da tarefa externa registrado

## Intenção

Fechar três lacunas do lançamento de tarefa externa do `roadmap-release` (REQ-047, REQ-048, REQ-049) e uma da revisão do E81 (achado 9):

1. `authorizeExternal` aceita um item com payload (`{ item, mark }`), e o identificador nu continua valendo.
2. Uma tarefa externa que rodou e falhou ganha um estado próprio ("rodou, falhou, nova rodada autorizada"): ela só roda de novo com uma autorização nova, presa ao sha da marca "ran and failed" mais nova, e roda uma vez.
3. Em `DONE`, quando o implementador diz que o efeito não se aplica, `recordRun` e `closeEffect` não registram efeito feito.
4. `restoreFromLog` deixa de trazer de volta a linha `BLOCKED` de uma tarefa externa cujo efeito uma pessoa depois deu como concluído.

Nenhum caminho deixa um efeito externo rodar duas vezes com uma única autorização. Diante de qualquer dúvida, inclusive um erro da leitura de progresso, o workflow para e pede a autorização de novo (DEC-045).

## Escopo

Dentro:

- `plugins/productivity-tools/lib/external-auth.mjs`, mais as cópias embutidas em `roadmap-release.js` e `coordinator.js`, regeneradas por `scripts/embed.mjs` (DEC-016).
- `plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js`:
  - leitura de progresso;
  - retenção por autorização;
  - consumo do item de rodada;
  - `closeEffect` e `recordRun`;
  - `restoreFromLog`;
  - operação de dúvida;
  - comentário do argumento.
- `plugins/productivity-tools/agents/implementer.md`: a instrução do campo `effect`.
- Testes:
  - `skills/plan-coordinator/scripts/progress.test.mjs` (AC1);
  - `skills/roadmap-release/workflow/flow.test.mjs` (AC2, AC3 e a peça 4);
  - o orçamento em `skills/plan-coordinator/workflow/flow.test.mjs:856-858`, que passa de 90.000 para 91.000 (DEC-042);
  - a trava em `skills/roadmap-release/workflow/discovery-slices.test.mjs:122-125`, que passa de 284.500 para 286.500, com o título e a mensagem citando a DEC-045.
- Documentação:
  - `skills/roadmap-release/references/operator.md`: a marca "ran and failed" e o item de rodada;
  - `skills/roadmap-release/references/config.md`: a forma do item;
  - `plugins/productivity-tools/README.md`, seção Open gaps: a lacuna agy (REQ-101).

Fora:

- Porte ao agy (`roadmap-release-agy.py`, `coordinator-agy.py`). Nenhum porte (DEC-004); só a linha de lacuna no README.
- Rodadas no `plan-coordinator`. Ele continua recusando item com `#` e relançamento de passo externo (`external-relaunch`).
- Encurtar ou extrair código existente do `.js` (DEC-023). Usar a reserva da série (DEC-045).

O que não fazer:

- Não aceitar o item nu `E:T<n>`, nem `@<fp>` sem `#<sha>`, como autorização de nova rodada.
- Não manter o item de rodada em `AUTH.items` depois da marca de lançamento.
- Não gravar linha em `externalRun` para efeito que não se aplica.

## Medidas e orçamento

Medidas em `e1c8e7e`, em caracteres LF: `roadmap-release.js` tem 283.210, e `coordinator.js` tem 89.761.

- O teto do E92 no `.js` é de +850, ou seja, no máximo 284.060 (DEC-045).
- A trava sobe uma única vez, para 286.500, neste card.
- O `coordinator.js` cresce só pela lib embutida, até 91.000 (DEC-042).
- O E99 mantém o teto de 450, e a reserva de 1.990 serve primeiro a ele. O E92 não usa a reserva.

Orçamento por peça no `roadmap-release.js`:

| Peça | Orçamento | Estimativa de rascunho |
|---|---|---|
| P1, payload na lib (conta igual no `coordinator.js`) | 230 | cerca de 220 |
| P4, `restoreFromLog` | 30 | cerca de 20 |
| P3, DONE sem efeito | 140 | cerca de 135 |
| P2, nova rodada pelo sha | 450 | cerca de 450 a 600 |

Ordem de entrega: P1, P4, P3 e P2, medindo os dois arquivos depois de cada peça. Se a soma passar de 850, cortar nesta ordem:

1. O comentário novo da lib vai para `references/config.md`, e no código fica só a forma `{ item, mark }`.
2. A frase nova da operação de dúvida vira uma remissão curta a `references/operator.md`.
3. O prefixo do status em `recordRun` encurta para `rerun <sha>: `.

Acima de 1.020, o card volta ao delegado (gatilho da DEC-045). Se o `coordinator.js` passar de 91.000, também volta ao delegado (DEC-042).

## Design

**AC1 (payload por item).** Em `lib/external-auth.mjs:2-9`, `parseAuthorizeExternal` passa a aceitar, além das strings de hoje, um objeto `{ item, mark }`. `item` segue a gramática atual, e `mark` é opcional: o sha da marca "ran and failed", com 7 a 40 hex minúsculos. Chaves fora de `item` e `mark` são recusadas pela mensagem de erro existente (`:7`).

O objeto é normalizado para a string canônica `"<item>#<mark>"`, ou para `item` puro quando não há `mark`. Na regex de `:5`, o ramo `T` ganha o sufixo opcional `(#[0-9a-f]{7,40})?` depois do `@<fp>`. Assim, uma retomada que devolve a string normalizada passa de novo; `AC`, `gate:` e `checkout:` não aceitam o sufixo. `items` continua uma lista de strings, e por isso não mudam:

- `isAuthorized` (`:10`);
- `settleAuth` (`roadmap-release.js:3483-3487`);
- `boundItems` (`:1670`);
- `finalResume` (`:3488-3493`).

`externalHold` (`:12-17`) ganha um quinto parâmetro, `mark`. Com `mark`, a busca e o item pedido levam `#<mark>`. O item sem sufixo não satisfaz uma rodada, e um item de rodada não satisfaz a primeira execução. `bindAuthorizations` (`:18-21`) também prende ao plano o item nu de rodada: `E18:T4#ab12cd3` vira `E18:T4@<fp>#ab12cd3`.

No `coordinator.js`, `validateArgs` (`:1127-1134`) continua aceitando só `plan:T<n>@<8 hex>`. Um objeto sem `mark` entra como o item puro, e um item com `#` é recusado pela mensagem atual (R4). A chamada de `:1816` não passa `mark`.

O teste fica em `plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs`, que importa `../../../lib/external-auth.mjs`, e confere:

- o objeto com `mark` é aceito como `"E18:T4#ab12cd3"`, e o sem `mark` como `"E18:T4"`;
- `"E18:T4"` nu e `"gate:G3"` continuam valendo;
- uma chave desconhecida, um `mark` fora de `[0-9a-f]{7,40}` e um `mark` em `gate:` ou `AC` são recusados;
- `externalHold` com `mark` pede `E18:T4@<fp>#<mark>`, aceita a forma nua e a presa, e recusa o item sem sufixo.

O comentário do argumento em `roadmap-release.js:40` passa a mostrar `{ item, mark }`, e `config.md` descreve a forma.

**AC2 (rodou, falhou, nova rodada autorizada).** A pessoa registra o estado com um commit vazio de assunto `"<E> T<n> awaiting person: ran and failed"`. A leitura de progresso (`marksTxt`, `roadmap-release.js:2959`) muda em dois pontos:

1. Essa marca entra na definição de `launchOpen`. Uma leitura que não a reconhece deixa a tarefa como lançamento aberto.
2. A leitura passa a devolver `ranFailed: [{ n, sha }]`, com o sha (`%H`) dessa marca, só quando ela é a marca mais nova da tarefa. O campo é obrigatório em `S_PROGRESS_EXT` (`:1771`).

No `.js`, o mapa `rf` guarda só as entradas com sha em `/^[0-9a-f]{7,40}$/`, cortado em 12. As tarefas de `rf` saem de `launchOpen` antes de `awaitingPerson` (`:2966-2968`). Elas entram em `awaitingPerson` pelo prefixo `awaiting person:` (`:2960`) e saem de `doneMap` (`:2970`), virando lacuna como `confirmed not run`. `rf[n]` entra como quinto argumento de `externalHold` nas três chamadas: `holdOf` (`:2998`), `authorizedExt` (`:3060`) e `held` (`:3062`).

Sem o item `#<sha>`, a tarefa fica em `AWAITING AUTHORIZATION`. A operação existente (`opTasks`, `:2992-2997`) pede `"<E>:T<n>@<fp>#<sha>"` e o põe no `resumeWith`.

Com o item, a marca de lançamento é escrita (`:3078`) e o implementador roda uma vez. Logo depois da marca, o item `#<sha>` sai de `AUTH.items`. É o consumo: nenhum `resumeWith` ou `finalResume` desta execução o leva adiante. `recordRun` (`:3039-3043`) prefixa o status com `ran, failed, rerun authorized (<sha>): ` quando `rf[n]` existe, e o log da branch diz o estado.

Cada saída de leitura errada só pede a autorização de novo:

- Leitura sem `ranFailed`, sem `sha` ou com `sha` inválido: a tarefa continua em `launchOpen`, e a retomada para na operação de dúvida (`:2980-2988`) sem rodar nada.
- `sha` válido mas errado: a operação pede um item que ninguém autorizou ainda, e nada roda até a pessoa dar essa autorização nova.
- O sha de uma marca velha: só casa com um item que a pessoa passe de novo à mão, porque o item foi consumido no lançamento anterior.

A operação de dúvida (`:2982-2984`) ganha a terceira saída: se rodou e falhou, a pessoa adiciona a marca, e o workflow pede a autorização presa a ela. `operator.md` explica o caso.

Testes em `roadmap-release/workflow/flow.test.mjs`:

- Com `ranFailed: [{ n: 1, sha: 'ab12cd3ef456' }]` e `authorizeExternal: [{ item: 'E1:T1', mark: 'ab12cd3ef456' }]`, `E1:t1:impl` é chamado uma vez. `externalRun` de `E1:T1` começa com `ran, failed, rerun authorized`, e os `resumeWith` não trazem o item `#`.
- Com só `'E1:T1'`, nada roda, a tarefa fica em `AWAITING AUTHORIZATION`, e a operação pede `E1:T1@<fp>#ab12cd3ef456`.
- Com `ranFailed` vazio, ou `sha: 'zz'`, e `launchOpen: [1]`, a retomada para em dúvida e não chama o implementador.
- `S_PROGRESS_EXT.required` inclui `ranFailed`.

Os fakes de progresso existentes que fixam o texto de `launchOpen` passam a aceitar a entrada nova.

Outros casos:

- Uma rodada lançada que cai antes de concluir deixa a marca de lançamento aberta, e a retomada para em dúvida, como hoje.
- Um item de rodada não vale como primeira execução.
- Um replan (fp novo) deixa o item velho sem casar.
- Um item `#` passado ao `plan-coordinator` é recusado.

**AC3 (DONE sem efeito).** `S_IMPL` (`:1769`) ganha `effect: STR`. Em `externalNote` (`:643`), "report DONE or DONE_WITH_CONCERNS only when the effect finished" passa a dizer "finished or does not apply". `agents/implementer.md`, junto do `:65`, explica o caso: o implementador não roda o efeito, devolve `effect: "not-applicable"` e diz o motivo no resumo (R6).

Em `:3095-3100`, com `na = impl.effect === 'not-applicable'`, `recordRun` não roda. `closeEffect` recebe `na`, e `closeSubject` (`:3029`) escreve `"<E> T<n>: external effect not applicable"`. Essa marca fecha o lançamento sem dizer que o efeito foi feito. Ela entra em `doneMap` pelo `^<E> T<n>:` e por isso nunca relança.

Para a leitura reconhecer a marca, a entrada `"${TN}: external effect completed"` vira o prefixo `"${TN}: external effect"` em dois lugares: a lista de marca mais nova (`:2959`) e a que encerra `awaitingPerson` (`:2960`). `effectCompleted` continua exigindo `completed`. As asserções de `roadmap-release/workflow/flow.test.mjs:2228` e `:2798` passam a fixar o prefixo, com a mesma garantia (R7).

Teste: o implementador devolve `DONE` com `effect: 'not-applicable'`.

- `E1:T1` fica fora de `externalRun`.
- A marca escrita é a de "not applicable", nunca a de "external effect completed".
- Uma retomada com essa marca como a mais nova não para em dúvida e não relança.

**Peça 4 (achado 9 do E81).** Em `:2975`, a lista `unsettled` de `restoreFromLog` (`:2312-2318`) ganha `...effectCompleted`. A linha `BLOCKED` restaurada some, `:2977` grava `confirmed by mark`, e `annotateHuman` (`:2978`) refaz a marca humana. Teste ao lado de `E81 AC2` (`flow.test.mjs:6936`): com o log trazendo `E1:T1` `BLOCKED` e "external effect completed" como marca mais nova, a retomada deixa `E1:T1` só com `confirmed by mark`.

`dropStaleBound` (`:915-920`) não muda: um item de rodada de plano velho nunca casa e fica inerte.

**Gates.** O card fecha com G10 (`node tools/gate/linux-run.mjs`, DEC-037), G2 (`lint-plugin.mjs plugins/productivity-tools`) e G5 (`embed.mjs --check` sobre os quatro alvos). A medida dos dois arquivos entra no relato.

**REQ-101.** Uma linha nova em Open gaps de `plugins/productivity-tools/README.md` (`:85-97`) registra que, no agy, `roadmap-release-agy.py` e `coordinator-agy.py` não têm o item `#<sha>`, o estado "ran and failed" nem o efeito "not applicable": o par não foi portado (DEC-004).

## Deixado para o plano

- A divisão em tarefas (no máximo 4 arquivos por tarefa), na ordem P1, P4, P3 e P2, medindo depois de cada uma.
- O nome exato dos testes e o ajuste dos fakes de progresso. Os fakes antigos não têm `ranFailed`, e o código lê `prog.ranFailed || []`, o que só deixa a tarefa em `launchOpen`.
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
      "decision": "Objeto { item, mark } (mark = sha de 7 a 40 hex da marca \"ran and failed\"), com chaves desconhecidas recusadas, normalizado em parseAuthorizeExternal para a string \"<item>#<mark>\"; items continua lista de strings, e a regex aceita #[0-9a-f]{7,40} só no ramo T, para a retomada.",
      "basis": "Mantém intactos isAuthorized, settleAuth, boundItems e finalResume, que operam sobre strings; DEC-045 deixa o nome da chave a critério da spec e fixa o sufixo #<sha>.",
      "alternative": "Manter objetos em AUTH.items e ensinar settleAuth, bindAuthorizations e dropStaleBound a lidar com eles.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Como impedir que uma autorização de rodada nova valha para mais de uma execução do efeito?",
      "decision": "A rodada se prende ao sha da marca \"ran and failed\" mais nova (ranFailed: [{ n, sha }], obrigatório no schema); a marca também entra em launchOpen, e só uma entrada com sha válido a tira de lá; o item #<sha> sai de AUTH.items logo depois da marca de lançamento.",
      "basis": "DEC-045: com o sha, uma leitura errada ou ausente deixa a tarefa em dúvida ou pede um item novo, e o consumo impede que um resumeWith leve a autorização à rodada seguinte.",
      "alternative": "Contagem de marcas \"ran and failed\" (versão anterior desta spec, substituída pela DEC-045).",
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
      "decision": "Não: validateArgs continua aceitando só plan:T<n>@<8 hex>; objeto sem mark entra como o item puro, e item com # é recusado.",
      "basis": "DEC-045; o coordinator já recusa relançar passo externo (external-relaunch), e a DEC-042 limita sua mudança à lib embutida.",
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
  "needsPerson": [],
  "externalEffects": [],
  "edgeCases": [
    {
      "id": "C1",
      "input": "Marca \"ran and failed\" mais nova, ranFailed com sha válido e só o item nu ou @<fp> sem #<sha> em authorizeExternal.",
      "expected": "Nada roda; AWAITING AUTHORIZATION pedindo \"<E>:T<n>@<fp>#<sha>\"."
    },
    {
      "id": "C2",
      "input": "A leitura de progresso omite ranFailed, devolve sha inválido, ou devolve o sha de uma marca já usada.",
      "expected": "Sem sha válido a tarefa fica em launchOpen e a retomada para em dúvida; um sha já usado não casa porque o item foi consumido no lançamento; nada roda sem autorização nova."
    },
    {
      "id": "C3",
      "input": "A rodada volta BLOCKED e a pessoa marca confirmed not run.",
      "expected": "A marca mais nova não é \"ran and failed\"; a tarefa relança sob o item sem # que já a autorizava, porque nenhum efeito aconteceu; sem ele, o item é pedido."
    },
    {
      "id": "C4",
      "input": "O plano muda (fingerprint novo) depois de autorizada a rodada.",
      "expected": "O item @<fp velho>#<sha> não casa; a autorização é pedida de novo para o fp novo."
    },
    {
      "id": "C5",
      "input": "O implementador devolve DONE com effect not-applicable depois de escrever a marca started.",
      "expected": "A marca \"external effect not applicable\" é mais nova e fecha o lançamento; sem linha em externalRun; a retomada não relança."
    }
  ]
}
```
