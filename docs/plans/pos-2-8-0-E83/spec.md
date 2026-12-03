# Spec E83 -- plan-coordinator alinhado ao caminho corrigido

## Intenção

Fechar no `coordinator.js` os desvios que o E73 deixou: git sem `-C`, CAPTURE sem `--brief`, linha JSON da captura cortada por `tailOf`, revisão de passo pelo `git diff HEAD` lido numa saída de Bash, revisor final sem o diff dos passos noCommit e evidência de revisão gravada onde o guarda de worktree recusa. Junto, a regra para quando o `review-package.mjs` falha (pendência do `state.md`, revisão do E79, achado 1) e a lacuna agy no README (DEC-004).

## Escopo

Dentro: `plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js` (prompts de revisão, pré-lançamento, final e implementador), `flow.test.mjs`, `plugins/productivity-tools/scripts/review-package.mjs` e seu teste, `capture.mjs` (só o `prune --task-prefix`) e seu teste, `agents/final-reviewer.md`, `agents/task-reviewer.md`, `scripts/agent-contracts.test.mjs`, `skills/plan-coordinator/references/state.md` e `plugins/productivity-tools/README.md`.

Fora: `coordinator-agy.py` e qualquer porte agy (DEC-004); `roadmap-release.js` (os braços congelados de `tools/measure/arms` espelham só ele e não mudam); o `capture.mjs run`, que segue gravando a evidência de passo em `<git-dir>/pt-evidence/` por dentro do Node.

Não fazer: subir o limite de 90.000 do `flow.test.mjs` (R7); apagar teste (asserções de caminho antigo são reescritas); rodar a suíte inteira no Windows (gate por card: `node tools/gate/linux-run.mjs`); escrever caminho de perfil de usuário em arquivo do repositório.

## Design

Medida feita: num worktree ligado, `git rev-parse --absolute-git-dir` aponta para `<checkout principal>/.git/worktrees/<nome>`, fora do worktree e dentro de `.git`; o guarda recusa a escrita ali e também a substituição `$(...)` que o prompt final usa hoje (`coordinator.js:1531`).

AC1. Os prompts `reviewPrompt`, `preLaunchPrompt` e `finalPrompt` (`coordinator.js:1505-1541`) passam a usar `git -C <raiz>` em toda chamada, inclusive nas linhas `Measure:` (`rev-parse HEAD`, `status --porcelain`). Um auxiliar curto para `git -C ${shq(ROOT)}` paga os caracteres (R7). O teste varre os três prompts e falha em qualquer `git ` sem `-C` logo depois.

AC2. Em `finalPrompt`, quando `S.run.commits === 'none'` ou há passo `pass` com `noCommit` e arquivos, o prompt pede o pacote da árvore de trabalho (`review-package.mjs <raiz> HEAD WORKTREE <EVD>/<taskId>-worktree.txt [-- <arquivos noCommit>]`), restrito aos arquivos noCommit quando há commits (R4). O teste monta um plano per-step com passo noCommit e confere a linha `Diff:`.

AC3. Em `reviewPrompt`, cada linha da saída de um check que começa com `{"tool":"capture"` vai inteira; o resto segue por `tailOf(..., 600)` (R3). O teste usa uma linha de captura com mais de 600 caracteres.

AC4. `final-reviewer.md` e `task-reviewer.md`, seção "Reading a range": o pacote do `review-package.mjs` (comando do prompt) é o arquivo lido por `Read` com `offset`/`limit`, na pasta `.pt-review/` da raiz do repositório, e a regra de falha do R5. `agent-contracts.test.mjs` troca as asserções de `pt-evidence/review/` e `--absolute-git-dir` pelas novas.

AC5. A pasta de evidência de revisão é `<raiz>/.pt-review/` (R1): `review-package.mjs` cria a pasta com um `.gitignore` contendo `*`, de modo que nada aparece no `status` nem no `ls-files --others`. A revisão de passo troca `git diff HEAD -- <paths>` por `review-package.mjs <raiz> HEAD WORKTREE <EVD>/<taskId>-T<n>.txt -- <paths>` (R2). `capture.mjs prune --task-prefix` apaga também `<raiz>/.pt-review/<prefixo>*` (R6). O teste confere que todo caminho de evidência nos prompts fica sob a raiz, sem `$(`. `references/state.md` (linha da evidência) passa a citar a pasta nova.

AC6. A linha `CAPTURE:` de `implPrompt` (`coordinator.js:1497`) ganha `--brief`; o teste confere o comando montado.

AC7. `README.md` do plugin, "Open gaps": um item diz que as mudanças do E83 (git com `-C`, `--brief`, linha JSON inteira, pacote de revisão de passo e da árvore em `.pt-review/`, diff noCommit ao revisor final) não foram portadas ao `coordinator-agy.py` (C3a, DEC-004). O delegado (opus) confere e cita no `log.md`.

## Deixado para o plano

Nome e posição do auxiliar de `git -C`; forma exata do argumento `WORKTREE` e do `--` no `review-package.mjs` (o modo de commits fica igual, com 4 argumentos); medida final de caracteres LF do `coordinator.js` depois de cada tarefa.

