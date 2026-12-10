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

## `isUnfinished`

```js
// A merge on the target without a post-merge status means an interrupted run: validation and docs are still missing.
```

## `unfinishedOutside`

```js
// Interrupted merges the selection leaves out: anything merged after them would be measured on an unvalidated target.
```

## `stripStatusNote`

```js
// Panel Status cell, same rules as parseStatus of the roadmap checker: segments split by ";", each "[label:] status[ (note)]".
```

## `cardStatus`

```js
// The single status this workflow acts on. Finished when the code segment (or the only, unlabelled status) is integrated or
// on-branch, even with acceptance still blocked; otherwise blocked if any segment is; otherwise the first open segment.
```

## `onTargetEffective`

```js
// The script does not trust the discovery agent's onTarget for partial or unfinished rows: the ancestor rules only hold
// when the single status (see cardStatus) is an integrated or on-branch word; a merge found in the history always holds.
```

## `why`

```js
  // With explain, each missing dependency carries why it is missing.
```

## `roots`

```js
  // A dependency cycle among cards still open is an error under every selector.
```

## `nameKey`

```js
// def = { name, kind: 'exit'|'tests', invariant?, ignoreFailuresWhenChanged?: { paths, failurePrefix } }; result = { name, ran, exit, total, skipped, failedNames }; baseline = map name -> result
// A test name without its file prefix (path/of/file.test.mjs::name): the extractor and the agent may differ in it.
// ---- gates: generic measurement and baseline comparison
```

## `if (g && g.ran === false) return { name: def.name,`

```js
  // ran=false (the command could not run, so there is no capture line): kept as reported, with exit -1 when the agent gave none.
```

## `captureRejection`

```js
// Why gateFromCapture gives no result (null when it gives one): the same checks over the same data.
```

## `capturedMeasure`

```js
// gateWhy (gate name -> why it stayed out of gates) is always the script's, never the agent's.
```

## `fullSha`

```js
// A headSha only counts as a reference when it is a full SHA (a copy error from the model yields a wrong length).
```

## `normSha`

```js
// An agent may copy a SHA with a trailing newline or in uppercase; compare it trimmed and lowercase.
```

## `fullRef`

```js
// A SHA an agent returns as a reference: the normalized full SHA, or null.
```

## `validEvidence`

```js
// Evidence measure: clean, at a full SHA matching exp (when given), and the state preparation ok when it is required.
```

## `isRedBaseline`

```js
// Baseline red: an exit gate failing, a tests gate with no tests (or incoherent), or a violated invariant.
```

## `zeroTestGates`

```js
// Tests gates that measured no tests: gatePasses fails them at total 0, so accepting a red baseline cannot help.
```

## `matchEvidence`

```js
// Issue = { severity, category?, description, file?, blq? }
// The result of an evidence row, by id or position; the trimmed command must always be the one the plan binds.
// ---- reviews, acceptance evidence and resume
```

## `closedBlockers`

```js
// BLQ ids cited by a blocked tag of the card that the roadmap no longer registers (closed): no run until the tag changes.
```

## `lastContiguousDone`

```js
// Highest k such that tasks 1..k are all committed; a gap is where the run resumes.
```

## `resumeAction`

```js
// An interrupted merge always finishes first, even under force: new deliverables must keep waiting for it.
```

## `restrictedRound`

```js
// Restricted: every open finding has an id; after a spec fix there may be none.
```

## `taskIssues`

```js
// Restricted: new findings and open ones no verdict closed.
```

## `implModel`

```js
// The route of the plan/1 emit (recalculated from the score, checked against the emitted one) drives the implementer model and effort; the task reviewer is opus by default.
```

## `criteriaOpen`

```js
// Criteria left open for a human: a human/blocked tag or any human/blocked plan row opens it, even next to a test row.
// Plan rows that match no card criterion are walked too.
```

## `briefing`

```js
// ctx = { base, envFacts, baseline, E, wt, planPath, specPath, start, locks[], round?, prev? }
```

## `externalNote`

