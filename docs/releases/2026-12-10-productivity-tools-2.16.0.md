# Nota de atualização: productivity-tools 2.16.0

Data: 2026-12-10. Sobre a 2.15.2.

Versão que reúne os entregáveis E143 a E158 do roadmap pós-2.15.2: correções das falhas de sessão da 2.15.2. Uma parte muda só testes, documentos do repositório ou o arnês de medição (`tools/measure`), que não vai no plugin.

**Sem lote pago:** veja a seção "Medição".

**Por que 2.16.0:** o dono fixou o número na decisão DEC-010 do [roadmap](../plans/roadmap-pos-2-15-2/decisions.md): este roadmap publica a 2.16.0, com volta 2.16.1, e o seguinte publica a 2.17.0.

## Antes e depois de atualizar

- Para atualizar: `claude plugin marketplace update claude-play`, `claude plugin update productivity-tools@claude-play` e `/reload-plugins` (ou reinicie).
- **Rode `/reload-plugins` ou reinicie a sessão antes de qualquer execução.** Mudaram os agentes, os workflows do `roadmap-release`, o preflight, o rastreador, o planejador, o `plan-coordinator` e as ferramentas de spec, plano e captura.
- **Se você usa `reject` ou `ratify --amend` do rastreador à mão ou em script:** acrescente `--origin` (veja "Compatibilidade").
- **Se o seu `release.config.json`, ou a tabela `roadmap:gates` da estratégia quando não há config, cita o sistema em prosa num comando de portão:** corrija antes de rodar (veja "Compatibilidade").
- **Uma entrega do `roadmap-release` em andamento, vinda da 2.15.2:** a retomada numa versão nova repete a revisão final já aprovada. Retomar na 2.16.0 uma execução parada na 2.15.2 não foi exercitado.

## O que muda

- **E143** ([spec](../plans/pos-2-15-2-E143/spec.md)): no `roadmap-release`, o exit de cada critério executável vem da linha assinada do `capture.mjs`, não do relato do agente; sem linha válida o critério não passa.
- **E144** ([spec](../plans/pos-2-15-2-E144/spec.md)): o `plan-tool` recusa a evidência que lê `state.md`, `log.md` ou `decisions.md` da pasta do roadmap do plano, e um ato reservado à pessoa vai em `needsPerson`, não em `externalEffects`.
- **E145** ([spec](../plans/pos-2-15-2-E145/spec.md)): a correção do plano é proibida de mudar a spec; se a spec commitada muda, a execução para, não grava decisão e mostra os comandos de restauração.
- **E146** ([spec](../plans/pos-2-15-2-E146/spec.md)): nos registros que o `roadmap-release` commita, os caminhos do repositório e das worktrees viram `<repo>` e `<wt>`, e os logs de portão são citados por sha256 e caminho relativo ao git-dir.
- **E147** ([spec](../plans/pos-2-15-2-E147/spec.md)): o `spec-tool` aceita `blq` nulo, o `plan-tool` ignora crases ao comparar títulos de tarefa, e `--help` no `plan-tool`, no `spec-tool` e no `capture` sai com 0.
- **E148** ([spec](../plans/pos-2-15-2-E148/spec.md)): o texto dos agentes manda agrupar heredoc e pipe antes do `< /dev/null`, usar o `timeout` do Bash em vez de `sleep`, e diz aos autores onde fica o `release.config.json` e quais são os limites e tipos aceitos.
- **E149** ([spec](../plans/pos-2-15-2-E149/spec.md)): o código da recusa do rastreador aparece na linha de resumo e no stderr, a mensagem de tamanho diz o máximo, a de id desconhecido diz como citar outro roadmap, e `--dry-run` fora de lugar deixa de gravar.
- **E150** ([spec](../plans/pos-2-15-2-E150/spec.md)): uma pasta de roadmap nova nasce com o bloco `releases` vazio, e `release` cria o bloco quando falta e nenhum outro entregável já foi publicado.
- **E151** ([spec](../plans/pos-2-15-2-E151/spec.md)): a coluna Origem recebe o texto de `--origin`. No arnês (fora do plugin), o `lote-gate.mjs` recusa autorizações de gasto já consumidas, deixa de aceitar a origem `user` e só lê o `decisions.md` da pasta de roadmap do lote.
- **E152** ([spec](../plans/pos-2-15-2-E152/spec.md)): o preflight recusa um comando de portão que traz o sistema em prosa.
- **E153** ([spec](../plans/pos-2-15-2-E153/spec.md)): um item humano que repete, pelo id `H<n>`, um item `needsPerson` da spec não vira segunda pendência, e o relatório lista as pendências sobrepostas com o comando `drop-pending`.
- **E154** ([spec](../plans/pos-2-15-2-E154/spec.md)): a descoberta do `roadmap-release` ignora merges anteriores à criação da pasta do roadmap.
- **E155** ([spec](../plans/pos-2-15-2-E155/spec.md)): um teste do `capture` deixa de depender do relógio de parede, e as regras do repositório apontam a branch de release atual. Só testes e documentos.
- **E156** ([spec](../plans/pos-2-15-2-E156/spec.md)): no `plan-coordinator`, um passo cujo arquivo declarado nunca foi commitado para com erro, em vez de ser registrado com o SHA de um commit alheio.
- **E157** ([spec](../plans/pos-2-15-2-E157/spec.md)): o `plan-tool` recusa marcador ou curinga (`<`, `>`, `*`, `?`) nos caminhos de `files`.
- **E158** ([spec](../plans/pos-2-15-2-E158/spec.md)): o código anexa o texto de uma resposta ao brief do passo, e um brief mudado fora da CLI não é executado sem ser aceito de novo.

