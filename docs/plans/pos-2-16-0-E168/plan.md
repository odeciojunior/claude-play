# Plano E168 -- Achados menores da 2.16.0 fechados

**Roadmap:** docs/plans/roadmap-pos-2-16-0/

Spec: [spec.md](spec.md). Cinco tarefas, na ordem dos blocos da spec: A (tarefas 1 e 2), B (tarefa 3), C (tarefa 4, depois do E165) e o fechamento (tarefa 5). Todo o trabalho é feito na worktree da branch `feat/E168`; os caminhos abaixo são relativos à raiz dela. Os rótulos A1 a A14, C1 a C5 e T1 a T5 são os itens da tabela de vereditos da spec (`spec.md`, "Veredito por item de SRC-06"), e não números de tarefa.

**Mudança depois da revisão: o item A2 foi recusado** (R2 da spec). A exceção para `git diff`, `git log` e `git status` implementada na tarefa 2 deixava a evidência ler e escrever os arquivos de dados do roadmap, e foi revertida: `plan-tool.mjs` fica como antes, e em `plan-tool.test.mjs` resta um teste de regressão das recusas. O que a tarefa 2 diz sobre o A2 abaixo não vale mais, e na tarefa 5 o A2 entra como recusado (5 recusados e 19 corrigidos).

## Regras comuns a todas as tarefas

- Ler antes de editar: `.claude/rules/productivity-tools.md` e `.claude/rules/workflows-and-lib.md`.
- Test-first: cada teste novo tem o nome começando por `E168 <item>:`, falha antes da mudança e passa depois. As exceções são os testes de regressão, que passam de primeira (A1, que é a conferência de tamanho, C1 e T2) e levam o comentário `regression guard`.
- A conferência de merge reprova asserção removida sem reposição no mesmo arquivo e qualquer linha acrescentada em teste que case `.skip`, `.only` ou `.todo`, mesmo dentro de string. Teste condicional à plataforma usa a opção `{ skip: <condição> && '<motivo>' }` do `test` (convenção de `preflight.test.mjs:2504`), nunca `t.skip()`.
- Não editar `lib/`, `coordinator.js`, `size.test.mjs`, `plugin.json`, o `README.md` da raiz, `AGENTS.md`, a pasta `docs/plans/roadmap-pos-2-16-0/`, a estratégia `docs/plans/2026-12-10-roadmap-pos-2-16-0.md` nem `tools/measure/fixtures/`.
- O repositório é público: nada de caminho de home, nome de projeto privado ou id de sessão em docs e testes.
- Commit ao fim de cada tarefa, no formato `type(scope): description`. Não rodar G7, G8 nem medição paga.

## Tarefas

### Tarefa 1: Folga de tamanho e correções do roadmap-release

Itens A1, A3, A4, A5, A6, A9, A10, A12 e A13. Detalhe de cada correção em `spec.md`, "Critério 1".

