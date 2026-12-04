# Plano E114 -- plan-tool recusa dependência para frente; PT-048 e PT-049

Execução em worktree própria sobre a branch `release/pos-2.10.4`. O E114 integra depois do E108 e antes do E110. Gates em `docs/plans/pos-2-10-4-pre-merge-gates.json`. Toda dependência de tarefa aponta para tarefa de número menor, que é a própria regra do card. O repositório é público. Num shell sem `node`, carregar o `nvm` antes.

As citações `arquivo:linha` valem para a branch antes da integração do E108; se as linhas se deslocarem, localizar pelo nome do símbolo. Todos os caminhos abaixo são relativos à raiz do repositório.

## Tarefas

### Tarefa 1: plan-tool recusa dependência para frente

Testes novos em `plugins/productivity-tools/scripts/plan-tool.test.mjs`, ao lado dos testes de grafo (`plan-tool.test.mjs:152-179`), vistos falhar antes da mudança:

- Dependência para frente sem ciclo: acrescentar à T2 da fixture uma dependência de número maior, mantendo a dependência da T1 (o `consumes` da T2 a usa). Conferir `dep-forward` com `ref` `T2` e o número da dependência na mensagem, sem `dependency-cycle`, e que a fixture sem mutação segue sem erro.
- Dependência de si mesma (C1): só `dependency-cycle`, nenhum `dep-forward`.
- Dependência maior que o total de tarefas (C2): só `dep-unknown`, nenhum `dep-forward`.
- Ciclo entre T1 e T4 (C3): `dependency-cycle` T1 -> T4 -> T1 e também `dep-forward` na T1.

Os testes atuais de `plan-tool.test.mjs:152-179` ficam sem alteração e continuam verdes.

Implementação: no laço de `dep-unknown` (`plugins/productivity-tools/scripts/plan-tool.mjs:371-375`), para a tarefa de posição `n = i + 1`, toda dependência `d` com `n < d <= tasks.length` gera `err('dep-forward', 'T<n>', 'depende de T<d>, de número maior; renumere as tarefas para que toda dependência aponte para uma tarefa anterior')`. É sempre erro. Não mexer em `findCycles` (`plan-tool.mjs:173`) nem em `topoLevels` (`plan-tool.mjs:201`).

Commit: `feat(plan-tool): recusar dependência para tarefa de número maior (E114)`.

### Tarefa 2: Regra de numeração no plan-author

Teste novo em `plugins/productivity-tools/scripts/agent-contracts.test.mjs`, no estilo de `agent-contracts.test.mjs:77-97`, visto falhar antes: `E114 AC1: plan-author numera as tarefas para que deps só cite número menor`. Ele lê `read('plan-author.md')` e confere com `includes` as frases `every `deps` cites only lower-numbered tasks` e `in `adopt` mode, reorder the old steps`, além de `` `## Adoção` `` na mesma linha da regra.

Implementação: um bullet novo em "Fixed rules" de `plugins/productivity-tools/agents/plan-author.md:42`, em inglês como o resto do arquivo, com as duas frases acima literais: numerar as tarefas de modo que cada `deps` cite só tarefas de número menor (o `check` recusa o resto com `dep-forward`); no modo `adopt`, reordenar os passos do plano antigo quando um depender de um posterior e registrar a reordenação numa linha da tabela `## Adoção`. Não alterar o passo 4 (`plan-author.md:37`), cujo texto é conferido por `scripts/independence.test.mjs:261` e `skills/plan-writer/adoption-text.test.mjs`; esses dois arquivos precisam continuar verdes.

Commit: `docs(plan-author): regra de numeração das dependências (E114)`.

### Tarefa 3: Plano do coordinator em andamento para como plano antigo

