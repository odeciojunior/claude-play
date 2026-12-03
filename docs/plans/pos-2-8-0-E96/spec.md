# Spec E96 -- Operador vê o progresso e o preflight avisa antes

## Intenção

Dar ao operador três coisas que hoje faltam (REQ-056, REQ-057, REQ-058): ver ao vivo em que onda e em que passos está uma execução do plan-coordinator sem tocar no estado; ser avisado no preflight do roadmap-release, antes de gastar uma execução, quando um gate de testes cita um diretório `tests/` que não existe; e não ter de repetir `--declare-permissions` em toda execução que contorna a permissão, sem que essa persistência esconda mudança de projeto, de ambiente ou de permissões faltantes. Junto vêm duas correções pequenas que o card lista: a limpeza por idade passa a alcançar `.pt-review/` (resíduo do E83) e o `commit-step.mjs` passa os arquivos ao git como caminhos literais (revisão do E72).

Este é o último card antes da publicação 2.10.0 (DEC-050, DEC-052): escopo mínimo que cumpre os critérios.

## Escopo

Dentro:

- `plugins/productivity-tools/skills/plan-coordinator/scripts/progress.mjs`: opção `--current` (com `--json`) no comando `show`, só leitura.
- `plugins/productivity-tools/skills/roadmap-release/scripts/preflight.mjs`: aviso de `tests/` ausente; gravação, leitura e esquecimento da declaração de permissões num arquivo datado no diretório git comum.
- `plugins/productivity-tools/scripts/capture.mjs`: `prune --older-than` passa a varrer por idade os arquivos de `<raiz da árvore de trabalho>/.pt-review/`, com guarda.
- `plugins/productivity-tools/skills/plan-coordinator/scripts/commit-step.mjs`: `--literal-pathspecs` nas chamadas do git que recebem arquivos.
- Testes em `progress.test.mjs`, `preflight.test.mjs`, `capture.test.mjs` e `plan-coordinator/workflow/flow.test.mjs` (onde já moram os testes do `commit-step.mjs`), e a documentação das opções novas.

Fora:

- `roadmap-release.js` e `roadmap-release-agy.py` não mudam (DEC-050, DEC-056); nenhuma peça deste card precisa deles: o aviso de `tests/` fica no `preflight.mjs` e a declaração chega à skill pelo mesmo campo `permissionsDeclared` que ela já lê.
- `coordinator.js` e a lib embutida nele não mudam (DEC-042); `lib/progress-state.mjs` não muda: o progresso é lido pelo `progress.mjs`.
- Nenhum porte ao agy (DEC-004, DEC-057): `coordinator-agy.py` e `roadmap-release-agy.py` não mudam. Nenhuma das peças tem par no `.py` (o `.py` não chama `progress.mjs show`, `commit-step.mjs` nem `prune --older-than`; o preflight é do SKILL.md, comum aos dois caminhos), então o README não ganha lacuna agy (REQ-101).
- A varredura de 14 dias do `capture.mjs run` e a de `prune --task-prefix` não passam a tocar `.pt-review/`.
- Leitura de `journal.jsonl` do runtime do Workflow: o estado legível e estável é o `progress.json` (DEC-042).

Não fazer:

- Não gravar a declaração em configuração do Claude (`settings*.json`, `CLAUDE.md`) nem em arquivo do repositório (DEC-050, REQ-065).
- Não ampliar o que foi declarado: uma declaração gravada nunca cobre regra ou pasta faltante que não faltava quando foi feita.
- Não apagar nada fora de `.pt-review/` criada pelo plugin; nunca seguir link simbólico, nunca descer em subpasta, nunca apagar o `.gitignore`.
- Não mexer no SKILL.md do plan-coordinator (orçamento de `prose-budget.test.mjs`).

## Design

**AC1 -- progresso ao vivo.** O comando `show` já lê sem gravar (`progress.mjs:377-384`) e o estado é sempre gravado por arquivo temporário e `rename` (`progress.mjs:51-58`), então uma leitura durante a execução vê sempre um arquivo inteiro. Falta a visão do que está em curso: `show <progress.json> --current` imprime a linha `Execução: <status> (onda <n>)` e só os passos da onda atual (`state.run.wave`) mais os que estiverem `launched`, `review-owed` ou `waiting-manual` em outra onda, na mesma tabela de hoje; com `--json`, uma linha `{tool:'progress', command:'show', path, ok:true, run:{status, wave}, current:[{n, title, wave, status, attempts, sha}], errors:[], warnings:[]}` pelo `result` já existente (`progress.mjs:291-294`). O parse de `show` em `progress.mjs:279` passa a aceitar as flags `--current` e `--json`; `show` sem flags continua igual (teste `progress.test.mjs:1045-1052`). A linha de uso (`progress.mjs:23`) e `skills/plan-coordinator/references/state.md:3` citam a opção. Teste novo em `progress.test.mjs`: depois de `init`, aprovação do mapa e `launch` de passos da onda 1 (eventos pelo `apply`, como os testes vizinhos), `show --current --json` devolve a onda 1 e os passos lançados, e os bytes e o `mtime` de `progress.json` ficam iguais antes e depois, sem arquivo `.progress-*.tmp` na pasta.

