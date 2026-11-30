# E67: roteiro de publicação da productivity-tools 2.8.0

Data: 2026-11-30. A parte local está pronta. A parte do dono **não foi executada e requer o sim do dono** (`DEC-007`). Spec: `docs/plans/pos-2-7-0-E67/spec.md`. Nota: `docs/releases/2026-11-30-productivity-tools-2.8.0.md`.

## O que o dono responde, num pedido só

1. **Item 0:** aceita o critério 2 do E66, com a `DEC-022` valendo como DEC de lote dispensado? (`BLQ-1`)
2. **Autorização A** (passos 1 a 6 e 8): avançar `main`, criar a tag, fazer o push, atualizar o cache e publicar os fechos de documentação.
3. **Autorização B** (passo 7): comentar 16 issues e fechar #13, #30, #31, #33, #35, #37, #40. Fechar a #13 é escolha do dono: a alternativa é deixá-la aberta, trocando no texto "Corrigido" por "Corrigido em parte" e acrescentando que a issue segue aberta. A #15 fica aberta; o dono pode fechá-la se tratar o item 3 como só uma avaliação.

## Estado conferido

| Item | Valor |
|---|---|
| `origin/main` e `ls-remote origin refs/heads/main` | `bd516a1a9116824d76b551da742df45798777244` |
| `main` local | `bd516a1`, em checkout só em `D:/projects/claude-play` |
| Árvore do clone compartilhado | sem modificação nem staged; um não rastreado: `docs/reports/2026-11-29-diagnostico-execucao-pos-2-7-0.md`, que não existe na release |
| Ponta medida pelos portões | `732b128` |
| Ponta do roteiro | a ponta de `release/pos-2.7.0` com este arquivo. De `732b128` até ela só mudam docs: `git -C D:/projects/claude-play-wt/pos-2-7-0 diff --quiet 732b128 release/pos-2.7.0 -- plugins tools README.md .claude` sai com 0 |
| Árvore `plugins/` | `0c89c3a510064cd77522a4edf7b11a8ef1d84814` |
| `main` ancestral da release | sim (o avanço é fast-forward) |
| Tags no remoto | até `productivity-tools--v2.7.0`; `v2.8.0` não existe |
| Versão 2.8.0 | `plugin.json`, `README.md:26`, `flow.test.mjs:4258`, linha 1 do `check-roadmap.mjs` e seis asserções do teste dele; cópia vendorizada igual byte a byte |
| Branch de volta | `volta/productivity-tools-2.8.1` em `81870f1` (worktree `D:/claude-e67-volta-pt`), criado de `75ca83a` com `plugins/productivity-tools` e `tools/measure` restaurados de `productivity-tools--v2.7.0`; não existe no remoto |
| Plugins que sobem | só `productivity-tools`; `marketplace-tools` fica em 1.4.0 |
| Issues abertas (base para o passo 7) | 17, todas atualizadas pela última vez em 2026-11-29. Comentários: a #13 tem 3; #15, #16 e #20 têm 2; as de #30 a #42 têm 1 |

## Efeito da volta

- Se a volta for publicada, desfaz em `main` todas as correções de E55 a E70 no plugin, e os comentários das issues fechadas deixam de valer. Ela também volta os braços de `tools/measure`, sem efeito em issue.
- O `README.md` do branch de volta ainda diz "What changed in productivity-tools 2.8.0" na linha 31, e não há nota da 2.8.1. Se a volta for publicada, acrescentar uma frase dizendo que a 2.8.1 tem o conteúdo da 2.7.0 (achado N3 da revisão final).
- A cópia 2.8.0 do checker na pasta do roadmap não é rebaixada pela volta.

## Revisão final

Revisor opus, esforço high, só leitura, sobre `bd516a1..732b128`. **Veredito: publicável como está, depois do passo 0.** Sem regressão de código, critério de card descumprido, bump incoerente, teste enfraquecido (as 16 asserções reescritas foram conferidas uma a uma) ou problema de segurança.

| Achado | Bloqueia | Decisão |
|---|---|---|
| N1: execução em andamento com plano da 2.7.0 não retoma, e a nota não avisava | não | nota corrigida (seção "Compatibilidade"); a mensagem do código virou pendência do dono |
| N2: o comentário da #37 prometia mais que o código | não | texto corrigido na spec e no arquivo da issue |
| N3: o README da volta anuncia a 2.8.0 | não | registrado em "Efeito da volta" |
| N4: `agents/final-reviewer.md` desatualizado para a linha `Diff:` do agy | não | já era pendência do E63 |

