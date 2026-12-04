# Plano E123 -- Evidência externa obsoleta para cedo

Spec: `spec.md` desta pasta. Base: `release/pos-2.10.4` (`d1b7f419`, já com E122, E127 e E129). Execução no worktree `/home/odecio/projects/claude-play-wt/E123`, branch `feat/pos-2-10-4-E123`, modo Agent: um implementador por tarefa com prova vermelha antes e verde depois, revisão por tarefa (card Pesado) e revisão final. Os caminhos abaixo são relativos a `plugins/productivity-tools/`; `workflow/` é `skills/roadmap-release/workflow/`.

As âncoras da spec são anteriores ao E129. As atuais:

| Âncora na spec | Posição atual |
|---|---|
| `CMD_CAP` e `recordCmd` (`:1065-1071`) | `roadmap-release.js:1088-1097` |
| `S_EVID` (`:1568`) | `roadmap-release.js:1590` |
| `lastGood` (`:1907`) | `roadmap-release.js:1929` |
| `persistReviews` e `fail` (`:2076-2095`) | `roadmap-release.js:2102-2121` |
| `readKey`, `recAt`, setup, `K0` (`:2371-2386`) | `roadmap-release.js:2402-2423` |
| closed blockers e versão anterior (`:2389-2394`) | `roadmap-release.js:2393-2434` |
| workflow filho (`:2404`) | `roadmap-release.js:2436-2448` |
| `runEvidence` (`:2719-2747`) | `roadmap-release.js:2762-2790` |
| `branchGates` e chamador (`:2764-2810`) | `roadmap-release.js:2807-2853` |
| re-sync (`:2862`) | `roadmap-release.js:2906` |
| ação `defect` e status bloqueado (`:2936-2944`) | `roadmap-release.js:2980-2988` |
| notas de registro da re-revisão (`:2559`) | `roadmap-release.js:2600-2602` |
| `run-record.mjs` `key`, `signed`, `approve` | `scripts/run-record.mjs:67-78`, `:120-145` |

Tamanho medido: `roadmap-release.js` com 250.322 caracteres LF. Teto deste card: 252.300 (R1).

## Tarefas

### Tarefa 1: Subcomando stale e campos novos do key no run-record

Primeiro os testes em `scripts/run-record.test.mjs` (usar `makeRepo`, `rr`, `run`, `payload`, `commitFile`, `readRun`, `TRAILER`; `run-record.test.mjs:11-38`, `:200`), ver falhar, depois `scripts/run-record.mjs`.

Subcomando `stale <wt> <dir> <E> <payload>`. Payload: `{ headSha, br, target, targetTip, roadmapDir, beforeKey, fp, rows: [{ ac, command, exit }], why, trailer }`. O `run.json` é commitado: o registro não leva `log` de linha nem os comandos de `beforeEvidence` (R2).

- Sai 2 sem commit e sem tocar em `run.json` quando `headSha` ou `targetTip` não é SHA completo (`^[0-9a-f]{40}([0-9a-f]{24})?$`, como o `fullSha` de `roadmap-release.js:410-412`), `br`, `target`, `roadmapDir`, `beforeKey` ou `fp` não é texto não vazio, ou `rows` não é lista não vazia em que toda linha tem `ac` e `command` em texto.
- Grava `run.stale` (payload sem `trailer`, mais `E` vindo do argumento e `version: pluginVersion()`; cada linha só com `ac`, `command` e `exit`, e fora desses campos e dos do payload acima nada é copiado, em particular `log` e `before`) sobre o `run.json` lido como o `approve` lê (`k.recorded ?? { schema: 'run/1' }`), mantém as outras chaves e commita só `<dir>run.json` com o assunto `<E>: run record (stale)` e o trailer. Extrair do `approve` (`:135-144`) a escrita e o commit numa função comum, sem mudar o que o `approve` faz.

Campo novo do `key`: um só, `staleStop: { tip, what, doNow }`, impresso apenas quando a parada cedo pode valer. Calcular numa função à parte, juntada no ramo `key` antes de `signed`, para o campo entrar no `digest`. Condições, todas (senão a saída é a de hoje, sem chave nova):

