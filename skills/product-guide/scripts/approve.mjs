#!/usr/bin/env node
// Records the owner's explicit approval of the current product map.
// Run only after the owner has said they approve.
// Usage: node approve.mjs <product-guide-dir> --reviewer "<name>"
import { writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { execSync } from 'node:child_process';
import { loadJson, loadJsonIfExists, validate, sha256File, printList, deriveDenylist, blockedScanMessages, repoRootOf, approvalManifest } from './lib.mjs';

const args = process.argv.slice(2);
const dir = args[0];
const reviewer = args[args.indexOf('--reviewer') + 1];
if (!dir || !args.includes('--reviewer') || !reviewer) {
  console.error('Usage: node approve.mjs <product-guide-dir> --reviewer "<name>"');
  process.exit(2);
}

const mapPath = join(dir, 'product-map.json');
const map = loadJson(mapPath);
const { errors } = validate(map);
if (errors.length) {
  printList('Cannot approve an invalid map', errors);
  process.exit(1);
}
const unacknowledged = (map.outsideRepo ?? []).filter((o) => o.acknowledged !== true).map((o) => `${o.id}: ${o.what}`);
if (unacknowledged.length) {
  printList('Each outside-repository item needs the owner\'s decision first', unacknowledged);
  process.exit(1);
}

const tests = loadJsonIfExists(join(dir, 'tests.json'), null);
if (!tests?.cases?.length) {
  printList('Cannot approve without test results', ['Write and grade tests.json, then run check-tests.mjs (see references/testing.md).']);
  process.exit(1);
}
if (tests.mapSha256 !== sha256File(mapPath)) {
  printList('Cannot approve: tests are stale', ['product-map.json changed after the tests were graded. Re-check and run check-tests.mjs --record.']);
  process.exit(1);
}

const deny = deriveDenylist(map, loadJsonIfExists(join(dir, 'denylist-extra.json'), {}));
const blocked = blockedScanMessages(map, deny, repoRootOf(resolve(dir)));
if (blocked.length) {
  printList('Cannot approve: customer text contains blocked content (run scan.mjs for details)', blocked);
  process.exit(1);
}

let repoRevision = 'unknown';
try {
  repoRevision = execSync('git rev-parse HEAD', { cwd: dir, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
} catch {}

const record = {
  approved: true,
  mapSha256: sha256File(mapPath),
  manifest: approvalManifest(resolve(dir), map),
  reviewer,
  approvedAt: new Date().toISOString(),
  repoRevision,
  testCases: tests.cases.length,
  testsPassed: tests.cases.filter((c) => c.verdict === 'pass').length,
};
writeFileSync(join(dir, 'approval-record.json'), JSON.stringify(record, null, 2) + '\n');
console.log(`Approved by ${reviewer}. Changes to reviewed artifacts or resolved evidence now need fresh approval.`);
