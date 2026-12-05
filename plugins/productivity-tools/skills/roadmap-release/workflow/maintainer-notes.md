# Notas do mantenedor: roadmap-release.js

Comentários movidos de `roadmap-release.js`, com o texto original. Cada título é o nome da função ou constante que o comentário precedia.

## ARGS e RETURN

```js
//
// ARGS (all optional except config)
//   config: release config validated by preflight.mjs (gates, install, setup, locks, projectContext, conflictRules...)
//   runToken: new on each preflight; in the first agent call (the early measure when it runs, then the discovery read), so a resume
//     with resumeFromRunId reruns everything live; never returned in resumeArgs/resumeWith. Without it no authorized external task is launched
//   deliverables: string[] | "next" | "ready" | "all" (default "next")   phase, priority, track: filters on card attributes
//   targetBranch: where deliverables merge (default: config.releaseBranch, else the roadmap releaseBranch, else "integracao/<slug>"); with it or config.releaseBranch, plus repo, a run measures the gates before the discovery
//   baseBranch: where the target is created from when missing (default: the roadmap integrationBranch)
//   allowIntegrationBranch (false): allows targetBranch == integrationBranch
//   mode: "run" | "plan-only" | "dry-run"   autoDeps (false)   force (false)
//   maxParallel (3, 1 while config.generated unless parallelOk)   maxFixRounds (2)   keepBranches (false)   maxDeliverables (12)
//   parallelOk (false): with a generated config, true lets maxParallel apply; only from args, never from the config; never returned in resumeArgs/resumeWith
//   minBudgetPerDeliverable (700000; 150000 in plan-only): only with a token goal; checked before the preflight
//   overrideDonot: ["E19"] releases a deliverable vetoed by the roadmap "do not" block
//   acceptRisks: ["E18"] accepts a critical risk on a direct merge into the integrationBranch
//   acceptRedBaseline (false): lets the run go on with a red baseline
//   acceptIntegrityAlerts: { "E18": "<full merge SHA>" } on resume: accepts the hard test-integrity alerts of exactly that merge (they become a concern); only read from args
//   wtRoot (required): where worktrees are created; the skill passes <dirname(repo)>/<basename(repo)>-wt   roadmap, repo, today: detected when absent
//   authorizeExternal: ["gate:G3", "E18:T4", "E18:T4@<fp>", "E18:AC1", "E18:AC1@<fp>", "checkout:<target>", { item, mark }]: external effects the owner authorizes (only a person sets it).
//     A bare E18:T4 or E18:AC1 binds to the plan fingerprint on first use; a redone plan invalidates the binding
//   notes: { E19: "owner instruction or answer" } (also used to resume)
//   approveRulings: { "E8": ["R2:<key>"] }: releases a costly irreversible spec ruling (the key is shown in the approve-ruling operator action and
//     ties the approval to the decision text). Only a person sets it; never returned in resumeArgs or resumeWith
//   trailer, branchPrefix ("feat/")
//
// RETURN: { status: done|partial|needs-operator|error, operatorActions[], resumeArgs, selection,
//           results[], ownerReview { acceptedRisks[], decisionsPending[], criteriaOpen[] }, truth, lastGood, reportPath (null when no report file was written) }
// The workflow never asks during the run: it stops the run (preflight) or the deliverable (blocking human
// input, decision against a DEC, defect without a fix) and returns operatorActions with resumeArgs.
```

## `gateFromCapture`

```js
// One gate result from the JSON line of capture.mjs the agent copied (null when it does not check against expect = { nonce, cmdDigest }): the exit always
// comes from it; total, skipped and names come from its extract, except for a format the extractor does not know or a gate that ignores failures
// (the agent's, marked fallback). A cut list of names carries failedNamesCut.
```

## `annotateAuthorizedHuman`

```js
// A human item is never removed: one that asks for approval of something this run was authorized for and ran may also carry a real need, so it stays
// with a mark that the command already ran. Naming the command alone does not mark it (a real input may still be open).
```

## `recordCommands`

```js
// statusEvidence (optional) replaces the evidence of set-status only: the CLI appends it to the panel Evidence cell and refuses a cell over the limit,
// so a long list belongs to the log row. Ordered command list of one record: inflight-add, block-close, set-status + log (or block-open), add-decision,
// add-pending, inflight-remove. Every variable text goes through fitCell with the room the CLI leaves; `cuts` lists the texts that were cut.
```

## `RUN_TOKEN`

```js
// runToken comes fresh from each preflight. On a resume the runtime returns cached results for the unchanged prefix of agent() calls: the token, in the
// first agent call (the early measure when it runs, then the discovery read), makes every call differ on every invocation. It never goes back into resume args.
```

## `readSlices`

```js
// A signed read in slices: slice 0 goes alone and gives the count, slices 1..n-1 go out together, each has its own nonce, only a failed slice repeats (1-2 haiku, 3+ sonnet); a total that differs between slices restarts the read once.
// Returns { text, envs } or { why } (that of the failed slice of lowest index). Every nonce of a read has the length of the first (the cut points depend on the header).
```

## `discCmd`

```js
// The discovery is code: preflight.mjs discover; a script-runner agent only copies its stdout, one signed slice per call (--slice k).
// The run token is in the first agent call (the early measure when it runs, then the discovery read) and is the nonce of slice 0, so on a resume nothing comes from the cache.
```

## `grp` (em `recordStatus`)

```js
  // The commands run in verify-run.mjs group (one script-runner call per chunk): it stops at the first failure and commits what was written.
  // A payload over CMD_CAP characters splits into consecutive chunks (no command is cut), each with its own finally; a failed chunk stops the next ones.
```

## `persistMergeRisks`

```js
  // A risk accepted after the merge commit lives only in memory until the docs stage: commit it to the log on the target, where a finish-merge reads it.
  // Returns the head the next measure must expect (null when the head is not a full SHA: then it expects no commit).
```

## `FINISH`

```js
// Interrupted merges finish (validate and document) before any new deliverable asks for the semaphore. An interrupted deliverable waits only for
// interrupted dependencies: waiting for a new one would deadlock, because the new one waits for every interrupted one.
```
