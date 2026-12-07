# Spec E132 -- Pendências migradas e documentos da 2.15.0 corrigidos

## Intenção

Fechar os resíduos de rastreamento e de documentação da 2.15.0 antes das outras entregas (Tese da estratégia v1.1): a pasta antiga `docs/plans/roadmap-correcoes-p0-p3/` deixa de reter as 10 pendências, a pasta nova `docs/plans/roadmap-pos-2-15-0/` deve recebê-las com o texto corrigido de SRC-01 (T0.3; aplicação fora desta branch, R2 e H1), a decisão 015 da pasta antiga é ratificada como manda a DEC-007, a nota da 2.15.0 ganha uma Errata (T4.1) e o relatório da investigação ganha a correção 40 para 41 e um Adendo (T4.2). Cobre REQ-001 a REQ-009 e REQ-037.

## Escopo

Dentro:
- Peça 1 (T0.3): só pela CLI `plugins/productivity-tools/skills/roadmap-tracker/scripts/roadmap.mjs`: `drop-pending` das 10 pendências da pasta antiga, `now --item` com um item único na pasta antiga, `ratify DEC-015` na pasta antiga com `--what` que cita a delegação ao opus. Os 9 itens da pasta nova são preparados aqui (texto e dono), não gravados (R2).
- Peça 2 (T4.1): seção `## Errata (2026-12-DD)` no fim de `docs/releases/2026-12-06-productivity-tools-2.15.0.md`.
- Peça 3 (T4.2): `script-runner` (40) para (41) e seção `## Adendo (2026-12-DD)` em `docs/reports/2026-12-07-investigacao-custo-2-15-0.md`.

Fora:
- Nenhum código de produto, nenhum teste, nenhum teto, nenhum prompt; `coordinator.js` não é tocado (DEC-007).
- Os blocos `donot`, `panel`, `blockers` e `inflight` da pasta antiga ficam como estão (o `donot` não tem comando de edição: registro histórico, SRC-01 T0.3).
- Na pasta nova, nenhuma gravação nesta branch, nem no bloco `pending` (R2): os `add-pending` esperam a decisão do dono (H1).

O que não fazer:
- Não editar à mão nenhum bloco marcado de `state.md`, `log.md` ou `decisions.md`; saída 1 da CLI é recusa, nunca convite a editar (Definição de pronto do card).
- Não rodar `run-batch.mjs`, `run-baseline.mjs`, `run-trigger.mjs`, `sonda-*.mjs` nem `claude -p` (BLQ-1).
- Não reler transcrições privadas nem copiar caminhos pessoais ou ids de sessão para os documentos.

## Design

**AC1 (pasta antiga zerada e now único).** O bloco `pending` de `docs/plans/roadmap-correcoes-p0-p3/state.md:28-39` tem os 10 itens da tabela "Destino das pendências" de `docs/plans/2026-12-07-plano-melhorias-pos-2-15-0.md:67-78`. Cada um sai com `drop-pending --match <trecho único> --deliverable - --what <destino>` (`roadmap.mjs:1540`): os itens 1, 3, 4, 5, 6, 7 e 10 com `--what` "migrada para roadmap-pos-2-15-0"; os itens 2 e 9 com "encerrada (decisão 2 de roadmap-pos-2-15-0)", porque a nota Atualização de SRC-01 (`2026-12-07-plano-melhorias-pos-2-15-0.md:6`) e a DEC-002 desta pasta os encerram; o item 8 com "encerrada: varredura concluída antes da publicação (DEC-020)". O item 10 é o único que contém "15 a 16", então o critério do texto ausente segue da retirada. Depois, `now --item "2.15.0 publicada (DEC-020); pendências seguem em roadmap-pos-2-15-0"` (`roadmap.mjs:1685`) troca as três linhas de `state.md:3-7` por uma. Na pasta antiga os ids da própria pasta ficam hifenizados (DEC-020 existe lá); ids desta pasta se escrevem sem hífen e com o nome da pasta (forma da DEC-011 aplicada na direção inversa, para não ligar em silêncio a DEC-002 antiga).

