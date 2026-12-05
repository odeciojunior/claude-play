# Plano E130 -- Lentes spec e quality em paralelo, com quality restrita

Spec: `spec.md` nesta pasta. Execução em modo Agent (um implementador e um revisor por tarefa), num worktree criado a partir de `release/pos-2.10.4`, no WSL. As citações `arquivo:linha` valem em `77444d11`; depois da Tarefa 1 as linhas do `.js` sobem, então localize pelo nome.

Abreviações: `WF` = `plugins/productivity-tools/skills/roadmap-release/workflow`.

Em toda tarefa: rodar a suíte inteira, `embed.mjs --check` nos cinco alvos, o lint do plugin, os dois `claude plugin validate` e a medida de caracteres LF; o relatório da tarefa traz o número medido (254408 antes do card). Nenhum teto de teste muda nem é criado.

## Tarefas

### Tarefa 1: Liberar espaço movendo comentários para as notas do mantenedor

Sem mudança de comportamento: nenhuma linha de código, linha em branco ou byte dentro de `<embed>` muda.

Criar `WF/maintainer-notes.md` e mover para ele, com o texto idêntico (mesma indentação e mesmo `//`, em blocos cercados), estes blocos de `WF/roadmap-release.js`, cada um sob um título com o nome da função ou constante que ele precede:

| Linhas em `77444d11` | Título nas notas |
|---|---|
| `:22-50` | ARGS e RETURN (referência dos argumentos do workflow) |
| `:364-366` | `gateFromCapture` |
| `:805-806` | `annotateAuthorizedHuman` |
| `:909-911` | `recordCommands` |
| `:1443-1444` | `RUN_TOKEN` |
| `:1623-1624` | `readSlices` |
| `:1743-1744` | `discCmd` |
| `:2050-2051` | `grp` (em `recordStatus`) |
| `:2207-2208` | `persistMergeRisks` |
| `:3003-3004` | `FINISH` |

Esses blocos somam 6136 caracteres LF. No `.js` ficam as linhas `:20-21`, os marcadores `<pure>` e `<embed>`, os separadores `// ----` e uma única linha nova, logo depois da `:21`, em comentário, que aponta para `maintainer-notes.md` (até 150 caracteres). A linha em branco `:51` fica.

Prova: antes de editar, rodar a medida e registrar a falha do limite (254408 > 249000). Depois, os dois primeiros checks: o check mecânico (código idêntico ao de `77444d11`, cada comentário removido presente igual nas notas, uma só linha acrescentada, na posição 22) e a medida (no máximo 249000). Os testes de `copy-budget.test.mjs`, `encoding.test.mjs` e `independence.test.mjs` varrem o arquivo novo e entram pela suíte inteira.

Commit só com os dois arquivos.

### Tarefa 2: restrictedRound aceita a rodada depois da spec

Primeiro o teste, em `WF/review.test.mjs`, junto do bloco de re-revisão restrita (`:559-605`, auxiliares `rCtx`, `rTask`, `rImpl`, `F`). Nome: `E130 AC2: after a spec fix the quality round is restricted even with no open finding`. Afirmar, com `taskReview: { restricted: true }`, `afterSpec: true` e `was: { iss: [], head: 'h1' }`:

- `restrictedRound` verdadeiro;
- `buildTaskReviewPrompt` com `kind` `quality` traz `Mode: restricted, quality` e o intervalo do `review-package.mjs` parte de `h1`;
- com um achado sem `id` em `was.iss`, `restrictedRound` falso e intervalo inteiro (C1);
- `taskIssues` com um achado com `id` que nenhum veredito fechou o mantém.

Ver falhar. Depois mudar só `restrictedRound` (`WF/roadmap-release.js:537-541`, região `<pure>` fora de `<embed>`): aceita `was.iss` vazio quando `c.afterSpec === true`, continua exigindo `id` em todo achado e `taskReview.restricted`; sem `afterSpec`, nada muda. `buildTaskReviewPrompt` (`:622-633`) e `taskIssues` (`:543-550`) não mudam. A afirmação de `review.test.mjs:592` continua igual.

### Tarefa 3: Rodada 1 das lentes em paralelo e quality-restricted1 depois de correção da spec

