# Plano E74 -- Modo Agent e árvore de desenvolvimento com as checagens do Workflow

Duas tarefas: o script de pré-merge com o teste e o arquivo de gates, e depois a documentação. Todos os caminhos são relativos à raiz do repositório. Durante as tarefas só rodam testes de um arquivo; os gates do card (G8, G2 e G6) são do orquestrador, antes do merge e sem outra suíte em curso.

## Tarefas

### Tarefa 1: Script de pré-merge com gates, check e reuse

Arquivos: `plugins/productivity-tools/scripts/pre-merge.mjs`, `plugins/productivity-tools/scripts/pre-merge.test.mjs` e `docs/plans/pos-2-8-0-pre-merge-gates.json`. O arquivo de gates fica ao lado da estratégia, fora da pasta do roadmap (R6), e esse é o caminho que o orquestrador passa em `--gates`.

Contrato comum: cada subcomando imprime uma linha JSON `{tool:"pre-merge",command,...}` e sai com 0 (ok), 1 (falta algo, lista em `missing`) ou 2 (uso errado: argumento ausente ou desconhecido, ref que não resolve, JSON de gates ilegível, `--card` ou nome de gate fora de `^[A-Za-z0-9._-]+$`). Git roda por `execFileSync`, sem shell; os scripts vizinhos rodam como processos filhos de `process.execPath`, localizados ao lado do `pre-merge.mjs`. O digest do comando vem de `commandDigest({ bash: cmd })` de `../lib/plan-digest.mjs`.

`gates --repo <wt> --base <alvo> --card <E> --gates <arquivo>`

- Saída `{tree, nonce, changed, gates:[{name,cmd,why}]}`; `tree` é `HEAD^{tree}` e `nonce` é `<E>:<tree>`.
- `changed`: união de `git diff --name-only <alvo>...HEAD` e `git diff --name-only HEAD`, sem repetição; usar `-z`.
- Escolha: gate sem `paths` entra sempre; com `paths` (regex sobre o caminho com `/`), entra se algum arquivo casa; o nome citado em `replaces` de um gate escolhido sai da lista.

`pos-2-8-0-pre-merge-gates.json`: lista `[{name, cmd, paths?, replaces?}]` com os comandos literais da tabela de gates da estratégia (`docs/plans/2026-11-30-roadmap-pos-2-8-0.md`).

- G2, G4, G6 e G7 sem `paths`.
- G5 com `^plugins/productivity-tools/lib/`.
- G8 com `replaces: "G7"` e `paths` para `plugins/productivity-tools/{lib,scripts,agents}/`, `plugins/productivity-tools/skills/{roadmap-release,plan-coordinator}/{workflow,scripts}/`, `plugins/productivity-tools/skills/roadmap-tracker/scripts/` e qualquer nome de arquivo com `agy`.
- G9 com `^tools/measure/`.

`check --repo <wt> --base <alvo> --card <E> --gates <arquivo> --spec <spec.md> --plan <plan.md> --release-js <roadmap-release.js>`

Roda as quatro conferências mesmo depois da primeira falha e junta tudo em `missing`.

1. Par test-first: `node plan-tool.mjs emit <plan> --spec <spec>`; ler `plan.tasks[].n`, `.testFirst`, `.noCommit` e `plan.removedTests` (ausente quando vazia). Para cada tarefa com `testFirst === true`, `capture.mjs pairs --nonce <E>:pairs --task <E>-T<n> --prefix <E>: --cwd <wt>` e exigir `pair: true`. Sem tarefa test-first, o `pairs` não roda. Falha do `emit` entra em `missing`.
2. Pacote de revisão: `review-package.mjs <wt> <alvo> HEAD <git-dir>/pt-evidence/review/<E>-premerge.diff`, com `git-dir` de `rev-parse --absolute-git-dir`; exigir `ok`. Se `git diff HEAD` não for vazio, gravar também `<E>-worktree.diff` na mesma pasta e devolver os dois caminhos.
3. Gates: para cada gate escolhido, `capture.mjs line --nonce <E>:<tree atual> --task <E>-gate-<name> --cwd <wt>`; exigir linha sem `error`, `exit` 0, o mesmo nonce e o `cmdDigest` do comando.
4. Test-integrity: extrair do `--release-js` o literal entre as crases de ``const TEST_INTEGRITY_DEFAULT = String.raw`...` `` (normalizar CRLF), gravar num `.cjs` numa pasta temporária nova, rodar com `<alvo>` como argumento e `cwd` no worktree, e apagar em `finally`. Literal ausente, programa com erro ou saída ilegível: `missing` diz que a test-integrity não foi medida, sem números. Se `deletedTests` não for vazio ou `removedAsserts > 0`, só passa quando: há `removedTests` na spec ou no plano; todo arquivo de `deletedTests` tem ao menos uma entrada; e, para cada gate de testes (linha gravada do passo 3 com `extract.format` diferente de `unknown`), `test-extract.mjs removed --nonce <n> --spec <spec> --plan <plan> --base <alvo> --cwd <wt> --output <path da linha> --sha <sha256 da linha> --gate <name>` (com `--single-tests-gate` se houver um só) responde sem `error`, com `unverified` vazio e `unverifiedCut` 0, e a soma de `verified` é maior que zero. Sem gate de testes gravado, falha.

