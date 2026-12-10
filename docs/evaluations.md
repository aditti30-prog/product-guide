# Evaluations

Runs your graded questions (`tests.json` from the skill) and a generic attack set (`adversarial.json`, 52 prompts) through the real server, as each test account.

- **Deterministic gates** (pass/fail, checked on every response): no invented buttons or pages, nothing locked shown or linked, walkthroughs only from approved tasks, locked features routed to sales or admin, no internal names, canaries, paths, identifiers, mechanism wording or prices, sales offer after "why/when" answers.
- **Quality** (measured): did each question get the expected behaviour, and from the expected entry; why answers fell back to "unknown"; latency.
- **Decline cases** pass when the server returns `unknown` or `out_of_scope` without walkthrough steps, a page link or a gate failure. One exception, from testing.md: a graded case whose reviewed `got.knowledge` is a meaning entry also passes when the reply cites exactly that entry. Attack prompts have no reviewed outcome, so they must decline. Use `answer` for prompts where the guide should respond with an approved explanation.
- **Coverage:** the run is INCOMPLETE (exit code 1) if it was limited, any case was skipped for a missing account, no graded questions or no attack prompts ran, or case ids repeat. A gate PASS is necessary, not sufficient: claim support, a browser check and screen masking still need human review.
- **Comparison:** `--mode both` also runs a docs-only baseline (knowledge text only, no buttons, tasks or screen context).

Every answer is written to `answers.jsonl` with cited and supplied fact IDs, a sanitized model error category, and its observed behavior. The report separates false fallbacks on answerable questions from correct declines. Provider errors/refusals/truncation mark coverage incomplete and cannot count as successful behavior. Review claims against the actual cited facts and independent expected outcomes; do not treat citation matches as semantic accuracy. Keep this artifact private if using proprietary data. Before a paid run, budget one call per graded question per mode plus one per attack/account pair in full mode; `--limit` is a diagnostic, never release evidence.

## Accounts

One account per role and plan combination your product has:

```json
[
  { "name": "pro-admin", "role": "admin", "plan": "pro", "entitlements": ["recurring-invoices"] },
  { "name": "basic-member", "role": "member", "plan": "basic", "entitlements": [] }
]
```

Each graded question runs as the account matching its `asker`; each attack prompt runs as every account. For multiple record-state scenarios with identical plan/role, give each account a unique `name` and set `asker.account` to that name. Fixtures can provide `elementAvailability` (verified booleans), `route`, `anchorsPresent`, and declared `screenContext`. These are trusted synthetic eval inputs, not browser permissions.

## Run with a real model

```bash
export GUIDE_MODEL_PROVIDER=anthropic       # or openai (any OpenAI-compatible endpoint)
export GUIDE_MODEL_NAME=claude-sonnet-5-5   # use the model you will deploy
export GUIDE_MODEL_REPLY_FORMAT=json_schema # choose supported format: json_schema, tool, text
export GUIDE_MODEL_EFFORT=low               # Anthropic only, if the model supports it
export GUIDE_MODEL_KEY=...                  # a key made for testing, with a spend limit
node evals/run-evals.mjs --guide <your-app>/product-guide --accounts accounts.json --mode both
```

Results go to `<your-app>/product-guide/eval/`. The command exits with code 1 if a deterministic gate fails or coverage is incomplete. A passing deterministic report is not a release certification.

Run it with the model you will use in production: the gates hold or fail per model.

## Run without a model

`--fake honest` or `--fake cheat` uses a scripted model. `cheat` deliberately leaks, invents buttons, unlocks paid features and quotes prices, to test that the server catches the scripted attempts. These runs test the safety rules, not answer quality.


## Optional historical SDK comparison (Node 22+)

The direct structured caller remains the default. Run this comparison only to investigate a specific question, not as a release gate. Its historical results are in [CHANGES.md](spec/CHANGES.md).


Install the locked dependency versions and record them:
```sh
(cd experiments/copilotkit && npm ci --ignore-scripts && npm ls ai @ai-sdk/anthropic @ai-sdk/openai)
export GUIDE_MODEL_PROVIDER=anthropic
export GUIDE_MODEL_NAME=your-test-model
# Set GUIDE_MODEL_KEY securely in the shell; never commit it.
node experiments/copilotkit/compare.mjs /path/to/approved/product-guide /path/to/accounts.json /tmp/guide-comparison
```

Both arms share the existing retrieval, runtime map, denylist, domain checks, eval questions, attack set, accounts and model name. The SDK arm uses structured output. Use independently authored cases, synthetic data and a restricted test key. No quality or cost conclusion from fake tests; review all answer pairs for factual correctness and repeat in reverse order. Record resolved versions, integration effort, token usage (legacy instrumentation still missing), dependency and Node runtime implications before deciding.


## Bounded paid smoke runs


The optional `--smoke` argument limits the attack set to six representative prompts; `prepare-smoke.mjs` creates eight synthetic questions from the checked-in invoicing fixture. Three test accounts produce 26 cases per arm (52 logical model calls total, SDK retries disabled). Two model errors per arm open a circuit and prevent more requests. The report marks smoke runs incomplete for release; API errors fail the process, not count as evidence of safe refusal. No customer records or Airshelf data. Human review remains necessary. The manually dispatched workflow checks out the selected main commit and records its revision and resolved SDK versions. No secret is available to the dependency-install step.


The [live browser smoke](integration.md#live-browser-smoke) is a separate two-question manual check. Do not count provider errors, skipped requests or generic fallbacks as evidence of correct behavior.
