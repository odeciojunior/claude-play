# Investigação do aumento de custo da 2.15.0 (+17,1% por execução)

Investigação, sem gasto novo, do aumento de custo medido no [lote da 2.15.0](2026-12-06-lote-2-15-0.md) contra o [lote da 2.14.0](2026-12-05-lote-2-14-0.md): média de US$ 5,6889 contra US$ 4,8602 por execução (+US$ 0,8287, +17,1%), com a mesma contagem de agentes. Fontes: as transcrições dos dois lotes (3 execuções cada, em pasta privada fora do repositório), `tools/measure/prices.json`, o histórico do git entre os commits medidos, a documentação oficial da Anthropic e os lotes anteriores como controles. Nada foi executado em modelo pago.

## Conclusão

- **Cerca de 81% do aumento (US$ 0,673 de US$ 0,8287 por execução) vem da montagem da medição, não do plugin.** O lote da 2.15.0 rodou com os sandboxes sob a pasta pessoal do usuário; o da 2.14.0, em `/tmp`. Por isso o Claude Code carregou os dois `CLAUDE.md` da pasta pessoal (13,5 KB, cerca de 6,2 mil tokens) em 69 dos 305 contextos do lote novo (as 9 sessões principais e 60 subagentes) e em nenhum dos 311 do antigo (9 e 302).
- **Sem esse bloco, a 2.15.0 custaria cerca de US$ 5,02 por execução contra US$ 4,86 (+US$ 0,156, +3,2%)**, dentro do ruído de 3 execuções por lote (desvio-padrão de US$ 0,09 a 0,11 por execução; intervalo de 95% do resíduo de cerca de -US$ 0,08 a +US$ 0,39).
- **A mudança do plugin economiza cerca de US$ 0,076 por execução** (o `SKILL.md` do `roadmap-release` ficou 10,7 KB menor, só na sessão principal) e **pode custar em média US$ 0,12 por execução em comportamento variável**: cada leitura inteira do `operator.md` custou cerca de US$ 0,17 a 0,18, e a sessão principal leu o `references/operator.md` inteiro (50,9 KB) em 2 de 6 sessões retomadas (nenhuma na 2.14.0). Com 2 eventos em 6 sessões, isso não é distinguível de ruído.
- **Não foi possível separar** se o texto dos `CLAUDE.md` também mudou o que os agentes fizeram, além do custo em tokens.
- **A afirmação do relatório do lote ("a causa não foi identificada") fica corrigida por este documento.** A medição continua válida como medida do que foi rodado, mas não compara o plugin sozinho: compara o plugin mais o bloco injetado.

## Como se chegou nisso

### 1. De onde veio o custo (por chamada de API)

Médias das 3 execuções, preços de `prices.json` (conferidos contra a página de preços: Opus 5.5 a US$ 4 de entrada, US$ 0,20 de leitura, US$ 5 de escrita de 5 min e US$ 8 de escrita de 1 h).

| Fase | Custo 2.14.0 → 2.15.0 (US$) | Chamadas de API | Contexto médio por chamada (tokens) |
|---|---|---|---|
| Parada | 1,2812 → 1,3540 | 89,7 → 84,7 | 13.578 → 15.221 |
| Retomada | 2,2546 → 2,6948 | 164,7 → 161,0 | 14.050 → 17.447 |
| Retomada2 | 1,3245 → 1,6400 | 110,3 → 112,7 | 12.439 → 15.810 |

- O número de chamadas quase não mudou e os tokens de saída ficaram iguais (234,4 mil e 234,7 mil por execução): o aumento está no **tamanho do contexto por chamada**.
- Por tipo de token, o aumento é sobretudo **escrita de cache**: na retomada, +US$ 0,295 de escrita de 5 min, +0,074 de 1 h, +0,060 de leitura e +0,011 de saída; na retomada2, +0,143, +0,071, +0,075 e +0,027.
- Quem carrega o aumento: na retomada, `task-quality-review` (+US$ 0,164), `task-spec-review` (+0,124) e a sessão principal (+0,096), 87% do total; na retomada2, a sessão principal (+0,138) e os dois revisores (+0,088 e +0,079), 97%.
- Os revisores fazem de 3 a 6 chamadas por agente nos dois lotes (média de 4,1 e 4,3). O contexto da **primeira chamada** deles subiu de 9.351 para 15.856 tokens, e o crescimento por chamada seguinte é igual.