- `recorded.stale` existe, passa na mesma validação de forma e `stale.version` é igual a `pluginVersion()`;
- mesmo head: `merge-base --is-ancestor <stale.headSha> HEAD` passa e todo commit de `<stale.headSha>..HEAD` tem assunto que começa por `<E>: run record (` ou `<E>: review log` (com `E` de `stale.E`) e muda só `<dir>run.json` ou `<dir>reviews.md`;
- o alvo só ganhou registro: `tip = git rev-parse <stale.target>`, `stale.targetTip` é ancestral de `tip` e todo arquivo de `git diff --name-only <stale.targetTip>..<tip>` começa por `stale.roadmapDir` com a barra final.

`what` e `doNow` são em inglês, como os outros textos de ação. `what` nomeia, por linha, o critério, o comando e a saída, e o `headSha`. `doNow` diz que a evidência externa desses critérios falhou em `<headSha>` com os gates verdes, que o gates-fix voltou bloqueado (`why`) e que nada foi commitado desde então; manda atualizar o estado externo que os comandos conferem, rodando antes os comandos de `beforeEvidence` da configuração, quando houver (sem listá-los); depois, só com a confirmação da pessoa, adicionar um commit vazio em `<br>` com o assunto `<E>: external state refreshed` e rodar de novo com o `resumeWith` desta ação; se a falha for defeito da branch, commitar a correção em `<br>` e rodar de novo.

Atualizar o comentário de cabeçalho e `USAGE`.

Testes (repositório temporário, branch `alvo` criada no commit base, branch de trabalho própria):

- `E123 AC1 stale`: grava, `run.stale.E` é o argumento, `run.stale.version` é a versão do plugin, sem `trailer`, `spec` e `plan` de um `approve` anterior sobrevivem; com um payload que traz `log` numa linha e `before` no topo, o texto de `run.json` não tem as chaves `"log"` nem `"before"`; assunto e arquivo único do commit; um `approve` posterior mantém `stale`; `key` imprime `staleStop` com `tip` igual a `git rev-parse alvo`, e continua imprimindo depois de um commit `E9: review log (failed)` que só cria `reviews.md`; o `digest` confere o objeto com o campo novo; `staleStop.what` traz critério, comando e `headSha`; `staleStop.doNow` traz `why`, `beforeEvidence`, `E9: external state refreshed`, o nome da branch e `resumeWith`.
- `E123 AC2 commit novo` (C5): commit vazio `E9: external state refreshed`; commit com assunto `E9 gates-fix: x`; commit com assunto `E9: review log` que muda outro arquivo; `headSha` que não é ancestral. Cada um sai sem `staleStop`.
- `E123 outro E`: com o registro gravado para `E9`, um commit `E8: review log (failed)` que só muda `reviews.md` faz o `key` sair sem `staleStop`: o `run.stale.E` não cobre commits de registro de outro entregável.
- `E123 C6 e C2`: ponta de `alvo` com commit só sob `roadmapDir` imprime `staleStop` com o `tip` novo; com um arquivo fora dele (inclusive pasta irmã com o mesmo prefixo sem a barra) não imprime; `targetTip` que não é ancestral não imprime.
- `E123 versão`: `run.stale.version` trocada num commit de registro (`E9: run record (stale)`, só `run.json`) faz o `key` sair sem `staleStop`.
- `E123 sem registro e inválido`: sem `stale`, as chaves impressas pelo `key` são exatamente `recorded, spec, plan, tree, version, digest`; cada payload inválido (inclusive `headSha` ou `targetTip` abreviado) sai 2 e o `HEAD` não muda; SHA de 64 hex passa na forma.

Commit: `feat(productivity-tools): E123, run-record grava a evidência externa obsoleta e o key a confere`.

### Tarefa 2: A parada grava o registro stale

Primeiro os testes em `workflow/flow.test.mjs`, ao lado do bloco E122 (`flow.test.mjs:5826-5900`); reusar `planRows`, `extRow`, `deploy` (`:1495-1497`), `both`, `gm`, `FULL`, `withSync`, `reviewedAt`, `logPrompt`, `finalApproveOf`, com `args: { authorizeExternal: ['E1:AC1'] }` e `withSync(null, FULL('abc1234'))`. A medida da evidência no mock usa `headSha` completo igual ao dos gates, para não virar `infra`. Ver os testes positivos falharem, depois mudar `workflow/roadmap-release.js`.

Implementação:

