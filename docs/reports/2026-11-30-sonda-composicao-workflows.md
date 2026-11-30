# Sonda: composição de workflows com `workflow()`

Data: 2026-11-30. Claude Code 2.1.332. Pendência P23 (dividir ou não `roadmap-release.js`). Autorização do dono para a sonda paga, com teto de US$ 2,00 fixado pelo orquestrador.

## Veredito

**A divisão é viável com condições.** Os seis critérios de viabilidade (perguntas 1 a 6) passaram sem ajuste. Um workflow de plugin lançado pelo nome chama outro do mesmo plugin com `workflow('<plugin>:<meta.name>', args)`. O filho herda a permissão do pai, `args` e o retorno passam intactos e as falhas chegam ao pai como exceção que ele pode capturar. A retomada aproveita o cache das chamadas do filho, e os agentes do filho entram no mesmo journal do pai. O limite de 524.288 bytes vale por arquivo.

As condições vêm do desenho, não de falhas do runtime:

- o aninhamento tem um nível só;
- todo filho fica exposto ao usuário como workflow lançável, comando de barra e skill, e o plugin não tem como esconder;
- os filhos não compartilham código, porque não há `import`;
- o porte agy não foi sondado.

## Método

- Plugin descartável `sonda` (workflows `parent`, `child`, `child-hidden`, `imp`, um `wf-extra/hidden.js` fora do manifesto e a skill `launch` com `allowed-tools: Workflow(sonda:parent)`), mais um plugin `sonda-size` para a pergunta 8. Tudo num diretório temporário fora de qualquer repositório, carregado com `--plugin-dir`. Nada foi instalado e nenhuma configuração foi alterada.
- Cada sessão rodou pelo script `run.mjs` da pasta da sonda, com este comando base:
  `CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS=0 claude -p "<prompt>" --plugin-dir <plugin> --model haiku --setting-sources project,local --strict-mcp-config --permission-mode manual --tools Workflow --max-budget-usd <0,15 a 0,4> --output-format stream-json --verbose [--allowedTools ...] [--session-id|--resume ...]`
- `--setting-sources project,local` deixa de fora as configurações do usuário, que trazem `defaultMode: auto` e mudariam a medição de permissão. `--permission-mode manual` é o modo padrão. `--tools Workflow` restringe a sessão condutora à ferramenta medida e corta o custo do prompt de sistema. **Nenhum passo usou `bypassPermissions`**: a permissão foi medida no modo padrão em todas as sessões.
- Condutor e agentes da sonda rodaram em haiku (`claude-haiku-5-5`), com agentes de esforço `low` e prompt de uma linha ("responda uma palavra aleatória de 6 letras"). Uma palavra nova indica chamada ao vivo, e a mesma palavra indica cache. A marca `cached` do progresso e o journal confirmam a leitura.
- Evidência: o `stream-json` de cada sessão em `logs/<rótulo>.jsonl`, o comando em `logs/<rótulo>.cmd.json`, o registro da execução em `~/.claude/projects/<pasta codificada>/<sessão>/workflows/wf_*.json` e o journal em `.../subagents/workflows/wf_*/journal.jsonl`.
- Custo: `total_cost_usd` da última linha `result` de cada sessão, somado em `costs.json` antes de cada nova sessão. O `modelUsage` do resultado inclui os tokens dos agentes do workflow. Por exemplo, s6 (3 agentes, 13.329 tokens no workflow) somou cerca de 13 mil tokens a mais que s10 (nenhum agente). O valor é preço de lista (`costBasis: list`).

## Critérios de aprovação (perguntas 1 a 6)

Desvio de processo, declarado: os critérios foram fixados no plano de trabalho antes da primeira sessão, mas só foram escritos neste arquivo depois das execuções, porque o relatório inteiro foi escrito no fim. O texto abaixo é o que foi aplicado, sem ajuste ao resultado.

