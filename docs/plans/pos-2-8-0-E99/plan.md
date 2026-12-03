# Plano E99 -- O executor não repete gate sobre árvore já medida

Spec: `spec.md` desta pasta (R1 a R9, H1). Decisões em vigor: DEC-047 (condições do reuso) e DEC-048 (teto de 850 caracteres LF, peça 1 até 520, peça 2 até 330, trava de 286.500 sem subida). A H1 da spec foi respondida pela DEC-048. Reuso de medida é decisão de segurança: na dúvida mede.

Os comandos rodam da raiz do worktree da branch `e99-reuso`. Os testes rodam no container Linux por `node tools/gate/linux-run.mjs "<glob ou arquivo>"` (DEC-037, DEC-038). As linhas de evidência repetem o comando da marca da spec (`node --test <arquivo>`), como a ferramenta exige; a execução é pelo container, com o mesmo arquivo.

Abaixo, `.js` é `plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js`.

## Orçamento do `.js`

Medido na escrita deste plano: 285.044 caracteres LF, igual à spec. Alvo da DEC-048: no máximo 285.894 no fim do card. Limite duro: 286.500 (`discovery-slices.test.mjs:122-125`). Comando de medida, antes e depois de cada tarefa que toca o `.js`:

`node -e "console.log(require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js','utf8').split('\r\n').join('\n').length)"`

Um esboço compacto da peça 1, feito só para medir, deu cerca de 1.035 caracteres, acima dos 520 e dos 850 (R11, H2). Registrar no retorno de cada tarefa o tamanho antes e depois. Não tirar nada que existe, não encurtar comentários nem textos existentes (DEC-023, DEC-041). Não tocar `coordinator.js` nem lib embutida (DEC-042).

## Tarefas

### Tarefa 1: pre-merge.mjs reuse --record-dir

Teste primeiro, em `plugins/productivity-tools/scripts/pre-merge.test.mjs`, ao lado do teste atual (`pre-merge.test.mjs:433-451`), com os helpers do arquivo (`gatesRepo`, `write`, `commit`, `git`, `preMerge`):

