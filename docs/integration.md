# Server and widget integration

> Development reference only. See [release criteria](spec/product-guide-build-spec.md#8-evaluation-and-release-criteria) and [roadmap](ROADMAP.md). Do not deploy this demo to customers.

## Server (`@product-guide/server`)

The server side of Product Guide. For each customer question it picks approved facts from your `runtime-map.json`, makes **one** model call, then checks the reply with rules, not AI, before anything reaches the customer.

No dependencies. Node 18+. Works with any framework that speaks the Fetch API.

## Use

```js
import { createGuide } from '@product-guide/server';
import runtimeMap from './product-guide/runtime-map.json' with { type: 'json' };
import denylist from './product-guide/denylist.json' with { type: 'json' }; // server only

export const guide = createGuide({
  runtimeMap,
  denylist,
  // Only your app knows who is asking. Never trust role or plan sent by the browser.
  getUserContext: async (request) => {
    const session = await getSession(request);
    if (!session) return null;
    return { id: session.userId, role: session.role, plan: session.plan, entitlements: session.entitlements };
  },
  model: {
    provider: 'anthropic',              // or 'openai' for any OpenAI-compatible endpoint (OpenAI, Ollama, vLLM...)
    name: process.env.GUIDE_MODEL_NAME,
    apiKey: process.env.GUIDE_MODEL_KEY,
    baseURL: process.env.GUIDE_MODEL_URL, // optional
    // structuredOutput: false,          // only for endpoints without tool calling
  },
  handoff: { webhookUrl: process.env.GUIDE_HANDOFF_URL },
  onEvent: (e) => log('guide', e),        // never contains screen values
});

// Next.js App Router: app/api/guide/route.js
export const POST = (req) => guide.handler(req);
// app/api/guide/handoff/route.js
// export const POST = (req) => guide.handoffHandler(req);
```

**Express:** wrap with a Fetch `Request`:

```js
app.post('/api/guide', express.json(), async (req, res) => {
  const r = await guide.handler(new Request('http://local/api/guide', { method: 'POST', body: JSON.stringify(req.body), headers: req.headers }));
  res.status(r.status).json(await r.json());
});
```

## Dynamic routes

The server accepts Next.js segments `[id]`, `[...slug]`, and `[[...slug]]` alongside `:id` patterns. Send the current pathname, such as `/my-store/billing`, in `route` to enable screen context.

To generate dynamic links, return `routeParams` from `getUserContext`, for example `{ merchantId: session.merchantId }`. Use raw values from the authenticated workspace or another server-verified resource. Use string arrays for catch-all segments. This also works when the customer starts in the guide with no current pathname. If a required value is missing, the server omits the link.

## Request and response

The widget posts `{ question, route, anchorsPresent, screenContext, history }`. Only screen fields declared for that page are used; anything else is dropped. No free page text is accepted.

The response is `{ status, text, steps, link, handoff }`:
- `status`: `answered`, `unavailable` (feature not in their plan or role), `unknown`, or `out_of_scope`
- `steps`: elements to highlight, only from an approved task or a single available element
- `link`: one page the user can open
- `handoff`: `{ reason, routeTo }` with `routeTo` one of `sales`, `admin`, `support`

## Deterministic checks and their limits

| Rule | What happens if the model breaks it |
|---|---|
| Every answer cites a supplied fact or screen field (citation existence, not semantic entailment) | Missing or invalid sources become "unknown" with a support hand-off |
| Selected buttons and every task step are independently checked against the map and the verified role/entitlements; page links must be supplied route patterns | Same |
| A cited, disclosed locked feature is presented as available | Replaced with the approved description, the reason, and sales (plan) or admin (role) |
| Walkthroughs only from approved tasks | Other sequences are shown as text, without highlights |
| A structured step targets an element absent from the supplied current-page anchors | Replaced with "that option isn't showing on your screen" |
| "Why/when" answers end with the sales offer | Added by code, not left to the model |
| Outside-the-code topics (prices, limits, policies) | Only an approved answer is used; otherwise routed |
| Detected internal names, canaries, paths, identifiers, thresholds or unapproved prices | Reply blocked and logged as `blocked` |
| Any question about cost | Always offered the sales team |

The checks do not establish claim-level factual support, record-level authorization, trusted screen values, masking before transmission, or prose-only element availability. These remain release blockers. Host authentication and thread ownership must be implemented and tested independently.

`debug: true` adds the trace and raw model output to responses for evals. Never enable it in production.


## Synthetic CopilotKit reference demo

This loopback-only single-user synthetic app uses the actual CopilotKit v2 React popup, runtime and AG-UI HttpAgent. It keeps the existing Product Guide server and direct Anthropic connector. The default model is scripted, deliberately exercising both valid and invalid responses; no paid key is required by CI.

Node 22+, run from the repository root:
```sh
cd experiments/copilotkit/demo
```
Then:
```sh
npm ci
npm ls @ag-ui/client
npx playwright install chromium
npm run e2e
```
To inspect the UI manually, run npm run agent and npm run dev in separate terminals, then visit http://127.0.0.1:5173. Optional local live test: set GUIDE_DEMO_LIVE=1 and GUIDE_MODEL_KEY securely in the agent terminal; the default live model is Claude Sonnet 5.5. Never set the key in Vite/browser env variables. Do not expose the demo to the network.

The tests exercise runtime discovery, server-to-server authentication, actual browser popup rendering, plan restriction, and leak blocking. The sample app has fixed Basic Member identity and fixed page context; it is not a real multi-tenant auth implementation. No raw model stream or autonomous actions. The demo includes allowlisted guidance metadata, user-initiated highlights and approved links; it does not yet synchronize dynamic host state or provide multi-step follow-along. Before real deployment, integrate actual host identity, thread authorization, server-owned entity state, and dynamic screen context.

Dependency versions are experimental: CopilotKit packages are pinned to 1.90.2, AG-UI to 1.0.2, and CI verifies package resolution. If these versions are incompatible, report the failure rather than claiming integration success. Dependencies are locked; production adoption still requires a deployment and security review.

References: https://docs.copilotkit.ai/backend/copilot-runtime and https://docs.copilotkit.ai/reference/v2/components/CopilotPopup

## Guidance increment

The optional AG-UI CUSTOM event carries host-allowlisted guidance metadata only, after validated text. Browser code checks actual visibility, unique target, enabled state and hit testing at user click. A fixed public mapping is used for this synthetic demo, not a general dynamic product map adapter. Navigation accepts only known same-origin routes and the server supplies the record ID. No tool calls or automatic navigation. The demo retains fixed server page context, so cross-page context and multi-step state are still pending. A simple outline avoids an extra overlay dependency for this single-step use case. Browser tests cover the first highlight, disabled anchor and approved link.

## Live browser smoke

Run `npx playwright test --config live.config.mjs` with the dedicated test secret available in the shell. Exactly two synthetic UI questions, no retries, no browser trace, no real data. The agent uses the direct Anthropic caller and Sonnet 5.5. The Vite process unsets the key. These checks test observable FAQ and plan restriction behaviour, not comprehensive semantic correctness or production readiness.

Live requests are hard-capped server-side at two calls per process, independent of browser test behaviour. The layout reserves space for the popup on desktop to avoid highlighting a covered target.


## Host integration boundary

Mount createAgUiHandler({ guide }) at a host-authenticated POST route such as /api/guide-agent. The guide must be configured with trusted getUserContext and debug disabled. The endpoint ignores browser state, tools and forwarded identity. It emits completed validated text and, when a host-owned projector is configured, allowlisted guidance metadata in AG-UI SSE events. For the actual app, use CopilotKit's HttpAgent pointing to that route and its runtime's authentication and thread ownership checks. See [custom agent docs](https://docs.copilotkit.ai/agent-spec/backend/custom-ag-ui-agent) and [authentication](https://docs.copilotkit.ai/auth).

The synthetic browser tests verify the installed HttpAgent/runtime and CopilotPopup in a disposable app. Before production adoption, pin matching @ag-ui/client and @copilotkit/runtime versions; verify no cross-tenant thread history, no raw output, no model tool execution, and no client-supplied authorization. Add approved link/step metadata only after independently checking live DOM visibility. No production rollout from this synthetic reference implementation.
