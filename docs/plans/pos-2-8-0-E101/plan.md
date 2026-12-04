# Plano E101 -- Patch das lacunas do fecho

Spec: `spec.md` nesta pasta. Trabalho só no worktree do card (branch `e101-patch`). Três fatias de código independentes (cada uma entregável sozinha) e uma de documentação no fim. Testes das tarefas no container Linux: `node tools/gate/linux-run.mjs "<glob ou arquivo>"` (DEC-037, DEC-038). Não mudam `roadmap-release.js`, `roadmap-release-agy.py`, `coordinator.js`, `plugins/productivity-tools/lib/` nem `agents/` (DEC-063). Repositório público: nenhum caminho de perfil de usuário nem nome de outro projeto em teste, fixture ou doc. Mensagens de commit `type(scope): description`, sem a linha `Claude-Session:`. Nenhum teste é apagado e nenhum `t.skip` é criado.

## Tarefas

### Tarefa 1: outPath fora do run.json commitado

1. Teste primeiro, em `plugins/productivity-tools/scripts/run-record.test.mjs:167-180`: renomear para `E86/E101: approve writes run.json without log and outPath of the baseline gates; the prep file keeps both`. A expectativa `clean` (linha 175) passa a ter o gate `unit` sem `outPath` e com `outSha` (R3 da spec). A conferência do arquivo de prep (linhas 177-178) continua exigindo `local` inteiro. Rodar e ver falhar.
2. Em `plugins/productivity-tools/scripts/run-record.mjs:106-108`, o laço dos gates de `run.prep.baseline.gates` apaga `outPath` além de `log`; ajustar o comentário da linha 106 para citar os dois. `prep` (`run-record.mjs:79-87`) não muda.
3. Rodar e ver passar. Commit: `fix(productivity-tools): E101 run.json sem outPath nos gates do baseline`.

### Tarefa 2: add-decision --act reconhece a linha sem marca e a ruling cortada

Em `plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.mjs:1326-1340`.

1. Testes primeiro, em `plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs`:
   - No teste da linha 1216, renomear para `E90 AC3/E101: o ato vale por entrega, devolve a linha sem marca de mesmo texto, e --act inválido ou célula longa são recusados`; as linhas 1223-1224 passam a esperar `{ id: 'DEC-004', existing: true }`. O resto do teste fica.
   - No fim do bloco E97 (depois da linha 1279), com `addLegacy` (linha 1238), `addAct` (linha 1145, ato `R1`) e `snapshot`:
     - `E101: add-decision --act devolve a linha sem marca escrita depois de uma marcada da mesma entrega` (AC3): uma linha marcada, depois uma sem marca; `--act` com outro id e o mesmo texto da segunda responde `existing: true`, `changed: []`, bytes iguais.
     - `E101: add-decision --act reconhece a ruling cortada que a 2.9.0 gravou sem marca` (AC2): linha antiga no formato `<corpo> [...] texto completo em <fonte>`; a nova, com corpo mais curto (pelo menos 40 caracteres, terminando em fronteira de palavra) e o mesmo sufixo, responde `existing: true`, `changed: []`, bytes iguais. Repetir com a linha antiga ratificada (R2 da spec: qualquer status) e com corpo novo de exatamente 40 caracteres. A fonte do sufixo é um caminho relativo fictício.
     - `E101: o casamento por corte respeita piso, sufixo, marca, fronteira de palavra, comprimento e entrega` (C1, C2, C3): uma pasta nova por caso, cada um esperando `existing: false`: corpo novo de 39 caracteres; outra fonte no sufixo; outro idioma no sufixo (`full text in`); corpo novo que é prefixo só até o meio de uma palavra; linha antiga marcada por outro ato (`--act R2`); corpo novo mais longo que o antigo; ruling nova sem corte; outra entrega.
   - Rodar e ver falhar (AC2, AC3 e a expectativa nova do E90).
