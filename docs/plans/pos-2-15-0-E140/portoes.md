# Portões E140: candidata 2.15.2 e volta 2.15.3

## Registro da volta

- Branch: `volta/productivity-tools-2.15.3` (só local, não enviada).
- SHA da volta: `8f1e31b455429fc062e3803b7968b73cbad81f99`.
- SHA da candidata (pai da volta): `5623944100e36811032288ad63f3387c78600636`.
- Conteúdo: fora de `docs/`, a árvore da tag `productivity-tools--v2.15.0` (commit `3047834aabe6fba8937912c657e1f4bf3cab2511`), com a versão `2.15.3` nos três lugares.

Saída de `git diff --name-only productivity-tools--v2.15.0 volta/productivity-tools-2.15.3 -- plugins README.md`:

```
README.md
plugins/productivity-tools/.claude-plugin/plugin.json
plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs
```

## Portões G2 a G10 por ponta

Ponta candidata: `feat/E140` na T4, rodada no SHA `4118224af53c20e92113fd7bcb619e341099118b` (ponta com o registro da volta; a árvore sem `docs/plans/pos-2-15-0-E140/` é a da candidata `5623944100e36811032288ad63f3387c78600636`, tree `0a7097ecc8a3fe26192310c49e58a97c967a60fb`). Cada linha é um comando canônico, rodado sozinho, com a saída capturada.

### Candidata 2.15.2 (`feat/E140`)

| Portão | Comando | Exit | Saída resumida | Contagem de testes |
|---|---|---|---|---|
| G2 | `node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools` | 0 | captura `60b524bd:E140:T4:1` (`path` `/home/odecio/projects/claude-play/.git/worktrees/E140/pt-evidence/E140-T4/0001-stdout.txt`, sha256 `e23705cf5da01adc532089e6e9568fa41b9f467849950cdb0a6f7478a90a0497`) | não se aplica |
| G3 | `node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/marketplace-tools` | 0 | captura `60b524bd:E140:T4:2` (`path` `/home/odecio/projects/claude-play/.git/worktrees/E140/pt-evidence/E140-T4/0002-stdout.txt`, sha256 `c8e39705e0037023a3835cd913d348c9bcd2e3c2ab299fe3fda1c4f5e2f1c1e3`) | não se aplica |
| G4 | `claude plugin validate .` | 0 | captura `60b524bd:E140:T4:3` (`path` `/home/odecio/projects/claude-play/.git/worktrees/E140/pt-evidence/E140-T4/0003-stdout.txt`, sha256 `1bc9f14573ec12f4d22404a85f8317142517a1e6455e000e0f80c871087ce1b8`) | não se aplica |
| G5 | `node plugins/productivity-tools/scripts/embed.mjs --check` nos quatro alvos da G5 | 0 | captura `60b524bd:E140:T4:4` (`path` `/home/odecio/projects/claude-play/.git/worktrees/E140/pt-evidence/E140-T4/0004-stdout.txt`, saída vazia, sha256 `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`) | não se aplica |
| G6 | `claude plugin validate plugins/productivity-tools` | 0 | captura `60b524bd:E140:T4:5` (`path` `/home/odecio/projects/claude-play/.git/worktrees/E140/pt-evidence/E140-T4/0005-stdout.txt`, sha256 `51ba8708128be7958c5aa8a135dcf2e0563df31eff4c52b05f25f74a831b859f`) | não se aplica |
| G9 | `node plugins/productivity-tools/scripts/embed.mjs --check` nos cinco alvos | 0 | captura `60b524bd:E140:T5:1` (`path` `/home/odecio/projects/claude-play/.git/worktrees/E140/pt-evidence/E140-T5/0001-stdout.txt`, saída vazia, sha256 `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`) | não se aplica |
| G10 | `node --test` de `size.test.mjs` e `plan-coordinator/flow.test.mjs` | 0 | captura `60b524bd:E140:T5:2` (`path` `/home/odecio/projects/claude-play/.git/worktrees/E140/pt-evidence/E140-T5/0002-stdout.txt`, sha256 `dbfd61e5940dbf00213dc8df5cfb3476bfe7cabeeaeac51fd6b2ff5540264764`) | 87 testes, 87 pass, 0 fail, 0 skipped (62.676 ms de duração total) |
| G7 | `node tools/gate/linux-run.mjs` | 0 | captura `60b524bd:E140:T6:1` (`path` `/home/odecio/projects/claude-play/.git/worktrees/E140/pt-evidence/E140-T6/0001-stdout.txt`, sha256 `72ba6c93d29470e6c9fb20fbfbdda54bf99b49845c62cf69aad2530919be7ca5`; foto `27d6a598` na árvore `7ed00a9c`, HEAD `dcfbab69`; execução em `claude-play-gate-1fd58bb7f768`; 71,7 s) | 3865 testes, 3857 pass, 0 fail, 8 skipped |
| G8 | Git Bash do Windows | 0 | ponta `abfc2702`, Node v26.13.1, 433,6 s (ver "Fechamento") | 3865 testes, 3835 pass, 0 fail, 30 skipped |

