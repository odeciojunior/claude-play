# Spec E139 -- Rastreador e portões mais confiáveis no Windows

## Intenção

Atacar as falhas de ambiente do G8 relatadas na 2.15.0 sem mexer na arquitetura: a gravação do rastreador ganha nova tentativa curta para erros transitórios do Windows (EPERM, EBUSY, EACCES), o arquivo de portões passa a listar os 5 alvos de embed no G5, e a investigação do EADDRINUSE fica preparada para rodar numa sessão no Windows, com o resultado registrado pela CLI no log do roadmap (REQ-026, REQ-027, REQ-028, REQ-029, REQ-036, REQ-037, REQ-039, REQ-065; SRC-01 T3.4, T3.5, T3.6).

## Escopo

Dentro:
- Peça 1 (T3.4): nova tentativa síncrona na gravação de `commitWrites` de `plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.mjs` e dois testes novos com o prefixo `pos-2.15.0 T3.4` em `roadmap.test.mjs`.
- Peça 2 (T3.6): `release-specplan.js` no comando do G5 de `docs/plans/pos-2-10-4-pre-merge-gates.json` e a frase "the gates file lists 4" fora de `.claude/rules/release.md`.
- Peça 3 (T3.5): na branch, só o roteiro e a lista determinística dos testes que sobem a suíte do sandbox, em `docs/plans/pos-2-15-0-E139/investigacao-eaddrinuse.md`; as execuções no Windows e a linha do log ficam para uma pessoa (H1).

Fora:
- O G5 de `docs/plans/roadmap-pos-2-15-0/release.config.json` (portão canônico desta execução) não muda; a peça 2 mexe só no arquivo de portões do procedimento de publicação, como manda REQ-027.
- Nenhuma edição em `docs/plans/roadmap-pos-2-15-0/` na branch de entrega (log, pendências e estado só no alvo, pela CLI).
- `tools/test-support/sandbox-port-lock.mjs`, `make-sandbox.mjs` e os testes do sandbox não mudam (REQ-029: o teste do sandbox faz parte do cenário medido).
- `coordinator.js` não é tocado (DEC-007); nenhum teto de tamanho sobe; `check-roadmap.mjs` e as cópias embutidas não mudam.

O que não fazer:
- Não rodar a suíte inteira no WSL ao mesmo tempo que G7 ou que qualquer sessão no Windows (REQ-039, porta 48731).
- Não rodar `run-batch.mjs`, `run-baseline.mjs`, `run-trigger.mjs`, `sonda-*.mjs` nem `claude -p` (BLQ-1).
- Não prometer o fim da instabilidade: a causa do EPERM é provável, não reproduzida (premissa da estratégia); a peça 1 é endurecimento.

## Design

AC1 (nova tentativa na gravação). A gravação está em `roadmap.mjs:327-343`: para cada arquivo pendente grava `${p.file}.tmp-${pid}` com `fs.writeFileSync` (linha 332) e o renomeia com `fs.renameSync` (linha 333); qualquer erro remove o temporário (linhas 336-338) e lança `Refusal('write-failed', ..., 2)` (linha 340). A mudança acrescenta, no mesmo arquivo, um auxiliar síncrono local `retryTransient(fn)` que chama `fn` até 3 vezes no total (R1), repetindo só quando `e.code` é `EPERM`, `EBUSY` ou `EACCES` e esperando entre as tentativas com `Atomics.wait` sobre um `Int32Array(new SharedArrayBuffer(4))` (R2; SRC-01 T3.4 aceita `Atomics.wait` porque o arquivo não é de `lib/`). As linhas 332 e 333 passam a chamar `retryTransient(() => fs.writeFileSync(tmp, p.next))` e `retryTransient(() => fs.renameSync(tmp, p.file))`, cada passo com suas próprias tentativas (R3). O `catch` das linhas 335-341 fica igual: com falha em todas as tentativas o temporário é removido e a recusa continua `write-failed`, saída 2, com a lista `already written` (REQ-065); a ordem `WRITE_ORDER` (`roadmap.mjs:255`) e a releitura byte a byte (linhas 316-326) não mudam. Os testes entram em `roadmap.test.mjs` usando o auxiliar em processo `cli` (`roadmap.test.mjs:186`) e `t.mock.method(fs, 'renameSync', ...)` sobre o mesmo objeto `fs` padrão que `roadmap.mjs` importa (`roadmap.test.mjs:3`): o teste `pos-2.15.0 T3.4: EPERM uma vez e depois grava` lança EPERM na primeira chamada e delega à função real depois, e afirma saída 0 e o arquivo de destino com o texto novo (falha antes: hoje dá `write-failed`); o teste `pos-2.15.0 T3.4: EPERM em todas as tentativas dá write-failed` usa um comando que grava um só arquivo (`set-status`, como em `roadmap.test.mjs:725`), lança EPERM sempre e afirma `write-failed`, saída 2, o destino com os bytes de antes e nenhum nome com `.tmp-` na pasta (mesmo padrão de `roadmap.test.mjs:729`), além de 3 chamadas ao `renameSync` simulado. Em comando de vários arquivos a gravação parcial já existe hoje e não muda; nenhum teste afirma o contrário.

