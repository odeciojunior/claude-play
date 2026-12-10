# Spec E147 -- As ferramentas dos autores aceitam a forma que os autores escrevem

## Intenção

Três recusas de forma custam rodadas aos autores sem proteger nada: o spec-tool recusa `"blq": null` em `needsPerson`, o plan-tool acusa `task-title-differs` quando o cabeçalho `### Tarefa N:` ou o `title` do bloco tem crases, e `spec-tool.mjs`, `plan-tool.mjs` e `capture.mjs` tratam `--help` como comando desconhecido e saem com 2. A entrega relaxa as duas primeiras recusas e faz `--help`/`-h` imprimir o uso e sair com 0 nas três ferramentas (REQ-006, REQ-007, REQ-008; fonte: seção E147 de `docs/plans/2026-12-07-plano-correcoes-falhas-de-sessao.md`, achados A4 e C6).

## Escopo

Dentro:

- `plugins/productivity-tools/scripts/spec-tool.mjs` e `spec-tool.test.mjs`: `blq: null` aceito como ausente.
- `plugins/productivity-tools/scripts/plan-tool.mjs` e `plan-tool.test.mjs`: crases ignoradas na comparação de títulos de tarefa.
- `plugins/productivity-tools/scripts/capture.mjs` e `capture.test.mjs`, além dos dois arquivos acima: `--help` e `-h` com exit 0.

Fora:

- O texto dos agentes (`agents/spec-author.md`, `agents/plan-author.md`): o enum de `kind` e os limites são do E148.
- `verify-run explain` de subpasta (rejeitado pela fonte, C6) e qualquer mudança no `runWorker` do `capture.mjs`.
- A pasta do roadmap (`docs/plans/roadmap-pos-2-15-2/`): a branch da entrega nunca a edita.

O que não fazer:

- Não tocar `plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js` nem subir teto de tamanho (DEC-006). Nenhum dos três scripts tem teto; os tetos de RR e SP não mudam porque nenhum `.js` de workflow é editado.
- Não adicionar regra nova ao check do plano. Esta entrega só relaxa recusas: um plano que passava continua passando, então nada entra em `NEW_RULES` de `plugins/productivity-tools/skills/plan-coordinator/scripts/progress.mjs:137` (o E157, que roda depois, é quem acrescenta nessa lista).
- Não relaxar `blq` vazio (`""`) nem fora do padrão `BLQ-<n>`: só `null` passa a valer como ausente.

## Design

**AC1 (blq nulo).** A recusa mora em `plugins/productivity-tools/scripts/spec-tool.mjs:105`: a condição `'blq' in item && !(typeof item.blq === 'string' && ...)` dispara `field-type` também para `null`. A mudança troca o teste de presença por `item.blq !== undefined && item.blq !== null` (null equivale a ausente, R1); a linha 106 (`needs-person-blq`) já só age quando `blq` é string e fica como está. Os consumidores já tratam valor falso como ausente, como manda o risco do card: `release-specplan.js:926` faz `blq: h.blq || undefined`, `release-specplan.js:936` testa `h.blq ?`, e o resumo (`spec-tool.mjs:376`) passa pela função `cell` de `spec-tool.mjs:331`, que imprime `null` como célula vazia. O plan-tool chama `checkSpec` no spec citado (`plan-tool.mjs:360`), então um plano cujo spec tem `blq: null` deixa de sair com `spec-invalid` sem mudança no plan-tool. Teste novo em `spec-tool.test.mjs`: `E147: needsPerson with blq null is not an error` (um `needsPerson` com `"blq": null` sai sem erro, com e sem `--roadmap`), e o caso de borda C1 (`"blq": ""` continua `field-type`).