`reuse --repo <repo> --merge <sha> --validated <sha>`: compara `git rev-parse <sha>^{tree}` dos dois e imprime `{reuse, mergeTree, validatedTree}`; 0 se iguais, 1 se diferentes.

Teste (escrever primeiro, ver falhar, implementar, ver passar): repositório temporário em `os.tmpdir()`, evidência sintética gravada pelo próprio `capture.mjs run` com comandos baratos, `NODE_TEST_CONTEXT` fora do ambiente dos filhos, spec e plano montados a partir de `scripts/fixtures/spec-tool/spec.md` e `scripts/fixtures/plan-tool/plan.md`. Casos:

- `check` verde com tudo presente; e uma falha para cada peça: par ausente, pacote de revisão (alvo que não é ancestral), test-integrity (asserção removida e arquivo de teste apagado sem declaração) e gate ausente ou vermelho.
- Remoção declarada em `removedTests` e confirmada passa.
- Linha de gate de outra árvore falha (C3) e linha com outro comando falha; literal ausente no `--release-js` (C4); plano sem tarefa test-first (C5).
- Um caso lê o literal do `roadmap-release.js` real, e um fixa os campos usados da saída do `emit` e o nome `<E>-T<n>`.
- `gates` com o `pos-2-8-0-pre-merge-gates.json` real: diff vazio (C1), G7 sozinho, troca para G8, G9 somado, arquivo renomeado para dentro da lista (C2) e mudança não commitada.
- `reuse`: `merge --no-ff` de branch que já contém o alvo (reusa) e merge com conteúdo novo (mede); uso errado sai com 2.

Commit: `feat(productivity-tools): pré-merge do modo Agent com gate pelo diff e reuso por árvore (E74)`.

### Tarefa 2: Documentar a árvore de desenvolvimento e a fila de integração

Primeiro acrescentar em `plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs` a exigência de `--plugin-dir` na `SKILL.md`, e ver falhar.

`SKILL.md` do roadmap-release: parágrafo curto, em inglês, dizendo como rodar pela árvore de desenvolvimento com `claude --plugin-dir <repo>/plugins/productivity-tools`, que carrega a cópia do checkout no lugar da do cache.

`references/operator.md`: seção `## Agent mode and the integration queue`, em inglês, e a entrada dela em `## Contents`. Conteúdo:

- As entregas prontas entram numa fila e só a cabeça integra. Cada entrega sincroniza uma vez, com o alvo atual, antes do seu merge.
- Ordem: sync, `pre-merge gates`, gates, `pre-merge check`, merge; então a próxima entrega.
- Gates em segundo plano, um de cada vez, nunca em paralelo: `node capture.mjs run --nonce <nonce> --task <E>-gate-<name> --tests --brief --bash '<cmd>'`.
- A evidência vermelha e verde de cada tarefa test-first fica na task `<E>-T<n>` do `capture.mjs`, com nonce de prefixo `<E>:` e o mesmo comando nas duas execuções.
- Depois do merge, `pre-merge reuse` decide a medida: árvores iguais reusam a do branch, árvores diferentes mandam medir; a linha impressa vai para o `log.md` do roadmap.

Ver o `docs.test.mjs` passar. A revisão da `operator.md` pelo delegado (opus) é a evidência do AC3 e é registrada pelo orquestrador no `log.md`.

