---
paths:
  - "plugins/productivity-tools/lib/**"
  - "plugins/productivity-tools/scripts/**"
  - "plugins/productivity-tools/skills/*/workflow/**"
---

# Productivity Workflows, Scripts, and Pure Libraries

- **Pure sources (DEC-058):** Modules in `plugins/productivity-tools/lib/` (`roadmap-format.mjs`, `roadmap-edit.mjs`, `data-block.mjs`, `routing.mjs`, `plan-digest.mjs`, `external-auth.mjs`, `progress-state.mjs`, `release-shared.mjs`) must have zero imports and no Node/`fs`/env/clock APIs so they can be embedded verbatim. Utility scripts in `plugins/productivity-tools/scripts/`: `embed.mjs`, `spec-tool.mjs`, `plan-tool.mjs`, `review-package.mjs`, `run-record.mjs`, `capture.mjs`, `test-extract.mjs`.
- **Embed sync:** After editing any embedded `lib/` module, regenerate and verify all 5 targets:
  `node plugins/productivity-tools/scripts/embed.mjs --check plugins/productivity-tools/skills/roadmap-tracker/scripts/check-roadmap.mjs plugins/productivity-tools/skills/roadmap-release/workflow/roadmap-release.js plugins/productivity-tools/skills/plan-coordinator/workflow/coordinator.js plugins/productivity-tools/scripts/fixtures/plan-tool/workflow-copy.js plugins/productivity-tools/skills/roadmap-release/workflow/release-specplan.js`
- **Workflow agent dispatch (DEC-057):** Registered workflow scripts must pass `agentType`, never `subagent_type` (`lint-plugin.mjs` fails on any occurrence).
- **Workflow size caps (`size.test.mjs`):** `roadmap-release.js` <= `300,000` LF chars (DEC-003), with headroom asserted `> 10,000` so it stays below the `290,000` trigger (DEC-034); runtime launch ceiling is `524,288` bytes in disk; `coordinator.js` <= `120,000` LF chars. Tighter budgets enforced by tests: `roadmap-release.js` <= `286,500` LF chars (`skills/roadmap-release/workflow/discovery-slices.test.mjs`) and `coordinator.js` <= `95,000` (`skills/plan-coordinator/workflow/flow.test.mjs`). Since the split of spec and plan (`size.test.mjs`): `roadmap-release.js` <= `255,000` LF chars and its child `release-specplan.js` <= `120,000`.
- **Required tests:** Run `independence.test.mjs` (zero `superpowers` mentions anywhere in non-test plugin files), workflow `size.test.mjs` / `flow.test.mjs`, and `prose-budget.test.mjs`.
