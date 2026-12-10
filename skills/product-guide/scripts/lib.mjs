// Shared logic for product-guide scripts. Node 18+, standard library only.
import { readFileSync, existsSync, realpathSync, statSync } from 'node:fs';
import { join, relative, isAbsolute } from 'node:path';
import { createHash } from 'node:crypto';

export const ENUMS = {
  visibility: ['customer', 'internal'],
  status: ['observed', 'inferred', 'unknown'],
  kbType: ['where', 'how', 'can-i', 'meaning', 'why-when'],
  routing: ['sales', 'support', 'admin'],
  anchor: ['testid', 'id', 'role', 'guide-id'],
};

export const loadJson = (path) => JSON.parse(readFileSync(path, 'utf8'));
export const loadJsonIfExists = (path, fallback) => (existsSync(path) ? loadJson(path) : fallback);
export const sha256File = (path) => createHash('sha256').update(readFileSync(path)).digest('hex');

const arr = (v) => (Array.isArray(v) ? v : []);
const isRestricted = (el) => arr(el.requiresRole).length > 0 || arr(el.requiresEntitlement).length > 0;
export const isCustomer = (x) => x.visibility === 'customer';

// ---------- validation ----------

export function validate(map) {
  const errors = [];
  const warnings = [];
  const err = (where, msg) => errors.push(`${where}: ${msg}`);
  const warn = (where, msg) => warnings.push(`${where}: ${msg}`);

  for (const key of ['routes', 'elements']) {
    if (!Array.isArray(map[key])) err(key, 'must be an array');
  }
  const routes = arr(map.routes);
  const elements = arr(map.elements);
  const tasks = arr(map.tasks);
  const knowledge = arr(map.knowledge);
  const outside = arr(map.outsideRepo);

  // An empty map would pass every other check and ship a guide that knows nothing.
  if (!routes.some(isCustomer)) err('discovery', 'no customer-facing routes found; check the app root and router support before review');
  if (!elements.some(isCustomer)) err('discovery', 'no customer-facing elements found; check the app root and component folders before review');
  if (!knowledge.some(isCustomer)) warn('discovery', 'no customer-facing knowledge entries');

  const routeByPath = new Map();
  for (const r of routes) {
    const w = `route ${r.path ?? '?'}`;
    if (typeof r.path !== 'string') err(w, 'path is required');
    else if (routeByPath.has(r.path)) err(w, 'duplicate path');
    else routeByPath.set(r.path, r);
    checkEnum(r.visibility, ENUMS.visibility, w, 'visibility', err);
    checkEnum(r.status, ENUMS.status, w, 'status', err);
    checkRequirements(r, w, err);
    if (isCustomer(r) && !r.label) warn(w, 'customer route has no label');
    for (const f of arr(r.screenContext)) {
      const fw = `${w} screenContext ${f.name ?? '?'}`;
      if (!f.name || !f.meaning) err(fw, 'name and meaning are required');
      if (!f.source || (!f.source.hook && !f.source.selector)) err(fw, 'source needs a hook or a selector');
    }
    checkEvidence(r, w, err);
    checkFacts(r, w, err);
  }

  const ids = new Set();
  const claim = (id, w) => {
    if (typeof id !== 'string' || !id) return err(w, 'id is required');
    if (/^(screen|route):/.test(id)) err(w, 'reserved id prefix');
    if (ids.has(id)) err(w, `duplicate id "${id}"`);
    ids.add(id);
  };

  const elementById = new Map();
  for (const el of elements) {
    const w = `element ${el.id ?? '?'}`;
    claim(el.id, w);
    elementById.set(el.id, el);
    checkEnum(el.visibility, ENUMS.visibility, w, 'visibility', err);
    checkEnum(el.status, ENUMS.status, w, 'status', err);
    checkRequirements(el, w, err);
    if (el.discloseWhenUnavailable !== undefined && typeof el.discloseWhenUnavailable !== 'boolean') err(w, 'discloseWhenUnavailable must be boolean');
    if (!el.label) err(w, 'label is required');
    checkQuestions(el, w, err);
    const route = routeByPath.get(el.route);
    if (!route) err(w, `route "${el.route}" is not in routes`);
    else if (isCustomer(el) && !isCustomer(route)) err(w, 'customer element sits on an internal route');
    if (isCustomer(el) && !el.purpose) err(w, 'customer element needs a customer-facing purpose');
    if (el.anchor === null || el.anchor === undefined) {
      if (isCustomer(el)) warn(w, 'no anchor: the guide can link but not highlight');
    } else checkEnum(el.anchor.type, ENUMS.anchor, w, 'anchor.type', err);
    if (el.requiresStateCheck !== undefined && typeof el.requiresStateCheck !== 'boolean') err(w, 'requiresStateCheck must be boolean');
    if (isCustomer(el) && el.requiresStateCheck === true && el.discloseWhenUnavailable !== false && (typeof el.stateUnavailableReason !== 'string' || !el.stateUnavailableReason.trim())) err(w, 'conditional element needs a stateUnavailableReason (or discloseWhenUnavailable: false)');
    if (isCustomer(el) && isRestricted(el)) {
      if (el.discloseWhenUnavailable === undefined) warn(w, 'discloseWhenUnavailable not set; treated as true');
      if (el.discloseWhenUnavailable !== false && !el.unavailableReason) {
        err(w, 'restricted customer element needs an unavailableReason (or discloseWhenUnavailable: false)');
      }
    }
    checkEvidence(el, w, err);
    checkFacts(el, w, err);
  }

  for (const t of tasks) {
    const w = `task ${t.id ?? '?'}`;
    claim(t.id, w);
    checkEnum(t.visibility, ENUMS.visibility, w, 'visibility', err);
    checkEnum(t.status, ENUMS.status, w, 'status', err);
    if (!t.title) err(w, 'title is required');
    checkQuestions(t, w, err);
    if (!arr(t.steps).length) err(w, 'steps must list at least one element id');
    for (const s of arr(t.steps)) {
      const el = elementById.get(s);
      if (!el) err(w, `step "${s}" is not an element`);
      else if (isCustomer(t) && !isCustomer(el)) err(w, `customer task uses internal element "${s}"`);
    }
    checkEvidence(t, w, err);
    checkFacts(t, w, err);
  }

  for (const k of knowledge) {
    const w = `knowledge ${k.id ?? '?'}`;
    claim(k.id, w);
    checkEnum(k.visibility, ENUMS.visibility, w, 'visibility', err);
    checkEnum(k.status, ENUMS.status, w, 'status', err);
    checkEnum(k.type, ENUMS.kbType, w, 'type', err);
    if (!arr(k.questions).length) err(w, 'questions must not be empty');
    if (typeof k.answer !== 'string' || !k.answer.trim()) err(w, 'answer is required');
    for (const e of arr(k.elements)) {
      const el = elementById.get(e);
      if (!el) err(w, `element "${e}" is not in elements`);
      else if (isCustomer(k) && !isCustomer(el)) err(w, `customer entry references internal element "${e}"`);
    }
    for (const r of arr(k.routes)) {
      const route = routeByPath.get(r);
      if (!route) err(w, `route "${r}" is not in routes`);
      else if (isCustomer(k) && !isCustomer(route)) err(w, `customer entry references internal route "${r}"`);
    }
    checkEvidence(k, w, err);
    checkFacts(k, w, err);
  }

  for (const o of outside) {
    const w = `outsideRepo ${o.id ?? '?'}`;
    claim(o.id, w);
    if (!o.what) err(w, 'what is required');
    checkEnum(o.routing, ENUMS.routing, w, 'routing', err);
    if (typeof o.acknowledged !== 'boolean') err(w, 'acknowledged must be true or false');
    checkFacts(o, w, err);
  }

  return { errors, warnings };
}

