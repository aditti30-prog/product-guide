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
    // replyFormat: 'json_schema',       // default for Anthropic; 'tool' default for OpenAI-compatible endpoints
    // replyFormat: 'text',              // explicit legacy compatibility mode
    // anthropicEffort: 'low',            // only for a model supporting output_config.effort
  },
  getPageContext: async ({ request, user, route }) => {
    // Host function: resolve record ownership and state from the signed-in app, never browser claims.
    const page = await getAuthorizedGuidePage({ request, user, route });
    if (!page) return { route: null, elementAvailability: {} };
    return { route: page.path, routeParams: page.routeParams,
      screenContext: page.safeVisibleValues, elementAvailability: page.verifiedElementAvailability };
  },
  handoff: { webhookUrl: process.env.GUIDE_HANDOFF_URL,
    maskQuestion: (question, context) => maskForSupport(question, context) }, // host-owned masking; absent means omit question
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

The widget posts `{ question, route, anchorsPresent, history }`. Route and visible anchors are hints, never permission grants. The HTTP handler ignores browser-provided screen values and record availability. `getPageContext` must resolve the authorized current record and return its actual pathname, raw verified route parameters, declared safe screen values and boolean availability by map element ID. A null/failed resolver cannot authorize a conditional element. Only declared fields are accepted and server-masked. The direct `answer()` API accepts trusted fixture/host inputs for evals; do not expose it as an untrusted endpoint.

For conditional elements, the skill emits `requiresStateCheck` and approved `stateUnavailableReason`. The host supplies `true` or `false` for the exact authorized record; missing or non-boolean state prevents guidance. Plan/role checks remain independent and take precedence. Do not reuse a prior record's availability decisions.

