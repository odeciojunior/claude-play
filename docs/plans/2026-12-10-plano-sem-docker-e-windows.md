# Plano: portões de teste sem Docker e sem máquina Windows

Data: 2026-12-10. Branch de referência: `release/pos-2.16.0`. Situação: o dono aprovou D1 a D3 e confirmou as recomendações de D4 a D7 (seção 9) em 2026-12-10. A implementação é o E167 de `roadmap-pos-2-16-0`; até ela, os portões atuais continuam valendo.

Vocabulário:

- **G1**: `node --test "plugins/**/*.test.mjs" ".claude/hooks/*.test.mjs" "tools/**/*.test.mjs"` no WSL.
- **G7**: `node tools/gate/linux-run.mjs`, a mesma suíte num container Docker.
- **G8**: a mesma suíte no Windows (Git Bash), rodada pelo dono antes de publicar.

## 1. Problema e evidência

**Por que o G7 existe.** Ele nasceu no E100 (2026-12-03, commit `55f355d9`), quando a sessão rodava no Windows. Lá o G1 levava de 24 a 29 min, porque a máquina cria cerca de 50 processos/s (DEC-036 de `roadmap-pos-2-8-0`). No container, a mesma suíte levava de 51 a 59 s. DEC-037 e DEC-038 do mesmo roadmap fizeram do container o portão de cada card. O ganho principal era **velocidade no Windows**. O isolamento veio junto.

**O que mudou.** Desde 2026-12-04 o desenvolvimento é no WSL (DEC-006 de `roadmap-pos-2-10-4`). Ali o G1 nativo já é rápido, e o G7 inteiro leva 72,9 s, com 1,1 s de preparo (DEC-058 de `roadmap-pos-2-10-4`). As regras mantiveram o G7, agora como **isolamento** (DEC-024), e o G8 como prova de Windows. Nenhuma decisão posterior reavaliou se o G7 ainda vale o custo; DEC-058 só mediu esse custo.

**O que o G7 pegou que o G1 não pegou.** Não há registro de defeito que só o G7 tenha pego. Em `roadmap-correcoes-p0-p3/log.md`, as falhas do G7 foram:

- as 3 falhas herdadas (REQ-020), que o G1 também mostrava;
- duas linhas longas pegas pelo FF/I3 dentro do G7, que são uma checagem da suíte e não do isolamento.

**Medidas da publicação da 2.16.0 (hoje):**

| Árvore | G1 WSL (Node 24.23.0) | G7 Docker (Node 26) | G8 Windows |
|---|---|---|---|
| candidata (4007 testes) | 4000 passam, 7 pulados | 3999 passam, 8 pulados | 3976 passam, 31 pulados, 367 s |
| volta (3865 testes) | 3858, 7 pulados | 3857, 8 pulados | 3835, 30 pulados, 497 s |

Nenhuma falha em nenhuma execução. A diferença de 1 teste pulado entre G1 e G7 não foi identificada. Os 31 pulados do G8 vêm em sua maioria dos testes `NO_DETACH` de `capture.test.mjs`, que não rodam sem `/proc`.

**Custo operacional observado hoje:**

- O Docker Desktop estava desligado, e a publicação parou até o dono ligá-lo.
- O G8 exigiu uma segunda sessão no Windows, comandada por mensagem, com o resultado lido por arquivo.
- G1, G7 e G8 não podem rodar ao mesmo tempo, por causa da porta 48731 compartilhada pela rede espelhada (`.claude/rules/measure.md`).

**O que está fora do problema.** Nada que é entregue aos usuários dos plugins exige Docker ou Windows. Docker e Windows são só portões internos de publicação.

## 2. O que cada portão protege hoje

Dá para conferir no código: `tools/gate/linux-run.mjs`, `tools/gate/Dockerfile`, `.claude/rules/release.md`.

