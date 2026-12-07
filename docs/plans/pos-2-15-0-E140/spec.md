# Spec E140 -- Candidata 2.15.2 com volta e portões, pronta para o dono publicar

## Intenção

Juntar numa versão de correção 2.15.2 do `productivity-tools` tudo o que já foi integrado na `release/pos-2.15.0` desde a tag `productivity-tools--v2.15.0` (E132 a E139 e E142, todos com `merge: <id> in release/pos-2.15.0` na ponta da branch), preparar a volta `volta/productivity-tools-2.15.3`, rodar os portões nas duas e deixar merge no `main`, tag, push e publicação como pendência do dono em pessoa (REQ-046; Definição de pronto do card). O número 2.15.2 e a volta 2.15.3 vêm da DEC-047 (vigente), que fecha a escolha entre 2.15.2 e 2.16.0 aberta no `state.md` (pendência H2 do E136).

## Escopo

Dentro:

- Peça 1 (T4.3, REQ-032, REQ-035): tamanhos LF medidos de `roadmap-release.js` e `release-specplan.js` na regra `.claude/rules/workflows-and-lib.md`.
- Peça 2 (REQ-041, REQ-063): commit `chore(productivity-tools): versão 2.15.2` nos três lugares e a nota `docs/releases/<data>-productivity-tools-2.15.2.md`.
- Peça 3 (REQ-042): branch local `volta/productivity-tools-2.15.3`, artefato desta entrega, criada e commitada só localmente e nunca enviada (R6).
- Peça 4 (REQ-043, REQ-044, REQ-045): todos os portões de G2 a G10 na candidata e na volta, um a um: G2 (lint do `productivity-tools`), G3 (lint do `marketplace-tools`), G4 (`claude plugin validate .`), G5 (embeds nos 4 alvos, coberto por G9, que é o mesmo comando com o quinto alvo `release-specplan.js`), G6 (`claude plugin validate plugins/productivity-tools`), G7 (suíte no Docker), G8 (suíte no Git Bash do Windows, H1), G9 (embeds nos 5 alvos) e G10 (tetos); mais a revisão opus/high da candidata inteira e a varredura de privacidade, com o resultado gravado em `docs/plans/pos-2-15-0-E140/portoes.md`.

Fora:

- Peça 5 (merge `--ff-only` no `main`, tag, `git push --atomic`, push da release, atualização do cache e registro pela CLI): só o dono em pessoa, depois do merge desta entrega (REQ-046, REQ-064, REQ-067). Fica em `needsPerson` (H2), no AC8 humano e em `externalEffects` (X1 a X4), não no plano (DEC-056, R5; REQ-046).
- O lote pago (E141, BLQ-1) e qualquer `run-batch.mjs`, `run-baseline.mjs`, `run-trigger.mjs`, `sonda-*.mjs` ou `claude -p`.

O que não fazer:

- Não editar `coordinator.js` (DEC-007, REQ-034) nem subir teto algum (REQ-033).
- Não editar a pasta `docs/plans/roadmap-pos-2-15-0/` nesta branch; as linhas do `log.md` entram depois do merge, pela CLI, no alvo.
- Não fazer push, tag, `git fetch` com escrita em remoto, nem tocar o `main` ou a worktree principal.
- Não reescrever histórico se a varredura achar algo; parar e deixar para o dono (risco do card; `.claude/rules/release.md:20`).

## Design

**AC1 (três lugares da versão).** `plugins/productivity-tools/.claude-plugin/plugin.json:4` passa de `2.15.0` para `2.15.2`; a linha da tabela em `README.md:26` passa a `| 2.15.2 |`; a asserção `assert.equal(p.version, '2.15.0')` em `plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs:4240` passa a `'2.15.2'`. Os demais `2.15.0` do repositório (`docs.test.mjs:36`, `split.test.mjs:22`, `tools/measure/lote-gate.mjs:25` e outros) são nomes de teste ou comentários do roadmap, não a versão do plugin, e não mudam. A frase "What changed in productivity-tools 2.15.0" em `README.md:31` passa a começar pela 2.15.2, com link para a nota nova, mantendo a 2.15.0 na lista (R4). O commit é o da candidata descrito em `.claude/rules/release.md:13`; mudar a versão aqui não fere REQ-040, porque esta é a entrega da candidata e não uma branch de tarefa.

