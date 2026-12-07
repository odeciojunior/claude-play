# E140: registro de revisões

## Revisões por etapa

Em todas as rodadas abaixo, "nenhuma" na coluna do nível da correção anterior significa que nenhuma correção precedeu a rodada.

| Etapa | Rodada | Modelo revisor | Nível da correção anterior | Issues críticos/importantes | Menores | Não resolvidos |
|---|---|---|---|---|---|---|
| spec | 1 | opus | nenhuma | nenhum | 0 (total da etapa) | nenhum |
| spec | 2 | opus | opus | nenhum | (incluído no total da etapa) | nenhum |
| plan | 1 | opus | nenhuma | nenhum | 0 (total da etapa) | nenhum |
| plan | 2 | opus | sonnet | nenhum | (incluído no total da etapa) | nenhum |
| plan | 3 | opus | sonnet | nenhum | (incluído no total da etapa) | nenhum |
| T1:spec | 1 | opus | nenhuma | nenhum | 0 | nenhum |
| T1:quality | 1 | opus | nenhuma | nenhum | 0 | nenhum |
| T2:spec | 1 | opus | nenhuma | nenhum | 0 | nenhum |
| T2:quality | 1 | opus | nenhuma | nenhum | 0 (total da etapa) | nenhum |
| T2:quality | 2 | opus | haiku | nenhum | (incluído no total da etapa) | nenhum |
| T3:spec | 1 | opus | nenhuma | nenhum | 0 | nenhum |
| T3:quality | 1 | opus | nenhuma | nenhum | 0 | nenhum |
| T4:spec | 1 | opus | nenhuma | nenhum | 2 | nenhum |
| T4:quality | 1 | opus | nenhuma | nenhum | 1 | nenhum |
| T5:spec | 1 | opus | nenhuma | nenhum | 0 | nenhum |
| T5:quality | 1 | opus | nenhuma | nenhum | 0 | nenhum |
| T6:spec | 1 | opus | nenhuma | nenhum | 0 | nenhum |
| T6:quality | 1 | opus | nenhuma | nenhum | 0 | nenhum |
| T7:spec | 1 | opus | nenhuma | nenhum | 0 | nenhum |
| T7:quality | 1 | opus | nenhuma | nenhum | 0 | nenhum |
| T8:spec | 1 | opus | nenhuma | nenhum | 0 | nenhum |
| T8:quality | 1 | opus | nenhuma | nenhum | 0 | nenhum |
| T9:spec | 1 | opus | nenhuma | nenhum | 1 | nenhum |
| T9:quality | 1 | opus | nenhuma | nenhum | 1 | nenhum |

## Tarefas

| Tarefa | Título | Status | Commits |
|---|---|---|---|
| 1 | Versão 2.15.2 nos três lugares e nota da versão | DONE | 1 |
| 2 | Tamanhos LF medidos na regra workflows-and-lib.md | DONE | 2 |
| 3 | Volta local volta/productivity-tools-2.15.3 | DONE | 1 |
| 4 | Portões G2 a G6 na candidata | DONE | 1 |
| 5 | G9, G10 e conferências de AC5 e AC6 na candidata | DONE | 1 |
| 6 | G7 na candidata e quadro do G8 | DONE | 1 |
| 7 | Portões na volta (G2 a G7, G9, G10) | DONE | 1 |
| 8 | Revisão opus da candidata inteira | DONE_WITH_CONCERNS | 1 |
| 9 | Varredura de privacidade | DONE_WITH_CONCERNS | 1 |
| 10 | Efeitos X1 a X4 reservados ao dono (nenhum passo) | AWAITING AUTHORIZATION | não informado |

## Riscos aceitos

Nenhum.

## Ressalvas

