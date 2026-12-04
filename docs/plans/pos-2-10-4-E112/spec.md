# Spec E112 -- Sonda de ambiente, de saúde e de autorizações

Card E112 da estratégia `docs/plans/2026-12-04-roadmap-pos-2-10-4.md` (roadmap `docs/plans/roadmap-pos-2-10-4/`), N07 do plano de release (SRC-02). REQs: REQ-003, REQ-011, REQ-063. Decisão vigente no assunto: DEC-019 (D13: a lista antecipada não é pré-autorização). Depende de E103 e E109, já na `release/pos-2.10.4`.

## Intent

Duas paradas caras ficam visíveis antes do lançamento. (1) Um ambiente quebrado (ferramenta ausente, `jq` que devolve `\r`, criação de processos lenta) hoje só aparece quando um gate cai horas depois; o `preflight.mjs` passa a medir isso e reprova quando um gate configurado usa a ferramenta quebrada. (2) As autorizações externas de um plano já escrito hoje só são pedidas pela execução que para nelas; uma opção nova do `preflight.mjs` lista, para um plano existente, os itens no formato `@fingerprint` que a execução vai pedir, para a pessoa responder item a item antes do `run`. Nada é autorizado pela lista.

## Scope

Dentro:

- `plugins/productivity-tools/skills/roadmap-release/scripts/preflight.mjs`: sondas de ambiente e saúde no `runPreflight`, campo novo `environment` na saída, e a opção `--authorize-external` no modo principal da CLI.
- `plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs`: testes com ambiente simulado e plano simulado.
- `plugins/productivity-tools/skills/roadmap-release/SKILL.md` (passo 2: campo `environment` na lista impressa; fluxo recomendado com efeito externo) e `references/operator.md` (seção "Authorizing external effects": `plan-only`, a lista, uma resposta da pessoa, `run`).
- `plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs`, só se a lista de campos impressos for conferida por ele.

Fora:

- `roadmap-release.js`, `coordinator.js` e as libs embutidas de `plugins/productivity-tools/lib/` não mudam (REQ-003, DEC-020). O fingerprint é lido do `.js` como está.
- A saída de `discover` (com e sem `--slice`) não muda.
- `envFacts`, escrito pelo agente de preflight dentro do Workflow, não muda.
- A duração do G1 não é medida pelo preflight (R7).
- A recomendação do E105 sobre o retrato do git: só entra se a sonda E105 concluir com essa causa (R9). Hoje a sonda não rodou.
- Autorização presa a cada item (backlog, só com o dono) e troca de fingerprint em retomada (N15, E115/E121) ficam fora.

O que não fazer:

- Não escrever nada em `authorizeExternal`, em `resumeArgs`, em arquivo de configuração nem no repositório a partir da lista; a lista só é impressa (DEC-019).
- Não rodar gate, instalação nem comando de efeito externo nas sondas; as sondas rodam só `git`, `jq` e `flock` com entrada fixa e sem efeito.
- Não acrescentar uma quinta pergunta ao `SKILL.md` (R10).
- Não citar nomes de projetos nem caminhos locais nos textos novos (repositório público).

## Design