1. **Nome**: passa se um workflow de plugin lançado pelo nome conclui uma chamada `workflow()` a outro workflow do mesmo plugin e recebe o retorno, com alguma forma de nome estável. Falha se nenhuma forma funcionar.
2. **Permissão**: passa se, em headless no modo padrão, liberar só o pai (por regra `--allowedTools` ou por `allowed-tools` de skill que cite só o pai) basta para o filho rodar, sem regra extra e sem negação. Fica viável com condição se o filho exigir regra própria, porque isso mexe em `allowed-tools` e na exceção DEC-049. Falha se o filho não puder rodar no modo padrão.
3. **Dados**: passa se objetos aninhados, texto não ASCII e cadeias de 100 KB ou mais fazem ida e volta idênticos, comparados por `JSON.stringify`.
4. **Falha no filho**: passa se `throw`, agente nulo e nome inexistente chegam ao pai como exceção capturável ou como valor nulo, com a mensagem preservada, sem derrubar o pai quando ele captura.
5. **Retomada**: passa se `resumeFromRunId` com lançamento pelo nome devolve do cache as chamadas do filho quando nada mudou, e se mudar só o filho ou só o pai invalida a partir da primeira chamada alterada, como num arquivo único. Falha se as chamadas do filho nunca voltam do cache.
6. **Journal**: passa se os agentes do filho aparecem no journal e no progresso da mesma execução, com rótulo e fase identificáveis, de modo que dê para contar as chamadas de agente pelo journal como hoje.

Resultado: **1, 2, 3, 4, 5 e 6 passam.**

## Resultados por pergunta

### 1. Chamar um irmão pelo nome: sim, com `<plugin>:<meta.name>`

Sessão s2b: pai `sonda:parent` lançado pelo nome, só ele liberado.

| Forma | Resultado |
|---|---|
| `'sonda:child'` | ok, devolveu `version: "v1"` |
| `'child'`, `'sonda/child'`, `'plugin:sonda:child'` | `workflow('child'): no workflow with that name. Available: deep-research, sonda:parent, sonda:child, sonda:child-hidden, sonda:imp` |
| `{scriptPath: <arquivo do plugin>}` | `scriptPath must be a script path this tool returned, or a file you can already read (the working directory or a directory you have added)` |

O nome é o mesmo do registro usado no lançamento pelo nome (`productivity-tools:<meta.name>` no caso real). `{scriptPath}` também não serve para arquivos do plugin: o cache do plugin não é legível no modo padrão (operator.md), e a sessão com `--tools Workflow` nem podia ler.

### 2. Permissão: o filho não passa por checagem própria

- s1, sem regra nenhuma: a chamada do pai é negada com `permission_denied` e a mensagem `Review dynamic workflow before running`. Em headless, a aprovação que o modo padrão pediria vira negação.
- s2b e s5, com `--allowedTools "Workflow(sonda:parent)"` apenas: o filho rodou (`sonda:child`, 4 filhos em s5, 6 agentes) e `permission_denials` veio vazio.
- s3, prompt `/sonda:launch` sem `--allowedTools`: a skill com `allowed-tools: Workflow(sonda:parent)` lançou o pai, e o filho rodou (`{"child":{"ok":true,"version":"v1","echo":{"ping":1}}}`).
- s4, com `--allowedTools "Workflow(sonda:parent)" --disallowedTools "Workflow(sonda:child)"`: o lançamento direto do filho foi negado (`Workflow sonda:child blocked by permission rules`), mas o mesmo filho chamado pelo pai rodou. **A chamada `workflow()` dentro do pai não passa pelas regras de permissão do filho, nem pelas de negação.**
- Conclusão: o `allowed-tools` da skill continua com uma entrada só, a do pai (`Workflow(productivity-tools:release-workflow)`), e a exceção DEC-049 não muda. Um diálogo de aprovação próprio do filho na interface interativa **não foi observado diretamente** (só houve sessões headless). A inferência de que não existe vem de s4: nem uma regra de negação explícita foi aplicada ao filho.

### 3. `args` e retorno: intactos

s2b, carga com objeto aninhado (`[null, true, false, 0, -1.5, 1e21]`, `{}`, `[]`), texto `ação, coração, ñ, 中文, 😀, "aspas" \ barra`, quebra de linha, tab e `\u0000`, e uma cadeia de 200.000 caracteres. O filho devolveu tudo e mais 200.000 caracteres próprios:

`"roundtrip":{"echoEqual":true,"echoBigLen":200000,"backBigLen":200000,"unicodeOk":true,...,"argsType":"object"}`

Sem `args`, o filho recebe `typeof args === "undefined"`. Com uma cadeia, recebe `"string"`: o valor passa como veio, sem conversão.

### 4. Falhas no filho

