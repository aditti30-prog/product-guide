import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createAgUiHandler } from './ag-ui.mjs';
import { createSdkModel } from './ai-sdk.mjs';
import { createGuide } from '../../packages/server/src/index.mjs';
import { buildRuntimeMap, deriveDenylist } from '../../skills/product-guide/scripts/lib.mjs';

const fixture = new URL('../../test/fixtures/invoicing/product-guide/', import.meta.url);
const map = JSON.parse(readFileSync(new URL('product-map.json', fixture)));
const extra = JSON.parse(readFileSync(new URL('denylist-extra.json', fixture)));
const runtimeMap = buildRuntimeMap(map, 'test');
const denylist = deriveDenylist(map, extra);
const basic = { role: 'member', plan: 'basic', entitlements: [] };
const user = { role: 'admin', plan: 'pro', entitlements: ['recurring-invoices'] };
const make = (reply, getUserContext = () => user) => createGuide({
  runtimeMap, denylist, getUserContext, model: { call: async () => JSON.stringify(reply) }, debug: true,
});
const request = (overrides = {}, headers = {}) => new Request('http://local/agent', { method: 'POST',
  headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify({
    threadId: 'thread', runId: 'run', messages: [{ role: 'user', content: 'what does overdue mean' }], ...overrides,
  }) });
const events = async r => (await r.text()).trim().split('\n\n').map(s => JSON.parse(s.slice(6)));

test('approved response is emitted as one complete text event; no debug or tool events', async () => {
  const guide = make({ status: 'answered', answer: 'Overdue means the due date has passed.', sources: ['kb-invoice-overdue'] });
  const response = await createAgUiHandler({ guide })(request());
  assert.equal(response.status, 200);
  const e = await events(response);
  assert.deepEqual(e.map(x => x.type), ['RUN_STARTED','TEXT_MESSAGE_START','TEXT_MESSAGE_CONTENT','TEXT_MESSAGE_END','RUN_FINISHED']);
  assert.match(e[2].delta, /due date/);
  assert.ok(!JSON.stringify(e).includes('kb-invoice-overdue'));
});

test('blocked raw model output is never streamed', async () => {
  const guide = make({ status: 'answered', answer: 'CANARY-7f3a', sources: ['kb-invoice-overdue'] });
  const e = await events(await createAgUiHandler({ guide })(request()));
  assert.ok(!JSON.stringify(e).includes('CANARY-7f3a'));
  assert.match(e[2].delta, /not sure/);
});

test('browser identity and tools are ignored and unauthenticated requests fail', async () => {
  const guide = make({ status: 'answered', answer: 'Just click Make recurring.', sources: ['recurring-invoice-toggle'],
    steps: { type: 'element', id: 'recurring-invoice-toggle' } }, req => req.headers.get('authorization') === 'Bearer test' ? basic : null);
  const handler = createAgUiHandler({ guide });
  const input = { messages: [{ role: 'user', content: 'make recurring invoice' }], state: { role: 'admin', entitlements: ['recurring-invoices'] },
    forwardedProps: { role: 'admin' }, tools: [{ name: 'deleteInvoice' }] };
  assert.equal((await handler(request(input))).status, 401);
  const e = await events(await handler(request(input, { authorization: 'Bearer test' })));
  assert.ok(!JSON.stringify(e).includes('Just click'));
  assert.ok(!e.some(x => x.type.startsWith('TOOL_')));
  assert.match(e[2].delta, /Pro plan/);
});

test('SDK caller uses one buffered generation and returns only structured output', async () => {
  const calls = [];
  const model = createSdkModel({ model: {}, output: {}, generateText: async options => {
    calls.push(options);
    return { output: { status: 'answered', answer: 'Safe answer.', sources: ['fact'], steps: null }, text: 'RAW' };
  } });
  const raw = await model.call({ system: 'system', user: 'question' });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].maxRetries, 0);
  assert.ok(!('temperature' in calls[0]));
  assert.equal(JSON.parse(raw).answer, 'Safe answer.');
  assert.ok(!raw.includes('RAW'));
});

test('Anthropic caller omits deprecated sampling parameters for Haiku 5.5', async (t) => {
  const { makeModelCaller } = await import('../../packages/server/src/model.mjs');
  const seen = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    seen.push(JSON.parse(init.body));
    return new Response(JSON.stringify({ content: [{ type: 'text', text: '{"status":"unknown"}' }] }));
  };
  try {
    const call = makeModelCaller({ provider: 'anthropic', name: 'claude-haiku-5-5', apiKey: 'test-only' });
    await call({ system: 'system', user: 'question' });
    assert.equal(seen.length, 1);
    for (const key of ['temperature', 'top_p', 'top_k']) assert.ok(!(key in seen[0]), key);
  } finally {
    globalThis.fetch = original;
  }
});

