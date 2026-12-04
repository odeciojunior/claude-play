# Spec E110 -- Suíte completa fora do revisor, com hash de árvore, duração e stdin

## Intenção

Card E110 do roadmap pós-2.10.4 (REQ-003, REQ-008, REQ-009; plano: N03; decisão: DEC-011, que é a D4 do plano). Pausas longas de Bash no revisor reescrevem o cache e custam horas: o `task-reviewer` reexecuta as checagens "de que duvida" e, na prática, roda a suíte completa outra vez. O card faz o `capture.mjs` gravar na linha de captura o hash da árvore de trabalho (`treeHash`) e a duração do comando (`durationMs`); o revisor passa a confiar na captura quando o hash é o da árvore do head que ele mede e o arquivo mostra ao menos um teste executado, e reexecuta só a checagem estreita. O implementador roda o teste direcionado no ciclo vermelho-verde e a suíte completa uma vez. Todo agente que usa Bash ganha a regra de stdin, para nenhum comando ficar preso esperando entrada (cerca de 35 min medidos em dois comandos presos) nem mudar o hash com script gravado na árvore.

## Escopo

Dentro:

- `plugins/productivity-tools/scripts/capture.mjs`: campos `treeHash` e `durationMs` na linha de `run` (impressa e gravada em `<seq>-line.json`).
- `plugins/productivity-tools/scripts/capture.test.mjs`: casos de árvore igual, diferente e ilegível, e de duração.
- `plugins/productivity-tools/agents/task-reviewer.md`: regra de confiança na captura.
- `plugins/productivity-tools/agents/implementer.md`: teste direcionado no vermelho-verde e suíte completa uma vez.
- Regra de stdin nos 7 agentes cujo `tools:` traz `Bash`: `implementer.md`, `task-reviewer.md`, `final-reviewer.md`, `script-runner.md`, `test-integrity.md`, `spec-author.md`, `plan-author.md`.
- `plugins/productivity-tools/scripts/agent-contracts.test.mjs`: contratos novos.

Fora:

- `roadmap-release.js`, `coordinator.js` e toda lib embutida (`lib/plan-digest.mjs`, `lib/routing.mjs`, `lib/external-auth.mjs`, `lib/progress-state.mjs`, e as que o `check-roadmap.mjs` embute): DEC-020 e REQ-003 proíbem mudar antes do E119. O `checkCapture` de `lib/plan-digest.mjs:251-264` assina o objeto inteiro menos o `digest` e não lista chaves, então aceita os campos novos sem mudança; os dois executores ganham a regra já na 2.11.0.
- Confiar em linha de execução anterior de tarefa retomada (mesmo `cmdDigest` e mesma árvore): só entra se o N01 medir que mais da metade das reexecuções vem de retomada, com decisão do delegado (D4, DEC-011).
- Espera em fatias e a primeira pausa da suíte completa no implementador: são do E111 (N22).
- Hook de plugin contra stdin: descartado no plano (N04 incorporado ao N03, sem hook).
- Versão do plugin não sobe neste card (DEC-042 do repositório: só na publicação).

O que não fazer: não mudar o exit nem a forma da linha quando o hash falha; não escrever `pt-evidence` nem `absolute-git-dir` nos revisores (`agent-contracts.test.mjs:58-59`); não mexer na regra de tarefa retomada do revisor, que o `prompts.test.mjs:458-466` fixa; não ler o `capture.mjs` dos workflows de forma nova.

## Desenho

### AC1 -- treeHash e durationMs na linha de captura

O `runCapture` (`capture.mjs:543-593`) roda o comando em `capture.mjs:563` e monta a base da linha em `capture.mjs:572-585`. Uma função nova `treeHashOf(cwd)` calcula o hash da árvore de trabalho como `tools/gate/linux-run.mjs:55-72`: copia o índice real (`git -C <cwd> rev-parse --git-path index`, resolvido contra `cwd`) para uma pasta temporária em `os.tmpdir()`, recua a data da cópia em 1 s, roda `git add -A` e `git write-tree` com `GIT_INDEX_FILE` apontando para a cópia, e apaga a pasta no `finally`. Sem índice real, parte de índice vazio. O `gitOut` de `capture.mjs:336` não passa `env`; a função usa um `spawnSync('git', ...)` próprio com `env` e `cwd`, com `windowsHide: true` como o resto do arquivo. Qualquer falha (git ausente, índice ilegível, repositório sem árvore de trabalho, `status` diferente de 0) devolve `null`, nunca lança.

