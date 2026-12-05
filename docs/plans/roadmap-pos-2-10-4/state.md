Estratégia v1.4 -- 2026-12-05

<!-- roadmap:now -->
1. Medir a 2.14.0 no cenario fixo: ajustar o arnes e criar a variante. Roda: executor. Aprova: dono (gasto). Depende de: E130, E131.
2. Decidir a estrategia v1.5. Roda: executor. Aprova: dono. Depende de: -.
<!-- /roadmap:now -->
<!-- roadmap:panel -->
| Entregável | Status | Evidência | Próximo passo |
|---|---|---|---|
| E103 | publicado | `docs/plans/pos-2-10-4-E103/spec.md`, `feat/pos-2-10-4-E103`, `e3e07de6`, `82c1935a8e69` | - |
| E104 | publicado | `docs/plans/pos-2-10-4-E104/spec.md`, `feat/pos-2-10-4-E104`, `6a9ff9da`, `9f6c499e`, `82c1935a8e69` | - |
| E105 | medido | `28acf3fd`, `4dd5e51aa700`, `82c1935a` | - |
| E106 | descartado | `DEC-058` | DEC-058 |
| E107 | publicado | `d1973930`, `6f046b83`, `0a1fe607`, `88065945`, `82c1935a8e69` | - |
| E108 | publicado | `98432f11`, `9de5e6d5`, `5a77a9b7`, `82c1935a8e69` | - |
| E109 | publicado | `71fde01f`, `6d052f45`, `2d5f232c`, `82c1935a8e69` | - |
| E110 | publicado | `98432f11`, `9de5e6d5`, `ef79c784`, `82c1935a8e69` | - |
| E111 | publicado | `9ee299f4`, `e75f9634`, `20dc7b0d`, `82c1935a8e69` | - |
| E112 | publicado | `9a959e40`, `29d00c8c`, `712a3f47`, `82c1935a8e69` | - |
| E113 | publicado | `9ee299f4`, `e75f9634`, `74657891`, `82c1935a8e69` | - |
| E114 | publicado | `98432f11`, `9de5e6d5`, `d01dcf40`, `82c1935a8e69` | - |
| E115 | publicado | `9ee299f4`, `9818e2b9`, `28a56a75`, `82c1935a8e69` | - |
| E116 | publicado | `e5692a94`, `abfa3992`, `6a47c629`, `82c1935a8e69` | - |
| E117 | publicado | `docs/plans/pos-2-10-4-E117/spec.md`, `feat/pos-2-10-4-E117`, `de695580`, `82c1935a8e69` | - |
| E118 | publicado | `29e6c7ec`, `82c1935a`, `5bcf6cb5` | - |
| E119 | publicado | `18193f28`, `11ec15e4`, `433c679e`, `4dd5e51a` | - |
| E120 | publicado | `d514ab70`, `e4876d4c`, `7a9c07eb`, `4dd5e51a` | - |
| E121 | medido | `a1f4207c`, `4dd5e51a` | - |
| E122 | publicado | `docs/plans/pos-2-10-4-E122/spec.md`, `f760590c`, `docs/plans/pos-2-10-4-E122/plan.md`, `08ac999b`, `feat/pos-2-10-4-E122`, `73684f1f`, `cff3d7160b5f` | - |
| E123 | publicado | `docs/plans/pos-2-10-4-E123/spec.md`, `f4c4d66f`, `feat/pos-2-10-4-E123`, `d1da3638`, `cff3d7160b5f` | - |
| E124 | publicado | `fcb63dc5`, `feat/pos-2-10-4-E124`, `78e6e91c`, `cff3d7160b5f` | - |
| E125 | publicado | `602d02d9`, `feat/pos-2-10-4-E125`, `c4fa6c23`, `cff3d7160b5f` | AC4/AC5 passaram ao E130 (DEC-051, DEC-059) |
| E126 | publicado | `7696ac94`, `feat/pos-2-10-4-E126`, `1da5f8bc`, `cff3d7160b5f` | - |
| E127 | publicado | `docs/plans/pos-2-10-4-E127/spec.md`, `28a21135`, `docs/plans/pos-2-10-4-E127/plan.md`, `7e88b882`, `feat/pos-2-10-4-E127`, `3d9e2d27`, `cff3d7160b5f` | - |
| E128 | medido | `cff3d716` | - |
| E129 | publicado | `docs/plans/pos-2-10-4-E129/spec.md`, `7e8de91d`, `docs/plans/pos-2-10-4-E129/plan.md`, `299707e2`, `feat/pos-2-10-4-E129`, `8ea1191e`, `cff3d7160b5f` | - |
| E130 | publicado | `docs/plans/pos-2-10-4-E130/spec.md`, `cfadfb7c`, `docs/plans/pos-2-10-4-E130/plan.md`, `87de66d3`, `feat/pos-2-10-4-E130`, `849b821f`, `bc26712d3673` | - |
| E131 | publicado | `docs/plans/pos-2-10-4-E131/spec.md`, `feb44f50`, `docs/plans/pos-2-10-4-E131/plan.md`, `21aabe16`, `feat/pos-2-10-4-E131`, `ed057d81`, `bc26712d3673` | - |
<!-- /roadmap:panel -->
<!-- roadmap:blockers -->
| ID | Bloqueio | Afeta | Desde | Desbloqueia quando |
|---|---|---|---|---|
<!-- /roadmap:blockers -->
<!-- roadmap:pending -->
- (dono) I3 e I6 mudam o gate canônico: só com o dono (DEC-015)
- (executor) Pendências do pós-2.8.0 sem card continuam em docs/plans/roadmap-pos-2-8-0/state.md
- (executor) Não rodar G8 no Windows com testes do WSL em paralelo: rede espelhada divide a porta 48731 do sandbox
- (executor) Teste instável: tools/gate/linux-run.test.mjs, /999/ casa com tempo de execução; corrigir em card próprio
- (executor) implementer.md diz 'full suite once' sem nomear o comando nem a trava; neste repositório a suíte inclui testes que usam a porta fixa do sandbox
- (dono) E111: sonda no Git Bash de uma sessão do Claude Code no Windows (wait-max destacado sobrevive?); até lá o win32 bloqueia como hoje
- (dono) Habilitar measurements.md neste roadmap (files.measurements e null)? O lote do E104 ficou so no log
- (executor) E119: o conselho de reverter commits (roadmap-release.js, doNow de tarefa commitada e plan-frozen-tasks, operator.md) nao faz a tarefa voltar a rodar; corrigir com o texto do workflow
- (executor) E112 residuos: a lista de autorizacoes nao diz se a tarefa ja tem commits; resposta so por titulo repetido entre entregaveis nao tem regra
- (dono) Historico publico: 51b2047 (origin/main) e docs antigos citam projeto privado e caminhos locais; reescrever ou limpar so com o dono. Relatorio de 2026-11-30 segue fora do git
- (executor) Restos de texto: '--page stays for the agy bridge' em flow.test.mjs; ask_question em spec-writer e plan-writer; passo 6 do SKILL.md mostra resumeWith com fingerprint e retomada sem resumeWith nao tem pergunta
- (dono) E119: incluir release-specplan.js no embed --check do G5 (gate canonico, revisao de estrategia)
- (executor) Defeito anterior ao E127: correção do portão final em passo já commitado pode não ser commitada se a execução morrer antes do veredito (a varredura pula review-owed e roda uma vez); pede card próprio
- (executor) Residuos E110/E111: duas corridas raras no capture.mjs (job.json do reapJob; orfao no prune); medir na primeira execucao real se o redirecionamento de stdin ainda casa com as regras em acceptEdits
- (executor) E128: pôr o trailer nos commits de sync e merge do workflow; medir a revisão de spec e plano no agente enxuto com CLAUDE.md ou defeito semeado (gasto novo); preflight-recheck sem execução real
- (executor) Anterior ao E131: o caminho sem transporte ainda lê objetos substituídos (git replace) e uma mudança entre o key e o merge de entrega não é vista; pede card próprio
- (executor) Residuos E123/E124/E126/E127: parada cedo absorveria estrategia na pasta do roadmap; doNow impreciso; commit sem assunto grava HEAD; coordinator.js folga 449; config.md e ponteiro do CLAUDE.md; medir o '23 agentes, 250 mil tokens' dos docs
- (dono) DEC-018, tabela de roteamento: N24, adoção do N19 e esforço do revisor no Leve; esforço da revisão do card no Leve; Pesado herda o plan-author em sonnet; esforço do task-reviewer no modo Agent
- (executor) 2.14.0 sem lote pago: arnês task-review/lentes-semeadas roda lentes em série, sem quality-restricted1; falta variante que pare depois da revisão final (parada-retomada não alcança o E131); gasto pede o dono
- (user) approve strategy v1.5: fase de backlog cumprida; E130 e E131 saíram na 2.14.0 sem o lote que o critério de entrada e os riscos dos cards pedem (DEC-060, DEC-062)
<!-- /roadmap:pending -->
<!-- roadmap:inflight -->
| Branch | Tipo | Nota |
|---|---|---|
| release/pos-2.10.4 | viva | release branch |
| volta/productivity-tools-2.11.1 | viva | branch de volta local, sem push |
| volta/productivity-tools-2.12.1 | viva | volta da 2.12.0, local |
| volta/productivity-tools-2.13.1 | viva | volta da 2.13.0, no remoto |
| volta/productivity-tools-2.14.1 | viva | volta da 2.14.0, no remoto |
<!-- /roadmap:inflight -->
<!-- roadmap:releases -->
| Pacote | Entregáveis | Estado | SHA carimbado | Data | Ambiente |
|---|---|---|---|---|---|
| productivity-tools 2.11.0 (tag productivity-tools--v2.11.0) | E103 E104 E107 E108 E109 E110 E111 E112 E113 E114 E115 E116 E117 E118 | publicado; sem lote pago; cache 2.11.0 igual ao commit, so .in_use a mais; volta 021e212b (2.11.1) | `82c1935a` | 2026-12-04 | marketplace claude-play |
| productivity-tools 2.12.0 (tag productivity-tools--v2.12.0) | E119 E120 | publicado; sem execucao real ainda; cache 2.12.0 igual a tag, so .in_use a mais; volta 603c92e2 (2.12.1) | `4dd5e51a` | 2026-12-04 | marketplace claude-play |
| tools do E105 na tag productivity-tools--v2.11.0 | E105 | arnes da sonda ja na tag; E105 so mexe em tools, sem mudanca no plugin | `82c1935a` | 2026-12-04 | repositorio claude-play |
| publicacao 2.12.0 (E121) | E121 | publicada e medida no cenario fixo; a trava de gasto do E121 fica so na release | `4dd5e51a` | 2026-12-04 | marketplace claude-play |
| productivity-tools 2.13.0 (tag productivity-tools--v2.13.0) | E122 E123 E124 E125 E126 E127 E129 E128 | publicada; medida no cenario fixo antes de publicar; E125 sem AC4 e AC5; volta fc990c1f (2.13.1) | `cff3d716` | 2026-12-05 | marketplace claude-play |
| productivity-tools 2.14.0 (tag productivity-tools--v2.14.0) | E130 E131 | publicada sem lote pago (DEC-062); sem execucao real ainda; volta 788df4a6 (2.14.1) | `bc26712d` | 2026-12-05 | marketplace claude-play |
<!-- /roadmap:releases -->
<!-- roadmap:donot -->
- Não mudar roadmap-release.js, coordinator.js nem lib embutida antes de E119 (DEC-020)
- Não portar nem manter o agy, nem rodar o CLI agy (DEC-002)
- Não avaliar o context-mode (DEC-029)
- Não publicar, dar push nem tag sem o dono em pessoa (DEC-015)
<!-- /roadmap:donot -->
