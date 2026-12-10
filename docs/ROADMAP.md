# Product Guide — development roadmap

Updated 2026-12-10. This is an engineering plan, not a production readiness claim. Main is the canonical branch after [PR #12](https://github.com/aditti30-prog/product-guide/pull/12). The earlier experiment is consolidated; the demo remains synthetic.

## Evidence and decisions

- [Scripted browser integration run](https://github.com/aditti30-prog/product-guide/actions/runs/48442601060) passed, including user-initiated highlighting, missing/disabled anchor handling and navigation.
- [Live Sonnet browser run](https://github.com/aditti30-prog/product-guide/actions/runs/48442648437): FAQ passed; plan restriction failed. Actual browser output: "I can't confirm that detail here. Want me to connect you with our sales team?" This was safe but not useful enough; the expected Pro plan restriction was missing. Raw model sources are not in the artifact, so the exact selection error is unconfirmed.
- Sonnet model connector comparison: direct caller 26/26, SDK 18/26 successful. Retain direct caller; use CopilotKit custom agent, not its autonomous agent. No full quality or security certification from these tests.

## Milestones and exit criteria

| Priority | Work | Exit criteria |
|---|---|---|
| P0 | Runtime quality and safe routing | Known restricted features explain approved restrictions; cited unresolved topics use correct destination; no raw output or locked steps; all regression and targeted live tests pass. Distinguish fallbacks from successful refusals. |
| P1 | Dynamic context and navigation | Discover conditional rendering/enabling and record-level restrictions; real host session and thread authorization; server-owned entity state; allowlisted page and visible element context cannot confer permission; revalidate guidance on route/state changes. Browser tests cover stale, missing, duplicate and disabled anchors, modals/tabs and record transitions. |
| P1 | Remaining release blockers | Independent semantic claim support; prose-only restricted/missing-element mentions; trusted/masked screen and handoff values; complete approval manifest; verify all final response paths. Early-return external/unavailable text screening is implemented in PR #12 but not exhaustively verified. |
| P2 | Discovery and knowledge compiler | Reconciled inventory of routes/screens/roles/entitlements; observed evidence path and source validation; unresolved coverage explicitly reported; no unsupported knowledge compiled as fact; full approval manifest and independent tests. |
| P2 | Retrieval and independent evaluation | Measure false fallbacks, question-level correctness, retrieval failures and cost against independently written questions; use existing FAQ question forms first, add aliases only for demonstrated misses. No hybrid retrieval without evidence. |
| P3 | Reuse-first refactor | Evaluate Ajv, search libraries and evaluation frameworks separately against existing fixtures. Keep product-specific guardrails and questions. Adopt only demonstrated improvements with pinned dependencies. |
| P4 | Automated installation | Coding agent detects framework, generates approved context and anchor integration, reuses official CopilotKit integration guidance, and validates proposed changes before application. No automatic unsafe business actions. |
| P5 | Independent SaaS validation | Unfamiliar public OSS application with seeded accounts; compare discovery, accuracy, permissions, usefulness and integration effort against an unassisted baseline. No private code without authorization. |
| P6 | Public release | Reproducible demo, independent eval report, installation docs, known limitations, security review and reviewed PRs. |

## Current increment

Documentation consolidated after the architecture review: one root README, canonical specification, roadmap, historical log, integration and evaluations guides. Sales offers for why/when remain unchanged pending an explicit product decision. Editable knowledge authoring is deferred until pilot feedback warrants it.

Consolidated regression verification: 64/64 on Node 18 and 22, and 7/7 scripted browser tests passed. Live model confirmation on the consolidated implementation is pending.


P0: distinguish feature eligibility from generic limits in model instructions; expose approved unavailable explanation to model for eligible disclosure only; route unknown replies with validated external citations; prefer cited locked feature over generic external topic; screen fixed approved text. Add regression cases. This does not guarantee the model always cites the correct topic. Live confirmation pending. P1 remains pending: the demo is intentionally synthetic and fixed-context.

Do not run the paid suite on every push. Use scripted tests by default; target the smallest necessary live cases after offline checks. Never expose the test key to the browser or dependency installation.
