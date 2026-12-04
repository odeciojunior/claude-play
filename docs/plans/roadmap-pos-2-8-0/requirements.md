# Requisitos

<!-- roadmap:requirements -->
| ID | Requisito | Tipo | Fontes | Entregáveis | Cobertura |
|---|---|---|---|---|---|
| REQ-001 | capture.mjs resolve no Windows o programa pelo PATHEXT (shims .cmd e .bat) (P1, PT-031) | functional | SRC-02, SRC-08, SRC-09 | E71 | coberto |
| REQ-002 | O commit de cada passo do coordinator sai de um script com saída curta, no lugar da sequência de script-runner haiku de status, add, commit, log e rev-parse (P2) | functional | SRC-02, SRC-07, SRC-09, DEC-018 | E72 | coberto |
| REQ-003 | nextAction devolve todos os passos review-owed da onda, não só owed[0].n (P3, R5a) | functional | SRC-02, SRC-07, SRC-09 | E73 | coberto |
| REQ-004 | O resumo do plano não anuncia tier de revisão para passo com gate falso, alinhado ao passo que vai a pass sem revisão (P4, PT-044) | functional | SRC-02, SRC-08, SRC-09 | E73 | coberto |
| REQ-005 | O portão de onda do coordinator roda a suíte ligada aos arquivos alterados e deixa a suíte inteira para o portão final (P5, R3) | functional | SRC-02, SRC-07, SRC-09 | E73 | coberto |
| REQ-006 | O roadmap-release documenta a execução pela árvore de desenvolvimento com --plugin-dir (P6, R6) | functional | SRC-02, SRC-07, SRC-09 | E74 | coberto |
| REQ-007 | O modo Agent tem um pré-merge que recupera as checagens do Workflow (par test-first, pacote de revisão, test-integrity, gates) (P7, R4) | functional | SRC-02, SRC-07 | E74 | coberto |
| REQ-008 | spec-author.md:33 e plan-author.md:35, que spec-writer, plan-writer e roadmap-release despacham, deixam de mandar reler o código que pode ser citado por arquivo:linha (P8, R8) | functional | SRC-02, SRC-07 | E75 | coberto |
| REQ-009 | O implementer grava scripts pela ferramenta de escrita, junto da proibição de heredoc (P9, PT-043) | functional | SRC-02, SRC-08, SRC-09 | E76 | coberto |
| REQ-010 | Os agentes pedem conferência ruling a ruling do teste externo (P10, PT-018) | functional | SRC-02, SRC-08 | E76 | coberto |
| REQ-011 | No plan-fix, o workflow confere as tarefas commitadas (frozenTaskDiffs) e para se uma mudar de conteúdo ou de número (P11, C1, pendência 19) | functional | SRC-02, SRC-03, SRC-09, DEC-013 | E77 | coberto |
| REQ-012 | approve-ruling grava a decisão do dono com origem do dono e Contradiz preenchido (P12, C2, #32) | functional | SRC-02, SRC-03, SRC-06 | E78 | coberto |
| REQ-013 | Medidas git do coordinator.js levam -C com a raiz do plano (P13, C3a, PT-045) | functional | SRC-02, SRC-03, SRC-08, SRC-09 | E83 | coberto |
| REQ-014 | A revisão final do roadmap-release lê o pacote de revisão em vez do diff cru (roadmap-release.js:3131) (P14, C3b) | functional | SRC-02, SRC-03, SRC-09, DEC-013 | E79 | coberto |
| REQ-015 | progress.mjs diz a regra nova quando emitPlan recusa um plano antigo (P15, C4, pendência 10) | functional | SRC-02, SRC-03, SRC-09 | E80 | coberto |
| REQ-016 | O plano antigo não entra como diff congelado quando o emit seguinte cai em cover-unknown (P16, PT-013) | functional | SRC-02, SRC-08 | E80 | coberto |
| REQ-017 | reviews.md é gravado depois que branchGates preenche os portões (P17, PT-042) | functional | SRC-02, SRC-08 | E81 | coberto |
| REQ-018 | O estado da entrega é registrado antes de sair por autorização ou por BLOCKED numa tarefa externa (P18, PT-039) | functional | SRC-02, SRC-08 | E81 | coberto |
| REQ-019 | A falha de gravação do estado executing não vira concern deixando o inflight-add por fazer (P19, PT-015) | functional | SRC-02, SRC-08 | E81 | coberto |
| REQ-020 | block-open atualiza a nota da linha da tabela inflight (P20, PT-033) | functional | SRC-02, SRC-08 | E81 | coberto |
| REQ-021 | plan-author.md manda buscar testes globais de invariantes e de enumerações (P21, PT-016) | functional | SRC-02, SRC-08 | E82 | coberto |
| REQ-022 | spec-author confere item a item a lista de campos da fonte (P22, PT-040) | functional | SRC-02, SRC-08 | E82 | coberto |
| REQ-023 | O dono responde se divide ou extrai o roadmap-release.js; nenhum card implementa a divisão sem essa resposta (P23, CAND-R1, decisão 006 do pós-2.7.0) | external | SRC-01, SRC-02, SRC-04 | E85 | coberto |
| REQ-024 | O baseline vermelho mostrado ao agente traz failedNames e o caminho do log (P24, PT-030) | functional | SRC-02, SRC-08 | E86 | coberto |
| REQ-025 | Uma note que só instrui o executor não apaga reusedAsIs nem reusedPlanAsIs (P25, PT-037) | functional | SRC-02, SRC-08, SRC-09 | E86 | coberto |
| REQ-026 | A autorização externa já dada a uma tarefa commitada que não mudou sobrevive à troca do planFingerprint (P26, PT-014) | functional | SRC-02, SRC-08 | E87 | coberto |
| REQ-027 | testFirstGap isenta, por marca no plano, verificação, medição interna e teste de conformidade (P27, PT-002, PT-003, PT-022) | functional | SRC-02, SRC-08 | E87 | coberto |
| REQ-028 | Rever a escada haiku/sonnet das cópias plan-load2 e discovery-retry3 (P28, #20) | functional | SRC-02, SRC-06, DEC-011 | - | fora-de-escopo: DEC-011: gatilho da decisão 019 do pós-2.6.0 não disparou e a mudança altera chamadas contadas |
| REQ-029 | O config gerado honra locks e não força maxParallel 1 (P29) | functional | SRC-02, SRC-08 | E88 | coberto |
| REQ-030 | O comando longo do script-runner sai de inline e vai em arquivo, só se a falha do PT-041 for reproduzida (P30, #36) | functional | SRC-02, SRC-06, DEC-010, DEC-043 | E89 | fora-de-escopo: DEC-043: PT-041 não reproduzido sem gasto pago; reabre com falha real registrada |
| REQ-031 | O prompt do task-fix leva --cwd e pede o JSON de exit e sha256 (P31, PT-005) | functional | SRC-02, SRC-08 | E89 | coberto |
| REQ-032 | O briefing da worktree deixa de chamar o BASE do alvo de BASELINE (P32, PT-006) | functional | SRC-02, SRC-08 | E89 | coberto |
| REQ-033 | O workflow checa regressão contra achados anteriores antes de esgotar MAXFIX (P33, PT-007) | functional | SRC-02, SRC-08 | E90 | coberto |
| REQ-034 | A decisão gravada é deduplicada por ato, não só por string exata (P34, PT-010) | functional | SRC-02, SRC-08 | E90 | coberto |
| REQ-035 | A frase de merge e push do relatório lê a decisão do roadmap em vez de texto fixo (P35, PT-011) | functional | SRC-02, SRC-08 | E88 | coberto |
| REQ-036 | Violações de nome são agrupadas e propagadas antes do BLOCKED (P36, PT-017) | functional | SRC-02, SRC-08 | E91 | coberto |
| REQ-037 | O pipeline rulingDecisions grava as DECs que monta (P37, PT-021) | functional | SRC-02, SRC-08 | E90 | coberto |
| REQ-038 | Pendência vazia é filtrada antes de roadmap.mjs abortar com --text is empty, sem travar o inflight-add do lote (P38, PT-024) | functional | SRC-02, SRC-08 | E93 | coberto |
| REQ-039 | A medição que devolve zero linhas falha (P39, PT-025) | functional | SRC-02, SRC-08 | E91 | coberto |
| REQ-040 | final-fix não segue com ruling ou DEC pendente quando spec e código divergem (P40, PT-026) | functional | SRC-02, SRC-08 | E90 | coberto |
| REQ-041 | verify-run exige o reviews.md citado (P41, PT-027) | functional | SRC-02, SRC-08 | E91 | coberto |
| REQ-042 | --discarded vai num token só, para o CLI não recusar valor que começa com -- (P42, PT-028) | functional | SRC-02, SRC-08 | E93 | coberto |
| REQ-043 | CHECKERS é preenchido antes de writeDocs, e a parada antecipada não relata objeto vazio (P43, PT-032) | functional | SRC-02, SRC-08 | E91 | coberto |
| REQ-044 | O workflow não fixa o trailer Co-Authored-By padrão quando o ambiente do harness traz outro (P44, PT-034) | functional | SRC-02, SRC-08 | E88 | coberto |
| REQ-045 | prep.baseline é atualizado quando o baseline muda, sem depender de novo run-record approve commitado (P45, PT-035) | functional | SRC-02, SRC-08 | E86 | coberto |
| REQ-046 | notes do entregável em forma de array é recusado (P46, PT-036) | functional | SRC-02, SRC-08 | E91 | coberto |
| REQ-047 | authorizeExternal aceita payload por item, não só identificador nu (P47, PT-038) | functional | SRC-02, SRC-08, SRC-09, DEC-016 | E92 | coberto |
| REQ-048 | O lançamento externo registra o estado 'rodou, falhou, nova rodada autorizada' (P48, PT-019) | functional | SRC-02, SRC-08 | E92 | coberto |
| REQ-049 | Em DONE, recordRun e closeEffect não rodam quando o efeito externo não se aplica (P49, PT-020) | functional | SRC-02, SRC-08 | E92 | coberto |
| REQ-050 | O aviso do alvo igual ao integrationBranch diz que _integracao é checkout do alvo (P50, #34) | functional | SRC-02, SRC-03, SRC-06 | E88 | coberto |
| REQ-051 | allTestNames e o vitest deixam de devolver lista vazia ou failedNames null com saída node seguida de vitest (P51, #39) | functional | SRC-02, SRC-03, SRC-06, DEC-012 | - | fora-de-escopo: DEC-012: a decisão 010 do pós-2.7.0 deixa vitest fora até um projeto vitest rodar o roadmap-release |
| REQ-052 | O JSON de close-from-state diz se fitEvidence trocou SHAs pelo marcador (P52, C5, pendência 8) | functional | SRC-02, SRC-03 | E93 | coberto |
| REQ-053 | Os testes de processos de verify-run.test.mjs cancelam o timer de 10 s quando a espera resolve (P53, #41, pendência 3) | non-functional | SRC-02, SRC-03, SRC-06 | E91 | coberto |
| REQ-054 | config.md diz local copy no ciclo de desenvolvimento (P54, C6, pendência 1) | functional | SRC-02, SRC-03 | E94 | coberto |
| REQ-055 | roadmap.mjs ganha drop-pending (P55, #38 item 2, PT-009) | functional | SRC-02, SRC-06, DEC-017 | E95 | coberto |
| REQ-056 | Há leitura ao vivo de journal.jsonl ou de progress.json (P56, PT-012) | functional | SRC-02, SRC-08 | E96 | coberto |
| REQ-057 | O preflight acusa a ausência do diretório tests/ (P57, PT-004) | functional | SRC-02, SRC-08 | E96 | coberto |
| REQ-058 | As permissões já declaradas persistem, sem --declare-permissions à mão em toda execução que contorna a permissão (P58, PT-008) | functional | SRC-02, SRC-08 | E96 | coberto |
| REQ-059 | O checklist de entrega do roadmap-release inclui a checagem de paridade .js x .py (P59, #15 item 3) | functional | SRC-02, SRC-06 | E94 | coberto |
| REQ-060 | A ação decision pede o ID da DEC em notes para manter a decisão registrada (pendência 15, #32) | functional | SRC-03, SRC-06, SRC-09, DEC-021, DEC-025 | E78 | coberto |
| REQ-061 | A CAPTURE do coordinator.js usa --brief (pendência 17, R7) | functional | SRC-03, SRC-07, SRC-09, DEC-014 | E83 | coberto |
| REQ-062 | Cada card que toca roadmap-release.js deixa o arquivo dentro da trava vigente, 284.500 caracteres LF subida uma vez a 286.500 (decisão 006 do pós-2.7.0, DEC-005, DEC-041, DEC-045) | constraint | SRC-04, SRC-05, SRC-09, SRC-10, DEC-005, DEC-045 | E77, E78, E79, E80, E81, E86, E87, E88, E89, E90, E91, E92, E99 | coberto |
| REQ-063 | Nenhum critério de aceite depende de porte agy (DEC-004) | constraint | SRC-01, DEC-004 | E77, E78, E79, E80, E83 | coberto |
| REQ-064 | Paralelismo de tarefas dentro do roadmap-release.js (via de CAND-R6), até a resposta do dono à P23 | functional | SRC-01, SRC-02, DEC-015 | E85 | fora-de-escopo: DEC-026 |
| REQ-065 | main, push, tag, publicação, escrita em issues, gasto, branch remoto, CLAUDE.md e configurações só com autorização do dono | constraint | SRC-01, DEC-007 | E84, E96, E97 | coberto |
| REQ-066 | Publicar uma versão com as fases A e B antes de começar a fase C | constraint | DEC-008 | E84 | coberto |
| REQ-067 | Publicar uma versão com as fases C e D | constraint | DEC-008 | E97 | coberto |
| REQ-068 | As 12 pendências que a decisão 023 do pós-2.7.0 destinou a este roadmap (itens 1, 4, 5, 7 a 10, 12 e 17 a 20; candidatos C1 a C6) têm card | constraint | SRC-03, SRC-04, DEC-003 | E77, E78, E79, E80, E83, E93, E94 | coberto |
| REQ-069 | Pendências 2, 11 e 13 da triagem | functional | SRC-02, SRC-03, SRC-04 | - | fora-de-escopo: Aceitas e descartadas pela decisão 023 do pós-2.7.0 |
| REQ-070 | Issue #42 e higiene do roadmap pós-2.7.0 (log.md, state.md, branch volta/productivity-tools-2.8.1) | functional | SRC-02, SRC-06 | - | fora-de-escopo: Fora dos quatro eixos do plano; #42 só com lote pago (DEC-013 e decisão 022 do pós-2.7.0) |
| REQ-071 | Errata do diagnóstico de 2026-11-29 | functional | SRC-02, SRC-08 | - | fora-de-escopo: Fora dos quatro eixos (SRC-02) |
| REQ-072 | Empacotamento agy (#16) e o código do gerador da entregável 65 do pós-2.7.0 | functional | SRC-02, SRC-06 | - | fora-de-escopo: DEC-004: acoplamento agy não autorizado |
| REQ-073 | Trocar reviewModelFor() para sonnet | functional | SRC-02, SRC-07, SRC-08 | - | fora-de-escopo: Adiado até experimento pago que supere o piso citado no diagnóstico (SRC-02) |
| REQ-074 | Spool e revisões preventivas de planos do outro projeto | functional | SRC-02, SRC-08 | - | fora-de-escopo: O alvo não é o plugin (SRC-02) |
| REQ-075 | Falha única de discover --page (#41 item 2) | functional | SRC-02, SRC-06 | - | fora-de-escopo: Adiada até segunda falha (decisão 010 do pós-2.7.0) |
| REQ-076 | Porte agy de C1, C2, C3a, C3b e C4 e os itens agy da pendência 18 (coordinator-agy.py, reread_checks) | functional | SRC-03, DEC-004 | - | fora-de-escopo: DEC-004: acoplamento agy não autorizado; lacuna registrada por card |
| REQ-077 | tools/measure/session-metrics.mjs grava duration_ms (P8, R8) | measurement | SRC-02, SRC-07, SRC-09 | E75 | coberto |
| REQ-078 | Várias entregas em paralelo no modo Agent passam por fila de integração, com um sync por entrega antes do merge (P6, R6) | functional | SRC-02, SRC-07, DEC-015 | E74 | coberto |
| REQ-079 | O CLI do test-extract.mjs sem --exit lê o arquivo e não descarta o índice 0 (P54, pendência 5) | functional | SRC-02, SRC-03 | E94 | coberto |
| REQ-080 | add-decision aceita --decision (P19, PT-015) | functional | SRC-02, SRC-08, SRC-09, DEC-022 | - | fora-de-escopo: DEC-022: já em a9ef99d (roadmap.mjs:1183 e roadmap-release.js:1030) |
| REQ-081 | capture.mjs cai para --bash, ou relata programa não achado, no exit 9009 (P1, PT-031) | functional | SRC-02, SRC-08, SRC-09 | E71 | coberto |
| REQ-082 | Os agentes pedem uma sonda barata antes de gastar cota em teste externo (P10, PT-018) | functional | SRC-02, SRC-08 | E76 | coberto |
| REQ-083 | A evidência do coordinator.js é gravada onde o guarda de worktree aceita (P13, C3a, PT-045) | functional | SRC-02, SRC-03, SRC-08, SRC-09 | E83 | coberto |
| REQ-084 | A lista de tarefas commitadas da ação de autorização fica certa, sem a frase "to run before it on resume" errada (P14, C3b, pendências 4 e 17) | functional | SRC-02, SRC-03, SRC-09, DEC-013 | E79 | coberto |
| REQ-085 | A falha de carga do roadmap-release por regra nova não vira falha infra (P15, C4, pendência 20) | functional | SRC-02, SRC-03, SRC-09 | E80 | coberto |
| REQ-086 | testFirstGap tem pré-checagem no plano, antes da execução (P27, PT-002) | functional | SRC-02, SRC-08 | E87 | coberto |
| REQ-087 | A tarefa de medição exige smoke da CLI antes de medir (P39, PT-025) | functional | SRC-02, SRC-08 | E91 | coberto |
| REQ-088 | A falha de persistReviews não vira concern sozinha (P41, PT-027) | functional | SRC-02, SRC-08 | E91 | coberto |
| REQ-089 | O mesmo aviso chega quando needs-operator retorna antes (P50, #34) | functional | SRC-02, SRC-03, SRC-06 | E88 | coberto |
| REQ-090 | formats.md aceita o marcador de resumo (P54, C6, pendência 7) | functional | SRC-02, SRC-03 | E94 | coberto |
| REQ-091 | A referência dos conectores cita + entre eles (P54, C6, pendência 9) | functional | SRC-02, SRC-03 | E94 | coberto |
| REQ-092 | 09-revision.md inclui a DEC ratificada com Contradiz - (P54, C6, pendência 12) | functional | SRC-02, SRC-03 | E94 | coberto |
| REQ-093 | roadmap.mjs ganha o comando measurement (P55, #38 item 2) | functional | SRC-02, SRC-06, DEC-017 | E95 | coberto |
| REQ-094 | O coordinator.js não corta a linha JSON da captura com tailOf (pendência 17) | functional | SRC-03, SRC-09, DEC-014 | E83 | coberto |
| REQ-095 | O revisor final do coordinator recebe o diff de passo noCommit com arquivos (pendência 18; decisão 020 do pós-2.7.0 como referência) | functional | SRC-03, SRC-09, DEC-014 | E83 | coberto |
| REQ-096 | final-reviewer.md descreve o pacote de revisão lido por offset e limit (pendência 18) | functional | SRC-03, DEC-014 | E83 | coberto |
| REQ-097 | A revisão de tarefa fora da rodada restrita lê o pacote de revisão em vez do fallback git log -p (roadmap-release.js:671) (P14, C3b) | functional | SRC-02, SRC-03, SRC-09, DEC-013 | E79 | coberto |
| REQ-098 | roadmap.mjs ganha supersede (P55, #38 item 2) | functional | SRC-02, SRC-06, DEC-017 | E95 | coberto |
| REQ-099 | roadmap.mjs ganha o comando release (P55, #38 item 2) | functional | SRC-02, SRC-06, DEC-017 | E95 | coberto |
| REQ-100 | roadmap.mjs ganha o comando now (P55, #38 item 2) | functional | SRC-02, SRC-06, DEC-017 | E95 | coberto |
| REQ-101 | Cada card com par no agy registra a lacuna na seção Open gaps do README do productivity-tools | functional | SRC-01, SRC-03, DEC-004 | E72, E73, E77, E78, E79, E80, E81, E83, E86, E87, E88, E89, E90, E91, E92, E99 | coberto |
| REQ-102 | human-input grava a decisão do dono com origem do dono (P12, C2, #32) | functional | SRC-02, SRC-03, SRC-06 | E78 | coberto |
| REQ-103 | O comando de shell fora de CAPTURE leva --cwd e pede o JSON de exit e sha256 (P31, PT-029) | functional | SRC-02, SRC-08 | E89 | coberto |
| REQ-104 | tools/measure/session-metrics.mjs grava a contagem de chamadas por ferramenta (P8, R8) | measurement | SRC-02, SRC-07, SRC-09 | E75 | coberto |
| REQ-105 | Fila de integração dentro do próprio roadmap-release.js (sync em :3107), até a resposta do dono à P23 | functional | SRC-01, SRC-02, SRC-09, DEC-015 | E85 | fora-de-escopo: DEC-026 |
| REQ-106 | Os testes agy são divididos em vários arquivos sem perder teste, para a duração do G1 não depender de um arquivo | non-functional | SRC-11, DEC-032 | E98 | coberto |
| REQ-107 | Por card roda um gate enxuto escolhido pelo diff, e o G1 inteiro roda no fim de cada fase e na publicação | constraint | SRC-11, DEC-030 | E74 | coberto |
| REQ-108 | No modo Agent, a medida do branch vale para o pós-merge quando a árvore do merge é igual à validada | functional | SRC-11, DEC-031 | E74 | coberto |
| REQ-109 | O roadmap-release não repete os gates no pós-merge de árvore idêntica sem merge-fix, com o reuso da DEC-047 | functional | SRC-11, DEC-031, DEC-047 | E99 | coberto |
| REQ-110 | A concorrência do node --test no G1 é decidida por medida | measurement | SRC-11, DEC-033 | E98 | coberto |
| REQ-111 | O gate por card roda o G1 inteiro num container Linux local, e o G1 no Windows roda no fim de cada fase e na publicação | constraint | SRC-12, DEC-037 | E100 | coberto |
| REQ-112 | Os testes passam no Linux, com causa registrada para cada falha corrigida ou pulada por plataforma | functional | SRC-12, DEC-037 | E100 | coberto |
| REQ-113 | A medida antecipada do roadmap-release consulta o run-record baseline antes de medir | functional | SRC-11, DEC-031, DEC-049, DEC-051, DEC-065 | E99 | fora-de-escopo: DEC-049: sai do E99 pela folga do .js; volta no próximo roadmap pelo desenho da DEC-065, sem depender da divisão do .js |
| REQ-114 | O run.json commitado não leva o outPath local dos gates do baseline | constraint | DEC-063 | E101 | coberto |
| REQ-115 | add-decision --act não duplica ruling já gravada sem marca, inclusive a cortada pela 2.9.0 | functional | DEC-063 | E101 | coberto |
| REQ-116 | A varredura de pt-evidence não apaga fora da pasta ao encontrar um link | constraint | DEC-059, DEC-063 | E101 | coberto |
<!-- /roadmap:requirements -->
