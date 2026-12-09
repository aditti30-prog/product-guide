# Discovery report and approval

The owner approves the map, not you. Make review fast and decisions explicit.

## `discovery-report.md` structure

```markdown
# Product Guide discovery report
Repository revision: <git commit or "uncommitted">  ·  Generated: <date>

## Summary
<counts: routes, elements (customer / internal), tasks, knowledge entries by status, outside-repository items, proposed anchors>

## Decisions needed
1. Outside-repository items: each one needs "add an approved answer" or "route to sales/support/admin"
2. Inferred knowledge entries (listed first, with evidence)
3. Visibility calls you weren't sure about (internal vs customer)
4. Features to keep quiet about even when asked (set discloseWhenUnavailable: false)
5. Displayed facts the scan allowed (values shown in the UI), so the owner can confirm each is really visible to customers

## Outside the repository
<table: what · why unknown · effect on answers · proposed routing>

## Knowledge base
<inferred entries first, then observed; question · answer · evidence>

## Tasks
<task · steps · evidence>

## Screen context fields
<route · field · meaning · source>

## Docs versus code (only if docs exist)
<doc statement · what the code shows · evidence>

## Limitations
<what you couldn't read or verify; runtime behaviour not checked>
```

## Approval

- Ask the owner to approve, edit, or reject specific items. Apply their edits to `product-map.json`, re-run validate and scan, then ask again.
- Each outside-repository item needs an explicit decision; the owner sets `acknowledged: true` (you may record it on their instruction).
- Approval is explicit ("approved", "ship it"). A partial review or silence is not approval.
- On approval, run `scripts/approve.mjs`. It stores the map's hash, reviewer and time in `approval-record.json`.
- Any later change to `product-map.json` invalidates the approval; `build.mjs` will refuse until it's re-approved.
