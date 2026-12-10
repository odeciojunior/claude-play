# Spec E156 -- O commit de um passo nunca registra o SHA de um commit que não tem os arquivos dele

## Intenção

Hoje, quando nenhum arquivo declarado do passo está sujo e não existe commit com o prefixo do passo, `commit-step.mjs` devolve `HEAD` (`plugins/productivity-tools/skills/plan-coordinator/scripts/commit-step.mjs:117`) e o coordenador aceita a linha com `subject: null` e `committed: false` (`plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js:1647`). Assim um passo cujo caminho declarado nunca foi commitado (nome com marcador e arquivo real com outro nome, arquivo ignorado pelo `.gitignore`, arquivo não escrito) fica `pass` com o SHA de um commit alheio (SRC-07, achado 1; REQ-037). Esta entrega torna esse ramo estrito: caminho declarado sem rastro no índice nem no histórico vira `ok:false` com `stage: "files"`, e com todos os caminhos conhecidos do git o SHA devolvido passa a ser o do último commit que os tocou (REQ-038). O `coordinator.js` e `lib/progress-state.mjs` não mudam (REQ-034, REQ-045, DEC-006).

## Escopo

Dentro:

- `plugins/productivity-tools/skills/plan-coordinator/scripts/commit-step.mjs`: o ramo "nada sujo e sem commit do passo" de `run()` e o comentário de uso no topo (lista de stages).
- `plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs`: testes novos nomeados `E156: ...` e ajuste dos stubs do implementador dos testes do entregável 12 que hoje não escrevem os arquivos declarados.
- `plugins/productivity-tools/skills/plan-coordinator/references/delegation-protocol.md`: uma linha sobre o erro novo.

Fora:

- `coordinator.js` e `plugins/productivity-tools/lib/` (nenhum byte; o critério 3 confere `coordinator.js` e `lib/progress-state.mjs` contra a tag `productivity-tools--v2.15.2`).
- Recusar marcador ou curinga em `files` no check do plano (é o E157).
- Campo `foreign` na saída do script (rejeitado em SRC-07, seção 4).
- O modo `--dirty` (varredura) e o ramo com arquivos sujos, que já é estrito (`git add` falha em `stage: add`, SRC-07 achado 2).
- A pasta do roadmap: a branch de entrega não a edita.

O que não fazer: não mudar a forma da saída de sucesso (`{ok, sha, subject, committed}`), não criar commit vazio, não tratar como erro arquivo apagado por commit anterior, não subir versão, não rodar a suíte inteira em paralelo com o Windows (porta 48731).

## Desenho

**Critério 1 (caminho nunca commitado é erro; arquivos limpos dão o último commit que os tocou; o lote para no passo).** Em `run()` (`commit-step.mjs:103-118`), o ramo final (linha 117) só é alcançado quando não houve commit novo (`dirty` falso, linha 116 cobre o outro caso) e nenhum commit tem o prefixo do passo (linhas 112-115). Nesse ramo, para cada caminho de `files`, na ordem: `git ls-files --literal-pathspecs -- <caminho>` (via `onFiles`, linha 105, que já passa `LITERAL` da linha 101); se vazio, `git log -1 --format=%H --literal-pathspecs -- <caminho>`; se também vazio, o caminho não tem rastro e o script lança erro com `stage: "files"` (decisão R1, R2). Com todos os caminhos conhecidos, uma chamada `git log -1 --format=%H -- <files...>` com `--literal-pathspecs` dá o SHA devolvido, no lugar de `rev-parse HEAD`; `subject: null` e `committed: false` ficam como estão, então `coordinator.js:1647` aceita a linha sem mudança. O ramo de commit próprio encontrado (linhas 112-115) não muda: a conferência só roda no ramo que hoje devolve `HEAD`. Arquivo apagado por um commit anterior não está no índice mas aparece no `git log` (o commit que o apagou), então não é erro e o SHA é o desse commit. O erro sai pelo mesmo caminho dos outros: no modo de um passo, `failureOf` (linha 120) e `print(..., 1)` (linhas 170-175); no lote, `runBatch` (linhas 139-148) grava `failed = {n, stage: "files", error}`, para no passo e não roda os seguintes, aplica só os eventos recebidos mais os commits já feitos (linha 149), e o coordenador devolve `error` com "the commit of step T<n> failed at stage files: ..." (`coordinator.js:1658-1661`), que já aceita qualquer texto de stage. A mensagem (R3) nomeia o caminho e diz a saída: o arquivo tem outro nome, está ignorado ou não foi escrito; criar ou commitar no caminho declarado e relançar; nome com marcador pede corrigir o plano e `init --restart`. Como `failureOf` guarda os últimos 400 caracteres (`ERROR_CAP`, linha 18) e o coordenador também corta em 400 (`tailOf(..., 400)`), o caminho entra cortado a 120 caracteres e a mensagem inteira cabe em 400. O comentário de topo (linha 5) passa a listar `files` entre os stages. Testes novos em `flow.test.mjs`, junto aos do E72 (depois da linha 959), usando os auxiliares `commitStep`, `put`, `commitAll`, `headSha`, `countCommits` (linhas 889-897) e, para o lote, `runBatch`, `batchStep`, `batchLoad` (linhas 962-976): `E156: a declared path that was never committed is an error, not HEAD` (caminho `out/result_<YYYYMMDD>.txt` declarado, arquivo real `out/result_20261210.txt` não rastreado: exit 1, `ok:false`, `stage` `files`, erro cita o caminho, nenhum commit novo); `E156: a declared file that is ignored is an error` (`.gitignore` com o nome, arquivo no disco); `E156: clean tracked files give the last commit that touched them` (commit à mão do arquivo, depois outro commit de arquivo alheio: o SHA é o do primeiro, diferente de `HEAD`); `E156: a file deleted by an earlier commit is not an error` (commit, `git rm`, commit: `ok:true`, SHA do commit que apagou); `E156: the batch stops at the step whose path was never committed` (lote de três passos, o segundo com caminho sem rastro: `commits` só com o primeiro, `failed` `{n:2, stage:"files"}`, terceiro não commitado, só o evento de commit do primeiro no estado); `E156: the run stops at the step whose declared file was never written, naming the path` (fluxo completo com `makeSim`, o stub do T1 devolve `DONE` sem escrever: `status` `error`, erro casa `at stage files` e o caminho, nenhum `sha` no estado). No Windows `<` e `>` não existem em nome de arquivo, mas o caminho com marcador só é declarado, nunca escrito, então o teste roda nas duas plataformas.