Teste novo em `plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs`, copiando o de `progress.test.mjs:970-986`, visto falhar antes: `init` com o plano do sandbox; depois acrescentar ao `deps` de uma tarefa um número maior que o dela sem formar ciclo (na T2, a T3, mantendo a T1). Um replace de texto literal não serve, porque o `deps` ocupa várias linhas em `plugins/productivity-tools/scripts/fixtures/plan-tool/plan.md` e no Windows o arquivo sai com CRLF: trocar a primeira ocorrência de `/"deps": \[\s*1\s*\]/` (a da T2) por `"deps": [1, 3]`, ou editar o bloco JSON e regravá-lo. Conferir:

- `next --json` devolve `action: 'ask'` e a pergunta casa com `regra nova do check (dep-forward: ` e com a instrução de `init --restart`.
- `read --json` traz `planChanged` verdadeiro e `planAsk` com `dep-forward` e menos de 600 caracteres.
- O arquivo de estado não mudou.

Implementação: acrescentar `'dep-forward'` a `NEW_RULES` (`plugins/productivity-tools/skills/plan-coordinator/scripts/progress.mjs:137`). O caminho por `planChanged` e `invalidPlanAsk` (`progress.mjs:123-147`) já existe. Em `plugins/productivity-tools/skills/plan-coordinator/references/state.md:63`, acrescentar `dep-forward` à lista de regras novas.

Commit: `fix(plan-coordinator): dep-forward para o plano em andamento como plano antigo (E114)`.

### Tarefa 4: verify-commit devolve as refs que contêm o commit

Testes em `plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs`, vistos falhar antes, sobre o repositório da fixture (`roadmap.test.mjs:166-175`):

- Em `verify-commit separa existência e integração` (`roadmap.test.mjs:362`) ou num teste ao lado: `containing` de `shas.main` traz `main` e `side`; o de `shas.side` traz `side` e não `main`; uma tag criada no teste sobre `shas.side`, com nome diferente de toda branch (por exemplo `fab-tag`), aparece no `containing` dele; com o nome de uma branch, `%(refname:short)` devolveria `heads/side`.
- Sha inexistente (C4): `exists` falso, `integrated` falso, `containing` lista vazia, saída 0.
- Sem git (C5, `roadmap.test.mjs:377-388`): `containing` nulo, ao lado de `exists` e `integrated` nulos, com o aviso `no-git` e saída 0.

Implementação em `plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.mjs`: função nova no estilo de `independentTips` (`roadmap.mjs:736-741`), com assinatura `refsContaining(dir, sha) -> string[] | null`, que roda `git -C <dir> for-each-ref --contains <sha> --format=%(refname:short) refs/heads refs/remotes refs/tags` divide a saída por `/\r?\n/` (descartando linhas vazias) e devolve `null` quando o git falha, sem lançar recusa. No comando `verify-commit` (`roadmap.mjs:987-1000`): chave nova `containing`; `[]` quando `exists` é falso, sem chamar o `for-each-ref`; `null` no ramo sem git (`roadmap.mjs:991-994`). `exists`, `integrated` e `refs` mantêm o significado. A linha de ajuda (`roadmap.mjs:58`) passa a citar as refs que contêm o commit. Não mudar `check-roadmap.mjs`.

Commit: `feat(roadmap-tracker): verify-commit devolve as refs que contêm o commit (PT-048, E114)`.

### Tarefa 5: Saída em texto mostra o ID criado

Testes novos em `roadmap.test.mjs`, importando `formatText` de `roadmap.mjs`, vistos falhar antes:

- Sobre a saída de um `add-decision` (cenário de `roadmap.test.mjs:1080`), `formatText` mostra uma linha `id <ID>` com o ID de `result.id`, antes da linha de resumo, que continua sendo a última.
- Sobre a saída do mesmo `add-decision` repetido, a linha é `id <ID> (existing)` quando `result.existing === true`.
- Sobre uma saída montada com `result.ids` de dois itens, a linha é `ids <ID>, <ID>`; saída sem `result.id` nem `result.ids` não ganha linha nova.

