# E105: sonda do prefixo de cache compartilhado

Pergunta: o segundo de dois agentes do mesmo tipo, lançados um depois do outro, lê do cache só parte do prefixo porque o retrato do git mudou entre eles?

Decisões que regem a sonda: **DEC-026** (teto de US$ 1, só `haiku`) e **DEC-040** (login numa configuração descartável por cópia só do token de acesso, sem o de renovação, autorizada pelo dono em pessoa e apagada ao fim).

## Conclusão

**O retrato do git é a causa.** Com um commit entre os dois agentes e a configuração padrão, o segundo agente leu do cache **83,8%** do contexto do primeiro, nas duas rodadas. Nos outros três braços (sem commit, e com `includeGitInstructions: false` com ou sem commit) a leitura foi de **100%**.

Soma das oito sessões: **US$ 0,0153**.

## Método

- Quatro braços, duas rodadas, oito sessões de `claude -p`, roteiro `tools/measure/sonda-e105-prefixo.md`. Cada sessão lança dois agentes em sequência num sandbox git próprio.
- CLI `2.1.336 (Claude Code)`, no WSL. Modelo `haiku`; nenhuma sessão teve divergência de modelo.
- Ambiente montado pela sonda por lista de permitidos, com `HOME` vazia e a configuração descartável; o lançador também rodou com ambiente reconstruído (`env -i`).
- Comando base de cada sessão, sem caminhos:

```
claude -p "<pedido>" --model haiku --setting-sources project,local --strict-mcp-config --tools Agent,Bash --allowedTools Agent "Bash(git commit:*)" --max-budget-usd 0.10 --output-format json
```

Nos braços `semgit`, a sessão recebe também `--settings` com `includeGitInstructions: false`.

- A primeira sessão foi o piloto que confere credencial, destino e formato. Os quatro sandboxes dos braços com commit ficaram com dois commits.
- Fração: `cacheRead` da primeira requisição do segundo agente (B) sobre a parte em cache da primeira requisição do primeiro (A), isto é, `cacheRead` mais as gravações de cache de A, sem os 2 tokens de entrada fora do cache (por isso o divisor é 2 tokens menor que a coluna "A contexto").

## Tabela

| Braço | Rodada | A `cacheRead` | A contexto | B `cacheRead` | B contexto | Fração | Intervalo (s) | Custo (US$) | Classe |
|---|---|---|---|---|---|---|---|---|---|
| `commit-git` | 1 | 0 | 5226 | 4378 | 5237 | 0,838 | 9,5 | 0,0027 | parcial |
| `sem-commit-git` | 1 | 4378 | 5230 | 5228 | 5230 | 1,000 | 2,9 | 0,0016 | compartilha |
| `commit-semgit` | 1 | 0 | 4516 | 4514 | 4516 | 1,000 | 4,2 | 0,0028 | compartilha |
| `sem-commit-semgit` | 1 | 4156 | 4519 | 4517 | 4519 | 1,000 | 5,5 | 0,0015 | compartilha |
| `sem-commit-semgit` | 2 | 4156 | 4519 | 4517 | 4519 | 1,000 | 2,8 | 0,0015 | compartilha |
| `commit-semgit` | 2 | 4156 | 4516 | 4514 | 4516 | 1,000 | 4,8 | 0,0017 | compartilha |
| `sem-commit-git` | 2 | 4869 | 5230 | 5228 | 5230 | 1,000 | 2,5 | 0,0015 | compartilha |
| `commit-git` | 2 | 4869 | 5227 | 4378 | 5236 | 0,838 | 3,7 | 0,0019 | parcial |

As oito linhas são válidas, na ordem em que as sessões rodaram.

## O que se lê dos números

- No braço com commit e retrato do git, B lê 4378 tokens do cache nas duas rodadas e grava o resto; sem commit, lê 5228 de 5230.
- Sem o retrato do git, o contexto do agente A fica cerca de 710 tokens menor (4516 a 4519 contra 5226 a 5230) e o commit deixa de afetar a leitura.
- Só a primeira sessão com o retrato do git (linha 1) e a primeira sem ele (linha 3) leram 0 do cache no agente A. As oito sessões rodaram em cerca de 75 s, dentro do TTL de 5 min, e o A das demais já encontra o prefixo gravado pelas sessões anteriores. Por isso a coluna "A `cacheRead`" depende da ordem; a fração do par não.

## Limites

- Oito sessões curtas, só `haiku`, agentes de um mesmo tipo. A sonda não mede quanto o prefixo frio custa numa entrega real, nem o efeito em `sonnet` ou `opus`.
- A perda observada é do segundo agente: cerca de 857 tokens gravados de novo no cache (857 e 856 nas duas rodadas), no contexto pequeno da sonda. Não foi medido como a fração se comporta num contexto de agente grande.
- Não foi medido o que um agente deixa de saber sem o retrato do git.

## Consequências

- O critério 3 do **E112** se aplica: o `operator.md` deve recomendar `includeGitInstructions: false` na sessão que lança o workflow.
- O critério 3 do **E124** se aplica: os passos mecânicos usam um tipo de agente só.
- O N12 deixa de depender fraco do N23 (**DEC-027**).
