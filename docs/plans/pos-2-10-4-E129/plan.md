# Plano E129 -- Medida antecipada da retomada acha o prep que a parada gravou

Spec: `spec.md` desta pasta. As âncoras da spec foram medidas antes do E122; as deste plano foram reconferidas em `release/pos-2.10.4` (`d74c5284`).

| Âncora na spec | Posição atual |
|---|---|
| `roadmap-release.js:2465` (agente que registra spec e plano) | `roadmap-release.js:2505-2506` |
| `recAt` (`:2370`), que agora aceita `at` | `roadmap-release.js:2410` |
| `recordCmd` e `CMD_CAP` (`:1065-1075`) | `roadmap-release.js:1087-1097` |
| `recordedBaseline` (`:1076-1079`, `:1892`) | `roadmap-release.js:1098-1101`, `:1914` |
| `prepNow` e `prepRun` (`:1924`) | `roadmap-release.js:1945-1946` |
| `persistReviews` (`:2076-2093`) | a partir de `roadmap-release.js:2102` |
| leitura de `record` no setup (`:2378`) | `roadmap-release.js:2402-2424` |
| `preflight-early` (`:1687-1699`) | `roadmap-release.js:1708-1721` |
| `run-record.mjs` `prep` e `baseline` | `run-record.mjs:103-112`, a partir de `:147` |
| testes `E102 AC1` em `flow.test.mjs` | `flow.test.mjs:7088-7114` |

## Tarefas

### Tarefa 1: Caracterizar no run-record a sequência parada e retomada

Só testes, em `plugins/productivity-tools/scripts/run-record.test.mjs`, ao lado de `E99` e `E102` (`run-record.test.mjs:203-254`), com `makeRepo`, `rr`, `run`, `payload` e `prepPath` que já existem. `run-record.mjs` não muda. São testes de caracterização: passam na primeira execução.

- `E129 AC1`: criar `git branch alvo` no commit base antes do `approve` (o `approve` avança só a branch atual); um prep verde (array `baseline.gates`, todos com `exit: 0`) com `targetHead` igual a `git rev-parse alvo`, e `<target>` igual a `alvo`. `approve` com `prep` na branch do card grava só o `run.json`: `baseline <repo> <target> <gatesKey>` sem pares sai 1. Depois `prep` com o mesmo payload: a mesma consulta sai 0 e imprime o prep.
- `E129 AC2`: com o arquivo gravado por `prep`, `baseline` sem pares sai 1 com stdout vazio em três casos separados: outro `gatesKey`; commit novo em `alvo` depois da gravação (`git checkout alvo` + `commitFile`, depois voltar); base com um portão de `exit: 1`.
- `E129 C3`: dois `prep` com o mesmo `gatesKey` e `targetHead` diferentes: vale o último; a consulta no alvo do primeiro sai 1 e no alvo do segundo imprime o segundo.

Commit da tarefa: `test(productivity-tools): E129, run-record acha o prep da parada na retomada`.

### Tarefa 2: A parada grava também o prep do diretório git comum

Primeiro os testes em `flow.test.mjs`, depois do bloco E102 (`flow.test.mjs:7088-7121`); rodar `node --test --test-name-pattern=E129 plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs < /dev/null` e ver exatamente 3 falhas antes de tocar no workflow. Reusar `earlyRun`, `earlyOf`, `callOf`, `recordedPre`, `recordedSetup`, `RUN_REC`, `fullHeadReread`, `payloadOf`, `prepCmdOf`, `prepOf`, `gatesKeyOf`, `both`, `bigPre`, `bigRed` e `withSync`.

