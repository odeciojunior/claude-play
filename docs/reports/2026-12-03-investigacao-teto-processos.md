# Teto de criação de processos e gate em Linux (2026-12-03)

Dois subagentes em sequência, pela regra do dono de escalonar do opus ao fable. Gravado pelo orquestrador. Máquina: Windows 11, i9-14900K (32 threads), 64 GB, Node 26.13.1. Medido separado de estimado.

## Ponto de partida (medido)

| G1 no Windows | Duração | Resultado |
|---|---|---|
| base (`d27412e`) | 1713 s | 3007 testes, 0 falhas |
| com a divisão dos testes agy (árvore `ca521a2`) | 1465 s | 9 falhas por estouro de tempo |

A soma das durações por arquivo foi de 8668 s para 18238 s: a divisão aumentou a disputa.

## Primeiro nível (opus)

- Um teste agy isolado leva 30 a 33 s e cria 1324 processos (715 de `git`, 288 de `bash`, 202 de `node`, 40 de `conhost`). CPU total em 11%.
- Oito cópias em paralelo ficam cerca de 5 vezes mais lentas cada; CPU em 18%, fila de disco zero.
- A máquina cria cerca de 50 processos por segundo com 1 a 16 trabalhadores (`git` 50 a 53, `node` 34 a 49, `bash` 50 a 65). Com outra carga, caiu a 26 ou 27.
- G1 sem os arquivos agy: 690 s, 2832 testes, 0 falhas.
- Proposta: descartar a divisão e usar por card um gate sem agy. Sem ganho no G1.

## Segundo nível (fable)

- Binários do Windows criados sem console passam de 49 a 55 para 453 a 566 processos por segundo; `git`, `node` e `bash` seguem em 33 a 62.
- Com `git` a 58 por segundo, o `MsMpEng` gastou cerca de 14 ms de CPU por processo.
- `cmd/git.exe`, `bin/bash.exe` e `py.exe` criam dois processos por chamada.
- Causa mais provável, inferida e não provada: o console compartilhado e o antivírus, duas serializações independentes. Excluir no antivírus é decisão só do dono e reduz a proteção.
- Em Linux (container `node:22`), `git --version` passa de mil por segundo.

## G1 num container Linux (medido)

Clone dentro do container, com o repositório montado só para leitura.

| Commit | CPUs | Teste | Resultado |
|---|---|---|---|
| `33f4f58` (sem divisão) | 32 | 170 s | 3007 testes, 2991 passam, 10 falhas |
| `99f73b4` (dividido) | 32 | 51 s | 2992 passam, 9 falhas |
| `99f73b4` (dividido) | 4 | 139 s | 2993 passam, 8 falhas |
| `4332c04` (dividido, limite de 600 s) | 32 | 59 s (52 s de duração) | 2992 passam, 9 falhas, 6 pulados |

Falhas que se repetem: `capture.test.mjs` (prune no win32), `roadmap-release-agy-*` (E63 AC2, E64 três casos, E70 dois casos) e, de forma variável, `slices.test.mjs` e um caso AC5 do `capture`. Só uma causa confirmada: a imagem não tem `lsof`. A imagem usada tem Node 22; o Windows usa 26.

## Decisão

Seguida a recomendação do fable, por prometer ganho expressivo: gate por card num container Linux (card E100), G1 do Windows no fim de cada fase e na publicação, divisão do E98 mantida. WSL direto não foi medido.