```js
// mark = { E, target }: the implementer guard of a launch, right before the effect; it is the first live call when a resume replayed every call before it.
```

## `noFiles`

```js
// A task whose plan says it changes no file and makes no commit (noCommit, checked by the plan review, and an empty files list)
// makes no commit of its own: only marks may be in its review range. An empty list alone may be a reading failure.
```

## `tailOf`

```js
// Failures show at the end of the output, so a long output keeps its tail.
```

## `captureLine`

```js
// The capture.mjs line copied into a check output, or null.
```

## `needsDeltaReview`

```js
// Delta of the target brought in by a late sync: only docs or roadmap files need no review. An empty delta needs none.
// ---- merge stage helpers
```

## `measureProblems`

```js
// Why a measure does not count, naming the offending gate; empty when valid.
```

## `gateGroups`

```js
// Gates that share the same lock set are measured by one agent that holds those locks; the unlocked group comes first.
```

## `integrityHardAlerts`

```js
// integ = { deletedTests, removedAsserts, skipsAdded, prodChanged, assertsAdded }; removedAsserts -1 means unmeasured.
```

## `integrityNetOfDeclared`

```js
// The measure without the deleted test files in covered (exact strings only); every other figure stays.
```

## `integrityAckMatches`

```js
// The operator's acknowledgement covers one deliverable at one exact merge SHA, never a prefix or another merge.
```

## `mergeParentsOk`

```js
// A merge counts only if its first parent is the pre-merge target and its second parent is the validated branch head.
```

## `withoutApprove`

```js
// Resume args as shown to the report agent: the config is long and already known to the caller.
// approveRulings and parallelOk are typed by the person: they never go back in resume args.
```

## `postMergeFixes`

```js
// Commits of other deliverables are theirs to review; everything else after the merge counts, whatever its subject.
```

## `planFingerprint`

```js
// Deterministic 32-bit FNV-1a; 8 hex digits. With a planBlob that looks like a git object id (40-64 hex) the hash depends only on it (the agent
// retranscribes the task fields on each run). Without a valid blob it falls back to the tasks (n, trimmed title, sorted files, external, externalDedupe).
```

## `evidenceHolds`

```js
// Acceptance-evidence rows that run a command are held like external tasks: a missing flag counts as external.
// One item per criterion ("<E>:<ac>", bound to the plan): it covers every external row of that criterion in the plan file.
```

## `testFirstGap`

```js
// A test-first task must report a failing check, then the same check passing.
// With cap.noncePrefix a pair counts only as capture lines that check out (prefix, digest) of the same cmdDigest, red first.
```

## `humanKey`

```js
// The mark added by annotateAuthorizedHuman is not part of an item's identity.
```

## `rebindCommitted`

```js
// Committed tasks keep their authorization of the starting plan.
```

## `missingFrom`

```js
// Items not yet in the list, by key, also dropping repeats among the new items.
```

## `dropConsumedNotes`

```js
// Notes a plan agent already read leave the resume args, so a resume does not adjust the plan again; a template waiting for an answer stays.
```

## `fitCell`

```js
// Collapses spaces (like the CLI) and returns the whole text when it fits in `room`; else cuts at the last word that fits and
// appends the suffix naming the committed file with the full text. `cut` is the original text when something was cut.
```

## `fitEvidence`

```js
// References kept in the order given while the CLI join (backticks and ", ") fits in `max`.
```

## `cliCmd`

```js
// `folder` goes through shq; `args` are already shell-quoted.
```

## `phrases`

```js
// Short texts of the record, two languages (same rule as the CLI: language starting with "pt" is Portuguese).
```

## `what`

```js
      // The CLI log line is "<BLQ-n> opened: <what>" and "Unblocks when" gets "; restores <E> to <word>" appended.
```

## `text`

```js
    // One more character: the CLI adds a final period when the text has none.
```

## `cliVerb`

```js
// CLI verb of a command `node "<cli>" <verb> ...`; the cli path may contain spaces.
```

## `checkerOf`

```js
// { errors, errorCodes } of the checker in a read-back; null without a read-back or a numeric errors.
```

