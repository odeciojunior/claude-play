# Spec E123 -- Evidência externa obsoleta para cedo

## Intenção

Card E123 de `docs/plans/2026-12-04-roadmap-pos-2-10-4.md` (REQ-018, REQ-020, REQ-027, REQ-068; plano `docs/plans/2026-12-03-plano-release-pos-2-10-4.md`, N16; DEC-016). Na E33, o gates-fix voltou bloqueado por evidência externa obsoleta em 3 invocações (2,1 h, com a revisão final inteira refeita sem mudança de código; plano, seção 2). Quando o gates-fix volta `BLOCKED` só por linhas externas da evidência de aceitação, o workflow grava essa falha com o `headSha` medido; a retomada seguinte, se nada mudou desde então, para logo depois do setup, sem relançar revisão nem correção, e devolve ao operador a ação de atualizar o estado externo. Qualquer outro caso segue o caminho de hoje.

## Escopo

Dentro:

- Peça 1, `headSha` na evidência externa: um registro `stale` no `run.json` do entregável, com o `headSha` da medida da evidência, a ponta do alvo e as linhas externas que falharam, gravado só na parada "gates verdes, evidência falhou só em linhas externas, gates-fix `BLOCKED`".
- Peça 2, a retomada responde com a ação: na retomada com esse registro, sem commit novo, sem ponta nova do alvo e sem nota do dono para o entregável, uma ação de operador nova (`stale-evidence`) com o `doNow` de como atualizar o estado externo, e nenhuma etapa depois do setup.
- Testes em `flow.test.mjs` (os dois critérios) e em `scripts/run-record.test.mjs` (subcomando novo e campo novo do `key`); linha nova na tabela de ações do `operator.md` e regra curta no `SKILL.md` do roadmap-release.

Fora:

- O passo de atualização declarado no plano (opcional no N16): nenhum critério pede (intake).
- Gravar a aprovação da revisão final no registro de falha e assinar a saída do `run-record key`: são do E122 (N15), escrito em paralelo.
- Marcas de efeito externo do N17 (DEC-016).
- O gates do re-sync tardio (`branchGates('re', ...)`, `roadmap-release.js:2862`) e o esgotamento de `maxFixRounds` sem `BLOCKED` (`roadmap-release.js:2786`): seguem como hoje.

O que não fazer:

- Não reexecutar a evidência nem o gates-fix na retomada que para cedo; não executar nenhum efeito externo (o workflow só descreve a ação).
- Não tocar em `coordinator.js` nem em lib embutida nele (`progress-state.mjs`, `plan-digest.mjs`, `external-auth.mjs`; `coordinator.js:32`, `:791`, `:1082`); não pôr a lógica nova em `lib/release-shared.mjs`, que é embutido também em `release-specplan.js`.
- Não mudar prompt nem número de chamadas do caminho feliz (REQ-027).
- Sem push, tag nem bump; repositório público: nenhum caminho local nem dado privado em texto commitado.

## Design

### Pontos do código hoje

- A evidência roda em `runEvidence` (`roadmap-release.js:2719-2747`): o agente devolve `headSha` (schema `S_EVID`, `roadmap-release.js:1568`), e o retorno é só `{ ok, summary }` (`:2741-2746`); a distinção entre linha externa e não externa (`p.external !== false`) já existe em `:2735`, mas não sai da função.
- `branchGates` (`:2764-2809`) chama `runEvidence` com os gates verdes (`:2779-2785`) e lança o gates-fix (`:2788-2794`); `fx.status === 'BLOCKED'` encerra com `conteudo` (`:2796`). O chamador do caminho antes do merge é `branchGates('', null)` (`:2810`).
- `fail` (`:2091-2095`) grava o log de revisões com `persistReviews('failed')`; `persistReviews` (`:2076-2087`) já tem o mecanismo "Run first: ... (ignore a failure)" no próprio prompt (`:2082`), usado hoje para o `run-record approve`.
- Na retomada, o setup (`:2371-2386`) devolve a saída crua de `run-record key` (`:2378`), lida em `K0 = runKey(setup.record)` (`:2383`) antes do workflow filho de spec e plano (`:2404`).
- `run-record.mjs`: `key` (`scripts/run-record.mjs:57-64`) imprime `recorded` inteiro; `approve` (`:98-122`) funde o `run.json` anterior (`:103`), então um campo novo sobrevive às aprovações seguintes; `fromRecordCommit` (`:26-34`) aceita qualquer assunto `<E>: run record (`; `treeKey` (`:47-55`) já exclui `run.json` e `reviews.md`, então o registro novo não muda a chave da revisão final.
- `failKind: 'externo'` não grava status nem ação no laço principal (`roadmap-release.js:2936`): a ação vem do próprio `op` do entregável, como nas paradas de autorização (`:2431-2433`, `:2657`).