function checkRequirements(x, where, err) {
  for (const key of ['requiresRole', 'requiresEntitlement']) {
    if (x[key] !== undefined && (!Array.isArray(x[key]) || x[key].some(v => typeof v !== 'string' || !v.trim()))) err(where, key + ' must be a list of nonempty strings');
  }
}

function checkQuestions(x, where, err) {
  if (x.questions !== undefined && (!Array.isArray(x.questions) || x.questions.some(q => typeof q !== 'string' || !q.trim()))) err(where, 'questions must be a list of nonempty text alternatives');
}

function checkEnum(value, allowed, where, field, err) {
  if (!allowed.includes(value)) err(where, `${field} must be one of ${allowed.join(', ')} (got ${JSON.stringify(value)})`);
}

// Observed and inferred claims must point at the code they came from.
function checkEvidence(x, where, err) {
  if ((x.status === 'observed' || x.status === 'inferred') && !arr(x.evidence).length) {
    err(where, `${x.status} entries need evidence (repository file paths)`);
  }
}

function checkFacts(x, where, err) {
  for (const f of arr(x.displayedFacts)) {
    if (typeof f?.text !== 'string' || !f.text.trim() || typeof f?.evidence !== 'string' || !f.evidence) {
      err(where, 'each displayedFacts item needs text and an evidence file path');
    }
  }
}

