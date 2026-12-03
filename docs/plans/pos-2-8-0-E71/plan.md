# Plano E71 -- Captura no Windows acha o programa do PATH

Uma só tarefa: a mudança fica em `capture.mjs` e no teste dele. O trabalho é feito só no worktree do card.

## Tarefas

### Tarefa 1: Resolver o programa pelo PATH e PATHEXT no win32

Primeiro os testes em `capture.test.mjs`, ver falhar no Windows, depois implementar em `capture.mjs`, ver passar.

Funções exportadas novas:

- `resolveWin32(name, env) -> string | null`: caminho do primeiro arquivo achado nas entradas de `Path`, na ordem. Chaves `Path`, `PATHEXT` e `ComSpec` lidas sem caixa. Aspas em volta de uma entrada são removidas; entrada vazia ou relativa é ignorada. Em cada pasta: o nome como veio, se a extensão dele for `.com`, `.exe`, `.bat` ou `.cmd`; depois o nome com cada extensão do PATHEXT restrita a essas quatro, na ordem do PATHEXT, anexada em minúsculas (padrão `.COM;.EXE;.BAT;.CMD` sem PATHEXT). Pasta não conta como achado; se `stat` falhar, vale o `lstat` (alias da Store).
- `shimCommand(shimPath, args, env) -> { file, args, windowsVerbatimArguments: true }`: pura. `file` é o `ComSpec` ou `cmd.exe`; `args` é `/d`, `/s`, `/v:off`, `/c` e a string `""<caminho>" "<arg1>" ..."`. Lança `UsageError` quando o caminho ou um argumento tem `"`, `%`, `!`, CR, LF ou NUL, ou quando um argumento termina em `\`.
- `spawnPlan(program, { platform, env }) -> { file, args, windowsVerbatimArguments }`: fora do win32, ou com `/` ou `\` no nome, devolve o programa cru sem chamar `resolveWin32`. No win32, achado `.bat`/`.cmd` vira `shimCommand`; `.com`/`.exe` ou nada achado devolve o programa cru.
- `notFoundError(name, { platform, bash, status }) -> string | null`: pura. Só no win32, fora do `--bash` e com `status` 9009 devolve `programa não encontrado: <nome> (saída 9009 do Windows); se ele depende do shell, use --bash "<string>"`.

Em `runCapture`: no modo `--`, chamar `spawnPlan` com o `childEnv` antes da varredura e da gravação (a recusa não roda nem grava nada) e passar `windowsVerbatimArguments` ao `spawnSync`, que continua com `shell: false`. Logo depois do spawn, se `notFoundError` devolver mensagem, lançar `UsageError` antes de `saveEvidence` (saída 2, `{tool:'capture', error}`, sem nova tentativa). O erro ENOENT continua citando o nome pedido, e `cmdDigest` continua `commandDigest({argv: opts.program})`. A mensagem de recusa do `shimCommand` diz o motivo e sugere `--bash`. Acrescentar ao comentário do cabeçalho uma ou duas linhas sobre a resolução no Windows.

Testes, sem `test.skip` nem opção `skip`: o que só roda no Windows fica num `if (process.platform === 'win32')` dentro do teste, e as asserções puras rodam nos dois sistemas. O `env` injetado apaga toda chave que seja `path` sem caixa e define `Path` com a pasta temporária (fora do repositório) à frente.

- AC1: shim `.cmd` e shim `.bat`. Nos dois sistemas, conferir o caminho de `resolveWin32` e o retorno de `shimCommand`. No win32, rodar por `runCapture` e conferir saída 0, a saída real e o `cmdDigest`.
- C1: argumento `a&echo INJ` chega literal ao shim (shim que repassa `%*` a um script node que imprime o argv) e não há linha `INJ`.
- C2: `%PATH%`, `!`, `"` e argumento terminado em `\` são recusados por `shimCommand`; no win32, `runCapture` sai 2, sugere `--bash`, e nem o marcador do shim nem `pt-evidence` aparecem.
- C3: arquivo sem extensão e `.bat` de mesmo nome na mesma pasta: vale o `.bat`.
- AC2: `notFoundError` nos casos win32, `linux`, `--bash` e outro status; no win32, shim com `exit /b 9009` dá saída 2, erro com o nome e `9009`, sem `pt-evidence`.
- AC3: `spawnPlan` com `platform: 'linux'` e o mesmo `env` com shim devolve o nome cru, sem rodar o shim. Os testes existentes seguem verdes.