**AC2 (nota).** Nova `docs/releases/<data>-productivity-tools-2.15.2.md`, em pt-BR, no modelo de `docs/releases/2026-12-06-productivity-tools-2.15.0.md`: o que muda (uma linha por entregável integrado, E132 a E139 e E142, citando a spec de cada um), `## Compatibilidade` (agentes, formatos e versão mínima do Claude Code inalterados; a leitura de `includeCoAuthoredBy` pelo preflight conforme DEC-046 e DEC-047; tamanhos LF dos três workflows com o teto entre parênteses, como em `2026-12-06-productivity-tools-2.15.0.md:83-86`), `## Medição` (nenhum lote pago sobre a 2.15.2; a medição da 2.15.0 ficou contaminada pela montagem do lote, `docs/reports/2026-12-07-investigacao-custo-2-15-0.md`; a base limpa é o E141, que depende da BLQ-1) e `## Como voltar (volta 2.15.3)` (a volta tem o conteúdo da 2.15.0; publicá-la pede o dono; uma execução em andamento que retoma numa versão nova repete a revisão final, `.claude/rules/release.md:13`). A data do nome é a do dia em que a nota é escrita.

**AC3 (volta).** `volta/productivity-tools-2.15.3` é uma branch local filha do commit da candidata em `feat/E140` (`.claude/rules/release.md:14`). Seu conteúdo fora de `docs/` é a árvore da tag `productivity-tools--v2.15.0` (plugins, `tools/`, `.claude/`, `CLAUDE.md`, `README.md`), e `docs/` fica como na candidata (R2); por cima, só os três lugares da versão dizem `2.15.3`. Assim `git diff --name-only productivity-tools--v2.15.0 volta/productivity-tools-2.15.3 -- plugins README.md` lista exatamente `plugin.json`, `README.md` e `flow.test.mjs`. A branch é criada e trabalhada na própria worktree do entregável, trocando de branch e voltando a `feat/E140` com a árvore limpa ao fim; ela não é enviada (push é da peça 5). Os commits nela são a exceção que a R6 abre e limita à regra de commitar só na branch do entregável: só nas tarefas da volta do plano, só locais, sem push, tag nem merge, e cada uma termina de volta em `feat/E140` com `git status --porcelain` vazio; os revisores dessas tarefas leem `git diff productivity-tools--v2.15.0 volta/productivity-tools-2.15.3` e o `git log feat/E140..volta/productivity-tools-2.15.3`, que deve listar só os commits da volta.

**AC4 (lint, validação, embeds e tetos na candidata).** Sem mudança de código: G2 (`lint-plugin.mjs plugins/productivity-tools`), G3 (`lint-plugin.mjs plugins/marketplace-tools`), G4 (`claude plugin validate .`), G5 (`embed.mjs --check` nos 4 alvos), G6 (`claude plugin validate plugins/productivity-tools`), G9 (`embed.mjs --check` nos 5 alvos) e G10 (`size.test.mjs` e `plan-coordinator/workflow/flow.test.mjs`) rodam na ponta de `feat/E140` depois do commit da versão e devem sair 0. G9 é o comando de G5 com o quinto alvo (`release-specplan.js`), então G9 verde cobre G5; o plano pode rodar G5 à parte, mas não pode omitir os dois. A evidência do AC4, que vem do card, não traz G3; o plano roda G3 à parte, nas duas pontas, e o registra em `portoes.md` como os demais. G7 e G8 ficam no AC7. Na volta rodam os mesmos G2, G3, G4, G5/G9, G6 e G10, mais G7 e G8 (AC7); `portoes.md` traz uma linha por portão de G2 a G10 para cada uma das duas pontas (REQ-043).

**AC5 (regra com os tamanhos).** A linha `.claude/rules/workflows-and-lib.md:14` ganha os tamanhos LF medidos na candidata de `roadmap-release.js` (hoje 236,713) e `release-specplan.js` (hoje 76,711), no formato `toLocaleString('en-US')` que o critério compara, com a data da medição, e mantém `286,500` e `95,000`, que `docs.test.mjs:228-234` exige; a frase do `coordinator.js` (cerca de 90,392) continua certa, porque ele não muda. A medição é a última coisa antes da revisão: se a sincronização com a release mudar algum dos dois arquivos, mede-se de novo (C1).

**AC6 (coordinator intocado e folga).** `coordinator.js` não difere da tag (conferido: `git diff --stat productivity-tools--v2.15.0 HEAD` vazio para ele) e nenhuma tarefa o edita. `roadmap-release.js` tem 236,713 caracteres LF, folga de 18,287 sobre 255,000, acima dos 15,000 de REQ-035; esta entrega não acrescenta texto a ele.

