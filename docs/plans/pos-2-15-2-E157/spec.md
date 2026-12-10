# Spec E157 -- Marcador ou curinga em files é recusado no check do plano

## Intenção

O commit de um passo usa os nomes de `files` como caminhos literais. Um caminho com `<AAAAMMDD>` ou `*` nunca casa com arquivo nenhum e alimenta o falso verde do E156 (fonte `docs/plans/2026-12-10-plano-melhorias-coordenador.md`, seção E157, achados 1, 3 e 8). O `check` do plan-tool passa a recusar esse plano com o erro `file-placeholder` (REQ-039, DEC-009: erro, não aviso). Uma execução já iniciada cujo plano cai nessa regra recebe a pergunta de regra nova, com a saída certa, em vez de `plan-changed` (REQ-040).

A revisão do card inteiro do E144 achou o mesmo defeito na regra que ele criou: `evidence-roadmap-folder` não está em `NEW_RULES`, então um plano em andamento recusado por ela também aparece como `plan-changed`. Esta entrega acrescenta as duas regras juntas (R2).

`coordinator.js` e `lib/progress-state.mjs` não mudam (REQ-034, REQ-045, DEC-006) e nenhum teto de tamanho sobe.

## Escopo

Dentro:

- Erro `file-placeholder` no `check` de `plugins/productivity-tools/scripts/plan-tool.mjs`, com testes em `plugins/productivity-tools/scripts/plan-tool.test.mjs`.
- `file-placeholder` e `evidence-roadmap-folder` em `NEW_RULES` de `plugins/productivity-tools/skills/plan-coordinator/scripts/progress.mjs`, com testes em `plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs`.
- A frase de `plugins/productivity-tools/skills/plan-coordinator/references/state.md` que lista essas regras.

Fora:

- O campo `writes` das tarefas: fica como está (fonte, seção E157, "Mudança").
- Colchetes, parênteses e `$` no nome: continuam aceitos (critério 1), porque são nomes legítimos (rotas de framework como `[id]` e `(grupo)`).
- O agente `plan-author.md`: a fonte diz que não precisa de frase, o autor já roda o `check`.
- O commit do passo (`commit-step`) e o fluxo: são do E156 e do E158.

O que não fazer:

- Não editar `plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js` nem `plugins/productivity-tools/lib/progress-state.mjs`.
- Não subir teto de tamanho nenhum.
- Não tocar a pasta `docs/plans/roadmap-pos-2-15-2/` na branch da entrega.
- Não transformar a regra em aviso (DEC-009).

## Design

**AC1 (recusa com `file-placeholder`; colchetes, parênteses e `$` aceitos).** A regra entra em `checkTaskSchema` de `plugins/productivity-tools/scripts/plan-tool.mjs:70`, no bloco de `files` (`plan-tool.mjs:99-117`): para cada tipo de `FILE_KINDS` (`plan-tool.mjs:21`, ou seja `create`, `modify` e `test`) cuja lista é válida (`isStrList`, `plan-tool.mjs:109`), cada caminho que casa com `/[<>*?]/` gera `err('file-placeholder', 'T<n>', ...)`, um erro por caminho (R1). A mensagem nomeia o campo e o caminho, diz que o commit usa o nome literal, então marcador ou curinga nunca casa, e manda usar nome fixo (a data vai no conteúdo do arquivo). Por estar no esquema da tarefa, o erro sai com ou sem `--spec`. `writes` (`plan-tool.mjs:88`) não é conferido. Testes em `plugins/productivity-tools/scripts/plan-tool.test.mjs`, no estilo de `roadmap-edit` (`plan-tool.test.mjs:638-648`, com `check(mutate(...))`, `find` e `codes`): `E157: plan-tool check rejects a placeholder or a glob in files` (para cada um de `<`, `>`, `*` e `?` e para cada tipo `create`, `modify` e `test`, o único código é `file-placeholder` com `ref` da tarefa); `E157: brackets, parentheses and $ in a file name are accepted` (caminhos `src/[id]/page.tsx`, `app/(grupo)/a.ts` e `a$b.md` sem `file-placeholder`, sem `field-type` nem `field-missing`, com o controle positivo de um caminho recusado no mesmo teste, como `plan-tool.test.mjs:657-664`); e o caso de borda C2 (`E157 C2: a placeholder in writes is accepted`).

