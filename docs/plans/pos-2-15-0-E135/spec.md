# Spec E135 -- Resposta prematura do script-runner recuperada no registro de status

## Intenção

Os 3 casos observados de resposta prematura do `script-runner` (3 de 541 despachos [R], todos em `status-executing`; SRC-01, tabela de achados) ocorreram no laço de 5 tentativas de `recordStatus`. A resposta prematura é a cópia literal da reserva `{exit:-1, stdout:''}`, dada na mesma mensagem da chamada Bash. Este entregável faz a tentativa seguinte a essa resposta receber uma correção curta no parâmetro `extra` de `runPrompt`, sem trocar a escada de modelos (REQ-018, REQ-019), sem subir teto (REQ-033), com teste novo por tarefa (REQ-036) e com o tamanho LF de RR e SP informado em cada commit que os edita (REQ-068).

## Escopo

Dentro:
- Peça 1 (T2.1): predicado e constante exportados de `plugins/productivity-tools/lib/release-shared.mjs`, embeds regenerados em `roadmap-release.js` (RR) e `release-specplan.js` (SP) por `scripts/embed.mjs`, pino de exportações de `split.test.mjs` atualizado e teste novo `pos-2.15.0 T2.1`.
- Peça 2 (T2.2): só o laço de `recordStatus` de RR passa a correção na tentativa seguinte a uma resposta prematura; teste novo `pos-2.15.0 T2.2` em `flow.test.mjs`.

Fora (SRC-01 seção 3 e linhas 143-144 do plano de origem):
- Os outros laços de repetição (`askRemoved`/`runOnce` em RR:1500-1502, `readSlices` em RR:1516-1518, `rereadMeasure` em RR:1575-1577, recheck do preflight em RR:1795, `readSlices` do SP) não mudam; 0 casos em 497 despachos [R]. Ficam como pendência de seguimento (já prevista pela peça 1 do E132, não por este entregável).
- Os riscos laterais (`merge-reuse`, `prune-evidence`, `key` e o `null record agent` com efeito gravado) e a opção 3 de P3a (marcador `no-bash`) ficam fora.
- Hooks e prompts de revisão ou correção não mudam.

O que não fazer:
- Não editar `plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js` (DEC-007; ele não embute `release-shared.mjs`, então G5 e G9 seguem sem tocá-lo).
- Não mudar a escada de modelos (haiku nas tentativas 1 e 2, sonnet nas 3 a 5; RR:1944), nem o número de tentativas, nem os rótulos.
- Não escrever a palavra `no-bash` no texto da correção (risco do card; `flow.test.mjs:3815` fixa a ausência dela nos prompts de registro).
- Não editar a pasta `docs/plans/roadmap-pos-2-15-0/` nem rodar `run-batch.mjs`, `run-baseline.mjs`, `run-trigger.mjs`, `sonda-*.mjs` ou `claude -p` (BLQ-1).
- Não editar o bloco embutido de RR ou SP à mão: só `node plugins/productivity-tools/scripts/embed.mjs` o regenera.

## Desenho

### AC1 -- predicado e constante no módulo compartilhado

`lib/release-shared.mjs` é um módulo puro cujas exportações terminam em `skipReview` (release-shared.mjs:167). Acrescentar ao fim dele duas exportações (nomes em R1):

- `isPrematureRun(out)`: devolve booleano estrito, `!!out && out.exit === -1 && out.stdout === ''` (R2), de modo que `null` dá `false`, não `null`.
- `PREMATURE_FIX`: a frase do plano de origem (SRC-01 T2.1, linha 96), "Your previous answer came in the same message as the Bash call. Call Bash alone, wait for its result, then answer." (sem `no-bash`, sem aspas nem crases que precisem de escape no template de `runPrompt`).

