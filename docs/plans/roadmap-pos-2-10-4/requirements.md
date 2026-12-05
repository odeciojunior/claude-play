# Requisitos

<!-- roadmap:requirements -->
| ID | Requisito | Tipo | Fontes | Entregáveis | Cobertura |
|---|---|---|---|---|---|
| REQ-001 | A remoção do porte agy é o primeiro card do roadmap | constraint | SRC-01, SRC-02, DEC-002 | E103 | coberto |
| REQ-002 | O plugin não tem arquivo com agy no nome em plugins/ e .agents/ nem menção a agy em plugins/productivity-tools fora de testes, salvo a nota do README | functional | SRC-02 | E103 | coberto |
| REQ-003 | Nenhum card antes da divisão muda o roadmap-release.js, o coordinator.js nem lib embutida | constraint | SRC-02 | E103, E110, E111, E112, E114, E115, E116 | coberto |
| REQ-004 | Medir a linha de base da 2.10.4 no cenário fixo, variante parada-retomada | measurement | SRC-02 | E104 | coberto |
| REQ-005 | Sondar se agentes do mesmo papel compartilham o prefixo de cache e qual a causa quando não compartilham | measurement | SRC-02 | E105 | coberto |
| REQ-006 | Um coletor determinístico emite custo e tempo por execução, versão, papel e rótulo, com o leitor de transcrições como módulo do plugin | functional | SRC-02 | E108 | coberto |
| REQ-007 | O modo Agent tem níveis de cerimônia documentados no operator.md | functional | SRC-02 | E109 | coberto |
| REQ-008 | O revisor não reexecuta a suíte quando o hash da árvore da captura é o do head medido | non-functional | SRC-02 | E110 | coberto |
| REQ-009 | Agentes que usam Bash não ficam presos esperando stdin | non-functional | SRC-02 | E110 | coberto |
| REQ-010 | Comando longo é esperado em fatias abaixo de 5 min onde o processo destacado sobrevive à chamada de Bash | non-functional | SRC-02 | E111 | coberto |
| REQ-011 | O preflight mede a saúde do ambiente | functional | SRC-02 | E112 | coberto |
| REQ-012 | Um script resume a parada (execução, fase, causa, agentes longos, timeouts) sem investigar a transcrição na sessão principal | functional | SRC-02 | E113 | coberto |
| REQ-013 | plan-tool recusa dependência para tarefa de número maior | functional | SRC-02 | E114 | coberto |
| REQ-014 | test-extract lê os totais de testes do vitest | functional | SRC-02 | E115 | coberto |
| REQ-015 | O implementador gasta menos contexto e saída sem aumento de achados na revisão | non-functional | SRC-02 | E116 | coberto |
| REQ-016 | O roadmap-release.js é dividido por workflow() no primeiro card que toca o .js | constraint | SRC-02, SRC-03, DEC-020 | E119 | coberto |
| REQ-017 | As leituras fatiadas correm em paralelo | non-functional | SRC-02 | E120 | coberto |
| REQ-018 | Antes de card que cresça o coordinator.js, o teto dele é decidido por DEC ou o código novo vai para script não embutido | constraint | SRC-02, DEC-010 | E122, E123, E127 | coberto |
| REQ-019 | A retomada não repete a revisão final já aprovada sobre a mesma árvore | functional | SRC-02 | E122 | coberto |
| REQ-020 | Evidência externa obsoleta para a entrega sem relançar revisão e correção | functional | SRC-02 | E123 | coberto |
| REQ-021 | As etapas inline do roadmap-release usam agente enxuto | non-functional | SRC-02 | E124 | coberto |
| REQ-022 | spec-tool e plan-tool têm carga única num subcomando | non-functional | SRC-02 | E125 | coberto |
| REQ-023 | A retomada lê só o que o caminho retomado consome | non-functional | SRC-02 | E126 | coberto |
| REQ-024 | O coordinator commita vários passos num processo | functional | SRC-02 | E127 | coberto |
| REQ-025 | O gate em contêiner reaproveita um contêiner por worktree | non-functional | SRC-02 | E106 | fora-de-escopo: DEC-058 |
| REQ-026 | Decisões delegadas usam um agente do repositório, só leitura, com pacote de decisão | non-functional | SRC-02 | E107 | coberto |
| REQ-027 | Mudança em chamada contada pede lote pago | constraint | SRC-02, SRC-03 | E104, E105, E119, E120, E121, E122, E123, E124, E125, E126, E127, E128, E129, E130, E131 | coberto |
| REQ-028 | Push, tag e publicação exigem autorização explícita do dono | constraint | SRC-02 | E118, E121, E128 | coberto |
| REQ-029 | A 2.11.0 é publicada sem lote pago | functional | SRC-02 | E118 | coberto |
| REQ-030 | A 2.12.0 é publicada com as mesmas chamadas contadas no executor simulado | functional | SRC-02 | E121 | coberto |
| REQ-031 | A 2.13.0 é publicada depois de um lote pago do cenário fixo | functional | SRC-02 | E128 | coberto |
| REQ-032 | Relatórios e fontes versionados não levam nomes de projeto privado, caminhos nem dado de negócio | non-functional | SRC-02, SRC-03 | E118 | coberto |
| REQ-033 | No WSL, a seção Windows Drives do health-report.sh lista os discos do Windows montados | functional | SRC-01, SRC-04, DEC-007 | E117 | coberto |
| REQ-034 | No WSL, a seção WSL Version do health-report.sh sai legível | functional | SRC-01, SRC-04, DEC-007 | E117 | coberto |
| REQ-035 | As issues #16 e a parte agy da #32 são fechadas na publicação da 2.11.0 | external | SRC-02, DEC-004 | E118 | coberto |
| REQ-036 | Metas estimadas do plano são medidas pelo coletor e pelo cenário fixo, sem serem promessa | measurement | SRC-02 | E104, E108, E121, E128 | coberto |
| REQ-037 | Trocar agentes sonnet por scripts (N17, N18) | non-functional | SRC-02, DEC-009 | - | fora-de-escopo: backlog do plano (D2): depois de medir a 2.13.0 |
| REQ-038 | Revisão por tarefa combinada em raio de impacto baixo (N19) | non-functional | SRC-02, DEC-009 | - | fora-de-escopo: backlog do plano (D2, D5): só com lote de sementes |
| REQ-039 | Fatia da tarefa no lugar de plan.md e spec.md inteiros (N20) | non-functional | SRC-02, DEC-009 | - | fora-de-escopo: backlog do plano (D2): só se a linha de base confirmar as leituras |
| REQ-040 | Esforço low do implementador, perfil Leve no Workflow e tarefas em paralelo (N24 a N26) | non-functional | SRC-02, DEC-018 | - | fora-de-escopo: backlog do plano (D12); o N24 só com o dono |
| REQ-041 | G1 completo da volta só quando o diff passa de versão, README e nota, e G1 no Windows só na publicação (I3, I6) | constraint | SRC-02, DEC-015 | - | fora-de-escopo: mudam o gate canônico: só com o dono em pessoa (plano, seção 9) |
| REQ-042 | Não fazer neste release os itens da seção 5.6 do plano (cache de 1 h, fundir lentes sem lote, hook de stdin, pré-autorização de publicação e demais) | constraint | SRC-02 | - | fora-de-escopo: limites do plano (seção 5.6); registrados como não objetivos |
| REQ-043 | Não avaliar o context-mode | constraint | SRC-02 | - | fora-de-escopo: regra do dono de 2026-11-24; registrada como não objetivo |
| REQ-044 | Pendências do roadmap pós-2.8.0 sem card neste plano, inclusive as de tools/gate e do teste de parsing do checker | constraint | SRC-03 | - | fora-de-escopo: continuam na lista pending de roadmap-pos-2-8-0/state.md; o plano não as promete |
| REQ-045 | Achados abertos sem card no plano: PT-047, PT-012, PT-037, PT-002, PT-003, PT-022, PT-014 e as issues #36 e #41 | functional | SRC-02 | - | fora-de-escopo: o plano não os promete; a #36 pode antecipar o N10 se virar bloqueante |
| REQ-046 | verify-commit devolve as refs que contêm o commit (PT-048) | functional | SRC-02 | E114 | coberto |
| REQ-047 | A saída em texto do tracker mostra o ID criado (PT-049) | functional | SRC-02 | E114 | coberto |
| REQ-048 | A cópia do run-record key é assinada e repetida, sem refazer spec e plano por cópia corrompida | functional | SRC-02 | E122 | coberto |
| REQ-049 | O registro no roadmap só reprova erro novo do checker, comparando com a linha de base | functional | SRC-02 | E122 | coberto |
| REQ-050 | A medida antecipada devolve envFacts | non-functional | SRC-02 | E125 | coberto |
| REQ-051 | As lentes de revisão spec e quality correm em paralelo | non-functional | SRC-02, DEC-012 | E130 | coberto |
| REQ-052 | O coordinator leva ao commit o corpo exigido pelo plano (PT-046) | functional | SRC-02 | E127 | coberto |
| REQ-053 | O coordinator lê fatias em paralelo | non-functional | SRC-02 | E127 | coberto |
| REQ-054 | A suíte roda no Windows antes de cada publicação | constraint | DEC-006, SRC-05 | E118, E121, E128 | coberto |
| REQ-055 | O .agents/skills.json é removido | constraint | DEC-005 | E103 | coberto |
| REQ-056 | A versão sem o porte agy é a 2.11.0 | constraint | DEC-003 | E103 | coberto |
| REQ-057 | A higiene da #42 no tools/measure é feita antes de qualquer gasto do lote | constraint | SRC-02 | E104 | coberto |
| REQ-058 | A linha de base mede o gatilho da #20 | measurement | SRC-02 | E104 | coberto |
| REQ-059 | A linha de base mede o caminho antecipado (#34) | measurement | SRC-02 | E104 | coberto |
| REQ-060 | O leitor de transcrições do coletor é um módulo do plugin | constraint | SRC-02 | E108 | coberto |
| REQ-061 | No modo Agent cada papel usa o agente do plugin | functional | SRC-02 | E109 | coberto |
| REQ-062 | No modo Agent os gates são rodados pelo orquestrador | functional | SRC-02 | E109 | coberto |
| REQ-063 | O preflight lista, antes do lançamento, as autorizações externas que faltam, sem autorizar nada sozinho | functional | SRC-02, DEC-019 | E112 | coberto |
| REQ-064 | test-extract lê os nomes de testes do vitest | functional | SRC-02, DEC-033 | - | fora-de-escopo: DEC-033, vitest só no verde; a execução com falha segue no número do agente |
| REQ-065 | A divisão mantém as mesmas chamadas contadas no caminho feliz | constraint | SRC-02 | E119 | coberto |
| REQ-066 | A divisão mantém a retomada equivalente | constraint | SRC-02 | E119 | coberto |
| REQ-067 | O paralelismo das leituras não acrescenta, remove, condiciona nem troca o modelo de chamada | constraint | SRC-02, DEC-017 | E120 | coberto |
| REQ-068 | A parada por evidência obsoleta aponta como atualizar o estado externo | functional | SRC-02 | E123 | coberto |
| REQ-069 | O gate em contêiner confere o hash da árvore testada | non-functional | SRC-02 | E106 | fora-de-escopo: DEC-058 |
| REQ-070 | O contexto inicial do agente de decisões é de até 16 mil tokens | non-functional | SRC-02 | E107 | coberto |
| REQ-071 | Todo gasto pago pede DEC | constraint | SRC-02 | E104, E105, E121, E128 | coberto |
| REQ-072 | Na 2.11.0 o roadmap-release.js e o coordinator.js são idênticos aos da 2.10.4 | constraint | SRC-02 | E118 | coberto |
| REQ-073 | A nota da 2.11.0 declara a remoção do agy | functional | SRC-02 | E118 | coberto |
| REQ-074 | Na 2.11.0 a saída de discover --slice não muda | constraint | SRC-02 | E118 | coberto |
| REQ-075 | A 2.12.0 é conferida no cenário fixo depois de publicada | measurement | SRC-02 | E121 | coberto |
| REQ-076 | O relatório de métricas de 2026-11-30 fica fora do git | constraint | SRC-02, SRC-03 | E118 | coberto |
| REQ-077 | A medida antecipada aceita substitui o preflight sonnet por uma conferência de targetHead e status por script | non-functional | SRC-02 | E125 | coberto |
| REQ-078 | A lente quality roda de novo em modo restricted quando a lente spec pede correção | non-functional | SRC-02, DEC-012 | E130 | coberto |
| REQ-079 | docs/plans/productivity-tools-agy/ fica como histórico | constraint | DEC-005 | E103 | coberto |
| REQ-080 | A medida antecipada da retomada reaproveita o prep verde que a parada gravou, quando o gatesKey e o alvo são os mesmos | non-functional | SRC-06 | E129 | coberto |
| REQ-081 | A retomada reaproveita a medida dos portões e a revisão final aprovada quando só os commits de relatório e status da própria execução moveram o alvo, sem enfraquecer o portão final | non-functional | SRC-02, DEC-052 | E131 | coberto |
<!-- /roadmap:requirements -->
