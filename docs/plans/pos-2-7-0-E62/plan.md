# Plano E62 -- Preflight com avisos certos e teste de processos estável

Spec: `spec.md` (mesma pasta). Raiz de trabalho: o worktree do branch `e/pos-2.7.0-E62`. As referências R1 a R5 "da spec" são os rulings da spec; os do plano estão no bloco de dados.

Caminhos usados abaixo, todos sob `plugins/productivity-tools/skills/roadmap-release/`:

- `scripts/verify-run.test.mjs` (tarefas 1 e 2)
- `scripts/preflight.mjs` (tarefas 3 e 4)
- `scripts/preflight.test.mjs` (tarefa 3)
- `references/operator.md` (tarefa 4)

Os critérios AC4 e AC5 são de revisão humana: o plano não registra aceite. A revisão e a citação no log do roadmap acontecem fora das tarefas.

## Tarefas

### Tarefa 1: Funções de espera e de encerramento conferido no teste de processos

Só `scripts/verify-run.test.mjs`. `verify-run.mjs` não muda.

1. Escrever primeiro o teste com fakes, sem `skip` de plataforma, com nome iniciado por `E62 procs:`. `sleep` não espera de verdade e `now` é um relógio falso que avança `stepMs` por volta. Casos:
   - `alive` diz vivo nas três primeiras consultas: `waitGone` consulta ao menos quatro vezes e devolve `true`;
   - `createdOf` só é consultado quando `alive` diz presente: com `alive` lançando `ESRCH` já na primeira consulta, `waitGone` devolve `true` e o `createdOf` falso não é chamado;
   - só `ESRCH` conta como sumido: com `alive` sempre lançando um erro de código `EPERM` e `createdOf` devolvendo a data registrada, `waitGone` devolve `false` no prazo;
   - `createdOf` devolve outra data para o mesmo PID: `true` antes do prazo;
   - `createdOf` devolve `null` com `alive` sempre vivo, e também `created` nulo: `false` no prazo, sem `true` imediato;
   - `endIfSame` chama o `kill` falso uma vez com exatamente `(pid, created)` e devolve o que ele devolveu (`true` e `false`); com `created` nulo, `undefined` ou `NaN` não chama `kill` e devolve `false`;
   - `createdOf` com um `run` falso cuja saída não é JSON: `null`, sem lançar.
2. Escrever o teste só para Windows, nome `E62 procs: on Windows ...`, declarado com `{ skip: process.platform !== 'win32' }` como os testes E33 de `procs`: cria o próprio processo com `spawn(process.execPath, ['-e', 'setInterval(()=>{},1000)'])`, lê a data com `createdOf` e confere que é um número finito; `killIfSame(pid, created + 1)` devolve `false` e `process.kill(pid, 0)` não lança; `killIfSame(pid, created)` devolve `true` e `waitGone(pid, created)` devolve `true`. O `finally` encerra o processo só pelo `ChildProcess` do próprio teste (`exitCode` e `signalCode` nulos antes do `kill()`).
3. Rodar o arquivo e ver os dois testes falharem porque as funções não existem.
4. Acrescentar as funções ao lado dos testes E33 de `procs`, com as assinaturas de `produces`:
   - `waitGone`: prazo de relógio `now() + timeoutMs`, padrões `now = Date.now`, `timeoutMs = 10000`, `stepMs = 100` (R1 da spec). A cada volta `alive(pid)` vem primeiro (padrão `process.kill(pid, 0)`, e o `alive` injetado segue o mesmo contrato: retorna quando o processo existe e lança quando não consegue) e só um erro de código `ESRCH` conta como sumido, qualquer outro conta como presente; `createdOf(pid)` só é consultado quando `alive` diz presente; reaproveitado só quando `created` e a data atual são dois números finitos e diferentes; data `null` ou `created` nulo não encerram a espera.
   - `createdOf`: `powershell.exe -NoProfile -Command` com `Get-CimInstance Win32_Process -Filter 'ProcessId=<pid>' | Select-Object ProcessId,CreationDate | ConvertTo-Json -Compress`, lido com `parseCimProcs` de `./verify-run.mjs`, tudo dentro de `try`/`catch`; exceção, saída vazia, PID ausente ou data ilegível dão `null`.
   - `endIfSame`: sem número finito em `created` não chama `kill` e devolve `false`; com ele, chama `kill(pid, created)` e devolve o resultado. Padrão: `killIfSame`.
   - `killIfSame`: um único processo PowerShell, chamado por `spawnSync` com os argumentos em array, sem shell. O script lê `$p = Get-CimInstance Win32_Process -Filter 'ProcessId=<pid>'` e converte a data com `[DateTimeOffset]::new($p.CreationDate).ToUnixTimeMilliseconds()` (corte para milissegundos, sem arredondar), nesta forma: `if ($p -and <data cortada> -eq <created>) { try { Stop-Process -Id <pid> -Force -ErrorAction Stop; 'killed' } catch { 'kept' } } else { 'kept' }`. A guarda `$p -and` é necessária (`[DateTimeOffset]::new($null)` dá erro), e sem `-ErrorAction Stop` o script imprimiria `killed` mesmo com o `Stop-Process` falhando. Devolve `true` só com status 0 e stdout aparado igual a `killed`; processo ausente, data diferente ou erro dão `false`. Só interpolar no script `pid` inteiro e `created` finito (R5 da spec).
