# Plano E156 -- O commit de um passo nunca registra o SHA de um commit que não tem os arquivos dele

Spec: `docs/plans/pos-2-15-2-E156/spec.md`. Duas tarefas: a primeira muda o script e os testes juntos (o comportamento novo quebra os stubs do entregável 12, então não podem ficar em commits separados), a segunda acrescenta a linha na referência e roda os portões. Todos os comandos rodam na raiz do repositório.

## Tarefas

### Tarefa 1: Recusar caminho declarado sem rastro no commit do passo

Arquivos: `plugins/productivity-tools/skills/plan-coordinator/scripts/commit-step.mjs` e `plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs`.

Antes de editar, rodar `node --test plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs` e anotar o `duration_ms` do resumo; repetir no fim e informar os dois tempos no relatório da tarefa.

1. Testes que falham primeiro, em `flow.test.mjs`, depois dos testes do E72 (`flow.test.mjs:954-959`). Auxiliares: `commitStep`, `put`, `commitAll`, `headSha`, `countCommits` (`flow.test.mjs:889-897`); para o lote, `runBatch`, `batchStep`, `batchLoad`, `PASS_T1`, `commitEvents` (`flow.test.mjs:962-976`; um teste colocado antes da linha 961 usaria essas constantes antes da declaração no texto, então o teste do lote vai depois delas); para o fluxo, `makeSim` (`flow.test.mjs:168`). Nomes exatos:
   - `E156: a declared path that was never committed is an error, not HEAD`: declara `out/result_<YYYYMMDD>.txt`, grava só `out/result_20261210.txt` sem rastrear; espera exit 1, `ok` false, `stage` `files`, erro citando o caminho declarado e `init --restart`, erro com no máximo 400 caracteres, nenhum commit novo (C3). O caminho com `<` e `>` é só declarado, nunca escrito, então roda também no Windows.
   - `E156: a declared file that is ignored is an error`: `.gitignore` com o nome, arquivo no disco; mesmas asserções de stage, caminho e contagem de commits (C2).
   - `E156: clean tracked files give the last commit that touched them`: commit à mão do arquivo, depois commit de um arquivo alheio; `{ ok: true, sha: <do primeiro>, subject: null, committed: false }`, diferente de `HEAD` (C4).
   - `E156: a file deleted by an earlier commit is not an error`: commit, `git rm`, commit, depois commit de um arquivo alheio; `ok` true, `subject` null, `committed` false, SHA do commit que apagou, diferente de `HEAD` (C1).
   - `E156: the batch stops at the step whose path was never committed`: lote de três passos, o segundo com caminho sem rastro; `commits` só com o passo 1, `failed.n` 2 e `failed.stage` `files`, passo 3 não commitado, `commitEvents` igual a `[1]` (C5).
   - `E156: the run stops at the step whose declared file was never written, naming the path`: fluxo com `makeSim`, o stub do T1 devolve `DONE` sem escrever (os outros passos seguem o stub padrão); `status` `error`, erro casando `the commit of step T1 failed at stage files` e o caminho, nenhum `sha` gravado no estado para o T1.
2. Rodar `node --test --test-name-pattern 'E156' plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs` e ver falhar. Os seis devem falhar porque hoje o script devolve `HEAD` (`commit-step.mjs:117`).
3. Implementar em `run()` (`commit-step.mjs:103-118`), só no ramo final da linha 117 (R1 e R2 da spec):
   - para cada caminho de `files`, na ordem: `ls-files -- <caminho>` via `onFiles` (`commit-step.mjs:105`; `--literal-pathspecs` é opção global do git e já entra por `LITERAL`, linha 101); só se vier vazio, `log -1 --format=%H -- <caminho>`, também via `onFiles`; vazio nos dois lança erro com `stage: 'files'`;
   - com todos conhecidos, o SHA devolvido vem de uma única `log -1 --format=%H -- <files...>` via `onFiles`, no lugar de `rev-parse HEAD`; `subject: null` e `committed: false` não mudam;
   - texto do erro (R1 deste plano), com `<path>` = os primeiros 120 caracteres do primeiro caminho sem rastro: `declared path never committed: <path>. Not tracked and not in history: the file has another name, is ignored or was not written. Create or commit it at that path and relaunch; if the name has a placeholder, fix the plan and run init --restart.`
