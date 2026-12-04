# Plano E109 -- Modo Agent como caminho rápido, com níveis

Spec: `spec.md` nesta pasta. Três tarefas em sequência: fatia 1 (níveis, com o teste), fatia 2 (regras de todos os níveis e esteira) e teste de comportamento do texto. A linha do nível no card do E109 entra depois do merge (seção própria abaixo). As tarefas 1 e 2 escrevem nos mesmos dois arquivos, por isso a cadeia é linear.

Execução em worktree própria sobre a branch `release/pos-2.10.4` (já com E103, E104 Parte 1, E108, E110, E114 e E117). Gates em `docs/plans/pos-2-10-4-pre-merge-gates.json` (G2 a G7), rodados pelo orquestrador antes do merge. Antes de rodar qualquer suíte ou gate, confirmar que não há execução paga em curso usando a porta fixa do sandbox (`docs/plans/roadmap-pos-2-10-4/state.md`, pendências); havendo, esperar.

Nenhum teste é apagado. Não há efeito externo.

## Tarefas

### Tarefa 1: Teste E109 e subseção Levels

Arquivos: `plugins/productivity-tools/skills/roadmap-release/references/operator.md` e `plugins/productivity-tools/scripts/independence.test.mjs`. Cobre AC1, a regra do AC2 e os casos C1, C2 e C3 (spec, "Critério 1" e "Critério 2").

Teste primeiro, em `independence.test.mjs`, depois do teste `E103: no file name ...` (`independence.test.mjs:326`) e antes do bloco `T11`, reusando `read` (`independence.test.mjs:12-14`) e `existsSync`/`join`/`PLUGIN` já importados. Um só teste, nome `E109: the Agent mode section of operator.md cites only this plugin's agents`. Recorte: do título `## Agent mode and the integration queue` até a próxima linha que começa com `## ` (as linhas `### ` ficam dentro). Asserções:

- (a) o título existe; dentro do recorte há a linha `### Levels` e uma linha de tabela começando por `| Light |`, `| Standard |`, `| Heavy |` e `| Release |`.
- (b) em cada trecho entre crases (de uma linha só), toda ocorrência de `/(?<![\w<>:-])([a-z][a-z0-9-]*):([a-z][a-z0-9-]*)(?![\w<>:-])/g` tem o primeiro grupo igual a `productivity-tools`. Conferir que `<E>:T<n>:red` e `<E>:T<n>:green` (`operator.md:118`) não casam. Há pelo menos uma ocorrência, para a asserção não passar vazia.
- (c) cada nome capturado com `productivity-tools:` existe como `agents/<nome>.md`. O texto usa o prefixo `productivity-tools:` só para agentes; skills, o workflow e as CLIs (roadmap-tracker, `roadmap.mjs`, release-workflow) vão sem prefixo, ou a asserção (c) falha.
- (d) nenhuma linha do recorte casa `/superpowers|npm install|\bnpx |pip install/i`; retiradas as ocorrências exatas de ``never `general-purpose` ``, não sobra `general-purpose`.

Rodar e ver falhar por falta de `### Levels`. Depois escrever o texto em inglês, entre o parágrafo de `removedTests` (`operator.md:120`) e `## Known limits` (`operator.md:122`), sem tocar no título, nos passos 1 a 6, nos parágrafos existentes nem em `## Contents`. Conteúdo de `### Levels`, na ordem:

1. Tabela com as colunas nível, quando e cerimônia, linhas `Light`, `Standard`, `Heavy` e `Release`, com a cerimônia e o agente de cada papel como na spec ("Critério 2", lista "Cerimônia por nível"). Agentes sempre com namespace e entre crases. `Heavy` é o `Standard` mais `productivity-tools:task-reviewer` por tarefa, `productivity-tools:final-reviewer` com esforço alto (`Mode: review, lens: all`, `agents/final-reviewer.md:43-57`) e, com efeito externo, duas chamadas com `lens: correctness` e `lens: security`. `Release` não é nível de card: vale para todo candidato de release, com `Mode: review, lens: all` sobre o candidato inteiro, `Mode: verify` sobre os achados bloqueantes e o gate de testes completo no candidato.
2. O que vale em todo nível: `spec-author` com o padrão do agente (opus, esforço médio); `implementer` com o modelo e o esforço da rota da tarefa no plano; `task-reviewer` em opus; nenhuma revisão de spec por agente; no `Light`, `spec-author` e depois `plan-author`, um depois do outro (R3 da spec).
3. Esforço da revisão do card inteiro: opus com esforço alto em todos os níveis; baixar no `Light` pede medição e a decisão da pessoa (R2 da spec, H1).
4. Revisão do plano: sem agente do plugin; revisão só de leitura do plano contra a spec e o card, opus com esforço médio (R4 da spec).
5. Classificação em ordem, parando na primeira regra que casa (R5 da spec): caminho sensível, efeito externo, apagamento de dados ou evidência, ou 4 tarefas ou mais dão `Heavy`; só docs e texto dá `Light`; até 2 tarefas `Light`, 3 `Standard`. Decide-se sobre a spec, contando as peças do card (ou os blocos de escopo da spec); confere-se depois do plano pela contagem de tarefas; durante o card o nível só sobe.
6. Caminhos sensíveis como categorias, com os arquivos deste plugin como exemplo (R6 da spec): workflow scripts (`roadmap-release.js`, `coordinator.js` e todo arquivo dividido deles), agent definitions (`agents/*.md`), `SKILL.md` e `operator.md`, guard and evidence scripts (`capture.mjs`, `pre-merge.mjs`, `plan-tool.mjs`), embedded libs, authorization, external effects, deletion or `prune`, state records.
7. Onde fica o nível: uma linha `Level: <level> (<reason>)` traduzida para a língua do roadmap, no corpo do card, escrita pelo orquestrador ao classificar e atualizada quando o nível sobe (R8 da spec). Quando o card está numa estratégia versionada que só muda por revisão aprovada, o orquestrador registra o nível numa linha do log do roadmap pela CLI `roadmap.mjs` do roadmap-tracker, e a linha entra no card na próxima revisão aprovada; fora dela, nunca edita a estratégia.

Sem nome de pessoa, pasta de projeto, custo de sessão ou tabela de roteamento privada; sem citar pacote de terceiro. O texto novo não pode conter a sequência `agy` dentro de palavra alguma (teste E103 do mesmo arquivo); rodar `independence.test.mjs` inteiro, não só o teste E109. Guardar espaço: as três subseções juntas miram até 6.000 bytes LF, então esta fica em cerca de 3.800. Rodar o teste E109 até passar, mais `docs.test.mjs` e o lint do plugin. Commit: `feat(productivity-tools): niveis do modo Agent no operator.md (E109)`.

### Tarefa 2: Regras de todos os níveis e esteira de 2 cards

Mesmos dois arquivos. Cobre a fatia 2 e o caso C4 (spec, "Regras de todos os níveis e esteira").

Teste primeiro: acrescentar ao teste E109 da tarefa 1 as asserções de que o recorte tem as linhas `### Rules for every level` e `### Two-card pipeline`, nessa ordem depois de `### Levels`; que cita os cinco agentes `productivity-tools:spec-author`, `productivity-tools:plan-author`, `productivity-tools:implementer`, `productivity-tools:task-reviewer` e `productivity-tools:final-reviewer`; que contém ``never `general-purpose` `` e `CAPTURE:`. Rodar e ver falhar.

Texto em inglês, depois de `### Levels` e antes de `## Known limits`.

`### Rules for every level` (REQ-061, REQ-062):

- cada papel usa o agente do plugin, never `general-purpose`; a única exceção é a revisão do plano descrita em `### Levels`;
- o prompt do implementador leva a linha `CAPTURE:` no formato do Workflow (`agents/implementer.md:41-50`, `roadmap-release.js:657`): `CAPTURE: node "<scripts>/capture.mjs" run --nonce <E>:T<n>:<k> --task <E>-T<n> --cwd <wt> --brief -- <command>`, que dá o par vermelho e verde lido por `pre-merge.mjs` com o prefixo `<E>:` (`pre-merge.mjs:149`);
- os gates são rodados pelo orquestrador no Bash, em segundo plano, um por vez, como no passo 3 (`operator.md:113`); um agente só entra quando um gate falha;
- o registro no roadmap é uma chamada da CLI `roadmap.mjs` do roadmap-tracker, sem agente;
- decisões delegadas a um agente rodam em segundo plano e, quando independentes, numa chamada só por fase;
- a sessão orquestradora recomeça a cada fase, com o estado nos arquivos do roadmap;
- a revisão do plano e a do card inteiro ficam em todos os níveis.

