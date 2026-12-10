# Plano E146 -- Registros commitados sem o caminho da pasta pessoal

Spec: `spec.md` (nesta pasta). Duas tarefas em sequência, ambas no `roadmap-release.js`: a primeira tira os prefixos do repositório e das worktrees de tudo o que vai para registro commitado; a segunda cita os logs de portão por `sha256` e caminho relativo ao git-dir e fecha com a suíte inteira.

Nos caminhos abaixo, `WF/` abrevia `plugins/productivity-tools/skills/roadmap-release/workflow/`. As linhas citadas são as de antes da tarefa 1.

## Tarefas

### Tarefa 1: Trocar os prefixos do repositório e das worktrees nos registros

Teste primeiro, em `WF/flow.test.mjs`, ver falhar, implementar em `WF/roadmap-release.js`, ver passar.

Testes:

- `E146: the review-log prompt never contains the repo or worktree root`: roda `exec` (`WF/fixtures/flow-exec.mjs:276`) com `args: { repo, wtRoot }` inventados e longos (por exemplo `/srv/made-up/proj-e146` e `/srv/made-up/proj-e146-wt`, o segundo começando com o texto do primeiro). Por `over`, o `E1:t1:impl` devolve `concerns` com um caminho de cada prefixo. Afirma que o trecho do prompt `E1:review-log` depois de `Data: ` não contém nenhum dos dois e contém `<repo>` e `<wt>`. Com `args.repo` e `targetBranch` a medição antecipada liga (`roadmap-release.js:1603`); a fixture já responde `preflight-early`. É obrigatório sobrescrever por `over` o `preflight` e o `E1:setup` (`flow-exec.mjs:329-330`, que usam `/wt`): o primeiro com `integrationWorktree: <wtRoot>/_integracao` e o segundo com `worktree: <wtRoot>/E1`, os demais campos iguais aos da fixture; sem isso a execução é `FOREIGN` (`roadmap-release.js:1826`) e para antes de `E1:review-log` (`:2039`). Os outros testes de fluxo com `wtRoot` próprio, abaixo e na tarefa 2, usam a mesma sobrescrita.
- `E146: accepted risks reach the roadmap record without the worktree root`: mesma montagem; o `E1:merge` devolve `conflicts: 1` e o `E1:merge-review` devolve um risco aceito (`important`, `fora-do-escopo`) com descrição curta que contém `<wtRoot>/E1/leak.js`, como em `flow.test.mjs:2106-2117`. Afirma que o prompt `E1:docs1` não contém `<wtRoot>/E1/leak.js` e contém `<wt>/E1/leak.js`, e que a lista JSON do prompt `E1:merge-risks` (o trecho depois de `keeping everything the file holds: `) não contém nenhuma das duas raízes. A asserção é sobre o texto gravado, não sobre o prompt inteiro: o cabeçalho e o argumento de pasta do rastreador continuam com o caminho real.
- `E146: the blocked reason reaches the roadmap record without the roots`: um fluxo que bloqueia, como `flow.test.mjs:3983` (`withPlan`, com o `E1:t1:impl` devolvendo `status: 'BLOCKED'`), com `summary` curto que contém um caminho sob `repo`, para o motivo inteiro caber na célula. Em `plain(prompt)` de `E1:status-blocked`, extrai o texto de `block-open ... --what '...'` e afirma que ele não contém nenhuma das duas raízes e contém `<wt>/E1`.
- Um teste da função pura, também com `E146` no nome, carregada por `loadReleasePure()` (já importado em `flow.test.mjs:9`): prefixo mais longo primeiro (C1); caminho irmão `<raiz>2/arquivo` intacto (C2); barra invertida e letra de unidade em maiúscula ou minúscula (C3); raiz seguida de ponto final de frase é trocada; raiz vazia ou relativa é ignorada; um caminho de `pt-evidence` sob uma raiz com espaço e letras não ASCII (por exemplo `C:\Users\Ana Conceição\proj`) vira `pt-evidence/...` sem sobrar parte da raiz; listas e objetos aninhados são copiados sem mudar o original, e números, `null` e booleanos passam iguais.

Implementação:

- Função pura `recordSafe(value, roots)`, declarada com `function` no topo da seção `// <pure>` (`roadmap-release.js:24` a `:1332`; `load-pure.mjs` só enxerga declarações `function`), com `roots` na forma `[[caminho, marca], ...]`. Ordem (R10): primeiro troca as raízes conhecidas, da mais longa para a mais curta, só em fronteira de caminho (R7), com as duas formas de barra e sem distinguir maiúsculas quando há letra de unidade, como `isOwnWorktree` (`roadmap-release.js:658-662`); a raiz é casada literalmente, então pode ter espaços e letras não ASCII, e na fronteira letras não ASCII também contam como caractere de caminho. Só depois reduz `(<repo>|<wt>)/.../pt-evidence/` para `pt-evidence/` (os segmentos intermediários podem ter espaços, mas não atravessam outra marca) e, por último, o trecho absoluto sem espaços que termine em `/pt-evidence/` fora das duas raízes, casado só a partir do início do caminho. Só os textos mudam; os nomes dos campos ficam.
- `persistReviews` (`roadmap-release.js:2009-2022`): o objeto passa por `recordSafe` com `REPO` (`:1666`) e `WT` (`:1561`) antes do `JSON.stringify` da linha `:2016`. O prompt ganha uma frase curta: os caminhos dos dados usam `<repo>` e `<wt>`, os logs de portão são citados por `sha256` e caminho relativo ao git-dir (`gateLogs`); manter assim e nunca escrever caminho absoluto no arquivo.
- `persistMergeRisks` (`:2085`, lista `fresh`) e `persistMergeEffects` (`:2097`, lista `ran`): a lista passa por `recordSafe` antes do `JSON.stringify`. `Cs()` e `INTWT` no cabeçalho continuam com o caminho real (R2 da spec).
- Registro do rastreador, num ponto só dentro de `recordStatus` (`:1916-1928`): `logWhat` (`x.reason`), `decisions` (`rulingDecisions(x.rulings)`) e `pending` (`x.pending`) passam por `recordSafe` antes de entrar em `recordCommands`, que é quem corta as células. Isso cobre as chamadas de `:2375`, `:2384` e `:2896`.
- Etapa de documentação (`:2148-2155`): em `docsRc`, `decisions` (`rulingDecisions(lost)`) e `pending` (riscos aceitos, `human[].what` e `critPending`), e em `docsMaybe`, `pending`, passam por `recordSafe` antes de `recordCommands`.
- Motivo do status bloqueado (`:2896`): como o chamador corta o erro, o `r.error` passa por `recordSafe` ali mesmo, antes do `.slice(0, 400)`, para o corte não deixar um prefixo pela metade; o resto do texto (`r.worktree`) é coberto por `recordStatus`. Os `op(...)` das linhas `:2890-2893` não mudam.
- `resultTxt` (`:629`) não muda.

Os prompts de registro não estão fixados em `tools/measure/arms/`. Medir o tamanho LF do `roadmap-release.js` antes e depois (hoje 238.028) e informar no corpo do commit.

Commit: `E146 T1: troca os prefixos do repositório e das worktrees nos registros`.

### Tarefa 2: Citar os logs de portão por sha256 e caminho relativo ao git-dir

Teste primeiro, ver falhar, implementar, ver passar.

Teste `E146 sha256` em `WF/flow.test.mjs`: por `over`, nas medições `E1:gates1-<n>` (os dois portões de `GATES`, `lint` e `unit`, `WF/fixtures/flow-exec.mjs:22`), devolve linhas de captura prontas, montadas a partir dos casamentos de `CAP_LINE` no prompt (nonce, task e comando) com `signedOut`, no formato de `captureLine` (`flow-exec.mjs:198-202`), mas com `sha256` em hex de 64 caracteres e `path` inventado sob a raiz de worktrees (`<wtRoot>/E1/pt-evidence/<task>/<arquivo>`). `withCapture` não reescreve respostas que já trazem `capture`. Afirma que o prompt `E1:review-log` traz `gateLogs` com um item `{ gate, sha256, path }` por portão, `path` começando em `pt-evidence/`, e que o trecho depois de `Data: ` não contém o prefixo absoluto. Um teste pequeno de `gateLogRefs`, também com `E146 sha256` no nome, cobre C4 (`ran: false`, sem `log`, sem `logSha`, log fora de `pt-evidence`) e C5 (medição nula devolve lista vazia).

