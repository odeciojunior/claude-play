# Plano E124 -- Agente enxuto para as etapas inline

Spec: `spec.md` desta pasta. Base: `release/pos-2.10.4` (`49a34e68`, já com E122, E127, E129 e E123). Execução no worktree `../claude-play-wt/E124`, branch `feat/pos-2-10-4-E124`, modo Agent: um implementador por tarefa com prova vermelha antes e verde depois, revisão por tarefa (card Pesado) e revisão final. Os caminhos abaixo são relativos a `plugins/productivity-tools/`, salvo os que começam por `docs/`; `workflow/` é `skills/roadmap-release/workflow/`.

Medidas na base: `workflow/roadmap-release.js` com 252.016 caracteres LF (teto deste card: 253.100) e `workflow/release-specplan.js` com 76.239 (teto deste card: 76.639, 400 a mais).

Inventário conferido na base; os números de linha da spec continuam válidos. Cada chamada se acha pelo rótulo, não pela linha.

| Arquivo | Chamadas inline sem `agentType` (linha atual) | Tipo |
|---|---|---|
| `roadmap-release.js` | `preflight-early` (`:1717`), `discovery-donot` (`:1764`), `preflight` (`:1905`), `gateOnce` (`:1959`; rótulos `gates<k>`, `regates<k>`, `merge-gates<k>`, com sufixos de grupo e `-retry`), `review-log` (`:2112`), `resume-review-log` (`:2129`), `clean-<stage>` (`:2148`), `merge-risks` (`:2187`), `merge-effects` (`:2200`), `docs<k>` (`:2269`), `docs-measure<k>` (`:2283`), `cleanup` (`:2320`), `merge-fix-probe` (`:2333`), `resume-test-integrity` (`:2369`), `setup` (`:2417`), `progress` (`:2519`), `awaiting-person` (`:2577`), `clear-awaiting` e `effect-completed` (`:2591`), `launching` (`:2638`), `syncBranch` (`:2716`; `sync`, `resync`), evidência `once` (`:2779`), `pre-merge` (`:2892`), `merge-locate` (`:2934`), `rollback` e `rollback-retry` (`:2943`, `:2944`), `merge` (`:2951`), `report` (`:3072`) | passos |
| `roadmap-release.js` | `reviewConflicts` (`:2164`; `sync-review`, `resync-review`, `merge-review`), `merge-fix-review` (`:2236`), `resume-fix-review` (`:2340`), `gates-fix<k>-review` (`:2864`), `delta-review` (`:2912`) | revisor |
| `release-specplan.js` | `commitAgent` (`:797`; `<kind>-commit`), `spec-fix` (`:901`), `plan-commit` de `stopFrozen` (`:982`), `plan-fix` (`:1081`) | passos |
| `release-specplan.js` | `spec-review` (`:893`), `plan-review` (`:1072`) | revisor |

## Tarefas

### Tarefa 1: Os agentes workflow-step e workflow-reviewer e seus contratos

Primeiro os testes em `scripts/agent-contracts.test.mjs`, ver falhar (arquivos ausentes), depois os dois arquivos em `agents/`. Modelo de forma: `agents/script-runner.md` (frontmatter, abertura "dispatched by a workflow with `agentType: ...`", seção Precedence em `script-runner.md:12-14`). Corpo curto, em inglês, só com chaves de frontmatter da lista do `lint-plugin.mjs`.

`agents/workflow-step.md`: `name: workflow-step`, `description` dizendo que roda os passos mecânicos e as correções inline que um workflow manda e nunca pergunta, `tools: Bash, Read, Write, Edit`, `omitClaudeMd: true`, sem `model` nem `effort`. Corpo:

- nunca perguntar (sem pergunta, sem AskUserQuestion, sem escolha devolvida);
- o prompt da chamada vence o arquivo onde diferirem, exceto a regra de leitura e as linhas de segurança abaixo; a regra de leitura vence o bloco PROJECT mesmo quando o bloco manda ler o arquivo. A linha de precedência traz também o texto literal "except the stdin redirect of the rule below", como `script-runner.md` e `test-integrity.md`;
- faz só os passos que o prompt dá, na ordem dada; não decide sobre roadmap, escopo nem categoria de revisão além do que o prompt pede;
- escreve só os arquivos que o prompt nomeia ou que os passos dados produzem (resolução de conflito de um merge mandado, arquivos sob as instruções de docs, temporários na pasta que o prompt dá);
- não abre `CLAUDE.md`, `AGENTS.md` nem arquivo para o qual o bloco PROJECT aponta, salvo quando o prompt manda corrigir uma spec ou um plano ou editar docs do projeto (`spec-fix`, `plan-fix`, `docs<k>`), ou quando um passo numerado do prompt nomeia o arquivo; um ponteiro sozinho ou a cláusula genérica "decisions cited in the PROJECT block, or the file it points to" não contam;
- nunca dá push, tag, publica nem causa outro efeito externo, salvo quando o prompt diz que a pessoa autorizou aquele item;
- nunca edita `.claude/settings*.json` (`git config` continua permitido);
- nunca abre, imprime nem copia por conta própria o conteúdo de credencial, token ou arquivo `.env` ("never open, print or copy the contents of a credential, token or .env file yourself"); rodar um comando que o prompt dá não é abrir o arquivo ("running a command the prompt gives is not opening it"); onde precisaria escrever o valor, escreve "provided through environment variable <NAME>";
- a linha de stdin, copiada byte a byte da linha que começa por `- Stdin:` em `script-runner.md` (é a `STDIN_RULE` de `agent-contracts.test.mjs:259`), uma única vez;
- não inventa saída e devolve o que o esquema pede.

`agents/workflow-reviewer.md`: `name: workflow-reviewer`, `description` de revisor somente leitura de spec, plano e resoluções de conflito ou correções, com a frase "Not for per-task or final-branch reviews", `tools: Read, Grep, Glob, Bash`, `omitClaudeMd: true`, sem `model` nem `effort`. Corpo:

- nunca perguntar; o prompt vence o arquivo, exceto a regra de leitura (que vence o bloco PROJECT) e as linhas de segurança;
- só lê: nunca edita nem commita; classifica os achados nas categorias e severidades que o prompt define e devolve o que o esquema pede, sem inventar saída;
- não abre `CLAUDE.md`, `AGENTS.md` nem o arquivo para o qual o bloco PROJECT aponta, salvo quando o prompt pede conferir decisões ou regras dele ou nomeia o arquivo; a linha das FIXED RULES sobre decisões registradas (`roadmap-release.js:1859`, "Registered decisions ... and those cited in the PROJECT block, or the file it points to") conta como pedido de conferir as decisões citadas no bloco PROJECT, ou no arquivo para o qual ele aponta. C3: das revisões de spec e plano, só a de spec pede isso no próprio texto (`release-specplan.js:895`); a de plano (`:1074-1078`) depende dessa linha das FIXED RULES, que vem no briefing completo;
- as mesmas três linhas de segurança;
- diff ou log de mais de 400 linhas nunca sai numa saída só de Bash: vai para um arquivo na pasta temporária que o prompt nomeia, fora do worktree (a `RULE_TMP` do briefing completo nomeia `_tmp`, `roadmap-release.js:1852`); sem pasta nomeada, vai para `.pt-review/` na raiz do repositório que está sendo lido, criada com um `.gitignore` contendo `*` se faltar (como em `final-reviewer.md:30-32` e `task-reviewer.md:42-44`); o arquivo é lido com `Read` por `offset`/`limit`. Essa gravação é a única exceção ao "só lê";
- a linha de stdin literal, uma vez.

Nenhum dos dois cita `superpowers` nem escreve o limite de cópia como número cru.

Testes em `agent-contracts.test.mjs`:

