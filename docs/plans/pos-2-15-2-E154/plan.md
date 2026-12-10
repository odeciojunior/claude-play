# Plano E154 -- A descoberta de merges ignora merges de antes do roadmap

Spec: `spec.md` (nesta pasta). Duas tarefas, em sequência, nos mesmos dois arquivos: `plugins/productivity-tools/skills/roadmap-release/scripts/preflight.mjs` (abaixo, `preflight.mjs`) e `plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs` (abaixo, `preflight.test.mjs`). As linhas citadas são as da base `git merge-base release/pos-2.15.2 HEAD`.

## Desvio da spec: sem `--follow`

O comando fixado no Desenho da spec (`git log --first-parent --follow --diff-filter=A ... -- <rel>/roadmap.config.json`) não serve: `--follow` também segue cópias, e os `roadmap.config.json` são quase iguais entre roadmaps. Neste repositório, em `release/pos-2.15.2`, ele devolve para `docs/plans/roadmap-pos-2-15-2/roadmap.config.json` o commit `c04d18ff` (criação do roadmap pós-2.2.0, de 2026-11-15); sem `--follow` devolve `3a9d9b73` (abertura do roadmap pós-2.15.2, de 2026-12-07). Com `--follow`, o AC1 falharia no caso real. O plano segue só renomeações de verdade (a origem deixa de existir), o que mantém o C3 (ruling R1 deste plano, que substitui o comando citado no R1 da spec; o corte da lista first-parent decidido lá continua).

## Testes existentes que montam a pasta do roadmap

Levantamento feito antes de listar os arquivos; nenhum deles precisa mudar:

- `discRepo` (`preflight.test.mjs:1060-1069`) commita a pasta no primeiro commit; os merges vêm depois (`:1118-1153`).
- E126 (`preflight.test.mjs:3004-3025`) cria uma branch órfã cujo primeiro commit adiciona a pasta; os merges vêm depois.
- `repoWithRoadmap` (`preflight.test.mjs:271-288`) commita a pasta antes de criar `rel`.
- `rmRepo` (`preflight.test.mjs:739-749`) nunca commita a pasta e roda `runPreflight` sem `ref`.
- `workflow/discovery-slices.test.mjs`, `scripts/copy-budget.test.mjs` e `scripts/make-sandbox.test.mjs` rodam a descoberta ou o preflight sem commits `merge: <id> in <alvo>` anteriores à pasta; entram nos checks da Tarefa 2.
- `preflight.test.mjs:708-712` e `workflow/review.test.mjs:901-913` varrem o texto de `preflight.mjs` (sem cópia do parser; uma única menção a `taskReview.single`): o código novo não pode quebrar nenhum dos dois.

## Tarefas

### Tarefa 1: Corte da busca de merges no início do roadmap

Primeiro os testes em `preflight.test.mjs`, perto de `:1137-1153`, usando `git`, `discRepo`, `disc`, `panelEdit`, `commitState` e `headOf` já existentes; ver falhar; implementar; ver passar.

Testes:

1. `E154: a merge subject from before the roadmap folder existed is not this card's merge` (nome fixado; C1): commit inicial sem a pasta, branch `rel`, commit vazio `merge: E1 in rel`, depois o commit que cria a pasta. Esperado em E1: `mergeFound: false`, `onTarget: false`, `onTargetEvidence` contém o SHA do merge antigo e `is older than the roadmap folder and does not count`. Depois um `merge: E1 in rel` novo: `mergeFound: true`, `mergeSha` igual ao do novo.
2. `E154: a roadmap config copied from an older roadmap does not move the start back`: pasta de um roadmap antigo commitada, `merge: E1 in rel`, depois `docs/plans/roadmap-x` criada com os mesmos arquivos (a antiga continua lá). O merge antigo não conta.
3. `E154 side branch: ...` (C2): pasta criada numa branch lateral, `merge: E1 in rel` antigo na linha first-parent de `rel`, depois `git merge --no-ff` da lateral. O antigo não conta; um posterior ao merge da pasta conta.
4. `E154 renamed folder: ...` (C3): pasta criada com outro nome, `merge: E1 in rel`, depois `git mv` para `docs/plans/roadmap-x`. O merge conta.
5. `E154 panel: ...` (C5): merge antes da pasta e célula de E1 `integrated` com o SHA desse merge na coluna de evidência, com `integrationBranch` vazio no `roadmap.config.json` da fixture (`"integrationBranch": ""`). Sem isso, `main` é ancestral de `rel` e o `onTarget` viria do teste da branch de integração (`preflight.mjs:799`), não do teste do `mergeCommit` (`:800`) que a spec nomeia. Esperado: `onTarget: true`, `mergeFound: false` e `onTargetEvidence` dizendo que o SHA do merge é ancestral de `rel`.
6. `E154 shallow: ...` (R3 da spec): clone com `--depth 1` usando `pathToFileURL(root).href` como URL (`pathToFileURL` de `node:url`); `roadmapStartOf` devolve `''`.
7. `E154 git config: ...`: no repositório de teste, `git config log.follow true` e `git config log.showRoot false`; o início não muda. Conferir `roadmapStartOf` em dois casos: pasta adicionada no commit raiz (como em `discRepo`; o resultado é o SHA da raiz, não `''`) e pasta copiada de um roadmap antigo, como no teste 2 (o resultado é o commit que criou a cópia).