Conferências de AC5 e AC6 na ponta medida (`feat/E140` em `edfc96f7f32d01fd51dc9e4cdcbf7bc9157a54f1`, árvore `0f67533748e68c944f6eac821559e91f9e405041`):

- AC5, regra com os tamanhos: a regra cita `roadmap-release.js` (`236,713`) e `release-specplan.js` (`76,711`) pelo `toLocaleString('en-US')` do próprio arquivo (captura `60b524bd:E140:T5:3`, exit 0, `path` `/home/odecio/projects/claude-play/.git/worktrees/E140/pt-evidence/E140-T5/0003-stdout.txt`); `286,500` e `95,000` presentes (capturas `60b524bd:E140:T5:4` e `60b524bd:E140:T5:5`, exit 0); `docs.test.mjs` com 35 testes, 35 pass, 0 fail (captura `60b524bd:E140:T5:6`, exit 0, `path` `/home/odecio/projects/claude-play/.git/worktrees/E140/pt-evidence/E140-T5/0006-stdout.txt`).
- AC6, `coordinator.js` igual à tag: `git diff --quiet productivity-tools--v2.15.0 HEAD -- plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js` exit 0 (captura `60b524bd:E140:T5:7`, exit 0).
- AC6, folga de `roadmap-release.js`: 236,713 caracteres LF, folga 18,287 sobre 255,000, acima de 15,000 (captura `60b524bd:E140:T5:8`, exit 0, `path` `/home/odecio/projects/claude-play/.git/worktrees/E140/pt-evidence/E140-T5/0008-stdout.txt`).

### Quadro do G8 (Git Bash do Windows, sempre sozinho)

Comando exato, rodado no Git Bash do Windows a partir da worktree da ponta, sem G1, G7 nem outro teste em paralelo (porta 48731 e `.claude/rules/measure.md`):

```
node --test "plugins/**/*.test.mjs" ".claude/hooks/*.test.mjs" "tools/**/*.test.mjs"
```

Uma linha por tentativa, com a causa. Feitas em 2026-12-07 numa sessão no Git Bash do Windows, sobre um `git bundle` das duas branches:

| Ponta | Tentativa | Estado | Causa, se falhar (a registrar pelo dono) |
|---|---|---|---|
| candidata `abfc2702` | 1 | exit 0 | não falhou |
| volta `06f37530` | 1 | exit 0 | não falhou |

A ordem foi candidata e depois volta, sem repetição por EADDRINUSE nem por EPERM.

### Volta 2.15.3 (`volta/productivity-tools-2.15.3`)

