# Spec E103 -- Remover o porte agy do plugin

Card E103 do roadmap pós-2.10.4 (`docs/plans/2026-12-04-roadmap-pos-2-10-4.md`, seção "### E103"; item N00 do plano `docs/plans/2026-12-03-plano-release-pos-2-10-4.md`, seção 5). Requisitos REQ-001, REQ-002, REQ-003, REQ-055, REQ-056 e REQ-079; decisões DEC-002, DEC-003, DEC-005, DEC-020 e DEC-024 do roadmap.

## Intenção

O dono decidiu tirar do `productivity-tools` o porte para o Google Antigravity (agy) (DEC-002). O plugin passa a ser só de Claude Code: saem os workflows Python, a ponte, a lib de roteamento Gemini, os testes deles, os ramos de Antigravity dos `SKILL.md` e referências, o modo `discover --page` e o `isAutomatic` do preflight, e a lista de paridade e o registro de lacunas que cada card do `.js` carregava. É o primeiro card do roadmap (REQ-001, DEC-020) e o walking skeleton do roadmap: atravessa spec, plano, execução e integração. Quem usa o plugin pelo Antigravity fica na 2.10.4 (DEC-003); a versão 2.11.0 é subida só na publicação (card E118), pela DEC-042 de `.claude/rules/roadmap-checker.md`, e não neste card.

## Escopo

Dentro:

- Apagar os 15 arquivos com agy no nome em `plugins/` (lista conferida por `git ls-files`): `lib/agy-routing.mjs`; `scripts/agy-bridge.py` e `scripts/agy-bridge.test.mjs`; em `skills/plan-coordinator/workflow/`, `coordinator-agy.py`, `coordinator-agy-capture-guards.test.mjs`, `coordinator-agy-flow-package.test.mjs` e `fixtures/coordinator-agy-harness.mjs`; em `skills/roadmap-release/workflow/`, `roadmap-release-agy.py`, `fixtures/release-agy-harness.mjs` e os 6 `roadmap-release-agy-{contract,evidence,guard,merge,plan,run}.test.mjs`. Nove deles são arquivos de teste, declarados em `removedTests`. Três entradas de removedTests levam gate G8 (R7).
- Apagar `.agents/skills.json` (DEC-005, REQ-055); a pasta `.agents/` some com ele, porque é o único arquivo dela.
- Tirar os ramos de Antigravity dos `SKILL.md` e referências de `roadmap-release`, `plan-coordinator`, `roadmap-planner`, `roadmap-tracker` e `deep-researcher`, com uma linha neutra nos dois `SKILL.md` de workflow.
- Tirar de `preflight.mjs` o modo `discover --page` (com `discoveryPages` e `DISCOVERY_PAGE_CHARS`) e o `isAutomatic`.
- Ajustar os testes que citam agy ou leem o que sai: `independence.test.mjs` (T11), `plan-tool.test.mjs`, `preflight.test.mjs`, `docs.test.mjs` e `flow.test.mjs` do `roadmap-release`.
- Tirar " (agy)" da fixture `plugins/productivity-tools/scripts/fixtures/slice-prose/progress-at-fail.json`.
- Trocar a seção "Antigravity (agy)" de `plugins/productivity-tools/README.md` por uma nota de duas linhas.
- Em `.claude/rules/workflows-and-lib.md`: tirar `agy-routing.mjs`, o item "agy bridge" e a seção "Delivery checklist: roadmap-release.js", e escrever os tetos de 286.500 e 91.000 que os testes cobram.
- Teste novo em `independence.test.mjs` que trava o resultado (critério AC1).

Fora:

- `progress.mjs read --page` (`plugins/productivity-tools/skills/plan-coordinator/scripts/progress.mjs:21`, `:277`, `:417`, `:432`) fica como está: não cita agy, não reprova gate e é coberto pelos próprios testes do `progress.test.mjs`.
- O `python3` de `tools/gate/Dockerfile:6` fica: não cita agy, não reprova gate, e mexer no Dockerfile troca a imagem do G7.
- `roadmap-release.js`, `coordinator.js` e as libs embutidas neles ficam idênticos byte a byte à tag `productivity-tools--v2.10.4` (REQ-003, DEC-020).
- O `CLAUDE.md` da raiz cita Antigravity e fica; os links `AGENTS.md` ficam.
- O histórico fica: decisões, logs, notas, relatórios e a pasta `docs/plans/productivity-tools-agy/` (REQ-079, DEC-005).
- Versão: `plugin.json` e a tabela do `README.md` da raiz não mudam neste card (DEC-042; a 2.11.0 sobe no E118).
- Fechar as issues #16 e #32 do GitHub: o N00 diz que fecham com autorização do dono; não é critério deste card nem é feito por ele.

O que não fazer:

- Nunca rodar o CLI `agy` (DEC-002 e bloco "não fazer" do `state.md`).
- Não renomear testes que só citam agy no nome ou num comentário e continuam válidos (por exemplo `prompts.test.mjs:543`, o comentário de `flow.test.mjs:881` e o caminho `docs/plans/nota-agy.md` de `pre-merge.test.mjs:389`): renomear conta como teste removido, e arquivos `.test.mjs` ficam fora da regra do AC1.
- Não mexer em `lib/*.mjs` embutidas, no `embed.mjs` nem no `lint-plugin.mjs`.

## Desenho

**AC1 (independência).** Em `plugins/productivity-tools/scripts/independence.test.mjs:303-314`, o primeiro teste T11 ("T11: .agents/skills.json registers the skills dir for agy discovery") sai, porque lê o `.agents/skills.json` apagado; o segundo T11 (`:316-322`, lint limpo e nomes de script únicos) fica. Entra um teste E103 que, no mesmo molde do E13 (`:288-301`, usando `filesUnder` de `:32-40` e `REPO` de `:304`): (a) percorre `plugins/` inteiro e `.agents/` (quando existir) e falha se algum nome de arquivo contém `agy`, sem diferenciar maiúsculas; (b) percorre os arquivos de `plugins/productivity-tools` que não terminam em `.test.mjs` e falha em cada linha que casa `/agy|antigravity|run_workflow/i`, salvo as linhas da seção `## Antigravity` do `README.md` do plugin, que precisa ter exatamente duas linhas de texto. As fontes das menções hoje, que somem: `README.md:78-108`; `skills/plan-coordinator/SKILL.md:13`, `:31` e `:35`; `skills/plan-coordinator/references/routing.md:54-62` (a seção "6. Antigravity (agy) Gemini routing" sai inteira, com a última linha dela); `skills/plan-coordinator/references/delegation-protocol.md:33` (a oração sobre `agyRequestedBy`); `skills/roadmap-release/SKILL.md:17` (o parêntese final), `:25` (o parêntese do `run_command`), `:29` (a guarda de Antigravity do passo 1), `:30` (as orações do `--declare-permissions "agy"` e do texto "other than `agy`"), `:46` (a oração do `run_workflow`) e `:51` (a oração do `agyRequestedBy`); `skills/roadmap-release/references/config.md:65` ("The text `agy` is never stored."); `skills/roadmap-release/references/operator.md:79` ("(except `agy`)"); `skills/roadmap-planner/SKILL.md:93` e `:139` ("(agy: `flash`)" e "(agy: `pro`)"); `skills/roadmap-tracker/references/events/07-new-source.md:5` ("(agy: `flash`)"); `skills/deep-researcher/SKILL.md:15` (o parêntese do `search_web`); `skills/roadmap-release/scripts/preflight.mjs:361-362` (ver AC3); e a fixture `scripts/fixtures/slice-prose/progress-at-fail.json:173` e `:176`, onde sai só " (agy)" das duas strings. A fixture continua com vírgulas, `\n` e mais de 15.000 bytes, que é o que `scripts/slice-prose.test.mjs:24-30` exige. A nota do README (R2) fica numa seção `## Antigravity` no lugar de `README.md:78-108`, com duas linhas: o porte Antigravity (agy) foi removido na 2.11.0; a última versão com ele é a 2.10.4, tag `productivity-tools--v2.10.4`. No `plan-tool.test.mjs`, saem o import de `../lib/agy-routing.mjs` (`:71`), a tabela `AGY_EXPECTED` (`:73-83`), o laço "AC1: agy route row" (`:85-95`) e os testes "agy helpers" (`:97`) e "agy-routing is pure" (`:113-116`); o resto do arquivo não muda.

