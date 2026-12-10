# Spec E145 -- A correção do plano não muda a spec

## Intenção

Na etapa de plano do `roadmap-release`, o agente `plan-fix` corrige o plano a partir da revisão e faz o commit. Hoje nada o impede de editar e commitar também a spec, e depois dele só o plano é recarregado. Por isso `out.rulings`, `needsPerson` e a revisão da spec continuam os de antes. No E132 o R2 foi invertido dentro da etapa de plano e a DEC-017 foi gravada com o texto antigo (SRC-01, W2). Esta entrega faz o workflow medir o blob da spec antes e depois de cada `plan-fix`. Se o blob mudou, a execução para com `decisao`, não grava nenhuma decisão e mostra o comando de restauração (REQ-004). O prompt do `plan-fix` passa a proibir editar a spec, numa linha fora do trecho copiado no braço de medição (DEC-007, REQ-028), sem subir nenhum teto (REQ-027).

## Escopo

Dentro:

- A parada determinística em `plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js` (SP), no callback de correção do laço de revisão do plano.
- Uma linha nova no prompt do `plan-fix` com a proibição.
- Testes nomeados `E145` em `plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs`.

Fora:

- O autor do plano (`planAuthorOnce`, SP:998-1008) e o laço da spec. O card trata só da correção do plano.
- A edição da spec sem commit: o blob em HEAD não muda e esta parada não a vê.
- `roadmap-release.js` (RR), salvo se o plano provar que é indispensável. A leitura abaixo mostra que não é.
- `coordinator.js`, que não muda.

O que não fazer:

- Não editar `tools/measure/arms/plan-fix-atual.md` nem `tools/measure/arms/plan-fix-check-atual.md`. O hash do primeiro está fixado em `tools/measure/checkpoint.test.mjs:311-315`, e a DEC-007 manda deixar o braço e o hash como estão. A frase do SRC-01 que pedia atualizar o braço byte a byte foi substituída por essa decisão.
- Não subir teto de tamanho. Hoje o SP tem 76.951 bytes, contra o teto de 120.000 de `size.test.mjs:27`.
- Não editar a pasta `docs/plans/roadmap-pos-2-15-2/`.
- Não restaurar a spec automaticamente (R2).

## Desenho

**AC1 (parada antes de gravar decisão).**

- **Ponto de entrada.** O laço de revisão do plano chama o callback de correção em SP:1084-1102. Esse callback roda o agente `${E}:plan-fix${k}` (SP:1085-1093) e depois recarrega só o plano (`loadPlan`, SP:1095).
- **Medição.** O blob vem de `loadSpec()` (SP:864). Esse carregador roda `spec-tool load` por `capture.mjs` com linha assinada (`loadVia`, SP:832-850), e o `blob` que ele devolve é `git rev-parse HEAD:<spec>` (`plugins/productivity-tools/scripts/spec-tool.mjs:392-400`). O resultado vem com `blob` e `head` (R1).
- **Antes da primeira correção.** No início do callback, antes de chamar o agente, o código guarda uma referência `{ blob, head }` da spec, medida por `loadSpec()` só nessa primeira vez (R3). O `specLoad` da etapa da spec não serve como referência: em SP:880 ele foi medido antes do commit da spec (SP:886).
- **Depois de cada correção.** Logo depois do `loadPlan` de SP:1095, uma nova `loadSpec()` mede o blob de novo.
  - Se a medição falhar ou o blob vier vazio, o callback marca uma falha `infra` com o motivo e devolve `null`. Uma spec não medida nunca conta como igual (R4).
  - Se o blob for diferente da referência, o callback guarda numa variável (por exemplo `specMoved`, no mesmo molde de `fixDiffs`, SP:1052 e SP:1098) o blob antigo, o novo e o `head` da referência, e devolve `null`.
  - Se o blob for igual, a referência passa a ser esta medição e o fluxo segue como hoje.
