# E53: nova linha de base de parada-retomada

Lote pago da variante `parada-retomada` do arnês `tools/measure` sobre o candidato `d4ac4ee1b1201a8232f7df135f47c5e532bc3892` (`productivity-tools` `2.6.0`, branch `release/pos-2.6.0`), em config descartável (`D:/claude-e53-cfg`) e worktree isolado (`D:/claude-e53-cand`), com `--model opus`, `--permission-mode bypassPermissions` e `--ratify between`.

Decisões que regem o lote: **DEC-017** (meta de 3 válidas, uma por vez, teto de US$ 18, limite de US$ 6 por execução, reserva de US$ 5,50), **DEC-039** (comparação das sessões copiadas contra a config descartável), **DEC-040** (autorização do dono em `d4ac4ee`, teto US$ 18), **DEC-041** (`disableClaudeAiConnectors: true` na config descartável, ratificada pelo dono) e **DEC-042** (continuidade sem mudança após constatação sobre o E49).

## Resumo

- **3 válidas e integradas** (`d4ac4ee`), mais **1 inválida** por cota semanal (`retomada-incompleta`, erro 429). O lote fechou pelo `lote-gate.mjs` com veredito `fechar` (exit `3`) ao atingir 3/3 válidas.
- **Limites novos para a 2.7.0 (`DEC-043`, definitivos com `n=3`, escopo sem antecipação pela DEC-042):** `opus 5`, `sonnet 11`, `ponderado sem haiku 420` (sem margem, igual ao maior valor limpo das válidas), e `haiku 52` apenas como limite de alerta (`máximo 47 + 5`).
- **Custo total do E53:** **US$ 15,23** (`15,228009`) de **US$ 18,00**, somando 3 válidas (**US$ 11,50**) e 1 inválida (**US$ 3,73**). O custo de CLI das execuções inválidas não é gravado pelo arnês (`aggregate.json` sem `costUsd`/`cliCostUsd`); para a inválida, o `lote-gate.mjs` usa o `extract` de `tools/measure/session-metrics.mjs` sobre as transcrições em `private/transcripts/1/`.
- **Ambiente de lançamento:** em todas as execuções foram removidas as variáveis `CLAUDE*` herdadas da sessão orquestradora (exceto `CLAUDE_CODE_GIT_BASH_PATH`), além de `ANTHROPIC_API_KEY`, `ANTHROPIC_AUTH_TOKEN` e `KEENABLE_API_KEY`, garantindo isolamento da config descartável (`claude 2.1.332`, `superpowers@pos23-fixo 7.0.0 bb92a77`).

## Composição e efeito esperado (DEC-042)

Composição do candidato `d4ac4ee`: **E47, E48 e E49 integrados** (além de E42–E46 e E50–E52).

- **E49 (efeito esperado vs. observado):** E49 integrado no candidato, mas sem efeito nesta base. A antecipação só liga com `args.targetBranch` ou com `releaseBranch` no `release.config.json` (DEC-018), e o sandbox tem o `releaseBranch` só no `roadmap.config.json` (errata da linha 58 da spec do E53). A sessão não passou `targetBranch`, nem na parada nem na retomada, que é uma sessão nova. `preflight-early` teve `0` chamadas nas duas fases em todas as execuções válidas, contra mais de `0` esperado. `sonnet` (`11`) e ponderado sem haiku (`420`) não têm o acréscimo de cerca de `2` e cerca de `40` previsto, e a retomada não mediu os portões de novo pelo agente antecipado. Os limites desta base valem para o caminho sem antecipação.
- **E48 e E47:** sem efeito esperado neste cenário (`generated: true` e testes removidos declarados não são usados no cenário E5 do sandbox), confirmado nas 3 válidas.

## Execuções

| # | Saída (`D:/claude-e53-out/`) | Plugin | Situação | haiku | sonnet | opus | ponderado | sem haiku | Custo (US$) | Origem do custo |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | `parada-retomada-20261127-001415` | `d4ac4ee` | **válida** e integrada | 46 | 11 | 5 | 466 | 420 | 3,8306 | `attemptCostUsd` (`cliCostUsd` 2,4466) |
| 2 | `parada-retomada-20261127-003401` | `d4ac4ee` | **válida** e integrada | 45 | 11 | 5 | 465 | 420 | 3,7834 | `attemptCostUsd` (`cliCostUsd` 2,3732) |
| 3 | `parada-retomada-20261127-004948` | `d4ac4ee` | **inválida** (`retomada-incompleta`, 429) | — | — | — | — | — | 3,7298 | transcrições (`extract` / `session-metrics.mjs`; CLI não gravado) |
| 4 | `parada-retomada-20261128-235712` | `d4ac4ee` | **válida** e integrada | 47 | 11 | 5 | 467 | 420 | 3,8842 | `attemptCostUsd` (`cliCostUsd` 2,4740) |

