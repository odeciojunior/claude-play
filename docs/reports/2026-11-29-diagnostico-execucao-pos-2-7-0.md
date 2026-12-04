# Diagnóstico de execução do `release/pos-2.7.0` e recomendações para o `productivity-tools`

- **Data de referência:** `2026-11-29` (coleta em `2026-11-29T22:12–22:20-03:00` / `2026-11-30T01:12–01:20Z`; revisão de confirmação em `2026-11-30T01:30Z`, sem novos commits)
- **Modo de inspeção:** estritamente somente leitura (`git --no-optional-locks` e leitura direta de disco) em `D:/projects/claude-play` e `D:/projects/claude-play-wt/*`, sem alterações em `plugins/**`, `docs/plans/**`, `tools/**` ou worktrees ativos.
- **HEADs observados:**
  - `D:/projects/claude-play` (`main`): `bd516a1` (`bd516a1a9116824d76b551da742df45798777244`, `2026-11-29T09:07:52-03:00`, limpo)
  - `D:/projects/claude-play-wt/pos-2-7-0` (`release/pos-2.7.0`): `8a23917` (`8a23917827f25ee52bfd96bd2fbd7aa9c967a084`, `2026-11-29T21:16:21-03:00`, **91 commits** à frente de `main`, limpo)
  - `D:/projects/claude-play-wt/E63` (`e/pos-2.7.0-E63`): `f228ac0` (`f228ac00e038fd8dde656c03f59c214a377a88ac`, `2026-11-29T22:12:20-03:00`, **12 commits** à frente de `8a23917`, 8/9 tarefas commitadas, limpo) na captura inicial; na checagem de confirmação (`22:19-03:00`, mantida às `22:30-03:00`), avançou para `f243b60` (`f243b606f181f8607e44f499f5d59b4166c0d624`, `2026-11-29T22:15:43-03:00`, **14 commits** à frente de `8a23917`, 9/9 tarefas commitadas com `94a9ffa` + sync `f243b60`, limpo, ainda sem merge)
  - `D:/projects/claude-play-wt/_tmp`: diretório vazio; nenhum outro worktree `E*` em disco.
- **Artefatos e decisões regentes:** Estratégia `v1.3` (`D:/projects/claude-play-wt/pos-2-7-0/docs/plans/2026-11-29-roadmap-pos-2-7-0.md`, 479 linhas), pasta `docs/plans/roadmap-pos-2-7-0/` e `DEC-001` a `DEC-020` (19 vigentes; `DEC-003` substituída pela `DEC-009`), comparados ao histórico `pos-2-6-0` (`fb371ab..fb25469`) e às medições em `tools/measure/`.

---

## Resumo

- **Progresso do `release/pos-2.7.0` até o snapshot (`8a23917`):** **9 entregáveis integrados** no branch de release (`E55–E62, E68`), **1 em execução** (`E63`, 8/9 tarefas em `f228ac0`; 9/9 tarefas commitadas em `f243b60`, pendente de revisão final e merge), **5 não iniciados** (`E64–E67, E69`), **0 bloqueios** abertos e **58 requisitos** (`45 coberto`, `8 fora-de-escopo`, `5 a-esclarecer`).
- **Cadência e volume:** os 9 entregáveis integrados levaram **6h 46m 29s** de relógio (`12:22:59 → 19:09:28`, impulsionados pela onda paralela de 4 branches entre `12:22` e `14:08`), com mediana de **46,8m** e média de **55m 20s** por entregável (faixa de **32m 41s** no `E56` a **88m 51s** no `E61`, incluindo spec e plano). O branch `release/pos-2.7.0` soma **91 commits** em **11h 22m 56s** (`63` arquivos alterados, `+8.697 / -111` no diff total; `35` arquivos, `+1.732 / -111` em `plugins/`, `tools/measure/` e `README.md`), enquanto `E63` já acumula **139m 37s+** até `f228ac0` (`+2.272 / -46`; `+2.278 / -47` e `143m 00s` até `f243b60`).
- **Composição de cerimônia (`DEC-018`):** dos 91 commits em `release/pos-2.7.0`, apenas **33,0% (30)** são trabalho de tarefa; **48,4% (44)** são cerimônia git/tracker (`21` transições de tracker + `14` sync merges + `9` merges de entrega), **9,9% (9)** são specs/planos e **8,8% (8)** são planejamento/DECs. Nas linhas adicionadas pelo diff de branch (`p1...p2`) dos 9 entregáveis integrados (**`+6.520 / -112`**): **73,4% (4.787 linhas)** são `spec.md`/`plan.md` (~40,2 KB/entregável nos 9 fechados; ~74,0 KB no `E63`), **21,8% (1.421, `-19`)** são testes (incluindo fixtures e sonda; `1.418 / -16` apenas em `*.test.mjs`) e apenas **4,8% (312, `-93`)** são código/documentação de produto.
- **Saturação de travas (`DEC-006` e `pendingItems`):**
  1. `roadmap-release.js` cresceu de **275.671** (`main`) para **278.543 caracteres LF** (`+2.872` em `E55–E59`), ocupando **97,91%** da trava de **284.500** da `DEC-006` (folga de apenas **5.957** chars LF), o que forçou *byte-golfing* extremo (margens de 1, 11 e 29 caracteres em `E55`, `E56` e `E58`), impediu unificações internas (`E56` R3, `E63` R8) e gerou deriva frente ao caminho `agy`.
  2. `state.md` acumula **17 pendências `(owner)`** da execução até o início do `E63` mais **1 da `DEC-020`**, totalizando **18 de 20** vagas permitidas por `limits.pendingItems` (`roadmap.config.json:68`) com 6 entregáveis ainda por executar (`E63` fecho + `E64–E67, E69`). Esse acúmulo é multicausal: cortes estreitos de card e deriva documental (`7` itens), pressão de caracteres da `DEC-006` (`6`), deriva JS↔`agy` sob `DEC-009` (`3`) e dívida pré-existente (`3`), agravados pela falta de dreno atômico no fecho (`pos-2-6-0` via `Workflow` também deixou `13/20` pendências).
- **Causas estruturais cruzadas com `pos-2-6-0` e `tools/measure/`:** o conjunto de evidências expõe 5 gargalos do `productivity-tools` — (1) ausência de IO direto no runtime `Workflow(...)`, gerando **61–63 subagents/execução** (`parada-retomada` no `E53`) e ~40 KB de proteção contra erros de cópia do `haiku`, além de **33,1% (`$2,9510 / $8,9105`)** do custo de subagents no `E11 completo` em papéis mecânicos/cerimônia (dos quais **$2,6212 / 88,8%** vêm de papéis `sonnet`); (2) monólito `roadmap-release.js` perto da trava; (3) revisões serializadas em ondas (`progress-state.mjs:151-153`) e override hardcoded em `opus` (`coordinator.js:1694`, `DEC-206` em `progress-state.mjs:152` vs. `routing.mjs:43`; no `E30`, `opus` custou **1,56x** o `sonnet` — `$5,613` vs. `$3,602` — capturando `70%` vs. `50%` das sementes); (4) portão `G1` sem escopo em ondas (**8,2–9,2 min** integrais; **3,9–4,7 min** após `DEC-036`, e custo não medido da dupla execução de `G1` + `G3/G4/G6` pela `DEC-016`); e (5) execução fora do `Workflow` (`DEC-018`) sem automação de fecho/fronteira determinística nem telemetria de custo da sessão principal `opus`, inflando commits de cerimônia e risco de omissão.

---

## 1. Inventário do snapshot e estado de disco

### 1.1 Worktrees e `HEAD`s observados

