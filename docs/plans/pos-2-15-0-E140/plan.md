# Plano E140 -- Candidata 2.15.2 com volta e portões, pronta para o dono publicar

**Roadmap:** docs/plans/roadmap-pos-2-15-0/

Spec: `docs/plans/pos-2-15-0-E140/spec.md`. Todas as tarefas rodam na worktree do entregável `/home/odecio/projects/claude-play-wt/E140`, em `feat/E140` (a T3 e a T7 trocam para a volta local e voltam a `feat/E140` com a árvore limpa, R6 da spec). Nenhuma tarefa precisa de navegador. Nenhuma tarefa roda `run-batch.mjs`, `run-baseline.mjs`, `run-trigger.mjs`, `sonda-*.mjs` nem `claude -p` (BLQ-1), nem edita `coordinator.js` (DEC-007) ou a pasta `docs/plans/roadmap-pos-2-15-0/`. As tarefas internas não fazem push, tag, merge nem `git fetch`; a peça 5 é a T10, externa, executada só pelo dono em pessoa (DEC-015, H2, AC8), e o G8 no Windows é da sessão H1. Um comando simples por chamada; mensagens de commit começam com `E140 T<n>:` e quem commita em `feat/E140` é o chamador.

Ordem: versão e nota (T1), regra com tamanhos (T2), volta filha da candidata (T3), portões da candidata (T4, T5, T6), portões da volta (T7), revisão opus (T8; o effort high é da H3, R12), varredura de privacidade (T9) e publicação pelo dono (T10). Cada portão vai para `docs/plans/pos-2-15-0-E140/portoes.md` (SHA, comando, saída resumida, contagem de testes), uma linha por portão de G2 a G10 para cada ponta (REQ-043). G7 nunca roda junto com G1 nem com G8 (porta 48731, `.claude/rules/measure.md`).

Quando um passo não pode ser exercido neste ambiente (G8 no Windows), a evidência aceitável é a linha `pendente (H1)` em `portoes.md` com o comando exato que a sessão do dono deve rodar; nunca um resultado inventado.

## Tarefas

### Tarefa 1: Versão 2.15.2 nos três lugares e nota da versão

Teste primeiro: trocar a asserção `assert.equal(p.version, '2.15.0')` de `plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs:4240` para `'2.15.2'` e ver `node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs` falhar; depois mudar `plugins/productivity-tools/.claude-plugin/plugin.json:4` para `"version": "2.15.2"` e a linha da tabela de `README.md:26` para `| 2.15.2 |`, e ver passar. Os outros `2.15.0` do repositório (`docs.test.mjs:36`, `split.test.mjs:22`, `tools/measure/lote-gate.mjs:25`) não mudam (spec, AC1).

`README.md:31`: a frase "What changed" passa a começar por "What changed in productivity-tools 2.15.2: read the [2.15.2 note](docs/releases/2026-12-07-productivity-tools-2.15.2.md) (...)" e segue com "in 2.15.0, the [2.15.0 note](...)" e as demais, sem tirar nenhuma (R4).

Nota nova `docs/releases/2026-12-07-productivity-tools-2.15.2.md` (a data do nome é a do dia em que a nota é escrita; se não for 2026-12-07, o nome segue a data real e o AC2 continua valendo pelo glob), em pt-BR, no modelo de `docs/releases/2026-12-06-productivity-tools-2.15.0.md`:

- o que muda: uma linha por entregável integrado (E132 a E139 e E142), citando `docs/plans/pos-2-15-0-E<id>/spec.md` de cada um, a partir do título e da intenção de cada spec;
- `## Compatibilidade`: agentes, formatos e versão mínima do Claude Code inalterados; leitura de `includeCoAuthoredBy` pelo preflight conforme DEC-046 e DEC-047; tamanhos LF de `roadmap-release.js`, `release-specplan.js` e `coordinator.js` com o teto entre parênteses, como em `2026-12-06-productivity-tools-2.15.0.md:83-86`, medidos com `node -e` normalizando CRLF;
- `## Medição`: nenhum lote pago sobre a 2.15.2; a medição da 2.15.0 ficou contaminada pela montagem do lote (`docs/reports/2026-12-07-investigacao-custo-2-15-0.md`); a base limpa é o E141, que depende da BLQ-1;
- `## Como voltar (volta 2.15.3)`: a volta `volta/productivity-tools-2.15.3` tem o conteúdo da 2.15.0 fora de `docs/`; publicá-la pede o dono; uma execução em andamento que retoma numa versão nova repete a revisão final (`.claude/rules/release.md:13`).

