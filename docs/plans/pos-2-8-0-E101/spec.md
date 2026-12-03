# Spec E101 -- Patch das lacunas do fecho

## Intenção

Fechar, num patch 2.10.2 do productivity-tools, as três lacunas que o fecho da 2.10.0 deixou registradas (REQ-114, REQ-115, REQ-116): o `run.json` commitado leva caminho local em `outPath`, o `add-decision --act` duplica a ruling que a 2.9.0 gravou sem marca (cortada ou escrita depois de uma linha marcada) e a varredura de `pt-evidence` segue link. O desenho é o da DEC-063; a publicação segue a DEC-064.

## Escopo

Dentro:
- `plugins/productivity-tools/scripts/run-record.mjs` e `run-record.test.mjs`.
- `plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.mjs` e `roadmap.test.mjs`.
- `plugins/productivity-tools/scripts/capture.mjs` e `capture.test.mjs`.
- Documentação que ficaria falsa: a frase do `--act` em `plugins/productivity-tools/skills/roadmap-tracker/references/events/18-executor-decision.md:8`, a frase do E90 e três limites conhecidos da nota `docs/releases/2026-12-03-productivity-tools-2.10.0.md` (linhas 34, 89, 90 e 93) e a linha 31 do `README.md` na publicação.

Fora:
- `roadmap-release.js`, `roadmap-release-agy.py`, `coordinator.js`, `plugins/productivity-tools/lib/` e `agents/` (DEC-063; a DEC-064 exige diff vazio neles em 42ccd19..candidato).
- O ramo `--task-prefix` do prune (`capture.mjs:244-253`, que filtra por `Dirent.isDirectory()`/`isFile()`, falsos para link) e `walkStats` do `list` (`capture.mjs:275-293`, só lê).
- As demais pendências do executor no `state.md` (prep não atômico, CMD_CAP, reuso pós-merge).

O que não fazer: não reabrir o desenho da DEC-063; não apagar teste; não criar `t.skip` novo; não pôr caminho de perfil de usuário nem nome de outro projeto em teste, fixture ou doc (repositório público); não rodar o CLI agy; nada pago.

## Desenho

**AC1 (outPath fora do run.json).** Em `run-record.mjs:106-108` o `approve` já apaga `log` de cada gate de `run.prep.baseline.gates`; passa a apagar também `outPath`, mantendo `outSha` (hash, não caminho). O prep local é gravado à parte pelo comando `prep` (`run-record.mjs:79-87`) com o payload inteiro, então segue com `outPath`. Nenhum consumidor lê `outPath` do baseline: o único leitor no workflow é `removedFloor` (`roadmap-release.js:3265`), que usa `gateResult(g.m, name)` da medida do branch (`roadmap-release.js:3277-3282`), não `BASE` (`roadmap-release.js:2123`). O teste existente `E86: approve writes run.json without the log path...` (`run-record.test.mjs:167-180`) tem o `outPath` no gate `unit` esperado no run.json; a expectativa `clean` passa a tirá-lo, e a conferência do arquivo de prep (linha 178) continua exigindo `local` inteiro. Teste renomeado para citar E101 e `outPath`; nenhum teste removido.

**AC2 (ruling cortada da 2.9.0).** Em `roadmap.mjs:1331-1335`, no ramo com `--act`, depois da busca exata, um terceiro casamento por corte, só entre as linhas sem marca de `mine` (executor, mesma entrega, qualquer status). Com `cut(s)` = posição de `lastIndexOf(' [...] ')` em `withPeriod(stripScope(s))`: casa quando o `base` novo e a linha têm corte, os sufixos a partir do corte são iguais (mesmo `[...] texto completo em <fonte>.` de `fitCell`, `roadmap-release.js:951-963`), o corpo novo tem pelo menos 40 caracteres, é prefixo do corpo antigo e termina em fronteira de palavra (R1). Casou: `{ id, existing: true }` sem escrever, pelo mesmo caminho de `dup` (`roadmap.mjs:1336-1340`). A busca da linha pendente marcada (`roadmap.mjs:1343`) fica como está.

Casos em que o reconhecimento por prefixo engole uma decisão diferente (aceitos pela DEC-063, com o piso e o sufixo como freio):
- Duas rulings diferentes da mesma entrega, ambas cortadas para a mesma fonte, com os mesmos primeiros N caracteres, N maior ou igual ao corpo novo (por exemplo "Manter o formato X da tabela Y porque A" e "... porque B" divergindo depois do corte): a segunda devolve a DEC da primeira.
- A ruling revisada na spec depois que a 2.9.0 a gravou, com a edição depois do ponto de corte: a revisão não ganha DEC nova nem reescreve a linha antiga.
- Uma linha sem marca escrita à mão ou por `add-decision` sem `--act` que tenha por acaso o formato `<corpo> [...] texto completo em <fonte>`: é tratada como linha da 2.9.0.
- A linha antiga já substituída ou rejeitada: o casamento devolve o id dela, como já acontece hoje com texto igual.
Não casam: outra entrega, outra fonte ou outro idioma no sufixo, corpo novo abaixo de 40 caracteres, corpo novo que não é prefixo em fronteira de palavra, linha marcada, ruling sem corte, e corpo novo mais longo que o antigo (o corte só encolhe com a marca; se a célula crescer, a DEC se repete, como antes).