Primeiro os testes e o executor simulado.

`WF/fixtures/flow-exec.mjs`: resposta padrão nova para `:t<k>:quality-restricted1` (e `1b`) com `commitsInRange: 3`, junto da de `:320`, que não casa com esse rótulo.

`WF/flow.test.mjs`, testes novos:

- `E130 AC1: spec1 e quality1 saem no mesmo tick` -- `exec({ latency: true })`, `tickOf('E1:t1:spec1') === tickOf('E1:t1:quality1')` (padrão de `:8372-8386`), spec despachada antes de quality.
- `E130 AC2: correção da spec leva à quality-restricted1` -- `E1:t1:spec1` pede correção e `E1:t1:spec2` volta limpa com `headSha` novo. Ordem: `quality1`, `spec-fix1`, `spec2`, `quality-restricted1`. O prompt traz `Mode: restricted, quality` e o intervalo parte da cabeça da quality 1; modelo, esforço e `agentType` iguais aos de `E1:t1:quality1`; o `diffPath` termina em `_tmp/E1-t1-quality-restricted1.diff`; roda sem `taskReview.restricted` na configuração. Um segundo caso dá à quality 1 um achado bloqueante com `id`: ele vai em `Previous:` e, sem veredito que o feche, leva a `quality-fix1`.
- `E130 C3: sem correção da spec não há quality-restricted` (guarda: passa já antes da mudança).
- `E130 C2: spec que falha descarta a quality 1` -- `spec-fix1` BLOCKED: `E1:t1:quality1` vem antes de `E1:t1:spec-fix1` (falha antes da mudança); nenhum `quality-restricted` nem `quality-fix`.
- `E130 C1: achado sem id na quality 1 faz a quality-restricted1 sair completa` -- mesmo rótulo, sem `Mode: restricted`.
- `E130 C4: quality 1 nula leva a quality1b completa` -- com correção da spec; `E1:t1:quality1` vem antes de `E1:t1:spec-fix1` (falha antes da mudança); `quality1b` sem `Mode: restricted` e nenhum `quality-restricted`.
- `E130 C5a: retomada depois de morte em spec-fix1` e `E130 C5b: retomada depois de morte em quality1` -- com `makeJournal` (`WF/fixtures/flow-exec.mjs:28-53`) no padrão dos testes de retomada existentes. (a): `spec1` e `quality1` vêm do diário e nenhuma chamada `impl` ou de correção já concluída se repete. (b): as duas lentes rodam ao vivo e nada que commita se repete.

Testes existentes que mudam:

- `a fix round that ends in NEEDS_HUMAN stops an authorized external task at once` (`:1789-1803`): mesmo nome; a linha `:1800` dá lugar à afirmação da R6 da spec (`E1:t1:quality1` antes de `E1:t1:spec-fix1`; depois de `spec-fix1`, nenhum rótulo `E1:t1:(spec|quality)` de revisão ou correção, inclusive `quality1b`, `quality-fix1`, `quality2`, `quality-restricted1`). A parada e o registro do efeito continuam afirmados.
- `E125_MAX_TICKS` (`:8390`): de 48 para 43; as 51 chamadas continuam.
- Conferir os usos de `spec-fix1` no arquivo. Outro teste existente só muda para inserir `E<n>:t<k>:quality1` antes da correção da spec ou acrescentar `quality-restricted1`; nenhuma afirmação sai e nenhum `deepEqual` vira `includes` ou algo mais frouxo. O relatório lista cada teste ajustado, com antes e depois.

Em `tools/measure/run-batch.test.mjs`, no teste `B2: startup refusals on the task slice`, os quatro literais de `TASK_SLICE_LITERALS` (`byId: true })`, `taskReview: TR`, `taskIssues(r, cx)`, `revAgent(buildTaskReviewPrompt(`) passam a ser trocados na primeira ocorrência a partir de ``wf.indexOf('reviewLoop(`T${t.n}:${kind}`,')``; os casos `tr.restricted === true`, `function restrictedRound(` e `function taskIssues(` continuam na primeira ocorrência do arquivo. O array `cases`, os `assert.rejects` e `claudeCalls(fake).length === 0` não mudam; nada mais muda em `tools/measure/`.

