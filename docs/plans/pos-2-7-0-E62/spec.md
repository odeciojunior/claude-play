# Spec E62 -- Preflight com avisos certos e teste de processos estável

## Intenção

Tirar três falsos sinais do roadmap-release sem mudar o comportamento do workflow: o teste de processos no Windows deixa de depender de uma espera fixa de 500 ms e de matar no `finally` um PID que pode ter sido reaproveitado (issue #41, item 1; REQ-016); o aviso de clone do preflight deixa de chamar de "cache copy" o arquivo do repositório quando o preflight roda fora do cache instalado (issue #41, item 3; REQ-017); e a documentação e o comentário do preflight passam a dizer quando a medida antecipada liga e que ela é a primeira chamada de agente quando roda (issue #34, itens 1, 2 e 4; REQ-018, REQ-019). A DEC-011 fixa que o workflow não muda: o E62 só documenta a ativação e a retomada.

## Escopo

Dentro:
- `plugins/productivity-tools/skills/roadmap-release/scripts/verify-run.test.mjs`: funções de espera e de encerramento conferido no próprio arquivo de teste, um teste de unidade com processo e PID falsos, e o uso delas nos dois testes Windows de `procs` que hoje matam PIDs no `finally`.
- `plugins/productivity-tools/skills/roadmap-release/scripts/preflight.mjs`: rótulo da cópia medida em `checkMarketplaceClones` e o comentário do `runToken` em `runPreflight`.
- `plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs`: testes novos dos critérios 2 e 3 e ajuste das mensagens esperadas nos testes E45 T4 que rodam fora do cache.
- `plugins/productivity-tools/skills/roadmap-release/references/operator.md`: parágrafo da medida antecipada em "Known limits".

Fora:
- `workflow/roadmap-release.js`: nenhuma linha muda (DEC-011; série E55 a E59 da DEC-008). O worktree `_integracao` órfão é do E59; ler o `releaseBranch` do `roadmap.config.json` no alvo antecipado fica fora (DEC-011).
- O teste instável `discover --page` da #41, item 2 (DEC-010, segue como P02).
- A espera "let the child's command line settle" de `verify-run.test.mjs` perto da linha 784, que tem outro propósito.
- `SKILL.md` e `config.md`: a ordem de resolução do alvo que eles descrevem já está certa.

O que não fazer:
- Não mudar `verify-run.mjs` (o código de produção de `procs`); as funções novas vivem só no teste.
- Não mudar o valor de `LOADED_BY_NAME` nem as mensagens de erro de tamanho.
- Não renomear testes existentes nem apagar teste algum.

## Design

**Critério 1 (espera e PID reaproveitado).** Em `verify-run.test.mjs`, ao lado dos testes E33 de `procs`, entram funções de teste com dependências injetáveis:

- `waitGone(pid, created, { alive, createdOf, sleep, now, timeoutMs, stepMs })` repete até o processo sumir ou até o prazo e devolve `true` ou `false`. O prazo é tempo de relógio, não contagem de voltas: `deadline = now() + timeoutMs`, com `now` padrão `Date.now`, `timeoutMs` padrão 10 000 ms (R1) e `stepMs` padrão 100 ms entre consultas. Contar voltas faria o teto real passar de 50 s, porque cada consulta CIM custou cerca de 470 ms.
- A cada volta, `alive(pid)` (padrão `process.kill(pid, 0)`) vem primeiro. Só o `ESRCH` conta como sumido. `createdOf(pid)` é consultado só quando `alive` diz presente. O PID conta como reaproveitado (sumido) só quando `created` e a data atual são os dois números finitos e diferentes. Uma data atual `null` (consulta falhou ou saída ilegível) não conta nem como reaproveitado nem como sumido, e a espera continua. Com `created` nulo nunca há "reaproveitado": só o `ESRCH` encerra a espera. Assim, uma data registrada nula não faz `waitGone` devolver `true` de imediato.
- O `createdOf` padrão, só no Windows, roda `powershell.exe -NoProfile -Command` com `Get-CimInstance Win32_Process -Filter 'ProcessId=<pid>' | Select-Object ProcessId,CreationDate | ConvertTo-Json -Compress` e lê a saída com `parseCimProcs`, exportado de `verify-run.mjs` (já trata `/Date(ms)/` e DMTF). Ele envolve a leitura em `try`/`catch`, porque `parseCimProcs` faz `JSON.parse` sem `try` (`verify-run.mjs:266`). Exceção, saída vazia, PID ausente ou data ilegível dão `null`.
- `endIfSame(pid, created, { kill })` nunca chama `kill` quando `created` não é um número finito e, quando é, chama `kill(pid, created)` repassando o `created` recebido e devolve o resultado dele. `kill(pid, created)` é a operação atômica de comparar e encerrar e devolve `true` só quando encerrou. O `kill` padrão no Windows faz isso num único processo PowerShell (R5):
  - lê `$p = Get-CimInstance Win32_Process -Filter 'ProcessId=<pid>'`;
  - converte com `[DateTimeOffset]::new($p.CreationDate).ToUnixTimeMilliseconds()`, que corta (não arredonda) para milissegundos e por isso bate com o `/Date(ms)/` do `ConvertTo-Json` lido por `createdOf`;
  - compara com `created` e roda `Stop-Process -Id <pid> -Force` só quando são iguais;
  - imprime se encerrou. Processo ausente, data diferente ou erro dão `false`.

  A janela entre a comparação e o `Stop-Process` não é zero. Ela cai do tempo de subida de um PowerShell novo (cerca de 470 ms) para o intervalo entre dois comandos do mesmo script, e o custo desse resto está aceito em R5.

No teste "E33 procs: on Windows a live listener reached only through its ancestor..." as datas de criação de `childPid` e `grandPid` são lidas por `createdOf` logo depois que o pai imprime os PIDs. Logo após esse registro vem `assert.ok(Number.isFinite(created))` para cada um. A espera fixa `setTimeout(res, 500)` dá lugar a `waitGone` para cada PID, com as mesmas mensagens de `assert.ok`.

O `finally` limpa os processos do próprio teste na ordem neto, filho, pai. A ordem serve só para evitar órfão: com o pai morto primeiro, o filho e o neto ficariam sem ninguém que os encerre. Ela não protege contra reaproveitamento. O handle do criador se fecha quando o processo-alvo sai, e o PID pode ser reaproveitado com o criador ainda vivo, por exemplo quando `runProcs` já encerrou o filho e um assert seguinte falha. Por isso:

- o neto e o filho sempre passam por `endIfSame(pid, created)`, nunca por `process.kill` direto, esteja ou não vivo quem os criou;
- não há caminho de `process.kill` sem data: com data nula o processo não é morto, e o possível órfão fica anotado na mensagem do assert, nunca matando PID alheio;
- só depois vem `parent.kill()`, como hoje (o `parent` é o `ChildProcess` do próprio teste, conferido por `exitCode` e `signalCode` nulos).

Conferir a limpeza com um assert que falha de propósito antes do `taskkill` é um experimento descartável na execução, não um teste commitado.

No teste vizinho "E33 procs: on Windows a listener on ::1 is found through its ancestor and ended", o `finally` também encerra `childPid` por `endIfSame`, com a data registrada logo após ler o PID, antes de `parent.kill()` (R2).

Um teste novo, sem `skip` de plataforma, prova o critério com fakes. Nele, `sleep` não espera de verdade e `now` é um relógio falso que avança `stepMs` por volta:

- Um `alive` que diz vivo nas três primeiras consultas faz `waitGone` consultar ao menos quatro vezes e devolver `true`.
- Um `createdOf` que devolve outra data para o mesmo PID faz `waitGone` devolver `true` antes do prazo.
- Um `createdOf` que devolve `null` com `alive` sempre vivo, ou `created` nulo, leva `waitGone` a `false` no prazo, sem `true` imediato.
- `endIfSame` chama o `kill` falso uma vez com exatamente `(pid, created)` e devolve o que ele devolveu (`true` e `false`); com `created` nulo, `undefined` ou `NaN`, nunca chama `kill` e devolve `false`.
- Um `createdOf` cuja execução devolve texto que não é JSON dá `null`, sem lançar.

Um teste só para Windows prova com o script real que o PID reaproveitado não é encerrado. O teste cria o próprio processo (`spawn(process.execPath, ['-e', 'setInterval(()=>{},1000)'])`) e lê a data dele com `createdOf`, com um assert de número finito. Em seguida:

- `kill(pid, created + 1)` devolve `false`, e o processo continua vivo (`process.kill(pid, 0)` não lança);
- `kill(pid, created)` devolve `true`, e `waitGone(pid, created)` devolve `true`.

O teste não depende do relógio da máquina: a data errada é a real mais 1 ms, e não um valor absoluto. O `finally` encerra o processo pelo `ChildProcess` do próprio teste.

**Critério 2 (ciclo de desenvolvimento).** Em `preflight.mjs`, `checkMarketplaceClones` passa a saber se a cópia medida (`wfPath`) está numa pasta de versão do cache, aplicando a `wfPath` a mesma expressão `/plugins/cache/<marketplace>/productivity-tools/<versão>` que hoje se aplica a `trackerFrom` (R3). Fora do cache o rótulo da cópia medida é `local copy`: o aviso fica `the release workflow clone <clone> differs from the local copy <wfPath> (...)`, e o trecho "launching by name loads" para `loadedByName` `cache` diz `the installed cache copy (not measured here)` e para `both` diz `either copy (not confirmed): <clone> or the installed cache copy` (R4), porque o que o lançamento por nome carrega é o cache instalado, não o arquivo do repositório. O aviso de excesso de tamanho do clone com `cache` (`launching by name loads the cache copy`) não cita caminho e continua igual. Os testes E45 T4 que usam `cloneFixture` medem um arquivo temporário fora do cache, então os helpers `differs` e `loadedCopy` de `preflight.test.mjs` ganham o rótulo da cópia como parâmetro e esses testes passam a esperar `local copy`; os nomes dos testes não mudam. Um teste novo, com o arquivo medido fora do cache e `loadedByName` em `clone`, `cache` e `both`, confere que nenhum aviso sobre o clone contém `cache copy <wfPath>` e que o aviso diz `differs from the local copy <wfPath>`.

**Critério 3 (cache instalado).** Um teste novo em `preflight.test.mjs` monta, sob o `userBase` falso, `plugins/cache/mk/productivity-tools/9.9.9/` com `skills/roadmap-tracker/scripts/roadmap.mjs` e `skills/roadmap-release/workflow/roadmap-release.js`, passa `trackerFrom` apontando para `skills/roadmap-release/scripts` dessa pasta e `workflowPath: null` explícito (o `cloneFixture` injeta `workflowPath`, `preflight.test.mjs:1477`), de modo que `wfPath` resolve para a cópia do cache por `workflowFilePath(trackerFrom)`; com um clone diferente em `plugins/marketplaces/mk`, o aviso é exatamente `the release workflow clone <clone> differs from the cache copy <wfPath> (...)` e, com `loadedByName: 'cache'`, termina em `launching by name loads the cache copy <wfPath>`, como hoje.

**Critério 4 (operator.md).** Em `references/operator.md`, seção "Known limits", a frase "The `releaseBranch` of `roadmap.config.json` arrives through the discovery, so pass `targetBranch` to measure before it." é substituída por texto que diz: o `releaseBranch` só no `roadmap.config.json` não liga a medida antecipada na primeira execução, porque ele chega pela descoberta, que roda depois dela; para medir antes da descoberta, passe `targetBranch` em args ou ponha `releaseBranch` no `release.config.json`; e, quando o resultado final ainda tem entregáveis a retomar, os `resumeArgs` dele trazem `targetBranch` (o alvo já resolvido), então uma retomada com esses `resumeArgs` liga a medida antecipada mesmo quando a primeira execução não a ligou, e mede todos os portões de novo; os `resumeArgs` da parada `unfinished-merge` e os `resumeWith` das ações do operador repetem os args recebidos e só trazem `targetBranch` se ele já veio neles. O resto do parágrafo (condições em que nada é medido cedo) fica. O fato vem de `roadmap-release.js`: `PRE_TARGET` lê `A.targetBranch || CFG.releaseBranch` (linha 1766); `resumeArgs` acrescenta `targetBranch: TARGET` só quando `resumeIds` não é vazio (linha 3417); a parada `unfinished-merge` monta `resumeWith` de `A` sem `targetBranch` (linhas 1996 a 1998), assim como a ação de linha 3421 e o `finalResume` sem `resumeArgs`.

**Critério 5 (comentário do preflight).** Em `preflight.mjs`, o comentário acima de `const runToken` em `runPreflight`, que hoje diz "the workflow puts it in its discovery read (the first agent call)", passa a dizer que o workflow o põe na sua primeira chamada de agente: a medida antecipada quando ela roda, senão a leitura da descoberta, de modo que uma retomada leia o git de novo. Fica alinhado ao comentário já certo de `roadmap-release.js` perto da linha 1610 e ao cabeçalho do mesmo arquivo.

Riscos: o E58 também edita as referências do roadmap-release; o `state.md` põe o E62 para integrar primeiro, e um conflito em `operator.md` é resolvido em série. O E62 não toca `roadmap-release.js`, então não pesa na trava da DEC-006.

## Deixado para o plano

- A ordem das tarefas e a divisão em commits (sugestão: teste de processos; aviso de clone e testes; documentação e comentário).
- O nome exato dos testes novos, mantendo o prefixo `E62` para achá-los.
- O texto exato do script PowerShell de `kill` (R5), desde que compare e encerre no mesmo processo e devolva se encerrou.
- O experimento descartável, não commitado, que confere a limpeza neto, filho, pai com um assert que falha de propósito antes do `taskkill`.

```json data
{
  "schema": "spec/1",
  "id": "E62",
  "title": "Preflight com avisos certos e teste de processos estável",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dados um processo falso que demora a sumir e um PID reaproveitado simulado, quando a função de espera do teste de processos roda, então ela espera o processo sumir e não encerra o PID reaproveitado {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/scripts/verify-run.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dado o ciclo de desenvolvimento, quando o preflight avisa sobre o clone, então não chama o arquivo do repositório de cópia do cache {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs}"
    },
    {
      "id": "AC3",
      "text": "Dado o cache instalado, quando o preflight avisa sobre o clone, então mantém o texto cache copy {verify: test; evidence: node --test plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs}"
    },
    {
      "id": "AC4",
      "text": "Dado o operator.md, quando lido, então diz que o releaseBranch só no roadmap.config.json não liga a medida antecipada e que a retomada a liga por injetar targetBranch {verify: human; evidence: operator.md revisado, citado no log do roadmap}"
    },
    {
      "id": "AC5",
      "text": "Dado o comentário do preflight sobre a primeira chamada de agente, quando lido, então nomeia a medida antecipada {verify: human; evidence: preflight.mjs revisado, citado no log do roadmap}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Qual o teto da espera até o processo sumir no teste Windows de procs?",
      "decision": "10 000 ms de relógio (now injetável, padrão Date.now), com 100 ms entre consultas.",
      "basis": "A falha acontece sob carga da suíte inteira; o mesmo teste já espera até 10 s pela porta, e o teto só é atingido quando o processo de fato não some. O prazo é de relógio porque cada consulta CIM custou cerca de 470 ms.",
      "alternative": "5 000 ms, como sugere a issue #41.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "O encerramento conferido pela data de criação vale só para o teste citado na issue ou também para o teste vizinho que mata childPid no finally?",
      "decision": "Vale para os dois testes Windows de procs que matam PIDs no finally.",
      "basis": "O REQ-016 pede que o teste de processos não mate PID reaproveitado, e o teste vizinho tem o mesmo process.kill sem conferência.",
      "alternative": "Mudar só o teste das linhas 620 a 660 citado na issue.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Como o preflight decide se o arquivo medido é a cópia do cache ou um arquivo local?",
      "decision": "Pelo caminho da própria cópia medida (wfPath), com a mesma expressão de pasta de versão do cache já usada para trackerFrom.",
      "basis": "O rótulo descreve o arquivo citado no aviso; com workflowPath explícito, trackerFrom pode estar no cache e o arquivo não.",
      "alternative": "Usar o resultado que já existe para trackerFrom.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Fora do cache, o que o aviso diz sobre a cópia carregada pelo lançamento por nome?",
      "decision": "Rótulo local copy para o arquivo medido; para cache, the installed cache copy (not measured here); para both, o clone ou the installed cache copy, sem citar o caminho local.",
      "basis": "O lançamento por nome carrega o cache instalado (LOADED_BY_NAME, medido no E45), que não é o arquivo do repositório; citar o caminho local como cópia carregada repetiria o erro da issue #41.",
      "alternative": "Trocar só a palavra cache por local e manter o caminho local no trecho launching by name loads.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Como o encerramento conferido evita matar um PID reaproveitado entre a leitura da data de criação e o kill?",
      "decision": "kill(pid, created) compara a CreationDate, cortada para milissegundos com [DateTimeOffset]::new($p.CreationDate).ToUnixTimeMilliseconds(), e roda Stop-Process no mesmo processo PowerShell, devolvendo se encerrou; a janela restante, entre dois comandos do mesmo script, não é zero e fica aceita. Neto e filho sempre passam por endIfSame; a ordem neto, filho, pai só evita órfão, e com data nula nada é morto.",
      "basis": "Ler a data num PowerShell e matar pelo Node depois deixa a janela da saída do PowerShell (cerca de 470 ms); juntar os dois passos reduz a janela a milissegundos. O handle do criador não protege, porque se fecha quando o alvo sai e o PID pode ser reaproveitado com o criador vivo. O corte bate com o /Date(ms)/ do ConvertTo-Json lido por createdOf. É limpeza de teste: o resto da janela custa pouco.",
      "alternative": "Ler a data com createdOf e matar com process.kill no Node, ou segurar um handle .NET (Get-Process) e chamar Kill nele, cujo reuso do handle não foi conferido.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": [],
  "externalEffects": [],
  "removedTests": [],
  "edgeCases": [
    {
      "id": "C1",
      "input": "Data de criação nula: no registro, numa consulta durante a espera, ou no encerramento.",
      "expected": "No registro, um assert falha logo após a leitura; durante a espera, null não conta como reaproveitado nem como sumido e só o ESRCH de alive encerra a espera; no encerramento, endIfSame não chama kill, não há process.kill sem data e o possível órfão fica anotado na mensagem do assert; createdOf nunca lança, mesmo com saída que não é JSON."
    },
    {
      "id": "C2",
      "input": "O processo nunca some dentro do teto.",
      "expected": "waitGone devolve false e o assert do teste falha com a mensagem atual, sem travar a suíte."
    },
    {
      "id": "C3",
      "input": "workflowPath explícito fora do cache com trackerFrom dentro do cache.",
      "expected": "Só o clone do marketplace do cache é medido, como hoje, e o aviso chama o arquivo medido de local copy."
    }
  ]
}
```