| Portão | Comando | Exit | Saída resumida | Contagem de testes |
|---|---|---|---|---|
| G2 | `node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools` | 0 | captura `60b524bd:E140:T7:1` (`path` `/home/odecio/projects/claude-play/.git/worktrees/E140/pt-evidence/E140-T7/0001-stdout.txt`, sha256 `e23705cf5da01adc532089e6e9568fa41b9f467849950cdb0a6f7478a90a0497`) | não se aplica |
| G3 | `node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/marketplace-tools` | 0 | captura `60b524bd:E140:T7:2` (`path` `/home/odecio/projects/claude-play/.git/worktrees/E140/pt-evidence/E140-T7/0002-stdout.txt`, sha256 `c8e39705e0037023a3835cd913d348c9bcd2e3c2ab299fe3fda1c4f5e2f1c1e3`) | não se aplica |
| G4 | `claude plugin validate .` | 0 | captura `60b524bd:E140:T7:3` (`path` `/home/odecio/projects/claude-play/.git/worktrees/E140/pt-evidence/E140-T7/0003-stdout.txt`, sha256 `1bc9f14573ec12f4d22404a85f8317142517a1e6455e000e0f80c871087ce1b8`) | não se aplica |
| G5 | `node plugins/productivity-tools/scripts/embed.mjs --check` nos quatro alvos da G5 | 0 | captura `60b524bd:E140:T7:4` (`path` `/home/odecio/projects/claude-play/.git/worktrees/E140/pt-evidence/E140-T7/0004-stdout.txt`, saída vazia, sha256 `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`) | não se aplica |
| G6 | `claude plugin validate plugins/productivity-tools` | 0 | captura `60b524bd:E140:T7:5` (`path` `/home/odecio/projects/claude-play/.git/worktrees/E140/pt-evidence/E140-T7/0005-stdout.txt`, sha256 `51ba8708128be7958c5aa8a135dcf2e0563df31eff4c52b05f25f74a831b859f`) | não se aplica |
| G9 | `node plugins/productivity-tools/scripts/embed.mjs --check` nos cinco alvos | 0 | captura `60b524bd:E140:T7:6` (`path` `/home/odecio/projects/claude-play/.git/worktrees/E140/pt-evidence/E140-T7/0006-stdout.txt`, saída vazia, sha256 `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`) | não se aplica |
| G10 | `node --test` de `size.test.mjs` e `plan-coordinator/flow.test.mjs` | 0 | captura `60b524bd:E140:T7:7` (`path` `/home/odecio/projects/claude-play/.git/worktrees/E140/pt-evidence/E140-T7/0007-stdout.txt`, sha256 `9fa64b38bb1fc0612c6d3547e92073584323cf62d384ca208440d9aafcb17d13`) | 87 testes, 87 pass, 0 fail, 0 skipped (56.456 ms de duração total) |
| G7 | `node tools/gate/linux-run.mjs` | 0 | captura `60b524bd:E140:T7:8` (`path` `/home/odecio/projects/claude-play/.git/worktrees/E140/pt-evidence/E140-T7/0008-stdout.txt`, sha256 `1b3f7d4e5171c6c653d0e9842c4fb1c581540bfef151521e7b5475220883f437`; foto `70f4ae22` na árvore `124ca8ac`, HEAD `8f1e31b4`; execução em `claude-play-gate-1fd58bb7f768`; 82,9 s) | 3827 testes, 3819 pass, 0 fail, 8 skipped |
| G8 | Git Bash do Windows | 0 | ponta `06f37530`, Node v26.13.1, 446,3 s (ver "Fechamento") | 3827 testes, 3797 pass, 0 fail, 30 skipped |

Ponta medida na volta: SHA `8f1e31b455429fc062e3803b7968b73cbad81f99` (pai `5623944100e36811032288ad63f3387c78600636`), árvore `124ca8ac5d1fde55fc331c411d9c47fbd2b24178`; um comando por vez, G7 por último e sozinho, sem commit na volta. Conferência do AC3 na mesma ponta: o diff de `plugins` e `README.md` contra `productivity-tools--v2.15.0` lista 3 arquivos (captura `60b524bd:E140:T7:9`, exit 0). O G8 da volta segue no quadro acima.

## Revisão opus da candidata inteira (T8)

- Intervalo lido: `git diff productivity-tools--v2.15.0..feat/E140` inteiro (tag `3047834aabe6fba8937912c657e1f4bf3cab2511`), 88 arquivos (captura `60b524bd:E140:T8:1`, `git diff --stat`, exit 0). O código fora de `docs/` (`plugins`, `tools`, `.claude`, `CLAUDE.md`, `README.md`) foi lido linha a linha (captura `60b524bd:E140:T8:2`, exit 0); em `docs/`, a nota 2.15.2, a errata da nota 2.15.0, o arquivo de portões `pos-2-10-4-pre-merge-gates.json` e as linhas novas de `roadmap-correcoes-p0-p3/decisions.md`.
- SHA revisado: `8e2f387379ea02434b1b7c534662a494fcb02b17` (ponta de `feat/E140` depois da T7).
- Modelo e effort: opus, effort medium (R12 do plano).
- **Veredito: publicar.** Nenhum achado bloqueia; os dois defeitos abaixo são de severidade baixa e não mudam comportamento do plugin. O veredito não fecha o AC7 sozinho: faltam o G8 (H1) e a revisão em effort high (H3).