**Critério 2 (regressão de E72 e E127).** Os dois testes `E72 AC2` (`flow.test.mjs:910` e `:1101`) commitam à mão e logo pedem o commit do passo: o último commit que tocou os arquivos é o próprio `HEAD`, então continuam verdes sem mudança; o mesmo vale para `E72: a commit that only quotes the step subject in its body...` (linha 933). Os testes do E127 com caminho inexistente (`src/nope.mjs`, linhas 1030 e 1048; linha 1372) têm outro arquivo sujo no mesmo passo e falham em `stage: add` antes do ramo novo, como hoje. `E96 C7` (linha 1088) e os de `--dirty` (linhas 1608-1660) não passam pelo ramo novo. O risco do card está nos testes do entregável 12: os stubs das linhas 613, 635, 651 e 660 devolvem `DONE` sem escrever os arquivos declarados, e os de 612 e 659 esperam `done` com commits por passo; depois do E156 eles parariam em `stage: files`. Os quatro stubs passam a escrever os arquivos do passo lidos do estado, no modelo do stub de `E83 AC3` (linhas 1266-1268), sem mudar o nome nem as asserções desses testes. Nenhum teste é removido.

**Critério 3 (coordinator.js e lib/progress-state.mjs iguais à tag).** Nenhum dos três arquivos tocados está em `coordinator.js` nem em `plugins/productivity-tools/lib/`; o script continua importando de `lib/plan-digest.mjs` (`commit-step.mjs:15`) só o que já importa. Como `lib/` não muda, não é preciso rodar `embed.mjs`.

**Linha no delegation-protocol.md.** No item `error` de "Relay each stop" (`references/delegation-protocol.md:21`), uma frase: um erro "failed at stage files" nomeia um caminho declarado que nunca foi commitado; a pessoa cria ou commita o arquivo nesse caminho e relança, ou, se o nome tem marcador, corrige o plano e roda `init --restart`. Essa referência é citada no `SKILL.md` depois de "After the workflow returns", fora do orçamento de prosa (SRC-07, achado 10).

## Fica para o plano

- A ordem dos testes que falham primeiro e a divisão em passos (script, testes, stubs do E12, referência).
- O texto exato da mensagem de erro, dentro dos limites de R3.
- Medir o tempo do arquivo de testes antes e depois; os portões G1, G2, G4, G6 e G9 da definição de pronto.

