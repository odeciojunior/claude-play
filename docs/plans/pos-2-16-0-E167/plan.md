# Plano E167 -- Portões de teste sem Docker nem máquina Windows

Spec: `spec.md`, nesta pasta. Ordem: E-A (tarefas 1 e 2), E-B (tarefas 3 e 4), E-C (tarefa 5) e a conferência da suíte inteira (tarefa 6). Todos os comandos rodam na raiz da worktree. O G7 antigo (`tools/gate/linux-run.mjs`, `tools/gate/Dockerfile`, `tools/gate/linux-run.test.mjs`) e o `tools/gate/failures-reporter.mjs` ficam byte a byte como estão. Nada faz push, tag ou publicação.

## Tarefas

### Tarefa 1: Relator dos testes pulados

Arquivos: criar `tools/gate/skips-reporter.mjs` e `tools/gate/isolated-run.test.mjs` (a tarefa 2 acrescenta os testes do portão neste arquivo).

1. Escrever em `tools/gate/isolated-run.test.mjs` o teste do relator, no molde de `tools/gate/linux-run.test.mjs:242-263`: um arquivo de amostra numa pasta temporária com um teste pulado com motivo (`{ skip: 'motivo' }`), um pulado sem motivo (`t.skip()`) e um que passa; rodar `node --test --test-reporter=<url do relator>` sem `NODE_TEST_CONTEXT` no ambiente. Exigir as linhas `SKIP sample.test.mjs:<linha> <nome> -- motivo` e `SKIP sample.test.mjs:<linha> <nome> -- sem motivo`, e nenhuma linha para o teste que passa. O arquivo inteiro se pula fora de `linux`, com o motivo (opção `skip` em cada teste, por uma constante única).
2. Rodar `node --test tools/gate/isolated-run.test.mjs` e ver falhar.
3. Implementar o relator como gerador assíncrono (export default). Não existe evento `test:skip` no `node:test`: o pulado chega como `test:pass` (ou `test:fail`) com `data.skip` definido, `true` ou o texto do motivo (R15). Caminho relativo a `process.cwd()` com `/`, como em `tools/gate/failures-reporter.mjs:19`. Sem importar nada do repositório, porque o portão o copia para a pasta da execução.
4. Rodar o teste e ver passar.
5. Commit: `feat(gate): relator dos testes pulados`.

### Tarefa 2: Portão Linux isolado e sondas

Arquivos: criar `tools/gate/isolated-run.mjs` e `tools/gate/isolation-probe.mjs`; modificar `tools/gate/isolated-run.test.mjs`. Desenho em `spec.md:33-41` e nos rulings R1 a R4 e R9 da spec; complementos em R12 a R18, R20 e R21 deste plano.

Interfaces exportadas por `isolated-run.mjs`:

- `run({ worktree, globs, unshare, setpriv, ip, tmpRoot, realHome, platform, log, handleSignals }) -> Promise<number>`; padrões: `process.cwd()`, `[]`, `GATE_UNSHARE || 'unshare'`, `GATE_SETPRIV || 'setpriv'`, `GATE_IP || 'ip'` (as três variáveis lidas na linha de comando, como `linux-run.mjs:239-246`), `os.tmpdir()`, `os.userInfo().homedir`, `process.platform`, `console.log`, `false`.
- `PROBES`: lista de oito `{ name, check }`; `assertIsolated() -> Promise<void>`, que roda as oito em ordem e lança no primeiro erro, com o nome da sonda na mensagem.

Passos:

1. Escrever os testes em `isolated-run.test.mjs`. Cada execução do portão recebe um `TMPDIR` novo, para o teste conferir que `<TMPDIR>/gate-isolated` fica vazio ou não existe no fim (item (d) da spec). Casos:
   - (a) `node tools/gate/isolated-run.mjs tools/gate/isolation-probe.mjs` sai com 0, com `# pass 8` e `# fail 0`;
   - (b) `GATE_UNSHARE=/nao/existe` e `GATE_SETPRIV=/nao/existe` saem com 2; `GATE_IP=/nao/existe` também (C3);
   - (c) `unshare` falso que só executa o comando recebido: script `#!/bin/sh` com modo 755 que descarta apenas as opções iniciais do `unshare`, até o primeiro argumento que não começa por `-` (`while [ "${1#-}" != "$1" ]; do shift; done; exec "$@"`); sai com 2 e a saída não tem linha `# tests`. O `--inside` e o plano vêm depois do caminho do Node e têm de chegar intactos: um falso que os descartasse reexecutaria o portão em modo host sem fim;
   - (c2) `unshare` falso que isola pela metade: script que retira só o `--net` inicial e faz `exec unshare "$@"`, com `GATE_IP=/bin/true`; sai com 2, a saída nomeia a sonda de rede que falhou e não tem linha `# tests` (R17);
   - (c) e (c2) rodam sempre contra um repositório temporário com um único teste trivial, passado como glob, e com limite de tempo no `spawnSync`: uma regressão no isolamento nunca roda a suíte inteira de dentro de um teste, o que colidiria na porta 48731;
   - `run({ platform: 'win32' })` devolve 2 e diz que só roda em Linux (C1);
   - `run({ tmpRoot, realHome })` com `tmpRoot` dentro de `realHome` (duas pastas temporárias do teste) devolve 2 sem criar `gate-isolated` (C2);
   - SIGINT durante um teste que dorme, num repositório temporário: sai com 130 e a pasta da execução some (C5);
   - um teste que falha dentro do portão, num repositório temporário: exit 1 com a linha `FAIL`, os totais e, havendo `skip`, a linha `SKIP`; e um arquivo sem nenhum teste: exit 1 com "nenhum teste rodou".
   Os casos (a), (c2), SIGINT e falha dentro do portão se pulam com motivo quando `assertIsolated()` passa no próprio processo (R4 da spec; R17).
2. Escrever `isolation-probe.mjs`: um `test()` por item de `PROBES`, oito ao todo. Rodar os testes e ver falhar.
3. Implementar `isolated-run.mjs`, tudo por argv e sem shell, importando `DEFAULT_GLOBS`, `newRunId` e `snapshotWorktree` de `./linux-run.mjs` (`linux-run.mjs:17`, `:33`, `:49-78`):
   - Host: recusar plataforma que não é Linux; conferir que `unshare`, `setpriv` e `ip` existem (caminho ou busca no PATH); recusar `tmpRoot` dentro de `realHome`, e repositório principal igual a `realHome`; foto; pasta `<tmpRoot>/gate-isolated/<newRunId()>` com `home/`, `tmp/`, `gitconfig` e `gate/`, que recebe cópias de `isolated-run.mjs`, `linux-run.mjs`, `failures-reporter.mjs` e `skips-reporter.mjs` (R12); clone como em `linux-run.mjs:186-189`, com o ambiente descrito em `spec.md:35`; plano em `<run>/plano.json`, com o alvo de `/proc/self/ns/mnt` do host.
   - Namespace: `<unshare> --net --mount --map-current-user --keep-caps <process.execPath> <run>/gate/isolated-run.mjs --inside <run>/plano.json`.
   - `--inside`: antes de qualquer montagem, sair se `/proc/self/ns/mnt` é igual ao do host (R13); `<ip> link set lo up`; montagens na ordem de `spec.md:36`; o prefixo do Node e o repositório principal (nas duas montagens dele) entram com `mount --bind -o ro`, para a suíte não conseguir alterar a instalação real do Node (R20); o `/dev/null` cobre cada `gh` e `claude` que exista (link quebrado é ignorado) nas pastas do PATH montado. Só então gravar `<run>/setup-ok`.
   - Ainda no `--inside`: rodar, com o prefixo `setpriv ... env -i ...` de `spec.md:37` e `cwd` no clone, `<run>/node/bin/node <run>/gate/isolated-run.mjs --assert-isolated`, com a saída no stderr; se passar, gravar `<run>/isolated-ok` (R14) e rodar com o mesmo prefixo `timeout --kill-after=10 1800 <run>/node/bin/node --test` com os dois relatores (`failures-reporter.mjs` em `stdout`, `skips-reporter.mjs` em `<run>/skips.txt`) e os globs. Usar `spawn` assíncrono e repassar SIGINT e SIGTERM ao filho. O `--inside` nunca apaga nada, nem a pasta da execução nem pontos de montagem (R20).
   - Host, no fim: sem `setup-ok` ou sem `isolated-ok`, exit 2; senão imprimir falhas, totais, a lista dos pulados (com a contagem) e `exit <n> em <s> s`, com as regras de `linux-run.mjs:199-212` (124 no teto, 1 sem teste). Só o host apaga a pasta da execução, e só depois que o filho terminou (evento `close`), quando as montagens do namespace já não existem: em `finally` no caminho normal; em SIGINT/SIGTERM (com `handleSignals`), encerrar o filho, esperar o `close` dele, só então apagar e sair com 130.
   - Sondas: as oito de `spec.md:39`, nesta ordem: capacidades; interfaces; conexão TCP a `1.1.1.1:443` com limite de 3 s; repositório principal só para leitura, sem escrever nada: `fs.accessSync(repo, fs.constants.W_OK)` tem de lançar `EROFS` (R21); `gh` e `claude`; HOME; chaves do ambiente (ignorando as `NODE_TEST_*`, que o próprio `node --test` cria, R16); arquivo `chmod 000`. No HOME real aceitar apenas a cadeia de pastas até o ponto de montagem do repositório principal (R18).
