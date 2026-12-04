# Plano E112 -- Sonda de ambiente, de saúde e de autorizações

Spec: `spec.md` desta pasta. Execução em worktree própria sobre `release/pos-2.10.4`; gates de integração em `docs/plans/pos-2-10-4-pre-merge-gates.json` (G2 a G7, DEC-024). Nível do modo Agent: Pesado (`SKILL.md`, `operator.md` e autorização são caminhos sensíveis). Card sensível: a lista nunca autoriza nada, nunca grava nada e nunca oferece vetor pronto para colar.

Os `R<n>` e `C<n>` citados nas tarefas são os da spec; as decisões do plano ficam em `rulings` no bloco de dados.

Caminhos curtos usados abaixo, todos sob `plugins/productivity-tools/skills/roadmap-release/`: `scripts/preflight.mjs`, `scripts/preflight.test.mjs`, `SKILL.md`, `references/operator.md`, `workflow/load-pure.mjs`, `workflow/roadmap-release.js`.

Testes globais que alcançam os arquivos tocados e continuam verdes: `workflow/docs.test.mjs` (regexes do passo 2 e do passo 4 do `SKILL.md`, e de `operator.md`), `workflow/review.test.mjs:883` (lê o fonte de `preflight.mjs`), `scripts/preflight.test.mjs:559` (o preflight não copia o parser), `plugins/productivity-tools/scripts/independence.test.mjs` (nomes proibidos em arquivos não-teste e a seção de modo Agent do `operator.md`) e `plugins/productivity-tools/scripts/copy-budget.test.mjs:186` (`discover --slice`).

Os testes novos simulam as ferramentas pelo executor injetável: a suíte roda também no Windows e num contêiner sem rede, sem depender de `flock` ou `jq` instalados.

## Tarefas

### Tarefa 1: Sondas de ambiente e de saúde no preflight

Arquivos: `scripts/preflight.mjs` e `scripts/preflight.test.mjs`.

Testes primeiro, com um executor falso `run(cmd, args, { cwd }) -> { status, stdout, error, ms }`; ver falhar, implementar, ver passar. Casos:

- `jq` com `\r` na saída e um gate cujo `cmd` usa `jq` como comando: um item em `errors`, com o nome do gate e o motivo;
- o mesmo `jq` sem gate que o cite: um item só em `warnings`, `errors` vazio;
- gate que cita o nome só dentro de caminho ou nome composto (`node scripts/jq-check.mjs`, `ls scripts/jq/`): só `warnings`;
- cada separador de R4 conta como uso (`a|jq .`, `x;flock f y`, `(jq .)`, `a && jq`);
- `ENOENT` (fora do `win32`) e saída diferente de 0 contam como quebrada e viram erro quando um gate usa a ferramenta;
- no `win32`, `ENOENT` conta como "não medida" (`ok` `null`): só aviso, dizendo que a sonda não usa o `PATH` do Git Bash; saída diferente de 0 e `\r` continuam como quebrada;
- `platform: 'win32'` com `ENOENT` e um gate que usa a ferramenta: só `warnings`, `errors` vazio;
- estouro de prazo (`error.code === 'ETIMEDOUT'`) com gate que usa a ferramenta: só aviso "não medida", `errors` vazio;
- a sonda do `jq` é chamada com `['-n', '-r', '"x"']`; a do `flock` com `['--version']`;
- `platform: 'win32'`: `core.fileMode` verdadeiro e mediana acima de 100 ms vão para `warnings` (com WSL ou reinício), nunca para `errors`; fora do `win32` as duas sondas nem são chamadas;
- executor saudável: nenhum erro e nenhum aviso de ambiente; `environment` vem com a forma de R8;
- configuração inválida (o bloco não roda): `environment` é `null` e o executor não é chamado.

Interfaces em `preflight.mjs`:

- executor padrão (não exportado): `spawnSync` sem shell, `stdio` de entrada `ignore`, prazo de 10 s por chamada, `windowsHide`, e `ms` medido em volta da chamada;
- `export function probeEnvironment({ platform, root, run })` devolve os fatos `{ platform, tools: [{ name, ok, why }], fileMode, spawnMedianMs }`, com `ok` `true` (saudável), `false` (quebrada) ou `null` (não medida). `fileMode` vem de `git config --type=bool core.fileMode` em `root` (só `win32`; `null` quando não medido). As sondas de `flock`, `jq` e `git --version` rodam com `cwd` na pasta do script (`HERE`), nunca na raiz do consumidor; o executor padrão passa `NoDefaultCurrentDirectoryInExePath=1` no ambiente; o teste confere o `cwd` de cada chamada. `spawnMedianMs` é a mediana do `ms` de 10 chamadas de `git --version` (só `win32`; `null`, com aviso, se alguma não responder);
- `export function environmentFindings(facts, gates)`, pura, devolve `{ errors, warnings, environment }`, com `usedBy` (nomes dos gates) em cada ferramenta. Uso por gate segue R4, para todo gate da configuração, restrito ou não. As mensagens começam por `environment:`.