- spec review not reused: no-record
- plan review not reused: no-record
- T2:quality fix1: Red step not reproduced: the old test is only red after a workflow file's length changes, and reproducing that would mean editing a workflow file, which is out of scope. The targeted file was run green only (capture nonce ...:t2-quality1:1). The spec's AC5 `node -e` command was not used as the red/green check; the targeted docs.test.mjs run serves as the check instead. The G1 full suite capture reports 4111 lines, exit 0; the summary counts were not read beyond the exit code.
- T6: The G7 captured output (file at the path above) reports: foto 27d6a598 (tree 7ed00a9c, HEAD dcfbab6), execution in claude-play-gate-1fd58bb7f768, tests 3865, pass 3857, fail 0, cancelled 0, skipped 8, exit 0 in 71.7 s. The capture ran with --brief, so the file was read directly. The G8 board is pendente (H1) for both ends because no Windows run is possible in this WSL environment; the owner's session must run the exact command given in portoes.md. No effect outside the worktree was performed.
- T8: The verdict was given at effort medium, not high. AC7 stays open until the owner's opus/high review (H3) and G8 on Windows (H1) are recorded in portoes.md. Following the plan, I left the two low-severity defects unfixed: preflight.test.mjs:1081 (two statements on one line) and the stale line reference in the 2.15.0 erratum (it says lote-gate.mjs:36; the E12 entry is at line 37). They can go into a later fix.
- T9: 1. Achado de privacidade (caminho pessoal): o dono precisa decidir antes de qualquer push. origin/main já tem caminhos desse tipo em dois planos de 2026-03.
  2. A leitura não foi linha a linha em todo o intervalo. Fiz busca por padrões nas linhas adicionadas, mensagens e nomes de arquivo, conferi um trecho de exemplo de cada valor distinto e li os textos narrativos (relatório de execução, investigação de custo, notas de versão, coautoria.md, roteiro do EADDRINUSE). Um nome privado fora do dicionário e fora desses textos pode escapar. Isso está registrado em portoes.md.
  3. O commit da T9 e os registros posteriores da entrega ficam fora do intervalo lido; é preciso repetir a varredura sobre a ponta final antes do push.
  4. O script de varredura foi temporário e foi apagado; as saídas de git log -p estão nas capturas 60b524bd:E140:T9:2 e 60b524bd:E140:T9:3.

## Gates

Linha de base da preparação (`run.json`, HEAD `541bed1868640962ec07784e4823a27a79ef1ec5`, árvore limpa):

| Gate | Resultado da linha de base |
|---|---|
| G1 | exit 0, total 3864, skipped 7, failing [] |
| G2 | exit 0 |
| G3 | exit 0 |
| G4 | exit 0 |
| G5 | exit 0 |
| G6 | exit 0 |
| G7 | exit 0 |
| G9 | exit 0 |
| G10 | exit 0, total 87, skipped 0, failing [] |
| G11 | exit 0 |

Os resultados dos portões nas pontas da candidata e da volta (G2 a G7, G9, G10, com o G8 pendente em H1) estão em `portoes.md`, nesta pasta.

## Entradas humanas

| O que | Bloqueia | Contorno |
|---|---|---|
| Sessão no Git Bash do Windows que roda G8 na candidata (ponta da feat/E140) e na volta, sozinha (sem G1, G7 nem lote pago), e confere os registros de G7, G8, veredito e varredura em portoes.md. | não | AC1 a AC6 e G7 saem sem ela; o AC7 fica aberto como pendência. |
| Peça 5 em pessoa: levar a volta a descender da ponta da release, merge --ff-only no main, tag anotada productivity-tools--v2.15.2, push atômico de main, tag e volta, push da release, atualização do cache, comparação com git archive da tag e registro com release, log e set-status. | não | A candidata fica pronta na release/pos-2.15.0 e o AC8 fica como pendência do dono. |
| Antes de publicar, decidir o achado da varredura de privacidade: caminho pessoal da pasta home em linhas adicionadas de docs/ (candidata e volta). Publicar como está ou pedir outro tratamento. | não | Achado registrado em portoes.md, histórico sem reescrita; nada foi enviado. |

## Falha

external task 10 awaits authorization (E140:T10@7a289b4d)

## Textos cortados no registro

### 1. Origem: docs/plans/pos-2-15-0-E140/reviews.md

- Onde entrou: add-decision --decision
- Texto completo:

> A volta é artefato desta entrega: só as tarefas da volta do plano podem criá-la e commitar nela, na worktree do E140, só localmente; nunca push, tag nem merge dela (são da peça 5, H2); cada uma dessas tarefas termina com a worktree de volta em feat/E140 e git status --porcelain vazio; nenhuma outra branch além de feat/E140 e da volta recebe commit; os revisores dessas tarefas leem git diff productivity-tools--v2.15.0 volta/productivity-tools-2.15.3 e git log feat/E140..volta/productivity-tools-2.15.3 em vez do diff da feat/E140.