| Diretório / Worktree | Branch | `HEAD` (curto / completo) | Timestamp `HEAD` | Assunto do `HEAD` | Merge-base vs. `main` | Árvore de trabalho |
|---|---|---|---|---|---|---|
| `D:/projects/claude-play` | `main` | `bd516a1` (`bd516a1a9116824d76b551da742df45798777244`) | `2026-11-29T09:07:52-03:00` | `docs(roadmap): remove branches integrados de inflight` | `bd516a1a...` | Limpa |
| `D:/projects/claude-play-wt/pos-2-7-0` | `release/pos-2.7.0` | `8a23917` (`8a23917827f25ee52bfd96bd2fbd7aa9c967a084`) | `2026-11-29T21:16:21-03:00` | `docs(roadmap): DEC-020 diff de passo noCommit no revisor final agy` | `bd516a1a...` (**+91 commits**) | Limpa |
| `D:/projects/claude-play-wt/E63` *(captura inicial)* | `e/pos-2.7.0-E63` | `f228ac0` (`f228ac00e038fd8dde656c03f59c214a377a88ac`) | `2026-11-29T22:12:20-03:00` | `fix(productivity-tools): E63 authorize-external agy só cita commits que existem` | `bd516a1a...` (**+12** sobre `8a23917`) | Limpa |
| `D:/projects/claude-play-wt/E63` *(confirmação)* | `e/pos-2.7.0-E63` | `f243b60` (`f243b606f181f8607e44f499f5d59b4166c0d624`) | `2026-11-29T22:15:43-03:00` | `merge: release/pos-2.7.0 em e/pos-2.7.0-E63` *(após T9 `94a9ffa` às `22:15:36`)* | `bd516a1a...` (**+14** sobre `8a23917`) | Limpa |
| `D:/projects/claude-play-wt/_tmp` | — | — | `2026-11-17 16:51:45` | — | — | Diretório vazio |

Os worktrees de `E55–E62` e `E68` já haviam sido removidos após o respectivo merge em `release/pos-2.7.0` (`log.md:9,16,23,30,36,41,45,48,53`).

### 1.2 Estratégia `v1.3` e pasta de rastreamento (`docs/plans/roadmap-pos-2-7-0/`)

- **Estratégia (`2026-11-29-roadmap-pos-2-7-0.md`, 479 linhas):** criada em modo leve (`DEC-001`), evoluiu de `v1.0` → `v1.1` (`08fc2c8`, `09:53:25`) → `v1.2` (`3a28b5d`, `10:56:37`, `DEC-015`) → `v1.3` (`b961767`, `11:16:19`, `DEC-016` e `DEC-017`). Estrutura 15 entregáveis (`E55–E69`) em 4 fases (`:54-60`), com caminho crítico de 11 etapas (`E55 -> E56 -> E57 -> E58 -> E59 -> E63 -> E64 -> E65 -> E66 -> E69 -> E67`, `:28`).
- **Portões (`:433-441`):** `G1` (suíte `node --test`, baseline `bb256bc`: `2826 testes, 2824 pass, 0 falhas, 2 skipped`; no gate de onda exclui `agy`, `run-batch` e `make-scenario`, rodados no merge), `G2` (`lint-plugin.mjs` `productivity-tools`, `58 OK`), `G3` (`lint-plugin.mjs` `marketplace-tools`, `15 OK`), `G4` (`claude plugin validate .`), `G5` (`embed.mjs --check` em 4 alvos) e `G6` (`claude plugin validate plugins/productivity-tools`). `DEC-016` passou a exigir `G3`, `G4` e `G6` antes de cada merge, além da publicação.
- **Arquivos de rastreamento em `8a23917`:**
  - `roadmap.config.json` (1.513 B): `formatVersion: 1`, `integrationBranch: "main"`, `releaseBranch: "release/pos-2.7.0"`, `limits: { nowItems: 5, cellChars: 300, pendingItems: 20 }`, `measurements: null`.
  - `decisions.md` (8.289 B): `DEC-001` a `DEC-020` (**19 vigentes**; `DEC-003` substituída pela `DEC-009`; `DEC-018`, `DEC-019` e `DEC-020` adicionadas durante a execução).
  - `requirements.md` (9.123 B): `REQ-001` a `REQ-058` (**45 `coberto`**, **8 `fora-de-escopo`**, **5 `a-esclarecer`**: `REQ-024` esclarecido na R2 de `E63/spec.md`, `REQ-029, 030, 057` em `E64`, `REQ-031` em `E65`).
  - `state.md` (5.451 B): `1` item em `now` (executar as 9 tarefas do `E63`), **9 `na-branch`**, **1 `executando`**, **5 `nao-iniciado`**, **0 bloqueios**, **18/20 pendências `(owner)`** (`:30-47`).
  - `log.md` (11.439 B): 70 linhas de log (`:5-74`); `sources.md` (5.763 B): `SRC-01`..`SRC-25` e 4 conflitos; `critical-path.md` (480 B); `check-roadmap.mjs` (61.957 B, 1.308 linhas, versão 2.7.0 de `08fc2c8`).

---

## 2. Comparação quantitativa e qualitativa: `pos-2.7.0` vs. `pos-2.6.0` vs. `tools/measure/`

### 2.1 Entregáveis de `release/pos-2.7.0` (ordem de execução)

| Entreg. | Fase | Status (`state.md`) | SHA (merge / wt) | Janela Spec → Fecho (timestamps `-03:00`) | Tarefas (`TF`/isenta) | Commits (`Task / Sync / Spec+Plan / Merge+Track`) | Arq. | `+Ins / -Del` (`p1...p2`) | Spec (`L / LF`) | Plan (`L / LF`) | `G1` pós-merge (`log.md`) | Modo |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| **E62** | F2 | `na-branch` | `239a079` | `12:27:08 → 13:13:58` (**46m 50s**) | 4 (2 TF, 2 isentas) | 4 / 1 / 1 / 3 | 6 | +817 / -17 | 191 / 19.444 | 401 / 23.361 | `2828 pass, 0 fail, 2 skip` | `DEC-018` |
| **E55** | F1 | `na-branch` | `20ce418` | `12:22:59 → 13:30:23` (**67m 24s**) | 2 (2 TF) | 2 / 1 / 1 / 4 | 4 | +441 / -4 | 126 / 12.087 | 257 / 14.250 | `2834 pass, 0 fail, 2 skip` | `DEC-018` |
| **E60** | F2 | `na-branch` | `dbf0604` | `12:41:35 → 13:46:51` (**65m 16s**) | 2 (2 TF) | 3 / 2 / 1 / 3 | 6 | +746 / -46 | 182 / 20.413 | 330 / 18.228 | `2852 pass, 0 fail, 2 skip` (+agy) | `DEC-018` |
| **E61** | F2 | `na-branch` | `be5f03a` | `12:39:53 → 14:08:44` (**88m 51s**) | 3 (3 TF) | 4 / 2 / 1 / 4 | 8 | +1.213 / -13 | 174 / 16.793 | 440 / 29.314 | `2877 pass, 0 fail, 2 skip` | `DEC-018` |
| **E56** | F1 | `na-branch` | `a3fee33` | `13:54:00 → 14:26:41` (**32m 41s**) | 3 (3 TF) | 3 / 3 / 1 / 3 | 9 | +648 / -4 | 182 / 19.939 | 325 / 17.716 | `2901 tests, 2899 pass, 0 fail, 2 skip` | `DEC-018` |
| **E68** | F2 | `na-branch` | `2768f15` | `14:33:56 → 15:10:17` (**36m 21s**) | 2 (2 TF) | 3 / 1 / 1 / 3 | 6 | +669 / -3 | 176 / 16.723 | 315 / 20.296 | `2920 tests, 2918 pass, 0 fail, 2 skip` | `DEC-018` |
| **E57** | F1 | `na-branch` | `b261a41` | `15:30:29 → 16:52:33` (**82m 04s**) | 4 (2 TF, 2 isentas) | 5 / 2 / 1 / 3 | 13 | +689 / -8 | 209 / 24.261 | 410 / 22.553 | `2926 tests, 2924 pass, 0 fail, 2 skip` | `DEC-018` |
| **E58** | F1 | `na-branch` | `17e2117` | `17:26:23 → 18:02:59` (**36m 36s**) | 3 (2 TF, 1 isenta) | 3 / 1 / 1 / 3 | 9 | +631 / -12 | 155 / 19.736 | 365 / 23.254 | `2934 tests, 2932 pass, 0 fail, 2 skip` | `DEC-018` |
| **E59** | F1 | `na-branch` | `4a0d848` | `18:27:29 → 19:09:28` (**41m 59s**) | 3 (2 TF, 1 isenta) | 3 / 1 / 1 / 3 | 5 | +666 / -5 | 194 / 21.378 | 355 / 21.777 | `2944 tests, 2942 pass, 0 fail, 2 skip` | `DEC-018` |
| **E63** *(wt)* | F3 | `executando` | `f228ac0` *(→ `f243b60`)* | `19:52:43 → 22:12:20+` (**139m 37s+**, 8/9; `22:15:43` 9/9+sync) | 9 (8 TF, 1 isenta) | 9 *(→10)* / 1 *(→2)* / 2 / 1+ | 9 *(→8)* | +2.272 / -46 *(→+2.278 / -47)* | 302 / 33.405 | 523 / 40.575 | Em curso (T9 commitada em `94a9ffa`, sem merge) | `DEC-018` |
| **E64–E67, E69** | F3–F4 | `nao-iniciado` | — | — | — | — | — | — | — | — | Sem diretório em `docs/plans/` nem worktree | Pendente |