4. Rodar `node --test tools/gate/isolated-run.test.mjs` e `node tools/gate/isolated-run.mjs tools/gate/isolation-probe.mjs` e ver passar. Conferir que `git status --porcelain` não mostra nada fora dos três arquivos.
5. Commit: `feat(gate): portão Linux isolado sem Docker`.

### Tarefa 3: Comando que lê o resultado da CI

Arquivos: criar `tools/gate/ci-status.mjs` e `tools/gate/ci-status.test.mjs`. Contrato em `spec.md:47`, R5 da spec e C4.

Interface: `run({ sha, gh, git, cwd, log }) -> Promise<number>`; `sha` com padrão `HEAD`, `gh` com padrão `[process.env.GATE_GH || 'gh']`, `git` com padrão `['git']`, `cwd` com padrão `process.cwd()`. Exporta `REQUIRED_JOBS` com os quatro nomes.

1. Escrever o teste, sem rede e válido no Windows: repositório temporário com um commit; `gh` falso como `[process.execPath, <fake-gh>.mjs]`, no molde de `linux-run.test.mjs:66-98`, que registra cada argv e responde `run list` e `run view` a partir de um plano JSON. Casos: quatro `success` (exit 0, quatro linhas e o URL); um job em `failure`; um `cancelled`; um job faltando; run não terminado (3); lista vazia (1); dois runs para o SHA, em que vale o de maior `databaseId` (C4); um run de `pull_request` com `databaseId` maior que o de `push`, em que vale o de `push`; só runs de `pull_request` (1); `gh` inexistente (2); `gh` com exit diferente de 0 (2); commit que não existe (2); argumento começado por `-` (2, sem chamar o `gh`). Exigir que as únicas chamadas ao `gh` sejam `run list` e `run view`, que o `--json` do `run list` peça `event` e que o SHA passado tenha 40 hexadecimais.
2. Rodar `node --test tools/gate/ci-status.test.mjs` e ver falhar.
3. Implementar, por argv e sem shell, com os comandos de `spec.md:47` e dois ajustes. Commit (R22): recusar com 2 um argumento começado por `-`; resolver com `git rev-parse --verify --end-of-options <commit>^{commit}`; conferir o resultado com `/^[0-9a-f]{40}$/` antes de passá-lo ao `gh`. Runs (R23): `--json databaseId,status,conclusion,url,event`, mantendo só os de `event` igual a `push` ou `workflow_dispatch` antes de tomar o de maior `databaseId`.
4. Rodar o teste e ver passar.
5. Commit: `feat(gate): ci-status lê o resultado da CI para um SHA`.

### Tarefa 4: Workflow de CI

Arquivos: criar `.github/workflows/tests.yml`; modificar `tools/gate/ci-status.test.mjs`. Desenho em `spec.md:45` e R6, R7, R8 e R10 da spec.

1. Acrescentar ao teste os casos que leem o workflow (normalizando CRLF para LF), sem biblioteca de YAML: tem `contents: read`; não casa com `pull_request_target|secrets[.]`; toda linha `uses:` fixa um SHA de 40 hexadecimais, que pode ser seguido do comentário `# vX.Y.Z`, e os dois SHAs são os de R7; os nomes `linux (node ${{ matrix.node }})` e `windows (node ${{ matrix.node }})` com a matriz `['24', '26']` geram exatamente os `REQUIRED_JOBS`; o passo de checkout dos DOIS jobs (`linux` e `windows`, conferidos em separado) tem `persist-credentials: false` e `fetch-depth: 0`; o workflow roda `node tools/gate/isolated-run.mjs`.
2. Rodar `node --test tools/gate/ci-status.test.mjs` e ver falhar.
3. Escrever o workflow como em `spec.md:45`. Os comandos de G2, G3, G5 e G9 são copiados literalmente de `docs/plans/2026-12-10-roadmap-pos-2-16-0.md:298-305` (só leitura). O job `linux` também configura a identidade git genérica antes dos portões (R19). Nenhum comentário cita o gatilho proibido nem o contexto de segredos.
4. Rodar o teste e o comando do critério 3 e ver passar.
5. Commit: `feat(ci): testes em Linux e Windows com Node 24 e 26`.

