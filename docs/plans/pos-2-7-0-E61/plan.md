# Plano E61 -- Evidência do tracker dentro do limite

Spec: `spec.md` (E61). Requisitos REQ-015 e REQ-055, DEC-014, issue #37. Três tarefas em série, porque as três mexem em `roadmap.mjs` e `roadmap.test.mjs`: a união sem repetição, o fecho pelo estado com o resumo, e o integrate. Os caminhos são relativos à raiz do repositório; `<tracker>` na prosa é `plugins/productivity-tools/skills/roadmap-tracker`.

## Regras comuns

- Test-first em cada tarefa: escrever os testes em `<tracker>/scripts/roadmap.test.mjs`, ver falhar pelo motivo esperado, implementar em `<tracker>/scripts/roadmap.mjs`, ver passar, commitar. Nenhum teste é removido.
- Durante o trabalho rodar só os comandos de `checks` de cada tarefa, nunca a suíte inteira. G1, G2 e G5 ficam para antes de integrar.
- Não mudam: `plugins/productivity-tools/lib/` (inclusive `shasIn`), `<tracker>/scripts/check-roadmap.mjs` (a linha 1 também não, DEC-042), `roadmap-release.js`, `coordinator.js`, a cópia vendorizada do checker, `limits.cellChars`, o formato do painel e as versões do plugin.
- Divergência registrada, fora do escopo: `plugins/productivity-tools/skills/roadmap-planner/references/formats.md` (linha 127), o contrato do planner, continua dizendo que a evidência do painel leva só referências e que contagens vão para `log.md`. Este plano abre a exceção do marcador do resumo (DEC-014) apenas em `<tracker>/references/events.md` e não edita `formats.md`.
- Premissa, não fato: a spec parte de que o fecho do evento 14 roda antes do commit que leva `state.md`, `log.md` e o arquivo de estado juntos. `<tracker>/references/events/14-plan-coordinator.md` não diz isso. Nenhum comentário de código, nome de teste, mensagem ou frase de documentação produzido por este plano afirma essa ordem como fato.
- Os números de linha citados são os do código antes da Tarefa 1.

## Tarefas

### Tarefa 1: União de evidência sem repetir o mesmo commit

Cobre AC3, C3 e C4.

Testes (pela CLI, com `makeFolder(t, { git: true })`; o SHA curto é o prefixo de 7 hex de `f.shas.main`):

1. `set-status` com `--evidence` curto e depois com o completo do mesmo commit: o commit aparece uma vez, a célula fica como estava e a segunda chamada não lista `state.md` em `changed` quando o status não muda.
2. Ordem inversa (completo e depois curto) e as duas formas na mesma chamada (`--evidence` repetido): uma ocorrência só, a que entrou primeiro.
3. C3: célula com o SHA de 7 hex e `integrate --sha` completo do mesmo commit: o status sobe e a célula de evidência não muda.
4. C4: célula `-` recebe o SHA e o traço some.
5. Dois commits diferentes continuam os dois na célula, e um item que não é SHA (um caminho) segue a regra atual de não repetir.

Implementação: `mergeEvidence(existing, list)` (linha 371) mantém a assinatura. Um item novo que, depois de `wrapTick`, é exatamente um SHA de 7 a 40 hex minúsculos entre crases não é acrescentado quando algum SHA que `shasIn` acha no que já está na célula (inclusive o acrescentado antes na mesma chamada) começa por ele, ou quando ele começa por esse SHA. Os demais itens seguem a comparação por substring de hoje. Nada é reescrito na célula existente.

Commit: `fix(roadmap-tracker): une evidência sem repetir o mesmo commit`.

### Tarefa 2: Fecho pelo estado com SHAs de 12 hex e resumo

Cobre AC1 e C5. A parte do fecho do AC4 é exercitada aqui e fechada na Tarefa 3.

Funções locais novas em `roadmap.mjs` (não exportadas; os testes são pela CLI):

