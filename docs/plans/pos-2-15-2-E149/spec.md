# Spec E149 -- A CLI do rastreador diz o motivo da recusa e não grava no ensaio

## Intenção

A CLI do rastreador (`plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.mjs`, daqui em diante TR) recusa chamadas de um jeito que custa rodadas: o código da recusa some quando a saída é filtrada (`| tail -1`, `2>/dev/null`), `log ... --dry-run` grava, a mensagem de tamanho conta o prefixo que a própria CLI acrescenta e não diz o máximo do argumento, `block-open` recusa um `--what` que cabe na célula do bloqueio, e `unknown-id` não diz como citar um id de outro roadmap. Esta entrega corrige as cinco coisas sem mudar a saída `--json`, que é o que o workflow `roadmap-release` lê. Fonte: `docs/plans/2026-12-07-plano-correcoes-falhas-de-sessao.md`, seção E149 (C2 a C5); REQ-014, REQ-015, REQ-016, REQ-017 e REQ-032 de `docs/plans/roadmap-pos-2-15-2/requirements.md`.

## Escopo

Dentro:

- Linha de resumo do modo texto com os códigos das recusas e as linhas `ERROR` repetidas no stderr quando o exit é diferente de 0 (REQ-014).
- `--dry-run` em qualquer comando que não seja `close-from-state` vira `usage` (exit 2) antes de ler ou gravar qualquer arquivo (REQ-015).
- Mensagens de tamanho que dizem o máximo do argumento e quantos caracteres ele tem, descontando o texto que a CLI acrescenta (REQ-016).
- `fitWhat` na cópia do log de `block-open` e nos textos padrão de `--what` de `integrate`, `ratify`, `supersede` e `release` (REQ-032).
- Dica na recusa `unknown-id` dizendo como citar o id de outro roadmap (REQ-017).
- Testes novos em `plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs`, com os nomes que os critérios procuram.

Fora:

- Tabela de opções aceitas por comando (C3 do plano: fica fora de propósito, seção 7 da fonte).
- Ordem trocada do `next-id` (C5, rejeitado na fonte).
- Mudanças em `check-roadmap.mjs` (nem na mensagem do `unknown-id`, nem na primeira linha de versão): a dica entra no TR (R3).
- A saída `--json`, o `exitCode` e os códigos das recusas não mudam.
- Mensagem de `fitEvidence` (`roadmap.mjs:853`): é uma célula calculada pela CLI, não um argumento, e dois testes fixam o texto dela (`roadmap.test.mjs:2139`, `roadmap.test.mjs:2370`).

O que não fazer: não tocar `plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js`, não subir nenhum teto de tamanho, não editar nenhuma pasta de roadmap (`docs/plans/roadmap-*/`), não mudar a versão do plugin.

## Desenho

**AC1 (log --dry-run sai 2 sem gravar).** Hoje `--dry-run` é uma flag global (`roadmap.mjs:47`) e só `close-from-state` a lê (`roadmap.mjs:914`); os outros comandos a ignoram e gravam. Em `run` (`roadmap.mjs:1782`), logo depois da checagem de comando conhecido (`roadmap.mjs:1797`) e antes de resolver a pasta e carregar o roadmap (`roadmap.mjs:1798-1816`), entra `if (flags['dry-run'] && command !== 'close-from-state') throw usage(...)`, com a mensagem `--dry-run is accepted only by close-from-state; nothing was written`. `usage` já é exit 2 (`roadmap.mjs:23`). Como a recusa acontece antes de `loadRoadmap`, nada é lido nem gravado. A ajuda (`roadmap.mjs:74`) já mostra `--dry-run` só em `close-from-state` e não muda. Teste novo `E149 dry-run: log --dry-run exits 2 and writes nothing`: `snapshot` da pasta (`roadmap.test.mjs:190`) antes e depois de `cli(f.dir, 'log', '--deliverable', 'E1', '--what', 'x', '--evidence', 'a.md', '--dry-run')`, exit 2, código `usage`, `changed` vazio e pasta idêntica. O teste existente `close-from-state --dry-run decides and writes nothing` (`roadmap.test.mjs:1974`) continua passando.

