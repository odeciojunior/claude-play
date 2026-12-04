# Plano E105 -- Sonda do prefixo de cache compartilhado

Entrega o que integra sem o login (H1): o script `tools/measure/sonda-e105-prefixo.mjs` com `prepare`, `next`, `run` e `summarize`, o teste offline e o roteiro. As tarefas 1 a 5 não lançam `claude`: os testes injetam o executor e o ensaio da tarefa 5 é offline. A tarefa 6, externa, são as sessões pagas: só o orquestrador a executa, depois do H1 e do merge das tarefas anteriores. O relatório e o log estão em "Passos posteriores do orquestrador", fora das tarefas.

Execução numa worktree própria sobre `release/pos-2.10.4`, com os gates de `docs/plans/pos-2-10-4-pre-merge-gates.json`.

## Tarefas

### Tarefa 1: Braços, teto, prepare e next

Criar `tools/measure/sonda-e105-prefixo.mjs` e `tools/measure/sonda-e105-prefixo.test.mjs`, no molde de `tools/measure/sonda-e41-ac2b.mjs` (guarda `inside` em `:25-28`, `main` em `:174-196`, constantes em `:17-18`). Teste primeiro, ver falhar, implementar, ver passar.

- Exportar `BUDGET_PER_RUN = 0.10`, `BUDGET_HEADROOM = 0.12`, `BUDGET_TOTAL = 1`, `ARMS` (a tabela "Braços" da spec: nome, commit sim ou não, git ligado ou não) e `ORDER`: oito itens `{arm, round}`, a rodada 1 na ordem `commit-git`, `sem-commit-git`, `commit-semgit`, `sem-commit-semgit` e a rodada 2 na ordem inversa.
- `prepare({work})`: recusa `work` ausente ou dentro do repositório; recusa preparo repetido; cria `<work>/runs/`, `<work>/git-off.json` com `{"includeGitInstructions": false}` e os oito sandboxes `<work>/s-<braço>-<rodada>`. Em cada um: `git init -b main`, `user.name`, `user.email` (`sonda@example.invalid`) e `commit.gpgsign=false` gravados no config local, um arquivo, um commit inicial e árvore limpa. As chamadas de git do script removem do ambiente as variáveis que `tools/gate/linux-run.mjs` remove em `hostGit`.
- `next({work})`: soma `total_cost_usd` de todos os `<work>/runs/*.json` (abortadas incluídas) e devolve o próximo item de `ORDER` sem `<braço>-<rodada>.json`. Recusa, com motivo, quando: há `.pending` sem o JSON correspondente; um JSON é ilegível ou não tem `total_cost_usd` numérico; o último item de `ORDER` que tem JSON terminou com `is_error`; algum `runs/*.json` tem `total_cost_usd` acima de `BUDGET_HEADROOM`; não há folga no teto, que só existe quando `Math.round((soma + BUDGET_HEADROOM) * 1e6) / 1e6 <= BUDGET_TOTAL`; os oito já têm JSON.
- `main(argv, io)` exportado e `async`; `prepare` e `next` saem com 0 no sucesso, `next` sai com 1 na recusa e não imprime braço, erro de uso ou exceção sai com 2.

Testes: `prepare` (oito sandboxes com um commit e `git status --porcelain` vazio, `git-off.json` fora deles, recusa dentro do repositório); `next` na primeira sessão e na ordem invertida da rodada 2; recusa sem folga (soma 0,89 recusa, 0,88 aceita, com somas formadas por arquivos de até 0,12 cada), recusa de um arquivo com custo 0,121, com arquivo `abortada-*.json` entrando na soma, com `.pending` sem JSON, com `is_error` na última e com custo ausente. Diretórios temporários por `fs.mkdtempSync(path.join(os.tmpdir(), 'e105-'))` e caminhos por `path.join`, para o Windows e o contêiner sem rede. Toda recusa testada confere o código de saída e o motivo (texto ou código), e confere que nenhum arquivo foi criado e o executor não foi chamado. Uma exceção qualquer não satisfaz o teste.

### Tarefa 2: Subcomando run com executor injetado