### 2. Origem: docs/plans/pos-2-15-0-E140/reviews.md

- Onde entrou: block-open --what
- Texto completo (os dois caminhos absolutos foram trocados: o da spec ficou relativo à raiz do repositório e o da worktree aparece como `<worktree do E140>`):

> E140 bloqueado: automatic execution stopped (conteudo): spec has open issues after 2 fixes: 1. [important/defeito] docs/plans/pos-2-15-0-E140/spec.md [I2] Commit 02926b88 fixes I1b. R5 now follows DEC-056 with 'contradicts': null, and X1 to X4 are back in externalEffects (spec.md:179-200). But the spec's design does not work with the current code. AC8 (spec.md:44) and R5 say 'nenhuma tarefa do plano os executa'; branch feat/E140 kept at <worktree do E140>

### 3. Origem: docs/plans/pos-2-15-0-E140/reviews.md

- Onde entrou: add-decision --decision
- Texto completo:

> Uma tarefa própria do plano (T8, opus, effort medium, limite da rota) que lê git diff productivity-tools--v2.15.0..feat/E140 e grava o veredito publicar ou não publicar, o SHA e o effort usado em portoes.md; o effort high vem de uma revisão opus high da candidata inteira fora do plano, antes de publicar, com veredito e SHA em portoes.md (H3), e o AC7 fica aberto até ela (DEC-059, emenda à DEC-054).

### 4. Origem: docs/plans/pos-2-15-0-E140/reviews.md

- Onde entrou: add-decision --decision
- Texto completo:

> A volta é artefato desta entrega: só as tarefas da volta do plano podem criá-la e commitar nela, na worktree do E140, só localmente; nunca push, tag nem merge dela (são da peça 5, H2); cada uma dessas tarefas termina com a worktree de volta em feat/E140 e git status --porcelain vazio; nenhuma outra branch além de feat/E140 e da volta recebe commit; os revisores dessas tarefas leem git diff productivity-tools--v2.15.0 volta/productivity-tools-2.15.3 e git log feat/E140..volta/productivity-tools-2.15.3 em vez do diff da feat/E140.

## Execução seguinte: falha na revisão da spec

Registro acrescentado depois do anterior, que fica como estava. Os caminhos absolutos recebidos nos dados aparecem aqui relativos à raiz do repositório; o restante dos textos está transcrito como veio, em inglês.

### Revisões por etapa

| Etapa | Rodada | Modelo revisor | Nível da correção anterior | Issues críticos/importantes | Menores | Não resolvidos |
|---|---|---|---|---|---|---|
| spec | 1 | opus | nenhuma | I2 (lista da etapa, abaixo) | 0 (total da etapa) | I2 (lista da etapa, abaixo) |
| spec | 2 | opus | opus | (incluído na lista da etapa) | (incluído no total da etapa) | (incluído na lista da etapa) |
| spec | 3 | opus | opus | (incluído na lista da etapa) | (incluído no total da etapa) | (incluído na lista da etapa) |

Os dados trazem os issues por etapa, sem indicar a rodada de cada um.

### Issues críticos e importantes (spec)

**I2** (severidade: important; categoria: defeito; arquivo: `docs/plans/pos-2-15-0-E140/spec.md`)

> Commit 02926b88 fixes I1b. R5 now follows DEC-056 with 'contradicts': null, and X1 to X4 are back in externalEffects (spec.md:179-200). But the spec's design does not work with the current code. AC8 (spec.md:44) and R5 say 'nenhuma tarefa do plano os executa'. However, plan-tool.mjs:522-523 rejects any externalEffects entry that is not covered by a task with external: true. I ran `node plugins/productivity-tools/scripts/plan-tool.mjs check docs/plans/pos-2-15-0-E140/plan.md --spec docs/plans/pos-2-15-0-E140/spec.md` and it exits 1 with 4 errors: 'external-effect-unperformed X1..X4: nenhuma tarefa externa cobre o efeito'. The committed plan also no longer matches the spec. Its ruling at plan.md:713 still says 'a spec não declara externalEffects ... o plano não tem tarefa externa'. Neither side can be fixed alone. Adding an external task that covers X1 to X4 would bring back the alternative DEC-056 discarded and the stepless T10 that stopped execution (824165bf). Removing X1 to X4 from externalEffects contradicts DEC-056. A roadmap-tracker DEC ratified by the owner in person is needed to resolve this. Without it, the spec and plan pair cannot pass the plan-tool check. Recommended: record the conflict as an owner pending item and, until the owner rules, keep the spec as written (it matches DEC-056). Then align the plan's ruling text with the spec, and make the final status say the plan-tool check fails because of DEC-056.

