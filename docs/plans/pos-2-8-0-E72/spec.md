# Spec E72 -- Passo do coordinator commitado por um script só

## Intenção

Hoje `commitSteps` (`plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js`, perto da linha 1597) dispara um script-runner haiku para cada comando git do passo: `status`, `add`, `commit`, `log` e, se limpo, `rev-parse`. São de 3 a 4 chamadas por passo (REQ-002, SRC-09). O E72 troca essa sequência por um script que faz tudo e imprime uma linha JSON curta. O coordinator passa a fazer uma chamada por passo e confere a saída antes de gravar o commit no estado. O card é aceito pelo número de chamadas, sem meta em dólar (DEC-018).

## Escopo

Dentro:
- Novo script `plugins/productivity-tools/skills/plan-coordinator/scripts/commit-step.mjs`.
- `commitSteps` em `coordinator.js` chama o script, uma vez por passo.
- Testes dos três critérios em `workflow/flow.test.mjs`.

Fora:
- `sweepCommitted` continua com o `git status` dele, porque não commita nada.
- O porte agy (`coordinator-agy.py`) fica de fora (DEC-004).
- `sliceNonce` fica para o E73 (pendência no `state.md`).
- Revisões e portão de onda são do E73.
- O caminho do roadmap-release não muda. O log do roadmap registra isso, conforme o risco do card.

O que não fazer:
- Não passar de 120.000 caracteres LF no `coordinator.js` (`size.test.mjs`). O E73 e o E83 ainda vão crescer o arquivo, então o saldo deste card deve ficar perto de zero ou negativo.
- Não rodar a suíte inteira no Windows. O gate do card é `node tools/gate/linux-run.mjs`.
- Não gravar caminho de perfil de usuário em arquivo nenhum, porque o repositório é público.

## Design

**Script (AC1, AC2, AC3).** `commit-step.mjs` recebe `--root <dir> --subject <assunto> --grep <regex> -- <arquivos...>` e chama o git por `spawnSync` com argv, sem shell. A sequência e a regra de escolha do SHA são as de hoje:

1. `status --porcelain -- <arquivos>`.
2. Se houver mudança, `add -- <arquivos>` e depois `commit -m <assunto> -- <arquivos>`.
3. `log -1 --format=%H %s --grep <regex>`.
4. Se o log não achar commit e os arquivos estavam limpos, `rev-parse HEAD`.

O commit achado pelo assunto vence o HEAD. Isso preserva a retomada depois de um kill que caiu entre o commit e o evento, coberta pelo teste AC3 já existente.

A saída é uma linha JSON:
- Sucesso: `{"ok":true,"sha":"<40-64 hex>","subject":"<assunto ou null>","committed":true|false}`, com exit 0.
- Falha: `{"ok":false,"stage":"status|add|commit|log|head","error":"<últimos 400 caracteres>"}`, com exit 1.

`subject` é null quando o SHA veio do HEAD. A linha cabe em `MAX_COPY_BYTES`.

**Coordinator (AC1, AC3).** O `coordinator.js` ganha `COMMIT_STEP`, derivado de `PROGRESS` da mesma forma que `CAPTURE` e `REVIEW_PKG`. Para cada passo, `commitSteps` faz um só `runCmd` com label `T<n>:commit`, `phase: 'Commit'`, `writes: true` e `json: true`. Os argumentos vêm de `commitSubject` e `commitGrep`.

O coordinator só aceita a saída se todas as condições valerem:
- o exit é 0;
- `ok` é true;
- `sha` casa com `^[0-9a-f]{40,64}$`;
- `subject`, quando não é null, começa por `<plan.id> T<n>:`;
- `committed` true vem com `subject` não null.

