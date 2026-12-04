# Spec E105 -- Sonda do prefixo de cache compartilhado

## Intenção

O E105 (card E105 da estratégia `docs/plans/2026-12-04-roadmap-pos-2-10-4.md`, REQ-005, REQ-027, REQ-071; plano N23 de `docs/plans/2026-12-03-plano-release-pos-2-10-4.md`) responde a uma pergunta: quando dois agentes do mesmo tipo são lançados um depois do outro, o segundo lê do cache só parte do prefixo porque o retrato do git mudou entre eles? Na amostra do plano, os agentes sem `agentType` leem 8,9 mil de 62 mil tokens e os revisores 6,8 mil de 19,9 mil. A sonda lança pares de agentes haiku em quatro braços (com e sem commit entre os dois agentes, com e sem `includeGitInstructions: false`), lê o `cache_read` da primeira requisição de cada agente e tira uma conclusão. A conclusão decide se o E112 e o E124 ganham a consequência prevista ou se a sonda fecha sem mudança.

## Escopo

Dentro:

- Um script de sonda em `tools/measure/` com quatro subcomandos: `prepare` monta os sandboxes, `next` confere o teto antes de cada sessão, `run` lança uma sessão depois do mesmo teste e `summarize` lê as transcrições e imprime a tabela. Só o `run` faz chamada paga. Vem com teste offline e roteiro.
- Até oito sessões pagas de `claude -p` em haiku, dentro do teto de US$ 1 da DEC-026, numa configuração descartável fora do repositório.
- Um relatório em `docs/reports/` com a tabela dos quatro braços e a conclusão.
- O registro da conclusão no log do roadmap, com as consequências para o E112 e o E124.
- Sem o H1, só o script, o teste offline e o roteiro são integrados, e o E105 fica `bloqueado` (ver "Entrega sem o H1" no Desenho).

Fora:

- Mudar o `operator.md` (E112) ou criar o agente enxuto (E124). A sonda só diz se as consequências se aplicam.
- Mudar o `roadmap-release.js`, o `coordinator.js` ou a lib embutida (DEC-020), e mudar qualquer chamada contada do plugin (REQ-027). A sonda não toca o plugin.
- Usar o `run-batch.mjs` e o `lote-gate.mjs`. A sonda não é um lote do cenário fixo.

O que não fazer:

- Não usar sonnet, opus nem fable em nenhuma sessão (DEC-026: só haiku).
- Não usar a configuração real do usuário, não copiar credencial para o repositório e não presumir que a cópia de login da DEC-032 (do E104, já apagada) vale para este card.
- Não escrever no relatório nem no log id de sessão, caminho local, nome de projeto ou texto de transcrição (repositório público).
- Não rodar suítes de teste nem `claude -p` durante a escrita desta spec. As sessões pagas só começam depois da spec aprovada e do H1 resolvido.

## Desenho

**Peças e lugar no código.** O script fica em `tools/measure/sonda-e105-prefixo.mjs`, no molde de `tools/measure/sonda-e41-ac2b.mjs`: subcomandos e `main(argv, io)` exportado como em `tools/measure/sonda-e41-ac2b.mjs:174`, e constantes de teto exportadas como em `tools/measure/sonda-e41-ac2b.mjs:17-18`. O roteiro fica em `tools/measure/sonda-e105-prefixo.md` e o teste em `tools/measure/sonda-e105-prefixo.test.mjs`. As transcrições são lidas com `listSessions`, `listAgents` e `requestsOf` de `plugins/productivity-tools/skills/roadmap-release/scripts/transcript-reader.mjs:185`, `:208` e `:39`, os mesmos que o coletor importa (`tools/measure/collect.mjs:31-33`). A primeira requisição de cada agente é `requests[0].tokens`, como em `tools/measure/collect.mjs:182-186`, e os campos `cacheRead`, `cacheWrite5m`, `cacheWrite1h` e `input` têm a mesma origem de `tools/measure/session-metrics.mjs:50-60`. Pela regra `.claude/rules/measure.md`, `--work` e a configuração descartável ficam fora do repositório. A saída que o `summarize` gravar dentro do repositório vai para `tools/measure/out/`, que não é commitada.

**Braços.** Quatro braços, com dois fatores (R2, R5):

| Braço | Commit entre A e B | `includeGitInstructions` |
|---|---|---|
| `commit-git` | sim | padrão (ligado) |
| `sem-commit-git` | não | padrão (ligado) |
| `commit-semgit` | sim | `false` |
| `sem-commit-semgit` | não | `false` |

