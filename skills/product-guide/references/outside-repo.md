# Outside the repository

Some answers depend on things the code only points to. The guide must not invent them, so the team needs to see each one and decide: add an approved answer, or route the customer to a person.

## Signals

| Signal in code | Likely outside item |
|---|---|
| Billing SDK or API calls (Stripe, Chargebee, Paddle, a billing service) | Prices, plan limits, trial lengths, invoices and refunds |
| Feature-flag or remote-config clients | Which customers have a feature; limits set remotely |
| Values read from environment variables or a settings table | Quotas, rate limits, retention periods |
| CMS or remote content fetches | Help text, announcements, legal copy |
| Third-party integrations (OAuth apps, webhooks, data providers) | Behaviour and availability on the third party's side |
| UI text mentioning a policy the code doesn't define ("see our refund policy", "SLA") | Business policies |
| Calls to other internal services | Behaviour owned by another team |

## Entry format

```json
{
  "id": "ext-plan-limits",
  "what": "Invoice limits per plan",
  "whyUnknown": "Limits are read from the billing provider at runtime",
  "effect": "The guide can say a limit exists but can't state the number",
  "routing": "sales",
  "acknowledged": false,
  "answer": null,
  "evidence": ["src/billing/limits.ts"]
}
```

- `what` is a short customer-facing topic; it may be shown to customers.
- `whyUnknown` and `evidence` are for the team only and are stripped before runtime. Don't put internal names in `what`.
- `routing`: `sales` for prices, plans and commercial terms; `support` for policies and account issues; `admin` when the customer's own workspace admin controls it.
- `answer` stays `null` unless the owner supplies approved wording.
- `acknowledged` is set by the owner at approval, never by you.

Prefer one item per topic a customer would ask about, not one per code location.