- `E129 AC1` (parada e retomada): a parada é `earlyRun({ also: fullHeadReread() })`, com spec e plano feitos. No prompt de `E1:progress` aparecem, nesta ordem, o `approve ... spec,plan` e o `run-record.mjs" prep "/r"`, cada um seguido de `(ignore a failure)` e o segundo introduzido por `then, as a separate command:`. O payload do `prep` tem `gatesKey` igual a `gatesKeyOf()`, `targetHead` igual a `FULL('abc1234')` e a `baseline.headSha`. A retomada é uma segunda invocação com `also: both(recordedSetup(RUN_REC), recordedPre(JSON.stringify(<payload do prep da parada>)))` (`earlyRun` aceita só um `also`) e um `early` que só responde `{ skipped: true }` quando o prompt contém `run-record.mjs" baseline "/r" <alvo entre aspas por PURE_X.shq> <gatesKey do payload>`. O `early` responde `earlyOf(gm('abc1234'))` quando o prompt não casa. Asserir: o repositório e o `gatesKey` do `prep` da parada são os consultados no `preflight-early` da retomada; o prompt de `preflight` contém `run-record.mjs" baseline` e não contém `(skip: the gates were measured before the discovery)`; os três primeiros rótulos são `preflight-early`, `discovery`, `preflight`; nenhum rótulo `preflight:reread-g*`; nenhuma ação `preflight:*`; o `E1:progress` da retomada começa por `Run first: node "<RR_PATH>" prep "/r"` e não tem `approve`.
- `E129 C4` (retomada que refaz só o plano): `recordedSetup({ schema: 'run/1', spec: { spec: SB } })`. O prompt de `E1:progress` traz o `approve ... spec,plan` e, depois dele, o `run-record.mjs" prep`. Este teste fica vermelho se a condição `specSkip && planSkip` virar `specSkip || planSkip` ou se o comando novo sair.
- `E129 C2` (prep acima de `CMD_CAP`): mesma montagem de `E37 T8 (S3-30, C4)` (`flow.test.mjs:6084-6087`, base vermelha grande). O prompt de `E1:progress` tem o `approve ... spec,plan`, não tem `run-record.mjs" prep`, e `results[0].concerns` tem exatamente uma linha que casa `run record: prep file left out, the prep command had (\d+) characters, above CMD_CAP; the next run measures the baseline again`, com o número maior que 6000.

Depois a implementação em `roadmap-release.js`, só junto de `:2505`:

- uma função local, antes de `const prog`, com assinatura `withPrep(first) -> string`: monta `prepRun()` (`roadmap-release.js:1946`); se o comando tem no máximo `CMD_CAP` (`:1088`) caracteres, devolve `first`, seguido de `(ignore a failure), then, as a separate command:` e do comando; senão faz `out.concerns.push` da frase exata do teste C2 e devolve só `first`;
- em `:2505`, o ramo `recAt('spec,plan')` passa por `withPrep`; o ramo `specSkip && planSkip ? prepRun()` fica como está; o `(ignore a failure)` que já fecha a frase vale para o último comando.

Não juntar os dois comandos com `&&` ou `;`, não criar chamada de agente, não mudar `recAt`, `recordCmd`, `prepRun`, `persistReviews`, `preflight-early`, `coordinator.js`, `release-specplan.js`, `lib/` nem `run-record.mjs`. Sem guarda nova de `MODE` ou `pre.baseline` (R1). A frase do `concern` não pode começar por `run record: prep left out`, que é a chave de deduplicação do corte do `approve` (`roadmap-release.js:2410`).

Orçamento: o arquivo mede 249.993 caracteres LF antes; o teto deste card é 250.450 (R3). Se passar, encurtar o código; se ainda passar, mover texto para um script não embutido antes de usar a folga dos 255.000.

Commit da tarefa: `feat(productivity-tools): E129, a parada grava o prep que a medida antecipada lê`.

### Tarefa 3: Caracterizar o prep que não serve e a parada sem base, e conferir o repositório

Só testes em `flow.test.mjs` (passam na primeira execução) e a conferência final.