Em `skills/roadmap-release/workflow/split.test.mjs`, acrescentar `'isPrematureRun'` e `'PREMATURE_FIX'` à lista `SHARED` (split.test.mjs:17-20), que fixa as exportações no teste "exports exactly the declarations shared by the two workflows" (split.test.mjs:22-24); esse teste passa hoje, falha com a mudança até o pino ser ajustado. Teste novo `pos-2.15.0 T2.1: ...` no mesmo arquivo, usando o `shared` já importado (split.test.mjs:7): `shared.isPrematureRun({exit:-1, stdout:''}) === true`; `=== false` para `null`, `{exit:0, stdout:''}` e `{exit:-1, stdout:'x'}`; `typeof shared.PREMATURE_FIX === 'string'` e não vazia. Falha antes porque as exportações não existem. Depois, regenerar os embeds com `embed.mjs` em RR (marcador em RR:25) e SP (marcador fixado em split.test.mjs:154); em SP o auxiliar fica embutido sem chamador nesta versão, custo aceito por SRC-01 T2.1. `scripts/run-record.test.mjs:10` importa só `skipReview` e não é afetado. Orçamento de até 400 caracteres por arquivo embutido [E].

### AC2 -- correção na tentativa seguinte de recordStatus

Em RR, o laço `for (let a = 1; a <= 5; a++)` de `recordStatus` (RR:1942-1951) chama `runPrompt(grpCmd(g), <texto fixo da revisão de estratégia>)` (RR:1943), com `runPrompt` definido em RR:1498 (`extra` entra depois do comando). A mudança: guardar a resposta da tentativa anterior numa variável declarada antes do laço (por grupo `k`, para a parte seguinte não herdar a correção) e, quando `isPrematureRun(anterior)` for verdadeiro, passar em `extra` o texto fixo atual seguido de `PREMATURE_FIX + '\n'` (ordem em R3). A correção vale só para a tentativa imediatamente seguinte a uma resposta prematura (R4): o predicado é reavaliado a cada volta. A escada de modelos, os rótulos (`${base}-retry${a}`), o `checkRun` (RR:1945) e as duas saídas por `break` (RR:1946 e RR:1950) ficam como estão. Orçamento de cerca de 200 caracteres além do embed [E].

Teste novo `pos-2.15.0 T2.2: ...` em `skills/roadmap-release/workflow/flow.test.mjs`, ao lado de "AC3 no-bash reprova" (flow.test.mjs:3583-3588), com o mesmo `exec` de `fixtures/flow-exec.mjs` e `over(label, prompt, opts)` (flow-exec.mjs:263, 304): devolve `{ exit: -1, stdout: '' }` só para rótulos de primeira tentativa de status (`/:status-[a-z]+$/`, sem `-retryN`) e `undefined` nas demais, deixando o simulador responder. O teste captura os prompts das chamadas cujo rótulo casa `/:status-[a-z]+-retry2$/`, exige pelo menos uma, exige que cada uma contenha `PREMATURE_FIX` (importado de `lib/release-shared.mjs`), exige que o prompt da primeira tentativa não a contenha e que `r.results[0].merged === true`. Falha hoje porque o prompt do retry2 é idêntico ao da tentativa 1 e não contém a frase. "AC3 no-bash reprova" segue passando sem mudança: com resposta prematura em todas as tentativas, as 5 falham e o resultado continua `null record agent` (RR:1959). Os testes que fixam a cláusula de `BASH_RUN` e a ausência de `no-bash` nos prompts de registro (flow.test.mjs:3815 e 3955) seguem passando porque a correção não contém essa palavra e só acrescenta texto.

### AC3 -- embeds e tetos

`embed.mjs --check` nos 5 alvos (o comando de G9) sai 0 porque a peça 1 regenera RR e SP e não toca os outros três alvos (`check-roadmap.mjs`, `coordinator.js`, `fixtures/plan-tool/workflow-copy.js` não embutem `release-shared.mjs`). `size.test.mjs:27` fixa os tetos de 255.000 (RR) e 120.000 (SP) caracteres LF; medido nesta spec: RR 235.625 e SP 76.486 LF, então a soma dos orçamentos (até cerca de 600 em RR, 400 em SP) cabe com folga (REQ-033). `plan-coordinator/workflow/flow.test.mjs` (a outra metade de G10) não é tocado. Cada commit que edita RR ou SP informa o tamanho LF de cada um antes e depois, medido com node depois de trocar CRLF por LF (REQ-068).

## Ordem

T2.1 antes de T2.2 (SRC-01, Onda 2): a chamada em RR depende das exportações embutidas.

## Deixado para o plano

- A forma exata do teste T2.2 (como capturar os prompts das chamadas `-retry2` e o nome completo do teste depois do prefixo `pos-2.15.0 T2.2`).
- O comando de medição do tamanho LF para a mensagem de commit e a ordem dos commits de cada peça.
- Rodar G9, G10 e as conferências do card antes de entregar; G1 inteiro nunca junto com G7 ou G8.