### Não resolvidos

- I2 (important, defeito, `docs/plans/pos-2-15-0-E140/spec.md`), com o texto integral transcrito acima.

### Riscos aceitos

Nenhum.

### Ressalvas

- spec review not reused: blob-differs

### Gates

Os dados desta execução não trazem resultados de portões.

### Entradas humanas

Nenhuma nos dados desta execução.

### Falha

spec has open issues after 2 fixes:
1. [important/defeito] `docs/plans/pos-2-15-0-E140/spec.md` [I2], com o texto integral transcrito acima em "Issues críticos e importantes (spec)".

## Registro do bloqueio (blocked-record)

Os dados deste registro (revisões da spec, I2 não resolvido, riscos aceitos, ressalvas, entradas humanas e falha) são os mesmos já transcritos em "Execução seguinte: falha na revisão da spec", acima; não trazem resultados de portões. O texto cortado novo é a entrada 2 de "Textos cortados no registro".

## Execução seguinte: portões (gates)

Registro acrescentado depois dos anteriores, que ficam como estavam. Os caminhos absolutos dos logs aparecem aqui relativos à raiz do repositório; os textos em inglês estão transcritos como vieram.

### Revisões por etapa

| Etapa | Rodada | Modelo revisor | Nível da correção anterior | Issues críticos/importantes | Menores | Não resolvidos |
|---|---|---|---|---|---|---|
| spec | 1 | opus | nenhuma | nenhum | 0 (total da etapa) | nenhum |
| spec | 2 | opus | opus | nenhum | (incluído no total da etapa) | nenhum |
| plan | 1 | opus | nenhuma | nenhum | 0 | nenhum |
| T9:spec | 1 | opus | nenhuma | nenhum | 0 | nenhum |
| T9:quality | 1 | opus | nenhuma | nenhum | 0 | nenhum |
| final | 1 | opus | nenhuma | nenhum | 6 | nenhum |
| gates-fix1 | 1 | opus | sonnet | nenhum | 0 | nenhum |

### Tarefas

| Tarefa | Título | Status | Commits |
|---|---|---|---|
| 1 | Versão 2.15.2 nos três lugares e nota da versão | RESUMED (already reviewed) | não informado |
| 2 | Tamanhos LF medidos na regra workflows-and-lib.md | RESUMED (already reviewed) | não informado |
| 3 | Volta local volta/productivity-tools-2.15.3 | RESUMED (already reviewed) | não informado |
| 4 | Portões G2 a G6 na candidata | RESUMED (already reviewed) | não informado |
| 5 | G9, G10 e conferências de AC5 e AC6 na candidata | RESUMED (already reviewed) | não informado |
| 6 | G7 na candidata e quadro do G8 | RESUMED (already reviewed) | não informado |
| 7 | Portões na volta (G2 a G7, G9, G10) | RESUMED (already reviewed) | não informado |
| 8 | Revisão opus da candidata inteira | RESUMED (already reviewed) | não informado |
| 9 | Varredura de privacidade | DONE | 10 |

### Riscos aceitos

Nenhum.

### Ressalvas

- spec review not reused: blob-differs
- plan review not reused: blob-differs
- gates-fix1: Category: ambiente. The clock stepping was still happening when sampled after the failed run, so G1, G7, G10 or the later G8 can fail again at random on any test that compares `Date.now()` against a deadline. The green G7 run does not show the clock is fixed.

  A likely remedy is on the host (restart WSL with `wsl --shutdown`, or check what is fighting over time sync between Windows and WSL). I did not try or verify either, and changed nothing on the system.

  Optional hardening outside E140, not applied: have the test at plugins/productivity-tools/scripts/capture.test.mjs:2105 pass a fixed `now` to `runCapture`, so its result no longer depends on the wall clock. It is a pre-existing test, and adding it would widen the release candidate.

  capture.mjs itself uses the wall clock for job deadlines, so on a machine with this fault a real detached job could be ended or reported lost about 9 s early. This predates E140.

