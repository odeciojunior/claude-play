# Plano E111 -- Espera em fatias no capture.mjs

Spec: `spec.md` desta pasta. O trabalho fica em `plugins/productivity-tools/scripts/capture.mjs` e no teste dele. `capture.mjs` produz a evidência assinada da entrega: as tarefas 1 a 3 têm raio de impacto alto (`blast` 2).

## Regras para os testes novos

Valem para as tarefas 1 a 3, no fim de `capture.test.mjs`, sem editar os testes atuais.

- Auxiliares atuais: `capture.test.mjs:18-52`; padrão assíncrono: `capture.test.mjs:400-418`; constante `WIN`: `capture.test.mjs:1142`.
- Todo teste que destaca processo usa `{ skip: WIN }` e um ambiente sem `PT_CAPTURE_DETACH`. Os testes que dependem da identidade em `/proc` também são pulados sem `/proc/self/stat`.
- Um auxiliar com `try/finally` encerra tudo o que o teste criou, mesmo quando falha: lê cada `job.json` do repositório temporário e os arquivos de pid gravados pelos comandos, envia `SIGKILL` ao grupo e ao pid de trabalhador e comando (ignorando `ESRCH`), mata os processos isca e só então apaga o repositório.
- Segunda guarda, para a implementação quebrada: todo `run --wait-max` passa `--total-max` de no máximo 30, todo comando lento termina sozinho em no máximo 60 s e grava o próprio pid num arquivo, e todo `spawnSync` do teste tem `timeout` de 20000 ms.
- "Processo não existe mais" quer dizer `process.kill(pid, 0)` lançar `ESRCH` ou `/proc/<pid>/stat` mostrar estado `Z` (zumbi de um init que não colhe). Confere por consulta repetida até `deadlineAt + 10 s` (no AC2) ou até 10 s depois da ação (C5, segunda camada, varredura); nunca por uma pausa fixa seguida de uma única leitura.
- O auxiliar de limpeza só sinaliza pid maior que 1, diferente de `process.pid` e cujo grupo não é o grupo do runner (`pgrp` lido em `/proc`). Pids de `job.json` montado à mão nunca são sinalizados por ele. Como reserva para o trabalhador que não chegou a gravar o próprio pid, ele também encerra todo processo cujo `/proc/<pid>/cmdline` contém o caminho do repositório temporário.
- Sem rede e sem porta. A soma dos testes novos fica em cerca de 15 s.

## Tarefas

### Tarefa 1: Função comum de conclusão, --wait-max e wait

Primeiro passo, sem mudar comportamento: extrair `capture.mjs:599-624` para `finishRun({ opts, cmd, requested, result, treeHash, durationMs, evidence, platform }) -> { code, line }`, chamada pelo caminho bloqueante (`capture.mjs:595-598`). Rodar `capture.test.mjs` inteiro sem editar teste e ver passar.

Depois, os testes (vermelho primeiro):

- AC1: comando `node -e` que dorme cerca de 4 s; `run --wait-max 1` sai 3 com o envelope sem `digest`, com `error`, e `checkCapture` (`lib/plan-digest.mjs:251-265`) o recusa; `wait` em laço até a linha assinada, aceita por `checkCapture` com o mesmo `nonce` e `cmdDigest`, byte a byte igual ao `<seq>-line.json`; repetir o `wait` imprime a mesma linha.
- Comando rápido com `run --wait-max 60` devolve a linha assinada direto, com o exit do comando (o limite alto evita falha por máquina carregada; o retorno sai assim que `result.json` aparece).
- C1 (id desconhecido), C2 (`nonce` que não confere; `task` diferente cai em id desconhecido), `result.json` adulterado (sai 1, com `error`, sem `digest`).
- C3: `--wait-max` 0, 281 e `1.5`; `--total-max` 0 e 86401. Saída 2, com o `error` citando a opção e a faixa, e sem pasta `pt-evidence/<task>`. No mesmo teste, `--wait-max 280 --total-max 86400` com `PT_CAPTURE_DETACH=0` e comando rápido é aceito e devolve a linha assinada. Este roda em toda plataforma.
- C4: `PT_CAPTURE_DETACH=0` e `platform: 'win32'` injetada (padrão de `capture.test.mjs:608-625` para o `cwd`) devolvem a linha assinada e não criam `job-*`. Roda em toda plataforma.

Implementação:

- `parseArgs` (`capture.mjs:73-93`): `--wait-max` (1 a 280) e `--total-max` (1 a 86400, padrão 3600), só dígitos, erro por `UsageError`.
- `runCapture` (`capture.mjs:581-625`): sem `--wait-max`, no win32 ou com `env.PT_CAPTURE_DETACH === '0'`, o caminho de hoje. Senão, depois da varredura (`capture.mjs:593`), criar `pt-evidence/<task>/job-<id>/` (12 hex de `randomBytes`), gravar `job.json` com `{ id, nonce, task, flags, cmd, cwd, startedAt, deadlineAt }` e lançar `process.execPath <capture.mjs> __worker <pasta>` com `detached: true`, `stdio: 'ignore'`, `env` recebido e `unref()`. A criação da pasta repete em `ENOENT`, como `saveEvidence` (`capture.mjs:487-495`). Destaca só fora do win32, com `PT_CAPTURE_DETACH` diferente de `'0'` e com `<procRoot>/self/stat` legível (`procRoot` injetável em `runCapture`, padrão `/proc`). Sem isso bloqueia como no C4. Teste: `procRoot` apontando para uma pasta vazia devolve a linha assinada sem `job-*`. O `reapJob` sem identidade legível não sinaliza nada: antes de `deadlineAt + 10 s` devolve `running`, depois devolve `lost`.
- `__worker` é tratado só no bloco `isMain` (`capture.mjs:640-644`) por uma função assíncrona `runWorker(jobDir)`; `runCapture` continua síncrona. O trabalhador grava em `job.json` `worker: { pid, start }`, lança o comando destacado (`findBash`/`spawnPlan`, mesmo `childEnv` de `capture.mjs:587`), grava `command: { pid, start }`, junta stdout e stderr com o limite `MAX_BUFFER` por fluxo (estourou: encerra o grupo do comando, como o `spawnSync` de hoje), calcula `treeHash` e `durationMs` como em `capture.mjs:594-598`, chama `finishRun` e grava `result.json` `{ code, line }`. Depois de o pai lançar o trabalhador, só o trabalhador escreve em `job.json`. Toda gravação de `job.json` e `result.json` é arquivo temporário seguido de `rename`. `start` é o campo 22 de `/proc/<pid>/stat`, lido depois do último `)`; `null` quando não dá para ler.
- Erro de uso dentro do trabalhador (programa não encontrado): `result.json` recebe `{ code: 2, line }` com o mesmo JSON do caminho bloqueante.
- `awaitJob(jobDir, { waitMs, command }) -> { code, line }`: laço síncrono com `Atomics.wait` de 250 ms. Com `result.json`: confere que a linha parseia, `digest` válido (regra de `capture.mjs:126-127`), `nonce` e `task` iguais aos de `job.json` e `cmdDigest === commandDigest(job.cmd)`, e `result.code === line.exit` (fora o `code` 2); confere, devolve a linha gravada e o exit; não confere, sai 1 com `error` sem `digest`. A única exceção é o `code` 2 com linha de erro sem `digest`, repassada como está. Vencido o limite: `{ tool: 'capture', command, nonce, task, id, running: true, waitedMs, error: 'still running: node capture.mjs wait --id <id> --nonce <n> --task <t> [--cwd <dir>]' }`, exit 3, sem `digest` e nunca gravado como `<seq>-line.json`.
- Subcomando `wait --id --nonce --task [--cwd] [--wait-max]` (padrão 240) por `parseFlags` (`capture.mjs:95-105`): `--id` fora de `^[0-9a-f]{12}$` é erro de uso (exit 2); pasta ausente ou `nonce`/`task` diferentes de `job.json` saem 1 com `{ tool, command: 'wait', nonce, task, id, error }`. No win32, `--cwd` msys é recusado como nos outros subcomandos.
- Cabeçalho (`capture.mjs:1-41`) e `USAGE` (`capture.mjs:56`, `:74`) citam `--wait-max`, `--total-max`, `wait`, os exits 3 e 4 e `PT_CAPTURE_DETACH=0`.

Os leitores `captureLine` (`roadmap-release.js:668-670`) e `checkCapture` já recusam o envelope por causa do `error`: nenhum `.js` nem lib muda.

### Tarefa 2: Prazo total e limpeza pelo id no trabalhador e no wait

Testes (vermelho primeiro):