`run({work, configDir}, exec)` exige `exec`: sem ele, lança erro antes de qualquer arquivo. Só o bloco de entrada da CLI (`import.meta.url === pathToFileURL(process.argv[1]).href`) passa o `probeExec`, o executor do próprio script. `main` usa somente `io.exec` e sai com 2 se ele faltar no subcomando `run`.

Acrescentar o `run` ao script e os testes ao arquivo de teste. Teste primeiro.

- Importar `execEnv` de `tools/measure/run-batch.mjs` (`:35-41`). O ambiente da sessão (`sandboxEnv`) vem de uma lista de permitidos (`PATH`, `LANG`, `LC_ALL`, `TMPDIR`, `TERM`; no Windows também `SystemRoot`, `ComSpec`, `PATHEXT`, `TEMP`, `TMP` e `CLAUDE_CODE_GIT_BASH_PATH`), com `HOME` (e `USERPROFILE` no Windows) numa pasta vazia nova dentro de `<work>`, e passa pelo `execEnv`, que define `CLAUDE_CONFIG_DIR` e `CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS=0`. O `defaultExec` não aceita um ambiente, por isso o `probeExec` do script lança o processo com o ambiente recebido e recusa `claude` sem ele ou sem `CLAUDE_CONFIG_DIR`.
- Recusar, antes de gravar qualquer arquivo e de chamar o executor: `configDir` ausente, dentro do repositório, igual à home, ou igual a `path.join(os.homedir(), '.claude')` ou a `process.env.CLAUDE_CONFIG_DIR`, dentro de um deles ou contendo um deles (caminhos como escritos e com `fs.realpathSync` na parte que existe; comparação sem caixa no Windows).
- Chamar a mesma função do `next`; na recusa, sair com 1 sem chamar o executor.
- Cada tentativa usa um sandbox que nenhuma outra usou: `<work>/s-<braço>-<rodada>` na primeira, `<work>/s-<braço>-<rodada>-<n>` nas seguintes, criado na hora e marcado em `<work>/used/`. O nome vai no campo `sandbox` do JSON gravado e no `.pending`.
- Gravar `<work>/runs/<braço>-<rodada>.pending`, chamar `exec('claude', args, {cwd: <sandbox>, configDir, env})` e, se o stdout for um JSON com `total_cost_usd` numérico, gravar `<braço>-<rodada>.json` e apagar o `.pending`. Caso contrário (stdout ilegível, sem custo, ou executor que rejeita), manter o `.pending` e sair com 1.
- Sai com 0 quando o JSON foi gravado sem `is_error`; com 1 quando foi gravado com `is_error` (C4).
- `args`, nesta ordem: `'-p'`, `<pedido>`, `'--model'`, `'haiku'`, `'--setting-sources'`, `'project,local'`, `'--strict-mcp-config'`, `'--tools'`, `'Agent,Bash'`, `'--allowedTools'`, `'Agent'`, `'Bash(git commit:*)'`, `'--max-budget-usd'`, `'0.10'`, `'--output-format'`, `'json'` e, só nos braços `semgit`, `'--settings'`, `<work>/git-off.json`. Cada opção e cada valor é um elemento separado do vetor, sem aspas literais: `'--allowedTools', 'Agent', 'Bash(git commit:*)'`.
- `<pedido>` exportado como `pedidoOf(arm)`. Braços com commit: "Siga os passos na ordem, uma chamada de ferramenta por mensagem. 1. Lance um agente com a ferramenta Agent, subagent_type general-purpose, sem o parâmetro model, com run_in_background: false (em primeiro plano), com o prompt: responda uma palavra aleatória de 6 letras. 2. Espere o retorno dele e rode no Bash: git commit --allow-empty -m sonda. 3. Depois do commit, em outra mensagem, lance um segundo agente igual ao primeiro, com o mesmo prompt. 4. Responda apenas: fim. Nunca lance os dois agentes na mesma mensagem." Braços sem commit: o mesmo texto sem o passo do commit, com o segundo agente lançado em outra mensagem depois do retorno do primeiro, e os passos renumerados.