Implementação: em `formatText` (`roadmap.mjs:1791-1799`), antes da linha de resumo, acrescentar `id <ID>` quando `output.result.id` existe (com ` (existing)` quando `output.result.existing === true`) e `ids <ID>, <ID>` quando `output.result.ids` tem mais de um item; tolerar `output.result` ausente. O bloco `isMain` (`roadmap.mjs:1809-1821`) e a saída `--json` não mudam.

Commit: `fix(roadmap-tracker): saída em texto mostra o ID criado (PT-049, E114)`.

### Tarefa 6: Gates do card sobre a branch

Sem mudança de código e sem commit. Rodar na worktree, com as tarefas 1 a 5 commitadas, os gates G2 a G7 de `docs/plans/pos-2-10-4-pre-merge-gates.json`; o G5 (`embed.mjs --check` nos 4 alvos) confirma que nenhuma lib embutida mudou. Conferir também que o diff contra a base não toca `roadmap-release.js`, `coordinator.js`, `plugins/productivity-tools/lib/`, `check-roadmap.mjs` nem `plugin.json`. A definição de pronto vale na release branch: depois de integrar sobre o E108, os mesmos gates têm de continuar verdes antes de o E110 entrar. A nota de versão com o aviso de fechar as entregas em andamento (R7 da spec) fica para o E118.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E114",
  "title": "plan-tool recusa dependência para frente; PT-048 e PT-049",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-10-4/",
  "constraints": [
    "Executar em worktree própria sobre a branch release/pos-2.10.4; integrar depois do E108 e antes do E110.",
    "Gates em docs/plans/pos-2-10-4-pre-merge-gates.json.",
    "Toda dependência de tarefa aponta para tarefa de número menor.",
    "Não mudar roadmap-release.js, coordinator.js, nenhuma lib embutida neles nem check-roadmap.mjs.",
    "Não mexer em topoLevels nem em findCycles, não mudar o significado da chave refs do verify-commit e não transformar dep-forward em aviso.",
    "Não subir a versão do plugin nem escrever nota de versão (E118); não renumerar os planos antigos.",
    "Repositório público: nenhuma credencial, id de sessão real ou caminho pessoal em arquivo do repositório.",
    "Não editar a pasta do roadmap.",
    "Cada tarefa que muda código termina com os testes dela passando."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "plan-tool recusa dependência para frente",
      "deps": [],
      "files": {
        "create": [],
        "modify": ["plugins/productivity-tools/scripts/plan-tool.mjs"],
        "test": ["plugins/productivity-tools/scripts/plan-tool.test.mjs"]
      },
      "writes": [],
      "produces": ["erro dep-forward do plan-tool check"],
      "consumes": [],
      "covers": ["AC1", "C1", "C2", "C3"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 0, "reasoning": 1, "blast": 1, "verifiability": 0 },
      "checks": [
        { "cmd": "node --test plugins/productivity-tools/scripts/plan-tool.test.mjs", "expect": "exit 0" }
      ]
    },
    {
      "n": 2,
      "title": "Regra de numeração no plan-author",
      "deps": [1],
      "files": {
        "create": [],
        "modify": ["plugins/productivity-tools/agents/plan-author.md"],
        "test": ["plugins/productivity-tools/scripts/agent-contracts.test.mjs"]
      },
      "writes": [],
      "produces": [],
      "consumes": [{ "task": 1, "sig": "erro dep-forward do plan-tool check" }],
      "covers": ["AC1"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 0, "reasoning": 1, "blast": 1, "verifiability": 0 },
      "checks": [
        { "cmd": "node --test plugins/productivity-tools/scripts/agent-contracts.test.mjs plugins/productivity-tools/scripts/independence.test.mjs plugins/productivity-tools/skills/plan-writer/adoption-text.test.mjs", "expect": "exit 0" }
      ]
    },
    {
      "n": 3,
      "title": "Plano do coordinator em andamento para como plano antigo",
      "deps": [1],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/plan-coordinator/scripts/progress.mjs",
          "plugins/productivity-tools/skills/plan-coordinator/references/state.md"
        ],
        "test": ["plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs"]
      },
      "writes": [],
      "produces": [],
      "consumes": [{ "task": 1, "sig": "erro dep-forward do plan-tool check" }],
      "covers": ["AC2"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 0, "reasoning": 1, "blast": 1, "verifiability": 0 },
      "checks": [
        { "cmd": "node --test plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs plugins/productivity-tools/skills/plan-coordinator/scripts/prose-budget.test.mjs", "expect": "exit 0" }
      ]
    },
    {
      "n": 4,
      "title": "verify-commit devolve as refs que contêm o commit",
      "deps": [],
      "files": {
        "create": [],
        "modify": ["plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.mjs"],
        "test": ["plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs"]
      },
      "writes": [],
      "produces": ["verify-commit result.containing: string[] | null"],
      "consumes": [],
      "covers": ["AC3", "C4", "C5"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 0, "reasoning": 1, "blast": 1, "verifiability": 0 },
      "checks": [
        { "cmd": "node --test plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs", "expect": "exit 0" }
      ]
    },
    {
      "n": 5,
      "title": "Saída em texto mostra o ID criado",
      "deps": [4],
      "files": {
        "create": [],
        "modify": ["plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.mjs"],
        "test": ["plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs"]
      },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": ["AC3"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 0, "reasoning": 1, "blast": 1, "verifiability": 0 },
      "checks": [
        { "cmd": "node --test plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs", "expect": "exit 0" }
      ]
    },
    {
      "n": 6,
      "title": "Gates do card sobre a branch",
      "deps": [1, 2, 3, 4, 5],
      "files": { "create": [], "modify": [], "test": [] },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": ["AC1", "AC2", "AC3"],
      "testFirst": { "exempt": "verificação: só roda os gates do card, sem mudar código" },
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": true,
      "score": { "ambiguity": 0, "reasoning": 0, "blast": 0, "verifiability": 0 },
      "checks": [
        { "cmd": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools", "expect": "exit 0" },
        { "cmd": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/marketplace-tools", "expect": "exit 0" },
        { "cmd": "claude plugin validate .", "expect": "exit 0" },
        { "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js", "expect": "exit 0" },
        { "cmd": "claude plugin validate plugins/productivity-tools", "expect": "exit 0" },
        { "cmd": "node tools/gate/linux-run.mjs", "expect": "exit 0" }
      ]
    }
  ],
  "evidence": [
    {
      "ac": "AC1",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/scripts/plan-tool.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC3",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Como dividir o card em tarefas?",
      "decision": "A regra do plan-tool vem primeiro; plan-author e coordinator dependem dela; o tracker vira duas tarefas em sequência (PT-048 e PT-049) porque dividem arquivos; uma tarefa final roda os gates.",
      "basis": "Cada correção tem teste próprio e commit próprio, e a dependência entre as tarefas do mesmo arquivo evita conflito de escrita.",
      "alternative": "Uma tarefa por critério de aceite, juntando regra, agente, verify-commit e saída em texto em blocos maiores.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Que redação a asserção de agent-contracts confere no plan-author?",
      "decision": "Duas frases literais em inglês, every `deps` cites only lower-numbered tasks e in `adopt` mode, reorder the old steps, mais a menção à tabela Adoção, num bullet de Fixed rules.",
      "basis": "A spec deixa a redação para o plano (Deixado para o plano) e o agente é escrito em inglês; o passo 4 já é conferido por outros testes e fica intocado.",
      "alternative": "Estender o passo 4 do Process com a regra.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Como montar a dependência para frente nos testes sem acionar outros erros?",
      "decision": "Acrescentar a T3 ao deps da T2 mantendo a T1, em vez de substituir a lista.",
      "basis": "A T2 da fixture consome uma interface da T1, e a T3 depende só da T1, logo não se forma ciclo.",
      "alternative": "Substituir o deps inteiro e remover o consumes da T2 no teste.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