Implementação em `WF/roadmap-release.js`:

- `gateFromCapture` (`:325-340`): ao lado de `r.log = o.path` (`:331`), guarda `r.logSha = o.sha256` quando é texto. `validMeasure` e `gateCoherent` (`:376-384`) não olham o campo.
- Função pura `gateLogRefs(defs, m)` na seção `// <pure>`: um item `{ gate, sha256, path }` por portão de `defs` medido com log (via `gateResult`), com `path` a partir de `pt-evidence/` e barras `/` (R3 da spec; R6).
- `branchGates`: logo depois de `out.gates = g.summary` (`:2717`), `out.gateLogs = gateLogRefs(GATES, g.m)`.
- `persistReviews`: inclui `gateLogs` no objeto que passa por `recordSafe`.

Dois testes fixam o objeto do portão por igualdade exata e passam a esperar o campo novo, sem outra mudança: `WF/gates.test.mjs:337` (captura real; o `logSha` é o `sha256` da linha) e `WF/flow.test.mjs:6025` (baseline do `run-record prep`; `logSha: '0'`). O `run-record.mjs` não muda (R8).

Fechamento: rodar a suíte inteira (portão G1, que inclui os testes de `tools/measure/` que leem o `roadmap-release.js`), os testes de divisão e tamanho, e conferir que `lib/`, `coordinator.js`, `release-specplan.js`, `size.test.mjs` e `discovery-slices.test.mjs` não mudaram desde `git merge-base release/pos-2.15.2 HEAD`. Informar no corpo do commit o tamanho LF antes e depois (limite 243.000).

