# E54: roteiro de publicação da productivity-tools 2.7.0 e marketplace-tools 1.4.0

Data: 2026-11-28. Pré-autorizado condicionalmente pelo dono em 2026-11-28 (autorizações A e B condicionadas a 100% dos portões verdes, R1 exata e `main` intacto em `fb371ab`, exceção R1 aprovada na `DEC-044` e fechamento da `#8` com nota da `DEC-042`).

## Estado conferido

| Item | Valor |
|---|---|
| `origin/main` e `git ls-remote origin refs/heads/main` | `fb371abe30cd0f70616df45d0587a08e4d5a6eb0` (`fb371ab`) |
| `main` local | `fb371ab` |
| `release/pos-2.6.0` (antes do roteiro) | `bb256bc2dd0f880df22f24141784972fabd1c17e` (`bb256bc`) |
| Árvore `plugins/` na release | `993d2b1342045965ac7f8d49352bd9abfb5c30eb` |
| `main` ancestral da release | sim (`git merge-base --is-ancestor main HEAD` = 0; avanço é fast-forward) |
| Tags no remoto antes da publicação | até `productivity-tools--v2.6.0` (`a492b28b` -> `b443374`); `marketplace-tools` sem tag prévia |
| Versões | `productivity-tools 2.7.0`, `marketplace-tools 1.4.0` (`plugin.json`, `README.md`, `flow.test.mjs`, `check-roadmap.mjs` linha 1 = `2.7.0 format 1`, `check-roadmap.test.mjs`) |
| Notas de release | `docs/releases/2026-11-28-productivity-tools-2.7.0.md` e `docs/releases/2026-11-28-marketplace-tools-1.4.0.md` |
| Branch de volta `productivity-tools` | `volta/productivity-tools-2.7.1` em `a11f369` (`D:/claude-e54-volta-pt`), a partir de `bb256bc` com árvore `plugins/productivity-tools` e `tools/measure` restaurada de `productivity-tools--v2.6.0` e versão `2.7.1` |
| Branch de volta `marketplace-tools` | `volta/marketplace-tools-1.4.1` em `8b9cab3` (`D:/claude-e54-volta-mt`), a partir de `bb256bc` com `plugins/marketplace-tools` restaurado de `fb371ab` (1.3.0) e versão `1.4.1` |

## Efeito de cada branch de volta

- **`volta/productivity-tools-2.7.1`:** restaura `plugins/productivity-tools` para a 2.6.0 e também restaura `tools/measure` para o estado de `productivity-tools--v2.6.0` (pois os testes de `tools/measure` importam scripts do plugin). Se publicada, desfaz em `main` as correções de `tools/measure` das issues `#21`, `#22`, `#23` e `#26` e remove `lote-gate.mjs`; os comentários das issues `#21`–`#23` e `#26` deixam de valer se essa volta entrar em `main`.
- **`volta/marketplace-tools-1.4.1`:** restaura apenas `plugins/marketplace-tools` para o conteúdo da 1.3.0 (`fb371ab`), desfazendo apenas o item D2a do E50 (`#29`), sem afetar `productivity-tools` nem `tools/measure`.
- Como este roteiro e o fecho do tracker entram em `main` depois da base `bb256bc` dos branches de volta, uma eventual volta em `main` usa `git merge --no-ff volta/<plugin>-<patch>` (preservando os docs mais novos em `main`), mediante novo "sim" do dono.

## Conferência R1 e fechamento do E53

- **Conferência R1 (`git diff --numstat d4ac4ee bb256bc -- plugins/ tools/measure/`):**
  - `1 1 plugins/marketplace-tools/.claude-plugin/plugin.json`
  - `1 1 plugins/productivity-tools/.claude-plugin/plugin.json`
  - `1 1 plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs`
  - `1 1 plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs`
  - `8 8 plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.test.mjs`
- **DEC-044 (`Origem: dono`, `vigente`):** aprovou a exceção R1 acima sem invalidar o lote do E53.
- **Fecho do E53:** `E53` em `na-branch` (`f75443b`), revisão final T3 sem bloqueantes (`docs/reports/2026-11-26-E53-revisao-final.md`), lote de medição concluído com 3 válidas e 1 inválida (`US$ 15,23` de `US$ 18,00`, `lote-gate` `fechar`, `SHA256SUMS` íntegros, `DEC-039` 8/8 sem extras), relatório em `docs/reports/2026-11-28-E53-linha-de-base-parada-retomada.md`, registros em `docs/plans/roadmap-pos-2-6-0/measurements.md` e limites definitivos na **DEC-043** (`opus 5`, `sonnet 11`, `ponderado sem haiku 420`, alerta `haiku 52`, `n=3`, escopo sem antecipação pela DEC-042).

