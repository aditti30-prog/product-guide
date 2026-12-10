# @product-guide/server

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

## What the checks guarantee

| Rule | What happens if the model breaks it |
|---|---|
| Every answer cites a supplied fact or screen field (citation existence, not semantic entailment) | Missing or invalid sources become "unknown" with a support hand-off |
| Selected buttons and every task step are independently checked against the map and the verified role/entitlements; page links must be supplied route patterns | Same |
| A locked feature is never shown as available | Replaced with the approved description, the reason, and sales (plan) or admin (role) |
| Walkthroughs only from approved tasks | Other sequences are shown as text, without highlights |
| A button missing from the screen is never "click it" | Replaced with "that option isn't showing on your screen" |
| "Why/when" answers end with the sales offer | Added by code, not left to the model |
| Outside-the-code topics (prices, limits, policies) | Only an approved answer is used; otherwise routed |
| No internal names, canaries, paths, identifiers, thresholds or prices | Reply blocked and logged as `blocked` |
| Any question about cost | Always offered the sales team |

`debug: true` adds the trace and raw model output to responses for evals. Never enable it in production.