**Anomalias e retrabalhos observados por entregável:**
- **E62:** exigiu experimento descartável fora de commit antes da T2 para provar limpeza `endIfSame` (`E62/plan.md:49`) e execução sequencial do `G1` na onda paralela para evitar interferência de processos (`7d310e8`).
- **E55:** esperou **38m 35s** entre a T2 (`12:43:37`) e o merge (`13:22:12`, sendo `21m 40s` até o merge do `E62` às `13:05:17` + `16m 55s` após); protótipo descartado e micro-otimizado (`plan.md:21-26`), fechando em `+699 / +700` (**1 char** abaixo do teto).
- **E60:** commit adicional de revisão/ajuste `1af9b32` (`13:04:14`, leitura em tempo linear + coluna 0), checkout temporário de `test-extract.mjs` de `7d310e8` na T2 para provar o vermelho test-first (`plan.md:57`), e **2 sync merges** (`a0f89c0`, `c95ec11`).
- **E61:** entregável fechado mais longo (**88m 51s**, `+1.213 / -13` no diff `p1...p2`), com commit extra `4d8409b` (`13:53:01`) em 3 arquivos de evento após a T3 e 2 sync merges (`5bc9e2c`, `74aa4ae`).
- **E56:** entregável mais rápido (**32m 41s**), mas teve **3 sync merges** (`a9da770, 15d4e16, 6b5b18e`), fechou em `+289 / +300` (**11 chars** abaixo do teto) e rejeitou unificar `parseVerifyTag` (`spec.md` R3) por custo >1.000 chars.
- **E68:** captura real da revisão final (`opus` delegado em `349fea7`, `14:52:47`): spec e plano assumiram que a seção 18 já havia escrito o item de ratificação; revisão corrigiu a linha 41 de `09-revision.md` (`log.md:32`). T2 (só prosa) simulou test-first com `git grep -q -F` (`plan.md:53-56`).
- **E57:** `G1` pegou `tools/measure/sonda-e41-ac2b.mjs` fora da busca da spec (`a71fd75`, `16:36:32`, `log.md:27`), exigindo autorização `opus` para marcar `T1` como `exempt` sem emenda de spec/plano, mais exceção `opus` (`spec.md` R4/R6) para ajustar `t2` em `roadmap-release-agy.test.mjs:1118`.
- **E58:** revisão `opus` da T2 achou o prompt de revisão da spec lendo a cópia do branch (`dd38d9f`, `17:36:41`, `log.md:20`), corrigido em `.js`, braço de medição e teste fora do texto do plano; fechou em `278.303 / 278.332` (**29 chars** abaixo do teto), após reduzir o acréscimo total do `E58` no `roadmap-release.js` de `+1.202` para `+1.024` movendo a nota de worktree sujo fora de `DECIDE` para `operator.md` (`E58/plan.md:310-311`).
- **E59:** execução mais limpa no `.js` (0 rodadas de correção nas 3 tarefas e na revisão final, `log.md:13`, `+240 / +450`), rodando `run-batch.test.mjs` (~3 min) na T3 (`plan.md` R2).
- **E63:** maior entregável (9 tarefas, spec `33,4 KB`, plan `40,6 KB`), sofreu **duas escalações `DEC` em voo**: `DEC-019` (`bac9ee5`, isentando `capture.mjs slice` por leitura via subprocesso no `agy`) e `DEC-020` (`8a23917`, `be05a81`, `439088a`, cobrindo diff não commitado de passo `noCommit` na revisão final após falha encontrada na T5 em paralelo com T6 `0c0276f`). Testes das T1–T8 rodaram filtrados com `--test-name-pattern` porque a suíte `roadmap-release-agy.test.mjs` inteira leva **7–10 minutos** (`E59/plan.md:12`, `E63/plan.md:512`).

### 2.2 Composição de commits e de linhas em `release/pos-2.7.0`

| Categoria de commit (`bd516a1..8a23917`, 91 commits) | Qtd. | % do total | Observação |
|---|---:|---:|---|
| Trabalho de tarefa (`fix`, `test`, `docs` de código/testes/refs) | **30** | **33,0%** | Implementação e testes reais (`E63` adiciona +10 em `f243b60`) |
| Ciclo de vida no tracker (`em plano / em execução / na branch`) | **21** | **23,1%** | Transições manuais em `release/pos-2.7.0` (`21` tracker + `9` merges = `30`: `29` nos 9 fechados + `1` `E63`) |
| Sync merges (`merge: sincroniza E*` / `Merge branch ...`) | **14** | **15,4%** | **9** ocorreram na onda paralela (`12:22–14:08`) + **5** em `E68, E57–E59` |
| Spec e plano (`docs(plans): spec e plano do E*`) | **9** | **9,9%** | 1 commit por entregável integrado (`E63` teve 2 em seu branch) |
| Merges de entrega (`merge: E* ...`) | **9** | **9,9%** | Merges `--no-ff` para `release/pos-2.7.0` |
| Planejamento do roadmap / `DEC`s (`08fc2c8`..`7d310e8`, `bac9ee5`, `8a23917`) | **8** | **8,8%** | Estratégia v1.1–v1.3, preflight e `DEC-018`–`DEC-020` |

Nas **6.520 linhas inseridas** (`-112`) somando o diff `p1...p2` (`<merge>^1...<merge>^2`) dos 9 branches integrados (`E55–E62, E68`):
- **Spec + Plano (`docs/plans/pos-2-7-0-E*/{spec,plan}.md`):** **4.787 linhas (73,4%)** — média de **176,6 L / 18.975 LF** por spec e **355,3 L / 21.194 LF** por plano (subindo para **302 L / 33.405 LF** e **523 L / 40.575 LF** no `E63`).
- **Testes (`*.test.mjs`, fixtures e sonda):** **1.421 linhas (21,8%)** (`-19`; sendo **1.418 / -16** somente em `*.test.mjs`).
- **Código de produção, agentes, skills e braços (`plugins/`, `tools/measure/arms/`):** **312 linhas (4,8%)** (`-93`, excluindo `state.md`/`log.md` que somam `+0 / -0` em `p1...p2`; `4.787 + 1.421 + 312 = 6.520` e `-19 + -93 = -112`). No `E63` (`8a23917..f228ac0`, `+2.272 / -46`), a proporção muda para `36,3%` spec+plan (`825`), `51,4%` testes (`1.167`) e `12,3%` código Python (`280`).

### 2.3 Comparação direta: `pos-2.7.0` vs. `pos-2.6.0` vs. `tools/measure/`

