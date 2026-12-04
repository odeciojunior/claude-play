# Spec E109 -- Modo Agent como caminho rápido, com níveis

## Intenção

Card E109 do roadmap pós-2.10.4 (REQ-007, REQ-061, REQ-062; item N09 do plano de release, `docs/plans/2026-12-03-plano-release-pos-2-10-4.md:157-166`). O modo Agent é o executor em uso (DEC-023), mas hoje cada card passa pela mesma cerimônia e os papéis rodam em agentes genéricos, que começam com 44 a 49 mil tokens contra 14 a 16 mil dos agentes do plugin (plano, seção 1, item 6). O card estende a seção "Agent mode and the integration queue" de `plugins/productivity-tools/skills/roadmap-release/references/operator.md` (DEC-014, D7 do plano) com duas fatias, cada uma entregável sozinha:

1. os níveis Leve, Padrão, Pesado e Publicação, com a regra de classificação e a subida para Pesado em caminho sensível;
2. as regras que valem em todos os níveis (agente do plugin por papel, linha `CAPTURE:`, gates pelo orquestrador, registro pela CLI do tracker) e a esteira opcional de 2 cards.

O E109 depende do E103 (integrado na branch de release) e do E108 (spec aprovada, sem implementação). Esta spec pode ser escrita agora; a integração vem depois do E108, na ordem do painel de `state.md` (E108, E114, E110, depois E109). O texto não depende de código do E108: o leitor de transcrições só entra depois, para medir custo e escapes por nível.

## Escopo

Dentro:

- `plugins/productivity-tools/skills/roadmap-release/references/operator.md`: subseções novas dentro de "## Agent mode and the integration queue" (`operator.md:105-120`), em inglês, como o resto do arquivo.
- `plugins/productivity-tools/scripts/independence.test.mjs`: um teste novo `E109:` que lê só essa seção e falha quando ela cita pacote, plugin, skill ou agente de terceiro.
- A anotação do nível do próprio E109 (Pesado, porque toca `operator.md`) em texto livre no corpo do card em `docs/plans/2026-12-04-roadmap-pos-2-10-4.md`.
- O teste de comportamento do texto pedido por `.claude/rules/skills.md` (critério 2), com saída fora do repositório.

Fora:

- Qualquer `.js` de workflow, lib embutida, `agents/*.md` ou `SKILL.md` (DEC-020: nada no `.js` antes do E119; agentes novos, como um revisor de plano ou o agente de decisões do I5/E107, são de outro card).
- `roadmap-format.mjs` e o checker do roadmap (definição de pronto do card): o nível é texto livre.
- Subir a versão do plugin (DEC-042, `.claude/rules/roadmap-checker.md`: só na publicação).
- Mudar o esforço do revisor no nível Leve abaixo do padrão do Workflow, ou adotar o N19 (DEC-018 e pendência do dono em `state.md`): ver H1.
- Rodar suítes de teste durante a escrita da spec e do plano (execução paga em curso usa a porta fixa do sandbox, `state.md`, pendências).

O que não fazer:

- Não reescrever nem reordenar os passos 1 a 6 nem os parágrafos existentes da seção (`operator.md:107-120`): `docs.test.mjs` e `flow.test.mjs` citam frases do arquivo, e o `SKILL.md:13` aponta para a seção pelo título, que fica igual.
- Não citar no texto embarcado nome de pessoa, pasta de projeto, custo de sessão do dono nem a tabela de roteamento privada do dono: o repositório é público e o guia serve a qualquer consumidor. Números de custo ficam no plano de release, não no `operator.md`.
- Não citar `superpowers` nem outro pacote de terceiro (teste E13, `independence.test.mjs:292-302`, e o teste novo).

## Design

### Critério 1 -- A seção não cita pacote de terceiro

O texto novo entra como subseções `###` depois do parágrafo de `removedTests` (`operator.md:120`) e antes de "## Known limits" (`operator.md:122`): "### Levels", "### Rules for every level" e "### Two-card pipeline" (R1). A linha da seção em "## Contents" (`operator.md:14`) não muda.

Os papéis citados são só os agentes do plugin, pelo nome com namespace: `productivity-tools:spec-author`, `productivity-tools:plan-author`, `productivity-tools:implementer`, `productivity-tools:task-reviewer` e `productivity-tools:final-reviewer` (arquivos em `plugins/productivity-tools/agents/`), mais `general-purpose`, que é do próprio Claude Code e aparece só na proibição. Ferramentas citadas são do plugin (`capture.mjs`, `pre-merge.mjs`, `plan-tool.mjs`, `spec-tool.mjs`, a CLI `roadmap.mjs` do roadmap-tracker) ou do Claude Code (Agent, Bash).

