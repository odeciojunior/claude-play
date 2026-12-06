# Plano Técnico de Evolução do `productivity-tools` (`P0` a `P3`)

- **Data:** `2026-12-06`
- **Branch de referência:** `release/pos-2.10.4`
- **Estado alvo (`HEAD` verificado):** `c2a856f8b6da8b0ceb622b16d91fbd744b5cf41b` (`docs: atualiza CLAUDE.md e regras (release, plugin productivity-tools)`)
- **Versão vigente do plugin `productivity-tools`:** **`2.14.2`** (`plugins/productivity-tools/.claude-plugin/plugin.json:4`, `README.md:26`, `flow.test.mjs:4096`; tag `productivity-tools--v2.14.2` em `2b57e820`)
- **Escopo deste artefato:** documento técnico de análise empírica, diagnóstico estrutural, plano de implementação (`P0.1`–`P0.4`, `P1.1`–`P1.5`, `P2.1`–`P2.3`, `P3.1`) e critérios objetivos de validação. **Não altera código-fonte, agentes, skills, workflows, hooks, scripts, configurações ou `tools/`.**

> **Convenção rigorosa de evidências e estimativas:**
> 1. Todos os números empíricos de sessões reais vêm da extração reproduzível em `relatórios de extração fora do repositório` (com cutoff `2026-12-05T16:42:30.967Z` e tabela `tools/measure/prices.json` de `2026-11-10`), atualizados pelas entregas integradas até o `HEAD` `c2a856f8` (`docs/reports/2026-12-05-lote-2-14-0.md`, `docs/releases/2026-12-05-productivity-tools-2.14.2.md`, `docs/plans/roadmap-pos-2-10-4/state.md`).
> 2. Toda projeção de ganho distingue explicitamente **(i) fração diretamente medida** nos logs/lotes e **(ii) estimativa analítica** sujeita a comprovação em `tools/measure/`.
> 3. Nenhuma execução paga em `tools/measure/` nem push/tag/publicação é autorizada por este plano sem aprovação explícita do dono em pessoa (`.claude/rules/measure.md`, `DEC-015`).

---

## 1. Sumário Executivo e Contexto (`HEAD` `2.14.2` / `c2a856f8`)

### 1.1 Quatro achados centrais da auditoria empírica e do código

1. **Onde está o custo real (`96,4%` em `opus` + `sonnet` vs. `0,2%` em `haiku`):**
   - No agregado das **13 sessões reais** (**1.589 subagentes**, **19.730 requisições deduplicadas**, **US$ <omitido>**), **`opus` (`US$ <omitido>` / `51,3%`)** e **`sonnet` (`US$ <omitido>` / `45,1%`)** respondem por **`96,4%` do gasto** (além de `fable` com `US$ <omitido>` / `3,4%`), enquanto **`haiku` representa apenas `US$ <omitido>` (`0,2%`)** mesmo concentrando `34,1%` das requisições no modo Workflow (`<sessão>`).
   - No lote controlado `E128` (`2.13.0`), a redução de `script-runner` (`42 → 26`) poupou apenas **`US$ <omitido>`** (`US$ <omitido> → US$ <omitido>`), deixando o custo médio em **`US$ <omitido>`** (`-15,4%` vs. base `2.10.4` de `US$ <omitido>`), abaixo da meta de `-20%` a `-30%`. **`73,5%` do custo do `E128` (`US$ <omitido> / US$ <omitido>`)** concentra-se em quatro blocos intocados pelos cortes: **revisão por tarefa em `opus` (`US$ <omitido>`, `29,0%`)**, **sessão principal `opus` (`US$ <omitido>`, `21,7%`)**, **autores de spec/plano em `opus` (`US$ <omitido>`, `17,0%`)** e **revisão final em `opus` (`US$ <omitido>`, `5,8%`)** — somados a **`US$ <omitido>` (`11,9%`)** em `17` passos inline `workflow-step` (`sonnet`) e **`US$ <omitido>` (`3,0%`)** em `review-log`.
2. **Onde estão latência, retrabalho e desperdício de cache:**
   - Em `<sessão>` (`Workflow` `2.8.0`), a ausência de IO nativo no runtime `Workflow(...)` gerou **`698` chamadas `script-runner`** para fatiamento/leitura/registro (`1.395` reqs, **`6.833,9 s` = `1h 54m`** acumuladas por apenas `US$ <omitido>` de tokens, derrubando o *cache hit* do `haiku` para **`60,10%`**) e **`178` `workflow-subagent`** carregando **`46k–54k` tokens** iniciais (`US$ <omitido>`).
   - Nos três projetos reais, **`85` pausas com expiração de TTL de cache** queimaram **`US$ <omitido>`** (`5,38%` do total: `8` na janela `1h` da sessão principal = `US$ <omitido>`; `77` na janela `5m` de subagentes = `US$ <omitido>`, sendo `72 <= 1h` = `US$ <omitido>`), além de **`627` erros e `44` timeouts de `Bash` em subagentes** (`33` timeouts só em `<sessão>`) e **`6` chamadas aninhadas** dentro de subagentes (`5` em `<sessão>`, `1` em `<sessão>`).
3. **Evolução `2.8.0` → `2.14.2` fechou quase metade dos defeitos, mas deixou gargalos estruturais e lacunas recentes:**
   - Dos `45` defeitos `PT-001..PT-045`, no `HEAD` `2.14.2` **`20` (`44,4%`) estão corrigidos**, **`16` (`35,6%`) parcialmente mitigados** e **`9` (`20,0%`) ainda ativos**. Dos `8` gargalos `R1`–`R8`, `R3` e `R4` permanecem ativos e os demais parcialmente mitigados (`R5b` intacto).
   - O lote pago da `2.14.0` (`docs/reports/2026-12-05-lote-2-14-0.md`, `3/3` válidas, `US$ <omitido>`) confirmou `E130` (`18/18` lentes em paralelo, reduzindo o relógio do par de `39,9 s` para `20,9 s`) e `E131` (`3/3` reuso, estimando `~US$ <omitido>` e `45–50 s` poupados por retomada), mas revelou que `quality-restricted1` nunca disparou em runtime real, que a regra `contar code points` continuou sem teste em `2/2` execuções aplicáveis (`2/3` na `2.13.0`), e que `sync` (`2/6`) e `merge` (`3/3`) ainda saíram sem trailer na `2.14.0` — corrigido em prompt na `2.14.2` (`94e7e322`), ainda sem lote pago em runtime real.
4. **Limitação estrutural do formato atual:**
   - Manter a máquina de estados determinística (Git, JSON, digests, `preflight`, `gates`, `run-record`, `verify-run`) dentro da sandbox fechada `Workflow(...)` (teto `512 KiB`, sem `fs`, sem `execFile`, sem `import`) força a duplicação de **`2.796` linhas** via `embed.mjs` em `5` alvos (`coordinator.js` a apenas `449` chars LF da trava `95.000`), exige IO via `script-runner` + `sliceEnvelopes` XOR-base64 (`3.072 B`) + `workflow-step` `sonnet`, impõe **`99,3 KB`** de prosa operacional em `roadmap-release/{SKILL.md,references/*.md}` + **`5.828` chars** no catálogo global, e mantém duas pilhas paralelas (`Workflow` vs. modo `Agent`).

### 1.2 Atualização explícita do snapshot `09e94c6d` (`2.14.0`) até o `HEAD` `c2a856f8` (`2.14.2`)

Entre o snapshot analisado nos relatórios de investigação (`09e94c6d`, plugin `2.14.0`) e o `HEAD` atual (`c2a856f8`, plugin `2.14.2`), entraram **18 commits** (`29` arquivos, `+1857 / -72`), alterando os seguintes fatos e contagens:

| Item / Métrica | Snapshot `09e94c6d` (`2.14.0`) | `HEAD` Verificado (`c2a856f8`, `2.14.2`) |
|---|---|---|
| **Versão publicada & tag** | `2.14.0` (`509a8d91` / `bc26712d`) | **`2.14.2`** (`2b57e820` / `94e7e322`), `plugin.json:4`, `README.md:26`, `flow.test.mjs:4096` |
| **Lote pago `2.14.0` (`E130`+`E131`)** | Ausente (`DEC-062` sem lote pago) | **Executado e integrado (`ba15bf26`, `a86e495f`, `67c0d7e4` → `docs/reports/2026-12-05-lote-2-14-0.md`, `DEC-064`, `DEC-065`):** `3/3` válidas, `US$ <omitido>` (`US$ <omitido>` média em 3 fases `--fault merge-after-review`: `<omitido>` + `<omitido>` + `<omitido>`), `E130` `18/18` paralelo (`39,9 s → 20,9 s`), `E131` `3/3` reuso (`~US$ <omitido>` e `45–50 s`), `important` `0/0/0`, `quality-restricted1` não exercitada, `code points` sem teste em `2/2` aplicáveis, `sync key ... run` errado em `4/6`, `sync` (`2/6`) e `merge` (`3/3`) sem trailer na `2.14.0`. |
| **`PT-034` & regressão `sync`/`merge`** | `sync` (`:2711`) e `merge` (`:2946`) omitiam `${TRAILER}` | **Corrigido na `2.14.2` (`94e7e322`):** `roadmap-release.js:2711` (`sync`) e `:2947` (`merge`) passam `-m "${TRAILER}"`, e `node "${RR}" key ...` foi isolado na última linha (`:2712-2713`), fixado por `flow.test.mjs:7585,7601-7621` e `make-scenario.test.mjs:1693-1702`. **Residual:** fallback hardcoded em `roadmap-release.js:1438` permanece e a `2.14.2` não teve lote pago em runtime real (`docs/releases/2026-12-05-productivity-tools-2.14.2.md:7,39,50`, `51 L`); assim `PT-034` permanece `(b) Parcialmente mitigado`. |
| **`PT-016` & `PT-040` (`E82`)** | Classificados como `(a) Ainda ativo` em `R2_SOURCE_ANALYSIS.md` | **Reclassificados para `(b) Parcialmente mitigado` no `HEAD`:** as regras em prosa já constam em `plan-author.md:35` (`PT-016`, busca por testes globais de invariantes/enumerações) e `spec-author.md:33` (`PT-040`, conferência item a item de campos da fonte no Design), fixadas por `E82 AC1`/`AC2` em `agent-contracts.test.mjs:182-190`; resta apenas enforcement determinístico opcional em `plan-tool.mjs`/`spec-tool.mjs`. |
| **Tamanho dos workflows (LF)** | `roadmap-release.js` `249.841`; `release-specplan.js` `76.328`; `coordinator.js` `94.551` | **`roadmap-release.js` `249.907` LF** (`3.091 L`, `249.968 B`, folga `5.093` LF < `255.000`); **`release-specplan.js` `76.328` LF** (`1.116` `\n`, `76.385 B`, folga `43.672` LF); **`coordinator.js` `94.551` LF** (`1.911` `\n`, `94.756 B`, folga **`449` LF** < `95.000`). |
| **Pendências em `state.md`** | `19 / 20` | **`18 / 20`** (`docs/plans/roadmap-pos-2-10-4/state.md:44-61`, após `144d2476` encerrar o item dos testes instáveis no Windows; `limits.pendingItems: 20`). Linha 58 ainda traz `E128: pôr o trailer...` e pendências de medição com `CLAUDE.md` / defeito semeado / `preflight-recheck`. |
| **`lote-gate.mjs` `BATCHES`** | Até `E128` (`:23-28`) | Já inclui **`E131`** (`tools/measure/lote-gate.mjs:28-34`: `capUsd: 21`, `perRunUsd: 7`, `reserveUsd: 10.5`, `validGoal: 3`, `invalidLimit: 2`, `phases: ['parada', 'retomada', 'retomada2']`, `fault: 'merge-after-review'`, `phaseBudgetUsd: { parada: 2, retomada: 3, retomada2: 2 }`). Ainda sem cenários para `P1`–`P3`, `CLAUDE.md` real ou `quality-restricted1`. |
| **Estabilidade de testes Windows** | Ausente / pré-`97a2d5a2` | Criado e endurecido (`97a2d5a2`, `90e27cf6`): `tools/test-support/sandbox-port-lock.mjs` (`100 L`) + `sandbox-port-lock.test.mjs` (`107 L`) + `run-record.test.mjs`. Todo teste que roda a suíte do sandbox chama `serializeSandboxSuites()` (porta `127.0.0.1:48731`). |
| **`test-integrity.md`** | Sem `omitClaudeMd` | Segue **sem `omitClaudeMd: true`** (`plugins/productivity-tools/agents/test-integrity.md:1-5`), único agente mecânico sem a chave. |
| **Contrato `prompts.test.mjs`** | Não detalhado | `prompts.test.mjs:34-40` (`E89 AC2`) fixa literalmente `BASE OF THE TARGET` e proíbe `BASELINE` em `briefing`/`buildImplPrompt`/`buildTaskReviewPrompt` — restrição direta para `PT-006` (`roadmap-release.js:550`). |
| **Linha de base `node --test` & `lint-plugin.mjs`** | Verde na `2.14.2` (`2b57e820`) | No `HEAD` `c2a856f8` (`docs: atualiza CLAUDE.md e regras`), a adição de `plugins/productivity-tools/CLAUDE.md` + symlink `AGENTS.md` introduziu **3 falhas pré-existentes** na suíte `node --test` (`3778` testes: `3768` pass, `3` fail, `7` skipped) e `1 WARN` no `lint-plugin.mjs` (`61 OK, 1 WARN, 0 FAIL`): `copy-budget.test.mjs:241` (`3500` em `CLAUDE.md:18`), `independence.test.mjs:292` (`superpowers` em `CLAUDE.md:20`) e `independence.test.mjs:368` (`T11` exige `0 WARN`, mas `lint-plugin.mjs` emite `[WARN] CLAUDE.md at plugin root`). |

---

## 2. Análise Consolidada das Métricas Empíricas e Lotes Controlados (`R1`)

### 2.1 Cobertura das 13 sessões reais, exclusão, reconciliação e TTL

Todas as métricas de produção real foram extraídas via `extract_metrics.mjs --cutoff 2026-12-05T16:42:30.967Z` com deduplicação de streaming (`message.id`/`requestId`, mantendo maior `output_tokens`), deduplicação `tool_use` por `b.id`, **0 divergências** entre `meta.model` e `o.message.model`, **0 linhas sem preço** em `tools/measure/prices.json` (`2026-11-10`) e empate até a 4ª casa decimal com `tools/measure/collect.mjs`:

| Escopo / Sessão (`sid`) | Modo | Req. (Main / Sub / Total) | Custo Main (US$) | Custo Sub (US$) | Custo Total (US$) | Cache Hit (M / S / Tot) | Pausas TTL (Qtd / US$) |
|---|---|---:|---:|---:|---:|---:|---:|
| **`<outro projeto>` (`<sessão>`)** | Workflow (`15` runs, `2.8.0`) | 499 / 4.096 / **4.595** | <omitido> | <omitido> | **<omitido>** | 98,24% / 88,33% / **91,36%** | **23** (**<omitido>**) |
| **`<outro projeto>` (`<sessão>`)** | Agent (`2.9.0`→`2.12.0`) | 906 / 5.364 / **6.270** | <omitido> | <omitido> | **<omitido>** | 98,27% / 94,62% / **95,51%** | **14** (**<omitido>**) |
| **`<outro projeto>` (8 sondas)** | Sondas curtas | 19 / 0 / **19** | <omitido> | <omitido> | **<omitido>** | 81,67% / — / **81,67%** | **0** (<omitido>) |
| **`claude-play` (`<sessão>`)** | Agent (`2.10.4`) | 68 / 494 / **562** | <omitido> | <omitido> | **<omitido>** | 97,77% / 96,49% / **96,74%** | **0** (<omitido>) |
| **`claude-play` (`<sessão>`)** | Interativa (`2.10.4`) | 14 / 0 / **14** | <omitido> | <omitido> | **<omitido>** | 94,43% / — / **94,43%** | **0** (<omitido>) |
| **`claude-play` (`<sessão>`)** *(cutoff)* | Agent (`2.10.4`→`2.14.0`) | 1.566 / 6.704 / **8.270** | <omitido> | <omitido> | **<omitido>** | 98,76% / 93,86% / **95,79%** | **48** (**<omitido>**) |
| **TOTAL GERAL (13 sessões)** | **1.589 subagentes** | **3.072 / 16.658 / 19.730** | **<omitido>** | **<omitido>** | **<omitido>** | **98,51% / 93,47% / 95,08%** | **85** (**<omitido>**) |

