# Fontes

<!-- roadmap:sources -->
| ID | Fonte | O que é | Lida em | Confiabilidade |
|---|---|---|---|---|
| SRC-01 | `relatório consolidado de quatro revisores opus da branch feat/evolucao-productivity-tools-p0-p3 (arquivo de trabalho da sessão, fora do repositório)` | Achados K1-K4, A1-A16, B1-B10, C1-C16 e D1-D14, cada um marcado VERIFIED ou INFERRED | 2026-12-06 | Secundária: o orquestrador não reverificou; os achados são alegações a conferir. Lido inteiro |
| SRC-02 | `revisão final da mesma branch por um revisor mais forte (arquivo de trabalho da sessão, fora do repositório)` | Tabela de confirmação, achados novos 1-8, recomendação (c)+(a), correções ordenadas 1-12, decisões só do dono | 2026-12-06 | Primária para o que diz CONFIRMED (leu a cabeça 7f320ceb; B1 e B2 reproduzidos). Não rodou a suíte inteira nem o Windows. Lido inteiro |
| SRC-03 | ``docs/plans/2026-12-06-plano-evolucao-productivity-tools-p0-p3.md`` | Plano P0-P3 que a branch revisada seguiu | 2026-12-06 | Escrito pelo agente que fez a branch; tem linhas com dados privados sinalizadas pelos revisores (não copiadas aqui). Lidos títulos e as linhas citadas |
| SRC-04 | ``CLAUDE.md` e `.claude/rules/release.md`, `skills.md`, `workflows-and-lib.md`, `measure.md`` | Regras do repositório: comandos de verificação, tetos, publicação só pelo dono, branch de release, teste comportamental de skill, porta 48731 | 2026-12-06 | Primária, vigente em 7f320ceb |
| SRC-05 | ``plugins/productivity-tools/CLAUDE.md`` | Instruções do plugin: tetos em LF, textos fixados por teste, saída copiada fatiada, checagens da árvore inteira | 2026-12-06 | Primária; é também a causa das três falhas herdadas (D3) |
| SRC-06 | `árvore do commit `7f320ceb` (diferença `c2a856f8..7f320ceb`)` | Código revisado: scripts, workflows, libs, testes, SKILL.md e arnês de medição | 2026-12-06 | Primária. Lidos os trechos citados; frases de SKILL.md e descrições conferidas contra c2a856f8; lint-plugin.mjs:450 avisa de qualquer CLAUDE.md na raiz do plugin |
| SRC-07 | ``docs/plans/roadmap-pos-2-10-4/`` | Roadmap anterior: pendências apagadas pelo commit f65a159a, regra de publicação só pelo dono, precedente de publicar commit com dado privado por escolha do dono | 2026-12-06 | Primária; não é alterado por este planejamento |
| SRC-08 | `pedido do coordenador da sessão (2026-12-06)` | Escopo deste roadmap: transformar todos os achados de SRC-01 e SRC-02 em entregas rastreadas, ordem pela recomendação do SRC-02, candidata sem publicação | 2026-12-06 | Primária para escopo e restrições; a sugestão de corrigir D3 só reescrevendo o arquivo foi conferida contra o código (ver conflitos) |
<!-- /roadmap:sources -->

## Conflitos

<!-- roadmap:conflicts -->
- SRC-08 vs SRC-06: o pedido diz que reescrever plugins/productivity-tools/CLAUDE.md resolve as três falhas de D3 sem mudar testes; o lint avisa de qualquer CLAUDE.md na raiz do plugin (lint-plugin.mjs:450), então o T11 continua falhando só com a reescrita -> DEC-005
- SRC-01 vs SRC-02: A3 diz que 'this skill never ratifies a decision' sumiu; SRC-02 marca A3 como parcial ('ratif' ainda tem 1 ocorrência) -> DEC-012
<!-- /roadmap:conflicts -->