Commit: `E140 T1: chore(productivity-tools): versão 2.15.2`.

### Tarefa 2: Tamanhos LF medidos na regra workflows-and-lib.md

Teste primeiro: rodar o comando do AC5 e ver sair 1 (a regra ainda não cita os tamanhos atuais). Medir `roadmap-release.js` e `release-specplan.js` em caracteres LF (hoje 236,713 e 76,711) e acrescentar à linha `.claude/rules/workflows-and-lib.md:14` os dois números no formato `toLocaleString('en-US')`, com a data da medição, por exemplo "`roadmap-release.js` <= `255,000` (at `236,713`, measured 2026-12-07) and its child `release-specplan.js` <= `120,000` (at `76,711`, measured 2026-12-07)". Manter `286,500` e `95,000` (`docs.test.mjs:228-234`) e a frase do `coordinator.js` (cerca de `90,392`), que não muda. Ver o AC5 passar.

Se a sincronização da `feat/E140` com a release mudar algum dos dois arquivos depois desta tarefa, mede-se de novo e a regra passa a citar os números novos antes da revisão (C1); a T5 confere de novo.

Commit: `E140 T2: docs(rules): tamanhos LF medidos de roadmap-release.js e release-specplan.js`.

### Tarefa 3: Volta local volta/productivity-tools-2.15.3

Artefato desta entrega (R2, R6 da spec), só local, nunca enviado por esta tarefa. Na worktree do E140, com `git status --porcelain` vazio e `feat/E140` na ponta da T2:

1. `git switch -c volta/productivity-tools-2.15.3` (filha do commit da candidata, `.claude/rules/release.md:14`).
2. `git restore --source=productivity-tools--v2.15.0 --staged --worktree -- . ':!docs'`: tudo fora de `docs/` volta à árvore da tag; arquivos criados depois da tag fora de `docs/` saem (C4; hoje não há nenhum, conferido com o check de `--diff-filter=A`). Conferir também que `git diff --name-only productivity-tools--v2.15.0 volta/productivity-tools-2.15.3 -- . ':!docs'` lista só os três arquivos da versão.
3. Mudar os três lugares da versão para `2.15.3` (`plugin.json:4`, linha da tabela de `README.md`, asserção de `flow.test.mjs`) e `git add` só esses três arquivos.
4. `git commit -F <arquivo em /home/odecio/projects/claude-play-wt/_tmp/E140/>` com a mensagem `E140 T3: chore(productivity-tools): volta 2.15.3 com o conteúdo da 2.15.0` e a linha `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`. É o único commit da volta (R6).
5. `git switch feat/E140` e conferir `git status --porcelain` vazio.
6. Criar `docs/plans/pos-2-15-0-E140/portoes.md` com o registro da volta: SHA da volta, SHA da candidata (o pai dela) e a saída de `git diff --name-only productivity-tools--v2.15.0 volta/productivity-tools-2.15.3 -- plugins README.md`. Commit em `feat/E140`: `E140 T3: docs(plans): registro da volta 2.15.3` (R7). Apagar `_tmp/E140/`.

Revisor: além do commit do registro na `feat/E140`, lê `git diff productivity-tools--v2.15.0 volta/productivity-tools-2.15.3` e `git log feat/E140..volta/productivity-tools-2.15.3` (só o commit da volta), que é onde está o conteúdo da tarefa.

### Tarefa 4: Portões G2 a G6 na candidata

Sem mudança de código. Na ponta de `feat/E140`, um comando por vez: G2, G3, G4, G5 e G6 (comandos canônicos). Completa `docs/plans/pos-2-15-0-E140/portoes.md` (criado pela T3) com: SHA da candidata e da volta; uma tabela por ponta com uma linha por portão de G2 a G10 (comando, exit, saída resumida, contagem de testes); as linhas desta tarefa preenchidas e as demais como `pendente`. Commit: `E140 T4: docs(plans): portões G2 a G6 da candidata 2.15.2`.

### Tarefa 5: G9, G10 e conferências de AC5 e AC6 na candidata

Sem mudança de código. G9 (embeds nos 5 alvos, cobre G5), G10 (tetos), o `docs.test.mjs` com a conferência do AC5 (mede de novo depois da última sincronização, C1) e as duas metades do AC6 (`coordinator.js` igual à tag; folga de `roadmap-release.js` >= 15,000). Preenche as linhas em `portoes.md`, com a contagem de testes do G10. Commit: `E140 T5: docs(plans): G9, G10 e folgas da candidata`.