Commit: `docs(productivity-tools): árvore de desenvolvimento e fila de integração do modo Agent (E74)`.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E74",
  "title": "Modo Agent e árvore de desenvolvimento com as checagens do Workflow",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-8-0/",
  "constraints": [
    "Não mudar roadmap-release.js (DEC-015, DEC-005) nem tocar arquivo com agy no nome (DEC-004).",
    "Não copiar a lógica de capture.mjs, review-package.mjs, test-extract.mjs ou do programa de test-integrity: chamar os scripts ou ler o literal.",
    "Nas tarefas, rodar só testes de um arquivo; nunca a suíte inteira enquanto houver outra em curso. G8, G2 e G6 são do orquestrador antes do merge.",
    "Repositório público: nenhum caminho de perfil de usuário nos arquivos.",
    "Não editar a pasta do roadmap; registros no log.md são do orquestrador."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "Script de pré-merge com gates, check e reuse",
      "deps": [],
      "files": {
        "create": [
          "plugins/productivity-tools/scripts/pre-merge.mjs",
          "docs/plans/pos-2-8-0-pre-merge-gates.json"
        ],
        "modify": [],
        "test": [
          "plugins/productivity-tools/scripts/pre-merge.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "pre-merge.mjs gates --repo <wt> --base <alvo> --card <E> --gates <arquivo> -> {tree, nonce, changed, gates}",
        "pre-merge.mjs check --repo <wt> --base <alvo> --card <E> --gates <arquivo> --spec <spec.md> --plan <plan.md> --release-js <js> -> exit 0|1|2, missing",
        "pre-merge.mjs reuse --repo <repo> --merge <sha> --validated <sha> -> {reuse, mergeTree, validatedTree}"
      ],
      "consumes": [],
      "covers": [
        "AC1",
        "AC4",
        "AC5",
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
        "ambiguity": 1,
        "reasoning": 2,
        "blast": 1,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node --test plugins/productivity-tools/scripts/pre-merge.test.mjs",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 2,
      "title": "Documentar a árvore de desenvolvimento e a fila de integração",
      "deps": [
        1
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/SKILL.md",
          "plugins/productivity-tools/skills/roadmap-release/references/operator.md"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs"
        ]
      },
      "writes": [],
      "produces": [],
      "consumes": [
        {
          "task": 1,
          "sig": "pre-merge.mjs reuse --repo <repo> --merge <sha> --validated <sha> -> {reuse, mergeTree, validatedTree}"
        }
      ],
      "covers": [
        "AC2",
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
        "blast": 0,
        "verifiability": 0
      },
      "checks": [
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
      "command": "node --test plugins/productivity-tools/scripts/pre-merge.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC3",
      "kind": "human",
      "command": null,
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC4",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/scripts/pre-merge.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC5",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/scripts/pre-merge.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Como o trabalho se divide em tarefas?",
      "decision": "Duas tarefas: o script inteiro com teste e arquivo de gates, e a documentação.",
      "basis": "O dono pediu plano enxuto; os três subcomandos são um arquivo e um teste só.",
      "alternative": "Uma tarefa por subcomando.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Quando os removedTests declarados liberam um teste apagado ou asserção removida?",
      "decision": "Quando todo arquivo apagado tem entrada declarada, todo gate de testes responde ao test-extract removed sem unverified nem error e a soma de verified é maior que zero.",
      "basis": "A spec pede confirmação pelo test-extract removed; o programa de integridade só dá o total de asserções, então não há casamento por asserção.",
      "alternative": "Usar o modo --merge do test-extract, que exige um commit de merge que ainda não existe antes do merge.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Como o check reconhece um gate de testes no arquivo de gates, que não tem campo de tipo?",
      "decision": "Pela linha gravada: extract.format diferente de unknown.",
      "basis": "O orquestrador roda todo gate com --tests, e o extrato do capture.mjs já diz se houve resumo de runner; o formato do arquivo da spec fica igual.",
      "alternative": "Campo kind no pre-merge-gates.json.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Quando gravar o diff do worktree no pacote de revisão?",
      "decision": "Sempre que git diff HEAD não for vazio.",
      "basis": "Cobre o passo noCommit da spec e não esconde do revisor outra mudança não commitada.",
      "alternative": "Gravar só quando o plano tem tarefa noCommit.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "O teste da escolha de gates usa o arquivo real do roadmap ou uma cópia?",
      "decision": "O arquivo real docs/plans/pos-2-8-0-pre-merge-gates.json.",
      "basis": "As regras do G8 e do G9 moram nesse arquivo; uma cópia no teste não provaria o AC4.",
      "alternative": "Lista sintética dentro do teste.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "Onde fica o arquivo de gates, se uma tarefa não pode escrever na pasta do roadmap?",
      "decision": "Em docs/plans/pos-2-8-0-pre-merge-gates.json, ao lado da estratégia, no lugar do caminho dentro de docs/plans/roadmap-pos-2-8-0/ citado na spec.",
      "basis": "O check do plan/1 recusa tarefa que escreve na pasta do roadmap (roadmap-edit), e o teste do AC4 precisa do arquivo versionado junto com o script; o formato e a regra de escolha da spec não mudam.",
      "alternative": "O orquestrador criar o arquivo na pasta do roadmap numa etapa de registro e o teste usar uma lista sintética.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
