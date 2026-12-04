# Spec E107 -- Agente do repositório para decisões delegadas

## Intenção

Card E107 do roadmap pós-2.10.4 (REQ-026, REQ-070; plano I5 do SRC-02). As decisões que a regra do dono manda delegar ao opus (DEC-021) rodaram em `general-purpose`, que começa com 44 a 49 mil tokens de contexto e refaz a exploração do repositório a cada chamada. O E107 cria um agente do repositório em `.claude/agents/`, opus, só leitura, sem skills, que recebe um pacote de decisão (pergunta, opções, caminhos e trechos) e devolve uma recomendação num formato fixo. A regra do dono não muda (DEC-021): muda só o tipo de agente que a cumpre. Meta: contexto inicial de até 16 mil tokens no primeiro `usage` do subagente.

## Escopo

**Dentro.**
- Arquivo novo `.claude/agents/decision-delegate.md`: frontmatter e corpo com o formato do pacote de decisão, as regras de leitura e o formato da resposta.
- Uma linha na seção Layout do `CLAUDE.md` da raiz, ao lado da do `plugin-reviewer` (`CLAUDE.md:47`), dizendo que decisões delegadas usam esse agente com o pacote (R8).

**Fora.**
- `plugins/productivity-tools/skills/roadmap-release/references/operator.md`: a regra "Each role runs on its plugin agent ... never `general-purpose`" (`operator.md:151`) e a das decisões em segundo plano (`operator.md:155`) já servem; o plugin não cita agente do repositório, e o E113 está mexendo no mesmo arquivo (R9).
- `tools/measure/collect.mjs` e `session-metrics.mjs`: a medição do critério 1 usa o coletor como está (R7).
- Qualquer agente do plugin (`plugins/*/agents/`), o `roadmap-release.js`, o `coordinator.js` e as libs embutidas (DEC-020).
- A regra do dono e a segunda escalada ao fable (DEC-021): ficam como estão; o agente só sinaliza quando a recomendação não tem ganho expressivo.

**O que não fazer.**
- Não dar ao agente Bash, Write, Edit, NotebookEdit, Agent nem Skill; não pré-carregar skills (`skills` ausente).
- Não usar chaves de frontmatter que o lint de agentes recusa (`hooks`, `mcpServers`, `permissionMode`, `initialPrompt`; lista em `.claude/rules/skills.md`).
- Não escrever no agente nomes de projeto, caminhos locais nem regras privadas do dono: o repositório é público.
- Não deixar o agente decidir push, tag, publicação, I3 ou I6 (DEC-015), nem responder autorização de efeito externo (DEC-019): devolve que é do dono em pessoa.

## Design

**Critério 1 (contexto inicial de até 16 mil tokens).** O contexto inicial de um subagente é o prompt de sistema, a definição das ferramentas, os CLAUDE.md carregados e a primeira mensagem (o pacote). O `general-purpose` passa de 44 mil porque traz todas as ferramentas, as deferidas e a lista de skills (SRC-02, plano item 6). O agente novo corta isso no frontmatter de `.claude/agents/decision-delegate.md`: `name: decision-delegate`, `description` em uma frase de quando usar, `tools: Read, Grep, Glob` (lista fechada, sem Bash, Skill nem Agent, logo sem lista de skills nem MCP), `model: opus`, `effort: medium`, sem `skills` e sem `omitClaudeMd` (R2, R3, R4). Os agentes do plugin, com essas ferramentas mais o Bash e os CLAUDE.md carregados, medem 14 a 16 mil (SRC-02), e o corpo deste agente fica abaixo de 4.000 caracteres, menor que o deles. O pacote tem teto de 12.000 caracteres, com caminhos `arquivo:linha` no lugar de colar arquivos (R5), para a primeira mensagem não estourar a meta. A medição usa o coletor do E108 sem mudança: `node tools/measure/collect.mjs --root <config>/projects --runs <manifesto fora do repositório com {"attempts":[{"n":1,"sessions":["<id da sessão>"]}]}> --out tools/measure/out/<rótulo>` grava `collect.json`; o `--root` é a pasta pai das pastas de projeto, porque `listSessions` percorre cada subpasta dele atrás dos `.jsonl` (`plugins/productivity-tools/skills/roadmap-release/scripts/transcript-reader.mjs:185-194`). A chamada do Agent usa uma `description` que começa com `decisao` (por exemplo `E105: decisao spec`), para não cair no `ROLE_RULES` de `session-metrics.mjs:208-231`. O grupo do agente aparece em `roles` como `agent:free:8a47e7e8` (o `namesOf` de `tools/measure/collect.mjs:55-64` troca tipo de agente fora de `KNOWN_TYPES`, `collect.mjs:39`, pelos 8 primeiros hexadecimais do sha256 do nome; o de `decision-delegate` é `8a47e7e8`). O campo `firstRequest.context` desse grupo (média do `input + cacheWrite5m + cacheWrite1h + cacheRead` da primeira requisição, `collect.mjs:68` e `collect.mjs:144-149`) é o número que o orquestrador compara com 16.000 e registra no log do roadmap (R7). Se passar, o primeiro ajuste reversível é `omitClaudeMd: true` (R4).

