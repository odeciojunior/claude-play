# Nota de atualização: productivity-tools 2.10.0

Data: 2026-12-03. Sobre a 2.9.0. Entrega as fases C e D do roadmap pós-2.8.0: **E86** a **E96** e **E99** (o **E85** já estava fechado sem mudança no plugin: o `roadmap-release.js` não é dividido neste roadmap). Os formatos de spec e de plano continuam os mesmos, com uma regra nova no check do plano. No roadmap há uma chave opcional nova, e a linha de DEC de uma ruling ganha a marca `[R<n>]` antes da frase de alcance e é reescrita enquanto está pendente, se o texto muda (ver "Compatibilidade").

## Antes e depois de atualizar

- Termine as execuções em andamento antes de atualizar, se puder.
- **Plano com `testFirst: true` e `files.test` vazio passa a ser recusado** (`test-first-no-test`). Liste o teste que falha antes do código ou declare `testFirst: { "exempt": "<verificação|medição|conformidade>: <motivo>" }`. Num plano em andamento no `plan-coordinator`, corrija o `plan.md`, rode `init --restart` e relance.
- **Config gerado (`generated: true`) com `locks` declarados deixa de rodar um entregável por vez:** vale o `maxParallel` (padrão 3). Confira que cada gate que usa um recurso compartilhado o cita em `needsLock`. Sem `locks`, o limite continua 1.
- **Reuso da medida depois do merge:** nenhum gate pode depender de `reviews.md` e `run.json` do card, do histórico do git, de arquivos ignorados pelo git ou de estado fora da árvore (ver "Menos trabalho repetido").
- **A declaração de `--declare-permissions` passa a valer por até 7 dias** sem repetir a opção. Para descartá-la, rode o preflight com `--forget-permissions`.
- Para atualizar: `claude plugin marketplace update claude-play`, `claude plugin update productivity-tools@claude-play` e `/reload-plugins` (ou reinicie).

## O que muda

### Menos trabalho repetido (E86, E87, E99)

- **Nota só para o executor (E86):** uma nota de entrega que começa com `executor:` não faz regenerar a spec e o plano que já estão no branch.
- **Baseline (E86):** o resultado de gate mostrado ao agente traz o caminho do log da captura, e o baseline vigente pode ser gravado no diretório git comum, sem commit, para a leitura seguinte. Uma execução que mede antes da descoberta continua medindo todos os gates.
- **Autorização de tarefa commitada (E87):** a autorização de uma tarefa externa já commitada, presa ao plano do começo da execução, passa para o plano novo quando outra tarefa muda.
- **Verificação, medição e conformidade (E87):** o autor do plano passa a isentar do test-first a tarefa interna que só verifica, só mede ou só acrescenta teste a comportamento existente.
- **Pós-merge (E99):** num merge novo, sem conflito e sem `install` configurado, o workflow reusa a medida do branch quando a árvore do merge só difere dela em `docs/plans/<slug>-<E>/reviews.md` e `run.json`. Um script confere as árvores; em qualquer dúvida os gates são medidos de novo.

### Configuração e relatório (E88, E89)

- **Merge e push no relatório (E88):** a chave opcional `mergePushDecision` (um `DEC-<n>`) no `roadmap.config.json` faz o relatório citar a decisão em vigor no lugar da frase fixa. Só o texto muda: a execução não faz esse merge nem push.
- **Trailer de commit (E88):** a skill passa ao workflow o trailer que a sessão recebeu ou, sem ele, o de `attribution.commit` das settings. As suas instruções sobre essas linhas prevalecem. Só valem linhas no formato `Token: valor` (até 500 caracteres, sem aspas duplas, cifrão, crase, barra invertida ou caractere de controle); fora disso entra o trailer padrão.
- **Mensagens (E88):** o erro de alvo igual ao `integrationBranch` e a parada da medida antecipada inválida dizem que `_integracao` é um checkout do alvo.
- **Correções (E89):** o briefing chama o resultado dos gates no BASE do alvo por esse nome, e as correções de tarefa, final e de gates rodam as verificações pela captura, na worktree do entregável.

### Revisão, paradas e registro (E90, E91)