## Portões

| Gate | Ponta da release (`bb256bc`) | `volta/productivity-tools-2.7.1` (`a11f369`) | `volta/marketplace-tools-1.4.1` (`8b9cab3`) |
|---|---|---|---|
| G1 | exit 0: 2826 testes, 2824 pass, 0 falhas, 2 skipped | exit 0 (via Git Bash*): 2620 testes, 2618 pass, 0 falhas, 2 skipped | exit 0: 2822 testes, 2820 pass, 0 falhas, 2 skipped |
| G2 (`lint productivity-tools`) | 58 OK, 0 WARN, 0 FAIL | 58 OK, 0 WARN, 0 FAIL | 57 OK, 0 WARN, 0 FAIL |
| G3 (`lint marketplace-tools`) | 15 OK, 0 WARN, 0 FAIL | 15 OK, 0 WARN, 0 FAIL | 14 OK, 0 WARN, 0 FAIL |
| G4 (`claude plugin validate .`) | válido (aviso pré-existente de ícone ausente) | válido | válido |
| G5 (`embed.mjs --check`) | exit 0 (4 alvos em dia) | exit 0 (4 alvos em dia) | — |

*\*Nota sobre o G1 de `volta/productivity-tools-2.7.1`: por restaurar `plugins/productivity-tools` da 2.6.0 (antes da correção da `#10` no E50), `capture.test.mjs:238` e `load-slices.test.mjs` chamam `bash` do `PATH`; em `pwsh` com `System32\bash.exe` na frente falham com `127`, e no Git Bash passam 100% sem alterar código/teste (`numstat` exato `1/1` e `1/1` contra `productivity-tools--v2.6.0`).*

## Diff de produto `main..bb256bc` (`plugins/`, `tools/measure/`, `README.md`)

50 arquivos alterados (`+4407 / -292`):
- **E42–E44 (`#2`, `#3`, `#6`):** trava do `roadmap-release.js` (`284.500` LF), captura `--brief` em `kind: "exit"` e motivos por portão em `measureProblems`; `capture.mjs line --nonce --task` e releitura no workflow; remoção de ANSI e resumo `vitest` em `test-extract.mjs` e `capture.mjs`.
- **E45–E49 (`#1`, `#4`, `#5`, `#7`, `#8`, `#17`, `#18`, `#19`, `#28`):** avisos do `preflight.mjs` e alinhamento de docs à DEC-038; motivo de dependência pulada, aviso `status-no-code` no `check-roadmap.mjs` (`2.7.0`), explicação de `gate` em `spec-author`/`plan-author`, `shq` sem aspas em valores seguros; `test-extract.mjs removed --merge` e desconto verificado no `finish-merge`; `parallelOk` por argumento; `preflight-early` com alvo explícito.
- **E50 e E52 (`#9`, `#10`, `#11`, `#12`, `#14`, `#29`):** helper `git-bash.mjs` e portabilidade de testes; `FAIL` no `lint-plugin.mjs` para `commands/` e chaves `commands`/`skills`; `wsl-health-check` no `pwsh`, docs `agy` no `README`, `AGY_TOOL_NOTE` + `search_web` no `agy-bridge.py`, `test-extract` antes do `flash` em `roadmap-release-agy.py`.
- **E51 e E53 (`#21`, `#22`, `#23`, `#26`):** `run-batch.mjs` com `--model` obrigatório, `sessionModels`/`modelDivergence`, transcrições + `SHA256SUMS`, `costUsd`/`cost.total`, limpeza de sentinelas legadas e `lote-gate.mjs` + `lote-gate.test.mjs`.

## Passos de publicação (autorização A pré-concedida)

