Estratégia v1.1 -- 2026-12-07

<!-- roadmap:now -->
1. Executar a peça 1 do E132 (T0.3): destino das 10 pendências antigas só pela CLI, ratificação da decisão 015 da pasta antiga (DEC-007) e pendências desta pasta na forma da DEC-011. Runs: executor. Approves: revisão da tarefa. Depends on: -.
2. Começar o E133 pela T1.5 (série de run-batch.mjs). Runs: executor. Approves: revisão por tarefa. Depends on: -.
3. Começar o E135 pela T2.1; o E136 pode andar em paralelo. Runs: executor. Approves: revisão por tarefa. Depends on: -.
4. E139 depois da peça 1 do E132, com a peça 3 numa sessão no Windows. Runs: executor. Approves: revisão por tarefa. Depends on: E132.
5. Decidir BLQ-1 (gasto do lote e cópia do token). Runs: dono. Approves: dono. Depends on: -.
<!-- /roadmap:now -->
<!-- roadmap:panel -->
| Entregável | Status | Evidência | Próximo passo |
|---|---|---|---|
| E132 | na-branch | `docs/plans/pos-2-15-0-E132/spec.md`, `docs/plans/pos-2-15-0-E132/plan.md`, `2470f312ebeb7794d331b5df9745853f7ecf822b` | E132: seguir o fluxo do release após na-branch |
| E133 | na-branch | `docs/plans/pos-2-15-0-E133/spec.md`, `docs/plans/pos-2-15-0-E133/plan.md`, `5217aeeb78a7b7084784a1c245e7e1f072809043` | E133: seguir o fluxo do release após na-branch |
| E134 | na-branch | `docs/plans/pos-2-15-0-E134/spec.md`, `docs/plans/pos-2-15-0-E134/plan.md`, `c15b3efc0ae723848796b796ec391c957d7dcf01` | E134: seguir o fluxo do release após na-branch |
| E135 | na-branch | `docs/plans/pos-2-15-0-E135/spec.md`, `docs/plans/pos-2-15-0-E135/plan.md`, `4a307f09172793f0f8cd7a968ab88801f64dfdeb` | E135: seguir o fluxo do release após na-branch |
| E136 | na-branch | `docs/plans/pos-2-15-0-E136/spec.md`, `docs/plans/pos-2-15-0-E136/plan.md`, `003387db081cd830d422e7256f16a1647ed4f653` | E136: seguir o fluxo do release após na-branch |
| E137 | na-branch | `docs/plans/pos-2-15-0-E137/spec.md`, `docs/plans/pos-2-15-0-E137/plan.md`, `156998e11217d7f93c44278618090baa106713b8` | E137: seguir o fluxo do release após na-branch |
| E138 | na-branch | `docs/plans/pos-2-15-0-E138/spec.md`, `docs/plans/pos-2-15-0-E138/plan.md`, `6f5f11263b1c059de620c1c0e050d31ee655d406` | E138: seguir o fluxo do release após na-branch |
| E139 | na-branch | `docs/plans/pos-2-15-0-E139/spec.md`, `docs/plans/pos-2-15-0-E139/plan.md`, `c0ce9fce620bf22d73fda6e8db34914b6c4537c2` | E139: seguir o fluxo do release após na-branch |
| E140 | na-branch | `docs/plans/pos-2-15-0-E140/spec.md`, `docs/plans/pos-2-15-0-E140/plan.md`, `3adef9f37702cc31193872c1a13f79ecc8a38668` | E140: seguir o fluxo do release após na-branch |
| E141 | bloqueado (BLQ-1) | - | BLQ-1 |
| E142 | na-branch | `docs/plans/pos-2-15-0-E142/spec.md`, `docs/plans/pos-2-15-0-E142/plan.md`, `be0c5f8733189296eea93d40179f1eb745cbd69b` | E142: seguir o fluxo do release após na-branch |
<!-- /roadmap:panel -->
<!-- roadmap:blockers -->
| ID | Bloqueio | Afeta | Desde | Desbloqueia quando |
|---|---|---|---|---|
| BLQ-1 | Autorização do dono em pessoa para o gasto do lote de confirmação e a cópia do token (DEC-004) | E141 | 2026-12-07 | o dono registra decisão com o SHA da candidata e o teto; restaura E141 para nao-iniciado |
<!-- /roadmap:blockers -->
<!-- roadmap:pending -->
- (dono) Merge no main, tag, push e publicação da 2.15.2, só em pessoa
- (dono) omitClaudeMd nos 5 agentes: reabrir quando um cenário medir qualidade (DEC-003)
- (dono) Depois do merge, registrar no log.md de docs/plans/roadmap-pos-2-15-0/, no alvo release/pos-2.15.0, a linha do resultado da pesquisa pela CLI do roadmap-tracker (roadmap.mjs log --deliverable E136 --what 'includeCoAuthoredBy [...] texto completo em docs/plans/pos-2-15-0-E136/reviews.md
- (dono) Se a leitura de includeCoAuthoredBy entrar, escolher o número da candidata entre 2.15.2 e 2.16.0.
- (dono) H2: choose the candidate version, 2.15.2 or 2.16.0, because the preflight now reads includeCoAuthoredBy (new, compatible behavior).
- (dono) H1: after the merge, record on release/pos-2.15.0, with the roadmap-tracker CLI, the log line 'includeCoAuthoredBy vale: https://code.claude.com/docs/en/settings-reference' for deliverable E136.
- (dono) E138: critério AC3 sem evidência automática (human)
- (dono) Qualquer mudança de teto de tamanho dos workflows (REQ 057 de roadmap-correcoes-p0-p3); esta versão não sobe teto.
- (executor) Anotar no próximo relatório de lote a mudança de classifyRole (D12, REQ 030 de roadmap-correcoes-p0-p3); cumpre-se no relatório do lote do E141; sem lote, continua pendente.
- (dono) Revisor de tarefa em sonnet (REQ 035 de roadmap-correcoes-p0-p3): adiado até um lote pago com --seed-defect financiado (DEC-008).
- (executor) Testes instáveis no Windows (G8): EADDRINUSE: causa desconhecida (o teste do make-sandbox já usa a trava); EPERM: gravação do rastreador sem nova tentativa; T3.4 e T3.5 (E139).
- (dono) Confirmação limpa do custo da 2.15.0 com --work em /tmp: 3 execuções, cerca de US$ 15 a 17,5 (teto de cerca de US$ 22), com entrada no lote-gate, decisão do dono e token (DEC-004); a trava do run-batch contra --work com CLAUDE.md em ancestral já está integrada pelo E133.
- (dono) Risco do orçamento por fase do lote: até 91% / 89% da fase (medido com o bloco injetado); mantém 2,00 / 3,00 / 2,00 e revê se o lote novo passar de 85% numa fase (DEC-006).
- (executor) Seguimento da T2.2 (E135): adotar o mesmo auxiliar da correção nos outros laços de repetição (askRemoved, readSlices, rereadMeasure, recheck do preflight, readSlices do release-specplan) se um caso de resposta prematura aparecer.
- (executor) preflight não lê attribution: false (só attribution.commit e attribution.pr); ver docs/plans/pos-2-15-0-E136/coautoria.md.
- (dono) H1: decide the conflict between the E132 card (add-pending in the new roadmap folder) and the rule that delivery branches do not edit it, then apply or authorize the nine add-pending calls on release/pos-2.15.0 with the texts and owners in plan.md.
- (dono) Abrir uma sessão no Windows (Git Bash) sobre release/pos-2.15.0 já com o E139, seguir o roteiro docs/plans/pos-2-15-0-E139/investigacao-eaddrinuse.md por até meio dia, sozinha (sem G1, G7 nem lote pago), e registrar o resultado no [...] texto completo em docs/plans/pos-2-15-0-E139/reviews.md
- (dono) H1: session on Windows (Git Bash) on release/pos-2.15.0 with E139 merged, following docs/plans/pos-2-15-0-E139/investigacao-eaddrinuse.md for up to half a day, then recording the result with the roadmap CLI.
- (dono) E139: critério AC3 sem evidência automática (human)
- (dono) Sessão no Git Bash do Windows que roda G8 na candidata (ponta da feat/E140) e na volta, sozinha (sem G1, G7 nem lote pago), e confere os registros de G7, G8, veredito e varredura em portoes.md.
- (dono) Peça 5 em pessoa: levar a volta a descender da ponta da release, merge --ff-only no main, tag anotada productivity-tools--v2.15.2, push atômico de main, tag e volta, push da release, atualização do cache, comparação com git archive da tag e registro com release, log e set-status.
- (dono) Antes de publicar, sessão em opus com effort high que lê git diff productivity-tools--v2.15.0..feat/E140 inteiro e grava em portoes.md o veredito publicar ou não publicar, com o SHA revisado.
- (dono) Antes de publicar, decidir o achado da varredura de privacidade: caminho pessoal da pasta home em linhas adicionadas de docs/ (candidata e volta). Publicar como está ou pedir outro tratamento.
- (dono) E140: critério AC7 sem evidência automática (human)
- (dono) E140: critério AC8 sem evidência automática (human)
<!-- /roadmap:pending -->
<!-- roadmap:inflight -->
| Branch | Tipo | Nota |
|---|---|---|
<!-- /roadmap:inflight -->
<!-- roadmap:donot -->
- Não rodar run-batch.mjs, run-baseline.mjs, run-trigger.mjs, sonda-*.mjs nem claude -p antes de BLQ-1 fechar (BLQ-1)
- Não editar coordinator.js nesta versão (DEC-007)
<!-- /roadmap:donot -->