`### Two-card pipeline` (opcional): o card seguinte faz spec, plano e implementação no próprio worktree enquanto o atual está em revisão, gate ou merge, só quando o grafo de dependências e os arquivos não se cruzam; card `Heavy` roda sozinho; os gates continuam um por vez e a fila de integração dos passos 1 a 6 não muda; a esteira volta ao modo em série no primeiro conflito de sync ou retrabalho.

Rodar o teste E109, `independence.test.mjs` inteiro, `docs.test.mjs`, `flow.test.mjs` (cita frases do `operator.md`) e o lint. Medir as três subseções com o último check e citar o número no relatório; passando de 6.000 bytes LF, enxugar o texto sem retirar regra. Commit: `feat(productivity-tools): regras de todos os niveis e esteira de 2 cards (E109)`.

### Tarefa 3: Teste de comportamento do texto

Sem arquivo no repositório e sem commit. Cobre o AC2 e os casos C1 a C4 (`.claude/rules/skills.md`).

Esta tarefa não vai a um implementer com o plano. O orquestrador despacha um subagente novo cujo prompt traz só o caminho do `operator.md`, o nome da seção "Agent mode and the integration queue", a lista de cards abaixo (os reais pelo id e pelo caminho da estratégia, os hipotéticos pela descrição em uma frase) e a pasta de saída. O prompt manda não abrir `docs/plans/pos-2-10-4-E109/` e não traz nenhuma saída esperada. As saídas esperadas vão só no prompt do revisor opus.

A pasta de saída é criada com `mktemp -d`, fora do repositório. O pedido ao subagente é seguir a seção ao pé da letra e gravar nela um arquivo com, por card, o nível, a regra que casou, a cerimônia com agente, modelo e esforço de cada papel, a linha do nível e toda ambiguidade encontrada. Cards:

- reais, de `docs/plans/2026-12-04-roadmap-pos-2-10-4.md`: E105, E109, E110, E115, E117, E118 e E127;
- hipotéticos: um card só de docs fora dos caminhos sensíveis; um card de 2 tarefas com um efeito externo; um card só de docs que muda um `SKILL.md`; um card classificado no nível mais baixo cujo plano sai com 3 tarefas; um card seguinte da esteira com conflito de sync com o atual.

O relatório da tarefa devolve o caminho da pasta e do arquivo. Depois, o orquestrador despacha o revisor opus delegado, só de leitura, que compara com as saídas esperadas: E109 `Heavy` (`operator.md`); E110 `Heavy` (`agents/*.md` e `capture.mjs`); E127 `Heavy` (`coordinator.js`); docs fora dos caminhos sensíveis `Light`; 2 tarefas com efeito externo `Heavy` com a lente `security`; docs que muda `SKILL.md` `Heavy`; plano com 3 tarefas sobe para `Standard` e a linha é atualizada; conflito de sync volta ao modo em série. Em E105, E115, E117 e E118 o revisor julga se a classificação decorre do texto. O veredito do revisor é a evidência humana do AC2. Ambiguidade que mude um nível esperado é defeito e volta para correção do texto (tarefas 1 ou 2), com o teste de comportamento repetido; as demais são listadas no relatório.

## Depois do merge (orquestrador, na branch de release)

Revisão v1.1 da estratégia, aprovada pelo dono delegado na revisão do plano, seguindo `plugins/productivity-tools/skills/roadmap-tracker/references/events/09-revision.md` § 3, num commit só:

- em `docs/plans/2026-12-04-roadmap-pos-2-10-4.md`: `<!-- roadmap:version 1.1 <data> -->` e o título com `Estratégia v1.1`; no topo de `## Changelog`, `- v1.1 (<data>): o card E109 recebe a linha Nível pedida pela sua definição de pronto; não absorve DEC.`; no card E109, logo depois da linha `Por quê:` e fora dos blocos `roadmap:`, o parágrafo `Nível: Pesado (operator.md)`; em `## Histórico de versões`, a linha `| 1.1 | <data> | Nível do E109 no card |`;
- o cabeçalho de `state.md` passa a `Estratégia v1.1 -- <data>`;
- registrar no log com `node "<roadmap-tracker>/scripts/roadmap.mjs" log docs/plans/roadmap-pos-2-10-4 --deliverable E109 --what "strategy v1.1: nível do E109 no card" --evidence docs/plans/2026-12-04-roadmap-pos-2-10-4.md`;
- rodar `node docs/plans/roadmap-pos-2-10-4/check-roadmap.mjs docs/plans/roadmap-pos-2-10-4`, que deve sair com 0 erros (o aviso `markers` já existe);
- commit `docs(roadmap): estratégia v1.1, nível do E109 no card`.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E109",
  "title": "Modo Agent como caminho rápido, com níveis",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-10-4/",
  "constraints": [
    "Execução em worktree própria sobre a branch release/pos-2.10.4.",
    "Gates de docs/plans/pos-2-10-4-pre-merge-gates.json, rodados pelo orquestrador antes do merge.",
    "Antes de rodar suíte ou gate, confirmar que não há execução paga em curso usando a porta fixa do sandbox; havendo, esperar.",
    "Nas tarefas da branch, não editar a pasta do roadmap nem a estratégia; nunca editar roadmap-format.mjs nem o checker.",
    "Não tocar em .js de workflow, lib embutida, agents/*.md nem SKILL.md; não subir a versão do plugin.",
    "Repositório público: o texto embarcado não cita nome de pessoa, pasta de projeto, custo de sessão, tabela de roteamento privada nem pacote de terceiro.",
    "Não reescrever nem reordenar o título, os passos 1 a 6 e os parágrafos existentes da seção de modo Agent do operator.md."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "Teste E109 e subseção Levels",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/references/operator.md"
        ],
        "test": [
          "plugins/productivity-tools/scripts/independence.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "operator.md: subseção ### Levels com as linhas Light, Standard, Heavy e Release",
        "teste E109 em independence.test.mjs"
      ],
      "consumes": [],
      "covers": [
        "AC1",
        "AC2",
        "C1",
        "C2",
        "C3"
      ],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": {
        "ambiguity": 1,
        "reasoning": 1,
        "blast": 2,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node --test plugins/productivity-tools/scripts/independence.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 2,
      "title": "Regras de todos os níveis e esteira de 2 cards",
      "deps": [
        1
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/references/operator.md"
        ],
        "test": [
          "plugins/productivity-tools/scripts/independence.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "operator.md: subseções ### Rules for every level e ### Two-card pipeline"
      ],
      "consumes": [
        {
          "task": 1,
          "sig": "operator.md: subseção ### Levels com as linhas Light, Standard, Heavy e Release"
        },
        {
          "task": 1,
          "sig": "teste E109 em independence.test.mjs"
        }
      ],
      "covers": [
        "AC1",
        "C4"
      ],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": {
        "ambiguity": 1,
        "reasoning": 1,
        "blast": 2,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node --test plugins/productivity-tools/scripts/independence.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools",
          "expect": "exit 0"
        },
        {
          "cmd": "node -e \"const t=require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/references/operator.md','utf8').replace(/\\r\\n/g,'\\n');const a=t.indexOf('\\n### Levels'),b=t.indexOf('\\n## Known limits');const n=Buffer.byteLength(t.slice(a,b));console.log(n);process.exit(a>0&&b>a&&n<=6000?0:1)\"",
          "expect": "exit 0, imprime o tamanho em bytes LF das três subseções (até 6000)"
        }
      ]
    },
    {
      "n": 3,
      "title": "Teste de comportamento do texto",
      "deps": [
        1,
        2
      ],
      "files": {
        "create": [],
        "modify": [],
        "test": []
      },
      "writes": [],
      "produces": [],
      "consumes": [
        {
          "task": 2,
          "sig": "operator.md: subseções ### Rules for every level e ### Two-card pipeline"
        }
      ],
      "covers": [
        "AC2",
        "C1",
        "C2",
        "C3",
        "C4"
      ],
      "testFirst": {
        "exempt": "verificação: segue o texto sobre cards reais e hipotéticos sem mudar arquivo do repositório"
      },
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": true,
      "score": {
        "ambiguity": 1,
        "reasoning": 1,
        "blast": 0,
        "verifiability": 1
      },
      "checks": [
        {
          "cmd": "node --test plugins/productivity-tools/scripts/independence.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node docs/plans/roadmap-pos-2-10-4/check-roadmap.mjs docs/plans/roadmap-pos-2-10-4",
          "expect": "exit 0, 0 error(s)"
        }
      ]
    }
  ],
  "evidence": [
    {
      "ac": "AC1",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/scripts/independence.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "human",
      "command": null,
      "external": false,
      "externalDedupe": null,
      "blq": null
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Como cortar o card em tarefas?",
      "decision": "Níveis com o teste E109; regras de todos os níveis e esteira, estendendo o mesmo teste; teste de comportamento sem commit; a linha do nível no card fica para depois do merge (R7).",
      "basis": "O card pede fatias entregáveis sozinhas; as duas fatias de texto escrevem nos mesmos arquivos, por isso a cadeia é linear.",
      "alternative": "Uma só tarefa para as três subseções e o teste.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Que nomes os níveis têm no operator.md, que é em inglês?",
      "decision": "Light, Standard, Heavy e Release; a linha do card sai na língua do roadmap (Leve, Padrão, Pesado, Publicação).",
      "basis": "A spec manda o texto em inglês e a linha do nível na língua do roadmap.",
      "alternative": "Manter os nomes em português dentro do texto em inglês.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Que score as tarefas de texto e teste recebem?",
      "decision": "Ambiguidade 1, raciocínio 1, raio 2 e verificabilidade 0: rota sonnet com esforço médio, revisor opus e portão.",
      "basis": "operator.md é caminho sensível pela regra que o próprio card escreve, e o nível Pesado pede revisão por tarefa em opus; lib/routing.mjs dá essa rota com raio 2 e total 5.",
      "alternative": "Raio 1, com revisor sonnet.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Quais cards entram no teste de comportamento e onde fica a saída?",
      "decision": "E105, E109, E110, E115, E117, E118 e E127, mais cinco cards hipotéticos para docs fora e dentro de caminho sensível, efeito externo em 2 tarefas, subida de nível e conflito na esteira; saída numa pasta criada por mktemp -d fora do repositório.",
      "basis": "O roadmap não tem card só de docs nem card de 2 tarefas com efeito externo declarado que cubra as saídas esperadas da spec; os cards reais restantes exercitam os caminhos sensíveis e os casos de fronteira.",
      "alternative": "Usar só cards reais e deixar C1 a C4 sem exercício.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "O teto de 6.000 bytes das subseções vira teste permanente?",
      "decision": "Não; é um check da tarefa 2 que mede e falha acima de 6000 bytes LF.",
      "basis": "A spec trata o valor como mira e pede que o plano meça; operator.md não tem teto em prose-budget.",
      "alternative": "Asserção de tamanho dentro do teste E109.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "Onde entra a linha do nível no card do E109?",
      "decision": "Parágrafo próprio logo depois da linha Por quê, no documento de estratégia, fora dos blocos marcados e fora da pasta do roadmap.",
      "basis": "A spec e a definição de pronto do card pedem texto livre no corpo do card sem mudar o formato nem o checker.",
      "alternative": "Depois da definição de pronto.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {"id":"R7","question":"Como a linha do nível entra no card do E109, se a estratégia só muda por revisão aprovada?","decision":"Pelo orquestrador, depois do merge, como revisão v1.1 aprovada pelo dono delegado, seguindo events/09-revision.md § 3; não é tarefa da branch.","basis":"Regra 6 do roadmap-tracker; a definição de pronto do card na v1.0 pede a linha; o painel diz Approves: dono delegado.","alternative":"Editar a estratégia na branch do card sem subir a versão.","costIfWrong":"low","reversible":true,"scope":"local","contradicts":null}
  ],
  "needsPerson": [
    {
      "id": "H1",
      "kind": "decision",
      "what": "Esforço da revisão do card inteiro no nível Leve (médio, como na tabela do N09, ou alto, como no Workflow).",
      "why": "Mexe na tabela de roteamento, que é só com o dono (DEC-018 e pendência em state.md); pede medição do custo e dos escapes por nível.",
      "blocking": false,
      "workaround": "O texto sai com esforço alto em todos os níveis e diz que baixar pede medição e a decisão da pessoa."
    }
  ]
}
```
