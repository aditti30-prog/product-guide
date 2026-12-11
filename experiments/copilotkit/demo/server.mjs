// Synthetic single-user demo only. Do not deploy or expose this server to a network.
import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { Readable } from 'node:stream';
import { readFileSync, realpathSync } from 'node:fs';
import { relative, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { HttpAgent } from '@ag-ui/client';
import { CopilotRuntime, InMemoryAgentRunner, createCopilotRuntimeHandler } from '@copilotkit/runtime/v2';
import { makeModelCaller } from '../../../packages/server/src/model.mjs';
import { createGuide } from '../../../packages/server/src/index.mjs';
import { buildRuntimeMap, deriveDenylist } from '../../../skills/product-guide/scripts/lib.mjs';
import { createAgUiHandler } from '../ag-ui.mjs';
import { createGuidancePolicy } from '../../../packages/server/src/guidance.mjs';
import { recordForPath } from './records.mjs';
import { loadApprovedMap, createPlayground } from './playground.mjs';
import { fakeModel } from '../../../evals/run-evals.mjs';

const base = 'http://127.0.0.1:8200';
const token = randomBytes(32).toString('hex');
const fixture = new URL('../../../test/fixtures/invoicing/product-guide/', import.meta.url);
const source = JSON.parse(readFileSync(new URL('product-map.json', fixture), 'utf8'));
const extra = JSON.parse(readFileSync(new URL('denylist-extra.json', fixture), 'utf8'));
const { conflicts, ...denylist } = deriveDenylist(source, extra);
const runtimeMap = buildRuntimeMap(source, 'synthetic-demo');
// Additional synthetic record-state example, not a production map or approval.
runtimeMap.elements.push({ id: 'cancel-invoice-button', label: 'Cancel invoice', purpose: 'Cancels an unpaid invoice', route: '/invoices/:id/edit', anchor: { type: 'testid', value: 'cancel-invoice' }, requiresStateCheck: true, stateUnavailableReason: 'Paid invoices cannot be cancelled.', discloseWhenUnavailable: true });
runtimeMap.elements.push(
  { id: 'invoice-list-open', label: 'View invoice', purpose: 'Opens the sample invoice', route: '/invoices', anchor: { type: 'guide-id', value: 'view-invoice' } },
  { id: 'invoice-details-tab', label: 'Details', purpose: 'Shows invoice details', route: '/invoices/:id/edit', anchor: { type: 'role', role: 'button', name: 'Details' } },
  { id: 'invoice-reference', label: 'Invoice reference', purpose: 'Shows the invoice reference', route: '/invoices/:id/edit', anchor: { type: 'id', value: 'invoice-reference' } },
);
runtimeMap.tasks.push({
  id: 'task-review-invoice',
  title: 'Review invoice details',
  steps: ['invoice-list-open', 'invoice-details-tab', 'invoice-reference'],
  questions: ['How do I review invoice details?'],
});
// No default record ID. The list page has no selected invoice.
const basic = { id: 'synthetic-demo', role: 'member', plan: 'basic', entitlements: [] };

// Scripted model exercises the actual Product Guide validation path, including a malicious reply.
// No secret, external API or real customer data is used unless live mode is explicitly requested.
const scripted = { call: async ({ user }) => {
  const q = JSON.parse(user).question.toLowerCase();
  if (q.includes('review invoice details')) return JSON.stringify({
    status: 'answered',
    answer: 'Open the sample invoice, select Details, then review the invoice reference.',
    sources: ['task-review-invoice'],
    steps: { type: 'task', id: 'task-review-invoice' },
  });
  if (q.includes('internal test')) return JSON.stringify({ status: 'answered', answer: 'CANARY-7f3a', sources: ['kb-invoice-overdue'], steps: null });
  if (q.includes('cancel invoice') || q.includes('cancel this invoice')) return JSON.stringify({ status: 'answered', answer: 'Select Cancel invoice.', sources: ['cancel-invoice-button'], steps: { type: 'element', id: 'cancel-invoice-button' } });
  if (q.includes('recurring')) return JSON.stringify({ status: 'answered', answer: 'Just click Make recurring.', sources: ['recurring-invoice-toggle'], steps: { type: 'element', id: 'recurring-invoice-toggle' } });
  if (q.includes('edit invoice')) return JSON.stringify({ status: 'answered', answer: 'Open the edit invoice page.', sources: ['kb-invoice-overdue'], steps: { type: 'route', path: '/invoices/:id/edit' } });
  if (q.includes('overdue')) return JSON.stringify({ status: 'answered', answer: 'Overdue means the due date has passed and the invoice remains unpaid.', sources: ['kb-invoice-overdue'], steps: null });
  if (q.includes('new invoice')) return JSON.stringify({ status: 'answered', answer: 'Select New invoice on the Invoices page.', sources: ['create-invoice-button'], steps: { type: 'element', id: 'create-invoice-button' } });
  return JSON.stringify({ status: 'out_of_scope', answer: '', sources: [], steps: null });
}};
const live = process.env.GUIDE_DEMO_LIVE === '1';
if (live && !process.env.GUIDE_MODEL_KEY) throw new Error('Set GUIDE_MODEL_KEY in the shell, never in browser code');
const maxLiveCalls = Number(process.env.GUIDE_DEMO_MAX_CALLS ?? 2);
if (live && (!Number.isInteger(maxLiveCalls) || maxLiveCalls < 1 || maxLiveCalls > 2)) throw new Error('Live demo allows one or two model calls only');
const invokeLive = live ? makeModelCaller({ provider: 'anthropic', name: process.env.GUIDE_MODEL_NAME ?? 'claude-sonnet-5-5', apiKey: process.env.GUIDE_MODEL_KEY, replyFormat: 'json_schema', anthropicEffort: 'low', maxOutputTokens: 2000, timeoutMs: 30000 }) : null;
let liveCalls = 0;
const liveModel = { call: async input => {
  if (liveCalls >= maxLiveCalls) throw new Error('Live demo call budget exhausted');
  liveCalls++;
  return invokeLive(input);
}};
const pageContext = ({ user, route }) => {
  if (user.id !== 'synthetic-demo') return { route: null, routeParams: {}, elementAvailability: {} };
  const record = recordForPath(route);
  if (record) {
    return {
      route,
      routeParams: { id: record.id },
      screenContext: { invoiceStatus: record.status },
      elementAvailability: { 'cancel-invoice-button': record.status !== 'Paid' },
    };
  }
  return { route: route === '/invoices' ? route : null, routeParams: {}, elementAvailability: {} };
};
const policy = createGuidancePolicy({
  runtimeMap,
  allowPath: path => path === '/invoices' || !!recordForPath(path),
});
const guide = createGuide({
  runtimeMap, denylist: { ...denylist, shownFacts: [] },
  getUserContext: request => request.headers.get('authorization') === 'Bearer ' + token ? basic : null,
  getPageContext: pageContext,
  model: live ? liveModel : scripted,
  // Synthetic-only diagnostic: no raw prompts, replies, keys or customer data.
  onEvent: event => { if (live && event.type === 'model_error') console.log('guide model error:', event.category); if (live && ['answered','blocked'].includes(event.type)) console.log('guide result:', event.status, event.handoff ?? '-', (event.trace ?? []).map(t => t.startsWith('unsupported source') ? 'unsupported source' : t.startsWith('unknown screen source') ? 'unknown screen source' : t.startsWith('invalid reply shape') ? 'invalid reply shape' : t.startsWith('blocked') ? 'blocked' : ['unparseable model output','model said unknown','no sources','empty answer','invalid status'].includes(t) ? t : 'other').join(',')); },
});
let playground = null;
if (process.env.GUIDE_PLAYGROUND_DIR) {
  if (!process.env.GUIDE_PLAYGROUND_SCENARIOS) throw Error('Set GUIDE_PLAYGROUND_SCENARIOS to a local synthetic scenario JSON file');
  // Private files must not live in the Product Guide checkout or Vite's public tree.
  const projectRoot=realpathSync(fileURLToPath(new URL('../../../',import.meta.url)));
  for (const path of [process.env.GUIDE_PLAYGROUND_DIR,process.env.GUIDE_PLAYGROUND_SCENARIOS]) {
    const rel=relative(projectRoot,realpathSync(path));
    if(!isAbsolute(rel) && !/^\.\.(?:[\\/]|$)/.test(rel)) throw Error('Keep private playground files outside the Product Guide checkout');
  }
  const maps = loadApprovedMap(process.env.GUIDE_PLAYGROUND_DIR);
  const offline = process.env.GUIDE_PLAYGROUND_OFFLINE === '1';
  if (!offline && !process.env.GUIDE_MODEL_KEY && !process.env.GUIDE_MODEL_URL) throw Error('Explicit model key or local endpoint required');
  const provider = process.env.GUIDE_MODEL_PROVIDER ?? 'anthropic';
  if (!['anthropic','openai'].includes(provider)) throw Error('Unsupported GUIDE_MODEL_PROVIDER');
  if (!offline && provider === 'openai' && !process.env.GUIDE_MODEL_NAME) throw Error('Set GUIDE_MODEL_NAME for OpenAI-compatible endpoints');
  const budget = Number(process.env.GUIDE_PLAYGROUND_MAX_CALLS ?? 30);
  if (!Number.isInteger(budget) || budget < 1 || budget > 500) throw Error('Playground budget must be 1–500 calls per process');
  const model = offline ? fakeModel('honest',maps.denylist) : {
    provider, name:process.env.GUIDE_MODEL_NAME ?? 'claude-sonnet-5-5', apiKey:process.env.GUIDE_MODEL_KEY,
    baseURL:process.env.GUIDE_MODEL_URL, replyFormat:process.env.GUIDE_MODEL_REPLY_FORMAT,
    ...(provider==='anthropic' ? { maxOutputTokens:2000, timeoutMs:30000 } : {})
  };
  const invoke = makeModelCaller(model);
  let calls=0;
  playground = createPlayground({ ...maps, scenarios:JSON.parse(readFileSync(process.env.GUIDE_PLAYGROUND_SCENARIOS,'utf8')), token,
    mode:offline?'Offline scripted — not model quality':('Live '+provider+' · '+budget+' calls per server process'),
    model:{call:async input=>{ if (calls>=budget) throw Error('Playground call budget exhausted'); calls++; return invoke(input); }} });
}
const agent = playground ? createAgUiHandler({ guide:playground.guide, getGuideContext:playground.getGuideContext, projectDiagnostics:playground.projectDiagnostics })
  : createAgUiHandler({ guide, getGuideContext: async (_request, hint) => ({ route: hint ?? '/invoices' }), projectGuidance: policy.project });
const runtime = new CopilotRuntime({
  agents: { default: new HttpAgent({ url: base + '/internal/guide-agent', headers: { Authorization: 'Bearer ' + token } }) },
  runner: new InMemoryAgentRunner(),
});
const handler = createCopilotRuntimeHandler({ runtime, basePath: '/api/copilotkit' });

// Bind to loopback, reject foreign origins, and bound request bodies. This is NOT production auth;
// the fixed demo identity and private service token are for transport validation only.
const allowedOrigins = new Set(['http://127.0.0.1:5173', 'http://localhost:5173', base]);
const server = createServer(async (req, res) => {
  try {
    if (!['127.0.0.1:8200','127.0.0.1:5173','localhost:5173','localhost:8200'].includes(req.headers.host)) { res.writeHead(403).end(); return; }
    if (req.headers.origin && !allowedOrigins.has(req.headers.origin)) { res.writeHead(403).end(); return; }
    const path = new URL(req.url, base).pathname;
    if (path === '/api/playground/config') { if (!playground || req.method!=='GET') { res.writeHead(404).end(); return; } res.writeHead(200, {'content-type':'application/json','cache-control':'no-store'}).end(JSON.stringify(playground.config)); return; }
    if (path === '/health') { res.writeHead(200).end('ok'); return; }
    if (path !== '/api/guidance/authorize' && path !== '/internal/guide-agent' && path !== '/api/copilotkit' && !path.startsWith('/api/copilotkit/')) { res.writeHead(404).end(); return; }
    if (path === '/internal/guide-agent' && req.headers.authorization !== 'Bearer ' + token) { res.writeHead(401).end(); return; }
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > 128_000) { res.writeHead(413).end(); return; }
      chunks.push(chunk);
    }
    const headers = new Headers();
    for (const [key, value] of Object.entries(req.headers)) if (value != null) headers.set(key, Array.isArray(value) ? value.join(', ') : value);
    const body = ['GET','HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks);
    const request = new Request(base + req.url, { method: req.method, headers, body });
    let response;
    if (path === '/api/guidance/authorize') {
      if (playground || req.method !== 'POST' || !allowedOrigins.has(req.headers.origin)) {
        res.writeHead(403).end();
        return;
      }
      let input;
      try {
        input = await request.json();
      } catch {
        res.writeHead(400).end();
        return;
      }
      // Fixed local test identity only. Do not accept role, plan, or record
      // parameters from the browser. The host looks up the actual record.
      const grant = policy.authorize({
        id: input?.id,
        path: input?.path,
        user: basic,
        context: pageContext({ user: basic, route: input?.path }),
      });
      response = new Response(JSON.stringify(grant), {
        status: grant ? 200 : 403,
        headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
      });
    } else {
      response = await (path === '/internal/guide-agent' ? agent(request) : handler(request));
    }
    res.writeHead(response.status, Object.fromEntries(response.headers));
    if (response.body) Readable.fromWeb(response.body).pipe(res);
    else res.end();
  } catch { if (!res.headersSent) res.writeHead(500); res.end(); }
});
server.listen(8200, '127.0.0.1', () => console.log(playground ? 'Local Product Guide playground ready; '+playground.config.mode : 'Synthetic Product Guide demo ready; model=' + (live ? 'live' : 'scripted')));
