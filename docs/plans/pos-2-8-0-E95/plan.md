# Plano E95 -- CLI do tracker para medições, releases, pending e now

Cinco comandos novos no `roadmap.mjs` (`drop-pending`, `supersede`, `measurement`, `release`, `now`) e as quatro receitas que passam a citá-los. Contrato: `spec.md` nesta pasta (AC1 a AC5, C1 a C5, R1 a R12). As decisões R13 em diante são deste plano.

Convenções para todas as tarefas:

- Trabalho só no worktree do card (branch `e95-cli`); todos os comandos partem da raiz dele.
- Testes no container Linux por `node tools/gate/linux-run.mjs "<arquivo ou glob>"` (DEC-037, DEC-038). A tabela de evidência repete o comando `node --test` das marcas da spec, que a ferramenta exige; a execução dele é pelo mesmo arquivo no container.
- `ROADMAP` = `plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.mjs`; `TESTES` = `roadmap.test.mjs` na mesma pasta. As linhas citadas são as da base `81a9c6d`; depois da tarefa 1 elas se deslocam, então localizar pelo nome.
- Ajudantes de teste existentes: `makeFolder` (`roadmap.test.mjs:153`), `cli` (`:186`), `snapshot` (`:189`), `lineDiff` e `refused` (`:451`, `:461`), `withSegmentedE2` (`:509`), `withDec2` (`:1072`), `editFile` (`:1489`), `MD_FILES` e `AC1_CASES` (`:1526-1578`).
- Cada comando novo entra no objeto `COMMANDS` depois de `reject` (`roadmap.mjs:1387-1418`), no fim de `COMMAND_NAMES` (`:32-36`), com as opções em `VALUE_OPTIONS` (`:39-43`) e uma linha em "Write commands" do `HELP` (`:57-71`), sem mexer nas linhas existentes.
- Cada comando de escrita ganha uma linha em `AC1_CASES`, que roda a varredura de bytes em LF e em CRLF com BOM (R17).
- Commit ao fim de cada tarefa, `type(scope): description`, sem a linha `Claude-Session`.

## Tarefas

### Tarefa 1: drop-pending

Test-first. Em `TESTES`, bloco novo, ver falhar:

- pasta de `makeFolder`: `drop-pending --match "storage choice"` retira o item de `state.md`, `log.md` ganha uma linha que o cita, com Deliverable `-` e evidência `state.md`; `result.dropped` traz o texto; `checkRoadmap` (ou o `check-roadmap.mjs --json`) com 0 erros;
- dois itens (pending ampliada por `mutate`), dois `--match`: ambos saem, uma só linha de log com a contagem;
- recusas sem escrita (`snapshot` igual): `not-found` (exit 1), `ambiguous` (exit 1, C1), dois `--match` no mesmo item (`usage`, exit 2), nenhum `--match` e `--match` só com espaços (`usage`, R14);
- item longo, com um id definido perto do corte: o What padrão cabe em `limits.cellChars`, termina em `…` e não deixa id partido (R13);
- `COMMAND_NAMES` e o `--help` citam `drop-pending`.

Linha em `AC1_CASES`: `state.md` perde uma linha, `log.md` ganha uma.

Implementação conforme "AC1, drop-pending" do Design da spec: opção `match` repetível; itens por `listItems(ctx, 'pending')` (`roadmap.mjs:473`), marcador retirado como em `add-pending` (`:1289-1291`), comparação com `collapse` (`:537`); remoção `{ op: 'remove', line: it.start, end: it.end }` (`:591`); log por `logRow` (`:347`) na mesma `commitEdits` (`:339`); `--deliverable` por `deliverableArg` (`:554`), `--evidence` padrão `ctx.roadmap.paths.state`, `--what` padrão em pt e en como na spec (R2).

Commit: `feat(productivity-tools): drop-pending no roadmap.mjs`.

### Tarefa 2: supersede

Test-first. Em `TESTES`, ver falhar:

- fixture com DEC-002 em vigor acrescentada: `supersede DEC-001 --by DEC-002` deixa o Status de DEC-001 em `superseded by DEC-002`, as outras oito células iguais, a linha de DEC-002 intocada, uma linha de log com o Deliverable de DEC-001 e evidência `decisions.md`; checker com 0 erros;
- pending com um item que cita só DEC-001 sai; item que cita DEC-001 e outra DEC fica, com aviso `pending-multi-cite`;
- repetir a chamada é no-op (exit 0, `changed` vazio);
- recusas sem escrita: `not-found`; DEC igual a `--by` (`usage`, exit 2); `order`; `superseding-not-in-force`; `already-superseded`; `not-in-force` numa DEC executor pendente com a nova em vigor, mensagem citando `reject` (C2);
- `COMMAND_NAMES` e o `--help` citam `supersede`.