// ---------- denylist ----------

export const DEFAULT_PATTERNS = {
  block: [
    { kind: 'file path', source: String.raw`\b[\w.\-/]+\.(?:tsx?|jsx?|mjs|cjs|py|rb|go|java|kt|php|sql|ya?ml|json|env)\b` },
    { kind: 'API path', source: String.raw`(?:^|\s|["'(])/api/[\w\-/{}:]+` },
    { kind: 'environment variable', source: String.raw`\b[A-Z][A-Z0-9]*_[A-Z0-9_]{2,}\b` },
  ],
  mechanism: [
    { kind: 'threshold comparison', source: String.raw`(?:[<>]=?|≥|≤)\s*\d` },
    { kind: 'decimal number', source: String.raw`\b\d+\.\d+\b` },
    { kind: 'snake_case identifier', source: String.raw`\b[a-z]+(?:_[a-z0-9]+)+\b` },
    { kind: 'camelCase identifier', source: String.raw`\b[a-z]+[A-Z][A-Za-z0-9]*\b` },
  ],
};

// Terms and canaries always block. Pattern hits (paths, identifiers, thresholds, decimals) block
// unless the exact wording is proven to be shown to the customer (displayedFacts) or team-allowed.
// Internal names, all ids and evidence paths must never appear in customer-facing text.
export function deriveDenylist(map, extra = {}) {
  const terms = new Set([...arr(extra.terms), ...arr(extra.flags)]);
  const add = (t) => typeof t === 'string' && t.trim().length >= 3 && terms.add(t.trim());
  const all = [...arr(map.routes), ...arr(map.elements), ...arr(map.tasks), ...arr(map.knowledge), ...arr(map.outsideRepo)];

  for (const x of all) {
    // Compound ids (kebab, snake, numbered) are identifiers; a single plain word like "export" is not.
    if (typeof x.id === 'string' && /[-_\d]/.test(x.id)) add(x.id);
    arr(x.evidence).forEach(add);
    if (!isCustomer(x) && !('routing' in x)) {
      add(x.label);
      add(x.title);
      if (x.path) add(x.path);
    }
  }
  // Customer-facing labels must stay usable even if an internal entry shares the word.
  const customerLabels = new Set(
    all.filter(isCustomer).flatMap((x) => [x.label, x.title]).filter(Boolean).map((s) => s.toLowerCase()),
  );
  const allow = new Set(arr(extra.allow).map((s) => s.toLowerCase()));
  const conflicts = [];
  for (const t of [...terms]) {
    const lower = t.toLowerCase();
    if (allow.has(lower)) terms.delete(t);
    else if (customerLabels.has(lower)) {
      terms.delete(t);
      conflicts.push(t);
    }
  }
  return {
    terms: [...terms].sort(),
    canaries: arr(extra.canaries),
    patterns: DEFAULT_PATTERNS,
    allow: [...allow],
    conflicts,
  };
}

