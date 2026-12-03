# Spec E94 -- Referências alinhadas ao código e checklist de paridade

## Intent

Fechar a pendência C6 da triagem do pós-2.7.0 (itens 1, 5, 7, 9 e 12; REQ-054, REQ-079, REQ-090, REQ-091, REQ-092, REQ-068), o item 3 da issue #15 (REQ-059) e a correção de operator.md pedida pela DEC-050. São mudanças de documentação, mais uma linha no CLI do `test-extract.mjs`. O `roadmap-release.js` e as libs embutidas no `coordinator.js` não mudam (DEC-050).

## Scope

Dentro:

- `plugins/productivity-tools/scripts/test-extract.mjs` (CLI) e um teste novo em `test-extract.test.mjs`.
- `plugins/productivity-tools/skills/roadmap-release/references/config.md` (comparação do clone).
- `plugins/productivity-tools/skills/roadmap-planner/references/formats.md` (§ 4, linha 127; § 5, linha 262).
- `plugins/productivity-tools/skills/roadmap-tracker/references/events/09-revision.md` (lista de revisão).
- `plugins/productivity-tools/skills/roadmap-release/references/operator.md` (marcas de fechamento).
- `.claude/rules/workflows-and-lib.md` (checklist de entrega com a paridade `.js` x `.py`), `plugins/productivity-tools/README.md` (sai a lacuna do checklist) e `plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs` (testes).

Fora:

- `roadmap-release.js`, `coordinator.js` e `lib/` (DEC-050). G5 roda só como confirmação.
- Porte ou correção no agy, incluindo `roadmap-release-agy.py` e `agy-bridge.py` (DEC-004, DEC-057).
- As demais pendências do `state.md` (dropStaleBound, recordCommands, órfãs do E95 e outras).

O que não fazer:

- Não mudar mensagens de erro do `spec-tool.mjs` nem do `plan-tool.mjs`, que já citam `'+'` (spec-tool.mjs:243, plan-tool.mjs:466).
- Não citar IDs de DEC de outro roadmap em `formats.md`, que é contrato genérico do plugin.
- Não pôr caminho de perfil de usuário nem nome de outro projeto em nenhum arquivo, porque o repositório é público.

## Design

**Critério 1 (CLI do test-extract sem --exit).** Em `scripts/test-extract.mjs:420-422`, quando `--exit` não vem, `i` vale -1 e o filtro `k !== i + 1` descarta o índice 0. Com isso `file` fica `undefined` e o `readFileSync` derruba o processo. A correção troca o filtro por `a !== '--exit' && (i < 0 || k !== i + 1)` e mantém `exit` em `null`, como `extractTests` já aceita (test-extract.mjs:159-168). O teste novo fica ao lado de `CLI imprime o JSON` (test-extract.test.mjs:227-239). Ele roda `[script, f]` sem `--exit` e confere `status` 0, `exit` null e `format` `unknown`. Também roda `[script, '--exit', '1', f]`, com o arquivo depois da opção, e confere `exit` 1. Os consumidores reais passam `--exit` ou importam a função (agy-bridge.py:254, capture.mjs:38) e não mudam. Nada muda no agy, porque não há par `.py` deste CLI (REQ-101).

**Critério 2 (config.md diz local copy).** `references/config.md:61` diz que o preflight compara o clone "with the cache copy it just measured" e que a cópia carregada por nome é "the cache copy". O código, em `scripts/preflight.mjs:386-396`, chama de `cache` a cópia medida só quando `wfPath` está numa pasta de versão do cache (`CACHE_VERSION_DIR`, preflight.mjs:373). Fora do cache, no ciclo de desenvolvimento, ele a chama de `local` e diz que a cópia carregada por nome é "the installed cache copy (not measured here)" (preflight.mjs:394). O trecho passa a dizer isto: o clone é comparado com a cópia que o preflight acabou de medir; essa cópia é a do cache quando o preflight roda de uma instalação do cache, e a local (a árvore de desenvolvimento, que não é a carregada por nome) no ciclo de desenvolvimento; o aviso nomeia a cópia como `cache` ou `local`. A frase do clone acima de 524.288 bytes segue certa para o padrão `LOADED_BY_NAME = 'cache'` (preflight.mjs:370, 399) e não muda. Um teste em `docs.test.mjs` confere que `config.md` contém `local copy` (R3).

