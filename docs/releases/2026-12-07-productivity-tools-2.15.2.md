# Nota de atualização: productivity-tools 2.15.2

Data: 2026-12-07. Sobre a 2.15.0.

Versão de correção que reúne o que foi integrado depois da 2.15.0: os entregáveis E132 a E139 e E142 do roadmap pós-2.15.0. Parte deles muda só documentos ou o arnês de medição (`tools/measure`), que não vai no plugin.

**Sem lote pago:** veja a seção "Medição".

**Por que 2.15.2:** o número 2.15.1 já é o da volta preparada para a 2.15.0, e não entra opção nova (decisão DEC-047 do roadmap).

## Antes e depois de atualizar

- Para atualizar: `claude plugin marketplace update claude-play`, `claude plugin update productivity-tools@claude-play` e `/reload-plugins` (ou reinicie).
- **Rode `/reload-plugins` ou reinicie a sessão antes de qualquer execução.** Os workflows do `roadmap-release`, o preflight, o rastreador e o `SKILL.md` do `roadmap-release` mudaram.
- **Uma entrega do `roadmap-release` em andamento, vinda da 2.15.0:** a retomada numa versão nova repete a revisão final já aprovada. Retomar na 2.15.2 uma execução parada na 2.15.0 não foi exercitado.

## O que muda

- **E132** ([spec](../plans/pos-2-15-0-E132/spec.md)): as pendências do roadmap anterior migram para o roadmap pós-2.15.0, a nota da 2.15.0 ganha uma Errata e o relatório da investigação de custo é corrigido. Só documentos.
- **E133** ([spec](../plans/pos-2-15-0-E133/spec.md)): o `run-batch.mjs` recusa um `--work` contaminado por `CLAUDE.md` antes de qualquer chamada paga e grava no `aggregate.json` se o lote teve defeito semeado ou `CLAUDE.md` de propósito. Só arnês.
- **E134** ([spec](../plans/pos-2-15-0-E134/spec.md)): o lote conta as instruções de `CLAUDE.md` injetadas nas sessões medidas e a trava de gasto para quando há alguma. Só arnês.
- **E135** ([spec](../plans/pos-2-15-0-E135/spec.md)): no registro de status, a tentativa seguinte a uma resposta prematura do `script-runner` recebe uma correção curta, sem trocar a escada de modelos.
- **E136** ([spec](../plans/pos-2-15-0-E136/spec.md)): o `SKILL.md` do `roadmap-release` manda ler o `operator.md` por seção, o README do plugin apresenta o `scripts/workflow-status.mjs` e o preflight passa a ler `includeCoAuthoredBy` (veja "Compatibilidade").
- **E137** ([spec](../plans/pos-2-15-0-E137/spec.md)): o resultado do workflow avisa "review logs not checked" quando os logs de revisão ficam fora da checagem do git por causa do `CMD_CAP`, e um ato humano e um critério sem evidência que nomeiam o mesmo critério geram uma só pendência.
- **E138** ([spec](../plans/pos-2-15-0-E138/spec.md)): na revisão final, só uma decisão que existe na tabela do roadmap desliga a parada por decisão; um `DEC-<n>` inexistente na nota do dono não desliga mais.
- **E139** ([spec](../plans/pos-2-15-0-E139/spec.md)): o rastreador tenta de novo a gravação diante de `EPERM`, `EBUSY` ou `EACCES` (3 tentativas por passo), o arquivo de portões da publicação roda o G5 nos 5 alvos e a investigação do `EADDRINUSE` fica preparada para uma sessão no Windows.
- **E142** ([spec](../plans/pos-2-15-0-E142/spec.md)): a descoberta do `roadmap-release` só reconhece merges feitos no alvo atual; merges de mesmo id de roadmaps antigos em outro alvo deixam de ser confundidos com os do card (os feitos no mesmo alvo ainda são).

## Compatibilidade

- Os agentes, os formatos `spec/1`, `plan/1` e `run/1`, os `compatibility` dos skills e a versão mínima do Claude Code não mudam: 2.1.332 para o `roadmap-release` e 2.1.322 para o `plan-coordinator`.
- **`includeCoAuthoredBy` (decisões DEC-046 e DEC-047 do roadmap).** `attribution` prevalece: a chave antiga `includeCoAuthoredBy` só conta quando nenhum arquivo de configurações define `attribution.commit` nem `attribution.pr`. Nesse caso, `false` faz o preflight devolver `trailerDisabled: true`. Com só `attribution.pr`, `trailerDisabled` é `false`.
- **Merges reconhecidos.** A descoberta passa a exigir o assunto `merge: <id> in <alvo>`; na 2.15.0 bastava começar por `merge: <id> `. Um merge feito à mão com outro assunto deixa de ser reconhecido por ele. O mesmo vale se a branch alvo mudar de nome entre uma execução interrompida, com o merge feito e não registrado, e a retomada: o card roda de novo, sem perda de conteúdo.
- Tamanho em caracteres LF (conferido com `node -e`, normalizando CRLF), com o limite entre parênteses:
  - `roadmap-release.js`: 236.713 (255.000); na 2.15.0 eram 235.625.
  - `release-specplan.js`: 76.711 (120.000); na 2.15.0 eram 76.486.
  - `coordinator.js`: 90.392 (95.000); não mudou.

## Medição

Nenhum lote pago foi rodado sobre a 2.15.2, então esta nota não afirma ganho nem perda de custo ou tempo. A medição da 2.15.0 ficou contaminada pela montagem do lote ([investigação](../reports/2026-12-07-investigacao-custo-2-15-0.md)). A base limpa é o entregável E141, que depende da autorização de gasto do dono (bloqueio BLQ-1 do roadmap).

## Como voltar (volta 2.15.3)

Prefira corrigir adiante numa `2.15.x`. Em último caso, a volta é a branch `volta/productivity-tools-2.15.3`, que tem o conteúdo da 2.15.0 fora de `docs/`, numerado 2.15.3; **publicá-la pede autorização explícita do dono**. Depois de publicada, atualize com `claude plugin marketplace update claude-play`, `claude plugin update productivity-tools@claude-play` e `/reload-plugins` (ou reinicie).

Ao voltar, perdem-se as correções listadas em "O que muda" que vão no plugin. Uma execução em andamento que retoma numa versão nova repete a revisão final.

## Limites conhecidos

- Os caminhos novos ou alterados dos prompts não foram exercitados num runtime real.
- Os [limites da nota da 2.15.0](2026-12-06-productivity-tools-2.15.0.md#limites-conhecidos) não foram reavaliados aqui.
