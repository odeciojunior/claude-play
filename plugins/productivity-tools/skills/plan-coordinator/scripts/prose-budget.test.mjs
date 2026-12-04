import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const SKILL_DIR = join(dirname(fileURLToPath(import.meta.url)), '..');
const lf = (s) => s.replace(/\r\n/g, '\n');
const bytes = (s) => Buffer.byteLength(s, 'utf8');

// Derived target (R9): measured baseline minus what moved into the workflow.
const BASELINE = 56508;
const REMOVED = 50508;
const TARGET = 6000;
const BOUNDARY = '## After the workflow returns';

test('the launch section names every required workflow arg', () => {
  const skill = lf(readFileSync(join(SKILL_DIR, 'SKILL.md'), 'utf8'));
  const m = skill.match(/\{ plan, state, runToken, [^}]*\}/);
  assert.ok(m, 'SKILL.md lacks the args list');
  for (const k of ['plan', 'state', 'runToken', 'progress', 'commitBody']) {
    assert.ok(new RegExp(`\\b${k}\\b`).test(m[0]), `args list lacks ${k}`);
  }
  assert.ok(skill.includes('scripts/progress.mjs'), 'SKILL.md does not say where progress comes from');
});

test('the launch section says commitBody comes from the plan constraints and when to omit it, before the boundary', () => {
  const skill = lf(readFileSync(join(SKILL_DIR, 'SKILL.md'), 'utf8'));
  const at = skill.indexOf(BOUNDARY);
  const rule = skill.indexOf('as `commitBody` the commit body');
  assert.ok(rule >= 0, 'SKILL.md does not say what commitBody is');
  assert.ok(at < 0 || rule < at, 'the commitBody rule must be read before the launch');
  const text = skill.slice(rule, rule + 300);
  assert.ok(text.includes("the plan's `constraints` require on task commits"), 'the rule does not say commitBody comes from the constraints');
  assert.ok(text.includes('omit it when the plan requires none'), 'the rule does not say when to omit commitBody');
});

test('the launch section bounds what goes into commitBody, before the boundary', () => {
  const skill = lf(readFileSync(join(SKILL_DIR, 'SKILL.md'), 'utf8'));
  const at = skill.indexOf(BOUNDARY);
  const rule = skill.indexOf('Pass only the text that goes below the subject, never the whole constraint');
  assert.ok(rule >= 0, 'SKILL.md does not say that only the text below the subject is passed');
  assert.ok(at < 0 || rule < at, 'the commitBody limits must be read before the launch');
  const text = skill.slice(rule, rule + 250);
  assert.ok(text.includes("if the plan names a trailer without its value, use this session's"), 'the rule does not say what to do with a trailer without value');
  assert.ok(text.includes('never shorten a body over a limit: report it and stop'), 'the rule does not forbid shortening the body');
});

test('the launch section forbids authorizeExternal and answers on the first launch, before the boundary', () => {
  const skill = lf(readFileSync(join(SKILL_DIR, 'SKILL.md'), 'utf8'));
  const at = skill.indexOf(BOUNDARY);
  const rule = skill.indexOf('Never pass `authorizeExternal` or `answers` on the first launch');
  assert.ok(rule >= 0, 'SKILL.md lacks the first-launch rule for authorizeExternal and answers');
  assert.ok(at < 0 || rule < at, 'the first-launch rule must be read before the launch');
  assert.ok(skill.slice(rule, rule + 200).includes('`authorize` stop'), 'the rule does not say items come only from an authorize stop');
});

test('AC4: prose loaded before the launch stays within the derived target', () => {
  assert.equal(TARGET, BASELINE - REMOVED);
  const skill = lf(readFileSync(join(SKILL_DIR, 'SKILL.md'), 'utf8'));
  const at = skill.split('\n').indexOf(BOUNDARY);
  assert.ok(at >= 0, `SKILL.md lacks the line "${BOUNDARY}"`);
  const before = skill.split('\n').slice(0, at).join('\n');
  const cited = [...new Set([...before.matchAll(/references\/([A-Za-z0-9._-]+\.md)/g)].map((m) => m[1]))];
  let total = bytes(skill);
  for (const name of cited) {
    const file = join(SKILL_DIR, 'references', name);
    assert.ok(existsSync(file), `cited reference does not exist: ${name}`);
    total += bytes(lf(readFileSync(file, 'utf8')));
  }
  assert.ok(total <= TARGET, `prose before the launch is ${total} bytes LF, target ${TARGET}`);
});
