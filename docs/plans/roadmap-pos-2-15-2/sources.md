# Fontes

<!-- roadmap:sources -->
| ID | Fonte | O que é | Lida em | Confiabilidade |
|---|---|---|---|---|
| SRC-01 | `docs/plans/2026-12-07-plano-correcoes-falhas-de-sessao.md` | plano de correções validado: vereditos, entregas, ordem e decisões | 2026-12-07 | primária, base 5742fd9a, reconferida no código |
| SRC-02 | `docs/plans/roadmap-pos-2-15-0/` | estado, pendências e decisões da versão anterior | 2026-12-07 | primária, gravada pela CLI; a coluna Origem não distingue o dono |
| SRC-03 | `.claude/rules/release.md` | procedimento de publicação | 2026-12-07 | primária, regra do repositório |
| SRC-04 | `.claude/rules/workflows-and-lib.md` | tetos, lib embutida e textos fixados (com productivity-tools.md) | 2026-12-07 | primária, regra do repositório |
| SRC-05 | `docs/plans/pos-2-10-4-pre-merge-gates.json` | comandos dos portões G2 a G7, com os 5 alvos do embed | 2026-12-07 | primária, atual |
| SRC-06 | `tools/measure/checkpoint.test.mjs` | testes dos braços de medição; fixa o hash do braço plan-fix (DEC 310 de roadmap-evolucao-skills) | 2026-12-07 | primária, teste do repositório |
| SRC-07 | `docs/plans/2026-12-10-plano-melhorias-coordenador.md` | plano de melhorias do plan-coordinator depois de uma semana real: achados, entregáveis a partir do E156, ordem e decisões 8a a 8h | 2026-12-10 | primária, base a2ea979f, reconferida no código; o critério de sucesso 3 compara aqui só coordinator.js e lib/progress-state.mjs, porque o E146 pode editar lib/ |
<!-- /roadmap:sources -->

## Conflitos

<!-- roadmap:conflicts -->
- SRC-01 vs SRC-03: a regra fixa a branch release/pos-2.15.0 e o plano pede uma branch de release nova -> DEC-005
- SRC-01 vs SRC-06: o plano manda reescrever o braço plan-fix e o teste fixa o hash dele -> DEC-007
<!-- /roadmap:conflicts -->