- Função pura `staleRecordCmd(RR, wt, dir, E, payload) -> string | null`, logo depois de `recordCmd` (`:1097`): `node "<RR>" stale "<wt>" <dir> <E> <qJson(payload)>`; acima de `CMD_CAP`, refaz só com `why` vazio; se ainda passar, `null` (R5).
- `runEvidence`: quando toda linha com saída diferente de 0 teve resultado e é externa (`p.external !== false`), devolve também `stale: { headSha: normSha(ev.headSha), rows }`, com `rows = { ac, command, exit }`, sem `log`; senão `stale` é falso. `summary`, `ok` e o ramo `infra` não mudam (R4).
- `branchGates`: guardar o `stale` da medida da própria volta (gates vermelhos não herdam o da volta anterior). No ramo `fx.status === 'BLOCKED'` (`:2839`), só com `tag === ''` e `stale`: `out.staleCmd = staleRecordCmd(...)` com `{ ...stale, br, target: TARGET, targetTip: normSha(sync.targetTip), roadmapDir: RM, beforeKey: BEFORE_KEY, fp, why: String(fx.summary).slice(0, 600), trailer: TRAILER }`; com `null`, `out.concerns.push('run record: stale evidence left out, the command is above CMD_CAP; the next run reviews again')`. `kind` e mensagem de falha não mudam.
- `const BEFORE_KEY = fnv1a(JSON.stringify(canon(BEFORE_EVIDENCE)))`, logo depois de `BEFORE_EVIDENCE` (`:1489`), com os mesmos helpers de `GATES_KEY` (`:1474`); `fp` é o fingerprint do plano (`:2466`).
- `persistReviews` (`:2102-2113`): a linha `Run first:` passa a levar o `approve` (quando há `stages`) e depois `out.staleCmd` (só com `tag === 'failed'`), unidos por `(ignore a failure), then, as a separate command:` e fechados por `(ignore a failure).` (R3). Sem nenhum dos dois, o prompt é byte a byte o de hoje. Não mudar a condição de retorno antecipado nem criar chamada.

Testes:

- `E123 AC1 grava`: linha externa falha, gates-fix `BLOCKED`: o prompt de `E1:review-log-failed` tem `Run first:` com `run-record.mjs" stale "/wt/E1" docs/plans/x-E1/ E1 '`; o payload decodificado tem o `headSha` da medida, `target`, `targetTip` igual a `FULL('abc1234')` (o do `E1:sync`), `br`, `roadmapDir`, `beforeKey` igual ao `fnv1a` do `canon` da lista de `beforeEvidence` da configuração do teste, `fp`, `rows` só com a linha que falhou e só com `ac`, `command` e `exit` (nenhuma chave `log` nem `before`), `why` igual ao `summary` do gates-fix; existe um único rótulo `E1:review-log-failed` e nenhum rótulo novo.
- `E123 AC1 com approve`: com revisão final aprovada e `headSha` completo (`reviewedAt(FULL('c7'))`), o prompt tem o `approve ... final` antes do `stale`, nessa ordem, com `then, as a separate command:` entre eles.
- `E123 AC2 não grava`: partindo da mesma fixture e mudando um fator por teste: uma linha não externa também falha; uma linha fica sem resultado; gates vermelhos com `BLOCKED` (`lintRedNoFix`); esgotamento de `maxFixRounds` sem `BLOCKED`; gates do re-sync (`regates`) com evidência externa falhando e `BLOCKED`; evidência `infra`. Em nenhum, prompt algum contém `run-record.mjs" stale`.
- `E123 CMD_CAP`: pela função pura (`loadReleasePure`): comando longo por causa de `why` sai com `why` vazio e dentro de 6000; `command` longo demais dá `null`.

Commit: `feat(productivity-tools): E123, a parada só em linhas externas grava a falha com o headSha`.

### Tarefa 3: A retomada para cedo com a ação stale-evidence

Primeiro os testes em `workflow/flow.test.mjs`, ver os de parada cedo falharem, depois `workflow/roadmap-release.js`.