**AC2 (código no resumo e no stderr).** `formatText` (`roadmap.mjs:1849`) escreve as linhas `ERROR` (`roadmap.mjs:1853`) e o resumo (`roadmap.mjs:1858`) só no stdout. Muda: com pelo menos um erro, o resumo passa a `roadmap <cmd>: changed N file(s), K error(s) [code-a, code-b], W warning(s)` (códigos sem repetição, na ordem em que aparecem); sem erro, a linha fica byte a byte igual, o que mantém o teste `E114 AC3` (`roadmap.test.mjs:1138-1145`). No bloco `isMain` (`roadmap.mjs:1871-1883`), no modo texto e com `exitCode !== 0`, cada `ERROR <code>: <message>` também vai para o stderr com `console.error`; com `--json` nada vai para o stderr (R1). Quem consome a CLI no workflow usa sempre `--json` (`cliCmd` em `flow.test.mjs:3342-3343`; `roadmap-release.js:917` lê `o.errors` do JSON), então nenhum consumidor compara a linha de texto. Teste novo `E149 stderr: a refusal names its code in the summary and on stderr`: `spawnCli` (`roadmap.test.mjs:188`) de `log` sem `--evidence` numa pasta de `makeFolder`, exit 1, a última linha do stdout casa `1 error(s) [evidence-missing]` e o stderr contém `ERROR evidence-missing:`; a mesma chamada com `--json` tem stderr vazio e JSON igual ao de hoje.

**AC3 (block-open aceita um --what que cabe na célula).** `block-open` grava `opts.what` na célula do bloqueio (`roadmap.mjs:1190`) e copia `${blq} aberto: ${opts.what}` para o log (`roadmap.mjs:1191`); `logRow` mede a cópia inteira contra `cellChars` (`roadmap.mjs:389`), então um `--what` de 300 caracteres é recusado por causa do prefixo. Muda: a cópia do log passa por `fitWhat` (`roadmap.mjs:646`), que corta no último espaço e põe reticências. Para que o argumento continue limitado, `block-open` chama `checkCell(ctx, '--what', opts.what)` (`roadmap.mjs:653`) antes de montar as edições, substituindo o `refuseMarker` de `roadmap.mjs:1146` (que `checkCell` já faz); assim um `--what` acima da célula é `cell-too-long` com a mensagem do AC4 em vez de cair no `cell-limit` do checker (`check-roadmap.mjs:813`). Teste novo `E149 block-open: block-open accepts a --what that fits the blocker cell`: `--what` com exatamente `cellChars` (300 na fixture, `fixtures/valid/roadmap.config.json:32`) caracteres sai 0, a célula do bloqueio tem o texto inteiro, a linha do log tem no máximo 300 caracteres na célula e termina em `…`, e `brief` mostra 0 erros do checker; um `--what` de 301 é recusado com `cell-too-long` e nada muda.

**AC4 (a mensagem informa o máximo do argumento).** Três mensagens de tamanho tratam de texto que veio de argumento: `logRow` para `--what` (`roadmap.mjs:389`) e para a evidência (`roadmap.mjs:396`), e `checkCell` (`roadmap.mjs:656`). Todas passam à forma `<label> accepts up to <N> characters; it has <M>`. `logRow` ganha o campo opcional `added` (caracteres que a CLI acrescenta ao argumento, 0 por padrão) e o rótulo opcional `label` (padrão `--what`): `N = cellChars - added`, `M = what.length - added`. O caso que hoje conta o prefixo é `block-close`, que monta `${blq} resolvido: ${opts.how}` (`roadmap.mjs:1262`): passa `label: '--how'` e `added` igual ao tamanho do prefixo. Na evidência, a mensagem diz que o limite vale para as referências já entre crases e separadas por vírgula (`wrapTick`, `roadmap.mjs:372`). `fitEvidence` (`roadmap.mjs:853`) não muda (Fora). Os testes que hoje só conferem o código `cell-too-long` (`roadmap.test.mjs:513`, `:1156`, `:1275`, `:2671`, `:2757`, `:2902`) seguem passando. Teste novo `E149 max: a size refusal states the argument maximum`: `log` com `--what` de 301 recusa com mensagem que contém `accepts up to 300` e `it has 301`; `block-close` com `--how` longo recusa com `--how accepts up to <300 menos o prefixo>`.