**AC2 (crases no título).** A comparação está em `plugins/productivity-tools/scripts/plan-tool.mjs:376-377`, com `collapse` de `plan-tool.mjs:47` dos dois lados; o cabeçalho vem de `taskHeadings` (`plan-tool.mjs:175`). A mudança remove as crases dos dois lados só para comparar (por exemplo uma função local `titleKey = (s) => collapse(s.replace(/`/g, ''))`), e a mensagem de erro continua mostrando os títulos originais (R2). O teste existente `prose: task-title-differs (whitespace is collapsed)` (`plan-tool.test.mjs:314`) continua valendo sem mudança. Teste novo em `plan-tool.test.mjs`: `E147: backticks in a task heading are not a title difference`, com crase só no cabeçalho e com crase só no bloco; e o caso C2 (títulos que diferem além das crases ainda dão `task-title-differs`).

**AC3 (`--help` com exit 0).** Em `spec-tool.mjs:434-442` e `plan-tool.mjs:782-790`, `main` sai com 2 quando o primeiro argumento não está na lista de comandos; antes desse teste entra `if (cmd === '--help' || cmd === '-h') { out(USAGE); return 0; }`, com o `USAGE` já definido em cada arquivo (`spec-tool.mjs:427-432`, `plan-tool.mjs:780`). Sem argumento algum o exit continua 2. Em `capture.mjs`, `runCapture` (`capture.mjs:1005-1012`) despacha pelo primeiro argumento e cai em `parseArgs` (`capture.mjs:117`), que lança `UsageError` e vira exit 2 via `usageResult` (`capture.mjs:1037`); a mudança põe antes do despacho `if (argv[0] === '--help' || argv[0] === '-h') return { code: 0, line: <uso> }`, em que o uso junta `USAGE`, `WAIT_USAGE`, `LINE_USAGE`, `PAIRS_USAGE` e `PRUNE_USAGE` (`capture.mjs:91-95`) mais os nomes `slice` e `list`. O bloco `isMain` (`capture.mjs:1077-1085`) já escreve `line` no stdout e usa `code` como exit, então não muda. Como só o primeiro argumento conta (R3), `--help` depois de `--` em `run` continua indo para o programa, como pede a fonte ("só antes de --"); o comentário de cabeçalho de `capture.mjs:60` ganha a menção ao `--help`. Testes novos, um por ferramenta, cada um chamado `E147: --help exits 0`: em `spec-tool.test.mjs` e `plan-tool.test.mjs` chamando `main(['--help'], io)` e `main(['-h'], io)` com stdout contendo `uso`/`node`; em `capture.test.mjs` chamando `runCapture(['--help'])` com `code` 0. O critério do card roda ainda os três scripts de verdade com `--help`.

**Lista do card, item por item.** "blq nulo aceito": AC1, `spec-tool.mjs:105`. "Crases ignoradas na comparação de títulos": AC2, `plan-tool.mjs:376`. "Ajuda com exit 0": AC3, três `main`/`runCapture`. Os três nomes de teste da fonte entram com o prefixo `E147`, que é o que os comandos dos critérios filtram.

**Portão.** Os testes novos rodam no portão de testes G1 (`node --test` da suíte); nenhum teste é removido.

## Fica para o plano

- A ordem das três fatias (independentes entre si; cada uma pode ser uma tarefa com seu teste antes).
- O texto exato do uso agregado do `capture.mjs`.
- Conferir na hora os números de linha citados, que são desta árvore (`0c8ef5a9`).

```json data
{
  "schema": "spec/1",
  "id": "E147",
  "title": "As ferramentas dos autores aceitam a forma que os autores escrevem",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dado needsPerson com blq nulo, quando o spec-tool confere, então não há erro. {verify: test; evidence: grep -c 'E147' plugins/productivity-tools/scripts/spec-tool.test.mjs && node --test --test-name-pattern 'E147' plugins/productivity-tools/scripts/spec-tool.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dado um cabeçalho de tarefa com crases, quando o plan-tool compara os títulos, então não acusa diferença. {verify: test; evidence: grep -c 'E147' plugins/productivity-tools/scripts/plan-tool.test.mjs && node --test --test-name-pattern 'E147' plugins/productivity-tools/scripts/plan-tool.test.mjs}"
    },
    {
      "id": "AC3",
      "text": "Dado --help nas três ferramentas, quando rodam, então imprimem o uso e saem com 0. {verify: test; evidence: node plugins/productivity-tools/scripts/plan-tool.mjs --help && node plugins/productivity-tools/scripts/spec-tool.mjs --help && node plugins/productivity-tools/scripts/capture.mjs --help}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "blq nulo é só aceito na conferência ou também removido dos dados que emit, summary e load devolvem?",
      "decision": "Só aceito na conferência: null vale como ausente em spec-tool.mjs:105 e os dados saem como o autor escreveu.",
      "basis": "Os consumidores já tratam valor falso como ausente (release-specplan.js:926 e :936; cell em spec-tool.mjs:331), então normalizar não muda comportamento e mexeria na saída copiada.",
      "alternative": "Apagar a chave blq quando for null antes de emitir os dados.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "O que a comparação de títulos de tarefa ignora além de espaços?",
      "decision": "Só crases, removidas dos dois lados apenas para comparar; a mensagem de erro mostra os títulos originais.",
      "basis": "A fonte (E147, A4) aponta crases como a forma que gera o erro mais frequente do plan-author; outras marcações não têm registro de falha.",
      "alternative": "Remover toda marcação inline de Markdown (negrito, itálico, links).",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Onde --help e -h são reconhecidos?",
      "decision": "Só como primeiro argumento, nas três ferramentas; imprime o uso no stdout e sai com 0.",
      "basis": "Atende ao critério e à fonte (no capture.mjs só antes de --) sem confundir --help com valor de opção, como em --bash ou depois de -- em run.",
      "alternative": "Reconhecer --help em qualquer posição antes de --.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R4",
      "question": "Em que forma o capture.mjs imprime a ajuda?",
      "decision": "Texto simples com os usos de todos os subcomandos, na mesma linha de saída que o isMain já escreve.",
      "basis": "Quem pede --help é uma pessoa ou um autor lendo o uso; o JSON {tool, error} fica reservado a erro de uso com exit 2.",
      "alternative": "Uma linha JSON {tool: 'capture', usage: ...}.",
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
      "input": "needsPerson com \"blq\": \"\" (string vazia) ou \"blq\": \"X-1\".",
      "expected": "Continua erro field-type \"blq\" deve ser BLQ-<n>; só null é tratado como ausente."
    },
    {
      "id": "C2",
      "input": "Título do bloco e cabeçalho que diferem além das crases.",
      "expected": "O plan-tool ainda acusa task-title-differs."
    },
    {
      "id": "C3",
      "input": "node capture.mjs run --nonce n --task t -- node --help",
      "expected": "O --help vai para o programa rodado; a ajuda do capture não é impressa."
    },
    {
      "id": "C4",
      "input": "spec-tool.mjs ou plan-tool.mjs sem argumento algum.",
      "expected": "Continua imprimindo o uso no stderr e saindo com 2."
    }
  ]
}
```
