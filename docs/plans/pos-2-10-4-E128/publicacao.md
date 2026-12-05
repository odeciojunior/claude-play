# Roteiro de publicação da productivity-tools 2.13.0

Card E128. Publicar, gastar e fazer login dependem do dono em pessoa (DEC-015, DEC-019, DEC-021): nenhum delegado avança `main`, cria tag, faz push, aprova gasto ou copia credencial sem a resposta dele.

## SHAs

| O que | SHA | Onde |
|---|---|---|
| `main` e `origin/main` hoje | `4dd5e51a` | publicado (2.12.0) |
| Candidata 2.13.0 | `cff3d7160b5f65f2abe9b14123789d5ecd48e270` | `release/pos-2.10.4` |
| Volta 2.13.1 (conteúdo da 2.12.0) | `fc990c1f3c91b764667ff1b37459ae5f63498238` | branch local `volta/productivity-tools-2.13.1`, filha da candidata |

Os commits de `release/pos-2.10.4` posteriores à candidata (este roteiro e os registros do roadmap) não entram nesta publicação: o avanço é para o SHA da candidata.

## Gates

G2 a G7 pelo `capture.mjs` no Linux (WSL) e G8, a suíte inteira, no Windows (Node 26.13.1). O `embed.mjs --check` nos cinco alvos, que o G5 canônico não cobre por inteiro, passou nos dois SHAs.

| SHA | G2 a G7 | G8 (Windows) |
|---|---|---|
| Candidata `cff3d716` | verdes; suíte no Linux 3623 testes, 3615 passam, 0 falhas, 8 pulados | 3623 testes, 3593 passam, 0 falhas, 30 pulados, 334 s |
| Volta `fc990c1f` | verdes; suíte no Linux 3437 testes, 3429 passam, 0 falhas, 8 pulados | 3437 testes, 3407 passam, 0 falhas, 30 pulados, 312 s |

A volta difere da 2.12.0 publicada, em `plugins`, `tools`, `.claude` e `README.md`, só no número da versão (`plugin.json`, tabela do `README.md` e o teste que a confere).

Revisões: revisão final da versão inteira (opus, esforço alto) sem bloqueio; os ajustes de texto que ela pediu entraram antes da candidata. Limites aceitos na DEC-051 (E125 sem os critérios 4 e 5) e na DEC-052 (a retomada de uma execução terminada em falha repete a revisão final).

## Ordem

O critério 1 do card pede o lote no candidato, e o risco do card é não publicar o corte que fizer cair achado importante. Por isso: gasto aprovado, lote na candidata, relatório com revisor opus delegado e só então a publicação.

## Lote pago (antes de publicar)

Precisa de uma DEC de gasto do dono e de um login autorizado numa configuração descartável (a DEC-040 não se estende a este card).

- Teto previsto no plano: US$ 18 no total, no máximo US$ 6 por execução, três válidas, uma por vez, nos parâmetros da DEC-055.
- Condições iguais às da [linha de base](../../reports/2026-12-04-E104-linha-de-base-2-10-4.md): arnês `tools/measure`, variante `parada-retomada`, `--model opus`, `--permission-mode bypassPermissions`, `--ratify between`, `--target-branch release/sandbox`, `superpowers 7.0.0` (commit `bb92a77741419a4ab5f06e711a283343f1ada0c3`), ambiente reconstruído com `env -i`, sem context-mode.
- Antes de gastar: entrada `E128` em `BATCHES` do `tools/measure/lote-gate.mjs` com teste, DEC de complemento citando o SHA da candidata e o teto, e o roteiro sem custo do E104 verde sobre a candidata.
- O relatório compara custo, contagens e achados com a base, lista cada meta da seção 7 do plano com valor medido ou "sem dado" e, antes de julgar o reaproveitamento da medida (E129), diz por execução se o campo `ratified` do agregado veio vazio.

## Publicar (depois do relatório, com autorização do dono)

Na raiz do repositório:

```bash
git fetch origin
git rev-parse --short origin/main        # esperado: 4dd5e51a; se for outro, pare
git ls-remote --tags origin 'refs/tags/productivity-tools--v2.13.0'   # esperado: nada
git switch main
git merge --ff-only cff3d7160b5f65f2abe9b14123789d5ecd48e270
git tag -a productivity-tools--v2.13.0 -m "productivity-tools 2.13.0" cff3d7160b5f65f2abe9b14123789d5ecd48e270
git push --atomic origin main refs/tags/productivity-tools--v2.13.0 refs/heads/volta/productivity-tools-2.13.1
git switch release/pos-2.10.4
```

O push publica também o histórico desde `4dd5e51a`. A varredura das linhas acrescentadas em cada commit achou um caminho local com o nome de usuário num commit intermediário do plano do E123, já corrigido no conteúdo final; nenhum nome de projeto privado e nenhuma linha de sessão.

## Atualizar e conferir

```bash
claude plugin marketplace update claude-play
claude plugin update productivity-tools@claude-play
ls ~/.claude/plugins/cache/claude-play/productivity-tools/2.13.0/
```

Depois, `/reload-plugins` ou reinicie, e confira que os agentes `workflow-step` e `workflow-reviewer` aparecem.

## Se precisar voltar

Só com autorização do dono. A volta avança `main`, nunca anda para trás:

```bash
git switch main
git merge --ff-only fc990c1f3c91b764667ff1b37459ae5f63498238
git push origin main
git switch release/pos-2.10.4
claude plugin marketplace update claude-play
claude plugin update productivity-tools@claude-play
```

O que muda para quem volta está em "Como voltar (volta 2.13.1)" na nota.

## Depois de publicar

- Registrar no roadmap a publicação, o cache conferido e o critério 3 do card (`roadmap-tracker`).