- AC2, primeira camada: `run --wait-max 1 --total-max 2` de um comando que dorme 60 s e grava o próprio pid; sem chamar `wait`; depois do prazo o pid some (`ESRCH`) e o `wait` sai 4, com `error` de prazo, sem `digest`; `checkCapture` recusa; não existe `<seq>-line.json`.
- AC2, segunda camada: `run --wait-max 1 --total-max 3`; `SIGKILL` no `worker.pid` de `job.json`; o comando continua vivo; depois do prazo o `wait` o encerra e sai 4 com `error` de trabalhador perdido.
- Trabalhador vivo e parado (`SIGSTOP`) com `now` injetado 60 s à frente em `runCapture(['wait', ...])`: trabalhador e comando são encerrados, sem esperar 10 s reais.
- C6: pasta `job-*` montada à mão, prazo vencido e `worker.pid` de um processo que o teste lançou e já colheu (nunca um número fixo). Caso a: `command.pid` de uma isca destacada com `start` diferente. Caso b: `start` certo, mas sem ser líder. A isca do caso b é filha de um `bash` destacado (`bash -c 'node -e "<grava pid; dorme 30 s>" & wait'`), para que o grupo dela seja descartável e nunca o do runner. Nos dois casos a isca continua viva, `job.json` fica com `state: 'lost'` e `wait` sai 4 com `error`, sem `digest`. Repetir o caso a com `prune --task-prefix`: a isca continua viva e a pasta é apagada.
- Zumbi: `job.json` montado à mão com `worker.pid` de um zumbi (`bash -c 'node -e "<grava pid>" & exec sleep 20'`, destacado), `command` de uma isca destacada com `start` certo e prazo no futuro. `wait` encerra a isca e sai 4 com `worker gone`. Pulado sem `/proc/self/stat`.

Implementação:

- `runWorker`: temporizador em `deadlineAt`. Ao vencer, `process.kill(-pid, 'SIGTERM')` no grupo do comando e `SIGKILL` 5 s depois (antes, se o grupo já sumiu); no win32, `taskkill /PID <pid> /T /F`. Grava `state: 'killed'`, `reason: 'deadline'`, não grava linha assinada nem `result.json` e termina o processo, mesmo que um descendente fora do grupo segure os pipes. O temporizador é cancelado no `close` do comando. Depois do `close` o trabalhador não envia sinal. Comando encerrado por sinal (`code` null) vira exit 1, como o `spawnSync` de hoje.
- `procIdentity(pid) -> { state, pgrp, start } | null` lê `/proc/<pid>/stat`.
- `reapJob(jobDir, { now, force, procRoot }) -> 'done' | 'running' | 'killed' | 'lost'`: com `result.json`, `done`; com `state` já gravado, devolve o mesmo. O trabalhador está perdido quando o processo não existe, é zumbi ou tem outro `start`; sem `worker` em `job.json`, só depois de 10 s de `startedAt`. Age quando o trabalhador está perdido, quando `now()` passa de `deadlineAt` mais 10 s ou com `force`. Antes de agir relê `result.json` e `job.json`. Só grava `state` em `job.json` depois de o trabalhador estar ausente, zumbi, com outro `start` ou encerrado. O trabalhador relê `job.json` antes de cada gravação e não sobrescreve um `state` já gravado. Sem identidade legível vale a regra da Tarefa 1 (`procRoot`).
- Sinal externo: para cada pid gravado, só sinaliza `-pid` se o processo existir, tiver `pgrp` igual ao pid e o mesmo `start`; um único `SIGKILL` no grupo, trabalhador antes do comando. Se o comando gravado não confere ou não dá para ler, nada é enviado a ele e o estado é `lost`. Um trabalhador ainda vivo que não confere (mesmo `start`, sem ser líder do grupo) não é sinalizado e dá `lost`. Trabalhador ausente ou zumbi sem `command` gravado dá `killed`.
- `awaitJob` chama `reapJob` a cada volta. `killed` ou `lost` saem 4 com `{ tool, command, nonce, task, id, error }`, sem `digest`: `total deadline expired: process killed`, `worker gone: process killed; run again without --wait-max` ou, para `lost`, `process identity not confirmed: nothing signalled to it; run again without --wait-max`. O motivo fica em `job.json`, e um `wait` repetido imprime o mesmo `error`.
- Cabeçalho de `capture.mjs`: descrever o prazo total e os três estados.

### Tarefa 3: Limpeza dos trabalhos pelo run e pelo prune

Testes (vermelho primeiro):