O que a revisão não leu: as linhas acrescentadas nos testes (cerca de 3.500) e, por inteiro, as specs de E55 a E70 fora a do E67, o `log.md` e o `requirements.md`. Cada entregável teve revisão própria.

## Portões

| Gate | Ponta da release (`732b128`) | `volta/productivity-tools-2.8.1` (`81870f1`) |
|---|---|---|
| G1 | exit 0: 3007 testes, 3005 pass, 0 falhas, 2 skipped | exit 0: 2826 testes, 2824 pass, 0 falhas, 2 skipped |
| G2 (lint productivity-tools) | exit 0 | exit 0 |
| G3 (lint marketplace-tools) | exit 0 | exit 0 |
| G4 (`claude plugin validate .`) | exit 0 | exit 0 |
| G5 (`embed.mjs --check`) | exit 0 | exit 0 |
| G6 (`claude plugin validate plugins/productivity-tools`) | exit 0 | exit 0 |

As suítes agy em Python 3.12.10 passaram 199 de 199 na árvore do merge do E70 (`9e7669d`); depois dele o produto só mudou no bump. O agy foi provado apenas em runtime simulado. Numstat da volta contra a tag 2.7.0 em `plugins/productivity-tools` e `tools/measure`: só `plugin.json` e `flow.test.mjs`, 1 e 1.

## Diff de produto

`bd516a1..732b128` em `plugins/`, `tools/` e `README.md`: 42 arquivos, 4018 linhas a mais e 192 a menos (37 arquivos em `plugins/productivity-tools`).

| Entregável | Issues | O que muda |
|---|---|---|
| E55 | #30 | texto do `authorize-external` |
| E56 | #33 | `evidence-connector` no `spec-tool` e no `plan-tool` |
| E57 | #31 | tarefa externa isenta de test-first (`external-test-first`) |
| E58 | #32 (parte) | decisão do dono pelo tracker antes da retomada |
| E59 | #35, #34 | releitura para cedo; erro diz o `_integracao` órfão |
| E60 | #39 (parte) | contagem pelo resumo final do runner |
| E61 | #37 | evidência do tracker perto do limite |
| E62 | #41, #34 | teste de processos, aviso do clone, documentação da medida antecipada |
| E63 | #13, #40, #30 | paridade agy: `CAPTURE`, pacote de revisão, prune, `parallelOk` |
| E64 | #15 | piso de testes removidos no agy |
| E65 | #16 | só a spec do pacote agy |
| E68 | #38 (parte) | marcadores fora do histórico; ratificação na revisão |
| E70 | #15 (testes) | correção do plano recarrega `planLoad` (js); testes agy |
| E67 | - | versão 2.8.0 e checker 2.8.0 |

## Passos do dono

**Não executados; requerem o sim do dono.** Antes de cada passo, quem executa confere que nada mudou desde este roteiro; se algo mudou, para e volta ao dono. "Ponta do roteiro" e "ponta medida" estão definidas em "Estado conferido".

