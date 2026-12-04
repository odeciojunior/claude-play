# Spec E104 -- Linha de base da 2.10.4 no cenário fixo

Card E104 do roadmap pós-2.10.4 (`docs/plans/2026-12-04-roadmap-pos-2-10-4.md`, seção "### E104"; plano N02). Requisitos: REQ-004, REQ-027, REQ-036, REQ-057, REQ-058, REQ-059, REQ-071. Decisões: DEC-013 (base no cenário fixo, variante parada-retomada), DEC-025 (gasto aprovado), DEC-029 (nada de context-mode).

## Intenção

Medir a 2.10.4 publicada no cenário fixo do arnês `tools/measure`, variante `parada-retomada`, para que a 2.12.0 e a 2.13.0 tenham base comparável. É a primeira execução real do workflow desde a 2.8.0 e a primeira do arnês no WSL (até aqui ele só rodou no Windows). O trabalho tem três partes, em ordem fixa: (1) higiene da issue #42 e conferências sem custo, que são código e testes; (2) o lote pago, que só começa com (1) integrado e verde; (3) o relatório público em `docs/reports/`.

## Escopo

Dentro:

- Parte 1 (código e testes, sem gasto): ambiente do `claude -p` sem `CLAUDE*` nem `ANTHROPIC*` herdados no `run-batch.mjs`; entregável do `lote-gate.mjs` passado por argumento no lugar do `E53` fixo; as duas lacunas do `lote-gate.mjs` da #42 (subpasta ignorada e custo `0` no lugar de desconhecido); registro das sessões fora do resumo (DEC-039 do pós-2.6.0); `targetBranch` opcional nos prompts da variante `parada-retomada` (#34); duração por fase no `aggregate.json`; roteiro de conferências sem custo sobre a tag `productivity-tools--v2.10.4`.
- Parte 2 (paga, DEC-025): três execuções válidas, uma por vez, com `--plugin-dir` numa worktree destacada da tag, fora do repositório, configuração descartável, teto de US$ 18 e parada acima de US$ 6 por execução.
- Parte 3: relatório em `docs/reports/` com contagens por modelo, custo e duração por fase, o gatilho da #20 e o caminho antecipado da #34, sem nomes de projeto privado e sem caminhos.

Fora:

- Arquivos do porte agy e tudo o que o E103 toca (`lib/agy-routing.mjs`, `scripts/agy-bridge.*`, `coordinator-agy.py`, `roadmap-release-agy.py`, `preflight.mjs`, `SKILL.md` e referências dos skills, `.claude/rules/workflows-and-lib.md`). Este card não muda nenhum arquivo em `plugins/`.
- Corrigir a #20 ou a #34: aqui só se mede. Defeito bloqueante achado vira card antes do E124.
- Execução real dedicada (só com DEC nova, DEC-013); o coletor do N01 (E108); qualquer avaliação de context-mode (DEC-029).
- Item 3 da #42 (`plugin.commit` lido do HEAD de `--plugin-dir`): segue mitigado por procedimento, porque a worktree destacada na tag tem o HEAD igual ao commit da tag.

O que não fazer:

- Não rodar `run-batch.mjs` com `claude -p` real antes de a Parte 1 estar integrada e o roteiro sem custo sair verde por inteiro.
- Não lançar uma execução sem o `lote-gate.mjs` ter dito `pode-seguir` logo antes, nem com `--max-budget-usd` diferente do `nextMaxBudgetUsd` que ele devolveu.
- Não copiar credencial, `.credentials.json` nem nada da configuração descartável para o repositório; `--work`, `--out` e `--config-dir` ficam fora do repositório (`.claude/rules/measure.md`), e o que for para `tools/measure/out/` não é commitado.
- Não escrever no relatório nomes de pasta, caminhos absolutos, ids de sessão nem nomes de projeto privado.
- Não mexer nos arquivos do E103.

## Desenho