### AC1 -- gates-fix bloqueado só por linhas externas, sem commit novo: a retomada para cedo e diz como atualizar

Gravação (peça 1), na primeira parada:

1. `runEvidence` passa a devolver também `headSha: ev.headSha` e `failed`: uma entrada `{ ac, command, exit, log, external }` por linha que rodou com saída diferente de 0, e `notRun: true` quando alguma linha ficou sem resultado (`:2743`). O resumo `summary` não muda, então o prompt do gates-fix não muda.
2. Em `branchGates`, só com `tag === ''`: quando os gates estão verdes, a evidência falhou sem `infra`, `notRun` é falso, toda entrada de `failed` é externa e o gates-fix volta `BLOCKED`, o workflow monta o comando `node "<RR>" stale "<wt>" <AP.dir> <E> <payload>` com o payload `{ headSha, target: TARGET, targetTip: syncAt resolvido (sync.targetTip), roadmapDir: RM, rows: [{ ac, command, exit, log }], why: fx.summary, trailer }`, com `log` e `why` cortados para o comando caber em `CMD_CAP` (`:1065-1071`), e o guarda em `out.staleCmd` antes de devolver a falha de hoje (mesmo `kind` e mesma mensagem de `:2796`).
3. `persistReviews` põe `Run first: <out.staleCmd> (ignore a failure).` no prompt do log quando não há `stages` e `out.staleCmd` existe. É a mesma chamada `E<n>:review-log-failed` de hoje: nenhuma chamada a mais; o prompt só muda nessa parada.
4. `run-record.mjs stale <wt> <dir> <E> <payload>`: valida `headSha` (40 hex), `targetTip` (texto não vazio) e `rows` (lista não vazia com `ac` e `command`), sai 2 se inválido; grava `run.stale` (sem `trailer`, com `E`, o argumento, em `run.stale.E`), mantém o resto do `run.json` e commita só esse arquivo com o assunto `<E>: run record (stale)` (casa com `fromRecordCommit`).

Leitura (peça 2), na retomada:

5. `key` acrescenta `staleSame` e `staleTarget` só quando `recorded.stale` existe (sem registro, a saída é a de hoje, e o prompt do setup em `:2378` não muda). `staleSame` é `true` quando `stale.headSha` é ancestral de `HEAD` (ou igual) e todo commit de `stale.headSha..HEAD` é de registro, isto é, tem assunto `<E>: run record (` ou `<E>: review log`, com `E` lido de `run.stale.E`, e muda só `<dir>run.json` ou `<dir>reviews.md`. Um commit vazio com outro assunto conta como commit novo. `staleTarget` é `{ tip, recordOnly }`, com `tip = git rev-parse <stale.target>` e `recordOnly` verdadeiro só se `stale.targetTip` é ancestral de `tip` e todo arquivo de `git diff --name-only <stale.targetTip>..<tip>` está sob `stale.roadmapDir`.
6. Em `roadmap-release.js`, logo depois da conferência de versão anterior (`:2389-2394`) e antes do workflow filho (`:2404`): com `K0.recorded.stale` bem formado, `K0.staleSame === true`, `K0.staleTarget.tip === lastGood`, `K0.staleTarget.recordOnly === true` e sem nota do dono para o entregável (`noteE` vazio ou igual ao marcador `'<owner instruction>'` de `:2939`), o workflow chama `op('stale-evidence', E, what, doNow, { ...A, deliverables: [E] })` e devolve `fail('externo', ...)`. Nessa hora `out` não tem revisão, tarefa nem efeito, então `persistReviews` não chama agente (`:2077`) e nada é escrito na branch.
7. `what` nomeia os critérios, os comandos, a saída e o `headSha` gravados. `doNow` diz: a evidência externa desses critérios falhou em `<headSha>` com os gates verdes, o gates-fix voltou bloqueado (`why`) e nada foi commitado desde então; atualize o estado externo que esses comandos conferem (com os comandos de preparo de `beforeEvidence` da configuração, quando houver); depois, só com a confirmação da pessoa, adicione um commit vazio em `<br>` com o assunto `<E>: external state refreshed` e rode de novo com o `resumeWith`; se a falha for defeito da branch, commite a correção em `<br>` e rode de novo.
8. Por que a ponta do alvo é conferida assim: a primeira parada é `conteudo`, então o laço principal grava o status bloqueado no alvo (`:2944`), o que avança `lastGood` (`:2039`); na retomada `lastGood` vem de `pre.targetHead` (`:1907`) e já inclui esse commit de registro. Comparar `stale.targetTip` com `lastGood` daria sempre falso; por isso a regra aceita uma ponta nova só com arquivos da pasta do roadmap. Conferido: o `recordStatus` (`:1982-2041`) roda o CLI do roadmap-tracker na pasta do roadmap, e o CLI grava só os arquivos dos papéis de `roadmap.files` e a cópia do checker, ambos dentro de `RM`, por arquivo temporário e `rename` no mesmo diretório (`skills/roadmap-tracker/scripts/roadmap.mjs:296-339`). A regra não precisa cobrir arquivo fora de `RM`; se o commit do registro levar outro arquivo, `recordOnly` sai falso e a retomada segue o caminho de hoje (lado seguro).

