# Nota de atualização: productivity-tools 2.7.0

Data: 2026-11-28. Sobre a 2.6.0. Entrega os entregáveis de engenharia e medição do roadmap pós-2.6.0 (**E42** a **E49**, **E50** D1, **E52** e a nova linha de base do **E53**). Os formatos de spec, plano, estado e configuração continuam compatíveis.

## O que muda

### Medida de base confiável e releitura (E42, E43, E44)

- **Portões `kind: "exit"` na medida de base (E42, #2, #6):** portões `kind: "exit"` passam a exigir captura literal com `--brief` e entram na medida de base; em `preflight:baseline-invalid`, cada portão traz o motivo específico com `expected` e `got` de `checkCapture`. Trava de tamanho do `roadmap-release.js` atualizada para `284.500` caracteres LF (DEC-007).
- **Releitura sem remedir portões (E43, #3, DEC-009):** `capture.mjs line --nonce --task` reimprime em `--brief` a linha já gravada em `seq-line.json`. Quando `checkCapture` recusa uma cópia, o workflow relê a linha pelo `script-runner` (escada de até 5 tentativas) sem repetir os portões e recusa linhas de outro nonce ou `cmdDigest`.
- **Extrator com `vitest` e sem ANSI (E44, #3):** `test-extract.mjs` remove códigos ANSI antes de identificar o formato e reconhece o resumo do `vitest 4` (`format: "vitest"`). O `capture.mjs` roda com `NO_COLOR` e `FORCE_COLOR=0`, limpando ANSI do `tail` sem alterar o `stdout.txt` original.

### Diagnósticos, retomada e contratos (E45, E46, E47, E48, E49)

- **Diagnósticos do preflight (E45, #4, #5, #7):** descoberta em fatias detecta commit no branch lido (mensagem de `X` para `Y` e SHA no envelope); `preflight --ref` avisa quando `release.config.json` diverge do base e sugere fast-forward; documentação e preflight refletem a resolução confirmada em sessão headless (`DEC-038`: o nome do Workflow carrega a cópia do cache de versão, não o clone do marketplace).
- **Motivos, contratos e aspas (E46, #1, #19, #18):** seleção de entregáveis explica o motivo ao pular dependência com `Status` de várias peças sem segmento `code`; `check-roadmap.mjs` emite o aviso `status-no-code` (linha 1 atualizada para `2.7.0`, DEC-042 do pós-2.3.0); `spec-author` e `plan-author` explicam o campo `gate` de `removedTests`; `shq` deixa de colocar aspas em valores seguros (`DEC-015`).
- **Retomada `finish-merge` com remoções declaradas (E47, #17, DEC-011):** `test-extract.mjs removed --merge <sha>` confere remoções declaradas via `git show` e assina `deletedCovered`; a retomada `finish-merge` desconta apenas os arquivos verificados em `deletedTests` sem afrouxar `removedAsserts`.
- **Paralelismo em config gerado (E48, #28, DEC-012):** argumento de execução `parallelOk: true` libera `maxParallel` (até 3) mesmo em config gerado, fora de `resumeArgs`.
- **Base inválida antes da descoberta com alvo explícito (E49, #8, DEC-018):** `preflight-early` antecipa a medida dos portões antes da descoberta quando há alvo explícito em `args.targetBranch` ou `releaseBranch` de `release.config.json` (fora de `dry-run` e `plan-only`).

### Portabilidade Windows e caminho agy (E50 D1, E52)

- **Git Bash portável nos testes (E50, #10):** helper compartilhado `gitBash()` nos testes de `capture` e `load-slices`, evitando falha quando `System32\bash.exe` precede o Git Bash no `PATH`.
- **Caminho `agy` (E52, #9, #11, #12, #14):** variante `pwsh` no `wsl-health-check`; seção `agy` no `README` documentando distribuição global e `--add-dir`; mapeamento de ferramentas (`AGY_TOOL_NOTE`) e fallback `search_web` no `agy-bridge.py`; extração determinística de testes por `test-extract` antes do fallback `flash` em `read_tests_gate`.

*(Fora do pacote do plugin, em `main`, o arnês `tools/measure` recebeu `--model` obrigatório, `sessionModels`/`modelDivergence`, cópia de transcrições + `SHA256SUMS`, `costUsd`/`cost.total` e `lote-gate.mjs` — issues #21, #22, #23 e #26.)*

## Medições (E53, DEC-043)

- **Nova linha de base `parada-retomada` no candidato `d4ac4ee`:** 3 execuções válidas e integradas (+ 1 inválida por cota semanal), custo total **US$ 15,23** de US$ 18,00 (`docs/reports/2026-11-28-E53-linha-de-base-parada-retomada.md` e `docs/plans/roadmap-pos-2-6-0/measurements.md`).
- **Limites definitivos da 2.7.0 (`DEC-043`, `n=3`, sem antecipação pela DEC-042):** `opus 5`, `sonnet 11`, `ponderado sem haiku 420` (sem margem), e `haiku 52` apenas como limite de alerta (`máximo 47 + 5`).
- **Nota sobre o E49 (`DEC-042`):** no sandbox, `releaseBranch` está só no `roadmap.config.json`, e a sessão não passou `targetBranch`; portanto `preflight-early` teve `0` chamadas no lote. Os limites acima valem para execuções sem antecipação; com antecipação ativa (`args.targetBranch`, `releaseBranch` no `release.config.json` ou retomada via `resumeArgs`), espera-se cerca de `+2` chamadas `sonnet` e `+40` pontos ponderados.

## Ainda em aberto e dívidas aceitas

- **Paridade `agy` restante (#13, #15, #16):** `CAPTURE:`, `review-package.mjs`, entregas 36/37 e empacotamento nativo seguem para roadmap próprio (`DEC-008`).
- **Alcance da #8 (`DEC-042`):** `preflight-early` não liga quando `releaseBranch` vem apenas de `roadmap.config.json`.
- **`shq` do `coordinator.js` (`DEC-015`) e `vitest` em `gateFromCapture` (`DEC-033`):** mantidos fora do escopo (sem `vitest` observável no sandbox).
- **Achados aceitos da revisão T3:** `rereadMeasure` gasta as 5 tentativas em recusa determinística; a medida antecipada pode deixar o worktree `_integracao` quando o alvo é `integrationBranch` sem `allowIntegrationBranch`.

## Como atualizar

```bash
claude plugin marketplace update claude-play
claude plugin update productivity-tools@claude-play
```

Depois rode `/reload-plugins` (ou reinicie o Claude Code) e confira que `~/.claude/plugins/cache/claude-play/productivity-tools/2.7.0/` existe.

## Se algo quebrar

Prefira corrigir adiante numa `2.7.x`. Em último caso, existe a branch `volta/productivity-tools-2.7.1` com o conteúdo da 2.6.0 (decisão explícita do dono).
