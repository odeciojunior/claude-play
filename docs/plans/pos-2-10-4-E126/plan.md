# Plano E126 -- Retomada barata

Spec: `spec.md` desta pasta. Base: `release/pos-2.10.4` (`d14405e8`, já com E122, E127, E129, E123, E124 e E125). Execução no worktree `../claude-play-wt/E126`, branch `feat/pos-2-10-4-E126`, modo Agent: um implementador por tarefa com prova vermelha antes e verde depois, revisão por tarefa e revisão final. Os caminhos abaixo são relativos a `plugins/productivity-tools/skills/roadmap-release/`, salvo os que começam por `docs/` ou `plugins/`.

Medidas na base:

| O quê | Valor | Como foi medido |
|---|---|---|
| `workflow/roadmap-release.js` | 254.383 caracteres LF (teto do card: 254.433, R5; limite de `size.test.mjs`: 255.000) | contagem do texto com LF |
| Discovery do roadmap real (`--ref release/pos-2.10.4`) | 11 fatias hoje; 4 com a compactação | protótipo descartável fora da árvore; a Tarefa 1 repete a medida sobre a implementação |
| Rótulos no executor simulado, discovery de uma fatia | C1 33, C1b 31, C2 13, iguais aos da spec | protótipo descartável |
| Testes existentes que mudam com `--compact` em `discCmd` | só `E120 T1: paridade das leituras de varias fatias` (hash `E120_PROMPTS`, `workflow/flow.test.mjs:8338`) | suíte `plugins/**/*.test.mjs` rodada numa cópia com a flag: 1 falha |

Os testes de E119, E124 e E125 em `flow.test.mjs`, o `E120 T1: retomada` e os de `preflight.test.mjs` passaram sem edição nessa cópia. Os que citam o comando discover (`flow.test.mjs:829-848`, `:895`, `:2897`) usam expressões que a flag não quebra. Nenhum teste é removido.

## Tarefas

### Tarefa 1: Opção --compact no preflight.mjs discover

Arquivos: `scripts/preflight.mjs` e `scripts/preflight.test.mjs`.

Interface:

- `export function compactCard(card, vocab)`, pura, logo depois de `codeWord` (`scripts/preflight.mjs:649-654`). `vocab` tem `integratedStatuses`, `deliverableStatuses` e `discardedStatus` (o próprio `data` da discovery serve). A palavra do segmento de código sai de `codeWord(card.status)`, dentro da função.
- Card fora de candidatura (R2 da spec), em um de dois casos: `onTarget` verdadeiro e a palavra em `integratedStatuses` ou igual a `deliverableStatuses[4]`; ou `mergeFound` falso, a célula com pelo menos um segmento e todo segmento de `parseStatusSegments(card.status)` igual a `discardedStatus` (padrão `discarded`). Célula vazia não conta como descartada. O caso do descarte não usa `codeWord`.
- Card fora de candidatura: devolve um objeto novo só com `id`, `deps`, `status`, `onTarget`, `mergeFound`, `mergeSha`, `acceptance: []` e `acceptanceOmitted: true` (R3). Qualquer outro card: devolve o mesmo objeto recebido.
- `discoverRoadmap` (`:675`) recebe `compact` nas opções e, quando verdadeiro, passa os cards montados em `:717-747` por `compactCard` antes de devolver `data` (`:748-762`). Sem a opção, a saída é a de hoje.
- `discoverCli` (`:1134-1164`): `--compact` é flag sem valor, retirada de `argv` antes do laço de pares (`:1140-1143`); o comentário (`:1134`) e a linha de uso (`:1138`) passam a citá-la. Vale com e sem `--slice`; `sliceEnvelopes` (`:1156`) e o digest (`:1163`) cobrem os dados já compactados. `changedBetweenSlices` (`:1158`) não muda.

Testes primeiro, no fim de `preflight.test.mjs`, nomes com prefixo `E126`, reaproveitando `discRepo`, `disc`, `discCli`, `panelEdit` (`:930-942`), `commitState` (`:1225`) e `bigBlockers` como modelo de edição do fixture:

1. `discoverRoadmap` com `compact: true` num repositório com um card integrado no alvo, um na-branch no alvo (célula `on-branch` e o SHA de um commit já feito na terceira coluna do painel) e um descartado: as chaves de cada um são exatamente as oito de R3, com `acceptance` vazio e `acceptanceOmitted` verdadeiro, e `status`, `deps`, `onTarget`, `mergeFound` e `mergeSha` iguais aos da leitura sem a opção.
2. Ficam completos (`deepStrictEqual` com a leitura sem a opção, ou o mesmo objeto devolvido por `compactCard`): integrado com `onTarget` falso, bloqueado, em execução, na-branch com `onTarget` falso, em execução com `mergeFound` e `onTarget` (merge interrompida, C3), célula `code: discarded; docs: executing` com e sem `mergeFound` (C6), descartado com `mergeFound` e célula vazia. Também ficam completas as células `Code: integrated` e `código: integrated` com `onTarget`: `codeWord` só reconhece o rótulo `code` exato (`parseStatusSegments` não muda a caixa), enquanto o `cardStatus` do workflow (`workflow/roadmap-release.js:255-270`) aceita os dois; a divergência é segura, porque o card sai completo, e não se muda `codeWord`.
3. `discoverCli` real num roadmap com muitos cards terminados: o fixture ganha cards `E4` em diante (blocos `roadmap:card` com critérios acrescentados em `strategy.md` e linhas `integrated` no painel de `state.md`, cerca de 24). `--compact --slice 0` informa `slices` menor que a mesma chamada sem a flag; o teste registra os dois números com `t.diagnostic`.
4. `--compact --slice k`, para todo `k`: `checkSlice` aceita cada envelope e a junção é igual a `canon(disc(root, { compact: true }))`; `--compact --slice <slices>` sai com código 1 (C4). Sem `--slice`, o `digest` é o `fnv1a` de `canon({ nonce, data })` sobre os dados compactados.
5. Sem a flag, a saída é a de hoje: `discoverRoadmap` sem `compact` mantém `title` e `onTargetEvidence` no card terminado; os testes atuais (`:944-1110`) seguem sem edição.

Prova vermelha: rodar `preflight.test.mjs` antes da implementação (falha na importação de `compactCard` e em `bad argument: --compact`). O último check mede a estimativa da spec no roadmap real; o implementador informa a linha impressa no relatório da tarefa. Esse último check precisa do histórico real (um worktree do repositório com a ref local `release/pos-2.10.4`); em outro lugar (cópia sem a ref, clone raso, contêiner sem o histórico) ele falha sem que isso signifique defeito. Referência: fatias de 11 para 4, dados de 21.357 para 7.544 caracteres, 24 de 27 cards compactados.

Commit: `feat(productivity-tools): E126, discover --compact nos cards fora de candidatura`, com a linha `Co-Authored-By` da sessão.

### Tarefa 2: O workflow pede a discovery compacta

Arquivos: `workflow/roadmap-release.js` e `workflow/flow.test.mjs`.

No `.js`, uma só mudança: em `discCmd` (`workflow/roadmap-release.js:1745`), acrescentar `!A.force && '--compact'` como último item da lista que passa por `filter(Boolean)` (R4). O `--slice` continua anexado depois, em `:1750`. São 25 caracteres: 254.408 no total. Nada mais muda no arquivo; `release-specplan.js` não muda. Se passar de 254.433, compensar no mesmo `.js`, sem tirar teste e sem subir limite; se não der, parar e registrar.

Testes primeiro, em `flow.test.mjs`, seção `E126` no fim do arquivo:

- Importar `compactCard` junto de `commitTrailerOf` (`:10`).
- Fixture `E126_OTHERS`: 18 cards fora de candidatura além do E1, feitos sobre `card()` (`workflow/fixtures/flow-exec.mjs:25`), cada um com `title`, `phase`, `track`, `priority`, `reqs`, `critical`, `criticalMissing`, `mergeCommit`, `mergeSha`, `onTargetEvidence` e de 3 a 5 critérios com marca `{verify: ...}`; misturar `integrada` com `onTarget`, `e` (na-branch do mock, `flow-exec.mjs:306`) com `onTarget` e `discarded` sem merge. A rodada base entrega os cards completos. A rodada nova fica presa à flag: o `over` grava o último prompt de discovery (`if (isDisc(l)) lastDisc = p`, devolvendo `undefined`) e `cards` é passado como função que devolve `E126_OTHERS.map((c) => compactCard(c, vocab))`, com `vocab` igual ao do mock, só quando `lastDisc` casa com `/ --compact(?!\S)/`, e os 18 completos caso contrário (em `flow-exec.mjs`, `over` é chamado em `:304`, antes de `cards()` em `:306`). O teste afirma que os 18 saíram compactados na rodada nova, para não passar vazio. Os mocks da discovery não mudam.
- Teste do critério 1, os mesmos passos para cada caminho, `deliverables: ['E1']`:
  - base: `card('E1')`, execução nova;
  - C1: `both(<progress com a tarefa 1 feita: { head: 'a1', clean: true, done: [{ n: 1, firstParent: 'h0', last: 'a1' }] }>, withSync(RUN_REC, 'abc1234'))`, com `withSync` e `RUN_REC` de `:5623-5631`;
  - C1b: o mesmo com `FINAL_REC` (`:5630`, como `resumeFinal` em `:5855`);
  - C2: `unfinished()` (`:420`);
  - C3: `staleResume` (`:6080`). Ele ganha o parâmetro `extra = () => []`, função do último prompt de discovery que devolve os cards acrescentados a `cards` e fora de `deliverables`: o `over` do helper grava o prompt e `cards` passa a ser uma função que chama `extra(lastDisc)`. A rodada base devolve os completos; a nova decide pela flag, como acima. `others` não muda e os chamadores atuais seguem iguais. Passar `first: await staleRun()` uma vez às duas rodadas.
