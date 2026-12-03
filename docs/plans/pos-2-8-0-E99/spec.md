# Spec E99 -- O executor não repete gate sobre árvore já medida

## Intenção

O `roadmap-release.js` mede os gates duas vezes por card no caminho normal. A segunda medida, depois do merge, cai sobre uma árvore que só difere da medida no branch pelos arquivos de registro que o próprio workflow commita. Ele também mede a base antecipadamente em todo run e em toda retomada, mesmo quando o `run-record` já guarda essa medida para o mesmo commit e os mesmos gates (SRC-11; REQ-109; DEC-031). Este card corta essas duas rodadas e mantém a regra de segurança: em qualquer dúvida (árvore diferente, merge-fix, conflito, retomada, medida ausente, leitura que falhou), o executor mede de novo. A igualdade de árvore é decidida por script (`pre-merge.mjs reuse`), não pelo texto de um agente.

## Escopo

- Dentro:
  - peça 1: o postMerge pula os gates quando a árvore do merge é igual à medida no branch e não houve merge-fix;
  - peça 2: a medida antecipada consulta o `run-record baseline` antes de medir;
  - peça 3: a lacuna agy registrada no README do plugin (REQ-101).
- Fora:
  - porte ao agy (DEC-004);
  - `coordinator.js` e a lib embutida nele (DEC-042);
  - gravar o prep depois do último merge de um run (pendência já registrada no README, E86);
  - o modo Agent, que já usa `pre-merge.mjs reuse` à mão e cuja saída sem a opção nova não muda.
- O que não fazer:
  - não tirar do `.js` nada que já existe;
  - não encurtar comentários nem textos existentes para ganhar folga (DEC-023, DEC-041);
  - não subir a trava de 286.500 (DEC-046);
  - não reusar medida nos caminhos de retomada;
  - não aceitar uma linha do script que não confira campo a campo.

## Orçamento do `roadmap-release.js`

Medido em `ed527bc`: 285.044 caracteres LF. O planejador mede de novo antes da primeira tarefa. O teto do card é 450 (DEC-041). A reserva, de 286.500 − 285.044 − 450 = 1.006, serve primeiro este card (DEC-045, DEC-046). O limite duro é o arquivo em no máximo 286.500 (`discovery-slices.test.mjs:122-125`), sem nova subida.

Orçamento por peça:

- peça 1, no máximo 520: função de reuso, parâmetro do postMerge e chamada no merge novo;
- peça 2, no máximo 330: texto do passo no prompt antecipado, uso do `recorded` e campo no schema; mover o `const RR` custa 0;
- peça 3: 0 no `.js`.

A projeção é de cerca de 850, que cabe em 450 mais no máximo 400 da reserva. A lógica que cabe em script vai para os scripts que o `.js` já chama (`pre-merge.mjs`, `run-record.mjs`), e o crescimento deles não conta no teto.

Ordem de corte, se a medida passar de 850:

1. compactar só as linhas novas deste card, sem mudar comportamento;
2. levar o texto do passo de baseline, igual nos dois prompts (`roadmap-release.js:2101` e o novo), para uma constante usada pelos dois, sem tirar nada do arquivo;
3. se o arquivo ainda passar de 286.500, a peça 2 sai do card com o AC3 aberto e volta ao delegado (R8). A peça 1 é o ganho maior: uma rodada do G1 por card.

## Design

**Critério 1 (merge de árvore igual, sem merge-fix, não lança o agente de gates e registra a árvore).** O postMerge (`roadmap-release.js:2395-2421`) mede sempre no laço da linha 2399. A medida verde do branch fica em `out.brM` (`roadmap-release.js:3280`). Depois dela, `persistReviews` commita o log de revisão no branch (`roadmap-release.js:3312-3315`), e `validatedHead` passa a ser esse commit de registro. No alvo, `persistMergeRisks` e `persistMergeEffects` (`roadmap-release.js:2369-2390`) commitam só `AP.reviews`. Os dois arquivos de registro do card são `<dir>reviews.md` e `<dir>run.json` (`roadmap-release.js:1157-1160`). Por isso a árvore do merge nunca é idêntica à árvore medida, e a comparação estrita do `reuse` atual (`pre-merge.mjs:272-277`) nunca reusaria (R1).

O `pre-merge.mjs reuse` ganha a opção `--record-dir <dir>`. Ela é opcional: `FLAGS` e `parseArgs` (`pre-merge.mjs:25-29`, `48-60`) passam a aceitar uma opção não obrigatória. Com ela, o script:

- compara as entradas de `git ls-tree -r` dos dois commits sem as linhas de exatamente `<dir>reviews.md` e `<dir>run.json`, o mesmo conjunto que o `treeKey` do `run-record.mjs:44-52` já ignora para dizer que a árvore é a mesma;
- imprime também `merge` e `validated` (os SHAs completos resolvidos) e `ignored` (os caminhos ignorados que diferem).