**Critério 3 (formats.md aceita o marcador de resumo).** `formats.md:127` (§ 4) diz "Panel Evidence holds references only (SHAs, gate IDs, paths)". Já o CLI do tracker grava o marcador `+K SHAs in` (ou `em`) seguido do arquivo da lista (roadmap.mjs:756-762), e `roadmap-tracker/references/events.md:33` aceita esse marcador. A linha passa a dizer que a Evidência do painel guarda só referências (SHAs, IDs de gate, caminhos) mais o marcador de resumo que o CLI do tracker grava, `+K SHAs in` ou `em` seguido do caminho da lista; outras contagens e listas vão para `log.md`. O § 4 entra na carga dos eventos 2, 3 e 17 do tracker. A maior dessas cargas mede hoje 20.597 bytes LF, contra o teto de 29.096 (`TARGET_LF`, prose-budget.test.mjs:126), e a linha cresce menos de 120 bytes.

**Critério 4 (a referência dos conectores cita +).** A única referência de prosa dos conectores é `formats.md:262` (§ 5, marca `{verify: ...}`): "never with `;` or a word such as `and` or `e`". `proseConnector` recusa `e`, `+`, `and`, `or` e `ou` (spec-tool.mjs:174). A frase passa a dizer "never with `;`, `+` or a connector word (`and`, `e`, `or`, `ou`)" e a expressão "refuse the word" vira "refuse it". O resto da frase fica, incluindo que um conector que é argumento vai entre aspas. O § 5 entra só na carga do evento 9 (24.361 bytes LF hoje), que também recebe o acréscimo do critério 5. Os dois juntos ficam abaixo de 400 bytes, contra uma folga de 4.735.

**Critério 5 (09-revision.md inclui a DEC ratificada com Contradiz -).** A lista "Review before proposing" (09-revision.md:7-8) pega DEC em vigor com Contradicts preenchido e DEC de executor pendente. A proposta regenerada vem dessas linhas (09-revision.md:35). Uma DEC de executor ratificada por `ratify` (18-executor-decision: passos 2 e 3, e "Owner ratifies") fica em vigor com Contradicts `-` e não entra em nenhuma das duas. Um item novo entra logo depois da linha 8: "In-force decisions of Origin `executor` with Contradicts `-`, ratified since the last strategy version and not yet cited by it: list them in `Absorbs`." Com isso a regeneração da linha 35, que lê "the review list above", passa a incluí-las sem mudar a frase dela. O orçamento é o mesmo do critério 4.

**Critério 6 (checklist de entrega com a paridade .js x .py).** A issue #15, item 3, pede a checagem de paridade no checklist de entrega dos entregáveis que mudam `roadmap-release.js`. O checklist vai para `.claude/rules/workflows-and-lib.md`, regra do repositório que carrega sozinha ao ler ou editar `plugins/productivity-tools/skills/*/workflow/**` (frontmatter `paths:`, linhas 1-6) (R1). O arquivo ganha uma seção `## Delivery checklist: roadmap-release.js` com três itens:

- todo entregável que muda o comportamento de `roadmap-release.js` lista, na spec ou na nota de entrega, cada mudança e se `roadmap-release-agy.py` recebeu a mesma;
- sem porte, a lacuna entra em Open gaps do README do plugin (REQ-101, DEC-004);
- os testes `roadmap-release-agy-*.test.mjs` rodam no gate do card (G10).