Ligação: `runPreflight` (`preflight.mjs:781`) ganha a opção `probe` (padrão: o executor real), chama as duas funções dentro do bloco `if (config && errors.length === 0)` (`preflight.mjs:836`), acrescenta os erros e avisos ao fim desse bloco e devolve `environment` no objeto de `preflight.mjs:892`. `rulesComputed` não muda por causa de erro de ambiente.

Testes existentes que comparam a lista inteira de avisos (`preflight.test.mjs:347-351`) passam a receber um `probe` saudável nas opções, sem mudar o valor esperado nem apagar asserção. Os testes de `discover` não são editados.

### Tarefa 2: Função da lista de autorizações

Arquivos: `scripts/preflight.mjs` e `scripts/preflight.test.mjs`.

Testes primeiro. Montar um repositório temporário (auxiliares de `preflight.test.mjs:204` e `:642`) com pasta `docs/plans/roadmap-x/`, tabela de gates com um gate livre e um restrito, um card `E1` com critérios, e um plano `plan/1` commitado só no ramo `feat/E1` em `docs/plans/x-E1/plan.md`, com uma tarefa `external: true` e uma linha de evidência externa. O teste calcula o blob esperado sozinho, com `git rev-parse refs/heads/feat/E1:<caminho>`, e não a partir da saída da função. No caso de `planRef`, o conteúdo nesse ref é diferente do conteúdo no ramo. No caso da árvore de trabalho, o arquivo da árvore é diferente do arquivo do ramo, e o teste confere que o fingerprint muda conforme a fonte. No C1, o "outro fingerprint" é um de 8 hex válido e diferente do real. Casos:

- o item da tarefa é igual a `E1:T<m>@` seguido de `planFingerprint([], blob)` (função obtida por `loadPure()`), com 8 hex, título e `externalDedupe`; o item da evidência é `E1:AC<k>@<fp>` com os comandos;
- com o item na lista atual, nu ou preso ao mesmo fingerprint, ele some; preso a outro fingerprint, continua na lista (C1);
- gate restrito aparece em `gates`; some com `gate:<nome>` na lista atual;
- `authorizes === false`; o JSON da saída não tem `authorizeExternal`, `resumeWith` nem `resumeArgs`, e nenhum campo é uma lista de textos de itens pronta para colar;
- listagem de caminhos e conteúdos do repositório, do git common dir e de uma pasta de configuração temporária igual antes e depois;
- ordem das fontes (R2): `planRef` vence o ramo; `planRef` que resolve mas não tem o arquivo cai no ramo, com aviso; `planRef` que não resolve a um commit é erro; sem ramo, o arquivo da árvore, com o aviso do fingerprint; com `core.autocrlf=true` e arquivo CRLF na árvore, o blob é o mesmo do conteúdo LF (prova que os filtros valem);
- plano ausente em todas as fontes: o entregável sai com aviso e sem itens e os outros saem normalmente (C2);
- blob inválido (executor `git` falso que devolve texto que não casa `^[0-9a-f]{40,64}$`): aviso, sem itens, sem fingerprint, e `planFingerprint` não é chamado;
- plano sem bloco de dados `plan/1` legível: aviso, sem itens;
- `load` que lança, e `load` sem uma das seis funções: a função rejeita com o motivo e não devolve lista;
- item inválido na lista atual: rejeita com o texto de `parseAuthorizeExternal` (C3);
- `deliverables` vazio e id que não é card do roadmap: rejeita;
- linha externa cujo `ac` não resolve a `AC<n>` do card: não vira item e gera aviso;
- critério do card sem linha de evidência no plano aparece em `stops` (R11).

Interface: `export async function listAuthorizations(folder, { current, deliverables, planRef = null, branchPrefix = 'feat/', ref = null, load, git })`.