AC2 (G5 com os 5 alvos). O comando do G5 em `docs/plans/pos-2-10-4-pre-merge-gates.json:5` lista 4 caminhos; ganha no fim `plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js`, ficando igual ao comando de `.claude/rules/workflows-and-lib.md:12` e ao G9 de `release.config.json`. Em `.claude/rules/release.md:17` o item passa a dizer só que o G5 do arquivo de portões roda `embed.mjs --check` nos 5 alvos, sem o parêntese "the gates file lists 4". Nenhum teste fixa esse arquivo: o único teste que lê arquivos de portões, `plugins/productivity-tools/scripts/pre-merge.test.mjs:18-19`, lê os arquivos `pos-2-8-0-*`, que ficam como estão. A conferência determinística (REQ-037) é a evidência de AC2, mais a execução do próprio comando novo do G5 com saída 0.

AC3 (investigação do EADDRINUSE). Um subagente do WSL não roda a suíte do Windows (SRC-01 T3.5), e a branch de entrega não edita a pasta do roadmap; por isso a branch entrega o roteiro `docs/plans/pos-2-15-0-E139/investigacao-eaddrinuse.md` (R4) com: (1) a lista por grep dos testes que sobem a suíte do sandbox, todos chamando `serializeSandboxSuites()` (`tools/test-support/sandbox-port-lock.mjs:90`): `plugins/productivity-tools/skills/roadmap-release/scripts/make-sandbox.test.mjs:12`, `tools/measure/native-code.test.mjs:12`, `tools/measure/run-batch.test.mjs:14`, `tools/measure/defects/native-sentinels.test.mjs:14` e `tools/measure/make-scenario.test.mjs:15`, mais o único uso direto da porta, `make-sandbox.mjs:42`, e o comando de grep que a refaz; (2) as hipóteses a testar (processo WSL e Windows simultâneos, porta ainda presa do teste anterior, trava velha em `os.tmpdir()`); (3) o procedimento com prazo de meio dia, no Git Bash do Windows, sozinho, sem G1, G7 nem lote pago (REQ-039); (4) o texto pronto do comando `roadmap.mjs log --deliverable E139 --what '...'` com `serializeSandboxSuites`, a lista e um dos dois desfechos, "causa achada: ..." ou "não reproduzido em N execuções", a rodar no alvo release/pos-2.15.0 depois do merge. A execução no Windows e a linha do log são H1; AC3 fica aberto até lá, como o AC4 do E136 (DEC-027).

## Deixado para o plano

- Valores exatos das esperas dentro do limite de R2 e o nome final do auxiliar.
- Ordem das tarefas (a peça 2 é independente; a peça 1 roda G1 e G10 só depois de terminar, nunca com G7).
- Redação final do roteiro da peça 3 e do texto do `--what`.

