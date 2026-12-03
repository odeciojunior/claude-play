# Plano E92 -- Ciclo da tarefa externa registrado

Spec: `spec.md` (`spec/1`, E92). Trabalho somente no worktree do branch `e92-externo`; todos os caminhos abaixo são relativos à raiz dele. As linhas citadas valem na árvore `e1c8e7e`; depois de cada tarefa, localize pelo nome do símbolo.

Ordem de entrega: orçamentos (Tarefa 1), P1 (Tarefa 2), argumentos normalizados, P4 e P3 (Tarefa 3), P2 (Tarefa 4), documentação e gates (Tarefa 5). Todas em série.

Medidas de partida, em caracteres LF: `roadmap-release.js` 283.210 (teto do card 284.060, DEC-045) e `coordinator.js` 89.761 (teto 91.000, DEC-042). Cada tarefa que toca um dos dois mede os dois e põe os números no relato.

Risco: o card muda a autorização de efeito externo. As Tarefas 2, 3 e 4 têm raio de impacto alto e pedem revisão por tarefa em opus; o portão final da branch é opus com effort high.

## Tarefas

### Tarefa 1: Subir os dois orçamentos de tamanho

Só limites de teste, antes de qualquer crescimento, para que a P1 não deixe a suíte vermelha no meio do card.

1. Em `plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs:856-858`, o orçamento do `coordinator.js` passa de 90.000 para 91.000; o título passa a citar o E92 e a DEC-042.
2. Em `plugins/productivity-tools/skills/roadmap-release/workflow/discovery-slices.test.mjs:122-125`, a trava do `roadmap-release.js` passa de 284.500 para 286.500; o título e a mensagem citam a DEC-045.
3. Rodar os dois arquivos no container e commitar (`chore(productivity-tools): ...`).

Nenhum teste é removido. `size.test.mjs` dos dois workflows (300.000 com folga, e 120.000) não muda.

### Tarefa 2: P1, payload por item em authorizeExternal

Test-first em `plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs`, importando `../../../lib/external-auth.mjs` (nomes com o prefixo `E92 AC1:`). Casos, ver falhar antes de implementar:

- `{ item: 'E18:T4', mark: 'ab12cd3' }` é aceito como `'E18:T4#ab12cd3'`; `{ item: 'E18:T4' }` vira `'E18:T4'`;
- `'E18:T4'` nu e `'gate:G3'` continuam valendo; a string normalizada `'E18:T4@0123abcd#ab12cd3'` passa de novo;
- recusados pela mensagem atual (`lib/external-auth.mjs:7`): chave desconhecida; `mark` fora de `[0-9a-f]{7,40}` (curto, longo, maiúsculo, não string); `mark` em item `gate:`, `checkout:` ou `AC`; string `'E18:AC1#ab12cd3'`;
- `externalHold({ n: 4, external: true }, 'E18', items, fp, 'ab12cd3')` pede `'E18:T4@<fp>#ab12cd3'`, aceita a forma nua com `#` e a presa, e recusa o item sem sufixo; sem o quinto argumento, um item com `#` não satisfaz a primeira execução;
- `bindAuthorizations(['E18:T4#ab12cd3'], 'E18', fp)` devolve `['E18:T4@<fp>#ab12cd3']`;
- o item preso a um fp velho com `#` não casa no fp novo.

Implementação:

1. `lib/external-auth.mjs:2-9`: `parseAuthorizeExternal(v)` mantém a assinatura de retorno `{ items, error }`. Um objeto simples só com as chaves `item` (string) e `mark` (opcional, string) é normalizado para `"<item>#<mark>"` ou `item`; qualquer outra forma segue como veio e cai na recusa, com o valor original na mensagem. Atenção: o ramo `gate:\S+` aceita `#`, então um `mark` só é aceito quando `item` é da forma `<E>:T<n>` ou `<E>:T<n>@<fp>`; a recusa não pode depender só da regex de `:5`. A regex ganha `(#[0-9a-f]{7,40})?` só no ramo `T`, depois do `@<fp>`. `items` continua lista de strings sem repetição.
2. `externalHold(task, E, items, fp, mark)` (`:12-17`) e `bindAuthorizations(items, E, fp)` (`:18-21`) conforme a spec (AC1). Atualizar o comentário da linha 1 só com a forma nova.
3. Regenerar as cópias: `node plugins/productivity-tools/scripts/embed.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js` e conferir os quatro alvos com `--check`.
4. `roadmap-release.js:40`: o comentário do argumento passa a mostrar `{ item, mark }`.
5. `coordinator.js:1127-1134` (`validateArgs`) e `:1816` não mudam: o objeto sem `mark` já entra como item puro, e o item com `#` cai em "is not allowed". Conferir isso no relato.

