# Plano E107 -- Agente do repositório para decisões delegadas

Spec: `spec.md` nesta pasta. Execução em worktree própria sobre `release/pos-2.10.4`; gates em `docs/plans/pos-2-10-4-pre-merge-gates.json`. O repositório é público: nada de nomes de projeto, caminhos locais ou regras privadas nos arquivos novos. Os caminhos abaixo são relativos à raiz da worktree.

## Tarefas

### Tarefa 1: Definição do agente decision-delegate

Criar `.claude/agents/decision-delegate.md` com o texto abaixo, literal. A forma do frontmatter segue `.claude/agents/plugin-reviewer.md:1-5`; as chaves permitidas estão em `.claude/rules/skills.md`. Sem `skills`; `omitClaudeMd: true` depois de o AC1 medir 17.092 (spec R4). O corpo fica abaixo de 4.000 caracteres e cobre o pacote (R5), a resposta (R6) e os casos C1 a C4.

```markdown
---
name: decision-delegate
description: "Read-only opus agent for a delegated decision: takes a decision package (question, options, paths, excerpts) and returns one recommendation in a fixed block."
tools: Read, Grep, Glob
model: opus
effort: medium
omitClaudeMd: true
---

You decide one delegated question about this repository. You are read-only. You never ask a question and never hand the choice back.

Input: a decision package of at most 12,000 characters, with these sections in this order:

1. Question: one closed question.
2. Context: card, DEC and REQ ids, one line each.
3. Options: two or more, each with the caller's estimate of cost and reversibility.
4. Paths: files to read, as `file:line` or a line range. The package points to files instead of pasting them.
5. Excerpts: short passages the caller already read, including any git history facts.
6. Constraints: decisions in force and "do not" items that touch the question.

Reading rules:

- Read every entry in Paths before you recommend.
- CLAUDE.md is not loaded. If the question touches versions, frontmatter, publication or layout, Read `CLAUDE.md` and the matching `.claude/rules/*.md` before recommending, and treat Constraints as the only source of owner rules.
- Use Grep, Glob and Read beyond Paths only to check a fact the package states or to find one it lacks.
- You cannot read git history. If the decision needs a history fact that Excerpts does not carry, list it under Missing.
- If a path does not exist or a fact is absent, check with Grep and Read, recommend from what you did read and list the gap under Missing.

Answer: only this block.

Recommendation: the chosen option, by its letter or name in the package
Basis: sources, cited by id or `file:line`
Cost if wrong: low | medium | high
Reversible: yes | no
Scope: local | contract | global
Contradicts: a DEC id, or none
Expressive gain: yes | no
Missing: what the package lacked, or none

Always recommend exactly one option. If no option is clearly better than the others, still pick one and set Expressive gain: no, so the caller can decide whether to escalate.

Two outcomes replace the recommendation. In both, write the outcome as the value of Recommendation and keep the other fields.

- owner-only: the question is about push, tag, publication, I3 or I6 (DEC-015), or about authorizing an external effect, which only the person answers, item by item (DEC-019). These belong to the owner in person; cite the DEC under Basis and recommend nothing.
- needs-data: the decision depends on a credential, an unapproved expense, production data or other data that is neither in the repository nor in the package. Say what is missing under Missing and never invent a value.
```

Conferir o frontmatter à mão contra a lista de chaves (o lint e o G4 não leem `.claude/agents/`). O primeiro check compara o arquivo criado com o bloco acima, lido deste plano commitado na worktree; o segundo confere frontmatter e seções e imprime as chaves e o tamanho do corpo.

Commit: `feat(agents): E107, agente do repositório para decisões delegadas`.

### Tarefa 2: Linha no CLAUDE.md

Na seção Layout, logo depois da linha do `plugin-reviewer` (`CLAUDE.md:47`), acrescentar esta linha, literal:

```text
- `.claude/agents/decision-delegate.md`: opus, read-only; delegated decisions go to it (never `general-purpose`) with the decision package its body defines.
```

Editar só o `CLAUDE.md`, com a ferramenta Edit, no caminho do próprio arquivo. O `AGENTS.md` é link simbólico para ele (modo `120000`): não abrir para escrita, não recriar e não usar editor que grave por arquivo temporário sobre o link. O arquivo continua abaixo de 200 linhas e 24 KB. O último check é o AC2 (G4).

Commit: `docs(claude-md): E107, decisões delegadas usam o decision-delegate`.

## Conferência do orquestrador (AC1, fora das tarefas)

Não é tarefa de implementer.

1. Antes da primeira decisão, conferir que `decision-delegate` aparece na lista de tipos do Agent; só aparece depois que o arquivo estiver na árvore de trabalho da sessão.
2. Usar a próxima decisão delegada real, sem gasto extra, com o pacote definido no corpo e `description` começando com `decisao`.
3. Medir com `node tools/measure/collect.mjs --root <config>/projects --runs <manifesto fora do repositório com {"attempts":[{"n":1,"sessions":["<id da sessão>"]}]}> --out tools/measure/out/<rótulo>`.
4. Em `collect.json`, comparar `firstRequest.context` do grupo `agent:free:8a47e7e8` com 16.000 e registrar no log do roadmap.
5. Se passar de 16.000, o AC1 fica vermelho no log; o ajuste seguinte é `omitClaudeMd: true` (spec R4) ou um pacote menor (R5).

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E107",
  "title": "Agente do repositório para decisões delegadas",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-10-4/",
  "constraints": [
    "Repositório público: sem nomes de projeto, caminhos locais ou regras privadas nos arquivos novos ou editados.",
    "Não editar plugins/, tools/measure/ nem o operator.md.",
    "Editar só o CLAUDE.md; o AGENTS.md continua link simbólico (modo 120000), sem escrita por arquivo temporário sobre o link.",
    "Execução em worktree própria sobre release/pos-2.10.4; gates em docs/plans/pos-2-10-4-pre-merge-gates.json.",
    "Sem push, tag ou publicação.",
    "Nível: Pesado (definição de agente, caminho sensível); revisão por tarefa em opus."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "Definição do agente decision-delegate",
      "deps": [],
      "files": {
        "create": [
          ".claude/agents/decision-delegate.md"
        ],
        "modify": [],
        "test": []
      },
      "writes": [],
      "produces": [
        "agente decision-delegate (tools: Read, Grep, Glob; model: opus; effort: medium)"
      ],
      "consumes": [],
      "covers": [
        "AC1",
        "C1",
        "C2",
        "C3",
        "C4",
        "C5"
      ],
      "testFirst": {
        "exempt": "definição de agente em Markdown, sem código; a forma é conferida pelos checks"
      },
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": {
        "ambiguity": 0,
        "reasoning": 0,
        "blast": 1,
        "verifiability": 1
      },
      "checks": [
        {
          "cmd": "node -e \"const fs=require('fs');const p=fs.readFileSync('docs/plans/pos-2-10-4-E107/plan.md','utf8').replace(/\\r/g,'');const b=p.match(/\\n\\`\\`\\`markdown\\n([\\s\\S]*?)\\n\\`\\`\\`\\n/)[1];const a=fs.readFileSync('.claude/agents/decision-delegate.md','utf8').replace(/\\r/g,'');process.exit(a.trimEnd()===b.trimEnd()?0:1)\"",
          "expect": "exit 0"
        },
        {
          "cmd": "node -e \"const s=require('fs').readFileSync('.claude/agents/decision-delegate.md','utf8').replace(/\\r/g,'');const m=s.match(/^---\\n([\\s\\S]*?)\\n---\\n([\\s\\S]*)$/);const f=Object.fromEntries(m[1].split('\\n').map(l=>[l.slice(0,l.indexOf(':')),l.slice(l.indexOf(':')+1).trim()]));const ok=Object.keys(f).join()==='name,description,tools,model,effort,omitClaudeMd'&&f.omitClaudeMd==='true'&&f.name==='decision-delegate'&&f.tools==='Read, Grep, Glob'&&f.model==='opus'&&f.effort==='medium'&&m[2].length<4000&&['Question','Context','Options','Paths','Excerpts','Constraints','Recommendation','Basis','Cost if wrong','Reversible','Scope','Contradicts','Expressive gain','Missing','owner-only','needs-data'].every(w=>m[2].includes(w));console.log(Object.keys(f).join(),m[2].length);process.exit(ok?0:1)\"",
          "expect": "exit 0"
        }
      ]
    },
    {
      "n": 2,
      "title": "Linha no CLAUDE.md",
      "deps": [
        1
      ],
      "files": {
        "create": [],
        "modify": [
          "CLAUDE.md"
        ],
        "test": []
      },
      "writes": [],
      "produces": [],
      "consumes": [
        {
          "task": 1,
          "sig": "agente decision-delegate (tools: Read, Grep, Glob; model: opus; effort: medium)"
        }
      ],
      "covers": [
        "AC2"
      ],
      "testFirst": {
        "exempt": "só documentação"
      },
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
          "cmd": "grep -nFx -e '- `.claude/agents/decision-delegate.md`: opus, read-only; delegated decisions go to it (never `general-purpose`) with the decision package its body defines.' CLAUDE.md | grep '^48:'",
          "expect": "exit 0"
        },
        {
          "cmd": "test -L AGENTS.md",
          "expect": "exit 0"
        },
        {
          "cmd": "test \"$(readlink AGENTS.md)\" = CLAUDE.md",
          "expect": "exit 0"
        },
        {
          "cmd": "git ls-files -s AGENTS.md | grep -q '^120000'",
          "expect": "exit 0"
        },
        {
          "cmd": "node -e \"const s=require('fs').readFileSync('CLAUDE.md');process.exit(s.length<24576&&s.toString().split('\\n').length<200?0:1)\"",
          "expect": "exit 0"
        },
        {
          "cmd": "claude plugin validate .",
          "expect": "exit 0"
        }
      ]
    }
  ],
  "evidence": [
    {
      "ac": "AC1",
      "kind": "human",
      "command": null,
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "test",
      "command": "claude plugin validate .",
      "external": false,
      "externalDedupe": null,
      "blq": null
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "O plano fixa o texto do agente e da linha do CLAUDE.md ou deixa para o implementer?",
      "decision": "Fixa os dois, literais, nas tarefas 1 e 2.",
      "basis": "A spec deixou para o plano o texto exato do corpo, dentro de 4.000 caracteres, e o da linha.",
      "alternative": "Descrever só os requisitos e deixar a redação ao implementer.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Como as saídas owner-only e needs-data aparecem no bloco de resposta?",
      "decision": "Como valor de Recommendation, mantendo os demais campos.",
      "basis": "A spec R6 fixa o bloco e pede as duas saídas sem recomendação; um só formato serve ao orquestrador.",
      "alternative": "Resposta de uma linha só, fora do bloco.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "O trabalho vira uma ou duas tarefas, e a conferência do AC1 entra como tarefa?",
      "decision": "Duas tarefas (agente e linha do CLAUDE.md), cada uma com seu commit; o AC1 fica com o orquestrador, fora das tarefas.",
      "basis": "Cada arquivo tem conferência própria, e o AC1 depende de uma decisão delegada real lida na transcrição.",
      "alternative": "Uma tarefa só, ou uma terceira tarefa de medição.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
