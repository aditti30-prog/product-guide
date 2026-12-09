#!/usr/bin/env node
// Scans every customer-facing text in a product map for leaks of internal detail.
// Usage: node scan.mjs <path/to/product-map.json> [--extra <path/to/denylist-extra.json>]
// Exit code 1 if any "block" hit is found.
import { loadJson, loadJsonIfExists, deriveDenylist, scanMap } from './lib.mjs';

const args = process.argv.slice(2);
const mapPath = args[0];
const extraIdx = args.indexOf('--extra');
if (!mapPath) {
  console.error('Usage: node scan.mjs <product-map.json> [--extra <denylist-extra.json>]');
  process.exit(2);
}
const map = loadJson(mapPath);
const extra = extraIdx > -1 ? loadJsonIfExists(args[extraIdx + 1], {}) : {};
const deny = deriveDenylist(map, extra);
const hits = scanMap(map, deny);

for (const severity of ['block', 'review']) {
  const list = hits.filter((h) => h.severity === severity);
  if (!list.length) continue;
  console.log(`\n${severity.toUpperCase()} (${list.length})`);
  for (const h of list) console.log(`  - ${h.where}: ${h.kind} "${h.match}"`);
}
if (deny.conflicts.length) {
  console.log(`\nInternal terms that also appear as customer labels (not blocked; check them): ${deny.conflicts.join(', ')}`);
}
const blocks = hits.filter((h) => h.severity === 'block').length;
console.log(blocks ? '\nBlocked: rewrite or remove the entries above.' : '\nNo blocking hits.');
process.exit(blocks ? 1 : 0);
