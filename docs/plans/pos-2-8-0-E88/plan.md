# Plano E88 -- Config gerado e textos fixos respeitam o projeto

Spec: `docs/plans/pos-2-8-0-E88/spec.md`. Todo o trabalho acontece no worktree da branch `e88-config`. Os testes das tarefas rodam no container Linux por `node tools/gate/linux-run.mjs` seguido do arquivo entre aspas (DEC-037, DEC-038). A foto que o script monta inclui o que ainda não foi commitado (`tools/gate/linux-run.mjs:48`). Mensagens de commit sem a linha `Claude-Session`.

Caminhos curtos usados abaixo, todos sob `plugins/productivity-tools/`:

- `JS` = `skills/roadmap-release/workflow/roadmap-release.js`
- `PF` = `skills/roadmap-release/scripts/preflight.mjs`
- `SK` = `skills/roadmap-release/SKILL.md`
- `CFGMD` e `OPMD` = `skills/roadmap-release/references/config.md` e `operator.md`

## Orçamento do roadmap-release.js

Base: 281.265 caracteres LF. Teto do card: 281.715 (DEC-041, 450 de crescimento). Previsto por peça: locks até 170, aviso do `_integracao` até 180, decisão de merge e push até 60, trailer zero. Cada tarefa que toca o `JS` mede o arquivo em LF (o comando está nos `checks` e imprime o tamanho) e anota o número e o crescimento da tarefa. Não encurtar comentário nem tirar código existente para ganhar folga, não usar a reserva da DEC-041 e não subir a trava de 284.500.

Ordem de corte (R6 da spec), aplicada na Tarefa 3 se a soma passar de 281.715: primeiro encurtar o aviso antecipado da Tarefa 2 (tirar a menção a `allowIntegrationBranch`, mantendo "if that is the integrationBranch" e o comando de remoção); se ainda não couber, a mudança da decisão de merge e push sai do `JS` e do `flow.test.mjs`, o AC2 fica aberto e volta ao delegado, e a linha da lacuna agy e o `mergePushDecision` do `CFGMD` dizem só o que ficou entregue.

## Tarefas

### Tarefa 1: Locks declarados soltam o maxParallel do config gerado

1. Em `skills/roadmap-release/workflow/selection.test.mjs`, trazer `maxPar` do `loadPure` (`selection.test.mjs:5`) e escrever os casos: gerado com `locks` não vazio dá 3 sem valor algum, o `maxParallel` do config quando há, e o dos args por cima do config; gerado com `locks: []` e com `locks` ausente dá 1, mesmo com `maxParallel` nos args ou no config; gerado sem locks com `parallelOk: true` dá o valor dos args (3 sem ele, ignorando o do config); `parallelOk` como texto não solta; não gerado usa args, depois config, depois 3; valor menor que 1 ou não inteiro cai em 3.
2. Em `workflow/docs.test.mjs`, exigir que `CFGMD`, `OPMD` e `SK` digam que o 1 forçado vale enquanto `generated` for true e `locks` estiver vazio.
3. Ver os dois falharem.
4. No `JS`: função pura `maxPar(c, a)` logo antes de `// </pure>` (`roadmap-release.js:1619`, fora das regiões `// <embed>`), com a conta de `intArg` (`:1626`) escrita dentro dela; o comentário de `:1652` sobre recurso compartilhado acompanha a regra; `:1652` passa a `const MAXPAR = maxPar(CFG, A)`; o item (6) do relatório (`:3493`) passa a depender de `CFG.generated && !asList(CFG.locks).length`; o cabeçalho `:32-33` ganha "without locks".
5. Docs: `CFGMD:30` e `:50`, `OPMD:90-99`, `SK:38` e `SK:45`. Em `CFGMD:50` e `OPMD`, dizer também que com `locks` declarados o `maxParallel` dos args ou do config se aplica (padrão 3).
6. Ver passar, junto com os testes E48 sem mudança (`flow.test.mjs:6437-6472`), medir o `JS` e commitar.

### Tarefa 2: O aviso de que _integracao é checkout do alvo

