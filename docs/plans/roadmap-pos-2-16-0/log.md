# Log

<!-- roadmap:log -->
| Data | Entregável | O que aconteceu | Evidência |
|---|---|---|---|
| 2026-12-10 | E167 | Docker retirado (DEC-017): Dockerfile e linux-run apagados, revisão sem bloqueios, CI verde nos quatro ambientes e main atualizada. As DEC 037 e 038 de roadmap-pos-2-8-0 ficaram substituídas pela DEC 073 de lá. | `2af777b9` |
| 2026-12-10 | - | Roadmap encerrado: 10 entregas publicadas na 2.17.0; seguimentos menores guardados para o próximo. | `docs/plans/2026-12-10-seguimentos-2-17-0.md` |
| 2026-12-10 | E167 | CI verde nos quatro ambientes na candidata (6e50cf72) e na volta (877a4e37): critério 4 atendido. | `https://github.com/odeciojunior/claude-play/actions/runs/48654799828` |
| 2026-12-10 | E159, E160, E161, E162, E163, E164, E165, E166, E167, E168 | pacote productivity-tools-2.17.0 publicado em marketplace claude-play (GitHub) | `docs/releases/2026-12-10-productivity-tools-2.17.0.md` |
| 2026-12-10 | E159, E160, E161, E162, E163, E164, E165, E166, E167, E168 | E159, E160, E161, E162, E163, E164, E165, E166, E167, E168 integrada(s) em main via release/pos-2.16.0 | `6e50cf72` |
| 2026-12-10 | E167 | Primeira execução da CI falhou nos quatro jobs: pasta temporária em nome curto no Windows (ajuste no workflow, 90b0c8b6) e git 2.56 recusando um caso do teste E131 (ajuste no teste, 7a675ac1). | `7a675ac1` |
| 2026-12-10 | E168 | Aceite humano do critério 2: o dono aceitou o arquivo de seguimentos (19 corrigidos, 5 recusados). | `docs/plans/2026-12-10-seguimentos-2-16-0.md` |
| 2026-12-10 | - | Estratégia v1.2 aprovada pelo dono: absorve DEC-012, DEC-013 e DEC-014; sai da lista de proibições o G7 e o G8, e fica a medição paga. | `docs/plans/2026-12-10-roadmap-pos-2-16-0.md` |
| 2026-12-10 | E161 | Avaliador independente na candidata: 21 critérios passam e 3 são humanos. O critério 2 do E161 (até 85.500) vale no merge do E161, quando mediu 85.431; o teto do estado final é 90.392 e a candidata mede 87.461 (delegado opus). | `9351b43a` |
| 2026-12-10 | - | Os dez entregáveis estão na branch de release; começa o preparo da candidata 2.17.0. | `5e57146a` |
| 2026-12-10 | E168 | E168 entrou em release/pos-2.16.0 (nível pesado). pre-merge reuse: true, mergeTree = validatedTree = ffc8858eb342fe1ecb638089f25b10c4503922d7 | `145633fc` |
| 2026-12-10 | E165 | E165 entrou em release/pos-2.16.0 (nível pesado). pre-merge reuse: true, mergeTree = validatedTree = 056f6e044d7f5b115039607dc166586981793b1d | `9edb8c8f` |
| 2026-12-10 | E164 | E164 entrou em release/pos-2.16.0 (nível pesado). pre-merge reuse: true, mergeTree = validatedTree = be28818d4e932dd0f3eedc06a5378d34f540f523 | `91110faa` |
| 2026-12-10 | E163 | E163 entrou em release/pos-2.16.0 (nível pesado). pre-merge reuse: true, mergeTree = validatedTree = e0b3e9ce74ce243026ea0ce26d7a14faf649e727 | `973013d1` |
| 2026-12-10 | E162 | E162 entrou em release/pos-2.16.0 (nível pesado). pre-merge reuse: true, mergeTree = validatedTree = 493461a51bddf4d1230fc0b1d58d351379e02903 | `019a4504` |
| 2026-12-10 | E167 | E167 entrou em release/pos-2.16.0 (nível pesado). pre-merge reuse: true, mergeTree = validatedTree = f6999223cf02cc5937d53324d63afc416a1420fe | `90f353cc` |
| 2026-12-10 | E160 | E160 entrou em release/pos-2.16.0 (nível pesado). pre-merge reuse: true, mergeTree = validatedTree = 4f96910f46ee37a45972365b7de5982f663eed1c | `9ca53c99` |
| 2026-12-10 | E159 | E159 entrou em release/pos-2.16.0 (nível pesado). pre-merge reuse: true, mergeTree = validatedTree = 2f7303db9ae8f8a5a32fc8b4e02f068c4381154e | `19e6f582` |
| 2026-12-10 | E161 | E161 entrou em release/pos-2.16.0 (nível pesado). pre-merge reuse: true, mergeTree = validatedTree = bdafe605c02651d0ee17f130bbd82159bcd37614 | `4e07b1ef` |
| 2026-12-10 | E166 | E166 entrou em release/pos-2.16.0 (nível pesado). pre-merge reuse: true, mergeTree = validatedTree = ab729f9983f786b7a6cb6ca2a7e47337e055d949 | `b5d7326d` |
| 2026-12-10 | - | Dono confirmou as recomendações de D4 a D7; G7 e G8 mudam de ambiente quando o E167 entregar | `decisions.md` |
| 2026-12-10 | - | Dono aprovou D1, D2 e D3 do plano sem Docker nem Windows | `decisions.md` |
| 2026-12-10 | - | coordinator.js medido em release/pos-2.16.0: 90.392 caracteres LF, premissa confirmada | `696181c0` |
| 2026-12-10 | - | estratégia v1.1: absorve DEC-011; SRC-05 e SRC-06, REQ-021 a REQ-032, E167 e E168 | `docs/plans/2026-12-10-roadmap-pos-2-16-0.md` |
| 2026-12-10 | E159, E160, E161, E162, E163, E164, E165, E166 | BLQ-1 resolvido: 2.16.0 publicada e release/pos-2.16.0 aberta de 696181c0 (main mais o commit que registra a publicação) | `b9e479ed` |
| 2026-12-10 | - | Roadmap criado | `../2026-12-10-roadmap-pos-2-16-0.md` |
<!-- /roadmap:log -->
