# Plano E164 -- Uma rodada de revisão prévia e valores aceitos à vista

Spec: `spec.md` nesta pasta. Duas tarefas em sequência: a primeira muda a máquina de estados (`lib/progress-state.mjs`) e regenera a cópia embutida; a segunda muda a única linha editada à mão do `coordinator.js` (o caso `ask`).

Abreviações (todas sob `plugins/productivity-tools/`): PS = `lib/progress-state.mjs`; CO = `skills/plan-coordinator/workflow/coordinator.js`; PGT = `skills/plan-coordinator/scripts/progress.test.mjs`; FT = `skills/plan-coordinator/workflow/flow.test.mjs`; ST = `skills/plan-coordinator/references/state.md`; DP = `skills/plan-coordinator/references/delegation-protocol.md`.

Todo comando roda na raiz `/home/odecio/projects/claude-play-wt/E164`, e nada fora dela é editado. Ler antes `.claude/rules/productivity-tools.md` e `.claude/rules/workflows-and-lib.md`.

## Tarefas

### Tarefa 1: Reter na primeira reprovação e nomear os valores aceitos

1. Testes primeiro, em PGT, no estilo de `E162: the single-step event and a 2.15.2 state keep working` (PGT:462-487) e com os auxiliares `ok`, `refused`, `wave2`, `withSteps`, `reviewed5`, `stopped5`:
   - `E164: the first pre-launch review with defects holds the step`, no lugar de `prelaunch defects twice holds the step as prelaunch-failed` (PGT:633-643): uma reprovação deixa o passo 5 em `skip-manual`, `rounds` 1, `preLaunchReview` null, entrada `prelaunch-failed` aberta, passo 6 `waiting-manual`, e o `prelaunch-review` seguinte é recusado com `wrong-status`. O teste novo tem pelo menos as 7 asserções do antigo (6 `assert.*` e 1 `refused`).
   - `E164: a state left with one defect round by 2.15.2 holds at the next one`: estado literal só com os campos que a 2.15.2 grava, passo externo `pending`, `rounds: 1`, `preLaunchReview: null`. `nextAction` pede `prelaunch-review`; `defects` retém com `rounds` 2; `pass` leva `nextAction` a `authorize` (C1). Essas asserções de retomada já passam no código de hoje, então o mesmo teste confere também o comportamento novo, que hoje falha: o texto da entrada `manual` aberta por `defects` (evento sem `text`) não contém `após duas rodadas`, e um `answer` com valor errado (por exemplo `rerun`) no passo assim retido é recusado com `wrong-status` e mensagem que termina em `aceitos: done, no, value`. No mesmo teste, o estado antigo já retido (`skip-manual`, entrada `prelaunch-failed` aberta) aceita `answer` `value` e volta a `pending` (C2).
   - `E164: a refused answer names the accepted values`: cada combinação de status e valor errado devolve `wrong-status` com mensagem que termina na lista certa: `stopped` externo `aceitos: done, no, rerun`; `stopped` não externo com `rerun` `aceitos: done, no` (C3); `skip-manual` `aceitos: done, no, value`; `pending` e `pass` `aceitos: nenhum` (C4); `refuse` com valor errado num passo revisado `aceitos: refused, not-named`. Conferir a mensagem pelo retorno de `applyEvent` (o auxiliar `refused`, PGT:219, mostra a forma).
2. Rodar PGT e ver os três testes novos falharem.
3. Implementar em PS:
   - `psAccepts(s)`, sem `export`, ao lado de `psRefuse` (PS:210): `['done', 'no', 'rerun']` para `stopped` externo, `['done', 'no']` para `stopped` não externo, `['done', 'no', 'value']` para `skip-manual`, `[]` nos demais.
   - PS:579-582: o ramo `defects` mantém `s.rounds += 1` e `s.preLaunchReview = null` e chama sempre `psHoldStep`, sem `s.rounds >= 2`; o texto padrão perde ` após duas rodadas`.
   - PS:614: a mensagem de valor inválido do `refuse` ganha `'; aceitos: refused, not-named'`.
   - PS:645-707: logo depois de resolver o passo, uma checagem única recusa com `wrong-status` e `'valor inválido para passo ' + s.status + ': ' + v + '; aceitos: ' + (lista separada por ', ', ou 'nenhum')` quando `v` não está em `psAccepts(s)`. Saem as quatro recusas de PS:657, PS:682-684, PS:700-702 e PS:703-705; os ramos ficam só com as transições.
   - Nenhuma expressão regular nova em `lib/`. `STATE_SCHEMA` e o formato dos passos não mudam.
