# Nota de atualização: productivity-tools 2.13.0

Data: 2026-12-04. Sobre a 2.12.0.

Entrega os cards **E122**, **E123**, **E124**, **E125** (só as fatias 1 e 2), **E126**, **E127** e **E129** do roadmap pós-2.10.4, mais o cumprimento tardio de um critério do **E112**. Mexe nas retomadas e nas viagens de agente do `roadmap-release`, nos commits do `plan-coordinator` e traz dois agentes novos para as etapas inline.

**A versão mínima do Claude Code não muda.** O `roadmap-release` continua pedindo a 2.1.332 ou mais recente.

## Antes e depois de atualizar

- Para atualizar: `claude plugin marketplace update claude-play`, `claude plugin update productivity-tools@claude-play` e `/reload-plugins` (ou reinicie).
- **Rode `/reload-plugins` ou reinicie a sessão antes de qualquer execução.** Sem isso, as chamadas aos agentes novos `workflow-step` e `workflow-reviewer` podem falhar. Como o runtime do Workflow relata um agente desconhecido não foi medido. Se logo depois da atualização a execução parar com "null preflight agent" (ação `preflight:other`) ou "the do-not check returned nothing", ou for rejeitada na fase Preflight, recarregue e rode de novo.
- **Uma entrega do `roadmap-release` em andamento, vinda da 2.12.0, repete a revisão final uma vez**, se já a tinha aprovada: o registro antigo não tem o campo de versão, e a aprovação final agora só vale para a mesma versão do plugin. Retomar na 2.13.0 uma execução parada na 2.12.0 não foi medido.
- **Para relançar uma execução do `plan-coordinator` em andamento, carregue o skill de novo depois da atualização** (ou relance de uma sessão nova) e troque o `progress` dos args pelo caminho de `scripts/progress.mjs` da pasta nova do skill, sem reaproveitar o do `resumeArgs` antigo. Com o caminho antigo, a execução chama os scripts da versão anterior, que recusam as opções novas do `commit-step.mjs`, e para no primeiro commit. Se o plano exige corpo de commit, passe também `commitBody`. Os passos estão na seção "Relaunch" do `delegation-protocol.md` do skill.
- **As etapas inline e as revisões inline do `roadmap-release` passam a rodar como `workflow-step` e `workflow-reviewer`, que não carregam o `CLAUDE.md` do projeto.** As regras do projeto chegam a eles pelo `projectContext` da configuração, colado no bloco `PROJECT` dos prompts. Quando o `projectContext` é só o ponteiro para o `CLAUDE.md`, o `workflow-step` não abre o arquivo, a não ser nas correções de spec e de plano, na etapa de docs ou quando um passo numerado o nomeia; o `workflow-reviewer` só o abre quando o prompt pede conferir decisões ou regras dele, ou o nomeia fora do bloco. Regra que precisa valer nas outras etapas deve estar escrita no próprio `projectContext`.

## O que muda

### Retomadas do roadmap-release sem repetir o aprovado (E122)

- Uma falha depois da revisão final aprovada grava a aprovação, com a árvore do commit revisado. A retomada só a reaproveita com spec, plano, árvore, ponta do alvo e versão do plugin iguais; uma correção commitada depois da revisão faz revisar de novo. Veja o limite sobre execução que terminou, abaixo.
- A saída do `run-record key`, copiada por um agente, passa a ser assinada. Se a cópia não confere, a leitura é repetida até duas vezes. O motivo de não reaproveitar a revisão de spec ou de plano vai para as `concerns` (`spec review not reused: <motivo>`).
- O registro no roadmap passa a reprovar só erro novo do checker, comparado com a primeira leitura válida da invocação. Um erro antigo não reprova mais o registro nem os docs.

### Medida antecipada acha o prep da parada (E129)

- A parada que grava spec e plano grava também o prep no diretório git comum. A retomada pode reaproveitar essa base só com o mesmo conjunto de gates, a mesma ponta do alvo e a base verde; nos outros casos, mede como antes. Veja o limite abaixo.

### Evidência externa obsoleta para cedo (E123)

- Quando, nos gates da branch antes do merge, o gates-fix volta bloqueado e a evidência de aceitação falhou só em linhas externas, com os gates verdes, a parada grava esse estado. Uma execução nova sem mudança para logo depois do setup, sem revisão, com a ação nova `stale-evidence`. Ela vale só no modo `run`, sem nota do dono para o entregável, com a mesma versão do plugin, o mesmo `beforeEvidence` e as autorizações das linhas; na branch, só commits de registro desde a medida; no alvo, só mudança na pasta do roadmap ou em relatórios de execução.
- Para seguir: atualize o estado externo e, **só depois da confirmação da pessoa**, adicione um commit vazio `<E>: external state refreshed` na branch do entregável.

