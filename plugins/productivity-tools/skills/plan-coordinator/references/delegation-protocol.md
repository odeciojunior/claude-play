# Delegation Protocol

What the session does around the `productivity-tools:coordinator-workflow` run. The workflow owns the wave loop, the executor prompt, the reviews, the gates and the commits; every transition is written to `progress.json` before it returns. This session relays its stops, relaunches and reports.

## Contents

- Relay each stop
- Relaunch
- Restart
- Roadmap tracker
- Final report

## Relay each stop

A stopped return is `{ status: 'stopped', stop: { kind, ... }, resumeArgs }`. Show the person what the stop says, in their language, and nothing the workflow did not return.

- **`authorize`**: `stop.items` lists the external steps and the exact items to authorize, each `plan:T<n>@<8 hex>` (the digest is part of the item). Show the items exactly as listed, with what each step does. When an item carries `concerns` (what the steps it depends on warned about), show the person that whole text with the item. Never authorize for the person and never edit an item.
- **`ask`**: a question, or the open `manual` entries in one question. Ask it as returned. If it reports an `id-invalid` plan, the person renames the id in `plan.md` and `spec.md`, you run `init --restart` and relaunch without `answers` (the state is `map-ready` again, so `unblock` would be `wrong-status`).
- **`plan-changed`**: the plan no longer matches the state. Keep the state as it is and ask whether to recreate it; see Restart.
- **`state-divergence`**: the state or the repository does not match what the workflow expects. Pass the message on; do not repair the state by hand.
- **`error`**: pass the error verbatim and stop. A "failed at stage files" error names a declared path that was never committed: the person creates or commits the file at that path and you relaunch; if the name has a placeholder, they fix the plan and you run `init --restart`, only when the person asks. A step that writes nothing in the repository should be marked `noCommit` in the plan.

## Relaunch

After the person answers, call the workflow again with the `resumeArgs` it returned, the same `state`, a new `progress.mjs token` as `runToken`, and what the person gave. Before relaunching, replace `progress` in the args with the absolute path of `scripts/progress.mjs` in the current skill folder (the "Base directory for this skill" line of this session), taken from a load of the skill made after the last plugin update or `/reload-plugins`: if the plugin was updated in this session, load the plan-coordinator skill again (or relaunch from a new session) and use the folder its newest line names, so that `progress`, `scriptPath` and the workflow launched by name are the same version, never reusing the path from the old `resumeArgs`: the workflow derives its other script paths from it, so a run started under an older plugin version would call that version's scripts, which reject the newer `commit-step.mjs` flags (`--dirty`, `--batch`) and stop the run at the first commit. Older `resumeArgs` may lack `commitBody`: if the plan requires one, pass it as on the first launch. A relaunch by `scriptPath` also takes `workflow/coordinator.js` from the current skill folder.

What the person gave goes in:

- `authorizeExternal`: the authorized items, copied exactly from the `authorize` stop.
- `answers`: a list of objects `{ event, step, value, text }`, one per answer; `event` is `answer`, `unblock`, `release`, `hold` or `refuse` (`type` is accepted as a synonym), and `step`, `value` and `text` are the fields the state reference (linked from `SKILL.md`) lists for that event (the CLI flags `--step`, `--value`, `--text`). Example: `{ "event": "answer", "step": 3, "value": "done" }`.
  - A stop that names a step (an open `manual` entry of an external step left `stopped`, held or skipped) is answered with `answer` and that `step`. The values it takes depend on the status of the step:

    | Step status | `answer` values |
    |-------------|-----------------|
    | `stopped` | `done`, `no`, `rerun` (external step only) |
    | `skip-manual` | `done`, `no`, `value` (with `text`) |

    Each `manual` entry of an `ask` stop carries these values in `accepts`, and a refused `answer` names them.

    `rerun` creates a new step that reuses the brief of the step it replaces. The code appends the `text` of a `value` or `rerun` answer to that brief under a fixed heading, so pass what the person said in `text`.
  - Never edit a file in `briefs/` by hand. A brief changed outside the CLI stops the run with `ask`, and only `progress.mjs brief <progress.json> --step <n> --accept` releases it, after the person checked the text; on an external step this voids the pre-launch review and the authorization, which are done again. The command refuses when the brief file does not exist, and when an external step that is `waiting-manual` already has a review or an authorization (restore the text of the brief, or accept it when the step is `pending`). Then relaunch without `answers`.
  - A stop of the run itself (a failed wave gate, a baseline whose tests fail or run 0 tests, a lost reviewer, the final gate asking) has no step: answer it with `{ "event": "unblock" }` after the person decided (for a baseline, fix the command and recreate the state with `progress.mjs init <plan> --restart`, since nothing has launched yet, or answer `unblock` to accept that baseline); the run goes back to `in-progress` and the workflow continues.
  - An `authorize` stop is answered by `authorizeExternal`, not by `answers`; `refuse` (`step`, `value` `refused` or `not-named`), `hold` and `release` (`step`) act on one step.

`runToken`, `authorizeExternal` and `answers` are never reused from `resumeArgs` or an earlier call.

## Restart

`init --restart` rebuilds the state and discards the run's progress: run it only when the person asks, typically after `plan-changed`.

## Roadmap tracker

When `plan.roadmap` names a folder, invoke the `roadmap-tracker` skill once, after the run is `done`, with the event "plan completed; no questions, return pending items". Keep the pending items it returns for the final report. The tracker never blocks the run.

## Final report

After the run returns `done`, or when you stop for good, run `node <skill folder>/scripts/progress.mjs report <progress.json>` and pass its whole output on to the person, without summarizing or cutting it. If the output was long enough that the tool saved it to a file, read the whole file before passing it on. When the `done` return carries `notes` (concerns of the steps and non-blocking findings of the final review), pass them on whole after that output. Then add only what the command does not know: what happened to each external step, and the tracker's pending items (see Roadmap tracker). Do not push unless asked, except an authorized external step.
