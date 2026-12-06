---
paths:
  - "plugins/productivity-tools/**"
---

# Productivity-tools plugin

Read the root `CLAUDE.md` and the other `.claude/rules/` files first. This rule only adds what trips up edits inside this plugin. It lives here and not in the plugin folder because a `CLAUDE.md` at a plugin root is not loaded for plugins (the lint warns about it).

## Map

- `skills/`: `deep-researcher`, `excalidraw-designer`, `mermaid-designer`, `report-analyzer`, `wsl-health-check`, `spec-writer`, `plan-writer`, `plan-coordinator`, `roadmap-planner`, `roadmap-tracker`, `roadmap-release` (started only by typing its command).
- `agents/`: `spec-author` and `plan-author` fix their model; every other agent gets it from the call. `workflow-step`, `workflow-reviewer` and `script-runner` load no project `CLAUDE.md`, so project rules reach them only through `config.projectContext`.
- `lib/`: pure modules copied verbatim into the generated script and workflow files between `// <embed ...>` markers. Edit the module, then run `scripts/embed.mjs`; `--check` only compares.
- `scripts/`: shared tools, each with its `.test.mjs` beside it. Skill scripts live in `skills/<skill>/scripts/`.
- `skills/roadmap-release/workflow/`: `roadmap-release.js` (parent) and `release-specplan.js` (child for spec and plan). Long comments live in `maintainer-notes.md`, keyed by function name. Tests load only the code between `// <pure>` markers (`load-pure.mjs`) and run the workflow on a simulated runtime (`fixtures/flow-exec.mjs`, `workflow-stub.mjs`): no paid calls.

## Pinned by tests

- **Size caps** (LF chars): see `.claude/rules/workflows-and-lib.md`. Measure before adding text; raising a cap is the owner's call.
- **Prompt wording:** tests pin exact lines (`prompts.test.mjs`, `flow.test.mjs`). Change a reviewer or fix prompt and `tools/measure/arms/*-atual.md` must change with it, byte for byte. The `key` command of the `sync` prompt sits alone on its last line because agents appended `run` to it when text followed it.
- **Contracts:** `split.test.mjs` pins the export list of `lib/release-shared.mjs` and the args and result keys passed to the child. A new field means updating the lists and the child together.
- **Copied output** is bounded (`MAX_COPY_BYTES` = `3500` and `SLICE_BYTES` = `3072` in `lib/plan-digest.mjs`) and sliced as xor-base64, because cheap models mangled `,` and newlines. Any new script an agent must copy needs the same slicing.
- **Approvals bind to the plugin version:** the final review approval and a `stale-evidence` stop record count only for the same version, so a version bump repeats the final review of a run in progress.
- **Whole-tree checks:** `scripts/encoding.test.mjs` reads every `.mjs`, `.js`, `.md`, `.json` and `.py` file of every plugin (valid UTF-8). `scripts/independence.test.mjs` reads every non-test file of `productivity-tools`, whatever the extension: it rejects the word `superpowers` (E13) and, outside the two-line `## Antigravity` note of the README, `agy`, `antigravity` and `run_workflow` (E103); it also requires the lint at 0 WARN. `scripts/copy-budget.test.mjs` reads every non-binary, non-test file of this plugin, skipping `fixtures` and `node_modules`, and requires the literal `3500` to appear exactly once, in `lib/plan-digest.mjs` (embedded copies of that module are stripped before counting). Keep this guidance out of the plugin folder for that reason.

## Tests

- The plugin's tests take about a minute (`node --test "plugins/productivity-tools/**/*.test.mjs"`); one workflow test file runs in well under a second.
- Every test that runs a whole sandbox suite calls `serializeSandboxSuites()` from `tools/test-support/sandbox-port-lock.mjs`, because the sandbox test binds port 48731 (details in `.claude/rules/measure.md`).
- On Windows, `core.autocrlf` adds `\r`: size and pinned-text tests normalize with `.replace(/\r\n/g, '\n')`, and new ones must too.
- A test that builds a git graph with `grafts` must not create a cycle: merge-base then depends on commit dates (see the `E131 C3` tests in `scripts/run-record.test.mjs`).

## Language

Release notes and reports are in Portuguese. Test names and code comments are in English, with the card and decision ids in test names (for example `E119 T4 R2`).