**AC3 (linha sem marca em qualquer posição).** Em `roadmap.mjs:1333-1334` sai o recorte `mine.slice(0, first)`: a busca por mesmo texto vale para toda linha sem marca da entrega, antes ou depois da primeira marcada; o comentário da linha 1332 é reescrito. O teste `E90 AC3: o ato vale por entrega...` (`roadmap.test.mjs:1216-1235`) espera hoje DEC nova em `--act R2.a_b-c` depois da linha sem marca DEC-004 de mesmo texto (linhas 1223-1224); passa a esperar `{ id: 'DEC-004', existing: true }`, que é o AC3. Testes novos do E101 no fim do bloco E97 (`roadmap.test.mjs:1237-1279`), com `addLegacy`, `addAct` e `snapshot`: AC2 grava uma linha sem marca no formato de corte da 2.9.0 e confere `existing: true`, `changed: []` e bytes iguais; mais um teste com os casos que não casam (piso, sufixo diferente, linha marcada, fronteira de palavra).

**AC4 (varredura não segue link).** Em `capture.mjs:414` `statSync` vira `lstatSync`; um filho com `isSymbolicLink()` é pulado: não desce, não apaga, não entra em `removed`. No Windows, `lstat` de junção também responde `isSymbolicLink()`. A raiz continua lida por `readdirSync(root)` (`capture.mjs:407`), então uma raiz que é link segue funcionando (DEC-063). O `statSync(dir)` da linha 410 só alcança pastas de verdade depois da mudança. O comentário de `sweepReview` (`capture.mjs:423`) que diz que `sweep` segue link é corrigido. Teste novo perto dos testes E96 (`capture.test.mjs:1361-1432`): link de pasta criado com `fs.symlinkSync(outside, <pt-evidence>/<nome>, 'junction')` (junção no Windows sem privilégio, link de pasta no Linux, onde o tipo é ignorado), com arquivo velho dentro de `outside`; roda `prune --older-than 1` e `prune --task-prefix` (os dois chamam `sweep`, `capture.mjs:221` e `capture.mjs:257`), e confere que o arquivo de fora e o link continuam e que `removed`/`swept` não os citam.

**AC5 (publicação 2.10.2).** Fora do código: a publicação roda sob a DEC-064 (G1 no Windows, G2 a G6, checker, diff vazio nos arquivos protegidos, revisão final opus high, varredura de conteúdo pessoal, volta 2.10.3) e a conferência do cache 2.10.2 vai para o `log.md` do roadmap. A subida de versão em `plugin.json` e no `README.md:26` é feita na branch de publicação (DEC-042), não neste branch. Documentação (R5): a nota 2.10.0 ganha uma seção final "2.10.2" com as três correções, e cada limite conhecido corrigido e a frase do E90 (linha 34) recebem "Corrigido na 2.10.2 (E101)." sem apagar o texto; `18-executor-decision.md:8` passa a dizer que a linha sem marca de mesmo texto é devolvida em qualquer posição e que a ruling cortada da 2.9.0 é reconhecida pelo sufixo e pelo prefixo de pelo menos 40 caracteres; `README.md:31` ganha a menção à 2.10.2 apontando para a seção nova.

Gates por card: G10 (`node tools/gate/linux-run.mjs`, DEC-037), G2 e G5 (`docs/plans/pos-2-8-0-pre-merge-gates.json`). Sem `release.config.json` neste roadmap e sem teste removido, então `removedTests` fica vazio.

## Fica para o plano

- Ordem das três fatias (cada uma entregável sozinha) e o nome exato dos testes novos.
- O texto exato da seção 2.10.2 e das notas "Corrigido na 2.10.2".
- Conferir no G10 que a contagem de testes pulados no container não muda (DEC-059: 8).