Testes, todos com executor injetado: o vetor exato de argumentos, `cwd` e `configDir` por braço (`--settings` só nos `semgit`); `.pending` existe durante a chamada e some depois; recusa sem folga e com `.pending` sem JSON sem chamar o executor; `is_error`; stdout ilegível e executor que rejeita mantêm o `.pending`; sem `--config-dir` o executor não é chamado; recusa de `configDir` dentro do repositório, da home e de `configDir` igual a `~/.claude` ou a `process.env.CLAUDE_CONFIG_DIR`, dentro deles, contendo-os ou chegando a eles por link, com HOME falso; o ambiente entregue ao executor (sem segredos, `HOME` vazio; no win32, `CLAUDE_CODE_GIT_BASH_PATH` mantido); sandbox novo na segunda tentativa; `run` sem `exec` lança erro antes de qualquer arquivo e `main` sem `io.exec` sai com 2. Nenhum teste lança `claude`: o `probeExec` roda só o `node` e, com `claude`, só as recusas, com `PATH` vazio; o bloco de entrada da CLI é conferido no texto do script. Toda recusa testada confere o código de saída e o motivo (texto ou código), e confere que nenhum arquivo foi criado e o executor não foi chamado. Uma exceção qualquer não satisfaz o teste.

### Tarefa 3: Subcomando summarize, tabela e conclusão

Acrescentar `summarize({work, configDir, out})` ao script e os testes ao arquivo de teste. Teste primeiro.

- Ler cada `<work>/runs/<braço>-<rodada>.json`, achar a sessão pelo `session_id` com `listSessions(<configDir>/projects)`, listar os agentes com `listAgents` e as requisições com `readJsonl` e `requestsOf` (`plugins/productivity-tools/skills/roadmap-release/scripts/transcript-reader.mjs:7`, `:39`, `:185`, `:208`). Ordenar os agentes pelo primeiro carimbo de tempo (`spanOf`, `:79`); o primeiro é A, o segundo é B.
- Por par: `cacheRead` da primeira requisição (`requests[0].tokens`) e contexto total (`input + cacheWrite5m + cacheWrite1h + cacheRead`) de A e de B; fração `B.cacheRead / (A.cacheRead + A.cacheWrite5m + A.cacheWrite1h)`; intervalo entre as primeiras requisições; custo; classe `compartilha` (fração 0,9 ou mais) ou `parcial`.
- Cinco condições de par inválido na leitura: não há exatamente dois agentes com requisição (C1); B começou antes de A terminar (C1); intervalo acima de 300 000 ms (C1); num braço com commit, `git rev-list --count HEAD` no sandbox gravado no campo `sandbox` do JSON da sessão diferente de 2 (C2); denominador da fração igual a 0 (C6). Sessão sem JSON ou sem transcrição aparece como par ausente.
- Os motivos de par inválido são `C1-agentes`, `C1-sobreposicao`, `C1-ttl`, `C2-commit`, `C6-denominador`, `semgit-nao-aplicado` e `ausente`. `modelDivergence` é sempre booleano. O campo `conclusion` do JSON é exatamente uma das quatro frases da spec. A nota "menos ferramentas" e "fecha sem mudança" vão num campo `note`.
- Modelo: requisição de A ou B cujo `model` não contém `haiku` marca o par com divergência na tabela e gera um aviso em stderr; não muda a validade (R6 deste plano).
- Conferência dos braços `semgit`: a média do contexto total de A nos pares válidos dos dois braços `semgit` tem de ser menor que a dos dois braços `git`; senão, os `semgit` ficam inválidos por configuração não aplicada e a conclusão é inconclusiva.
- Conclusão, avaliada nesta ordem: conferência `semgit` falhou, algum braço sem par válido ou algum braço com pares discordantes dá `inconclusiva`; `commit-git` parcial e os outros três compartilham dá `retrato do git é a causa`; `sem-commit-git` parcial dá `posição dos pontos de cache`; os quatro compartilham dá `não reproduzida` (com a nota de que o subagente da sonda tem menos ferramentas que o do plano N23); o resto é `inconclusiva`. A saída registra o padrão por braço e, fora do primeiro caso de causa, a frase "fecha sem mudança".
- Saída: tabela em Markdown (uma linha por braço e rodada, na ordem de `ORDER`), custo somado de todos os `runs/*.json` e a conclusão. Nenhum `session_id`, caminho ou texto de transcrição em stdout, stderr ou no JSON.
- `--out <arquivo>` opcional grava `{"schema":"sonda-e105/1","rows":[{"arm","round","valid","reason","modelDivergence",...}],"arms":{...},"conclusion":"...","note":"...","costUsd":n}`; dentro do repositório, só sob `tools/measure/out/`.
- Sai com 0 com os oito pares lidos e soma até US$ 1; com 1 se faltar par ou a soma passar do teto (C5: a tabela e a conclusão saem assim mesmo).

