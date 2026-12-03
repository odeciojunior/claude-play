# Spec E74 -- Modo Agent e árvore de desenvolvimento com as checagens do Workflow

## Intenção

Fazer o modo Agent (DEC-009, DEC-029) recuperar as checagens do Workflow antes de cada merge, com um script de pré-merge. Ele escolhe os gates pelo diff (DEC-030) e reusa a medida do branch quando a árvore do merge é igual à validada (DEC-031). Também documenta a execução pela árvore de desenvolvimento e a fila de integração. Tudo fica fora do `roadmap-release.js` (DEC-015, DEC-005), sem porte agy (DEC-004).

## Escopo

- Dentro: `plugins/productivity-tools/scripts/pre-merge.mjs` e o teste dele; o arquivo de gates do roadmap; um parágrafo na `SKILL.md` e uma seção na `operator.md` do roadmap-release; asserção nova em `docs.test.mjs`.
- Fora: mudar o `roadmap-release.js` (o reuso dentro do executor é do E99); fila em código; medir G7, G8 e G9 (E98); rodar gates (o orquestrador roda).
- Não fazer: copiar a lógica de `capture.mjs`, `review-package.mjs`, `test-extract.mjs` ou do programa de test-integrity; o pré-merge chama esses scripts ou lê o texto deles. Também não tocar arquivo `*agy*` nem rodar a suíte inteira enquanto houver outra em curso.

## Desenho

O orquestrador do modo Agent chama o pré-merge e roda os gates em segundo plano (pedido do dono neste card). Os gates rodam um de cada vez, nunca em paralelo (DEC-031). O script tem três subcomandos. Todos imprimem uma linha JSON `{tool:"pre-merge",command,...}` e saem com 0 (ok), 1 (falta algo, com a lista em `missing`) ou 2 (uso errado). Git roda por `execFileSync`, sem shell.

1. `gates --repo <wt> --base <alvo> --card <E> --gates <arquivo>` imprime `{tree, nonce, changed, gates:[{name,cmd,why}]}`. `tree` é `git rev-parse HEAD^{tree}`, e `nonce` vale `<E>:<tree>`. Os arquivos vêm de `git diff --name-only <alvo>...HEAD`, mais `git diff --name-only HEAD` se houver mudança não commitada. Para cada gate o orquestrador roda `node capture.mjs run --nonce <nonce> --task <E>-gate-<name> --tests --brief --bash "<cmd>"`, em segundo plano.
2. `check --repo <wt> --base <alvo> --card <E> --gates <arquivo> --spec <spec.md> --plan <plan.md> --release-js <roadmap-release.js>`: confere as quatro peças e falha se faltar qualquer uma.
3. `reuse --repo <repo> --merge <sha> --validated <sha>` imprime `{reuse, mergeTree, validatedTree}`. Sai com 0 se as árvores são iguais (reusa) e com 1 se não são (medir).

**Critério 1 (pré-merge falha se faltar uma checagem).** O `check` faz quatro conferências:
- Par test-first: lê as tarefas por `node plan-tool.mjs emit <plan>`. Para cada tarefa com `testFirst: true`, roda `node capture.mjs pairs --nonce <E>:pairs --task <E>-T<n> --prefix <E>:` e exige `pair: true`.
- Pacote de revisão: roda `node review-package.mjs <wt> <alvo> HEAD <git-dir>/pt-evidence/review/<E>-premerge.diff` e exige `ok`. Com mudança não commitada de um passo `noCommit`, grava também `git diff HEAD` em `pt-evidence/review/<E>-worktree.diff` e devolve os dois caminhos.
- Test-integrity: lê do `--release-js` o literal `TEST_INTEGRITY_DEFAULT = String.raw\`...\`` e o grava num `.cjs` temporário. Roda com `<alvo>` como argumento, no worktree, e apaga o arquivo. Teste apagado ou `removedAsserts > 0` falha, salvo se os `removedTests` da spec ou do plano forem confirmados por `node test-extract.mjs removed`. Essa chamada recebe a saída e o sha256 gravados pelo gate de testes.
- Gates: para cada gate de `gates`, roda `node capture.mjs line --nonce <E>:<tree atual> --task <E>-gate-<name>`. Exige `exit` 0, o mesmo nonce (a árvore atual, então um gate rodado antes do sync não vale) e o mesmo `cmdDigest` do comando.