**AC2 -- aviso de `tests/` ausente.** Dentro do bloco que só roda com config válida (`preflight.mjs:709-744`), para cada gate `kind: 'tests'` sem `invariant` (o mesmo filtro de `zeroTestGates`, `roadmap-release.js:300-305`, sem mudar o `.js`), o `cmd` é partido em espaços, cada pedaço perde aspas e `./` iniciais, e um pedaço que seja `tests` ou comece com `tests/` ou `test/` cita a pasta do primeiro segmento. Se essa pasta não é um diretório na raiz da árvore de trabalho (`root`, `preflight.mjs:659`), entra em `warnings`: `gate <nome>: its command cites <seg>/, but <root>/<seg> does not exist, so the gate would measure 0 tests and fail any deliverable that adds none`. É aviso, não erro: não para a execução (R2). Testes novos em `preflight.test.mjs` com um `release.config.json` cujo gate de testes é `node --test tests/`: sem a pasta, o aviso aparece; com a pasta, não; com o mesmo comando em gate `kind: 'exit'`, não; com `npm test`, não (sem falso positivo do pedaço `test`).

**AC3 -- permissões declaradas persistidas.** Em `runPreflight` (`preflight.mjs:656`), depois de calcular `missing` e `missingD` (`preflight.mjs:734-751`):

- Com `--declare-permissions "<texto>"` não vazio (`preflight.mjs:821-823`), o texto vale para esta execução como hoje e é gravado em `<git-common-dir>/pt-declared-permissions.json` (diretório pelo mesmo `git rev-parse --path-format=absolute --git-common-dir` de `mainCheckout`, `preflight.mjs:340-345`), por arquivo temporário no mesmo diretório e `renameSync`. Conteúdo: `{schema:'declared-permissions/1', declaredAt (ISO), text, repo: fnv1a do diretório comum, env: {platform, config: fnv1a de userBase}, unmet: {rules: missing, dirs: missingD}, digest}`, com `digest = fnv1a(canon(resto))` (`fnv1a` e `canon` já importados em `preflight.mjs:12`). O texto `agy` não é gravado (R5). Falha de gravação vira aviso e não muda o resultado desta execução.
- Sem a flag, o arquivo é lido e vale só se tudo confere: JSON legível, esquema, `digest`, `declaredAt` com no máximo 7 dias e não no futuro além de 5 minutos, `repo` e `env` iguais aos de agora, e cada entrada atual de `missingRules` e `missingDirs` presente em `unmet` (nunca amplia). Valendo, `permissionsDeclared` recebe o texto gravado; não valendo, fica `null` e um aviso diz o motivo e que a declaração tem de ser feita de novo. Arquivo ausente: `null`, sem aviso.
- `--forget-permissions` apaga o arquivo (só ele) e a execução segue sem declaração.
- Campo novo no resultado: `permissionsSource` com `'flag'`, `'stored'` ou `null`, e `permissionsDeclaredAt` com a data quando `'stored'`. `runPreflight` ganha as opções `forgetPermissions` e `now` (para os testes de idade).
- O comentário de cabeçalho (`preflight.mjs:3`), o uso (`preflight.mjs:832`) e o SKILL.md do roadmap-release (`SKILL.md:30` e `SKILL.md:34`: a frase "never writes anything" passa a dizer que só grava a declaração no diretório git comum; o relatório cita uma declaração `stored` com a data), além de `references/config.md:61-63` e `references/operator.md:79` onde citam `--declare-permissions`, descrevem a persistência, sem quebrar as frases que `workflow/docs.test.mjs:50` e `:67-68` conferem.

Testes novos em `preflight.test.mjs`, sempre com o mesmo `HOME`/`USERPROFILE` nas duas chamadas (o `cliJson` de `preflight.test.mjs:822-825` cria um `HOME` novo a cada chamada, o que muda `env`): declara com regra faltante e roda de novo sem a flag, `permissionsDeclared` igual e `permissionsSource: 'stored'`; o arquivo fica no diretório comum e `git status --porcelain` da árvore segue vazio, e nenhum `settings*.json` é criado; cada motivo de dúvida (arquivo corrompido, `digest` errado, 8 dias, outro `HOME`, regra faltante nova) devolve `null` com aviso; `--forget-permissions` apaga; `agy` não grava.

