# Spec E148 -- Texto dos agentes sem as armadilhas que geram erro

**Roadmap:** docs/plans/roadmap-pos-2-15-2

## Intenção

Os agentes do productivity-tools erram de forma repetida por causa do próprio texto que recebem: a regra de entrada padrão manda anexar `< /dev/null` a todo comando, o que anula heredoc e pipe (achado 2.3 de `docs/plans/2026-12-07-plano-correcoes-falhas-de-sessao.md`, A1); os autores leem `release.config.json` sem saber que ele mora na pasta do roadmap (A2); o prompt do plano pede `testRef`, que o plan-tool não aceita (A3); os tipos aceitos e os limites numéricos só existem no código (A4); o caminho do exemplo de formato é ambíguo (A6); implementador e revisores tentam `sleep`, Monitor ou TaskStop quando um comando demora (A7). Esta entrega corrige só o texto (agentes e um trecho do `release-specplan.js`) e fixa cada frase num teste de contrato. A regra de stdin continua (DEC-001); muda só a forma.

## Escopo

Dentro:

- Os 9 arquivos de `plugins/productivity-tools/agents/` que têm Bash (frase de stdin); `spec-author.md` e `plan-author.md` (caminho do `release.config.json`, tipos, limites, caminho do exemplo, ato reservado sem critério humano no card); `implementer.md`, `task-reviewer.md` e `final-reviewer.md` (timeout); `script-runner.md:20` (forma do agrupamento).
- `plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js`: tirar "(plus testRef)" das regras do plano e acrescentar a frase do ato reservado sem critério humano nas regras da spec.
- Testes: `plugins/productivity-tools/scripts/agent-contracts.test.mjs` e `plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs`.

Fora:

- Remover a regra de stdin (DEC-001; decisão 4d do plano de correções).
- `coordinator.js`, qualquer teto de tamanho (`size.test.mjs:27` continua com 120000 para o `release-specplan.js`), `tools/measure/arms/*` (nenhum prompt de revisão ou de correção muda) e a cópia congelada `tools/measure/fixtures/workflow-com-single/roadmap-release.js`, que guarda "(plus testRef)" de propósito como fixture de medição.
- A linha 595 do `release-specplan.js` (projeção das linhas de evidência com `testRef: null`) e a linha 538 (comentário): continuam, por isso a contagem vai de 3 para 2.
- A pasta do roadmap: a branch de entrega não a edita.
- O seguimento do item 4 dos critérios do plano de correções (contar heredoc com redirecionamento nas transcrições) já é pendência do roadmap; não é critério desta entrega.

O que não fazer:

- Não reescrever frases já fixadas por testes de contrato: E46 (`agent-contracts.test.mjs:94-104`), DEC-052 (`:114-124`), E144 (`:201-204` e `prompts.test.mjs:677-679`) e as linhas de `workflowAgent` (`:320-336`). O texto novo entra como frase acrescentada, mantendo cada substring fixada.
- Não mudar comportamento de ferramenta (spec-tool, plan-tool, preflight); só texto.

## Desenho

**AC1 (stdin, teste `E148 stdin`).** A frase hoje é idêntica nos 9 agentes: `implementer.md:19`, `task-reviewer.md:39`, `final-reviewer.md:26`, `script-runner.md:24`, `test-integrity.md:25`, `spec-author.md:52`, `plan-author.md:57`, `workflow-step.md:21` e `workflow-reviewer.md:21` (todos em `plugins/productivity-tools/agents/`). Em cada um, o trecho "(append `< /dev/null`, or wrap a compound command as `{ ...; } < /dev/null`)" vira "(append `< /dev/null`; wrap a compound command, or one with a heredoc or a pipe, as `{ ...; } < /dev/null`; never append the redirect after a heredoc or to a pipeline)", texto de SRC-01 A1; o resto da frase não muda. A constante `STDIN_RULE` de `agent-contracts.test.mjs:273` passa a ter a forma nova, de modo que o laço de `:275-288`, `:33` e `:334` continua exigindo uma ocorrência por agente com Bash. O teste novo `E148 stdin` percorre os agentes com Bash (mesmo filtro de `:276-278`) e exige a forma nova e a ausência da forma antiga ("or wrap a compound command as"). `script-runner.md:20` diz "a compound command is wrapped as `{ <command>; } < /dev/null`"; passa a "a compound command, or one with a heredoc or a pipe, is wrapped as `{ <command>; } < /dev/null`" (R2), e o teste `E148 stdin` fixa isso. `test-integrity.md` e `workflow-step.md:14` só citam "the stdin redirect of the rule below" (fixado em `:285-287`) e não mudam.