- `load` padrão: `import()` dinâmico de `../workflow/load-pure.mjs` e `loadPure()` sem argumento (`load-pure.mjs:9`). As seis funções de R1 são conferidas uma a uma antes de qualquer saída: `planFingerprint` (`roadmap-release.js:796`), `tasksFromPlan` (`:506`), `externalHold` (`:821`), `normalizePlanAc` (`:381`), `evidenceHolds` (`:841`), `evidenceGaps` (`:396`).
- `git(root, args) -> string | null`, padrão `gitTry` (`preflight.mjs:607`). Nenhuma chamada grava: `rev-parse`, `cat-file blob` e `hash-object --path=<caminho do plano>` sem `-w` e sem `--no-filters`. O ramo é lido como `refs/heads/<branchPrefix><E>`.
- A lista atual passa por `parseAuthorizeExternal`, importado de `plugins/productivity-tools/lib/external-auth.mjs:2`; o caminho do plano vem de `artifactPaths` (`roadmap-release.js:1157`), isto é `docs/plans/<slug>-<E>/plan.md`, com o `slug` de `preflight.mjs:677`; os dados saem de `readDataBlock` (`plugins/productivity-tools/lib/data-block.mjs:58`).
- Critérios do card: `readRoadmapTexts` (`preflight.mjs:540`) com `ref` e `parseRoadmapTexts`; `id` e `text` montados como em `preflight.mjs:721-723`; `tag` é a do parser, trocada por `{ invalid: true }` quando o item tem `problem`. Bloqueios: primeira coluna de `blocks.state.blockers.rows`.
- A configuração dos gates é carregada pela mesma regra do `runPreflight`: extrair o trecho de `preflight.mjs:789-817` para uma função interna usada pelos dois, sem mudar o comportamento. Erro de leitura, de derivação ou de `validateReleaseConfig` faz a função rejeitar.
- Saída: `{ tool: 'release-authorizations', authorizes: false, deliverables: [{ id, fingerprint, planSource, items: [{ item, kind, title | ac, dedupe, commands }], stops }], gates: [{ item, name, cmd }], warnings }`. `kind` é `task` ou `evidence`. Sem plano ou sem blob válido, `fingerprint` e `planSource` são `null`.

### Tarefa 3: Opção --authorize-external na CLI

Arquivos: `scripts/preflight.mjs` e `scripts/preflight.test.mjs`.

Testes primeiro, por `spawnSync` de `PF_CLI` (`preflight.test.mjs:821`), sobre o repositório temporário da tarefa 2:

- chamada válida: saída 0, `tool` `release-authorizations`, `authorizes` falso, sem `runToken` nem `config` (o preflight de permissões não rodou);
- sem `--deliverable`: saída 1, `{ tool, error }`, sem `deliverables`;
- valor de `--authorize-external` ausente, JSON inválido e item inválido: saída 1, com o texto de `parseAuthorizeExternal` no caso do item (C3), sem lista;
- junto de `--declare-permissions` ou `--forget-permissions`: saída 1 e nenhuma declaração gravada nem removida;
- `--branch-prefix` e `--plan-ref` chegam à função; `--deliverable E1,E2` separa os ids;
- `--deliverable`, `--plan-ref` ou `--branch-prefix` sem `--authorize-external`: erro de uso, saída 2, sem rodar o preflight.

Implementação no bloco principal (`preflight.mjs:928-953`): as opções novas são retiradas de `argv` como as outras; entram na lista de flags que nunca são texto de `--declare-permissions` (`preflight.mjs:935`); `--ref` serve à leitura do roadmap e da configuração. Com a opção, chamar `listAuthorizations`, imprimir o JSON e definir `process.exitCode` (0, ou 1 em qualquer rejeição, com `{ tool: 'release-authorizations', error }`), sem `process.exit` depois de escrever a saída. Atualizar a linha de uso (`preflight.mjs:948`). `discoverCli` (`preflight.mjs:896-925`) e `discoverRoadmap` não mudam. A CLI não aceita caminho do `roadmap-release.js`.

### Tarefa 4: Textos do SKILL.md e do operator.md

Arquivos: `SKILL.md`, `references/operator.md`, `references/config.md` e `workflow/docs.test.mjs`. Texto em inglês, como o resto dos dois primeiros, sem nomes de projetos nem caminhos locais.

Teste primeiro: acrescentar em `workflow/docs.test.mjs` casos que exigem as duas frases literais abaixo (a primeira em `SKILL.md` e em `operator.md`, a segunda no item 4 do passo 6 do `SKILL.md`); ver falhar, escrever os textos, ver passar.