Teste em `flow.test.mjs`: (a) a primeira parada com uma linha externa que falha e gates-fix `BLOCKED` põe o comando `run-record.mjs" stale` no prompt de `E1:review-log-failed`, com o `headSha` da medida; (b) a retomada com `recordedSetup` devolvendo `recorded.stale`, `staleSame: true` e `staleTarget` com `tip` igual a `pre.targetHead` e `recordOnly: true`, nas duas variantes (args sem nota e args do `resumeWith` da ação `defect` da primeira parada, com `notes[E] = '<owner instruction>'`), termina sem nenhum rótulo depois de `E1:setup` (nenhum `release-specplan`, `t<n>:`, `final-`, `evidence`, `gates-fix`), com uma ação `stale-evidence` cujo `doNow` traz o comando, o assunto `E1: external state refreshed` e o `resumeWith`. Testes em `run-record.test.mjs` cobrem, num repositório temporário, o `stale` (com `run.stale.E`), o `staleSame` e o `staleTarget` dos dois lados: ponta nova só com commit na pasta do roadmap dá `recordOnly: true`; ponta nova com um arquivo fora dela dá `recordOnly: false`.

### AC2 -- commit novo ou falha fora das linhas externas: caminho de hoje

- Falha fora das linhas externas: sem gravação (passo 2 exige gates verdes, nenhuma linha não executada e toda linha falha externa), então a retomada não acha registro e segue como hoje. O mesmo vale para gates vermelhos, `infra`, esgotamento de rodadas sem `BLOCKED` e o re-sync (`tag 're'`).
- Commit novo: qualquer commit fora dos de registro em `stale.headSha..HEAD` (inclusive o commit vazio de atualização ou um commit do próprio gates-fix antes do `BLOCKED`) dá `staleSame: false`; ponta do alvo com arquivo fora da pasta do roadmap (`recordOnly: false`) ou diferente de `lastGood`, nota real do dono para o entregável (diferente do marcador `'<owner instruction>'`), registro ausente ou `K0` nulo (saída do `key` corrompida) também seguem o caminho de hoje.
- Um registro `stale` antigo continua no `run.json` (o `approve` funde), mas não para nada depois de um commit novo; a próxima parada do mesmo tipo o sobrescreve.

Teste em `flow.test.mjs`: cada variante parte da fixture do AC1 e muda um só fator (commit novo: `staleSame: false`; ponta com arquivo fora do roadmap: `recordOnly: false`; nota real do dono; linha não externa entre as que falharam; registro ausente), de modo que cada uma fica vermelha se a guarda ignorar aquele fator. Nas variantes de retomada, o workflow filho, a revisão final e os gates rodam como hoje (mesmos rótulos do teste de retomada existente); na variante da linha não externa, a primeira parada não põe o comando `stale` no prompt do log.