Implementação, um bloco só, depois do bloco de versão anterior (`:2434`) e antes do comentário do workflow filho (`:2436`), com `const ST = K0?.recorded?.stale`: se `K0?.staleStop`, `normSha(K0.staleStop.tip) === normSha(lastGood)`, `!noteE` (DEC-049), `MODE === 'run'` (uma retomada em plan-only não roda evidência, revisão nem portões, e a parada cedo só bloquearia a spec e o plano), `ST.beforeKey === BEFORE_KEY` e toda linha de `ST.rows` ainda autorizada (`authorized(`${E}:${r.ac}`)` ou `authorized(`${E}:${r.ac}@${ST.fp}`)`, a mesma regra de `evidenceHolds`, `:778-784`, com o fingerprint gravado, porque o plano ainda não foi lido) (R7), então `op('stale-evidence', E, K0.staleStop.what, K0.staleStop.doNow, { ...A, deliverables: [E] })` e `return fail('externo', 'stale evidence, see the action')`. Mesmo head, alvo só com registro e mesma versão do plugin já vêm decididos pelo `key`. Nada mais muda: sem texto de ação no workflow (R2) e sem mudança no prompt do setup nem nas notas de registro (R6).

Testes:

- Fixture da retomada: um auxiliar roda a primeira parada da Tarefa 2 e tira o payload do comando `stale` do prompt do log. Num repositório temporário (`execFileSync`), faz um commit base, cria a branch de nome `payload.target` e uma branch de trabalho, reescreve `payload.headSha` e `payload.targetTip` para o `HEAD` desse repositório (os SHAs do mock não existem nele), grava com o `scripts/run-record.mjs` real, lê o `key` real e usa o `recorded` e o `staleStop` impressos em `signedOut(...)` na resposta de `E1:setup` (como `recordedSetup`, `:5602`), trocando no `staleStop` só o `tip` por `FULL('abc1234')` (a ponta que o `preflight` do mock devolve). O auxiliar aceita um passo extra entre o `stale` e o `key`, para as variantes. Um caso de controle sem passo extra tem `staleStop`.
- `E123 AC1 retomada` (C6), duas variantes: args sem nota, com `authorizeExternal: ['E1:AC1']`; e o `resumeWith` da ação `defect` da primeira parada sem a nota-modelo não respondida, como a sessão faz (com o marcador o workflow recusa o lançamento antes de qualquer chamada; DEC-049). Resultado: `failKind` `externo`; nenhum workflow filho e nenhum rótulo `E1:` de spec, plano, `t<n>:`, `progress`, `sync`, `final-`, gates, `evidence`, `gates-fix` ou `review-log`; nenhum `status-blocked`; exatamente uma ação `stale-evidence`, sem ação `defect`; o `doNow` traz `E1: external state refreshed` e `resumeWith`, o `what` traz o comando, e o `resumeWith` da ação tem `deliverables: ['E1']`.
- `E123 AC2 caminho de hoje` (C1, C3): um teste por fator, cada um mudando só ele na fixture. Pelo passo extra, com o `key` real deixando de imprimir `staleStop`: commit novo na branch de trabalho; ponta do alvo com arquivo fora de `roadmapDir`; `run.stale.version` trocada num commit de registro. No lado do workflow: `staleStop.tip` diferente de `pre.targetHead`; nota real do dono; `beforeEvidence` da configuração diferente na retomada; critério de `rows` sem autorização (retomada sem `authorizeExternal`: a ação de hoje, `authorize-external`, aparece); `recorded` sem `stale`; cópia corrompida do `key` em `E1:setup` e nas releituras (`record-key-r1`, `r2`). Em todos: não há ação `stale-evidence` e o workflow filho roda; fora do caso sem autorização, que segue a retenção de hoje, a revisão final e os gates rodam como no teste de retomada existente (`:5833-5845`). Esses passam na primeira execução; cada um fica vermelho se a condição correspondente sair do `key` ou da guarda.
- `E123 commit vazio na re-revisão` (conformidade): retomada sem `staleStop`, tarefa já commitada em `E1:progress` e as revisões da última tarefa devolvendo um commit a mais em `commitsInRange` (o vazio `E1: external state refreshed`): o entregável faz merge sem rodada de correção.

- Correção da revisão da tarefa: uma retomada em `plan-only` roda o workflow filho; com duas linhas externas gravadas e só uma autorizada não há `stale-evidence` (fica vermelho se `every` virar `some`); com dois entregáveis selecionados o `resumeWith` da ação traz só o parado.

Commit: `feat(productivity-tools): E123, a retomada sem mudança para cedo e pede a atualização do estado externo`.