O hash é calculado antes e depois do `spawnSync` de `capture.mjs:563`: `treeHash` é o valor se os dois forem iguais e não nulos, e `null` se divergirem ou se algum for nulo. A duração `durationMs` é `now()` depois do `spawnSync` menos `now()` antes dele (o `now` injetado em `capture.mjs:543`, que os testes já controlam), inteiro não negativo, sem o tempo dos dois hashes (R1). Os dois campos entram na `base` de `capture.mjs:572-585`, depois de `exit`; o `sign` de `capture.mjs:491` passa a assiná-los, e o `buildLine` de `capture.mjs:503-541` ajusta o `tail` ao limite `SLICE_BYTES` como hoje. O `exit` e o `code` devolvidos continuam sendo os do comando (`capture.mjs:570`, `capture.mjs:588`). O subcomando `line` (`capture.mjs:131-143`) reimprime a linha gravada sem `digest`, `tail` e `tailCut`, então leva os dois campos sem mudança; `pairs` (`capture.mjs:145-166`) não os usa. O comentário de uso no topo (`capture.mjs:2-40`) ganha uma linha que descreve os dois campos.

O `.pt-review/` da raiz tem `.gitignore` com `*` (`capture.mjs:429-431`) e o `pt-evidence` fica dentro do git-dir, então nenhum dos dois muda o hash; um script gravado em outra parte da árvore muda, e é isso que a regra de stdin do AC3 evita.

Testes novos em `capture.test.mjs`, sobre o `makeRepo` de `capture.test.mjs:25-26`: (a) comando que não toca a árvore: `treeHash` igual ao `git write-tree` de um índice temporário com `add -A` calculado pelo teste, e igual também na linha gravada e na reimpressa por `line`; (b) comando que grava um arquivo não ignorado na árvore: `treeHash` `null`; (c) árvore ilegível (índice real corrompido com bytes inválidos): `treeHash` `null`; em (a), (b) e (c), com comando de exit 0 e de exit 3, o `code` e o `exit` da linha são os do comando e o `digest` confere; (d) `durationMs` com `now` injetado que avança um valor conhecido entre as duas chamadas em volta do comando. Os testes existentes que fixam chaves (`capture.test.mjs:966`, `capture.test.mjs:1396`) tratam de saídas de erro e de `prune` e não mudam.

### AC2 -- revisor confia na captura de árvore igual; retomada reexecuta

O `task-reviewer.md` manda reexecutar as checagens de que duvida (`agents/task-reviewer.md:32`) e, em tarefa retomada, todas (`agents/task-reviewer.md:33`). Entra uma regra nova em "Rules for every mode", imediatamente antes da linha 32, para a regra de retomada continuar logo abaixo da regra de trava e efeito externo que ela chama de "the rule above" (`prompts.test.mjs:463`). Texto (inglês, como o resto do agente):

"- Trusted capture: for a check whose output is a capture line, read the signed `<seq>-line.json` beside the file at its `path` (same folder, same `<seq>`); use it only if its `sha256` is the one of the check, and its `nonce` too when the prompt shows it. When its `treeHash` equals `git -C <root> rev-parse <headSha>^{tree}` of the head you measure and the file at `path` shows at least one test executed, trust that run: never re-run it, and re-run only the narrow check (the task's targeted test) if you doubt it. With `treeHash` null or different, no test executed or no readable line, the next rule applies. A resumed task follows its own rule below, which always re-runs."

O caminho chega ao revisor nos dois executores sem mudar o `.js`: `fmtChecks` de `roadmap-release.js:670-674` mostra `path:`, e o `checkOutput` de `coordinator.js:1493-1497` mostra a linha de captura inteira, com `path`. Os dois executores mandam `--brief` sem `--tests` (`roadmap-release.js:657`, `roadmap-release.js:2653`, `coordinator.js:1508`), então a linha não traz `extract`; o "ao menos um teste executado" é lido no arquivo em `path`, no resumo do executor de testes (R2). A comparação é com a árvore do commit medido (R3). As regras de trava e efeito externo de `agents/task-reviewer.md:32` continuam valendo para a checagem estreita. A regra de retomada (`agents/task-reviewer.md:33`) fica intacta: retomada reexecuta (DEC-011).

Contrato em `agent-contracts.test.mjs`: a seção "Rules for every mode" do `task-reviewer.md` contém a regra nova com `treeHash`, `<seq>-line.json`, `rev-parse <headSha>^{tree}`, `at least one test executed`, `re-run only the narrow check` e `which always re-runs`; a regra nova vem antes de `- Re-run the implementer's checks you doubt`; a linha `- Resumed task (the summary says it was resumed from a previous run)` continua presente e depois das duas; o arquivo continua sem `pt-evidence` e sem `absolute-git-dir`.