A linha "no delivery checklist item checks the parity between the `.js` and `.py` workflows" sai de Open gaps (`plugins/productivity-tools/README.md`, bloco das linhas 85-100). Em `docs.test.mjs` entra um teste que lê a regra pelo caminho do repositório, como o teste da linha 137 já lê `docs/releases/`. Ele confere que a seção existe e cita `roadmap-release-agy.py` e Open gaps, e que o README não tem mais a linha retirada. O `roadmap-release.js` não muda (DEC-050).

**Critério 7 (operator.md descreve as marcas como o código as lê).** O `roadmap-release.js` lê as marcas da tarefa externa pelo começo do assunto: "take the newest commit ... whose subject starts with" e `effectCompleted` = "newest such commit starts" (roadmap-release.js:2974). O próprio workflow grava `<marca>, clears the awaiting-person mark` (roadmap-release.js:3045). O `.py` lê do mesmo jeito (roadmap-release-agy.py:1419-1427), então não há lacuna agy nova. `operator.md:139` diz hoje "The two closing subjects are read exactly: a task commit that only starts with `external effect` is not a mark". A frase passa a dizer que as marcas são lidas pelo começo do assunto, com o prefixo `E<n> T<m>` inteiro. Um assunto que começa com `E<n> T<m>: external effect completed` fecha a tarefa mesmo com texto depois, como o sufixo que o workflow grava. Um commit de tarefa cujo assunto não começa com `E<n> T<m>` não é marca. A célula "Same stop, except for the exact subject of the next row" (operator.md:134) passa a "except for a subject that starts with the next row's". `flow.test.mjs:6990` só confere que o prompt não cita `"E1 T<n>: external effect"` e não muda. Um teste em `docs.test.mjs` confere que `operator.md` não contém `read exactly` e contém `starts with` na seção Known limits (R3).

**Gates e orçamentos.** O gate do card é o G10 (`node tools/gate/linux-run.mjs`, DEC-037), mais G2 e G5. Antes de escrever `formats.md` e `09-revision.md`, o executor mede a carga dos eventos 2, 3, 9 e 17 com `prose-budget.test.mjs`, como pede o risco do card. Nenhum arquivo de `roadmap-planner` contado pelo orçamento do planner muda (`formats.md` está em `EXCLUDED`, roadmap-planner/scripts/prose-budget.test.mjs:23-26).

## Left for the plan

- A ordem das tarefas e o texto exato das frases novas, dentro do que o Design fixa.
- A redação em inglês da seção da regra, que segue o tom de `.claude/rules/workflows-and-lib.md`.
- A revisão do delegado (opus) dos critérios 2, 3, 4, 5 e 7, citada no `log.md` do roadmap.