**AC2 (config, teste `E148 config`).** `spec-author.md:35` (passo 4) e `plan-author.md:36` (passo 3) citam `release.config.json` sem lugar. Depois de "or take them from the brief." entra, nos dois, a frase: "`release.config.json` is the one of the roadmap folder (never the repository root); without it, the gate names are the `ID` column of the `roadmap:gates` table of the strategy." A pasta certa vem do preflight, que lê o arquivo em `join(dir, 'release.config.json')` (`plugins/productivity-tools/skills/roadmap-release/scripts/preflight.mjs:1061`), e a coluna `ID` é a da tabela `roadmap:gates` das estratégias (por exemplo `docs/plans/2026-12-07-roadmap-pos-2-15-2.md:453-456`). As substrings do E46 continuam intactas. O teste `E148 config` exige a frase nos dois autores.

**AC3 (limits, teste `E148 limits`).** Tipos e limites conferidos item por item no código:
- `needsPerson.kind`: data, credential, acceptance, decision (`plugins/productivity-tools/scripts/spec-tool.mjs:17`, erro em `:101`) -> spec-author.
- `{verify: ...}`: test, smoke, integration, human, blocked (`plugins/productivity-tools/lib/roadmap-format.mjs:261`) -> spec-author.
- `edgeCases`: no máximo 5 (`spec-tool.mjs:113`) -> spec-author.
- arquivos distintos por tarefa: no máximo 4 (`plugins/productivity-tools/scripts/plan-tool.mjs:468`) -> plan-author.
- `covers` e `checks` por tarefa: no máximo 5 cada (`plan-tool.mjs:19-20`, aviso em `:471-473`) -> plan-author.
- chaves de `files`: create, modify, test (`plan-tool.mjs:21`) -> plan-author.
- `kind` da evidência (test, smoke, integration, human, blocked, `plan-tool.mjs:24`): já está em `plan-author.md:54`, não muda.

Em `spec-author.md` entra no passo 5 a frase: "needsPerson `kind` is data, credential, acceptance or decision; the `{verify: ...}` kind is test, smoke, integration, human or blocked; at most 5 `edgeCases`." Em `plan-author.md`, no passo 3, depois da lista de campos da tarefa: "A task has at most 4 distinct files, 5 `covers` and 5 `checks` (`check` warns above that: split the task); the keys of `files` are create, modify and test." Caminho do exemplo (A6): em `spec-author.md:49` "the format example `fixtures/spec-tool/spec.md` beside `specTool`" vira "the format example `scripts/fixtures/spec-tool/spec.md` (the `fixtures` folder beside `specTool`)"; em `plan-author.md:54` o mesmo para `scripts/fixtures/plan-tool/plan.md` (beside `planTool`) e `scripts/fixtures/spec-tool/spec.md`. O caminho é relativo à pasta do plugin, que a mesma frase define, e os arquivos existem em `plugins/productivity-tools/scripts/fixtures/`. A frase de DEC-052 fixada em `:118` termina em "except the format example" e continua casando. O teste `E148 limits` exige as frases de tipo e limite e o caminho novo nos dois autores, e a ausência de "the format example `fixtures/" (forma antiga).

**AC4 (timeout, teste `E148 timeout`).** Em `implementer.md` (seção `## Working directory`, logo depois da frase de stdin em `:19`), `task-reviewer.md` (seção `## Rules for every mode`, depois de `:39`) e `final-reviewer.md` (seção `## Rules for every mode`, depois de `:26`) entra a linha: "- A long command (a suite): set the Bash `timeout` to 600000 in the first call; never `sleep`, never `run_in_background`; there is no Monitor nor TaskStop." É a forma que já funciona no `script-runner.md` (fixada em `:226`). O teste `E148 timeout` exige a linha uma vez em cada um dos três.

**AC5 (contratos e independência continuam verdes).** As frases fixadas pelos testes existentes ficam como substrings; só a constante `STDIN_RULE` muda, junto com o texto dos agentes. `plugins/productivity-tools/scripts/independence.test.mjs` lê `plan-author.md` e `spec-author.md` (`:42-89`, `:285`) e não fixa nenhum trecho alterado. `plugins/productivity-tools/scripts/spec-tool.test.mjs:580-620` também lê `spec-author.md` (palavras do contrato de chamada); fica na verificação do plano como regressão, sem ser critério.

