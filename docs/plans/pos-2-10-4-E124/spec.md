# Spec E124 -- Agente enxuto para as etapas inline

## Intenção

As etapas do `roadmap-release` lançadas sem `agentType` começam com o prompt de sistema padrão e o `CLAUDE.md` do projeto, muito mais contexto que os agentes do plugin (REQ-021; N12 do plano de release pós-2.10.4). Este card cria dois agentes do plugin, um de passos mecânicos e um revisor somente leitura, e passa `agentType` em todas as chamadas inline do workflow pai e do filho de spec e plano. O E105 concluiu que o retrato do git é a causa do prefixo frio (relatório `docs/reports/2026-12-04-sonda-prefixo-cache.md`, seção Consequências), então o critério 3 se aplica: os passos mecânicos usam um tipo de agente só. Trocar o `agentType` muda o prompt de sistema e conta como mudança de chamada contada (REQ-027); a medida da primeira requisição fica para o lote pago do E128, sem execução paga aqui.

## Escopo

Dentro:

- `plugins/productivity-tools/agents/workflow-step.md` (novo): agente dos passos mecânicos e das correções inline.
- `plugins/productivity-tools/agents/workflow-reviewer.md` (novo): revisor somente leitura de spec, plano e conflitos.
- `plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js` e `release-specplan.js`: `agentType` em cada chamada inline, sem mudar texto de prompt, `model`, `effort`, `label`, `phase` nem `schema`.
- Testes: `skills/roadmap-release/workflow/flow.test.mjs` (critério 1) e `scripts/agent-contracts.test.mjs` (critério 2).
- Texto: `skills/roadmap-release/references/operator.md` (modo Agent: revisão de plano pelo revisor novo), `plugins/productivity-tools/README.md` (seção Agents) e `docs/diagrams/repo-architecture.{md,excalidraw}` (contagem de agentes, de 7 para 9).

Fora:

- `plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js` (R6).
- `script-runner`, `test-integrity`, `implementer`, `task-reviewer`, `final-reviewer`, `spec-author`, `plan-author`: tipos e contratos sem mudança (R3).
- Medida da primeira requisição e qualquer execução paga: lote do E128.
- `includeGitInstructions`: já recomendado no `operator.md` pelo E112 (DEC-043); este card não mexe nisso.

O que não fazer:

- Não mudar `model` nem `effort` de nenhuma chamada (modelo e esforço da tabela de roteamento só o dono em pessoa decide: item 5 de "Só o dono em pessoa decide" em `docs/plans/2026-12-03-plano-release-pos-2-10-4.md`), nem pôr `model` ou `effort` no frontmatter dos agentes novos.
- Não acrescentar nem remover chamada: a contagem de rótulos fica igual.
- Não reescrever texto de prompt (inclusive o da chamada `progress`, que grava o prep do E129).
- Não subir teto de tamanho em `size.test.mjs` nem em `discovery-slices.test.mjs`.
- Sem bump de versão, push ou tag; nenhum caminho local no texto commitado.

## Desenho

