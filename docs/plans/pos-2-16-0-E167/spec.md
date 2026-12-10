# Spec E167 -- Portões de teste sem Docker nem máquina Windows

## Intenção

Tirar da publicação a dependência do Docker Desktop ligado e da sessão manual no Windows, sem perder as proteções que os dois davam (SRC-05, `docs/plans/2026-12-10-plano-sem-docker-e-windows.md`, seções 2 e 6). O G7 passa a ser um portão Linux isolado nativo (`unshare` + `setpriv`), que os agentes rodam sem o dono (DEC-012). A suíte obrigatória no Windows passa a ser o job Windows de uma CI no GitHub Actions, lida por um comando local (DEC-013), com o push das branches de release e de volta feito só pelo dono, depois da varredura de privacidade (DEC-014). O suporte a Windows nativo nos plugins continua (DEC-015) e nenhum código entregue aos usuários muda (REQ-029).

## Escopo

Dentro (peças E-A, E-B e E-C de SRC-05, seção 7.1):

- E-A: `tools/gate/isolated-run.mjs`, o arquivo de sonda `tools/gate/isolation-probe.mjs`, o relator `tools/gate/skips-reporter.mjs` e os testes `tools/gate/isolated-run.test.mjs`.
- E-B: `.github/workflows/tests.yml`, `tools/gate/ci-status.mjs` e `tools/gate/ci-status.test.mjs`.
- E-C: `CLAUDE.md`, `.claude/rules/release.md` e `docs/plans/pos-2-10-4-pre-merge-gates.json`.

Fora:

- E-D (apagar `tools/gate/Dockerfile`, `tools/gate/linux-run.mjs` e `tools/gate/linux-run.test.mjs`): só depois de uma publicação verde com o rito novo (critério 6, humano; DEC-017). Os três arquivos ficam intactos nesta entrega.
- E-E (G8 local por interop, `tools/gate/windows-run.mjs`): opcional e fora dos critérios.
- A tabela `roadmap:gates` da estratégia `docs/plans/2026-12-10-roadmap-pos-2-16-0.md` (linhas 294 a 307) e qualquer arquivo de `docs/plans/roadmap-pos-2-16-0/`: o orquestrador os atualiza depois, por revisão aprovada pelo `roadmap-tracker`.
- As versões dos plugins, o `README.md` e qualquer arquivo em `plugins/`.
- Os `release.config.json` antigos e os textos de tabela em `plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs`, que são histórico e dado de teste (SRC-05, seção 7.1, passo 3).

O que não fazer:

- Não fazer push, tag nem merge na `main`; o critério 4 é do dono.
- Não usar segredos, `pull_request_target` nem tags móveis de action no workflow; nem citar a palavra `pull_request_target` em comentário, porque o critério 3 a procura no arquivo inteiro.
- Não recair em execução sem isolamento quando `unshare`, `setpriv`, `ip` ou uma montagem falham (REQ-022).
- Não mudar o comportamento do `linux-run.mjs` nem do `failures-reporter.mjs`.
- Não escrever caminhos da pasta pessoal, nomes de projetos privados, ids de sessão ou segredos em nenhum arquivo; o repositório é público.

## Desenho

**Critério 1 (testes do isolamento).** `tools/gate/isolated-run.mjs` importa `DEFAULT_GLOBS`, `newRunId` e `snapshotWorktree` de `tools/gate/linux-run.mjs:17`, `:33` e `:49-78`, que já são exportados; o `linux-run.mjs` não muda. A execução tem três etapas, todas por argv e sem shell:

1. No host: `snapshotWorktree(worktree)`; a pasta da execução `<tmp>/gate-isolated/<newRunId()>` fica em `os.tmpdir()` (se cair dentro do HOME real, sai com 2). Nela ficam `home/`, `tmp/`, um `gitconfig` gerado (`user.name gate`, `user.email gate@example.invalid`, `init.defaultBranch main`) e cópias de `failures-reporter.mjs` e `skips-reporter.mjs`. O clone segue `linux-run.mjs:186-189` (`git clone --no-local --no-checkout`, `fetch` do SHA da foto, `checkout --detach`), rodado no host com `GIT_CONFIG_GLOBAL` apontando o arquivo gerado e `GIT_CONFIG_NOSYSTEM=1`, sem as variáveis `GIT_DIR`, `GIT_WORK_TREE`, `GIT_INDEX_FILE` e `GIT_COMMON_DIR`, como em `linux-run.mjs:36-38`.
2. Namespace: `unshare --net --mount --map-current-user --keep-caps <node> isolated-run.mjs --inside <plano.json>`. O modo `--inside` sobe o loopback (`ip link set lo up`) e faz as montagens nesta ordem: o prefixo de instalação do Node (dois níveis acima de `process.execPath`) em bind para `<run>/node`; o repositório principal em bind só para leitura para `<run>/host-repo`; tmpfs sobre o HOME real; `mkdir -p` do caminho original do repositório dentro do tmpfs e bind só para leitura de `<run>/host-repo` de volta para ele (assim o repositório continua visível no caminho de sempre, só para leitura, como em P7, mesmo quando mora dentro do HOME); `/dev/null` em bind sobre cada `gh` e `claude` achados nas pastas do PATH montado. O PATH montado é `<run>/node/bin:/usr/local/bin:/usr/bin:/bin`. Qualquer falha nessa etapa faz o `--inside` sair sem gravar o marcador `<run>/setup-ok`.
3. Sem capacidades: `setpriv --inh-caps=-all --ambient-caps=-all --bounding-set=-all env -i HOME=<run>/home TMPDIR=<run>/tmp PATH=<montado> LANG=C.UTF-8 GIT_CONFIG_GLOBAL=<run>/gitconfig GIT_CONFIG_NOSYSTEM=1`, primeiro com `node isolated-run.mjs --assert-isolated` e depois, no mesmo ambiente, com `timeout --kill-after=10 1800 node --test ...`.

`--assert-isolated` chama `assertIsolated()` (exportada), que confere: `CapEff` zerado em `/proc/self/status`; `os.networkInterfaces()` só com `lo`; uma conexão TCP a um endereço externo falha; escrever no repositório principal (achado por `git -C <clone> remote get-url origin`, que é o caminho do clone) dá `EROFS`; `gh --version` e `claude --version` não rodam; `os.homedir()` está dentro da pasta da execução e a pasta de `os.userInfo().homedir` (o HOME real, lido do passwd) está vazia; as chaves de `process.env` são só as seis da lista; um arquivo criado com `chmod 000` em `TMPDIR` não é lido (`EACCES`). Se essa conferência falha, o portão sai com 2 sem rodar a suíte: é a garantia de REQ-022 mesmo diante de um `unshare` que não isola. Os códigos de saída seguem `linux-run.mjs:8` e `:205-223`: 2 quando o portão não rodou (inclusive em plataforma que não é Linux, quando falta o marcador `setup-ok` ou quando `GATE_UNSHARE`, `GATE_SETPRIV` ou `GATE_IP`, que trocam os binários, apontam para algo que não existe); 1 quando nenhum teste rodou; senão, o exit do `node --test` (124 no teto de tempo). A pasta da execução é apagada no fim e em SIGINT/SIGTERM, como em `linux-run.mjs:178-182`.