- **Laço de revisão (E90):** um achado já corrigido que volta depois de uma correção posterior para o estágio como regressão. O `final-fix` não começa diante de um achado de decisão (divergência sobre ruling ou DEC pendente), a não ser que a nota da entrega cite um id `DEC-<n>`.
- **Rulings (E90):** cada ruling da spec vira uma DEC por ato (`add-decision --act`), também nos registros de bloqueio e de pós-merge; um texto novo reescreve a linha enquanto ela está pendente. Uma linha sem marca, anterior à primeira marcada da entrega e com o mesmo texto (como a 2.9.0 gravava), é reconhecida e fica como está. Corrigido na 2.10.2 (E101).
- **Relato (E91):** um `BLOCKED` por nome divergente traz junto as divergências das tarefas; uma tarefa de medição com saída de zero linhas falha; a conferência final acusa o `reviews.md` citado e ausente; um log de revisão não gravado vira ação `docs` para o operador; o resultado do checker do roadmap entra no relatório também quando a parada vem antes do estágio de docs.
- **`notes` com lista** no lugar de um texto é recusado antes de qualquer agente (E91).
- **Agentes (E91):** o autor do plano pede um teste curto da CLI antes de uma medição, e os autores de spec e de plano gravam scripts pela ferramenta de escrita.

### Tarefas externas (E92)

- `authorizeExternal` aceita também `{ "item": "E18:T4", "mark": "<sha>" }`, o mesmo que a string `E18:T4#<sha>`. O `plan-coordinator` recusa item com `#`.
- **Efeito que rodou e falhou:** depois de conferir, registre um commit vazio com o assunto `E<n> T<m> awaiting person (effect unknown): ran and failed`. A execução seguinte pede uma autorização nova, presa ao sha dessa marca, boa para um lançamento. Não a passe de novo, mesmo que a execução morra sem resultado.
- **Efeito que não se aplica:** quando o implementador responde assim, a tarefa fecha com a marca `external effect not applicable`, sem registrar efeito feito.
- Uma linha `BLOCKED` antiga deixa de voltar ao relato depois que o efeito é dado como concluído.

### Tracker, operação e documentação (E93 a E96)

- **Comandos novos do `roadmap.mjs` (E95):** `drop-pending`, `supersede`, `measurement`, `release` e `now`.
- **Paradas do registro (E93):** pendência com texto vazio vira aviso e não derruba o lote; uma opção aceita valor que começa com `--` quando ele não é nome de opção, e a forma `--nome=valor`; `close-from-state` diz em `summarized` se resumiu SHAs; `block-close` tira da nota em andamento o prefixo do próprio bloqueio.
- **Documentação (E94):** referências corrigidas sobre config, formatos, revisão de estratégia e marcas de tarefa externa; o CLI do `test-extract.mjs` lê o arquivo sem `--exit`.
- **Progresso ao vivo (E96):** `progress.mjs show <progress.json> --current` mostra a onda e os passos em curso, só leitura.
- **Preflight (E96):** avisa quando um gate de testes cita uma pasta `tests/` ou `test/` ausente. O texto de `--declare-permissions` (menos `agy`) fica em `pt-declared-permissions.json`, no diretório git comum, e vale sem a opção enquanto tiver até 7 dias, no mesmo repositório, plataforma e pasta de configuração do Claude, sem regra ou pasta faltante nova. Enquanto vale, regras faltantes não param a execução.
- **Limpeza (E96):** `capture.mjs prune --older-than` também apaga os arquivos antigos de `.pt-review/`; o `commit-step.mjs` trata os arquivos do passo como nomes literais.

## Compatibilidade

- A regra `test-first-no-test` é a única recusa nova do check do plano. No `roadmap-release`, um plano recusado por ela para como falha de conteúdo.
- `mergePushDecision` e a forma `{ item, mark }` são opcionais; o item nu e o item com `@<fingerprint>` continuam valendo.
- Um item sem `#<sha>` não autoriza nova rodada de efeito marcado como `ran and failed`.
- As linhas de DEC sem a marca `[R<n>]` continuam válidas e não são reescritas por `add-decision --act`.

## Medição

