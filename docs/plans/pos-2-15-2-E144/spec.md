# Spec E144 -- Critério impossível na branch vira erro e ato do dono sai de externalEffects

## Intenção

Dois defeitos medidos nas sessões (W5 e W4 da fonte `docs/plans/2026-12-07-plano-correcoes-falhas-de-sessao.md`, seção E144) fazem uma entrega parar ou passar errado:

1. Um critério executável cujo comando lê `state.md`, `log.md` ou `decisions.md` da pasta do roadmap nunca passa na branch da entrega, porque essa branch não edita a pasta (E132 AC2/AC3, E136 AC4). O plan-tool passa a recusar esse plano com o erro `evidence-roadmap-folder` (REQ-002, DEC-002).
2. O prompt da spec manda registrar todo efeito externo em `externalEffects`, e o plan-tool exige uma tarefa externa para cada um. Um ato que o card reserva ao dono (merge no alvo, tag, push, publicação) vira tarefa sem passos e para a execução. A instrução passa a mandar esse ato para `needsPerson` (REQ-003).

Nenhum teto de tamanho sobe (REQ-027, DEC-006) e `coordinator.js` não muda.

## Escopo

Dentro:

- Regra nova `evidence-roadmap-folder` no `check` de `plugins/productivity-tools/scripts/plan-tool.mjs`, com testes em `plugins/productivity-tools/scripts/plan-tool.test.mjs`.
- Uma frase nova nas regras fixas da etapa de spec em `plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js` e no passo 4 de `plugins/productivity-tools/agents/spec-author.md`, com testes em `plugins/productivity-tools/scripts/agent-contracts.test.mjs` e `plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs`.

Fora:

- O checador da pasta (`check-roadmap.mjs`) e qualquer outro arquivo da pasta que não sejam os três de dados: continuam aceitos (DEC-002, que descartou "casar qualquer arquivo da pasta").
- Curingas de shell (`<pasta>/*.md`): só os três nomes literais contam (DEC-002).
- Os comandos de `checks` das tarefas: a regra vale para as linhas de evidência, que são o que o fluxo roda como critério.
- A cópia de medição em `tools/measure/fixtures/workflow-com-single/roadmap-release.js`, que repete o texto antigo: é fixture de medição e não muda.
- O spec-tool: a regra mora no plan-tool, que já conhece a pasta pelo campo `roadmap` do plano (fonte, W5).

O que não fazer:

- Não editar `coordinator.js`, não subir teto em `size.test.mjs`, não tocar a pasta `docs/plans/roadmap-pos-2-15-2/` na branch da entrega.
- Não mudar o texto existente da linha `release-specplan.js:823` nem a regra fixa `spec-author.md:47`: a frase nova é acrescentada, não substitui.
- Não transformar a regra em aviso (DEC-002, decisão 4e da fonte: o aviso não teria evitado o E132 nem o E136).

## Design

