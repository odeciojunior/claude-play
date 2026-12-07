# Fontes

<!-- roadmap:sources -->
| ID | Fonte | O que é | Lida em | Confiabilidade |
|---|---|---|---|---|
| SRC-01 | ``docs/plans/2026-12-07-plano-melhorias-pos-2-15-0.md`` | Plano de melhorias e correções pós-2.15.0 (fonte principal; inclui a nota Atualização, que substitui partes do texto) | 2026-12-07 | Primária, 2026-12-07; números com grau [M]/[R]/[E]/[S]; números de linha de código aproximados (linha 4 do plano) |
| SRC-02 | ``docs/reports/2026-12-07-investigacao-custo-2-15-0.md`` | Investigação do aumento de custo da 2.15.0 (+17,1% por execução) | 2026-12-07 | Primária, 2026-12-07; análise de transcrições privadas, não verificável pelo repositório; sem marcas de grau |
| SRC-03 | ``docs/releases/2026-12-06-productivity-tools-2.15.0.md`` | Nota da versão 2.15.0 | 2026-12-07 | Primária para o que foi publicado, 2026-12-06; secundária para custos |
| SRC-04 | ``docs/plans/roadmap-correcoes-p0-p3/state.md`` | Estado do roadmap anterior: as 10 pendências a migrar | 2026-12-07 | Primária, escrita pela CLI do rastreador; 2026-12-06 |
| SRC-05 | ``docs/plans/roadmap-correcoes-p0-p3/decisions.md`` | Decisões do roadmap anterior (decisão 015 pendente; política de autonomia 010) | 2026-12-07 | Primária, append-only; 2026-12-06 |
| SRC-06 | ``docs/plans/roadmap-correcoes-p0-p3/requirements.md`` | Requisitos do roadmap anterior (REQ 030, 035 e 057 daquela pasta) | 2026-12-07 | Primária; sem data no arquivo |
| SRC-07 | ``docs/plans/2026-12-06-roadmap-correcoes-p0-p3.md`` | Estratégia v1.0 do roadmap anterior (gates G1 a G10, não objetivos) | 2026-12-07 | Primária para o plano anterior, 2026-12-06; parte superada pela publicação da 2.15.0 |
| SRC-08 | ``CLAUDE.md`, `.claude/rules/release.md`, `.claude/rules/measure.md`` | Regras do repositório: publicação, versão, portões, arnês de medição e trava de gasto | 2026-12-07 | Primária, regras vigentes na release/pos-2.15.0 |
| SRC-09 | ``tools/measure/lote-gate.mjs`` | Trava de gasto: tabela BATCHES indexada por id de entregável (ids 53, 104, 121, 128, 131 e 12 já usados) | 2026-12-07 | Primária, código na release/pos-2.15.0 (linhas 31 a 37) |
| SRC-10 | ``plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs`` | Checker do formato: unknown-id para id citado e não definido na pasta (linhas 23 e 750 a 762) | 2026-12-07 | Primária, código do plugin 2.15.0 |
| SRC-11 | ``plugins/productivity-tools/skills/roadmap-release/scripts/preflight.mjs`` | Função mergeOf e execução do roadmap-release de 2026-12-07: os 10 cards novos apareceram como mergeados por assuntos merge: de roadmaps antigos | 2026-12-07 | Primária, código do plugin 2.15.0 e resultado da execução |
<!-- /roadmap:sources -->

## Conflitos

<!-- roadmap:conflicts -->
- SRC-01 vs SRC-10: a conferência da T0.3 pede grep dos ids hifenizados do roadmap antigo (REQ 057, REQ 035) no state.md novo; hifenizados, eles acusariam unknown-id ou, se esta pasta definir o mesmo número (ela define REQ-030, REQ-035 e REQ-057), apontariam em silêncio para um requisito local sem relação -> DEC-011
- SRC-01 vs SRC-02: o plano manda corrigir script-runner (40) para 41 na tabela da execução 1 (recontagem [R], dados fora do repositório) -> questão em aberto: E132 confere a recontagem antes de editar
- SRC-01 vs SRC-04: a pendência antiga diz cerca de US$ 15 a 16 e o relatório e o plano dizem US$ 15 a 17,5 (teto de cerca de US$ 22) -> questão em aberto: E132 migra com o texto corrigido do plano
<!-- /roadmap:conflicts -->
