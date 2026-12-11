// Read-only browser guidance. Anchor metadata comes from the host authorization
// endpoint, never from a model or arbitrary DOM selectors.
const attributes = { testid: 'data-testid', id: 'id', 'guide-id': 'data-guide-id' };
const normalize = value => String(value ?? '').trim().replace(/\s+/g, ' ');

function roleOf(element) {
  const explicit = element.getAttribute('role');
  if (explicit) return explicit.split(/\s+/)[0];
  const tag = element.tagName.toLowerCase();
  const type = element.type;
  if (tag === 'button' || (tag === 'input' && ['button', 'submit', 'reset'].includes(type))) return 'button';
  if (tag === 'a' && element.hasAttribute('href')) return 'link';
  if (tag === 'select') return element.multiple || element.size > 1 ? 'listbox' : 'combobox';
  if (tag === 'textarea') return 'textbox';
  if (tag !== 'input') return null;
  if (['checkbox', 'radio', 'range', 'number'].includes(type)) {
    return { range: 'slider', number: 'spinbutton' }[type] ?? type;
  }
  return ['text', 'email', 'tel', 'url', 'search', 'password'].includes(type) ? 'textbox' : null;
}

// Deliberately limited accessible-name subset; use stable IDs for complex names.
// Do not read textbox values (they may be customer data).
function nameOf(element) {
  const refs = element.getAttribute('aria-labelledby');
  if (refs) {
    const nodes = refs.trim().split(/\s+/).map(id => element.ownerDocument.getElementById(id));
    if (nodes.some(node => !node)) return '';
    return normalize(nodes.map(node => node.textContent).join(' '));
  }
  const label = element.getAttribute('aria-label');
  if (label !== null) return normalize(label);
  if (element.labels?.length) return normalize([...element.labels].map(node => node.textContent).join(' '));
  if (element.tagName === 'INPUT') {
    return normalize(['button', 'submit', 'reset'].includes(element.type) ? element.value : '');
  }
  return normalize(element.textContent);
}

function matchingElements(anchor, root) {
  if (!anchor || anchor.proposed) return null;
  const attr = Object.hasOwn(attributes, anchor.type) ? attributes[anchor.type] : null;
  // Constant selectors plus exact comparisons: no arbitrary CSS evaluation.
  if (attr && typeof anchor.value === 'string' && anchor.value) {
    return [...root.querySelectorAll('[' + attr + ']')].filter(element => element.getAttribute(attr) === anchor.value);
  }
  if (anchor.type === 'role' && anchor.role && anchor.name) {
    return [...root.querySelectorAll('[role],button,a[href],input,textarea,select')]
      .filter(element => roleOf(element) === anchor.role && nameOf(element) === normalize(anchor.name));
  }
  return null;
}

export function inspectTarget(anchor, root = document) {
  const matches = matchingElements(anchor, root);
  if (!matches) return { state: 'unconfigured', target: null };
  if (!matches.length) return { state: 'missing', target: null };
  if (matches.length !== 1) return { state: 'ambiguous', target: null };

  const element = matches[0];
  const doc = element.ownerDocument;
  const win = doc.defaultView;
  const result = state => ({ state, target: element });
  if (!element.isConnected) return result('missing');

  const disabled = element.matches(':disabled,[aria-disabled="true"]')
    || element.closest('[inert],[aria-disabled="true"]');
  if (disabled) return result('disabled');

  const style = win.getComputedStyle(element);
  const hidden = element.closest('[hidden],[aria-hidden="true"]') || !element.getClientRects().length
    || style.visibility !== 'visible' || style.display === 'none';
  if (hidden) return result('hidden');
  for (let parent = element; parent; parent = parent.parentElement) {
    if (Number(win.getComputedStyle(parent).opacity) === 0) return result('hidden');
  }

  const rect = element.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return result('hidden');
  let left = Math.max(0, rect.left);
  let top = Math.max(0, rect.top);
  let right = Math.min(win.innerWidth, rect.right);
  let bottom = Math.min(win.innerHeight, rect.bottom);
  // Intersect clipping ancestors, including scroll panes.
  for (let parent = element.parentElement; parent && parent !== doc.body; parent = parent.parentElement) {
    const parentStyle = win.getComputedStyle(parent);
    const box = parent.getBoundingClientRect();
    if (/hidden|clip|scroll|auto/.test(parentStyle.overflowX)) {
      left = Math.max(left, box.left + parent.clientLeft);
      right = Math.min(right, box.left + parent.clientLeft + parent.clientWidth);
    }
    if (/hidden|clip|scroll|auto/.test(parentStyle.overflowY)) {
      top = Math.max(top, box.top + parent.clientTop);
      bottom = Math.min(bottom, box.top + parent.clientTop + parent.clientHeight);
    }
  }
  if (right <= left || bottom <= top) return result('offscreen');
  const hit = doc.elementFromPoint((left + right) / 2, (top + bottom) / 2);
  if (style.pointerEvents === 'none' || !element.contains(hit)) return result('obstructed');
  return { state: 'visible', target: element, rect: { left, top, right, bottom, width: right - left, height: bottom - top } };
}

