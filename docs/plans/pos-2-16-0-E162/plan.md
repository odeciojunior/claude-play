# Plano E162 -- Cada achado da revisão final vai ao passo que pode corrigi-lo, ou a execução para na primeira rodada

Spec: `spec.md` (mesma pasta). Duas tarefas em série: a primeira ensina o estado a reabrir uma lista de passos; a segunda faz o coordinator.js agrupar os achados por dono e usar essa lista.

Todos os caminhos são relativos à raiz do worktree. Abreviações: `PT` = `plugins/productivity-tools`, `PC` = `PT/skills/plan-coordinator`. As linhas citadas valem no ponto de partida da branch; depois da tarefa 1, as linhas do coordinator.js abaixo do trecho embutido se deslocam, então localize pelo nome.

Tamanho: o coordinator.js tem 85.431 caracteres LF. A mudança deve somar cerca de 1.100 (perto de 500 da cópia embutida da lib na tarefa 1 e perto de 600 do dono por achado e do roteamento na tarefa 2), terminando perto de 86.500. O alvo de projeto é no máximo 1.500 (arquivo até 86.931), o que deixa ao menos 3.400 até o limite de 90.392 para E163 e E164.

## Tarefas

### Tarefa 1: final-gate defects reabre uma lista de passos

Arquivos: `PT/lib/progress-state.mjs`, `PC/workflow/coordinator.js` (só a cópia embutida, regenerada), `PC/references/state.md`, `PC/scripts/progress.test.mjs`.

1. Escrever em `PC/scripts/progress.test.mjs`, logo depois de `final-gate pass completes the run` (`progress.test.mjs:405-420`), usando `ok`, `refused` (`progress.test.mjs:210-228`), `stateFor`, `approved` e `withSteps`. Estado base como no teste vizinho: todos os passos `pass`, `run.wave` 4; as ondas do fixture são `[[1],[2,3,5],[4],[6]]` e o passo 5 é externo.
   - `E162: final-gate defects with steps reopens each step and counts one round`:
     - `steps: [2, 4]`: os dois ficam `pending`, os demais seguem `pass`, `finalGate.rounds` 1, `lastVerdict` `defects`, `run.wave` 2, e a última entrada do histórico traz `steps`;
     - `steps: [2, 2, 4]` soma uma rodada só;
     - ordem da lista: com o passo retido antes de um dependente na lista (um passo com `attempts: 3` e outro que o tem em `deps`), as duas ordens de `steps` dão os mesmos `steps`, `manual` e `run.wave`;
     - recusas sem gravar: `steps: [2, 5]` (externo) e uma lista com passo `skip` dão `wrong-status`; `step` junto com `steps` dá `unknown-step`; `steps: []` e passo inexistente dão `unknown-step`;
     - C5: passo 2 com `attempts: 3` na lista `[2, 4]`: o 2 fica `skip-manual` com entrada `manual` aberta, o 4 volta a `pending`, `run.wave` é a onda do 4.
   - `E162: the single-step event and a 2.15.2 state keep working`: um estado literal escrito no teste, só com os campos que a 2.15.2 grava (conferir com `git show productivity-tools--v2.15.2:plugins/productivity-tools/lib/progress-state.mjs`, função `initState`; `finalGate` com `status`, `rounds` e `lastVerdict` como em `references/state.md:20`; histórico com entrada que traz `step`). Dois passos `pass` em ondas diferentes. Aplicar numa cópia o evento com `step` e noutra o evento com `steps`; nas duas, `nextAction` devolve `launch` com o passo da menor onda reaberta.
2. Ver falhar: `node --test --test-name-pattern 'E162' plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs`.
3. Em `PT/lib/progress-state.mjs`, no tratador `'final-gate'` (`progress-state.mjs:533-557`):
   - com `ev.value === 'defects'` e `ev.steps` presente, resolver com `psResolve(state, ev, true)` (`progress-state.mjs:219-231`); `ev.step` junto é recusado com `unknown-step`; remover os números repetidos e ordenar a lista em ordem crescente de `n` antes de processar; cada passo precisa estar `pass` e não ser externo, senão `wrong-status`. Todas as recusas vêm antes de qualquer escrita no estado;
   - `rounds` soma 1 uma vez; cada passo da lista ordenada passa por `psFailStep` (`progress-state.mjs:270-276`), com `ev.text` ou o texto padrão atual; `run.wave` é calculado uma única vez, depois do laço, como a menor onda entre os passos da lista que ficaram `pending` (se nenhum ficou, não muda). O resultado não pode depender da ordem em que a lista veio, inclusive quando um passo retido precede um passo que depende dele;
   - o comportamento do ramo de `step` não muda (externo vai a `psStopStep`).
   Nenhum campo novo no estado; nenhuma expressão regular nova.