Pesos do ponderado: `haiku 1`, `sonnet 20`, `opus 40`. Nas três válidas: `modelDivergence: false` (parada e retomada em `opus`, zero ressalvas de modelo), `extraRounds: 0`, `fixCalls: 0`, `perTask` entre `81` e `81,33`. Conferência **DEC-039:** `8` sessões em `D:/claude-e53-cfg/projects/`, `8` copiadas nas 4 pastas de saída (**0 sessões fora do custo**).

## Comparação com a decisão 060 do pós-2.3.0

- Na decisão 060 do pós-2.3.0 (E39, `n=2` provisório), os limites eram `opus 5`, `sonnet 11` e `ponderado sem haiku 420` (com uma válida em `sonnet 12 / 440` por gatilho `discovery-retry3` e `haiku 49–50`).
- No E53 (`n=3` definitivo, sem antecipação), `opus 5`, `sonnet 11` e `ponderado sem haiku 420` se mantiveram estáveis em **100% das 3 válidas**, com redução adicional no `haiku` (`45–47`, contra `49–50` no E39) e eliminação de erros de releitura/cópia de captura.

## Observações do passo 9

- **(a) `runToken` e releitura (E43):** nas 3 válidas (e na tentativa 3), o `runToken` gerado na `retomada` diferiu do `runToken` da `parada`, e não houve nenhuma invocação real de releitura (`capture.mjs line`) em nenhuma execução; portanto, nenhuma linha aceita na retomada usou nonce da parada. Pendência do E43 fechada.
- **(b) Total do `vitest` (DEC-033):** não observável neste lote, pois o único portão do sandbox usa `node --test`. A pendência permanece fora do escopo deste roadmap.
- **(c) `--model` no `run-baseline.mjs` (E51, achado m1):** o lote rodou diretamente via `run-batch.mjs --model opus` (ruling R1 da spec do E53), sem alterar nem executar `run-baseline.mjs`. Pendência do E51 fechada com este registro.
- **(d) Gatilhos (DEC-009, DEC-015, DEC-019):**
  - **Releitura falhando (`DEC-009`):** `0` ocorrências (`0` chamadas a `capture.mjs line`).
  - **Aspas perdidas (`DEC-015`):** `0` casos causados por `shq` em valores aspeados. Na Execução 1 (fase `parada`), o agente haiku omitiu a aspa dupla de abertura no argumento URL-encoded de `verify-run.mjs group %7B...`, gerando `status-executing-retry2` (recuperado na 2ª tentativa); nas Execuções 2 e 4, `0` ocorrências.
  - **Rótulos de repetição (`DEC-019`):** `1` rótulo na Execução 1 (`status-executing-retry2`), `0` na Execução 2 e `0` na Execução 4; `0` rótulos terminados em `-retry` sem número; `0` `discovery-retry3`; nenhuma válida acima de 2 rótulos.

## Evidências (`SHA256SUMS` e `aggregate.json`)

Todas as 4 pastas passaram na verificação integral de `SHA256SUMS` (`0` divergências).

| # | Pasta | Linhas `SHA256SUMS` | `sha256` de `aggregate.json` | `sha256` de `SHA256SUMS` |
|---|---|---|---|---|
| 1 | `parada-retomada-20261127-001415` | 158 (OK) | `24eed8fe4bbd2d6b27f243b45df80b532223d0cbd49525b7aeb183e0c99042a7` | `e35bf76eb6535ccfb301c93937e29f95737929e90ac65a5959ca82ac12521ae1` |
| 2 | `parada-retomada-20261127-003401` | 158 (OK) | `0d44f63f84686dbb5a21ffee790ae3b545d44a4ae6ef0aca8b36e712f96c4ad8` | `02f462f4e2bbab0bf4b2b16f3ec6846a555a2c7a6eebde014de61a47b25dd521` |
| 3 | `parada-retomada-20261127-004948` | 152 (OK) | `b53af428c6b4c71e990a8d8e5a401c964fe83c43de4b06de79f7242ee4e6f0ad` | `b4d066dc97ab5d738b4e1443017747cae87621e7b183c5702ed287bb54e9f77b` |
| 4 | `parada-retomada-20261128-235712` | 161 (OK) | `1df513b7439fb01c7d28a91a46761b3c685117bf1f26fa5337c9dfec43e8d9b1` | `23a3ba6390cda20f660e5df286e3d130021091aeb938d006ab9241dadac25430` |