| # | Conferência antes | Comando exato | Volta |
|---|---|---|---|
| 0 | O BLQ-1 está aberto em `state.md`. | O dono responde ao aceite do critério 2 do E66: a DEC-022 vale como DEC de lote dispensado (H2). Com o sim, o tracker registra `block-close BLQ-1` e o log na release, num commit só de docs, e `git -C D:/projects/claude-play-wt/pos-2-7-0 diff --name-only <ponta do roteiro> release/pos-2.7.0 -- plugins tools README.md` sai vazio. Sem o sim, nada abaixo roda. | Reabrir o bloqueio pelo tracker (`block-open`), num commit só de docs. |
| 1 | `git -C D:/projects/claude-play-wt/pos-2-7-0 worktree list` mostra `main` só em `D:/projects/claude-play`. `git -C D:/projects/claude-play status --porcelain` não mostra arquivo modificado nem staged; o único não rastreado esperado é o registrado no roteiro, e `git -C D:/projects/claude-play-wt/pos-2-7-0 ls-tree -r --name-only release/pos-2.7.0 -- <esse caminho>` sai vazio. `git -C D:/projects/claude-play rev-parse main` e `git -C D:/projects/claude-play ls-remote origin refs/heads/main` dão `bd516a1a9116824d76b551da742df45798777244`. `git -C D:/projects/claude-play merge-base --is-ancestor main release/pos-2.7.0` sai com 0. | `git -C D:/projects/claude-play merge --ff-only release/pos-2.7.0` (R5). Logo depois, `git -C D:/projects/claude-play diff --quiet <ponta medida> main -- plugins tools README.md .claude` sai com 0: `main` tem a árvore medida pelos portões (a ponta medida é a registrada no roteiro). Se não sair com 0, parar antes da tag e voltar como na coluna ao lado. | Antes do push: `git -C D:/projects/claude-play reset --keep bd516a1a9116824d76b551da742df45798777244`. |
| 2 | `git -C D:/projects/claude-play rev-parse main` é igual à ponta do roteiro mais o commit do passo 0. `git -C D:/projects/claude-play ls-remote --tags origin refs/tags/productivity-tools--v2.8.0` sai vazio. `git -C D:/projects/claude-play show main:plugins/productivity-tools/.claude-plugin/plugin.json` diz `2.8.0`. | `git -C D:/projects/claude-play tag -a productivity-tools--v2.8.0 main -m "productivity-tools 2.8.0"` | Antes do push: `git -C D:/projects/claude-play tag -d productivity-tools--v2.8.0`. |
| 3 | `git -C D:/projects/claude-play ls-remote origin refs/heads/main` ainda dá `bd516a1`. `git -C D:/projects/claude-play ls-remote origin refs/heads/volta/productivity-tools-2.8.1` sai vazio. `git -C D:/projects/claude-play rev-parse volta/productivity-tools-2.8.1` é o SHA do roteiro. | `git -C D:/projects/claude-play push --atomic origin main productivity-tools--v2.8.0 volta/productivity-tools-2.8.1`, sem `--force`. Com `--atomic`, ou as três refs entram ou nenhuma entra. Se o push for recusado, parar sem repetir de outra forma e levar ao dono o `git -C D:/projects/claude-play ls-remote origin`. | Depois do push não se reescreve `main`. Ou se segue adiante numa 2.8.x, ou se publica a volta: `git -C D:/projects/claude-play diff --name-only main...volta/productivity-tools-2.8.1` mostra só `plugins/productivity-tools`, `tools/measure` e `README.md`; depois `git -C D:/projects/claude-play merge --no-ff volta/productivity-tools-2.8.1`, a tag `productivity-tools--v2.8.1` e o push, com um novo sim do dono. Apagar uma tag remota só com pedido explícito do dono. |
| 4 | O passo 3 entrou inteiro (`git -C D:/projects/claude-play ls-remote origin`). | Na config real: `claude plugin marketplace update claude-play`, `claude plugin update productivity-tools@claude-play` e `/reload-plugins` (ou reinício). | Publicar a volta pelo caminho do passo 3 e repetir o update. A pasta 2.7.0 antiga fica 14 dias, mas não se depura contra ela. |
| 5 | Nenhuma. | `node -p "require(require('os').homedir()+'/.claude/plugins/cache/claude-play/productivity-tools/2.8.0/.claude-plugin/plugin.json').version"` imprime `2.8.0`. `git -C D:/projects/claude-play ls-remote --tags origin` mostra `productivity-tools--v2.8.0`. | Só leitura. Se a pasta não existir (C4), conferir o clone do marketplace na versão nova e levar ao dono, sem repetir às cegas. |
| 6 | O passo 5 está verde. | Fecho do tracker na release: E55 a E66, E68 e E70 como `publicado`. O E67 fica `executando`, com a tag e o cache no log. O `volta/productivity-tools-2.8.1` entra no inflight como viva, a release fica no inflight, e o log recebe os SHAs. Depois, `git -C D:/projects/claude-play-wt/pos-2-7-0 diff --name-only main release/pos-2.7.0 -- plugins tools README.md` sai vazio, a conferência do passo 1 é repetida, e rodam `git -C D:/projects/claude-play merge --ff-only release/pos-2.7.0` e `git -C D:/projects/claude-play push origin main`. Por fim, `git -C D:/projects/claude-play-wt/pos-2-7-0 worktree remove D:/claude-e67-volta-pt`, só local. | A mesma dos passos 1 e 3, só com docs. |
| 7 | O passo 3 entrou. As issues seguem no estado lido (`gh issue view <n> --json state`). | Autorização B: para cada issue, na ordem da lista abaixo, `gh issue comment <n> --body-file <arquivo com o texto exato>` e, nas que fecham, `gh issue close <n>`, uma por vez. A URL de cada comentário vai para o log. | `gh issue reopen <n>` e um comentário de correção, com o sim do dono. Um comentário errado o dono edita ou apaga. |
| 8 | O passo 7 terminou, com uma URL por issue no log. | Ainda dentro da autorização A, só docs. O tracker marca o E67 como `publicado`, com a tag, o cache e as URLs dos comentários como evidência. Depois, `git -C D:/projects/claude-play-wt/pos-2-7-0 diff --name-only main release/pos-2.7.0 -- plugins tools README.md` sai vazio, e rodam `git -C D:/projects/claude-play merge --ff-only release/pos-2.7.0` e `git -C D:/projects/claude-play push origin main`. Sem a autorização B, este passo não roda, e o E67 fica `executando`, com o AC2 pendente em `state.md`. | A mesma dos passos 1 e 3, só com docs. |

