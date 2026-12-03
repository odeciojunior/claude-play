# Operator guide

What to do with the actions a `roadmap-release` run returns.

## Contents

- Action kinds
- Authorizing external effects
- Launch and discovery
- Resuming a run
- Without the interface (claude -p)
- Integrity alerts
- Releasing parallelism on a generated config
- Agent mode and the integration queue
- Known limits

## Action kinds

Each entry of `operatorActions` has `kind`, `deliverable`, `what`, `doNow` and `resumeWith` (the args to run again, or null). A failure in one deliverable stops only that deliverable.

| Kind | Meaning | What to do |
|---|---|---|
| `preflight:<errorKind>` | The preflight agent failed (`dirty`, `setup`, `target`, `other`). No deliverable ran. | Clean the integration worktree, fix the setup command or the environment, run again. |
| `preflight:baseline-invalid` | The baseline measure was unusable. With an explicit target and `repo`, a `run` measures the gates before the discovery, so this stop can come before any discovery agent. | Fix the environment and run again. |
| `preflight:red-baseline` | The baseline of the target is red. | Fix the target, or pass `acceptRedBaseline: true` if a person accepts it. A `tests` gate that measured no tests is not offered this: fix its command or set `kind: exit`. |
| `unfinished-merge` | A merge on the target has no post-merge status and is outside the selection. No deliverable ran. | Run with `resumeWith`, which validates it first, or revert the merge. That exit replaces the panel row with the post-merge status, so an open blocker note or per-piece status on that row is lost. For a merge already validated, keep the row: write its Status cell as `code: <post-merge status>; <the existing segments>`, which the workflow reads as finished, then run again. |
| `infra` | Environment or tooling failure in a deliverable (null agent, unexpected error). | Run again with `resumeWith`; spec, plan and commits are reused. |
| `defect` | The review loop could not fix a content defect within `maxFixRounds`. | Read the review log on the deliverable branch, adjust the spec or plan or add an instruction in `notes`, run again. |
| `decision` | The work would contradict a recorded decision (DEC). | To keep the DEC, cite its id in `notes` and run again. To change it, first record the owner's decision with the roadmap-tracker in `decisions.md` on the target and commit it there (origin `user`, the replaced DEC marked superseded; without the commit the preflight stops on a dirty integration worktree), then run again citing that DEC in `notes`. The run records only executor decisions. |
| `human-input` | A step needs data or a decision from a person. | Provide it in `notes` and run again; for an open launch (the `doNow` names an empty commit) write that commit instead. For a decision, first record it with the roadmap-tracker in `decisions.md` on the target and commit it there (origin `user`, Contradicts naming any DEC it goes against, the replaced DEC marked superseded), then run again citing that DEC in `notes`. |
| `human-act` | Merged or planned deliverable has criteria that need a human act (credentials, acceptance, go/no-go). | Do the act and record it yourself. Nothing records it for you. |
| `merge-rejected` | The merge is on the target but failed validation or could not be validated; later merges stop. | Follow `doNow`. |
| `docs` | Docs or roadmap are inconsistent after a merge. | Fix the record and run the roadmap checker on the target. |
| `integration` | The integration worktree is dirty or compromised. | Follow `doNow` (clean it, or reset it to the pre-merge SHA), then run again. |
| `divergence` | The git truth disagrees with what agents claimed. The check script (`verify-run.mjs check`) runs inside the report step and measures the target; each confirmed divergence becomes one action. | Check `git log` and `git status` of the target by hand. |
| `authorize-external` | An item is held because it has an external effect (production, deploy, push, message, shared data, reset or rollback in the person's checkout). `item` is `E18:T4@<fingerprint>`, `E18:AC1@<fingerprint>`, `gate:<id>` or `checkout:<target>`. | Ask the person once (see Authorizing external effects). On a yes, run its `resumeWith`; nothing runs the item without that answer. |
| `previous-version` | The branch already holds task commits made by the previous version of the release and has no native spec. Nothing was written. | Finish the deliverable on the previous version, or discard the branch and worktree as `doNow` shows and run again. |
| `approve-ruling` | The spec holds a ruling that is costly if wrong and irreversible, so the plan was not written. | Read it in the spec. To accept, `approveRulings` (`{ "E8": ["R2:<key>"] }`) is typed by the person in their own message; it is outside `resumeWith` and never in the resume args, and a changed decision asks again. To refuse, first record the owner's decision: record it with the roadmap-tracker in `decisions.md` on the target and commit it there (origin `user`, Contradicts naming any DEC it goes against, the replaced DEC marked superseded), then run again citing that DEC in `notes`. |
| `plan-frozen-tasks` | The owner instruction, or the plan fix of the plan review, rewrote tasks already committed on the branch; the plan file was restored. No task ran. | Reword `notes` to touch only uncommitted tasks (after a plan fix, answer the plan review there), or revert those task commits, then run again. |
| `report` | The report agent returned nothing. | Rebuild the report from the result. |

An `infra` stop where loading the plan or the spec failed is not transient when the emit output passed ~30 KB: the Bash tool saves larger output to a file and returns only a pointer, so running again fails the same way. Measure the size of `plan-tool emit` and `spec-tool emit` first; `BASH_MAX_OUTPUT_LENGTH` does not help. `plan-tool emit` prints a lean emit (only what the loader reads, about a third of the full size); `plan-tool emit --full` prints the full one, and its digest differs from the lean digest.

The internal failure class (`infra`, `conteudo`, `decisao`, `humano`, `externo`) shows up only in `results[].failKind` and in the "blocked" status the run records for a stopped deliverable (not for `externo`); `conteudo` becomes the `defect` action, `decisao` the `decision` action and `externo` (an item waiting for authorization) the `authorize-external` action.

## Authorizing external effects

An external effect is production, a deploy, a push, an e-mail or message, a write to shared data, or a reset or rollback in the person's checkout. When in doubt it is external. The workflow holds each such item and emits one `authorize-external` action per held item, with `kind`, `deliverable`, `what`, `doNow`, `resumeWith` and `item`. `item` is `E18:T4@a1b2c3d4` (a task, bound to the plan), `E18:AC1@a1b2c3d4` (the acceptance evidence of criterion AC1, bound to the plan), `gate:<id>` or `checkout:<target>`. A plan's acceptance-evidence rows that run a command declare `external` the same way as tasks; a row missing the flag counts as external (the plan review rejects it). An external row is held before the final review and the gates, with its own item `E<n>:AC<k>@<fingerprint>` (the bare `E<n>:AC<k>` binds on first use, as task items do): it covers every external row of that criterion in that plan, invalidated by any replan and dropped when the deliverable merges.

1. Collect every `authorize-external` action of the result, deduplicate on `item`, and ask one question after the report listing each held item by deliverable, task number and title or criterion and command (from `what`), never the fingerprint. For a `gate:` item the question also says that the authorization applies only to deliverables merged after it, so it measures nothing for deliverables already merged, and that an authorized gate runs several times per deliverable (baseline, branch, post-merge and retries). For a task item the question also says that the effect runs on the deliverable branch before its final review, gates and merge, so a later review may reject code that already took effect. For an `E<n>:AC<k>` item it says that it runs again after every gates fix and late sync, after its duplicate check. Name a `gate:<id>` item by the gate id and its command, and a `checkout:<target>` item by the target branch and what the run would do in the person's checkout (use the `what` of the action). A yes or a partial answer is matched on those names (deliverable plus task number or criterion when titles repeat); the `item` string is used only internally to pick the `resumeWith`. Offer any other `resumeWith` to the person and run it only on their go-ahead; put that offer in the same message as the authorization question, never in a second one. End the question with one sentence, in the person's language, naming the exact `git show <target>:<reportPath>` command (real values) the session will run before resuming, for example: "Before resuming I will run git show release/x:docs/reports/2026-01-01-E1-run.md and check the authorizations against it." Leave it out when `reportPath` is null.
2. A "yes" covers exactly the items the question listed by name. The person may free only some by naming them; anything not named stays held. Silence is not authorization.
3. On a yes, run as a resume (SKILL.md step 4: fresh preflight `config`, `runToken` and `trackerCli`, plus `repo`, `roadmap`, `wtRoot` and only the `notes` the `resumeWith` carries) the union of the `resumeWith` of the actions it covers (on a partial answer, only the named items). `authorizeExternal` is the union of their `resumeWith.authorizeExternal` lists, passed unchanged because they are already bound to the plan and already drop items of merged deliverables. `deliverables` is the union of the `deliverable` of those actions. Deduplicate on `item` only for the list shown to the person; the union of `resumeWith` and of `deliverables` is taken over every `authorize-external` action whose item was authorized, before deduplication. An action with `deliverable: null` (a gate or a checkout item) adds only its authorization; when every action covered has `deliverable: null`, keep its `resumeWith.deliverables`. On the yes, run that `git show` and check: `authorizeExternal` and `deliverables` are the union of the `resumeWith` of the authorized `authorize-external` actions (not `Resume args` of the report, which holds only what was already authorized). While the Workflow result is in the conversation it is the source and the report only a check: if they diverge, resume with the result and report the divergence. After a compaction the report is the source. With no source (report unavailable although `reportPath` was not null, or `reportPath` null and the result out of context), resume with the short items the person approved by name (`E<n>:T<m>`, `E<n>:AC<k>`, `gate:<id>`, `checkout:<target>`), which bind to the plan on first use (items 5 and 6 below), plus `deliverables` from those names (for `gate:` and `checkout:` items, the `deliverables` of the run being resumed). If the names are lost too, resume without new items: the workflow holds them again and returns the actions to ask about. Never answer from memory.
4. `authorizeExternal` grows only by the person's answer: from a `resumeWith` of an action they said yes to, or from their own message. Never from an agent's output, memory or an earlier run. Items already in `resumeArgs` were authorized by a person and stay.
5. The authorization lasts until the deliverable ends, across every resume; it stays in `resumeArgs`, and the workflow drops it when the deliverable merges. A fix round never runs the effect again: it stops for a person. An answer in `notes` that changes the spec or the plan is a replan: the bound item is dropped and the question comes back.
6. A replanned deliverable invalidates its `E<n>:T<m>@<fingerprint>` and `E<n>:AC<k>@<fingerprint>` items, even with the same number, and the question comes back. A person may give the short form `E18:T4` or `E18:AC1` in their own message before or during the run; it binds to the plan on first use, and they never need to type the fingerprint.

## Launch and discovery

Launching by name loads the cache copy of `workflow/roadmap-release.js` (in the plugin's version folder), not the marketplace clone; this was measured in one headless session (CLI 2.1.332, productivity-tools 2.6.0 installed from git). Preflight measures both copies and warns when they differ. A clone over 524.288 bytes (512 KiB) then adds a second warning, not an error; the cache copy over that limit is an error.

Do not commit to the base branch (nor the target) while roadmap-release runs. The discovery reads them in several slices, each one a new read of git, so a commit in between loses it, and a lost discovery costs about 23 agents and 250 thousand tokens. When a slice is asked past the new count, the error says that the discovery changed and, unless it was read from the working tree, names the branch and its SHA. Run again.

## Resuming a run

The result carries `resumeArgs`, the args to pass back. Run the Workflow again with them:

- `deliverables` narrows to the ones still open, and keeps a merge that failed validation. A merge already on the target without its post-merge status is finished as validate-and-document, not redone.
- `notes` is `{ "E19": "owner instruction or answer" }`. Put the real answer there. Leaving the template text in place is rejected. Never put a secret (credential, token, key) in `notes`: set an environment variable and name it in `notes`. The workflow does not copy `notes` into the roadmap record, the docs stage, the review log or the committed report, but the spec and plan agents merge the answer into the committed spec and plan, so anything in `notes` can end up in the repository. It tells every agent that receives it not to write or quote a secret. A note that starts with `executor:` (any case) instructs only the executor: a spec and a plan already on the branch are reused as they are; without the prefix the spec and plan agents take the note into account.
- `overrideDonot`, `acceptRisks` and `acceptRedBaseline` are decisions of the person. Add them only when the person asked for them.

A resume skips the spec, plan and final reviews whose values are those of `run.json`, and reuses the gate measurements when the target is unchanged, except in a run that measures before the discovery (explicit target and `repo`), which measures every gate again.

## Without the interface (claude -p)

The default permission mode is the supported one; `bypassPermissions` is not the default and is never needed. Without an approval dialog, grant the launch by a rule in `.claude/settings.local.json` (`permissions.allow`: `Workflow(productivity-tools:release-workflow)`, shown by the preflight warning; the person adds it, never the skill) or on the command line:

`CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS=0 claude -p "<request>" --permission-mode acceptEdits --add-dir "<wtRoot>" --allowedTools "Bash(git:*)" "Bash(node:*)" "Workflow(productivity-tools:release-workflow)"`

`Bash(git:*)` and `Bash(node:*)` stay required. `--add-dir "<wtRoot>"` (the sibling `<repo>-wt` folder) is required too, and the folder must exist before the command starts (create it first; a folder created during the session stays denied): under `acceptEdits` the workflow's agents are denied there otherwise; no bypass. The variable keeps `-p` from ending while the workflow runs. The preflight cannot see how permissions are granted, and a headless run cannot answer its stop: the request must state how permissions are granted (it is passed to preflight as `--declare-permissions`), or the stop ends the run. Pass `--declare-permissions "<how, in your words>"` to it, and it echoes the text in `permissionsDeclared`. The scriptPath fallback does not pass the approval dialog above 213.337 characters (value in `state.md`; "not measured" when unmeasured), so the supported path is the name. Launching by name has a hard runtime ceiling of 524.288 bytes (512 KiB) on disk for `workflow/roadmap-release.js` (where CRLF adds 1 byte per line on Windows): above 512 KiB the workflow disappears from the plugin registry and launching by name fails with `'not found'`, which `preflight.mjs` blocks in `errors`.

## Integrity alerts

Before the merge, test integrity is measured on the branch and shown to the final reviewers. A hard alert stops a run only when it finishes a merge already on the target (an interrupted run). The merge stays on the target, later merges stop, and the action is `merge-rejected`; nothing is rolled back. A later fix does not clear the alert. `doNow` carries the full merge SHA. Test files deleted by a resumed merge, declared in `removedTests` in the spec or the plan of that merge and verified by `test-extract.mjs removed --merge`, are not an alert when the whole file is covered; removed assertions and added skips still are.

- Accept: the person adds `acceptIntegrityAlerts: { "E18": "<SHA from doNow>" }` and runs with `deliverables: ["E18"]`. It applies only to exactly that merge of that deliverable; another SHA is ignored, and the alerts then become a concern in the report.
- Undo: `git revert -m 1 <SHA>` on the target, delete the deliverable's branch and worktree, run again (it restarts from scratch). Reverting without deleting the branch misbehaves: the branch is still an ancestor of the target.

`acceptIntegrityAlerts` is never added by the skill or by any agent. A person adds it, after reading the alerts and deciding.

## Releasing parallelism on a generated config

A config derived by the preflight carries `generated: true`, and while `generated` is true and `locks` is empty the run uses `maxParallel: 1` because an undetected shared resource would corrupt parallel runs. With `locks` declared on a generated config, `maxParallel` of the args or of the config applies (default 3), and nothing below is needed. To release a config without locks:

1. Run the preflight with `--ref <target>`: a reviewed file on the target is used as is, and `generated` comes from its content, so parallelism is released once the flag is gone.
2. Review `locks` and each gate's `needsLock` in `release.config.json`. Every shared resource (a database, a port, a cache) needs a lock, and each gate or task that uses it must name it.
3. Remove `"generated": true` and commit the file on the target branch.
4. Run again. `maxParallel` now applies (default 3, or the value in the config or args).

Without a commit, pass `parallelOk: true` and `maxParallel` in the args of the run. In that release the `maxParallel` of the config is ignored: only the one in the args counts, and without it the default is 3. Step 4, which reads the value in the config or args, applies only to a reviewed config. The review of `locks` and `needsLock` in step 2 is still the responsibility of whoever releases it. `parallelOk` never comes back in `resumeArgs` or `resumeWith`: type it again on each resume, or a generated config without locks goes back to 1.

## Evidence folder, cleanup and resume

Every command run through `capture.mjs run` keeps its output in `<absolute git-dir>/pt-evidence/<E>-T<n>/`, `<E>-gates/` or `<E>-load/`, outside the working tree and outside `docs/` (DEC-026). `capture.mjs run` deletes files older than 14 days. The CLEANUP of each deliverable runs `capture.mjs prune --task-prefix '<E>-'`, which also sweeps what is older than 14 days; `capture.mjs list` shows what is there. The post-merge gates write to `<E>merge-gates/`, which that prune leaves to the 14-day sweep, and the log path of a baseline reused from the prep may no longer exist (14-day sweep or removed integration worktree). The review diffs of this skill live in `${WT}/_tmp/`, not in `review/`. A worktree's folder disappears with the worktree. Reports cite only the path, the sha256 and the exit code, never the output. Runs started on 2.4.0 cannot be resumed with `resumeFromRunId` (DEC-028): launch again with a new `runToken`. A capture line the workflow refuses, or a gate left out of the measure, is read back by a script-runner with `capture.mjs line --nonce <n> --task <id>` without measuring the gates again; when the read-back fails too, its reason follows `; reread: ` in the reason of that gate. The read-back of a gate ends on a refusal of `line` carrying the nonce asked or on the first literal line with that nonce; every other failure (a copy that is not literal, an empty or missing answer) repeats, up to five tries.

## Agent mode and the integration queue

A delivery made with subagents, without the `Workflow` tool, gets the Workflow's checks from `scripts/pre-merge.mjs` of this plugin before each merge. `<scripts>` below is that `scripts/` folder, `<wt>` the delivery's worktree, and the commands go through the Bash tool.

Deliveries that are ready enter a queue, and only the head of the queue integrates. Each delivery syncs once, with the current target, before its own merge. The order is: sync, `pre-merge gates`, the gates, `pre-merge check`, merge; then the next delivery.

1. Sync the branch with the current target and commit everything that is going to merge.
2. `node <scripts>/pre-merge.mjs gates --repo <wt> --base <target> --card <E> --gates <gates.json>` prints `tree`, `nonce` and the gates the diff asks for. The gates file is a list of `{name, cmd, paths?, replaces?}`: a gate without `paths` always runs; with `paths` (regular expressions over the repository path) it runs when a changed file matches; the gate named in `replaces` of a chosen gate is dropped.
3. Run each gate in the background, one at a time, never in parallel: `node <scripts>/capture.mjs run --nonce <nonce> --task <E>-gate-<name> --cwd <wt> --tests --brief --bash '<cmd>'`.
4. `node <scripts>/pre-merge.mjs check --repo <wt> --base <target> --card <E> --gates <gates.json> --spec <spec.md> --plan <plan.md> --release-js <this skill>/workflow/roadmap-release.js` exits 1 and lists in `missing` whatever is absent: the red and green pair of a test-first task, the review package (the paths in `review` go to the reviewer, including the worktree diff of a `noCommit` step), the test-integrity measure or a green gate of the current tree. A commit after the gates changes the tree, so they run again. A worktree with uncommitted or untracked files fails `check`, and so does an added skipped, only or commented-out test.
5. Merge only on exit 0.
6. `node <scripts>/pre-merge.mjs reuse --repo <repo> --merge <merge sha> --validated <validated sha>` decides the post-merge measure: equal trees (exit 0) reuse the branch's measure, different trees (exit 1) mean measure again. Copy the printed line, with both trees, into the roadmap's `log.md`.

The red and green evidence of each test-first task lives in the `capture.mjs` task `<E>-T<n>`, with a nonce that starts with `<E>:` (for example `<E>:T<n>:red` and `<E>:T<n>:green`) and the same command in both runs.

A removed test or assert passes `check` only when declared in `removedTests` of the spec or the plan and confirmed by `test-extract.mjs removed` against the output of a test gate. A gate whose output lists only failures cannot show that a removed test no longer runs; the confirmation then rests on the name being gone from the file.

## Known limits

A resume never uses the Workflow cache: the `runToken` of each preflight sits in the first agent call, so even with `resumeFromRunId` every stage runs again. Each stop for a person therefore costs, on the resume, the discovery, the preflight (reusing the gate baseline from `run.json` when the target and gates are unchanged, or re-measuring every gate otherwise), the setup and the reading of the spec and the plan, before the work goes on where it stopped. With an explicit target (`args.targetBranch`, or `releaseBranch` in `release.config.json`) and `repo`, a `run` measures the gates before the discovery, and that measure does not reuse the baseline in `run.json`: such a resume measures every gate again. A `releaseBranch` set only in `roadmap.config.json` does not turn on the early measure on the first run: it arrives through the discovery, which runs after the point where that measure is taken. To measure before the discovery, pass `targetBranch` in args or set `releaseBranch` in `release.config.json`. When the final result still has deliverables to resume, its `resumeArgs` carry `targetBranch` (the target already resolved), so a `run` resumed with those `resumeArgs` and `repo` turns on the early measure even when the first run did not, and measures every gate again. The `resumeArgs` of the `unfinished-merge` stop and the `resumeWith` of the operator actions are built from the args the run received and carry `targetBranch` only if it was already in them. The same holds for the `resumeArgs` of the other stops before the final result: an invalid early measure, a `dry-run` or an empty selection, a token budget below the minimum, a preflight failure, and an invalid or red baseline. Nothing is measured early, and the run works as described above, when the target branch does not exist, its worktree is not the run's own `_integracao`, a git or setup command fails, a merge is in progress, the tree is dirty or the token budget is below the minimum. When the target is the `integrationBranch` without `allowIntegrationBranch`, the error of a run with the early measure on names the `<wtRoot>/_integracao` path and the `git worktree remove` command for it; the workflow does not remove it.

An external task runs in the deliverable worktree, before the merge, and leaves empty commits on the deliverable branch; the newest one decides what a resume does:

| Newest mark | Meaning | On resume |
|---|---|---|
| `E<n> T<m> launching` | Written before the implementer starts; no conclusion was recorded (a crash, or the implementer returned BLOCKED or nothing). | Stops with a `human-input` action, runs nothing and writes nothing on the branch (no review log). |
| `E<n> T<m> started` | Written by the implementer itself right before the effect (after any code, test or lock need, so a BLOCKED for a lock writes nothing): the effect may have started. If a resume replays every earlier step from the cache (for example the same `runToken`), the implementer finds this mark newer than `launching` and returns NEEDS_HUMAN at once; the run then writes the `awaiting person (effect unknown)` mark. | Same stop as `launching`. |
| `E<n> T<m> awaiting person (effect unknown): ...` | The implementer reported NEEDS_HUMAN; that report does not establish whether the effect started. A branch from an earlier version may show `awaiting person: external effect did not complete`, read the same way. | Same stop. |
| `E<n> T<m>: external effect completed` | The implementer reported it done, or a person said so. | Counts as done, is recorded in `externalRun`, and goes to review. |
| `E<n> T<m> awaiting person (effect may have run): ...` | A fix round stopped for a person. | The implementer is not launched again; reviews run and fixes get no authorization. |
| `E<n> T<m> awaiting person: confirmed not run` | A person checked and the effect did not happen. | Its `externalRun` entry is dropped and it runs again under the normal authorization rules. |

After that stop, check whether the effect happened, then add an empty commit: `E<n> T<m>: external effect completed` if it did, `E<n> T<m> awaiting person: confirmed not run` if it did not. Without one of those commits the run stops there again.

`externalRun` is written to the review log (section "External effects run"), including when a review rejects the task (`reviewed: false`), and read back on resume, so the report does not ask again for what already ran. Effects of acceptance evidence run after the last branch log, so they are committed to the log on the target right after the merge.

Two limits are left as they are, with no code change:

- A mark list can come out empty when the history is misread: the task then counts as done and merges with `externalRun` empty, so check its commits by hand. It comes from the same reading of the history that `done` already trusts, and a second reader of that history would cost more than it protects. An external task committed on a branch from before the launch mark existed has no mark at all and also counts as done.
- A crash between the merge and that commit on the target loses the evidence entries: an authorization request an implementer returned earlier can come back in the report as open. The workflow does not repeat the effect, but a person could run the command by hand, so check the deliverable's evidence first.