| # | Proteção | G1 | G7 | G8 |
|---|---|---|---|---|
| P1 | Árvore limpa: foto da worktree (inclui o que não foi commitado, exclui o ignorado), num clone próprio | não | sim | não (checkout do dono) |
| P2 | HOME e TMPDIR novos: nada de `~/.claude`, `~/.gitconfig` nem credenciais do host | não | sim | não |
| P3 | Nenhuma variável de ambiente do host (perfil do shell, `CLAUDE_*`, `GIT_*`, `PT_BASH`, `E11_SANDBOX_SUITE`) | não | sim | não |
| P4 | Sem rede (`--network none`) | não | sim | não |
| P5 | Sem `claude` nem `gh` no PATH | não | sim | não |
| P6 | Outra versão maior do Node (26, contra 24 no WSL) | não | sim | sim (o Node do Windows é v26.13.1, conferido hoje) |
| P7 | Repositório principal montado só para leitura: um teste não consegue sujar o checkout | não | sim | não |
| P8 | Usuário sem privilégio | sim | sim | sim |
| P9 | Identidade git genérica e `init.defaultBranch main` | não (usa a do dono) | sim | não |
| P10 | Outra distribuição (Debian bookworm, outra versão do git) | não | sim | não |
| P11 | Teto de tempo (30 min) e falha quando nenhum teste roda | não | sim | não |
| P12 | Execução em Windows real: `win32`, Git Bash, CRLF (`core.autocrlf=true`), `cmd.exe`/`.cmd`/PATHEXT, `taskkill`, EPERM/EBUSY, limite de 8.186 caracteres do `bash -c` | não | não | sim |
| P13 | A máquina Windows do próprio dono, com a ordem de PATH dele (o `bash.exe` do System32 antes do Git Bash, nvm4w) | não | não | sim |

**O G1 não é redundante com o G8.** Os testes que só rodam em Windows real são estes:

- `capture.test.mjs`, perto das linhas 1246 e 1259 (`cmd.exe`);
- `verify-run.test.mjs`, perto das linhas 794, 809 e 854.

Eles só rodam no G8. Parte dos ramos win32 é testada no Linux, injetando `platform`. O código com ramo de plataforma está espalhado: 87 arquivos de produção casam com `win32|PATHEXT|taskkill|cmd.exe|EPERM|EBUSY|CRLF`, entre eles quase toda a `lib/`, os workflows e os scripts de `productivity-tools`.

## 3. Verificação nesta máquina (comandos que não alteram nada)

| Comando | Resultado |
|---|---|
| `unshare -rn true` | exit 0: namespaces de usuário e de rede sem root funcionam |
| `unshare -n --map-current-user --keep-caps sh -c 'ip link set lo up'` e depois `setpriv --inh-caps=-all --ambient-caps=-all --bounding-set=-all` | uid 1000, CapEff zerado, loopback de pé, um `listen` em 127.0.0.1 funciona e `https.get` falha com `EAI_AGAIN` (sem rede) |
| Mesmo namespace sem derrubar as capacidades | um arquivo `chmod 000` continua legível. Por isso **é obrigatório derrubar as capacidades** antes de rodar os testes. `unshare -r` (root mapeado) tem o mesmo defeito |
| `unshare -n -m ...`, depois `mount --bind /dev/null <caminho do gh>` | `gh` deixa de rodar (`Permission denied`) dentro do namespace, e só ali |
| `mount --bind -o ro <repo> <repo>` no namespace | `touch` no repositório dá `Read-only file system`; fora do namespace nada mudou |
| `which bwrap firejail podman nsjail` | nenhum instalado; `systemd-run` existe. O plano usa só `unshare`/`setpriv` (util-linux 2.39.3, já instalado) |
| Versões do Node no nvm | 18.20.8, 20.19.5, 22.23.5, 24.4.1, 24.22.1, 24.23.0. **Não há Node 26 no WSL** |
| Interop do WSL | `WSLInterop` registrado; `cmd.exe`, `powershell.exe`, `pwsh.exe`, o Git Bash do Windows e um `node.exe` v26.13.1 respondem a partir do WSL |
| `.github/` | só `PULL_REQUEST_TEMPLATE.md`; não há workflow de CI |