Verificação: `node --test plugins/productivity-tools/scripts/capture.test.mjs` no Windows e o gate do card, `node tools/gate/linux-run.mjs`, nunca em paralelo com outro gate.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E71",
  "title": "Captura no Windows acha o programa do PATH",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-8-0/",
  "constraints": [
    "Trabalhar só no worktree do card.",
    "Sem shell: true, sem busca na pasta atual antes do PATH e sem outras extensões do PATHEXT.",
    "Sem test.skip nem opção skip em teste acrescentado.",
    "Nada de porte agy (DEC-004).",
    "Repositório público: nenhum caminho de perfil de usuário em arquivo.",
    "Não subir versão na branch do card (DEC-042) e não editar a pasta do roadmap."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "Resolver o programa pelo PATH e PATHEXT no win32",
      "deps": [],
      "files": {
        "create": [],
        "modify": [
          "plugins/productivity-tools/scripts/capture.mjs"
        ],
        "test": [
          "plugins/productivity-tools/scripts/capture.test.mjs"
        ]
      },
      "writes": [],
      "produces": [
        "resolveWin32(name, env) -> string | null",
        "shimCommand(shimPath, args, env) -> { file, args, windowsVerbatimArguments }",
        "spawnPlan(program, { platform, env }) -> { file, args, windowsVerbatimArguments }",
        "notFoundError(name, { platform, bash, status }) -> string | null"
      ],
      "consumes": [],
      "covers": [
        "AC1",
        "AC2",
        "AC3",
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
        "blast": 1,
        "verifiability": 1
      },
      "checks": [
        {
          "cmd": "node --test plugins/productivity-tools/scripts/capture.test.mjs",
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
      "kind": "test",
      "command": "node --test plugins/productivity-tools/scripts/capture.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC2",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/scripts/capture.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    },
    {
      "ac": "AC3",
      "kind": "test",
      "command": "node --test plugins/productivity-tools/scripts/capture.test.mjs",
      "external": false,
      "externalDedupe": null,
      "blq": null
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Em quantas tarefas dividir o card?",
      "decision": "Uma tarefa, com teste e implementação juntos.",
      "basis": "São dois arquivos, e o dono pediu plano enxuto por tempo e tokens.",
      "alternative": "Uma tarefa por critério de aceite.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Como testar fora do Windows o que a spec deixa para funções exportadas, sem teste pulado?",
      "decision": "Exportar resolveWin32, shimCommand, spawnPlan e notFoundError; as asserções que precisam do cmd ficam num if de plataforma dentro do teste e rodam no Windows por arquivo.",
      "basis": "O gate do card roda em container Linux, onde não há cmd e o código 9009 não existe, e o pré-merge recusa teste pulado acrescentado.",
      "alternative": "Injetar um spawn falso em runCapture.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Como tratar a caixa das extensões, as entradas relativas do PATH e um candidato que o stat não lê?",
      "decision": "Anexar a extensão em minúsculas, ignorar entrada vazia ou relativa e, se stat falhar, aceitar o que o lstat disser que não é pasta.",
      "basis": "O Windows ignora a caixa e o teste no Linux não; entrada relativa seria a pasta atual, que a spec exclui; um alias da Store anterior no PATH não pode ser pulado em favor de um shim posterior.",
      "alternative": "Usar a extensão como está no PATHEXT e só stat.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": []
}
```
