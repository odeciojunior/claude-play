import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const read = (n) => readFileSync(join(here, '..', 'agents', n), 'utf8').replace(/\r\n/g, '\n');
const names = ['script-runner.md', 'test-integrity.md', 'implementer.md', 'workflow-step.md', 'workflow-reviewer.md'];

test('script-runner copies only the printed JSON line and treats a line over 3,500 bytes as a command error', () => {
  const t = read('script-runner.md');
  assert.match(t, /copy only the JSON line/i);
  assert.match(t, /3,500 bytes/);
  assert.match(t, /error of the command, not of the agent/);
  assert.ok(t.includes('after the Bash result has arrived'));
  assert.ok(t.includes('never in the same message as the Bash call'));
  assert.ok(t.includes('never a placeholder'));
  assert.doesNotMatch(t.match(/^---\n([\s\S]*?)\n---\n/)[1], /^model:/m);
});

test('test-integrity answers removedAsserts=-1 when the printed JSON does not arrive whole', () => {
  const t = read('test-integrity.md');
  assert.match(t, /does not arrive whole[^\n]*`removedAsserts=-1`[^\n]*never a partial copy/);
});

test('P0.1: test-integrity omits CLAUDE.md and keeps tools without model or effort', () => {
  const { front, body } = parts('test-integrity.md');
  assert.ok(front.includes('name: test-integrity'), 'name');
  assert.ok(front.includes('omitClaudeMd: true'), 'omitClaudeMd');
  assert.ok(front.includes('tools: Read, Write, Bash'), 'tools');
  assert.deepEqual(front.filter((l) => /^(model|effort):/.test(l)), []);
  assert.equal(body.split(STDIN_RULE).length - 1, 1, 'stdin');
});

test('implementer has a CAPTURE section with the capture.mjs contract', () => {
  const t = read('implementer.md');
  const at = t.indexOf('## CAPTURE');
  assert.ok(at > 0);
  const rest = t.slice(at + 3);
  const s = t.slice(at, rest.includes('\n## ') ? at + 3 + rest.indexOf('\n## ') : undefined);
  for (const p of [
    '`CAPTURE:`',
    'node <capture> run --nonce <prefix><k> --task <id> -- <command>',
    'increasing `<k>`',
    '--bash "<command>"',
    'When the `CAPTURE:` line carries `--brief`, the printed line has no `tail`: to see the output, read the file at its `path` (no pipe); copy the line as printed either way.',
    'identical between the red round and the green round',
    'literal JSON line',
    '`path`, `sha256` and `exit`',
    '(DEC-026)',
    '`tail`, `head` or `grep` stays forbidden',
    'Without the `CAPTURE:` line the current rule applies',
  ]) assert.ok(s.includes(p), p);
});

test('implementer Report: with a CAPTURE line, output is the printed capture line, not the file content (DEC-056)', () => {
  const t = read('implementer.md');
  const s = t.slice(t.indexOf('## Report'));
  assert.ok(s.includes('With a `CAPTURE:` line in the prompt, `output` of each check is the JSON line the capture printed, copied whole, not the content of the file it points to.'));
});

test('reviewers never read a range diff or log from one Bash output and read the file by offset/limit', () => {
  for (const n of ['task-reviewer.md', 'final-reviewer.md']) {
    const t = read(n);
    assert.ok(t.includes('never read in a single Bash output'), n);
    assert.ok(!t.includes('pt-evidence'), n);
    assert.ok(!t.includes('absolute-git-dir'), n);
    const s = section(n, '## Reading a range', n === 'task-reviewer.md' ? '## Numbering the findings' : '## Review mode');
    assert.ok(s.includes('The package of `review-package.mjs` (the command in the prompt gives it; it prints `path`, `sha256` and `lines`) is the file you read'), n);
    assert.ok(s.includes('`.pt-review/` at the repository root'), n);
    assert.ok(s.includes('Read` with `offset`/`limit` of up to 400 lines'), n);
    assert.ok(s.includes('cite the path and the sha256'), n);
    assert.ok(s.includes('Without a command in the prompt, send the output to a file in `.pt-review/`'), n);
    // E83 R5: what to do when the package command fails
    assert.ok(s.includes('cite the error and the exit code'), n);
    assert.ok(s.includes('`git -C <root> diff`'), n);
    assert.ok(s.includes('the name of the package plus `.diff`'), n);
    assert.ok(s.includes('a `.gitignore` containing `*`'), n);
    assert.ok(s.includes('a finding of category `decisao` with the error'), n);
    assert.ok(s.includes('You never approve without reading the diff'), n);
  }
  assert.match(read('task-reviewer.md'), /`restricted` mode keeps reading the package/);
});