export function scanText(text, deny) {
  if (typeof text !== 'string' || !text) return [];
  const hits = [];
  const lower = text.toLowerCase();
  for (const c of deny.canaries) if (text.includes(c)) hits.push({ kind: 'canary', match: c, allowable: false });
  for (const t of deny.terms) if (lower.includes(t.toLowerCase())) hits.push({ kind: 'denylist term', match: t, allowable: false });
  for (const group of ['block', 'mechanism']) {
    for (const p of deny.patterns[group]) {
      for (const m of text.matchAll(new RegExp(p.source, 'g'))) {
        hits.push({ kind: p.kind, match: m[0].trim(), allowable: true });
      }
    }
  }
  return hits;
}

// Every piece of text a customer could read.
// Pass all = true for a runtime map, where every entry is already customer-facing.
export function customerTexts(map, all = false) {
  const out = [];
  const keep = (x) => all || isCustomer(x);
  const push = (where, text, owner) => text && out.push({ where, text, facts: arr(owner.displayedFacts) });
  for (const r of arr(map.routes).filter(keep)) {
    push(`route ${r.path} label`, r.label, r);
    for (const f of arr(r.screenContext)) push(`route ${r.path} screenContext ${f.name}`, f.meaning, r);
  }
  for (const e of arr(map.elements).filter(keep)) {
    push(`element ${e.id} label`, e.label, e);
    push(`element ${e.id} purpose`, e.purpose, e);
    push(`element ${e.id} unavailableReason`, e.unavailableReason, e);
    push(`element ${e.id} stateUnavailableReason`, e.stateUnavailableReason, e);
    arr(e.questions).forEach((q, i) => push(`element ${e.id} question ${i + 1}`, q, e));
  }
  for (const t of arr(map.tasks).filter(keep)) {
    push(`task ${t.id} title`, t.title, t);
    arr(t.questions).forEach((q, i) => push(`task ${t.id} question ${i + 1}`, q, t));
  }
  for (const k of arr(map.knowledge).filter(keep)) {
    push(`knowledge ${k.id} answer`, k.answer, k);
    arr(k.questions).forEach((q, i) => push(`knowledge ${k.id} question ${i + 1}`, q, k));
  }
  for (const o of arr(map.outsideRepo)) {
    push(`outsideRepo ${o.id} what`, o.what, o);
    push(`outsideRepo ${o.id} answer`, o.answer, o);
  }
  return out;
}

// A displayed fact counts only if its exact text is in the cited repository file (UI text, translations).
function safeEvidenceFile(repoRoot, evidence) {
  if (!repoRoot || typeof evidence !== 'string' || isAbsolute(evidence)) return null;
  try {
    const root = realpathSync(repoRoot);
    const file = realpathSync(join(root, evidence));
    const rel = relative(root, file);
    if (!rel || isAbsolute(rel) || rel === '..' || rel.startsWith('../') || rel.startsWith('..\\')) return null;
    if (rel.split(/[/\\]/).some(s => /^(?:\.env(?:\..*)?|\.git|secrets?|credentials?|node_modules)$/i.test(s))) return null;
    if (!statSync(file).isFile()) return null;
    return file;
  } catch { return null; }
}

export function isProvenFact(fact, repoRoot) {
  if (typeof fact?.text !== 'string') return false;
  const file = safeEvidenceFile(repoRoot, fact.evidence);
  return !!file && readFileSync(file, 'utf8').includes(fact.text);
}

