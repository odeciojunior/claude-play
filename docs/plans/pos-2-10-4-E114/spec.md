# Spec E114 -- plan-tool recusa dependência para frente; PT-048 e PT-049

Card E114 do roadmap pós-2.10.4 (`docs/plans/2026-12-04-roadmap-pos-2-10-4.md`, seção "### E114"; plano N05 em `docs/plans/2026-12-03-plano-release-pos-2-10-4.md:176`). Requisitos: REQ-003, REQ-013, REQ-046, REQ-047. Depende do E103, que já está na `release/pos-2.10.4`. A versão do plugin não sobe neste card (DEC-042: só na publicação, pelo E118).

## Intenção

Uma tarefa de efeito externo rodou antes da sua dependência (F1 do plano): o `plan-tool` aceita `deps` com número maior que o da tarefa, e o laço do `roadmap-release` percorre `plan.tasks` na ordem do array. Se o `plan-tool check` recusar sempre a dependência para frente, a ordem do array passa a ser uma ordem topológica válida, e o laço do `.js` fica certo sem mudar uma linha dele. No mesmo card, duas correções pequenas do tracker: `verify-commit` devolve as refs que contêm o commit (PT-048), e a saída em texto dos comandos que criam um ID mostra esse ID (PT-049).

## Escopo

Dentro:

- `plugins/productivity-tools/scripts/plan-tool.mjs`: erro novo `dep-forward` no `checkPlan`.
- `plugins/productivity-tools/skills/plan-coordinator/scripts/progress.mjs`: `dep-forward` entra em `NEW_RULES`.
- `plugins/productivity-tools/agents/plan-author.md`: a regra de numeração, inclusive no modo `adopt`.
- `plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.mjs`: chave `containing` no `verify-commit` e linha do ID no `formatText`.
- `plugins/productivity-tools/skills/plan-coordinator/references/state.md`: `dep-forward` na lista de regras novas da linha 63.
- Testes: `plan-tool.test.mjs`, `progress.test.mjs`, `roadmap.test.mjs` e uma asserção em `scripts/agent-contracts.test.mjs`.

Fora:

- `roadmap-release.js`, `coordinator.js` e toda lib embutida neles (`lib/plan-digest.mjs`, `lib/routing.mjs`, `lib/data-block.mjs`, `lib/roadmap-format.mjs` e as demais de `.claude/rules/workflows-and-lib.md`): DEC-020 e REQ-003 proíbem mudar qualquer um antes do E119. A regra não precisa deles.
- `check-roadmap.mjs` (cópia vendida em toda pasta de roadmap, com versão na linha 1; mudar o adaptador de git dele obrigaria a subir a linha 1 e a refazer a cópia das pastas, DEC-042).
- As referências de eventos do tracker (`references/events/03-integration.md`, `15-merge-release.md`, `16-release-integrated.md`, `12-package-published.md`) não mudam: o contrato atual (`exists`, `integrated`) continua o mesmo, e passar a usar `containing` nelas é trabalho de outro card.
- Os 4 planos antigos com dependência para frente (`docs/plans/evolucao-skills-E21/plan.md` T8->T9, `docs/plans/pos-2-3-0-E38/plan.md` T3->T4, `docs/plans/pos-2-3-0-E41/plano-b/plan.md` T3->T8 e T7->T8, `docs/plans/pos-2-3-0-E41/plano-b2/plan.md` T3->T6 e T5->T6) são histórico de entregas fechadas e não são renumerados.
- Versão do plugin, linha 1 do checker e nota de versão (ficam para o E118).

O que não fazer: não mexer em `topoLevels` nem em `findCycles` (`plan-tool.mjs:173` e `plan-tool.mjs:201`), não mudar o significado da chave `refs` do `verify-commit`, não transformar a regra em aviso.

## Desenho