- Em cada caminho: o número de rótulos `discovery-slice<k>` diminui; o total diminui; os rótulos fora de `isDisc` (`flow-exec.mjs:193`) são iguais e na mesma ordem; `r.results[0]` tem os mesmos `merged`, `error` e `failKind`.
- Os números medidos ficam fixados numa tabela do teste (fatias de discovery antes e depois, total antes e depois, por caminho) e são impressos com `t.diagnostic`. O teste afirma também que a rodada base tem pelo menos 3 rótulos de discovery, em todo caminho. Referência medida na revisão do plano, com cards de cerca de 1.100 caracteres: discovery de 8 para 2 chamadas (C3 de 9 para 2); totais base 46 para 40, C1 40 para 34, C1b 38 para 32, C2 20 para 14, C3 12 para 5. Os números da rodada base crescem com o tamanho dos cards (com 1.142 caracteres, o protótipo deu base 48 para 40 e discovery 10 para 2); os da rodada nova não mudaram entre as duas medidas. Diferença para a referência não é falha: fixar o medido e informar no relatório da tarefa; falha é não haver redução.
- Flag no comando: todo prompt de discovery (rótulos `isDisc`) casa com `preflight\.mjs" discover .* --compact(?!\S)`; com `args: { force: true, mode: 'dry-run' }` nenhum traz `--compact` (C1).
- Veto sobre card compactado (C5): com `discOver: { donot: [...] }` e `discovery-donot` respondendo um `affects` com o id de um card compactado, o prompt lista esse id sem título e o E1 continua mesclando.
- `E120_PROMPTS` (`:8335-8338`): antes de gravar, conferir que o sha256 dos mesmos prompts com ` --compact` removido é igual ao hash antigo (assim só a flag mudou) e informar o resultado no relatório; gravar o hash novo depois de ver a falha, com uma linha de comentário dizendo que o E126 o gravou de novo porque o comando da discovery ganhou `--compact`. Nenhum rótulo, modelo ou esforço de `E120_HAPPY`, `E120_CACHED` ou `E120_LIVE` muda.

Prova vermelha: antes da edição do `.js`, falham o teste da flag no comando e a comparação de rótulos de cada caminho, porque sem `--compact` no prompt a rodada nova recebe os cards completos e as contagens ficam iguais às da base; informar as duas falhas no relatório.

Os testes que valem para os arquivos tocados estão nos checks: `size.test.mjs`, `discovery-slices.test.mjs`, `copy-budget.test.mjs` (em `plugins/productivity-tools/scripts/`), a suíte inteira (que tem os testes estáticos do E124, `independence.test.mjs` e `encoding.test.mjs`), a conferência do embed no `.js`, o lint do plugin e `claude plugin validate`.

Commit: `feat(productivity-tools): E126, a retomada lê a discovery compacta`, com a linha `Co-Authored-By` da sessão.

### Tarefa 3: Rótulos por caminho de retomada (fatia 1, cortável)

Arquivo: `workflow/flow.test.mjs`. Cortada se atrasar a Tarefa 2; o critério 1 não depende dela. Um corte se registra neste plano, como no E125.

Um teste na seção `E126` fixa os rótulos de hoje, com os mesmos arranjos da Tarefa 2 e sem os 18 cards (discovery de uma chamada):

