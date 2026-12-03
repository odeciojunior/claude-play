# Spec E76 -- Implementer grava scripts por escrita e teste externo é conferido antes da cota

## Intenção

Três regras curtas de prosa em agentes do productivity-tools (REQ-009, REQ-010, REQ-082): o implementer grava scripts pela ferramenta de escrita e não usa heredoc; plan-author e task-reviewer pedem a conferência de cada ruling do teste externo; o plan-author pede uma sonda barata antes da tarefa que gasta cota. Também resolve a pendência do state.md (revisão do E75, achado 2): a regra de não reler em `spec-author.md:33` e `plan-author.md:35` passa a valer só para o código do repositório, não para o próprio `output`.

## Escopo

Entra: `plugins/productivity-tools/agents/implementer.md`, `plan-author.md`, `task-reviewer.md`, `spec-author.md` e os testes de contrato em `plugins/productivity-tools/scripts/agent-contracts.test.mjs`.

Fora: `roadmap-release.js` e o resto do workflow (a lacuna do R_NOCOMMIT fica no log); porte agy (DEC-004); bump de versão (DEC-042).

Não fazer: frases longas que estourem os orçamentos de prosa dos agentes; caminhos de perfil de usuário nos arquivos (repositório público); quebrar as frases que `agent-contracts.test.mjs:100` exige (`never re-read a file already read in this call` fica, com o qualificador acrescentado depois).

## Design

AC1: na seção `## Implementation mode` de `implementer.md:23`, uma linha nova: scripts e arquivos auxiliares são gravados com a ferramenta Write (ou Edit), nunca por heredoc nem `echo >` no Bash. Teste novo em `agent-contracts.test.mjs` confere as duas frases.

AC2: `plan-author.md` ganha uma regra em Fixed rules: tarefa que roda teste externo lista nos `checks` a conferência de cada ruling que o teste exercita, um a um. `task-reviewer.md:26` (Rules for every mode) ganha: num teste externo, conferir ruling a ruling o resultado relatado e tratar ruling sem conferência como defeito. Teste novo confere as frases nos dois arquivos.

AC3: na mesma regra de `plan-author.md`, perto de `plan-author.md:48` (tarefa externa), a tarefa que gasta cota (API paga, teste externo) é precedida por uma tarefa de sonda barata (uma chamada mínima ou dry-run) que confere credencial, alvo e formato antes. Teste novo confere a frase.

Pendência do state.md: em `spec-author.md:33` e `plan-author.md:35`, "never re-read a file already read in this call" recebe o qualificador "(code of the repository; your own `output` may be re-read to fix a `check` error)". O teste do E75 continua passando; o teste novo confere o qualificador.

## Para o plano

Texto exato das frases em inglês e posição de cada uma; gate do card por `node tools/gate/linux-run.mjs` (DEC-037, DEC-038), mais `lint-plugin.mjs` no productivity-tools.

```json data
{
  "schema": "spec/1",
  "id": "E76",
  "title": "Implementer grava scripts por escrita e teste externo é conferido antes da cota",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dado o implementer.md, quando lido, então manda gravar scripts com a ferramenta de escrita e proíbe heredoc {verify: test; evidence: node --test plugins/productivity-tools/scripts/agent-contracts.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dados plan-author.md e task-reviewer.md, quando lidos, então pedem a conferência de cada ruling do teste externo {verify: test; evidence: node --test plugins/productivity-tools/scripts/agent-contracts.test.mjs}"
    },
    {
      "id": "AC3",
      "text": "Dado o plan-author.md, quando lido, então pede uma sonda barata antes da tarefa que gasta cota {verify: test; evidence: node --test plugins/productivity-tools/scripts/agent-contracts.test.mjs}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Como desfazer a ambiguidade da regra de não reler em spec-author.md:33 e plan-author.md:35?",
      "decision": "Acrescentar um qualificador que limita a regra ao código do repositório e permite reler o próprio output para corrigir erro do check.",
      "basis": "Pendência do state.md (revisão do E75, achado 2) e ownerNote; mantém a frase que agent-contracts.test.mjs:100 exige.",
      "alternative": "Reescrever a frase inteira, o que obrigaria a mudar o teste do E75.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Onde fica a regra da sonda barata e da conferência ruling a ruling no plan-author?",
      "decision": "Em Fixed rules, junto da regra de tarefa externa já existente.",
      "basis": "A regra de tarefa externa (plan-author.md:48) já trata o mesmo assunto; uma linha a mais custa pouco no orçamento de prosa.",
      "alternative": "Um passo novo no Process.",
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
      "input": "Teste do E75 que exige a frase 'never re-read a file already read in this call'.",
      "expected": "Continua passando, pois a frase fica e só recebe o qualificador depois."
    }
  ]
}
```
