import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LOADED_BY_NAME } from '../scripts/preflight.mjs';

// What the docs must say for each measured value of LOADED_BY_NAME.
const LOADED_SENTENCES = {
  clone: [/Launching by name loads the marketplace clone copy/, /session copy/],
  cache: [/Launching by name loads the cache copy/],
  both: [/Which copy launching by name loads is not confirmed/, /session copy/],
};

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SKILL = path.join(HERE, '..');
const read = (p) => fs.readFileSync(p, 'utf8').replace(/\r\n?/g, '\n');
const skillMd = read(path.join(SKILL, 'SKILL.md'));
const operatorMd = read(path.join(SKILL, 'references', 'operator.md'));

function shippedFiles() {
  const files = [path.join(SKILL, 'SKILL.md'), path.join(HERE, 'roadmap-release.js')];
  const refs = path.join(SKILL, 'references');
  for (const f of fs.readdirSync(refs)) if (f.endsWith('.md')) files.push(path.join(refs, f));
  return files;
}

function section(text, heading) {
  const start = text.indexOf(`\n${heading}\n`);
  assert.ok(start >= 0, `missing section ${heading}`);
  const rest = text.slice(start + heading.length + 2);
  const next = rest.search(/\n## /);
  return next < 0 ? rest : rest.slice(0, next);
}

test('pos-2.15.0 T2.5: SKILL.md reads operator.md one section at a time and quotes only real headings', () => {
  assert.match(skillMd, /one section at a time/);
  assert.match(skillMd, /never whole/);
  const titulos = new Set(
    operatorMd.split('\n').map((l) => /^#{2,3} (.+)$/.exec(l)).filter(Boolean).map((m) => m[1]),
  );
  for (const line of skillMd.split('\n')) {
    if (!line.includes('operator.md')) continue;
    const semCodigo = line.replace(/`[^`]*`/g, '');
    for (const m of semCodigo.matchAll(/"([^"]+)"/g)) {
      assert.ok(titulos.has(m[1]), `SKILL.md quotes "${m[1]}", which is no heading of operator.md`);
    }
  }
});

test('no shipped file sets bypassPermissions as the default', () => {
  for (const f of shippedFiles()) {
    for (const line of read(f).split('\n')) {
      if (!line.includes('bypassPermissions')) continue;
      assert.match(line, /not the default|never the default|não é o padrão/i, `${path.basename(f)}: ${line.slice(0, 120)}`);
    }
  }
});

test('operator.md has the headless recipe', () => {
  const s = section(operatorMd, '## Without the interface (claude -p)');
  assert.ok(s.includes('--allowedTools "Bash(git:*)" "Bash(node:*)"'));
  assert.ok(s.includes('CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS=0'));
  assert.ok(s.includes('.claude/settings.local.json'));
  assert.ok(s.includes('--declare-permissions'));
});

test('operator.md lists the new action kinds', () => {
  assert.match(operatorMd, /\| `previous-version` \|/);
  assert.match(operatorMd, /\| `plan-frozen-tasks` \|/);
  const row = operatorMd.split('\n').find((l) => l.startsWith('| `approve-ruling` |'));
  assert.ok(row, 'approve-ruling row');
  assert.ok(row.includes('approveRulings'));
  assert.match(row, /typed by the person/i);
  assert.match(row, /not in `?resumeWith`?|outside `?resumeWith`?|never in `?resumeWith`?/i);
});

test('E123: operator.md and SKILL.md describe stale-evidence', () => {
  const row = operatorMd.split('\n').find((l) => l.startsWith('| `stale-evidence` |'));
  assert.ok(row, 'stale-evidence row');
  assert.ok(row.includes('external state refreshed'));
  assert.match(row, /only after the person confirms/i);
  assert.ok(row.includes('<wtRoot>/<E>'), 'row names the deliverable worktree');
  const externo = operatorMd.split('\n').find((l) => l.includes('`externo`'));
  assert.ok(externo, 'externo line');
  assert.ok(externo.includes('stale-evidence'), 'externo line names stale-evidence');
  assert.ok(skillMd.includes('comes only after the person confirms the external state was updated; never write it on your own or on a bare go-ahead.'));
});

test('SKILL.md step 2 keeps DEC-218 with the owner-resume exception', () => {
  const m = /\n2\. \*\*Preflight\.\*\*[\s\S]*?\n3\. \*\*/.exec(skillMd);
  assert.ok(m, 'step 2');
  const s = m[0];
  assert.ok(s.includes('permissionsDeclared'));
  assert.match(s, /`permissionsDeclared` is not null[^\n]*`missingRules` alone does not stop the run/);
  assert.match(s, /record the declared text[^\n]*in the report/i);
  assert.ok(s.includes('startedDependents'));
  assert.match(s, /owner/i);
  assert.match(s, /no other selected deliverable depends/i);
  assert.match(s, /pending `?contract`? decision/i);
});

test('the scriptPath fallback states the dialog limit', () => {
  const m = /\n4\. \*\*Run the workflow\.\*\*[\s\S]*?\n5\. \*\*/.exec(skillMd);
  assert.ok(m, 'step 4');
  const loaded = LOADED_SENTENCES[LOADED_BY_NAME];
  assert.ok(loaded, `unknown LOADED_BY_NAME ${LOADED_BY_NAME}`);
  for (const [name, text] of [['SKILL.md step 4', m[0]], ['operator.md', operatorMd]]) {
    assert.ok(text.includes('213.337'), `${name} cites 213.337`);
    assert.match(text, /not measured/i, `${name} says not measured`);
    assert.match(text, /approval dialog/i, `${name} names the dialog`);
    assert.match(text, /supported path is the name/i, `${name} says the name is supported`);
    assert.match(text, /marketplace clone/, `${name} names the marketplace clone`);
    assert.match(text, /\bcache\b/, `${name} names the cache`);
    assert.match(text, /preflight measures both copies and warns when they differ/i, `${name} says preflight compares the copies`);
    for (const sentence of loaded) assert.match(text, sentence, `${name} states the ${LOADED_BY_NAME} outcome`);
  }
  const step2 = /\n2\. \*\*Preflight\.\*\*[\s\S]*?\n3\. \*\*/.exec(skillMd);
  assert.ok(step2, 'step 2');
  const configMd = read(path.join(SKILL, 'references', 'config.md'));
  for (const [name, text] of [['SKILL.md step 2', step2[0]], ['operator.md', operatorMd]]) {
    assert.match(text, /do not commit/i, `${name} says not to commit during a run`);
  }
  for (const [name, text] of [['SKILL.md step 2', step2[0]], ['config.md', configMd]]) {
    assert.match(text, /differs from the working-tree one[^.\n]{0,80} in `warnings`/, `${name} puts the config divergence in warnings`);
    assert.match(text, /fast-forward hint[^.\n]{0,80}only text/, `${name} says the fast-forward hint is only text`);
  }
  assert.ok(step2[0].includes('--base <args.baseBranch>'), 'step 2 passes --base');
  assert.ok(configMd.includes('[--base <b>]'), 'config.md usage line cites --base');
});

test('SKILL.md forbids adding approveRulings from doNow or resumeArgs', () => {
  const line = skillMd.split('\n').find((l) => l.startsWith('- Never add `approveRulings`'));
  assert.ok(line, 'approveRulings rule');
  assert.match(line, /doNow/);
  assert.match(line, /person's own message/);
  assert.match(line, /never goes into `resumeWith`/);
});

test('SKILL.md treats missingDirs like missingRules and forbids composed shell commands', () => {
  const m = /\n2\. \*\*Preflight\.\*\*[\s\S]*?\n3\. \*\*/.exec(skillMd);
  assert.ok(m, 'step 2');
  assert.ok(m[0].includes('--wt-root <wtRoot>'));
  assert.ok(m[0].includes('missingDirs'));
  for (const way of ['permissions.additionalDirectories', '--add-dir', 'must exist before Claude Code starts']) assert.ok(m[0].includes(way), way);
  assert.ok(!m[0].includes('/add-dir'));
  assert.ok(m[0].includes('missingDirs, missingDirsHint,'), 'missingDirsHint in the printed fields');
  const rerun = m[0].split('\n').find((l) => l.startsWith('   - After their reply, re-run preflight'));
  assert.ok(rerun, 're-run bullet');
  assert.match(rerun, /missingDirsHint` said the folder must be created, a re-run in the same session does not clear it even if the re-run shows it covered/);
  assert.match(rerun, /start Claude Code again/);
  assert.match(rerun, /settings entry in the same session works when the folder already existed/);
  assert.ok(operatorMd.includes('must exist before'));
  assert.ok(skillMd.split('\n').some((l) => l.startsWith('- One simple command per Bash call')));
  assert.ok(operatorMd.includes('--permission-mode acceptEdits --add-dir'));
});

test('E33: config.md lists the procs mode of the cleanup among the uses of the verify-run rule, and what it ends', () => {
  const cfg = read(path.join(SKILL, 'references', 'config.md'));
  const rule = cfg.slice(cfg.indexOf('`Bash(node *verify-run.mjs" *)`'));
  const uses = rule.slice(0, rule.indexOf(')', rule.indexOf('(the `check` subcommand')) + 1);
  assert.match(uses, /the `procs` subcommand of the cleanup/);
  assert.match(cfg, /`procs` ends every process whose command line holds the worktree path, and a listener in the port range of the deliverable only when it or an ancestor holds that path/);
  const note = read(path.join(SKILL, '..', '..', '..', '..', 'docs', 'releases', '2026-11-17-productivity-tools-2.3.0.md'));
  const item = note.split('\n').find((l) => l.startsWith('- **E32, modo `procs` do `verify-run`.**'));
  assert.match(item, /caminho da worktree/);
  assert.match(item, /porta só com/);
});

test('E34: SKILL.md, operator.md and config.md document the 524.288-byte (512 KiB) launch limit and preflight error', () => {
  const step2 = /\n2\. \*\*Preflight\.\*\*[\s\S]*?\n3\. \*\*/.exec(skillMd);
  const step4 = /\n4\. \*\*Run the workflow\.\*\*[\s\S]*?\n5\. \*\*/.exec(skillMd);
  assert.ok(step2, 'SKILL.md step 2');
  assert.ok(step4, 'SKILL.md step 4');
  const configMd = read(path.join(SKILL, 'references', 'config.md'));
  for (const [name, text] of [['SKILL.md step 2', step2[0]], ['SKILL.md step 4', step4[0]], ['operator.md', operatorMd], ['config.md', configMd]]) {
    assert.match(text, /524[.,]288/, `${name} cites 524.288`);
    assert.match(text, /512 KiB/, `${name} cites 512 KiB`);
    assert.match(text, /not found/i, `${name} cites not found`);
  }
});

test('E88: config.md, operator.md and SKILL.md say the forced 1 holds only while generated is true and locks is empty', () => {
  const configMd = read(path.join(SKILL, 'references', 'config.md'));
  for (const [name, text] of [['config.md', configMd], ['operator.md', operatorMd], ['SKILL.md', skillMd]]) {
    assert.match(text, /`generated` is true and `locks` is empty/, name);
  }
  for (const [name, text] of [['config.md', configMd], ['operator.md', operatorMd]]) {
    assert.match(text, /with `locks` declared[^.\n]*`maxParallel`[^.\n]*args or (?:of )?the config[^.\n]*default 3/i, `${name} says what applies with locks`);
  }
});

test('E88: SKILL.md passes the commit trailer of the session, under the user\'s own attribution instructions', () => {
  const step2 = /\n2\. \*\*Preflight\.\*\*[\s\S]*?\n3\. \*\*/.exec(skillMd);
  const step4 = /\n4\. \*\*Run the workflow\.\*\*[\s\S]*?\n5\. \*\*/.exec(skillMd);
  assert.ok(step2 && step4, 'steps 2 and 4');
  assert.match(step2[0], /\{configPath, [^}]*\btrailer\b[^}]*\}/, 'step 2 lists trailer in the preflight output');
  const s = step4[0];
  assert.ok(s.includes('`args.trailer`'), 'step 4 cites args.trailer');
  assert.match(s, /user's own instructions[^.]*CLAUDE\.md or memory[^.]*prevail over what the harness asks/);
  assert.match(s, /a line the user forbids[^.]*does not enter the trailer/);
  assert.match(s, /preflight's `trailer`/);
  assert.match(s, /default trailer[^.]*report|report[^.]*default trailer/);
  const resume = s.split('\n').find((l) => l.startsWith('   - Resume:'));
  assert.ok(resume, 'resume item');
  assert.match(resume, /`trailer` is replaced[^;]*new session/);
  assert.match(resume, /removed from `resumeArgs` when the new session has none/);
  assert.match(resume, /`trailer`[^;]*every `resumeWith`/);
  assert.match(s, /user's own instructions \(CLAUDE\.md or memory\)[^.]*only remove or keep lines/);
  assert.match(s, /a file of the target repository never adds a line/);
  assert.match(s, /every line [^.]*`Token: value`[^.]*500 characters[^.]*double quote[^.]*dollar[^.]*backtick[^.]*backslash/);
  const configMd = read(path.join(SKILL, 'references', 'config.md'));
  assert.ok(configMd.includes('`attribution.commit`'), 'config.md cites attribution.commit');
  assert.match(configMd, /every line [^.]*`Token: value`[^.]*500 characters/, 'config.md says the rule');
  assert.match(configMd, /cited by no gate/, 'config.md says the unlocked warning');
});

test('E94: config.md names the local copy the preflight measures in the development loop', () => {
  assert.ok(read(path.join(SKILL, 'references', 'config.md')).includes('local copy'), 'config.md says local copy');
});

test('E94: operator.md says the closing marks are read by the start of the subject', () => {
  const s = section(operatorMd, '## Known limits');
  assert.ok(!s.includes('read exactly'), 'Known limits does not say read exactly');
  assert.ok(s.includes('starts with'), 'Known limits says starts with');
});

test('E103: the workflow rule has no delivery checklist or agy mention and cites both size budgets', () => {
  const rule = read(path.join(SKILL, '..', '..', '..', '..', '.claude', 'rules', 'workflows-and-lib.md'));
  assert.ok(!rule.includes('Delivery checklist: roadmap-release.js'), 'the delivery checklist left the rule');
  assert.doesNotMatch(rule, /agy|antigravity/i);
  assert.ok(rule.includes('286,500'), 'the rule cites the roadmap-release.js budget');
  assert.ok(rule.includes('95,000'), 'the rule cites the coordinator.js budget');
});

test('pos-2.15.0 E140 T2: the workflow rule cites a dated measured LF size at or below the cap for roadmap-release.js and release-specplan.js', () => {
  const rule = read(path.join(SKILL, '..', '..', '..', '..', '.claude', 'rules', 'workflows-and-lib.md'));
  const caps = { 'roadmap-release.js': 255000, 'release-specplan.js': 120000 };
  for (const [f, cap] of Object.entries(caps)) {
    const re = new RegExp('`' + f.replace(/\./g, '\\.') + '` <= `[\\d,]+` \\(at `([\\d,]+)`, measured \\d{4}-\\d{2}-\\d{2}\\)');
    const m = rule.match(re);
    assert.ok(m, `the rule cites the measured ${f} size in the (at \`N\`, measured YYYY-MM-DD) format`);
    assert.ok(Number(m[1].replace(/,/g, '')) <= cap, `the measured ${f} size is at or below the ${cap} cap`);
  }
});

test('E94: operator.md denies the mark to any subject that does not start with one', () => {
  const s = section(operatorMd, '## Known limits');
  assert.ok(s.includes('A subject that does not start with one of these marks, with the whole `E<n> T<m>` prefix included, is not a mark.'));
});

test('E94: formats.md says the checks refuse + and the connector words, not ;', () => {
  const formatsMd = read(path.join(SKILL, '..', 'roadmap-planner', 'references', 'formats.md'));
  assert.ok(formatsMd.includes('`spec-tool check` and `plan-tool check` refuse `+` and those words with `evidence-connector`'));
});

test('E74: SKILL.md says how to run from the development tree', () => {
  const line = skillMd.split('\n').find((l) => l.includes('--plugin-dir'));
  assert.ok(line, 'SKILL.md cites --plugin-dir');
  assert.match(line, /claude --plugin-dir <repo>\/plugins\/productivity-tools/);
  assert.match(line, /instead of the cached one/);
});

test('E113 AC2: step 6 of SKILL.md diagnoses a stop with explain and reads no transcript in the session', () => {
  const step = skillMd.slice(skillMd.indexOf('\n6. **Report.**'));
  const line = step.split('\n').find((l) => l.includes('verify-run.mjs" explain'));
  assert.ok(line, 'step 6 has the diagnosis item');
  assert.ok(line.includes('`node "<dir>/scripts/verify-run.mjs" explain`'));
  assert.match(line, /not `done`, or the run died without a result/);
  assert.match(line, /This session reads no transcript, journal or file under `subagents\/`/);
  assert.match(line, /from a clean session/);
  assert.ok(line.includes('`reportPath`'));
});

test('E113 AC2: operator.md has the Diagnosing a stop section after Resuming a run, listed in Contents', () => {
  const contents = section(operatorMd, '## Contents');
  assert.match(contents, /- Resuming a run\n- Diagnosing a stop\n- Without the interface/);
  assert.match(operatorMd, /\n## Resuming a run\n(?:(?!\n## )[\s\S])*\n## Diagnosing a stop\n/);
  const s = section(operatorMd, '## Diagnosing a stop');
  assert.ok(s.includes('node "<dir>/scripts/verify-run.mjs" explain'));
  for (const flag of ['--root', '--cwd', '--session', '--run']) assert.ok(s.includes(flag), flag);
  for (const field of ['run', 'phase', 'cause', 'open', 'longest', 'timeouts', 'digest']) assert.ok(s.includes(`\`${field}\``), field);
  for (const kind of ['result', 'ended', 'no-end', 'agent-mode']) assert.ok(s.includes(`\`${kind}\``), kind);
  assert.match(s, /exits? 2/);
  assert.match(s, /clean session/);
  assert.match(s, /Agent mode[^\n]*without `--run`/);
});

test('E113 F1: operator.md names the explain folders apart from the skill folder and cites sid and truncated', () => {
  const s = section(operatorMd, '## Diagnosing a stop');
  assert.ok(s.includes('explain [--root <transcripts>] [--cwd <folder>] [--session <sid>] [--run <wf_id>]'));
  assert.ok(s.includes('`sid`'));
  assert.ok(s.includes('`truncated`'));
});

test('E113 F1: config.md lists explain among the uses of the verify-run rule', () => {
  const configMd = read(path.join(SKILL, 'references', 'config.md'));
  const line = configMd.split('\n').find((l) => l.includes('Bash(node *verify-run.mjs" *)'));
  assert.ok(line, 'config.md cites the rule');
  assert.match(line, /explain/);
});

test('E118: the resume after a diagnosis waits for the authorization answer, and no agent gives it', () => {
  const step = skillMd.slice(skillMd.indexOf('\n6. **Report.**'));
  const line = step.split('\n').find((l) => l.startsWith('   9. **Diagnosing a stop.**'));
  assert.ok(line, 'step 6 has the diagnosis item');
  assert.ok(line.includes('from a clean session only when question (4) is not pending or its answer is in the resume args; source: the committed report (`reportPath`), or item 6 when it is null; `explain` is diagnosis, never a source of args.'));
  assert.ok(line.length <= 600, `diagnosis item has ${line.length} characters`);
  assert.ok(!skillMd.includes('explain` output as its source'));
  const s = section(operatorMd, '## Diagnosing a stop');
  assert.ok(s.includes('The session that watched the run does not read transcripts, journals or files under `subagents/`. Resume from a clean session only when no authorization question (SKILL.md step 6, item 1) is pending, or once the person\'s answer is in the resume args: `authorizeExternal` never comes from a summary. The source of the resume is the committed report, or, when `reportPath` is null, the short items of "Authorizing external effects", item 3. The `explain` output is diagnosis only, never a source of args.'));
  assert.ok(!operatorMd.includes('explain` output as its source'));
  const delegated = operatorMd.split('\n').find((l) => l.startsWith('- Decisions delegated to an agent'));
  assert.ok(delegated, 'operator.md has the delegated decisions rule');
  assert.ok(delegated.endsWith(' An agent or delegate never answers an authorization of an external effect: only the person does (see "Authorizing external effects").'));
});

const BARE_YES = 'except for items from the `preflight --authorize-external` list, where a bare yes frees nothing: the person must name each item (deliverable plus task number or criterion when titles repeat).';
const NO_RESUME_WITH = 'For items from that list there is no `resumeWith`: launch a new run (fresh preflight, step 4) with `mode: "run"` and the `deliverables` of the `plan-only`, whose `authorizeExternal` is `<current JSON list>` plus only the exact items the person named (with `@fingerprint`; `gate:<name>` as is).';

test('E112 AC2: SKILL.md and operator.md say a bare yes frees nothing of the authorization list', () => {
  const rule = skillMd.split('\n').find((l) => l.startsWith('- `authorizeExternal` grows only by the person\'s answer.'));
  assert.ok(rule, 'SKILL.md has the authorizeExternal rule');
  assert.ok(rule.includes(`listed by name, ${BARE_YES}`), 'SKILL.md rule');
  const second = section(operatorMd, '## Authorizing external effects').split('\n').find((l) => l.startsWith('2. '));
  assert.ok(second.includes(`listed by name, ${BARE_YES}`), 'operator.md item 2');
});

test('E112 AC2: step 6 item 4 of SKILL.md launches a new run for the items of the list, without resumeWith', () => {
  const step = skillMd.slice(skillMd.indexOf('\n6. **Report.**'));
  const line = step.split('\n').find((l) => l.startsWith('   4. **On a yes.**'));
  assert.ok(line, 'step 6 has the On a yes item');
  assert.ok(line.includes(NO_RESUME_WITH));
});

test('E112: the question of the list says a bare yes frees nothing, and nothing is launched when no item is named', () => {
  const step = skillMd.slice(skillMd.indexOf('\n6. **Report.**'));
  const line = step.split('\n').find((l) => l.includes('**Its arguments and use.**'));
  assert.ok(line, 'step 6 says how the list is used');
  assert.ok(line.includes('The question says that a bare yes frees nothing of the list.'));
  assert.ok(line.includes('When the person names none of its items, launch nothing for the list and say so in the report.'));
});

test('E112: the authorizeExternal rule of SKILL.md copies only the items the person named', () => {
  const rule = skillMd.split('\n').find((l) => l.startsWith('- `authorizeExternal` grows only by the person\'s answer.'));
  assert.ok(rule.includes('For each item of that list the person named, you copy the exact item, with its `@fingerprint`'));
  assert.doesNotMatch(rule, /by the title of the task or the criterion/);
});

test('E112: operator.md says what the run after the list carries, and that committed tasks are listed', () => {
  const s = section(operatorMd, '## Authorizing external effects');
  const list = s.slice(s.indexOf('### The list before the run'));
  assert.ok(list.includes('These items have no `resumeWith`: launch a new run with a fresh preflight (SKILL.md step 4), with `mode: "run"`, the `deliverables` of the `plan-only` and an `authorizeExternal` that is `<current JSON list>` plus only the exact items and gates they named now. When they named none, launch nothing for the list and say so in the report.'));
  assert.ok(list.includes('A task that already has commits on its branch is listed too, and naming it does not settle what the run does with it: the newest mark decides (table in "Known limits"). When it is `E<n> T<m> awaiting person: confirmed not run`, the run launches the effect again once the item is named. When it is an open launch or a doubt (`launching`, `started`, or `awaiting person (effect unknown)` other than `ran and failed`), the run stops and asks whatever was named; after `ran and failed` it asks for its own `#<sha>` item. Otherwise the run counts the task as done and does not run it, and naming it accepts its commits as they are. A revert does not make it run: the reverted task still counts as done. In the question, say that such a task is already committed and give these outcomes; if its effect must not stand, or must still run, do not name it and let the run ask, with what it found on the branch.'));
  assert.ok(!list.includes('revert those commits first'));
});

test('E112: step 6 item 6 of SKILL.md never takes the items of the list in their bare form', () => {
  const step = skillMd.slice(skillMd.indexOf('\n6. **Report.**'));
  const line = step.split('\n').find((l) => l.startsWith('   6. **No source.**'));
  assert.ok(line, 'step 6 has the No source item');
  assert.ok(line.includes('If the names are lost too, resume without new items. This does not apply to items of the `preflight --authorize-external` list: run that command again and copy the exact items the person named; never their bare form. Details: operator.md item 3.'));
});

test('E112: config.md names the environment field and the authorization list option', () => {
  const configMd = read(path.join(SKILL, 'references', 'config.md'));
  const line = configMd.split('\n').find((l) => l.startsWith('`node scripts/preflight.mjs <roadmap-folder>'));
  assert.ok(line, 'config.md describes the preflight output');
  assert.ok(line.includes('plus `missingDirs`, `missingDirsHint`, `environment` (the probes of `flock`, `jq` and, on Windows, `core.fileMode` and process creation; a gate that runs a broken tool gives an `environment:` error), `trackerCli`,'));
  assert.ok(line.endsWith('With `--authorize-external \'<current JSON list>\' --deliverable <E>[,<E>...]` it runs no permission preflight and prints only the list of authorizations, which authorizes nothing (operator.md, "The list before the run").'));
});

test('E124: operator.md reviews the plan on workflow-reviewer', () => {
  const agentMode = section(operatorMd, '## Agent mode and the integration queue');
  const review = agentMode.split('\n').find((l) => l.startsWith('The plan review is a read-only review'));
  assert.ok(review, 'Agent mode has the plan review paragraph');
  assert.ok(review.includes('of the plan against the spec and the card, through the Agent tool with `subagent_type` `productivity-tools:workflow-reviewer`, with `model: opus` and `effort: medium` in the call (the agent fixes neither).'));
  assert.ok(review.includes('Its prompt names the files it checks: the plan, the spec, the file that holds the card (with the card id), the roadmap\'s `decisions.md` and the project\'s rules files (`CLAUDE.md` and any file under `.claude/rules/` that covers the plan\'s files), for the test commands and the conventions (the agent does not load `CLAUDE.md`).'));
  assert.ok(review.includes('The prompt also asks for each finding with a severity (`critical`, `important` or `minor`), a category (`defeito`, `decisao`, `ambiente`, `fora-do-escopo` or `pelo-plano`), the file and what to change, and says that a `minor` finding never blocks, that a `critical` or `important` `defeito` or `decisao` finding blocks, and so does a `critical` one of another category, except an `ambiente` one that cites a registered blocker.'));
  for (const gone of ['with no `subagent_type`', 'No agent of this plugin reviews plans', 'The only exception is the plan review']) {
    assert.ok(!operatorMd.includes(gone), gone);
  }
  assert.ok(agentMode.split('\n').includes('- Each role runs on its plugin agent through the Agent tool, never `general-purpose`.'));
  const launch = section(operatorMd, '## Launch and discovery');
  assert.ok(launch.includes('After installing or updating the plugin, run `/reload-plugins` or restart the session before launching the workflow or the agents; without that, the first call typed with a new agent may fail.'));
  const diagnosis = section(operatorMd, '## Diagnosing a stop');
  assert.ok(diagnosis.includes('Right after a plugin update, a stop with "null preflight agent" (action `preflight:other`) or "the do-not check returned nothing" (a discovery error), or a run rejected in the Preflight phase, may mean that the session has not loaded the new agents: run `/reload-plugins` or restart the session before running again.'));
});

test('E112 AC3: operator.md recommends includeGitInstructions false in the launching session', () => {
  const s = section(operatorMd, '## Launch and discovery');
  assert.match(s, /session that launches the workflow/);
  assert.match(s, /`includeGitInstructions: false`/);
  assert.match(s, /not measured for agents started by the Workflow runtime/);
  assert.match(s, /The skill never changes settings/);
  assert.match(s, /83\.8% after a commit against 100% with the setting/);
  assert.match(s, /`\.claude\/settings\.local\.json`/);
});

// E9: the names of the arguments the workflow reads, taken from its source.
function workflowOptions(dir = HERE) {
  const names = new Set();
  for (const file of ['roadmap-release.js', 'release-specplan.js']) {
    const src = read(path.join(dir, file));
    // A.x, A?.x, A["x"], A['x'] (and args.x in the main file, where A is built from args)
    for (const m of src.matchAll(/\b(?:A|args)\??\.([A-Za-z]\w*)/g)) {
      if (file === 'release-specplan.js' && m[0].startsWith('args')) continue;
      names.add(m[1]);
    }
    for (const m of src.matchAll(/\bA\??\.?\[\s*(['"])([A-Za-z]\w*)\1\s*\]/g)) names.add(m[2]);
    for (const m of src.matchAll(/\b(?:const|let)\s*\{([^}]*)\}\s*=\s*(?:A|args)\b/g)) {
      if (file === 'release-specplan.js') continue;
      for (const part of m[1].split(',')) {
        const name = part.trim().split(':')[0].trim();
        if (/^[A-Za-z]\w*$/.test(name)) names.add(name);
      }
    }
    if (file === 'roadmap-release.js') {
      const mp = /function maxPar\(c, a\) \{[^]*?\n\}/.exec(src);
      assert.ok(mp, 'maxPar not found');
      for (const m of mp[0].matchAll(/\ba\.([A-Za-z]\w*)/g)) names.add(m[1]);
    }
  }
  return [...names].sort();
}

test('every workflow option has an entry in config.md', () => {
  const configMd = read(path.join(SKILL, 'references', 'config.md'));
  const options = workflowOptions();
  for (const known of ['deliverables', 'mode', 'maxParallel', 'runToken', 'approveRulings', 'acceptIntegrityAlerts']) {
    assert.ok(options.includes(known), `the option scan missed ${known}`);
  }
  for (const gone of ['parallelTasks', 'fastResync', 'routedReview', 'serializeReviewWithLocks', 'authorModel']) {
    assert.ok(!options.includes(gone), `${gone} was removed and must not come back undocumented`);
  }
  const missing = options.filter((name) => !new RegExp(`\`${name}\``).test(configMd));
  assert.deepEqual(missing, [], `options without an entry in references/config.md: ${missing.join(', ')}`);
});

test('E168 A7: the Gates section of config.md describes the refusal of an environment in prose', () => {
  const gates = section(read(path.join(SKILL, 'references', 'config.md')), '## Gates');
  assert.ok(gates.includes('`cmd` carries only the command: a whole word outside quotes that names a system (`windows`, `macos`, `linux`), alone or attached to punctuation, is a preflight error. The environment goes in the Environment cell of the gates table.'), gates);
});