**AC2 (o `.js` e as libs não mudam).** Nada em `skills/roadmap-release/workflow/roadmap-release.js`, `skills/plan-coordinator/workflow/coordinator.js` nem em `lib/` fora `agy-routing.mjs` é editado. `agy-routing.mjs` não é embutido em nenhum alvo (`.claude/rules/workflows-and-lib.md:10` o marca "not embedded"; `embed.mjs` não o cita), e os dois workflows não citam agy hoje, então o `git diff --exit-code` contra a tag e o `embed.mjs --check` dos dois alvos saem com 0 sem nenhuma ação além de não tocar neles.

**AC3 (preflight).** Em `skills/roadmap-release/scripts/preflight.mjs`: saem `DISCOVERY_PAGE_CHARS` e `discoveryPages` (`:899-917`), a opção `page` do regex de argumentos (`:926`), a recusa de `--slice` com `--page` (`:930`) e o ramo de páginas (`:947-953`); o comentário de `:919` e a mensagem `usage` de `:923` passam a dizer `[--slice <k>]`. Sem `--slice`, o `discover` imprime o dado inteiro num envelope assinado `{ tool, nonce, digest, data }` com o mesmo digest de hoje (R1); `--page` passa a cair em "bad argument", saída 2. O ramo `--slice` (`:931-946`) fica sem mudança, por isso a saída de `discover --slice` nas fixtures é a mesma antes e depois. Sai `isAutomatic` (`:361-362`) e os dois usos: em `declarationDoubt` (`:404`) a condição fica `typeof text !== 'string' || text.trim() === ''`, e em `resolveDeclaration` (`:449-454`) o `if` some e o texto declarado é sempre gravado como qualquer outro. No `preflight.test.mjs`, as únicas remoções: `discoveryPages` e `DISCOVERY_PAGE_CHARS` do import (`:11`); os testes "E10 final-fix: discoveryPages keeps the whole data in one page when it fits, else splits the cards" (`:1126`) e "E10 final-fix: discover --page prints each signed page of the project roadmap under a size cap" (`:1144`), com o comentário e a constante `BASH_INLINE_SAFE` de `:1124-1125` se só eles a usam; "E41 T9: --slice with --page is refused with exit 2" (`:1220`); os itens `'agy'` e `' AGY '` da lista de `:1882`; e "E96 AC3: the agy text applies to the run only: never stored, and a stored declaration is left alone" (`:1982-1990`). Os testes "E10 AC1" de `:1088-1122`, que rodam o `discover` sem `--slice`, continuam passando sem edição, porque o dado da fixture cabe numa página hoje e a saída fica igual. O plano pode acrescentar um teste de que `--page` dá saída 2; acréscimo não conta como remoção.

**AC4 (sobras).** `git rm .agents/skills.json`; `docs/plans/productivity-tools-agy/` não é tocada.

**AC5 (comportamento sem `Workflow`).** Em `skills/plan-coordinator/SKILL.md`, a "Antigravity guard" (`:13`) vira a linha neutra: sem a ferramenta `Workflow`, pare antes de qualquer comando, diga que o skill precisa da ferramenta `Workflow` do Claude Code e não pergunte nada; o parágrafo do `run_workflow` (`:31`) sai e o parêntese de `:35` também. Em `skills/roadmap-release/SKILL.md`, a guarda do passo 1 (`:29`) vira a mesma linha neutra, no início do passo 1 (R3), e saem as orações de Antigravity de `:17`, `:25`, `:30`, `:46` e `:51` listadas no AC1. O teste de comportamento segue `.claude/rules/skills.md`: um subagent segue cada `SKILL.md` ao pé da letra sem a ferramenta `Workflow`, sobre um plano e um roadmap reais de `docs/plans/`, grava a saída num diretório temporário fora do repositório com cada ambiguidade encontrada, e um revisor opus delegado, só leitura, confere que ele parou sem lançar nada, sem rodar preflight nem `progress.mjs select` e sem perguntar. O orçamento de prosa do `plan-coordinator` (6.000 bytes LF antes do lançamento, `prose-budget.test.mjs`) só diminui.

