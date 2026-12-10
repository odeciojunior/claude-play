# Plano E158 -- A resposta chega ao brief por código, e brief mudado por fora não executa sem nova revisão

Spec: `docs/plans/pos-2-15-2-E158/spec.md`. Três tarefas em série: resumos dos briefs e conferência (1), anexo do texto da resposta em `apply` (2), referências (3).

Siglas: PG = `plugins/productivity-tools/skills/plan-coordinator/scripts/progress.mjs`; PGT = `progress.test.mjs` na mesma pasta; DP e ST = `references/delegation-protocol.md` e `references/state.md` do plan-coordinator.

Medido antes de planejar:

- Não há teto de tamanho sobre PG, DP ou ST. O `prose-budget.test.mjs:60-71` conta só o `SKILL.md` e as referências citadas antes de "After the workflow returns"; o teto de `coordinator.js` não é tocado.
- `embed.mjs --check` não tem alvo novo: o PG importa `lib/` direto (`progress.mjs:9-12`), sem marcador `<embed`, e nenhum módulo de `lib/` muda. Os 5 alvos de `.claude/rules/workflows-and-lib.md:11-12` ficam como estão.
- Testes que varrem o que as tarefas tocam: `scripts/encoding.test.mjs:29` (UTF-8 de todo `.mjs` e `.md`), `scripts/independence.test.mjs:137` (lê o PG), os testes de prosa do PGT (`progress.test.mjs:1296-1330`, links das referências), `scripts/copy-budget.test.mjs` e `workflow/slices.test.mjs` e `workflow/flow.test.mjs` (rodam o PG de verdade). Nenhum teste é removido.

## Tarefas

### Tarefa 1: Resumos dos briefs, pergunta em read e next, e comando brief --accept

Arquivos: PG e PGT.

Testes primeiro, no PGT, com `withSandbox` (`progress.test.mjs:720`) e `initSandbox` (`progress.test.mjs:1509`); ver falhar:

- `E158: a brief changed outside the CLI makes read ask before anything runs`: depois de `init`, `briefs/digests.json` tem o formato de R1 com uma entrada por brief; `read` e `next` não perguntam; alterado `briefs/T1.md`, `read` (com e sem `--slice`) traz `planAsk` com o texto de R6 e `next` devolve `{ action: 'ask', question }`; regravar o mesmo texto com CRLF não pergunta; brief apagado ou sem entrada pergunta; brief de passo `pass` ou `skip` alterado não pergunta (C4); com o plano alterado, o resultado é `planChanged` sem a pergunta dos briefs (R4); mais de 5 passos diferentes listam 5 e o total; `digests.json` ilegível pergunta (R9).
- `E158: brief --accept voids the review and the authorization of an external step`: o passo 5 da fixture é externo; partir dele `pending` com `preLaunchReview: 'pass'` e `authorized` preenchido, alterar o brief, rodar `brief <state> --step 5 --accept`: os dois ficam nulos, o resumo é o novo e `read` não pergunta. No mesmo grupo (nomes começando por `E158:`): passo externo `launched` ou `pass` só atualiza o resumo e a saída diz que revisão e autorização não foram tocadas (C5); dois passos que dividem o mesmo brief (um `stopped` substituído e o novo `pending`), aceitar pelo número do antigo anula a revisão do novo (R8); sem `--accept` sai 2; passo inexistente sai 1; sem `digests.json` o comando cria o arquivo com todos os briefs (R5); brief do passo ausente no disco sai 1 (`brief-missing`) e não grava nada, com `progress.json` e `digests.json` iguais byte a byte.
- `E158: brief --accept refuses an external step that cannot be voided yet`: passo externo `waiting-manual` com `preLaunchReview: 'pass'` e `authorized` preenchido, brief alterado: o comando sai 1 com o código `external-not-voidable`, a mensagem manda restaurar o texto do brief ou aceitá-lo quando o passo estiver `pending`, `progress.json` e `digests.json` ficam iguais byte a byte e `read` continua perguntando. O mesmo vale quando o número nomeado é o de outro passo que divide o brief com ele (R8, R12). Um `waiting-manual` sem revisão nem autorização é aceito e só atualiza o resumo.
- `E158: a 2.15.2 state without digests.json reads as before`: `init`; primeiro conferir que `briefs/digests.json` existe no formato de R1 (é esta asserção que falha antes da mudança, porque `init` não grava o arquivo); só então apagá-lo, alterar um brief e conferir que `read` não traz `planAsk` e `next` devolve a ação da biblioteca.