**Conclusão da seção.** P1 a P5, P7, P9 e P11 dá para obter no Linux nativo, sem Docker, com `unshare` + `setpriv` + um clone em pasta temporária. Há um efeito colateral bom: com rede própria, a porta 48731 do teste fica isolada, e o portão isolado deixa de colidir com G1 e G8.

## 4. Opções consideradas

### 4.1 Linux: o que fazer com o G7

| Opção | Custo | Deixa de proteger |
|---|---|---|
| A1. Manter o G7 em Docker | Docker Desktop ligado em cada publicação; dono em pessoa (G7 é `restricted`); uma imagem a manter | nada |
| A2. Retirar o G7 e ficar só com o G1 | zero | P1 a P5, P7, P9, P10, P11 |
| **A3. Runner isolado nativo**: o mesmo `snapshotWorktree` + clone, rodando com `unshare --net --mount --map-current-user` e `setpriv` sem capacidades, `env -i`, HOME/TMPDIR novos, `GIT_CONFIG_GLOBAL` gerado, repositório só para leitura, `gh`/`claude` escondidos, HOME real coberto por tmpfs | um script novo (tamanho M); nenhuma dependência nova; roda sem o dono | P10 (Debian). P6 só se o Node 26 for instalado no nvm; sem isso, P6 fica com a CI (4.2) |
| A4. Podman sem root ou bubblewrap | instalar pacote (exige sudo do dono); outra ferramenta a manter | quase nada, mas troca uma dependência por outra |

### 4.2 Windows: como deixar de depender da máquina e da sessão manual

Os custos e limites da CI vêm de fontes conferidas na web em 2026-12-10:

- `docs.github.com/en/actions/reference/runners/github-hosted-runners`: "Use of the standard GitHub-hosted runners is free and unlimited on public repositories". Os runners Windows e Ubuntu padrão têm 4 vCPU e 16 GB. Rótulos Windows: `windows-latest`, `windows-2025`, `windows-2022`.
- `docs.github.com/en/actions/reference/limits`: 6 h por job e 20 jobs simultâneos no plano Free.
- `github.com/actions/runner-images`, Windows2025-Readme: Git 2.56.1 com Git Bash em `C:\Program Files\Git\bin\bash.exe`; Node padrão 22.23.5, com 24.22.3 em cache.

| Opção | Custo | Deixa de proteger |
|---|---|---|
| B1. Manter o G8 manual | segunda sessão no Windows a cada publicação, coordenação por mensagem, serialização pela porta 48731 | nada |
| **B2. CI no GitHub Actions** (`ubuntu-24.04` e `windows-2025`; Node 24 e 26 por `actions/setup-node`) | grátis em repositório público. Exige **push** da branch da candidata e da volta antes de publicar, que é ato do dono. O tempo no Windows de 4 vCPU não foi medido (suposição: na ordem dos 6 a 8 min do G8 de hoje, talvez mais por causa do teto de processos da DEC-036) | P13: a máquina do dono não entra. Ordem de PATH, nvm4w e antivírus dele não são exercitados |
| B3. G8 pelo interop do WSL: `cmd.exe`/`bash.exe` do Windows chamados a partir do WSL, num clone em disco do Windows | sem push e sem segunda sessão; um script novo; ainda serializado com o G1 pela porta (rede espelhada) | nada do G8 de hoje. Mas **continua dependendo de uma máquina Windows**, que é exatamente o que o dono quer deixar |
| B4. Windows só quando mudam arquivos com ramo de plataforma | menos execuções | pouco ganho: 87 arquivos de produção têm esses ramos, incluindo `lib/` e os workflows, que mudam em quase todo card. O filtro pularia pouco e acrescentaria uma lista a manter. Só faz sentido para pular mudanças só de `docs/**` |
| B5. Abandonar o suporte a Windows nativo | remove código e testes (ramos win32, `git-bash.mjs`, verify-run e capture no Windows) | P12 e P13 inteiros. Muda o contrato com quem usa Claude Code no Windows: os READMEs citam Windows em `wsl-health-check` e `mcp-sql-server`, e o `productivity-tools` procura o Git Bash de propósito. Nenhum campo declara essa compatibilidade, e não há dado de uso. É uma decisão de produto, e cara de desfazer |