O teste em `scripts/pre-merge.test.mjs` monta um repositório temporário com evidência sintética e cobre a falta de cada peça.

**Critério 2 (árvore de desenvolvimento).** `plugins/productivity-tools/skills/roadmap-release/SKILL.md` ganha um parágrafo curto, em inglês como o resto do arquivo. Ele diz como rodar pela árvore de desenvolvimento com `claude --plugin-dir <repo>/plugins/productivity-tools`, que carrega a cópia do checkout no lugar da do cache. `workflow/docs.test.mjs` passa a exigir `--plugin-dir` na SKILL.

**Critério 3 (fila de integração).** `references/operator.md` ganha a seção `## Agent mode and the integration queue`. Ela diz que as entregas prontas entram numa fila e que só a cabeça da fila integra. Cada entrega sincroniza uma vez, com o alvo atual, antes do seu merge. Depois do sync vêm `pre-merge gates`, os gates, `pre-merge check` e o merge; então a próxima entrega. Também diz que o `reuse` decide a medida depois do merge. Quem revisa é o delegado opus (verify human).

**Critério 4 (gate pelo diff).** O `--gates` aponta para `docs/plans/roadmap-pos-2-8-0/pre-merge-gates.json`, uma lista `[{name, cmd, paths?, replaces?}]`. `paths` é uma lista de regex sobre o caminho do repositório. Gate sem `paths` roda sempre; com `paths`, roda quando algum arquivo do diff casa. Quando um gate escolhido tem `replaces`, o gate nomeado ali sai da lista. O arquivo traz G2, G4 e G6 sempre, G5 com `^plugins/productivity-tools/lib/` e G7 sempre. O G8 traz `replaces: "G7"` e os caminhos da linha do G8: `productivity-tools/{lib,scripts,agents}`, `skills/{roadmap-release,plan-coordinator}/{workflow,scripts}`, `roadmap-tracker/scripts` e qualquer arquivo com `agy` no nome. O G9 traz `^tools/measure/`. Os comandos são os da tabela de gates da estratégia. O teste cobre G7 sozinho, a troca para G8, G9 somado e um arquivo renomeado para dentro da lista.

**Critério 5 (reuso pela árvore).** O `reuse` compara os objetos de árvore com `git rev-parse <sha>^{tree}`, não o diff (risco do E99). Um merge-fix muda a árvore e por isso manda medir. A linha impressa traz as duas árvores e é o registro que o orquestrador cita no `log.md`. O teste cobre um `merge --no-ff` de branch que já contém o alvo (reusa) e um merge com conteúdo novo (mede).

## Fica para o plano

- A forma exata da saída de `plan-tool.mjs emit` e o nome das tarefas no `capture.mjs`. O plano confere e fixa os dois em um teste.
- Se a `SKILL.md` e a `operator.md` cabem nos tetos dos testes de orçamento de prosa (`prose-budget.test.mjs`).
- Este card toca `scripts/` e por isso usa o G8, mais G2 e G6 (definição de pronto). Os testes do card rodam só os arquivos dele, enquanto outra suíte roda na máquina.

