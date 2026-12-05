# Spec E126 -- Retomada barata

Card E126 da estratégia `docs/plans/2026-12-04-roadmap-pos-2-10-4.md` (roadmap em `docs/plans/roadmap-pos-2-10-4/`), item N14 de `docs/plans/2026-12-03-plano-release-pos-2-10-4.md`. REQ-023 (a retomada lê só o que o caminho retomado consome) e REQ-027 (mudança em chamada contada pede lote pago). Base: branch `release/pos-2.10.4`, que já contém E122, E127, E129, E123, E124 e E125. Todo o código citado é o dessa branch.

## Intenção

Uma retomada do `roadmap-release` repete todas as fases fixas, porque o `.js` não guarda estado entre invocações. Só se pode dispensar a leitura que o caminho retomado não consome. Esta spec começa pela lista, caminho por caminho, do que cada leitura entrega e de quem a lê. A partir da lista, o card tira das retomadas as chamadas que liam dados sem leitor. A única leitura que dá para dispensar sem chamada nova e com digest calculado pelo script é a parte da discovery que descreve cartões fora de candidatura. A lista fecha: toda leitura por entregável tem leitor; a única leitura sem leitor que sai sem chamada nova é a parte da discovery sobre cards fora de candidatura, e o escopo se limita a ela.

## Lista por caminho de retomada (fatia 1)

Medida no executor simulado (`workflow/fixtures/flow-exec.mjs`) em 2026-12-04, sobre a release branch, com um card (E1) e uma tarefa. Nesse executor o `preflight-early` não roda, porque `exec()` não passa `args.repo` (`roadmap-release.js:1715`). Numa execução real ele roda antes da discovery.

| Caminho | Como o código o reconhece | Rótulos hoje |
|---|---|---|
| Base: entrega nova | card sem trabalho anterior | 39 |
| C1: tarefas já commitadas | `setup.reused`, `run.json` com spec e plano (`release-specplan.js:889`, `:1069`), `progress.done` não vazio (`roadmap-release.js:2555-2557`) | 33 |
| C1b: C1 com o portão final aprovado (E122) | `run.json` com `final` e mesma árvore | 31 |
| C2: merge interrompido | `card.mergeFound` sem status pós-merge (`roadmap-release.js:232-235`, `:2380-2421`) | 13 |
| C3: parada por evidência obsoleta (E123) | `K0.staleStop` com a ponta do alvo (`roadmap-release.js:2468-2472`) | para depois do setup |
| C4: tarefa externa em dúvida | `launchOpen` ou `effectMayHaveRun` (`roadmap-release.js:2565-2573`) | para depois do `progress` |
| C5: prep gravado (E129), combinado com qualquer um acima | `run-record baseline` imprime JSON (`roadmap-release.js:1722`, `:1937`) | `preflight-early` com `skipped` e `preflight` sem medida |

Rótulos medidos em C1: `discovery preflight E1:setup E1:spec-load1 E1:plan-load1 E1:status-d E1:status-d-read E1:progress E1:resume-review-log E1:t1:spec1 E1:t1:quality1 E1:sync E1:test-integrity E1:final-1-r1 E1:gates1-1 E1:gates1-2 E1:evidence1 E1:review-log E1:pre-merge E1:resync E1:delta-review1 E1:review-log-resync E1:regates1-1 E1:regates1-2 E1:evidence2 E1:merge E1:merge-gates1-1 E1:merge-gates1-2 E1:docs1 E1:docs-read1 E1:cleanup E1:prune-evidence report`. Em C2: `discovery preflight E1:resume-review-log E1:merge-fix-probe E1:resume-test-integrity E1:merge-gates1-1 E1:merge-gates1-2 E1:docs-base-read E1:docs1 E1:docs-read1 E1:cleanup E1:prune-evidence report`.

Leituras e quem as consome:

