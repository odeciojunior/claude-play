# Plano E119 -- Dividir o roadmap-release.js: filho de spec e plano

**Roadmap:** docs/plans/roadmap-pos-2-10-4/

Spec: `docs/plans/pos-2-10-4-E119/spec.md` (commit `18193f28`). A implementação só começa depois da 2.11.0 publicada e do E118 integrado (`spec.md:11`). Os números de linha abaixo são os da base medida (`4c61bd1942623b19ac6b66fc63bf8f13d7971ae1`, blob `72e1e9dc1258791870a4eea1605da1c8a3d5e067`); localize sempre pelos nomes e marcadores.

Caminhos abreviados: `RR/` = `plugins/productivity-tools/skills/roadmap-release/`; `PAI` = `RR/workflow/roadmap-release.js`; `FILHO` = `RR/workflow/release-specplan.js`.

## Deixado para o plano

### Contrato entre pai e filho (fixado por teste na Tarefa 4)

`args` de `workflow('productivity-tools:release-specplan', args)`, 33 campos, nesta ordem:

`childOf`, `A`, `E`, `card`, `cardAc`, `cardRef`, `noteE`, `execNote`, `blqIds`, `nativeSpec`, `nativePlan`, `committedTasks`, `wt`, `br`, `WT`, `RM`, `AP`, `pluginRoot`, `TARGET`, `NO_ASK`, `ONE_CMD`, `BASH_RUN`, `OWNER_DEC`, `DECIDE`, `TRAILER`, `briefC`, `briefCn`, `briefCs`, `RUN_TAG`, `LANG`, `TASK_LOCKS`, `MAXFIX`, `K0`.

- `childOf` é o texto fixo `'release-workflow'` (marcador de guarda, C1).
- `A` são os args da execução como o pai os tem (sem `runToken`); o trecho lê `A.notes`, `A.approveRulings` e espalha `A` em `resumeWith`.
- `blqIds` vai como lista (`[...blqIds]`); `nativeSpec`, `nativePlan` e `committedTasks` são os de `setup`, sem filtro.
- `briefC`, `briefCn`, `briefCs` são os resultados de `C()`, `Cn()` e `Cs()` no momento da chamada.

Retorno, 21 campos: `failKind`, `msg`, `doNow`, `ops`, `reviews`, `concerns`, `acceptedRisks`, `human`, `specRef`, `specData`, `spec`, `plan`, `planLoad`, `rulings`, `decisions`, `committedTasks`, `hasPlanFile`, `blob0`, `planBlobNow`, `specSkip`, `planSkip`.

- Todas as chaves existem em todo retorno (nulas quando a fase não chegou lá).
- `ops` é a lista das listas de argumentos de cada `op(...)` do trecho; o pai chama `op(...a)` para cada uma, na ordem.
- `rulings` e `decisions` são `out.rulings` e `out.decisions`; `specRef` preenchido implica `out.spec = specRef`.

### Módulo puro novo

`plugins/productivity-tools/lib/release-shared.mjs`, embutido no bloco `// <pure>` de PAI e de FILHO. Entram, sem mudança de texto (só ganham `export`): `hasBlq`, `isHard`, `nextTier`, `sameFinding`, `VERIFY_EXEC`, `parseVerifyTag`, `matchesCriterion`, `normalizePlanAc`, `SEV`, `blocking`, `fmt`, `compact`, `reviewTruth`, `MODEL_RANK`, `maxModel`, `effortFor`, `runReviewLoop`, `repeatRule`, `commandKey`, `oneLine`, `shq`, `collapseWs`, `asList`, `skipReview`, com os comentários que os acompanham.

O módulo começa direto na primeira declaração movida, sem comentário de cabeçalho e sem linha em branco nova. O embed soma 189 caracteres ao pai, e a folga sobre os 286.500 de `discovery-slices.test.mjs:122` é de 245 (pai medido em 286.444 depois da T2). Um cabeçalho, se houver, entra só na Tarefa 4. Nunca subir o orçamento; se passar, parar e reportar.

Não entram: `readSlices`, `runPrompt` e as constantes de schema, que dependem de constantes do pai fora do bloco puro; o filho leva cópias de texto idêntico, conferidas por teste. `briefing` e `runKey` não são usados no filho.

### Funções que só vão para o filho

`evidenceGaps`, `loadPlanEmit`, `tasksFromPlan`, `evidenceFromPlan`, `authoredTask`, `frozenTaskDiffs`, `checkPlanLoad`, `externalGaps`, `evidenceExternalGaps`, `blankCommand`, `approveKey`, `stopOrCarry`, `specCardMismatch`, `checkSpecLoad` e o embed de `lib/routing.mjs` (R3: `matchesCriterion` fica compartilhada).

### Executores de teste que ganham o stub

