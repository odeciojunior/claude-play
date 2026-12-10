# Coordinator state: `progress.json` (schema `progress/1`)

The state is one JSON file beside the plan, `docs/plans/<topic>/progress.json`, written only by `scripts/progress.mjs` (`init`, `apply`, `brief`). Never edit it by hand; read it with `show` or `next`. To follow a run live, `show <progress.json> --current` prints the run line and only the steps of the current wave plus those `launched`, `review-owed` or `waiting-manual` in another wave, and `--current --json` prints them as one JSON line (`run`, `current`); both only read the file. The step briefs are `briefs/T<n>.md` in the same folder, and `briefs/digests.json` holds the sha256 of each one (over its text with LF line ends): `init` writes it, `apply` and `brief` update it, and without it no brief is checked. Never edit a brief by hand.

Exit codes: 0 done, 1 refused with no change (code on stderr, or in `errors` with `--json`), 2 invalid usage or unreadable file.

## Fields

| Field | Meaning |
|-------|---------|
| `plan` | `path`, `id`, `digest` (detects a changed plan), `maxWidth`, `roadmap` (folder or null), `spec` |
| `piece` | optional label of the piece being run |
| `run` | `status`, `wave`, `worktree`, `branch`, `base`, `test`, `waveTest` (the plan's wave suite or null), `baseline`, `commits` (`per-step`/`none`), `waveGateOwed`, `question`, `updated` |
| `waves` | `{n, tasks[], tests[]}` per wave; `tests` is the union of the `files.test` of its tasks. A state made by 2.8.0 has neither `run.waveTest` nor `tests` |
| `steps[]` | `n`, `title`, `wave`, `deps`, `tier`, `effort`, `reviewTier`, `gate`, `external`, `mode` (`delegated`/`inline`), `agent`, `status`, `attempts`, `rounds`, `agentId`, `preLaunchReview`, `authorized`, `handoff`, `sha`, `replacedBy`, `note`, `outputs`, `brief`, `files`, `noCommit`, `gated` |
| `steps[].files` | paths the step may change (create, modify and test); what a per-step commit stages |
| `steps[].noCommit` | the plan marks the step as one that is never committed on its own |
| `steps[].gated` | set when a wave gate ran with the step `pass`; a wave gate is due only when the wave has no open step and a `pass` step is not yet `gated` |
| `run.baseline` | `{ test, exit, tail, failedNames, failedNamesCut? }` recorded by the `baseline` event; a failing test counts only if its name is not in `failedNames` (at most 50 names; `failedNamesCut` counts the names left out, which then count as new failures) |
| `finalGate` | `status`, `rounds`, `lastVerdict` |
| `manual[]` | open or closed holds: `kind`, `step`, `text`, `open` |
| `history[]` | one line per event, with its time |

Route fields (`tier`, `effort`, `reviewTier`, `gate`) come from `lib/routing.mjs` through `init`; the coordinator never re-scores a step.

## Status

Run: `map-ready`, `in-progress`, `blocked` (nothing starts), `completed`.
Step: `pending`, `launched`, `review-owed`, `pass`, `skip`, `skip-manual` (held, with a `manual` entry), `waiting-manual` (a dependency is held), `stopped` (external step, result unchecked).

## Events (`apply <progress.json> <event> [options]`)

| Event | Effect |
|-------|--------|
| `approve-map` | `map-ready` to `in-progress` |
| `skip --step n --value outputs\|no-outputs` | before approval: the step is `skip`; dependents proceed only with `outputs` |
| `block --text q` / `unblock` | `blocked` with the question / back to `in-progress` |
| `launch --steps n,.. [--tier t] [--agent-id id]` | steps `launched`, attempts + 1; `--tier` raises the level on a repeat |
| `inline-start --step n` / `inline-result --step n --value pass\|fail` | inline run (haiku, not external, no gate): `launched`, then `pass`, or `pending` as delegated sonnet |
| `baseline` (batch only) `exit`, `failedNames`, `test`, `tail` | records the test baseline in `run.baseline`; `exit` is an integer, `failedNames` a list of texts and the optional `failedNamesCut` an integer ≥ 0 |
| `report --step n --value pass\|fail\|blocked [--text t]` | `pass`: `pass` (in a batch the event may carry `handoff`, stored on the step), or `review-owed` when gated. Otherwise `pending` up to 3 attempts, then held with the text; an external step becomes `stopped` |
| `no-report --step n` | agent lost: `pending`; an external step becomes `stopped` |
| `review-result --step n --value pass\|defects\|lost` | `pass`; `defects`: fix-up round (`launched`, 2 rounds, then as a failure; external: `stopped`); `lost`: review again |
| `commit --step n --sha s` | records the commit of a `pass` step |
| `wave-gate --value pass\|fail [--step n]` | `pass` clears `waveGateOwed`; `fail` without `--step` keeps it set; `fail` with `--step` clears it and sends that `pass` step back as a failure |
| `advance` | moves to the next wave |
| `final-gate --value pass\|defects\|skip [--step n \| --steps n,..]` | `pass` or `skip`: `completed`; `defects` with `--step` sends the step back as a failure and reopens its wave; `defects` with `--steps` reopens each listed non-external `pass` step as a failure, counts one round and moves the wave back to the lowest of them |
| `prelaunch-review --step n --value pass\|defects` | external step: records the review; a defect round holds it |
| `authorize --step n` / `refuse --step n --value refused\|not-named` | records the effect's authorization / holds the step |
| `card-changed --step n` | external step: review and authorization are void |
| `hold --step n [--text t]` / `release --step n` | holds a `pending` step (or marks it `waiting-manual`) / returns it to `pending` |
| `answer --step n --value v [--text t]` | answers a `stopped` step (`v` is `done`, `no` or `rerun`) or a `skip-manual` one (`done`, `no` or `value`): `done` is `pass`, `no` keeps the refusal, `rerun` (external) adds a new step for the effect, `value` stores the text and returns it to `pending`. The text of `value` or `rerun` is also appended to the step's brief under a fixed heading, and its digest is renewed; it is left old, so the run asks, when the brief already differed from it or when another external step on the same brief file has a review or an authorization and can still launch (any status but `launched`, `review-owed`, `pass`, `skip`, `stopped`). If the append or the digest write fails, the state stays written and the error says which of the two failed: `apply` with a single event exits 2; `apply --events` exits 1 with a signed `ok: false` reply with the code `answer-not-appended` |

## Briefs (`brief <progress.json> --step <n> --accept [--json]`)

Accepts the current text of the step's brief and records its new digest (without `briefs/digests.json`, it creates the file from every brief). Every external step that uses that brief file and is `pending` or `skip-manual` gets `card-changed`, so its review and authorization are done again; with no such step they are not touched, and the output says which happened. Refused, writing nothing: `unknown-step`, `brief-missing` (the brief file cannot be read) and `external-not-voidable` (an external step that uses the brief has a review or an authorization and is in a status that can still launch but cannot be voided, such as `waiting-manual`: restore the text of the brief; or, to keep the new text, answer or release the held step it waits on, with `progress.mjs apply <progress.json> release --step <m>` for a `skip-manual` step or `answer --step <m> --value <v>`, and accept the brief again once the waiting step is back to `pending`, which happens by itself. `release` on the waiting step is refused as `dependency-held`). If `progress.json` changes while the command runs, it is refused as `concurrent-change` and the digest is not written.

## Signed commands

- `token` prints a fresh random token (the workflow's `runToken`); the workflow refuses one shorter than 16 characters.
- `read <progress.json> --nonce <n> [--page <k>] [--json]` prints the state (history emptied), the repository root and `planChanged`, signed with a `digest` and echoing the nonce, as compact JSON. A big state comes in pages under 30 KB: page 0 carries the state with its first steps (possibly none), `--page k` carries only steps; `pages` and `stateDigest` (of the whole state) are on every page.
- `apply <progress.json> --events <payload> --nonce <n>` applies a list of events in one write. The payload is URL-encoded JSON `{ expect, events, digest }`: `expect` is the `stateDigest` from the last read, `digest` signs the rest. A bad digest changes nothing and exits 2; a stale `expect` is refused as `concurrent-change`; an event refused midway changes nothing and the reply carries its `index` and `code`. One failure comes after the write: when the text of an `answer` does not reach the brief, the state WAS saved and the command exits 1 with a signed `ok: false` reply with the code `answer-not-appended` and a `message`.
- The reply is signed output: `tool`, `command`, `nonce`, `now`, `ok`, `code`, `action` (the next action), `stateDigest` and `digest`. Trust it only when the nonce matches and the digest verifies.

## Next action (`next`)

`approve-map`, `await`, `review`, `wave-gate`, `hold`, `prelaunch-review`, `authorize`, `launch` (steps with `mode`), `advance`, `final-gate`, `ask` (a `question`, or open `manual` entries), `done`, and `plan-changed` (the plan no longer matches `plan.digest`). A plan whose id is outside `^[A-Za-z0-9._-]{1,64}$` (an old plan) is not `plan-changed`: `next` returns `ask` and the signed `read` carries `planAsk`, both telling to rename the id in plan.md and spec.md and run `init --restart`. The same holds for an old plan refused by a rule that entered the check in 2.8.0 or later (`evidence-connector`, `external-test-first`, `test-first-no-test`, `dep-forward`, `evidence-roadmap-folder`, `file-placeholder`, at the top or inside `spec-invalid.inner`): the question names up to 3 codes with their messages and tells to fix plan.md (or spec.md), run `init --restart` and relaunch without answers.

With the plan unchanged, `next` also returns `ask` and the signed `read` carries `planAsk` when the brief of a step that is not `pass` or `skip` differs from its digest in `briefs/digests.json`, is missing or has no entry there: the question names up to 5 of those steps and tells to check each text, run `brief --step <n> --accept` and relaunch without answers.

`review` carries `steps` (every `review-owed` step, in order of `n`), `step` (the first of them) and `reviewTier`. The coordinator reviews all of `steps` at once.

## Wave suite (`waveTest`)

`waveTest` is an optional top key of plan/1: a command with the `{files}` marker. At the gate of a wave the coordinator replaces every `{files}` with the quoted `waves[].tests` of that wave and runs that command. It runs the whole test command instead when the plan has no `waveTest` (or the state has no such fields), the wave is the last one, the wave has no test file, or a step of a later wave is already `gated` (rework). With a whole command of `none`, no gate test runs.

## Refusal codes

`plan-no-data-block`, `plan-invalid`, `state-exists`, `state-other-plan`, `state-schema`, `concurrent-change` (the file changed since the read; read again), `unknown-step`, `unknown-event`, `blocked`, `wrong-status`, `wave-order`, `dependency-not-passed`, `dependency-held`, `tier-down`, `inline-not-allowed`, `external-relaunch`, `external-unauthorized`, `gate-owed`, `steps-open`, `brief-missing`, `external-not-voidable` (to get out: restore the text of the brief, or answer or release the held step that the waiting step depends on, which puts the waiting step back to `pending`, then accept the brief again), `answer-not-appended` (`apply --events` only: the state was saved but the text of an answer did not reach the brief; the reply carries the `message` and the next `read` asks).

`init` refuses `state-other-plan` when `progress.json` records another `plan.path`, even with `--restart`; each plan needs its own folder.

A refusal changes nothing (`answer-not-appended` is not one: the state was saved): read `next`, then act on what it says.

## Evidence folder, cleanup and resume

Every command run through `capture.mjs run` keeps its output in `<absolute git-dir>/pt-evidence/<taskId>-T<n>/` (steps) and `<taskId>-gate/` (gates), outside the working tree and outside `docs/` (DEC-026). `<taskId>` is the plan id with each character outside `[A-Za-z0-9._-]` turned into `_`, cut to 55 characters, plus `_` and the 8-hex fnv1a of `id|plan.path` (the plan's relative path in the state): two plans with the same id at different paths get different prefixes, and a resume keeps the prefix. Review evidence goes to `<repository root>/.pt-review/`, inside the working tree so the worktree guard accepts the write, in a folder that ignores itself (`review-package.mjs` writes a `.gitignore` with `*` there): `<taskId>-T<n>.txt` (step review), `<taskId>-final.txt` and `<taskId>-worktree.txt` (final review). `capture.mjs run` deletes files of `pt-evidence` older than 14 days; that sweep does not reach `.pt-review/`, and neither does the 14-day one of `prune --task-prefix`. Only `prune --older-than <days>` also deletes by age there: just the old regular files directly in `.pt-review/`, never `.gitignore`, a link or a subfolder, and only when the folder is a real one (not a link) holding that `*` `.gitignore`; their names are in `removedReview`, present only when something was removed. At the end of the plan the coordinator runs `capture.mjs prune --task-prefix '<taskId>-'` (the trailing hyphen is part of the prefix): it removes the folders `<prefix><rest>` whose rest has no hyphen and the files `<prefix><rest>` of `.pt-review/` and of the older `pt-evidence/review/` (a review folder that is a link is left alone), then sweeps everything in `pt-evidence` older than 14 days, never through a link below its root (`prune --older-than <days>` takes no prefix and only sweeps by age; on Windows the prefix ignores case). `capture.mjs list [--cwd]` prints one signed JSON line with `{name, files, bytes, newest}` per folder, and `cut` when it truncates. `prune` also prints `swept` (the swept entries), cut with `sweptCut` when it passes the copy limit (`prune --older-than` cuts `removed` with `removedCut`, and `removedReview` with `removedReviewCut` only if still over; in prefix mode the extra cut uses `removedReviewCut`/`removedCut`); `list` and `prune` accept `--nonce <n>`, which goes into the signed line. To find the prefix by hand, run `list`, or take the folder name from the `path` that capture printed and drop `-T<n>`/`-gate` (the prefix passed to prune ends with `-`). To keep proofs, copy them out before the plan closes: the `done` prune deletes them. A worktree's folder disappears with the worktree. Reports cite only the path, the sha256 and the exit code, never the output. Runs started on 2.4.0 cannot be resumed with `resumeFromRunId` (DEC-028): launch again with a new `runToken`.