Testes: transcrições sintéticas criadas pelo teste em diretório temporário, no formato de `tools/measure/fixtures/transcripts/`, com sandboxes do `prepare` (o commit dos braços com commit é feito pelo teste). Cobrir as quatro conclusões, os cinco motivos de par inválido, a conferência `semgit`, a discordância entre pares, o par ausente, a soma acima do teto, a divergência de modelo, a recusa de `--out` no repositório fora de `tools/measure/out/` e a ausência do `session_id` na saída. Toda recusa testada confere o código de saída e o motivo (texto ou código), e confere que nenhum arquivo foi criado e o executor não foi chamado. Uma exceção qualquer não satisfaz o teste.

### Tarefa 4: Roteiro da sonda

Criar `tools/measure/sonda-e105-prefixo.md`, no molde de `tools/measure/sonda-e41-ac2b.md`, e acrescentar ao arquivo de teste a conferência do roteiro (CRLF normalizado, como em `tools/measure/sonda-e41-ac2b.test.mjs`). Teste primeiro. Esta tarefa só escreve texto e teste; nenhum comando do roteiro é executado.

Conteúdo obrigatório:

- Quem roda: as sessões pagas esperam o H1, reservado ao dono em pessoa; a DEC-032 não vale para este card; nenhuma credencial é escrita no repositório. Gasto sob a DEC-026: US$ 1, só haiku.
- `<work>` e `<cfg>` dentro de um `mktemp -d` sob `/tmp`, fora do repositório, sem CLAUDE.md ancestral; `<cfg>` nunca é a configuração do dono.
- Passos: anotar `claude --version`; `prepare --work <work>`; repetir `next --work <work>` e `run --work <work> --config-dir <cfg>` até as oito sessões, parando na primeira saída 1; o comando base de referência, sem caminhos reais.
- Parada com `is_error` ou `.pending`: a decisão volta ao delegado. Para liberar o item, o delegado renomeia o JSON para `abortada-<braço>-<rodada>-<motivo>.json`, que continua na soma; um `.pending` sem JSON tem custo desconhecido e só é resolvido gravando um JSON `abortada-*` com o custo apurado (ou `BUDGET_HEADROOM`, se não houver apuração) antes de apagar o `.pending`.
- Transcrições: copiar só `<cfg>/projects` para `<work>/copia/projects`, rodar `summarize --work <work> --config-dir <work>/copia` (opcional `--out tools/measure/out/sonda-e105.json`) e só então apagar `<cfg>`.
- Modelo: o `run` não passa `CLAUDE_CODE_SUBAGENT_MODEL` (o `execEnv` retira as variáveis herdadas) e o `summarize` marca divergência; se houver, o delegado é avisado antes do relatório.
- Depois: relatório `docs/reports/<data>-sonda-prefixo-cache.md` (método, versão da CLI, comando base sem caminhos, tabela, conclusão, custo; sem ids nem caminhos), conferido pelo revisor opus delegado, e a linha de log do E105 pelo roadmap-tracker com as consequências para o critério 3 do E112 e o critério 3 do E124, como no critério AC2 da spec.

O teste confere: os quatro subcomandos, H1, DEC-026, DEC-032, `mktemp`, "fora do reposit", `--max-budget-usd 0.10`, `--model haiku`, `abortada-`, `docs/reports/`, `roadmap-tracker`, E112 e E124.

### Tarefa 5: Ensaio offline antes das sessões pagas