Implementação no PG:

- Auxiliares perto de `writeState` (`progress.mjs:51-58`): `briefDigest(text)` (sha256 hexadecimal de `toLF(text)`, `progress.mjs:28`; `crypto` já importado), `writeFileAtomic(file, text)` (temporário na mesma pasta e `rename`), `readDigests(stateFile)` (`null` se o arquivo não existe; mapa vazio se existe e não está no formato de R1) e `writeDigests(stateFile, map)`.
- `init`: depois do laço que grava os briefs (`progress.mjs:358-359`), gravar `briefs/digests.json` com o resumo de cada um (R1). Vale também para `--restart`.
- `briefDrift(state, stateFile)`: devolve `null` ou o texto de R6; regras de R4; a chave é o nome do arquivo de `step.brief`.
- `read` (`progress.mjs:406-437`): `planAsk` é a pergunta do plano e, na falta dela e com `changed.changed` falso, a de `briefDrift`; vale nos dois caminhos (`progress.mjs:419` e `progress.mjs:429`). `next` (`progress.mjs:393-404`): mesma precedência, como `{ action: 'ask', question }`. `stateDigest` não muda.
- Comando `brief <progress.json> --step <n> --accept [--json]`: entra na lista (`progress.mjs:265`), em `parseArgs` (`progress.mjs:274-279`) e em `USAGE` (`progress.mjs:16-25`). Sem `--accept` ou sem `--step` inteiro: saída 2. Passo inexistente: recusa `unknown-step`. Arquivo de brief do passo ausente no disco: recusa `brief-missing` (saída 1), sem gravar nada. Antes de qualquer escrita, se algum passo externo que usa o mesmo arquivo de brief não está em `pending` nem `skip-manual` (anuláveis, `progress-state.mjs:624`), nem em `launched`, `review-owed`, `pass`, `skip` ou `stopped` (nunca relançam), e tem `preLaunchReview` ou `authorized` preenchido, recusa `external-not-voidable` (saída 1) sem gravar nada, com a mensagem de restaurar o texto do brief ou aceitá-lo quando o passo estiver `pending` (R12); pela biblioteca de hoje esse caso é o `waiting-manual`. Aplica `card-changed` (via `applyEvents`) a todo passo externo `pending` ou `skip-manual` cujo brief é o mesmo arquivo do passo nomeado (R8); havendo algum, grava o estado com `writeState`; só depois grava o resumo (R2). Recusa ou `concurrent-change` não grava resumo. A saída diz quais passos tiveram revisão e autorização anuladas, ou que nenhuma foi tocada.

Ver os testes passarem e rodar os checks. Commit da tarefa.

### Tarefa 2: apply anexa o texto da resposta ao brief

Arquivos: PG e PGT.

Testes primeiro, no PGT; ver falhar:

- `E158: the text of an answer is appended to the brief under a fixed heading`: passo `skip-manual` e `answer --value value --text ...` pelo evento único e pelo lote (`payloadOf`, `progress.test.mjs:1505`); o brief termina com o título de R3 e o texto literal, o título não contém "dono", "owner" nem "person", o resumo é atualizado e `read` não pergunta. No mesmo grupo (nomes começando por `E158:`): `rerun` em passo externo `stopped` anexa ao brief que o passo novo herda (`progress-state.mjs:648-649`) e o passo novo nasce sem revisão nem autorização (C3); `value` em passo `stopped` é recusado e `progress.json`, brief e `digests.json` ficam iguais byte a byte (C1); lote com o segundo `answer` recusado não anexa nada e devolve `index` e `code` (C2); sem `digests.json` o texto é anexado e o arquivo não é criado (R5); brief já alterado à mão antes do `answer` recebe o anexo, o resumo não muda e `read` continua perguntando (R7); falha no anexo (trocar o arquivo do brief por uma pasta de mesmo nome) sai 2, o `progress.json` fica gravado, `digests.json` perde a entrada desse brief e o `read` seguinte pergunta (R10).
- `E158: the state written by apply equals the one the library computes`: passo `skip-manual` e evento `answer --value value --text ...`; guardar o estado antes, rodar o CLI, ler o gravado e comparar com `applyEvents(antes, eventos, gravado.run.updated).state` depois de uma ida e volta por JSON; usar o mesmo instante dispensa descartar campos de data (se algum campo de data ainda divergir, descartá-lo dos dois lados). No mesmo teste, conferir que o brief do passo termina com o título de R3 e o texto: é esta asserção que falha antes da mudança, porque hoje `apply` não toca o brief (a comparação do estado sozinha já passaria).

Implementação no PG: `appendAnswers(stateFile, state, events)`, chamada nos dois caminhos de `apply` só depois de `writeState` com sucesso (lote, `progress.mjs:458-464`; evento único, `progress.mjs:487-492`). Para cada evento `answer` com `value` igual a `value` ou `rerun` e `text` não vazio, na ordem dos eventos: ler o brief de `step.brief` (relativo à pasta do estado), acrescentar o título de R3 e o texto, gravar com `writeFileAtomic` e por último atualizar a entrada em `digests.json` com `writeDigests`, somente se o arquivo existe e a entrada conferia com o brief antes do anexo (R7). Falha no anexo depois do estado salvo (leitura ou gravação do brief): remover de `digests.json` a entrada desse brief, para o `read` seguinte perguntar, e sair 2 com mensagem dizendo que o estado foi gravado e o anexo não (R10). O objeto passado a `writeState` continua sendo `r.state` sem acréscimo.

Ver os testes passarem e rodar os checks. Commit da tarefa.

### Tarefa 3: Referências do coordenador (valores de answer, briefs e comando brief)

Arquivos: DP e ST. Texto em inglês, como o resto das duas referências. `SKILL.md` não muda.

- DP, junto do item de `answers` (`delegation-protocol.md:30-31`): a linha 31 deixa de listar os quatro valores juntos e entra a tabela com cabeçalho ``Step status | `answer` values``, com `stopped`: `done`, `no`, `rerun` (só passo externo; `progress-state.mjs:637-671`) e `skip-manual`: `done`, `no`, `value` com `text` (`progress-state.mjs:672-689`). Em seguida: o texto de `value` ou `rerun` é anexado ao brief pelo código sob título fixo; não editar `briefs/` à mão; um brief mudado faz a execução parar com `ask`, e só `progress.mjs brief <progress.json> --step <n> --accept` libera; num passo externo isso refaz revisão prévia e autorização; o comando recusa quando o arquivo do brief não existe e quando um passo externo `waiting-manual` já tem revisão ou autorização (restaurar o texto, ou aceitar quando o passo estiver `pending`); depois relançar sem `answers`.
- ST: a descrição dos arquivos do estado (`state.md:3`) passa a citar `briefs/digests.json` (gravado por `init`, atualizado por `apply` e `brief`; sem ele nada é conferido) e a lista de quem escreve o estado inclui `brief`; a linha de `answer` (`state.md:52`) remete à mesma divisão por status; o comando `brief` é documentado junto dos comandos; a seção "Next action" (`state.md:61-63`) diz que `next` devolve `ask` e o `read` assinado leva `planAsk` quando um brief difere do resumo.