**AC6 (lint).** Só o corpo dos agentes muda; nenhum frontmatter, descrição ou chave nova. O lint (`plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs`) avisa acima de 500 linhas ou de 1.536 caracteres de descrição; os agentes ficam muito abaixo.

**AC7 (testRef 3 -> 2).** Hoje três linhas de `release-specplan.js` citam `testRef`: `:538` (comentário), `:595` (projeção) e `:976` (regras do plano; SRC-01 cita `:970`, número de antes do E144 e do E145). Em `:976` sai " (plus testRef)"; as outras duas ficam. `prompts.test.mjs` ganha o teste `E148: the plan-author prompt has no testRef` sobre o texto do prompt do plano. A mesma edição acrescenta, em `:824`, depois da frase do E144 (que continua inteira): "When the card has no human criterion for that act, add none: the criteria stay the card's, and the needsPerson item (blocking false) stands alone." (R1). O arquivo vai de 78.775 para cerca de 78.900 caracteres LF, abaixo do teto de 120.000 (`size.test.mjs:27`); o limite de 78.000 do AC5 do E144 já não valia depois do E145 (DEC-011, pendente).

**Ato reservado sem critério humano no card (nota da revisão do E144).** `spec-author.md:35` e `release-specplan.js:824` dizem que o ato reservado vai em `needsPerson` "with a human criterion", e o passo 5 de `spec-author.md` exige, no modo unattended, que os critérios sejam os do card. Quando o card não tem critério humano para o ato, a spec não cria um: o item `needsPerson` (kind `acceptance`, `blocking: false`) fica sozinho, e o critério humano só existe quando o card já o traz. A frase entra nos dois lugares e é fixada no teste `E148 config` de `agent-contracts.test.mjs` (spec-author) e num teste de `prompts.test.mjs` (prompt da spec).

## Deixado para o plano

- A ordem das tarefas (o teste de contrato primeiro, vermelho, depois o texto) e a divisão em no máximo 4 arquivos por tarefa: os 9 agentes passam de 4 arquivos, então a frase de stdin se divide em mais de uma tarefa, ou uma tarefa declara a mudança mecânica com a mesma frase.
- O comando de conferência do tamanho LF do `release-specplan.js` antes e depois, para a mensagem de commit.
- Rodar `spec-tool.test.mjs` e `prompts.test.mjs` inteiros como regressão, sem a suíte completa (porta 48731).

