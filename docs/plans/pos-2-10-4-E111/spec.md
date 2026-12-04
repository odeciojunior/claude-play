# Spec E111 -- Espera em fatias no capture.mjs

## Intenção

Uma pausa de Bash acima de 5 min faz o agente reescrever o contexto inteiro (cerca de US$ 0,31 em sonnet com 125 mil tokens), enquanto uma consulta curta dentro do prazo do cache custa cerca de US$ 0,0125 (SRC-02, N22). O E110 tirou a suíte completa do revisor, mas a primeira pausa da suíte completa no implementador continua (REQ-010). Este card dá ao `capture.mjs` uma espera em fatias: `run --wait-max <s>` devolve, quando o comando passa do limite, um envelope "ainda rodando" com um id, e `wait --id` continua a espera, cada chamada abaixo de 5 min. O envelope nunca passa por resultado: sai sem `digest` e com `error`. Um prazo total e a limpeza pelo id impedem processo órfão.

Restrições que valem aqui: REQ-003 e DEC-020 (nenhum card antes do E119 muda `roadmap-release.js`, `coordinator.js` nem lib embutida neles); DEC-042 (a versão do plugin não sobe neste card); DEC-018 (se a sonda falhar em todos os ambientes, o `run` bloqueia como hoje e o card fecha pela D12 do plano).

## Escopo

Dentro:

- `plugins/productivity-tools/scripts/capture.mjs`: opções `--wait-max <s>` e `--total-max <s>` no `run`, subcomando `wait`, processo trabalhador destacado, prazo total com limpeza pelo id, e o `prune --task-prefix` encerrando trabalhos vivos das pastas que apaga.
- `plugins/productivity-tools/scripts/capture.test.mjs`: testes dos dois critérios e dos casos de borda abaixo.
- A sonda local sem custo de modelo, feita com o próprio recurso (um `run --wait-max` numa chamada de Bash, o `wait` noutra), no WSL, onde a entrega roda.

Fora:

- `agents/implementer.md` passar a usar `--wait-max` na suíte completa: fica com o E116 (dieta do implementador, que depende do E111 e já edita a seção `CAPTURE`, `agents/implementer.md:45-55`).
- Qualquer mudança em `roadmap-release.js`, `coordinator.js` ou `lib/plan-digest.mjs` (REQ-003, DEC-020).
- Versão do plugin, `README.md` e nota de versão (DEC-042).
- A medida das pausas acima de 300 s depois de publicar (E108).

O que não fazer:

- Não mudar a linha do `run` sem `--wait-max`: mesmos campos, mesmo `digest`, mesmo exit; os testes atuais continuam passando sem edição.
- Não assinar o envelope "ainda rodando" nem gravá-lo como `<seq>-line.json`.
- Não rodar a suíte completa do repositório durante a escrita desta spec nem fora do gate (porta fixa do sandbox em uso por uma execução paga).

## Desenho

