# Plano E166 -- O autor do plano sabe o que a revisão prévia vai exigir

Uma frase nova nas regras fixas do `plan-author`, fixada por um teste de contrato (REQ-012). O design está em `spec.md`, nesta pasta. Todo o trabalho acontece na worktree da entrega; a pasta do roadmap, o arquivo de estratégia e as versões do plugin não mudam.

## Tarefas

### Tarefa 1: Frase sobre tarefa externa no plan-author, com teste de contrato

1. Teste primeiro. Em `plugins/productivity-tools/scripts/agent-contracts.test.mjs`, acrescentar o teste `E166: plan-author says an external task proves its effect after it is done`, no padrão de `plugins/productivity-tools/scripts/agent-contracts.test.mjs:181-184`: `section('plan-author.md', '## Fixed rules')` (auxiliar em `plugins/productivity-tools/scripts/agent-contracts.test.mjs:138-145`) e `includes` da frase inteira abaixo, sem o marcador de lista. Sem regex.
2. Ver falhar: `node --test --test-name-pattern 'E166' plugins/productivity-tools/scripts/agent-contracts.test.mjs` sai diferente de 0, porque a frase ainda não existe.
3. Em `plugins/productivity-tools/agents/plan-author.md`, inserir um item próprio logo depois do item da linha 49 ("An external effect is marked on the task") e antes do item da linha 50, sem alterar nenhum dos dois. Texto literal:

```text
- An external task lists in its `checks` at least one command that reads the effect after it is done (a dry-run or a rehearsal does not count). An effect that happens later or that a third party performs is not an external task: it goes in `needsPerson`.
```

4. Ver passar com o mesmo comando do passo 2.
5. Rodar as suítes que leem o agente (o arquivo de contratos inteiro, `plugins/productivity-tools/scripts/independence.test.mjs` e `plugins/productivity-tools/skills/plan-writer/adoption-text.test.mjs`) e o lint do plugin, que deve terminar com `0 WARN, 0 FAIL`.
6. No relatório, citar a linha em que a frase ficou (esperada: `plugins/productivity-tools/agents/plan-author.md:50`).
7. Commit: `feat(productivity-tools): plan-author diz como a tarefa externa prova o efeito`.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E166",
  "title": "O autor do plano sabe o que a revisão prévia vai exigir",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-16-0/",
  "constraints": [
    "Trabalhar só dentro da worktree da entrega.",
    "A branch da entrega não edita a pasta do roadmap nem o arquivo de estratégia.",
    "Test-first: o teste novo falha antes da mudança e passa depois.",
    "Não mudar versões de plugin.",
    "O repositório é público: nenhum caminho de pasta pessoal, nome de projeto privado, id de sessão ou segredo em arquivo algum.",
    "Mensagens de commit no formato type(scope): description.",
    "Não editar plugins/productivity-tools/skills/plan-coordinator/, spec-author.md nem plan-tool.mjs."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "Frase sobre tarefa externa no plan-author, com teste de contrato",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/agents/plan-author.md"
        ],
        "test": [
          "plugins/productivity-tools/scripts/agent-contracts.test.mjs"
        ]
      },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": [
        "AC1",
        "AC2",
        "C1",
        "C2"
      ],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": {
        "ambiguity": 0,
        "reasoning": 0,
        "blast": 0,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "grep -c 'E166' plugins/productivity-tools/scripts/agent-contracts.test.mjs && node --test --test-name-pattern 'E166' plugins/productivity-tools/scripts/agent-contracts.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/scripts/agent-contracts.test.mjs plugins/productivity-tools/scripts/independence.test.mjs plugins/productivity-tools/skills/plan-writer/adoption-text.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools | grep ' 0 WARN, 0 FAIL'",
          "expect": "exit 0"
        }
      ]
    }
  ],
  "evidence": [
    {
      "ac": "AC1",
      "kind": "test",
      "command": "grep -c 'E166' plugins/productivity-tools/scripts/agent-contracts.test.mjs && node --test --test-name-pattern 'E166' plugins/productivity-tools/scripts/agent-contracts.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "test",
      "command": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools | grep ' 0 WARN, 0 FAIL'",
      "external": false,
      "externalDedupe": null,
      "blq": null
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "O teste vermelho e a frase ficam em uma ou duas tarefas?",
      "decision": "Uma tarefa só, com testFirst true: teste, execução vermelha, frase, execução verde e um commit.",
      "basis": "São dois arquivos e uma frase; a spec deixa a divisão para o plano, e uma tarefa que só deixasse o teste vermelho não terminaria com os testes passando.",
      "alternative": "Uma tarefa para o teste e outra para a frase.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