5. Rodar o arquivo e ver passar.
6. Commit: `test(productivity-tools): E62 espera e encerramento conferido no teste de procs`.

### Tarefa 2: Usar a espera e o encerramento conferido nos dois testes Windows de procs

Só `scripts/verify-run.test.mjs`, nos dois testes existentes, sem renomear nenhum.

1. No teste `E33 procs: on Windows a live listener reached only through its ancestor...`:
   - declarar as datas fora do `try`, para o `finally` enxergar;
   - logo depois que o pai imprime os PIDs, ler com `createdOf` as datas de `childPid` e de `grandPid` (as duas leituras primeiro) e então um `assert.ok(Number.isFinite(...))` para cada uma, com mensagem que cita o PID e diz que, sem data, ele não é morto e pode ficar órfão;
   - trocar o `setTimeout(res, 500)` e o auxiliar `gone` por `waitGone(pid, created)` para cada PID, mantendo as mensagens atuais de `assert.ok`;
   - no `finally`, encerrar na ordem neto, filho, pai: `endIfSame` para o neto, `endIfSame` para o filho e só depois `parent.kill()` com a guarda atual de `exitCode` e `signalCode`. Nenhum `process.kill` direto em `childPid` ou `grandPid`.
2. No teste `E33 procs: on Windows a listener on ::1 is found through its ancestor and ended` (R2 da spec): ler a data de `childPid` com `createdOf` logo após ler o PID, conferir que é finita, e no `finally` trocar o `process.kill(childPid)` por `endIfSame(childPid, data)` antes de `parent.kill()`.
3. Não mexer na espera "let the child's command line settle" do teste E32 de ponta a ponta.
4. Experimento descartável, não commitado: no primeiro teste, pôr um assert que falha de propósito depois do registro das datas e antes de `runProcs` (antes do `taskkill`), com os PIDs e as datas do pai, do filho e do neto na mensagem (a data do pai é lida com `createdOf` só para o experimento). Rodar só esse teste com `--test-name-pattern "reached only through its ancestor"` e conferir que ele falha por esse assert. Depois conferir cada processo com `Get-CimInstance Win32_Process -Filter 'ProcessId=N'`, comparando a data de criação (cortada para milissegundos) com a da mensagem: o esperado é que nenhum PID exista com a mesma data. Se algum sobrar com a mesma data, encerrá-lo com `killIfSame(pid, data)` (foi criado pela própria tarefa; a função não é exportada, então chamá-la por um trecho temporário) e tratar o experimento como reprovado: corrigir a limpeza e repetir. Não encerrar processo que a tarefa não criou. Retirar o assert e todo trecho temporário e conferir no `git diff` que nada disso ficou.
5. Rodar o arquivo inteiro e ver passar.
6. Commit: `test(productivity-tools): E62 teste de procs espera o processo sumir e não mata PID reaproveitado`.

