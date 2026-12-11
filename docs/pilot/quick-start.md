# External SaaS pilot: Product Guide quick-start

**Purpose:** generate and independently review a useful product map and customer FAQ knowledge base. This is the discovery-only stage of early access. After explicit owner approval, you can optionally continue to the [standalone Q&A playground](../integration.md#standalone-playground) without deploying anything to your SaaS app. Neither stage is a production release.

## 1. Prepare

- An authorized local development checkout of your SaaS app, preferably React/TypeScript or Next.js for the first pilot.
- A coding agent that supports skills, with permission to read the approved source scope and write the generated review folder. The commands below are for Claude Code on a POSIX shell (macOS/Linux/Git Bash).
- Git and Node.js 18+ (Node 22 is a good default); the skill scripts have no package dependencies. The coding agent needs its usual model access; no separate Product Guide runtime API key is needed for static discovery.
- A developer and a product/customer-success reviewer familiar with the app.

Use a disposable branch/worktree or a sanitized development copy. Before granting the agent access, exclude credentials, environment files, real customer data, production logs/dumps and sensitive fixtures. Confirm your organization's policy permits the selected coding agent/model provider to process the source. Running on your machine does not imply local-only inference. Product Guide does not require sending your repository or generated artifacts to this project's maintainers.

Do not grant deployment, production database, or unrestricted write permissions. No application install, migration, build, seed or deployment is needed for this pilot.

## 2. Install

In your terminal, replace `/path/to/your-saas` with the approved checkout path. Record the Product Guide and app commits in your feedback. The pinned baseline below includes the standalone playground and the approval, conditional-state and disclosure controls. Its merge candidate passed 84 regression tests on Node 18 and 22, eleven existing browser tests and the playground browser test. Static discovery requires no separate runtime model key; live playground testing is optional.

```bash
git clone https://github.com/aditti30-prog/product-guide.git /tmp/product-guide-pilot
git -C /tmp/product-guide-pilot checkout 95cec0a61d66c87629a2cc3470bced7522580a3c
git -C /tmp/product-guide-pilot rev-parse HEAD

cd /path/to/your-saas
git rev-parse HEAD
git status --short
node --version
mkdir -p .claude/skills
# If .claude/skills/product-guide already exists, stop and back it up first.
# Copy the entire skill directory, not just SKILL.md.
test ! -e .claude/skills/product-guide && cp -R /tmp/product-guide-pilot/skills/product-guide .claude/skills/
```

Use an unused clone path if `/tmp/product-guide-pilot` already exists. If `git status` shows unrelated changes, use a separate clean checkout instead. For another agent, copy the same skill directory into its documented skills location; invocation and sandbox permissions vary.

## 3. Run the discovery pilot

Open Claude Code in the SaaS repository (after installation). Paste the following prompt:

```text
Use the product-guide skill to run a static discovery pilot on this repository.

Follow its discovery, knowledge-writing, outside-repository, anchoring, validation, test and review steps. Cover the authorized customer-facing product scope, roles, plans and entitlements. Mark observed, inferred and unknown entries and cite source evidence. Explicitly report inaccessible or unresolved areas rather than guessing.

Do not read secrets, environment files, real customer data or production systems. Do not install dependencies, run the application, apply anchor patches, modify application source, deploy, or commit/push changes. Write the review artifacts only under product-guide/. If a required file is outside the authorized scope, record the limitation.

Run the skill's static validation, disclosure scan, draft question checks and HTML rendering. Stop at the review stage with decisions.md and map.html. Do not approve, create approval-record.json, build runtime artifacts or integrate a widget. Report any checks that could not run, the scope actually inspected and the output paths.
```

The skill's instructions are not a sandbox. Monitor tool permissions and stop if the agent attempts to exceed the scope. Do not approve automatic application edits or network transfers.

## 4. Check the outputs

| Output | What to inspect |
|---|---|
| `product-guide/product-map.json` | Routes, elements, tasks, screen context, FAQs, permissions, evidence and outside-repository topics |
| `product-guide/decisions.md` | Uncertainties, review decisions and proposed fixes |
| `product-guide/map.html` | Searchable local review view; open only in your trusted environment |
| `product-guide/tests.json`, `test-report.md` | Draft question coverage and agent-graded results |
| `product-guide/denylist-extra.json` | Sensitive terms/canaries; private only |
| `product-guide/proposed-anchors.patch` | Proposed anchors, if required; do not apply |

From the SaaS root, the developer can independently rerun the same checks:

```bash
node .claude/skills/product-guide/scripts/validate.mjs product-guide/product-map.json
node .claude/skills/product-guide/scripts/scan.mjs product-guide/product-map.json --extra product-guide/denylist-extra.json
node .claude/skills/product-guide/scripts/check-tests.mjs product-guide
node .claude/skills/product-guide/scripts/render.mjs product-guide
git status --short
git diff --stat
```

Inspect untracked paths as well as the diff. A successful pilot should leave only the intended skill installation and generated review files, not application source changes. A static check passing does not prove completeness or correctness. If a check fails or cannot run, record it; do not suppress the error or approve the map.

## 5. Review independently

Before seeing the generated map, ask a product/customer-success reviewer to list known customer-facing pages, major features, important role/plan restrictions and representative questions. This is the reference inventory, not an assumption that every feature is in the map.

Compare it with the draft. Inspect evidence references, customer-facing wording, missing features, entitlement/role rules, conditional UI and sensitive information. Review every high-risk finding, inferred/unknown entry and restricted/internal feature. For large products, record the sample scope and denominators; do not claim full coverage from a sample.

Have the reviewer answer a set of real or synthetic customer questions from their own product knowledge before inspecting the generated answers. Record correct, incorrect, incomplete, not-covered and unreviewed outcomes. The agent's own test score is a diagnostic, not independent accuracy evidence.

Optional baseline: in a separate clean session and checkout, ask the same agent/model to generate equivalent product knowledge without installing or referencing this skill. Match source scope, task/output requirements, model settings, permissions and effort budget; do not provide the skill run's outputs. Use the same reviewer and question set and report differences, including effort and limitations.

## 6. Share feedback, not proprietary artifacts

Fill out the [pilot feedback template](feedback-template.md) with aggregate counts, anonymized examples and reproducible problems. Keep the full product map, denylist, source paths, generated HTML, transcripts and internal feature names inside your organization. Do not attach them to public issues. Only share sanitized information that your organization authorizes; use a mutually agreed private channel for any sensitive discussion.

**Stop here if you are evaluating discovery only.** Do not automatically approve/build the runtime map or connect real users. If the owner has independently reviewed the outputs and explicitly authorizes a separate local Q&A test, continue to the [standalone playground setup](../integration.md#standalone-playground) for approval commands and simulated scenarios. Live screen accuracy, claim support, masking, full eval coverage and production integration remain separate validation milestones.

## Known limitations

- Static inspection can miss runtime flags, CMS content, server-driven UI, multi-repository behavior and conditional or tenant-specific states.
- Evidence references and completeness need independent review; the map-authoring agent grades its own draft tests.
- Pattern-based screening cannot prove that all secrets, paraphrased mechanisms or unsupported claims are absent.
- The setup workflow instructs the agent to avoid sensitive files and edits; enforcement depends on its permissions and your environment.
- CopilotKit/browser integration is experimental, and the current merged build has not established full live-model or production release readiness.