Ver falhar. Depois implementar em `WF/roadmap-release.js`, no laço por tarefa (`:2702-2723`):

- antes de `for (const kind of ['spec', 'quality'])`, a rodada 1 das duas lentes sai por `parallel`, spec antes de quality, com o rótulo, `revAgent` (`:2016`), `buildTaskReviewPrompt` sobre `ctxFor` (`:2111`), `diffPath`, modelo e esforço de hoje; o contexto de cada lente fica guardado e é o `cx` que o `truth` usa quando o resultado guardado é consumido;
- a função de revisão de cada `reviewLoop` devolve o guardado na rodada `1` e chama ao vivo em `1b` e seguintes (`lib/release-shared.mjs:96-98`, sem mudança);
- um contador na função de correção da spec; com correção e quality 1 não nula, a rodada 1 da quality é a chamada ao vivo `E<n>:t<k>:quality-restricted1` (`1b` na repetição), com `ctxFor` levando `round: 1`, `prev: fmt(achados da quality 1)`, `taskReview: { restricted: true }`, `afterSpec: true`, `was: { iss: achados da quality 1, head: headSha da quality 1 }`, `diffPath` `${WT}/_tmp/${E}-t${t.n}-quality-restricted1.diff`, modelo `reviewModelFor(t)` e `effortFor`;
- com quality 1 nula não há rodada restrita (`quality1b` completa);
- rodadas 2 em diante, correções, escalada, `haltOn`, `byId`, `halted` e `fail` ficam como estão (`:2710-2722`).

Restrições estáticas que continuam sem mudança: `review.test.mjs:755-764` e `:900` (o `for`, `revAgent(`, `model: rvModel || reviewModelFor(t)` e `effort: effortFor(rvModel || reviewModelFor(t))` dentro do trecho de `reviewLoop` até `if (loop.halted)`), `prompts.test.mjs:305-311` (`model` e `effort` na mesma linha, também na chamada por `parallel`; quatro `effort: 'high'`) e `:522-531`. Nenhum prompt, rótulo, modelo ou esforço de chamada existente muda.

`plugins/productivity-tools/skills/roadmap-release/references/config.md:22`: trocar a frase "It is off by default (two loops, today's model)" por texto que diga que a rodada 1 de spec e quality sai junta e que, quando a spec corrigiu algo, a quality revê só as correções da spec em modo restricted, mesmo com `restricted` desligado. O resto da linha fica.

