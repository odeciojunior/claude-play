import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const SCRIPT = fileURLToPath(new URL('./health-report.sh', import.meta.url));
const skip = process.platform === 'win32';

const DF_HEADER = 'Filesystem      Size  Used Avail Use% Mounted on';
const DF_C = 'C:\\             931G  500G  431G  54% /mnt/c';
const DF_WSL = 'none             16G  4.0K   16G   1% /mnt/wsl';

// Only show_wsl_info is loaded: from its opening line to the first "}" in column 1.
function loadFunction() {
  const lines = readFileSync(SCRIPT, 'utf8').split('\n');
  const start = lines.indexOf('show_wsl_info() {');
  assert.notEqual(start, -1, 'show_wsl_info not found');
  const end = lines.indexOf('}', start);
  assert.notEqual(end, -1, 'end of show_wsl_info not found');
  return lines.slice(start, end + 1).join('\n');
}

const quote = (s) => `'${s.replaceAll("'", "'\\''")}'`;

// printf format that emits the bytes of text as UTF-16LE, as wsl.exe does.
const utf16Format = (text) =>
  [...Buffer.from(text, 'utf16le')].map((b) => '\\' + b.toString(8).padStart(3, '0')).join('');

function run({ inWsl = true, df = [DF_HEADER, DF_C], present = [], wslinfo = 'return 1', wslexe = 'return 1' } = {}) {
  const program = [
    'print_header() { echo "HEADER $1"; }',
    'print_subheader() { echo "SUB $1"; }',
    `df() { printf '%s\\n' ${df.map(quote).join(' ')}; }`,
    'grep() {',
    '  case "$*" in',
    `    *microsoft*) return ${inWsl ? 0 : 1} ;;`,
    '    *nameserver*) echo "nameserver 10.0.0.1" ;;',
    '    *) env grep "$@" ;;',
    '  esac',
    '}',
    'command() {',
    '  if [ "$1" = -v ]; then',
    `    case ${quote(` ${present.join(' ')} `)} in *" $2 "*) return 0 ;; *) return 1 ;; esac`,
    '  fi',
    '  builtin command "$@"',
    '}',
    `wslinfo() { ${wslinfo}; }`,
    `wsl.exe() { ${wslexe}; }`,
    loadFunction(),
    'show_wsl_info',
  ].join('\n');
  const r = spawnSync('bash', ['-c', program], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout;
}

const lines = (out) => out.split('\n');

test('AC1: lists the df header and the Windows drives only', { skip }, () => {
  const out = run({ df: [DF_HEADER, DF_C, DF_WSL] });
  assert.ok(lines(out).includes(DF_HEADER), out);
  assert.ok(lines(out).includes(DF_C), out);
  assert.ok(!out.includes('/mnt/wsl'), out);
  assert.ok(!out.includes('No Windows drives mounted'), out);
});

test('C1: without a Windows drive prints the message and no header', { skip }, () => {
  const out = run({ df: [DF_HEADER, DF_WSL] });
  assert.ok(lines(out).includes('No Windows drives mounted'), out);
  assert.ok(!out.includes(DF_HEADER), out);
  assert.ok(!out.includes('/mnt/wsl'), out);
});

test('AC2: wslinfo gives the version', { skip }, () => {
  const out = run({
    present: ['wslinfo', 'wsl.exe'],
    wslinfo: '[ "$1" = --version ] && echo 3.0.5.0',
    wslexe: 'echo "from wsl.exe"',
  });
  assert.ok(lines(out).includes('SUB WSL Version'), out);
  assert.ok(lines(out).includes('WSL version: 3.0.5.0'), out);
  assert.ok(!out.includes('from wsl.exe'), out);
});

test('C2: without wslinfo the wsl.exe output loses null bytes and CR', { skip }, () => {
  const format = utf16Format('WSL version: 3.0.5.0\r\nKernel version: 6.18\r\n');
  const out = run({ present: ['wsl.exe'], wslexe: `printf '${format}'` });
  assert.ok(lines(out).includes('WSL version: 3.0.5.0'), JSON.stringify(out));
  assert.ok(lines(out).includes('Kernel version: 6.18'), JSON.stringify(out));
  assert.ok(!out.includes('\0') && !out.includes('\r'), JSON.stringify(out));
});

for (const chosen of ['wslinfo', 'wsl.exe']) {
  test(`failure: ${chosen} fails without output`, { skip }, () => {
    const out = run({ present: [chosen] });
    assert.ok(lines(out).includes('SUB WSL Version'), out);
    assert.ok(lines(out).includes('Unable to get WSL version'), out);
    assert.ok(!lines(out).some((l) => l.startsWith('WSL version:')), out);
  });
}

test('without wslinfo and wsl.exe there is no WSL Version subsection', { skip }, () => {
  const out = run();
  assert.ok(!out.includes('WSL Version'), out);
  assert.ok(!out.includes('Unable to get WSL version'), out);
  assert.ok(lines(out).includes('SUB Windows Drives'), out);
});

test('C3: outside WSL prints only the warning', { skip }, () => {
  const out = run({ inWsl: false, present: ['wslinfo', 'wsl.exe'] });
  assert.ok(out.includes('Not running in WSL'), out);
  assert.ok(!out.includes('SUB '), out);
});