1. Em `workflow/flow.test.mjs`, ao lado do E49 (`:6493-6505`) e do E59 AC3 (`:6591-6609`), escrever: com `targetBranch: 'main'` e medida antecipada válida, o erro traz "a checkout of main"; com `targetBranch: 'main'` e medida antecipada ilegível, a ação `preflight:baseline-invalid` traz no `doNow` "checkout of main", "if that is the integrationBranch" e `git -C "/r" worktree remove "/wt/_integracao"`, sem `--force`, e nenhum agente de discovery roda; com o alvo padrão e medida ilegível, o mesmo aviso é condicional (C5); a parada depois da discovery (alvo que se moveu, `:6543`) não traz o aviso.
2. Ver falhar.
3. No `JS`: `opInvalidBaseline(m, expectedSha, wt)` (`:1887-1888`) com o terceiro parâmetro opcional; só quando ele vem, o `doNow` ganha `(<caminho>: checkout of <PRE_TARGET>; if that is the integrationBranch, pass allowIntegrationBranch: true or remove it: git -C "<repo>" worktree remove "<caminho>")`. A chamada de `:1907` passa `integrationWorktree`; a de depois da discovery (`:2113`) não muda. A frase de `:1967` ganha "(a checkout of <TARGET>)" depois de "may have left it", mantendo os trechos que o E59 AC3 confere (`flow.test.mjs:6596`) e o erro sem medida antecipada igual (`:6608`).
4. `PRE_TARGET` (`:1779`) não muda e a parada antecipada continua antes da discovery.
5. Ver passar, medir o `JS` e commitar.

### Tarefa 3: A frase de merge e push segue a decisão do roadmap

1. Em `skills/roadmap-release/scripts/preflight.test.mjs`, com `discRepo` (`:848`) e a fixture válida: `mergePushDecision: 'DEC-001'` vigente dá `data.mergePush` igual a `DEC-001: <texto da coluna Decisão>`; substituída por outra vigente dá o id e o texto da vigente (C2); id ausente, pendente, mal formado ou cadeia em ciclo dá `''` e, pelo `runPreflight`, um aviso em `warnings` (C3); sem a chave dá `''` sem aviso. Acrescentar `mergePush` à lista de campos sempre presentes (`:959`).
2. Em `workflow/flow.test.mjs`: discovery com `discOver: { mergePush: 'DEC-9: ...' }` leva o prompt `report` (`reportPrompt`, `:6435`) a conter "and the push follow DEC-9" e não "only for the owner to decide"; sem `mergePush`, contém "and the push are only for the owner to decide".
3. Ver falhar.
4. No `PF`: função `mergePushOf(texts, warnings) -> string`, com o mesmo parser de `readPendingDecisions` (`preflight.mjs:435-449`): linha pelo id (coluna 1), texto na coluna 4, status na coluna 9; status `vocab.decisionInForce` devolve `<id>: <texto>`; status que começa com `vocab.decisionSupersededBy` segue o id citado, no máximo tantos saltos quanto linhas; o resto devolve `''` com o aviso `mergePushDecision <valor> has no decision in force on the roadmap: the report keeps the fixed merge and push sentence`. `data` (`:578-590`) ganha `mergePush`; `runPreflight` chama a mesma função sobre os textos que já lê (`:666-677`) para o aviso chegar a `warnings`.
5. No `JS` (`:3493`), a frase passa a `and the push ${disc.mergePush ? \`follow ${disc.mergePush}\` : 'are only for the owner to decide'}`. Nenhuma outra mudança: o workflow não faz merge no `integrationBranch` nem push por causa da decisão, e as frases dos revisores (`:2694`, `:2767`, `:2872`) ficam.
6. No `CFGMD`, documentar a chave `mergePushDecision` (`DEC-<n>`) do `roadmap.config.json` lida pela discovery: segue "substituída por" até a vigente, muda só o texto do relatório e não autoriza merge nem push.
7. Ver passar, medir o `JS` (aplicar a ordem de corte se passar do teto) e commitar.

### Tarefa 4: O trailer de commit do harness chega ao workflow