Correção da DEC-048, antes desta tarefa e fora do roadmap-release.js: `recordOnlyTip` (run-record.mjs) aceita, além do que está sob `roadmapDir`, só arquivos que casam `^docs/reports/\d{4}-\d{2}-\d{2}-[^/]+-run\.md$`, o relatório que a própria execução commita no alvo; em `run-record.test.mjs`, com o script real num repositório temporário, o commit do tracker mais o relatório dá `staleStop`, e um caminho parecido em outra pasta, numa subpasta ou com outro nome não dá. A fixture de retomada desta tarefa também commita um arquivo de relatório no alvo. Isso se afasta do ponto 8 da spec, que supunha só o tracker escrevendo no alvo.

### Tarefa 4: Documentar a ação e conferir o repositório

Primeiro o teste em `workflow/docs.test.mjs` (`E123: operator.md and SKILL.md describe stale-evidence`, ao lado de `:53-61`): existe a linha de tabela que começa por ``| `stale-evidence` |`` e cita `external state refreshed` e a confirmação da pessoa; `SKILL.md` cita `stale-evidence` e o mesmo assunto. Ver falhar.

- `skills/roadmap-release/references/operator.md`: linha nova na tabela de ações, depois de `human-act` (`:32`): a evidência externa falhou com gates verdes, o gates-fix voltou bloqueado e nada mudou desde então; nenhuma revisão rodou; atualizar o estado externo conforme o `doNow`, escrever o commit vazio `<E>: external state refreshed` na branch só com a confirmação da pessoa e rodar o `resumeWith`; defeito da branch: commitar a correção e rodar.
- `skills/roadmap-release/SKILL.md`: regra curta acrescentada ao fim do item 8 do passo 6 (`:69`), sem renumerar os itens: para `stale-evidence`, o commit vazio só com a confirmação da pessoa de que o estado externo foi atualizado; a sessão nunca o escreve por conta própria.

Depois rodar a suíte inteira, o `embed.mjs --check` nos cinco alvos e o lint do plugin. Sem bump de versão, sem push, sem tag.

Commit: `docs(productivity-tools): E123, a ação stale-evidence no operator.md e no SKILL.md`.

## Notas de integração

- DEC-048: desvio do ponto 8 da spec; o relatório de execução commitado no alvo não invalida o registro (regra estrita de caminho). Um merge de outro entregável ou um commit de docs no alvo continua invalidando.

O E122 já está na base: o `staleStop` entra no objeto assinado pelo `digest`, e o `approve` roda antes do `stale`. O E124 e o E125 ainda crescem `roadmap-release.js`. Para o lote pago do E128 (REQ-027): o caminho feliz não muda chamada nem prompt; só o prompt de `review-log-failed` muda na parada gravada, e a retomada parada cedo faz menos chamadas.

