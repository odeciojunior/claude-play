import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Teto de 300.000 caracteres LF (DEC-003 do roadmap pós-2.3.0; subiu de 250.000 da DEC-641). A medida
// é a do conteúdo commitado (LF): com core.autocrlf=true a cópia de trabalho ganha um \r por linha, que
// não conta. O lançamento pelo nome foi medido em docs/reports/2026-11-13-E8-limite-lancamento-workflow.md:
// o limite é de 524.288 bytes (512 KiB) do arquivo (acima disso o workflow some e a chamada responde
// "not found"); mesmo em CRLF, 300.000 caracteres ficam perto de 303 mil bytes (~57% do limite real).
// Crescimento acima deste teto pede nova decisão, não aumento silencioso.
// O arquivo tem de ficar abaixo de 290.000 caracteres LF, o gatilho da DEC-003, pela folga de 10.000 da DEC-034.
export const MAX_WORKFLOW_CHARS = 300000;

const WF = new URL('./roadmap-release.js', import.meta.url);

// Characters of the committed (LF) text, whatever the line endings of the working copy.
export const workflowChars = (text) => text.replace(/\r\n/g, '\n').length;

test('the release workflow stays within the size launched by name', () => {
  const size = workflowChars(readFileSync(WF, 'utf8'));
  assert.ok(size <= MAX_WORKFLOW_CHARS, `roadmap-release.js has ${size} chars, cap is ${MAX_WORKFLOW_CHARS}`);
  assert.ok(MAX_WORKFLOW_CHARS - size > 10000, `roadmap-release.js slack is ${MAX_WORKFLOW_CHARS - size} chars, expected > 10000 (DEC-034: stay below the 290000 trigger of DEC-003)`);
});

// E119: spec and plan live in a child workflow; each file has its own cap, measured the same way.
test('E119 AC3: the parent and the child of spec and plan each stay within their cap', () => {
  for (const [name, cap] of [['roadmap-release.js', 255000], ['release-specplan.js', 120000]]) {
    const size = workflowChars(readFileSync(new URL(`./${name}`, import.meta.url), 'utf8'));
    assert.ok(size <= cap, `${name} has ${size} chars, cap is ${cap}`);
  }
});

test('a CRLF working copy measures the same as the committed LF text', () => {
  const lf = 'const a = 1\nconst b = 2\n\nexport { a, b }\n';
  const crlf = lf.replace(/\n/g, '\r\n');
  assert.notEqual(crlf.length, lf.length);
  assert.equal(workflowChars(crlf), lf.length);
  assert.equal(workflowChars(lf), lf.length);
  const wf = readFileSync(WF, 'utf8');
  assert.equal(workflowChars(wf.replace(/\r?\n/g, '\r\n')), workflowChars(wf.replace(/\r\n/g, '\n')));
});
