// The workflow() global of the simulated executors, as the probe of workflow composition saw the runtime
// (docs/reports/2026-11-30-sonda-composicao-workflows.md): a child runs on the parent's agent, parallel, phase, log and budget,
// args and the return cross as copies, a failure arrives as an exception, and nesting stops at one level.
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const CHILD_NAME = 'productivity-tools:release-specplan';
const CHILD_PATH = join(dirname(fileURLToPath(import.meta.url)), '..', 'release-specplan.js');
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;

const nested = async () => { throw new Error('workflow() cannot be called from within a child workflow — nesting is limited to one level. Inline the inner script or call its agents directly.'); };

// childSource replaces the child file, which is read only when the workflow is called; onCall({ name, args, result }) sees each completed call.
export function makeWorkflow({ agent, parallel, phase, log, budget }, { childSource, onCall } = {}) {
  return async function workflow(name, args) {
    if (name !== CHILD_NAME) throw new Error(`workflow('${name}'): no workflow with that name. Available: productivity-tools:release-workflow, ${CHILD_NAME}`);
    const text = (childSource === undefined ? readFileSync(CHILD_PATH, 'utf8') : childSource).replace('export const meta', 'const meta');
    let child;
    try { child = new AsyncFunction('args', 'agent', 'parallel', 'phase', 'log', 'budget', 'workflow', text); } catch (e) { throw new Error(`workflow('${name}'): ${e.name}: ${e.message}`); }
    const sent = structuredClone(args);
    const result = structuredClone(await child(structuredClone(args), agent, parallel, phase, log, budget, nested));
    if (onCall) onCall({ name, args: sent, result });
    return result;
  };
}
