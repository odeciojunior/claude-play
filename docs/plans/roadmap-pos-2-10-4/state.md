Estratégia v1.3 -- 2026-12-04

<!-- roadmap:now -->
1. Dono: publicar a 2.11.0 pelo roteiro docs/plans/pos-2-10-4-E118/publicacao.md
2. Depois da publicacao: registrar, integrar a spec do E119 e escrever o plano dele
3. Dono: BLQ-2 (login em pessoa) destrava o E105
<!-- /roadmap:now -->
<!-- roadmap:panel -->
| Entregável | Status | Evidência | Próximo passo |
|---|---|---|---|
| E103 | na-branch | `docs/plans/pos-2-10-4-E103/spec.md`, `feat/pos-2-10-4-E103`, `e3e07de6` | na release/pos-2.10.4; integra na main na publicação da 2.11.0 (E118) |
| E104 | na-branch | `docs/plans/pos-2-10-4-E104/spec.md`, `feat/pos-2-10-4-E104`, `6a9ff9da`, `9f6c499e` | publicar no E118 |
| E105 | bloqueado (BLQ-2) | `28acf3fd` | arnes na release; sessoes pagas so depois do login do dono (BLQ-2) |
| E106 | bloqueado (BLQ-1) | - | BLQ-1 |
| E107 | na-branch | `d1973930`, `6f046b83`, `0a1fe607`, `88065945` | publicacao no E118 |
| E108 | na-branch | `98432f11`, `9de5e6d5`, `5a77a9b7` | na release/pos-2.10.4; integra na main na publicação da 2.11.0 (E118) |
| E109 | na-branch | `71fde01f`, `6d052f45`, `2d5f232c` | publicar no E118 |
| E110 | na-branch | `98432f11`, `9de5e6d5`, `ef79c784` | na release/pos-2.10.4; integra na main na publicação da 2.11.0 (E118) |
| E111 | na-branch | `9ee299f4`, `e75f9634`, `20dc7b0d` | publicacao no E118 |
| E112 | na-branch | `9a959e40`, `29d00c8c`, `712a3f47` | publicacao no E118 |
| E113 | na-branch | `9ee299f4`, `e75f9634`, `74657891` | publicacao no E118 |
| E114 | na-branch | `98432f11`, `9de5e6d5`, `d01dcf40` | na release/pos-2.10.4; aviso de entregas em andamento entra na nota da 2.11.0 (E118) |
| E115 | na-branch | `9ee299f4`, `9818e2b9`, `28a56a75` | publicacao no E118 |
| E116 | na-branch | `e5692a94`, `abfa3992`, `6a47c629` | publicacao no E118 |
| E117 | na-branch | `docs/plans/pos-2-10-4-E117/spec.md`, `feat/pos-2-10-4-E117`, `de695580` | na release/pos-2.10.4; integra na main na publicação da 2.11.0 (E118) |
| E118 | na-branch | `29e6c7ec`, `82c1935a`, `5bcf6cb5` | publicacao so com o dono, pelo roteiro docs/plans/pos-2-10-4-E118/publicacao.md |
| E119 | spec | `18193f28` | plano na branch dele; integrar spec e plano e implementar so depois da 2.11.0 publicada (DEC-022, DEC-034) |
| E120 | nao-iniciado | - | - |
| E121 | nao-iniciado | - | - |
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
- (dono) Push, tag e publicação de cada versão e das voltas pedem autorização em pessoa (DEC-015, DEC-021)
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
| fix/pos-2-10-4-E118 | viva | rodada de correcao da revisao Release |
| feat/pos-2-10-4-E119 | viva | so a spec, sem integrar antes da 2.11.0 |
| volta/productivity-tools-2.11.1 | viva | branch de volta local, sem push |
<!-- /roadmap:inflight -->
<!-- roadmap:donot -->
- Não mudar roadmap-release.js, coordinator.js nem lib embutida antes de E119 (DEC-020)
- Não portar nem manter o agy, nem rodar o CLI agy (DEC-002)
- Não avaliar o context-mode (DEC-029)
- Não publicar, dar push nem tag sem o dono em pessoa (DEC-015)
<!-- /roadmap:donot -->