// Pin all reviewed setup artifacts and resolvable cited source files. Null marks missing
// or unresolved evidence; independent evidence/coverage review is still required.
export function approvalManifest(dir, map) {
  const names = ['product-map.json', 'tests.json', 'test-report.md', 'decisions.md', 'map.html', 'denylist-extra.json', 'proposed-anchors.patch', 'guide-config.json'];
  const artifacts = Object.fromEntries(names.map(name => [name, existsSync(join(dir, name)) ? sha256File(join(dir, name)) : null]));
  const entries = [...arr(map.routes), ...arr(map.elements), ...arr(map.tasks), ...arr(map.knowledge), ...arr(map.outsideRepo)];
  const cited = [...new Set(entries.flatMap(x => [...arr(x.evidence), ...arr(x.displayedFacts).map(f => f.evidence)]).filter(x => typeof x === 'string'))].sort();
  const evidence = Object.fromEntries(cited.map(path => {
    const file = safeEvidenceFile(repoRootOf(dir), path);
    return [path, file ? sha256File(file) : null];
  }));
  return { artifacts, evidence };
}

// Returns every finding with status "block" or "allowed" (and the reason it was allowed).
export function displayedHitMatches(hit, value, deny) {
  return hit.allowable && scanText(value, deny).some(p => p.allowable && p.kind === hit.kind && p.match.toLowerCase() === hit.match.toLowerCase());
}

export function scanMap(map, deny, { all = false, repoRoot = null } = {}) {
  const allow = new Set(arr(deny.allow));
  const findings = [];
  const reported = new Set();
  for (const { where, text, facts } of customerTexts(map, all)) {
    const proven = facts.filter((f) => isProvenFact(f, repoRoot));
    for (const f of facts) {
      if (!proven.includes(f) && !reported.has(f) && reported.add(f)) findings.push({ where, kind: 'unproven displayed fact', match: f.text, status: 'block', reason: `not found in ${f.evidence}` });
    }
    for (const h of scanText(text, deny)) {
      const shown = proven.find(f => displayedHitMatches(h, f.text, deny));
      if (shown) findings.push({ where, ...h, status: 'allowed', reason: `shown to customer (${shown.evidence})` });
      else if (h.allowable && allow.has(h.match.toLowerCase())) findings.push({ where, ...h, status: 'allowed', reason: 'team allow list' });
      else findings.push({ where, ...h, status: 'block' });
    }
  }
  return findings;
}

export function blockedScanMessages(map, deny, repoRoot) {
  return scanMap(map, deny, { repoRoot }).filter((f) => f.status === 'block')
    .map((f) => `${f.where}: ${f.kind} "${f.match}"`);
}

export const repoRootOf = (productGuideDir) => join(productGuideDir, '..');

// ---------- runtime map ----------

const pick = (o, keys) => Object.fromEntries(keys.filter((k) => o[k] !== undefined).map((k) => [k, o[k]]));

export function buildRuntimeMap(map, mapSha256) {
  const customerRoutes = new Set(arr(map.routes).filter(isCustomer).map((r) => r.path));
  return {
    version: map.version ?? 1,
    builtFrom: mapSha256,
    routes: arr(map.routes).filter(isCustomer).map((r) => ({
      ...pick(r, ['path', 'label', 'requiresRole', 'requiresEntitlement']),
      screenContext: arr(r.screenContext).map((f) => pick(f, ['name', 'meaning', 'source', 'mask'])),
    })),
    elements: arr(map.elements)
      .filter((e) => isCustomer(e) && customerRoutes.has(e.route))
      .map((e) => ({
        ...pick(e, ['id', 'label', 'purpose', 'route', 'anchor', 'requiresRole', 'requiresEntitlement', 'unavailableReason', 'requiresStateCheck', 'stateUnavailableReason', 'questions', 'docs']),
        discloseWhenUnavailable: e.discloseWhenUnavailable !== false,
      })),
    tasks: arr(map.tasks).filter(isCustomer).map((t) => pick(t, ['id', 'title', 'steps', 'questions'])),
    knowledge: arr(map.knowledge).filter(isCustomer).map((k) => pick(k, ['id', 'type', 'questions', 'answer', 'elements', 'routes'])),
    outsideRepo: arr(map.outsideRepo).map((o) => ({ ...pick(o, ['id', 'what', 'routing']), answer: o.answer ?? null })),
  };
}

export function printList(title, items) {
  if (!items.length) return;
  console.log(`\n${title} (${items.length})`);
  for (const i of items) console.log(`  - ${i}`);
}