### 2. Onde está o bloco extra

Contexto da primeira chamada, por tipo de agente (execução 1 de cada lote; as demais diferem em até cerca de 160 tokens):

| Agente | 2.14.0 | 2.15.0 | Com o anexo `instructions` na 2.15.0 |
|---|---|---|---|
| `task-reviewer` (12) | 9.351 | 15.856 | 12 de 12 |
| `implementer` (5) | 10.234 | 16.499 | 5 de 5 |
| `plan-author` (1) | 10.509 | 16.691 | 1 de 1 |
| `spec-author` (1) | 9.198 | 15.384 | 1 de 1 |
| `final-reviewer` (1) | 8.298 | 14.556 | 1 de 1 |
| `script-runner` (41) | 4.790 | 4.817 | 0 |
| `workflow-step` (35) | 7.639 | 7.677 | 0 |
| `workflow-reviewer` (2) | 8.281 | 8.290 | 0 |
| `test-integrity` (1) | 5.914 | 5.933 | 0 |
| sessão principal (3) | cerca de 40.000 | cerca de 42.800 | 3 de 3 |

- **Dose:** os agentes com o anexo crescem de cerca de 6,2 mil a 6,5 mil tokens na primeira chamada (o dos revisores inclui +203 tokens de prompt de sistema, por o `task-reviewer.md` ter crescido 644 bytes), igual ao tamanho do anexo. A sessão principal cresce só 2.749 porque o `SKILL.md` encolheu cerca de 3,45 mil tokens.
- **Controle negativo:** os grupos de papel sem o anexo mudaram até +0,16 mil tokens.
- **Causa do anexo:** `cwd` das sessões. O lote da 2.14.0 rodou sob `/tmp/e214-work/rN`; o da 2.15.0, sob a pasta pessoal. A documentação do Claude Code diz que cada subagente carrega "every level of the CLAUDE.md hierarchy the main conversation loads, including `~/.claude/CLAUDE.md`". Aqui, com `--config-dir` descartável, os dois arquivos entraram como `CLAUDE.md` e `.claude/CLAUDE.md` de uma pasta ancestral do `cwd`; os agentes do plugin com `omitClaudeMd: true` (os executores de comando, `workflow-step`, `workflow-reviewer` e, desde a 2.15.0, o `test-integrity`) ficam de fora.
- **Cache:** o anexo é escrito na primeira chamada de cada agente (5 min nos subagentes, 1 h na sessão principal, salvo a retomada2, que o lê do cache da retomada) e lido nas seguintes. Nenhuma chamada depois da primeira perdeu o prefixo em cache (0 de 783 e 0 de 770).

### 3. Contrafactual: 2.15.0 sem o bloco

Retirado o tamanho do anexo (6,2 mil tokens, faixa 6,1 a 6,3 mil) da primeira chamada (escrita de cache) e das seguintes (leitura de cache) de cada contexto que o tinha:

| Fase | 2.14.0 | 2.15.0 | 2.15.0 sem o bloco | Resíduo |
|---|---|---|---|---|
| Parada | 1,2812 | 1,3540 | 1,2214 | -0,0598 |
| Retomada | 2,2546 | 2,6948 | 2,3122 | +0,0576 |
| Retomada2 | 1,3245 | 1,6400 | 1,4825 | +0,1580 |
| **Total por execução** | **4,8602** | **5,6889** | **5,0160** | **+0,1558** |

O bloco custa US$ 0,673 por execução (faixa 0,662 a 0,684; US$ 0,539 nos subagentes, quase tudo escrita de cache do Opus na primeira chamada, e US$ 0,133 na sessão principal). Por execução, 2.14.0 / 2.15.0 / sem o bloco: 4,824 / 5,608 / 4,934; 4,966 / 5,642 / 4,969; 4,791 / 5,817 / 5,145.

### 4. Atribuição do aumento