- **Totais globais de tempo e tokens brutos:**
  - **Wall-clock (span total):** `323.245 s` (**`89,79 h`**). **Tempo ativo na sessão principal:** **`27,30 h`** (`98.290 s` no corte `<=300 s`) a **`41,83 h`** (`150.596 s` no corte `<=900 s`, capturando esperas de subagentes longos). **Soma de subagentes:** `316.053 s` (`87,79 h`), **união wall-clock de subagentes:** `185.031 s` (`51,40 h`), **fator de paralelismo médio `1,71x`** (pico de **`11`** concorrentes em `<sessão>`, `9` em `<sessão>`, `4` em `<sessão>`).
  - **Tokens brutos acumulados:** `input = <omitido>`, `cacheWrite5m = <omitido>`, `cacheWrite1h = <omitido>`, `cacheRead = <omitido>`, `output = <omitido>`.
- **Exclusão documentada:** uma sessão de outro repositório foi excluída da contagem.
- **Reconciliação auxiliar em `<sessão>` e `cost-state` vs `prices.json`:**
  - Os **`15` arquivos `workflows/wf_*.json`** (`14` `completed`, `1` `killed` = `wf_<id>` com `20` agentes em `280,2 s`) e os **`15` `journal.jsonl`** (`963` `started`, `962` `finished`, `1` `unfinished`) conciliam **100%** com os `963` arquivos em `subagents/workflows/wf_*/` (`24.020,9 s` acumulados de workflow).
  - O `cost-state` interno é inadequado como fonte primária: em `<sessão>` subcontabilizou retomadas (`US$ <omitido>` e `162,9M` `cacheRead` contra `US$ <omitido>` e `331,6M` reais); em `<sessão>` ficou `+1,56%` acima (`US$ <omitido>` vs `US$ <omitido>`) por classificadores internos `haiku` não registrados como linhas `assistant`; em `<sessão>` e `<sessão>` esteve ausente.
- **Decomposição das `85` pausas TTL (`US$ <omitido>`):**
  - **`8` na sessão principal** (janela `1h`, gap `>3.600 s`): `3` em `<sessão>` (`US$ <omitido>`), `3` em `<sessão>` (`US$ <omitido>`), `2` em `<sessão>` (`US$ <omitido>`) = **`US$ <omitido>`**.
  - **`77` em subagentes** (janela `5m`): `20` em `<sessão>` (`US$ <omitido>`), `11` em `<sessão>` (`US$ <omitido>`), `46` em `<sessão>` (`US$ <omitido>`) = **`US$ <omitido>`**, sendo **`72` com gap `<= 3.600 s` (`US$ <omitido>`)** e `5` com gap `> 3.600 s` (`US$ <omitido>`).
  - **Contra-prova crítica de TTL `1h`:** nos 4 papéis longos (`implementer`, `spec-author`, `plan-author`, `final-reviewer`) em `<sessão> + <sessão>`, as gravações totais `cacheWrite5m` somaram **`US$ <omitido>`** (`US$ <omitido>` fora de pausas TTL vs. apenas `US$ <omitido>` em pausas TTL). Como `cacheWrite1h` custa **`2,0x` vs. `1,25x`** (`+60%` de prêmio em `prices.json`), aplicar `cacheTtl: "1h"` incondicionalmente geraria **`~US$ <omitido>` líquidos extras**, piorando o custo total.

### 2.2 Breakdown por modelo, `agentType`, papel normalizado e ferramentas/retrabalho

| Modelo (`prices.json`) | Req. Totais (13 sessões) | Custo Total (US$) | % do Gasto Global | Observação Chave |
|---|---:|---:|---:|---|
| **`opus`** | 8.007 | **<omitido>** | **51,3%** | Dominante em revisores, sessão principal, `spec/plan-author` e `decision-delegate`. |
| **`sonnet`** | 9.871 | **<omitido>** | **45,1%** | Dominante em `implementer`, `workflow-subagent` (`2.8.0`) e `workflow-step`. |
| **`fable`** | 190 | **<omitido>** | **3,4%** | Uso pontual em `<sessão>`, `<sessão>` e `<sessão>`. |
| **`haiku`** | 1.662 | **<omitido>** | **0,2%** | `1.565` reqs em `<sessão>` (`34,1%` das reqs) por apenas `US$ <omitido>` (`1,2%`), com `60,10%` de *cache hit* pelos `716` `script-runner`. |

- **Modo Workflow (`<sessão>`, `2.8.0`, `981` subagentes = `US$ <omitido>`):**
  - **`workflow-subagent` (`178` ag., `1.132` reqs):** **`US$ <omitido>` (`32,3%`)** com contexto inicial médio de **`48.282` tokens** (na `2.8.0`, carregava `CLAUDE.md` completo do repositório consumidor). Só `review-log` (`36` ag., `US$ <omitido>`), `report` (`14`, `US$ <omitido>`), `preflight` (`30`, `US$ <omitido>`), `progress` (`14`, `US$ <omitido>`) e `setup` (`15`, `US$ <omitido>`) custaram **`US$ <omitido>`** — quase o dobro de todos os `implementer` internos (`US$ <omitido>`).
  - **`script-runner` (`716` ag., `1.431` reqs, `7.037,4 s`):** apenas **`US$ <omitido>` (`1,5%`)**, porém **`698` deles** (`discovery-slice` `195`, `spec-load` `217`, `plan-load` `212`, `status-record` `74`) consumiram **`6.833,9 s` (`1h 54m`)** acumulados para `US$ <omitido>` de tokens.
  - **Demais papéis em `<sessão>`:** `final-reviewer` (`9` = `US$ <omitido>`), `Plan` direto (`5` = `US$ <omitido>`), `implementer` (`28` = `US$ <omitido>`), `task-reviewer` (`36` = `US$ <omitido>`), `test-integrity` (`4` = `US$ <omitido>`, porém **`15.254` tokens iniciais** por ainda carregar `CLAUDE.md`). Retrabalho explícito: `13` `-retry<n>`, `61` cargas múltiplas `(spec|plan)-load[2-9]`, `12` `-fix<n>` (`US$ <omitido>`) e `8` revisões em rodada `>1` (`US$ <omitido>`).
- **Modo Agent (`<sessão>` + `<sessão>` + `<sessão>`):**
  - `<sessão>` (`266` ag. = `US$ <omitido>`): `implementer` (`108` = `US$ <omitido>`), `general-purpose` (`38` = `US$ <omitido>`, 1ª req `46.229`), `task-reviewer` (`89` = `US$ <omitido>`, `63` com achados), `final-reviewer` (`9` = `US$ <omitido>`), `plan-author` (`7` = `US$ <omitido>`), `spec-author` (`13` = `US$ <omitido>`).
  - `<sessão>` + `<sessão>` (`342` ag. = `US$ <omitido>`): `general-purpose` (`77` = **`US$ <omitido>`**), `final-reviewer` (`31` = `US$ <omitido>`), `implementer` (`81` = `US$ <omitido>`), `spec-author` (`25` = `US$ <omitido>`), `task-reviewer` (`62` = `US$ <omitido>`), `plan-author` (`27` = `US$ <omitido>`), `decision-delegate` (`39` = `US$ <omitido>`, 1ª req **`6.423`**).
  - Nota crítica de adoção prática: após `<sessão>`, houve **`0` invocações `Workflow`** em `<sessão>`, `<sessão>` e `<sessão>` (tudo rodou em modo `Agent`), com `general-purpose` somando **`US$ <omitido>`** (`<sessão> + <sessão> + <sessão>`) por carregar `42k–46k` tokens iniciais contra `~6,4k–20k` dos agentes dedicados.
- **Ferramentas, erros `Bash` e chamadas aninhadas:**
  - `Bash` representa `60%–71%` das chamadas em subagentes (`4.091` em `<sessão>`, `5.563` em `<sessão>`, `6.085` em `<sessão>`, `428` em `<sessão>`), somando **`627` erros `Bash` e `44` timeouts em subagentes** (`138`/`5` em `<sessão>`, `198`/`33` em `<sessão>`, `281`/`6` em `<sessão>`, `10`/`0` em `<sessão>`).
  - Ocorreram **`6` chamadas aninhadas dentro de subagentes** (`5` em `<sessão>`: `1×` `Skill(roadmap-tracker)`, `4×` `Agent(general-purpose)`; `1` em `<sessão>`: `Skill(workflow-authoring)`).

### 2.3 Consolidação dos lotes controlados (`tools/measure/`) e relatórios históricos

| Lote / Fonte no Repositório | Escopo & `n` | Custo Médio (US$) | Duração Média | Principais Evidências e Limites |
|---|---|---:|---:|---|
| **Base `2.10.4` (`E104`)** | Sandbox `parada-retomada`, `n=3` | **<omitido>** *(limpas: <omitido>)* | `963,6 s` (`379,5 + 584,1`) | `50–51` `haiku` / `12–17` `sonnet` / `5–7` `opus`; exec. 1 teve `spec-load2/3` + 1 fix (`<omitido>`). |
| **`2.12.0` (`E121`)** | Sandbox `parada-retomada`, `n=2` | **<omitido>** (`+1,2%`) | `1.051,2 s` (`398,9 + 652,3`) | `release-specplan` validado sem ganho de custo; retomada `+68 s` (*Trusted capture* `2.11.0`). |
| **`2.13.0` (`E128`)** | Sandbox `parada-retomada`, `n=3` | **<omitido>** (`-15,4%`) | `951,8 s` (`353,7 + 598,1`) | Meta `-20% a -30%` **não atingida**. `omitClaudeMd: true` poupou `US$ <omitido>` (1ª req `18k–22k → 6k–9,6k` sem `CLAUDE.md`); corte `script-runner` (`42→26`) poupou só **`US$ <omitido>`**; sessão principal parada em **`US$ <omitido>`** (`mainBytes` `+11%`). **`2/3` sem teste para `code points`**; regressão de trailer no `sync`. |
| **`2.14.0` (`E130`+`E131`)** (`docs/reports/2026-12-05-lote-2-14-0.md`) | Sandbox `parada-retomada` + `--fault merge-after-review` (3 fases), `n=3` | **<omitido>** total (`<omitido>` / `21` cap); fases: `<omitido> + <omitido> + <omitido>` | `1.251 s` (`342,5 + 542,6 + 366,1`) | Não comparável no total com `2.13.0` (3 sessões + falha injetada). Até `pre-merge`: custo `-1,4%` vs `2.13.0` e duração **`-73,7 s` (`-14,9%`)**. **`E130`:** `18/18` paralelos (`39,9 s → 20,9 s`); **`quality-restricted1` não rodou**. **`E131`:** `3/3` reuso (`~US$ <omitido>` e `45–50 s` estimados/retomada). **`important` `0/0/0`**; `code points` sem teste em **`2/2`**; `sync key ... run` errado em **`4/6`**; `sync` (`2/6`) e `merge` (`3/3`) sem trailer (corrigido na `2.14.2`, não medida). |
| **Sonda `E105`** | `8` sessões `haiku` (`US$ <omitido>`) | — | — | `git commit` entre agentes derruba leitura de cache de **`100%` para `83,8%`** quando `includeGitInstructions` está ativo (`+~710` tokens base). |
| **Sonda `E41 AC2b` & Workflows** | `16` sessões `haiku` (`US$ <omitido>`) | — | — | Limite `524.288 B/arquivo`, 1 nível de sub-workflow, sem `fs`/`import`, `runToken` invalida cache desde o 1º agente, filhos vazam no catálogo global. |
| **G1 Windows vs Linux (`E100`)** | Medição de `2026-12-03` | — | Win `1.554–1.792 s` vs Linux `51–139 s` | Windows (~50 proc/s, Defender) foi aliviado para `334–364 s` após remover `agy`, mas segue `3×–6×` mais lento que Linux `E100` (`51–139 s`). |
| **`pos-2.7.0`, `claude-metrics`, `PT-041`** | Históricos e reprodução `E89` | `US$ <omitido>` (30d `claude-metrics`) | — | `pos-2.7.0`: **`48,4%`** commits cerimônia, **`73,4%`** linhas `spec/plan`; `claude-metrics`: `fanout_workflow` (`US$ <omitido>`), `sessoes_longas` (`US$ <omitido>`), `subagent_acima_tier` (`US$ <omitido>`); `PT-041`: corte Git Bash em `8.187` chars (não reproduzido até `CMD_CAP = 6.000`). |

---

## 3. Deriva de Versões (`2.8.0` → `2.14.2`), Vigência no `HEAD` e Limitações de Formato (`R1`)

### 3.1 Linha do tempo `2.8.0` → `2.14.2` e folgas de tamanho no `HEAD` (`c2a856f8`)

O snapshot de runtime real coletado em `<sessão>` (`release-workflow-wf_<id>.js`, `278.631 B` LF, `sha256: ce42df09...`) é idêntico byte a byte ao blob `1014d062` (`2.8.0`). Entre a `2.8.0` e o `HEAD` `2.14.2` (`c2a856f8`), a evolução foi:

| Versão | Commit / Tag | `roadmap-release.js` (LF) | `release-specplan.js` (LF) | `coordinator.js` (LF) | Marcos e Evidência de Medição Paga |
|---|---|---:|---:|---:|---|
| **2.8.0** | `0bcc8021` (`1014d062`) | 278.566 | — | 88.569 | Base real de `<sessão>` (monólito a `97,9%` da trava `284.500`). |
| **2.9.0** | `8edbac12` | 280.534 | — | 89.761 | **Sem lote pago (`DEC-039`).** `E71–E83`, `E100` (Docker Linux), `commit-step.mjs`, `pre-merge.mjs`. |
| **2.10.0–2.10.4** | `b94f0267` → `e08340c8` | 286.173 → 286.255 | — | 90.087 | **Medida `2.10.4` (`E104`: `US$ <omitido>`).** `E86–E102` (`frozenTaskDiffs`, `testFirst: exempt`, `rebindCommitted`). |
| **2.11.0** | `82c1935a` | 286.255 | — | 90.087 | **Sem lote pago.** Remoção do `agy` (`-10.125 L`), `E103` (`preflight`), `E107–E118`. |
| **2.12.0** | `4dd5e51a` | 246.928 | 76.328 | 90.087 | **Medida (`E121`: `US$ <omitido>`, `+1,2%`).** `E119` extraiu `release-specplan.js`; `E120` mudou retomada. |
| **2.13.0** | `cff3d716` | 254.408 | 76.328 | **94.551** | **Medida (`E128`: `US$ <omitido>`, `-15,4%`).** `E122–E129` (`omitClaudeMd`, carga única, `discover --compact`, `coordinator` `E127`). Regressão no `sync` trailer. |
| **2.14.0** | `509a8d91` (`bc26712d`) | 249.841 | 76.328 | **94.551** | **Publicada sem lote pago (`DEC-062`); medida depois (`E130`+`E131`, `US$ <omitido>` em 3 fases).** |
| **2.14.2 (`HEAD`)** | `94e7e322` / `2b57e820` (`c2a856f8`) | **249.907** *(folga `5.093` < `255.000`)* | **76.328** *(folga `43.672` < `120.000`)* | **94.551** *(folga **`449`** < `95.000`)* | **Sem lote pago (`DEC-066`).** Corrige trailer em `sync`/`merge` e isola `key` em linha própria no `sync`. |

### 3.2 Matriz completa de vigência dos `45` defeitos `PT-001`..`PT-045` no `HEAD` (`2.14.2`)

Classificação estrita verificada no `HEAD` `c2a856f8`: **`20` corrigidos (`44,4%`)**, **`16` parcialmente mitigados (`35,6%`)**, **`9` ainda ativos (`20,0%`)**.

> **Atualizações explícitas frente a `R2_SOURCE_ANALYSIS.md` (`09e94c6d`):**
> - **`PT-034`:** `2.14.2` (`94e7e322`) corrigiu a regressão de `sync` (`roadmap-release.js:2711`) e `merge` (`:2947`) passando `-m "${TRAILER}"` e isolando `key` (`:2712-2713`), fixado por `flow.test.mjs:7585,7601-7621`. Permanece `(b) Parcialmente mitigado` porque `roadmap-release.js:1438` mantém fallback hardcoded e a `2.14.2` não possui lote pago em runtime real.
> - **`PT-016` e `PT-040`:** reclassificados de `(a)` para **`(b) Parcialmente mitigado`**, pois `plan-author.md:35` (`PT-016`) e `spec-author.md:33` (`PT-040`) já contêm as regras em prosa via `E82` (fixadas em `agent-contracts.test.mjs:182-190`), faltando apenas enforcement determinístico em `plan-tool.mjs`/`spec-tool.mjs`.