Sem a opção, a saída e o código de saída ficam como hoje.

No `.js`, uma função nova, dentro do bloco do entregável, faz o seguinte:

1. roda pelo script-runner (`runPrompt` e `S_RUN`, `roadmap-release.js:1797-1799`; rótulo `${E}:merge-reuse`, haiku, low) o comando `node "<pluginRoot>/scripts/pre-merge.mjs" reuse --repo <INTWT> --merge <firstExp> --validated <out.brM.headSha> --record-dir <AP.dir>`;
2. aceita a linha só com as condições de R3;
3. devolve um `g` no formato de `gates()` (`roadmap-release.js:2163-2173`): `m` igual a `out.brM` com `headSha` igual a `firstExp`, `ok: true` e `summary` começando por `reused: tree <mergeTree> = measured <out.brM.headSha>`, seguido de `gateSummary` (`roadmap-release.js:757`).

O postMerge ganha um quinto parâmetro, a medida reusada. Na volta `k === 0`, se ela existir, toma o lugar da chamada de `gates`. O resto (`refreshBaseline`, `lastGood`, docs) segue igual, e o `summary` chega a `out.merge.gates` pelo retorno da linha 2477. Esse é o registro da árvore. Só o merge novo (`roadmap-release.js:3402`) passa o parâmetro, e só com `mg.conflicts === 0` (R2).

O teste fica em `merge.test.mjs` com o `exec` do fixture (`merge.test.mjs:204`). O `E1:merge-reuse` responde `exit 0` com a linha conferida. O teste afirma que nenhum rótulo `E1:merge-gates` foi lançado e que `out.merge.gates` traz a árvore.

**Critério 2 (árvore diferente ou merge-fix mede como antes).** Qualquer um destes casos faz o postMerge medir pelo laço atual:

- saída 1 do script (árvore diferente, inclusive um caminho fora dos dois arquivos de registro);
- saída 2;
- linha que não confere;
- `out.brM` ausente;
- `firstExp` vazio;
- conflito;
- `allPass` reprovado.

Um merge-fix só acontece depois de uma medida reprovada, e a volta `k >= 1` sempre mede (`roadmap-release.js:2400-2419`). Os caminhos de retomada também sempre medem: `finish-merge` em `roadmap-release.js:2565`, que pode ter merge-fix depois do merge, e branch já mergeado em `roadmap-release.js:3372`. Os testes de `merge.test.mjs` cobrem:

- `reuse: false`, com `exit 1`;
- linha com `merge` de outro SHA;
- stdout que não é JSON;
- merge com conflito, em que o rótulo `merge-reuse` nem é lançado;
- retomada `finish-merge`, também sem `merge-reuse`.

Nos casos que medem, `E1:merge-gates1` aparece como hoje. Em `pre-merge.test.mjs`, ao lado do teste atual (`pre-merge.test.mjs:433-451`), entram três casos:

- `--record-dir` reusa quando só os dois arquivos de registro diferem;
- não reusa quando muda `spec.md` do mesmo diretório ou qualquer arquivo fora dele;
- a saída sem a opção não muda.

**Critério 3 (medida antecipada usa o run-record baseline do mesmo commit e dos mesmos gates).** A medida antecipada (`roadmap-release.js:1903-1925`) mede sempre. O preflight já consulta `run-record.mjs baseline` (`roadmap-release.js:2101`, `2107-2109`), mas é pulado quando a medida antecipada existe (`roadmap-release.js:2094`). No passo 3 do prompt antecipado entra, depois do setup e da leitura de `clean` e `headSha`, o mesmo passo do preflight: rodar `node "<RR>" baseline "<A.repo>" <PRE_TARGET> <GATES_KEY>`. Se ele imprimir JSON, o agente devolve essa saída literal em `recorded` e pula só a medida dos gates. A instalação continua (R9).

O `S_EARLY` (`roadmap-release.js:1752`) ganha `recorded: STR`. No bloco da linha 1917, com `r.recorded`, `EARLY` passa a ser `recordedBaseline(r.recorded, fullRef(r.headSha), GATES_KEY, GATES)` (`roadmap-release.js:1180-1183`). Essa função já confere `targetHead`, `gatesKey` e a validade da medida. Um registro recusado deixa `EARLY` nulo e segue o caminho atual (R6). Sem `recorded`, nada muda.