4. Regenerar a cópia embutida com `node plugins/productivity-tools/scripts/embed.mjs plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js` (nunca editar CO:18-760 à mão) e conferir com o `--check` dos 5 alvos.
5. ST:48: `2 defect rounds hold it` vira `a defect round holds it`.
6. Rodar os checks. O único teste antigo que muda é o declarado em `removedTests`; as asserções de PGT:644-680 conferem só o código de recusa e ficam como estão. Se outro teste ou asserção falhar por causa desta mudança, ajustar sem reduzir o número de asserções e listar no corpo do commit.
7. Commit: `feat(plan-coordinator): revisão prévia retém na primeira reprovação e recusa nomeia os valores (E164)`, com o tamanho LF do CO antes (87.429) e depois no corpo.

### Tarefa 2: Campo accepts na parada ask

1. Teste primeiro, no fim de FT: `E164: an ask stop lists the accepted answer values of each step`, com dois casos, cada um no seu `withExternal` (FT:437):
   - Caso `stopped`: o padrão de FT:494-513 (o implementador de T3 morre com `dieAfterWriting`, a retomada para em `ask`). A entrada de T3 em `r.stop.manual` tem `accepts` igual a `['done', 'no', 'rerun']`. Depois, acrescentar no `progress.json` (`sb.stateFile`) uma entrada `{ kind: 'open-question', step: 99, text: 'orphan', open: true }` em `manual`, relançar e conferir que a parada `ask` traz essa entrada com `accepts` `[]`, sem erro (C5).
   - Caso `skip-manual`: `makeSim(sb, { review: (rec) => (/T3:prelaunch/.test(rec.o.label) ? DEFECT : undefined) })`, com `DEFECT` de FT:1246 (os outros revisores seguem no padrão de FT:203-204), e `launchArgs(sb, { authorizeExternal: undefined })`. A parada é `ask`, T3 está `skip-manual`, a entrada tem `accepts` `['done', 'no', 'value']`, `preLaunch(sim).length` é 1 e nenhuma entrada de `manual` no `progress.json` lido depois tem a chave `accepts`.
