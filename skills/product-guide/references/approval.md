# Review and approval

`product-map.json` is the setup-time source of product facts. After approval it is stripped into `runtime-map.json`. The guide may compose plain-language replies only from approved facts and declared, masked screen context, as specified in §5. The owner approves customer-facing source wording; not every possible model-composed reply. Links, highlights and outside-topic routing are constrained to approved entries. Approval records the exact map hash and a manifest of reviewed artifacts (tests, review files, denylist, anchor patch, configuration) plus resolvable cited source hashes. Changing any pinned input requires fresh approval. Missing or unresolved evidence remains an explicit review issue; the manifest does not certify completeness or semantic correctness. Independent claim-support checks remain release requirements.

The owner reviews three files, each with one job.

| File | Job | How it is read |
|---|---|---|
| `decisions.md` | The only sign-off. Lists what needs a person's call, each with a proposed default. | In full. Short by design. |
| `test-report.md` | How the map handles realistic questions. Written by `check-tests.mjs`. | Every non-pass case and a few passes. |
| `map.html` | Read-only, searchable view of the whole map. Written by `render.mjs`. | To look things up. Never line by line. Edits go into the JSON. |

## What the reviewer approves, rejects and flags

- **Approve** what only they can judge: facts are true about the product, routing for each outside topic, what to keep quiet about, how plan and role limits are explained.
- **Reject** a wrong fact, anything internal, a promise of results or timing, a wrong route, a guessed entry that reads wrong.
- **Flag** questions they know customers ask that the tests missed. These become test cases.

Draft test results help reviewers find gaps; they do not prove coverage. Independently compare the draft against a reference inventory and real customer questions before approving.

## `decisions.md` structure

Keep it to what needs a decision. Counts go in one line; everything else lives in `map.html`.

```markdown
# Product guide: decisions needed
Map version <first 12 of hash> · Repository <commit> · <date>
<one line: N pages, N elements, N answers, N routed topics; plans and roles covered>

## 1. Test results
<pass rate in one line, then each wrong or not-covered case: question · what happens now · proposed fix>

## 2. Topics the code cannot answer
<table: topic · proposed routing · proposed wording, if any>

## 3. Guessed answers
<table: question · answer · why it is a guess>

## 4. Visibility and quiet features
<each call: item · proposed · why>

## 5. Product issues found while mapping
<bugs or mismatches in the product itself; not guide decisions>

## How to approve
Reply "approved", with any changes. Anything not changed is accepted as proposed. The guide is built only after that.
```

## Approval

- Apply the owner's edits to `product-map.json`, add entries for accepted test fixes, re-check the affected cases, then run validate, scan, `check-tests.mjs --record` and `render.mjs`.
- Each outside topic needs an explicit decision; set `acknowledged: true` only on the owner's instruction.
- Approval is explicit ("approved", "ship it"). A partial review or silence is not approval.
- On approval, run `scripts/approve.mjs`. It refuses an invalid map, blocked text, unacknowledged topics, or missing or stale tests, and records the hash manifest, reviewer and test counts in `approval-record.json`.