4. Regenerar a cópia embutida: `node plugins/productivity-tools/scripts/embed.mjs plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js`. Não editar à mão o trecho entre os marcadores.
5. Em `PC/references/state.md:47`, editar só essa linha. A troca da assinatura de uso para `[--step n \| --steps n,..]` reescreve texto existente, não é só acréscimo (DEC-010), mas não se sobrepõe ao trecho que o E160 altera. A descrição só ganha, por acréscimo, a frase de que `defects` com `--steps` reabre cada passo `pass` não externo da lista como falha, soma uma rodada e recua a onda para a menor deles. `progress.mjs` não muda: o CLI já lê `--steps` (`progress.mjs:632-634`).
6. Ver passar os checks da tarefa.
7. Commit: `feat(productivity-tools): E162 final-gate defects reopens a list of steps`.

### Tarefa 2: Cada achado vai ao dono, e sem dono ou externo para na hora

Arquivos: `PC/workflow/coordinator.js`, `PC/workflow/flow.test.mjs`.

1. Escrever os testes em `PC/workflow/flow.test.mjs`, com o revisor final simulado por `over.final` (`flow.test.mjs:204-205`; devolve defeitos na primeira chamada e aprova nas seguintes). Cada achado tem `severity: 'important'` e uma descrição única, para procurar nos prompts. "Correção" é toda chamada de implementer com `seq` maior que o da primeira revisão final.
   - `E162: findings in files of two steps go back to each step with only its own findings`: fixture `two-waves`, achados em `src/a.mjs` (T1, onda 1) e `src/c.mjs` (T3, onda 2). Status `done`; as correções são exatamente T1 e T3; cada prompt traz o seu achado e não o do outro; o histórico do estado tem um único `final-gate` `defects` com `steps` `[1, 3]`; `finalGate.rounds` 2.
   - `E162: a file listed by two passed steps goes to the step with the highest number` (C1): variante do plano `two-waves` em que o `modify` de T3 inclui `src/a.mjs` (trocar o texto do fixture no teste, com `replace` depois de normalizar CRLF, e passar como `plan` a `withSandbox`; não criar arquivo de fixture). Dois achados em `src/a.mjs`: só T3 é corrigido, com os dois.
   - `E162: a finding that no step owns stops at once and dispatches no fix` (REQ-007, C3): um achado sem `file`, um em arquivo que nenhum passo lista e um em `src/a.mjs`. Status `stopped`, `stop.kind` `ask`, uma só revisão final, nenhuma correção, `stop.findings` com `no owner:` e `T1:`, `finalGate.rounds` 0 no disco.
   - `E162: a finding owned by an external step stops at once`: com `withExternal` (`flow.test.mjs:436`) e `authorizeExternal` do item `plan:T3@<digest>` (como em `flow.test.mjs:469-470`), achado em `src/c.mjs`. `ask` na primeira rodada, nenhuma correção, `stop.findings` com `T3 (external):`, T3 continua `pass` no disco.
   - `E162: a file listed only by a stopped or skipped step has no owner` (C4): teste da função pura, carregada com `loadPure` (`PT/skills/roadmap-release/workflow/load-pure.mjs`, como em `gate.test.mjs:8-11`), sobre um estado mínimo com passos `stopped` e `skip`.