Rodar os checks. Commit da tarefa.

## Nota para a versão e risco residual

Texto para a nota da versão: "Editar à mão um arquivo de `briefs/` agora faz a execução parar com uma pergunta; para seguir, conferir o texto e rodar `progress.mjs brief <progress.json> --step <n> --accept`. Num passo externo, o aceite refaz a revisão prévia e a autorização. O texto de uma resposta `value` ou `rerun` passa a ser anexado ao brief do passo."

Risco residual a dizer ao dono:

- O item de autorização (`plan:T<n>@<resumo do plano>`) continua com o mesmo texto depois de o brief mudar.
- O código não prova quem respondeu.
- Se o anexo falhar depois de o estado ser gravado, a execução em curso pode seguir sem o texto da resposta, porque o coordenador relê o estado, acha-o igual ao esperado e continua; a pergunta só aparece na leitura inicial do lançamento seguinte (R10).

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E158",
  "title": "A resposta chega ao brief por código, e brief mudado por fora não executa sem nova revisão",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-15-2/",
  "constraints": [
    "Trabalhar só na árvore deste entregável; nenhuma tarefa edita docs/plans/roadmap-pos-2-15-2/.",
    "coordinator.js e plugins/productivity-tools/lib/ não mudam; SKILL.md do plan-coordinator não muda; nenhum teto de tamanho sobe; a versão do plugin não muda.",
    "O progress.json gravado é só o que applyEvent ou applyEvents calculam.",
    "O título anexado ao brief não contém dono, owner nem person.",
    "Comparação com a base usa git merge-base release/pos-2.15.2 HEAD, nunca main.",
    "Não há release.config.json; o portão de testes é G1: node --test \"plugins/**/*.test.mjs\" \".claude/hooks/*.test.mjs\" \"tools/**/*.test.mjs\". Nunca rodar a suíte inteira no WSL e no Windows ao mesmo tempo.",
    "Repositório público: nenhum caminho de pasta pessoal nem nome de projeto privado em código, teste ou documento."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "Resumos dos briefs, pergunta em read e next, e comando brief --accept",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/plan-coordinator/scripts/progress.mjs"
        ],
        "test": [
          "plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "briefDigest(text) -> hex",
        "writeFileAtomic(file, text)",
        "readDigests(stateFile) -> map|null",
        "writeDigests(stateFile, map)"
      ],
      "consumes": [],
      "covers": [
        "AC1",
        "AC4",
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
        "blast": 2,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node --test plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/plan-coordinator/workflow/slices.test.mjs plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs plugins/productivity-tools/scripts/copy-budget.test.mjs plugins/productivity-tools/scripts/independence.test.mjs plugins/productivity-tools/scripts/encoding.test.mjs tools/measure/sonda-e41-ac2b.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "git diff --quiet \"$(git merge-base release/pos-2.15.2 HEAD)\" -- plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/lib",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 2,
      "title": "apply anexa o texto da resposta ao brief",
      "deps": [
        1
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/plan-coordinator/scripts/progress.mjs"
        ],
        "test": [
          "plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "appendAnswers(stateFile, state, events)"
      ],
      "consumes": [
        {
          "task": 1,
          "sig": "briefDigest(text) -> hex"
        },
        {
          "task": 1,
          "sig": "writeFileAtomic(file, text)"
        },
        {
          "task": 1,
          "sig": "readDigests(stateFile) -> map|null"
        },
        {
          "task": 1,
          "sig": "writeDigests(stateFile, map)"
        }
      ],
      "covers": [
        "AC1",
        "AC4",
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
        "blast": 2,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node --test --test-name-pattern 'E158' plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs plugins/productivity-tools/skills/plan-coordinator/workflow/slices.test.mjs plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs plugins/productivity-tools/scripts/copy-budget.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "git diff --quiet \"$(git merge-base release/pos-2.15.2 HEAD)\" -- plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/lib",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 3,
      "title": "Referências do coordenador (valores de answer, briefs e comando brief)",
      "deps": [
        1,
        2
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/plan-coordinator/references/delegation-protocol.md",
          "plugins/productivity-tools/skills/plan-coordinator/references/state.md"
        ],
        "test": []
      },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": [
        "AC2",
        "AC3"
      ],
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
          "cmd": "grep -c 'Step status' plugins/productivity-tools/skills/plan-coordinator/references/delegation-protocol.md",
          "expect": "exit 0"
        },
        {
          "cmd": "grep -c 'digests.json' plugins/productivity-tools/skills/plan-coordinator/references/state.md",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/plan-coordinator/scripts/prose-budget.test.mjs plugins/productivity-tools/skills/plan-coordinator/workflow/slices.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs plugins/productivity-tools/scripts/encoding.test.mjs plugins/productivity-tools/scripts/independence.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "git diff --quiet \"$(git merge-base release/pos-2.15.2 HEAD)\" -- plugins/productivity-tools/skills/plan-coordinator/SKILL.md",
          "expect": "exit 0"
        }
      ]
    }
  ],
  "evidence": [
    {
      "ac": "AC1",
      "kind": "test",
      "command": "grep -c 'E158' plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs && node --test --test-name-pattern 'E158' plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "test",
      "command": "grep -c 'Step status' plugins/productivity-tools/skills/plan-coordinator/references/delegation-protocol.md",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC3",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/plan-coordinator/scripts/prose-budget.test.mjs plugins/productivity-tools/skills/plan-coordinator/workflow/slices.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC4",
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
      "question": "Qual o formato e a chave do arquivo de resumos dos briefs?",
      "decision": "briefs/digests.json com {\"algorithm\":\"sha256-lf\",\"briefs\":{\"T1.md\":\"<hex>\",...}}, chaveado pelo nome do arquivo de brief, sha256 em hexadecimal sobre o texto em LF.",
      "basis": "R1 da spec: um rerun herda o mesmo arquivo de brief (progress-state.mjs:648-649).",
      "alternative": "Mapa por número de passo.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Em que ordem apply e brief --accept gravam estado, brief e resumo?",
      "decision": "progress.json com writeState, depois o brief (temporário e rename), por último digests.json. Recusa ou concurrent-change não grava nada.",
      "basis": "R2 da spec: uma recusa não pode deixar texto anexado.",
      "alternative": "Gravar o brief primeiro e desfazer na recusa.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Qual o título fixo anexado antes do texto da resposta?",
      "decision": "Uma linha em branco e '## Texto recebido em answers (T<n>, valor <value|rerun>, <data ISO>): origem não conferida', seguida de linha em branco e do texto literal.",
      "basis": "R3 da spec e REQ-041.",
      "alternative": "Título em inglês.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Quando a conferência dos briefs roda e o que conta como diferença?",
      "decision": "Só com digests.json presente, plano inalterado e sem pergunta do plano; confere os passos fora de pass e skip; brief ausente no disco ou sem entrada conta como diferente.",
      "basis": "R4 da spec.",
      "alternative": "Conferir sempre e ignorar briefs ausentes.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "O que acontece com um estado sem digests.json em apply e em brief --accept?",
      "decision": "apply anexa o texto e não cria digests.json; brief --accept cria digests.json a partir do conteúdo atual de todos os briefs dos passos.",
      "basis": "R5 da spec e REQ-043.",
      "alternative": "Recusar brief --accept sem digests.json.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "Qual o texto da pergunta quando um brief difere do resumo?",
      "decision": "'briefs mudados fora da CLI: T<a>, T<b>...; confira o texto e rode progress.mjs brief <progress.json> --step <n> --accept para cada um (passo externo refaz revisão prévia e autorização), depois relance sem answers', listando até 5 passos e o total quando houver mais.",
      "basis": "R6 da spec: a pergunta vai no read assinado e precisa ser curta.",
      "alternative": "Listar todos os passos com os resumos esperados.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R7",
      "question": "apply atualiza o resumo quando o brief já tinha sido mudado à mão antes do anexo?",
      "decision": "Não. Anexa o texto, mas só atualiza a entrada se o brief de antes do anexo conferia com ela; senão a pergunta continua até brief --accept.",
      "basis": "Atualizar o resumo aceitaria em silêncio a edição manual, contra REQ-042; a spec descreve a atualização no caso do brief íntegro.",
      "alternative": "Atualizar sempre depois do anexo.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R8",
      "question": "brief --accept de um passo cujo arquivo de brief é dividido com outro passo anula a revisão de quais passos?",
      "decision": "Aplica card-changed a todo passo externo pending ou skip-manual que usa o mesmo arquivo, num único applyEvents.",
      "basis": "Depois de um rerun, o passo antigo e o novo dividem o brief (progress-state.mjs:648-649); aceitar pelo número do antigo limparia a pergunta e deixaria o novo com revisão e autorização de um texto anterior.",
      "alternative": "Aplicar só ao passo nomeado.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R9",
      "question": "O que fazer com um digests.json presente mas ilegível ou fora do formato?",
      "decision": "Tratar como mapa vazio: todo passo aberto conta como diferente; brief --accept regrava o arquivo só com a entrada aceita.",
      "basis": "Um arquivo corrompido não pode desligar a conferência nem aceitar os outros briefs de uma vez.",
      "alternative": "Tratar como ausente, sem conferência.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R10",
      "question": "O que apply responde se o anexo falhar depois de o estado já estar gravado?",
      "decision": "Remover de digests.json a entrada do brief cujo anexo falhou e sair 2 com mensagem no stderr dizendo que o progress.json foi gravado e o texto não foi anexado; o estado não é desfeito.",
      "basis": "R2 fixa o estado primeiro. A saída 2 sozinha não para a execução: o checkWrite do coordinator.js (1416-1434) relê o estado, acha-o igual ao esperado e segue. Sem a entrada, o brief conta como diferente (R4) e a leitura inicial do lançamento seguinte pergunta (coordinator.js:1699); a execução em curso ainda pode rodar o passo sem o texto, risco registrado na nota final, porque coordinator.js não muda.",
      "alternative": "Responder sucesso com um aviso.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R11",
      "question": "Como dividir o trabalho em tarefas?",
      "decision": "Três tarefas em série: resumos, conferência e comando brief; anexo em apply; referências.",
      "basis": "As duas primeiras editam os mesmos arquivos e a segunda consome os auxiliares da primeira; a documentação descreve o comportamento já pronto.",
      "alternative": "Uma só tarefa de código mais a de documentação.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R12",
      "question": "O que brief --accept faz quando um passo externo com revisão ou autorização não pode ser anulado agora e ainda pode ser lançado?",
      "decision": "Recusa com saída 1 e código external-not-voidable, sem gravar estado nem resumo, quando algum passo externo que usa o arquivo aceito tem preLaunchReview ou authorized preenchido e status fora de pending e skip-manual (anuláveis) e fora de launched, review-owed, pass, skip e stopped (nunca relançam). A mensagem manda restaurar o texto do brief ou aceitá-lo quando o passo estiver pending.",
      "basis": "card-changed só aceita pending e skip-manual (progress-state.mjs:620-630). Um passo externo waiting-manual conserva revisão e autorização (psMarkDependentsWaiting, progress-state.mjs:250-254, só troca o status) e volta a pending por release ou quando o passo anterior se resolve; atualizar só o resumo deixaria o brief novo rodar com a revisão e a autorização antigas, contra REQ-042. Os demais status não voltam a pending num passo externo: falha, revisão e portões levam a stopped (progress-state.mjs:398-399, 411-413, 429-430, 516-517, 550-551) e o rerun cria passo novo sem revisão.",
      "alternative": "Atualizar só o resumo, como nos status que nunca relançam.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