- `E129 AC2`: partir do payload do `prep` gravado por uma parada simulada (como em `E129 AC1`). Um auxiliar do teste responde ao `preflight-early` como `baseline` sem pares responderia: `{ skipped: true }` só se o `gatesKey` consultado no prompt é o do payload, o `targetHead` é a ponta simulada do alvo e todo portão tem `exit: 0`; senão `earlyOf(gm(<ponta>))`. Três casos: payload com outro `gatesKey`; ponta do alvo diferente do `targetHead`; payload com um portão de `exit: 1`. Em cada um: o prompt de `preflight-early` consulta `run-record.mjs" baseline`, a resposta não é `skipped`, e o prompt de `preflight` contém `(skip: the gates were measured before the discovery)` e não consulta `baseline` (como em `flow.test.mjs:7123-7141`). Um caso de controle com o payload intacto responde `skipped`, para o auxiliar não passar por recusar tudo. A recusa real dos três casos é provada contra o script na Tarefa 1; este teste só fixa que uma recusa leva à medida, e não substitui a prova da Tarefa 1.
- `E129 C1`: em `args: { mode: 'plan-only' }` (spec e plano feitos) e no checkout de outra pessoa sem autorização (`foreignPre` e `foreignNoBase`, `flow.test.mjs:1294` e `:1466`), nenhum prompt de nenhuma chamada contém `run-record.mjs" prep` e não há rótulo `E1:progress`.

Por fim, rodar a suíte inteira, o `embed.mjs --check` nos cinco alvos de `.claude/rules/workflows-and-lib.md` (inclui `release-specplan.js`), o lint do plugin e a medida de tamanho. Sem bump de versão, sem push.

Commit da tarefa: `test(productivity-tools): E129, prep que não serve mede como antes`.

## Notas de integração

