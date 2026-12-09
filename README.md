# Product Guide

An open-source, read-only, in-app guide for SaaS products. Customers ask "how do I…?" on any screen and get pointed to the right page, button or workflow, or told what their screen means, without opening a help tab or calling sales.

What makes it different from a docs chatbot: a coding-agent skill reads your codebase and builds a **reviewed product map and FAQ knowledge base**, and every answer is checked against it. The guide never points at a button that isn't there, never shows a feature as available to someone who can't use it, and never reveals internal logic.

> **Status:** early. The setup skill (map, knowledge base, outside-repository report, approval and build) is here. The widget and server come next. See [`docs/spec`](docs/spec/product-guide-build-spec.md).

## What the skill produces

Run it inside your app's repository with a coding agent that supports skills. It edits no application code and writes to `product-guide/`:

| File | What it is |
|---|---|
| `discovery-report.md` | What it found, what it inferred, what it couldn't see, and the decisions it needs from you |
| `product-map.json` | Routes, elements, step sequences, screen context fields, FAQ entries, outside-repository items |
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
node scripts/approve.mjs <repo>/product-guide --reviewer "Your Name"   # only after you approve
node scripts/build.mjs <repo>/product-guide
```

`build.mjs` refuses to run if the map changed after approval or any outside-repository item lacks a decision.

## Develop

```bash
npm test   # node --test
```

## Docs

- [Specification](docs/spec/product-guide-build-spec.md) and [change log](docs/spec/CHANGES.md)
- [Deploying to production](docs/deploy-to-production.md)

## License

MIT
