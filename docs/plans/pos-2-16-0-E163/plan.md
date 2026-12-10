# Plano E163 -- Ressalvas e achados menores chegam a quem decide

Spec: `spec.md`, nesta pasta. Duas tarefas: a primeira faz a ressalva chegar à nota, à parada `authorize` e ao retorno `done` (`coordinator.js`); a segunda mostra a ressalva no `progress.mjs report` e instrui a sessão em `delegation-protocol.md`.

Abreviações: CO = `plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js`; FT = `flow.test.mjs` ao lado do CO; PG = `plugins/productivity-tools/skills/plan-coordinator/scripts/progress.mjs`; PGT = `progress.test.mjs` ao lado do PG; DP = `plugins/productivity-tools/skills/plan-coordinator/references/delegation-protocol.md`.

Regras para as duas tarefas:

- Trabalhar só dentro da árvore de trabalho deste entregável. Não editar a pasta do roadmap, o arquivo de estratégia, versões do plugin nem nada em `plugins/productivity-tools/lib/`.
- O repositório é público: nenhum dado pessoal ou de outra execução em código, teste ou mensagem de commit.
- Cada teste novo é escrito e visto falhar antes da mudança, e passa depois.
- Mensagem de commit no formato `type(scope): description`.

## Tarefas

### Tarefa 1: Ressalva na nota, na parada authorize e no done

Arquivos: CO e FT. Ler `.claude/rules/productivity-tools.md` e `.claude/rules/workflows-and-lib.md` antes. O CO tem 86.727 caracteres LF; terminar em até 87.450 (spec R8), sem linha de comentário nova e sem tocar os blocos `<embed>` (CO:18-1059). Se o check de tamanho falhar, encurtar o código, sem linhas de comentário; nunca afrouxar o check. Onde os `rulings` da spec divergem da prosa dela (ordem de `notes`, meta de tamanho), valem os `rulings`.

**Passo 1, testes (devem falhar).** Em FT, depois do bloco `E162` (FT:1818-1899), usando `makeSim` (FT:171), `withSandbox` (FT:219), `withExternal` (FT:437) e `launchArgs` (FT:99). Um auxiliar de teste faz o `impl` de passos escolhidos devolver `DONE_WITH_CONCERNS` com um `concerns` dado; como um retorno de `over.impl` substitui o implementador simulado (FT:193-194), o auxiliar também grava os arquivos do passo, como em FT:195-200. Os cinco testes, com estes nomes:

1. `E163: the concerns of a DONE_WITH_CONCERNS step are kept in its note`: a nota do passo em `progress.json` começa por `CONCERNS: ` e traz a ressalva e o `summary`; um passo `DONE` tem a nota igual ao `summary`; um passo `DONE_WITH_CONCERNS` com `concerns` só de espaços também (spec C2); um `concerns` com quebras de linha e espaços repetidos fica numa linha só na nota (spec R1).
2. `E163: a long concern is cut inside the 400 characters of the note`: com `concerns` de mais de 400 caracteres, a nota tem até 400 e começa por `CONCERNS: ` (spec C1).
3. `E163: the authorize stop shows the concerns of the dependencies` (plano `withExternal`, em que T3 depende só de T1): T1 e T2 reportam ressalvas distintas, a execução é lançada com `authorizeExternal: undefined` (como em FT:449-455), e o item de T3 traz `concerns` começando por `T1 CONCERNS: `, sem a ressalva de T2. O caso sem ressalva (spec C3) já é conferido pelo `deepEqual` de FT:455. No mesmo teste, a execução retomada:
   - rodar de novo com um `makeSim` novo e ainda com `authorizeExternal: undefined`: T1 não é despachado outra vez (`implOf(sim, 1)` é `undefined`) e `r.stop.items[0].concerns` continua começando por `T1 CONCERNS: `;
   - retomar com outro `makeSim` e `authorizeExternal: [item]` (como em FT:470-472): `status` é `done` e `r.notes` contém `T1 CONCERNS: `.
4. `E163: done returns the non-blocking findings of the final review`: com ressalva num passo e uma revisão final que devolve só um achado `minor`, `r.notes` traz a descrição do achado antes da linha `T<n> CONCERNS: ` (spec R5); sem ressalva nem achado menor, `'notes' in r` é falso. Incluir o caso de spec C5: a primeira revisão final devolve um achado bloqueante (com `file` de um passo, como `finding` em FT:1820) mais um `minor`, a segunda devolve só outro `minor`; `notes` traz o da segunda e não o da primeira. Nesse caso, o passo dono do achado bloqueante reportou ressalva na primeira vez e devolve `DONE` na correção: `notes` ainda traz a ressalva (spec R9). Cobrir também um achado de categoria `fora-do-escopo`, e o corte em 1.200 caracteres com ressalvas longas em vários passos: o achado continua inteiro em `notes`.
5. `E163: a fix without concerns keeps the concern of the step` (spec R9): plano de `external-step` com T1 com revisão por passo (trocar a primeira ocorrência do score baixo por `GATED_SCORE`, como em FT:1241-1243, sobre o texto de `EXTERNAL_PLAN`). T1 devolve `DONE_WITH_CONCERNS` na implementação e `DONE` na correção (label `T1:fix1`); a primeira revisão de T1 devolve `DEFECT` (FT:1246; passo da revisão por `reviewStep`, FT:1245); a execução é lançada com `authorizeExternal: undefined`. A parada `authorize` de T3 traz `concerns` começando por `T1 CONCERNS: ` com a ressalva original, e a nota de T1 traz também o `summary` da correção.

