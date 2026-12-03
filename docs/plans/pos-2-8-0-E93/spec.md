# Spec E93 -- Tracker aceita o que o workflow manda e diz quando resumiu

## Intenção

Três paradas evitáveis do registro do roadmap-release nascem no CLI do tracker (`plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.mjs`): uma pendência vazia aborta o lote com `--text is empty` e o `verify-run.mjs group` para no primeiro erro, levando junto os comandos seguintes do mesmo registro (REQ-038); um `--discarded` cujo valor começa com `--` é recusado como "option needs a value" (REQ-042); e `close-from-state` não diz se trocou SHAs pelo marcador `+K SHAs in <estado>`, o que obriga o agente a deduzir isso lendo a célula (REQ-052, C5 da triagem). A quarta peça do card fecha o achado 8 da revisão do E81: `block-close` recusa com `blocker-cited` porque o `block-open` deixou `bloqueado por BLQ-n; ` na nota inflight. Tudo se resolve no `roadmap.mjs` e na receita do tracker, sem tocar o `roadmap-release.js` (folga de 327 LF até a trava de 286.500, DEC-049), o `coordinator.js` nem a lib embutida (DEC-042).

## Escopo

Dentro:

- `roadmap.mjs`: `parseArgs` aceita `--opção=valor` num token só e aceita valor separado que começa com `--` quando ele não nomeia uma opção ou flag conhecida; `add-pending` com texto vazio vira no-op com aviso e saída 0; `close-from-state` acrescenta `summarized` ao `result`; `block-close` tira o prefixo do próprio BLQ das notas inflight.
- `roadmap.test.mjs`: testes dos três critérios e da quarta peça.
- `references/events/14-plan-coordinator.md`: o passo 2 manda ler `summarized` em vez de deduzir pela célula.
- A linha `Flags:` do `HELP` do `roadmap.mjs` ganha a forma `--name=value`.

Fora:

- `roadmap-release.js` (o `recordCommands` em `roadmap-release.js:1011` continua mandando `--discarded` e `--text` em dois tokens; o CLI passa a aceitar os dois casos), `roadmap-release-agy.py`, `coordinator.js` e `lib/`.
- `check-roadmap.mjs`: não muda, então a primeira linha (`// check-roadmap 2.8.0 format 1`) fica; mesmo se mudasse, a subida é só na publicação (DEC-042 de `.claude/rules/roadmap-checker.md`).
- Versão do plugin (`plugin.json` e `README.md` da raiz): só na publicação.
- As outras chamadas de `fitEvidence` (a de `integrate`, `roadmap.mjs:965`) não ganham campo novo.
- As receitas `01-decision.md` e `18-executor-decision.md` (o E94 e o E95 cuidam da documentação).

O que não fazer:

- Não mudar a saída de nenhum caso que hoje funciona: só acrescentar campo (risco do card). Um `add-pending` com texto preenchido, um `close-from-state` e um `block-close` sem prefixo na nota produzem o mesmo JSON e os mesmos arquivos de antes, mais o campo novo onde dito.
- Não portar nada ao agy nem rodar o CLI agy (DEC-004).
- Não ler fontes fora do git nem usar nada pago.

## Design

**AC1 (pendência vazia filtrada sem travar o inflight-add).** Em `add-pending` (`roadmap.mjs:1237`), quando `collapse(opts.text)` dá vazio (`roadmap.mjs:1244-1245`), o comando deixa de lançar `usage('--text is empty')`: grava `ctx.warnings.push({ code: 'pending-empty', message: 'empty pending text; nothing written' })`, faz `ctx.result = { item: null, skipped: 'empty-text' }` e termina com `commitWrites(ctx, new Map())`, como o caminho idempotente de `roadmap.mjs:1252-1254`. `--text` ausente continua `usage` (`roadmap.mjs:1241`) e o dono vazio continua `owner-missing` (`roadmap.mjs:1243`), porque `--owner` vazio nunca vem do workflow (`roadmap-release.js:1057` sempre passa `P.owner`). A saída 0 com `errors` vazio passa no `recordVerdict` (`roadmap-release.js:1096-1100` olha exit, `summary.exitCode` e `errors`, não `warnings`), então o `verify-run.mjs group` segue para os comandos seguintes do lote (`roadmap-release.js:2214`, `:2244`). Teste em `roadmap.test.mjs`, junto do bloco `AC4: add-pending e inflight-add` (`roadmap.test.mjs:1148`): `add-pending --owner owner --text '   '` sai 0, `summary.warnings` 1, `result.skipped` `empty-text`, `state.md` igual byte a byte; em seguida, na mesma pasta, `inflight-add feat/E1 --note x` grava a linha, o que reproduz o lote do registro.

