# Nota de atualização: productivity-tools 2.14.2

Data: 2026-12-05. Sobre a 2.14.0.

Versão de correção do `roadmap-release`, com dois ajustes no texto de prompts: o comando do `key` no `sync` e a linha de trailer nos commits de merge. Nenhum comportamento novo e nenhuma mudança no formato dos registros.

**Não medida num lote pago.** A mudança de prompt está verificada só no texto: testes e executor simulado. O comportamento medido é o da 2.14.0, no [lote pago do cenário fixo](../reports/2026-12-05-lote-2-14-0.md).

**Por que 2.14.2:** o número 2.14.1 é o da branch de volta da 2.14.0.

**A versão mínima do Claude Code não muda.** O `roadmap-release` continua pedindo a 2.1.332 ou mais recente.

## Antes e depois de atualizar

- Para atualizar: `claude plugin marketplace update claude-play`, `claude plugin update productivity-tools@claude-play` e `/reload-plugins` (ou reinicie).
- **Rode `/reload-plugins` ou reinicie a sessão antes de qualquer execução.** O workflow mudou.
- **Uma entrega do `roadmap-release` em andamento, vinda da 2.14.0:** a aprovação final gravada e um registro de parada `stale-evidence` só valem para a mesma versão do plugin. A revisão final já aprovada roda de novo (com a integridade de testes, quando configurada), e o entregável com o registro de parada segue o caminho comum. As aprovações de spec e de plano não dependem da versão. Retomar na 2.14.2 uma execução parada na 2.14.0 não foi medido.
- O `plan-coordinator` não muda nesta versão. Para relançar uma execução dele em andamento, vale o de sempre (seção "Relaunch" do `delegation-protocol.md`): carregue o skill de novo depois da atualização e troque o `progress` dos args pelo `scripts/progress.mjs` da pasta nova.

## O que muda

### Comando do `key` sozinho na linha, no `sync`

- No prompt do `sync`, o comando `run-record.mjs ... key` agora fica sozinho na última linha; a frase que mandava rodá-lo depois do merge vem antes dele.
- No lote pago da 2.14.0, o agente levou a palavra `run` para o comando como argumento em **4 de 6** primeiras chamadas. A falha foi fechada: o agente refez o comando, ou o registro veio vazio e houve releitura da chave; uma ponta errada faria a revisão final rodar de novo.

### Trailer nos commits de merge

- Os dois comandos de merge, o do `sync` e o da entrega, passam a levar a linha de trailer `Co-Authored-By` da execução (por padrão `Co-Authored-By: Claude <noreply@anthropic.com>`; o argumento `trailer`, quando informado e aceito, vale no lugar).
- No lote pago da 2.14.0, o commit de sincronização saiu sem a linha em 2 dos 6 casos, e o de entrega, nas três execuções.

## Compatibilidade

- Os `compatibility` dos skills, os agentes, os argumentos dos workflows, os formatos `spec/1`, `plan/1` e `run/1` e o checker do roadmap não mudam.
- Tamanho em caracteres LF: `roadmap-release.js` de 249.841 para 249.907 (limite 255.000).

## Medição

- Nenhuma execução real da 2.14.2 foi medida, e esta nota não afirma que um agente real passe a rodar o comando certo ou a gravar o trailer em todos os casos.
- Os números da seção "O que muda" são os observados na 2.14.0, no [relatório do lote](../reports/2026-12-05-lote-2-14-0.md).

## Como voltar (volta 2.14.3)

Prefira corrigir adiante numa `2.14.x`. Em último caso, a volta é a branch `volta/productivity-tools-2.14.3`, com o conteúdo da 2.14.0 numerado 2.14.3; **publicá-la pede autorização explícita do dono**. Depois de publicada, atualize com `claude plugin marketplace update claude-play`, `claude plugin update productivity-tools@claude-play` e `/reload-plugins` (ou reinicie) e, numa execução do `plan-coordinator` em andamento, carregue o skill de novo antes de relançar, trocando o `progress` pelo `scripts/progress.mjs` da pasta nova.

Ao voltar, perdem-se as duas correções: a frase volta a ficar colada ao comando do `key`, e os comandos de merge voltam a sair sem a linha de trailer. Como a versão muda, a aprovação final e o registro de parada gravados pela 2.14.2 não valem na 2.14.3.

## Limites conhecidos

- A correção do comando do `sync` e a do trailer não foram exercitadas num runtime real.
- Os [limites da nota da 2.14.0](2026-12-05-productivity-tools-2.14.0.md#limites-conhecidos) continuam valendo. O [relatório do lote](../reports/2026-12-05-lote-2-14-0.md#limites) lista o que segue sem prova.
