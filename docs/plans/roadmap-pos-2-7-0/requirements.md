# Requisitos

<!-- roadmap:requirements -->
| ID | Requisito | Tipo | Fontes | Entregáveis | Cobertura |
|---|---|---|---|---|---|
| REQ-001 | A ação authorize-external só afirma commits de tarefa que existem e, sem commit, diz que nenhum foi feito | functional | SRC-06 | E55 | coberto |
| REQ-002 | Quando o item retido não é o próximo, a ação diz que as tarefas anteriores rodam depois da autorização | functional | SRC-06 | E55 | coberto |
| REQ-003 | A checagem da spec acusa evidência executável com comandos unidos por conector em prosa fora de aspas | functional | SRC-09 | E56 | coberto |
| REQ-004 | O agente de evidências é instruído a rodar o texto literal e a devolver exit diferente de 0 quando a linha não é um único comando | functional | SRC-09 | E56 | coberto |
| REQ-005 | A referência de formato documenta que vários comandos de evidência são unidos por && | functional | SRC-09 | E56 | coberto |
| REQ-006 | Uma tarefa externa recebe instruções sem contradição entre efeito no máximo uma vez, test-first e checks | functional | SRC-07 | E57 | coberto |
| REQ-007 | As instruções da tarefa externa dizem o que conta como efeito | functional | SRC-07 | E57 | coberto |
| REQ-008 | Cumprir a regra da tarefa externa não a reprova na checagem de test-first | functional | SRC-07 | E57 | coberto |
| REQ-009 | Uma decisão do dono dada na retomada é registrada como do dono, com Contradiz e a DEC contrariada marcada, ou a ação manda registrar pelo tracker antes de retomar | functional | SRC-08 | E58 | coberto |
| REQ-010 | A ação de decisão não sugere decidir em notes sem a etapa de registro | functional | SRC-08 | E58 | coberto |
| REQ-011 | A releitura para sem repetir quando o digest da linha confere e o cmdDigest difere; com o digest da linha diferente, é erro de cópia e ela repete | functional | SRC-10, SRC-13, SRC-18 | E59 | coberto |
| REQ-012 | A execução que criou o worktree _integracao o remove antes do erro de alvo igual ao branch de integração sem autorização, ou o erro diz o caminho e o comando de remoção | functional | SRC-10, SRC-13, SRC-17 | E59 | coberto |
| REQ-013 | Há teste da releitura com agente que não devolve resposta | non-functional | SRC-10, SRC-18 | E59 | coberto |
| REQ-014 | A contagem de testes usa o resumo do runner, e a saída dos testes não infla o total, nos caminhos js e agy | functional | SRC-10, SRC-22 | E60 | coberto |
| REQ-015 | O fecho pelo estado e o integrate gravam SHAs de 12 hex sem repetição | functional | SRC-10, SRC-20, DEC-014 | E61 | coberto |
| REQ-016 | O teste de processos espera o processo sumir e não mata um PID reaproveitado | non-functional | SRC-10, SRC-24 | E62 | coberto |
| REQ-017 | No ciclo de desenvolvimento, o aviso de clone não chama o arquivo do repositório de cópia do cache | functional | SRC-10, SRC-24 | E62 | coberto |
| REQ-018 | O comentário do preflight nomeia a medida antecipada como a primeira chamada de agente | non-functional | SRC-10, SRC-17 | E62 | coberto |
| REQ-019 | A documentação diz que a medida antecipada liga com targetBranch em args ou releaseBranch no release.config.json, não só no roadmap.config.json, e que a retomada a liga | functional | SRC-10, SRC-12, SRC-17 | E62 | coberto |
| REQ-020 | No caminho agy, o implementador recebe a linha de captura com a forma breve | functional | SRC-02 | E63 | coberto |
| REQ-021 | Os revisores do caminho agy leem o pacote de revisão em vez de um diff bruto | functional | SRC-02 | E63 | coberto |
| REQ-022 | A limpeza do roadmap-release agy remove as capturas antigas | functional | SRC-02 | E63 | coberto |
| REQ-023 | O caminho agy usa as correções de captura da 2.6.0: corte por 12 hexadecimais, linha gravada e pares por script | functional | SRC-02 | E63 | coberto |
| REQ-024 | O comportamento que a 2.7.0 acrescentou à captura e à retomada do caminho js está portado ao agy ou registrado como lacuna | functional | SRC-02, SRC-14 | E63 | a-esclarecer |
| REQ-025 | A retomada no agy não reintroduz a liberação de paralelo, inclusive em retorno antecipado, merge inacabado e queda | functional | SRC-10, SRC-23 | E63 | coberto |
| REQ-026 | O texto próprio do agy sobre tarefas já commitadas diz o que foi commitado, como o do caminho js | functional | SRC-06 | E63 | coberto |
| REQ-027 | O roadmap-release agy aplica o piso de testes removidos nos portões e no merge | functional | SRC-03 | E64 | coberto |
| REQ-028 | As revisões de plano e final do agy recebem a cláusula de testes removidos | functional | SRC-03 | E64 | coberto |
| REQ-029 | No agy, o plano congelado dispensa a spec na checagem | functional | SRC-03, SRC-14 | E64 | a-esclarecer |
| REQ-030 | A execução de comandos e o registro de veredito do agy estão em paridade ou registrados como lacuna | functional | SRC-03, SRC-14 | E64 | a-esclarecer |
| REQ-031 | A spec do gerador de pacote agy define como os agentes do Claude Code ficam fora do pacote | functional | SRC-04, SRC-14 | E65 | a-esclarecer |
| REQ-032 | A spec define a origem de cada plugin no marketplace agy como estrutura | functional | SRC-04 | E65 | coberto |
| REQ-033 | A spec mantém o texto específico do agy fora dos SKILL.md | constraint | SRC-04 | E65 | coberto |
| REQ-034 | A spec define como o roadmap-release é invocado explicitamente no agy | functional | SRC-04 | E65 | coberto |
| REQ-035 | Antes de publicar, uma decisão registrada diz se o lote pago entra, pela mudança na sequência de chamadas contadas | measurement | SRC-11, DEC-005 | E66 | coberto |
| REQ-036 | Com lote pago, a conferência do lote acusa subpasta fora do padrão e pasta sem transcrições em vez de custo zero | functional | SRC-10, DEC-004, SRC-25, DEC-013 | E69 | fora-de-escopo: DEC-022: lote dispensado; a conferência só serve ao lote (DEC-013) |
| REQ-037 | Com lote pago, o caminho com medida antecipada é medido ou fica registrado como não coberto | measurement | SRC-10, SRC-12, SRC-17 | E69 | fora-de-escopo: DEC-022: sem lote; a medida antecipada fica registrada como não coberta pelos limites (decisão 042 do pós-2.6.0) |
| REQ-038 | A versão nova do productivity-tools é publicada com os gates verdes e autorização do dono para main, push e tag | constraint | DEC-005, DEC-007, SRC-16 | E67 | coberto |
| REQ-039 | As issues resolvidas pelo roadmap são comentadas e fechadas com o sim do dono | functional | SRC-01, DEC-007 | E67 | coberto |
| REQ-040 | O roadmap-release.js fica em até 284.500 caracteres LF | constraint | SRC-11, SRC-15, DEC-006 | E55, E56, E57, E58, E59 | coberto |
| REQ-041 | Todo entregável que tocar o roadmap-release.js registra a paridade agy: portado ou pendente com a issue | constraint | SRC-11, SRC-15 | E55, E56, E57, E58, E59 | coberto |
| REQ-042 | Reduzir o que o haiku copia nas leituras assinadas | functional | SRC-05 | - | fora-de-escopo: DEC-009: o gatilho medido não disparou |
| REQ-043 | Aspas só quando necessárias no coordinator (P01) | functional | SRC-10, SRC-19 | - | fora-de-escopo: DEC-004 |
| REQ-044 | Investigar o teste instável da descoberta por páginas (P02) | non-functional | SRC-10, SRC-24 | - | fora-de-escopo: DEC-004: falhou uma vez e não se repetiu |
| REQ-045 | Impedir por código que o arnês grave um commit diferente do candidato exigido pela conferência do lote | functional | SRC-13, SRC-25 | - | fora-de-escopo: DEC-017, mitigado por procedimento (SRC-13); reavaliar com a DEC-005 se houver lote |
| REQ-046 | O checker não conta marcadores dentro de Changelog e Histórico de versões | functional | SRC-21 | E68 | coberto |
| REQ-047 | A referência de revisão do tracker manda ratificar a decisão do executor que a revisão cita | functional | SRC-21 | E68 | coberto |
| REQ-048 | A conferência do lote recebe o entregável por argumento | functional | SRC-25 | E69 | fora-de-escopo: DEC-022: lote dispensado (DEC-013) |
| REQ-049 | O run-batch monta o ambiente do claude: tira uma lista fechada de variáveis herdadas, mantém o login e define CLAUDE_CONFIG_DIR | functional | SRC-25 | E69 | fora-de-escopo: DEC-022: lote dispensado (DEC-013) |
| REQ-050 | O run-batch registra as sessões extras no aggregate.json | functional | SRC-25 | E69 | fora-de-escopo: DEC-022: lote dispensado (DEC-013) |
| REQ-051 | Mudar a cópia do comando de grupo e as aspas pedidas na #36 | functional | SRC-19 | - | fora-de-escopo: DEC-010 |
| REQ-052 | Vitest com dois blocos dá formato desconhecido e o portão usa o total do vitest | functional | SRC-22 | - | fora-de-escopo: DEC-010 |
| REQ-053 | Subcomandos do tracker para medições, publicações, remoção de pendência e lista do agora | functional | SRC-21 | - | fora-de-escopo: DEC-012 |
| REQ-054 | Ler o releaseBranch do roadmap.config.json para ligar a medida antecipada | functional | SRC-17 | - | fora-de-escopo: DEC-011 |
| REQ-055 | Perto do limite de célula, o fecho pelo estado e o integrate resumem a evidência com referência à lista completa | functional | SRC-10, SRC-20, DEC-014 | E61 | coberto |
| REQ-056 | O resultado de um portão agy lido da captura traz outPath e outSha | functional | SRC-03 | E64 | coberto |
| REQ-057 | No agy, o pulo da spec compara o blob da spec | functional | SRC-03, SRC-14 | E64 | a-esclarecer |
| REQ-058 | O run-batch recusa chave de API herdada sem a opção que a permite | functional | SRC-25 | E69 | fora-de-escopo: DEC-022: lote dispensado (DEC-013) |
| REQ-059 | A correção do plano atualiza os testes removidos declarados usados pelas revisões e pelo piso, no js e no agy | functional | DEC-021 | E70 | coberto |
<!-- /roadmap:requirements -->