2. Ver falhar: `node --test --test-name-pattern 'E162' plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs`.
3. No bloco `<pure>` do coordinator.js, trocar `owningStep` (`coordinator.js:1224-1232`) por `findingGroups`, declarada como `function findingGroups(state, issues)` no nível superior (o `loadPure` só exporta declarações `function` de nível superior; uma `const` com arrow não chegaria ao teste de C4). Ela devolve uma lista de `{ n, external, text }` em ordem crescente de `n`, com `n` igual a `null` no grupo sem dono. Dono de um achado: o maior `n` entre os passos com `status === 'pass'` cujo `files` casa pela regra atual (`coordinator.js:1228-1229`, com `slash`); sem `file` ou sem passo que case, sem dono. `text` é o `issuesText` (`coordinator.js:1204-1206`) só dos achados do grupo.
4. No caso `final-gate` do laço (`coordinator.js:1750-1758`), depois de `blockingIssues`:
   - montar o texto agrupado, um bloco por grupo, com os rótulos `T<n>:`, `T<n> (external):` e `no owner:`;
   - se há grupo sem dono, grupo externo ou `S.finalGate.rounds >= 3`: `queue` do `block` e `stopWith('ask', { question, findings })` com o texto agrupado; nada é despachado. A pergunta é `the final review found problems <motivo>; no fix was dispatched; the person decides`, com o motivo `that no passed step owns`, `in files of an external step` ou `that survived 3 rounds`, nessa ordem de precedência;
   - senão: `carry.set(n, text)` para cada grupo e um único evento `final-gate` `defects` com `steps` (sempre a lista, mesmo com um dono) e `text` igual ao texto agrupado cortado em 600 caracteres.
   O resto do laço não muda: a onda recua pelo estado e cada passo reaberto relança com `takeCarry` (`coordinator.js:1673`). `blockingIssues` não muda.
   Limitação aceita (R5): os achados de cada passo ficam só em memória, no mapa `carry` (`coordinator.js:1298`). Com donos em ondas diferentes, se a execução parar entre o evento `final-gate` e o relançamento do dono da onda posterior (por exemplo, portão de onda reprovado), a retomada relança esse passo em modo normal de implementação, sem os achados; a revisão final seguinte precisa achá-los de novo, ao custo de uma das três rodadas. Não persistir nada novo. Comentários novos curtos, porque contam no tamanho; nenhuma versão de plugin muda.
