# Plano E56 -- Evidência de aceite é um comando só

Fecha a issue #33 nos pontos da spec (`spec.md`, nesta pasta): o `spec-tool check` recusa o conector em prosa (AC1), o `plan-tool check` recusa o mesmo conector nas linhas de evidência livres (R7 da spec), o agente de evidências do roadmap-release é instruído a não rodar uma linha que não é um único comando (AC2) e a referência de formato diz que vários comandos vão unidos por `&&` (AC3).

Três tarefas, todas com teste primeiro. A Tarefa 2 depende da 1 porque importa `proseConnector`. A Tarefa 3 não depende das outras.

Os caminhos abaixo são relativos à raiz do repositório. Os números de linha são os de `35c6993`.

## Tarefas

### Tarefa 1: spec-tool recusa o conector em prosa

Arquivos: `plugins/productivity-tools/scripts/spec-tool.mjs` e `plugins/productivity-tools/scripts/spec-tool.test.mjs`.

Primeiro os testes, perto de "invalid verify tag -> acceptance-tag-invalid" (linha 183), com os helpers `mutate` (linha 99) e `find` (linha 106), trocando o texto de AC1 por uma marca `{verify: test; evidence: ...}`. Para os testes diretos da função, usar `import * as ST from './spec-tool.mjs'` e chamar `ST.proseConnector`: um import nomeado de uma exportação que ainda não existe derruba o arquivo de teste inteiro. Ver falhar.

- Dão `evidence-connector` com `ref` AC1: `node --test a.test.mjs e node --test b.test.mjs`; o mesmo com `and`, `AND`, `Or`, `ou` e `+`; a evidência inteira envolta em um par de crases com `e` dentro; duas crases separadas, no formato `` `node --test a.test.mjs` e `node --test b.test.mjs` ``; `node x.mjs and "y"` (o trecho entre aspas conta como último token).
- A mensagem do erro cita o conector, `&&`, as aspas e o card da estratégia.
- Direto em `ST.proseConnector` (R2 deste plano), com os argumentos escritos como literais JavaScript: `''`, `'   '`, `'cmd \\'` e `'node "a and b'` dão `null`; `'node x and "y'` dá `'and'`.
- Pela linha de comando (C1): `runCli(['check', '$SPEC'], texto)`, com `texto` sendo a spec com conector em AC1, sai com status 1 e traz `evidence-connector` na saída.
- Não dão o erro: `node --test a.test.mjs && node --test b.test.mjs`; `node -e "console.log('a e b')"`; `node -e "console.log(\"a and b\")"`; ``echo `printf 'a or b'` ``; `grep -e x f`; `node x.mjs E y`; `{verify: human; evidence: dono e revisor confirmam}`.

Depois a implementação.