| ID | Status `2.14.2` | Evidência verificada no `HEAD` (`c2a856f8`) |
|---|---|---|
| `PT-001` | **(c) Corrigido** | `release-specplan.js:597,1026,1093` (`frozenTaskDiffs` + `stopFrozen`). |
| `PT-002` | **(b) Parcial** | `plan-tool.mjs:446` + `plan-author.md:50` liberam `testFirst: { exempt }`; `testFirst: true` ainda só detecta ausência de falha prévia pós-implementação (`roadmap-release.js:762-772,2654`). |
| `PT-003` | **(c) Corrigido** | `plan-tool.mjs:442,446` bloqueia `external + testFirst` e isenta medições/verificações. |
| `PT-004` | **(a) Ativo** | `zeroTestGates` (`roadmap-release.js:443,1926-1927`) e `preflight.mjs` seguem sem detectar projeto sem `tests/`. |
| `PT-005` | **(b) Parcial** | `CAPTURE:` tem `--cwd` em `task-fix` (`roadmap-release.js:2681`) e `coordinator.js:1534`; comandos shell fora de `CAPTURE:` dependem de prosa. |
| `PT-006` | **(a) Ativo** | `roadmap-release.js:550` mantém `GATES AT THE BASE OF THE TARGET` e `:1925` mantém `baseline of ${TARGET}` (`prompts.test.mjs:34-40` fixa literalmente!). |
| `PT-007` | **(a) Ativo** | `MAXFIX` (`roadmap-release.js:1434,2124,2840`) sem checagem anti-regressão sobre achados já fechados entre rodadas. |
| `PT-008` | **(b) Parcial** | `preflight.mjs:400-463` persiste `--declare-permissions` por 7 dias no mesmo repo/plataforma/config, expirando ou quebrando após mudança. |
| `PT-009` | **(c) Corrigido** | `roadmap.mjs:1526-1560` (`drop-pending` / `supersede`). |
| `PT-010` | **(b) Parcial** | `roadmap.mjs:1408` deduplica apenas texto exato em `add-pending`; `roadmap-release.js:2231-2234` ainda pode emitir múltiplas linhas correlatas. |
| `PT-011` | **(a) Ativo** | `roadmap-release.js:3074` mantém literal `are only for the owner to decide` quando `disc.mergePush` não existe. |
| `PT-012` | **(a) Ativo** | Ausência de CLI de status ao vivo sobre `journal.jsonl`/`progress.json`/`run.json` em `plugins/productivity-tools/scripts/`. |
| `PT-013` | **(c) Corrigido** | `plan-tool.mjs:670-687` excluiu `covers` do digest de `leanEmit`; `roadmap-release.js:799,2460` (`rebindCommitted`). |
| `PT-014` | **(b) Parcial** | `rebindCommitted` (`roadmap-release.js:799,2460`) preserva commitadas, mas `dropStaleBound` mantém resíduo pós-troca de fingerprint. |
| `PT-015` | **(b) Parcial** | `verify-run group` (`:2027-2032`) e retry de `lost` em `docs` (`:2233,2484`); falha em `executing` ainda vira apenas `concern`. |
| `PT-016` | **(b) Parcial** | Regra em prosa existe em `plan-author.md:35` (`E82 AC1`, `agent-contracts.test.mjs:182-185`); falta checagem determinística em `plan-tool.mjs`. |
| `PT-017` | **(b) Parcial** | `roadmap-release.js:2633` coleta `concerns` `name:`, sem propagação/agrupamento sistemático antes de `BLOCKED`. |
| `PT-018` | **(b) Parcial** | `task-reviewer.md:31` e `plan-author.md:52` conferem *ruling a ruling* externo; falta sonda barata pré-cota automatizada. |
| `PT-019` | **(c) Corrigido** | `roadmap-release.js:2493,2504,2581` (`ranFailedMark`). |
| `PT-020` | **(c) Corrigido** | `roadmap-release.js:2568,2636-2641` (`not-applicable`). |
| `PT-021` | **(b) Parcial** | `roadmap-release.js:2233,2484` reaproveita `lost` no `docs`; parada antes do merge deixa decisões falhas sem gravar no tracker. |
| `PT-022` | **(c) Corrigido** | `plan-tool.mjs:446` + `plan-author.md:50` (`testFirst: { exempt }`). |
| `PT-023` | **(c) Corrigido** | `preflight.mjs` (`discover --compact`) + `readSlices` (`:1585`). |
| `PT-024` | **(c) Corrigido** | `roadmap.mjs:1395-1401` (`pending-empty`). |
| `PT-025` | **(c) Corrigido** | `plan-author.md:51` + `roadmap-release.js:2655` (`measurement with zero lines`). |
| `PT-026` | **(b) Parcial** | `roadmap-release.js:2756` usa `decide: !/DEC-\d/.test(noteE)` (regex ingênua sujeita a falsos positivos/negativos). |
| `PT-027` | **(b) Parcial** | `roadmap-release.js:2088-2098` registra `op('docs', ...)`, mas `verify-run.mjs` não verifica existência de `reviews.md` no disco. |
| `PT-028` | **(c) Corrigido** | `roadmap.mjs:96-118` (`namesOption`). |
| `PT-029` | **(c) Corrigido** | `roadmap-release.js:2681` (`capOf`) e `coordinator.js:1534` (`checkCapture`). |
| `PT-030` | **(a) Ativo** | `roadmap-release.js:1925` (`preflight:red-baseline`) omite `failedNames` e path do log capturado. |
| `PT-031` | **(c) Corrigido** | `capture.mjs:448-484` (`.bat`/`.cmd` sem `exit 9009`). |
| `PT-032` | **(a) Ativo** | `CHECKERS` (`roadmap-release.js:1988,2039,2274,3074`) permanece `{}` em paradas antecipadas (`preflight`/`spec`). |
| `PT-033` | **(c) Corrigido** | `roadmap.mjs:1144-1153` (`block-open` atualiza `inflight`). |
| `PT-034` | **(b) Parcial** | `sync` (`:2711`) e `merge` (`:2947`) corrigidos na `2.14.2` (`94e7e322`); persistem fallback hardcoded (`:1438`) e ausência de lote pago da `2.14.2` (`2.14.2` release notes `:7,39,50`). |
| `PT-035` | **(c) Corrigido** | `run-record.mjs baseline` (`E129`/`E131`). |
| `PT-036` | **(c) Corrigido** | `roadmap-release.js:1429-1430` (recusa `notes` array). |
| `PT-037` | **(b) Parcial** | `roadmap-release.js:2074-2075` + `release-specplan.js:862,959-960` preservam `executor:`, mas notas do dono sem esse prefixo reabrem spec+plan. |
| `PT-038` | **(a) Ativo** | `lib/external-auth.mjs:4-9` aceita apenas string ou `{ item, mark }`, sem payload estruturado `{ item, scope, reason }`. |
| `PT-039` | **(a) Ativo** | `verify-run` (`roadmap-release.js:3036`) ainda é pulado em `plan-only` e falhas antes de `setup`/durante `spec` não registram tracker. |
| `PT-040` | **(b) Parcial** | Regra em prosa já consta em `spec-author.md:33` (`E82 AC2`, `agent-contracts.test.mjs:187-190`); falta conferência estruturada em `spec-tool.mjs`. |
| `PT-041` | **(b) Parcial** | `readSlices` (`:1585`) + `CMD_CAP = 6000` (`roadmap-release.js:1052,1624,2013-2017,2497,2853,3038`; `coordinator.js:1178`) ainda cortam comandos grandes. |
| `PT-042` | **(c) Corrigido** | `roadmap-release.js:2866-2872` (`branchGates` antes de `persistReviews`). |
| `PT-043` | **(c) Corrigido** | `implementer.md:33` (Write/Edit em vez de heredoc). |
| `PT-044` | **(c) Corrigido** | `plan-tool.mjs:693` (`reviewTier: r.gate ? r.reviewTier : null`). |
| `PT-045` | **(c) Corrigido** | `coordinator.js:1516-1517` (`git -C` e `.pt-review/`). |

### 3.3 Matriz dos `8` gargalos `R1`–`R8` e desvios recentes (`2.13.0` / `2.14.0` / `2.14.2`)

| ID | Gargalo | Status `HEAD` (`2.14.2`) | Situação exata verificada no código (`c2a856f8`) |
|---|---|---|---|
| **R1** | Monólito & tamanho | **(b) Parcial** | `roadmap-release.js` (`249.907 / 255.000` LF) ganhou folga via `release-specplan.js` (`76.328 / 120.000` LF), mas `coordinator.js` está em **`94.551 / 95.000` LF (`449` LF de folga)** e `embed.mjs` duplica **`2.796` linhas**. |
| **R2** | Spawns mecânicos `sonnet`/`haiku` | **(b) Parcial** | `commit-step.mjs` + `omitClaudeMd` + `E125` cortaram `script-runner`, mas **`17` passos `workflow-step` (`sonnet`)** ainda custam **`US$ <omitido>` (`11,9%` em `E128`)** + `review-log` `US$ <omitido>`. |
| **R3** | Portão `G1` sem escopo em ondas | **(a) Ativo** | `coordinator.js:1613,1818` e `roadmap-release.js:2817,2923` mantêm suítes completas sem estratificação `waveTest` vs. `finalGate`. |
| **R4** | Fronteira modo `Agent` e `state.md` | **(a) Ativo** | `pre-merge.mjs` (`355 L`) depende de disciplina em prosa no `operator.md`; `docs/plans/roadmap-pos-2-10-4/state.md:44-61` registra **`18/20` pendências** (perto do teto `20`). |
| **R5** | Revisões seriais (`R5a`) e override `opus` (`R5b`) | **(b) Parcial (`R5b` ativo)** | `R5a` entrou via `E73` e `E130` (`spec1`+`quality1`); **`R5b` está anulado** por `roadmap-release.js:529` (`return 'opus'`), `progress-state.mjs:158` (`reviewTier: 'opus'`) e `coordinator.js:1785,1838,1873`. |
| **R6** | Paralelismo intra-entrega e fila de merge | **(b) Parcial** | `roadmap-release.js:2586` (`for (const t of plan.tasks)`) segue **100% serial**, e `resync` repete `branchGates('re')` completo (`:2923`). |
| **R7** | Paridade `coordinator` vs. `roadmap-release` | **(b) Parcial** | `agy` morreu na `2.11.0`, mas `coordinator.js` ainda não compartilha `test-integrity`, `run-record` nem agentes `omitClaudeMd: true` (`workflow-step`/`workflow-reviewer`). |
| **R8** | Verbosidade `spec/plan` & telemetria | **(b) Parcial** | `transcript-reader.mjs` e `tools/measure/` avançaram, porém `spec-author`/`plan-author` seguem em **`US$ <omitido>`/run (`opus`)** e `ROLE_RULES` do `session-metrics.mjs:208-238` ainda precisa das correções do `extract_metrics.mjs`. |

**Desvios recentes consolidados (`2.13.0` / `2.14.0` / `2.14.2`):**
1. **Concorrência `E130` sem lock na mesma worktree (`wt`):** `roadmap-release.js:2661` dispara `spec1` e `quality1` em paralelo no mesmo `wt` (no lote `2.14.0`, não colidiram porque rodaram `node --test` por arquivo, mas re-execuções amplas com estado compartilhado seguem expostas).
2. **`quality-restricted1` não exercitada no runtime real:** no lote `2.14.0`, nenhuma revisão retornou `important`/`critical`, mantendo `quality-restricted1` e os fluxos de retomada com chamada paralela validados apenas no executor simulado.
3. **Lacuna persistente de cobertura (`code points`):** `2/3` execuções na `2.13.0` e **`2/2` aplicáveis na `2.14.0`** deixaram a regra da spec sem teste passando por todas as revisões.
4. **`test-integrity.md` fora do `omitClaudeMd: true`:** `plugins/productivity-tools/agents/test-integrity.md:1-5` permanece como o único agente puramente mecânico que ainda carrega `CLAUDE.md` completo.
5. **`2.14.2` sem execução real:** a correção do `sync key` (`:2712-2713`) e do `TRAILER` (`:2711,2947`) foi verificada apenas por testes unitários e simulador.

### 3.4 Diagnóstico estrutural e limitações de formato do `productivity-tools`

1. **Sandbox `Workflow(...)` como máquina de IO indireto:** limitada a `512 KiB` em disco, sem `fs`, `child_process` ou `import`, obrigando o fatiamento XOR-base64 `SLICE_BYTES = 3072` (`readSlices` em `roadmap-release.js:1585`), `CMD_CAP = 6000`, `script-runner` e `17` `workflow-step` (`sonnet`).
2. **Acoplamento do `embed.mjs` (`2.796` linhas / `131.565` chars em `5` alvos):** `check-roadmap.mjs` (`383 L` / `28,8%`), `roadmap-release.js` (`485 L` / `15,7%`), `coordinator.js` (`1.070 L` / `56,0%`), `workflow-copy.js` (`343 L` / `97,7%`) e `release-specplan.js` (`515 L` / `46,1%`). `plan-digest.mjs` (`289 L`) está duplicado **4 vezes**.
3. **Superfície de prosa e catálogo global:** `roadmap-release` injeta **`99,3 KB`** (`SKILL.md` `29,2 KB` + `operator.md` `50,1 KB` + `config.md` `20,1 KB`) na sessão principal `opus` (**`US$ <omitido>`/run** estável de `2.10.4` a `2.13.0`, contexto médio `222k–284k` e máximo `521k` nas sessões longas); o catálogo global soma **`5.828` chars** (`4.678` das 10 skills + `1.150` dos 3 workflows, expondo os workflows internos `release-specplan` e `coordinator-workflow`).
4. **Roteamento anulado:** `lib/routing.mjs:43` é sobrescrito por `roadmap-release.js:529`, `progress-state.mjs:158` e `coordinator.js:1785,1838,1873`.
5. **Polling `capture.mjs`:** `capture.mjs:695` (`Atomics.wait` `250 ms`), `:814-826`, `:1016-1018` (`platform !== 'win32'`) mantém polling síncrono e ignora `--wait-max` fora de `--bash` no Windows.
6. **Dualidade `Workflow` vs. modo `Agent`:** todas as sessões reais após `<sessão>` correram em modo `Agent` (`0` chamadas `Workflow` em `<sessão>`, `<sessão>` e `<sessão>`), duplicando o custo de manutenção e expondo a sessão real a `48,4%` de commits de cerimônia (`pos-2.7.0`) e `US$ <omitido>` em `general-purpose`.

---

## 4. Plano Técnico Detalhado de Implementação e Verificação (`P0` a `P3`) (`R2`)

### 4.1 Prioridade `P0` — Regressões, Integridade e Desbloqueios Imediatos

#### `P0.1` — `test-integrity.md` (`omitClaudeMd: true`) e fechamento residual do `TRAILER` (`PT-034`)

1. **Problema / Gargalo medido e status no `HEAD` (`2.14.2`):**
   - A regressão principal da `2.13.0`/`2.14.0` no `sync` (`roadmap-release.js:2711`) e `merge` (`:2947`) sem `${TRAILER}`, além do vazamento da palavra `run` no comando `key` em `4/6` chamadas da `2.14.0`, **já foi corrigida em prompt pela `2.14.2` (`94e7e322`)** e fixada em `flow.test.mjs:7585,7601-7621` e `make-scenario.test.mjs:1693-1702`.
   - **Pendências remanescentes no `HEAD`:** (a) `plugins/productivity-tools/agents/test-integrity.md:1-5` continua **sem `omitClaudeMd: true`** (único agente mecânico carregando `CLAUDE.md` completo — `15.254` tokens iniciais em `<sessão>`); (b) `roadmap-release.js:1438` ainda usa fallback hardcoded `'Co-Authored-By: Claude <noreply@anthropic.com>'` quando `A.trailer` não chega; (c) a `2.14.2` não possui validação em runtime real (`2.14.2` release notes `:7,39,50`).
2. **Escopo técnico detalhado:**
   - Adicionar `omitClaudeMd: true` no frontmatter YAML de `plugins/productivity-tools/agents/test-integrity.md` e validar a política em `agent-contracts.test.mjs` (estendendo ou espelhando o padrão de `omitClaudeMd` de `:309`).
   - Em `roadmap-release.js:1437-1438` e `preflight.mjs:806-813`, diferenciar `attribution.commit` ausente vs. explicitamente desativado (`""`) para que o fallback não reponha trailer indesejado quando o projeto/usuário desabilitar `attribution.commit` (ou quando `preflight` sinalizar ausência explícita via campo estruturado).
   - Agendar validação da `2.14.2` (incluindo `sync` trailer, `merge` trailer e `sync key`) dentro do próximo lote pago autorizado (`P3.1`).
