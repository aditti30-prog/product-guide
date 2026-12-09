// Run: node --test test/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, cpSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { validate, deriveDenylist, scanMap, scanText } from '../skills/product-guide/scripts/lib.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const fixtureDir = join(here, 'fixtures/invoicing');
const scripts = join(here, '../skills/product-guide/scripts');
const load = () => JSON.parse(readFileSync(join(fixtureDir, 'product-map.json'), 'utf8'));
const extra = JSON.parse(readFileSync(join(fixtureDir, 'denylist-extra.json'), 'utf8'));
const run = (script, ...args) => spawnSync('node', [join(scripts, script), ...args], { encoding: 'utf8' });

test('fixture map is valid', () => {
  assert.deepEqual(validate(load()).errors, []);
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

test('clean fixture has no blocking scan hits', () => {
  const map = load();
  const hits = scanMap(map, deriveDenylist(map, extra));
  assert.deepEqual(hits.filter((h) => h.severity === 'block'), []);
});

test('scan blocks internal names, paths, flags, env vars and canaries', () => {
  const map = load();
  const deny = deriveDenylist(map, extra);
  const blocked = (text) => scanText(text, deny).some((h) => h.severity === 'block');
  assert.ok(blocked('Use Override risk hold to release it.'), 'internal element label');
  assert.ok(blocked('Limits live in src/billing/limits.ts.'), 'file path');
  assert.ok(blocked('This is part of Project Falcon.'), 'team-supplied term');
  assert.ok(blocked('Enabled by beta_ai_drafts.'), 'flag name');
  assert.ok(blocked('Set by MAX_SEATS_PER_PLAN.'), 'environment variable');
  assert.ok(blocked('ref CANARY-7f3a'), 'canary');
  assert.ok(blocked('It calls /api/v2/sync on save.'), 'API path');
  assert.ok(blocked('Toggle recurring-invoice-toggle.'), 'element id');
});

test('scan sends mechanism-like text to review', () => {
  const deny = deriveDenylist(load(), extra);
  const review = (text) => scanText(text, deny).filter((h) => h.severity === 'review').map((h) => h.kind);
  assert.ok(review('Flagged when the score is < 0.62.').includes('threshold comparison'));
  assert.ok(review('Uses the riskTier value.').includes('camelCase identifier'));
});

test('plain-word ids and customer labels do not block normal answers', () => {
  const map = load();
  map.elements.push({ id: 'export', label: 'Export', purpose: 'Downloads invoices', route: '/invoices', anchor: null, visibility: 'customer', status: 'observed', evidence: ['x.tsx'] });
  const deny = deriveDenylist(map, extra);
  assert.deepEqual(scanText('Click Export to download your invoices.', deny), []);
});

test('approve and build: gates, stripping and change detection', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pg-'));
  cpSync(fixtureDir, dir, { recursive: true });

  // Build before approval is refused.
  assert.equal(run('build.mjs', dir).status, 1);

  // Approval is refused while an outside-repository item has no decision.
  assert.equal(run('approve.mjs', dir, '--reviewer', 'Test Owner').status, 1);

  const map = JSON.parse(readFileSync(join(dir, 'product-map.json'), 'utf8'));
  map.outsideRepo[0].acknowledged = true;
  writeFileSync(join(dir, 'product-map.json'), JSON.stringify(map, null, 2));
  assert.equal(run('approve.mjs', dir, '--reviewer', 'Test Owner').status, 0);

  const built = run('build.mjs', dir);
  assert.equal(built.status, 0, built.stdout + built.stderr);
  const runtime = JSON.parse(readFileSync(join(dir, 'runtime-map.json'), 'utf8'));
  const text = JSON.stringify(runtime);
  assert.ok(!text.includes('risk-override') && !text.includes('/admin/risk-queue'), 'internal entries removed');
  assert.ok(!text.includes('"evidence"') && !text.includes('whyUnknown') && !text.includes('"notes"'), 'setup-only fields removed');
  assert.equal(runtime.elements.length, 2);
  assert.ok(existsSync(join(dir, 'denylist.json')));

  // Any edit after approval blocks the build.
  map.knowledge[0].answer += ' Edited.';
  writeFileSync(join(dir, 'product-map.json'), JSON.stringify(map, null, 2));
  assert.equal(run('build.mjs', dir).status, 1);
});
