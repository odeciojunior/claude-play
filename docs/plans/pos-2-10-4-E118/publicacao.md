# Roteiro de publicação da productivity-tools 2.11.0

Card E118. Todos os comandos abaixo são do dono (DEC-007, DEC-015, DEC-021): nenhum agente avança `main`, cria tag, faz push ou mexe em issue.

## SHAs

| O que | SHA | Onde |
|---|---|---|
| `main` e `origin/main` hoje | `51b2047a` | publicado (2.10.4) |
| Candidata 2.11.0 | `82c1935a8e696601691ffcaa867e5f9e432e592d` | `release/pos-2.10.4` |
| Volta 2.11.1 (conteúdo da 2.10.4) | `021e212b109c64877a54f3ffcb324195c49c0867` | branch local `volta/productivity-tools-2.11.1`, filha da candidata |

Os commits de `release/pos-2.10.4` posteriores à candidata (este roteiro e os registros do roadmap) não entram nesta publicação: o avanço é para o SHA da candidata.

## Gates

G2 a G7 pelo `pre-merge.mjs` no Linux (WSL) e G8, a suíte inteira, no Windows.

| SHA | G2 a G7 | G8 (Windows) |
|---|---|---|
| Candidata `82c1935a` | verdes; suíte no Linux 3399 testes, 3391 passam, 0 falhas | 3399 testes, 3369 passam, 0 falhas, 30 pulados |
| Volta `021e212b` | verdes; suíte no Linux 3363 testes, 3355 passam, 0 falhas | 3363 testes, 3361 passam, 0 falhas, 2 pulados |

Critérios do E118: AC1 a AC4 verdes (`roadmap-release.js` e `coordinator.js` idênticos aos da tag da 2.10.4; `discover --slice` igual; relatório de 2026-11-30 fora do git; sem nome privado nem caminho local nos relatórios novos). AC5 é a publicação abaixo.

## Antes de publicar

- O push de `main` publica também o histórico da `release/pos-2.10.4` desde `51b2047a`. Uma varredura das linhas adicionadas nesses commits, por uma lista de nomes de projetos privados, caminhos do usuário e e-mail, não achou ocorrência nova. O que já está público em `origin/main` continua lá (pendência do dono sobre o histórico).
- Nenhum lote pago mediu a 2.11.0. O E105 segue bloqueado (BLQ-2) e o E106, também (BLQ-1).

## Publicar

Na raiz do repositório:

```bash
git fetch origin
git rev-parse --short origin/main        # esperado: 51b2047a; se for outro, pare
git ls-remote --tags origin 'refs/tags/productivity-tools--v2.11.0'   # esperado: nada
git switch main
git merge --ff-only 82c1935a8e696601691ffcaa867e5f9e432e592d
git tag -a productivity-tools--v2.11.0 -m "productivity-tools 2.11.0" 82c1935a8e696601691ffcaa867e5f9e432e592d
git push --atomic origin main refs/tags/productivity-tools--v2.11.0 refs/heads/volta/productivity-tools-2.11.1
git switch release/pos-2.10.4
```

## Atualizar e conferir

```bash
claude plugin marketplace update claude-play
claude plugin update productivity-tools@claude-play
ls ~/.claude/plugins/cache/claude-play/productivity-tools/2.11.0/
```

Depois, `/reload-plugins` ou reinicie. A pasta da versão antiga permanece por 14 dias.

## Fechar as issues (DEC-004)

```bash
gh issue close 16 --comment "O suporte ao Antigravity (agy) foi removido na productivity-tools 2.11.0; a 2.10.4 é a última versão com ele. O gerador de pacote e a invocação do roadmap-release no agy deixam de ser trabalho deste plugin. Nota: docs/releases/2026-12-04-productivity-tools-2.11.0.md."
gh issue close 32 --comment "A parte que seguia aberta era o porte agy, removido na productivity-tools 2.11.0 (a 2.10.4 é a última versão com ele). O registro da decisão do dono no Claude Code foi tratado na 2.8.0 e na 2.9.0, como descrito acima."
```

## Se precisar voltar

Só com autorização sua. A volta avança `main`, nunca anda para trás:

```bash
git switch main
git merge --ff-only 021e212b109c64877a54f3ffcb324195c49c0867
git push origin main
git switch release/pos-2.10.4
claude plugin marketplace update claude-play
claude plugin update productivity-tools@claude-play
```

O que muda para quem volta está em "Como voltar (volta 2.11.1)" na nota. Depois de uma volta, a branch de release recebe `main` por um merge que mantém o conteúdo dela, e a publicação seguinte usa um número acima de 2.11.1.

## Depois de publicar

- Registrar no roadmap a publicação, o cache conferido e as issues fechadas (`roadmap-tracker`).
- Integrar a spec e o plano do E119 (branch `feat/pos-2-10-4-E119`, spec `18193f28`, plano `11ec15e4`) e implementar; nada disso antes da 2.11.0 publicada (DEC-022, DEC-034).
- Na primeira execução real da 2.11.0, medir se o comando com `< /dev/null` ainda casa com as regras de permissão em `acceptEdits`.