3. **Arquivos-alvo impactados (verificados no `HEAD`):**
   - `plugins/productivity-tools/agents/test-integrity.md:1-5` (frontmatter)
   - `plugins/productivity-tools/scripts/agent-contracts.test.mjs:22-25,265,309` (asserção de `omitClaudeMd: true` para `test-integrity.md`)
   - `plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js:1437-1438,2711-2713,2947`
   - `plugins/productivity-tools/skills/roadmap-release/scripts/preflight.mjs:806-813` + `preflight.test.mjs`
   - `plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs:7585,7601-7621`
   - `plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs:443-449`
   - `tools/measure/arms/*-atual.md` (atualizar em paridade byte a byte apenas se algum prompt em `roadmap-release.js` mudar).
4. **Dependências e pré-requisitos:** nenhuma dependência anterior; pré-requisito para a bateria real `P3.1` testar `2.14.2+` sem ruído de `CLAUDE.md` em `test-integrity`.
5. **Riscos, contratos fixados por testes e mitigações:**
   - *Risco:* `prompts.test.mjs:443-449` e `agent-contracts.test.mjs:22-25,265-274` validam frontmatter (`name`, `tools`, ausência de `model`/`effort`) e regra `STDIN_RULE` de `test-integrity.md`; `lint-plugin.mjs` exige `omitClaudeMd` dentro das 15 chaves permitidas.
   - *Mitigação:* inserir apenas `omitClaudeMd: true` no frontmatter de `test-integrity.md` sem alterar `tools`, `NO_ASK` ou `STDIN_RULE`; manter `preflight` retrocompatível se `attribution` não estiver definido.
6. **Impacto quantificado:**
   - **(i) Fração medida:** em `<sessão>`, `test-integrity` teve `15.254` tokens na 1ª requisição (`US$ <omitido>` em `4` chamadas no sandbox; bloco `sync`+`test-integrity` = `US$ <omitido>` em `E128`).
   - **(ii) Estimativa analítica:** corte de `~8k–12k` tokens na 1ª requisição do `test-integrity` em repositórios com `CLAUDE.md` extenso (~`US$ <omitido>`/execução e `~1–2 s` a menos por invocação) e eliminação definitiva da deriva de `TRAILER`.
7. **Passos objetivos de verificação e critérios de aceite:**
   - `node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools` → `0 FAIL` (observando o `1 WARN` pré-existente de `plugins/productivity-tools/CLAUDE.md` no `HEAD` `c2a856f8`).
   - `node --test plugins/productivity-tools/scripts/agent-contracts.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs` → `0` falhas.
   - Validação paga em runtime real (somente com autorização explícita do dono em `tools/measure/` sob `P3.1`) confirmando `Co-Authored-By` conforme `attribution.commit` e 1ª req de `test-integrity` `<= 6k` tokens.

#### `P0.2` — Isolamento de checagens em `E130` (`spec1`+`quality1`) e diagnósticos `red-baseline` / `CHECKERS` (`PT-030`, `PT-032`, `PT-006`, `PT-004`)

1. **Problema / Gargalo medido e status no `HEAD` (`2.14.2`):**
   - `E130` (`roadmap-release.js:2661`) lança `spec1` e `quality1` em paralelo no mesmo worktree `wt` sem locks; se ambos executarem comandos que tocam estado/portas compartilhadas no mesmo `wt`, há risco de corrida (`docs/releases/2026-12-05-productivity-tools-2.14.0.md:69`).
   - **`PT-030` (ativo):** `roadmap-release.js:1925` (`op('preflight:red-baseline', ...)`) omite `failedNames` e path do log capturado (que gerou queima de `285.609` tokens / `11` agentes e `4,5 min` no `claude-metrics`).
   - **`PT-032` (ativo):** `CHECKERS` (`roadmap-release.js:1988,2039,2274,3074`) fica `{}` quando a execução para no `preflight` ou `spec` antes de `docs`.
   - **`PT-004` (ativo):** `zeroTestGates` (`roadmap-release.js:443,1926-1927`) não detecta ausência de pasta/arquivos de teste (`tests/`).
   - **`PT-006` (ativo):** `roadmap-release.js:550` rotula o alvo como `GATES AT THE BASE OF THE TARGET (...)` e `:1925` usa `baseline of ${TARGET}` — porém `prompts.test.mjs:34-40` (`E89 AC2`) fixa literalmente a string `BASE OF THE TARGET` e proíbe `BASELINE`.
2. **Escopo técnico detalhado:**
   - **Isolamento `E130` (`:2661`):** restringir a lente `spec` em `buildTaskReviewPrompt`/`task-reviewer.md` a inspeção estática de diff/spec/testes (proibindo re-execução de suítes com efeito/porta no `wt` quando `spec` e `quality` correm em paralelo), concentrando eventuais re-execuções de verificação na lente `quality` (ou serializando por lock de tarefa quando `locks.length > 0`).
   - **`PT-030` (`:1925`):** incluir `failedNames` por gate vermelho e path do arquivo de log da captura (`pre.baseline.gates`) na mensagem do `op('preflight:red-baseline', ...)`.
   - **`PT-032` (`:1988,2039,2274,3074`):** capturar `result.checker` já na primeira chamada `brief --json` válida (em `setup`/`preflight`/`recordStatus`) para popular `CHECKERS[E]` antes mesmo da etapa `docs`.
   - **`PT-004` (`:443,1926` + `preflight.mjs`):** verificar no `preflight.mjs` se algum gate `kind: 'tests'` aponta para repositório sem diretórios/arquivos de teste reconhecidos, emitindo diagnóstico claro no `zeroTestGates`.
   - **`PT-006` (`:550,1925`):** ajustar a clareza do texto para distinguir explicitamente `<target-branch>` vs. worktree da tarefa **em coordenação explícita com o dono**, pois exige atualizar o contrato fixado de `prompts.test.mjs:34-40` (`E89 AC2`) e `tools/measure/arms/*-atual.md` (mantendo a proibição do termo ambíguo `BASELINE`, adotando formulação explícita como `BASE BRANCH (${TARGET}) GATES` apenas se a decisão aprovar atualização do teste `E89 AC2`).
3. **Arquivos-alvo impactados (verificados no `HEAD`):**
   - `plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js:443,550,1925-1927,1988,2039,2274,2661,3074`
   - `plugins/productivity-tools/agents/task-reviewer.md` (regra de leitura/não-execução concorrente na lente `spec` quando em paralelo)
   - `plugins/productivity-tools/skills/roadmap-release/scripts/preflight.mjs`
   - `plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs:34-40` (somente mediante atualização intencional do contrato `E89 AC2` para `PT-006`) e `flow.test.mjs`
   - `tools/measure/arms/*-atual.md` (paridade byte a byte com prompts alterados em `roadmap-release.js`!).
4. **Dependências e pré-requisitos:** cabe na folga atual de `roadmap-release.js` (`5.093` LF), mas qualquer edição extensa de prompt deve vigiar `size.test.mjs` (`255.000` LF) e `arms/*-atual.md`.
5. **Riscos, contratos fixados por testes e mitigações:**
   - *Risco crítico 1:* alterar `:550` (`BASE OF THE TARGET`) quebra imediatamente `prompts.test.mjs:34-40` (`E89 AC2`) e invalida comparações em `tools/measure/checkpoint.mjs` (`braço defasado`) se `arms/*-atual.md` não for atualizado junto.
   - *Risco crítico 2:* restringir demais `spec1` não pode impedir a lente `spec` de apontar testes faltantes (`code points`).
   - *Mitigação:* manter `spec` lendo arquivos de teste + `checks[].output` / `<seq>-line.json` (sem rodar comandos de teste concorrentes com `quality1`), atualizar `arms/*-atual.md` no mesmo commit caso o prompt mude, e só tocar `E89 AC2` em comum acordo com a revisão de `prompts.test.mjs`.
6. **Impacto quantificado:**
   - **(i) Fração medida:** `PT-030` gerou `285.609` tokens / `11` agentes / `4,5 min` em episódio real no `claude-metrics`; `E130` paralelo reduziu o par de `39,9 s` para `20,9 s` (`18/18`) no lote `2.14.0`.
   - **(ii) Estimativa analítica:** evita `~US$ <omitido>`/ocorrência em diagnósticos de `red-baseline`, preserva o ganho de `-72 s`/entrega de 4 tarefas do `E130` sem colisão de porta/estado em repositórios com locks.
7. **Passos objetivos de verificação e critérios de aceite:**
   - `node --test plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs` → `0` falhas.
   - Confirmar paridade `tools/measure/arms/*-atual.md` contra `roadmap-release.js` via testes de `tools/measure/*.test.mjs`.

#### `P0.3` — Alívio da trava `95.000` LF de `coordinator.js` e dreno de `state.md` (`R1`, `R4`)

1. **Problema / Gargalo medido e status no `HEAD` (`2.14.2`):**
   - `plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js` possui **`94.551` LF chars** (`94.756 B`, `1.911` `\n`) contra a trava de **`95.000` LF** (`skills/plan-coordinator/workflow/flow.test.mjs:879-881`) — folga crítica de apenas **`449` LF chars**, com **`56,0%` (`1.070` linhas / `45.604` chars)** ocupados por blocos `<embed>`.
   - `docs/plans/roadmap-pos-2-10-4/state.md:44-61` registra **`18 / 20` pendências** (apenas `2` vagas abaixo de `limits.pendingItems: 20` em `roadmap.config.json`).
2. **Escopo técnico detalhado:**
   - **Em `coordinator.js` (ganho imediato pré-`P2.1`):** (a) extrair comentários longos de manutenção para arquivo irmão (padrão `maintainer-notes.md` usado em `roadmap-release`); (b) enxugar textos auxiliares fora de prompts fixados por teste (`flow.test.mjs`) ou mover constantes verbosas de formatação para `progress.mjs`; (c) se necessário temporariamente antes do `P2.1`, submeter proposta de ajuste da trava (`95.000`) ao dono via `DEC` (nunca silenciosamente, conforme `.claude/rules/workflows-and-lib.md:14`).
   - **Em `docs/plans/roadmap-pos-2-10-4/state.md`:** fazer triagem e dreno via CLI `node plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.mjs drop-pending` (para itens já resolvidos, ex.: parte já endereçada da linha 58 sobre o trailer) e converter agrupamentos técnicos (`E119`/`E131` resíduos, `P0`–`P3`) em cards formais no roadmap seguinte ou deste plano. **Nunca editar blocos `<!-- roadmap:* -->` manualmente.**
3. **Arquivos-alvo impactados (verificados no `HEAD`):**
   - `plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js:1-1911`
   - `plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs:879-881`
   - `docs/plans/roadmap-pos-2-10-4/state.md:44-61` (somente via `roadmap.mjs`, nunca edição manual)
   - `plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs` (validação somente leitura).
4. **Dependências e pré-requisitos:** pré-requisito direto para qualquer edição em `coordinator.js` em `P1.1`, `P1.3` e `P2.2`.
5. **Riscos, contratos fixados por testes e mitigações:**
   - *Risco:* quebrar `embed.mjs --check` ao editar blocos `<embed>` no `coordinator.js`, ou violar `DEC-044` / `flow.test.mjs:879-881` ao alterar a trava sem `DEC`, ou corromper blocos marcados de `state.md` por edição manual.
   - *Mitigação:* editar apenas fora de `// <embed ...>` no `coordinator.js` (e rodar `embed.mjs --check`), e operar `state.md` exclusivamente via `roadmap.mjs` com validação imediata pelo `check-roadmap.mjs`.
6. **Impacto quantificado:**
   - **(i) Fração medida:** `449` LF chars de folga no `coordinator.js` (`94.551/95.000`); `18/20` pendências em `state.md`.
   - **(ii) Estimativa analítica:** liberar `~2.500–4.000` LF chars de folga imediata no `coordinator.js` (ou eliminar `45.604` chars no `P2.1`) e baixar `state.md` para `< 12/20` pendências, zerando o risco de travamento de tracker.
7. **Passos objetivos de verificação e critérios de aceite:**
   - `node plugins/productivity-tools/scripts/embed.mjs --check ...` (todos os 5 alvos) → exit `0`.
   - `node --test plugins/productivity-tools/skills/plan-coordinator/workflow/*.test.mjs` → `0` falhas.
   - `node plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs docs/plans/roadmap-pos-2-10-4` → `0` erros, `< 15/20` pendências.

#### `P0.4` — Verificação explícita de `includeGitInstructions: false`, corte de ociosidade `>300 s` e política seletiva de `cacheTtl`

1. **Problema / Gargalo medido e status no `HEAD` (`2.14.2`):**
   - A sonda `E105` provou queda do hit de cache de `100%` para **`83,8%`** após `git commit` quando `includeGitInstructions` está ativo (`+~710` tokens base). Hoje essa configuração é apenas prosa passiva no `operator.md`/`config.md`, sem verificação programática no `preflight.mjs`.
   - Nas 13 sessões reais, **`85` pausas TTL** custaram **`US$ <omitido>`** (`5,38%` do total: `8` main `1h` = `US$ <omitido>`; `77` sub `5m` = `US$ <omitido>`, sendo **`72 <= 1h` = `US$ <omitido>`**).
   - **Contra-indicação medida de `cacheTtl: "1h"` global:** nos 4 papéis longos (`<sessão> + <sessão>`), `cacheWrite5m` somou **`US$ <omitido>`** contra **`US$ <omitido>`** em pausas TTL — logo o prêmio de `+60%` do `cacheWrite1h` (`2,0x` vs. `1,25x`) geraria prejuízo líquido de **`~US$ <omitido>`**.
2. **Escopo técnico detalhado:**
   - Em `preflight.mjs` (leitura de `settings.json` análoga a `commitTrailerOf` em `:806-813`), ler `includeGitInstructions` nos settings do usuário/projeto e emitir aviso estruturado no JSON do `preflight` (`warnings` + campo `includeGitInstructions`) quando não estiver `false`.
   - Atacar as `72` pausas subagente `<= 1h` (`US$ <omitido>`) na causa raiz: encurtar gates intra-tarefa/onda (`P1.3`) abaixo de `300 s` e evitar retomadas via `SendMessage` após `>5 min` de ociosidade quando um novo agente enxuto sair mais barato que reescrever todo o histórico.
   - Avaliar `experimental.cacheTtl: "1h"` ou `autoCompactWindow` (`docs/claude-code-extensibility-reference.md:569,580`) **apenas em experimento controlado em `tools/measure/`** para perfis altamente reutilizados com múltiplos turns `>300 s` e baixo volume de `cacheWrite5m` inicial — **proibido ativar como default global sem saldo líquido positivo comprovado**.
3. **Arquivos-alvo impactados (verificados no `HEAD`):**
   - `plugins/productivity-tools/skills/roadmap-release/scripts/preflight.mjs:800-814` e `preflight.test.mjs`
   - `plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js` (exibição do aviso do `preflight` se ausente)
   - `plugins/productivity-tools/agents/*.md` (somente após validação medida em `tools/measure/`, se aplicável; nenhuma mudança cega de `experimental.cacheTtl`).
4. **Dependências e pré-requisitos:** trabalha em conjunto com `P1.3` (encurtamento de gates `>300 s`) e `P3.1` (medição em `tools/measure/`).
5. **Riscos, contratos fixados por testes e mitigações:**
   - *Risco:* habilitar `cacheTtl: "1h"` em `implementer`/`reviewer` aumentaria o custo em vez de reduzir (`+60%` em `US$ <omitido>` de `cacheWrite5m`); `lint-plugin.mjs` valida as 15 chaves de agente (`experimental` e `autoCompactWindow` estão permitidas em `.claude/rules/skills.md:12`).
   - *Mitigação:* manter `preflight.mjs` estritamente diagnóstico/somente leitura para `includeGitInstructions`, e condicionar qualquer uso de `experimental.cacheTtl` a prova matemática em `tools/measure/` (`economia > prêmio +60%`).
6. **Impacto quantificado:**
   - **(i) Fração medida:** `+16,2 pp` de cache hit pós-commit na `E105` (`83,8% → 100%`) e `~710` tokens base economizados por agente; **`US$ <omitido>`** em `72` pausas TTL de subagentes `<=1h` como teto bruto endereçável com `P1.3`.
   - **(ii) Estimativa analítica:** `preflight` garante adesão a `includeGitInstructions: false` sem custo extra, evitando perda silenciosa de `~16%` no *cache hit* pós-commit e protegendo contra regressão de `~US$ <omitido>` de `cacheTtl: 1h` indevido.
7. **Passos objetivos de verificação e critérios de aceite:**
   - `node --test plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs` → `0` falhas (cobrindo `includeGitInstructions: false`, `true` e ausente).
   - `lint-plugin.mjs plugins/productivity-tools` → `0 FAIL`.
   - Qualquer alteração em `experimental.cacheTtl` exige experimento em `tools/measure/` autorizado por `DEC`.

---