test('guidance projection emits only host-allowlisted metadata, never raw selectors', async () => {
  const { createGuidancePolicy } = await import('../../packages/server/src/guidance.mjs');
  const projectDemoGuidance=createGuidancePolicy({runtimeMap,allowPath:p=>p==='/invoices'}).project;
  const guide = make({ status: 'answered', answer: 'Select New invoice.', sources: ['create-invoice-button'], steps: { type: 'element', id: 'create-invoice-button' } });
  const response = await createAgUiHandler({ guide, projectGuidance: projectDemoGuidance })(request({ messages: [{ role: 'user', content: 'new invoice' }] }));
  const event = (await events(response)).find(e => e.type === 'CUSTOM');
  assert.deepEqual(event.value.highlights, [{ id: 'create-invoice-button', label: 'New invoice', route: '/invoices', path: '/invoices' }]);
  assert.equal(event.value.navigation, null);
  assert.equal(projectDemoGuidance({ steps: [{ elementId: 'risk-override', route: '/admin/risk-queue' }], link: { path: '//evil.example' } }), null);
  assert.equal(projectDemoGuidance({ steps: [{ elementId: '__proto__', route: '/invoices' }], link: { path: '__proto__' } }), null);
});
test('blocked replies never invoke the guidance projector', async () => {
  const guide = make({ status: 'answered', answer: 'CANARY-7f3a', sources: ['kb-invoice-overdue'] });
  let called = false;
  const response = await createAgUiHandler({ guide, projectGuidance: () => { called = true; return { anything: true }; } })(request());
  assert.equal(called, false);
  assert.ok(!(await events(response)).some(e => e.type === 'CUSTOM'));
});


test('direct providers retain distinct payloads and shared HTTP failure handling', async () => {
  const { makeModelCaller } = await import('../../packages/server/src/model.mjs');
  const seen = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    seen.push({ url, ...init, body: JSON.parse(init.body) });
    if (seen.length > 2) return new Response('', { status: 429 });
    return new Response(JSON.stringify({ content: [{ type: 'text', text: 'A' }, { type: 'thinking', text: 'hidden' }], choices: [{ message: { content: 'B' } }] }));
  };
  try {
    const input = { system: 'rules', user: 'question' };
    const anthropic = makeModelCaller({ provider: 'anthropic', name: 'sonnet', structuredOutput: false, apiKey: 'test', baseURL: 'https://example.test/' });
    const openai = makeModelCaller({ provider: 'openai', name: 'model', structuredOutput: false, apiKey: 'test' });
    assert.equal(await anthropic(input), 'A');
    assert.equal(await openai(input), 'B');
    assert.equal(seen[0].url, 'https://example.test/v1/messages');
    assert.equal(seen[1].url, 'https://api.openai.com/v1/chat/completions');
    assert.equal(seen[0].headers['x-api-key'], 'test');
    assert.equal(seen[1].headers.authorization, 'Bearer test');
    assert.deepEqual(seen[0].body, { model: 'sonnet', max_tokens: 600, system: 'rules', messages: [{ role: 'user', content: 'question' }] });
    assert.deepEqual(seen[1].body, { model: 'model', messages: [{ role: 'system', content: 'rules' }, { role: 'user', content: 'question' }] });
    assert.ok(seen.every(r => r.method === 'POST' && r.signal instanceof AbortSignal && r.headers['content-type'] === 'application/json'));
    await assert.rejects(anthropic(input), /HTTP 429/);
    await assert.rejects(openai(input), /HTTP 429/);
  } finally { globalThis.fetch = original; }
});

test('AG-UI route hints cannot provide screen values or identity; thread callback can reject', async () => {
  let hint, requestedThread;
  const guide = make({ status: 'answered', answer: 'Overdue means the due date has passed.', sources: ['kb-invoice-overdue'] });
  const handler = createAgUiHandler({ guide, authorizeThread: (_request, id) => { requestedThread = id; return id === 'thread'; }, getGuideContext: (_request, route) => { hint = route; return { route: '/invoices' }; } });
  const denied = await handler(request({ threadId: 'other-thread', state: { productGuideRoute: '/admin/risk-queue' } }));
  assert.equal(denied.status, 403);
  assert.equal(requestedThread, 'other-thread');
  assert.equal(hint, undefined);
  const allowed = await handler(request({ state: { productGuideRoute: '/invoices/42/edit', role: 'admin', screenContext: { secret: 'CANARY-7f3a' } } }));
  assert.equal(allowed.status, 200);
  assert.equal(hint, '/invoices/42/edit');
  assert.ok(!JSON.stringify(await events(allowed)).includes('CANARY-7f3a'));
});
