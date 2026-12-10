# Plano E161 -- Blocos embutidos do coordinator.js sem linhas de comentário

Spec: `spec.md` (nesta pasta). Duas tarefas, as duas peças do card: o atributo `comments="strip"` no `embed.mjs` com a guarda, e depois a aplicação no `coordinator.js` com os números da regra. Todo o trabalho acontece na raiz da árvore da entrega; os comandos são relativos a ela. Antes de editar, ler `.claude/rules/workflows-and-lib.md` (mapa de embed, tetos de tamanho e testes fixados).

## Tarefas

### Tarefa 1: Atributo comments="strip" no embed.mjs com a guarda de template literal

Arquivos: `plugins/productivity-tools/scripts/embed.mjs`, `plugins/productivity-tools/skills/plan-coordinator/workflow/size.test.mjs`.

Teste primeiro. Em `size.test.mjs`, importar `embedText` ao lado de `embedFile` (`size.test.mjs:7`) e escrever, com fontes sintéticas passadas por `readSource`:

- `E161: comments="strip" drops whole-line comments and keeps code and trailing comments`: linhas `^\s*//` somem com a quebra de linha; linha de código com comentário no fim fica igual (C3); linhas dentro de comentário de bloco ficam; a linha de aviso gerada (`embed.mjs:46`) fica; num diretório temporário, um destino com CRLF continua gravado com CRLF por `embedFile` (C5).
- `E161: a comment-looking line inside a template literal is an error`: fonte com template literal de várias linhas em que uma começa com `//` lança erro com o nome da fonte e o número da linha (C1), inclusive depois de um `${...}` com chaves e template aninhados; `embedFile` não grava e a CLI (`node embed.mjs <destino temporário>`) sai 2. Um comentário com crase, como em `lib/plan-digest.mjs:4` e `lib/progress-state.mjs:743`, é retirado e não abre template (C2); uma crase dentro de aspas simples ou duplas também não.
- `E161: without the attribute the embed is byte for byte the source`: sem o atributo, o miolo do bloco é a fonte sem mudança, comentários incluídos; no mesmo teste, a mesma fonte com o atributo dá saída diferente, e `comments="keep"` lança erro que nomeia a fonte (C4, R1 da spec).

Rodar `node --test plugins/productivity-tools/skills/plan-coordinator/workflow/size.test.mjs` e ver os três falharem.

Depois, em `embedText` (`embed.mjs:25-50`): ler `comments` com `attr` (`embed.mjs:20-23`); aceitar só ausente ou `"strip"`, com o erro `${src}: comments deve ser "strip"`, no padrão de `embed.mjs:37`; quando for `"strip"`, passar o corpo por `stripCommentLines(body, src)` depois da conferência de pureza (`embed.mjs:42-43`) e antes da retirada de `export ` (`embed.mjs:45`). A função nova é exportada e segue as rulings R2 e R3 da spec: leitor léxico mínimo, sem dependências, numa só passada; a mensagem da guarda é `${src}: linha <n> parece comentário mas está dentro de um template literal`. Sem o atributo, o caminho atual não muda. `embed.mjs` não pode ganhar import novo.

Ver os testes passarem, rodar os testes de embed já existentes (`check-roadmap.test.mjs:1548` em diante) e o `--check` dos 5 alvos (nenhum tem o atributo ainda, então nenhum fica `stale`).

Commit: `feat(embed): atributo comments="strip" com guarda de template literal (E161)`

### Tarefa 2: Aplicar o atributo ao coordinator.js e atualizar a regra

Arquivos: `plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js`, `plugins/productivity-tools/skills/plan-coordinator/workflow/size.test.mjs`, `.claude/rules/workflows-and-lib.md`.

Teste primeiro. Acrescentar em `size.test.mjs` o teste `E161: only the three coordinator markers carry comments="strip"`: lê o `coordinator.js`, conta exatamente três linhas de marcador `// <embed ...>` com o atributo e confere que são as de `progress-state.mjs`, `plan-digest.mjs` e `external-auth.mjs`. Ver falhar.

Depois, acrescentar ` comments="strip"` depois de `exports="strip"` nos marcadores das linhas 18, 777 e 1068 do `coordinator.js` e regenerar com `node plugins/productivity-tools/scripts/embed.mjs plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js`. Nenhum outro texto entra no `coordinator.js`: a margem contra 85.500 é de cerca de 80 a 120 caracteres. Os testes `embedded blocks are not stale` (`size.test.mjs:24-26`) e `embedded functions behave like the ones in lib/` (`size.test.mjs:28-48`) têm de continuar verdes.

Medir o tamanho em LF com o comando do AC2 e atualizar `.claude/rules/workflows-and-lib.md`: na linha 14, trocar o trecho "it is at about `90,392` (about `4,600` chars of headroom, measured 2026-12-06)" pelo número medido, a folga contra 95.000 e a data da medição; os números `95,000`, `120,000`, `286,500` e as medições dos outros arquivos ficam como estão (fixados em `skills/roadmap-release/workflow/docs.test.mjs:228-246`). No item "Embed sync" (linhas 11-12), acrescentar uma frase em inglês: o atributo opcional `comments="strip"` retira da cópia as linhas que são só comentário e recusa uma linha assim dentro de template literal; só os três marcadores do `coordinator.js` o usam. A frase não pode citar `agy` nem `antigravity` (mesmo teste).

