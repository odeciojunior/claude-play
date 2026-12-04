Estratégia v1.3 -- 2026-12-04

<!-- roadmap:now -->
1. Dono: autorizar a publicacao da 2.12.0 (roteiro em pos-2-10-4-E121/publicacao.md)
2. Dono: gasto (ate US$ 12) e login do cenario fixo
3. Dono: BLQ-2 (login em pessoa) destrava o E105
<!-- /roadmap:now -->
<!-- roadmap:panel -->
| Entregável | Status | Evidência | Próximo passo |
|---|---|---|---|
| E103 | publicado | `docs/plans/pos-2-10-4-E103/spec.md`, `feat/pos-2-10-4-E103`, `e3e07de6`, `82c1935a8e69` | - |
| E104 | publicado | `docs/plans/pos-2-10-4-E104/spec.md`, `feat/pos-2-10-4-E104`, `6a9ff9da`, `9f6c499e`, `82c1935a8e69` | - |
| E105 | bloqueado (BLQ-2) | `28acf3fd` | arnes na release; sessoes pagas so depois do login do dono (BLQ-2) |
| E106 | bloqueado (BLQ-1) | - | BLQ-1 |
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
| E119 | na-branch | `18193f28`, `11ec15e4`, `433c679e` | na release/pos-2.10.4; publica na 2.12.0 (E121) |
| E120 | na-branch | `d514ab70`, `e4876d4c`, `7a9c07eb` | na release/pos-2.10.4; publica na 2.12.0 (E121) |
| E121 | executando | `a1f4207c` | revisao e gates da candidata 2.12.0; publicacao e gasto so com o dono |
| E122 | nao-iniciado | - | - |
| E123 | nao-iniciado | - | - |
| E124 | nao-iniciado | - | - |
| E125 | nao-iniciado | - | - |
| E126 | nao-iniciado | - | - |
| E127 | nao-iniciado | - | - |
| E128 | nao-iniciado | - | - |
| E129 | nao-iniciado | - | - |
<!-- /roadmap:panel -->
<!-- roadmap:blockers -->
| ID | Bloqueio | Afeta | Desde | Desbloqueia quando |
|---|---|---|---|---|
| BLQ-1 | I1 suspenso com a execução no WSL (DEC-028) | E106 | 2026-12-04 | o coletor medir que o preparo do linux-run pesa no WSL; restores E106 to nao-iniciado; restaura E106 para nao-iniciado |
| BLQ-2 | H1: login da configuracao descartavel da sonda do prefixo, so o dono (a copia de token autorizada pelo DEC-032 nao se estende a este card) | E105 | 2026-12-04 | o dono fizer o login em pessoa na configuracao descartavel; restores E105 to executando; restaura E105 para executando |
<!-- /roadmap:blockers -->
<!-- roadmap:pending -->
- (dono) I3 e I6 mudam o gate canônico: só com o dono (DEC-015)
- (dono) N24, esforço do revisor no nível Leve e adoção do N19 mexem na tabela de roteamento (DEC-018)
- (executor) Cenário fixo depois da 2.12.0 (até US$ 12) e lote da 2.13.0 (até US$ 18) pedem DEC de gasto (SRC-02)
- (executor) Decidir o teto do coordinator.js antes de card da 2.13.0 que o cresça (DEC-010)
- (executor) DEC do delegado confirma, na integração do N13a, que o gatilho de lote não se aplica (DEC-017)
- (executor) Pendências do pós-2.8.0 sem card continuam em docs/plans/roadmap-pos-2-8-0/state.md
- (executor) Não rodar G8 no Windows com testes do WSL em paralelo: rede espelhada divide a porta 48731 do sandbox
- (executor) Teste instável: tools/gate/linux-run.test.mjs, /999/ casa com tempo de execução; corrigir em card próprio
- (executor) implementer.md diz 'full suite once' sem nomear o comando nem a trava; neste repositório a suíte inclui testes que usam a porta fixa do sandbox
- (dono) E111: sonda no Git Bash de uma sessão do Claude Code no Windows (wait-max destacado sobrevive?); até lá o win32 bloqueia como hoje
- (dono) E109 (DEC-018, tabela de roteamento): esforço da revisão do card no nível Leve; Pesado herda o plan-author em sonnet; esforço do task-reviewer no modo Agent
- (dono) Habilitar measurements.md neste roadmap (files.measurements e null)? O lote do E104 ficou so no log
- (dono) E105 (BLQ-2): fazer o login em pessoa na configuracao descartavel para a sonda do prefixo; roteiro em tools/measure/sonda-e105-prefixo.md
- (executor) E119: o conselho de reverter commits (roadmap-release.js, doNow de tarefa commitada e plan-frozen-tasks, operator.md) nao faz a tarefa voltar a rodar; corrigir com o texto do workflow
- (executor) E112 residuos: a lista de autorizacoes nao diz se a tarefa ja tem commits; resposta so por titulo repetido entre entregaveis nao tem regra
- (executor) E111: duas corridas raras no capture.mjs (trabalhador lento regrava job.json sem o estado do reapJob; prune entre o spawn e o registro do comando deixa orfao)
- (executor) E110: medir na primeira execucao real da 2.11.0 se o redirecionamento de stdin ainda casa com as regras de permissao em acceptEdits
- (dono) Historico publico: 51b2047 (origin/main) e docs antigos citam projeto privado e caminhos locais; reescrever ou limpar so com o dono. Relatorio de 2026-11-30 segue fora do git
- (executor) Restos de texto: '--page stays for the agy bridge' em flow.test.mjs; ask_question em spec-writer e plan-writer; passo 6 do SKILL.md mostra resumeWith com fingerprint e retomada sem resumeWith nao tem pergunta
- (dono) E119: incluir release-specplan.js no embed --check do G5 (gate canonico, revisao de estrategia)
<!-- /roadmap:pending -->
<!-- roadmap:inflight -->
| Branch | Tipo | Nota |
|---|---|---|
| feat/pos-2-10-4-E104 | viva | - |
| feat/pos-2-10-4-E117 | viva | - |
| feat/pos-2-10-4-E103 | viva | - |
| release/pos-2.10.4 | viva | release branch |
| feat/pos-2-10-4-E108 | viva | E108 em execução |
| feat/pos-2-10-4-E110 | viva | E110 em execução |
| feat/pos-2-10-4-E114 | viva | E114 em execução |
| feat/pos-2-10-4-E109 | viva | E109 em execução |
| feat/pos-2-10-4-E115 | viva | E115 em execução |
| feat/pos-2-10-4-E111 | viva | E111 em execução |
| feat/pos-2-10-4-E113 | viva | E113 em execução |
| feat/pos-2-10-4-E107 | viva | E107 em execucao |
| feat/pos-2-10-4-E112 | viva | E112 em execucao |
| feat/pos-2-10-4-E105 | viva | arnes integrado; sessoes pagas bloqueadas por BLQ-2 |
| feat/pos-2-10-4-E116 | viva | E116 em execucao |
| feat/pos-2-10-4-E119 | viva | so a spec, sem integrar antes da 2.11.0 |
| volta/productivity-tools-2.11.1 | viva | branch de volta local, sem push |
| feat/pos-2-10-4-E120 | viva | spec em escrita |
| volta/productivity-tools-2.12.1 | viva | volta da 2.12.0, local |
<!-- /roadmap:inflight -->
<!-- roadmap:releases -->
| Pacote | Entregáveis | Estado | SHA carimbado | Data | Ambiente |
|---|---|---|---|---|---|
| productivity-tools 2.11.0 (tag productivity-tools--v2.11.0) | E103 E104 E107 E108 E109 E110 E111 E112 E113 E114 E115 E116 E117 E118 | publicado; sem lote pago; cache 2.11.0 igual ao commit, so .in_use a mais; volta 021e212b (2.11.1) | `82c1935a` | 2026-12-04 | marketplace claude-play |
<!-- /roadmap:releases -->
<!-- roadmap:donot -->
- Não mudar roadmap-release.js, coordinator.js nem lib embutida antes de E119 (DEC-020)
- Não portar nem manter o agy, nem rodar o CLI agy (DEC-002)
- Não avaliar o context-mode (DEC-029)
- Não publicar, dar push nem tag sem o dono em pessoa (DEC-015)
<!-- /roadmap:donot -->