| Dimensão | `pos-2.7.0` (`8a23917` + `E63` em curso) | `pos-2.6.0` (`fb371ab..fb25469`) | `tools/measure/` (`Workflow`/`roadmap-release` em sandbox `e5`) |
|---|---|---|---|
| **Executor principal** | Pipeline via ferramenta `Agent` sem `Workflow` (`DEC-018`) | `plan-coordinator` (`Workflow`) em 12/12 entregas de engenharia (`E42–E53` T1) | `roadmap-release` (`Workflow`, variantes `completo` e `parada-retomada`) |
| **Volume / Cadência** | **9** entregas integradas em **6h 46m** de relógio (onda paralela `12:22–14:08`; mediana **46,8m**, média **55m 20s** incl. spec+plan; **11h 23m** até `8a23917`) | **12** entregas integradas em **23,2h** (`82de357..d4ac4ee`, incl. pausa humana/noturna de **338,7m** no `E45` + spec/plan; execução ativa mediana **34,6m–35,0m**, média **44,2m**, soma **530,1m** `approve→end`); **86,24h** (~3d 14h) `fb371ab→fb25469` (**79,34h** / ~3d 7h desde `4c4c062`) | 3 tarefas/execução (`parada-retomada` 2.7.0 cand `d4ac4ee`: **61–63 subagents/execução**) |
| **Paralelismo** | Onda paralela entre entregáveis (4 branches às `12:22–14:08`); tarefas internas seriais | **37/39 ondas seriais** (`par:0` em 10/12 planos; **41 tarefas** no total; ondas paralelas apenas em `E50` e `E51`) | Tarefas estritamente seriais (`roadmap-release.js:3000` em `8a23917`, `:2994` em `bd516a1`); apenas lentes críticas finais paralelas |
| **Diff de produto** | `35` arq., `+1.732 / -111` (9 fechados) + `6` arq., `+1.453 / -47` (`E63` até `f243b60`) | `50` arq., `+4.407 / -292` (`fb371ab..bb256bc`) | Cenário fixo (`e5`: 3 tarefas) |
| **Cerimônia vs. Código** | **48,4%** commits git/tracker; **73,4%** das linhas em spec/plan | Churn de spec/plan (2–12 ajustes por doc); **15** chamadas `haiku` por plano de 3 passos no `coordinator` (`E11` `baseline.json`; `150` em 5 execuções) | **`E11` `completo`:** **56,5%** dos spawns (**65/115**) e **33,1%** do custo de subagents (**$2,9510/$8,9105**; `28,4%` dos `$10,3859` `cliCostUsd`), dos quais **$2,6212 (`88,8%`)** são papéis com `sonnet` e só **$0,0540 (`0,6%`)** são 4 papéis puramente `haiku` |
| **Portões e latência `G1`** | `G1–G6` completos pré-merge (sempre pós-merge sem falhas; overhead de dupla execução `G1` + `G3/G4/G6` da `DEC-016` não isolado); `agy` filtrado em T1–T8 do `E63` | `G1` inteiro **491,8–550,3s (8,2–9,2m)** por onda até `DEC-036` cortar para **233,4–281,2s (3,9–4,7m)**; 2 `unblock` (`E45, E51`) | Limite de **600s** do `script-runner` (`agents/script-runner.md:20`); `session-metrics.mjs` sem duração/tools |
| **Qualidade e revisões** | Revisões `opus` em spec, plano, tarefas e final; pegou defeitos reais (`E57`, `E58`, `E68`, `E63`) | `0` rodadas de fix em tarefa nos 12 `progress.json` (com `attempts: 0` em `E46` passos 1–3 e `E53` passo 2 por pulo/adiamento) e `1` revisão final (`log.md:98,103` registra `F1` no `E42` e `E44`); **5 achados em T3 (`E53`: 1 importante, 4 menores)** (`2026-11-26-E53-revisao-final.md:13-19`) | **`E30`:** `opus` pegou **70%** (`28/40`) vs. `sonnet` **50%** (`20/40`), custando **1,56x** (`$5,613` vs. `$3,602`); **`E35`** (só braço `opus` na `2.5.0`, sem `sonnet`): **81%** (`26/32`) a `$1,039/válida` (**1,85x** sobre `E30 opus` `$0,561` na `2.2.0` por leitura do script na sessão + corretor `sonnet` `3,0x` + `E41`); por remoção, `5` `spec` e `5` `quality` |
| **Custo / Governança** | Custo em US$ não medido nas sessões ao vivo (inclusive sessão principal `opus` da `DEC-018`); **18/20** pendências em `state.md`; **20 DECs** até aqui | **US$ 15,23 / 18,00** no lote `E53`; **13/20** pendências `(executor)` em `state.md:28-40`; **44 DECs** | **`E53`:** **US$ 3,78–3,88** (`attemptCostUsd`, CLI `$2,37–2,47`); **~US$ 606** gastos no histórico (`~541 + 24,33 + 25,54 + 15,23`) |

---

## 3. Análises aprofundadas

### 3.1 Pipeline pela ferramenta `Agent` (`DEC-018`) vs. `Workflow`/`roadmap-release` e `plan-coordinator`

- **Causas da adoção da `DEC-018` (`decisions.md:23`, `7d310e8`, `log.md:62-65`):**
  1. `roadmap-release/SKILL.md:5` define `disable-model-invocation: true`, impedindo que o agente invoque a skill quando o dono pede *"implementar o roadmap"*.
  2. O lançamento pelo nome `Workflow(productivity-tools:release-workflow)` carrega a **cópia em cache da versão instalada (2.7.0)** — confirmada pela `DEC-038` do `pos-2-6-0` e descrita em `SKILL.md:44` — e não o worktree em evolução (`release/pos-2.7.0`), enquanto o fallback por `scriptPath` é bloqueado pelo diálogo de aprovação acima de **213.337 caracteres** (`SKILL.md:44`, contra `275.671–278.543` do arquivo).
  3. Entre `b961767` e `686e10b`, o orquestrador chegou a soltar `pos-2-7-0` em `HEAD destacado` para modo `plan-only`, testou e refutou um suposto bug `FOREIGN` em `plan-only` (`log.md:63`), e às `12:06:27` (`7d310e8`) o delegado `opus` optou por pipeline direto via `Agent`, descartando tanto *"esperar o dono digitar o roadmap-release"* quanto o `plan-coordinator`.
- **Benefícios observados (e nuance de comparação de velocidade):**
  - Permitiu paralelizar a abertura e execução de **4 entregáveis de engenharia (`E62, E55, E60, E61`)** simultaneamente entre `12:22` e `14:08`, entregando 9 fechamentos em **6h 46m** de relógio. Contudo, essa comparação bruta contra as **23,2h** do `pos-2-6-0` (`12` entregas em `82de357..d4ac4ee`) não mede velocidade pura da `DEC-018` sobre o `plan-coordinator`: o `pos-2-6-0` inclui uma pausa humana/noturna de **338,7 min (5,65h)** no `E45` e redação de spec/plano, enquanto sua execução ativa sob `plan-coordinator` teve mediana de **34,6m–35,0m** (média **44,2m**) por entrega — menor que a mediana de **46,8m** (média **55m 20s**, já incluindo spec+plano e dupla execução de `G1` + `G3/G4/G6` da `DEC-016`) do `pos-2-7-0`, onde o ganho de parede veio sobretudo do **paralelismo de 4 branches** e do ritmo contínuo de sessão (restando ainda `E63` com `143m+` e 5 entregáveis não iniciados em `11h 23m` totais até `8a23917`).
  - Aplicou integralmente `G1–G6` (incluindo `G3, G4, G6` recém-exigidos pela `DEC-016` e suítes `agy`/`run-batch` no merge), mantendo **zero falhas de `G1` pós-merge** — embora sem telemetria isolada de quanto dos `55m 20s` médios veio da dupla execução de `claude plugin validate` e `G1` (pré- e pós-merge) por entregável.
  - Manteve revisões `opus` efetivas em fronteiras reais, capturando falhas fora do plano em `E68` (`349fea7`), `E58` (`dd38d9f`), `E57` (`a71fd75`) e `E63` (`DEC-019`, `DEC-020`).
- **Custos operacionais e lacunas estruturais:**
  1. **Explosão de cerimônia git/tracker (`48,4%` dos commits):** sem a máquina de estados e integração em lote de um `Workflow`, cada entregável gerou manualmente 2–3 commits de transição em `roadmap-tracker` (`21/91`) e merges individuais (`9/91`), além de **14 sync merges** (**9** na onda paralela de 4 branches entre `12:22` e `14:08`, porque cada merge em `release/pos-2.7.0` invalidava a base dos worktrees ativos, mais **5** em `E68, E57–E59`).
  2. **Sobrecarga de prosa (`73,4%` das linhas) e custo oculto da sessão principal `opus`:** para coordenar subagents `Agent` sem contexto compartilhado persistente e sem `progress.json` enxuto, specs e planos atingiram **~40,2 KB/entregável** nos 9 fechados e **74,0 KB** no `E63`. Como não há extração de US$ das sessões interativas, permanece não medido o custo da própria sessão orquestradora `opus` conduzindo manualmente 9–14 chamadas `Agent` por entrega sobre `40–74 KB` de spec/plano.
  3. **Perda da fronteira determinística do `Workflow`:** fora do `roadmap-release` / `coordinator`, verificações como `capture.mjs` (par red/green), `review-package.mjs`, `test-integrity` e `verify-run` dependem do cumprimento manual nos prompts de `Agent` — exatamente a lacuna que motivou as `DEC-019`/`DEC-020` no `E63` e contribuiu para o fechamento sem drenagem/consolidação automática de pendências no `state.md` (embora a causa primária das 18/20 pendências seja multicausal, como mostra a seção 3.3, e o `pos-2-6-0` via `Workflow` também tenha deixado `13/20` em `state.md:28-40`).
  4. **Descarte do `plan-coordinator`:** evitou o gargalo das 5 chamadas `haiku` por passo em `commitSteps` (`coordinator.js:1604-1628`) e `G1` de onda de 4–9 min, mas em contrapartida abriu mão da retomada assinada (`progress.json`) resistente à compactação do orquestrador.