- reusa quando só `<dir>reviews.md` e `<dir>run.json` diferem; `ignored` lista os dois; `merge` e `validated` são os SHAs completos;
- não reusa (saída 1) quando muda `<dir>spec.md`, um arquivo fora de `<dir>`, ou um arquivo renomeado para dentro ou para fora dos dois caminhos;
- não reusa quando `reviews.md` ou `run.json` é symlink (`120000`), executável (`100755`) ou submódulo (`160000`) em qualquer dos dois commits. Montar o modo por `git update-index --cacheinfo`, deixar a worktree limpa no commit de merge e ter um caso de controle `100644` que sai 0, para a saída 1 vir do modo;
- não reusa com `HEAD` diferente de `--merge` ou com a worktree suja (R10);
- sai 2 com `error` para `--record-dir` absoluto, fora de `docs/plans/<segmento>/`, sem a barra final, com `\`, com segmento `.` ou `..`, ou vazio;
- sem a opção, saída e código ficam como no teste atual, que não muda.

Implementação em `plugins/productivity-tools/scripts/pre-merge.mjs`:

- `FLAGS` e `parseArgs` (`pre-merge.mjs:25-29`, `48-60`) passam a aceitar `record-dir` como opção não obrigatória só do `reuse`; atualizar `USAGE` e o comentário do cabeçalho (`pre-merge.mjs:12`);
- `reuse` (`pre-merge.mjs:272-277`) sem a opção fica como hoje;
- com a opção: validar o diretório antes de resolver refs (relativo, `^docs/plans/[^/\\]+/$`, sem segmento `.` nem `..`; fora disso `UsageError`); resolver os dois commits; comparar `git ls-tree -r -z --full-tree` entrada por entrada (modo, tipo, objeto, caminho) sem as entradas de exatamente `<dir>reviews.md` e `<dir>run.json`; cada um desses caminhos, se existir em qualquer dos dois commits, tem de ser blob `100644`; exigir também `HEAD` igual ao commit de `--merge` e `git status --porcelain` vazio (R10);
- campos da linha, além de `tool` e `command`: `reuse`, `merge`, `validated`, `mergeTree`, `validatedTree`, `ignored` (caminhos ignorados cuja entrada difere). Saída 0 com `reuse: true`, 1 com `false`.

O mesmo conjunto ignorado já aparece em `treeKey` (`run-record.mjs:44-52`); não mudar essa função. O uso do modo Agent (`references/operator.md:116`) não muda.

Commit: `feat(pre-merge): reuse ignora os arquivos de registro do card com --record-dir (E99)`.

### Tarefa 2: run-record.mjs baseline sem pares branch:dir

Teste primeiro, em `plugins/productivity-tools/scripts/run-record.test.mjs`, ao lado de `run-record.test.mjs:94-106`: com prep gravado por `prep` para o `targetHead` e o `gatesKey`, `baseline <repo> <target> <gatesKey>` imprime o prep; com o mesmo `targetHead` e outro `gatesKey` sai 1 sem stdout (C5); sem prep, sai 1 mesmo havendo `run.json` numa branch; `baseline <repo>` continua saindo 2.

Implementação em `plugins/productivity-tools/scripts/run-record.mjs`: o despacho no fim do arquivo aceita `a.length >= 3` no `baseline`; a função `baseline` não muda de comportamento com a lista vazia; atualizar `USAGE` e o cabeçalho (`<branch:dir>...` vira opcional).

Commit: `feat(run-record): baseline aceita zero pares branch:dir e lê só o prep (E99)`.

### Tarefa 3: postMerge reusa a medida do branch

Peça 1 da spec.

Teste primeiro, em `plugins/productivity-tools/skills/roadmap-release/workflow/merge.test.mjs`, com o `exec` de `fixtures/flow-exec.mjs`. O `E1:merge-reuse` responde pelo `over`, montando a linha com os valores de `--merge` e `--validated` lidos do próprio prompt:

- AC1: `exit 0` com linha conferida: nenhum rótulo `E1:merge-gates*`, `merged` verdadeiro, `gates` do merge começa por `reused: tree <mergeTree> = measured <sha medido>`; conferir no prompt o `--record-dir docs/plans/x-E1/`, o `--repo` da worktree de integração, haiku, low e `S_RUN`; os caminhos de `ignored` entram no `changedFiles` sem repetição (provar pelo `prep` gravado depois ou por um gate com `ignoreFailuresWhenChanged`);
- AC2 e C3: `exit 1` com `reuse: false`; linha com `merge` de outro SHA; `validated` de outro SHA; `reuse` como string; `mergeTree` que não tem 40 hex; stdout que não é JSON; stdout vazio com `exit 2`; agente nulo. Em todos, `E1:merge-gates1*` aparece como hoje;
- linha conferida com `out.brM` reprovado por `allPass` contra o piso atual mede (se não der para montar pelo `exec`, cobrir por asserção sobre o fonte);
- merge-fix: reuso recusado, `merge-gates1` vermelho, `merge-fix`, `merge-gates2`; `E1:merge-reuse` lançado uma só vez;
- C4: merge com `conflicts` diferente de 0 não lança `merge-reuse` e mede;
- retomada `finish-merge` (cenário de `flow.test.mjs:480`) e branch já mergeado (`roadmap-release.js:3372`) não lançam `merge-reuse` (R2).

Ajustes em testes existentes, sem apagar teste nem asserção:

- `fixtures/flow-exec.mjs`: resposta padrão para `:merge-reuse$` que leva a medir (`exit 1`, stdout vazio), junto de `flow-exec.mjs:298`; sem ela o rótulo cai em `unmocked`;
- `flow.test.mjs:3534-3542`: a contagem de chamadas ganha 1 e `E1:merge-reuse` entra na lista conferida, com o comentário do motivo;
- executores próprios de outros testes (por exemplo `load-slices.test.mjs:100-135`) respondem nulo a rótulo desconhecido, o que já leva a medir; rodar a pasta `workflow` inteira e, se algum conferir a lista exata de rótulos, ajustar só a asserção.

Implementação no `.js`:

- função nova no bloco do entregável, antes de `postMerge` (`roadmap-release.js:2395`), assinatura `(firstExp) -> g | nada`; sem `out.brM` ou sem `firstExp` não lança agente;
- chamada por `runPrompt` e `S_RUN` (`roadmap-release.js:1797-1799`), `agentType` do script-runner, rótulo `${E}:merge-reuse`, fase `Merge`, haiku, low; comando `node "<pluginRoot>/scripts/pre-merge.mjs" reuse --repo <INTWT> --merge <firstExp> --validated <out.brM.headSha> --record-dir <AP.dir>`;
- aceite só com todas as condições da R3; leitura do stdout por `runKey` (`roadmap-release.js:1161`), não por `parseCli`; `allPass` (`roadmap-release.js:282`) contra `mergeFloor(BASE, out.brM, out.removedN)` (`roadmap-release.js:317`);
- `g` no formato de `gates()` (`roadmap-release.js:2163-2173`): `m` é `out.brM` com `headSha` igual a `firstExp` e `changedFiles` unido a `ignored` sem repetição; `ok: true`; `summary` `reused: tree <mergeTree> = measured <out.brM.headSha>` seguido de `gateSummary` (`roadmap-release.js:757`);
- `postMerge` ganha o quinto parâmetro; só na volta `k === 0` ele substitui a chamada de `gates` (`roadmap-release.js:2399`);
- só o merge novo (`roadmap-release.js:3402`) passa o parâmetro, e só com `mg.conflicts === 0`; `roadmap-release.js:2565` e `3372` não mudam.

Orçamento: peça 1 até 520. Passando, compactar só as linhas novas, sem mudar comportamento nem afrouxar a R3. Se o arquivo passar de 286.500, retornar BLOCKED com a medida. Se o crescimento ficar acima de 520 com o arquivo dentro da trava, entregar a peça 1 e registrar a medida como preocupação para o delegado decidir a H2 antes do merge.

Commit: `feat(roadmap-release): postMerge reusa a medida do branch em árvore igual (E99)`.

### Tarefa 4: Medida antecipada usa o run-record baseline

Peça 2 da spec.

Pré-condição, antes de editar: o teto em vigor é 285.894 (DEC-048), ou o que o delegado fixar na H2. Aplicar a ordem de corte da spec: compactar as linhas novas; depois levar o texto do passo de baseline de `roadmap-release.js:2101` e do prompt novo para uma constante usada pelos dois. Se ainda não couber no teto em vigor, não editar o `.js` nem o `operator.md`, e retornar BLOCKED com as medidas: o AC3 fica aberto e volta ao delegado (R8), sem tirar mais da reserva.

Teste primeiro, em `plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs`, junto de `flow.test.mjs:6664-6725` (`earlyOf`, `earlyRun`, `callOf`, `gatesKeyOf` de `flow.test.mjs:5607`):

- `recorded` com o prep do mesmo `headSha` e do mesmo `GATES_KEY`, sem `gates` na resposta: nenhum `preflight:reread-g*`, o preflight traz o texto de pulo e a base do run é a gravada (conferir pelo `prep` do `E1:progress`);
- `recorded` de outro `gatesKey`, de outro `targetHead` ou com `clean` falso na resposta antecipada: sem parada `preflight:baseline-invalid`, e o preflight faz o passo de baseline (R6, R13);
- o prompt antecipado traz o comando `run-record.mjs" baseline` com o `GATES_KEY`, mantém setup, `clean`, `headSha` e install antes da medida, e continua sem as palavras vetadas pela asserção de `flow.test.mjs:6693`; o schema tem `recorded`.