test('spec-author and plan-author declare removedTests as { file, name, why, gate? }', () => {
  for (const n of ['spec-author.md', 'plan-author.md']) {
    const t = read(n);
    assert.match(t, /removedTests/, n);
    assert.ok(t.includes('`{ file, name, why, gate? }`'), n);
  }
});

test('E46 AC2: spec-author and plan-author say what gate is and when it is required', () => {
  for (const n of ['spec-author.md', 'plan-author.md']) {
    const t = read(n);
    for (const p of [
      'is the `name` of the tests gate in `release.config.json`',
      'never the kind `"tests"`',
      'does not have exactly one `kind: tests` gate without `invariant` nor `ignoreFailuresWhenChanged`',
      'read the gate names in `release.config.json`',
    ]) assert.ok(t.includes(p), `${n}: ${p}`);
  }
});

test('E114 AC1: plan-author numera as tarefas para que deps só cite número menor', () => {
  const t = read('plan-author.md');
  const line = t.split('\n').find((l) => l.includes('every `deps` cites only lower-numbered tasks'));
  assert.ok(line, 'every `deps` cites only lower-numbered tasks');
  assert.ok(line.includes('in `adopt` mode, reorder the old steps'));
  assert.ok(line.includes('`## Adoção`'));
});

test('spec-author and plan-author never search the plugin folder and edit only with Edit or Write (DEC-052)', () => {
  for (const n of ['spec-author.md', 'plan-author.md']) {
    const t = read(n);
    const [tool, v] = n === 'spec-author.md' ? ['spec', 'specTool'] : ['plan', 'planTool'];
    assert.ok(t.includes(`The plugin folder is the one two levels above \`${v}\`. Never Grep, Glob or Read anything in it except the format example`), n);
    assert.ok(t.includes(`\`${v}\` itself is only run, never read or Grepped`), n);
    assert.ok(t.includes(`The ${tool}/1 format comes only from this file, that example`), n);
    assert.doesNotMatch(t, /lib\/routing\.mjs/, n);
    assert.ok(t.includes('Edit only with Edit or Write, never with `sed -i`'), n);
  }
});

test('E75 AC3: spec-author and plan-author cite file:line instead of re-reading the code', () => {
  for (const n of ['spec-author.md', 'plan-author.md']) {
    const t = read(n);
    for (const p of [
      'cite `file:line` instead of paraphrasing or pasting code',
      'Read with `offset`/`limit`',
      'never re-read a file already read in this call',
    ]) assert.ok(t.includes(p), `${n}: ${p}`);
    assert.doesNotMatch(t, /Read the code the (card|spec) touches until/, n);
  }
});

const section = (name, from, to) => {
  const t = read(name);
  const i = t.indexOf(from);
  assert.ok(i >= 0, `${name}: ${from}`);
  const j = to ? t.indexOf(to, i) : t.length;
  assert.ok(j > i, `${name}: ${to}`);
  return t.slice(i, j);
};

test('E76 AC1: implementer writes scripts with the Write tool, never with a heredoc', () => {
  assert.ok(section('implementer.md', '## Implementation mode', '## Fix mode')
    .includes('Write scripts and helper files with the Write tool (or Edit), never with a heredoc or `echo >` in Bash.'));
});

test('E91 AC1: implementer reports each mismatched name first in concerns, and a BLOCKED lists all of them', () => {
  assert.ok(section('implementer.md', '## Report')
    .includes('When a name given by the plan or the spec (a file, a test, an export, a command, an option) does not match the code, put each one first in `concerns` as its own line `name: <given> -> <found>`; a `BLOCKED` over one name lists every mismatched name of the task, not only the first.'));
});

