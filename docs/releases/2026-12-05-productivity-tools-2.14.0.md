# Nota de atualização: productivity-tools 2.14.0

Data: 2026-12-05. Sobre a 2.13.0.

Entrega os cards **E130** e **E131** do roadmap pós-2.10.4. Os dois mexem em como as revisões do `roadmap-release` rodam: as lentes spec e quality de cada tarefa saem juntas, e uma retomada pode reaproveitar a medida de gates e a revisão final quando o alvo só ganhou os commits de status e de relatório da execução.

**Publicada sem o lote pago do cenário fixo, por ordem do dono (DEC-062).** O roadmap pede esse lote antes de publicar os dois cards. Nenhum ganho e nenhum achado de revisão foi medido numa execução real: só há os testes e o executor simulado.

**A versão mínima do Claude Code não muda.** O `roadmap-release` continua pedindo a 2.1.332 ou mais recente.

## Antes e depois de atualizar

- Para atualizar: `claude plugin marketplace update claude-play`, `claude plugin update productivity-tools@claude-play` e `/reload-plugins` (ou reinicie).
- **Rode `/reload-plugins` ou reinicie a sessão antes de qualquer execução.** O workflow e o texto do agente `task-reviewer` mudaram.
- **Uma entrega do `roadmap-release` em andamento, vinda da 2.13.0:**
  - a revisão final, se já estava aprovada, roda de novo (com a integridade de testes, quando configurada): a aprovação gravada só vale para a mesma versão do plugin, e o registro da 2.13.0 não tem os campos que o reaproveitamento do E131 exige;
  - o prep de gates da 2.13.0 não é transportado sobre os commits de status e de relatório; ele só é reaproveitado como antes, com a mesma ponta do alvo, o mesmo conjunto de gates e a base verde;
  - as aprovações de spec e de plano não dependem da versão do plugin e continuam sendo reaproveitadas quando conferem;
  - um registro de parada `stale-evidence` da 2.13.0 não vale na 2.14.0: o entregável segue o caminho comum, com as revisões.

  Retomar na 2.14.0 uma execução parada na 2.13.0 não foi medido.
- O `plan-coordinator` não muda nesta versão. Para relançar uma execução dele em andamento, vale o de sempre (seção "Relaunch" do `delegation-protocol.md`): carregue o skill de novo depois da atualização e troque o `progress` dos args pelo `scripts/progress.mjs` da pasta nova.

## O que muda

### Lentes spec e quality em paralelo (E130)

- Na revisão de cada tarefa, a rodada 1 das lentes spec e quality sai junta, spec antes de quality, e o workflow espera as duas antes de qualquer correção.
- Quando a lente spec chama uma correção, a quality revisa de novo em modo `restricted` (`E<n>:t<k>:quality-restricted1`): só as correções da spec e os próprios achados ainda abertos, mesmo com `taskReview.restricted` desligado. Se um achado da quality 1 não tem `id`, essa rodada é uma revisão quality completa; se a quality 1 não devolveu nada, a repetição (`quality1b`) é completa, como antes.
- A rodada restrita sem nenhum achado aberto continua julgando o diff das correções e não passa por si só (frase nova no `task-reviewer`, DEC-061).
- **No executor simulado**, o caminho feliz de uma entrega com 5 tarefas continua com 51 chamadas, e o teto de latências em série que o teste afirma passa de 48 para 43.
- Fora do caminho feliz há revisão a mais: quando a spec corrige, a quality 1 já rodou e a quality roda de novo sobre as correções; quando o ciclo da spec falha ou para pela pessoa, a quality 1 é descartada.
- Para o `roadmap-release.js` caber no limite, comentários dele foram movidos, sem reescrita, para `workflow/maintainer-notes.md` (inclusive o cabeçalho ARGS e RETURN).

### Retomada reaproveita a medida verde e a revisão final (E131)