- C1: a lista de 33 rótulos da seção "Lista por caminho de retomada" da spec;
- C1b: a mesma sem `E1:test-integrity` e `E1:final-1-r1` (31);
- C2: a lista de 13 rótulos da spec;
- C3 (`staleResume`): `discovery preflight E1:setup report`, sendo `E1:setup` o último antes da parada;
- C4: `exec` com `args: extArgs` e `over: both(planSetup({ taskCommits: 1, committedTasks: [1], nativeSpec: true, nativePlan: true }), withPlan(ext1, launchOpen))` (`:1111`, `:1662`, `:2388`, `:5001`). Depois do `E1:progress` vem a leitura `E1:resume-review-log`, e só então a parada: `discovery preflight E1:setup E1:spec-load1 E1:spec-review1 E1:plan-load1 E1:plan-review1 E1:status-d E1:status-d-read E1:progress E1:resume-review-log E1:status-blocked E1:status-blocked-read report`, na ordem medida no protótipo; nenhum rótulo `E1:t1:`.

O teste passa na primeira execução porque documenta o comportamento atual. Conferir que ele não é vazio: trocar um rótulo esperado, ver falhar e desfazer. Se um rótulo medido divergir desta lista, não ajustar o código: registrar a diferença no relatório e fixar o medido só se a diferença vier do arranjo do teste.

Commit: `test(productivity-tools): E126, rótulos por caminho de retomada`, com a linha `Co-Authored-By` da sessão.

## Notas de integração