### Tarefa 6: G7 na candidata e quadro do G8

`node tools/gate/linux-run.mjs` na ponta de `feat/E140`, sozinho (sem G1, G8 ou outro teste no WSL; ele fotografa a worktree pelo `HEAD`, `tools/gate/linux-run.mjs:48-74`). Registrar em `portoes.md` SHA, total, pass, skipped e duração. Preparar no mesmo arquivo o quadro do G8 para as duas pontas: comando exato para o Git Bash do Windows, uma linha por tentativa com a causa (EADDRINUSE na 48731, EPERM em arquivo de estado), sempre sozinho, como na 2.15.0 (C3), com o estado `pendente (H1)` (R10). Commit: `E140 T6: docs(plans): G7 da candidata e quadro do G8`.

### Tarefa 7: Portões na volta (G2 a G7, G9, G10)

Com a árvore limpa: `git switch volta/productivity-tools-2.15.3`; rodar G2, G3, G4, G5, G6, G9, G10 e, por último e sozinho, G7, guardando as saídas em `/home/odecio/projects/claude-play-wt/_tmp/E140/` (fora da árvore). Conferir o comando do AC3 (3 arquivos). `git switch feat/E140`, `git status --porcelain` vazio, e só então gravar os resultados da volta em `portoes.md` (SHA da volta, uma linha por portão de G2 a G10; G8 `pendente (H1)`). Nenhum commit na volta nesta tarefa. Apagar a pasta `_tmp/E140/` ao fim. Commit: `E140 T7: docs(plans): portões da volta 2.15.3`.

### Tarefa 8: Revisão opus da candidata inteira

Tarefa de julgamento (opus; a rota do plano emite effort medium para toda tarefa opus, R12): lê `git diff productivity-tools--v2.15.0..feat/E140` inteiro (não só o diff desta entrega) e grava em `portoes.md` o veredito `publicar` ou `não publicar`, com os achados por categoria, o SHA revisado e o effort usado (medium), mais a linha `revisão opus/high: pendente (H3)` com o intervalo que a sessão do dono deve ler. Um veredito `não publicar` não é corrigido aqui: fica registrado para o dono. Commit: `E140 T8: docs(plans): revisão opus da candidata 2.15.2`.

### Tarefa 9: Varredura de privacidade

Lê as linhas adicionadas de `git log -p origin/main..feat/E140` e `git log -p origin/main..volta/productivity-tools-2.15.3`, sem `git fetch` (usa a referência local `origin/main`), procurando caminhos pessoais, nomes de projetos privados, ids de sessão e segredos (`.claude/rules/release.md:20`). Grava em `portoes.md` o intervalo lido, o SHA de `origin/main` e o resultado. Achado: parar, gravar o achado e deixar a decisão para o dono, sem reescrever histórico (C2). Commit: `E140 T9: docs(plans): varredura de privacidade da candidata e da volta`.

### Tarefa 10: Publicação pelo dono em pessoa (peça 5)

Externa (X1 a X4). Quem executa é o dono em pessoa (DEC-015, REQ-046, H2), depois do merge desta entrega na `release/pos-2.15.0` e com o veredito `publicar` da T8 e a varredura limpa da T9; nenhum agente delegado roda push, tag ou merge no `main` (R11). Quando o workflow chega aqui, o pedido de autorização vai ao dono e, sem ele em pessoa, a tarefa fica pendente; esta tarefa não grava nada na `feat/E140` (`noCommit`). O workflow chega aqui antes do merge: nenhum agente executa passo algum desta tarefa, mesmo com a autorização dada; devolve NEEDS_HUMAN dizendo que nenhum efeito começou (R11). Ordem do dono, `.claude/rules/release.md:19-22` e o modelo `docs/plans/pos-2-10-4-E128/publicacao.md`: levar a volta a descender da ponta da release (merge só de documentação, como na volta 2.15.1); `git fetch`; conferir `origin/main` e a ausência da tag; `git merge --ff-only` da candidata no `main` (X1); tag anotada `productivity-tools--v2.15.2` e `git push --atomic origin main refs/tags/productivity-tools--v2.15.2 refs/heads/volta/productivity-tools-2.15.3` (X2); push da release (X3); `claude plugin marketplace update claude-play` e `claude plugin update productivity-tools@claude-play` (X4); comparar a pasta do cache com `git archive` da tag (só `.in_use` pode diferir); registrar com `release`, `log` e `set-status` na CLI do roadmap-tracker, no alvo.

