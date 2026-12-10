# Spec E152 -- Comando de portão com o ambiente em prosa é recusado

## Intenção

REQ-021: um comando de portão que traz o sistema do ambiente em prosa (por exemplo `node --test "..." no Git Bash do Windows`) é erro do preflight. Hoje `deriveConfig` copia a célula Command inteira e o Node 24 ignora as palavras soltas que não casam com arquivo e sai 0, um falso verde se o portão rodar no sistema errado (fonte: `docs/plans/2026-12-07-plano-correcoes-falhas-de-sessao.md`, seção E152 e achado 2.4; W3). O caso real está commitado em `docs/plans/roadmap-pos-2-15-0/release.config.json:49`.

## Escopo

Dentro:

- `plugins/productivity-tools/skills/roadmap-release/scripts/preflight.mjs`: uma função pura que acha o nome de sistema fora de aspas num comando e um erro novo em `validateReleaseConfig`, que vale para a configuração escrita à mão e para a derivada da tabela de portões.
- `plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs`: testes nomeados `E152: ...` e `E152 quoted: ...`.
- `plugins/productivity-tools/skills/roadmap-planner/references/formats.md`: só o texto da célula Command do modelo da tabela de portões, dizendo que a coluna leva só o comando.

Fora:

- `coordinator.js`, os workflows (`roadmap-release.js`, `release-specplan.js`) e `lib/`: nada muda; nenhum teto de tamanho sobe (DEC-006).
- A pasta do roadmap (`docs/plans/roadmap-pos-2-15-2/`) e as configurações de roadmaps fechados, inclusive `docs/plans/roadmap-pos-2-15-0/release.config.json`, que passa a dar erro se o preflight for rodado nela; não é corrigida aqui.
- A descoberta de merges (`mergeOf`), que é do E154 no mesmo arquivo.

O que não fazer:

- Não editar as seções do bloco `releases` em `formats.md` nem o parágrafo do § 5 sobre portões: o E150 corre em paralelo nessas seções.
- Não reescrever nem limpar o comando: o preflight recusa e explica; quem corrige é a pessoa, na estratégia ou no `release.config.json`.
- Não casar por substring: `node tools/gate/linux-run.mjs` (G7 deste roadmap) tem de continuar aceito.

## Design

**AC1 (prosa é erro ao derivar e ao validar).** Em `preflight.mjs`, ao lado de `classifyGate` (`preflight.mjs:124`), entra uma função pura exportada, por exemplo `proseEnvironment(cmd)`, que percorre o comando com a mesma regra de aspas de `findClose` (`preflight.mjs:157-169`: aspas simples e duplas, barra invertida fora de aspas simples escapa o caractere seguinte), separa as palavras do shell por espaço fora de aspas e devolve a primeira palavra igual, sem diferenciar maiúsculas, a um dos sistemas `windows`, `macos` ou `linux` (os três nomeados pela fonte), ou `null`. `validateReleaseConfig` (`preflight.mjs:23`), no laço dos portões, logo depois da conferência de `cmd` (`preflight.mjs:65`), empurra o erro `gates[i].cmd carries its environment in prose ("<palavra>" outside quotes): put only the command in the Command column (or cmd) and the system in the Environment column; quote the word if it is an argument`. A configuração derivada por `deriveConfig` (`preflight.mjs:141-154`) passa por `validateReleaseConfig` em `loadReleaseConfig` (`preflight.mjs:1033` e `:1037`), então um único ponto cobre os dois caminhos; `deriveConfig` continua sem canal de erro e não muda. O teste `E152: a gate command that carries its Environment in prose is an error` cobre: a linha da tabela `| G8 | \`node --test "a.test.mjs" no Git Bash do Windows\` | Windows, Git Bash | ... |` passada por `parseGatesTable` (`preflight.mjs:79`), `deriveConfig` e `validateReleaseConfig` dá o erro; uma configuração escrita à mão com o mesmo `cmd` dá o erro; `macOS` e `linux` soltos também.

**AC2 (sistema entre aspas é aceito).** A mesma função ignora palavras dentro de aspas, então `node -e "console.log('Windows')"` e `node --test 'Windows tests/a.test.mjs'` passam sem erro. Também não casam palavras que só contêm o nome: `node tools/gate/linux-run.mjs` e `docker run --platform linux/amd64 img` são aceitos. O teste `E152 quoted: a system name inside quotes or inside a path is accepted` confere que `validateReleaseConfig` devolve `[]` para esses comandos e que a tabela de portões real deste roadmap (G1 a G10 de `docs/plans/2026-12-07-roadmap-pos-2-15-2.md:453-466`, copiada como fixture no teste) deriva sem o erro novo.