### Pontos de contato com o E122

O E122 também mexe no registro de falha da retomada. Pontos de contato, sem depender do texto da spec dele: `fail` e `persistReviews` (`roadmap-release.js:2076-2095`), a leitura de `K0` no setup (`:2383`), `run-record.mjs approve` e `key` (`scripts/run-record.mjs:57-64`, `:98-122`) e a saída do `key` copiada pelo setup (`:2378`). A spec do E122 (`docs/plans/pos-2-10-4-E122/spec.md`) foi aprovada; com ela: quando o review-log da falha levar os dois "Run first" (`approve ... final` do E122 e `stale`), roda o `approve` primeiro; ambos fundem o `run.json`. `staleSame` e `staleTarget` entram no objeto assinado pelo `digest` do E122. Se o E122 integrar antes, o plano refaz os números de linha.

### Tamanho e chamadas

- Cresce só `roadmap-release.js` (hoje 246.928 caracteres LF, medido; teto de 255.000 em `size.test.mjs` e de 286.500 em `discovery-slices.test.mjs`) e `scripts/run-record.mjs`, que não é embutido (REQ-018). `coordinator.js` e as libs embutidas nele não mudam; `release-specplan.js` não muda.
- Caminho feliz: mesmas chamadas e mesmos prompts (o `key` só muda a saída com registro; o prompt do log só muda na parada gravada). Retomada com registro e sem mudança: chamadas a menos, sem revisão. A mudança em chamada contada fica declarada para o lote pago do E128 (REQ-027).

## Deixado para o plano

- Medir as linhas atuais antes de editar (o E122 pode integrar antes) e o tamanho de `roadmap-release.js` depois da mudança.
- Medir `roadmap-release.js` depois de integrados E122 e E129. Se a folga até 255.000 for menor que o crescimento previsto do E123, os textos de `what`/`doNow` e a montagem do payload vão para `run-record.mjs` (não embutido) antes de qualquer outra saída. Passar do teto pede uma DEC fora deste card.
- Conferir se `docs.test.mjs` ou `prompts.test.mjs` cobram a lista de tipos de ação do `operator.md` contra o código e incluir a linha `stale-evidence`.
- Conferir, com teste, que a re-revisão da última tarefa na retomada seguinte aceita o commit vazio `<E>: external state refreshed` no intervalo; se não aceitar, citar o assunto na nota de registro (`roadmap-release.js:2559`), mudança de prompt só na retomada, declarada.
- A DEC do teto do `coordinator.js` (definição de pronto do card) é decisão separada; este card não cresce o `coordinator.js`.

