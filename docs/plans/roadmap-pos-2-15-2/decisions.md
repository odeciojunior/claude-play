# Decisões

<!-- roadmap:decisions -->
| ID | Data | Entregável | Decisão | Alternativa descartada | Contradiz | Revisitar quando | Origem | Status |
|---|---|---|---|---|---|---|---|---|
| DEC-001 | 2026-12-07 | - | Regra de entrada padrão dos agentes: Manter a regra e mudar só a forma: heredoc e pipe vão agrupados; nunca anexar o redirecionamento depois deles. | Remover a regra | - | depois de medir a entrada padrão no Windows e em subagente | delegado ao opus (regra do dono de 2026-12-03) | vigente |
| DEC-002 | 2026-12-07 | - | Critério que lê a pasta do roadmap: Erro evidence-roadmap-folder quando a evidência executável lê state.md, log.md ou decisions.md; o checador da pasta continua aceito. | Aviso; casar qualquer arquivo da pasta | - | se um critério legítimo for recusado | delegado ao opus (regra do dono de 2026-12-03) | vigente |
| DEC-003 | 2026-12-07 | - | Origem obrigatória ao rejeitar ou emendar: --origin obrigatório em reject e ratify --amend. Substitui o que DEC 152 e DEC 200 de roadmap-evolucao-skills fixam como origem user. | Opcional com padrão user | - | se uma chamada automática passar a usar esses comandos | delegado ao opus (regra do dono de 2026-12-03) | vigente |
| DEC-004 | 2026-12-07 | - | Autonomia do executor: O executor decide pela opção recomendada e grava DEC pendente; o que pediria o dono vai ao opus. Portões, tetos, roteamento, histórico, gasto, push, tag e publicação ficam com o dono em pessoa. | Parar a cada escolha | - | se o dono mudar a regra | regra do dono de 2026-12-03; reservas da DEC 009 de roadmap-pos-2-15-0 | vigente |
| DEC-005 | 2026-12-07 | - | Branch de release desta versão: release/pos-2.15.2, criada da main; as entregas integram nela. | Reutilizar release/pos-2.15.0 | - | não se aplica | convenção do repositório e SRC-01 | vigente |
| DEC-006 | 2026-12-07 | - | Restrições desta versão: Sem medição paga; coordinator.js intocado e tetos mantidos; G8 só em sessão no Windows; portões G2 a G7 como em SRC-05, com os 5 alvos do embed. | Medir com gasto; subir teto | - | na versão seguinte | SRC-01 e SRC-05 | vigente |
| DEC-007 | 2026-12-07 | - | Braço plan-fix não muda: A proibição do E145 entra fora do trecho copiado no braço plan-fix; o braço e o hash fixado ficam como estão, como manda a DEC 310 de roadmap-evolucao-skills. | Reescrever o braço e o hash | - | se uma nova medição da classe plano for aprovada | planejador, seguindo a DEC 310 de roadmap-evolucao-skills | vigente |
<!-- /roadmap:decisions -->
