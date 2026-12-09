#!/usr/bin/env node
// Scans every customer-facing text in a product map for leaks of internal detail.
// Usage: node scan.mjs <path/to/product-map.json> [--extra <denylist-extra.json>] [--repo <repo root>]
// The repo root defaults to the folder above the map's folder (product-guide/ sits at the root).
// Exit code 1 if anything is blocked.
import { dirname, resolve } from 'node:path';
import { loadJson, loadJsonIfExists, deriveDenylist, scanMap, repoRootOf } from './lib.mjs';

const args = process.argv.slice(2);
const opt = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const mapPath = args[0];
if (!mapPath) {
  console.error('Usage: node scan.mjs <product-map.json> [--extra <denylist-extra.json>] [--repo <repo root>]');
  process.exit(2);
}
const map = loadJson(mapPath);
const deny = deriveDenylist(map, opt('--extra') ? loadJsonIfExists(opt('--extra'), {}) : {});
const repoRoot = opt('--repo') ?? repoRootOf(dirname(resolve(mapPath)));
const findings = scanMap(map, deny, { repoRoot });

const blocked = findings.filter((f) => f.status === 'block');
const allowed = findings.filter((f) => f.status === 'allowed');
if (blocked.length) {
  console.log(`\nBLOCKED (${blocked.length}): rewrite or drop these; mechanism-like wording is allowed only if the exact text is shown to the customer (add displayedFacts with the UI text file as evidence)`);
  for (const f of blocked) console.log(`  - ${f.where}: ${f.kind} "${f.match}"${f.reason ? ` (${f.reason})` : ''}`);
}
if (allowed.length) {
  console.log(`\nALLOWED (${allowed.length})`);
  for (const f of allowed) console.log(`  - ${f.where}: ${f.kind} "${f.match}" (${f.reason})`);
}
if (deny.conflicts.length) {
  console.log(`\nInternal terms that also appear as customer labels (not blocked; check them): ${deny.conflicts.join(', ')}`);
}
console.log(blocked.length ? '\nBlocked.' : '\nNo blocking findings.');
process.exit(blocked.length ? 1 : 0);
