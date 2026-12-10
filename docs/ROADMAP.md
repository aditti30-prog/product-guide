# Product Guide — development roadmap

Updated 2026-12-10. Primary deliverable: a coding-agent skill that extracts accurate, reviewed product knowledge from an existing SaaS codebase. The runtime and CopilotKit demo are reference implementations for testing the skill's output, not a separate general-purpose product.

## Evidence and decisions

- [Scripted browser integration](https://github.com/aditti30-prog/product-guide/actions/runs/48442601060) passed, including highlighting and navigation.
- [Live Sonnet browser run](https://github.com/aditti30-prog/product-guide/actions/runs/48442648437): FAQ passed; feature restriction returned a safe but incomplete sales referral. Exact model source selection was not captured.
- Latest [server tests](https://github.com/aditti30-prog/product-guide/actions/runs/48443801543) and [scripted browser tests](https://github.com/aditti30-prog/product-guide/actions/runs/48443801619) passed after corrective changes. Live confirmation is still outstanding.
- Sonnet comparison: direct caller 26/26 successful calls; SDK 18/26. Keep the existing direct caller. Preserve the SDK experiment as historical evidence; do not extend it.
- [Ponytail review](https://github.com/DietrichGebert/ponytail/blob/ebd8654c2c627f721eb8f9c0d1bd4090a29f9e10/skills/ponytail/SKILL.md): prioritize the smallest complete solution; do not remove approval, authorization, validation, disclosure controls or tests to reduce code.

## Next work, in order

| Priority | Work | Exit criteria |
|---|---|---|
| 1 | Test the existing discovery skill on one unfamiliar public OSS SaaS repository | Independently compare discovered routes, features, permissions and workflows with source evidence; report omissions, wrong claims and unconfirmed items. |
| 2 | Fix demonstrated discovery failures in the skill | Prefer edits to existing instructions and scripts. Add a small regression check for each non-trivial logic change. Keep approval and disclosure controls. |
| 3 | Validate the generated artifacts with the existing reference assistant | Use the current server, CopilotKit popup and targeted evals. Fix only demonstrated runtime issues that prevent a useful, safe answer. Confirm the outstanding live restriction case if needed. |
| 4 | Document the smallest host integration | Explain how a coding agent installs CopilotKit and connects the approved map, host authorization, and current-screen context. Real host authorization and dynamic context are prerequisites for production use. Consider a separate installation skill only when the reference integration reveals a repeatable need. |

## Not in scope now

No new model connector, generic retrieval engine, additional library benchmark, general-purpose widget framework, custom tour engine, or multi-tenant platform. Do not expand the runtime before validating discovery on an unfamiliar application. Reuse CopilotKit and existing helpers; preserve useful experiments in Git history. Do not delete security checks or replace tested code simply to reduce file count.

Use existing offline tests by default. Run paid tests only to resolve a specific live-model question. No private code or customer records without authorization. No production readiness claim until host permissions, data isolation, screen context and answer accuracy are verified.