**AC4 -- autorização do dono.** O lugar fixado é o diretório git comum, que não é configuração do Claude nem arquivo do repositório (DEC-050), então a condição do critério não se aplica e nada espera o dono. O revisor confere isso no merge com a DEC-050 em `decisions.md`; se o plano precisar de outro lugar, a gravação espera DEC nova (REQ-065).

**Peça 4 -- limpeza de `.pt-review/`.** Hoje `prune --task-prefix` já apaga em `.pt-review/` os arquivos do prefixo (`capture.mjs:226-235`), mas nenhuma varredura por idade chega lá (`capture.mjs:213-220`; `references/state.md:79`). `prune --older-than <dias>` passa a varrer também `<show-toplevel>/.pt-review/` com a mesma data de corte, sob guarda: `lstat` da pasta é diretório e não link; a pasta tem `.gitignore` cujo conteúdo, sem espaços nas pontas, é `*` (a marca que `review-package.mjs:36` grava); só entradas diretas que no `lstat` são arquivo comum, nunca `.gitignore`, nunca subpasta. Os nomes vão em `removedReview` (cortado com `removedReviewCut` pela mesma regra de `fitCount`). Sem árvore de trabalho ou sem a marca, nada muda em `.pt-review/`. A função `sweep` (`capture.mjs:385-401`) não é reusada porque segue link e desce em subpasta. Cabeçalho (`capture.mjs:18-27`) e `references/state.md:79` atualizados. Testes em `capture.test.mjs`, ao lado dos do E83 (`capture.test.mjs:1318-1352`).

**Peça 5 -- `--literal-pathspecs`.** Em `commit-step.mjs:37-47`, `status`, `add` e `commit` passam a rodar como `git --literal-pathspecs -C <root> ...`, para que um nome com `[`, `*`, `?` ou `:` seja só aquele arquivo. Teste em `plan-coordinator/workflow/flow.test.mjs` pelo helper de `flow.test.mjs:862-864`: com `a1.txt` e `a[1].txt` modificados, o passo que lista só `a[1].txt` commita só ele e `a1.txt` continua modificado.

**Gates do card.** G10 (`node tools/gate/linux-run.mjs`, DEC-037), G2 (lint do plugin) e G5 (`embed.mjs --check`, que deve sair 0 sem mudança de lib). O tamanho de `roadmap-release.js` (286.173) e de `coordinator.js` não muda.

## Fica para o plano

- A ordem das tarefas (sugestão: peça 5, AC2, AC1, peça 4, AC3, documentação) e o corte de cada teste.
- O texto exato dos avisos de dúvida da declaração, um por motivo.
- Se `show --current` sem `--json` repete o cabeçalho da tabela quando não há passo em curso.