## Compatibilidade

- Os nomes e versões dos formatos `spec/1`, `plan/1` e `run/1` não mudam. O `spec/1` ficou mais tolerante (`blq` nulo) e o `plan/1` ganhou duas regras de check (abaixo) e passou a ignorar crases ao comparar o título da tarefa com o da seção. Os `compatibility` dos skills e a versão mínima do Claude Code também não mudam: 2.1.332 para o `roadmap-release` e 2.1.322 para o `plan-coordinator`.
- **Agentes.** Nove arquivos de agente mudaram só no corpo do texto, não no frontmatter: `final-reviewer`, `implementer`, `plan-author`, `script-runner`, `spec-author`, `task-reviewer`, `test-integrity`, `workflow-reviewer` e `workflow-step`.
- **`--origin` no rastreador.** `reject` e `ratify --amend` passam a exigir `--origin <texto>` (sem ele, recusa `origin-required`, exit 2). `add-decision` aceita a opção e, com ela, grava a linha já vigente; não combina com `--act`. `ratify` sem `--amend` não a aceita.
- **Autorização de gasto.** A CLI recusa gravar as origens `dono` e `dono (delegado, opus)`, sem diferenciar maiúsculas: uma autorização de gasto só é registrada pelo dono em pessoa (decisão DEC-012, ainda pendente de ratificação). Como o dono a registra continua em aberto. `executor` também é recusado em `--origin`.
- **`--dry-run`.** Só `close-from-state` o aceita; nos outros comandos é erro de uso e nada é gravado.
- **Regras novas no check do plano.** `file-placeholder` (marcador ou curinga em `files.create`, `files.modify` ou `files.test`) e `evidence-roadmap-folder` (comando de evidência que lê `state.md`, `log.md` ou `decisions.md` da pasta citada no plano). Numa execução retomada da 2.15.2 com um plano que as viola:
  - no `plan-coordinator`, vem uma pergunta (`ask`) que nomeia os códigos e manda corrigir o plano (ou a spec), rodar `init --restart` e relançar sem `answers`;
  - no `roadmap-release`, um plano commitado reaproveitado como está para a entrega com `plan refused by a plan-tool rule` e o código.
- **Commit de passo no `plan-coordinator`.** Um caminho declarado que não está no índice nem no histórico para a execução com `failed at stage files`. Um passo que não escreve nada no repositório deve estar marcado `noCommit`.
- **Comando de portão em prosa.** O preflight recusa um comando, derivado da estratégia ou lido do `release.config.json`, que tenha `windows`, `macos` ou `linux` como palavra solta fora de aspas. **Um `release.config.json`, ou uma coluna Command da tabela `roadmap:gates`, escrito com esse texto precisa ser corrigido:** o comando fica só com o comando, o sistema vai na coluna Environment, e uma palavra que é argumento vai entre aspas.
- **Briefs do `plan-coordinator`.** `init` grava `briefs/digests.json`. Um brief editado à mão, ausente ou sem entrada nele, de um passo que não está `pass` nem `skip`, faz a execução perguntar antes de seguir. Depois de conferir o texto, rode `progress.mjs brief <progress.json> --step <n> --accept` e relance sem `answers`; num passo externo, a revisão prévia e a autorização são refeitas. Um estado criado na 2.15.2, sem `digests.json`, é lido como antes. `brief --accept` recusa com `external-not-voidable` (passo externo `waiting-manual` com revisão ou autorização: restaure o texto, ou aceite quando estiver `pending`) e com `brief-missing`. Também num estado da 2.15.2, `answer` com `value` ou `rerun` e `--text` anexa o texto ao brief; se a gravação falhar, o estado fica gravado e `apply` sai com 2.
- **Evidência de aceite no `roadmap-release`.** Cada comando executável dos critérios roda por `capture.mjs run`; um comando que o `capture` recusa (por exemplo, no Windows, um argumento que não dá para escapar no `cmd.exe`) faz o critério falhar com `no valid capture line`. A saída fica em `<git-dir>/pt-evidence/<E>-evidence/`.
- **Merges reconhecidos.** A descoberta passa a ignorar merges anteriores ao commit que trouxe o `roadmap.config.json` da pasta para a branch alvo. Quando esse commit não é encontrado (pasta não commitada ali ou clone raso), vale o comportamento anterior, com um aviso do preflight.
- **Bloco `releases` do `state.md`.** Pasta nova nasce com ele vazio. Com o bloco presente, um `set-status` para um status publicado antes de `release` é recusado (`released-no-package`): rode `release` primeiro. Numa pasta sem o bloco, `release` o cria, salvo se outros entregáveis já estão publicados; nesse caso recusa com `releases-missing` e a lista deles (o mesmo código quando o bloco existe mas está quebrado: repare-o, nunca crie um segundo).
- **Arnês de medição.** O `--decisions` do `lote-gate.mjs` precisa ser o `docs/plans/<pasta do lote>/decisions.md` do próprio checkout.
- Tamanho em caracteres LF (conferido com `node`, normalizando CRLF), com o limite entre parênteses; os valores da 2.15.2 foram medidos na tag `productivity-tools--v2.15.2`:
  - `roadmap-release.js`: 242.080 (255.000); na 2.15.2 eram 236.713.
  - `release-specplan.js`: 78.939 (120.000); na 2.15.2 eram 76.711.
  - `coordinator.js`: 90.392 (95.000); não mudou.