Commit: `E146 T2: cita os logs de portão por sha256 e caminho relativo ao git-dir`.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E146",
  "title": "Registros commitados sem o caminho da pasta pessoal",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-15-2/",
  "constraints": [
    "Não editar a pasta do roadmap (docs/plans/roadmap-pos-2-15-2/).",
    "Não mudar plugins/productivity-tools/lib/, coordinator.js nem release-specplan.js.",
    "Nenhum teto de tamanho sobe: roadmap-release.js fica em até 243.000 caracteres LF; size.test.mjs e discovery-slices.test.mjs não mudam.",
    "Não mudar resultTxt nem os textos ao operador (op(...), relatório final, prompts de correção).",
    "O repositório é público: nenhum caminho de pasta pessoal em código, teste ou commit; as fixtures usam caminhos inventados.",
    "Comparação com a base usa git merge-base release/pos-2.15.2 HEAD, nunca main.",
    "Cada tarefa termina com os testes dela passando."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "Trocar os prefixos do repositório e das worktrees nos registros",
      "deps": [],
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
      "produces": [
        "recordSafe(value, roots) -> value"
      ],
      "consumes": [],
      "covers": [
        "AC1",
        "C1",
        "C2",
        "C3",
        "AC4"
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
          "cmd": "node --test --test-name-pattern 'E146' plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test \"plugins/productivity-tools/skills/roadmap-release/**/*.test.mjs\"",
          "expect": "exit 0"
        },
        {
          "cmd": "git diff --exit-code --stat $(git merge-base release/pos-2.15.2 HEAD) -- plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 2,
      "title": "Citar os logs de portão por sha256 e caminho relativo ao git-dir",
      "deps": [
        1
      ],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
          "plugins/productivity-tools/skills/roadmap-release/workflow/gates.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "gateLogRefs(defs, m) -> [{ gate, sha256, path }]"
      ],
      "consumes": [
        {
          "task": 1,
          "sig": "recordSafe(value, roots) -> value"
        }
      ],
      "covers": [
        "AC2",
        "AC3",
        "AC5",
        "C4",
        "C5"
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
          "cmd": "node --test --test-name-pattern 'E146 sha256' plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/split.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node -e \"const s=require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js','utf8').split(String.fromCharCode(13)).join('');console.log(s.length);process.exit(s.length>243000?1:0)\"",
          "expect": "exit 0"
        },
        {
          "cmd": "git diff --exit-code --stat $(git merge-base release/pos-2.15.2 HEAD) -- plugins/productivity-tools/lib plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/discovery-slices.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test \"plugins/**/*.test.mjs\" \".claude/hooks/*.test.mjs\" \"tools/**/*.test.mjs\"",
          "expect": "exit 0"
        }
      ]
    }
  ],
  "evidence": [
    {
      "ac": "AC1",
      "kind": "test",
      "command": "grep -c 'E146' plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs && node --test --test-name-pattern 'E146' plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/split.test.mjs plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC3",
      "kind": "test",
      "command": "grep -c 'E146 sha256' plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs && node --test --test-name-pattern 'E146 sha256' plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC4",
      "kind": "test",
      "command": "node -e \"const o=require('child_process').execFileSync('git',['diff','--name-only','productivity-tools--v2.15.2','--','plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js']).toString();console.log(o?o:'coordinator.js sem mudanca');process.exit(o?1:0)\"",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC5",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs && node -e \"const s=require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js','utf8').split(String.fromCharCode(13)).join('');console.log(s.length);process.exit(s.length>243000?1:0)\"",
      "external": false,
      "externalDedupe": null,
      "blq": null
    }
  ],
  "rulings": [
    {
      "id": "R6",
      "question": "O que gateLogRefs faz com um portão cujo log não tem o trecho pt-evidence/ ou não tem sha256?",
      "decision": "Deixa o portão fora de gateLogs.",
      "basis": "Sem pt-evidence/ não há caminho relativo ao git-dir a citar, e copiar o caminho cru poderia levar um caminho absoluto ao registro; sem sha256 o item não identifica o conteúdo. capture.mjs:1057-1059 sempre devolve os dois.",
      "alternative": "Incluir o item com o caminho passado por recordSafe e sha256 nulo.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R7",
      "question": "Qual é exatamente a fronteira de caminho em recordSafe, e o que fazer com uma raiz que não é absoluta?",
      "decision": "O prefixo só é trocado quando o caractere anterior não é de caminho (ou é o início do texto) e o seguinte é barra, fim do texto, caractere que não é de caminho ou um ponto de fim de frase; raiz vazia ou relativa é ignorada.",
      "basis": "A spec pede a fronteira à direita (C2); sem a fronteira à esquerda uma raiz curta como /r casaria no meio de outro caminho, um ponto final deixaria o prefixo vazar, e uma raiz como '.' (args.repo relativo) reescreveria qualquer texto.",
      "alternative": "Conferir só a fronteira à direita e aceitar qualquer raiz.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R8",
      "question": "O campo logSha, que também entra no baseline gravado, precisa ser retirado do run.json como log e outPath?",
      "decision": "Não: fica, e run-record.mjs não muda.",
      "basis": "run-record.mjs:369-371 retira só caminhos locais; um sha256 não é caminho, e o run.json já guarda outSha.",
      "alternative": "Retirar logSha junto de log e outPath em run-record.mjs.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R10",
      "question": "Em que ordem recordSafe troca as raízes e reduz os caminhos de pt-evidence?",
      "decision": "Primeiro troca as raízes conhecidas (a mais longa antes), depois reduz o que começa em <repo> ou <wt> e termina em pt-evidence/; a redução genérica de caminho absoluto sem espaços fica por último, para o que está fora das duas raízes.",
      "basis": "Revisão do plano: uma expressão genérica aplicada antes quebra numa raiz com espaço ou letra não ASCII (pasta de usuário do Windows) e deixa parte do caminho pessoal no registro. Troca a ordem descrita na prosa do Design da spec, com o mesmo resultado pedido.",
      "alternative": "Reduzir pt-evidence primeiro, como na prosa da spec.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R9",
      "question": "Como dividir o trabalho?",
      "decision": "Duas tarefas em sequência: a troca dos prefixos (AC1) e a citação dos logs (AC3), com as conferências de AC2, AC4, AC5 e a suíte inteira no fim da segunda.",
      "basis": "As duas mexem no mesmo arquivo e a segunda usa recordSafe; uma tarefa só de conferência não acrescentaria commit.",
      "alternative": "Uma terceira tarefa só de verificação.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