```json data
{
  "schema": "spec/1",
  "id": "E96",
  "title": "Operador vê o progresso e o preflight avisa antes",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dada uma execução do plan-coordinator em curso, quando o progresso é lido ao vivo, então mostra onda e passos atuais sem mudar o estado {verify: test; evidence: node --test plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dado um projeto sem diretório tests/, quando o preflight roda, então acusa a ausência {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs}"
    },
    {
      "id": "AC3",
      "text": "Dadas permissões já declaradas, quando o preflight roda de novo contornando a permissão, então não exige --declare-permissions à mão {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs}"
    },
    {
      "id": "AC4",
      "text": "Dada a persistência de permissões, quando a spec fixa onde grava e o lugar é configuração do Claude ou do repositório, então a autorização do dono está registrada antes do merge {verify: human; evidence: dono autoriza; registro em decisions.md do roadmap}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Como o operador lê o progresso ao vivo?",
      "decision": "Opção --current (com --json) no comando show do progress.mjs, só leitura, com a onda atual e os passos dela mais os lançados, com revisão devida ou à espera de pessoa em outra onda.",
      "basis": "DEC-042 manda ler pelo progress.mjs sem mudar lib/progress-state.mjs; o show já não grava e o estado é gravado por rename, então a leitura durante a execução é segura.",
      "alternative": "Comando watch em laço com intervalo, ou leitura do journal.jsonl do runtime do Workflow.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Quando o preflight acusa tests/ ausente, e com que peso?",
      "decision": "Aviso em warnings quando um gate kind tests sem invariant cita no comando um caminho tests ou tests/... ou test/... cuja pasta não existe na raiz da árvore de trabalho; não é erro.",
      "basis": "É o caso que o zeroTestGates do .js só descobre depois da baseline; avisar sempre que falta tests/ daria falso positivo em projetos com testes em outro lugar, como este repositório; DEC-050 põe o aviso no preflight.mjs.",
      "alternative": "Avisar sempre que a raiz não tem tests/, ou tornar o achado um erro que para a execução.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Onde e em que formato a declaração de permissões é gravada?",
      "decision": "Arquivo <git-common-dir>/pt-declared-permissions.json, esquema declared-permissions/1, com declaredAt, texto, resumo do repositório, ambiente (plataforma e resumo do diretório de configuração), regras e pastas faltantes no momento e digest; gravação por temporário no mesmo diretório e rename.",
      "basis": "DEC-050 fixa arquivo datado no diretório git comum com gravação atômica, fora da configuração do Claude e do repositório; o nome segue o padrão run-record-prep-*.json já usado ali (run-record.mjs:73-77).",
      "alternative": "Pasta própria productivity-tools/ dentro do diretório comum.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Quando uma declaração gravada vale numa execução sem a flag?",
      "decision": "Só com JSON legível, esquema e digest certos, no máximo 7 dias, mesmo repositório, mesmo ambiente e nenhuma regra ou pasta faltante que já não faltasse ao declarar; qualquer dúvida devolve permissionsDeclared null com aviso, exigindo nova declaração.",
      "basis": "Instrução do dono no ownerNote: na dúvida volta a exigir a declaração e nunca amplia o declarado; o risco do card pede data e conferência a cada execução.",
      "alternative": "Validade de 24 horas, ou sem conferir as regras faltantes.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "A declaração automática agy do SKILL.md é gravada?",
      "decision": "Não: o texto agy nunca é gravado.",
      "basis": "No Antigravity o SKILL.md já passa --declare-permissions agy em toda execução; gravá-la a deixaria valer numa execução do Claude Code no mesmo ambiente, ampliando o declarado.",
      "alternative": "Gravar com uma marca de ambiente agy.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "Como o operador retira uma declaração gravada antes de vencer?",
      "decision": "Flag --forget-permissions no preflight, que apaga só esse arquivo.",
      "basis": "Revogar não deve exigir mexer à mão dentro de .git; o custo é uma linha de argumento e um rmSync num caminho fixo.",
      "alternative": "Só a validade de 7 dias e a remoção manual documentada.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R7",
      "question": "As peças 4 e 5 do card, sem critério próprio, entram neste card de escopo mínimo?",
      "decision": "Entram as duas, pequenas: --literal-pathspecs no commit-step.mjs e a varredura por idade de .pt-review/ só em prune --older-than.",
      "basis": "O card as lista; a peça 5 corrige commit de arquivo errado com nome que tem caractere de glob; a peça 4 fecha o que references/state.md:79 diz que nenhuma varredura alcança, e o ownerNote dá a restrição para ela.",
      "alternative": "Deixar as duas fora e registrá-las como pendência.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R8",
      "question": "Como a varredura de .pt-review/ garante não apagar nada fora do que o plugin cria?",
      "decision": "Só com a pasta sendo diretório real (lstat, sem link) e com .gitignore de conteúdo * (marca de review-package.mjs:36); só arquivos comuns diretos, nunca .gitignore nem subpasta; sem reusar sweep, que segue link e desce.",
      "basis": "Restrição do ownerNote: a limpeza que alcança .pt-review/ não pode apagar nada fora dos diretórios que o próprio plugin cria.",
      "alternative": "Reusar sweep na pasta inteira.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": [],
  "externalEffects": [],
  "edgeCases": [
    {
      "id": "C2",
      "input": "Gate de testes com comando npm test ou com caminho plugins/**/*.test.mjs.",
      "expected": "Nenhum aviso de tests/: nenhum pedaço do comando cita tests/ ou test/."
    },
    {
      "id": "C3",
      "input": "Declaração gravada e, na execução seguinte, uma regra faltante que não faltava ao declarar.",
      "expected": "permissionsDeclared null, aviso dizendo que a declaração não cobre a regra nova e que é preciso declarar de novo."
    },
    {
      "id": "C4",
      "input": "Arquivo de declaração editado à mão (digest não confere) ou com declaredAt no futuro.",
      "expected": "permissionsDeclared null com aviso; o arquivo não é apagado nem regravado sem nova flag."
    },
    {
      "id": "C6",
      "input": ".pt-review/ sem .gitignore, com .gitignore de outro conteúdo, ou como link simbólico.",
      "expected": "prune --older-than não apaga nada nela."
    },
    {
      "id": "C7",
      "input": "Arquivo a[1].txt e a1.txt modificados, passo que lista só a[1].txt.",
      "expected": "commit-step.mjs commita só a[1].txt; a1.txt segue modificado."
    }
  ]
}
```