Implementação em `preflight.mjs`:

- `export function roadmapStartOf(root, ref, rel)`, junto de `mergeOf` (`:725-737`), só com `gitTry` (`:678-680`). Devolve `''` sem `ref`, quando o `git log` falha ou não dá linha, ou quando `git rev-parse --is-shallow-repository` dá `true`. Senão: `git log --no-follow --root --first-parent --diff-filter=A --format=%H <ref> -- <path>`, com `<path>` = `<rel>/roadmap.config.json`; última linha (a mais antiga) = candidato. `--no-follow` e `--root` anulam `log.follow=true` (que voltaria a seguir cópias) e `log.showRoot=false` (que esconderia a pasta adicionada no commit raiz) da configuração do usuário. Em seguida `git diff-tree -r -z -M --name-status --diff-filter=R <candidato>^1 <candidato>` (sem pathspec e sem `-C`): se há renomeação cujo destino é o caminho procurado, repetir o mesmo `git log`, com as mesmas opções, com `<ref>` = `<candidato>^1` e `<path>` = caminho de origem. O laço repete até não achar renomeação (ou o candidato não ter pai), com um limite fixo de iterações (por exemplo 20); o início é o último candidato achado. O comentário da função registra o limite conhecido: apagar uma pasta antiga e criar uma parecida no mesmo commit é lido como renomeação.
- `mergeOf` (`:727`) ganha o parâmetro `since`: com `since` não vazio, a lista `lines` é cortada logo depois da posição de `since` (o commit de início fica, os mais antigos saem), e a busca do assunto e a do `Revert` (`:731-734`) olham só a lista cortada. Assunto presente só na parte cortada: `{ found: false, reverted: false, sha: '', ignored: <sha do merge antigo> }`.
- `discoverRoadmap`: chamar `roadmapStartOf(root, gitRef, rel)` uma vez antes do `map` dos cards (`:784`), passar a cada `mergeOf` (`:789`) e, quando o card não fica `onTarget` e há `merge.ignored`, acrescentar a `why` (`:793-801`) o trecho `; merge commit <sha> is older than the roadmap folder and does not count`.
- Atualizar o comentário de `:725-726`.

Nenhum campo novo no topo dos dados da descoberta; nenhum intervalo `<commit>..<ref>`; nenhuma leitura de data.

Commit: `fix(roadmap-release): descoberta ignora merges de antes da pasta do roadmap (E154)`.

### Tarefa 2: Aviso quando não há commit de início

Primeiro o teste, ver falhar, implementar, ver passar.

Teste `E154 no start: ...` (C4): repositório montado com um commit vazio, a branch `rel` e um commit vazio `merge: E1 in rel`; depois os arquivos da fixture válida (`FIXTURE_VALID`) são escritos em `docs/plans/roadmap-x` sem commit, como `pendingRepo` os escreve (`preflight.test.mjs:795-811`). `repoWithRoadmap` não serve para este caso: commita a pasta e não tem `state.md` nem card E1. Esperado: a descoberta ainda conta o merge (`mergeFound: true`) e `runPreflight` com `ref: 'rel'` traz exatamente um aviso que começa com `merge discovery is not limited to this roadmap`. No mesmo teste ou num segundo `E154 no start: ...`: sem `ref`, com `ref` inexistente, e com a pasta commitada no alvo, o aviso não aparece. O caso com a pasta commitada é o mesmo repositório depois de commitar os arquivos em `rel`. Rodar `runPreflight` com `probe: fakeProbe()` como em `:488` e opções isoladas como `pfOpts` (`:813`); o aviso só é alcançado com `config` válida e sem `errors` (`preflight.mjs:1094`).

Implementação em `runPreflight` (`preflight.mjs:1065`), logo depois da leitura dos textos (`:1112-1117`): quando `ref` foi dado, existe (`refExists`, `:681`) e `roadmapStartOf(root, ref, rel)` dá `''`, com `rel` calculado como em `:753`, entra em `warnings` o texto abaixo, com `<ref>` e `<rel>` substituídos pelos valores e `<id>` mantido literal:

`merge discovery is not limited to this roadmap: no first-parent commit of <ref> adds <rel>/roadmap.config.json (folder not committed there, or shallow clone), so a merge: <id> in <ref> of an older roadmap with the same id counts`