`tools/gate/isolation-probe.mjs` é um arquivo de `node:test` com as mesmas oito sondas como testes separados; o nome não termina em `.test.mjs`, para os globs de `DEFAULT_GLOBS` não o pegarem fora do portão. `tools/gate/isolated-run.test.mjs` (pulado inteiro fora de `linux`, com o motivo) tem: (a) um teste que roda `node tools/gate/isolated-run.mjs tools/gate/isolation-probe.mjs` e exige exit 0 com `# pass 8` e `# fail 0`, que prova sem rede, repositório só leitura, `gh`/`claude` fora, HOME temporário, ambiente limpo e arquivo sem permissão ilegível; (b) exit 2 com `GATE_UNSHARE=/nao/existe` e com `GATE_SETPRIV=/nao/existe`; (c) exit 2 com `GATE_UNSHARE` apontando um `unshare` falso (um script que só executa o comando recebido, sem isolar), que prova que a conferência barra a execução; (d) a pasta da execução não fica para trás nos três casos. O teste (a) se pula com motivo quando já roda dentro do portão isolado (`assertIsolated()` passa no próprio processo), porque ali o portão de fora já fez a mesma conferência e um namespace aninhado sem capacidades não é o caso que se quer provar.

**Critério 2 (a suíte inteira no portão).** Sem globs, o `isolated-run.mjs` roda `DEFAULT_GLOBS` com dois relatores: `failures-reporter.mjs` no stdout, que já emite as linhas `# tests`, `# pass`, `# skipped` etc. (`tools/gate/failures-reporter.mjs:6` e `:28-29`), e o novo `tools/gate/skips-reporter.mjs` com destino `<run>/skips.txt`, que emite uma linha `SKIP <arquivo>:<linha> <nome> -- <motivo>` por evento `test:skip`. O portão imprime as falhas, os totais, a lista dos pulados e `exit <n> em <s> s`, como `linux-run.mjs:199-212`. Um relator separado mantém intacta a saída do `linux-run.mjs`, que trata como falha toda linha sem `# ` (`linux-run.mjs:201`). Como o portão tem loopback próprio, a porta 48731 dos testes de sandbox não colide com um G1 rodando ao mesmo tempo.

**Critério 3 (workflow seguro e leitor do resultado).** `.github/workflows/tests.yml`: gatilhos `push` (branches `main`, `release/**`, `volta/**`), `pull_request` e `workflow_dispatch`; `permissions:` no topo com `contents: read`; nenhum segredo. Job `linux`: `name: linux (node ${{ matrix.node }})`, `runs-on: ubuntu-24.04`, `timeout-minutes: 45`, matriz `node: ['24', '26']`, `fail-fast: false`. Passos: `actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1` com `persist-credentials: false` e `fetch-depth: 0`; `actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7.2.0` com a versão da matriz (os dois SHAs foram lidos em 2026-12-10 por `gh api repos/<action>/git/ref/tags/<tag>`, ambos objetos `commit`); um passo que, se `/proc/sys/kernel/apparmor_restrict_unprivileged_userns` existe, roda `sudo sysctl -w kernel.apparmor_restrict_unprivileged_userns=0`; G2, G3, G5 e G9 com os comandos da tabela de portões; por fim `node tools/gate/isolated-run.mjs`. Job `windows`: `name: windows (node ${{ matrix.node }})`, `runs-on: windows-2025`, `timeout-minutes: 60`, a mesma matriz, `defaults.run.shell: bash` (Git Bash); antes do checkout, `git config --global core.autocrlf true`; depois, a identidade genérica (`user.name gate`, `user.email gate@example.invalid`, `init.defaultBranch main`) e `node --test "plugins/**/*.test.mjs" ".claude/hooks/*.test.mjs" "tools/**/*.test.mjs"`. G4 e G6 ficam locais, porque pedem o CLI `claude`.