## `checkerFailure`

```js
// Failure of a checker against the baseline, or '': only a higher count or a code outside it is new (a cut code list: the count and the visible codes); no baseline: any error.
```

## `recordVerdict`

```js
// Verdict of a record from the raw outputs only: never reads statusWritten, details or any sentence of the agent.
```

## `runs`

```js
  // The git add/commit asked after the list are not runs of it; a run names its command by n (a model abbreviates long echoes), by its text only without n.
```

## `holdIds`

```js
  // holdIds: decisions that can hold dependents. An existing: true answer holds only while the reread lists it as pending; without a readable list it holds.
```

## `parseDecision`

```js
// Decision text of the spec: a final "Alcance: local." / "Scope: local." sentence or a trailing "(local)", "(contract)" or "(scope: local)" sets the scope; anything else is contrato.
```

## `runDone`

```js
// A run of the record agent that counts as done: exit 0 and the JSON of the CLI without errors.
```

## `commandsLeft`

```js
// Commands of `all` (in order) that have no done run in `runs`: the only ones a second docs round repeats.
```

## `artifactPaths`

```js
// Paths of the artifacts of one deliverable (DEC-026): docs/plans/<roadmap slug>-<E>/.
```

## `signedKey`

```js
// The signed output of run-record key: the key without its digest, or why the copy cannot be trusted.
```

## `pluginRootOf`

```js
// Plugin root from the tracker CLI path (accepts \ and /); null when the path lacks the tracker suffix.
```

## `rulingDecisions`

```js
// Decisions to record, from the spec rulings only: the shape recordCommands takes from parseDecision, plus the discarded alternative.
```

## `encArg`

```js
// A payload for verify-run.mjs in ONE argument: the payload plus its digest as encodeURIComponent(JSON), with !'()* also in %XX (no shell metacharacter left).
```

## `rereadMeasure`

```js
// A refused capture line, or a gate left out of the measure, is read back with capture.mjs line (no new measure, no lock); only capturedMeasure
// accepts it. A refusal of line carrying the nonce asked, or a literal line with that nonce, ends the tries of that gate.
```

## `if (!old && gateResult(seen, d.name).fallback) aft`

```js
        // An omitted gate has no counts of the agent to fall back on.
```

## `if (EARLY_ANSWERED && isOwnWorktree(r.integrationW`

```js
  // Anything but a measure of the own worktree with its envFacts counts as not measured: the preflight measures.
```

## `if ((disc.donot || []).length) {`

```js
// "Do not" items are a judgement, not code: one sonnet call, only when the roadmap has any.
```

## `holdUnconfirmed`

```js
// A failed or unconfirmed record of a contract ruling still holds the dependents.
```

## `RULE_GIT`

```js
// Rule lines shared by the full briefing (COMMON_BASE) and the slim one (COMMON_SLIM_BASE).
```

## `COMMON_SLIM_BASE`

```js
// Mechanical stages (gates, evidence, sync, merge, review log, merge records, report) decide nothing about the roadmap,
// decisions, scope or review categories: they get only the rules they act on.
```

## `recheck`

```js
// An accepted early measure is rechecked by script in place of the preflight; null: refused. Only a copy that does not check out is tried again.
```

## `PF_RUN`

```js
// After an early answer the preflight has nonces of its own: the line of the early measure never serves as its measure.
```

## `if (pre && MODE === 'run' && pre.recorded) pre.bas`

```js
// A rejected record: no baseline (stop). The early measure of a recheck is read back already.
```

## `snapshotBase`

```js
// B = baseline to measure against: the branch uses the snapshot taken at its last sync; post-merge uses the live BASE.
// ---------------------------------------------------------------- gates (numeric, judged by the script)
```

## `measuredGroup`

```js
// An invalid measure (null agent, dirty tree, wrong commit, exit and names disagreeing) is retried once and then counts as an infra failure, never as green.
```

## `NO_ASK`

```js
// Fixed clause of the prompts of the native spec and plan stages (E8): no stage ever asks.
```

