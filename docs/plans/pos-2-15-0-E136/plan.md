# Plano E136 -- Documentação do roadmap-release orienta a leitura, mostra o workflow-status e confere a chave de coautoria

**Roadmap:** docs/plans/roadmap-pos-2-15-0/

Spec: [spec.md](spec.md). Branch `feat/E136`, worktree `/home/odecio/projects/claude-play-wt/E136`; toda tarefa roda nesse worktree, antes do merge. Nenhuma tarefa usa navegador, servidor, trava ou efeito externo, e nenhuma edita `docs/plans/roadmap-pos-2-15-0/` nem `coordinator.js` (DEC-007). Nenhuma roda `run-batch.mjs`, `run-baseline.mjs`, `run-trigger.mjs`, `sonda-*.mjs` nem `claude -p` (BLQ-1). Os commits das tarefas começam com `E136 T<n>:`; quem commita é o chamador. Nenhum teste é removido.

Peças 1 e 2 são independentes (tarefas 1 e 2). A peça 3 é uma só tarefa (tarefa 3): a pesquisa vem antes e decide se o código muda; nos dois desfechos a tarefa deixa um commit, porque grava sempre `coautoria.md` (R9).

## Tarefas

### Tarefa 1: Frase de leitura por seção no SKILL.md e teste pos-2.15.0 T2.5

Arquivos: `plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs` (teste) e `plugins/productivity-tools/skills/roadmap-release/SKILL.md` (frase). Travas: nenhuma. Navegador: não.

1. Escrever em `docs.test.mjs`, depois dos ajudantes (`workflow/docs.test.mjs:15-34`), o teste `pos-2.15.0 T2.5: SKILL.md reads operator.md one section at a time and quotes only real headings`, usando `skillMd` e `operatorMd` já lidos (`:18-19`):
   - (a) `assert.match(skillMd, /one section at a time/)` e `assert.match(skillMd, /never whole/)`.
   - (b) o conjunto de títulos é o texto de cada linha do `operatorMd` que casa `/^#{2,3} (.+)$/`; para cada linha do `skillMd` que contém `operator.md`, tirar antes os trechos de código entre crases (`/`[^`]*`/g`) e então, para cada trecho `/"([^"]+)"/g` que sobrar, `assert.ok(titulos.has(trecho), \`SKILL.md quotes "${trecho}", which is no heading of operator.md\`)` (C4: a falha nomeia o trecho).
   Tirar o código entre crases é necessário porque `SKILL.md:48` tem `` `node "<dir>/scripts/verify-run.mjs" explain` ``, que não é título (R5).
2. Rodar `node --test --test-name-pattern 'pos-2.15.0 T2.5' plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs` e ver falhar na parte (a).
3. Acrescentar ao fim da linha 11 do `SKILL.md` (`SKILL.md:11`, que termina em `Agent mode follows "Agent mode and the integration queue" in operator.md.`), depois de um espaço, exatamente este texto (R6; 162 bytes ASCII):

   `Read operator.md one section at a time (Grep its ``## `` heading, then Read with offset and limit), never whole: for example "Resuming a run" or "Diagnosing a stop".`

   Os dois exemplos são títulos reais (`references/operator.md:91` e `:101`). Não ler o `operator.md` inteiro: os títulos já estão em `references/operator.md:5,18,48,59,81,91,101,130,138,147,158,162,179,206,216,220`.
4. Ver o teste passar, medir com `wc -c` (no máximo 18799) e rodar o arquivo inteiro de `docs.test.mjs` e o `flow.test.mjs`, que lê o `SKILL.md` em vários testes (`workflow/flow.test.mjs:1647`, `:2783`, `:4162`), e o lint do plugin.
5. Commit `E136 T1: SKILL.md manda ler o operator.md por seção (pos-2.15.0 T2.5)`.

### Tarefa 2: Seção Run status no README do plugin

Arquivo: `plugins/productivity-tools/README.md`. Travas: nenhuma. Navegador: não.

