# Plano E143 -- Evidência dos critérios medida por captura assinada

Spec: `spec.md` desta pasta. Duas tarefas: a primeira entrega o stub, os testes `E143` dos critérios e a mudança no workflow (a suíte só fica verde com os três juntos); a segunda acrescenta os testes dos casos de borda e roda o portão completo.

Abaixo, `WF` é `plugins/productivity-tools/skills/roadmap-release/workflow`. Linha de base medida na árvore desta entrega: `WF/roadmap-release.js` com 236713 caracteres LF (folga de 6287 até 243000); `flow.test.mjs`, `prompts.test.mjs` e `size.test.mjs` com 819 testes verdes.

## Tarefas

### Tarefa 1: Evidência lida da linha de captura assinada

**Arquivos:** `WF/roadmap-release.js`, `WF/fixtures/flow-exec.mjs`, `WF/flow.test.mjs`.

**Passo 1, stub** (`WF/fixtures/flow-exec.mjs`):

- Função nova ao lado de `withCapture` (`flow-exec.mjs:203-213`): `withEvidenceCapture(prompt, v)`. Para cada item de `v.results` sem a chave `capture`, acha entre as linhas `CAP_LINE` do prompt (`:196`) a que tem o `--bash` desfeito (`unshq`, `:197`) igual ao `command` do item, comparando sem espaços nas pontas, e anexa `captureLine` (`:198-202`) com o `exit` relatado. Se duas linhas têm o mesmo comando, vale a da mesma posição do item.
- Item com a chave `capture` presente (inclusive `null`) fica como veio. Item sem linha correspondente fica sem captura.
- Chamar em `liveAgent`, no ramo de evidência (`:282-283`), junto da normalização de `headSha`.
- A releitura `:reread-g<i>` já recebe `lineRefusal` por padrão (`:333`); não muda.

**Passo 2, testes vermelhos** (`WF/flow.test.mjs`, junto dos testes `I1` e `E56 AC2`, `:751-778`). Para montar uma captura assinada, ler nonce, task e comando do prompt recebido por `over(label, prompt)` com `CAP_LINE` e usar `captureLine`.

- `E143 AC1: ...`: evidência devolve `exit: 0` com `capture: null`, `maxFixRounds: 0`; `merged === false`, erro casa `/no valid capture/`, e a chamada `E1:ev1:reread-g0` existe.
- `E143 red capture: ...`: a primeira rodada relata `exit: 0` com captura assinada de `exit` 1; existe a chamada `E1:gates-fix1` e o prompt dela contém `exited 1`; a segunda rodada volta sem a chave `capture` (o stub anexa exit 0) e a entrega integra.

Rodar `node --test --test-name-pattern 'E143' plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs` e ver falhar antes do passo 3.

**Passo 3, workflow** (`WF/roadmap-release.js`):

