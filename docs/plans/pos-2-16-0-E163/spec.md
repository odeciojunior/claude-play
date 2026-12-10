# Spec E163 -- Ressalvas e achados menores chegam a quem decide

## Intenção

Um implementador que devolve `DONE_WITH_CONCERNS` hoje perde a ressalva: `reportEvent` (`plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js:1206-1214`) grava só o `summary` na nota do passo. Na semana medida, um passo avisou que as consultas de aceite nunca tinham rodado no sistema real, e o passo externo seguinte foi autorizado sem esse aviso e falhou na primeira execução (SRC-01, E163). Os achados `minor` e os de categoria `fora-do-escopo`, `pelo-plano` e `ambiente` da revisão final são filtrados por `blockingIssues` (`coordinator.js:1220-1227`) e o retorno `done` (`summaryOf`, `coordinator.js:1638-1645`) não os devolve. Este entregável faz a ressalva ficar na nota, aparecer na parada `authorize` dos dependentes diretos e voltar no `done` junto com os achados não bloqueantes, e faz o `progress.mjs report` (E159) imprimir as notas com ressalva. Cumpre REQ-008 e respeita REQ-005.

## Escopo

Dentro:

- `coordinator.js` (CO), só nas partes que não são blocos embutidos (as linhas 18-1059 são geradas de `lib/` e não mudam): `reportEvent`, um auxiliar novo, o caso `authorize`, o caso `final-gate` e o caso `done`.
- `flow.test.mjs` do coordenador (FT): testes `E163: ...`.
- `scripts/progress.mjs` (PG) e `scripts/progress.test.mjs` (PGT): uma seção de ressalvas no `report`.
- `references/delegation-protocol.md` (DP): duas frases (R6).

Fora:

- `lib/progress-state.mjs` e qualquer arquivo de `lib/`: o estado não ganha campo, nenhum evento muda, nada é reembutido.
- Prompts de revisor (task-reviewer, final-reviewer, revisão prévia): não mudam (SRC-01, E163, "Nenhum prompt de revisor muda").
- Versão do plugin, `release.config.json`, pasta do roadmap e arquivo de estratégia.

O que não fazer:

- Não acrescentar linha de comentário nova ao CO nem subir o orçamento de 95.000 ou o teto de 120.000 (DEC-002).
- Não pôr `concerns` nem `notes` como chave sempre presente: só quando houver texto (R4).
- Não gravar os achados não bloqueantes no `progress.json` (R3).

Meta de tamanho: o CO tem hoje 86.727 caracteres LF; o acréscimo fica em até cerca de 570 caracteres, isto é, CO em até **87.300** LF depois do E163 (R8). Isso deixa 3.092 caracteres até o teto de fase de 90.392 para E164 e E165.

## Desenho

**AC1, parte da nota.** Em `reportEvent` (`coordinator.js:1209-1210`), quando `out.status === 'DONE_WITH_CONCERNS'` e `out.concerns` (campo já previsto em `S_IMPL`, `coordinator.js:1273`) não é vazio depois de `trim`, o `text` do evento `report` passa a ser `CONCERNS: <concerns> | <summary>`, cortado em 400 caracteres como hoje; com `DONE`, ou sem `concerns`, o texto fica exatamente o `summary` cortado em 400. A ressalva vai na frente para sobreviver ao corte (R1). O `handoff` continua derivado só do `summary`. A PS embutida já grava `ev.text` em `s.note` (`coordinator.js:392`) e a CLI grava o mesmo evento, então a nota no disco é igual à que o CO calcula e `checkWrite` não diverge; nenhum código de `lib/` muda. O `implPrompt` já repassa a nota numa nova tentativa (`coordinator.js:1450`), o que agora leva também a ressalva, sem mudança.

**AC1, parte da parada `authorize`.** Um auxiliar novo no CO, ao lado de `stepOf` (`coordinator.js:1316`): `concernsOf(ns)` recebe números de passo e devolve, um por linha, `T<n> <nota>` de cada passo cuja `note` começa por `CONCERNS: ` (`startsWith`, sem regex), ou texto vazio. No caso `authorize` (`coordinator.js:1807-1817`), cada item de `asks` ganha `concerns: concernsOf(s.deps)` só quando o texto não é vazio; `s.deps` já existe no estado (`coordinator.js:96`) e lista as dependências diretas. Como a ressalva é lida da nota gravada, ela aparece também quando a parada acontece numa execução posterior à do passo que a reportou (R2). Um item sem ressalva fica exatamente `{ item, step, title }`, e o teste `AC2: an external step stops before its implementer...` (`flow.test.mjs:449-455`) continua verde.