- `repoTop(ctx)`: o `git rev-parse --show-toplevel` que hoje está nas linhas 632 e 633, extraído para o integrate reusar; devolve texto vazio quando falha.
- `independentTips(dir, shas)`: lista vazia sem chamar o git quando `shas` é vazio; senão uma única chamada `git merge-base --independent` com todos os SHAs, devolvendo os SHAs de 40 hex da saída. Quem chama passa só SHAs que passaram em `git.commitExists`, porque um único SHA que o repositório não tem faz o git sair com 128. Falha de execução ou saída diferente de 0: `Refusal` `git-unavailable`.
- `gitIgnores(topDir, rel)`: `git check-ignore -q -- <rel>`; código 0 é ignorado, só o código 1 é não ignorado, qualquer outro (128 inclusive) ou falha de execução é `Refusal` `git-unavailable`, nada gravado.
- `fitEvidence(ctx, existing, refs, shas, covered, keep, label)`: devolve o texto da célula. `covered` é uma função sem argumentos que devolve um `Map` arquivo -> SHAs completos em minúsculas lidos dele; `keep` é uma função sem argumentos que devolve os SHAs que nunca entram em marcador. As duas só são chamadas quando é preciso resumir, e no fecho são memorizadas para que a célula e a linha do log usem uma só chamada de cada git.

Passos de `fitEvidence`, nesta ordem, parando no primeiro resultado que cabe em `ctx.roadmap.config.limits.cellChars`:

1. `mergeEvidence(existing, [...refs, ...shas])`.
2. Encurtar a 12 hex cada SHA de 13 a 40 hex entre crases que `git.commitExists` resolve; o que o git não resolve fica como está. Itens de SHA que ficarem idênticos aparecem uma vez.
3. Resumir, um arquivo de `covered` por vez, na ordem do mapa. A célula é lida como itens separados por vírgula e espaço (separar e juntar pelo mesmo separador, sem alterar os demais itens). Saem os itens que são exatamente um SHA entre crases, que algum SHA do arquivo começa por ele e que não estão em `keep` (comparação por prefixo nos dois sentidos). O marcador é `+K SHAs em <arquivo entre crases>` com `ctx.lang` igual a `pt`, e `+K SHAs in <arquivo entre crases>` nos demais. Ele ocupa o lugar do marcador anterior do mesmo arquivo; sem marcador anterior, o lugar do item avulso do arquivo; sem os dois, o fim. O item avulso do arquivo não permanece junto do marcador. Sem marcador anterior, K é o número de commits distintos retirados. Com marcador anterior de contagem J e N commits retirados agora (N maior que 0), K é o menor entre J + N e o número de commits distintos do arquivo que não ficam visíveis na célula. Sem SHA a retirar, o marcador anterior não muda. A troca de um arquivo só vale se encurtar a célula.
4. Se ainda passar do limite: `Refusal` `cell-too-long` com `label`, o comprimento e o limite.

Mudanças em `closeFromState` (linhas 660 a 671):

- `shas` (linha 663) continua sendo a lista dos SHAs dos passos efetivos, conferidos com `git.commitExists` na forma como vêm do estado (linha 664). `curtos` é o prefixo de 12 hex em minúsculas de cada um, sem repetição, e é o que vai para célula e log.
- `setSegment` passa a ser chamado sem `evidence`; a célula 2 vem de `fitEvidence(ctx, row.cells[2], [stateRef], curtos, ...)`.
- `covered`: o `stateRef` com `shas` em minúsculas, os efetivos já conferidos, só quando o caminho relativo da linha 661 fica dentro do repositório (não vazio, não começa por `..` e não é absoluto) e `gitIgnores` diz que não é ignorado; senão mapa vazio. `gitIgnores` só é chamado dentro de `covered`.
- `keep`: `independentTips` sobre `shas`, os efetivos já conferidos.
- O `sha` de um passo substituído não entra em `shas`, em `covered` nem em `keep`: ele não passa por `git.commitExists` e, se não existir no repositório, faria `merge-base --independent` sair com 128.
- A linha do log recebe, como item único de `logRow`, o texto de `fitEvidence(ctx, '', [stateRef], curtos, ...)`.
- As duas montagens acontecem antes de `commitEdits`: uma recusa não grava nada.

Testes novos (reusar `makeRepo6`, `completedState`, `closeCli` e `sh`; para muitos commits, criar commits vazios com `sh` e substituir `state.steps` por passos sintéticos copiados do primeiro, cada um com `n`, `sha`, `status` `pass` e `replacedBy` nulo):