Antes de commitar, rodar o arquivo de teste inteiro (inclui as fatias da descoberta em `preflight.test.mjs:1349-1381` e os casos E126) e os demais checks da tarefa. Conferir que `coordinator.js`, `release-specplan.js`, `roadmap-release.js` e a pasta `docs/plans/roadmap-pos-2-15-2/` não mudaram em relação a `git merge-base release/pos-2.15.2 HEAD`.

Commit: `fix(roadmap-release): preflight avisa quando a busca de merges não tem início (E154)`.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E154",
  "title": "A descoberta de merges ignora merges de antes do roadmap",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-15-2/",
  "constraints": [
    "Trabalhar só na worktree da entrega; caminhos relativos à raiz do repositório (o repositório é público).",
    "Nenhuma tarefa edita a pasta docs/plans/roadmap-pos-2-15-2/.",
    "coordinator.js, release-specplan.js e roadmap-release.js não mudam; nenhum teto de tamanho sobe; nenhum texto de prompt do workflow muda.",
    "Comparações com a base usam git merge-base release/pos-2.15.2 HEAD, nunca main.",
    "Não há release.config.json neste roadmap; o gate de testes é o G1: node --test \"plugins/**/*.test.mjs\" \".claude/hooks/*.test.mjs\" \"tools/**/*.test.mjs\".",
    "Não usar a sintaxe de intervalo <commit>..<ref>, não ler a data do commit e não acrescentar campo novo ao topo dos dados da descoberta.",
    "Não usar git log --follow para achar o início do roadmap (ruling R1 do plano)."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "Corte da busca de merges no início do roadmap",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/scripts/preflight.mjs"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "roadmapStartOf(root, ref, rel) -> string (SHA do commit de início, ou '')"
      ],
      "consumes": [],
      "covers": [
        "AC1",
        "C1",
        "C2",
        "C3",
        "C5"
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
          "cmd": "node --test --test-name-pattern 'E154' plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --input-type=module -e \"import { roadmapStartOf } from './plugins/productivity-tools/skills/roadmap-release/scripts/preflight.mjs'; const s = roadmapStartOf('.', 'release/pos-2.15.2', 'docs/plans/roadmap-pos-2-15-2'); console.log(s); process.exit(s.startsWith('3a9d9b73') ? 0 : 1)\"",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 2,
      "title": "Aviso quando não há commit de início",
      "deps": [
        1
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/scripts/preflight.mjs"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs"
        ]
      },
      "writes": [],
      "produces": [],
      "consumes": [
        {
          "task": 1,
          "sig": "roadmapStartOf(root, ref, rel) -> string (SHA do commit de início, ou '')"
        }
      ],
      "covers": [
        "AC2",
        "C4"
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
          "cmd": "grep -c 'E154' plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs && node --test --test-name-pattern 'E154' plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/discovery-slices.test.mjs plugins/productivity-tools/scripts/copy-budget.test.mjs plugins/productivity-tools/skills/roadmap-release/scripts/make-sandbox.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/review.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "git diff --quiet \"$(git merge-base release/pos-2.15.2 HEAD)\" -- plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js docs/plans/roadmap-pos-2-15-2",
          "expect": "exit 0"
        }
      ]
    }
  ],
  "evidence": [
    {
      "ac": "AC1",
      "kind": "test",
      "command": "grep -c 'E154' plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs && node --test --test-name-pattern 'E154' plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Como achar o commit de início sem que a pasta copiada de um roadmap antigo leve o início para trás?",
      "decision": "git log --no-follow --root --first-parent --diff-filter=A, imune a log.follow e log.showRoot do usuário; a renomeação é seguida à parte, com git diff-tree -M (sem detecção de cópia) no commit achado, repetindo a busca com o caminho de origem até não haver renomeação, com limite de iterações.",
      "basis": "Substitui o comando com --follow citado no R1 e no Desenho da spec. Medido neste repositório: com --follow, docs/plans/roadmap-pos-2-15-2/roadmap.config.json resolve para c04d18ff (criação do roadmap pós-2.2.0), porque --follow segue cópias; sem --follow resolve para 3a9d9b73, o commit que abriu o roadmap. Com --follow o AC1 falha no caso real; o seguimento só de renomeações mantém o C3.",
      "alternative": "Usar o comando da spec com --follow, ou descartar o seguimento de renomeações e aceitar que o C3 falhe.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Como dividir o trabalho em tarefas?",
      "decision": "Duas tarefas em sequência: o corte na descoberta (AC1) e o aviso em runPreflight, cada uma com os seus testes antes do código.",
      "basis": "São as duas peças do Desenho da spec, tocam os mesmos dois arquivos e a segunda consome roadmapStartOf da primeira.",
      "alternative": "Uma tarefa única.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
