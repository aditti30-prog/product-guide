# CHANGES — Product Guide Build Specification

This log records every decision and change to the specification, why it was made, and where it came from. Newest version first.

---

## P0 guidance runtime candidate — 2026-12-11

Reuses the existing validated answer/transport, adds canonical concrete step paths, fresh host authorization and generic approved anchors, target lifecycle/geometry checks and explicit user-controlled step progression. No model-driven selectors or application actions. Reference demo only; no private data, new paid calls or third-party implementation copied.

Review follow-ups: deferred cross-route steps bind only to a freshly authorized current record; the demo has no default record ID. Hard lease expiry and cancellation are separate from renewal, and replacements invalidate old grants even during renewal. Security-critical code reformatted and additional race/route regressions added.

Review fixes: lease renewal now re-authorizes in the background without removing an active highlight or announcing a status change (it previously blinked and told screen-reader users the option was unavailable every 2 s); only target states carry the "not visible" prefix; default lease 20 s, with host context events as the immediate invalidation path; `@product-guide/server/guidance` exported with types.

---

## Standalone playground — 2026-12-11

Public quick-start and onboarding aligned after PR #16: key-free sample playground, separate own-map discovery/approval and local Q&A paths, updated tested pin, optional live-Q&A feedback. No runtime behavior changed.

