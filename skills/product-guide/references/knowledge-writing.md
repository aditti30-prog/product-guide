# Writing knowledge entries

Each entry answers questions a customer would actually ask, in words they'd see in the product. The guide composes answers from these at runtime, so every entry has to be true, customer-facing, and safe to repeat word for word.

## The one rule that prevents leaks: outcome, not mechanism

Code tells you how something works. Customers need to know what it means for them and what to do next.

| Don't write (mechanism) | Write (outcome) |
|---|---|
| "Flagged when the score is below 0.62 and three checks fail." | "Flagged means the report needs your attention before you can publish it. The reason is shown under the flag." |
| "Calls `/api/v2/sync` every 15 minutes via the `syncWorker`." | "Your data refreshes automatically throughout the day." |
| "Blocked if `riskTier >= 3`." | "Some payments need an extra review before they go through. You'll see the status on the payment." |
| "Limited by `MAX_SEATS` from the billing service." | "Your plan includes a set number of seats. To add more, contact sales." |

Never include thresholds, formulas, weights, internal names, identifiers (`snake_case`, `camelCase`, env vars), file or API paths, queue or service names, or the order of internal checks. The scan blocks these, and there is no way to keep a blocked wording by explaining it.

The one exception is a value the customer already sees on screen, such as a plan limit printed in the UI. Add it to the entry as `"displayedFacts": [{"text": "2.5 GB", "evidence": "src/i18n/en.json"}]`. The scan checks the exact text appears in that file; if it doesn't, the entry stays blocked.

## Entry types

| Type | Answers | Example question |
|---|---|---|
| `where` | Location | "Where do I change my billing email?" |
| `how` | Steps (link to a task if one exists) | "How do I invite a teammate?" |
| `can-i` | Availability by plan or role | "Can I export to CSV?" |
| `meaning` | What a status, field or label means | "What does Pending mean?" |
| `why-when` | When a feature is useful, from what it does | "When should I use recurring invoices?" |

## `why-when` entries

Derive them from what the feature does and who it serves. Keep them general:
- no promised results ("will increase revenue"), no numbers you didn't observe;
- no comparisons with other products;
- no advice on which plan to buy.

Mark them `inferred` unless UI text states the use case. Don't add a sales line; the guide appends the sales offer at runtime.

## Style

- Use the product's own words from labels and tooltips; avoid code vocabulary.
- Two or three short sentences. Lead with the answer.
- Write `questions` as customers would phrase them, including informal versions and job-to-be-done vocabulary different from the UI label ("automate monthly billing" for a verified recurring-invoice task). Add alternate questions to the existing FAQ, task or element, not duplicate answers. Only use synonyms for capabilities the evidence actually supports; do not turn a related but unsupported action into an alias.
- One entry per distinct question; don't merge unrelated features.
- If the honest answer depends on an outside-repository item, say what the customer can do in the product and reference the item instead of guessing.