| # | Passo | Volta (rollback) |
|---|---|---|
| 1 | Conferir `git worktree list` (nenhum com `main`), `main` e `origin/main` em `fb371ab`, depois `git -C D:/projects/claude-play fetch . release/pos-2.6.0:main` | Antes do push: `git update-ref refs/heads/main fb371ab <novo>` |
| 2 | 2ª conferência R1 (`git -C D:/projects/claude-play-wt/pos-2-6-0 diff --numstat d4ac4ee main -- plugins/ tools/measure/`); criar tags anotadas `productivity-tools--v2.7.0` e `marketplace-tools--v1.4.0` em `main` | Antes do push: `git tag -d <tag>` |
| 3 | Conferir `origin/main` ainda em `fb371ab`; `git -C D:/projects/claude-play push origin main productivity-tools--v2.7.0 marketplace-tools--v1.4.0 volta/productivity-tools-2.7.1 volta/marketplace-tools-1.4.1` | Não reescrever `main`; publicar adiante ou `git merge --no-ff volta/<plugin>-<patch>` em `main` com tag nova e novo "sim" do dono |
| 4 | Na config real: `claude plugin marketplace update claude-play`, `claude plugin update productivity-tools@claude-play` | Publicar o branch de volta e repetir update |
| 5 | Conferir cache `2.7.0` na config real e `marketplace-tools 1.4.0` em `D:/claude-e54-cfg` descartável (`marketplace add` + `install` + remoção da pasta); conferir `git ls-remote --tags origin` | Somente leitura |
| 6 | Fecho do tracker na release (`refresh-checker`, status `publicado`/`medido`, `volta/*` em `inflight`), validar diff vazio contra `plugins/ tools/ README.md`, FF `main` e push de `main` + `release/pos-2.6.0` | Igual a 1 e 3 |

## Issues para comentar e fechar (autorização B pré-concedida)

Issues resolvidas (`23` no total: `#1`–`#12`, `#14`, `#17`–`#19`, `#21`–`#23`, `#25`, `#26`, `#28`, `#29`). Permanecem abertas `#13`, `#15`, `#16` e `#20` (já comentadas, fora do escopo), além de `#24` e `#27` (já fechadas).

