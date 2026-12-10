# Spec E158 -- A resposta chega ao brief por código, e brief mudado por fora não executa sem nova revisão

## Intenção

Hoje o texto de `answer --value value` fica só em `s.note` (`plugins/productivity-tools/lib/progress-state.mjs:679`); o prompt da revisão prévia (`plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js:1525-1531`) não o lê e o do executor só o lê com `attempts > 1` (`coordinator.js:1494`). Sem canal, a sessão do projeto analisado ("projeto-alvo") editou briefs à mão com texto rotulado como do dono, e mudar o brief mudou um efeito externo sem nova revisão nem autorização: a autorização é `plan:T<n>@<resumo do plano>` (`coordinator.js:1126`, `coordinator.js:1503`) e o brief não entra nesse resumo. Este entregável dá ao texto da resposta um caminho por código até o brief, faz um brief mudado fora da CLI parar a execução com uma pergunta e, para passo externo, faz o aceite do brief novo anular revisão prévia e autorização. Fonte: `docs/plans/2026-12-10-plano-melhorias-coordenador.md` (SRC-07), seção E158 e achados 4 e 5; REQ-034, REQ-041 a REQ-045 do roadmap.

## Escopo

Dentro:

- `plugins/productivity-tools/skills/plan-coordinator/scripts/progress.mjs` (PG): `init` grava `briefs/digests.json`; `apply` (evento único e lote) anexa o texto da resposta ao brief; `read` e `next` perguntam quando um brief difere do resumo; comando novo `brief <progress.json> --step <n> --accept`.
- `plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs` (PGT): os cinco testes nomeados `E158: ...` da fonte.
- `plugins/productivity-tools/skills/plan-coordinator/references/delegation-protocol.md` (DP) e `plugins/productivity-tools/skills/plan-coordinator/references/state.md` (ST): tabela "Step status | `answer` values", a frase sobre o anexo por código, a proibição de editar `briefs/` à mão e o que acontece se editar, e o comando `brief` em ST.

Fora:

- `coordinator.js` e `plugins/productivity-tools/lib/progress-state.mjs` não mudam (DEC-006, REQ-034, REQ-045; AC4). Nenhuma outra peça de `plugins/productivity-tools/lib/` muda, então `embed.mjs` não precisa rodar.
- Prender o item de autorização ao resumo do brief (SRC-07, seção 9: exigiria mudar `externalHold` e o `read` assinado).
- Comando `report` (E159), `init --restart` protegido (E160) e tudo da fase B ou C de SRC-07 (REQ-046, DEC-008).
- O comando `briefs` do `plugins/productivity-tools/scripts/plan-tool.mjs:874` continua sem gravar resumos.
- `SKILL.md` do plan-coordinator não muda (o orçamento de prosa conta só ele e as referências citadas antes de "After the workflow returns").

O que não fazer: não gravar no `progress.json` nada além do que `applyEvent`/`applyEvents` calculam (achado 4 de SRC-07: o CO confere cada escrita contra a própria cópia da biblioteca); não escrever "dono", "owner" nem "person" no título anexado; não subir teto de tamanho; não ler nem escrever a pasta de roadmap em teste ou critério; não tocar a versão do plugin.

## Desenho

**AC1, parte "init grava os resumos".** Em `init`, depois de gravar cada brief (`progress.mjs:358-359`), calcular o sha256 do texto já em LF (`toLF`, `progress.mjs:28`) e gravar `briefs/digests.json` no formato de R1, por arquivo temporário e `rename` como em `writeState` (`progress.mjs:51-58`). `init --restart` regrava briefs e resumos juntos.