| Caso | O que o pai recebe (s2b, s5, s11) |
|---|---|
| `throw` no filho, com `try` no pai | `Error` com `message` intacta (`erro-proposital-do-filho: ação`), chaves `name, message, stack, toString` |
| `throw` sem captura no pai | a execução inteira termina `failed`. O condutor recebe `Dynamic workflow "..." failed: Error: erro-proposital-do-filho: ação at <anonymous> (workflow.js:4:22) ...`, e a pilha não diz de qual arquivo veio |
| nome inexistente | exceção `workflow('sonda:nao-existe'): no workflow with that name. Available: ...` |
| erro de sintaxe no filho (`import` estático em `imp.js`) | exceção `workflow('sonda:imp'): SyntaxError: Unexpected identifier 'fs'...`, só no momento da chamada. O filho aparece no registro mesmo assim |
| agente do filho com erro terminal de API (modelo inexistente, 404) | `agent()` devolve `null` e o filho segue (`{"badModelResult":"null"}`). O journal grava `{"type":"failed"}` |
| filho que lança dentro de `parallel()` | o item vira `null` e os irmãos seguem: `PAR=[null,{"version":"v2",...},null]` (com nome inexistente no 3º item) |
| filho que lança dentro de `pipeline()` | o item vira `null` e pula os estágios seguintes: `PIP=[null,"v2"]` |

Um agente que devolve `null` por o usuário pular não foi provocado. A sonda provocou o caso de erro terminal, que o runtime trata do mesmo jeito.

### 5. Retomada na mesma sessão

Sessões s6 a s9 numa mesma conversa (`--session-id`, depois `--resume`), com o script `cache`: agente do pai A, depois filho com agente B, depois agente do pai C. A chamada foi `{"name":"sonda:parent","args":{"test":"cache"},"resumeFromRunId":"wf_..."}`, **pelo nome, sem `scriptPath`, e aceita**. A retomada reaproveita o mesmo runId.

| Sessão | Mudança antes | A (pai) | B (filho) | C (pai) | Tokens do workflow |
|---|---|---|---|---|---|
| s6, execução 1 | nenhuma | ponder | anchor | rhythm | 13.329 |
| s7, retomada | nenhuma | cache | cache | cache | 0 |
| s8, retomada | prompt do filho (`v1`→`v2`) | cache | **pebble** | **thrive** (prompt igual, roda de novo) | 8.890 |
| s9, retomada | só o prompt de C no pai | cache | cache (pebble) | **garden** | 4.444 |

Cada retomada relê o arquivo do plugin no disco (novo processo com `--plugin-dir`). A chave de cache do journal (`v2:<hash>`) depende da posição: C, com prompt idêntico, ganhou chave nova em s8 porque veio depois de uma chamada alterada. É a mesma regra do arquivo único: tudo a partir da primeira chamada alterada roda ao vivo. O limite conhecido em operator.md continua: o `runToken` vai na primeira chamada de agente, e por isso a retomada do roadmap-release não aproveita cache em nenhum caso. Dividir em filhos não muda isso.

### 6. Journal e progresso

- Há um journal só por execução (`subagents/workflows/wf_<id>/journal.jsonl`). As entradas do filho ficam ali, com `label` original e `phase: "▸ sonda:child"`. Chamadas repetidas do mesmo filho ganham sufixo na fase: `▸ sonda:child #2`, `#3`, `#4`. O runId é o do pai, e o filho não tem runId, arquivo de script persistido nem journal próprios.
- O progresso (`task_progress` no `stream-json`) mostra o grupo como `{"type":"workflow_phase","title":"▸ sonda:child","kind":"child"}`, e cada agente traz `label`, `phaseTitle`, `agentId`, `model`, `tokens` e `cached`.
- O registro da execução (`workflows/wf_<id>.json`) soma os agentes do filho em `agentCount` (6 em s5) e em `totalTokens` (22.218), e grava em `logs` linhas como `▸ running dynamic workflow sonda:child` e `▸ sonda:child failed: ...`.
- Contagem: `tools/measure/run-batch.mjs` lê os `journal.jsonl` de `wf_*` e procura entradas por rótulo, o que continua funcionando. Duas cautelas: o rótulo não ganha prefixo do filho (dois filhos com o mesmo rótulo colidem, como `filho-B` em s5, onde só a fase distingue), e a retomada acrescenta linhas ao mesmo journal (s8 tem A, B e C da execução 1 seguidos de B e C novos). Isso já acontece hoje com retomada.

### 7. Aninhamento, `parallel()`, concorrência e orçamento

- Neto: o filho que chama `workflow()` recebe `workflow() cannot be called from within a child workflow — nesting is limited to one level. Inline the inner script or call its agents directly.` (s2b), como diz a referência.
- Filhos em `parallel()` funcionam: em s5, `filho-B-1` e `filho-B-2` começaram juntos e terminaram em ordem trocada.
- Orçamento: `budget.spent()` é um contador único. O filho viu 293, e o pai, logo depois do filho, também 293 (antes: 87). Os filhos em paralelo viram 303 e 307, e o pai depois 307. `budget.total` foi `null` (sem diretiva "+N").
- **Limite de concorrência compartilhado: não verificado.** Saturar o limite (min(16, CPUs − 2) = 16 nesta máquina) exigiria mais de 16 agentes simultâneos. Fica a afirmação da referência.