- C5: `run --wait-max 1 --total-max 30` de comando que dorme 60 s; `prune --task-prefix` da tarefa; o pid do comando e o do trabalhador somem, a pasta é apagada e a linha do `prune` mantém os campos atuais com `digest` válido.
- Varredura do `run`: trabalho com trabalhador morto por `SIGKILL` e prazo vencido numa tarefa; um `run` comum, sem `--wait-max`, em outra tarefa encerra o comando.
- Um trabalho vivo com prazo no futuro não é tocado por um `run` de outra tarefa.

Implementação:

- `runPrune` (`capture.mjs:244-248`): antes do `rmSync` de cada pasta, `reapJob(jobDir, { now, force: true })` em cada `job-*` sem `result.json`. A pasta é apagada em qualquer estado. O ramo `--older-than` não muda.
- `runCapture`: logo depois da varredura de 14 dias (`capture.mjs:593`), fora do win32, `reapJob` sem `force` nos `job-*` de todas as pastas de `pt-evidence` com `deadlineAt` vencido, sem `result.json` e sem `state`. Pasta ou `job.json` ilegível é pulado: a limpeza nunca derruba a captura. A linha do `run` não muda. Cada `reapJob` da varredura fica num `try/catch`, gravações incluídas. Um erro não muda a linha, o exit nem o tempo além da leitura.
- Cabeçalho de `capture.mjs` (`:19-31`): o `prune --task-prefix` encerra trabalhos vivos; o `run` limpa os vencidos.

### Tarefa 4: Sonda local do destacamento no WSL

Executada pelo orquestrador na worktree, depois do commit da Tarefa 3. São quatro chamadas de Bash separadas, em primeiro plano, sem `run_in_background`, sem encadear passos e fora do `capture run`. Registrar se o Bash da sessão roda em sandbox.

0. `node plugins/productivity-tools/scripts/capture.mjs prune --task-prefix E111-sonda`.
1. `date +%s.%N; node plugins/productivity-tools/scripts/capture.mjs run --nonce E111-sonda --task E111-sonda --wait-max 1 -- node -e "setTimeout(()=>{},20000)"; echo exit=$?; date +%s.%N`. Esperado: exit 3, o envelope e a chamada inteira abaixo de 5 s.
2. Logo em seguida, noutra chamada: `cat "$(git rev-parse --absolute-git-dir)/pt-evidence/E111-sonda/job-<id>/job.json"` e `ps -o pid,pgid,sid,stat,etimes,args -p <worker.pid>,<command.pid>`. Esperado: os dois vivos, com `pgid = pid`.
3. Passados pelo menos 20 s, noutra chamada: `node plugins/productivity-tools/scripts/capture.mjs wait --nonce E111-sonda --task E111-sonda --id <id> --wait-max 60`. Sobreviveu se sair 0 com a linha assinada.
4. Repetir o passo 0.

Se o passo 1 passar de 5 s, ou o passo 2 não mostrar o trabalhador, ou o passo 3 sair 4, o destacamento não serve no WSL, e valem a DEC-018 e a D12.