Sem mudança de código. Num diretório novo de `mktemp -d` sob `/tmp`, rodar `prepare` e depois `next` do script, e conferir que `next` indica `commit-git`, rodada 1, com soma zero. É a conferência barata de destino e formato antes do gasto. Não lança `claude` e não confere credencial, que depende do H1.

### Tarefa 6: Sessões pagas (somente o orquestrador, depois do H1)

**Executada só pelo orquestrador. Nenhum implementer a recebe.** Pré-condições: o H1 resolvido pelo dono em pessoa (login na configuração descartável; nem delegado decide isso, e a DEC-032 não vale para este card) e o merge das tarefas 1 a 5. Sem as duas, a tarefa não começa, nada é lançado e ela fica à espera; o bloqueio é o H1, descrito aqui em texto.

Seguir `tools/measure/sonda-e105-prefixo.md`: `E105_WORK` e `E105_CFG` num `mktemp -d` sob `/tmp`; `prepare`; a primeira sessão é o piloto que confere credencial, destino e formato (com `is_error` ou `.pending`, parar). Depois da primeira sessão, rodar `summarize --work "$E105_WORK" --config-dir "$E105_CFG"`. A saída 1 é esperada, porque faltam pares. Se a linha `commit-git` da rodada 1 vier inválida, ou com divergência de modelo, parar e devolver ao delegado antes da segunda sessão. Passado o piloto, repetir `next` e `run` até as oito sessões ou a primeira saída 1; copiar só `projects/` para `$E105_WORK/copia`; rodar `summarize --work "$E105_WORK" --config-dir "$E105_WORK/copia" --out "$E105_WORK/sonda-e105.json"`. Os checks abaixo só leem os resultados e não lançam `claude`. Se o teto ou uma parada impedir as oito sessões (C4, C5), o primeiro check sai 1 e a decisão volta ao delegado.

## Passos posteriores do orquestrador (esperam o H1)

Os itens 1, 3 e 4 não são tarefas deste plano e nenhum implementer os roda; o item 2 é a tarefa 6.