**Critério AC1, ambiente limpo.** Hoje `execEnv` (`tools/measure/run-batch.mjs:33`) devolve `{ ...process.env, ...CLAUDE_ENV }` e `defaultExec` o usa no `spawn` (`tools/measure/run-batch.mjs:38`); a configuração descartável só valia porque o operador exportava `CLAUDE_CONFIG_DIR` à mão, já que `promptArgs` (`tools/measure/run-batch.mjs:250-259`) não passa a pasta e nada no arquivo define `CLAUDE_CONFIG_DIR`. O novo `execEnv(cmd, base, { configDir })`, para `cmd === 'claude'`, parte de `base` sem nenhuma chave que comece por `CLAUDE` ou `ANTHROPIC` (comparação sem diferenciar caixa, para cobrir o ambiente do Windows), e então acrescenta só o que o próprio arnês define: `CLAUDE_CONFIG_DIR` com o `resolve(--config-dir)` do argumento (nunca o valor herdado), `CLAUDE_CODE_GIT_BASH_PATH` herdado apenas quando `process.platform === 'win32'`, e `CLAUDE_ENV`. Para os demais comandos (`git`, `node`) o ambiente segue como está. O `defaultExec` recebe `configDir` das opções. Teste novo em `tools/measure/run-batch.test.mjs`: com um `base` que contém `CLAUDECODE`, `CLAUDE_CODE_SUBAGENT_MODEL`, `CLAUDE_EFFORT`, `CLAUDE_CONFIG_DIR` de outra pasta, `ANTHROPIC_API_KEY`, `ANTHROPIC_AUTH_TOKEN` e `anthropic_base_url`, nenhuma delas chega ao objeto devolvido, e `CLAUDE_CONFIG_DIR` é a pasta do argumento; outro teste confere que um `exec` injetado recebe esse ambiente na chamada da fase `parada` e da `retomada`. Na mesma parte, o `lote-gate.mjs` deixa de fixar o card: a constante `DELIVERABLE = 'E53'` (`tools/measure/lote-gate.mjs:21`) dá lugar a uma opção obrigatória `--entregavel <Ennn>` em `OPTIONS` e `parseArgs` (`tools/measure/lote-gate.mjs:346-362`), validada por `^E\d+$`, que `checkAuthorization` (`tools/measure/lote-gate.mjs:70-87`) compara com a coluna Entregável; o comentário de `LIMITS` (`tools/measure/lote-gate.mjs:15-17`) passa a citar a DEC-025 deste roadmap, com os mesmos valores (teto 18, 6 por execução, meta 3). Em `tools/measure/lote-gate.test.mjs`, o ajudante `row` (linha 28) e a tabela da linha 125 recebem o entregável por parâmetro, e um teste novo mostra que uma DEC do `E53` é recusada quando o lote pede `E104`, e a falta de `--entregavel` sai com código 2. Também na Parte 1, as duas lacunas restantes da #42 no `lote-gate.mjs`: em `gate` (`tools/measure/lote-gate.mjs:284`), uma subpasta de `--out` sem o prefixo `parada-retomada-` que contenha `aggregate.json` vira motivo de `parar`; em `costOfAllSubfolders` (`tools/measure/lote-gate.mjs:114-122`), pasta incompleta sem `private/transcripts/` dá `usd: null` com o motivo "sem pasta de transcrições", e custo desconhecido de uma execução vira `parar` (o teto da DEC-025 não pode ser conferido sem ele). O registro das sessões fora do resumo (#42 item 2): antes de cada fase o `run-batch.mjs` guarda o conjunto de `.jsonl` em `<configDir>/projects/` (as funções das linhas 321, 376 e 739-769 já percorrem essa pasta); depois da fase, as sessões novas que não estão no resumo são copiadas para `private/transcripts/<k>/` (entram no custo que o `lote-gate.mjs` soma) e o `aggregate.json` registra só a contagem `extraSessions`, sem ids. Cada mudança tem teste nos dois arquivos de teste citados na evidência.