- Depois da última tarefa: revisão final da branch e, antes de integrar, o G7 (gate em contêiner) e a conferência de G2 a G6 (DEC-024), passos do orquestrador.
- `SKILL.md`, `references/operator.md` e `plugins/productivity-tools/lib/` não mudam; por isso não há teste de comportamento de skill nem regeneração do embed. Se alguma tarefa precisar mudar o comportamento descrito em `SKILL.md` ou `operator.md`, o teste de comportamento de `.claude/rules/skills.md` é passo do orquestrador; se `lib/` mudar, `embed.mjs` nos cinco alvos de `.claude/rules/workflows-and-lib.md`.
- A medida paga fica no lote do E128 (REQ-027): a única mudança em chamada contada é a linha de comando da discovery.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E126",
  "title": "Retomada barata",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-10-4/",
  "constraints": [
    "roadmap-release.js termina o card com no máximo 254.433 caracteres LF (mede 254.383 antes); release-specplan.js não muda; nenhum limite de size.test.mjs ou discovery-slices.test.mjs sobe.",
    "Nenhuma chamada muda model, effort, agentType nem label; nenhuma chamada nova; só a linha de comando da discovery ganha --compact.",
    "A compactação acontece no script antes de assinar; nenhum agente calcula digest.",
    "E122, E123, E125 e E129 não quebram; nenhum teste é removido.",
    "Cada tarefa que muda código tem prova vermelha antes e verde depois; cada commit deixa a suíte verde, e o workflow não pede uma flag que o script ainda não aceita.",
    "Cada tarefa toca no máximo 4 arquivos; commits atômicos type(scope): description com a linha Co-Authored-By da sessão.",
    "Sem bump de versão, sem push, sem tag; o repositório é público: só caminhos relativos e nenhum dado privado em texto commitado; AGENTS.md é link simbólico e não se edita.",
    "Comandos que podem esperar stdin rodam com < /dev/null.",
    "Não editar a pasta do roadmap."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "Opção --compact no preflight.mjs discover",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/scripts/preflight.mjs"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "compactCard(card, vocab) -> card",
        "preflight.mjs discover --compact"
      ],
      "consumes": [],
      "covers": [
        "AC1",
        "C2",
        "C3",
        "C4",
        "C6"
      ],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": {
        "ambiguity": 0,
        "reasoning": 1,
        "blast": 1,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs plugins/productivity-tools/scripts/copy-budget.test.mjs < /dev/null",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test \"plugins/**/*.test.mjs\" \".claude/hooks/*.test.mjs\" \"tools/**/*.test.mjs\" < /dev/null",
          "expect": "exit 0"
        },
        {
          "cmd": "{ node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools && claude plugin validate plugins/productivity-tools; } < /dev/null",
          "expect": "exit 0"
        },
        {
          "cmd": "node -e \"const {execFileSync}=require('node:child_process');const run=(f)=>JSON.parse(execFileSync(process.execPath,['plugins/productivity-tools/skills/roadmap-release/scripts/preflight.mjs','discover','--repo','.','--roadmap','docs/plans/roadmap-pos-2-10-4/','--ref','release/pos-2.10.4','--prefix','feat/','--nonce','m','--slice','0',...f],{encoding:'utf8'})).slices;const a=run([]),b=run(['--compact']);console.log('slices '+a+' -> '+b);process.exit(b<a?0:1)\" < /dev/null",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 2,
      "title": "O workflow pede a discovery compacta",
      "deps": [
        1
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "discCmd com --compact quando args.force é falso",
        "E126_OTHERS e staleResume({ extra }) em flow.test.mjs"
      ],
      "consumes": [
        {
          "task": 1,
          "sig": "compactCard(card, vocab) -> card"
        },
        {
          "task": 1,
          "sig": "preflight.mjs discover --compact"
        }
      ],
      "covers": [
        "AC1",
        "AC2",
        "C1",
        "C5"
      ],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": {
        "ambiguity": 0,
        "reasoning": 1,
        "blast": 1,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/discovery-slices.test.mjs plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs plugins/productivity-tools/scripts/copy-budget.test.mjs < /dev/null",
          "expect": "exit 0"
        },
        {
          "cmd": "node -e \"const n=require('node:fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js','utf8').replace(/\\r\\n/g,'\\n').length;console.log(n);process.exit(n<=254433?0:1)\" < /dev/null",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js < /dev/null",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test \"plugins/**/*.test.mjs\" \".claude/hooks/*.test.mjs\" \"tools/**/*.test.mjs\" < /dev/null",
          "expect": "exit 0"
        },
        {
          "cmd": "{ node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools && claude plugin validate plugins/productivity-tools; } < /dev/null",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 3,
      "title": "Rótulos por caminho de retomada (fatia 1, cortável)",
      "deps": [
        2
      ],
      "files": {
        "create": [],
        "modify": [],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs"
        ]
      },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": [
        "AC2"
      ],
      "testFirst": {
        "exempt": "conformidade: fixa os rótulos que as retomadas já produzem, e o teste passa na primeira execução"
      },
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": {
        "ambiguity": 0,
        "reasoning": 0,
        "blast": 0,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs < /dev/null",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test \"plugins/**/*.test.mjs\" \".claude/hooks/*.test.mjs\" \"tools/**/*.test.mjs\" < /dev/null",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools < /dev/null",
          "expect": "exit 0"
        }
      ]
    }
  ],
  "evidence": [
    {
      "ac": "AC1",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "human",
      "command": null,
      "external": false,
      "externalDedupe": null,
      "blq": null
    }
  ],
  "rulings": [
    {
      "id": "R8",
      "question": "Qual a assinatura da função exportada de preflight.mjs?",
      "decision": "compactCard(card, vocab), que calcula codeWord(card.status) por dentro e devolve o mesmo objeto quando o card é candidato.",
      "basis": "A spec deixa nome e assinatura para o plano; assim o teste do workflow aplica a regra aos cards do mock sem exportar codeWord (preflight.mjs:649).",
      "alternative": "compactCard(card, word, vocab), com a palavra calculada por quem chama.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R9",
      "question": "Como o plano trata os números que a spec dá como estimativa?",
      "decision": "A Tarefa 1 mede as fatias no roadmap real por um check que exige redução; a Tarefa 2 fixa no teste os números medidos por caminho e informa a diferença para a estimativa.",
      "basis": "Os totais dependem do tamanho dos 18 cards do fixture, e o roadmap real muda a cada card; o critério pede redução, não um número.",
      "alternative": "Exigir os números exatos da spec.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R10",
      "question": "Em que ordem ficam a fatia 1 e a fatia 2?",
      "decision": "A fatia 2 vem primeiro (Tarefas 1 e 2, script antes do workflow) e a fatia 1 é a Tarefa 3, cortável.",
      "basis": "A fatia 1 é cortável e o critério 1 não depende dela; o workflow só pode pedir a flag depois que o script a aceita.",
      "alternative": "Fatia 1 como primeira tarefa.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R11",
      "question": "Qual rótulo marca a parada de C4 no teste da fatia 1?",
      "decision": "A lista inteira medida, em que a última leitura antes da parada é E1:resume-review-log, logo depois de E1:progress.",
      "basis": "roadmap-release.js:2555-2573 lê o log antes de testar a tarefa externa em dúvida quando há sinal de execução anterior; a spec diz que C4 para depois do progress.",
      "alternative": "Afirmar E1:progress como último rótulo, o que falharia com o código atual.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