2. Ramo com `--act` (`roadmap.mjs:1331-1335`), nesta ordem de busca: a linha com o mesmo texto e a mesma marca (como hoje); entre as linhas sem marca de `mine`, em qualquer posição, a de mesmo texto (`sameText`), sem o recorte `mine.slice(0, first)`; entre as mesmas linhas sem marca, o casamento por corte. Corte: posição de `lastIndexOf(' [...] ')` em `withPeriod(stripScope(s))`. Casa quando `base` e a linha têm corte, os sufixos a partir do corte são iguais, o corpo novo tem pelo menos 40 caracteres, é prefixo do corpo antigo e o corpo antigo termina ali ou continua com espaço (R1 da spec). O formato do corte vem de `fitCell` (`roadmap-release.js:951-963`, só leitura). O resultado sai pelo caminho de `dup` (`roadmap.mjs:1336-1340`), sem campo novo (R6 da spec). Reescrever o comentário da linha 1332. A busca da pendente marcada (`roadmap.mjs:1343`) e o ramo sem `--act` não mudam.
3. Rodar e ver passar. Commit: `fix(productivity-tools): E101 add-decision --act reconhece linha sem marca e ruling cortada`.

### Tarefa 3: Varredura de pt-evidence não segue link

1. Testes primeiro, em `plugins/productivity-tools/scripts/capture.test.mjs`, perto do bloco E96 (linhas 1354-1458), com `withRepo`, `putOld`, `olderThanOne`, `runCli`:
   - `E101: sweep não segue nem apaga link de pasta dentro de pt-evidence (--older-than e --task-prefix)` (AC4, C4): pasta `outside` temporária com arquivo de 20 dias (mais velho que os dois cortes, `KEEP_MS` em `capture.mjs:49`); link criado com `fs.symlinkSync(outside, <repo>/.git/pt-evidence/E41-T1, 'junction')`. Um repositório novo por modo: `prune --older-than 1` e `prune --task-prefix E41-`. Conferir que o arquivo de fora e o link continuam e que `removed` e `swept` não citam o link nem nada dentro dele. Remover `outside` no `finally`.
   - `E101: pt-evidence que é um link continua varrido pela raiz` (C5): `pt-evidence` criado como junção para `outside`; `prune --older-than 1` apaga o arquivo velho e o cita em `removed`. Este caso já passa antes da mudança.
   - Só link de pasta (R4 da spec). Rodar e ver o primeiro falhar.
2. Em `plugins/productivity-tools/scripts/capture.mjs:411-416`, o filho passa a ser lido por `lstatSync` e um filho com `isSymbolicLink()` é pulado: não desce, não apaga, não entra em `removed`. A raiz continua lida por `readdirSync` (`capture.mjs:407`). Corrigir o comentário de `sweepReview` (`capture.mjs:423`), que diz que `sweep` segue link. O ramo `--task-prefix` (`capture.mjs:244-253`) e `walkStats` (`capture.mjs:275-293`) não mudam.
3. Rodar e ver passar. Commit: `fix(productivity-tools): E101 varredura de pt-evidence não segue link`.

### Tarefa 4: Documentação das três correções

1. Em `docs/releases/2026-12-03-productivity-tools-2.10.0.md`, sem apagar texto, acrescentar ` Corrigido na 2.10.2 (E101).` no fim da linha 34 (frase do E90) e dos limites das linhas 89 (ruling cortada), 90 (`outPath`) e 93 (varredura).
2. No fim da mesma nota, acrescentar a seção:

```markdown
## 2.10.2

Patch do productivity-tools sobre a 2.10.0 (E101, DEC-063).

- **`run.json` sem caminho local:** o `approve` do `run-record.mjs` tira `outPath` (além de `log`) dos gates do baseline no `run.json`; o prep local o mantém e `outSha` fica. A atualização não altera um `run.json` já commitado: confira antes de publicar o repositório.
- **`add-decision --act` não repete a DEC:** a linha sem marca de mesmo texto é devolvida em qualquer posição da entrega, e a ruling cortada gravada pela 2.9.0 é reconhecida quando o sufixo a partir de ` [...] ` é o mesmo e o corpo novo, com pelo menos 40 caracteres, é o começo do antigo até uma fronteira de palavra. Limite aceito: duas rulings da mesma entrega e fonte que só divergem depois do corte são tratadas como a mesma.
- **Varredura de `pt-evidence` não segue link:** um link abaixo da raiz não é seguido nem apagado; a própria raiz pode ser um link.
```