**AC2 e AC3 (pendências na pasta nova).** Fora desta branch (R2, H1): os dois critérios ficam não cumpridos até a aplicação no alvo. Quando aplicado, `add-pending --owner <dono|executor> --text <texto>` (`roadmap.mjs:1387-1416`) acrescenta cada item no fim do bloco `docs/plans/roadmap-pos-2-15-0/state.md:30-33`; texto repetido é ignorado, então rodar de novo não duplica. Os 9 textos, cada um com menos de 300 caracteres (`limits.cellChars` de `roadmap.config.json`), mantêm o dono da pendência antiga:
1. (dono) Qualquer mudança de teto de tamanho dos workflows (REQ 057 de roadmap-correcoes-p0-p3); esta versão não sobe teto.
2. (executor) Anotar no próximo relatório de lote a mudança de classifyRole (D12, REQ 030 de roadmap-correcoes-p0-p3); cumpre-se no relatório do lote do E141; sem lote, continua pendente.
3. (executor) Tirar o literal antigo de STAGE_CALL em run-batch.mjs (D10); fecha com a T1.5 (E133).
4. (executor) aggregate.json de run-batch não registra seedDefect nem withClaudeMd; fecha com a T1.4 (E133).
5. (dono) Revisor de tarefa em sonnet (REQ 035 de roadmap-correcoes-p0-p3): adiado até um lote pago com --seed-defect financiado (DEC-008).
6. (executor) Testes instáveis no Windows (G8): EADDRINUSE: causa desconhecida (o teste do make-sandbox já usa a trava); EPERM: gravação do rastreador sem nova tentativa; T3.4 e T3.5 (E139). Texto de `2026-12-07-plano-melhorias-pos-2-15-0.md:75`.
7. (dono) Confirmação limpa do custo da 2.15.0 com --work em /tmp: 3 execuções, cerca de US$ 15 a 17,5 (teto de cerca de US$ 22), com entrada no lote-gate, decisão do dono e token (DEC-004); trava do run-batch contra --work com CLAUDE.md em ancestral no E133. Texto corrigido de `2026-12-07-plano-melhorias-pos-2-15-0.md:78`.
8. (dono) Risco do orçamento por fase do lote: até 91% / 89% da fase (medido com o bloco injetado); mantém 2,00 / 3,00 / 2,00 e revê se o lote novo passar de 85% numa fase (DEC-006).
9. (executor) Seguimento da T2.2 (E135): adotar o mesmo auxiliar da correção nos outros laços de repetição (askRemoved, readSlices, rereadMeasure, recheck do preflight, readSlices do release-specplan) se um caso de resposta prematura aparecer.
O checker desta pasta acusa `unknown-id` para todo `E\d+`, `REQ-\d+` ou `DEC-\d+` não definido aqui (`docs/plans/roadmap-pos-2-15-0/check-roadmap.mjs:23` e `:750-762`), e só abre exceção para E em `log.md` e `decisions.md`. Por isso os textos antigos que citavam entregáveis da pasta antiga ("E8, achado menor", "removido no E9") não levam esses ids; os REQ antigos vão na forma da DEC-011; os únicos ids hifenizados são os definidos aqui (DEC-004, DEC-006, DEC-008, E133, E135, E139, E141). Nenhum texto cita BLQ-1: `block-close` (`roadmap.mjs:1216-1226`) recusa com `blocker-cited` enquanto alguma linha de `state.md` citar o bloqueio e não reescreve pendências, e o item 7 só fecha no E141, depois de BLQ-1; a DEC-004 já diz que o lote depende da autorização do dono. Cobertura das buscas de AC2: `15 a 17,5` (item 7), `classifyRole` e `REQ 030` (item 2), `REQ 057` (item 1), `REQ 035` (item 5), `EADDRINUSE` (item 6), `T2.2` (item 9); AC3: `91%` (item 8).

**AC4 (ratificação da decisão 015 da pasta antiga).** `docs/plans/roadmap-correcoes-p0-p3/decisions.md:20` traz a DEC-015 com origem executor e status pendente, que é o que `ratify` exige (`roadmap.mjs:1457-1496`); o comando troca a última célula para vigente e grava uma linha no `log.md` antigo. Como o `--what` padrão diz "ratificada pelo dono" (`roadmap.mjs:1495-1496`), o plano passa `--what "DEC-015 ratificada por delegação ao opus (decisão 7 de roadmap-pos-2-15-0, regra do dono de 2026-11-29), não pelo dono em pessoa"`, que satisfaz `DEC-015.*opus` e não registra a decisão como sendo do dono. Base: DEC-007 desta pasta. Os dois checkers saem 0 hoje (0 erros; avisos de marcadores apenas) e precisam seguir em 0 depois da peça 1.

