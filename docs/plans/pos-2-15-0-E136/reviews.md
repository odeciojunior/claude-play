# E136: registro de revisões

## Registro da execução (gates)

### Revisões por estágio ou tarefa

"Correção antes" é o nível (tier) da correção que precedeu a rodada; "nenhuma" quando não houve.

| Estágio/tarefa | Rodada | Modelo revisor | Correção antes | Críticos/importantes | Menores | Não resolvidos |
|---|---|---|---|---|---|---|
| spec | 1 | opus | nenhuma | nenhum | 1 | nenhum |
| plan | 1 | opus | nenhuma | nenhum | 0 | nenhum |
| plan | 2 | opus | sonnet | (contagem do estágio, acima) | | |
| T1:spec | 1 | opus | nenhuma | nenhum | 0 | nenhum |
| T1:quality | 1 | opus | nenhuma | nenhum | 0 | nenhum |
| T2:spec | 1 | opus | nenhuma | nenhum | 0 | nenhum |
| T2:quality | 1 | opus | nenhuma | nenhum | 0 | nenhum |
| T3:spec | 1 | opus | nenhuma | nenhum | 0 | nenhum |
| T3:quality | 1 | opus | nenhuma | nenhum | 0 | nenhum |
| final | 1 | opus | nenhuma | nenhum | 2 | nenhum |
| gates-fix1 | 1 | opus | sonnet | nenhum | 0 | nenhum |

### Tarefas

| N | Título | Status | Commits |
|---|---|---|---|
| 1 | Frase de leitura por seção no SKILL.md e teste pos-2.15.0 T2.5 | DONE | 1 |
| 2 | Seção Run status no README do plugin | DONE | 1 |
| 3 | Pesquisa de includeCoAuthoredBy e, só se vale, leitura no preflight | DONE_WITH_CONCERNS | 1 |

### Riscos aceitos

Nenhum.

### Falha

Nenhuma.

### Ressalvas (concerns)

1. spec review not reused: no-record

2. plan review not reused: no-record

3. T1:

```text
name: plan flow.test.mjs -> flow.test.mjs exists but was not changed by this task (the plan lists it only as a file that reads SKILL.md; the test needed no edit). Commit lists only SKILL.md and docs.test.mjs. The commit trailer is Co-Authored-By: Claude Sonnet 5.5, as the call prompt requires, although the session attribution reminder names a different model. Temporary files under /home/odecio/projects/claude-play-wt/_tmp/E136-T1/ were removed.
```

4. T3:

```text
name: key table in https://code.claude.com/docs/en/settings -> https://code.claude.com/docs/en/settings-reference (the settings page no longer carries the table and links to "All settings"; coautoria.md records both URLs)

1. The official page differs from spec ruling R1. Claude Code ignores includeCoAuthoredBy when attribution.commit OR attribution.pr is set. The preflight follows R1 and the plan and looks only at attribution.commit. So with attribution.pr set, no attribution.commit and includeCoAuthoredBy false, the preflight returns trailerDisabled true, while Claude Code would add its default trailer. I did not change the spec or widen the code; the owner can decide whether to align it.
2. The page also accepts "attribution": false (v2.1.281 and later) to turn attribution off. The preflight did not read that form before this task and still does not. It is outside this task and is noted in coautoria.md.
3. Keenable fetch_page_content was not available to this agent and there is no WebFetch tool, so I read the public pages with a curl GET into the task's temporary directory, since deleted.
4. The AC4 and AC5 evidence rows that grep docs/plans/roadmap-pos-2-15-0/log.md depend on H1, recorded on the target. For AC5, the "vale" branch already passes on the delivery branch through test T3.8.
```

5. gates-fix1:

```text
1. O AC4 só fica verde depois de uma escrita no alvo (estágio de registro ou docs), não nesta branch. Depois do merge, em release/pos-2.15.0, usar a CLI do roadmap-tracker: roadmap.mjs log --deliverable E136 --what "includeCoAuthoredBy vale: https://code.claude.com/docs/en/settings-reference". Em seguida, rodar de novo: grep -Eq 'includeCoAuthoredBy (vale|não vale)' docs/plans/roadmap-pos-2-15-0/log.md. Essa é a H1 do plano, não bloqueante. Se o workflow exigir essa evidência verde antes do merge, ela nunca vai passar. Editar a pasta do roadmap na branch ou trocar o comando da evidência contrariaria as regras fixas e a spec aprovada, por isso não fiz nenhum dos dois.

2. Não rodei os 9 gates de novo: o enunciado informa que todos saíram com exit 0 e não mudei arquivo algum.

3. Já registrado em coautoria.md, para o dono: o preflight segue a regra R1 da spec e olha só attribution.commit. A documentação citada diz que attribution.pr também faz o Claude Code ignorar includeCoAuthoredBy, e o preflight também não lê attribution: false.
```

### Gates

- G1: exit 0, total 3843, skipped 7, failing [], log /home/odecio/projects/claude-play/.git/worktrees/E136/pt-evidence/E136-gates/0001-stdout.txt (baseline: exit 0, total 3841, skipped 7, failing [], log /home/odecio/projects/claude-play/.git/worktrees/E135/pt-evidence/E135-gates/0001-stdout.txt)
- G2: exit 0, log /home/odecio/projects/claude-play/.git/worktrees/E136/pt-evidence/E136-gates/0002-stdout.txt (baseline: exit 0, log /home/odecio/projects/claude-play/.git/worktrees/E135/pt-evidence/E135-gates/0002-stdout.txt)
- G3: exit 0, log /home/odecio/projects/claude-play/.git/worktrees/E136/pt-evidence/E136-gates/0003-stdout.txt (baseline: exit 0, log /home/odecio/projects/claude-play/.git/worktrees/E135/pt-evidence/E135-gates/0003-stdout.txt)
- G4: exit 0, log /home/odecio/projects/claude-play/.git/worktrees/E136/pt-evidence/E136-gates/0004-stdout.txt (baseline: exit 0, log /home/odecio/projects/claude-play/.git/worktrees/E135/pt-evidence/E135-gates/0004-stdout.txt)
- G5: exit 0, log /home/odecio/projects/claude-play/.git/worktrees/E136/pt-evidence/E136-gates/0005-stdout.txt (baseline: exit 0, log /home/odecio/projects/claude-play/.git/worktrees/E135/pt-evidence/E135-gates/0005-stdout.txt)
- G6: exit 0, log /home/odecio/projects/claude-play/.git/worktrees/E136/pt-evidence/E136-gates/0006-stdout.txt (baseline: exit 0, log /home/odecio/projects/claude-play/.git/worktrees/E135/pt-evidence/E135-gates/0006-stdout.txt)
- G9: exit 0, log /home/odecio/projects/claude-play/.git/worktrees/E136/pt-evidence/E136-gates/0007-stdout.txt (baseline: exit 0, log /home/odecio/projects/claude-play/.git/worktrees/E135/pt-evidence/E135-gates/0007-stdout.txt)
- G10: exit 0, total 87, skipped 0, failing [], log /home/odecio/projects/claude-play/.git/worktrees/E136/pt-evidence/E136-gates/0008-stdout.txt (baseline: exit 0, total 87, skipped 0, failing [], log /home/odecio/projects/claude-play/.git/worktrees/E135/pt-evidence/E135-gates/0008-stdout.txt)
- G11: exit 0, log /home/odecio/projects/claude-play/.git/worktrees/E136/pt-evidence/E136-gates/0009-stdout.txt (baseline: exit 0, log /home/odecio/projects/claude-play/.git/worktrees/E135/pt-evidence/E135-gates/0009-stdout.txt)

### Entradas humanas

1. **O quê:** Depois do merge, registrar no log.md de docs/plans/roadmap-pos-2-15-0/, no alvo release/pos-2.15.0, a linha do resultado da pesquisa pela CLI do roadmap-tracker (roadmap.mjs log --deliverable E136 --what 'includeCoAuthoredBy <vale|não vale>: <URL>'), copiando o resultado de docs/plans/pos-2-15-0-E136/coautoria.md.
   - **blq:** não (blocking: false)
   - **Contorno:** As peças 1 e 2 e o código da peça 3 entregam sem isso; o resultado e a fonte já ficam em docs/plans/pos-2-15-0-E136/coautoria.md.