```json data
{
  "schema": "spec/1",
  "id": "E148",
  "title": "Texto dos agentes sem as armadilhas que geram erro",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dados os agentes com Bash, quando o teste de contrato roda, então a regra de entrada padrão manda agrupar heredoc e pipe e não anexar o redirecionamento depois deles (teste nomeado E148 stdin). {verify: test; evidence: grep -c 'E148 stdin' plugins/productivity-tools/scripts/agent-contracts.test.mjs && node --test --test-name-pattern 'E148 stdin' plugins/productivity-tools/scripts/agent-contracts.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dados os agentes autores, quando o teste de contrato roda, então citam o release.config.json da pasta do roadmap e o que fazer sem ele (teste nomeado E148 config). {verify: test; evidence: grep -c 'E148 config' plugins/productivity-tools/scripts/agent-contracts.test.mjs && node --test --test-name-pattern 'E148 config' plugins/productivity-tools/scripts/agent-contracts.test.mjs}"
    },
    {
      "id": "AC3",
      "text": "Dados os agentes autores, quando o teste de contrato roda, então trazem os tipos aceitos, os limites numéricos e o caminho do exemplo de formato (teste nomeado E148 limits). {verify: test; evidence: grep -c 'E148 limits' plugins/productivity-tools/scripts/agent-contracts.test.mjs && node --test --test-name-pattern 'E148 limits' plugins/productivity-tools/scripts/agent-contracts.test.mjs}"
    },
    {
      "id": "AC4",
      "text": "Dados o implementador e os revisores, quando o teste de contrato roda, então mandam usar o timeout do Bash em vez de sleep ou segundo plano (teste nomeado E148 timeout). {verify: test; evidence: grep -c 'E148 timeout' plugins/productivity-tools/scripts/agent-contracts.test.mjs && node --test --test-name-pattern 'E148 timeout' plugins/productivity-tools/scripts/agent-contracts.test.mjs}"
    },
    {
      "id": "AC5",
      "text": "Dados os contratos que já existem, quando os testes de contrato e de independência rodam, então continuam verdes. {verify: test; evidence: node --test plugins/productivity-tools/scripts/agent-contracts.test.mjs plugins/productivity-tools/scripts/independence.test.mjs}"
    },
    {
      "id": "AC6",
      "text": "Dado o plugin alterado, quando o lint roda, então passa. {verify: test; evidence: node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools}"
    },
    {
      "id": "AC7",
      "text": "Dado o prompt do plano, quando se contam as linhas do release-specplan.js que citam testRef, então são 2 das 3 de hoje (SRC-01). {verify: test; evidence: node -e \"const n=require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js','utf8').split(String.fromCharCode(10)).filter(l=>l.includes('testRef')).length;console.log(n);process.exit(n===2?0:1)\"}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "O que o autor faz com um ato reservado ao dono quando o card não traz critério humano para ele, se o modo unattended exige os critérios do card?",
      "decision": "Não cria critério: os critérios ficam os do card e o item needsPerson (kind acceptance, blocking false) fica sozinho. A frase entra depois da frase do E144 em spec-author.md (passo 4) e em release-specplan.js:824, sem mudar a frase fixada.",
      "basis": "O passo 5 de spec-author.md exige critérios iguais aos do card no modo unattended; as regras do plano em release-specplan.js:978 já tratam merge e push como atos do dono que um critério humano só cobre quando existe. A frase do E144 está fixada em agent-contracts.test.mjs:201-204 e prompts.test.mjs:677-679.",
      "alternative": "Acrescentar ao spec um critério humano que o card não tem.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "script-runner.md:20 cita o agrupamento só para comando composto; muda junto com a regra de stdin?",
      "decision": "Sim: passa a 'a compound command, or one with a heredoc or a pipe, is wrapped as `{ <command>; } < /dev/null`', fixado no teste E148 stdin; test-integrity.md e workflow-step.md não mudam, porque só citam 'the stdin redirect of the rule below'.",
      "basis": "SRC-01 E148 manda ajustar script-runner.md:20, test-integrity.md:21 e workflow-step.md:14 apenas se citarem a forma antiga; só o script-runner a cita.",
      "alternative": "Deixar script-runner.md:20 como está e confiar só na regra geral.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Como acrescentar o caminho do release.config.json sem quebrar as frases fixadas pelo E46?",
      "decision": "Uma frase nova depois de 'or take them from the brief.' nos dois autores; as substrings fixadas em agent-contracts.test.mjs:97-102 ficam intactas.",
      "basis": "Reescrever a frase do E46 exigiria mudar um teste existente sem ganho; a frase separada diz o mesmo.",
      "alternative": "Reescrever a frase do E46 com o caminho embutido e atualizar o teste E46.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Quais tipos e limites entram no texto de cada autor?",
      "decision": "spec-author: kind de needsPerson, kind do {verify} e até 5 edgeCases; plan-author: até 4 arquivos distintos, 5 covers e 5 checks por tarefa e as chaves de files. O kind da evidência já está em plan-author.md:54 e não se repete.",
      "basis": "Cada autor recebe só o que a ferramenta dele confere: spec-tool.mjs:17, :113 e roadmap-format.mjs:261 para a spec; plan-tool.mjs:19-21 e :468 para o plano (SRC-01 A4).",
      "alternative": "A mesma frase com todos os tipos e limites nos dois autores.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Onde entra a linha do timeout no implementer e nos revisores?",
      "decision": "Logo depois da frase de stdin: em implementer.md na seção Working directory, nos revisores na seção Rules for every mode.",
      "basis": "São as listas de regras de Bash que cada agente já lê para todo comando; a forma vem do script-runner, em que a frase funcionou (SRC-01 A7).",
      "alternative": "Uma seção nova 'Long commands' em cada agente.",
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
      "input": "Um agente com Bash que ainda traz a forma antiga '(append `< /dev/null`, or wrap a compound command as'.",
      "expected": "O teste E148 stdin falha nomeando o arquivo."
    },
    {
      "id": "C2",
      "input": "Um agente com Bash novo em plugins/productivity-tools/agents/ sem a regra de stdin.",
      "expected": "O laço por agentes com Bash (agent-contracts.test.mjs:275-288) e o teste E148 stdin falham nomeando o arquivo."
    }
  ],
  "removedTests": []
}
```
