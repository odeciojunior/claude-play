# Requisitos

<!-- roadmap:requirements -->
| ID | Requisito | Tipo | Fontes | Entregáveis | Cobertura |
|---|---|---|---|---|---|
| REQ-001 | progress.mjs report imprime, por passo, status, tentativas, SHA e se o assunto do commit é do passo, e os commits de base..HEAD que não são de nenhum passo. | functional | SRC-01 | E159 | coberto |
| REQ-002 | O report imprime as entradas manuais abertas inteiras e os briefs que receberam texto ou aceite; a referência manda repassar a saída inteira. | functional | SRC-01 | E159 | coberto |
| REQ-003 | init --restart recusa substituir o estado de outro plano com state-other-plan; o mesmo plano continua sendo refeito. | functional | SRC-01 | E160 | coberto |
| REQ-004 | embed.mjs com comments="strip" retira só linhas inteiras de comentário dos blocos do coordinator.js, falha dentro de template literal e não muda os outros 4 alvos. | functional | SRC-01, SRC-04 | E161 | coberto |
| REQ-005 | O orçamento de 95.000 e o teto de 120.000 do coordinator.js não sobem, e a fase B termina com coordinator.js em até 90.392 caracteres LF. | constraint | SRC-01, DEC-002 | E161, E162, E163, E164 | coberto |
| REQ-006 | Cada achado da revisão final vai ao passo pass de maior número que lista o arquivo, só com os seus achados; final-gate defects aceita uma lista de passos. | functional | SRC-01 | E162 | coberto |
| REQ-007 | Achado sem arquivo, sem dono ou com dono externo para a execução com ask na rodada em que aparece, sem despachar correção. | functional | SRC-01 | E162 | coberto |
| REQ-008 | As ressalvas de DONE_WITH_CONCERNS ficam na nota do passo, aparecem na parada authorize dos dependentes e voltam em done com os achados não bloqueantes. | functional | SRC-01 | E163 | coberto |
| REQ-009 | A revisão prévia de passo externo retém o passo na primeira reprovação. | functional | SRC-01 | E164 | coberto |
| REQ-010 | Uma resposta recusada nomeia os valores aceitos, e cada entrada manual da parada ask lista os seus. | functional | SRC-01 | E164 | coberto |
| REQ-011 | Todo passo externo pendente recebe a revisão prévia na primeira execução, e a autorização continua pedida por passo quando ele fica pronto. | functional | SRC-01, DEC-003, DEC-004 | E165 | coberto |
| REQ-012 | O plan-author diz que a tarefa externa prova o efeito depois de feito e que efeito futuro ou de terceiro vai em needsPerson. | functional | SRC-01 | E166 | coberto |
| REQ-013 | Um progress.json criado pela 2.15.2 continua retomável depois de cada mudança do estado. | non-functional | SRC-01 | E162, E164, E165 | coberto |
| REQ-014 | Nenhum texto é rotulado como do dono e o relatório mostra toda resposta gravada. | functional | SRC-01, DEC-005 | E159 | coberto |
| REQ-015 | As entregas deste roadmap começam só depois da publicação de pos-2-15-2, a partir de release/pos-2.16.0. | constraint | SRC-01, DEC-007 | E159, E161 | coberto |
| REQ-016 | Os entregáveis 156 a 158 do plano (commit, marcador em files, resposta no brief). | functional | SRC-01, DEC-001 | - | fora-de-escopo: entram em roadmap-pos-2-15-2 (DEC-001) |
| REQ-017 | Publicação 2.17.0 com branch de volta, portões G2 a G8 na candidata e na volta e revisão T3. | constraint | SRC-01, SRC-02, SRC-03, DEC-009 | - | fora-de-escopo: ato do dono em pessoa, fora dos cards (DEC-006) |
| REQ-018 | Mudar o portão de revisão por passo de raciocínio 2 em lib/routing.mjs. | functional | SRC-01, DEC-008 | - | fora-de-escopo: observar no relatório e decidir depois de 2 ou 3 execuções (DEC-008) |
| REQ-019 | Acompanhar na próxima entrega real relançamentos, idas à pessoa, rodadas de revisão final, SHAs alheios e briefs editados fora da CLI. | measurement | SRC-01 | - | fora-de-escopo: acompanhamento sem gasto que não bloqueia; fica nas pendências |
| REQ-020 | Itens rejeitados ou adiados da seção 9 do plano (origem autodeclarada, herança de autorização, otimizações mecânicas e outros). | functional | SRC-01 | - | fora-de-escopo: fora do plano de propósito (SRC-01 seção 9) |
| REQ-021 | O portão Linux isolado roda sem Docker e sem o dono, com árvore e HOME limpos, sem rede, sem claude nem gh, repositório só para leitura e identidade git genérica. | functional | SRC-05, DEC-011 | E167 | coberto |
| REQ-022 | O portão isolado nunca roda sem isolamento: se unshare ou setpriv falham, sai com 2. | functional | SRC-05, DEC-011 | E167 | coberto |
| REQ-023 | A suíte roda em Windows real a cada publicação sem uma sessão manual no Windows. | functional | SRC-05, DEC-011 | E167 | coberto |
| REQ-024 | Node 24 e 26 são exercitados antes de cada publicação. | non-functional | SRC-05, DEC-011 | E167 | coberto |
| REQ-025 | A CI não usa segredos, só lê o repositório e não usa pull_request_target. | constraint | SRC-05, DEC-011 | E167 | coberto |
| REQ-026 | O resultado da CI para um SHA é conferido por um comando local que sai com 0 só se todos os jobs passaram. | functional | SRC-05, DEC-011 | E167 | coberto |
| REQ-027 | Regras, tabela de portões e arquivo de portões dizem a mesma coisa sobre G7 e G8. | constraint | SRC-05, DEC-011 | E167 | coberto |
| REQ-028 | O Docker sai do repositório só depois de uma publicação verde com o rito novo. | constraint | SRC-05, DEC-011 | E167 | coberto |
| REQ-029 | Nenhum código entregue aos usuários muda com o E167 e o suporte a Windows nativo continua. | constraint | SRC-05, DEC-011 | E167 | coberto |
| REQ-030 | Cada achado menor do roadmap-release em SRC-06 é corrigido com teste ou recusado com o motivo. | functional | SRC-06, DEC-011 | E168 | coberto |
| REQ-031 | Cada achado menor do plan-coordinator em SRC-06 é corrigido com teste ou recusado com o motivo. | functional | SRC-06, DEC-011 | E168 | coberto |
| REQ-032 | Cada achado menor do rastreador e da trava de gasto em SRC-06 é corrigido ou recusado com o motivo, incluindo escrever no CLAUDE.md a exceção que o dono ratificou. | functional | SRC-06, DEC-011 | E168 | coberto |
<!-- /roadmap:requirements -->