2. **O quê:** Se a leitura de includeCoAuthoredBy entrar, escolher o número da candidata entre 2.15.2 e 2.16.0.
   - **blq:** não (blocking: false)
   - **Contorno:** A entrega não toca versão; a escolha só pesa na candidata E140.

3. **O quê:** H2: choose the candidate version, 2.15.2 or 2.16.0, because the preflight now reads includeCoAuthoredBy (new, compatible behavior).
   - **blq:** não (blocking: false)
   - **Contorno:** This deliverable does not touch the version; the choice only matters for candidate E140.

4. **O quê:** H1: after the merge, record on release/pos-2.15.0, with the roadmap-tracker CLI, the log line 'includeCoAuthoredBy vale: https://code.claude.com/docs/en/settings-reference' for deliverable E136.
   - **blq:** não (blocking: false)
   - **Contorno:** The result and its source are already in docs/plans/pos-2-15-0-E136/coautoria.md.

## Registro da execução (final)

### Revisões por estágio ou tarefa

"Correção antes" é o nível (tier) da correção que precedeu a rodada; "nenhuma" quando não houve.

| Estágio/tarefa | Rodada | Modelo revisor | Correção antes | Críticos/importantes | Menores | Não resolvidos |
|---|---|---|---|---|---|---|
| spec | 1 | opus | nenhuma | nenhum | 1 | nenhum |
| plan | 1 | opus | nenhuma | nenhum | 0 | nenhum |
| plan | 2 | opus | sonnet | (contagem do estágio, acima) | | |
| T1:spec | 1 | opus | nenhuma | nenhum | 0 | nenhum |
| T1:quality | 1 | opus | nenhuma | nenhum | 0 | nenhum |
| T2:spec | 1 | opus | nenhuma | nenhum | 0 | nenhum |
| T2:quality | 1 | opus | nenhuma | nenhum | 0 | nenhum |
| T3:spec | 1 | opus | nenhuma | nenhum | 0 | nenhum |
| T3:quality | 1 | opus | nenhuma | nenhum | 0 | nenhum |
| final | 1 | opus | nenhuma | nenhum | 2 | nenhum |
| gates-fix1 | 1 | opus | sonnet | nenhum | 0 | nenhum |

### Tarefas

| N | Título | Status | Commits |
|---|---|---|---|
| 1 | Frase de leitura por seção no SKILL.md e teste pos-2.15.0 T2.5 | DONE | 1 |
| 2 | Seção Run status no README do plugin | DONE | 1 |
| 3 | Pesquisa de includeCoAuthoredBy e, só se vale, leitura no preflight | DONE_WITH_CONCERNS | 1 |

### Riscos aceitos

Nenhum.

### Falha

Nenhuma.

### Ressalvas (concerns)

1. spec review not reused: no-record

2. plan review not reused: no-record

3. T1:

```text
name: plan flow.test.mjs -> flow.test.mjs exists but was not changed by this task (the plan lists it only as a file that reads SKILL.md; the test needed no edit). Commit lists only SKILL.md and docs.test.mjs. The commit trailer is Co-Authored-By: Claude Sonnet 5.5, as the call prompt requires, although the session attribution reminder names a different model. Temporary files under /home/odecio/projects/claude-play-wt/_tmp/E136-T1/ were removed.
```

4. T3:

```text
name: key table in https://code.claude.com/docs/en/settings -> https://code.claude.com/docs/en/settings-reference (the settings page no longer carries the table and links to "All settings"; coautoria.md records both URLs)

1. The official page differs from spec ruling R1. Claude Code ignores includeCoAuthoredBy when attribution.commit OR attribution.pr is set. The preflight follows R1 and the plan and looks only at attribution.commit. So with attribution.pr set, no attribution.commit and includeCoAuthoredBy false, the preflight returns trailerDisabled true, while Claude Code would add its default trailer. I did not change the spec or widen the code; the owner can decide whether to align it.
2. The page also accepts "attribution": false (v2.1.281 and later) to turn attribution off. The preflight did not read that form before this task and still does not. It is outside this task and is noted in coautoria.md.
3. Keenable fetch_page_content was not available to this agent and there is no WebFetch tool, so I read the public pages with a curl GET into the task's temporary directory, since deleted.
4. The AC4 and AC5 evidence rows that grep docs/plans/roadmap-pos-2-15-0/log.md depend on H1, recorded on the target. For AC5, the "vale" branch already passes on the delivery branch through test T3.8.
```