**AC7 (G7, G8, revisão e varredura).** O executor roda G7 (`node tools/gate/linux-run.mjs`, que fotografa a worktree pelo `HEAD` atual, `tools/gate/linux-run.mjs:48-74`) na candidata e na volta, um de cada vez e nunca junto com G1 ou G8 (porta 48731). G8, a suíte no Git Bash do Windows, pede uma sessão no Windows (H1). A revisão opus/high lê a candidata inteira, `git diff productivity-tools--v2.15.0..feat/E140`, e dá o veredito publicar ou não publicar (R3). A varredura lê as linhas adicionadas por `git log -p origin/main..feat/E140` e `git log -p origin/main..volta/productivity-tools-2.15.3`, procurando caminhos pessoais, nomes de projetos privados, ids de sessão e segredos (`.claude/rules/release.md:20`), sem `git fetch`. Tudo vai para `docs/plans/pos-2-15-0-E140/portoes.md` (SHA, comando, saída resumida, contagem de testes) e, depois do merge, uma linha no `log.md` pela CLI do roadmap-tracker no alvo (R1). Achado de privacidade: parar, gravar o achado e deixar para o dono (C2).

**AC8 (publicação).** Fora do plano: com a candidata aprovada, o dono em pessoa leva a volta a descender da ponta da release (merge só de documentação, como na volta 2.15.1, `docs/plans/roadmap-correcoes-p0-p3/log.md:24`), faz `git merge --ff-only` no `main`, a tag anotada `productivity-tools--v2.15.2`, o `git push --atomic origin main refs/tags/productivity-tools--v2.15.2 refs/heads/volta/productivity-tools-2.15.3`, o push da release, atualiza o cache, compara a pasta do cache com `git archive` da tag (só `.in_use` pode diferir) e registra com `release`, `log` e `set-status` (`.claude/rules/release.md:21-22`). Fica como H2, com os efeitos listados em `externalEffects` (X1 a X4), como registra a DEC-056 (R5); nenhuma tarefa do plano os executa.

## Deixado para o plano

- A ordem das tarefas: peça 1 e peça 2 primeiro (código e docs em `feat/E140`), depois a volta, depois portões, revisão e varredura; a medição de AC5 fica depois da última sincronização.
- O jeito exato de montar a árvore da volta (por exemplo `git restore --source=productivity-tools--v2.15.0` sobre tudo fora de `docs/`, conferindo que arquivos novos desde a tag saem) e de voltar a `feat/E140` com `git status --porcelain` vazio.
- Quantas vezes repetir G8 diante das falhas de ambiente conhecidas (EADDRINUSE, EPERM), sempre sozinho (C3).
- O texto da linha do `log.md` a registrar pela CLI depois do merge.