**AC2 (estado antigo recebe a pergunta de regra nova).** `planChanged` (`plugins/productivity-tools/skills/plan-coordinator/scripts/progress.mjs:123-133`) roda o `check` do plano atual; quando há erro, `invalidPlanAsk` (`progress.mjs:139-147`) só devolve pergunta para códigos de `NEW_RULES` (`progress.mjs:137`) e o resto vira `plan-changed` (`progress.mjs:397`). Com `file-placeholder` na lista, o plano que tinha marcador em `files` gera a pergunta "o plano não passa numa regra nova do check (...)". Teste em `plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs`, copiando a forma de `progress.test.mjs:1006-1022` (`withSandbox`, `init`, edição do plano, `next --json` e `read --nonce N --json`): `E157: an old state whose plan has a placeholder gets the new-rule question, not plan-changed`, que troca um caminho de `files.create` do plano do sandbox (`scripts/fixtures/plan-tool/plan.md`, linha 66) por um com `<AAAAMMDD>` e exige `action: 'ask'`, a pergunta com `regra nova do check (file-placeholder: `, `planAsk` com `file-placeholder` e menos de 600 caracteres, e o estado intacto. A mesma forma cobre a adição da revisão do E144 (R2): `E157: an old state whose plan reads the roadmap folder gets the new-rule question (evidence-roadmap-folder)`, que troca a evidência `node --test tests/e1.test.mjs` do plano por `grep -c x docs/plans/roadmap-exemplo/log.md` (o plano do sandbox tem `roadmap` `docs/plans/roadmap-exemplo/`, linha 39) e exige a pergunta com `evidence-roadmap-folder`. Como o `check` roda com o spec, essa troca também gera `evidence-command-differs`, que não é regra nova; `invalidPlanAsk` filtra só os códigos de `NEW_RULES`, então a pergunta sai mesmo assim (caso de borda C3).

**AC3 (`file-placeholder` aparece em `progress.mjs`).** A linha `progress.mjs:137` passa a ser `const NEW_RULES = ['evidence-connector', 'external-test-first', 'test-first-no-test', 'dep-forward', 'evidence-roadmap-folder', 'file-placeholder'];`, e o comentário de `progress.mjs:135` continua válido. Em `plugins/productivity-tools/skills/plan-coordinator/references/state.md:63`, a lista entre parênteses "(`evidence-connector`, `external-test-first`, `test-first-no-test`, `dep-forward`, at the top or inside `spec-invalid.inner`)" ganha `evidence-roadmap-folder` e `file-placeholder` antes de "at the top"; o resto da frase não muda.

**AC4 (exemplo continua com 0 erros).** Nenhum caminho de `files` de `plugins/productivity-tools/scripts/fixtures/plan-tool/plan.md` contém `<`, `>`, `*` ou `?` (conferido por busca nas listas `create`, `modify` e `test`), e a fonte conferiu 0 de 496 tarefas existentes afetadas (achado 8). O comando do critério continua imprimindo 0 erros sem mudar o exemplo.

**AC5 (`coordinator.js` e `progress-state.mjs` intactos).** As mudanças ficam em `plan-tool.mjs`, `progress.mjs`, nos dois testes e em `references/state.md`. `plan-tool.mjs` e `progress.mjs` não são embutidos em `coordinator.js` (os alvos do embed estão em `.claude/rules/workflows-and-lib.md:12`), então o `git diff` contra a tag `productivity-tools--v2.15.2` desses dois arquivos sai vazio.

## Deixado para o plano

- A ordem das tarefas: testes que falham primeiro (`plan-tool.test.mjs`, `progress.test.mjs`), depois `plan-tool.mjs`, `progress.mjs` e `references/state.md`. O teste de `progress.test.mjs` para `file-placeholder` só fica verde depois das duas mudanças de código.
- O texto final da mensagem de `file-placeholder`, dentro do que o AC1 do Design pede.
- O portão de testes é o G1; esta entrega não remove testes.

