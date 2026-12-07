# Roteiro: investigação do EADDRINUSE do G8 no Windows (E139, T3.5)

Para a sessão humana H1: abrir o Git Bash no Windows sobre `release/pos-2.15.0` já com o E139, seguir este roteiro e registrar o resultado. Prazo: meio dia. Não mudar o teste do sandbox (REQ-029; `.claude/rules/measure.md`).

## 1. Testes que sobem a suíte do sandbox

Todos chamam `serializeSandboxSuites()` (`tools/test-support/sandbox-port-lock.mjs:90`):

- `plugins/productivity-tools/skills/roadmap-release/scripts/make-sandbox.test.mjs`
- `tools/measure/native-code.test.mjs`
- `tools/measure/run-batch.test.mjs`
- `tools/measure/defects/native-sentinels.test.mjs`
- `tools/measure/make-scenario.test.mjs`

O único uso direto da porta é `plugins/productivity-tools/skills/roadmap-release/scripts/make-sandbox.mjs:42` (`127.0.0.1:48731`), no teste que o sandbox gerado leva consigo.

Para refazer a lista, na raiz do repositório:

```bash
grep -rln --include=*.test.mjs serializeSandboxSuites plugins tools
```

A trava só envolve chamadas a `spawnSync` com os argumentos exatamente `['--test']` (a suíte inteira do sandbox) feitas no processo que chamou `serializeSandboxSuites()`. Uma suíte do sandbox iniciada por outro caminho (outra função, outros argumentos, um processo filho, um terminal) não passa pela trava.

## 2. Hipóteses

1. **WSL e Windows ao mesmo tempo na porta 48731.** A rede espelhada compartilha a porta, e cada lado tem o seu `os.tmpdir()`, então a trava de um não vale para o outro. Conferir: no WSL, `ss -ltnp` sem nada na 48731 e nenhum `node --test` em andamento; o container do G7 também parado de testar.
2. **Porta ainda presa pelo teste anterior** (processo órfão, ou o Windows demorando a liberar a porta). Conferir logo depois de uma falha: `netstat -ano | grep 48731`, anotar o estado e o PID, e identificar o processo com `tasklist //FI "PID eq <pid>"`.
3. **Trava velha em `os.tmpdir()`.** Pasta `claude-play-sandbox-port.lock` (e sobras `claude-play-sandbox-port.lock.stale-*`). A trava é tomada de um dono morto, ou de um dono vivo que a segura há mais de 120 s (`STALE_MS`): numa máquina lenta, isso deixaria duas suítes rodarem juntas. Conferir antes e depois de cada execução:

```bash
node -p "require('os').tmpdir()"
ls -d "$(node -p "require('os').tmpdir()")"/claude-play-sandbox-port.lock*
```

## 3. Procedimento

1. Rodar sozinho: sem G1, sem G7, sem sessão de testes no WSL e sem lote pago (REQ-039, BLQ-1).
2. Antes da primeira execução, anotar o commit (`git rev-parse HEAD`), a versão do Node (`node --version`) e o resultado das conferências da seção 2.
3. Rodar a suíte do G8 uma vez por execução, em série, com a saída num arquivo fora do repositório (trocar `<n>` pelo número da execução):

```bash
node --test "plugins/**/*.test.mjs" ".claude/hooks/*.test.mjs" "tools/**/*.test.mjs" > "$TEMP/g8-<n>.log" 2>&1
grep -n EADDRINUSE "$TEMP/g8-<n>.log"
```

4. Anotar o número N de execuções completas. Cada uma leva de 5 a 7 minutos.
5. Numa falha, guardar o log, anotar o arquivo de teste que falhou e fazer as conferências das hipóteses 2 e 3 antes de rodar de novo. `runSandboxSuite` (`tools/measure/make-scenario.mjs:388`) repete a suíte do sandbox, até 3 tentativas, quando a saída diz EADDRINUSE; uma colisão seguida de sucesso pode não aparecer no log, então uma execução verde não prova que não houve colisão.
6. Parar quando a causa estiver demonstrada ou quando o meio dia acabar.

## 4. Registro do resultado

No alvo `release/pos-2.15.0`, depois do merge, na raiz do repositório. Usar um dos dois comandos. O `--evidence` é obrigatório (a CLI recusa a linha sem ele) e o `--what` tem limite de 300 caracteres, então a causa precisa ser curta (cerca de 80 caracteres).

Causa achada:

```bash
node plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.mjs log docs/plans/roadmap-pos-2-15-0/ --deliverable E139 --what 'EADDRINUSE do G8: testes com serializeSandboxSuites (make-sandbox.test.mjs, native-code.test.mjs, run-batch.test.mjs, native-sentinels.test.mjs, make-scenario.test.mjs); causa achada: <causa>' --evidence docs/plans/pos-2-15-0-E139/investigacao-eaddrinuse.md
```

Não reproduzido:

```bash
node plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.mjs log docs/plans/roadmap-pos-2-15-0/ --deliverable E139 --what 'EADDRINUSE do G8: testes com serializeSandboxSuites (make-sandbox.test.mjs, native-code.test.mjs, run-batch.test.mjs, native-sentinels.test.mjs, make-scenario.test.mjs); não reproduzido em <N> execuções' --evidence docs/plans/pos-2-15-0-E139/investigacao-eaddrinuse.md
```

Depois, atualizar a pendência do G8 em `state.md`, só pela CLI: retirar a atual e escrever a nova. A pendência atual também cita o EPERM (T3.4), tratado pela nova tentativa na gravação do rastreador.

```bash
node plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.mjs drop-pending docs/plans/roadmap-pos-2-15-0/ --match 'EADDRINUSE: causa desconhecida' --deliverable E139 --evidence docs/plans/pos-2-15-0-E139/investigacao-eaddrinuse.md
node plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.mjs add-pending docs/plans/roadmap-pos-2-15-0/ --owner executor --text '<situação do EADDRINUSE do G8 depois da sessão: correção a fazer, ou não reproduzido em <N> execuções>'
```
