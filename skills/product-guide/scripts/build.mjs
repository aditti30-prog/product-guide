#!/usr/bin/env node
// Builds runtime-map.json and denylist.json from an approved product map.
// Usage: node build.mjs <product-guide-dir>
import { writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import {
  loadJson, loadJsonIfExists, validate, sha256File, deriveDenylist, buildRuntimeMap, blockedScanMessages, printList, repoRootOf, isProvenFact, approvalManifest,
} from './lib.mjs';

const dir = process.argv[2];
if (!dir) {
  console.error('Usage: node build.mjs <product-guide-dir>');
  process.exit(2);
}
const fail = (title, items) => {
  printList(title, items);
  process.exit(1);
};

const mapPath = join(dir, 'product-map.json');
const map = loadJson(mapPath);

const { errors } = validate(map);
if (errors.length) fail('Map is invalid', errors);

const approval = loadJsonIfExists(join(dir, 'approval-record.json'), null);
const hash = sha256File(mapPath);
if (!approval?.approved) fail('Not built', ['No approval record. The owner must approve first (approve.mjs).']);
if (approval.mapSha256 !== hash) fail('Not built', ['product-map.json changed after approval. Get fresh approval.']);
if (JSON.stringify(approval.manifest) !== JSON.stringify(approvalManifest(resolve(dir), map))) fail('Not built', ['Reviewed artifacts or cited evidence changed, or approval manifest is missing. Get fresh approval.']);

const unacknowledged = (map.outsideRepo ?? []).filter((o) => o.acknowledged !== true).map((o) => o.id);
if (unacknowledged.length) fail('Outside-repository items without a decision', unacknowledged);

const deny = deriveDenylist(map, loadJsonIfExists(join(dir, 'denylist-extra.json'), {}));
const runtime = buildRuntimeMap(map, hash);

// Final check on all customer-facing text (the runtime map is built from exactly these entries).
const repoRoot = repoRootOf(resolve(dir));
const blocks = blockedScanMessages(map, deny, repoRoot);
if (blocks.length) fail('Customer text contains blocked content', blocks);

// Exact UI wording is authorized only within the approved source entry that owns it.
const entries = [...(map.routes ?? []), ...(map.elements ?? []), ...(map.tasks ?? []), ...(map.knowledge ?? []), ...(map.outsideRepo ?? [])]
  .filter(x => x.visibility === 'customer' || 'routing' in x);
const shownFactsBySource = Object.fromEntries(entries.map(x => [
  x.id ?? 'route:' + x.path,
  [...new Set((x.displayedFacts ?? []).filter(f => isProvenFact(f, repoRoot)).map(f => f.text))],
]).filter(([, facts]) => facts.length));
const { conflicts, ...rest } = deny;
const denylist = { ...rest, shownFactsBySource };
writeFileSync(join(dir, 'runtime-map.json'), JSON.stringify(runtime, null, 2) + '\n');
writeFileSync(join(dir, 'denylist.json'), JSON.stringify(denylist, null, 2) + '\n');
console.log(`Built runtime-map.json (${runtime.elements.length} elements, ${runtime.knowledge.length} knowledge entries) and denylist.json.`);
console.log('denylist.json is for the server only; never ship it to the browser.');
