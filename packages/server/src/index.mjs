// Product Guide server. Mount guide.handler (and optionally guide.handoffHandler) in your backend.
// Works with any framework that speaks the Fetch API (Next.js route handlers, Remix, Hono, Bun, Deno);
// for Express, see the README adapter.
import { hasAccess, findRoute, cleanScreenContext, selectFacts, buildPrompt, validateReply, SYSTEM_PROMPT } from './core.mjs';
import { makeModelCaller } from './model.mjs';

export { SYSTEM_PROMPT, DEFAULT_TEXTS, screen, scanText } from './core.mjs';

const MAX_QUESTION = 500;

/**
 * @param {import('./index').GuideOptions} options
 */
export function createGuide(options) {
  const { runtimeMap, denylist, getUserContext, texts = {}, onEvent = () => {}, handoff = {}, debug = false } = options;
  if (!runtimeMap?.routes || !denylist) throw new Error('runtimeMap and denylist are required (from build.mjs)');
  if (typeof getUserContext !== 'function') throw new Error('getUserContext(request) is required');
  const callModel = makeModelCaller(options.model);
  const emit = (e) => { try { onEvent(e); } catch {} };

  /** Answer one question for a known user. Exposed for tests and evals. */
  async function answer(input, user) {
    const question = String(input?.question ?? '').trim().slice(0, MAX_QUESTION);
    const matchedRoute = findRoute(runtimeMap, String(input?.route ?? ''));
    const route = matchedRoute && hasAccess(matchedRoute, user).ok ? matchedRoute : null;
    const screenCtx = cleanScreenContext(route, input?.screenContext);
    const history = Array.isArray(input?.history) ? input.history.map(String).slice(-3) : [];
    const anchorsPresent = Array.isArray(input?.anchorsPresent) ? input.anchorsPresent.map(String) : null;
    const started = Date.now();
    emit({ type: 'question', route: route?.path ?? null, role: user.role, plan: user.plan });

    const facts = selectFacts(runtimeMap, { question, route, user, history });
    let raw;
    try {
      raw = await callModel({ system: SYSTEM_PROMPT, user: buildPrompt({ question, history, facts, screen: screenCtx, route }) });
    } catch (err) {
      emit({ type: 'model_error', message: String(err?.message ?? err) });
      raw = null;
    }
    const { response, trace } = validateReply(raw, { question, facts, map: runtimeMap, user, route, anchorsPresent, screen: screenCtx, deny: denylist, texts });
    emit({ type: response.blocked ? 'blocked' : 'answered', status: response.status, handoff: response.handoff?.reason ?? null, trace, ms: Date.now() - started });
    const { blocked, ...clean } = response;
    return debug ? { ...clean, debug: { trace, raw, factIds: Object.values(facts).flat().map((f) => f.id) } } : clean;
  }

  async function handler(request) {
    if (request.method !== 'POST') return json({ error: 'POST only' }, 405);
    let body;
    try {
      body = await request.json();
    } catch {
      return json({ error: 'invalid JSON' }, 400);
    }
    if (typeof body?.question !== 'string' || !body.question.trim()) return json({ error: 'question is required' }, 400);
    const user = await getUserContext(request);
    if (!user) return json({ error: 'not signed in' }, 401);
    return json(await answer(body, normaliseUser(user)));
  }

  async function handoffHandler(request) {
    if (request.method !== 'POST') return json({ error: 'POST only' }, 405);
    const user = await getUserContext(request);
    if (!user) return json({ error: 'not signed in' }, 401);
    let body;
    try {
      body = await request.json();
    } catch {
      return json({ error: 'invalid JSON' }, 400);
    }
    const reason = ['unavailable_plan', 'unavailable_role', 'advice', 'pricing', 'external', 'unknown', 'user_request'].includes(body?.reason) ? body.reason : 'user_request';
    const payload = {
      reason,
      routeTo: body?.routeTo ?? null,
      question: String(body?.question ?? '').slice(0, MAX_QUESTION),
      route: String(body?.route ?? '').slice(0, 200),
      role: user.role ?? null,
      plan: user.plan ?? null,
      userId: user.id ?? null,
      at: new Date().toISOString(),
    };
    emit({ type: 'handoff', reason });
    if (!handoff.webhookUrl) return json({ ok: false, error: 'no hand-off destination configured' }, 501);
    const res = await fetch(handoff.webhookUrl, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) });
    return json({ ok: res.ok }, res.ok ? 200 : 502);
  }

  return { answer: (input, user) => answer(input, normaliseUser(user)), handler, handoffHandler };
}

const normaliseUser = (u) => ({ id: u.id, role: u.role ?? null, plan: u.plan ?? null, entitlements: Array.isArray(u.entitlements) ? u.entitlements : [], routeParams: u.routeParams ?? {} });
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