1. Inserir entre o fim da tabela "Output Directories" (`README.md:58-71`) e `## Prerequisites` (`:73`), com uma linha em branco antes e depois, exatamente:

   ```
   ## Run status

   `scripts/workflow-status.mjs` is read-only telemetry: it summarizes a run's `progress.json`, `run.json` and `journal.jsonl` into one JSON snapshot (`--json`) or a short text line, and writes nothing.
   Usage: `node scripts/workflow-status.mjs [--progress <progress.json>] [--run <run.json>] [--journal <journal.jsonl>] [--json]`
   ```

   Base: `scripts/workflow-status.mjs:2-3` (só leitura) e `:164` (uso). O texto não cita agy, antigravity nem run_workflow (teste E103, `scripts/independence.test.mjs:304-319`); o arquivo segue UTF-8 sem BOM e com LF (`scripts/encoding.test.mjs`).
2. Rodar a conferência do AC3 e o lint do plugin.
3. Commit `E136 T2: README do plugin apresenta o workflow-status.mjs`.

### Tarefa 3: Pesquisa de includeCoAuthoredBy e, só se vale, leitura no preflight

Arquivos: `docs/plans/pos-2-15-0-E136/coautoria.md` (novo, sempre); só se vale, `plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs` (teste) e `plugins/productivity-tools/skills/roadmap-release/scripts/preflight.mjs`. Travas: nenhuma. Navegador: não; a página é lida como texto (Keenable `fetch_page_content`, ou WebFetch). Ler uma página pública não muda nada fora da branch (R7).

A tarefa deixa um commit nos dois desfechos (R9). A marca de isenção de test-first no bloco de dados existe porque o ramo `não vale` não tem teste; no ramo `vale`, o teste continua vindo antes do código (passos 5 e 6).

1. Ler `https://code.claude.com/docs/en/settings`, tabela de chaves de `settings.json`, e conferir se `includeCoAuthoredBy` ainda aparece como chave aceita (mesmo obsoleta em favor de `attribution`) e qual das duas prevalece.
2. Gravar em `coautoria.md`: a frase exata `includeCoAuthoredBy vale` ou `includeCoAuthoredBy não vale` numa linha própria, a URL, a data da consulta (AAAA-MM-DD) e o trecho citado da página, entre aspas, sem paráfrase; e, se vale, a precedência que a página dá entre `attribution` e `includeCoAuthoredBy`.
3. Página fora do ar, sem a chave, ou sem confirmação: gravar `includeCoAuthoredBy não vale`, a URL, a data e o motivo (C3); os passos 5 a 8 não rodam. Isso é a evidência aceitável quando o passo não pode ser exercido neste ambiente.
4. Se a página disser que `includeCoAuthoredBy` prevalece sobre `attribution` (contra R1 da spec), gravar o fato em `coautoria.md` e seguir R1 mesmo assim; o relatório aponta a divergência ao dono.

Se `coautoria.md` contém `includeCoAuthoredBy não vale`: não mudar `preflight.mjs` nem `preflight.test.mjs`, rodar os checks (o do T3.8 passa pelo ramo `não vale`) e ir ao passo 9; o AC5 não se aplica.

Se contém `includeCoAuthoredBy vale`:

5. Escrever em `preflight.test.mjs`, depois dos testes E88 (`scripts/preflight.test.mjs:291-326`), um ajudante no modelo de `trailerRun` (`:280-290`) que grava objetos de configuração inteiros (`{ user, project, local }`, cada um um objeto ou `undefined`) em `settings.json` do diretório de configuração, `.claude/settings.json` e `.claude/settings.local.json`, e o teste `pos-2.15.0 T3.8: includeCoAuthoredBy false disables the trailer only without attribution.commit`, que confere:
   - `{ user: { includeCoAuthoredBy: false } }`: `trailerDisabled === true` e `trailer === null`;
   - `{ user: { includeCoAuthoredBy: true } }`: `trailerDisabled === false`;
   - `{ project: { attribution: { commit: 'P: p' } }, local: { includeCoAuthoredBy: false } }`: `trailerDisabled === false` e `trailer === 'P: p'` (C1);
   - `{ user: { includeCoAuthoredBy: 'false' } }`: `trailerDisabled === false` (C2).
