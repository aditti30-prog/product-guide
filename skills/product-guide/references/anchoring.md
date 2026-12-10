# Anchoring elements

The guide highlights an element only after finding it on the live page, so each element needs a selector that survives restyling and refactors.

## Preference order

1. `{"type": "testid", "value": "..."}`: an existing `data-testid`.
2. `{"type": "id", "value": "..."}`: a stable, non-generated `id`.
3. `{"type": "role", "role": "button", "name": "Export"}`: accessible role and name, only when the name is fixed UI text and unique within the intended scope (not user data, not translated at runtime unless you record the default locale). Repeated row actions and ambiguous names need a reviewed stable anchor or no highlight. Recheck uniqueness, visibility and enabled state immediately before highlighting.
4. `{"type": "guide-id", "value": "...", "proposed": true}`: a new `data-guide-id`, proposed but not applied.

Avoid CSS classes, DOM position, and generated IDs; they break silently.

## Proposed attributes

For each `guide-id` anchor, add a hunk to `product-guide/proposed-anchors.patch` that adds `data-guide-id="<value>"` to the element in its component. Use the element's map ID as the value. Don't apply the patch; the team reviews it with the map.

## Unanchored elements

If no reasonable anchor exists (canvas-drawn UI, third-party widget), set `"anchor": null` and note why. The guide can still link to the route and describe the element in words, but won't highlight it.
