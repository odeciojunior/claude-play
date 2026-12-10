# Spec E159 -- Relatório final gerado pelo código

## Intenção

Hoje o relatório final de uma execução do plan-coordinator é escrito pela sessão a partir de `steps` (seção "Final report" de `plugins/productivity-tools/skills/plan-coordinator/references/delegation-protocol.md:53-55`), e nada obriga a mostrar commits feitos fora dos passos, um passo cujo SHA aponta para um commit de outro assunto, as entradas manuais abertas inteiras nem as respostas gravadas (REQ-001, REQ-002, REQ-014; SRC-01 E159). Este entregável cria `progress.mjs report <progress.json>`, um comando só de leitura que imprime esses dados a partir do estado, dos briefs e do git, e muda a referência para mandar rodar o comando e repassar a saída inteira. Pela DEC-005, nenhum texto do relatório é rotulado como do dono: as respostas aparecem como "respostas gravadas", com origem não conferida.

## Escopo

Dentro:

- Comando `report` em `plugins/productivity-tools/skills/plan-coordinator/scripts/progress.mjs` (PG), só de leitura sobre `progress.json`, `briefs/` e o git.
- Registro da data de cada aceite de `brief --accept` em `briefs/digests.json` (a única escrita nova, feita pelo comando `brief`, não pelo `report`), para que o relatório liste os briefs aceitos com data.
- Testes `E159` em `plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs` (PGT).
- Seção "Final report" de `plugins/productivity-tools/skills/plan-coordinator/references/delegation-protocol.md` (DP).

Fora:

- `workflow/coordinator.js` e tudo em `plugins/productivity-tools/lib/` (risco do card e critério de sucesso 3 de SRC-01): nenhum byte muda. Em especial, `lib/progress-state.mjs` não ganha evento nem campo novo.
- As notas com ressalva (`CONCERNS:`): entram no `report` pelo E163, que depende deste card.
- Mudar o portão de revisão por passo (DEC-008, REQ-018): o relatório só não o impede.
- `init --restart` de outro plano (E160), `references/state.md` e `SKILL.md`.
- Versão do plugin, nota de release, pasta do roadmap e arquivo de estratégia.

Não fazer:

- O `report` nunca grava `progress.json`, `briefs/` nem `digests.json`, e nunca roda `git` que escreve (só `log` e `rev-parse`).
- Não usar as palavras "dono", "owner" nem "person" em rótulo do relatório (REQ-014).
- Não truncar o texto de entrada manual nem de resposta gravada.

## Design

**AC1 (commit alheio, passo com outro assunto, entradas manuais inteiras).** O comando entra na lista de `main` (`progress.mjs:365`), no `USAGE` (`progress.mjs:16-26`, linha `node progress.mjs report <progress.json>`) e no `parseArgs` sem opções (como `next`, `progress.mjs:378`); posicionais extras saem com 2 como nos outros comandos (`progress.mjs:389-391`). O estado é lido por `readState` (`progress.mjs:36-49`), com o mesmo tratamento de erro dos outros comandos (`progress.mjs:473-480`). A raiz do git é a de `read`: `git rev-parse --show-toplevel` a partir da pasta do estado (`progress.mjs:518-519`), pela função `git` existente (`progress.mjs:160-168`). O prefixo de um passo é `<plan.id> T<n>:` (forma do assunto em `commit-step.mjs:24` e do prefixo em `commit-step.mjs:51`; `plan.id` vem de `initState`, `lib/progress-state.mjs:109-116`). Seção "Passos": uma linha por passo com `n`, título, status, `attempts`, `sha` (ou `-`) e a marca do assunto, obtida por `git log -1 --format=%s <sha>`: `assunto do passo` quando começa pelo prefixo do próprio passo, `ASSUNTO DE OUTRO COMMIT: <assunto>` quando não começa, `sha desconhecido do git` quando o git não acha o SHA, e `sem commit` quando `sha` é null. Seção "Commits fora dos passos": `git log --format=%H%x09%s <run.base>..HEAD` (`run.base` em `lib/progress-state.mjs:123`); um commit é de passo quando o assunto casa `^<plan.id escapado> T(\d+):` e esse número é de um passo do estado; os outros são listados com SHA e assunto inteiros, ou a linha "nenhum". Com `run.base` null ou git indisponível, a seção diz que os commits não foram conferidos e o motivo, e o comando sai 0. Seção "Entradas manuais abertas": cada item de `state.manual` com `open` verdadeiro (forma em `lib/progress-state.mjs:259` e `:281`) com `kind`, passo e `text` inteiro, ou "nenhuma". Testes: `E159: report lists a commit in base..HEAD that belongs to no step` (commit `docs: ...` e outro com prefixo de passo inexistente, ambos listados; o commit `E1 T1: ...` não), `E159: report marks a step whose sha has another subject` (patch do `sha` de um passo para um commit de outro assunto, com `patchSteps`, `progress.test.mjs:1969-1973`), `E159: report prints the open manual entries in full` (texto acima de 600 caracteres e com quebra de linha aparece inteiro; entrada fechada não aparece). A sandbox já tem repositório git (`progress.test.mjs:701-703`) e o padrão de configuração de autor em `progress.test.mjs:1643-1647`.