6. Ver o teste falhar.
7. Mudar só `trailerDisabledOf` (`scripts/preflight.mjs:898-901`), assinatura `trailerDisabledOf(settings) -> boolean` igual: com algum `attribution.commit` texto, o resultado atual sem mudança; sem nenhum, `true` se o último `includeCoAuthoredBy` booleano da lista (ordem de `preflight.mjs:1048`: usuário, projeto, local) for `false`; valor não booleano ignorado. Atualizar o comentário de `:887-889` só no que fala de `trailerDisabledOf`. `commitTrailerOf` (`:890-896`) e `roadmap-release.js` não mudam (R1).
8. Ver o teste passar e o arquivo inteiro passar (testes E88 de `:291-326`).
9. Commit único. Ramo `vale`: `coautoria.md`, `preflight.mjs` e `preflight.test.mjs`, mensagem `E136 T3: preflight lê includeCoAuthoredBy (pos-2.15.0 T3.8)`; no relatório, avisar que a escolha entre 2.15.2 e 2.16.0 fica com o dono antes da candidata (H2). Ramo `não vale`: só `coautoria.md`, mensagem `E136 T3: resultado da pesquisa de includeCoAuthoredBy`.

## Referência de teste de cada evidência

| Critério | testRef |
|---|---|
| AC1 | `plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs`, teste `pos-2.15.0 T2.5` |
| AC2 | `wc -c` de `plugins/productivity-tools/skills/roadmap-release/SKILL.md` |
| AC3 | `plugins/productivity-tools/scripts/independence.test.mjs` e `plugins/productivity-tools/scripts/encoding.test.mjs` |
| AC4 | `docs/plans/roadmap-pos-2-15-0/log.md` (linha de H1, no alvo) e `docs/plans/pos-2-15-0-E136/coautoria.md` |
| AC5 | `plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs`, teste `pos-2.15.0 T3.8`; ramo `não vale` em `coautoria.md` |

## Critérios fora da branch