- **Discovery** (`roadmap-release.js:1745-1767`; `preflight.mjs:675-763`), em todos os caminhos. Dela se leem os status, as pastas, `pendingDecisions`, `blockers` e `donot`, além dos cards. Num card fora de candidatura o workflow lê só `id`, `deps`, `status` (a célula), `onTarget`, `mergeFound` e `mergeSha`: o predicado `done` em `:282`, os ciclos em `:296-299`, as dependências em `:314`, `:344` e `:1127`, a conferência de `mergeFound` em `:1756`, o mapeamento em `:1795`, os merges interrompidos em `:1814` e `lastWord` em `:2025`. Ninguém lê `title`, `phase`, `track`, `priority`, `reqs`, `critical`, `criticalMissing`, `mergeCommit` nem `onTargetEvidence` de um card fora de candidatura. `phase`, `track` e `priority` só filtram o `pool` (`:288`), e um card feito nunca entra em `cand` (`:318`). `why` (`:285`) só é chamado para dependência não satisfeita, e `criticalMissing` (`:353`) e `cardRef` (`:2117`) só para cards da `order`. O prompt do `discovery-donot` (`:1774`) lista todos os cards, mas o veto só afeta cards selecionados (`:334-336`). **Não consumido: os campos de cards fora de candidatura.** No roadmap real eles são 24 de 27 cards. A discovery desta release branch tem 21.357 caracteres e 11 fatias de cópia (11 chamadas `script-runner` haiku por invocação).
- **`discovery-donot`** (`:1769-1778`): consumido pela seleção em todos os caminhos.
- **`preflight-early`** (`:1718-1742`): consumido quando mede. Não é consumido em C5, onde responde `skipped`, e o `preflight` lê a medida gravada. A medida de gates também não é consumida em C3 e C4, que param antes de qualquer gate, mas o workflow só sabe disso depois do `setup` ou do `progress`.
- **`preflight-recheck` ou `preflight`** (`:1911-1955`): consumido em todos os caminhos. Dá `INTWT`, `targetHead` e a linha de base (`:1956-1975`).
- **`setup`** (`:2442-2457`): consumido em C1, C3 e C4. Dá a worktree, `K0` (a chave do `run.json`) e `taskCommits`. `record-key-r<k>` só roda quando a chave copiada não confere (`:2433-2440`).
- **`spec-load` e `plan-load`** (filho `release-specplan.js:851-861`, `:978`): consumidos em C1 e C4. `plan.tasks` é sempre necessário (`roadmap-release.js:2502-2506`, `:2540-2544`), e a spec dá `rulings`, `removedTests`, `needsPerson` e o blob que decide `specSkip` (`release-specplan.js:889`). O campo `clean` da carga única (`release-specplan.js:846`) é calculado e não tem leitor: só `head` é lido (`:884`, `:1034`). Este card não o usa nem o remove (R7).
- **`status-<executando>` e `-read`** (`roadmap-release.js:2527-2530`, `:2035-2096`): consumidos em C1 e C4. Mesmo com o status já gravado, o grupo refaz `inflight-add` e as decisões das `rulings`, de forma idempotente, e assim repara um registro que a invocação anterior perdeu (`:2530`). A releitura dá `CHECK_BASE` (`:2084`), que o E122 T7 exige antes da escrita da docs.
- **`progress`** (`:2544-2547`): consumido em C1 e C4. Dá as tarefas feitas, as marcas externas e `clean`.
- **`resume-review-log`** (`:2154-2162`, `:2557-2561` e, em C2, `:2382-2385`): consumido. Os riscos aceitos, os insumos humanos e `externalRun` só existem no log. Em C2 ele também dá `ac`, porque não há carga do plano.
- **`merge-fix-probe`** (`:2356-2361`): consumido em C2. Um intervalo não confirmado leva a `markBroken` (`:2361`), e os commits que ele lista passam por `postMergeFixes` (`:2362`) e decidem a revisão dos consertos feitos depois da merge.
- **`resume-test-integrity`** (`:2393-2396`): consumido em C2. Dá o piso de contagem de testes da merge (`:2398-2418`) e as entradas de `concerns` (`:2396`, `:2409-2410`).
- **`docs-base-read`** (`:2287-2290`): consumido em C2, porque é a linha de base do checker do E122 T8.