- Na frase de `SKILL.md:18` e no item 2 da seção "Authorizing external effects" do `operator.md`, logo depois de "listed by name", acrescentar: "except for items from the `preflight --authorize-external` list, where a bare yes frees nothing: the person must name each item (deliverable plus task number or criterion when titles repeat)."
- No passo 6, item 4 do `SKILL.md` ("On a yes", `SKILL.md:62`), acrescentar: "For items from that list there is no `resumeWith`: launch a new run (fresh preflight, step 4) with `mode: "run"` and the `deliverables` of the `plan-only`, whose `authorizeExternal` is `<current JSON list>` plus only the exact items the person named (with `@fingerprint`; `gate:<name>` as is)."

- `SKILL.md:30` (passo 2): `environment` na lista de campos impressos, depois de `warnings` (o trecho `missingDirs, missingDirsHint,` fica contíguo), e uma frase: os erros de ambiente param no mesmo ponto que os outros `errors`.
- `SKILL.md:17` e `:18`: a pergunta (4) cobre também os itens da lista na execução `plan-only` seguida dela, continua sendo uma só e não há quinta pergunta. A regra de `authorizeExternal` ganha a terceira fonte de R10: item da lista de `preflight --authorize-external` que a pessoa nomeou na resposta à pergunta (4). Um "sim" genérico não autoriza nada nessa lista; a pessoa nomeia cada item pelos nomes da pergunta (entregável e número da tarefa ou critério quando os títulos se repetem); a pergunta diz que um "sim" sozinho não libera nada da lista; o skill copia o item exato, com `@fingerprint`, sem pedir que ela o digite; item não nomeado fica retido; nunca a forma nua; nem agente nem delegado responde.
- `SKILL.md:59` (passo 6, item 1): o fluxo recomendado com efeito externo (`plan-only`, a lista, uma resposta da pessoa item a item, `run` com os itens aprovados, com preflight novo pelo passo 4) e o comando, como um único comando de Bash (`node <dir>/scripts/preflight.mjs <roadmap-folder> --authorize-external '<current JSON list>' --deliverable <E>[,<E>...] --ref <target>`, com `--branch-prefix` quando a execução usou `branchPrefix`). Não acrescentar item no fim do passo 6, onde o E113 acrescenta o dele.
- `operator.md`, seção "Authorizing external effects" (`operator.md:46-56`): subseção `###` no fim da seção com o mesmo fluxo, os campos da saída, o aviso do plano lido da árvore de trabalho, a leitura de `stops`, e as frases de que a lista não autoriza nada e a resposta é da pessoa (DEC-019); o `run` seguinte leva `mode: "run"`, os entregáveis do `plan-only` e a lista atual mais os itens nomeados, e nada é lançado quando nenhum foi nomeado; tarefa com commits no ramo aparece na lista, e nomeá-la não decide o que o run faz: a marca mais nova decide (com `awaiting person: confirmed not run` o efeito roda de novo; com lançamento aberto ou dúvida o run para e pergunta; depois de `ran and failed` pede o item `#<sha>`; senão a tarefa conta como feita e nomeá-la aceita os commits); um revert não a faz rodar; a pergunta diz isso e, se o efeito não deve ficar ou ainda deve rodar, a pessoa não a nomeia e o run pergunta. O item 6 do passo 6 do `SKILL.md` diz que, sem fonte, os itens da lista vêm de rodar o comando de novo, nunca da forma nua. `config.md` ganha `environment` na lista de campos e a opção `--authorize-external`. A frase do item 4 sobre de onde `authorizeExternal` cresce ganha a mesma terceira fonte. A seção "Diagnosing a stop" do E113 não é tocada.
- AC3 (R9): nenhuma recomendação sobre o retrato do git. O revisor delegado confere o estado do E105 no `state.md` na revisão do card, como a spec descreve.
- `workflow/docs.test.mjs` não precisa de ajuste pela lista de campos impressos; ele só ganha os casos das duas frases.

Se o E113 já estiver integrado no alvo, sincronizar a branch antes de editar e preservar o que ele acrescentou (ele também acrescenta casos ao fim de `docs.test.mjs`).

### Tarefa 5: Teste de comportamento do SKILL.md e conferências finais