**AC2 (briefs com texto ou aceite, respostas gravadas).** Seção "Briefs que receberam texto ou aceite". Texto: para cada brief distinto dos passos (`briefKey`, `progress.mjs:71`; lido por `readBrief`, `progress.mjs:96-102`), o relatório procura os títulos que `appendAnswers` grava (`progress.mjs:128`: `## Texto recebido em answers (T<n>, valor <v>, <data>): origem não conferida`) e imprime brief, passo, valor, data e o texto que vem depois do título até o próximo título desse mesmo formato ou o fim do arquivo; um brief compartilhado por um passo e pelo passo que o substitui num rerun é lido uma vez só. Aceite: `brief --accept` (`progress.mjs:544-592`) passa a acrescentar `{ brief, step, at, voided }` a uma lista `accepted` em `briefs/digests.json`; `writeDigests` (`progress.mjs:92-94`) preserva a lista que já existe no arquivo, `init` (`progress.mjs:462`) grava o arquivo sem ela (estado novo, lista vazia), e `readDigests` (`progress.mjs:81-90`) continua lendo só `briefs`, de modo que a conferência do E158 não muda. O relatório lista cada aceite com brief, passo, data e os passos anulados. Sem `digests.json` ou sem `accepted` (estado da 2.15.2 ou 2.16.0), a parte de aceites diz "nenhum aceite registrado". Seção "Respostas gravadas": cada entrada de `state.history` (gravada em `lib/progress-state.mjs:733-738`) cujo `event` é `answer`, `unblock`, `release`, `hold`, `refuse` ou `authorize`, com evento, passo ou passos, valor e data, na ordem do histórico, ou "nenhuma"; o texto de uma resposta `value` ou `rerun` aparece na seção dos briefs. Testes (nome com `E159 briefs`, exigido pelo critério): `E159 briefs: report lists the text appended by an answer and each recorded answer` (resposta `value` com `text` aplicada pela CLI a um passo `skip-manual`, depois `report` mostra o título, a data e o texto, e a linha da resposta), `E159 briefs: report lists a brief accepted with brief --accept and its date` (aceite via `accept`, `progress.test.mjs:1977`), e `E159 briefs: a state without accepted in digests.json reports no accepts`. Um teste confere que a saída não contém "dono", "owner" nem "person" fora do texto citado das respostas, e que `progress.json`, os briefs e `digests.json` têm os mesmos bytes antes e depois do `report`.

**AC3 (referência).** A seção "Final report" de `delegation-protocol.md:53-55` passa a mandar rodar `node <skill folder>/scripts/progress.mjs report <progress.json>` depois de a execução voltar `done` (ou ao parar de vez) e repassar a saída inteira, sem resumir nem cortar, acrescentando depois só o que o comando não sabe: o que aconteceu a cada passo externo e as pendências do rastreador (seção "Roadmap tracker", `delegation-protocol.md:49-51`). A frase sobre push (`delegation-protocol.md:55`) fica. O índice "Contents" não muda (o título da seção é o mesmo).

**Lista de seções do card, item por item.** Por passo status, tentativas, SHA e assunto: seção "Passos" (AC1). Commits de `base..HEAD` sem prefixo de passo: seção "Commits fora dos passos" (AC1). Briefs com texto ou aceite, com data: seção "Briefs que receberam texto ou aceite" (AC2). Entradas manuais abertas inteiras: seção "Entradas manuais abertas" (AC1). Notas com ressalva: fora, E163. Toda resposta gravada (REQ-014): seção "Respostas gravadas" (AC2). DP "Final report": AC3.

## Deixado para o plano

- Ordem das tarefas: o teste que falha primeiro (PGT), depois o comando em PG, depois DP; quantas tarefas e o nível de cada uma.
- A forma exata de escapar `plan.id` na expressão regular e o texto final de cada rótulo, dentro das regras acima.
- Regressões a rodar junto: `node --test plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs` inteiro (inclui os testes E158 de `digests.json`) e `node --test plugins/productivity-tools/skills/plan-coordinator/scripts/prose-budget.test.mjs`; o portão de testes é o G1.