1. Em `skills/roadmap-release/scripts/preflight.test.mjs` (`repoWithRoadmap`, `:203`, com `configDir` temporário): `attribution.commit` definido só no usuário, no projeto por cima do usuário e no local por cima dos dois dá esse texto em `trailer`; duas linhas saem inteiras; nenhuma definição dá `trailer: null` sem aviso; definição vazia na de maior precedência dá `null` e o aviso.
2. Em `workflow/docs.test.mjs`: o passo 4 do `SK` cita `args.trailer`, diz que as instruções do usuário (CLAUDE.md ou memória) sobre as linhas de atribuição prevalecem sobre o que o harness pede e que uma linha proibida pelo usuário não entra; o passo 2 lista `trailer` na saída do preflight; o item de retomada manda trocar o `trailer`; o `CFGMD` cita `attribution.commit`.
3. Em `workflow/flow.test.mjs`, teste de guarda (o `JS` já honra `A.trailer`, então pode nascer verde): com `args.trailer` de duas linhas de outro autor (C4), o `finally.commit.message` dos registros (via `verifyArg`, `:3597`), o payload do `run-record` em `E1:progress` (`:5505`), a mensagem pedida no commit por arquivo (`roadmap-release.js:2601`) e a restauração do plano (`:2899`, cenário de `e77Run`, `flow.test.mjs:4814`, que passa a aceitar args) levam o trailer, e nenhum prompt nem ação leva `Co-Authored-By: Claude <noreply@anthropic.com>`.
4. Ver falhar os casos de `preflight.test.mjs` e `docs.test.mjs`.
5. No `PF`: função `commitTrailerOf(settings, warnings) -> string | null`, sobre as settings na ordem usuário, projeto, local (as de `preflight.mjs:664-665` mais a local), vencendo a última que definir `attribution.commit` como texto; o retorno de `runPreflight` (`:706`) ganha `trailer`, calculado mesmo quando há `errors`. Texto vazio dá `null` e o aviso `attribution.commit is empty in the settings: the workflow still adds its default commit trailer`.
6. No `SK`, frontmatter intocado e passo 4 sem nova menção a `scriptPath` (`flow.test.mjs:3975-3985`):
   - passo 2 (`SK:30`): acrescentar `trailer` à lista de campos impressos, sem separar `missingDirs, missingDirsHint,`;
   - passo 4 (`SK:46`): `args.trailer` recebe, literais, as linhas que o harness mandou pôr no fim das mensagens de commit desta sessão; sem elas, o `trailer` do preflight. Instruções do próprio usuário (CLAUDE.md ou memória) sobre essas linhas de atribuição prevalecem sobre o que o harness pede, nas duas fontes; uma linha que o usuário proíbe (por exemplo um identificador de sessão) não entra no trailer. Se não sobrar linha, omitir `args.trailer` e dizer no relatório que o workflow põe o trailer padrão;
   - retomada (`SK:51`): `trailer` é trocado pelo da sessão nova, como `config`, e sai de `resumeArgs` quando a sessão nova não tem nenhum.
7. No `CFGMD:54`, acrescentar `trailer` à saída do preflight e a leitura de `attribution.commit` (precedência local, projeto, usuário; vazio), sem alterar o trecho `{ configPath, generated, errors, missingRules, warnings, config, runToken }` (`flow.test.mjs:2749`).
8. Ver passar, confirmar que o `JS` não mudou nesta tarefa e commitar.

### Tarefa 5: Lacuna agy no README e gate do card