### 8. Limite de tamanho e exposição do filho

- s10, plugin `sonda-size` com `p.js` (361 bytes) chamando `big-ok.js` (524.288 bytes), `big-over.js` (524.289 bytes) e `pad.js` (524.000 bytes), cerca de 1,57 MB no plugin: `big-ok` e `pad` rodaram, e `big-over` deu `no workflow with that name. Available: deep-research, sonda-size:p, sonda-size:small, sonda-size:big-ok, sonda-size:pad`. **O limite vale por arquivo**, e o total do plugin não conta. Pai pequeno com filho grande carrega. O sintoma do filho acima do limite é o mesmo do E8 (some do registro), mas aparece só quando o pai chama o filho, no meio da execução, e não no lançamento.
- Exposição: o filho entra no registro (`Available:`) e, no evento `init`, nas listas `slash_commands` e `skills` (`"sonda:parent","sonda:child","sonda:child-hidden","sonda:imp","sonda:launch"`). Logo, é lançável pelo usuário e aparece para o modelo como skill, com custo na listagem de skills de toda sessão com o plugin.
- Impedir: uma chave `hidden: true` no `meta` não teve efeito: `sonda:child-hidden` continuou listado e rodou. Um arquivo fora de `workflows` no `plugin.json` não é chamável (`sonda:hidden` → `no workflow with that name`). O lançamento direto só é bloqueado por regra de negação do usuário (s4), e ela não afeta a chamada pelo pai. O plugin não tem mecanismo próprio para esconder um filho. O que resta é uma guarda nos `args` (exigir um marcador que só o pai passa) e uma descrição que desencoraje o uso direto, como a da `coordinator-workflow`, que já diz "never call it directly".

### 9. `import`, `require` e arquivos: continuam ausentes

- `import('fs')` dinâmico dentro de `try`: o script inteiro é recusado no lançamento, antes de rodar, com `Workflow script has a syntax error and was not launched: SyntaxError: import() is not available in workflow scripts.` (s2).
- `import` estático no topo: o arquivo entra no registro, mas a chamada falha com `SyntaxError: Unexpected identifier 'fs'` (s2b).
- `typeof require`, `typeof process` e `typeof fetch` dão `"undefined"`, e `require('fs')` lança `require is not defined`. As chaves de `globalThis` são `log, phase, console, budget, setTimeout, clearTimeout, Date, agent, parallel, pipeline, workflow, args`. A decisão 058 continua valendo.

### 10. Tamanho do script e custo da sessão que lança pelo nome: sem efeito medido

Mesmo plugin, mesmo prompt, duas rodadas alternadas:

| Sessão | Script | Custo (US$) | Tokens de entrada (cache criado + lido) |
|---|---|---|---|
| q10-small-1 | 134 bytes | 0,00170 | 50.471 |
| q10-big-ok-1 | 524.288 bytes | 0,00179 | 50.679 |
| q10-small-2 | 134 bytes | 0,00109 | 50.691 |
| q10-big-ok-2 | 524.288 bytes | 0,00107 | 50.652 |

A diferença fica no ruído da resposta do modelo, e o script não entra no contexto da sessão. Ele aparece inteiro no evento `task_started` do `stream-json` (campo `prompt`, 524.288 bytes) e é copiado duas vezes para a pasta da sessão a cada lançamento (`workflows/scripts/<nome>-wf_*.js` e o campo `script` de `wf_*.json`). Isso custa disco e saída, não tokens. Os filhos não são copiados.

## Custo

| Sessão | O que mediu | US$ |
|---|---|---|
| s1-sem-regra | Q2, negação sem regra | 0,00340 |
| s2-names-so-pai | Q9, `import()` recusado | 0,00130 |
| s2b-names-so-pai | Q1, Q3, Q4, Q7 (neto), Q8 (oculto), Q9 | 0,00217 |
| s3-skill-allowed-tools | Q2, skill | 0,00176 |
| s4-deny-child | Q2 e Q8, negação do filho | 0,00237 |
| s5-agents | Q4 (agente nulo), Q6, Q7 | 0,00313 |
| s6-cache-run1 | Q5 | 0,00203 |
| s7-cache-resume-igual | Q5 | 0,00329 |
| s8-cache-resume-filho-mudou | Q5 | 0,00534 |
| s9-cache-resume-pai-mudou | Q5 | 0,00697 |
| s10-size-pai-pequeno | Q8, tamanho | 0,00191 |
| q10-small-1, q10-big-ok-1, q10-small-2, q10-big-ok-2 | Q10 | 0,00565 |
| s11-falhas | Q4, `parallel`/`pipeline`/sem captura | 0,00229 |
| **Total (16 sessões)** | | **0,0416** |