```json data
{
  "schema": "spec/1",
  "id": "E156",
  "title": "O commit de um passo nunca registra o SHA de um commit que não tem os arquivos dele",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dado um passo cujo caminho declarado nunca foi commitado (marcador, outro nome ou ignorado), quando o commit do passo roda, então sai com ok false e stage files; com arquivos limpos já commitados devolve o último commit que os tocou; o lote para no passo (testes nomeados E156). {verify: test; evidence: grep -c 'E156' plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs && node --test --test-name-pattern 'E156' plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dados os casos de commit que já existem, quando os testes deles no fluxo rodam (entregáveis 72 e 127 de roadmaps anteriores), então continuam verdes, incluídos os dois do AC2 do 72. {verify: test; evidence: grep -c '[E]72 AC2' plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs && node --test --test-name-pattern '[E]72|[E]127' plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs}"
    },
    {
      "id": "AC3",
      "text": "Dada a entrega, quando se compara coordinator.js e lib/progress-state.mjs com a tag da 2.15.2, então não mudaram (SRC-07, critério de sucesso 3). {verify: test; evidence: node -e \"const o=require('child_process').execFileSync('git',['diff','--name-only','productivity-tools--v2.15.2','--','plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js','plugins/productivity-tools/lib/progress-state.mjs']).toString();console.log(o?o:'coordinator.js e progress-state.mjs sem mudanca');process.exit(o?1:0)\"}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Como decidir que um caminho declarado nunca foi commitado?",
      "decision": "Só no ramo que hoje devolve HEAD: para cada caminho, git ls-files e, se vazio, git log -1 --format=%H, os dois com --literal-pathspecs; vazio nos dois é erro com stage files.",
      "basis": "SRC-07 (E156, Mudança) define a regra sem rastro no índice nem no histórico; ela fecha o caso ignorado, que a regra existe no disco ou no índice deixava verde, e poupa arquivo apagado por commit anterior (risco do card). O literal segue commit-step.mjs:100-101.",
      "alternative": "Recusar o caminho que não existe no disco nem no índice.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Uma chamada git por caminho ou uma só para todos os caminhos na conferência?",
      "decision": "Uma chamada ls-files por caminho, e git log só para o caminho que ls-files não conhece; o SHA final vem de uma única chamada git log -1 sobre todos os arquivos.",
      "basis": "Com pastas e formas diferentes de caminho (./a, dir/), casar a saída de um ls-files único com cada caminho declarado exigiria normalizar caminhos; os passos têm poucos arquivos e o ramo só roda quando nada está sujo.",
      "alternative": "Um único git ls-files com todos os caminhos e casamento da saída com a lista declarada.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Como a mensagem de erro cabe no corte de 400 caracteres sem perder o caminho nem a saída para a pessoa?",
      "decision": "Mensagem em inglês, como as outras do script, com o primeiro caminho sem rastro cortado a 120 caracteres, seguido da causa provável e da saída (criar ou commitar no caminho declarado e relançar; marcador no nome pede corrigir o plano e init --restart), no total até 400 caracteres.",
      "basis": "failureOf guarda os últimos 400 caracteres (commit-step.mjs:18 e :120) e o coordenador corta de novo em 400 (coordinator.js:1661); um caminho longo no fim apagaria o começo, então o comprimento é limitado na origem. O risco do card pede que a mensagem nomeie o caminho e diga o que fazer.",
      "alternative": "Listar todos os caminhos sem rastro, sem limite de tamanho.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "O que fazer com os testes do entregável 12 cujos stubs não escrevem os arquivos declarados?",
      "decision": "Os stubs das linhas 613, 635, 651 e 660 de flow.test.mjs passam a escrever os arquivos do passo lidos do estado, como o stub de E83 AC3; nomes e asserções ficam iguais e nenhum teste é removido.",
      "basis": "Risco do card e SRC-07: os stubs simulavam um implementador que não escreve nada, o que depois do E156 é justamente o caso de erro; o objeto de cada teste (blocos do apply, leitura em fatias) não depende disso.",
      "alternative": "Passar --commits none nesses testes para pular os commits.",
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
      "input": "Arquivo declarado apagado por um commit anterior e ausente do índice.",
      "expected": "Não é erro: ok true, subject null, committed false e o SHA do commit que o apagou."
    },
    {
      "id": "C2",
      "input": "Arquivo declarado existe no disco mas está no .gitignore e nunca foi commitado.",
      "expected": "ok false, stage files, exit 1, a mensagem nomeia o caminho; nenhum commit novo."
    },
    {
      "id": "C3",
      "input": "Caminho declarado com marcador (out/result_<YYYYMMDD>.txt) e arquivo real com outro nome, não rastreado.",
      "expected": "ok false, stage files, a mensagem nomeia o caminho declarado e diz que nome com marcador pede corrigir o plano e init --restart."
    },
    {
      "id": "C4",
      "input": "Arquivos limpos commitados à mão sob outro assunto, seguidos de um commit posterior que não os toca.",
      "expected": "ok true com o SHA do commit à mão, não HEAD; subject null, committed false."
    },
    {
      "id": "C5",
      "input": "Lote de três passos em que o segundo declara um caminho sem rastro.",
      "expected": "O primeiro é commitado com seu evento, failed é {n:2, stage:files}, o terceiro não roda e o coordenador para em error nomeando T2."
    }
  ]
}
```