### Gates

| Gate | Resultado | Log | Linha de base | Log da linha de base |
|---|---|---|---|---|
| G1 | exit 0, total 3865, skipped 7, failing [] | `.git/worktrees/E140/pt-evidence/E140-gates/0001-stdout.txt` | exit 0, total 3864, skipped 7, failing [] | `.git/worktrees/_integracao/pt-evidence/preflight-gates/0020-stdout.txt` |
| G2 | exit 0 | `.git/worktrees/E140/pt-evidence/E140-gates/0002-stdout.txt` | exit 0 | `.git/worktrees/_integracao/pt-evidence/preflight-gates/0021-stdout.txt` |
| G3 | exit 0 | `.git/worktrees/E140/pt-evidence/E140-gates/0003-stdout.txt` | exit 0 | `.git/worktrees/_integracao/pt-evidence/preflight-gates/0022-stdout.txt` |
| G4 | exit 0 | `.git/worktrees/E140/pt-evidence/E140-gates/0004-stdout.txt` | exit 0 | `.git/worktrees/_integracao/pt-evidence/preflight-gates/0023-stdout.txt` |
| G5 | exit 0 | `.git/worktrees/E140/pt-evidence/E140-gates/0005-stdout.txt` | exit 0 | `.git/worktrees/_integracao/pt-evidence/preflight-gates/0024-stdout.txt` |
| G6 | exit 0 | `.git/worktrees/E140/pt-evidence/E140-gates/0006-stdout.txt` | exit 0 | `.git/worktrees/_integracao/pt-evidence/preflight-gates/0025-stdout.txt` |
| G7 | exit 1 | `.git/worktrees/E140/pt-evidence/E140-gates/0007-stdout.txt` | exit 0 | `.git/worktrees/_integracao/pt-evidence/preflight-gates/0026-stdout.txt` |
| G9 | exit 0 | `.git/worktrees/E140/pt-evidence/E140-gates/0008-stdout.txt` | exit 0 | `.git/worktrees/_integracao/pt-evidence/preflight-gates/0027-stdout.txt` |
| G10 | exit 0, total 87, skipped 0, failing [] | `.git/worktrees/E140/pt-evidence/E140-gates/0009-stdout.txt` | exit 0, total 87, skipped 0, failing [] | `.git/worktrees/_integracao/pt-evidence/preflight-gates/0028-stdout.txt` |
| G11 | exit 0 | `.git/worktrees/E140/pt-evidence/E140-gates/0010-stdout.txt` | exit 0 | `.git/worktrees/_integracao/pt-evidence/preflight-gates/0029-stdout.txt` |

A tabela traz o G7 com exit 1. A ressalva de gates-fix1 cita uma execução verde do G7, para a qual os dados não trazem log.

### Entradas humanas

| O que | Bloqueia | Contorno |
|---|---|---|
| Sessão no Git Bash do Windows que roda G8 na candidata (ponta da feat/E140) e na volta, sozinha (sem G1, G7 nem lote pago), e confere os registros de G7, G8, veredito e varredura em portoes.md. | não | AC1 a AC6 e G7 saem sem ela; o AC7 fica aberto como pendência. |
| Peça 5 em pessoa: levar a volta a descender da ponta da release, merge --ff-only no main, tag anotada productivity-tools--v2.15.2, push atômico de main, tag e volta, push da release, atualização do cache, comparação com git archive da tag e registro com release, log e set-status. | não | A candidata fica pronta na release/pos-2.15.0 e o AC8 fica como pendência do dono. |
| Antes de publicar, sessão em opus com effort high que lê git diff productivity-tools--v2.15.0..feat/E140 inteiro e grava em portoes.md o veredito publicar ou não publicar, com o SHA revisado. | não | A T8 entrega o veredito opus em effort medium; o AC7 fica aberto até o veredito da revisão em high estar em portoes.md. |
| Antes de publicar, decidir o achado da varredura de privacidade: caminho pessoal da pasta home em linhas adicionadas de docs/ (candidata e volta). Publicar como está ou pedir outro tratamento. | não | Achado registrado em portoes.md, histórico sem reescrita; nada foi enviado. |