**AC5 (unknown-id diz como citar id de outro roadmap).** O código `unknown-id` nasce no checker (`check-roadmap.mjs:760`, com `ID_RE` de `check-roadmap.mjs:23` exigindo o hífen) e chega ao usuário pelo TR em `commitWrites`, que junta os erros novos numa recusa `checker-errors` e já acrescenta uma dica para `released-no-package` (`roadmap.mjs:329-332`). A dica nova entra no mesmo lugar: se algum erro novo tem código `unknown-id`, a mensagem ganha `; an id of another roadmap is cited without the hyphen and with its folder, as in "DEC 152 of roadmap-<folder>"`, a forma que `docs/plans/roadmap-pos-2-15-2/decisions.md` já usa (DEC-003, DEC-007). Teste novo `E149 unknown-id: an unknown id refusal says how to cite another roadmap`: `log --deliverable - --what 'see DEC-999' --evidence a.md` numa pasta de `makeFolder` recusa com `checker-errors`, a mensagem contém `unknown-id` e a dica, e nada é gravado; com `--what 'see DEC 999 of roadmap-x'` a chamada passa.

**Textos padrão por fitWhat (REQ-032, parte de AC3 e AC4).** Os `--what` padrão montados pela CLI em `integrate` (`roadmap.mjs:1135-1137`), `ratify` (`roadmap.mjs:1530-1531`), `supersede` (`roadmap.mjs:1645`) e `release` (`roadmap.mjs:1727-1728`) passam por `fitWhat`, como `drop-pending` já faz (`roadmap.mjs:1601`); um `--what` informado pelo usuário continua medido sem corte. Coberto pelo teste de AC3 e pela suíte existente desses comandos.

**AC6 (nenhum consumidor quebrou).** A saída `--json`, os códigos e os exits ficam iguais, e o workflow só lê JSON (AC2). O critério roda `node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs` sem mudança nesse arquivo nem em `roadmap-release.js`.

## Deixado para o plano

- Ordem dos passos (sugestão: AC1 e AC2 primeiro, que são locais a `run` e `formatText`; depois AC4, de que AC3 e AC5 dependem pela mensagem).
- Texto exato das mensagens em inglês, dentro das formas acima.
- Onde cada teste novo entra em `roadmap.test.mjs` e qual fixture usa (`makeFolder` para todos os novos).
- Rodar só `roadmap.test.mjs` e `flow.test.mjs` durante o desenvolvimento; a suíte inteira é o portão G1.