1. **A1 primeiro, em commit próprio** (`chore(roadmap-release): ...`). Mover para `workflow/maintainer-notes.md` os comentários de linha inteira fora dos blocos `<embed>` de `roadmap-release.js` (medidos: 54 linhas, 4.693 caracteres), com o texto original, sob o título com o nome da função ou constante que precediam (formato de `maintainer-notes.md:1-40`; se o título já existe, acrescentar nele). Ficam no arquivo: `// <pure>`, `// </pure>`, os marcadores `<embed>` e `Gerado de`, as linhas 20-22 (`flow.test.mjs:1222` lê o começo da linha 20) e qualquer comentário que um teste leia (a suíte decide: o que quebrar volta). As notas são arquivo do plugin: `independence.test.mjs` e `copy-budget.test.mjs` também as leem. Medir com o primeiro check desta tarefa antes de seguir.
2. Testes em `workflow/flow.test.mjs`, ver falhar, corrigir:
   - **A3**: junto dos testes E145 (`flow.test.mjs:5369-5440`), correção de plano com resposta nula que mudou a spec para com `decisao` e o comando de restauração; spec não medida para com `infra`. Código: `release-specplan.js:1107`, medindo como em `release-specplan.js:1110-1112`.
   - **A4**: retomada em que o item do log traz `<repo>` ou `<wt>` não duplica o item vivo em `human`, `acceptedRisks` nem `externalRun`. Código: `restoreFromLog` (`roadmap-release.js:2086-2092`) com `recSafe` (`roadmap-release.js:1719`) só para a chave; o texto do item vivo não muda.
   - **A5**: caso C3 da spec, função pura, junto de `flow.test.mjs:9677-9692`. Código: primeiro `replace` do retorno de `recordSafe` (`roadmap-release.js:39`). Uma asserção existente do teste E146 muda de propósito (`flow.test.mjs:9689`): hoje exige `s('log /srv/p/.git/worktrees/my tree/pt-evidence/T/1.txt') === 'log pt-evidence/T/1.txt'`, e com o regex novo o resultado é `'log <repo>/.git/worktrees/my tree/pt-evidence/T/1.txt'`, que é o que a spec quer (caminho com espaço continua marcado por `<repo>`). Trocar essa única linha pelo valor esperado novo, uma linha por uma linha, sem remover asserção. As outras asserções do teste continuam como estão.
   - **A6**: a recusa não contém o valor passado em `trackerCli` e cita o sufixo `skills/roadmap-tracker/scripts/roadmap.mjs` (ver `flow.test.mjs:4916-4919`, que segue passando: a mensagem ainda diz `trackerCli`). Código: `roadmap-release.js:2386`.
   - **A9**: o prompt de `readPersistedLog` (`roadmap-release.js:2084`) pede `id` em `humanInputs` quando o item tem id `H<n>`, e o esquema `S_RESUMELOG` (`roadmap-release.js:1541`) aceita `id: STR` nesses itens, sem mudar o `HUMAN` usado por outros esquemas além do necessário.
   - **A10**: item com `blocking === true` fica fora dos grupos e nunca é o `keep` (ver `flow.test.mjs:9832-9844`). Código: `pendingOverlaps` (`roadmap-release.js:795-810`).
   - **A12**: renomear os dois testes de `flow.test.mjs:4848` e `flow.test.mjs:4862` para `E168 A12 (E78 AC1): approve-ruling tells to record the refusal with the owner as origin` e `E168 A12 (E78 AC2): human-input tells to record a decision with the owner as origin` (os nomes antigos são os declarados em `removedTests`), e trocar em `assertOwnerStep` (`flow.test.mjs:4835-4840`) a linha `/a DEC of origin user/` por uma asserção do texto novo, uma linha por uma linha. Código: `OWNER_DEC` (`roadmap-release.js:1959`): gravar a origem com `--origin` dizendo que o dono decidiu em pessoa, com a data e as palavras dele.
   - **A13**: o prompt do relatório explica que `<trackerCli>` nos comandos de `pendingOverlaps` é o caminho do `roadmap.mjs` do plugin instalado, o mesmo passado em `trackerCli`. Código: item (3), `roadmap-release.js:3026`.
3. Rodar os checks. `roadmap-release.js` termina em até 240.000 caracteres LF.

Commit das correções: `fix(roadmap-release): achados menores da 2.16.0 no workflow (E168)`.

### Tarefa 2: Correções do plan-tool, do preflight e da referência de config

Itens A2, A7, A8 e A11 (resto do bloco A). Testes primeiro, ver falhar, corrigir.