const overlap = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
export function bubblePosition(rect, width, height, viewport, obstacles = []) {
  const pad = 8;
  const gap = 12;
  const { width: vw, height: vh } = viewport;
  if (width > vw - pad * 2 || height > vh - pad * 2) return null;
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const cx = rect.left + (rect.width - width) / 2;
  const cy = rect.top + (rect.height - height) / 2;
  const candidates = [
    [cx, rect.bottom + gap], [cx, rect.top - height - gap],
    [rect.right + gap, cy], [rect.left - width - gap, cy],
  ];
  for (const [x, y] of candidates) {
    const left = clamp(x, pad, vw - width - pad);
    const top = clamp(y, pad, vh - height - pad);
    const box = { left, top, right: left + width, bottom: top + height };
    if (!overlap(box, rect) && !obstacles.some(obstacle => overlap(box, obstacle))) return { left, top };
  }
  return null;
}

const statusText = {
  missing: 'Target has not appeared yet.',
  ambiguous: 'More than one matching target was found.',
  disabled: 'The target is disabled.',
  hidden: 'The target is hidden.',
  offscreen: 'The target is outside the visible area. Scroll manually to find it.',
  obstructed: 'The target is covered or cannot receive pointer input.',
  unconfigured: 'No approved anchor is installed.',
  checking: 'Checking whether guidance is still available…',
  denied: 'Guidance is no longer authorized for this screen.',
  error: 'Could not verify guidance. Try again.',
  route: 'Open the approved screen to continue.',
};
const targetStates = new Set(['missing', 'ambiguous', 'disabled', 'hidden', 'offscreen', 'obstructed', 'unconfigured']);
export function guidanceNotice(state) {
  if (state === 'visible') return 'Highlighted on this page. No action was taken.';
  if (!Object.hasOwn(statusText, state)) return '';
  return targetStates.has(state)
    ? 'That option is not visible or available on this screen. ' + statusText[state]
    : statusText[state];
}