```json data
{
  "schema": "spec/1",
  "id": "E139",
  "title": "Rastreador e portões mais confiáveis no Windows",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dado um renameSync simulado que lança EPERM uma vez, quando um comando grava, então sai 0 com o arquivo gravado; com falha em todas as tentativas, sai 2 write-failed, destino intacto e temporário removido. {verify: test; evidence: grep -q 'pos-2.15.0 T3.4' plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs && node --test --test-name-pattern 'pos-2.15.0 T3.4' plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dado o arquivo de portões, quando a peça 2 termina, então o G5 cita release-specplan.js e a regra de publicação não diz mais que o arquivo lista 4. {verify: test; evidence: grep -q release-specplan.js docs/plans/pos-2-10-4-pre-merge-gates.json && ! grep -q 'the gates file lists 4' .claude/rules/release.md}"
    },
    {
      "id": "AC3",
      "text": "Dada a investigação no Windows, quando termina, então o log desta pasta registra a lista dos testes que sobem a suíte do sandbox (com serializeSandboxSuites) e diz causa achada ou não reproduzido em N execuções. {verify: test; evidence: grep -q serializeSandboxSuites docs/plans/roadmap-pos-2-15-0/log.md && grep -Eq 'causa achada|não reproduzido em' docs/plans/roadmap-pos-2-15-0/log.md}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "\"Repete até 3 vezes\" (REQ-026) quer dizer 3 tentativas no total ou 3 novas tentativas depois da primeira?",
      "decision": "3 tentativas no total (a primeira e mais 2), por passo (escrita do temporário e rename).",
      "basis": "O teste de falha total de SRC-01 T3.4 fala em falha em todas as tentativas; 3 no total limita a espera no pior caso e já cobre o bloqueio curto de antivírus ou indexador do Windows.",
      "alternative": "4 tentativas no total (a primeira e mais 3).",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Como e quanto esperar entre as tentativas?",
      "decision": "Espera síncrona com Atomics.wait sobre um SharedArrayBuffer local, crescente e curta (da ordem de 50 ms e depois 100 ms, no máximo 200 ms somados por passo).",
      "basis": "SRC-01 T3.4 pede espera síncrona e aceita Atomics.wait porque roadmap.mjs não é de lib/; commitWrites é síncrono (roadmap.mjs:327-343).",
      "alternative": "Laço de espera ativa com Date.now() ou sem espera.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "A nova tentativa repete o par escrita mais rename como unidade ou cada passo separado?",
      "decision": "Cada passo separado, por um auxiliar retryTransient(fn) que só repete EPERM, EBUSY e EACCES; outros códigos falham na hora como hoje.",
      "basis": "Repetir só o passo que falhou não regrava um temporário já escrito e mantém o catch existente (roadmap.mjs:335-341) como único caminho de write-failed.",
      "alternative": "Repetir o par escrita e rename inteiro a cada falha.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Onde fica, na branch, o produto da peça 3, se a branch não edita a pasta do roadmap e não roda no Windows?",
      "decision": "No roteiro docs/plans/pos-2-15-0-E139/investigacao-eaddrinuse.md, com a lista por grep, as hipóteses, o procedimento e o texto pronto do comando log da CLI; a execução no Windows e a linha do log ficam para H1, no alvo, depois do merge.",
      "basis": "Mesmo arranjo da DEC-027 para o AC4 do E136; SRC-01 T3.5 diz que um subagente do WSL não roda a suíte do Windows.",
      "alternative": "Cortar a peça 3 e deixar AC3 sem preparo.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": [
    {
      "id": "H1",
      "kind": "data",
      "what": "Abrir uma sessão no Windows (Git Bash) sobre release/pos-2.15.0 já com o E139, seguir o roteiro docs/plans/pos-2-15-0-E139/investigacao-eaddrinuse.md por até meio dia, sozinha (sem G1, G7 nem lote pago), e registrar o resultado no log.md de docs/plans/roadmap-pos-2-15-0/ pela CLI do roadmap-tracker (comando log, deliverable E139), atualizando a pendência do G8.",
      "why": "AC3 exige execuções da suíte no Windows, que um agente no WSL não roda, e a linha do log só entra no alvo, nunca na branch de entrega.",
      "blocking": false,
      "workaround": "As peças 1 e 2 entregam sozinhas; AC3 fica como critério aberto até a sessão no Windows."
    }
  ],
  "externalEffects": [],
  "edgeCases": [
    {
      "id": "C1",
      "input": "fs.writeFileSync do temporário lança EBUSY uma vez.",
      "expected": "Nova tentativa depois da espera curta; o comando sai 0 e o destino fica gravado."
    },
    {
      "id": "C2",
      "input": "renameSync lança um código fora da lista (por exemplo ENOSPC).",
      "expected": "Nenhuma nova tentativa; temporário removido e write-failed, saída 2, como hoje."
    },
    {
      "id": "C3",
      "input": "Comando que grava vários arquivos e falha em todas as tentativas no segundo.",
      "expected": "Comportamento de hoje: write-failed com a lista already written do primeiro; o temporário do segundo é removido."
    },
    {
      "id": "C4",
      "input": "Comando novo do G5 do arquivo de portões.",
      "expected": "Lista 5 caminhos e sai 0 na branch."
    }
  ]
}
```