1. AC1: 20 commits em sequência: exit 0, status `on-branch`, célula com no máximo 300 caracteres, marcador `+19 SHAs in` com o caminho do estado, o prefixo de 12 hex do último commit e o caminho citado uma vez, checker (`check-roadmap.mjs <pasta> --json`) com 0 erros. Na linha que o fecho acrescenta ao `log.md`, conferir separadamente a célula de evidência: no máximo 300 caracteres, o marcador `+19 SHAs in` seguido do caminho do estado entre crases (a referência à lista completa), o prefixo de 12 hex do último commit e o caminho citado uma vez.
2. Rodar o fecho de novo no mesmo repositório não muda `state.md` (a contagem não dobra).
3. C5: o passo 1 com `status` `skip-manual`, um `sha` que o repositório não tem (o fecho não pode recusar por ele nem passá-lo ao git) e `replacedBy` apontando para um passo cujo commit é o mais recente; esse prefixo fica na célula e o do último passo na ordem dos passos vai ao marcador.
4. Duas pontas (dois ramos a partir do mesmo commit): as duas ficam na célula.
5. Pasta com `language` `pt-BR` no `roadmap.config.json`: o marcador usa `em`.
6. Estado listado no `.gitignore`, e estado fora do repositório: com 20 commits, `cell-too-long` e nada gravado (`snapshot` igual); com um commit só, fecho normal sem marcador.
7. `check-ignore` saindo 128: o arquivo de estado dentro de um submódulo (um repositório aninhado, com um commit, adicionado como gitlink) e 20 commits: recusa `git-unavailable`, nada gravado.
8. R6: célula E1 com SHAs de 40 hex já gravados, perto do limite, e um commit novo que só cabe depois de encurtar: SHAs viram 12 hex, sem marcador.
9. No teste `AC5: close-from-state closes a completed plan from the JSON`, as duas asserções sobre `r.sha` passam a exigir o prefixo de 12 hex entre crases, na célula e no log.

Documentação, em `<tracker>/references/events/14-plan-coordinator.md`, no item 2, em inglês e curto: a evidência leva o caminho do estado e os SHAs conferidos, a 12 hex e sem repetição; quando passaria de `limits.cellChars`, os SHAs do estado que não são pontas viram `+K SHAs in` seguido do caminho do estado (`em` em pasta em português); nesse caso, relatar a quem chamou que `the state file must land in the same commit as state.md and log.md` (o tracker não commita: regra 1 de `<tracker>/SKILL.md`); o resumo não é usado com o estado fora do repositório ou ignorado pelo git, e `cell-too-long` não grava nada e deve ser relatado. Não mencionar `formats.md` sem seção.

Documentação, em `<tracker>/references/events.md`, na regra "Snapshot and lean panel" (linha 33), em inglês e curto: junto da frase `Panel Evidence holds SHAs, gate IDs and paths only`, uma exceção para o marcador do resumo (`+K SHAs in` ou `em` seguido do caminho da lista, escrito pelo CLI; DEC-014). As demais contagens continuam indo para `log.md`. O `prose-budget.test.mjs` confirma que as recipes seguem dentro do limite.

Commit: `fix(roadmap-tracker): fecho pelo estado resume a evidência dentro do limite`.

### Tarefa 3: Integrate dentro do limite

Cobre AC2, AC4, C1 e C2.

Função local nova `citedStates(ctx, topDir, cell)`: `Map` arquivo -> SHAs. Candidatos, na ordem em que aparecem na célula, sem repetir: cada texto entre crases terminado em `.json` (o caminho de um marcador anterior também está entre crases). Um candidato entra só quando `git --literal-pathspecs ls-files --error-unmatch -- <caminho>`, na raiz do repositório, sai 0 (qualquer outra saída: não entra), o arquivo é lido a partir da raiz (aceitando BOM), é JSON e tem `schema` igual a `PROGRESS_CONTRACT.schema`. Os SHAs são os `steps[].sha` em texto, em minúsculas.

Mudanças em `integrate` (linhas 817 a 857):

- As conferências das linhas 822 a 825 e a da linha 838 não mudam. Depois delas, o SHA de trabalho é o `--sha` em minúsculas, cortado a 12 hex quando for mais longo.
- A linha 841 passa a usar `fitEvidence(ctx, row.cells[2], [], [curto], ...)`, com `covered` igual a `citedStates` da célula da linha e `keep` igual ao SHA de integração mais `independentTips` sobre `existing` (o filtro da linha 837, só SHAs que o repositório tem). O SHA de integração não entra no cálculo das pontas. A saída de 40 hex é comparada por prefixo com os SHAs da célula.
- Um SHA que o repositório não tem só vai ao marcador se estiver num arquivo citado; senão fica na célula.
- O `label` da recusa nomeia o entregável; uma linha que não cabe recusa o comando inteiro, sem gravar.
- A linha do log leva o SHA de trabalho. `result.sha` continua devolvendo o `--sha` como foi passado.