**AC1 -- ferramenta quebrada usada por gate vira erro; sem uso, aviso.** Em `preflight.mjs`, uma função exportada nova `probeEnvironment({ platform, root, run })` mede: presença de `flock` (`flock --version`), presença e fim de linha do `jq` (`jq -n -r '"x"'`, sem entrada), `core.fileMode` do repositório (só `win32`) e a taxa de criação de processos (só `win32`: 10 chamadas de `git --version`, mediana em ms; R6). `run` é o executor de processo injetável (padrão: `spawnSync` com `stdio` de entrada `ignore`, sem shell, prazo de 10 s por chamada), e é por ele que o teste simula o ambiente. ENOENT, saída diferente de 0 e `\r` na saída contam como quebrada e podem virar erro pela R4; exceção: no `win32`, ENOENT conta como "não medida" (só aviso, dizendo que a sonda não usa o PATH do Git Bash). Estouro de prazo conta como "não medida": sempre aviso, nunca erro (C4). Uma função pura exportada `environmentFindings(facts, gates)` cruza os fatos com os gates: uma ferramenta quebrada usada por um gate da configuração vai para `errors` com o nome do gate e o que falhou (R4); sem gate que a use, vai para `warnings`. Usada por um gate = o nome aparece como token de comando no `cmd`: precedido de início, espaço ou um de `|;&(`, e seguido de espaço, fim ou um de `|;&)`. Nome dentro de caminho ou de nome composto (`jq-check.mjs`, `scripts/jq/`) não conta. `core.fileMode` verdadeiro no Windows e a mediana de criação de processos acima do limite vão sempre para `warnings`, com a recomendação de rodar no WSL ou reiniciar a máquina (R5). `runPreflight` (`preflight.mjs:781`) chama as duas dentro do bloco que já roda com `config` válido (`preflight.mjs:836`), recebe a opção nova `probe` (padrão: o executor real) e devolve o campo novo `environment` (`{ platform, tools: [{ name, ok, why, usedBy }], fileMode, spawnMedianMs }`) no objeto de `preflight.mjs:892` (R8). Os campos atuais não mudam. O teste em `preflight.test.mjs` usa os auxiliares de repositório temporário que o arquivo já tem (`preflight.test.mjs:204` e `:224`) e um `probe` simulado: `jq` com `\r` e um gate cujo `cmd` cita `jq` dão um item em `errors`; o mesmo `jq` sem gate que o cite dá só um item em `warnings`, com `errors` vazio; um gate que só cita `jq` dentro de caminho ou nome composto (`jq-check.mjs`, `scripts/jq/`) dá também só `warnings`. `SKILL.md` passo 2 (`SKILL.md:30`) ganha `environment` na lista de campos impressos e uma frase: os erros de ambiente param no mesmo ponto que os outros `errors`.

**AC2 -- lista de autorizações no formato `@fingerprint`, sem autorizar nada.** A CLI principal (`preflight.mjs:928-953`) ganha `--authorize-external '<lista JSON atual>'`, com `--deliverable <E>[,<E>...]` (obrigatório; R3), `--plan-ref <rev>` e `--branch-prefix <p>` (padrão `feat/`, o mesmo de `roadmap-release.js:1666`). Com a opção, o script não roda o preflight de permissões: imprime `{ tool: 'release-authorizations', authorizes: false, deliverables: [...], gates: [...], warnings }` e sai 0 (1 só em erro de leitura ou de argumento). A lista atual passa por `parseAuthorizeExternal` (`lib/external-auth.mjs:2`); lista inválida é erro de argumento. Para cada entregável (R3): o plano é lido de `<plan-ref>:docs/plans/<slug>-<E>/plan.md`, senão do ramo `<branch-prefix><E>`, senão do arquivo na árvore de trabalho (R2), com o caminho de `artifactPaths` (`roadmap-release.js:1157`) e o `slug` calculado como em `preflight.mjs:677`. O blob é `git rev-parse <rev>:<caminho>` (ou `git hash-object` do arquivo na árvore, com aviso de que o fingerprint só vale se o arquivo for commitado sem mudança). O blob tem de casar `^[0-9a-f]{40,64}$`; sem blob válido o entregável sai como em C2 (aviso, sem itens), nunca com o fingerprint calculado pelas tarefas. `git hash-object` usa os filtros do repositório (com `--path` do plano), nunca `--no-filters`. Os dados do plano saem do bloco de dados por `readDataBlock` (`lib/data-block.mjs:58`). As funções puras vêm do `.js` como está, por `loadPure` (`workflow/load-pure.mjs`), carregado só quando a opção é usada (R1): `planFingerprint` (`roadmap-release.js:796`), `tasksFromPlan` (`:506`), `externalHold` (`:821`), `normalizePlanAc` (`:381`), `evidenceHolds` (`:841`) e `evidenceGaps` (`:396`). `loadPure` é chamado sem caminho (lê só o `roadmap-release.js` da mesma cópia do plugin); a CLI não aceita caminho do `.js`. Se `loadPure` falhar ou faltar qualquer das seis funções, a opção sai 1 com o motivo e não imprime lista; nunca imprime lista vazia nesse caso. Saem por entregável: `fingerprint`, `planSource`, `items` (cada tarefa com `externalHold` não nulo, item `E<n>:T<m>@<fp>` com o título da tarefa e o `externalDedupe`; cada critério de `evidenceHolds`, item `E<n>:AC<k>@<fp>` com os comandos) e `stops` (as lacunas de `evidenceGaps` do plano contra os critérios do card, que vão parar a execução; R11). Os critérios do card vêm de `parseRoadmapTexts`, já importado em `preflight.mjs:12`. `gates` lista cada gate `restricted` da configuração cujo `gate:<nome>` não está na lista atual. Item já presente na lista atual, nu ou preso ao mesmo fingerprint, não aparece. O teste monta um repositório temporário com um roadmap, um plano commitado num ramo `feat/E1` (o workflow usa `${PREFIX}${E}`, `roadmap-release.js:2265`) com uma tarefa `external: true` e uma linha de evidência externa, e confere: o item sai como `E1:T<m>@<8 hex>` igual a `planFingerprint([], blob)`; com o item na lista atual, ele some; `authorizes` é `false`; nenhum arquivo do repositório, do git common dir ou das configurações muda (listagem antes e depois). `SKILL.md` (regra de `authorizeExternal`, `SKILL.md:18`) e `operator.md` (seção "Authorizing external effects", `operator.md:46-56`) recomendam, quando o plano tem efeito externo: `plan-only`, a lista, uma resposta da pessoa item a item, e `run` com os itens que ela aprovou (R10). O texto diz que a lista não autoriza nada e que a resposta é da pessoa (DEC-019). A regra de `authorizeExternal` (`SKILL.md:18`) ganha uma terceira fonte: um item da lista do `preflight --authorize-external` que a pessoa nomeou na resposta à pergunta (4). Na execução `plan-only` seguida da lista, a pergunta (4) cobre os itens da lista e continua sendo uma pergunta só. Para essa lista, um "sim" genérico não autoriza nada: a pessoa nomeia cada item pelos nomes da pergunta (entregável e número da tarefa ou critério quando os títulos se repetem); o skill copia o item exato da lista, com `@fingerprint`, sem pedir que ela digite o fingerprint. Item não nomeado fica retido. Nunca entra a forma nua. O `run` seguinte leva `mode: "run"`, os entregáveis do `plan-only` e, em `authorizeExternal`, a lista atual mais só os itens nomeados (um `gate:<nome>` como está); sem nenhum item nomeado, nada é lançado pela lista. Nem agente nem delegado responde por ela. A saída da lista não tem campo `authorizeExternal`, `resumeWith` nem `resumeArgs`, nem um vetor pronto para colar. O texto novo não toca a seção "Diagnosing a stop" que o E113 acrescenta.