Linha em `AC1_CASES`: `decisions.md` troca uma linha, `log.md` ganha uma.

Implementação conforme "AC2, supersede" do Design (R3): opção `by`; linhas por `decisionRows` (`roadmap.mjs:560`); ordem das conferências: uso, `not-found`, no-op, `order`, `superseding-not-in-force`, `already-superseded`, `not-in-force`; só `cells[8]` muda, como em `:1406-1407`; log com `logDeliverable` (`:608`) e pendências por `dropPendingFor` (`:583`), tudo numa `commitEdits`.

Commit: `feat(productivity-tools): supersede no roadmap.mjs`.

### Tarefa 3: measurement

Test-first. Em `TESTES`, ver falhar. Preparo da pasta: reescrever `roadmap.config.json` com `"measurements": "measurements.md"` e criar `measurements.md` com o bloco `measurements` só com cabeçalho e separador (colunas em `formats.md:387-391`), no final de linha da variante.

- o comando acrescenta a linha de 7 células, `-` em Recorded, Billed e Status não dados; uma segunda medição entra depois da primeira; `log.md` ganha a linha; `changed` é `measurements.md` e depois `log.md` (R9); checker com 0 erros; `result.row` traz as 7 células;
- recusas sem escrita: `measurements-disabled` no fixture sem preparo, sem criar arquivo (C3); arquivo configurado sem bloco (`usage`, exit 2); sem `--kind`, `--detail` ou `--deliverable` ou vazios (`usage`); sem `--evidence` (`evidence-missing`); célula longa (`cell-too-long`);
- `COMMAND_NAMES` e o `--help` citam `measurement`.

Linha em `AC1_CASES` com esse preparo; acrescentar `measurements.md` a `MD_FILES` (`roadmap.test.mjs:1526`).

Implementação conforme "AC3, measurement" (R4, R5, R20): opções `kind`, `detail`, `recorded`, `billed`, `status`; `WRITE_ORDER` (`roadmap.mjs:247`) vira `decisions, state, measurements, log, checkerCopy`; função nova `appendTableRow(ctx, role, name, text)` ao lado de `appendRowEdit` (`:465-470`), que fica como está; células por `collapse` e `checkCell` (`:542`); linha por `serializeRow`; log por `logRow` na mesma `commitEdits`.

Commit: `feat(productivity-tools): measurement no roadmap.mjs`.

### Tarefa 4: release e now

Test-first para cada um, `release` antes de `now`. Em `TESTES`, ver falhar.

`release`:

- `makeFolder({ git: true })` com o bloco `releases` (colunas em `formats.md:302-306`) acrescentado a `state.md` por `mutate`: `release --package p1 --deliverable E1 --sha <shas.main>` grava a linha, com o sha entre crases e `-` em State e Environment; `log.md` ganha a linha com o sha como evidência; checker com 0 erros; dois ids saem separados por espaço no bloco e por vírgula no log;
- repetir com a mesma data é no-op; mesmo pacote com linha diferente é `package-exists`;
- recusas sem escrita: `releases-missing` (C4); `sha` fora do padrão (`usage`); `sha-unknown`; `deliverable-unknown`; id repetido (`usage`, R15); opção obrigatória ausente (`usage`);
- What padrão com e sem `--environment` (R15).

`now`:

- `now --item A --item B` deixa o bloco com exatamente `1. A` e `2. B`, o resto de `state.md` igual byte a byte, `log.md` intocado, `result.now` e `result.previous` preenchidos; checker com 0 erros;
- bloco vazio recebe os itens na ordem dada; a mesma lista de novo é no-op;
- recusas sem escrita: `now-limit` com `limits.nowItems + 1` itens (C5); nenhum `--item` ou item vazio (`usage`); `cell-too-long`; bloco ausente (`usage`).

Teste novo: os cinco últimos nomes de `COMMAND_NAMES` são, nesta ordem, `drop-pending`, `supersede`, `measurement`, `release`, `now`, e o `--help` tem a linha de cada um. O teste `processo: --help lista os 19 comandos` (`roadmap.test.mjs:436`) fica como está (R12).

