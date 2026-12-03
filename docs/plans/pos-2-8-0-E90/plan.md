# Plano E90 -- Correções finais e decisões dos rulings sem perda

Spec: `docs/plans/pos-2-8-0-E90/spec.md`. Todo o trabalho acontece no worktree da branch `e90-revisao`. Os testes das tarefas rodam no container Linux por `node tools/gate/linux-run.mjs` seguido do arquivo ou glob entre aspas (DEC-037, DEC-038). Mensagens de commit sem a linha `Claude-Session`.

Caminhos curtos usados abaixo, todos sob `plugins/productivity-tools/`:

- `JS` = `skills/roadmap-release/workflow/roadmap-release.js`
- `REV` = `skills/roadmap-release/workflow/review.test.mjs`
- `FLOW` = `skills/roadmap-release/workflow/flow.test.mjs`
- `FX` = `skills/roadmap-release/workflow/fixtures/flow-exec.mjs`
- `TRK` = `skills/roadmap-tracker/scripts/roadmap.mjs`
- `TRKT` = `skills/roadmap-tracker/scripts/roadmap.test.mjs`
- `EV18` = `skills/roadmap-tracker/references/events/18-executor-decision.md`
- `FR` = `agents/final-reviewer.md`

## Orçamento do roadmap-release.js

Base: 281.990 caracteres LF (medida em `8b80156`, igual à da spec). Teto do card: 282.540 (DEC-041, 550 de crescimento). Trava geral: 284.500, conferida em `skills/roadmap-release/workflow/discovery-slices.test.mjs:122`. As Tarefas 1 e 3 medem o arquivo antes e depois (o comando está nos `checks` e imprime o tamanho) e anotam o crescimento por peça.

As divisões da R5 da spec (240, 180, 130) são metas; quem decide o corte é o total de 550. A estimativa deste plano é apertada: peças 1 e 2 juntas em cerca de 480 a 500, peça 3 em cerca de 150 a 185, total acima de 550. Por isso o código novo no `JS` é o mais compacto possível: mensagens curtas, uma linha por passo, sem comentário novo, e um helper local só se a medida mostrar que ele economiza. Nada existente sai nem encurta (DEC-023, DEC-041). Se depois da forma mais compacta o total passar de 282.540, sai a parte `JS` da terceira peça inteira (R5 da spec); o `--act` do tracker fica. Não usar a reserva da DEC-041 nem subir a trava sem DEC nova.

## Tarefas

### Tarefa 1: O laço para na regressão e o final-fix não começa diante de decisão

1. Medir o `JS`.
2. Em `REV`, junto aos testes de `runReviewLoop` (`review.test.mjs:530`, `:633`, `:672`), escrever os testes novos:
   - achado A na rodada 1, B na 2, A na 3: com `maxFix` 2 o resultado é `ok: false`, `msg` com `<stage>: regression`, o número do fix e o achado A; com `maxFix` 3, para do mesmo jeito e o contador de fixes fica em 2; `env.reviews` recebe o registro;
   - com `byId`, mesmo id e texto diferente duas rodadas depois conta como regressão (C1);
   - achado que persiste desde a rodada imediatamente anterior segue a escalada de `nextTier`, sem virar regressão (por exemplo A, A, A com `tier: 'haiku'` chega a `opus`);
   - estágio `final` com `decide: true` e achado `category: 'decisao'`: `kind: 'decisao'`, achado no `msg`, zero fixes; sem a opção, o mesmo achado vai ao fix, inclusive num estágio de tarefa ou `spec` (C2);
   - guarda no fonte: só a chamada `reviewLoop('final'` passa `decide: true` (no molde de `review.test.mjs:544-553`);
   - `FR`, na seção `## Review mode`, contém a regra da divergência: `category: decisao`, `severity: critical`, citando o id do ruling ou da DEC pendente.
3. Ver falhar.
4. No `JS`, em `runReviewLoop` (`roadmap-release.js:580-625`):
   - acumulador local dos achados enviados a correção nas rodadas já fechadas; o `fixable` da volta entra nele no fim da volta;
   - logo depois de `iss = truth(r)` da re-revisão (`:607`) e antes do `sameFinding` de `:608`: regressão é o achado de `iss` que `sameFinding` (com `env.blqIds` e `opt.byId`) casa contra o acumulador e não casa contra o `fixable` da volta atual. Com regressão, `record(r, iss)` e retorno `{ ok: false, kind: kindOf(<regressões>), msg }`, com `msg` = `<stage>: regression` depois do fix `k`, a ação (ajustar spec ou plano depois de ler o log) e `fmt` dos achados que voltaram;
   - antes de `fix` (`:597`): se `opt.decide` e algum achado de `fixable` é `decisao`, `record(r, iss)` e retorno `{ ok: false, kind: 'decisao', msg }` com os achados, sem chamar o fix;
   - na chamada do laço final (`:3191`), acrescentar `decide: true` às opções. Nenhum outro estágio recebe a opção.
   - `sameFinding`, `nextTier`, `intArg(A.maxFixRounds, 2, 0)`, a assinatura `async function runReviewLoop(`, o briefing e o prompt do `final-fix` não mudam.