## Medição

Nenhum lote pago foi rodado sobre a 2.16.0 (decisão DEC-006 do roadmap), então esta nota não afirma ganho nem perda de custo ou tempo. A medição da 2.15.0 ficou contaminada pela montagem do lote ([investigação](../reports/2026-12-07-investigacao-custo-2-15-0.md)). A base limpa continua sendo o entregável E141, que segue bloqueado no [roadmap pós-2.15.0](../plans/roadmap-pos-2-15-0/state.md) à espera da autorização de gasto do dono (bloqueio BLQ-1 daquele roadmap).

## Como voltar (volta 2.16.1)

Prefira corrigir adiante numa `2.16.x`. Em último caso, a volta é a branch `volta/productivity-tools-2.16.1`, que tem o conteúdo da 2.15.2 fora de `docs/`, numerado 2.16.1; **publicá-la pede autorização explícita do dono**. Depois de publicada, atualize com `claude plugin marketplace update claude-play`, `claude plugin update productivity-tools@claude-play` e `/reload-plugins` (ou reinicie).

Ao voltar, perdem-se as mudanças listadas em "O que muda", inclusive as proteções do `lote-gate.mjs`, que está fora de `docs/`. Uma execução em andamento que retoma numa versão nova repete a revisão final.

O que foi criado na 2.16.0 se comporta assim sob a 2.16.1:

- O rastreador não conhece `--origin`: `reject`, `ratify --amend` e `add-decision` com a opção saem com `usage: unknown option --origin` (exit 2). Tire a opção dos scripts.
- Uma spec com `blq` nulo é recusada (`field-type`), e um plano cujo título de tarefa difere do da seção só por crases é recusado (`task-title-differs`; no `plan-coordinator`, vira `plan-changed`).
- `briefs/digests.json` é ignorado, então um brief editado à mão volta a ser executado sem pergunta.
- Uma decisão gravada com `--origin` diferente de `user` não é lida como a decisão de autonomia do executor.

## Limites conhecidos

- O `release-specplan.js` está acima do número de 78.000 caracteres de um critério do E144; o teto em vigor é 120.000 (decisão DEC-011, pendente de ratificação).
- O `roadmap-release.js` tem pouca folga: 12.920 caracteres até o teto de 255.000 e 920 até os 243.000 usados como critério neste roadmap.
- `plan-coordinator`: se a gravação do texto de uma resposta no brief falha logo depois de o estado ser gravado, a execução em curso pode seguir sem o texto, e a pergunta só aparece no lançamento seguinte. O mesmo vale para um resumo de brief que ficou antigo: bloqueia o próximo lançamento, não a execução em curso. O item de autorização continua com o mesmo texto depois de o brief mudar, e o código não prova quem respondeu.
- `roadmap-release`: quando a spec lista `H1`, todo item posterior que traz `H1` é tratado como a mesma pendência.
- `roadmap-release`: a mensagem que pede a decisão do dono ainda diz "a DEC of origin user", embora o rastreador agora grave o texto de `--origin`.
- `roadmap-release`: os comandos `drop-pending` do relatório começam por um marcador `<trackerCli>`, que representa o `roadmap.mjs` do rastreador.
- Trava de gasto: o `lote-gate.mjs` lê só o `docs/plans/<pasta>/decisions.md` do próprio checkout; uma pasta de roadmap recém-gerada pelo planejador ainda poderia trazer uma linha com origem do dono.
- Os caminhos novos ou alterados dos prompts não foram exercitados num runtime real.
- Esta nota não traz resultado dos portões G7 (Linux em Docker) e G8 (Windows).
- Os [limites da nota da 2.15.2](2026-12-07-productivity-tools-2.15.2.md#limites-conhecidos) não foram reavaliados aqui.

## Errata da nota da 2.15.0

A Errata da [nota da 2.15.0](2026-12-06-productivity-tools-2.15.0.md) cita `tools/measure/lote-gate.mjs:36` para a entrada E12. A linha certa naquele momento é a `:37` (a `:36` é a do E131), como se confere no commit `eedd3741` e na tag `productivity-tools--v2.15.2`.