Os que avaliam o texto do pai com `new AsyncFunction`: `RR/workflow/fixtures/flow-exec.mjs:14`, `RR/workflow/load-slices.test.mjs:21` e `RR/workflow/discovery-slices.test.mjs:14`. É a lista completa (R9): `tools/measure/review-loop.test.mjs` e `tools/measure/run-batch.test.mjs` avaliam só scripts gerados pelo arnês, que não chamam `workflow()`; os executores do `plan-coordinator` avaliam o `coordinator.js`; `RR/workflow/merge.test.mjs:386` e o teste de `RM_CLAUSE` em `prompts.test.mjs` avaliam fragmentos.

### Ordem

1 paridade gravada sobre o pai inteiro; 2 módulo compartilhado; 3 stub nos executores; 4 divisão; 5 arnês de medida; 6 preflight; 7 lançamento de reserva e compatibilidade; 8 conferência final. Entre a 4 e a 5, `tools/measure` fica vermelho no que lê os estágios de spec e plano; os dois commits não são integrados separados (R7).

## Tarefas

### Tarefa 1: Gravar as listas de paridade de AC1 e AC2 sobre o pai inteiro

Antes de tudo, confirme a base: `git rev-parse HEAD:plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js`. Se o blob não for `72e1e9dc1258791870a4eea1605da1c8a3d5e067`, rode de novo a medida da seção "Medida do ganho líquido" da spec sobre o arquivo atual (o script fica fora do repositório) e só siga com `below: false`; refaça a conferência de usos das listas acima.

Em `RR/workflow/flow.test.mjs`, com `exec` e `makeJournal` de `fixtures/flow-exec.mjs` (`:28`, `:237`):

- AC1: caminho feliz de um entregável (`cards: [card('E1')]`, `deliverables: ['E1']`); comparar `calls.map((c) => [c.label, c.opts.model ?? null, c.opts.effort ?? null])` com uma lista literal.
- AC2 (a): `E1:setup` com `nativeSpec: true`, `nativePlan: true`, sem nota; primeira execução com `journal: j.start('E1:t1:impl')`, retomada com `j.start()` e os mesmos args. Comparar com literais `r.results[0].status` e `r.status`, `r.operatorActions`, `cached` do journal e a sequência de rótulos.
- AC2 (b): `committedTasks: [1, 2]`, spec e plano nativos, `notes` do dono, autor reescrevendo a tarefa 2 (mesmo arranjo do teste "frozen tasks: an owner note that rewrites a committed task", `flow.test.mjs:4877`); primeira execução morta em `E1:plan-commit` (morte dentro do que será o filho, C3), retomada. Mesmos quatro literais; a ação tem de ser `plan-frozen-tasks`.

Os literais saem de uma execução sobre o pai ainda inteiro e são colados no teste; nenhum é calculado do código sob teste. Para conferir na Tarefa 4 que nenhum prompt mudou, grave também fora do repositório (pasta temporária, nunca commitado) o JSON de `[label, prompt, opts]` de todas as chamadas dos três casos.

Commit: `test(roadmap-release): E119 T1: paridade do caminho feliz e da retomada`.

### Tarefa 2: Módulo puro release-shared.mjs embutido no pai

Teste primeiro, em `RR/workflow/split.test.mjs` (novo): importa `lib/release-shared.mjs`, confere a lista exata de exports da seção "Módulo puro novo", confere `embedFile(PAI, { check: true }).stale === false` e que PAI tem o marcador `<embed src="../../../lib/release-shared.mjs" exports="strip">`. Ver falhar.

Criar o módulo movendo as unidades de PAI (`:328-387`, `:435-474`, `:554-561`, `:580-632`, `:664-666`, `:865-877`, `:942-948`, `:1164-1168`, `:1638`; confira os limites pelo nome, sem levar `closedBlockers`, `splitRefuted`, `restrictedRound`, `taskIssues`, `implModel`, `isPt`). Fonte pura (DEC-058). Pôr o embed no começo do bloco `// <pure>` de PAI e gerar com `node plugins/productivity-tools/scripts/embed.mjs <PAI>`. Em `.claude/rules/workflows-and-lib.md`, acrescentar `release-shared.mjs` à lista de fontes puras.

Commit: `refactor(roadmap-release): E119 T2: funções compartilhadas em lib/release-shared.mjs`.

### Tarefa 3: Stub de workflow() nos executores simulados

Teste primeiro, em `RR/workflow/workflow-stub.test.mjs` (novo), para o stub que reproduz a sonda (spec, AC1): `productivity-tools:release-specplan` despacha para o texto do filho com os mesmos `agent`, `parallel`, `phase`, `log` e `budget`; `args` e retorno passam por `structuredClone`; nome desconhecido lança; `workflow()` chamado pelo filho lança a exceção de neto. O teste injeta o texto do filho por parâmetro, porque FILHO ainda não existe. Ver falhar.

