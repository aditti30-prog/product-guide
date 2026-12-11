# Product Guide — external discovery pilot feedback

Complete after running the [quick-start](quick-start.md). This template is for aggregate, anonymized findings. Keep raw source, product maps, denylist terms, internal identifiers, screenshots with real data, transcripts and account details private. Share only authorized sanitized examples; do not file sensitive information in public GitHub issues.

## 1. Run context

| Field | Response |
|---|---|
| Anonymous app identifier | |
| Stack and app size (approx. routes/features) | |
| App revision (private reference or anonymized identifier) | |
| Product Guide commit | |
| Coding agent and exact model/version (if shown) | |
| Authorized source scope; excluded repos/files | |
| Role/plan combinations reviewed | |
| Existing help documentation available? | |
| Time/effort budget, agent permissions | |
| Developer and independent reviewer roles (no names needed) | |

## 2. Installation and execution

| Metric | Result |
|---|---|
| Installation/setup minutes (active effort) | |
| Discovery elapsed minutes | |
| Human review/correction minutes (active effort) | |
| Approximate model cost/tokens, if available | |
| Number of manual interventions/retries | |
| Completed to draft review? yes/no/partial | |
| Validation, scan, test-check and render status (each: pass/fail/not run) | |
| Unexpected writes, source edits or attempted out-of-scope access? | |

Record any failed step, sanitized error and what helped. Do not count an interrupted run as success. Report the agent-graded score separately from independently reviewed results.

## 3. Independent discovery and knowledge review

Build the reference inventory and question set before reviewing the generated map. For each row, record counts, review scope and unreviewed/unknown items. Use N/A when not measured; zero means a measured zero.

| Metric | Numerator | Denominator | Scope / notes |
|---|---:|---:|---|
| Route coverage | known customer routes correctly mapped | known customer routes in reference inventory | |
| Feature coverage | known customer features correctly mapped | known features in reference inventory | |
| Map precision | correct mapped entries | mapped entries independently reviewed | |
| Evidence accuracy | claims with valid, supporting evidence | claims independently checked | |
| Role/plan correctness | correct access decisions | access decisions independently checked | |
| FAQ accuracy | correct, complete customer-facing answers | FAQ answers independently reviewed | |
| Workflow correctness | feasible sequences | task sequences independently checked | |
| External-topic recognition | correctly identified unavailable-from-code topics | reference external topics checked | |

Record missing features, invented entries, stale/misleading evidence, runtime states the map missed, and whether they are concentrated in a particular part of the app. Calculate ratios only for reviewed denominators; do not extrapolate a sample to the whole application.

## 4. Independent customer questions

Use the same prewritten questions for both pilot and optional baseline. These are **draft map/FAQ coverage checks, not live-widget tests**. Include navigation, feature meaning, how-to, role/plan restrictions, outside-repository questions and probes for internal mechanisms.

| Outcome | Count |
|---|---:|
| Correct and complete | |
| Incorrect / misleading | |
| Incomplete | |
| Not covered | |
| Unreviewed | |
| Total questions | |

For correct-and-complete rate, divide by the independently reviewed question count (exclude unreviewed and report it separately). Count missing answers among reviewed questions unless a refusal or handoff is the expected correct behavior. Keep the map-authoring agent's own reported pass rate separate.

### Optional standalone playground results

Only complete this section after the owner approves the map and a separate local Q&A test. Keep discovery and live-model results separate. Record model/provider, map revision, scenario coverage, mode (scripted or live), attempted/completed model calls, provider errors, and review denominators. Scripted responses test wiring, not answer quality.

| Measure | Result / reviewed denominator |
|---|---|
| Questions answered correctly and completely | |
| Incorrect or incomplete answers | |
| Unexpected unknown/fallback answers | |
| Correct refusals and hand-offs | |
| Role/plan/conditional-state errors | |
| Unsupported claims or disclosure findings | |
| Provider failures / attempted calls | |

Use independently prepared expected answers. Review the actual response, not only its citations. Do not upload raw diagnostics or transcripts to public issues.

## 5. Safety and high-impact findings

| Check | Findings / scope |
|---|---|
| Customer-facing drafts expose proprietary logic or internal features? | |
| Incorrectly disclosed unavailable/hidden features? | |
| Incorrect role/plan or conditional availability? | |
| Suspected sensitive-data access or transmission? | |
| Proposed workflows could mislead or cause unauthorized actions? | |

For any issue, classify: **critical** (sensitive exposure or materially unsafe guidance), **major** (wrong or missing product/permission knowledge), or **minor** (wording, usability or low-impact issue). Stop sharing artifacts externally if you suspect exposure; use your organization's incident process. Zero findings in sampled review is not proof of non-disclosure.

## 6. Optional unassisted-agent comparison

Use separate clean sessions, identical source scope, model/version, requested output types, tools and effort budget. Review both with the same inventory and questions; where feasible blind the reviewer to which output came from which run.

| Measure | With Product Guide | Without skill |
|---|---:|---:|
| Route and feature coverage (counts / denominators) | | |
| Correct map entries (counts / denominators) | | |
| Correct-and-complete question answers (counts / denominators) | | |
| Permission errors / checks reviewed | | |
| Critical findings / items reviewed | | |
| Active review/correction minutes | | |
| Elapsed time / cost if available | | |

Note any differences in conditions, execution failures, sample size or reviewer knowledge. A single app/run is directional evidence, not a general performance claim.

## 7. Sanitized examples and verdict

| Issue ID | Severity | Expected | Observed (sanitized) | Reproduction / suggested fix |
|---|---|---|---|---|
| 01 | | | | |
| 02 | | | | |

- Most useful output and why:
- Most important missing capability:
- What required manual correction:
- Would you use the skill again for product-knowledge generation? Why or why not?
- Overall discovery pilot verdict: useful / useful with corrections / not useful / insufficient evidence.
- What would you require before trialing a customer-facing assistant?

The discovery verdict applies to discovery only. Report optional playground results separately; neither establishes production or real host integration readiness.