**AC1 (recusa com `evidence-roadmap-folder`).** A regra entra no laço das linhas de evidência de `plugins/productivity-tools/scripts/plan-tool.mjs:463-480`, ao lado de `evidence-connector`, e só quando `data.roadmap` é string, com o mesmo cálculo de raiz de `roadmap-edit` (`plan-tool.mjs:448-452`: `normPath(data.roadmap)` sem barras finais, mais `/`; `normPath` em `plan-tool.mjs:54`). Vale para linhas com `command` string e `kind` em `EXECUTABLE_KINDS` (importado em `plan-tool.mjs:11`; os tipos em `plan-tool.mjs:24`), ou seja `test`, `smoke` e `integration`; linhas `human` e `blocked` ficam de fora, como a opção (i) da decisão 4e. O comando é partido em pedaços nos espaços, aspas e operadores de shell (`;`, `|`, `&`, `<`, `>`, parênteses); cada pedaço passa por `normPath` e conta quando é igual a `<raiz><nome>` ou termina em `/<raiz><nome>` ou em `:<raiz><nome>`, com `<nome>` em `state.md`, `log.md` e `decisions.md`. O sufixo cobre caminho absoluto e `./`, e o `:` cobre `git show <ref>:<raiz>log.md`, que também só passa depois do registro no alvo. O erro sai como `err('evidence-roadmap-folder', row.ac, ...)` com mensagem em português que nomeia o arquivo e manda usar evidência num arquivo da entrega ou `kind: human` com item `H<n>`. Como a linha de evidência copia o comando da marca do spec (`evidence-command-differs`, `plan-tool.mjs:502-504`), a correção passa pelo critério do spec; o erro não depende de `--spec`, porque o laço de `plan-tool.mjs:463` roda sem ele. Testes em `plugins/productivity-tools/scripts/plan-tool.test.mjs`, no estilo de `roadmap-edit` (`plan-tool.test.mjs:638-648`, com `check(mutate(...))` e `find`): `E144: plan-tool check rejects an evidence command that reads the roadmap folder` (um `grep -c x docs/plans/roadmap-exemplo/log.md` numa linha `test` dá o erro com `ref` igual ao `ac`), mais os casos de borda C1 a C4 com nome começando em `E144`.

**AC2 (checador aceito).** Teste `E144 checker: running the roadmap folder checker is not refused`, com evidência `node docs/plans/roadmap-exemplo/check-roadmap.mjs docs/plans/roadmap-exemplo` numa linha `test`: nenhum `evidence-roadmap-folder`. Passa porque o pedaço que é só a pasta, e o do script, não terminam em nenhum dos três nomes.

**AC3 (ato reservado vai para needsPerson).** Em `plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js`, logo depois da linha 823 (`- Record every external effect in externalEffects; never perform it.`), dentro do texto `specRules` (`release-specplan.js:819-827`), entra a linha `- An act the card reserves to the person (merge into the integration branch, tag, push, publication) is never an externalEffects entry: it goes in needsPerson with a human criterion.` O texto `specRules` não é fixado por hash em teste nenhum (só `release-specplan.js` o contém). A mesma frase entra no passo 4 de `plugins/productivity-tools/agents/spec-author.md:35`, depois de "List every external effect the card requires in `externalEffects`.". Testes: em `plugins/productivity-tools/scripts/agent-contracts.test.mjs`, `E144: spec-author keeps reserved acts out of externalEffects`, que lê a seção `## Process` como o teste de `agent-contracts.test.mjs:196-199` e exige a frase; em `plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs`, `E144: spec prompt keeps reserved acts out of externalEffects`, que procura a frase em `childText()` (`prompts.test.mjs:16`).

**AC4 (exemplo continua aceito).** O exemplo `plugins/productivity-tools/scripts/fixtures/plan-tool/plan.md` tem `roadmap` `docs/plans/roadmap-exemplo/` (linha 39) e evidências `node --test tests/e1.test.mjs`, `null` e `node --test tests/reload.test.mjs` (linhas 305-321): nenhuma cita a pasta, então o `check` com `--spec` continua saindo 0 sem mudar o exemplo.

**AC5 (teto de 78.000 LF).** `release-specplan.js` mede hoje 76.711 caracteres em LF; a linha nova tem cerca de 180, e o total fica abaixo de 77.000. O teto de `size.test.mjs:27` (120.000) não muda.

**Pergunta aberta da estratégia.** A regra cobre só a pasta do cabeçalho do plano (R1).

## Deixado para o plano

- A ordem das tarefas: testes que falham primeiro (`plan-tool.test.mjs`, `agent-contracts.test.mjs`, `prompts.test.mjs`), depois o código e os dois textos; `plan-tool.mjs` e `release-specplan.js` em tarefas separadas (fonte: o arquivo de SP é serializado com E145, e o de PTL com E147 e E157).
- O nome exato da função auxiliar que parte o comando e o texto final da mensagem de erro.
- O portão de testes é o G1; esta entrega não remove testes.