Por fim, rodar o `--check` dos 5 alvos, o teste de orçamento de cópia e a suíte do plugin. Os outros 4 alvos, os módulos de `lib/` e o `progress.mjs` não mudam.

Commit: `chore(plan-coordinator): retira comentários dos blocos embutidos do coordinator.js (E161)`

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E161",
  "title": "Blocos embutidos do coordinator.js sem linhas de comentário",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-16-0/",
  "constraints": [
    "Trabalhar só dentro da árvore desta entrega.",
    "A branch de entrega não edita a pasta do roadmap nem o arquivo de estratégia.",
    "Teste primeiro: os testes novos falham antes da mudança e passam depois.",
    "Não mudar versões de plugin.",
    "O repositório é público: nenhum caminho de pasta pessoal, nome de projeto privado, id de sessão ou segredo em arquivo algum.",
    "Mensagens de commit no formato type(scope): description.",
    "O orçamento de 95.000 e o teto de 120.000 do coordinator.js não mudam (DEC-002).",
    "Os outros 4 alvos do embed.mjs, os módulos de lib/ e o progress.mjs do plan-coordinator não mudam.",
    "Retirar só linhas que são só comentário; comentários de bloco, comentários no fim de linha e a linha de aviso gerada ficam.",
    "Nomes de teste e comentários de código em inglês, com o id E161 no nome do teste."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "Atributo comments=\"strip\" no embed.mjs com a guarda de template literal",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/scripts/embed.mjs"
        ],
        "test": [
          "plugins/productivity-tools/skills/plan-coordinator/workflow/size.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "stripCommentLines(body, src) -> string",
        "marcador <embed ... comments=\"strip\">"
      ],
      "consumes": [],
      "covers": [
        "AC1",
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
        "reasoning": 2,
        "blast": 1,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node --test plugins/productivity-tools/skills/plan-coordinator/workflow/size.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/scripts/independence.test.mjs plugins/productivity-tools/scripts/encoding.test.mjs plugins/productivity-tools/scripts/copy-budget.test.mjs",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 2,
      "title": "Aplicar o atributo ao coordinator.js e atualizar a regra",
      "deps": [
        1
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js",
          ".claude/rules/workflows-and-lib.md"
        ],
        "test": [
          "plugins/productivity-tools/skills/plan-coordinator/workflow/size.test.mjs"
        ]
      },
      "writes": [],
      "produces": [],
      "consumes": [
        {
          "task": 1,
          "sig": "marcador <embed ... comments=\"strip\">"
        }
      ],
      "covers": [
        "AC1",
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
        "blast": 1,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node --test plugins/productivity-tools/skills/plan-coordinator/workflow/size.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node -e \"const s=require('fs').readFileSync('plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js','utf8').replace(/\\r\\n/g,'\\n').length;console.log('coordinator.js LF:',s);process.exit(s<=85500?0:1)\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/scripts/copy-budget.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test \"plugins/productivity-tools/**/*.test.mjs\"",
          "expect": "exit 0"
        }
      ]
    }
  ],
  "evidence": [
    {
      "ac": "AC1",
      "kind": "test",
      "command": "grep -c 'E161' plugins/productivity-tools/skills/plan-coordinator/workflow/size.test.mjs && node --test plugins/productivity-tools/skills/plan-coordinator/workflow/size.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "test",
      "command": "node -e \"const s=require('fs').readFileSync('plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js','utf8').replace(/\\r\\n/g,'\\n').length;console.log('coordinator.js LF:',s);process.exit(s<=85500?0:1)\"",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC3",
      "kind": "test",
      "command": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js && node --test plugins/productivity-tools/scripts/copy-budget.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Em quantas tarefas dividir o card?",
      "decision": "Duas, na ordem das duas peças do card: primeiro o atributo com a guarda no embed.mjs, depois a aplicação no coordinator.js com a regra.",
      "basis": "A nota do dono nomeia as duas peças; a primeira termina verde sozinha porque nenhum alvo usa o atributo ainda. A spec deixa a divisão para o plano.",
      "alternative": "Uma tarefa única, como a fonte sugeria.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Como o teste do caminho sem atributo falha antes da mudança, se esse comportamento já existe?",
      "decision": "O mesmo teste compara a saída com o atributo, que tem de ser diferente, e exige o erro para comments=\"keep\"; as duas asserções falham na base.",
      "basis": "A nota do dono exige que os testes novos falhem antes e passem depois.",
      "alternative": "Aceitar um teste de conformidade verde desde o início.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Em que tarefa entra a edição da regra do projeto?",
      "decision": "Toda na tarefa 2, junto com a regeneração do coordinator.js.",
      "basis": "O número escrito na regra vem da medição depois da regeneração, e a frase sobre o atributo cita os três marcadores que só existem então.",
      "alternative": "Escrever a frase do atributo na tarefa 1 e o número na tarefa 2.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
