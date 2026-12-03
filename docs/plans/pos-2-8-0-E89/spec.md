# Spec E89 -- Comandos dos agentes com cwd e briefing sem falso BASELINE

## Intenção

Os prompts de correção do roadmap-release passam a levar a linha `CAPTURE:` com `--cwd` da worktree do entregável, de modo que cada verificação de uma correção devolve a linha JSON assinada com `exit`, `path` e `sha256`, como a implementação da tarefa já faz (REQ-031, REQ-103). O briefing da worktree deixa de chamar o resultado dos gates no BASE do alvo de "BASELINE" (REQ-032). A falha do PT-041 (comando longo inline do script-runner, #36) é reproduzida sem gasto pago; o resultado vira uma DEC (REQ-030, DEC-010). Tudo dentro do teto de 350 caracteres LF do `roadmap-release.js` (DEC-041, REQ-062).

## Escopo

Dentro:

- `briefing()` e a linha de checagem de `buildImplPrompt()` em `plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js:627-651`.
- Os prompts de correção que rodam na worktree do entregável: task-fix (`roadmap-release.js:3114-3117`), final-fix (`roadmap-release.js:3186-3188`) e gates-fix (`roadmap-release.js:3270-3276`).
- `plugins/productivity-tools/agents/implementer.md` (linha 30 e seção `## CAPTURE`, linhas 41-50).
- `plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs` (testes novos e o ajuste da linha 471, que procura o rótulo antigo).
- A reprodução do PT-041 sem chamada paga e a DEC que sai dela, registrada pelo roadmap-tracker.
- A lacuna agy na seção Open gaps de `plugins/productivity-tools/README.md:85-102`, porque `roadmap-release-agy.py` tem o par (briefing em `roadmap-release-agy.py:1076`, task-fix em `:1655`, final-fix em `:1812`, gates-fix em `:1936`).

Fora:

- Porte ao agy (DEC-004): `roadmap-release-agy.py` não muda, e `roadmap-release-agy-run.test.mjs:62` continua conferindo o rótulo antigo do `.py`.
- merge-fix e resume-merge-fix (`roadmap-release.js:2396`, `:2494-2502`): rodam na worktree de integração, dentro da trava de merge; ficam como estão.
- O lado `coordinator.js` (CAND-C3a, já entregue no E83) e qualquer lib embutida no `coordinator.js` (DEC-042).
- Payload em arquivo do script-runner sem falha reproduzida (DEC-010, decisão 015 do pós-2.6.0).

O que não fazer:

- Não tirar do `.js` nada que já existe, nem dividir ou extrair o arquivo (DEC-023).
- Não rodar workflow pago, lote pago nem chamada de modelo só para reproduzir o PT-041 (R5).
- Não mudar `buildImplPrompt` além do rótulo: o teste `prompts.test.mjs:531-540` exige que a linha `CAPTURE:` seja a única diferença entre o prompt com e sem captura.
- Não acrescentar chamada contada de agente (DEC-039).

## Design

**Orçamento do `.js` (DEC-041).** O arquivo tem 281.713 caracteres LF em bb40c41 (medido com `git show HEAD:<arquivo>` e CRLF trocado por LF, no worktree e89-cwd). O teto do card é 350, ou seja, no máximo 282.063 depois do card; a trava de 284.500 de `discovery-slices.test.mjs:122-125` não muda. Estimativa por peça, a medir na primeira tarefa do plano: (1) briefing com o nome certo, cerca de -10 (o rótulo novo é mais curto); (2) helper `capOf`, cerca de 130; (3) linha `CAPTURE:` no task-fix, cerca de 45; (4) no final-fix, cerca de 35; (5) no gates-fix, cerca de 45; (6) reprodução do PT-041, 0 (nenhuma linha no `.js`). Total estimado: cerca de 245. Se a medida passar de 350, sai primeiro a peça 5 (gates-fix); depois encurta-se o nonce do helper; o critério 1 (task-fix), o critério 2 (briefing) e a peça 4, que sozinha atende o critério 4, não saem. A sobra vai para a reserva da DEC-041, que serve primeiro o E99. A lógica que cabe fora do `.js` vai para `agents/implementer.md` (R8).

**Critério 1 (task-fix com `--cwd` e JSON).** Hoje o prompt do task-fix (`roadmap-release.js:3114-3117`) abre com `C()` (`:2263`, só o briefing) e não tem linha `CAPTURE:` nem diretório. Dentro de `runDeliverable`, logo depois de `const CAP` (`roadmap-release.js:2630`), entra um helper `capOf(n, task)` que devolve `\nCAPTURE: ${CAP} run --nonce ${RUN_TAG}:${E}:${n}:<k> --task ${task} --cwd ${shq(wt)} --brief -- <command>`, a mesma forma da linha de `buildImplPrompt` (`:651`), com `wt` de `:2253`. O task-fix acrescenta `${capOf(`t${t.n}-${kind}${k}`, `${E}-T${t.n}`)}` antes de `${fmt(iss)}`. O nonce começa com `t<n>-` minúsculo, fora do prefixo `${RUN_TAG}:${E}:T${t.n}:` que o `capture.mjs pairs` de `:3098` lê (R3), de modo que uma corrida de correção nunca vira par vermelho-verde do test-first. Com a linha no prompt, `implementer.md:41-50` já manda rodar cada verificação pelo capture e copiar a linha JSON em `output`; `fx.checks` volta para `cur.checks` (`:3118`) e `fmtChecks` (`:665-670`) mostra ao revisor `exit`, `path` e `sha256`. Teste em `prompts.test.mjs`: um fluxo de `fixtures/flow-exec.mjs` em que a revisão de spec da tarefa falha uma vez; o prompt do rótulo `E1:t1:spec-fix1` contém a linha `CAPTURE:` com `--cwd /wt/E1` e `--task E1-T1`.

**Critério 2 (briefing com o nome certo do BASE).** O resultado dos gates no alvo vem de `BASE` (`roadmap-release.js:2112`, "gate name -> GateResult") por `baseTxt` (`:2129`) e chega ao briefing como `ctx.baseline` (`:2262`). `briefing()` (`:628`) passa a dizer `GATES AT THE BASE OF THE TARGET (a failure is pre-existing only if it is listed here): ...` no lugar de `CURRENT BASELINE OF THE TARGET`, e a linha de checagem (`:651`) passa a dizer `in the BASE of the target` no lugar de `in the BASELINE` (R1). O nome do campo `ctx.baseline` e o comentário de `:626` não mudam: não entram no prompt. `prompts.test.mjs:471` troca o texto procurado pelo rótulo novo (o teste continua, só o texto muda; nenhum teste é removido). Teste novo: `P.briefing(ctx)`, `P.buildImplPrompt(ctx, task)` e o prompt de revisão de tarefa não contêm `BASELINE` e contêm `BASE OF THE TARGET`. `implementer.md:30` passa a dizer "only if the target's gate results in the briefing list it", texto que vale para o rótulo novo do `.js` e o antigo do `.py`.

**Critério 3 (reprodução do PT-041 que não reproduziu vira DEC).** A reprodução segue R5, sem chamada paga: (a) monta-se, por `recordCmd` (`roadmap-release.js:1164-1170`) com `CMD_CAP` (`:1162`, 6000), o comando mais longo que o script-runner pode receber e roda-se esse comando como `bash -c` local no Git Bash e no container do G10, para confirmar ou descartar corte ou quebra de aspas pelo shell; (b) procuram-se, nos `run.json` e `reviews.md` já commitados das entregas E77 a E88 deste roadmap (`docs/plans/pos-2-8-0-E*/`), novas tentativas por digest ou "bad copy" de um comando `run-record approve`. Se nenhum dos dois mostra a falha, o resultado é "não reproduzido": o delegado (opus) decide o descarte do REQ-030 e o roadmap-tracker grava a DEC em `decisions.md` do roadmap (H1). A spec não inventa essa DEC.

**Critério 4 (shell fora de CAPTURE com `--cwd` e JSON).** Os prompts que mandam o implementer rodar comandos na worktree do entregável sem linha `CAPTURE:` são o final-fix (`roadmap-release.js:3186-3188`, "Fix the final review problems below") e o gates-fix (`:3270-3276`, "run the failed gate again"). Cada um acrescenta `${capOf(...)}`: o final-fix com `capOf(`final${k}`, `${E}-final`)` e o gates-fix com `capOf(`${tag}gates${k + 1}`, `${E}-gates`)` (`tag` é `''` ou `'re'`, `:3292` e `:3344`). As pastas `E<n>-final` e `E<n>-gates` caem no `capture.mjs prune --task-prefix ${E}-` que já roda no merge (`:2482`), porque o resto depois do hífen não tem outro hífen. Em `implementer.md`, na seção `## CAPTURE`, uma linha diz que a linha `CAPTURE:` vale também no modo de correção (fix mode), para toda verificação da correção (R8). Teste em `prompts.test.mjs`: num fluxo de `flow-exec.mjs` em que a revisão final falha uma vez, o prompt de `E1:final-fix1` leva a linha `CAPTURE:` com `--cwd /wt/E1`; se a peça 5 couber, o mesmo para `E1:gates-fix1` com gates vermelhos uma vez.

**Critério 5 (reprodução que reproduziu: comando em arquivo).** Só se a reprodução do critério 3 mostrar a falha. Nesse caso, R6: a peça para e volta ao delegado com a medida, antes de qualquer código, porque o payload em arquivo reabre a decisão 015 do pós-2.6.0, exige um arquivo escrito antes da chamada do script-runner (`runPrompt`, `roadmap-release.js:1789`), o que pode acrescentar uma chamada contada (DEC-039), e não está no orçamento de 350. O teste do critério 5 em `prompts.test.mjs` só é escrito nesse caminho; com "não reproduzido", a DEC do critério 3 descarta o REQ-030 e o critério 5 fica sem código.

**Lacuna agy (REQ-101).** Entra um item na lista Open gaps de `plugins/productivity-tools/README.md` (depois de `:102`): em agy, o briefing (`roadmap-release-agy.py`) ainda chama o BASE do alvo de `CURRENT BASELINE OF THE TARGET`, e os prompts de task-fix, final-fix e gates-fix não levam `--cwd` nem pedem a linha JSON de `exit` e `sha256` (E89); esta metade do par não foi portada (DEC-004).

**Gates do card.** G10 (`node tools/gate/linux-run.mjs`, DEC-037), G2 (`lint-plugin.mjs plugins/productivity-tools`) e G5 (`embed.mjs --check` com os quatro alvos). Nenhuma lib embutida muda, então o G5 deve ficar verde sem regenerar nada.

## Fica para o plano

- A medida exata de cada peça no `.js` logo depois de cada tarefa e a aplicação da ordem de corte, se preciso.
- A forma dos fluxos de teste em `fixtures/flow-exec.mjs` (opção `over` para a revisão e os gates falharem uma vez).
- O texto final da linha nova em `implementer.md` e do item da lacuna agy.
- O roteiro da reprodução (a) e (b), com os comandos e onde fica o registro do resultado.

```json data
{
  "schema": "spec/1",
  "id": "E89",
  "title": "Comandos dos agentes com cwd e briefing sem falso BASELINE",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dado um task-fix, quando o prompt é montado, então leva --cwd e pede o JSON de exit e sha256 {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dado o briefing da worktree, quando lido, então chama o BASE do alvo pelo nome certo e não de BASELINE {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs}"
    },
    {
      "id": "AC3",
      "text": "Dada a reprodução do PT-041 neste repositório que não reproduziu, quando termina, então uma DEC de descarte do REQ-030 está registrada {verify: human; evidence: delegado (opus), DEC em decisions.md do roadmap}"
    },
    {
      "id": "AC4",
      "text": "Dado um comando de shell fora de CAPTURE, quando o prompt é montado, então leva --cwd e pede o JSON de exit e sha256 {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs}"
    },
    {
      "id": "AC5",
      "text": "Dada uma reprodução do PT-041 que reproduziu, quando o script-runner recebe o comando longo, então o comando vai em arquivo e não inline {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Qual é o nome certo do BASE do alvo no briefing da worktree?",
      "decision": "O rótulo passa a ser 'GATES AT THE BASE OF THE TARGET' e a linha de checagem diz 'in the BASE of the target'; o campo ctx.baseline e o comentário da linha 626 não mudam.",
      "basis": "O código guarda esse resultado em BASE (roadmap-release.js:2112) e o card pede o nome do BASE; o rótulo novo é mais curto e cabe no teto da DEC-041.",
      "alternative": "Manter BASELINE com uma frase explicando que é o BASE do alvo, ou renomear também ctx.baseline e baseTxt.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Quais prompts são o 'comando de shell fora de CAPTURE' do critério 4?",
      "decision": "Os prompts de correção que rodam comandos na worktree do entregável sem linha CAPTURE: final-fix e gates-fix; merge-fix e resume-merge-fix ficam fora.",
      "basis": "P31 de SRC-02 pede o par --cwd mais JSON fora do caminho CAPTURE que buildImplPrompt já tem; o critério fala do prompt montado, e esses são os prompts do .js que mandam rodar verificações sem a linha. O merge-fix roda na worktree de integração sob a trava de merge, e o teto de 350 não cobre os dois.",
      "alternative": "Ler 'shell fora de CAPTURE' como comandos que precisam de shell (--bash) e mudar só implementer.md; ou cobrir também merge-fix e resume-merge-fix.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Que nonce e que pasta de evidência usam as capturas das correções?",
      "decision": "Nonce ${RUN_TAG}:${E}:<n>:<k>, com <n> igual a t<n>-<kind><k>, final<k> ou <tag>gates<k+1>; pasta ${E}-T<n> no task-fix e ${E}-final e ${E}-gates nas outras.",
      "basis": "O prefixo t<n>- fica fora do prefixo ${RUN_TAG}:${E}:T<n>: lido por capture.mjs pairs (roadmap-release.js:3098), então uma correção não vira par do test-first; as pastas caem no prune --task-prefix ${E}- do merge (roadmap-release.js:2482).",
      "alternative": "Reusar o noncePrefix da implementação, que mistura as corridas de correção no par do test-first.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Onde montar a linha CAPTURE dos prompts de correção?",
      "decision": "Um helper capOf(n, task) dentro de runDeliverable, logo depois de const CAP (roadmap-release.js:2630), usado pelos três prompts; buildImplPrompt não muda.",
      "basis": "CAP, RUN_TAG, E e wt já estão nesse escopo; um helper custa menos caracteres que três linhas completas; mexer em buildImplPrompt quebraria a garantia de prompts.test.mjs:531-540.",
      "alternative": "Extrair de buildImplPrompt uma função pura compartilhada, mais cara no teto e com risco no teste E41 T3.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Como reproduzir a falha do PT-041 sem gasto pago?",
      "decision": "Duas provas grátis: rodar como bash -c, local e no container do G10, o comando mais longo que recordCmd monta até CMD_CAP; e procurar nos run.json e reviews.md commitados de E77 a E88 novas tentativas por digest ou 'bad copy' de run-record approve. Sem falha nas duas, o resultado é 'não reproduzido'.",
      "basis": "DEC-010 exige falha real reproduzida neste repositório; DEC-039 dispensou lote pago; a cópia errada por modelo só apareceria numa chamada paga, e as execuções reais deste roadmap já estão registradas.",
      "alternative": "Rodar um workflow pago com um comando perto de CMD_CAP só para provocar a cópia pelo script-runner.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "O que fazer se a reprodução do PT-041 mostrar a falha?",
      "decision": "A peça do critério 5 para antes de qualquer código e volta ao delegado (opus) com a medida e o custo em caracteres e chamadas; as outras peças seguem.",
      "basis": "Payload em arquivo reabre a decisão 015 do pós-2.6.0 (risco do card), pode acrescentar uma chamada contada (DEC-039) e não cabe no teto de 350 da DEC-041.",
      "alternative": "Implementar o payload em arquivo direto, como o plano P30 pede.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R7",
      "question": "Qual peça sai primeiro se o card passar do teto de 350 caracteres LF?",
      "decision": "Sai primeiro a linha CAPTURE do gates-fix; depois encurta-se o nonce do helper; task-fix, briefing e final-fix ficam. A sobra vai para a reserva da DEC-041.",
      "basis": "O final-fix basta para o critério 4 e o task-fix é o critério 1; o gates-fix é o prompt de correção menos frequente.",
      "alternative": "Cortar o final-fix e manter o gates-fix, ou pedir parte da reserva, que serve primeiro o E99.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R8",
      "question": "Que parte da regra vai para o arquivo do agente em vez do .js?",
      "decision": "implementer.md ganha, na seção CAPTURE, a linha de que a CAPTURE vale também no modo de correção, e a linha 30 passa a falar dos resultados de gate do alvo no briefing em vez de baseline.",
      "basis": "DEC-041 manda para o arquivo do agente a lógica que cabe nele; o texto da linha 30 serve ao rótulo novo do .js e ao antigo do .py.",
      "alternative": "Escrever a regra completa em cada prompt do .js, gastando o teto.",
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
      "what": "DEC de descarte do REQ-030 (ou de seguir com o payload em arquivo) a partir do resultado da reprodução do PT-041, registrada pelo roadmap-tracker em decisions.md do roadmap.",
      "why": "O critério 3 é verificado por pessoa (delegado opus) e a DEC-010 faz do resultado da reprodução uma decisão.",
      "blocking": false,
      "workaround": "As peças do briefing e das linhas CAPTURE seguem sem essa DEC."
    }
  ],
  "externalEffects": [],
  "edgeCases": [
    {
      "id": "C1",
      "input": "Worktree do entregável com espaço no caminho.",
      "expected": "--cwd sai com aspas por shq, como em buildImplPrompt (prompts.test.mjs:477)."
    },
    {
      "id": "C2",
      "input": "Correção de tarefa retomada depois de uma execução anterior.",
      "expected": "As capturas da correção não entram no par vermelho-verde lido por capture.mjs pairs, porque o nonce fica fora do prefixo T<n>:."
    },
    {
      "id": "C3",
      "input": "Segundo ciclo de gates (tag 're').",
      "expected": "O nonce do gates-fix leva o tag e não colide com o do primeiro ciclo."
    }
  ]
}
```