**AC1, parte do `done`.** Uma variável de módulo `let minor = ''`, declarada ao lado de `carry` e `lost` (`coordinator.js:1311-1313`). No caso `final-gate` (`coordinator.js:1747-1774`), depois de `blockingIssues(out)`, `minor` recebe `issuesText` (`coordinator.js:1216-1218`) dos itens de `out.issues` que não estão em `blocking`; cada rodada sobrescreve o valor, então vale a última revisão final. No caso `done` (`coordinator.js:1780-1782`), `notes` é `concernsOf` de todos os passos seguido de `minor`, unidos por quebra de linha e cortados em 1.200 caracteres; o retorno leva `notes` só quando não é vazio (R4, R5). `summaryOf` não muda.

**AC1, teste.** Em FT, depois do bloco `E162` (`flow.test.mjs:1818-1899`), usando `makeSim` (`flow.test.mjs:171`) com `impl` devolvendo `DONE_WITH_CONCERNS`, `withExternal` e um `final` que devolve um achado `minor` sem bloqueante:
- `E163: the concerns of a DONE_WITH_CONCERNS step are kept in its note` (a nota em `progress.json` começa por `CONCERNS: `; um passo `DONE` mantém a nota igual ao `summary`);
- `E163: a long concern is cut inside the 400 characters of the note` (risco do card);
- `E163: the authorize stop shows the concerns of the dependencies` (no plano de `withExternal`, a dependência de T3 reporta ressalva e o item de T3 traz `concerns` com `T<n> CONCERNS: ...`; um passo que não é dependência não aparece);
- `E163: done returns the non-blocking findings of the final review` (`r.notes` traz a ressalva por passo e o achado `minor`; sem ressalva nem achado menor, `notes` não existe).
O critério roda com `grep -c 'E163' ... && node --test --test-name-pattern 'E163' ...` sobre FT.

**Report (peça "notes no report", sem AC próprio; strategy linha 323 deixa a cobertura para esta spec).** Em `reportText` (`plugins/productivity-tools/skills/plan-coordinator/scripts/progress.mjs:270-301`), uma seção `## Ressalvas` depois de `## Passos`: uma linha `- T<n>: <nota>` para cada passo cuja `note` começa por `CONCERNS: `, ou `nenhuma` (R7). Um estado da 2.15.2 não tem notas com o prefixo e imprime `nenhuma`, sem erro. Teste em PGT, ao lado dos de E159 (`progress.test.mjs:2554-2716`): `E163: report prints the notes that carry concerns`.

**DP.** Na linha da parada `authorize` (`references/delegation-protocol.md:17`), uma frase: quando o item traz `concerns`, mostrar o texto inteiro à pessoa junto do item. Na seção "Final report" (`references/delegation-protocol.md:55`), uma frase: quando o `done` traz `notes`, repassá-las inteiras depois da saída do `report`. DP é citada depois de `## After the workflow returns` em `SKILL.md:31`, fora do orçamento de prosa (`scripts/prose-budget.test.mjs:15`).

**AC2.** As mudanças do CO ficam fora dos blocos `<embed>` (`coordinator.js:18-1059`), então `embedded blocks are not stale` e `embedded functions behave like the ones in lib/` (`workflow/size.test.mjs`) não mudam, e o tamanho fica muito abaixo de `MAX_COORDINATOR_CHARS = 120000` (`size.test.mjs:17`). Nenhum regex com aspas, crases, chaves ou `//` entra em `lib/` porque `lib/` não é tocada; no CO o prefixo é conferido com `startsWith`.

**AC3.** A meta de 87.300 LF (R8) fica abaixo de 90.392 com folga. O commit informa o tamanho LF antes (86.727) e depois, como pede SRC-01 seção 5.

**Retomada de estado da 2.15.2 (restrição do dono).** Nenhum campo novo no estado, nenhum evento novo, nenhuma mudança na PS: um `progress.json` criado pela 2.15.2 é lido como antes; as notas antigas não começam por `CONCERNS: `, então `concerns` e a parte de ressalvas de `notes` ficam ausentes.