- **Depois do laço.** Antes de `if (fixDiffs)` (SP:1105), o código confere `specMoved`. Se estiver marcado:
  - zera `out.rulings` e `out.decisions` (atribuídos em SP:953-954);
  - grava em `out.doNow` o comando de restauração, no formato de SP:1106: `git -C "<wt>" checkout <head da referência> -- <spec>`, depois `git -C "<wt>" commit -m "<E>: spec restore"`, com `-m "<TRAILER>"` quando houver trailer, `-- <spec>`;
  - devolve `fail('decisao', 'the plan fix changed the spec <spec> (blob <antigo> -> <novo>) ...')`, com o mesmo comando no texto.
- **Por que nenhuma decisão é gravada.**
  - O pai copia `sp.rulings` para `out.rulings` só quando há valor (`roadmap-release.js:2349`) e para em `sp.failKind` na linha seguinte (`roadmap-release.js:2350`). Assim, o registro `executando` com rulings (`roadmap-release.js:2371`) nunca roda.
  - O registro `bloqueado` do agendador passa `rulings: r.rulings` (`roadmap-release.js:2884`), que fica vazio. O `op('decision', ...)` de `roadmap-release.js:2882` mostra `r.doNow` ao dono.
  - Por isso RR não muda. O `failKind` `decisao` é aceito no contrato do filho (SP:782, SP:943).
- **Teste que falha primeiro.** `E145: a plan fix that changes the spec blob stops before any ruling is recorded`, em `flow.test.mjs`.
  - Montagem: no mesmo molde de `e77Run` (`flow.test.mjs:5230-5244`), com uma spec que tem um ruling (`specWith({ rulings: [ruling({})] })`, como em `flow.test.mjs:3614`).
  - Stubs: o stub de `E1:spec-load<k>` devolve um blob diferente depois de `E1:plan-fix1`.
  - Asserções: `failKind` é `decisao`; o erro ou o `doNow` contém `checkout <head> -- docs/plans/x-E1/spec.md`; não roda nenhuma tarefa; nenhuma chamada traz `add-decision`.
- **Testes irmãos, com o mesmo prefixo.**
  - Uma correção que não muda o blob segue, como em `flow.test.mjs:5285-5291`.
  - Uma spec não medida depois da correção para com `infra`.
- **Comando do critério.** O `grep -c 'E145'` do critério exige o id no arquivo de teste.

**AC2 (proibição no prompt, braço intacto).**

- **A linha.** Entra no prompt do `plan-fix`, entre a linha `Return planPath, ...` (SP:1090) e a linha `The plan ends with a json data block ...` (SP:1091): `Never edit the spec ${spec.specPath}: if a finding needs a spec change, leave the spec as it is and say so in your answer; the workflow stops the run when the spec blob changes.`
- **Por que o braço continua casando.**
  - `armMatches` (`tools/measure/run-batch.mjs:881-895`) procura em ordem os pedaços do braço separados pelos marcadores `{{...}}`.
  - Os pedaços de `plan-fix-atual.md` terminam em `... external and externalDedupe).`, e o fragmento `plan-fix-check-atual.md` é só a linha de SP:1091.
  - Uma linha nova entre os dois não corta nenhum pedaço. Assim, `E17: arms match the workflow at HEAD` (`checkpoint.test.mjs:204-209`), `E26 A2: spec arms and the plan-fix check fragment match the workflow at HEAD` (`checkpoint.test.mjs:295-309`) e o hash fixado (`checkpoint.test.mjs:311-315`) continuam verdes sem mudar nenhum braço.
- **Textos fixados que não mudam.** `review.test.mjs:159` (`/Fix the plan[\s\S]*?ONLY the criterion id/`) e `flow.test.mjs:5409` (a primeira linha do prompt).
- **Teste do prompt.** Um teste `E145` em `flow.test.mjs` confere que o prompt de `E1:plan-fix1` contém `Never edit the spec docs/plans/x-E1/spec.md`.

## Deixado para o plano

