# Roteiro de publicação da productivity-tools 2.12.0

Card E121. Publicar, gastar e fazer login dependem do dono em pessoa (DEC-015, DEC-019, DEC-021): nenhum delegado avança `main`, cria tag, faz push, aprova gasto ou copia credencial sem a resposta dele.

## SHAs

| O que | SHA | Onde |
|---|---|---|
| `main` e `origin/main` hoje | `82c1935a` | publicado (2.11.0) |
| Candidata 2.12.0 | `4dd5e51aa700f5c1491ac72a53b5d0a549840763` | `release/pos-2.10.4` |
| Volta 2.12.1 (conteúdo da 2.11.0) | `603c92e2eded62ac24494b2a3171b76ec5d06078` | branch local `volta/productivity-tools-2.12.1`, filha da candidata |

Os commits de `release/pos-2.10.4` posteriores à candidata (este roteiro e os registros do roadmap) não entram nesta publicação: o avanço é para o SHA da candidata.

## Gates

G2 a G7 pelo `pre-merge.mjs` no Linux (WSL) e G8, a suíte inteira, no Windows. O `embed.mjs --check` do `release-specplan.js`, que o G5 canônico não cobre, foi rodado à parte na candidata e passou.

| SHA | G2 a G7 | G8 (Windows) |
|---|---|---|
| Candidata `4dd5e51a` | verdes; suíte no Linux 3437 testes, 3429 passam, 0 falhas, 8 pulados | 3437 testes, 3407 passam, 0 falhas, 30 pulados |
| Volta `603c92e2` | verdes; suíte no Linux 3399 testes, 3391 passam, 0 falhas, 8 pulados | 3399 testes, 3369 passam, 0 falhas, 30 pulados |

A volta difere da 2.11.0 publicada, em `plugins`, `tools`, `.claude` e `README.md`, só em três arquivos: o número da versão no `plugin.json`, na tabela do `README.md` e no teste que a confere.

A revisão de publicação (opus, esforço alto) pediu mudanças na nota: criar a volta citada e dizer que o workflow filho fica visível. Os dois achados foram confirmados numa verificação adversarial e corrigidos antes da candidata.

## Antes de publicar

- O push de `main` publica também o histórico da `release/pos-2.10.4` desde `82c1935a`. Uma varredura das linhas adicionadas nesses commits, por uma lista de nomes de projetos privados, caminhos do usuário e e-mail, não achou ocorrência.
- A 2.12.0 nunca rodou no `Workflow` real. A primeira execução real é o cenário fixo, depois da publicação.

## Publicar

Na raiz do repositório:

```bash
git fetch origin
git rev-parse --short origin/main        # esperado: 82c1935a; se for outro, pare
git ls-remote --tags origin 'refs/tags/productivity-tools--v2.12.0'   # esperado: nada
git switch main
git merge --ff-only 4dd5e51aa700f5c1491ac72a53b5d0a549840763
git tag -a productivity-tools--v2.12.0 -m "productivity-tools 2.12.0" 4dd5e51aa700f5c1491ac72a53b5d0a549840763
git push --atomic origin main refs/tags/productivity-tools--v2.12.0 refs/heads/volta/productivity-tools-2.12.1
git switch release/pos-2.10.4
```

## Atualizar e conferir

```bash
claude plugin marketplace update claude-play
claude plugin update productivity-tools@claude-play
ls ~/.claude/plugins/cache/claude-play/productivity-tools/2.12.0/
```

Depois, `/reload-plugins` ou reinicie. A pasta da versão antiga permanece por 14 dias.

## Cenário fixo (depois de publicar)

Precisa de uma DEC de gasto do dono e de uma configuração descartável do Claude Code autenticada.

- Teto: US$ 12 no total e US$ 6 por execução, com `--max-budget-usd`; uma ou duas execuções válidas.
- Condições iguais às da [linha de base](../../reports/2026-12-04-E104-linha-de-base-2-10-4.md): arnês `tools/measure`, variante `parada-retomada`, `--model opus`, `--permission-mode bypassPermissions`, `--ratify between`, `--target-branch release/sandbox`, `superpowers 7.0.0` (commit `bb92a77741419a4ab5f06e711a283343f1ada0c3`), ambiente reconstruído com `env -i`, sem context-mode.
- Alvo medido: o commit da tag `productivity-tools--v2.12.0`.
- Antes de gastar: o roteiro sem custo do E104 sobre o commit da tag.
- Base: 3 válidas, US$ 12,254656 no total, média de US$ 4,08 por execução. Limite do critério: até 5% acima.
- O relatório lista cada meta da seção 7 do plano com valor medido ou "sem dado", e vai a um revisor opus delegado (AC2 e AC3).

## Se precisar voltar

Só com autorização do dono. A volta avança `main`, nunca anda para trás:

```bash
git switch main
git merge --ff-only 603c92e2eded62ac24494b2a3171b76ec5d06078
git push origin main
git switch release/pos-2.10.4
claude plugin marketplace update claude-play
claude plugin update productivity-tools@claude-play
```

O que muda para quem volta está em "Como voltar (volta 2.12.1)" na nota. Depois de uma volta, a branch de release recebe `main` por um merge que mantém o conteúdo dela, e a publicação seguinte usa um número acima de 2.12.1.

## Depois de publicar

- Registrar no roadmap a publicação e o cache conferido (`roadmap-tracker`).
- Rodar o cenário fixo e escrever o relatório.
- E122 a E129 dependem do E121.