## Deixado para o plano

- A divisão em tarefas (sugestão: CO com FT numa tarefa; PG com PGT e DP noutra) e os nomes exatos dos auxiliares de teste.
- Rodar, além dos critérios, `node --test plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs --test-name-pattern 'E159|E163'`, `node --test plugins/productivity-tools/skills/plan-coordinator/scripts/prose-budget.test.mjs`, `node --test --test-name-pattern 'E162|AC2|budget of 95000' plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs` e o `embed.mjs --check` dos 5 alvos (deve continuar sem `stale`).
- O portão de testes do repositório é `node --test "plugins/**/*.test.mjs" ".claude/hooks/*.test.mjs" "tools/**/*.test.mjs"`; não há `release.config.json`.

```json data
{
  "schema": "spec/1",
  "id": "E163",
  "title": "Ressalvas e achados menores chegam a quem decide",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dado um passo DONE_WITH_CONCERNS, quando o dependente para em authorize e a execução termina, então a ressalva está na nota, na parada e em notes com os achados não bloqueantes. {verify: test; evidence: grep -c 'E163' plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs && node --test --test-name-pattern 'E163' plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dado o coordinator.js alterado, quando o teste de tamanho roda, então continua verde (regressão, verde hoje). {verify: test; evidence: node --test plugins/productivity-tools/skills/plan-coordinator/workflow/size.test.mjs}"
    },
    {
      "id": "AC3",
      "text": "Dado o coordinator.js depois do E163, quando se mede em LF, então não passou de 90.392 (SRC-01, critério de sucesso 4; verde hoje). {verify: test; evidence: node -e \"const s=require('fs').readFileSync('plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js','utf8').replace(/\\r\\n/g,'\\n').length;console.log('coordinator.js LF:',s);process.exit(s<=90392?0:1)\"}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Como a ressalva entra na nota de 400 caracteres sem ser cortada?",
      "decision": "Texto do report = 'CONCERNS: <concerns> | <summary>' cortado em 400; a ressalva vem primeiro, reduzida a uma linha com .replace(/\\s+/g, ' ') no coordinator.js (não em lib/) e sem o caractere '|' (trocado por '/'), que separa a ressalva do summary; sem ressalva própria nem anterior (R9), o texto é o summary como hoje.",
      "basis": "O risco do card pede cortar a ressalva dentro do limite atual; com a ressalva na frente, o corte cai no summary, que já segue inteiro no handoff.",
      "alternative": "Summary primeiro e ressalva depois, ou limite próprio para cada parte.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "De onde a parada authorize tira as ressalvas das dependências?",
      "decision": "Das notas gravadas no estado, lidas por um auxiliar concernsOf sobre s.deps, sem campo novo no estado.",
      "basis": "Não toca lib/progress-state.mjs nem o embed, funciona quando a parada vem numa execução posterior e mantém retomável um progress.json da 2.15.2.",
      "alternative": "Campo concerns novo no passo, gravado pela PS.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Onde ficam os achados não bloqueantes da última revisão final até o done?",
      "decision": "Numa variável da execução (minor), sobrescrita a cada final-gate; se a execução parar entre o final-gate pass e o done, eles se perdem.",
      "basis": "Gravar no estado exigiria evento ou campo novo na PS e reembutir lib/, gastando a folga que E164 e E165 precisam; final-gate pass e done acontecem na mesma execução no caminho comum.",
      "alternative": "Gravar os achados menores em finalGate no progress.json.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "concerns e notes aparecem sempre ou só quando há texto?",
      "decision": "Só quando há texto: o item de authorize sem ressalva continua { item, step, title } e o done sem nada não traz notes.",
      "basis": "O teste AC2 de flow.test.mjs:455 compara o item com deepEqual; chaves condicionais não quebram retornos já conhecidos pela sessão.",
      "alternative": "Chaves sempre presentes, com texto vazio.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Qual a forma de notes no retorno done?",
      "decision": "Um texto: linhas de issuesText dos achados não bloqueantes seguidas das linhas 'T<n> CONCERNS: ...', cortado em 1.200 caracteres.",
      "basis": "SRC-01 fixa o limite de 1.200 caracteres; texto reaproveita issuesText e custa menos caracteres no CO que um objeto. Os achados vêm primeiro porque não aparecem em nenhum outro lugar, e as ressalvas continuam nas notas e no report: o corte não pode derrubar os achados.",
      "alternative": "Objeto { concerns: [...], minor: [...] }.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "A sessão precisa ser instruída a mostrar concerns e notes?",
      "decision": "Sim: uma frase na parada authorize e uma na seção Final report de delegation-protocol.md.",
      "basis": "DP:17 manda mostrar os itens 'exactly as listed' e DP:55 manda repassar só a saída do report; sem a frase a ressalva pode não chegar à pessoa, que é quem decide. DP fica fora do orçamento de prosa.",
      "alternative": "Não mexer em DP, como na lista de arquivos de SRC-01.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R7",
      "question": "Como o progress.mjs report mostra as notas com ressalva?",
      "decision": "Uma seção '## Ressalvas' depois de '## Passos', com '- T<n>: <nota>' por passo cuja nota começa por 'CONCERNS: ', ou 'nenhuma'.",
      "basis": "Segue o padrão das seções do E159 (Entradas manuais abertas, Respostas gravadas) e não muda a linha de passo que os testes do E159 conferem.",
      "alternative": "Acrescentar a ressalva à linha de cada passo em '## Passos'.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R8",
      "question": "Qual a meta de tamanho do coordinator.js depois do E163?",
      "decision": "Até 87.450 caracteres LF (acréscimo de até cerca de 720 sobre 86.727), sem linha de comentário nova; se passar, o implementador encurta o código, sem afrouxar a conferência. O limite do card continua 90.392. Esta meta substitui a de 87.300 citada na prosa.",
      "basis": "SRC-01 estima cerca de 350 caracteres, e a preservação da ressalva (R9) e a redução a uma linha (R1) somam código; a meta deixa 2.942 caracteres até 90.392 para E164 e E165 (REQ-005, DEC-002).",
      "alternative": "Usar a folga inteira até 90.392.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R9",
      "question": "O que acontece com a ressalva quando o passo reporta de novo, numa correção?",
      "decision": "Quando um relatório de sucesso (correção após defeito da revisão por passo, passo reaberto pela revisão final ou relançado) não traz ressalva própria e a nota anterior começa por 'CONCERNS: ', recordReports mantém a ressalva anterior (o trecho antes do primeiro ' | ') na frente do novo summary, cortado em 400. Um relatório com ressalva própria substitui a anterior.",
      "basis": "A ressalva fica em s.note, que cada report sobrescreve; sem isso a correção apaga o aviso antes de o dependente parar em authorize.",
      "alternative": "Perder a ressalva na correção, ou guardá-la num campo novo do estado.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R10",
      "question": "E quando o revisor por passo não devolve nada e a nota vira 'reviewer lost'?",
      "decision": "Perda aceita: a ressalva daquele passo some da nota, da parada authorize, de notes e do report.",
      "basis": "A sobrescrita está em lib/progress-state.mjs (bloco embutido do coordinator.js), que este card não toca; o caso exige um revisor que não devolve nada.",
      "alternative": "Mudar o evento review-result em lib/ e reembutir.",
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
      "input": "Passo DONE_WITH_CONCERNS com concerns de mais de 400 caracteres.",
      "expected": "A nota tem até 400 caracteres e começa por 'CONCERNS: '."
    },
    {
      "id": "C2",
      "input": "Passo DONE_WITH_CONCERNS com concerns vazio ou só espaços.",
      "expected": "A nota é o summary, como num DONE."
    },
    {
      "id": "C3",
      "input": "Passo externo cuja dependência direta terminou DONE sem ressalva.",
      "expected": "O item da parada authorize é exatamente { item, step, title }."
    },
    {
      "id": "C4",
      "input": "progress.json criado pela 2.15.2, retomado depois do E163.",
      "expected": "Lido como antes; nenhuma nota tem o prefixo, então não há concerns, o report imprime 'nenhuma' em Ressalvas e o done só traz notes se a última revisão final teve achado não bloqueante."
    },
    {
      "id": "C5",
      "input": "Revisão final com achados bloqueantes numa rodada e só achados minor na seguinte.",
      "expected": "notes do done traz só os achados não bloqueantes da última rodada."
    }  ]
}
```