**Inventário das chamadas inline.** Medido no `release/pos-2.10.4` atual (com E122, E127, E129 e E123). Em `roadmap-release.js` as chamadas sem `agentType` são: `preflight-early` (`roadmap-release.js:1717`), `discovery-donot` (`:1764`), `preflight` (`:1905`), `gateOnce` (`:1959`, rótulos dos portões), `review-log` (`:2112`), `resume-review-log` (`:2129`), `clean-<stage>` (`:2148`), `reviewConflicts` (`:2164`, rótulos `sync-review`, `resync-review` e `merge-review`, chamados em `:2727`, `:2906` e `:2964`), `merge-risks` (`:2187`), `merge-effects` (`:2200`), `merge-fix-review` (`:2236`), `docs<k>` (`:2269`), `docs-measure<k>` (`:2283`), `cleanup` (`:2320`), `merge-fix-probe` (`:2333`), `resume-fix-review` (`:2340`), `resume-test-integrity` (`:2369`), `setup` (`:2417`), `progress` (`:2519`), `awaiting-person` (`:2577`), `clear-awaiting`/`effect-completed` (`:2591`), `launching` (`:2638`), `syncBranch` (`:2716`), a leitura de evidências `once` (`:2779`), `gates-fix<k>-review` (`:2864`), `pre-merge` (`:2892`), `delta-review` (`:2912`), `merge-locate` (`:2934`), `rollback` e `rollback-retry` (`:2943`, `:2944`), `merge` (`:2951`) e `report` (`:3072`). Em `release-specplan.js`: `commitAgent` (`release-specplan.js:797`, rótulos `<kind>-commit`), `spec-review` (`:893`), `spec-fix` (`:901`), `plan-commit` (`:982`), `plan-review` (`:1072`) e `plan-fix` (`:1081`). As demais chamadas já têm tipo: `script-runner` (por exemplo `roadmap-release.js:1611`, `:2211`, `:2669`; `release-specplan.js:743`, `:833`), `implementer` e `task-reviewer` pelos invólucros `implAgent` e `revAgent` (`roadmap-release.js:1990`, `:1991`), `test-integrity` (`:2732`), `final-reviewer` pelo `FRA` (`:2737`), `spec-author` (`release-specplan.js:864`) e `plan-author` (`:994`). Os números de linha são do estado atual e o plano os confere de novo.

**Peça 1: agente mecânico e revisor somente leitura.** Dois arquivos novos em `plugins/productivity-tools/agents/`, só com chaves da lista de 15 do `lint-plugin.mjs` (R1). `workflow-step.md`: `tools: Bash, Read, Write, Edit`, `omitClaudeMd: true`, sem `model` nem `effort`; corpo curto no padrão do `script-runner.md` (despachado por `agentType`, nunca pergunta, o prompt da chamada vence o arquivo), mais: faz só os passos que o prompt dá, na ordem dada; não decide sobre roadmap, escopo nem categoria de revisão além do que o prompt pede; escreve só os arquivos que o prompt nomeia ou que os passos dados produzem (a resolução de conflito de um merge que mandaram rodar, os arquivos sob as instruções de docs, temporários na pasta que o prompt dá); não abre `CLAUDE.md`, `AGENTS.md` nem arquivo para o qual o bloco PROJECT aponta, salvo quando o prompt manda corrigir uma spec ou um plano ou editar docs do projeto (`spec-fix`, `plan-fix`, `docs<k>`), ou quando um passo numerado do prompt nomeia o arquivo; um ponteiro sozinho ou a cláusula genérica "decisions cited in the PROJECT block, or the file it points to" não contam (R4). Essa regra vale acima do bloco PROJECT mesmo quando o bloco manda ler o arquivo, com uma ressalva de precedência no padrão de `script-runner.md:14` ("The call prompt wins over this file ... except ..."). Linhas de segurança: nunca dá push, tag, publica nem causa outro efeito externo, salvo quando o prompt diz que a pessoa autorizou aquele item; nunca edita `.claude/settings*.json` (`git config` continua permitido); nunca abre, imprime nem grava credencial, token ou arquivo `.env`, e escreve "provided through environment variable <NAME>" no lugar; a regra de stdin literal (`STDIN_RULE` de `agent-contracts.test.mjs:259`), uma vez; não inventa saída e devolve o que o esquema pede. `workflow-reviewer.md`: `tools: Read, Grep, Glob, Bash`, `omitClaudeMd: true`, sem `model` nem `effort`; corpo: só lê, nunca edita nem commita; classifica achados nas categorias e severidades que o prompt define; lê o arquivo para o qual o bloco PROJECT aponta só quando o prompt pede conferir decisões ou regras dele (as revisões de spec e plano pedem, `release-specplan.js:895`), com a mesma ressalva de precedência sobre o bloco PROJECT; as mesmas linhas de segurança (efeito externo, `.claude/settings*.json`, credenciais); diff ou log de mais de 400 linhas vai para um arquivo em `.pt-review/` e é lido com `Read` por `offset`/`limit`, nunca numa saída só de Bash; a regra de stdin literal, uma vez; descrição com "Not for per-task or final-branch reviews", para não colidir com `task-reviewer` e `final-reviewer`. Nenhum dos dois cita `superpowers` (`independence.test.mjs`) nem escreve o limite de cópia como número cru (`agent-contracts.test.mjs:215`).