`tools/gate/ci-status.mjs [<commit>]` (padrão `HEAD`) resolve o commit com `git rev-parse --verify <commit>^{commit}`, roda `gh run list --commit <sha> --workflow tests.yml --json databaseId,status,conclusion,url --limit 20`, toma a execução de maior `databaseId` e roda `gh run view <id> --json jobs`. Exige os quatro jobs `linux (node 24)`, `linux (node 26)`, `windows (node 24)` e `windows (node 26)`; imprime uma linha por job (nome, conclusão) e o URL da execução. Saída: 0 só se os quatro estão em `success` (REQ-026); 1 se algum falhou, foi cancelado ou falta, ou se não há execução para o SHA; 3 se a execução ainda não terminou; 2 se o `gh` ou o `git` falham. Só lê: nenhum comando que mude o GitHub. `run({ sha, gh, git, log })` recebe o `gh` como argv (padrão `[process.env.GATE_GH || 'gh']`), como o `docker` em `linux-run.mjs:159-161`, para o teste injetar `[process.execPath, <gh falso>.mjs]` e rodar também no job Windows. `tools/gate/ci-status.test.mjs` cobre os quatro sucessos, um job em `failure`, um job faltando, execução em andamento, nenhuma execução, `gh` ausente e commit que não existe.

**Critério 4 (CI verde depois do push do dono).** Humano. Nada nesta entrega faz push. O dono envia a branch da release, espera a CI e confere com `node tools/gate/ci-status.mjs <sha>`; o tempo de cada job vai para o log do roadmap como primeira medida (SRC-05, E-B). Registrado em H1.

**Critério 5 (regras sem o portão em Docker).** Item por item dos arquivos que o critério confere:

- `CLAUDE.md:22`: o título "No CI — verify directly" passa a dizer que há uma CI (`.github/workflows/tests.yml`) que roda depois do push do dono, e que os comandos abaixo continuam a verificação local.
- `CLAUDE.md:28`: o G8 passa a ser o job Windows da CI, lido por `node tools/gate/ci-status.mjs <sha>`; a suíte no Windows local vira opcional, e só ela continua presa à regra da porta 48731 contra a suíte no WSL; o G7 isolado tem loopback próprio e pode rodar junto com o G1.
- `CLAUDE.md:37-38`: o passo 2 passa a ser G2 a G7 locais (G7 = `node tools/gate/isolated-run.mjs`), varredura de privacidade, push do dono só das branches de release e de volta e `ci-status` verde nos dois SHAs; o passo 3 passa a ser `merge --ff-only`, tag e push atômico de `main` e da tag.
- `CLAUDE.md:52`: `tools/gate/isolated-run.mjs` é o G7 (nativo, sem Docker) e `tools/gate/ci-status.mjs` lê o G8; o `tools/gate/Dockerfile` fica citado só como reserva até a primeira publicação verde com o rito novo, sem o nome do script antigo.
- `.claude/rules/release.md:15-19` (Gates): G7 é `tools/gate/isolated-run.mjs`, nativo, rodado pelos agentes; G8 é a CI, conferida por `ci-status` no SHA da candidata e no da volta; a suíte local no Windows é opcional, para cards que mexem em PATH, Git Bash ou `.cmd`.
- `.claude/rules/release.md:20-21` (Privacy scan e Order): a varredura vai para antes do primeiro push; a ordem passa a ser varredura, push do dono de `release/...` e `volta/...`, `ci-status` verde, `git fetch` e conferência de `origin/main`, `merge --ff-only`, tag anotada e `git push --atomic origin main refs/tags/<tag>`.
- `.claude/rules/measure.md:16`: não muda. Ele não cita `linux-run`, G7 nem G8; a regra da porta continua certa para os testes de sandbox, e o que muda (quem pode rodar junto) fica em `CLAUDE.md:28`.
- `docs/plans/pos-2-10-4-pre-merge-gates.json:7`: o `cmd` do G7 passa a `node tools/gate/isolated-run.mjs`. Nenhum teste lê esse arquivo (`plugins/productivity-tools/scripts/pre-merge.test.mjs:18-19` usa os de `pos-2-8-0`).

`CLAUDE.md` continua em inglês e abaixo de 200 linhas e de 24 KB (hoje 68 linhas).