Criar `RR/workflow/fixtures/workflow-stub.mjs` com `makeWorkflow({ agent, parallel, phase, log, budget }, { childSource, onCall } = {}) -> workflow(name, args)`; sem `childSource`, lê FILHO do disco só quando chamado; `onCall({ name, args, result })` serve ao teste de contrato. Nos três executores, o pai passa a ser montado com o parâmetro extra `workflow`; em `flow-exec.mjs` o `run` exportado mantém a assinatura atual de seis parâmetros e injeta o stub, e `exec` ganha a opção `workflowOpts`, repassada ao stub.

Commit: `test(roadmap-release): E119 T3: stub de workflow() nos executores`.

### Tarefa 4: Extrair o trecho de spec e plano para release-specplan

Testes primeiro, em `RR/workflow/split.test.mjs`, `size.test.mjs` e `flow.test.mjs`; ver falhar:

- tamanho (AC3): PAI até 255.000 e FILHO até 120.000 caracteres LF por `workflowChars` (`size.test.mjs:17`), mantendo as asserções atuais;
- contrato (R2): pelo `onCall` do stub, `Object.keys(args)` e `Object.keys(result)` iguais às duas listas literais deste plano, no caminho feliz e numa falha dentro do filho;
- C1: FILHO avaliado sem `childOf: 'release-workflow'` devolve `{ status: 'error', error }` que manda lançar `productivity-tools:release-workflow`, sem chamar `agent`;
- C2: stub com filho de sintaxe inválida ou que lança: o entregável termina com `failKind: 'infra'` e `error` começando por `spec and plan: ` com a mensagem literal;
- registro (`flow.test.mjs:3953`): `plugin.json` lista os dois arquivos; `meta.name` do filho é `release-specplan` e a descrição contém `never call directly`;
- cópias: as linhas de `runPrompt`, `readSlices` (função inteira), `copyFits`, `CAP` e das constantes de schema usadas pelo filho são idênticas nos dois arquivos; FILHO não tem `import` nem `workflow(`; `embedFile(FILHO, { check: true })` não está desatualizado; toda linha com `model: ` em FILHO tem `effort: `.

FILHO:

- `export const meta` com `name: 'release-specplan'`, descrição curta em inglês com "never call directly" e `phases` `Spec` e `Plan`.
- `// <pure>` ... `// </pure>` com os embeds de `release-shared.mjs`, `routing.mjs` e `plan-digest.mjs` e as funções que só vão para o filho.
- Guarda por `args.childOf`; depois, uma constante ou desestruturação por campo de `args` com os nomes que o trecho já usa; `setup = { nativeSpec, nativePlan, committedTasks }`; `C = () => args.briefC`, `Cn`, `Cs` idem; `out = { reviews: [], concerns: [], acceptedRisks: [] }`; `human = []`; `ops = []`; `op = (...a) => ops.push(a)`; `fail = (failKind, msg) => ({ failKind, msg })`; `acceptRisks`, `reviewLoop` (`PAI:2292`, `:2328`), `skipRev` (`:2601`), `runPrompt`, `copyFits`, `readSlices` (`:1799`, `:1813`, `:1816`) e os schemas `S_RUN`, `S_COMMITTED`, `S_SPEC`, `S_REVIEW`, `S_PLANREVIEW` com as constantes de que dependem (`:1748-1769`).
- O trecho (`PAI:2613-2929`, de `// ---------- Spec (native author` a `if (!planLoop.ok) return fail(...)`) vai literal para dentro de uma função `stage`, menos a linha `if (!pluginRoot) return fail(...)`, que fica no pai. `stage` devolve o marcador de `fail` ou os campos de sucesso; o retorno final monta as 21 chaves.

PAI, no lugar do trecho:

- a guarda de `pluginRoot`; as linhas literais de `CAP` e `capOf` (usadas depois em `:3125`, `:3144`, `:3215`, `:3303`); `specAbs` e `planAbs` (usados em `:3265`);
- a chamada dentro de `try`; exceção vira `fail('infra', 'spec and plan: ' + mensagem)`; retorno nulo vira `fail('infra', 'spec and plan: null child workflow')`;
- aplicar, nesta ordem: `ops` por `op(...a)`; acrescentar `reviews`, `concerns`, `acceptedRisks` em `out` e `human` em `human`; `spec`, `plan`; se `specRef`, `out.spec` e `specRef`; se `doNow`, `out.doNow`; se `rulings`, `out.rulings` e `out.decisions` (a ordem das chaves de `out` é a de hoje); se `failKind`, `return fail(failKind, msg)`;
- `committedTasks`, `hasPlanFile`, `blob0`, `planBlobNow`, `specSkip`, `planSkip` por desestruturação; `declared` refeito sobre `sp.specData` e `sp.planLoad`; a linha `const RM_CLAUSE = ` literal;
- as linhas `:2930-2938` ficam como estão;
- retirar as funções movidas e o embed de `routing.mjs`.

