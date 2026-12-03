# Investigação do tempo do G1 (2026-12-03)

Relatório de um subagent opus, somente leitura, pedido pelo dono depois da estimativa de mais de 10 horas só de testes na primeira leva do roadmap pós-2.8.0. Gravado pelo orquestrador. Medidas em `33f4f58`, em Windows 11, Node 26.13.1, 32 threads (o `node --test` usa 31 processos), 64 GB de RAM.

## Quantas vezes o roadmap-release roda o G1 inteiro

Leitura de `plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js`:

| Ponto | Vezes | Linha |
|---|---|---|
| Medida antecipada da base | 1 por run e de novo em cada retomada | 1876-1897 |
| Gates no branch do card | 1, mais 1 por rodada de correção (até 2) | 3210, 3254 |
| Gates depois do merge | 1, mais 1 depois de um merge-fix | 2364 |
| Sync tardio | 0 com `maxParallel` 1 | 3303 |
| Medida inválida | repete uma vez | 2127 |

No caminho normal são 2 rodadas por card e 1 por run. A segunda testa uma árvore idêntica à validada: o `merge --no-ff` de um branch que já contém o alvo não muda o conteúdo.

## Para onde vai o tempo (medido)

| Arquivo | Na suíte | Sozinho |
|---|---|---|
| G1 inteiro | 1554 a 1792 s | - |
| `roadmap-release-agy.test.mjs` | 1787 s | 1096 s (139 testes em série) |
| `tools/measure/run-batch.test.mjs` | 1006 s | 417 s |
| `coordinator-agy.test.mjs` | 850 s | 282 s |
| `make-scenario.test.mjs` | 733 s | não medido |
| `roadmap.test.mjs` | 713 s | 196 s |
| `preflight.test.mjs` | 638 s | 177 s |
| `flow.test.mjs` (plan-coordinator) | 602 s | 182 s |

- A soma dos arquivos na suíte é 9516 s. Distribuída em 31 processos daria cerca de 307 s (estimativa): a suíte espera um arquivo.
- Rodar em paralelo deixa cada arquivo de 1,6 a 3,6 vezes mais lento.
- Custo de criar processo com a máquina ociosa (medianas): `node` 36 ms, `git` 20 ms.
- Os testes agy usam `spawnSync` e `execFileSync`, então concorrência dentro do arquivo não paraleliza.
- Cresceu: em 2026-11-26 o G1 levava de 491 a 550 s com 2616 a 2670 testes (arquivos `docs/plans/pos-2-6-0-E4*/progress.json`). Desde `d4ac4ee`, o `roadmap-release-agy.test.mjs` foi de 70 para 112 chamadas de teste.

## Tokens

- Esperar o gate não gasta tokens: o agente fica parado em uma chamada de Bash. Leitura de código, não medida.
- Custo por run na versão atual: não medido. Os únicos números são de 2026-11-13, versão antiga, incluindo runs que falharam: US$ 4,35 a 26,65 por run e US$ 19 a 38 por entregável (`docs/plans/roadmap-evolucao-skills/measurements.md`). Não servem de previsão.
- Tokens do modo Agent no pós-2.7.0: não medidos.

## Opções avaliadas

| Opção | Ganho (estimado) | O que exige |
|---|---|---|
| Dividir os dois arquivos de teste agy | G1 entre 12 e 17 min | só código de teste |
| Não repetir o G1 depois de merge de árvore idêntica | 1 rodada por card | modo Agent já; no executor, mudar o `.js` e publicar |
| Gate por card sem testes agy e `tools/measure`, salvo card que os toque | cerca de 5 a 10 min por card | decisão do dono sobre gate canônico |
| Medida antecipada reusar o `run-record` | 1 rodada por run extra ou retomada | mudar o executor |
| Menos concorrência no `node --test` | incerto | experimento |
| Exclusão no antivírus | não medido | só o dono; reduz a proteção |
| `maxParallel` maior que 1 | negativo: mais disputa e sync tardio | desaconselhado |

## Fatos sem experimento

A proteção em tempo real do Defender está ligada e as exclusões não cobrem o repositório nem o diretório temporário. É plausível que pese na disputa entre arquivos, mas isso não foi medido.

## Limites

Estimativas marcadas como tais não são metas medidas. Nada foi alterado no repositório durante a investigação.
