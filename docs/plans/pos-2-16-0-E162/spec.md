# Spec E162 -- Cada achado da revisão final vai ao passo que pode corrigi-lo, ou a execução para na primeira rodada

## Intenção

Hoje `owningStep` (`plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js:1224-1232`) devolve o menor número entre os passos que listam qualquer arquivo citado pela revisão final, e esse passo recebe todos os achados (`coordinator.js:1750-1754`), embora só possa editar os próprios arquivos. Resultado medido (SRC-01, E162): três revisões finais opus sem convergir. Esta entrega faz cada achado bloqueante ir ao passo `pass` de maior número que lista o arquivo, só com os seus achados (REQ-006), e faz a execução parar com `ask` na rodada em que aparece um achado sem arquivo, sem dono ou com dono externo, sem despachar correção nenhuma (REQ-007). O evento `final-gate --value defects` passa a aceitar uma lista de passos. O coordinator.js continua abaixo de 90.392 caracteres LF (REQ-005, DEC-002) e um `progress.json` da 2.15.2 continua retomável (REQ-013).

## Escopo

Dentro:

- `plugins/productivity-tools/lib/progress-state.mjs`: o tratador `final-gate` aceita `steps`.
- `plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js`: cópia embutida da lib regenerada com `embed.mjs`, dono por achado no bloco `<pure>` e roteamento no caso `final-gate` do laço.
- `plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs` (FT) e `plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs` (PGT): testes nomeados `E162`.
- `plugins/productivity-tools/skills/plan-coordinator/references/state.md` (ST): a linha do evento `final-gate`.

Fora:

- `plugins/productivity-tools/skills/plan-coordinator/scripts/progress.mjs` e `references/delegation-protocol.md`: o E159 os altera; o CLI já lê `--steps` em `apply` (`progress.mjs:376`, `progress.mjs:632-634`), então nada muda neles.
- Ressalvas de `DONE_WITH_CONCERNS` e achados menores no retorno (E163); revisão prévia e valores aceitos (E164).
- `lib/routing.mjs` (DEC-008); o filtro de `blockingIssues` (`coordinator.js:1208-1215`) não muda.
- Versões dos plugins, a pasta do roadmap e o arquivo de estratégia.

O que não fazer:

- Não subir o orçamento de 95.000 (`flow.test.mjs:887-890`) nem o teto de 120.000 (`size.test.mjs:17`) (DEC-002).
- Não pôr na lib nenhuma expressão regular com aspas, crase, chaves ou `//`: o leitor do `embed.mjs` não interpreta literais de regex (`plugins/productivity-tools/scripts/embed.mjs:25-26`).
- Não editar à mão o trecho embutido de `coordinator.js:18-748`; regenerar com `node plugins/productivity-tools/scripts/embed.mjs` e conferir com o `--check` dos 5 alvos listado em `.claude/rules/workflows-and-lib.md:12`.
- Não mudar o formato do `progress.json` (nenhum campo novo em `finalGate`, `steps` ou `run`).
- Nenhum caminho de pasta pessoal, nome de projeto privado ou id de sessão em arquivo algum: o repositório é público.

## Design

### AC1 -- cada passo recebe só os seus achados; sem dono ou externo param na hora

No bloco `<pure>` de `coordinator.js` (começa em `coordinator.js:17`), `owningStep` (`coordinator.js:1224-1232`) é trocado por uma função que agrupa os achados bloqueantes por dono. Para cada achado: sem `file`, vai ao grupo "sem dono"; com `file`, normalizado por `slash` como hoje, o dono é o maior `n` entre os passos com `status === 'pass'` cujo `files` casa pela regra atual (`f === x || f.endsWith('/' + x)`, `coordinator.js:1229`); sem passo `pass` que case, vai ao grupo "sem dono". Um dono com `external` verdadeiro marca o grupo como externo. A regra do maior número vem de REQ-006 e de SRC-01 (seção E162).

No caso `final-gate` do laço (`coordinator.js:1734-1759`), depois de `blockingIssues` (`coordinator.js:1745`): se houver grupo sem dono ou com dono externo, ou se `S.finalGate.rounds >= 3`, nada é despachado: `queue({ type: 'block', text: question })` e `stopWith('ask', { question, findings })` como hoje (`coordinator.js:1756-1758`), com `findings` agrupado por linhas `T<n>: ...`, `T<n> (external): ...` e `no owner: ...` (R3), cada grupo com o `issuesText` dos seus achados (`coordinator.js:1204-1206`). A pergunta diz qual dos casos parou. Senão, para cada dono, `carry.set(n, issuesText(seus achados))` (`carry` em `coordinator.js:1298`, lido por `takeCarry` em `coordinator.js:1501` quando o passo relança em `coordinator.js:1673`), e um único evento `queue({ type: 'final-gate', value: 'defects', steps: [donos em ordem], text })` com o texto agrupado cortado em 600 caracteres, como hoje (R1). O despacho das correções segue pelo laço existente: a onda recua (AC2) e cada passo reaberto relança com os seus achados quando a sua onda chega.