**AC1 -- recusa da dependência para frente.** O laço que hoje só acusa `dep-unknown` (`plan-tool.mjs:371-375`, dentro do bloco `if (tasksOk)` de `plan-tool.mjs:370`) ganha o segundo caso: para a tarefa de posição `n = i + 1`, toda dependência `d` com `n < d <= tasks.length` gera `err('dep-forward', 'T<n>', 'depende de T<d>, de número maior; renumere as tarefas para que toda dependência aponte para uma tarefa anterior')`. A regra é sempre erro, como manda o N05 ("passa a recusar sempre"). Dependência fora do intervalo continua só `dep-unknown`, e a dependência de si mesma continua só `dependency-cycle` (`plan-tool.test.mjs:159`), para que cada defeito tenha um código (R1). Todo ciclo tem ao menos uma aresta para frente, então um plano com ciclo passa a ter também `dep-forward`; os testes de ciclo (`plan-tool.test.mjs:152-179`) procuram o erro com `find` e não contam erros, logo continuam verdes. `topoLevels` (`plan-tool.mjs:201`) e o cálculo de ondas do coordinator não mudam: com a regra, a ordem do array já é topológica, e o laço do `roadmap-release.js` que percorre `plan.tasks` na ordem fica correto sem tocar o `.js`; o `roadmap-release.js` chama o `plan-tool.mjs` como processo (`roadmap-release.js:2780`) e passa a receber a recusa pelo código de saída que já trata (`roadmap-release.js:544`). Conferência das fixtures pedida pelo N05: a varredura dos 81 blocos `plan/1` do repositório achou dependência para frente só nos 4 planos antigos listados no Escopo; a fixture `scripts/fixtures/plan-tool/plan.md` e os planos montados nos testes (`flow.test.mjs:4197`, deps `[1]` na T2; `progress.test.mjs:771`, deps `[99]`, que é `dep-unknown`) não têm, e os testes do modo de adoção (`skills/plan-writer/adoption-text.test.mjs`, `flow.test.mjs`) não montam plano com dependência para frente. Teste novo em `plan-tool.test.mjs`: muta a fixture para que uma tarefa dependa de outra de número maior sem formar ciclo e confere `dep-forward` com o `ref` da tarefa e o número da dependência na mensagem, e que a fixture sem mutação segue sem erro. O `plan-author.md` ganha, em "Fixed rules" (`agents/plan-author.md:42`), a regra: numere as tarefas de modo que cada `deps` cite só tarefas de número menor; no modo `adopt`, reordene os passos do plano antigo quando um deles depender de um posterior e registre a reordenação numa linha da tabela `## Adoção` (a regra de linha por diferença de campo estruturado do passo 4, `agents/plan-author.md:37`, já cobre `deps`). Uma asserção nova em `scripts/agent-contracts.test.mjs`, no estilo dos testes de `agent-contracts.test.mjs:77-97`, confere que o texto da regra está no `plan-author.md` (R6).

**AC2 -- plano do coordinator em andamento para como plano antigo.** `NEW_RULES` (`progress.mjs:137`) passa a ser `['evidence-connector', 'external-test-first', 'test-first-no-test', 'dep-forward']`. O caminho já existe: `next` chama `planChanged` (`progress.mjs:123-133`), que roda `emitPlan`; com erro, `invalidPlanAsk` (`progress.mjs:139-147`) filtra os códigos de `NEW_RULES` e devolve a pergunta "o plano não passa numa regra nova do check (...)" em vez de `plan-changed` (`progress.mjs:397`). Teste novo em `progress.test.mjs`, copiando o de `progress.test.mjs:970-986`: `init` com o plano do sandbox, depois troca o `deps` de uma tarefa por uma de número maior sem ciclo, e confere que `next --json` devolve `action: 'ask'` com `regra nova do check (dep-forward: `, que `read --json` traz `planAsk` com `dep-forward` e menos de 600 caracteres, e que o arquivo de estado não mudou.

