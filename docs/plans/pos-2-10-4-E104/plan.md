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
- `defaultExec: claude sem configDir é recusado sem lançar processo`: `assert.rejects(defaultExec('claude', ['--version'], {}))`; a recusa vem antes do `spawn`.

Implementação: `execEnv(cmd, base = process.env, { configDir, platform = process.platform } = {})`. Para `claude`: copia de `base` sem chave que case com `/^(claude|anthropic)/i`, depois `CLAUDE_CONFIG_DIR: resolve(configDir)` quando houver `configDir`, `CLAUDE_CODE_GIT_BASH_PATH` de `base` só com `platform === 'win32'`, e `CLAUDE_ENV`. Outros comandos devolvem o próprio `base`. `defaultExec` aceita `configDir` nas opções e, para `claude` sem `configDir`, rejeita antes do `spawn` (nunca cai na configuração real). `runBatch` passa `configDir: opts.configDir` em todas as chamadas `exec('claude', ...)` (`tools/measure/run-batch.mjs:2473`, `:2575`, `:2580`).

### Tarefa 2: Entregável do lote por argumento

Testes em `tools/measure/lote-gate.test.mjs`: o ajudante `row` (linha 28) e a tabela montada à mão (linha 125) recebem o entregável por parâmetro; `lot` (linha 35) e `argvOf` (linha 556) passam a levar `entregavel`; as chamadas diretas a `checkAuthorization` (cerca das linhas 120, 126 e 149) recebem `entregavel: 'E53'`. Testes novos: `authorization: uma DEC do E53 é recusada quando o lote pede E104` e `main: sem --entregavel ou com valor fora de ^E\d+$ sai com código 2`.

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

Teste novo em `tools/measure/make-scenario.test.mjs`, `makeScenario recusa targetBranch fora da parada-retomada`: `makeScenario(dir, 'completo', { targetBranch: 'x' })` lança erro.

O texto acrescentado é, com um espaço antes, `{"targetBranch":"<branch>"}` (montado com `JSON.stringify`), a forma que a linha 49 do `SKILL.md` do roadmap-release na tag documenta.

Implementação: `makeScenario(dir, variant, { fromRun, suite, presentFn, coordinatorFixture, targetBranch })` (`tools/measure/make-scenario.mjs:403`, prompts em `:456-458`) lança erro para `targetBranch` em outra variante; o CLI do mesmo arquivo (`:525-547`) aceita `--target-branch` e o cita no uso. No `run-batch.mjs`: `parseCli` e `USAGE` (`tools/measure/run-batch.mjs:2833-2863`) e o cabeçalho ganham a opção; `runBatch` lança `UsageError` antes de criar pastas quando a variante não é `parada-retomada` e repassa `targetBranch` ao `scenarioFn` (`:2493`).

### Tarefa 6: Duração por fase no aggregate.json

Teste novo em `tools/measure/run-batch.test.mjs`, `parada-retomada registra phases.parada.durationMs e phases.retomada.durationMs`: os dois são números não negativos, a soma é o `duration_ms` da execução inteira em `private/metrics/1/metrics.json`, `retomada` é o de `private/metrics/1/resume/metrics.json`, e a variante `completo` não leva `phases`.

Implementação: o extrator soma a duração por sessão (`tools/measure/session-metrics.mjs:325`, `:379`). A primeira chamada (`tools/measure/run-batch.mjs:2684-2693`) mede todas as sessões e a segunda (`:2723-2732`) só as da retomada; então `retomada` é o `duration_ms` da segunda e `parada` é o da primeira menos o da segunda. Se qualquer um for nulo, o que depende dele fica nulo. Depois de ler a retomada, a tentativa passa a levar `phases: { parada: { durationMs }, retomada: { durationMs } }` (via `extra()`, `:2508-2511`, o que cobre a válida e a inválida por `resumeRunValidity`). O número de chamadas ao extrator não muda. Último check: a suíte inteira de `tools/`.

### Tarefa 7: Superpowers fixo na configuração descartável