`isAuthorized`, `settleAuth` (`roadmap-release.js:3483-3487`), `boundItems` (`:1670`), `finalResume` (`:3488-3493`), `dropStaleBound` (`:915-920`) e `rebindCommitted` (`:922-925`) não mudam nesta tarefa. Medir os dois arquivos; commit `feat(productivity-tools): ...`.

### Tarefa 3: Argumentos normalizados, P4 e P3 no roadmap-release.js

Test-first em `plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs`, ao lado de `E81 AC2` (`:6936`) para a P4. Ver falhar, implementar, ver passar.

Argumentos normalizados (complemento da P1):

- Vários `resumeWith` e `resumeArgs` copiam `A` inteiro (`roadmap-release.js:1898`, `:2114`, `:2131`, `:3322`), e `:3494` passa a lista por `bindAuthorizations`, que só aceita strings. Logo depois de `:1641-1642`, quando `A.authorizeExternal` foi dado, ele passa a ser `AUTH.items`.
- Teste (`E92 AC1:`): uma execução com `authorizeExternal: [{ item: 'E1:T2' }]` e um gate restrito não lança erro, e todo `resumeWith.authorizeExternal` e `resumeArgs.authorizeExternal` só tem strings.

P4 (`restoreFromLog`, `:2975`):

- A lista `unsettled` ganha os itens de `effectCompleted` cuja linha restaurada do log termina em `BLOCKED` (status que casa `BLOCKED` no fim). Uma linha `DONE` restaurada continua como está: o teste `I2: an entry already restored from the log is not replaced by the mark` (`flow.test.mjs:3000`) segue verde sem mudança.
- Teste (`E92 P4:`): o log traz `E1:T1` `BLOCKED`, a leitura traz `done` com a tarefa 1 e `effectCompleted: [1]`; `E1:T1` fica só com `confirmed by mark`, no relato e no log da branch.

P3 (DONE sem efeito):

- `S_IMPL` (`:1769`) ganha `effect: STR`.
- `externalNote` (`:643`): "only when the effect finished" passa a "only when the effect finished or does not apply". Os testes de `flow.test.mjs:3029-3033` continuam casando.
- `:2959` e `:2960`: a entrada `"${TN}: external effect completed"` vira o prefixo `"${TN}: external effect"` na lista de marcas mais novas e na que encerra `awaitingPerson`. A definição de `effectCompleted` continua exigindo `completed`.
- `:3029-3038`: assinaturas `closeSubject(t, wasAwaiting, na)` e `closeEffect(t, wasAwaiting, na)`; com `na`, o assunto de tarefa externa é `"<E> T<n>: external effect not applicable"` (com o mesmo sufixo de espera quando couber), e o texto da concern de falha (`:3034-3036`) manda escrever esse assunto, não o de efeito concluído. Tarefa local não muda.
- `:3095-3100`: com `na = impl.effect === 'not-applicable'`, `recordRun` não roda e `closeEffect` recebe `na`.
- `agents/implementer.md`, na lista de Status junto do `:65`: em tarefa externa autorizada cujo efeito não se aplica, não rodar o efeito, devolver `DONE` com `effect: "not-applicable"` e dizer o motivo no `summary`.
- Asserções de `flow.test.mjs:2228` e `:2798` passam a fixar o prefixo `"E1 T<n>: external effect"` (R7 da spec).
- Teste (`E92 AC3:`): o implementador devolve `DONE` com `effect: 'not-applicable'`; `E1:T1` fica fora de `externalRun`; o prompt de `E1:t1:effect-completed` escreve a marca "not applicable" e não "external effect completed"; uma retomada com a tarefa em `done` e `launchOpen`, `awaitingPerson`, `effectCompleted` vazios, com `extArgs`, não para em dúvida nem chama `E1:t1:impl`; o `implementer.md` contém `not-applicable`.

