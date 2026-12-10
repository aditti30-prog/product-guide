# Real CopilotKit runtime + popup experiment

This loopback-only single-user synthetic app uses the actual CopilotKit v2 React popup, runtime and AG-UI HttpAgent. It keeps the existing Product Guide server and direct Anthropic connector. The default model is scripted, deliberately exercising both valid and invalid responses; no paid key is required by CI.

Node 22+, run from this folder:
```sh
npm install
npm ls @ag-ui/client
npx playwright install chromium
npm run e2e
```
To inspect the UI manually, run npm run agent and npm run dev in separate terminals, then visit http://127.0.0.1:5173. Optional local live test: set GUIDE_DEMO_LIVE=1 and GUIDE_MODEL_KEY securely in the agent terminal; the default live model is Claude Sonnet 5.5. Never set the key in Vite/browser env variables. Do not expose the demo to the network.

The tests exercise runtime discovery, server-to-server authentication, actual browser popup rendering, plan restriction, and leak blocking. The sample app has fixed Basic Member identity and fixed page context; it is not a real multi-tenant auth implementation. No raw model stream, actions, highlighting, links, or state synchronization yet. The disabled demo button is not a guidance target. The adapter currently emits text only. Before real deployment, integrate actual host identity and thread authorization, dynamic screen context, safe approved metadata, and live DOM checks.

Dependency versions are experimental: CopilotKit packages are pinned to 1.90.2, AG-UI to 1.0.2, and CI verifies package resolution. If these versions are incompatible, report the failure rather than claiming integration success. A lockfile and deployment review are required before adoption.

References: https://docs.copilotkit.ai/backend/copilot-runtime and https://docs.copilotkit.ai/reference/v2/components/CopilotPopup

## Guidance increment

The optional AG-UI CUSTOM event carries host-allowlisted guidance metadata only, after validated text. Browser code checks actual visibility, unique target, enabled state and hit testing at user click. A fixed public mapping is used for this synthetic demo, not a general dynamic product map adapter. Navigation accepts only known same-origin routes and the server supplies the record ID. No tool calls or automatic navigation. The demo retains fixed server page context, so cross-page context and multi-step state are still pending. A simple outline avoids an extra overlay dependency for this single-step use case. Browser tests cover the first highlight, disabled anchor and approved link.

## Live browser smoke

Run `npx playwright test --config live.config.mjs` with the dedicated test secret available in the shell. Exactly two synthetic UI questions, no retries, no browser trace, no real data. The agent uses the direct Anthropic caller and Sonnet 5.5. The Vite process unsets the key. These checks test observable FAQ and plan restriction behaviour, not comprehensive semantic correctness or production readiness.

Live requests are hard-capped server-side at two calls per process, independent of browser test behaviour. The layout reserves space for the popup on desktop to avoid highlighting a covered target.
