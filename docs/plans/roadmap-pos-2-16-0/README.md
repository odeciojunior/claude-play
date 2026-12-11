# Roadmap Melhorias do plan-coordinator depois de uma semana real (productivity-tools 2.17.0) -- pasta de acompanhamento

Acompanhamento vivo do roadmap. Estratégia: `../2026-12-10-roadmap-pos-2-16-0.md`.

## Arquivos
| Arquivo | Natureza |
|---|---|
| `state.md` | Retrato sobrescrito: Agora, painel, bloqueios, pendências, em andamento |
| `decisions.md` | Decisões, só acrescenta |
| `log.md` | Eventos, só acrescenta, mais novo primeiro |
| `critical-path.md` | Grafo de dependências e próximos gates |
| `sources.md` | Inventário de fontes e conflitos |
| `requirements.md` | Requisitos e sua cobertura |
| `roadmap.config.json` | Caminhos, vocabulário, limites |

## Verificação
Rode `node <pasta-do-roadmap>/check-roadmap.mjs` (Node 18 ou mais novo). Sai com 1 em erros; avisos passam; saída 2 é falha inesperada (`ERROR internal`). Em CI use `--require-git` para que as conferências de git puladas falhem em vez de passar em silêncio.

## Quando atualizar
| Evento | Atualizar |
|---|---|
| Uma decisão é tomada | `decisions.md` primeiro, depois o que a usa |
| Uma peça ou passo fecha | `log.md` e o painel em `state.md` |
| Uma branch é integrada ou removida | "em andamento" em `state.md` e `log.md` |
| Um bloqueio abre ou fecha | `state.md` e `critical-path.md` |
| A lista "não fazer agora" muda | o bloco `donot` em `state.md` (só se a pasta tiver um) |
| Um pacote é publicado | o bloco `releases` em `state.md` e `log.md` |
| Uma peça ou fase termina | propor uma revisão da estratégia |
