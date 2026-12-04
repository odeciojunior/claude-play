# Spec E117 -- health-report.sh mostra os discos e a versão do WSL

## Intenção

Corrigir os dois defeitos de exibição da seção WSL INFORMATION do `health-report.sh`, vistos em 2026-12-04 (SRC-04), que cobrem REQ-033 e REQ-034 e entram no roadmap pela DEC-007. A seção Windows Drives passa a listar os discos montados em `/mnt/<letra>`, e a seção WSL Version passa a mostrar a versão sem letras espaçadas.

## Escopo

Dentro: só a função `show_wsl_info` de `plugins/productivity-tools/skills/wsl-health-check/scripts/health-report.sh` (linhas 222 a 246).

Fora: o ramo de não WSL (`else`, linhas 243 a 245), que fica como está (risco do card); as outras seções do script; `SKILL.md` e `README.md` do plugin, que não descrevem esse detalhe; os arquivos do porte agy (E103); a versão do plugin, que não sobe neste card (DEC-042).

O que não fazer: não salvar o arquivo com CRLF (`.gitattributes` exige `*.sh text eol=lf`); não trocar a mensagem `No Windows drives mounted`, que continua sendo o texto quando não há disco; não acrescentar dependência fora do que o WSL já traz (`awk`, `tr`, `wslinfo`).

## Design

AC1 (Windows Drives). A linha 242 filtra `df -h` por `^/mnt/[a-z]`, mas a primeira coluna do `df` é o dispositivo (`C:\`), não o ponto de montagem, e nada casa. A troca filtra pela última coluna: `df -h | awk 'NR==1 || $NF ~ /^\/mnt\/[a-z]$/'`, guardando o resultado numa variável; se só sobrar o cabeçalho (uma linha), imprime `No Windows drives mounted`. O `awk` sai com 0 mesmo sem casar, por isso o teste é sobre o número de linhas, não sobre o código de saída como no `|| echo` atual. A regex exata `^/mnt/[a-z]$` exclui `/mnt/wsl` e `/mnt/wslg`, que não são discos do Windows. Conferido neste WSL: a saída lista `/mnt/c` e `/mnt/d` com o cabeçalho (R2).

AC2 (WSL Version). A linha 229 só mostra a subseção quando há `wsl.exe`, e a linha 231 imprime a saída UTF-16LE dele, que sai com letras espaçadas no terminal. A nova lógica usa primeiro `wslinfo --version`, nativo do WSL e que devolveu `3.0.5.0` (SRC-04), impresso como `WSL version: <saída>`. Sem `wslinfo` (WSL antigo), cai para `wsl.exe --version 2>/dev/null | tr -d '\000\r' | head -5`, que remove os bytes nulos e os CR da saída UTF-16LE (conferido neste WSL: sai `WSL version: 3.0.5.0`). Sem nenhum dos dois, a subseção não aparece, como hoje sem `wsl.exe`. Se o comando escolhido falhar, imprime `Unable to get WSL version` (R1).

Teste: não há teste automatizado do script no repositório (só `SKILL.md` e `README.md` o citam); a evidência do AC1 é o comando smoke do card e a do AC2 é a saída registrada pelo orquestrador no log.

## Deixado para o plano

A ordem das duas fatias (independentes, cada uma entregável sozinha) e a revisão do diff quanto a LF. Os gates de pronto são os do roadmap: G7 (suíte em contêiner, `node tools/gate/linux-run.mjs`) e G2 a G6 (lint dos plugins, `claude plugin validate`, `embed --check`).

```json data
{
  "schema": "spec/1",
  "id": "E117",
  "title": "health-report.sh mostra os discos e a versão do WSL",
  "mode": "interactive",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dado o WSL com /mnt/c montado, quando health-report.sh --wsl roda, então a seção Windows Drives lista /mnt/c e não diz que não há disco montado {verify: smoke; evidence: bash plugins/productivity-tools/skills/wsl-health-check/scripts/health-report.sh --wsl --no-color | grep -q '/mnt/c' && ! bash plugins/productivity-tools/skills/wsl-health-check/scripts/health-report.sh --wsl --no-color | grep -q 'No Windows drives mounted'}"
    },
    {
      "id": "AC2",
      "text": "Dado o WSL, quando health-report.sh --wsl roda, então a versão do WSL sai sem letras espaçadas {verify: human; evidence: orquestrador, saída registrada no log}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Como obter a versão do WSL legível: wslinfo --version ou converter a saída UTF-16LE do wsl.exe?",
      "decision": "wslinfo --version primeiro; sem wslinfo, wsl.exe --version com tr -d '\\000\\r'; sem nenhum, a subseção não aparece.",
      "basis": "SRC-04: wslinfo é nativo e devolveu 3.0.5.0 sem conversão; o recuo para wsl.exe cobre WSL antigo sem wslinfo, e tr já existe em qualquer distro, ao contrário de iconv.",
      "alternative": "Só converter a saída do wsl.exe com iconv -f UTF-16LE, que mostra kernel e WSLg também mas depende de iconv e da interop do Windows.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Como filtrar os discos do Windows na saída do df?",
      "decision": "awk pela última coluna com a regex exata ^/mnt/[a-z]$, mantendo o cabeçalho e testando se sobrou alguma linha além dele.",
      "basis": "A primeira coluna do df é o dispositivo (C:\\); o ponto de montagem é a última; a regex exata exclui /mnt/wsl e /mnt/wslg.",
      "alternative": "df -h --output=target com grep, que perde tamanho e uso, ou mount -t 9p,drvfs, que muda o formato da saída.",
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
      "input": "WSL sem nenhum disco montado em /mnt/<letra>.",
      "expected": "A seção Windows Drives imprime No Windows drives mounted, sem o cabeçalho do df."
    },
    {
      "id": "C2",
      "input": "WSL antigo sem o comando wslinfo, com wsl.exe disponível.",
      "expected": "A subseção WSL Version mostra a saída do wsl.exe sem bytes nulos nem CR."
    },
    {
      "id": "C3",
      "input": "Máquina fora do WSL.",
      "expected": "A saída é a de hoje: Not running in WSL, sem as subseções."
    }
  ]
}
```