Orçamento no `.js`: P4 cerca de 110 (acima dos 30 da spec pela restrição a `BLOCKED`), P3 cerca de 140, argumentos cerca de 60. Medir depois da P4 e depois da P3. Nenhum código existente é encurtado ou extraído (DEC-023). Commit `fix(productivity-tools): ...`.

### Tarefa 4: P2, nova rodada autorizada presa ao sha da marca

Test-first em `plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs` (nomes `E92 AC2:`). Casos:

- `ranFailed: [{ n: 1, sha: 'ab12cd3ef456' }]`, tarefa 1 em `done`, `awaitingPerson` e `launchOpen`, com `authorizeExternal: [{ item: 'E1:T1', mark: 'ab12cd3ef456' }]`: `E1:t1:impl` é chamado uma vez; `externalRun` de `E1:T1` começa com `ran, failed, rerun authorized (ab12cd3ef456): `; nenhum `resumeWith` nem `resumeArgs` traz item com `#`, inclusive o de uma ação criada antes do lançamento (gate restrito no config);
- sha de 40 hex na leitura é cortado em 12;
- só `'E1:T1'`, ou só `'E1:T1@<fp>'`: nada roda, a tarefa fica em `AWAITING AUTHORIZATION`, e a operação pede e põe no `resumeWith` `E1:T1@<fp>#ab12cd3ef456` (C1);
- `ranFailed` ausente, vazio ou com `sha: 'zz'`, com `launchOpen: [1]`: para em dúvida, sem `E1:t1:impl`; a ação cita a marca `"E1 T1 awaiting person: ran and failed"` (C2);
- sha válido diferente do autorizado: pede o item novo, nada roda (C2);
- rodada que volta `BLOCKED`: `externalRun` com o prefixo e `BLOCKED` no fim, o relato mantém `External effects authorized and run: []`, e a retomada dessa linha com `effectCompleted: [1]` fica só com `confirmed by mark`;
- depois de `confirmed not run` (sem `ranFailed`), o item sem `#` autoriza o relançamento (C3);
- item `E1:T1@00000000#ab12cd3ef456` (fp velho): pede de novo para o fp novo (C4);
- item `#` sem `ranFailed` não vale como primeira execução;
- `S_PROGRESS_EXT.required` inclui `ranFailed`, e o prompt de `E1:progress` define `launchOpen` com `"E1 T<n> awaiting person: ran and failed"` e pede `ranFailed`.

Implementação em `roadmap-release.js`:

1. `S_PROGRESS_EXT` (`:1771`): `ranFailed: [{ n: INT, sha: STR }]`, obrigatório.
2. `marksTxt` (`:2959`): a marca `"${TN} awaiting person: ran and failed"` entra na definição de `launchOpen`; `ranFailed` = `{ n, sha }` com o `%H` dessa marca, só quando ela é a mais nova da tarefa.
3. Depois da leitura (`:2965-2970`): o mapa `rf` guarda só entradas com sha em `/^[0-9a-f]{7,40}$/`, cortado em 12; o código lê `prog.ranFailed || []`. As tarefas de `rf` saem de `launchOpen` antes de `awaitingPerson`.
4. `rf[n]` é o quinto argumento de `externalHold` em `holdOf` (`:2998`), `authorizedExt` (`:3060`) e `held` (`:3062`).
5. Consumo, logo depois da marca de lançamento gravada (`:3078-3080`) e antes do implementador: o item `#<sha>`, nas formas nua e presa, sai de `AUTH.items`; `settleAuth` (`:3483-3487`) também o tira dos `resumeWith` de ações criadas antes do lançamento, que passam por `:3494`.
6. `recordRun` (`:3039-3043`): com `rf[t.n]`, o status leva o prefixo `ran, failed, rerun authorized (<sha>): `.
7. As duas leituras de linha bloqueada passam a casar `BLOCKED` no fim do status: `ranList` (`:3456`) e o filtro da P4. Entradas sem `status` (evidência) continuam em `ranList`.
8. Operação de dúvida (`:2982-2984`): terceira saída em uma frase em inglês: se rodou e falhou, adicionar o commit vazio `"<E> T<n> awaiting person: ran and failed"`, e o workflow pede a autorização presa a ele.

Os fakes de progresso antigos seguem sem `ranFailed`; ajustar só os que a mudança do texto de `launchOpen` deixar vermelhos.

