// Local, single-operator test harness. Uses the real server; never a production auth boundary.
import { readFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createGuide } from '../../../packages/server/src/index.mjs';
import { makeModelCaller } from '../../../packages/server/src/model.mjs';
import { hasAccess, elementAccess, parseModelJson } from '../../../packages/server/src/core.mjs';
import { findRoute, resolveRoute } from '../../../packages/server/src/routes.mjs';

const jsonFile = path => JSON.parse(readFileSync(path, 'utf8'));
const record = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const list = x => Array.isArray(x) ? x : [];
const validText = (x, max = 200) => typeof x === 'string' && x.trim().length > 0 && x.length <= max;
const requireValid = (ok, message) => { if (!ok) throw new Error(message); };
const response = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

/** Rebuild through the canonical approval gate. Never accept stale compiled files or a draft. */
export function loadApprovedGuide(dir) {
  const root = resolve(dir);
  const script = fileURLToPath(new URL('../../../skills/product-guide/scripts/build.mjs', import.meta.url));
  const build = spawnSync(process.execPath, [script, root], { encoding: 'utf8', timeout: 60_000, stdio: ['ignore', 'pipe', 'pipe'] });
  requireValid(build.status === 0, 'Approved guide could not be compiled. Run build.mjs locally to inspect the private errors; review and re-approve if stale.');
  return { runtimeMap: jsonFile(join(root, 'runtime-map.json')), denylist: jsonFile(join(root, 'denylist.json')) };
}

/** Scenario inputs are local reviewed synthetic fixtures, not client claims. Validate all references
 * and concrete URL resolution before any model call. No role/plan/entitlement combinations invented. */
export function validateScenarios(map, scenarios) {
  requireValid(Array.isArray(scenarios) && scenarios.length > 0 && scenarios.length <= 200, 'Provide 1–200 synthetic scenarios in a JSON array.');
  const ids = new Set(), result = [];
  const roles = new Set([...map.routes, ...map.elements].flatMap(x => list(x.requiresRole)));
  const entitlements = new Set([...map.routes, ...map.elements].flatMap(x => list(x.requiresEntitlement)));
  for (const [i, s] of scenarios.entries()) {
    const fail = (ok, msg) => requireValid(ok, 'Scenario ' + (i + 1) + ': ' + msg);
    fail(record(s) && validText(s.id, 80) && /^[a-zA-Z0-9_-]+$/.test(s.id) && !ids.has(s.id), 'unique simple id required');
    ids.add(s.id);
    fail(validText(s.label) && record(s.user) && validText(s.user.role) && validText(s.user.plan), 'label and explicit role/plan required');
    fail(Array.isArray(s.user.entitlements) && s.user.entitlements.every(e => validText(e) && entitlements.has(e)), 'entitlements must be declared map keys');
    // Unrestricted/customer roles may never occur in a requiresRole list; explicit local fixtures are allowed.
    const user = { role: s.user.role, plan: s.user.plan, entitlements: [...new Set(s.user.entitlements)], routeParams: {}, elementAvailability: {} };
    const input = {};
    fail(s.route === null || s.route === undefined || validText(s.route, 500), 'route must be a mapped pattern or null');
    const page = s.route == null ? null : map.routes.find(r => r.path === s.route);
    fail(s.route == null || (page && hasAccess(page, user).ok), 'route must exist and be accessible to the simulated account');
    const params = s.routeParams ?? {};
    fail(record(params) && Object.values(params).every(v => validText(v) || (Array.isArray(v) && v.every(x => validText(x)))), 'invalid synthetic route parameters');
    user.routeParams = params;
    if (page) {
      const path = resolveRoute(page.path, params);
      fail(path && path.startsWith('/') && !path.startsWith('//') && findRoute(map, path) === page, 'route parameters do not resolve to the selected page');
      input.route = path;
    }
    const ctx = s.screenContext ?? {};
    const declared = new Map(list(page?.screenContext).map(x => [x.name, x]));
    fail(record(ctx) && Object.entries(ctx).every(([k,v]) => declared.has(k) && (typeof v === 'string' && v.length <= 300 || typeof v === 'number' && Number.isFinite(v))), 'screen context must use declared fields and bounded synthetic values');
    input.screenContext = ctx;
    const state = s.elementAvailability ?? {};
    const currentElements = list(map.elements).filter(e => page && e.route === page.path);
    const conditional = new Set(currentElements.filter(e => e.requiresStateCheck === true).map(e => e.id));
    fail(record(state) && Object.entries(state).every(([k,v]) => conditional.has(k) && typeof v === 'boolean'), 'state decisions must be booleans for conditional elements on the selected page');
    user.elementAvailability = state;
    if (s.anchorsPresent !== undefined) {
      fail(Array.isArray(s.anchorsPresent) && s.anchorsPresent.every(id => currentElements.some(e => e.id === id && e.anchor && elementAccess(e, user).ok)), 'anchors must be available mapped elements on this page');
      input.anchorsPresent = [...new Set(s.anchorsPresent)];
    }
    result.push({ id: s.id, label: s.label, user, input, page: page?.label ?? page?.path ?? 'No current screen' });
  }
  return result;
}

