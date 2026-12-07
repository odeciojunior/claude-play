# Spec E136 -- Documentação do roadmap-release orienta a leitura, mostra o workflow-status e confere a chave de coautoria

## Intenção

Três correções pequenas do productivity-tools, sem comportamento novo obrigatório (card E136; REQ-020, REQ-021, REQ-030, REQ-031, REQ-036, REQ-037):

1. Peça 1 (T2.5): o `SKILL.md` do roadmap-release passa a mandar ler o `operator.md` por seção, porque leituras inteiras custaram cerca de US$ 0,17 a 0,18 cada em 2 de 6 retomadas (SRC-01). Só a frase; o `operator.md` não é dividido (DEC-005).
2. Peça 2 (T3.7): o README do plugin apresenta `scripts/workflow-status.mjs` como ferramenta só de leitura (REQ-021).
3. Peça 3 (T3.8, opcional): conferir na documentação oficial do Claude Code se a chave legada `includeCoAuthoredBy` ainda vale e, só se valer, o preflight a lê e devolve `trailerDisabled: true` para `false` (REQ-030, REQ-031; DEC-012 manteve a peça dentro do E136).

## Escopo

Dentro:
- `plugins/productivity-tools/skills/roadmap-release/SKILL.md`: uma frase, no máximo 300 bytes a mais (hoje 18.499 bytes).
- `plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs`: um teste novo `pos-2.15.0 T2.5`.
- `plugins/productivity-tools/README.md`: duas ou três linhas sobre `workflow-status.mjs`.
- Peça 3: a pesquisa, com o resultado e a fonte gravados na pasta da entrega (`docs/plans/pos-2-15-0-E136/coautoria.md`); se a chave valer, `plugins/productivity-tools/skills/roadmap-release/scripts/preflight.mjs` e um teste novo `pos-2.15.0 T3.8` em `preflight.test.mjs`.

Fora:
- Dividir ou reescrever o `operator.md` (DEC-005).
- Mudar `commitTrailerOf`, o uso de `trailerDisabled` em `roadmap-release.js` ou qualquer outro arquivo do workflow.
- Qualquer meta de custo: o efeito da frase só se observa num lote (E141), que depende de BLQ-1.
- Subir a versão do plugin: isso é da candidata (E140).

O que não fazer:
- Não editar `coordinator.js` (DEC-007) nem a pasta `docs/plans/roadmap-pos-2-15-0/` na branch (regra da entrega: só as etapas de registro e docs, no alvo).
- Não rodar `run-batch.mjs`, `run-baseline.mjs`, `run-trigger.mjs`, `sonda-*.mjs` nem `claude -p` (BLQ-1).
- Não reler o `operator.md` inteiro para escrever a frase; ler só os títulos.

## Design

**AC1 (frase de leitura e teste).** A linha 11 do `SKILL.md` (`plugins/productivity-tools/skills/roadmap-release/SKILL.md:11`) já aponta `references/operator.md` para "Action kinds, resuming and alerts". A frase entra no fim dessa linha, em inglês como o resto do arquivo: ler o `operator.md` uma seção por vez (Grep do título `## `, depois Read com offset e limit), nunca inteiro, com dois exemplos entre aspas que são títulos reais, "Resuming a run" (`references/operator.md:91`) e "Diagnosing a stop" (`references/operator.md:101`). Os títulos de seção do `operator.md` são `##`/`###` (linhas 5, 18, 48, 59, 81, 91, 101, 130, 138, 147, 158, 162, 179, 206, 216, 220). O teste novo `pos-2.15.0 T2.5` em `docs.test.mjs` usa `skillMd` e `operatorMd` já lidos (`workflow/docs.test.mjs:18-19`) e confere duas coisas: (a) o `SKILL.md` contém a regra (regex sobre "one section at a time" e "never whole", ou o texto exato escolhido pelo plano); (b) para cada linha do `SKILL.md` que cita `operator.md`, cada trecho entre aspas duplas retas é um título `## ` ou `### ` do `operator.md`. Hoje essas linhas citam entre aspas só títulos reais: "Agent mode and the integration queue" (`SKILL.md:11`), "Authorizing external effects" e "The list before the run" (`SKILL.md:39`) e "Diagnosing a stop" (`SKILL.md:48`); as outras linhas que citam o `operator.md` (`:17`, `:29`, `:45`, `:50`) não têm aspas duplas. O teste falha antes da frase (parte a) e passa depois (REQ-036).