**Critério 2 (G4, `claude plugin validate .`).** O arquivo novo fica fora de `plugins/` e de `.claude-plugin/marketplace.json`, então não muda nada do que o validador lê; o frontmatter usa só chaves da lista de agentes (`.claude/rules/skills.md`, mesma forma do `.claude/agents/plugin-reviewer.md:1-5`). A linha do `CLAUDE.md` também não é lida pelo validador. O G4 roda como nos outros cards (spec do E103, seção Gates).

**Corpo do agente: pacote de decisão (REQ-026).** O corpo, em inglês como o `plugin-reviewer.md` (R1), define o pacote que o orquestrador manda, com estas seções, nesta ordem: `Question` (uma pergunta fechada); `Context` (card, DECs e REQs citados por id, uma linha cada); `Options` (duas ou mais, cada uma com custo e reversibilidade estimados pelo orquestrador); `Paths` (arquivos a ler, como `arquivo:linha` ou faixa); `Excerpts` (trechos curtos que o orquestrador já leu); `Constraints` (DECs vigentes e itens do "não fazer" do `state.md` que tocam a pergunta). O agente lê todos os caminhos de `Paths` antes de recomendar (mitigação do risco do card) e pode usar Grep e Read além deles só para conferir um fato que o pacote afirma ou que falta. Fatos de histórico git vêm no `Excerpts`; se faltarem, o agente os lista em `Missing` (R2).

**Corpo do agente: resposta.** Bloco fixo com: `Recommendation` (a opção escolhida, por letra ou nome do pacote); `Basis` (fontes citadas por id ou `arquivo:linha`); `Cost if wrong` (`low`, `medium`, `high`); `Reversible` (`yes` ou `no`); `Scope` (`local`, `contract`, `global`); `Contradicts` (id de DEC ou `none`); `Expressive gain` (`yes` ou `no`, para o orquestrador decidir a segunda escalada ao fable pela DEC-021); `Missing` (o que faltou no pacote, ou `none`) (R6). O agente nunca pergunta nem devolve escolha aberta: sempre recomenda uma opção. Duas saídas fixas sem recomendação: `owner-only` quando a pergunta é push, tag, publicação, I3 ou I6 (DEC-015), e `needs-data` quando a decisão depende de dado que não está no repositório nem no pacote (credencial, gasto não aprovado, dado de produção).

**CLAUDE.md.** Uma linha nova na seção Layout, logo depois de `CLAUDE.md:47`: `.claude/agents/decision-delegate.md`: opus, read-only; delegated decisions go to it (never `general-purpose`) with the decision package its body defines. O arquivo tem 60 linhas e 5,3 KB, longe dos tetos de 200 linhas e 24 KB do próprio `CLAUDE.md`. Edita-se o `CLAUDE.md`, nunca o `AGENTS.md`, que é link para ele.

## Deixado para o plano

- Texto exato do corpo do agente dentro do teto de 4.000 caracteres e da linha do `CLAUDE.md`.
- Classificação de nível pelo orquestrador (DEC-014 e `operator.md:137-145`): a definição de agente é caminho sensível na lista do plugin; o arquivo aqui é do repositório, e a classificação fica com o orquestrador.
- Conferências antes de integrar, pelo rito da DEC-024: G4 e o lint (`lint-plugin.mjs`) não leem `.claude/agents/`; conferir o frontmatter à mão contra a lista de chaves de `.claude/rules/skills.md`.
- O agente é invocável na próxima delegação depois que o arquivo estiver na árvore de trabalho da sessão (`.claude/agents/` já existe; reference:648). Se a sessão roda noutra worktree ou checkout, só depois de o arquivo chegar lá. Conferir na lista de tipos do Agent antes da primeira decisão. O AC1 usa a próxima decisão delegada real, sem gasto extra.