5. gates-fix1:

```text
1. O AC4 só fica verde depois de uma escrita no alvo (estágio de registro ou docs), não nesta branch. Depois do merge, em release/pos-2.15.0, usar a CLI do roadmap-tracker: roadmap.mjs log --deliverable E136 --what "includeCoAuthoredBy vale: https://code.claude.com/docs/en/settings-reference". Em seguida, rodar de novo: grep -Eq 'includeCoAuthoredBy (vale|não vale)' docs/plans/roadmap-pos-2-15-0/log.md. Essa é a H1 do plano, não bloqueante. Se o workflow exigir essa evidência verde antes do merge, ela nunca vai passar. Editar a pasta do roadmap na branch ou trocar o comando da evidência contrariaria as regras fixas e a spec aprovada, por isso não fiz nenhum dos dois.

2. Não rodei os 9 gates de novo: o enunciado informa que todos saíram com exit 0 e não mudei arquivo algum.

3. Já registrado em coautoria.md, para o dono: o preflight segue a regra R1 da spec e olha só attribution.commit. A documentação citada diz que attribution.pr também faz o Claude Code ignorar includeCoAuthoredBy, e o preflight também não lê attribution: false.
```

### Gates

- G1: exit 0, total 3843, skipped 7, failing [], log /home/odecio/projects/claude-play/.git/worktrees/E136/pt-evidence/E136-gates/0013-stdout.txt (baseline: exit 0, total 3841, skipped 7, failing [], log /home/odecio/projects/claude-play/.git/worktrees/E135/pt-evidence/E135-gates/0001-stdout.txt)
- G2: exit 0, log /home/odecio/projects/claude-play/.git/worktrees/E136/pt-evidence/E136-gates/0014-stdout.txt (baseline: exit 0, log /home/odecio/projects/claude-play/.git/worktrees/E135/pt-evidence/E135-gates/0002-stdout.txt)
- G3: exit 0, log /home/odecio/projects/claude-play/.git/worktrees/E136/pt-evidence/E136-gates/0015-stdout.txt (baseline: exit 0, log /home/odecio/projects/claude-play/.git/worktrees/E135/pt-evidence/E135-gates/0003-stdout.txt)
- G4: exit 0, log /home/odecio/projects/claude-play/.git/worktrees/E136/pt-evidence/E136-gates/0016-stdout.txt (baseline: exit 0, log /home/odecio/projects/claude-play/.git/worktrees/E135/pt-evidence/E135-gates/0004-stdout.txt)
- G5: exit 0, log /home/odecio/projects/claude-play/.git/worktrees/E136/pt-evidence/E136-gates/0017-stdout.txt (baseline: exit 0, log /home/odecio/projects/claude-play/.git/worktrees/E135/pt-evidence/E135-gates/0005-stdout.txt)
- G6: exit 0, log /home/odecio/projects/claude-play/.git/worktrees/E136/pt-evidence/E136-gates/0018-stdout.txt (baseline: exit 0, log /home/odecio/projects/claude-play/.git/worktrees/E135/pt-evidence/E135-gates/0006-stdout.txt)
- G9: exit 0, log /home/odecio/projects/claude-play/.git/worktrees/E136/pt-evidence/E136-gates/0019-stdout.txt (baseline: exit 0, log /home/odecio/projects/claude-play/.git/worktrees/E135/pt-evidence/E135-gates/0007-stdout.txt)
- G10: exit 0, total 87, skipped 0, failing [], log /home/odecio/projects/claude-play/.git/worktrees/E136/pt-evidence/E136-gates/0020-stdout.txt (baseline: exit 0, total 87, skipped 0, failing [], log /home/odecio/projects/claude-play/.git/worktrees/E135/pt-evidence/E135-gates/0008-stdout.txt)
- G11: exit 0, log /home/odecio/projects/claude-play/.git/worktrees/E136/pt-evidence/E136-gates/0021-stdout.txt (baseline: exit 0, log /home/odecio/projects/claude-play/.git/worktrees/E135/pt-evidence/E135-gates/0009-stdout.txt)