1. Em `plugins/productivity-tools/README.md`, uma linha nova no fim de "Open gaps" (`README.md:85-101`): no agy, o relatório final segue com a frase fixa de merge e push (`roadmap-release-agy.py:2993`) e não lê `mergePushDecision` (E88); essa metade do par não foi portada (DEC-004). Se a mudança do `JS` tiver saído pela ordem de corte, a linha não é acrescentada.
2. Rodar G10, G2, G5 e, no Windows, G4 e G6. Medir o `JS` uma última vez.
3. Sem bump de versão (DEC-042) e sem mudança em `check-roadmap.mjs`. Commitar.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E88",
  "title": "Config gerado e textos fixos respeitam o projeto",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-8-0/",
  "constraints": [
    "Trabalhar somente no worktree da branch e88-config.",
    "Testes das tarefas pelo container Linux: node tools/gate/linux-run.mjs seguido do arquivo ou glob entre aspas (DEC-037, DEC-038). Gate do card: G10, G2, G4, G5 e G6; G4 e G6 no Windows.",
    "roadmap-release.js com no máximo 281715 caracteres LF (DEC-041, 450 sobre 281265); ordem de corte da R6 da spec; sem usar a reserva, sem encurtar comentários e sem subir a trava de 284500.",
    "Não autorizar push nem avanço de main, nem fazer o workflow executar merge no integrationBranch ou push.",
    "PRE_TARGET não muda e a parada da medida antecipada continua antes da discovery.",
    "Não portar nada ao roadmap-release-agy.py (DEC-004), não editar lib embutida no coordinator.js, não mudar check-roadmap.mjs e não fazer bump de versão.",
    "Mensagens de commit sem a linha Claude-Session. Repositório público: sem caminho de perfil de usuário nem nome de outro projeto.",
    "Não rodar o CLI agy; nada pago."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "Locks declarados soltam o maxParallel do config gerado",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js",
          "plugins/productivity-tools/skills/roadmap-release/references/config.md",
          "plugins/productivity-tools/skills/roadmap-release/references/operator.md",
          "plugins/productivity-tools/skills/roadmap-release/SKILL.md"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/selection.test.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs"
        ]
      },
      "writes": [],
      "score": { "ambiguity": 0, "reasoning": 1, "blast": 1, "verifiability": 0 },
      "produces": [
        "maxPar(c, a) -> inteiro >= 1"
      ],
      "consumes": [],
      "covers": [
        "AC1",
        "C1"
      ],
      "testFirst": true,
      "checks": [
        {
          "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/skills/roadmap-release/workflow/selection.test.mjs\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/skills/roadmap-release/workflow/discovery-slices.test.mjs\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node -e \"const n=require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js','utf8').split(String.fromCharCode(13)).join('').length;console.log(n);process.exit(n<=281715?0:1)\"",
          "expect": "exit 0"
        }
      ],
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false
    },
    {
      "n": 2,
      "title": "O aviso de que _integracao é checkout do alvo",
      "deps": [
        1
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs"
        ]
      },
      "writes": [],
      "score": { "ambiguity": 0, "reasoning": 1, "blast": 1, "verifiability": 0 },
      "produces": [
        "opInvalidBaseline(m, expectedSha, wt?)"
      ],
      "consumes": [],
      "covers": [
        "AC4",
        "AC5",
        "C5"
      ],
      "testFirst": true,
      "checks": [
        {
          "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/skills/roadmap-release/workflow/discovery-slices.test.mjs\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node -e \"const n=require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js','utf8').split(String.fromCharCode(13)).join('').length;console.log(n);process.exit(n<=281715?0:1)\"",
          "expect": "exit 0"
        }
      ],
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false
    },
    {
      "n": 3,
      "title": "A frase de merge e push segue a decisão do roadmap",
      "deps": [
        2
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/scripts/preflight.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js",
          "plugins/productivity-tools/skills/roadmap-release/references/config.md"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs"
        ]
      },
      "writes": [],
      "score": { "ambiguity": 0, "reasoning": 1, "blast": 1, "verifiability": 0 },
      "produces": [
        "mergePushOf(texts, warnings) -> string",
        "discovery data.mergePush: string"
      ],
      "consumes": [],
      "covers": [
        "AC2",
        "C2",
        "C3"
      ],
      "testFirst": true,
      "checks": [
        {
          "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/scripts/copy-budget.test.mjs\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/skills/roadmap-release/workflow/discovery-slices.test.mjs\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node -e \"const n=require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js','utf8').split(String.fromCharCode(13)).join('').length;console.log(n);process.exit(n<=281715?0:1)\"",
          "expect": "exit 0"
        }
      ],
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false
    },
    {
      "n": 4,
      "title": "O trailer de commit do harness chega ao workflow",
      "deps": [
        3
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/scripts/preflight.mjs",
          "plugins/productivity-tools/skills/roadmap-release/SKILL.md",
          "plugins/productivity-tools/skills/roadmap-release/references/config.md"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs"
        ]
      },
      "writes": [],
      "score": { "ambiguity": 0, "reasoning": 1, "blast": 1, "verifiability": 0 },
      "produces": [
        "commitTrailerOf(settings, warnings) -> string | null",
        "runPreflight(...).trailer: string | null"
      ],
      "consumes": [],
      "covers": [
        "AC3",
        "C4"
      ],
      "testFirst": true,
      "checks": [
        {
          "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/skills/roadmap-release/workflow/prompts.test.mjs\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/scripts/copy-budget.test.mjs\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools",
          "expect": "exit 0"
        }
      ],
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false
    },
    {
      "n": 5,
      "title": "Lacuna agy no README e gate do card",
      "deps": [
        4
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/README.md"
        ],
        "test": []
      },
      "writes": [],
      "score": { "ambiguity": 0, "reasoning": 0, "blast": 0, "verifiability": 1 },
      "produces": [],
      "consumes": [],
      "covers": [],
      "testFirst": {
        "exempt": "só documentação e o gate do card, sem código nem teste próprio"
      },
      "checks": [
        {
          "cmd": "node tools/gate/linux-run.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools",
          "expect": "exit 0"
        },
        {
          "cmd": "claude plugin validate .",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js",
          "expect": "exit 0"
        },
        {
          "cmd": "claude plugin validate plugins/productivity-tools",
          "expect": "exit 0"
        },
        {
          "cmd": "node -e \"const n=require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js','utf8').split(String.fromCharCode(13)).join('').length;console.log(n);process.exit(n<=281715?0:1)\"",
          "expect": "exit 0"
        }
      ],
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false
    }
  ],
  "evidence": [
    {
      "ac": "AC1",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/selection.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC3",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC4",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC5",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Em que ordem entram as peças?",
      "decision": "Locks, aviso do _integracao, decisão de merge e push, trailer, e por fim README e gate, em cadeia.",
      "basis": "As tarefas dividem arquivos (roadmap-release.js, flow.test.mjs, preflight.mjs, SKILL.md, config.md), e a peça que sai primeiro pela R6 da spec é a última grande a entrar no .js, onde a soma do orçamento já é conhecida.",
      "alternative": "A ordem das peças da spec, com a decisão de merge e push antes do aviso.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Que limite de tamanho cada tarefa confere?",
      "decision": "O teto do card, 281715 caracteres LF, em toda tarefa que toca o .js; o orçamento por peça é anotado, não é trava.",
      "basis": "A DEC-041 fixa o teto do card, e a regra de corte da spec se aplica à soma.",
      "alternative": "Uma trava acumulada por peça em cada tarefa.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "As instruções do usuário sobre as linhas de atribuição valem também para o trailer lido das settings, e o que fazer se nenhuma linha sobrar?",
      "decision": "Valem nas duas fontes; sem linha que sobre, o skill omite args.trailer e diz no relatório que o workflow põe o trailer padrão.",
      "basis": "A nota do dono manda as instruções do usuário prevalecerem e a linha proibida não entrar no trailer; a R5 da spec deixa a atribuição desligada fora do card.",
      "alternative": "Aplicar as instruções só às linhas do harness.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Quais são os textos dos avisos novos do preflight?",
      "decision": "mergePushDecision <valor> has no decision in force on the roadmap: the report keeps the fixed merge and push sentence; attribution.commit is empty in the settings: the workflow still adds its default commit trailer.",
      "basis": "A spec deixou o texto para o plano; os avisos do preflight são em inglês e dizem o efeito.",
      "alternative": "Avisos sem a consequência.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Como as linhas de evidência e as tarefas largas convivem com a nota do dono?",
      "decision": "As linhas de evidência mantêm o comando node --test da marca da spec, e o executor o roda no container por tools/gate/linux-run.mjs com o mesmo arquivo; as tarefas com mais de 4 arquivos ficam inteiras, porque o excesso é documentação e teste da mesma peça.",
      "basis": "A ferramenta recusa comando diferente do da marca; a DEC-038 manda os testes no container; a nota do dono pede poucas tarefas.",
      "alternative": "Dividir cada peça em tarefa de código e tarefa de documentação.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