```json data
{
  "schema": "spec/1",
  "id": "E101",
  "title": "Patch das lacunas do fecho",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dado um prep com outPath nos gates do baseline, quando run-record approve grava o run.json, então o run.json sai sem outPath e o prep local o mantém {verify: test; evidence: node --test plugins/productivity-tools/scripts/run-record.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dada uma ruling longa gravada sem marca e cortada pela 2.9.0, quando add-decision --act a recebe de novo, então responde que já existe sem mudar bytes {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs}"
    },
    {
      "id": "AC3",
      "text": "Dada uma linha sem marca escrita depois de uma marcada da mesma entrega, quando add-decision --act recebe o mesmo texto, então responde que já existe {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs}"
    },
    {
      "id": "AC4",
      "text": "Dado um link de pasta dentro de pt-evidence que aponta para fora, quando a varredura roda, então nada fora é apagado {verify: test; evidence: node --test plugins/productivity-tools/scripts/capture.test.mjs}"
    },
    {
      "id": "AC5",
      "text": "Dado o candidato 2.10.2, quando publicado sob a DEC-064, então o cache do plugin mostra a versão nova {verify: human; evidence: delegado (opus) autoriza pela DEC-064; conferência no log.md do roadmap}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "O casamento por prefixo da ruling cortada exige fronteira de palavra?",
      "decision": "Sim: o corpo novo, com pelo menos 40 caracteres, só casa se o corpo antigo terminar logo depois dele ou continuar com espaço.",
      "basis": "fitCell corta na última palavra que cabe (roadmap-release.js:957-961); a fronteira estreita os casos de engolir decisão diferente sem mudar o desenho da DEC-063.",
      "alternative": "Prefixo de string puro, como a DEC-063 descreve literalmente.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Contra quais linhas o casamento por corte é tentado?",
      "decision": "Só linhas sem marca do executor na mesma entrega, em qualquer status, e só quando a ruling nova também tem corte.",
      "basis": "A 2.9.0 gravava rulings sem marca; uma linha marcada já casa pelo texto exato com a marca, e uma ruling sem corte não tem por que casar por prefixo.",
      "alternative": "Tentar o prefixo também contra linhas marcadas de outro ato.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "O approve tira outSha junto com outPath do run.json?",
      "decision": "Não: tira só outPath (e log, como já fazia); outSha fica.",
      "basis": "REQ-114 trata de caminho local; outSha é um hash sem dado local, e a DEC-063 nomeia só outPath.",
      "alternative": "Tirar outPath e outSha.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "O teste da varredura cobre também link de arquivo?",
      "decision": "Não: o teste usa só link de pasta criado como junção, que o Windows cria sem privilégio; o código pula qualquer link (pasta, junção ou arquivo).",
      "basis": "Link de arquivo exige t.skip no Windows sem privilégio (capture.test.mjs:1362-1364), e um pulo novo mudaria a contagem que a DEC-059 aceitou; o AC4 pede link de pasta.",
      "alternative": "Teste com link de arquivo e t.skip quando o sistema recusa.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Como corrigir a documentação que fica falsa na 2.10.2?",
      "decision": "Seção final 2.10.2 na nota 2.10.0, com 'Corrigido na 2.10.2 (E101).' nos limites e na frase do E90 sem apagar texto; 18-executor-decision.md reescrito na frase do --act; README.md:31 aponta para a seção na branch de publicação.",
      "basis": "A nota do dono pede só a documentação que ficar falsa (nota 2.10.0, README); a nota 2.10.0 continua verdadeira para a 2.10.0 se o texto antigo fica e a correção é anotada.",
      "alternative": "Uma nota nova docs/releases/2026-12-03-productivity-tools-2.10.2.md.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "O resultado do add-decision diz quando o casamento foi por corte?",
      "decision": "Não: devolve o mesmo { id, existing: true } do casamento exato.",
      "basis": "O roadmap-release.js lê esse resultado e não pode mudar (DEC-063); um campo novo não teria leitor e mudaria o contrato do CLI.",
      "alternative": "Acrescentar matched: 'prefix' ao resultado.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": [],
  "externalEffects": [
    {
      "id": "X1",
      "what": "Push atômico de main, da tag anotada productivity-tools--v2.10.2 e da branch volta/productivity-tools-2.10.3, sob a DEC-064.",
      "target": "remoto origin do marketplace claude-play (GitHub)"
    },
    {
      "id": "X2",
      "what": "Atualizar o marketplace e o plugin no ambiente local e conferir o cache 2.10.2.",
      "target": "cache local de plugins do Claude Code"
    }
  ],
  "edgeCases": [
    {
      "id": "C1",
      "input": "Ruling cortada cujo corpo novo tem menos de 40 caracteres e é prefixo de uma linha sem marca da 2.9.0.",
      "expected": "Não casa por corte; sem texto exato igual, grava DEC nova."
    },
    {
      "id": "C2",
      "input": "Ruling cortada com o mesmo corpo de uma linha sem marca, mas com outra fonte no sufixo.",
      "expected": "Não casa; grava DEC nova."
    },
    {
      "id": "C3",
      "input": "Corpo novo é prefixo do antigo só no meio de uma palavra.",
      "expected": "Não casa (R1)."
    },
    {
      "id": "C4",
      "input": "Junção dentro de pt-evidence apontando para pasta fora com arquivos velhos, prune --older-than ou --task-prefix.",
      "expected": "Nada fora é apagado; o link fica e não aparece em removed nem em swept."
    },
    {
      "id": "C5",
      "input": "A própria pasta pt-evidence é um link.",
      "expected": "A varredura lê a raiz pelo link e apaga os arquivos velhos dela, como antes."
    }
  ],
  "removedTests": []
}
```