Achados por categoria:

- **defeito (baixa)**: `plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs:1081` junta duas instruções na mesma linha (`git(... 'Revert "merge: E1 in rel"');  d = disc(root, { ref: 'rel' });`), resto de uma quebra de linha perdida na edição do E142. O teste continua correto; só a forma.
- **defeito (baixa)**: a Errata de `docs/releases/2026-12-06-productivity-tools-2.15.0.md` cita `tools/measure/lote-gate.mjs:36` para a entrada E12 de `BATCHES`; na candidata ela está na linha 37.
- **decisao**: nenhum. `coordinator.js` igual à tag (DEC-007, AC6); a leitura de `includeCoAuthoredBy` em `trailerDisabledOf` segue a DEC-046 (só sem `attribution.commit` nem `attribution.pr`); a versão 2.15.2 com volta 2.15.3 segue a DEC-047; nenhum teto subiu (`255,000`, `120,000`, `95,000`, `286,500` mantidos).
- **ambiente**: G8 no Windows não roda neste WSL (H1); a revisão opus/high pede sessão do dono (H3).
- **fora-do-escopo**: nenhum.
- **pelo-plano**: a descoberta passa a exigir `merge: <id> in <alvo>` (E142); a 2.15.0 já gravava esse assunto (`roadmap-release.js` da tag), então só um merge feito à mão com outro assunto deixa de ser reconhecido, como a seção "Compatibilidade" da nota 2.15.2 diz.

Pontos conferidos sem achado: `mergeOf` compara o assunto inteiro ou com espaço depois (o teste cobre `rel` contra `rel2`) e o revert com aspas ou espaço; `KNOWN_DECS` vazio deixa a parada por decisão ligada; `isPrematureRun`/`PREMATURE_FIX` embutidos iguais nos dois workflows (G9 verde); `retryTransient` repete só `EPERM`, `EBUSY` e `EACCES`, 3 chamadas no total, e não deixa temporário; `run-batch.mjs` recusa `--work` sob `CLAUDE.md` antes de qualquer `exec` e sem caminho absoluto na mensagem, só com o executor real; `lote-gate.mjs` aceita a origem `user` só na entrada E12 e para com `instructionsContexts > 0` sem `withClaudeMd`.

- revisão opus/high (DEC-059): feita em 2026-12-07 por um subagente opus em effort high desta sessão, não por uma sessão do dono. Intervalo `productivity-tools--v2.15.0..release/pos-2.15.0`, SHA revisado `391d0a2aff6d3ed9fde1af24f2372a6d934d1a62`, volta `8f1e31b4`. **Veredito: publicar**; só achados de severidade baixa ou informativos. Não cobriu o G8 nem a execução real dos prompts novos. O G8 passou depois (ver "Fechamento"). O dono em pessoa aceitou o AC7 em 2026-12-07, ciente do achado de privacidade que o texto do critério não previa.
- G7 repetido na ponta `391d0a2` depois do merge, porque os logs da worktree do E140 foram apagados: 3865 testes, 3857 passam, 0 falhas, 8 pulados, exit 0.
- Relógio do WSL medido em 2026-12-07: três saltos em 90 s (cerca de 6 s para trás e 9 s para a frente), a cada 30 s.

## Fechamento (2026-12-07)

**Volta.** A release foi mesclada na volta, só documentação (merge `06f37530`), que passou a descender da ponta `abfc2702`. Fora de `docs/`, ela difere de `productivity-tools--v2.15.0` só nos três arquivos de versão. Nela passaram G2 a G6, G9, G10 e G7 (3827 testes, 3819 pass, 0 fail, 8 skipped). Depois deste registro, a release é mesclada na volta mais uma vez, só com `docs/`.

**G8.** Candidata `abfc2702`: 3865 testes, 3835 pass, 0 fail, 30 skipped. Volta `06f37530`: 3827 testes, 3797 pass, 0 fail, 30 skipped. Os 38 testes a menos na volta são os que a 2.15.2 acrescentou.

**Achados da revisão opus em effort high** (sobre `391d0a2a`; nenhum bloqueia):

