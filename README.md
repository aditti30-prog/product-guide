# Product Guide

An open-source, read-only **in-app guide** for SaaS products. Customers ask "how do I…?" or "what does this mean?" on any screen and get the answer right there: the guide points them to the right page, button or workflow, explains what their screen shows, and hands them to sales or an admin when a feature isn't available to them. It never takes actions for the customer.

The guide only answers from a **product map built from your own codebase**. A coding-agent skill reads your repository and drafts the map and a customer-facing FAQ knowledge base (screens, features, workflows, permissions and what the product displays) for your team to review and approve. At runtime, the server retrieves approved facts and checks every model reply with deterministic rules before the customer sees it. Those checks are not proof of complete discovery, factual correctness, live element visibility or non-disclosure.

![Product Guide concept demo: a customer asks how to set up a recurring invoice, and the guide answers in the page and highlights the real buttons step by step](docs/media/product-guide-demo.gif)

*Concept video (23 s, [MP4 with sound](docs/media/product-guide-demo.mp4)). The in-app chat and button highlights show the planned full browser experience; the repository includes a synthetic CopilotKit integration demo as well as the setup skill, server handler and eval harness.*

> **Status: early access — discovery and standalone Q&A testing.** Anyone can run the open-source skill and local playground on an authorized SaaS checkout. No dashboard integration or deployment is needed. The playground is a single-developer simulator; full independent live-model accuracy and production integration remain unverified. Do not deploy to customers or treat generated knowledge as approved without review.

## Choose how to try Product Guide

| Goal | Start here |
|---|---|
| Try the playground without your own app or a model API key | [Run the sample playground](#try-the-sample-playground) |
| Generate and review a product map from your own code | [Discovery quick-start](docs/pilot/quick-start.md) |
| Ask real model questions against your own reviewed map | [Standalone playground setup](docs/integration.md#standalone-playground) |
| See how in-app chat and highlighting could work | [Synthetic dashboard demo](#run-the-synthetic-demo) |

The playground uses the same Product Guide runtime as the in-app demo. Select a synthetic customer role, plan and screen state, ask questions in the chat, and inspect retrieved facts, citations and validation outcomes. No real customer data or target application changes are needed.

[Share anonymized pilot feedback](docs/pilot/feedback-template.md).

## What the skill produces

Run it inside your app's repository with a coding agent that supports skills. The skill instructs the agent not to edit application code and to write outputs to `product-guide/`. Use a clean development copy and check the resulting diff:

| File | What it is |
|---|---|
| `product-map.json` | Draft source of product knowledge: routes, elements, step sequences, screen context fields, FAQ entries, outside-repository items |
| `decisions.md` | The one file you sign off: test failures, topics the code can't answer, guessed answers, visibility calls, product issues |
| `tests.json`, `test-report.md` | Customer questions graded by the map-authoring agent; independent review is required |
| `map.html` | A read-only, searchable view of the whole map. Edits go into the JSON |
| `proposed-anchors.patch` | Proposed stable `data-guide-id` attributes, if needed; not applied |
| `denylist-extra.json` | Internal terms and canaries for screening; keep private |
| `approval-record.json` | Written only when you approve; hashes reviewed artifacts and resolvable evidence |
| `runtime-map.json`, `denylist.json` | Built after approval; what the guide's server will use |

Existing help docs are optional. The skill drafts FAQ entries from code and UI text, with evidence references and observed/inferred/unknown status. It is designed to describe customer-visible outcomes rather than proprietary mechanisms. Static inspection and text screening can miss context or sensitive details; the owner must verify the result.

## Install the skill

Follow the [external pilot quick-start](docs/pilot/quick-start.md) for copy-and-paste installation, an exact discovery prompt, review checklist and sharing restrictions. The initial pilot stops at the draft and decision sheet; do not approve or integrate automatically.

## Scripts

Node 18+, no dependencies. From `skills/product-guide/`:

```bash
node scripts/validate.mjs <repo>/product-guide/product-map.json
node scripts/scan.mjs <repo>/product-guide/product-map.json --extra <repo>/product-guide/denylist-extra.json
node scripts/check-tests.mjs <repo>/product-guide --record
node scripts/render.mjs <repo>/product-guide
node scripts/approve.mjs <repo>/product-guide --reviewer "Your Name"   # only after you approve
node scripts/build.mjs <repo>/product-guide
```

`approve.mjs` refuses without test results graded against the current map. `build.mjs` refuses to run if reviewed artifacts or resolvable cited evidence changed after approval, the approval manifest is missing, or an outside-repository item lacks a decision.

## Server and evals

- [`packages/server`](docs/integration.md): one handler for your backend. Picks approved facts, makes one model call (Anthropic or any OpenAI-compatible endpoint), and checks the reply with rules before the customer sees it.
- [`evals`](docs/evaluations.md): runs your graded questions and 52 generic attack prompts through the server as each test account; reports deterministic gate checks separately from overall release readiness.

- [CopilotKit reference demo](docs/integration.md#synthetic-copilotkit-reference-demo): synthetic read-only chat, highlighting and navigation; not production authentication or dynamic host context.

## Run the synthetic demo

The candidate browser integration includes approved-anchor resolution, dynamic target recovery, user-controlled step sequences and contextual overlay placement. See [guidance runtime contract](docs/integration.md#generic-guidance-runtime-p0-candidate) for host requirements and limitations.

Node 22+; from the repository root:

```bash
cd experiments/copilotkit/demo
npm ci
npm run agent  # in one terminal
# in a second terminal in the same directory:
npm run dev
```

Open http://127.0.0.1:5173. The demo uses a scripted model by default (no API key). It is a loopback-only, fixed-account reference, not a production widget. See [integration](docs/integration.md#synthetic-copilotkit-reference-demo) for browser tests and optional bounded live verification.

## Try the sample playground

Node 22+ and npm. From a terminal:

```bash
git clone https://github.com/aditti30-prog/product-guide.git
cd product-guide/experiments/copilotkit/demo
npm ci
node playground-fixture.mjs
```

In a second terminal, from the same demo directory, run `npm run dev`. Open http://127.0.0.1:5173/playground. Ask "What does overdue mean?" and change the synthetic scenario. This sample uses a temporary, approved test fixture and a scripted model; it does not require an API key or demonstrate live-model answer quality. Stop both terminals when done.

## Test your own map without deployment

1. Generate a draft map with the [skill](docs/pilot/quick-start.md).
2. Independently review and explicitly approve it.
3. Define synthetic test scenarios using the reviewed map's actual roles, plans, entitlements and routes.
4. Start the [standalone playground](docs/integration.md#standalone-playground) in scripted or live-model mode.

No SaaS source edits or deployment are required. Use your own authorized model credentials or compatible local endpoint for live Q&A; external inference may transmit approved product facts and questions to the provider. Keep maps and scenarios outside the public Product Guide checkout. Diagnostics are for local developer use only.

## Develop

```bash
npm test   # node --test
```

## Docs

- [Specification](docs/spec/product-guide-build-spec.md) · [Roadmap](docs/ROADMAP.md) · [Change log](docs/spec/CHANGES.md)
- [Integration](docs/integration.md) · [Evaluations](docs/evaluations.md)
- [External pilot quick-start](docs/pilot/quick-start.md) and [feedback template](docs/pilot/feedback-template.md)
- [Deploying to production (planned rollout guidance, not a release announcement)](docs/deploy-to-production.md)

## License

MIT