Passo do orquestrador, depois da Parte 1 integrada, rodado da raiz do repositório. A configuração descartável é `~/.claude/pt-measure-config` (`E104_CONFIG_DIR`) e hoje só tem `.credentials.json` (a cópia da DEC-032, só com o token de acesso, modo 600). Instalar o plugin é o efeito externo X2 (download pela rede). Se o primeiro check abaixo já passa, não instalar.

1. Gravar `$E104_CONFIG_DIR/settings.json` com `{"env":{"DISABLE_AUTOUPDATER":"1"},"disableClaudeAiConnectors":true}`, antes dos comandos de plugin, para que as chaves que a CLI acrescentar sejam preservadas.
2. Fora do repositório (`E104_MARKET`), clonar em `$E104_MARKET/superpowers` a fonte que a entrada `superpowers` de `~/.claude/plugins/marketplaces/claude-plugins-official/.claude-plugin/marketplace.json` aponta e fazer checkout destacado do commit `bb92a77`; anotar o SHA completo (`git rev-parse HEAD`, que começa por `bb92a77`) e conferir `version` `7.0.0` no `.claude-plugin/plugin.json` do clone.
3. Montar a loja local `pos23-fixo`: `$E104_MARKET/.claude-plugin/marketplace.json` com esse nome e o plugin `superpowers` com origem `./superpowers`.
4. `env -i HOME="$HOME" PATH="$PATH" USER="$USER" SHELL=/bin/bash LANG=C.UTF-8 LC_ALL=C.UTF-8 CLAUDE_CONFIG_DIR="$E104_CONFIG_DIR" claude plugin marketplace add "$E104_MARKET"` e `env -i HOME="$HOME" PATH="$PATH" USER="$USER" SHELL=/bin/bash LANG=C.UTF-8 LC_ALL=C.UTF-8 CLAUDE_CONFIG_DIR="$E104_CONFIG_DIR" claude plugin install superpowers@pos23-fixo`.

Os dois checks do bloco de dados precisam passar. Se a CLI gravar commit `ausente` (loja de pasta), parar e levar ao opus antes do lote. Sem commit.

### Tarefa 8: Roteiro de conferências sem custo

Passo do orquestrador no Bash; qualquer item vermelho para tudo antes do gasto. Variáveis, com todas as pastas fora do repositório:

- `E104_CONFIG_DIR`: `~/.claude/pt-measure-config` (tarefa 7).
- `E104_WORK`: sob `/tmp` (por exemplo `/tmp/e104-work`), sem `CLAUDE.md` em nenhuma pasta acima.
- `E104_WT_ARNES`: worktree própria da release branch, ainda inexistente; `E104_ARNES_COMMIT`: o commit da release branch com a Parte 1 integrada.
- `E104_WT_TAG`: worktree destacada da tag, ainda inexistente.
- `E104_LOTE`: pasta do lote, criada vazia por `mkdir -m 700 "$E104_LOTE"`.
- `E104_CONF`: pasta da conferência, ainda inexistente (por exemplo `$E104_WORK/conferencia`).

Primeiro, `git worktree add --detach "$E104_WT_ARNES" "$E104_ARNES_COMMIT"`; todo o resto do roteiro e o lote rodam da raiz dessa worktree, fixa nesse commit. Nesta ordem:

- (a) `node --test "tools/**/*.test.mjs"` verde; `E104_WORK` sob `/tmp` e sem `CLAUDE.md` acima.
- (b) `git worktree add --detach "$E104_WT_TAG" productivity-tools--v2.10.4`; `readPluginDir` (`tools/measure/run-batch.mjs:121-135`) sobre `$E104_WT_TAG/plugins/productivity-tools` devolve versão `2.10.4` e commit `e08340c8246317be92d7fb8f809f7f016ba71830`.
- (c) `claude plugin validate` sobre a mesma pasta, no ambiente limpo.
- (d) cenário montado em `$E104_CONF` com `--target-branch release/sandbox`: os dois prompts levam o alvo e o `docs/plans/roadmap-sandbox/release.config.json` do sandbox tem `install` vazio.
- (e) os módulos do plugin que o arnês usa da worktree são os da tag: `git diff --quiet productivity-tools--v2.10.4 HEAD -- plugins/productivity-tools/skills/roadmap-release/scripts/make-sandbox.mjs plugins/productivity-tools/skills/roadmap-release/workflow/load-pure.mjs plugins/productivity-tools/skills/roadmap-release/scripts/verify-run.mjs plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs` sai 0.
- (f) no ambiente limpo (`env -i HOME="$HOME" PATH="$PATH" USER="$USER" SHELL=/bin/bash LANG=C.UTF-8 LC_ALL=C.UTF-8`), `claude --version` (anotar a versão) e `claude auth status` (sessão autenticada) com a configuração descartável; superpowers e `settings.json` conferidos de novo (tarefa 7). É a sonda barata do lote. Sem login, parar e recopiar o token (DEC-032).
- (g) `mkdir -m 700 "$E104_LOTE"` e `lote-gate.mjs` sobre ela com a DEC-031: `pode-seguir` e `nextMaxBudgetUsd` `3.00`.
- (h) aborto sem sobra: `defaultExec('node', ['-e', 'setInterval(()=>{},1e3)'], { signal })`, abortado depois de 1 s, resolve e não deixa processo no `ps` (o check acrescenta um marcador aos argumentos para achá-lo).

### Tarefa 9: Lote pago de três execuções válidas

Passo do orquestrador, só com o roteiro inteiro verde (efeito externo X1, DEC-025 e DEC-031), rodado da raiz de `$E104_WT_ARNES`. Uma execução por vez, numerada `<n>`. Antes de cada uma:

- ler só `claudeAiOauth.expiresAt` de `$E104_CONFIG_DIR/.credentials.json`, sem imprimir o token, e exigir pelo menos 60 min de folga (o check de validade do bloco de dados); sem folga, recopiar o token (DEC-032) e refazer o item (f);
- o `lote-gate.mjs` do item (g), sem o `mkdir`, precisa dizer `pode-seguir` logo antes, e o `--max-budget-usd` é o `nextMaxBudgetUsd` que ele devolveu;
- `$E104_WORK/r<n>` é uma pasta nova e inexistente (o `makeSandbox` recusa pasta não vazia).

O comando:

`env -i HOME="$HOME" PATH="$PATH" USER="$USER" SHELL=/bin/bash LANG=C.UTF-8 LC_ALL=C.UTF-8 node tools/measure/run-batch.mjs --variant parada-retomada --runs 1 --work "$E104_WORK/r<n>" --out "$E104_LOTE" --config-dir "$E104_CONFIG_DIR" --permission-mode bypassPermissions --model opus --ratify between --plugin-dir "$E104_WT_TAG/plugins/productivity-tools" --target-branch release/sandbox --max-budget-usd <nextMaxBudgetUsd>`

Cada execução paga roda com `run_in_background` e é esperada com Monitor até o processo sair; nunca em primeiro plano. Depois de cada uma, `ps -eo pid,args | grep -F "$E104_WORK"` (descontado o próprio `grep`) sai vazio antes da próxima.

O `--out` é a própria pasta do lote: o `run-batch.mjs` cria dentro dela `parada-retomada-<carimbo>` (ruling R3). Execução acima de US$ 6, acumulado no teto ou custo desconhecido dão `parar` e voltam ao delegado. Nunca contornar falha de login com `claude setup-token`, `ANTHROPIC_API_KEY` ou `CLAUDE_CODE_OAUTH_TOKEN`.

Ao fim do lote (fechado ou parado de vez): apagar a cópia de login (`~/.claude/pt-measure-config/.credentials.json`) e rodar `git worktree remove "$E104_WT_TAG"`. Nada da configuração, do trabalho ou do lote é commitado.

## Depois do lote: relatório

