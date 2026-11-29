# Spec E56 -- Evidência de aceite é um comando só

## Intenção

Uma evidência executável escrita como `<cmd A> e <cmd B>` passa hoje pelo spec-tool e pelo plan-tool, e o shell entrega "e", "<cmd B>" e o resto como argumentos de `<cmd A>`. Se `<cmd A>` ignora os argumentos a mais e sai com 0, o workflow conta o critério como verde sem ter rodado `<cmd B>` (issue #33, SRC-09). Esta entrega fecha o buraco nos três pontos que o card pede (REQ-003, REQ-004, REQ-005): o `spec-tool check` recusa o conector em prosa, o agente de evidências do roadmap-release é instruído a não rodar e a devolver exit diferente de 0 para uma linha que não é um único comando, e a referência de formato diz que vários comandos vão unidos por `&&`. O plan-tool passa a recusar o mesmo conector nas linhas de evidência que não copiam a marca da spec (R7). Também registra a paridade agy (REQ-041) e fixa o teto de tamanho desta entrega no `roadmap-release.js` (REQ-040, DEC-006, DEC-015).

## Escopo

Dentro:
- `plugins/productivity-tools/scripts/spec-tool.mjs`: a função exportada `proseConnector` e uma checagem nova na validação de `acceptance` (hoje nas linhas 191-217 de `checkSpec`), logo depois de `parseVerifyTag` (linha 209).
- `plugins/productivity-tools/scripts/spec-tool.test.mjs`: testes da checagem nova, perto do teste "invalid verify tag -> acceptance-tag-invalid" (linha 183), com o helper `find` (linha 106).
- `plugins/productivity-tools/scripts/plan-tool.mjs`: a checagem das linhas de evidência no laço de `evidenceOk` (linhas 446-454), importando `proseConnector` de `./spec-tool.mjs` (que já é importado na linha 11).
- `plugins/productivity-tools/scripts/plan-tool.test.mjs`: testes da linha de caso de borda com conector e do `spec-invalid` que carrega `evidence-connector`, perto de "evidence-kind-differs and evidence-command-differs" (linha 467).
- `plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js`: o passo 3 do prompt de `runEvidence` (linha 3167).
- `plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs`: um teste novo junto de "I1: a plan row \"AC1: text\" is run as AC1 ..." (linha 959), com `exec`, `card`, `both` e `planAc` (linha 957).
- `plugins/productivity-tools/skills/roadmap-planner/references/formats.md`: o parágrafo "Acceptance verification tag" (linha 262).

Fora:
- `plugins/productivity-tools/lib/roadmap-format.mjs` e, por consequência, o embed no `check-roadmap.mjs`, a cópia vendorizada e o G5 (R3).
- A `parseVerifyTag` própria do `roadmap-release.js` (linha 347): não é alinhada com a de lib (R3).
- `roadmap-release-agy.py`: não muda (R5).
- A regra `evidence-command-differs` do plan-tool (linhas 465-472): continua obrigando a linha de AC do plano a repetir a marca da spec. Ela não cobre as linhas de casos de borda e de efeitos externos, que levam comando livre; essas recebem a checagem de R7.
- O checker do roadmap (`check-roadmap.mjs`): um card com conector continua sem aviso no tracker; quem o acusa é o `spec-tool check` da spec que copia o card, e a correção é no card (ver AC1).
- Separadores de shell `;`, `||` e `|`: não são conectores em prosa e ficam fora do REQ-003; o `formats.md` só passa a dizer que `;` não une comandos de evidência.

O que não fazer:
- Não aceitar lista de comandos na evidência: só um comando, com vários unidos por `&&` (REQ-005 e critério 3 do card).
- Não deixar o agente de evidências separar os comandos por conta própria, nem recusar uma linha unida por `&&`.
- Não tocar em `lib/` (o G5 deve continuar em dia sem novo embed).
- Não passar do teto de tamanho de R6.

## Design

**Critério AC1 (o spec-tool acusa o conector).** Em `spec-tool.mjs`, a função exportada `proseConnector(evidence)` devolve o conector achado ou `null` (R1). Ela tira um par de crases que envolva a evidência inteira (como a `parseVerifyTag` do `roadmap-release.js`, linha 359, faz antes de despachar) e percorre o texto como um shell simples: fora de aspas simples, `\` escapa o caractere seguinte (então `\"` não abre nem fecha aspas); aspas simples, aspas duplas e crases internas delimitam trechos ignorados. No texto que sobra, separado por espaços, acusa o primeiro token que não seja o primeiro nem o último e que seja `and`, `or` ou `ou` sem diferenciar maiúsculas, `e` só em minúscula, ou `+`. Em `checkSpec`, para cada critério cuja marca é válida e cujo `kind` está em `EXECUTABLE_KINDS` (importado de `lib/roadmap-format.mjs`, que já o exporta, sem mudar a lib), um conector achado vira o erro `evidence-connector`, com `ref` no id do critério. A mensagem diz o conector, que o segundo comando não rodaria, que comandos vão unidos por `&&`, que um conector que é argumento vai entre aspas (`'or'`, `'+'`) e que, se a marca vem do card, a correção é no card da estratégia. A spec não tem saída sozinha: mudar só a marca dela dá `acceptance-tag-differs` (`spec-tool.mjs`, linhas 245-247), e a carga do roadmap-release compara a marca com a do card (`roadmap-release.js`, linha 1212). É erro, não aviso (R2), então `check` sai com 1. O `plan-tool check --spec` roda o mesmo `checkSpec` (`plan-tool.mjs`, linhas 342-345), então o erro chega ao plan-tool como `spec-invalid`, com `evidence-connector` em `inner`. Testes novos em `spec-tool.test.mjs`: `node --test a.test.mjs e node --test b.test.mjs` dá `evidence-connector` em AC1; o mesmo com `and`, `AND`, `Or` e `+`; `node --test a.test.mjs && node --test b.test.mjs` não dá o erro; `node -e "console.log('a e b')"`, `node -e "console.log(\"a and b\")"` e ``echo `printf 'a or b'` `` não dão o erro; `grep -e x f` (`-e` não é conector) e `node x.mjs E y` (`E` maiúsculo) não dão o erro; e `{verify: human; evidence: dono e revisor confirmam}` não dá o erro, porque `human` não é executável. Em `plan-tool.test.mjs`, uma spec com conector numa marca dá `spec-invalid` com `evidence-connector` em `inner`.

**Linhas de evidência livres do plano (R7).** No laço de `evidenceOk` do `plan-tool.mjs` (linhas 446-454), cada linha com `command` string e `kind` executável cujo `proseConnector` não é `null` dá o erro `evidence-connector`, com `ref` no `ac` da linha e a mesma orientação da spec (sem a parte do card). Isso cobre as linhas de casos de borda e de efeitos externos, que levam comando livre (`plan-tool.mjs`, linhas 476-477) e que o roadmap-release roda (`roadmap-release.js`, linha 3152) e o agy roda direto por `sh`. Nas linhas de AC o erro só repete o da spec. Teste novo em `plan-tool.test.mjs`: uma linha `C1` com `node --test a.test.mjs and node --test b.test.mjs` dá `evidence-connector` em C1, e a mesma linha com `&&` não dá.

**Critério AC2 (a instrução manda devolver exit diferente de 0).** O prompt de `runEvidence` já leva o `RULE_TMP` (`roadmap-release.js`, linha 2014, pelo `Cs()` da linha 3162 e o `COMMON_SLIM`), que manda um comando simples por chamada e proíbe encadear com `&&` ou `;`. No passo 3 (linha 3167), depois de "copying ac and command verbatim from its line", entra uma frase fixa, presente em toda chamada (R4). Ela diz para rodar cada linha exatamente como está, sem ler prosa nela. Uma linha unida por `&&` é uma linha só e roda inteira, numa chamada, como exceção à regra do comando simples. Uma linha que não é um único comando de shell (dois comandos unidos por uma palavra como "and" ou "e") não é rodada e volta com exit 2 e o motivo em `log`. O laço que lê os resultados não muda: exit 2 já vira o problema "criterion ACn: ... exited 2" e conta como falha. O teste novo em `flow.test.mjs` monta card e plano com a evidência `npm test -- a e npm test -- b` (o plano repete a marca do card, como exige a checagem de lacunas na linha 404). Ele confere que o prompt de `E1:evidence1` traz a linha `AC1: npm test -- a e npm test -- b` literal e casa com `/not one shell command/i`, `/\bexit 2\b/` e `/&&[^\n]*(one line|single line|in one call)/i` (a exceção do `&&`). O teste da linha 959 (`/verbatim/i`) continua passando.

**Critério AC3 (a referência diz que os comandos vão unidos por &&).** Em `formats.md`, linha 262, o parêntese de `test`, `smoke` e `integration` ("evidence is an exact command that exits 0 only if the criterion holds") ganha: vários comandos vão unidos por `&&`, nunca por `;` nem por uma palavra como `and` ou `e`; o `spec-tool check` e o `plan-tool check` recusam a palavra com `evidence-connector`, e um conector que é argumento vai entre aspas. A verificação é humana, citada no log do roadmap no fecho do E56.

**Paridade agy (REQ-041).** Nada pendente (R5). O caminho agy carrega a spec pelo mesmo `spec-tool check` (`load_spec`, `roadmap-release-agy.py`, linhas 1208-1209), como o js (comando montado em `roadmap-release.js`, linha 2628, e veredito em `checkSpecLoad`, linha 1222), e o plano pelo mesmo `plan-tool check`, então as recusas de AC1 e de R7 valem para os dois caminhos. A instrução de AC2 não tem equivalente no agy: `run_evidence` (linha 1706) roda cada comando por `sh(...)`, sem agente. O fecho do E56 no tracker repete "paridade agy: coberta pelas checagens de spec e plano; sem agente de evidências no agy" na evidência.

**Tamanho (REQ-040).** Medido hoje no worktree (`35c6993`, com o E55 integrado): 276.370 caracteres LF, folga de 8.130 até a trava de 284.500 da DEC-006, conferida por `discovery-slices.test.mjs` (linha 122) no G1. Só AC2 toca o arquivo; a frase com a exceção do `&&` foi medida em cerca de 263 caracteres. O teto do E56 está em R6, aprovado na revisão da spec (DEC-015).

## Deixado para o plano

- A redação exata em inglês da frase do prompt e das mensagens de `evidence-connector`, desde que casem com as expressões regulares acima.
- A forma do card e do plano no teste de `flow.test.mjs` (helpers existentes ou um card montado no próprio teste).
- A divisão em tarefas: são sete arquivos, então o plano separa ao menos spec-tool, plan-tool e roadmap-release com `formats.md`.
- Medir o tamanho LF depois da tarefa que muda o `roadmap-release.js` e registrar no relato. Passar de 300 caracteres de acréscimo pede enxugar a redação; passar de 360 volta ao delegado (R6).

```json data
{
  "schema": "spec/1",
  "id": "E56",
  "title": "Evidência de aceite é um comando só",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dada uma evidência executável com dois comandos unidos por conector em prosa, quando a spec é checada, então a ferramenta acusa o problema {verify: test; evidence: node --test plugins/productivity-tools/scripts/spec-tool.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dada uma evidência que não é um único comando, quando o agente de evidências é lançado, então a instrução manda devolver exit diferente de 0 {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    },
    {
      "id": "AC3",
      "text": "Dada a referência de formato, quando lida, então diz que vários comandos de evidência são unidos por && {verify: human; evidence: plugins/productivity-tools/skills/roadmap-planner/references/formats.md revisada, citada no log do roadmap}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Onde e como a checagem acha o conector em prosa?",
      "decision": "Em scripts/spec-tool.mjs, numa função exportada proseConnector chamada em checkSpec para os kinds de EXECUTABLE_KINDS: tira um par de crases que envolva a evidência; fora de aspas simples, \\ escapa o caractere seguinte; aspas simples, duplas e crases internas delimitam trechos ignorados; acusa o primeiro token, nem primeiro nem último, igual a and, or ou ou sem diferenciar maiúsculas, e em minúscula, ou +, com o código evidence-connector. A mensagem pede && ou aspas no conector que é argumento e, se a marca vem do card, a correção no card da estratégia. O plan-tool check --spec recebe o erro como spec-invalid, porque roda o mesmo checkSpec (plan-tool.mjs:342-345).",
      "basis": "Issue #33 (lista de conectores e 'fora de aspas'); REQ-003 pede a acusação na checagem da spec; o spec-tool é o ponto que o spec-author, o spec-writer, o plan-tool e os dois caminhos do roadmap-release rodam (roadmap-release.js:2628 e 1222, roadmap-release-agy.py:1208-1209). 'E' maiúsculo fica de fora por ser argumento plausível e prosa improvável no meio da linha. Falsos positivos aceitos, todos contornáveis com aspas: grep -w or f, expr 1 + 2, find . -exec cmd {} +; o revisor mediu 0 marcas executáveis existentes afetadas.",
      "alternative": "Pôr a detecção dentro da parseVerifyTag de lib/roadmap-format.mjs, que também a levaria ao check-roadmap.mjs, ao embed do G5 e à cópia vendorizada.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "O conector em prosa é aviso ou erro, e o que acontece com specs já escritas?",
      "decision": "Erro (check sai com 1), sem exceção para specs antigas: uma spec já escrita com conector passa a falhar no check e na carga do roadmap-release, e a correção é reescrever a evidência com && no card da estratégia e depois na spec.",
      "basis": "Um aviso não impede o falso verde que a issue #33 descreve, e o plan-tool obriga o plano a copiar a marca da spec. Nenhuma marca executável deste roadmap nem dos planos em docs/plans tem conector (busca feita e medida pelo revisor), então a recusa não trava entregáveis daqui.",
      "alternative": "Só avisar (warning, check sai com 0), para não travar specs já aprovadas de outros projetos.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "A parseVerifyTag própria do roadmap-release.js é alinhada com a de lib, e a lib muda?",
      "decision": "Não às duas: a detecção fica fora de qualquer parseVerifyTag, a de lib e a do roadmap-release.js (usada pelo agy via pure) seguem como estão, e lib/roadmap-format.mjs não muda, então não há embed novo, o G5 segue em dia e o E56 não entra na série de arquivo com o E61 e o E68 no check-roadmap.mjs.",
      "basis": "As duas diferem em pontos de que os chamadores dependem (lastIndexOf contra indexOf, crases tiradas, formato {invalid} contra {problem}, roadmap-release.js:1210 e 2247 e roadmap-release-agy.py:1038); alinhar custaria mais de mil caracteres LF num arquivo com folga de 8.130 e reabriria o risco de embed do card, sem ser necessário para REQ-003 a REQ-005.",
      "alternative": "Embutir a parseVerifyTag de lib no roadmap-release.js e pôr nela a detecção, integrando em série com o E61 e o E68.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Como o agente de evidências trata uma linha que não é um único comando?",
      "decision": "Frase fixa no passo 3 do prompt de runEvidence, em toda chamada: rodar a linha como está, sem ler prosa; uma linha unida por && é uma linha só e roda inteira, numa chamada, como exceção à regra do comando simples do RULE_TMP; uma linha que não é um único comando de shell não roda e volta com exit 2 e o motivo no log. O laço de resultados não muda.",
      "basis": "REQ-004 e a sugestão 2 da issue #33. O RULE_TMP (roadmap-release.js:2014, no prompt pelo Cs() da linha 3162) proíbe encadear com && ou ;, e sem a exceção o agente poderia devolver exit 2 para uma evidência correta ou separá-la. Exit 2 já é tratado como falha pelo código existente.",
      "alternative": "Detectar o conector no roadmap-release.js antes de despachar e marcar o critério como falho sem agente.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Qual a paridade agy do E56?",
      "decision": "Nada pendente: as recusas de AC1 e de R7 valem também no agy, que carrega a spec pelo mesmo spec-tool check e o plano pelo mesmo plan-tool check, e a instrução de AC2 não se aplica, porque o run_evidence do agy roda o comando por shell, sem agente. roadmap-release-agy.py não muda.",
      "basis": "REQ-041 pede registrar portado ou pendente; roadmap-release-agy.py:1208-1209 (load_spec pelo spec-tool) e :1706 (run_evidence por sh); com R7 as linhas livres do plano também são recusadas antes de chegar ao sh.",
      "alternative": "Registrar como pendente com a issue #33 para o E63 e fazer o agy recusar a linha com conector antes do sh.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "Qual o teto de tamanho que as tarefas do E56 podem usar no roadmap-release.js?",
      "decision": "Acréscimo de no máximo 300 caracteres LF sobre os 276.370 medidos em 35c6993: o arquivo fica em até 276.670 caracteres LF depois do E56. Passar de 360 (teto + 20%, arquivo acima de 276.730) volta ao delegado. O teto não sobe por ajustes de redação: se não couber, enxuga-se a frase e, persistindo, o caso volta ao delegado.",
      "basis": "DEC-015 e DEC-006 pedem o teto na spec, aprovado na revisão da rodada 1. Só a frase de R4 entra no arquivo, medida em cerca de 263 caracteres com a exceção do &&; 300 deixa 7.830 até 284.500 para o E57 a E59.",
      "alternative": "Teto de 600 caracteres, mais folgado para a redação e mais apertado para o E59 ampliado.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R7",
      "question": "As linhas de evidência de casos de borda e de efeitos externos do plano, que levam comando livre, também são checadas?",
      "decision": "Sim: o plan-tool importa proseConnector de ./spec-tool.mjs e, no laço de evidenceOk (plan-tool.mjs:446-454), recusa com evidence-connector toda linha de kind executável cujo command tem conector, sem tocar em lib.",
      "basis": "evidence-command-differs só amarra as linhas de AC à marca da spec; as de casos de borda e efeitos externos são livres (plan-tool.mjs:476-477), o roadmap-release as roda (roadmap-release.js:3152) e o agy as roda direto por sh, com o mesmo falso verde da issue #33. O plan-tool já importa do spec-tool (linha 11), então o custo é pequeno e fecha a lacuna nos dois caminhos.",
      "alternative": "Registrar a lacuna como pendente com a issue #33 para o E63.",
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
      "input": "Marca {verify: test; evidence: node --test a.test.mjs e node --test b.test.mjs}, ou a mesma com AND, Or ou +.",
      "expected": "spec-tool check sai com 1 e um erro evidence-connector em AC1 que cita o conector, pede && ou aspas e diz que, vindo do card, a correção é no card da estratégia; plan-tool check --spec dá spec-invalid com evidence-connector em inner."
    },
    {
      "id": "C2",
      "input": "Evidência node -e \"console.log('a e b')\", node -e \"console.log(\\\"a and b\\\")\", echo `printf 'a or b'`, grep -e x f ou node x.mjs E y.",
      "expected": "Sem evidence-connector: o conector está entre aspas ou crases, -e não é conector e E maiúsculo não é conector."
    },
    {
      "id": "C3",
      "input": "Marca {verify: human; evidence: dono e revisor confirmam}.",
      "expected": "Sem evidence-connector, porque human não é kind executável."
    },
    {
      "id": "C4",
      "input": "Evidência node --test a.test.mjs && node --test b.test.mjs.",
      "expected": "Aceita pelo spec-tool e pelo plan-tool; o prompt do agente de evidências manda rodá-la inteira, numa chamada."
    },
    {
      "id": "C5",
      "input": "Linha de evidência C1 do plano, de caso de borda, com node --test a.test.mjs and node --test b.test.mjs.",
      "expected": "plan-tool check dá evidence-connector em C1; a mesma linha com && passa."
    }
  ]
}
```