- O nome exato das variáveis, a forma do texto de `fail` e se a medição vira uma função pequena dentro de `stage()`.
- O efeito das chamadas novas de `spec-load` nos testes de fluxo que contam rótulos ou conferem ordem, por exemplo `flow.test.mjs:5417-5418` e `flow.test.mjs:4857-4858`. Os stubs atuais devolvem o mesmo blob da spec, então a parada não dispara. A ordem dos rótulos, porém, pode mudar.
- O `loadVia` deriva a fase do prefixo do rótulo (SP:833). Uma `spec-load` dentro da etapa de plano aparece na fase `Spec`, e o plano decide se isso importa.
- Medir o SP antes e depois em bytes LF e escrever os dois valores no commit, como pede SRC-01.

```json data
{
  "schema": "spec/1",
  "id": "E145",
  "title": "A correção do plano não muda a spec",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dado um plan-fix que altera o blob da spec, quando o workflow o confere, então para antes de gravar qualquer decisão e mostra o comando de restauração. {verify: test; evidence: grep -c 'E145' plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs && node --test --test-name-pattern 'E145' plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dado o prompt do plan-fix com a proibição de editar a spec fora do trecho copiado no braço, quando os braços de medição são conferidos, então o braço plan-fix continua igual e casando com o workflow (DEC-007). {verify: test; evidence: grep -c 'Never edit the spec' plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js && node --test tools/measure/checkpoint.test.mjs}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Como medir o blob da spec antes e depois do plan-fix?",
      "decision": "Com loadSpec(): spec-tool load executado por capture.mjs com linha assinada, cujo blob é git rev-parse HEAD:<spec>.",
      "basis": "Já existe, é assinado e custa só linhas de chamada no SP. O SRC-01 (W1) mostra que um exit ou valor relatado pelo próprio agente não é confiável.",
      "alternative": "Pedir ao agente plan-fix que devolva o blob da spec medido por ele mesmo, ou criar um carregador novo só para git rev-parse.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Quando a spec muda, o workflow restaura a spec sozinho ou só mostra o comando?",
      "decision": "Só mostra o comando de restauração, em doNow e na mensagem de fail('decisao'). A spec mudada fica no branch para o dono decidir.",
      "basis": "O card pede que a execução pare e mostre o comando. A mudança na spec pode ser legítima, e o plano já commitado pode depender dela. Numa nova execução o blob difere do registrado, então a revisão da spec não é reaproveitada (SP:706-709, SP:893).",
      "alternative": "Restaurar automaticamente por um agente haiku, como stopFrozen faz com o plano (SP:985-997).",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Quando medir o blob de referência da spec?",
      "decision": "Só no início da primeira chamada do callback de correção do plano. Depois de cada correção que não mudou o blob, a medição nova vira a referência.",
      "basis": "Uma execução sem plan-fix não paga carga extra. O specLoad da etapa da spec foi medido antes do commit da spec (SP:880, SP:886) e não serve como referência.",
      "alternative": "Medir sempre uma vez antes do laço de revisão do plano.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "O que fazer quando a medição da spec falha ou não traz blob?",
      "decision": "Parar com fail('infra') e o motivo. Uma spec não medida nunca conta como inalterada.",
      "basis": "Contar o que não foi medido como verde é o defeito do W1 no SRC-01. Uma falha infra não grava rulings no pai (roadmap-release.js:2878).",
      "alternative": "Tratar a falta de medição como blob igual e seguir.",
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
      "input": "A primeira rodada do plan-fix não muda a spec e a segunda muda.",
      "expected": "A parada acontece depois da segunda rodada. O comando de restauração usa o head medido depois da primeira."
    },
    {
      "id": "C2",
      "input": "O plan-fix corrige o plano sem tocar a spec.",
      "expected": "O blob é igual e o laço segue como hoje, sem operador nem falha novos."
    },
    {
      "id": "C3",
      "input": "A carga da spec depois do plan-fix falha nas cinco tentativas.",
      "expected": "A execução para com failKind infra e o motivo da carga, sem gravar decisão."
    },
    {
      "id": "C4",
      "input": "A spec traz rulings e o plan-fix muda o blob dela.",
      "expected": "rulings e decisions saem nulos do filho e nenhum add-decision é emitido. O registro bloqueado não leva ruling."
    }
  ],
  "removedTests": []
}
```
