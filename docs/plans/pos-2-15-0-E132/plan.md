# Plano E132 -- Pendências migradas e documentos da 2.15.0 corrigidos

**Roadmap:** docs/plans/roadmap-pos-2-15-0/

**Spec:** `spec.md` (nesta pasta). Entrega AC1 e AC4 a AC7 nesta branch; AC2 e AC3 já passam no alvo `release/pos-2.15.0`, onde as pendências foram gravadas pela DEC-045 (que substitui a DEC-017), e passam nesta árvore depois da sincronização com o alvo (R5). Requisitos da spec: REQ-001 a REQ-009 e REQ-037.

Todas as tarefas rodam no worktree `/home/odecio/projects/claude-play-wt/E132`, branch `feat/E132`, antes do merge. Nenhuma tarefa precisa de navegador, de servidor, de porta, de trava (nenhuma configurada) nem de efeito externo: só a CLI `plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.mjs` (uso `node roadmap.mjs <comando> <pasta> [argumentos] --json`, `roadmap.mjs:51`) e edição de dois documentos Markdown. Evidência aceitável é a saída 0 do comando `verify` de cada critério, rodado na raiz do worktree; os de AC2 e AC3 valem depois da sincronização com o alvo (caso C2: antes dela saem 1 sem defeito da entrega, e a branch não grava os itens para fazê-los passar). Nenhuma tarefa roda `run-batch.mjs`, `run-baseline.mjs`, `run-trigger.mjs`, `sonda-*.mjs` nem `claude -p` (BLQ-1), e nenhuma toca `coordinator.js` (DEC-007).

Regras comuns: cada comando da CLI roda com `--json`; saída 1 é recusa (corrigir o argumento, nunca o arquivo); nenhum bloco marcado é editado à mão; um comando simples por chamada (sem heredoc, laço, `&&` ou `;`); commits começam com `E132 T<n>:` e só adicionam os arquivos da tarefa; o chamador faz o commit. Nenhum teste é removido.

## Tarefas

### Tarefa 1: Pendências antigas com destino e migradas, DEC-015 ratificada

Pasta `docs/plans/roadmap-correcoes-p0-p3`. O bloco `pending` (`state.md:28-39`) tem os 10 itens da tabela "Destino das pendências" de `docs/plans/2026-12-07-plano-melhorias-pos-2-15-0.md:67-78`. Três chamadas de `drop-pending` (`roadmap.mjs:1540`, aceita vários `--match`, cada um único em um só item; ambíguo ou ausente sai 1 sem mudar nada, caso C1), uma por destino, todas com `--deliverable -`:

1. `--what "migrada para roadmap-pos-2-15-0"` com os trechos `teto de tamanho dos workflows` (item 1), `classifyRole` (item 3), `STAGE_CALL` (item 4), `seedDefect nem withClaudeMd` (item 5), `routedReview` (item 6), `EPERM ao gravar` (item 7) e `cerca de US$ 15 a 16` (item 10).
2. `--what "encerrada (decisão 2 de roadmap-pos-2-15-0)"` com `Destino de release/pos-2.10.4` (item 2) e `guarda o plano com dados originais` (item 9).
3. `--what "encerrada: varredura concluída antes da publicação (DEC-020)"` com `Varredura de privacidade` (item 8).

Depois, `now --item "2.15.0 publicada (DEC-020); pendências seguem em roadmap-pos-2-15-0"` (`roadmap.mjs:1685`) troca as três linhas de `state.md:3-7` por uma. Por fim, `ratify DEC-015 --what "DEC-015 ratificada por delegação ao opus (decisão 7 de roadmap-pos-2-15-0, regra do dono de 2026-11-29), não pelo dono em pessoa"` (`roadmap.mjs:1457-1496`; a DEC-015 está em `decisions.md:20` com origem executor e status pendente; o `--what` é sempre passado, caso C4). Os blocos `donot`, `panel`, `blockers` e `inflight` ficam como estão. Arquivos tocados (só pela CLI): `state.md`, `log.md`, `decisions.md` da pasta antiga.