Implementação no `.js`:

- subir o `const RR` (`roadmap-release.js:1965`) para antes do bloco antecipado (`roadmap-release.js:1903`), sem mudar o texto (R7);
- `S_EARLY` (`roadmap-release.js:1752`) ganha `recorded: STR`; `required` não muda;
- passo 3 do prompt antecipado (`roadmap-release.js:1906-1914`): depois do setup e de `clean` e `headSha`, rodar `node "<RR>" baseline "<A.repo>" <PRE_TARGET com shq> <GATES_KEY>`; se imprimir JSON, devolver a saída literal em `recorded` e pular só a medida dos gates; a instalação continua (R9); a linha `Return` cita `recorded`. O texto novo não usa a palavra "commit";
- no bloco de `roadmap-release.js:1917`: tirar `recorded` do objeto da medida; com ele, `EARLY` é `recordedBaseline(recorded, fullRef(headSha), GATES_KEY, GATES)` (`roadmap-release.js:1180-1183`) e só com `clean` verdadeiro (R13), sem releitura de captura e sem `opInvalidBaseline`; recusado, `EARLY` fica nulo; sem `recorded`, o caminho atual não muda.

Documento: em `plugins/productivity-tools/skills/roadmap-release/references/operator.md`, as frases de `operator.md:71` e `operator.md:124` que dizem que a medida antecipada não reusa a base e mede de novo passam a dizer que ela usa o registro do `run-record baseline` do mesmo commit e dos mesmos gates (o prep do diretório git comum) e mede nos outros casos (R14). As outras frases desses parágrafos ficam.