test('E91 AC7: plan-author asks for a smoke of the CLI before a measurement task', () => {
  assert.ok(section('plan-author.md', '## Fixed rules')
    .includes('A measurement task (`testFirst.exempt` starting with `medição`) is preceded by a smoke of the CLI it uses (one minimal call that must print at least one line, in an earlier task or as the first check of the same task), and its measurement command prints one line per record, with no header, so that zero records show up as zero lines.'));
});

test('E91: plan-author keeps silent checks out of a measurement task', () => {
  assert.ok(section('plan-author.md', '## Fixed rules')
    .includes('Every other check of a measurement task prints at least one line on stdout; a silent check (`node --check`, a `--check` flag, `git status --porcelain`) goes in another task.'));
});

test('E91: spec-author and plan-author write scripts with the Write tool, never with a heredoc', () => {
  for (const n of ['spec-author.md', 'plan-author.md']) {
    assert.ok(section(n, '## Fixed rules')
      .includes('Write scripts and helper files with the Write tool (or Edit), never with a heredoc or `echo >` in Bash.'), n);
  }
});

test('E76 AC2: plan-author and task-reviewer ask for the check of each ruling of an external test', () => {
  assert.ok(section('plan-author.md', '## Fixed rules')
    .includes('A task that runs an external test lists in its `checks` the verification of each ruling the test exercises, one by one.'));
  assert.ok(section('task-reviewer.md', '## Rules for every mode', '## Reading a range')
    .includes('In an external test, check the reported result ruling by ruling and treat a ruling without its verification as a defect.'));
});

test('E76 AC3: plan-author asks for a cheap probe before the task that spends quota', () => {
  assert.ok(section('plan-author.md', '## Fixed rules')
    .includes('A task that spends quota (a paid API, an external test) is preceded by a cheap probe task (one minimal call or a dry-run) that checks credential, target and format first.'));
});

test('E87 AC2: plan-author exempts verification, measurement and conformance tasks from test-first', () => {
  assert.ok(section('plan-author.md', '## Fixed rules')
    .includes('An internal task that only verifies (runs gates or suites without changing code), only measures (size, count, time) or only adds a conformance test for behaviour that already exists, and so passes on its first run, declares `testFirst: { exempt: "<verificação|medição|conformidade>: <motivo>" }`; a task that changes code stays `testFirst: true`.'));
});

test('E82 AC1: plan-author searches the global tests of invariants and enumerations before listing the files', () => {
  assert.ok(section('plan-author.md', '## Process', '## Fixed rules')
    .includes('Before listing the files of a task, search the repository for global tests of invariants and of enumerations (a test that counts, lists or scans what the task touches) and put each one that applies in the task.'));
});

test('E82 AC2: spec-author checks the field list of the source item by item', () => {
  assert.ok(section('spec-author.md', '## Process', '## Fixed rules')
    .includes('When the source lists fields (a table, a schema, an enumeration), check that list item by item and say in the Design where each item lands.'));
});

test('E144: spec-author keeps reserved acts out of externalEffects', () => {
  assert.ok(section('spec-author.md', '## Process', '## Fixed rules')
    .includes('An act the card reserves to the person (merge into the integration branch, tag, push, publication) is never an externalEffects entry: it goes in needsPerson with a human criterion.'));
});

test('E76 qualificador: the rule against re-reading is limited to the code of the repository', () => {
  for (const n of ['spec-author.md', 'plan-author.md']) {
    assert.ok(read(n).includes('never re-read a file already read in this call (code of the repository; your own `output` may be re-read to fix a `check` error)'), n);
  }
});

test('E83: the reviewers know what the WORKTREE tip is when the package command fails', () => {
  for (const n of ['task-reviewer.md', 'final-reviewer.md']) {
    const t = read(n);
    assert.ok(t.includes('(the tip `WORKTREE` is the working tree: `git -C <root> diff <base> [-- <files>]`)'), n);
    assert.ok(t.includes('Evidence files in that folder, or at the path the command in the prompt names, are the only thing you may write.'), n);
  }
});

