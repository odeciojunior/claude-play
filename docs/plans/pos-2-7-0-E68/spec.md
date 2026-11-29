# Spec E68 -- Tracker sem falso aviso de marcador e com ratificação na revisão

## Intenção

Fechar as duas partes da issue #38 que a DEC-012 mantém no escopo (REQ-046, REQ-047). Primeiro, o aviso `[markers]` do checker deixa de contar `ASSUMPTION` e `UNSOURCED` citados no Changelog e no Histórico de versões da estratégia, que registram o passado e não são afirmações em aberto. Segundo, a receita de revisão do tracker passa a mandar ratificar, antes de aprovar a revisão, a decisão do executor ainda pendente que a revisão absorve ou cita. Esse caso hoje só aparece como `[executor-decision-pending]` no fim do roadmap, como aconteceu com a DEC-038 do roadmap pós-2.6.0.

## Escopo

Dentro:
- `plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs`: a contagem de marcadores, fora do bloco `<embed>` (linhas 27 a 411).
- `plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.test.mjs`: testes novos da contagem.
- `plugins/productivity-tools/skills/roadmap-tracker/references/events/09-revision.md`: ratificação na revisão.
- `plugins/productivity-tools/skills/roadmap-planner/references/formats.md`: uma frase do § 4, que descreve o aviso (é o contrato que o checker aplica, `.claude/rules/roadmap-checker.md`).

Fora:
- Os subcomandos `add-measurement`, `add-release`, `remove-pending` e de atualização do `now` pedidos na #38 (DEC-012).
- Um aviso novo no checker para a decisão do executor pendente citada pela estratégia: a DEC-012 manda documentar, não verificar.
- `plugins/productivity-tools/lib/roadmap-format.mjs` e os alvos do embed.

O que não fazer:
- Não mexer na linha 1 do checker (`// check-roadmap 2.7.0 format 1`) nem na versão do plugin: as duas sobem juntas só na publicação, no branch de release (DEC-042 em `.claude/rules/roadmap-checker.md`).
- Não trocar nem editar nenhuma cópia vendorizada do checker (`docs/plans/*/check-roadmap.mjs`, `docs/reports/**/check-roadmap.mjs`). O tracker nunca troca o checker vendorizado em silêncio: a troca é o evento § 10 (`events/10-checker-refresh.md`), depois da publicação (E67).
- Não mudar o `format 1` nem o fixture `fixtures/valid/`, que segue com 0 erros e 0 avisos.
- Não rodar a suíte inteira durante a escrita do plano: só os arquivos de teste isolados citados abaixo. O G1 inteiro roda antes de integrar.

## Design

