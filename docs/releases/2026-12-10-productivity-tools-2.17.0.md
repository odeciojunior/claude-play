# Nota de atualização: productivity-tools 2.17.0

Data: 2026-12-10. Sobre a 2.16.0.

Versão que reúne os entregáveis E159 a E168 do roadmap pós-2.16.0. Quase tudo é no `plan-coordinator`: relatório final gerado pelo código, correções da revisão final entregues ao passo certo, ressalvas que chegam à pessoa e revisão prévia dos passos externos logo no início. O E168 fecha os achados menores da 2.16.0. O E167 muda só os portões de teste do repositório e não vai no plugin.

**Sem lote pago:** veja a seção "Medição".

**Por que 2.17.0:** o dono fixou o número na decisão DEC-009 do [roadmap](../plans/roadmap-pos-2-16-0/decisions.md): este roadmap publica a 2.17.0, com branch de volta na próxima patch livre acima da candidata e o conteúdo da versão publicada anterior.

## Antes e depois de atualizar

- Para atualizar: `claude plugin marketplace update claude-play`, `claude plugin update productivity-tools@claude-play` e `/reload-plugins` (ou reinicie).
- **Rode `/reload-plugins` ou reinicie a sessão antes de qualquer execução.** Mudaram o workflow, o `progress.mjs` e as referências do `plan-coordinator`, os workflows, o preflight e as referências do `roadmap-release`, o rastreador e o agente `plan-author`.
- **Se você tem uma execução do `plan-coordinator` em andamento com passo externo:** a revisão prévia passa a reter o passo na primeira reprovação e a rodar logo no começo para os passos externos de todas as ondas (veja "Compatibilidade").
- **Se uma pasta guarda vários planos:** `init` passa a recusar o estado de outro plano, mesmo com `--restart`. Cada plano precisa de pasta própria.
- **Se um comando de portão do seu `release.config.json`, ou da tabela `roadmap:gates`, traz o nome de um sistema colado a pontuação, como `(Linux)`:** corrija antes de rodar.
- **Uma entrega do `roadmap-release` em andamento, vinda da 2.16.0 ou anterior:** a retomada numa versão nova repete a revisão final já aprovada.

## O que muda

- **E159** ([spec](../plans/pos-2-16-0-E159/spec.md)): comando novo `progress.mjs report <progress.json>`, só de leitura, que imprime os passos com o assunto do commit de cada um, os commits fora dos passos, as entradas manuais abertas inteiras, o texto e os aceites dos briefs e as respostas gravadas. O relatório final do `plan-coordinator` passa a ser a saída dele, repassada inteira.
- **E160** ([spec](../plans/pos-2-16-0-E160/spec.md)): `init` recusa com `state-other-plan` quando o `progress.json` da pasta é de outro plano, com ou sem `--restart`.
- **E161** ([spec](../plans/pos-2-16-0-E161/spec.md)): o `embed.mjs` ganha o atributo `comments="strip"`, e as cópias de `lib/` dentro do `coordinator.js` deixam de levar as linhas de comentário. O comportamento não muda.
- **E162** ([spec](../plans/pos-2-16-0-E162/spec.md)): cada achado bloqueante da revisão final vai ao passo `pass` de maior número que lista o arquivo, e cada passo recebe só os seus. Um achado sem dono ou em arquivo de passo externo para a execução na mesma rodada, sem despachar correção.
- **E163** ([spec](../plans/pos-2-16-0-E163/spec.md)): a ressalva de um passo `DONE_WITH_CONCERNS` fica na nota do passo, aparece no pedido de autorização dos passos que dependem diretamente dele, no `report` e no retorno `done`, que traz também os achados não bloqueantes da última revisão final.
- **E164** ([spec](../plans/pos-2-16-0-E164/spec.md)): a revisão prévia de um passo externo retém o passo na primeira reprovação, e a parada `ask` e a recusa de `answer` dizem quais valores o passo aceita.
- **E165** ([spec](../plans/pos-2-16-0-E165/spec.md)): todo passo externo pendente, de qualquer onda, passa pela revisão prévia antes do próximo lançamento. A autorização continua pedida por passo, só quando ele fica pronto.
- **E166** ([spec](../plans/pos-2-16-0-E166/spec.md)): o `plan-author` passa a saber que uma tarefa externa precisa de um check que leia o efeito depois de feito, e que um efeito futuro ou de terceiro vai em `needsPerson`.
- **E167** ([spec](../plans/pos-2-16-0-E167/spec.md)): **só no repositório, não vai no plugin.** O portão Linux passa a ser um isolamento nativo (`tools/gate/isolated-run.mjs`), sem Docker, e a suíte obrigatória no Windows passa a ser a CI (`.github/workflows/tests.yml`), lida por `tools/gate/ci-status.mjs`.
- **E168** ([spec](../plans/pos-2-16-0-E168/spec.md)): achados menores da 2.16.0, listados com o destino de cada um em [seguimentos](../plans/2026-12-10-seguimentos-2-16-0.md). No `roadmap-release`: a spec é medida mesmo quando a correção do plano não responde; a retomada reconhece itens do log gravados com `<repo>` e `<wt>`; a limpeza de caminhos não apaga mais o texto antes de um caminho `pt-evidence` relativo; a recusa de um `trackerCli` errado não grava o caminho; o preflight pega nome de sistema colado a pontuação; a releitura do log pede o id `H<n>`; pendências sobrepostas ignoram itens bloqueantes; e as mensagens que pedem a decisão do dono e o marcador `<trackerCli>` foram corrigidas. No `plan-coordinator`: a execução para quando o texto de uma resposta não chega ao brief, e a recusa `external-not-voidable` explica como sair. No rastreador: `release` procura as frases proibidas no `--environment` e no `--package-state` inteiros.