```json data
{
  "schema": "spec/1",
  "id": "E123",
  "title": "Evidência externa obsoleta para cedo",
  "mode": "interactive",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dado um gates-fix bloqueado só por linhas externas e sem commit novo, quando retoma, então não relança revisão nem correção e diz como atualizar {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dado um commit novo ou falha fora das linhas externas, quando retoma, então o caminho é o de hoje {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Onde gravar a falha de evidência externa com o headSha para a retomada ler?",
      "decision": "No run.json do entregável, por um subcomando novo `run-record.mjs stale`, lido pelo `key` que o setup já roda; o comando vai no prompt do log da parada (Run first), sem chamada a mais.",
      "basis": "O key já é lido antes do workflow filho (roadmap-release.js:2378, :2383) e a conferência de commits fica num script determinístico, não numa transcrição de agente; run-record.mjs não é embutido (REQ-018).",
      "alternative": "Gravar no log de revisões e ler pela transcrição do readPersistedLog (roadmap-release.js:2097), que só roda depois da leitura de progresso.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Em que ponto a retomada para cedo?",
      "decision": "Logo depois do setup e da conferência de versão anterior, antes do workflow filho de spec e plano.",
      "basis": "Parar antes do laço de tarefas evita também a re-revisão da última tarefa (roadmap-release.js:2477) e o critério pede não relançar revisão; sem commit novo, spec e plano são os mesmos.",
      "alternative": "Parar antes da revisão final (roadmap-release.js:2653), depois das tarefas.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "O que conta como commit novo e como mesma falha sem medir de novo?",
      "decision": "Commit novo é qualquer commit em headSha..HEAD que não seja de registro (assunto `<E>: run record (` ou `<E>: review log` e só run.json ou reviews.md); a mesma falha exige também `K0.staleTarget.tip === lastGood` e `K0.staleTarget.recordOnly === true` (a ponta nova do alvo só tem arquivos sob `stale.roadmapDir`) e nenhuma nota do dono para o entregável (noteE vazio ou igual ao marcador '<owner instruction>' de roadmap-release.js:2939).",
      "basis": "Guarda do card: parar cedo só com a mesma falha apenas em linhas externas e sem commit novo; cada dúvida cai no caminho de hoje. A primeira parada grava o status bloqueado no alvo (roadmap-release.js:2944, :2039), então a ponta do alvo muda só com registro do roadmap, que o CLI do tracker grava dentro de RM (roadmap.mjs:296-339).",
      "alternative": "Comparar só a árvore sem run.json e reviews.md, que trata um commit vazio como nada novo.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Como a pessoa diz que atualizou o estado externo?",
      "decision": "Um commit vazio em `<br>` com o assunto `<E>: external state refreshed`, escrito só com a confirmação da pessoa; ele conta como commit novo e leva ao caminho de hoje.",
      "basis": "Segue as marcas por commit vazio que já existem (roadmap-release.js:2456-2461; SKILL.md passo 6.7) e fica registrado no git.",
      "alternative": "Um argumento novo do workflow, só da pessoa, fora do resumeWith.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Qual tipo de ação de operador a parada usa?",
      "decision": "Um tipo novo, `stale-evidence`, com linha própria na tabela do operator.md.",
      "basis": "O `human-input` já tem regras próprias de nota e de marca de lançamento; um tipo próprio deixa a ação de atualizar clara para a sessão.",
      "alternative": "Reaproveitar `human-input`.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "Quais paradas gravam o registro?",
      "decision": "Só a de branchGates com tag vazia, gates verdes, evidência falha sem infra, todas as linhas executadas, toda linha falha externa e gates-fix BLOCKED.",
      "basis": "É o evento medido na E33 (plano, seção 2) e o escopo mínimo do card; re-sync e esgotamento de rodadas seguem o caminho de hoje.",
      "alternative": "Gravar também no gates do re-sync (roadmap-release.js:2862) e no esgotamento de rodadas.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R7",
      "question": "O headSha entra também nas linhas de efeitos externos já executados?",
      "decision": "Não: o headSha fica no registro stale; as linhas de externalRun e o payload do log no caminho feliz não mudam.",
      "basis": "Nenhum critério pede e mudar o payload do log muda prompt contado (REQ-027).",
      "alternative": "Acrescentar headSha a cada entrada de externalRun (roadmap-release.js:2738).",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R8",
      "question": "O passo de atualização declarado no plano (opcional no N16) entra?",
      "decision": "Não entra.",
      "basis": "Nenhum critério do card pede; o intake diz para incluir só se o critério pedir.",
      "alternative": "Campo novo no plano com o comando de atualização.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": [],
  "externalEffects": [],
  "edgeCases": [
    {
      "id": "C1",
      "input": "Retomada com registro stale e staleSame true, mas com nota real do dono para o entregável (diferente do marcador '<owner instruction>').",
      "expected": "Caminho de hoje: a nota pode mudar spec ou plano."
    },
    {
      "id": "C2",
      "input": "Retomada com registro stale, sem commit novo na branch, mas com a ponta do alvo diferente e um arquivo fora da pasta do roadmap.",
      "expected": "Caminho de hoje."
    },
    {
      "id": "C3",
      "input": "Saída do run-record key corrompida na cópia do setup (K0 nulo ou sem staleSame).",
      "expected": "Caminho de hoje."
    },
    {
      "id": "C5",
      "input": "O gates-fix commita uma mudança e depois volta BLOCKED.",
      "expected": "O registro é gravado, mas o commit do gates-fix é commit novo: staleSame false e caminho de hoje."
    },
    {
      "id": "C6",
      "input": "Ponta nova do alvo só com commits de registro do roadmap (o status bloqueado da primeira parada), sem commit novo na branch.",
      "expected": "Para cedo com a ação stale-evidence."
    }
  ]
}
```