**AC3 -- recomendação do E105 no `operator.md`, condicionada.** A sonda E105 não rodou (espera o login do dono). O caminho que vale sem ela: o `operator.md` não ganha recomendação sobre o retrato do git, e o critério não se aplica (R9). O revisor delegado confere, na revisão do card, o estado do E105 no `state.md`: se ele concluiu com o retrato do git como causa, a recomendação de configurar a sessão que lança o workflow tem de estar na seção "Agent mode and the integration queue" ou "Launch and discovery" do `operator.md`; se não concluiu, ou concluiu com outra causa, confere que nenhuma recomendação foi escrita sem a sonda. Se o E105 concluir depois da integração com o retrato do git como causa, a recomendação entra numa mudança própria, como consequência registrada no log pelo critério 2 do E105; o E112 não reabre e integra sem esperar o E105.

**Saída de `discover`.** `discoverCli` (`preflight.mjs:896-925`) e `discoverRoadmap` (`preflight.mjs:655`) não mudam; os testes de `discover` que já existem em `preflight.test.mjs` continuam verdes sem edição, o que prova a definição de pronto.

## Left for the plan

- Divisão em tarefas por fatia (sondas; lista de autorizações; textos de `SKILL.md` e `operator.md`), com o nível do modo Agent: `SKILL.md` e `operator.md` são caminhos sensíveis (Pesado).
- O texto exato das mensagens de `errors` e `warnings` e o nome final das chaves do campo `environment`.
- Se `docs.test.mjs` precisa de ajuste pela lista de campos impressos no passo 2.
- O teste de comportamento do `SKILL.md` pedido em `.claude/rules/skills.md`, porque o fluxo recomendado muda.
- Gates de integração: G7 e G2 a G6 (DEC-024).