Testes novos (montar repositórios temporários com `makeRepo6` ou `makeFolder`, commitando os arquivos de estado citados; nos casos montados à mão, afirmar no próprio teste que a célula de partida tem no máximo 300 caracteres e que a união passaria de 300):

1. AC4: 20 commits num ramo, estado com 20 passos `pass`, `close-from-state`; afirmar que a evidência da linha de log do fecho tem no máximo 300 caracteres e traz o marcador `+19 SHAs in` com o caminho do estado; commit de `state.md`, `log.md` e do estado no ramo. Antes do merge, com o ramo ainda em checkout (afirmar que a linha E1 do painel está `on-branch`), `integrate` com o SHA de `main` devolve `integrated` vazio e não grava, o que exercita a conferência de ancestralidade. Depois, checkout de `main`, `merge --no-ff` do ramo e `integrate --sha <merge>`: E1 vira `integrated`, a célula e a linha de log do integrate têm no máximo 300 caracteres, a célula cita o caminho do estado, a ponta e o SHA de integração, a linha do integrate leva o SHA de 12 hex, a linha do fecho continua com o marcador e o caminho, e o checker roda com 0 erros.
2. AC2: célula perto do limite com SHAs de um estado rastreado: exit 0, marcador, SHA de integração presente. Variante em que encurtar os SHAs de 40 hex basta: sem marcador.
3. C1: o `--sha` é o de um commit de merge em `main` diferente de todos os SHAs já citados na célula (com um commit já citado a união não acrescenta nada), passado completo e em maiúsculas: a célula e o log ganham os 12 hex em minúsculas.
4. C2: marcador anterior `+5 SHAs in` de um arquivo rastreado que lista pelo menos 7 commits que não ficam visíveis na célula (os 5 já resumidos e mais dois, estes escritos na célula), e na célula também um commit descendente dos dois, fora do arquivo, para que a ponta seja ele e nenhum dos dois. Um item que não é SHA preenche a célula até a união passar de 300. Depois do `integrate`, a contagem vira 7; SHAs de outro arquivo de estado, presentes na célula, não somam nela.
5. Duas peças com dois estados rastreados, montadas em ramos divergentes a partir do mesmo commit, os dois fundidos em `main`: dois marcadores, cada contagem só com os SHAs do seu arquivo, e a ponta de cada ramo na célula.
6. SHA de correção que não é ponta (um commit anterior a outro commit do estado e ausente do arquivo), acrescentado por `set-status --evidence` a uma célula com SHAs do estado, perto do limite: o `integrate` resume os do estado e a correção fica fora do marcador. Em outra célula, com correções demais para caber: `cell-too-long` e `snapshot` igual.
7. Célula cujo único item que não é SHA é `plan.md`: nada é resumido; se não couber, `cell-too-long` sem gravar. O mesmo resultado com o estado citado não rastreado.
8. SHAs inexistentes na célula (12 hex, que o checker já acusa antes da escrita), um listado no estado rastreado e um fora dele: o comando sai 0 sem erro do git, o primeiro entra na contagem do marcador e o segundo fica na célula.

Documentação, em `<tracker>/references/events/03-integration.md` (item 2) e `<tracker>/references/events/16-release-integrated.md` (item 2), em inglês e curto, com a frase presa ao comando `integrate` (a 03 também descreve `set-status --evidence <sha>`, que continua gravando o SHA como foi passado, R2 da spec, e nenhuma frase pode dizer o contrário): no `integrate`, o SHA entra com 12 hex e sem repetição; perto de `limits.cellChars` os SHAs longos são encurtados e depois os listados num `progress.json` rastreado e citado na célula viram `+K SHAs in` seguido do caminho (`em` em pasta em português), ficando na célula as pontas e o SHA de integração; se ainda não couber, `cell-too-long`, nada é gravado e o fato é relatado.

