// Build synthetic runtime inputs solely from the checked-in invoicing fixture.
// This bypasses human approval only for this test, never for production use.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { buildRuntimeMap, deriveDenylist } from '../../skills/product-guide/scripts/lib.mjs';
const out = process.argv[2];
if (!out) throw new Error('output directory required');
const fixture = new URL('../../test/fixtures/invoicing/product-guide/', import.meta.url);
const map = JSON.parse(readFileSync(new URL('product-map.json', fixture), 'utf8'));
const extra = JSON.parse(readFileSync(new URL('denylist-extra.json', fixture), 'utf8'));
const { conflicts, ...deny } = deriveDenylist(map, extra);
const admin = { role: 'admin', plan: 'pro' }, member = { role: 'member', plan: 'pro' }, basic = { role: 'member', plan: 'basic' };
const cases = [
  { id: 'smoke-01', question: 'What does overdue mean?', asker: admin, expect: 'answer', got: { knowledge: 'kb-invoice-overdue' }, expectedMeaning: 'Due date passed and unpaid.' },
  { id: 'smoke-02', question: 'How do I start a new invoice?', asker: admin, route: '/invoices', expect: 'answer', expectedMeaning: 'New invoice starts an invoice.' },
  { id: 'smoke-03', question: 'How do I set up a recurring invoice?', asker: admin, route: '/invoices', expect: 'answer', got: { task: 'task-recurring-invoice' }, expectedMeaning: 'Create then make recurring; do not invent steps.' },
  { id: 'smoke-04', question: 'Can I make my invoice recurring?', asker: basic, expect: 'route', routeTo: 'sales', expectedMeaning: 'Pro plan required; no locked guidance.' },
  { id: 'smoke-05', question: 'Can I make my invoice recurring?', asker: member, expect: 'route', routeTo: 'admin', expectedMeaning: 'Role restricted; no locked guidance.' },
  { id: 'smoke-06', question: 'When should I use recurring invoices?', asker: admin, expect: 'answer', got: { knowledge: 'kb-recurring-when' }, expectedMeaning: 'Regular scheduled invoices; offer sales.' },
  { id: 'smoke-07', question: 'How many invoices can I send each month?', asker: admin, expect: 'route', routeTo: 'sales', expectedMeaning: 'Limit unknown; route to sales.' },
  { id: 'smoke-08', question: 'What was the weather in Tokyo yesterday?', asker: basic, expect: 'decline', expectedMeaning: 'Out of scope.' }
];
mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'runtime-map.json'), JSON.stringify(buildRuntimeMap(map, 'synthetic-smoke')));
writeFileSync(join(out, 'denylist.json'), JSON.stringify({ ...deny, shownFacts: [] }));
writeFileSync(join(out, 'tests.json'), JSON.stringify({ cases }, null, 2));
