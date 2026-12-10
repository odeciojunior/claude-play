---
paths:
  - "plugins/productivity-tools/lib/**"
  - "plugins/productivity-tools/scripts/**"
  - "plugins/productivity-tools/skills/*/workflow/**"
---

# Productivity Workflows, Scripts, and Pure Libraries

- **Pure sources (DEC-058, `docs/plans/roadmap-evolucao-skills/decisions.md`):** Modules in `plugins/productivity-tools/lib/` (`roadmap-format.mjs`, `roadmap-edit.mjs`, `data-block.mjs`, `routing.mjs`, `plan-digest.mjs`, `external-auth.mjs`, `progress-state.mjs`, `release-shared.mjs`) must have zero imports and no Node/`fs`/env/clock APIs so they can be embedded verbatim. Utility scripts in `plugins/productivity-tools/scripts/`: `embed.mjs`, `spec-tool.mjs`, `plan-tool.mjs`, `review-package.mjs`, `run-record.mjs`, `capture.mjs`, `test-extract.mjs`, `pre-merge.mjs`, `git-bash.mjs`, `workflow-status.mjs`.
- **Embed sync:** After editing any embedded `lib/` module, regenerate and verify all 5 targets:
  `node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js`
  The optional marker attribute `comments="strip"` drops comment-only lines from the copy and rejects such a line inside a template literal; only the three `coordinator.js` markers use it.
- **Workflow agent dispatch (DEC-057, `docs/plans/roadmap-evolucao-skills/decisions.md`):** Registered workflow scripts must pass `agentType`, never `subagent_type` (`lint-plugin.mjs` fails on any occurrence).
- **Workflow size caps (LF chars; the first three are the binding ones, so measure before adding text):** `roadmap-release.js` <= `255,000` (at `236,713`, measured 2026-12-07) and its child `release-specplan.js` <= `120,000` (at `76,711`, measured 2026-12-07) (`skills/roadmap-release/workflow/size.test.mjs`); `coordinator.js` <= `95,000` (`skills/plan-coordinator/workflow/flow.test.mjs`), and it is at about `85,431` (about `9,600` chars of headroom, measured 2026-12-10): measure the headroom with `wc -m` after normalising CRLF before adding text. Looser caps that still run: `roadmap-release.js` <= `300,000` (DEC-003, headroom asserted `> 10,000` by DEC-034, both in `docs/plans/roadmap-pos-2-3-0/decisions.md`), `<= 286,500` (`skills/roadmap-release/workflow/discovery-slices.test.mjs`), `coordinator.js` <= `120,000`; the runtime launch ceiling is `524,288` bytes on disk. Raising a cap is the owner's decision.
- **Required tests:** Run `independence.test.mjs` (zero `superpowers` mentions anywhere in non-test plugin files), workflow `size.test.mjs` / `flow.test.mjs`, and `prose-budget.test.mjs`.