4. Atualizar o comentário de uso: a linha 4 deixa de dizer que o sha é `HEAD` quando `subject` é null (passa a ser o último commit que tocou os arquivos) e a linha 5 lista `files` entre os stages. O ramo de commit próprio (linhas 112-115), o lote (`runBatch`) e o `--dirty` não mudam; a forma da saída de sucesso não muda.
5. Ajustar os quatro stubs do entregável 12 (`flow.test.mjs:613`, `:635`, `:651`, `:660`) para escreverem os arquivos do passo lidos do estado antes de devolver a mesma resposta de hoje, no modelo do stub de `E83 AC3` (`flow.test.mjs:1266-1268`). O auxiliar compartilhado, se houver, fica junto de `longSummary` (`flow.test.mjs:608`) e usa `mkdirSync` e `writeFileSync`, sem depender de `put`, declarado mais abaixo. Nomes e asserções desses testes não mudam; nenhum teste é removido (R4 da spec).
6. Rodar os checks da tarefa. Os dois testes `E72 AC2` (`flow.test.mjs:910` e `:1101`) e os do E127 com `src/nope.mjs` (linhas 1030 e 1048) continuam verdes sem mudança. Se outro teste do arquivo parar em `stage: files` por um stub que não escreve, aplicar o mesmo ajuste do item 5, sem mudar asserções.
7. Commit: `fix(plan-coordinator): commit do passo recusa caminho declarado nunca commitado (E156)`.

### Tarefa 2: Documentar o erro de stage files e rodar os portões

Arquivo: `plugins/productivity-tools/skills/plan-coordinator/references/delegation-protocol.md`.