Rodar `node --test --test-name-pattern 'E163' plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs` e ver os cinco falharem.

**Passo 2, implementação no CO** (spec, seção Desenho):

- `reportEvent` (CO:1206-1214): em `DONE_WITH_CONCERNS` com `out.concerns` não vazio depois de `trim`, o `text` é `CONCERNS: <concerns> | <summary>` cortado em 400; nos demais casos de sucesso fica o `summary` cortado em 400. O `concerns` é reduzido a uma linha com `.replace(/\s+/g, ' ')` (no CO, não em `lib/`) e tem `|` trocado por `/` (spec R1). O `handoff` continua derivado só do `summary`.
- `recordReports` (CO:1515-1523): antes do `queue(ev)`, quando o relatório é de sucesso, não traz ressalva própria e a `note` atual do passo começa por `CONCERNS: `, o `text` do evento passa a ser a ressalva anterior (o trecho da nota antes do primeiro ` | `), ` | ` e o novo `summary`, cortado em 400 (spec R9). Vale para a correção após a revisão por passo (CO:1719) e para o passo reaberto pela revisão final (CO:1686). A sobrescrita por `reviewer lost` (CO:425, bloco embutido de `lib/`) fica como está: perda aceita (spec R10).
- Auxiliar `concernsOf(ns)` ao lado de `stepOf` (CO:1316): recebe números de passo e devolve, um por linha, `T<n> <nota>` de cada passo cuja `note` começa por `CONCERNS: ` (`startsWith`, sem regex), ou texto vazio.
- `let minor = ''` ao lado de `carry` e `lost` (CO:1311-1313).
- Caso `final-gate` (CO:1747-1774): depois de `blockingIssues(out)`, `minor` recebe `issuesText` (CO:1216-1218) dos itens de `out.issues` que não estão em `blocking`, tolerando `issues` ausente e item nulo como `blockingIssues` (CO:1220-1227); cada rodada sobrescreve.
- Caso `done` (CO:1780-1782): `notes` é `minor` seguido de `concernsOf` de todos os passos, unidos por quebra de linha e cortados em 1.200 (os achados vêm primeiro porque não aparecem em outro lugar, spec R5); a chave só existe quando o texto não é vazio. `summaryOf` (CO:1638-1645) não muda.
- Caso `authorize` (CO:1807-1817): cada item de `asks` ganha `concerns: concernsOf(<deps do passo>)` só quando não é vazio.

**Passo 3, conferência.** Rodar os `checks` da tarefa; todos saem com 0.

**Passo 4, commit.** `feat(plan-coordinator): ressalvas chegam à parada authorize e ao done (E163)`, com o tamanho LF do CO antes (86.727) e depois no corpo da mensagem.

### Tarefa 2: Seção de ressalvas no report e instrução à sessão

Arquivos: PG, PGT e DP.

**Passo 1, teste (deve falhar).** Em PGT, ao lado dos testes de E159 (PGT:2554-2745): `E163: report prints the notes that carry concerns`, com `withSandbox`, `initSandbox`, `patchSteps` (PGT:2083) e `section` (PGT:2559). Antes de qualquer nota com o prefixo (e com uma nota comum num passo, como num estado da 2.15.2, spec C4), a seção `Ressalvas` é `nenhuma`; depois de gravar `CONCERNS: ...` na nota de um passo, a seção traz a linha `- T<n>: <nota>` e não traz o passo de nota comum. Acrescentar `'Ressalvas'` a `REPORT_SECTIONS` (PGT:2556), logo depois de `'Passos'`, para que `section` delimite as duas. Rodar com `--test-name-pattern 'E163'` e ver falhar.

**Passo 2, implementação.** Em `reportText` (PG:270-301), uma seção `## Ressalvas` depois de `## Passos` (PG:277-282) e antes de `## Commits fora dos passos`: uma linha `- T<n>: <nota>` para cada passo cuja `note` começa por `CONCERNS: `, ou `nenhuma`. Passo sem `note` não causa erro.

**Passo 3, DP** (em inglês, como o arquivo; spec R6):

- Na linha da parada `authorize` (DP:17): quando o item traz `concerns`, mostrar à pessoa o texto inteiro junto do item.
- Na seção `## Final report` (DP:55): quando o `done` traz `notes`, repassá-las inteiras depois da saída do `report`.