Conclusão. A lista fecha: toda leitura por entregável tem leitor; a única leitura sem leitor que sai sem chamada nova é a parte da discovery sobre cards fora de candidatura, e o escopo se limita a ela. Há três leituras sem leitor no nível da invocação: (a) os campos de cards fora de candidatura na discovery, (b) o `preflight-early` em C5 e (c) a medida de gates em C3 e C4. Só (a) sai sem chamada nova e sem mudar a ordem das fases, com o digest calculado pelo script. (b) e (c) ficam fora (R6).

Estimativas da spec, a medir no plano: no roadmap real, a discovery da release branch cairia de 11 para 4 fatias, 7 chamadas haiku a menos em toda invocação, retomadas incluídas. No executor simulado, com 18 cards fora de candidatura em forma mínima, C1 cairia de 36 para 34 rótulos e C2 de 16 para 14. São contas de um protótipo descartável sobre a saída de hoje, não medida da implementação. A medida paga fica no lote do E128.

## Escopo

Dentro:
- `preflight.mjs discover` ganha a opção `--compact`. Com ela, cada card fora de candidatura sai só com `id`, `deps`, `status`, `onTarget`, `mergeFound`, `mergeSha`, `acceptance: []` e `acceptanceOmitted: true`. A compactação vale também para a saída inteira, sem `--slice`.
- O workflow pede `--compact` na discovery, exceto com `force`.
- Testes: rótulos por caminho no executor simulado (fatia 1, cortável) e a comparação com a base (critério 1) em `flow.test.mjs`. A opção nova é testada em `preflight.test.mjs`.

Fora:
- Dispensar o `preflight-early` em C5 ou a medida de gates em C3 e C4 (R6).
- Mexer no `status-<executando>`, no `progress`, no `resume-review-log`, nas cargas e na releitura do E122 (todos consumidos).
- As lentes spec e quality em paralelo do E125 (DEC-051).
- O campo `clean` da carga única (R7).
- A medida paga, que é do lote do E128.

Não fazer:
- Não subir nenhum limite de `size.test.mjs` (255.000 do `roadmap-release.js` e 120.000 do `release-specplan.js`), porque subir limite é decisão só do dono.
- Não mudar modelo, esforço, `agentType` nem rótulo de chamada que continua existindo. O card só tira fatias de cópia da discovery.
- Não deixar o agente calcular digest: a compactação acontece no script, antes de assinar.
- Não quebrar E122 (retomada sem repetição, diário), E123 (parada por evidência obsoleta), E125 (recheck) nem E129 (prep gravado).
- Não escrever caminho absoluto em texto versionado, porque o repositório é público.

## Design

**Critério 1 (contagem menor nos caminhos listados).**

Fatia 2, o núcleo. Em `plugins/productivity-tools/skills/roadmap-release/scripts/preflight.mjs`, `discoverRoadmap` (`:675`) recebe `compact` nas opções e o aplica ao montar cada card (`:737-746`). Um card está fora de candidatura em dois casos (R2). No primeiro, `onTarget` é verdadeiro e a palavra do segmento de código (`codeWord`, `:649`, chamada em `:721`) está em `integratedStatuses` ou é `deliverableStatuses[4]`, o status na-branch. No segundo, `mergeFound` é falso e todo segmento da célula de status (`parseStatusSegments`) é `discardedStatus`. O segundo caso não usa `codeWord`, porque ela e o `cardStatus` do workflow (`roadmap-release.js:262-270`) divergem em células com vários segmentos. Por exemplo, "code: discarded; docs: executing" dá `discarded` no script e `executing` no workflow: o card continua candidato e, com `mergeFound`, segue o caminho C2, que precisa de `phase`, `track`, `priority`, `reqs` e `critical`. Esse card sai completo (caso C6). Esse card sai com os campos de R3. Os demais saem como hoje. A regra fica numa função pura exportada, por exemplo `compactCard(card, word, vocab)`, que os testes do workflow importam, como `flow.test.mjs:10` já importa de `preflight.mjs`.