**AC5 (Errata).** A frase original "(`lote-gate.mjs` não mudou)" está em `docs/releases/2026-12-06-productivity-tools-2.15.0.md:61` e fica intacta. No fim do arquivo (hoje 111 linhas) entra uma única seção `## Errata (2026-12-DD)`, com a data do dia da execução, dizendo: depois da publicação, o lote de medição da 2.15.0 mudou `BATCHES` em `tools/measure/lote-gate.mjs` (arnês, não distribuído no plugin): a entrada E12 foi criada (commit `bf87957a`) e o teto do lote subiu de US$ 21 para US$ 22 (commit `eedd3741`), como se vê em `tools/measure/lote-gate.mjs:36`; a frase da seção de entregas parciais vale para o código publicado. Os dois commits não estão contidos na tag `productivity-tools--v2.15.0` (conferido com `git merge-base --is-ancestor`), o que dá a fonte da frase "depois da publicação". A seção cita E12 pelo id, o que satisfaz a busca de `E12`, hoje ausente no arquivo.

**AC6 (40 para 41).** Só a célula `script-runner` (40) da tabela de `docs/reports/2026-12-07-investigacao-custo-2-15-0.md:41` muda para (41); nenhum outro número da tabela muda. O valor vem da recontagem [R] do inventário de SRC-01 T4.2 (ver R1).

**AC7 (Adendo).** No fim do relatório (hoje 115 linhas, última seção `## Fontes` na linha 113) entra uma única seção `## Adendo (2026-12-DD)` só com números do inventário de SRC-01 T4.2 (`2026-12-07-plano-melhorias-pos-2-15-0.md:118`): (a) turnos da etapa review-log na retomada 15,3 para 19,0 (+US$ 0,027; execução inteira 21,7 para 25,0, +US$ 0,031); (b) a mecânica da resposta prematura do script-runner, 3 de 541, sem efeito duplo, cerca de US$ 0,053 por ocorrência, marcada como recontagem [R] com o método em uma frase (censo dos subagentes script-runner de todos os lotes medidos; prematura é Bash e a resposta na mesma mensagem; custo pela tabela `tools/measure/prices.json`); (c) o desconto da leitura parcial grande da 2.14.0, líquido de cerca de US$ 0,094 por execução; e uma frase dizendo que a contagem de script-runner da tabela passou de 40 para 41 pela mesma recontagem. Nada de caminhos pessoais, ids de sessão nem dados de outros projetos; o relatório já não tem `/home/` nem `C:\Users` e assim continua.

**REQ-037.** Cada peça de documentação tem a sua conferência determinística nos campos `evidence` dos critérios (AC5 a AC7) e as peças de rastreamento nos de AC1 a AC4.

Sobre os conflitos registrados em `sources.md`: SRC-01 vs SRC-04 (15 a 16 contra 15 a 17,5) fica resolvido pelo próprio REQ-003, que manda migrar com o texto corrigido; SRC-01 vs SRC-10 pela DEC-011; SRC-01 vs SRC-02 (40 ou 41) pela R1.

## Deixado para o plano

- Ordem das tarefas: pasta antiga (drop-pending, now, ratify), Errata, relatório, entrega dos nove textos sem gravar; checkers ao fim de cada tarefa de rastreamento.
- O trecho exato de cada `--match` (único em um só item) e a data `2026-12-DD` do dia em que a tarefa roda.
- Nenhuma tarefa grava na pasta nova (R2); o plano registra os nove textos e donos prontos para aplicar (H1).
- Todos os comandos rodam com `--json` e cada saída 1 é tratada como recusa: corrigir o argumento, nunca o arquivo.

