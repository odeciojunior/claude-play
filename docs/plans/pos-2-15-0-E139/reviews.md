# E139: registro de revisões

## Revisões por etapa e tarefa

A coluna "Tier da correção anterior" mostra "-" quando nenhuma correção precedeu a rodada.

| Etapa ou tarefa | Rodada | Modelo revisor | Tier da correção anterior | Críticos/importantes | Menores | Não resolvidos |
| --- | --- | --- | --- | --- | --- | --- |
| spec | 1 | opus | - | nenhum | 1 | nenhum |
| plan | 1 | opus | - | nenhum | 0 | nenhum |
| plan | 2 | opus | sonnet | (total da etapa na linha da rodada 1) | (idem) | (idem) |
| T1:spec | 1 | opus | - | nenhum | 0 | nenhum |
| T1:quality | 1 | opus | - | nenhum | 0 | nenhum |
| T2:spec | 1 | opus | - | nenhum | 0 | nenhum |
| T2:quality | 1 | opus | - | nenhum | 0 | nenhum |
| T3:spec | 1 | opus | - | nenhum | 0 | nenhum |
| T3:quality | 1 | opus | - | nenhum | 0 | nenhum |
| T4:spec | 1 | opus | - | nenhum | 0 | nenhum |
| T4:quality | 1 | opus | - | nenhum | 0 | nenhum |
| final | 1 | opus | - | nenhum | 1 | nenhum |

Riscos aceitos: nenhum.

Falha da execução: nenhuma.

## Tarefas

| Tarefa | Título | Estado | Commits |
| --- | --- | --- | --- |
| 1 | Nova tentativa curta na gravação do rastreador | DONE | 1 |
| 2 | G5 do arquivo de portões com os 5 alvos | DONE | 1 |
| 3 | Roteiro da investigação do EADDRINUSE | DONE_WITH_CONCERNS | 1 |
| 4 | Portões finais na branch | DONE | 0 |

## Ressalvas (concerns)

### 1

spec review not reused: no-record

### 2

plan review not reused: no-record

### 3

T3: name: `roadmap.mjs log ... --deliverable E139 --what '...'` (plan, Task 3 item 4; spec AC3) -> `log` also requires `--evidence <ref>`; without it the CLI refuses the row (`evidence-missing`, roadmap.mjs:391). The script adds `--evidence docs/plans/pos-2-15-0-E139/investigacao-eaddrinuse.md`.

The `--what` limit is 300 characters and the fixed text with the five file names takes most of it, so the cause in H1's log line must be short.

The script also states two limits read from the code, beyond the three planned hypotheses: the lock only wraps `spawnSync` with exactly `['--test']`, and `runSandboxSuite` retries on EADDRINUSE, so a green run can hide a collision.

Capture runs 1 and 2 exited 2 only because the temporary copy lacked the strategy file (capture 1: /home/odecio/projects/claude-play/.git/worktrees/E139/pt-evidence/E139-T3/0001-stdout.txt). Runs 3 and 4 repeat the same commands after copying it.

### 4

T4: Gate G9 printed no output and exited 0 (capture bytes 0), which is the embed --check success case. Evidence is the capture lines above; the logs are under /home/odecio/projects/claude-play/.git/worktrees/E139/pt-evidence/E139-T4/ (0001 to 0005). G1 was run as a host run, not in the G8 Windows environment, which the plan does not require for this task.

## Portões

Os logs da branch ficam em /home/odecio/projects/claude-play/.git/worktrees/E139/pt-evidence/E139-gates/ e os da linha de base em /home/odecio/projects/claude-play/.git/worktrees/E132/pt-evidence/E132-gates/.

| Portão | Branch | Linha de base |
| --- | --- | --- |
| G1 | exit 0, total 3864, skipped 7, failing [], log 0001-stdout.txt | exit 0, total 3859, skipped 7, failing [], log 0001-stdout.txt |
| G2 | exit 0, log 0002-stdout.txt | exit 0, log 0002-stdout.txt |
| G3 | exit 0, log 0003-stdout.txt | exit 0, log 0003-stdout.txt |
| G4 | exit 0, log 0004-stdout.txt | exit 0, log 0004-stdout.txt |
| G5 | exit 0, log 0005-stdout.txt | exit 0, log 0005-stdout.txt |
| G6 | exit 0, log 0006-stdout.txt | exit 0, log 0006-stdout.txt |
| G7 | exit 0, log 0007-stdout.txt | exit 0, log 0007-stdout.txt |
| G9 | exit 0, log 0008-stdout.txt | exit 0, log 0008-stdout.txt |
| G10 | exit 0, total 87, skipped 0, failing [], log 0009-stdout.txt | exit 0, total 87, skipped 0, failing [], log 0009-stdout.txt |
| G11 | exit 0, log 0010-stdout.txt | exit 0, log 0010-stdout.txt |

## Entradas humanas

### 1

- O quê: Abrir uma sessão no Windows (Git Bash) sobre release/pos-2.15.0 já com o E139, seguir o roteiro docs/plans/pos-2-15-0-E139/investigacao-eaddrinuse.md por até meio dia, sozinha (sem G1, G7 nem lote pago), e registrar o resultado no log.md de docs/plans/roadmap-pos-2-15-0/ pela CLI do roadmap-tracker (comando log, deliverable E139), atualizando a pendência do G8.
- Bloqueante (blq): não
- Contorno: As peças 1 e 2 entregam sozinhas; AC3 fica como critério aberto até a sessão no Windows.

### 2

- O quê: H1: session on Windows (Git Bash) on release/pos-2.15.0 with E139 merged, following docs/plans/pos-2-15-0-E139/investigacao-eaddrinuse.md for up to half a day, then recording the result with the roadmap CLI.
- Bloqueante (blq): não
- Contorno: Pieces 1 and 2 deliver on their own; AC3 stays open until the Windows session.

## Textos cortados no registro

### 1

- Origem: docs/plans/pos-2-15-0-E139/reviews.md
- Onde entrou: add-pending --text
- Texto completo: Abrir uma sessão no Windows (Git Bash) sobre release/pos-2.15.0 já com o E139, seguir o roteiro docs/plans/pos-2-15-0-E139/investigacao-eaddrinuse.md por até meio dia, sozinha (sem G1, G7 nem lote pago), e registrar o resultado no log.md de docs/plans/roadmap-pos-2-15-0/ pela CLI do roadmap-tracker (comando log, deliverable E139), atualizando a pendência do G8.
