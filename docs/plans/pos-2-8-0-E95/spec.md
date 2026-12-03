# Spec E95 -- CLI do tracker para medições, releases, pending e now

## Intenção

Cinco eventos do tracker ainda exigem edição do `state.md`, do `decisions.md` ou do `measurements.md` à mão (SRC-03, #38 item 2; REQ-055, REQ-093, REQ-098, REQ-099, REQ-100; DEC-017). O card dá ao `roadmap.mjs` os comandos `drop-pending`, `supersede`, `measurement`, `release` e `now`, com a mesma transação dos comandos existentes (checker antes e depois em memória, releitura byte a byte, arquivo temporário e rename), e faz as receitas citarem os comandos em vez de descrever a edição. O `drop-pending` é a primeira peça: a lista de pendências deste roadmap está com 18 itens, perto do limite de 20 (`limits.pendingItems`; DEC-050).

## Escopo

Dentro:

- `plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.mjs`: cinco comandos novos, opções novas, linhas novas no HELP e no `COMMAND_NAMES`.
- `plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs`: testes novos dos cinco comandos.
- Receitas do tracker: `references/events.md`, `references/events/01-decision.md`, `references/events/06-measurement.md`, `references/events/12-package-published.md`.

Fora:

- `skills/roadmap-release/workflow/roadmap-release.js` e toda lib embutida no `coordinator.js` (DEC-050). O `recordCommands` com texto igual a nome de opção continua como pendência (state.md, item do E93, achado 4).
- `check-roadmap.mjs`: não muda (ver R10); a primeira linha dele não sobe em branch de feature (`.claude/rules/roadmap-checker.md`, DEC-042).
- `lib/roadmap-format.mjs` e `lib/roadmap-edit.mjs`: só são usados, não mudam (G5 continua verde sem reembutir nada).
- `formats.md` e `SKILL.md` do tracker: zero bytes a mais (entram em toda carga de evento; ver orçamento).
- Porte ao agy: nenhum (DEC-004). O `roadmap.mjs` não tem par `.py`, então não há lacuna a registrar no README do plugin (REQ-101).

O que não fazer:

- Não mudar a saída de nenhum comando existente: só acrescentar comandos e opções. `status`, `brief` e os demais continuam com as mesmas chaves e textos.
- Não reescrever linhas antigas de `decisions.md` fora de Status e Revisit when; `log.md` só recebe linhas novas.
- Não criar `measurements.md` nem o bloco `releases` pelo CLI (R4, R6).
- Não renomear nem apagar o teste `processo: --help lista os 19 comandos` (`roadmap.test.mjs:436`); ele segue passando com 24 comandos.

## Design

Base comum. Os comandos entram no objeto `COMMANDS` (`roadmap.mjs:831`), depois de `reject` (`roadmap.mjs:1387`), e os nomes são acrescentados ao fim de `COMMAND_NAMES` (`roadmap.mjs:32-36`), na ordem `drop-pending`, `supersede`, `measurement`, `release`, `now`. As opções novas entram em `VALUE_OPTIONS` (`roadmap.mjs:39-43`): `match` (repetível), `by`, `kind`, `detail`, `recorded`, `billed`, `status`, `package`, `package-state`, `environment`, `item` (repetível). O HELP (`roadmap.mjs:46-75`) ganha uma linha por comando em "Write commands", sem mexer nas linhas existentes. Toda escrita passa por `commitEdits`/`commitWrites` (`roadmap.mjs:282-343`), que já recusa com `checker-errors` qualquer erro novo do checker; toda linha de log usa `logRow` (`roadmap.mjs:347`), que já confere `cellChars`, frases proibidas e evidência. `WRITE_ORDER` (`roadmap.mjs:247`) passa a `['decisions', 'state', 'measurements', 'log', 'checkerCopy']` para que a linha de medição seja gravada antes da linha de log que a anuncia (R9); nenhum comando existente escreve `measurements`, então a ordem deles não muda. `roleFile` (`roadmap.mjs:249`) já resolve o papel `measurements` por `ctx.roadmap.paths` (`check-roadmap.mjs:565-571`).

AC1, drop-pending. `drop-pending "<folder>" --match <texto> [--match <texto>]... [--deliverable <E<n>|->] [--evidence <ref>]... [--what <texto>] [--date]`. Cada `--match` é comparado, depois de `collapse` (`roadmap.mjs:537`), com o texto de cada item do bloco `pending` sem o marcador de lista, lido por `listItems(ctx, 'pending')` (`roadmap.mjs:473`), o mesmo recorte que `add-pending` usa para achar duplicata (`roadmap.mjs:1289-1291`). Cada `--match` precisa casar como substring com exatamente um item: nenhum é recusa `not-found` (exit 1), mais de um é `ambiguous` (exit 1, com os primeiros 80 caracteres de cada candidato), e dois `--match` no mesmo item é `usage` (exit 2); qualquer recusa não escreve nada. Os itens saem com `{ op: 'remove', line: it.start, end: it.end }`, como em `dropPendingFor` (`roadmap.mjs:591`), e uma linha de log é escrita na mesma transação: `--deliverable` padrão `-`, `--evidence` padrão o nome do arquivo de estado (`ctx.roadmap.paths.state`, como `ratify` usa `paths.decisions` em `roadmap.mjs:1380`), e `--what` padrão `pendência retirada: <texto>` (pt) ou `pending item dropped: <text>` (en), com vários itens `<N> pendências retiradas: <texto1>; <texto2>`, cortado com `…` para caber em `cellChars` (R1, R2). `ctx.result = { dropped: [<texto de cada item>] }`. Teste: pasta copiada de `fixtures/valid/` por `makeFolder` (`roadmap.test.mjs:153`), com um item de pending, roda o comando e confere que o item sumiu de `state.md` e que `log.md` ganhou uma linha que o cita; mais recusa `not-found`, recusa `ambiguous` sem escrita e dois itens numa chamada com uma linha de log.

AC2, supersede. `supersede "<folder>" <DEC-antiga> --by <DEC-nova> [--what <texto>] [--date]`. Lê as linhas com `decisionRows` (`roadmap.mjs:560`). Recusas, todas exit 1 sem escrita: `not-found` (alguma das duas não existe), `usage` (as duas iguais, exit 2), `order` (a nova não tem número maior que a antiga), `superseding-not-in-force` (Status da nova diferente de `vocab.decisionInForce`), `not-in-force` (Status da antiga diferente de `vocab.decisionInForce`; a mensagem aponta `reject` quando a antiga é de Origin `executor` pendente, caminho que `reject` já cobre em `roadmap.mjs:1387-1418`), `already-superseded` (antiga já substituída por outra DEC). Se a antiga já diz `<vocab.decisionSupersededBy> <DEC-nova>`, é no-op com exit 0. No caminho normal só a célula Status (`cells[8]`) da antiga muda para `<vocab.decisionSupersededBy> <DEC-nova>`, exatamente como `reject` faz em `roadmap.mjs:1406-1407`; a linha nova não é tocada. Na mesma transação: uma linha de log com o Deliverable da antiga (`logDeliverable`, `roadmap.mjs:608`), evidência `paths.decisions` e `--what` padrão `<DEC-antiga> substituída por <DEC-nova>` (pt) ou `<old> superseded by <new>` (en); e `dropPendingFor(ctx, [<DEC-antiga>])` (`roadmap.mjs:583`), que tira os itens de pending que citam só a antiga, como `reject` faz (R3). O checker já confere o vínculo (`superseded-link`) e o `prune` (`roadmap.mjs:1153-1161`) passa a poder tirar os itens de `donot` que citavam a antiga. Teste: decisão nova em vigor acrescentada ao fixture, `supersede DEC-001 --by DEC-002`, a linha de DEC-001 termina em `substituída por DEC-002`/`superseded by DEC-002` conforme o vocabulário do fixture, as demais células de DEC-001 ficam iguais byte a byte e o log ganha uma linha; mais as recusas `not-in-force` e `order` e o no-op.

AC3, measurement. `measurement "<folder>" --deliverable <E<n>|-> --kind <texto> --detail <texto> --evidence <ref>... [--recorded <valor>] [--billed <valor>] [--status <texto>] [--what <texto>] [--date]`. `files.measurements` igual a `null` é recusa `measurements-disabled` (exit 1): habilitar o arquivo continua sendo a pergunta do passo 1 de `events/06-measurement.md` (R4). Arquivo configurado sem bloco `measurements` legível é `usage` (exit 2). A linha tem as 7 colunas de `formats.md:388` (`check-roadmap.mjs:730`, `lib/roadmap-format.mjs:300`): Date (`ctx.today`, que `--date` define), Deliverable (`deliverableArg`, `roadmap.mjs:554`), Kind e Detail (texto livre após `collapse`, não vazio, R5), Recorded e Billed (`-` quando não dados, nunca estimados), Status (`-` quando não dado); cada célula passa por `checkCell` (`roadmap.mjs:542`). A linha é acrescentada depois da última linha do bloco, por uma função `appendTableRow(ctx, role, name, text)` que generaliza `appendRowEdit` (`roadmap.mjs:465-470`) para qualquer papel; `appendRowEdit` fica como está e pode chamar a nova. Log na mesma transação: Deliverable igual ao da medição, evidência de `--evidence` (obrigatória; sem ela `logRow` recusa `evidence-missing`), `--what` padrão `medição <kind> registrada para <deliverable>` (pt) ou `<kind> recorded for <deliverable>` (en). `ctx.result = { row: [<7 células>] }`. Teste: `makeFolder` com `roadmap.config.json` alterado para `"measurements": "measurements.md"` e um `measurements.md` com o bloco vazio; o comando acrescenta a linha, `log.md` ganha a linha, e `checkRoadmap` na pasta resultante dá 0 erros; mais a recusa `measurements-disabled` no fixture sem alteração.

AC4, release. `release "<folder>" --package <id> --deliverable <E<a>[,E<b>...]> --sha <sha> [--package-state <texto>] [--environment <texto>] [--evidence <ref>]... [--what <texto>] [--date]`. Lê o bloco `releases` (6 colunas: `formats.md:303`; `check-roadmap.mjs:721-722`); bloco ausente é recusa `releases-missing` (exit 1), e criar o bloco com o backfill dos entregáveis já publicados continua no passo 2 de `events/12-package-published.md` (R6). `--sha` precisa casar `^[0-9a-fA-F]{4,64}$` (`usage` senão); com git disponível, `git.commitExists` falso é recusa `sha-unknown`, e o checker repete a conferência pelo `sha-missing` de `check-roadmap.mjs:1132`. Cada `E<n>` de `--deliverable` precisa estar no painel (`readPanel`, `roadmap.mjs:192`; recusa `deliverable-unknown`, como `status` em `roadmap.mjs:841`). A linha: Package (`--package`), Deliverables (os ids separados por espaço, como a linha existente deste roadmap em `state.md:77`), State (`--package-state`, padrão `-`), Stamped SHA (o sha entre crases), Date (`ctx.today`), Environment (`--environment`, padrão `-`); células por `checkCell`. Package já presente com a mesma linha é no-op (exit 0); com linha diferente é recusa `package-exists`. O comando não muda o painel: o `set-status` por entregável continua no passo 3 da receita, e um entregável que já está publicado no painel e não aparece em nenhum pacote continua barrado pelo `released-no-package` do checker (`check-roadmap.mjs:842-853`). Log na mesma transação: Deliverable com os ids separados por vírgula, evidência `--evidence` ou, sem ela, o sha, `--what` padrão `pacote <id> publicado em <environment>` (pt) ou `package <id> published to <environment>` (en). Teste: `makeFolder({ git: true })` com bloco `releases` acrescentado por `mutate`, `release --package p1 --deliverable E1 --sha <shas.main>`, a linha aparece no bloco, `log.md` ganha a linha e `checkRoadmap` dá 0 erros; mais `releases-missing`, `package-exists` e o no-op.

AC5, now. `now "<folder>" --item <texto> [--item <texto>]...`. Substitui a lista inteira do bloco `now` (`listItems(ctx, 'now')`, `roadmap.mjs:473`) pelos itens dados, numerados `1.`, `2.`, ..., na ordem dos `--item` (R7). Recusas sem escrita: nenhum `--item` é `usage` (exit 2); item vazio depois de `collapse` é `usage`; mais itens que `limits.nowItems` é `now-limit` (exit 1, o mesmo código e limite do checker em `check-roadmap.mjs:811`); item acima de `cellChars` é `cell-too-long` por `checkCell`. Bloco `now` ausente é `usage`. As edições são a remoção do intervalo de cada item antigo e a inserção dos novos logo depois da linha de abertura do bloco (`bl.open`, como `add-pending` faz em `roadmap.mjs:1297`), com os operadores que `lib/roadmap-edit.mjs` já aceita; o plano escolhe entre uma edição por item e um texto de várias linhas conforme `applyEdits` trate cada caso, sem mudar a lib. Lista igual à atual é no-op (`commitWrites` já pula texto igual, `roadmap.mjs:291`). O `now` não escreve log (o `state.md` é retrato, `events.md:33`); `ctx.result = { now: [<novos>], previous: [<antigos>] }` deixa o chamador registrar no log os itens concluídos, como a receita já pede. Teste: `makeFolder`, `now --item A --item B`, o bloco passa a ter exatamente `1. A` e `2. B`, o resto de `state.md` fica igual byte a byte, e `checkRoadmap` dá 0 erros; mais `now-limit` com `limits.nowItems + 1` itens.

Receitas e orçamento de prosa. A carga de cada evento soma `SKILL.md`, `references/events.md`, a receita e as seções de `formats.md` citadas (`scripts/prose-budget.test.mjs:161-177`), com teto `TARGET_LF` de 29.096 bytes LF (`prose-budget.test.mjs:126`). Medido na base do worktree: o evento 1 (Decision) carrega 26.654 (folga 2.442), o 12 (Package published) 21.926 (folga 7.170) e o 6 (Measurement) 17.925 (folga 11.171); `SKILL.md` e `events.md` entram em todas as cargas, então a menor folga, a do evento 1, governa o que eles crescem (R11). Crescimento máximo por arquivo, em bytes LF: `SKILL.md` 0; `formats.md` 0; `references/events.md` até 250 (linha 33: o `pending-limit` retira itens com `roadmap.mjs drop-pending`; linha 35: `now` trocado com `roadmap.mjs now` em vez de "by hand"); `events/01-decision.md` até 200 (passo 2: o "(an edit ...; no CLI command swaps it)" vira o comando `supersede ... --by DEC-NNN`, e o passo 4 passa a dizer que `supersede` já escreve o log); `events/06-measurement.md` até 500 (passos 2 e 3 viram uma chamada de `measurement`, com as colunas resumidas pelas opções); `events/12-package-published.md` até 400 (passo 2: "no command writes it; edit the block" vira o comando `release` para a linha, mantendo a criação do bloco e o backfill à mão; passo 5: `release` já escreve o log). Pior caso do evento 1: 26.654 + 250 + 200 = 27.104, abaixo de 29.096. As receitas citam o comando e as opções sem repetir o HELP (risco do card).

Gates. Por card: G10 (`node tools/gate/linux-run.mjs`, DEC-037, DEC-038), G2 (`lint-plugin.mjs plugins/productivity-tools`) e G5 (`embed.mjs --check`, que segue verde porque nenhuma lib muda). O G1 inteiro no Windows fica para o fim da fase D (DEC-037).

## Deixado para o plano

- Divisão em tarefas na ordem do card: drop-pending primeiro, depois supersede, depois measurement, release e now, cada um com teste antes do código; receitas por último, medindo a carga com `prose-budget.test.mjs`.
- Forma exata das edições do `now` em `applyEdits` (uma por item ou texto de várias linhas).
- Se a tabela de comandos de escrita em `roadmap.test.mjs:1550-1575` ganha linhas para os cinco comandos ou se os testes ficam só nos blocos novos.
- Texto final das receitas dentro dos tetos acima.
- Retirar itens da pending deste roadmap com o próprio `drop-pending` depois do merge é tarefa do tracker, não deste card.

```json data
{
  "schema": "spec/1",
  "id": "E95",
  "title": "CLI do tracker para medições, releases, pending e now",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dado um roadmap com pending, quando drop-pending roda com o item, então o item sai e o log registra {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dada uma DEC substituída, quando supersede roda, então a DEC antiga fica substituída pela nova {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs}"
    },
    {
      "id": "AC3",
      "text": "Dado o comando measurement numa pasta válida, quando roda, então acrescenta a linha de medição e o checker segue com 0 erros {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs}"
    },
    {
      "id": "AC4",
      "text": "Dado o comando release numa pasta válida, quando roda, então registra a versão publicada e o checker segue com 0 erros {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs}"
    },
    {
      "id": "AC5",
      "text": "Dado o comando now numa pasta válida, quando roda, então troca a lista now de state.md e o checker segue com 0 erros {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Como o drop-pending identifica o item a retirar?",
      "decision": "Por --match repetível: substring do texto do item (sem marcador, após collapse) que precisa casar com exatamente um item; nenhum é not-found, mais de um é ambiguous, ambos sem escrita.",
      "basis": "Os itens são longos e a lista muda entre leituras; o texto é estável, e a regra de um só item impede retirar o item errado. add-pending já compara o texto sem marcador (roadmap.mjs:1289-1291).",
      "alternative": "Índice 1-based na lista ou texto completo exato do item.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Que linha de log o drop-pending escreve e com que evidência?",
      "decision": "Uma linha por chamada; --deliverable padrão '-', --evidence padrão o nome do arquivo de estado, --what padrão 'pendência retirada: <texto>' cortado para caber em cellChars.",
      "basis": "events.md:33 pede registrar no log o item retirado; a regra de evidência aceita o arquivo que guarda a mudança; ratify já usa o arquivo como evidência padrão (roadmap.mjs:1380).",
      "alternative": "Exigir --evidence e --what em toda chamada.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Que estados o supersede aceita e o que mais ele muda?",
      "decision": "Antiga e nova precisam estar em vigor e a nova ter número maior; só o Status da antiga muda; a mesma transação escreve uma linha de log e tira as pendências que citam só a antiga (dropPendingFor), como reject faz.",
      "basis": "formats.md:315 só permite mudar Status e Revisit when de linha antiga; executor pendente já tem reject (roadmap.mjs:1387); reject já tira as pendências da DEC substituída (roadmap.mjs:1409).",
      "alternative": "Aceitar qualquer Status nas duas e não mexer na pending.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "O measurement cria measurements.md quando files.measurements é null?",
      "decision": "Não: recusa measurements-disabled (exit 1); habilitar o arquivo segue como pergunta do passo 1 de events/06-measurement.md.",
      "basis": "A receita proíbe criar o arquivo em silêncio e o no-questions de events.md:40 manda só registrar no log; criar o arquivo muda a config e o README, fora do comando.",
      "alternative": "Criar o arquivo, a entrada na config e a linha do README no próprio comando.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "O Kind da medição é conferido contra run, cost e milestone?",
      "decision": "Não: texto livre não vazio, com limite de célula.",
      "basis": "O checker não confere o Kind (check-roadmap.mjs:730, 953) e roadmaps em pt-BR podem usar outras palavras; conferir só aqui recusaria linhas que o formato aceita.",
      "alternative": "Recusar Kind fora de run, cost e milestone.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "O release cria o bloco releases ausente e muda o painel?",
      "decision": "Não às duas: bloco ausente é recusa releases-missing (criação e backfill seguem à mão no passo 2 da receita) e o set-status por entregável segue separado no passo 3.",
      "basis": "Criar o bloco exige o backfill de todos os entregáveis já publicados, com SHA e data de cada um, sob pena de released-no-package; set-status já tem suas regras de segmento e recusa.",
      "alternative": "Criar o bloco com cabeçalho no idioma da pasta e chamar a lógica do set-status para cada entregável.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R7",
      "question": "O now troca a lista inteira ou acrescenta e tira um item por vez, e escreve log?",
      "decision": "Troca a lista inteira pelos --item dados, numerados, recusa acima de limits.nowItems e não escreve log; o resultado devolve a lista anterior.",
      "basis": "state.md é retrato reescrito (events.md:33) e o now é curto (até 5); trocar a lista inteira é determinístico e o chamador registra os itens concluídos com log, como a receita já faz.",
      "alternative": "Subcomandos de acrescentar e retirar um item, com linha de log em cada um.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R8",
      "question": "Que nome tem a opção da coluna State do release?",
      "decision": "--package-state, sem reusar --state.",
      "basis": "--state já é o caminho do progress.json em close-from-state (roadmap.mjs:71); um nome com dois sentidos confundiria quem lê o HELP.",
      "alternative": "Reusar --state com sentido por comando.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R9",
      "question": "Em que posição o papel measurements entra na ordem de gravação?",
      "decision": "WRITE_ORDER passa a decisions, state, measurements, log, checkerCopy.",
      "basis": "A linha de log que anuncia a medição deve ser gravada depois dela; nenhum comando existente grava measurements, então a ordem deles não muda.",
      "alternative": "Deixar WRITE_ORDER como está; measurements seria gravado depois de checkerCopy.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R10",
      "question": "O check-roadmap.mjs precisa mudar?",
      "decision": "Não: os comandos só gravam o que o checker já confere (now-limit, releases, sha-missing, colunas de measurements, superseded-link); sem mudança, a primeira linha também não sobe.",
      "basis": "check-roadmap.mjs:721-730, 811, 842-853 e 1132 já cobrem as linhas novas; .claude/rules/roadmap-checker.md proíbe subir a versão em branch de feature.",
      "alternative": "Acrescentar regras novas ao checker para Kind de medição e ordem de releases.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R11",
      "question": "Quanto cada receita pode crescer dentro do TARGET_LF?",
      "decision": "SKILL.md 0, formats.md 0, events.md até 250, 01-decision.md até 200, 06-measurement.md até 500, 12-package-published.md até 400 bytes LF; pior caso do evento 1 em 27.104 de 29.096.",
      "basis": "SKILL.md e events.md entram em todas as cargas e a menor folga medida é a do evento 1 (2.442); as demais receitas têm folga acima de 7.000.",
      "alternative": "Documentar os comandos em SKILL.md, o que gasta a folga de todas as cargas.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R12",
      "question": "O teste que lista os 19 comandos é reescrito?",
      "decision": "Não: fica como está e um teste novo confere os cinco nomes novos no --help; nenhum teste é apagado.",
      "basis": "O teste atual confere inclusão de cada nome e segue passando com 24 comandos; reescrever o nome dele seria apagar um teste sem ganho.",
      "alternative": "Renomear o teste para 24 comandos e ampliar a lista.",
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
      "input": "drop-pending com --match que casa com dois itens.",
      "expected": "Recusa ambiguous (exit 1), nada é gravado."
    },
    {
      "id": "C2",
      "input": "supersede de uma DEC de Origin executor ainda pendente.",
      "expected": "Recusa not-in-force (exit 1) apontando reject; nada é gravado."
    },
    {
      "id": "C3",
      "input": "measurement numa pasta com files.measurements null.",
      "expected": "Recusa measurements-disabled (exit 1); nenhum arquivo criado."
    },
    {
      "id": "C4",
      "input": "release numa pasta sem bloco releases.",
      "expected": "Recusa releases-missing (exit 1); state.md e log.md intactos."
    },
    {
      "id": "C5",
      "input": "now com mais itens que limits.nowItems.",
      "expected": "Recusa now-limit (exit 1), nada é gravado."
    }
  ]
}
```