**Critério AC1, peças que preparam o lote (sem verificação paga).** `targetBranch` (#34, REQ-059): a variante `parada-retomada` monta os prompts em `tools/measure/make-scenario.mjs:456-458` (`run E5` e `resume E5`); uma opção nova `--target-branch <branch>` do `run-batch.mjs`, repassada ao `makeScenario`, acrescenta aos dois prompts o pedido de alvo que o `SKILL.md` do roadmap-release já entende (linha 49 do skill na tag: "a branch: `{"targetBranch":...}`"), com o valor `release/sandbox`, que é o `releaseBranch` do sandbox (`plugins/productivity-tools/skills/roadmap-release/scripts/make-sandbox.mjs:57`). Sem a opção os prompts ficam idênticos aos de hoje, e um teste em `tools/measure/run-batch.test.mjs` confere os dois casos. Duração por fase: o extrator já calcula `duration_ms` por execução (`tools/measure/session-metrics.mjs:325,379`) e o `run-batch.mjs` chama o extrator uma vez para a parada e outra para a retomada (`tools/measure/run-batch.mjs:2686,2725`); o `aggregate.json` de cada tentativa passa a levar `phases.parada.durationMs` e `phases.retomada.durationMs` (números, sem caminho), com teste. O sandbox já sai com `install: ''` (`plugins/productivity-tools/skills/roadmap-release/scripts/make-sandbox.mjs:48`), o que o N02 pede para o reuso do E99 aparecer; não há mudança, só a conferência sem custo abaixo.

**Conferências sem custo (porta de entrada da Parte 2).** O roteiro roda nesta ordem, e qualquer item vermelho para tudo antes do gasto: (a) `node --test "tools/**/*.test.mjs"` verde na release branch, com a Parte 1 integrada; (b) `git worktree add --detach <pasta fora do repositório> productivity-tools--v2.10.4` e `readPluginDir` (`tools/measure/run-batch.mjs:121-135`) sobre `<worktree>/plugins/productivity-tools` devolvendo versão `2.10.4` e commit `e08340c8246317be92d7fb8f809f7f016ba71830`; (c) `claude plugin validate` sobre a mesma pasta; (d) o cenário `parada-retomada` montado por `makeScenario` numa `--work` fora do repositório, sem lançar `claude`, com os prompts levando `release/sandbox` e o `release.config.json` do sandbox com `install` vazio; (e) os módulos do plugin que o arnês importa da árvore de trabalho (`tools/measure/run-batch.mjs:20-22`: `load-pure.mjs`, `make-sandbox.mjs`, `verify-run.mjs`) carregam no Node do WSL, mesmo com o E103 andando em paralelo; (f) com o ambiente limpo (sem `CLAUDE*` nem `ANTHROPIC*`), `CLAUDE_CONFIG_DIR=<config descartável> claude --version` e `CLAUDE_CONFIG_DIR=<config descartável> claude auth status`, este informando sessão autenticada; a versão da CLI é anotada. Sem login, o roteiro para aqui, antes de qualquer gasto, e o orquestrador recopia o token (DEC-032); (g) `node tools/measure/lote-gate.mjs --out <pasta do lote vazia> --commit e08340c8246317be92d7fb8f809f7f016ba71830 --autorizacao <DEC> --entregavel E104 --decisions docs/plans/roadmap-pos-2-10-4/decisions.md` devolvendo `pode-seguir` com `nextMaxBudgetUsd` `3.00`. O item (g) só fica verde com a DEC que cita o SHA (DEC-031, R3).

**Critério AC2, o lote pago.** Só depois do roteiro verde. A configuração descartável (fora do repositório) repete a do E53 para que a base seja comparável: `superpowers` fixo na mesma versão e commit do E53 e `disableClaudeAiConnectors: true`; o login nela é a cópia autorizada pelo dono (DEC-032): só o token de acesso da sessão, sem o token de renovação, em arquivo de modo 600, refeita se o token vencer e apagada depois do lote. Cada execução: `lote-gate.mjs` com `pode-seguir`; depois `node tools/measure/run-batch.mjs --variant parada-retomada --runs 1 --work <fora> --out <fora>/parada-retomada-<carimbo> --config-dir <descartável> --permission-mode bypassPermissions --model opus --ratify between --plugin-dir <worktree>/plugins/productivity-tools --target-branch release/sandbox --max-budget-usd <nextMaxBudgetUsd>`; o `--max-budget-usd` vale por sessão, e como o `lote-gate.mjs` o limita a US$ 3 e a metade do que falta (`tools/measure/lote-gate.mjs:332`), cada execução fica em até US$ 6 e o lote no teto de US$ 18. A autenticação é conferida sem custo no item (f); se ainda assim uma execução não autenticar, a tentativa termina sem sessão nem custo, o `lote-gate.mjs` diz `parar` e o lote espera o token ser recopiado; a única cópia de credencial permitida é a da DEC-032, e nenhum contorno usa `claude setup-token` nem reintroduz `ANTHROPIC_API_KEY` ou `CLAUDE_CODE_OAUTH_TOKEN`. O `aggregate.json` registra `plugin.version` `2.10.4` e `plugin.commit` igual ao commit da tag porque o `--plugin-dir` aponta para a worktree destacada (`tools/measure/run-batch.mjs:121-135`), e o `contractFaults` do `lote-gate.mjs` (`tools/measure/lote-gate.mjs:172-178`) recusa outro commit. O lote fecha quando o `lote-gate.mjs` diz `fechar` (3 válidas) ou para em `parar`; parar por limite volta ao delegado.

**Critério AC2, o relatório.** Arquivo `docs/reports/<data>-E104-linha-de-base-2-10-4.md`, no molde de `docs/reports/2026-11-28-E53-linha-de-base-parada-retomada.md`, mas sem as pastas e unidades que aquele cita: cada execução identificada só pelo número de ordem. Conteúdo: versão `2.10.4` e commit da tag; tabela por execução com contagens haiku, sonnet e opus, ponderado e ponderado sem haiku (pesos `tools/measure/run-batch.mjs:27`), custo e situação; duração da parada e da retomada (`phases.*.durationMs`); o gatilho da #20, contado pelos rótulos de repetição (`-retry<n>`, segunda a quinta carga, releitura) que o `lote-gate.mjs` já reconhece, com `discovery-retry3` e `plan-load2` separados; o caminho antecipado da #34, pelas chamadas de `preflight-early` na parada e na retomada (no E53 foram 0 nas duas); o reuso do E99 (sandbox sem `install`) e do E102 na retomada; total gasto contra o teto; contagem de `extraSessions`; e a lista dos defeitos bloqueantes, cada um com o card criado antes do E124. Os números vêm do `aggregate.json` e da saída do `lote-gate.mjs`; os `sha256` do `aggregate.json` e do `SHA256SUMS` entram como evidência, sem caminho. A revisão é de um opus delegado, que confere também a ausência de nomes de projeto e caminhos.

## Deixado para o plano

- Divisão em tarefas da Parte 1 (até 4 arquivos por tarefa: `run-batch.mjs` e seu teste, `lote-gate.mjs` e seu teste, `make-scenario.mjs`) e os nomes exatos dos testes novos.
- Texto exato do pedido de `targetBranch` acrescentado aos prompts, conferido contra a linha 49 do `SKILL.md` da tag.
- Onde fica o roteiro das conferências sem custo (lista no plano, executada pelo orquestrador no Bash).
- Nome da DEC que cita o SHA, registrada pelo roadmap-tracker.

```json data
{
  "schema": "spec/1",
  "id": "E104",
  "title": "Linha de base da 2.10.4 no cenário fixo",
  "mode": "interactive",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dado o ambiente com variáveis CLAUDE* e ANTHROPIC*, quando o run-batch lança uma execução, então nenhuma delas chega à execução e o lote-gate não fixa o card de um lote antigo {verify: test; evidence: node --test tools/measure/run-batch.test.mjs tools/measure/lote-gate.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dado o gasto aprovado (DEC-025), quando o lote termina, então há 3 execuções válidas dentro do teto (DEC-025) o agregado registra a versão 2.10.4 e o commit da tag, e há um relatório com contagens por modelo, custo e duração por fase, o gatilho da #20 e o caminho antecipado da #34, sem nomes de projeto nem caminhos {verify: human; evidence: revisor opus delegado, no relatório em docs/reports/}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Como o run-batch tira CLAUDE* e ANTHROPIC* do ambiente sem perder a configuração descartável?",
      "decision": "execEnv remove toda chave herdada que comece por CLAUDE ou ANTHROPIC (sem diferenciar caixa) e acrescenta só CLAUDE_CONFIG_DIR vindo do argumento --config-dir, CLAUDE_CODE_GIT_BASH_PATH herdado apenas no Windows e CLAUDE_ENV.",
      "basis": "DEC-025 pede ambiente sem CLAUDE* e ANTHROPIC*; promptArgs não passa a pasta de configuração, que hoje só chega pelo CLAUDE_CONFIG_DIR exportado à mão, e filtrá-lo sem repô-lo levaria o claude -p à configuração real do usuário.",
      "alternative": "Lista de exclusão com nomes fixos (CLAUDECODE, CLAUDE_CODE_SUBAGENT_MODEL, ANTHROPIC_API_KEY...), que deixa passar variáveis novas.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Como o lote-gate deixa de fixar o E53?",
      "decision": "Opção obrigatória --entregavel <Ennn>, comparada com a coluna Entregável da DEC; os LIMITS ficam iguais e passam a citar a DEC-025.",
      "basis": "Trocar a constante por E104 repetiria o defeito no próximo lote; os valores de LIMITS já coincidem com a DEC-025.",
      "alternative": "Trocar a constante DELIVERABLE para E104.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "A DEC-025 não cita o SHA do candidato, que o checkAuthorization exige: afrouxar a conferência ou registrar a autorização com o SHA?",
      "decision": "Manter a conferência do SHA; o lote só começa depois de uma DEC do roadmap-tracker que autorize o E104 citando e08340c8 e o teto US$ 18 (DEC-031).",
      "basis": "A conferência prende o gasto ao candidato medido e foi guarda deliberada do E53; afrouxá-la para aceitar nome de tag tira essa garantia.",
      "alternative": "Aceitar a tag productivity-tools--v2.10.4 no lugar do SHA na decisão.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Como a sessão passa targetBranch sem mudar o cenário das outras variantes?",
      "decision": "Opção --target-branch do run-batch, repassada ao makeScenario, que acrescenta o alvo release/sandbox aos dois prompts da parada-retomada; sem a opção os prompts ficam como hoje.",
      "basis": "O N02 e a DEC-013 já descrevem o cenário com targetBranch (#34); opcional, não muda os testes nem as variantes existentes.",
      "alternative": "Mudar o prompt padrão da parada-retomada para sempre levar o alvo.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Onde rodam o arnês e o plugin medido?",
      "decision": "O arnês roda da release branch com a Parte 1 integrada; o plugin vem de --plugin-dir numa worktree destacada da tag productivity-tools--v2.10.4, fora do repositório, cujo HEAD é o commit da tag.",
      "basis": "O card pede --plugin-dir na worktree da tag; o HEAD destacado mantém mitigado o item 3 da #42 sem mudar readPluginDir.",
      "alternative": "Instalar a 2.10.4 do marketplace na configuração descartável.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "Como medir a duração por fase que o relatório exige?",
      "decision": "O aggregate.json de cada tentativa leva phases.parada.durationMs e phases.retomada.durationMs, tirados do duration_ms do extrator de cada fase.",
      "basis": "O agregado de hoje não guarda duração; o extrator já a calcula por fase.",
      "alternative": "Calcular a duração no relatório a partir das transcrições privadas.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R7",
      "question": "Custo desconhecido de uma pasta incompleta deve parar o lote?",
      "decision": "Sim: pasta sem transcrições dá custo null e o lote-gate diz parar.",
      "basis": "Sem o custo não há como conferir o teto da DEC-025; é também o que a sonda de autenticação produz quando falha.",
      "alternative": "Tratar custo desconhecido como zero e seguir.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": [],
  "externalEffects": [
    {
      "id": "X1",
      "what": "Três ou mais execuções pagas de claude -p (variante parada-retomada) dentro do teto de US$ 18, uma por vez, cada uma liberada pelo lote-gate.",
      "target": "API da Anthropic, conta do dono (DEC-025)"
    },
    {
      "id": "X2",
      "what": "Instalar o superpowers fixo do E53 na configuração descartável.",
      "target": "marketplace de plugins (download pela rede)"
    }
  ],
  "edgeCases": [
    {
      "id": "C1",
      "input": "Primeira execução em que o claude -p não autentica no WSL.",
      "expected": "A tentativa termina sem sessão nem custo, o lote-gate diz parar e o lote espera o token ser recopiado (DEC-032), sem repor ANTHROPIC_API_KEY."
    },
    {
      "id": "C2",
      "input": "Uma execução passa de US$ 6 ou o acumulado chega ao teto.",
      "expected": "O lote-gate diz parar e a decisão volta ao delegado (DEC-025)."
    },
    {
      "id": "C3",
      "input": "Subpasta de --out sem o prefixo parada-retomada- com aggregate.json.",
      "expected": "O lote-gate diz parar e nomeia a subpasta sem caminho absoluto."
    },
    {
      "id": "C4",
      "input": "Conferência sem custo vermelha (testes, worktree da tag, validate, módulos importados ou lote-gate).",
      "expected": "Nenhuma execução paga começa; o defeito é corrigido ou vira card."
    }
  ]
}
```