**AC1, parte "anexa o texto sob título fixo".** Nos dois caminhos de `apply` (lote, `progress.mjs:439-465`; evento único, `progress.mjs:467-496`), depois de `writeState` com sucesso, para cada evento `answer` com `value` igual a `value` ou `rerun` e `text` não vazio, na ordem dos eventos: anexar ao brief do passo nomeado (`step.brief`, caminho relativo à pasta do `progress.json`; para `rerun` é o mesmo arquivo que o passo novo herda por `psClone`, `progress-state.mjs:648-649`) o título fixo de R3 e o texto literal, e depois atualizar a entrada desse arquivo em `digests.json` (R2 fixa a ordem). Um evento recusado pela biblioteca (`r.ok` falso, inclusive `answer --value value` num passo `stopped`, `progress-state.mjs:669-670`) ou um `concurrent-change` não anexa nada, porque nada é gravado. O `progress.json` gravado continua `r.state` sem acréscimo. Em estado sem `digests.json` o texto é anexado e nenhum `digests.json` é criado (R5). O teste `E158: the state written by apply equals the one the library computes` compara o `progress.json` gravado pelo CLI com `applyEvents` sobre o mesmo estado e os mesmos eventos, desconsiderados os campos de data.

**AC1, parte "pergunta antes de executar".** Uma função `briefDrift(state, stateFile)` no PG lê `briefs/digests.json` da pasta do estado; ausente, devolve `null` (estado da 2.15.2, REQ-043). Presente, para cada passo cujo `status` não é `pass` nem `skip`, compara o sha256 em LF de `step.brief` com a entrada do arquivo; brief ausente no disco ou sem entrada conta como diferente (R4). Com diferença, devolve a pergunta de R6. Em `read` (os dois caminhos, `progress.mjs:419` e `progress.mjs:429`) a pergunta vai no campo `planAsk`, que o CO já trata como parada `ask` antes de qualquer lançamento (`coordinator.js:1699`); em `next` (`progress.mjs:393-404`) vira `{ action: 'ask', question }`. A conferência só roda quando o plano não mudou e não há pergunta do plano (`planChanged`, `progress.mjs:123-133`): `planAsk` do plano tem precedência e, com `planChanged` verdadeiro, o caminho é `init --restart`, que regrava os briefs (R4). O resumo assinado e o `stateDigest` não mudam de forma.

**AC1, parte "refaz revisão e autorização".** Comando novo `brief <progress.json> --step <n> --accept [--json]`, acrescentado à lista de comandos (`progress.mjs:265`), a `parseArgs` e a `USAGE` (`progress.mjs:16-25`). Sem `--accept` é uso inválido (saída 2). Passo inexistente: recusa (saída 1). Grava o sha256 em LF atual do brief do passo em `digests.json` (criando o arquivo a partir de todos os briefs dos passos se ele não existe, R5). Se o passo é externo e está `pending` ou `skip-manual`, aplica `card-changed` pela biblioteca (`applyEvent`, `progress-state.mjs:620-630`), que zera `preLaunchReview` e `authorized`, e grava o estado com `writeState`; nos outros casos só o resumo muda e a saída diz que revisão e autorização não foram tocadas (fonte: SRC-07, E158, item 4). Ordem: estado primeiro, resumo depois (R2). O teste `E158: brief --accept voids the review and the authorization of an external step` parte de um passo externo `pending` com `preLaunchReview: 'pass'` e `authorized` preenchido e confere os dois nulos.

**AC1, parte "lê o estado antigo como antes".** Teste `E158: a 2.15.2 state without digests.json reads as before`: estado criado por `init`, `digests.json` apagado, brief alterado; `read` e `next` devolvem o mesmo que antes deste entregável (sem `planAsk`, ação da biblioteca). Os cinco nomes de teste são os de SRC-07, E158, "Teste que falha primeiro"; usam o `withSandbox` existente (`progress.test.mjs:720`).

**AC2.** DP ganha, junto do item de `answers` (`delegation-protocol.md:30-31`), a tabela com cabeçalho `Step status | \`answer\` values` e duas linhas: `stopped` aceita `done`, `no`, `rerun` (só passo externo; `progress-state.mjs:637-671`); `skip-manual` aceita `done`, `no`, `value` com `text` (`progress-state.mjs:672-689`). A linha 31 deixa de listar os quatro valores juntos. Seguem a frase de que o texto de `value` ou `rerun` é anexado ao brief pelo código sob título fixo, e a proibição de editar `briefs/` à mão: um brief mudado faz a execução parar com `ask`, e só `progress.mjs brief --step n --accept` libera; num passo externo isso refaz revisão prévia e autorização. ST corrige a linha de `answer` da tabela de eventos (`state.md:52`) para remeter à mesma divisão, e ganha o comando `brief` e o arquivo `briefs/digests.json` na descrição dos arquivos do estado.