## Compatibilidade

- Os formatos `spec/1`, `plan/1`, `run/1` e `progress/1` não mudam, e nenhum `SKILL.md` mudou: os `compatibility` e a versão mínima do Claude Code continuam os mesmos.
- **Agentes.** Só o corpo do `plan-author` mudou, com uma regra a mais. Ela não é uma regra do `plan-tool`: planos já escritos continuam passando no check.
- **Referências dos skills.** Mudaram `delegation-protocol.md` e `state.md` (`plan-coordinator`) e `config.md` e `operator.md` (`roadmap-release`). A sessão passa a mostrar `concerns` e `notes` inteiros e a rodar `progress.mjs report` no fim.

### Execução do plan-coordinator em andamento (`progress.json` da 2.16.0 ou anterior)

O estado é lido sem migração, mas o comportamento muda no próximo lançamento:

- **Revisão prévia retém na primeira reprovação.** Antes eram duas rodadas. Um estado parado entre as duas retém o passo na próxima reprovação; se ela passar, segue para a autorização.
- **Revisão prévia antecipada.** Um passo externo pendente de uma onda posterior, ainda não revisado, é revisado antes do próximo lançamento, salvo se uma dependência dele já está retida. Se for reprovado, ele fica retido e os dependentes esperam, enquanto as ondas anteriores seguem. O revisor é avisado de que arquivos criados por passos anteriores podem ainda não existir.
- **Revisão final.** Um achado sem arquivo, sem passo `pass` que o liste ou de passo externo para a execução na primeira rodada com `ask`, mesmo que outros achados tivessem dono. O campo `findings` vem agrupado em linhas `T<n>:`, `T<n> (external):` e `no owner:`. O evento `final-gate --value defects` passa a aceitar `--steps n,..`; a forma com `--step` continua valendo.
- Notas gravadas antes não têm ressalva: a seção "Ressalvas" do `report` sai como `nenhuma`. O `report` funciona com um estado antigo, e a lista de aceites de brief começa vazia.

### Saídas novas ou alteradas

- A parada `authorize` ganha `concerns` no item, e o retorno `done` ganha `notes` (até 1.200 caracteres). Os dois só aparecem quando há texto.
- Cada entrada `manual` de uma parada `ask` ganha `accepts`. Esse campo não é gravado no estado.
- A nota de um passo com ressalva passa a começar por `CONCERNS: ` (continua com até 400 caracteres).
- A recusa de `answer` com valor errado passa a ter a mensagem `valor inválido para passo <status>: <valor>; aceitos: <lista ou nenhum>`; a de `refuse` lista `refused, not-named`. O código continua `wrong-status`.
- **`state-other-plan` (novo).** `init` recusa o estado de outro plano, com ou sem `--restart`. Com o mesmo plano, `state-exists` e `--restart` funcionam como antes, e a mensagem passa a nomear o plano. Um estado ilegível, de outro schema ou sem `plan.path` ainda é refeito por `--restart`.
- **`answer-not-appended` (novo).** Em `apply --events`, quando o texto de uma resposta não chega ao brief, o comando passa a sair com 1 e resposta assinada `ok: false` (antes saía com 2), e a execução para. O estado já foi gravado. `apply` com um único evento continua saindo com 2.
- `briefs/digests.json` ganha a lista `accepted`, gravada por `brief --accept`.

### roadmap-release e preflight

- **Comando de portão.** `windows`, `macos` ou `linux` fora de aspas passam a ser recusados também colados a pontuação: parêntese de abertura antes, ou `)`, `,`, `.`, `:`, `;`, `!` e `?` depois. Um caminho ou `linux/amd64` continua aceito.
- A saída do `discover` passa a trazer a lista `warnings`, quando há avisos, inclusive o de um merge ignorado por ser anterior à pasta do roadmap.
- A mensagem que pede a decisão do dono, e o guia do operador, passam a pedir uma DEC cujo `--origin` diga que o dono decidiu em pessoa, com a data e as palavras dele (antes: "origin user").
- Pendências sobrepostas não incluem mais itens bloqueantes, que nunca viram pendência.
- **Rastreador.** `release` recusa com `banned-phrase` uma frase proibida em qualquer ponto de `--environment` ou `--package-state`, mesmo que o texto do log a cortasse.

### Tamanho

Caracteres LF (conferidos com `node`, normalizando CRLF), com o limite entre parênteses; os valores da 2.16.0 foram medidos na tag `productivity-tools--v2.16.0`:

- `roadmap-release.js`: 238.190 (255.000); na 2.16.0 eram 242.080. Comentários foram para as notas do mantenedor.
- `release-specplan.js`: 78.984 (120.000); na 2.16.0 eram 78.939.
- `coordinator.js`: 87.461 (95.000); na 2.16.0 eram 90.392.

### Só no repositório

Não vão no plugin: `tools/gate/` (portão isolado e leitor da CI), `.github/workflows/tests.yml`, as regras em `.claude/rules/`, o `CLAUDE.md` da raiz e o teste novo em `tools/measure`. A branch de volta mantém `.github/` e `tools/gate/`; o resto desta lista volta ao que era na 2.16.0.

## Medição

Nenhum lote pago foi rodado sobre a 2.17.0 (decisão DEC-006 do [roadmap](../plans/roadmap-pos-2-16-0/decisions.md)), então esta nota não afirma ganho nem perda de custo ou tempo. A base limpa de medição continua sendo o entregável E141, bloqueado no [roadmap pós-2.15.0](../plans/roadmap-pos-2-15-0/state.md) à espera da autorização de gasto do dono.

## Como voltar (volta 2.17.1)

Prefira corrigir adiante numa `2.17.x`. Em último caso, a volta é a branch `volta/productivity-tools-2.17.1`, com o conteúdo da 2.16.0 fora de `docs/`, numerado 2.17.1 (`.github/` e `tools/gate/` continuam os da 2.17.0, para os portões novos rodarem nela, e um teste do `run-record` leva o ajuste para o git novo da CI); **publicá-la pede autorização explícita do dono**. Depois de publicada, atualize com `claude plugin marketplace update claude-play`, `claude plugin update productivity-tools@claude-play` e `/reload-plugins` (ou reinicie).

Ao voltar, perdem-se as mudanças listadas em "O que muda". Uma entrega do `roadmap-release` em andamento que retoma numa versão nova repete a revisão final.

O que foi criado na 2.17.0 se comporta assim sob a 2.17.1:

- Um `progress.json` continua legível (`progress/1`). Um passo retido pela revisão prévia continua retido, e um passo já revisado cedo não é revisado de novo. Um passo externo ainda não revisado volta a ser revisado só quando fica pronto, com duas rodadas antes de reter.
- `progress.mjs report` não existe: sai como comando desconhecido.
- A lista `accepted` de `briefs/digests.json` é ignorada e some na próxima gravação do arquivo.
- Uma nota que começa por `CONCERNS: ` vira texto comum: não aparece no pedido de autorização nem no retorno `done`.
- `final-gate --value defects --steps` não é entendido: a lista é ignorada, a rodada é contada e nenhum passo é reaberto. Não use essa forma.
- `init --restart` volta a sobrescrever o estado de outro plano.

## Limites conhecidos

- `plan-coordinator`, correções da revisão final: os achados destinados a cada passo ficam só na memória da execução. Se ela parar antes de a onda de um passo reaberto chegar, o passo é relançado depois sem esses achados.
- Os achados não bloqueantes da revisão final também ficam só na memória: se a execução parar entre a aprovação da revisão final e o `done`, eles se perdem.
- A ressalva de um passo se perde quando o revisor do passo não devolve nada, porque a nota vira `reviewer lost`.
- A pergunta de uma revisão prévia antecipada que reprovou só sai na parada `ask`: uma parada `authorize` de outro passo pode vir antes sem mencioná-la.
- Se o revisor prévio de um passo de onda posterior não responde três vezes, a execução é bloqueada antes mesmo da primeira onda; `unblock` repete a revisão.
- `external-not-voidable`: a mensagem não diz qual é o passo retido de que o passo depende, e `answer --value no` nesse passo retido não libera o que espera. Use `done` ou `value` (ou `release`, num passo `skip-manual`).
- A regra `evidence-roadmap-folder` ainda aceita o caminho de um arquivo da pasta do roadmap escrito entre crases ou em `--output=<caminho>`.
- O aviso de merge ignorado sai na saída do `discover`; o workflow não o repassa ao relatório.
- Portão isolado (só no repositório): o `/tmp` do host fica aberto de propósito, e alguns sockets do host sob `/run` continuam alcançáveis de dentro dele. Ele cobre os do Docker, o interop do WSL e `/run/user/<uid>`.
- O E167 ainda tem dois aceites pendentes: a CI precisa passar depois do push do dono, e o Docker só sai do repositório depois de uma publicação verde com o rito novo.
- Os prompts novos ou alterados são cobertos por testes com agentes simulados; esta nota não registra execução deles num runtime real, nem retomada real de um estado antigo.
- Esta nota não traz resultado dos portões G7 e G8 sobre a candidata.
- Dos [limites da nota da 2.16.0](2026-12-10-productivity-tools-2.16.0.md#limites-conhecidos), o que o E168 corrigiu ou recusou está nos [seguimentos](../plans/2026-12-10-seguimentos-2-16-0.md); os demais não foram reavaliados aqui.