Depois do commit vazio de atualização a revisão final roda de novo: o status bloqueado gravado no alvo mudou a ponta do alvo e a árvore da branch depois do sync, e `skipReview` (`roadmap-release.js:221-225`) exige os dois iguais. Fica declarado para a medida do E128; pular essa revisão, se for desejado, é um card à parte.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E123",
  "title": "Evidência externa obsoleta para cedo",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-10-4/",
  "constraints": [
    "roadmap-release.js termina este card com no máximo 252.300 caracteres LF (mede 250.322 antes; os testes permitem 255.000 e 286.500, e o E124 e o E125 ainda crescem o mesmo arquivo). Texto e montagem vão para run-record.mjs antes de crescer o workflow; passar de 255.000 não é opção sem decisão do dono.",
    "Não mudar release-specplan.js (teto 120.000), coordinator.js nem plugins/productivity-tools/lib/. Se lib/ precisar mudar, rodar embed.mjs nos cinco alvos de .claude/rules/workflows-and-lib.md.",
    "Caminho feliz sem mudança de prompt nem de número de chamadas; a parada não cria chamada de agente; o workflow não executa efeito externo.",
    "Cada tarefa que muda código tem prova vermelha antes e verde depois; cada teste de regra nova falha se a regra for removida ou invertida.",
    "Cada tarefa toca no máximo 4 arquivos; commits type(scope): description com a linha Co-Authored-By da sessão.",
    "Sem bump de versão, sem push, sem tag; o repositório é público: nenhum caminho local nem dado privado em texto commitado; AGENTS.md é link simbólico e não se edita.",
    "Comandos que podem esperar stdin rodam com < /dev/null.",
    "Não editar a pasta do roadmap."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "Subcomando stale e campos novos do key no run-record",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/scripts/run-record.mjs"
        ],
        "test": [
          "plugins/productivity-tools/scripts/run-record.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "run-record.mjs stale <wt> <dir> <E> <payload>",
        "run-record.mjs key -> { staleStop: { tip, what, doNow } }"
      ],
      "consumes": [],
      "covers": [
        "AC1",
        "AC2",
        "C2",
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
          "cmd": "node --test plugins/productivity-tools/scripts/run-record.test.mjs plugins/productivity-tools/scripts/signed-output.test.mjs plugins/productivity-tools/scripts/encoding.test.mjs plugins/productivity-tools/scripts/independence.test.mjs < /dev/null",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 2,
      "title": "A parada grava o registro stale",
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
        "staleRecordCmd(RR, wt, dir, E, payload) -> string | null"
      ],
      "consumes": [
        {
          "task": 1,
          "sig": "run-record.mjs stale <wt> <dir> <E> <payload>"
        }
      ],
      "covers": [
        "AC1",
        "AC2"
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
          "cmd": "node -e \"const n=require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js','utf8').split('\\r\\n').join('\\n').length;console.log(n);process.exit(n<=252300?0:1)\" < /dev/null",
          "expect": "exit 0, imprime um número até 252300"
        }
      ]
    },
    {
      "n": 3,
      "title": "A retomada para cedo com a ação stale-evidence",
      "deps": [
        1,
        2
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
        "operator action stale-evidence"
      ],
      "consumes": [
        {
          "task": 1,
          "sig": "run-record.mjs key -> { staleStop: { tip, what, doNow } }"
        },
        {
          "task": 2,
          "sig": "staleRecordCmd(RR, wt, dir, E, payload) -> string | null"
        }
      ],
      "covers": [
        "AC1",
        "AC2",
        "C1",
        "C3",
        "C6"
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
          "cmd": "node -e \"const n=require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js','utf8').split('\\r\\n').join('\\n').length;console.log(n);process.exit(n<=252300?0:1)\" < /dev/null",
          "expect": "exit 0, imprime um número até 252300"
        }
      ]
    },
    {
      "n": 4,
      "title": "Documentar a ação e conferir o repositório",
      "deps": [
        3
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/references/operator.md",
          "plugins/productivity-tools/skills/roadmap-release/SKILL.md"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs"
        ]
      },
      "writes": [],
      "produces": [],
      "consumes": [
        {
          "task": 3,
          "sig": "operator action stale-evidence"
        }
      ],
      "covers": [
        "AC1"
      ],
      "testFirst": true,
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
      "question": "Qual o teto de tamanho próprio deste card para roadmap-release.js?",
      "decision": "252.300 caracteres LF, no máximo 1.978 a mais que os 250.322 medidos, conferido por checks das Tarefas 2 e 3, sem teste permanente novo. Se a Tarefa 2 ou a 3 passar de 252.300, os primeiros recortes são a fusão em staleStop (já no desenho: conferir que nenhuma condição que o key decide voltou ao workflow) e reduzir a mensagem do fail para 'stale evidence, see the action'.",
      "basis": "Estimativa de cerca de 1.950 caracteres com os textos fora do workflow (medida da evidência, função do comando, ramo BLOCKED, BEFORE_KEY, Run first e a guarda da retomada com beforeKey e autorização): a margem até o teto é pequena, e o código deve sair curto; sobram cerca de 2.700 até 255.000 para o E124 e o E125.",
      "alternative": "Usar só os 255.000 de size.test.mjs.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Onde os textos what e doNow da ação stale-evidence são montados?",
      "decision": "Em run-record.mjs: o key imprime um só campo, staleStop { tip, what, doNow }, no lugar de staleSame e staleTarget da spec, e só quando o registro vale para o mesmo head, o alvo só ganhou commits de registro e a versão do plugin é a mesma; o workflow só repassa. O payload da spec perde o log das linhas e não leva os comandos de beforeEvidence (log e before saem; entram beforeKey, o fnv1a do canon da lista, e fp); doNow cita os comandos de beforeEvidence da configuração sem listá-los. A spec continua aprovada como está e a diferença fica declarada aqui.",
      "basis": "O run.json é commitado na branch e o repositório pode ser público, então o registro não leva trecho de log nem comando de preparo. O pedido manda preferir mover texto para um script não embutido a crescer o workflow, e a spec (Deixado para o plano) aponta run-record.mjs para what e doNow; um campo só, impresso quando pode disparar, encurta a guarda e a saída que o agente copia.",
      "alternative": "Manter staleSame e staleTarget da spec e montar os textos no workflow, cerca de 700 caracteres a mais, com log e comandos de preparo no registro.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "O que o Run first do log leva quando há approve e stale na mesma parada?",
      "decision": "Os dois, approve primeiro, cada um com falha ignorada; o stale entra só no log de tag failed.",
      "basis": "A seção Pontos de contato com o E122 da spec fixa essa ordem e prevalece sobre a frase 'quando não há stages' do passo 3, escrita para antes da integração; é o caso comum, com revisão final aprovada antes dos gates. O segundo log (blocked-record) não regrava.",
      "alternative": "Gravar o stale só quando não há approve, o que perderia o registro no caso comum.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Que forma runEvidence devolve para branchGates?",
      "decision": "Um campo stale, falso ou { headSha, rows: [{ ac, command, exit }] }, calculado ali, em vez de headSha, failed (com log e external) e notRun separados.",
      "basis": "É interface interna de um só consumidor; a regra do passo 2 da spec fica igual e o arquivo cresce menos.",
      "alternative": "Devolver headSha, failed e notRun e filtrar em branchGates, como o passo 1 descreve.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "O que fazer quando o comando stale passa de CMD_CAP?",
      "decision": "Refazer só com why vazio; se ainda passar, não gravar e registrar um concern. As linhas não têm log para cortar.",
      "basis": "A spec pede log e why cortados para caber em CMD_CAP (roadmap-release.js:1088); o log não vai mais no registro (R2), sobra o why; sem registro, a retomada segue o caminho de hoje, o lado seguro.",
      "alternative": "Cortar progressivamente ou descartar linhas, o que deixaria a ação incompleta.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "A nota de registro da re-revisão precisa citar o assunto external state refreshed?",
      "decision": "Não: o prompt não muda; a Tarefa 3 fixa por teste que a conferência do script aceita o commit a mais.",
      "basis": "reviewTruth (roadmap-release.js:126-132) exige só o mínimo de commits e o commit vazio não tem diff; mudar runRecNote mudaria o prompt de toda retomada. O teste não prova o julgamento do revisor sobre o assunto.",
      "alternative": "Citar o assunto nas notas de roadmap-release.js:2600-2601.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R7",
      "question": "Uma correção que não pede commit (configuração, autorização ou versão do plugin) pode ficar presa na parada cedo?",
      "decision": "Não: a parada cedo exige ainda a mesma versão do plugin (run.stale.version, conferida pelo key), o mesmo beforeKey e todo rows[].ac ainda autorizado para o entregável (conferidos pelo workflow, com o fp do plano gravado no registro para reconhecer o item ligado). Qualquer diferença segue o caminho de hoje.",
      "basis": "São mudanças que podem resolver ou alterar a evidência sem nenhum commit; antes do workflow filho o plano não foi lido, então o fingerprint vem do registro (evidenceHolds, roadmap-release.js:778-784, aceita o item solto ou ligado). A spec não pede esses campos: acréscimo declarado aqui.",
      "alternative": "Parar cedo só por head e alvo, como a spec descreve, e exigir o commit vazio também nesses casos.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R8",
      "question": "O relatório de execução que a própria parada commita no alvo invalida o registro?",
      "decision": "Não: o alvo pode ter ganho arquivos sob roadmapDir e arquivos docs/reports/<data>-<ids>-run.md, casados por regra estrita; qualquer outro caminho segue o caminho de hoje (DEC-048).",
      "basis": "Toda execução que chega ao resultado commita o relatório no alvo (roadmap-release.js, reportPathFor e o prompt do relatório); sem isso a parada cedo só valeria em teste simulado. A parada cedo também commita relatório, com ids e data da retomada, e por isso não serve guardar o caminho exato. Afasta-se do ponto 8 da spec.",
      "alternative": "Guardar o caminho exato do relatório no registro; manter a regra estrita e declarar o limite; regravar o registro depois do relatório.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