**Peça 2: `agentType` em todas as chamadas inline.** Duas constantes no topo de cada workflow, `'productivity-tools:workflow-step'` e `'productivity-tools:workflow-reviewer'`, e `agentType: <constante>` no objeto de opções de cada chamada do inventário (R5). Vão para o revisor as chamadas de revisão com `schema: S_REVIEW` em opus: `spec-review`, `plan-review`, `reviewConflicts`, `merge-fix-review`, `resume-fix-review`, `gates-fix<k>-review` e `delta-review` (R2). Todas as outras do inventário vão para `workflow-step`, inclusive as que escrevem (`spec-fix`, `plan-fix`, `docs<k>`, `review-log`, `report`, `merge`). Nenhuma chamada muda `model`, `effort`, `label`, `phase`, `schema` nem texto de prompt; a chamada `progress` (`roadmap-release.js:2519`), que grava o prep do E129, só ganha a opção, e por isso a ruling R4 do E129 não pede texto novo. No modo Agent (DEC-023), o `operator.md` passa a mandar a revisão de plano para `productivity-tools:workflow-reviewer` (hoje "through the Agent tool with no `subagent_type`", `operator.md:188`) e a exceção de `operator.md:204` sai (R7). O mesmo trecho manda o orquestrador nomear no prompt da revisão de plano os arquivos que ela confere: a spec, o card, o `decisions.md` do roadmap e o arquivo de regras do projeto, para os comandos de teste (o revisor tem `omitClaudeMd`). O `operator.md` ganha também uma linha: depois de instalar ou atualizar o plugin, rodar `/reload-plugins` ou reiniciar a sessão antes de lançar o workflow ou os agentes (C4); o teste de seção em `independence.test.mjs:336-340` já exige que cada referência `productivity-tools:<nome>` exista em `agents/`. O `README.md` do plugin ganha as duas entradas na seção Agents (`plugins/productivity-tools/README.md:28`) e o diagrama passa de 7 para 9 agentes (`docs/diagrams/repo-architecture.md:53`, `:85`, e o texto "7 agents + 3 workflows" do `.excalidraw`, validado com `validate-excalidraw.mjs`).

**Peça 3: um tipo de agente só para os passos mecânicos (E105).** Como o retrato do git é a causa, todo passo mecânico inline usa o mesmo `workflow-step`, com as mesmas ferramentas e o mesmo corpo, para que agentes seguidos do mesmo modelo compartilhem o prefixo; nenhum passo mecânico ganha tipo próprio. `script-runner` e `test-integrity` ficam como estão: têm contrato de comando único e saída literal testado (`agent-contracts.test.mjs:11-20`, `:206-213`) e já tinham tipo antes deste card (R3).

**Critério 1 (executor simulado).** Em `flow.test.mjs`, um teste estático lê `roadmap-release.js` e `release-specplan.js`, acha cada chamada `agent(` fora de comentário com um varredor que pula strings e template literals (inclusive as interpolações `${...}` aninhadas) até o parêntese que fecha a chamada, toma o último argumento como objeto de opções e exige nele `agentType` (ou a chamada por `implAgent`, `revAgent` ou `...FRA`), e a falha nomeia o arquivo e o número da linha da chamada (C1). Se o varredor se mostrar frágil (falso positivo ou chamada perdida no inventário), o plano usa o invólucro `stepAgent` que R5 já admite e o teste passa a exigir que nenhuma chamada `agent(` direta fique sem tipo fora das definições dos invólucros; outro roda o caminho feliz do executor simulado (`exec` de `fixtures/flow-exec.mjs`, como o teste de `flow.test.mjs:3536`) e mais os caminhos que passam por revisão de conflito, correção de merge, correção de portão e retomada já usados em `flow.test.mjs` (por exemplo os de `:291`, `:349` e `:447`), e exige que toda chamada registrada tenha `opts.agentType`, que as revisões listadas na Peça 2 tenham `workflow-reviewer` e as demais inline `workflow-step`. A contagem de rótulos do caminho feliz fica a mesma (`ANTES` de `flow.test.mjs:3535` e a soma de `:3543` sem mudança), e o teste guarda a lista `[label, model, effort]` do caminho feliz igual à de antes do card (modelo e esforço não mudam; item 5 de "Só o dono em pessoa decide" do plano de release).