### 4.2 Prioridade `P1` — Redução Estrutural de Custo e Latência

#### `P1.1` — Reativar roteamento real de revisores (`R5b`) sob experimento controlado com defeito semeado

1. **Problema / Gargalo medido e status no `HEAD` (`2.14.2`):**
   - `roadmap-release.js:529` (`function reviewModelFor() { return 'opus' }`), `lib/progress-state.mjs:86,157-158` (`reviewTier: 'opus'`) e `coordinator.js:1785,1838,1873` (`model: 'opus'` hardcoded) anulam completamente `lib/routing.mjs:43` (`reviewTier = blast === 2 || tier === 'opus' ? 'opus' : 'sonnet'`) e `plan-tool.mjs:550,564-565,693`.
   - Nas 13 sessões, `opus` consome **`US$ <omitido>` (`51,3%`)**; no `E128`, `task-reviewer` em `opus` custou **`US$ <omitido>` (`29,0%`)** e `final-reviewer` **`US$ <omitido>` (`5,8%`)**.
2. **Escopo técnico detalhado:**
   - Em `roadmap-release.js:529` (`reviewModelFor(task)`), `lib/progress-state.mjs:157-158` e `coordinator.js:1785,1873`, respeitar `task.route.reviewTier` (produzido por `lib/routing.mjs:43`) quando disponível, mantendo **`opus` obrigatório** para: (a) `final-reviewer` (`roadmap-release.js` `FRA` + `coordinator.js:1838`, `effort: 'high'`); (b) tarefas com `gate === true`, `external === true`, `blast === 2`, ou `card.critical === true`; e (c) escalada automática em `reviewLoop` (`haiku -> sonnet -> opus` quando um achado se repete).
   - Em `prompts.test.mjs:76-96`, atualizar os testes unitários apenas quando a política de roteamento for ativada após validação medida.
3. **Arquivos-alvo impactados (verificados no `HEAD`):**
   - `plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js:529-531,2662,2675`
   - `plugins/productivity-tools/lib/progress-state.mjs:86,157-158` + regeneração via `embed.mjs` em `plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js:1785,1838,1873`
   - `plugins/productivity-tools/lib/routing.mjs:43` e `plugins/productivity-tools/scripts/plan-tool.mjs:550,564-565,693`
   - `plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs:76-96` e `flow.test.mjs` + `plan-coordinator/workflow/flow.test.mjs`
   - `tools/measure/lote-gate.mjs` + novo cenário com defeito semeado (`P3.1`).
4. **Dependências e pré-requisitos:** depende de **`P0.3`** (folga no `coordinator.js`) e de **`P3.1`** (cenário com defeito semeado + autorização do dono antes de virar default).
5. **Riscos, contratos fixados por testes e mitigações:**
   - *Risco de qualidade (comprovado no `E30`):* no `E30`, `sonnet` capturou `50%` de defeitos semeados contra `70%` do `opus`. Além disso, `prompts.test.mjs:76-96` fixa `assert.equal(P.reviewModelFor(...), 'opus')` para todos os casos hoje!
   - *Mitigação:* **nunca ativar `sonnet` como default sem passar por lote pago com defeito semeado em `tools/measure/`** comparando taxa de detecção (`spec` + `quality` + `final-reviewer`); manter `opus` em `final-reviewer` e em qualquer tarefa crítica/externa/`gate: true`.
6. **Impacto quantificado:**
   - **(i) Fração medida:** `US$ <omitido>`/run (`29,0%` do `E128`) em `task-reviewer` (`opus`); no `E30`, `sonnet` custou `~36%` menos que `opus` por revisão.
   - **(ii) Estimativa analítica:** economia de **`US$ <omitido>`/run (`~9%–13%`)** em entregas mistas onde tarefas `blast <= 1` roteiam para `sonnet`, sem redução de qualidade se `final-reviewer` `opus` e `gate: true` compensarem.
7. **Passos objetivos de verificação e critérios de aceite:**
   - Testes unitários: `embed.mjs --check`, `prompts.test.mjs`, `flow.test.mjs` (ambos workflows), `routing.test.mjs` → `0` falhas.
   - **Portão obrigatório antes de default:** execução paga em `tools/measure/` com defeito semeado (mediante `DEC` + entrada em `BATCHES`) provando captura equivalente sem regressão de `important`/`critical`.

#### `P1.2` — Reduzir `workflow-step` (`sonnet`) via scripts compostos + `haiku` e avaliar `spec/plan-author` (`R2`, `R8`)

1. **Problema / Gargalo medido e status no `HEAD` (`2.14.2`):**
   - No `E128`, os **`17` passos inline (`workflow-step` `sonnet`)** custaram **`US$ <omitido>` (`11,9%`)** + `review-log` **`US$ <omitido>` (`3,0%`)** (e em `<sessão>`, `review-log`+`report`+`preflight`+`progress`+`setup` somaram `US$ <omitido>`).
   - `spec-author` + `plan-author` (fixados em `model: opus` no frontmatter) custaram **`US$ <omitido>`/run (`17,0%`)** no `E128` e **`US$ <omitido>`** acumulados em `<sessão>` + `<sessão>`.
2. **Escopo técnico detalhado:**
   - Criar CLI composto em Node (ex.: `skills/roadmap-release/scripts/git-step.mjs`, seguindo o padrão de `commit-step.mjs` do `plan-coordinator`) encapsulando operações git determinísticas de `setup` (`:2396`), `sync` (`:2709`), `merge` (`:2947`) e `cleanup` (`:2299`), devolvendo uma única linha JSON assinada/compacta — reduzindo o papel do wrapper para `model: 'haiku', effort: 'low'` (ou eliminando-o inteiramente no `P2.1`).
   - Substituir `docs` (`:2088-2096`) e `review-log` (`:2097,2111,2260`) por subcomando determinístico em `verify-run.mjs` / `run-record.mjs` + `haiku` quando não houver redação livre complexa.
   - Conduzir experimento controlado em `tools/measure/` comparando `spec-author.md`/`plan-author.md` em `sonnet` (ou `opus` apenas quando `card.critical`) com templates estruturados por `arquivo:linha` (`R8`) para encurtar especificações e planos (hoje `73,4%` das linhas inseridas no `pos-2.7.0`).
3. **Arquivos-alvo impactados (verificados no `HEAD`):**
   - Novo script: `plugins/productivity-tools/skills/roadmap-release/scripts/git-step.mjs` + `git-step.test.mjs`
   - `plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js:2088-2096,2299,2396,2709-2714,2947-2949`
   - `plugins/productivity-tools/skills/roadmap-release/scripts/verify-run.mjs` / `scripts/run-record.mjs`
   - `plugins/productivity-tools/agents/plan-author.md:1-57`, `spec-author.md:1-52`, `workflow-step.md`
   - `plugins/productivity-tools/scripts/independence.test.mjs:44-52` (fixa `plan-author` `model: opus` e `effort: medium`!), `agent-contracts.test.mjs:105-127,158-163,259-274,309,324-353`, `prompts.test.mjs:305-311` (toda chamada com `model` exige `effort` explícito!).
4. **Dependências e pré-requisitos:** `P0.1` (`TRAILER` + `sync key` já estabilizados); respeitar `size.test.mjs` (`roadmap-release.js <= 255.000` LF) ao substituir prompts inline por chamadas curtas ao script composto.
5. **Riscos, contratos fixados por testes e mitigações:**
   - *Risco crítico:* `independence.test.mjs:44-52` quebra se `plan-author.md` sair de `model: opus` / `effort: medium` antes de uma decisão explícita; `agent-contracts.test.mjs:324-335` fixa frases literais de `workflow-step.md`; `prompts.test.mjs:305-311` exige `effort` em todo objeto `{ model }` e fixa exatamente 4 ocorrências de `effort: 'high'`.
   - *Mitigação:* entregar primeiro a troca mecânica (`git-step.mjs` + `haiku` em `setup`/`sync`/`merge`/`cleanup`/`review-log`), preservando `independence.test.mjs` intacto até que um lote pago em `tools/measure/` valide `spec/plan-author` em `sonnet` (com defeito semeado e repositório com `CLAUDE.md`).
6. **Impacto quantificado:**
   - **(i) Fração medida (`E128`):** `US$ <omitido>` (`workflow-step`) + `US$ <omitido>` (`review-log`) + `US$ <omitido>` (`spec/plan-author`) = **`US$ <omitido>`/run (`32,0%`)**.
   - **(ii) Estimativa analítica:** migrar `setup`/`sync`/`merge`/`cleanup`/`review-log` para script composto + `haiku` poupa **`~US$ <omitido>`/run** de imediato; eventual uso seletivo de `sonnet` em `spec/plan-author` teria potencial adicional de **`~US$ <omitido>`/run** (sujeito a aprovação em teste controlado).
7. **Passos objetivos de verificação e critérios de aceite:**
   - `node --test plugins/productivity-tools/skills/roadmap-release/scripts/*.test.mjs plugins/productivity-tools/scripts/independence.test.mjs plugins/productivity-tools/scripts/agent-contracts.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/*.test.mjs` → `0` falhas.
   - Validação paga em `tools/measure/` (sob `DEC`) comparando taxa de `important`/`critical` e ausência de perda de linhas no tracker (`docs`/`review-log`).

#### `P1.3` — Estratificação de portões por escopo (`R3`) e paralelismo intra-entrega + fila de merge (`R6`)

1. **Problema / Gargalo medido e status no `HEAD` (`2.14.2`):**
   - `G1` completo no Windows levou **`1.554–1.792 s` (`26–30 min`)** antes do corte do `agy` (e ainda leva **`334–364 s`** em máquina limpa, contra **`51–139 s`** no container Linux `E100`); no `pos-2.7.0`, portões por onda/resync levaram **`4–10 min`** e `14` sync merges somaram `15,4%` dos commits; em `<sessão>`, ocorreram **`33` timeouts de `Bash`**.
   - `coordinator.js:1613,1818` (`runTest`) roda suíte única completa em toda onda, e `roadmap-release.js:2586` (`for (const t of plan.tasks)`) executa todas as tarefas de um entregável **100% em série**, além de `branchGates('re')` (`:2817,2870,2923`) re-executar a suíte completa na fila de merge.
2. **Escopo técnico detalhado:**
   - **Estratificação `waveTest` vs. `finalGate`:** usar o campo `waveTest` já existente no `plan/1` (`plan-tool.mjs`) dentro de `coordinator.js:1816-1818` (somente testes da onda/arquivos modificados, `< 60 s`) e no `resync` intermediário de `roadmap-release.js` quando não houver conflito estrutural, reservando a suíte completa (`finalGate` / `GATES` + `tools/gate/linux-run.mjs` quando Docker disponível) para antes do merge final.
   - **Paralelismo intra-entrega (`roadmap-release.js:2586`):** respeitando `deps` (já garantido como grafo acíclico para frente por `E114`) e `needsLock` (`CFG.locks`), agrupar tarefas independentes de `plan.tasks` em ondas paralelas limitadas por `MAXPAR` (`withLocks`), ou delegar planos multi-onda ao fluxo coordenado mantendo os contratos de captura e `run-record`.
   - **Fila sequencial de integração (`R6`):** em lotes multi-entregáveis, realizar `resync` e `branchGates` completo apenas na ponta da fila antes do merge efetivo no `TARGET`.
3. **Arquivos-alvo impactados (verificados no `HEAD`):**
   - `plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js:1613-1625,1812-1830`
   - `plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js:2586-2690,2817,2870,2923`
   - `plugins/productivity-tools/scripts/plan-tool.mjs` (`waveTest` / `deps` / `needsLock`)
   - `tools/gate/linux-run.mjs` e `tools/test-support/sandbox-port-lock.mjs` (garantia de serialização na porta `48731`)
   - `plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs` e `plan-coordinator/workflow/flow.test.mjs`.
4. **Dependências e pré-requisitos:** depende de **`P0.3`** (folga no `coordinator.js`) e **`P0.2`** (isolamento de checagens paralelas em `wt`).
5. **Riscos, contratos fixados por testes e mitigações:**
   - *Risco 1:* colisão na porta `127.0.0.1:48731` se duas tarefas paralelas rodarem testes do sandbox no mesmo host (`sandbox-port-lock.mjs`) ou disputa de arquivos compartilhados em `wt` se `needsLock` estiver incompleto.
   - *Risco 2:* `waveTest` deixar passar regressão transversal até o `finalGate`.
   - *Mitigação:* exigir `files` disjuntos + `needsLock` verificado antes de paralelizar duas tarefas na mesma `wt` (ou worktrees por onda), manter `CFG.generated && !CFG.locks?.length => MAXPAR = 1`, e exigir `finalGate` completo (`G1–G8`) antes de aprovar integração.
6. **Impacto quantificado:**
   - **(i) Fração medida:** `4–10 min`/portão em ondas do `pos-2.7.0`; `33` timeouts `Bash` em `<sessão>`; `G1` Linux `51–139 s` vs Windows `334–1.792 s`; `72` pausas TTL subagente `<=1h` = **`US$ <omitido>`** disparadas em grande parte por gates `>300 s`.
   - **(ii) Estimativa analítica:** corte de `4–10 min` para **`< 60 s`** por onda/resync intermediário (`~15–35 min` em planos de `4–7` ondas), eliminação da maioria das pausas TTL de `5 min` por `Bash > 300 s` e redução do wall-clock multi-tarefa em `roadmap-release`.
7. **Passos objetivos de verificação e critérios de aceite:**
   - `node --test plugins/productivity-tools/skills/plan-coordinator/workflow/*.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/*.test.mjs` (incluindo cenários com `deps`, `locks` colidentes e `waveTest`).
   - Verificar que `finalGate` continua executando a suíte integral sem regressão, respeitando `serializeSandboxSuites()`.

#### `P1.4` — Enxugamento de `SKILL.md` / `operator.md` / `config.md` (`99,3 KB`) e catálogo (`5.828` chars) (`R2`, `R8`)

1. **Problema / Gargalo medido e status no `HEAD` (`2.14.2`):**
   - `roadmap-release/SKILL.md` (`29.190 B`) + `references/operator.md` (`50.059 B`) + `references/config.md` (`20.099 B`) somam **`99.348 B` (~99,3 KB)** entregues à sessão principal `opus`, cujo custo manteve-se fixo em **`US$ <omitido>`/run (`21,7%` em `E128`, `mainBytes` `+11%`)** e totalizou **`US$ <omitido>`** nos 13 transcripts (contexto médio `222k–284k`, máx `521k`).
   - O catálogo global sempre carregado soma **`5.828` chars** (`4.678` das 10 skills + `1.150` dos 3 workflows, incluindo os internos `release-specplan` e `coordinator-workflow`).
2. **Escopo técnico detalhado:**
   - **Compactar `roadmap-release/SKILL.md`** para `< 8–10 KB`: manter apenas protocolo de invocação, flags de entrada e leitura sob demanda de seções específicas de `operator.md` (`Read` por `offset`/`limit` apenas ao atingir determinado `op(...)` ou modo `Agent`).
   - **Mover esquemas/erros estáticos de `config.md` e `operator.md`** para saída JSON autoexplicativa (`--help --json` / campo `nextAction`) nos scripts (`preflight.mjs`, `pre-merge.mjs`, `roadmap.mjs`).
   - **Enxugar descrições no catálogo global:** reduzir `meta.description`/`whenToUse` dos sub-workflows internos (`release-specplan.js`, `coordinator.js`) ao mínimo exigido por `flow.test.mjs:4099-4107` (`never call directly`) e condensar `roadmap-planner` (`963 c`) e `roadmap-tracker` (`714 c`) preservando gatilhos de invocação.
3. **Arquivos-alvo impactados (verificados no `HEAD`):**
   - `plugins/productivity-tools/skills/roadmap-release/SKILL.md` (`73 L`, `29.190 B`)
   - `plugins/productivity-tools/skills/roadmap-release/references/operator.md` (`249 L`, `50.059 B`) e `references/config.md` (`84 L`, `20.099 B`)
   - `plugins/productivity-tools/skills/roadmap-planner/SKILL.md` (`166 L`, `14.574 B`) e `roadmap-tracker/SKILL.md` (`99 L`, `8.246 B`)
   - `plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js` (`meta`) e `coordinator.js` (`meta`)
   - Testes afetados: `prompts.test.mjs:352-361` (contrato literal do `SKILL.md`!), `independence.test.mjs:178-192,324-356` (citações obrigatórias no `operator.md` e descrições), `flow.test.mjs:4085-4110`, e os 3 `prose-budget.test.mjs` (`roadmap-planner/scripts/prose-budget.test.mjs:20` `TARGET_LF = 43335`, `scripts/prose-budget.test.mjs:126` `TARGET_LF = 29096`, `plan-coordinator/scripts/prose-budget.test.mjs:14` `TARGET = 6000`).
