# Plano E99 -- O executor não repete gate sobre árvore já medida

Spec: `spec.md` desta pasta (R1 a R9, H1). Decisões em vigor: DEC-047 (condições do reuso) e DEC-049 (emenda deste plano: teto de 1.140 caracteres LF no `.js`, a peça 1 fica inteira, a peça 2 sai do card, trava de 286.500 sem nova subida), que sucede a DEC-048. A H1 da spec e a H2 deste plano estão respondidas. Reuso de medida é decisão de segurança: na dúvida mede.

Os comandos rodam da raiz do worktree da branch `e99-reuso`. Os testes rodam no container Linux por `node tools/gate/linux-run.mjs "<glob ou arquivo>"` (DEC-037, DEC-038). As linhas de evidência repetem o comando da marca da spec (`node --test <arquivo>`), como a ferramenta exige; a execução é pelo container, com o mesmo arquivo.

Abaixo, `.js` é `plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js`.

## Orçamento do `.js`

Base: 285.044 caracteres LF. A peça 1 mediu 1.133 (arquivo em 286.177). Pela DEC-049 o teto do card é 1.140 (arquivo em no máximo 286.184); a trava de 286.500 (`discovery-slices.test.mjs:122-125`) não sobe. Comando de medida, antes e depois de cada mudança no `.js`:

`node -e "console.log(require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js','utf8').split('\r\n').join('\n').length)"`

Não tirar nada que existe, não encurtar comentários nem textos existentes (DEC-023, DEC-041). Não tocar `coordinator.js` nem lib embutida (DEC-042).

## AC3 fica aberto (DEC-049)

A peça 2 (a medida antecipada consultar o `run-record baseline`) sai deste card porque não cabe na trava (projeção de 286.507). O AC3 não é entregue aqui e a evidência dele não é entregue neste card. O `plan-tool check` exige uma tarefa que cubra o critério e a linha de evidência com o tipo e o comando da marca da spec; por isso o `covers` da tarefa 2 cita AC3 só formalmente (ela entrega apenas a parte do `run-record.mjs`, sem consumidor no `.js`) e a linha `test` do AC3 fica como a ferramenta exige. Um `flow.test.mjs` verde não prova o AC3: quem registrar o card deve deixá-lo aberto, citando a DEC-049 (R15). Ele só volta num card depois da divisão do `.js` (DEC-023). A antiga tarefa 4 (peça 2) foi retirada; as tarefas 1, 2 e 3 mantêm os números das capturas E99-T1 a E99-T3, e a tarefa do README, antes 5, passa a ser a 4. A tarefa 2 fica, sem consumidor no `.js`. O `references/operator.md` não muda por este card quanto à medida antecipada.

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

Correções antes do merge (DEC-049), nesta mesma tarefa, com teste primeiro em `merge.test.mjs`:

- o reuso só roda sem `install` configurado: com `install`, `E1:merge-reuse` não é lançado e `E1:merge-gates1*` aparece (teste novo); os cenários de reuso acima usam config sem `install`;
- `reusedMeasure`, a função nova do `.js`, usa `pluginRoot` para montar o caminho do `pre-merge.mjs`.

Orçamento: o crescimento do card no `.js`, já com essas correções, fica em até 1.140 (arquivo em até 286.184), compactando só as linhas novas, sem mudar comportamento nem afrouxar a R3. Se não couber, retornar BLOCKED com a medida. O prep do E86 e a linha do reuso sem nonce ficam como estão (DEC-049).

Commit: `feat(roadmap-release): postMerge reusa a medida do branch em árvore igual (E99)`.

### Tarefa 4: README do plugin e gates do card

Era a tarefa 5; foi renumerada porque a ferramenta exige 1..N. É isenta de teste primeiro, então o pre-merge não pede par vermelho e verde de E99-T4.

Em `plugins/productivity-tools/README.md`, em inglês como o resto do arquivo, duas linhas (AC4):

- um item imediatamente antes de `- **Open gaps**:` (`README.md:85`): o reuso pós-merge do `roadmap-release` exige que nenhum gate dependa de `docs/plans/<slug>-<E>/reviews.md` nem de `run.json`, porque esses dois arquivos não são medidos de novo (DEC-047) (R12);
- um item no fim da lista Open gaps, no formato dos outros: no agy, `roadmap-release-agy.py` ainda mede os gates depois de todo merge, porque não chama `pre-merge.mjs reuse --record-dir`, e sua medida da base não consulta o `run-record baseline` antes de medir (E99); essa metade do par não foi portada (DEC-004).

Antes da publicação (DEC-049), a condição do reuso sai da seção agy do README e passa a dizer que nenhum gate pode depender de `reviews.md` e `run.json` do card, do histórico git, de arquivos ignorados ou de estado fora da árvore; isso substitui o lugar e o alcance do primeiro item acima. A lacuna agy continua na lista Open gaps e não pode afirmar que o `.js` consulta o `run-record baseline` na medida antecipada, porque a peça 2 saiu (R12).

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
    "roadmap-release.js: base de 285.044 caracteres LF; teto do card de 1.140, arquivo em no máximo 286.184 (DEC-049); trava de 286.500 sem nova subida.",
    "AC3 fica aberto pela DEC-049: a peça 2 está fora do card; a cobertura e a linha de evidência do AC3 são formais e um teste verde não o fecha.",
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
      "covers": ["C5", "AC3"],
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
      "title": "README do plugin e gates do card",
      "deps": [3],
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
      "question": "A peça 1 passou do teto da DEC-048: o que fica no card?",
      "decision": "Pela DEC-049: a peça 1 fica inteira com teto de 1.140, a peça 2 e a tarefa dela saem, e antes do merge o reuso só roda sem install configurado (com teste) e reusedMeasure usa pluginRoot.",
      "basis": "DEC-049: a peça 1 mediu 1.133 LF (286.177) e a projeção com a peça 2 é 286.507, acima da trava.",
      "alternative": "Compactar a peça 1 tirando conferências, descartar o card ou subir a trava, alternativas recusadas na DEC-049.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R12",
      "question": "Onde fica no README a condição do reuso, se não há seção própria do roadmap-release?",
      "decision": "Antes da publicação a condição do reuso sai da seção agy do README, com o alcance da DEC-049; a lacuna agy fica na lista Open gaps e não afirma que o .js consulta o run-record baseline na medida antecipada.",
      "basis": "DEC-049 para a condição; para a lacuna, derivado da saída da peça 2.",
      "alternative": "Manter o item antes de Open gaps, na seção Antigravity.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R15",
      "question": "Como o plano registra o AC3, que não é entregue neste card?",
      "decision": "Cobertura formal na tarefa 2 e linha de evidência com o tipo e o comando da marca da spec, porque o plan-tool recusa AC3 sem tarefa (acceptance-uncovered) e linha blocked (evidence-kind-differs); o AC3 fica aberto pela DEC-049 e a evidência dele não é entregue neste card.",
      "basis": "DEC-049: a peça 2 sai com o AC3 aberto. O flow.test.mjs verde não prova o critério, e por isso a prosa e as constraints o dizem.",
      "alternative": "Linha blocked sem tarefa, recusada pela ferramenta, ou mudar a marca na spec, fora desta emenda.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