**AC2 (`--discarded` com valor que começa com `--`).** Em `parseArgs` (`roadmap.mjs:79-104`): (a) um token `--nome=valor` cujo `nome` está em `VALUE_OPTIONS` (`roadmap.mjs:39-43`) leva `valor` inteiro (pode estar vazio ou começar com `--`), com as mesmas regras de repetição de `roadmap.mjs:93-95`; `--flag=...` de um nome em `FLAGS` (`roadmap.mjs:44`) é `usage` (`flag --<nome> takes no value`), e `--desconhecido=...` continua `unknown option`; (b) no valor separado, a recusa de `roadmap.mjs:91` passa a valer só quando o próximo token é `undefined` ou nomeia uma opção ou flag conhecida (`--json`, `--evidence`, ou `--evidence=...`); `--discarded '--no-spec em vez de nota'` passa a ser aceito. O caso (b) é o que conserta o caminho real: o workflow monta `'--discarded ' + shq(...)` em `roadmap-release.js:1053` e o par agy reusa o mesmo `recordCommands` (`roadmap-release-agy.py:320-323`), então nenhum dos dois precisa mudar. O caso (a) é a forma de um token que o REQ-042 nomeia, para quem chama o CLI à mão. A linha `Flags:` do `HELP` (`roadmap.mjs:73`) ganha `options take the next argument or --name=value`. Testes em `roadmap.test.mjs`: `add-decision --deliverable E1 --decision 'Usar X' --scope local --discarded '--no-spec sozinho'` e a mesma chamada com `--discarded=--no-spec sozinho` saem 0 e a linha da DEC em `decisions.md` traz `--no-spec sozinho` na coluna descartada (`roadmap.mjs:1202`, `:1217`); `--discarded --json` e `--discarded` no fim continuam `option --discarded needs a value` (exit 2); `--json=1` é `usage`; `--discarded=--x` junto de `--discarded '--x'` é `option --discarded given more than once`.

**AC3 (`close-from-state` diz se resumiu).** Em `closeFromState` (`roadmap.mjs:731-805`), o `ctx.result` de `roadmap.mjs:768` ganha `summarized: false`. No ramo fechado, depois de `roadmap.mjs:786` e `:790`, `summarized` vira `true` quando a evidência gravada no painel (`cells[2]`) ou no log (`evidence[0]`) tem um item `+K SHAs in|em <wrapTick(stateRef)>`, o mesmo marcador que `fitEvidence` monta em `roadmap.mjs:699`; a regex reaproveita a de `roadmap.mjs:690` presa ao próprio arquivo de estado, então um marcador de outro estado na célula não conta. `fitEvidence` não muda de assinatura e `integrate` (`roadmap.mjs:965`) não muda. Com `--dry-run` e no ramo não fechado o campo fica `false`, porque nada foi gravado. Os campos `decision`, `deliverable`, `piece`, `word` e `reasons` ficam iguais. A receita `references/events/14-plan-coordinator.md` passo 2 troca a condição "When it would pass `limits.cellChars` ... then report" por "when `summarized` is `true`, report ...", mantendo o texto do aviso; o orçamento de prosa tem folga (maior carga 26.654 de 29.096 LF em `prose-budget.test.mjs`). Testes em `roadmap.test.mjs`, no bloco E61 (`roadmap.test.mjs:1699-1870`): o cenário de 20 commits de `E61 AC1` (`roadmap.test.mjs:1731`) passa a conferir `result.summarized === true`; o de `AC5` (`roadmap.test.mjs:1607`), que cabe sem marcador, confere `false`; `--dry-run` (`roadmap.test.mjs:1671`) confere `false`.