test('script-runner runs once and returns the wrapper line, never the inner output (DEC-052)', () => {
  const t = read('script-runner.md');
  assert.ok(t.includes('one Bash call in total, never a second run'));
  assert.ok(t.includes("Whatever output the prompt asks for, when the command is a wrapper"));
  assert.ok(t.includes("the stdout you return is the wrapper's line that the Bash result shows, never the inner command's output"));
  assert.ok(t.includes('files it may change), except the wrapper rule below.'));
  assert.ok(t.includes('Set the Bash `timeout` to 600000'));
});

test('no agent file writes the copy limit as a bare digit run or the forbidden word', () => {
  for (const n of names) {
    const t = read(n);
    assert.doesNotMatch(t, /\b3500\b/, n);
    assert.doesNotMatch(t, /superpowers/i, n);
  }
});

test('E110 AC2: task-reviewer confia na captura de arvore igual e a retomada reexecuta', () => {
  const s = section('task-reviewer.md', '## Rules for every mode', '## Reading a range');
  const trusted = s.indexOf('- Trusted capture:');
  const rerun = s.indexOf("- Re-run the implementer's checks you doubt");
  const resumed = s.indexOf('- Resumed task (the summary says it was resumed from a previous run)');
  assert.ok(trusted >= 0 && trusted < rerun && rerun < resumed, `${trusted} ${rerun} ${resumed}`);
  const rule = s.slice(trusted, rerun);
  for (const p of [
    'treeHash',
    '<seq>-line.json',
    'rev-parse <headSha>^{tree}',
    'at least one test executed',
    're-run only the narrow check',
    'which always re-runs',
  ]) assert.ok(rule.includes(p), p);
  const t = read('task-reviewer.md');
  assert.ok(!t.includes('pt-evidence'));
  assert.ok(!t.includes('absolute-git-dir'));
});

test('E110 revisao final: a linha de captura so vale pela checagem com o mesmo exit e a saida do comando relatado', () => {
  const s = section('task-reviewer.md', '## Rules for every mode', '## Reading a range');
  assert.ok(s.includes('- A capture line stands for its check only when the `exit` of its `<seq>-line.json` is the exit shown for the check and the file at its `path` is the output of the reported command (the tests of the reported test file or test names appear in it); otherwise the re-run rule applies.\n- Trusted capture:'));
});

test('E110 revisao final: implementer diz onde vai o redirect com e sem a linha CAPTURE', () => {
  const s = section('implementer.md', '## Working directory', '## Choosing the mode');
  assert.ok(s.includes('- Without a `CAPTURE:` line, `command` reports the string with the redirect. With it, the redirect goes after the whole capture call, never inside `--bash "<command>"` (the capture already gives the command no input), and `checks[].command` stays the inner command, without the redirect, identical in the red and the green round.'));
  assert.ok(!s.includes('- `command` reports the string with the redirect.'));
});

test('E110 AC2: implementer roda o teste direcionado no vermelho-verde e a suite completa uma vez', () => {
  assert.ok(section('implementer.md', '## Implementation mode', '## Fix mode')
    .includes('- In the red-green cycle run only the targeted test of the task (its test file or test name), red and green with the identical command; run the full suite once, after the last change, through the `CAPTURE:` line when the prompt has one.'));
});

const STDIN_RULE = '- Stdin: every Bash command you run yourself reads its input from `/dev/null` (append `< /dev/null`; wrap a compound command, or one with a heredoc or a pipe, as `{ ...; } < /dev/null`; never append the redirect after a heredoc or to a pipeline), so nothing waits for input; this does not apply to commands you write into a spec, a plan or a report. In a wrapped heredoc, the terminator stays alone on its line and `} < /dev/null` goes on the next line. A throwaway script or helper file that is not one of the task\'s files goes in `.pt-review/` at the repository root (create it with a `.gitignore` containing `*` if missing) or outside the working tree, never elsewhere in it, so the tree hash does not change.';