O teste novo em `independence.test.mjs` (R7) recorta a seção de `operator.md` do título "## Agent mode and the integration queue" até o próximo `## `, reusando `read` (`independence.test.mjs:12-14`), e afirma: (a) a seção existe e contém os quatro níveis, para o teste não passar vazio; (b) toda referência `<namespace>:<nome>` em kebab-case dentro de crase tem namespace `productivity-tools`; (c) todo agente citado com `productivity-tools:` existe como arquivo em `agents/`; (d) nenhuma linha cita `superpowers`, instalação de pacote (`npm install`, `npx `, `pip install`) nem `general-purpose` fora da frase que o proíbe. O teste E13 continua cobrindo o plugin inteiro. A evidência é a do card: `node --test plugins/productivity-tools/scripts/independence.test.mjs`, rodada pelo implementador pela linha `CAPTURE:` e nos gates G7 e G2 a G6 (DEC-024).

### Critério 2 -- Um agente chega ao nível pela tabela, e caminho sensível sobe para Pesado

"### Levels" traz a tabela de níveis do N09 (`docs/plans/2026-12-03-plano-release-pos-2-10-4.md:159-164`) e uma regra de classificação em ordem, que o agente aplica de cima para baixo e para na primeira que casa (R5):

1. Toca caminho sensível, tem efeito externo, apaga dados ou evidência, ou tem 4 tarefas ou mais: Pesado.
2. Só docs e texto, sem caminho sensível: Leve.
3. Até 2 tarefas: Leve. 3 tarefas: Padrão.

O nível é decidido sobre a spec, contando como tarefas as peças do card (ou os blocos de escopo da spec, se ela os dividir), e conferido depois do plano pela contagem de tarefas do plano; durante o card ele só sobe (um plano com mais tarefas ou um caminho sensível novo sobe o nível), nunca desce. Publicação não é nível de card: vale sempre para o candidato de release.

Cerimônia por nível, com o agente de cada papel:

- Leve: `spec-author` e depois `plan-author`, ambos opus com esforço médio, um depois do outro (R3); revisão curta do plano; um `implementer`; revisão do card inteiro por `final-reviewer` (`Mode: review, lens: all`, `agents/final-reviewer.md:43-47`); gates.
- Padrão: `spec-author` opus; `plan-author` com `model: sonnet` na chamada e revisão do plano; um `implementer`; revisão do card inteiro por `final-reviewer`; até 1 rodada de correção.
- Pesado: o Padrão, mais `task-reviewer` por tarefa, `final-reviewer` com esforço alto (`lens: all`) e, quando houver efeito externo, duas chamadas com `lens: correctness` e `lens: security`, como o Workflow faz para card crítico.
- Publicação: `final-reviewer` opus com esforço alto em `Mode: review, lens: all` sobre o candidato inteiro, depois `Mode: verify` sobre os achados bloqueantes (revisão adversarial), e o gate de testes completo no candidato.

Em todo nível, `spec-author` roda com o padrão do agente (opus, esforço médio); o `implementer` usa o modelo e o esforço da rota da tarefa no plano; o `task-reviewer` roda em opus; nenhum nível tem revisão de spec por agente.

Esforço da revisão do card inteiro: até a pessoa decidir (H1), todos os níveis usam opus com esforço alto, o mesmo do Workflow (`roadmap-release.js:3193`); o texto diz que baixar esse esforço no Leve pede medição e a decisão da pessoa (R2). A revisão do plano não tem agente do plugin (`agents/task-reviewer.md` exclui plano; o Workflow a faz sem `agentType`, `roadmap-release.js:2903`): o texto diz que ela é uma revisão só de leitura do plano contra a spec e o card, opus com esforço médio, e é a única exceção à regra de agente do plugin (R4).

Caminhos sensíveis, escritos como categorias com os arquivos deste plugin como exemplo (R6): scripts de workflow (`roadmap-release.js`, `coordinator.js` e todo arquivo dividido deles), definições de agente (`agents/*.md`), `SKILL.md` e `operator.md`, scripts de guarda e evidência (`capture.mjs`, `pre-merge.mjs`, `plan-tool.mjs`), libs embutidas, autorização, efeito externo, apagamento ou `prune`, e registro de estado.

O nível fica anotado em texto livre no corpo do card, numa linha `Nível: <nível> (<motivo>)` na língua do roadmap, escrita pelo orquestrador quando classifica (R8). O próprio E109 recebe `Nível: Pesado (operator.md)`; o checker do roadmap não muda e tem de seguir verde com a linha.