**AC3 -- verify-commit com refs e ID na saída em texto.** PT-048: o comando `verify-commit` (`roadmap.mjs:987-1000`) mantém `exists`, `integrated` e `refs` (as refs de integração conferidas, `integrationRefs` em `roadmap.mjs:195-198`) e ganha `containing`: a lista de refs que contêm o commit, lida com `git -C <ctx.folder> for-each-ref --contains <sha> --format=%(refname:short) refs/heads refs/remotes refs/tags`, por uma função nova no próprio `roadmap.mjs` no estilo de `independentTips` (`roadmap.mjs:736-741`), sem mudar o `createGitAdapter` de `check-roadmap.mjs` (R2, R3). Commit inexistente (`exists` false) devolve `containing: []` sem chamar o `for-each-ref`; sem git (`roadmap.mjs:991-994`) devolve `containing: null`; falha do `for-each-ref` devolve `containing: null` sem erro, porque `verify-commit` é leitura e `exists`/`integrated` já respondem (R4). A linha de ajuda (`roadmap.mjs:58`) passa a citar as refs que contêm o commit. PT-049: hoje, quando um comando muda arquivos, o modo texto só imprime `formatText` (`roadmap.mjs:1816-1819`), que não mostra o resultado; o ID criado por `add-decision` (`roadmap.mjs:1376`), `block-open` (`roadmap.mjs:1152`), `add-pending`, `ratify` (`roadmap.mjs:1494`), `supersede` (`roadmap.mjs:1528`, `1581`) e afins só aparece com `--json`. `formatText` (`roadmap.mjs:1791-1799`) ganha, antes da linha de resumo, `id <ID>` quando `output.result.id` existe (com ` (existing)` quando `output.result.existing === true`) e `ids <ID>, <ID>` quando há `output.result.ids` com mais de um item (R5). Testes novos em `roadmap.test.mjs`: no repositório da fixture (`roadmap.test.mjs:166-175`), `verify-commit` de `shas.main` traz `containing` com `main` e `side`, e o de `shas.side` traz `side` e não `main`; o caso sem git (`roadmap.test.mjs:377-388`) confere `containing: null`; e `formatText` sobre a saída de um `add-decision` mostra uma linha com o ID devolvido em `result.id`.

## Deixado para o plano

- A ordem das tarefas e o agrupamento por arquivo (os três critérios tocam arquivos disjuntos e podem rodar em ondas paralelas).
- A redação exata da regra no `plan-author.md` e da asserção correspondente.
- O texto da nota de versão, que o E118 escreve na publicação da 2.11.0 (R7): "Antes de atualizar, feche as entregas em andamento do plan-coordinator e do roadmap-release: o plan-tool passa a recusar dependência para tarefa de número maior (dep-forward), e tarefas já commitadas não se renumeram."
- Gates do card: os três critérios verdes na release branch, com G7 e G2 a G6 verdes (DEC-024); `embed.mjs --check` nos 4 alvos deve continuar verde, confirmando que nenhuma lib embutida mudou.