Linhas em `AC1_CASES`: `release` (preparo por `editFile`; `state.md` ganha uma linha, `log.md` uma) e `now` (`state.md` perde três linhas e ganha duas).

Implementação conforme "AC4, release" e "AC5, now":

- `release` (R6, R8): opções `package`, `package-state`, `environment`; bloco por `blockLines(..., 'releases')`, painel por `readPanel` (`roadmap.mjs:192`), `git.commitExists` só com `gitUsable` (`:446`), linhas existentes em `ctx.parsed.blocks.state.releases.rows`, linha nova por `appendTableRow` da tarefa 3; não toca o painel.
- `now` (R7, R16): opção `item` repetível; uma edição `remove` por item antigo e uma `insertAfter` em `bl.open` por item novo, na ordem dos `--item`; `applyEdits` (`lib/roadmap-edit.mjs:46-52`) preserva essa ordem na mesma linha; a lib não muda; sem log; no-op por `commitWrites` (`roadmap.mjs:291`).

Commits: `feat(productivity-tools): release no roadmap.mjs` e `feat(productivity-tools): now no roadmap.mjs`.

### Tarefa 5: Receitas citam os comandos

Só prosa. Em `plugins/productivity-tools/skills/roadmap-tracker/references/`, em inglês como os arquivos, citando comando e opções sem repetir o `HELP`:

- `events.md:33`: no `pending-limit`, os itens saem com `roadmap.mjs drop-pending`; `events.md:35`: a lista `now` é trocada com `roadmap.mjs now` em vez de à mão, mantendo o registro no log dos itens concluídos. Teto: 4.856 bytes LF (base 4.606).
- `events/01-decision.md` passo 2: a frase da edição sem comando vira `supersede "<folder>" <DEC-antiga> --by <DEC-nova>`; passo 4: `supersede`, como `reject`, já escreve a própria linha de log. Teto: 4.763 (base 4.563).
- `events/06-measurement.md`: passos 2 e 3 viram uma chamada de `measurement`, com as colunas resumidas pelas opções, mantendo a citação `formats.md § 7`, os valores como fornecidos e nunca estimados; passo 1 não muda. Teto: 1.402 (base 902).
- `events/12-package-published.md` passo 2: a linha do pacote sai de `release`; criação do bloco, backfill e linha do README seguem à mão; passo 5: `release` já escreve o log. Teto: 2.379 (base 1.979).

Toda menção a `formats.md` mantém a seção (`prose-budget.test.mjs:227-239`). `SKILL.md` e `formats.md` não mudam. Medir a carga com `prose-budget.test.mjs` (`:216-225`, teto `TARGET_LF`) e fechar com os gates do card: G10, G2 e G5.