A verificação é humana (card): um teste de comportamento segue a seção ao pé da letra sobre cards reais deste roadmap, escreve a classificação de cada um numa pasta temporária fora do repositório, lista toda ambiguidade e passa por um revisor opus delegado, só de leitura (`.claude/rules/skills.md`). Saídas esperadas que o revisor confere: E109 é Pesado (toca `operator.md`); E110 é Pesado (toca `agents/*.md` e `capture.mjs`); um card só de docs fora dos caminhos sensíveis é Leve; um card de 2 tarefas com efeito externo é Pesado.

### Regras de todos os níveis e esteira (fatia 2)

"### Rules for every level" fixa, no texto do N09 (`docs/plans/2026-12-03-plano-release-pos-2-10-4.md:166`): cada papel usa o agente do plugin, nunca `general-purpose` (REQ-061); o prompt do implementador leva a linha `CAPTURE:` no formato que o Workflow já usa (`agents/implementer.md:41-50`), com `--nonce <E>:T<n>:<k>` e `--task <E>-T<n>`, para o par vermelho e verde que `pre-merge.mjs` lê com o prefixo `<E>:` (`pre-merge.mjs:149`); os gates são rodados pelo orquestrador no Bash, em segundo plano, um por vez, como o passo 3 já manda (`operator.md:113`), e um agente só entra quando um gate falha (REQ-062); o registro no roadmap usa a CLI do tracker numa chamada, sem agente; decisões delegadas a um agente rodam em segundo plano e, quando independentes, numa chamada só por fase; a sessão orquestradora recomeça a cada fase, com o estado nos arquivos do roadmap; a revisão do card inteiro e a do plano ficam em todos os níveis.

"### Two-card pipeline" descreve a esteira opcional: o card seguinte faz spec, plano e implementação no próprio worktree enquanto o atual está em revisão, gate ou merge, só quando o grafo de dependências e os arquivos não se cruzam; card Pesado roda sozinho; os gates continuam um por vez e a fila de integração dos passos 1 a 6 não muda; a esteira volta ao modo em série no primeiro conflito de sync ou retrabalho.

Orçamento de prosa: `operator.md` não tem teto em `prose-budget.test.mjs` (os três tetos de `.claude/rules/skills.md` são de outros skills). O texto novo mira até 6.000 bytes LF, para a seção não virar outro guia; o plano mede e cita o tamanho.

## Deixado para o plano

- A redação final em inglês das três subseções e a expressão regular do teste E109, conferida contra o texto escrito (por exemplo, `<E>:T<n>:red` não pode casar como namespace).
- A lista exata de cards do roadmap usados no teste de comportamento e a pasta temporária dele.
- A ordem das tarefas (texto, teste, anotação do card) e o tamanho medido do texto novo.
- A conferência de que `check-roadmap.mjs` segue verde com a linha `Nível:` no card do E109.