O DP não pode passar a conter `Step lifecycle` (PGT:1437), e arquivos do plugin fora de testes seguem as proibições de `scripts/independence.test.mjs`.

**Passo 4, conferência.** Rodar os `checks` da tarefa; todos saem com 0.

**Passo 5, commit.** `feat(plan-coordinator): report mostra as notas com ressalva (E163)`.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E163",
  "title": "Ressalvas e achados menores chegam a quem decide",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-16-0/",
  "constraints": [
    "Trabalhar só dentro da árvore de trabalho do entregável.",
    "A branch de entrega não edita a pasta do roadmap nem o arquivo de estratégia.",
    "Não mudar versões do plugin nem arquivos de plugins/productivity-tools/lib/; os blocos embutidos do coordinator.js não mudam.",
    "coordinator.js termina em até 87.450 caracteres LF, sem linha de comentário nova; se passar, encurtar o código, nunca afrouxar o check; o limite compartilhado com os dois cards seguintes é 90.392 e os tetos dos testes não sobem.",
    "Nenhum prompt de revisor muda; o progress.json não ganha campo nem evento novo.",
    "Test-first: todo teste novo falha antes da mudança e passa depois.",
    "O repositório é público; mensagens de commit seguem type(scope): description."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "Ressalva na nota, na parada authorize e no done",
      "deps": [],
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
      "produces": [
        "note de passo com ressalva: 'CONCERNS: <concerns> | <summary>' (até 400 caracteres)",
        "stop.items[].concerns (só quando há texto)",
        "retorno done: notes (só quando há texto, até 1200 caracteres)"
      ],
      "consumes": [],
      "covers": [
        "AC1",
        "AC2",
        "AC3",
        "C1",
        "C2",
        "C3",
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
          "cmd": "grep -c 'E163' plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs && node --test --test-name-pattern 'E163' plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/plan-coordinator/workflow/size.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node -e \"const s=require('fs').readFileSync('plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js','utf8').replace(/\\r\\n/g,'\\n').length;console.log('coordinator.js LF:',s);process.exit(s<=87450?0:1)\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js && node --test plugins/productivity-tools/scripts/independence.test.mjs plugins/productivity-tools/scripts/encoding.test.mjs plugins/productivity-tools/scripts/copy-budget.test.mjs",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 2,
      "title": "Seção de ressalvas no report e instrução à sessão",
      "deps": [
        1
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/plan-coordinator/scripts/progress.mjs",
          "plugins/productivity-tools/skills/plan-coordinator/references/delegation-protocol.md"
        ],
        "test": [
          "plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "progress.mjs report: seção '## Ressalvas' com '- T<n>: <nota>' ou 'nenhuma'"
      ],
      "consumes": [
        {
          "task": 1,
          "sig": "note de passo com ressalva: 'CONCERNS: <concerns> | <summary>' (até 400 caracteres)"
        },
        {
          "task": 1,
          "sig": "stop.items[].concerns (só quando há texto)"
        },
        {
          "task": 1,
          "sig": "retorno done: notes (só quando há texto, até 1200 caracteres)"
        }
      ],
      "covers": [
        "C4"
      ],
      "testFirst": true,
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
          "cmd": "grep -c 'E163' plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs && node --test --test-name-pattern 'E159|E163' plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/plan-coordinator/scripts/prose-budget.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "grep -n 'concerns' plugins/productivity-tools/skills/plan-coordinator/references/delegation-protocol.md && grep -n '`notes`' plugins/productivity-tools/skills/plan-coordinator/references/delegation-protocol.md",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/scripts/independence.test.mjs plugins/productivity-tools/scripts/encoding.test.mjs plugins/productivity-tools/scripts/copy-budget.test.mjs",
          "expect": "exit 0"
        }
      ]
    }
  ],
  "evidence": [
    {
      "ac": "AC1",
      "kind": "test",
      "command": "grep -c 'E163' plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs && node --test --test-name-pattern 'E163' plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/plan-coordinator/workflow/size.test.mjs",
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
  "rulings": [
    {
      "id": "R11",
      "question": "Como dividir o trabalho em tarefas?",
      "decision": "Duas tarefas: CO com FT; depois PG com PGT e DP, dependendo da primeira.",
      "basis": "É a divisão sugerida pela spec; a segunda lê o prefixo e descreve as chaves que a primeira produz.",
      "alternative": "Três tarefas, com DP isolado.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R12",
      "question": "O check de tamanho da tarefa 1 usa a meta ou o teto de fase?",
      "decision": "O check usa a meta de 87.450 LF; a evidência do AC3 usa o teto de 90.392, como na spec.",
      "basis": "A meta R8 só vale se for conferida na tarefa que faz o acréscimo; o critério de aceite continua o da spec.",
      "alternative": "Conferir só o teto de 90.392.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