**Como a CI se encaixa na regra de push (DEC-015 de `roadmap-pos-2-10-4`, DEC-006 de `roadmap-pos-2-16-0`).** A CI não precisa de nenhuma autorização nova se o gatilho for o push que o dono já faz. O rito passa a ter dois pushes do dono:

1. Primeiro push, das branches `release/...` (candidata) e `volta/...`, sem `main` e sem tag. A varredura de privacidade passa para antes desse push, porque a candidata fica pública a partir dali.
2. Espera da CI. Um agente pode ler o resultado sem autorização, pois `gh run list --commit <sha>` só lê.
3. Segundo push, de `main` + tag, como hoje. O SHA do `merge --ff-only` é o mesmo que a CI testou.

Workflow seguro para repositório público:

- `permissions: contents: read`;
- nenhum segredo;
- gatilhos `push` (só `release/**`, `volta/**`, `main`), `pull_request` (não `pull_request_target`) e `workflow_dispatch`;
- actions fixadas por SHA;
- `timeout-minutes` por job;
- aprovação manual dos workflows de contribuidores novos (é o padrão do GitHub).

## 5. Recomendação

**A3 + B2, com B3 como reserva opcional, e sem abandonar o Windows (não a B5).**

- **G7 passa a ser o runner isolado nativo**: `node tools/gate/isolated-run.mjs`. Ele deixa de ser `restricted`, roda sem o dono e sem Docker, e pode rodar ao mesmo tempo que o G1. Assim o DEC-024 ("G7 antes de integrar cada card") volta a ser barato de cumprir pelos agentes.
- **G8 passa a ser a CI**:
  - job Linux (Node 24 e 26): roda o mesmo runner isolado e mais G2, G3, G5 e G9;
  - job Windows (Node 24 e 26, Git Bash): roda a suíte inteira.
  - O portão local vira `node tools/gate/ci-status.mjs <sha>`, que lê a conclusão dos jobs daquele SHA pelo `gh` e falha se algum não for `success`.
- **Docker sai** depois de uma publicação feita com o rito novo e verde (entregável E-D). Até lá, `linux-run.mjs` fica como reserva.
- **G8 manual na máquina do dono** vira opcional, para quando mudar algo ligado a PATH ou Git Bash na máquina real. O script de interop (B3) torna esse caso fácil, sem segunda sessão.

**Por quê:**

- O Docker hoje só entrega isolamento, e `unshare`/`setpriv` dão o mesmo isolamento no WSL, já instalados e conferidos acima.
- A CI Windows é grátis em repositório público, dispensa a segunda sessão e dá ao Windows uma máquina limpa, o que o G8 de hoje não dá.
- O push que dispara a CI já é do dono, então a regra de push não muda; muda só o momento.

**O que se perde:**

1. P10, a distribuição Debian. Fica um Ubuntu diferente na CI (o runner tem outra versão de git), o que cobre em parte. Hoje nenhum teste depende disso.
2. P13, a máquina Windows real do dono. A CI usa um Windows padrão. Defeitos de ordem de PATH da máquina do dono, como o `bash.exe` do System32, deixam de ser pegos sem o G8 manual opcional.
3. Publicar sem rede ou com o GitHub fora do ar. Nesse caso, a reserva é o interop (B3) ou o `linux-run.mjs` até o E-D.
4. A candidata fica pública antes da tag, na branch `release/...`. O risco é de privacidade, e é coberto pela varredura feita antes do primeiro push.