### Agentes enxutos nas etapas inline (E124)

- Dois agentes novos, ambos sem `CLAUDE.md` e sem modelo nem esforço próprios: `workflow-step` (Bash, Read, Write, Edit) para as etapas mecânicas e as correções inline, e `workflow-reviewer` (somente leitura) para as revisões de spec, plano, conflito, correção e delta. O plugin passa de 7 para 9 agentes.
- As chamadas do `roadmap-release.js` e do `release-specplan.js` passam a ter `agentType`. O card não muda modelo nem esforço. O `coordinator.js` fica como estava neste ponto.
- No modo Agent, o `operator.md` manda a revisão de plano para o `workflow-reviewer`, com opus e esforço médio, e o prompt nomeia os arquivos que ela confere.

### Menos chamadas no roadmap-release (E125, fatias 1 e 2)

- `spec-tool load` e `plan-tool load` entregam numa chamada o que a carga fazia em cinco.
- Quando a medida antecipada é aceita (agora ela precisa trazer `envFacts`), uma conferência por script (`preflight.mjs recheck`, num `script-runner`) toma o lugar do agente `preflight`. Se a conferência recusa, o `preflight` roda inteiro e mede de novo.
- **No executor simulado**, o caminho feliz de uma entrega com 5 tarefas cai de 59 para 51 chamadas, e as latências em série de 56 para no máximo 48 (o teste afirma o teto).
- **As lentes spec e quality em paralelo não são entregues**, nem a quality em modo `restricted` depois de correção da spec: a fatia 3 saiu porque, depois das duas primeiras, o `roadmap-release.js` já passava do tamanho que o plano exigia para começá-la (DEC-051). As duas lentes continuam em série.

### Retomada com discovery compacta (E126)

- O workflow pede `discover --compact`: um card fora de candidatura sai só com o que o workflow lê dele. Com `force`, a discovery sai completa, como antes.
- **No roadmap pós-2.10.4 deste repositório**, medido na árvore desta candidata, a discovery cai de 11 para 4 fatias. **No executor simulado**, com um roadmap de teste com 18 cards fora de candidatura, cada um dos cinco caminhos comparados (execução nova e quatro retomadas) faz 8 chamadas a menos. Em outro roadmap o número depende de quantos cards estão terminados ou descartados.

### plan-coordinator: commits em lote e corpo de commit (E127)

- Argumento novo `commitBody`: o corpo que as `constraints` do plano exigem nos commits de tarefa (por exemplo uma linha `Co-Authored-By`) chega ao git. Até 1.000 caracteres, e 3.000 codificado; sem ele, o commit sai só com o assunto.
- Os passos de uma onda são commitados num processo, que grava os eventos, numa chamada `commit:w<onda>` (mais de uma quando o lote não cabe). Havendo eventos na fila, eles são gravados antes, numa chamada a mais.
- A varredura de retomada é uma chamada `sweep:git-status`, em vez de uma por passo commitado.
- As fatias da leitura do estado, depois da primeira, saem em paralelo. Numa leitura que falha, isso pode gastar mais chamadas que em série.

### Recomendação sobre includeGitInstructions (E112)

- O `operator.md` recomenda `includeGitInstructions: false` na sessão que lança o workflow; o skill nunca muda configuração. A [sonda](../reports/2026-12-04-sonda-prefixo-cache.md) mediu só `haiku`, em oito sessões curtas (cerca de 5 mil tokens de contexto), pela ferramenta Agent, na CLI 2.1.336: com um commit entre dois agentes, o segundo leu do cache 83,8% do contexto do primeiro, contra 100% com a opção. `sonnet`, `opus`, contextos grandes, agentes lançados pelo runtime do Workflow e o que um agente perde sem o retrato do git não foram medidos.

## Compatibilidade

- Os `compatibility` dos skills, a lista de workflows do `plugin.json`, os formatos `spec/1` e `plan/1` e o checker do roadmap não mudam. O `plan-coordinator` ganha o argumento opcional `commitBody`.
- O `run.json` ganha a versão do plugin na aprovação final e, na parada por evidência externa, o registro `stale`.
- Tamanhos em caracteres LF: `roadmap-release.js` de 246.928 para 254.408 (limite 255.000); `release-specplan.js` de 75.181 para 76.328; `coordinator.js` de 90.087 para 94.551, com o orçamento elevado para 95.000 (DEC-044).

