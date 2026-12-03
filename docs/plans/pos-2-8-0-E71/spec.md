# Spec E71 -- Captura no Windows acha o programa do PATH

## Intenção

No Windows, `capture.mjs run -- <programa>` deve rodar o mesmo programa que o `cmd` rodaria pelo PATH e pelo PATHEXT, sem abrir um shell para o comando inteiro. Hoje o spawn de `plugins/productivity-tools/scripts/capture.mjs:453` (`shell: false`) acha só `.com` e `.exe`.

## Reprodução do 9009 (2026-12-03, Windows 11, Node 26.13.1)

Feita com um shim `.cmd`, um `.bat` e um repositório git vazio num diretório temporário fora do repositório, posto à frente do PATH:

- `-- fooshim` (só existe `fooshim.cmd`) e `-- foobat` (só `foobat.bat`): exit 2, `programa não encontrado` (ENOENT), não 9009.
- `-- fooshim.cmd`: o Node recusa `.cmd`/`.bat` com `shell: false` (`EINVAL`), `status` nulo, e a captura grava exit 1 sem saída e sem erro.
- `-- python` e `-- python3`: exit 9009. O primeiro `python` executável no PATH é o shim `python.bat` do pyenv-win, mas o spawn pula o `.bat` e cai no alias da Microsoft Store (`WindowsApps\python.exe`), que imprime "Python não foi encontrado..." no stderr e sai com 9009.

A premissa do relatório (state.md, ASSUMPTION do E71) se confirma em parte: o 9009 vem de resolver o programa sem PATHEXT, mas quem devolve o 9009 é o alias da Store achado depois do shim, e não o `cmd`.

## Escopo