**AC1 e AC2 (contagem fora do histórico).** Em `check-roadmap.mjs`, o bloco `// ---- markers ----` (hoje nas linhas 924 a 929) passa a contar sobre o texto da estratégia sem as seções de histórico, e não mais sobre `r.strategy` inteiro. Uma função local nova, ao lado de `blankCommandText` (linha 421), recebe o texto e devolve-o sem as seções de histórico. Ela divide o texto por `'\n'` em duas listas paralelas: a original e a de `scanFences(text, false).text`, a função já exportada do bloco embed (linha 84). `scanFences` troca por espaços as linhas dentro de blocos de código com ``` ou ~~~ e preserva o número de linhas. Os títulos são procurados só na lista de `scanFences`, então um `## Changelog` de exemplo dentro de um bloco de código não abre nem fecha seção de histórico e não esconde marcadores reais. Os marcadores são contados na lista original, então um marcador dentro de um bloco de código fora do histórico continua contado, como hoje. Uma seção abre a cada título de nível 1 ou 2 (`^#{1,2}\s`, com o `\r` final tirado). As linhas da seção são descartadas quando o título de nível 2, sem espaços nas pontas e comparado sem distinção de maiúsculas, está no conjunto `HISTORY_HEADINGS` = `changelog`, `version history`, `histórico de versões`. Esses são os valores de `changelog` e `history` em `HEADINGS` de `plugins/productivity-tools/skills/roadmap-planner/scripts/scaffold.mjs` (en e pt). A seção vai até o próximo título de nível 1 ou 2, e títulos `###` dentro dela continuam descartados. Um título `### Changelog` dentro de um card não abre seção de histórico. Títulos setext (texto sublinhado por `---` ou `===`) não são reconhecidos: um título setext logo depois de uma seção de histórico não a fecharia. Esse limite fica aceito, já que o repositório não tem título setext e o scaffold só gera títulos ATX. O laço sobre `v.markers` e a mensagem `N ASSUMPTION/UNSOURCED marker(s) in the strategy` não mudam. Só o texto de entrada muda, então um marcador em Premissas continua contado (AC2), e a contagem só inclui o que está fora do histórico. Testes novos em `check-roadmap.test.mjs`, com `fixture` e `rep` sobre `fixtures/valid/strategy.md`:
- marcador só no Changelog (na linha `- v1.0 (2026-01-01): first version.`): sem `markers`.
- marcador só na tabela do Version history: sem `markers`.
- os títulos trocados por `## Changelog` e `## Histórico de versões` com marcador nelas: sem `markers`.
- marcador em Assumptions (`None recorded.`) e outro no Changelog: `markers` com contagem 1.
- título `## Assumptions` trocado por `## Premissas` com marcador nela (AC2): `markers` com contagem 1.
- um bloco de código ``` (e outro ~~~) dentro de um card com `## Changelog` de exemplo, seguido de um marcador fora do bloco antes do próximo título real: `markers` com contagem 1.
- `HISTORY_HEADINGS`, lido do checker exportado ou conferido pelo texto, contém em minúsculas todos os `changelog` e `history` de `HEADINGS` do scaffold. Assim um idioma novo no scaffold não passa sem o checker.

O teste `markers warning counts markers` (linha 315) fica como está. A frase do § 4 de `formats.md` ("the checker reports their count in the strategy as a warning", hoje na linha 128) passa a dizer que a contagem ignora as seções Changelog e Version history.

**AC3 (ratificação na revisão).** Em `references/events/09-revision.md`:
- Em "Review before proposing", um item novo: decisões de Origin `executor` com Status `vocab.decisionPending` que a proposta absorveria ou citaria.
- No modelo do § 1, uma linha nova `Ratify first: DEC-… (executor, pending)` logo abaixo de `Absorbs:`, omitida quando não houver nenhuma. A decisão pendente do executor aparece só nessa linha, nunca em `Absorbs`.
- No § 2, uma regra: a revisão não é aprovada enquanto uma decisão do executor citada estiver pendente. A pessoa ratifica cada uma antes, com `node "${CLAUDE_SKILL_DIR}/scripts/roadmap.mjs" ratify "<folder>" DEC-NNN [...]` (§ 18), e a ratificada passa para `Absorbs` na proposta aprovada. Ou a pessoa a rejeita pelo § 18 (`reject DEC-NNN --decision "<the owner's decision>"`; `--decision` é obrigatório, `roadmap.mjs:1323`). A rejeitada sai da proposta, que é refeita. A DEC nova que o `reject` cria entra na proposta refeita só quando tiver Contradicts preenchido.
- Sem pessoa presente, ou com `no questions`, nada é ratificado. O item pendente de aprovação do § 2 não repete o ID da decisão pendente: fica `approve strategy v<N+1> (absorbs DEC-…) after the pending ratify items`. O motivo é que `dropPendingFor` (`roadmap.mjs:564-576`) remove, no `ratify`, todo item pendente cujos DEC citados foram todos ratificados, e um item de aprovação que citasse a decisão sumiria sem a aprovação. O item `ratify DEC-NNN: …` já foi gravado pelo § 18, passo 3, e não é duplicado.
- No § 3, passo 1: o `ratify` vem antes de escrever a estratégia.