test('E110 AC3: os agentes com Bash trazem a regra de stdin', () => {
  const withBash = readdirSync(join(here, '..', 'agents'))
    .filter((n) => n.endsWith('.md'))
    .filter((n) => /^tools:.*\bBash\b/m.test(read(n).match(/^---\n([\s\S]*?)\n---\n/)?.[1] ?? ''));
  for (const n of ['implementer.md', 'task-reviewer.md', 'final-reviewer.md', 'script-runner.md', 'test-integrity.md', 'spec-author.md', 'plan-author.md', 'workflow-step.md', 'workflow-reviewer.md']) {
    assert.ok(withBash.includes(n), n);
  }
  for (const n of withBash) {
    assert.equal(read(n).split(STDIN_RULE).length - 1, 1, n);
  }
  for (const n of ['script-runner.md', 'test-integrity.md', 'workflow-step.md']) {
    assert.ok(read(n).includes('except the stdin redirect of the rule below'), n);
  }
});

test('E148 stdin: os agentes com Bash agrupam heredoc e pipe e nunca anexam o redirect depois deles', () => {
  const withBash = readdirSync(join(here, '..', 'agents'))
    .filter((n) => n.endsWith('.md'))
    .filter((n) => /^tools:.*\bBash\b/m.test(read(n).match(/^---\n([\s\S]*?)\n---\n/)?.[1] ?? ''));
  assert.ok(withBash.length > 0);
  for (const n of withBash) {
    const t = read(n);
    assert.ok(t.includes('(append `< /dev/null`; wrap a compound command, or one with a heredoc or a pipe, as `{ ...; } < /dev/null`; never append the redirect after a heredoc or to a pipeline)'), n);
    assert.ok(!t.includes('or wrap a compound command as'), n);
  }
  assert.ok(read('script-runner.md').includes('a compound command, or one with a heredoc or a pipe, is wrapped as `{ <command>; } < /dev/null`'), 'script-runner.md');
});

test('E148 timeout: implementer e revisores usam o timeout do Bash em comando longo', () => {
  const line = '- A long command (a suite): set the Bash `timeout` to 600000 in the first call; never `sleep`, never `run_in_background`; there is no Monitor nor TaskStop.';
  for (const [n, from, to] of [
    ['implementer.md', '## Working directory', '## Choosing the mode'],
    ['task-reviewer.md', '## Rules for every mode', '## Reading a range'],
    ['final-reviewer.md', '## Rules for every mode', '## Reading a range'],
  ]) {
    assert.equal(read(n).split(line).length - 1, 1, n);
    assert.ok(section(n, from, to).includes(line), n);
  }
});

test('E148 config: os autores dizem onde está o release.config.json e o que fazer sem ele', () => {
  for (const n of ['spec-author.md', 'plan-author.md']) {
    assert.ok(read(n).includes('or take them from the brief. `release.config.json` is the one of the roadmap folder (never the repository root); without it, the gate names are the `ID` column of the `roadmap:gates` table of the strategy.'), n);
  }
  assert.ok(section('spec-author.md', '## Process', '## Fixed rules')
    .includes('it goes in needsPerson with a human criterion. When the card has no human criterion for that act, add none: the criteria stay the card\'s, and the needsPerson item (blocking false) stands alone.'), 'spec-author.md');
});

test('E148 limits: os autores trazem os tipos, os limites e o caminho do exemplo de formato', () => {
  assert.ok(section('spec-author.md', '\n5. Write `output`', '\n6. ')
    .includes('needsPerson `kind` is data, credential, acceptance or decision; the `{verify: ...}` kind is test, smoke, integration, human or blocked; at most 5 `edgeCases`.'), 'spec-author.md');
  assert.ok(section('plan-author.md', '\n3. ', '\n4. ')
    .includes('with the same mark as the spec. A task has at most 4 distinct files, 5 `covers` and 5 `checks` (`check` warns above that: split the task); the keys of `files` are create, modify and test.'), 'plan-author.md');
  assert.ok(read('spec-author.md').includes('the format example `scripts/fixtures/spec-tool/spec.md` (the `fixtures` folder beside `specTool`)'), 'spec-author.md');
  assert.ok(read('plan-author.md').includes('the format example `scripts/fixtures/plan-tool/plan.md` (the `fixtures` folder beside `planTool`)'), 'plan-author.md');
  assert.ok(read('plan-author.md').includes('`scripts/fixtures/spec-tool/spec.md`'), 'plan-author.md');
  for (const n of ['spec-author.md', 'plan-author.md']) assert.ok(!read(n).includes('`fixtures/'), n);
});