Em `discoverCli` (`:1135-1164`), `--compact` é uma flag sem valor. Ela sai de `argv` antes do laço que lê os pares (`:1140-1143`), e a linha de uso (`:1138`) passa a citá-la. A assinatura continua sendo a do script: `sliceEnvelopes` (`:1156`) e o digest (`:1163`) cobrem os dados já compactados, e a fatia 0 continua com o run token como nonce (`roadmap-release.js:1750`). Fica de pé a guarda do risco do card, leitura obsoleta: o digest é calculado pelo script, com o run token no nonce. A reconferência de total entre fatias (`changedBetweenSlices`, `preflight.mjs:1158`) não muda.

No workflow, `discCmd` (`roadmap-release.js:1745`) ganha o item `!A.force && '--compact'` na lista que já passa por `filter(Boolean)` (R4). Nada mais muda no `.js`. `c.deps` e `c.reqs` já recebem padrão em `:1767`. `why` só usa `onTargetEvidence` como texto e cai em `status` quando falta (`:285`). O prompt do `discovery-donot` usa `c.title || ''` (`:1774`).

Teste do critério 1 em `flow.test.mjs`. Para cada caminho, a mesma execução roda duas vezes no `exec()` de `fixtures/flow-exec.mjs`, com 18 cards fora de candidatura além do E1. Os 18 têm tamanho realista: título, 3 a 5 critérios com marca `{verify: ...}`, `reqs`, `phase`, `track`, `priority` e `onTargetEvidence`. Os caminhos comparados são:

- a base, uma execução nova, cuja redução é pretendida e aceita;
- C1, com setup em `RUN_REC` e `progress` com a tarefa 1 feita;
- C1b, com `FINAL_REC`, como em `flow.test.mjs:5855`;
- C2, com `unfinished()` (`:420`);
- C3, com o `staleResume` de `:6043` em diante.

Na rodada base os 18 cards vêm completos, como `discover` os imprime hoje. Na rodada nova eles passam pela função exportada de `preflight.mjs`. O teste afirma:

- que o número de rótulos `discovery-slice<k>` diminui;
- que o total de rótulos diminui;
- que os rótulos que não são de discovery (`isDisc`, `flow-exec.mjs:193`) são os mesmos, na mesma ordem;
- que `merged`, `error` e `failKind` não mudam;
- que o prompt de `discovery` traz `--compact` e que, com `force: true`, não traz.

Os mocks da discovery (`flow-exec.mjs:306`, `discSlices` em `:192`) não mudam: o teste escolhe os cards que entrega.

Em `preflight.test.mjs`:

- um caso afirma que `--compact` dá os campos de R3 para um card integrado no alvo, um na-branch no alvo e um descartado;
- outro afirma que deixa completos um card integrado fora do alvo (`onTarget` falso), um bloqueado, um em execução, um na-branch fora do alvo e um com a célula "code: discarded; docs: executing";
- outro passa pelo `discoverCli` real, num roadmap com muitos cards terminados, e afirma que `--compact --slice 0` dá menos fatias (`slices`) do que a mesma chamada sem a flag;
- outro afirma que, sem a flag, a saída é a de hoje (os testes de `:1007-1045` e `:1097` continuam valendo sem edição);
- um último afirma que `discover --compact --slice k` assina os dados compactados.

`copy-budget.test.mjs:186` continua valendo.

