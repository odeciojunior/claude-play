# Fontes

<!-- roadmap:sources -->
| ID | Fonte | O que é | Lida em | Confiabilidade |
|---|---|---|---|---|
| SRC-01 | `pedido do usuário na conversa (2026-12-04)` | abrir o roadmap do plano pós-2.10.4, com a remoção do agy como primeiro card; os dois defeitos do health-report.sh podem entrar | 2026-12-04 | dono, primária |
| SRC-02 | `docs/plans/2026-12-03-plano-release-pos-2-10-4.md` | plano do próximo release: linha de base, entregas candidatas N00 a N26 e I1 a I6, publicações, metas, riscos e decisões D1 a D13 | 2026-12-04 | revisado em duas rodadas, 2026-12-04; base a12dbee |
| SRC-03 | `docs/plans/roadmap-pos-2-8-0/{state.md,decisions.md} e docs/plans/2026-11-30-roadmap-pos-2-8-0.md` | pendências deixadas, decisões vigentes citadas pelo plano e gates do roadmap anterior | 2026-12-04 | registro do roadmap anterior, estratégia v1.12; leitura parcial: pending, DECs citadas e gates |
| SRC-04 | `execução de health-report.sh --full e --check-services no WSL, productivity-tools 2.10.4, main 51b2047 (2026-12-04)` | dois defeitos de exibição na seção WSL: Windows Drives (linha 242) e versão do WSL com letras espaçadas, porque wsl.exe emite UTF-16LE (conferido com od na mesma data); o wslinfo --version, nativo, devolveu só o número da versão, 3.0.5.0 | 2026-12-04 | medição direta desta data |
| SRC-05 | `G7 e G8 rodados a partir do WSL sobre 51b2047 (2026-12-04)` | linhas de base do gate em contêiner e da suíte no Windows, e sonda do transporte do SHA candidato sem remoto | 2026-12-04 | medição direta desta data |
| SRC-06 | `docs/reports/2026-12-04-E104-linha-de-base-2-10-4.md` | relatório do lote pago da linha de base da 2.10.4 no cenário fixo; apura por que a reutilização do entregável 102 do roadmap anterior não aparece na retomada | 2026-12-04 | medição direta desta data; revisado pelo delegado opus |
<!-- /roadmap:sources -->

## Conflitos

<!-- roadmap:conflicts -->
- SRC-03 (decisão 056 do pós-2.8.0: a divisão é o primeiro card do próximo roadmap) vs SRC-01/SRC-02 (remoção do agy como primeiro card) -> DEC-020
- SRC-03 (pendência: porte agy só com pedido do dono) vs SRC-02 (remover o porte agy) -> DEC-002
- SRC-02 (G1 no Windows hoje 1.465 a 1.713 s) vs SRC-03 (344 s em e08340c) -> remedido em 2026-12-04: 361 s (SRC-05); vale a medida mais nova
<!-- /roadmap:conflicts -->