```json data
{
  "schema": "spec/1",
  "id": "E135",
  "title": "Resposta prematura do script-runner recuperada no registro de status",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dado o módulo compartilhado, quando o predicado avalia {exit:-1, stdout:''}, então é verdadeiro, e é falso para null, {exit:0, stdout:''} e {exit:-1, stdout:'x'}; a constante é texto não vazio. {verify: test; evidence: grep -q 'pos-2.15.0 T2.1' plugins/productivity-tools/skills/roadmap-release/workflow/split.test.mjs && node --test --test-name-pattern 'pos-2.15.0 T2.1' plugins/productivity-tools/skills/roadmap-release/workflow/split.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dada uma primeira tentativa de status com resposta prematura, quando vem o retry2, então o prompt contém a correção e a entrega integra; o teste AC3 no-bash reprova segue passando sem mudança. {verify: test; evidence: grep -q 'pos-2.15.0 T2.2' plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs && node --test --test-name-pattern 'pos-2.15.0 T2.2' plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs && node --test --test-name-pattern 'AC3 no-bash' plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    },
    {
      "id": "AC3",
      "text": "Dados os embeds regenerados, quando se conferem os 5 alvos e os tetos, então ambos passam. {verify: test; evidence: node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js && node --test plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Que nomes dar ao predicado e à constante exportados de lib/release-shared.mjs?",
      "decision": "isPrematureRun para o predicado e PREMATURE_FIX para a constante.",
      "basis": "Seguem o estilo das exportações existentes (função em camelCase, constante em maiúsculas como VERIFY_EXEC e MODEL_RANK) e não colidem com nenhum nome de RR ou SP, onde o embed com exports=\"strip\" os põe no escopo do arquivo.",
      "alternative": "Nomes genéricos como premature e FIX, mais curtos, porém ambíguos no escopo achatado de RR.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "O predicado devolve o valor da expressão do plano (out && ...) ou um booleano estrito?",
      "decision": "Booleano estrito: !!out && out.exit === -1 && out.stdout === ''.",
      "basis": "AC1 pede falso para null; a expressão do plano devolveria null, que só é falso em contexto booleano e reprovaria um assert.equal com false.",
      "alternative": "Manter a expressão literal do plano e testar só com assert.ok(!...).",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Onde a correção entra no parâmetro extra de runPrompt em recordStatus?",
      "decision": "Depois do texto fixo que a chamada já passa (a proibição de revisão de estratégia), terminada por quebra de linha.",
      "basis": "Mantém o prefixo do prompt igual ao da tentativa 1 e põe a correção logo antes das regras de execução (ONE_CMD e BASH_RUN), onde o agente lê o modo de chamar Bash.",
      "alternative": "Antes do texto fixo.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "A correção vale só para a tentativa imediatamente seguinte a uma resposta prematura ou fica em todas as tentativas posteriores?",
      "decision": "Só para a tentativa imediatamente seguinte; o predicado é reavaliado sobre a resposta anterior a cada volta, e a variável zera a cada parte do registro.",
      "basis": "REQ-019 fala da tentativa seguinte a uma resposta prematura; uma tentativa que falha por outro motivo (cópia errada) não recebe uma correção que não se aplica.",
      "alternative": "Correção pegajosa depois da primeira resposta prematura.",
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
      "input": "Resposta prematura em todas as 5 tentativas de status.",
      "expected": "As tentativas 2 a 5 recebem a correção, todas falham e o resultado continua null record agent (teste AC3 no-bash reprova sem mudança)."
    },
    {
      "id": "C2",
      "input": "Tentativa 1 devolve saída sem o nonce (cópia errada), não prematura.",
      "expected": "A tentativa 2 recebe o prompt idêntico ao da tentativa 1, sem a correção."
    },
    {
      "id": "C3",
      "input": "Resposta prematura na tentativa 2 (haiku).",
      "expected": "A tentativa 3 (sonnet, como hoje) recebe a correção; a escada de modelos não muda."
    },
    {
      "id": "C4",
      "input": "Registro dividido em partes, com a parte 1 recuperada depois de uma resposta prematura.",
      "expected": "A primeira tentativa da parte 2 não herda a correção."
    }
  ]
}
```
