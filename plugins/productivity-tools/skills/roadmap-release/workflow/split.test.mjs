// E119: what the release workflow shares with its child workflow of spec and plan.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as shared from '../../../lib/release-shared.mjs';
import { embedFile } from '../../../scripts/embed.mjs';

const PARENT = join(dirname(fileURLToPath(import.meta.url)), 'roadmap-release.js');
const SHARED = [
  'hasBlq', 'isHard', 'nextTier', 'sameFinding', 'VERIFY_EXEC', 'parseVerifyTag', 'matchesCriterion', 'normalizePlanAc', 'SEV', 'blocking', 'fmt', 'compact', 'reviewTruth',
  'MODEL_RANK', 'maxModel', 'effortFor', 'runReviewLoop', 'repeatRule', 'commandKey', 'oneLine', 'shq', 'collapseWs', 'asList', 'skipReview',
];

test('E119 T2: lib/release-shared.mjs exports exactly the declarations shared by the two workflows', () => {
  assert.deepEqual(Object.keys(shared).sort(), [...SHARED].sort());
});

test('E119 T2: the parent embeds lib/release-shared.mjs and the copy is current', () => {
  assert.ok(readFileSync(PARENT, 'utf8').includes('// <embed src="../../../lib/release-shared.mjs" exports="strip">'));
  assert.equal(embedFile(PARENT, { check: true }).stale, false);
});
