import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findRoute, resolveRoute, routeMatches } from '../src/routes.mjs';

test('matches Next.js single and catch-all segments with static route precedence', () => {
  const routes = ['/docs/[[...slug]]', '/docs/[...slug]', '/docs/[slug]', '/docs/setup'].map((path) => ({ path }));
  assert.equal(findRoute({ routes }, '/docs/setup/').path, '/docs/setup');
  assert.equal(findRoute({ routes }, '/docs/start').path, '/docs/[slug]');
  assert.equal(findRoute({ routes }, '/docs/start/install').path, '/docs/[...slug]');
  assert.equal(findRoute({ routes }, '/docs').path, '/docs/[[...slug]]');
  assert.equal(findRoute({ routes }, '/other'), null);
  assert.equal(routeMatches('/invoices/:id/edit', '/invoices/42/edit'), true);
  assert.equal(routeMatches('/[merchantId]/billing', '/billing'), false);
});

test('resolves catch-all links from safe parameter segments', () => {
  assert.equal(resolveRoute('/docs/[...slug]', { slug: ['start here', 'install'] }), '/docs/start%20here/install');
  assert.equal(resolveRoute('/docs/[[...slug]]'), '/docs');
  assert.equal(resolveRoute('/docs/[...slug]'), null);
  assert.equal(resolveRoute('/docs/[...slug]', { slug: [] }), null);
  assert.equal(resolveRoute('/[merchantId]/billing', { merchantId: '..' }), null);
  assert.equal(resolveRoute('/[merchantId]/billing', { merchantId: 'a/b' }), null);
});