## `OWNER_DEC`

```js
// Text of the decision action (spec and review stops).
```

## `pieceOf`

```js
// Last status word written per deliverable (segment "code" when the cell has labels), starting from the discovery.
```

## `recordStatus`

```js
// Records one status of deliverable E through the tracker CLI; the verdict is computed over raw outputs only.
// extra = { rulings?: spec rulings (the only source of recorded decisions), pending?, inflight?: { add|remove, note }, reason?, source? }.
```

## `base`

```js
    // The copy repeats (the group is idempotent by nonce, DEC-714): the SAME command up to 5 attempts, 1-2 haiku, 3-5 sonnet; a refusal signed by the script is final.
```

## `Cn`

```js
  // Briefing without the owner notes, for every stage that writes to a committed record (docs, review log, merge-fix).
```

## `Cs`

```js
  // Slim briefing for the mechanical stages (no owner notes: several write committed records).
```

## `noSpecEdit`

```js
  // Outside the spec and plan stages, an approved spec or plan is never edited for a finding.
```

## `Object.defineProperty(out, 'logPath', { value: () `

```js
  // Not enumerable: the blocked record, written later, logs its cut texts through them.
```

## `readPersistedLog`

```js
  // Human acts and accepted risks of an earlier run live only in the persisted files; resume reads them here.
```

## `if (FOREIGN && !authorized(FOREIGN_ITEM)) {`

```js
  // The target is checked out in the person's checkout: every stage commits, merges or resets there, so nothing runs without authorization.
```

## `sanitize`

```js
  // Clears uncommitted files left by an interrupted run; the patch is kept in _tmp.
```

## `integBroken = `the merge of ${E} is already on ${T`

```js
    // The merge is already on the target: whatever the failure kind, it stays unvalidated and later merges must stop.
```

## `persistMergeEffects`

```js
  // Evidence effects run after the last branch log: commit them on the target. Returns the head the next measure expects (null when not a full SHA).
```

## `postMerge`

```js
  // Post-merge gates (one reviewed fix), baseline refresh and docs. Runs inside the merge lock.
```

## `docPiece`

```js
    // Roadmap part of the docs stage: the exact CLI commands, assembled here; the verdict is computed over raw outputs.
```

## `docsMaybe`

```js
    // Human items marked as already run stay with the agent's judgment: it runs the assembled add-pending only for the ones that keep an open need.
```

## `mm`

```js
      // The roadmap read-back is code (verify-run read) and runs after the measurement program, so a dirtying measurement shows; only DOCS.measure still needs a model.
```

## `panelFailed`

```js
        // Second round: only the commands without a good result, plus set-status when the panel does not show the word.
```

## `closeOut`

```js
  // Closes the deliverable from the result of the merge block.
```

## `reviewFixesAfterMerge`

```js
  // Work committed on the target after the merge was never reviewed: review it on every re-run. Returns null when clear, or the broken result.
```

## `if (resumeAction(card, STATUSES) === 'finish-merge`

```js
  // A merge already on the target without a post-merge status: validate and document, do not redo the deliverable.
```

## `rl`

```js
    // The run that was interrupted held the human acts and accepted risks in memory: recompute them from the card tags and the persisted files.
```

## `integWt`

```js
      // out.brM is null on resume, so the count floor uses a baseline that already holds the merge: measure what the merge did to the tests.
```

## `covered`

```js
      // Deleted test files are discounted only through the line test-extract signs for this exact merge (declared in removedTests and verified).
```

## `closed`

```js
  // A BLQ closed on the roadmap while the card still tags a criterion blocked on it: only a revision (or reopening it) fixes that.
```

## `readKey`

```js
  // The key copied by the setup or the sync is checked; one that does not match is read again, up to twice, by the read alone.
  // ---------- Setup
```

## `if (setup.taskCommits > 0 && setup.nativeSpec !== `

```js
  // Previous-version task commits, no native spec: the person decides.
```

## `ST`

```js
  // E123: key vouches for head, target and version; the mode, note, beforeEvidence and authorization are checked here.
```

