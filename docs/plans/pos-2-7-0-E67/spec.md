# Spec E67 -- Publicação da versão nova

Entregável E67 do roadmap `docs/plans/roadmap-pos-2-7-0` (estratégia `docs/plans/2026-11-29-roadmap-pos-2-7-0.md` v1.5, card E67, fase "Versão publicada com a medição decidida"). É o último do caminho crítico e vem depois do E66. Cobre REQ-038 e REQ-039.

Decisões que regem:

- DEC-002: a versão sobe só em `release/pos-2.7.0`, com base `bd516a1`, em worktrees.
- DEC-005: a versão nova do productivity-tools segue semver.
- DEC-007: o executor faz merges locais na release. `main`, push, tag, publicação, issues e branch remoto ficam só com o dono.
- DEC-009 e DEC-010: o que está no escopo e o que ficou fora.
- DEC-011, DEC-012 e DEC-017: o que a #34, a #38 e a #42 não recebem.
- DEC-014: evidência curta no tracker.
- DEC-018: a execução usa o pipeline de agentes, sem o roadmap-release.
- DEC-022: o lote pago foi dispensado e o E69 descartado.

Regem ainda o `CLAUDE.md` da raiz ("Rules that matter", "Publish an update" e "Windows") e `.claude/rules/roadmap-checker.md`, que traz a DEC-042 do pós-2.3.0: a linha 1 do checker sobe com a versão, na preparação da publicação. O precedente é o E54 do pós-2.6.0: a spec `docs/plans/pos-2-6-0-E54/spec.md`, o bump em `d1b98ce`, as notas em `bb256bc` e o roteiro em `docs/reports/2026-11-28-E54-roteiro-publicacao.md`.

Estado lido em 2026-11-30, no worktree `D:/projects/claude-play-wt/E67` (branch `e/pos-2.7.0-E67`, em `c1246eb`):

- **Refs.** `release/pos-2.7.0` está em `4c12b2c` ("E67 em spec"), que só mexe em `state.md` e `log.md` depois de `c1246eb`. `main`, `origin/main` e `git ls-remote origin refs/heads/main` estão em `bd516a1`. `main` está em checkout no clone compartilhado `D:/projects/claude-play` (`git worktree list`).
- **Tags e branches de volta.** A última tag é `productivity-tools--v2.7.0`, que aponta para `fb25469`. Nesse commit, `plugins/`, `tools/` e `README.md` são iguais aos de `bd516a1`. Os branches `volta/` existentes são, no local, `volta/productivity-tools-2.3.1` a `2.7.1` e `volta/marketplace-tools-1.4.1`; no remoto, `volta/productivity-tools-2.6.1` e `2.7.1` e `volta/marketplace-tools-1.4.1`. Não existe tag nem branch com `2.8` no local nem no remoto.
- **Versões.** O productivity-tools está em 2.7.0, o marketplace-tools em 1.4.0, e a linha 1 do checker é `// check-roadmap 2.7.0 format 1`.
- **Cópia vendorizada do checker.** A de `docs/plans/roadmap-pos-2-7-0/check-roadmap.mjs` difere do checker do plugin a partir da linha 438 (`cmp` = 1). O checker mudou só no E68 (`692b0e3`, único commit em `check-roadmap.mjs` desde `bd516a1`), sem que a linha 1 subisse.
- **Checker da pasta.** Dá 0 erros e 8 avisos.
- **Último G1 registrado.** 3007 testes, 3005 pass, 0 falhas e 2 skipped, em `3347e04` (log do E70).
- **Bloqueio.** O BLQ-1 está aberto: falta o aceite do dono no critério 2 do E66.

## Intenção

Entregar a quem instala o plugin as correções de E55 a E64, E68 e E70 e a spec do E65, como productivity-tools 2.8.0, e responder às issues abertas com o que foi de fato entregue.

A spec separa duas partes, e a separação é obrigatória:

1. **Parte local, executada agora, sem autorização.** Faz o bump, atualiza a cópia vendorizada, escreve as notas, cria o branch de volta local, roda os portões G1 a G6, faz a revisão adversarial final e grava o roteiro de publicação.
2. **Parte do dono, só escrita no roteiro.** Contém, para cada passo, o comando exato, a conferência antes dele e a volta: avanço de `main` (inclusive o local), tag, push (inclusive o do branch de volta), atualização do marketplace e do cache, e comentários e fecho de issues. A parte começa com o aceite do critério 2 do E66 (BLQ-1).

## Escopo

### Dentro

**Parte local:**

- Escolha da versão: 2.8.0 (R1). O marketplace-tools não muda (R2).
- Bump num commit:
  - `plugins/productivity-tools/.claude-plugin/plugin.json`;
  - a linha 26 (tabela) e a linha 31 (What changed) do `README.md`;
  - a asserção de `flow.test.mjs:4258`;
  - a linha 1 do `check-roadmap.mjs`;
  - as seis asserções de versão do `check-roadmap.test.mjs`.
- Cópia vendorizada atualizada pelo `roadmap.mjs refresh-checker` no worktree da release, depois da integração, como o tracker faz (R3).
- Nota `docs/releases/2026-11-30-productivity-tools-2.8.0.md`.
- O branch `volta/productivity-tools-2.8.1`, local, num worktree fora do repositório, conferido por diff e com G1 a G6 (R4).
- G1 a G6 na ponta da release.
- Revisão adversarial final em opus high do diff `bd516a1..release/pos-2.7.0` (R7).
- O roteiro `docs/reports/2026-11-30-E67-roteiro-publicacao.md`, gravado e commitado pelo orquestrador.

**Parte do dono, escrita no roteiro:**

- passos 0 a 7, com conferência e volta;
- a decisão de cada issue aberta, com o texto exato de cada comentário (R6).

### Fora