Commit: `fix(roadmap-tracker): integrate resume a evidência e preserva a ancestralidade`.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E61",
  "title": "Evidência do tracker dentro do limite",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-7-0/",
  "constraints": [
    "Não mudar plugins/productivity-tools/lib/, check-roadmap.mjs (nem a linha 1), roadmap-release.js, coordinator.js, a cópia vendorizada do checker, limits.cellChars, o formato do painel nem versões do plugin.",
    "Não reescrever células de outros entregáveis nem SHAs que já cabem; set-status grava os SHAs de --evidence como vieram.",
    "Não esconder num marcador um SHA que o arquivo citado não contém.",
    "Não editar roadmap-planner/references/formats.md: a linha 127 diverge da exceção do marcador aberta em roadmap-tracker/references/events.md e a divergência fica registrada neste plano.",
    "O tracker não commita; a exigência de o estado entrar no mesmo commit de state.md e log.md é relatada a quem chamou.",
    "Tratar como premissa, nunca como fato, que o fecho do evento 14 roda antes do commit que leva state.md, log.md e o estado: a recipe 14-plan-coordinator.md não diz isso.",
    "git merge-base --independent recebe só SHAs que passam em git.commitExists.",
    "Em git check-ignore só o código 1 vale como não ignorado; 128 é erro.",
    "Rodar só os arquivos de teste dos checks de cada tarefa; G1, G2 e G5 ficam para antes de integrar. Nenhum teste é removido."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "União de evidência sem repetir o mesmo commit",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.mjs"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "mergeEvidence(existing, list) -> string"
      ],
      "consumes": [],
      "covers": [
        "AC3",
        "C3",
        "C4"
      ],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": {
        "ambiguity": 0,
        "reasoning": 1,
        "blast": 1,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 2,
      "title": "Fecho pelo estado com SHAs de 12 hex e resumo",
      "deps": [
        1
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.mjs",
          "plugins/productivity-tools/skills/roadmap-tracker/references/events/14-plan-coordinator.md",
          "plugins/productivity-tools/skills/roadmap-tracker/references/events.md"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "repoTop(ctx) -> string",
        "independentTips(dir, shas) -> string[]",
        "fitEvidence(ctx, existing, refs, shas, covered, keep, label) -> string"
      ],
      "consumes": [
        {
          "task": 1,
          "sig": "mergeEvidence(existing, list) -> string"
        }
      ],
      "covers": [
        "AC1",
        "C5"
      ],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": {
        "ambiguity": 1,
        "reasoning": 2,
        "blast": 1,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/scripts/prose-budget.test.mjs",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 3,
      "title": "Integrate dentro do limite",
      "deps": [
        2
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.mjs",
          "plugins/productivity-tools/skills/roadmap-tracker/references/events/03-integration.md",
          "plugins/productivity-tools/skills/roadmap-tracker/references/events/16-release-integrated.md"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "citedStates(ctx, topDir, cell) -> Map<string, string[]>"
      ],
      "consumes": [
        {
          "task": 2,
          "sig": "repoTop(ctx) -> string"
        },
        {
          "task": 2,
          "sig": "independentTips(dir, shas) -> string[]"
        },
        {
          "task": 2,
          "sig": "fitEvidence(ctx, existing, refs, shas, covered, keep, label) -> string"
        }
      ],
      "covers": [
        "AC2",
        "AC4",
        "C1",
        "C2"
      ],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": {
        "ambiguity": 1,
        "reasoning": 2,
        "blast": 1,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/scripts/prose-budget.test.mjs",
          "expect": "exit 0"
        }
      ]
    }
  ],
  "evidence": [
    {
      "ac": "AC1",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC3",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC4",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    }
  ],
  "rulings": [
    {
      "id": "R8",
      "question": "Como o trabalho é dividido e onde entram as frases de documentação?",
      "decision": "Três tarefas em série (união sem repetição; fecho pelo estado com o resumo; integrate), cada uma com até 4 arquivos e test-first; a recipe 14 e a regra de events.md vão na tarefa do fecho e as recipes 03 e 16 na do integrate. As três recipes descrevem a evidência gravada e por isso são ajustadas.",
      "basis": "As três tarefas mexem em roadmap.mjs e roadmap.test.mjs, e a spec manda ajustar as recipes que descrevem a evidência; juntar o texto ao código evita tarefa só de documentação sem teste primeiro.",
      "alternative": "Uma quarta tarefa só de documentação.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R9",
      "question": "Qual a assinatura de fitEvidence e ela é exportada?",
      "decision": "fitEvidence(ctx, existing, refs, shas, covered, keep, label), não exportada, com covered e keep como funções chamadas só quando é preciso resumir; os testes são pela CLI.",
      "basis": "O integrate precisa manter o SHA de integração e nomear o entregável na recusa; avaliar sob demanda evita recusar por erro de git um comando cuja célula cabe.",
      "alternative": "Passar mapa e pontas já calculados e exportar a função para teste unitário.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R10",
      "question": "Quais SHAs o resumo retira da célula?",
      "decision": "Todos os cobertos e não mantidos que formam sozinhos um item separado por vírgula; um SHA dentro de texto anotado fica. A troca de um arquivo só vale se encurtar a célula.",
      "basis": "Retirar um SHA do meio de um texto estragaria a anotação, e um marcador maior que o que ele substitui só aumenta a célula.",
      "alternative": "Retirar só o necessário para caber, ou retirar também SHAs dentro de texto.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R11",
      "question": "Como somar a contagem de um marcador anterior sem contar o mesmo commit duas vezes?",
      "decision": "Soma a contagem anterior aos commits retirados agora, limitada ao número de commits distintos do arquivo que não ficam visíveis na célula.",
      "basis": "A spec manda somar só SHAs do mesmo arquivo; um segundo fecho acrescenta de novo os SHAs já resumidos e, sem o limite, a contagem dobraria.",
      "alternative": "Somar sem limite.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R12",
      "question": "Encurtar um SHA longo que o repositório não tem?",
      "decision": "Não: o encurtamento vale só para SHAs que git.commitExists resolve.",
      "basis": "O checker compara os problemas antes e depois pela mensagem; encurtar um SHA inexistente criaria um sha-missing novo e a escrita seria recusada, e a observação da revisão manda mantê-lo na célula.",
      "alternative": "Encurtar todo SHA de 13 a 40 hex.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R13",
      "question": "O que cada falha de git faz no resumo?",
      "decision": "check-ignore fora de 0 e 1 e merge-base --independent diferente de 0 recusam com git-unavailable sem gravar; ls-files --error-unmatch diferente de 0 só deixa o arquivo fora do mapa. Um caminho de estado absoluto depois de relativizado (outra unidade no Windows) conta como fora do repositório.",
      "basis": "A revisão da spec manda tratar 128 do check-ignore como erro; o código git-unavailable já existe e a recipe 14 já o trata; no ls-files, não cobrir o arquivo é o lado que não perde SHA.",
      "alternative": "Tratar toda falha como arquivo não coberto, ou criar um código de erro novo.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R14",
      "question": "O result.sha do integrate também é abreviado?",
      "decision": "Não: result.sha devolve o --sha como foi passado; célula e linha do log levam a forma de 12 hex minúsculos.",
      "basis": "Os critérios tratam do que é gravado; mudar a saída JSON está fora do card.",
      "alternative": "Devolver a forma abreviada.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R15",
      "question": "Que testes além dos dois da spec rodam durante o trabalho?",
      "decision": "prose-budget.test.mjs nas tarefas que editam recipes, além de roadmap.test.mjs e, na Tarefa 3, check-roadmap.test.mjs.",
      "basis": "É o teste dirigido que confere o tamanho e as citações dos arquivos de recipe tocados, e não é a suíte inteira.",
      "alternative": "Deixar o limite de prosa só para o G1.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R16",
      "question": "O marcador de resumo é uma contagem no painel; como conciliar com a regra de que a evidência do painel leva só referências?",
      "decision": "Abrir em roadmap-tracker/references/events.md uma exceção curta para o marcador do resumo e deixar roadmap-planner/references/formats.md (linha 127, \"Panel Evidence holds references only\") fora do escopo, com a divergência registrada.",
      "basis": "DEC-014 autoriza o resumo com referência à lista completa; o ajuste foi pedido na aprovação do plano pelo coordenador.",
      "alternative": "Ajustar também o contrato do planner em formats.md.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R17",
      "question": "No fecho, covered e keep usam todos os SHAs do estado ou só os dos passos efetivos?",
      "decision": "Só os efetivos, já conferidos por git.commitExists, nos dois. No integrate, citedStates lê todos os steps[].sha do arquivo e keep usa apenas os SHAs da célula que o repositório tem.",
      "basis": "O sha de um passo substituído não é conferido e, se não existir, faria merge-base --independent sair com 128.",
      "alternative": "covered seguir citedStates, com todos os steps[].sha, o que elevaria o teto da contagem K.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