Orçamento de prosa (`plugins/productivity-tools/scripts/prose-budget.test.mjs`, `TARGET_LF` 29096). Medido pelo coordenador na base: o evento 9 carrega 22523 bytes e sobram 6573, o evento 3 sobra 8839 e a maior carga é a do evento 1, com 26390. `recipeLoadFiles` (linhas 62 a 71) não segue citações para `events/`, então citar o § 18 não soma arquivo. Citar `rubric-contradiction.md` somaria 4077 bytes, então o texto novo fala em "Contradicts preenchido" sem nomear a rubrica. O evento 9 carrega o § 5 de `formats.md`, que o E56 aumenta. O acréscimo em `09-revision.md` fica abaixo de 1500 bytes LF para manter folga depois do E56. A frase nova do § 4 de `formats.md` conta nas cargas dos eventos 2, 3 e 17, não na do 9, e é curta (menos de 100 bytes a mais).

**G5 e cópias.** A mudança fica fora do bloco `<embed>` e `lib/` não muda, então `embed.mjs --check` (G5) segue em dia sem regenerar alvo nenhum. Isso também evita conflito com o E56, que edita `roadmap-release.js`, um dos alvos do embed. A cópia vendorizada em `docs/plans/roadmap-pos-2-7-0/check-roadmap.mjs` continua idêntica à 2.7.0 e mostra o aviso antigo até o refresh do § 10 depois do E67.

## Deixado para o plano

- Divisão em tarefas: a contagem com os testes e a frase de `formats.md` numa tarefa, `09-revision.md` em outra.
- O nome exato da função e se `HISTORY_HEADINGS` é exportado ou conferido pelo texto do checker no teste (o checker importa só módulos `node:`, conforme o teste `script imports only node: modules`).
- Ordem de integração: não há série pendente no checker. O E61 já está na base deste branch e o E56 não toca `check-roadmap.mjs` nem `lib/`. A única colisão com o E56 é em `formats.md`, em trechos separados (§ 4 aqui, § 5 lá), resolvida no merge de quem entrar depois.
- Testes a rodar na tarefa: `node --test plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.test.mjs`, `plugins/productivity-tools/scripts/prose-budget.test.mjs`, `plugins/productivity-tools/skills/roadmap-planner/scripts/prose-budget.test.mjs`, `plugins/productivity-tools/skills/roadmap-planner/scripts/scaffold.test.mjs`, e o checker sobre `fixtures/valid`. Antes de integrar: G1, G2 e G5.
- A citação da revisão de `09-revision.md` no log do roadmap, que é a evidência do AC3, fica com o tracker no fecho do entregável.

