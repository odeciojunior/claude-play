# Requisitos

<!-- roadmap:requirements -->
| ID | Requisito | Tipo | Fontes | Entregáveis | Cobertura |
|---|---|---|---|---|---|
| REQ-001 | A evidência de cada critério executável é lida de uma linha de captura assinada; sem captura válida o critério conta como não rodado. | functional | SRC-01 | E143 | coberto |
| REQ-002 | O plan-tool recusa evidência executável que lê state.md, log.md ou decisions.md da pasta do roadmap. | functional | SRC-01, DEC-002 | E144 | coberto |
| REQ-003 | Um ato reservado ao dono nunca vira entrada de externalEffects. | functional | SRC-01, SRC-02 | E144 | coberto |
| REQ-004 | Uma correção de plano que altera a spec para a execução antes de gravar decisão. | functional | SRC-01 | E145 | coberto |
| REQ-005 | Os registros commitados não levam o caminho da pasta pessoal. | non-functional | SRC-01, SRC-03 | E146 | coberto |
| REQ-006 | O spec-tool aceita blq nulo em needsPerson. | functional | SRC-01 | E147 | coberto |
| REQ-007 | Crases no título de tarefa não contam como diferença de título. | functional | SRC-01 | E147 | coberto |
| REQ-008 | spec-tool, plan-tool e capture respondem a --help com exit 0. | functional | SRC-01 | E147 | coberto |
| REQ-009 | A regra de entrada padrão dos agentes não anula heredoc nem pipe. | functional | SRC-01, DEC-001 | E148 | coberto |
| REQ-010 | Os autores sabem que o release.config.json fica na pasta do roadmap e o que fazer sem ele. | functional | SRC-01 | E148 | coberto |
| REQ-011 | O prompt do plano não pede campo que o plan-tool recusa. | functional | SRC-01 | E148 | coberto |
| REQ-012 | Os autores recebem os tipos aceitos, os limites numéricos e o caminho do exemplo de formato. | functional | SRC-01 | E148 | coberto |
| REQ-013 | Implementador e revisores usam o timeout do Bash em vez de sleep ou segundo plano. | functional | SRC-01 | E148 | coberto |
| REQ-014 | A recusa da CLI do rastreador mostra o código no resumo e no stderr. | functional | SRC-01 | E149 | coberto |
| REQ-015 | --dry-run fora de close-from-state é recusado sem gravar. | functional | SRC-01 | E149 | coberto |
| REQ-016 | A recusa de tamanho informa o máximo aceito no argumento. | functional | SRC-01 | E149 | coberto |
| REQ-017 | A recusa de id desconhecido diz como citar id de outro roadmap. | functional | SRC-01 | E149 | coberto |
| REQ-018 | A primeira publicação de um roadmap grava o registro sem edição à mão e sem inventar linha. | functional | SRC-01 | E150 | coberto |
| REQ-019 | A CLI grava na coluna Origem o texto informado em --origin. | functional | SRC-01, DEC-003 | E151 | coberto |
| REQ-020 | Uma autorização de gasto consumida não autoriza outra execução paga. | functional | SRC-01, SRC-02 | E151 | coberto |
| REQ-021 | Comando de portão com o ambiente escrito em prosa é erro. | functional | SRC-01 | E152 | coberto |
| REQ-022 | O mesmo ato humano não é gravado como duas pendências. | functional | SRC-01 | E153 | coberto |
| REQ-023 | Merges anteriores à criação da pasta do roadmap não contam para os cards dela. | functional | SRC-01 | E154 | coberto |
| REQ-024 | O teste do capture não depende do relógio de parede. | non-functional | SRC-01 | E155 | coberto |
| REQ-025 | A linha com duas instruções no teste do preflight é separada. | non-functional | SRC-01, SRC-02 | E155 | coberto |
| REQ-026 | A regra de publicação e o CLAUDE.md apontam a branch release/pos-2.15.2. | constraint | SRC-03, DEC-005 | E155 | coberto |
| REQ-027 | Nenhum teto de tamanho dos workflows sobe. | constraint | SRC-01, SRC-04 | E143, E144, E145, E146, E148, E153 | coberto |
| REQ-028 | Mudança em prompt de revisão ou correção mantém cada braço de tools/measure/arms contido byte a byte no workflow. | constraint | SRC-04, SRC-06, DEC-007 | E145 | coberto |
| REQ-029 | Itens rejeitados na validação: remover a regra de entrada padrão, now --drop, tabela de opções por comando, ordem do next-id, verify-run de subpasta, leituras grandes, payload do run-record prep e sonda git em HEAD. | constraint | SRC-01 | - | fora-de-escopo: rejeitados ou de custo maior que a falha (SRC-01, seção 7) |
| REQ-030 | Pendências do roadmap pós-2.15.0 sem entregável (lote pago, omitClaudeMd, revisor em sonnet, attribution: false, auxiliar de correção). | constraint | SRC-02 | - | fora-de-escopo: continuam rastreadas em roadmap-pos-2-15-0; nenhum caso novo observado |
| REQ-031 | Investigar o EADDRINUSE do portão G8 numa sessão no Windows antes de mudar código. | external | SRC-01, SRC-02 | - | fora-de-escopo: ato do dono já registrado em roadmap-pos-2-15-0 (roteiro do entregável 139) |
| REQ-032 | block-open aceita um texto que cabe na célula. | functional | SRC-01 | E149 | coberto |
| REQ-033 | reject e ratify --amend se recusam a rodar sem --origin. | functional | SRC-01, DEC-003 | E151 | coberto |
| REQ-034 | O coordinator.js não é tocado nesta versão. | constraint | SRC-01, DEC-006, SRC-07 | E146, E153, E156, E157, E158 | coberto |
| REQ-035 | Cada log de portão citado num registro é identificado por sha256 e caminho relativo ao git-dir. | non-functional | SRC-01 | E146 | coberto |
| REQ-036 | Errata: a nota da 2.15.0 cita a linha 36 do lote-gate.mjs em vez da 37. | non-functional | SRC-01 | - | fora-de-escopo: entra na nota da próxima publicação, sem editar a nota já publicada |
| REQ-037 | Um caminho declarado de um passo que nunca foi commitado (nome com marcador, arquivo com outro nome ou ignorado) faz o commit do passo sair com ok false e stage files, nunca com o SHA de HEAD. | functional | SRC-07 | E156 | coberto |
| REQ-038 | Com os arquivos declarados limpos e já commitados, o commit do passo devolve o SHA do último commit que os tocou, não HEAD. | functional | SRC-07 | E156 | coberto |
| REQ-039 | O plan-tool recusa com file-placeholder um caminho de files.create, files.modify ou files.test que contém <, >, * ou ?. | functional | SRC-07, DEC-009 | E157 | coberto |
| REQ-040 | Um estado antigo cujo plano tem marcador em files recebe a pergunta de regra nova, não plan-changed. | functional | SRC-07 | E157 | coberto |
| REQ-041 | O texto de uma resposta answer de valor value ou rerun é anexado ao brief do passo pelo código, sob título fixo sem as palavras dono, owner ou person. | functional | SRC-07 | E158 | coberto |
| REQ-042 | Um brief mudado fora da CLI faz read e next perguntarem antes de executar; brief --accept de passo externo refaz a revisão prévia e a autorização. | functional | SRC-07 | E158 | coberto |
| REQ-043 | Um progress.json da 2.15.2, sem digests.json, continua retomável como antes. | non-functional | SRC-07 | E158 | coberto |
| REQ-044 | As referências do coordenador dizem quais valores de answer cada status de passo aceita. | functional | SRC-07 | E158 | coberto |
| REQ-045 | E156 a E158 não mudam lib/progress-state.mjs em relação à tag productivity-tools--v2.15.2. | constraint | SRC-07, DEC-006 | E156, E157, E158 | coberto |
| REQ-046 | Os demais entregáveis de SRC-07, depois do E158 (relatório, init --restart, folga e edições do coordinator.js, revisão prévia antecipada, texto do autor do plano). | constraint | SRC-07, DEC-008 | - | fora-de-escopo: vão para o roadmap seguinte (DEC-008) |
<!-- /roadmap:requirements -->