O E122 já está na release (`73684f1f`). O E124 dá `agentType` à mesma chamada de `:2505`; como o E129 vem antes (E124 depende dele no roadmap), o E124 refaz o texto. O E123 cresce o mesmo arquivo depois deste card. O E127 muda `coordinator.js` em outra worktree; este card não o toca.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E129",
  "title": "Medida antecipada da retomada acha o prep que a parada gravou",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-10-4/",
  "constraints": [
    "roadmap-release.js termina este card com no máximo 250.450 caracteres LF (mede 249.993 antes; os testes permitem 255.000 e 286.500, e o E123 ainda cresce o mesmo arquivo); crescer o mínimo possível e mover texto para um script não embutido antes de usar a folga.",
    "Não mudar coordinator.js, release-specplan.js, plugins/productivity-tools/lib/ nem run-record.mjs; não passar pares branch:dir ao preflight-early; não afrouxar o casamento do prep.",
    "Nenhuma chamada de agente nova; approve e prep são dois comandos separados, cada um com falha ignorada.",
    "Cada tarefa que muda código tem prova vermelha antes e verde depois; cada teste de regra nova falha se a regra for removida ou invertida.",
    "Sem bump de versão, sem push, sem tag; o repositório é público; AGENTS.md é link simbólico e não se edita.",
    "Comandos que podem esperar stdin rodam com < /dev/null.",
    "Não editar a pasta do roadmap."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "Caracterizar no run-record a sequência parada e retomada",
      "deps": [],
      "files": {
        "create": [],
        "modify": [],
        "test": [
          "plugins/productivity-tools/scripts/run-record.test.mjs"
        ]
      },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": [
        "AC1",
        "AC2",
        "C3"
      ],
      "testFirst": {
        "exempt": "conformidade: run-record.mjs não muda; os testes fixam o comportamento que já existe e passam na primeira execução"
      },
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": {
        "ambiguity": 0,
        "reasoning": 1,
        "blast": 0,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node --test plugins/productivity-tools/scripts/run-record.test.mjs < /dev/null",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 2,
      "title": "A parada grava também o prep do diretório git comum",
      "deps": [],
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
        "withPrep(first) -> string"
      ],
      "consumes": [],
      "covers": [
        "AC1",
        "C2",
        "C4"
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
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs plugins/productivity-tools/scripts/run-record.test.mjs < /dev/null",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/discovery-slices.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/integrity.test.mjs < /dev/null",
          "expect": "exit 0"
        },
        {
          "cmd": "node -e \"const n=require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js','utf8').split('\\r\\n').join('\\n').length;console.log(n);process.exit(n<=250450?0:1)\" < /dev/null",
          "expect": "exit 0, imprime um número até 250450"
        }
      ]
    },
    {
      "n": 3,
      "title": "Caracterizar o prep que não serve e a parada sem base, e conferir o repositório",
      "deps": [
        1,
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
      "consumes": [
        {
          "task": 2,
          "sig": "withPrep(first) -> string"
        }
      ],
      "covers": [
        "AC2",
        "C1"
      ],
      "testFirst": {
        "exempt": "conformidade: o casamento do prep e a parada sem base já se comportam assim; os testes passam na primeira execução"
      },
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": {
        "ambiguity": 0,
        "reasoning": 2,
        "blast": 0,
        "verifiability": 1
      },
      "checks": [
        {
          "cmd": "node --test \"plugins/**/*.test.mjs\" \".claude/hooks/*.test.mjs\" \"tools/**/*.test.mjs\" < /dev/null",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js < /dev/null",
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
      "command": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs plugins/productivity-tools/scripts/run-record.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs plugins/productivity-tools/scripts/run-record.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC3",
      "kind": "human",
      "command": null,
      "external": false,
      "externalDedupe": null,
      "blq": null
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "O comando novo ganha a guarda MODE !== 'plan-only' && pre.baseline citada na spec?",
      "decision": "Não se escreve guarda nova: no ponto de roadmap-release.js:2505 a condição já é sempre verdadeira. O C1 é fixado por testes de caracterização em plan-only e no checkout alheio sem autorização.",
      "basis": "plan-only retorna em roadmap-release.js:2479-2488, antes do progress; o checkout alheio sem autorização falha em :2133 antes do setup; no modo run restante, base inválida para a execução em :1931. A guarda seria código morto, que nenhum teste faria falhar, num arquivo com orçamento curto. O comportamento é o que a spec pede.",
      "alternative": "Repetir a guarda em withPrep.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Qual a forma do texto dos dois comandos no prompt e onde fica o corte por CMD_CAP?",
      "decision": "Uma frase: approve (ignore a failure), then, as a separate command: prep (ignore a failure). O corte fica numa função local withPrep ao lado do uso; o ramo com spec e plano pulados não muda.",
      "basis": "A spec deixa a forma para o plano e pede dois comandos separados com falha ignorada; o ramo pulado fica como hoje (spec, Desenho, Critério 1).",
      "alternative": "Lista numerada de comandos, ou aplicar o corte também ao ramo pulado.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Qual o teto de tamanho próprio deste card para roadmap-release.js?",
      "decision": "250.450 caracteres LF (no máximo 457 a mais que os 249.993 medidos), conferido por um check da Tarefa 2, sem teste permanente novo.",
      "basis": "O pedido manda fixar um teto próprio com o menor crescimento; a função e a chamada estimadas ficam perto de 350 caracteres. Um teste permanente com esse número bloquearia o E123.",
      "alternative": "Usar só os 255.000 de size.test.mjs.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Qual a ordem de integração com E122 e E124 no texto de roadmap-release.js:2505?",
      "decision": "O E129 é implementado sobre a release com o E122 já integrado e usa recAt como está; o E124, que depende do E129, refaz o texto da chamada ao integrar.",
      "basis": "Merge 73684f1f na release; docs/plans/roadmap-pos-2-10-4/critical-path.md liga E129 ao E124.",
      "alternative": "Esperar o E124.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "O plano trata a retomada depois de uma execução que chegou ao resultado final e commitou o relatório no alvo?",
      "decision": "Não: fica fora do escopo. Nessa sequência o alvo avança depois do prep e a retomada mede, como no AC2. O revisor do AC3 confere no relatório do lote o targetHead do prep contra a ponta do alvo na retomada.",
      "basis": "references/operator.md da skill roadmap-release (seções de retomada, linhas 96 e 219) descreve o avanço do alvo pelo relatório; a spec limita o AC1 ao mesmo alvo, e o relatório do E104 (linha 80) observou targetHead igual na sequência medida.",
      "alternative": "Gravar o prep de novo depois do commit do relatório, fora desta spec.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
