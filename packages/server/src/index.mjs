// Product Guide server. Mount guide.handler (and optionally guide.handoffHandler) in your backend.
// Works with any framework that speaks the Fetch API (Next.js route handlers, Remix, Hono, Bun, Deno);
// for Express, see docs/integration.md.
import { hasAccess, findRoute, cleanScreenContext, selectFacts, buildPrompt, validateReply, SYSTEM_PROMPT } from './core.mjs';
import { makeModelCaller } from './model.mjs';

export { SYSTEM_PROMPT, DEFAULT_TEXTS, screen, scanText } from './core.mjs';

const MAX_QUESTION = 500;

/**
 * @param {import('./index').GuideOptions} options
 */
export function createGuide(options) {
  const { runtimeMap, denylist, getUserContext, getPageContext, texts = {}, onEvent = () => {}, handoff = {}, debug = false } = options;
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
    const history = Array.isArray(input?.history) ? input.history.filter(s => typeof s === 'string').slice(-3).map(s => s.slice(0, MAX_QUESTION)) : [];
    const anchorsPresent = Array.isArray(input?.anchorsPresent) ? input.anchorsPresent.map(String) : null;
    const started = Date.now();
    emit({ type: 'question', route: route?.path ?? null, role: user.role, plan: user.plan });

    const facts = selectFacts(runtimeMap, { question, route, user, history });
    let raw, modelError = null;
    try {
      raw = await callModel({ system: SYSTEM_PROMPT, user: buildPrompt({ question, history, facts, screen: screenCtx, route }) });
    } catch (err) {
      const httpStatus = /^model call failed: HTTP (\d{3})$/.exec(String(err?.message ?? ''))?.[1];
      const responseFailure = /^model response failed: (REFUSAL|TRUNCATED|INCOMPLETE|UNEXPECTED_TOOL|MISSING_TOOL|INVALID_REPLY|EMPTY_REPLY)$/.exec(String(err?.message ?? ''))?.[1];
      modelError = httpStatus ? `HTTP_${httpStatus}` : responseFailure ?? (err?.name === 'TimeoutError' ? 'TIMEOUT' : 'GENERATION_OR_NETWORK');
      emit({ type: 'model_error', category: modelError });
      raw = null;
    }
    const { response, trace } = validateReply(raw, { question, facts, map: runtimeMap, user, route, anchorsPresent, screen: screenCtx, deny: denylist, texts });
    // Operational events contain fixed reason categories, never model-supplied IDs or raw text.
    const safeTrace = trace.map(t => ['unknown screen source','unsupported source','invalid reply shape','phantom task','phantom element','phantom or inaccessible page','link dropped','anchor missing on page','blocked'].find(prefix => t.startsWith(prefix)) ?? t);
    emit({ type: response.blocked ? 'blocked' : 'answered', status: response.status, handoff: response.handoff?.reason ?? null, trace: safeTrace, ms: Date.now() - started });
    const { blocked, ...clean } = response;
    return debug ? { ...clean, debug: { trace, raw, modelError, factIds: Object.values(facts).flat().map((f) => f.id) } } : clean;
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
    const verifiedUser = normaliseUser(user);
    // Route is a hint, never a permission grant. The host resolves record ownership and
    // actual screen values from its authenticated application state, not the request body.
    let context = {};
    if (getPageContext) {
      try { context = await getPageContext({ request, user: verifiedUser, route: String(body.route ?? '').slice(0, 500) }) ?? {}; }
      catch { context = { route: null, elementAvailability: {}, anchorsPresent: [] }; emit({ type: 'context_error' }); }
    }
    return json(await answer({
      question: body.question, history: body.history, route: getPageContext ? context.route ?? null : body.route,
      anchorsPresent: context.anchorsPresent ?? body.anchorsPresent,
      screenContext: context.screenContext,
    }, normaliseUser({ ...verifiedUser, routeParams: context.routeParams ?? verifiedUser.routeParams, elementAvailability: getPageContext ? context.elementAvailability ?? {} : verifiedUser.elementAvailability })));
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
    const reason = ['unavailable_plan', 'unavailable_role', 'unavailable_state', 'advice', 'pricing', 'external', 'unknown', 'user_request'].includes(body?.reason) ? body.reason : 'user_request';
    const matched = findRoute(runtimeMap, String(body?.route ?? '').slice(0, 500));
    const route = matched && hasAccess(matched, user).ok ? matched.path : null;
    const requested = ['sales', 'admin', 'support'].includes(body?.routeTo) ? body.routeTo : null;
    const routeTo = ['unavailable_plan', 'advice', 'pricing'].includes(reason) ? 'sales'
      : reason === 'unavailable_role' ? (requested === 'sales' ? 'sales' : 'admin')
      : reason === 'unavailable_state' || reason === 'unknown' ? 'support' : requested ?? 'support';
    // No raw customer question leaves the app by default. Host masking is explicit,
    // because generic regexes cannot reliably recognize customer names/record details.
    let question = '';
    if (typeof handoff.maskQuestion === 'function') {
      try { question = String(await handoff.maskQuestion(String(body?.question ?? '').slice(0, MAX_QUESTION), { user, route }) ?? '').slice(0, MAX_QUESTION); }
      catch { emit({ type: 'handoff_mask_error' }); }
    }
    const payload = {
      reason,
      routeTo,
      question,
      route,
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

const normaliseUser = (u) => ({ id: u.id, role: u.role ?? null, plan: u.plan ?? null, entitlements: Array.isArray(u.entitlements) ? u.entitlements : [], routeParams: u.routeParams ?? {}, elementAvailability: u.elementAvailability && typeof u.elementAvailability === 'object' ? u.elementAvailability : {} });
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
