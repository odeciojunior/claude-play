# Operator guide

What to do with the actions a `roadmap-release` run returns.

## Contents

- Action kinds
- Authorizing external effects
- Launch and discovery
- Resuming a run
- Diagnosing a stop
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
| `stale-evidence` | A new run found nothing changed since a stop on external evidence: the external acceptance evidence failed with the gates green and the gates-fix came back blocked; since the measured head the branch got only run record commits, and the target changed only under the roadmap folder or in execution reports. It appears before any review of that deliverable runs. | The person updates the external state the commands check, as `doNow` says (running the configuration's `beforeEvidence` commands first, if any). Only after the person confirms that the external state was updated, add an empty commit `<E>: external state refreshed` on the deliverable's branch (checked out in its worktree `<wtRoot>/<E>`), and never write it on your own; then run again with the action's `resumeWith`. If the failure is a defect of the branch, commit the fix there as a normal commit and run again. |
| `merge-rejected` | The merge is on the target but failed validation or could not be validated; later merges stop. | Follow `doNow`. |
| `docs` | Docs or roadmap are inconsistent after a merge, or the review log of a deliverable was not written. | Fix the record and run the roadmap checker on the target; for the review log, write it on the deliverable branch. |
| `integration` | The integration worktree is dirty or compromised. | Follow `doNow` (clean it, or reset it to the pre-merge SHA), then run again. |
| `divergence` | The git truth disagrees with what agents claimed. The check script (`verify-run.mjs check`) runs inside the report step and measures the target; each confirmed divergence becomes one action. | Check `git log` and `git status` of the target by hand. |
| `authorize-external` | An item is held because it has an external effect (production, deploy, push, message, shared data, reset or rollback in the person's checkout). `item` is `E18:T4@<fingerprint>`, `E18:AC1@<fingerprint>`, `gate:<id>` or `checkout:<target>`. | Ask the person once (see Authorizing external effects). On a yes, run its `resumeWith`; nothing runs the item without that answer. |
| `previous-version` | The branch already holds task commits made by the previous version of the release and has no native spec. Nothing was written. | Finish the deliverable on the previous version, or discard the branch and worktree as `doNow` shows and run again. |
| `approve-ruling` | The spec holds a ruling that is costly if wrong and irreversible, so the plan was not written. | Read it in the spec. To accept, `approveRulings` (`{ "E8": ["R2:<key>"] }`) is typed by the person in their own message; it is outside `resumeWith` and never in the resume args, and a changed decision asks again. To refuse, first record the owner's decision: record it with the roadmap-tracker in `decisions.md` on the target and commit it there (origin `user`, Contradicts naming any DEC it goes against, the replaced DEC marked superseded), then run again citing that DEC in `notes`. |
| `plan-frozen-tasks` | The owner instruction, or the plan fix of the plan review, rewrote tasks already committed on the branch; the plan file was restored. No task ran. | Reword `notes` to touch only uncommitted tasks (after a plan fix, answer the plan review there), or revert those task commits, then run again. |
| `report` | The report agent returned nothing. | Rebuild the report from the result. |

An `infra` stop where loading the plan or the spec failed is not transient when the emit output passed ~30 KB: the Bash tool saves larger output to a file and returns only a pointer, so running again fails the same way. Measure the size of `plan-tool emit` and `spec-tool emit` first; `BASH_MAX_OUTPUT_LENGTH` does not help. `plan-tool emit` prints a lean emit (only what the loader reads, about a third of the full size); `plan-tool emit --full` prints the full one, and its digest differs from the lean digest.

The internal failure class (`infra`, `conteudo`, `decisao`, `humano`, `externo`) shows up only in `results[].failKind` and in the "blocked" status the run records for a stopped deliverable (not for `externo`); `conteudo` becomes the `defect` action, `decisao` the `decision` action and `externo` the `authorize-external` action (an item waiting for authorization) or the `stale-evidence` action (external evidence with nothing changed since the last stop).

## Authorizing external effects

An external effect is production, a deploy, a push, an e-mail or message, a write to shared data, or a reset or rollback in the person's checkout. When in doubt it is external. The workflow holds each such item and emits one `authorize-external` action per held item, with `kind`, `deliverable`, `what`, `doNow`, `resumeWith` and `item`. `item` is `E18:T4@a1b2c3d4` (a task, bound to the plan), `E18:AC1@a1b2c3d4` (the acceptance evidence of criterion AC1, bound to the plan), `gate:<id>` or `checkout:<target>`. A plan's acceptance-evidence rows that run a command declare `external` the same way as tasks; a row missing the flag counts as external (the plan review rejects it). An external row is held before the final review and the gates, with its own item `E<n>:AC<k>@<fingerprint>` (the bare `E<n>:AC<k>` binds on first use, as task items do): it covers every external row of that criterion in that plan, invalidated by any replan and dropped when the deliverable merges.

1. Collect every `authorize-external` action of the result, deduplicate on `item`, and ask one question after the report listing each held item by deliverable, task number and title or criterion and command (from `what`), never the fingerprint. For a `gate:` item the question also says that the authorization applies only to deliverables merged after it, so it measures nothing for deliverables already merged, and that an authorized gate runs several times per deliverable (baseline, branch, post-merge and retries). For a task item the question also says that the effect runs on the deliverable branch before its final review, gates and merge, so a later review may reject code that already took effect. For a task item with `#<sha>` it also says that this is a new run of an effect that a person marked as ran and failed, and that the yes is good for that one run. For an `E<n>:AC<k>` item it says that it runs again after every gates fix and late sync, after its duplicate check. Name a `gate:<id>` item by the gate id and its command, and a `checkout:<target>` item by the target branch and what the run would do in the person's checkout (use the `what` of the action). A yes or a partial answer is matched on those names (deliverable plus task number or criterion when titles repeat); the `item` string is used only internally to pick the `resumeWith`. Offer any other `resumeWith` to the person and run it only on their go-ahead; put that offer in the same message as the authorization question, never in a second one. End the question with one sentence, in the person's language, naming the exact `git show <target>:<reportPath>` command (real values) the session will run before resuming, for example: "Before resuming I will run git show release/x:docs/reports/2026-01-01-E1-run.md and check the authorizations against it." Leave it out when `reportPath` is null.
2. A "yes" covers exactly the items the question listed by name, except for items from the `preflight --authorize-external` list, where a bare yes frees nothing: the person must name each item (deliverable plus task number or criterion when titles repeat). The person may free only some by naming them; anything not named stays held. Silence is not authorization.
3. On a yes, run as a resume (SKILL.md step 4: fresh preflight `config`, `runToken` and `trackerCli`, plus `repo`, `roadmap`, `wtRoot` and only the `notes` the `resumeWith` carries) the union of the `resumeWith` of the actions it covers (on a partial answer, only the named items). `authorizeExternal` is the union of their `resumeWith.authorizeExternal` lists, passed unchanged because they are already bound to the plan and already drop items of merged deliverables. `deliverables` is the union of the `deliverable` of those actions. Deduplicate on `item` only for the list shown to the person; the union of `resumeWith` and of `deliverables` is taken over every `authorize-external` action whose item was authorized, before deduplication. An action with `deliverable: null` (a gate or a checkout item) adds only its authorization; when every action covered has `deliverable: null`, keep its `resumeWith.deliverables`. On the yes, run that `git show` and check: `authorizeExternal` and `deliverables` are the union of the `resumeWith` of the authorized `authorize-external` actions (not `Resume args` of the report, which holds only what was already authorized). While the Workflow result is in the conversation it is the source and the report only a check: if they diverge, resume with the result and report the divergence. After a compaction the report is the source. With no source (report unavailable although `reportPath` was not null, or `reportPath` null and the result out of context), resume with the short items the person approved by name (`E<n>:T<m>`, `E<n>:AC<k>`, `gate:<id>`, `checkout:<target>`), which bind to the plan on first use (items 5 and 6 below), plus `deliverables` from those names (for `gate:` and `checkout:` items, the `deliverables` of the run being resumed). If the names are lost too, resume without new items: the workflow holds them again and returns the actions to ask about. Never answer from memory.
4. `authorizeExternal` grows only by the person's answer: from a `resumeWith` of an action they said yes to, from their own message, or from an item of the `preflight --authorize-external` list that they named in their answer. Never from an agent's output, memory or an earlier run. Items already in `resumeArgs` were authorized by a person and stay.
5. The authorization lasts until the deliverable ends, across every resume; it stays in `resumeArgs`, and the workflow drops it when the deliverable merges. The exception is an item with `#<sha>`, good for one launch (see "A new run after a failure" below). A fix round never runs the effect again: it stops for a person. An answer in `notes` that changes the spec or the plan is a replan: the bound item is dropped and the question comes back.
6. A replanned deliverable invalidates its `E<n>:T<m>@<fingerprint>` and `E<n>:AC<k>@<fingerprint>` items, even with the same number, and the question comes back. Items are bound to the plan file, so what drops them (here and in item 5) is that file changing. The exception is the item of a task already committed on the branch and bound to the plan the run started with: after the run approves its plan, the item moves to it, so a change in other tasks keeps the authorization (a rewrite of the committed task stops the run). A plan changed and committed before the run starts asks again. A person may give the short form `E18:T4` or `E18:AC1` in their own message before or during the run; it binds to the plan on first use, and they never need to type the fingerprint.

### The list before the run

For plans with an external effect, the question can come before any run stops on it: `plan-only`, then the list of authorizations, one answer of the person item by item, then `run` with the items they approved. The list is one command (`<dir>` is the base directory of this skill):

`node <dir>/scripts/preflight.mjs <roadmap-folder> --authorize-external '<current JSON list>' --deliverable <E>[,<E>...] --ref <target>`

- `--authorize-external` takes the `authorizeExternal` already authorized, `[]` when none; an item it holds, bare or bound to the same fingerprint, is not listed again.
- `--deliverable` is required: the deliverables of the `plan-only` run. `--ref` reads the roadmap and `release.config.json` from the target. Add `--branch-prefix <p>` when the run used `branchPrefix`; `--plan-ref <rev>` looks for the plans in that revision first.
- The permission preflight does not run: there is no `config` and no `runToken`. Exit 0 prints the list. Exit 1 prints `{tool, error}` and no list (a bad argument, an invalid item, a deliverable that is not a card, a roadmap or config that cannot be read, or `--declare-permissions` or `--forget-permissions` next to it). `--deliverable`, `--plan-ref` or `--branch-prefix` without `--authorize-external` is a usage error, exit 2.

The output is `{tool, authorizes, deliverables, gates, warnings}`, with `tool` `release-authorizations` and `authorizes` always false:

- `deliverables`: one `{id, fingerprint, planSource, items, stops}` each. The plan is looked for in `--plan-ref`, then in the branch `<branch-prefix><E>` (default `feat/`), then in the working tree, and `planSource` says which one was read. Without a plan or a valid blob, `fingerprint` and `planSource` are null, there is no item and a warning says why.
- `items`: `{item, kind, dedupe, commands}`, plus `title` when `kind` is `task` (its `commands` are empty) or `ac` when it is `evidence` (`commands` are what the criterion runs). `dedupe` is how the plan says a second run avoids a duplicate effect.
- `gates`: `{item, name, cmd}` for each restricted gate that the current list does not hold.
- `warnings`: read them before asking. A plan read from the working tree gets one: its fingerprint holds only if that file is committed without change, else the run asks again.
- `stops`: what separates the acceptance evidence of the plan from the criteria of the card, which will stop the run. They are not items and no answer frees them: fix the plan or the card first.

The list does not read the marks of the branch: a new run of an effect marked as ran and failed is still asked by the run, with its `#<sha>` item.

The list authorizes nothing, writes nothing and gives no args to run: the answer is the person's, and neither an agent nor a delegate gives it for them. It goes in the one authorization question, with each item named by deliverable, task number and title or criterion and command, never the fingerprint. A bare yes frees nothing here. Copy the exact item of each one the person named, with its `@fingerprint` (a `gate:<name>` entry has none), without asking them to type it and never in the bare form; what they did not name stays held. These items have no `resumeWith`: launch a new run with a fresh preflight (SKILL.md step 4), with `mode: "run"`, the `deliverables` of the `plan-only` and an `authorizeExternal` that is `<current JSON list>` plus only the exact items and gates they named now. When they named none, launch nothing for the list and say so in the report. When the list is no longer in the conversation, run the command again; never rebuild it from memory. A plan that changes afterwards is a replan (item 6): its items drop and the run asks again. A task that already has commits on its branch is listed too, and naming it does not settle what the run does with it: the newest mark decides (table in "Known limits"). When it is `E<n> T<m> awaiting person: confirmed not run`, the run launches the effect again once the item is named. When it is an open launch or a doubt (`launching`, `started`, or `awaiting person (effect unknown)` other than `ran and failed`), the run stops and asks whatever was named; after `ran and failed` it asks for its own `#<sha>` item. Otherwise the run counts the task as done and does not run it, and naming it accepts its commits as they are. A revert does not make it run: the reverted task still counts as done. In the question, say that such a task is already committed and give these outcomes; if its effect must not stand, or must still run, do not name it and let the run ask, with what it found on the branch.

## Launch and discovery

After installing or updating the plugin, run `/reload-plugins` or restart the session before launching the workflow or the agents; without that, the first call typed with a new agent may fail.

Launching by name loads the cache copy of `workflow/roadmap-release.js` (in the plugin's version folder), not the marketplace clone; this was measured in one headless session (CLI 2.1.332, productivity-tools 2.6.0 installed from git). Preflight measures both copies and warns when they differ. A clone over 524.288 bytes (512 KiB) then adds a second warning, not an error; the cache copy, or any other file in `plugin.json` `workflows`, over that limit is an error.

Do not commit to the base branch (nor the target) while roadmap-release runs. The discovery reads them in several slices, each one a new read of git, so a commit in between loses it, and a lost discovery costs about 23 agents and 250 thousand tokens. When a slice is asked past the new count, the error says that the discovery changed and, unless it was read from the working tree, names the branch and its SHA. Run again.

In the session that launches the workflow, the person is advised to set `includeGitInstructions: false` (in `.claude/settings.local.json`, which applies to every session in that repository, or with `--settings` on `claude -p`). The git snapshot in the system prompt changes with each commit, so an agent launched after a commit reads only part of the cached prefix of the agent before it: 83.8% after a commit against 100% with the setting, measured in eight short sessions (about 5 thousand tokens of context) with `haiku` through the Agent tool on CLI 2.1.336; `sonnet`, `opus` and large agent contexts were not measured. It was not measured for agents started by the Workflow runtime, nor what an agent loses without the snapshot. The skill never changes settings.

## Resuming a run

The result carries `resumeArgs`, the args to pass back. Run the Workflow again with them:

- `deliverables` narrows to the ones still open, and keeps a merge that failed validation. A merge already on the target without its post-merge status is finished as validate-and-document, not redone.
- `notes` is `{ "E19": "owner instruction or answer" }`. Put the real answer there. Leaving the template text in place is rejected. Never put a secret (credential, token, key) in `notes`: set an environment variable and name it in `notes`. The workflow does not copy `notes` into the roadmap record, the docs stage, the review log or the committed report, but the spec and plan agents merge the answer into the committed spec and plan, so anything in `notes` can end up in the repository. It tells every agent that receives it not to write or quote a secret. A note that starts with `executor:` (any case) instructs only the executor: a spec and a plan already on the branch are reused as they are; without the prefix the spec and plan agents take the note into account.
- `overrideDonot`, `acceptRisks` and `acceptRedBaseline` are decisions of the person. Add them only when the person asked for them.

A resume skips the spec, plan and final reviews whose values are those of `run.json`, and reuses the recorded gate measurements when the target and the gates are unchanged and no recorded gate is red (a red prep is refused and the gates are measured). A run that measures before the discovery (explicit target and `repo`) reuses them only from the prep file in the git common dir; a record found only in `run.json` leaves its early step measuring every gate again. Here a red gate is any gate whose exit is not 0, including a tests gate with known failures. A run that reaches its final result commits the execution report on the target after the last prep write, so the next run finds another head and measures: the reuse serves mainly the resume of a run that was interrupted before that report. The record does not cover the environment (`install`, `setup`, tool versions, scripts outside the repository): after such a change, delete the prep file before resuming.

## Diagnosing a stop

When a run returns anything but `done`, or dies without a result, summarize it with one command instead of reading transcripts (`<dir>` is the base directory of this skill):

`node "<dir>/scripts/verify-run.mjs" explain [--root <transcripts>] [--cwd <folder>] [--session <sid>] [--run <wf_id>]`

- `--root`: the transcript folder; default `$CLAUDE_CONFIG_DIR/projects`, else `~/.claude/projects`.
- `--cwd`: the folder the session ran in, which names its project folder; default the current directory.
- `--session`: default the newest session of that project folder with a Workflow run or a subagent, so a session that only asks is skipped.
- `--run`: default the latest run launched in the session.

It prints one JSON line:

- `run`: session id (`sid`), run id, workflow name, launch and end times, minutes and number of agents.
- `phase`: phase and label of the last agent the journal started.
- `cause`: its `kind` is `result` (the run returned: status, failure classes, operator actions and error), `ended` (an end notification without a readable result: its status), `no-end` (no notification: the run or the session died) or `agent-mode`. With `truncated` true, the harness had cut a long result: only what was whole in the kept part is shown, so empty lists may be incomplete.
- `open`: agents started and never finished.
- `longest`: the longest agents, with minutes and requests.
- `timeouts`: Bash commands cut by timeout, in the main session (`main`) and in the agents.
- `digest`: signature of the line.

Lists are capped and the line stays under 8000 characters; paths and private names appear as `<redacted>`. A bad argument or nothing found exits 2 with an `error` field.

For a stop in Agent mode, run the same `explain` without `--run`: it summarizes the subagents of the session.

The session that watched the run does not read transcripts, journals or files under `subagents/`. Resume from a clean session only when no authorization question (SKILL.md step 6, item 1) is pending, or once the person's answer is in the resume args: `authorizeExternal` never comes from a summary. The source of the resume is the committed report, or, when `reportPath` is null, the short items of "Authorizing external effects", item 3. The `explain` output is diagnosis only, never a source of args.

Right after a plugin update, a stop with "null preflight agent" (action `preflight:other`) or "the do-not check returned nothing" (a discovery error), or a run rejected in the Preflight phase, may mean that the session has not loaded the new agents: run `/reload-plugins` or restart the session before running again.

## Without the interface (claude -p)

The default permission mode is the supported one; `bypassPermissions` is not the default and is never needed. Without an approval dialog, grant the launch by a rule in `.claude/settings.local.json` (`permissions.allow`: `Workflow(productivity-tools:release-workflow)`, shown by the preflight warning; the person adds it, never the skill) or on the command line:

`CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS=0 claude -p "<request>" --permission-mode acceptEdits --add-dir "<wtRoot>" --allowedTools "Bash(git:*)" "Bash(node:*)" "Workflow(productivity-tools:release-workflow)"`

`Bash(git:*)` and `Bash(node:*)` stay required. `--add-dir "<wtRoot>"` (the sibling `<repo>-wt` folder) is required too, and the folder must exist before the command starts (create it first; a folder created during the session stays denied): under `acceptEdits` the workflow's agents are denied there otherwise; no bypass. The variable keeps `-p` from ending while the workflow runs. The preflight cannot see how permissions are granted, and a headless run cannot answer its stop: the request must state how permissions are granted (it is passed to preflight as `--declare-permissions`), or the stop ends the run. Pass `--declare-permissions "<how, in your words>"` to it, and it echoes the text in `permissionsDeclared`. The text is kept in the git common dir, so the next runs need no flag for 7 days: another repository, platform or Claude configuration folder, a rule or folder missing that was not missing then, or a file that is unreadable or edited voids it with a warning, and `--forget-permissions` drops it (config.md). There is no launch by `scriptPath`: when launching by name fails, the skill reports the literal error and stops (SKILL.md step 4). It was not measured whether a workflow launched by path reaches its spec and plan child by name, and a whole script launched that way does not pass the approval dialog above 213.337 characters (value in `state.md`; "not measured" when unmeasured), so the supported path is the name. Launching by name has a hard runtime ceiling of 524.288 bytes (512 KiB) on disk for each file in `plugin.json` `workflows`, `workflow/roadmap-release.js` among them (where CRLF adds 1 byte per line on Windows): above 512 KiB the workflow disappears from the plugin registry and launching by name fails with `'not found'`, which `preflight.mjs` blocks in `errors`.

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

Every command run through `capture.mjs run` keeps its output in `<absolute git-dir>/pt-evidence/<E>-T<n>/`, `<E>-gates/` or `<E>-load/`, outside the working tree and outside `docs/` (DEC-026). `capture.mjs run` deletes files older than 14 days. The CLEANUP of each deliverable runs `capture.mjs prune --task-prefix '<E>-'`, which also sweeps what is older than 14 days; `capture.mjs list` shows what is there. The post-merge gates write to `<E>merge-gates/`, which that prune leaves to the 14-day sweep, and the log path of a baseline reused from the prep may no longer exist (14-day sweep or removed integration worktree). After a reused post-merge measurement, the gate log paths are those of the branch's measure and may point to files the CLEANUP already pruned. The review diffs of this skill live in `${WT}/_tmp/`, not in `review/`. A worktree's folder disappears with the worktree. Reports cite only the path, the sha256 and the exit code, never the output. Runs started on 2.4.0 cannot be resumed with `resumeFromRunId` (DEC-028): launch again with a new `runToken`. A capture line the workflow refuses, or a gate left out of the measure, is read back by a script-runner with `capture.mjs line --nonce <n> --task <id>` without measuring the gates again; when the read-back fails too, its reason follows `; reread: ` in the reason of that gate. The read-back of a gate ends on a refusal of `line` carrying the nonce asked or on the first literal line with that nonce; every other failure (a copy that is not literal, an empty or missing answer) repeats, up to five tries.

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

### Levels

| Level | When | Ceremony |
|---|---|---|
| Light | Only docs and text, or up to 2 tasks | `productivity-tools:spec-author`, then `productivity-tools:plan-author`; short plan review; one `productivity-tools:implementer`; whole-card review by `productivity-tools:final-reviewer` (`Mode: review, lens: all`); gates |
| Standard | 3 tasks | `productivity-tools:spec-author`; `productivity-tools:plan-author` with `model: sonnet` in the call; plan review; one `productivity-tools:implementer`; whole-card review by `productivity-tools:final-reviewer` (`Mode: review, lens: all`); up to 1 fix round; gates |
| Heavy | Sensitive path, external effect, deletion of data or evidence, or 4 tasks or more | Standard, plus `productivity-tools:task-reviewer` per task; with an external effect, the whole-card review is two calls instead of `lens: all`: `lens: correctness` and `lens: security` |
| Release | Every release candidate; not a card level | `productivity-tools:final-reviewer` on opus with high effort, `Mode: review, lens: all` over the whole candidate, then `Mode: verify` on the blocking findings; the full test gate on the candidate |

In every level, `productivity-tools:spec-author` runs with the agent default (opus, medium effort) and no agent reviews the spec. `productivity-tools:implementer` takes the model and effort of the task's route in the plan, and `productivity-tools:task-reviewer` runs on opus. In Light, `productivity-tools:plan-author` also runs on opus with medium effort, after `productivity-tools:spec-author`, never alongside it.

The whole-card review runs on opus with high effort in every level. Lowering it in Light needs a measurement and the person's decision.

The plan review is a read-only review of the plan against the spec and the card, through the Agent tool with `subagent_type` `productivity-tools:workflow-reviewer`, with `model: opus` and `effort: medium` in the call (the agent fixes neither). Its prompt names the files it checks: the spec, the card, the roadmap's `decisions.md` and the project's rules file, for the test commands (the agent does not load `CLAUDE.md`).

Classify in this order and stop at the first rule that matches:

1. A sensitive path, an external effect (an entry in the spec's `externalEffects`; see Authorizing external effects), deletion of data or evidence, or 4 tasks or more: Heavy.
2. Only docs and text: Light.
3. Up to 2 tasks: Light. 3 tasks: Standard.

Decide on the spec, counting the card's pieces (or the spec's scope blocks, when it divides them) as tasks, and check again after the plan against its task count. During a card the level only goes up (more tasks, or a new sensitive path), never down.

Sensitive paths are these categories, with files of this plugin as examples: workflow scripts (`roadmap-release.js`, `coordinator.js` and every file split from them), agent definitions (`agents/*.md`), `SKILL.md` and `operator.md`, guard and evidence scripts (`capture.mjs`, `pre-merge.mjs`, `plan-tool.mjs`, `test-extract.mjs`), embedded libs, authorization, external effects, deletion or `prune`, and state records.

The orchestrator writes `Level: <level> (<reason>)`, translated into the roadmap's language, in the card body when it classifies, and updates it when the level goes up. When the card sits in a versioned strategy that changes only by approved revision, the orchestrator records the level as a roadmap log line through the `roadmap.mjs` CLI of the roadmap-tracker, and the line enters the card in the next approved revision; outside such a revision it never edits the strategy.

### Rules for every level

- Each role runs on its plugin agent through the Agent tool, never `general-purpose`.
- The implementer's prompt carries the capture line in the Workflow's format: `CAPTURE: node "<scripts>/capture.mjs" run --nonce <E>:T<n>:<k> --task <E>-T<n> --cwd <wt> --brief -- <command>`. It records the red and green pair that `pre-merge.mjs` reads with the `<E>:` prefix.
- The orchestrator runs the gates itself with the Bash tool, in the background, one at a time, as in step 3. An agent comes in only when a gate fails.
- A roadmap record is one call of the `roadmap.mjs` CLI of the roadmap-tracker, with no agent.
- Decisions delegated to an agent run in the background and, when independent of each other, in a single call per phase. An agent or delegate never answers an authorization of an external effect: only the person does (see "Authorizing external effects").
- The orchestrating session starts fresh at each phase, with the state in the roadmap files.
- Every level keeps the plan review and the whole-card review.

### Two-card pipeline

Optional. While the current card is in review, gates or merge, the next card does its spec, plan and implementation in its own worktree, only when neither their dependencies nor their files cross. A Heavy card runs alone. Gates still run one at a time, and the integration queue of steps 1 to 6 does not change. At the first sync conflict or rework, go back to one card at a time.

## Known limits

The spec and plan child receives the briefings built when the parent calls it. With more than one deliverable running, a merge that refreshes the baseline during another deliverable's spec or plan is not reflected in the "gates at the base of the target" line of those prompts.

A resume never uses the Workflow cache: the `runToken` of each preflight sits in the first agent call, so even with `resumeFromRunId` every stage runs again. Because the execution report is committed on the target after the last prep write, the resume after a final result measures the gates; the reuse below needs a target that did not move. Each stop for a person therefore costs, on the resume, the discovery, the preflight (reusing the recorded gate baseline when the target and gates are unchanged and no gate in it is red, or re-measuring every gate otherwise), the setup and the reading of the spec and the plan, before the work goes on where it stopped. With an explicit target (`args.targetBranch`, or `releaseBranch` in `release.config.json`) and `repo`, a `run` measures the gates before the discovery, unless the prep file in the git common dir (`run-record-prep-<gatesKey>.json`) matches the target head and the gates and no gate in it is red: then the early measure is skipped and the preflight reuses that record. A record found only in the `run.json` of a branch does not skip it: such a resume measures every gate again, and so does one whose prep is red, which is refused. If a record accepted by the early step is refused by the preflight and the stop repeats on the rerun, delete the `run-record-prep-*.json` file in the directory `git rev-parse --git-common-dir` prints, and the run measures again. A `releaseBranch` set only in `roadmap.config.json` does not turn on the early measure on the first run: it arrives through the discovery, which runs after the point where that measure is taken. To measure before the discovery, pass `targetBranch` in args or set `releaseBranch` in `release.config.json`. When the final result still has deliverables to resume, its `resumeArgs` carry `targetBranch` (the target already resolved), so a `run` resumed with those `resumeArgs` and `repo` turns on the early measure even when the first run did not, and measures every gate again unless that prep file fits. The `resumeArgs` of the `unfinished-merge` stop and the `resumeWith` of the operator actions are built from the args the run received and carry `targetBranch` only if it was already in them. The same holds for the `resumeArgs` of the other stops before the final result: an invalid early measure, a `dry-run` or an empty selection, a token budget below the minimum, a preflight failure, and an invalid or red baseline. Nothing is measured early, and the run works as described above, when the target branch does not exist, its worktree is not the run's own `_integracao`, a git or setup command fails, a merge is in progress, the tree is dirty or the token budget is below the minimum. When the target is the `integrationBranch` without `allowIntegrationBranch`, the error of a run with the early measure on names the `<wtRoot>/_integracao` path and the `git worktree remove` command for it; the workflow does not remove it.

An external task runs in the deliverable worktree, before the merge, and leaves empty commits on the deliverable branch; the newest one decides what a resume does:

| Newest mark | Meaning | On resume |
|---|---|---|
| `E<n> T<m> launching` | Written before the implementer starts; no conclusion was recorded (a crash, or the implementer returned BLOCKED or nothing). | Stops with a `human-input` action, runs nothing and writes nothing on the branch (no review log). |
| `E<n> T<m> started` | Written by the implementer itself right before the effect (after any code, test or lock need, so a BLOCKED for a lock writes nothing): the effect may have started. If a resume replays every earlier step from the cache (for example the same `runToken`), the implementer finds this mark newer than `launching` and returns NEEDS_HUMAN at once; the run then writes the `awaiting person (effect unknown)` mark. | Same stop as `launching`. |
| `E<n> T<m> awaiting person (effect unknown): ...` | The implementer reported NEEDS_HUMAN; that report does not establish whether the effect started. A branch from an earlier version may show `awaiting person: external effect did not complete`, read the same way. | Same stop, except for a subject that starts with the next row's. |
| `E<n> T<m> awaiting person (effect unknown): ran and failed` | A person checked: the effect ran and failed. The person records it with an empty commit with exactly this subject. | Held until `authorizeExternal` carries `E<n>:T<m>@<fingerprint>#<sha>`, which the `authorize-external` action asks for (`<sha>` is the first 12 characters of this commit). With that item the task is launched once more. A reader that knows nothing of new runs reads the mark as effect unknown and stops. |
| `E<n> T<m>: external effect completed` | The implementer reported it done, or a person said so. | Counts as done, is recorded in `externalRun`, and goes to review. |
| `E<n> T<m>: external effect not applicable` | The implementer reported DONE with an effect that does not apply: it did not run it. | Closes the launch without counting the effect as done: no `externalRun` entry, the task goes to review and is not launched again. |
| `E<n> T<m> awaiting person (effect may have run): ...` | A fix round stopped for a person. | The implementer is not launched again; reviews run and fixes get no authorization. |
| `E<n> T<m> awaiting person: confirmed not run` | A person checked and the effect did not happen. | Its `externalRun` entry is dropped and it runs again under the normal authorization rules. |

After that stop, check whether the effect happened, then add an empty commit: `E<n> T<m>: external effect completed` if it did, `E<n> T<m> awaiting person: confirmed not run` if it did not, `E<n> T<m> awaiting person (effect unknown): ran and failed` if it ran and failed. Without one of those commits the run stops there again. The marks are read by the start of the subject, with the whole `E<n> T<m>` prefix: a subject that starts with `E<n> T<m>: external effect completed` closes the task even with text after it, such as the `, clears the awaiting-person mark` suffix the workflow writes. A subject that does not start with one of these marks, with the whole `E<n> T<m>` prefix included, is not a mark.

**A new run after a failure.** The ran-and-failed mark authorizes nothing by itself. The workflow asks for the item of that mark, and only the person's yes adds it. The bare `E<n>:T<m>` or `E<n>:T<m>@<fingerprint>` never allows a new run, and an item with `#<sha>` never allows a first run. The `#<sha>` item is good for one launch: once the launch mark is written, no `resumeWith` and no `resumeArgs` of that run carries it (the report still lists it among the authorizations the run was given), and `externalRun` records the status as `ran, failed, rerun authorized (<sha>): <status>`. If that run dies without a result, do not pass the item again. A progress read without a readable sha leaves the task as an open launch, with the stop above. A replan changes the fingerprint, so an item bound to the old one stops matching and is asked again. When the new run returns BLOCKED, its launch stays open: add `confirmed not run` only if nothing happened in that new run (the task then runs under the item without `#` that already authorized it, or the workflow asks for one), or the ran-and-failed commit again, which asks for a new item with the new sha.

`externalRun` is written to the review log (section "External effects run"), including when a review rejects the task (`reviewed: false`), and read back on resume, so the report does not ask again for what already ran. Effects of acceptance evidence run after the last branch log, so they are committed to the log on the target right after the merge.

Two limits are left as they are, with no code change:

- A mark list can come out empty when the history is misread: the task then counts as done and merges with `externalRun` empty, so check its commits by hand. It comes from the same reading of the history that `done` already trusts, and a second reader of that history would cost more than it protects. An external task committed on a branch from before the launch mark existed has no mark at all and also counts as done.
- A crash between the merge and that commit on the target loses the evidence entries: an authorization request an implementer returned earlier can come back in the report as open. The workflow does not repeat the effect, but a person could run the command by hand, so check the deliverable's evidence first.