2. Rodar `node --test --test-name-pattern 'E164' plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs` e ver falhar na asserção de `accepts`.
3. CO:1783-1784 (a linha pode ter se deslocado depois da regeneração; procurar `case 'ask':`): `manual` passa a ser `(act.manual || []).map((m) => ({ ...m, accepts: psAccepts(stepOf(m.step) || {}) }))`; o `question` fica como está. `accepts` não vai para o estado nem para `summaryOf`.
4. DP: depois da tabela de valores do `answer` (DP:33-36), com a mesma indentação do bloco, entra a frase `Each `manual` entry of an `ask` stop carries these values in `accepts`, and a refused `answer` names them.`
5. Rodar os checks, inclusive o de tamanho (alvo do card: CO em até 87.700 caracteres LF).
6. Commit: `feat(plan-coordinator): parada ask lista os valores aceitos de cada entrada manual (E164)`, com o tamanho LF do CO antes e depois no corpo.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E164",
  "title": "Uma rodada de revisão prévia e valores aceitos à vista",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-16-0/",
  "constraints": [
    "Trabalhar só sob /home/odecio/projects/claude-play-wt/E164.",
    "A branch de entrega não edita a pasta docs/plans/roadmap-pos-2-16-0/ nem o arquivo de estratégia.",
    "Test-first: cada teste novo falha antes da mudança e passa depois.",
    "Só o teste declarado em removedTests sai; qualquer outro teste ou asserção que precise mudar é listado no commit e o número de asserções não cai.",
    "Nenhuma linha acrescentada pode casar com .skip, .only ou .todo (a conferência do merge falha).",
    "Não pôr em lib/ expressão regular com aspas, crase, chave ou //.",
    "A cópia embutida no coordinator.js (CO:18-760) só muda pelo embed.mjs.",
    "coordinator.js em até 87.700 caracteres LF; o orçamento de 95.000 e o teto de 120.000 não sobem.",
    "Não mudar STATE_SCHEMA nem gravar accepts no progress.json.",
    "Não mudar versões de plugin nem o README.md; o repositório é público.",
    "Mensagens de commit no formato type(scope): description."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "Reter na primeira reprovação e nomear os valores aceitos",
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
      "produces": [
        "psAccepts(s) -> string[]"
      ],
      "consumes": [],
      "covers": [
        "AC1",
        "C1",
        "C2",
        "C3",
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
          "cmd": "grep -c 'E164' plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs && node --test plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs plugins/productivity-tools/skills/plan-coordinator/workflow/gate.test.mjs plugins/productivity-tools/skills/plan-coordinator/workflow/size.test.mjs plugins/productivity-tools/skills/plan-coordinator/workflow/slices.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 2,
      "title": "Campo accepts na parada ask",
      "deps": [
        1
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js",
          "plugins/productivity-tools/skills/plan-coordinator/references/delegation-protocol.md"
        ],
        "test": [
          "plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "stop.manual[].accepts: string[]"
      ],
      "consumes": [
        {
          "task": 1,
          "sig": "psAccepts(s) -> string[]"
        }
      ],
      "covers": [
        "AC2",
        "AC3",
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
          "cmd": "grep -c 'E164' plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs && node --test --test-name-pattern 'E164' plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node -e \"const s=require('fs').readFileSync('plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js','utf8').replace(/\\r\\n/g,'\\n').length;console.log('coordinator.js LF:',s);process.exit(s<=87700?0:1)\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test \"plugins/productivity-tools/**/*.test.mjs\"",
          "expect": "exit 0"
        }
      ]
    }
  ],
  "evidence": [
    {
      "ac": "AC1",
      "kind": "test",
      "command": "grep -c 'E164' plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs && node --test plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "test",
      "command": "grep -c 'E164' plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs && node --test --test-name-pattern 'E164' plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC3",
      "kind": "test",
      "command": "node -e \"const s=require('fs').readFileSync('plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js','utf8').replace(/\\r\\n/g,'\\n').length;console.log('coordinator.js LF:',s);process.exit(s<=90392?0:1)\"",
      "external": false,
      "externalDedupe": null,
      "blq": null
    }
  ],
  "removedTests": [
    {
      "file": "plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs",
      "name": "prelaunch defects twice holds the step as prelaunch-failed",
      "why": "A revisão prévia passa a reter o passo na primeira reprovação (REQ-009); o teste E164: the first pre-launch review with defects holds the step o substitui.",
      "gate": "G1"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Como dividir o trabalho em duas tarefas e onde ficam as frases das referências?",
      "decision": "Tarefa 1: PS, PGT, cópia embutida regenerada e a frase de state.md. Tarefa 2: caso ask do coordinator.js, FT e a frase de delegation-protocol.md.",
      "basis": "Cada frase acompanha o comportamento que descreve, e a regeneração fica junto da mudança em lib/ para o embed --check passar ao fim de cada tarefa.",
      "alternative": "Uma terceira tarefa só para as referências.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Como cobrir a entrada manual de um passo inexistente (C5)?",
      "decision": "No caso stopped do teste de FT, acrescentar ao progress.json uma entrada manual aberta com step 99 e relançar.",
      "basis": "É o único caminho que exercita o `|| {}` do caso ask; o progress.mjs não valida o step das entradas manual.",
      "alternative": "Deixar C5 sem teste.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Qual nome de portão usar em removedTests sem release.config.json neste roadmap?",
      "decision": "G1, o portão de testes da tabela de portões da estratégia.",
      "basis": "A spec declara o mesmo valor, e a estratégia define G1 como a suíte inteira.",
      "alternative": "Omitir o campo gate.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