Commit: `docs(productivity-tools): receitas do tracker citam os comandos novos`.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E95",
  "title": "CLI do tracker para medições, releases, pending e now",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-8-0/",
  "constraints": [
    "Trabalhar somente no worktree do card, na branch e95-cli.",
    "Testes das tarefas no container Linux: node tools/gate/linux-run.mjs seguido do arquivo ou glob entre aspas (DEC-037, DEC-038). Gates do card: G10 (suíte inteira), G2 e G5.",
    "roadmap-release.js, o .py correspondente e coordinator.js não mudam (DEC-050); lib/roadmap-format.mjs, lib/roadmap-edit.mjs e check-roadmap.mjs também não.",
    "SKILL.md do tracker e formats.md não ganham nenhum byte.",
    "Não mudar a saída de nenhum comando existente.",
    "Não subir versão em branch de feature (DEC-042).",
    "Não editar a pasta do roadmap.",
    "Mensagens de commit sem a linha Claude-Session.",
    "Repositório público: nenhum caminho de perfil de usuário nem nome de outro projeto em arquivo ou commit.",
    "Não rodar o CLI agy e não usar nada pago."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "drop-pending",
      "deps": [],
      "files": {
        "create": [],
        "modify": ["plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.mjs"],
        "test": ["plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs"]
      },
      "writes": [],
      "produces": ["drop-pending <folder> --match <texto>... [--deliverable] [--evidence]... [--what] [--date]"],
      "consumes": [],
      "covers": ["AC1", "C1"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 0, "reasoning": 1, "blast": 1, "verifiability": 0 },
      "checks": [
        { "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs\"", "expect": "exit 0" }
      ]
    },
    {
      "n": 2,
      "title": "supersede",
      "deps": [1],
      "files": {
        "create": [],
        "modify": ["plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.mjs"],
        "test": ["plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs"]
      },
      "writes": [],
      "produces": ["supersede <folder> <DEC-antiga> --by <DEC-nova> [--what] [--date]"],
      "consumes": [],
      "covers": ["AC2", "C2"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 0, "reasoning": 1, "blast": 1, "verifiability": 0 },
      "checks": [
        { "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs\"", "expect": "exit 0" }
      ]
    },
    {
      "n": 3,
      "title": "measurement",
      "deps": [2],
      "files": {
        "create": [],
        "modify": ["plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.mjs"],
        "test": ["plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs"]
      },
      "writes": [],
      "produces": [
        "measurement <folder> --deliverable --kind --detail --evidence... [--recorded] [--billed] [--status] [--what] [--date]",
        "appendTableRow(ctx, role, name, text) -> edit"
      ],
      "consumes": [],
      "covers": ["AC3", "C3"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 0, "reasoning": 1, "blast": 1, "verifiability": 0 },
      "checks": [
        { "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs\"", "expect": "exit 0" }
      ]
    },
    {
      "n": 4,
      "title": "release e now",
      "deps": [3],
      "files": {
        "create": [],
        "modify": ["plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.mjs"],
        "test": ["plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs"]
      },
      "writes": [],
      "produces": [
        "release <folder> --package --deliverable --sha [--package-state] [--environment] [--evidence]... [--what] [--date]",
        "now <folder> --item <texto>..."
      ],
      "consumes": [
        { "task": 3, "sig": "appendTableRow(ctx, role, name, text) -> edit" }
      ],
      "covers": ["AC4", "AC5", "C4", "C5"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 0, "reasoning": 1, "blast": 1, "verifiability": 0 },
      "checks": [
        { "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs\"", "expect": "exit 0" }
      ]
    },
    {
      "n": 5,
      "title": "Receitas citam os comandos",
      "deps": [4],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-tracker/references/events.md",
          "plugins/productivity-tools/skills/roadmap-tracker/references/events/01-decision.md",
          "plugins/productivity-tools/skills/roadmap-tracker/references/events/06-measurement.md",
          "plugins/productivity-tools/skills/roadmap-tracker/references/events/12-package-published.md"
        ],
        "test": []
      },
      "writes": [],
      "produces": [],
      "consumes": [
        { "task": 1, "sig": "drop-pending <folder> --match <texto>... [--deliverable] [--evidence]... [--what] [--date]" },
        { "task": 2, "sig": "supersede <folder> <DEC-antiga> --by <DEC-nova> [--what] [--date]" },
        { "task": 3, "sig": "measurement <folder> --deliverable --kind --detail --evidence... [--recorded] [--billed] [--status] [--what] [--date]" },
        { "task": 4, "sig": "release <folder> --package --deliverable --sha [--package-state] [--environment] [--evidence]... [--what] [--date]" },
        { "task": 4, "sig": "now <folder> --item <texto>..." }
      ],
      "covers": [],
      "testFirst": { "exempt": "só prosa das receitas; o orçamento e a forma das citações já são conferidos pelo prose-budget.test.mjs existente" },
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 0, "reasoning": 1, "blast": 0, "verifiability": 1 },
      "checks": [
        { "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/scripts/prose-budget.test.mjs\"", "expect": "exit 0" },
        { "cmd": "node -e \"const fs=require('fs');const caps={'events.md':4856,'events/01-decision.md':4763,'events/06-measurement.md':1402,'events/12-package-published.md':2379};for(const [f,max] of Object.entries(caps)){const n=Buffer.byteLength(fs.readFileSync('plugins/productivity-tools/skills/roadmap-tracker/references/'+f,'utf8').split(String.fromCharCode(13)).join(''));console.log(f,n,max);if(n>max)process.exitCode=1}\"", "expect": "exit 0" },
        { "cmd": "git diff --quiet 81a9c6d -- plugins/productivity-tools/skills/roadmap-tracker/SKILL.md plugins/productivity-tools/skills/roadmap-planner/references/formats.md plugins/productivity-tools/skills/roadmap-release plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/lib plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs", "expect": "exit 0" },
        { "cmd": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools", "expect": "exit 0" },
        { "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js", "expect": "exit 0" },
        { "cmd": "node tools/gate/linux-run.mjs", "expect": "exit 0" }
      ]
    }
  ],
  "evidence": [
    { "ac": "AC1", "kind": "test", "command": "node --test plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs", "external": false, "externalDedupe": null, "blq": null },
    { "ac": "AC2", "kind": "test", "command": "node --test plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs", "external": false, "externalDedupe": null, "blq": null },
    { "ac": "AC3", "kind": "test", "command": "node --test plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs", "external": false, "externalDedupe": null, "blq": null },
    { "ac": "AC4", "kind": "test", "command": "node --test plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs", "external": false, "externalDedupe": null, "blq": null },
    { "ac": "AC5", "kind": "test", "command": "node --test plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs", "external": false, "externalDedupe": null, "blq": null }
  ],
  "rulings": [
    {
      "id": "R13",
      "question": "Onde o drop-pending corta o What padrão que passa de cellChars?",
      "decision": "No último espaço que ainda deixa lugar para o caractere de reticências; sem espaço, no próprio limite.",
      "basis": "Um corte no meio de um id (DEC, REQ, SRC) deixaria no log um id não definido, que o checker recusa como unknown-id (check-roadmap.mjs:753-761).",
      "alternative": "Cortar exatamente no limite de caracteres.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R14",
      "question": "O que o drop-pending faz com um --match vazio depois de collapse?",
      "decision": "Recusa usage (exit 2) sem escrever.",
      "basis": "O texto vazio é substring de todo item; numa lista de um item ele retiraria esse item sem que ninguém o tenha nomeado.",
      "alternative": "Deixar a regra de um só item decidir.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R15",
      "question": "Como o release trata a falta de --environment no What padrão e um id repetido em --deliverable?",
      "decision": "Sem --environment, o What padrão termina em 'pacote <id> publicado' ou 'package <id> published'; id repetido é recusa usage.",
      "basis": "A frase 'publicado em -' no log não informa nada; um id repetido na coluna Deliverables é erro de digitação.",
      "alternative": "Escrever o traço no What e gravar o id repetido.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R16",
      "question": "Que forma têm as edições do now em applyEdits?",
      "decision": "Uma edição remove por item antigo e uma insertAfter na linha de abertura do bloco por item novo, na ordem dos --item.",
      "basis": "applyEdits põe um texto inteiro numa linha e só acrescenta o terminador ao fim dela (lib/roadmap-edit.mjs:66-76): um texto de várias linhas misturaria LF em arquivo CRLF. Edições na mesma linha saem na ordem em que foram dadas (lib/roadmap-edit.mjs:49-52).",
      "alternative": "Um único texto de várias linhas.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R17",
      "question": "A tabela AC1_CASES de roadmap.test.mjs ganha linhas para os cinco comandos?",
      "decision": "Sim, uma por comando, e measurements.md entra em MD_FILES.",
      "basis": "A varredura confere em LF e em CRLF com BOM que só as linhas tocadas mudam e que o checker segue sem erro, o que os blocos novos teriam de repetir.",
      "alternative": "Testes só nos blocos novos.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R18",
      "question": "As frases de events/02-piece-closed.md (now sem comando) e events/18-executor-decision.md (pendência retirada à mão) entram neste card?",
      "decision": "Não: ficam como estão; a frase de 02-piece-closed.md passa a estar desatualizada e é candidata a pendência do tracker.",
      "basis": "O Escopo da spec lista quatro arquivos de receita e fixa teto de bytes para cada um; esses dois não estão na lista.",
      "alternative": "Atualizar as duas frases na tarefa 5.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R19",
      "question": "Como o trabalho é dividido em no máximo cinco tarefas?",
      "decision": "drop-pending, supersede, measurement, release com now, e receitas, em sequência.",
      "basis": "O dono pediu no máximo cinco, com o drop-pending primeiro; os comandos editam os mesmos dois arquivos, e release e now reaproveitam o que já existe depois do measurement.",
      "alternative": "Uma tarefa por peça do card.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R20",
      "question": "O que o measurement grava quando --recorded, --billed ou --status vêm vazios?",
      "decision": "O traço, como quando a opção não é dada; --kind e --detail vazios são recusa usage.",
      "basis": "A receita usa o traço para valor que ninguém forneceu (events/06-measurement.md, passo 2) e a spec exige Kind e Detail não vazios.",
      "alternative": "Recusar qualquer opção vazia.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