### Falha

Nenhuma nos dados desta execução.

### Textos cortados desta execução

São as entradas 3 e 4 de "Textos cortados no registro".

## Registro final: portões verdes

Registro acrescentado depois dos anteriores, que ficam como estavam. Os caminhos absolutos dos logs aparecem aqui relativos à raiz do repositório.

### Revisões, tarefas, riscos aceitos, ressalvas e entradas humanas

Os dados deste registro são os mesmos já transcritos em "Execução seguinte: portões (gates)", acima:

- Revisões por etapa: spec (rodadas 1 e 2), plan (rodada 1), T9:spec, T9:quality, final (6 menores) e gates-fix1, todas com revisor opus, sem issues críticos ou importantes e sem itens não resolvidos.
- Tarefas: 1 a 8 como RESUMED (already reviewed); 9 como DONE, com 10 commits.
- Riscos aceitos: nenhum.
- Ressalvas: spec e plan com "review not reused: blob-differs" e a ressalva de gates-fix1 (categoria ambiente, relógio do WSL).
- Entradas humanas: as quatro da tabela daquela seção, nenhuma bloqueante.

### Gates

| Gate | Resultado | Log | Linha de base | Log da linha de base |
|---|---|---|---|---|
| G1 | exit 0, total 3865, skipped 7, failing [] | `.git/worktrees/E140/pt-evidence/E140-gates/0013-stdout.txt` | exit 0, total 3864, skipped 7, failing [] | `.git/worktrees/_integracao/pt-evidence/preflight-gates/0020-stdout.txt` |
| G2 | exit 0 | `.git/worktrees/E140/pt-evidence/E140-gates/0014-stdout.txt` | exit 0 | `.git/worktrees/_integracao/pt-evidence/preflight-gates/0021-stdout.txt` |
| G3 | exit 0 | `.git/worktrees/E140/pt-evidence/E140-gates/0015-stdout.txt` | exit 0 | `.git/worktrees/_integracao/pt-evidence/preflight-gates/0022-stdout.txt` |
| G4 | exit 0 | `.git/worktrees/E140/pt-evidence/E140-gates/0016-stdout.txt` | exit 0 | `.git/worktrees/_integracao/pt-evidence/preflight-gates/0023-stdout.txt` |
| G5 | exit 0 | `.git/worktrees/E140/pt-evidence/E140-gates/0017-stdout.txt` | exit 0 | `.git/worktrees/_integracao/pt-evidence/preflight-gates/0024-stdout.txt` |
| G6 | exit 0 | `.git/worktrees/E140/pt-evidence/E140-gates/0018-stdout.txt` | exit 0 | `.git/worktrees/_integracao/pt-evidence/preflight-gates/0025-stdout.txt` |
| G7 | exit 0 | `.git/worktrees/E140/pt-evidence/E140-gates/0019-stdout.txt` | exit 0 | `.git/worktrees/_integracao/pt-evidence/preflight-gates/0026-stdout.txt` |
| G9 | exit 0 | `.git/worktrees/E140/pt-evidence/E140-gates/0020-stdout.txt` | exit 0 | `.git/worktrees/_integracao/pt-evidence/preflight-gates/0027-stdout.txt` |
| G10 | exit 0, total 87, skipped 0, failing [] | `.git/worktrees/E140/pt-evidence/E140-gates/0021-stdout.txt` | exit 0, total 87, skipped 0, failing [] | `.git/worktrees/_integracao/pt-evidence/preflight-gates/0028-stdout.txt` |
| G11 | exit 0 | `.git/worktrees/E140/pt-evidence/E140-gates/0022-stdout.txt` | exit 0 | `.git/worktrees/_integracao/pt-evidence/preflight-gates/0029-stdout.txt` |

### Falha

Nenhuma nos dados deste registro.

### Textos cortados deste registro

Os dois itens recebidos têm o mesmo texto, a mesma origem e o mesmo destino das entradas 3 e 4 de "Textos cortados no registro".