**Critério 2 (contratos sem regra do `CLAUDE.md`).** Em `agent-contracts.test.mjs`, um teste por agente novo: frontmatter com `omitClaudeMd: true`, sem `model:` nem `effort:`, `tools` exatamente como na Peça 1; corpo com a regra de não perguntar, a precedência do prompt com a ressalva de que a regra de não ler vence o bloco PROJECT, a regra de não abrir `CLAUDE.md`/`AGENTS.md` com as exceções exatas da Peça 1 (no `workflow-step`: `spec-fix`, `plan-fix`, `docs<k>` ou passo numerado que nomeia o arquivo; ponteiro sozinho não conta), as três linhas de segurança (efeito externo só autorizado, nunca editar `.claude/settings*.json`, nunca abrir, imprimir nem gravar credencial, token ou `.env`) e, no `workflow-step`, o limite do que ele escreve; nenhuma frase que remeta a regra ao `CLAUDE.md` ("see CLAUDE.md", "follow CLAUDE.md" e afins). Os dois entram na lista explícita do teste de stdin (`agent-contracts.test.mjs:265`) e na lista `names` (`:9`) do teste de dígitos e da palavra proibida.

**Plugin instalado sem os agentes novos (C4).** Se o registro de agentes não foi recarregado, a primeira chamada tipada com um agente novo falha. Essa chamada é a primeira do workflow que lança agente novo: `preflight-early` (`roadmap-release.js:1717`) quando a medida antecipada corre, senão `discovery-donot` (`:1764`), que só lê, e depois `preflight` (`:1905`); antes delas só corre a leitura da discovery pelo `script-runner`, que não grava nada. O plano confere que um resultado nulo ou uma exceção dessa chamada encerra a execução com erro de infraestrutura (`kind: 'infra'` ou o `status: 'error'` do workflow) antes de qualquer escrita, como já fazem as chamadas que tratam agente nulo (por exemplo `roadmap-release.js:2168`). Uma execução retomada a partir de uma versão anterior não pede mudança: o token novo de cada invocação entra na primeira chamada de agente e faz toda chamada diferir, de modo que o runtime não devolve resultado guardado de uma versão antiga (`roadmap-release.js:1442-1443`), e o estado da retomada vem das branches e dos registros, não das sessões dos agentes. Como o runtime do Workflow informa um `agentType` desconhecido (exceção, resultado nulo ou mensagem) não é verificável no repositório; no ciclo de desenvolvimento (`claude --plugin-dir` com o checkout, ou `claude plugin marketplace add` local mais `/reload-plugins`) confere-se, sem execução paga, que os dois tipos aparecem na lista de agentes da sessão, e o comportamento com tipo desconhecido fica registrado como não medido até a primeira execução real do lote do E128.

**Critério 3.** Conferido pelo revisor opus delegado: o inventário acima mostra um único tipo (`workflow-step`) em todos os passos mecânicos inline, e o teste do critério 1 o fixa.

**Tamanho.** `roadmap-release.js` mede 252.016 caracteres LF; os testes permitem 255.000 (`size.test.mjs`) e 286.500 (`discovery-slices.test.mjs:123`), e o E125 ainda cresce o mesmo arquivo. Teto próprio do E124: no máximo 1.000 caracteres LF a mais em `roadmap-release.js` (até 253.100 no total) e 400 a mais em `release-specplan.js` (teto 120.000). Cerca de 32 chamadas com `agentType: STEP, ` mais as constantes cabem nisso sem tirar nada do arquivo; se a medida passar, o excedente sai trocando as opções repetidas por um invólucro `stepAgent` no padrão de `implAgent` (`roadmap-release.js:1990`), nunca por texto de prompt (R5). `coordinator.js` fica fora (R6).

## Deixado para o plano

- Conferir de novo o inventário e os números de linha no início da implementação.
- Escolher os caminhos do executor simulado do critério 1 de modo que cada rótulo do inventário apareça ao menos uma vez, ou justificar os que só o teste estático cobre.
- Ordem das tarefas (agentes e contratos antes do workflow; texto por último) e a medida final de tamanho dos dois arquivos.
- Card Pesado (caminhos sensíveis: workflow e `agents/*.md`): revisão por tarefa.

