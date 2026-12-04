# Nota de atualização: productivity-tools 2.12.0

Data: 2026-12-04. Sobre a 2.11.0.

Entrega os cards **E119** e **E120** do roadmap pós-2.10.4. É a primeira versão do roadmap que muda o `roadmap-release.js`: o trecho de spec e plano passa a um workflow filho, e as leituras fatiadas saem em paralelo.

**Pede Claude Code 2.1.332 ou mais recente.** É a versão em que a sonda viu a composição de workflows funcionar; se uma versão anterior também serve, não foi medido. O lançamento de reserva pelo caminho do script saiu.

## Antes e depois de atualizar

- **Antes de atualizar, feche as entregas em andamento do `roadmap-release`.** Retomar na 2.12.0 uma execução parada na 2.11.0 não foi medido.
- **Claude Code anterior à 2.1.332:** fique na 2.11.0.
- Para atualizar: `claude plugin marketplace update claude-play`, `claude plugin update productivity-tools@claude-play` e `/reload-plugins` (ou reinicie).

## O que muda

### Spec e plano num workflow filho (E119)

- O pai chama `productivity-tools:release-specplan` com `workflow()` para a spec e o plano de cada entregável. Os rótulos, modelos e esforços das chamadas no caminho feliz são os mesmos no executor simulado.
- As funções puras que pai e filho usam passam a `lib/release-shared.mjs`, embutida nos dois arquivos.
- O `roadmap-release.js` caiu de 286.255 para 246.928 caracteres LF (já com o E120); o filho `release-specplan.js` tem 75.181.
- O lançamento pelo caminho do script (`scriptPath`) saiu do `SKILL.md`: quando o lançamento pelo nome falha, o skill informa o erro e para.
- O preflight confere o limite de 524.288 bytes (512 KiB) em todo arquivo listado em `workflows` no `plugin.json`, não só no pai.

### Leituras fatiadas em paralelo (E120)

- A fatia 0 sai sozinha, como antes; as demais saem juntas. Vale para a descoberta, a carga de spec e plano e as releituras, no pai e no filho.
- No executor simulado, uma leitura fatiada leva no máximo duas latências em série (quatro quando precisa da rodada de releitura).
- No caminho feliz, as chamadas, os nonces e os prompts são os mesmos de antes.
- Numa leitura que falha, as fatias já despachadas terminam a própria regra de repetição: são no máximo 5 chamadas por fatia por rodada, o mesmo teto de antes, mas uma falha pode gastar mais chamadas que na versão em série.
- O prompt do implementador leva sempre a linha `CAPTURE`; o texto dos caminhos que já a levavam não muda.

## Compatibilidade

- `compatibility` do skill `roadmap-release`: Claude Code 2.1.332 ou mais recente.
- O `plugin.json` passa a listar três workflows. **O filho `release-specplan` fica visível para quem usa o plugin:** aparece como comando `/productivity-tools:release-specplan`, como workflow que dá para lançar e como skill listado em toda sessão (medido numa sonda com um plugin descartável; um plugin não tem como esconder um workflow). Não o lance direto: sem o pai ele devolve `status: "error"` sem despachar agente. Para bloquear o lançamento direto, use uma regra de negação `Workflow(productivity-tools:release-specplan)`; na sonda, a regra não afetou a chamada pelo pai.
- Os formatos `spec/1` e `plan/1`, o checker do roadmap, o `coordinator.js` e os args do `roadmap-release` não mudam.
- O arnês de medição do repositório (`tools/measure`, fora do pacote) passa a ler pai e filho e recusa um plugin sem o `release-specplan.js`.

## Medição

- Nenhuma execução real da 2.12.0 foi medida antes da publicação, e esta nota não promete economia de custo ou de tempo. A conferência no cenário fixo vem depois da publicação, contra a [linha de base da 2.10.4](../reports/2026-12-04-E104-linha-de-base-2-10-4.md).

## Como voltar (volta 2.12.1)

Prefira corrigir adiante numa `2.12.x`. Em último caso há a branch `volta/productivity-tools-2.12.1`, com o conteúdo da 2.11.0 numerado 2.12.1; publicá-la pede autorização explícita do dono. Depois de publicada, atualize com os mesmos comandos acima. Ao voltar, a spec e o plano voltam para dentro do `roadmap-release.js`, as leituras fatiadas voltam a sair em série e o lançamento pelo caminho do script retorna.

## Limites conhecidos

- O `release-specplan` nunca rodou no runtime real. A composição de workflows só foi sondada em modo sem interface, com um plugin descartável carregado por `--plugin-dir`. A conferência no cenário fixo, com parada e retomada, depois da publicação, é a primeira execução real.
- Não foram medidos o diálogo de aprovação do filho na interface interativa (o `SKILL.md` libera só o pai) nem se um workflow lançado por caminho alcança o filho pelo nome.
- Não foi medido o limite de agentes simultâneos nem o efeito das fatias em paralelo sobre o limite de taxa. A guarda é a repetição por fatia.
- Se o orçamento de tokens acabar no meio das fatias da descoberta, a execução para como `slice k: no answer` e a causa real não aparece.
- O filho recebe as instruções montadas na chamada. Com mais de um entregável em andamento, uma atualização da linha de base feita por um merge durante a spec ou o plano de outro não aparece na linha "gates at the base of the target" desses prompts.
- O conselho de reverter commits de uma tarefa já commitada (no `roadmap-release.js` e no `operator.md`) continua não fazendo a tarefa voltar a rodar.