Dentro: resolução de nome simples (sem `/` nem `\`) pelo PATH e PATHEXT no win32; execução de shim `.cmd`/`.bat` achado ali pelo `cmd.exe` com os argumentos entre aspas e recusa dos argumentos que não dá para escapar; relato do 9009; testes em `capture.test.mjs`.

Fora: o modo `--bash`, caminhos com separador, os demais subcomandos, `cmdDigest` e o formato da linha assinada, sistemas que não são Windows.

Não fazer: `shell: true`; busca na pasta atual antes do PATH; outras extensões do PATHEXT (`.js`, `.vbs`, ...); `test.skip` (o pré-merge do E74 recusa teste pulado acrescentado).

## Design

**AC1.** Em `capture.mjs`, uma função exportada `resolveWin32(name, env)` só roda quando `platform === 'win32'` e o nome não tem separador. Ela percorre as entradas de `Path` (chave lida sem caixa) na ordem e, em cada uma, tenta o nome com as extensões de PATHEXT restritas a `.COM;.EXE;.BAT;.CMD` (padrão quando falta PATHEXT). Também tenta o nome como veio se a extensão dele já for uma dessas. O primeiro arquivo achado decide. Se for `.com`/`.exe` ou se nada for achado, o spawn segue como na 2.8.0. Se for `.bat`/`.cmd`, o spawn é `ComSpec` (ou `cmd.exe`) com `/d /s /v:off /c ""<caminho>" "<arg1>" ..."` e `windowsVerbatimArguments: true`. `cmdDigest` continua `commandDigest({argv: opts.program})`. Teste: um shim `.cmd` e um `.bat` numa pasta temporária posta no PATH do `env` injetado. No win32, o teste confere a saída real e o `cmdDigest`; fora do win32, confere o caminho que `resolveWin32` devolve e a linha de comando montada por uma função pura exportada.

**AC2.** No win32, no modo `--`, quando o filho sai com 9009, `runCapture` sai com 2 e `{tool:'capture', error}`, sem gravar evidência. A mensagem diz que o programa não foi achado, com o nome e o 9009, e sugere `--bash`. Não há nova tentativa automática (R2). Teste: um shim `.cmd` que faz `exit /b 9009`.

**AC3.** Fora do win32, nada disso roda: `resolveWin32` nem é chamada e o spawn é o da 2.8.0. Teste: com `platform: 'linux'` injetado e o mesmo `env` com shim, o arquivo passado ao spawn é o nome cru, conferido pela linha de comando montada, sem rodar o shim. Os testes de captura que já existem seguem verdes.

## Deixado para o plano

O nome e a assinatura exatos das funções exportadas, a ordem dos testes e a mensagem final do erro.

```json data
{
  "schema": "spec/1",
  "id": "E71",
  "title": "Captura no Windows acha o programa do PATH",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dado um programa no PATH que só existe como shim .cmd ou .bat, quando capture.mjs run -- <programa> roda no Windows, então o programa roda sem exit 9009 e o cmdDigest é o do comando pedido {verify: test; evidence: node --test plugins/productivity-tools/scripts/capture.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dado um programa que sai com 9009 no Windows, quando a captura termina, então ela tenta uma vez pelo --bash ou diz que o programa não foi achado, sem passar o comando inteiro a um shell {verify: test; evidence: node --test plugins/productivity-tools/scripts/capture.test.mjs}"
    },
    {
      "id": "AC3",
      "text": "Dado um sistema que não é Windows, quando a captura roda, então o comportamento é o da 2.8.0 {verify: test; evidence: node --test plugins/productivity-tools/scripts/capture.test.mjs}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Como rodar um shim .cmd/.bat sem abrir caminho para injeção por argumento?",
      "decision": "Só shims achados no PATH, pelo cmd.exe com /d /s /v:off /c e cada argumento entre aspas. Saída 2 sem rodar nada quando um argumento ou o caminho tem \", %, !, CR, LF ou NUL, ou quando um argumento termina em \\; a mensagem sugere --bash. Teste com 'a&echo INJ' (passa literal, sem linha INJ) e com '%PATH%' (recusado).",
      "basis": "O Node recusa .cmd/.bat com shell false (EINVAL, reproduzido). Entre aspas o cmd não interpreta & | < > ^, mas expande % e, com expansão atrasada, ! (BatBadBut); recusar o que não dá para escapar é o seguro.",
      "alternative": "Escapar todos os metacaracteres com ^ como o cross-spawn, aceitando qualquer argumento.",
      "costIfWrong": "high",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "No exit 9009, tentar de novo pelo --bash ou relatar?",
      "decision": "Relatar: saída 2 com 'programa não encontrado' (nome e 9009) e a sugestão de --bash, sem nova tentativa.",
      "basis": "Tentar pelo --bash exige juntar o argv numa string de shell, o que o card proíbe ('sem passar o comando inteiro a um shell'), e muda o cmdDigest. Com o R1, o caso reproduzido (pyenv python.bat antes do alias da Store) já roda.",
      "alternative": "Tentar uma vez pelo Git Bash com o argv citado.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Onde procurar e com quais extensões?",
      "decision": "Só nas entradas do PATH, em ordem, sem a pasta atual, com as extensões do PATHEXT restritas a .COM, .EXE, .BAT e .CMD; o primeiro achado decide; .com/.exe seguem pelo spawn da 2.8.0.",
      "basis": "Ordem do cmd sem o risco de um .bat plantado no repositório; mantém o caminho dos .exe que já funciona.",
      "alternative": "Seguir o PATHEXT inteiro e procurar antes na pasta atual, como o cmd.",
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
      "id": "C1",
      "input": "Argumento com metacaractere do cmd: 'a&echo INJ'.",
      "expected": "O shim recebe o argumento literal e nenhum comando extra roda."
    },
    {
      "id": "C2",
      "input": "Argumento com % ou ! (ex.: '%PATH%') para um shim .cmd/.bat.",
      "expected": "Saída 2 com erro que sugere --bash; nada roda."
    },
    {
      "id": "C3",
      "input": "Nome com arquivo sem extensão e .bat na mesma pasta do PATH (shims do pyenv-win).",
      "expected": "O arquivo sem extensão é ignorado e o .bat roda."
    }
  ]
}
```