Cada sessão é um `claude -p` condutor em haiku, rodado num sandbox git próprio. O condutor lança o agente A, espera o retorno, roda `git commit --allow-empty -m sonda` só nos braços com commit e então lança o agente B: os dois do mesmo tipo `general-purpose` (R1), com o mesmo prompt de uma linha ("responda uma palavra aleatória de 6 letras"), em chamadas sequenciais. Comando base, com `--settings <work>/git-off.json` só nos braços `semgit`:

`CLAUDE_CONFIG_DIR=<cfg> CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS=0 claude -p "<pedido>" --model haiku --setting-sources project,local --strict-mcp-config --tools Agent,Bash --allowedTools Agent "Bash(git commit:*)" --max-budget-usd 0.10 --output-format json`

O ambiente da sessão vem de uma lista de permitidos (`PATH`, `LANG`, `LC_ALL`, `TMPDIR`, `TERM`; no Windows também `SystemRoot`, `ComSpec`, `PATHEXT`, `TEMP`, `TMP` e `CLAUDE_CODE_GIT_BASH_PATH`), com `HOME` (e `USERPROFILE` no Windows) numa pasta vazia nova dentro de `<work>`. Ele passa pelo `execEnv` de `tools/measure/run-batch.mjs:35`, que acrescenta o `CLAUDE_CONFIG_DIR` da configuração descartável e as variáveis do próprio arnês; nenhuma outra variável de quem lança chega à sessão. Assim o `CLAUDE_CODE_SUBAGENT_MODEL` da sessão de quem lança não chega ao agente, e o `general-purpose` herda o haiku do condutor. O `--setting-sources project,local` e o `--strict-mcp-config` seguem o método da sonda de composição (`docs/reports/2026-11-30-sonda-composicao-workflows.md`, seção Método). O `prepare` cria os oito sandboxes `<work>/s-<braço>-<rodada>` (R8). Uma nova tentativa do mesmo item roda num sandbox novo `<work>/s-<braço>-<rodada>-<n>`, e o nome do sandbox usado vai no campo `sandbox` do JSON da sessão. Cada sandbox tem um commit inicial e árvore limpa, e grava `<work>/git-off.json` com `{"includeGitInstructions": false}` fora dos sandboxes, para que o arquivo não apareça no `git status` do braço medido (R5). `<work>` e `<cfg>` ficam num `mktemp -d` sob `/tmp`, para que nenhum CLAUDE.md ancestral (como o da home) entre no contexto medido. O `prepare` grava `user.name` e `user.email` locais em cada sandbox, e o commit da sonda não depende do `~/.gitconfig`.

**Critério AC1, tabela dos quatro braços e conclusão.** São duas rodadas de quatro braços, oito sessões no total (R3), e a ordem dos braços troca na segunda rodada. Antes de cada sessão, `node tools/measure/sonda-e105-prefixo.mjs next --work <work>` soma o `total_cost_usd` dos arquivos `<work>/runs/*.json` já gravados (sessões abortadas incluídas). Ele sai com 0 e imprime o próximo braço quando há folga no teto. Sai com 1 e não indica braço quando não há folga ou quando a última sessão terminou com `is_error`; nesse caso a decisão volta ao delegado. Um subcomando `run --work <work> --config-dir <cfg>` chama o mesmo teste do `next` e grava `<work>/runs/<braço>-<rodada>.pending` antes de lançar. Ele recusa um `--config-dir` dentro do repositório, igual à home, ou igual a `~/.claude` ou ao `CLAUDE_CONFIG_DIR` de quem lança, dentro de um deles ou contendo um deles, também por link. Lança a sessão com um executor próprio, que recusa `claude` sem ambiente ou sem `CLAUDE_CONFIG_DIR`, porque o `defaultExec` de `tools/measure/run-batch.mjs:43` não aceita um ambiente. No fim, troca o `.pending` pelo JSON de saída. O `next` e o `run` saem com 1 se houver `.pending` sem JSON. A sessão só sai se a soma mais US$ 0,12 couber em US$ 1, folga para a última requisição que passa do `--max-budget-usd`. O teste injeta o executor, como no `run-batch`. A cada sessão, o `summarize` lê o `session_id` do JSON de saída para achar a sessão em `<cfg>/projects/`, ordena os agentes dela pelo primeiro carimbo de tempo e toma A e B. Por braço e rodada, a tabela traz:

- de A e de B: `cacheRead` da primeira requisição e o contexto total (`input`, mais as escritas de cache, mais `cacheRead`);
- a fração `B.cacheRead / (A.cacheRead + A.cacheWrite)`;
- o intervalo entre as primeiras requisições de A e de B;
- o custo da sessão;
- a classificação do par: `compartilha` quando a fração é 0,9 ou mais, `parcial` quando fica abaixo disso (R4).

`A.cacheWrite` = `cacheWrite5m + cacheWrite1h`. Um par é inválido (C1, C2 e C6) quando o condutor não lançou dois agentes, quando B começou antes de A terminar, quando o intervalo passa de 300 s (TTL do cache, `tools/measure/collect.mjs:21`), quando, num braço com commit, o `git rev-list --count HEAD` do sandbox gravado no JSON da sessão não é 2, ou quando `A.cacheRead + A.cacheWrite` é 0. Um par inválido entra na tabela marcado e não conta para a conclusão. O `summarize` confere que o contexto médio da primeira requisição de A nos braços `semgit` é menor que nos braços `git`. Se não for, os braços `semgit` ficam inválidos por configuração não aplicada, e a conclusão é inconclusiva. Um braço é `parcial` ou `compartilha` só quando todos os seus pares válidos concordam. Se discordam, a conclusão é inconclusiva. A conclusão é decidida antes da primeira sessão (R4):

- **retrato do git é a causa**, quando, em todos os pares válidos, `commit-git` é `parcial` e `sem-commit-git`, `commit-semgit` e `sem-commit-semgit` são `compartilha`;
- **posição dos pontos de cache**, quando `sem-commit-git` é `parcial` em todos os pares válidos, qualquer que seja o resultado dos braços `semgit`; a sonda fecha sem mudança, como prevê o risco do card;
- **não reproduzida**, quando os quatro braços são `compartilha`; fecha sem mudança, e o relatório anota que o subagente da sonda tem menos ferramentas que o do plano N23;
- **inconclusiva** em qualquer outro padrão, ou com menos de um par válido por braço; a sonda também fecha sem mudança, com o padrão observado registrado.

O `summarize` imprime a tabela em Markdown e a conclusão. Sai com 0 com os oito pares lidos e soma até US$ 1, e com 1 se faltar par ou se a soma passar do teto. O relatório `docs/reports/<data>-sonda-prefixo-cache.md` traz o método (versão da CLI anotada, comando base sem caminhos), a tabela, a conclusão e o custo somado, sem ids nem caminhos. O revisor opus delegado confere o relatório contra a saída do `summarize`. O teste offline (`sonda-e105-prefixo.test.mjs`) monta transcrições sintéticas no formato de `tools/measure/fixtures/transcripts/` e confere as quatro conclusões, os cinco motivos de par inválido, a conferência dos braços `semgit`, a discordância entre pares, a recusa do `next` e do `run` sem folga ou com `.pending` sem JSON, o `run` com executor injetado e que a saída não contém o `session_id`. O teste não chama `claude`.

**Critério AC2, consequências no log.** Com a conclusão no relatório, o orquestrador pede ao roadmap-tracker uma linha de log do E105 que cite o relatório e diga uma de duas coisas. Se o retrato do git for a causa: o critério 3 do E112 se aplica (o `operator.md` recomenda `includeGitInstructions: false` na sessão que lança o workflow) e o critério 3 do E124 se aplica (os passos mecânicos usam um tipo de agente só), e o N12 deixa de depender fraco do N23 (DEC-027). Senão: "sonda fecha sem mudança", com o critério 3 do E112 e o critério 3 do E124 marcados como não aplicáveis. A linha não traz ids de sessão nem caminhos. O E105 vai para `medido` só depois dessa linha.

**Gasto e login.** O gasto está autorizado pela DEC-026: US$ 1, só haiku. Por isso não há DEC de gasto nova (REQ-071). O `next` e o `run` garantem o teto antes de cada sessão, e o `--max-budget-usd 0.10` limita cada sessão. O login na configuração descartável não está coberto: a DEC-032 vale para o E104, terminou com o lote e a cópia foi apagada (log do roadmap, linha do lote fechado). O login fica no H1 (R6). Enquanto ele não se resolve, o script, o teste e o roteiro podem ser integrados, e as sessões pagas esperam. O H1 não é delegável: nenhuma decisão delegada o substitui.

