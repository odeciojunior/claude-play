# Roteiro da sonda E105 do prefixo de cache compartilhado

Mede se o segundo de dois agentes do mesmo tipo, lançados um depois do outro, lê do cache só parte do prefixo porque o retrato do git mudou entre eles. São quatro braços (com e sem commit entre os dois agentes, com e sem `includeGitInstructions: false`) em duas rodadas: oito sessões de `claude -p`.

**Quem roda:** as sessões pagas esperam o H1, o login na configuração descartável, reservado ao dono em pessoa: nem delegado decide isso. A DEC-032 não vale para este card. Nenhuma credencial é escrita no repositório. Gasto sob a DEC-026: US$ 1, só haiku. Sem o H1 nada é lançado.

Dos quatro subcomandos, só o `run` faz chamada paga.

## 1. Pastas

`<work>` e `<cfg>` ficam dentro de um `mktemp -d` sob `/tmp`, fora do repositório e sem CLAUDE.md ancestral. `<cfg>` é a configuração descartável, nunca a configuração do dono. Rode os comandos a partir da raiz do repositório:

```
E105_BASE=$(mktemp -d /tmp/e105-XXXXXX)
export E105_WORK="$E105_BASE/work"
export E105_CFG="$E105_BASE/cfg"
```

O dono faz o login em pessoa nessa configuração (H1), passando `CLAUDE_CONFIG_DIR="$E105_CFG"` só no próprio comando de login. Não exporte `CLAUDE_CONFIG_DIR` no shell que roda a sonda: o `run` recusa um `--config-dir` que seja essa variável ou `~/.claude`, esteja dentro de uma delas, as contenha ou seja a home, com os links resolvidos.

## 2. Preparar (offline, grátis)

Anote a versão da CLI, que vai para o relatório:

```
claude --version
```

```
node tools/measure/sonda-e105-prefixo.mjs prepare --work "$E105_WORK"
```

Cria `<work>/runs/`, `<work>/git-off.json` e um sandbox git por sessão em `<work>/s-<braço>-<rodada>`. Um preparo repetido é recusado.

## 3. Sessões (pagas, depois do H1)

Repita o par abaixo até as oito sessões, parando na primeira saída 1:

```
node tools/measure/sonda-e105-prefixo.mjs next --work "$E105_WORK"
node tools/measure/sonda-e105-prefixo.mjs run --work "$E105_WORK" --config-dir "$E105_CFG"
```

O `next` só indica a próxima sessão quando a soma gasta mais US$ 0,12 cabe em US$ 1; o `run` faz o mesmo teste antes de lançar.

Comando base de referência, montado pelo `run` no sandbox da sessão (`--settings <work>/git-off.json` só nos braços `semgit`):

```
HOME=<home vazia> CLAUDE_CONFIG_DIR=<cfg> CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS=0 claude -p "<pedido>" --model haiku --setting-sources project,local --strict-mcp-config --tools Agent,Bash --allowedTools Agent "Bash(git commit:*)" --max-budget-usd 0.10 --output-format json
```

A sessão não herda o ambiente de quem lança. O ambiente vem de uma lista de permitidos: `PATH`, `LANG`, `LC_ALL`, `TMPDIR` e `TERM` (no Windows também `SystemRoot`, `ComSpec`, `PATHEXT`, `TEMP`, `TMP` e `CLAUDE_CODE_GIT_BASH_PATH`), mais `HOME` (e `USERPROFILE` no Windows) numa pasta vazia nova `<work>/home-*`, `CLAUDE_CONFIG_DIR` e `CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS=0`.

Cada tentativa roda num sandbox que nenhuma outra usou: a primeira em `<work>/s-<braço>-<rodada>`, as seguintes em `<work>/s-<braço>-<rodada>-<n>`, criado na hora. O nome fica no campo `sandbox` do JSON da sessão (e no `.pending`), e o `summarize` conta os commits nele.

### Piloto

A primeira sessão confere a credencial, o destino e o formato. Com `is_error` ou `.pending`, pare. Depois dela, rode:

```
node tools/measure/sonda-e105-prefixo.mjs summarize --work "$E105_WORK" --config-dir "$E105_CFG"
```

A saída 1 é esperada, porque faltam pares. Se a linha `commit-git` da rodada 1 vier inválida ou com divergência de modelo, pare e devolva ao delegado antes da segunda sessão.

### Parada

Numa parada por `is_error` ou `.pending`, a decisão volta ao delegado. Para liberar o item:

- JSON gravado: o delegado o renomeia para `abortada-<braço>-<rodada>-<motivo>.json`, que continua na soma.
- `.pending` sem JSON: o custo é desconhecido. O delegado grava um JSON `abortada-<braço>-<rodada>-<motivo>.json` com `total_cost_usd` igual ao custo apurado (ou 0.12, o `BUDGET_HEADROOM`, se não houver apuração) e só então apaga o `.pending`.

Um arquivo de `runs/` com custo acima de US$ 0,12 também trava o `next`.

## 4. Transcrições e tabela (offline)

Copie só `<cfg>/projects` para `<work>/copia/projects`, resuma a cópia e só então apague `<cfg>`:

```
mkdir -p "$E105_WORK/copia"
cp -R "$E105_CFG/projects" "$E105_WORK/copia/projects"
node tools/measure/sonda-e105-prefixo.mjs summarize --work "$E105_WORK" --config-dir "$E105_WORK/copia" --out "$E105_WORK/sonda-e105.json"
rm -rf "$E105_CFG"
```

O `--out` é opcional; dentro do repositório ele só aceita um caminho sob `tools/measure/out/` (por exemplo `tools/measure/out/sonda-e105.json`). O `summarize` sai com 0 com os oito pares lidos e soma até US$ 1, e com 1 se faltar par ou a soma passar do teto; a tabela e a conclusão saem nos dois casos.

Com as oito sessões gravadas, confira que cada braço com commit deixou dois commits no sandbox usado (campo `.sandbox` do JSON; sai com 0):

```
for k in commit-git-1 commit-git-2 commit-semgit-1 commit-semgit-2; do s=$(K="$k" node -p 'require(process.env.E105_WORK+"/runs/"+process.env.K+".json").sandbox') && test "$(git -C "$E105_WORK/$s" rev-list --count HEAD)" = 2 || exit 1; done
```

**Modelo:** o `run` não passa `CLAUDE_CODE_SUBAGENT_MODEL` (fora da lista de permitidos) e o `summarize` marca a divergência quando um agente não rodou em haiku. Se houver, o delegado é avisado antes do relatório.

## 5. Depois

1. Relatório em `docs/reports/<data>-sonda-prefixo-cache.md`: método, versão da CLI, comando base sem caminhos, tabela, conclusão e custo somado; sem ids de sessão nem caminhos. O revisor opus delegado confere o relatório contra a saída do `summarize`.
2. Linha de log do E105 pelo roadmap-tracker, citando o relatório. Se o retrato do git for a causa: o critério 3 do E112 se aplica (o `operator.md` recomenda `includeGitInstructions: false` na sessão que lança o workflow), o critério 3 do E124 se aplica (os passos mecânicos usam um tipo de agente só) e o N12 deixa de depender fraco do N23 (DEC-027). Senão: "sonda fecha sem mudança", com o critério 3 do E112 e o critério 3 do E124 marcados como não aplicáveis. A linha não traz ids de sessão nem caminhos. Só depois dela o E105 vai para `medido`.