**AC1 (comando lento, envelope sem digest, wait conclui a mesma linha).** O `parseArgs` (`capture.mjs:73-93`) ganha `--wait-max <s>` (inteiro de 1 a 280, R1) e `--total-max <s>` (inteiro de 1 a 86400, padrão 3600, R3); fora da faixa sai 2 pelo caminho de `UsageError` (`capture.mjs:626-628`). Sem `--wait-max`, o `runCapture` segue exatamente o caminho de hoje (`capture.mjs:581-625`, `spawnSync` na linha 596). Com `--wait-max`, depois de `validate`, do `rev-parse` e da varredura (`capture.mjs:582-593`), o processo cria `<git-dir>/pt-evidence/<task>/job-<id>/` (id de 12 hex de `randomBytes`, R2), grava `job.json` com `{id, nonce, task, flags, cmd, startedAt, deadlineAt}` e lança `process.execPath capture.mjs __worker <pasta do trabalho>` com `detached: true`, `stdio: 'ignore'` e `unref()`. O trabalhador lança o comando também destacado (grupo próprio), grava o pid do comando em `job.json`, junta stdout e stderr, calcula `treeHash` antes e depois e `durationMs` como hoje (`capture.mjs:594-598`) e monta a linha pela mesma rotina do caminho bloqueante: a parte de `capture.mjs:599-624` (erros de programa não encontrado, `saveEvidence` em `capture.mjs:487-520`, `buildLine` em `capture.mjs:534-572`, gravação de `<seq>-line.json`) é extraída numa função usada pelos dois caminhos, para a linha concluída ser a mesma, com o mesmo `cmdDigest` (que não depende dos flags, `capture.mjs:6`). Ao terminar, grava `result.json` com `{code, line}` por arquivo temporário e `rename`. O pai espera em laço síncrono (`Atomics.wait` de 250 ms) até `result.json` aparecer ou o `--wait-max` vencer: se aparecer, imprime a linha e sai com o exit do comando, igual ao `run` bloqueante; se vencer, imprime `{tool:'capture', command:'run', nonce, task, id, running:true, waitedMs, error:'still running: node capture.mjs wait --id <id> --nonce <n> --task <t> [--cwd <dir>]'}` sem `digest` e sai 3 (R4). O subcomando `wait --id <id> --nonce <n> --task <t> [--cwd <dir>] [--wait-max <s>]` (padrão 240) acha a pasta do trabalho, confere `nonce` e `task` contra `job.json` e faz a mesma espera; com `result.json` presente, e só depois de conferir que a linha parseia, tem `digest` válido, `nonce` e `task` iguais aos de `job.json` e `cmdDigest` igual a `commandDigest(job.cmd)` (senão sai 1 com `error` e sem `digest`), imprime a linha gravada, byte a byte igual ao `<seq>-line.json`, e sai com o exit do comando (repetir o `wait` imprime de novo a mesma linha). O envelope é recusado pelos dois leitores sem mudar o `.js`: `captureLine` exige `error === undefined` (`roadmap-release.js:668-670`) e `checkCapture` recusa `error` e `digest` errado (`lib/plan-digest.mjs:257` e `:262`). O cabeçalho de uso (`capture.mjs:1-41`) e as mensagens `USAGE` (`capture.mjs:56`, `:74`) passam a citar `--wait-max`, `--total-max` e `wait`. Teste: comando `node -e` que dorme cerca de 4 s, `run --wait-max 1` sai 3 com o envelope (sem `digest`, com `error`, `checkCapture` recusa), depois `wait` em laço até sair com a linha assinada que `checkCapture` aceita com o mesmo `nonce` e `cmdDigest`, igual ao `<seq>-line.json` da pasta; e um `run --wait-max 5` com comando rápido devolve a linha assinada direto, como o `run` sem a opção.

**AC2 (processo órfão encerrado pela limpeza do id no prazo total).** Duas camadas, ambas pelo id. Primeira: o próprio trabalhador arma um temporizador em `deadlineAt`; ao vencer, encerra o grupo do comando (`process.kill(-pid, 'SIGTERM')`, `SIGKILL` 5 s depois; no win32 `taskkill /PID <pid> /T /F`), grava `job.json` com `state: 'killed'` e não grava linha assinada. Segunda: se o trabalhador morreu (pid ausente ou zumbi), ou se passaram 10 s de `deadlineAt` sem `result.json`, o `wait` encerra o trabalhador e o grupo do comando pelos pids gravados em `job.json` e marca `killed`. Antes de qualquer sinal enviado fora do próprio trabalhador, confere a identidade. Junto de cada pid, `job.json` guarda o início do processo (`/proc/<pid>/stat`, campo 22). O `wait` e o `prune` só sinalizam `-pid` se o processo existir, for líder do próprio grupo (campo 5 igual ao pid) e tiver o mesmo início. Se não conferir ou não der para ler, não sinalizam nada, marcam `state: 'lost'` e saem 4 com `error`. Nos dois casos o `wait` imprime `{tool:'capture', command:'wait', nonce, task, id, error:'total deadline expired: process killed'}` (ou `'worker gone: process killed; run again without --wait-max'`) sem `digest`, e sai 4 (R4). O `prune --task-prefix`, antes do `rmSync` das pastas (`capture.mjs:247-248`), encerra pelo mesmo caminho os trabalhos sem `result.json` dessas pastas. O `run`, com ou sem `--wait-max`, logo depois da varredura de 14 dias, aplica a mesma segunda camada aos `job-*` de todas as tarefas de `pt-evidence` que têm `deadlineAt` vencido e não têm `result.json`. Teste: `run --wait-max 1 --total-max 2` de um comando que dorme 60 s e grava o próprio pid num arquivo; nenhum `wait` é chamado até o prazo vencer; depois do prazo o pid gravado não existe mais (`process.kill(pid, 0)` lança `ESRCH`) e o `wait` sai 4 com `error` e sem `digest`. Segundo teste: o trabalhador é morto com `SIGKILL` antes do prazo (pid em `job.json`), o comando continua; o `wait` depois do prazo o encerra pelo id. Os testes de destacamento correm fora do win32 (R5) e usam o padrão assíncrono já presente em `capture.test.mjs:400`, com os auxiliares de `capture.test.mjs:24-50`.