- **A2**: em `plan-tool.test.mjs`, junto de `plan-tool.test.mjs:660-690` (que não mudam): `git diff`, `git log` e `git status` simples que citam `state.md`, `log.md` ou `decisions.md` da pasta são aceitos; todos os comandos do caso C1 da spec continuam recusados, com uma asserção (`assertRoadmapReadRefused`) para cada um, incluídos `git log -p -- <pasta>/state.md | grep x`, `git diff --no-index /dev/null <pasta>/state.md` e `git log $(cat <pasta>/log.md)`. Código: `roadmapDataRead` (`plan-tool.mjs:61-67`), separando segmentos por `&&`, `||`, `;` e `|` fora de aspas e ignorando um segmento só quando ele começa por um desses três comandos, a saída dele não vai para um pipe (`|`) e ele não tem `-p`, `--patch`, `--no-index`, `$(` nem crase; todo o resto segue recusado.
- **A8**: em `preflight.test.mjs`, caso C2 da spec: `npm test (Linux)` é erro com a palavra `Linux`; `docker run --platform linux/amd64 img` é aceito. O teste `E152 quoted` (`preflight.test.mjs:166`) fica intacto. Código: `proseEnvironment` (`preflight.mjs:128-144`), tirando só a pontuação de borda (`(` no início; `)`, `,`, `.`, `:`, `;`, `!`, `?` no fim); barra não é pontuação de borda.
- **A11**: em `preflight.test.mjs`, junto de `preflight.test.mjs:1194`: merge ignorado e card fora do alvo gera uma linha em `warnings` com o id do card, o SHA ignorado e o motivo. Código: `discoverRoadmap` (`preflight.mjs:783` e `preflight.mjs:832`).
- **A7**: em `workflow/docs.test.mjs`, teste que lê `references/config.md` e procura a frase nova. Texto: na seção Gates (`config.md:35-44`), dizer que `cmd` leva só o comando; uma palavra inteira fora de aspas que nomeia um sistema (`windows`, `macos`, `linux`), sozinha ou colada a pontuação, é erro do preflight; o ambiente vai na célula Environment da tabela de portões.

Commit: `fix(productivity-tools): evidência com git diff, nome de sistema com pontuação e merge ignorado (E168)`.

### Tarefa 3: Rastreador e trava de gasto

Itens T1, T2, T3 e T5 (bloco B).

- **T1**: teste em `roadmap.test.mjs`, junto de `roadmap.test.mjs:3361`: `release` com `--environment` (e outro caso com `--package-state`) dentro do limite da célula, com a frase proibida além do ponto em que o texto do log é cortado, é recusado com `banned-phrase` sob o nome do argumento e nada é gravado. Ver falhar. Código: no comando `release` (`roadmap.mjs:1750-1751`), chamar `refuseBanned` (`roadmap.mjs:389`) sobre os dois valores inteiros, antes de `fitWhat` (`roadmap.mjs:675`).
- **T2** (regression guard, passa de primeira): teste ao lado de `lote-gate.test.mjs:1034` em que `decisions.md` no caminho esperado é um link de arquivo para outra pasta e o veredito é `parar` com o motivo de arquivo errado. Onde o sistema não deixa criar o link, o teste fica pulado pela opção `{ skip: ... }`, calculada antes (tentativa de criar um link numa pasta temporária). `lote-gate.mjs:353-355` não muda.
- **T3**: no item Spend guard de `.claude/rules/measure.md:15`, dizer de qual checkout rodar o `lote-gate.mjs`: o do repositório cujo `docs/plans/<folder>/decisions.md` tem a autorização, porque ele só lê o arquivo do próprio repositório.
- **T5**: em `CLAUDE.md:53`, acrescentar a exceção ratificada: o dono em pessoa registra uma autorização de gasto editando o `decisions.md` à mão, a única exceção à regra de não editar o bloco marcado (DEC-013 de `docs/plans/roadmap-pos-2-15-2/decisions.md`). O texto diz também que um agente nunca escreve nem repassa essa linha de gasto. Manter o arquivo abaixo de 200 linhas e 24 KB. Não tocar o `AGENTS.md`.

Commit: `fix(roadmap-tracker): release recusa frase proibida em argumento longo; regras da trava de gasto (E168)`.

### Tarefa 4: Achados do plan-coordinator, sobre o E165

Itens C1, C4 e C5 (bloco C).

**Antes de começar**: o card E165 precisa estar na branch de release. O executor faz o merge de `release/pos-2.16.0` nesta branch (`git merge release/pos-2.16.0`) antes de qualquer edição desta tarefa. Se o merge do E165 não está em `release/pos-2.16.0`, a tarefa não começa. Os números de linha abaixo são os de antes do E165: localizar por nome depois do merge. `coordinator.js` e `lib/` não podem diferir da branch de release (último check).