**Pasta nova: fora desta tarefa e desta branch** (R5): a Tarefa 1 não roda `add-pending` e não grava nem commita nada em `docs/plans/roadmap-pos-2-15-0/`.

Conferência na branch: verify de AC1 e AC4 (este roda os dois checkers, G11 incluído). Commit `E132 T1: pendências antigas com destino e migradas, DEC-015 ratificada`.

### Tarefa 2: Errata na nota da 2.15.0

No fim de `docs/releases/2026-12-06-productivity-tools-2.15.0.md` (hoje 111 linhas) entra uma única seção `## Errata (AAAA-MM-DD)` com a data do dia da execução (`date +%F`; dezembro de 2026). Texto: depois da publicação, o lote de medição da 2.15.0 mudou `BATCHES` em `tools/measure/lote-gate.mjs` (arnês, não distribuído no plugin): a entrada E12 foi criada (commit `bf87957a`) e o teto do lote subiu de US$ 21 para US$ 22 (commit `eedd3741`), como se vê em `tools/measure/lote-gate.mjs:36`; a frase "(`lote-gate.mjs` não mudou)" da seção de entregas parciais (linha 61, intacta) vale para o código publicado. Base de "depois da publicação": os dois commits não são ancestrais da tag `productivity-tools--v2.15.0` (`git merge-base --is-ancestor` sai 1 para ambos, conferido no planejamento). Conferência: verify de AC5. Commit `E132 T2: errata da nota da 2.15.0`.

### Tarefa 3: Correção 40 para 41 e Adendo no relatório

Em `docs/reports/2026-12-07-investigacao-custo-2-15-0.md`: só a célula `` `script-runner` (40) `` da linha 41 passa a (41); nenhum outro número da tabela muda (R1 da spec). No fim (hoje 115 linhas, `## Fontes` na 113) entra uma única seção `## Adendo (AAAA-MM-DD)`, mesma data da Tarefa 2, só com os números do inventário de SRC-01 T4.2 (`docs/plans/2026-12-07-plano-melhorias-pos-2-15-0.md:118`): (a) turnos de review-log na retomada 15,3 para 19,0 (+US$ 0,027; execução inteira 21,7 para 25,0, +US$ 0,031); (b) resposta prematura do script-runner, 3 de 541, sem efeito duplo, cerca de US$ 0,053 por ocorrência, marcada como recontagem [R] com o método em uma frase (censo dos subagentes script-runner de todos os lotes medidos; prematura é Bash e a resposta na mesma mensagem; custo pela tabela `tools/measure/prices.json`); (c) desconto da leitura parcial grande da 2.14.0, líquido de cerca de US$ 0,094 por execução; e uma frase dizendo que a contagem de script-runner da tabela passou de 40 para 41 pela mesma recontagem. Sem caminhos pessoais, ids de sessão nem dados de outros projetos; nenhuma transcrição é relida. Conferência: verify de AC6 e AC7. Commit `E132 T3: relatório da investigação com 41 e adendo`.

### Tarefa 4: Pasta nova intocada; AC2 e AC3 chegam pela sincronização com o alvo (DEC-045)

Não grava nem commita nada (`noCommit`) e não roda `add-pending`. Pela DEC-045 (dono, por delegação ao opus; substitui a DEC-017), as pendências da pasta nova já estão gravadas em `docs/plans/roadmap-pos-2-15-0/state.md` na `release/pos-2.15.0` (os sete textos do Design da spec, linhas 29-35) e AC2 e AC3 passam no alvo; as duas pendências antigas fechadas pelo E133 (STAGE_CALL e seedDefect/withClaudeMd) não migram e constam como encerradas no `log.md` da pasta nova. Esta tarefa cobre AC2, AC3, C2 e C3 conferindo que a branch não escreveu na pasta nova (C3: o que vier dela chega só pela sincronização). Conferência: `git diff --quiet release/pos-2.15.0...HEAD -- docs/plans/roadmap-pos-2-15-0` sai 0 (o diff de três pontos parte da base comum, então o que a sincronização trouxe do alvo não conta). Os verify de AC2 e AC3 são as linhas de evidência e rodam depois da sincronização com o alvo (caso C2: antes dela saem 1 sem defeito da entrega). Sem navegador; evidência aceitável é a saída 0 desses comandos na raiz do worktree.