Testes em `flow.test.mjs`, com o revisor final simulado por `over.final` (`flow.test.mjs:204-205`), nomes vindos de SRC-01: `E162: findings in files of two steps go back to each step with only its own findings` (dois passos em ondas diferentes: cada prompt de implementer de correção traz só os achados do próprio passo e nenhum do outro; a segunda revisão final passa), `E162: a finding that no step owns stops at once and dispatches no fix` (um achado sem `file` e outro num arquivo que nenhum passo lista: status `ask` na primeira rodada, nenhuma chamada de implementer depois da revisão final, `findings` com `no owner:`) e `E162: a finding owned by an external step stops at once` (o fixture de passo externo de `withExternal`, `flow.test.mjs:448`, com achado num arquivo do passo externo: `ask` na primeira rodada, sem correção).

### AC2 -- final-gate defects com steps reabre cada passo e soma uma rodada

Em `lib/progress-state.mjs`, o tratador `'final-gate'` (`progress-state.mjs:533-557`) passa a aceitar `ev.steps` quando `ev.value === 'defects'`, resolvido por `psResolve(state, ev, true)` (`progress-state.mjs:219-231`). Cada passo da lista tem de estar `pass` e não ser externo; senão `wrong-status`, sem gravar nada; `step` e `steps` juntos são recusados com `unknown-step` (R2). Com a lista válida, `finalGate.rounds` soma 1 uma vez só, `lastVerdict` fica `defects`, cada passo passa por `psFailStep` (`progress-state.mjs:270-276`: volta a `pending` até 3 tentativas, senão fica retido) e `run.wave` recua para a menor onda entre os passos que voltaram a `pending`. O ramo de `step` (externo vai a `psStopStep`, comum a `psFailStep` e a onda do passo, `progress-state.mjs:550-555`) não muda. `applyEvent` já grava `steps` no histórico (`progress-state.mjs:734`). O CLI já aceita `apply <progress.json> final-gate --value defects --steps 2,4` (`progress.mjs:19`, `progress.mjs:632-634`).

`references/state.md:47` passa a dizer: `final-gate --value pass|defects|skip [--step n | --steps n,..]`, `defects` com `--steps` reabre cada passo `pass` não externo da lista como falha, soma uma rodada e recua a onda para a menor deles. Só acréscimo de texto na linha, para juntar sem conflito com o E160 (DEC-010).

Testes em `progress.test.mjs`, ao lado de `final-gate pass completes the run` (`progress.test.mjs:405-420`): `E162: final-gate defects with steps reopens each step and counts one round` (dois passos de ondas diferentes: ambos `pending`, `rounds` 1, `run.wave` a menor; um passo externo ou não `pass` na lista é recusado) e `E162: the single-step event and a 2.15.2 state keep working` (um estado literal com só os campos que a 2.15.2 grava, `finalGate` com `status`, `rounds` e `lastVerdict` como em `state.md:20` e histórico com `step`, recebe o evento de um passo e o de lista e segue para `next`). O nome do segundo teste também cobre REQ-013, como pede SRC-01 (critério 5 da seção de sucesso).

### AC3 -- testes de tamanho e de orçamento continuam verdes

`size.test.mjs` confere as funções embutidas contra as da lib e o teto de 120.000; o teste `budget of 95000` está em `flow.test.mjs:887-890`. Regenerar a cópia embutida depois de editar a lib (`embed.mjs`) mantém os dois verdes; o `--check` dos 5 alvos (`.claude/rules/workflows-and-lib.md:12`) sai 0 e os outros 4 alvos não mudam, porque só `progress-state.mjs` muda e só o coordinator.js o embute.

### AC4 -- coordinator.js até 90.392 caracteres LF

Hoje o coordinator.js tem 85.431 caracteres LF (medido depois do E161, `.claude/rules/workflows-and-lib.md:15`). A mudança de SRC-01 foi estimada em cerca de 900 caracteres no laço mais o trecho da lib embutido sem comentários; o alvo de projeto é crescer no máximo 1.500, deixando ao menos 3.400 para E163 e E164. Os comentários novos na lib não contam (são retirados pelo `comments="strip"`); os do coordinator.js contam, então ficam curtos. A medida é o comando do critério.

## Deixado para o plano

- Divisão em duas tarefas, como no card: lib com PGT e ST; coordinator.js com FT, depois da primeira.
- Fixture exato do estado da 2.15.2 (literal no teste ou construído pelos auxiliares de `progress.test.mjs`), desde que não tenha campo que só a 2.16.0 ou depois grava.
- Montagem do fixture de dois passos em ondas diferentes no `flow.test.mjs` e do passo externo com arquivo.
- Texto exato da pergunta de parada, em inglês como o resto do coordinator.js.