5. Em `FR`, perto da linha de `Previous issues` (`final-reviewer.md:40`), item novo: quando spec e código divergem sobre um ruling da spec ou sobre uma DEC pendente da entrega (status pendente em `decisions.md`), o achado é `category: decisao`, `severity: critical`, citando o id do ruling ou da DEC. Os trechos conferidos por `scripts/agent-contracts.test.mjs:54-74` e `:168-174` e por `flow.test.mjs:2590-2592` ficam.
6. Ver passar `REV`; rodar `FLOW`, `prompts.test.mjs`, `scripts/agent-contracts.test.mjs` e a suíte de `tools/measure` (`review-loop.test.mjs` lê o bloco puro do `JS`). Um teste existente que esperava `final-fix` diante de achado `decisao` é ajustado ao comportamento novo, sem apagar teste.
7. Medir o `JS` (no máximo 282.540), anotar o crescimento das duas peças e commitar.

### Tarefa 2: add-decision aceita --act no tracker

1. Em `TRKT`, junto de `roadmap.test.mjs:1018-1052`, escrever os testes:
   - `--act R1` grava `<texto>. [R1] <frase de alcance>` na célula de decisão, e `brief` segue com 0 erros do checker;
   - mesma entrega, mesmo ato e mesmo texto: `{ id, existing: true }`, `changed` vazio, pasta idêntica byte a byte;
   - texto diferente com a linha pendente: mesmo id, `existing: true`, `changed` com `decisions.md`, células de decisão e de alternativa descartada reescritas na mesma linha, demais células iguais, sem linha nova;
   - texto diferente com a linha ratificada, e também com a rejeitada: DEC nova, `existing: false`;
   - mesmo ato em outra entrega: DEC própria;
   - sem `--act`: o comportamento por texto exato fica igual (o teste de `:1018` continua valendo);
   - `--act` com valor fora de `[A-Za-z0-9_.-]+` é erro de uso (exit 2); célula acima de `cellChars` com o marcador é recusada com `cell-too-long`.
2. Ver falhar.
3. Em `TRK`: `act` em `VALUE_OPTIONS` (`roadmap.mjs:39-43`), `[--act <id>]` na linha `add-decision` do `HELP` (`:65`) e a lógica em `'add-decision'` (`:1190-1217`). O marcador `[<id>]` fica entre o texto e `scopePhrase`, para `SCOPE_TAIL_RE` (`:519`) casar no fim. Com `--act`, procurar entre as linhas de origem `executor` da mesma entrega com o mesmo marcador: texto igual em qualquer status devolve a existente; senão, a linha pendente é reescrita (substituição na linha crua, como em `reject`, `:1355`, com `checkCell`); senão, DEC nova. `COMMAND_NAMES` não muda; `check-roadmap.mjs` não muda.
4. Em `EV18`, passo 1: a forma do comando ganha `[--act <id>]` e uma frase curta com as três regras de deduplicação. O orçamento de prosa (`scripts/prose-budget.test.mjs:216-225`) continua verde.
5. Ver passar `TRKT` e `scripts/prose-budget.test.mjs`; commitar.

### Tarefa 3: Os rulings viram DEC uma vez por ato e não se perdem

1. Medir o `JS`.
2. Em `FX` (`flow-exec.mjs:157-161`): quando o comando traz `--act`, a chave de `seenDecisions` é entrega e ato. Mesmo comando devolve `existing: true` sem `changed`; comando diferente com a DEC fora de `ratifiedDecisions` devolve `existing: true` com `decisions.md` em `changed`; DEC ratificada com comando diferente recebe id novo. Sem `--act`, a chave segue o comando. Os valores de `seenDecisions` continuam sendo ids.
3. Em `FLOW`, perto de `flow.test.mjs:4627`, escrever os testes:
   - execução `plan-only` e depois completa, com o texto do ruling R1 reescrito: uma única DEC, e todo `add-decision` das duas traz `--act` com `R1`;
   - entrega que para depois da spec carregada e antes de `executing` (por exemplo na revisão do plano): o registro de bloqueio tem `add-decision` com `--act`;
   - registro de `executing` que falha: o registro pós-merge (`docs1`) tem os `add-decision`; com `executing` bem sucedido, não tem;
   - `recordCommands` com ruling longo e `act`: a célula (texto, ponto, marcador e frase de alcance) não passa de `cellChars` e o texto inteiro vai em `cuts` (C3).
   Atualizar o esperado de `rulingDecisions` (`flow.test.mjs:4122-4128`) com `act`. Os testes do E58 e do E78 (`flow.test.mjs:4377-4480`) continuam sem `add-decision`. Contagens existentes de comandos que mudem por causa do registro de bloqueio (por exemplo `flow.test.mjs:3602`, `:3672`) são ajustadas, sem apagar teste.