- AC4: o comando do `{verify}` procura a linha em `docs/plans/roadmap-pos-2-15-0/log.md`, que a branch não edita; só passa depois de H1 (registro no alvo pela CLI do roadmap-tracker). Na branch, a linha extra de evidência confere o mesmo resultado em `coautoria.md` (R8).
- AC5: com `vale`, o `{verify}` passa na branch pelo teste T3.8; com `não vale`, só depois de H1. A linha extra confere o ramo `não vale` em `coautoria.md` (R8).

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E136",
  "title": "Documentação do roadmap-release orienta a leitura, mostra o workflow-status e confere a chave de coautoria",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-15-0/",
  "constraints": [
    "Não editar a pasta docs/plans/roadmap-pos-2-15-0/ na branch.",
    "Não editar coordinator.js (DEC-007).",
    "Não rodar run-batch.mjs, run-baseline.mjs, run-trigger.mjs, sonda-*.mjs nem claude -p (BLQ-1).",
    "Não dividir nem reescrever o operator.md (DEC-005); ler só os títulos.",
    "Não subir a versão do plugin (E140).",
    "Não mudar commitTrailerOf nem roadmap-release.js.",
    "SKILL.md do roadmap-release com no máximo 18799 bytes."
  ],
  "tasks": [
    {
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": [
        "AC1",
        "AC2",
        "C4"
      ],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "n": 1,
      "title": "Frase de leitura por seção no SKILL.md e teste pos-2.15.0 T2.5",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/SKILL.md"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs"
        ]
      },
      "score": {
        "ambiguity": 0,
        "reasoning": 1,
        "blast": 0,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node --test --test-name-pattern 'pos-2.15.0 T2.5' plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "test \"$(wc -c < plugins/productivity-tools/skills/roadmap-release/SKILL.md)\" -le 18799",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools",
          "expect": "exit 0"
        }
      ]
    },
    {
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": [
        "AC3"
      ],
      "testFirst": {
        "exempt": "conformidade: só documentação; a conferência do AC3 (grep e testes de independência e codificação) é a verificação determinística"
      },
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "n": 2,
      "title": "Seção Run status no README do plugin",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/README.md"
        ],
        "test": [
          "plugins/productivity-tools/scripts/independence.test.mjs",
          "plugins/productivity-tools/scripts/encoding.test.mjs"
        ]
      },
      "score": {
        "ambiguity": 0,
        "reasoning": 0,
        "blast": 0,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "grep -q workflow-status.mjs plugins/productivity-tools/README.md",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/scripts/independence.test.mjs plugins/productivity-tools/scripts/encoding.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools",
          "expect": "exit 0"
        }
      ]
    },
    {
      "writes": [],
      "produces": [
        "docs/plans/pos-2-15-0-E136/coautoria.md com 'includeCoAuthoredBy vale' ou 'includeCoAuthoredBy não vale'",
        "só se vale: trailerDisabledOf(settings) -> boolean (lê includeCoAuthoredBy só sem attribution.commit)"
      ],
      "consumes": [],
      "covers": [
        "AC4",
        "AC5",
        "C1",
        "C2",
        "C3"
      ],
      "testFirst": {
        "exempt": "verificação: a pesquisa decide se há código, e o ramo não vale não tem teste; no ramo vale, escrever o teste pos-2.15.0 T3.8 e vê-lo falhar antes de mudar o preflight.mjs"
      },
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "n": 3,
      "title": "Pesquisa de includeCoAuthoredBy e, só se vale, leitura no preflight",
      "deps": [],
      "files": {
        "create": [
          "docs/plans/pos-2-15-0-E136/coautoria.md"
        ],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/scripts/preflight.mjs"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs"
        ]
      },
      "score": {
        "ambiguity": 1,
        "reasoning": 1,
        "blast": 1,
        "verifiability": 1
      },
      "checks": [
        {
          "cmd": "grep -Eq 'includeCoAuthoredBy (vale|não vale)' docs/plans/pos-2-15-0-E136/coautoria.md",
          "expect": "exit 0"
        },
        {
          "cmd": "grep -q 'https://code.claude.com/docs/en/settings' docs/plans/pos-2-15-0-E136/coautoria.md",
          "expect": "exit 0"
        },
        {
          "cmd": "grep -q 'includeCoAuthoredBy não vale' docs/plans/pos-2-15-0-E136/coautoria.md || (grep -q 'pos-2.15.0 T3.8' plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs && node --test --test-name-pattern 'pos-2.15.0 T3.8' plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs)",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs",
          "expect": "exit 0"
        }
      ]
    }
  ],
  "evidence": [
    {
      "ac": "AC1",
      "kind": "test",
      "command": "grep -q 'pos-2.15.0 T2.5' plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs && node --test --test-name-pattern 'pos-2.15.0 T2.5' plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "test",
      "command": "test \"$(wc -c < plugins/productivity-tools/skills/roadmap-release/SKILL.md)\" -le 18799",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC3",
      "kind": "test",
      "command": "grep -q workflow-status.mjs plugins/productivity-tools/README.md && node --test plugins/productivity-tools/scripts/independence.test.mjs plugins/productivity-tools/scripts/encoding.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC4",
      "kind": "test",
      "command": "grep -Eq 'includeCoAuthoredBy (vale|não vale)' docs/plans/roadmap-pos-2-15-0/log.md",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC4",
      "kind": "test",
      "command": "grep -Eq 'includeCoAuthoredBy (vale|não vale)' docs/plans/pos-2-15-0-E136/coautoria.md",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC5",
      "kind": "test",
      "command": "grep -q 'includeCoAuthoredBy não vale' docs/plans/roadmap-pos-2-15-0/log.md || (grep -q 'pos-2.15.0 T3.8' plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs && node --test --test-name-pattern 'pos-2.15.0 T3.8' plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs)",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC5",
      "kind": "test",
      "command": "grep -q 'includeCoAuthoredBy não vale' docs/plans/pos-2-15-0-E136/coautoria.md || (grep -q 'pos-2.15.0 T3.8' plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs && node --test --test-name-pattern 'pos-2.15.0 T3.8' plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs)",
      "external": false,
      "externalDedupe": null,
      "blq": null
    }
  ],
  "rulings": [
    {
      "id": "R5",
      "question": "Como o teste pos-2.15.0 T2.5 trata aspas duplas dentro de código entre crases nas linhas do SKILL.md que citam o operator.md?",
      "decision": "Tira os trechos entre crases antes de extrair os trechos entre aspas duplas; só o que sobra precisa ser título ## ou ### do operator.md.",
      "basis": "SKILL.md:48 cita o operator.md e tem `node \"<dir>/scripts/verify-run.mjs\" explain` entre crases, que não é título; sem tirar o código o teste falharia sem defeito.",
      "alternative": "Conferir todo trecho entre aspas e reescrever a linha 48 do SKILL.md.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "Qual é o texto exato da frase do SKILL.md e o regex do teste?",
      "decision": "Frase no fim de SKILL.md:11: Read operator.md one section at a time (Grep its `## ` heading, then Read with offset and limit), never whole: for example \"Resuming a run\" or \"Diagnosing a stop\". O teste procura /one section at a time/ e /never whole/.",
      "basis": "Cabe em cerca de 162 bytes, abaixo dos 300 do AC2; os dois exemplos são títulos reais (operator.md:91 e :101).",
      "alternative": "Uma linha nova na seção Rules do SKILL.md.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R7",
      "question": "Ler a página oficial de configurações do Claude Code é efeito externo?",
      "decision": "Não: a tarefa 3 só lê uma página pública e grava o resultado na branch; external false, sem navegador.",
      "basis": "Não muda, envia nem lê produção ou dado compartilhado; a spec não declara efeito externo (externalEffects vazio).",
      "alternative": "Marcar a tarefa 3 como externa e pedir autorização ao dono.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R8",
      "question": "Como provar AC4 e AC5 na branch, se o comando do verify procura no log.md do roadmap, que só muda no alvo depois de H1?",
      "decision": "Manter a linha com o comando do verify de cada um e acrescentar uma linha que confere o mesmo resultado em docs/plans/pos-2-15-0-E136/coautoria.md; a linha do verify só passa depois de H1 (no caso não vale do AC5).",
      "basis": "A regra da entrega manda manter o comando do verify e proíbe a branch de editar a pasta do roadmap (R2 da spec).",
      "alternative": "Marcar AC4 como human e deixar só o registro de H1.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R9",
      "question": "Como a peça 3 se comporta se a pesquisa disser não vale, sem deixar uma tarefa que ora faz commit, ora não?",
      "decision": "Pesquisa e código formam a tarefa 3, que sempre grava e commita coautoria.md; preflight.mjs e preflight.test.mjs só mudam se o resultado for vale. A tarefa é isenta de test-first no bloco de dados, mas no ramo vale o teste vem antes do código.",
      "basis": "R3 da spec: o código só roda se o resultado for vale. noCommit é fixo por tarefa, e uma tarefa separada de código não faria commit no ramo não vale; testFirst true exigiria uma execução vermelha que esse ramo não tem.",
      "alternative": "Manter duas tarefas e fazer a de código commitar um teste marcado skip no ramo não vale, ou tirá-la do plano e replanejar depois da pesquisa.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": [
    {
      "id": "H1",
      "kind": "acceptance",
      "what": "Depois do merge, registrar no log.md de docs/plans/roadmap-pos-2-15-0/, no alvo release/pos-2.15.0, a linha do resultado da pesquisa pela CLI do roadmap-tracker (roadmap.mjs log --deliverable E136 --what 'includeCoAuthoredBy <vale|não vale>: <URL>'), copiando o resultado de docs/plans/pos-2-15-0-E136/coautoria.md.",
      "why": "O AC4 procura a linha no log.md da pasta do roadmap, que a branch não pode editar; nenhuma tarefa do plano roda no alvo.",
      "blocking": false,
      "workaround": "O resultado e a fonte já ficam em docs/plans/pos-2-15-0-E136/coautoria.md."
    },
    {
      "id": "H2",
      "kind": "decision",
      "what": "Se a leitura de includeCoAuthoredBy entrar, escolher o número da candidata entre 2.15.2 e 2.16.0.",
      "why": "A leitura é comportamento novo, ainda que compatível.",
      "blocking": false,
      "workaround": "A entrega não toca versão; a escolha só pesa na candidata E140."
    }
  ]
}
```