```json data
{
  "schema": "spec/1",
  "id": "E74",
  "title": "Modo Agent e árvore de desenvolvimento com as checagens do Workflow",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dado um worktree com um entregável pronto pelo modo Agent, quando o pré-merge roda, então falha se faltar o par vermelho e verde de uma tarefa test-first, o pacote de revisão, a medida de test-integrity ou um gate verde {verify: test; evidence: node --test plugins/productivity-tools/scripts/pre-merge.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dada a SKILL do roadmap-release, quando lida, então diz como rodar pela árvore de desenvolvimento com --plugin-dir {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs}"
    },
    {
      "id": "AC3",
      "text": "Dada a referência do operador, quando lida, então descreve a fila de integração e diz que cada entrega sincroniza uma vez, antes do seu merge {verify: human; evidence: delegado (opus) revisa plugins/productivity-tools/skills/roadmap-release/references/operator.md e cita no log.md do roadmap}"
    },
    {
      "id": "AC4",
      "text": "Dado o diff de um card, quando o pré-merge escolhe os gates, então usa o G8 no lugar do G7 se tocar a lista agy e soma o G9 se tocar tools/measure {verify: test; evidence: node --test plugins/productivity-tools/scripts/pre-merge.test.mjs}"
    },
    {
      "id": "AC5",
      "text": "Dado um merge cuja árvore é igual à validada, quando o pós-merge pede a medida, então reusa a do branch e registra as duas árvores, e com árvore diferente manda medir {verify: test; evidence: node --test plugins/productivity-tools/scripts/pre-merge.test.mjs}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Onde mora o pré-merge e como se divide?",
      "decision": "Um script, plugins/productivity-tools/scripts/pre-merge.mjs, com os subcomandos gates, check e reuse.",
      "basis": "Os critérios 1, 4 e 5 apontam para o mesmo pre-merge.test.mjs; um arquivo ao lado de capture.mjs e review-package.mjs chama os dois pelo caminho relativo.",
      "alternative": "Três scripts separados, um por subcomando.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "De onde vêm os gates e a regra de escolha pelo diff?",
      "decision": "De um JSON passado por --gates ([{name, cmd, paths?, replaces?}]); o do roadmap fica em docs/plans/roadmap-pos-2-8-0/pre-merge-gates.json.",
      "basis": "A lista do G8 é deste repositório; gravá-la no script do plugin prenderia outros projetos a ela, e ler a tabela em markdown da estratégia é frágil.",
      "alternative": "Lista de caminhos fixa no pre-merge.mjs.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Como medir a test-integrity sem copiar o programa do roadmap-release.js?",
      "decision": "Ler em tempo de execução o literal TEST_INTEGRITY_DEFAULT do arquivo passado por --release-js, gravar num .cjs temporário e rodar.",
      "basis": "A DEC-015 deixa o .js fora do card, e o risco do card pede não divergir das checagens do Workflow; o literal é a fonte única.",
      "alternative": "Mover o programa para lib/ e embuti-lo no .js, o que muda o .js e gasta a folga da DEC-005.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Como garantir que o gate verde é da árvore depois do sync?",
      "decision": "O nonce do capture.mjs é <E>:<árvore de HEAD>; o check só aceita a linha com o nonce da árvore atual e o cmdDigest do comando.",
      "basis": "O risco do card é o gate rodar em base velha; o nonce já entra no objeto assinado do capture.mjs, então não há lógica nova de assinatura.",
      "alternative": "Comparar a data da linha gravada com a do commit de sync.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Como o pré-merge sabe quais tarefas são test-first?",
      "decision": "Lê o plano por plan-tool.mjs emit e confere as tarefas com testFirst true; a evidência de cada uma fica na task <E>-T<n> do capture.mjs, com nonce de prefixo <E>:.",
      "basis": "O plano é a fonte que o Workflow já usa; uma lista passada à mão pelo orquestrador poderia esquecer uma tarefa.",
      "alternative": "Argumento --test-first com os números das tarefas.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "A fila de integração é código ou procedimento?",
      "decision": "Procedimento documentado na operator.md, sem código de fila.",
      "basis": "A DEC-031 manda um card por vez e o critério 3 é de leitura; a sequência sync, gates, check e merge já está nos subcomandos.",
      "alternative": "Arquivo de trava e script de fila no modo Agent.",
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
      "input": "Diff vazio contra o alvo.",
      "expected": "O gates devolve só os gates sem paths (G2, G4, G6, G7)."
    },
    {
      "id": "C2",
      "input": "Arquivo renomeado de fora para dentro da lista do G8.",
      "expected": "O caminho novo conta, e o G8 substitui o G7."
    },
    {
      "id": "C3",
      "input": "Linha de gate gravada antes do sync, com outra árvore.",
      "expected": "O check falha com o gate em missing."
    },
    {
      "id": "C4",
      "input": "O literal TEST_INTEGRITY_DEFAULT não é achado no --release-js.",
      "expected": "O check sai com 1 e diz que a test-integrity não foi medida; não inventa números."
    },
    {
      "id": "C5",
      "input": "Plano sem tarefa test-first.",
      "expected": "A checagem de pares passa sem rodar o capture.mjs pairs."
    }
  ]
}
```