### 3.2 Tamanho de `roadmap-release.js` frente à trava da `DEC-006`

- **Texto vigente (`decisions.md:11`):**
  > `DEC-006 | 2026-11-29 | - | Tamanho do workflow: Trava de 284.500 caracteres LF mantida; passar 20% do teto da tarefa volta ao delegado. Se não couber, enxugar; subir exige DEC do delegado, até 290.000; dividir o arquivo é decisão do dono.`

| Marco / Arquivo | Bytes Git Blob (LF) | Bytes em Disco (CRLF) | Caracteres LF | Linhas | Delta LF | Uso vs. `DEC-006` (`284.500`) | Folga até `290.000` (gatilho) | Uso vs. `524.288` B runtime |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `main` (`bd516a1`) `roadmap-release.js` | 275.736 | 279.201 | **275.671** | 3.465 | — | 96,90% (folga **8.829**) | 14.329 | 53,25% |
| Após `E55` (`20ce418`) | 276.435 | — | **276.370** | 3.468 | **+699** (teto +700) | 97,14% (folga **8.130**) | 13.630 | — |
| Após `E56` (`a3fee33`) | 276.724 | — | **276.659** | 3.468 | **+289** (teto +300) | 97,24% (folga **7.841**) | 13.341 | — |
| Após `E57` (`b261a41`) | 277.297 | — | **277.232** | 3.468 | **+573** (teto +700) | 97,45% (folga **7.268**) | 12.768 | — |
| Após `E58` (`17e2117`) | 278.368 | — | **278.303** | 3.471 | **+1.071** (teto +1.100) | 97,82% (folga **6.197**) | 11.697 | — |
| Após `E59` (`4a0d848` / `8a23917`) | 278.608 | 282.079 | **278.543** | 3.471 | **+240** (teto +450) | **97,91% (folga 5.957)** | **11.457** | 53,80% |
| Comparação: `coordinator.js` (`8a23917`) | 88.774 | 90.593 | **88.569** | 1.819 | 0 | (teto próprio `120.000`) | — | — |
| Comparação: `roadmap-release-agy.py` (`f228ac0`/`f243b60`) | 211.340 | 214.418 | **211.339** | 3.078 | +6.994 | N/A | N/A | N/A |

- **Composição interna (`pos-2-7-0` `8a23917`):**
  - Bloco `// <pure>` (`linhas 52–1607`): **93.369 chars LF (`33,52%`)**, dos quais **18.915 chars (`6,79%` do total)** são 3 blocos `<embed>` (`external-auth.mjs` 1.570, `routing.mjs` 2.180, `plan-digest.mjs` 15.165) e `74.454` são funções puras inline.
  - Orquestração imperativa e prompts (`linhas 1–51` + `1608–3471`): **185.174 chars LF (`66,48%`)**, concentrando ~120 KB em `runDeliverable` e ~40 KB em proteção de slicing/checksum/retries contra erros de transcrição.
- **Distorções práticas causadas pela trava de `284.500` (embora o limite real de runtime seja `524.288 B` / `300.000 LF` em `size.test.mjs:12`):**
  1. **Imposto de *byte-golfing* em todas as entregas `.js` (`E55–E59`):** exigiu protótipos descartáveis só para contar bytes antes de escrever (`E55/plan.md:21`, `E56/spec.md:44`, `E57/spec.md:77`, `E58/plan.md:16`, `E59/plan.md:17`), nomes locais de 4 letras, proibição de comentários e margens mínimas de **1 char** (`E55`: 699/700), **11 chars** (`E56`: 289/300) e **29 chars** (`E58`: 278.303/278.332).
  2. **Degradação arquitetural e deriva JS ↔ Python:** `E56` R3 rejeitou unificar a função duplicada `parseVerifyTag` com `lib/roadmap-format.mjs` porque custaria >1.000 chars; `E63` R1/R8 duplicou `opTasks` em Python (`op_tasks`) em vez de movê-la ao bloco `<pure>` compartilhado e manteve `roadmap-release.js:3130` usando `git diff` bruto (`E63/spec.md:90`) explicitamente para poupar os `5.957` caracteres restantes da `DEC-006`.
  3. **Série forçada de entregas:** `DEC-008` serializou `E55–E59` (e `pos-2-6-0` serializou `E42–E49`) unicamente pelo acoplamento no mesmo arquivo monolítico.

### 3.3 Padrões das 17 pendências de revisão (+1 da `DEC-020` = 18/20) em `state.md`

Até o início do `E63` (`b3b6d6f`), `state.md:30-46` acumulou **17 pendências `(owner)`**, às quais se somou o item #18 da `DEC-020` (`8a23917`, `:47`), deixando o roadmap em **18 de 20** vagas permitidas por `limits.pendingItems` (`roadmap.config.json:68`):

| # | Linha | Commit | Entregável | Categoria | Resumo do item em `state.md` | Causa raiz dominante |
|---:|---:|---|---|---|---|---|
| 1 | `:30` | `fa2e4bc` | `E62` | Docs / Fora do escopo | `references/config.md:54` usa `'cache copy'` de forma imprecisa no ciclo dev | Card estreito corrigiu `preflight.mjs` + `operator.md` sem atualizar doc irmã |
| 2 | `:31` | `fa2e4bc` | `E62` | Comentário / Fora do escopo | `roadmap-release.js:3022` diz `'run token is in the discovery read'` (incompleto com `DEC-011`) | `DEC-008`/`DEC-011` congelaram `.js` fora da trilha serial |
| 3 | `:32` | `fa2e4bc` | `E62` | Teste / Pré-existente | Testes Windows de `procs` não cancelam `setTimeout` de 10 s (`verify-run.test.mjs`) | Dívida de higiene pré-existente apontada na revisão |
| 4 | `:33` | `35c6993` | `E55` | Canto raro de código | `roadmap-release.js:2979,:3014`: pode dizer `'to run before it on resume'` em tarefa local sem arquivos já fechada por pessoa | Micro-golfing da `DEC-006` omitiu guarda para esse canto |
| 5 | `:34` | `f32f2d1` | `E60` | Bug CLI / Fora do escopo | CLI de `scripts/test-extract.mjs` sem `--exit` descarta `argv[0]` | Escopo estreito (`E60` cobriu só o resumo do runner) |
| 6 | `:35` | `f32f2d1` | `E60` | Canto raro de código | Saída concatenada com `vitest` após `node` faz `allTestNames` devolver `[]` | Limitação aceita para saída mista no extrator |
| 7 | `:36` | `f6b5c5b` | `E61` | Deriva de doc / Fora do escopo | `roadmap-planner/references/formats.md:127` diverge da exceção de resumo em `events.md` (`DEC-014`) | Evitou tocar `formats.md` no `E61` para não conflitar com `E56`/`E68` |
| 8 | `:37` | `f6b5c5b` | `E61` | Melhoria futura | JSON de `close-from-state` não indica se evidência foi resumida (`14-plan-coordinator.md:6`) | Contrato de saída mantido congelado pelo card |
| 9 | `:38` | `9d4073d` | `E56` | Deriva de doc | `formats.md:262` cita recusa de palavra, mas checkers recusam também `'+'` | Pequena imprecisão doc↔código achada na revisão |
| 10 | `:39` | `9d4073d` | `E56` | Borda de integração | Plano antigo com conector retomado por `plan-coordinator` aparece como `'plano mudou'` (`progress.mjs:131`) | Compatibilidade legada deixada fora do `E56` |
| 11 | `:40` | `c072300` | `E68` | Canto raro de código | `'## Changelog'` em comentário HTML multi-linha abriria histórico e esconderia marcadores (`stripHistorySections`) | Parser trata cercas de código, não comentários HTML |
| 12 | `:41` | `c072300` | `E68` | Borda de receita | `09-revision.md`: decisão do executor com `Contradicts '-'` ratificada depois pode faltar na proposta regenerada | Nuance da receita percebida na revisão |
| 13 | `:42` | `6eed4ec` | `E57` | Dívida de fixture | Fixtures `plan-tool/plan.md` e `external-step/plan.md` têm tarefa externa entregando código | Reescrita de fixture adiada para não quebrar testes a jusante |
| 14 | `:43` | `ab55d43` | `E58` | Resíduo + paridade `agy` | `approve-ruling` (recusa em `notes`) e `human-input` com decisão gravam escolha do dono como ruling do executor; porte `agy` pendente | Card cobriu só `decision`; `agy` excluído pela `DEC-009` |
| 15 | `:44` | `ab55d43` | `E58` | Caso sem teste | Manter DEC sem citá-la em `notes` pode repetir parada (`specRules` só trata DEC citada em `:2604`) | Cobertura mínima sob teto apertado da `DEC-006` |
| 16 | `:45` | `a3676f8` | `E59` | Nota não bloqueante | Erro `integrationBranch` não diz que `_integracao` é do alvo; medida antecipada inválida com `main` deixa worktree órfão sem aviso | Borda de texto/erro deixada fora do AC3 |
| 17 | `:46` | `b3b6d6f` | `E63` | Deriva JS atrás do `agy` | `coordinator.js` sem `--brief` em `CAPTURE:`, `git diff HEAD` bruto no revisor e `tailOf` cortando JSON (`E63/spec.md:87-95`) | `coordinator.js` congelado no `E63` enquanto `agy` avançou |
| 18 | `:47` | `8a23917` | `E63` / `DEC-020` | Deriva JS atrás do `agy` | `coordinator.js` em `per-step` não mostra edições de passos `noCommit` ao revisor final; `agy` passa a cobrir | Descoberto na T5 do `E63`; corrigido apenas no `.py` |