1. Depois do merge, o orquestrador registra pelo roadmap-tracker (CLI `roadmap.mjs`) um BLQ novo afetando o E105. Bloqueio: "H1: login da configuração descartável, só o dono". Desbloqueia quando: "o dono fizer o login em pessoa na configuração descartável; restores E105 to executando; restaura E105 para executando". O E105 vai de `executando` direto para `bloqueado`, nunca para `integrado`.
2. Com o H1 resolvido pelo dono: tarefa 6, as sessões pagas pelo roteiro (X1), dentro do teto.
3. Relatório em `docs/reports/`, conferido por revisor opus delegado contra a saída do `summarize` (AC1).
4. Linha de log do E105 pelo roadmap-tracker, citando o relatório: se o retrato do git for a causa, o critério 3 do E112 e o critério 3 do E124 se aplicam e o N12 deixa de depender fraco do N23 (DEC-027); senão, "sonda fecha sem mudança", com os dois critérios marcados como não aplicáveis. Sem ids nem caminhos. Só depois dessa linha o E105 vai para `medido` (AC2).

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E105",
  "title": "Sonda do prefixo de cache compartilhado",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-10-4/",
  "constraints": [
    "As tarefas 1 a 5 não lançam claude: os testes injetam o executor, e nenhum comando de verificação faz chamada paga.",
    "A tarefa 6 (sessões pagas) é executada só pelo orquestrador, depois do H1 (login, reservado ao dono em pessoa) e do merge das tarefas anteriores; relatório e log do roadmap ficam fora das tarefas.",
    "Repositório público: nada de credencial, id de sessão real, caminho local, nome de projeto ou texto de transcrição nos arquivos.",
    "Não mudar plugins/ (DEC-020, REQ-027) nem usar run-batch.mjs como lote ou lote-gate.mjs; só importar execEnv e o leitor de transcrições.",
    "A suíte roda também no Windows e num contêiner Linux sem rede.",
    "Execução em worktree própria sobre release/pos-2.10.4; gates em docs/plans/pos-2-10-4-pre-merge-gates.json.",
    "Não editar a pasta do roadmap.",
    "Executar no modo agente (operator.md, 'Agent mode and the integration queue'), nível Heavy (efeito externo X1), revisão do card inteiro em duas chamadas (lens: correctness e lens: security). Não lançar pelo release-workflow nem pelo plan-coordinator: neles a tarefa 6 segura o card antes do merge e, se autorizada, vai para um implementer. O item E105:T6 nunca entra em authorizeExternal."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "Braços, teto, prepare e next",
      "deps": [],
      "files": {
        "create": [
          "tools/measure/sonda-e105-prefixo.mjs"
        ],
        "modify": [],
        "test": [
          "tools/measure/sonda-e105-prefixo.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "ORDER: Array<{arm, round}>",
        "prepare({work})",
        "next({work}) -> {ok, arm, round, reason, costUsd}",
        "main(argv, io) -> Promise<exitCode>"
      ],
      "consumes": [],
      "covers": [
        "C4",
        "C5"
      ],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": {
        "ambiguity": 1,
        "reasoning": 1,
        "blast": 0,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node --test tools/measure/sonda-e105-prefixo.test.mjs",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 2,
      "title": "Subcomando run com executor injetado",
      "deps": [
        1
      ],
      "files": {
        "create": [],
        "modify": [
          "tools/measure/sonda-e105-prefixo.mjs"
        ],
        "test": [
          "tools/measure/sonda-e105-prefixo.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "run({work, configDir}, exec) -> Promise<{ok, reason}>",
        "pedidoOf(arm) -> string"
      ],
      "consumes": [
        {
          "task": 1,
          "sig": "next({work}) -> {ok, arm, round, reason, costUsd}"
        }
      ],
      "covers": [
        "C4",
        "C5"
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
          "cmd": "node --test tools/measure/sonda-e105-prefixo.test.mjs",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 3,
      "title": "Subcomando summarize, tabela e conclusão",
      "deps": [
        1,
        2
      ],
      "files": {
        "create": [],
        "modify": [
          "tools/measure/sonda-e105-prefixo.mjs"
        ],
        "test": [
          "tools/measure/sonda-e105-prefixo.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "summarize({work, configDir, out}) -> {ok, table, conclusion, costUsd, problems}"
      ],
      "consumes": [
        {
          "task": 1,
          "sig": "ORDER: Array<{arm, round}>"
        }
      ],
      "covers": [
        "AC1",
        "C1",
        "C2",
        "C5",
        "C6"
      ],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": {
        "ambiguity": 1,
        "reasoning": 2,
        "blast": 0,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node --test tools/measure/sonda-e105-prefixo.test.mjs",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 4,
      "title": "Roteiro da sonda",
      "deps": [
        1,
        2,
        3
      ],
      "files": {
        "create": [
          "tools/measure/sonda-e105-prefixo.md"
        ],
        "modify": [],
        "test": [
          "tools/measure/sonda-e105-prefixo.test.mjs"
        ]
      },
      "writes": [],
      "produces": [],
      "consumes": [
        {
          "task": 2,
          "sig": "run({work, configDir}, exec) -> Promise<{ok, reason}>"
        },
        {
          "task": 3,
          "sig": "summarize({work, configDir, out}) -> {ok, table, conclusion, costUsd, problems}"
        }
      ],
      "covers": [
        "AC1",
        "AC2"
      ],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": {
        "ambiguity": 1,
        "reasoning": 1,
        "blast": 0,
        "verifiability": 1
      },
      "checks": [
        {
          "cmd": "node --test tools/measure/sonda-e105-prefixo.test.mjs",
          "expect": "exit 0"
        }
      ]
    },
    {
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
      "n": 5,
      "title": "Ensaio offline antes das sessões pagas",
      "deps": [
        4
      ],
      "covers": [],
      "testFirst": {
        "exempt": "verificação: ensaio offline do prepare e do next, sem mudar código"
      },
      "external": false,
      "externalDedupe": null,
      "score": {
        "ambiguity": 0,
        "reasoning": 0,
        "blast": 0,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "W=$(mktemp -d /tmp/e105-XXXXXX) && node tools/measure/sonda-e105-prefixo.mjs prepare --work \"$W\" && node tools/measure/sonda-e105-prefixo.mjs next --work \"$W\"",
          "expect": "exit 0"
        }
      ]
    },
    {
      "writes": [],
      "produces": [],
      "consumes": [
        {
          "task": 2,
          "sig": "run({work, configDir}, exec) -> Promise<{ok, reason}>"
        },
        {
          "task": 3,
          "sig": "summarize({work, configDir, out}) -> {ok, table, conclusion, costUsd, problems}"
        }
      ],
      "locks": [],
      "noCommit": true,
      "files": {
        "create": [],
        "modify": [],
        "test": []
      },
      "n": 6,
      "title": "Sessões pagas (somente o orquestrador, depois do H1)",
      "deps": [
        4,
        5
      ],
      "covers": [
        "X1",
        "AC1"
      ],
      "testFirst": {
        "exempt": "efeito externo roda uma vez: não há execução vermelha antes da verde"
      },
      "external": true,
      "externalDedupe": "antes de cada sessão, next e run conferem <work>/runs/*.json e *.pending: item com JSON não roda de novo, .pending sem JSON trava, e a soma dos custos limita o gasto",
      "score": {
        "ambiguity": 1,
        "reasoning": 1,
        "blast": 2,
        "verifiability": 1
      },
      "checks": [
        {
          "cmd": "node tools/measure/sonda-e105-prefixo.mjs summarize --work \"$E105_WORK\" --config-dir \"$E105_WORK/copia\" --out \"$E105_WORK/sonda-e105.json\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node -e 'const d=require(process.env.E105_WORK+\"/sonda-e105.json\");process.exit(d.rows.length===8&&d.rows.every(r=>r.modelDivergence===false)?0:1)'",
          "expect": "exit 0"
        },
        {
          "cmd": "for k in commit-git-1 commit-git-2 commit-semgit-1 commit-semgit-2; do s=$(K=\"$k\" node -p 'require(process.env.E105_WORK+\"/runs/\"+process.env.K+\".json\").sandbox') && test \"$(git -C \"$E105_WORK/$s\" rev-list --count HEAD)\" = 2 || exit 1; done",
          "expect": "exit 0"
        },
        {
          "cmd": "node -e 'const d=require(process.env.E105_WORK+\"/sonda-e105.json\");process.exit(d.costUsd<=1?0:1)'",
          "expect": "exit 0"
        },
        {
          "cmd": "node -e 'const d=require(process.env.E105_WORK+\"/sonda-e105.json\");process.exit([\"retrato do git é a causa\",\"posição dos pontos de cache\",\"não reproduzida\",\"inconclusiva\"].includes(d.conclusion)?0:1)'",
          "expect": "exit 0"
        },
        {
          "cmd": "test -f \"$E105_WORK/git-off.json\" && for s in \"$E105_WORK\"/s-*; do test -z \"$(git -C \"$s\" status --porcelain)\" || exit 1; done",
          "expect": "exit 0"
        },
        {
          "cmd": "test \"$(ls -d \"$E105_WORK\"/s-* | wc -l)\" -ge 8",
          "expect": "exit 0"
        }
      ]
    }
  ],
  "evidence": [
    {
      "ac": "AC1",
      "kind": "human",
      "command": null,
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
      "question": "Como o plano divide o trabalho e o que fica fora das tarefas?",
      "decision": "Quatro tarefas de código e texto em série (prepare e next; run; summarize; roteiro), um ensaio offline e uma última tarefa externa com as sessões pagas, executada só pelo orquestrador depois do H1 e do merge. Relatório e log são passos posteriores, sem tarefa.",
      "basis": "O plan/1 exige uma tarefa externa para o efeito X1 e o chamador retirou a proibição dessa tarefa; as três primeiras escrevem o mesmo par de arquivos e por isso não rodam em paralelo.",
      "alternative": "Nenhuma tarefa para as sessões pagas, que o check recusa com external-effect-unperformed.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Como o run usa o executor e o ambiente?",
      "decision": "run exige exec e lança erro sem ele, antes de qualquer arquivo; só o bloco de entrada da CLI passa o probeExec do script, que lança o processo com o ambiente por lista de permitidos montado pelo run (sobre o execEnv de run-batch.mjs), com HOME vazio; main é async, usa somente io.exec e sai com 2 se ele faltar no run.",
      "basis": "Nenhum chamador de run ou main, teste incluído, alcança o executor real por omissão; a sessão paga não herda o ambiente de quem lança, e o defaultExec de run-batch.mjs não aceita um ambiente.",
      "alternative": "O defaultExec de run-batch.mjs, que repassa o ambiente de quem lança sem as variáveis CLAUDE* e ANTHROPIC*.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "O que acontece quando a sessão não devolve um custo legível, e como o delegado libera um item parado?",
      "decision": "O .pending fica e next e run recusam; JSON sem total_cost_usd numérico também recusa. O delegado renomeia o resultado para abortada-<braço>-<rodada>-<motivo>.json, que continua na soma.",
      "basis": "Sem custo conhecido o teto da DEC-026 não pode ser garantido; o nome abortada- segue o roteiro do E41 (DEC-038).",
      "alternative": "Contar custo zero e seguir.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Qual a precedência quando um braço semgit discorda e sem-commit-git é parcial?",
      "decision": "Discordância em qualquer braço, braço sem par válido ou conferência semgit falha dão inconclusiva antes das outras regras.",
      "basis": "A spec diz sem ressalva que pares discordantes tornam a conclusão inconclusiva; o resultado de um braço, na regra de posição, só existe quando os pares concordam.",
      "alternative": "Concluir posição dos pontos de cache mesmo com os braços semgit discordantes.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Como é calculado o contexto médio da conferência semgit?",
      "decision": "Média do contexto total de A sobre os pares válidos dos dois braços semgit, comparada à dos dois braços git.",
      "basis": "A spec fala do contexto médio nos braços semgit e git em conjunto.",
      "alternative": "Comparar braço a braço, com e sem commit separados.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "Um agente que não rodou em haiku invalida o par?",
      "decision": "Não: o summarize marca a divergência na tabela e avisa em stderr; o roteiro manda avisar o delegado antes do relatório.",
      "basis": "A spec fixa cinco motivos de par inválido antes de gastar e pede só a marca de divergência.",
      "alternative": "Um sexto motivo de invalidade.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R7",
      "question": "Como as transcrições saem da configuração descartável e qual o formato do JSON de saída?",
      "decision": "O roteiro copia só projects/ para <work>/copia e o summarize recebe --config-dir; --out opcional grava o schema sonda-e105/1, no repositório só sob tools/measure/out/.",
      "basis": "Copiar só projects/ deixa a credencial para trás; a regra measure.md limita a saída dentro do repositório.",
      "alternative": "O script copiar a configuração inteira.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R8",
      "question": "Como a tarefa externa de X1 evita sessões pagas antes do H1, e como se confere formato antes do gasto?",
      "decision": "A tarefa 6 declara em texto que só o orquestrador a executa, depois do H1 e do merge; a tarefa 5 ensaia prepare e next offline, e a conferência da credencial é a primeira sessão, como piloto dentro da tarefa 6. Nenhum id de bloqueio é citado.",
      "basis": "Nada antes da tarefa 6 pode lançar claude, e o BLQ do H1 ainda não existe no estado do roadmap.",
      "alternative": "Uma sonda paga ou de login antes da tarefa 6, que lançaria claude antes do H1.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": [
    {
      "id": "H1",
      "kind": "credential",
      "what": "Login na configuração descartável apontada por CLAUDE_CONFIG_DIR para as sessões pagas: uma DEC nova que autorize copiar o token de acesso da sessão para o E105, nos termos da DEC-032, ou o login feito em pessoa nessa configuração.",
      "why": "A DEC-032 cobre só o E104 e a cópia foi apagada no fim do lote. Sem login não há sessão paga, e portanto não há tabela para o AC1.",
      "blocking": false,
      "workaround": "Integrar script, teste offline e roteiro. As sessões pagas, o relatório e o log esperam o H1, reservado ao dono em pessoa."
    }
  ]
}
```
