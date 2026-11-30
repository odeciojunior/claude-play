# Nota de atualização: productivity-tools 2.8.0

Data: 2026-11-30. Sobre a 2.7.0. Entrega as correções de **E55** a **E64**, **E68** e **E70** e a spec do **E65**, do roadmap pós-2.7.0. Os formatos de spec, plano e roadmap continuam os mesmos, com duas checagens mais estritas (ver "Compatibilidade").

## O que muda

### Autorização, evidência, efeito externo e decisão do dono (E55 a E58)

- **Texto do `authorize-external` (E55, #30):** a ação de uma tarefa externa retida diz quais tarefas já estão commitadas no branch, ou que não há nenhuma, em vez de afirmar que as anteriores estão commitadas; quando é o caso, lista as que ainda rodam antes dela na retomada e as que também aguardam autorização. No agy o mesmo texto entrou com o E63.
- **Evidência é um comando só (E56, #33):** o `spec-tool check` e o `plan-tool check` recusam evidência executável com conector em prosa fora de aspas (`evidence-connector`). No `roadmap-release.js`, o agente de evidências é instruído a rodar cada linha como está escrita e, numa linha que não é um único comando, a não rodar e devolver exit 2 com o motivo.
- **Tarefa externa isenta de test-first (E57, #31):** o `plan-tool check` recusa `testFirst: true` em tarefa externa (`external-test-first`). A tarefa externa autorizada não recebe mais o pedido de test-first, uma checagem que roda o efeito vale como a execução única dele, e a conferência do par de testes não a reprova.
- **Decisão do dono pelo tracker (E58, #32, parcial):** para mudar uma DEC, a decisão do dono é registrada com o roadmap-tracker em `decisions.md` no branch alvo e commitada antes da retomada, que a cita em `notes`. O workflow registra apenas decisões do executor. O `spec-author` pode retirar o ruling que essa DEC resolve, e a revisão da spec considera que a cópia de `decisions.md` commitada no alvo vence.

### Releitura, contagem de testes, tracker e preflight (E59 a E62)

- **Releitura que para cedo (E59, #35; #34, item 3):** a releitura de um portão termina na recusa do `capture.mjs line` com o nonce pedido ou na primeira linha literal com esse nonce. Quando o alvo é o `integrationBranch` sem `allowIntegrationBranch` e a medida antecipada está ligada, o erro diz o caminho `_integracao` que pode ter ficado órfão e o comando `git worktree remove`; o workflow não o remove.
- **Contagem pelo resumo do runner (E60, #39, parcial):** o `test-extract.mjs` tira o formato e as contagens do resumo que o runner imprime no fim, e não da primeira linha parecida com um resumo. Vale no caminho js e no agy.
- **Evidência do tracker dentro do limite (E61, #37):** o `close-from-state` e o `integrate` gravam os SHAs novos cortados a 12 hexadecimais, sem repetir commit já citado. Quando a célula passaria de `limits.cellChars`, SHAs listados num arquivo de estado do coordinator viram a referência `+K SHAs em` (ou `+K SHAs in`) seguida do caminho do arquivo; se ainda não couber, o comando recusa com `cell-too-long` e não grava nada.
- **Preflight e teste de processos (E62, #41, itens 1 e 3; #34, itens 1, 2 e 4):** o teste de processos no Windows espera o processo sumir, no lugar da espera fixa de 500 ms, e não encerra um PID reaproveitado. O aviso de clone do preflight só chama de cópia do cache o arquivo que está no cache do plugin. O `operator.md` documenta quando a medida antecipada liga, na primeira execução e na retomada, e o comentário do preflight a nomeia como a primeira chamada de agente quando ela roda.

### Caminho agy (E63 a E65)

- **Captura, pacote de revisão, limpeza e retomada (E63, #13, #40 e #30 no agy):** nos dois workflows agy o implementador recebe a linha `CAPTURE:` na forma breve, e o revisor final lê o pacote do `review-package.mjs`. No `coordinator-agy.py`, o revisor de passo lê o diff do passo gravado em arquivo, e o revisor final recebe também o diff não commitado quando há passo `noCommit` com arquivos ou `commits: none`. No `roadmap-release-agy.py`, o test-first passa a exigir o par de capturas, uma linha de captura copiada com erro é relida por `capture.mjs line`, e a revisão normal de tarefa continua lendo o `git log -p`, como no js. A evidência de captura é removida por `capture.mjs prune` (no coordinator, no fim `done`; no release, na limpeza do entregável mesclado), e os `resumeArgs` do release agy não levam mais `parallelOk`.
- **Testes removidos e blob da spec (E64, #15):** o `roadmap-release-agy.py` aplica o piso de testes removidos nos portões e no merge (`test-extract.mjs removed`), passa a cláusula de testes removidos (`RM_CLAUSE`) às revisões de plano e final, devolve `outPath` e `outSha` no resultado do portão de testes lido pelo extrator, trata a retomada `finish-merge` com remoções declaradas, usa `--no-spec` no plano congelado e só pula a revisão da spec e a do plano quando o blob medido é o registrado.
- **Pacote nativo agy (E65, #16):** entra só a spec do gerador (`docs/plans/pos-2-7-0-E65/spec.md`). Não há código do gerador nem pacote nesta versão.

### Marcadores, revisão da estratégia e correção do plano (E68, E70)

- **Tracker (E68, #38, parcial):** o aviso `[markers]` deixa de contar `ASSUMPTION` e `UNSOURCED` nas seções de nível 2 `Changelog`, `Version history` e `Histórico de versões`. A revisão da estratégia manda ratificar, antes da aprovação, a decisão do executor ainda pendente que ela absorve ou cita.
- **Testes removidos depois da correção do plano (E70):** no `roadmap-release.js`, a correção do plano passa a atualizar os testes removidos declarados que as revisões e o piso leem (`planLoad = again`). No agy esse comportamento já valia desde o E64, e o E70 só acrescentou testes em `roadmap-release-agy.test.mjs`.

### Checker 2.8.0

O `check-roadmap.mjs` passa a se identificar como `2.8.0 format 1`. As pastas de roadmap recebem a cópia nova pelo passo 2 do roadmap-tracker (`refresh-checker`), que só copia quando o checker novo não acha erros na pasta.

*(Fora do pacote do plugin, em `tools/measure`, os braços que copiam o `roadmap-release.js` foram recopiados e uma sonda foi ajustada à regra da tarefa externa.)*

## Compatibilidade

Os formatos continuam: `format 1`, `spec/1` e `plan/1`. Duas checagens ficam mais estritas:

- Uma spec ou um plano com conector em prosa na evidência executável agora é recusado (`evidence-connector`): `e`, `ou`, `and`, `or` ou `+` soltos no meio do comando. Una os comandos com `&&`; um conector que é argumento vai entre aspas.
- Um plano com `testFirst: true` em tarefa externa agora é recusado (`external-test-first`) e passa a precisar de `testFirst: { exempt: "<motivo>" }`. Se a tarefa entrega código, ele e o teste dele vão numa tarefa interna anterior.

**Execuções em andamento.** Um plano gravado pela 2.7.0 numa dessas formas (o exemplo de formato da 2.7.0 tinha uma tarefa externa com `testFirst: true`) é recusado na retomada. Se puder, termine as execuções em andamento antes de atualizar. Se não:

- No `roadmap-release`, o entregável para como `infra` com `plan load: integrity digest not confirmed (…)`, com o erro do `plan-tool` entre parênteses. Rodar de novo repete a parada: corrija o plano no branch do entregável, faça o commit e retome.
- No `plan-coordinator`, a parada é `plan-changed`, mesmo sem o plano ter mudado. Corrija o plano; a saída é `init --restart`, que descarta o progresso.

## Medição

- Pela `DEC-022` não houve lote pago: a sequência de chamadas contadas do caminho medido (`parada-retomada` sem antecipação) é a da 2.7.0.
- Os limites da 2.7.0 seguem: `opus 5`, `sonnet 11`, `ponderado sem haiku 420` e `haiku 52` como limite de alerta.
- Eles não cobrem a medida antecipada, os caminhos raros alterados (E57, E59, E70), o caminho agy nem os tokens dos prompts maiores.

## Limites conhecidos

- **Lacunas agy** (README do plugin, "Open gaps"):
  - não há pacote nativo agy (#16);
  - `spec-writer` e `plan-writer` leem o arquivo do agente no disco e não recebem a nota de ferramentas;
  - a base não é medida antes da descoberta;
  - a escolha do dono é registrada como ruling do executor (#32);
  - os comandos rodam por subprocesso, então `BASH_RUN` e o limite `CMD_CAP` do `run-record approve` não se aplicam (os vereditos passam pelo mesmo `recordVerdict` do js);
  - nenhum item do checklist de entrega confere a paridade entre os workflows `.js` e `.py`;
  - `CAPTURE:`, o pacote de revisão e o piso de testes removidos só foram provados em runtime simulado.
- **Fora desta versão:** #36 (`DEC-010`); #42 (`DEC-022`, `DEC-017`); os subcomandos novos pedidos na #38 (`DEC-012`); os itens de `vitest` da #39 (`DEC-010`); o item 2 da #41 (`P02`); e a #20 (`DEC-009`).
- **Medida antecipada (`DEC-011`):** continua desligada na primeira execução quando `releaseBranch` está só no `roadmap.config.json`. Para ligá-la, passe `targetBranch` ou defina `releaseBranch` no `release.config.json`; uma retomada com os `resumeArgs` do resultado final, que levam `targetBranch`, também a liga.
- **Resíduo da #32:** `approve-ruling` (recusa em `notes`) e `human-input` com a decisão ainda gravam a escolha do dono como ruling do executor, e o porte agy está pendente.
- **Correção do plano numa retomada (achado do E70, nos dois caminhos):** a correção recarrega o plano sem `frozenTaskDiffs` e sem avisar das tarefas congeladas; numa retomada com nota, pode mudar ou renumerar uma tarefa já commitada sem parar.