## `if (noteE && !(spec.reused === true && plan.reused`

```js
  // A note is consumed only when written into the spec or plan.
```

## `effectDone`

```js
  // Only this subject ends the wait: a re-run that commits and then fails is still waiting for the person.
  // ---------- Tasks (resumable)
```

## `rf`

```js
  // A task stopped for a person has commits but not its effect: it is a gap, so it runs again under the normal authorization rules.
  // The newest mark decides. An open launch or a may-have-run mark is never a gap to run again.
```

## `doubtful`

```js
  // In doubt whether an external effect happened: stop and ask, never repeat it. Only the person's commit reopens or closes the task.
```

## `out.error = `external task ${doubtful[0].n} was la`

```js
    // Nothing is written on the branch while the effect is in doubt (not even the review log): the open mark stays the newest commit for the person to judge.
```

## `lateExternal`

```js
  // A replan can declare external a task already committed: it will not run, but its commits must not go on without the person seeing them.
```

## `stopForPerson`

```js
  // An authorized external task that stopped for a person: nothing merges, and only a person can say the effect did not happen.
  // fromFix: the implementer reported the task done, so its effect may have run.
```

## `mark`

```js
    // Without this mark a resume finds the task's commits and takes it for done.
```

## `closeSubject`

```js
  // Written as soon as the implementer reports completion: a later review failure must not make a resume launch the effect again.
  // A local task has no effect to close: its wait ends with a neutral mark, never a completion.
```

## `if (resumed && (t.n < lastDone || awaitingPerson.s`

```js
    // A later task stopped for a person ran after this one passed its reviews, and its commits are not this task's scope.
```

## `authorizedExt`

```js
    // A task committed by an earlier run is never launched again, so its fixes do not get the effect either.
```

## `if (!RUN_TOKEN) return fail('infra', `task ${t.n}:`

```js
        // Without a run token the reads above may be the cached answers of a dead run, blind to its launch mark.
```

## `m`

```js
        // Durable proof that the effect may have started, written before it can start: without it the implementer does not run.
```

## `for (let a = 1; gap && a <= 2; a++) {`

```js
    // DEC-056: a pair the copy lost is read from the capture files; a copy that does not check out repeats once.
```

## `ctx1`

```js
    // Round 1 of both lenses goes out together, spec first (fixed order: the journal keys chain by dispatch). Both only read, and no fix starts before both are back.
```

## `again`

```js
      // After a spec fix, quality 1 saw code that changed: its round 1 runs again, restricted to the fix and its open findings. A null quality 1 leaves nothing to restrict to (quality1b, whole).
```

## `evHeld`

```js
  // Held before the final review: nothing past here is spent without authorization.
```

## `acExec`

```js
  // The value compared with the plan file is the value dispatched.
  // ---------- Gates on the branch (+ reviewed fix); every criterion is proved by a command that ran.
```

## `rs`

```js
      // Late sync: another deliverable landed after this branch's last sync.
```

## `if (FINISH.includes(id) && !r.ok && !integBroken) `

```js
      // An interrupted merge that did not finish validated (including a thrown error) stops every later merge.
```

## `canLog`

```js
            // The full text of a cut goes to the review log of the branch (the file persistLog writes), so the source names that real file.
```

## `for (const r of RESULTS) {`

```js
// Human acts are never recorded by the workflow: they go to the operator.
```

## `claims`

```js
// Final deterministic check: what the agents claimed is compared with git itself.
```

## `settleAuth`

```js
// Authorizations come back bound to the plan they were given for, and end with the delivery they covered.
```

## `truth`

```js
// The confirmed check gives the truth and the divergences; anything else is the null git truth agent.
```

## `recordSafe`

```js
// E146: what goes into a committed record. The known absolute roots become their mark (longest first, only on a path
// boundary); then a pt-evidence path is cut to the part relative to its git dir. Only strings change.
```

## `gateLogRefs`

```js
// E146: each measured gate log as a committed record cites it; one without a sha or outside pt-evidence is left out.
```

## `allPass`

