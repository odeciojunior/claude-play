# Nota de atualização: productivity-tools 2.9.0

Data: 2026-12-03. Sobre a 2.8.0. Entrega as fases A e B do roadmap pós-2.8.0: **E71** a **E83**, **E98** e **E100**. Os formatos de spec, plano e roadmap continuam os mesmos, com uma chave opcional nova no plano (ver "Compatibilidade").

## O que muda

### Menos chamadas e menos espera (E71 a E76)

- **Captura no Windows (E71):** o `capture.mjs` acha o programa pelo `PATH` e pelo `PATHEXT`, inclusive shims `.cmd` e `.bat`, sem passar o comando inteiro a um shell. Argumento que não pode ser escapado com segurança é recusado, a saída do shim chega à captura e a saída 9009 vira "programa não encontrado".
- **Passo do coordinator (E72):** o commit de cada passo sai de um script só (`commit-step.mjs`), numa chamada por passo.
- **Revisões e portão de onda (E73):** os passos em revisão de uma onda são revisados em paralelo. O plano pode declarar `waveTest` para o portão das ondas intermediárias; a última onda roda o comando inteiro. `runToken` curto é recusado.
- **Pré-merge do modo Agent (E74):** `pre-merge.mjs` confere par test-first, pacote de revisão, integridade dos testes e gates, escolhe os gates pelo diff e reusa a medida quando a árvore do merge é igual à validada. Worktree com mudança não commitada e teste pulado novo reprovam.
- **Medida e prosa (E75, E76, E82):** `session-metrics` grava duração e contagem por ferramenta (fora do pacote do plugin); os agentes citam `arquivo:linha`, gravam scripts pela ferramenta de escrita, conferem teste externo antes de gastar cota, buscam testes globais de invariantes e conferem a lista de campos da fonte.

### Estado da entrega (E77 a E81)

- **Tarefa commitada é congelada na correção do plano (E77):** uma correção que muda conteúdo ou número de tarefa commitada restaura o último plano aceito e para com `plan-frozen-tasks`.
- **Decisão do dono (E78, #32):** `decision`, `approve-ruling` e `human-input` mandam registrar a decisão pelo roadmap-tracker, no alvo, antes da retomada.
- **Revisão pelo pacote (E79):** a revisão final e a revisão de tarefa leem o arquivo do `review-package.mjs`.
- **Plano antigo (E80):** recusa por regra nova diz a regra, no `progress.mjs` e no `roadmap-release`, onde passa a ser falha de conteúdo.
- **Estado antes de parar (E81):** o `reviews.md` é gravado depois dos portões, a parada por autorização ou `BLOCKED` registra o estado, a falha do registro não perde o `inflight-add` e o `block-open` marca a nota da linha em andamento.

### plan-coordinator (E83)

- Todo `git` leva `-C` com a raiz do plano, a captura sai com `--brief` e a linha JSON chega inteira ao revisor.
- Revisão de passo e final leem um pacote em `<raiz>/.pt-review/`, pasta que o git ignora; passo `noCommit` aparece na revisão final.

### Testes deste repositório (E98, E100)

- Os testes agy foram divididos em arquivos menores e a suíte passa num container Linux (`tools/gate/linux-run.mjs`, fora do pacote do plugin). O comportamento do plugin não muda por isso.

## Compatibilidade

- `waveTest` é opcional no `plan/1`; sem ele o portão de onda roda o comando inteiro, como antes.
- No resumo do plano, o tier de revisão de uma tarefa sem portão passa a sair vazio (`null`, ou `-` na tabela).
- Um plano antigo recusado por uma regra do `plan-tool` (`evidence-connector`, `external-test-first`) agora para como falha de conteúdo no `roadmap-release`. Com tarefas já commitadas e nota, é preciso corrigir o `plan.md` no branch do entregável.
- O `plan-coordinator` recusa `runToken` com menos de 16 caracteres; o do `progress.mjs token` tem 32.
- **Execuções em andamento:** se puder, termine as execuções antes de atualizar.

## Medição

- Sem lote pago: em relação à 2.8.0, as chamadas contadas do caminho medido são as mesmas em número, modelo e esforço; a única reordenação é o registro final das revisões, que passa para depois dos portões.
- Os limites da 2.7.0 seguem: `opus 5`, `sonnet 11`, `ponderado sem haiku 420` e `haiku 52` como limite de alerta. Eles não cobrem os tokens dos revisores que leem o pacote em partes.

## Limites conhecidos

- **Nenhuma mudança própria do agy foi portada.** O que vem das funções e dos scripts compartilhados com o `.js` já vale lá: a revisão de tarefa pelo pacote, a comparação de tarefas congeladas que ignora `covers` e o `inflight-add` como primeiro comando do registro. As lacunas de cada card estão na seção "Open gaps" do README do plugin.
- Tarefa commitada pode mudar `covers` sem ser acusada; a regra de só retirar um critério removido é apenas texto do prompt.
- Tarefa externa que voltou `BLOCKED` e teve o efeito concluído depois continua `BLOCKED` e sai da lista de efeitos executados do relatório.
- `block-close` não retira o prefixo de bloqueio da nota em andamento.