1. Baixa. A descoberta só conta `merge: <id> in <alvo>` (`preflight.mjs`): um merge não registrado passa despercebido se o alvo mudar de nome antes da retomada; o card roda de novo, sem perda. A nota da versão passou a dizer isso.
2. Baixa. Uma frase da nota sobre o E142 prometia demais; corrigida depois da revisão.
3. Baixa, falha para o lado seguro. A parada por decisão se desliga com qualquer DEC existente na tabela, inclusive substituída ou rejeitada, de propósito.
4. Informativo. `isPrematureRun` não distingue resposta prematura de comando que não rodou; só acrescenta uma frase de dica.
5. Informativo. A nova tentativa do rastreador não aplica uma gravação duas vezes; espera de até 150 ms.
6. Informativo. A trava de `--work` não olha `CLAUDE.local.md`; a entrada E12 do `lote-gate` aceita a origem `user`, que `ratify --amend` grava para qualquer um que o rode.
7. Informativo, só por leitura. Retomar na 2.15.2 uma execução iniciada na 2.15.0 é compatível.

**Aceites do dono em pessoa (2026-12-07):** a revisão em effort high feita por subagente e os 7 achados; publicar com o caminho da pasta home nos documentos; o AC3 do E138.

## Varredura de privacidade (T9)

**Resultado: há achado (caminho pessoal). Parado para o dono decidir antes de qualquer push; o histórico não foi reescrito (C2, `.claude/rules/release.md`).**

- `origin/main` (referência local, sem `git fetch`): `523b061d2398957694b5c5604d3e64b4f82e9668` (captura `60b524bd:E140:T9:1`).
- Intervalos lidos:
  - candidata: `origin/main..feat/E140` até `001744069c5cca180e78e28fec0f2e071d94bfcf`, 144 commits, 10.950 linhas adicionadas (captura `60b524bd:E140:T9:2`);
  - volta: `origin/main..volta/productivity-tools-2.15.3` até `8f1e31b455429fc062e3803b7968b73cbad81f99`, 139 commits, 10.899 linhas adicionadas (capturas `60b524bd:E140:T9:3` e `60b524bd:E140:T9:4`).
- Método: busca por padrões nas linhas adicionadas, mensagens de commit e nomes de arquivo (inclusive o que os merges acrescentam), com os nomes das pastas de projetos desta máquina como dicionário; cada valor distinto encontrado foi conferido num trecho de exemplo, e o relatório de execução, a investigação de custo, as notas de versão, `coautoria.md` e o roteiro do EADDRINUSE foram lidos. As demais linhas não foram lidas uma a uma, então um nome privado fora do dicionário e fora desses textos pode escapar.

Achado:

- **Caminho pessoal** (pasta `home` com o nome do usuário local, escrita aqui como `/home/<usuário>/`): na candidata, 162 linhas adicionadas, 32 commits, 21 arquivos; na volta, 143 linhas, 28 commits, 20 arquivos.
- Onde: `plan.md` e `reviews.md` das pastas `docs/plans/pos-2-15-0-E*/`, `docs/reports/2026-12-07-E132-E133-E134-E135-E136-E137-E138-E139-E142-E140-run.md` e, só na candidata, este arquivo (os `path` das capturas). Nenhuma ocorrência em `plugins/`, `tools/` ou `.claude/`.
- O que expõe: o nome do usuário local e a disposição das pastas e worktrees deste repositório. `origin/main` já tem caminhos desse tipo em dois planos de 2026-03.
- Decisão do dono: publicar como está (como na DEC-055 para a 2.13.0) ou pedir outro tratamento antes do push.

Sem achado: segredos e chaves, ids de sessão, nomes de projetos privados do dicionário, caminhos de transcrições e arquivos binários. Descartados na conferência: o UUID fixo de um teste, `127.0.0.1`, a URL da documentação pública, o endereço `noreply` da linha de coautoria, a citação do prefixo de pasta de usuário do Windows (sem nome) e os nomes de arquivos `.local` de configuração. O prefixo `60b524bd` das capturas e o nome do container do G7 aparecem nos registros e não são id de sessão nem segredo.

Os commits feitos depois das pontas acima (o desta seção e os registros da entrega) não entraram nesta varredura; repetir sobre a ponta final antes do push.