## 6. Proteção atual -> onde passa a ser feita

| # | Proteção | Hoje | Depois |
|---|---|---|---|
| P1 | Árvore limpa, clone próprio | G7 Docker | G7 nativo (mesmo `snapshotWorktree`) e checkout novo na CI |
| P2 | HOME/TMPDIR novos | G7 Docker | G7 nativo (pasta temporária; HOME real coberto por tmpfs) e VM nova na CI |
| P3 | Sem variáveis do host | G7 Docker | G7 nativo (`env -i` com lista explícita: HOME, TMPDIR, PATH, LANG, GIT_CONFIG_GLOBAL, GIT_CONFIG_NOSYSTEM) e CI |
| P4 | Sem rede | G7 Docker | G7 nativo (`unshare --net`, só loopback); na CI, o job Linux roda o mesmo runner |
| P5 | Sem `claude`/`gh` | G7 Docker | G7 nativo (bind de `/dev/null` sobre os executáveis da lista negada; PATH montado) e job Linux da CI pelo runner. O runner Windows da CI tem `gh`, e isso é aceito porque é do job Windows |
| P6 | Outra versão maior do Node | G7 (26) e G8 (26) | CI: matriz 24 e 26 em Linux e Windows. Local, opcional: `--node <caminho>` com o Node 26 do nvm, se o dono quiser instalar |
| P7 | Repositório só para leitura | G7 Docker | G7 nativo (bind só para leitura no namespace de montagem) |
| P8 | Usuário sem privilégio | todos | G7 nativo (uid do dono, capacidades zeradas) e CI |
| P9 | Identidade git genérica | G7 Docker | G7 nativo (`GIT_CONFIG_GLOBAL` gerado com `user.name gate`, `init.defaultBranch main`) |
| P10 | Debian | G7 Docker | **perdida**; parcialmente, outra distribuição e outro git na CI |
| P11 | Teto de tempo e "nenhum teste = falha" | G7 Docker | G7 nativo (mesmas regras, mesmo `failures-reporter.mjs`) e `timeout-minutes` na CI |
| P12 | Windows real | G8 manual | job Windows da CI; reserva: G8 por interop (E-E) |
| P13 | Máquina Windows do dono | G8 manual | **opcional**: G8 manual ou por interop, a critério do dono |
| - | Serialização pela porta 48731 | regra "nunca junto" para G1, G7 e G8 | o G7 nativo tem loopback próprio e deixa de colidir; a CI roda em outra máquina. A regra continua só entre G1 e o G8 local opcional |

## 7. Implementação

### 7.1 Passos em ordem

1. **E-A, runner isolado.**
   - Criar `tools/gate/isolated-run.mjs`, que reusa `snapshotWorktree`, `DEFAULT_GLOBS`, `newRunId` e `failures-reporter.mjs` de `linux-run.mjs`. Exportar o que faltar, sem mudar o comportamento do Docker.
   - O clone fica em `os.tmpdir()`, fora do HOME.
   - A execução é por argv, sem shell: `unshare --net --mount --map-current-user --keep-caps`, depois `ip link set lo up`, os binds (repositório só para leitura, `/dev/null` sobre `gh`/`claude`, o diretório do Node num ponto fixo, tmpfs sobre o HOME real) e `setpriv --inh-caps=-all --ambient-caps=-all --bounding-set=-all`. Por fim, `env -i ...` com `timeout --kill-after=10 1800 node --test ...`.
   - Os códigos de saída seguem `linux-run.mjs`: 2 quando o portão não rodou, inclusive quando falta `unshare`. Nunca recair em execução sem isolamento.
   - O script imprime o número de testes pulados.
   - Testes em `tools/gate/isolated-run.test.mjs`.
