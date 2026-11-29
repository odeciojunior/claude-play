# Spec E59 -- Releitura e medida antecipada sem desperdício

**Roadmap:** docs/plans/roadmap-pos-2-7-0/ (card E59 em `docs/plans/2026-11-29-roadmap-pos-2-7-0.md`; REQ-011, REQ-012, REQ-013, REQ-040, REQ-041; fontes SRC-10, SRC-13, SRC-17 (issue #34, item 3) e SRC-18 (issue #35))

## Intenção

A releitura de uma linha de captura recusada (`rereadMeasure`, `roadmap-release.js:1842-1872`) só encerra cedo quando o próprio `capture.mjs line` recusa com o nonce pedido (`:1867`). Quando a linha relida é literal e traz o nonce certo, mas o workflow a recusa por um motivo que está na própria linha (o `cmdDigest` diferente do comando esperado), reler o mesmo arquivo devolve os mesmos bytes, e mesmo assim o laço gasta as cinco tentativas, três delas em sonnet (issue #35). A medida antecipada (`EARLY_ON`, `:1876-1898`) pode criar o worktree `${WT}/_integracao` no branch alvo. Quando esse alvo é o `integrationBranch` sem `allowIntegrationBranch`, a execução termina em erro depois da descoberta (`:1953`) e deixa o worktree preso nesse branch, sem dizer nada (issue #34, item 3). Por fim, falta um teste da releitura com agente que não devolve resposta.

Esta entrega faz três coisas. A releitura para na primeira linha literal com o nonce pedido (R1). O erro do alvo igual ao `integrationBranch` diz o caminho do worktree e o comando de remoção quando a medida antecipada rodou (R2, R3). E um teste cobre a releitura com agente que devolve `null` (R4).

## Escopo

**Entra:**
- `plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js`: a condição de parada do laço de `rereadMeasure` (`:1867`) e o comentário que a descreve (`:1840-1841`), além do texto do erro de alvo igual ao `integrationBranch` (`:1953`).
- `plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs`: testes novos para AC1, AC2 e AC4, perto dos testes "E43 AC2" (`:369-485`), e para AC3, junto ao teste "E49 AC1: the integrationBranch as target errors after a valid early measure" (`:6480`).
- `plugins/productivity-tools/skills/roadmap-release/references/operator.md`: a frase da releitura (`:102`) e a da medida antecipada (`:106`), para não descreverem o comportamento antigo (R7).

**Fica fora:**
- Mudar quando a medida antecipada liga: ler o `releaseBranch` do `roadmap.config.json`, mudar os `resumeArgs` ou desligar `EARLY_ON` quando o alvo antecipado for o `integrationBranch`. A estratégia põe isso nos não objetivos, e a DEC-011 só dá ao E59 o worktree órfão. A decisão 042 do pós-2.6.0 segue vigente.
- O prompt da medida antecipada (`:1879-1887`), inclusive a regra "Never remove, move or recreate a worktree" (`:1883`), que o teste `:6403` confere. O risco do card pede para não afrouxá-lo.
- O comentário de `preflight.mjs:704` e a documentação da ativação, que ficam com o E62. Também fica fora a pendência do E62 sobre o comentário "run token is in the discovery read", registrada em `state.md:31`.
- Uma medida antecipada inválida com alvo `main` também deixa o `_integracao` e termina em `needs-operator` antes da descoberta (`:1893-1896`), sem a frase do worktree. Esse caso fica fora do AC3, que trata só o erro do alvo igual ao `integrationBranch`.
- `readSlices` (`:1789-1821`) e `askRemoved` (`:1774-1781`): eles já encerram numa recusa da ferramenta e não fazem parte do card.
- `lib/plan-digest.mjs` (`checkCapture`) e o bloco `pure` (`:52-1607`): nada muda neles, então o G5 (embed) não é afetado.
- `roadmap-release-agy.py`, `roadmap-release-agy.test.mjs` e a cópia do erro em `roadmap-release-agy.py:74`: veja Paridade agy.
- `tools/measure/fixtures/workflow-com-single/roadmap-release.js`, que é uma cópia congelada de uma versão antiga, e os braços `tools/measure/arms/*-atual.md`, que copiam blocos de revisão e de correção que o E59 não toca.
- Comentar ou fechar as issues #34 e #35: isso é só do dono (DEC-007).

**Não fazer:**
- Não remover worktree algum pelo workflow e não sugerir `--force` no comando de remoção (R3).
- Não acrescentar chamada de agente nova.
- Não mudar o texto dos critérios do card.
- Não executar agy, Antigravity, avaliação do context-mode nem nada pago.
- Não passar do teto de R5.

## Design

**AC1 -- recusa determinística encerra a releitura.** Em `rereadMeasure` (`roadmap-release.js:1867`), a condição de parada ganha uma segunda forma, ligada por "ou" à atual. A forma atual (recusa do `line` com o nonce pedido) continua. A nova é `checkCapture(raw, { nonce: nonceOf(i) }).ok`: a linha copiada é JSON do capture, sem `error`, com o nonce pedido, e com o `digest` conferido sobre o resto do objeto (`lib/plan-digest.mjs:251-264`, já embutido no workflow e usado em `:197` e `:213`). Essa forma não passa o `cmdDigest` a `checkCapture`. Se a linha é literal e mesmo assim foi recusada em `capturedMeasure` (`:220-230`), o motivo está nos bytes da própria linha. Pode ser o `cmdDigest` diferente ou o `exit` que não é inteiro (`captureRejection`, `:216`). `capture.mjs line` relê sempre a mesma linha gravada (`scripts/capture.mjs:8-11`, maior `seq` daquele nonce), então tentar de novo não muda o resultado (R1). O motivo registrado continua o mesmo, "the output is not from the expected command, expected …, got …", depois de "; reread: ". Assim o teste "E43 AC2: a read-back of another nonce or cmdDigest is refused with both reasons" (`flow.test.mjs:417-430`) continua passando sem mudança. O teste novo usa o mesmo cenário (`preflightOf(unreadable(...))` e `reread(p, GATES[i], UNIT_COUNTS, { bash: 'npm run other' })`). Ele confere três coisas: uma só chamada de releitura por gate (`['preflight:reread-g0', 'preflight:reread-g1']`, sem `-retry`), em `haiku/low`, e o motivo acima no `preflight:baseline-invalid`. O comentário de `:1840-1841` passa a citar também a linha literal com o nonce pedido.

**AC2 -- digest da linha diferente repete dentro do limite.** Com o `digest` da linha errado, a cópia não é literal. `checkCapture` recusa com "the digest of the output does not match", a forma nova não vale e o laço segue até as cinco tentativas (`:1851`), com a escada atual: 1 e 2 em haiku/low, 3 a 5 em sonnet/medium. O teste novo responde à releitura com a linha certa (nonce e comando do prompt) cujo `digest` foi trocado, por exemplo `'ffffffff'`, como faz `miscopied` (`:378-381`). Ele confere os cinco rótulos `preflight:reread-g<i>`, `-retry2` a `-retry5` por gate, com a escada de modelos, e o motivo "the digest of the output does not match" depois de "; reread: ". Uma segunda parte responde à primeira tentativa com o digest trocado e à segunda com a linha certa. O resultado esperado é que o gate seja aceito com duas chamadas por gate (`preflight:reread-g<i>` e `-retry2`), sem `preflight:baseline-invalid`. Isso mostra que a repetição continua servindo ao erro de cópia. Uma linha com o digest certo mas com outro nonce também não satisfaz a forma nova e repete, como hoje (`:432-438`).

**AC3 -- worktree órfão informado.** O retorno de erro de `:1953` mantém o texto atual e, só quando `EARLY_ON` é verdadeiro, acrescenta uma frase com o caminho `${WT}/_integracao` e o comando `git -C "${A.repo}" worktree remove "${WT}/_integracao"`. A intenção da frase é: "if ${WT}/_integracao exists, the early measure may have left it; to remove it: git -C \"<repo>\" worktree remove \"<WT>/_integracao\"". Ela não afirma que foi esta execução que deixou o worktree. `EARLY_ON` já exige `A.repo` (`:1876`), então o caminho do repositório existe sempre que a frase sai. A frase é condicional ("se existe") por dois motivos. Quando o `integrationBranch` está aberto no checkout da pessoa, o passo 2 do prompt antecipado não cria nada (`:1883`). E a resposta `skipped: true` não diz se o `worktree add` chegou a rodar (R2, R3). O teste estende o cenário de `:6480` (`earlyRun({ args: { targetBranch: 'main' } })`) e confere três coisas: `r.error` contém `/wt/_integracao` e `git -C "/r" worktree remove "/wt/_integracao"`, nenhum rótulo de agente novo aparece depois da descoberta, e o texto não contém `--force`. Um segundo caso, com o alvo `main` sem `args.repo` (medida antecipada desligada), confere que o erro continua igual ao de hoje, sem a frase. Assim a regex de `roadmap-release-agy.test.mjs:334` e a cópia de `roadmap-release-agy.py:74` seguem valendo.

**AC4 -- agente de releitura sem resposta.** Nenhuma mudança de código. Com `out` nulo, `:1854` já produz `raw = ''`. A captura fica `undefined`, `capturedMeasure` dá "no capture line", `JSON.parse('')` falha dentro do `try` e o laço segue. A falta de resposta conta como tentativa falha e repete dentro do limite de cinco (R4). O teste novo responde `null` (o `over` de `exec` aceita `null`, `flow.test.mjs:232` e `:268`) a toda releitura, num preflight com capturas ilegíveis. Ele confere quatro coisas: a execução termina sem exceção, com `status: 'needs-operator'`; a releitura faz os cinco rótulos por gate, com a escada de modelos; o motivo traz "; reread: no capture line"; e nenhuma medida dos gates roda de novo (uma só chamada `preflight`). Uma variante num gate do branch (`E1:gates1-2`) confere que o caminho segue para a medida `-retry`, como no teste de `:432-438`.

**Documentação (R7).** Em `operator.md:102`, depois de "is read back by a script-runner with `capture.mjs line ...` without measuring the gates again", entra uma frase: a releitura de um gate termina na recusa do `line` com o nonce pedido ou na primeira linha literal com esse nonce, e as demais falhas (cópia não literal, resposta vazia ou ausente) repetem até cinco vezes. Em `operator.md:106`, no fim, entra uma frase: quando o alvo é o `integrationBranch` sem `allowIntegrationBranch`, o erro de uma execução com medida antecipada diz o caminho `_integracao` e o comando para removê-lo, e o workflow não o remove. O plano confere se `docs.test.mjs` cita esses trechos e ajusta o teste só se uma frase conferida mudar.

**Paridade agy (REQ-041, R6).** Não há o que portar. O caminho agy mede os gates por subprocesso (`measure_defs` e `read_tests_gate`, `roadmap-release-agy.py:666-700`), sem cópia de linha por agente, sem releitura por `capture.mjs line` e sem medida antecipada. A única peça em comum é o texto base do erro de `:74`, que o E59 não muda. O fecho do E59 no tracker registra "paridade agy: sem equivalente no agy, nada a portar (captura por subprocesso, sem releitura nem medida antecipada)".

**Chamadas contadas (risco do card; DEC-005; pesa no E66).** O caminho feliz não muda. Num gate cuja linha relida é literal com o nonce pedido, mas recusada pelo `cmdDigest` ou pelo `exit`, a releitura cai de cinco chamadas (2 haiku/low e 3 sonnet/medium, rótulos `:reread-g<i>` e `-retry2` a `-retry5`) para uma (haiku/low). Nos outros casos de releitura, inclusive a resposta nula, a contagem não muda. O AC3 não acrescenta nem remove chamada: só muda o texto de um retorno de erro. O fecho registra esse efeito para a decisão do lote no E66. Os rótulos não mudam, então o `repeatLabels` de `tools/measure/lote-gate.test.mjs:187` continua válido.

**Tamanho (REQ-040, R5).** Medido na base `ab55d43`: 278.303 caracteres LF, com a trava de 284.500 em `discovery-slices.test.mjs:125` (DEC-006). Um rascunho meu das três mudanças no `.js` (condição de `:1867`, comentário de `:1840-1841` e frase de `:1953`) mediu +247. O teto é o de R5.

## Deixado para o plano

- A redação final em inglês da frase do erro, do comentário e das duas frases do `operator.md`, dentro do teto de R5 e casando com as regex dos testes.
- Os nomes dos testes novos e se AC1 e AC2 também ganham uma variante num gate do branch, além do preflight.
- Conferir `docs.test.mjs` e `prompts.test.mjs` contra as frases novas, e rodar `node --test tools/measure/run-batch.test.mjs` para confirmar que os braços continuam batendo com o workflow (só os blocos de revisão e de correção são copiados).
- Medir o tamanho LF depois de cada tarefa que tocar o `.js` e registrar no fecho o número final, a paridade agy (R6) e o efeito nas chamadas contadas.

```json data
{
  "schema": "spec/1",
  "id": "E59",
  "title": "Releitura e medida antecipada sem desperdício",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dado o digest da linha conferido e o cmdDigest diferente, quando a releitura recusa, então ela para sem repetir as cinco tentativas {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dado o digest da linha diferente, quando a releitura falha, então ela repete dentro do limite {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    },
    {
      "id": "AC3",
      "text": "Dada uma medida antecipada que criou o worktree _integracao e o alvo igual ao branch de integração sem autorização, quando a execução devolve o erro, então o worktree foi removido ou o erro diz o caminho e o comando de remoção {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    },
    {
      "id": "AC4",
      "text": "Dado um agente de releitura sem resposta, quando a releitura roda, então o workflow trata a falta de resposta sem travar {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Que condição faz a releitura parar sem repetir?",
      "decision": "Além da recusa do line com o nonce pedido, a releitura para quando checkCapture(raw, { nonce: nonceOf(i) }).ok, sem passar o cmdDigest, é verdadeiro: a linha é literal, tem o digest conferido e traz o nonce pedido, e mesmo assim capturedMeasure a recusou. Isso cobre o cmdDigest diferente do AC1 e o exit não inteiro. Linha com digest errado, com outro nonce, vazia ou ausente continua repetindo até cinco vezes.",
      "basis": "capture.mjs line relê sempre a mesma linha gravada daquele nonce (scripts/capture.mjs:8-11), então uma recusa causada pelos bytes de uma linha literal se repete. A issue #35 cita cmdDigest e exit. checkCapture já está embutido no workflow, e o rascunho mediu poucos caracteres.",
      "alternative": "Parar só quando o digest confere e o cmdDigest difere, com uma comparação própria do cmdDigest: mais código, e o exit não inteiro continuaria gastando cinco tentativas.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Remover o worktree órfão no workflow ou informar o caminho e o comando de remoção (questão em aberto da estratégia)?",
      "decision": "Informar. O erro de alvo igual ao integrationBranch sem allowIntegrationBranch acrescenta, quando EARLY_ON é verdadeiro, o caminho ${WT}/_integracao e o comando de remoção. O workflow não remove nada.",
      "basis": "O workflow não roda git sozinho: remover exigiria uma chamada de agente nova, o que muda as chamadas contadas (DEC-005, E66), e uma regra de remoção ao lado do prompt antecipado, que proíbe remover worktree. O risco do card pede para não afrouxar esse prompt. A resposta skipped não diz se foi a execução que criou o worktree, então remover arriscaria apagar um _integracao anterior com merge interrompido. Desligar a medida antecipada nesse caso foi excluído pela estratégia (não objetivos) e pela DEC-011.",
      "alternative": "Remover o worktree por uma chamada de limpeza antes de devolver o erro.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Qual comando e em que condição a frase do worktree aparece?",
      "decision": "Comando git -C \"<repo>\" worktree remove \"<WT>/_integracao\", sem --force, numa frase condicional que não afirma que foi esta execução que deixou o worktree (if <WT>/_integracao exists, the early measure may have left it; to remove it: <comando>), só quando EARLY_ON é verdadeiro. Sem medida antecipada, o erro fica igual ao de hoje.",
      "basis": "Sem --force, o próprio git recusa um worktree sujo e protege um merge interrompido de outra execução. A frase é condicional porque, com o integrationBranch aberto no checkout da pessoa, nada é criado (passo 2, roadmap-release.js:1883). Manter o texto igual sem medida antecipada preserva a cópia agy (roadmap-release-agy.py:74) e a regra de roadmap-release-agy.test.mjs:334.",
      "alternative": "git worktree remove --force, como na limpeza dos worktrees de entregável (roadmap-release.js:2456).",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Como a releitura trata um agente que não devolve resposta?",
      "decision": "Como tentativa falha: repete dentro do limite de cinco, com a escada atual, e o motivo termina em '; reread: no capture line'. Só um teste é acrescentado; o código atual já faz isso (roadmap-release.js:1854).",
      "basis": "A falta de resposta é falha do agente, não da linha gravada, então outra tentativa pode dar certo, como no AC2. O código já trata out nulo sem exceção, e o REQ-013 pede o teste.",
      "alternative": "Parar na primeira resposta nula, tratando-a como recusa determinística.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Qual o teto de tamanho que as tarefas do E59 podem usar no roadmap-release.js?",
      "decision": "Acréscimo de no máximo 450 caracteres LF sobre os 278.303 medidos em ab55d43: o arquivo fica em até 278.753 depois do E59. Passar de 540 (teto + 20%, arquivo acima de 278.843) volta ao delegado. Se não couber, enxuga-se a redação; o teto não sobe por ajuste de texto.",
      "basis": "A DEC-006 e a DEC-015 pedem o teto na spec, aprovado pelo delegado opus na revisão da spec. Meu rascunho das três mudanças mediu +247, e a margem de cerca de 200 cobre as correções de revisão. Com 450, ficam ao menos 5.747 caracteres até 284.500 para o que vier depois do E59 nesse arquivo (o E67).",
      "alternative": "Teto de 300, perto do rascunho, que deixaria pouca margem para correções de revisão na frase do erro.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "Como registrar a paridade agy exigida pelo REQ-041?",
      "decision": "Registrar no fecho do E59 que não há equivalente no agy e nada a portar: o agy mede os gates por subprocesso, sem cópia de linha por agente, sem releitura e sem medida antecipada. O texto base do erro, copiado em roadmap-release-agy.py:74, não muda.",
      "basis": "Leitura de roadmap-release-agy.py: measure_defs e read_tests_gate (:666-700) rodam os gates por run_shell, e o arquivo não tem preflight-early nem capture.mjs line. rereadMeasure fica fora do bloco pure (:52-1607), então o agy não o carrega.",
      "alternative": "Registrar como pendente com uma issue, o que abriria trabalho sem objeto.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R7",
      "question": "A documentação do operador muda junto?",
      "decision": "Sim, uma frase em operator.md:102 sobre quando a releitura para e uma em operator.md:106 sobre o caminho e o comando de remoção do _integracao no erro do alvo igual ao integrationBranch.",
      "basis": "operator.md:102 não diz quando a releitura para; sem a frase nova, o leitor não sabe que uma linha literal recusada encerra as tentativas. operator.md:106 descreve a medida antecipada sem o caso do worktree deixado. Sem a atualização, a referência contradiz o comportamento entregue.",
      "alternative": "Não tocar a documentação e deixar a mudança só no código e nos testes.",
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
      "input": "Linha relida literal, com o nonce pedido e o cmdDigest certo, mas exit não inteiro.",
      "expected": "A releitura para na primeira tentativa (R1), e o motivo é 'the capture exit is not an integer' depois de '; reread: '."
    },
    {
      "id": "C2",
      "input": "Linha relida com o digest certo, mas de outro nonce.",
      "expected": "Conta como erro de cópia e repete até cinco vezes, como hoje; num gate do branch, segue para a medida -retry."
    },
    {
      "id": "C3",
      "input": "Primeira releitura com o digest trocado e segunda com a linha certa.",
      "expected": "O gate é aceito na segunda chamada, sem preflight:baseline-invalid."
    },
    {
      "id": "C4",
      "input": "Alvo igual ao integrationBranch sem allowIntegrationBranch, sem args.repo (medida antecipada desligada).",
      "expected": "O erro fica igual ao de hoje, sem a frase do worktree."
    },
    {
      "id": "C5",
      "input": "Alvo igual ao integrationBranch com o branch aberto no checkout da pessoa: a medida antecipada responde skipped=true e não cria _integracao.",
      "expected": "O erro traz a frase condicional ('if ... exists, the early measure may have left it'); o workflow não remove nem cria nada."
    }
  ]
}
```