**Diagnóstico dos clusters e risco de governança:**
- **Escopo estreito de card e deriva documental (7 itens: `#1, #2, #5, #7, #9, #14 parcial, #16`)**: para manter diffs cirúrgicos e evitar conflitos em paralelo (`#7`), correções deixaram docs irmãs (`config.md`, `formats.md`) e caminhos paralelos (`test-extract.mjs` CLI, `approve-ruling`) para trás.
- **Deriva JS ↔ `agy` (3 itens: `#14`, `#17`, `#18`)**: sob a `DEC-009`, enquanto `pos-2-7-0` focava fechar `agy`, correções no Python ultrapassaram `coordinator.js` e `roadmap-release.js` congelados.
- **Cantos raros e pressão de caracteres `DEC-006` (6 itens: `#4, #6, #10, #11, #12, #15`)**: o orçamento restrito impediu guardas defensivos extras (`#4`, `#15`).
- **Dívida pré-existente / fixtures (3 itens: `#3, #8, #13`)**.
- **Atribuição multicausal e risco iminente (`18/20`):** a saturação atual não decorre isoladamente da `DEC-018` — resulta sobretudo da soma de escopo estreito/deriva documental (`7`), teto `DEC-006` (`6`), deriva JS↔`agy` (`3`) e dívida pré-existente (`3`), agravada pela ausência de dreno/consolidação atômica no fecho (cabe notar que `pos-2-6-0`, operando via `Workflow`/`plan-coordinator`, também acumulou `13/20` pendências em `state.md:28-40`). Com `E64–E67, E69` ainda a executar (e `E64` propenso a achar novas divergências JS/`agy`), qualquer adição de **>2 pendências** viola `limits.pendingItems: 20` no `check-roadmap.mjs` se não houver consolidação prévia.

---

## 4. Recomendações priorizadas para o `productivity-tools` (4 eixos)

| ID | Prio | Eixos principais | Alvo em `plugins/productivity-tools` / `tools/measure` | Base de evidência |
|---|---|---|---|---|
| **R1** | **P0** | Qualidade, Performance, Tempo | `skills/roadmap-release/workflow/roadmap-release.js`, `roadmap-release-agy.py`, `lib/`, `scripts/embed.mjs` | `278.543/284.500` LF (97,91%), *byte-golfing* 1–29 chars, `E56` R3, `E63` R8 |
| **R2** | **P0** | Custo, Performance, Qualidade | `skills/plan-coordinator/workflow/coordinator.js:1604-1628`, `roadmap-release.js`, `agents/script-runner.md` | `65/115` (`56,5%`) spawns mecânicos e `$2,9510` (`$2,6212` `sonnet`) no `E11`, `61–63` subagents (`E53`), `15` `haiku` em 3 passos (`coordinator`), ~40 KB slicing |
| **R3** | **P0** | Tempo, Performance | `coordinator.js:1726`, `skills/roadmap-release/scripts/preflight.mjs`, `scripts/plan-tool.mjs` | `G1` 8,2–9,2m (`pos-2-6-0`) vs. 3,9–4,7m (`DEC-036`), `E63` 7–10m no `agy`, timeout 600s |
| **R4** | **P0** | Qualidade, Tempo | `skills/roadmap-tracker/`, `skills/plan-coordinator/`, receita de fecho `Agent` (`DEC-018`) | 48,4% commits de cerimônia, 18/20 pendências multicausais (`state.md`, vs. `13/20` no `pos-2-6-0`), `DEC-019`/`DEC-020` |
| **R5** | **P1** | Tempo, Governança de Custo (sob experimento) | `lib/progress-state.mjs:151-153`, `coordinator.js:1694`, `lib/routing.mjs:43`, `roadmap-release.js:483-485,3068` (`:3072/:3082`) | `owed[0]` serializado (`progress-state.mjs`), `DEC-206` vs. `routing.mjs`, `E30` `1,56x` (`opus` vs. `sonnet`), `E27 C` (`DEC-773`) e `E35` (`5/5` remoções) |
| **R6** | **P1** | Tempo, Performance, Custo | `skills/roadmap-release/SKILL.md:5,44`, `roadmap-release.js:3000` (`:2994` `main`), `scripts/preflight.mjs` | `disable-model-invocation`, cache 2.7.0 (`DEC-038`), `213k` `scriptPath`, `9` sync merges na onda de 4 branches (`14` total), `37/39` ondas seriais (`pos-2-6-0`) |
| **R7** | **P1** | Qualidade | `coordinator.js:1486,1503,1524`, `roadmap-release.js:3130`, `lib/`, `preflight.mjs` | Pendências `#14, #17, #18` (`E63/spec.md:87-95`), `DEC-011`, resíduo `#32` |
| **R8** | **P2** | Custo, Qualidade, Performance | `skills/{spec,plan}-writer/`, `tools/measure/session-metrics.mjs` | 73,4% linhas em spec/plan (~40–74 KB), `session-metrics.mjs` sem `duration_ms` nem tool counts |

### Detalhamento acionável por prioridade e impacto nos 4 eixos

1. **[P0] R1 — Desbloquear e modularizar `roadmap-release.js` (decisão de dono prevista na `DEC-006`)**
   - **Ação:** (a) Mover lógica pura (`opTasks`, `parseVerifyTag`, formatação de ação, builders de prompt sem estado) para `plugins/productivity-tools/lib/` ou scripts CLI chamados sob demanda (em vez de carregar 185 KB de prompts/builders e ~40 KB de slicing dentro do arquivo do `Workflow`). **Atenção ao acoplamento `<pure>` / `agy`:** `roadmap-release-agy.py` lê o bloco `// <pure>` (`:52–1607`) diretamente de `roadmap-release.js` (`_pure_block`) e `scripts/embed.mjs` reinjeta blocos `<embed>` de `lib/*.mjs` de volta em `roadmap-release.js`; portanto, a extração só reduz caracteres reais de `roadmap-release.js` se `embed.mjs` deixar de injetar esses blocos nele e o caminho `agy` passar a importar/sincronizar os módulos extraídos (ou ficar isento sob `DEC-009` até a fase de paridade); (b) onde `Workflow` exigir arquivo único, substituir o teto rígido interno de `284.500` pela divisão em sub-workflows por fase ou elevação governada abaixo dos `290.000` / `300.000` (`size.test.mjs`) enquanto a extração reduz o tamanho real abaixo de `200.000` chars (recuperando inclusive o fallback `scriptPath` < `213.337`).
   - **Impacto esperado:** **Maior Qualidade** (fim do *byte-golfing*, comentários restaurados, fim da duplicação `op_tasks`/`parseVerifyTag` e do `git diff` bruto na linha `3130`); **Melhor Performance** (prompts menores e carregamento modular); **Menor Tempo** (elimina o bloqueio `DEC-008` que serializa `E55–E59`).