1. No item `error` de "Relay each stop" (`references/delegation-protocol.md:21`), acrescentar uma frase em inglês: um erro "failed at stage files" nomeia um caminho declarado que nunca foi commitado; a pessoa cria ou commita o arquivo nesse caminho e relança, ou, se o nome tem marcador, corrige o plano e roda `init --restart`. Não acrescentar a expressão "Step lifecycle" nem link para referência que não existe (`scripts/progress.test.mjs:1276-1288`).
2. Rodar os checks da tarefa: os testes de prosa do coordenador, os portões G2, G4 e G6, e a suíte inteira G1 (alguns minutos; nunca ao mesmo tempo que a suíte no Windows, por causa da porta 48731). O G9 já roda na tarefa 1.
3. Commit: `docs(plan-coordinator): explica o erro de stage files no protocolo de delegação (E156)`.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E156",
  "title": "O commit de um passo nunca registra o SHA de um commit que não tem os arquivos dele",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-15-2/",
  "constraints": [
    "Trabalhar só dentro da worktree da entrega E156; caminhos relativos à raiz do repositório (o repositório é público).",
    "Nenhuma tarefa edita a pasta docs/plans/roadmap-pos-2-15-2/.",
    "plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js e plugins/productivity-tools/lib/ não mudam; nenhum teto de tamanho sobe.",
    "Não mudar a forma da saída de sucesso do commit-step ({ok, sha, subject, committed}), não criar commit vazio, não tratar como erro arquivo apagado por commit anterior.",
    "Não subir versão; não rodar a suíte inteira em paralelo com o Windows (porta 48731).",
    "Não há release.config.json neste roadmap; o portão de testes é o G1: node --test \"plugins/**/*.test.mjs\" \".claude/hooks/*.test.mjs\" \"tools/**/*.test.mjs\"."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "Recusar caminho declarado sem rastro no commit do passo",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/plan-coordinator/scripts/commit-step.mjs"
        ],
        "test": [
          "plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "commit-step.mjs: {ok:false, stage:'files', error} para caminho declarado sem rastro; sem commit do passo e com arquivos limpos, sha = último commit que os tocou"
      ],
      "consumes": [],
      "covers": [
        "AC1",
        "AC2",
        "AC3",
        "C1",
        "C2",
        "C3",
        "C4",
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
          "cmd": "grep -c 'E156' plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs && node --test --test-name-pattern 'E156' plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "grep -c '[E]72 AC2' plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs && node --test --test-name-pattern '[E]72|[E]127' plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node -e \"const o=require('child_process').execFileSync('git',['diff','--name-only','productivity-tools--v2.15.2','--','plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js','plugins/productivity-tools/lib/progress-state.mjs']).toString();console.log(o?o:'coordinator.js e progress-state.mjs sem mudanca');process.exit(o?1:0)\"",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 2,
      "title": "Documentar o erro de stage files e rodar os portões",
      "deps": [
        1
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/plan-coordinator/references/delegation-protocol.md"
        ],
        "test": []
      },
      "writes": [],
      "produces": [],
      "consumes": [
        {
          "task": 1,
          "sig": "commit-step.mjs: {ok:false, stage:'files', error} para caminho declarado sem rastro; sem commit do passo e com arquivos limpos, sha = último commit que os tocou"
        }
      ],
      "covers": [],
      "testFirst": {
        "exempt": "só documentação"
      },
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": {
        "ambiguity": 0,
        "reasoning": 0,
        "blast": 0,
        "verifiability": 1
      },
      "checks": [
        {
          "cmd": "grep -c 'failed at stage files' plugins/productivity-tools/skills/plan-coordinator/references/delegation-protocol.md",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools",
          "expect": "exit 0"
        },
        {
          "cmd": "claude plugin validate .",
          "expect": "exit 0"
        },
        {
          "cmd": "claude plugin validate plugins/productivity-tools",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test \"plugins/**/*.test.mjs\" \".claude/hooks/*.test.mjs\" \"tools/**/*.test.mjs\"",
          "expect": "exit 0"
        }
      ]
    }
  ],
  "evidence": [
    {
      "ac": "AC1",
      "kind": "test",
      "command": "grep -c 'E156' plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs && node --test --test-name-pattern 'E156' plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "test",
      "command": "grep -c '[E]72 AC2' plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs && node --test --test-name-pattern '[E]72|[E]127' plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC3",
      "kind": "test",
      "command": "node -e \"const o=require('child_process').execFileSync('git',['diff','--name-only','productivity-tools--v2.15.2','--','plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js','plugins/productivity-tools/lib/progress-state.mjs']).toString();console.log(o?o:'coordinator.js e progress-state.mjs sem mudanca');process.exit(o?1:0)\"",
      "external": false,
      "externalDedupe": null,
      "blq": null
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Qual é o texto exato do erro de stage files?",
      "decision": "declared path never committed: <path>. Not tracked and not in history: the file has another name, is ignored or was not written. Create or commit it at that path and relaunch; if the name has a placeholder, fix the plan and run init --restart. Com <path> cortado nos primeiros 120 caracteres.",
      "basis": "R3 da spec: inglês como as outras mensagens do script, caminho limitado a 120 caracteres e total dentro de 400 (commit-step.mjs:18 e :120).",
      "alternative": "Uma mensagem curta só com o caminho, deixando a saída para a referência.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Como dividir o trabalho em tarefas?",
      "decision": "Duas: script, testes novos e stubs do entregável 12 num só commit; linha da referência e portões G2, G4, G6 e G1 na segunda. O G9 roda na primeira.",
      "basis": "O comportamento novo quebra os stubs do entregável 12, então separar script e stubs deixaria um commit vermelho; o pedido do dono limita a duas tarefas.",
      "alternative": "Uma tarefa única com os três arquivos.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "A medição do tempo do arquivo de testes vira tarefa própria?",
      "decision": "Não: a tarefa 1 anota o duration_ms antes e depois e informa os dois no relatório, sem critério de aprovação.",
      "basis": "A spec deixa a medição para o plano e nenhum critério de aceite depende dela.",
      "alternative": "Tarefa de medição separada.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
