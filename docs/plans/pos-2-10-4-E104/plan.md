# Plano E104 -- Linha de base da 2.10.4 no cenário fixo

As tarefas 1 a 6 são a Parte 1 da spec (higiene da #42, `targetBranch`, duração por fase): só `tools/measure` e seus testes, test-first, sem gasto, sem rede e sem tocar em `plugins/`. As tarefas 7 a 9 (configuração descartável, roteiro sem custo, lote pago) e o relatório são passos do orquestrador depois da Parte 1 integrada; o executor da Parte 1 não os roda.

Execução em modo Agent, em worktree própria a partir de `release/pos-2.10.4`; gates em `docs/plans/pos-2-10-4-pre-merge-gates.json`. O E103 anda em paralelo e remove o porte agy dentro de `plugins/`. As tarefas são sequenciais onde dividem arquivo. Num shell sem `node`, carregar o `nvm` antes.

## Tarefas

### Tarefa 1: Ambiente limpo no claude -p

Hoje `execEnv` (`tools/measure/run-batch.mjs:33`) repassa o ambiente inteiro e `defaultExec` (`tools/measure/run-batch.mjs:35-38`) não recebe a pasta de configuração.

Testes novos em `tools/measure/run-batch.test.mjs`, ao lado do teste da linha 951 (que continua valendo sem alteração), vistos falhar antes da mudança:

- `execEnv: nenhuma variável CLAUDE* ou ANTHROPIC* herdada chega ao claude e CLAUDE_CONFIG_DIR vem do argumento`: `base` com `CLAUDECODE`, `CLAUDE_CODE_SUBAGENT_MODEL`, `CLAUDE_EFFORT`, `CLAUDE_CONFIG_DIR` de outra pasta, `ANTHROPIC_API_KEY`, `ANTHROPIC_AUTH_TOKEN` e `anthropic_base_url` (valores fabricados); `CLAUDE_CONFIG_DIR` é o `resolve` do argumento; `base` não é alterado.
- `execEnv: CLAUDE_CODE_GIT_BASH_PATH herdado só passa no Windows`, com `platform` injetado.
- `runBatch: o claude -p das fases parada e retomada recebe a configDir que gera o ambiente limpo`: o `exec` injetado guarda as opções de cada chamada `claude`; nas duas chamadas `-p` da `parada-retomada`, `execEnv('claude', base, { configDir: opts.configDir })` sobre o `base` acima devolve o ambiente limpo com a pasta do lote.

Implementação: `execEnv(cmd, base = process.env, { configDir, platform = process.platform } = {})`. Para `claude`: copia de `base` sem chave que case com `/^(claude|anthropic)/i`, depois `CLAUDE_CONFIG_DIR: resolve(configDir)` quando houver `configDir`, `CLAUDE_CODE_GIT_BASH_PATH` de `base` só com `platform === 'win32'`, e `CLAUDE_ENV`. Outros comandos devolvem o próprio `base`. `defaultExec` aceita `configDir` nas opções e, para `claude` sem `configDir`, rejeita antes do `spawn` (nunca cai na configuração real). `runBatch` passa `configDir: opts.configDir` em todas as chamadas `exec('claude', ...)` (`tools/measure/run-batch.mjs:2473`, `:2575`, `:2580`).

### Tarefa 2: Entregável do lote por argumento

Testes em `tools/measure/lote-gate.test.mjs`: o ajudante `row` (linha 28) e a tabela montada à mão (linha 125) recebem o entregável por parâmetro; `lot` (linha 35) e `argvOf` (linha 556) passam a levar `entregavel`. Testes novos: `authorization: uma DEC do E53 é recusada quando o lote pede E104` e `main: sem --entregavel ou com valor fora de ^E\d+$ sai com código 2`.

Implementação: remover `DELIVERABLE` (`tools/measure/lote-gate.mjs:21`); `checkAuthorization({ decisionsText, id, commit, entregavel })` (`tools/measure/lote-gate.mjs:70-87`) compara a coluna Entregável com `entregavel`; `gate` (`:275`) repassa; `OPTIONS` ganha `'--entregavel': 'entregavel'` e `parseArgs` valida `^E\d+$` (`tools/measure/lote-gate.mjs:346-362`); atualizar o cabeçalho (`:4`) e `USAGE` (`:26`). O comentário de `LIMITS` (`:15-16`) passa a citar a DEC-025 do roadmap pós-2.10.4; os valores não mudam, e o título do teste da linha 109 fica como está.

### Tarefa 3: Subpasta ignorada e custo desconhecido no lote-gate

Testes novos em `tools/measure/lote-gate.test.mjs`:

- `uma subpasta sem o prefixo parada-retomada- com aggregate.json é parar e é nomeada sem caminho` (uma subpasta sem o prefixo e sem `aggregate.json` continua ignorada).
- `pasta incompleta sem private/transcripts/ tem custo desconhecido e é parar`: `usd` nulo, motivo com "sem pasta de transcrições".

Implementação: em `gate` (`tools/measure/lote-gate.mjs:280-287`), toda subpasta de `--out` fora do prefixo que contenha `aggregate.json` acrescenta um motivo de `parar` com só o nome dela. Em `costOfAllSubfolders` (`tools/measure/lote-gate.mjs:114-122`), sem a pasta `transcripts` devolve `{ usd: null, why: 'sem pasta de transcrições' }`; `item.costUsd` fica nulo e o motivo sai por `describeCost`.

### Tarefa 4: Sessões fora do resumo (extraSessions)

Testes novos:

- `tools/measure/run-batch.test.mjs`, `sessão nova fora do resumo é copiada para private/transcripts/<k>/ e o aggregate registra só a contagem`: variante `completo` com a opção `extraOn1` do `makeFake` (linha 97); `extraSessions` igual a 1, o `.jsonl` extra está na pasta, nenhum id no `aggregate.json`, `SHA256SUMS` confere; sem extra, o campo não aparece. Os usos de `extraOn1` com parada (linhas 1364, 3599, 3701) continuam contando a sessão como da parada.
- `tools/measure/lote-gate.test.mjs`, `válida com extraSessions soma o maior entre costUsd e o custo das transcrições`.

Implementação: em `runBatch`, tirar `sessionIds(opts.configDir)` (`tools/measure/run-batch.mjs:738-746`) antes de cada fase (hoje só com `watch`, `:2552`) e, depois dela, juntar os ids novos; no fim das fases, extras são os ids novos que não estão em `sessions`. `copyTranscripts` (`:768`) recebe `sessions` mais os extras (`:2612`). `sessions`, o extrator e `private/attempts.json` não mudam. A tentativa (qualquer status, inclusive `denied`) leva `extraSessions: <n>` só quando n > 0. No `lote-gate.mjs`, em `evaluateRun` (`tools/measure/lote-gate.mjs:249-256`), válida com `entry.extraSessions > 0` e os dois custos conhecidos usa `item.costUsd = max(entry.costUsd, cost.usd)`.

### Tarefa 5: targetBranch opcional na parada-retomada

Testes novos em `tools/measure/run-batch.test.mjs`:

- `--target-branch acrescenta o alvo aos dois prompts da parada-retomada`: os dois `claude -p` terminam em `run E5 {"targetBranch":"release/sandbox"}` e `resume E5 {"targetBranch":"release/sandbox"}`.
- `sem --target-branch os prompts ficam como hoje` (`run E5` e `resume E5` exatos).
- `parseCli lê --target-branch e a opção fora da parada-retomada é erro de uso`.

O texto acrescentado é, com um espaço antes, `{"targetBranch":"<branch>"}` (montado com `JSON.stringify`), a forma que a linha 49 do `SKILL.md` do roadmap-release na tag documenta.

Implementação: `makeScenario(dir, variant, { fromRun, suite, presentFn, coordinatorFixture, targetBranch })` (`tools/measure/make-scenario.mjs:403`, prompts em `:456-458`) lança erro para `targetBranch` em outra variante; o CLI do mesmo arquivo (`:525-547`) aceita `--target-branch` e o cita no uso. No `run-batch.mjs`: `parseCli` e `USAGE` (`tools/measure/run-batch.mjs:2833-2863`) e o cabeçalho ganham a opção; `runBatch` lança `UsageError` antes de criar pastas quando a variante não é `parada-retomada` e repassa `targetBranch` ao `scenarioFn` (`:2493`).

### Tarefa 6: Duração por fase no aggregate.json

Teste novo em `tools/measure/run-batch.test.mjs`, `parada-retomada registra phases.parada.durationMs e phases.retomada.durationMs`: os dois são números não negativos, a soma é o `duration_ms` da execução inteira em `private/metrics/1/metrics.json`, `retomada` é o de `private/metrics/1/resume/metrics.json`, e a variante `completo` não leva `phases`.

Implementação: o extrator soma a duração por sessão (`tools/measure/session-metrics.mjs:325`, `:379`). A primeira chamada (`tools/measure/run-batch.mjs:2684-2693`) mede todas as sessões e a segunda (`:2723-2732`) só as da retomada; então `retomada` é o `duration_ms` da segunda e `parada` é o da primeira menos o da segunda. Se qualquer um for nulo, o que depende dele fica nulo. Depois de ler a retomada, a tentativa passa a levar `phases: { parada: { durationMs }, retomada: { durationMs } }` (via `extra()`, `:2508-2511`, o que cobre a válida e a inválida por `resumeRunValidity`). O número de chamadas ao extrator não muda. Último check: a suíte inteira de `tools/`.

### Tarefa 7: Superpowers fixo na configuração descartável

Passo do orquestrador, depois da Parte 1 integrada. A pasta da configuração descartável fica fora do repositório e vem em `E104_CONFIG_DIR`. Ela repete a do E53: `superpowers` na mesma versão e commit (os do `aggregate.json` ou do relatório do E53, `docs/reports/2026-11-28-E53-linha-de-base-parada-retomada.md`) e `disableClaudeAiConnectors: true`; o login é a cópia da DEC-032, só com o token de acesso, em arquivo de modo 600. Instalar o plugin é o efeito externo X2 (download pela rede). Antes de instalar, ler o que `readSuperpowers` (`tools/measure/run-batch.mjs:155`) devolve para a pasta; com a versão e o commit do E53 já presentes, não instalar. Sem commit.

### Tarefa 8: Roteiro de conferências sem custo

Passo do orquestrador no Bash, na release branch, nesta ordem; qualquer item vermelho para tudo antes do gasto. Variáveis, todas com pastas fora do repositório: `E104_CONFIG_DIR` (tarefa 7), `E104_WT_TAG` (worktree da tag, ainda inexistente), `E104_LOTE` (pasta do lote, vazia) e `E104_CONF` (pasta da conferência, ainda inexistente).

- (a) `node --test "tools/**/*.test.mjs"` verde.
- (b) `git worktree add --detach "$E104_WT_TAG" productivity-tools--v2.10.4`; `readPluginDir` (`tools/measure/run-batch.mjs:121-135`) sobre `$E104_WT_TAG/plugins/productivity-tools` devolve versão `2.10.4` e commit `e08340c8246317be92d7fb8f809f7f016ba71830`.
- (c) `claude plugin validate` sobre a mesma pasta.
- (d) cenário montado em `$E104_CONF` com `--target-branch release/sandbox`: os dois prompts levam o alvo e o `docs/plans/roadmap-sandbox/release.config.json` do sandbox tem `install` vazio.
- (e) `run-batch.mjs` importa na árvore de trabalho (carrega `load-pure.mjs`, `make-sandbox.mjs` e `verify-run.mjs`).
- (f) num ambiente sem `CLAUDE*` nem `ANTHROPIC*`, `claude --version` (anotar a versão) e `claude auth status` (sessão autenticada) com a configuração descartável. É a sonda barata do lote. Sem login, parar e recopiar o token (DEC-032).
- (g) `lote-gate.mjs` sobre `$E104_LOTE` com a DEC-031: `pode-seguir` e `nextMaxBudgetUsd` `3.00`.

### Tarefa 9: Lote pago de três execuções válidas

Passo do orquestrador, só com o roteiro inteiro verde (efeito externo X1, DEC-025 e DEC-031). Uma execução por vez: o `lote-gate.mjs` do item (g) precisa dizer `pode-seguir` logo antes, e o `--max-budget-usd` é o `nextMaxBudgetUsd` que ele devolveu:

`node tools/measure/run-batch.mjs --variant parada-retomada --runs 1 --work <fora> --out "$E104_LOTE" --config-dir "$E104_CONFIG_DIR" --permission-mode bypassPermissions --model opus --ratify between --plugin-dir "$E104_WT_TAG/plugins/productivity-tools" --target-branch release/sandbox --max-budget-usd <nextMaxBudgetUsd>`

O `--out` é a própria pasta do lote: o `run-batch.mjs` cria dentro dela `parada-retomada-<carimbo>` (ruling R3). Execução acima de US$ 6, acumulado no teto ou custo desconhecido dão `parar` e voltam ao delegado. Nunca contornar falha de login com `claude setup-token`, `ANTHROPIC_API_KEY` ou `CLAUDE_CODE_OAUTH_TOKEN`. Ao terminar, a cópia de login é apagada. Nada da configuração, do trabalho ou do lote é commitado.

## Depois do lote: relatório

Passo do orquestrador: `docs/reports/<data>-E104-linha-de-base-2-10-4.md`, com o conteúdo do "Critério AC2, o relatório" da spec, revisado por um opus delegado, que confere também a ausência de nomes de projeto e caminhos. `extraSessions` ausente numa tentativa conta como zero.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E104",
  "title": "Linha de base da 2.10.4 no cenário fixo",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-10-4/",
  "constraints": [
    "Não mudar nenhum arquivo em plugins/ nem os arquivos do porte agy (E103 em paralelo).",
    "Nas tarefas 1 a 8, não rodar run-batch.mjs, run-baseline.mjs nem run-trigger.mjs com claude -p real; os testes usam exec falso.",
    "Não editar a pasta do roadmap.",
    "Nenhuma credencial, id de sessão real ou caminho pessoal em arquivo do repositório.",
    "Cada tarefa termina com os testes dela passando."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "Ambiente limpo no claude -p",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "tools/measure/run-batch.mjs"
        ],
        "test": [
          "tools/measure/run-batch.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "execEnv(cmd, base, { configDir, platform }) -> env"
      ],
      "consumes": [],
      "covers": [
        "AC1"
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
          "cmd": "node --test tools/measure/run-batch.test.mjs",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 2,
      "title": "Entregável do lote por argumento",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "tools/measure/lote-gate.mjs"
        ],
        "test": [
          "tools/measure/lote-gate.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "lote-gate.mjs --entregavel <Ennn>"
      ],
      "consumes": [],
      "covers": [
        "AC1"
      ],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": {
        "ambiguity": 0,
        "reasoning": 0,
        "blast": 1,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node --test tools/measure/lote-gate.test.mjs",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 3,
      "title": "Subpasta ignorada e custo desconhecido no lote-gate",
      "deps": [
        2
      ],
      "files": {
        "create": [],
        "modify": [
          "tools/measure/lote-gate.mjs"
        ],
        "test": [
          "tools/measure/lote-gate.test.mjs"
        ]
      },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": [
        "AC1",
        "C1",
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
        "blast": 1,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node --test tools/measure/lote-gate.test.mjs",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 4,
      "title": "Sessões fora do resumo (extraSessions)",
      "deps": [
        1,
        3
      ],
      "files": {
        "create": [],
        "modify": [
          "tools/measure/run-batch.mjs",
          "tools/measure/lote-gate.mjs"
        ],
        "test": [
          "tools/measure/run-batch.test.mjs",
          "tools/measure/lote-gate.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "aggregate.json attempts[].extraSessions"
      ],
      "consumes": [],
      "covers": [
        "AC1"
      ],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": {
        "ambiguity": 1,
        "reasoning": 1,
        "blast": 1,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node --test tools/measure/run-batch.test.mjs tools/measure/lote-gate.test.mjs",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 5,
      "title": "targetBranch opcional na parada-retomada",
      "deps": [
        4
      ],
      "files": {
        "create": [],
        "modify": [
          "tools/measure/make-scenario.mjs",
          "tools/measure/run-batch.mjs"
        ],
        "test": [
          "tools/measure/run-batch.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "run-batch.mjs --target-branch <branch>",
        "makeScenario(dir, variant, { targetBranch })"
      ],
      "consumes": [],
      "covers": [
        "AC1"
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
          "cmd": "node --test tools/measure/run-batch.test.mjs tools/measure/make-scenario.test.mjs",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 6,
      "title": "Duração por fase no aggregate.json",
      "deps": [
        5
      ],
      "files": {
        "create": [],
        "modify": [
          "tools/measure/run-batch.mjs"
        ],
        "test": [
          "tools/measure/run-batch.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "aggregate.json attempts[].phases.{parada,retomada}.durationMs"
      ],
      "consumes": [],
      "covers": [
        "AC1"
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
          "cmd": "node --test tools/measure/run-batch.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test \"tools/**/*.test.mjs\"",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 7,
      "title": "Superpowers fixo na configuração descartável",
      "deps": [
        6
      ],
      "writes": [],
      "produces": [],
      "consumes": [],
      "locks": [],
      "noCommit": true,
      "files": {
        "create": [],
        "modify": [],
        "test": []
      },
      "covers": [
        "X2"
      ],
      "testFirst": {
        "exempt": "efeito externo roda uma vez: não há execução vermelha antes da verde"
      },
      "external": true,
      "externalDedupe": "lê o superpowers instalado na configuração descartável; com a versão e o commit do E53 já presentes, não instala",
      "score": {
        "ambiguity": 1,
        "reasoning": 0,
        "blast": 1,
        "verifiability": 1
      },
      "checks": [
        {
          "cmd": "node -e \"import('./tools/measure/run-batch.mjs').then((m) => console.log(JSON.stringify(m.readSuperpowers(process.env.E104_CONFIG_DIR))))\"",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 8,
      "title": "Roteiro de conferências sem custo",
      "deps": [
        7
      ],
      "writes": [],
      "produces": [],
      "consumes": [],
      "locks": [],
      "noCommit": true,
      "files": {
        "create": [],
        "modify": [],
        "test": []
      },
      "covers": [
        "C1",
        "C4"
      ],
      "testFirst": {
        "exempt": "verificação: só roda conferências sem custo, sem mudar código"
      },
      "external": false,
      "externalDedupe": null,
      "score": {
        "ambiguity": 0,
        "reasoning": 1,
        "blast": 0,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node --test \"tools/**/*.test.mjs\"",
          "expect": "exit 0"
        },
        {
          "cmd": "git worktree add --detach \"$E104_WT_TAG\" productivity-tools--v2.10.4",
          "expect": "exit 0"
        },
        {
          "cmd": "node -e \"import('./tools/measure/run-batch.mjs').then((m) => { const p = m.readPluginDir(process.argv[1]); console.log(p.version, p.commit); process.exit(p.version === '2.10.4' && p.commit === 'e08340c8246317be92d7fb8f809f7f016ba71830' ? 0 : 1); })\" \"$E104_WT_TAG/plugins/productivity-tools\"",
          "expect": "exit 0"
        },
        {
          "cmd": "claude plugin validate \"$E104_WT_TAG/plugins/productivity-tools\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node tools/measure/make-scenario.mjs \"$E104_CONF\" --variant parada-retomada --target-branch release/sandbox",
          "expect": "exit 0; os dois prompts levam release/sandbox"
        },
        {
          "cmd": "node -e \"process.exit(JSON.parse(require('node:fs').readFileSync(process.env.E104_CONF + '/docs/plans/roadmap-sandbox/release.config.json', 'utf8')).install === '' ? 0 : 1)\"",
          "expect": "exit 0"
        },
        {
          "cmd": "env $(env | grep -oiE '^(CLAUDE|ANTHROPIC)[^=]*' | sed 's/^/-u /') CLAUDE_CONFIG_DIR=\"$E104_CONFIG_DIR\" claude --version",
          "expect": "exit 0"
        },
        {
          "cmd": "env $(env | grep -oiE '^(CLAUDE|ANTHROPIC)[^=]*' | sed 's/^/-u /') CLAUDE_CONFIG_DIR=\"$E104_CONFIG_DIR\" claude auth status",
          "expect": "exit 0; sessão autenticada"
        },
        {
          "cmd": "node tools/measure/lote-gate.mjs --out \"$E104_LOTE\" --commit e08340c8246317be92d7fb8f809f7f016ba71830 --autorizacao DEC-031 --entregavel E104 --decisions docs/plans/roadmap-pos-2-10-4/decisions.md",
          "expect": "exit 0; pode-seguir com nextMaxBudgetUsd 3.00"
        }
      ]
    },
    {
      "n": 9,
      "title": "Lote pago de três execuções válidas",
      "deps": [
        8
      ],
      "writes": [],
      "produces": [],
      "consumes": [],
      "locks": [],
      "noCommit": true,
      "files": {
        "create": [],
        "modify": [],
        "test": []
      },
      "covers": [
        "AC2",
        "X1",
        "C2"
      ],
      "testFirst": {
        "exempt": "efeito externo roda uma vez: não há execução vermelha antes da verde"
      },
      "external": true,
      "externalDedupe": "antes de cada execução o lote-gate lê as pastas já gravadas no lote; só pode-seguir libera, e fechar ou parar não lança outra",
      "score": {
        "ambiguity": 1,
        "reasoning": 1,
        "blast": 2,
        "verifiability": 1
      },
      "checks": [
        {
          "cmd": "node --test tools/measure/run-batch.test.mjs tools/measure/lote-gate.test.mjs",
          "expect": "exit 0; cobre R4, R5 e R6"
        },
        {
          "cmd": "node -e \"import('./tools/measure/make-scenario.mjs').then(async (m) => { const s = await m.makeScenario(process.env.E104_CONF + '-r2', 'parada-retomada', { targetBranch: 'release/sandbox' }); console.log(s.prompts.join('\\n')); process.exit(s.prompts.every((p) => p.endsWith('{\\u0022targetBranch\\u0022:\\u0022release/sandbox\\u0022}')) ? 0 : 1); })\"",
          "expect": "exit 0; texto do targetBranch (R2)"
        },
        {
          "cmd": "node tools/measure/lote-gate.mjs --out \"$E104_LOTE\" --commit e08340c8246317be92d7fb8f809f7f016ba71830 --autorizacao DEC-031 --entregavel E104 --decisions docs/plans/roadmap-pos-2-10-4/decisions.md",
          "expect": "exit 3; fechar com 3 válidas, lidas um nível abaixo da pasta do lote (R2, R3)"
        }
      ]
    }
  ],
  "evidence": [
    {
      "ac": "AC1",
      "kind": "test",
      "command": "node --test tools/measure/run-batch.test.mjs tools/measure/lote-gate.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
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
      "question": "Como o roteiro, o lote pago e o relatório (AC2, X1, X2) entram no plano?",
      "decision": "Tarefas 7 a 9 são passos do orquestrador, depois da Parte 1 integrada, com X1 e X2 em tarefas externas e o roteiro como sonda sem custo antes do lote; o relatório fica em prosa e AC2 com evidência humana.",
      "basis": "Quem chamou deixa esses passos com o orquestrador; a plan/1 exige tarefa externa para cada efeito externo e cobertura dos casos de borda.",
      "alternative": "Dar também ao relatório uma tarefa própria do executor da Parte 1.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Qual DEC o roteiro passa em --autorizacao e qual o texto do targetBranch?",
      "decision": "DEC-031, já registrada com o SHA e o teto; o prompt ganha o sufixo JSON {\"targetBranch\":\"release/sandbox\"}.",
      "basis": "DEC-031 em decisions.md cita e08340c8 e US$ 18 para o E104; a linha 49 do SKILL.md na tag documenta essa forma.",
      "alternative": "Pedir o alvo em frase livre no prompt.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Que pasta vai em --out do run-batch no lote?",
      "decision": "A própria pasta do lote, a mesma do --out do lote-gate, e não uma subpasta parada-retomada-<carimbo> escrita à mão.",
      "basis": "runBatch já cria <out>/<variante>-<carimbo> (tools/measure/run-batch.mjs:2468) e o lote-gate lê o aggregate.json um nível abaixo do --out; o caminho do comando da spec aninharia duas vezes e daria pasta incompleta.",
      "alternative": "Usar literalmente --out <fora>/parada-retomada-<carimbo> do desenho da spec.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "De onde sai a duração da parada, se a primeira chamada do extrator mede a tentativa inteira?",
      "decision": "parada = duration_ms da tentativa inteira menos o da retomada, sem terceira chamada ao extrator.",
      "basis": "O duration_ms é soma por sessão, sem as pausas (tools/measure/session-metrics.mjs:325,379), e a primeira chamada recebe todas as sessões (tools/measure/run-batch.mjs:2686).",
      "alternative": "Chamar o extrator uma terceira vez só com as sessões da parada.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Como o custo das sessões fora do resumo entra no acumulado de uma execução válida, que hoje usa só costUsd?",
      "decision": "Válida com extraSessions > 0 usa o maior entre costUsd e o custo das transcrições; extraSessions só é escrito quando maior que zero.",
      "basis": "A spec diz que as extras entram no custo que o lote-gate soma; copiar o arquivo sozinho não muda o acumulado de uma válida (tools/measure/lote-gate.mjs:252).",
      "alternative": "Somar costUsd e o custo das extras em separado, o que exigiria separar os arquivos.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "O que fazem defaultExec sem configDir e --target-branch em outra variante?",
      "decision": "Os dois falham: defaultExec rejeita claude sem configDir, e --target-branch fora da parada-retomada é erro de uso.",
      "basis": "Sem CLAUDE_CONFIG_DIR o claude usaria a configuração real, proibido em .claude/rules/measure.md; uma opção ignorada em silêncio mediria outro cenário.",
      "alternative": "Seguir sem CLAUDE_CONFIG_DIR e ignorar a opção.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