Demais arquivos:

- `plugin.json`: acrescentar `./skills/roadmap-release/workflow/release-specplan.js` a `workflows` (sem mexer na versão).
- `RR/workflow/load-pure.mjs`: exportar `CHILD_SCRIPT` e `loadReleasePure()` (`{ ...loadPure(CHILD_SCRIPT), ...loadPure() }`).
- `RR/scripts/preflight.mjs:993-996`: `loadWorkflowPure` devolve `loadReleasePure()`, porque `LIST_PURE` inclui `tasksFromPlan` e `evidenceGaps`.
- Testes: quem usa função movida carrega por `loadReleasePure` (`flow-exec.mjs:53`, `flow.test.mjs`, `review.test.mjs`, `prompts.test.mjs`). Leituras estáticas: asserção sobre texto que mudou de arquivo passa a ler FILHO com a mesma expressão, e conta de ocorrências = pai + filho. Entre elas:
  - `prompts.test.mjs:309-325` e `:611-625`;
  - a segunda regex de `flow.test.mjs:7258-7261` (`prevPlan`/`blob0`);
  - o teste de cópias embutidas (`flow.test.mjs:4020-4046`, `route` e `embedFile`);
  - `flow.test.mjs:4507-4510`, que conta 2 ocorrências de `for a decision, ${OWNER_DEC}`: uma vai para o filho;
  - `review.test.mjs:155-156`: os textos `ONLY the criterion id` e `Fix the plan` saem para o filho;
  - `prompts.test.mjs:126-129`: a conferência de termos de projeto e de chamadas não determinísticas vale também para o filho;
  - `scripts/preflight.test.mjs:2454` e `:2481`, que montam `{ ...loadPure(), ... }`, passam a usar `loadReleasePure()`.
- Nenhum teste é apagado, e os testes de comportamento de retomada e tarefas congeladas passam sem mudança de asserção.
- `.claude/rules/workflows-and-lib.md:11` passa a "all 5 targets"; `:12` ganha FILHO no comando de `embed.mjs --check`; `:14` mantém `286,500` e `91,000` (`docs.test.mjs:205` exige `286,500`) e acrescenta 255.000 (pai) e 120.000 (filho), na grafia do arquivo (`255,000`, `120,000`).
- `docs/diagrams/repo-architecture.{md,excalidraw}`: passar a 3 workflows, com `release-specplan.js` (hoje "2 workflows" em `.md:53` e `:86`; no `.excalidraw`, o texto "7 agents + 2 workflows"). Rodar `node plugins/productivity-tools/skills/excalidraw-designer/scripts/validate-excalidraw.mjs docs/diagrams/repo-architecture.excalidraw`.

Conferir os prompts: repita o despejo da Tarefa 1 e compare; os três casos têm de sair idênticos. Os literais da Tarefa 1 passam sem edição.

Commit: `refactor(roadmap-release): E119 T4: spec e plano no workflow filho release-specplan`.

### Tarefa 5: Conferências sem custo do arnês leem pai e filho

Testes primeiro, em `tools/measure/run-batch.test.mjs`, `review-loop.test.mjs` e `checkpoint.test.mjs`; ver falhar. Casos novos: o filho instalado é lido; a falta dele é um `UsageError` com o caminho.

Em `tools/measure/run-batch.mjs`:

- `checkLoopWorkflow(workflowText, stage, { lenses, arm, childText })` (`:1010`): para `spec-review` e `plan-review`, bloco puro, `runReviewLoop`, chamada `reviewLoop('spec'|'plan'` e literais vêm de `childText` (ausente: `UsageError`); `MAXFIX_LITERAL` continua conferido no pai. `task-review` e `final-review` como hoje.
- `assertArmsCurrent(h, ...workflowTexts)` (`:882`): o braço está atual se `armMatches` casa com um dos textos.
- Leitura do plugin medido (`:2463-2475`): ler os dois arquivos; falta do filho é `UsageError` com o caminho; para spec e plano, `h.pure`, `h.loopFns` e `h.harness.pureSha256` vêm do filho.

Em `tools/measure/checkpoint.mjs:16-33`: constante do filho ao lado de `WORKFLOW`; `check` casa o braço com o pai ou, se não casar, com o filho; filho ilegível naquele commit conta só o pai.

Leituras estáticas que também mudam: `review-loop.test.mjs:29`, `:52` e `:182` (`checkLoopWorkflow(WF, 'spec-review'|'plan-review')` passa a receber o texto do filho) e `run-batch.test.mjs:1840-1861` (o `pureSha256` esperado do pai, nos estágios de spec e plano, passa a ser o do filho). Onde houver contagem, conta de ocorrências = pai + filho.

