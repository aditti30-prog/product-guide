// Host-owned public mapping. No selectors, URLs or tool arguments are accepted from the model.
const targets = Object.freeze({
  'create-invoice-button': { route: '/invoices', paths: ['/invoices'], testId: 'new-invoice', label: 'New invoice' },
  'cancel-invoice-button': { route: '/invoices/:id/edit', paths: ['/invoices/42/edit', '/invoices/43/edit'], testId: 'cancel-invoice', label: 'Cancel invoice' },
});
const pages = Object.freeze({ '/invoices': 'Invoices', '/invoices/42/edit': 'Edit invoice', '/invoices/43/edit': 'Edit invoice' });

export function projectDemoGuidance({ steps, link }) {
  const highlights = [];
  for (const step of Array.isArray(steps) ? steps : []) {
    if (typeof step?.elementId !== 'string' || !Object.hasOwn(targets, step.elementId)) continue;
    const target = targets[step.elementId];
    if (step.route === target.route) highlights.push({ id: step.elementId, label: target.label });
  }
  const navigation = typeof link?.path === 'string' && Object.hasOwn(pages, link.path)
    ? { path: link.path, label: pages[link.path] } : null;
  return highlights.length || navigation ? { highlights, navigation } : null;
}

export function safeNavigation(value) {
  return typeof value === 'string' && Object.hasOwn(pages, value) ? value : null;
}

// Verify the actual current DOM at the moment of a user-initiated highlight.
// No click, focus, input, submission, script execution or mutation of business state.
export function findVisibleTarget(id, path, root = document) {
  if (typeof id !== 'string' || !Object.hasOwn(targets, id)) return null;
  const target = targets[id];
  if (!target.paths.includes(path)) return null;
  const matches = root.querySelectorAll('[data-testid="' + target.testId + '"]');
  if (matches.length !== 1) return null;
  const el = matches[0];
  if (el.matches(':disabled,[aria-disabled="true"]') || el.closest('[hidden],[inert],[aria-hidden="true"],[aria-disabled="true"]')) return null;
  const style = el.ownerDocument.defaultView.getComputedStyle(el);
  if (!el.getClientRects().length || style.visibility !== 'visible' || style.display === 'none' || style.opacity === '0' || style.pointerEvents === 'none') return null;
  const rect = el.getBoundingClientRect();
  const win = el.ownerDocument.defaultView;
  const x = Math.max(0, Math.min(win.innerWidth - 1, rect.left + rect.width / 2));
  const y = Math.max(0, Math.min(win.innerHeight - 1, rect.top + rect.height / 2));
  if (rect.width <= 0 || rect.height <= 0 || !el.contains(el.ownerDocument.elementFromPoint(x,y))) return null;
  return el;
}