```json data
{
  "schema": "spec/1",
  "id": "E114",
  "title": "plan-tool recusa dependência para frente; PT-048 e PT-049",
  "mode": "interactive",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dado um plano com dependência para tarefa de número maior, quando plan-tool check roda, então recusa {verify: test; evidence: node --test plugins/productivity-tools/scripts/plan-tool.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dado um plano do coordinator em andamento com a regra nova, quando retoma, então para como plano antigo {verify: test; evidence: node --test plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs}"
    },
    {
      "id": "AC3",
      "text": "Dado um commit, quando verify-commit roda, então devolve as refs que o contêm, e a saída em texto mostra o ID criado {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "O que conta como dependência para frente e com que código o check recusa?",
      "decision": "Código dep-forward para toda dependência d da tarefa n com n < d <= número de tarefas; d fora do intervalo segue só dep-unknown e d = n segue só dependency-cycle.",
      "basis": "Um código por defeito mantém as mensagens e os testes atuais (plan-tool.test.mjs:152-179) e dá a NEW_RULES um código único para filtrar.",
      "alternative": "Incluir d >= n e d desconhecido no dep-forward, o que duplicaria erros já acusados por dependency-cycle e dep-unknown.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Como o verify-commit devolve as refs que contêm o commit sem quebrar quem lê a chave refs?",
      "decision": "Chave nova containing; refs continua sendo a lista de refs de integração conferidas.",
      "basis": "refs já tem significado (integrationRefs, roadmap.mjs:195) e as referências de eventos leem exists e integrated; uma chave nova não muda nenhum leitor.",
      "alternative": "Trocar o conteúdo de refs pelas refs que contêm o commit, mudando o contrato da saída JSON.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Onde mora a consulta das refs que contêm o commit, e quais refs entram?",
      "decision": "Função nova em roadmap.mjs com git for-each-ref --contains sobre refs/heads, refs/remotes e refs/tags, sem mudar o createGitAdapter de check-roadmap.mjs.",
      "basis": "check-roadmap.mjs é copiado em toda pasta de roadmap e versionado pela linha 1 (DEC-042); roadmap.mjs já chama git direto (independentTips, roadmap.mjs:736). Tags servem ao evento de pacote publicado.",
      "alternative": "Método novo no adaptador de check-roadmap.mjs, ou só branches com git branch -a --contains.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "O que o verify-commit devolve em containing quando o git falha ou o commit não existe?",
      "decision": "Commit inexistente: lista vazia; sem git ou falha do for-each-ref: null, sem erro e sem mudar o código de saída.",
      "basis": "verify-commit é leitura e já devolve exists e integrated null sem git (roadmap.mjs:991-994); um erro novo quebraria quem só quer saber se o commit está integrado.",
      "alternative": "Recusar com git-unavailable, como independentTips faz.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Como a saída em texto mostra o ID criado?",
      "decision": "formatText imprime id <ID> (com (existing) quando o resultado diz existing) ou ids <lista> antes da linha de resumo, sempre que o resultado tiver id ou ids.",
      "basis": "Um ponto só cobre add-decision, block-open, add-pending, ratify, supersede e afins; a linha de resumo continua sendo a última, que é o que os leitores atuais pegam.",
      "alternative": "Imprimir o JSON do resultado também quando o comando muda arquivos, o que muda a saída de todos os comandos de escrita.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "Como garantir que o plan-author respeita a regra sem depender só da rodada de correção do check?",
      "decision": "Bullet novo em Fixed rules do plan-author.md, com a reordenação no modo adopt registrada na tabela Adoção, e asserção em agent-contracts.test.mjs que confere o texto.",
      "basis": "N05: 4 planos plan/1 do repositório têm dependência para frente, e sem a regra no agente a recusa viraria rodada paga de correção; os contratos do plan-author já são conferidos em agent-contracts.test.mjs:77-97.",
      "alternative": "Só a regra no check, deixando o autor descobrir pelo erro.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R7",
      "question": "Onde fica o aviso de que entregas em andamento devem fechar antes de atualizar?",
      "decision": "O texto fica nesta spec e entra na nota de versão do E118; o E114 não cria arquivo de notas.",
      "basis": "O plugin não tem changelog versionado, e a nota de versão é escrita na publicação (E118), junto com a versão em dois lugares (DEC-042).",
      "alternative": "Criar agora uma seção no README do plugin, que a publicação teria de reconciliar.",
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
      "input": "Tarefa que depende de si mesma (deps da T2 igual a [2]).",
      "expected": "Só dependency-cycle T2 -> T2; nenhum dep-forward."
    },
    {
      "id": "C2",
      "input": "Dependência de número maior que o total de tarefas (deps [9] num plano de 6 tarefas).",
      "expected": "Só dep-unknown; nenhum dep-forward."
    },
    {
      "id": "C3",
      "input": "Ciclo entre T1 e T4.",
      "expected": "dependency-cycle T1 -> T4 -> T1 e dep-forward na T1."
    },
    {
      "id": "C4",
      "input": "verify-commit de um sha que não existe no repositório.",
      "expected": "exists false, integrated false, containing lista vazia, saída 0."
    },
    {
      "id": "C5",
      "input": "verify-commit numa pasta fora de repositório git.",
      "expected": "exists, integrated e containing null, aviso no-git, saída 0."
    }
  ]
}
```