Orçamento: P2 até o que faltar para 284.060. Medir os dois arquivos. Se passar, cortar nesta ordem, medindo a cada corte: (a) o comentário novo de `lib/external-auth.mjs` vai para `references/config.md` (Tarefa 5) e no código fica só a forma `{ item, mark }`, com embed refeito nos dois workflows; (b) a frase nova da operação de dúvida vira remissão curta a `references/operator.md`; (c) o prefixo do status encurta para `rerun <sha>: ` (e os testes acompanham). Se depois dos três cortes ainda passar de 284.060, ou em qualquer caso acima de 284.230 (850 mais 20%), ou se o `coordinator.js` passar de 91.000: não commitar além do teto, devolver `BLOCKED` com as medidas para o card voltar ao delegado. Commit `feat(productivity-tools): ...`.

### Tarefa 5: Documentação, lacuna agy e gates do card

1. `skills/roadmap-release/references/operator.md`, tabela de marcas (`:128-135`) e parágrafo `:137`: linha para `E<n> T<m> awaiting person: ran and failed` (a pessoa grava com commit vazio; o workflow pede `E<n>:T<m>@<fp>#<sha>`, vale uma rodada, é consumido no lançamento; passar o sha de 12 caracteres pedido pela ação) e linha para `E<n> T<m>: external effect not applicable` (fecha o lançamento sem dar o efeito como feito; não relança). Dizer o que acontece com leitura sem sha válido (dúvida) e com rodada que volta `BLOCKED` e é marcada `confirmed not run` (C3).
2. `skills/roadmap-release/references/config.md`, junto do texto de `authorizeExternal` (`:43`): a forma `{ item, mark }`, a string equivalente `<item>#<mark>`, 7 a 40 hex minúsculos, só em item `T`; o `plan-coordinator` recusa `#`. Se o corte (a) da Tarefa 4 foi usado, o comentário vem para cá.
3. `plugins/productivity-tools/README.md`, seção Open gaps (`:85`): uma linha nova: no agy, `roadmap-release-agy.py` e `coordinator-agy.py` não têm o item `#<sha>`, o estado "ran and failed" nem o efeito "not applicable"; o par não foi portado (DEC-004).
4. Rodar G10, G2 e G5 e pôr no relato as medidas LF dos dois arquivos. Commit `docs(productivity-tools): ...`.

Sem porte ao agy, sem mudança em `tools/measure`, sem bump de versão e sem edição da pasta do roadmap.