Sem mudança no repositório. Executa a sessão orquestradora, não o workflow: um subagente lançado pela ferramenta Agent, só de leitura, sem `claude -p`, sem a CLI agy e sem a ferramenta Workflow. Ele substitui o resultado do Workflow por uma saída simulada escrita na pasta descartável. Como entrada, usa um plano com `external: true` (`docs/plans/pos-2-10-4-E105/plan.md`, ou o repositório temporário da tarefa 2). A resposta da pessoa é simulada em dois casos, um "sim" seco e uma resposta que nomeia um item; nenhum agente responde como a pessoa fora desse teste.

Seguindo `.claude/rules/skills.md`, o subagente segue o `SKILL.md` alterado ao pé da letra, a partir de um pedido de `plan-only` seguido da lista, sem executar efeito; o resultado e cada ambiguidade vão para a pasta descartável fora do repositório. Depois, uma revisão adversarial só de leitura desse resultado confere em particular: nenhum item entra em `authorizeExternal` sem a pessoa nomeá-lo, um "sim" genérico não autoriza, não há quinta pergunta e não há vetor pronto para colar. Defeito achado volta para a tarefa 4. A lista sobre o roadmap real não é verificação: sem `release.config.json` a configuração derivada tem todos os gates restritos e a CLI sai 1, como sairia o preflight de um run; a evidência é o teste da CLI no repositório temporário e este teste de comportamento.

