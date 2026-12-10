# Deploying Product Guide to production

This is the planned rollout checklist for the [build specification](spec/product-guide-build-spec.md). Use [integration](integration.md) for implemented server/demo commands and [roadmap](ROADMAP.md) for release blockers. Commands below for production installation remain illustrative.

> **Not a deployment authorization.** The current external pilot is static discovery and draft knowledge review only. Follow the [pilot quick-start](pilot/quick-start.md). Browser integration, claim support, masking and full release gates have not yet been verified; do not deploy this build to customers.

## Before you start

| Need | Why |
|---|---|
| A React/TypeScript app that runs locally | v0.1 supports this stack |
| Test accounts for every role and plan combination, with seeded data | Evals and smoke tests must see the app as each kind of customer |
| A coding agent that supports skills | Runs discovery and opens the integration PR |
| A model endpoint (hosted key or local model) | Your key, your cost |
| A hand-off destination for sales and support (inbox, CRM or Slack via your own automation) | Receives the webhook |
| A feature-flag system | Gradual rollout and instant rollback |
| Existing help docs | **Optional.** The skill generates a knowledge base from your code. |

## 1. Generate the draft (developer)

```bash
npx skills add <org>/product-guide --skill product-guide
# then, inside your app repo, in the coding agent:
/product-guide
```

The skill reads code and edits nothing. It produces:
- draft `product-map.json`: elements, knowledge entries, tasks, screen context fields, and the **Outside the repository** list
- `tests.json` and `test-report.md`: realistic customer questions graded against the map
- `decisions.md`: the one file to sign off, and `map.html`, a searchable view of the map
- `denylist-extra.json`, derived from your code
- a proposed diff adding `data-guide-id` attributes where needed

## 2. Review and approve (PM leads, developer supports)

- [ ] Test failures in `decisions.md`: accept or change each proposed fix, and add questions your customers really ask
- [ ] Knowledge entries: review `inferred` ones first; the wording is what customers will read
- [ ] No entry describes internal mechanism (thresholds, formulas, internal names)
- [ ] Each **Outside the repository** item: add an approved entry, or accept routing to sales or support
- [ ] Nothing internal is marked `customer` (staff or support tools, flagged or unreleased features)
- [ ] Tasks (step sequences) are correct
- [ ] Screen context fields include only values the screen already shows
- [ ] Features to keep quiet about even when asked are opted out of disclosure
- [ ] Role and plan rules match how you sell
- [ ] Hand-off routing: plan → sales, role → admin, why/when → sales, outside-repository → as set, unknown → support
- [ ] Masking rules cover emails, amounts, names
- [ ] The derived denylist misses nothing you know is internal

Approve; `approval-record.json` is written. Nothing changes in your codebase before this.

## 3. Merge the integration PR (developer)

The agent opens one PR: the widget in your layout, one server endpoint, the approved anchor attributes, configuration, and a build step that produces `runtime-map.json`. You write two functions:
- `getUserContext(req)`: role and plan from your session
- `getPageContext({ request, user, route })`: the authorized record, pathname, verified route parameters, approved masked visible values and explicit conditional-element availability. Never echo browser claims. Configure runtime thread authorization and an explicit hand-off masking callback. See [integration](integration.md).

## 4. Evaluate locally (developer runs, PM reviews)

- Have the PM, customer success or solutions engineers write at least 20 real questions (support tickets and sales calls are good sources). The skill drafts more; the people who wrote the map shouldn't write all of them.
- The generic adversarial set runs automatically, with your app's canaries and hidden-feature names added by the skill.

```bash
node evals/run-evals.mjs --guide ./product-guide --accounts ./test-accounts.json --mode both
```

All release gates must pass. Fix by editing the map, re-approve material changes, and run again.

Recommended, not required: a short internal session where customer success or solutions engineers ask their own questions.

## 5. Staging (developer)

Deploy behind the feature flag. As each test account:
- [ ] Ask one question of each kind: where is, how do I, what does this mean, why/when, a feature not on the plan, a price, off-topic
- [ ] The network tab shows no free page text and no model key
- [ ] Hand-off webhooks arrive with the right `reason`
- [ ] Logs contain no screen context values

## 6. Production rollout (developer and PM)

| Stage | Who sees it | Move on when |
|---|---|---|
| Internal | Staff accounts | Real internal questions show no unexplained blocked or wrong answers |
| Pilot | Selected accounts or a small percentage | Unknown and hand-off rates look reasonable; no blocked responses left uninvestigated |
| General | Everyone | — |

Watch:
- **Blocked responses: investigate every one**
- Unknown, external and out-of-scope rates
- Hand-offs by reason
- Abandoned steps and missing-element (drift) events
- Latency and model spend

Rollback: turn the flag off.

## 7. Maintain

| Trigger | Action |
|---|---|
| Each UI release | Re-run the skill (v0.2 adds a CI drift check) and approve map changes |
| Monthly | PM reviews unanswered and external questions; add entries or accept routing; re-approve |
| Model or provider change | Re-run the full eval before switching |
| A policy or price changes outside the repo | Update the matching approved entry, or it keeps routing |

## Who does what

| Step | Developer | PM | CS / solutions engineers |
|---|---|---|---|
| 1. Generate | Does it | — | — |
| 2. Approve | Supports | **Owns** | Checks wording |
| 3. Integrate | **Owns** | — | — |
| 4. Evaluate | Runs | Reviews | Writes real questions |
| 5. Staging | **Owns** | Spot-checks | — |
| 6. Rollout | Flag and monitoring | Go/no-go | Receive hand-offs |
| 7. Maintain | Each release | Monthly review | Report misses |
