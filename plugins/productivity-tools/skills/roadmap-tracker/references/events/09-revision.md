# § 9. End of piece or phase (revision)

**When:** a piece or phase ends, the checker warns `contradiction-unabsorbed`, a requirement awaits a card, or the user asks. This file is the whole revision procedure (SKILL.md Step 6 points here). Strategy layout, version anchor, changelog and version history: `formats.md § 5`.

## Review before proposing

- In-force decisions with a filled Contradicts not yet cited by the strategy.
- In-force decisions of Origin `executor` with Contradicts `-`, ratified since the last strategy version and not yet cited by it: list them in `Absorbs`.
- Decisions of Origin `executor`, Status `vocab.decisionPending`, that the proposal would absorb or cite.
- Requirements with `needs-clarification` or `req-card-asymmetry`.
- Phase exit criteria: met? Next phase entry criteria: met?
- Assumptions whose "re-validate when" condition has fired.
- Open questions (the `E<n>:`-prefixed ones and the global ones) whose pending item or `BLQ` was closed or answered: remove them or mark them answered, citing the `DEC`; also stale citations of retired `BLQ-n`.
- Risks that materialized or vanished; critical-path changes.
- "Where we are": what `state.md` and `critical-path.md` now say.

## 1. Propose (in the conversation, not in a file)

New version: minor bump (`1.0` → `1.1`) unless the user wants a major one for a changed objective or phases. Nothing to change → say so and write nothing (the user may still ask for a revision).

```
Strategy v<N> -> v<N+1> (proposed, not written)
Absorbs: DEC-…
Ratify first: DEC-… (executor, pending)
Sections: <section>: <one-line change>   (one line each)
Cards: <E<n>>: <pieces / acceptance / reqs / priority change>
Requirements: <REQ-…>: <coverage change>
Unchanged: everything else
Approve?
```

A pending executor decision goes only in `Ratify first`, never in `Absorbs`; omit that line when there is none.

## 2. Approval

Ask (AskUserQuestion when available). Until the user approves, write nothing to the strategy. Not approved or unanswered: the proposal lives only in the conversation plus one pending item, `node "${CLAUDE_SKILL_DIR}/scripts/roadmap.mjs" add-pending "<folder>" --owner user --text "approve strategy v<N+1> (absorbs DEC-…)"`; nothing else is written and the warning stays (the run may end with it). A later run (after compaction or in a new session) regenerates the proposal from the `DEC` rows that item names and the review list above.

A pre-approval given by a caller or an orchestrator (an autonomy policy, "the owner pre-approved") is not the user's approval: with no person present, write only the pending item and say so in the hand-back. When the event says `no questions`, never ask: write each unanswered question as a `pending` item `(user) <question>` and list them under `Pending for the user:` in the Step 7 hand-back.

The revision is not approved while an executor decision it cites is pending. The user first ratifies each one, `node "${CLAUDE_SKILL_DIR}/scripts/roadmap.mjs" ratify "<folder>" DEC-NNN [...]` (§ 18), and it moves to `Absorbs` in the approved proposal. Or the user rejects it per § 18 (`reject DEC-NNN --decision "<the owner's decision>"`; `--decision` is required): it leaves the proposal, which is redone. `reject` writes Contradicts `-`: classify the new row as § 1 (Decision) step 1 does (edit the cell); it joins the redone proposal only when that cell is filled.

With no person present, or with `no questions`, nothing is ratified. While such a decision is pending, the approval item leaves its ID out and reads `approve strategy v<N+1> (absorbs DEC-…) after the pending ratify items`: `ratify` removes every pending item citing only decisions it ratifies, so one naming it would vanish unapproved. Add its `ratify DEC-NNN: …` item (§ 18 step 3) only if missing.

## 3. On approval, in this order

1. Strategy, written only after any `ratify` (§ 2): `version` anchor (`<!-- roadmap:version <N+1> <date> -->`) and title; changelog entry (newest first) listing the absorbed `DEC`; changed sections, citing each absorbed `DEC` where it applies; "Where we are" regenerated from `state.md` and `critical-path.md`; version-history row.
2. What the revision moved: `state.md` panel rows for new or dropped cards, `requirements.md`, `critical-path.md`, the `state.md` header line.
3. Remove the approval pending item: `node "${CLAUDE_SKILL_DIR}/scripts/roadmap.mjs" drop-pending "<folder>" --match "approve strategy v<N+1>"` (it writes its own log row).
4. `node "${CLAUDE_SKILL_DIR}/scripts/roadmap.mjs" log "<folder>" --deliverable - --what "strategy v<N+1>: absorbs DEC-…" --evidence <strategy path>`, then the checker (SKILL.md Step 5).

## Rejected

The user may change the decision instead: that is a new decision (§ 1) superseding the old one.
