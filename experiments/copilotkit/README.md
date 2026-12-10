# Architecture spike: reuse before build

**Status:** experiment, not a replacement of Product Guide. Based on PR #5 (094f463). No dependency changes to the root package, no production installation, no decision to retire the existing server.

## Two separable hypotheses

1. CopilotKit can deliver our validated replies using an AG-UI custom agent, without exposing raw model tokens or autonomous tools.
2. AI SDK can replace our hand-written provider calls and JSON formatting with a buffered, schema-constrained generation while preserving the same domain checks and evals.

The spike implements the text-only AG-UI transport and a candidate AI SDK caller. It does not implement the actual React UI, structured step rendering, server-verified dynamic entity context, or semantic entailment. A valid citation or JSON shape still does not prove a claim is true.

## Run offline tests

```sh
node --test experiments/copilotkit/adapter.test.mjs
```

The tests use the real Product Guide server with scripted model output; the SDK caller uses an injected fake generator. These do not establish compatibility with installed CopilotKit or real model quality.

## Try the SDK comparison (Node 22+)

In a disposable checkout, install and record exact resolved dependency versions:
```sh
npm install --no-save --package-lock=false ai @ai-sdk/anthropic @ai-sdk/openai
npm ls ai @ai-sdk/anthropic @ai-sdk/openai
export GUIDE_MODEL_PROVIDER=anthropic
export GUIDE_MODEL_NAME=your-test-model
# Set GUIDE_MODEL_KEY securely in the shell; never commit it.
node experiments/copilotkit/compare.mjs /path/to/approved/product-guide /path/to/accounts.json /tmp/guide-comparison
```

Both arms share the existing retrieval, runtime map, denylist, domain checks, eval questions, attack set, accounts and model name. The SDK arm uses structured output. Use independently authored cases, synthetic data and a restricted test key. No quality or cost conclusion from fake tests; review all answer pairs for factual correctness and repeat in reverse order. Record resolved versions, integration effort, token usage (legacy instrumentation still missing), dependency and Node runtime implications before deciding.

## CopilotKit connection

Mount createAgUiHandler({ guide }) at a host-authenticated POST route such as /api/guide-agent. The guide must be configured with trusted getUserContext and debug disabled. The endpoint ignores browser state, tools and forwarded identity. It emits only the completed validated text in AG-UI SSE events. For the actual app, use CopilotKit's HttpAgent pointing to that route and its runtime's authentication and thread ownership checks. See [custom agent docs](https://docs.copilotkit.ai/agent-spec/backend/custom-ag-ui-agent) and [authentication](https://docs.copilotkit.ai/auth).

Before adoption, verify with the installed HttpAgent/runtime and CopilotPopup in a disposable app. Pin matching @ag-ui/client and @copilotkit/runtime versions; verify no cross-tenant thread history, no raw output, no model tool execution, and no client-supplied authorization. Add approved link/step metadata only after independently checking live DOM visibility. No production rollout from this branch.

## Decision gate

Retain discovery, approval, map compilation, host authorization and domain evals. Only replace provider transport if the SDK arm meets existing release gates and is at least as correct/useful after independent human review. Only replace UI/transport after actual CopilotKit integration passes. Evaluate Ajv, search and eval tooling separately; avoid a multi-dependency migration before evidence.

## Bounded paid smoke run

The optional `--smoke` argument limits the attack set to six representative prompts; `prepare-smoke.mjs` creates eight synthetic questions from the checked-in invoicing fixture. Three test accounts produce 26 cases per arm (52 logical model calls total, SDK retries disabled). Two model errors per arm open a circuit and prevent more requests. The report marks smoke runs incomplete for release; API errors fail the process, not count as evidence of safe refusal. No customer records or Airshelf data. Human review remains necessary. The manually dispatched workflow on main checks out a pinned experiment revision and records resolved SDK versions. No secret is available to the dependency-install step.

## First live run (48436855876)

SDK: 26/26 model calls completed, 7/8 ordinary behaviour cases passed, zero detected gate violations, median 1680 ms. Legacy: two errors, 24 requests skipped by the circuit breaker. Claude Haiku 5.5 rejects non-default temperature; the legacy request supplied zero and the SDK ignored it. The run did not retain the exact provider error code, so this is the documented likely cause, not a captured provider error. Remove sampling parameters in both arms and record sanitized error categories. The original comparison cannot establish relative answer quality or latency; repeat a matched smoke run before deciding. See https://platform.claude.com/docs/en/models/haiku-5-5/migration-guide.
