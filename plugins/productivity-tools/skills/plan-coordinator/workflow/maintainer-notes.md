# Notas do mantenedor: coordinator.js

Comentários movidos de `coordinator.js`, com o texto original. Cada título indica o bloco, função ou constante que o comentário precedia.

## Cabeçalho (`ARGS` e `RETURN`)

```js
// plan-coordinator workflow script. Self-contained: no imports, no filesystem or Node API.
// Runtime API: agent(prompt, {label, phase, model, schema}), phase(), log(), args, budget, parallel().
//
// ARGS
//   plan (required): absolute path of the plan.md
//   state (required): absolute path of the progress.json written by progress.mjs init
//   runToken (required): fresh token from `progress.mjs token`, new for each call
//   progress (required): absolute path of the skill's scripts/progress.mjs; all state reads and writes go through it
//   authorizeExternal: ["plan:T3@<8 hex>"]: external steps the owner authorizes; the digest is part of the item
//   answers: [{ event|type: answer|unblock|release|hold|refuse, step, value, text }]: events the person answered, applied first (key `event` or `type`)
//   test: the test command of the wave gate ("none" or absent: no baseline and no wave gate run)
//   commitBody: body of every step commit (at most 1000 characters, 3000 once URI-encoded as JSON)
//
// RETURN: { status: 'done', run, wave, map, steps, finalGate, open }
//       | { status: 'stopped', stop: { kind: ask|plan-changed|state-divergence, ... }, resumeArgs }
//       | { status: 'error', error }
// Every transition is written to the progress state before the call returns.
```

## Helpers puros (`waveGatePasses` até `reviewVerdict`)

- `waveGatePasses`:
  `// gate and baseline: { exit, failedNames }. Passes on exit 0; on a failure only when every failed name is already red in a red baseline. A failure without recognizable names never passes.`
- `validateArgs` (`runToken`):
  `// A shorter token makes slice nonces of varying length, and the slice size depends on it.`
- `answerKind`:
  `// An answer names its event with \`event\` (the documented key) or \`type\`.`
- `parseJson`:
  `// The JSON of a signed or script output; tolerates text around the object. null when there is none.`
- `capNames`:
  `// At most NAMES_CAP names; cut counts the rest. The "+N" marker is never part of a name.`
- `baselineEvent`:
  `// The baseline event of a test run: tail of the capture, failed names capped, the excess of names counted.`
- `baselineProblem`:
  `// Why a baseline run cannot be trusted (exit not 0, 0 tests run, 0 passed), or null.`
- `stateDigest`:
  `// What progress.mjs read, apply --events and the local copy compare: the state without its history.`
- `waveGateCmd`:
  `// The command of a wave gate: the suite of the wave (run.waveTest), or the whole command when there is no suite or no test file, on the last wave, on rework (a step of a later wave is already gated) and when the suite is too long to launch.`
- `uriArg` / `signedArg` / `eventsPayload`:
  `// A JSON argument of a script: URI-encoded, with no single quote; signed, with the digest of the rest.`
  `// The --events argument of progress.mjs apply: { expect, events, digest }.`
- `briefPath`:
  `// The briefs sit in the folder of the plan; the state keeps the plan path relative to the git root.`
- `commitGrep`:
  `// git log --grep reads a basic regular expression: the characters that mean something in it are escaped.`
- `reviewVerdict`:
  `// pass, defects with the text for the fix round, or lost when the reviewer returned nothing.`

## Execução, estado assinado e commits (`flush`, `sweepCommitted`, `commitBatch`, `commitSteps`, `finalPrompt`)

- `BASH_ONLY` / `runPrompt`:
  `// Script-runner prompt: one command, exit and stdout literal.`
- `resumeArgs`:
  `// What only the person gives (authorizations, answers) and the run token never come back.`
- `readSigned` (`jobs`):
  `// The nonces are taken here, in order of k: the jobs may start in any order.`
- `checkWrite` / `flushChunk` / `finish`:
  `// Checks the signed apply of \`events\` (head of the queue; they take DISK to \`after\`). { result }: the caller returns it (null: written). { unwritten }: a reread found the state of before.`
  `// One signed apply of consecutive events; a chunk is resent only if the state still has its starting digest.`
  `// Writes what is queued, then returns the result, unless the write itself fails.`
- `pkgCmd` / `checkOutput`:
  `// Review evidence lives in <root>/.pt-review/, inside the worktree and ignored by its own .gitignore.`
  `// A signed capture line goes whole (cut, it proves nothing); the free output keeps its tail.`
- `finalPrompt`:
  `// The uncommitted work: the whole tree without commits, else only the files of the passed noCommit steps.`
- `recordReports`:
  `// Every return becomes a report event; a step with no return in 3 attempts is held for the person.`
- `partsOf`:
  `// Consecutive parts that fit; a step that fits none goes alone (runCmd refuses a command above the cap).`
- `sweepCommitted`:
  `// Once per run, before any launch: a committed step whose files changed after a fix goes back to the list.`
  `// Without a clean answer the whole part goes back: the commit pass finds a committed step by its subject.`
- `batchCmd` / `batchFits` / `commitBatch`:
  `// One commit-step.mjs call: commits the steps, then applies one commit event per step.`
  `// The command, and the estimated line: 1200 bytes of frame and apply object, then 100 and the prefix per commit.`
  `// Sends a batch, queues the commits its line confirms in order and checks the state it wrote; only then a failed or unconfirmed step ends the run. Returns what the run must return, or null.`
  `// The script is the only point of the commits: each one is checked before its sha reaches the state.`
- `commitSteps`:
  `// Queued verdicts are written before any commit: a run that dies in a batch never leaves a committed step review-owed.`
- Loop principal:
  `// Every other action means the wave is settled: its passed steps are committed first.`

## Decisão 206: revisor opus em passo com portão (`nextAction`, `lib/progress-state.mjs`)

- `nextAction` (ramo `review-owed`):
  `// DEC-206: passo com portão tem revisor opus, qualquer que seja o reviewTier do roteamento.`
  Com o roteamento de revisão ligado, o `reviewTier` de um passo só vale quando o passo não tem portão (`gate`) nem efeito externo (`external`): um passo com portão ou externo é sempre revisado por opus, e o `reviewTier` da ação é `opus` se algum passo devido o for. Sem roteamento, o `reviewTier` é sempre `opus`. Este texto vive aqui, e não em `coordinator.js`, por causa do teto de tamanho do arquivo.