2. **E-B, CI.**
   - Criar `.github/workflows/tests.yml` com os jobs `linux` e `windows` descritos na seção 5.
   - Criar `tools/gate/ci-status.mjs <sha>` (lê `gh run list --commit <sha> --json name,conclusion`) e o teste dele, com `gh` injetado.
   - No job Linux, se o Ubuntu do runner restringir namespaces sem privilégio pelo AppArmor (suposição a verificar), usar `sudo sysctl -w kernel.apparmor_restrict_unprivileged_userns=0` antes do runner.
3. **E-C, regras e portões** (depende das decisões D1 a D3):
   - `CLAUDE.md` (bloco "No CI": o texto passa a falar da CI e do G7 nativo; o passo 2 de "Publish an update" passa a incluir o push da candidata).
   - `.claude/rules/release.md` (Gates; Order: varredura de privacidade, push das branches, `ci-status`, merge, tag).
   - `.claude/rules/measure.md` (a regra da porta deixa de citar G7).
   - `docs/plans/pos-2-10-4-pre-merge-gates.json` (G7 aponta para `isolated-run.mjs`).
   - A tabela `roadmap:gates` de `docs/plans/2026-12-10-roadmap-pos-2-16-0.md`, por revisão de estratégia do `roadmap-tracker`:
     - G7 `node tools/gate/isolated-run.mjs`, ambiente local, sem "autorizado pelo dono";
     - G8 `node tools/gate/ci-status.mjs <sha>`, ambiente CI, depois do push do dono.
   - As decisões novas entram pela CLI do tracker. `release.config.json` antigos (por exemplo, o de `roadmap-pos-2-15-0`) são histórico e não mudam.
   - Os textos de tabela em `preflight.test.mjs` (linhas ~153 a 170) são dado de teste e não mudam.
4. **Uma publicação com o rito novo**, com G7 nativo e G8 pela CI verdes na candidata e na volta. Opcionalmente, um G8 manual em paralelo para comparar contagens.
5. **E-D, retirada do Docker:**
   - apagar `tools/gate/Dockerfile`, `tools/gate/linux-run.mjs` e `tools/gate/linux-run.test.mjs`, depois de mover para `isolated-run.mjs` o que ele importa;
   - tirar Docker do `CLAUDE.md` (bloco Layout).
6. **E-E (opcional), G8 por interop:** `tools/gate/windows-run.mjs`.
   - Clona a foto num diretório temporário do Windows e roda o `node --test` pelo Git Bash do Windows, via interop.
   - Respeita a regra da porta contra o G1.

### 7.2 Como voltar atrás

- Antes do E-D: reverter o commit do E-C, e G7 e G8 voltam a ser Docker e Windows manual. E-A e E-B podem ficar, porque não interferem.
- Depois do E-D: `git revert` do commit do E-D devolve o Dockerfile e o `linux-run.mjs`.
- A CI se desliga apagando `.github/workflows/tests.yml`, ou desativando o workflow em Settings (ato do dono).
- Nenhum passo toca código entregue aos usuários, então não há versão de plugin a desfazer.

## 8. Requisitos e entregáveis

### 8.1 Requisitos

| ID | Requisito |
|---|---|
| REQ-S1 | O portão Linux isolado roda sem Docker e sem o dono, e dá as proteções P1 a P5, P7, P8, P9 e P11 |
| REQ-S2 | O portão isolado nunca roda sem isolamento: se `unshare` ou `setpriv` falham, sai com 2 |
| REQ-S3 | A suíte roda em Windows real a cada publicação sem uma sessão manual no Windows |
| REQ-S4 | Node 24 e 26 são exercitados antes de cada publicação |
| REQ-S5 | A CI não usa segredos, só lê o repositório e não roda com `pull_request_target` |
| REQ-S6 | O resultado da CI para um SHA é conferido por um comando local com saída 0 ou diferente de 0 |
| REQ-S7 | Regras, tabela de portões e arquivo de portões dizem a mesma coisa sobre G7 e G8 |
| REQ-S8 | Docker sai do repositório só depois de uma publicação verde com o rito novo |
| REQ-S9 | Nenhum código entregue aos usuários muda; o suporte a Windows nativo continua |