**AC2 (tamanho).** A frase cabe em cerca de 180 bytes ASCII, abaixo do limite de 18.799 bytes (`wc -c` hoje dá 18.499). O plano mede com `wc -c` depois da edição.

**AC3 (README).** `scripts/workflow-status.mjs` é telemetria só de leitura (`scripts/workflow-status.mjs:2-3`): resume `progress.json`, `run.json` e `journal.jsonl` num JSON (`--json`) ou numa linha de texto, sem gravar nada; uso `node scripts/workflow-status.mjs [--progress <progress.json>] [--run <run.json>] [--journal <journal.jsonl>] [--json]` (`:164`). Entra uma seção curta `## Run status` logo depois da tabela "Output Directories" (`README.md:58-71`) e antes de "Prerequisites" (`:73`), com duas ou três linhas: o que lê, que não grava nada e a linha de uso. O texto não cita agy, antigravity nem run_workflow, então o teste E103 (`scripts/independence.test.mjs:304-319`) segue verde; o arquivo segue UTF-8 sem BOM e com LF, que é o que `encoding.test.mjs` confere. Tarefa de documentação: a conferência determinística é o próprio AC3 (REQ-037).

**AC4 (resultado da pesquisa no log).** A pesquisa é a primeira tarefa da peça 3: ler a página oficial de configurações do Claude Code (`https://code.claude.com/docs/en/settings`, tabela de chaves de `settings.json`) e conferir se `includeCoAuthoredBy` ainda aparece como chave aceita (mesmo marcada como obsoleta em favor de `attribution`) e qual das duas prevalece. A tarefa grava em `docs/plans/pos-2-15-0-E136/coautoria.md` a frase exata `includeCoAuthoredBy vale` ou `includeCoAuthoredBy não vale`, a URL, a data da consulta e o trecho citado. Sem confirmação (página fora do ar ou sem a chave), o resultado é `não vale` (o plano de melhorias, T3.8, manda encerrar nesse caso). O `log.md` da pasta do roadmap não é editado na branch (R2); a linha que o AC4 procura entra no alvo pela CLI do roadmap-tracker (`roadmap.mjs log --deliverable E136 --what "includeCoAuthoredBy <vale|não vale>: <URL>"`), o que fica como critério aberto (H1).

**AC5 (preflight lê a chave).** Hoje `trailerDisabledOf` (`skills/roadmap-release/scripts/preflight.mjs:898-901`) só olha `attribution.commit` das três configurações lidas em `preflight.mjs:1048` (usuário, projeto, local, nessa ordem de precedência crescente). Se a pesquisa disser `vale`, a função passa a: quando alguma configuração define `attribution.commit` como texto, valer o comportamento atual sem mudança (R1); quando nenhuma define, devolver `true` se o último `includeCoAuthoredBy` booleano (local sobre projeto sobre usuário) for `false`. Um valor não booleano (por exemplo a string "false") é ignorado. `commitTrailerOf` (`:890-896`) não muda: sem `attribution.commit` ele já devolve `null`. O teste novo `pos-2.15.0 T3.8` em `preflight.test.mjs` segue o modelo de `trailerRun` (`scripts/preflight.test.mjs:280-290`) com um ajudante que grava objetos de configuração inteiros, e confere: `includeCoAuthoredBy: false` só no usuário dá `trailerDisabled === true` e `trailer === null`; `true` dá `false`; `attribution.commit: 'P: p'` no projeto com `includeCoAuthoredBy: false` no local dá `trailerDisabled === false` e `trailer === 'P: p'`; a string "false" dá `false`. O teste falha antes e passa depois (REQ-036). Os testes E88 existentes (`:291-325`) seguem verdes. Se a pesquisa disser `não vale`, a tarefa de código não roda e o AC5 não se aplica pela própria evidência do card.