Implementador (peça 2 do card): em "Implementation mode" de `agents/implementer.md:23-30`, depois da linha 26 (teste primeiro), entra: "- In the red-green cycle run only the targeted test of the task (its test file or test name), red and green with the identical command; run the full suite once, after the last change, through the `CAPTURE:` line when the prompt has one." O contrato em `agent-contracts.test.mjs` procura essa frase na seção "Implementation mode". O teste de `prompts.test.mjs:402` (comando idêntico no vermelho e no verde) continua verde porque a regra mantém o comando idêntico.

### AC3 -- regra de stdin nos agentes que usam Bash

Os agentes com `Bash` em `tools:` são 7: `implementer.md:4`, `task-reviewer.md:4`, `final-reviewer.md:4`, `script-runner.md:4`, `test-integrity.md:4`, `spec-author.md:6`, `plan-author.md:6`. Cada um ganha, na seção de regras que já tem (Rules for every mode, Implementation mode, Fixed rules ou equivalente), a mesma frase literal:

"- Stdin: every Bash command you run yourself reads its input from `/dev/null` (append `< /dev/null`, or wrap a compound command as `{ ...; } < /dev/null`), so nothing waits for input; this does not apply to commands you write into a spec, a plan or a report. A throwaway script or helper file that is not one of the task's files goes in `.pt-review/` at the repository root (create it with a `.gitignore` containing `*` if missing) or outside the working tree, never elsewhere in it, so the tree hash does not change."

A ressalva "throwaway ... not one of the task's files" mantém a regra compatível com "Write only to `output`" do spec-author e com o somente-leitura dos revisores, que já podem gravar em `.pt-review/` (`agents/task-reviewer.md:39`). No `script-runner.md`, a regra convive com "one Bash call in total" (`agent-contracts.test.mjs:200`): o redirecionamento vai na mesma chamada. No `script-runner.md`, o passo 1 passa a dizer "Do not change it, split it, add flags, or run anything else, except the stdin redirect of the rule below"; um comando composto é envolvido como `{ <command>; } < /dev/null`.

Contrato em `agent-contracts.test.mjs`: o teste lê todos os `agents/*.md`, separa os que têm `Bash` na linha `tools:` do frontmatter (R4), confere que são ao menos os 7 acima e que cada um contém a frase literal. A lista `names` de `agent-contracts.test.mjs:9` não muda; o teste novo não usa `3500` nem a palavra proibida (`agent-contracts.test.mjs:207-213`).

### Verificação geral

Além dos três testes de evidência: `independence.test.mjs` (palavra proibida), `prompts.test.mjs` e `review.test.mjs` de `skills/roadmap-release/workflow/` (leem `task-reviewer.md` e `implementer.md`), `flow.test.mjs` do plan-coordinator, `lint-plugin.mjs plugins/productivity-tools` e `embed.mjs --check` nos 4 alvos de `.claude/rules/workflows-and-lib.md` para provar que nada embutido mudou. Pronto: critérios verdes na release branch, com G7 e G2 a G6 verdes.

## Deixado para o plano

- Corte em tarefas (sugestão: capture.mjs e seus testes; revisor e implementador; regra de stdin) e a ordem de teste primeiro de cada uma.
- Os nomes exatos dos testes novos e a forma de corromper o índice no caso ilegível.
- Em qual seção de regras de cada um dos 7 agentes a frase de stdin entra, desde que seja a seção de regras gerais do agente.
- Medida depois de publicar (pausas de Bash acima de 300 s em revisor, meta 0) é do N01, fora deste card.