test('E148 heredoc: o terminador fica sozinho na linha e o fecha-chaves vai na linha seguinte', () => {
  const withBash = readdirSync(join(here, '..', 'agents'))
    .filter((n) => n.endsWith('.md'))
    .filter((n) => /^tools:.*\bBash\b/m.test(read(n).match(/^---\n([\s\S]*?)\n---\n/)?.[1] ?? ''));
  assert.ok(withBash.length > 0);
  for (const n of withBash) {
    assert.ok(read(n).includes('In a wrapped heredoc, the terminator stays alone on its line and `} < /dev/null` goes on the next line.'), n);
  }
  assert.ok(read('script-runner.md').includes('is wrapped as `{ <command>; } < /dev/null` (with a heredoc, the terminator stays alone on its line and `} < /dev/null` goes on the next line).'), 'script-runner.md');
});

test('E148 heredoc: sem o release.config.json os autores sempre preenchem gate', () => {
  for (const n of ['spec-author.md', 'plan-author.md']) {
    assert.ok(read(n).includes('the `ID` column of the `roadmap:gates` table of the strategy. Without the config, always set `gate`.'), n);
  }
});

test('E116 AC1: implementer reads by passage, reads the capture file, edits before writing and points to the capture line', () => {
  const t = read('implementer.md');
  const fix = t.indexOf('## Fix mode');
  const reading = t.indexOf('## Reading and editing');
  const capture = t.indexOf('## CAPTURE');
  assert.ok(fix >= 0 && fix < reading && reading < capture, `${fix} ${reading} ${capture}`);
  const s = section('implementer.md', '## Reading and editing', '## CAPTURE');
  for (const p of [
    '- Partial reading: in a file of more than 400 lines, find the passage with Grep (`-n`) and read it with `Read` using `offset`/`limit` of up to 400 lines; read the whole file only when the task changes most of it.',
    '- No rereading: do not read again a passage already read in this call unless it changed since; the result of an Edit already confirms the replacement.',
    '- Captured output: to see the output of a captured check, find the failure with Grep in the file at the `path` of the printed line and read only that passage with `offset`/`limit`; never the whole file when it has more than 400 lines, and never through a pipe.',
    '- Edit before Write: on a file that already exists use Edit; Write only creates a new file or replaces a file that the task rewrites entirely.',
  ]) assert.ok(s.includes(p), p);
  assert.ok(section('implementer.md', '## Report')
    .includes('- With a `CAPTURE:` line in the prompt, the text report and `concerns` point to the capture line (its `path`, `sha256` and `exit`) instead of pasting the test output or passages of the captured file; `checks[].output` stays the printed JSON line, whole.'));
});

const parts = (n) => {
  const [, front, body] = read(n).match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  return { front: front.split('\n'), body };
};

const SAFETY_LINES = [
  '- Never push, tag, publish or cause any other external effect, unless the prompt says the person authorized that item.',
  '- Never edit `.claude/settings*.json` (`git config` stays allowed).',
  '- Secrets: never open, print or copy the contents of a credential, token or .env file yourself; running a command the prompt gives is not opening it. Where you would need to write the value, write "provided through environment variable <NAME>".',
];

const CLAUDE_MD_REFERRAL = /(see|follow|per|according to|defined in|as in)\s+(the\s+)?`?(CLAUDE|AGENTS)\.md/i;

const workflowAgent = (n, tools, rules) => {
  const { front, body } = parts(n);
  assert.ok(front.includes(`name: ${n.replace('.md', '')}`), 'name');
  assert.ok(front.includes('omitClaudeMd: true'), 'omitClaudeMd');
  assert.ok(front.includes(tools), tools);
  assert.deepEqual(front.filter((l) => /^(model|effort):/.test(l)), []);
  assert.ok(body.includes(`dispatched by a workflow with \`agentType: 'productivity-tools:${n.replace('.md', '')}'\``), 'agentType');
  for (const p of [
    'Never ask the person anything: no question, no AskUserQuestion, no choice handed back in your answer.',
    'Take the recommended option, record it and go on.',
    ...rules,
    ...SAFETY_LINES,
    'Do not invent output; return what the schema asks.',
  ]) assert.ok(body.includes(p), p);
  assert.equal(body.split(STDIN_RULE).length - 1, 1, 'stdin');
  assert.doesNotMatch(body, CLAUDE_MD_REFERRAL);
};

