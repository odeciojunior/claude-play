# Spec E61 -- Evidência do tracker dentro do limite

## Intenção

O `close-from-state` e o `integrate` do `roadmap-tracker` gravam a evidência na coluna Evidência do painel (`state.md`) e numa linha do `log.md`. Hoje gravam SHAs de 40 caracteres, repetem o mesmo commit quando ele aparece curto e longo e nunca resumem, então um plano com vários commits ou o SHA de integração somado à célula passa do limite de 300 caracteres (`limits.cellChars`) e o checker recusa a escrita com `cell-limit` (issue #37, ocorrida duas vezes no roadmap pós-2.6.0). A DEC-014 manda limitar a evidência por construção: SHAs de 12 hex sem repetição e, perto do limite, um resumo que cita a lista completa. REQ-015 e REQ-055 são os requisitos.

## Escopo

Dentro:
- `plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.mjs`: abreviação a 12 hex no `close-from-state` e no `integrate`; união de evidência sem repetir o mesmo commit (`mergeEvidence`); compactação com resumo que cita o arquivo de estado quando a célula ou a linha do log passaria do limite.
- `plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs`: testes dos quatro critérios e ajuste das asserções existentes do `close-from-state` que esperam o SHA de 40 caracteres na célula.

Fora:
- `plugins/productivity-tools/lib/roadmap-format.mjs` (`shasIn`) e `plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs`: não mudam (R1). O E56 e o E68 mexem nesses arquivos; o E61 não entra na série deles.
- Os SHAs que o `set-status` recebe por `--evidence` continuam como o usuário escreveu (R2); só ganham a união sem repetição.
- Mudar `limits.cellChars` ou o formato do painel.

O que não fazer:
- Não reescrever células de outros entregáveis nem SHAs que já cabem.
- Não esconder num marcador um SHA que o arquivo citado não contém; SHAs sem arquivo que os prove só são encurtados (R5).
- Não tocar no `roadmap-release.js`, no `coordinator.js` nem na cópia vendorizada do checker; o G5 deve continuar em dia sem rodar o embed.

## Design

**AC1 (fecho com mais commits do que cabem).** Em `closeFromState` (`roadmap.mjs`, hoje linhas 660 a 671), os SHAs de `effective` continuam conferidos com `git.commitExists` na forma completa, e depois passam a minúsculas e a 12 hex. Uma função local nova, `fitEvidence(ctx, existing, refs, shas, covered)`, monta a célula: tenta `mergeEvidence(existing, [...refs, ...shas])`; se o resultado passar de `ctx.roadmap.config.limits.cellChars` (R7), primeiro encurta para 12 hex os SHAs de 13 a 40 hex já presentes na célula (R6); se ainda passar, resume. O resumo só põe no marcador SHAs que estão comprovadamente no arquivo citado (`covered`: um mapa arquivo -> SHAs completos lidos dele); no fecho, `covered` é o `stateRef` com os SHAs do estado atual. As pontas (R4) nunca entram no marcador: o fecho as calcula com uma chamada `git merge-base --independent <shas>` (via `spawnSync`, como a linha 632 já faz), o que acerta mesmo quando `effectiveSteps` (linhas 594 a 607) põe um passo de substituição (`replacedBy`, `lib/progress-state.mjs` linhas 640 a 660) na posição do original. O marcador é `+K SHAs em \`<stateRef>\`` (em inglês `+K SHAs in \`<stateRef>\``, por `ctx.lang`), e com ele o `stateRef` não é repetido como item avulso. O resumo só é permitido quando o `stateRef` fica dentro do repositório (o caminho relativo da linha 661 não começa por `..`) e o git não o ignora (`git check-ignore -q` sai diferente de 0); o arquivo ainda não precisa estar commitado, porque o evento 14 (`references/events/14-plan-coordinator.md`) roda o fecho logo depois do coordinator, antes do commit que leva `state.md`, `log.md` e o estado juntos (R3). Fora dessas condições vale o R5. A mesma função, com `existing` vazio, monta a lista passada a `logRow` para a linha do log, que então não recusa por `cell-too-long`. O fecho grava o entregável como `on-branch` sem recusa.

**AC2 (integrate perto do limite).** Em `integrate` (`roadmap.mjs`, hoje linhas 817 a 857), o `--sha` (aceito com 7 a 40 hex pela linha 822) é passado a minúsculas e cortado a 12 hex quando for mais longo, depois das conferências de existência e ancestralidade (linhas 822 a 825, que não mudam). A linha 841 troca `mergeEvidence(row.cells[2], [sha])` por `fitEvidence`: encurta os SHAs longos da célula se for preciso e, se ainda passar, resume. No integrate, `covered` vem dos arquivos de estado citados na célula: o caminho de cada marcador anterior e cada item entre crases terminado em `.json` que, lido a partir da raiz do repositório, é rastreado (`git ls-files --error-unmatch`) e tem `schema === PROGRESS_CONTRACT.schema`; dele saem os SHAs dos passos. Um SHA da célula só entra no marcador de um arquivo se algum SHA desse arquivo começa por ele; `plan.md`, caminhos de teste e outros itens não contam como lista. Cada arquivo tem seu próprio marcador (com peças, os SHAs da peça A ficam sob o estado da peça A), e a contagem de um marcador anterior só é somada com SHAs do mesmo arquivo. O SHA de integração e as pontas entre os SHAs da célula (`git merge-base --independent`) ficam sempre na célula; SHAs que nenhum arquivo citado contém (por exemplo um commit de correção posto por `set-status --evidence`) só podem ser encurtados. Se, feito isso, não couber, o integrate recusa com `cell-too-long` sem gravar nada (R5). A linha do log do integrate leva o SHA de 12 hex. Assim o comando não falha por `cell-limit` e o SHA de integração aparece.

**AC3 (curto e longo do mesmo commit).** `mergeEvidence` (`roadmap.mjs`, linha 371) deixa de comparar só por substring: extrai os SHAs da célula com `shasIn` e não acrescenta um SHA novo quando um SHA existente começa por ele ou ele começa por um existente; os itens que não são SHA seguem a comparação atual. Como `mergeEvidence` serve `set-status`, `close-from-state` e `integrate`, a união sem repetição vale nos três. O commit aparece uma vez.

**AC4 (20 commits, fecho e integrate, checker).** A soma das três peças cobre o caso: o fecho com 20 SHAs distintos grava célula e linha do log com o marcador citando o `progress.json` e dentro de 300 caracteres; o integrate seguinte acha os SHAs mantidos na célula, aplica a mesma conferência de ancestralidade de hoje (linha 838: todo SHA existente da célula é ancestral de `main` ou `origin/main`) e promove o entregável a `integrated`. O `commitWrites` roda o checker antes de gravar, então `cell-limit`, `integrated-no-sha` e `not-integrated` (`check-roadmap.mjs` linhas 794, 845 e 1132) seguem valendo sem mudança no checker. O teste monta um repositório temporário com 20 commits e um `progress.json` com 20 passos `pass`, commita o estado, roda `close-from-state`, faz o merge em `main`, roda `integrate` e confere comprimento das células, presença do caminho do estado e o status final. Testes de apoio, todos em `roadmap.test.mjs`: estado com `replacedBy` cujo passo novo é a ponta (a ponta fica na célula); cenário de um SHA de correção acrescentado por `set-status` antes do integrate (ele fica fora do marcador e, se não couber, o integrate recusa com `cell-too-long` sem gravar); célula cujo único item não SHA é `plan.md` (nada é resumido); duas peças com estados diferentes (dois marcadores, cada SHA sob o seu); `stateRef` ignorado pelo git ou fora do repositório (fecho sem resumo e, se não couber, recusa).

## Deixado para o plano

- Ajustar as asserções do teste `AC5: close-from-state closes a completed plan from the JSON` (`roadmap.test.mjs`, linhas 1438 e 1441) para o prefixo de 12 hex; nenhum teste é removido.
- Como gerar os 20 passos e o passo com `replacedBy` no teste (mutar `state.steps` do `completedState` ou montar passos sintéticos) e a ordem das tarefas.
- O nome exato e a assinatura de `fitEvidence` e se ela é exportada para teste unitário além dos testes pela CLI.
- Conferir se `references/events/03-integration.md` ou `events/16-release-integrated.md` descrevem o formato da evidência; se descrevem, ajustar a frase ao SHA de 12 hex e ao marcador.
- Rodar só `node --test plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs` e `check-roadmap.test.mjs` durante o trabalho; G1, G2 e G5 ficam para antes de integrar.

```json data
{
  "schema": "spec/1",
  "id": "E61",
  "title": "Evidência do tracker dentro do limite",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dado um estado concluído com mais commits do que cabem numa célula, quando o fecho roda, então ele grava o entregável sem recusar {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dado um painel perto do limite de célula, quando o integrate roda com o SHA, então não falha por cell-limit e o SHA de integração aparece {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs}"
    },
    {
      "id": "AC3",
      "text": "Dados o SHA curto e o longo do mesmo commit, quando a evidência é unida, então ele aparece uma vez {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs}"
    },
    {
      "id": "AC4",
      "text": "Dado um fecho com 20 commits seguido de integrate, quando o tracker grava e o checker roda, então a célula e a linha do log ficam dentro do limite, citam a lista completa e o integrate promove o entregável preservando a checagem de ancestralidade {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "A compactação da evidência mora em roadmap.mjs ou também muda shasIn da lib e o check-roadmap.mjs?",
      "decision": "Só em roadmap.mjs; shasIn já aceita SHAs de 7 a 40 hex e o checker já confere cell-limit, integrated-no-sha e not-integrated, então lib e checker não mudam.",
      "basis": "Os quatro critérios se cumprem do lado de quem grava; o risco do card aponta colisão com E56 e E68 em lib/roadmap-format.mjs e check-roadmap.mjs, e ficar fora deles mantém o G5 em dia sem embed.",
      "alternative": "Ensinar o checker a resolver a lista no arquivo citado e alterar shasIn para deduplicar por prefixo.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Onde abreviar os SHAs a 12 hex?",
      "decision": "Nas entradas do close-from-state e do integrate; mergeEvidence ganha a união por prefixo para todos os chamadores, mas set-status grava os SHAs de --evidence como vieram.",
      "basis": "DEC-014 e o card nomeiam o fecho pelo estado e o integrate; abreviar no set-status muda saída de um comando fora do card e quebra asserções existentes sem ganho para os critérios. Limite aceito: shasIn só reconhece hex minúsculo entre crases, então um SHA em maiúsculas gravado por set-status não é visto como SHA nem deduplicado; o close-from-state e o integrate gravam sempre em minúsculas.",
      "alternative": "Abreviar dentro de mergeEvidence para todos os comandos.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Qual arquivo a célula resumida cita como lista completa dos commits?",
      "decision": "O progress.json do coordinator já citado como stateRef pelo close-from-state, que guarda o SHA de cada passo. No fecho, o resumo só é permitido com o stateRef dentro do repositório e não ignorado pelo git (git check-ignore); no integrate, o arquivo citado precisa ser rastreado (git ls-files --error-unmatch) e ter schema igual a PROGRESS_CONTRACT.schema. Fora disso vale o R5.",
      "basis": "DEC-014 permite citar o estado ou o log; o estado já existe, já é citado na célula e contém todos os SHAs, sem arquivo novo. Exigir arquivo rastreado já no fecho tornaria o AC1 impossível no uso normal, porque o evento 14 do tracker roda o fecho logo depois do coordinator e antes do commit que leva o estado; exigir que não seja ignorado e esteja no repositório garante que ele entra nesse commit, e o integrate, que vem depois do merge, confere o rastreio.",
      "alternative": "Gravar um arquivo novo com a lista de commits ao lado do roadmap, ou citar a linha do log.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Quais SHAs ficam na célula quando ela é resumida?",
      "decision": "Todas as pontas topológicas, calculadas numa chamada git merge-base --independent sobre os SHAs (no fecho, os do estado; no integrate, os da célula), mais o SHA de integração no integrate; com várias pontas, todas ficam, e se não couberem a escrita é recusada com cell-too-long.",
      "basis": "A ordem dos passos não é a ordem dos commits: effectiveSteps põe o passo de substituição (replacedBy) na posição do original. As pontas são aquilo de que os demais SHAs são ancestrais, então mantêm a checagem de ancestralidade do integrate e do checker com significado; uma chamada só evita um processo git por par de SHAs.",
      "alternative": "Manter o último SHA na ordem dos passos, ou o primeiro e o último.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "O que fazer com SHAs que nenhum arquivo citado comprova quando a célula passa do limite?",
      "decision": "Só entram num marcador SHAs cujo prefixo foi achado no arquivo citado por esse marcador (no fecho, os do estado atual; no integrate, os lidos de cada progress.json citado, um marcador por arquivo). Os demais só são encurtados a 12 hex e, se ainda não couber, a escrita é recusada com cell-too-long sem gravar nada.",
      "basis": "O risco do card exige manter a lista completa num arquivo citado pela célula; esconder sob um progress.json um commit que ele não contém (correção posta por set-status, item que é plan.md, SHA de outra peça) perde evidência.",
      "alternative": "Apagar SHAs intermediários citando o log.md como referência.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "SHAs de 40 hex já gravados na célula são reescritos?",
      "decision": "Só quando a união passaria do limite; nesse caso viram o prefixo de 12 hex, que shasIn e git continuam resolvendo.",
      "basis": "Evita diffs em células que já cabem e mantém idempotente o integrate repetido que o teste atual confere.",
      "alternative": "Reescrever sempre todos os SHAs da célula a 12 hex.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R7",
      "question": "O que é perto do limite para disparar o resumo?",
      "decision": "Quando a célula unida passaria de limits.cellChars lido do roadmap.config.json, sem margem fixa.",
      "basis": "O limite já é configurável e é o mesmo que o checker aplica; uma margem própria criaria um segundo número para manter.",
      "alternative": "Resumir a partir de 90% do limite.",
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
      "input": "integrate --sha em maiúsculas, com 7 a 40 hex.",
      "expected": "O SHA é gravado em minúsculas e cortado a 12 hex quando for mais longo, forma que shasIn reconhece. Um SHA em maiúsculas vindo de set-status não é reconhecido por shasIn nem deduplicado (limite registrado no R2)."
    },
    {
      "id": "C2",
      "input": "Célula que já traz um marcador +K SHAs de um fecho anterior e precisa resumir de novo no integrate.",
      "expected": "Só SHAs achados no mesmo arquivo somam à contagem desse marcador; SHAs de outro arquivo de estado vão ao marcador dele, e SHAs de nenhum arquivo ficam na célula ou levam à recusa por cell-too-long."
    },
    {
      "id": "C5",
      "input": "Estado com um passo substituído (replacedBy) cujo passo novo tem o commit mais recente.",
      "expected": "A ponta guardada na célula é o commit do passo novo, achado por git merge-base --independent, não o último na ordem dos passos."
    },
    {
      "id": "C3",
      "input": "Célula com o SHA de 7 hex e integrate com o SHA completo do mesmo commit.",
      "expected": "A célula não muda nesse ponto; o commit segue citado uma vez."
    },
    {
      "id": "C4",
      "input": "Célula vazia ou com -.",
      "expected": "A evidência nova substitui o traço, como hoje."
    }
  ]
}
```