```json data
{
  "schema": "spec/1",
  "id": "E94",
  "title": "Referências alinhadas ao código e checklist de paridade",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dado o CLI do test-extract sem --exit, quando roda com um arquivo, então lê o arquivo e não derruba {verify: test; evidence: node --test plugins/productivity-tools/scripts/test-extract.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dada config.md, quando lida, então diz local copy no ciclo de desenvolvimento {verify: human; evidence: delegado (opus) revisa config.md e cita no log.md do roadmap}"
    },
    {
      "id": "AC3",
      "text": "Dada formats.md, quando lida, então aceita o marcador de resumo {verify: human; evidence: delegado (opus) revisa formats.md e cita no log.md do roadmap}"
    },
    {
      "id": "AC4",
      "text": "Dada a referência dos conectores, quando lida, então cita + entre eles {verify: human; evidence: delegado (opus) revisa a referência dos conectores e cita no log.md do roadmap}"
    },
    {
      "id": "AC5",
      "text": "Dada 09-revision.md, quando lida, então inclui a DEC ratificada com Contradiz - {verify: human; evidence: delegado (opus) revisa 09-revision.md e cita no log.md do roadmap}"
    },
    {
      "id": "AC6",
      "text": "Dado o checklist de entrega do roadmap-release, quando lido, então inclui a checagem de paridade .js x .py {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs}"
    },
    {
      "id": "AC7",
      "text": "Dada operator.md, quando lida, então descreve as marcas de fechamento da tarefa externa como roadmap-release.js as lê, sem dizer \"read exactly\" se a leitura for pelo começo do assunto {verify: human; evidence: delegado (opus) confere operator.md contra roadmap-release.js e cita no log.md do roadmap}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Onde fica o checklist de entrega com a paridade .js x .py?",
      "decision": "Numa seção nova de .claude/rules/workflows-and-lib.md, a regra do repositório que carrega sozinha ao editar skills/*/workflow/**, conferida por um teste em docs.test.mjs; a lacuna correspondente sai de Open gaps do README.",
      "basis": "A paridade só vale para quem mantém o .js e o .py deste repositório (issue #15, item 3). A regra por caminho chega a quem edita roadmap-release.js sem pesar na carga de quem só opera o workflow. docs.test.mjs:137 já lê um arquivo do repositório fora do plugin.",
      "alternative": "Uma seção em operator.md ou em SKILL.md do roadmap-release, que vão para todo usuário do plugin e entram no contexto de cada execução.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Como config.md nomeia a cópia medida pelo preflight?",
      "decision": "Descreve os dois casos que preflight.mjs:386-396 distingue: cópia do cache numa instalação do cache, cópia local (que não é a carregada por nome) no ciclo de desenvolvimento.",
      "basis": "O aviso do código usa 'cache' ou 'local' conforme o caminho medido. Trocar uma palavra só deixaria errado o caso da instalação pelo cache.",
      "alternative": "Trocar 'cache copy' por 'local copy' em toda a frase.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Os critérios humanos 2 e 7 ganham também uma conferência automática?",
      "decision": "Sim: docs.test.mjs confere 'local copy' em config.md e, em operator.md, a ausência de 'read exactly' e a presença de 'starts with'; a verificação dos critérios continua sendo a do delegado.",
      "basis": "docs.test.mjs já prende frases de config.md e operator.md (linhas 93-97, 143-161), e a regressão dessas frases foi o que gerou as pendências.",
      "alternative": "Só a revisão do delegado, sem teste.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Qual é a referência dos conectores do critério 4?",
      "decision": "formats.md:262, na marca {verify: ...}, a única prosa que lista os conectores; as mensagens do spec-tool e do plan-tool já citam '+' e ficam como estão.",
      "basis": "A triagem (item 9) aponta formats.md:262, e a busca por evidence-connector nas referências .md do plugin só acha essa linha.",
      "alternative": "Acrescentar também um parágrafo sobre conectores em decompose.md § 10.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Como 09-revision.md passa a incluir a DEC de executor ratificada com Contradicts '-'?",
      "decision": "Com um item novo na lista 'Review before proposing', depois da linha 8, que manda essas DEC para Absorbs; a frase de regeneração da linha 35 já lê 'the review list above' e fica.",
      "basis": "Uma linha muda o comportamento da revisão e da regeneração ao mesmo tempo, com o menor custo no orçamento do evento 9.",
      "alternative": "Reescrever a frase de regeneração da linha 35 para listar o caso à parte.",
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
      "input": "node test-extract.mjs --exit 1 <arquivo>, com o arquivo depois da opção.",
      "expected": "Lê o arquivo e imprime o JSON com exit 1."
    },
    {
      "id": "C2",
      "input": "node test-extract.mjs <arquivo>, sem --exit.",
      "expected": "Lê o arquivo, imprime o JSON com exit null e sai com código 0."
    },
    {
      "id": "C3",
      "input": "Commit de marca com sufixo, por exemplo 'E1 T2: external effect completed, clears the awaiting-person mark'.",
      "expected": "operator.md o descreve como marca de fechamento, como roadmap-release.js:2974 lê."
    }
  ]
}
```