## Evidência

AC1 a AC6 usam literalmente o comando `{verify: ...}` da spec. AC7 é ato humano: o dono confere em `portoes.md` G7, G8 (H1), veredito e varredura, e a linha do `log.md` entra depois do merge pela CLI no alvo (R1 da spec). AC8 é a peça 5, do dono em pessoa (H2, T10). A revisão opus com effort high que o card pede é a H3, e o AC7 não fecha sem ela (R12).

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E140",
  "title": "Candidata 2.15.2 com volta e portões, pronta para o dono publicar",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-15-0/",
  "constraints": [
    "Não editar coordinator.js (DEC-007) nem subir teto algum (REQ-033).",
    "Não editar a pasta docs/plans/roadmap-pos-2-15-0/ nesta branch.",
    "Não rodar run-batch.mjs, run-baseline.mjs, run-trigger.mjs, sonda-*.mjs nem claude -p (BLQ-1).",
    "Tarefas internas não fazem push, tag, merge nem git fetch, nem tocam o main ou a worktree principal; a volta fica só local até a T10, do dono em pessoa.",
    "G7 nunca roda junto com G1 nem com G8 (porta 48731).",
    "Cada tarefa termina em feat/E140 com git status --porcelain vazio.",
    "Achado de privacidade: parar e deixar para o dono, sem reescrever histórico."
  ],
  "tasks": [
    {
      "writes": [],
      "produces": [
        "versão 2.15.2 em plugin.json, README.md e flow.test.mjs",
        "docs/releases/2026-12-07-productivity-tools-2.15.2.md"
      ],
      "consumes": [],
      "covers": [
        "AC1",
        "AC2"
      ],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "n": 1,
      "title": "Versão 2.15.2 nos três lugares e nota da versão",
      "deps": [],
      "files": {
        "create": [
          "docs/releases/2026-12-07-productivity-tools-2.15.2.md"
        ],
        "modify": [
          "plugins/productivity-tools/.claude-plugin/plugin.json",
          "README.md"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs"
        ]
      },
      "score": {
        "ambiguity": 1,
        "reasoning": 1,
        "blast": 1,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "grep -c '\"version\": \"2.15.2\"' plugins/productivity-tools/.claude-plugin/plugin.json",
          "expect": "1"
        },
        {
          "cmd": "grep -c '| 2.15.2 |' README.md",
          "expect": "1"
        },
        {
          "cmd": "grep -c 'productivity-tools-2.15.2.md' README.md",
          "expect": "1 ou mais"
        },
        {
          "cmd": "grep -c -e 'Como voltar' -e 'Medição' -e 'Compatibilidade' docs/releases/2026-12-07-productivity-tools-2.15.2.md",
          "expect": "3 ou mais"
        }
      ]
    },
    {
      "writes": [],
      "produces": [
        "tamanhos LF de roadmap-release.js e release-specplan.js na regra"
      ],
      "consumes": [],
      "covers": [
        "AC5",
        "C1"
      ],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "n": 2,
      "title": "Tamanhos LF medidos na regra workflows-and-lib.md",
      "deps": [
        1
      ],
      "files": {
        "create": [],
        "modify": [
          ".claude/rules/workflows-and-lib.md"
        ],
        "test": [
          "plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs"
        ]
      },
      "score": {
        "ambiguity": 0,
        "reasoning": 1,
        "blast": 0,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node -e \"const fs=require('fs');const r=fs.readFileSync('.claude/rules/workflows-and-lib.md','utf8');const n=f=>fs.readFileSync(f,'utf8').replace(/\\r\\n/g,'\\n').length.toLocaleString('en-US');process.exit(['plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js','plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js'].every(f=>r.includes(n(f)))?0:1)\"",
          "expect": "exit 0"
        },
        {
          "cmd": "grep -c -e '286,500' -e '95,000' .claude/rules/workflows-and-lib.md",
          "expect": "1 ou mais"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs",
          "expect": "exit 0"
        }
      ]
    },
    {
      "writes": [],
      "produces": [
        "branch local volta/productivity-tools-2.15.3",
        "registro da volta em portoes.md"
      ],
      "consumes": [],
      "covers": [
        "AC3",
        "C4"
      ],
      "testFirst": {
        "exempt": "conformidade: a volta restaura a árvore da tag e em feat/E140 só entra o registro dela; não há teste novo para falhar antes"
      },
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "n": 3,
      "title": "Volta local volta/productivity-tools-2.15.3",
      "deps": [
        2
      ],
      "files": {
        "create": [
          "docs/plans/pos-2-15-0-E140/portoes.md"
        ],
        "modify": [],
        "test": []
      },
      "score": {
        "ambiguity": 1,
        "reasoning": 1,
        "blast": 1,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "git diff --name-only productivity-tools--v2.15.0 volta/productivity-tools-2.15.3 -- plugins README.md",
          "expect": "exatamente 3 linhas: README.md, plugins/productivity-tools/.claude-plugin/plugin.json e plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs"
        },
        {
          "cmd": "git diff --name-only --diff-filter=A productivity-tools--v2.15.0 volta/productivity-tools-2.15.3 -- . ':!docs'",
          "expect": "saída vazia"
        },
        {
          "cmd": "git log --oneline feat/E140..volta/productivity-tools-2.15.3",
          "expect": "1 linha, o commit E140 T3 da volta"
        },
        {
          "cmd": "git status --porcelain",
          "expect": "saída vazia"
        },
        {
          "cmd": "grep -c 'volta/productivity-tools-2.15.3' docs/plans/pos-2-15-0-E140/portoes.md",
          "expect": "1 ou mais"
        }
      ]
    },
    {
      "writes": [],
      "produces": [
        "docs/plans/pos-2-15-0-E140/portoes.md"
      ],
      "consumes": [
        {
          "task": 3,
          "sig": "registro da volta em portoes.md"
        }
      ],
      "covers": [
        "AC4"
      ],
      "testFirst": {
        "exempt": "verificação: roda portões sem mudar código; só grava o resultado"
      },
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "n": 4,
      "title": "Portões G2 a G6 na candidata",
      "deps": [
        3
      ],
      "files": {
        "create": [],
        "modify": [
          "docs/plans/pos-2-15-0-E140/portoes.md"
        ],
        "test": []
      },
      "score": {
        "ambiguity": 0,
        "reasoning": 0,
        "blast": 0,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/marketplace-tools",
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
        }
      ]
    },
    {
      "writes": [],
      "produces": [
        "linhas de G9, G10, AC5 e AC6 em portoes.md"
      ],
      "consumes": [
        {
          "task": 4,
          "sig": "docs/plans/pos-2-15-0-E140/portoes.md"
        }
      ],
      "covers": [
        "AC4",
        "AC5",
        "AC6",
        "C1"
      ],
      "testFirst": {
        "exempt": "verificação: roda portões e conferências sem mudar código; só grava o resultado"
      },
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "n": 5,
      "title": "G9, G10 e conferências de AC5 e AC6 na candidata",
      "deps": [
        4
      ],
      "files": {
        "create": [],
        "modify": [
          "docs/plans/pos-2-15-0-E140/portoes.md"
        ],
        "test": []
      },
      "score": {
        "ambiguity": 0,
        "reasoning": 0,
        "blast": 0,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs",
          "expect": "exit 0, 0 falhas"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "git diff --quiet productivity-tools--v2.15.0 HEAD -- plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js",
          "expect": "exit 0"
        },
        {
          "cmd": "node -e \"const n=require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js','utf8').replace(/\\r\\n/g,'\\n').length;process.exit(255000-n>=15000?0:1)\"",
          "expect": "exit 0"
        }
      ]
    },
    {
      "writes": [],
      "produces": [
        "linhas de G7 da candidata e quadro do G8 em portoes.md"
      ],
      "consumes": [
        {
          "task": 4,
          "sig": "docs/plans/pos-2-15-0-E140/portoes.md"
        }
      ],
      "covers": [
        "AC7",
        "C3"
      ],
      "testFirst": {
        "exempt": "verificação: roda G7 no Docker sem mudar código; só grava o resultado"
      },
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "n": 6,
      "title": "G7 na candidata e quadro do G8",
      "deps": [
        5
      ],
      "files": {
        "create": [],
        "modify": [
          "docs/plans/pos-2-15-0-E140/portoes.md"
        ],
        "test": []
      },
      "score": {
        "ambiguity": 0,
        "reasoning": 0,
        "blast": 0,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "node tools/gate/linux-run.mjs",
          "expect": "exit 0, 0 falhas"
        },
        {
          "cmd": "grep -c 'G8' docs/plans/pos-2-15-0-E140/portoes.md",
          "expect": "1 ou mais"
        }
      ]
    },
    {
      "writes": [],
      "produces": [
        "linhas da volta em portoes.md"
      ],
      "consumes": [
        {
          "task": 3,
          "sig": "branch local volta/productivity-tools-2.15.3"
        }
      ],
      "covers": [
        "AC3",
        "AC7"
      ],
      "testFirst": {
        "exempt": "verificação: roda os portões na volta sem mudar código; só grava o resultado"
      },
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "n": 7,
      "title": "Portões na volta (G2 a G7, G9, G10)",
      "deps": [
        3,
        6
      ],
      "files": {
        "create": [],
        "modify": [
          "docs/plans/pos-2-15-0-E140/portoes.md"
        ],
        "test": []
      },
      "score": {
        "ambiguity": 1,
        "reasoning": 1,
        "blast": 1,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "test \"$(git diff --name-only productivity-tools--v2.15.0 volta/productivity-tools-2.15.3 -- plugins README.md | wc -l)\" -eq 3",
          "expect": "exit 0"
        },
        {
          "cmd": "grep -c 'volta' docs/plans/pos-2-15-0-E140/portoes.md",
          "expect": "1 ou mais"
        },
        {
          "cmd": "git branch --show-current",
          "expect": "feat/E140"
        },
        {
          "cmd": "git log --oneline feat/E140..volta/productivity-tools-2.15.3",
          "expect": "1 linha, o commit E140 T3"
        }
      ]
    },
    {
      "writes": [],
      "produces": [
        "veredito da revisão opus em portoes.md"
      ],
      "consumes": [],
      "covers": [
        "AC7"
      ],
      "testFirst": {
        "exempt": "verificação: revisão de leitura sem mudar código; só grava o veredito"
      },
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "n": 8,
      "title": "Revisão opus da candidata inteira",
      "deps": [
        7
      ],
      "files": {
        "create": [],
        "modify": [
          "docs/plans/pos-2-15-0-E140/portoes.md"
        ],
        "test": []
      },
      "score": {
        "ambiguity": 2,
        "reasoning": 2,
        "blast": 2,
        "verifiability": 1
      },
      "checks": [
        {
          "cmd": "git diff --stat productivity-tools--v2.15.0..feat/E140",
          "expect": "lista os arquivos da candidata inteira"
        },
        {
          "cmd": "grep -c -i 'veredito' docs/plans/pos-2-15-0-E140/portoes.md",
          "expect": "1 ou mais"
        }
      ]
    },
    {
      "writes": [],
      "produces": [
        "resultado da varredura de privacidade em portoes.md"
      ],
      "consumes": [],
      "covers": [
        "AC7",
        "C2"
      ],
      "testFirst": {
        "exempt": "verificação: leitura das linhas adicionadas sem mudar código; só grava o resultado"
      },
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "n": 9,
      "title": "Varredura de privacidade",
      "deps": [
        8
      ],
      "files": {
        "create": [],
        "modify": [
          "docs/plans/pos-2-15-0-E140/portoes.md"
        ],
        "test": []
      },
      "score": {
        "ambiguity": 1,
        "reasoning": 1,
        "blast": 1,
        "verifiability": 1
      },
      "checks": [
        {
          "cmd": "git rev-parse origin/main",
          "expect": "um SHA, o mesmo gravado em portoes.md"
        },
        {
          "cmd": "git log --oneline origin/main..volta/productivity-tools-2.15.3",
          "expect": "1 ou mais linhas, todas lidas pela varredura"
        },
        {
          "cmd": "grep -c -i 'varredura' docs/plans/pos-2-15-0-E140/portoes.md",
          "expect": "1 ou mais"
        }
      ]
    },
    {
      "writes": [],
      "produces": [],
      "consumes": [
        {
          "task": 3,
          "sig": "branch local volta/productivity-tools-2.15.3"
        }
      ],
      "covers": [
        "AC8",
        "X1",
        "X2",
        "X3",
        "X4"
      ],
      "testFirst": {
        "exempt": "efeito externo roda uma vez, pelo dono em pessoa: não há execução vermelha antes da verde"
      },
      "locks": [],
      "external": true,
      "externalDedupe": "Antes de cada ato o dono confere o estado: git ls-remote --tags origin refs/tags/productivity-tools--v2.15.2 vazio antes da tag e do push (se a tag já existe no remoto, não repete); git rev-parse origin/main igual ao SHA esperado antes do merge --ff-only (se main já está na candidata, não repete); versão 2.15.2 já na pasta do cache antes do update (se já está, só compara com git archive); a CLI do rastreador recusa registrar a mesma release duas vezes.",
      "noCommit": true,
      "n": 10,
      "title": "Publicação pelo dono em pessoa (peça 5)",
      "deps": [
        9
      ],
      "files": {
        "create": [],
        "modify": [],
        "test": []
      },
      "score": {
        "ambiguity": 1,
        "reasoning": 1,
        "blast": 2,
        "verifiability": 1
      },
      "checks": [
        {
          "cmd": "git ls-remote --tags origin refs/tags/productivity-tools--v2.15.2",
          "expect": "antes: vazio; depois: uma linha com a tag"
        },
        {
          "cmd": "git rev-parse productivity-tools--v2.15.2^{commit}",
          "expect": "o SHA da candidata aprovada"
        },
        {
          "cmd": "claude plugin list",
          "expect": "productivity-tools@claude-play na versão 2.15.2"
        }
      ]
    }
  ],
  "evidence": [
    {
      "ac": "AC1",
      "kind": "test",
      "command": "grep -q '\"version\": \"2.15.2\"' plugins/productivity-tools/.claude-plugin/plugin.json && grep -q '| 2.15.2 |' README.md && grep -q \"'2.15.2'\" plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "test",
      "command": "f=$(ls docs/releases/*-productivity-tools-2.15.2.md) && grep -q 'Como voltar' \"$f\" && grep -q 'Medição' \"$f\" && grep -q 'Compatibilidade' \"$f\"",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC3",
      "kind": "test",
      "command": "test \"$(git diff --name-only productivity-tools--v2.15.0 volta/productivity-tools-2.15.3 -- plugins README.md | wc -l)\" -eq 3",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC4",
      "kind": "integration",
      "command": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools && claude plugin validate . && claude plugin validate plugins/productivity-tools && node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js && node --test plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC5",
      "kind": "test",
      "command": "node -e \"const fs=require('fs');const r=fs.readFileSync('.claude/rules/workflows-and-lib.md','utf8');const n=f=>fs.readFileSync(f,'utf8').replace(/\\r\\n/g,'\\n').length.toLocaleString('en-US');process.exit(['plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js','plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js'].every(f=>r.includes(n(f)))?0:1)\" && grep -q '286,500' .claude/rules/workflows-and-lib.md && grep -q '95,000' .claude/rules/workflows-and-lib.md && node --test plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC6",
      "kind": "test",
      "command": "git diff --quiet productivity-tools--v2.15.0 HEAD -- plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js && node -e \"const n=require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js','utf8').replace(/\\r\\n/g,'\\n').length;process.exit(255000-n>=15000?0:1)\"",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC7",
      "kind": "human",
      "command": null,
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC8",
      "kind": "human",
      "command": null,
      "external": false,
      "externalDedupe": null,
      "blq": null
    }
  ],
  "rulings": [
    {
      "id": "R7",
      "question": "Como a T3, cujo conteúdo é um commit na volta, se encaixa na contagem de commits em feat/E140?",
      "decision": "A T3 faz o único commit da volta/productivity-tools-2.15.3, local, e depois um commit em feat/E140 que cria portoes.md com o registro da volta; declara noCommit false e lista só portoes.md em files.",
      "basis": "R6 da spec permite o commit local na volta; o workflow conta o commit da tarefa em feat/E140, e uma tarefa com noCommit true não pode mudar nem commitar arquivo.",
      "alternative": "noCommit true com o commit feito só na volta.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R8",
      "question": "A volta é filha de que commit, se portoes.md é commitado em feat/E140 depois dela?",
      "decision": "Filha do commit da T2 (candidata com versão, nota e regra); os commits de T3 a T9 em feat/E140 só mexem em docs/plans/pos-2-15-0-E140/portoes.md e não entram na volta.",
      "basis": ".claude/rules/release.md:14 pede filha da candidata; o conteúdo da candidata fora de docs/ não muda depois da T2, e o dono leva a volta a descender da ponta da release na peça 5 (AC8).",
      "alternative": "Recriar a volta no fim, filha da ponta com portoes.md, e rodar os portões dela de novo.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R9",
      "question": "G7 no Docker local e a leitura de origin/main sem fetch são efeitos externos?",
      "decision": "Não: G7 roda no contêiner local de portões sobre uma foto da worktree e a varredura lê a referência local origin/main; nada sai da máquina nem muda dado compartilhado.",
      "basis": "tools/gate/linux-run.mjs:48-74 cria um commit sem ref só local; o preflight e os portões da base já rodam G7 nesta máquina.",
      "alternative": "Marcar G7 como externo e pedir autorização a cada rodada.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R10",
      "question": "Como o plano registra o G8, que esta worktree do WSL não roda?",
      "decision": "Linhas pendente (H1) em portoes.md para as duas pontas, com o comando exato e um quadro de tentativas (C3); nenhum resultado é inventado e o AC7 fica aberto até o dono conferir.",
      "basis": "needsPerson H1 da spec: G8 só roda no Git Bash do Windows.",
      "alternative": "Rodar a suíte no WSL como substituto do G8.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R11",
      "question": "A revisão do plano pede tirar a T10 e deixar X1 a X4 só na H2, como na R5 da spec. Por que ela continua?",
      "decision": "A T10 continua só como portadora de X1 a X4: nenhum agente executa passo dela, mesmo autorizado (devolve NEEDS_HUMAN sem efeito), e os atos são do dono em pessoa depois do merge (H2). Tirar a T10 e esta decisão pede antes uma correção da spec que esvazie externalEffects e deixe X1 a X4 na H2.",
      "basis": "plan-tool check --spec sem a T10 sai 1 com external-effect-unperformed em X1, X2, X3 e X4 (medido), e a correção do plano só escreve o plano, não a spec; DEC-015 e REQ-046 reservam push, tag e publicação ao dono.",
      "alternative": "Corrigir a spec (externalEffects vazio, X1 a X4 na H2) e então remover a T10 e a R11.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R12",
      "question": "O card e a R3 da spec pedem revisão opus/high, e a rota do plano emite effort medium para toda tarefa opus. Como o effort high é atendido?",
      "decision": "A T8 roda em opus com effort medium e registra isso; a revisão opus com effort high da candidata inteira é feita pelo dono numa sessão interativa antes de publicar (H3), e o AC7 fica aberto até o veredito dela estar em portoes.md.",
      "basis": "lib/routing.mjs, regra 6, só dá effort high a tarefa sonnet com total 6 ou mais, sem campo do plano que o force; o AC7 já é conferido pelo dono, e nenhuma tarefa pode rodar claude -p (BLQ-1).",
      "alternative": "Rotear a T8 como sonnet/high (perde o opus) ou contar a revisão final do workflow, que a R3 da spec recusa por ler só o diff desta entrega.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": [
    {
      "id": "H1",
      "kind": "acceptance",
      "what": "Sessão no Git Bash do Windows que roda G8 na candidata (ponta da feat/E140) e na volta, sozinha (sem G1, G7 nem lote pago), e confere os registros de G7, G8, veredito e varredura em portoes.md.",
      "why": "G8 roda só no Windows, que esta worktree do WSL não alcança, e o AC7 é conferido pelo dono.",
      "blocking": false,
      "workaround": "AC1 a AC6 e G7 saem sem ela; o AC7 fica aberto como pendência."
    },
    {
      "id": "H2",
      "kind": "acceptance",
      "what": "Peça 5 em pessoa (T10): levar a volta a descender da ponta da release, merge --ff-only no main, tag anotada productivity-tools--v2.15.2, push atômico de main, tag e volta, push da release, atualização do cache, comparação com git archive da tag e registro com release, log e set-status.",
      "why": "REQ-046 e DEC-015: merge, tag, push e publicação só com o dono em pessoa.",
      "blocking": false,
      "workaround": "A candidata fica pronta na release/pos-2.15.0 e o AC8 fica como pendência do dono."
    },
    {
      "id": "H3",
      "kind": "acceptance",
      "what": "Antes de publicar, sessão interativa em opus com effort high que lê git diff productivity-tools--v2.15.0..feat/E140 inteiro e grava em portoes.md o veredito publicar ou não publicar, com o SHA revisado.",
      "why": "O card e a R3 da spec pedem revisão opus/high, e a tarefa do plano só roda em effort medium (R12).",
      "blocking": false,
      "workaround": "A T8 entrega o veredito opus em effort medium; o AC7 fica aberto até a revisão em high."
    }
  ],
  "removedTests": []
}
```