**Resposta parcial.** Se o dono autorizar só parte dos passos, roda apenas a parte autorizada. O resto fica como pendência do dono em `state.md`.

### Comandos do passo 7

Um por vez, só com a autorização B, anotando a URL de cada comentário no log:

```bash
gh issue comment 13 --body-file D:/projects/claude-play-wt/pos-2-7-0/docs/plans/pos-2-7-0-E67/issues/13.md
gh issue close 13
gh issue comment 15 --body-file D:/projects/claude-play-wt/pos-2-7-0/docs/plans/pos-2-7-0-E67/issues/15.md
gh issue comment 16 --body-file D:/projects/claude-play-wt/pos-2-7-0/docs/plans/pos-2-7-0-E67/issues/16.md
gh issue comment 30 --body-file D:/projects/claude-play-wt/pos-2-7-0/docs/plans/pos-2-7-0-E67/issues/30.md
gh issue close 30
gh issue comment 31 --body-file D:/projects/claude-play-wt/pos-2-7-0/docs/plans/pos-2-7-0-E67/issues/31.md
gh issue close 31
gh issue comment 32 --body-file D:/projects/claude-play-wt/pos-2-7-0/docs/plans/pos-2-7-0-E67/issues/32.md
gh issue comment 33 --body-file D:/projects/claude-play-wt/pos-2-7-0/docs/plans/pos-2-7-0-E67/issues/33.md
gh issue close 33
gh issue comment 34 --body-file D:/projects/claude-play-wt/pos-2-7-0/docs/plans/pos-2-7-0-E67/issues/34.md
gh issue comment 35 --body-file D:/projects/claude-play-wt/pos-2-7-0/docs/plans/pos-2-7-0-E67/issues/35.md
gh issue close 35
gh issue comment 36 --body-file D:/projects/claude-play-wt/pos-2-7-0/docs/plans/pos-2-7-0-E67/issues/36.md
gh issue comment 37 --body-file D:/projects/claude-play-wt/pos-2-7-0/docs/plans/pos-2-7-0-E67/issues/37.md
gh issue close 37
gh issue comment 38 --body-file D:/projects/claude-play-wt/pos-2-7-0/docs/plans/pos-2-7-0-E67/issues/38.md
gh issue comment 39 --body-file D:/projects/claude-play-wt/pos-2-7-0/docs/plans/pos-2-7-0-E67/issues/39.md
gh issue comment 40 --body-file D:/projects/claude-play-wt/pos-2-7-0/docs/plans/pos-2-7-0-E67/issues/40.md
gh issue close 40
gh issue comment 41 --body-file D:/projects/claude-play-wt/pos-2-7-0/docs/plans/pos-2-7-0-E67/issues/41.md
gh issue comment 42 --body-file D:/projects/claude-play-wt/pos-2-7-0/docs/plans/pos-2-7-0-E67/issues/42.md
```

## Issues: textos exatos

**Fecham:** #13, #30, #31, #33, #35, #37 e #40.

**Recebem comentário e ficam abertas:** #15, #16, #32, #34, #36, #38, #39, #41 e #42.

**Sem ação:** #20. A triagem de 2026-11-29 segue valendo (DEC-009), e nada mudou.

