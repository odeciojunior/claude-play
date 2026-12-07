---
paths:
  - "tools/measure/**"
  - "tools/test-support/**"
  - "plugins/productivity-tools/skills/*/workflow/**"
---

# Measure Harness Rules

- **Directory isolation:** Always pass `--work` **outside** this repository (prevents dirtying the repo and stops sandboxed sessions from inheriting `claude-play`'s root `CLAUDE.md` and `.claude/rules/`). Any `--out` inside the repo must live under `tools/measure/out/` (gitignored; never commit session IDs, personal paths, or `private/` outputs).
- **Free tests vs. paid runs:** `node --test "tools/**/*.test.mjs"` is offline and free. Running `run-batch.mjs`, `run-baseline.mjs`, `run-trigger.mjs` or the one-off `sonda-*.mjs` probes invokes real `claude -p` calls that cost money — require explicit owner authorization, set `--max-budget-usd`, and use an isolated disposable `--config-dir` (never run paid batches against the user's real Claude config).
- **Model, transcripts & cost:** `run-batch.mjs` requires `--model`; a run whose model differs from it is marked `modelDivergence` without invalidating the attempt. Transcripts live in `private/transcripts/<k>/`, and the `SHA256SUMS` file sits at the root of the output folder (verify with `sha256sum -c SHA256SUMS` run inside it). `attempt.costUsd` and `cost.total` are the cost used for the caps; `counters.cost` covers only the roles.
- **Merge fault (E131):** `--variant parada-retomada --fault merge-after-review` pays three sessions: sandbox hooks refuse the merge in the first resume only. It requires `--max-budget-usd <parada>,<retomada>,<retomada2>`, taken from `nextPhaseBudgetsUsd` of `lote-gate.mjs --entregavel E131`, which requires the fault and budgets within the offered ones. Invalid runs include `parada-nao-parou` (phase 1 not stopped) and `gancho-nao-recusou` (no refusal in phase 2); `attempts[].e131` records whether the reuse fired.
- **Line endings & arm parity:** `.gitattributes` keeps `tools/measure/scenario/**` and `tools/measure/arms/**` LF (and the CRLF trigger fixture CRLF). `arms/*-atual.md` must match `roadmap-release.js` byte-for-byte or `checkpoint.mjs` marks the comparison inconclusive (`braço defasado`).
- **Spend guard:** `lote-gate.mjs` has a hard-coded `BATCHES` table, one entry per card (E53, E104, E121, E128, E131, E12). A new paid batch needs its entry with a test and an owner decision row (origin `dono`, `dono (delegado, opus)` or, for E12 only, `user`) naming the candidate SHA and the cap, before any spend; run the gate before every run and copy the budget it offers. The login token copy exists only for that card, and is deleted when the batch ends.
- **Sandbox port:** the generated sandbox's own test binds `127.0.0.1:48731`, and `node --test` runs files in parallel. Every test that runs a whole sandbox suite must call `serializeSandboxSuites()` from `tools/test-support/sandbox-port-lock.mjs` (a lock directory under `os.tmpdir()`), or it fails intermittently with `EADDRINUSE`, mostly on Windows. Do not change the sandbox test itself: it is part of the measured scenario.