**Critério 6 (retirada do Docker).** Humano e fora desta entrega (E-D, DEC-017): depois de uma publicação verde com o rito novo, outra entrega apaga `tools/gate/Dockerfile`, `tools/gate/linux-run.mjs` e `tools/gate/linux-run.test.mjs`, movendo para `isolated-run.mjs` o que ele importa. Registrado em H2.

## Deixado para o plano

- A divisão em tarefas (sugestão: E-A, depois E-B, depois E-C, na ordem de SRC-05).
- O texto exato das linhas novas de `CLAUDE.md` e de `.claude/rules/release.md`, dentro do que o Desenho fixa.
- O endereço externo usado pela sonda de rede (um IP literal, para não depender de DNS).
- A forma do `unshare` falso do teste (c) e do `gh` falso do `ci-status.test.mjs`.

```json data
{
  "schema": "spec/1",
  "id": "E167",
  "title": "Portões de teste sem Docker nem máquina Windows",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dado o portão isolado, quando os testes dele rodam, então provam que não há rede, o repositório é só leitura, gh e claude não rodam, o HOME é temporário, um arquivo sem permissão não é lido e o portão sai com 2 quando o isolamento falha. {verify: test; evidence: node --test tools/gate/isolated-run.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dada a branch da release, quando o portão isolado roda a suíte inteira, então sai com 0 e imprime os totais e os testes pulados. {verify: test; evidence: node tools/gate/isolated-run.mjs}"
    },
    {
      "id": "AC3",
      "text": "Dado o workflow de CI, quando é conferido, então só lê o repositório, não usa segredos nem pull_request_target, e o comando que lê o resultado tem teste verde. {verify: test; evidence: grep -q \"contents: read\" .github/workflows/tests.yml && ! grep -qE \"pull_request_target|secrets[.]\" .github/workflows/tests.yml && node --test tools/gate/ci-status.test.mjs}"
    },
    {
      "id": "AC4",
      "text": "Dado um push da branch da release feito pelo dono, quando a CI termina, então os jobs de Linux e Windows com Node 24 e 26 passam. {verify: human; evidence: o dono faz o push e confere com node tools/gate/ci-status.mjs no SHA enviado}"
    },
    {
      "id": "AC5",
      "text": "Dadas as decisões D1 a D3 aprovadas, quando as regras e o arquivo de portões são atualizados, então nenhum cita mais o portão em Docker. {verify: test; evidence: ! grep -q \"linux-run\" CLAUDE.md .claude/rules/release.md .claude/rules/measure.md docs/plans/pos-2-10-4-pre-merge-gates.json}"
    },
    {
      "id": "AC6",
      "text": "Dada uma publicação verde com o rito novo, quando o Docker é retirado, então o Dockerfile e o linux-run saem do repositório. {verify: human; evidence: o dono confirma a publicação e confere git ls-files tools/gate}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Como garantir que o portão nunca rode a suíte sem isolamento?",
      "decision": "Depois do setpriv e do env -i, rodar isolated-run.mjs --assert-isolated (CapEff zerado, só loopback, conexão externa falha, repositório com EROFS, gh e claude fora, HOME temporário e HOME real vazio, só as seis chaves de ambiente, arquivo chmod 000 ilegível); se falhar, ou se faltar o marcador setup-ok, sair com 2 sem rodar a suíte.",
      "basis": "REQ-022 pede nunca rodar sem isolamento; confiar só no exit do unshare deixaria passar um unshare que não isola ou uma montagem ignorada, e SRC-05 seção 3 mostra que sem derrubar capacidades um arquivo chmod 000 continua legível.",
      "alternative": "Confiar no exit code de unshare, mount e setpriv.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Como esconder o HOME real sem esconder o Node do nvm e o repositório, que moram dentro dele?",
      "decision": "Antes do tmpfs sobre o HOME, fazer bind do prefixo do Node para <run>/node e do repositório principal para <run>/host-repo; depois do tmpfs, recriar o caminho original do repositório e montar <run>/host-repo de volta nele só para leitura.",
      "basis": "SRC-05 seção 6 pede HOME real coberto por tmpfs (P2) e repositório só leitura no caminho de sempre (P7); o clone tem o caminho do repositório como origin e a sonda precisa achá-lo ali.",
      "alternative": "Deixar o HOME real visível e só trocar a variável HOME.",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Como imprimir os testes pulados sem mudar a saída do portão em Docker?",
      "decision": "Um relator novo, tools/gate/skips-reporter.mjs, passado como segundo --test-reporter com destino num arquivo da execução; o failures-reporter.mjs não muda.",
      "basis": "linux-run.mjs:201 trata como falha toda linha sem '# '; acrescentar linhas SKIP ao failures-reporter.mjs mudaria a saída do Docker, que o ownerNote e SRC-05 mandam manter até o E-D.",
      "alternative": "Acrescentar linhas SKIP ao failures-reporter.mjs e filtrar no linux-run.mjs.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "O teste de sonda roda o portão aninhado quando a suíte já está dentro do portão isolado (critério 2 e job Linux da CI)?",
      "decision": "Não: o teste que roda o portão sobre a sonda se pula com motivo quando assertIsolated() passa no próprio processo; os testes de exit 2 continuam rodando.",
      "basis": "O portão de fora já fez a mesma conferência antes da suíte; um namespace aninhado com o conjunto de capacidades zerado não é o caso a provar e pode falhar por limite do kernel, derrubando a suíte sem defeito real.",
      "alternative": "Rodar o portão aninhado sempre.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R5",
      "question": "Que contrato o ci-status.mjs tem para execução em andamento e para vários runs no mesmo SHA?",
      "decision": "Toma o run de tests.yml de maior databaseId para o SHA, exige os quatro jobs nomeados e sai com 0 só se os quatro estão em success; 1 para falha, cancelamento, job faltando ou nenhum run; 3 para run não terminado; 2 quando gh ou git falham.",
      "basis": "REQ-026 pede saída 0 só com todos os jobs verdes; um código próprio para 'ainda rodando' deixa quem espera distinguir espera de falha sem ler texto.",
      "alternative": "Só 0 ou 1, tratando run em andamento como falha.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "contract",
      "contradicts": null
    },
    {
      "id": "R6",
      "question": "Como o job Linux da CI lida com a possível restrição de namespaces sem privilégio do Ubuntu 24.04?",
      "decision": "Um passo que roda sudo sysctl -w kernel.apparmor_restrict_unprivileged_userns=0 só se o arquivo do sysctl existe, antes do portão isolado; se ainda assim o portão sair com 2, o job falha e o problema vira card.",
      "basis": "SRC-05 seção 7.1 passo 2 e o risco do card trazem esse contorno; rodar a suíte sem o portão no job Linux perderia P4 e P5 em silêncio, contra REQ-022.",
      "alternative": "Rodar no job Linux a suíte sem o portão isolado.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R7",
      "question": "Como fixar as actions e o checkout do workflow?",
      "decision": "actions/checkout no commit 3d3c42e5aac5ba805825da76410c181273ba90b1 (v7.0.1) e actions/setup-node no commit 8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce (v7.2.0), lidos por gh api em 2026-12-10; checkout com persist-credentials false e fetch-depth 0.",
      "basis": "SRC-05 seção 4.2 pede actions fixadas por SHA; persist-credentials false não deixa o token no .git/config durante os testes; fetch-depth 0 evita clone de repositório raso no portão e testes que leem o histórico.",
      "alternative": "Tags de versão (v7) e checkout raso padrão.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R8",
      "question": "Como o job Windows reproduz o ambiente do G8 manual?",
      "decision": "Git Bash como shell padrão, git config --global core.autocrlf true antes do checkout e identidade git genérica (gate, gate@example.invalid, init.defaultBranch main) antes da suíte.",
      "basis": "P12 de SRC-05 inclui CRLF por core.autocrlf=true e Git Bash; os testes criam commits em repositórios temporários e na máquina do dono havia identidade configurada.",
      "alternative": "Usar o pwsh padrão do runner e a configuração git da imagem.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R9",
      "question": "O portão isolado ganha a opção --node para usar outra versão do Node?",
      "decision": "Não nesta entrega; usa o Node que o executa (process.execPath).",
      "basis": "DEC-016 decide não instalar o Node 26 no WSL porque a matriz da CI cobre 24 e 26; a opção não teria uso hoje.",
      "alternative": "Acrescentar --node <caminho>.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R10",
      "question": "O que o job Linux da CI roda além do portão isolado?",
      "decision": "G2, G3, G5 e G9 com os comandos da tabela de portões; G4 e G6 ficam locais.",
      "basis": "SRC-05 seção 5 lista G2, G3, G5 e G9 no job Linux; G4 e G6 pedem o CLI claude, que não existe no runner e não deve ser instalado sem necessidade.",
      "alternative": "Instalar o CLI claude no runner para rodar G4 e G6.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R11",
      "question": "O .claude/rules/measure.md muda nesta entrega?",
      "decision": "Não; quem pode rodar junto com quem passa a ser dito em CLAUDE.md:28 e em .claude/rules/release.md.",
      "basis": "measure.md:16 não cita linux-run, G7 nem G8; a regra da porta continua certa para os testes de sandbox, e o critério 5 já passa nele.",
      "alternative": "Acrescentar ao measure.md uma frase sobre o portão isolado.",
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
      "what": "Push da branch da release (e da volta) pelo dono, depois da varredura de privacidade, e conferência com node tools/gate/ci-status.mjs no SHA enviado.",
      "why": "O critério 4 só se verifica com a CI rodando no GitHub, e o push é ato exclusivo do dono (DEC-014; DEC-015 de roadmap-pos-2-10-4).",
      "blocking": false,
      "workaround": "Os critérios 1, 2, 3 e 5 se verificam localmente; o portão isolado, o workflow e o ci-status entram na branch sem o push."
    },
    {
      "id": "H2",
      "kind": "acceptance",
      "what": "Confirmação do dono de uma publicação verde com o rito novo, que libera a retirada do Docker (E-D).",
      "why": "O critério 6 depende de uma publicação, ato do dono, e REQ-028 só deixa o Docker sair depois dela (DEC-017).",
      "blocking": false,
      "workaround": "Esta entrega deixa Dockerfile e linux-run.mjs intactos; a retirada é outra entrega."
    }
  ],
  "externalEffects": [],
  "removedTests": [],
  "edgeCases": [
    {
      "id": "C1",
      "input": "Plataforma que não é Linux (job Windows da CI ou macOS).",
      "expected": "isolated-run.mjs sai com 2 dizendo que só roda em Linux; isolated-run.test.mjs se pula inteiro com o motivo; ci-status.test.mjs roda normalmente."
    },
    {
      "id": "C2",
      "input": "os.tmpdir() aponta para dentro do HOME real.",
      "expected": "O portão sai com 2 antes de criar o namespace, porque o tmpfs sobre o HOME esconderia a pasta da execução."
    },
    {
      "id": "C3",
      "input": "Comando ip ausente ou falha ao subir o loopback dentro do namespace.",
      "expected": "O --inside não grava setup-ok e o portão sai com 2, sem rodar a suíte."
    },
    {
      "id": "C4",
      "input": "O SHA passado ao ci-status.mjs tem dois runs de tests.yml (push da release e workflow_dispatch).",
      "expected": "Vale o run de maior databaseId; os jobs dele decidem a saída."
    },
    {
      "id": "C5",
      "input": "Interrupção com SIGINT durante a suíte.",
      "expected": "A pasta da execução é apagada e o processo sai com 130, como o linux-run.mjs."
    }
  ]
}
```
