# Plano E68 -- Tracker sem falso aviso de marcador e com ratificação na revisão

Plano do card E68 (REQ-046, REQ-047; issue #38 nas partes mantidas pela DEC-012), a partir de `spec.md` desta pasta. São duas tarefas sem dependência entre si e sem arquivo em comum: a contagem de marcadores no checker (AC1, AC2) e a ratificação na receita de revisão (AC3). Todos os caminhos são relativos à raiz do worktree `D:/projects/claude-play-wt/E68` (branch `e/pos-2.7.0-E68`).

Linha de base medida na escrita do plano: `check-roadmap.test.mjs` com 188 testes verdes, `roadmap.test.mjs` com 136 testes verdes, os dois testes de prosa e o `scaffold.test.mjs` verdes, checker sobre `fixtures/valid` com 0 erros e 0 avisos, maior carga de prosa 26390 de 29096 bytes LF, `09-revision.md` com 3317 bytes LF.

O G1 inteiro não roda dentro das tarefas: cada uma roda só os arquivos de teste que toca. G1, G2 e G5 rodam antes de integrar (definição de pronto do card). Nenhum processo que a tarefa não criou é encerrado.

## Tarefas

### Tarefa 1: Contagem de marcadores fora do histórico

Arquivos: `plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs`, `plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.test.mjs` e `plugins/productivity-tools/skills/roadmap-planner/references/formats.md`.

**1. Testes primeiro**, em `check-roadmap.test.mjs`, junto de `markers warning counts markers` (linha 315, que fica como está), usando `fixture` e `rep` sobre `fixtures/valid/strategy.md`:

- marcador só no Changelog (na linha `- v1.0 (2026-01-01): first version.`): sem `markers`;
- marcador só na tabela do Version history: sem `markers`;
- os títulos trocados por `## Changelog` e `## Histórico de versões` com marcador nelas: sem `markers`;
- marcador em Assumptions (`None recorded.`) e outro no Changelog: `markers` com contagem 1 (C1);
- título `## Assumptions` trocado por `## Premissas` com marcador nela (AC2): `markers` com contagem 1;
- um bloco de código ``` (e outro ~~~) dentro de um card com `## Changelog` de exemplo, seguido de um marcador fora do bloco antes do próximo título real: `markers` com contagem 1;
- os mesmos dois blocos com um marcador também dentro do bloco: contagem 2 (C5);
- `### Changelog` dentro de um card com marcador abaixo: o marcador é contado; `## changelog` em minúsculas ou com espaços nas pontas com marcador: não é contado (C2);
- estratégia com fim de linha CRLF (`toCRLF`) e marcador só no Histórico de versões: sem `markers` (C3);
- o mesmo caso de C3 com o `\r` chegando ao recorte, já que o `loadRoadmap` normaliza o fim de linha: carregar com `loadRoadmap`, trocar o fim de linha de `rm.strategy` por CRLF e só então chamar `checkRoadmap(rm, okGit)`: sem `markers` (C3);
- cerca de código sem fecho dentro do Changelog e marcador em Assumptions: `markers` com contagem 1;
- seção de histórico seguida de um título ATX recuado de 1 a 3 espaços (por exemplo, o `## Objective` logo depois do Changelog) com um marcador abaixo dele: `markers` com contagem 1;
- `HISTORY_HEADINGS`, exportado pelo checker, contém em minúsculas todos os `changelog` e `history` de `HEADINGS` de `plugins/productivity-tools/skills/roadmap-planner/scripts/scaffold.mjs` (en e pt).

Para a falha aparecer por teste, e não como erro de carga do arquivo inteiro, ler `HISTORY_HEADINGS` por um import de namespace de `./check-roadmap.mjs`. Rodar `node --test plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.test.mjs` e ver falhar os testes de marcador no histórico (inclusive o de CRLF direto em `rm.strategy`) e o de `HISTORY_HEADINGS`. Os testes de Premissas, de bloco de código fora do histórico, de cerca sem fecho e de título recuado são guardas e podem passar já nesse momento.

**2. Implementação** em `check-roadmap.mjs`, fora do bloco `<embed>` (linhas 27 a 411):

- nova constante exportada `HISTORY_HEADINGS`: conjunto com `changelog`, `version history` e `histórico de versões`;
- nova função local `stripHistorySections(text) -> string`, ao lado de `blankCommandText` (linha 421), que devolve o texto sem as seções de histórico. Ela divide o texto por `'\n'` em duas listas paralelas: a original e a de `scanFences(text, false).text` (função exportada do bloco embed, linha 84), que troca por espaços as linhas dentro de blocos de código com ``` ou ~~~ e preserva o número de linhas. Os títulos são procurados só na lista de `scanFences`; os marcadores são contados na lista original, então um marcador dentro de um bloco de código fora do histórico continua contado. Uma seção abre a cada título de nível 1 ou 2 (`^#{1,2}\s`, com o `\r` final tirado). As linhas da seção são descartadas quando o título de nível 2, sem espaços nas pontas e comparado sem distinção de maiúsculas, está em `HISTORY_HEADINGS`. A seção vai até o próximo título de nível 1 ou 2, e títulos `###` dentro dela continuam descartados. Um `### Changelog` dentro de um card não abre seção de histórico. Títulos setext não são reconhecidos, e os títulos fora do conjunto exato são contados como hoje (limites aceitos, C6 e R6 da spec);
- na mesma função, quando `scanFences(text, false).unclosed` for verdadeiro, ela devolve o texto inteiro, e a contagem fica como hoje;
- na mesma função, um título ATX de nível 1 ou 2 recuado de 1 a 3 espaços também fecha a seção de histórico: o padrão `^ {0,3}#{1,2}\s` vale só para fechar. Abrir continua como a spec manda (`^#{1,2}\s`), então um título de histórico recuado não abre seção;
- no bloco `// ---- markers ----` (linhas 924 a 929 antes da edição), a contagem passa a usar `stripHistorySections(r.strategy)`. O laço sobre `v.markers` e a mensagem `N ASSUMPTION/UNSOURCED marker(s) in the strategy` não mudam.

A linha 1 (`// check-roadmap 2.7.0 format 1`), a versão do plugin, o bloco embed, `lib/roadmap-format.mjs`, o fixture `fixtures/valid/` e as cópias vendorizadas do checker não mudam.

**3. Contrato**: em `formats.md` § 4, a frase "the checker reports their count in the strategy as a warning" passa a dizer que a exclusão vale para as seções de nível 2 Changelog e Version history no idioma do projeto: "the checker reports their count in the strategy as a warning, not counting the level-2 Changelog and Version history sections (in the project's language)." O acréscimo fica abaixo de 100 bytes. O § 5 não é tocado (o E56 o edita; um eventual conflito é resolvido no merge de quem entrar depois).

**4. Verificar** com os comandos de `checks` da tarefa, todos com saída 0, e o checker sobre `fixtures/valid` com 0 erros e 0 avisos.

**5. Commit**: `fix(roadmap-tracker): E68 marcadores do histórico fora da contagem`.

### Tarefa 2: Ratificação na receita de revisão

Arquivo: `plugins/productivity-tools/skills/roadmap-tracker/references/events/09-revision.md` (texto em inglês).

**1. Falha primeiro**: antes de editar, rodar os dois comandos de prova abaixo e ver os dois saírem com código 1. Depois da edição, os mesmos comandos, com as strings idênticas, saem com código 0.

- `git grep -q -F "Ratify first: DEC-" -- plugins/productivity-tools/skills/roadmap-tracker/references/events/09-revision.md`
- `git grep -q -F "after the pending ratify items" -- plugins/productivity-tools/skills/roadmap-tracker/references/events/09-revision.md`

**2. Edição**:

- em "Review before proposing", um item novo: decisões de Origin `executor` com Status `vocab.decisionPending` que a proposta absorveria ou citaria;
- no modelo do § 1, uma linha nova `Ratify first: DEC-… (executor, pending)` logo abaixo de `Absorbs:`, omitida quando não houver nenhuma. A decisão pendente do executor aparece só nessa linha, nunca em `Absorbs`;
- no § 2, uma regra: a revisão não é aprovada enquanto uma decisão do executor citada estiver pendente. A pessoa ratifica cada uma antes, com `node "${CLAUDE_SKILL_DIR}/scripts/roadmap.mjs" ratify "<folder>" DEC-NNN [...]` (§ 18), e a ratificada passa para `Absorbs` na proposta aprovada. Ou a pessoa a rejeita pelo § 18 (`reject DEC-NNN --decision "<the owner's decision>"`, com `--decision` obrigatório). A rejeitada sai da proposta, que é refeita. Sobre a DEC nova, a frase: "`reject` writes Contradicts `-`: classify the new row as § 1 (Decision) step 1 does (edit the cell); it joins the redone proposal only when that cell is filled." O `reject` grava sempre `-` nessa célula (`roadmap.mjs:1320-1340`), e sem esse passo a DEC nova nunca entraria na proposta. O nome "(Decision)" separa a receita § 1 (`events/01-decision.md`, passo 1, que classifica Contradicts) do título "## 1. Propose" deste arquivo;
- ainda no § 2: sem pessoa presente, ou com `no questions`, nada é ratificado. O item pendente de aprovação não repete o ID da decisão pendente e fica `approve strategy v<N+1> (absorbs DEC-…) after the pending ratify items`. O motivo é que `dropPendingFor` (`roadmap.mjs:564-576`) remove, no `ratify`, todo item pendente cujos DEC citados foram todos ratificados, e um item de aprovação que citasse a decisão sumiria sem a aprovação. O item `ratify DEC-NNN: …` já foi gravado pelo § 18, passo 3, e não é duplicado;
- no § 3, passo 1: o `ratify` vem antes de escrever a estratégia.

**3. Orçamento de prosa**: o acréscimo fica abaixo de 1500 bytes LF (arquivo final abaixo de 4817 bytes LF), para manter folga depois do E56. O texto novo cita só o § 18 e o § 1 (Decision) step 1, e trata do Contradicts sem nomear a rubrica: não citar `rubric-contradiction.md` nem outro arquivo do nível de cima de `references/`, e não mencionar `formats.md` sem número de seção.

**4. Verificar** com os comandos de `checks` da tarefa, todos com saída 0, e reler a receita inteira contra a lista acima (AC3 é conferido por leitura). A citação da revisão desse arquivo no log do roadmap fica com o tracker no fecho do entregável; esta tarefa não edita a pasta do roadmap.

**5. Commit**: `docs(roadmap-tracker): E68 revisão ratifica a decisão do executor antes de aprovar`.

## Antes de integrar

G1, G2 e G5, com os comandos da tabela de gates da estratégia `docs/plans/2026-11-29-roadmap-pos-2-7-0.md`. O G5 segue em dia sem regenerar alvo, porque a mudança fica fora do bloco embed e `lib/` não muda.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E68",
  "title": "Tracker sem falso aviso de marcador e com ratificação na revisão",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-7-0/",
  "constraints": [
    "Não mudar a linha 1 do checker (// check-roadmap 2.7.0 format 1), a versão do plugin nem o bloco embed (DEC-042).",
    "Não editar nem trocar cópia vendorizada do checker (docs/plans/*/check-roadmap.mjs, docs/reports/**/check-roadmap.mjs).",
    "Não tocar em plugins/productivity-tools/lib/ nem nos alvos do embed.",
    "Não mudar o format 1 nem o fixture fixtures/valid/, que segue com 0 erros e 0 avisos.",
    "Não editar a pasta do roadmap.",
    "Texto de arquivos distribuídos em inglês.",
    "Cada tarefa muda no máximo 4 arquivos, é test-first e roda só os testes do que toca; a suíte inteira (G1) roda antes de integrar.",
    "Nunca encerrar processo que a própria tarefa não criou."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "Contagem de marcadores fora do histórico",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs",
          "plugins/productivity-tools/skills/roadmap-planner/references/formats.md"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "HISTORY_HEADINGS (export de check-roadmap.mjs): Set<string>",
        "stripHistorySections(text) -> string"
      ],
      "consumes": [],
      "covers": [
        "AC1",
        "AC2",
        "C1",
        "C2",
        "C3",
        "C5",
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
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-planner/scripts/scaffold.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/scripts/prose-budget.test.mjs plugins/productivity-tools/skills/roadmap-planner/scripts/prose-budget.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-tracker/scripts/fixtures/valid",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 2,
      "title": "Ratificação na receita de revisão",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-tracker/references/events/09-revision.md"
        ],
        "test": []
      },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": [
        "AC3"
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
        "verifiability": 1
      },
      "checks": [
        {
          "cmd": "git grep -q -F \"Ratify first: DEC-\" -- plugins/productivity-tools/skills/roadmap-tracker/references/events/09-revision.md",
          "expect": "exit 0"
        },
        {
          "cmd": "git grep -q -F \"after the pending ratify items\" -- plugins/productivity-tools/skills/roadmap-tracker/references/events/09-revision.md",
          "expect": "exit 0"
        },
        {
          "cmd": "node -e \"const t=require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-tracker/references/events/09-revision.md','utf8').split(String.fromCharCode(13)).join('');process.exit(Buffer.byteLength(t)<4817?0:1)\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/scripts/prose-budget.test.mjs plugins/productivity-tools/skills/roadmap-planner/scripts/prose-budget.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools",
          "expect": "exit 0"
        }
      ]
    }
  ],
  "evidence": [
    {
      "ac": "AC1",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.test.mjs",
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
      "question": "Qual o nome da função do recorte e como o teste lê HISTORY_HEADINGS?",
      "decision": "A função local se chama stripHistorySections e HISTORY_HEADINGS é exportado pelo check-roadmap.mjs; o teste o lê por import de namespace e o compara com HEADINGS exportado pelo scaffold.mjs.",
      "basis": "A spec deixou os dois pontos para o plano. Conferir o valor exportado é mais firme que procurar no texto do checker, não acrescenta import ao script e HEADINGS já é exportado pelo scaffold.mjs.",
      "alternative": "Não exportar e conferir os três valores pelo texto do checker.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Como a tarefa 2, que só muda uma receita em prosa, é test-first?",
      "decision": "Os comandos git grep das duas frases novas são rodados antes da edição, com saída 1, e depois, com saída 0. Nenhum arquivo de teste novo é criado, e o AC3 continua com evidência humana.",
      "basis": "A spec marca o AC3 como verify human e limita o escopo a quatro arquivos, com testes novos só para a contagem. O contexto do orquestrador pede tarefas test-first.",
      "alternative": "Acrescentar um teste do texto da receita num arquivo de teste do plugin.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Como dividir o trabalho e em que ordem?",
      "decision": "Duas tarefas sem dependência: checker, testes e a frase do § 4 de formats.md na primeira; 09-revision.md na segunda.",
      "basis": "A spec indica essa divisão. Não há arquivo em comum, e o evento 9 carrega o § 5 de formats.md, não o § 4 editado pela primeira tarefa.",
      "alternative": "Uma tarefa única com os quatro arquivos.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "O que o recorte faz quando uma cerca de código não tem fecho?",
      "decision": "Quando scanFences(text, false).unclosed é verdadeiro, stripHistorySections devolve o texto inteiro, e a contagem fica como hoje. Um teste cobre a cerca sem fecho no Changelog com marcador em Assumptions, com contagem 1.",
      "basis": "Revisão do plano. Com a cerca aberta, os títulos seguintes ficam em branco na lista de scanFences, e a seção de histórico engoliria o resto da estratégia, escondendo marcadores reais.",
      "alternative": "Procurar os títulos no texto original a partir da cerca sem fecho.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Um título ATX recuado fecha a seção de histórico?",
      "decision": "Sim: um título de nível 1 ou 2 recuado de 1 a 3 espaços fecha a seção (^ {0,3}#{1,2}\\s só para fechar). Abrir continua como a spec manda, sem recuo.",
      "basis": "Revisão do plano. A regra acrescenta à spec só no lado de contar mais, na linha da R6 da spec: o título de histórico recuado segue contado como hoje, e um marcador abaixo de um título recuado não é escondido.",
      "alternative": "Fechar a seção só em título sem recuo.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "Como a DEC nova criada pelo reject chega a ter Contradicts preenchido?",
      "decision": "A receita de revisão manda classificar a linha nova como o § 1 (Decision) step 1 faz, editando a célula, e ela entra na proposta refeita só com a célula preenchida. O texto não cita o arquivo da rubrica.",
      "basis": "Revisão do plano. O reject grava sempre Contradicts '-' (roadmap.mjs:1320-1340), e nem o § 18 nem o § 1 mandam classificar a linha depois. Citar a rubrica somaria 4077 bytes à carga do evento 9.",
      "alternative": "Mudar o reject em roadmap.mjs para receber o Contradicts.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