### Tarefa 3: Rótulo da cópia medida no aviso de clone

`scripts/preflight.mjs` e `scripts/preflight.test.mjs`.

1. Testes primeiro, em `preflight.test.mjs`:
   - os auxiliares `differs` e `loadedCopy` ganham o rótulo da cópia como parâmetro. Com `local copy`, o trecho carregado é: `clone` -> `the clone copy <clone>`; `cache` -> `the installed cache copy (not measured here)`; `both` -> `either copy (not confirmed): <clone> or the installed cache copy`. Com `cache copy`, os textos de hoje;
   - os testes E45 T4 que usam `cloneFixture` (arquivo medido fora do cache) passam a esperar `local copy`, inclusive o trecho literal do caso `cache` no teste do clone de 524289 bytes; o segundo aviso, `...; launching by name loads the cache copy`, continua igual; nenhum nome de teste muda;
   - teste novo `E62 AC2: ...`: arquivo medido fora do cache, `loadedByName` em `clone`, `cache` e `both`; nenhum aviso sobre o clone contém `cache copy <wfPath>` e o aviso é exatamente o texto com `differs from the local copy <wfPath>`. No mesmo teste, o caso C3: `workflowPath` explícito fora do cache com `trackerFrom` dentro de `plugins/cache/mk/productivity-tools/9.9.9/` (com o stub do tracker) e clones em dois marketplaces mede só o de `mk` e usa `local copy`;
   - teste novo `E62 AC3: ...`: sob o `userBase` falso, `plugins/cache/mk/productivity-tools/9.9.9/` com `skills/roadmap-tracker/scripts/roadmap.mjs` e `skills/roadmap-release/workflow/roadmap-release.js`; `trackerFrom` em `skills/roadmap-release/scripts` dessa pasta e `workflowPath: null` explícito; clone diferente em `plugins/marketplaces/mk`. O aviso é exatamente `... differs from the cache copy <wfPath> (...)` e, com `loadedByName: 'cache'`, termina em `launching by name loads the cache copy <wfPath>`.
2. Rodar o arquivo: o teste AC2 e os E45 T4 ajustados falham; o teste AC3 já passa, porque guarda o comportamento de hoje.
3. Em `preflight.mjs`, `checkMarketplaceClones` aplica a `wfPath` a mesma expressão de pasta de versão do cache hoje aplicada a `trackerFrom` (uma expressão só, usada nos dois lugares; R3 da spec). Fora do cache o rótulo é `local copy` e os trechos carregados são os do item 1 (R4 da spec); dentro do cache, os textos de hoje. A escolha dos marketplaces medidos continua por `trackerFrom`. Não mudar `LOADED_BY_NAME`, as mensagens de erro de tamanho nem o aviso de excesso de tamanho do clone.
4. Rodar o arquivo e ver passar.
5. Commit: `fix(productivity-tools): E62 aviso de clone só chama de cache copy a cópia do cache`.

### Tarefa 4: Documentar a medida antecipada e alinhar o comentário do runToken

`references/operator.md` e `scripts/preflight.mjs`. `workflow/roadmap-release.js` é só lido: nenhuma linha muda (DEC-011).

1. Em `operator.md`, seção "Known limits", substituir a frase "The `releaseBranch` of `roadmap.config.json` arrives through the discovery, so pass `targetBranch` to measure before it." por texto em inglês que diga:
   - o `releaseBranch` só no `roadmap.config.json` não liga a medida antecipada na primeira execução, porque chega pela descoberta, que roda depois dela;
   - para medir antes da descoberta, passar `targetBranch` em args ou pôr `releaseBranch` no `release.config.json`;
   - quando o resultado final ainda tem entregáveis a retomar, os `resumeArgs` dele trazem `targetBranch` (o alvo já resolvido), então uma retomada com esses `resumeArgs` liga a medida antecipada mesmo quando a primeira execução não ligou, e mede todos os portões de novo;
   - os `resumeArgs` da parada `unfinished-merge` e os `resumeWith` das ações do operador repetem os args recebidos e só trazem `targetBranch` se ele já veio neles;
   - o mesmo vale para os `resumeArgs` das demais paradas anteriores ao resultado final: medida antecipada inválida, `dry-run` ou seleção vazia, orçamento de tokens abaixo do mínimo, falha do preflight e baseline inválida ou vermelha.
   O resto do parágrafo (as condições em que nada é medido cedo) fica como está, e a frase "A resume never uses the Workflow cache" também. `config.md` não muda.
