# Spec E160 -- init --restart não sobrescreve o estado de outro plano

## Intenção

Numa pasta com vários planos, `progress.mjs init <outro plano> --restart` hoje apaga o `progress.json` e os briefs do plano anterior (REQ-003; achado 9 da fonte `docs/plans/2026-12-10-plano-melhorias-coordenador.md`, seção E160). Depois desta entrega, `init` recusa com o código novo `state-other-plan` quando o estado existente pertence a outro plano, mesmo com `--restart`, e diz que cada plano precisa de pasta própria; o mesmo plano continua sendo refeito com `--restart`. A mensagem de `state-exists` passa a nomear o plano dono, e a referência do estado lista o código novo.

## Escopo

Dentro:

- `plugins/productivity-tools/skills/plan-coordinator/scripts/progress.mjs`: só o ramo `init`.
- `plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs`: dois testes novos com `E160` no nome.
- `plugins/productivity-tools/skills/plan-coordinator/references/state.md`: o código novo na lista de recusas e uma frase sobre ele.

Fora:

- `lib/progress-state.mjs`, `coordinator.js` e os outros comandos de `progress.mjs` (o E162 os muda em paralelo; esta entrega fica local ao `init`).
- A pasta do roadmap e o arquivo de estratégia; versões de plugin; `embed.mjs`.

O que não fazer:

- Não mover a checagem para `lib/`, não criar helper compartilhado, não mudar `readState` nem `writeState`.
- Não apagar nem renomear testes existentes; o teste `init refuses plan-invalid and state-exists; --restart recreates` (`progress.test.mjs:774`) continua passando sem edição.
- Não reescrever a lista de recusas de `state.md`: só acrescentar o código (DEC-010: E160 e E162 editam ST e PGT só por acréscimo).

## Design

**AC1 (recusa `state-other-plan`; o mesmo plano é refeito).** O ramo `init` de `progress.mjs` começa em `progress.mjs:539`; o caminho do plano relativo à raiz do git já é calculado por `rel(planAbs)` (`progress.mjs:553` e `progress.mjs:559`) e gravado em `state.plan.path` por `initState` (`progress.mjs:581-582`). A checagem atual é uma linha só, `progress.mjs:572`, que recusa `state-exists` sem `--restart` e, com `--restart`, segue e sobrescreve briefs (`progress.mjs:594-596`) e estado (`progress.mjs:597`). Essa linha passa a: se `stateFile` existe, ler o arquivo com `readState` (`progress.mjs:37`) dentro de `try`, e tomar `owner = state.plan?.path` quando for string. Se `owner` existe e difere de `rel(planAbs)`, recusar com `refuse('state-other-plan', ...)` (`progress.mjs:533`) com ou sem `--restart`; a mensagem nomeia o arquivo, o plano dono e o plano pedido e diz que cada plano precisa de pasta própria (texto em pt-BR, como as outras mensagens do ramo). Se não é outro plano e não há `--restart`, recusa `state-exists` como hoje, agora com o plano dono no texto (quando legível). Com `--restart` e o mesmo plano (ou estado ilegível, ver R1), segue o fluxo atual sem mudança. A recusa acontece antes de qualquer escrita, então `progress.json`, `briefs/` e `briefs/digests.json` ficam byte a byte iguais. Testes em `progress.test.mjs`, ao lado de `progress.test.mjs:774`, usando `withSandbox` (`progress.test.mjs:725`), `cli` (`progress.test.mjs:712`) e `readJson` (`progress.test.mjs:722`): `E160: init --restart refuses to replace the state of another plan` (init do plano do sandbox, copia `plan.md` para um segundo nome na mesma pasta, `init <segundo> --restart --json` sai 1 com `code` `state-other-plan`, a mensagem nomeia o caminho do primeiro plano, e os bytes de `progress.json` e de `briefs/T1.md` não mudam; sem `--restart` também sai `state-other-plan`); `E160: init --restart of the same plan still rebuilds the state` (init, `apply approve-map`, `init --restart` sai 0 e `run.status` volta a `map-ready`, como em `progress.test.mjs:786-789`, e `init` sem `--restart` sai `state-exists` com o caminho do plano na mensagem).

