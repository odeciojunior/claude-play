# Spec E57 -- Tarefa externa com uma regra cumprível

## Intenção

Hoje uma tarefa externa autorizada recebe duas instruções que se contradizem (issue #31, SRC-07). O `externalNote` (`roadmap-release.js`, linhas 628-633) manda executar o efeito no máximo uma vez e proíbe rodar o comando do efeito como teste. Já o `buildImplPrompt` (linha 645) manda escrever o teste, rodá-lo vermelho e só depois implementar, sempre que `testFirst === true`, sem olhar se a tarefa é externa. Por fim, o `testFirstGap` (linhas 866-876) reprova a tarefa que não mostra a mesma checagem vermelha e depois verde. Quando a checagem é o próprio efeito, o implementador escolhe: ou repete o efeito (na 2.6.0, 9 de 11 tarefas externas o rodaram de 2 a 7 vezes) ou roda uma vez e é reprovado no `testFirstGap`.

Esta entrega fixa uma regra única (REQ-006). Uma tarefa externa é isenta de test-first: o plan-tool recusa `testFirst: true` numa tarefa externa (R1). As instruções dizem o que conta como efeito e que uma checagem que roda o efeito é a execução única dele (REQ-007, R2). O workflow não reprova uma tarefa externa por não repetir o efeito (REQ-008, R3). A entrega também registra a paridade agy (REQ-041, R6) e fixa o teto de tamanho no `roadmap-release.js` (REQ-040, R7).

## Escopo

Dentro:
- `plugins/productivity-tools/scripts/plan-tool.mjs`: a checagem nova `external-test-first` no laço das tarefas (`tasks.forEach`, linhas 417-443), junto da checagem de `externalDedupe` (linhas 428-435).
- `plugins/productivity-tools/scripts/plan-tool.test.mjs`: testes da checagem nova, perto de "external task without dedupe -> external-dedupe-missing" (linha 460), com `check`, `mutate` e `find`.
- `plugins/productivity-tools/scripts/fixtures/plan-tool/plan.md`: a tarefa 5 (`external: true`, linha 237) passa de `testFirst: true` (linha 235) a `{ "exempt": "<motivo>" }` (R4).
- `plugins/productivity-tools/skills/plan-coordinator/workflow/fixtures/external-step/plan.md`: a tarefa 3, externa e com `testFirst: true`, recebe a mesma troca (R4). O `progress.mjs` do plan-coordinator passa o plano pelo `emitPlan` do plan-tool no `init` (linha 318, que recusa com `plan-invalid`) e no `planChanged` da retomada (linhas 123-133).
- `plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.test.mjs`: só o objeto `t2` do teste "T6 run: an external task that is not authorized holds the deliverable before its implementer runs" (linha 1118) ganha `testFirst: { exempt: '<motivo>' }`. O `taskOf` (linha 886) põe `testFirst: true` em toda tarefa, e com R1 o plano desse teste passaria a ser recusado (R4). É a exceção que o delegado opus do dono autorizou neste entregável.
- `plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js`: o `externalNote` (linhas 628-633), a linha de test-first do `buildImplPrompt` (linha 645) e a guarda de `testFirstGap` (linha 867). Os três estão no bloco `// <pure>` (linhas 52-1607).
- `plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs`: um teste novo junto de "authorized external task runs and the authorization survives fix rounds" (linha 1350).
- `plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs` e `review.test.mjs`: testes de unidade do prompt (perto das linhas 295 e 348) e do `testFirstGap` (perto das linhas 422-446).
- `plugins/productivity-tools/agents/plan-author.md`: uma frase na regra de efeito externo (linha 48) (R5).

Fora:
- `roadmap-release-agy.py` e os arquivos agy do plan-coordinator (`coordinator-agy.py`, `coordinator-agy.test.mjs`): não mudam. O coupling com agy não está autorizado para este entregável. A única exceção é o acréscimo de `testFirst: { exempt: '<motivo>' }` ao `t2` do teste da linha 1118 de `roadmap-release-agy.test.mjs`, autorizado pelo delegado opus do dono. Nesse arquivo nada mais muda: nem o `taskOf`, nem as asserções, nem o nome do teste, nem outros testes; nada é apagado, pulado ou acrescentado. Nenhum agy nem Antigravity é executado. A paridade vem pelo bloco `pure` e pelo plan-tool compartilhados (R6), e isso não amplia a DEC-009.
- As "Plan rules of this run" do `roadmap-release.js` (linha 2746) e a cópia delas no agy (`roadmap-release-agy.py`, linha 2395): não mudam (R5).
- Riscos residuais aceitos:
  - O prompt de correção da tarefa externa (`roadmap-release.js`, linha 3073) manda rodar os checks da tarefa e não recebe a definição de efeito de R2. Ele já proíbe repetir o efeito e diz que os checks só leem. O literal dele está duplicado no agy (`roadmap-release-agy.py`, linha 1554), que não pode mudar.
  - As linhas de evidência de aceite externas rodam de novo depois de cada correção de gate e seguem a própria `externalDedupe` (`externalEvidenceNote`, linha 3153). O E57 não as muda.
  - O `buildTaskReviewPrompt` não fala de tarefa externa. Isso só afeta um plano que escape da recusa do plan-tool.
- Um campo novo no `plan/1` para o comando do efeito (`effectCommand`) e a repetição liberada pelo `externalDedupe`: são as alternativas descartadas em R1 e R2.
- As instruções do implementador do plan-coordinator para passos externos: só o fixture e a checagem compartilhada o atingem (R4).
- `check-roadmap.mjs`, `roadmap-planner/references/formats.md` e `roadmap-tracker/references/events/09-revision.md`: são do E68, em paralelo.
- `lib/`: não muda, então não há embed novo.

O que não fazer:
- Não mandar o implementador repetir o efeito, nem para confirmar, nem depois de uma falha: nesses casos ele devolve NEEDS_HUMAN.
- Não retirar as frases que o `externalNote` já tem: elas são conferidas em `prompts.test.mjs` (linha 295) e em `flow.test.mjs` (linha 1360). O texto novo só se soma a elas.
- Não tocar no `roadmap-release-agy.py`, e no `roadmap-release-agy.test.mjs` só no `t2` da linha 1118. Qualquer outra falha nesse arquivo volta ao delegado.
- Não passar do teto de R7.

## Design

**Critério AC1 (o plano é recusado, e as instruções não se contradizem).** Em `plan-tool.mjs`, no `tasks.forEach` (linhas 417-443), uma tarefa com `external === true` e `testFirst === true` gera o erro `external-test-first`, com `ref` em `T<n>` (R1). A mensagem é em português, como as outras do `plan-tool.mjs`, e diz três coisas: o efeito roda uma vez, então não há execução vermelha antes da verde; declare `"testFirst": { "exempt": "<motivo>" }`; se a tarefa entrega código, ele e o teste dele vão numa tarefa interna anterior. É erro, então `check` e `emit` saem com 1. A mesma recusa vale para:
- o roadmap-release: a carga do plano roda `plan-tool check`/`emit`, e `checkPlanLoad` (linhas 539-547) falha com o emit diferente de 0;
- o plan-coordinator: `progress.mjs` recusa no `init` com `plan-invalid` (`emitPlan`, linha 318) e, na retomada, o `planChanged` (linhas 123-133) dá `changed: true`, porque `invalidPlanAsk` (linhas 137-142) só trata `id-invalid`.

A retomada de um plano antigo está no caso de borda C3. O fixture `fixtures/plan-tool/plan.md` tem a tarefa 5 externa com `testFirst: true`: ela passa a `exempt` (R4). Sem isso o teste-base do plan-tool deixaria de sair com 0 erros. Testes novos em `plan-tool.test.mjs`:
- `mutate` com `d.tasks[4].testFirst = true` dá `external-test-first` em T5;
- o fixture como fica (externa com `exempt`) não dá o erro;
- uma tarefa interna com `testFirst: true` não dá o erro.

A outra metade do critério, "as instruções não se contradizem", é a defesa no workflow de AC2. Ela cobre um plano que chegue ao lançamento sem passar pela checagem nova, por exemplo um emit montado em teste.

**Critério AC2 (o workflow não reprova a tarefa externa que cumpre a regra).** Três mudanças no bloco `pure` do `roadmap-release.js` (R2, R3):
1. O `externalNote` autorizado ganha uma definição do efeito, somada ao texto atual. O efeito é o que a tarefa muda ou envia fora do branch (o alvo real). Uma checagem da tarefa que roda o efeito, ou um script que o roda contra o alvo real, é a execução única do efeito: roda uma vez, depois da checagem de duplicata, e a saída dela é o resultado dessa checagem. Ela nunca é repetida, nem para confirmar, nem depois de uma falha (nesse caso, NEEDS_HUMAN). Checagens que só leem, ou que rodam num fixture ou alvo falso, podem rodar quantas vezes forem precisas. A tarefa é isenta de test-first.
2. O `buildImplPrompt` (linha 645) só emite "This is a test-first task: ..." quando `ctx.authorizedExternal` é falso. Para a tarefa externa autorizada com `testFirst: true` (plano antigo), a linha some e vale a isenção do `externalNote`. Com `exempt`, a linha atual "This task is exempt from test-first: ..." continua.
3. O `testFirstGap` (linha 867) devolve `''` também quando `task.external === true`. A comparação é estrita porque os testes atuais usam tarefas sem o campo (`review.test.mjs`, linha 419), e o plan-tool já exige o booleano (linha 76).

A chamada da linha 3051 e o laço de `capture.mjs pairs` (linhas 3053-3060) não mudam: com o gap vazio, o laço não roda.

O teste novo em `flow.test.mjs` monta uma tarefa externa autorizada com `testFirst: true` cujo implementador devolve DONE com uma única checagem verde (o efeito rodado uma vez). Ele confere:
- o resultado não traz "test-first without" e a tarefa segue para a revisão (`E1:t<n>:spec1` nos rótulos);
- o prompt de `E1:t<n>:impl` não casa com `/test-first task/` e casa com a definição do efeito;
- uma tarefa interna com `testFirst: true` e só checagem verde continua reprovada com "test-first without".

Em `prompts.test.mjs`, o `buildImplPrompt` com `authorizedExternal: true` e `testFirst: true` não traz "test-first task", e o caso interno da linha 348 continua igual. Em `review.test.mjs`, `testFirstGap({ ...tfTask, external: true }, { status: 'DONE', checks: [ck('t', 0)] }, false)` e a mesma chamada com `cap` devolvem `''`.

**Instrução ao autor do plano (R5).** Em `agents/plan-author.md`, linha 48, a regra "An external effect is marked on the task ..." ganha uma frase condicional: uma tarefa externa declara `testFirst: { exempt: ... }`, porque o efeito roda uma vez; se ela entrega código, ele vai numa tarefa interna anterior. A frase é condicional para não se chocar com o modo `adopt` (linha 37), que mantém um passo antigo por tarefa. As "Plan rules" do workflow já mandam pôr a tarefa externa depois das que entregam o código (linha 2746), e a mensagem de `external-test-first` orienta a correção no laço do plan-author.

**Paridade agy (REQ-041, R6).** Portado por construção, sem edição no `roadmap-release-agy.py`:
- o agy monta o prompt com `pure('buildImplPrompt(p.c, p.t)', ...)`, passando `authorizedExternal` (linha 1500), e confere o test-first com `pure('testFirstGap(p.t, p.i, p.r)', ...)` (linha 1534), ambos lidos do bloco `// <pure>` do `.js` (`_pure_block`, linhas 184-195);
- o agy roda o mesmo plan-tool, então a recusa de AC1 também vale para ele, como o delegado opus do dono ratificou sem ampliar a DEC-009.

A recusa quebraria o teste "T6 run: an external task that is not authorized holds the deliverable before its implementer runs" (`roadmap-release-agy.test.mjs`, linha 1115). Nele, o `t2` externo herda `testFirst: true` do `taskOf` (linha 886). A única mudança autorizada nesse arquivo é o acréscimo de `testFirst: { exempt: '<motivo>' }` ao `t2` (linha 1118). Depois dela, o plano roda esse `.test.mjs` sozinho, sem executar agy nem Antigravity, e qualquer outra falha nele volta ao delegado.

Nada fica pendente. O fecho do E57 no tracker registra "paridade agy: portada pelo bloco pure e pelo plan-tool; roadmap-release-agy.py sem mudança; t2 do teste T6 do agy com exempt (autorizado pelo delegado)".

**Tamanho (REQ-040, R7).** Medido em `9d4073d`: 276.659 caracteres LF (`discovery-slices.test.mjs`, linha 122, no G1, trava de 284.500 da DEC-006), com folga de 7.841. O acréscimo estimado é de cerca de 450 caracteres na definição do efeito e de cerca de 60 nas duas guardas; o revisor mediu um rascunho em +549. O teto de R7 foi aprovado na revisão da spec: até 700, com o arquivo em no máximo 277.359; acima de 277.499, volta ao delegado.

## Deixado para o plano

- A redação exata da definição do efeito, em inglês, e da mensagem de `external-test-first`, em português, dentro do teto de R7 e casando com as expressões dos testes.
- O motivo escrito no `exempt` dos dois fixtures e do `t2` do teste T6 do agy, e as asserções dependentes dos fixtures (fora do `roadmap-release-agy.test.mjs`, onde nada além do `t2` muda). O plano roda isolados os arquivos abaixo, todos sob `plugins/productivity-tools/`, e nunca a suíte inteira:
  - `scripts/plan-tool.test.mjs` e `scripts/copy-budget.test.mjs`;
  - `skills/plan-coordinator/scripts/progress.test.mjs` e `skills/plan-coordinator/workflow/flow.test.mjs`;
  - `skills/plan-coordinator/workflow/coordinator-agy.test.mjs`, que lê o fixture `external-step` (linhas 450 e 459) e não é editado; uma falha nele volta ao delegado;
  - `skills/roadmap-tracker/scripts/roadmap.test.mjs`;
  - `skills/roadmap-release/workflow/roadmap-release-agy.test.mjs`;
  - `skills/roadmap-release/workflow/flow.test.mjs`, `prompts.test.mjs`, `review.test.mjs` e `discovery-slices.test.mjs`.
- Os helpers do teste de `flow.test.mjs` (`tk`, `withPlan` ou um emit com `planEmitOf`, como `tfPlanLoad` na linha 5974).
- A divisão em tarefas (são dez arquivos). O plano separa ao menos plan-tool com fixtures, roadmap-release com os testes dele e o plan-author.
- Medir o tamanho LF depois da tarefa que muda o `roadmap-release.js` e registrá-lo no relato.

```json data
{
  "schema": "spec/1",
  "id": "E57",
  "title": "Tarefa externa com uma regra cumprível",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dado um plano com tarefa externa marcada como test-first cujo check é o próprio efeito, quando o plano é checado ou a tarefa é lançada, então ele é recusado ou as instruções não se contradizem {verify: test; evidence: node --test plugins/productivity-tools/scripts/plan-tool.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dada uma tarefa externa que cumpre a regra, quando o workflow confere o test-first, então a tarefa não é reprovada por não repetir o efeito {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Qual é a regra única da tarefa externa: isentar de test-first, separar o comando do efeito das checagens ou só ajustar o texto?",
      "decision": "Isentar: o plan-tool recusa testFirst true numa tarefa com external true, com o erro external-test-first (ref T<n>). A tarefa declara testFirst { exempt: <motivo> }; se ela entrega código, ele vai numa tarefa interna anterior. A mensagem é em português, como as outras do plan-tool.mjs.",
      "basis": "Sugestão 1 da issue #31 e REQ-006. O efeito que roda uma vez não tem execução vermelha antes da verde, então test-first e no máximo uma vez não cabem juntos. As Plan rules (roadmap-release.js:2746) já põem a tarefa externa depois das tarefas que entregam o código. O plan-tool é o ponto comum do roadmap-release (checkPlanLoad, roadmap-release.js:539-547), do agy e do plan-coordinator (emitPlan no init, progress.mjs:318, e no planChanged da retomada, progress.mjs:123-133). Uma busca nos plan/1 do repositório achou só dois fixtures com tarefa externa e testFirst true, e nenhum plano em docs/plans.",
      "alternative": "Campo effectCommand no plan/1, com checagens que repetem o efeito liberadas só quando o externalDedupe declara que repetir é seguro (sugestão 2 da issue): muda o schema, o emit, o digest e os dois caminhos, e mantém o efeito repetido como caminho válido.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Como as instruções dizem o que conta como efeito?",
      "decision": "No texto do externalNote autorizado, somado ao atual: o efeito é o que a tarefa muda ou envia fora do branch (o alvo real). Uma checagem que roda o efeito, ou um script que o roda contra o alvo real, é a execução única dele: roda uma vez, depois da checagem de duplicata, e nunca é repetida (nem para confirmar, nem depois de falha, quando a saída é NEEDS_HUMAN). Checagens só de leitura, ou num fixture ou alvo falso, rodam quantas vezes forem precisas. A tarefa é isenta de test-first.",
      "basis": "REQ-007. O implementador da 2.6.0 leu no máximo uma vez como uma passagem da tarefa pelo efeito (issue #31). A frase atual proíbe rodar o efeito como pré-checagem ou teste, mas não diz que uma checagem que é o efeito conta como a execução única. O externalNote está no bloco pure, então o texto chega também ao agy.",
      "alternative": "Só trocar a frase por 'perform the effect at most once, unless externalDedupe says a repeat is safe' (sugestão 3 da issue): deixa a repetição a critério do implementador.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "O workflow também se defende de um plano que chegue com tarefa externa e testFirst true?",
      "decision": "Sim. O buildImplPrompt só emite a linha de test-first quando ctx.authorizedExternal é falso, e o testFirstGap devolve vazio quando task.external === true. A comparação é estrita porque os testes atuais usam tarefas sem o campo, e o plan-tool exige o booleano.",
      "basis": "REQ-008 e a segunda metade de AC1 (as instruções não se contradizem quando a tarefa é lançada). O roadmap-release confere o emit pelo digest e pela rota, não pelas regras do plan-tool (loadPlanEmit, roadmap-release.js:539-547). As duas guardas custam cerca de 60 caracteres LF e valem para o agy pelo bloco pure.",
      "alternative": "Confiar só na recusa do plan-tool e deixar buildImplPrompt e testFirstGap como estão.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "O que fazer com os fixtures que têm tarefa externa e testFirst true?",
      "decision": "Trocar para testFirst { exempt: <motivo> } a tarefa 5 de scripts/fixtures/plan-tool/plan.md, a tarefa 3 de skills/plan-coordinator/workflow/fixtures/external-step/plan.md e o objeto t2 do teste 'T6 run: an external task that is not authorized holds the deliverable before its implementer runs' (roadmap-release-agy.test.mjs:1118). Ajustar as asserções que dependem dos dois fixtures, fora do roadmap-release-agy.test.mjs. Nesse arquivo nada além do t2 muda: nem taskOf (linha 886), nem asserções, nem o nome do teste, nem outros testes, e nada é apagado, pulado ou acrescentado. Os testes desses consumidores rodam isolados, sem executar agy nem Antigravity, e qualquer outra falha no roadmap-release-agy.test.mjs ou no coordinator-agy.test.mjs volta ao delegado.",
      "basis": "Com R1, os dois fixtures e o plano do teste T6 do agy, cujo t2 externo herda testFirst true do taskOf, deixariam de passar no plan-tool. O fixture do plan-tool é o exemplo de formato que o plan-author copia; o do plan-coordinator passa pelo emitPlan do progress.mjs (linha 318). Mantê-los inválidos quebraria o G1, e trocá-los ensina a regra nova pelo exemplo. A mudança no t2 foi autorizada por um delegado opus do dono como a única no arquivo agy.",
      "alternative": "Abrir uma exceção na checagem para os fixtures, ou tornar external-test-first um aviso: deixaria o exemplo de formato contradizendo a regra.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Onde o autor do plano aprende a regra?",
      "decision": "Na mensagem do erro external-test-first e numa frase nova e condicional em agents/plan-author.md (linha 48): uma tarefa externa declara testFirst { exempt: ... }; se ela entrega código, ele vai numa tarefa interna anterior. A forma condicional não se choca com o modo adopt (linha 37). As Plan rules do roadmap-release.js (linha 2746) não mudam.",
      "basis": "O plan-author roda o check até sair com 0 e lê a mensagem. O agent é compartilhado pelos dois caminhos. As Plan rules têm uma cópia literal no agy (roadmap-release-agy.py:2395), que este entregável não pode editar: mudá-las abriria uma divergência de paridade e gastaria tamanho no .js.",
      "alternative": "Acrescentar a regra às Plan rules do roadmap-release.js e registrar a cópia do agy como pendente para o E63.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "Qual a paridade agy do E57?",
      "decision": "Portada, nada pendente, sem editar roadmap-release-agy.py. O agy usa buildImplPrompt e testFirstGap do bloco pure (roadmap-release-agy.py:1500 e :1534, lidos por _pure_block, :184-195) e roda o mesmo plan-tool, então as três mudanças de AC1 e AC2 valem nos dois caminhos. No roadmap-release-agy.test.mjs, só o t2 da linha 1118 ganha exempt (R4).",
      "basis": "REQ-041 pede registrar portado ou pendente. O coupling com agy não está autorizado para este entregável, com uma exceção: o delegado opus do dono autorizou só o exempt no t2 do teste T6 do agy. O mesmo delegado ratificou que o agy herda a recusa external-test-first pelo bloco pure e pelo plan-tool, sem ampliar a DEC-009. Nenhuma mudança de código cai fora do bloco pure ou do plan-tool. O prompt de correção do agy (linha 1554) duplica um texto que o E57 não muda.",
      "alternative": "Registrar como pendente com a issue #31 para o E63 e esperar uma conferência do agy.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R7",
      "question": "Qual o teto de tamanho que as tarefas do E57 podem usar no roadmap-release.js?",
      "decision": "Acréscimo de no máximo 700 caracteres LF sobre os 276.659 medidos em 9d4073d: o arquivo fica em até 277.359 depois do E57. Passar de 840 (teto + 20%, arquivo acima de 277.499) volta ao delegado. Se não couber, enxuga-se a redação; o teto não sobe por ajuste de texto.",
      "basis": "DEC-006 e DEC-015 pedem o teto na spec, e ele foi aprovado na revisão da spec; o revisor mediu um rascunho em +549. A estimativa é de cerca de 450 caracteres na definição do efeito e de cerca de 60 nas guardas. Com 700, ficam ao menos 7.141 caracteres até 284.500 para o E58 e o E59, que vêm em série no mesmo arquivo (DEC-008), e o E59 é o maior dos dois.",
      "alternative": "Teto de 1.200 caracteres, mais folgado para a redação e mais apertado para o E59 ampliado com as issues #35 e #34.",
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
      "input": "Tarefa interna (external false) com testFirst true cujo implementador devolve DONE só com a checagem verde.",
      "expected": "O testFirstGap continua reprovando com 'test-first without', e o buildImplPrompt continua emitindo a linha de test-first."
    },
    {
      "id": "C2",
      "input": "Tarefa externa com testFirst { exempt: <motivo> } no plano.",
      "expected": "O plan-tool não dá external-test-first, e o prompt do implementador traz 'This task is exempt from test-first: <motivo>' junto da definição do efeito."
    },
    {
      "id": "C3",
      "input": "Retomada de um plano escrito antes do E57 com tarefa externa e testFirst true.",
      "expected": "No roadmap-release, a carga do plano falha (plan-tool emit com saída 1, checkPlanLoad em roadmap-release.js:539-547). Trocar a tarefa para exempt só resolve enquanto ela não foi commitada: depois disso, frozenTaskDiffs (roadmap-release.js:527-538) recusa a mudança como 'task <n> is committed but changed in the new plan'. No plan-coordinator, o init recusa com plan-invalid (progress.mjs:318), e na retomada o planChanged (progress.mjs:123-133) devolve changed true com ask null: o plano aparece como plan-changed, porque invalidPlanAsk (progress.mjs:137-142) só trata id-invalid. Nenhum efeito é repetido em nenhum dos dois caminhos."
    }
  ],
  "removedTests": []
}
```