## Decisões do plano

R1 a R3 são da spec. As do plano (bloco de dados):

- R4: três chamadas de `drop-pending` agrupadas por destino, não dez; o `--what` do log é o mesmo dentro de cada grupo, e cada `--match` segue único.
- R5: nenhum `add-pending` roda nesta branch; pela DEC-045 as pendências já estão no alvo, e AC2 e AC3 são conferidos nesta árvore depois da sincronização com o alvo. A espera pelo dono (antiga H1) está resolvida pela DEC-045.
- R6: tarefas de documentação e rastreamento sem teste vermelho antes (`testFirst` isento): não há código; o verify de cada critério é a conferência.
- R7: data da Errata e do Adendo é a do dia da execução, igual nas duas seções.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E132",
  "title": "Pendências migradas e documentos da 2.15.0 corrigidos",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-15-0/",
  "constraints": [
    "Blocos marcados de state.md, log.md e decisions.md só mudam pela CLI roadmap.mjs; saída 1 é recusa, nunca convite a editar à mão.",
    "Nada em docs/plans/roadmap-pos-2-15-0/ é gravado nesta branch nem roda add-pending; as pendências já estão no alvo (DEC-045) e chegam pela sincronização com o alvo.",
    "Não rodar run-batch.mjs, run-baseline.mjs, run-trigger.mjs, sonda-*.mjs nem claude -p (BLQ-1).",
    "Não editar coordinator.js (DEC-007); nenhum código de produto, teste, teto ou prompt muda.",
    "Nenhum caminho pessoal, id de sessão ou dado de outro projeto nos documentos; nenhuma transcrição é relida."
  ],
  "removedTests": [],
  "tasks": [
    {
      "writes": [
        "docs/plans/roadmap-correcoes-p0-p3/state.md",
        "docs/plans/roadmap-correcoes-p0-p3/log.md",
        "docs/plans/roadmap-correcoes-p0-p3/decisions.md"
      ],
      "produces": [],
      "consumes": [],
      "covers": ["AC1", "AC4", "C1", "C4"],
      "testFirst": { "exempt": "conformidade: só rastreamento pela CLI, sem código; o verify de AC1 e AC4 é a conferência" },
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "n": 1,
      "title": "Pendências antigas com destino e migradas, DEC-015 ratificada",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "docs/plans/roadmap-correcoes-p0-p3/state.md",
          "docs/plans/roadmap-correcoes-p0-p3/log.md",
          "docs/plans/roadmap-correcoes-p0-p3/decisions.md"
        ],
        "test": []
      },
      "score": { "ambiguity": 0, "reasoning": 1, "blast": 1, "verifiability": 0 },
      "checks": [
        {
          "cmd": "test \"$(sed -n '/<!-- roadmap:pending -->/,/<!-- \\/roadmap:pending -->/p' docs/plans/roadmap-correcoes-p0-p3/state.md | grep -c '^- ')\" -eq 0 && ! grep -q '15 a 16' docs/plans/roadmap-correcoes-p0-p3/state.md && test \"$(sed -n '/<!-- roadmap:now -->/,/<!-- \\/roadmap:now -->/p' docs/plans/roadmap-correcoes-p0-p3/state.md | grep -c '^[0-9]')\" -eq 1",
          "expect": "exit 0"
        },
        {
          "cmd": "grep -Eq 'DEC-015 .*vigente' docs/plans/roadmap-correcoes-p0-p3/decisions.md && grep -Eq 'DEC-015.*opus' docs/plans/roadmap-correcoes-p0-p3/log.md && node docs/plans/roadmap-correcoes-p0-p3/check-roadmap.mjs && node docs/plans/roadmap-pos-2-15-0/check-roadmap.mjs",
          "expect": "exit 0"
        }
      ]
    },
    {
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": ["AC5"],
      "testFirst": { "exempt": "só documentação: seção nova num arquivo Markdown; o verify de AC5 é a conferência" },
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "n": 2,
      "title": "Errata na nota da 2.15.0",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "docs/releases/2026-12-06-productivity-tools-2.15.0.md"
        ],
        "test": []
      },
      "score": { "ambiguity": 0, "reasoning": 0, "blast": 0, "verifiability": 0 },
      "checks": [
        {
          "cmd": "test \"$(grep -c '^## Errata (2026-12-' docs/releases/2026-12-06-productivity-tools-2.15.0.md)\" -eq 1 && test \"$(grep -c 'E12' docs/releases/2026-12-06-productivity-tools-2.15.0.md)\" -ge 1 && grep -q 'não mudou' docs/releases/2026-12-06-productivity-tools-2.15.0.md",
          "expect": "exit 0"
        }
      ]
    },
    {
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": ["AC6", "AC7"],
      "testFirst": { "exempt": "só documentação: uma célula e uma seção num arquivo Markdown; o verify de AC6 e AC7 é a conferência" },
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "n": 3,
      "title": "Correção 40 para 41 e Adendo no relatório",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "docs/reports/2026-12-07-investigacao-custo-2-15-0.md"
        ],
        "test": []
      },
      "score": { "ambiguity": 0, "reasoning": 0, "blast": 0, "verifiability": 0 },
      "checks": [
        {
          "cmd": "grep -q 'script-runner. (41)' docs/reports/2026-12-07-investigacao-custo-2-15-0.md && ! grep -q 'script-runner. (40)' docs/reports/2026-12-07-investigacao-custo-2-15-0.md",
          "expect": "exit 0"
        },
        {
          "cmd": "test \"$(grep -c '^## Adendo' docs/reports/2026-12-07-investigacao-custo-2-15-0.md)\" -eq 1 && ! grep -Eq '/home/|C:.Users' docs/reports/2026-12-07-investigacao-custo-2-15-0.md",
          "expect": "exit 0"
        }
      ]
    },
    {
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": [
        "AC2",
        "AC3",
        "C2",
        "C3"
      ],
      "testFirst": {
        "exempt": "verificação: não grava nada; confere a pasta nova intocada nesta branch (DEC-045)"
      },
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": true,
      "n": 4,
      "title": "Pasta nova intocada; AC2 e AC3 chegam pela sincronização com o alvo (DEC-045)",
      "deps": [],
      "files": {
        "create": [],
        "modify": [],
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
          "cmd": "git diff --quiet release/pos-2.15.0...HEAD -- docs/plans/roadmap-pos-2-15-0",
          "expect": "exit 0"
        }
      ]
    }
  ],
  "evidence": [
    {
      "ac": "AC1",
      "kind": "test",
      "command": "test \"$(sed -n '/<!-- roadmap:pending -->/,/<!-- \\/roadmap:pending -->/p' docs/plans/roadmap-correcoes-p0-p3/state.md | grep -c '^- ')\" -eq 0 && ! grep -q '15 a 16' docs/plans/roadmap-correcoes-p0-p3/state.md && test \"$(sed -n '/<!-- roadmap:now -->/,/<!-- \\/roadmap:now -->/p' docs/plans/roadmap-correcoes-p0-p3/state.md | grep -c '^[0-9]')\" -eq 1",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "test",
      "command": "sed -n '/<!-- roadmap:pending -->/,/<!-- \\/roadmap:pending -->/p' docs/plans/roadmap-pos-2-15-0/state.md | grep -q '15 a 17,5' && sed -n '/<!-- roadmap:pending -->/,/<!-- \\/roadmap:pending -->/p' docs/plans/roadmap-pos-2-15-0/state.md | grep -q 'classifyRole' && sed -n '/<!-- roadmap:pending -->/,/<!-- \\/roadmap:pending -->/p' docs/plans/roadmap-pos-2-15-0/state.md | grep -q 'REQ 057' && sed -n '/<!-- roadmap:pending -->/,/<!-- \\/roadmap:pending -->/p' docs/plans/roadmap-pos-2-15-0/state.md | grep -q 'REQ 035' && sed -n '/<!-- roadmap:pending -->/,/<!-- \\/roadmap:pending -->/p' docs/plans/roadmap-pos-2-15-0/state.md | grep -q 'REQ 030' && sed -n '/<!-- roadmap:pending -->/,/<!-- \\/roadmap:pending -->/p' docs/plans/roadmap-pos-2-15-0/state.md | grep -q 'EADDRINUSE' && sed -n '/<!-- roadmap:pending -->/,/<!-- \\/roadmap:pending -->/p' docs/plans/roadmap-pos-2-15-0/state.md | grep -q 'T2.2'",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC3",
      "kind": "test",
      "command": "sed -n '/<!-- roadmap:pending -->/,/<!-- \\/roadmap:pending -->/p' docs/plans/roadmap-pos-2-15-0/state.md | grep -q '91%'",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC4",
      "kind": "test",
      "command": "grep -Eq 'DEC-015 .*vigente' docs/plans/roadmap-correcoes-p0-p3/decisions.md && grep -Eq 'DEC-015.*opus' docs/plans/roadmap-correcoes-p0-p3/log.md && node docs/plans/roadmap-correcoes-p0-p3/check-roadmap.mjs && node docs/plans/roadmap-pos-2-15-0/check-roadmap.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC5",
      "kind": "test",
      "command": "test \"$(grep -c '^## Errata (2026-12-' docs/releases/2026-12-06-productivity-tools-2.15.0.md)\" -eq 1 && test \"$(grep -c 'E12' docs/releases/2026-12-06-productivity-tools-2.15.0.md)\" -ge 1 && grep -q 'não mudou' docs/releases/2026-12-06-productivity-tools-2.15.0.md",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC6",
      "kind": "test",
      "command": "grep -q 'script-runner. (41)' docs/reports/2026-12-07-investigacao-custo-2-15-0.md && ! grep -q 'script-runner. (40)' docs/reports/2026-12-07-investigacao-custo-2-15-0.md",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC7",
      "kind": "test",
      "command": "test \"$(grep -c '^## Adendo' docs/reports/2026-12-07-investigacao-custo-2-15-0.md)\" -eq 1 && ! grep -Eq '/home/|C:.Users' docs/reports/2026-12-07-investigacao-custo-2-15-0.md",
      "external": false,
      "externalDedupe": null,
      "blq": null
    }
  ],
  "rulings": [
    {
      "id": "R4",
      "question": "As 10 pendências antigas saem em dez chamadas de drop-pending ou agrupadas?",
      "decision": "Três chamadas, uma por destino (migrada; encerrada pela decisão 2 da pasta nova; encerrada pela varredura da DEC-020), cada --match único em um só item.",
      "basis": "drop-pending aceita vários --match e grava uma linha de log por chamada (roadmap.mjs:1540-1570); o --what é igual dentro de cada destino.",
      "alternative": "Dez chamadas, uma linha de log por pendência.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Quem grava as pendências da pasta nova (parte da Peça 1 do card) e como AC2 e AC3 são conferidos?",
      "decision": "Ninguém nesta branch: as pendências já foram gravadas no alvo release/pos-2.15.0 (DEC-045, que substitui a DEC-017); a branch recebe os itens pela sincronização com o alvo, a Tarefa 4 confere que a pasta nova não foi escrita aqui, e os verify de AC2 e AC3 rodam nesta árvore depois da sincronização.",
      "basis": "DEC-045 (dono, por delegação ao opus) e a regra fixa da execução que proíbe branch de entrega de editar a pasta do roadmap; a spec (Design de AC2 e AC3, casos C2 e C3) segue a DEC-045.",
      "alternative": "Gravar os add-pending na própria branch, como o card pedia antes da DEC-045.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "As tarefas exigem teste vermelho antes?",
      "decision": "Não: todas são isentas (rastreamento pela CLI, documentação e entrega sem gravação; sem código); o verify de cada critério é a conferência.",
      "basis": "A spec exclui código e testes do escopo; os comandos verify já falham antes e passam depois.",
      "alternative": "Criar testes node --test que leem os arquivos.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R7",
      "question": "Que data levam a Errata e o Adendo?",
      "decision": "A data do dia da execução (date +%F), a mesma nas duas seções.",
      "basis": "A spec manda a data do dia da execução; AC5 exige dezembro de 2026, e a execução é em dezembro de 2026.",
      "alternative": "Fixar 2026-12-07, data da spec.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