- Assinatura exportada: `proseConnector(evidence)`, que devolve o conector achado (o token como está escrito) ou `null`.
- Par de crases externo: tirado só quando envolve a evidência inteira e não há outra crase dentro (R1 deste plano).
- Varredura como um shell simples: fora de aspas simples, `\` escapa o caractere seguinte; aspas simples, aspas duplas e crases internas delimitam trechos ignorados. Trecho ignorado e caractere escapado continuam fazendo parte do token em que estão, sem separar nem sumir (R2 deste plano).
- Tokens separados por espaço em branco; acusa o primeiro que não seja o primeiro nem o último e que seja `and`, `or` ou `ou` sem diferenciar maiúsculas, `e` só em minúscula, ou `+`.
- Em `checkSpec`, logo depois de `parseVerifyTag` (linha 209): só quando `p.tag && !p.problem && EXECUTABLE_KINDS.includes(p.tag.kind)` (sem marca, `tag` é `null`), checando `p.tag.evidence`. Acrescentar `EXECUTABLE_KINDS` ao import de `../lib/roadmap-format.mjs`, sem mudar a lib. Erro `evidence-connector` (não é aviso), `ref` no id do critério, mensagem do R3 deste plano.

Verificação: `node --test plugins/productivity-tools/scripts/spec-tool.test.mjs`.

### Tarefa 2: plan-tool recusa o conector nas linhas de evidência

Arquivos: `plugins/productivity-tools/scripts/plan-tool.mjs` e `plugins/productivity-tools/scripts/plan-tool.test.mjs`.

Primeiro os testes, perto de "evidence-kind-differs and evidence-command-differs" (linha 467). Ver falhar o da linha de evidência.

- Uma linha acrescentada `C1`, `kind` `test`, `external` `false`, com `node --test a.test.mjs and node --test b.test.mjs`, dá `evidence-connector` com `ref` C1; a mesma linha com `&&` não dá. A mensagem cita o conector e `&&`.
- Uma spec (via `specText` e `mutateSpec`) cuja marca de AC1 tem conector dá `spec-invalid`, com `evidence-connector` em AC1 dentro de `inner`. Este já passa depois da Tarefa 1 e fica como prova de AC1 pelo plan-tool.

Depois a implementação: importar `proseConnector` de `./spec-tool.mjs` (import da linha 11) e, no laço de `evidenceOk` (linhas 446-454), para cada linha com `command` string e `kind` em `EXECUTABLE_KINDS` cujo `proseConnector` não é `null`, dar o erro `evidence-connector` com `ref` no `ac` da linha, mensagem do R3 deste plano sem a parte do card. A regra `evidence-command-differs` (linhas 465-472) não muda.

Verificação: `node --test plugins/productivity-tools/scripts/plan-tool.test.mjs`.

### Tarefa 3: instrução do agente de evidências e referência de formato

Arquivos: `plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js`, `plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs` e `plugins/productivity-tools/skills/roadmap-planner/references/formats.md`.

Primeiro o teste em `flow.test.mjs`, junto de "I1: a plan row \"AC1: text\" is run as AC1 ..." (linha 959), com `exec`, `card`, `both` e `planAc`. Ver falhar.

- Card `E1` com o critério AC1 marcado `{verify: test; evidence: npm test -- a e npm test -- b}`; plano por `planAc('AC1', 'npm test -- a e npm test -- b')`.
- Resposta do agente de evidências com `exit` 2 para esse comando, `headSha` `a2`, árvore limpa, e `args: { maxFixRounds: 0 }`.
- O prompt de `E1:evidence1` traz a linha literal `AC1: npm test -- a e npm test -- b` e casa com `/not one shell command/i`, `/\bexit 2\b/` e `/&&[^\n]*(one line|single line|in one call)/i`.
- O entregável não é integrado e o erro casa com `/exited 2/`.

Depois a frase no prompt de `runEvidence`, passo 3 (linha 3167): entre `("<ac>: <command>")` e os dois-pontos existentes que antecedem as linhas, em toda chamada, na mesma linha do passo 3. O texto exato a inserir, o mesmo do R4 deste plano, começa no ponto e termina em `Lines`, de modo que o passo 3 passa a terminar em "and why in log. Lines:":

```text
. Run each line as written; never read prose into it. A line joined by && is one line: run it whole, in one call (exception to one simple command per call). A line that is not one shell command (two joined by a word such as "and" or "e"): do not run it; return exit 2 and why in log. Lines
```

O laço que lê os resultados não muda. O teste da linha 959 (`/verbatim/i`) continua passando.

Depois, em `formats.md`, parágrafo "Acceptance verification tag" (linha 262), ampliar em inglês o parêntese de `test`, `smoke` e `integration` ("evidence is an exact command that exits 0 only if the criterion holds") com: vários comandos vão unidos por `&&`, nunca por `;` nem por uma palavra como `and` ou `e`; quem recusa a palavra, com `evidence-connector`, são o `spec-tool check` e o `plan-tool check`, e o texto deve deixar claro que o `check-roadmap` não a acusa; um conector que é argumento vai entre aspas. Não acrescentar nova menção ao nome do arquivo.

Medir o tamanho LF do `roadmap-release.js` com o segundo comando de verificação e registrar o número no relato da tarefa: o esperado é 276.659 (276.370 mais 289). Acima de 276.670, enxugar a frase sem perder as três expressões do teste; acima de 276.730, parar e devolver ao delegado (R6 da spec).

Verificação: `node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs`, a medição de tamanho e o `embed.mjs --check` dos quatro alvos.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E56",
  "title": "Evidência de aceite é um comando só",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-7-0/",
  "constraints": [
    "Rodar só os arquivos de teste que a tarefa toca, nunca a suíte inteira; o portão de testes é o G1.",
    "Nunca encerrar processo que a própria tarefa não criou.",
    "Não mudar plugins/productivity-tools/lib/, check-roadmap.mjs, roadmap-release-agy.py, progress.mjs nem a parseVerifyTag do roadmap-release.js; o G5 segue em dia sem novo embed.",
    "roadmap-release.js fica em até 276.670 caracteres LF (acréscimo de até 300 sobre 276.370); acima de 276.730 volta ao delegado; a trava geral de 284.500 está em discovery-slices.test.mjs.",
    "A evidência é um comando só, com vários unidos por &&: não aceitar lista, não deixar o agente separar comandos nem recusar linha unida por &&; os separadores ; || e | ficam fora da checagem.",
    "Texto de agente e de referência em arquivo distribuído é em inglês, salvo onde o arquivo já usa outra língua.",
    "Não subir versão de plugin nem a linha 1 do check-roadmap.mjs neste branch (DEC-042)."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "spec-tool recusa o conector em prosa",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/scripts/spec-tool.mjs"
        ],
        "test": [
          "plugins/productivity-tools/scripts/spec-tool.test.mjs"
        ]
      },
      "writes": [],
      "score": {
        "ambiguity": 0,
        "reasoning": 1,
        "blast": 1,
        "verifiability": 0
      },
      "produces": [
        "proseConnector(evidence) -> string | null"
      ],
      "consumes": [],
      "covers": [
        "AC1",
        "C1",
        "C2",
        "C3",
        "C4"
      ],
      "testFirst": true,
      "checks": [
        {
          "cmd": "node --test plugins/productivity-tools/scripts/spec-tool.test.mjs",
          "expect": "exit 0"
        }
      ],
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false
    },
    {
      "n": 2,
      "title": "plan-tool recusa o conector nas linhas de evidência",
      "deps": [
        1
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/scripts/plan-tool.mjs"
        ],
        "test": [
          "plugins/productivity-tools/scripts/plan-tool.test.mjs"
        ]
      },
      "writes": [],
      "score": {
        "ambiguity": 0,
        "reasoning": 1,
        "blast": 1,
        "verifiability": 0
      },
      "produces": [],
      "consumes": [
        {
          "task": 1,
          "sig": "proseConnector(evidence) -> string | null"
        }
      ],
      "covers": [
        "AC1",
        "C1",
        "C4",
        "C5"
      ],
      "testFirst": true,
      "checks": [
        {
          "cmd": "node --test plugins/productivity-tools/scripts/plan-tool.test.mjs",
          "expect": "exit 0"
        }
      ],
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false
    },
    {
      "n": 3,
      "title": "instrução do agente de evidências e referência de formato",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js",
          "plugins/productivity-tools/skills/roadmap-planner/references/formats.md"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs"
        ]
      },
      "writes": [],
      "score": {
        "ambiguity": 0,
        "reasoning": 1,
        "blast": 1,
        "verifiability": 1
      },
      "produces": [],
      "consumes": [],
      "covers": [
        "AC2",
        "AC3",
        "C4"
      ],
      "testFirst": true,
      "checks": [
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node -e \"const n=require('node:fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js','utf8').split('\\r\\n').join('\\n').length;console.log(n);process.exit(n<=276670?0:1)\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js",
          "expect": "exit 0"
        }
      ],
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false
    }
  ],
  "evidence": [
    {
      "ac": "AC1",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/scripts/spec-tool.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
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
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Quando o par de crases externo é tirado antes da varredura?",
      "decision": "Só quando a evidência começa e termina com uma crase e não há outra crase dentro. Em qualquer outro caso o texto segue inteiro para a varredura, em que as crases delimitam trechos ignorados.",
      "basis": "A spec manda tirar um par que envolva a evidência inteira. Tirar a primeira e a última crase de `cmd A` e `cmd B` poria o conector dentro de crases e deixaria passar a forma mais natural do defeito da issue #33.",
      "alternative": "Usar a mesma expressão da parseVerifyTag do roadmap-release.js, que casa a primeira com a última crase mesmo quando são de pares diferentes.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Como trechos ignorados, escapes e aspas sem fechamento contam na divisão em tokens?",
      "decision": "Trecho entre aspas ou crases e caractere escapado viram parte não vazia do token em que estão, sem separar tokens, e esse token não é conector por causa do conteúdo ignorado. Aspa ou crase sem fechamento ignora o resto do texto.",
      "basis": "Se o trecho ignorado sumisse, um conector seguido só de um argumento entre aspas pareceria o último token e passaria. Aspa sem fechamento é erro de sintaxe no shell, que sai com código diferente de 0, então não gera falso verde.",
      "alternative": "Remover os trechos ignorados antes de dividir o texto.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Em que língua e com que texto saem as mensagens de evidence-connector?",
      "decision": "Em português, como as demais mensagens dos dois arquivos: evidência com o conector \"<conector>\" fora de aspas: o comando depois dele não rodaria; una os comandos com &&; um conector que é argumento vai entre aspas ('or', '+'). No spec-tool acrescenta: se a marca vem do card, corrija o card da estratégia.",
      "basis": "A spec deixa a redação ao plano e fixa o conteúdo; spec-tool.mjs e plan-tool.mjs escrevem as mensagens em português.",
      "alternative": "Mensagens em inglês.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Qual o texto exato da frase acrescentada ao passo 3 do prompt de runEvidence?",
      "decision": "Logo após (\"<ac>: <command>\") e antes dos dois-pontos existentes entra o texto a seguir, que começa no ponto e termina em Lines: . Run each line as written; never read prose into it. A line joined by && is one line: run it whole, in one call (exception to one simple command per call). A line that is not one shell command (two joined by a word such as \"and\" or \"e\"): do not run it; return exit 2 and why in log. Lines",
      "basis": "Medida em 289 caracteres, dentro do teto de 300 (arquivo previsto em 276.659, limite 276.670), e casa com as três expressões regulares da spec; a exceção cobre a regra de comando simples do RULE_TMP.",
      "alternative": "Uma frase à parte depois da lista de comandos.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Como dividir os sete arquivos em tarefas?",
      "decision": "Três tarefas: spec-tool; plan-tool, depois da primeira; roadmap-release.js com flow.test.mjs e formats.md.",
      "basis": "Cada tarefa muda no máximo 4 arquivos e tem teste primeiro; a referência de formato, só documentação, entra na tarefa do workflow em vez de virar uma tarefa sem teste.",
      "alternative": "Uma quarta tarefa só para o formats.md, isenta de teste primeiro.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "O que fazer com um plano antigo com conector retomado pelo plan-coordinator?",
      "decision": "Nada no código: ele aparece como plano mudado (progress.mjs:123-139) e se corrige trocando o conector por &&; progress.mjs não muda.",
      "basis": "Observação sem bloqueio da revisão da spec, repassada pelo orquestrador; o arquivo está fora do escopo da spec.",
      "alternative": "Tratar o caso em progress.mjs.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
