# Spec E88 -- Config gerado e textos fixos respeitam o projeto

**Roadmap:** docs/plans/roadmap-pos-2-8-0 (estratégia v1.6, `docs/plans/2026-11-30-roadmap-pos-2-8-0.md`)

## Intent

Tirar do roadmap-release quatro comportamentos fixos que ignoram o projeto (SRC-02, SRC-03, SRC-06). Um config gerado com `locks` declarados ainda força `maxParallel` 1 (REQ-029, P29). A frase do relatório final sobre o merge do alvo no `integrationBranch` e o push é texto fixo, mesmo quando o roadmap tem uma decisão sobre quem faz isso (REQ-035, P35). O trailer de coautoria cai no fixo `Co-Authored-By: Claude <noreply@anthropic.com>` porque nada passa ao workflow o trailer que o harness dá à sessão (REQ-044, P44). O erro do alvo igual ao `integrationBranch` não diz que `_integracao` é um checkout do alvo, e a parada `needs-operator` da medida antecipada inválida nem mostra o aviso (REQ-050, REQ-089, P50, #34, item 16 da triagem, DEC-020). O card fica dentro do teto de 450 caracteres LF da DEC-041 no `roadmap-release.js` (REQ-062) e registra a lacuna agy da única peça com par no `.py` (REQ-101, DEC-004).

## Scope

Dentro:
- Peça 1: um config gerado com `locks` não vazio deixa de forçar `maxParallel` 1; a regra vira função pura testável em `selection.test.mjs`.
- Peça 2: chave `mergePushDecision` no `roadmap.config.json`, resolvida pelo `preflight.mjs discover`; o relatório final cita essa decisão no lugar do texto fixo.
- Peça 3: o `preflight.mjs` lê `attribution.commit` das settings e devolve `trailer`; o SKILL.md passa ao workflow o trailer de commit que o harness deu à sessão, ou o do preflight. O `.js` não muda nesta peça.
- Peça 4: o erro do alvo igual ao `integrationBranch` diz que `_integracao` é checkout do alvo, e a parada `preflight:baseline-invalid` da medida antecipada traz o mesmo aviso, com o comando de remoção.
- Documentação: `references/config.md`, `references/operator.md`, `SKILL.md` e a linha da lacuna agy no `README.md` do plugin.

Fora:
- As três frases fixas dos revisores de spec e de plano ("except merging the target into the integration branch and pushing it, which are the owner's", `roadmap-release.js:2694`, `:2767`, `:2872`): o card fala só do relatório final (REQ-035), e merge e push seguem sendo do dono (nota do dono, DEC-007).
- Atribuição desligada (`attribution.commit` vazio): o workflow segue pondo o trailer padrão; o preflight só avisa (R5).
- `PRE_TARGET` (`roadmap-release.js:1779`) não muda (decisão 011 do pós-2.7.0, risco do card).
- Derivar `locks` da tabela de gates no `deriveConfig` (`preflight.mjs:148`).
- Porte ao `roadmap-release-agy.py` (DEC-004) e qualquer lib embutida no `coordinator.js` (DEC-042).
- `check-roadmap.mjs`: não valida a chave nova (o checker ignora chaves que não conhece, `check-roadmap.mjs:477-526`), então a linha 1 não muda.

O que não fazer:
- Não autorizar push nem avanço de `main`, nem fazer o workflow executar merge no `integrationBranch` ou push por causa da decisão lida: a peça 2 muda só o texto do relatório (nota do dono).
- Não tirar do `.js` nada que já existe nem encurtar comentários para ganhar folga (DEC-023, DEC-041); não usar a reserva da DEC-041, que serve primeiro o E99.
- Não mover a parada da medida antecipada para depois da discovery: o teste "E49 AC1" (`flow.test.mjs:6493`) prova que ela para antes de qualquer agente de discovery (R4).
- Não subir a trava de 284.500 nem os testes de tamanho.

## Design

**Orçamento no `roadmap-release.js`.** Medido nesta spec em `e88-config` (= `cffe0ae`): 281.265 caracteres LF. Teto do card: 450 (DEC-041), ou seja, no máximo 281.715 no fim, abaixo da trava de 284.500. Orçamento por peça: peça 1 até 170; peça 2 até 60; peça 3 zero; peça 4 até 180; soma prevista até 410, folga de 40. O plano mede de novo na base do worktree e depois de cada tarefa que toca o `.js`. Se a soma medida passar de 450, primeiro a peça 4 encurta o texto do aviso antecipado (tira a menção a `allowIntegrationBranch`); se ainda não couber, sai a peça 2 do `.js` (o critério 2 fica aberto e volta ao delegado, DEC-041), por ser só texto do relatório, enquanto as outras mudam paralelismo e paradas. A lógica nova que cabe fora do `.js` vai para o `preflight.mjs` (resolução da decisão, leitura do trailer), como pede a DEC-041.

**AC1 -- locks soltam o teto.** Hoje `roadmap-release.js:1652` força 1 sempre que `CFG.generated`, salvo `parallelOk` nos args; o `deriveConfig` sempre grava `locks: []` (`preflight.mjs:148`), então um config gerado com `locks` só existe quando alguém declarou recursos no arquivo e deixou `generated: true`. Nova função pura `maxPar(c, a)` no bloco puro, logo antes de `// </pure>` (`roadmap-release.js:1619`, fora de qualquer região `// <embed>`, que vai até `:1614`): com `c.generated` e `locks` vazio (ou ausente) mantém a regra atual (`parallelOk === true` nos args aplica `a.maxParallel`, padrão 3; senão 1); nos outros casos aplica `a.maxParallel ?? c.maxParallel`, padrão 3, mínimo 1 (a mesma conta de `intArg`, `:1626`, escrita dentro da função porque o bloco puro não enxerga `intArg`). `:1652` passa a `const MAXPAR = maxPar(CFG, A)`. O item (6) do relatório (`:3493`) troca `CFG.generated ?` por `CFG.generated && !asList(CFG.locks).length ?`, para não dizer "forced to 1" quando os locks soltaram o teto; o cabeçalho `:32-33` ganha "without locks". O risco do card ("a spec confere needsLock") já está coberto: `validateReleaseConfig` recusa `needsLock` de gate que cite lock não declarado (`preflight.mjs:63-66`) e o plano recusa tarefa com lock desconhecido (`roadmap-release.js:2856`); um lock declarado e não citado por gate segue útil às tarefas (`TASK_LOCKS`, `:2268`). Teste em `selection.test.mjs`: `maxPar` vem do `loadPure` (`load-pure.mjs`) como as outras funções (`selection.test.mjs:5`) e cobre gerado com locks (3 e `maxParallel` do config), gerado sem locks (1), gerado sem locks com `parallelOk` (valor dos args) e não gerado. Os testes E48 de `flow.test.mjs:6438-6470` seguem verdes sem mudança. Docs: `references/config.md:30` e `:50`, `references/operator.md:90-99` e `SKILL.md:38` e `:45` passam a dizer "forçado a 1 enquanto `generated` for true e `locks` estiver vazio".

**AC2 -- frase de merge e push lida da decisão.** Chave opcional `mergePushDecision` (um id `DEC-<n>`) no `roadmap.config.json` (R2). `discoverRoadmap` (`preflight.mjs:505-592`) já tem os textos do roadmap, com `decisions` (`readRoadmapTexts`, `:430`), e o mesmo parser que `readPendingDecisions` usa (`:443`, linhas em `parsed.blocks.decisions.decisions.rows`, como `roadmap.mjs:210`). Função nova no `preflight.mjs`, `mergePushOf(texts, warnings)`: acha a linha do id; se o status (coluna 9) é `vocab.decisionInForce`, devolve `"<id>: <texto da coluna Decisão>"`; se começa com `vocab.decisionSupersededBy`, segue o id citado, no máximo tantos saltos quanto linhas; ausente, pendente ou id inválido devolve `''` e um aviso. `data` (`:578-590`) ganha `mergePush` (string, `''` sem chave); `runPreflight` (`:677`) chama a mesma função para levar o aviso a `warnings`. No `.js`, `:3493` troca "and the push are only for the owner to decide" por `and the push ${disc.mergePush ? \`follow ${disc.mergePush}\` : 'are only for the owner to decide'}`; sem a chave o texto fica igual ao de hoje. O workflow continua sem fazer merge no `integrationBranch` nem push; a frase só informa o leitor do relatório. Teste em `flow.test.mjs`: uma discovery com `mergePush: 'DEC-9: ...'` leva o prompt `report` (`reportPrompt`, `flow.test.mjs:6436`) a conter "follow DEC-9" e não "only for the owner to decide"; sem `mergePush`, a frase antiga. O plano acrescenta em `preflight.test.mjs` os casos vigente, substituída e ausente. Docs: a chave em `references/config.md`, na parte do `roadmap.config.json` lido pela discovery.

**AC3 -- trailer do harness.** Pergunta aberta da estratégia ("de onde o workflow lê o trailer do harness?"), resolvida em R1. O `.js` já aceita `A.trailer` (`roadmap-release.js:45`, `:1654`) e o usa em todos os commits: `finally.commit` dos registros (`:2202`), commit do docs (`:2435`), payload do `run-record` (`:2561`), mensagem de commit por arquivo (`:2601`) e restauração do plano (`:2899`); o que falta é alguém passá-lo. Duas fontes, nesta ordem, montadas fora do `.js`: (a) o `SKILL.md`, passo 4 (`SKILL.md:46`), passa em `args.trailer` as linhas que o harness mandou pôr no fim das mensagens de commit desta sessão, literais, aplicando as instruções do próprio usuário sobre essas linhas; (b) sem elas, o `trailer` que o `runPreflight` passa a devolver (`preflight.mjs:706`), lido de `attribution.commit` nas mesmas settings que ele já lê (`:664-665`), na precedência local, projeto, usuário; `null` quando nenhuma define. Com `attribution.commit` vazio, `trailer` fica `null` e entra um aviso dizendo que o workflow põe o trailer padrão (R5). Na retomada (`SKILL.md:51`) o `trailer` é trocado pelo da sessão nova, como `config`. Teste em `flow.test.mjs`: com `args.trailer` de outro autor, o `finally.commit.message` dos registros, a mensagem pedida em `:2601`, o comando de `:2899` e o payload do `run-record` levam esse trailer e nenhum leva `Co-Authored-By: Claude <noreply@anthropic.com>`. O plano acrescenta em `preflight.test.mjs` a leitura de `attribution.commit` (precedência, ausente, vazio).

**AC4 -- erro do alvo igual ao `integrationBranch`.** `roadmap-release.js:1967` passa a dizer que `${WT}/_integracao` é um checkout de `${TARGET}`: "If ${WT}/_integracao exists, the early measure may have left it (a checkout of ${TARGET}); to remove it: ...". O trecho que o teste "E59 AC3" (`flow.test.mjs:6596`) confere fica igual. Teste novo em `flow.test.mjs` exige "a checkout of main" no erro de `targetBranch: 'main'`.

**AC5 -- o aviso também na parada antecipada.** Na parada de `:1906-1909` a discovery ainda não rodou, então o `.js` não sabe o `integrationBranch`, e adiar a parada para depois dela quebraria o E49 (R4). `opInvalidBaseline` (`:1887-1888`) ganha um terceiro parâmetro opcional, o caminho do worktree; a chamada de `:1907` passa `integrationWorktree` (já conferido como `${WT}/_integracao` por `isOwnWorktree`, `:1903`), e o `doNow` ganha: "(<caminho>: checkout of ${PRE_TARGET}; if that is the integrationBranch, pass allowIntegrationBranch: true or remove it: git -C "<repo>" worktree remove "<caminho>")". A chamada de `:2105`, depois da discovery, não muda. Teste em `flow.test.mjs`, ao lado do E49 (`:6493-6505`): com `targetBranch: 'main'` e medida ilegível, a ação `preflight:baseline-invalid` traz "checkout of main" e `git -C "/r" worktree remove "/wt/_integracao"`, e nenhum agente de discovery roda.

**REQ-101, lacuna agy.** Das quatro peças, só a 2 tem par no `.py`: a frase fixa em `roadmap-release-agy.py:2993`. O trailer do `.py` já lê `A.get('trailer')` (`:605`), então a peça 3 vale lá sem porte; o `.py` não tem `maxParallel` nem medida antecipada (lacuna já listada em `plugins/productivity-tools/README.md:88`), e seu erro de `integrationBranch` (`:75`) não cita `_integracao`. Uma linha nova em "Open gaps" (`README.md:85-101`): no agy, o relatório final segue com a frase fixa de merge e push e não lê `mergePushDecision` (E88); essa metade do par não foi portada (DEC-004).

**Gates.** G10 por `node tools/gate/linux-run.mjs` (DEC-037, DEC-038), G2 (lint do plugin) e G5 (`embed.mjs --check`, que confere que as regiões `// <embed>` do `.js` não mudaram).

## Left for the plan

- Ordem das tarefas e medida do `.js` depois de cada uma, com a regra de corte acima.
- O teste de AC3 pode já passar antes da mudança, porque o `.js` já honra `A.trailer`; a parte que falha antes é a do `preflight.test.mjs` e do `docs.test.mjs`. O plano marca a tarefa conforme a regra de test-first do plan/1.
- Ajustes de `docs.test.mjs` e `prompts.test.mjs` que conferem os textos mudados em `SKILL.md`, `config.md` e `operator.md`.
- O texto exato do aviso de `preflight.mjs` para chave sem decisão vigente e para atribuição vazia.

```json data
{
  "schema": "spec/1",
  "id": "E88",
  "title": "Config gerado e textos fixos respeitam o projeto",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dado um config gerado com locks declarados, quando a execução começa, então maxParallel não é forçado a 1 {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/selection.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dada uma decisão do roadmap que muda quem faz merge e push, quando o relatório final é escrito, então a frase segue essa decisão {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    },
    {
      "id": "AC3",
      "text": "Dado um trailer de coautoria vindo do ambiente do harness, quando o workflow commita, então usa esse trailer e não o fixo {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    },
    {
      "id": "AC4",
      "text": "Dado o alvo igual ao integrationBranch, quando o erro é mostrado, então diz que _integracao é checkout do alvo {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    },
    {
      "id": "AC5",
      "text": "Dado o mesmo alvo com medida antecipada inválida, quando needs-operator retorna antes, então o aviso também aparece {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "De onde o workflow lê o trailer de coautoria do harness?",
      "decision": "O SKILL.md passa em args.trailer as linhas de atribuição de commit que o harness deu à sessão; sem elas, o trailer que o preflight.mjs lê de attribution.commit nas settings (local, projeto, usuário). O roadmap-release.js não muda: já usa A.trailer em todos os commits.",
      "basis": "O workflow não lê variáveis de ambiente; quem vê a atribuição do harness é a sessão que lança o skill, e o preflight já lê as mesmas settings (preflight.mjs:664-665). Custo zero no .js (DEC-041) e a lógica fica num script já chamado.",
      "alternative": "Um agente do workflow ler uma variável de ambiente do harness, que não existe para o trailer, ou o .js montar o trailer pelo modelo da sessão.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Como o workflow acha a decisão do roadmap sobre merge e push?",
      "decision": "Chave opcional mergePushDecision (DEC-<n>) no roadmap.config.json, resolvida pelo preflight.mjs discover na tabela de decisions, seguindo 'substituída por' até a vigente; a discovery devolve mergePush como '<id>: <texto>' ou ''.",
      "basis": "Achar a decisão por palavras erra neste próprio roadmap: a DEC-007 cita merges e push, e a DEC-034, que a altera, não cita push. Um ponteiro explícito é determinístico e a resolução fica fora do .js.",
      "alternative": "Detectar a decisão vigente mais recente cujo texto cite merge e push.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Quando um config gerado solta o teto de paralelismo, e onde mora a regra?",
      "decision": "Quando locks não está vazio; a regra vira a função pura maxPar no bloco puro do .js, testada em selection.test.mjs; parallelOk segue valendo só dos args.",
      "basis": "O critério fala de locks declarados; a validação de needsLock já existe (preflight.mjs:63-66, roadmap-release.js:2856), e o teste do critério está em selection.test.mjs, que só carrega funções do bloco puro.",
      "alternative": "O preflight tirar generated: true quando há locks, o que muda o commit do config gerado pelo skill e o item (6) do relatório.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Como o aviso de _integracao chega à parada antecipada, que acontece antes da discovery saber o integrationBranch?",
      "decision": "O doNow de preflight:baseline-invalid na parada antecipada diz que o worktree é checkout do alvo e, se o alvo for o integrationBranch, como passar allowIntegrationBranch ou remover o worktree; a parada continua antes da discovery.",
      "basis": "O teste E49 AC1 (flow.test.mjs:6493) fixa que essa parada não paga discovery; o texto condicional é verdadeiro para qualquer alvo e custa só texto.",
      "alternative": "Adiar a parada até depois da discovery e do teste de integrationBranch (roadmap-release.js:1967).",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "O que fazer quando a atribuição do harness está desligada (attribution.commit vazio)?",
      "decision": "Fora do card: o workflow segue pondo o trailer padrão, e o preflight avisa em warnings.",
      "basis": "Honrar trailer vazio pede mudar cinco usos de TRAILER no .js (cerca de 120 caracteres) e o critério fala de um trailer que vem do harness, não da ausência dele.",
      "alternative": "Aceitar trailer vazio no .js (A.trailer ?? padrão) e tirar a linha das mensagens e prompts.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "Qual peça sai primeiro se o card passar do teto de 450 caracteres LF?",
      "decision": "Primeiro encurta o aviso antecipado da peça 4; se ainda passar, a peça 2 sai do .js e o AC2 volta ao delegado; a reserva da DEC-041 não é usada.",
      "basis": "A peça 2 é só texto de relatório; as peças 1 e 4 mudam paralelismo e paradas, e a peça 3 não custa nada no .js. A reserva serve primeiro o E99 (DEC-041).",
      "alternative": "Usar a reserva da DEC-041.",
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
      "input": "Config gerado sem parallelOk, uma vez com locks: [] e outra com locks declarados.",
      "expected": "Com locks vazio maxPar devolve 1, como hoje; com locks declarados aplica maxParallel dos args ou do config, padrão 3, e o item (6) do relatório não diz que foi forçado a 1."
    },
    {
      "id": "C2",
      "input": "mergePushDecision aponta para uma decisão substituída por outra vigente.",
      "expected": "mergePush traz o id e o texto da vigente."
    },
    {
      "id": "C3",
      "input": "mergePushDecision aponta para um id ausente ou pendente.",
      "expected": "mergePush é '' e o relatório mantém a frase fixa; o preflight avisa em warnings."
    },
    {
      "id": "C4",
      "input": "Trailer de duas linhas vindo do harness.",
      "expected": "As duas linhas chegam a cada commit do workflow, sem o trailer fixo."
    },
    {
      "id": "C5",
      "input": "Medida antecipada inválida com alvo diferente do integrationBranch.",
      "expected": "A parada traz o aviso condicional ('if that is the integrationBranch'), sem mandar remover o worktree de forma incondicional."
    }
  ]
}
```