4. **Dependências e pré-requisitos:** coordenar com `P0.3` (folga no `coordinator.js` antes de mexer em `meta`) e `P2.2` (saída `nextAction` de `pre-merge.mjs`).
5. **Riscos, contratos fixados por testes e mitigações:**
   - *Risco crítico:* `prompts.test.mjs:352-361`, `independence.test.mjs:178-192,324-356` e `flow.test.mjs:4085-4110` fixam frases exatas em `SKILL.md` e `operator.md`; `.claude/rules/skills.md:9-15` impõe `< 500` linhas, `## Contents`/`## Table of Contents` em refs `> 100 L`, 1 nível de profundidade, `8` chaves frontmatter (exceção `DEC-049`/`DEC-275`), além de **teste comportamental obrigatório** (subagente seguindo `SKILL.md` literalmente em pasta descartável fora do repo + revisão adversarial somente leitura).
   - *Mitigação:* mapear cada frase fixada pelos testes antes de enxugar, manter os ganchos exatos em `SKILL.md`/`operator.md` e rodar obrigatoriamente o teste comportamental exigido por `.claude/rules/skills.md:14` e validação em `tools/measure/`.
6. **Impacto quantificado:**
   - **(i) Fração medida:** `US$ <omitido>`/run (`21,7%` em `E128`) na sessão principal `opus`; `US$ <omitido>` em `main` nos `13` transcripts; `99,3 KB` em `roadmap-release` + `5.828` chars de catálogo.
   - **(ii) Estimativa analítica:** queda de **`20%–40%`** nos tokens iniciais da sessão principal `opus` (e eliminação de `mainBytes` crescendo `+11%` como no `E128`), reduzindo risco de autocompactação prematura (`521k` em `<sessão>`).
7. **Passos objetivos de verificação e critérios de aceite:**
   - `node --test plugins/productivity-tools/skills/roadmap-planner/scripts/prose-budget.test.mjs plugins/productivity-tools/scripts/prose-budget.test.mjs plugins/productivity-tools/skills/plan-coordinator/scripts/prose-budget.test.mjs plugins/productivity-tools/scripts/independence.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs` → `0` falhas.
   - `lint-plugin.mjs plugins/productivity-tools` e `claude plugin validate .` → `0 FAIL`.
   - Teste comportamental de `.claude/rules/skills.md:14` + prova no cenário `parada-retomada` (`P3.1`) garantindo que `trailer`, `trackerCli` e `authorizeExternal` continuam sendo passados integralmente.

#### `P1.5` — Eliminar bloqueios falsos e retrabalho evitável (`PT-037`, `PT-002`, `PT-007`, `PT-008`, `PT-010`, `PT-016`, `PT-017`, `PT-018`, `PT-026`, `PT-038`, `PT-040`, lacuna `code points`)

1. **Problema / Gargalo medido e status no `HEAD` (`2.14.2`):**
   - **`PT-037`:** notas operacionais do dono sem `executor:` reabrem spec+plan (`US$ <omitido>`/run no `E128`, até `~27 min` no `claude-metrics`).
   - **Lacuna `code points`:** em **`2/3` do `E128`** e **`2/2` aplicáveis da `2.14.0`**, a regra de contar *code points* ficou sem teste correspondente no código e passou por todas as revisões sem apontamento.
   - **`PT-016` & `PT-040`:** já têm regra em prosa (`plan-author.md:35`, `spec-author.md:33` via `E82`), mas sem checagem estrutural em `plan-tool.mjs` / `spec-tool.mjs`.
   - **Demais itens abertos/parciais:** `PT-002` (falha tardia de `testFirst: true` após implementação, `roadmap-release.js:762-772,2654`), `PT-007` (`MAXFIX` `:1434,2124` sem trava anti-regressão entre rodadas), `PT-008` (declaração de permissões expira em 7 dias, `preflight.mjs:400-463`), `PT-010` (dedup apenas exata em `roadmap.mjs:1408`), `PT-017` (`concerns` `name:` `:2633` sem consolidação pré-`BLOCKED`), `PT-018` (`task-reviewer.md:31` / `plan-author.md:52` sem sonda pré-cota), `PT-026` (`decide: !/DEC-\d/.test(noteE)` frágil em `:2756`), `PT-038` (`lib/external-auth.mjs:4-9` sem payload estruturado `{ item, scope, reason }`).
2. **Escopo técnico detalhado:**
   - **Cobertura `spec` × `tests` + `PT-016`/`PT-040`:** em `plan-tool.mjs check` (e `release-specplan.js`), exigir mapeamento explícito de cada regra/critério/caso de borda (`spec.acceptance`, `edgeCases`) para ao menos um item em `checks`/`test` da tarefa (cobrindo especificamente regras comportamentais como `code points`), além de validação opcional de invariantes/campos declarados entre `spec-tool.mjs` e `plan-tool.mjs`.
   - **Notas parciais (`PT-037`):** em `release-specplan.js:862,959-960`, aceitar prefixos estruturados `plan-only:` e `task:<N>:` além de `executor:`, preservando `specReused` quando a nota não altera o contrato da spec.
   - **Anti-regressão & diagnósticos (`PT-007`, `PT-002`, `PT-026`, `PT-038`, `PT-008`, `PT-010`, `PT-017`, `PT-018`):**
     - `PT-007`: carregar no `reviewLoop` o conjunto de IDs/assinaturas de achados já fechados em rodadas anteriores e escalar/bloquear imediatamente se um fix reintroduzir um achado fechado.
     - `PT-002`: exigir verificação rápida da presença de teste novo falhando antes da edição final no `capture` `pairs` ou sinalizar antes do `task-reviewer`.
     - `PT-026`: substituir `!/DEC-\d/.test(noteE)` (`roadmap-release.js:2756`) por parser delimitado (ex.: token `DEC-\d+` válido confirmado contra `decisions.md` pelo `roadmap.mjs`/digest).
     - `PT-038`: estender `lib/external-auth.mjs:4-9` (`parseAuthorizeExternal`) para aceitar `{ item, mark?, scope?, reason? }` mantendo retrocompatibilidade total com strings e `{ item, mark }`.
     - `PT-008`: adicionar renovação guiada e hash estável de regras permitidas em `preflight.mjs:400-463`.
     - `PT-010`: normalizar prefixos/chaves em `roadmap.mjs:1408` (ou agrupar `critPending`/`human`/`acceptedRisks` em `roadmap-release.js:2231-2234`).
     - `PT-017` & `PT-018`: padronizar agregação pré-`BLOCKED` de `name:` e tornar explícita a tarefa-sonda barata pré-cota no `plan-tool check` quando houver `external: true` com cota.
3. **Arquivos-alvo impactados (verificados no `HEAD`):**
   - `plugins/productivity-tools/scripts/plan-tool.mjs:82,443,446,550,564-565,693` + `plan-tool.test.mjs`
   - `plugins/productivity-tools/scripts/spec-tool.mjs` + `spec-tool.test.mjs`
   - `plugins/productivity-tools/lib/external-auth.mjs:4-23` + `embed.mjs` nos alvos `roadmap-release.js` e `coordinator.js` + `external-auth.test.mjs`
   - `plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js:862,959-960`
   - `plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js:762-772,1434,2124,2231-2234,2633,2654,2756`
   - `plugins/productivity-tools/skills/roadmap-release/scripts/preflight.mjs:400-463`
   - `plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.mjs:1408`.
4. **Dependências e pré-requisitos:** `P0.3` (antes de re-embutir `external-auth.mjs` no `coordinator.js`); valida `P1.2` ao garantir que `spec`/`plan` mais enxutos não percam cobertura de testes.
5. **Riscos, contratos fixados por testes e mitigações:**
   - *Risco:* `split.test.mjs:17-54` fixa 24 exports em `release-shared.mjs`, 34 chaves em `ARGS_KEYS` e 21 em `RESULT_KEYS`; `agent-contracts.test.mjs:77-196` fixa cláusulas de `spec-author.md`/`plan-author.md` (incluindo `E82`).
   - *Mitigação:* não alterar `ARGS_KEYS`/`RESULT_KEYS` sem atualizar `split.test.mjs` junto; manter regras `E82` em `plan-author.md:35` e `spec-author.md:33` intactas e adicionar validações determinísticas no `plan-tool.mjs`/`spec-tool.mjs` com fixtures de regressão (`code points`).
6. **Impacto quantificado:**
   - **(i) Fração medida:** `release-specplan` custou `US$ <omitido>`/run no `E128` (e até `27 min` no `PT-037`); `12` `-fix<n>` custaram `US$ <omitido>` em `<sessão>`; `2/3` (`2.13.0`) + `2/2` (`2.14.0`) falharam na cobertura do `code points`.
   - **(ii) Estimativa analítica:** elimina reexecuções desnecessárias de `US$ <omitido>` quando a nota é `plan-only:`/`task:<N>:`, corta rodadas extras de `task-fix` por invariantes/nomes e fecha determinísticamente a lacuna de teste `code points`.
7. **Passos objetivos de verificação e critérios de aceite:**
   - `embed.mjs --check` nos 5 alvos + `node --test plugins/productivity-tools/scripts/*.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/*.test.mjs plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs`.
   - Prova em cenário com defeito semeado (regra equivalente a `contar code points` sem teste correspondente, sob `P3.1` autorizado) demonstrando bloqueio já no `plan-tool check` / revisão de plano.

---

### 4.3 Prioridade `P2` — Evolução Estrutural de Formato e Arquitetura

#### `P2.1` — Migrar orquestração determinística de `Workflow(...)` para Runner CLI Node (`R1`, `R2`, `PT-011`, `PT-014`, `PT-015`, `PT-021`, `PT-027`, `PT-039`, `PT-041`)

1. **Problema / Gargalo medido e status no `HEAD` (`2.14.2`):**
   - No `<sessão>`, a sandbox `Workflow(...)` gerou `698` `script-runner` (`1h 54m`, `60,10%` cache hit `haiku`) e `178` `workflow-subagent` (`US$ <omitido>` com `48k` ctx); mesmo após `E124`–`E126`, no `E128` passos mecânicos ainda somaram **`US$ <omitido>`/run (`16,4%`)** (`<omitido>` `workflow-step` + `<omitido>` `review-log` + `<omitido>` `script-runner`) e `60–61 s` na retomada só para `readSlices`/XOR-base64 (`sliceEnvelopes`). Além disso, `embed.mjs` duplica `2.796` linhas em `5` alvos.
   - Permanecem abertos no motor do workflow: **`PT-011`** (`:3074` frase fixa de merge/push), **`PT-014`** (`rebindCommitted` / `dropStaleBound` `:799,2460`), **`PT-015` & `PT-021`** (`executing` falha vira `concern` e parada pré-merge perde decisões `:2004-2050,2233,2484`), **`PT-027`** (`verify-run.mjs` não verifica `reviews.md` no disco) e **`PT-039`** (`verify-run` pulado em `plan-only` `:3036` e falhas pré-`setup` sem registro).
2. **Escopo técnico detalhado:**
   - **Runner CLI Node (ex.: `scripts/orchestrate.mjs`):** mover a máquina de estados determinística (`roadmap-release.js`, `release-specplan.js`, `coordinator.js`) para módulos ESM Node puros importando `lib/*.mjs` diretamente (eliminando `embed.mjs` em workflows, `sliceEnvelopes`, `readSlices` e `script-runner`/`workflow-step` de IO local). O Node executa `git`, `preflight`, `run-record`, `capture`, `gates`, `verify-run` e `roadmap.mjs` com **0 tokens**, invocando `claude -p` (ou subagentes) **exclusivamente** nas etapas cognitivas (`spec-author`, `plan-author`, `implementer`, `task-reviewer`, `final-reviewer`).
   - **Camada de compatibilidade durante a transição:** caso o comando `/roadmap-release` continue oferecendo invocação via `Workflow(...)`, gerar os `.js` da sandbox por etapa explícita de build ou manter apenas um wrapper fino enquanto o runner CLI é validado em `tools/measure/`.
   - **Correções integradas no motor/CLI:**
     - `PT-011`: ler política local (ex.: `mergePush` / `DEC-015`) de `roadmap.config.json` / `disc` no próprio CLI antes de formatar o relatório (`:3074`).
     - `PT-014`: limpar entradas obsoletas em `dropStaleBound` respeitando o mapa de fingerprints por tarefa commitada (`:799,2460`).
     - `PT-015` & `PT-021`: persistir decisões pendentes e falhas em `executing` de forma transacional em `run.json`/tracker mesmo quando o fluxo para antes do merge.
     - `PT-027`: `verify-run.mjs` verificar existência física e digest de `reviews.md` no disco antes de aprovar `docs`.
     - `PT-039`: executar verificação mínima/registro em `plan-only` (`:3036`) e gravar ocorrência no tracker quando abortar pré-`setup`.
3. **Arquivos-alvo impactados (verificados no `HEAD`):**
   - Novos arquivos: `plugins/productivity-tools/scripts/orchestrate.mjs` + `orchestrate.test.mjs`
   - `plugins/productivity-tools/lib/*.mjs` (`release-shared.mjs`, `external-auth.mjs`, `plan-digest.mjs`, `progress-state.mjs`, `routing.mjs`, `data-block.mjs`, `roadmap-format.mjs`, `roadmap-edit.mjs`)
   - `plugins/productivity-tools/skills/roadmap-release/scripts/verify-run.mjs` e `scripts/run-record.mjs`
   - `plugins/productivity-tools/skills/roadmap-release/workflow/{roadmap-release.js,release-specplan.js}` e `coordinator.js` (durante transição, respeitando `split.test.mjs`, `size.test.mjs`, `flow.test.mjs`)
   - `tools/measure/arms/*-atual.md` (se prompts forem ajustados durante a transição).
4. **Dependências e pré-requisitos:** depende de **`P2.3`** (`--payload-file` sem `CMD_CAP` e `capture.mjs` orientado a eventos) e consolida os ganhos de **`P1.1`–`P1.5`**.
5. **Riscos, contratos fixados por testes e mitigações:**
   - *Risco:* quebra de paridade com a suíte `flow.test.mjs` (`9.216` linhas), `split.test.mjs` (`24` exports, `34` args, `21` results), `size.test.mjs` e `tools/measure/run-batch.mjs` (que hoje invoca `claude -p` com `Workflow`).
   - *Mitigação:* migração incremental em 2 passos — (1) extrair toda lógica pura para `lib/` + CLI `orchestrate.mjs` mantendo a mesma tabela de estados e testes simulados; (2) validar em `tools/measure/` lado a lado contra `2.14.2+` antes de aposentar `Workflow(...)` e `embed.mjs` dos workflows.
6. **Impacto quantificado:**
   - **(i) Fração medida:** `US$ <omitido>`/run (`16,4%` em `E128`: `workflow-step` + `review-log` + `script-runner`); `US$ <omitido>` (`18,9%`) + `1h 54m` de `script-runner` em `<sessão>`; `60–61 s` na retomada do `E128` apenas para leituras fatiadas.
   - **(ii) Estimativa analítica:** elimina **100% dos `US$ <omitido>`/run** de IO indireto via LLM e **~`60–112 s`** por retomada, além de zerar retries por erro de cópia (`status-executing-retry2`, `sync-key-r1`) e remover `2.413` linhas duplicadas de `<embed>` nos 3 workflows (mantendo `embed.mjs` apenas onde `check-roadmap.mjs` vendored exigir).
7. **Passos objetivos de verificação e critérios de aceite:**
   - Portar e rodar integralmente `flow.test.mjs` (9.216 L) e `plan-coordinator/workflow/flow.test.mjs` (1.721 L) sobre o motor Node puro.
   - `node --test "plugins/productivity-tools/**/*.test.mjs"`, `lint-plugin.mjs`, `claude plugin validate .` → `0` falhas.
   - Bateria comparativa em `tools/measure/` (com autorização explícita do dono via `DEC`).

#### `P2.2` — Unificar fronteira do Modo `Agent` com motor transacional e telemetria live (`R4`, `R7`, `PT-005`, `PT-012`)

1. **Problema / Gargalo medido e status no `HEAD` (`2.14.2`):**
   - Em produção real (`<sessão>`, `<sessão>`, `<sessão>`), **100% das entregas recentes usaram modo `Agent`** (`0` chamadas `Workflow`), onde **`48,4%` dos commits** foram cerimônia (`pos-2.7.0`), **`general-purpose` custou `US$ <omitido>`** (1ª req `42k–46k` tokens), e `pre-merge.mjs` (`355 L`) depende de adesão manual ao `operator.md`.
   - `coordinator.js` não compartilha `test-integrity` nem `run-record` com `roadmap-release` (`R7`), e falta CLI de progresso em tempo real (`PT-012`, ativo). `PT-005` segue aberto fora de `CAPTURE:` (`coordinator.js:1534`).