2. **[P0] R2 — Reduzir spawns mecânicos/cerimônia e eliminar transcrição manual de IO no `Workflow`**
   - **Ação:** Em `coordinator.js:1604-1628` (`commitSteps`), substituir os até **5 spawns `haiku` por passo** (`git status`, `git add`, `git commit`, `git log`, `progress.mjs apply` — máximo de **`15` chamadas `haiku`** em um plano de 3 passos, alinhado aos `15` registrados por execução no `E11` `baseline.json`) por **1 único script composto** (ex.: `scripts/step-commit.mjs` retornando JSON compacto em 1 chamada por onda settled, economizando **12–14 spawns** em 3 passos). Em `roadmap-release.js`, consolidar sequências determinísticas de descoberta/gate/estado em scripts Node únicos com saída JSON curta (`--brief`) validada por digest em arquivo, evitando tanto que `haiku` recopie comandos/linhas longas (causa das falhas `E31`, `E39`, `E53`) quanto o uso de papéis **`sonnet`** de cerimônia/IO (`gates`, `merge`, `report`, `review-log`, `docs`, `preflight`).
   - **Impacto esperado:** **Melhor Performance e Maior Qualidade** (corte de **12–14 spawns** em 3 passos no `coordinator` e da maior parte dos papéis `haiku` do `parada-retomada`, reduzindo latência de round-trips, falhas de transcrição/retentativas e **~40 KB** de proteção no prompt); **Menor Custo** (como os 4 papéis puramente `haiku` do `E11 completo` custaram apenas **`$0,0540` (`0,6%`)**, enquanto os 6 papéis que usam **`sonnet`** em cerimônia/IO somaram **`$2,6212` (`88,8%` dos `$2,9510`)**, a economia direta em US$ vem principalmente de substituir/enxugar papéis `sonnet` de `gates`, `merge`, `report`, `docs` e `preflight`, e não de cortar `haiku` isoladamente).

3. **[P0] R3 — Tornar o portão `G1` estratificado por escopo em ondas intermediárias**
   - **Ação:** Formalizar em `coordinator.js:1726` / `preflight.mjs` / `plan-tool.mjs` o padrão emergencial da `DEC-036`: ondas intermediárias executam apenas os testes vinculados aos arquivos alterados + testes rápidos (`< 60s`), enquanto a suíte completa `G1` (incluindo `roadmap-release-agy.test.mjs` de 7–10 min, `run-batch.test.mjs` e `make-scenario.test.mjs`) roda uma vez no `finalGate` / pré-merge (e em modo paralelo por arquivo quando seguro).
   - **Impacto esperado:** **Menor Tempo de Execução** (reduz cada portão de onda de **4–9 min** para **< 1 min**, economia de 15–35 min em planos de 4–7 ondas como `E51` ou `E63`); **Melhor Performance** (elimina o risco de estourar o timeout de `600s` do `script-runner`).

4. **[P0] R4 — Fechar a fronteira do modo `Agent` (`DEC-018`) e drenar o backlog de `state.md` (`18/20`)**
   - **Ação:** Criar um protocolo/script enxuto de pré-merge para entregas via `Agent` (`pre-merge-check.mjs` / checklist no `roadmap-tracker`) que verifique automaticamente: (a) paridade de `capture.mjs` (pares test-first quando aplicável), `review-package.mjs` (incluindo diff de passos `noCommit` da `DEC-020`), `test-integrity` e `G1–G6`; (b) atualização de status e consolidação de pendências no `roadmap-tracker` em **1 commit atômico de integração** (junto do merge ou imediatamente após), além de agrupar pendências correlatas (ex.: drift de `formats.md`/`config.md`, deriva `coordinator.js` pós-`E64`) em um card de saneamento antes de atingir o teto `20/20`.
   - **Impacto esperado:** **Maior Qualidade** (restaura garantias do `Workflow` no modo `Agent` e evita bloqueio no `check-roadmap.mjs` enfrentando o acúmulo multicausal `18/20` — e `13/20` observado mesmo sob `Workflow` no `pos-2-6-0`); **Menor Tempo de Execução** (corta grande parte dos `21` commits isolados de transição do tracker).

5. **[P1] R5 — Paralelizar revisões de onda e auditar (sob experimento) os overrides de `opus` e duplo laço**
   - **Ação:** (a) **Sem alterar padrões de qualidade (`DEC-206`):** em `lib/progress-state.mjs:151-153` (`nextAction`), devolver **todos** os passos em `review-owed` da onda para que `coordinator.js` dispare os `task-reviewer` em paralelo após uma onda paralela (em vez de serializar em `owed[0].n`); (b) **Auditoria e validação empírica antes de mudar defaults:** auditar se a divergência entre `coordinator.js:1694` (`model: 'opus'` hardcoded) / `DEC-206` (`progress-state.mjs:152`: *"passo com portão tem revisor opus, qualquer que seja o reviewTier do roteamento"*) e `lib/routing.mjs:43` (`reviewTier`) foi intencional; **não** baixar revisores para `sonnet` nem colapsar `['spec', 'quality']` (`roadmap-release.js:483-485,3068`, `:3072/:3082`, `:3062` em `bd516a1`) por padrão sem novo experimento pago controlado em `tools/measure/`, pois a evidência existente refuta a troca direta: o `E27 Passada C` (`DEC-773`, `retrospectiva:60,76`, `measurements.md:143`) já testou revisão única combinada contra os dois laços e **rejeitou** a única (`18/40` vs. `20/40`; `spec` caiu de `15` para `11`; custou mais por tentativa: `$0,331` vs. `$0,301`), o `E30` mostrou `opus` capturando `70%` vs. `50%` do `sonnet` a `1,56x` o custo (`$5,613` vs. `$3,602`), e no `E35` (`2026-11-24-E35-confirmacao-revisor-opus.md:136,146` — sem braço `sonnet`, onde o fator `1,85x` comparava `opus 2.5.0` vs. `opus 2.2.0`), embora `spec` tenha nomeado primeiro 7/10 sementes de qualidade, **por remoção real a divisão foi `5` `spec` e `5` `quality`** (*"o que reforça manter o laço quality"*).
   - **Impacto esperado:** **Menor Tempo de Execução** imediato em ondas paralelas (via `progress-state.mjs:151-153`) sem regressão de qualidade; qualquer futura economia de custo via `routing.mjs:43` ou `quality` condicional fica condicionada a superar o piso do `E27 C`/`E35` em lote medido.

6. **[P1] R6 — Resolver atrito `Workflow` vs. árvore viva, paralelismo intra-entrega e sync merges**
   - **Ação:** (a) Documentar e automatizar no `preflight.mjs` a execução em árvore de desenvolvimento via `--plugin-dir` (ou modo explícito de sessão delegada que não dependa de `disable-model-invocation: true` quando um subagente delegado já detém mandato), evitando que o executor abandone `Workflow`/`plan-coordinator` por causa do cache 2.7.0 (`DEC-038`); (b) para resolver a tensão direta com **R1** (evitar inflar `roadmap-release.js:3000` — `:2994` em `bd516a1` — enquanto está em `97,91%` da `DEC-006`), **delegar ondas paralelas de tarefas ao `plan-coordinator`** (que já suporta `plan.waves`) ou só adicionar paralelismo em `roadmap-release.js` após a modularização de **R1**; (c) ao rodar múltiplas entregas em paralelo (`E55, E60, E61, E62`), usar **fila de integração sequencial com rebase/sync único no merge** em vez de sincronizar todos os worktrees a cada merge intermediário (**9 sync merges** na onda de 4 branches; **14** no total). Como trade-off explícito, adiar syncs intermediários faz o `G1` pré-merge rodar em base defasada, exigindo re-validação pós-rebase na fila de merge — ganho líquido positivo apenas quando pareado com **R3** (portão rápido pós-rebase em vez de re-rodar `G1` inteiro de 7–10 min a cada item da fila).
   - **Impacto esperado:** **Menor Tempo de Execução** e **Menor Custo** (elimina grande parte dos `9–14` sync merges e habilita ondas paralelas hoje ociosas em **37/39** ondas seriais — `10/12` planos com `par:0`, `41` tarefas — do `pos-2-6-0`).