- Nenhum lote pago foi rodado para esta versão.
- No `roadmap-release.js`, o rótulo de agente novo é o `merge-reuse` (haiku, esforço baixo). Quando o reuso vale, ele toma o lugar dos agentes de gates do pós-merge; quando o script recusa, os gates são medidos como antes e essa chamada fica a mais.

## Como voltar (volta 2.10.1)

Prefira corrigir adiante numa `2.10.x`. Em último caso há a branch `volta/productivity-tools-2.10.1`, com o conteúdo da 2.9.0 numerado 2.10.1; publicá-la pede autorização explícita do dono. Depois de publicada, atualize com os mesmos comandos acima. Ao voltar:

- tire de `authorizeExternal` e de `resumeArgs` os itens com `#<sha>` ou em forma de objeto: a 2.9.0 os recusa;
- uma tarefa externa com a marca `ran and failed` ou `external effect not applicable` é lida como lançamento em aberto e para; confira o efeito antes de gravar outra marca;
- a declaração de permissões gravada deixa de ser lida: passe `--declare-permissions` de novo;
- um config gerado com `locks` volta a rodar um entregável por vez;
- o conteúdo da 2.9.0 grava de novo as rulings já marcadas com `[R<n>]`: rejeite as duplicadas (`reject`);
- os comandos novos do tracker e o `show --current` deixam de existir.

## Limites conhecidos

- **Nada próprio do agy foi portado nem corrigido.** Em especial, no agy um `authorizeExternal` em forma de objeto **quebra o `roadmap-release-agy.py` ao montar a retomada** (E92, DEC-057): lá use só strings. Um item `#<sha>` não tem efeito no agy, e um branch com qualquer das duas marcas novas é lido como lançamento em aberto. A lista completa está na seção "Open gaps" do README do plugin.
- A medida antecipada ainda não consulta o `run-record baseline` antes de medir: o terceiro critério do E99 saiu do escopo (REQ-113, DEC-049 e DEC-051). Corrigido na 2.10.4 (E102).
- Uma tarefa commitada ainda pode ganhar um id em `covers` sem ser acusada; a proibição é só texto do prompt.
- No `roadmap-release`, um plano em andamento com tarefa commitada recusado por `test-first-no-test` só sai com o `plan.md` corrigido à mão.
- O consumo do item `#<sha>` vive na memória da execução; repetir o item à mão depois de um lançamento confia na leitura de progresso. Um item `#<sha>` antigo pode ficar nos `resumeArgs`, sem autorizar nada. Um `BLOCKED` numa rodada nova não oferece no texto a saída `ran and failed`.
- A regra do trailer barra texto livre, mas aceita uma instrução escrita no formato `Token: valor`.
- A correção da revisão da sincronização tardia (`delta-fix`) não usa a captura.
- A regressão é comparada pelo achado (id ou arquivo e descrição): reescrita, pode escapar.
- O texto do registro de bloqueio é cortado em 400 caracteres, o que pode truncar as divergências de nome.
- Uma ruling longa, cortada para caber na célula, é cortada mais cedo com a marca: a linha gravada pela 2.9.0 não é reconhecida e a DEC se repete. Corrigido na 2.10.2 (E101).
- O `run.json` commitado ainda pode levar, em `outPath` dos gates de teste, um caminho local absoluto; confira antes de publicar o repositório. Corrigido na 2.10.2 (E101).
- O prep do baseline não é gravado depois do último merge de uma execução.
- `drop-pending`, `supersede`, `reject` e `ratify` deixam órfã uma continuação sem recuo na lista de pendências; `now` sem `--json` não mostra a lista anterior. O registro do roadmap-release falha com um texto igual a um nome de opção do tracker.
- A varredura por idade de `pt-evidence` segue link simbólico e apagaria fora da pasta se alguém com escrita local plantasse um link dentro do `.git` (DEC-059). Corrigido na 2.10.2 (E101).

## 2.10.2

Patch do productivity-tools sobre a 2.10.0 (E101, DEC-063).