Nos testes: os auxiliares que montam plugin instalado (`run-batch.test.mjs:28`, `:1717`) gravam também o filho; as conferências de braço de spec e plano (`run-batch.test.mjs:521-545`, `checkpoint.test.mjs:187-195` e `:278-290`, `review-loop.test.mjs:142-180`) leem o filho; o caso de braço defasado (`checkpoint.test.mjs:115-121`) defasa os dois textos; `make-scenario.test.mjs` carrega por `loadReleasePure`. Os arquivos de `tools/measure/arms/` não mudam.

Commit: `test(measure): E119 T5: arnês lê pai e filho`.

### Tarefa 6: Preflight mede cada arquivo de workflows

Teste primeiro, em `RR/scripts/preflight.test.mjs` (junto de `:1514`): plugin falso com `.claude-plugin/plugin.json` listando dois arquivos, `runPreflight` com `workflowPath` apontando o `skills/roadmap-release/workflow/roadmap-release.js` dele; um segundo arquivo de 524.289 bytes dá um erro com caminho e tamanho; os dois abaixo não dão erro de tamanho; `plugin.json` ilegível ou sem `workflows` mantém a medida do pai. Ver falhar.

Em `RR/scripts/preflight.mjs:906-914`: a raiz do plugin fica três níveis acima da pasta de `wfPath` (`workflow`, `roadmap-release`, `skills`); medir em bytes de disco cada caminho de `workflows`, sem contar o pai duas vezes; a mensagem do pai fica como está (os testes E34 não mudam) e a dos demais cita caminho, tamanho, limite e o nome do workflow. `checkMarketplaceClones` não muda.

Commit: `feat(roadmap-release): E119 T6: preflight mede cada arquivo de workflows`.

### Tarefa 7: Retirar o lançamento de reserva e declarar a versão mínima

Testes primeiro: ajustar `flow.test.mjs:3974-4004` (mesmos nomes de teste) para exigir `2.1.332` no `compatibility`, o passo 4 sem a chamada de reserva por `scriptPath` (nome desconhecido: informar o erro literal, dizer que a skill exige o Claude Code da versão do `compatibility` e parar, sem outra tentativa) e a regra de negação intacta. Ver falhar.

Em `RR/SKILL.md:4` e `:46` e em `RR/references/operator.md:129`: aplicar a R5 da spec. Mantêm-se as frases que `RR/workflow/docs.test.mjs:76-95` exige nos dois arquivos (213.337, "not measured", diálogo de aprovação, "supported path is the name", clone do marketplace, cache, aviso do preflight). O frontmatter `allowed-tools` não muda (DEC-049, DEC-275).

Commit: `docs(roadmap-release): E119 T7: sem lançamento de reserva por scriptPath`.

### Tarefa 8: Conferência final