- acrescentar os dois arquivos à lista `names` (`:9`) e à lista explícita do teste `E110 AC3` de stdin (`:265`); acrescentar `workflow-step.md` ao laço que exige "except the stdin redirect of the rule below" (`:271`, hoje `script-runner.md` e `test-integrity.md`);
- um teste `E124 AC2: workflow-step ...` e um `E124 AC2: workflow-reviewer ...`: no frontmatter, `omitClaudeMd: true`, nenhuma linha `model:` nem `effort:`, linha `tools:` exatamente igual à acima; no corpo, asserção com a frase literal de cada regra listada (não perguntar; precedência do prompt com a ressalva; regra de não abrir com as exceções exatas, incluindo `spec-fix`, `plan-fix`, `docs<k>`, o passo numerado e a frase de que ponteiro sozinho não conta no `workflow-step`; efeito externo só autorizado; `.claude/settings*.json`; credencial, token e `.env` com as duas frases em inglês acima e "provided through environment variable <NAME>"; no `workflow-step` o limite de escrita; no revisor o "só lê", a frase que conta a linha das FIXED RULES sobre decisões registradas como pedido de conferir as decisões citadas no bloco PROJECT, ou no arquivo para o qual ele aponta, as 400 linhas com as duas frases de destino (a pasta temporária que o prompt nomeia, fora do worktree; sem ela, `.pt-review/` na raiz do repositório lido, criada com `.gitignore` contendo `*`) e a frase da descrição);
- nenhum dos dois corpos remete regra ao `CLAUDE.md`: não casa `/(see|follow|per|according to|defined in|as in)\s+(the\s+)?`?(CLAUDE|AGENTS)\.md/i`.

Commit: `feat(productivity-tools): E124, agentes workflow-step e workflow-reviewer`.

### Tarefa 2: agentType em todas as chamadas inline dos dois workflows

Primeiro os testes no fim de `workflow/flow.test.mjs`, ver o estático e o dinâmico falharem, depois `workflow/roadmap-release.js` e `workflow/release-specplan.js`.

Implementação:

- Em cada workflow, uma constante por tipo, `STEP = 'productivity-tools:workflow-step'` e `REVIEWER = 'productivity-tools:workflow-reviewer'`, numa declaração só no topo do código fora da região `<pure>`: no pai logo depois do comentário "args and config" (`:1441`), no filho depois de desestruturar `args` (`:716-718`).
- `agentType: STEP` ou `agentType: REVIEWER` no objeto de opções de cada chamada da tabela acima. Nenhuma chamada muda texto de prompt, `model`, `effort`, `label`, `phase` nem `schema`; nenhuma chamada entra ou sai. A chamada `progress` só ganha a opção. As chamadas que já têm tipo (`script-runner`, `implAgent`, `revAgent`, `test-integrity`, `...FRA`, `spec-author`, `plan-author`) não mudam.
- Teto: `roadmap-release.js` até 253.100 caracteres LF e `release-specplan.js` até 76.639. A estimativa é de cerca de 700 e 220 a mais. Se passar, trocar as opções repetidas por um invólucro `stepAgent` no padrão de `implAgent` (`:1990`); nunca cortar texto de prompt nem subir teto de teste.

Testes:

- `E124 AC1 estático` (C1): um varredor em `flow.test.mjs` recebe o texto de um workflow, acha cada `\bagent(` que não esteja em linha de comentário e, a partir do parêntese, anda até o parêntese que fecha, pulando strings, comentários, literais de regex (`/` depois de `(`, `,`, `=`, `:`, `[`, `!`, `&`, `|`, `?`, `{`, `}`, `;` ou início) e template literals com as interpolações `${...}` aninhadas; separa os argumentos no nível zero e exige no último o texto `agentType:` ou `...FRA`. A falha nomeia o arquivo e o número da linha da chamada. Chamadas por `implAgent` e `revAgent` ficam cobertas pelas definições, que têm `agentType`. Autotestes do varredor com fontes sintéticas: prompt com template aninhado, parêntese dentro de string e regex com crase passa quando tipado; sem tipo devolve a linha certa; `agentType` citado só dentro do prompt não conta; parêntese sem fechamento lança. O teste também exige que o número de chamadas achadas em cada arquivo seja o número de ocorrências de `\bagent(` fora de linhas de comentário e que não seja zero. Se o varredor se mostrar frágil (falso positivo ou chamada perdida), usar o invólucro `stepAgent` (e um irmão para o revisor) e o teste passa a exigir que nenhum `agent(` direto fique sem tipo fora das definições dos invólucros; declarar a troca no relatório.
- `E124 AC1 dinâmico` (AC3, C2): duas tabelas de expressões de rótulo, uma de passos e uma de revisões, uma entrada por linha do inventário, ancoradas para não colidir (por exemplo `:clean-` não casa `:cleanup`, `:review-log` não casa `:resume-review-log`, `^E\d+:merge$`, `:(re|merge-)?gates\d+(-\d+)?(-retry\d*)?$` para os portões do `gateOnce` (o sufixo de grupo só existe com mais de um grupo, `roadmap-release.js:1975`; o padrão não casa o `gates-fix<k>`, que é do `implementer`, nem as releituras `:reread-g<i>`), `:evidence\d+(-retry)?$`, `:(spec|plan)-commit[^:]*$`, `:(spec|plan)-fix[^:]*$`, `gates-fix\d+-review$`). Um auxiliar recebe as chamadas de uma execução e exige: toda chamada tem `opts.agentType`; rótulo de passo tem `productivity-tools:workflow-step`; rótulo de revisão tem `productivity-tools:workflow-reviewer`; qualquer outro rótulo tem um dos tipos que já existiam (`script-runner`, `implementer`, `task-reviewer`, `test-integrity`, `final-reviewer`, `spec-author`, `plan-author`). Rodar o caminho feliz (`exec`, com `calls.map` de `[label, model, effort]` igual a `E119_HAPPY`, `:8182`) e os caminhos já usados no arquivo, reaproveitando as respostas simuladas dos testes existentes: medida antecipada (`preflight-early`, bloco E49); `discovery-donot`; conflito no sync, no re-sync e no merge, com risco aceito (`merge-risks`); correção de merge (`merge-fix-review`) e `merge-effects`; correção de portão (`:349`); retomada de merge (`merge-fix-probe`, `resume-fix-review`, `resume-test-integrity`, `resume-review-log`, `:447`); `merge-locate`, `rollback` e `rollback-retry` (um `:merge` que pede rollback, como o de segundo pai errado, e `:rollback` respondendo nulo dá a repetição); limpeza de retomada (uma resposta de `:setup` completa com `clean: false` dá `E1:clean-setup`, `roadmap-release.js:2431`); `resync-review` (um conflito na resposta de `:resync`, `conflictsResolved` diferente de 0, `:2904-2906`); `docs-measure` com `docsStage.measure`; marcas de tarefa externa (`launching`, `effect-completed`, `awaiting-person`, `clear-awaiting`); `spec-fix` e `plan-fix` com achado na primeira revisão e repetição que escala o modelo (o tipo é o mesmo em todas as tentativas); plano com tarefa congelada reescrita (`plan-commit` de `stopFrozen`). No fim, cada entrada das duas tabelas foi atingida ao menos uma vez na união das execuções; uma entrada que só o teste estático possa cobrir fica numa lista de exceções com a justificativa escrita no teste.
- No mesmo teste estático: toda string literal `'productivity-tools:<n>'` nos dois workflows tem `agents/<n>.md` com `name: <n>` no frontmatter; ficam de fora só os nomes de workflow, tirados do `meta.name` dos arquivos de `workflow/` (hoje o pai chama `'productivity-tools:release-specplan'`). A falha nomeia o arquivo e a string.
- `ANTES`, a soma de `:3543` e `E119_HAPPY` ficam sem mudança.
- `E124 C4` (conformidade, passa na primeira execução): com a medida antecipada ligada, `preflight-early` e `preflight` nulos terminam em `needs-operator` com a ação `preflight:other` e nenhum rótulo além de `preflight-early`, os da discovery e `preflight`; sem a medida antecipada, `preflight` nulo idem; `preflight-early` que lança faz a execução rejeitar sem nenhum rótulo posterior; `discovery-donot` nulo devolve `status: 'error'` sem chamar `preflight` (R1).

Commit: `feat(productivity-tools): E124, agentType em todas as chamadas inline dos workflows`.

### Tarefa 3: O modo Agent usa o revisor novo no operator.md

Primeiro o teste em `workflow/docs.test.mjs` (`E124: operator.md reviews the plan on workflow-reviewer`, no padrão do teste `E112 AC3` com `section`), ver falhar, depois `skills/roadmap-release/references/operator.md`. O teste exige: na seção `## Agent mode and the integration queue`, o parágrafo da revisão de plano cita `productivity-tools:workflow-reviewer`, opus e esforço médio, e nomeia a spec, o card, o `decisions.md` e o arquivo de regras do projeto; o arquivo não tem mais "with no `subagent_type`", "No agent of this plugin reviews plans" nem "The only exception is the plan review"; a regra "never `general-purpose`" continua; a seção `## Launch and discovery` cita `/reload-plugins` e o reinício da sessão; a seção `## Diagnosing a stop` cita "null preflight agent", "the do-not check returned nothing", `/reload-plugins` e o reinício.

- Parágrafo "No agent of this plugin reviews plans..." (`operator.md:188`): a revisão de plano é uma revisão somente leitura do plano contra a spec e o card, pela ferramenta Agent com `subagent_type` `productivity-tools:workflow-reviewer`, com `model: opus` e `effort: medium` na chamada (o agente não fixa nenhum). O prompt nomeia os arquivos que ela confere: a spec, o card, o `decisions.md` do roadmap e o arquivo de regras do projeto, para os comandos de teste (o agente não carrega o `CLAUDE.md`).
- Primeiro item de "Rules for every level" (`operator.md:204`): tirar a frase da exceção; fica "Each role runs on its plugin agent through the Agent tool, never `general-purpose`."
- Seção `## Launch and discovery` (`operator.md:81`): uma linha: depois de instalar ou atualizar o plugin, rodar `/reload-plugins` ou reiniciar a sessão antes de lançar o workflow ou os agentes; sem isso a primeira chamada tipada com um agente novo pode falhar.
- Seção `## Diagnosing a stop` (`operator.md:99`): uma frase, escrita como possibilidade (DEC-050): uma parada logo depois de instalar ou atualizar o plugin com "null preflight agent" (ação `preflight:other`, `roadmap-release.js:1926`), com "the do-not check returned nothing" (erro da discovery, `:1770`) ou com a execução rejeitada no Preflight pode ser o registro sem os agentes novos: rodar `/reload-plugins` ou reiniciar a sessão e lançar de novo.

`scripts/independence.test.mjs` já exige que cada `productivity-tools:<nome>` da seção exista em `agents/`.

Commit: `docs(productivity-tools): E124, modo Agent revisa o plano no workflow-reviewer`.

### Tarefa 4: README, diagrama e conferência do repositório

- `README.md` do plugin, seção `## Agents` (`:28`): uma entrada para `workflow-step` e uma para `workflow-reviewer`, no formato das outras: sem `model` nem `effort` fixos (cada chamada passa os seus), ferramentas, o que faz, o que nunca faz e quem despacha (o workflow de release e o filho de spec e plano; no modo Agent, a revisão de plano usa o revisor).
- `docs/diagrams/repo-architecture.md`: "7 agents" vira "9 agents" na descrição (`:53`) e no nó `pagents` (`:85`), que passa a listar `workflow-step` e `workflow-reviewer`.
- `docs/diagrams/repo-architecture.excalidraw`: "7 agents + 3 workflows" vira "9 agents + 3 workflows" (perto de `:2350`; trocar também `originalText` se houver).

Depois rodar o validador do diagrama, a suíte inteira, o `embed.mjs --check` nos cinco alvos, o lint do plugin e `claude plugin validate`. Sem bump de versão, sem push, sem tag.

Commit: `docs(productivity-tools): E124, README e diagrama com nove agentes`.

## Notas de integração

- Passo do orquestrador, sem execução paga: no ciclo de desenvolvimento (`claude --plugin-dir` com o checkout, ou `claude plugin marketplace add` local mais `/reload-plugins`), conferir que `productivity-tools:workflow-step` e `productivity-tools:workflow-reviewer` aparecem na lista de agentes da sessão. Como o runtime relata um `agentType` desconhecido fica não medido até a primeira execução real do lote do E128.
- Teste de comportamento obrigatório (`.claude/rules/skills.md`), passo do orquestrador, não do implementador, depois da Tarefa 3: um subagent segue literalmente o parágrafo novo da revisão de plano do `operator.md` sobre o plano deste card, grava a saída numa pasta de rascunho fora do repositório (nunca commitada), listando cada ambiguidade encontrada, e depois uma revisão adversarial somente leitura confere o resultado. O card não muda o `SKILL.md`.
- AC3 é conferido pelo revisor opus delegado na revisão do card: a tabela de inventário e o teste `E124 AC1 dinâmico` mostram um só tipo em todos os passos mecânicos inline.
- REQ-027 (lote pago do E128): todas as chamadas inline mudam de `agentType`; prompt, modelo, esforço, rótulo e número de chamadas ficam iguais. A medida da primeira requisição fica para o E128.
- O E125 ainda cresce `roadmap-release.js`; informar na revisão final a medida final dos dois arquivos.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E124",
  "title": "Agente enxuto para as etapas inline",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-10-4/",
  "constraints": [
    "roadmap-release.js termina este card com no máximo 253.100 caracteres LF (mede 252.016 antes) e release-specplan.js com no máximo 76.639 (mede 76.239, 400 a mais); nenhum teto de size.test.mjs ou discovery-slices.test.mjs sobe.",
    "Nenhuma chamada muda model, effort, label, phase, schema nem texto de prompt; nenhuma chamada entra ou sai; nem model nem effort no frontmatter dos agentes novos.",
    "coordinator.js e plugins/productivity-tools/lib/ ficam fora; script-runner, test-integrity, implementer, task-reviewer, final-reviewer, spec-author e plan-author não mudam.",
    "Cada tarefa que muda código tem prova vermelha antes e verde depois; cada teste de regra nova falha se a regra for removida ou invertida.",
    "Cada tarefa toca no máximo 4 arquivos; commits type(scope): description com a linha Co-Authored-By da sessão.",
    "Sem bump de versão, sem push, sem tag; o repositório é público: só caminhos relativos e nenhum dado privado em texto commitado; AGENTS.md é link simbólico e não se edita.",
    "Comandos que podem esperar stdin rodam com < /dev/null.",
    "Não editar a pasta do roadmap."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "Os agentes workflow-step e workflow-reviewer e seus contratos",
      "deps": [],
      "files": {
        "create": [
          "plugins/productivity-tools/agents/workflow-step.md",
          "plugins/productivity-tools/agents/workflow-reviewer.md"
        ],
        "modify": [],
        "test": [
          "plugins/productivity-tools/scripts/agent-contracts.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "agentType productivity-tools:workflow-step",
        "agentType productivity-tools:workflow-reviewer"
      ],
      "consumes": [],
      "covers": [
        "AC2",
        "C3"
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
          "cmd": "node --test plugins/productivity-tools/scripts/agent-contracts.test.mjs plugins/productivity-tools/scripts/independence.test.mjs plugins/productivity-tools/scripts/encoding.test.mjs < /dev/null",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools < /dev/null",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 2,
      "title": "agentType em todas as chamadas inline dos dois workflows",
      "deps": [
        1
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js",
          "plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "opts.agentType em toda chamada agent() dos dois workflows"
      ],
      "consumes": [
        {
          "task": 1,
          "sig": "agentType productivity-tools:workflow-step"
        },
        {
          "task": 1,
          "sig": "agentType productivity-tools:workflow-reviewer"
        }
      ],
      "covers": [
        "AC1",
        "AC3",
        "C1",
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
        "reasoning": 2,
        "blast": 1,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node --test \"plugins/productivity-tools/skills/roadmap-release/workflow/*.test.mjs\" < /dev/null",
          "expect": "exit 0"
        },
        {
          "cmd": "node -e \"const f=require('fs');let ok=true;for(const [n,c] of [['roadmap-release.js',253100],['release-specplan.js',76639]]){const s=f.readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/'+n,'utf8').split('\\r\\n').join('\\n').length;console.log(n,s,c);ok=ok&&s<=c}process.exit(ok?0:1)\" < /dev/null",
          "expect": "exit 0, imprime uma linha por arquivo com a medida até o teto"
        },
        {
          "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js < /dev/null",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 3,
      "title": "O modo Agent usa o revisor novo no operator.md",
      "deps": [
        1
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/references/operator.md"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs"
        ]
      },
      "writes": [],
      "produces": [],
      "consumes": [
        {
          "task": 1,
          "sig": "agentType productivity-tools:workflow-reviewer"
        }
      ],
      "covers": [
        "C4",
        "C3"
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
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs plugins/productivity-tools/scripts/independence.test.mjs < /dev/null",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 4,
      "title": "README, diagrama e conferência do repositório",
      "deps": [
        2,
        3
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/README.md",
          "docs/diagrams/repo-architecture.md",
          "docs/diagrams/repo-architecture.excalidraw"
        ],
        "test": []
      },
      "writes": [],
      "produces": [],
      "consumes": [
        {
          "task": 1,
          "sig": "agentType productivity-tools:workflow-step"
        },
        {
          "task": 1,
          "sig": "agentType productivity-tools:workflow-reviewer"
        }
      ],
      "covers": [],
      "testFirst": {
        "exempt": "só documentação"
      },
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": {
        "ambiguity": 0,
        "reasoning": 0,
        "blast": 0,
        "verifiability": 1
      },
      "checks": [
        {
          "cmd": "node plugins/productivity-tools/skills/excalidraw-designer/scripts/validate-excalidraw.mjs docs/diagrams/repo-architecture.excalidraw < /dev/null",
          "expect": "exit 0"
        },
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
        },
        {
          "cmd": "claude plugin validate plugins/productivity-tools < /dev/null && claude plugin validate . < /dev/null",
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
      "kind": "test",
      "command": "node --test plugins/productivity-tools/scripts/agent-contracts.test.mjs",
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
      "question": "O que encerra a execução quando o agente novo não está no registro (C4), e é preciso mudar código?",
      "decision": "Nenhuma mudança de código. Desvio declarado do C4 da spec, que fala em erro de infraestrutura (kind infra ou status error): com preflight nulo a execução termina em needs-operator, com a ação preflight:other e o texto 'null preflight agent', antes de qualquer escrita (preflight-early nulo só conta como sem medida e chega a esse mesmo fim). Uma exceção em preflight-early ou preflight derruba o workflow; discovery-donot nulo devolve status error ('discovery failed: the do-not check returned nothing'). Um teste de conformidade fixa os quatro casos e o operator.md, em Diagnosing a stop, diz que essas mensagens logo depois de uma atualização do plugin pedem /reload-plugins ou reinício.",
      "basis": "Código lido: preflight-early e preflight não passam por safe (roadmap-release.js:1717, :1905), o retorno de preflight nulo é anterior a qualquer outro agente (:1924-1929) e o de discovery-donot está em :1770. A spec fala em kind infra ou status error; o needs-operator existente cumpre o mesmo fim (parar sem gravar) sem gastar a folga de tamanho.",
      "alternative": "Trocar o retorno de preflight nulo para status error, mudando o comportamento de hoje.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Constante explícita em cada chamada ou invólucro desde o início?",
      "decision": "Constantes STEP e REVIEWER e agentType explícito em cada chamada; invólucro stepAgent só se o teto de tamanho passar ou se o varredor do teste estático se mostrar frágil.",
      "basis": "R5 e a seção Desenho da spec; a estimativa (cerca de 700 e 220 caracteres) cabe nos tetos de 253.100 e 400 a mais, e também na leitura mais estreita de 1.000 a mais sobre 252.016.",
      "alternative": "Invólucro desde o início.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Como o teste dinâmico cobre o inventário e guarda modelo e esforço?",
      "decision": "Duas tabelas de rótulos (passos e revisões) com cobertura exigida de cada entrada na união das execuções, reaproveitando as respostas simuladas já existentes em flow.test.mjs; a lista [label, model, effort] do caminho feliz é a constante E119_HAPPY, sem mudança.",
      "basis": "E119_HAPPY (flow.test.mjs:8182) é a lista medida antes do card e já é comparada por dois testes; copiar outra lista duplicaria a mesma prova.",
      "alternative": "Gravar uma lista nova e justificar rótulos cobertos só pelo teste estático.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "As linhas de segurança dos agentes novos podem ser vencidas pelo prompt?",
      "decision": "Não: a ressalva de precedência cobre a regra de leitura e as linhas de segurança; a única liberação é a que a própria linha de efeito externo descreve (item que o prompt diz autorizado pela pessoa).",
      "basis": "A spec manda a regra de leitura valer acima do bloco PROJECT (R4 da spec) e define as linhas de segurança; deixá-las sob 'o prompt vence' as anularia com um bloco PROJECT de consumidor.",
      "alternative": "Ressalva só para a regra de leitura.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": [
    {
      "id": "H1",
      "kind": "decision",
      "what": "DEC de gasto do lote pago da 2.13.0 (E128), que mede a primeira requisição dos agentes novos.",
      "why": "REQ-027: trocar o agentType muda chamada contada; o ganho só se confirma medido, e gasto pede o dono.",
      "blocking": false,
      "workaround": "Os critérios 1 a 3 não dependem da medida; ela fica no relatório do E128."
    }
  ]
}
```