**Peça 4, sem critério no card (block-close tira o prefixo da nota inflight).** O `block-open` põe `bloqueado por BLQ-n; ` (ou `blocked by BLQ-n; `) na frente da nota de cada linha inflight viva que cita o afetado (`roadmap.mjs:1023-1032`), e o `block-close` recusa com `blocker-cited` porque o BLQ continua citado em `state.md` (`roadmap.mjs:1085-1095`), o que para o registro de retomada que o workflow monta (`roadmap-release.js:1027-1032`). Em `block-close` (`roadmap.mjs:1042`), antes da conferência de citação, cada linha inflight (`inflightRows(ctx).rows`) cuja nota começa com `bloqueado por <blq>; ` ou `blocked by <blq>; ` recebe a nota sem esse prefixo, num `replace` em `stateEdits`; só o prefixo exato do próprio BLQ sai, em qualquer posição de status da linha, e uma citação do BLQ no meio da nota continua recusada. A parte cortada no `cellChars` por `roadmap.mjs:1030` não volta. `ctx.result` fica `{ id, restored }` como em `roadmap.mjs:1100`. Teste em `roadmap.test.mjs`, ao lado do teste do AC4 do E81: `block-open --affects E1` sobre `feat/E1 | viva | E1 em execução pelo release`, depois `block-close BLQ-1 --how x` sai 0 e a nota volta a `E1 em execução pelo release`; com `BLQ-1` no meio de uma nota, `block-close` continua `blocker-cited`.

**Lacuna agy (REQ-101).** O tracker não tem par `.py`: o `roadmap-release-agy.py` chama o mesmo `roadmap.mjs` com os mesmos comandos de `recordCommands`, então a correção vale para os dois caminhos e não há lacuna nova para a seção Open gaps do `README.md` do plugin.

**Gates.** G10 (`node tools/gate/linux-run.mjs`, DEC-037), G2 (`lint-plugin.mjs plugins/productivity-tools`) e G5 (`embed.mjs --check`, que deve sair igual porque `lib/` não muda). `roadmap-release.js` fica em 286.173 LF e `coordinator.js` sem mudança; o plano confere os dois tamanhos com `size.test.mjs`, `discovery-slices.test.mjs` e `flow.test.mjs`, que estão no G10. Nenhum teste é removido.

## Deixado para o plano

- Ordem das tarefas (uma por critério mais a peça 4, cada uma com teste antes) e o texto exato da receita 14 dentro do orçamento.
- Conferir, antes de cada commit, `wc -c` LF do `roadmap-release.js` e do `coordinator.js` iguais aos da base.
- O nome exato dos testes novos em `roadmap.test.mjs`, seguindo o padrão `E93 ACn: ...`.