2. **Escopo técnico detalhado:**
   - Criar subcomando composto `pre-merge.mjs verify-and-integrate` (ou integrar em `orchestrate.mjs`) reunindo `review-package`, `test-integrity`, `run-record`, validação de `CAPTURE:` (`pairs` test-first) e transição atômica do `roadmap.mjs` — reduzindo commits isolados de cerimônia e substituindo despachos `general-purpose` por agentes dedicados `omitClaudeMd: true` quando cabível.
   - Compartilhar `test-integrity` e `run-record` com o `plan-coordinator` (`R7`), unificando contratos de `CAPTURE:` (`PT-005`) e proibições de `cd`/`&&` nos prompts do `implementer`.
   - Criar CLI leve **`plugins/productivity-tools/scripts/workflow-status.mjs`** (`PT-012`) lendo `journal.jsonl`, `progress.json` e `run.json` em tempo real (sem modificar estado), emitindo resumo estruturado de fase, tarefa corrente, agente ativo e bloqueios.
3. **Arquivos-alvo impactados (verificados no `HEAD`):**
   - `plugins/productivity-tools/scripts/pre-merge.mjs` (`355 L`, `18.476 B`) + `pre-merge.test.mjs`
   - Novo CLI: `plugins/productivity-tools/scripts/workflow-status.mjs` + `workflow-status.test.mjs`
   - `plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js:1516-1534` (alinhado com `P0.3` / `P2.1`)
   - `plugins/productivity-tools/skills/roadmap-release/references/operator.md` (seção `Agent mode` fixada em `independence.test.mjs:324-356`).
4. **Dependências e pré-requisitos:** **`P0.3`** (folga no `coordinator.js`), **`P1.4`** (enxugamento do `operator.md`) e preferencialmente **`P2.1`** (motor compartilhado).
5. **Riscos, contratos fixados por testes e mitigações:**
   - *Risco:* `independence.test.mjs:324-356` (`E109`) fixa headings exatos (`### Levels`, `### Rules for every level`, `### Two-card pipeline`), nomes dos 5 agentes (`spec-author`, `plan-author`, `implementer`, `task-reviewer`, `final-reviewer`) e proibição de `general-purpose` na seção `Agent mode` do `operator.md`.
   - *Mitigação:* manter a estrutura testada de `operator.md` e embutir a complexidade determinística dentro de `pre-merge.mjs` e `workflow-status.mjs` (ambos testáveis offline).
6. **Impacto quantificado:**
   - **(i) Fração medida:** `US$ <omitido>` em `general-purpose` (`<sessão>` + `<sessão>` + `<sessão>`) com `42k–46k` tokens iniciais; `48,4%` commits de cerimônia no `pos-2.7.0` (`21` tracker commits isolados).
   - **(ii) Estimativa analítica:** substituir `general-purpose` rotineiro por scripts compostos/agentes enxutos (`~6k–10k` tokens) e agrupar transições de tracker reduz custo de cerimônia em modo `Agent` e elimina cegueira operacional (`PT-012`).
7. **Passos objetivos de verificação e critérios de aceite:**
   - `node --test plugins/productivity-tools/scripts/pre-merge.test.mjs plugins/productivity-tools/scripts/workflow-status.test.mjs plugins/productivity-tools/scripts/independence.test.mjs` → `0` falhas.
   - Simulação com `journal.jsonl`/`progress.json`/`run.json` reais e sintéticos comprovando saída JSON fiel em `workflow-status.mjs`.

#### `P2.3` — Substituir polling `Atomics.wait` do `capture.mjs` e remover `CMD_CAP` via `--payload-file` (`PT-041`)

1. **Problema / Gargalo medido e status no `HEAD` (`2.14.2`):**
   - `capture.mjs:695` executa polling síncrono via `Atomics.wait(..., 250)` a cada `250 ms`, e `capture.mjs:1016-1018` restringe detecção/espera destacada (`platform !== 'win32'`, ignorando `--wait-max` fora de `--bash` no Windows; ver `state.md:49`).
   - `CMD_CAP = 6000` (`roadmap-release.js:1052,1057,1064,1624,2013,2016-2017,2497,2853,3038,3081`; `coordinator.js:1178`) ainda descarta `prep`/`staleCmd` ou aborta `verify-run check` quando payloads JSON excedem `6.000` chars (`PT-041`).
2. **Escopo técnico detalhado:**
   - Adicionar suporte a `--payload-file <path>` em `verify-run.mjs` (`VERIFY_RUN` em `roadmap-release.js:1582`) e `run-record.mjs`, lendo JSON gravado em `_tmp/` (ou `.pt-review/`) pelo Node orquestrador (`P2.1`) ou via `Write` em vez de serializar JSON gigante em linha de comando argv — removendo a limitação prática de `CMD_CAP = 6000`.
   - Em `capture.mjs`, substituir o loop síncrono `Atomics.wait` (`:695`) por espera assíncrona orientada a eventos (`child.on('exit')` / `spawn` com timer único de deadline `--wait-max` e preservação de `PT_CAPTURE_DETACH`), respeitando peculiaridades do `win32` / Git Bash (`scripts/git-bash.mjs`) e mantendo compatibilidade com `PT_CAPTURE_*`.
3. **Arquivos-alvo impactados (verificados no `HEAD`):**
   - `plugins/productivity-tools/scripts/capture.mjs:118,133,695,814-826,1016-1018` + `capture.test.mjs`
   - `plugins/productivity-tools/skills/roadmap-release/scripts/verify-run.mjs` + `verify-run.test.mjs`
   - `plugins/productivity-tools/scripts/run-record.mjs` + `run-record.test.mjs`
   - `plugins/productivity-tools/scripts/git-bash.mjs`
   - `plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js:1052-1064,1582,1624,2013-2017,2497,2853,3038,3081` e `coordinator.js:1178` (`CMD_CAP`).
4. **Dependências e pré-requisitos:** pode iniciar em paralelo à Onda 2 no nível de scripts (`capture.mjs`, `verify-run.mjs`, `run-record.mjs`); habilita diretamente `P2.1` (eliminação de `CMD_CAP` e `sliceEnvelopes`).
5. **Riscos, contratos fixados por testes e mitigações:**
   - *Risco:* no Windows (`win32` + Git Bash), processos filhos com stdout/stderr herdados podem travar o `exit` se descendentes permanecerem abertos (daí a pendência `E111` em `state.md:49` sobre `--wait-max` destacado no Windows).
   - *Mitigação:* manter `spawn` com `detached` + pipes fechados/redirecionados para arquivos de log e timer explícito de `--wait-max`, testando explicitamente `capture.test.mjs` tanto em Linux/WSL quanto em Windows (`G8`), além de preservar retrocompatibilidade de argv para chamadas curtas sem `--payload-file`.
6. **Impacto quantificado:**
   - **(i) Fração medida:** `CMD_CAP = 6000` ainda bloqueia `prep`/`check` grandes (conforme `roadmap-release.js:3081`); `capture.mjs` acorda a cada `250 ms` durante toda a duração de suítes de vários minutos (`4–30 min`).
   - **(ii) Estimativa analítica:** zera polling ativo (`~240` wake-ups/min) em capturas longas, previne truncamento/falha de `verify-run check` e `prep` acima de `6.000` chars em projetos grandes e remove necessidade de re-medições de baseline causadas por descarte de `prep`.
7. **Passos objetivos de verificação e critérios de aceite:**
   - `node --test plugins/productivity-tools/scripts/capture.test.mjs plugins/productivity-tools/scripts/run-record.test.mjs plugins/productivity-tools/skills/roadmap-release/scripts/verify-run.test.mjs` em **Linux** e **Windows (`G8`)** → `0` falhas.
   - Teste unitário comprovando `--payload-file` com payload `> 20.000` bytes (muito acima de `CMD_CAP = 6000`) aceito sem truncamento e validando `sha256`/digest.

---

### 4.4 Prioridade `P3` — Evolução do Arnês `tools/measure/` e Observabilidade Contínua

#### `P3.1` — Evoluir `tools/measure/` (`session-metrics.mjs`, `collect.mjs`, novos cenários e cobertura `2.14.2+`)

1. **Problema / Gargalo medido e status no `HEAD` (`2.14.2`):**
   - `tools/measure/lote-gate.mjs:28-34` cobre até `E131`, mas ainda **não** inclui cenários para validar `P1`–`P3`, `2.14.2` em runtime real, `quality-restricted1` (`E130` critério 2 nunca exercitado) nem repositório com `CLAUDE.md` real + defeito semeado (`code points` sem teste em `2/3` na `2.13.0` e `2/2` na `2.14.0`, pendência registrada em `state.md:58`).
   - `tools/measure/session-metrics.mjs:208-238` (`ROLE_RULES`, `classifyRole`) aplicava regex de papel a descrições livres do modo Agent (desviando `23` agentes em `<sessão>` e `1` em `<sessão>`) e classificava `677` subagentes de `<sessão>` como `other:*`.
2. **Escopo técnico detalhado:**
   - **Parte offline (sem custo):**
     1. Incorporar em `tools/measure/session-metrics.mjs:208-238` as correções validadas do `extract_metrics.mjs`: restringir `ROLE_RULES` a `inWorkflowRun === true || agentType in ['productivity-tools:script-runner', 'workflow-subagent']` e adicionar padrões para `discovery-slice*`, `spec-load*`, `plan-load*`, `resume-review-log`, `t<n>:(launching|effect-completed|awaiting-person|clear-awaiting)` e `prune-evidence`.
     2. Validar em `collect.mjs` a separação estrita `prices.json` vs `cost-state` (nunca usar `cost-state` como fonte primária, conforme provado por `<sessão>`).
     3. Criar fixtures/variantes de cenário em `tools/measure/scenario/` (offline): (a) variante com `CLAUDE.md` real de projeto; (b) variante com defeito semeado que dispare `spec-fix` + `quality-restricted1` (`E130` C2) e lacuna `code points`; (c) paridade `tools/measure/arms/*-atual.md` sempre sincronizada.
   - **Parte paga (bloqueada até autorização do dono):**
     4. Adicionar nova entrada em `BATCHES` de `tools/measure/lote-gate.mjs` + teste em `lote-gate.test.mjs`, obter `DEC` de gasto do dono (`origin: dono`) nomeando o SHA candidato e teto USD, e executar lote controlado cobrindo `2.14.2` / `P1.1` / `P1.2` / `P2.1` com `--work` fora do repo e `--config-dir` descartável.
3. **Arquivos-alvo impactados (verificados no `HEAD`):**
   - `tools/measure/session-metrics.mjs:208-238` + `session-metrics.test.mjs`
   - `tools/measure/collect.mjs` + `collect.test.mjs`
   - `tools/measure/make-scenario.mjs` / `tools/measure/run-batch.mjs` / `tools/measure/lote-gate.mjs:28-35` + `lote-gate.test.mjs`
   - `tools/measure/arms/*-atual.md` (paridade LF pinada por `.gitattributes`).
4. **Dependências e pré-requisitos:** parte offline independe de alterações no plugin (Onda 1); parte paga funciona como **portão transversal pós-onda** após `P0.1`–`P0.4` e antes de tornar defaults de `P1.1`, `P1.2` e `P2.1` permanentes.
5. **Riscos, contratos fixados por testes e mitigações:**
   - *Risco:* gastar cota/USD em execução paga sem autorização do dono, ou contaminar o repositório / `settings.json` do usuário, ou quebrar `.gitattributes` (CRLF/LF em `tools/measure/scenario/**` e `arms/**`).
   - *Mitigação:* observar integralmente `.claude/rules/measure.md` (`--work` fora do repo, `--out` em `tools/measure/out/`, `--config-dir` descartável, `--max-budget-usd` de `lote-gate.mjs`, `sha256sum -c SHA256SUMS`, `DEC` de gasto antes de qualquer `claude -p`, e `serializeSandboxSuites()` nos testes).
6. **Impacto quantificado:**
   - **(i) Fração medida:** zerou `677 → 0` `other:*` em `<sessão>` e corrigiu `24` desvios de papel em `<sessão> + <sessão>`; no `lote-gate.mjs`, `E131` fixou teto de US$ 21 (gasto real `US$ <omitido>`).
   - **(ii) Estimativa analítica:** previne lançamentos cegos (como `2.12.0` que subiu `+1,2%` e `+88 s` antes de `E128` medir o efeito real) e dá poder de detecção real de qualidade (`quality-restricted1`, `CLAUDE.md`, defeito semeado) que os lotes anteriores com `important = 0/0/0` não tinham.
7. **Passos objetivos de verificação e critérios de aceite:**
   - Parte offline: `node --test "tools/**/*.test.mjs"` → `0` falhas (`serializeSandboxSuites()` ativo, zero gasto).
   - Parte paga: somente após autorização explícita do dono em pessoa (`DEC` + `BATCHES` em `lote-gate.mjs`), encerrando com `lote-gate.mjs` = `fechar` e `sha256sum -c SHA256SUMS` validado.

---

## 5. Ordem de Execução em Ondas, Matriz de Dependências e Cronograma Lógico

### 5.1 Execução em ondas

- **Onda 0 — Desbloqueio e quick wins sem risco de contrato:**
  - `P0.1` (`test-integrity.md` `omitClaudeMd: true` + `TRAILER` fallback no `preflight`/`roadmap-release`)
  - `P0.3` (alívio de folga em `coordinator.js` abaixo de `95.000` LF + dreno de `state.md` via `roadmap.mjs` para `< 15/20`)
  - `P0.4` (checagem passiva de `includeGitInstructions: false` em `preflight.mjs`)
  - *Critério de saída da Onda 0:* `0` alterações de comportamento destrutivo, folga recuperada em `coordinator.js` e `state.md`, testes da onda verdes (observando que branches iniciadas a partir de `c2a856f8` precisam endereçar ou contabilizar as 3 falhas pré-existentes de `plugins/productivity-tools/CLAUDE.md`/`AGENTS.md` descritas na Seção 6/7 antes de exigir exit `0` na suíte completa `G1`/`G8`).
- **Onda 1 — Confiabilidade, diagnósticos no runtime atual e preparo offline do arnês:**
  - `P0.2` (isolamento `spec1`+`quality1` em `E130`, `PT-030` `failedNames`+log, `PT-032` `CHECKERS` antecipado, `PT-004`, avaliação de `PT-006` com `prompts.test.mjs`)
  - `P3.1` *(parte offline)* (`ROLE_RULES` de `session-metrics.mjs`, `collect.mjs`, fixtures `CLAUDE.md` + defeito semeado + `quality-restricted1` em `tools/measure/`)
  - *Critério de saída da Onda 1:* `arms/*-atual.md` sincronizados, `prompts.test.mjs` / `flow.test.mjs` / `tools/**/*.test.mjs` verdes.
- **Onda 2 — Alavancas de custo e tempo dentro do formato atual:**
  - `P1.3` (estratificação `waveTest` vs `finalGate`, paralelismo intra-entrega com `locks`, fila de merge `R6`)
  - `P1.1` (reativação controlada de `reviewModelFor`/`reviewTier` `R5b` — *somente modo experimental/flag até prova com defeito semeado*)
  - `P1.2` (`git-step.mjs` composto + `haiku` em `setup`/`sync`/`merge`/`cleanup`/`review-log`, e preparo de variante `spec/plan-author`)
  - `P1.4` (enxugamento dos `99,3 KB` de prosa em `roadmap-release` + catálogo `5.828` chars + teste comportamental)
  - `P1.5` (cobertura `spec` × `tests` para `code points` + `PT-037` prefixos + `PT-007`/`PT-002`/`PT-026`/`PT-038`/`PT-008`/`PT-010`/`PT-017`/`PT-018`)
  - *Critério de saída da Onda 2:* todos os testes de contrato/orçamento verdes (`prose-budget`, `agent-contracts`, `independence`, `split`, `size`, `embed --check`).
- **Onda 3 — Evolução estrutural de formato e unificação (`Workflow` → Node CLI + modo `Agent`):**
  - `P2.3` (`capture.mjs` orientado a eventos sem `Atomics.wait` + `--payload-file` em `verify-run`/`run-record` removendo `CMD_CAP = 6000`)
  - `P2.1` (runner CLI Node `orchestrate.mjs` importando `lib/*.mjs` sem `embed.mjs` em workflows nem `script-runner`/`workflow-step` de IO, fechando `PT-011`, `PT-014`, `PT-015`, `PT-021`, `PT-027`, `PT-039`)
  - `P2.2` (unificação transacional do modo `Agent` via `pre-merge.mjs` composto + `test-integrity`/`run-record` no `coordinator` + `workflow-status.mjs` para `PT-012`)
