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
| G8 | Git Bash do Windows | pendente (H1) | pendente (H1) | pendente (H1) |

Conferências de AC5 e AC6 na ponta medida (`feat/E140` em `edfc96f7f32d01fd51dc9e4cdcbf7bc9157a54f1`, árvore `0f67533748e68c944f6eac821559e91f9e405041`):

- AC5, regra com os tamanhos: a regra cita `roadmap-release.js` (`236,713`) e `release-specplan.js` (`76,711`) pelo `toLocaleString('en-US')` do próprio arquivo (captura `60b524bd:E140:T5:3`, exit 0, `path` `/home/odecio/projects/claude-play/.git/worktrees/E140/pt-evidence/E140-T5/0003-stdout.txt`); `286,500` e `95,000` presentes (capturas `60b524bd:E140:T5:4` e `60b524bd:E140:T5:5`, exit 0); `docs.test.mjs` com 35 testes, 35 pass, 0 fail (captura `60b524bd:E140:T5:6`, exit 0, `path` `/home/odecio/projects/claude-play/.git/worktrees/E140/pt-evidence/E140-T5/0006-stdout.txt`).
- AC6, `coordinator.js` igual à tag: `git diff --quiet productivity-tools--v2.15.0 HEAD -- plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js` exit 0 (captura `60b524bd:E140:T5:7`, exit 0).
- AC6, folga de `roadmap-release.js`: 236,713 caracteres LF, folga 18,287 sobre 255,000, acima de 15,000 (captura `60b524bd:E140:T5:8`, exit 0, `path` `/home/odecio/projects/claude-play/.git/worktrees/E140/pt-evidence/E140-T5/0008-stdout.txt`).

### Quadro do G8 (Git Bash do Windows, sempre sozinho)

Comando exato, rodado no Git Bash do Windows a partir da worktree da ponta, sem G1, G7 nem outro teste em paralelo (porta 48731 e `.claude/rules/measure.md`):

```
node --test "plugins/**/*.test.mjs" ".claude/hooks/*.test.mjs" "tools/**/*.test.mjs"
```

Uma linha por tentativa, com a causa. Nenhuma tentativa foi feita neste ambiente (WSL2), por isso o estado é `pendente (H1)`:

| Ponta | Tentativa | Estado | Causa, se falhar (a registrar pelo dono) |
|---|---|---|---|
| candidata `feat/E140` | 1 | pendente (H1) | EADDRINUSE na 48731 ou EPERM em arquivo de estado, se ocorrer |
| volta `volta/productivity-tools-2.15.3` | 1 | pendente (H1) | EADDRINUSE na 48731 ou EPERM em arquivo de estado, se ocorrer |

A sessão do dono roda o comando acima uma vez por ponta, na ordem candidata e depois volta, e grava o `exit`, a contagem e a causa de cada tentativa.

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
| G8 | Git Bash do Windows | pendente (H1) | pendente (H1) | pendente (H1) |

Ponta medida na volta: SHA `8f1e31b455429fc062e3803b7968b73cbad81f99` (pai `5623944100e36811032288ad63f3387c78600636`), árvore `124ca8ac5d1fde55fc331c411d9c47fbd2b24178`; um comando por vez, G7 por último e sozinho, sem commit na volta. Conferência do AC3 na mesma ponta: o diff de `plugins` e `README.md` contra `productivity-tools--v2.15.0` lista 3 arquivos (captura `60b524bd:E140:T7:9`, exit 0). O G8 da volta segue no quadro acima.
