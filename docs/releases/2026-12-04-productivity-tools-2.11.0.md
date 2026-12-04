# Nota de atualização: productivity-tools 2.11.0

Data: 2026-12-04. Sobre a 2.10.4.

**O suporte ao Antigravity (agy) foi removido nesta versão. A 2.10.4 (tag `productivity-tools--v2.10.4`) é a última versão que o tem. Quem usa o plugin pelo Antigravity deve ficar na 2.10.4.**

Entrega os cards **E103** e **E108** a **E117** do roadmap pós-2.10.4 e as correções da revisão da candidata (**E118**). O `roadmap-release.js` e o `coordinator.js` são idênticos aos da 2.10.4; das libs em `lib/`, a única mudança é a saída do `agy-routing.mjs`. O formato dos blocos `spec/1` e `plan/1` e o checker do roadmap não mudam; o check do plano ganha uma recusa e um aviso (ver "Compatibilidade").

## Antes e depois de atualizar

- **Antes de atualizar, feche as entregas em andamento do `plan-coordinator` e do `roadmap-release`:** o `plan-tool` passa a recusar dependência para tarefa de número maior (`dep-forward`), e tarefas já commitadas não se renumeram. Um plano do `plan-coordinator` em andamento com essa dependência para com a pergunta da regra nova, que manda corrigir o `plan.md`, rodar `init --restart` e relançar. No `roadmap-release`, um plano recusado por ela para como falha de conteúdo.
- **Antigravity:** termine na 2.10.4 o que estiver em andamento por lá e não atualize esse uso.
- **O preflight do `roadmap-release` pode parar onde antes passava:** um `jq` ou `flock` quebrado que um gate configurado usa vira erro. No Linux, a ferramenta ausente conta como quebrada; no Windows, a ausente é só aviso (ver "Preflight").
- **Gate de testes vitest verde passa a usar os números do script**, não os do agente (ver "Vitest").
- Para atualizar: `claude plugin marketplace update claude-play`, `claude plugin update productivity-tools@claude-play` e `/reload-plugins` (ou reinicie).

## O que muda

### Remoção do Antigravity (agy) (E103)

- Saem os workflows em Python (`coordinator-agy.py` e `roadmap-release-agy.py`), a ponte `agy-bridge.py`, a lib `agy-routing.mjs` e os testes e fixtures deles.
- Sem a ferramenta `Workflow`, o `roadmap-release` e o `plan-coordinator` param antes de qualquer comando, dizem que precisam dela e não perguntam nada.
- No preflight, o `discover` perde a opção `--page`, e o texto `agy` de `--declare-permissions` deixa de ter tratamento especial.
- Os ramos de Antigravity saem dos `SKILL.md` e das referências, e a lista de lacunas do porte no README do plugin dá lugar a uma nota de duas linhas. O `SKILL.md` do `plan-coordinator` caiu de 5.814 para 4.062 bytes.

### Plano e tracker (E114)

- O `plan-tool check` recusa sempre a dependência para tarefa de número maior (`dep-forward`), e o autor do plano passa a numerar as tarefas nessa ordem; no modo `adopt`, reordena e registra a reordenação.
- O `verify-commit` do `roadmap.mjs` ganha `containing`: as branches, branches remotas e tags que contêm o commit. A chave `refs` não muda.
- A saída em texto dos comandos que criam um ID passa a mostrá-lo.

### Captura, revisão e implementador (E110, E111, E116)

- **Linha de captura (E110):** ganha `treeHash` (hash da árvore de trabalho, `null` se ela mudou durante o comando ou não pôde ser lida; o índice real não é tocado) e `durationMs`.
- **Revisor (E110):** quando o `treeHash` é o da árvore do commit medido e a saída mostra ao menos um teste executado, o `task-reviewer` confia na captura e reexecuta no máximo a checagem estreita. Uma tarefa retomada continua sendo reexecutada.
- **Implementador (E110, E116):** roda o teste direcionado no ciclo vermelho-verde e a suíte completa uma vez; lê arquivo grande por trechos, não relê o que já leu, prefere Edit a Write e aponta a linha de captura no relatório em vez de colar a saída.
- **Stdin (E110):** os agentes com Bash leem a entrada de `/dev/null` e guardam scripts descartáveis em `.pt-review/` ou fora da árvore.
- **Espera em fatias (E111):** o `capture.mjs run` ganha `--wait-max <s>` (1 a 280) e `--total-max <s>` (padrão 3600), e há o subcomando `wait --id`. Se o comando não termina no limite, sai um envelope sem `digest`, com exit 3, que não vale como resultado; um trabalho encerrado pelo prazo ou dado por perdido sai com 4. O `run` encerra trabalhos com o prazo vencido e o `prune --task-prefix` encerra os das pastas que apaga, com a identidade do processo conferida. Sem `--wait-max`, o `run` continua bloqueando como antes. No Windows, com `PT_CAPTURE_DETACH=0` ou sem `/proc` legível (em qualquer sistema), a opção é aceita e ignorada. Os agentes e os workflows do plugin não passam a opção sozinhos.
- **Tarefa grande (E116):** o `plan-tool check` avisa (`task-too-big`) quando uma tarefa com arquivos tem mais de 5 critérios em `covers` ou mais de 5 checagens. É só aviso.

### Preflight (E112)