O relatório da tarefa traz o registro literal das saídas dos passos 1 a 3 e o ambiente (WSL, com ou sem sandbox). Não rodar a sonda pelo `bash.exe` do Git Bash a partir do WSL; Git Bash e contêiner ficam em `needsPerson` (H1).

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E111",
  "title": "Espera em fatias no capture.mjs",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-10-4/",
  "constraints": [
    "Execução em worktree própria sobre release/pos-2.10.4; a integração vem depois do E115, que só muda um comentário em capture.mjs.",
    "Gates de pré-integração em docs/plans/pos-2-10-4-pre-merge-gates.json.",
    "Repositório público: nenhum dado pessoal, credencial ou caminho de máquina no código, nos testes ou nos commits.",
    "A linha do run sem --wait-max não muda (campos, digest e exit); os testes atuais de capture.test.mjs passam sem edição.",
    "Não mudar roadmap-release.js, coordinator.js, lib/plan-digest.mjs, agents/implementer.md, versão do plugin, README.md nem nota de versão (REQ-003, DEC-020, DEC-042).",
    "O envelope ainda rodando e os de erro saem sem digest, com error, e nunca viram <seq>-line.json.",
    "capture.mjs continua autônomo: importa só node:, ../lib/plan-digest.mjs e ./test-extract.mjs.",
    "Testes que criam processos encerram tudo o que criam, mesmo quando falham, e passam no Linux em contêiner sem rede e no Windows (onde --wait-max é ignorado).",
    "Fora dos gates não rodar a suíte completa do repositório: só os arquivos de teste listados nas tarefas."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "Função comum de conclusão, --wait-max e wait",
      "deps": [],
      "files": {
        "create": [],
        "modify": ["plugins/productivity-tools/scripts/capture.mjs"],
        "test": ["plugins/productivity-tools/scripts/capture.test.mjs"]
      },
      "writes": [],
      "produces": [
        "finishRun({ opts, cmd, requested, result, treeHash, durationMs, evidence, platform }) -> { code, line }",
        "runWorker(jobDir) -> Promise<void>",
        "awaitJob(jobDir, { waitMs, command }) -> { code, line }"
      ],
      "consumes": [],
      "covers": ["AC1", "C1", "C2", "C3", "C4"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 1, "reasoning": 2, "blast": 2, "verifiability": 0 },
      "checks": [
        { "cmd": "node --test plugins/productivity-tools/scripts/capture.test.mjs", "expect": "exit 0" },
        { "cmd": "node --test plugins/productivity-tools/scripts/copy-budget.test.mjs plugins/productivity-tools/scripts/pre-merge.test.mjs", "expect": "exit 0" },
        { "cmd": "node --test plugins/productivity-tools/scripts/encoding.test.mjs plugins/productivity-tools/scripts/independence.test.mjs", "expect": "exit 0" }
      ]
    },
    {
      "n": 2,
      "title": "Prazo total e limpeza pelo id no trabalhador e no wait",
      "deps": [1],
      "files": {
        "create": [],
        "modify": ["plugins/productivity-tools/scripts/capture.mjs"],
        "test": ["plugins/productivity-tools/scripts/capture.test.mjs"]
      },
      "writes": [],
      "produces": [
        "procIdentity(pid) -> { state, pgrp, start } | null",
        "reapJob(jobDir, { now, force, procRoot }) -> 'done' | 'running' | 'killed' | 'lost'"
      ],
      "consumes": [
        { "task": 1, "sig": "runWorker(jobDir) -> Promise<void>" },
        { "task": 1, "sig": "awaitJob(jobDir, { waitMs, command }) -> { code, line }" }
      ],
      "covers": ["AC2", "C6"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 1, "reasoning": 2, "blast": 2, "verifiability": 1 },
      "checks": [
        { "cmd": "node --test plugins/productivity-tools/scripts/capture.test.mjs", "expect": "exit 0" },
        { "cmd": "node --test plugins/productivity-tools/scripts/encoding.test.mjs plugins/productivity-tools/scripts/independence.test.mjs", "expect": "exit 0" }
      ]
    },
    {
      "n": 3,
      "title": "Limpeza dos trabalhos pelo run e pelo prune",
      "deps": [2],
      "files": {
        "create": [],
        "modify": ["plugins/productivity-tools/scripts/capture.mjs"],
        "test": ["plugins/productivity-tools/scripts/capture.test.mjs"]
      },
      "writes": [],
      "produces": [],
      "consumes": [
        { "task": 2, "sig": "reapJob(jobDir, { now, force, procRoot }) -> 'done' | 'running' | 'killed' | 'lost'" }
      ],
      "covers": ["AC2", "C5"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 0, "reasoning": 1, "blast": 2, "verifiability": 0 },
      "checks": [
        { "cmd": "node --test plugins/productivity-tools/scripts/capture.test.mjs", "expect": "exit 0" },
        { "cmd": "node --test plugins/productivity-tools/scripts/copy-budget.test.mjs plugins/productivity-tools/scripts/pre-merge.test.mjs", "expect": "exit 0" },
        { "cmd": "node --test plugins/productivity-tools/scripts/encoding.test.mjs plugins/productivity-tools/scripts/independence.test.mjs", "expect": "exit 0" },
        { "cmd": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools", "expect": "exit 0" }
      ]
    },
    {
      "n": 4,
      "title": "Sonda local do destacamento no WSL",
      "deps": [3],
      "files": { "create": [], "modify": [], "test": [] },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": ["AC1"],
      "testFirst": { "exempt": "verificação: sonda do recurso pronto, sem mudar código" },
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": true,
      "score": { "ambiguity": 0, "reasoning": 0, "blast": 0, "verifiability": 1 },
      "checks": [
        { "cmd": "node plugins/productivity-tools/scripts/capture.mjs prune --task-prefix E111-sonda", "expect": "exit 0" },
        { "cmd": "node plugins/productivity-tools/scripts/capture.mjs run --nonce E111-sonda --task E111-sonda --wait-max 1 -- node -e \"setTimeout(()=>{},20000)\"", "expect": "exit 3" },
        { "cmd": "node plugins/productivity-tools/scripts/capture.mjs prune --task-prefix E111-sonda", "expect": "exit 0" }
      ]
    }
  ],
  "evidence": [
    {
      "ac": "AC1",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/scripts/capture.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/scripts/capture.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    }
  ],
  "rulings": [
    {
      "id": "R7",
      "question": "Como se chama a função comum e onde mora o trabalhador?",
      "decision": "finishRun no próprio capture.mjs; o trabalhador é o subcomando interno __worker do mesmo arquivo, tratado só no bloco isMain; runCapture continua síncrona.",
      "basis": "A spec recomenda o mesmo arquivo; a linha concluída usa a mesma rotina do caminho bloqueante (capture.mjs:599-624).",
      "alternative": "Um arquivo vizinho para o trabalhador.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R8",
      "question": "Em que língua saem os error dos envelopes novos?",
      "decision": "Em inglês nos envelopes de espera, prazo, trabalhador perdido e identidade; os erros de uso continuam em português.",
      "basis": "A spec já dá os textos em inglês; os UsageError de capture.mjs são em português.",
      "alternative": "Tudo em português.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R9",
      "question": "Quem grava o pid do trabalhador e o que vale antes de ele aparecer?",
      "decision": "O próprio trabalhador grava worker e command em job.json; sem worker gravado, só é dado como perdido 10 s depois de startedAt.",
      "basis": "Um só escritor em job.json depois do lançamento evita que pai e trabalhador sobrescrevam um ao outro; o arranque do node leva menos que a folga.",
      "alternative": "O pai grava o pid do trabalhador num arquivo separado.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R10",
      "question": "Que sinal a limpeza externa envia e como trata cada pid?",
      "decision": "Depois de conferir a identidade, um único SIGKILL no grupo, trabalhador antes do comando; cada pid é conferido sozinho, e comando gravado que não confere (inclusive ausente) deixa o estado lost.",
      "basis": "Um SIGTERM seguido de SIGKILL exigiria nova conferência e poderia deixar membros do grupo vivos depois da saída do líder; a spec proíbe sinal sem identidade confirmada.",
      "alternative": "SIGTERM, espera de 5 s, nova conferência e SIGKILL.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R11",
      "question": "O que o wait faz com um erro de uso que aconteceu dentro do trabalhador?",
      "decision": "result.json com code 2 e linha de erro sem digest é repassada como está, com exit 2.",
      "basis": "Mantém a paridade com o run bloqueante (capture.mjs:600-602 e :626-628) e a linha sem digest não passa por resultado.",
      "alternative": "Tratar como linha inválida e sair 1.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R12",
      "question": "Qual o campo command dos envelopes e o que vale para --total-max sem --wait-max?",
      "decision": "Os envelopes levam o subcomando chamado (run ou wait); --total-max sem --wait-max é validado e ignorado.",
      "basis": "run e wait dividem o mesmo laço de espera; o run sem --wait-max não muda.",
      "alternative": "Recusar --total-max sozinho com exit 2.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R13",
      "question": "Como o trabalho se divide e como se testa o limite de 10 s sem esperar?",
      "decision": "A extração entra como primeiro passo da tarefa 1; prazo e limpeza na tarefa 2; run e prune na tarefa 3; sonda na tarefa 4. O caso do trabalhador vivo além do prazo usa SIGSTOP e now injetado.",
      "basis": "A extração sozinha não tem teste vermelho; a injeção de now já existe em runCapture (capture.mjs:574) e mantém os testes novos em cerca de 15 s.",
      "alternative": "Uma tarefa separada só para a extração e um teste que espera os 10 s.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": [
    {
      "id": "H1",
      "kind": "data",
      "what": "Resultado da sonda no Git Bash (sessão do Claude Code no Windows) e numa sessão dentro de contêiner: run --wait-max 1 numa chamada de Bash e wait noutra devolvem a linha assinada?",
      "why": "O executor roda no WSL e não alcança o Bash de uma sessão no Windows nem em contêiner; sem o resultado, o win32 continua bloqueando como hoje.",
      "blocking": false,
      "workaround": "win32 ignora --wait-max e bloqueia como hoje; no contêiner, PT_CAPTURE_DETACH=0 força o bloqueio e o wait detecta trabalhador perdido."
    }
  ]
}
```