```json data
{
  "schema": "spec/1",
  "id": "E140",
  "title": "Candidata 2.15.2 com volta e portões, pronta para o dono publicar",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dada a candidata, quando se lêem os três lugares da versão, então todos dizem 2.15.2. {verify: test; evidence: grep -q '\"version\": \"2.15.2\"' plugins/productivity-tools/.claude-plugin/plugin.json && grep -q '| 2.15.2 |' README.md && grep -q \"'2.15.2'\" plugins/productivity-tools/skills/roadmap-release/workflow/flow.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dada a candidata, quando se lê a nota da 2.15.2, então ela tem as seções Como voltar, Medição e Compatibilidade. {verify: test; evidence: f=$(ls docs/releases/*-productivity-tools-2.15.2.md) && grep -q 'Como voltar' \"$f\" && grep -q 'Medição' \"$f\" && grep -q 'Compatibilidade' \"$f\"}"
    },
    {
      "id": "AC3",
      "text": "Dada a volta, quando comparada à tag da 2.15.0 em plugins e README.md, então só os três arquivos da versão diferem. {verify: test; evidence: test \"$(git diff --name-only productivity-tools--v2.15.0 volta/productivity-tools-2.15.3 -- plugins README.md | wc -l)\" -eq 3}"
    },
    {
      "id": "AC4",
      "text": "Dada a candidata, quando rodam o lint, a validação, os embeds nos 5 alvos e os tetos, então todos saem 0. {verify: integration; evidence: node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools && claude plugin validate . && claude plugin validate plugins/productivity-tools && node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js && node --test plugins/productivity-tools/skills/roadmap-release/workflow/size.test.mjs plugins/productivity-tools/skills/plan-coordinator/workflow/flow.test.mjs}"
    },
    {
      "id": "AC5",
      "text": "Dada a regra workflows-and-lib.md, quando a peça 1 termina, então ela cita os tamanhos LF medidos de roadmap-release.js e release-specplan.js, mantém 286,500 e 95,000 e docs.test.mjs passa. {verify: test; evidence: node -e \"const fs=require('fs');const r=fs.readFileSync('.claude/rules/workflows-and-lib.md','utf8');const n=f=>fs.readFileSync(f,'utf8').replace(/\\r\\n/g,'\\n').length.toLocaleString('en-US');process.exit(['plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js','plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js'].every(f=>r.includes(n(f)))?0:1)\" && grep -q '286,500' .claude/rules/workflows-and-lib.md && grep -q '95,000' .claude/rules/workflows-and-lib.md && node --test plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs}"
    },
    {
      "id": "AC6",
      "text": "Dada a candidata, quando se compara coordinator.js com a tag da 2.15.0 e se mede roadmap-release.js, então coordinator.js não mudou e a folga de roadmap-release.js é de pelo menos 15.000. {verify: test; evidence: git diff --quiet productivity-tools--v2.15.0 HEAD -- plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js && node -e \"const n=require('fs').readFileSync('plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js','utf8').replace(/\\r\\n/g,'\\n').length;process.exit(255000-n>=15000?0:1)\"}"
    },
    {
      "id": "AC7",
      "text": "Dadas a candidata e a volta, quando G7 no Docker e G8 no Windows rodam (nunca juntos), a revisão opus/high lê a candidata inteira e a varredura lê as linhas adicionadas, então os portões ficam verdes, o veredito é publicar e não há achados de privacidade. {verify: human; evidence: executor registra G7, G8, o veredito e a varredura no log.md desta pasta; o dono confere}"
    },
    {
      "id": "AC8",
      "text": "Dada a candidata aprovada, quando o dono autoriza em pessoa, então main avança por ff-only, a tag productivity-tools--v2.15.2 e a volta são enviadas, a pasta do cache confere com git archive da tag e a publicação é registrada pela CLI. {verify: human; evidence: o dono em pessoa; registro com release, log e set-status na CLI do rastreador}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Onde ficam, nesta branch, os registros de G7, G8, do veredito e da varredura que o AC7 manda pôr no log.md da pasta do roadmap?",
      "decision": "Em docs/plans/pos-2-15-0-E140/portoes.md na feat/E140; a linha do log.md entra depois do merge, no alvo, pelo comando log da CLI do roadmap-tracker, e o AC7 fica aberto até lá.",
      "basis": "A regra da execução proíbe a branch de entrega de editar docs/plans/roadmap-pos-2-15-0/; a DEC-027 do E136 seguiu o mesmo caminho para a sua linha do log.",
      "alternative": "Rodar roadmap.mjs log na feat/E140, dentro da pasta do roadmap.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Que conteúdo a volta volta/productivity-tools-2.15.3 leva fora de plugins e README.md?",
      "decision": "Tudo fora de docs/ vem da tag productivity-tools--v2.15.0 (plugins, tools, .claude, CLAUDE.md, README.md); docs/ fica como na candidata; só os três lugares da versão dizem 2.15.3; a branch é filha do commit da candidata.",
      "basis": ".claude/rules/release.md:14 pede filha da candidata com o conteúdo da versão publicada anterior; a volta 2.15.1 acabou diferindo da sua tag só fora de docs (log de roadmap-correcoes-p0-p3:24), e manter docs/ evita apagar specs e registros numa volta.",
      "alternative": "Árvore inteira da tag, docs/ incluída, deixando a documentação para um merge posterior.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "A revisão opus/high da candidata inteira é a revisão final do workflow ou uma tarefa própria?",
      "decision": "Uma tarefa própria do plano (opus, effort high) que lê git diff productivity-tools--v2.15.0..feat/E140 e grava o veredito publicar ou não publicar em portoes.md.",
      "basis": "A revisão final do workflow lê só o diff desta entrega contra a release, e o REQ-044 pede a candidata inteira desde a 2.15.0.",
      "alternative": "Contar a revisão final do workflow como a revisão da candidata.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Além da linha da tabela, a frase What changed do README.md raiz muda?",
      "decision": "Sim: passa a começar pela 2.15.2 com link para a nota nova e mantém a 2.15.0 e as anteriores na lista.",
      "basis": "Cada versão publicada atualizou as duas linhas do README.md (a volta 2.15.1 muda 2 linhas dele), e o leitor chega à nota por essa frase.",
      "alternative": "Mudar só a linha da tabela.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "A peça 5 (merge no main, tag, push, cache e registro) entra no plano como tarefa externa?",
      "decision": "Não: fica fora do plano, como pendência do dono em pessoa (H2), com os efeitos listados em externalEffects.",
      "basis": "REQ-046 e a definição de pronto do card deixam merge, tag, push e publicação com o dono; esses passos precisam do merge desta entrega na release, e nenhuma tarefa do plano pode depender do merge. É a DEC-056 registrada, que esta spec segue; tirar X1 a X4 de externalEffects só pode vir de uma DEC do rastreador ratificada pelo dono em pessoa que a substitua.",
      "alternative": "Tarefa externa no plano que publica a ponta da feat/E140 antes do merge na release.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "Como os commits na volta/productivity-tools-2.15.3 convivem com a regra da execução de commitar só na branch do entregável (feat/E140)?",
      "decision": "A volta é artefato desta entrega: só as tarefas da volta do plano podem criá-la e commitar nela, na worktree do E140, só localmente; nunca push, tag nem merge dela (são da peça 5, H2); cada uma dessas tarefas termina com a worktree de volta em feat/E140 e git status --porcelain vazio; nenhuma outra branch além de feat/E140 e da volta recebe commit; os revisores dessas tarefas leem git diff productivity-tools--v2.15.0 volta/productivity-tools-2.15.3 e git log feat/E140..volta/productivity-tools-2.15.3 em vez do diff da feat/E140.",
      "basis": "REQ-042 e .claude/rules/release.md:14 pedem a volta filha da candidata antes da publicação, e só esta entrega tem o commit da candidata; uma branch local sem push não tem efeito externo e some com um git branch -D se estiver errada.",
      "alternative": "Deixar a criação da volta para o dono em pessoa, junto com a peça 5.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": [
    {
      "id": "H1",
      "kind": "acceptance",
      "what": "Sessão no Git Bash do Windows que roda G8 na candidata (ponta da feat/E140) e na volta, sozinha (sem G1, G7 nem lote pago), e confere os registros de G7, G8, veredito e varredura em portoes.md.",
      "why": "G8 roda só no Windows, que esta worktree do WSL não alcança, e o AC7 é conferido pelo dono.",
      "blocking": false,
      "workaround": "AC1 a AC6 e G7 saem sem ela; o AC7 fica aberto como pendência."
    },
    {
      "id": "H2",
      "kind": "acceptance",
      "what": "Peça 5 em pessoa: levar a volta a descender da ponta da release, merge --ff-only no main, tag anotada productivity-tools--v2.15.2, push atômico de main, tag e volta, push da release, atualização do cache, comparação com git archive da tag e registro com release, log e set-status.",
      "why": "REQ-046: merge, tag, push e publicação só com o dono em pessoa.",
      "blocking": false,
      "workaround": "A candidata fica pronta na release/pos-2.15.0 e o AC8 fica como pendência do dono."
    }
  ],
  "externalEffects": [
    {
      "id": "X1",
      "what": "git merge --ff-only da candidata no main local do dono.",
      "target": "branch main (worktree principal), pelo dono em pessoa depois do merge desta entrega"
    },
    {
      "id": "X2",
      "what": "Tag anotada productivity-tools--v2.15.2 e git push --atomic origin main, a tag e volta/productivity-tools-2.15.3.",
      "target": "remoto origin (GitHub), pelo dono em pessoa"
    },
    {
      "id": "X3",
      "what": "Push da release/pos-2.15.0 depois da publicação.",
      "target": "remoto origin (GitHub), pelo dono em pessoa"
    },
    {
      "id": "X4",
      "what": "claude plugin marketplace update claude-play e claude plugin update productivity-tools@claude-play.",
      "target": "instalação do Claude Code do dono (cache do plugin), pelo dono em pessoa"
    }
  ],
  "edgeCases": [
    {
      "id": "C1",
      "input": "A sincronização da feat/E140 com a release muda roadmap-release.js ou release-specplan.js depois da peça 1.",
      "expected": "Mede-se de novo e a regra workflows-and-lib.md passa a citar os tamanhos novos antes da revisão; a folga de roadmap-release.js segue de pelo menos 15.000."
    },
    {
      "id": "C2",
      "input": "A varredura de privacidade acha um caminho pessoal, nome de projeto privado, id de sessão ou segredo nas linhas adicionadas.",
      "expected": "O executor para, grava o achado em portoes.md e deixa a decisão para o dono; o histórico não é reescrito."
    },
    {
      "id": "C3",
      "input": "G8 falha por EADDRINUSE na porta 48731 ou por EPERM ao gravar um arquivo de estado.",
      "expected": "G8 roda de novo, sozinho, e portoes.md registra cada tentativa e a causa, como na 2.15.0."
    },
    {
      "id": "C4",
      "input": "A volta deixaria arquivos criados depois da 2.15.0 fora de docs/.",
      "expected": "Esses arquivos saem da volta, e o diff com a tag em plugins e README.md lista só os três arquivos da versão."
    }
  ],
  "removedTests": []
}
```