**Sonda.** Feita com o recurso pronto, sem script novo: numa chamada de Bash, `run --wait-max 1 -- node -e "setTimeout(()=>{},20000)"`; noutra, depois do fim da primeira, `wait`. Sobreviveu quando o `wait` devolve a linha assinada. O executor roda no WSL e registra o resultado no relatório da tarefa; Git Bash e contêiner são `needsPerson` não bloqueante (H1), sem BLQ: nada fica bloqueado (R5 cobre os dois ambientes) e a pergunta já está em "Questões em aberto" da estratégia. O executor não roda a sonda pelo `bash.exe` do Git Bash a partir do WSL: sem uma sessão do Claude Code no Windows ela não mede o fim da chamada de Bash da ferramenta. Onde o destacamento não sobrevive, o `wait` cai no caso "worker gone" do AC2 e encerra o que sobrou, com custo de uma reexecução.

## Casos de borda

Ver `edgeCases` no bloco: `wait` com id desconhecido, nonce que não confere, `--wait-max` fora da faixa, win32 e `PT_CAPTURE_DETACH=0`.

## Deixado para o plano

- Nome e assinatura da função extraída de `capture.mjs:599-624`, e se o trabalhador mora no mesmo arquivo (subcomando interno `__worker`, recomendado) ou num vizinho.
- Duração exata dos comandos lentos nos testes, mantendo a soma dos testes novos abaixo de cerca de 15 s.
- Texto exato das mensagens de `error` (em inglês, como as de `lib/plan-digest.mjs`, ou em português, como as de `capture.mjs`).
- Ordem das tarefas: extrair a função comum primeiro, sem mudar comportamento (testes atuais verdes), depois `--wait-max` e `wait`, depois prazo total e `prune`.

