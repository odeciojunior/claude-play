# Spec E65 -- Spec do pacote agy

## Intenção

Definir o gerador de pacote nativo do Antigravity (`agy`) para o plugin `productivity-tools` (issue #16, SRC-04), sem escrever o código do gerador neste roadmap (DEC-009: "#16 só spec"). Esta spec é a própria entrega: não haverá plano nem tarefas no roadmap pós-2.7.0. Um roadmap futuro, com o acoplamento do agy pedido pelo dono, implementa o que está aqui.

O pacote resolve três problemas medidos na #16 (agy 1.5.16, sondas não reproduzidas depois, SRC-04): `agy plugin validate` reprova os 7 `agents/*.md` no formato do Claude Code (`tools` escalar e `model: opus`); reprova o `source` em texto de `.claude-plugin/marketplace.json` (espera a struct `manifestSource`); e o `roadmap-release` fica fora do catálogo `<skills>` por `disable-model-invocation: true`, por desenho (DEC-049/DEC-275, `docs/plans/productivity-tools-agy/spec.md:22`). A fonte do plugin continua sendo a do Claude Code; o pacote é derivado dela.

Fatos sobre o formato de plugin e de marketplace do agy vêm só da #16, da spec `docs/plans/productivity-tools-agy/spec.md:208` e do README do plugin. Nenhuma documentação externa foi conferida nesta spec (ferramentas de busca indisponíveis nesta execução): os nomes de campo do manifesto e da struct `source` do agy estão marcados como não verificados e ficam isolados em constantes (R3, H1).

## Escopo

### Dentro

- Gerador `tools/agy-pack/agy-pack.mjs` (Node >= 18, sem dependências, não publicado no marketplace, como `tools/measure/`), com teste em `tools/agy-pack/agy-pack.test.mjs`, coberto pelo glob do G1 (`"tools/**/*.test.mjs"`).
- Saída padrão em `tools/agy-pack/out/`, ignorada no `.gitignore` (como `tools/measure/out/`).
- Leitura dos corpos de agente pelo pacote em `plugins/productivity-tools/scripts/agy-bridge.py` (`load_agent_body`, `with_tool_note`), com teste em `scripts/agy-bridge.test.mjs`.
- Seção "Antigravity (agy)" do `plugins/productivity-tools/README.md`: gerar e instalar o pacote e invocar o `roadmap-release` explicitamente.

### Fora

- Código do gerador neste roadmap (DEC-009); o README só muda quando o gerador existir.
- Alterar `.claude-plugin/marketplace.json`, `plugins/productivity-tools/.claude-plugin/plugin.json`, os `agents/*.md` ou o frontmatter de qualquer `SKILL.md` da fonte.
- Empacotar os outros plugins do marketplace (`marketplace-tools`, `sql-server-tools`, `mcp-sql-server`): nenhum tem caminho agy.
- Publicar o pacote em registro do agy, subir versão ou criar tag (DEC-007).

### O que não fazer

- Não executar `agy`, `agy plugin validate` nem `agy plugin install` em teste ou critério: o acoplamento do agy só roda a pedido do dono (H1).
- Não acrescentar texto do agy a nenhum `SKILL.md` da fonte (REQ-033; `prose-budget.test.mjs` do `plan-coordinator` e do `roadmap-planner`).
- Não criar `.antigravity-plugin/plugin.json` dentro de `plugins/productivity-tools/`: `independence.test.mjs:313` exige que não exista, porque ele faz o agy validar os `agents/*.md` da fonte.
- Não apagar pasta de saída que o gerador não criou.

## Design

### Critério 1 -- as quatro decisões e o conflito das fontes

**Agentes do Claude Code fora do pacote (REQ-031, R1).** A REQ-031 está a-esclarecer porque SRC-04 manda excluir os `agents/*.md` e SRC-14 (bloco G1, `docs/plans/2026-11-25-correcoes-issues-plan.md:254`) registra que skills os leem do disco. A spec resolve assim: "fora do pacote" quer dizer que as definições de agente do Claude Code (os arquivos com frontmatter em `agents/`) não entram, de modo que o loader do agy não encontra agente nenhum para validar. O texto que os workflows e as skills leem como instrução continua no pacote, como dado, em `agent-bodies/<nome>.md`: o corpo sem frontmatter, extraído pela mesma regra de `load_agent_body` (`scripts/agy-bridge.py:158-163`: BOM removido, CRLF para LF, frontmatter retirado). O gerador lê todos os `agents/*.md` (hoje 7), então um agente novo entra sem mudar o gerador.

**Como excluir sem quebrar quem lê do disco (R2).** São dois leitores, e os dois foram lidos no código:
- `scripts/agy-bridge.py:158` (`load_agent_body`), usado por `coordinator-agy.py` e `roadmap-release-agy.py`. Passa a procurar `agents/<nome>.md` e, se ele não existir, `agent-bodies/<nome>.md`. A ordem mantém a fonte idêntica, e o teste AC7 de `agy-bridge.test.mjs:265-272` (corpo exato) segue verde. Um teste novo cobre a pasta só com `agent-bodies/`.
- `skills/spec-writer/SKILL.md:17` e `skills/plan-writer/SKILL.md:28` e `:38` mandam o subagente do agy ler `<skill_dir>/../../agents/<nome>.md`. A fonte não muda. Na cópia empacotada desses dois arquivos, e só neles, o gerador troca o literal `../../agents/` por `../../agent-bodies/`. Ele exige exatamente 3 ocorrências e falha, sem gravar nada, se a contagem for outra. Todo outro byte, CRLF incluído, fica igual ao da fonte.

Com isso a lacuna do README "spec-writer e plan-writer leem o agente do disco e ficam sem a nota" pode fechar no pacote (R7). O gerador grava cada `agent-bodies/<nome>.md` como `load_agent_body(fonte) + '\n\n' + AGY_TOOL_NOTE`, sem quebra de linha final, com a nota lida de `scripts/agy-bridge.py:167` (fonte única, nunca copiada à mão). `with_tool_note` (`agy-bridge.py:170-172`) devolve `body + '\n\n' + prompt` quando `body.endswith('\n\n' + AGY_TOOL_NOTE)`; nos outros casos segue devolvendo `body + '\n\n' + AGY_TOOL_NOTE + '\n\n' + prompt`. Assim o prompt montado no pacote é igual, byte a byte, ao montado na fonte. O teste E52 AC1 de `agy-bridge.test.mjs` continua valendo para a fonte, que não tem a nota no corpo.

**Origem de cada plugin como estrutura (REQ-032, R3).** O gerador escreve um marketplace próprio do agy em `<out>/marketplace.json`. No topo, `name` e `owner` são copiados de `.claude-plugin/marketplace.json`, e `plugins` lista só os plugins empacotados (por padrão `productivity-tools`). Em cada entrada, `name`, `description`, `author`, `license` e `keywords` vêm da entrada correspondente de `.claude-plugin/marketplace.json`. O `source` sai como objeto, construído por uma função única `agySource(relPath)`, nunca como texto, com `relPath` igual a `./productivity-tools` (relativo a `<out>`). Os nomes de campo do topo (`name`, `owner`, `plugins`) e os da struct (`manifestSource` na mensagem de erro da #16) não estão verificados e ficam numa mesma constante do gerador. O `.claude-plugin/marketplace.json` continua com `source` em texto: o Claude Code depende dele; o `lint-plugin.mjs` só exige a entrada pelo `name` e sem `version` (`lint-plugin.mjs:516-527`). O manifesto `<out>/productivity-tools/.antigravity-plugin/plugin.json` sai de `plugins/productivity-tools/.claude-plugin/plugin.json` (`name`, `version`, `description`, `author`, `license`, `keywords`), também com o conjunto de campos não verificado e isolado numa constante.

Layout do pacote:

```
<out>/.agy-pack                     marcador do gerador (R6)
<out>/marketplace.json              marketplace agy, source em struct
<out>/productivity-tools/
  .antigravity-plugin/plugin.json
  agent-bodies/<nome>.md            corpo + AGY_TOOL_NOTE
  skills/ lib/ scripts/ README.md   cópia byte a byte da fonte, sem *.test.mjs, salvo a troca de R2
```

Ficam fora `agents/`, `.claude-plugin/` e todo `*.test.mjs`. Os testes saem porque nove arquivos de teste leem `../agents/` (entre eles `agent-contracts.test.mjs:8`, `prompts.test.mjs:14`, `flow.test.mjs:2892` e `spec-tool.test.mjs:557`) e `independence.test.mjs:306-321` lê a raiz do repositório: todos falhariam no pacote. Nada os usa em tempo de execução: nenhum arquivo que não é teste importa um `*.test.mjs`, e as menções em `make-sandbox.mjs`, `roadmap-release.js`, nas referências e nos fixtures são texto de exemplo, não carga de módulo (conferido por busca no plugin). Os testes rodam na fonte, pelo G1. `scripts/fixtures/` e os `fixtures/` dos workflows entram: `spec-author` lê `fixtures/spec-tool/spec.md` ao lado do `spec-tool.mjs`, e `plan-author` lê `fixtures/plan-tool/plan.md` e `fixtures/spec-tool/spec.md` (`agents/plan-author.md:50`). Os workflows `coordinator.js` e `roadmap-release.js` também precisam estar no pacote, porque `agy-bridge.py` extrai deles os schemas.

**Texto do agy fora dos SKILL.md (REQ-033, R4).** Nenhuma instrução nova do agy entra em `SKILL.md`, nem na fonte nem no pacote. A única diferença de bytes no pacote é a troca de caminho de R2, que não acrescenta texto. O texto do agy (gerar, registrar, invocar) mora na seção "Antigravity (agy)" do README do plugin, que já tem as notas de `skills.json`, `--add-dir` e validação (`README.md:78-92`). O teste do gerador compara cada `SKILL.md` empacotado com a fonte: iguais, salvo as 3 trocas.

**Invocação explícita do roadmap-release (REQ-034, R5).** O pacote mantém `disable-model-invocation: true` (`skills/roadmap-release/SKILL.md:5`; DEC-049/DEC-275), sem mexer no frontmatter. O README passa a dizer que, no agy, quem quer rodar o `roadmap-release` pede explicitamente que o agente leia `<pasta do plugin>/skills/roadmap-release/SKILL.md` e o siga, com os argumentos do pedido (por exemplo `dry-run E18`). Em `agy -p` vale o mesmo `--add-dir "<pasta do plugin>"` que o README já pede. O próprio `SKILL.md` leva ao `roadmap-release-agy.py` por `run_workflow`. Que outra forma de invocação o agy aceita (barra, menção) não foi verificado e não entra no README sem a sonda de H1.

### Critério 2 -- lint do plugin

Esta entrega só cria `docs/plans/pos-2-7-0-E65/spec.md`; nada dentro de `plugins/productivity-tools/` muda. Antes da spec, `node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools` deu 58 OK, 0 WARN e 0 FAIL nesta árvore. Quando o gerador for implementado, ele também não muda o lint: a saída fica fora de `plugins/` (R6), e as mudanças em `agy-bridge.py` e no README não tocam frontmatter nem manifesto.

## Lacunas do agy no README (definição de pronto da fase)

A lista "Open gaps" de `plugins/productivity-tools/README.md:85-92` tem as quatro conhecidas: sem pacote nativo (#16), spec-writer e plan-writer sem a nota, base não medida antes da descoberta, escolha do dono como ruling do executor (#32). Tem ainda `BASH_RUN`/`CMD_CAP`, a falta de item de paridade no checklist e o runtime simulado. Esta spec não muda o README. Ficam de fora da lista, e são só registro para o dono: os quatro achados menores do agy no `state.md` (E63: passo sem arquivos sem status da árvore, pacote antigo legível no fallback, `reread_checks` sem conferir o `command`, `agents/final-reviewer.md:35` e `:48` desatualizados) e a falta de instrução de invocação explícita do `roadmap-release` (R5).

## Deixado para o plano

Não haverá plano neste roadmap. O plano do roadmap que implementar o gerador decide: a divisão em tarefas (sugestão: gerador e teste; `agy-bridge.py` e teste; README e `.gitignore`), os nomes dos testes, a opção `--check` (gerar em pasta temporária e comparar) e o texto exato do README. As constantes de R3 só se confirmam com a sonda de H1.

```json data
{
  "schema": "spec/1",
  "id": "E65",
  "title": "Spec do pacote agy",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dada a spec escrita, quando o dono delegado a revisa, então ela decide agentes fora do pacote, origem em estrutura, texto fora dos SKILL.md e invocação explícita {verify: human; evidence: spec do E65 aprovada, citada no log do roadmap}"
    },
    {
      "id": "AC2",
      "text": "Dado o branch com a spec, quando o lint do plugin roda, então continua sem falha {verify: test; evidence: node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "REQ-031 (a-esclarecer): o que significa deixar os agentes do Claude Code fora do pacote agy?",
      "decision": "O pacote não contém agents/ nem .claude-plugin/; os corpos dos agentes entram como dado em agent-bodies/<nome>.md, extraídos pela regra de load_agent_body (scripts/agy-bridge.py:158-163), para todos os agents/*.md.",
      "basis": "SRC-04 (#16) exclui agents/*.md porque o agy os valida e reprova; SRC-14 (correcoes-issues-plan.md:254) mostra que spec-writer, plan-writer e os workflows .py leem os corpos do disco. Fora a definição, fica o texto: as duas fontes são atendidas.",
      "alternative": "Excluir agents/ sem levar os corpos, o que quebra spec-writer, plan-writer e os workflows .py no agy; ou reescrever o frontmatter no formato do agy, o que registra 7 agentes no agy, contra a #16.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Como excluir os agentes sem quebrar as skills e os workflows que os leem do disco?",
      "decision": "load_agent_body procura agents/<nome>.md e, se não existir, agent-bodies/<nome>.md; na cópia empacotada de spec-writer/SKILL.md e plan-writer/SKILL.md o gerador troca ../../agents/ por ../../agent-bodies/, exigindo exatamente 3 ocorrências, e falha sem gravar se a contagem mudar.",
      "basis": "Leitores conferidos no código: agy-bridge.py:158, spec-writer/SKILL.md:17, plan-writer/SKILL.md:28 e :38. A fonte fica intacta, então o AC7 de agy-bridge.test.mjs e os testes do Claude Code não mudam.",
      "alternative": "Escrever nos SKILL.md da fonte um segundo caminho para o pacote agy, o que põe texto do agy nos SKILL.md (contra a REQ-033).",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Como a origem de cada plugin vira estrutura no marketplace do agy?",
      "decision": "O gerador escreve <out>/marketplace.json com name e owner copiados de .claude-plugin/marketplace.json e plugins só com os empacotados, metadados copiados da entrada de cada um e source como objeto, montado pela função única agySource(relPath) com relPath ./productivity-tools (relativo a <out>); os nomes de campo do topo e da struct ficam numa mesma constante marcada como não verificada, e os do manifesto .antigravity-plugin/plugin.json em outra. .claude-plugin/marketplace.json não muda.",
      "basis": "A #16 mede que o agy espera a struct manifestSource em plugins.0.source; o Claude Code lê o source em texto atual, e o lint-plugin.mjs só exige a entrada pelo name e sem version (lint-plugin.mjs:516-527). A forma exata da struct não foi conferida (sondas da #16 não reproduzidas, sem documentação lida).",
      "alternative": "Trocar o source de .claude-plugin/marketplace.json por objeto, servindo os dois hosts com um arquivo só, o que arrisca a instalação no Claude Code com base em formato não verificado.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Onde fica o texto específico do agy?",
      "decision": "Na seção Antigravity (agy) do README do plugin e no próprio gerador; nenhum SKILL.md recebe texto do agy, e no pacote cada SKILL.md é byte a byte o da fonte, salvo as 3 trocas de caminho de R2, conferidas pelo teste do gerador.",
      "basis": "REQ-033 e a #16: prose-budget.test.mjs aperta o plan-coordinator (5.814 B LF de 6.000) e o roadmap-planner; o README já guarda as notas do agy (README.md:78-92).",
      "alternative": "Um AGY.md gerado dentro de cada skill empacotada, que multiplica texto e não é lido pela descoberta.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Como o roadmap-release é invocado explicitamente no agy?",
      "decision": "O pacote mantém disable-model-invocation: true; o README diz que a pessoa pede ao agente que leia <pasta do plugin>/skills/roadmap-release/SKILL.md e o siga com os argumentos do pedido, com --add-dir em agy -p; outras formas de invocação não entram sem a sonda de H1.",
      "basis": "DEC-049/DEC-275 tornam a ocultação parte do desenho (productivity-tools-agy/spec.md:22); a #16 mede 10 de 11 skills no catálogo e leitura de disco bloqueada em -p sem --add-dir.",
      "alternative": "Remover disable-model-invocation na cópia empacotada, expondo o workflow à invocação pelo modelo e desfazendo a DEC-275 só no agy.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "Onde fica o gerador, o que ele empacota e onde grava?",
      "decision": "tools/agy-pack/agy-pack.mjs, Node >= 18 sem dependências, teste em tools/agy-pack/agy-pack.test.mjs; empacota só productivity-tools por padrão; grava em tools/agy-pack/out/ (no .gitignore) ou em --out fora de plugins/, e só apaga uma saída anterior que tenha o marcador .agy-pack.",
      "basis": "A #16 e SRC-14 nomeiam tools/agy-pack; tools/measure já segue o padrão de ferramenta não publicada com saída ignorada; os outros plugins não têm caminho agy.",
      "alternative": "Script dentro de plugins/productivity-tools/scripts, que entra no pacote do Claude Code e no lint.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R7",
      "question": "Os corpos empacotados levam a nota de ferramentas do agy?",
      "decision": "Sim: cada agent-bodies/<nome>.md é load_agent_body(fonte) + '\\n\\n' + AGY_TOOL_NOTE, sem quebra de linha final, com a nota lida de scripts/agy-bridge.py:167; with_tool_note devolve body + '\\n\\n' + prompt quando body.endswith('\\n\\n' + AGY_TOOL_NOTE), e o prompt fica igual ao da fonte.",
      "basis": "Fecha no pacote a lacuna do README em que spec-writer e plan-writer leem o agente do disco sem a nota; a nota tem fonte única e a fonte continua sem ela, então o teste E52 AC1 segue válido.",
      "alternative": "Corpos sem a nota, deixando a lacuna aberta também no pacote.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": [
    {
      "id": "H1",
      "kind": "data",
      "what": "Sonda do agy sobre o pacote gerado: agy plugin validate do pacote e de <out>/marketplace.json, e a forma de invocação explícita aceita, rodada pelo dono ou a pedido direto dele.",
      "why": "Os nomes de campo da struct source e do manifesto .antigravity-plugin/plugin.json não estão verificados, e o acoplamento do agy só roda a pedido do dono.",
      "blocking": false,
      "workaround": "O gerador isola esses nomes em constantes e o teste confere a estrutura sem rodar o agy; o README marca o pacote como não validado no agy até a sonda."
    }
  ],
  "externalEffects": [],
  "edgeCases": [
    {
      "id": "C1",
      "input": "spec-writer/SKILL.md e plan-writer/SKILL.md somam um número de ocorrências de ../../agents/ diferente de 3.",
      "expected": "O gerador falha com mensagem que cita a contagem e não grava nada na saída."
    },
    {
      "id": "C2",
      "input": "A pasta de saída já existe sem o marcador .agy-pack, ou fica dentro de plugins/.",
      "expected": "O gerador recusa e não apaga nem grava nada."
    },
    {
      "id": "C3",
      "input": "Um SKILL.md com CRLF na fonte.",
      "expected": "A cópia empacotada mantém CRLF; só o trecho do caminho muda."
    },
    {
      "id": "C4",
      "input": "Um agents/*.md com BOM e CRLF.",
      "expected": "agent-bodies/<nome>.md é exatamente o que load_agent_body devolve para a fonte, mais '\\n\\n' e a AGY_TOOL_NOTE, sem quebra de linha final; with_tool_note monta no pacote o mesmo prompt que monta na fonte."
    },
    {
      "id": "C5",
      "input": "Plugin pedido que não está em .claude-plugin/marketplace.json.",
      "expected": "O gerador falha com o nome do plugin e não grava nada."
    }
  ]
}
```