- Mudar código de produto. Fora do bump, qualquer mudança em `plugins/` ou `tools/` para e volta ao delegado opus (DEC-007).
- Mudar o `format <n>` do checker. Esta publicação não traz migração.
- Atualizar as cópias vendorizadas das pastas fechadas (`roadmap-pos-2-6-0` e anteriores).
- Publicar o marketplace-tools ou criar tag ou volta para ele (R2).
- Fazer push de `release/pos-2.7.0` (R5).
- As pendências do dono em `state.md`, que entram só como dívidas conhecidas na nota.

### O que não fazer

- Não avançar `main`, não criar tag, não fazer push, não rodar `claude plugin marketplace update` nem `claude plugin update` na config real, e não comentar nem fechar issue. Esses passos ficam só no roteiro, para o dono.
- Não usar `--force` em nada.
- Não rodar `git checkout`, `switch`, `reset` nem `merge` em `D:/projects/claude-play`, onde `main` está em checkout. Isso fica para o dono, no roteiro. Usar `git -C <worktree>` com refs explícitas.
- Não executar o CLI agy nem o Antigravity. Não gastar com lote nem com nada pago (DEC-022).
- Não ler, imprimir nem registrar credenciais. O push do dono usa o gerenciador de credenciais do git já configurado.
- Não montar caminhos Windows com `\` pela linha de comando.
- Não editar à mão a cópia vendorizada do checker (R3).

## Desenho

### Versão e plugins que sobem (R1, R2)

De `bd516a1` até a release, `git diff --name-only` mostra:

- 36 arquivos em `plugins/productivity-tools/`: workflows js e agy, `spec-tool.mjs`, `plan-tool.mjs`, `test-extract.mjs`, `preflight.mjs`, `roadmap.mjs`, `check-roadmap.mjs`, referências, agentes e testes;
- 4 arquivos em `tools/measure/`: três braços copiados do `roadmap-release.js` e a sonda `sonda-e41-ac2b.mjs`;
- nada em `plugins/marketplace-tools/` (`git diff --quiet` = 0), nos outros plugins, no `README.md` nem em `.claude-plugin/`.

Só o productivity-tools sobe. A versão é a 2.8.0, um minor (R1).

### Bump e cópia vendorizada (AC1)

**Ordem no branch E67.**

1. O branch avança até a release, que está em `4c12b2c`, só docs depois de `c1246eb`: `git -C D:/projects/claude-play-wt/E67 merge --ff-only release/pos-2.7.0`.
2. Commit da spec e do plano (`docs/plans/pos-2-7-0-E67/`).
3. Commit de bump.
4. Commit da nota.

O branch E67 não leva nenhuma mudança em `docs/plans/roadmap-pos-2-7-0/`. O `refresh-checker` e os registros do tracker rodam só no worktree da release, depois da integração (R3), porque uma linha nova do `log.md` entraria no mesmo ponto nos dois lados e o merge conflitaria sempre.

**Regra de série.** Entre o passo 1 e a integração, ninguém commita na release. Se mesmo assim o `merge --ff-only` da integração recusar, o E67 faz de novo `merge --ff-only release/pos-2.7.0`, só se `git diff --name-only <base anterior> release/pos-2.7.0` listar apenas `docs/`. Depois a integração é repetida. Conflito nunca é resolvido à mão: para e volta ao delegado opus.

**Commit de bump: `chore(release): productivity-tools 2.8.0`.** Muda exatamente:

| Arquivo | Mudança | Linhas adicionadas e removidas |
|---|---|---|
| `plugins/productivity-tools/.claude-plugin/plugin.json` | `"version": "2.8.0"` | 1 e 1 |
| `README.md` | Linha 26: a versão passa a `2.8.0`. Linha 31: começa com "What changed in productivity-tools 2.8.0: read the [2.8.0 note](docs/releases/2026-11-30-productivity-tools-2.8.0.md); in 2.7.0 and marketplace-tools 1.4.0, the [2.7.0 note](docs/releases/2026-11-28-productivity-tools-2.7.0.md) and the [1.4.0 note](docs/releases/2026-11-28-marketplace-tools-1.4.0.md);" e segue com a lista atual, de 2.6.0 em diante | 2 e 2 |
| `plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs:4258` | `'2.8.0'` | 1 e 1 |
| `plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs` linha 1 | `// check-roadmap 2.8.0 format 1` | 1 e 1 |
| `plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.test.mjs` linhas 156, 158, 575, 685, 1903 e 1961 | `2.7.0` passa a `2.8.0` | 6 e 6 |

A linha 621 do teste usa `cacheWith('2.9.0')` e continua valendo, porque 2.9.0 é mais nova que 2.8.0. As cópias antigas das linhas 628, 633 e 822 (1.1.0, 1.3.0 e 1.2.0) também não mudam. O `.claude-plugin/marketplace.json` não tem `version` e não muda.

O plano confirma o conjunto com `git diff --numstat HEAD~1 HEAD`. Qualquer outro arquivo ou outra contagem faz parar.

**Commit da nota: `docs(releases): nota productivity-tools 2.8.0`.** Ver a seção "Nota de release".

**Integração na release.** É um merge local permitido pela DEC-007: o orquestrador roda `git -C D:/projects/claude-play-wt/pos-2-7-0 merge --ff-only e/pos-2.7.0-E67` depois do commit da nota. Se recusar, segue a regra de série acima.

**Cópia vendorizada, na release.** Depois da integração, em série com os outros registros do tracker, o orquestrador roda no worktree `D:/projects/claude-play-wt/pos-2-7-0` o comando `node plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.mjs refresh-checker docs/plans/roadmap-pos-2-7-0 --date 2026-11-30` (R3). O comando:

- lê o checker do próprio plugin (`roadmap.mjs:506-508`), que nesse ponto já está na 2.8.0;
- roda o checker no roadmap (`:1139`). Com erros, não copia nada: grava ou atualiza em `state.md` a pendência "(mantenedor) checker 2.8.0 disponível: <n> erros a corrigir" e sai com 0 (`:1148-1166`). Por isso o código de saída não serve de prova;
- sem erros, copia o arquivo byte a byte (`:1168-1170`) e acrescenta ao `log.md` a linha "checker atualizado 2.7.0 -> 2.8.0" (`:1173-1175`).

**Conferência antes do commit.** A saída tem de trazer `changed docs/plans/roadmap-pos-2-7-0/check-roadmap.mjs` e `changed docs/plans/roadmap-pos-2-7-0/log.md` e o checker com `0 error(s)`. `git -C D:/projects/claude-play-wt/pos-2-7-0 diff --name-only` tem de listar exatamente `docs/plans/roadmap-pos-2-7-0/check-roadmap.mjs` e `docs/plans/roadmap-pos-2-7-0/log.md`. Qualquer outra coisa, como `changed ...state.md` ou só o `state.md` alterado, para (C1). Nesse caso o `state.md` não é commitado, e a mudança é desfeita com `git -C D:/projects/claude-play-wt/pos-2-7-0 restore docs/plans/roadmap-pos-2-7-0/state.md`. Com a conferência certa, o commit é `docs(roadmap): checker 2.8.0 vendorizado`, na release.

**Prova do AC1.** Rodar na ponta da release, no worktree `pos-2-7-0`, depois do commit da cópia, o comando da evidência do card: `node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools && node --test plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.test.mjs && cmp plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs docs/plans/roadmap-pos-2-7-0/check-roadmap.mjs`. O `cmp` compara os dois arquivos da árvore de trabalho. Com `core.autocrlf=true`, os dois estão em CRLF no checkout e em LF no índice (`git ls-files --eol`). A cópia byte a byte do `refresh-checker` sai do arquivo da árvore, então os dois ficam iguais também num checkout novo.

Também se roda `node docs/plans/roadmap-pos-2-7-0/check-roadmap.mjs docs/plans/roadmap-pos-2-7-0`: 0 erros, e o `--version` diz `2.8.0 format 1`.

**Registro local depois da integração.** O tracker tira `e/pos-2.7.0-E67` do inflight (se constar) e registra a integração no log. Depois o orquestrador apaga localmente o worktree e o branch: `git -C D:/projects/claude-play-wt/pos-2-7-0 worktree remove D:/projects/claude-play-wt/E67` e `git -C D:/projects/claude-play-wt/pos-2-7-0 branch -d e/pos-2.7.0-E67`. O branch nunca foi enviado. Os passos seguintes (portões, volta, revisão, roteiro) rodam no worktree `pos-2-7-0`.

### Nota de release

A nota `docs/releases/2026-11-30-productivity-tools-2.8.0.md` segue o padrão em português de `docs/releases/2026-11-28-productivity-tools-2.7.0.md`: título, data, base 2.7.0 e uma frase sobre compatibilidade. Tem quatro seções.

**"O que muda".** Agrupa por entregável e cita as issues:

- E55 (#30): o texto do `authorize-external`.
- E56 (#33): `evidence-connector` no `spec-tool` e no `plan-tool`, mais a instrução ao agente de evidências.
- E57 (#31): a tarefa externa é isenta de test-first, e o `plan-tool` recusa `testFirst: true` em tarefa externa.
- E58 (#32, parcial): a decisão do dono entra pelo tracker antes da retomada.
- E59 (#35, #34 item 3): a releitura para cedo, e o erro diz o caminho do `_integracao` órfão.
- E60 (#39, parcial): a contagem vem do resumo final do runner, no js e no agy.
- E61 (#37): SHAs de 12 hex sem repetição e resumo perto do limite.
- E62 (#41 itens 1 e 3, #34 itens 1, 2 e 4): o teste de processos, o aviso do clone e a documentação da medida antecipada.
- E63 (#13, #40, e #30 no agy): CAPTURE, pacote de revisão, prune e retomada sem `parallelOk` no agy.
- E64 (#15): o piso de testes removidos, `RM_CLAUSE`, `outPath`/`outSha`, `--no-spec` e pulo por blob no agy.
- E65 (#16): só a spec do gerador de pacote agy.
- E68 (#38, parcial): marcadores fora do histórico e ratificação na revisão.
- E70: no `roadmap-release.js`, a correção do plano atualiza os testes removidos declarados (`planLoad = again`). No agy esse comportamento já valia desde o E64, e o E70 só acrescentou testes em `roadmap-release-agy.test.mjs`.
- `check-roadmap.mjs` 2.8.0: as pastas de roadmap recebem a cópia nova pelo passo 2 do tracker.

**"Compatibilidade".** Os formatos continuam: `format 1`, `spec/1` e `plan/1`. Mas duas checagens ficam mais estritas. Uma spec ou um plano com conector em prosa na evidência agora é recusado (`evidence-connector`). Um plano com `testFirst: true` em tarefa externa também é recusado e passa a precisar de `testFirst: { exempt: ... }`.

**"Medição".** Pela DEC-022 não houve lote. Os limites da 2.7.0 seguem: opus 5, sonnet 11, ponderado sem haiku 420 e alerta haiku 52. Eles não cobrem a medida antecipada, os caminhos raros alterados (E57, E59, E70), o caminho agy nem os tokens dos prompts maiores.

**"Limites conhecidos".** Traz:

- as lacunas agy do README do plugin;
- o que ficou fora: #36 (DEC-010), #42 (DEC-022, DEC-017), os subcomandos da #38 (DEC-012), os itens de vitest da #39 (DEC-010), o item 2 da #41 (P02) e a #20 (DEC-009);
- a medida antecipada, que continua desligada na primeira execução quando o `releaseBranch` está só no `roadmap.config.json` (DEC-011). Uma retomada com os `resumeArgs` do resultado final, que levam `targetBranch`, a liga e mede de novo todos os portões (`operator.md`, "Known limits");
- as pendências do dono de `state.md` que tocam o usuário (o resíduo da #32 e o achado `frozenTaskDiffs` do E70).

As mudanças em `tools/measure` não vão no pacote. Basta uma frase dizendo que os braços foram recopiados.

### Branch de volta (R4)

O branch `volta/productivity-tools-2.8.1` nasce da ponta da release depois do bump, da nota e da cópia vendorizada, e antes do roteiro: `git -C D:/projects/claude-play-wt/pos-2-7-0 worktree add -b volta/productivity-tools-2.8.1 D:/claude-e67-volta-pt release/pos-2.7.0`. Nesse worktree:

1. `git -C D:/claude-e67-volta-pt restore --source=productivity-tools--v2.7.0 --staged --worktree -- plugins/productivity-tools tools/measure`.
   - **Por que `tools/measure` volta junto.** O `tools/measure/checkpoint.test.mjs` compara os braços `tools/measure/arms/*-atual.md` com o `roadmap-release.js` do plugin (constante `WORKFLOW`, linha 13). Os três braços foram recopiados no E58, com o "Copied from ... at commit dd38d9f". O `make-scenario.test.mjs` importa `load-pure.mjs`, `make-sandbox.mjs` e `preflight.mjs` do plugin. A `sonda-e41-ac2b.mjs` usa o `testFirst` isento que só o `plan-tool` novo exige. Com o plugin na 2.7.0 e `tools/measure` na 2.8.0, o G1 falharia.
   - **O que essa restauração desfaz.** Só as recópias e o ajuste da sonda. Nenhuma correção de issue vive em `tools/measure` nesta versão. O `tools/measure` não é publicado.
2. Em `plugins/productivity-tools/.claude-plugin/plugin.json`, a versão passa a `2.8.1`. A linha 26 do `README.md` passa a `2.8.1`, e a asserção de versão do `flow.test.mjs` restaurado, que na tag fica na linha 4084, passa a `'2.8.1'`. O checker restaurado volta com a linha 1 `2.7.0`, e o teste dele com `2.7.0`, coerentes entre si. A cópia vendorizada em `docs/plans/roadmap-pos-2-7-0/` fica na 2.8.0. É doc, não pacote, e nenhum teste a lê.
3. Commit `chore(productivity-tools): volta 2.8.1 com conteúdo da 2.7.0`.

**Conferência mecânica.** `git diff --numstat productivity-tools--v2.7.0 volta/productivity-tools-2.8.1 -- plugins/productivity-tools tools/measure` lista só `plugin.json` e `flow.test.mjs`, cada um com 1 e 1. Uma correção de teste do ambiente (C3) entra nessa lista e é citada no roteiro.

**Portões no branch de volta.** G1 a G6 rodam com os comandos da tabela "Gates e verificação" da estratégia, no worktree `D:/claude-e67-volta-pt`. O G1 roda no Git Bash e completo, sem a exclusão do gate de onda. O piso esperado é a contagem da 2.7.0: 2826 testes, 2824 pass, 0 falhas e 2 skipped (`bb256bc`, linha de base do G1 na estratégia). O roteiro registra o número de cada portão.

**Como a volta é refeita.** O conteúdo de `plugins/productivity-tools` e `tools/measure` vem sempre da tag `productivity-tools--v2.7.0`. Só o `README.md` e os docs vêm da ponta. A volta precisa ser refeita quando a ponta da release muda em `README.md`, `plugins/` ou `tools/`, por exemplo numa correção da revisão final. Uma ponta que muda só em `docs/` não pede volta nova. Para refazer: `git -C D:/projects/claude-play-wt/pos-2-7-0 worktree remove D:/claude-e67-volta-pt`, depois `git -C D:/projects/claude-play-wt/pos-2-7-0 branch -D volta/productivity-tools-2.8.1`, os dois só locais. O branch nunca foi enviado antes do passo 3 do dono. Depois repetir os passos 1 a 3, a conferência e os portões.

### Portões na ponta da release

Depois do merge local e do commit da cópia vendorizada, rodam no worktree `pos-2-7-0` os seis comandos da tabela de gates da estratégia:

- G1 completo, no Git Bash. O piso é 3007 testes, 0 falhas e 2 skipped, porque o bump não acrescenta nem remove teste. Uma falha isolada do teste de processos é repetida uma vez e registrada, e uma segunda falha para.
- G2 e G3 sem FAIL.
- G4 e G6 válidos, aceitando o aviso de ícone preexistente.
- G5 com os 4 alvos em dia.

Os números vão para o roteiro e para o log. Este entregável não remove testes (`removedTests` vazio).

### Revisão adversarial final (R7)

Um revisor opus com esforço high, só leitura, recebe:

- o diff `bd516a1..release/pos-2.7.0` restrito a `plugins/`, `tools/`, `README.md` e `docs/releases/`, num pacote paginado (`review-package.mjs`) ou em arquivo, nunca colado;
- as specs de E55 a E70;
- os achados do dono em `state.md`;
- as DECs.

A pergunta é se a versão pode ser publicada como está. O revisor procura regressão, critério de card não cumprido, texto de nota ou de comentário que afirme o que não foi entregue, e bump incoerente.

O veredito e os achados vão para o roteiro, numa seção "Revisão final". Um achado bloqueante para antes do roteiro. A correção segue a DEC-007: rodadas 1 e 2 pelo executor, escopo e falha em opus para o delegado. Depois de uma correção, a ponta muda, e os portões e a volta são refeitos. Achados não bloqueantes viram pendência do dono em `state.md`, pelo tracker.

### Roteiro de publicação (AC2, parte do dono)

O orquestrador grava `docs/reports/2026-11-30-E67-roteiro-publicacao.md` (subagentes não gravam arquivos com nome de relatório) e o commita na release depois dos portões e da revisão. É um commit só de docs. O roteiro tem as seções a seguir.

**Estado conferido.** Uma tabela com:

- `origin/main` e `git ls-remote origin refs/heads/main`;
- `main` local e o worktree que o tem em checkout;
- a ponta da release e o `tree` de `plugins/`;
- `git merge-base --is-ancestor main release/pos-2.7.0`;
- `git ls-remote --tags origin`;
- a versão em cada um dos cinco lugares do bump;
- o branch de volta, com o SHA, o worktree e a origem restaurada;
- a saída de `git -C D:/projects/claude-play status --porcelain`, lida por `git -C` sem mudar nada.

**Efeito da volta.** Se a volta for publicada, desfaz em `main` todas as correções de E55 a E70 no plugin, e os comentários das issues fechadas deixam de valer. Ela também volta os braços de `tools/measure`, sem efeito em issue.

**Revisão final.** O veredito, os achados e a decisão sobre eles.

**Portões.** Uma tabela com G1 a G6 na ponta e no branch de volta.

**Diff de produto.** O diff `main..<ponta>` em `plugins/`, `tools/` e `README.md`, resumido por entregável.

**Passos do dono.** O roteiro marca a parte do dono como "não executado; requer o sim do dono". O dono responde num pedido só ao item 0 e às autorizações A (passos 1 a 6 e 8) e B (passo 7). Antes de cada passo, quem executa confere que nada mudou desde o roteiro. Se algo mudou, para e volta ao dono.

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

### Issues abertas e textos (R6, AC2)

Todas as 17 issues abertas foram lidas com `gh issue view`, só leitura, em 2026-11-30. Cada uma tem um comentário de triagem de 2026-11-29. O passo 7 publica os textos abaixo, sem mudança, salvo o SHA e a URL preenchidos no momento.

**Fecham:** #13, #30, #31, #33, #35, #37 e #40.

**Recebem comentário e ficam abertas:** #15, #16, #32, #34, #36, #38, #39, #41 e #42.

**Sem ação:** #20. A triagem de 2026-11-29 segue valendo (DEC-009), e nada mudou.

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
- **#13 (fecha):** "Corrigido na productivity-tools 2.8.0 (tag `productivity-tools--v2.8.0`), E63, item por item. Item 1: nos dois workflows agy o implementador recebe a linha `CAPTURE:` na forma breve (`coordinator-agy.py` monta a linha; `roadmap-release-agy.py` passa `capture` ao `buildImplPrompt`). Item 2: os revisores finais leem o pacote do `review-package.mjs`, gerado por subprocesso, nos dois workflows; no `coordinator-agy.py` o revisor final recebe também o `git diff HEAD` não commitado gravado em arquivo quando não há commit ou há passo `noCommit` com arquivos (DEC-020). O revisor de passo do `coordinator-agy.py` não recebe o pacote, porque o passo ainda não está commitado e o pacote lê um intervalo de commits: o script grava o `git diff HEAD` dos arquivos do passo em `pt-evidence/review/` e o revisor o lê por páginas, como `agents/task-reviewer.md` permite. Item 3: a limpeza do `roadmap-release-agy.py` roda `capture.mjs prune` (o `coordinator-agy.py` também). O corte por `capture.mjs slice` não se aplica ao agy, que lê spec, plano e portões por subprocesso, sem cópia de agente; a releitura usa `capture.mjs line` e os pares (DEC-019). Fora do que a issue lista, e igual ao caminho js: no `roadmap-release-agy.py` a rodada normal do revisor de tarefa usa `git log -p` (`buildTaskReviewPrompt`, compartilhado com o js), e as revisões da correção de portões, da correção pós-merge e da sincronização tardia ainda mandam `git diff`. Prova só em runtime simulado (suítes em Python 3.12), não num Antigravity real; isso e pontos menores da revisão final estão em \"Open gaps\" do README do plugin e nas pendências do roadmap."
- **#15 (comenta, fica aberta):** "Os itens 1 e 2 da sugestão estão na productivity-tools 2.8.0 (tag `productivity-tools--v2.8.0`), E64. O `roadmap-release-agy.py` aplica o piso de testes removidos nos portões e no merge (`test-extract.mjs removed`), passa o `RM_CLAUSE` às revisões de plano e final, devolve `outPath` e `outSha` no resultado do portão, trata a retomada `finish-merge` com remoções declaradas, usa `--no-spec` no plano congelado e pula a spec pela comparação do blob. A correção do plano já atualizava no agy os testes removidos declarados; o E70 corrigiu isso no caminho js e acrescentou testes para o agy. `BASH_RUN` não se aplica ao agy, que roda comandos por subprocesso. O limite `CMD_CAP` protege o passo de registro como no js, e o do `run-record approve` não se aplica porque esses comandos vão por argv. Os vereditos passam pelo mesmo `recordVerdict`. O item 3 da sugestão, a verificação de paridade `.js` x `.py` no checklist de entrega, não foi feito e está em \"Open gaps\" do README do plugin, por isso a issue segue aberta. Prova só em runtime simulado."
- **#16 (comenta, fica aberta):** "Na productivity-tools 2.8.0 (tag `productivity-tools--v2.8.0`) entra só a spec do gerador de pacote agy (E65, `docs/plans/pos-2-7-0-E65/spec.md`, DEC-009). Ela define os agentes do Claude Code fora do pacote e lidos do disco, a origem de cada plugin no marketplace agy como estrutura, o texto específico do agy fora dos `SKILL.md` e a invocação explícita do roadmap-release. O código do gerador fica para um roadmap futuro, com o acoplamento do agy pedido pelo dono. A sonda no agy prevista na spec não foi rodada. A issue segue aberta."
- **#42 (comenta, fica aberta):** "Não atendida na productivity-tools 2.8.0 (tag `productivity-tools--v2.8.0`). A DEC-022 do roadmap pós-2.7.0 dispensou o lote pago (a sequência de chamadas contadas do caminho medido é a da 2.7.0), e o E69, que cuidaria desta issue, foi descartado (DEC-013). O item do `plugin.commit` lido do HEAD de `--plugin-dir` fica mitigado por procedimento (DEC-017). Seguem pendentes a limpeza do ambiente herdado no `run-batch.mjs`, o registro das sessões extras e as lacunas do `lote-gate.mjs`. A issue segue aberta e volta com o próximo lote autorizado."

### Registro

O tracker registra, na release, cada passo local no log, com a evidência curta (DEC-014):

- o bump, com os SHAs;
- a cópia vendorizada, já registrada pelo próprio `refresh-checker`;
- a nota;
- o branch de volta;
- os portões;
- a revisão;
- o roteiro.

O E67 fica `executando` até o passo 8. Os passos do dono entram no log com os SHAs, a tag, o caminho do cache e as URLs dos comentários, e essa é a evidência do AC2. O E67 só passa a `publicado` no passo 8, depois das issues.

## Para o plano

- O texto completo da nota de release, a partir das specs de E55 a E70, do log, da DEC-022 e das pendências de `state.md`.
- O texto final do roteiro, com a tabela de estado preenchida no momento e os números dos portões.
- A conferência, no momento do passo 7, de que cada issue segue aberta e sem comentário novo que mude o texto. Se mudou, o texto volta ao dono antes.
- A ordem, sem trocar nada de lugar:
  1. No E67, `merge --ff-only release/pos-2.7.0`.
  2. Commit da spec e do plano (`docs/plans/pos-2-7-0-E67/`).
  3. Commit de bump.
  4. Commit da nota.
  5. O orquestrador roda `git -C D:/projects/claude-play-wt/pos-2-7-0 merge --ff-only e/pos-2.7.0-E67`. Entre o passo 1 e este, ninguém commita na release. Se recusar, o E67 faz de novo `merge --ff-only` da release, só se ela mexeu apenas em `docs/`. Conflito nunca é resolvido à mão.
  6. No worktree `pos-2-7-0`, em série com os outros registros, o `refresh-checker`, a conferência da saída e do diff, e o commit `docs(roadmap): checker 2.8.0 vendorizado`.
  7. A prova do AC1 na ponta da release.
  8. O registro local da integração: tirar o E67 do inflight e apagar o branch e o worktree E67.
  9. Os portões na ponta.
  10. A volta e os portões dela.
  11. A revisão final.
  12. O roteiro.
- Tarefas com efeito externo ou de registro ficam com o orquestrador, em série; nenhuma vai a coordinator. O roteiro é gravado pelo orquestrador.

```json data
{
  "schema": "spec/1",
  "id": "E67",
  "title": "Publicação da versão nova",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dado o branch de release, quando a versão sobe no plugin.json do productivity-tools, no README e no check-roadmap.mjs, então o lint, a suíte do checker e a comparação com a cópia vendorizada passam {verify: test; evidence: node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools && node --test plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.test.mjs && cmp plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs docs/plans/roadmap-pos-2-7-0/check-roadmap.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dada a autorização do dono, quando a publicação termina, então a tag existe, a pasta da versão aparece no cache e as issues resolvidas estão encerradas {verify: human; evidence: tag, cache e URLs dos comentários registrados no log}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Qual é o número da versão nova do productivity-tools?",
      "decision": "2.8.0 (minor). O número está livre: não há tag productivity-tools--v2.8.0 nem branch volta/productivity-tools-2.8.1 no local ou no remoto (git tag, git branch -a, git ls-remote em 2026-11-30).",
      "basis": "DEC-005 manda semver. A versão acrescenta capacidade sem quebrar formato: paridade agy de CAPTURE, pacote de revisão e piso de testes removidos (E63, E64), resumo de evidência no tracker (E61) e checagem evidence-connector (E56). format 1, spec/1 e plan/1 não mudam. As duas recusas novas, evidence-connector e external-test-first, atingem entradas que já contrariavam o contrato documentado (formats.md: a evidência é um comando exato). Elas vão como aviso de compatibilidade na nota. O precedente dos roadmaps anteriores também é um minor por roadmap.",
      "alternative": "2.7.1 (patch), descartado porque a versão traz capacidade nova; ou 3.0.0 (major), descartado porque nenhum formato nem configuração muda.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Quais plugins sobem de versão?",
      "decision": "Só o productivity-tools. O marketplace-tools fica em 1.4.0, sem tag e sem branch de volta. sql-server-tools e mcp-sql-server também não mudam.",
      "basis": "git diff --name-only bd516a1 release/pos-2.7.0 só toca plugins/productivity-tools (36 arquivos), tools/measure (4, não publicado) e docs/. git diff --quiet bd516a1 HEAD -- plugins/marketplace-tools sai com 0. A regra de bump do CLAUDE.md vale para o plugin publicado.",
      "alternative": "Subir os dois plugins juntos, como no E54, o que publicaria um marketplace-tools sem mudança.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Como sobem a linha 1 do checker e a cópia vendorizada de docs/plans/roadmap-pos-2-7-0?",
      "decision": "A linha 1 passa a '// check-roadmap 2.8.0 format 1' no commit de bump, junto com as seis asserções de check-roadmap.test.mjs (linhas 156, 158, 575, 685, 1903 e 1961). A linha 621 (cacheWith 2.9.0) fica. A cópia vendorizada não passa pelo branch E67. Depois do merge --ff-only do E67 na release, o orquestrador roda 'node plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.mjs refresh-checker docs/plans/roadmap-pos-2-7-0 --date 2026-11-30' no worktree pos-2-7-0, em série com os outros registros. Antes de commitar 'docs(roadmap): checker 2.8.0 vendorizado' na release, confere que a saída traz 'changed' para check-roadmap.mjs e log.md e o checker com 0 error(s), e que git diff --name-only lista exatamente esses dois arquivos. Com erros no roadmap o comando não copia, grava uma pendência em state.md e sai com 0; nesse caso para (C1), sem commitar o state.md. A prova do AC1 roda na ponta da release. As pastas de roadmap fechadas não são tocadas.",
      "basis": "O checker mudou só no E68 (692b0e3, único commit em check-roadmap.mjs desde bd516a1), e a DEC-042 do pós-2.3.0 (.claude/rules/roadmap-checker.md) manda subir a linha 1 com a versão. O critério 1 do card exige a cópia igual byte a byte, e o refresh-checker (roadmap.mjs:1125-1178) é o caminho do tracker: confere o roadmap, copia o buffer do plugin e registra no log. Rodar na release, e não no E67, evita o conflito certo no log.md, onde a linha nova entraria no mesmo ponto nos dois lados. O commit separado também mantém o numstat do bump exato.",
      "alternative": "Copiar o arquivo à mão (cp) no commit de bump. Iguala os bytes, mas pula a conferência do tracker e o registro no log, e a regra 4 do roadmap-tracker diz para nunca trocar a cópia em silêncio.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "De onde nasce o branch de volta, o que ele restaura e como é verificado?",
      "decision": "volta/productivity-tools-2.8.1 nasce da ponta da release depois do bump, da cópia e da nota, num worktree fora do repositório (D:/claude-e67-volta-pt). Recebe git restore --source=productivity-tools--v2.7.0 --staged --worktree -- plugins/productivity-tools tools/measure, mais a versão 2.8.1 no plugin.json, na linha 26 do README.md e no flow.test.mjs. A conferência é git diff --numstat productivity-tools--v2.7.0 volta/productivity-tools-2.8.1 -- plugins/productivity-tools tools/measure, que deve listar só plugin.json e flow.test.mjs com 1 e 1. Depois rodam G1 a G6 no worktree. O branch fica local até o passo 3 do dono, e a volta em main é merge --no-ff com um novo sim.",
      "basis": "Mesmo método do E54 (spec R2 e a11f369). O tools/measure volta junto porque checkpoint.test.mjs compara os braços com o roadmap-release.js do plugin, make-scenario.test.mjs importa scripts do plugin e a sonda usa o testFirst isento do plan-tool novo. Nenhuma correção de issue vive em tools/measure nesta versão. productivity-tools--v2.7.0 (fb25469) tem plugins e tools iguais aos de bd516a1.",
      "alternative": "Restaurar só plugins/productivity-tools, o que deixaria o G1 do branch de volta vermelho no checkpoint.test.mjs; ou tirar o branch da tag inteira, o que perderia os docs do roadmap.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Como o dono avança main, inclusive o local, se main está em checkout no clone compartilhado?",
      "decision": "Com git -C D:/projects/claude-play merge --ff-only release/pos-2.7.0, depois das conferências do passo 1: árvore sem modificação nem staged, o não rastreado conhecido sem colisão com a release, e main e o remoto em bd516a1. A volta, antes do push, é reset --keep bd516a1. Só main, a tag e o branch de volta vão ao remoto; release/pos-2.7.0 não vai, porque main passa a conter todos os seus commits.",
      "basis": "git worktree list mostra main em D:/projects/claude-play. O git recusa 'fetch . release:main' em branch que está em checkout, e esse foi o comando do E54, quando main não estava em checkout. O merge --ff-only atualiza a ref e a árvore juntos e recusa se não for fast-forward. A DEC-007 põe branch remoto com o dono, e o push mínimo reduz o que precisa de volta.",
      "alternative": "Repetir o fetch . release/pos-2.7.0:main do E54 (recusado com main em checkout), ou update-ref, que deixaria a árvore do clone compartilhado atrás da ref.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "O que acontece com cada issue aberta?",
      "decision": "Fecham #13, #30, #31, #33, #35, #37 e #40. Recebem comentário e ficam abertas #15, #16, #32, #34, #36, #38, #39, #41 e #42. A #20 fica sem ação. Os textos são os da seção 'Issues abertas e textos'. Cada um cita a tag productivity-tools--v2.8.0 e o entregável e diz o que ficou de fora.",
      "basis": "O card manda fechar as resolvidas, comentar as parciais (#16, #34, #38, #39, #41 e #13/#15 se restarem lacunas), comentar a #42 como não atendida (DEC-022) e tratar a #36 pela DEC-010. A #32 entra entre as parciais pelo resíduo que o E58 registrou em state.md (approve-ruling e human-input, sem porte agy). A #13 fecha porque cada item pedido foi entregue ou tem motivo para não se aplicar: CAPTURE nos dois workflows; pacote de revisão nos revisores finais; no revisor de passo do coordinator-agy, o diff do passo não commitado gravado em arquivo e lido por páginas, porque o pacote lê intervalo de commits (agents/task-reviewer.md permite arquivo); prune no cleanup. O comentário diz o que segue em diff bruto fora da lista da issue (log -p da revisão normal de tarefa, git diff nas revisões de correção de portões, pós-merge e sincronização tardia). A #15 fica aberta porque o item 3 da sugestão (checklist de paridade) não foi feito e não tem motivo registrado para não se aplicar.",
      "alternative": "Manter a #13 aberta até haver prova num Antigravity real e pacote também nas revisões de correção, ou fechar a #15 tratando o item 3 como só avaliação; ou fechar as parciais e abrir issues novas só com os itens restantes.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R7",
      "question": "Quando e sobre o quê roda a revisão adversarial final, e o que um achado bloqueante faz?",
      "decision": "Roda depois dos portões da ponta e do branch de volta e antes do roteiro, num revisor opus com esforço high, só leitura. Recebe o diff bd516a1..release/pos-2.7.0 em plugins/, tools/, README.md e docs/releases/, por pacote ou arquivo, com as specs de E55 a E70 e as DECs. Um bloqueante para a parte local antes do roteiro e segue a DEC-007 (correções 1 e 2 pelo executor, depois o delegado). Uma correção refaz os portões e a volta. Os não bloqueantes viram pendência do dono pelo tracker.",
      "basis": "A política de modelos põe o portão final da branch inteira em opus high. A nota e os comentários de issue afirmam o que foi entregue, e a revisão confere essas frases antes de o dono as ler. Rodar antes do roteiro deixa o veredito dentro dele.",
      "alternative": "Revisar depois do roteiro, o que pediria regravar o roteiro a cada achado; ou revisar só o diff do bump, o que deixaria sem portão final as mudanças de E55 a E70 juntas.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": [
    {
      "id": "H1",
      "kind": "decision",
      "what": "Autorização A: avançar main (merge --ff-only no clone D:/projects/claude-play), criar a tag productivity-tools--v2.8.0, fazer o push de main, da tag e de volta/productivity-tools-2.8.1, rodar o update do marketplace e do plugin na config real e fazer os pushes só de docs dos passos 6 e 8. Tudo pelos passos 1 a 6 e 8 do roteiro docs/reports/2026-11-30-E67-roteiro-publicacao.md.",
      "why": "O CLAUDE.md (Publish an update) e a DEC-007 exigem autorização explícita do próprio dono para main, push, tag e publicação.",
      "blocking": true,
      "workaround": ""
    },
    {
      "id": "H2",
      "kind": "acceptance",
      "what": "Aceite do critério 2 do E66: a DEC-022 vale como DEC de lote dispensado. É o item 0 do roteiro.",
      "why": "O BLQ-1 está aberto em state.md, e o próximo passo do E66 manda o aceite vir antes da publicação do E67. Um delegado não aceita no lugar do dono.",
      "blocking": true,
      "workaround": "",
      "blq": "BLQ-1"
    },
    {
      "id": "H3",
      "kind": "decision",
      "what": "Autorização B: comentar as 16 issues da lista e fechar #13, #30, #31, #33, #35, #37 e #40 com os textos exatos do roteiro (passo 7). Fechar a #13 é escolha do dono: a alternativa é deixá-la aberta com as lacunas listadas (prova só em runtime simulado, diff bruto nas revisões de correção e de sincronização, pontos menores da revisão), trocando no texto 'Corrigido' por 'Corrigido em parte' e acrescentando que a issue segue aberta. A #15 fica aberta pelo item 3; o dono pode fechá-la se considerar o item só uma avaliação.",
      "why": "Comentário e fecho de issue são efeitos públicos no GitHub, só com o dono (DEC-007).",
      "blocking": false,
      "workaround": "A versão fica publicada sem as issues, e o fecho fica como pendência do dono em state.md."
    }
  ],
  "externalEffects": [
    {
      "id": "X1",
      "what": "Avanço de main por merge --ff-only no clone compartilhado (a árvore em checkout é atualizada) e criação da tag anotada productivity-tools--v2.8.0.",
      "target": "refs e árvore de trabalho de D:/projects/claude-play"
    },
    {
      "id": "X2",
      "what": "Push de main, da tag productivity-tools--v2.8.0 e de volta/productivity-tools-2.8.1, com --atomic, e depois dois pushes só de main com docs: o fecho do tracker (passo 6) e o E67 publicado (passo 8).",
      "target": "origin (GitHub, marketplace claude-play)"
    },
    {
      "id": "X3",
      "what": "claude plugin marketplace update claude-play e claude plugin update productivity-tools@claude-play na config real.",
      "target": "config real do dono (~/.claude/plugins)"
    },
    {
      "id": "X4",
      "what": "Comentários nas 16 issues da lista e fecho de 7 delas.",
      "target": "issues do repositório no GitHub"
    },
    {
      "id": "X5",
      "what": "Worktree do branch de volta fora do repositório, removido no passo 6.",
      "target": "máquina local (D:/claude-e67-volta-pt)"
    }
  ],
  "edgeCases": [
    {
      "id": "C1",
      "input": "O numstat do bump lista outro arquivo ou outra contagem; ou a saída do refresh-checker não traz changed para check-roadmap.mjs e log.md com 0 error(s), ou git diff --name-only lista outro arquivo (por exemplo state.md com a pendência do checker).",
      "expected": "No bump, para antes do merge local, e o bump é refeito. No refresh-checker, nada é commitado: o state.md é restaurado com git restore, o erro do roadmap é corrigido pelo tracker e o comando roda de novo. Nada segue com uma cópia feita à mão."
    },
    {
      "id": "C2",
      "input": "main local ou remoto saiu de bd516a1, a árvore do clone compartilhado tem modificação, ou o merge --ff-only recusa.",
      "expected": "Nada é tagueado nem enviado. O estado novo volta ao dono com o roteiro atualizado."
    },
    {
      "id": "C3",
      "input": "O G1 do branch de volta falha.",
      "expected": "Uma falha só de teste do ambiente (CRLF, bash do PATH) é corrigida no próprio branch, com um commit de teste citado no roteiro e no numstat. Uma falha de produto para e vai ao delegado opus."
    },
    {
      "id": "C4",
      "input": "Depois do update, a pasta 2.8.0 não existe no cache.",
      "expected": "Não repetir às cegas. Conferir o clone do marketplace (marketplace.json e plugin.json na versão nova) e levar o estado ao dono. O AC2 não fecha."
    },
    {
      "id": "C5",
      "input": "Uma issue mudou (fechada, comentada ou com fato novo) entre o roteiro e o passo 7.",
      "expected": "Aquela issue sai do passo 7, e o texto volta ao dono antes de qualquer comentário."
    }
  ]
}
```