7. **[P1] R7 — Fechar a deriva JS ↔ `agy` aberta pelo `E63` e as bordas conhecidas**
   - **Ação:** Planejar (pós-fase `agy`, sem ferir a `DEC-009` atual) a retro-portabilidade para `coordinator.js` e `roadmap-release.js` dos 4 avanços registrados no `E63` (`--brief` em `CAPTURE:` na linha `1486`, substituição de `git diff HEAD` bruto em `:1503` e `:3130` por `review-package.mjs`, correção de `tailOf` em JSON e diff de passos `noCommit` da `DEC-020`), além da pendência `#14` (`approve-ruling`/`human-input` em `#32`) e da leitura unificada de `releaseBranch` (`DEC-011`).
   - **Impacto esperado:** **Maior Qualidade** (elimina regressões latentes no caminho JS usadas pelos usuários do Claude Code).

8. **[P2] R8 — Enxugar verbosidade de `spec/1` + `plan/1` e completar observabilidade do `session-metrics.mjs`**
   - **Ação:** (a) Ajustar `spec-writer`/`plan-writer` para referenciar trechos por `arquivo:linha` e contrato em JSON em vez de parafrasear código inteiro em prosa (reduzindo o volume médio de 40–74 KB e 73,4% das linhas); (b) estender `tools/measure/session-metrics.mjs` para extrair **duração wall-clock** (timestamps do JSONL / `duration_ms`), **custo de sessão interativa** (cobrindo sessões `DEC-018`) e **contagem de chamadas por ferramenta não-`Agent`** (`Bash`, `Read`, `Grep`, `Edit`, `Write`), distinguindo latência de rede/modelo de latência de testes `G1` e `DEC-016`.
   - **Impacto esperado:** **Menor Custo** (menos tokens de leitura repetida de specs/planos por revisores e implementadores); **Melhor Performance** e **Maior Qualidade** (diagnóstico objetivo de tempo, custo da sessão principal e IO nas futuras medições de lote).

---

## 5. Cobertura e Ressalvas

- **Somente leitura estrita:** nenhuma suíte de testes (`G1`), `lint-plugin.mjs` ou `check-roadmap.mjs` foi executada dentro de `D:/projects/claude-play-wt/*` para não criar locks ou arquivos temporários; as contagens de `G1–G6` do `pos-2-7-0` provêm dos registros commitados em `log.md` e `2026-11-29-roadmap-pos-2-7-0.md` e da inspeção direta dos commits e diffs.
- **Avanço simultâneo do `E63`:** o branch `e/pos-2.7.0-E63` encontrava-se ativo em sessão paralela durante a inspeção inicial (`f228ac0` às `22:12:20` com 8/9 tarefas; avançou para `f243b60` às `22:15:43` com a T9 `94a9ffa` e sync de `release/pos-2.7.0`, mantido em `f243b60` na checagem de `22:30-03:00`, ainda sem revisão final nem merge). Os entregáveis `E64–E67, E69` permanecem `nao-iniciado`.
- **Ausência de telemetria de custo ao vivo no `pos-2-7-0`:** diferentemente das execuções isoladas em `tools/measure/` (`E11, E15, E17, E30, E35, E53`), as sessões interativas de `pos-2-7-0` não possuem extração de US$ por entregável (incluindo o custo da sessão orquestradora `opus` da `DEC-018` e a parcela de tempo da dupla execução de `G1` + `G3/G4/G6` da `DEC-016`), nem `session-metrics.mjs` grava `duration_ms` ou contagem de ferramentas não-`Agent`, razão pela qual as comparações de tempo no `pos-2-7-0` utilizam timestamps de commit (`%cI`) e os números de tokens/US$ vêm da linha de base `tools/measure/`.

---

## 6. Fontes e Comandos de Verificação

### Arquivos inspecionados (caminhos absolutos)
- `D:/projects/claude-play-wt/pos-2-7-0/docs/plans/2026-11-29-roadmap-pos-2-7-0.md` (linhas `1-70`, `425-479`)
- `D:/projects/claude-play-wt/pos-2-7-0/docs/plans/roadmap-pos-2-7-0/{state.md,decisions.md,log.md,roadmap.config.json,requirements.md,sources.md,critical-path.md}`
- `D:/projects/claude-play-wt/pos-2-7-0/docs/plans/pos-2-7-0-E{55..62,68}/{spec,plan}.md` e `D:/projects/claude-play-wt/E63/docs/plans/pos-2-7-0-E63/{spec,plan}.md`
- `D:/projects/claude-play/plugins/productivity-tools/skills/roadmap-release/SKILL.md` (`:1-65`)
- `D:/projects/claude-play-wt/pos-2-7-0/plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js` (`:52-1607`, `:475-500`, `:2970-3140`)
- `D:/projects/claude-play-wt/E63/plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy.py` (`_pure_block`)
- `D:/projects/claude-play/plugins/productivity-tools/scripts/embed.mjs` (`:1-45`) e `lib/routing.mjs` (`:30-53`)
- `D:/projects/claude-play/plugins/productivity-tools/skills/roadmap-release/workflow/{size.test.mjs,discovery-slices.test.mjs}`
- `D:/projects/claude-play/plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js` (`:1600-1740`) e `lib/progress-state.mjs` (`:135-170`)
- `D:/projects/claude-play/docs/plans/roadmap-pos-2-6-0/{state.md,decisions.md,log.md,measurements.md}`, `docs/plans/pos-2-6-0-E*/{spec.md,plan.md,progress.json}` e `docs/plans/roadmap-evolucao-skills/measurements.md` (`:135-155`)
- `D:/projects/claude-play/docs/reports/{2026-11-20-retrospectiva-evolucao-skills.md,2026-11-26-E53-revisao-final.md,2026-11-28-E53-linha-de-base-parada-retomada.md,2026-11-15-e11-linha-de-base/baseline.json,2026-11-15-e11-linha-de-base/linha-de-base.md,2026-11-24-E35-confirmacao-revisor-opus.md}`
- `D:/projects/claude-play/tools/measure/session-metrics.mjs` (`:75-130`)

### Comandos somente leitura para verificação independente
```powershell
git --no-optional-locks -C D:/projects/claude-play worktree list
git --no-optional-locks -C D:/projects/claude-play log -1 --format="%H %h %cI %s"
git --no-optional-locks -C D:/projects/claude-play-wt/pos-2-7-0 log -1 --format="%H %h %cI %s"
git --no-optional-locks -C D:/projects/claude-play-wt/pos-2-7-0 rev-list --count bd516a1..8a23917
git --no-optional-locks -C D:/projects/claude-play-wt/pos-2-7-0 diff --shortstat bd516a1..8a23917 -- plugins/ tools/measure/ README.md
git --no-optional-locks -C D:/projects/claude-play-wt/pos-2-7-0 diff --shortstat 20ce418^1...20ce418^2
git --no-optional-locks -C D:/projects/claude-play-wt/pos-2-7-0 diff --shortstat be5f03a^1...be5f03a^2
git --no-optional-locks -C D:/projects/claude-play-wt/E63 log -n 15 --format="%h %cI %P %s" 8a23917..HEAD
git --no-optional-locks -C D:/projects/claude-play diff --shortstat fb371ab..bb256bc -- plugins/ tools/measure/ README.md
```
**Condição de invalidação:** qualquer novo commit em `release/pos-2.7.0` após `8a23917`, em `e/pos-2.7.0-E63` após `f243b60`, ou em `main` após `bd516a1` altera contagens de commits, tamanhos ou status de entregáveis aqui registrados.
