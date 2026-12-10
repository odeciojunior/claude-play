# Plano E160 -- init --restart não sobrescreve o estado de outro plano

Spec: `spec.md` nesta pasta. A entrega é pequena e cabe em uma tarefa: testes, o ramo `init` de `progress.mjs` e o acréscimo na referência do estado. Todo o trabalho acontece em `/home/odecio/projects/claude-play-wt/E160`; os caminhos abaixo são relativos a essa raiz. Antes de editar, ler `.claude/rules/productivity-tools.md` (limites de tamanho e testes que fixam texto).

## Tarefas

### Tarefa 1: Recusar state-other-plan no init

Arquivos (prefixo `plugins/productivity-tools/skills/plan-coordinator/`):

- `scripts/progress.test.mjs`
- `scripts/progress.mjs` (só o ramo `init`, que começa em `progress.mjs:539`)
- `references/state.md`

Passo 1, testes primeiro. Acrescentar ao lado de `progress.test.mjs:774` dois testes, com `withSandbox` (`progress.test.mjs:725`), `cli` (`progress.test.mjs:712`) e `readJson` (`progress.test.mjs:722`). Não editar o teste de `progress.test.mjs:774` nem qualquer outro existente.

1. `E160: init --restart refuses to replace the state of another plan` (AC1, C1, C3): `init` do plano do sandbox; copiar `plan.md` para um segundo nome na mesma pasta; guardar os bytes de `progress.json`, `briefs/T1.md` e `briefs/digests.json`; `init <segundo> --restart --json` sai 1 com `code` `state-other-plan` e a mensagem contém o caminho relativo do primeiro plano e o do segundo; `init <segundo> --json`, sem `--restart`, também sai 1 com `state-other-plan`; depois das duas chamadas os três arquivos continuam iguais byte a byte.
2. `E160: init --restart of the same plan still rebuilds the state` (AC1, C2): `init`; `apply <estado> approve-map`; `init` sem `--restart` com `--json` sai 1 com `state-exists` e a mensagem contém o caminho relativo do plano; `init --restart` sai 0 e `run.status` volta a `map-ready` (como em `progress.test.mjs:786-789`). No mesmo teste, gravar texto que não é JSON em `progress.json` e conferir que `init --restart` sai 0 (R1).

O caminho relativo esperado é o que o estado grava em `plan.path` (ler com `readJson(sb.state).plan.path` depois do primeiro `init`); o do segundo plano tem a mesma pasta e o outro nome.

Rodar `node --test --test-name-pattern 'E160' plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs` e ver os dois testes falharem.

Passo 2, implementação. Trocar a checagem de uma linha em `progress.mjs:572`, mantendo-a no mesmo ponto, antes de qualquer escrita (`progress.mjs:594-597`):

- Se `stateFile` existe, ler com `readState` (`progress.mjs:37`) dentro de `try`; o dono é `state.plan?.path` só quando for string. Falha de leitura (`state-unreadable`, `state-schema`) deixa o dono desconhecido (R1).
- Dono conhecido e diferente de `rel(planAbs)` (`progress.mjs:559`): `refuse('state-other-plan', ...)` (`progress.mjs:533`), com ou sem `--restart` (R2, R3). A mensagem, em pt-BR, nomeia o arquivo de estado, o plano dono e o plano pedido e diz que cada plano precisa de pasta própria.
- Caso contrário, sem `--restart`: `state-exists` como hoje, acrescentando o plano dono ao texto quando conhecido.
- Caso contrário (com `--restart`, mesmo plano ou dono desconhecido): o fluxo atual segue sem mudança.

Não mudar `readState` nem `writeState`, não criar helper em `lib/`, não tocar nos outros comandos (o E162 os muda em paralelo).

Passo 3, referência. Em `references/state.md:79`, inserir `state-other-plan` logo depois de `state-exists`, sem reescrever o resto da lista (DEC-010: só acréscimo). Antes de "A refusal changes nothing" (`references/state.md:81`), acrescentar um parágrafo de uma frase, em inglês: `init` refuses `state-other-plan` when `progress.json` records another `plan.path`, even with `--restart`; each plan needs its own folder.

Passo 4, verificação. Rodar os comandos de `checks` da tarefa; todos saem 0.

Passo 5, commit: `fix(plan-coordinator): init refuses to replace the state of another plan (E160)`, só com os três arquivos acima.

## Restrições

As do bloco de dados valem para a tarefa inteira.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E160",
  "title": "init --restart não sobrescreve o estado de outro plano",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-16-0/",
  "constraints": [
    "Trabalhar só em /home/odecio/projects/claude-play-wt/E160.",
    "A branch de entrega não edita a pasta do roadmap nem o arquivo de estratégia.",
    "Test-first: os testes novos falham antes da mudança e passam depois.",
    "coordinator.js e plugins/productivity-tools/lib/ não mudam.",
    "Em progress.mjs só o ramo init muda; em progress.test.mjs e references/state.md as edições só acrescentam (DEC-010).",
    "Não mudar versões de plugin nem rodar embed.mjs para regravar arquivos.",
    "O repositório é público: nenhum dado pessoal ou segredo em arquivos ou commits.",
    "Mensagens de commit no formato type(scope): description."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "Recusar state-other-plan no init",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/plan-coordinator/scripts/progress.mjs",
          "plugins/productivity-tools/skills/plan-coordinator/references/state.md"
        ],
        "test": [
          "plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "progress.mjs init -> recusa state-other-plan (exit 1) quando progress.json registra outro plan.path"
      ],
      "consumes": [],
      "covers": [
        "AC1",
        "AC2",
        "C1",
        "C2",
        "C3"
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
          "cmd": "grep -c 'E160' plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs && node --test --test-name-pattern 'E160' plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "grep -c 'state-other-plan' plugins/productivity-tools/skills/plan-coordinator/references/state.md",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test \"plugins/productivity-tools/**/*.test.mjs\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools",
          "expect": "exit 0"
        },
        {
          "cmd": "git diff --quiet \"$(git merge-base HEAD release/pos-2.16.0)\" -- plugins/productivity-tools/lib plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js",
          "expect": "exit 0"
        }
      ]
    }
  ],
  "evidence": [
    {
      "ac": "AC1",
      "kind": "test",
      "command": "grep -c 'E160' plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs && node --test --test-name-pattern 'E160' plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "test",
      "command": "grep -c 'state-other-plan' plugins/productivity-tools/skills/plan-coordinator/references/state.md",
      "external": false,
      "externalDedupe": null,
      "blq": null
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Em quantas tarefas dividir a entrega?",
      "decision": "Uma tarefa só, com testes, código e a linha da referência.",
      "basis": "A spec deixa a divisão para o plano, o tamanho é P e a nota do dono prefere uma tarefa.",
      "alternative": "Uma tarefa para progress.mjs e testes e outra para state.md.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Onde conferir o caso C2 (estado ilegível com --restart), já que a spec pede dois testes novos?",
      "decision": "Como asserção dentro do teste do mesmo plano, sem criar um terceiro teste.",
      "basis": "A spec fixa dois testes com E160 no nome, e C2 é o mesmo caminho de reconstrução com --restart (R1 da spec).",
      "alternative": "Um terceiro teste só para o estado ilegível.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