- **C1** (regression guard, passa de primeira): em `plan-coordinator/workflow/flow.test.mjs`, junto dos testes E156 (`flow.test.mjs:970-1060`): caminho declarado com mais de 120 caracteres e sem rastro; a mensagem traz os primeiros 120 e não traz o prefixo de 121 (`PATH_CAP`, `commit-step.mjs:21` e `:111`). Usar um caminho com caracteres variados, para o prefixo de 121 não aparecer por acaso.
- **C4**: teste em `progress.test.mjs`, junto de `E158: brief --accept refuses an external step that cannot be voided yet`: a mensagem de `external-not-voidable` cita `release --step <n>`. Ver falhar. Código: `progress.mjs:708`: devolver o passo a `pending` com `progress.mjs apply <progress.json> release --step <n>` e aceitar o brief de novo (a mensagem ainda contém "restaure o texto do brief" e "pending"). Dizer o mesmo em `references/state.md`, junto da lista de códigos (`state.md:79`).
- **C5**: teste novo em `progress.test.mjs`: em `apply --events`, a falha ao anexar a resposta devolve na saída a resposta assinada com `ok: false`, `code: 'answer-not-appended'` e a mensagem; o estado fica gravado e o próximo `read` pergunta. Ver falhar. Código: `progress.mjs:773-774` (a mensagem vai num campo da resposta, cortada para a linha continuar pequena). O caminho de evento único (`progress.mjs:804-805`) não muda. Acrescentar `answer-not-appended` à lista de `references/state.md:79`; a entrada nova diz que o estado foi gravado e que o próximo `read` pergunta.
- **C5 no workflow**: depois do merge do E165, confirmar em `coordinator.js` (`checkWrite`, hoje `coordinator.js:1376-1384`) que ele ainda para em `ok: false` com código diferente de `concurrent-change`; se não parar, a tarefa para e relata, sem editar `coordinator.js`. Acrescentar em `plan-coordinator/workflow/flow.test.mjs` um teste `E168 C5: ...` em que o caminho do brief é uma pasta e a execução termina com status `error`, nomeando `answer-not-appended`. Ver falhar antes da mudança em `progress.mjs`.
- O teste existente `E158: a failed append after the state is saved exits 2 and the next read asks (batch)` (`progress.test.mjs:2451-2470`) exige hoje saída 2 e stderr no caminho `batch`: separar as asserções por caminho (evento único como está; `batch` com saída 1, `ok: false`, o código novo e a mensagem), mantendo o nome do teste e sem reduzir o número de linhas com asserção. Deixar ao lado do laço que gera o nome (`for (const path_ of ['single event', 'batch'])`) um comentário curto dizendo que o caminho `batch` agora sai com 1.

Commit: `fix(plan-coordinator): falha ao anexar resposta para a execução e saída de external-not-voidable documentada (E168)`.

### Tarefa 5: Vereditos no arquivo de seguimentos

Reescrever as listas de `docs/plans/2026-12-10-seguimentos-2-16-0.md`, mantendo os três títulos de seção, com exatamente uma linha de lista (`- `) por achado: 14 em roadmap-release (A1 a A14), 5 em plan-coordinator (C1 a C5) e 5 em Rastreador e trava de gasto (T1 a T5), 24 no total. Os itens com vários achados (E146, E152, E153, E158, E151 e os pares sem id) viram uma linha por achado. Cada linha termina, sem ponto depois, em ``corrigido em `<sha curto>` `` (o commit desta branch que traz a correção, lido de `git log`) ou em `recusado: <motivo>`.

Recusados: A2 (a exceção para `git diff|log|status` deixava a evidência ler e gravar arquivos do roadmap; ver a nota no topo), A14 (R3: o erro do preflight é o comportamento pretendido e nomeia o comando do G8; quem destravar o E141 corrige esse comando na hora), C2 (R7: o filtro não muda o resultado e protege contra mudança no invariante de `lib/progress-state.mjs`), C3 (R8: o resumo antigo faz o próximo `read` perguntar antes de qualquer lançamento) e T4 (R10: o `lote-gate` só lê pastas da tabela `BATCHES`, e nenhuma conferência de arquivo sabe quem digitou a linha). Os outros 19 são "corrigido".

No cabeçalho, acrescentar uma linha dizendo que o E168 fechou a lista e ajustar a frase "Nenhum foi corrigido na 2.16.0" só se ficar contraditória (ela continua verdadeira). A conferência pelo dono é o item H1.