```json data
{
  "schema": "spec/1",
  "id": "E110",
  "title": "Suíte completa fora do revisor, com hash de árvore, duração e stdin",
  "mode": "interactive",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dada uma árvore igual, diferente ou ilegível, quando a captura grava a linha, então o treeHash é o da árvore ou nulo, sem mudar o exit {verify: test; evidence: node --test plugins/productivity-tools/scripts/capture.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dados os agentes depois do card, quando os contratos rodam, então o revisor reexecuta só a checagem estreita quando o hash é o do head e há ao menos um teste executado, e retomada reexecuta {verify: test; evidence: node --test plugins/productivity-tools/scripts/agent-contracts.test.mjs}"
    },
    {
      "id": "AC3",
      "text": "Dados os agentes que usam Bash, quando os contratos rodam, então a regra de stdin (entrada de /dev/null e script fora da árvore) está presente {verify: test; evidence: node --test plugins/productivity-tools/scripts/agent-contracts.test.mjs}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "O que o durationMs mede e com que relógio?",
      "decision": "Só o spawnSync do comando, com o now injetado em runCapture (capture.mjs:543), sem o tempo dos dois hashes de árvore.",
      "basis": "O now já é injetado e os testes o controlam; a duração serve para medir o comando, e o custo do hash é do capture, não do teste.",
      "alternative": "performance.now() em volta do comando e dos hashes, sem injeção.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Como o revisor sabe que a captura teve ao menos um teste executado, se as linhas do implementador vêm com --brief e sem --tests?",
      "decision": "O revisor lê o resumo do executor de testes no arquivo em path; sem teste executado visível, não confia e aplica a regra de reexecução de hoje.",
      "basis": "As linhas CAPTURE dos dois executores não trazem --tests (roadmap-release.js:657, coordinator.js:1508) e o .js não pode mudar antes do E119 (DEC-020); o N03 diz 'o arquivo mostra pelo menos 1 teste executado'.",
      "alternative": "O capture.mjs rodar o extrator de testes em toda linha, mesmo sem --tests, e gravar a contagem.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Contra qual árvore o revisor compara o treeHash da captura?",
      "decision": "Contra git -C <root> rev-parse <headSha>^{tree} do head que o revisor mede e devolve em headSha.",
      "basis": "O revisor é somente leitura e um add -A num índice temporário grava objetos no repositório; a árvore do commit medido garante que a execução confiada é a do código revisado. Se o implementador deixar arquivo solto na árvore, o hash diverge e o revisor só volta a reexecutar, o lado seguro.",
      "alternative": "O revisor recalcular a árvore de trabalho com cópia do índice, add -A e write-tree, como o capture.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Como o contrato descobre os agentes que usam Bash?",
      "decision": "O teste lê todos os agents/*.md e filtra os que têm Bash na linha tools: do frontmatter, conferindo que são ao menos os 7 de hoje.",
      "basis": "Um agente novo com Bash fica coberto sem editar o teste; o piso de 7 pega um frontmatter que mude por engano.",
      "alternative": "Uma lista fixa dos 7 nomes no teste.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Onde entra a regra nova de confiança no task-reviewer.md?",
      "decision": "Logo antes da linha 'Re-run the implementer's checks you doubt' (agents/task-reviewer.md:32), mantendo a regra de retomada logo abaixo dela.",
      "basis": "A regra de retomada cita 'the rule above' para a trava e o efeito externo, e prompts.test.mjs:458-466 fixa esse texto e a ordem; inserir entre as duas quebraria a referência.",
      "alternative": "Reescrever a linha 32 para incluir a confiança na captura.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "Como a regra de stdin convive com agentes que só podem gravar o output ou que são somente leitura?",
      "decision": "A frase fala só de 'throwaway script or helper file' que não é arquivo da tarefa, então só restringe onde vai o rascunho que o agente já pode gravar, sem dar permissão nova nem barrar os arquivos da tarefa.",
      "basis": "Uma só frase literal nos 7 agentes simplifica o contrato; a ressalva evita contradizer 'Write only to output' do spec-author e o somente-leitura dos revisores.",
      "alternative": "Frases diferentes por agente, com a parte de script só no implementador e nos revisores.",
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
      "input": "O comando grava um arquivo não ignorado na árvore de trabalho.",
      "expected": "treeHash null, exit e code iguais aos do comando, linha assinada."
    },
    {
      "id": "C2",
      "input": "O comando grava só em .pt-review/ (com .gitignore de conteúdo *) ou fora da árvore.",
      "expected": "treeHash igual antes e depois, gravado com o valor."
    },
    {
      "id": "C3",
      "input": "Índice real corrompido ou git falha no add -A ou no write-tree.",
      "expected": "treeHash null, sem exceção, sem mudar exit nem a forma da linha."
    },
    {
      "id": "C4",
      "input": "Tarefa retomada com captura de treeHash igual ao do head.",
      "expected": "O revisor reexecuta as verificações do plano, como hoje (DEC-011)."
    },
    {
      "id": "C5",
      "input": "O <seq>-line.json não existe ou tem nonce ou sha256 diferentes da checagem do prompt.",
      "expected": "O revisor não confia na captura e aplica a regra de reexecução de hoje."
    }
  ]
}
```