- `S_EVID` (`:1488`): os itens de `results` ganham `capture: STR`, fora de `required`.
- Comando de captura: extrair do molde de `measureTxt` (`:1567`) um auxiliar `capCmd(nonce, task, dir, cmd, tests) -> string` e usá-lo nos dois lugares. O texto gerado para os portões fica igual byte a byte. `gateNonce` (`:1564`), `capturedMeasure` (`:352-362`), `gateFromCapture` (`:327-341`) e `rereadMeasure` (`:1568-1597`) não mudam.
- Em `runEvidence` (`:2653-2684`):
  - definições: uma por linha de `acExec()`, `{ name: '<ac>#<i>', kind: 'exit', cmd: p.command }` (ruling R1);
  - nonce por tentativa e linha: `<RUN_TAG>:<rótulo da tentativa>:a<i>`, saneada como em `gateNonce`; task `<E>-evidence`; diretório `wt`: `capCmd` recebe `shq(wt)`, e `rereadMeasure` recebe `wt` cru (ela mesma aplica `shq`, `:1575`);
  - prompt (`:2659-2663`): mantém cada linha `<ac>: <command>` e põe embaixo o `capCmd` dela. O passo 3 do prompt manda rodar a linha de captura sem mudar nada e devolver `results [{ac, command, exit, capture, log}]`, com `capture` sendo o JSON impresso, copiado literalmente. Continuam as frases sobre copiar `ac` e `command` literalmente (`verbatim`), a linha unida por `&&` rodar inteira numa chamada e a linha que não é um comando voltar com `exit 2`, sem rodar e sem captura. O trecho de efeito externo autorizado não muda;
  - depois de `validEv`, montar `{ gates }` com `{ name, ran: true, capture }` de cada linha casada por `matchEvidence` (`:452`) e passar por `rereadMeasure(casadas, medida, nonceCasada, wt, '<E>-evidence', '<E>:ev<n>', 'Gates')`. `casadas` são só as definições das linhas casadas, e `nonceCasada(j)` devolve a nonce do índice original da j-ésima delas, na tentativa que valeu (a primeira ou a `-retry`); linha sem resultado não gera releitura;
  - `problems` (`:2676-2682`): sem resultado casado, `criterion <ac>: command not run` como hoje (ruling R2); sem captura válida, `criterion <ac>: no valid capture line (<gateWhy>)`, seguido de `"<comando>" exited <n> (not captured)` e do log quando o exit relatado é diferente de 0; com captura de exit diferente de 0, `criterion <ac>: "<comando>" exited <exit da captura>: <log do agente>`;
  - `out.externalRun` (`:2668-2673`), `red` e `stale` (`:2683`) usam só o exit capturado; linha sem captura não entra em `externalRun` nem em `red`.

**Passo 4, conferência.** Rodar os checks da tarefa. Os testes existentes que conferem o prompt de evidência (`flow.test.mjs:753-772`, `:2232-2365`) e os de `staleRun` (`:6077-6339`) devem passar pelo passo central do stub; ajustar só o que ainda falhar, sem apagar nem enfraquecer asserção.

**Passo 5, commit.** `fix(roadmap-release): E143 evidência dos critérios por captura assinada`, com o tamanho LF de `roadmap-release.js` antes (236713) e depois no corpo da mensagem.

### Tarefa 2: Casos de borda da captura e portão completo

**Arquivos:** `WF/flow.test.mjs`. Só testes de comportamento que a tarefa 1 já entrega.

- `E143 C1: ...`: comando `npm test -- a e npm test -- b`, `exit: 2`, `capture: null`, `maxFixRounds: 0`; erro casa `/exited 2 \(not captured\)/`.
- `E143 C2: ...`: captura assinada com outra nonce e, em outro caso, com outro comando (`cmdDigest` diferente), ambos com `maxFixRounds: 0`; a releitura é tentada e a entrega não integra.
- `E143 C3: ...`: linha unida por `&&`; o prompt traz a linha inteira num único `--bash`, a captura registra `exit` 1 e a correção é despachada.
- `E143 reread: ...`: evidência com `capture: null` e a releitura devolvendo a linha assinada de exit 0 com a nonce pedida; a entrega integra.

Rodar o portão G1 inteiro. Ele inclui os testes globais que leem o workflow ou o plugin: `WF/size.test.mjs`, `WF/discovery-slices.test.mjs` (tetos de tamanho), `plugins/productivity-tools/scripts/{independence,copy-budget,encoding,prose-budget,pre-merge}.test.mjs` e os de `tools/measure/`.