```json data
{
  "schema": "spec/1",
  "id": "E149",
  "title": "A CLI do rastreador diz o motivo da recusa e não grava no ensaio",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dado um log com --dry-run, quando roda, então sai 2 sem gravar (teste nomeado E149 dry-run). {verify: test; evidence: grep -c 'E149 dry-run' plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs && node --test --test-name-pattern 'E149 dry-run' plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dada uma recusa com a saída filtrada, quando se lê o resumo ou o stderr, então o código da recusa aparece (teste nomeado E149 stderr). {verify: test; evidence: grep -c 'E149 stderr' plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs && node --test --test-name-pattern 'E149 stderr' plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs}"
    },
    {
      "id": "AC3",
      "text": "Dado um block-open cujo texto cabe na célula do bloqueio, quando roda, então é aceito (teste nomeado E149 block-open). {verify: test; evidence: grep -c 'E149 block-open' plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs && node --test --test-name-pattern 'E149 block-open' plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs}"
    },
    {
      "id": "AC4",
      "text": "Dado um argumento longo demais, quando a CLI recusa, então a mensagem informa o máximo do argumento (teste nomeado E149 max). {verify: test; evidence: grep -c 'E149 max' plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs && node --test --test-name-pattern 'E149 max' plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs}"
    },
    {
      "id": "AC5",
      "text": "Dado um id de outro roadmap no texto, quando a CLI recusa por id desconhecido, então a mensagem diz como citá-lo (teste nomeado E149 unknown-id). {verify: test; evidence: grep -c 'E149 unknown-id' plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs && node --test --test-name-pattern 'E149 unknown-id' plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs}"
    },
    {
      "id": "AC6",
      "text": "Dado o workflow que lê a saída da CLI, quando os testes de fluxo rodam, então nenhum consumidor quebrou. {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "As linhas ERROR vão para o stderr também com --json?",
      "decision": "Não: só no modo texto e só com exit diferente de 0; com --json o stdout e o stderr ficam como hoje, e o stdout do modo texto mantém as linhas ERROR.",
      "basis": "A fonte (seção E149) diz que o --json não muda, e o workflow só lê JSON (roadmap-release.js:917); o filtro que esconde o motivo (tail -1, 2>/dev/null) é o do modo texto.",
      "alternative": "Escrever as linhas ERROR no stderr em todos os modos, inclusive com --json.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Onde e como recusar --dry-run fora de close-from-state?",
      "decision": "Em run, logo depois de validar o nome do comando e antes de carregar o roadmap, com usage (exit 2) para qualquer comando que não seja close-from-state.",
      "basis": "REQ-015 pede recusa sem gravar; recusar antes de loadRoadmap garante que nada é lido nem gravado, e a fonte deixa fora a tabela de opções por comando.",
      "alternative": "Recusar dentro de cada comando de escrita, deixando os comandos de leitura aceitarem a flag.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "A dica do unknown-id entra no checker ou no TR?",
      "decision": "No TR, em commitWrites, ao lado da dica de released-no-package, sem tocar check-roadmap.mjs.",
      "basis": "Mudar o checker obriga a nova versão na primeira linha, a cópia vendida nas pastas de roadmap e o refresh-checker; o TR já tem o ponto onde as recusas do checker viram mensagem (roadmap.mjs:329-332).",
      "alternative": "Acrescentar a dica na mensagem do checker (check-roadmap.mjs:760).",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Quais mensagens de tamanho passam a dizer o máximo do argumento?",
      "decision": "As de logRow (--what e evidência) e de checkCell, com o desconto do texto acrescentado pela CLI quando o chamador o informa (block-close); a de fitEvidence, que mede uma célula calculada, fica como está.",
      "basis": "REQ-016 trata de argumento; fitEvidence não mede argumento e tem o texto fixado em roadmap.test.mjs:2139 e :2370.",
      "alternative": "Mudar também a mensagem de fitEvidence e reescrever os dois testes que a fixam.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "block-open passa a medir o --what por conta própria?",
      "decision": "Sim: checkCell('--what') antes de montar as edições, para que um texto acima da célula seja cell-too-long com o máximo do argumento.",
      "basis": "Com fitWhat na cópia do log, só o cell-limit do checker (check-roadmap.mjs:813) pegaria um --what longo, com mensagem de célula e código checker-errors.",
      "alternative": "Deixar a recusa de --what longo para o checker.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "block-close também ganha fitWhat na cópia do log?",
      "decision": "Não: block-close só ganha a mensagem com o máximo de --how; fitWhat entra apenas onde a fonte manda (block-open e os textos padrão de integrate, ratify, supersede e release).",
      "basis": "A seção E149 da fonte lista os comandos que recebem fitWhat e não inclui block-close; a mensagem com o máximo já resolve a rodada perdida.",
      "alternative": "Aplicar fitWhat também à cópia do log de block-close.",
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
      "input": "close-from-state com --dry-run.",
      "expected": "Continua aceito e sem gravar, como no teste de roadmap.test.mjs:1974."
    },
    {
      "id": "C2",
      "input": "Recusa com dois erros de códigos diferentes no modo texto.",
      "expected": "O resumo lista os dois códigos entre colchetes, sem repetição, e o stderr recebe as duas linhas ERROR."
    },
    {
      "id": "C3",
      "input": "Chamada sem erro no modo texto.",
      "expected": "A linha de resumo fica byte a byte igual à de hoje e nada vai para o stderr."
    },
    {
      "id": "C4",
      "input": "block-open com --what de cellChars + 1 caracteres.",
      "expected": "cell-too-long com o máximo do argumento, exit 1, nada gravado."
    },
    {
      "id": "C5",
      "input": "--what informado pelo usuário em integrate, ratify, supersede ou release acima do limite.",
      "expected": "Recusado com cell-too-long, sem corte; só o texto padrão da CLI passa por fitWhat."
    }
  ],
  "removedTests": []
}
```