```json data
{
  "schema": "spec/1",
  "id": "E144",
  "title": "Critério impossível na branch vira erro e ato do dono sai de externalEffects",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dado um plano com evidência executável que lê state.md, log.md ou decisions.md da pasta do roadmap, quando o plan-tool confere, então recusa com evidence-roadmap-folder. {verify: test; evidence: grep -c 'E144' plugins/productivity-tools/scripts/plan-tool.test.mjs && node --test --test-name-pattern 'E144' plugins/productivity-tools/scripts/plan-tool.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dado um plano cuja evidência só roda o checador da pasta, quando o plan-tool confere, então não recusa (teste nomeado E144 checker; DEC-002). {verify: test; evidence: grep -c 'E144 checker' plugins/productivity-tools/scripts/plan-tool.test.mjs && node --test --test-name-pattern 'E144 checker' plugins/productivity-tools/scripts/plan-tool.test.mjs}"
    },
    {
      "id": "AC3",
      "text": "Dado o prompt da spec e o agente spec-author, quando o card reserva um ato à pessoa, então a instrução manda registrá-lo em needsPerson e não em externalEffects. {verify: test; evidence: grep -c 'E144' plugins/productivity-tools/scripts/agent-contracts.test.mjs && grep -c 'E144' plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs && node --test --test-name-pattern 'E144' plugins/productivity-tools/scripts/agent-contracts.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs}"
    },
    {
      "id": "AC4",
      "text": "Dado o exemplo de plano que já existe, quando o plan-tool o confere, então continua aceito. {verify: test; evidence: node plugins/productivity-tools/scripts/plan-tool.mjs check plugins/productivity-tools/scripts/fixtures/plan-tool/plan.md --spec plugins/productivity-tools/scripts/fixtures/spec-tool/spec.md}"
    },
    {
      "id": "AC5",
      "text": "Dado o release-specplan.js alterado, quando se mede o tamanho em LF, então fica em até 78.000 (SRC-01). {verify: test; evidence: node -e \"const s=require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js','utf8').split(String.fromCharCode(13)).join('');console.log(s.length);process.exit(s.length>78000?1:0)\"}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "A regra evidence-roadmap-folder deve cobrir também outras pastas de roadmap além da citada no cabeçalho do plano?",
      "decision": "Não: cobre só a pasta do campo roadmap do plano; sem esse campo (null) a regra não roda, como roadmap-edit.",
      "basis": "A branch da entrega só está proibida de editar a pasta do próprio roadmap (roadmap-edit, plan-tool.mjs:448-452); outra pasta não é escrita pelas etapas de registro desta execução, então ler dela não torna o critério impossível. O plan-tool não sabe quais pastas são de roadmap sem varrer o disco, e casar por nome de arquivo recusaria fixtures legítimas com log.md; DEC-002 pede a regra estreita.",
      "alternative": "Recusar também os três arquivos de qualquer pasta que tenha roadmap.config.json no repositório.",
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
      "input": "Linha de evidência kind human ou blocked cujo texto cita docs/plans/roadmap-exemplo/log.md.",
      "expected": "Nenhum evidence-roadmap-folder: a regra vale só para test, smoke e integration."
    },
    {
      "id": "C2",
      "input": "Linha test que lê docs/plans/roadmap-exemplo-2/log.md, pasta vizinha com prefixo igual.",
      "expected": "Nenhum evidence-roadmap-folder (R1)."
    },
    {
      "id": "C3",
      "input": "Plano com roadmap null e evidência test que lê docs/plans/roadmap-exemplo/state.md.",
      "expected": "Nenhum evidence-roadmap-folder."
    },
    {
      "id": "C4",
      "input": "Linha test com git show main:docs/plans/roadmap-exemplo/decisions.md ou com ./docs/plans/roadmap-exemplo/log.md entre aspas.",
      "expected": "evidence-roadmap-folder nas duas formas."
    }
  ]
}
```
