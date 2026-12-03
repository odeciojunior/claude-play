# § 6. Measurement

**When:** a paid run, a cost or a measurement milestone.

1. `files.measurements` is `null` → do not create the file silently. Ask whether to enable it; on yes, set `files.measurements` in the config, create the file (`formats.md § 7`) and add the "paid run or measurement" row to the README table (`formats.md § 8`). On no, log the event only.
2. `node "${CLAUDE_SKILL_DIR}/scripts/roadmap.mjs" measurement "<folder>" --deliverable <E<n>|-> --kind <run|cost|milestone> --detail "<what and where it came from>" --evidence <report path or URL>` appends the `measurements.md` row (columns and cell rules: `formats.md § 7`) and its log row. `--recorded`, `--billed` (separate columns) and `--status` are optional: leave out a value nobody supplied (it is written `-`), never an estimate. Values exactly as supplied, with their unit.
3. Targets in the strategy's "Metrics and targets" change only in a revision (§ 9).