| Fator | US$ por execução | % do +0,8287 | Confiança |
|---|---|---|---|
| `CLAUDE.md` da pasta pessoal carregado por causa do diretório de trabalho | +0,673 | 81,2% | alta |
| Leitura inteira do `references/operator.md` (50,9 KB), em 2 de 6 sessões | +0,117 | 14,1% | baixa a média |
| `SKILL.md` 10,7 KB menor (só sessão principal) | -0,076 | -9,1% | alta |
| Outras chamadas a mais da sessão principal (relatório da execução, verificações, mais buscas) | +0,076 | 9,2% | baixa, dentro do ruído |
| Tentativa de gravar status escalada para `sonnet` (só a execução 3) | +0,018 | 2,2% | alta de que é ruído |
| `task-reviewer.md` +644 bytes e saídas maiores de `preflight` e `verify-run` | +0,003 | 0,4% | alta |
| Não explicado / ruído | +0,017 | 2,1% | |
| **Total** | **+0,829** | **100%** | |

A execução 3 foi a mais cara (US$ 5,82) por causa, sobretudo, da sessão principal na retomada2 (US$ 0,61 contra 0,31 a 0,41 nas da 2.14.0, dos quais cerca de US$ 0,18 pela leitura do `operator.md`); a tentativa repetida de gravar o status (US$ 0,052) foi na retomada, que nessa execução saiu mais barata que nas outras duas, e não explica o excesso. O bloco de `CLAUDE.md` custa o mesmo em todas as execuções e não a explica.

### 5. Controles e hipóteses descartadas

- **Lotes anteriores como controle:** os lotes E104, E121 e E128 e o da 2.14.0 rodaram todos sob `/tmp/eN-work/rN`, sem o anexo (0 de 253, 0 de 164, 0 de 199 e 0 de 311 contextos), com o contexto da primeira chamada estável (principal 39,0 a 40,0 mil, implementador 9,5 a 10,2 mil, revisores de tarefa 8,6 a 9,7 mil, autor da spec 9,0 a 9,2 mil). O salto de 6,2 mil só aparece na 2.15.0 e só onde há o anexo. **Não existe lote do mesmo cenário sob a pasta pessoal para comparar à parte**; a base 2.8.0 também carrega o anexo (60 de 173 contextos com chamadas), mas foi um projeto real no Windows e não se compara.
- **Hora do dia ou carga do serviço:** tokens e preços não dependem de carga; nenhuma chamada depois da primeira perdeu o prefixo em cache, nos dois lotes. Explica 0%.
- **TTL do cache:** as escritas de 1 h existem só na sessão principal nos dois lotes (291.821 tokens na 2.14.0 e 353.804 na 2.15.0 nas 9 fases) e os subagentes usam 5 min nos dois. Explica 0%.
- **Modelo ou tokenizador:** mesmos ids (`claude-opus-5-5`, `claude-sonnet-5-5`, `claude-haiku-5-5`) e mesma CLI (2.1.337); os papéis sem o anexo ficam dentro de ±0,2 mil tokens. Explica 0%.
- **Arnês:** o gerador do cenário gera o mesmo sandbox nos dois commits de arnês (mesmos 18 arquivos e mesmo histórico, só muda o caminho embutido), a CLI recebe os mesmos argumentos e o prompt digitado é idêntico byte a byte (205 e 208 bytes). A única diferença efetiva é o diretório de trabalho, que é a própria injeção.
- **Texto dos prompts do plugin:** +644 bytes nos revisores, +73 bytes no texto do `discovery`, ±100 bytes nos passos de status: no máximo +US$ 0,003 por execução.
- **Verbosidade de saída ou raciocínio:** saída por execução igual (234,4 mil contra 234,7 mil tokens). Explica 0%.
- **Escritas concorrentes de agentes com o mesmo prefixo** (a documentação diz que a entrada de cache só fica disponível depois que a primeira resposta começa): o revisor de spec e o de qualidade de cada tarefa começam com menos de 1 s de diferença (17 de 18 pares nos dois lotes; um par em cada lote, com 2,8 s e 4,0 s), então a situação é a mesma nos dois e não explica a diferença.

## Limites