```json data
{
  "schema": "spec/1",
  "id": "E83",
  "title": "plan-coordinator alinhado ao caminho corrigido",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dado um passo em revisão, quando o prompt é montado, então toda chamada git leva -C com a raiz do plano {verify: test; evidence: node --test plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dado um plano per-step com passo noCommit com arquivos, quando a revisão final é lançada, então o revisor recebe o diff desses arquivos {verify: test; evidence: node --test plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs}"
    },
    {
      "id": "AC3",
      "text": "Dada uma captura com saída longa, quando o revisor recebe os checks, então a linha JSON da captura chega inteira {verify: test; evidence: node --test plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs}"
    },
    {
      "id": "AC4",
      "text": "Dado o final-reviewer.md, quando lido, então descreve o arquivo de pacote lido por offset e limit {verify: test; evidence: node --test plugins/productivity-tools/scripts/agent-contracts.test.mjs}"
    },
    {
      "id": "AC5",
      "text": "Dado um worktree ligado, quando o coordinator grava a evidência de um passo, então ela fica no diretório que a spec fixar e o guarda de worktree não recusa a escrita {verify: test; evidence: node --test plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs}"
    },
    {
      "id": "AC6",
      "text": "Dada a CAPTURE de um passo, quando o comando é montado, então leva --brief {verify: test; evidence: node --test plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs}"
    },
    {
      "id": "AC7",
      "text": "Dado o README do productivity-tools, quando lido depois do merge, então a seção Open gaps cita a lacuna agy do C3a e o par agy que não foi portado {verify: human; evidence: delegado (opus) confere plugins/productivity-tools/README.md e cita no log.md do roadmap}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Onde fica a evidência de revisão para o guarda de worktree aceitar?",
      "decision": "Em <raiz do plano>/.pt-review/, pasta que o review-package.mjs cria com um .gitignore contendo *; a evidência de passo do capture.mjs run segue em <git-dir>/pt-evidence/.",
      "basis": "Medido: num worktree ligado --absolute-git-dir aponta para <checkout principal>/.git/worktrees/<nome>, fora do worktree; uma pasta autoignorada vale em qualquer repositório alvo sem mexer no .gitignore dele. Diverge em parte da decisão 026 de roadmap anterior citada em references/state.md (evidência fora da árvore): só os arquivos de revisão entram na árvore, em pasta ignorada pelo git.",
      "alternative": "Manter <git-dir>/pt-evidence/review ou usar --git-common-dir; ambos ficam fora do worktree e dentro de .git.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Como a revisão de passo lê o diff ainda não commitado?",
      "decision": "Pelo review-package.mjs com ponta WORKTREE e pathspec dos arquivos do passo, gravando <taskId>-T<n>.txt em .pt-review/, lido por offset e limit.",
      "basis": "task-reviewer.md proíbe ler diff numa saída única de Bash, e o card pede revisão de passo com pacote.",
      "alternative": "git diff HEAD redirecionado pelo revisor para um arquivo.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Como os checks chegam ao revisor sem cortar a linha JSON da captura?",
      "decision": "Linhas que começam com {\"tool\":\"capture\" vão inteiras; o resto da saída segue por tailOf com 600 caracteres.",
      "basis": "Com --brief a linha não traz tail e é curta; o corte só protege saída livre.",
      "alternative": "Tirar tailOf de toda saída de check.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Como o revisor final recebe o diff de passo noCommit quando há commits?",
      "decision": "Um pacote WORKTREE contra HEAD restrito aos arquivos dos passos noCommit aprovados; com commits none, o mesmo pacote sem pathspec.",
      "basis": "Decisão 020 do pós-2.7.0 (referência do REQ-095) e DEC-014; arquivo novo não rastreado aparece no ls-files --others que o prompt já pede.",
      "alternative": "Diff HEAD da árvore inteira sempre que houver passo noCommit.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "O que o revisor faz quando o review-package.mjs falha?",
      "decision": "Cita o erro e o exit; se as refs resolvem, grava o mesmo intervalo com git -C <raiz> diff para um arquivo em .pt-review/ e lê por offset e limit; se não resolvem, devolve um achado de categoria decisao com o erro e nunca aprova sem ler o diff.",
      "basis": "Pendência do state.md (revisão do E79, achado 1); a categoria ambiente é ignorada pelo coordinator (coordinator.js:1279) e deixaria a revisão passar sem diff.",
      "alternative": "Achado de categoria ambiente.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "Quem limpa .pt-review/ no fim do plano?",
      "decision": "capture.mjs prune --task-prefix apaga também <raiz>/.pt-review/<prefixo><resto> e lista em removedReview.",
      "basis": "O prune do fim do plano (coordinator.js:1774) já limpa a revisão antiga; sem isso os pacotes se acumulam no checkout principal.",
      "alternative": "Deixar os arquivos na pasta ignorada.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R7",
      "question": "O limite de 90.000 caracteres LF do flow.test.mjs sobe?",
      "decision": "Não; as mudanças cabem nos cerca de 1.200 que sobram (88.794 hoje), pagas por um auxiliar de git -C que encurta as seis ocorrências atuais e por evDir sem substituição de comando.",
      "basis": "Nota do dono: preferir caber; estimativa de saldo líquido em torno de +300 caracteres; size.test.mjs segue com 120.000.",
      "alternative": "Subir o limite do teste com ruling.",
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
      "input": "Raiz do plano com espaço no caminho.",
      "expected": "Os caminhos de .pt-review/ vão entre aspas e o git -C usa shq."
    },
    {
      "id": "C2",
      "input": "Passo noCommit que cria arquivo novo não rastreado.",
      "expected": "O arquivo aparece no ls-files --others do prompt final; o pacote WORKTREE traz só os rastreados."
    },
    {
      "id": "C3",
      "input": "Base da execução que não é ancestral de HEAD.",
      "expected": "review-package.mjs sai 1 com ok false e o revisor segue o R5."
    }
  ]
}
```
