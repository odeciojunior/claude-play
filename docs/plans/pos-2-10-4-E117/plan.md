# Plano E117 -- health-report.sh mostra os discos e a versão do WSL

Card leve, uma tarefa, em modo Agent numa worktree própria a partir de `release/pos-2.10.4`. Os comandos rodam a partir da raiz da worktree. Os gates de pronto são os de `docs/plans/pos-2-10-4-pre-merge-gates.json` (G2 a G7).

## Tarefas

### Tarefa 1: Corrigir as seções WSL Version e Windows Drives

No script, alterar só `show_wsl_info` em `plugins/productivity-tools/skills/wsl-health-check/scripts/health-report.sh:222-246`. O ramo `else` (linhas 243 a 245) não muda.

Teste primeiro: criar `plugins/productivity-tools/skills/wsl-health-check/scripts/health-report.test.mjs` (`node:test`), ver falhar, editar o script, ver passar. O teste carrega só a função (do `show_wsl_info() {` ao `}` na coluna 1) num `bash -c` e substitui `print_header`, `print_subheader`, `df`, `grep`, `command`, `wslinfo` e `wsl.exe` por funções de shell, para rodar também no contêiner do G7, fora do WSL. Em `win32` os testes são pulados. A função continua chamando esses comandos pelo nome e testando a presença deles com `command -v`. Casos:

- AC1: `df` com cabeçalho, `C:\` em `/mnt/c` e uma linha `/mnt/wsl`; saem o cabeçalho e `/mnt/c`, sem `/mnt/wsl` e sem `No Windows drives mounted`.
- C1: `df` só com `/mnt/wsl`; sai `No Windows drives mounted`, sem o cabeçalho.
- AC2: `wslinfo` devolve `3.0.5.0`; sai `WSL version: 3.0.5.0`.
- C2: sem `wslinfo`, `wsl.exe` emite texto com bytes nulos e CR; sai o texto limpo.
- Falha: o comando escolhido falha sem saída; sai `Unable to get WSL version`.
- Sem `wslinfo` nem `wsl.exe`: a subseção `WSL Version` não aparece.
- C3: `grep` sai com 1; sai `Not running in WSL`, sem subseções.

Fatia AC1 (linha 242, design e R2 da spec):

1. Guardar numa variável a saída de `df -h | awk 'NR==1 || $NF ~ /^\/mnt\/[a-z]$/'`.
2. Se sobrar só o cabeçalho, imprimir `No Windows drives mounted` sem o cabeçalho; senão, imprimir a variável entre aspas. O teste é sobre o número de linhas, não sobre o código de saída do `awk`.

Fatia AC2 (linhas 228 a 232, design e R1 da spec):

1. Com `command -v wslinfo`, obter `wslinfo --version` e imprimir `WSL version: <saída>`.
2. Senão, com `command -v wsl.exe`, obter `wsl.exe --version 2>/dev/null | tr -d '\000\r' | head -5` e imprimir a saída.
3. Sem nenhum dos dois, não imprimir a subseção.
4. O script não usa `pipefail`, e o código de saída de `wsl.exe | tr | head` é o do `head`. Para detectar falha do comando escolhido, guardar a saída numa variável e testar se está vazia; vazia, imprimir `Unable to get WSL version`.

Fechamento: manter o arquivo em LF, não acrescentar dependência, não subir a versão do plugin, revisar o diff (só `show_wsl_info`). Registrar no log a saída da seção WSL INFORMATION como evidência do AC2 (feito pelo orquestrador). Rodar os gates G2 a G7.

Commit: `fix(productivity-tools): health-report mostra os discos e a versão do WSL`.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E117",
  "title": "health-report.sh mostra os discos e a versão do WSL",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-10-4/",
  "constraints": [
    "Alterar só a função show_wsl_info de health-report.sh; o ramo de não WSL fica como está.",
    "Não salvar o script com CRLF.",
    "Manter o texto No Windows drives mounted.",
    "Não acrescentar dependência fora do que o WSL já traz.",
    "Não subir a versão do plugin (DEC-042).",
    "Não editar SKILL.md, README.md do plugin nem os arquivos do porte agy.",
    "Não editar a pasta do roadmap na implementação, salvo o registro do orquestrador no log."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "Corrigir as seções WSL Version e Windows Drives",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/skills/wsl-health-check/scripts/health-report.sh"
        ],
        "test": [
          "plugins/productivity-tools/skills/wsl-health-check/scripts/health-report.test.mjs"
        ]
      },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": [
        "AC1",
        "AC2",
        "C1",
        "C2",
        "C3"
      ],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": {
        "ambiguity": 0,
        "reasoning": 1,
        "blast": 0,
        "verifiability": 0
      },
      "checks": [
        {
          "cmd": "bash plugins/productivity-tools/skills/wsl-health-check/scripts/health-report.sh --wsl --no-color | grep -q '/mnt/c' && ! bash plugins/productivity-tools/skills/wsl-health-check/scripts/health-report.sh --wsl --no-color | grep -q 'No Windows drives mounted'",
          "expect": "exit 0"
        },
        {
          "cmd": "bash plugins/productivity-tools/skills/wsl-health-check/scripts/health-report.sh --wsl --no-color | grep -x 'WSL version: [0-9][0-9.]*'",
          "expect": "exit 0"
        },
        {
          "cmd": "node --test plugins/productivity-tools/skills/wsl-health-check/scripts/health-report.test.mjs",
          "expect": "exit 0"
        },
        {
          "cmd": "bash -n plugins/productivity-tools/skills/wsl-health-check/scripts/health-report.sh && test \"$(tr -cd '\\r' < plugins/productivity-tools/skills/wsl-health-check/scripts/health-report.sh | wc -c)\" -eq 0",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/productivity-tools",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/marketplace-tools/skills/validate-plugin/scripts/lint-plugin.mjs plugins/marketplace-tools",
          "expect": "exit 0"
        },
        {
          "cmd": "claude plugin validate .",
          "expect": "exit 0"
        },
        {
          "cmd": "node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js",
          "expect": "exit 0"
        },
        {
          "cmd": "claude plugin validate plugins/productivity-tools",
          "expect": "exit 0"
        },
        {
          "cmd": "node tools/gate/linux-run.mjs",
          "expect": "exit 0"
        }
      ]
    }
  ],
  "evidence": [
    {
      "ac": "AC1",
      "kind": "smoke",
      "command": "bash plugins/productivity-tools/skills/wsl-health-check/scripts/health-report.sh --wsl --no-color | grep -q '/mnt/c' && ! bash plugins/productivity-tools/skills/wsl-health-check/scripts/health-report.sh --wsl --no-color | grep -q 'No Windows drives mounted'",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "human",
      "command": null,
      "external": false,
      "externalDedupe": null,
      "blq": null
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "As duas fatias (AC1 e AC2) viram uma ou duas tarefas, e em que ordem?",
      "decision": "Uma tarefa só, primeiro a fatia AC1 e depois a AC2.",
      "basis": "O intake pede card leve com uma tarefa; as duas fatias mexem na mesma função do mesmo arquivo; o AC1 tem evidência smoke já pronta no card.",
      "alternative": "Duas tarefas independentes, uma por critério.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Como fazer o teste primeiro e conferir os casos C1 a C3, se o repositório não tem teste automatizado do script?",
      "decision": "Criar health-report.test.mjs ao lado do script, que carrega só show_wsl_info e substitui os comandos externos por funções de shell.",
      "basis": "plan/1 exige arquivo de teste em tarefa que muda código; os casos C1, C2 e C3 não se reproduzem neste WSL sem substituição; o glob plugins/**/*.test.mjs do G7 já apanha o arquivo.",
      "alternative": "Só checks de linha de comando no plano, sem teste que fique no repositório.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Como detectar a falha do comando de versão do WSL?",
      "decision": "Guardar a saída numa variável e imprimir Unable to get WSL version quando estiver vazia.",
      "basis": "Nota do revisor das specs no intake: o script não usa pipefail, e o código de saída de cmd | tr | head é o do head.",
      "alternative": "Ligar pipefail ou ler PIPESTATUS.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