O `const RR` (`roadmap-release.js:1965`) sobe para antes do bloco antecipado, porque `GATES_KEY` já existe na linha 1671 (R7). Antes da discovery não há nomes de branch. Por isso o `run-record.mjs baseline` passa a aceitar zero pares `branch:dir` (`run-record.mjs:147`) e então lê só o prep do diretório git comum (`run-record.mjs:121-141`, R5). `run-record.test.mjs` ganha esse caso ao lado do atual (`run-record.test.mjs:94-106`).

Em `flow.test.mjs`, junto aos testes da medida antecipada (`flow.test.mjs:6664-6725`), entram três casos:

- `recorded` com o prep do mesmo `headSha` e do mesmo `GATES_KEY`: os gates não são medidos (sem `preflight:reread-g*`), o preflight recebe o texto de pulo e a base do run é a gravada;
- `recorded` de outro `gatesKey`: `EARLY` fica nulo e o preflight faz o passo de baseline;
- o prompt antecipado traz o comando `baseline` com o `GATES_KEY`.

**Critério 4 (README cita a lacuna agy).** Em `plugins/productivity-tools/README.md`, seção Open gaps (`README.md:85-106`), entra uma linha no formato das outras. Ela diz que, no agy, `roadmap-release-agy.py` ainda mede os gates depois de todo merge, porque não chama `pre-merge.mjs reuse --record-dir`, e que sua medida da base não consulta o `run-record baseline` antes de medir (E99); essa metade do par não foi portada (DEC-004). O delegado (opus) confere e cita no `log.md` do roadmap.

**Gates do card:** G10 por `node tools/gate/linux-run.mjs` (DEC-037), mais G2 e G5. O G5 fica inalterado porque nenhuma lib embutida muda.

## Deixado para o plano

- A forma exata da comparação no `pre-merge.mjs`: `ls-tree -r` filtrado ou `diff-tree -r --no-renames --name-only`. O requisito é que um rename para dentro ou para fora dos dois caminhos conte como diferença.
- O nome da função de reuso no `.js` e a forma de ler o JSON do stdout. O `parseCli` (`roadmap-release.js:1063-1068`) aceita só `tool: 'roadmap'`.
- Testes existentes que conferem a lista exata de rótulos e passam a ver `E1:merge-reuse`: ajustar a asserção, sem apagar teste. Conferir também a resposta padrão do fixture `flow-exec.mjs` para um rótulo de script-runner desconhecido, que deve levar a medir.
- A medida do arquivo antes da primeira tarefa e depois de cada tarefa que toca o `.js`, com a sobra devolvida à reserva.