Sem mudança de código. Rodar os testes dos cinco critérios, os testes globais do plugin (`independence`, `encoding`, `prose-budget`, `copy-budget`), os gates G2 a G6 de `docs/plans/pos-2-10-4-pre-merge-gates.json`, o `embed.mjs --check` do filho e, por último e sozinho, o G7. Não rodar o G7 junto com o gate do Windows (porta fixa 48731). Anotar no relatório da tarefa o tamanho LF final de PAI e FILHO e o ganho real; o registro fica com o estágio de docs.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E119",
  "title": "Dividir o roadmap-release.js: filho de spec e plano",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-10-4/",
  "constraints": [
    "Começar só depois da 2.11.0 publicada e do E118 integrado.",
    "Não acrescentar, remover, condicionar nem trocar modelo ou esforço de nenhuma chamada agent(); não mudar texto de prompt nem rótulo.",
    "O filho não tem import nem chama workflow(); locks, BOUND, AUTH e NOTES_READ ficam no pai.",
    "Não rodar claude -p, a CLI agy, push ou tag; não mudar versão; não ler credenciais.",
    "Não rodar a suíte inteira em paralelo com o gate do Windows (porta fixa 48731).",
    "Repositório público: nenhum caminho local nem nome de projeto privado em arquivo commitado.",
    "Não editar a pasta do roadmap; editar CLAUDE.md, nunca AGENTS.md."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "Gravar as listas de paridade de AC1 e AC2 sobre o pai inteiro",
      "deps": [],
      "files": {
        "create": [],
        "modify": [],
        "test": ["plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs"]
      },
      "writes": [],
      "produces": ["literais de paridade de AC1 e AC2 em flow.test.mjs"],
      "consumes": [],
      "covers": ["AC1", "AC2", "C3"],
      "testFirst": { "exempt": "conformidade: grava o comportamento atual do pai inteiro e passa na primeira execução" },
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 1, "reasoning": 2, "blast": 0, "verifiability": 0 },
      "checks": [
        { "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs", "expect": "exit 0" }
      ]
    },
    {
      "n": 2,
      "title": "Módulo puro release-shared.mjs embutido no pai",
      "deps": [1],
      "files": {
        "create": ["plugins/productivity-tools/lib/release-shared.mjs"],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js",
          ".claude/rules/workflows-and-lib.md"
        ],
        "test": ["plugins/productivity-tools/skills/roadmap-release/workflow/split.test.mjs"]
      },
      "writes": [],
      "produces": ["lib/release-shared.mjs"],
      "consumes": [],
      "covers": ["AC1"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 0, "reasoning": 1, "blast": 1, "verifiability": 0 },
      "checks": [
        { "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/*.test.mjs", "expect": "exit 0" },
        { "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js", "expect": "exit 0" },
        { "cmd": "node --test plugins/productivity-tools/scripts/independence.test.mjs plugins/productivity-tools/scripts/encoding.test.mjs plugins/productivity-tools/scripts/copy-budget.test.mjs", "expect": "exit 0" },
        { "cmd": "node --test \"tools/measure/**/*.test.mjs\"", "expect": "exit 0" }
      ]
    },
    {
      "n": 3,
      "title": "Stub de workflow() nos executores simulados",
      "deps": [2],
      "files": {
        "create": ["plugins/productivity-tools/skills/roadmap-release/workflow/fixtures/workflow-stub.mjs"],
        "modify": ["plugins/productivity-tools/skills/roadmap-release/workflow/fixtures/flow-exec.mjs"],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/workflow-stub.test.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/load-slices.test.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/discovery-slices.test.mjs"
        ]
      },
      "writes": [],
      "produces": ["makeWorkflow(runtime, { childSource, onCall }) -> workflow(name, args)", "exec({ ..., workflowOpts })"],
      "consumes": [],
      "covers": ["AC1", "AC2"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 0, "reasoning": 2, "blast": 0, "verifiability": 0 },
      "checks": [
        { "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/*.test.mjs", "expect": "exit 0" }
      ]
    },
    {
      "n": 4,
      "title": "Extrair o trecho de spec e plano para release-specplan",
      "deps": [1, 2, 3],
      "files": {
        "create": ["plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js"],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js",
          "plugins/productivity-tools/skills/roadmap-release/workflow/load-pure.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/fixtures/flow-exec.mjs",
          "plugins/productivity-tools/skills/roadmap-release/scripts/preflight.mjs",
          "plugins/productivity-tools/.claude-plugin/plugin.json",
          ".claude/rules/workflows-and-lib.md",
          "docs/diagrams/repo-architecture.md",
          "docs/diagrams/repo-architecture.excalidraw"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/split.test.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/review.test.mjs",
          "plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs"
        ]
      },
      "writes": [],
      "produces": ["workflow('productivity-tools:release-specplan', args) -> resultado de 21 campos", "CHILD_SCRIPT", "loadReleasePure()"],
      "consumes": [
        { "task": 2, "sig": "lib/release-shared.mjs" },
        { "task": 3, "sig": "makeWorkflow(runtime, { childSource, onCall }) -> workflow(name, args)" },
        { "task": 1, "sig": "literais de paridade de AC1 e AC2 em flow.test.mjs" }
      ],
      "covers": ["AC1", "AC2", "AC3", "C1", "C2", "C3"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 1, "reasoning": 2, "blast": 2, "verifiability": 0 },
      "checks": [
        { "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/*.test.mjs", "expect": "exit 0" },
        { "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs plugins/productivity-tools/skills/roadmap-release/scripts/verify-run.test.mjs plugins/productivity-tools/skills/roadmap-release/scripts/make-sandbox.test.mjs", "expect": "exit 0" },
        { "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js", "expect": "exit 0" },
        { "cmd": "node --test plugins/productivity-tools/scripts/independence.test.mjs plugins/productivity-tools/scripts/encoding.test.mjs plugins/productivity-tools/scripts/copy-budget.test.mjs plugins/productivity-tools/scripts/agent-contracts.test.mjs plugins/productivity-tools/scripts/signed-output.test.mjs plugins/productivity-tools/scripts/pre-merge.test.mjs", "expect": "exit 0" },
        { "cmd": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools", "expect": "exit 0" },
        { "cmd": "node plugins/productivity-tools/skills/excalidraw-designer/scripts/validate-excalidraw.mjs docs/diagrams/repo-architecture.excalidraw", "expect": "exit 0" }
      ]
    },
    {
      "n": 5,
      "title": "Conferências sem custo do arnês leem pai e filho",
      "deps": [4],
      "files": {
        "create": [],
        "modify": ["tools/measure/run-batch.mjs", "tools/measure/checkpoint.mjs"],
        "test": [
          "tools/measure/run-batch.test.mjs",
          "tools/measure/review-loop.test.mjs",
          "tools/measure/checkpoint.test.mjs",
          "tools/measure/make-scenario.test.mjs"
        ]
      },
      "writes": [],
      "produces": ["checkLoopWorkflow(workflowText, stage, { lenses, arm, childText })", "assertArmsCurrent(h, ...workflowTexts)"],
      "consumes": [
        { "task": 4, "sig": "loadReleasePure()" }
      ],
      "covers": ["AC5"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 1, "reasoning": 1, "blast": 0, "verifiability": 0 },
      "checks": [
        { "cmd": "node --test \"tools/measure/**/*.test.mjs\"", "expect": "exit 0" }
      ]
    },
    {
      "n": 6,
      "title": "Preflight mede cada arquivo de workflows",
      "deps": [4],
      "files": {
        "create": [],
        "modify": ["plugins/productivity-tools/skills/roadmap-release/scripts/preflight.mjs"],
        "test": ["plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs"]
      },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": ["AC4", "C4"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 0, "reasoning": 1, "blast": 1, "verifiability": 0 },
      "checks": [
        { "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs", "expect": "exit 0" },
        { "cmd": "node --test plugins/productivity-tools/scripts/copy-budget.test.mjs plugins/productivity-tools/scripts/independence.test.mjs", "expect": "exit 0" }
      ]
    },
    {
      "n": 7,
      "title": "Retirar o lançamento de reserva e declarar a versão mínima",
      "deps": [4],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/SKILL.md",
          "plugins/productivity-tools/skills/roadmap-release/references/operator.md"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs"
        ]
      },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": [],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 1, "reasoning": 1, "blast": 1, "verifiability": 0 },
      "checks": [
        { "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs", "expect": "exit 0" },
        { "cmd": "node --test plugins/productivity-tools/scripts/prose-budget.test.mjs plugins/productivity-tools/scripts/slice-prose.test.mjs plugins/productivity-tools/scripts/independence.test.mjs", "expect": "exit 0" },
        { "cmd": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools", "expect": "exit 0" }
      ]
    },
    {
      "n": 8,
      "title": "Conferência final",
      "deps": [5, 6, 7],
      "files": { "create": [], "modify": [], "test": [] },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": ["AC1", "AC2", "AC3", "AC4", "AC5"],
      "testFirst": { "exempt": "verificação: roda suítes e gates sem mudar código" },
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": true,
      "score": { "ambiguity": 0, "reasoning": 0, "blast": 0, "verifiability": 0 },
      "checks": [
        { "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs", "expect": "exit 0" },
        { "cmd": "node --test \"tools/measure/**/*.test.mjs\"", "expect": "exit 0" },
        { "cmd": "node --test plugins/productivity-tools/scripts/independence.test.mjs plugins/productivity-tools/scripts/encoding.test.mjs plugins/productivity-tools/scripts/prose-budget.test.mjs plugins/productivity-tools/scripts/copy-budget.test.mjs", "expect": "exit 0" },
        { "cmd": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools", "expect": "exit 0" },
        { "cmd": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/marketplace-tools", "expect": "exit 0" },
        { "cmd": "claude plugin validate .", "expect": "exit 0" },
        { "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js", "expect": "exit 0" },
        { "cmd": "claude plugin validate plugins/productivity-tools", "expect": "exit 0" },
        { "cmd": "node tools/gate/linux-run.mjs", "expect": "exit 0" }
      ]
    }
  ],
  "evidence": [
    { "ac": "AC1", "kind": "test", "command": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs", "external": false, "externalDedupe": null, "blq": null },
    { "ac": "AC2", "kind": "test", "command": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs", "external": false, "externalDedupe": null, "blq": null },
    { "ac": "AC3", "kind": "test", "command": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs", "external": false, "externalDedupe": null, "blq": null },
    { "ac": "AC4", "kind": "test", "command": "node --test plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs", "external": false, "externalDedupe": null, "blq": null },
    { "ac": "AC5", "kind": "test", "command": "node --test \"tools/measure/**/*.test.mjs\"", "external": false, "externalDedupe": null, "blq": null }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Qual o nome do módulo puro novo e o que cabe nele sem mudar texto?",
      "decision": "lib/release-shared.mjs com as 24 declarações listadas na prosa, runReviewLoop e suas dependências incluídas; readSlices, runPrompt e os schemas ficam fora e são copiados no filho, com teste de texto idêntico.",
      "basis": "runReviewLoop só depende de env e de funções puras; readSlices depende de runPrompt, S_RUN e copyFits, constantes do pai fora do bloco puro, e a spec manda reconstruir nesse caso; o teste DEC-715 lê a linha de runPrompt no pai.",
      "alternative": "Parametrizar readSlices e runPrompt e movê-los para o módulo, mudando o texto no pai.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Qual a lista exata de campos de args e do retorno?",
      "decision": "33 campos em args e 21 no retorno, como na prosa. A vai inteiro (cobre notes e approveRulings); acceptRisks é closure e é reconstruído no filho, não enviado; ops volta como listas de argumentos que o pai passa a op(); não há campo skips, porque os avisos de revisão pulada já vêm em concerns e specSkip e planSkip dizem o resto.",
      "basis": "Funções não atravessam a chamada (sonda, pergunta 3); passar A e os argumentos de op mantém resumeWith idêntico sem copiar withoutApprove; a spec deixa a lista exata para o plano e a implementação, fixada por teste.",
      "alternative": "Enviar só notes e approveRulings e devolver de ops um remendo de resumeWith para o pai completar.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "matchesCriterion, listada pela medida como movível, vai só para o filho?",
      "decision": "Não: entra no módulo compartilhado e continua no pai.",
      "basis": "criteriaOpen e normalizePlanAc, que ficam no pai, a usam; a medida léxica perdeu esses usos. O ganho cai cerca de 728 caracteres e segue muito acima de 15.000.",
      "alternative": "Mover também criteriaOpen e seus chamadores.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Os textos de C(), Cn() e Cs() são avaliados quando?",
      "decision": "Uma vez, na chamada ao filho.",
      "basis": "A spec manda args levar os textos já montados. Numa execução com um entregável não muda nada; em paralelo, uma baseline atualizada pelo merge de outro entregável durante spec e plano deixa de aparecer nos prompts seguintes do filho.",
      "alternative": "Enviar as partes e a baseline e aceitar o mesmo retrato, ou deixar o filho sem a linha de baseline atualizada de outra forma; nenhuma lê o estado vivo do pai.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "O gate canônico G5 ganha o filho na lista de alvos?",
      "decision": "O arquivo de gates não muda; o filho entra no comando de embed --check da regra do repositório, na conferência final e num teste que roda dentro do G7.",
      "basis": "Mudança de gate canônico é do dono; o teste dá a mesma proteção sem tocá-lo.",
      "alternative": "Editar o G5 em docs/plans/pos-2-10-4-pre-merge-gates.json.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "Como o arnês confere braços e laço com dois arquivos?",
      "decision": "assertArmsCurrent e o checkpoint aceitam o braço que casa com um dos dois textos; o laço de spec e plano lê o filho e confere o padrão de maxFixRounds no pai; um plugin medido sem o filho é UsageError em toda conferência de braço atual.",
      "basis": "A spec manda conferir contra os dois textos e recusar a falta do filho; MAXFIX é calculado só no pai; um braço atual mede o produto atual, que tem o filho.",
      "alternative": "Mapear cada braço a um arquivo e tolerar plugin sem filho nos estágios de tarefa e revisão final.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R7",
      "question": "A divisão e o arnês vão numa tarefa só?",
      "decision": "Duas tarefas; entre elas tools/measure fica vermelho nos estágios de spec e plano, e o branch só é integrado depois das duas.",
      "basis": "A tarefa da divisão já é grande; o arnês depende do arquivo filho existir.",
      "alternative": "Uma tarefa única com todos os arquivos.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R8",
      "question": "A pendência do state.md sobre o conselho de reverter commits entra neste card?",
      "decision": "Não entra: o doNow de tarefa commitada e de plan-frozen-tasks e a linha correspondente do operator.md ficam como estão e a pendência segue aberta.",
      "basis": "A spec não a inclui no escopo e proíbe mudar o comportamento além da divisão; os literais de paridade de AC2 fixam o texto atual da ação.",
      "alternative": "Corrigir o texto junto da divisão.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R9",
      "question": "Quais executores ganham o stub, se o plano-fonte conta cinco?",
      "decision": "Três: flow-exec.mjs, load-slices.test.mjs e discovery-slices.test.mjs.",
      "basis": "A busca por AsyncFunction mostra que só eles avaliam o texto do pai inteiro; os demais avaliam scripts gerados pelo arnês, o coordinator.js ou fragmentos.",
      "alternative": "Pôr o stub também nos executores de tools/measure.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R10",
      "question": "A T4 pode passar de 4 arquivos?",
      "decision": "a T4 passa de 4 arquivos porque a divisão, o carregador e as leituras estáticas só fecham verdes juntos; a mitigação é o revisor opus com portão",
      "basis": "Separados, os testes que leem texto ou funções movidas ficam vermelhos entre os commits.",
      "alternative": "Dividir a T4 em tarefas de até 4 arquivos, com commits intermediários vermelhos.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