**AC3 (referência alterada, orçamento verde).** Em `formats.md`, na linha do modelo da tabela de portões (`plugins/productivity-tools/skills/roadmap-planner/references/formats.md:200`), só o texto da célula Command muda para algo como `` `<the exact command only, copied from the project CLAUDE.md or a source; the system goes in Environment>` ``. A mudança fica numa célula, dentro do § 5, longe das seções do bloco `releases` que o E150 edita, e acrescenta poucas dezenas de bytes; `plugins/productivity-tools/scripts/prose-budget.test.mjs` (13 testes, verde hoje) lê esse arquivo por seção (`prose-budget.test.mjs:10`, `:216`) e tem de continuar verde.

Testes existentes: nenhum teste do `preflight.test.mjs` usa nome de sistema solto num `cmd` (conferido por busca); a fixture de tabela em `preflight.test.mjs:95-97` não é afetada.

## Deixado para o plano

- Nome final da função e texto exato da mensagem de erro, mantendo a palavra encontrada e a instrução de mover o sistema para a coluna Environment.
- Escrever os testes primeiro (vermelhos) e só depois a função.
- Rodar os portões G1, G2, G4 e G6 da definição de pronto; o G1 é o portão de testes (não há `release.config.json` neste roadmap).

```json data
{
  "schema": "spec/1",
  "id": "E152",
  "title": "Comando de portão com o ambiente em prosa é recusado",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dado um comando que traz o sistema do ambiente em prosa, quando o preflight deriva ou valida a configuração, então dá erro. {verify: test; evidence: grep -c 'E152' plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs && node --test --test-name-pattern 'E152' plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dado um comando que cita o sistema entre aspas, quando o preflight o confere, então aceita (teste nomeado E152 quoted). {verify: test; evidence: grep -c 'E152 quoted' plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs && node --test --test-name-pattern 'E152 quoted' plugins/productivity-tools/skills/roadmap-release/scripts/preflight.test.mjs}"
    },
    {
      "id": "AC3",
      "text": "Dada a referência de formatos alterada, quando o teste de orçamento de prosa roda, então continua verde. {verify: test; evidence: node --test plugins/productivity-tools/scripts/prose-budget.test.mjs}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "Onde o erro nasce para cobrir a configuração derivada e a escrita à mão?",
      "decision": "Só em validateReleaseConfig, que já roda sobre a configuração derivada em loadReleaseConfig (preflight.mjs:1037); deriveConfig não muda.",
      "basis": "Um único ponto cobre os dois caminhos e deriveConfig não tem canal de erro, só de aviso; o plano pede o erro nos dois caminhos, e o efeito é o mesmo.",
      "alternative": "Conferir também dentro de deriveConfig, usando as palavras da célula Environment da linha.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Que palavras contam como sistema do ambiente e como casá-las?",
      "decision": "Uma palavra do shell inteira, fora de aspas e sem diferenciar maiúsculas, igual a windows, macos ou linux.",
      "basis": "São os três sistemas que a fonte nomeia; casar a palavra inteira evita o falso positivo em caminhos como tools/gate/linux-run.mjs (G7) e em valores como linux/amd64, e a configuração escrita à mão não tem célula Environment para comparar.",
      "alternative": "Casar por substring ou só as palavras da célula Environment da linha.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Um valor de opção solto, como --os linux, é aceito?",
      "decision": "Não: é erro, e a mensagem diz para pôr a palavra entre aspas se ela for argumento.",
      "basis": "Distinguir valor de opção de prosa exigiria conhecer cada ferramenta; aspas são a saída barata que o risco do card já prevê (casar só fora de aspas).",
      "alternative": "Aceitar o nome de sistema logo depois de uma palavra que começa com hífen.",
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
      "input": "Comando node tools/gate/linux-run.mjs.",
      "expected": "Aceito: linux só aparece dentro de um caminho."
    },
    {
      "id": "C2",
      "input": "Comando node -e \"console.log('Windows')\".",
      "expected": "Aceito: o nome está entre aspas."
    },
    {
      "id": "C3",
      "input": "Comando node --test \"a.test.mjs\" no Git Bash do Windows, vindo da tabela de portões ou do release.config.json.",
      "expected": "Erro que cita a palavra Windows e pede só o comando na coluna Command."
    },
    {
      "id": "C4",
      "input": "Comando docker run --platform linux/amd64 img.",
      "expected": "Aceito: a palavra do shell é linux/amd64, não linux."
    }
  ]
}
```