**AC3.** O texto novo vai em DP e ST, citadas depois de "After the workflow returns" no `SKILL.md`, que o `prose-budget.test.mjs:60-71` não conta; `SKILL.md` não muda. `slices.test.mjs` roda o coordenador sobre estados criados por `init`; como `init` grava resumos coerentes com os briefs que acabou de escrever, nenhuma pergunta nova aparece nesses testes.

**AC4.** Nenhuma edição em `coordinator.js` nem em `lib/progress-state.mjs`; toda a lógica nova mora no PG, que usa só funções já exportadas (`applyEvent`, `applyEvents`). O comando do AC4 compara os dois arquivos com a tag `productivity-tools--v2.15.2`.

## Deixado para o plano

- Nome e posição exatos das funções auxiliares no PG (`briefDigest`, `briefDrift`, `appendAnswer`) e o arquivo temporário usado no `rename`.
- Como o teste congela ou descarta os campos de data na comparação de `apply` com a biblioteca.
- Rodar só `progress.test.mjs`, `prose-budget.test.mjs` e `slices.test.mjs` (regras de SRC-07, seção 5); nunca a suíte inteira no WSL e no Windows ao mesmo tempo.
- Texto da nota da versão: editar `briefs/` à mão passa a gerar uma pergunta; risco residual a dizer ao dono: o item de autorização continua o mesmo texto depois de o brief mudar, e o código não prova quem respondeu (SRC-07, E158 e 8e).