Commit: `docs(plans): vereditos dos seguimentos da 2.16.0 (E168)`.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E168",
  "title": "Achados menores da 2.16.0 fechados",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-16-0/",
  "constraints": [
    "Trabalhar só na worktree da branch da entrega; não editar a pasta docs/plans/roadmap-pos-2-16-0/ nem a estratégia docs/plans/2026-12-10-roadmap-pos-2-16-0.md.",
    "Test-first onde o código muda: cada teste novo começa por E168, falha antes e passa depois; só os de regressão (C1 e T2) passam de primeira.",
    "Nenhuma linha acrescentada em teste casa .skip, .only ou .todo; teste condicional à plataforma usa a opção skip do test, nunca t.skip().",
    "Nenhuma asserção removida sem reposição no mesmo arquivo.",
    "lib/, coordinator.js, size.test.mjs, plugin.json e o README.md da raiz não mudam; nenhuma versão de plugin muda; nenhum teto de tamanho sobe.",
    "O lexer do embed não lê literais de regex: nenhum regex com aspas, crase, chaves ou // em arquivos de lib/; blocos embutidos só são regenerados por embed.mjs.",
    "O repositório é público: nada de caminho de home, nome de projeto privado ou id de sessão em docs e testes.",
    "Mensagens de commit no formato type(scope): description.",
    "Não rodar G7, G8 nem medição paga."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "Folga de tamanho e correções do roadmap-release",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js",
          "plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js",
          "plugins/productivity-tools/skills/roadmap-release/workflow/maintainer-notes.md"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs"
        ]
      },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": ["AC1", "AC3", "C3"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 1, "reasoning": 2, "blast": 1, "verifiability": 0 },
      "checks": [
        {
          "cmd": "node -e \"const n=require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js','utf8').split(String.fromCharCode(13)).join('').length;console.log(n);process.exit(n<=240000?0:1)\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test \"plugins/productivity-tools/**/*.test.mjs\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test \"tools/**/*.test.mjs\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 2,
      "title": "Correções do plan-tool, do preflight e da referência de config",
      "deps": [1],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/scripts/plan-tool.mjs",
          "plugins/productivity-tools/skills/roadmap-release/scripts/preflight.mjs",
          "plugins/productivity-tools/skills/roadmap-release/references/config.md"
        ],
        "test": [
          "plugins/productivity-tools/scripts/plan-tool.test.mjs",
          "plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs"
        ]
      },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": ["AC1", "AC3", "C1", "C2"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 1, "reasoning": 1, "blast": 1, "verifiability": 0 },
      "checks": [
        {
          "cmd": "node --test plugins/productivity-tools/scripts/plan-tool.test.mjs plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test \"plugins/productivity-tools/**/*.test.mjs\"",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 3,
      "title": "Rastreador e trava de gasto",
      "deps": [2],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.mjs",
          ".claude/rules/measure.md",
          "CLAUDE.md"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs",
          "tools/measure/lote-gate.test.mjs"
        ]
      },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": ["AC1", "C4"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 0, "reasoning": 1, "blast": 1, "verifiability": 0 },
      "checks": [
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs tools/measure/lote-gate.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test \"plugins/**/*.test.mjs\" \".claude/hooks/*.test.mjs\" \"tools/**/*.test.mjs\"",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 4,
      "title": "Achados do plan-coordinator, sobre o E165",
      "deps": [3],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/plan-coordinator/scripts/progress.mjs",
          "plugins/productivity-tools/skills/plan-coordinator/references/state.md"
        ],
        "test": [
          "plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs",
          "plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "apply --events com falha no anexo da resposta -> resposta assinada { ok: false, code: 'answer-not-appended' }"
      ],
      "consumes": [],
      "covers": ["AC1", "AC3"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 1, "reasoning": 1, "blast": 1, "verifiability": 0 },
      "checks": [
        {
          "cmd": "git log --format=%s HEAD | grep \"^merge: E165 \"",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test \"plugins/productivity-tools/**/*.test.mjs\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools | grep \" 0 WARN, 0 FAIL\"",
          "expect": "exit 0"
        },
        {
          "cmd": "git diff --exit-code --stat release/pos-2.16.0 -- plugins/productivity-tools/lib plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 5,
      "title": "Vereditos no arquivo de seguimentos",
      "deps": [1, 2, 3, 4],
      "files": {
        "create": [],
        "modify": [
          "docs/plans/2026-12-10-seguimentos-2-16-0.md"
        ],
        "test": []
      },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": ["AC2"],
      "testFirst": { "exempt": "só documentação" },
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 0, "reasoning": 0, "blast": 0, "verifiability": 1 },
      "checks": [
        {
          "cmd": "test \"$(grep -c '^- ' docs/plans/2026-12-10-seguimentos-2-16-0.md)\" = 24",
          "expect": "exit 0"
        },
        {
          "cmd": "test \"$(grep -cE '^- .*(corrigido em `[0-9a-f]{7,40}`|recusado: .+)$' docs/plans/2026-12-10-seguimentos-2-16-0.md)\" = 24",
          "expect": "exit 0"
        }
      ]
    }
  ],
  "evidence": [
    {
      "ac": "AC1",
      "kind": "test",
      "command": "grep -rq \"E168\" plugins/productivity-tools --include=\"*.test.mjs\" && node --test --test-name-pattern \"E168\" \"plugins/productivity-tools/**/*.test.mjs\"",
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
    },
    {
      "ac": "AC3",
      "kind": "test",
      "command": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools | grep \" 0 WARN, 0 FAIL\" && node --test plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    }
  ],
  "rulings": [
    {
      "id": "R12",
      "question": "Como caber os três blocos e o fechamento em no máximo cinco tarefas de cerca de quatro arquivos?",
      "decision": "Bloco A em duas tarefas (o workflow, com 4 arquivos; plan-tool, preflight e config.md, com 6), bloco B em uma (5 arquivos, dois deles com uma frase), bloco C em uma (4) e o fechamento em uma (1).",
      "basis": "O ownerNote limita a cinco tarefas na ordem dos blocos; os 20 arquivos não dividem em quatro exatos, e os arquivos a mais são pares de código e teste com mudanças pequenas.",
      "alternative": "Seis ou sete tarefas com no máximo quatro arquivos.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R13",
      "question": "Como declarar como removidos os dois testes E78 que são só reescritos?",
      "decision": "Renomeá-los para nomes que começam por E168 A12 e citam o E78, de modo que os nomes antigos de removedTests deixem de existir.",
      "basis": "test-extract removed não confirma uma entrada cujo nome continua no arquivo (scripts/test-extract.mjs, 'o nome continua no arquivo em HEAD'), e o item A12 precisa de um teste com E168 no nome.",
      "alternative": "Manter os nomes e acrescentar um teste E168 A12 à parte.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R14",
      "question": "O que fazer com o teste E158 do caminho batch, que exige saída 2 e que o R9 da spec contradiz?",
      "decision": "Mudar as asserções do caminho batch para a resposta assinada ok false com saída 1, mantendo o nome do teste (gerado em laço) e o número de linhas com asserção, com um comentário curto ao lado do laço dizendo que o caminho batch agora sai com 1.",
      "basis": "O R9 muda esse comportamento de propósito; o nome concatenado não pode ser declarado em removedTests, então o teste não é removido nem renomeado.",
      "alternative": "Separar o laço em dois testes com nomes literais.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": [
    {
      "id": "H1",
      "kind": "acceptance",
      "what": "O dono confere docs/plans/2026-12-10-seguimentos-2-16-0.md: cada achado diz corrigido com o commit ou recusado com o motivo.",
      "why": "AC2 é verificado por pessoa.",
      "blocking": false,
      "workaround": "As correções entram na branch de release; a conferência fecha o card."
    }
  ],
  "removedTests": [
    {
      "file": "plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
      "name": "E78 AC1: approve-ruling tells to record the refusal through the roadmap-tracker",
      "why": "Reescrito e renomeado: o auxiliar assertOwnerStep deixa de exigir 'a DEC of origin user' e passa a exigir o texto novo de OWNER_DEC (R6).",
      "gate": "G1"
    },
    {
      "file": "plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
      "name": "E78 AC2: human-input tells to record a decision through the roadmap-tracker",
      "why": "Reescrito e renomeado: o auxiliar assertOwnerStep deixa de exigir 'a DEC of origin user' e passa a exigir o texto novo de OWNER_DEC (R6).",
      "gate": "G1"
    }
  ]
}
```