```json data
{
  "schema": "spec/1",
  "id": "E111",
  "title": "Espera em fatias no capture.mjs",
  "mode": "interactive",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dado um comando mais lento que o limite, quando a captura roda com wait-max, então devolve envelope sem digest e com error, e wait conclui a mesma linha {verify: test; evidence: node --test plugins/productivity-tools/scripts/capture.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dado um processo órfão, quando o prazo total vence, então a limpeza pelo id o encerra {verify: test; evidence: node --test plugins/productivity-tools/scripts/capture.test.mjs}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Qual a faixa aceita de --wait-max?",
      "decision": "Inteiro de 1 a 280 segundos no run e no wait; o wait usa 240 por padrão.",
      "basis": "Cada chamada de Bash precisa ficar abaixo de 5 min (REQ-010, N22 com 240); 20 s de folga cobrem o arranque do node, o git e a varredura.",
      "alternative": "Aceitar qualquer valor e confiar no agente para ficar abaixo de 300.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Onde mora o estado do trabalho em andamento e como é o id?",
      "decision": "Pasta job-<id> dentro de <git-dir>/pt-evidence/<task>/, com id de 12 hex aleatórios; job.json com pid e prazo, result.json com a linha final.",
      "basis": "Fica fora da árvore de trabalho (não muda o treeHash), sai junto com o prune da tarefa e com a varredura de 14 dias, e o wait já recebe --task e --nonce para conferir.",
      "alternative": "Pasta comum pt-evidence/jobs/ com id sequencial.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Qual o prazo total padrão e quem o aplica?",
      "decision": "--total-max com padrão de 3600 s, aplicado pelo trabalhador e, se ele morrer, pelo wait e pelo prune --task-prefix, sempre pelo pid gravado no job.json.",
      "basis": "Risco do card: processo de teste órfão, com guarda de prazo total e limpeza pelo id; a suíte completa deste repositório fica bem abaixo de uma hora.",
      "alternative": "Sem prazo padrão, só quando o agente passar --total-max.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Com que exit saem o envelope ainda rodando e o de prazo vencido?",
      "decision": "Ainda rodando sai 3; prazo vencido ou trabalhador perdido sai 4; os dois sem digest e com error.",
      "basis": "O exit 2 já significa uso ou ambiente errado (capture.mjs:41) e 0 ou 1 confundiriam com o exit do comando; o error faz captureLine e checkCapture recusarem sem mudar o .js.",
      "alternative": "Sair 2 com error, como os erros de uso.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "O que o run faz com --wait-max onde a sonda não confirmou que o processo destacado sobrevive?",
      "decision": "No win32 e com PT_CAPTURE_DETACH=0, --wait-max é aceito e ignorado: o run bloqueia como hoje e devolve a linha assinada. Fora do win32 destaca; se o destacamento não sobreviver, o wait detecta o trabalhador perdido e encerra o resto.",
      "basis": "N22: onde não sobreviver, o run bloqueia como hoje; a sonda do Git Bash ainda não foi feita e o executor roda no WSL.",
      "alternative": "Destacar em toda plataforma e depender só da detecção de trabalhador perdido.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "O implementer.md passa a usar --wait-max neste card?",
      "decision": "Não; o uso pelos agentes fica com o E116, que depende do E111 e já reescreve a seção CAPTURE do implementer.md.",
      "basis": "Os critérios do card cobrem só o capture.mjs e o E116 edita o mesmo trecho (agents/implementer.md:45-55); editar nos dois cards geraria conflito.",
      "alternative": "Acrescentar a regra ao implementer.md e um terceiro critério em agent-contracts.test.mjs.",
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
      "why": "O executor roda no WSL e não alcança o Bash de uma sessão no Windows nem em contêiner; sem o resultado, o win32 continua bloqueando como hoje (R5).",
      "blocking": false,
      "workaround": "win32 ignora --wait-max e bloqueia como hoje; no contêiner, PT_CAPTURE_DETACH=0 força o bloqueio e o wait detecta trabalhador perdido."
    }
  ],
  "externalEffects": [],
  "edgeCases": [
    {
      "id": "C1",
      "input": "wait com id que não existe na pasta da tarefa.",
      "expected": "Sai 1 com {tool:'capture', command:'wait', nonce, task, id, error} sem digest; nada é encerrado."
    },
    {
      "id": "C2",
      "input": "wait com nonce ou task diferentes dos gravados em job.json.",
      "expected": "Sai 1 com error sem digest e não imprime a linha do trabalho."
    },
    {
      "id": "C3",
      "input": "--wait-max 0, 281 ou não inteiro; --total-max fora de 1 a 86400.",
      "expected": "Sai 2 com o JSON de erro de uso; nada roda nem é gravado."
    },
    {
      "id": "C4",
      "input": "run com --wait-max no win32 ou com PT_CAPTURE_DETACH=0.",
      "expected": "Bloqueia como hoje e imprime a linha assinada, sem pasta job-<id>."
    },
    {
      "id": "C5",
      "input": "prune --task-prefix sobre uma tarefa com trabalho vivo.",
      "expected": "O grupo do comando é encerrado pelo pid do job.json antes de a pasta ser apagada."
    },
    {"id": "C6", "input": "wait ou prune depois do prazo com o pid de job.json reaproveitado por outro processo (início diferente) ou que não é líder de grupo.", "expected": "Nenhum sinal é enviado; job.json fica com state 'lost' e o wait sai 4 com error e sem digest."}
  ]
}
```