Cada item fonte confere: REQ-020 em AC1 e AC2; REQ-021 em AC3; REQ-030 em AC4; REQ-031 em AC5; REQ-036 nos testes `pos-2.15.0 T2.5` e `pos-2.15.0 T3.8`; REQ-037 na conferência do AC3 e do AC2.

## Deixado para o plano

- Texto exato da frase do `SKILL.md` e o regex do teste, dentro de 300 bytes.
- Texto exato da seção `## Run status` do README.
- Ordem das tarefas: as peças 1 e 2 são independentes; na peça 3, a pesquisa vem antes e decide se a tarefa de código roda.
- Se a leitura da chave entrar, avisar no relatório que a escolha entre 2.15.2 e 2.16.0 fica com o dono antes da candidata (H2).

```json data
{
  "schema": "spec/1",
  "id": "E136",
  "title": "Documentação do roadmap-release orienta a leitura, mostra o workflow-status e confere a chave de coautoria",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dado o SKILL.md do roadmap-release, quando docs.test.mjs roda, então ele contém a regra de leitura por seção e cada seção do operator.md citada entre aspas existe como título. {verify: test; evidence: grep -q 'pos-2.15.0 T2.5' plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs && node --test --test-name-pattern 'pos-2.15.0 T2.5' plugins/productivity-tools/skills/roadmap-release/workflow/docs.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dada a frase nova, quando se mede o SKILL.md, então ele tem no máximo 300 bytes a mais que os 18.499 de hoje (SRC-01). {verify: test; evidence: test \"$(wc -c < plugins/productivity-tools/skills/roadmap-release/SKILL.md)\" -le 18799}"
    },
    {
      "id": "AC3",
      "text": "Dado o README do plugin, quando a peça 2 termina, então ele cita workflow-status.mjs e os testes de independência e codificação passam. {verify: test; evidence: grep -q workflow-status.mjs plugins/productivity-tools/README.md && node --test plugins/productivity-tools/scripts/independence.test.mjs plugins/productivity-tools/scripts/encoding.test.mjs}"
    },
    {
      "id": "AC4",
      "text": "Dada a pesquisa da peça 3, quando termina, então o log desta pasta diz se includeCoAuthoredBy vale ou não vale, com a fonte oficial. {verify: test; evidence: grep -Eq 'includeCoAuthoredBy (vale|não vale)' docs/plans/roadmap-pos-2-15-0/log.md}"
    },
    {
      "id": "AC5",
      "text": "Dada a chave confirmada, quando o preflight lê includeCoAuthoredBy false, então devolve trailerDisabled true; se o log diz que não vale, o critério não se aplica. {verify: test; evidence: grep -q 'includeCoAuthoredBy não vale' docs/plans/roadmap-pos-2-15-0/log.md || (grep -q 'pos-2.15.0 T3.8' plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs && node --test --test-name-pattern 'pos-2.15.0 T3.8' plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs)}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Se includeCoAuthoredBy valer, como ele se combina com attribution.commit no preflight?",
      "decision": "attribution.commit prevalece: quando alguma configuração o define como texto, trailerDisabledOf segue como hoje; só quando nenhuma o define, o último includeCoAuthoredBy booleano (local sobre projeto sobre usuário) igual a false dá trailerDisabled true. Valor não booleano é ignorado; commitTrailerOf não muda.",
      "basis": "A chave nova attribution substitui a legada, então a legada só pesa na falta da nova; a pesquisa da peça 3 confere essa precedência na mesma página oficial antes do código.",
      "alternative": "trailerDisabled true quando qualquer das duas desliga a coautoria (OU entre attribution.commit vazio e includeCoAuthoredBy false).",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Onde a branch grava o resultado da pesquisa, se o AC4 procura no log.md da pasta do roadmap e a branch não edita essa pasta?",
      "decision": "A branch grava o resultado, a URL, a data e o trecho em docs/plans/pos-2-15-0-E136/coautoria.md; a linha do log.md entra no alvo depois do merge, pelo comando log da CLI do roadmap-tracker, e o AC4 fica como critério aberto até lá.",
      "basis": "A regra da entrega proíbe a branch de editar docs/plans/roadmap-pos-2-15-0/ (só as etapas de registro e docs, no alvo), e o bloqueio BLQ-2 do E132 veio justamente de escrita nessa pasta pela branch.",
      "alternative": "Rodar roadmap.mjs log na branch, dentro da pasta do roadmap.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "A peça 3, opcional e Could (DEC-010), entra nesta entrega ou é cortada?",
      "decision": "Entra: a pesquisa sempre roda; a tarefa de código só roda se o resultado for vale. Sem confirmação na página oficial, o resultado é não vale e a peça fecha só com o registro.",
      "basis": "São no máximo dois arquivos e um teste (plano de melhorias, T3.8), e o card já prevê os dois desfechos nos critérios AC4 e AC5.",
      "alternative": "Cortar a peça 3 e deixar AC4 e AC5 sem cumprir.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Onde fica a frase de leitura por seção no SKILL.md e onde fica o texto sobre workflow-status.mjs no README?",
      "decision": "A frase entra no fim da linha 11 do SKILL.md, que já aponta o operator.md, com dois títulos reais entre aspas como exemplo; o README ganha a seção curta ## Run status entre Output Directories e Prerequisites.",
      "basis": "A linha 11 é o ponto em que a sessão decide abrir o operator.md, e uma seção própria no README não mexe nas tabelas de skills nem na seção Antigravity que o teste E103 lê.",
      "alternative": "Uma linha nova nas regras do SKILL.md e uma linha na tabela de skills do README.",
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
      "what": "Depois do merge, registrar no log.md de docs/plans/roadmap-pos-2-15-0/, no alvo release/pos-2.15.0, a linha do resultado da pesquisa pela CLI do roadmap-tracker (roadmap.mjs log --deliverable E136 --what 'includeCoAuthoredBy <vale|não vale>: <URL>'), copiando o resultado de docs/plans/pos-2-15-0-E136/coautoria.md.",
      "why": "O AC4 procura a linha no log.md da pasta do roadmap, que a branch não pode editar; nenhuma tarefa do plano roda no alvo.",
      "blocking": false,
      "workaround": "As peças 1 e 2 e o código da peça 3 entregam sem isso; o resultado e a fonte já ficam em docs/plans/pos-2-15-0-E136/coautoria.md."
    },
    {
      "id": "H2",
      "kind": "decision",
      "what": "Se a leitura de includeCoAuthoredBy entrar, escolher o número da candidata entre 2.15.2 e 2.16.0.",
      "why": "O card e o plano de melhorias deixam essa escolha com o dono, porque a leitura é comportamento novo, ainda que compatível.",
      "blocking": false,
      "workaround": "A entrega não toca versão; a escolha só pesa na candidata E140."
    }
  ],
  "externalEffects": [],
  "edgeCases": [
    {
      "id": "C1",
      "input": "includeCoAuthoredBy: false no local e attribution.commit 'P: p' no projeto.",
      "expected": "trailerDisabled false e trailer 'P: p' (R1)."
    },
    {
      "id": "C2",
      "input": "includeCoAuthoredBy com a string \"false\" em vez do booleano.",
      "expected": "Ignorado: trailerDisabled false."
    },
    {
      "id": "C3",
      "input": "A página oficial está fora do ar ou não cita includeCoAuthoredBy.",
      "expected": "O resultado gravado é includeCoAuthoredBy não vale, com a URL e a data; a tarefa de código não roda."
    },
    {
      "id": "C4",
      "input": "Uma linha do SKILL.md cita o operator.md com um trecho entre aspas que não é título.",
      "expected": "O teste pos-2.15.0 T2.5 falha nomeando o trecho."
    }
  ]
}
```
