# E142: registro de revisões

## Revisões por etapa

Em todas as rodadas abaixo, "nenhuma" na coluna do nível da correção anterior significa que nenhuma correção precedeu a rodada.

| Etapa | Rodada | Modelo revisor | Nível da correção anterior | Issues críticos/importantes | Menores | Não resolvidos |
|---|---|---|---|---|---|---|
| spec | 1 | opus | nenhuma | nenhum | 1 | nenhum |
| plan | 1 | opus | nenhuma | nenhum | 1 (total da etapa) | nenhum |
| plan | 2 | opus | sonnet | nenhum | (incluído no total da etapa) | nenhum |
| T1:spec | 1 | opus | nenhuma | nenhum | 1 | nenhum |
| T1:quality | 1 | opus | nenhuma | nenhum | 1 | nenhum |
| T2:spec | 1 | opus | nenhuma | nenhum | 0 | nenhum |
| T2:quality | 1 | opus | nenhuma | nenhum | 0 | nenhum |
| T3:spec | 1 | opus | nenhuma | nenhum | 0 | nenhum |
| T3:quality | 1 | opus | nenhuma | nenhum | 0 | nenhum |
| final | 1 | opus | nenhuma | nenhum | 2 | nenhum |

## Tarefas

| Tarefa | Título | Status | Commits |
|---|---|---|---|
| 1 | Descoberta escopada ao alvo em preflight.mjs | DONE | 1 |
| 2 | Dica de reparo no mesmo escopo em roadmap-release.js | DONE | 1 |
| 3 | Conferência final dos portões | DONE | 0 |

## Riscos aceitos

Nenhum.

## Ressalvas

- spec review not reused: no-record
- plan review not reused: no-record
- T2: The hint has the exact prefix the plan and spec AC2 ask for, with no end boundary after the target. A manual `git log --grep` for target `release/x` would therefore also list merges into `release/x2`, while the discovery (`mergeOf`, Task 1) excludes them. It only affects what the operator sees in that search, and I did not change it.
- T3: Each check is a CAPTURE run; the full outputs are in the files at the paths listed in the JSON lines (the `path` of each line, with its sha256 and exit). Task 3 says G1 and G10 are the gates the owner asked to run; G7 and G8 were kept (not run), as requested. The plan's test command for G10 was run with absolute paths, per the worktree rule; no other deviation from the plan.

## Gates

Logs desta entrega em `/home/odecio/projects/claude-play/.git/worktrees/E142/pt-evidence/E142-gates/`; logs da linha de base em `/home/odecio/projects/claude-play/.git/worktrees/E137/pt-evidence/E137-gates/`.

| Gate | Resultado | Log | Linha de base | Log da linha de base |
|---|---|---|---|---|
| G1 | exit 0, total 3856, skipped 7, failing [] | 0001-stdout.txt | exit 0, total 3854, skipped 7, failing [] | 0001-stdout.txt |
| G2 | exit 0 | 0002-stdout.txt | exit 0 | 0002-stdout.txt |
| G3 | exit 0 | 0003-stdout.txt | exit 0 | 0003-stdout.txt |
| G4 | exit 0 | 0004-stdout.txt | exit 0 | 0004-stdout.txt |
| G5 | exit 0 | 0005-stdout.txt | exit 0 | 0005-stdout.txt |
| G6 | exit 0 | 0006-stdout.txt | exit 0 | 0006-stdout.txt |
| G9 | exit 0 | 0007-stdout.txt | exit 0 | 0007-stdout.txt |
| G10 | exit 0, total 87, skipped 0, failing [] | 0008-stdout.txt | exit 0, total 87, skipped 0, failing [] | 0008-stdout.txt |
| G11 | exit 0 | 0009-stdout.txt | exit 0 | 0009-stdout.txt |

## Entradas humanas

Nenhuma.

## Falha

Nenhuma.

## Textos cortados no registro

### 1. Origem: docs/plans/pos-2-15-0-E142/reviews.md

- Onde entrou: add-decision --decision
- Texto completo:

> Pelo assunto só conta "merge: <id> in <alvo atual>" seguido de fim ou espaço; merges à mão sem o sufixo e merges com o nome antigo de um alvo renomeado não contam pelo assunto e seguem reconhecidos só pelos fallbacks existentes de preflight.mjs:766-767 (palavra de código integrada ou SHA do painel ancestral do alvo). Um teste cobre o caso sem sufixo.