Fora disso, o coordinator devolve `failWith` nomeando `T<n>` e o `stage`, sem `queue` nem `flush`. Com a saída aceita, segue como hoje: `queue({type:'commit'})`, `again.delete` e `flush`. Saem as chamadas `git-status`, `git-add`, `git-commit`, `git-log` e `git-head` de `commitSteps`. `parseLogLine` sai do `coordinator.js` se ficar sem uso. O executor confere `node plugins/productivity-tools/scripts/embed.mjs --check` só se mexer em `lib/`, o que este card não pede.

**Testes.**
- O teste "AC1: per-step commits run in series" passa a exigir exatamente uma chamada de runner com label `T<n>:commit` por passo commitado, contra 3 ou mais na 2.8.0. Também confere que o SHA no estado é o commit com assunto `FX T<n>: <título>` e só os arquivos do passo.
- AC2: os arquivos do passo são commitados à mão antes da onda fechar. O script devolve `committed:false` e o SHA igual a `git rev-parse HEAD`, e o número de commits não muda.
- AC3: um `.git/index.lock` criado antes do commit faz o git falhar. O resultado não é `done`, o erro cita `T1` e o passo fica sem `sha`.
- O teste "E41 T3 N1" passa a mirar o label `T1:commit` com `stdout: null`.

## Deixado para o plano

- A ordem das tarefas: script e testes do script primeiro, depois o coordinator.
- A medida do saldo de caracteres do `coordinator.js` depois da troca.

```json data
{
  "schema": "spec/1",
  "id": "E72",
  "title": "Passo do coordinator commitado por um script só",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dado um passo pass com arquivos, quando o coordinator commita a onda, então faz menos chamadas de script-runner por passo do que a 2.8.0 e grava o mesmo SHA no estado {verify: test; evidence: node --test plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dado um passo cujos arquivos já batem com um commit anterior, quando o script roda, então devolve o HEAD atual, sem commit vazio {verify: test; evidence: node --test plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs}"
    },
    {
      "id": "AC3",
      "text": "Dado um erro de git no script, quando o coordinator lê a saída, então para nomeando o passo, sem gravar commit no estado {verify: test; evidence: node --test plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Um script por passo ou por onda?",
      "decision": "Um script por passo: commitSteps faz uma chamada por passo e mantém o flush por passo.",
      "basis": "Passa de 3 ou 4 chamadas para 1 por passo, preserva a retomada por passo e o erro que nomeia o passo (AC3), e muda pouco o coordinator.js, que tem teto de tamanho.",
      "alternative": "Um script por onda, que commitaria todos os passos numa chamada, com falha parcial e retomada mais complexas.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Em que pasta o script mora?",
      "decision": "Em plugins/productivity-tools/skills/plan-coordinator/scripts/commit-step.mjs, com o caminho derivado de args.progress.",
      "basis": "Fica ao lado do progress.mjs que o coordinator já recebe, sem argumento novo, como CAPTURE e REVIEW_PKG já fazem a partir do mesmo caminho.",
      "alternative": "Um subcomando commit no progress.mjs, que misturaria git com o estado assinado, ou um arquivo em plugins/productivity-tools/scripts/.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Como o coordinator confere a saída do script antes de gravar?",
      "decision": "Exige exit 0, ok true, sha hexadecimal de 40 a 64 caracteres e subject null ou começando por '<plan.id> T<n>:'; fora disso, failWith nomeando o passo, sem evento commit.",
      "basis": "É a mitigação do risco do card (o script vira ponto único do commit) e mantém a regra atual de parseLogLine.",
      "alternative": "Confiar no sha devolvido sem conferir o assunto.",
      "costIfWrong": "medium",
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
      "input": "O runner devolve stdout null ou uma linha que não é JSON.",
      "expected": "O coordinator para com erro nomeando o passo e não grava commit."
    },
    {
      "id": "C2",
      "input": "Um commit do passo já existe (kill entre o commit e o evento) e os arquivos estão limpos.",
      "expected": "O script devolve o SHA do commit achado pelo assunto, não o HEAD, e não cria commit novo."
    }
  ]
}
```