4. Ver falhar.
5. No `JS`:
   - `rulingDecisions` (`roadmap-release.js:1204-1206`) leva `act: r.id`;
   - `recordCommands` (`:1039-1046`) acrescenta `--act <id>` (com `shq`) quando `d.act` existe e desconta o marcador do espaço do texto na conta de `fit`; sem `d.act`, o comando fica idêntico ao de hoje;
   - registro de bloqueio (`:3427`): passa `rulings: r.rulings`;
   - registro de `executing` (`:2937-2940`): quando falha, guarda os rulings numa variável ou campo declarado antes do trecho pós-merge; `docsRc` (`:2416-2417`) troca `decisions: []` por `rulingDecisions` desse valor, vazio nos outros casos. `docsMaybe` (`:2423`) segue com `decisions: []`. `recordVerdict`, `holdIds` e `dynContract` não mudam.
6. Medir o `JS`. Se passar de 282.540, compactar o código novo das três peças; se ainda passar, aplicar o corte da R5 da spec: reverter toda a parte `JS` desta tarefa, junto com as mudanças de `FX` e `FLOW` que dependem dela (ainda não commitadas), manter o commit da Tarefa 2, anotar no relato as medidas e que o AC3 fica aberto no workflow (H1).
7. Em `plugins/productivity-tools/README.md`, item novo no fim de "Open gaps" (antes de `## License`): no agy, o laço de revisão ainda não para por regressão contra rodadas anteriores, o `final-fix` ainda corrige um achado `decisao` e os registros de bloqueio e pós-merge ainda não levam os rulings; o `--act` chega ao agy pelas funções do `JS` (E90); sem porte (DEC-004). Com o corte, o item diz em vez da última parte que o `--act` existe no tracker mas nenhum dos dois workflows o passa.
8. Ver passar `FLOW`; rodar o gate do card: G10 (suíte inteira no container, que inclui `tools/measure`), G2 e G5. Medir o `JS` uma última vez e commitar. Sem bump de versão (DEC-042).

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E90",
  "title": "Correções finais e decisões dos rulings sem perda",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-8-0/",
  "constraints": [
    "Trabalhar somente no worktree da branch e90-revisao.",
    "Testes das tarefas pelo container Linux: node tools/gate/linux-run.mjs seguido do arquivo ou glob entre aspas (DEC-037, DEC-038). Gate do card: G10, G2 e G5.",
    "roadmap-release.js com no máximo 282540 caracteres LF (DEC-041, 550 sobre 281990); acima disso sai a parte .js da terceira peça inteira (R5 da spec), mantendo o --act do tracker; sem usar a reserva, sem tirar nem encurtar o que existe e sem subir a trava de 284500.",
    "Não mudar o texto do briefing nem o prompt do final-fix; a assinatura async function runReviewLoop( e o literal intArg(A.maxFixRounds, 2, 0) ficam iguais; sameFinding e nextTier não mudam.",
    "roadmap-release-agy.py, lib/, coordinator.js e check-roadmap.mjs não mudam (DEC-004, DEC-042).",
    "Nada pago e não rodar o CLI agy.",
    "Repositório público: nenhum caminho de perfil de usuário nem nome de outro projeto nos arquivos.",
    "Mensagens de commit sem a linha Claude-Session. Sem push e sem bump de versão (DEC-042)."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "O laço para na regressão e o final-fix não começa diante de decisão",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js",
          "plugins/productivity-tools/agents/final-reviewer.md"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/review.test.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/discovery-slices.test.mjs",
          "plugins/productivity-tools/scripts/agent-contracts.test.mjs",
          "tools/measure/review-loop.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "runReviewLoop(env, stage, review, fix, truth, opt) com opt.decide e parada por regressão"
      ],
      "consumes": [],
      "covers": [
        "AC1",
        "AC2",
        "C1",
        "C2"
      ],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": {
        "ambiguity": 1,
        "reasoning": 2,
        "blast": 1,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/skills/roadmap-release/workflow/review.test.mjs\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/skills/roadmap-release/workflow/*.test.mjs\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/scripts/agent-contracts.test.mjs\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node tools/gate/linux-run.mjs \"tools/measure/**/*.test.mjs\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node -e \"const n=require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js','utf8').replace(/\\r\\n/g,'\\n').length;console.log(n);process.exit(n<=282540?0:1)\"",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 2,
      "title": "add-decision aceita --act no tracker",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.mjs",
          "plugins/productivity-tools/skills/roadmap-tracker/references/events/18-executor-decision.md"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs",
          "plugins/productivity-tools/scripts/prose-budget.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "add-decision --act <id>"
      ],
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
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/skills/roadmap-tracker/scripts/*.test.mjs\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/scripts/prose-budget.test.mjs\"",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 3,
      "title": "Os rulings viram DEC uma vez por ato e não se perdem",
      "deps": [
        1,
        2
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js",
          "plugins/productivity-tools/skills/roadmap-release/workflow/fixtures/flow-exec.mjs",
          "plugins/productivity-tools/README.md"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/discovery-slices.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "rulingDecisions(rulings) -> [{ text, scope, discarded, act }]"
      ],
      "consumes": [
        {
          "task": 2,
          "sig": "add-decision --act <id>"
        }
      ],
      "covers": [
        "AC3",
        "C3"
      ],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": {
        "ambiguity": 1,
        "reasoning": 2,
        "blast": 1,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node tools/gate/linux-run.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js",
          "expect": "exit 0"
        },
        {
          "cmd": "node -e \"const n=require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js','utf8').replace(/\\r\\n/g,'\\n').length;console.log(n);process.exit(n<=282540?0:1)\"",
          "expect": "exit 0"
        }
      ]
    }
  ],
  "evidence": [
    {
      "ac": "AC1",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/review.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/review.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC3",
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
      "question": "Como dividir o trabalho em poucas tarefas?",
      "decision": "Três tarefas: as duas paradas do laço com a regra do final-reviewer; o --act do tracker; os rulings no .js com fixture, lacuna agy e gate do card.",
      "basis": "As peças 1 e 2 mexem na mesma função e no mesmo arquivo de teste; o tracker não custa ao .js e sobrevive ao corte; a terceira peça fica por último no .js, como pede a spec.",
      "alternative": "Uma tarefa por peça, ou uma única tarefa para tudo.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Um achado que persiste desde a rodada imediatamente anterior e também foi enviado numa rodada mais antiga conta como regressão?",
      "decision": "Não. Regressão é o achado que casa contra o acumulador das rodadas anteriores e não casa contra o fixable da volta atual.",
      "basis": "O AC1 fala de achado já corrigido, e a spec deixa a rodada imediatamente anterior com sameFinding e nextTier sem mudança, com os testes de escalada verdes; sem a exclusão, um achado persistente pararia antes de a escalada chegar a opus.",
      "alternative": "Tratar como regressão todo casamento contra o acumulador, o que corta a rodada bônus da escalada.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Como tratar o orçamento, se a estimativa das três peças passa de 550?",
      "decision": "As parcelas 240, 180 e 130 são metas e o total de 550 decide; o código novo é escrito na forma mais compacta, medido nas Tarefas 1 e 3, e só se o total ainda passar sai a parte .js da terceira peça, como manda a R5 da spec.",
      "basis": "Estimativa do plano sobre os trechos tocados: peças 1 e 2 em cerca de 480 a 500 e peça 3 em cerca de 150 a 185; a spec permite que a sobra de uma peça sirva outra e fixa o corte pelo total (DEC-041).",
      "alternative": "Usar a reserva da DEC-041 ou cortar de antemão a terceira peça.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Quando o registro pós-merge leva os rulings num caminho que não passou por executing nesta execução?",
      "decision": "Só quando o registro de executing desta execução falhou, marcado por um valor guardado na falha; a retomada de um merge interrompido não leva rulings.",
      "basis": "A R4 da spec restringe o pós-merge à falha de executing, e no caminho de retomada do merge a spec não foi carregada nesta execução.",
      "alternative": "Inferir a falha pela última palavra de status registrada, que não distingue a falha quando o status já era executing.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "O --act deve reconhecer linhas antigas sem marcador, e como escolher entre várias linhas do mesmo ato?",
      "decision": "Não há recaída para linha sem marcador. Entre linhas do mesmo ato, texto igual devolve a existente; senão a pendente é reescrita; senão nasce DEC nova. O id do ato aceita só letras, dígitos, ponto, hífen e sublinhado.",
      "basis": "A spec define a deduplicação com --act por origem executor, entrega e marcador; restringir o id protege a célula da tabela.",
      "alternative": "Casar também por texto exato as linhas gravadas antes do E90.",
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
      "what": "Só se a Tarefa 3 aplicar o corte: o delegado decide se o AC3 fica aberto no workflow ou se autoriza, por DEC registrada pelo roadmap-tracker, reaplicar a parte .js da terceira peça com a reserva da DEC-041.",
      "why": "A estimativa do plano passa do teto de 550, e a R5 da spec manda cortar a parte .js que cumpre o AC3 no workflow.",
      "blocking": false,
      "workaround": "Aplicar o corte da R5, manter o --act no tracker e relatar as medidas; as peças 1 e 2 seguem."
    }
  ]
}
```