```json data
{
  "schema": "spec/1",
  "id": "E109",
  "title": "Modo Agent como caminho rápido, com níveis",
  "mode": "interactive",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dado o operator.md depois do card, quando os testes de independência rodam, então a seção não cita pacote de terceiro {verify: test; evidence: node --test plugins/productivity-tools/scripts/independence.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dada a regra escrita, quando um agente classifica um card pela seção, então chega ao nível pela tabela, e caminho sensível sobe para Pesado {verify: human; evidence: revisor opus delegado, no teste de comportamento do texto}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Como estender a seção de modo Agent do operator.md?",
      "decision": "Três subseções ### novas (Levels, Rules for every level, Two-card pipeline) depois do parágrafo de removedTests, sem mudar o título, os passos 1 a 6 nem os parágrafos existentes.",
      "basis": "docs.test.mjs e flow.test.mjs citam frases do operator.md e o SKILL.md:13 aponta para a seção pelo título; acrescentar não quebra nenhum deles.",
      "alternative": "Reescrever a seção inteira em torno dos níveis.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Com que esforço roda a revisão do card inteiro nos níveis Leve e Padrão?",
      "decision": "Opus com esforço alto em todos os níveis, o mesmo do final-reviewer do Workflow (roadmap-release.js:3193), até a pessoa decidir o esforço do Leve (H1); o texto diz que baixar pede medição e a decisão da pessoa.",
      "basis": "A pendência do dono em state.md (DEC-018) põe o esforço do revisor no Leve fora do alcance do executor; manter o padrão do Workflow não muda a tabela de roteamento.",
      "alternative": "Esforço médio no Leve, como na tabela do N09.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Como fazer spec e plano num agente só no nível Leve, se o plugin não tem agente que escreva os dois?",
      "decision": "spec-author e depois plan-author, ambos opus com esforço médio, um depois do outro.",
      "basis": "REQ-061 exige o agente do plugin por papel e um agente combinado mudaria agents/*.md, fora do escopo do card.",
      "alternative": "Um agente general-purpose que escreve spec e plano, ou um agente novo do plugin.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Que agente faz a revisão do plano, que o plugin não cobre?",
      "decision": "Uma revisão só de leitura do plano contra a spec e o card, opus com esforço médio, como o Workflow faz sem agentType (roadmap-release.js:2903), declarada como a única exceção à regra de agente do plugin.",
      "basis": "task-reviewer exclui plano e final-reviewer revisa a branch; a revisão do plano foi a de menor custo por achado (plano de release, N09) e não pode sair.",
      "alternative": "Usar o final-reviewer fora do seu contrato, ou tirar a revisão do plano.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Em que ordem e em que momento o agente classifica o card?",
      "decision": "Regra em ordem, parando na primeira que casa: caminho sensível, efeito externo, apagamento ou 4 tarefas ou mais dão Pesado; só docs e texto dá Leve; até 2 tarefas Leve, 3 Padrão. Decide sobre a spec, confere depois do plano, e o nível só sobe durante o card.",
      "basis": "A tabela do N09 deixa ambíguo um card só de docs que toca caminho sensível (o próprio operator.md); pôr o sensível primeiro cumpre o critério 2. O Leve junta spec e plano, então o nível precisa existir antes do plano.",
      "alternative": "Classificar só depois do plano, pela contagem de tarefas.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "Como escrever a lista de caminhos sensíveis num guia que serve a qualquer consumidor?",
      "decision": "Categorias gerais (scripts de workflow e seus arquivos divididos, definições de agente, SKILL.md e operator.md, scripts de guarda e evidência, libs embutidas, autorização, efeito externo, apagamento ou prune, registro de estado) com os arquivos deste plugin como exemplo.",
      "basis": "O operator.md é embarcado no plugin público; a lista literal do N09 só vale para este repositório e cita o filho da divisão, que ainda não existe.",
      "alternative": "Só a lista literal de arquivos do N09.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R7",
      "question": "Como o teste de independência prova que a seção não cita pacote de terceiro?",
      "decision": "Um teste E109 novo em independence.test.mjs que recorta a seção, exige os quatro níveis, aceita só o namespace productivity-tools em referências <namespace>:<nome>, confere os agentes citados contra agents/ e recusa superpowers, instalação de pacote e general-purpose fora da proibição.",
      "basis": "O teste E13 só procura superpowers; sem um teste da seção a evidência do critério 1 passaria sem olhar o texto novo.",
      "alternative": "Confiar só no teste E13 existente.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R8",
      "question": "Onde e como anotar o nível do card?",
      "decision": "Uma linha de texto livre 'Nível: <nível> (<motivo>)' no corpo do card, na língua do roadmap, escrita pelo orquestrador ao classificar; o E109 recebe 'Nível: Pesado (operator.md)'.",
      "basis": "A definição de pronto do card pede texto livre sem mudar roadmap-format.mjs nem o checker.",
      "alternative": "Uma coluna de nível no painel de state.md.",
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
      "what": "Esforço da revisão do card inteiro no nível Leve (médio, como na tabela do N09, ou alto, como no Workflow).",
      "why": "Mexe na tabela de roteamento, que é só com o dono (DEC-018 e pendência em state.md); pede medição do custo e dos escapes por nível.",
      "blocking": false,
      "workaround": "O texto sai com esforço alto em todos os níveis (R2) e diz que baixar pede medição e a decisão da pessoa."
    }
  ],
  "externalEffects": [],
  "edgeCases": [
    {
      "id": "C1",
      "input": "Card só de docs que toca operator.md, SKILL.md ou agents/*.md.",
      "expected": "Pesado, porque caminho sensível vem antes de só docs na regra."
    },
    {
      "id": "C2",
      "input": "Card de 2 tarefas com um efeito externo.",
      "expected": "Pesado, com a revisão de lente security."
    },
    {
      "id": "C3",
      "input": "Card classificado Leve cujo plano sai com 3 tarefas.",
      "expected": "Sobe para Padrão e a linha Nível do card é atualizada; o nível nunca desce."
    },
    {
      "id": "C4",
      "input": "Na esteira, o card seguinte tem conflito de sync com o atual.",
      "expected": "A esteira volta ao modo em série e os gates seguem um por vez."
    }
  ]
}
```