/** Bounded, local operator session. No raw prompts or model output returned by inspection. */
export function createPlayground({ runtimeMap, denylist, scenarios, model, token, mode = 'live', maxCalls = 25 }) {
  const validated = validateScenarios(runtimeMap, scenarios);
  requireValid(validText(token, 200), 'Local service token required');
  requireValid(Number.isInteger(maxCalls) && maxCalls >= 1 && maxCalls <= 100, 'Question budget must be 1–100.');
  const byId = new Map(validated.map(s => [s.id,s]));
  const invoke = makeModelCaller(model);
  let calls = 0;
  const threads = new Map();
  const guide = createGuide({ runtimeMap, denylist, debug: true, getUserContext: () => null,
    model: { call: async input => {
      if (calls >= maxCalls) throw new Error('Local question budget exhausted');
      calls++;
      return invoke(input);
    } } });
  const authorized = req => req.headers.get('authorization') === 'Bearer ' + token;
  return {
    config: () => ({ mode, maxCalls, remaining: maxCalls - calls, scenarios: validated.map(s => ({
      id: s.id, label: s.label, role: s.user.role, plan: s.user.plan, page: s.page,
      conditionalCount: Object.keys(s.user.elementAvailability).length
    })) }),
    context: (req, hint, threadId) => {
      if (!authorized(req) || !byId.has(hint)) throw new Error('Invalid local scenario');
      if (threads.has(threadId) && threads.get(threadId) !== hint) throw new Error('Start a fresh chat for another scenario');
      if (!threads.has(threadId) && threads.size >= 200) throw new Error('Restart local playground');
      threads.set(threadId, hint);
      return { route: hint };
    },
    guide: { handler: async req => {
      if (!authorized(req)) return response({ error: 'Unauthorized' }, 401);
      const body = await req.json();
      const scenario = byId.get(body.route);
      if (!scenario || !validText(body.question, 500)) return response({ error: 'Invalid scenario or question' }, 400);
      if (calls >= maxCalls) return response({ error: 'Question budget exhausted; restart only if you intend more calls' }, 429);
      // Direct answer() is intentionally limited to trusted, reviewed local fixtures.
      const result = await guide.answer({ ...scenario.input, question: body.question, history: body.history }, scenario.user);
      return response(result);
    } },
    inspection: result => {
      const supplied = list(result.debug?.factIds);
      const cited = list(parseModelJson(result.debug?.raw)?.sources);
      return {
        status: result.status, handoff: result.handoff ?? null,
        steps: list(result.steps).map(s => ({ label: s.label, route: s.route })),
        link: result.link ? { label: result.link.label, path: result.link.path } : null,
        supplied, cited: cited.filter(id => supplied.includes(id)), invalidCitationCount: cited.filter(id => !supplied.includes(id)).length,
        modelError: result.debug?.modelError ?? null,
        // Do not forward arbitrary trace strings, raw output, denylist or screen values.
        checks: list(result.debug?.trace).map(t => ['unknown screen source','unsupported source','invalid reply shape','phantom task','phantom element','phantom or inaccessible page','link dropped','anchor missing on page','blocked','unparseable model output','model said unknown','no sources','empty answer','invalid status','pricing question','outside-repository topic','model presented an unavailable feature','unavailable without an unavailable feature','inaccessible','task dependencies'].find(prefix => t.startsWith(prefix)) ?? 'other validation decision'),
        remaining: maxCalls - calls
      };
    }
  };
}
export function openPlayground({ env, fixture, scripted, token }) {
  const useFixture = env.GUIDE_PLAYGROUND_FIXTURE === '1';
  if (!env.GUIDE_PLAYGROUND_DIR && !useFixture) return null;
  requireValid(!(useFixture && env.GUIDE_PLAYGROUND_DIR), 'Choose fixture or approved private map, not both.');
  requireValid(env.GUIDE_DEMO_LIVE !== '1', 'Playground and paid demo modes are separate.');
  if (useFixture) return createPlayground({ ...fixture, model: scripted, token, mode: 'scripted fixture', maxCalls: 100 });
  requireValid(env.GUIDE_PLAYGROUND_SCENARIOS, 'Set GUIDE_PLAYGROUND_SCENARIOS to a local reviewed synthetic scenario JSON file.');
  requireValid(env.GUIDE_PLAYGROUND_LIVE === '1' && env.GUIDE_MODEL_KEY && env.GUIDE_MODEL_NAME, 'Explicit live opt-in, model name and test key required. Never put keys in browser variables.');
  const model = { provider: env.GUIDE_MODEL_PROVIDER ?? 'anthropic', name: env.GUIDE_MODEL_NAME, apiKey: env.GUIDE_MODEL_KEY,
    baseURL: env.GUIDE_MODEL_URL, replyFormat: env.GUIDE_MODEL_REPLY_FORMAT, timeoutMs: 30_000 };
  if (env.GUIDE_MODEL_EFFORT) model.anthropicEffort = env.GUIDE_MODEL_EFFORT;
  return createPlayground({ ...loadApprovedGuide(env.GUIDE_PLAYGROUND_DIR), scenarios: jsonFile(resolve(env.GUIDE_PLAYGROUND_SCENARIOS)),
    model, token, maxCalls: Number(env.GUIDE_PLAYGROUND_MAX_CALLS ?? 25) });
}