### Tarefa 5: Regras e arquivo de portões no rito novo

Arquivos: modificar `CLAUDE.md`, `.claude/rules/release.md` e `docs/plans/pos-2-10-4-pre-merge-gates.json`. Editar só com Edit; não tocar o `AGENTS.md` (é um link). `.claude/rules/measure.md` não muda (R11 da spec).

`CLAUDE.md`:

- Linha 22: `- **Verify locally** (CI in `.github/workflows/tests.yml` runs only after the owner pushes; the commands below are still the local check):`
- Linha 28: `  - Gate G8 is the Windows job of that CI, read with `node tools/gate/ci-status.mjs <sha>`. Running the suite on a local Windows is optional; only that run must never overlap a suite in WSL (mirrored networking shares the sandbox test port 48731: `.claude/rules/measure.md`, `tools/test-support/sandbox-port-lock.mjs`). The isolated G7 runner has its own network namespace, so port 48731 no longer collides between it and other runs.`
- Linha 37: `2. Local gates G2 to G7 on the candidate and on the rollback branch (G7 = `node tools/gate/isolated-run.mjs`, native, no Docker) and an opus review of the whole candidate. Then the privacy scan, the owner pushes only the release and rollback branches, and `node tools/gate/ci-status.mjs <sha>` must exit 0 on both SHAs.`
- Linha 38: `3. With the owner's authorization: `git merge --ff-only` the candidate into `main`, annotated tag `<plugin>--v<version>`, `git push --atomic origin main refs/tags/<plugin>--v<version>`.`
- Linha 52, só a frase do portão: `` `tools/gate/isolated-run.mjs` is gate G7 (native Linux isolation, no Docker) and `tools/gate/ci-status.mjs` reads G8; `tools/gate/Dockerfile` stays only as a fallback until the first green publication with this procedure; ``

`.claude/rules/release.md`:

- Linha 16: `  - G2 to G7 of `docs/plans/pos-2-10-4-pre-merge-gates.json` through `plugins/productivity-tools/scripts/capture.mjs` (G7 is `tools/gate/isolated-run.mjs`, native, run by agents without the owner).`
- Linha 18: `  - G8 is the CI (`.github/workflows/tests.yml`, Linux and Windows, Node 24 and 26): after the owner's push, `node tools/gate/ci-status.mjs <sha>` exits 0 on the candidate SHA and on the rollback SHA. A local Windows run of the suite is optional, for cards that touch PATH, Git Bash or `.cmd`, and never at the same time as tests in WSL (port 48731).`
- Linha 20: `- **Privacy scan** before the first push:` seguido do restante da linha atual sem mudança.
- Linha 21: `- **Order**, model script in `docs/plans/pos-2-10-4-E128/publicacao.md` (written for the older order): privacy scan; the owner pushes `release/...` and `volta/<plugin>-<n>`; `ci-status` green on both SHAs; `git fetch`; confirm `origin/main` is the expected SHA and the tag is absent; `git merge --ff-only <candidate>` on `main`; annotated tag `<plugin>--v<X>` (`git tag -a ... -m "<plugin> <X>"`); `git push --atomic origin main refs/tags/<tag>`.`

`docs/plans/pos-2-10-4-pre-merge-gates.json:7`: o `cmd` do G7 passa a `node tools/gate/isolated-run.mjs`.

Conferir: o comando do critério 5 sai com 0; `CLAUDE.md` continua abaixo de 200 linhas e de 24 KB; o JSON é válido.

Commit: `docs(release): G7 nativo e G8 pela CI`.

### Tarefa 6: Suíte inteira no portão isolado

Só conferência, sem commit. Com a árvore da branch completa e sem outra suíte rodando na máquina:

1. `node tools/gate/isolated-run.mjs` sai com 0 e imprime os totais e a lista dos pulados (critério 2). Anotar totais e tempo no relatório da entrega.
2. Depois que o portão terminar (nunca ao mesmo tempo), rodar o G1 na mesma árvore e registrar no relatório da entrega a contagem de testes do portão ao lado da contagem do G1, com os pulados de cada um.
3. Conferir que os arquivos protegidos, `plugins/` e `README.md` não mudaram em relação à base `dfdbbea2`, e que a pasta do roadmap e a estratégia também não.

Se um teste falhar só dentro do portão, a tarefa não passa: a correção é em `tools/gate/`, com teste vermelho antes, nunca em `plugins/`.

## Bloco de dados

```json data
{
  "schema": "plan/1",
  "id": "E167",
  "title": "Portões de teste sem Docker nem máquina Windows",
  "spec": "spec.md",
  "roadmap": "docs/plans/roadmap-pos-2-16-0/",
  "constraints": [
    "Trabalhar só dentro da worktree da entrega.",
    "A branch da entrega não edita a pasta do roadmap nem o arquivo de estratégia.",
    "Código é test-first: o teste novo falha antes da mudança e passa depois.",
    "Não apagar nem mudar tools/gate/linux-run.mjs, tools/gate/linux-run.test.mjs, tools/gate/Dockerfile e tools/gate/failures-reporter.mjs.",
    "Nada faz push, tag, merge na main nem publicação.",
    "Nunca rodar duas suítes completas ao mesmo tempo (porta 48731, .claude/rules/measure.md).",
    "Não mudar versões de plugins, o README.md nem arquivos em plugins/.",
    "Repositório público: nenhum caminho de pasta pessoal, nome de projeto privado, id de sessão ou segredo em arquivo algum.",
    "O portão nunca recai em execução sem isolamento (REQ-022).",
    "Mensagens de commit no formato type(scope): description."
  ],
  "tasks": [
    {
      "n": 1,
      "title": "Relator dos testes pulados",
      "deps": [],
      "files": {
        "create": ["tools/gate/skips-reporter.mjs"],
        "modify": [],
        "test": ["tools/gate/isolated-run.test.mjs"]
      },
      "writes": [],
      "produces": ["skips-reporter.mjs: export default async function* (source) -> linhas 'SKIP <arquivo>:<linha> <nome> -- <motivo>'"],
      "consumes": [],
      "covers": ["AC2"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 0, "reasoning": 0, "blast": 0, "verifiability": 0 },
      "checks": [
        { "cmd": "node --test tools/gate/isolated-run.test.mjs", "expect": "exit 0" }
      ]
    },
    {
      "n": 2,
      "title": "Portão Linux isolado e sondas",
      "deps": [1],
      "files": {
        "create": ["tools/gate/isolated-run.mjs", "tools/gate/isolation-probe.mjs"],
        "modify": [],
        "test": ["tools/gate/isolated-run.test.mjs"]
      },
      "writes": [],
      "produces": [
        "run({ worktree, globs, unshare, setpriv, ip, tmpRoot, realHome, platform, log, handleSignals }) -> Promise<number>",
        "assertIsolated() -> Promise<void>",
        "PROBES: Array<{ name, check }>"
      ],
      "consumes": [
        { "task": 1, "sig": "skips-reporter.mjs: export default async function* (source) -> linhas 'SKIP <arquivo>:<linha> <nome> -- <motivo>'" }
      ],
      "covers": ["AC1", "C1", "C2", "C3", "C5"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 1, "reasoning": 2, "blast": 1, "verifiability": 0 },
      "checks": [
        { "cmd": "node --test tools/gate/isolated-run.test.mjs", "expect": "exit 0, sem testes pulados fora do portão em Linux" },
        { "cmd": "node tools/gate/isolated-run.mjs tools/gate/isolation-probe.mjs", "expect": "exit 0 com # pass 8 e # fail 0" },
        { "cmd": "node --test tools/gate/linux-run.test.mjs", "expect": "exit 0" }
      ]
    },
    {
      "n": 3,
      "title": "Comando que lê o resultado da CI",
      "deps": [],
      "files": {
        "create": ["tools/gate/ci-status.mjs"],
        "modify": [],
        "test": ["tools/gate/ci-status.test.mjs"]
      },
      "writes": [],
      "produces": [
        "run({ sha, gh, git, cwd, log }) -> Promise<0|1|2|3>",
        "REQUIRED_JOBS: string[]"
      ],
      "consumes": [],
      "covers": ["AC3", "C4"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 0, "reasoning": 1, "blast": 0, "verifiability": 0 },
      "checks": [
        { "cmd": "node --test tools/gate/ci-status.test.mjs", "expect": "exit 0" }
      ]
    },
    {
      "n": 4,
      "title": "Workflow de CI",
      "deps": [2, 3],
      "files": {
        "create": [".github/workflows/tests.yml"],
        "modify": [],
        "test": ["tools/gate/ci-status.test.mjs"]
      },
      "writes": [],
      "produces": [],
      "consumes": [
        { "task": 3, "sig": "REQUIRED_JOBS: string[]" }
      ],
      "covers": ["AC3", "AC4"],
      "testFirst": true,
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 0, "reasoning": 1, "blast": 1, "verifiability": 1 },
      "checks": [
        { "cmd": "grep -q \"contents: read\" .github/workflows/tests.yml && ! grep -qE \"pull_request_target|secrets[.]\" .github/workflows/tests.yml && node --test tools/gate/ci-status.test.mjs", "expect": "exit 0" }
      ]
    },
    {
      "n": 5,
      "title": "Regras e arquivo de portões no rito novo",
      "deps": [2, 3, 4],
      "files": {
        "create": [],
        "modify": ["CLAUDE.md", ".claude/rules/release.md", "docs/plans/pos-2-10-4-pre-merge-gates.json"],
        "test": []
      },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": ["AC5"],
      "testFirst": { "exempt": "só documentação e configuração de portões; o grep do critério 5 é a conferência" },
      "locks": [],
      "external": false,
      "externalDedupe": null,
      "noCommit": false,
      "score": { "ambiguity": 0, "reasoning": 0, "blast": 1, "verifiability": 1 },
      "checks": [
        { "cmd": "! grep -q \"linux-run\" CLAUDE.md .claude/rules/release.md .claude/rules/measure.md docs/plans/pos-2-10-4-pre-merge-gates.json", "expect": "exit 0" },
        { "cmd": "grep -n \"isolated-run\\|ci-status\" CLAUDE.md .claude/rules/release.md docs/plans/pos-2-10-4-pre-merge-gates.json", "expect": "exit 0, com linhas nos três arquivos" },
        { "cmd": "node -e \"JSON.parse(require('fs').readFileSync('docs/plans/pos-2-10-4-pre-merge-gates.json','utf8'))\"", "expect": "exit 0" },
        { "cmd": "test $(wc -l < CLAUDE.md) -lt 200 && test $(wc -c < CLAUDE.md) -lt 24576", "expect": "exit 0" }
      ]
    },
    {
      "n": 6,
      "title": "Suíte inteira no portão isolado",
      "deps": [1, 2, 3, 4, 5],
      "files": {
        "create": [],
        "modify": [],
        "test": []
      },
      "writes": [],
      "produces": [],
      "consumes": [],
      "covers": ["AC2"],
      "testFirst": { "exempt": "verificação: roda a suíte inteira e confere o escopo, sem mudar código" },
      "locks": ["suite-completa"],
      "external": false,
      "externalDedupe": null,
      "noCommit": true,
      "score": { "ambiguity": 0, "reasoning": 1, "blast": 0, "verifiability": 0 },
      "checks": [
        { "cmd": "node tools/gate/isolated-run.mjs", "expect": "exit 0, com os totais e a lista dos pulados" },
        { "cmd": "node --test \"plugins/**/*.test.mjs\" \".claude/hooks/*.test.mjs\" \"tools/**/*.test.mjs\"", "expect": "exit 0, depois do portão; a contagem de testes vai para o relatório ao lado da do portão" },
        { "cmd": "git diff --quiet dfdbbea2 -- tools/gate/linux-run.mjs tools/gate/linux-run.test.mjs tools/gate/Dockerfile tools/gate/failures-reporter.mjs plugins README.md docs/plans/roadmap-pos-2-16-0 docs/plans/2026-12-10-roadmap-pos-2-16-0.md", "expect": "exit 0" }
      ]
    }
  ],
  "evidence": [
    { "ac": "AC1", "kind": "test", "command": "node --test tools/gate/isolated-run.test.mjs", "external": false, "externalDedupe": null, "blq": null },
    { "ac": "AC2", "kind": "test", "command": "node tools/gate/isolated-run.mjs", "external": false, "externalDedupe": null, "blq": null },
    { "ac": "AC3", "kind": "test", "command": "grep -q \"contents: read\" .github/workflows/tests.yml && ! grep -qE \"pull_request_target|secrets[.]\" .github/workflows/tests.yml && node --test tools/gate/ci-status.test.mjs", "external": false, "externalDedupe": null, "blq": null },
    { "ac": "AC4", "kind": "human", "command": null, "external": false, "externalDedupe": null, "blq": null },
    { "ac": "AC5", "kind": "test", "command": "! grep -q \"linux-run\" CLAUDE.md .claude/rules/release.md .claude/rules/measure.md docs/plans/pos-2-10-4-pre-merge-gates.json", "external": false, "externalDedupe": null, "blq": null },
    { "ac": "AC6", "kind": "human", "command": null, "external": false, "externalDedupe": null, "blq": null }
  ],
  "rulings": [
    {
      "id": "R12",
      "question": "De onde o portão carrega os próprios scripts depois que o tmpfs cobre o HOME real?",
      "decision": "De cópias em <run>/gate: isolated-run.mjs, linux-run.mjs (que ele importa), failures-reporter.mjs e skips-reporter.mjs.",
      "basis": "A worktree que chama o portão pode morar no HOME e fora do repositório principal, e some sob o tmpfs; o clone pode ser de um repositório sem tools/gate, como nos testes. A spec só previa copiar os dois relatores.",
      "alternative": "Rodar os scripts de dentro do clone ou montar também a worktree.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R13",
      "question": "O que impede o modo --inside de montar sobre o host quando o unshare não isola?",
      "decision": "Antes de qualquer montagem, --inside compara o alvo de /proc/self/ns/mnt com o do host, gravado no plano, e sai sem setup-ok se forem iguais.",
      "basis": "Com um unshare falso e um usuário com privilégio, o tmpfs cairia sobre o HOME verdadeiro da máquina.",
      "alternative": "Confiar que mount falha sem privilégio.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R14",
      "question": "Como o host distingue uma conferência de isolamento que falhou de uma suíte que falhou?",
      "decision": "--inside grava um segundo marcador, <run>/isolated-ok, só depois que --assert-isolated sai com 0; sem ele o host sai com 2.",
      "basis": "A spec pede exit 2 quando a conferência falha, e o código de saída sozinho se confunde com o do node --test.",
      "alternative": "Reservar um código de saída especial para a conferência.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R15",
      "question": "De que evento o relator tira os testes pulados?",
      "decision": "De test:pass e test:fail com data.skip definido.",
      "basis": "Conferido no Node 24.23.0: um teste pulado chega como test:pass com data.skip igual a true ou ao motivo; não há evento test:skip, citado no desenho da spec.",
      "alternative": "Ouvir test:skip, que não imprimiria nada.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R16",
      "question": "A sonda das seis chaves de ambiente conta as variáveis que o node --test cria?",
      "decision": "Não: chaves começadas por NODE_TEST_ são ignoradas; qualquer outra chave além das seis reprova.",
      "basis": "Conferido no Node 24.23.0 com env -i: o processo de teste recebe NODE_TEST_CONTEXT e NODE_TEST_WORKER_ID.",
      "alternative": "Exigir exatamente seis chaves, o que reprovaria o arquivo de sonda sempre.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R17",
      "question": "Como provar que a conferência, e não só uma montagem que falha, barra a execução?",
      "decision": "Além do unshare falso que não isola nada (para no --inside), um segundo falso que só retira o --net, com GATE_IP=/bin/true: as montagens passam e a sonda de rede reprova. Esse caso, o do SIGINT e o da falha dentro do portão também se pulam quando a suíte já está dentro do portão.",
      "basis": "Com o falso que não isola, mount e ip falham antes de a conferência rodar; sem o segundo caso, assertIsolated nunca seria exercitada em vermelho. Namespaces aninhados seguem o R4 da spec.",
      "alternative": "Só o unshare falso da spec.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R18",
      "question": "Como a sonda do HOME exige a pasta vazia se o repositório é remontado dentro dela?",
      "decision": "O HOME real só pode conter a cadeia de pastas até o ponto de montagem do repositório principal; com o repositório fora do HOME, fica vazio.",
      "basis": "O R2 da spec recria o caminho do repositório dentro do tmpfs; uma exigência de pasta literalmente vazia reprovaria toda execução com o repositório no HOME.",
      "alternative": "Exigir HOME vazio e deixar o repositório invisível no caminho de sempre.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R19",
      "question": "O job Linux da CI precisa de identidade git?",
      "decision": "Sim: a mesma identidade genérica do job Windows, antes de G2, G3, G5 e G9.",
      "basis": "Esses passos rodam fora do portão isolado, num runner sem user.name nem user.email, e testes que criam commits falhariam.",
      "alternative": "Deixar o runner sem identidade.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R20",
      "question": "Como impedir que a suíte altere a instalação real do Node e que a limpeza apague através de uma montagem?",
      "decision": "O prefixo do Node é montado só para leitura; só o host apaga a pasta da execução, depois que o filho terminou, inclusive em SIGINT e SIGTERM; o --inside nunca apaga nada.",
      "basis": "Um bind com escrita deixaria a suíte modificar o Node do usuário, e uma remoção recursiva com a montagem de pé a seguiria; mount --bind -o ro funciona nesta máquina, segundo a revisão do plano.",
      "alternative": "Bind com escrita, como um bind simples.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R21",
      "question": "Como a sonda prova que o repositório principal é só leitura sem arriscar escrever nele?",
      "decision": "Com fs.accessSync(repo, fs.constants.W_OK), que tem de lançar EROFS; nenhum arquivo é criado.",
      "basis": "assertIsolated também roda fora do portão (condição de pulo dos testes); numa máquina só com loopback, uma sonda que escreve gravaria no repositório real.",
      "alternative": "Criar um arquivo e esperar o EROFS.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R22",
      "question": "Como o ci-status trata o argumento de commit antes de passá-lo ao git e ao gh?",
      "decision": "Recusa com 2 o argumento começado por '-', resolve com git rev-parse --verify --end-of-options <commit>^{commit} e só passa ao gh um resultado de 40 hexadecimais.",
      "basis": "Um argumento começado por '-' seria lido como opção.",
      "alternative": "Passar o argumento direto ao rev-parse --verify.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R23",
      "question": "Quais runs do SHA contam para o ci-status?",
      "decision": "Só os de event push ou workflow_dispatch; entre eles vale o de maior databaseId; sem nenhum, exit 1.",
      "basis": "Um run de pull_request testa um commit de merge, não o SHA que vai ser publicado; refina o R5 da spec.",
      "alternative": "Considerar qualquer run do workflow para o SHA.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    }
  ],
  "needsPerson": [
    {
      "id": "H1",
      "kind": "acceptance",
      "what": "Push da branch da release (e da volta) pelo dono, depois da varredura de privacidade, e conferência com node tools/gate/ci-status.mjs no SHA enviado.",
      "why": "O critério 4 só se verifica com a CI rodando no GitHub, e o push é ato exclusivo do dono (DEC-014).",
      "blocking": false,
      "workaround": "Os critérios 1, 2, 3 e 5 se verificam localmente."
    },
    {
      "id": "H2",
      "kind": "acceptance",
      "what": "Confirmação do dono de uma publicação verde com o rito novo, que libera a retirada do Docker (E-D).",
      "why": "O critério 6 depende de uma publicação, ato do dono, e REQ-028 só deixa o Docker sair depois dela (DEC-017).",
      "blocking": false,
      "workaround": "Esta entrega deixa Dockerfile e linux-run.mjs intactos; a retirada é outra entrega."
    }
  ]
}
```