5. Ver passar os checks da tarefa e anotar no relatório o tamanho LF impresso (esperado perto de 86.500, no máximo 86.931; o limite que reprova é 90.392).
6. Commit: `feat(productivity-tools): E162 route each final review finding to its owning step`.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E162",
  "title": "Cada achado da revisão final vai ao passo que pode corrigi-lo, ou a execução para na primeira rodada",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-16-0/",
  "constraints": [
    "Trabalhar só dentro do worktree da entrega E162; a branch não edita a pasta do roadmap docs/plans/roadmap-pos-2-16-0/ nem o arquivo de estratégia.",
    "Teste primeiro: cada teste novo falha antes da mudança e passa depois; nomes de teste em inglês, começando por E162.",
    "coordinator.js fica em no máximo 90.392 caracteres LF; alvo desta entrega é crescer no máximo 1.500 sobre 85.431, para sobrar espaço a E163 e E164. Não subir o orçamento de 95.000 nem o teto de 120.000.",
    "Não editar à mão o trecho embutido de coordinator.js; regenerar com plugins/productivity-tools/scripts/embed.mjs e conferir com --check.",
    "O leitor do embed.mjs não interpreta literais de regex: nenhuma regex nova com aspas, crase, chaves ou // nas libs embutidas.",
    "Não mudar o formato do progress.json (nenhum campo novo); um estado da 2.15.2 continua retomável.",
    "Não alterar progress.mjs nem references/delegation-protocol.md. O E159 entrou na release depois do ponto da branch (comando report em progress.mjs); a branch é sincronizada antes do merge, então acrescentar testes e texto sem reescrever o que já existe.",
    "Não mudar versões de plugins.",
    "O repositório é público: nenhum caminho de pasta pessoal, nome de projeto privado ou id de sessão em arquivo ou commit.",
    "Mensagens de commit no formato type(scope): description."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "final-gate defects reabre uma lista de passos",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/lib/progress-state.mjs",
          "plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js",
          "plugins/productivity-tools/skills/plan-coordinator/references/state.md"
        ],
        "test": [
          "plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs"
        ]
      },
      "writes": [],
      "score": {
        "ambiguity": 0,
        "reasoning": 1,
        "blast": 1,
        "verifiability": 0
      },
      "produces": [
        "applyEvent(state, { type: 'final-gate', value: 'defects', steps: number[], text }, now) -> { ok, state } | { ok: false, code: 'wrong-status' | 'unknown-step' }"
      ],
      "consumes": [],
      "covers": [
        "AC2",
        "AC3",
        "C2",
        "C5"
      ],
      "testFirst": true,
      "checks": [
        {
          "cmd": "node --test plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/plan-coordinator/workflow/size.test.mjs plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/plan-coordinator/scripts/prose-budget.test.mjs plugins/productivity-tools/scripts/independence.test.mjs plugins/productivity-tools/scripts/encoding.test.mjs plugins/productivity-tools/scripts/copy-budget.test.mjs",
          "expect": "exit 0"
        }
      ],
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false
    },
    {
      "n": 2,
      "title": "Cada achado vai ao dono, e sem dono ou externo para na hora",
      "deps": [
        1
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js"
        ],
        "test": [
          "plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs"
        ]
      },
      "writes": [],
      "score": {
        "ambiguity": 1,
        "reasoning": 2,
        "blast": 1,
        "verifiability": 0
      },
      "produces": [
        "findingGroups(state, issues) -> [{ n: number | null, external: boolean, text: string }]"
      ],
      "consumes": [
        {
          "task": 1,
          "sig": "applyEvent(state, { type: 'final-gate', value: 'defects', steps: number[], text }, now) -> { ok, state } | { ok: false, code: 'wrong-status' | 'unknown-step' }"
        }
      ],
      "covers": [
        "AC1",
        "AC4",
        "C1",
        "C3",
        "C4"
      ],
      "testFirst": true,
      "checks": [
        {
          "cmd": "node --test plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/plan-coordinator/workflow/size.test.mjs plugins/productivity-tools/skills/plan-coordinator/workflow/gate.test.mjs plugins/productivity-tools/skills/plan-coordinator/workflow/slices.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node -e \"const s=require('fs').readFileSync('plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js','utf8').replace(/\\r\\n/g,'\\n').length;console.log('coordinator.js LF:',s);process.exit(s<=90392?0:1)\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/scripts/independence.test.mjs plugins/productivity-tools/scripts/encoding.test.mjs plugins/productivity-tools/scripts/copy-budget.test.mjs",
          "expect": "exit 0"
        }
      ],
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false
    }
  ],
  "evidence": [
    {
      "ac": "AC1",
      "kind": "test",
      "command": "grep -c 'E162' plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs && node --test --test-name-pattern 'E162' plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "test",
      "command": "grep -c 'E162' plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs && node --test --test-name-pattern 'E162' plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC3",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/plan-coordinator/workflow/size.test.mjs && node --test --test-name-pattern 'budget of 95000' plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC4",
      "kind": "test",
      "command": "node -e \"const s=require('fs').readFileSync('plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js','utf8').replace(/\\r\\n/g,'\\n').length;console.log('coordinator.js LF:',s);process.exit(s<=90392?0:1)\"",
      "external": false,
      "externalDedupe": null,
      "blq": null
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Em qual tarefa a cópia embutida da lib no coordinator.js é regenerada?",
      "decision": "Na tarefa 1, junto com a mudança da lib; a tarefa 2 só mexe no código próprio do coordinator.js.",
      "basis": "O teste 'embedded blocks are not stale' (size.test.mjs) falha se a lib muda sem a regeneração, e cada tarefa termina verde.",
      "alternative": "Regenerar só na tarefa 2.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Qual é a forma da função que substitui owningStep?",
      "decision": "findingGroups(state, issues) no bloco pure, devolvendo grupos { n, external, text } em ordem crescente, com n null para o grupo sem dono.",
      "basis": "A mesma lista serve ao carry, ao campo steps e ao texto agrupado da parada, e ser pura permite testar C4 sem montar uma execução.",
      "alternative": "Um Map de dono para achados, montado dentro do laço.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Qual é o texto da pergunta de parada e qual motivo vale quando há mais de um?",
      "decision": "the final review found problems <motivo>; no fix was dispatched; the person decides, com a precedência: sem dono, depois externo, depois 3 rodadas.",
      "basis": "A spec pede que a pergunta diga qual caso parou e deixa o texto ao plano; o campo findings já lista todos os grupos.",
      "alternative": "Listar todos os motivos na pergunta.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Os casos C1 e C4 ganham teste próprio além dos três nomeados na spec?",
      "decision": "Sim: um teste de execução para C1 com variante do plano two-waves montada no teste e um teste da função pura para C4.",
      "basis": "Os três testes da spec não distinguem o maior número do menor num arquivo compartilhado nem exercitam passo stopped ou skip.",
      "alternative": "Cobrir só os três testes nomeados.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Os achados de cada passo, guardados só em memória no mapa carry, precisam sobreviver a uma execução interrompida antes do relançamento do passo?",
      "decision": "Não; a limitação é aceita na tarefa 2. Se a execução parar entre o evento final-gate e o relançamento do dono de uma onda posterior, a retomada relança o passo sem os achados e a revisão final seguinte precisa achá-los de novo.",
      "basis": "A perda é limitada pelo teto de três rodadas da revisão final (custa uma delas), e persistir os achados gasta caracteres do coordinator.js que E163 e E164 precisam.",
      "alternative": "Gravar os achados de cada passo no progress.json e relê-los na retomada.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