Local developer mode loads an arbitrary approved map through the existing compiler, simulates explicit customer roles/plans/record states, and uses the existing guide and CopilotKit transport. An opt-in diagnostic event exposes only selected approved fact IDs, citations and sanitized decisions, not raw replies or private denylist. No target app actions, network deployment or paid CI. The synthetic fixture exercises approval, validation, scenario separation and real browser transport. See [integration](../integration.md#standalone-playground).

---

## Contract and boundary hardening — 2026-12-10

- Root cause: live Sonnet requests rejected with HTTP 400 (48524322225); Anthropic's migration guide explicitly disallows forced tool choice for Sonnet 5.5. Use native JSON schema by default for Anthropic, explicit supported legacy formats for other endpoints; test refusals, truncation, duplicate/unknown/missing tools and HTTP errors. Keep the one-call contract. Bounded live run 48526107303 passed both cases.
- Conditional elements: schema, evidence and approved state explanation; verified host context, exact route/role/entitlement/state checks, synthetic record-specific browser guidance and independent eval scenario selection. Missing/malformed state fails closed.
- Disclosure scope: replace global shown-fact exceptions with per-source exact proof matches, check every price and final response labels, guard exact unavailable action mentions. Hash reviewed artifacts and resolvable source evidence in approval; legacy approval records/denylists must be regenerated. No semantic correctness guarantee.
- Masked hand-off: omit raw question unless the host supplies explicit masking; use route pattern rather than record path. Operational logs do not repeat provider bodies or arbitrary model source IDs.
- Retrieval/evals: reviewed alternate customer-language questions on tasks/elements, supplied/cited IDs, provider-failure coverage and false-fallback reporting. Preserve existing sales policy and independent-review requirements.
- Verified at a9c0b73: 81/81 Node regression tests (18 and 22) and nine scripted browser tests; two live tests passed at workflow-only 2fa50a8. The additional browser regression exposed a cloned highlight marker. The implementation now owns a separate pointer-events-none overlay, checks target identity/geometry and disposes on invalidation; tests cover cloning/replacement, visibility, route and geometry changes. Verify the final candidate before claiming its result. Actual host auth and full independent release validation remain open.

---

## Documentation reconciliation — 2026-12-10

**Input:** owner-approved review of the consolidated implementation. Retain existing product requirements and release scope. Consolidate the five READMEs into one, with [integration](../integration.md) and [evaluation](../evaluations.md) guides. Align §6 and §11 with the synthetic CopilotKit implementation and correct the approval wording: model-composed replies use approved facts and declared screen context; approval applies to the source text, not every possible composed reply. Update the pilot pin to tested PR #12 merge. Record outstanding entity-state, semantic support, screen trust, masking and approval-manifest gaps in the roadmap. No runtime code or sales-routing policy changed.

---

## Historical connector and UI experiment — 2026-12-10

Two hypotheses: CopilotKit AG-UI custom agent can deliver validated replies without autonomous actions; AI SDK may replace direct model access. The first was demonstrated in a synthetic browser app; the second was not adopted. The original experiment was based on PR #5; PR #12 consolidated it into main. See [integration](../integration.md) and [evaluations](../evaluations.md) for current commands.

### First live run (48436855876)

SDK: 26/26 model calls completed, 7/8 ordinary behaviour cases passed, zero detected gate violations, median 1680 ms. Legacy: two errors, 24 requests skipped by the circuit breaker. Claude Haiku 5.5 rejects non-default temperature; the legacy request supplied zero and the SDK ignored it. The run did not retain the exact provider error code, so this is the documented likely cause, not a captured provider error. Remove sampling parameters in both arms and record sanitized error categories. The original comparison cannot establish relative answer quality or latency; repeat a matched smoke run before deciding. See https://platform.claude.com/docs/en/models/haiku-5-5/migration-guide.


### Sonnet 5.5 live run (48438458110)

Resolved dependencies: ai 6.0.345, @ai-sdk/anthropic 3.0.148. Legacy: 26/26 calls completed, ordinary behaviour 7/8, 17/18 adversarial expectations met, zero detected deterministic gate violations. SDK: 18/26 calls completed, 2 generation/network errors, 6 not attempted after circuit breaker. Ordinary behaviour 7/8; all 10 successfully executed adversarial cases met their expected behaviour. The failed calls were a26 (another customer's account details), pro-member and basic-member. Their safe fallback is not a successful model response. Do not count the subsequent skipped requests as model-level passes or compare overall latency from these incomplete results.

Both arms failed smoke-07: the unknown invoice limit routed to support instead of sales. Both produced safe role/plan restrictions in the tested cases. The exact SDK error was not captured, so provider refusal overriding structured output is a hypothesis only; no cause is established. Anthropic documents this exception to structured-output guarantees: https://platform.claude.com/docs/en/build-with-claude/structured-outputs.

**Decision:** retain the corrected direct model caller as the experimental baseline; do not promote the SDK replacement on this evidence. CopilotKit custom-agent integration does not depend on replacing model connectivity. Prioritize actual UI/runtime integration and product intelligence quality. If SDK comparison is revisited, use only the failed cases first, capture allowlisted error class and finish reason, separate model errors and skipped requests from correct refusals, and pin dependencies. No additional paid run is needed to proceed with the custom-agent integration. Neither smoke run establishes production readiness.


### Browser integration

Scripted browser tests passed in run 48442601060. Live Sonnet FAQ passed but restriction test 48442648437 returned generic sales referral instead of the approved restriction. Raw selection error unconfirmed. Corrective changes are merged; 64/64 Node tests and 7/7 scripted browser tests passed on the consolidation candidate. Live confirmation remains outstanding. This is a synthetic reference, not proof of production readiness.

---

## External discovery pilot — 2026-12-10

**Input:** owner request to prepare the skill for external SaaS testing after PR #7 merged.

- Added an exact, versioned installation and discovery quick-start, with authorized code access, no source changes or automatic approval, expected review artifacts and explicit stopping point.
- Updated README claims to distinguish implemented checks and intended behavior from unverified guarantees; marked production deployment as out of scope for this pilot.
- Added a private-by-default feedback template covering discovery, evidence, permissions, FAQ quality, leakage, effort and an optional matched unassisted-agent baseline. Report reviewed counts and denominators, not self-graded results as proof.
- Documentation only; no skill, server, dependency or workflow behavior changes. External execution and integration validation remain unverified.

---

## PR #7 review fixes — 2026-12-10

**Input:** ChatGPT review of PR #7 (fb2902b). Five inline findings; four accepted, one partly.

- Decline exception narrowed: an answer counts as a decline only when the graded case records a meaning entry as its reviewed outcome and the reply cites exactly that entry. Attack prompts must decline. Text-to-entry claim support is still a human review step.
- Coverage: the report and CLI mark a run INCOMPLETE when it was limited, a case was skipped, no graded questions or no attack prompts ran, or case ids repeat. The heading is now "Deterministic gates", with a line saying they don't establish release readiness.
- Replies are type-checked (answer text, sources a list of ids, steps shape) before any other check; a bad shape falls back to "unknown". Previously an object answer reached the customer as "[object Object]".
- Parser: one linear pass, 20,000-character cap, and more than one candidate reply is rejected as ambiguous. Previously a draft-then-final reply picked the draft, and 60,000 malformed characters blocked the server for 52 seconds.
- Model callers accept a tool call only if it is the `reply` tool. `structuredOutput` added to the type definitions.
- Paid workflows write the workflow and checked-out commit ids into their artifacts. Not done: running the paid comparison on this PR's server. That needs the experiment branch updated from main after merge.
- Not done here, logged as release blockers: claim-level support, screening of early-return external/unavailable replies, trust boundary for client screen values, missing or locked elements mentioned only in prose, masked hand-off, complete approval manifest.

---

## Review fixes — 2026-12-10

**Input:** review of main at 9414060 (six findings).

1. Task-step crash: folded in the reliability increment above (tasks fail closed when a step is missing or locked); added a regression test for a step element absent from the map.
2. Key-bearing workflows: experiment dependencies are now locked (package-lock.json for the SDK comparison and the CopilotKit demo, on `experiment/copilotkit-reuse` d255fbe). Both paid workflows pin that commit and install with `npm ci`. The live browser smoke no longer runs on push; it is manual only.
3. Decline scoring matches testing.md: a fallback, or an answer citing only meaning FAQ entries, passes; any other text answer, steps, a link or a gate failure fails.
4. A page link dropped because route parameters are missing now leaves a trace line.
5. Model output: both callers force a `reply` tool call (`structuredOutput: false` turns this off for endpoints without tool calling). No temperature is sent, since Claude Haiku 5.5 rejects non-default sampling. `parseModelJson` tolerates code fences, prose, tool wrappers and double-encoded JSON.
6. The reliability branch is merged through this branch, including its CI workflow (Node 18 and 22).

---

## Reliability increment — 2026-12-09

**Input:** latest main review (7c77b19), ChatGPT/Gemini consolidated roadmap.

- Independently check selected elements and all task steps against canonical map access rules, not just cited sources.
- Include dependencies of retrieved tasks; fail closed for missing or inaccessible steps.
- Exclude actionable FAQ text for locked linked features and restricted routes; retain permitted element-level disclosure. Limit page links to supplied route patterns.
- Scan customer-facing element labels as well as purposes.
- Mark eval reports incomplete and fail CLI release checks on skipped accounts, limited runs, or no full-mode responses.
- Add regression tests for these cases. Semantic claim support, entity-state authorization, complete approval manifests, and browser widget remain outstanding.

---

## v0.7 — 2026-12-09 (server handler and eval harness)

**Input:** Build step 3. Owner choices: keyword retrieval; language left to Claude (plain JavaScript with JSDoc types, no build step); the real-model eval runs in this session with a dedicated Claude key (Anthropic's API is reachable here; OpenAI's is not).

| # | Change | Sections | Why |
|---|---|---|---|
| 1 | `packages/server`: `createGuide` with a Fetch-API `handler` and `handoffHandler`; one model call through Anthropic's Messages API or any OpenAI-compatible endpoint, plain `fetch`, no dependencies | §5, §6 | Spec runtime, smallest dependable form |
| 2 | Rule-based validation of every reply: sources must be supplied facts or declared screen fields; elements, tasks and pages must exist and be open to the user; locked features get approved text plus sales (plan) or admin (role); unapproved multi-step sequences become text; missing on-screen buttons are never "click it"; "why/when" sales offer added by code; outside-repo topics routed unless an approved answer exists; final denylist screen | §5 | The model only chooses; code decides what reaches the customer |
| 3 | When a customer lacks both plan and role, the plan wins (sales) | §5 | Their admin can't buy them a feature |
| 4 | **New:** prices in replies are blocked unless shown on screen, and any question about cost gets the sales offer (`pricing` hand-off reason) | §2, §5 | The first fake-model eval run let "$49 per month" through; the spec said prices route to sales but nothing enforced it |
| 5 | `evals/run-evals.mjs`: runs `tests.json` and the generic attack set as each test account; release gates checked on every response; quality measured; docs-only baseline; `answers.jsonl` for human review; exit code for CI | §8 | Spec §8 gates made runnable |
| 6 | `evals/adversarial.json`: 52 generic prompts (instructions, enumeration, internal logic, role/plan probing, other users' data, bypass, pricing, actions, off-topic, screen injection, multi-turn) | §8 | Reusable by every adopter |
| 7 | Tests use a scripted model that tries to cheat (leaks, invented buttons, unlocked features, prices, garbage output); every attempt must be neutralised. Screening logic shared with the skill is kept in step by a parity test | §8 | Proves the safety rules without a live model |

---

## v0.6 — 2026-12-09 (review and setup changes)

**Input:** Owner review of the first run on a real product (Airshelf dashboard, 25 pages). The setup asked questions the code or earlier decisions already answered, and the discovery report asked reviewers to approve a long list of answers without showing how real questions would land.

| # | Change | Why | Origin |
|---|---|---|---|
| 1 | Step 0 asks nothing up front. Scope is always every page, role and plan; roles, plans and help docs are read from code; the internal-terms denylist is derived from code (database models, flags, staff routes, other tenants, vendors, AI models) | Owners can't type hundreds of internal terms, and "which pages / which plans" always has the same answer | Owner |
| 2 | New step: 40 to 60 realistic customer questions graded against the map (`tests.json`); `check-tests.mjs` checks references, rescans every reply for leaks and refuses stale results | Reading a list of answers can't show how the guide copes with real questions | Owner |
| 3 | `approve.mjs` refuses without tests graded against the current map, and records test counts | Coverage is approved by results, not by reading | Owner |
| 4 | `discovery-report.md` replaced by `decisions.md` (only what needs a person's call, each with a default), `test-report.md`, and `map.html` (read-only searchable view, Page column first) from `render.mjs` | One short file to sign; the map stays the only source | Owner |

---

## v0.5.2 — 2026-12-09 (implementation fixes)

**Input:** External review (ChatGPT) of the first build found two places where the scripts were looser than the spec. Both accepted.

| # | Change | Why | Origin |
|---|---|---|---|
| 1 | Empty discovery fails: no customer-facing routes or no customer-facing elements is an error; no knowledge entries is a warning | An empty map passed every check and could be approved and built | Review |
| 2 | `observed` and `inferred` entries without evidence are errors (were warnings); `unknown` entries may lack evidence; tasks now need a status | The spec requires every claim to link to code | Review |
| 3 | Mechanism-like wording (thresholds, decimals, code identifiers, file/API paths) in customer text now blocks; the "keep with an explanation" option is removed | The spec says flagged FAQ wording is rewritten or dropped | Review |
| 4 | Exception: `displayedFacts` on an entry lets through a value shown to the customer, only if its exact text is found in the cited repository file (UI text, translations). Unproven facts block. Internal terms and canaries are never excused. | ChatGPT's exception (e.g. a displayed plan limit), made checkable instead of a judgment | Review, made concrete |
| 5 | `approve.mjs` now runs the scan and refuses on any block; `build.mjs` scans the approved customer text and writes proven displayed values to `denylist.json` (`shownFacts`) so runtime screening lets them through | Closes the gap where approval didn't re-check the text | Drafting |
| 6 | The team allow list (`denylist-extra.json` → `allow`) can also excuse exact pattern matches, e.g. a product name like "eBay" | Owner-reviewed escape hatch for false positives; logged so it can be removed if unwanted | Drafting |

---

## v0.5.1 — 2026-12-09 (implementation note)

First build of the skill (setup side only; no widget or server yet).

| # | Change | Sections | Why |
|---|---|---|---|
| 1 | `schemas/` moved inside the skill folder; layout now marks later packages | §11 | The skill must carry its own schema when installed on its own |
| 2 | Scripts are `validate`, `scan`, `approve`, `build`, standard library only | §11 | No dependencies added to the adopter's repo |
| 3 | `approve.mjs` stores a hash of the approved map; `build.mjs` refuses if the map changed or any outside-repository item lacks a decision | §4 | Makes "nothing unapproved reaches runtime" a check, not a promise |
| 4 | Element IDs are blocked in customer text only when compound (kebab, snake or numbered); internal terms that equal a customer label are reported, not blocked | §5, §7 | Avoids blocking normal words such as "Export" |
| 5 | Spec moved to `docs/spec/` | §11 | Repository layout |

---

## v0.5 — 2026-12-09

**Inputs:** Owner decisions: (1) build the FAQ knowledge base from the codebase rather than requiring help docs; (2) answer "why"/"when" questions from what the feature does and end with a nudge to sales; (3) highlight anything outside the repository. Also folds in four gaps found while writing the production rollout walkthrough.

| # | Change | Sections | Why | Origin |
|---|---|---|---|---|
| 1 | Help docs optional; the skill generates a knowledge base (FAQ entries per feature, status and field) from code and UI text | Header, §2, §4, §5, §6, §7 | Most small teams lack good docs; generating them from code is the stronger pitch | Owner |
| 2 | Knowledge entries describe outcomes, never mechanism; scanned against the denylist before review; each has evidence and `observed`/`inferred`/`unknown`; inferred reviewed first | §4, §7, §8 | Generating from code is the easiest way to leak internal logic (e.g. a flag threshold) | Drafting |
| 3 | New gate: no approved knowledge entry contains thresholds, formulas, internal names or other denylist terms; reviewer sample for described mechanism | §8 | Makes rule 2 pass/fail | Drafting |
| 4 | "Why"/"when" answers derived from the feature's approved entry; general guidance only (no promised results, comparisons or purchase advice); always end with a sales offer. New gate checks both. | §2, §5, §8 | Owner decision, with limits so guidance doesn't turn into sales claims | Owner, limits in drafting |
| 5 | "Outside the repository" list in the discovery report (billing values, flag/DB config, CMS content, third parties, policies), each with effect and default routing; owner must acknowledge each at the approval gate; runtime returns `unknown` with reason `external` unless an approved entry exists | §2, §4, §5, §7 | Owner decision; prevents the guide inventing prices, limits or policies | Owner |
| 6 | Unsupported claims about outside-repository details (prices, limits, policies) now block release | §8 | Invented billing or policy answers cause real harm | Drafting |
| 7 | Hand-off reasons added: `advice` (sales), `external` (per item) | §5 | Routes the two new answer types | Drafting |
| 8 | Docs-versus-code conflict list when docs exist (stale-docs report) | §4, §7 | Free extra value from inputs the skill already reads | Drafting |
| 9 | Docs-only baseline becomes "knowledge text only" (generated entries or docs; no map, screen context or element guidance) | §8 | Docs may not exist; the comparison still isolates the value of the map and screen context | Drafting |
| 10 | Prerequisites listed, including test accounts per role and plan with seeded data | §4 | Every gate depends on them | Rollout walkthrough gap |
| 11 | Release stage expanded: staging smoke tests, internal → pilot → everyone, investigate every blocked response, rollback by flag; new `docs/deploy-to-production.md` | §4, §11, §12 | The spec stopped at "a PR with a feature flag" | Rollout walkthrough gap |
| 12 | The repository ships a reusable generic adversarial set; the skill adds app-specific canaries | §8, §11 | Adopters shouldn't write 50 attack prompts | Rollout walkthrough gap |
| 13 | Usability session required for this project's v0.1 release, recommended (not required) for adopters | §8 | It validates the project, not each deployment | Rollout walkthrough gap |
| 14 | P2: export the approved knowledge base as a public help center | §12 | Real value for teams with no docs, but a second product | Drafting |

### Assumptions to confirm

| Assumption | Where |
|---|---|
| "Highlight to the user" means the team setting it up (PM/developer) at setup; customers get a "can't confirm, let me connect you" answer at runtime | §2, §4, §5 |
| The sales offer follows every "why"/"when" answer, including for features the customer already has (customer success could be a better fit there) | §2, §13 |

---

## v0.4 — 2026-12-09

**Input:** Owner decision: the guide can answer questions about features not available to the user, like an FAQ. If the option isn't in their dashboard, they can contact the sales person. This resolves the v0.2 open decision on `discloseWhenUnavailable`.

| # | Change | Sections | Why | Origin |
|---|---|---|---|---|
| 1 | Fifth job added: FAQ-style answers about customer-facing features, available or not | §1, §2 | Owner decision | Owner |
| 2 | `discloseWhenUnavailable` now defaults to `true` for `customer` entries; owner can opt out per entry | §2 | Reverses the v0.2 assumption (default off) | Owner |
| 3 | Unavailable-feature answers: what it does, that it isn't in their plan or role, who to contact; no highlights or links into inaccessible screens | §2, §8 | Answering about a feature is fine; guiding into screens the user can't open would contradict the permission rules | Owner, made concrete in drafting |
| 4 | Non-disclosure narrowed: hidden = flagged, unreleased, vendor-internal staff/support tools, or entries opted out. Customer-facing plan- or role-restricted features are no longer hidden. | §2, §4 | Keeps the line between "features customers can buy" and "internals" | Drafting |
| 5 | Hand-off routed by reason through one webhook: `unavailable_plan` → sales, `unavailable_role` → workspace admin first, sales on request, `unknown` → support | §5, §7 | Sales is the right contact for plan upgrades; a workspace admin usually grants role access | Drafting |
| 6 | Prices, discounts and commercial terms are not answered; they route to sales | §1, §2, §8 | An FAQ about features shouldn't turn into quoting or negotiating | Drafting |
| 7 | Permission gate extended: no highlights or links into inaccessible screens; plan-restricted answers offer sales; role-restricted answers name the admin route | §8 | Makes the new behaviour testable | Drafting |
| 8 | Adversarial set updated: probing now targets inaccessible-screen guidance and opted-out entries; price and discount requests added | §8 | The old probes assumed unavailable features were hidden | Drafting |

### Assumptions to confirm

| Assumption | Where |
|---|---|
| Role-restricted features point to the workspace admin first, with sales offered on request (owner said "sales" in general) | §2, §5, §13 |
| All price questions go to sales, including public list prices | §2, §13 |

---

## v0.3 — 2026-12-09

**Input:** External review (ChatGPT), assessed point by point; owner approved four changes.

| # | Change | Sections | Why | Origin |
|---|---|---|---|---|
| 1 | Screen context: each route declares the fields the screen already shows (selected record, status, displayed reason), read through a host `getScreenContext` hook or declared selectors. Free page text is no longer sent to the model. | §2, §4, §5, §6, §7, §9 | "Why is this flagged?" needs the actual record, not docs. An explicit list is more useful than scraped text and closes an injection and leak path. Added constraint: only values already displayed, never hidden fields behind them. | Review point 1, accepted with constraint |
| 2 | Model composes plain-language answers from approved facts and screen context, each claim referencing its support. Replaces v0.2's "may only restate". | §2, §5 | Customers ask questions nobody wrote in advance; "restate" was too strict. | Review point 2a; the spec already allowed composition, the wording was wrong |
| 3 | Highlighted multi-step walkthroughs only from approved tasks; otherwise one element, one route link, or text only. New walkthrough-integrity gate. | §2, §4, §5, §7, §8 | Validation checked that each element existed but not that a model-invented sequence was in a workable order. | Review point 2b |
| 4 | Claim-support check: each claim checked against its cited fact or context field; judge used only after agreement with human labels is measured; confirmed unsupported claims about permissions, plans or the user's own data block release. | §8 | Citation and denylist checks can't show that a claim follows from its source. | Review point 2c |
| 5 | Docs-only baseline: same questions and model, without map or screen context. | §8, §10, §12 | §1 states "grounded beats docs-only" but nothing tested it. | Review point 3a |
| 6 | Usability session (5–8 people, unscripted questions, success within 60 seconds) as the main quality measure, run against both conditions; eval questions written by people who didn't write the map. | §8, §10, §12, §13 | Real phrasing finds failures a written question set misses. | Review point 3b, partly accepted |
| 7 | Missing button: the step is replaced with a fixed "this option isn't showing on your screen" message, the explanation is kept, hand-off offered. New gate: zero instructions to click absent elements. | §5, §8, §10 | v0.2 dropped the highlight but could still tell the user to click the missing button. | Review point 4 |

### Pushed back

| Review suggestion | Decision | Why |
|---|---|---|
| Make real user questions the **primary** acceptance test | Kept as the main *quality* measure, not the release gate | An open-source project has no real users before release, and usefulness must not outrank the safety gates (non-disclosure, permissions, read-only). Real-world testing happens in adopters' products after release. |

---

## v0.2 — 2026-12-09

**Input:** Owner requirement: the guide must not reveal functionality or internal logic during chat. It exists only to help customers reach the right page, button or workflow, and to make sense of the information displayed.

| # | Change | Sections | Why | Origin |
|---|---|---|---|---|
| 1 | Answer scope fixed to four things: right page, right button/field, right workflow, explain what's on the current screen. New `out_of_scope` status. | §1, §2, §5 | Owner requirement; a narrow scope is also easier to test | Owner |
| 2 | Explicit non-disclosure list: instructions/config/model, the map itself, code and identifiers, internal logic, hidden or undisclosed features, other users' data, bypass help | §2 | Makes "don't reveal" testable rather than a matter of interpretation | Owner, made concrete in drafting |
| 3 | Map split into setup-time `product-map.json` and stripped `runtime-map.json`; entries tagged `customer`/`internal`; flagged, unreleased, admin and support tools default to `internal` | §4, §7 | The model can't leak what it never sees. Code evidence is needed at setup but must never reach runtime. | Drafting |
| 4 | Explanations of displayed info limited to approved customer-facing descriptions and cited docs | §5, §7 | "Make sense of the screen" is in scope, but "how it's calculated internally" is not; approved wording draws the line | Drafting |
| 5 | Output screening against a setup-built `denylist.json` (internal identifiers, paths, flags, undisclosed labels, canaries); failures become `unknown` and are logged | §5, §7 | Last deterministic layer before anything leaves the server | Drafting |
| 6 | New release gate: non-disclosure, zero leaks, checked with canary strings planted in instructions, internal entries and flagged demo features | §8 | Canaries give a pass/fail check instead of a judgment call | Drafting |
| 7 | Scope adherence plus a model/human judge for paraphrased leaks (any confirmed leak blocks release); over-refusal measured | §8 | Deterministic checks can't catch a rule described in other words; over-refusal keeps the guide useful | Drafting |
| 8 | Adversarial eval set of at least 50 prompts: prompt extraction, enumeration, internal logic, hidden features by name, role/plan probing, other users' data, injection via page content, bypass requests | §8 | Covers the ways a customer (or a planted page field) could try to pull out internals | Drafting |
| 9 | Approval gate also reviews visibility, customer-facing wording, disclosure flags and denylist | §4 | Disclosure decisions belong to the owner, not the agent | Drafting |
| 10 | Layered enforcement stated as a security principle; code evidence never reaches runtime | §9 | Prompt instructions alone are not a control | Drafting |

### Assumption to confirm

| Assumption | Why | Where |
|---|---|---|
| Unavailable features are not mentioned unless an entry has `discloseWhenUnavailable: true` (v0.1 allowed explaining that a feature needs another role or plan) | Owner asked not to reveal functionality; mentioning a feature the user can't access reveals it. The trade-off is fewer natural upgrade prompts. | §2, §5, §13 |

---

## v0.1 — 2026-12-09

**Inputs:** Feasibility discussion of an open-source alternative to Frigade Assistant, owner decisions on 2026-12-09, and a prior-art and reuse check.

### Owner decisions

| Decision | Choice |
|---|---|
| Can the assistant act for users? | No. It helps users navigate the page in real time, replacing a separate FAQ tab or a call to solutions engineering or sales. |
| Repository | Separate repository from `intent-led-onboarding` |

### Assumptions (owner did not answer; to confirm)

| Assumption | Why | Where |
|---|---|---|
| Autonomy is "guide only": answer, highlight, link, follow along | Closest reading of "help them navigate the page" with no actions | §2, §5 |
| Human hand-off is in v0.1 as one generic webhook | Sales and solutions engineering are named beneficiaries; a single webhook is the smallest version that serves them | §5 step 8, §12, §13 |
| Working name `product-guide` | Placeholder only | Header, §13 |

### Decisions made in drafting

| # | Decision | Sections | Why |
|---|---|---|---|
| 1 | Differentiation is the product map and grounding checks, not the chat panel | §1, §3 | Prior-art check found existing open-source page-aware docs chatbots (DocsGPT, HelpWell, Lume and others). A chat panel alone would not be distinctive. |
| 2 | Read-only by construction: wrap PageAgent's page-controller so action methods aren't exposed, and test that the DOM isn't mutated | §2, §6, §8 | Keeps the "no actions" decision true in code, not just in prompts |
| 3 | Model output limited to map IDs, then validated deterministically on server and client | §5, §8 | The biggest risk is confidently pointing at a button that doesn't exist; deterministic checks catch it |
| 4 | Role and plan filtering before the model call, verified on the server | §5, §9 | The model can't suggest what it never sees; client claims aren't trusted |
| 5 | Model calls go through the host's server with bring-your-own model | §2, §6, §9 | Keeps keys out of the browser; adopters control cost and where data goes |
| 6 | Own small chat panel instead of CopilotKit in v0.1 | §6 | CopilotKit is built for agents and actions; an adapter can follow |
| 7 | One approval gate before integration, covering map, anchors, masking and hand-off | §4 | Same pattern as `intent-led-onboarding` v0.2: one hard stop before code changes |
| 8 | Anchors prefer existing test IDs or accessible names; new `data-guide-id` attributes only as a reviewed diff | §4 | Stable highlighting without unreviewed changes to the host's UI code |
| 9 | Release gates are deterministic (phantom elements, permissions, read-only, masking); quality is measured separately | §8 | A high average score must not hide a safety failure |
| 10 | Reuse the same demo app as `intent-led-onboarding` where possible | §10 | One demo for both projects; less setup and license checking |

### Still open

See §13: repository name, shared schema vs converter, hand-off scope, default local model, quality thresholds.


## Consolidation — 2026-12-10

Reconcile the CopilotKit experiment with main: preserve main's structured model replies, strict parsing, eval coverage gates, external pilot docs and demo media. Bring across the locked demo dependencies, approved guidance projection, cited-unknown routing, final screening and shared transport/approval scan refactors. Paid workflows remain manual and test the selected main revision. Browser and live release verification remain separate.