## Acréscimos da revisão (tarefa 7)

Os itens abaixo vieram da revisão das tarefas e não estão no bloco de dados, que segue como foi aprovado. De dentro do portão um teste ainda alcançava o host, então o namespace passou a cobrir o socket do Docker (`/var/run/docker.sock`, `/run/docker.sock` e também `/run/docker-cli.sock`), `/mnt` e `/run/WSL` (cobrir só `/mnt` não barra o interop do WSL) e `/run/user/<uid>`; o portão sai com 2 se o repositório principal, o prefixo do Node, o HOME ou a pasta temporária ficam sob um caminho coberto. As sondas passaram de oito para doze. O prefixo do Node fora do HOME também fica só para leitura no caminho original. O teste do `unshare` falso exige a mensagem da guarda do namespace, e o `ci-status` exige que a própria execução esteja em `success` e que cada job exigido apareça uma única vez. O `/tmp` do host continua aberto, de propósito (`.claude/rules/release.md`).

## Ajuste do exemplo do relator (2026-12-10)

O exemplo do teste do relator usa `{ skip: true }` no lugar da forma em tempo de execução citada acima. O conferente de integridade é textual e contava a linha do exemplo (dentro de uma string) como teste desligado. O relator só lê `data.skip`, então as asserções não mudaram. Decisão local, recomendada por um opus.