```json data
{
  "schema": "spec/1",
  "id": "E68",
  "title": "Tracker sem falso aviso de marcador e com ratificação na revisão",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dado um marcador só no Changelog ou no Histórico de versões, quando o checker roda, então não sai o aviso de marcadores {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dado um marcador na seção Premissas, quando o checker roda, então o aviso continua {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.test.mjs}"
    },
    {
      "id": "AC3",
      "text": "Dada a referência plugins/productivity-tools/skills/roadmap-tracker/references/events/09-revision.md, quando lida, então manda ratificar a decisão do executor citada antes de aprovar a revisão {verify: human; evidence: plugins/productivity-tools/skills/roadmap-tracker/references/events/09-revision.md revisada, citada no log do roadmap}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Como o checker reconhece as seções Changelog e Histórico de versões, cujos títulos vêm no idioma do projeto?",
      "decision": "Pelo título de nível 2 comparado sem distinção de maiúsculas a um conjunto fixo (changelog, version history, histórico de versões), com um teste que exige que o conjunto cubra os títulos changelog e history de HEADINGS no scaffold.mjs.",
      "basis": "O formats.md § 5 manda títulos no idioma do projeto e o scaffold.mjs é a fonte desses títulos em en e pt. Comparar o texto não depende da ordem nem de seções opcionais, e o teste de sincronia pega um idioma novo.",
      "alternative": "Reconhecer por posição: a primeira seção de nível 2 e a penúltima, antes de Fontes.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Onde fica o código que tira as seções de histórico?",
      "decision": "Numa função local do check-roadmap.mjs, fora do bloco embed, sem tocar em lib/roadmap-format.mjs.",
      "basis": "Só o aviso de marcadores usa o recorte. Mexer na lib obriga a regenerar os quatro alvos do G5, entre eles o roadmap-release.js que o E56 edita em paralelo.",
      "alternative": "Pôr o recorte em lib/roadmap-format.mjs e regenerar os alvos do embed.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "O que fazer com as cópias vendorizadas do checker e com a linha 1?",
      "decision": "Nenhuma cópia vendorizada é editada ou trocada e a linha 1 fica em 2.7.0. As cópias recebem a mudança pelo refresh do evento 10 depois da publicação, quando a linha 1 subir no branch de release.",
      "basis": "Conforme a DEC-042 em .claude/rules/roadmap-checker.md, a linha 1 e a versão só sobem na publicação, e o tracker nunca troca o checker vendorizado em silêncio.",
      "alternative": "Copiar o checker novo para docs/plans/roadmap-pos-2-7-0 já neste entregável.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "O formats.md muda junto?",
      "decision": "Sim, só a frase do § 4 que descreve o aviso de marcadores. O E56 edita o § 5 do mesmo arquivo, um trecho separado, e quem integrar depois resolve um eventual conflito no merge.",
      "basis": "Segundo .claude/rules/roadmap-checker.md, formats.md é o contrato que o checker aplica e os dois lados mudam juntos. Deixar a frase como está descreveria um aviso que não existe mais.",
      "alternative": "Deixar formats.md intacto para não colidir com o E56.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Como a revisão trata a decisão do executor pendente que ela cita?",
      "decision": "A proposta lista essas decisões só numa linha Ratify first, nunca em Absorbs. A aprovação exige ratificar cada uma antes (ratify, § 18), ou rejeitá-la pelo § 18 (reject DEC-NNN --decision) e refazer a proposta. A DEC nova entra na proposta refeita só com Contradicts preenchido. Sem pessoa presente, nada é ratificado, e o item de aprovação não repete o ID: diz 'after the pending ratify items'.",
      "basis": "A DEC-012 manda documentar a ratificação na revisão. O § 2 de 09-revision.md já proíbe tratar pré-aprovação como aprovação, e ratify e reject já existem em roadmap.mjs. Como dropPendingFor (roadmap.mjs:564-576) apaga o item pendente cujos DEC foram todos ratificados, o item de aprovação não pode citar a decisão.",
      "alternative": "Um aviso novo no checker para uma decisão do executor pendente citada pela estratégia.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "E um título de histórico fora do conjunto exato (outro idioma, outro nome, numerado, com sufixo, com ## no fim, recuado ou setext)?",
      "decision": "A seção é contada como hoje, e o aviso pode aparecer. A estratégia evolucao-skills, com '## Registro de mudanças', é um caso aceito.",
      "basis": "Errar para o lado do aviso falso é o comportamento atual e não esconde um marcador real. O teste de sincronia com o scaffold cobre os idiomas que o planner gera.",
      "alternative": "Ignorar também títulos parecidos por heurística (history, histórico, historial).",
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
      "input": "Marcador em Premissas e outro no Changelog.",
      "expected": "Aviso markers com contagem 1."
    },
    {
      "id": "C2",
      "input": "Variantes de título: '### Changelog' num card; '## changelog' em minúsculas ou com espaços nas pontas.",
      "expected": "'### Changelog' não abre seção de histórico (o marcador abaixo dele é contado); '## changelog' é reconhecido e o marcador ali não é contado."
    },
    {
      "id": "C3",
      "input": "Estratégia com fim de linha CRLF e marcador só no Histórico de versões.",
      "expected": "Sem aviso markers."
    },
    {
      "id": "C5",
      "input": "Bloco de código com ``` ou ~~~ num card contendo '## Changelog' de exemplo e um marcador, seguido de outro marcador fora do bloco.",
      "expected": "O título no bloco não abre seção de histórico; os dois marcadores são contados, como hoje (contagem 2)."
    },
    {
      "id": "C6",
      "input": "Título fora do conjunto exato ('## Registro de mudanças', '## 1. Changelog', '## Changelog (v1)', '## Changelog ##', recuado) ou título setext de nível 2 logo depois de uma seção de histórico.",
      "expected": "Limites aceitos (R6): a seção fora do conjunto é contada como hoje e o aviso pode aparecer; o setext não fecha a seção de histórico, e um marcador abaixo dele não é contado (não há setext no repositório)."
    }
  ]
}
```
