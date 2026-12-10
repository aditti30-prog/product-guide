# Product Guide

An open-source, read-only, in-app guide for SaaS products. Customers ask "how do I…?" on any screen and get pointed to the right page, button or workflow, or told what their screen means, without opening a help tab or calling sales.

What makes it different from a docs chatbot: a coding-agent skill reads your codebase and builds a **reviewed product map and FAQ knowledge base**, and every answer is checked against it. The guide never points at a button that isn't there, never shows a feature as available to someone who can't use it, and never reveals internal logic.

> **Status:** early. The primary deliverable is the coding-agent [setup skill](skills/product-guide/SKILL.md), which extracts and validates product knowledge from a SaaS repository. The [server handler](packages/server/README.md), [eval harness](evals/README.md) and [CopilotKit demo](experiments/copilotkit/demo/README.md) are reference implementations, not a commitment to maintain a general assistant framework. See the [roadmap](docs/ROADMAP.md).

## What the skill produces

Run it inside your app's repository with a coding agent that supports skills. It edits no application code and writes to `product-guide/`:

| File | What it is |
|---|---|
| `product-map.json` | The guide's only source: routes, elements, step sequences, screen context fields, FAQ entries, outside-repository items |
| `decisions.md` | The one file you sign off: test failures, topics the code can't answer, guessed answers, visibility calls, product issues |
| `tests.json`, `test-report.md` | Realistic customer questions graded against the map, and the results |
| `map.html` | A read-only, searchable view of the whole map. Edits go into the JSON |
| `proposed-anchors.patch` | Stable `data-guide-id` attributes it suggests, not applied |
| `approval-record.json` | Written only when you approve |
| `runtime-map.json`, `denylist.json` | Built after approval; what the guide's server will use |

No help docs? Fine: the FAQ knowledge base is generated from your code and UI text, written as outcomes ("Flagged means the report needs your attention"), never as mechanism (no thresholds, formulas or internal names).

## Install the skill

Copy `skills/product-guide/` into your agent's skills folder (for Claude Code: `~/.claude/skills/` or your project's `.claude/skills/`), then ask the agent to set up Product Guide for your app.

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

`approve.mjs` refuses without test results graded against the current map. `build.mjs` refuses to run if the map changed after approval or any outside-repository item lacks a decision.

## Server and evals

- [`packages/server`](packages/server/README.md): one handler for your backend. Picks approved facts, makes one model call (Anthropic or any OpenAI-compatible endpoint), and checks the reply with rules before the customer sees it.
- [`evals`](evals/README.md): runs your graded questions and 52 generic attack prompts through the server as each test account; release gates are pass/fail.

## Develop

```bash
npm test   # node --test
```

## Docs

- [Specification](docs/spec/product-guide-build-spec.md) and [change log](docs/spec/CHANGES.md)
- [Deploying to production](docs/deploy-to-production.md)

## License

MIT