- A saída ganha `environment`, com as sondas de `flock` e `jq` e, no Windows, de `core.fileMode` e da criação de processos.
- Ferramenta quebrada (saída diferente de 0, `\r` na saída, ou ausente fora do Windows) usada por um gate vai para `errors`, com o nome do gate; sem gate que a use, vai para `warnings`. No Windows, ferramenta não encontrada é só aviso, porque a sonda não usa o PATH do Git Bash. Estouro do prazo de 10 s é sempre aviso. `core.fileMode` ligado e criação lenta de processos no Windows também são só avisos.
- **Lista de autorizações antes do `run`:** `preflight.mjs <pasta> --authorize-external '<lista atual>' --deliverable <E>` lê um plano já escrito e imprime os itens com `@fingerprint` que a execução vai pedir. **A lista não autoriza nada:** a resposta é da pessoa, item a item; um "sim" genérico não libera nenhum, e nem agente nem delegado responde por ela. Uma tarefa que já tem commits no branch também é listada, e nomeá-la não decide sozinho o que a execução faz com ela (ver `operator.md`, "The list before the run").

### Vitest (E115)

- Num gate de testes, uma execução verde e única do vitest (exit 0, nenhum teste falhou, nenhuma suíte ou erro não tratado, sem resumo do `node --test` junto) passa a entregar `failedNames: []`, e o gate usa os totais do extrato; um gate com `ignoreFailuresWhenChanged` continua com os números do agente.
- Em qualquer outro caso `failedNames` é `null` e valem os números do agente, como antes. Os nomes dos testes que falharam não são lidos.
- O `test-extract.mjs removed` só confirma um teste removido quando a saída gravada é do `node --test`; nas demais, o par fica não verificado.

### Diagnóstico de parada e modo Agent (E108, E109, E113)

- **`verify-run.mjs explain` (E113):** resume numa linha JSON uma execução parada (execução, fase, causa, agentes abertos e mais longos, comandos cortados por prazo), também em modo Agent. O `roadmap-release` passa a usá-lo quando o resultado não é `done`, em vez de ler transcrições na sessão principal.
- **Leitor de transcrições (E108):** o plugin ganha o `transcript-reader.mjs`, que o `explain` usa.
- **Modo Agent (E109):** o `operator.md` define os níveis Leve, Padrão, Pesado e Publicação, a classificação (caminho sensível, efeito externo, apagamento ou 4 tarefas ou mais sobem para Pesado), as regras de todos os níveis e uma esteira opcional de 2 cards.

*(Fora do pacote do plugin: o coletor de custo e tempo do E108 fica em `tools/measure`.)*

### Relatório de saúde do WSL (E117)

- O `health-report.sh` volta a listar os discos do Windows montados em `/mnt/<letra>` e mostra a versão do WSL sem letras espaçadas (`wslinfo` primeiro; sem ele, `wsl.exe`).

### Correções da revisão da candidata (E118)

- Depois do diagnóstico de uma parada, a retomada em sessão limpa só vale quando não há pergunta de autorização pendente ou a resposta da pessoa já está nos args de retomada. A fonte é o relatório commitado (ou os itens curtos aprovados, sem relatório); a saída do `explain` é só diagnóstico e nunca fonte de args.
- Nas regras do modo Agent, nenhum agente ou delegado responde a uma autorização de efeito externo: só a pessoa.

## Compatibilidade

- `dep-forward` é a única recusa nova do check do plano; `task-too-big` é um aviso novo.
- Sem o Antigravity: os skills `roadmap-release` e `plan-coordinator` exigem a ferramenta `Workflow`, e `discover --page` passa a ser argumento inválido.
- A saída do preflight ganha `environment`, a do `verify-commit` ganha `containing` e a linha de captura ganha `treeHash` e `durationMs`. Os campos anteriores continuam.
- A cópia do `check-roadmap.mjs` das pastas de roadmap não precisa ser atualizada.

## Medição

- Nenhum lote pago mediu a 2.11.0, e esta nota não promete economia de custo ou de tempo. A [linha de base da 2.10.4](../reports/2026-12-04-E104-linha-de-base-2-10-4.md) foi medida antes dela.

## Como voltar (volta 2.11.1)

Prefira corrigir adiante numa `2.11.x`. Em último caso há a branch `volta/productivity-tools-2.11.1`, com o conteúdo da 2.10.4 numerado 2.11.1; publicá-la pede autorização explícita do dono. Depois de publicada, atualize com os mesmos comandos acima. Ao voltar, o porte para o Antigravity retorna, o `plan-tool` volta a aceitar dependência para tarefa posterior, o preflight deixa de testar `flock` e `jq` e somem o `explain`, a lista de autorizações antes do run e o `--wait-max` do `capture.mjs`.

## Limites conhecidos

- A espera em fatias ainda não foi sondada no Git Bash do Windows; no Windows o `run` bloqueia como antes.
- No `--wait-max`, um descendente fora do grupo do comando sobrevive ao prazo total, e membros do grupo podem restar se o trabalhador morrer depois do líder.
- No `explain`, um apóstrofo encerra um caminho na limpeza, e um nome final com espaço deixa a cauda à mostra.
- Um gate vitest verde com outro runner na mesma captura conta só o vitest.
- Os agentes passam a acrescentar `< /dev/null` aos comandos; não foi medido se o comando assim composto ainda casa com as regras de permissão em `acceptEdits`, então pode surgir pedido ou negação de permissão no meio de uma entrega.
- Duas corridas raras na espera em fatias: se o trabalhador demorar mais de 10 s para arrancar, o `wait` pode dar o trabalho por encerrado com o comando ainda por rodar; um `prune --task-prefix` que caia entre o início do comando e o registro dele pode deixar o comando órfão.
- O conselho de reverter commits de uma tarefa já commitada (no `roadmap-release.js` e no `operator.md`) não faz a tarefa voltar a rodar.