Bem abaixo do teto de US$ 2,00. Duas razões: `--tools Workflow` reduziu o prompt da sessão condutora para cerca de 50 mil tokens, quase todos lidos do cache, e os agentes da sonda eram de uma palavra em haiku.

## Implicações para a opção de sub-workflows (P23)

- **O que a divisão resolve**: o teto de 524.288 bytes passa a valer por arquivo, e o pai de hoje (282.103 bytes) poderia virar um orquestrador pequeno com filhos por estágio. A sessão que lança não fica mais cara com o tamanho. A permissão e a skill não mudam.
- **Um nível só**: o pai é o único que pode chamar filhos. Um estágio que hoje chama outro estágio (por exemplo, a revisão chamando a correção) teria de ficar no mesmo filho ou voltar ao pai, e o pai acaba concentrando o fluxo.
- **Sem código compartilhado**: sem `import`, cada filho precisa da sua cópia dos auxiliares (esquemas, `runPrompt`, rótulos, tratamento de retentativa). A soma dos arquivos tende a crescer, e cada cópia pode divergir. Exigiria um passo de montagem que injete os auxiliares em cada filho, como `embed.mjs` faz com `lib/`, mais um teste que confira as cópias.
- **Estado entre arquivos**: tudo que o filho precisa vai em `args` e volta no retorno. A sonda mostrou que dá para passar 200 KB intactos, mas `config`, `runToken`, a seleção e o estado de retomada viram contrato entre arquivos, que precisa de teste próprio.
- **Exposição**: cada filho aparece como `/productivity-tools:<filho>`, como workflow lançável e como skill para o modelo, com custo de listagem em toda sessão de quem usa o plugin. Só dá para mitigar com guarda nos `args` e descrição; esconder não dá.
- **Diagnóstico**: um filho acima do limite ou com erro de sintaxe só falha quando o pai o chama, no meio da execução. Hoje a falha aparece no lançamento. O preflight teria de medir cada arquivo de `workflows` e, de preferência, validar a sintaxe de cada filho. A pilha de erro de um filho não diz o arquivo (`workflow.js:4:22`), mas os `logs` do registro dizem qual filho falhou.
- **Medição**: a contagem por journal continua possível, porque o journal é um só e os rótulos ficam preservados. Os rótulos precisam ser únicos entre filhos, ou a medição precisa usar `phase` (`▸ productivity-tools:<filho>`, com `#n` nas repetições).
- **Testes**: os testes atuais carregam o script como texto e o avaliam com stubs dos globais. Seria preciso um stub de `workflow()` que despache para os outros arquivos e reproduza o que a sonda observou: neto lança exceção, `parallel` e `pipeline` viram `null` em falha, `budget.spent()` é compartilhado.
- **Porte agy**: não sondado (a sonda não rodou agy nem Antigravity). O porte atual é um `.py` único lançado por `run_workflow`. Se o agy não tiver composição equivalente, a divisão vale só para o Claude Code e o porte segue monolítico, ou ganha uma divisão própria.

## O que ficou sem verificar

- O diálogo de aprovação na interface interativa (todas as sessões foram headless). A ausência de checagem do filho é inferida de s4.
- O limite de concorrência compartilhado entre pai e filhos (precisaria de mais de 16 agentes simultâneos).
- `budget.total` com diretiva "+N" e o corte duro dentro de um filho.
- O agente que devolve `null` porque o usuário o pulou (só o erro terminal de API foi provocado).
- Arquivos CRLF no limite por arquivo (os arquivos da sonda eram LF; o E8 já mostrou que o limite conta bytes).
- O comportamento com o plugin instalado pelo marketplace em vez de `--plugin-dir`. O E8 e operator.md indicam que o nome resolve para a cópia do cache, mas a composição não foi testada nessa forma.
- O efeito de `--tools Workflow` sobre as ferramentas dos agentes do workflow (os agentes da sonda não usavam ferramentas).
- O equivalente no agy ou no Antigravity.