```json data
{
  "schema": "spec/1",
  "id": "E93",
  "title": "Tracker aceita o que o workflow manda e diz quando resumiu",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dado um lote com pendência vazia, quando o registro roda, então a pendência vazia é filtrada e o inflight-add do mesmo lote é gravado {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dado um --discarded cujo valor começa com --, quando passado ao CLI, então é aceito {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs}"
    },
    {
      "id": "AC3",
      "text": "Dado um close-from-state que trocou SHAs pelo marcador, quando o JSON sai, então diz que resumiu {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Corrigir o --discarded no roadmap.mjs ou no chamador do roadmap-release.js (questão em aberto do E93)?",
      "decision": "No roadmap.mjs: parseArgs aceita --opção=valor num token e aceita valor separado que começa com -- quando ele não nomeia opção ou flag conhecida; o roadmap-release.js e o .py não mudam.",
      "basis": "O workflow manda '--discarded ' + shq(...) em roadmap-release.js:1053 e o .py reusa recordCommands; só o lado do CLI conserta os dois sem gastar a folga de 327 LF da DEC-049 nem mudar o teste flow.test.mjs:4442. O REQ-042 pede o token único para o CLI não recusar; o CLI passa a aceitar as duas formas.",
      "alternative": "Trocar '--discarded ' por '--discarded=' em roadmap-release.js:1053 (mesmo tamanho) e ajustar flow.test.mjs:4442, mais o parseArgs aceitar --nome=valor.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Filtrar a pendência vazia no roadmap.mjs ou no recordCommands do roadmap-release.js?",
      "decision": "No roadmap.mjs: add-pending com texto vazio depois do collapse sai 0 sem gravar, com aviso pending-empty e result { item: null, skipped: 'empty-text' }; --text ausente continua usage.",
      "basis": "O recordVerdict (roadmap-release.js:1096-1100) aceita saída 0 sem errors, então o lote segue; filtrar no .js custaria cerca de 30 LF da folga que também serve o E96 (DEC-049).",
      "alternative": "Filtrar (pending || []) por texto não vazio em roadmap-release.js:1055.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Como close-from-state diz que resumiu?",
      "decision": "Campo booleano summarized no result: true quando a evidência gravada no painel ou no log tem o marcador +K SHAs in|em do próprio arquivo de estado; false no dry-run e no ramo não fechado.",
      "basis": "Só acrescenta campo (risco do card) e não muda a assinatura de fitEvidence, que integrate também usa; a presença do marcador é o que obriga o estado a entrar no mesmo commit (receita 14).",
      "alternative": "fitEvidence devolver um objeto com o flag de troca feita nesta chamada, ou um campo com o texto do marcador.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Como block-close trata o prefixo bloqueado por BLQ-n na nota inflight (peça 4, sem critério no card)?",
      "decision": "Tira só o prefixo exato do próprio BLQ no começo da nota, nas duas línguas, antes da conferência blocker-cited; a parte cortada pelo cellChars no block-open não volta; citação no meio da nota continua recusada.",
      "basis": "A spec do E81 (AC4) define o prefixo exato; tirar só ele desfaz o block-open sem apagar texto escrito por pessoa.",
      "alternative": "Remover toda citação do BLQ nas notas inflight, ou deixar a recusa e pedir a edição à mão.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Há lacuna agy a registrar no README do plugin (REQ-101)?",
      "decision": "Não: o tracker não tem par .py e o roadmap-release-agy.py chama o mesmo roadmap.mjs pelos mesmos comandos de recordCommands, então a seção Open gaps não muda.",
      "basis": "roadmap-release-agy.py:320-323 reusa recordCommands; nenhum comando do tracker é montado de outro jeito no .py.",
      "alternative": "Registrar uma lacuna preventiva no README.",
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
      "input": "add-pending --owner owner --text '   ' (só espaços).",
      "expected": "Sai 0 com aviso pending-empty, result.skipped empty-text e state.md sem mudança."
    },
    {
      "id": "C2",
      "input": "add-pending --owner owner sem --text.",
      "expected": "Continua usage, exit 2 (add-pending needs --text <text>)."
    },
    {
      "id": "C3",
      "input": "--discarded --json ou --discarded no fim da linha.",
      "expected": "Continua option --discarded needs a value, exit 2."
    },
    {
      "id": "C4",
      "input": "close-from-state cuja célula já tem marcador de outro arquivo de estado e a evidência nova cabe sem resumir.",
      "expected": "summarized false."
    },
    {
      "id": "C5",
      "input": "block-close BLQ-1 com nota inflight 'bloqueado por BLQ-10; ...'.",
      "expected": "O prefixo de BLQ-10 fica; só o prefixo exato de BLQ-1 sai."
    }
  ]
}
```