### 8.2 Entregáveis

**E-A: runner isolado nativo** (M; sem dependências; REQ-S1, REQ-S2)

- `node --test tools/gate/isolated-run.test.mjs` passa.
- `node tools/gate/isolated-run.mjs` sai com 0 nesta branch e imprime totais de testes e de pulados. O número de testes é igual ao do G1 na mesma árvore, e a diferença de pulados aparece listada.
- `node tools/gate/isolated-run.mjs tools/gate/isolated-run.test.mjs` passa com estes testes de sonda, que rodam dentro do namespace:
  - `https.get` falha;
  - escrita no repositório principal dá `EROFS`;
  - `command -v gh` e `command -v claude` falham;
  - `os.homedir()` é a pasta temporária;
  - `process.env` só tem as chaves da lista;
  - um arquivo `chmod 000` não é legível.
- Com `PATH` sem `unshare` (por exemplo, `GATE_UNSHARE=/nao/existe`), sai com 2.
- O G1 e `node tools/gate/isolated-run.mjs` rodando ao mesmo tempo saem com 0, sem `EADDRINUSE`.

**E-B: CI no GitHub Actions** (M; depende de E-A; REQ-S3 a REQ-S6)

- `node --test tools/gate/ci-status.test.mjs` passa.
- `grep -E "pull_request_target|secrets\." .github/workflows/tests.yml` não acha nada, e `grep -E "^permissions:" -A1 .github/workflows/tests.yml` mostra `contents: read`.
- Toda linha `uses:` do workflow termina num SHA de 40 caracteres, conferido por `grep`.
- Depois de um push autorizado pelo dono de uma branch `release/...`, `node tools/gate/ci-status.mjs <sha>` sai com 0, com os 4 jobs (Linux e Windows × Node 24 e 26) em `success`. O tempo de cada job fica registrado no log do roadmap como primeira medida.

**E-C: rito novo nas regras e na tabela de portões** (P; depende de E-A, E-B e das decisões D1 a D3; REQ-S7)

- `grep -n "linux-run" CLAUDE.md .claude/rules/*.md docs/plans/pos-2-10-4-pre-merge-gates.json` não acha nada.
- `grep -n "isolated-run\|ci-status" CLAUDE.md .claude/rules/release.md docs/plans/2026-12-10-roadmap-pos-2-16-0.md` acha as linhas novas.
- `node docs/plans/roadmap-pos-2-16-0/check-roadmap.mjs` dá 0 erros.
- O preflight do `roadmap-release`, rodado na pasta do roadmap, deriva G7 sem `restricted`.
- `node --test "plugins/**/*.test.mjs" ".claude/hooks/*.test.mjs" "tools/**/*.test.mjs"` sai com 0.

**E-D: retirada do Docker** (P; depende de E-C e de uma publicação verde com o rito novo; REQ-S8, REQ-S9)

- `git ls-files tools/gate` não lista `Dockerfile` nem `linux-run*`.
- `git grep -n -i "docker" -- CLAUDE.md .claude/rules` não acha portão.
- G1 e `node tools/gate/isolated-run.mjs` saem com 0.

**E-E (opcional): G8 local por interop** (M; depende de E-A pela foto; REQ-S3, como reserva)

- `node tools/gate/windows-run.mjs` sai com 0 a partir do WSL, sem sessão no Windows, e imprime totais próximos aos do G8 manual de hoje: 31 pulados na candidata, com a diferença explicada.
- Sem interop (`WSL_INTEROP` ausente), sai com 2.

Ordem: E-A, depois E-B, depois E-C, depois uma publicação, depois E-D. E-E pode entrar a qualquer momento depois de E-A.

## 9. Decisões que só o dono pode tomar