```json data
{
  "schema": "spec/1",
  "id": "E107",
  "title": "Agente do repositório para decisões delegadas",
  "mode": "interactive",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dada uma decisão delegada ao agente novo, quando se lê o primeiro usage do subagente, então o contexto inicial é de até 16 mil tokens (SRC-02) {verify: human; evidence: orquestrador, com script que lê a transcrição, registrado no log}"
    },
    {
      "id": "AC2",
      "text": "Dado o agente novo, quando o G4 roda, então o repositório continua válido {verify: test; evidence: claude plugin validate .}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Qual o nome e o idioma do agente?",
      "decision": "decision-delegate, com descrição e corpo em inglês.",
      "basis": "O agente do repositório que já existe, .claude/agents/plugin-reviewer.md, é em inglês, e o nome em kebab-case diz o papel.",
      "alternative": "Nome e corpo em português (decisor).",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Quais ferramentas o agente recebe, e o Bash entra para ler o histórico git?",
      "decision": "tools: Read, Grep, Glob; sem Bash. Fatos de histórico git vêm no Excerpts, ou o agente os lista em Missing.",
      "basis": "A lista tools fecha Skill, Agent e MCP, mas não restringe argumentos: com Bash o só leitura dependeria da prosa; o orquestrador já lê o histórico e o leva no pacote.",
      "alternative": "Bash restrito em prosa a git de leitura.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Qual esforço o agente usa?",
      "decision": "effort: medium no frontmatter, com model: opus.",
      "basis": "Decisões delegadas rodam em opus com esforço médio na política de roteamento do dono; a chamada ainda pode subir o esforço quando a decisão pedir.",
      "alternative": "effort: high por padrão, mais caro em toda chamada.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "O agente carrega os CLAUDE.md (omitClaudeMd)?",
      "decision": "Carrega: sem omitClaudeMd. Se o AC1 medir acima de 16 mil, o primeiro ajuste é omitClaudeMd: true.",
      "basis": "As regras do repositório no CLAUDE.md (versões, frontmatter, publicação) entram em decisões; os agentes do plugin medem 14 a 16 mil com elas (SRC-02).",
      "alternative": "omitClaudeMd: true já de início, com menos contexto e o risco de decidir sem as regras do repositório.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Qual o formato e o tamanho do pacote de decisão?",
      "decision": "Seções Question, Context, Options, Paths, Excerpts e Constraints, nessa ordem, com teto de 12.000 caracteres e caminhos arquivo:linha no lugar de arquivos colados.",
      "basis": "SRC-02 (I5) define o pacote como pergunta, opções, caminhos e trechos; a primeira mensagem conta no contexto inicial do AC1.",
      "alternative": "Pacote livre, sem teto, que pode estourar os 16 mil sozinho.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "Qual o formato da resposta do agente?",
      "decision": "Bloco fixo Recommendation, Basis, Cost if wrong, Reversible, Scope, Contradicts, Expressive gain e Missing; saídas owner-only (DEC-015 e DEC-019) e needs-data sem recomendação.",
      "basis": "Os campos são os que o orquestrador grava numa DEC; Expressive gain alimenta a segunda escalada ao fable da DEC-021.",
      "alternative": "Resposta em prosa livre, que o orquestrador teria de reinterpretar a cada vez.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R7",
      "question": "Qual script lê a transcrição para o AC1?",
      "decision": "tools/measure/collect.mjs do E108, sem mudança, lendo firstRequest.context do grupo agent:free:8a47e7e8.",
      "basis": "O coletor já calcula a média do contexto da primeira requisição por papel (collect.mjs:144-149) e troca o tipo de agente desconhecido pelo hash do nome (collect.mjs:55-64).",
      "alternative": "Acrescentar decision-delegate ao KNOWN_TYPES do coletor, mexendo em tools/measure fora da peça do card.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R8",
      "question": "Como o orquestrador fica sabendo do agente novo?",
      "decision": "Uma linha na seção Layout do CLAUDE.md da raiz, ao lado da do plugin-reviewer.",
      "basis": "O CLAUDE.md é lido por toda sessão no repositório e já aponta o outro agente do repositório (CLAUDE.md:47).",
      "alternative": "Só a description do agente, que o orquestrador pode não associar à regra de delegação.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R9",
      "question": "O operator.md do plugin passa a citar o agente?",
      "decision": "Não; o operator.md fica como está.",
      "basis": "O agente é do repositório, não do plugin que o consumidor instala; operator.md:151 e operator.md:155 já pedem agente próprio e execução em segundo plano, e o E113 em execução mexe no mesmo arquivo.",
      "alternative": "Nomear o agente no operator.md, que apontaria o consumidor para um arquivo que ele não tem.",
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
      "input": "Pacote cita um caminho que não existe ou omite um fato de que a decisão depende, inclusive de histórico git.",
      "expected": "O agente confere com Grep e Read, recomenda com o que leu e lista a falta em Missing."
    },
    {
      "id": "C2",
      "input": "A pergunta é sobre push, tag, publicação, I3 ou I6.",
      "expected": "O agente devolve owner-only citando a DEC-015, sem recomendação."
    },
    {
      "id": "C3",
      "input": "A decisão depende de credencial, gasto não aprovado ou dado fora do repositório.",
      "expected": "O agente devolve needs-data dizendo o que falta, sem inventar valor."
    },
    {
      "id": "C4",
      "input": "Nenhuma opção traz ganho expressivo sobre as outras.",
      "expected": "O agente recomenda uma mesmo assim e marca Expressive gain: no, para o orquestrador decidir a segunda escalada."
    },
    {
      "id": "C5",
      "input": "O primeiro usage medido passa de 16 mil tokens.",
      "expected": "O AC1 fica vermelho no log, e o ajuste seguinte é omitClaudeMd: true (R4) ou um pacote menor (R5)."
    }
  ]
}
```