```json data
{
  "schema": "spec/1",
  "id": "E124",
  "title": "Agente enxuto para as etapas inline",
  "mode": "interactive",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dado o executor simulado, quando roda, então toda chamada inline tem agentType e a contagem de rótulos é a esperada {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dados os agentes novos, quando os contratos rodam, então não dependem de regra do CLAUDE.md {verify: test; evidence: node --test plugins/productivity-tools/scripts/agent-contracts.test.mjs}"
    },
    {
      "id": "AC3",
      "text": "Dado o E105 concluído com o retrato do git como causa, quando os passos mecânicos são lançados, então usam um tipo de agente só; sem essa causa, o critério não se aplica {verify: human; evidence: revisor opus delegado, na revisão do card}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Como definir os dois agentes novos (nome, ferramentas, modelo, CLAUDE.md)?",
      "decision": "workflow-step (Bash, Read, Write, Edit) e workflow-reviewer (Read, Grep, Glob, Bash), ambos com omitClaudeMd: true e sem model nem effort no frontmatter, para que cada chamada mantenha o modelo e o esforço de hoje.",
      "basis": "O N12 pede agente mecânico com Bash, Read, Write e omitClaudeMd e um revisor somente leitura; as correções inline (spec-fix, plan-fix) editam arquivo e pedem Edit; o script-runner já roda sem model no frontmatter (agent-contracts.test.mjs:19) e modelo e esforço da tabela de roteamento só o dono em pessoa decide (item 5 de 'Só o dono em pessoa decide' no plano de release pós-2.10.4).",
      "alternative": "Agente mecânico só com Bash, Read e Write, e correções inline por outro tipo; ou model fixo no frontmatter.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Quais chamadas inline vão para o revisor e quais para o agente de passos?",
      "decision": "Revisor: spec-review, plan-review, reviewConflicts, merge-fix-review, resume-fix-review, gates-fix-review e delta-review (S_REVIEW em opus). Todas as outras inline, inclusive spec-fix, plan-fix, docs, review-log, report e merge, vão para workflow-step.",
      "basis": "O card pede revisor somente leitura para spec, plano e conflitos; as demais chamadas seguem passos dados pelo prompt ou escrevem arquivos que o prompt nomeia.",
      "alternative": "Mandar spec-fix e plan-fix ao implementer, que traz contratos de CAPTURE e teste primeiro alheios a essas correções.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "O que conta como passo mecânico para o critério 3 (um tipo de agente só)?",
      "decision": "Todo passo inline que não é revisão usa workflow-step; script-runner e test-integrity, que já tinham tipo e contrato próprio de comando único, ficam como estão.",
      "basis": "O N12 trata o script-runner como referência existente; seu contrato de uma chamada Bash e saída literal é testado (agent-contracts.test.mjs:11-20, :206-213) e o coordinator.js também o usa.",
      "alternative": "Fundir script-runner no workflow-step e trocar o tipo de todas as chamadas dele, o que mexe no coordinator e em cerca de 15 asserções de flow.test.mjs.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Os prompts dos passos mecânicos saem sem o bloco PROJECT?",
      "decision": "O bloco PROJECT fica nos prompts; os corpos dos agentes novos proíbem abrir CLAUDE.md, AGENTS.md ou arquivo para o qual o bloco aponta, e essa regra vence o bloco mesmo quando ele manda ler o arquivo (ressalva de precedência no padrão de script-runner.md:14). O workflow-step só lê esse arquivo quando o prompt manda corrigir spec ou plano ou editar docs do projeto (spec-fix, plan-fix, docs<k>) ou quando um passo numerado o nomeia; ponteiro sozinho ou a cláusula genérica de decisões citadas no bloco não contam. O workflow-reviewer lê quando o prompt pede conferir decisões ou regras dele, com a mesma ressalva. AC2 testa as duas redações.",
      "basis": "projectContext (roadmap-release.js:1476) pode trazer regra inline de um consumidor, e tirá-lo de COMMON_SLIM_BASE (:1893) mudaria texto de prompt; a instrução de não ler é a segunda saída que o N12 admite.",
      "alternative": "Tirar o bloco PROJECT de COMMON_SLIM_BASE.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Qual teto de tamanho o E124 usa e como o agentType entra no código?",
      "decision": "No máximo 1.000 caracteres LF a mais em roadmap-release.js (até 253.100) e 400 a mais em release-specplan.js; agentType explícito por constante em cada chamada; se passar, um invólucro stepAgent no padrão de implAgent; nada sai do arquivo e nenhum teto de teste muda.",
      "basis": "Cerca de 32 chamadas a cerca de 16 caracteres mais as constantes dão uns 650; sobram cerca de 1.900 até os 255.000 de size.test.mjs para o E125.",
      "alternative": "Invólucro desde o início, menor mas menos visível nas buscas por agentType dos testes existentes.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "O coordinator.js entra no escopo?",
      "decision": "Não; fica fora.",
      "basis": "REQ-021 fala das etapas inline do roadmap-release; o coordinator.js tem cerca de 449 de folga sob os 95.000 da DEC-044 e entrar pediria DEC de teto sem necessidade clara.",
      "alternative": "Incluir o coordinator com nova DEC de teto.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R7",
      "question": "O modo Agent (DEC-023) acompanha a troca?",
      "decision": "Sim, só em texto: o operator.md manda a revisão de plano do modo Agent para productivity-tools:workflow-reviewer, com o mesmo opus e esforço médio, tira a exceção de 'never general-purpose', manda o orquestrador nomear no prompt da revisão os arquivos que ela confere (spec, card, decisions.md e o arquivo de regras do projeto para os comandos de teste) e ganha a linha de /reload-plugins ou reinício antes de lançar (C4).",
      "basis": "A revisão de plano do modo Agent é a única etapa sem tipo de agente nesse modo (operator.md:188, :204), e o executor vigente é o modo Agent; com omitClaudeMd o revisor só vê as regras do projeto se o prompt nomear o arquivo. Opus e esforço médio ficam, então a tabela de roteamento não muda.",
      "alternative": "Deixar o modo Agent como está e limitar o card ao Workflow.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": [
    {
      "id": "H1",
      "kind": "decision",
      "what": "DEC de gasto do lote pago da 2.13.0 (E128), que mede a primeira requisição dos agentes novos.",
      "why": "REQ-027: trocar o agentType muda chamada contada; o ganho só se confirma medido, e gasto pede o dono.",
      "blocking": false,
      "workaround": "Os critérios 1 a 3 não dependem da medida; ela fica no relatório do E128."
    }
  ],
  "externalEffects": [],
  "edgeCases": [
    {
      "id": "C1",
      "input": "Chamada inline nova acrescentada depois por outro card (E125, E126) sem agentType.",
      "expected": "O teste estático do critério 1 falha e nomeia a linha da chamada."
    },
    {
      "id": "C2",
      "input": "Chamada cujo modelo escala por tentativa ou por tier (spec-fix, plan-fix, rollback-retry).",
      "expected": "O agentType é o mesmo em todas as tentativas e model e effort seguem a regra de hoje."
    },
    {
      "id": "C3",
      "input": "Revisão de spec ou plano que precisa de decisão citada no arquivo para o qual o bloco PROJECT aponta.",
      "expected": "O workflow-reviewer lê esse arquivo porque o prompt pede conferir as decisões; o omitClaudeMd só tira a carga automática."
    },
    {
      "id": "C4",
      "input": "Plugin instalado sem os agentes novos no registro (sessão sem /reload-plugins nem reinício depois da atualização).",
      "expected": "A primeira chamada tipada com agente novo falha e a execução para com erro de infraestrutura antes de gravar qualquer coisa; o operator.md manda rodar /reload-plugins ou reiniciar antes. Retomada a partir de versão anterior não pede mudança, porque o token novo de cada invocação impede o reuso de resultados guardados (roadmap-release.js:1442-1443). Como o runtime relata um agentType desconhecido não é verificável no repositório: no ciclo de desenvolvimento confere-se sem execução paga que os dois tipos aparecem na lista de agentes, e o resto fica não medido até o lote do E128."
    }
  ]
}
```