// One active watcher. Renew BEFORE hard expiry; keep an overlay only for the
// same visible node, same approved anchor and still-valid grant. A request can
// never prolong the previous grant. All async results are scoped to their job.
export function watchGuidance({
  step, authorize, onState, onTarget, subscribeContext, root = document,
  obstacles = () => [], leaseMs = 20000, waitMs = 30000,
}) {
  const REQUEST_MS = 5000;
  const doc = root.ownerDocument ?? root;
  const win = doc.defaultView;
  // Use both clocks: monotonic time resists wall-clock rollback, while
  // wall time accounts for platforms where performance.now pauses in sleep.
  const startedWall = win.Date.now();
  const startedMono = win.performance.now();
  let lastTime = 0;
  const now = () => {
    lastTime = Math.max(lastTime, win.Date.now() - startedWall, win.performance.now() - startedMono);
    return lastTime;
  };
  let stopped = false;
  let frame = null;
  let renewal = null;
  let expiry = null;
  let deadline = null;
  let request = null;
  let anchor = null;
  let grant = null;
  let observedTarget = null;
  let overlay = null;
  let bubble = null;
  let lastState = null;
  const owned = new WeakSet();
  const events = ['scroll', 'resize', 'popstate', 'transitionend', 'animationend'];

  function state(value) {
    if (lastState !== value) {
      lastState = value;
      onState(value);
    }
  }
  function remove() {
    overlay?.remove();
    bubble?.remove();
    overlay = null;
    bubble = null;
  }
  function cancelRequest() {
    if (!request) return;
    const pending = request;
    request = null; // Invalidate before abort dispatches any continuation.
    win.clearTimeout(pending.timeout);
    pending.controller.abort();
  }
  function clearGrant() {
    grant = null;
    win.clearTimeout(renewal);
    win.clearTimeout(expiry);
    remove();
  }
  function pendingDeadline() {
    if (doc.hidden || deadline !== null) return;
    deadline = win.setTimeout(() => {
      deadline = null;
      fail(lastState === 'checking' ? 'error' : lastState ?? 'missing');
    }, waitMs);
  }
  function stop() {
    if (stopped) return;
    stopped = true;
    cancelRequest();
    clearGrant();
    observer.disconnect();
    resize.disconnect();
    unsubscribe?.();
    for (const event of events) win.removeEventListener(event, schedule, true);
    doc.removeEventListener('visibilitychange', visibilityChanged);
    win.removeEventListener('pageshow', restored);
    if (frame !== null) win.cancelAnimationFrame(frame);
    win.clearTimeout(deadline);
    deadline = null;
  }
  function fail(value) {
    stop();
    state(value);
  }
  function schedule() {
    if (!stopped && !doc.hidden && frame === null) frame = win.requestAnimationFrame(check);
  }
  function makeOverlay(className) {
    const node = doc.createElement('div');
    node.className = className;
    node.setAttribute('aria-hidden', 'true');
    owned.add(node);
    doc.body.append(node);
    return node;
  }
  function paint(result) {
    if (!overlay?.isConnected) overlay = makeOverlay('pg-highlight');
    if (!bubble?.isConnected) {
      bubble = makeOverlay('pg-guidance-bubble');
      bubble.textContent = step.label;
    }
    for (const key of ['left', 'top', 'width', 'height']) {
      const value = result.rect[key] + 'px';
      if (overlay.style[key] !== value) overlay.style[key] = value;
    }
    const box = bubble.getBoundingClientRect();
    const position = bubblePosition(result.rect, box.width, box.height,
      { width: win.innerWidth, height: win.innerHeight }, obstacles());
    const visibility = position ? 'visible' : 'hidden';
    if (bubble.style.visibility !== visibility) bubble.style.visibility = visibility;
    if (position) {
      for (const key of ['left', 'top']) {
        const value = position[key] + 'px';
        if (bubble.style[key] !== value) bubble.style[key] = value;
      }
    }
    win.clearTimeout(deadline);
    deadline = null;
    onTarget?.(result.target);
    state('visible');
  }

  function armGrant(target, expiresAt) {
    grant = { target, expiresAt };
    win.clearTimeout(renewal);
    win.clearTimeout(expiry);
    const remaining = Math.max(0, expiresAt - now());
    // Start renewal early enough to finish within the original hard lease.
    const renewIn = Math.max(0, remaining - leaseMs / 2);
    renewal = win.setTimeout(() => {
      if (!stopped && !doc.hidden && grant?.target === target && now() < expiresAt) verify(target, true);
    }, renewIn);
    expiry = win.setTimeout(() => {
      if (stopped || grant?.expiresAt !== expiresAt) return;
      if (doc.hidden) suspend();
      else fail('error');
    }, remaining);
  }

  function requestFailed(job, background, retry) {
    if (stopped || request !== job) return;
    if (doc.hidden) return suspend();
    const canRetry = background && !retry && grant?.target === job.target
      && now() < grant.expiresAt;
    if (!canRetry) return fail('error');
    cancelRequest();
    // Retry only a transport failure, never a denial. The original grant
    // and its expiry timer stay in force during this bounded second attempt.
    verify(job.target, true, true);
  }

  async function verify(expectedTarget = null, background = false, retry = false) {
    if (stopped || request || doc.hidden) return;
    if (!background) {
      clearGrant();
      state('checking');
      pendingDeadline();
    }
    const job = {
      controller: new AbortController(),
      target: expectedTarget,
      startedAt: now(),
      timeout: null,
    };
    request = job;
    job.timeout = win.setTimeout(() => {
      requestFailed(job, background, retry);
    }, REQUEST_MS);

    try {
      const response = await authorize(step, job.controller.signal);
      if (stopped || request !== job) return;
      if (doc.hidden) return suspend();
      // A delayed renewal cannot resurrect an expired old grant, even if browser
      // timers were throttled while the tab was inactive.
      if (background && (!grant || now() >= grant.expiresAt)) return fail('error');
      if (win.location.pathname !== step.path) return fail('route');
      if (!response || response.id !== step.id || response.path !== step.path || !response.anchor) return fail('denied');

      const nextAnchor = response.anchor;
      const changedAnchor = anchor && JSON.stringify(anchor) !== JSON.stringify(nextAnchor);
      anchor = nextAnchor;
      const current = inspectTarget(anchor, root);
      const sameTarget = !expectedTarget || current.target === expectedTarget;
      const expiresAt = job.startedAt + leaseMs;
      if (now() >= expiresAt) return fail('error');

      if (current.state !== 'visible' || !sameTarget || changedAnchor) {
        // Record the new approved anchor, but never transfer the old lease to a
        // replacement node (or changed anchor). A new foreground grant is needed.
        clearGrant();
        state(current.state === 'visible' ? 'checking' : current.state);
        pendingDeadline();
      } else {
        armGrant(current.target, expiresAt);
      }
    } catch {
      requestFailed(job, background, retry);
    } finally {
      win.clearTimeout(job.timeout);
      if (request === job) {
        request = null;
        schedule();
      }
    }
  }

  function suspend() {
    if (stopped) return;
    cancelRequest();
    clearGrant();
    win.clearTimeout(deadline);
    deadline = null;
    if (frame !== null) win.cancelAnimationFrame(frame);
    frame = null;
    state('checking');
  }

  function visibilityChanged() {
    if (doc.hidden) suspend();
    else invalidate();
  }

  function restored() {
    if (doc.hidden) suspend();
    else invalidate();
  }

  function invalidate() {
    if (stopped) return;
    if (doc.hidden) return suspend();
    cancelRequest();
    clearGrant();
    state('checking'); // Synchronously revoke the UI and the Next control.
    pendingDeadline();
    schedule();
  }

  function check() {
    frame = null;
    if (stopped) return;
    if (doc.hidden) return suspend();
    if (win.location.pathname !== step.path) return fail('route');
    if (grant && now() >= grant.expiresAt) return fail('error');
    if (!anchor) {
      if (!request) verify();
      return;
    }
    const result = inspectTarget(anchor, root);
    if (result.target !== observedTarget) {
      if (observedTarget) resize.unobserve(observedTarget);
      observedTarget = result.target;
      if (observedTarget) resize.observe(observedTarget);
    }

    // Invalidate before considering a pending renewal. No stale overlay can
    // remain merely because another request is in flight.
    if (result.state !== 'visible') {
      cancelRequest();
      clearGrant();
      state(result.state);
      pendingDeadline();
      return;
    }
    if (grant?.target !== result.target) {
      clearGrant();
      if (request && request.target !== result.target) cancelRequest();
      state('checking');
      pendingDeadline();
      if (!request) verify(result.target);
      return;
    }
    paint(result);
  }

  // Ignore mutations caused by our actual overlay nodes, not elements that
  // happen to share our CSS class. All host mutations remain observable.
  function ownMutation(record) {
    if (owned.has(record.target)) return true;
    if (record.type !== 'childList') return false;
    const nodes = [...record.addedNodes, ...record.removedNodes];
    return nodes.length > 0 && nodes.every(node => owned.has(node));
  }
  const observer = new win.MutationObserver(records => {
    if (!records.some(record => !ownMutation(record))) return;
    // Revoke a disconnected node immediately. All expensive matching,
    // visibility and geometry reads are coalesced into the next frame.
    if (grant && !grant.target.isConnected) {
      cancelRequest();
      clearGrant();
      state('checking');
      pendingDeadline();
    }
    schedule();
  });
  const resize = new win.ResizeObserver(schedule);
  const unsubscribe = subscribeContext?.(invalidate);
  observer.observe(doc.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
  resize.observe(doc.documentElement);
  for (const event of events) win.addEventListener(event, schedule, true);
  doc.addEventListener('visibilitychange', visibilityChanged);
  win.addEventListener('pageshow', restored);
  if (doc.hidden) suspend();
  else verify();
  return stop;
}