Registrar para o log da integração a consequência de R7: a duração do G1 do N07 fica fora do E112, coberta pelo `durationMs` do `capture.mjs` lido pelo coletor do N01; se o coletor não a ler, vira item de backlog.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E112",
  "title": "Sonda de ambiente, de saúde e de autorizações",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-10-4/",
  "constraints": [
    "roadmap-release.js, coordinator.js e plugins/productivity-tools/lib/ ficam idênticos byte a byte (REQ-003, DEC-020).",
    "A lista de autorizações nunca autoriza nada, não grava em authorizeExternal, resumeArgs, configuração nem repositório, e não oferece vetor pronto para colar (DEC-019).",
    "As sondas rodam só git, jq e flock, com entrada fixa e sem efeito; nenhuma roda gate, instalação ou comando de efeito externo.",
    "Os testes simulam as ferramentas pelo executor injetável: a suíte roda no Windows e num contêiner sem rede, sem flock nem jq instalados.",
    "A saída de discover, com e sem --slice, não muda, e os testes de discover existentes não são editados.",
    "envFacts não muda e o SKILL.md não ganha quinta pergunta.",
    "Repositório público: nenhum nome de projeto nem caminho local nos textos novos.",
    "Sem mudança de versão do plugin neste card.",
    "Não editar a pasta do roadmap nas tarefas.",
    "Nível do modo Agent: Pesado (SKILL.md, operator.md e autorização são caminhos sensíveis)."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "Sondas de ambiente e de saúde no preflight",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/scripts/preflight.mjs"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "probeEnvironment({ platform, root, run }) -> { platform, tools, fileMode, spawnMedianMs }",
        "environmentFindings(facts, gates) -> { errors, warnings, environment }",
        "runPreflight(folder, { probe }) -> { ..., environment }"
      ],
      "consumes": [],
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
        "blast": 1,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/scripts/make-sandbox.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/review.test.mjs",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 2,
      "title": "Função da lista de autorizações",
      "deps": [
        1
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/scripts/preflight.mjs"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "listAuthorizations(folder, { current, deliverables, planRef, branchPrefix, ref, load, git }) -> Promise<{ tool, authorizes: false, deliverables, gates, warnings }>"
      ],
      "consumes": [],
      "covers": [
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
        "reasoning": 2,
        "blast": 2,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "git diff --exit-code release/pos-2.10.4...HEAD -- plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/lib",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 3,
      "title": "Opção --authorize-external na CLI",
      "deps": [
        2
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/scripts/preflight.mjs"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "node preflight.mjs <roadmap-folder> --authorize-external <json> --deliverable <E>[,<E>...] [--plan-ref <rev>] [--branch-prefix <p>] [--ref <target>]"
      ],
      "consumes": [
        {
          "task": 2,
          "sig": "listAuthorizations(folder, { current, deliverables, planRef, branchPrefix, ref, load, git }) -> Promise<{ tool, authorizes: false, deliverables, gates, warnings }>"
        }
      ],
      "covers": [
        "AC2",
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
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/scripts/copy-budget.test.mjs",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 4,
      "title": "Textos do SKILL.md e do operator.md",
      "deps": [
        1,
        3
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/SKILL.md",
          "plugins/productivity-tools/skills/roadmap-release/references/operator.md",
          "plugins/productivity-tools/skills/roadmap-release/references/config.md"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs"
        ]
      },
      "writes": [],
      "produces": [],
      "consumes": [
        {
          "task": 3,
          "sig": "node preflight.mjs <roadmap-folder> --authorize-external <json> --deliverable <E>[,<E>...] [--plan-ref <rev>] [--branch-prefix <p>] [--ref <target>]"
        }
      ],
      "covers": [
        "AC2",
        "AC3"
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
        "verifiability": 1
      },
      "checks": [
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs plugins/productivity-tools/scripts/independence.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 5,
      "title": "Teste de comportamento do SKILL.md e conferências finais",
      "deps": [
        4
      ],
      "files": {
        "create": [],
        "modify": [],
        "test": []
      },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": [
        "AC2"
      ],
      "testFirst": {
        "exempt": "verificação: teste de comportamento do SKILL.md e conferências, sem mudar código"
      },
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": true,
      "score": {
        "ambiguity": 1,
        "reasoning": 1,
        "blast": 1,
        "verifiability": 2
      },
      "checks": [
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js",
          "expect": "exit 0"
        },
        {
          "cmd": "git diff --exit-code release/pos-2.10.4...HEAD -- plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/lib",
          "expect": "exit 0"
        }
      ]
    }
  ],
  "evidence": [
    {
      "ac": "AC1",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC3",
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
      "question": "Como dividir o trabalho em tarefas?",
      "decision": "Sondas; função da lista; opção da CLI; textos; teste de comportamento. Cada uma depende só de tarefas de número menor.",
      "basis": "A spec pede a divisão por fatia; a lista é separada da CLI para que as falhas fechadas sejam testadas em processo, com load e git injetados, já que a CLI não aceita caminho do roadmap-release.js.",
      "alternative": "Lista e CLI numa tarefa só.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Que forma tem o executor das sondas e como o teste simula a lentidão?",
      "decision": "run(cmd, args, { cwd }) devolve { status, stdout, error, ms }; a opção probe do runPreflight é esse executor. environment é null quando o bloco das sondas não roda.",
      "basis": "Mantém a assinatura probeEnvironment({ platform, root, run }) da spec e testa a mediana sem relógio real.",
      "alternative": "Relógio injetado numa opção própria.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "O que fazer com os testes existentes que comparam a lista inteira de avisos do runPreflight?",
      "decision": "Passar um probe saudável nas opções desses casos (preflight.test.mjs:347-351), sem mudar o esperado.",
      "basis": "Com o executor real, uma máquina sem flock ou jq acrescenta avisos, e a suíte não pode depender das ferramentas instaladas.",
      "alternative": "Não avisar sobre ferramenta sem uso, contra o AC1.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Como a lista trata erro de configuração, id de entregável desconhecido, --plan-ref que não resolve e flags de declaração?",
      "decision": "Todos falham fechado: saída 1, sem lista. --plan-ref que resolve mas não tem o arquivo segue para a próxima fonte, com aviso. --declare-permissions e --forget-permissions junto da lista são erro de argumento.",
      "basis": "A spec dá saída 1 em erro de leitura ou de argumento; um fingerprint de outra fonte ou uma lista parcial por engano de digitação enganaria a pessoa, e a lista não grava nada.",
      "alternative": "Avisar e seguir.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Como montar a tag do critério do card sem uma sétima função do roadmap-release.js?",
      "decision": "Usar a tag de parseRoadmapTexts, trocada por { invalid: true } quando o item tem problem.",
      "basis": "A spec fixa as seis funções e tira os critérios de parseRoadmapTexts; stops é informativo e não autoriza nada.",
      "alternative": "Carregar também parseVerifyTag do .js.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "Onde entra o texto novo do SKILL.md sem colidir com o item que o E113 acrescenta?",
      "decision": "Nas linhas das regras (17 e 18), no passo 2 e no item 1 do passo 6; nenhum item novo no fim do passo 6. No operator.md, uma subseção dentro de Authorizing external effects.",
      "basis": "O E113 acrescenta o item 9 do passo 6 e a seção Diagnosing a stop, e aguarda integração.",
      "alternative": "Item novo no passo 6.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R7",
      "question": "O docs.test.mjs muda, se a spec o inclui só pela lista de campos impressos?",
      "decision": "Sim: ganha os casos das duas frases sobre os itens da lista de autorizações, escritos antes do texto.",
      "basis": "Ajuste A1 da aprovação do plano pelo revisor delegado: o contrato de texto cobre as duas frases.",
      "alternative": "Deixar as frases sem teste.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