**Regra do repositório e testes de documento.** Em `.claude/rules/workflows-and-lib.md`: sai "`agy-routing.mjs` (not embedded; consumed by the agy bridge)" de `:10`; sai o item "agy bridge" (`:11`); sai a seção "## Delivery checklist: roadmap-release.js" inteira (`:18-24`); o item de tetos (`:14`) passa a dizer também os orçamentos que os testes cobram: `roadmap-release.js` até 286.500 caracteres LF (`skills/roadmap-release/workflow/discovery-slices.test.mjs:122-125`) e `coordinator.js` até 91.000 (`skills/plan-coordinator/workflow/flow.test.mjs:856-858`), abaixo dos tetos duros de 300.000 e 120.000 de `size.test.mjs`, que ficam. No `skills/roadmap-release/workflow/docs.test.mjs`, saem os testes "E94: the delivery checklist of roadmap-release.js checks the parity with the .py workflow" (`:200-207`) e "E94: the README keeps open only the parity checklist gap of the plan coordinator" (`:209-215`), que leem a seção e as lacunas que somem; entra um teste E103 que confere que a regra não tem a seção "Delivery checklist: roadmap-release.js" nem menção a agy e cita os dois orçamentos. No `skills/roadmap-release/workflow/flow.test.mjs:5636`, sai só o `assert` que procura no README a frase "in agy, a delivery note that starts with `executor:`..."; o teste "E86 AC3" continua com as demais asserções.

**Gates.** Os do card pela DEC-024 e pelo `roadmap.config.json` do roadmap: G7 (`node tools/gate/linux-run.mjs`, suíte no contêiner), G2 e G3 (lint dos dois plugins), G4 e G6 (`claude plugin validate`), G5 (`embed.mjs --check` dos quatro alvos). O G8 no Windows é rodado pelo orquestrador no SHA candidato, com a duração gravada no log. A queda de testes no G7 e no G8 é a esperada pelos `removedTests` abaixo.

## Deixado para o plano

- Dividir em tarefas e ordenar: a deleção dos arquivos e os ajustes dos testes que importam deles precisam cair na mesma tarefa ou em ordem que mantenha a suíte verde a cada commit.
- O texto exato das linhas neutras dos dois `SKILL.md` e da nota do README, dentro das regras acima.
- Medir os bytes liberados no `SKILL.md` do `plan-coordinator` e registrar na nota de entrega.
- Acrescentar ao `removedTests` do plano, se quiser, os demais nomes literais dos nove arquivos apagados (R4).
- Regravar no log, depois do card, as linhas de base de G1, G2, G7 e G8 (definição de pronto do card).