Commit: `test(roadmap-release): E143 casos de borda da captura de evidência`.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E143",
  "title": "Evidência dos critérios medida por captura assinada",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-15-2/",
  "constraints": [
    "Trabalhar só dentro do worktree da entrega E143.",
    "Não editar a pasta docs/plans/roadmap-pos-2-15-2/.",
    "plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js não muda.",
    "Nenhum teto de tamanho sobe; roadmap-release.js fica em até 243000 caracteres LF.",
    "Se uma edição tocar um bloco embutido ou a fonte dele em lib/, rodar o embed --check nos 5 alvos.",
    "Não mudar o comportamento do caminho dos portões (measureTxt, capturedMeasure, gateFromCapture, rereadMeasure); só reutilizar.",
    "O exit relatado pelo agente nunca prova um critério sem captura válida.",
    "Não editar tools/measure/fixtures/workflow-com-single/roadmap-release.js.",
    "Repositório público: nenhum caminho de pasta pessoal em arquivo versionado.",
    "Portão de testes G1: node --test \"plugins/**/*.test.mjs\" \".claude/hooks/*.test.mjs\" \"tools/**/*.test.mjs\"; não rodar ao mesmo tempo que a suíte no Windows."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "Evidência lida da linha de captura assinada",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js",
          "plugins/productivity-tools/skills/roadmap-release/workflow/fixtures/flow-exec.mjs"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "capCmd(nonce, task, dir, cmd, tests) -> string",
        "withEvidenceCapture(prompt, v) -> v"
      ],
      "consumes": [],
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
          "cmd": "node --test --test-name-pattern 'E143' plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/discovery-slices.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node -e \"const s=require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js','utf8').split(String.fromCharCode(13)).join('');console.log(s.length);process.exit(s.length>243000?1:0)\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js",
          "expect": "exit 0"
        },
        {
          "cmd": "git diff --exit-code --stat \"$(git merge-base release/pos-2.15.2 HEAD)\" -- plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js docs/plans/roadmap-pos-2-15-2/",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 2,
      "title": "Casos de borda da captura e portão completo",
      "deps": [
        1
      ],
      "files": {
        "create": [],
        "modify": [],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs"
        ]
      },
      "writes": [],
      "produces": [],
      "consumes": [
        {
          "task": 1,
          "sig": "withEvidenceCapture(prompt, v) -> v"
        }
      ],
      "covers": [
        "C1",
        "C2",
        "C3"
      ],
      "testFirst": {
        "exempt": "conformidade: testa casos de borda do comportamento que a tarefa 1 já entrega, e passa na primeira execução"
      },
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
          "cmd": "node --test --test-name-pattern 'E143' plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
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
      "command": "grep -c 'E143' plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs && node --test --test-name-pattern 'E143' plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "test",
      "command": "grep -c 'E143 red capture' plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs && node --test --test-name-pattern 'E143 red capture' plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC3",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs && node -e \"const s=require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js','utf8').split(String.fromCharCode(13)).join('');console.log(s.length);process.exit(s.length>243000?1:0)\"",
      "external": false,
      "externalDedupe": null,
      "blq": null
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Que nome cada definição de evidência usa na medida passada a rereadMeasure?",
      "decision": "O nome é '<ac>#<índice da linha>'; as mensagens continuam citando só o ac. Contraria o Design da spec no AC1, que escreve a definição como { name: p.ac, kind: 'exit', cmd: p.command }.",
      "basis": "gateResult (roadmap-release.js:373-375) acha o primeiro item pelo nome: com o nome igual ao ac, como no desenho da spec, duas linhas do mesmo critério dividiriam um resultado e a segunda nunca conferiria o cmdDigest.",
      "alternative": "Usar só o ac como nome, como escrito no Design da spec.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Uma linha sem resultado casado, mas cuja captura a releitura encontra, conta como rodada?",
      "decision": "Não: continua 'command not run'; a linha sem resultado casado nem entra na releitura.",
      "basis": "A spec manda seguir como hoje com 'command not run', e o teste I1 (flow.test.mjs:774-778) fixa essa mensagem.",
      "alternative": "Reler também as linhas sem resultado e aceitar a captura mesmo sem o agente devolver a linha.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Em quantas tarefas o trabalho é dividido?",
      "decision": "Duas tarefas: stub, testes dos critérios e workflow juntos; depois os testes dos casos de borda com o portão completo.",
      "basis": "Os testes novos só passam com o workflow mudado e os antigos só continuam verdes com o stub; os casos de borda são conformidade e cabem à parte, deixando cada tarefa pequena.",
      "alternative": "Três tarefas (stub, testes vermelhos, workflow), com a segunda terminando em vermelho.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Como o prompt de evidência monta o comando de captura sem duplicar o texto de measureTxt?",
      "decision": "Um auxiliar capCmd extraído de measureTxt, com a saída dos portões idêntica à atual.",
      "basis": "A spec pede reutilizar o molde sem duplicar texto, dentro da folga de 6287 caracteres.",
      "alternative": "Repetir a linha do comando dentro de runEvidence.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