- **Resíduo sem significância:** o contrafactual deixa +US$ 0,156 por execução (+3,2%), com erro-padrão de US$ 0,085 (t cerca de 1,8). Com 3 execuções por lote não se distingue de zero.
- **Suposições do contrafactual:** o anexo tem cerca de 6,2 mil tokens, fica no prefixo em cache e a sua retirada não mudaria o comportamento dos agentes. A última não se verifica com estes dados.
- **O custo do `operator.md` vem de poucos eventos** (2 de 6 sessões retomadas). Pode ser efeito da compressão do `SKILL.md` ou acaso.
- **Os dois lotes têm n=3**, rodaram em dias diferentes e em horários diferentes; a velocidade e a carga do serviço não foram controladas.

## O que fazer

1. **Regra (feita):** `.claude/rules/measure.md` agora manda passar `--work` fora do repositório **e fora de qualquer pasta com `CLAUDE.md` num ancestral, a pasta pessoal incluída** (por exemplo `/tmp/<lote>-work/rN`), e conferir nas transcrições da primeira fase que não aparece o anexo `instructions`.
2. **Trava no arnês (a decidir):** o `run-batch.mjs` poderia recusar um `--work` com `CLAUDE.md` em algum ancestral, ou o `collect.mjs` poderia contar contextos com `instructions` e marcar a execução. Isso é código novo com testes; fica como pendência do dono.
3. **Confirmação limpa (a decidir, paga):** rodar a 2.15.0 de novo com o diretório de trabalho em `/tmp`, com tudo o mais igual. Antes de gastar, conferir que o anexo `instructions` não aparece e que a primeira chamada volta a cerca de 9,6 mil tokens (revisores), 10,2 mil (implementadores) e 37 mil (sessão principal). Custo por execução de cerca de US$ 5 a 5,8:

   | Opção | Execuções | Custo aproximado |
   |---|---|---|
   | Confirmar que a injeção sumiu e o custo volta a cerca de US$ 5,0 | 3 | US$ 15 a 17,5 (teto de cerca de US$ 22 pela regra da reserva) |
   | Resolver uma diferença de US$ 0,15 contra um desvio de cerca de US$ 0,10 (poder de 80%), 2.14.0 e 2.15.0 intercaladas | cerca de 8 por versão | cerca de US$ 80 |

   Reaproveitar as 3 execuções da 2.14.0 e rodar só a 2.15.0 não alcança 80% de poder com nenhum número de execuções novas (7 novas contra as 3 antigas dão cerca de 50%).

   Pela `.claude/rules/measure.md`, exige autorização explícita do dono, uma entrada nova na tabela `BATCHES` do `lote-gate.mjs` (com teste), uma decisão do dono que cite o commit candidato e o teto, e a cópia do token de acesso apagada ao fim.

## Fontes

Transcrições e `aggregate.json` dos dois lotes (pasta privada); `tools/measure/prices.json` e as páginas oficiais de preços do cache, de subagentes e de TTL do Claude Code e da API (consultadas em 2026-12-07); `git diff` entre os commits medidos do plugin (`bc26712d` e `3047834a`) e do arnês (`21e48603` e `5a0e2c3b`); sandboxes gerados com os dois arnês e comparados arquivo a arquivo; lotes E104, E121, E128 e E105 como controles do `cwd`. Os dados intermediários ficam fora do repositório.

## Adendo (2026-12-07)

Números do inventário dos custos que faltavam no relatório; a tabela de fases e os totais acima não mudam por causa dele.

- **(a) Turnos de review-log na retomada:** de 15,3 para 19,0 turnos (+US$ 0,027); na execução inteira, de 21,7 para 25,0 (+US$ 0,031).
- **(b) Resposta prematura do script-runner:** 3 de 541 subagentes `script-runner`, sem efeito duplo, cerca de US$ 0,053 por ocorrência. Recontagem **[R]**: censo dos subagentes `script-runner` de todos os lotes medidos, em que a resposta prematura é uma chamada de Bash com a resposta na mesma mensagem; custo pela tabela `tools/measure/prices.json`.
- **(c) Desconto da leitura parcial grande da 2.14.0:** líquido de cerca de US$ 0,094 por execução.

A contagem de `script-runner` da tabela por agente passou de 40 para 41 pela mesma recontagem.