Commit: `feat(roadmap-release): medida antecipada usa o run-record baseline (E99)`.

### Tarefa 5: README do plugin e gates do card

Em `plugins/productivity-tools/README.md`, em inglês como o resto do arquivo, duas linhas (AC4):

- um item imediatamente antes de `- **Open gaps**:` (`README.md:85`): o reuso pós-merge do `roadmap-release` exige que nenhum gate dependa de `docs/plans/<slug>-<E>/reviews.md` nem de `run.json`, porque esses dois arquivos não são medidos de novo (DEC-047) (R12);
- um item no fim da lista Open gaps, no formato dos outros: no agy, `roadmap-release-agy.py` ainda mede os gates depois de todo merge, porque não chama `pre-merge.mjs reuse --record-dir`, e sua medida da base não consulta o `run-record baseline` antes de medir (E99); essa metade do par não foi portada (DEC-004).

Não mudar versão (DEC-042) nem `roadmap-release-agy.py` (DEC-004). Depois, rodar os gates do card: G10, G2 e G5. O delegado (opus) confere o README e cita no `log.md` do roadmap depois do merge; o executor não registra essa conferência.

Commit: `docs(productivity-tools): condição do reuso pós-merge e lacuna agy do E99`.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E99",
  "title": "O executor não repete gate sobre árvore já medida",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-8-0/",
  "constraints": [
    "Trabalhar somente no worktree da branch e99-reuso; testes das tarefas no container Linux por node tools/gate/linux-run.mjs seguido do glob ou arquivo entre aspas (DEC-037, DEC-038).",
    "Gates do card: G10 (node tools/gate/linux-run.mjs, suíte inteira), G2 e G5.",
    "roadmap-release.js: base de 285.044 caracteres LF; alvo de no máximo 285.894 (DEC-048, peça 1 até 520, peça 2 até 330); trava de 286.500 sem subida.",
    "Não tirar nada do roadmap-release.js nem encurtar comentários ou textos existentes (DEC-023, DEC-041).",
    "coordinator.js e a lib embutida não mudam (DEC-042); sem porte ao agy (DEC-004); sem mudança de versão.",
    "Reuso de medida é decisão de segurança: em qualquer dúvida o executor mede (DEC-047).",
    "Nenhum teste nem asserção é apagado; asserções de lista de rótulos são ajustadas.",
    "tools/measure não muda: os braços *-atual.md espelham prompts de revisão que este card não toca (.claude/rules/measure.md); nenhuma execução paga.",
    "Mensagens de commit sem a linha Claude-Session.",
    "Repositório público: nenhum caminho de perfil de usuário nem nome de outro projeto nos arquivos; não rodar o CLI agy."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "pre-merge.mjs reuse --record-dir",
      "deps": [],
      "files": {
        "create": [],
        "modify": ["plugins/productivity-tools/scripts/pre-merge.mjs"],
        "test": ["plugins/productivity-tools/scripts/pre-merge.test.mjs"]
      },
      "writes": [],
      "produces": ["pre-merge.mjs reuse --repo <repo> --merge <sha> --validated <sha> [--record-dir <dir>] -> {tool,command,reuse,merge,validated,mergeTree,validatedTree,ignored}; exit 0|1|2"],
      "consumes": [],
      "covers": ["AC2", "C2"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 0, "reasoning": 1, "blast": 2, "verifiability": 0 },
      "checks": [
        { "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/scripts/pre-merge.test.mjs\"", "expect": "exit 0" }
      ]
    },
    {
      "n": 2,
      "title": "run-record.mjs baseline sem pares branch:dir",
      "deps": [],
      "files": {
        "create": [],
        "modify": ["plugins/productivity-tools/scripts/run-record.mjs"],
        "test": ["plugins/productivity-tools/scripts/run-record.test.mjs"]
      },
      "writes": [],
      "produces": ["run-record.mjs baseline <repo> <target> <gatesKey> [<branch:dir>...] -> prep em JSON, ou exit 1"],
      "consumes": [],
      "covers": ["C5"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 0, "reasoning": 0, "blast": 1, "verifiability": 0 },
      "checks": [
        { "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/scripts/run-record.test.mjs\"", "expect": "exit 0" }
      ]
    },
    {
      "n": 3,
      "title": "postMerge reusa a medida do branch",
      "deps": [1],
      "files": {
        "create": [],
        "modify": ["plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js"],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/merge.test.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/fixtures/flow-exec.mjs"
        ]
      },
      "writes": [],
      "produces": ["postMerge(mergeCommit, conflicts, onBad, firstExp, reused); rótulo <E>:merge-reuse"],
      "consumes": [
        { "task": 1, "sig": "pre-merge.mjs reuse --repo <repo> --merge <sha> --validated <sha> [--record-dir <dir>] -> {tool,command,reuse,merge,validated,mergeTree,validatedTree,ignored}; exit 0|1|2" }
      ],
      "covers": ["AC1", "AC2", "C1", "C3", "C4"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 1, "reasoning": 2, "blast": 2, "verifiability": 0 },
      "checks": [
        { "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/skills/roadmap-release/workflow/merge.test.mjs\"", "expect": "exit 0" },
        { "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/skills/roadmap-release/workflow/*.test.mjs\"", "expect": "exit 0" }
      ]
    },
    {
      "n": 4,
      "title": "Medida antecipada usa o run-record baseline",
      "deps": [2, 3],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js",
          "plugins/productivity-tools/skills/roadmap-release/references/operator.md"
        ],
        "test": ["plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs"]
      },
      "writes": [],
      "produces": ["S_EARLY.recorded: stdout literal de run-record.mjs baseline na medida antecipada"],
      "consumes": [
        { "task": 2, "sig": "run-record.mjs baseline <repo> <target> <gatesKey> [<branch:dir>...] -> prep em JSON, ou exit 1" }
      ],
      "covers": ["AC3", "C5"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 1, "reasoning": 1, "blast": 2, "verifiability": 0 },
      "checks": [
        { "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs\"", "expect": "exit 0" },
        { "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/skills/roadmap-release/workflow/*.test.mjs\"", "expect": "exit 0" }
      ]
    },
    {
      "n": 5,
      "title": "README do plugin e gates do card",
      "deps": [3, 4],
      "files": {
        "create": [],
        "modify": ["plugins/productivity-tools/README.md"],
        "test": []
      },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": ["AC4"],
      "testFirst": { "exempt": "só documentação, conferida pelo delegado (AC4); a tarefa roda os gates do card" },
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
      "command": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/merge.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/merge.test.mjs",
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
    },
    {
      "ac": "AC4",
      "kind": "human",
      "command": null,
      "external": false,
      "externalDedupe": null,
      "blq": null
    }
  ],
  "rulings": [
    {
      "id": "R10",
      "question": "O reuso com --record-dir confia que a worktree de integração está no commit comparado?",
      "decision": "Não: com --record-dir o script exige também HEAD igual ao commit de --merge e git status --porcelain vazio; fora disso sai 1 e o postMerge mede. Sem a opção nada muda.",
      "basis": "A medida pós-merge confere commit esperado e árvore limpa; persistMergeRisks e persistMergeEffects devolvem o HEAD antigo quando o agente volta nulo (roadmap-release.js:2369-2390), e o reuso pularia essa conferência. Na dúvida mede. Custa 0 no .js.",
      "alternative": "Só comparar as duas árvores, como os passos 1 a 4 da spec, ou conferir o HEAD no .js com caracteres a mais.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R11",
      "question": "O que fazer se a peça 1 não couber nos 520 caracteres da DEC-048?",
      "decision": "Manter a R3 inteira, compactar só as linhas novas, entregar a peça 1 dentro da trava de 286.500 e levar a medida ao delegado (H2) antes do merge. A peça 2 só entra se couber no teto em vigor; senão a tarefa 4 volta BLOCKED com o AC3 aberto.",
      "basis": "Um esboço compacto medido na escrita do plano deu cerca de 1.035 caracteres para a peça 1. A DEC-048 manda cortar a peça 2 acima de 850 sem tirar mais da reserva; a trava é o limite duro medido por teste.",
      "alternative": "Afrouxar a conferência da linha para caber, ou subir a trava.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R12",
      "question": "Onde fica no README a condição do reuso, se não há seção própria do roadmap-release?",
      "decision": "Um item imediatamente antes de Open gaps, na seção Antigravity; a lacuna agy vai no fim da lista Open gaps.",
      "basis": "A spec pede a linha perto das Open gaps (README.md:85-106).",
      "alternative": "Criar uma seção nova para o roadmap-release.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R13",
      "question": "Um registro aceito por recordedBaseline vale se a medida antecipada informa árvore suja depois do setup?",
      "decision": "Não: a medida antecipada só usa recorded com clean verdadeiro; senão EARLY fica nulo e o run segue pelo preflight, como na R6.",
      "basis": "A medida que o registro substitui seria inválida com árvore suja; na dúvida mede (nota do dono).",
      "alternative": "Aceitar o registro sem olhar clean.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R14",
      "question": "O operator.md muda, se a spec só cita o README na peça 3?",
      "decision": "Sim, só nas duas frases que a peça 2 torna falsas (operator.md:71 e 124), dentro da tarefa 4; se a peça 2 sair, não muda.",
      "basis": "O documento do operador diz hoje que a medida antecipada nunca reusa a base; deixá-lo assim seria documentar o contrário do código.",
      "alternative": "Deixar o operator.md para outro card.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": [
    {
      "id": "H2",
      "kind": "decision",
      "what": "Decidir o teto do E99 no roadmap-release.js diante da estimativa do plano: cerca de 1.035 caracteres LF só na peça 1 (contra 520) e cerca de 1.350 com a peça 2, contra os 850 da DEC-048 e a folga de 1.456 até a trava de 286.500. Recomendação: conferir a medida real da tarefa 3 e, se as duas peças couberem na trava, decidir entre usar o resto da reserva ou deixar a peça 2 fora.",
      "why": "A DEC-048 fixa 850 e não prevê a peça 1 sozinha acima dele; a DEC-005 manda ao delegado um card que passe do teto em mais de 20%.",
      "blocking": false,
      "workaround": "Entregar a peça 1 na branch dentro da trava de 286.500 e registrar a medida para o delegado decidir antes do merge; a peça 2 só entra se couber em 285.894, senão a tarefa 4 volta BLOCKED com o AC3 aberto."
    }
  ]
}
```