```json data
{
  "schema": "spec/1",
  "id": "E159",
  "title": "Relatório final gerado pelo código",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dado um commit em base..HEAD que não é de nenhum passo, um passo cujo SHA tem outro assunto e entradas manuais abertas, quando report roda, então lista o commit, marca o passo e imprime as entradas inteiras. {verify: test; evidence: grep -c 'E159' plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs && node --test --test-name-pattern 'E159' plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dados briefs que receberam texto ou aceite e respostas gravadas, quando report roda, então lista cada brief com a data e cada resposta gravada (teste nomeado E159 briefs). {verify: test; evidence: grep -c 'E159 briefs' plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs && node --test --test-name-pattern 'E159 briefs' plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs}"
    },
    {
      "id": "AC3",
      "text": "Dada a referência de delegação, quando se procura o comando, então a seção do relatório final manda rodar progress.mjs report. {verify: test; evidence: grep -c 'progress.mjs report' plugins/productivity-tools/skills/plan-coordinator/references/delegation-protocol.md}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Onde o report registra e lê a data de um aceite de brief --accept, que hoje não fica gravada em lugar nenhum quando nenhum passo é anulado?",
      "decision": "brief --accept acrescenta { brief, step, at, voided } a uma lista accepted em briefs/digests.json; writeDigests preserva a lista, init grava sem ela, readDigests continua lendo só briefs.",
      "basis": "O arquivo lateral do E158 já é o registro dos briefs e é recriado por init; gravar no progress.json exigiria evento novo em lib/progress-state.mjs, que a fase A não toca (risco do card).",
      "alternative": "Derivar os aceites só das entradas card-changed do histórico, o que perde os aceites que não anulam nada; ou um arquivo novo em briefs/ que init --restart teria de apagar.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Como decidir que um commit de base..HEAD é de um passo?",
      "decision": "O assunto casa ^<plan.id escapado> T(\\d+): e o número é de um passo do estado; qualquer outro commit é listado como fora dos passos.",
      "basis": "É o prefixo que commit-step.mjs grava (commit-step.mjs:24 e :51) e o risco do card manda casar só o prefixo do id do plano e T<n>, testando os dois casos.",
      "alternative": "Casar só pelos SHAs gravados em steps, o que marcaria como alheios os commits de correção e de tentativas anteriores de um passo.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Em que repositório e com que base o report roda o git?",
      "decision": "Na raiz git da pasta do estado, como read (progress.mjs:518-519), com run.base como base; sem base ou sem git, a seção diz que os commits não foram conferidos e o comando sai 0.",
      "basis": "read já entrega essa raiz ao workflow, que commita nela; o report só lê e não deve falhar uma execução terminada.",
      "alternative": "Usar run.worktree quando presente, campo que init grava null e que o report não teria como conferir.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Qual o formato da saída do report?",
      "decision": "Texto em seções fixas, sem --json, saída 0 sempre que o estado é legível; a sessão repassa o texto inteiro.",
      "basis": "O card pede um comando que só imprime para ser repassado à pessoa; um JSON pediria tradução pela sessão, que é o que o card quer evitar.",
      "alternative": "Acrescentar --json como em show --current.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Quais entradas do histórico contam como resposta gravada (REQ-014)?",
      "decision": "answer, unblock, release, hold, refuse e authorize, com evento, passo, valor e data; o texto vem do título fixo anexado ao brief.",
      "basis": "São os eventos que o protocolo manda a sessão passar a partir do que a pessoa deu (delegation-protocol.md, seção Relaunch); o histórico não guarda texto (lib/progress-state.mjs:733-738).",
      "alternative": "Listar só os eventos answer, o que esconderia unblock e authorize dados pela sessão.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": [],
  "externalEffects": [],
  "removedTests": [],
  "edgeCases": [
    {
      "id": "C1",
      "input": "Estado com run.base null ou pasta fora de um repositório git.",
      "expected": "As seções de passos e commits dizem que o git não foi conferido e o motivo; as outras seções saem normalmente e o comando sai 0."
    },
    {
      "id": "C2",
      "input": "Passo com sha que o git não conhece (histórico reescrito).",
      "expected": "A linha do passo diz sha desconhecido do git, sem erro."
    },
    {
      "id": "C3",
      "input": "Estado da 2.15.2 sem briefs/digests.json, ou digests.json da 2.16.0 sem a lista accepted.",
      "expected": "A parte de aceites diz nenhum aceite registrado; os textos anexados aos briefs ainda aparecem."
    },
    {
      "id": "C4",
      "input": "Commit cujo assunto tem o prefixo do plano com um T<n> que não é passo do estado.",
      "expected": "Listado em Commits fora dos passos."
    },
    {
      "id": "C5",
      "input": "progress.json ilegível ou com outro schema.",
      "expected": "Mesmo tratamento dos outros comandos: saída 2 para ilegível, recusa state-schema com saída 1; nada é gravado."
    }
  ]
}
```