Fatia 1 (cortável). Um teste em `flow.test.mjs` fixa a lista de rótulos de hoje de C1, C1b e C2 (a lista medida acima) e, para C3 e C4, o último rótulo antes da parada. A fatia documenta a lista desta spec, e uma mudança futura de leitura em retomada passa a aparecer como diferença de rótulo. O critério 1 não depende dela: a comparação com a base está no próprio teste da fatia 2. Ela é cortada se atrasar a fatia 2.

**Critério 2 (a lista e a redução).** A seção "Lista por caminho de retomada" responde o critério: cada caminho, cada leitura, quem a lê e a conclusão. O revisor opus delegado confere na spec que a lista fecha e que o card se limita à discovery compacta, sem dispensar leitura consumida.

**Tamanho.** Teto próprio do card: `roadmap-release.js` com no máximo 254.433 caracteres LF, ou seja, os 254.383 de hoje mais 50 (R5). A fatia 2 acrescenta cerca de 25. O `release-specplan.js` não muda e fica nos 76.328. A redução está no script, que não tem teto de tamanho. Por isso nada precisa sair do `.js` para caber. Se a implementação passar de 254.433, ela compensa no mesmo `.js`, sem tirar teste e sem subir limite. Se não der, para e registra.

**Lote.** As chamadas cortadas são `script-runner` haiku de cópia. Nenhuma chamada que continua existindo muda de modelo, esforço, `agentType` ou prompt fixo. Só muda a linha de comando da discovery, que ganha `--compact`. Pela REQ-027, a medida paga entra no lote do E128. O teste estático do E124 continua passando, porque não há chamada nova.

## Deixado para o plano

- O nome e a assinatura exatos da função exportada de `preflight.mjs`, e a ordem dos testes em `preflight.test.mjs` e `flow.test.mjs`.
- Os helpers de C1, C1b, C2 e C3 já existentes em `flow.test.mjs` que o teste novo reaproveita, sem duplicar fixture.
- A medida LF do `roadmap-release.js` depois da tarefa, contra o teto de R5.
- Rodar `node --test` de `flow.test.mjs`, `preflight.test.mjs`, `copy-budget.test.mjs` e `size.test.mjs`, e a suíte completa antes de integrar (G7, depois G2 a G6, DEC-024).