### Entradas humanas

1. **O quê:** Depois do merge, registrar no log.md de docs/plans/roadmap-pos-2-15-0/, no alvo release/pos-2.15.0, a linha do resultado da pesquisa pela CLI do roadmap-tracker (roadmap.mjs log --deliverable E136 --what 'includeCoAuthoredBy <vale|não vale>: <URL>'), copiando o resultado de docs/plans/pos-2-15-0-E136/coautoria.md.
   - **blq:** não (blocking: false)
   - **Contorno:** As peças 1 e 2 e o código da peça 3 entregam sem isso; o resultado e a fonte já ficam em docs/plans/pos-2-15-0-E136/coautoria.md.

2. **O quê:** Se a leitura de includeCoAuthoredBy entrar, escolher o número da candidata entre 2.15.2 e 2.16.0.
   - **blq:** não (blocking: false)
   - **Contorno:** A entrega não toca versão; a escolha só pesa na candidata E140.

3. **O quê:** H2: choose the candidate version, 2.15.2 or 2.16.0, because the preflight now reads includeCoAuthoredBy (new, compatible behavior).
   - **blq:** não (blocking: false)
   - **Contorno:** This deliverable does not touch the version; the choice only matters for candidate E140.

4. **O quê:** H1: after the merge, record on release/pos-2.15.0, with the roadmap-tracker CLI, the log line 'includeCoAuthoredBy vale: https://code.claude.com/docs/en/settings-reference' for deliverable E136.
   - **blq:** não (blocking: false)
   - **Contorno:** The result and its source are already in docs/plans/pos-2-15-0-E136/coautoria.md.

## Textos cortados no registro

1. **Origem:** docs/plans/pos-2-15-0-E136/reviews.md
   - **Onde entrou:** add-decision --decision
   - **Texto completo:** attribution.commit prevalece: quando alguma configuração o define como texto, trailerDisabledOf segue como hoje; só quando nenhuma o define, o último includeCoAuthoredBy booleano (local sobre projeto sobre usuário) igual a false dá trailerDisabled true. Valor não booleano é ignorado; commitTrailerOf não muda.

2. **Origem:** docs/plans/pos-2-15-0-E136/reviews.md
   - **Onde entrou:** add-pending --text
   - **Texto completo:** Depois do merge, registrar no log.md de docs/plans/roadmap-pos-2-15-0/, no alvo release/pos-2.15.0, a linha do resultado da pesquisa pela CLI do roadmap-tracker (roadmap.mjs log --deliverable E136 --what 'includeCoAuthoredBy <vale|não vale>: <URL>'), copiando o resultado de docs/plans/pos-2-15-0-E136/coautoria.md.

3. **Origem:** docs/plans/pos-2-15-0-E136/reviews.md
   - **Onde entrou:** add-decision --decision
   - **Texto completo:** attribution.commit prevalece: quando alguma configuração o define como texto, trailerDisabledOf segue como hoje; só quando nenhuma o define, o último includeCoAuthoredBy booleano (local sobre projeto sobre usuário) igual a false dá trailerDisabled true. Valor não booleano é ignorado; commitTrailerOf não muda.

4. **Origem:** docs/plans/pos-2-15-0-E136/reviews.md
   - **Onde entrou:** add-pending --text
   - **Texto completo:** Depois do merge, registrar no log.md de docs/plans/roadmap-pos-2-15-0/, no alvo release/pos-2.15.0, a linha do resultado da pesquisa pela CLI do roadmap-tracker (roadmap.mjs log --deliverable E136 --what 'includeCoAuthoredBy <vale|não vale>: <URL>'), copiando o resultado de docs/plans/pos-2-15-0-E136/coautoria.md.