**AC2 (`state-other-plan` na lista de recusas).** A lista fica em `references/state.md:79`. Acrescentar `state-other-plan` logo depois de `state-exists`, e uma frase curta (em inglês, como o arquivo) antes de "A refusal changes nothing" (`references/state.md:81`): `init` refuses `state-other-plan` when `progress.json` records another `plan.path`, even with `--restart`; each plan needs its own folder. O comando de verificação do critério (`grep -c 'state-other-plan'`) passa com isso.

## Deixado para o plano

- Divisão em tarefas (sugestão: uma tarefa T1 para `progress.mjs` + testes, outra para `state.md`, ou uma só pelo tamanho P).
- Texto exato das mensagens em pt-BR, desde que nomeiem os dois caminhos e a regra de pasta própria.
- Portões da definição de pronto: G1, G2, G4 e G6 verdes na `release/pos-2.16.0`.

```json data
{
  "schema": "spec/1",
  "id": "E160",
  "title": "init --restart não sobrescreve o estado de outro plano",
  "mode": "unattended",
  "acceptance": [
    {
      "id": "AC1",
      "text": "Dado um progress.json de outro plano, quando init --restart roda, então recusa com state-other-plan; dado o mesmo plano, então refaz o estado. {verify: test; evidence: grep -c 'E160' plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs && node --test --test-name-pattern 'E160' plugins/productivity-tools/skills/plan-coordinator/scripts/progress.test.mjs}"
    },
    {
      "id": "AC2",
      "text": "Dada a referência do estado, quando se procura o código novo, então state-other-plan está na lista de recusas. {verify: test; evidence: grep -c 'state-other-plan' plugins/productivity-tools/skills/plan-coordinator/references/state.md}"
    }
  ],
  "rulings": [
    {
      "id": "R1",
      "question": "O que init --restart faz quando o progress.json existente é ilegível, tem outro schema ou não tem plan.path?",
      "decision": "Segue o fluxo atual e refaz o estado; só um plan.path legível e diferente do plano pedido gera state-other-plan.",
      "basis": "--restart é o caminho documentado para recuperar estado antigo ou quebrado (references/state.md:67 manda rodar init --restart em plano antigo); sem dono legível não há outro plano a proteger.",
      "alternative": "Recusar também quando o dono não pode ser lido, exigindo apagar o arquivo à mão.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R2",
      "question": "Sem --restart, um estado de outro plano recusa com state-exists ou com state-other-plan?",
      "decision": "Com state-other-plan, com ou sem --restart; state-exists fica para o mesmo plano sem --restart.",
      "basis": "A fonte pede state-other-plan 'mesmo com --restart', e state-exists sugere usar --restart, o que levaria a pessoa à recusa seguinte; o código certo já na primeira tentativa evita o vaivém.",
      "alternative": "Manter state-exists sem --restart e só usar state-other-plan com --restart.",
      "costIfWrong": "low",
      "reversible": true,
      "scope": "local",
      "contradicts": null
    },
    {
      "id": "R3",
      "question": "Como comparar o plano dono com o plano pedido?",
      "decision": "Comparar state.plan.path com rel(planAbs), o mesmo caminho relativo à raiz do git, com barras normais, que init grava.",
      "basis": "É o valor que initState recebe em progress.mjs:582, então o mesmo plano dá sempre a mesma string, em Linux e Windows.",
      "alternative": "Comparar plan.digest ou o id do plano.",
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
      "input": "init <outro plano> sem --restart numa pasta cujo progress.json é de outro plano.",
      "expected": "Sai 1 com state-other-plan e nada é escrito."
    },
    {
      "id": "C2",
      "input": "init --restart com progress.json ilegível ou de schema antigo.",
      "expected": "Refaz o estado como hoje (R1)."
    },
    {
      "id": "C3",
      "input": "init --restart de outro plano na mesma pasta com briefs/digests.json presente.",
      "expected": "Recusa antes de qualquer escrita: progress.json, briefs e digests.json ficam iguais byte a byte."
    }
  ]
}
```