| # | Decisão | Substitui | Recomendação |
|---|---|---|---|
| D1 | G7 passa a ser o runner isolado nativo, sem Docker e sem `restricted`, rodado pelos agentes antes de cada card | DEC-024 de `roadmap-pos-2-10-4` (só a parte "G7" do rito; o resto fica); a marca "G7 restrito" de DEC-006 de `roadmap-pos-2-16-0` | Sim |
| D2 | A suíte obrigatória no Windows antes de publicar passa a ser cumprida pelo job Windows da CI; o G8 manual vira opcional | DEC-006 de `roadmap-pos-2-10-4` (a cláusula "suíte no Windows obrigatória"); a marca "G8 restrito" de DEC-006 de `roadmap-pos-2-16-0` | Sim |
| D3 | O rito de publicação ganha um primeiro push do dono (só `release/...` e `volta/...`), com a varredura de privacidade antes dele, e a CI verde no SHA vira condição do merge em `main` | Não substitui DEC-015: o push continua só com o dono. Acrescenta um passo a `.claude/rules/release.md` | Sim. Não delegar o push a agentes agora |
| D4 | Manter o suporte a Windows nativo nos plugins | - (não há decisão escrita; os READMEs citam Windows) | Manter. Abandonar não dispensaria a CI Linux e muda o contrato com usuários sem dado de uso |
| D5 | Instalar o Node 26 no nvm do WSL para usar `--node` localmente | - | Não é necessário: a matriz da CI cobre. Instalar só se o dono quiser a prova antes do push |
| D6 | Retirar o Docker (E-D) depois de uma publicação verde com o rito novo | DEC-037 e DEC-038 de `roadmap-pos-2-8-0` (portão em container; execução híbrida no Windows), ainda marcadas como vigentes embora a execução já seja no WSL | Sim, e marcar DEC-037/DEC-038 como substituídas na mesma ocasião |
| D7 | REQ-017 de `roadmap-pos-2-16-0` ("G2 a G8") continua valendo com o novo sentido de G7 e G8 | - | Manter o texto e registrar no log do roadmap que G7 e G8 mudaram de ambiente |

## 10. Riscos

| Risco | Mitigação |
|---|---|
| O Ubuntu do runner da CI pode restringir namespaces sem privilégio (AppArmor) e o runner isolado sai com 2 (suposição, não verificada) | `sudo sysctl` no job, que o runner permite (suposição). Se não der, o job Linux roda a suíte sem o runner e P4/P5 ficam só no G7 local |
| O isolamento nativo é mais fraco que um container: um teste que leia por caminho absoluto algo fora do HOME ainda enxerga o sistema do host | tmpfs sobre o HOME real e um teste de sonda no E-A. O resto do sistema (`/usr`, `/etc`) é o do host, como já é no G1 |
| A CI Windows de 4 vCPU pode ser lenta (teto de processos, DEC-036) ou ter testes instáveis por tempo, como o teste E131 C3, que depende das datas dos commits e falhou duas vezes no G8 de 2026-12-06 | `timeout-minutes` folgado e medir na primeira execução (E-B). Teste instável vira card, não "rodar de novo até passar" |
| A candidata fica pública antes da tag | varredura de privacidade antes do primeiro push (D3), com a regra já existente de `.claude/rules/release.md` |
| Cadeia de fornecimento das actions | actions fixadas por SHA, `permissions: contents: read`, sem segredos (REQ-S5) |
| GitHub fora do ar no dia de publicar | reserva: G8 por interop (E-E) ou, até o E-D, o `linux-run.mjs` |
| Testes pulados em silêncio: sem `gh`/`claude`/Git Bash, um teste pode pular em vez de rodar | o runner e a CI imprimem a contagem de pulados. Uma alta em relação à publicação anterior (hoje: 7 no G1, 8 no G7, 31 no G8 na candidata) é investigada antes de publicar |
| Defeito que só aparece na máquina do dono (P13) | G8 manual ou E-E opcional quando um card mexer em resolução de Git Bash, PATH ou `.cmd` |
