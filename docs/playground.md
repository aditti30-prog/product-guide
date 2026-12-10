# Local Product Guide playground

Test an approved product map in the actual CopilotKit chat without installing a widget in your application. This is a single-operator local QA tool, not a deployment or a real tenant/session test.

## 1. Generate and review the map

Follow the [discovery pilot](pilot/quick-start.md) on an authorized local checkout. Use the latest Product Guide skill (copy the entire directory). Keep all generated outputs in the app's local `product-guide/` folder; do not commit them to the public Product Guide repository. Review the map, resolve outside-repository decisions, independently review test cases and disclosure, then explicitly approve using the normal skill workflow. Do not approve just to run this tool.

The playground recompiles with the canonical `build.mjs` at startup, so stale approval, changed reviewed evidence or invalid text fails closed. It writes only the usual generated runtime/denylist files. It never edits application code or connects to the application. Restart it after a map or scenario edit.

## 2. Prepare synthetic scenarios

Create a private `scenarios.json` outside the public repository. A scenario is an explicit test account, screen and record state. Copy the actual role, plan, entitlement keys, route pattern, declared context field names and conditional element IDs from the reviewed map and verified plan definitions. Do not invent entitlement mappings. Use only fake record identifiers and fake screen values. Use `null` for a question without page context. Missing conditional state is unknown, not available.

For example, using the checked-in *invoicing* fixture (not Airshelf):

```json
[
  {
    "id": "basic",
    "label": "Basic member — invoice list",
    "user": { "role": "member", "plan": "basic", "entitlements": [] },
    "route": "/invoices"
  },
  {
    "id": "paid",
    "label": "Pro admin — paid invoice",
    "user": { "role": "admin", "plan": "pro", "entitlements": ["recurring-invoices"] },
    "route": "/invoices/:id/edit",
    "routeParams": { "id": "fake-42" },
    "screenContext": { "invoiceStatus": "Paid" },
    "elementAvailability": {},
    "anchorsPresent": []
  }
]
```

For an element marked `requiresStateCheck`, add its exact ID and a reviewed synthetic boolean to `elementAvailability` on its page. Use separate scenarios for available/unavailable/unknown states, plan/role differences, and missing anchors. Omit `anchorsPresent` when unknown; an empty array means no anchors visible. This data simulates state; it is not verified against a real dashboard. A scenario on a dynamic route needs synthetic values for its required URL parameters. A scenario cannot grant access to a restricted route. The developer controls these fixtures, not a real customer.

A coding agent can draft scenarios from the reviewed map. Ask it to create a private JSON file with actual role/plan combinations and verified entitlement keys, representative routes and synthetic states; do not let it infer undiscovered permissions or fill unknowns. Review the file yourself. No source changes or dashboard deploy.

## 3. Start the local playground

Node 22+, two terminal windows. In a local copy of Product Guide:

```bash
cd experiments/copilotkit/demo
npm ci
```

Terminal 1 (same folder, POSIX shell):

```bash
export GUIDE_PLAYGROUND_DIR="/absolute/path/to/app/product-guide"
export GUIDE_PLAYGROUND_SCENARIOS="/absolute/path/to/private/scenarios.json"
export GUIDE_PLAYGROUND_LIVE=1
export GUIDE_MODEL_PROVIDER=anthropic
export GUIDE_MODEL_NAME=claude-sonnet-5-5
export GUIDE_MODEL_EFFORT=low
export GUIDE_PLAYGROUND_MAX_CALLS=25
# Set GUIDE_MODEL_KEY securely in this shell only.
npm run agent
```

Use a dedicated test key with a spend limit. Use a model endpoint approved by your organization for sending retrieved product facts, synthetic screen context and questions. Local execution does not imply local inference. The existing server model contract supports an OpenAI-compatible endpoint with `GUIDE_MODEL_PROVIDER=openai`, optionally `GUIDE_MODEL_URL` and `GUIDE_MODEL_REPLY_FORMAT` (choose a supported format). No automatic retries. The per-process question budget is 1–100 (default 25); restarting resets it. No key or private directory belongs in Vite environment variables or the public repository.

Terminal 2 (same folder, with no key in its environment):

```bash
env -u GUIDE_MODEL_KEY npm run dev
```

Open **http://127.0.0.1:5173/playground**. Keep both servers on loopback; do not expose to a network or use a shared public machine. Pick a scenario and ask questions. Changing scenarios or pressing New conversation starts a new chat; follow-ups stay within the same scenario. Stop both processes when finished.

To try the UI without a real map or paid model, instead run `GUIDE_PLAYGROUND_FIXTURE=1 npm run agent` and start the same Vite frontend. This is the explicitly labeled scripted invoicing fixture, not evidence of model quality.

## 4. Evaluate

The inspection panel shows the validated outcome, suggested steps/page (never executed), simulated hand-off destination, retrieved fact IDs, model-cited IDs and validation decisions. Provider failures and budget exhaustion are distinct from answer quality. It does not show the raw model response, full denylist, source code or private evidence paths. IDs are developer-only, and valid citations are not proof of claim accuracy. Compare with the reviewed map. No transcript is written to disk by this harness; the local runtime keeps in-memory conversation state until stopped.

Check correct answers, incorrect claims, unnecessary fallbacks, role/plan/record-state differences, unsupported questions and disclosure probes. Use [evaluations](evaluations.md) for a separate reproducible batch evaluation with independent questions. Do not paste proprietary maps or transcripts into public issues.

Not tested by this playground: actual live DOM highlighting, screen synchronization, host auth, real tenant isolation, production hand-offs, multi-step walkthrough behavior in the dashboard. These require an authorized integrated test environment.
