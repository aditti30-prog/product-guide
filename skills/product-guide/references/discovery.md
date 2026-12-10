# Discovery: what to read and how to record it

Goal: an accurate map of what a customer can see and do, with evidence, without guessing beyond the code.

## Where to look

| Need | Typical places |
|---|---|
| Routes and pages | React Router route configs; Next.js `app/` and `pages/` folders; Remix `routes/`; navigation menus, sidebars, breadcrumbs |
| Buttons, fields, sections | Page and feature components; shared UI components only when a page uses them in a meaningful way |
| Who can use what (role) | Permission hooks and guards (`can()`, `hasRole`, `usePermission`, route guards, server-side policy checks the UI mirrors) |
| What plan includes it (entitlement) | Plan or feature-gate helpers, upgrade prompts, paywall components, billing tier enums |
| Feature flags | Flag client calls (`useFlag`, `isEnabled`, LaunchDarkly/Unleash/PostHog/GrowthBook clients); anything behind a flag is `internal` unless the team says it's fully released |
| Customer-facing wording | Visible labels, tooltips, headings, empty states, status names and colours, validation and error messages, translation files (`en.json`, `messages/*`) |
| Conditional availability | Conditional render and disabled branches, record status, usage caps, connection state, server-side action guards; record source evidence and what the customer sees |
| Statuses and their meaning | Status enums plus the label and help text shown for each |
| Existing anchors | `data-testid`, stable `id`, accessible role and name (`aria-label`, button text) |
| Help docs (optional) | `docs/`, `help/`, MDX content, a linked help centre in the repo |

Prefer UI text over identifier names: `status: "needs_review"` tells you less than the badge text "Needs your review" and its tooltip.

## Dynamic routes

Record URL paths rather than source-file paths. For Next.js, keep dynamic segments such as `/[merchantId]/billing`, `/docs/[...slug]`, and `/help/[[...slug]]`. Omit route groups and other filesystem-only segments. Use the same pattern in route, element, and FAQ references. The skill preserves it at build time, and the server matches it against concrete URLs such as `/my-store/billing`.

Test screen recognition with a concrete URL, including the zero-segment case for optional catch-alls. To test links from a standalone guide, supply authenticated route parameters through the server's `getUserContext` and check the returned URL. Missing required parameters should leave the response without a link.

## What counts as internal

Mark `visibility: "internal"`:
- anything behind a feature flag not confirmed as fully released;
- staff, admin-console, impersonation, support or debugging tools used by the vendor's team;
- routes or components with no customer navigation path and no customer-facing text;
- anything whose only purpose is internal operations (back-office queues, risk review screens).

Customer-facing features limited to a plan or a customer role (e.g. "workspace admin") stay `customer`.

## Evidence status

- `observed`: you read the code that shows it (route defined and linked, permission check present, label rendered).
- `inferred`: reasoned from names, context or partial code (purpose of a feature from its name; a role rule from a helper you couldn't trace fully).
- `unknown`: you couldn't determine it. Keep the entry only if a customer would plausibly ask about it, and say what's missing.

Every entry lists `evidence` as repository-relative file paths (with symbols or line hints where useful). Evidence is stripped before runtime, so be generous here.

## Things to watch for

- Server-side checks the UI doesn't mirror: the button shows, but the action fails for some plans. Record both and flag the mismatch in the report.
- Values the UI reads from an external system (prices, limits, quotas): don't invent them. See `outside-repo.md`.
- Dead code and abandoned routes: if nothing links to it, don't map it as customer-facing.
- Multi-tenant data: the map describes the product, never any tenant's records.

## Conditional availability

For an element whose availability changes with record or UI state, set `requiresStateCheck: true`. Record the condition and source evidence in setup-only notes (do not ship implementation predicates). Use `stateUnavailableReason` for an approved customer-facing explanation; opt out of disclosure if no safe explanation exists. Do not guess a state or treat the customer's question as proof of availability. During integration the host must resolve an authorized record and return an explicit boolean decision for that element; missing or unknown state prevents guidance. Test both usable and unusable states, plus missing context and forged browser input. Report unresolved conditions in the review.
