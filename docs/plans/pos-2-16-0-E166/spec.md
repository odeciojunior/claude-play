# Spec E166 -- O autor do plano sabe o que a revisão prévia vai exigir

## Intenção

A revisão prévia de um passo externo (o `preLaunchPrompt` do coordenador, `plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js:1528`) exige que o brief "lists the checks that prove the result". O `plan-author` não diz isso hoje (`plugins/productivity-tools/agents/plan-author.md:49` fala só de `external: true`, `externalDedupe` e `testFirst.exempt`). As duas paradas por defeito de brief registradas na fonte (SRC-01, seção E166 de `docs/plans/2026-12-10-plano-melhorias-coordenador.md`) vieram disso: uma verificação que era só ensaio, e um efeito futuro ou de terceiro posto como tarefa externa. Esta entrega dá ao autor do plano essa informação numa frase, com um teste de contrato que a fixa (REQ-012).

## Escopo

Dentro:

- Uma frase nova na seção `## Fixed rules` de `plugins/productivity-tools/agents/plan-author.md`, logo depois do item da linha 49.
- Um teste novo em `plugins/productivity-tools/scripts/agent-contracts.test.mjs` chamado `E166: plan-author says an external task proves its effect after it is done`, que confere a frase literal.

Fora:

- O `preLaunchPrompt` do coordenador e qualquer arquivo de `plugins/productivity-tools/skills/plan-coordinator/` (E165 trata do coordenador).
- O `spec-author` (a fonte só pede a frase no autor do plano).
- O `plan-tool.mjs`: nenhuma regra nova de `check` para tarefas externas.
- Versões do plugin, a pasta do roadmap e o arquivo de estratégia.

O que não fazer:

- Não reescrever nem mover o item existente da linha 49: os testes de contrato atuais conferem textos vizinhos por `includes` literal (por exemplo `plugins/productivity-tools/scripts/agent-contracts.test.mjs:157-189`), e a frase nova entra como item próprio.
- Não usar regex frouxa no teste: o padrão do arquivo é `section(...).includes('<frase inteira>')`.

## Design

**Critério AC1 (frase e teste de contrato).** Em `plugins/productivity-tools/agents/plan-author.md`, depois do item da linha 49 (o que começa por "An external effect is marked on the task") e antes do item da linha 50, entra um item novo, em inglês como o resto do agente:

```text
- An external task lists in its `checks` at least one command that reads the effect after it is done (a dry-run or a rehearsal does not count). An effect that happens later or that a third party performs is not an external task: it goes in `needsPerson`.
```

A frase cobre as duas metades do REQ-012: a prova depois de feito (ensaio não conta) e o efeito futuro ou de terceiro em `needsPerson`. Ela é informação nova para o autor, não reforço de regra existente (SRC-01). Em `plugins/productivity-tools/scripts/agent-contracts.test.mjs`, um `test('E166: plan-author says an external task proves its effect after it is done', ...)` usa o auxiliar `section` (`plugins/productivity-tools/scripts/agent-contracts.test.mjs:138-145`) com `section('plan-author.md', '## Fixed rules')` e confere por `includes` a frase inteira, como fazem os testes E91, E76 e E87 (`plugins/productivity-tools/scripts/agent-contracts.test.mjs:157-189`). O auxiliar `read` (`plugins/productivity-tools/scripts/agent-contracts.test.mjs:8`) já normaliza CRLF, então o teste vale no Windows. O nome do teste contém `E166`, e o comando do critério (`grep -c 'E166'` seguido de `node --test --test-name-pattern 'E166'`) sai 0 só com ele presente e verde. Ordem de trabalho: o teste primeiro (vermelho, a frase não existe), depois a frase (verde).

Os outros testes que leem `plan-author.md` (`plugins/productivity-tools/scripts/independence.test.mjs:42-61` e `plugins/productivity-tools/skills/plan-writer/adoption-text.test.mjs:9-58`) conferem frontmatter, a proibição de perguntar e commitar, o contrato de chamada e os passos 4 e 7 do processo; nenhum deles depende da seção `## Fixed rules` nem da contagem de itens dela, então seguem verdes. O plano deve listá-los na tarefa como suítes a rodar.

**Critério AC2 (lint sem WARN nem FAIL).** O `lint-plugin.mjs` (`plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs:374-393`) avisa por descrição longa e por arquivos com mais de 500 linhas; `plan-author.md` tem 57 linhas e a descrição do frontmatter não muda. A linha de base medida nesta base é `Result: 61 OK, 0 WARN, 0 FAIL`. A entrega não toca frontmatter, manifesto nem versão, então o lint continua com 0 WARN e 0 FAIL.

**Portões.** Não há `release.config.json` neste roadmap; o portão de testes é G1 (tabela `roadmap:gates` da estratégia). A entrega não remove testes, então `removedTests` fica fora do bloco.

## Deixado para o plano

- Uma ou duas tarefas (teste vermelho e frase, ou as duas juntas com `testFirst: true`), com os checks dos dois critérios e das suítes `independence.test.mjs` e `adoption-text.test.mjs`.
- A posição exata da linha depois da edição, para citar no relatório.

```json data
{
  "schema": "spec/1",
  "id": "E166",
  "title": "O autor do plano sabe o que a revisão prévia vai exigir",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dado o plan-author, quando o teste de contrato roda, então diz que a tarefa externa lista um comando que lê o efeito depois de feito e que efeito futuro ou de terceiro vai em needsPerson. {verify: test; evidence: grep -c 'E166' plugins/productivity-tools/scripts/agent-contracts.test.mjs && node --test --test-name-pattern 'E166' plugins/productivity-tools/scripts/agent-contracts.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dado o plugin alterado, quando o lint roda, então sai com 0 WARN e 0 FAIL (regressão, verde hoje). {verify: test; evidence: node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools | grep ' 0 WARN, 0 FAIL'}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Onde entra a frase no plan-author: dentro do item da linha 49 ou como item próprio?",
      "decision": "Como item próprio da seção Fixed rules, logo depois do item da linha 49.",
      "basis": "Os testes de contrato conferem os itens vizinhos por includes literal; um item novo não altera nenhum texto já fixado, e a fonte pede uma frase, não uma reescrita.",
      "alternative": "Acrescentar a frase ao fim do item da linha 49.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Como o teste E166 confere a frase?",
      "decision": "Por includes da frase inteira dentro de section('plan-author.md', '## Fixed rules'), no padrão dos testes E76, E87 e E91.",
      "basis": "É o padrão do arquivo de contratos e prende o texto exato, de modo que uma reescrita que perca uma das metades do REQ-012 quebra o teste.",
      "alternative": "Regex por palavras-chave (checks, after, needsPerson).",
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
      "input": "plan-author.md com fim de linha CRLF no Windows (core.autocrlf).",
      "expected": "O teste E166 passa, porque o auxiliar read normaliza CRLF para LF antes do includes."
    },
    {
      "id": "C2",
      "input": "A frase colocada fora da seção Fixed rules (por exemplo no Process).",
      "expected": "O teste E166 falha, porque confere só o trecho a partir de '## Fixed rules'."
    }
  ]
}
```
