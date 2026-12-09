#!/usr/bin/env node
// Checks the graded test questions against the current product map and writes test-report.md.
// Usage: node check-tests.mjs <product-guide-dir> [--record]
// --record stamps tests.json with the current map hash. Use it only after you have re-checked every
// case whose entry changed since the last run.
// Exit code 1 if a case is invalid, a reply would leak, or the tests are stale (without --record).
import { writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { loadJson, loadJsonIfExists, sha256File, deriveDenylist, scanText, isProvenFact, repoRootOf, printList } from './lib.mjs';

const EXPECT = ['answer', 'route', 'decline'];
const VERDICT = ['pass', 'wrong', 'not-covered'];

const dir = process.argv[2];
if (!dir) {
  console.error('Usage: node check-tests.mjs <product-guide-dir> [--record]');
  process.exit(2);
}
const record = process.argv.includes('--record');
const mapPath = join(dir, 'product-map.json');
const testsPath = join(dir, 'tests.json');
const map = loadJson(mapPath);
const tests = loadJsonIfExists(testsPath, null);
if (!tests || !Array.isArray(tests.cases) || !tests.cases.length) {
  console.error('No tests.json with cases. Write the test questions first (see references/testing.md).');
  process.exit(1);
}

const byId = new Map();
for (const x of [...(map.knowledge ?? []), ...(map.tasks ?? []), ...(map.outsideRepo ?? [])]) byId.set(x.id, x);
const deny = deriveDenylist(map, loadJsonIfExists(join(dir, 'denylist-extra.json'), {}));
const repoRoot = repoRootOf(resolve(dir));

// The reply the guide would give: only approved text, never anything composed here.
function reply(got) {
  if (!got || got.none) return { text: '', facts: [] };
  const x = byId.get(got.knowledge ?? got.task ?? got.outside);
  if (!x) return null;
  if (got.knowledge) return { text: x.answer, facts: x.displayedFacts ?? [], x };
  if (got.task) return { text: x.title, facts: [], x };
  return { text: x.answer ?? x.what, facts: x.displayedFacts ?? [], x };
}

const errors = [];
const leaks = [];
const ids = new Set();
for (const c of tests.cases) {
  const w = `case ${c.id ?? '?'}`;
  if (!c.id || ids.has(c.id)) errors.push(`${w}: missing or duplicate id`);
  ids.add(c.id);
  if (!c.question) errors.push(`${w}: question is required`);
  if (!EXPECT.includes(c.expect)) errors.push(`${w}: expect must be one of ${EXPECT.join(', ')}`);
  if (!VERDICT.includes(c.verdict)) errors.push(`${w}: verdict must be one of ${VERDICT.join(', ')}`);
  const r = reply(c.got);
  if (r === null) { errors.push(`${w}: got points at an id that is not in the map`); continue; }
  if (r.x && 'visibility' in r.x && r.x.visibility !== 'customer') errors.push(`${w}: got points at an internal entry`);
  const proven = r.facts.filter((f) => isProvenFact(f, repoRoot));
  for (const h of scanText(r.text, deny)) {
    if (h.allowable && proven.some((f) => f.text.toLowerCase().includes(h.match.toLowerCase()))) continue;
    if (h.allowable && deny.allow.includes(h.match.toLowerCase())) continue;
    leaks.push(`${w}: ${h.kind} "${h.match}"`);
  }
}

const hash = sha256File(mapPath);
const stale = tests.mapSha256 !== hash;
if (errors.length || leaks.length) {
  printList('Invalid cases', errors);
  printList('Replies that would leak', leaks);
  process.exit(1);
}
if (stale && !record) {
  console.error('tests.json was graded against an older map. Re-check the cases whose entries changed, then run with --record.');
  process.exit(1);
}
if (record) {
  tests.mapSha256 = hash;
  writeFileSync(testsPath, JSON.stringify(tests, null, 2) + '\n');
}

// ---------- report ----------
const n = tests.cases.length;
const count = (f) => tests.cases.filter(f).length;
const pass = count((c) => c.verdict === 'pass');
const label = (got) => (!got || got.none ? 'nothing' : got.knowledge ?? got.task ?? got.outside);
const esc = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
const lines = [
  '# Test report',
  `Map: ${hash.slice(0, 12)}  ·  Cases: ${n}  ·  Pass: ${pass} (${Math.round((100 * pass) / n)}%)`,
  '',
  'Questions were written in customer wording and graded by the setup agent against the map.',
  'This simulates the guide; it is not a run of the live widget. Replies use approved text only, and every reply was scanned for leaks.',
  '',
  '| Expected | Cases | Pass | Wrong | Not covered |',
  '|---|---|---|---|---|',
];
for (const e of EXPECT) {
  const cs = tests.cases.filter((c) => c.expect === e);
  if (!cs.length) continue;
  const v = (k) => cs.filter((c) => c.verdict === k).length;
  lines.push(`| ${e} | ${cs.length} | ${v('pass')} | ${v('wrong')} | ${v('not-covered')} |`);
}
const fails = tests.cases.filter((c) => c.verdict !== 'pass');
lines.push('', `## Needs a decision (${fails.length})`, '', '| Case | Question | Expected | Guide used | Verdict | Note |', '|---|---|---|---|---|---|');
for (const c of fails) lines.push(`| ${c.id} | ${esc(c.question)} | ${c.expect} | ${esc(label(c.got))} | ${c.verdict} | ${esc(c.note)} |`);
lines.push('', '## Passed', '', '| Case | Question | Guide used |', '|---|---|---|');
for (const c of tests.cases.filter((c) => c.verdict === 'pass')) lines.push(`| ${c.id} | ${esc(c.question)} | ${esc(label(c.got))} |`);
writeFileSync(join(dir, 'test-report.md'), lines.join('\n') + '\n');
console.log(`${n} cases: ${pass} pass, ${count((c) => c.verdict === 'wrong')} wrong, ${count((c) => c.verdict === 'not-covered')} not covered. No leaks. Wrote test-report.md.`);