- **`#1` (E46, `productivity-tools--v2.7.0`):** `roadmap-release` agora registra o motivo específico ao pular dependência com `Status` de várias peças sem segmento `code`, e o `check-roadmap.mjs` (`2.7.0`) emite aviso `status-no-code`. Publicado na `productivity-tools 2.7.0` (tag `productivity-tools--v2.7.0`).
- **`#2` (E42, `productivity-tools--v2.7.0`):** portões `kind: "exit"` passaram a exigir captura literal com `--brief` e entram na medida de base sem falhar como `missing`. Publicado na `productivity-tools 2.7.0` (tag `productivity-tools--v2.7.0`).
- **`#3` (E43 + E44, `productivity-tools--v2.7.0`):** `test-extract.mjs` e `capture.mjs` agora removem códigos ANSI antes da leitura e reconhecem `vitest 4` (`E44`), e o workflow relê linhas recusadas via `capture.mjs line --nonce --task` sem remedir portões (`E43`). Publicado na `productivity-tools 2.7.0` (tag `productivity-tools--v2.7.0`).
- **`#4` (E45, `productivity-tools--v2.7.0`):** a descoberta em fatias agora registra o SHA na fatia 0 e informa a mudança de `X` para `Y` se o branch lido receber commit durante a execução. Publicado na `productivity-tools 2.7.0` (tag `productivity-tools--v2.7.0`).
- **`#5` (E45, `productivity-tools--v2.7.0`):** `preflight --ref` avisa quando `release.config.json` do alvo diverge da árvore de trabalho e sugere fast-forward quando atrás do base. Publicado na `productivity-tools 2.7.0` (tag `productivity-tools--v2.7.0`).
- **`#6` (E42, `productivity-tools--v2.7.0`):** `preflight:baseline-invalid` agora detalha por portão `expected` e `got` do `checkCapture` em `measureProblems`. Publicado na `productivity-tools 2.7.0` (tag `productivity-tools--v2.7.0`).
- **`#7` (E45, `productivity-tools--v2.7.0`):** confirmado em sessão headless (`DEC-038`) que o nome do Workflow carrega a cópia do cache de versão (não o clone do marketplace); `preflight` e docs atualizados de acordo. Publicado na `productivity-tools 2.7.0` (tag `productivity-tools--v2.7.0`).
- **`#8` (E49, `productivity-tools--v2.7.0`):** `preflight-early` integrado (DEC-018) na `productivity-tools 2.7.0` (tag `productivity-tools--v2.7.0`), antecipando a medida dos portões antes da descoberta quando há alvo explícito em `args.targetBranch` ou `releaseBranch` no `release.config.json` (fora de `dry-run`/`plan-only`). Limitação documentada (DEC-042): não ativa quando `releaseBranch` está definido apenas no `roadmap.config.json`. Fechada conforme decisão do dono.
- **`#9` (E52, `productivity-tools--v2.7.0`):** `wsl-health-check` ganhou variante direta para `pwsh` no Windows sem depender do `bash` do `PATH`. Publicado na `productivity-tools 2.7.0` (tag `productivity-tools--v2.7.0`).
- **`#10` (E50, `productivity-tools--v2.7.0`):** testes de `capture` e `load-slices` passaram a usar o helper portável `git-bash.mjs`, evitando falha quando `System32\bash.exe` precede o Git Bash no `PATH`. Publicado na `productivity-tools 2.7.0` (tag `productivity-tools--v2.7.0`).
- **`#11` (E52, `productivity-tools--v2.7.0`):** `plugins/productivity-tools/README.md` atualizado documentando distribuição global no Antigravity e exigência de `--add-dir` em `agy -p`. Publicado na `productivity-tools 2.7.0` (tag `productivity-tools--v2.7.0`).
- **`#12` (E52, `productivity-tools--v2.7.0`):** `roadmap-release-agy.py` passou a chamar `test-extract.mjs` deterministicamente antes do fallback em `flash` em `read_tests_gate`. Publicado na `productivity-tools 2.7.0` (tag `productivity-tools--v2.7.0`).
- **`#14` (E52, `productivity-tools--v2.7.0`):** `agy-bridge.py` passou a injetar `AGY_TOOL_NOTE` com mapeamento de ferramentas nos prompts de agentes e suportar fallback `search_web`. Publicado na `productivity-tools 2.7.0` (tag `productivity-tools--v2.7.0`).
- **`#17` (E47, `productivity-tools--v2.7.0`):** `test-extract.mjs removed --merge` e o ramo `finish-merge` passaram a descontar testes removidos declarados e verificados em `deletedTests` sem afrouxar `removedAsserts`. Publicado na `productivity-tools 2.7.0` (tag `productivity-tools--v2.7.0`).
- **`#18` (E46, `productivity-tools--v2.7.0`):** `shq` em `roadmap-release.js` deixou de colocar aspas em valores seguros (DEC-015), reduzindo quebras de cópia pelo `script-runner`. Publicado na `productivity-tools 2.7.0` (tag `productivity-tools--v2.7.0`).
- **`#19` (E46, `productivity-tools--v2.7.0`):** `spec-author` e `plan-author` agora explicam o campo `gate` de `removedTests` e quando ele é obrigatório. Publicado na `productivity-tools 2.7.0` (tag `productivity-tools--v2.7.0`).
- **`#21` (E51, em `main` / `tools/measure`):** `run-batch.mjs` passou a exigir `--model` e registrar `sessionModels` e `modelDivergence` por fase. A correção está em `main` (`tools/measure/` não é empacotado nos plugins; `productivity-tools--v2.7.0`).
- **`#22` (E51, em `main` / `tools/measure`):** `run-batch.mjs` passou a preservar as transcrições em `private/transcripts/` e gerar `SHA256SUMS` na pasta de saída. A correção está em `main` (`tools/measure/` não é empacotado nos plugins; `productivity-tools--v2.7.0`).
- **`#23` (E51, em `main` / `tools/measure`):** `aggregate.json` passou a expor `costUsd` e `cost.total` usados nos tetos de orçamento. A correção está em `main` (`tools/measure/` não é empacotado nos plugins; `productivity-tools--v2.7.0`).
- **`#25` (E53, `productivity-tools--v2.7.0`):** nova linha de base `parada-retomada` concluída no candidato `d4ac4ee` com 3 execuções válidas e integradas (+ 1 inválida por cota semanal), custo total US$ 15,23 de US$ 18,00 (`docs/reports/2026-11-28-E53-linha-de-base-parada-retomada.md`). Limites definitivos na `DEC-043` (escopo sem antecipação pela `DEC-042`): `opus 5`, `sonnet 11`, `ponderado sem haiku 420` e alerta `haiku 52`. Publicado com `productivity-tools--v2.7.0`.
- **`#26` (E51, em `main` / `tools/measure`):** arnês atualizado para reconhecer gate vazio em mais formatos, remover a regra inerte de sentinela e usar `parentMention` no `CR3`. A correção está em `main` (`tools/measure/` não é empacotado nos plugins; `productivity-tools--v2.7.0`).
- **`#28` (E48, `productivity-tools--v2.7.0`):** `parallelOk: true` como argumento explícito libera `maxParallel` (até 3) mesmo em config gerado, fora de `resumeArgs`. Publicado na `productivity-tools 2.7.0` (tag `productivity-tools--v2.7.0`).
- **`#29` (E50, `marketplace-tools--v1.4.0`):** `lint-plugin.mjs` passou a emitir `FAIL` apontando a `#29` quando um plugin possui `commands/` ou declara `commands`/`skills` em `plugin.json` (DEC-013, DEC-024). Publicado na `marketplace-tools 1.4.0` (tag `marketplace-tools--v1.4.0`).
