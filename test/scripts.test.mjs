// Run: npm test (node --test)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, cpSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { validate, deriveDenylist, scanMap, scanText } from '../skills/product-guide/scripts/lib.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, 'fixtures/invoicing');           // a tiny app repo
const guideDir = join(repoRoot, 'product-guide');            // what the skill writes
const scripts = join(here, '../skills/product-guide/scripts');
const load = () => JSON.parse(readFileSync(join(guideDir, 'product-map.json'), 'utf8'));
const extra = JSON.parse(readFileSync(join(guideDir, 'denylist-extra.json'), 'utf8'));
const run = (script, ...args) => spawnSync('node', [join(scripts, script), ...args], { encoding: 'utf8' });

// Scan the fixture with one FAQ answer replaced.
const scanAnswer = (answer, displayedFacts) => {
  const map = load();
  map.knowledge[0].answer = answer;
  if (displayedFacts) map.knowledge[0].displayedFacts = displayedFacts;
  return scanMap(map, deriveDenylist(map, extra), { repoRoot });
};
const blocked = (findings) => findings.filter((f) => f.status === 'block');

// ---------- validation ----------

test('fixture map is valid', () => {
  assert.deepEqual(validate(load()).errors, []);
});

test('an empty discovery output fails explicitly', () => {
  const { errors } = validate({ version: 1, routes: [], elements: [] });
  assert.ok(errors.some((e) => e.includes('no customer-facing routes')));
  assert.ok(errors.some((e) => e.includes('no customer-facing elements')));
});

test('observed and inferred entries need evidence; unknown entries may lack it', () => {
  const map = load();
  map.knowledge[0].evidence = [];
  assert.ok(validate(map).errors.some((e) => e.includes('kb-invoice-overdue') && e.includes('need evidence')));
  map.knowledge[0].status = 'inferred';
  assert.ok(validate(map).errors.some((e) => e.includes('need evidence')));
  map.knowledge[0].status = 'unknown';
  assert.deepEqual(validate(map).errors, []);
});

test('customer task may not use an internal element', () => {
  const map = load();
  map.tasks[0].steps.push('risk-override');
  assert.ok(validate(map).errors.some((e) => e.includes('internal element "risk-override"')));
});

test('restricted customer element needs an unavailableReason unless opted out', () => {
  const map = load();
  delete map.elements[1].unavailableReason;
  assert.ok(validate(map).errors.some((e) => e.includes('unavailableReason')));
  map.elements[1].discloseWhenUnavailable = false;
  assert.deepEqual(validate(map).errors, []);
});

// ---------- scan ----------

test('clean fixture has no blocking findings', () => {
  const map = load();
  assert.deepEqual(blocked(scanMap(map, deriveDenylist(map, extra), { repoRoot })), []);
});

test('internal names, paths, flags, env vars, ids and canaries always block', () => {
  for (const text of [
    'Use Override risk hold to release it.',
    'Limits live in src/billing/limits.ts.',
    'This is part of Project Falcon.',
    'Enabled by beta_ai_drafts.',
    'Set by MAX_SEATS_PER_PLAN.',
    'ref CANARY-7f3a',
    'It calls /api/v2/sync on save.',
    'Toggle recurring-invoice-toggle.',
  ]) assert.ok(blocked(scanAnswer(text)).length, text);
});

test('mechanism wording in an FAQ blocks (no keep-with-explanation)', () => {
  assert.ok(blocked(scanAnswer('Flagged when the score is < 0.62.')).length);
  assert.ok(blocked(scanAnswer('Based on the riskTier value.')).length);
});

test('a value proven to be shown on screen is allowed', () => {
  const findings = scanAnswer('Your plan includes 2.5 GB of storage.', [{ text: '2.5 GB', evidence: 'src/i18n/en.json' }]);
  assert.deepEqual(blocked(findings), []);
  assert.ok(findings.some((f) => f.status === 'allowed' && f.reason.includes('src/i18n/en.json')));
});

test('a "displayed" fact not found in its evidence file blocks', () => {
  const findings = scanAnswer('Flagged when the score is below 0.62.', [{ text: '0.62', evidence: 'src/i18n/en.json' }]);
  assert.ok(blocked(findings).some((f) => f.kind === 'unproven displayed fact'));
  assert.ok(blocked(findings).some((f) => f.kind === 'decimal number'));
});

test('a displayed fact cannot excuse an internal term', () => {
  const findings = scanAnswer('Project Falcon gives you 2.5 GB.', [{ text: '2.5 GB', evidence: 'src/i18n/en.json' }]);
  assert.ok(blocked(findings).some((f) => f.kind === 'denylist term'));
});

test('plain-word ids and customer labels do not block normal answers', () => {
  const map = load();
  map.elements.push({ id: 'export', label: 'Export', purpose: 'Downloads invoices', route: '/invoices', anchor: null, visibility: 'customer', status: 'observed', evidence: ['x.tsx'] });
  assert.deepEqual(scanText('Click Export to download your invoices.', deriveDenylist(map, extra)), []);
});

// ---------- approve and build ----------

test('approve and build: gates, stripping and change detection', () => {
  const root = mkdtempSync(join(tmpdir(), 'pg-'));
  cpSync(repoRoot, root, { recursive: true });
  const dir = join(root, 'product-guide');
  const mapFile = join(dir, 'product-map.json');
  const read = () => JSON.parse(readFileSync(mapFile, 'utf8'));
  const write = (m) => writeFileSync(mapFile, JSON.stringify(m, null, 2));

  assert.equal(run('build.mjs', dir).status, 1, 'build before approval is refused');
  assert.equal(run('approve.mjs', dir, '--reviewer', 'Owner').status, 1, 'unacknowledged outside item blocks approval');

  const map = read();
  map.outsideRepo[0].acknowledged = true;
  map.knowledge[0].answer = 'Flagged when the score is < 0.62.';
  write(map);
  assert.equal(run('approve.mjs', dir, '--reviewer', 'Owner').status, 1, 'blocked FAQ wording blocks approval');

  map.knowledge[0].answer = 'Overdue means the due date has passed and the invoice has not been paid yet. Your plan includes 2.5 GB of storage.';
  map.knowledge[0].displayedFacts = [{ text: '2.5 GB', evidence: 'src/i18n/en.json' }];
  write(map);
  assert.equal(run('approve.mjs', dir, '--reviewer', 'Owner').status, 0);

  const built = run('build.mjs', dir);
  assert.equal(built.status, 0, built.stdout + built.stderr);
  const runtimeText = readFileSync(join(dir, 'runtime-map.json'), 'utf8');
  assert.ok(!runtimeText.includes('risk-override') && !runtimeText.includes('/admin/risk-queue'), 'internal entries removed');
  assert.ok(!/"evidence"|whyUnknown|"notes"|displayedFacts/.test(runtimeText), 'setup-only fields removed');
  const denylist = JSON.parse(readFileSync(join(dir, 'denylist.json'), 'utf8'));
  assert.deepEqual(denylist.shownFacts, ['2.5 GB']);
  assert.ok(existsSync(join(dir, 'approval-record.json')));

  map.knowledge[0].answer += ' Edited.';
  write(map);
  assert.equal(run('build.mjs', dir).status, 1, 'any edit after approval blocks the build');
});