```json data
{
  "schema": "spec/1",
  "id": "E157",
  "title": "Marcador ou curinga em files é recusado no check do plano",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dado um plano com <, >, * ou ? num caminho de files, quando o plan-tool confere, então recusa com file-placeholder; colchetes, parênteses e $ continuam aceitos (testes nomeados E157). {verify: test; evidence: grep -c 'E157' plugins/productivity-tools/scripts/plan-tool.test.mjs && node --test --test-name-pattern 'E157' plugins/productivity-tools/scripts/plan-tool.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dado um estado antigo cujo plano tem marcador em files, quando o progress.mjs o lê, então devolve a pergunta de regra nova e não plan-changed (teste nomeado E157). {verify: test; evidence: grep -c 'E157' plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs && node --test --test-name-pattern 'E157' plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs}"
    },
    {
      "id": "AC3",
      "text": "Dado o progress.mjs, quando se procura o código novo, então file-placeholder aparece. {verify: test; evidence: grep -c 'file-placeholder' plugins/productivity-tools/skills/plan-coordinator/scripts/progress.mjs}"
    },
    {
      "id": "AC4",
      "text": "Dado o exemplo de plano que já existe, quando o plan-tool o confere, então continua com 0 erros. {verify: test; evidence: node plugins/productivity-tools/scripts/plan-tool.mjs check plugins/productivity-tools/scripts/fixtures/plan-tool/plan.md --spec plugins/productivity-tools/scripts/fixtures/spec-tool/spec.md}"
    },
    {
      "id": "AC5",
      "text": "Dada a entrega, quando se compara coordinator.js e lib/progress-state.mjs com a tag da 2.15.2, então não mudaram (SRC-07, critério de sucesso 3). {verify: test; evidence: node -e \"const o=require('child_process').execFileSync('git',['diff','--name-only','productivity-tools--v2.15.2','--','plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js','plugins/productivity-tools/lib/progress-state.mjs']).toString();console.log(o?o:'coordinator.js e progress-state.mjs sem mudanca');process.exit(o?1:0)\"}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Onde e com que granularidade o file-placeholder é emitido?",
      "decision": "No esquema da tarefa (checkTaskSchema, bloco de files), um erro por caminho com <, >, * ou ?, com ref T<n> e o campo e o caminho na mensagem; só create, modify e test, nunca writes.",
      "basis": "A fonte (seção E157) fixa os três campos, os quatro caracteres e que writes fica como está; no esquema o erro sai com ou sem --spec, e um erro por caminho deixa o autor corrigir tudo numa rodada.",
      "alternative": "Um erro por tarefa, no laço principal do check, listando todos os caminhos.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "A regra evidence-roadmap-folder do E144 também entra em NEW_RULES?",
      "decision": "Sim: evidence-roadmap-folder entra em NEW_RULES junto com file-placeholder, com teste nomeado E157 em progress.test.mjs, e a frase de references/state.md:63 que lista as regras passa a citar as duas.",
      "basis": "A revisão do card inteiro do E144 (nota do dono desta entrega) achou que um plano em andamento recusado por ela vira plan-changed em vez da pergunta de corrigir o plano, o mesmo defeito que REQ-040 corrige para file-placeholder; é uma linha no mesmo arquivo e não toca coordinator.js nem progress-state.mjs.",
      "alternative": "Deixar evidence-roadmap-folder fora e corrigir num card próprio depois.",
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
      "input": "Caminhos src/[id]/page.tsx, app/(grupo)/a.ts e a$b.md em files.create, files.modify e files.test.",
      "expected": "Nenhum file-placeholder, field-type nem field-missing."
    },
    {
      "id": "C2",
      "input": "Caminho docs/relatorio-<AAAAMMDD>.md só em writes de uma tarefa.",
      "expected": "Nenhum file-placeholder: writes não é conferido."
    },
    {
      "id": "C3",
      "input": "Estado iniciado e depois o plano passa a ter evidência que lê docs/plans/roadmap-exemplo/log.md, o que também gera evidence-command-differs.",
      "expected": "next devolve ask com a pergunta de regra nova citando evidence-roadmap-folder, não plan-changed; o estado não muda."
    }
  ]
}
```