## Medição

- Nenhuma execução real da 2.13.0 foi medida antes da publicação, e esta nota não promete economia de custo ou de tempo. As contagens acima vêm do executor simulado ou da discovery deste repositório. A execução paga no cenário fixo faz parte do card E128.

## Como voltar (volta 2.13.1)

Prefira corrigir adiante numa `2.13.x`. Em último caso há a branch `volta/productivity-tools-2.13.1`, com o conteúdo da 2.12.0 numerado 2.13.1, criada logo depois desta candidata; **publicá-la pede autorização explícita do dono**. Depois de publicada, atualize com os mesmos comandos acima, rode `/reload-plugins` (ou reinicie) e, numa execução do `plan-coordinator` em andamento, carregue o skill de novo antes de relançar, trocando o `progress` como abaixo.

Ao voltar, perde-se:

- a aprovação final gravada na falha, a chave assinada com leitura repetida e o checker que reprova só erro novo;
- o prep gravado pela parada no diretório git comum e a parada cedo `stale-evidence`;
- os agentes `workflow-step` e `workflow-reviewer`: as etapas inline voltam ao agente padrão;
- a carga única, a conferência por script no lugar do `preflight` e a discovery compacta;
- no `plan-coordinator`, o `commitBody` (os commits voltam a sair só com o assunto), o commit em lote, a varredura numa chamada e as fatias em paralelo;
- no `operator.md`, a recomendação sobre `includeGitInstructions` e a ação `stale-evidence`.

O que a 2.13.1 faz com o que a 2.13.0 gravou:

- `run.json`, o prep do diretório git comum e `progress.json` têm o mesmo formato. A 2.13.1 ignora `final.version` e o registro `stale`: reaproveita a aprovação final e o prep quando conferem, e um entregável parado por `stale-evidence` segue o caminho comum, com as revisões.
- Os `resumeArgs` do `plan-coordinator` trazem `commitBody`, que a 2.13.1 aceita e ignora (os commits seguintes saem sem corpo), e o `progress` da pasta da 2.13.0. Troque-o pelo `scripts/progress.mjs` da pasta da 2.13.1: o `delegation-protocol.md` da 2.13.1 não pede isso, e a pasta da 2.13.0 sai do cache em 14 dias.
- Um roadmap com erro antigo do checker volta a reprovar todo registro e os docs.

## Limites conhecidos

- **Retomar uma execução que terminou em falha ainda repete a revisão final aprovada** (DEC-052): o relatório e o status gravados no alvo movem a ponta dele. Pelo mesmo motivo, a medida de gates gravada pela parada só é reaproveitada quando a execução foi cortada antes do relatório. Cobrir isso pede card novo.
- AC4 e AC5 do E125 (lentes em paralelo e quality restrita) não são entregues, ainda que a suíte passe.
- Defeito anterior ao E127, no `plan-coordinator`: uma correção do portão final num passo já commitado pode não ser commitada se a execução morrer antes do veredito, porque a varredura de retomada pula o passo com revisão pendente e roda uma vez só.
- No `plan-coordinator`, um passo devolvido ao commit sem mudança nos arquivos e sem commit achável pelo assunto é gravado com o SHA do `HEAD`.
- Na parada cedo do E123, uma mudança de estratégia dentro da pasta do roadmap não conta como mudança no alvo: para a revisão rodar, passe uma nota ou faça um commit na branch do entregável. O `doNow` é impreciso sobre o alvo: diz que só houve commits de registro desde a medida, mas a pasta do roadmap no alvo pode ter mudado.
- O ponteiro que o preflight deriva para o `projectContext` ainda diz que o `CLAUDE.md` "já está no contexto"; para o `workflow-step` e o `workflow-reviewer` isso não vale, como o `config.md` avisa: regra que precisa valer sempre vai escrita no próprio `projectContext`.
- O registro do checker compara no máximo os 10 códigos de erro que a leitura devolve: com a lista cortada, um erro antigo que estava fora dela pode ser tomado por novo.
- O conselho de reverter commits de uma tarefa já commitada (no `roadmap-release.js` e no `operator.md`) continua não fazendo a tarefa voltar a rodar.
- O custo de uma discovery perdida citado no `operator.md` (cerca de 23 agentes e 250 mil tokens) não foi medido de novo com a discovery compacta.