- **Portão transversal pós-onda (`P3.1` pago — bloqueado por autorização do dono):**
  - Mediante autorização explícita do dono em pessoa (`DEC` + entrada em `BATCHES` de `lote-gate.mjs`), rodar bateria controlada em `tools/measure/` validando `2.14.2` + `P1.1` (defeito semeado) + `P1.2` (`spec/plan-author` + `haiku`) + `P1.4` (prosa enxuta) + `P2.1` (`orchestrate.mjs`), antes de consolidar novos defaults ou publicar release.

### 5.2 Matriz de dependências entre `P0.1`..`P3.1`

| Item | Onda | Depende diretamente de | Desbloqueia / Habilita | Pode rodar em paralelo com |
|---|---|---|---|---|
| **`P0.1`** | 0 | — | `P1.2`, `P3.1` (pago `2.14.2+`) | `P0.3`, `P0.4` |
| **`P0.3`** | 0 | — | `P1.1`, `P1.3`, `P1.4`, `P1.5`, `P2.2` | `P0.1`, `P0.4` |
| **`P0.4`** | 0 | — | `P1.3`, `P3.1` | `P0.1`, `P0.3` |
| **`P0.2`** | 1 | `P0.1` (mesmo `roadmap-release.js`) | `P1.3` (paralelismo seguro) | `P3.1` (offline) |
| **`P3.1` (offline)** | 1 | — | Validação de `P1.1`, `P1.2`, `P1.4`, `P1.5`, `P2.1` | `P0.2` |
| **`P1.3`** | 2 | `P0.2`, `P0.3`, `P0.4` | Redução de pausas TTL de 5m e `P2.2` | `P1.4`, `P1.5` |
| **`P1.1`** | 2 | `P0.3`, `P3.1` (defeito semeado) | Corte de `29,0%` (`task-reviewer`) | `P1.2` (cuidado com `roadmap-release.js`), `P1.4` |
| **`P1.2`** | 2 | `P0.1`, `P0.3`, `P3.1` | `P2.1` (transição limpa) | `P1.4`, `P1.5` |
| **`P1.4`** | 2 | `P0.3` | `P2.2` (`operator.md`), corte de sessão principal | `P1.1`, `P1.2`, `P1.3`, `P1.5` |
| **`P1.5`** | 2 | `P0.3` | Qualidade pré-execução (`code points`) | `P1.1`, `P1.3`, `P1.4` |
| **`P2.3`** | 3 | — | `P2.1` (fim do `CMD_CAP`), `P2.2` | Itens da Onda 2 que não tocam `capture.mjs` |
| **`P2.1`** | 3 | `P2.3`, `P1.2`, `P1.5` | `P2.2` (motor único), fim de `embed.mjs` em WF | — |
| **`P2.2`** | 3 | `P0.3`, `P1.3`, `P1.4`, `P2.1` | Paridade total `Agent` ↔ `Workflow` | — |
| **`P3.1` (pago)** | Portão | **`DEC` do dono** + `BATCHES` + `P3.1` (offline) | Promoção de defaults `P1.1`/`P1.2`/`P2.1` e release | Nunca em paralelo com suíte `G8` |

---

## 6. Contratos Fixados por Testes (`Pinned by Tests`), Riscos Transversais e Mitigações

| Contrato / Arquivo de Teste (`HEAD`) | O que trava literalmente no repositório | Itens afetados | Mitigação obrigatória ao implementar |
|---|---|---|---|
| **`tools/measure/arms/*-atual.md`** + `.claude/rules/measure.md:14` | Paridade **byte a byte** com prompts de `roadmap-release.js`; divergência torna `checkpoint.mjs` inconclusivo (`braço defasado`). | `P0.1`, `P0.2`, `P1.1`, `P1.2`, `P1.5` | Atualizar `tools/measure/arms/*-atual.md` no mesmo commit sempre que qualquer prompt medido em `roadmap-release.js` mudar (mantendo LF via `.gitattributes`). |
| **`skills/roadmap-release/workflow/prompts.test.mjs:34-40,76-96,305-311,352-361`** | `E89 AC2` exige `BASE OF THE TARGET` e proíbe `BASELINE` em `briefing`/`buildImplPrompt`/`buildTaskReviewPrompt`; `:76-96` fixa `reviewModelFor() => 'opus'`; `:305-311` exige `effort` em todo objeto `{ model }` e exatamente `4` `effort: 'high'`; `:352-361` fixa frases de `SKILL.md`. | `P0.2` (`PT-006`), `P1.1`, `P1.2`, `P1.4` | Nunca alterar essas strings/modelos sem decisão explícita + atualização coordenada dos testes de contrato e `arms/*-atual.md`. |
| **`skills/roadmap-release/workflow/split.test.mjs:17-54`** | Fixa exatos **`24` exports** de `lib/release-shared.mjs`, **`34` chaves `ARGS_KEYS`** e **`21` chaves `RESULT_KEYS`** (zero `undefined`) no contrato `roadmap-release` ↔ `release-specplan`. | `P1.1`, `P1.5`, `P2.1` | Qualquer campo novo compartilhado ou passado ao filho exige atualização conjunta de `lib/release-shared.mjs`, `release-specplan.js` e `split.test.mjs`. |
| **`skills/roadmap-release/workflow/size.test.mjs:27`** & **`plan-coordinator/workflow/flow.test.mjs:879-881`** | Tetos em caracteres LF: `roadmap-release.js <= 255.000` (hoje `249.907`), `release-specplan.js <= 120.000` (`76.328`), `coordinator.js <= 95.000` (`94.551` — folga `449` LF!), além da trava `300.000`/`290.000` (`DEC-003`/`DEC-034`). | `P0.1`–`P0.3`, `P1.1`–`P1.5`, `P2.1`, `P2.2` | Medir LF antes de cada edição; executar `P0.3` antes de tocar `coordinator.js`; não subir tetos sem `DEC` do dono. |
| **`scripts/independence.test.mjs:44-52,178-192,292-374`** | Fixa `plan-author.md` com `model: opus` e `effort: medium`; proíbe `superpowers` em qualquer arquivo não-teste; fixa headings e citações de `operator.md` (`Agent mode`) e descrições de `planner`/`tracker`; roda `lintPlugin`. | `P1.2`, `P1.4`, `P2.2` | Não mudar `model`/`effort` do `plan-author.md` antes do experimento pago autorizado (`P3.1`); preservar headings/frases obrigatórias de `operator.md` e `SKILL.md`. |
| **`scripts/copy-budget.test.mjs:241`** & **`independence.test.mjs:292,368` no `HEAD` `c2a856f8`** | No `HEAD` `c2a856f8`, a adição de `plugins/productivity-tools/CLAUDE.md` + symlink `AGENTS.md` gera **3 falhas pré-existentes** (`copy-budget.test.mjs:241` por citar `3500` em `CLAUDE.md:18`; `independence.test.mjs:292` por citar `superpowers` em `CLAUDE.md:20`; `independence.test.mjs:368` `T11` que exige `0 WARN`, contra `1 WARN` emitido por `lint-plugin.mjs` sobre `CLAUDE.md` na raiz do plugin). | Todas as entregas a partir de `c2a856f8` (`G1`/`G8`) | Qualquer branch de implementação que parta de `c2a856f8` precisa sanear (ou obter `DEC` para ajustar) `plugins/productivity-tools/CLAUDE.md`/`AGENTS.md` (ou o escopo dos checks) antes de esperar exit `0` na suíte completa `node --test` (`G1`/`G8`). |
| **`scripts/agent-contracts.test.mjs:27-52,105-127,158-196,223-274,309,324-353`** | Fixa seções literais de `CAPTURE:` (`:27-52`), proibição de ler pasta do plugin (`:105-115`), `file:line` (`:117-127`), `E82` (`:182-190`), `E110` (`:223-257`), `STDIN_RULE` (`:259-274`), `omitClaudeMd: true` (`:309`) e `E124` (`:324-353`). | `P0.1`, `P0.2`, `P1.2`, `P1.4`, `P1.5` | Manter intactos `STDIN_RULE`, contratos `CAPTURE:`, regras de leitura `E124` e `E82`; adicionar `omitClaudeMd: true` em `test-integrity.md` com teste próprio. |
| **Testes de orçamento de prosa (3 arquivos)** | `roadmap-planner/scripts/prose-budget.test.mjs:20` (`TARGET_LF = 43335`), `scripts/prose-budget.test.mjs:126` (`TARGET_LF = 29096` para `roadmap-tracker`), `plan-coordinator/scripts/prose-budget.test.mjs:14` (`TARGET = 6000` pré-lançamento). | `P1.4`, `P2.2` | Nunca estourar os 3 tetos ao mover ou adicionar instruções; manter `## Contents` em refs `> 100 L` e 1 nível de profundidade (`.claude/rules/skills.md:9`). |
| **`scripts/encoding.test.mjs`** & **`scripts/embed.mjs --check`** | Exige UTF-8 válido em toda a árvore de plugins; `embed.mjs --check` valida os **5 alvos** (`check-roadmap.mjs`, `roadmap-release.js`, `coordinator.js`, `workflow-copy.js`, `release-specplan.js`). | Todos (`P0`–`P3`) | Sempre editar a fonte em `lib/*.mjs` (0 imports, `DEC-058`), rodar `embed.mjs` nos 5 alvos e validar com `--check`. |
| **`tools/test-support/sandbox-port-lock.mjs:1-100`** | Serializa acesso à porta `127.0.0.1:48731` via lock em `os.tmpdir()`. Espelhamento de rede WSL ↔ Windows compartilha a mesma porta. | `P1.3`, `P2.3`, `P3.1`, `G8` | Todo novo teste que rode suíte de sandbox deve usar `serializeSandboxSuites()`; **nunca rodar `G8` no Windows e `node --test` no WSL simultaneamente**. |
| **`lint-plugin.mjs`** & **`check-roadmap.mjs`** | `lint-plugin.mjs` aceita exatamente `15` chaves em agentes, `8` em skills (+ `DEC-049`/`DEC-275`), proíbe `subagent_type` em workflows (`DEC-057`) e caminhos absolutos; `check-roadmap.mjs` proíbe edição manual de blocos marcados e só sobe linha 1 em release se o checker mudar. | Todos (`P0`–`P3`) | Rodar `lint-plugin.mjs` + `claude plugin validate` antes de cada merge de card; usar `roadmap.mjs` para toda escrita em `docs/plans/roadmap-*/`. |

---

## 7. Procedimento Canônico de Validação e Governança de Release

### 7.1 Portões canônicos sem custo (`G2`–`G8`)

Toda entrega (`P0`–`P3`) deve passar pelos seguintes comandos **sem custo** antes de qualquer merge em `release/pos-2.10.4` ou candidatura de release (`.claude/rules/release.md`, `CLAUDE.md`):

1. **Validação de manifesto e política do plugin (`G2` / `G3`):**
   ```bash
   claude plugin validate .
   claude plugin validate plugins/productivity-tools
   node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools
   ```
2. **Sincronismo de módulos puros embutidos (`G5` — todos os 5 alvos):**
   ```bash
   node plugins/productivity-tools/scripts/embed.mjs --check \
     plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs \
     plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js \
     plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js \
     plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js \
     plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js
   ```
3. **Verificação do roadmap e integridade da fixture (`G4`):**
   ```bash
   node plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs \
     plugins/productivity-tools/skills/roadmap-tracker/scripts/fixtures/valid
   node plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs \
     docs/plans/roadmap-pos-2-10-4
   ```
4. **Orçamentos de prosa, independência, contratos e encoding:**
   ```bash
   node --test \
     plugins/productivity-tools/scripts/encoding.test.mjs \
     plugins/productivity-tools/scripts/independence.test.mjs \
     plugins/productivity-tools/scripts/agent-contracts.test.mjs \
     plugins/productivity-tools/scripts/prose-budget.test.mjs \
     plugins/productivity-tools/skills/roadmap-planner/scripts/prose-budget.test.mjs \
     plugins/productivity-tools/skills/plan-coordinator/scripts/prose-budget.test.mjs \
     plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs \
     plugins/productivity-tools/skills/roadmap-release/workflow/split.test.mjs \
     plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs
   ```
5. **Suíte unitária completa (`G7` Linux container via `E100` e `G8` Windows — nunca em paralelo por causa da porta `48731`):**
   ```bash
   node tools/gate/linux-run.mjs
   # Ou localmente (quando não estiver rodando G8 no Windows simultaneamente):
   node --test "plugins/**/*.test.mjs" ".claude/hooks/*.test.mjs" "tools/**/*.test.mjs"
   ```
   > **Linha de base verificada no `HEAD` (`c2a856f8`):** no estado atual da branch (`docs: atualiza CLAUDE.md e regras`), `lint-plugin.mjs` retorna **`61 OK, 1 WARN, 0 FAIL`** (`[WARN] CLAUDE.md at plugin root: not loaded for plugins; move the guidance into a skill or README`), e a suíte completa `node --test` registra **`3778` testes: `3768` pass, `3` fail, `7` skipped**, com exatamente as **3 falhas pré-existentes** causadas por `plugins/productivity-tools/CLAUDE.md` + `AGENTS.md`: (1) `copy-budget.test.mjs:241` (`3500` em `CLAUDE.md:18`), (2) `independence.test.mjs:292` (`superpowers` em `CLAUDE.md:20`) e (3) `independence.test.mjs:368` (`T11` exigindo `0 WARN` no `lintPlugin`). Branches de implementação que partam de `c2a856f8` precisam resolver ou contabilizar esse desvio pré-existente antes de esperar exit `0` na suíte integral `G1`/`G8`.

6. **Teste comportamental obrigatório para alterações de skill (`.claude/rules/skills.md:14`):**
   - Aplicável a `P1.4` e `P2.2`: executar subagente seguindo literalmente o `SKILL.md` sobre um plano real em `docs/plans/`, gravar o log de ambiguidades em diretório temporário fora do repositório e realizar revisão adversarial somente leitura do resultado.

### 7.2 Governança obrigatória para lotes pagos (`tools/measure/`)

Conforme `.claude/rules/measure.md` e `tools/measure/lote-gate.mjs`:

1. **Bloqueio de autorização:** nenhuma execução de `run-batch.mjs`, `run-baseline.mjs`, `run-trigger.mjs` ou `sonda-*.mjs` pode ser iniciada sem **autorização explícita do dono em pessoa** registrada como decisão `DEC` (`origin: dono` ou `dono (delegado, opus)`) nomeando o SHA candidato e os tetos em USD.
2. **Tabela `BATCHES`:** toda nova bateria (`P1.1`, `P1.2`, `P1.4`, `P2.1`, `2.14.2` / `2.15.0`) exige entrada própria na constante `BATCHES` de `tools/measure/lote-gate.mjs` acompanhada de teste em `lote-gate.test.mjs`.
3. **Isolamento de execução:** passar sempre `--work` **fora** de `<raiz do repositório>`, `--out` sob `tools/measure/out/` (gitignored), `--max-budget-usd` igual ao ofertado por `lote-gate.mjs`, e `--config-dir` descartável (removendo o token temporário ao fim do lote).
4. **Validação de integridade pós-lote:** rodar `sha256sum -c SHA256SUMS` dentro da pasta de saída e confirmar `lote-gate.mjs` retornando `fechar` (`exit 3`).

### 7.3 Governança de publicação e release (`DEC-015` e `.claude/rules/release.md`)

1. **Autorização presencial/explícita (`DEC-015`):** agentes delegados nunca fazem `git push`, criação de tag ou publicação no marketplace sem ordem explícita do dono em pessoa.
2. **Candidato e bump de versão:** versões só sobem no commit candidato de publicação (`chore(productivity-tools): versão <X>`), em exatamente dois lugares declarativos (`plugins/productivity-tools/.claude-plugin/plugin.json` e tabela do `README.md`), além da asserção `flow.test.mjs:4096`, acompanhado da nota `docs/releases/<data>-productivity-tools-<X>.md`. (`check-roadmap.mjs` linha 1 só sobe se o próprio checker mudar.)
3. **Branch de volta e auditoria pré-push:** preparar `volta/productivity-tools-<n>` com o conteúdo da versão publicada anterior numerada no próximo patch livre (nota: `2.14.1` e `2.14.3` já estão ocupadas; a próxima volta livre acima de `2.14.x` ou `2.15.0` seguirá a mesma regra), rodar `G2`–`G8` tanto na candidata quanto na branch de volta, obter revisão `opus` aprovando publicação e executar varredura de privacidade (`git log -p origin/main..<candidate>`) antes do `git push --atomic`.