**Entrega sem o H1.** O card tem uma peça só. Sem o H1, integram o script (`prepare`, `next`, `run` e `summarize`), o teste offline e o roteiro. Depois do merge, o E105 vai para `bloqueado` com um BLQ novo ("H1: login da configuração descartável, só o dono"). Quando o H1 se resolver, esse BLQ restaura o E105 para `executando`. Antes disso o E105 nunca vai para `integrado`. O card não trava publicação, porque o N23 não está entre os Must da DEC-027.

## Deixado para o plano

- A divisão em tarefas (script e teste; roteiro; sessões pagas; relatório e log) e a ordem entre elas.
- O texto exato do `<pedido>` do condutor, incluindo a instrução de lançar A e B em mensagens separadas, e a forma de copiar as transcrições da configuração descartável para `<work>` antes de apagá-la.
- O formato do JSON de saída do `summarize` em `tools/measure/out/`, se houver.
- Como conferir no Node do WSL que o `general-purpose` sem `CLAUDE_CODE_SUBAGENT_MODEL` roda em haiku (o `summarize` já lê o `model` de cada requisição e marca divergência).

```json data
{
  "schema": "spec/1",
  "id": "E105",
  "title": "Sonda do prefixo de cache compartilhado",
  "mode": "interactive",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dado o gasto aprovado (DEC-026), quando a sonda termina, então há uma tabela dos quatro braços com o cache_read da primeira requisição e uma conclusão {verify: human; evidence: revisor opus delegado, no relatório em docs/reports/}"
    },
    {
      "id": "AC2",
      "text": "Dada a conclusão, quando é registrada, então o log diz quais consequências ela aciona no E112 e no E124, ou que a sonda fecha sem mudança {verify: human; evidence: orquestrador, no log do roadmap}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Qual tipo de agente forma o par medido?",
      "decision": "general-purpose, lançado pelo condutor haiku sem CLAUDE_CODE_SUBAGENT_MODEL, de modo que herda o haiku.",
      "basis": "É o caso com a maior perda medida no plano N23 (8,9 mil de 62 mil tokens nos agentes sem agentType). Explore e Plan pulam o retrato do git (docs/claude-code-extensibility-reference.md:595) e não serviriam. Não precisa de arquivo de agente no sandbox, que mudaria o git status.",
      "alternative": "Um agente de projeto próprio da sonda em .claude/agents/ do sandbox, com model: haiku.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Como é feito o commit entre os dois agentes?",
      "decision": "O condutor roda git commit --allow-empty -m sonda pelo Bash, liberado só como Bash(git commit:*).",
      "basis": "O commit muda o HEAD e os commits recentes do retrato, deixa a árvore limpa como depois de um commit do workflow e não exige que o condutor escreva arquivo. Risco: o prefixo libera -F, -t e --pathspec-from-file; risco registrado, pedido fixo e sem conteúdo externo, HOME vazia e ambiente por lista de permitidos.",
      "alternative": "Escrever um arquivo e commitá-lo, o que exige Write ou mais regras de Bash.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Quantas sessões e com qual teto por sessão?",
      "decision": "Duas rodadas de quatro braços (oito sessões), com --max-budget-usd 0.10 cada e os subcomandos next e run recusando a sessão seguinte quando a soma mais 0,12 passa de US$ 1 (folga para a última requisição que passa do --max-budget-usd).",
      "basis": "Oito vezes 0,10 dá 0,80, dentro da DEC-026, e a folga de 0,12 por sessão mantém o teto mesmo que uma sessão passe um pouco do seu limite. A segunda rodada separa efeito de ruído de despejo do cache. A sonda de composição, de porte parecido, custou US$ 0,04 (plano N23).",
      "alternative": "Uma sessão por braço (quatro), mais barata e sem como separar ruído.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Qual regra decide a conclusão, fixada antes de gastar?",
      "decision": "Par compartilha quando B.cacheRead / (A.cacheRead + A.cacheWrite) >= 0,9, com A.cacheWrite = cacheWrite5m + cacheWrite1h; se A.cacheRead + A.cacheWrite for 0, o par é inválido (C6). Um braço é parcial ou compartilha só quando todos os seus pares válidos concordam; se discordam, a conclusão é inconclusiva. Retrato do git é a causa quando, em todos os pares válidos, commit-git é parcial e os outros três compartilham. Posição dos pontos de cache quando sem-commit-git é parcial em todos os pares válidos, qualquer que seja o resultado dos braços semgit. Não reproduzida quando os quatro braços compartilham; o relatório anota que o subagente da sonda tem menos ferramentas que o do plano N23. Qualquer outro padrão é inconclusivo. Posição, não reproduzida e inconclusivo fecham sem mudança.",
      "basis": "Fixar a regra antes das sessões evita ajustar o critério ao resultado, desvio já declarado na sonda de composição. 0,9 tolera a diferença da última mensagem e separa bem do caso medido no plano (cerca de 14%).",
      "alternative": "Decidir a conclusão olhando a tabela depois das sessões.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Como os braços sem retrato do git recebem includeGitInstructions: false?",
      "decision": "Por --settings <work>/git-off.json, com o arquivo fora dos sandboxes e --setting-sources project,local.",
      "basis": "Um .claude/settings.json dentro do sandbox apareceria no git status e mudaria o próprio retrato medido. --setting-sources project,local deixa de fora as configurações de usuário.",
      "alternative": "Gravar o settings.json de projeto dentro de cada sandbox dos braços semgit.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "Como a configuração descartável fica autenticada para as sessões pagas?",
      "decision": "A DEC-032 não é estendida por esta spec. As sessões pagas esperam o H1. Script, teste e roteiro podem ser integrados antes.",
      "basis": "A DEC-032 é do E104, valia até o fim do lote, e a cópia foi apagada (log do roadmap). O intake proíbe presumir a extensão, e credencial nunca é inventada.",
      "alternative": "Recopiar o token da sessão sob a DEC-032.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R7",
      "question": "Onde ficam script, roteiro, teste e relatório?",
      "decision": "tools/measure/sonda-e105-prefixo.{mjs,md,test.mjs}, e o relatório em docs/reports/<data>-sonda-prefixo-cache.md.",
      "basis": "Segue o padrão de tools/measure/sonda-e41-ac2b.* e dos relatórios de sonda em docs/reports/. O ponto de evidência do AC1 é docs/reports/.",
      "alternative": "Um script descartável fora do repositório, sem teste, como na sonda de composição.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R8",
      "question": "As sessões compartilham sandbox?",
      "decision": "Um sandbox novo por tentativa: <work>/s-<braço>-<rodada> na primeira, <work>/s-<braço>-<rodada>-<n> nas seguintes, com o nome gravado no campo sandbox do JSON da sessão.",
      "basis": "O caminho de trabalho entra no prompt de sistema. Um caminho distinto por sessão impede que uma sessão leia o prefixo dinâmico deixado pela anterior, e o commit de um braço não vaza para o seguinte.",
      "alternative": "Um sandbox só, com sessões espaçadas além do TTL de 300 s.",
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
      "workaround": "Integrar script, teste offline e roteiro. As sessões pagas, o relatório e o log esperam o H1, que é reservado ao dono em pessoa: nem o delegado opus (DEC-021) nem o fable decidem cópia de credencial ou login novo em configuração descartável; a autorização da DEC-032 valia só para o E104 e terminou com o lote."
    }
  ],
  "externalEffects": [
    {
      "id": "X1",
      "what": "Até oito sessões pagas de claude -p em haiku, cada uma com --max-budget-usd 0.10 e soma até US$ 1 (DEC-026), numa configuração descartável fora do repositório.",
      "target": "API do Claude (conta do dono)"
    }
  ],
  "edgeCases": [
    {
      "id": "C1",
      "input": "O condutor lança A e B na mesma mensagem, em paralelo, ou o intervalo entre as primeiras requisições de A e B passa de 300 s.",
      "expected": "B começa antes de A terminar, ou o TTL do cache venceu. O par fica inválido na tabela e não conta para a conclusão."
    },
    {
      "id": "C2",
      "input": "Num braço com commit, o condutor não roda o git commit.",
      "expected": "git rev-list --count HEAD no sandbox dá 1. O par fica inválido."
    },
    {
      "id": "C4",
      "input": "Uma sessão termina com is_error, por limite de orçamento ou falta de login.",
      "expected": "O custo dela entra na soma. O next sai com 1 e não indica o próximo braço, e a decisão volta ao delegado."
    },
    {
      "id": "C5",
      "input": "A soma gasta mais US$ 0,12 passa de US$ 1 antes da oitava sessão.",
      "expected": "O next e o run recusam a sessão. O summarize conclui com os pares válidos que houver, ou inconclusivo com menos de um par válido por braço."
    },
    {
      "id": "C6",
      "input": "A primeira requisição de A não lê nem escreve cache (A.cacheRead + A.cacheWrite = 0).",
      "expected": "A fração não é calculável. O par fica inválido e não conta para a conclusão."
    }
  ]
}
```
