// Experimental transport boundary. No model text is emitted until the existing guide has validated it.
import { randomUUID } from 'node:crypto';

const json = (error, status) => new Response(JSON.stringify({ error }), { status, headers: { 'content-type': 'application/json' } });
const validId = (s) => typeof s === 'string' && s.length > 0 && s.length <= 200;
const statuses = new Set(['answered', 'unavailable', 'unknown', 'out_of_scope']);

/** Mount as a separate POST route for CopilotKit's HttpAgent. The guide authenticates the request.
 * getGuideContext is optional, server-owned, and must resolve authorized context from the request.
 * Browser identity, tools, context and forwardedProps are ignored. Only a bounded pathname hint
 * from browser state may reach getGuideContext, which must resolve authorization server-side.
 * Production hosts must authorize thread ownership before reading or running an agent thread.
 * Optional projectGuidance must be a host-owned allowlist projector. No tool execution or raw output.
 */
export function createAgUiHandler({ guide, getGuideContext = async () => ({}), authorizeThread, projectGuidance = () => null, projectDiagnostics }) {
  if (typeof guide?.handler !== 'function') throw new TypeError('guide.handler required');
  return async (request) => {
    if (request.method !== 'POST') return json('POST only', 405);
    let input;
    try { input = await request.json(); } catch { return json('invalid JSON', 400); }
    if (!validId(input?.threadId) || !validId(input?.runId) || !Array.isArray(input.messages)) return json('invalid run', 400);
    if (authorizeThread) {
      try { if (!(await authorizeThread(request, input.threadId))) return json('thread not authorized', 403); }
      catch { return json('thread not authorized', 403); }
    }
    const last = input.messages.at(-1);
    if (last?.role !== 'user' || typeof last.content !== 'string' || !last.content.trim()) return json('user question required', 400);
    const question = last.content.trim().slice(0, 500);
    const history = input.messages.slice(0, -1).filter(m => m?.role === 'user' && typeof m.content === 'string')
      .slice(-3).map(m => m.content.slice(0, 500));
    let result;
    try {
      const hint = typeof input.state?.productGuideRoute === 'string' && input.state.productGuideRoute.length <= 500 ? input.state.productGuideRoute : null;
      const scenarioHint = validId(input.state?.productGuideScenario) ? input.state.productGuideScenario : null;
      const sessionHint = validId(input.state?.productGuideSession) ? input.state.productGuideSession : null;
      const ctx = await getGuideContext(request, hint, scenarioHint, input.threadId, sessionHint);
      // Preserve the actual authenticated request headers, not identity in the AG-UI body.
      const headers = new Headers(request.headers);
      headers.delete('content-length');
      headers.set('content-type', 'application/json');
      const guideRequest = new Request(request.url, { method: 'POST', headers, signal: request.signal,
        body: JSON.stringify({ question, history, route: ctx?.route, scenario: ctx?.scenario, conversation: ctx?.conversation }) });
      const response = await guide.handler(guideRequest);
      if (!response.ok) return json('guide request rejected', response.status);
      result = await response.json();
    } catch {
      return json('guide unavailable', 502);
    }
    if (!statuses.has(result?.status) || typeof result.text !== 'string' || !result.text.trim()) return json('invalid guide response', 502);
    let guidance = null;
    // Only validated successful responses can produce optional UI metadata. A projection error fails closed.
    if (result.status === 'answered') {
      try { guidance = await projectGuidance({ steps: result.steps, link: result.link, text: result.text }); } catch {}
    }
    let diagnostics = null;
    // Explicit opt-in for the local developer playground only. Production adapter never emits debug.
    if (projectDiagnostics) { try { diagnostics = await projectDiagnostics(result); } catch {} }
    const { threadId, runId } = input;
    const messageId = randomUUID();
    const events = [
      { type: 'RUN_STARTED', threadId, runId, protocolVersion: '1.0' },
      { type: 'TEXT_MESSAGE_START', messageId, role: 'assistant' },
      { type: 'TEXT_MESSAGE_CONTENT', messageId, delta: result.text },
      { type: 'TEXT_MESSAGE_END', messageId },
      ...(guidance ? [{ type: 'CUSTOM', name: 'product-guide.guidance', value: guidance }] : []),
      ...(diagnostics ? [{ type: 'CUSTOM', name: 'product-guide.diagnostics', value: diagnostics }] : []),
      { type: 'RUN_FINISHED', threadId, runId },
    ];
    return new Response(events.map(e => 'data: ' + JSON.stringify(e) + '\n\n').join(''), {
      headers: { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store' },
    });
  };
}