```js
// removed: gate name -> verified removed tests.
```

## `totalOnlyGates`

```js
// Tests gates failing only by a lower total.
```

## `splitRefuted`

```js
// ---- issues and per-task prompts
```

## `missingHuman`

```js
// real: ids of the spec needsPerson items only; an id set by any other source never joins two items.
```

## `isPt`

```js
// ---- Roadmap record through the tracker CLI (E18): pure assembly of the exact commands and verdict over the CLI JSON.
```

## `parseCli`

```js
// JSON of the CLI (tool "roadmap") or null.
```

## `CMD_CAP`

```js
// Git Bash cuts bash -c at 8186 chars (wrapper ~500)
```

## `STEP`

```js
// ---------------------------------------------------------------- args and config
```

## `if (MODE === 'run' && !RUN_TOKEN && AUTH.items.som`

```js
// An authorized task is never launched without a run token: fail before paying for discovery, preflight and the plan.
```

## `DOCS`

```js
// docsStage: a string (instructions) or { instructions, measure (Node script printing {"ok":bool,"details":str}), paths (doc prefixes) }.
```

## `TEST_INTEGRITY_DEFAULT`

```js
// Test integrity: a Node script (argv[2] = target branch) printing JSON; config.testIntegrity replaces it, false turns it off.
```

## `makeLock`

```js
// ---------------------------------------------------------------- utilities
```

## `LOCK_ORDER`

```js
// One lock per configured name, "merge" always first. Locks are always taken in this fixed order, never the inverse.
```

## `STR`

```js
// ---------------------------------------------------------------- schemas
```

## `phase('Discovery')`

```js
// ---------------------------------------------------------------- discovery
```

## `runPrompt`

```js
// The prompt of a script-runner call: one command, run once, its exit and stdout back literal.
```

## `askRemoved`

```js
// A `test-extract removed` line: up to three tries of the same command; the first valid line, or a refusal carrying the nonce, ends it.
```

## `copyFits`

```js
// A copy above the limit never reaches the agent whole: refused before any JSON.parse.
```

## `readSeq`

```js
// Read-back of a record: verify-run.mjs read copied slice by slice; each envelope is confirmed by tool, command, nonce and digest, and the joined text is the buildRead output.
```

## `MIN_BUDGET`

```js
// ---- early baseline: with an explicit target and args.repo, a run measures the gates before paying for the discovery
```

## `gateNonce`

```js
// The nonce of the capture line of gate i (a gate name may hold spaces: capture takes only ^[A-Za-z0-9:._@-]{1,160}$) and its task.
```

## `byId`

```js
// ---------------------------------------------------------------- selection
```

## `blqIds`

```js
// ---------------------------------------------------------------- shared briefing
```

## `phase('Preflight')`

```js
// ---------------------------------------------------------------- preflight
```

## `foreignHold`

```js
// Unauthorized foreign checkout: no baseline.
```

## `integBroken`

```js
// ---------------------------------------------------------------- roadmap record (serialized on the target)
```

## `runDeliverable`

```js
// ============================================================================ one deliverable
```

## `reusedMeasure`

```js
  // E99/DEC-047: any doubt measures.
```

## `named`

```js
    // A criterion that a pending human entry already names (whole word, AC1 is not AC10) gets no second row.
```

## `if (!pluginRoot) return fail('infra',`

```js
  // ---------- Spec and plan: child workflow productivity-tools:release-specplan (release-specplan.js), the same agent calls in the journal of this run
```

## `planLocks`

```js
  // ---------- Sync + final review
```

## `syncAt`

```js
  // Sync with the last validated tip.
```

## `defs`

```js
    // One definition per row: two rows of one criterion each need their own capture.
```

## `found`

```js
    // The exit of a row is the one of its signed capture line, never the one the agent reports.
```

## `if (TARGET === INTEG) {`

```js
  // ---------- Merge + post-merge gates + docs (serialized)
```

## `safe`

```js
// ============================================================================ scheduling by dependencies
```

## `phase('Report')`

```js
// ============================================================================ report
```