As linhas de evidência do bloco guardam o comando da marca da spec (`node --test ...`), como o formato exige; na execução, ele roda no container pelo `node tools/gate/linux-run.mjs` com o mesmo arquivo, como nos `checks` (DEC-038).

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E92",
  "title": "Ciclo da tarefa externa registrado",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-8-0/",
  "constraints": [
    "Trabalhar somente no worktree do branch e92-externo.",
    "Testes das tarefas num container Linux: node tools/gate/linux-run.mjs seguido do arquivo ou glob entre aspas (DEC-037, DEC-038). Gates do card: G10 (node tools/gate/linux-run.mjs), G2 e G5.",
    "roadmap-release.js cresce no máximo 850 caracteres LF sobre 283.210, ou seja, até 284.060; trava de discovery-slices.test.mjs sobe uma vez para 286.500; acima de 284.230 o card volta ao delegado (DEC-045).",
    "coordinator.js até 91.000 LF, só pela lib embutida; depois de mudar a lib, refazer e conferir o embed (DEC-042, DEC-016).",
    "Nenhum caminho deixa um efeito externo rodar duas vezes com uma autorização; em dúvida o workflow para e pede de novo (DEC-045).",
    "Card de autorização de efeito externo, risco alto: Tarefas 2, 3 e 4 com revisão por tarefa em opus; portão final da branch em opus com effort high.",
    "Não encurtar nem extrair código existente do roadmap-release.js (DEC-023); não usar a reserva da série.",
    "Nada de porte ao agy (DEC-004); não editar a pasta do roadmap; sem bump de versão.",
    "Mensagens de commit no formato type(scope): description, sem a linha Claude-Session.",
    "Repositório público: nenhum caminho de perfil de usuário nem nome de outro projeto nos arquivos; nada pago; não rodar o CLI agy."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "Subir os dois orçamentos de tamanho",
      "deps": [],
      "files": {
        "create": [],
        "modify": [],
        "test": [
          "plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/discovery-slices.test.mjs"
        ]
      },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": [],
      "testFirst": { "exempt": "só sobe dois limites de teste decididos na DEC-042 e na DEC-045; não há comportamento novo" },
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 0, "reasoning": 0, "blast": 0, "verifiability": 0 },
      "checks": [
        { "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs\" \"plugins/productivity-tools/skills/roadmap-release/workflow/discovery-slices.test.mjs\"", "expect": "exit 0" }
      ]
    },
    {
      "n": 2,
      "title": "P1, payload por item em authorizeExternal",
      "deps": [1],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/lib/external-auth.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js",
          "plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js"
        ],
        "test": [
          "plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "parseAuthorizeExternal(v) -> { items: string[], error }",
        "externalHold(task, E, items, fp, mark) -> string | null",
        "bindAuthorizations(items, E, fp) -> string[]"
      ],
      "consumes": [],
      "covers": ["AC1"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 0, "reasoning": 1, "blast": 2, "verifiability": 0 },
      "checks": [
        { "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs\"", "expect": "exit 0" },
        { "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/skills/roadmap-release/workflow/*.test.mjs\" \"plugins/productivity-tools/skills/plan-coordinator/workflow/*.test.mjs\"", "expect": "exit 0" },
        { "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js", "expect": "exit 0" },
        { "cmd": "node -e \"const f=require('fs');const n=p=>f.readFileSync(p,'utf8').replace(/\\r\\n/g,'\\n').length;const a=n('plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js');const b=n('plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js');console.log(a,b);process.exit(a<=284060&&b<=91000?0:1)\"", "expect": "exit 0" }
      ]
    },
    {
      "n": 3,
      "title": "Argumentos normalizados, P4 e P3 no roadmap-release.js",
      "deps": [2],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js",
          "plugins/productivity-tools/agents/implementer.md"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "S_IMPL.effect: \"not-applicable\"",
        "closeEffect(t, wasAwaiting, na) -> boolean",
        "marca \"<E> T<n>: external effect not applicable\""
      ],
      "consumes": [
        { "task": 2, "sig": "parseAuthorizeExternal(v) -> { items: string[], error }" }
      ],
      "covers": ["AC3", "C5"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 1, "reasoning": 1, "blast": 2, "verifiability": 0 },
      "checks": [
        { "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/skills/roadmap-release/workflow/*.test.mjs\"", "expect": "exit 0" },
        { "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/scripts/*.test.mjs\"", "expect": "exit 0" },
        { "cmd": "node -e \"const s=require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js','utf8').replace(/\\r\\n/g,'\\n').length;console.log(s);process.exit(s<=284060?0:1)\"", "expect": "exit 0" }
      ]
    },
    {
      "n": 4,
      "title": "P2, nova rodada autorizada presa ao sha da marca",
      "deps": [3],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js",
          "plugins/productivity-tools/lib/external-auth.mjs",
          "plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "S_PROGRESS_EXT.ranFailed: [{ n, sha }]",
        "marca \"<E> T<n> awaiting person: ran and failed\"",
        "item \"<E>:T<n>@<fp>#<sha>\""
      ],
      "consumes": [
        { "task": 2, "sig": "externalHold(task, E, items, fp, mark) -> string | null" },
        { "task": 3, "sig": "closeEffect(t, wasAwaiting, na) -> boolean" }
      ],
      "covers": ["AC2", "C1", "C2", "C3", "C4"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 1, "reasoning": 2, "blast": 2, "verifiability": 1 },
      "checks": [
        { "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/skills/roadmap-release/workflow/*.test.mjs\"", "expect": "exit 0" },
        { "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs\" \"plugins/productivity-tools/skills/plan-coordinator/workflow/size.test.mjs\"", "expect": "exit 0" },
        { "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js", "expect": "exit 0" },
        { "cmd": "node -e \"const f=require('fs');const n=p=>f.readFileSync(p,'utf8').replace(/\\r\\n/g,'\\n').length;const a=n('plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js');const b=n('plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js');console.log(a,b);process.exit(a<=284060&&b<=91000?0:1)\"", "expect": "exit 0" }
      ]
    },
    {
      "n": 5,
      "title": "Documentação, lacuna agy e gates do card",
      "deps": [4],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/references/operator.md",
          "plugins/productivity-tools/skills/roadmap-release/references/config.md",
          "plugins/productivity-tools/README.md"
        ],
        "test": []
      },
      "writes": [],
      "produces": [],
      "consumes": [
        { "task": 4, "sig": "item \"<E>:T<n>@<fp>#<sha>\"" }
      ],
      "covers": [],
      "testFirst": { "exempt": "só documentação; os testes de documentação existentes rodam no G10" },
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 0, "reasoning": 0, "blast": 0, "verifiability": 1 },
      "checks": [
        { "cmd": "node tools/gate/linux-run.mjs", "expect": "exit 0" },
        { "cmd": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools", "expect": "exit 0" },
        { "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js", "expect": "exit 0" }
      ]
    }
  ],
  "evidence": [
    {
      "ac": "AC1",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs",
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
      "question": "Como dividir o card em no máximo 5 tarefas de até 4 arquivos, na ordem P1, P4, P3 e P2?",
      "decision": "Orçamentos numa tarefa própria no começo, P1, depois P4 e P3 juntas com a normalização dos argumentos, depois P2, e documentação com os gates no fim.",
      "basis": "P1 toca quatro arquivos e a subida dos dois orçamentos mais dois; subir antes evita suíte vermelha no meio.",
      "alternative": "Subir cada orçamento na tarefa que cresce o arquivo, com mais de 4 arquivos na P1.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "O que impede que um objeto de A.authorizeExternal chegue a um resumeWith e quebre settleAuth?",
      "decision": "Depois do parse, A.authorizeExternal passa a ser AUTH.items, já em strings.",
      "basis": "roadmap-release.js:1898, :2114, :2131 e :3322 copiam A inteiro para resumeWith, e :3494 chama bindAuthorizations, que usa startsWith.",
      "alternative": "Normalizar em cada ponto que copia A.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Quais linhas de effectCompleted restoreFromLog deixa de restaurar?",
      "decision": "Só as que terminam em BLOCKED; uma linha DONE restaurada continua.",
      "basis": "Restringe a letra do R5 da spec: incluir todos os itens quebraria flow.test.mjs:3000, que exige a entrada restaurada, e apagaria na retomada o status da rodada nova; a peça 4 da spec pede que a linha BLOCKED suma. Custa cerca de 90 caracteres a mais que a estimativa.",
      "alternative": "Incluir todos os itens de effectCompleted em unsettled e mudar o teste I2.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Como tratar a rodada nova que volta BLOCKED, cujo status leva o prefixo?",
      "decision": "ranList e o filtro da peça 4 casam BLOCKED no fim do status, e o relato não dá essa rodada como rodada.",
      "basis": "Sem isso o prefixo faria a linha escapar do filtro de :3456 e contrariar a garantia do E81 AC2.",
      "alternative": "Não prefixar o status BLOCKED.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "O consumo do item de rodada alcança ações criadas antes do lançamento?",
      "decision": "Sim: o item sai de AUTH.items e settleAuth também o filtra dos resumeWith já montados.",
      "basis": "A spec exige que nenhum resumeWith ou finalResume da execução leve o item adiante, e ações anteriores guardam uma cópia da lista.",
      "alternative": "Só tirar de AUTH.items.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "Como recusar mark em item gate: se o ramo gate:\\S+ da regex aceita #?",
      "decision": "A normalização só junta o mark quando item é da forma T; nos demais o objeto é recusado. Strings gate: e checkout: seguem como hoje.",
      "basis": "A spec manda recusar mark em gate: e AC sem mudar a gramática das strings atuais.",
      "alternative": "Proibir # no ramo gate: da regex.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R7",
      "question": "Que fazer se o roadmap-release.js não couber em 850 depois dos três cortes da spec?",
      "decision": "A tarefa devolve BLOCKED com as medidas para o card voltar ao delegado; nada além do teto é commitado.",
      "basis": "A estimativa somada, com as duas adições deste plano, passa de 850 antes dos cortes; DEC-045 fixa o teto.",
      "alternative": "Aceitar até 1.020 sem consultar.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R8",
      "question": "A mudança pede ajuste em tools/measure?",
      "decision": "Não: os braços arms/*-atual.md copiam prompts de revisão e de correção que o card não muda; os testes offline de tools rodam no G10.",
      "basis": "Regras de .claude/rules/measure.md e busca em tools/measure sem ocorrência das frases mudadas nos braços.",
      "alternative": "Regenerar os braços por precaução.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