```json data
{
  "schema": "spec/1",
  "id": "E112",
  "title": "Sonda de ambiente, de saúde e de autorizações",
  "mode": "interactive",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dado um ambiente simulado com ferramenta quebrada usada por um gate, quando o preflight roda, então reporta erro; sem uso, aviso {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dado um plano com efeito externo, quando a lista de autorizações é pedida, então sai no formato @fingerprint e nada é autorizado sozinho {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs}"
    },
    {
      "id": "AC3",
      "text": "Dado o E105 concluído com o retrato do git como causa, quando o operator.md é lido, então recomenda a configuração na sessão que lança o workflow; sem essa causa, o critério não se aplica {verify: human; evidence: revisor opus delegado, na revisão do card}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "De onde o preflight tira o cálculo do fingerprint e das retenções, se o roadmap-release.js e as libs embutidas não podem mudar (REQ-003)?",
      "decision": "Carregar as funções puras do roadmap-release.js como está, por workflow/load-pure.mjs, só quando --authorize-external é usado.",
      "basis": "planFingerprint, externalHold, evidenceHolds e evidenceGaps só existem no bloco puro do .js; ler a mesma fonte dá o mesmo fingerprint sem cópia que possa divergir, e o .js fica idêntico byte a byte.",
      "alternative": "Copiar as funções para o preflight.mjs com teste de paridade contra o .js.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Qual revisão do plano dá o fingerprint da lista?",
      "decision": "--plan-ref quando dado; senão o ramo <branch-prefix><E>; senão o arquivo na árvore de trabalho por git hash-object, com aviso de que o fingerprint só vale se o arquivo for commitado sem mudança.",
      "basis": "O workflow calcula o fingerprint pelo blob do plano commitado no ramo do entregável (roadmap-release.js:2800 e :2936); o plan-only deixa o plano nesse ramo.",
      "alternative": "Ler só a árvore de trabalho.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Para quais entregáveis a lista é calculada?",
      "decision": "--deliverable é obrigatório (os entregáveis da execução plan-only); sem ele, erro de argumento, saída 1.",
      "basis": "Evita lista em bloco sobre cards que não vão rodar e planos velhos em ramos antigos (DEC-019).",
      "alternative": "Sem a opção, todo card aberto cujo plano é encontrado pela regra de R2.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Quando uma ferramenta quebrada conta como usada por um gate?",
      "decision": "Quando o nome aparece como token de comando no cmd de um gate da configuração validada: precedido de início, espaço ou um de |;&( e seguido de espaço, fim ou um de |;&). Nome dentro de caminho ou de nome composto (jq-check.mjs, scripts/jq/) não conta; o teste cobre esse caso com resultado só em warnings. Exceção: no win32, ENOENT conta como 'não medida' e dá só aviso, mesmo com gate que use a ferramenta, porque a sonda não usa o PATH do Git Bash.",
      "basis": "O preflight só conhece o cmd dos gates; o plano N07 pede erro quando um gate configurado usa a ferramenta. Casar só tokens de comando evita erro falso por caminho ou nome composto; uso indireto por script não é visto e fica como aviso.",
      "alternative": "Chave nova por gate em release.config.json declarando as ferramentas usadas.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Quais sondas rodam em cada plataforma e qual delas pode reprovar?",
      "decision": "flock e jq (presença e fim de linha) em toda plataforma, com erro só sob R4; core.fileMode e a taxa de criação de processos só no win32, sempre como aviso com a recomendação de WSL ou reinício.",
      "basis": "Ferramenta ausente quebra gate em qualquer sistema; fileMode e a lentidão de processos foram medidos só no Windows e não derrubam gate sozinhos.",
      "alternative": "Todas as sondas só no Windows.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "Como medir a taxa de criação de processos e quando avisar?",
      "decision": "10 chamadas de git --version, mediana em ms; aviso acima de 100 ms por processo.",
      "basis": "git já é exigido pelo preflight e não tem efeito; 10 chamadas custam cerca de um segundo num ambiente saudável. O limite é inicial e só gera aviso.",
      "alternative": "Reaproveitar o modo procs do verify-run.mjs, que só lista processos e não mede criação.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R7",
      "question": "O preflight grava a duração do G1, como diz o N07?",
      "decision": "Não neste card: o preflight não roda gates; a duração por comando já sai em durationMs do capture.mjs e é lida pelo coletor do N01.",
      "basis": "Rodar o G1 no preflight custaria minutos a cada lançamento; os critérios do card não pedem a duração. Na integração, o log registra que a duração do G1 do N07 fica fora do E112, coberta pelo durationMs do capture.mjs lido pelo coletor do N01; se o coletor não a ler, vira item de backlog.",
      "alternative": "Rodar o G1 dentro do preflight e gravar a duração.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R8",
      "question": "Onde sai o resultado das sondas?",
      "decision": "Campo novo environment na saída do preflight, mais os textos em errors e warnings; envFacts não muda.",
      "basis": "O plano N07 permite warnings ou campo próprio; um campo próprio dá dados para o relatório sem mudar a leitura dos campos atuais.",
      "alternative": "Só textos em warnings e errors.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R9",
      "question": "O que fazer com o AC3 enquanto a sonda E105 não rodou?",
      "decision": "Nada muda no operator.md sobre o retrato do git; o critério não se aplica e o revisor confere o estado do E105 na revisão do card.",
      "basis": "O próprio critério diz que sem essa causa ele não se aplica; escrever a recomendação antes da sonda seria presumir o resultado.",
      "alternative": "Escrever a recomendação já, como hipótese.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R10",
      "question": "Como o fluxo plan-only, lista, resposta e run cabe no limite de quatro perguntas do SKILL.md?",
      "decision": "A regra de authorizeExternal (SKILL.md:18) ganha uma terceira fonte: um item da lista do preflight --authorize-external que a pessoa nomeou na resposta à pergunta (4). Na execução plan-only seguida da lista, a pergunta (4) cobre os itens da lista e continua sendo uma pergunta só. Para essa lista, um 'sim' genérico não autoriza nada: a pessoa nomeia cada item pelos nomes da pergunta (entregável e número da tarefa ou critério quando os títulos se repetem); o skill copia o item exato da lista, com @fingerprint, sem pedir que ela digite o fingerprint. Item não nomeado fica retido. Nunca entra a forma nua. Nem agente nem delegado responde por ela. A saída da lista não tem campo authorizeExternal, resumeWith nem resumeArgs, nem um vetor pronto para colar.",
      "basis": "DEC-019 exige resposta da pessoa por item; o SKILL.md já limita a quatro perguntas e a pergunta (4) é a de autorização.",
      "alternative": "Uma quinta pergunta própria da lista.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R11",
      "question": "Quais são as evidências que vão parar a execução?",
      "decision": "As lacunas de evidenceGaps do plano contra os critérios do card, em stops; as linhas de evidência externas viram itens E<n>:AC<k>@<fp>.",
      "basis": "evidenceGaps é o que o workflow usa para reprovar o plano antes de rodar; as linhas externas são retidas por evidenceHolds.",
      "alternative": "Listar também os critérios human e blocked.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": [],
  "externalEffects": [],
  "edgeCases": [
    {
      "id": "C1",
      "input": "Item da lista atual já presente nu (E1:T2) ou preso ao mesmo fingerprint.",
      "expected": "O item não aparece na lista."
    },
    {
      "id": "C2",
      "input": "Plano não encontrado em nenhuma das fontes de R2.",
      "expected": "O entregável sai com aviso e sem itens; o script não falha pelos outros entregáveis."
    },
    {
      "id": "C3",
      "input": "Lista atual com item inválido.",
      "expected": "Erro de argumento com o texto de parseAuthorizeExternal, saída 1, nada impresso como lista."
    },
    {
      "id": "C4",
      "input": "Ferramenta ausente (ENOENT), saída diferente de 0, \\r na saída, ou sonda que estoura o prazo de 10 s.",
      "expected": "ENOENT, saída diferente de 0 e \\r contam como quebrada, com o motivo, e podem virar erro pela R4. Exceção: no win32, ENOENT conta como 'não medida' (só aviso, dizendo que a sonda não usa o PATH do Git Bash). Estouro de prazo conta como 'não medida': sempre aviso, nunca erro. A sonda do jq não usa entrada (jq -n -r '\"x\"'). O preflight não trava."
    }
  ]
}
```