- Numa retomada depois de uma parada que chegou ao relatório, a base verde dos gates e a revisão final aprovada são reaproveitadas só quando o alvo não ganhou nada além dos commits de status da própria execução (com exatamente os assuntos que ela gera, tocando só os arquivos de status do roadmap) e de relatórios de execução (um commit com um único arquivo `docs/reports/<data>-<ids>-run.md`), e a branch só difere do commit revisado nesses arquivos, iguais aos do alvo. A aprovação final continua exigindo a mesma spec, o mesmo plano e a mesma versão do plugin; o prep, o mesmo conjunto de gates.
- Qualquer outro commit, inclusive uma decisão do dono, mede e revisa de novo. Repositório com ref de substituição (`git replace`), enxertos ou história rasa nunca reaproveita por essa prova. Erro de git durante a prova também cai no caminho comum.
- A prova é feita por script (`run-record.mjs`), só com objetos do git. Os gates medidos na branch depois da revisão final continuam rodando.
- Registros gravados pela 2.13.0 não são transportados.
- O `run-record` passa a ler repositórios cuja listagem de arquivos passa de 1 MiB (da ordem de 10 mil arquivos); antes, o `key` e o `approve` falhavam neles.
- O `operator.md` descreve o novo reaproveitamento.

## Compatibilidade

- Os `compatibility` dos skills, a lista de workflows do `plugin.json`, os agentes (continuam 9), os formatos `spec/1` e `plan/1` e o checker do roadmap não mudam. Nenhum argumento novo para quem lança os workflows.
- O `run.json` ganha `at` e `roadmapDir` na aprovação final, e o prep ganha `roadmapDir`. O `run-record key` aceita um terceiro argumento opcional, a ponta do alvo.
- Tamanho em caracteres LF: `roadmap-release.js` de 254.408 para 249.841 (limite 255.000). `release-specplan.js` e `coordinator.js` não mudam.

## Medição

- Nenhuma execução real da 2.14.0 foi medida antes da publicação, e esta nota não promete economia de custo ou de tempo (DEC-062). As contagens acima vêm dos testes e do executor simulado. Também não foi medido se a revisão em paralelo ou a restrita deixa passar um achado que a 2.13.0 pegaria.

## Como voltar (volta 2.14.1)

Prefira corrigir adiante numa `2.14.x`. Em último caso há a branch `volta/productivity-tools-2.14.1`, com o conteúdo da 2.13.0 numerado 2.14.1, criada logo depois desta candidata; **publicá-la pede autorização explícita do dono**. Depois de publicada, atualize com `claude plugin marketplace update claude-play`, `claude plugin update productivity-tools@claude-play` e `/reload-plugins` (ou reinicie) e, numa execução do `plan-coordinator` em andamento, carregue o skill de novo antes de relançar, trocando o `progress` pelo `scripts/progress.mjs` da pasta nova.

Ao voltar, perde-se:

- as lentes spec e quality em paralelo e a quality restrita depois da correção da spec (as duas voltam a rodar em série);
- o reaproveitamento da medida verde e da revisão final sobre os commits de status e de relatório;
- a leitura pelo `run-record` de repositórios com listagem acima de 1 MiB;
- o `maintainer-notes.md` (os comentários voltam ao `roadmap-release.js`) e o texto novo do `operator.md`, do `config.md` e do `task-reviewer`.

O que a 2.14.1 faz com o que a 2.14.0 gravou: ignora `final.at`, `final.roadmapDir` e o `roadmapDir` do prep. A aprovação final da 2.14.0 não vale nela (versão diferente) e a revisão final roda de novo; o prep só é reaproveitado com a mesma ponta do alvo.

## Limites conhecidos

- Os dois revisores da rodada 1 podem reexecutar checks ao mesmo tempo no mesmo worktree. É um risco conhecido, não medido numa execução real.
- A retomada de uma execução que morreu depois de uma das duas chamadas paralelas terminar só foi provada no diário simulado; no runtime real do Workflow não foi verificada.
- A prova do E131 vale sobre o conteúdo, não sobre a autoria: um commit feito à mão com exatamente um assunto que a execução gera, tocando só arquivos de status, é aceito; o mesmo vale para um commit com um único relatório de execução.
- No caminho sem reaproveitamento, objetos do git substituídos (`git replace`) continuam sendo lidos como antes. É uma lacuna anterior ao E131.
- Uma mudança feita entre a prova do reaproveitamento (a leitura do `run-record key`) e o merge de entrega não é vista. É a mesma janela que já existia no sync.
- Quando a medida é reaproveitada, os limiares de total e de testes pulados vêm das contagens da árvore medida: num projeto em que a contagem depende de arquivos `.md` do roadmap ou do relatório, a conferência de total pode ficar um pouco mais frouxa.
- Dos [limites da nota da 2.13.0](2026-12-04-productivity-tools-2.13.0.md#limites-conhecidos), esta versão trata os dois primeiros: a revisão final repetida na retomada de uma execução terminada em falha (só nas condições acima) e as lentes em paralelo com quality restrita (AC4 e AC5 do E125). Os demais continuam valendo.