```json data
{
  "schema": "spec/1",
  "id": "E158",
  "title": "A resposta chega ao brief por código, e brief mudado por fora não executa sem nova revisão",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dado um answer com texto, um brief mudado fora da CLI, um brief --accept de passo externo e um estado da 2.15.2 sem digests.json, quando o progress.mjs roda, então anexa o texto sob título fixo, pergunta antes de executar, refaz revisão e autorização e lê o estado antigo como antes (testes nomeados E158). {verify: test; evidence: grep -c 'E158' plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs && node --test --test-name-pattern 'E158' plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dado o delegation-protocol.md, quando se procura a tabela nova, então Step status aparece. {verify: test; evidence: grep -c 'Step status' plugins/productivity-tools/skills/plan-coordinator/references/delegation-protocol.md}"
    },
    {
      "id": "AC3",
      "text": "Dadas as referências alteradas, quando os testes de orçamento de prosa e de fatias rodam, então continuam verdes. {verify: test; evidence: node --test plugins/productivity-tools/skills/plan-coordinator/scripts/prose-budget.test.mjs plugins/productivity-tools/skills/plan-coordinator/workflow/slices.test.mjs}"
    },
    {
      "id": "AC4",
      "text": "Dada a entrega, quando se compara coordinator.js e lib/progress-state.mjs com a tag da 2.15.2, então não mudaram (SRC-07, critério de sucesso 3). {verify: test; evidence: node -e \"const o=require('child_process').execFileSync('git',['diff','--name-only','productivity-tools--v2.15.2','--','plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js','plugins/productivity-tools/lib/progress-state.mjs']).toString();console.log(o?o:'coordinator.js e progress-state.mjs sem mudanca');process.exit(o?1:0)\"}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Qual o formato e a chave do arquivo de resumos dos briefs?",
      "decision": "briefs/digests.json com {\"algorithm\":\"sha256-lf\",\"briefs\":{\"T1.md\":\"<hex>\",...}}, chaveado pelo nome do arquivo de brief (não pelo número do passo), sha256 em hexadecimal sobre o texto convertido para LF.",
      "basis": "Um rerun cria passo novo que herda o mesmo arquivo de brief (progress-state.mjs:648-649); chavear pelo arquivo evita duas entradas para um texto e o campo algorithm deixa o formato extensível para o report do E159.",
      "alternative": "Mapa por número de passo ({\"1\":\"<hex>\"}).",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Em que ordem apply e brief --accept gravam estado, brief e resumo?",
      "decision": "Calcular o estado pela biblioteca; gravar progress.json com writeState; só então gravar o brief (temporário e rename) e por último digests.json. Recusa ou concurrent-change não grava nada além do que já não grava hoje.",
      "basis": "A fonte exige que uma recusa não deixe texto anexado (SRC-07, E158, risco). Gravar o estado primeiro garante isso sem desfazer nada; uma queda entre brief e resumo deixa um brief diferente do resumo, que vira pergunta e se resolve com brief --accept, nunca execução silenciosa.",
      "alternative": "Gravar o brief primeiro e desfazê-lo se o estado for recusado.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Qual o título fixo anexado antes do texto da resposta?",
      "decision": "Uma linha em branco e '## Texto recebido em answers (T<n>, valor <value|rerun>, <data ISO>): origem não conferida', seguida de linha em branco e do texto literal.",
      "basis": "Os briefs têm títulos em português (plan-tool.mjs:626-646); o título diz data, passo, valor e que a origem não é conferida, sem as palavras dono, owner ou person (REQ-041).",
      "alternative": "Título em inglês, como os prompts do coordinator.js.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Quando a conferência dos briefs roda e o que conta como diferença?",
      "decision": "Só com digests.json presente, plano inalterado e sem pergunta do plano; confere os passos fora de pass e skip; brief ausente no disco ou sem entrada no arquivo conta como diferente.",
      "basis": "Plano mudado já para a execução e init --restart regrava os briefs; passos pass ou skip não executam de novo; tratar ausência como diferença evita executar com brief desconhecido.",
      "alternative": "Conferir sempre, inclusive com o plano mudado, e ignorar briefs ausentes.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "O que acontece com um estado da 2.15.2, sem digests.json, em apply e em brief --accept?",
      "decision": "apply anexa o texto e não cria digests.json; brief --accept cria digests.json a partir do conteúdo atual de todos os briefs dos passos e passa a ligar a conferência.",
      "basis": "REQ-043 pede o estado antigo retomável como antes, sem pergunta nova; brief --accept é ato explícito de quem aceita os briefs atuais, então criar o arquivo nele não gera falso positivo.",
      "alternative": "Recusar brief --accept sem digests.json e mandar rodar init --restart.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "Qual o texto da pergunta quando um brief difere do resumo?",
      "decision": "'briefs mudados fora da CLI: T<a>, T<b>...; confira o texto e rode progress.mjs brief <progress.json> --step <n> --accept para cada um (passo externo refaz revisão prévia e autorização), depois relance sem answers', listando até 5 passos e o total quando houver mais.",
      "basis": "O texto vai no read assinado, que precisa ser curto (comentário em progress.mjs:135-136), e tem de nomear os passos e o comando de saída (SRC-07, E158, item 3).",
      "alternative": "Listar todos os passos e o resumo esperado de cada brief.",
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
      "input": "answer --value value com texto num passo stopped (valor inválido para stopped).",
      "expected": "A biblioteca recusa com wrong-status; progress.json, brief e digests.json ficam como estavam."
    },
    {
      "id": "C2",
      "input": "Lote com dois answers com texto, o segundo recusado pela biblioteca.",
      "expected": "Nada é gravado e nenhum texto é anexado; a resposta traz index e code do evento recusado."
    },
    {
      "id": "C3",
      "input": "answer --value rerun com texto num passo externo stopped.",
      "expected": "O texto é anexado ao brief que o passo novo herda; o passo novo nasce sem revisão prévia nem autorização (biblioteca) e read não pergunta, porque o resumo foi atualizado."
    },
    {
      "id": "C4",
      "input": "Brief de um passo já pass editado à mão.",
      "expected": "read e next não perguntam; o passo não executa de novo."
    },
    {
      "id": "C5",
      "input": "brief --step n --accept num passo externo launched ou pass.",
      "expected": "Só o resumo é atualizado; card-changed não é aplicado e a saída diz que revisão e autorização não foram tocadas."
    }
  ]
}
```