O check de medida exige no máximo 252000 e crescimento de no máximo 3000 sobre o commit da Tarefa 1 (o último que tocou `maintainer-notes.md`), somando as Tarefas 2 e 3.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E130",
  "title": "Lentes spec e quality em paralelo, com quality restrita",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-10-4/",
  "constraints": [
    "Não editar a pasta do roadmap.",
    "Sem subida de versão, push, tag, claude -p, lote pago ou credenciais; o repositório é público: só caminhos relativos e nenhum dado privado em texto commitado.",
    "Todo commit tem assunto type(scope): description, termina com a linha Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com> e não leva linha Claude-Session.",
    "Nenhuma afirmação de teste sai nem fica mais frouxa; teste existente só muda como a spec permite; nenhum teto de teste muda nem é criado.",
    "Nenhum byte muda dentro de <embed>, nenhum módulo de lib/ muda, e release-specplan.js e coordinator.js não mudam.",
    "Texto de prompt, rótulo, modelo e esforço de chamada que continua existindo não mudam; nenhuma revisão sai de caminho algum.",
    "Cada tarefa informa no relatório os caracteres LF de roadmap-release.js medidos depois dela.",
    "AGENTS.md é link simbólico e não se edita; comandos que podem esperar stdin rodam com < /dev/null."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "Liberar espaço movendo comentários para as notas do mantenedor",
      "deps": [],
      "files": {
        "create": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/maintainer-notes.md"
        ],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js"
        ],
        "test": []
      },
      "writes": [],
      "produces": [
        "workflow/maintainer-notes.md com os comentários movidos"
      ],
      "consumes": [],
      "covers": [],
      "testFirst": {
        "exempt": "verificação: só comentários mudam de arquivo, nenhuma linha de código; a prova é o check mecânico e a medida LF, que falha antes (254408 > 249000)"
      },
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
          "cmd": "node -e 'const fs=require(\"fs\"),cp=require(\"child_process\"),d=\"plugins/productivity-tools/skills/roadmap-release/workflow/\";const lf=s=>s.replace(/\\r\\n/g,\"\\n\").split(\"\\n\");const o=lf(cp.execFileSync(\"git\",[\"show\",\"77444d11:\"+d+\"roadmap-release.js\"],{encoding:\"utf8\",maxBuffer:1e7}));const n=lf(fs.readFileSync(d+\"roadmap-release.js\",\"utf8\"));const notes=lf(fs.readFileSync(d+\"maintainer-notes.md\",\"utf8\"));const split=a=>{let e=false;const code=[],com=[];for(const l of a){if(/^\\s*\\/\\/ <embed/.test(l))e=true;if(e||/^\\s*\\/\\/ (<\\/?pure>|<\\/?embed|----)/.test(l)||/^\\s*\\/\\//.test(l)===false)code.push(l);else com.push(l);if(/^\\s*\\/\\/ <\\/embed>/.test(l))e=false}return{code,com}};const minus=(a,b)=>{const m=new Map();for(const l of b)m.set(l,(m.get(l)||0)+1);return a.filter(l=>{const k=m.get(l)||0;if(k){m.set(l,k-1);return false}return true})};const A=split(o),B=split(n);const same=A.code.join(\"\\n\")===B.code.join(\"\\n\");const removed=minus(A.com,B.com),added=minus(B.com,A.com),missing=minus(removed,notes);const pointer=n[19]===o[19]&&n[20]===o[20]&&added.length===1&&n[21]===added[0]&&added[0].includes(\"maintainer-notes.md\");console.log(JSON.stringify({codeSame:same,removed:removed.length,added:added.length,missing:missing.length,pointer}));process.exit(same&&pointer&&removed.length>0&&missing.length===0?0:1)' < /dev/null",
          "expect": "exit 0, uma linha JSON com codeSame true, added 1, missing 0 e pointer true"
        },
        {
          "cmd": "node -e 'const n=require(\"fs\").readFileSync(\"plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js\",\"utf8\").replace(/\\r\\n/g,\"\\n\").length;console.log(n);process.exit(n<=249000?0:1)' < /dev/null",
          "expect": "exit 0, imprime os caracteres LF, no máximo 249000"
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
          "cmd": "claude plugin validate . < /dev/null",
          "expect": "exit 0"
        },
        {
          "cmd": "claude plugin validate plugins/productivity-tools < /dev/null",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 2,
      "title": "restrictedRound aceita a rodada depois da spec",
      "deps": [
        1
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/review.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "restrictedRound(ctx): verdadeiro com ctx.afterSpec === true, ctx.taskReview.restricted e ctx.was.iss vazio ou com id em todo achado"
      ],
      "consumes": [],
      "covers": [
        "AC2",
        "C1"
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
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/review.test.mjs < /dev/null",
          "expect": "exit 0"
        },
        {
          "cmd": "node -e 'const fs=require(\"fs\"),cp=require(\"child_process\"),d=\"plugins/productivity-tools/skills/roadmap-release/workflow/\";const len=s=>s.replace(/\\r\\n/g,\"\\n\").length;const c=cp.execFileSync(\"git\",[\"log\",\"-1\",\"--format=%H\",\"--\",d+\"maintainer-notes.md\"],{encoding:\"utf8\"}).trim();const b=len(cp.execFileSync(\"git\",[\"show\",c+\":\"+d+\"roadmap-release.js\"],{encoding:\"utf8\",maxBuffer:1e7}));const n=len(fs.readFileSync(d+\"roadmap-release.js\",\"utf8\"));console.log(JSON.stringify({chars:n,sinceTask1:n-b}));process.exit(n<=252000&&n-b<=3000?0:1)' < /dev/null",
          "expect": "exit 0, chars no máximo 252000 e sinceTask1 no máximo 3000"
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
          "cmd": "claude plugin validate . < /dev/null",
          "expect": "exit 0"
        },
        {
          "cmd": "claude plugin validate plugins/productivity-tools < /dev/null",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 3,
      "title": "Rodada 1 das lentes em paralelo e quality-restricted1 depois de correção da spec",
      "deps": [
        1,
        2
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js",
          "plugins/productivity-tools/skills/roadmap-release/references/config.md"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/fixtures/flow-exec.mjs",
          "tools/measure/run-batch.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "chamada E<n>:t<k>:quality-restricted1 (e quality-restricted1b) depois de correção da spec"
      ],
      "consumes": [
        {
          "task": 2,
          "sig": "restrictedRound(ctx): verdadeiro com ctx.afterSpec === true, ctx.taskReview.restricted e ctx.was.iss vazio ou com id em todo achado"
        }
      ],
      "covers": [
        "AC1",
        "AC2",
        "C1",
        "C2",
        "C3",
        "C4",
        "C5"
      ],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": {
        "ambiguity": 1,
        "reasoning": 2,
        "blast": 2,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs < /dev/null",
          "expect": "exit 0"
        },
        {
          "cmd": "node -e 'const fs=require(\"fs\"),cp=require(\"child_process\"),d=\"plugins/productivity-tools/skills/roadmap-release/workflow/\";const len=s=>s.replace(/\\r\\n/g,\"\\n\").length;const c=cp.execFileSync(\"git\",[\"log\",\"-1\",\"--format=%H\",\"--\",d+\"maintainer-notes.md\"],{encoding:\"utf8\"}).trim();const b=len(cp.execFileSync(\"git\",[\"show\",c+\":\"+d+\"roadmap-release.js\"],{encoding:\"utf8\",maxBuffer:1e7}));const n=len(fs.readFileSync(d+\"roadmap-release.js\",\"utf8\"));console.log(JSON.stringify({chars:n,sinceTask1:n-b}));process.exit(n<=252000&&n-b<=3000?0:1)' < /dev/null",
          "expect": "exit 0, chars no máximo 252000 e sinceTask1 no máximo 3000"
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
          "cmd": "claude plugin validate . < /dev/null",
          "expect": "exit 0"
        },
        {
          "cmd": "claude plugin validate plugins/productivity-tools < /dev/null",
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
      "command": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Quais blocos de comentário a Tarefa 1 move além do cabeçalho?",
      "decision": "Os blocos que precedem gateFromCapture, annotateAuthorizedHuman, recordCommands, RUN_TOKEN, readSlices, discCmd, grp, persistMergeRisks e FINISH; com o cabeçalho :22-50 somam 6136 caracteres LF em 77444d11.",
      "basis": "Medida por script descartável: o arquivo cai para 248272 antes da linha de ponteiro, abaixo do teto de 249000 da R2 da spec; são blocos de justificativa e histórico, e o contrato curto de nameKey fica junto do código.",
      "alternative": "Mover também outros blocos curtos de assinatura para ganhar mais folga.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Como provar a Tarefa 1 sem teste novo de teto?",
      "decision": "Tarefa isenta de test-first, provada por um comando node no próprio check (código idêntico ao de 77444d11, comentários removidos presentes nas notas, uma só linha acrescentada) e pela medida LF com limite.",
      "basis": "A spec pede check mecânico, proíbe teste de teto novo e a tarefa não muda linha de código.",
      "alternative": "Um teste permanente comparando com o commit de base, que quebraria na primeira mudança posterior do arquivo.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Contra qual base medir o crescimento das Tarefas 2 e 3?",
      "decision": "Contra o último commit que tocou maintainer-notes.md, que é o da Tarefa 1.",
      "basis": "As Tarefas 2 e 3 não tocam as notas; o comando não depende do assunto nem do hash do commit.",
      "alternative": "Fixar no plano um número medido só depois da Tarefa 1.",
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
      "what": "Lote pago do cenário fixo com DEC de gasto e autorização de publicação da versão que leva este card.",
      "why": "O card muda chamadas contadas (REQ-027); nenhum corte nem mudança de revisão é publicado sem lote pago comparando os achados com a base (risco do card).",
      "blocking": false,
      "workaround": "O card termina com os critérios verdes na release branch, sem subida de versão, push nem tag."
    }
  ]
}
```