```json data
{
  "schema": "spec/1",
  "id": "E99",
  "title": "O executor não repete gate sobre árvore já medida",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dado um merge de árvore igual à validada e sem merge-fix, quando o postMerge roda, então não lança o agente de gates e registra a árvore {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/merge.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dada uma árvore diferente ou um merge-fix, quando o postMerge roda, então mede como antes {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/merge.test.mjs}"
    },
    {
      "id": "AC3",
      "text": "Dado um run-record baseline do mesmo commit e dos mesmos gates, quando a medida antecipada começaria, então ele é usado {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    },
    {
      "id": "AC4",
      "text": "Dado o README do productivity-tools, quando lido depois do merge, então a seção Open gaps cita a lacuna agy deste card {verify: human; evidence: delegado (opus) confere plugins/productivity-tools/README.md e cita no log.md do roadmap}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Contra qual árvore o merge é comparado, se o branch ganha o commit do log de revisão depois da medida?",
      "decision": "Comparar a árvore de firstExp (HEAD esperado depois do merge) com a do commit medido (out.brM.headSha), por pre-merge.mjs reuse com a opção nova --record-dir, que ignora só <dir>reviews.md e <dir>run.json do card; qualquer outra diferença manda medir.",
      "basis": "persistReviews commita depois da medida (roadmap-release.js:3312-3315), e os commits de merge no alvo tocam só AP.reviews (2369-2390); com igualdade estrita o reuso nunca acontece. O treeKey do run-record.mjs (44-52) já ignora esses dois arquivos para dizer que a árvore é a mesma. Vai além da DEC-031 (reusa com árvore igual à validada): aqui a árvore pode diferir nos dois arquivos de registro, que o workflow escreve depois da medida.",
      "alternative": "Igualdade estrita com validatedHead, que nunca reusa no caminho normal e deixa o card sem ganho.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "contract",
      "contradicts": "DEC-031"
    },
    {
      "id": "R2",
      "question": "Em quais caminhos do postMerge o reuso vale?",
      "decision": "Só no merge novo (roadmap-release.js:3402), na volta k === 0 e com zero conflitos; as retomadas finish-merge (2565) e branch já mergeado (3372) sempre medem.",
      "basis": "Nas retomadas pode haver merge-fix depois do merge e out.brM pode faltar; na dúvida mede de novo (nota do dono).",
      "alternative": "Reusar também no caminho de branch já mergeado quando a árvore confere.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Como o .js confia numa linha copiada pelo script-runner?",
      "decision": "Aceita só exit 0 e JSON com tool pre-merge, command reuse, reuse true, merge igual a firstExp, validated igual a out.brM.headSha, mergeTree e validatedTree de 40 hex, e com out.brM ainda aprovado por allPass contra mergeFloor(BASE, out.brM, out.removedN); qualquer outra coisa mede.",
      "basis": "O eco dos dois SHAs prende a linha a esta chamada; allPass repete o julgamento que a medida pós-merge faria sobre a mesma medida (roadmap-release.js:282, 317, 2399).",
      "alternative": "Nonce ou assinatura na linha, que custa mais caracteres no .js sem ganho sobre o eco dos SHAs.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Onde a árvore reusada fica registrada?",
      "decision": "No summary da medida reusada, \"reused: tree <mergeTree> = measured <sha>\", que chega a out.merge.gates pelo retorno do postMerge.",
      "basis": "Usa o campo que já carrega o resultado dos gates do merge, sem texto novo de log nem arquivo novo.",
      "alternative": "Linha de log() separada ou seção no reviews.md.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Como a medida antecipada consulta o run-record antes da discovery, sem nomes de branch?",
      "decision": "run-record.mjs baseline passa a aceitar zero pares branch:dir e, nesse caso, lê só o prep do diretório git comum.",
      "basis": "O prep é por gatesKey e confere targetHead (run-record.mjs:121-141); GATES_KEY existe antes da medida antecipada (roadmap-release.js:1671).",
      "alternative": "Mover a medida antecipada para depois da discovery, o que tira o sentido dela.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "O que acontece quando a medida antecipada recebe um registro que recordedBaseline recusa?",
      "decision": "EARLY fica nulo e o run segue o caminho atual do preflight, que repete o passo de baseline e trata o registro como já trata hoje (roadmap-release.js:2107-2109).",
      "basis": "Nunca usa uma medida recusada e não acrescenta uma segunda chamada de medida no .js.",
      "alternative": "Medir na hora com uma segunda chamada antecipada, que custa caracteres no .js.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R7",
      "question": "Como a medida antecipada acessa o caminho do run-record.mjs, declarado depois dela?",
      "decision": "Subir o const RR (roadmap-release.js:1965) para antes do bloco antecipado, sem mudar o texto.",
      "basis": "Custa 0 caracteres e não tira nada do arquivo (DEC-023); pluginRootOf e A já existem nesse ponto.",
      "alternative": "Repetir o caminho por extenso no prompt antecipado.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R8",
      "question": "Qual peça sai primeiro se o .js não couber?",
      "decision": "Depois de compactar as linhas novas e compartilhar o texto do passo de baseline, sai a peça 2, com o AC3 aberto e retorno ao delegado; a peça 1 fica.",
      "basis": "A peça 1 corta uma rodada do G1 por card; a peça 2 corta uma por run extra ou retomada (SRC-11). O teto é 450 mais a reserva de 1.006, com trava de 286.500 (DEC-041, DEC-045, DEC-046).",
      "alternative": "Cortar a peça 1 e manter a 2.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R9",
      "question": "Com registro aceito na medida antecipada, o que ainda roda?",
      "decision": "O setup do ambiente, clean, headSha e a instalação continuam; só a medida dos gates é pulada, como no passo 4 do preflight (roadmap-release.js:2101).",
      "basis": "Com EARLY presente o preflight pula setup e baseline (roadmap-release.js:2094, 2100); sem o setup na medida antecipada, nenhum passo do run o faria.",
      "alternative": "Pular também setup e instalação.",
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
      "input": "Merge cuja árvore difere da medida só em <dir>reviews.md e <dir>run.json do card.",
      "expected": "Reusa a medida do branch e registra as duas árvores no summary."
    },
    {
      "id": "C2",
      "input": "Merge cuja árvore difere também em <dir>spec.md, ou num arquivo renomeado para dentro ou para fora dos dois caminhos de registro.",
      "expected": "pre-merge.mjs reuse sai 1 e o postMerge mede."
    },
    {
      "id": "C3",
      "input": "Script-runner devolve stdout vazio, JSON com merge de outro SHA, ou exit 2.",
      "expected": "O postMerge mede como antes."
    },
    {
      "id": "C4",
      "input": "Merge com conflitos resolvidos.",
      "expected": "O rótulo merge-reuse não é lançado e o postMerge mede."
    },
    {
      "id": "C5",
      "input": "Prep gravado com o mesmo targetHead e outro gatesKey.",
      "expected": "run-record.mjs baseline sai 1, a medida antecipada mede como hoje."
    }
  ]
}
```