```json data
{
  "schema": "spec/1",
  "id": "E132",
  "title": "Pendências migradas e documentos da 2.15.0 corrigidos",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dado o state.md antigo com 10 pendências, quando a peça 1 termina, então o bloco pending antigo tem 0 itens, o texto 15 a 16 não aparece e o now antigo tem um só item. {verify: test; evidence: test \"$(sed -n '/<!-- roadmap:pending -->/,/<!-- \\/roadmap:pending -->/p' docs/plans/roadmap-correcoes-p0-p3/state.md | grep -c '^- ')\" -eq 0 && ! grep -q '15 a 16' docs/plans/roadmap-correcoes-p0-p3/state.md && test \"$(sed -n '/<!-- roadmap:now -->/,/<!-- \\/roadmap:now -->/p' docs/plans/roadmap-correcoes-p0-p3/state.md | grep -c '^[0-9]')\" -eq 1}"
    },
    {
      "id": "AC2",
      "text": "Dada a migração, quando se lê o bloco de pendências do state.md desta pasta, então ele cita 15 a 17,5, classifyRole, REQ 057, REQ 035 e REQ 030 na forma da DEC-011, o texto novo da causa do G8 (EADDRINUSE) e a pendência de seguimento da T2.2. {verify: test; evidence: sed -n '/<!-- roadmap:pending -->/,/<!-- \\/roadmap:pending -->/p' docs/plans/roadmap-pos-2-15-0/state.md | grep -q '15 a 17,5' && sed -n '/<!-- roadmap:pending -->/,/<!-- \\/roadmap:pending -->/p' docs/plans/roadmap-pos-2-15-0/state.md | grep -q 'classifyRole' && sed -n '/<!-- roadmap:pending -->/,/<!-- \\/roadmap:pending -->/p' docs/plans/roadmap-pos-2-15-0/state.md | grep -q 'REQ 057' && sed -n '/<!-- roadmap:pending -->/,/<!-- \\/roadmap:pending -->/p' docs/plans/roadmap-pos-2-15-0/state.md | grep -q 'REQ 035' && sed -n '/<!-- roadmap:pending -->/,/<!-- \\/roadmap:pending -->/p' docs/plans/roadmap-pos-2-15-0/state.md | grep -q 'REQ 030' && sed -n '/<!-- roadmap:pending -->/,/<!-- \\/roadmap:pending -->/p' docs/plans/roadmap-pos-2-15-0/state.md | grep -q 'EADDRINUSE' && sed -n '/<!-- roadmap:pending -->/,/<!-- \\/roadmap:pending -->/p' docs/plans/roadmap-pos-2-15-0/state.md | grep -q 'T2.2'}"
    },
    {
      "id": "AC3",
      "text": "Dada a migração, quando se lê o bloco de pendências do state.md desta pasta, então ele traz o risco de orçamento por fase com 91%. {verify: test; evidence: sed -n '/<!-- roadmap:pending -->/,/<!-- \\/roadmap:pending -->/p' docs/plans/roadmap-pos-2-15-0/state.md | grep -q '91%'}"
    },
    {
      "id": "AC4",
      "text": "Dada a ratificação, quando se lêem a decisão 015 e o log da pasta antiga, então a decisão está vigente, uma linha do log cita a decisão 015 e a delegação ao opus, e os dois checkers saem 0. {verify: test; evidence: grep -Eq 'DEC-015 .*vigente' docs/plans/roadmap-correcoes-p0-p3/decisions.md && grep -Eq 'DEC-015.*opus' docs/plans/roadmap-correcoes-p0-p3/log.md && node docs/plans/roadmap-correcoes-p0-p3/check-roadmap.mjs && node docs/plans/roadmap-pos-2-15-0/check-roadmap.mjs}"
    },
    {
      "id": "AC5",
      "text": "Dada a nota da 2.15.0 (hoje sem citação da entrada 12 de BATCHES), quando a peça 2 termina, então ela tem exatamente uma seção Errata datada de dezembro de 2026 que cita a entrada 12 de BATCHES pelo id, e a frase original segue no lugar. {verify: test; evidence: test \"$(grep -c '^## Errata (2026-12-' docs/releases/2026-12-06-productivity-tools-2.15.0.md)\" -eq 1 && test \"$(grep -c 'E12' docs/releases/2026-12-06-productivity-tools-2.15.0.md)\" -ge 1 && grep -q 'não mudou' docs/releases/2026-12-06-productivity-tools-2.15.0.md}"
    },
    {
      "id": "AC6",
      "text": "Dado o relatório da investigação, quando a peça 3 termina, então a tabela diz script-runner (41) e não mais (40). {verify: test; evidence: grep -q 'script-runner. (41)' docs/reports/2026-12-07-investigacao-custo-2-15-0.md && ! grep -q 'script-runner. (40)' docs/reports/2026-12-07-investigacao-custo-2-15-0.md}"
    },
    {
      "id": "AC7",
      "text": "Dado o relatório da investigação, quando a peça 3 termina, então há exatamente um Adendo e ele não traz caminho pessoal. {verify: test; evidence: test \"$(grep -c '^## Adendo' docs/reports/2026-12-07-investigacao-custo-2-15-0.md)\" -eq 1 && ! grep -Eq '/home/|C:.Users' docs/reports/2026-12-07-investigacao-custo-2-15-0.md}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "A correção de script-runner (40) para (41) é aplicada só com a recontagem [R] de SRC-01, ou depois de recontar nas transcrições (conflito SRC-01 vs SRC-02 de sources.md)?",
      "decision": "Aplicar o 41 da recontagem [R] do inventário de SRC-01 T4.2, sem reler transcrições, e dizer no Adendo que o número vem dessa recontagem.",
      "basis": "Os dados da recontagem ficam fora do repositório (SRC-02 é análise de transcrições privadas, não verificável pelo repositório); reler transcrições traria risco de privacidade e o REQ-008 já manda a correção. O Adendo deixa a origem do número explícita.",
      "alternative": "Recontar os subagentes script-runner da execução 1 nas transcrições locais antes de editar.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "A peça 1 grava as pendências da pasta nova na própria branch feat/E132, embora a regra da execução diga que branch de entrega não edita a pasta do roadmap?",
      "decision": "Não: a branch não grava nada em docs/plans/roadmap-pos-2-15-0/. Os nove add-pending ficam fora da entrega, o conflito com o card vai ao dono (needsPerson H1) e AC2 e AC3 seguem não cumpridos até a aplicação no alvo.",
      "basis": "A regra fixa da execução proíbe branch de entrega de editar a pasta do roadmap; o card E132 manda add-pending nela. Resolver o conflito é decisão de estratégia do dono, que o executor não toma. Nenhuma etapa existente do workflow aplica os nove itens com o dono certo.",
      "alternative": "Gravar os nove itens na própria branch, só no bloco pending, como o card pede (contraria a regra da execução).",
      "costIfWrong": "medium",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Que dono levam as duas pendências novas (risco de 91% / 89% e seguimento da T2.2) e as migradas?",
      "decision": "As migradas mantêm o dono da pendência antiga; o risco de orçamento por fase vai para (dono) e o seguimento da T2.2 para (executor).",
      "basis": "Rever o orçamento por fase é subir teto ou limite, que a DEC-006 e a DEC-009 deixam com o dono; adotar o auxiliar em outro laço é trabalho de código do executor (SRC-01 T2.2).",
      "alternative": "Todas as pendências novas como (dono).",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    }
  ],
  "needsPerson": [
    {
      "id": "H1",
      "kind": "decision",
      "what": "Decidir o conflito entre o card E132 (add-pending na pasta nova) e a regra da execução (branch de entrega não edita a pasta do roadmap) e aplicar, ou autorizar a aplicar, os nove add-pending em docs/plans/roadmap-pos-2-15-0 na release/pos-2.15.0, com os donos e textos da seção \"Pendências a aplicar na pasta nova\" do plan.md (os mesmos dos itens 1 a 9 do Design da spec, sem as notas de origem).",
      "why": "É decisão de estratégia do dono. Nenhuma etapa existente do workflow aplica esses itens: o registro só grava riscos e entradas humanas, com dono fixo. Sem a aplicação, AC2 e AC3 não são cumpridos, embora o log antigo registre sete pendências como migradas.",
      "blocking": false,
      "workaround": "A branch entrega a pasta antiga e as peças 2 e 3 (AC1 e AC4 a AC7); AC2 e AC3 ficam declarados não cumpridos, com os nove textos e donos prontos para aplicar."
    }
  ],
  "externalEffects": [],
  "edgeCases": [
    {
      "id": "C1",
      "input": "Um --match de drop-pending casa com mais de uma pendência antiga, ou com nenhuma.",
      "expected": "A CLI recusa com saída 1 sem mudar nada; o executor escolhe um trecho mais específico e roda de novo, sem editar o arquivo."
    },
    {
      "id": "C2",
      "input": "Um texto de add-pending cita um id hifenizado que esta pasta não define (por exemplo E8 ou REQ-057 da pasta antiga).",
      "expected": "O texto é reescrito antes de rodar (forma da DEC-011 ou descrição por extenso), para que o checker desta pasta siga com 0 erros."
    },
    {
      "id": "C3",
      "input": "add-pending rodado duas vezes com o mesmo texto.",
      "expected": "A CLI ignora o repetido (sai 0 sem gravar), e o bloco não fica com item duplicado."
    },
    {
      "id": "C4",
      "input": "ratify sem --what.",
      "expected": "Não acontece: o plano sempre passa --what com a delegação ao opus, porque o padrão diria ratificada pelo dono."
    }
  ]
}
```