Cada texto abaixo também está em `docs/plans/pos-2-7-0-E67/issues/<n>.md`, que é o arquivo usado no passo 7.

- **#13 (fecha):** "Corrigido na productivity-tools 2.8.0 (tag `productivity-tools--v2.8.0`), E63, item por item. Item 1: nos dois workflows agy o implementador recebe a linha `CAPTURE:` na forma breve (`coordinator-agy.py` monta a linha; `roadmap-release-agy.py` passa `capture` ao `buildImplPrompt`). Item 2: os revisores finais leem o pacote do `review-package.mjs`, gerado por subprocesso, nos dois workflows; no `coordinator-agy.py` o revisor final recebe também o `git diff HEAD` não commitado gravado em arquivo quando não há commit ou há passo `noCommit` com arquivos (DEC-020). O revisor de passo do `coordinator-agy.py` não recebe o pacote, porque o passo ainda não está commitado e o pacote lê um intervalo de commits: o script grava o `git diff HEAD` dos arquivos do passo em `pt-evidence/review/` e o revisor o lê por páginas, como `agents/task-reviewer.md` permite. Item 3: a limpeza do `roadmap-release-agy.py` roda `capture.mjs prune` (o `coordinator-agy.py` também). O corte por `capture.mjs slice` não se aplica ao agy, que lê spec, plano e portões por subprocesso, sem cópia de agente; a releitura usa `capture.mjs line` e os pares (DEC-019). Fora do que a issue lista, e igual ao caminho js: no `roadmap-release-agy.py` a rodada normal do revisor de tarefa usa `git log -p` (`buildTaskReviewPrompt`, compartilhado com o js), e as revisões da correção de portões, da correção pós-merge e da sincronização tardia ainda mandam `git diff`. Prova só em runtime simulado (suítes em Python 3.12), não num Antigravity real; isso e pontos menores da revisão final estão em \"Open gaps\" do README do plugin e nas pendências do roadmap."
- **#15 (comenta, fica aberta):** "Os itens 1 e 2 da sugestão estão na productivity-tools 2.8.0 (tag `productivity-tools--v2.8.0`), E64. O `roadmap-release-agy.py` aplica o piso de testes removidos nos portões e no merge (`test-extract.mjs removed`), passa o `RM_CLAUSE` às revisões de plano e final, devolve `outPath` e `outSha` no resultado do portão, trata a retomada `finish-merge` com remoções declaradas, usa `--no-spec` no plano congelado e pula a spec pela comparação do blob. A correção do plano já atualizava no agy os testes removidos declarados; o E70 corrigiu isso no caminho js e acrescentou testes para o agy. `BASH_RUN` não se aplica ao agy, que roda comandos por subprocesso. O limite `CMD_CAP` protege o passo de registro como no js, e o do `run-record approve` não se aplica porque esses comandos vão por argv. Os vereditos passam pelo mesmo `recordVerdict`. O item 3 da sugestão, a verificação de paridade `.js` x `.py` no checklist de entrega, não foi feito e está em \"Open gaps\" do README do plugin, por isso a issue segue aberta. Prova só em runtime simulado."
- **#16 (comenta, fica aberta):** "Na productivity-tools 2.8.0 (tag `productivity-tools--v2.8.0`) entra só a spec do gerador de pacote agy (E65, `docs/plans/pos-2-7-0-E65/spec.md`, DEC-009). Ela define os agentes do Claude Code fora do pacote e lidos do disco, a origem de cada plugin no marketplace agy como estrutura, o texto específico do agy fora dos `SKILL.md` e a invocação explícita do roadmap-release. O código do gerador fica para um roadmap futuro, com o acoplamento do agy pedido pelo dono. A sonda no agy prevista na spec não foi rodada. A issue segue aberta."
- **#30 (fecha):** "Corrigido na productivity-tools 2.8.0 (tag `productivity-tools--v2.8.0`), entregáveis E55 e E63 do roadmap pós-2.7.0. O `doNow` da ação `authorize-external` de tarefa passa a sair das tarefas de fato commitadas: diz quais estão commitadas ou que nenhuma foi feita e, para o item retido que não é o próximo, diz quais tarefas anteriores ainda vão rodar na retomada e quais também aguardam a própria autorização. O `roadmap-release-agy.py` recebeu o mesmo texto no E63. Testes em `flow.test.mjs` e `roadmap-release-agy.test.mjs`. Nota: `docs/releases/2026-11-30-productivity-tools-2.8.0.md`."
- **#31 (fecha):** "Corrigido na productivity-tools 2.8.0 (tag `productivity-tools--v2.8.0`), E57. A regra agora é única: tarefa externa é isenta de test-first. O `plan-tool check` recusa `testFirst: true` em tarefa `external` (`external-test-first`). As instruções dizem o que conta como efeito e que uma checagem que roda o efeito é a execução única dele. O `testFirstGap` não reprova tarefa externa por não repetir o efeito. O caminho agy herda o mesmo comportamento pelo bloco `pure` e pelo mesmo `plan-tool`. Atenção ao atualizar: plano antigo com `testFirst: true` em tarefa externa passa a ser recusado e precisa de `testFirst: { exempt: \"<motivo>\" }`."
- **#32 (comenta, fica aberta):** "Parcial na productivity-tools 2.8.0 (tag `productivity-tools--v2.8.0`), E58. Para mudar uma DEC, o caminho agora é registrar a decisão do dono com o roadmap-tracker no alvo, antes da retomada (origem do dono, a DEC substituída marcada), commitar e retomar citando essa DEC em `notes`. A ação `decision` e o `operator.md` dizem isso e não sugerem mais decidir só em notes. O workflow registra apenas decisões do executor. Fica em aberto: `approve-ruling` (recusa em notes) e `human-input` com a decisão ainda gravam a escolha do dono como ruling do executor, e o caminho agy não tem o porte (listado em \"Open gaps\" do README do plugin). Por isso a issue segue aberta."
- **#33 (fecha):** "Corrigido na productivity-tools 2.8.0 (tag `productivity-tools--v2.8.0`), E56. O `spec-tool check` e o `plan-tool check` recusam a evidência executável com comandos unidos por conector em prosa fora de aspas (`evidence-connector`). O agente de evidências do roadmap-release é instruído a não rodar e a devolver exit diferente de 0 quando a linha não é um único comando. O `formats.md` diz que vários comandos vão unidos por `&&`. O caminho agy carrega spec e plano pelos mesmos `spec-tool` e `plan-tool`. Atenção ao atualizar: spec antiga com conector em prosa passa a ser recusada na checagem."
- **#34 (comenta, fica aberta):** "Tratada em parte na productivity-tools 2.8.0 (tag `productivity-tools--v2.8.0`). Item 3 (E59): quando o alvo é o `integrationBranch` sem `allowIntegrationBranch` e a medida antecipada rodou, o erro diz o caminho `<wtRoot>/_integracao` e o comando `git worktree remove`; o workflow não remove o worktree. Item 4 (E62): o comentário do preflight nomeia a medida antecipada como a primeira chamada de agente quando ela roda. Itens 1 e 2 (E62, só documentação, DEC-011): o `operator.md`, em \"Known limits\", diz que `releaseBranch` só no `roadmap.config.json` não liga a medida antecipada na primeira execução (passe `targetBranch` ou `releaseBranch` no `release.config.json`) e que os `resumeArgs` levam `targetBranch`, então a retomada a liga. O comportamento do item 1 não mudou (DEC-011; a decisão 042 do roadmap pós-2.6.0 segue), por isso a issue segue aberta. Ela volta se um lote precisar do caminho antecipado."
- **#35 (fecha):** "Corrigido na productivity-tools 2.8.0 (tag `productivity-tools--v2.8.0`), E59. A releitura de um portão termina na recusa de `capture.mjs line` com o nonce pedido ou na primeira linha literal com esse nonce. Uma recusa por `cmdDigest` ou `exit` não repete mais: cai de 5 tentativas (2 haiku, 3 sonnet) para 1. Cópia não literal e resposta vazia ou ausente seguem repetindo, até cinco vezes. Há teste para o agente de releitura que devolve `null`. O caminho agy não tem releitura, então não houve o que portar."
- **#36 (comenta, fica aberta):** "A productivity-tools 2.8.0 (tag `productivity-tools--v2.8.0`) não muda este ponto. Pela DEC-010 do roadmap pós-2.7.0, a premissa das aspas no payload não confere no código (as aspas envolvem só o caminho do script), e o payload em arquivo já tinha sido descartado (decisão 015 do roadmap pós-2.6.0). O `shq` do `coordinator.js` segue aspeando sempre (P01, fora pela DEC-004). A issue volta se uma falha real de aspas for reproduzida."
- **#37 (fecha):** "Corrigido na productivity-tools 2.8.0 (tag `productivity-tools--v2.8.0`), E61. O `close-from-state` e o `integrate` gravam os SHAs novos com 12 hexadecimais. Quando a célula passaria do limite de 300 caracteres, tiram as repetições e trocam os SHAs que um arquivo de estado do coordinator rastreado pelo git já lista por `+K SHAs em <arquivo de estado>` (DEC-014); se ainda não couber, recusam com `cell-too-long` sem gravar. A conferência de ancestralidade do `integrate` continua valendo."
- **#38 (comenta, fica aberta):** "Parcial na productivity-tools 2.8.0 (tag `productivity-tools--v2.8.0`), E68. Item 1: o aviso `[markers]` deixa de contar `ASSUMPTION` e `UNSOURCED` dentro de `## Changelog` e `## Histórico de versões`, e o `check-roadmap.mjs` sobe para 2.8.0. Item 3: a receita de revisão do tracker (`events/09-revision.md`) manda ratificar, antes de aprovar a revisão, a decisão do executor ainda pendente que a revisão absorve ou cita. Item 2, os subcomandos novos para `measurements.md`, releases, pending e now, ficou fora (DEC-012). Ele volta se uma edição manual de fecho der erro no checker, ou no próximo roadmap do tracker. Por isso a issue segue aberta."
- **#39 (comenta, fica aberta):** "Parcial na productivity-tools 2.8.0 (tag `productivity-tools--v2.8.0`), E60. O `test-extract.mjs` tira formato e contagens do resumo que o runner imprime no fim, e não da primeira linha parecida com um resumo. Um teste que imprime `# tests 998` não infla mais o total, no reporter TAP nem no spec. A correção vale para os dois consumidores (`capture.mjs` no caminho js e `agy-bridge.py` no agy). Fica fora, pela DEC-010 (reabriria as decisões 022 e 033 do roadmap pós-2.6.0): devolver `unknown` com vários blocos de resumo do vitest e usar o total do vitest no portão. Voltam se o roadmap-release passar a ter projeto vitest. Por isso a issue segue aberta."
- **#40 (fecha):** "Corrigido na productivity-tools 2.8.0 (tag `productivity-tools--v2.8.0`), E63. O `without_approve` do `roadmap-release-agy.py` passa a tirar também `parallelOk`, e os `resumeArgs` de retorno antecipado, merge inacabado e queda não o carregam mais, como no caminho js. Testes em `roadmap-release-agy.test.mjs` (Python 3.12). Prova só em runtime simulado, não num Antigravity real."
- **#41 (comenta, fica aberta):** "Parcial na productivity-tools 2.8.0 (tag `productivity-tools--v2.8.0`), E62. Item 1: o teste de processos no Windows espera o processo sumir, em vez da espera fixa de 500 ms, e não mata no `finally` um PID reaproveitado. Item 3: fora do cache instalado, o aviso de clone do preflight não chama mais o arquivo do repositório de \"cache copy\" (o `references/config.md:54` ainda usa o termo de forma imprecisa e ficou como pendência). Item 2, a falha única do teste \"discover --page prints each signed page\" (`preflight.test.mjs:1031` hoje; a issue cita a linha 1027), segue como P02, fora (DEC-004 e DEC-010). Ele volta na segunda falha. Por isso a issue segue aberta."
- **#42 (comenta, fica aberta):** "Não atendida na productivity-tools 2.8.0 (tag `productivity-tools--v2.8.0`). A DEC-022 do roadmap pós-2.7.0 dispensou o lote pago (a sequência de chamadas contadas do caminho medido é a da 2.7.0), e o E69, que cuidaria desta issue, foi descartado (DEC-013). O item do `plugin.commit` lido do HEAD de `--plugin-dir` fica mitigado por procedimento (DEC-017). Seguem pendentes a limpeza do ambiente herdado no `run-batch.mjs`, o registro das sessões extras e as lacunas do `lote-gate.mjs`. A issue segue aberta e volta com o próximo lote autorizado."

## Pendências que seguem com o dono

- `BLQ-1`: o item 0 acima.
- 20 itens `(owner)` em `docs/plans/roadmap-pos-2-7-0/state.md` (limite do tracker: 20). Nenhum bloqueia a publicação, segundo a revisão final.