```json data
{
  "schema": "spec/1",
  "id": "E162",
  "title": "Cada achado da revisão final vai ao passo que pode corrigi-lo, ou a execução para na primeira rodada",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dados achados em arquivos de dois passos, um achado sem dono e um de passo externo, quando a revisão final devolve defeitos, então cada passo recebe só os seus e os casos sem dono ou externos param na hora sem correção. {verify: test; evidence: grep -c 'E162' plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs && node --test --test-name-pattern 'E162' plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dado final-gate defects com steps, quando aplicado, então reabre cada passo e soma uma rodada; o evento de um passo e um estado da 2.15.2 continuam funcionando. {verify: test; evidence: grep -c 'E162' plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs && node --test --test-name-pattern 'E162' plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs}"
    },
    {
      "id": "AC3",
      "text": "Dado o coordinator.js alterado, quando os testes de tamanho e de orçamento rodam, então continuam verdes (regressão, verde hoje). {verify: test; evidence: node --test plugins/productivity-tools/skills/plan-coordinator/workflow/size.test.mjs && node --test --test-name-pattern 'budget of 95000' plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs}"
    },
    {
      "id": "AC4",
      "text": "Dado o coordinator.js depois do E162, quando se mede em LF, então não passou de 90.392 (SRC-01, critério de sucesso 4; verde hoje). {verify: test; evidence: node -e \"const s=require('fs').readFileSync('plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js','utf8').replace(/\\r\\n/g,'\\n').length;console.log('coordinator.js LF:',s);process.exit(s<=90392?0:1)\"}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "O coordinator.js manda step quando há um só dono e steps quando há vários, ou sempre steps?",
      "decision": "Sempre steps, mesmo com um dono; a lib continua aceitando step para o CLI e para estados antigos.",
      "basis": "Um só caminho no laço gasta menos caracteres do orçamento (REQ-005) e o ramo de step na lib (progress-state.mjs:550-555) segue coberto pelo teste do evento de um passo.",
      "alternative": "Mandar step com um dono e steps com vários, mantendo o histórico igual ao de hoje no caso comum.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "O que final-gate defects faz com uma lista que traz passo externo, passo fora de pass, número repetido ou step junto com steps?",
      "decision": "Recusa sem gravar: passo externo ou fora de pass dá wrong-status, step e steps juntos dão unknown-step; número repetido conta uma vez.",
      "basis": "SRC-01 define steps como lista de passos pass não externos; passo externo segue pelo ramo de step, que o para (progress-state.mjs:550-551); recusar mantém o estado coerente e o coordinator.js nunca manda esses casos.",
      "alternative": "Aceitar passo externo na lista e pará-lo como no ramo de step.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Em que língua vão os rótulos dos achados agrupados na parada ask?",
      "decision": "Em inglês, como o resto do coordinator.js: T<n>:, T<n> (external): e no owner:.",
      "basis": "Todas as perguntas e textos de parada do coordinator.js estão em inglês (por exemplo coordinator.js:1756); o exemplo em português de SRC-01 descreve o agrupamento, não fixa o texto.",
      "alternative": "Usar literalmente sem dono: como no exemplo de SRC-01.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "O E162 atualiza o número medido do coordinator.js em .claude/rules/workflows-and-lib.md?",
      "decision": "Não; o número ali é dado como aproximado e quem fecha a fase B mede de novo.",
      "basis": "O critério 4 mede o arquivo diretamente; mexer na regra em cada card da fase B só cria conflito entre E162, E163 e E164.",
      "alternative": "Atualizar o número a cada card.",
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
      "input": "Dois achados no mesmo arquivo, listado por dois passos pass (T2 e T4).",
      "expected": "Os dois vão a T4, o de maior número; T2 não é reaberto."
    },
    {
      "id": "C2",
      "input": "Achados de dois passos em ondas diferentes (T1 na onda 1, T4 na onda 3).",
      "expected": "Um evento com steps [1, 4], rounds soma 1, run.wave volta a 1; T4 relança com os seus achados quando a onda 3 chega."
    },
    {
      "id": "C3",
      "input": "Na mesma revisão, um achado de T2 e um achado sem arquivo.",
      "expected": "Nenhuma correção é despachada; a parada ask lista T2: e no owner: com os seus achados."
    },
    {
      "id": "C4",
      "input": "Arquivo listado só por um passo stopped ou skip.",
      "expected": "Conta como sem dono e a execução para na rodada."
    },
    {
      "id": "C5",
      "input": "Passo da lista que já tem 3 tentativas.",
      "expected": "psFailStep o retém com entrada manual aberta; os outros da lista voltam a pending."
    }
  ]
}
```
