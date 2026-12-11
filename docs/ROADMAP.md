# Product Guide — development roadmap

Updated 2026-12-11. This is an engineering plan, not a production readiness claim. Main is the canonical branch after [PR #12](https://github.com/aditti30-prog/product-guide/pull/12). The earlier experiment is consolidated; the demo remains synthetic.

## Evidence and decisions

- [Scripted browser integration run](https://github.com/aditti30-prog/product-guide/actions/runs/48442601060) passed, including user-initiated highlighting, missing/disabled anchor handling and navigation.
- [Live Sonnet browser run](https://github.com/aditti30-prog/product-guide/actions/runs/48442648437): FAQ passed; plan restriction failed. Actual browser output: "I can't confirm that detail here. Want me to connect you with our sales team?" This was safe but not useful enough; the expected Pro plan restriction was missing. Raw model sources are not in the artifact, so the exact selection error is unconfirmed.
- Sonnet model connector comparison: direct caller 26/26, SDK 18/26 successful. Retain direct caller; use CopilotKit custom agent, not its autonomous agent. No full quality or security certification from these tests.

## Engineering acceptance standard

- Diagnose the root cause and define the invariant before choosing a fix. Trace dependencies across skill instructions, schema, compiler, server, transport, browser, evals and documentation; change only affected layers.
- Preserve agreed product behavior and security boundaries. Test normal behavior, invalid and missing inputs, mixed restrictions, transitions, provider failures and regressions—not just the motivating example. No new dependency without demonstrated need.
- Verify the exact revision with Node 18/22 regressions and affected browser/integration tests. Use bounded real-model tests for provider contracts; never turn paid tests into an automatic routine. A safe fallback is not an answer-quality pass. Distinguish test evidence from assumptions and release readiness.
- For future engineering changes, use a reviewable candidate branch and merge only when required checks pass. Document migration/compatibility changes and any remaining independent evidence before marking a milestone complete.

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

P0 guidance candidate (PR #18, review follow-ups address deferred record binding, hard expiry, cancellation and readability): generic approved-map policy, explicit target states, delayed discovery and re-discovery, authorization lease and host context invalidation, adjacent bubble placement, manual cross-route sequence, and browser regression expansion. Review and verify in the candidate PR before merging. No Usertour implementation copied; no new dependency; no production readiness claim.

Standalone playground: approved-map loader, synthetic scenario contract, existing runtime and CopilotKit popup, explicit developer diagnostics. Merged in [PR #16](https://github.com/aditti30-prog/product-guide/pull/16) at `95cec0a`. Candidate verification: [84/84 Node 18/22 regressions](https://github.com/aditti30-prog/product-guide/actions/runs/48678485458), [11/11 dashboard browser tests and 1/1 playground browser test](https://github.com/aditti30-prog/product-guide/actions/runs/48678485336). Public users can run the sample without a model key or test their own approved map locally. No target deployment or private files in this repository. Independent SaaS discovery and live answer-quality testing remain outstanding.

Documentation consolidated after the architecture review: one root README, canonical specification, roadmap, historical log, integration and evaluations guides. Sales offers for why/when remain unchanged pending an explicit product decision. Editable knowledge authoring is deferred until pilot feedback warrants it.

Latest verified code at `a9c0b73`: [81/81 regression tests on Node 18/22](https://github.com/aditti30-prog/product-guide/actions/runs/48525940153) and [scripted browser suite](https://github.com/aditti30-prog/product-guide/actions/runs/48525939336). [Live Sonnet run at 2fa50a8](https://github.com/aditti30-prog/product-guide/actions/runs/48526107303): 2/2 passed (grounded FAQ and Pro-plan restriction), zero reported provider errors. Its code is the same as a9c0b73; only the one-time workflow trigger differs.


P0 live root cause: the [diagnostic run](https://github.com/aditti30-prog/product-guide/actions/runs/48524322225) captured HTTP 400 for both questions. [Anthropic documents](https://platform.claude.com/docs/en/models/sonnet-5-5/migration-guide) that Sonnet 5.5 rejects forced tools. The caller now chooses a supported reply format explicitly and distinguishes refusals, truncation, malformed provider responses and HTTP errors; the eval harness counts provider failures as incomplete. No question-specific workaround. The two-question smoke passed; broader independent live quality evaluation is outstanding.

P1 implementation: conditional availability is carried through discovery, schema, compilation, server-owned record context, retrieval, response validation and deterministic evals. The synthetic browser differentiates paid vs unpaid records for the same user and checks duplicate/disabled targets. Active-highlight invalidation uses a separate guide-owned overlay rather than a marker on app nodes. The regression covers cloned/replaced/disabled/hidden/removed/covered/offscreen targets, route changes and geometry tracking. This does not establish real host multi-tenant isolation or complete multi-step/modal/tab integration.

Security/compiler improvements: source-scoped displayed facts replace global exceptions; approval pins reviewed artifacts and resolvable evidence; final text and labels are screened; known unavailable action-label prose is checked; HTTP browser values cannot authorize record state; hand-off question omitted unless host masks it. These are deterministic improvements, not semantic claim-support proof. Unknown or unresolved source coverage and complete host integration still need independent validation.

P2 retrieval: reviewed alternate question forms on elements and tasks address vocabulary mismatch without a new retrieval engine. Named record scenarios, cited/supplied IDs, model-error coverage and false-fallback counts support evaluation. Independent reference inventory, claim labels, full live matrix, cost/quality baseline and usability study have not been completed. No automatic sales-routing change or editable authoring UI.

Do not run the paid suite on every push. Use scripted tests by default; target the smallest necessary live cases after offline checks. Never expose the test key to the browser or dependency installation.