test('E124 AC2: workflow-step runs only the given steps and depends on no CLAUDE.md rule', () => {
  workflowAgent('workflow-step.md', 'tools: Bash, Read, Write, Edit', [
    'The call prompt wins over this file wherever they differ (steps, paths, files it may write, schema), except the stdin redirect of the rule below, the reading rule and the safety lines. The reading rule also wins over the PROJECT block, even when the block tells you to read the file.',
    '- Do only the steps the prompt gives, in the order given; decide nothing about roadmap, scope or review category beyond what the prompt asks.',
    '- Write only the files the prompt names or the files the given steps produce (the conflict resolution of a merge you were told to run, the files under the docs instructions, temporary files in the folder the prompt gives).',
    '- Reading rule: do not open `CLAUDE.md`, `AGENTS.md` or a file the PROJECT block points to, except when the prompt tells you to fix a spec or a plan or to edit project docs (the `spec-fix`, `plan-fix` and `docs<k>` calls), or when a numbered step of the prompt names the file. A pointer alone, or the generic clause "decisions cited in the PROJECT block, or the file it points to", does not count.',
    '- A command your answer reports (runs[].command, results[].command) is the text the prompt gave, without the redirect.',
    '- On a `capture.mjs run` line, the redirect goes after the whole call, never inside the quotes of `--bash`: the capture already gives the command no input, and changing that text changes the digest the workflow checks.',
    'A file-level copy or removal a step asks for is allowed without opening the file, a credential or .env file included.',
    'When a step copies a file before deleting it and the copy is refused or fails, do not delete it: leave it in place and say so in your answer.',
  ]);
});

test('E124 AC2: workflow-reviewer only reads and depends on no CLAUDE.md rule', () => {
  workflowAgent('workflow-reviewer.md', 'tools: Read, Grep, Glob, Bash', [
    'The call prompt wins over this file wherever they differ (range, files, categories, severities, schema), except the reading rule and the safety lines. The reading rule also wins over the PROJECT block, even when the block tells you to read the file.',
    '- Read-only: never edit, stage or commit, and run no command that changes a worktree, the index or a ref.',
    'Classify the findings in the categories and severities the prompt defines.',
    '- Reading rule: do not open `CLAUDE.md`, `AGENTS.md` or the file the PROJECT block points to, unless the prompt asks you to check decisions or rules of that file, or names the file outside the PROJECT block.',
    'The FIXED RULES line about registered decisions ("Registered decisions ... and those cited in the PROJECT block, or the file it points to") counts as a request to check the decisions cited in the PROJECT block, or in the file it points to.',
    '- A diff or log of more than 400 lines never comes out in a single Bash output.',
    'Send it to a file in the temporary folder the prompt names, outside the worktree.',
    'Without a named folder, send it to `.pt-review/` at the root of the repository being read, creating that folder with a `.gitignore` containing `*` if missing.',
    'Read that file with `Read` by `offset`/`limit`.',
    'The only writes the read-only rule allows are that file and a throwaway script or helper file of the stdin rule, each in `.pt-review/` (with its `.gitignore`) or outside the working tree.',
    ', or through the Agent tool in Agent mode with that name as `subagent_type`.',
  ]);
  assert.ok(parts('workflow-reviewer.md').front.some((l) => l.startsWith('description:') && l.includes('Not for per-task or final-branch reviews')));
  assert.ok(parts('workflow-reviewer.md').front.some((l) => l.startsWith('description:') && l.includes('Use when a workflow stage, or the plan review of Agent mode, dispatches one of these reviews.')));
});

test('E166: plan-author says an external task proves its effect after it is done', () => {
  assert.ok(section('plan-author.md', '## Fixed rules')
    .includes('An external task lists in its `checks` at least one command that reads the effect after it is done (a dry-run or a rehearsal does not count). An effect that happens later or that a third party performs is not an external task: it goes in `needsPerson`.'));
});