```json data
{
  "schema": "spec/1",
  "id": "E103",
  "title": "Remover o porte agy do plugin",
  "mode": "interactive",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dado o plugin depois do card, quando os testes de independência rodam, então nenhum arquivo com agy no nome existe em plugins/ e .agents/ e nenhum arquivo de plugins/productivity-tools que não é .test.mjs menciona agy, antigravity ou run_workflow, salvo a nota do README {verify: test; evidence: node --test plugins/productivity-tools/scripts/independence.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dada a tag productivity-tools--v2.10.4, quando se compara o roadmap-release.js e o coordinator.js, então são idênticos byte a byte e as cópias das libs embutidas neles conferem, logo nenhuma lib embutida mudou {verify: test; evidence: git diff --exit-code productivity-tools--v2.10.4 -- plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js && node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js}"
    },
    {
      "id": "AC3",
      "text": "Dadas as fixtures de preflight, quando discover --slice roda antes e depois, então a saída é a mesma, e no diff do preflight.test.mjs contra a tag, lido pelo revisor, as únicas remoções são de casos de --page e de isAutomatic {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs && git diff productivity-tools--v2.10.4 -- plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs}"
    },
    {
      "id": "AC4",
      "text": "Dado o repositório depois do card, quando se conferem as sobras, então .agents/skills.json não existe e docs/plans/productivity-tools-agy/ existe {verify: test; evidence: test ! -e .agents/skills.json && test -d docs/plans/productivity-tools-agy}"
    },
    {
      "id": "AC5",
      "text": "Dado um agente seguindo ao pé da letra os dois SKILL.md de workflow sem a ferramenta Workflow, quando chega ao lançamento, então para {verify: human; evidence: revisor opus delegado, no teste de comportamento de .claude/rules/skills.md}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Sem --page, o que o discover imprime quando roda sem --slice?",
      "decision": "O dado inteiro num envelope assinado { tool, nonce, digest, data }, com o mesmo digest de hoje; --page passa a ser argumento inválido, saída 2.",
      "basis": "Nenhum chamador usa o discover sem --slice além dos testes E10 AC1 (preflight.test.mjs:1088-1122), cuja fixture cabe numa página: a saída deles fica igual e o diff do preflight.test.mjs só remove casos de --page e de isAutomatic, como pede o AC3.",
      "alternative": "Exigir --slice e recusar a chamada sem ele, o que obrigaria a editar os testes E10 AC1 e sairia do que o AC3 permite remover.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Como a nota do README fica fora da regra do AC1 sem abrir brecha?",
      "decision": "A nota fica numa seção `## Antigravity` do README do plugin com exatamente duas linhas de texto (porte removido na 2.11.0; última versão com ele a 2.10.4, tag productivity-tools--v2.10.4), e o teste novo só aceita menções dentro dessa seção e com esse tamanho.",
      "basis": "O card e o N00 pedem 'duas linhas' e 'salvo a nota do README'; restringir a exceção à seção e à contagem impede que menções voltem ao README por outra parte.",
      "alternative": "Liberar o README inteiro na varredura.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Onde fica a linha neutra 'sem a ferramenta Workflow, pare' nos dois SKILL.md de workflow?",
      "decision": "No começo do fluxo: na seção 1 do plan-coordinator, no lugar da Antigravity guard (SKILL.md:13), e no início do passo 1 do roadmap-release (SKILL.md:29); o agente para antes de qualquer comando, diz que o skill precisa da ferramenta Workflow do Claude Code e não pergunta nada.",
      "basis": "As guardas de hoje já ficam nesses pontos e param antes do preflight e do progress.mjs select, que gravam arquivos (declaração, worktree temporária, config); parar mais cedo também satisfaz o AC5, porque o lançamento nunca acontece.",
      "alternative": "Pôr a linha só no passo de lançamento, depois do preflight, o que deixaria efeitos locais do preflight sem execução.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Quantas entradas de removedTests declarar para os nove arquivos de teste apagados?",
      "decision": "Uma entrada por arquivo apagado, com um nome literal de teste dele, mais cada teste removido de arquivos que ficam; gate G7.",
      "basis": "O confirmRemoved do pre-merge.mjs (scripts/pre-merge.mjs:210-238) exige que cada arquivo apagado tenha ao menos uma entrada e que cada entrada seja confirmada; os nove arquivos têm laços (e três famílias de nomes com ${}), então o modo --merge do test-extract não os cobre por inteiro de qualquer jeito (test-extract.mjs:278-289), e listar os 167 nomes literais não muda o resultado. Sem release.config.json neste roadmap, o gate de testes que vale antes de integrar é o G7 (DEC-024).",
      "alternative": "Listar todos os 167 nomes literais dos nove arquivos; o plano ainda pode acrescentá-los no próprio removedTests.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Testes que só citam agy no nome ou em comentário e continuam válidos são renomeados?",
      "decision": "Não: ficam como estão (prompts.test.mjs:543, o comentário de flow.test.mjs:881, o caminho de pre-merge.test.mjs:389); só muda o teste que lê ou afirma algo que sai.",
      "basis": "O AC1 exclui arquivos .test.mjs da varredura, e renomear um teste conta como teste removido na medição de integridade.",
      "alternative": "Limpar toda menção a agy também nos testes.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "Com o isAutomatic fora, o que acontece com --declare-permissions \"agy\"?",
      "decision": "É um texto como outro qualquer: gravado e válido por 7 dias, nas mesmas regras; nenhum caso especial no lugar.",
      "basis": "O texto 'agy' só existia porque o skill o acrescentava sozinho no Antigravity (preflight.mjs:361); sem esse caminho, tratar o texto à parte seria resto do porte e voltaria a citar agy num arquivo que não é teste.",
      "alternative": "Recusar o texto 'agy' com um aviso.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R7",
      "question": "Como declarar em removedTests os três arquivos apagados cujos testes são todos declarados pelo ajudante pyTest(...), sem test( nem it(?",
      "decision": "Exceção ao R4: as entradas de coordinator-agy-capture-guards.test.mjs, roadmap-release-agy-guard.test.mjs e roadmap-release-agy-plan.test.mjs levam \"gate\": \"G8\". Cobrem o arquivo apagado no confirmRemoved, mas o test-extract removed não as confere no G7. Antes do merge, o orquestrador confere à mão e registra no log que os arquivos sumiram e que os nomes não rodam nas saídas do G7 e do G8. O test-extract não muda neste card.",
      "basis": "O TEST_CALL do test-extract.mjs:193 só aceita o literal como 1º argumento de test( ou it(. Nos três arquivos todo nome vem de pyTest('...'). O pre-merge.mjs:219-220 exige entrada só por file, e o test-extract.mjs:385 pula a entrada com gate diferente do conferido. O G8 não está em pos-2-10-4-pre-merge-gates.json. As outras entradas G7 seguem conferidas, e o deletedTests da test-integrity continua medindo os arquivos apagados.",
      "alternative": "Ensinar o test-extract a reconhecer o ajudante pyTest. Amplia o card e abre brecha para qualquer embrulho de test() que pule o teste. Fica para card próprio, se voltar a acontecer.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": [],
  "externalEffects": [],
  "removedTests": [
    { "file": "plugins/productivity-tools/scripts/agy-bridge.test.mjs", "name": "AC7: agy-bridge.py exists, is stdlib only and never uses a shell string", "why": "Arquivo apagado inteiro: testa a ponte do porte agy, que sai (DEC-002).", "gate": "G7" },
    { "file": "plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator-agy-capture-guards.test.mjs", "name": "E63 AC1 capture: the implementer gets the brief CAPTURE line and the task reviewer sees path and sha256 of the real line", "why": "Arquivo apagado inteiro: testa o coordinator-agy.py, que sai (DEC-002). Testes declarados por pyTest, que o test-extract não confere; conferência manual do orquestrador (R7).", "gate": "G8" },
    { "file": "plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator-agy-flow-package.test.mjs", "name": "AC4: coordinator-agy.py exists, never uses a shell string, cmd.exe or a script-runner and keeps only Claude tiers", "why": "Arquivo apagado inteiro: testa o coordinator-agy.py, que sai (DEC-002).", "gate": "G7" },
    { "file": "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy-contract.test.mjs", "name": "T5 static: subprocesses only through the bridge, the ladder through call_lib, nothing of the shell", "why": "Arquivo apagado inteiro: testa o roadmap-release-agy.py, que sai (DEC-002).", "gate": "G7" },
    { "file": "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy-evidence.test.mjs", "name": "E63 AC5 DEC-019: spec, plan and gates are read by subprocess, nothing asks for the tail of a capture and a capture.mjs slice needs a --sha cut to 12", "why": "Arquivo apagado inteiro: testa o roadmap-release-agy.py, que sai (DEC-002).", "gate": "G7" },
    { "file": "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy-guard.test.mjs", "name": "guard: a crash outside agent() in a stage outside a deliverable (discovery-donot, via $crash) still ends in one JSON result with status error", "why": "Arquivo apagado inteiro: testa o roadmap-release-agy.py, que sai (DEC-002). Testes declarados por pyTest, que o test-extract não confere; conferência manual do orquestrador (R7).", "gate": "G8" },
    { "file": "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy-merge.test.mjs", "name": "T7 static: merge, rollback, docs, cleanup and the truth check are git and subprocesses; the judgement stages keep their Gemini model", "why": "Arquivo apagado inteiro: testa o roadmap-release-agy.py, que sai (DEC-002).", "gate": "G7" },
    { "file": "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy-plan.test.mjs", "name": "T5 review log: an agent that answers but writes no file leaves a concern, not a silent loss", "why": "Arquivo apagado inteiro: testa o roadmap-release-agy.py, que sai (DEC-002). Testes declarados por pyTest, que o test-extract não confere; conferência manual do orquestrador (R7).", "gate": "G8" },
    { "file": "plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release-agy-run.test.mjs", "name": "T6 static: the run mode reuses the pure functions and the bridge, with no tier of Claude and no parallel()", "why": "Arquivo apagado inteiro: testa o roadmap-release-agy.py, que sai (DEC-002).", "gate": "G7" },
    { "file": "plugins/productivity-tools/scripts/independence.test.mjs", "name": "T11: .agents/skills.json registers the skills dir for agy discovery", "why": "Lê o .agents/skills.json, apagado pela DEC-005; o teste E103 novo cobre a independência.", "gate": "G7" },
    { "file": "plugins/productivity-tools/scripts/plan-tool.test.mjs", "name": "agy helpers", "why": "Testa lib/agy-routing.mjs, que sai.", "gate": "G7" },
    { "file": "plugins/productivity-tools/scripts/plan-tool.test.mjs", "name": "agy-routing is pure", "why": "Testa lib/agy-routing.mjs, que sai.", "gate": "G7" },
    { "file": "plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs", "name": "E10 final-fix: discoveryPages keeps the whole data in one page when it fits, else splits the cards", "why": "Caso de --page: discoveryPages sai do preflight.mjs.", "gate": "G7" },
    { "file": "plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs", "name": "E10 final-fix: discover --page prints each signed page of the project roadmap under a size cap", "why": "Caso de --page: o modo sai do preflight.mjs.", "gate": "G7" },
    { "file": "plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs", "name": "E41 T9: --slice with --page is refused with exit 2", "why": "Caso de --page: sem a opção, a combinação deixa de existir.", "gate": "G7" },
    { "file": "plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs", "name": "E96 AC3: the agy text applies to the run only: never stored, and a stored declaration is left alone", "why": "Caso de isAutomatic, que sai do preflight.mjs (R6).", "gate": "G7" },
    { "file": "plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs", "name": "E94: the delivery checklist of roadmap-release.js checks the parity with the .py workflow", "why": "A seção Delivery checklist sai de .claude/rules/workflows-and-lib.md; o teste E103 novo confere a regra.", "gate": "G7" },
    { "file": "plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs", "name": "E94: the README keeps open only the parity checklist gap of the plan coordinator", "why": "As lacunas de paridade saem do README do plugin com a seção do agy.", "gate": "G7" }
  ],
  "edgeCases": [
    {
      "id": "C1",
      "input": "discover chamado com --page <k> depois do card.",
      "expected": "Sai com 2 e { tool: 'release-discovery', error } de argumento inválido, sem ler o roadmap."
    },
    {
      "id": "C2",
      "input": "discover sem --slice num roadmap grande.",
      "expected": "Imprime o dado inteiro num só envelope assinado; o workflow nunca usa esse caminho, porque lê por --slice."
    },
    {
      "id": "C3",
      "input": "Declaração gravada de uma versão anterior com o texto 'agy' (não deveria existir, porque a 2.10.4 nunca o gravava).",
      "expected": "É lida pelas regras de sempre: digest, idade, repositório, ambiente e cobertura decidem; nenhuma regra especial."
    },
    {
      "id": "C4",
      "input": "A pasta .agents/ não existe mais depois do git rm.",
      "expected": "O teste E103 de nomes trata a pasta ausente como vazia e passa."
    },
    {
      "id": "C5",
      "input": "Um arquivo novo do plugin, fora de teste, cita run_workflow ou Antigravity fora da seção `## Antigravity` do README.",
      "expected": "O teste E103 falha listando caminho e linha."
    }
  ]
}
```