```json data
{
  "schema": "spec/1",
  "id": "E126",
  "title": "Retomada barata",
  "mode": "interactive",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dada uma retomada simulada, quando roda, então a contagem de rótulos é menor que a da base nos caminhos listados na spec {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dada a spec, quando a lista por caminho não fecha, então o card se reduz à discovery compacta {verify: human; evidence: revisor opus delegado, na spec}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Que leitura das retomadas o card dispensa?",
      "decision": "Só os campos de cards fora de candidatura na discovery, compactados pelo script; as leituras por entregável de C1 a C4 têm leitor e ficam.",
      "basis": "A lista por caminho mostra que só essa leitura sai sem chamada nova e com digest do script; a estimativa, a medir no plano, é de 11 para 4 fatias na release branch (7 chamadas haiku a menos por invocação).",
      "alternative": "Pular o status-<executando> e sua releitura numa retomada com o status já gravado.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Qual card conta como fora de candidatura?",
      "decision": "onTarget verdadeiro e codeWord em integratedStatuses ou igual a deliverableStatuses[4] (na-branch); ou mergeFound falso e todo segmento da célula de status igual ao discardedStatus.",
      "basis": "É o conjunto que selectDeliverables trata como feito (roadmap-release.js:282 e :1795); codeWord (preflight.mjs:649) e cardStatus (roadmap-release.js:262-270) divergem em células com vários segmentos, por isso o descarte exige todos os segmentos e mergeFound falso; integrado fora do alvo continua completo, porque why (:285) usa onTargetEvidence.",
      "alternative": "Reusar acceptanceOmitted (só integrado ou descartado), que dá 9 fatias em vez de 4 porque deixa os cards na-branch completos.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Que campos um card compactado mantém?",
      "decision": "id, deps, status, onTarget, mergeFound, mergeSha, acceptance [] e acceptanceOmitted true; saem title, phase, track, priority, reqs, critical, criticalMissing, mergeCommit e onTargetEvidence.",
      "basis": "São os únicos que o workflow lê de um card feito (roadmap-release.js:282, :296-299, :314, :1756, :1795, :1814, :2025); phase, track e priority só filtram o pool, e um card feito nunca entra em cand (:318).",
      "alternative": "Manter phase, track, priority e title, o que dá 9 fatias em vez de 4.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "A compactação é padrão do script ou pedida pelo workflow?",
      "decision": "Flag --compact pedida pelo workflow em discCmd, omitida com force; sem a flag o discover imprime o mesmo de hoje.",
      "basis": "Com force, um card feito pode ser refeito e precisa dos critérios; a flag não muda os testes atuais de preflight.test.mjs e custa cerca de 25 caracteres no .js.",
      "alternative": "Compactar por padrão no script e passar --full com force.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Qual o teto de tamanho do card e o que sai do roadmap-release.js para caber?",
      "decision": "Teto próprio de 254.433 caracteres LF (254.383 de hoje mais 50); nada sai do .js, porque a redução mora no script; os limites de size.test.mjs não mudam.",
      "basis": "A fatia 2 acrescenta só um item à lista de discCmd (roadmap-release.js:1745); a folga até 255.000 é de 617.",
      "alternative": "Mover para preflight.mjs as conferências de campos da discovery (roadmap-release.js:1754-1766, cerca de 1.200 caracteres), o que apagaria testes de flow.test.mjs que as exercitam.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "O card dispensa o preflight-early em C5 e a medida de gates em C3 e C4?",
      "decision": "Não; ficam fora deste card.",
      "basis": "O antecipado roda antes da discovery (roadmap-release.js:1718-1750), e saber que o prep está gravado pede reordenar as fases ou uma chamada nova; C3 e C4 só se reconhecem depois do setup ou do progress.",
      "alternative": "Rodar a discovery antes do antecipado e fazer o discover informar o prep gravado com --gates-key.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R7",
      "question": "O campo clean da carga única, sem leitor, entra no card?",
      "decision": "Não é usado nem removido.",
      "basis": "release-specplan.js:846 o calcula e só head é lido (:884, :1034); tirá-lo não corta chamada e mexeria na conferência de forma da carga, coberta por teste do E125.",
      "alternative": "Remover porcelain da saída de load e da conferência de forma.",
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
      "input": "Execução com force true.",
      "expected": "A discovery roda sem --compact e todos os cards saem completos, como hoje."
    },
    {
      "id": "C2",
      "input": "Card integrado ou na-branch cuja merge não é ancestral do alvo (onTarget falso), por exemplo na-branch com alvo na integrationBranch.",
      "expected": "Sai completo, com critérios e onTargetEvidence, e a explicação de dependência não muda."
    },
    {
      "id": "C3",
      "input": "Card bloqueado, em execução ou com merge interrompido (merge achada e status anterior ao pós-merge).",
      "expected": "Sai completo; o caminho C2 segue igual."
    },
    {
      "id": "C4",
      "input": "O roadmap muda entre a fatia 0 e as seguintes da discovery compacta.",
      "expected": "O total diverge e a releitura de hoje (changedBetweenSlices e o redo de readSlices) age sem mudança."
    },
    {
      "id": "C5",
      "input": "Card fora de candidatura citado por um item do bloco do not.",
      "expected": "O prompt do discovery-donot lista o card sem título; o veto não afeta a seleção, porque o card não é selecionável."
    },
    {
      "id": "C6",
      "input": "Célula de status com vários segmentos, por exemplo \"code: discarded; docs: executing\", com ou sem mergeFound.",
      "expected": "Sai completo, porque o cardStatus do workflow a lê como executing e o card continua candidato (com mergeFound, segue o caminho C2)."
    }
  ]
}
```
