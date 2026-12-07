# Requisitos

<!-- roadmap:requirements -->
| ID | Requisito | Tipo | Fontes | Entregáveis | Cobertura |
|---|---|---|---|---|---|
| REQ-001 | As 10 pendências do state.md antigo recebem destino só pela CLI do rastreador (drop-pending com --what na pasta antiga) e o bloco pending antigo fica com 0 itens (T0.3; D1, D4, D5) | data | SRC-01, SRC-04, DEC-002 | E132 | coberto |
| REQ-002 | O now da pasta antiga fica com um único item que aponta para esta pasta (T0.3) | data | SRC-01, SRC-04 | E132 | coberto |
| REQ-003 | Esta pasta recebe pela CLI as pendências migradas com o texto corrigido de SRC-01 (US$ 15 a 17,5 com teto de cerca de US$ 22; causa do G8 corrigida) e ids antigos na forma da DEC-011 (T0.3) | data | SRC-01, SRC-04, DEC-011 | E132 | coberto |
| REQ-004 | Esta pasta recebe pela CLI o risco de orçamento por fase 91% / 89% (T0.3; P2) | data | SRC-01, DEC-006 | E132 | coberto |
| REQ-005 | Esta pasta recebe pela CLI a pendência de seguimento da T2.2: adotar o auxiliar nos outros laços de repetição se um caso aparecer (T0.3; P3) | data | SRC-01 | E132 | coberto |
| REQ-006 | A decisão 015 da pasta roadmap-correcoes-p0-p3 é ratificada pela CLI naquela pasta, com registro que diz que a decisão foi delegada ao opus (4e; D4) | data | SRC-01, SRC-05, DEC-007 | E132 | coberto |
| REQ-007 | A nota da 2.15.0 ganha uma seção Errata datada dizendo que o lote mudou BATCHES (teto do lote de 21 para 22), sem alterar a frase original (T4.1; D2) | functional | SRC-01, SRC-03 | E132 | coberto |
| REQ-008 | O relatório da investigação corrige script-runner (40) para 41 na tabela da execução 1 da 2.15.0 (T4.2; D3) | functional | SRC-01, SRC-02 | E132 | coberto |
| REQ-009 | O relatório da investigação ganha um adendo datado com os números do inventário (turnos de review-log, mecânica da resposta prematura [R] com o método, desconto da leitura parcial da 2.14.0), sem caminhos nem ids de sessão (T4.2; D7) | functional | SRC-01, SRC-02 | E132 | coberto |
| REQ-010 | run-batch.mjs deixa de aceitar o literal antigo de final-review em STAGE_CALL (T1.5; M6) | functional | SRC-01, SRC-04 | E133 | coberto |
| REQ-011 | aggregate.json registra seedDefect (quando dado) e withClaudeMd (booleano) (T1.4; M5) | data | SRC-01, SRC-03, SRC-04 | E133 | coberto |
| REQ-012 | run-batch.mjs recusa com UsageError (saída 2), antes de qualquer chamada paga, um --work com CLAUDE.md ou .claude/CLAUDE.md nele ou em ancestral, citando só nome e profundidade (T1.1; M3, M1) | functional | SRC-01, SRC-02, SRC-08 | E133 | coberto |
| REQ-013 | A soma dos contextos com anexo instructions de um lote vai para aggregate.instructionsContexts (T1.2; M4, M1) | measurement | SRC-01, SRC-02 | E134 | coberto |
| REQ-014 | lote-gate.mjs manda parar quando instructionsContexts > 0 e withClaudeMd não é true, em qualquer entrada de BATCHES, só acrescentando motivos de parada (T1.3; M4) | constraint | SRC-01, SRC-09 | E134 | coberto |
| REQ-015 | O laço de espera de run-batch.mjs confere a branch com git rev-parse --verify -q antes do git log (T1.6; M7; opcional, primeiro corte) | functional | SRC-01 | E134 | coberto |
| REQ-016 | .claude/rules/measure.md cita a trava de --work e o contador instructionsContexts (T1.7; M3, M4) | functional | SRC-01, SRC-08 | E134 | coberto |
| REQ-017 | .claude/rules/measure.md troca about 13% por about 13% of the corrected baseline (US$ 0.673 of 5.016) (T1.7; D6) | functional | SRC-01, SRC-02, SRC-08 | E134 | coberto |
| REQ-018 | release-shared.mjs exporta o predicado da resposta prematura ({exit:-1, stdout:''}) e a constante curta de correção, com embeds regenerados (T2.1; P3, P3a opção 1) | functional | SRC-01 | E135 | coberto |
| REQ-019 | Em recordStatus do roadmap-release.js, a tentativa seguinte a uma resposta prematura recebe a correção no parâmetro extra, sem mudar a escada de modelos (T2.2; P3a) | functional | SRC-01 | E135 | coberto |
| REQ-020 | O SKILL.md do roadmap-release manda ler o operator.md por seção, crescendo no máximo 300 bytes (T2.5; P1) | functional | SRC-01, SRC-02, DEC-005 | E136 | coberto |
| REQ-021 | O README do productivity-tools apresenta workflow-status.mjs como ferramenta só de leitura (T3.7; P16) | functional | SRC-01 | E136 | coberto |
| REQ-022 | Quando a checagem de reviewLogs é omitida por passar do CMD_CAP, o resultado diz isso; CMD_CAP não muda (T3.3; P8) | functional | SRC-01 | E137 | coberto |
| REQ-023 | Entrada humana e critério sem evidência que nomeiam o mesmo critério geram uma só linha de pendência no registro de docs (T3.1; P6) | functional | SRC-01 | E137 | coberto |
| REQ-024 | Só um DEC que existe de fato desliga a parada por decisão na revisão final, dentro da regra de corte de SRC-01 (T3.2 parte a; P7) | functional | SRC-01 | E138 | coberto |
| REQ-025 | STAGE_CALL do arnês aceita o literal novo de final-review e recusa o da 2.15.0 (T3.2 parte b; M6) | functional | SRC-01 | E138 | coberto |
| REQ-026 | A gravação do rastreador repete até 3 vezes com espera curta quando o erro é EPERM, EBUSY ou EACCES (T3.4; P9) | non-functional | SRC-01, SRC-04 | E139 | coberto |
| REQ-027 | O G5 de docs/plans/pos-2-10-4-pre-merge-gates.json lista os 5 alvos de embed (T3.6; P11) | constraint | SRC-01, SRC-08 | E139 | coberto |
| REQ-028 | .claude/rules/release.md perde a frase the gates file lists 4 (T3.6; P11) | constraint | SRC-01, SRC-08 | E139 | coberto |
| REQ-029 | O EADDRINUSE do G8 é investigado com prazo de meio dia numa sessão no Windows e o resultado vai ao log desta pasta pela CLI, sem mudar o teste do sandbox (T3.5; P10) | measurement | SRC-01, SRC-03, SRC-08 | E139 | coberto |
| REQ-030 | A validade de includeCoAuthoredBy: false é conferida na documentação oficial do Claude Code, com a fonte registrada (T3.8; P17) | functional | SRC-01 | E136 | coberto |
| REQ-031 | Só se a chave valer, preflight.mjs devolve trailerDisabled: true para includeCoAuthoredBy: false (T3.8; P17) | functional | SRC-01 | E136 | coberto |
| REQ-032 | .claude/rules/workflows-and-lib.md traz os tamanhos LF medidos de roadmap-release.js e release-specplan.js na candidata, mantendo 286,500 e 95,000 (T4.3; P12, D8) | functional | SRC-01, SRC-03 | E140 | coberto |
| REQ-033 | Nenhum teto sobe: roadmap-release.js até 255.000, release-specplan.js até 120.000, coordinator.js até 95.000 LF (SRC-01 critério 5) | constraint | SRC-01, SRC-03, SRC-08 | E135, E137, E138, E140 | coberto |
| REQ-034 | Nenhuma tarefa edita coordinator.js (SRC-01 critério 5) | constraint | SRC-01, DEC-007 | E140 | coberto |
| REQ-035 | Meta interna: a candidata termina com folga de pelo menos 15.000 em roadmap-release.js (SRC-01 critério 5) | constraint | SRC-01 | E140 | coberto |
| REQ-036 | Cada tarefa de código tem um teste novo, nomeado com o prefixo pos-2.15.0 e o id da tarefa, que falha antes e passa depois (SRC-01 critério 1) | constraint | SRC-01 | E133, E134, E135, E136, E137, E138, E139 | coberto |
| REQ-037 | Cada tarefa de documentação tem uma conferência determinística (grep ou comando com código de saída) (SRC-01 critério 1) | constraint | SRC-01 | E132, E134, E136, E139 | coberto |
| REQ-038 | Nenhuma tarefa roda run-batch.mjs, run-baseline.mjs, run-trigger.mjs, sonda-*.mjs nem claude -p (SRC-01 seção 2) | constraint | SRC-01, SRC-08 | E133, E134, E141 | coberto |
| REQ-039 | Testes que usam a porta 48731 nunca rodam no WSL, no Docker (G7) e no Windows ao mesmo tempo (SRC-01 seção 2) | constraint | SRC-01, SRC-08 | E133, E134, E139, E141 | coberto |
| REQ-040 | Nenhuma mudança de versão em branch de tarefa (SRC-01 seção 2) | constraint | SRC-01, SRC-08 | E140 | coberto |
| REQ-041 | A candidata é 2.15.2 nos três lugares: plugin.json, tabela do README.md raiz e asserção de flow.test.mjs (SRC-01 seção 6) | constraint | SRC-01, SRC-08 | E140 | coberto |
| REQ-042 | A volta é volta/productivity-tools-2.15.3, com o conteúdo da 2.15.0 e só o número da versão diferente (SRC-01 seção 6) | constraint | SRC-01, SRC-08 | E140 | coberto |
| REQ-043 | G2 a G8 e embed.mjs --check nos 5 alvos verdes na candidata e na volta (SRC-01 critério 6) | non-functional | SRC-01, SRC-08 | E140 | coberto |
| REQ-044 | Revisão opus/high da candidata inteira com veredito publicar (SRC-01 critério 6) | non-functional | SRC-01, SRC-08 | E140 | coberto |
| REQ-045 | Varredura de privacidade das linhas adicionadas sem achados antes de qualquer push (SRC-01 seção 6) | non-functional | SRC-01, SRC-08 | E140 | coberto |
| REQ-046 | Merge no main, tag, push e publicação só com o dono em pessoa (4f) | constraint | SRC-01, SRC-08 | E140 | coberto |
| REQ-047 | Entrada nova em BATCHES, indexada pelo id do cartão do lote e fora dos ids já usados, com os limites do lote anterior, origins com user e requireInstructionsCount, e seus testes (T5.1; M8) | measurement | SRC-01, SRC-09, DEC-006 | E141 | coberto |
| REQ-048 | Lote pago de confirmação de 3 execuções com --work em /tmp, só depois de autorização do dono em pessoa com SHA e teto (SRC-01 seção 5; M2, P2) | measurement | SRC-01, SRC-02, DEC-004 | E141 | coberto |
| REQ-049 | O relatório do lote anota a mudança de classifyRole (D12; REQ 030 de roadmap-correcoes-p0-p3) | measurement | SRC-01, SRC-06 | E141 | coberto |
| REQ-050 | Propostas estruturais da outra análise: motor pt-engine.mjs, hooks/hooks.json de guardrails, execução headless com --bare, paralelismo dentro de uma entrega (P14, P15) | functional | SRC-01, SRC-05 | - | fora-de-escopo: estimativas nunca medidas; parte contraria decisões anteriores (remoção de scripts sem portão, paralelismo desligado até medir); no máximo estudo separado |
| REQ-051 | Remover CMD_CAP, SLICE_BYTES, MAX_COPY_BYTES, o Atomics.wait e o treeHashOf duplo do capture.mjs (P13) | functional | SRC-01, SRC-07 | - | fora-de-escopo: resto do item P2.3, devolvido ao caminho síncrono no roadmap anterior; só num roadmap próprio com G8 no Windows e portão real |
| REQ-052 | hooks no frontmatter do script-runner | constraint | SRC-01 | - | fora-de-escopo: inválido: agentes de plugin ignoram a chave e o lint-plugin.mjs reprova; um hooks.json do plugin valeria para toda sessão do usuário |
| REQ-053 | omitClaudeMd em task-reviewer, spec-author, plan-author, final-reviewer e implementer (P4) | functional | SRC-01, DEC-003 | - | fora-de-escopo: não é regressão; risco de qualidade não medido; mantido como está (DEC-003) |
| REQ-054 | Revisor de tarefa em modelo mais barato / routedReview (P5; REQ 035 de roadmap-correcoes-p0-p3) | functional | SRC-01, SRC-06, DEC-008 | - | fora-de-escopo: adiado até lote com --seed-defect financiado (DEC-008) |
| REQ-055 | Dividir o operator.md em partes | functional | SRC-01, DEC-005 | - | fora-de-escopo: muitos testes fixam o texto; primeiro a orientação de leitura (DEC-005) |
| REQ-056 | Subir qualquer teto de tamanho ou orçamento de fase (REQ 057 de roadmap-correcoes-p0-p3; 4d) | constraint | SRC-01, SRC-06, DEC-006 | - | fora-de-escopo: decisão do dono; o plano cabe nos tetos atuais e o orçamento fica 2,00 / 3,00 / 2,00 (DEC-006) |
| REQ-057 | Trocar a resposta sem Bash do script-runner por um marcador no-bash (opção 3 de P3a) | functional | SRC-01 | - | fora-de-escopo: a distinção sem Bash contra prematuro não é observável; no-bash foi tirado desses prompts de propósito e flow.test.mjs fixa isso |
| REQ-058 | Riscos laterais de P3 (null record agent depois de 5 tentativas, merge-reuse, prune-evidence, key) e adoção do auxiliar da T2.1 nos outros laços de repetição | functional | SRC-01 | - | fora-de-escopo: 0 ocorrências em 28 despachos [R]; todos falham para o lado seguro; fica como pendência de seguimento |
| REQ-059 | Escalar o script-runner direto para sonnet | functional | SRC-01 | - | fora-de-escopo: custo esperado maior que o do retry dirigido [E] |
| REQ-060 | Comando novo no rastreador para editar o bloco donot | functional | SRC-01 | - | fora-de-escopo: fora do objetivo; o bloco antigo fica como histórico |
| REQ-061 | Metas de custo por execução | measurement | SRC-01, SRC-02 | - | fora-de-escopo: partem da base contaminada de US$ 5,69; nenhuma meta de custo sem lote novo |
| REQ-062 | Cada attempts[] de run-batch.mjs grava a contagem de contextos com anexo instructions daquela execução (T1.2; M4) | measurement | SRC-01, SRC-02 | E134 | coberto |
| REQ-063 | A nota docs/releases/<data>-productivity-tools-2.15.2.md tem as seções Como voltar, Medição e Compatibilidade, com os avisos de SRC-01 seção 6 (revisão final repetida em versão nova; medição da 2.15.0 contaminada) | functional | SRC-01, SRC-08 | E140 | coberto |
| REQ-064 | Depois da publicação pelo dono, a pasta do cache do plugin é comparada com git archive da tag; só .in_use pode diferir (SRC-01 seção 6 passo 7) | constraint | SRC-01, SRC-08 | E140 | coberto |
| REQ-065 | Com falha em todas as tentativas, a gravação do rastreador continua write-failed (saída 2), com o destino intacto e o temporário removido (T3.4; P9) | non-functional | SRC-01 | E139 | coberto |
| REQ-066 | O relatório do lote diz que o arnês passou a ter a trava de --work e o contador de instructions (SRC-01 seção 5 passo 6) | measurement | SRC-01 | E141 | coberto |
| REQ-067 | A publicação é registrada com release, log e set-status pela CLI do rastreador (SRC-01 seção 6 passo 7) | constraint | SRC-01, SRC-08 | E140 | coberto |
| REQ-068 | Todo commit que edita roadmap-release.js ou release-specplan.js informa o tamanho LF antes e depois, medido com node depois de trocar CRLF por LF (SRC-01 seção 2) | constraint | SRC-01 | E135, E137, E138, E142 | coberto |
| REQ-069 | A descoberta do roadmap-release não conta como merge de um card o merge: de mesmo id feito em outra branch alvo, e continua contando o merge: do card no alvo atual (SRC-11) | functional | SRC-11 | E142 | coberto |
| REQ-070 | A dica de reparo do workflow para um merge não identificado procura o merge no mesmo escopo da descoberta (SRC-11) | functional | SRC-11 | E142 | coberto |
<!-- /roadmap:requirements -->