3. Em `plugins/productivity-tools/skills/roadmap-tracker/references/events/18-executor-decision.md:8`, substituir só a última frase do item 1 (`A same-text row older than the deliverable's first marked row is returned too, unchanged.`) por: `A same-text unmarked row of the deliverable is returned too, in any position, unchanged; so is an unmarked row 2.9.0 cut, when the suffix from " [...] " is the same and the new body (40 characters or more) is a word-boundary prefix of the old one.` A carga do evento tem de continuar dentro do orçamento de `prose-budget.test.mjs`.
4. `README.md` e `plugin.json` não mudam nesta tarefa (ver "Publicação").
5. Gates do card: G10 (suíte inteira no container, 0 falhas; a contagem de pulados continua em 8, DEC-059), G2 e G5. Commit: `docs(productivity-tools): E101 nota 2.10.2 e receita do --act`.

### Tarefa 5: Publicação 2.10.2 (só do orquestrador)

Tarefa externa, sem commit. Quem a executa é o orquestrador, sob as condições da DEC-064, e nunca um implementer. Cobre AC5, X1 (push atômico de `main`, da tag anotada `productivity-tools--v2.10.2` e da branch `volta/productivity-tools-2.10.3`) e X2 (atualizar marketplace e plugin e conferir o cache 2.10.2).

Antes de qualquer push, conferir se a tag `productivity-tools--v2.10.2` já existe no remoto (comando em `checks`; saída vazia quer dizer que não existe). Se existe, não publicar de novo: só conferir o cache. A conferência do cache 2.10.2 vai para o `log.md` do roadmap.

## Evidência

As linhas de AC1 a AC4 trazem o comando da marca da spec; neste card ele roda no container, como `node tools/gate/linux-run.mjs "<mesmo arquivo>"` (é o que está nos `checks` das tarefas). AC5, X1 e X2 são evidência do orquestrador.