Passo do orquestrador: `docs/reports/<data>-E104-linha-de-base-2-10-4.md`, com o conteúdo do "Critério AC2, o relatório" da spec, revisado por um opus delegado, que confere também a ausência de nomes de projeto e caminhos. `extraSessions` ausente numa tentativa conta como zero. Antes de integrar o relatório, `node tools/gate/linux-run.mjs` (G7) verde.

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
          "tools/measure/run-batch.test.mjs",
          "tools/measure/make-scenario.test.mjs"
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
      "externalDedupe": "lê o superpowers instalado na configuração descartável; com version 7.0.0 e commit bb92a77 já presentes, não instala",
      "score": {
        "ambiguity": 1,
        "reasoning": 0,
        "blast": 1,
        "verifiability": 1
      },
      "checks": [
        {
          "cmd": "node -e \"import('./tools/measure/run-batch.mjs').then(m=>{const s=m.readSuperpowers(process.env.E104_CONFIG_DIR);console.log(s.version,s.commit);process.exit(s.version==='7.0.0'&&String(s.commit).startsWith('bb92a77')?0:1)})\"",
          "expect": "exit 0; 7.0.0 e commit bb92a77...; commit ausente para tudo e vai ao opus"
        },
        {
          "cmd": "node -e \"const s=JSON.parse(require('node:fs').readFileSync(process.env.E104_CONFIG_DIR+'/settings.json','utf8'));process.exit(s.env?.DISABLE_AUTOUPDATER==='1'&&s.disableClaudeAiConnectors===true?0:1)\"",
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
          "cmd": "git worktree add --detach \"$E104_WT_ARNES\" \"$E104_ARNES_COMMIT\"",
          "expect": "exit 0; os checks seguintes rodam da raiz dessa worktree"
        },
        {
          "cmd": "node --test \"tools/**/*.test.mjs\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node -e \"const p=require('node:path'),fs=require('node:fs');let d=p.resolve(process.env.E104_WORK);if(!d.startsWith('/tmp/'))process.exit(1);for(;;){if(fs.existsSync(p.join(d,'CLAUDE.md'))){console.log('CLAUDE.md acima de E104_WORK');process.exit(1)}if(d===p.dirname(d))break;d=p.dirname(d)}console.log('ok')\"",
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
          "cmd": "env -i HOME=\"$HOME\" PATH=\"$PATH\" USER=\"$USER\" SHELL=/bin/bash LANG=C.UTF-8 LC_ALL=C.UTF-8 CLAUDE_CONFIG_DIR=\"$E104_CONFIG_DIR\" claude plugin validate \"$E104_WT_TAG/plugins/productivity-tools\"",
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
          "cmd": "git diff --quiet productivity-tools--v2.10.4 HEAD -- plugins/productivity-tools/skills/roadmap-release/scripts/make-sandbox.mjs plugins/productivity-tools/skills/roadmap-release/workflow/load-pure.mjs plugins/productivity-tools/skills/roadmap-release/scripts/verify-run.mjs plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "env -i HOME=\"$HOME\" PATH=\"$PATH\" USER=\"$USER\" SHELL=/bin/bash LANG=C.UTF-8 LC_ALL=C.UTF-8 CLAUDE_CONFIG_DIR=\"$E104_CONFIG_DIR\" claude --version",
          "expect": "exit 0"
        },
        {
          "cmd": "env -i HOME=\"$HOME\" PATH=\"$PATH\" USER=\"$USER\" SHELL=/bin/bash LANG=C.UTF-8 LC_ALL=C.UTF-8 CLAUDE_CONFIG_DIR=\"$E104_CONFIG_DIR\" claude auth status",
          "expect": "exit 0; sessão autenticada"
        },
        {
          "cmd": "node -e \"import('./tools/measure/run-batch.mjs').then(m=>{const s=m.readSuperpowers(process.env.E104_CONFIG_DIR);console.log(s.version,s.commit);process.exit(s.version==='7.0.0'&&String(s.commit).startsWith('bb92a77')?0:1)})\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node -e \"const s=JSON.parse(require('node:fs').readFileSync(process.env.E104_CONFIG_DIR+'/settings.json','utf8'));process.exit(s.env?.DISABLE_AUTOUPDATER==='1'&&s.disableClaudeAiConnectors===true?0:1)\"",
          "expect": "exit 0"
        },
        {
          "cmd": "mkdir -m 700 \"$E104_LOTE\" && node tools/measure/lote-gate.mjs --out \"$E104_LOTE\" --commit e08340c8246317be92d7fb8f809f7f016ba71830 --autorizacao DEC-031 --entregavel E104 --decisions docs/plans/roadmap-pos-2-10-4/decisions.md",
          "expect": "exit 0; pode-seguir com nextMaxBudgetUsd 3.00"
        },
        {
          "cmd": "node -e \"import('./tools/measure/run-batch.mjs').then(async m=>{const mark='e104-sobra-'+process.pid;const ac=new AbortController();setTimeout(()=>ac.abort(),1000);await m.defaultExec('node',['-e','setInterval(()=>{},1e3)',mark],{signal:ac.signal});const left=require('node:child_process').execFileSync('ps',['-eo','pid,args'],{encoding:'utf8'}).split('\\n').filter(l=>l.includes(mark));console.log(left.length);process.exit(left.length?1:0)})\"",
          "expect": "exit 0; imprime 0"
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
          "cmd": "node -e \"import('./tools/measure/run-batch.mjs').then(m=>{const s=m.readSuperpowers(process.env.E104_CONFIG_DIR);console.log(s.version,s.commit);process.exit(s.version==='7.0.0'&&String(s.commit).startsWith('bb92a77')?0:1)})\"",
          "expect": "exit 0; superpowers fixo (R7)"
        },
        {
          "cmd": "git diff --quiet productivity-tools--v2.10.4 HEAD -- plugins/productivity-tools/skills/roadmap-release/scripts/make-sandbox.mjs plugins/productivity-tools/skills/roadmap-release/workflow/load-pure.mjs plugins/productivity-tools/skills/roadmap-release/scripts/verify-run.mjs plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs",
          "expect": "exit 0; arnês com os módulos da tag (R8)"
        },
        {
          "cmd": "node -e \"let m=NaN;try{m=(JSON.parse(require('node:fs').readFileSync(process.env.E104_CONFIG_DIR+'/.credentials.json','utf8')).claudeAiOauth.expiresAt-Date.now())/60000}catch{}console.log(Number.isFinite(m)?Math.floor(m)+' min':'ilegivel');process.exit(m>=60?0:1)\"",
          "expect": "exit 0 antes de cada execução; pelo menos 60 min de folga, sem imprimir o token"
        },
        {
          "cmd": "test -z \"$(ps -eo pid,args | grep -F \"$E104_WORK\" | grep -v 'grep -F')\"",
          "expect": "exit 0 depois de cada execução, antes da próxima"
        },
        {
          "cmd": "node tools/measure/lote-gate.mjs --out \"$E104_LOTE\" --commit e08340c8246317be92d7fb8f809f7f016ba71830 --autorizacao DEC-031 --entregavel E104 --decisions docs/plans/roadmap-pos-2-10-4/decisions.md",
          "expect": "exit 3 ao fim do lote; fechar com 3 válidas, lidas um nível abaixo da pasta do lote (R2, R3)"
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
    },
    {
      "id": "R7",
      "question": "Como reproduzir o superpowers do E53 na configuração descartável?",
      "decision": "Clone fora do repositório, no commit bb92a77 (version 7.0.0), da fonte da entrada superpowers do marketplace oficial, instalado pela loja local pos23-fixo; commit gravado como ausente para o trabalho e vai ao opus antes do lote.",
      "basis": "A base precisa ser comparável com a do E53 (spec); o marketplace oficial aponta hoje outro commit.",
      "alternative": "Instalar a versão corrente do marketplace oficial.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R8",
      "question": "De onde o arnês roda o lote, com o E103 andando em paralelo?",
      "decision": "De uma worktree própria da release branch, fixa no commit com a Parte 1 integrada, conferindo que os módulos do plugin usados pelo arnês não diferem da tag.",
      "basis": "O arnês importa módulos do plugin da árvore de trabalho (tools/measure/run-batch.mjs:20-22); a árvore compartilhada pode mudar no meio do lote.",
      "alternative": "Rodar do checkout compartilhado da release branch e conferir só que os módulos carregam.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