- **`run.json` sem caminho local:** o `approve` do `run-record.mjs` tira `outPath` (além de `log`) dos gates do baseline no `run.json`; o prep local o mantém e `outSha` fica. A atualização não altera um `run.json` já commitado: confira antes de publicar o repositório.
- **`add-decision --act` não repete a DEC:** a linha sem marca de mesmo texto é devolvida em qualquer posição da entrega, e a ruling cortada gravada pela 2.9.0 é reconhecida quando o sufixo a partir de ` [...] ` é o mesmo e o corpo novo, com pelo menos 40 caracteres, é o começo do antigo até uma fronteira de palavra. Limite aceito: duas rulings da mesma entrega e fonte que só divergem depois do corte são tratadas como a mesma.
- **Varredura de `pt-evidence` não segue link:** um link abaixo da raiz não é seguido nem apagado; a própria raiz pode ser um link. O `prune --task-prefix` também deixa intocada uma pasta `review/` ou `.pt-review/` que seja link; o que estiver nela não é apagado.

Outros limites aceitos:

- Uma pasta trocada por um link por outro processo entre a conferência e a remoção ainda é seguida (exige escrita no `.git` ou na worktree; não reproduzido).
- O casamento por corte toma qualquer ` [...] ` como corte: uma ruling com ` [...] ` literal é dada como a de uma linha sem marca da mesma entrega com o mesmo final e que começa pelo corpo novo (40 caracteres ou mais) até uma fronteira de palavra.
- Uma ruling com comprimento entre o corte atual e o da 2.9.0 foi gravada inteira pela 2.9.0, chega agora cortada e a DEC se repete.

### Como voltar da 2.10.2 (volta 2.10.3)

Há a branch `volta/productivity-tools-2.10.3`, com o conteúdo da 2.10.0 numerado 2.10.3; publicá-la pede autorização explícita do dono. Depois de publicada, atualize com os comandos acima. Ao voltar, o `run.json` torna a levar o `outPath` dos gates do baseline, o `add-decision --act` torna a repetir a DEC nos dois casos corrigidos aqui e o `prune` torna a seguir links.

## 2.10.4

Patch do productivity-tools sobre a 2.10.2 (E102, DEC-070).

- **A medida antecipada usa a base já gravada:** quando o `run-record.mjs baseline` imprime o registro do arquivo de prep do diretório git comum, do mesmo alvo e dos mesmos gates, a medida antecipada do `roadmap-release` não mede; o preflight consulta e confere o registro de novo e o usa. Sem registro que sirva, os gates são medidos como antes. Na prática o reaproveitamento serve à retomada de uma execução interrompida: toda execução que chega ao resultado final commita o relatório no alvo depois do último registro, e a seguinte mede de novo.
- **Base vermelha não é reaproveitada:** o `run-record.mjs baseline` recusa registro com qualquer gate de saída diferente de 0, inclusive o de testes com falhas conhecidas, ou não rodado, e a retomada mede de novo, inclusive com `acceptRedBaseline`. Um projeto com base assim passa a medir sempre, mesmo nas execuções sem alvo explícito, que na 2.10.2 reaproveitavam o registro.

Limites aceitos:

- O registro não diz qual commit foi medido: ele pode apontar para um commit de status ou de documentação posterior à medida. Com a base verde, uma regressão trazida por esses commits aparece como falha do card seguinte.
- Se o preflight recusar um registro que a medida antecipada aceitou, a execução para com ação de operador (`preflight:other`, "incomplete preflight"). Se a parada se repetir, apague o arquivo `run-record-prep-*.json` do diretório que `git rev-parse --git-common-dir` imprime, e a execução volta a medir.
- O registro não cobre o ambiente (`install`, `setup`, versões de ferramentas, scripts de fora do repositório): depois de uma mudança dessas, apague o mesmo arquivo antes de retomar.
- No agy não há medida antecipada; o preflight dele chama o mesmo `run-record.mjs` e passa a recusar o registro vermelho (ver "Open gaps" no README do plugin).
- Sem lote pago (DEC-071).

### Como voltar da 2.10.4 (volta 2.10.5)

Há a branch `volta/productivity-tools-2.10.5`, com o conteúdo da 2.10.2 numerado 2.10.5; publicá-la pede autorização explícita do dono. Depois de publicada, atualize com os comandos acima. Ao voltar, a medida antecipada torna a medir sempre e o `run-record.mjs baseline` torna a aceitar registro vermelho.