## Publicação (o que entra na branch de publicação) Na branch de publicação (DEC-042) entram a versão em `plugin.json` e em `README.md:26`, a menção à 2.10.2 em `README.md:31` apontando para a seção nova da nota (R5 da spec) e a expectativa de versão em `plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs:3958`, que hoje fixa `2.10.0`.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E101",
  "title": "Patch das lacunas do fecho",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-8-0/",
  "constraints": [
    "Não mudar roadmap-release.js, roadmap-release-agy.py, coordinator.js, plugins/productivity-tools/lib/ nem agents/ (DEC-063).",
    "Testes das tarefas no container Linux por node tools/gate/linux-run.mjs (DEC-037, DEC-038).",
    "Não apagar teste e não criar t.skip novo.",
    "Repositório público: nenhum caminho de perfil de usuário nem nome de outro projeto em teste, fixture ou doc.",
    "Mensagens de commit sem a linha Claude-Session.",
    "Não rodar o CLI agy; nada pago.",
    "Publicação (AC5, X1, X2, Tarefa 5): só o orquestrador, sob a DEC-064; nunca um implementer."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "outPath fora do run.json commitado",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/scripts/run-record.mjs"
        ],
        "test": [
          "plugins/productivity-tools/scripts/run-record.test.mjs"
        ]
      },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": [
        "AC1"
      ],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": {
        "ambiguity": 0,
        "reasoning": 0,
        "blast": 0,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/scripts/run-record.test.mjs\"",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 2,
      "title": "add-decision --act reconhece a linha sem marca e a ruling cortada",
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
      "produces": [],
      "consumes": [],
      "covers": [
        "AC2",
        "AC3",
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
        "ambiguity": 0,
        "reasoning": 1,
        "blast": 1,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs\"",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 3,
      "title": "Varredura de pt-evidence não segue link",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/scripts/capture.mjs"
        ],
        "test": [
          "plugins/productivity-tools/scripts/capture.test.mjs"
        ]
      },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": [
        "AC4",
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
          "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/scripts/capture.test.mjs\"",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 4,
      "title": "Documentação das três correções",
      "deps": [
        1,
        2,
        3
      ],
      "files": {
        "create": [],
        "modify": [
          "docs/releases/2026-12-03-productivity-tools-2.10.0.md",
          "plugins/productivity-tools/skills/roadmap-tracker/references/events/18-executor-decision.md"
        ],
        "test": []
      },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": [],
      "testFirst": {
        "exempt": "verificação: só documentação, sem código; o orçamento de prosa e os gates do card conferem"
      },
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": {
        "ambiguity": 0,
        "reasoning": 0,
        "blast": 0,
        "verifiability": 1
      },
      "checks": [
        {
          "cmd": "node tools/gate/linux-run.mjs \"plugins/productivity-tools/scripts/prose-budget.test.mjs\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node tools/gate/linux-run.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 5,
      "title": "Publicação 2.10.2 (só do orquestrador)",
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
        "AC5",
        "X1",
        "X2"
      ],
      "testFirst": {
        "exempt": "efeito externo roda uma vez: não há execução vermelha antes da verde"
      },
      "locks": [],
      "external": true,
      "externalDedupe": "antes do push, git ls-remote --tags origin productivity-tools--v2.10.2; se a tag já existe no remoto, não publicar de novo, só conferir o cache 2.10.2",
      "noCommit": true,
      "score": {
        "ambiguity": 0,
        "reasoning": 1,
        "blast": 1,
        "verifiability": 1
      },
      "checks": [
        {
          "cmd": "git ls-remote --tags origin productivity-tools--v2.10.2",
          "expect": "exit 0"
        }
      ]
    }
  ],
  "evidence": [
    {
      "ac": "AC1",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/scripts/run-record.test.mjs",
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
      "command": "node --test plugins/productivity-tools/scripts/capture.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC5",
      "kind": "human",
      "command": null,
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "X1",
      "kind": "human",
      "command": null,
      "external": true,
      "externalDedupe": "o orquestrador confere antes do push que origin/main está em 42ccd19 e que a tag productivity-tools--v2.10.2 não existe no remoto (DEC-064)",
      "blq": null
    },
    {
      "ac": "X2",
      "kind": "human",
      "command": null,
      "external": true,
      "externalDedupe": "o orquestrador confere o cache de plugins antes de atualizar; se a 2.10.2 já está lá, só registra no log.md do roadmap",
      "blq": null
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Em que ordem entram as fatias e como o card se divide?",
      "decision": "Quatro tarefas de entrega: outPath, add-decision, varredura e documentação; as três primeiras sem dependência entre si, a documentação depois das três. A publicação é uma quinta tarefa externa (R3).",
      "basis": "A nota do dono fixa as quatro e a ordem; cada fatia de código é entregável sozinha e a documentação descreve as três.",
      "alternative": "Documentar cada correção dentro da própria tarefa.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "O que fazer com os nomes dos testes existentes cuja expectativa muda?",
      "decision": "Renomear no lugar os testes E86 do run.json e E90 AC3 por entrega, citando E101; os testes novos levam o prefixo E101. Nada entra em removedTests.",
      "basis": "Os dois testes continuam existindo com as mesmas conferências, salvo a expectativa que a spec muda; os nomes antigos ficariam falsos.",
      "alternative": "Manter os nomes antigos.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Como o AC5 e os efeitos externos X1 e X2 aparecem no plano?",
      "decision": "Última tarefa externa, sem commit, executada só pelo orquestrador sob a DEC-064 e nunca por um implementer; AC5, X1 e X2 são evidência humana, e a conferência do cache 2.10.2 vai para o log.md do roadmap.",
      "basis": "Correção do orquestrador durante a escrita do plano: o check exige tarefa externa para X1 e X2 (external-effect-unperformed). A DEC-064 continua dizendo quem publica.",
      "alternative": "Nenhuma tarefa de publicação, como na nota inicial, com o check falhando.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "A linha 31 do README.md e a versão entram na tarefa de documentação?",
      "decision": "Não: ficam para a branch de publicação, junto com a expectativa de versão em flow.test.mjs:3958.",
      "basis": "DEC-042 (versão só na publicação) e R5 da spec; o teste E25 AC3 fixa a versão do plugin.json.",
      "alternative": "Alterar o README.md neste branch.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