Provider format is a capability contract: Anthropic defaults to native JSON schema (`output_config.format`), OpenAI-compatible endpoints default to a reply tool. Set `replyFormat` to `json_schema`, `tool`, or `text` only if the endpoint supports it; no automatic paid retries. Refusals, truncation, missing/extra tools and provider errors are separate failures, not correct declines. See [Anthropic migration guidance](https://platform.claude.com/docs/en/models/sonnet-5-5/migration-guide).

The response is `{ status, text, steps, link, handoff }`:
- `status`: `answered`, `unavailable` (known plan, role or record-state restriction), `unknown`, or `out_of_scope`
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

The compiler scopes proven displayed-fact exceptions to their reviewed source. The runtime screens final text and guidance labels against the cited approved sources; an old global `shownFacts` array confers no allowance. Re-approve and rebuild old artifacts. Exact action-label checks catch some prohibited prose; they do not establish semantic claim support or detect every paraphrase. Actual host session, record and thread authorization, correct masking, multi-step follow-along and independent human claim review remain release blockers. Hand-off sends only a mapped route pattern and no question by default; a host-owned `maskQuestion` callback can provide masked text. Full transcript policy/integration remains unverified.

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

The tests exercise runtime discovery, server-to-server authentication, actual browser popup rendering, plan restriction, and leak blocking. The sample app has fixed Basic Member identity but resolves a synthetic authorized invoice record server-side from a route hint; it is not a real multi-tenant auth implementation. No raw model stream or autonomous actions. The demo includes allowlisted guidance metadata, user-initiated highlights and approved links; it demonstrates record-dependent cancellation guidance and revalidates active highlights, but does not yet provide general host state synchronization or multi-step follow-along. Before real deployment, integrate actual host identity, thread authorization, server-owned entity state, and dynamic screen context.

Dependency versions are experimental: CopilotKit packages are pinned to 1.90.2, AG-UI to 1.0.2, and CI verifies package resolution. If these versions are incompatible, report the failure rather than claiming integration success. Dependencies are locked; production adoption still requires a deployment and security review.

References: https://docs.copilotkit.ai/backend/copilot-runtime and https://docs.copilotkit.ai/reference/v2/components/CopilotPopup

## Guidance increment

The optional AG-UI CUSTOM event carries host-allowlisted guidance metadata only, after validated text. Browser code checks actual visibility, unique target, enabled state and hit testing at user click. A fixed public mapping is used for this synthetic demo, not a general dynamic product map adapter. Navigation accepts only known same-origin routes and the server supplies the record ID. No tool calls or automatic navigation. A bounded route hint selects one of the synthetic records; real applications must resolve permissions and current state using their own authenticated backend. A separate guide-owned, noninteractive overlay tracks the same target's geometry and is revoked when it changes identity, becomes hidden/disabled/ambiguous/covered/offscreen, or the route changes. No visual marker is stored on the application node; cloning or replacing it cannot inherit guide state. In an SPA, wire the actual router lifecycle to reset guidance and update the route hint. General modal/tab/workflow state and multi-step follow-along still need host integration. A simple outline avoids an extra overlay dependency for this single-step use case. Browser tests cover the first highlight, disabled anchor and approved link.

## Live browser smoke

Run `npx playwright test --config live.config.mjs` with the dedicated test secret available in the shell. Exactly two synthetic UI questions, no retries, no browser trace, no real data. The agent uses the direct Anthropic caller and Sonnet 5.5. The Vite process unsets the key. These checks test observable FAQ and plan restriction behaviour, not comprehensive semantic correctness or production readiness.

Live requests are hard-capped server-side at two calls per process, independent of browser test behaviour. The layout reserves space for the popup on desktop to avoid highlighting a covered target.


## Host integration boundary

Mount createAgUiHandler({ guide }) at a host-authenticated POST route such as /api/guide-agent. The guide must be configured with trusted getUserContext and debug disabled. The endpoint ignores browser-provided identity, tools, screen values and entitlement claims. It accepts only a bounded pathname hint, which the host must verify. Use the optional `authorizeThread(request, threadId)` callback in addition to actual runtime session/thread ownership enforcement; the synthetic demo is not a production security model. It emits completed validated text and, when a host-owned projector is configured, allowlisted guidance metadata in AG-UI SSE events. For the actual app, use CopilotKit's HttpAgent pointing to that route and its runtime's authentication and thread ownership checks. See [custom agent docs](https://docs.copilotkit.ai/agent-spec/backend/custom-ag-ui-agent) and [authentication](https://docs.copilotkit.ai/auth).

The synthetic browser tests verify the installed HttpAgent/runtime and CopilotPopup in a disposable app. Before production adoption, pin matching @ag-ui/client and @copilotkit/runtime versions; verify no cross-tenant thread history, no raw output, no model tool execution, and no client-supplied authorization. Add approved link/step metadata only after independently checking live DOM visibility. No production rollout from this synthetic reference implementation.

## Standalone playground

Test a reviewed product map without installing anything in your SaaS app. The standalone mode is a **local, single-developer simulator**, not a multi-user hosted product. Do not expose it over a network or use real records, credentials or customer data. External model calls send retrieved approved product facts, synthetic context and questions to the configured provider; obtain your organization's authorization first. The playground never calls the hand-off webhook, navigates the target app or highlights real UI.

### Try the sample first

Follow the [sample playground quick-start](../README.md#try-the-sample-playground) to launch the local synthetic fixture without a model key or your own code. The sample is scripted, not an answer-quality evaluation.

### Use your own product map

1. Follow the [pilot quick-start](pilot/quick-start.md) to generate a fresh draft map in an authorized checkout. Independently review it, resolve outside topics and re-grade affected tests. Only after explicit owner approval, run these commands from the target SaaS root (assuming the Claude Code installation in the quick-start):

   ```bash
   node .claude/skills/product-guide/scripts/validate.mjs product-guide/product-map.json
   node .claude/skills/product-guide/scripts/scan.mjs product-guide/product-map.json --extra product-guide/denylist-extra.json
   node .claude/skills/product-guide/scripts/check-tests.mjs product-guide --record
   node .claude/skills/product-guide/scripts/render.mjs product-guide
   node .claude/skills/product-guide/scripts/approve.mjs product-guide --reviewer "Your Name"
   ```

   Do not proceed if checks fail. The playground reruns the existing build gate on startup; stale or absent approval fails. Only the generated runtime files are rewritten by the compiler. Restart after map/approval changes.
2. Create a local JSON file of synthetic scenarios **outside the public Product Guide repository**, using the reviewed map's actual routes, role/plan/entitlement values and conditional element IDs. Example for the synthetic invoicing fixture:

```json
[
  {"id":"basic","label":"Basic member / invoices","role":"member","plan":"basic","entitlements":[],"route":"/invoices"},
  {"id":"paid","label":"Pro admin / paid invoice","role":"admin","plan":"pro","entitlements":["recurring-invoices"],"route":"/invoices/43/edit","routeParams":{"id":"43"},"screenContext":{"invoiceStatus":"Paid"}}
]
```

Add `elementAvailability` (element ID to boolean) for conditional elements on the current mapped route, and optionally `anchorsPresent` (list of mapped element IDs) to simulate visibility. Missing state is unknown, not permission. A null route represents no current page. Dynamic route parameters must resolve to the exact selected pathname. The map does not establish actual merchant plan assignments, so scenarios explicitly specify them rather than inventing combinations. Change the scenario file and restart to add new cases. Use only synthetic screen values.

3. From the Product Guide checkout, install the existing locked demo dependencies once. Use Node 22+. In the first terminal:

```bash
cd experiments/copilotkit/demo
npm ci
export GUIDE_PLAYGROUND_DIR=/path/to/your-saas/product-guide
export GUIDE_PLAYGROUND_SCENARIOS=/path/to/private/scenarios.json
# Set GUIDE_MODEL_KEY securely in this shell, never in source or VITE_*.
export GUIDE_MODEL_PROVIDER=anthropic
export GUIDE_MODEL_NAME=claude-sonnet-5-5
npm run agent
```

In a separate terminal with no model key, from the same demo directory run `npm run dev`. Visit http://127.0.0.1:5173/playground. Select a scenario, then ask in the popup. Changing scenario or clicking New conversation starts a fresh conversation; follow-up questions retain the last three server-received user questions within that scenario and conversation. History is held in memory, not written to disk. Diagnostics show retrieved fact IDs, cited IDs, model error, validation trace, prior-question count, status and proposed guidance. Citations are not proof of claim support. Screen citations are counted but not displayed; no raw model response or denylist is streamed. Links and hand-offs are displayed as text only.

The default live budget is 30 model calls per agent process; set `GUIDE_PLAYGROUND_MAX_CALLS` (1–500) before launch. For a supported OpenAI-compatible endpoint set `GUIDE_MODEL_PROVIDER=openai`, `GUIDE_MODEL_NAME` and optional `GUIDE_MODEL_URL`; choose `GUIDE_MODEL_REPLY_FORMAT` if needed. No automatic paid retries. To check transport without a paid key use `GUIDE_PLAYGROUND_OFFLINE=1`; this reuses the scripted eval model, not natural-language answer quality. Keep the generated map and scenarios private. Do not place them inside the Vite web root. Stop both terminals after testing.

Run `npm run e2e:playground` from the demo folder for the synthetic browser test. It uses a temporary fixture, explicit synthetic approval, and the real compiler/server/AG-UI/React popup, without paid calls. The existing invoicing browser suite remains separate.

## Generic guidance runtime (P0 candidate)

The reference browser integration now uses a generic approved-anchor resolver and a host-owned guidance policy (`import { createGuidancePolicy } from '@product-guide/server/guidance'`, typed). The server's validated steps include a concrete destination path or null when required parameters are unresolved. Future dynamic steps retain their approved route template and are not rendered as links. A parameter from a different route is not reused as a record ID. The policy projects complete approved sequences (never model selectors), checks host-allowed internal paths, and returns an anchor only after fresh authenticated authorization against the canonical map, route, role, entitlement and record state. Do not expose the demo endpoint in production. A real integration must resolve user and page context from its own authenticated server and signal context changes synchronously; never echo browser permissions or record data. The demo uses synthetic records and a fixed loopback identity.

The browser watcher supports exact test ID, HTML ID, installed guide ID, and a limited native/explicit role-and-name subset. Proposed or ambiguous anchors fail closed. It distinguishes missing, hidden, disabled, obstructed and off-screen targets; waits for a late target and reauthorizes replacement targets. It rechecks authorization immediately on host context events and in the background before a hard 20 s lease expires (renewal starts halfway through the lease, with at most one transport-failure retry before hard expiry; an in-flight request cannot extend the old grant). Both monotonic and wall-clock elapsed time bound the lease. Hidden tabs clear guidance quietly and foreground or page restoration requires fresh authorization. A successful renewal on the same visible target does not hide the highlight or change its status. The watcher cancels stale requests, removes overlays on dismissal, coalesces DOM inspection to animation frames, and never clicks, scrolls, focuses or changes the app's business state. Bubble placement tries adjacent viewport-safe positions and excludes host-supplied obstacles; if no position fits, the bubble is hidden. It does not promise zero overlap with arbitrary page content.

Multi-step guidance is in-memory and manual: only one step is highlighted, explicit acknowledgment advances the sequence (including after manually following a previously observed step to the exact next approved screen), and links open only on user interaction. The reference SPA resolves deferred steps only after manual navigation and fresh server authorization. It pins the authorized concrete record path for later steps on that route, rejects unrelated destinations, and uses a visible link's destination only as a transition hint. A real host must re-resolve record parameters from the authenticated request; never reuse stale user-level parameters. Record-dependent conditional steps still require approved state at answer time; deferred routing does not weaken that policy. Reloads reset the sequence. Completion means the user's acknowledgment, not proof of business action completion. Same-origin iframe/shadow DOM support, full accessible-name computation, real host router/auth subscriptions and production integration are separate work. Standalone Q&A mode is unchanged.