2. Conferir cada afirmação em `workflow/roadmap-release.js`: o `resumeArgs` padrão de `mkResult` (perto da linha 1625), `PRE_TARGET` (perto da 1766), a parada da medida antecipada inválida (perto da 1895), a parada `unfinished-merge` (1996 a 1998), as paradas por seleção, orçamento, preflight e baseline (perto das linhas 2000 a 2108), `resumeArgs` (perto da 3417), a ação do alvo em outro worktree (perto da 3421) e `finalResume`.
3. Em `preflight.mjs`, reescrever o comentário acima de `const runToken` em `runPreflight`: o workflow põe o token na sua primeira chamada de agente, que é a medida antecipada quando ela roda e senão a leitura da descoberta, de modo que uma retomada lê o git de novo. Alinhar ao comentário de `roadmap-release.js` perto da linha 1610 e ao cabeçalho do mesmo arquivo. Só o comentário muda.
4. Rodar os checks (os três arquivos de teste que cobrem os dois arquivos alterados).
5. Commit: `docs(productivity-tools): E62 ativação e retomada da medida antecipada`.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E62",
  "title": "Preflight com avisos certos e teste de processos estável",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-7-0/",
  "constraints": [
    "Não mudar nenhuma linha de plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js (DEC-011).",
    "Não mudar verify-run.mjs; as funções novas de espera e encerramento vivem só em verify-run.test.mjs.",
    "Não mudar o valor de LOADED_BY_NAME nem as mensagens de erro de tamanho.",
    "Não renomear testes existentes nem apagar teste algum.",
    "Não mexer no teste instável discover --page, na espera 'let the child's command line settle', em SKILL.md nem em config.md.",
    "Não subir versão em plugin.json nem em README.md (a versão sobe só na publicação).",
    "Não editar a pasta docs/plans/roadmap-pos-2-7-0/.",
    "Não rodar a suíte inteira: só os arquivos de teste listados nos checks de cada tarefa.",
    "Nunca encerrar processo que a tarefa não criou."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "Funções de espera e de encerramento conferido no teste de processos",
      "deps": [],
      "files": {
        "create": [],
        "modify": [],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/scripts/verify-run.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "waitGone(pid, created, { alive, createdOf, sleep, now, timeoutMs, stepMs }) -> Promise<boolean>",
        "createdOf(pid, { run }) -> number | null",
        "endIfSame(pid, created, { kill }) -> boolean",
        "killIfSame(pid, created) -> boolean"
      ],
      "consumes": [],
      "covers": [
        "AC1",
        "C1",
        "C2"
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
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/scripts/verify-run.test.mjs",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 2,
      "title": "Usar a espera e o encerramento conferido nos dois testes Windows de procs",
      "deps": [
        1
      ],
      "files": {
        "create": [],
        "modify": [],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/scripts/verify-run.test.mjs"
        ]
      },
      "writes": [],
      "produces": [],
      "consumes": [
        {
          "task": 1,
          "sig": "waitGone(pid, created, { alive, createdOf, sleep, now, timeoutMs, stepMs }) -> Promise<boolean>"
        },
        {
          "task": 1,
          "sig": "createdOf(pid, { run }) -> number | null"
        },
        {
          "task": 1,
          "sig": "endIfSame(pid, created, { kill }) -> boolean"
        }
      ],
      "covers": [
        "AC1",
        "C1",
        "C2"
      ],
      "testFirst": {
        "exempt": "só troca a espera e a limpeza dentro de testes existentes; os testes das funções entram na tarefa 1 e a limpeza é conferida por experimento descartável"
      },
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": {
        "ambiguity": 0,
        "reasoning": 1,
        "blast": 1,
        "verifiability": 1
      },
      "checks": [
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/scripts/verify-run.test.mjs",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 3,
      "title": "Rótulo da cópia medida no aviso de clone",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/scripts/preflight.mjs"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs"
        ]
      },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": [
        "AC2",
        "AC3",
        "C3"
      ],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": {
        "ambiguity": 0,
        "reasoning": 2,
        "blast": 0,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 4,
      "title": "Documentar a medida antecipada e alinhar o comentário do runToken",
      "deps": [
        3
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/references/operator.md",
          "plugins/productivity-tools/skills/roadmap-release/scripts/preflight.mjs"
        ],
        "test": []
      },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": [
        "AC4",
        "AC5"
      ],
      "testFirst": {
        "exempt": "só documentação e um comentário de código"
      },
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": {
        "ambiguity": 0,
        "reasoning": 1,
        "blast": 0,
        "verifiability": 1
      },
      "checks": [
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
          "expect": "exit 0"
        }
      ]
    }
  ],
  "evidence": [
    {
      "ac": "AC1",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/roadmap-release/scripts/verify-run.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC3",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC4",
      "kind": "human",
      "command": null,
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC5",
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
      "question": "Como o trabalho é dividido em tarefas e commits?",
      "decision": "Quatro tarefas, um commit cada: funções do teste de processos; uso delas nos dois testes Windows; rótulo do aviso de clone com os testes; documentação e comentário. A tarefa 4 depende da 3.",
      "basis": "Segue a ordem sugerida pela spec, separa o código novo que encerra processos da troca nos testes existentes e põe em série as duas tarefas que editam preflight.mjs.",
      "alternative": "Três tarefas, com o teste de processos inteiro numa só.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Quais nomes e pontos de injeção têm o encerramento atômico e a leitura da data de criação?",
      "decision": "killIfSame(pid, created) é o kill padrão de endIfSame, e createdOf aceita { run } (padrão spawnSync) para o teste com saída que não é JSON.",
      "basis": "A spec exige chamar o kill real no teste Windows e um createdOf cuja execução devolve texto inválido, o que pede um nome próprio e uma execução injetável.",
      "alternative": "Funções anônimas como valores padrão e um fake no lugar de createdOf inteiro, que não exercitaria o try/catch.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Quais testes a tarefa de documentação e comentário roda?",
      "decision": "preflight.test.mjs, workflow/docs.test.mjs e workflow/flow.test.mjs.",
      "basis": "docs.test.mjs e flow.test.mjs conferem o texto de operator.md, e preflight.test.mjs cobre preflight.mjs; a suíte inteira não é rodada.",
      "alternative": "Rodar só preflight.test.mjs, sem conferir os testes que leem operator.md.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Que pontuação de raciocínio recebem as tarefas que escrevem código novo (1 e 3)?",
      "decision": "reasoning 2 nas tarefas 1 e 3.",
      "basis": "A tarefa 1 escreve prazo, detecção de PID reaproveitado e script que encerra processo; a tarefa 3 muda a lógica do aviso e várias mensagens exatas esperadas. A política de roteamento do dono pede o tier padrão, não o mecânico, para escrever código novo.",
      "alternative": "reasoning 1, que roteia as duas para o tier mecânico.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Qual o contrato do alive injetado em waitGone?",
      "decision": "O mesmo de process.kill(pid, 0): retorna quando o processo existe e lança quando não consegue; só o erro de código ESRCH conta como sumido.",
      "basis": "A spec fixa process.kill(pid, 0) como padrão e só ESRCH como sumido; com esse contrato o teste com fakes exercita a regra dentro de waitGone, inclusive com EPERM.",
      "alternative": "Um alive booleano que trata o ESRCH dentro do valor padrão, fora do alcance do teste com fakes.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "O texto do operator.md cita só a parada unfinished-merge e as ações do operador entre os casos que não acrescentam targetBranch?",
      "decision": "Cita também as demais paradas anteriores ao resultado final, que devolvem os args recebidos como resumeArgs.",
      "basis": "No código, mkResult tem resumeArgs padrão igual aos args recebidos, e só o resultado final com entregáveis a retomar e a parada unfinished-merge o substituem, esta sem targetBranch; a revisão do plano recomendou mencionar.",
      "alternative": "Ficar só nos casos que a spec nomeia.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
