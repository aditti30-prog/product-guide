// Local developer-only preview. No SaaS deployment, no separate answer engine.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createGuide } from '../../../packages/server/src/index.mjs';
import { findRoute, resolveRoute } from '../../../packages/server/src/routes.mjs';
import { parseModelJson } from '../../../packages/server/src/core.mjs';

const read = path => JSON.parse(readFileSync(path, 'utf8'));
const object = x => !!x && typeof x === 'object' && !Array.isArray(x);
const text = x => typeof x === 'string' && x.trim().length > 0 && x.length <= 500;
const list = x => Array.isArray(x) && x.every(text) && new Set(x).size === x.length;
const own = (x,k) => Object.hasOwn(x,k);
const json = (body,status=200) => new Response(JSON.stringify(body), { status, headers: { 'content-type':'application/json', 'cache-control':'no-store' } });

export function loadApprovedMap(directory) {
  const dir = resolve(directory);
  // Always use the established compiler gate; never accept stale cached runtime artifacts.
  const build = fileURLToPath(new URL('../../../skills/product-guide/scripts/build.mjs', import.meta.url));
  execFileSync(process.execPath, [build, dir], { stdio:'inherit', env: { ...process.env, GUIDE_MODEL_KEY: '' } });
  return { runtimeMap: read(join(dir,'runtime-map.json')), denylist: read(join(dir,'denylist.json')) };
}

export function validateScenarios(input, map) {
  if (!Array.isArray(input) || input.length < 1 || input.length > 100) throw Error('Provide 1–100 synthetic scenarios');
  const seen = new Set(), elements = new Map(map.elements.map(e => [e.id,e]));
  const result = [];
  for (const s of input) {
    const fail = message => { throw Error('Scenario ' + (seen.size+1) + ': ' + message); };
    if (!object(s) || !text(s.id) || s.id.length>200 || seen.has(s.id) || !text(s.label)) fail('unique id and label required');
    if (!(s.role === null || text(s.role)) || !(s.plan === null || text(s.plan)) || !list(s.entitlements)) fail('explicit role, plan and unique entitlement list required');
    if (!(s.route === null || text(s.route) && /^\/(?!\/)/.test(s.route) && !/[?#\\]/.test(s.route))) fail('route must be a mapped pathname or null');
    const route = s.route === null ? null : findRoute(map,s.route);
    if (s.route !== null && !route) fail('route not in approved map');
    const params = s.routeParams ?? {};
    if (!object(params) || Object.values(params).some(v => !(text(v) || list(v)))) fail('invalid routeParams');
    if (route && resolveRoute(route.path,params) !== s.route) fail('routeParams must resolve the selected pathname');
    const availability = s.elementAvailability ?? {};
    if (!object(availability) || Object.entries(availability).some(([id,value]) => typeof value !== 'boolean' || !route || elements.get(id)?.route !== route.path || elements.get(id)?.requiresStateCheck !== true)) fail('state decisions must be booleans for conditional elements on the selected page');
    const screen = s.screenContext ?? {};
    const fields = new Set((route?.screenContext ?? []).map(f=>f.name));
    if (!object(screen) || Object.entries(screen).some(([id,value]) => !fields.has(id) || !(typeof value === 'string' && value.length<=300 || typeof value === 'number' && Number.isFinite(value)))) fail('screen values must be declared synthetic text or numbers for the selected page');
    const anchors = s.anchorsPresent;
    if (anchors !== undefined && (!list(anchors) || anchors.some(id=>!route || elements.get(id)?.route !== route.path))) fail('anchors must be unique mapped element IDs on the selected page');
    // Copy the accepted fields only. Missing state stays unknown.
    result.push({ id:s.id, label:s.label, user:{ role:s.role, plan:s.plan, entitlements:s.entitlements, routeParams:params, elementAvailability:availability }, input:{ route:s.route, screenContext:screen, anchorsPresent:anchors } });
    seen.add(s.id);
  }
  return result;
}

export function createPlayground({ runtimeMap, denylist, scenarios, model, token, mode }) {
  const list = validateScenarios(scenarios,runtimeMap);
  const byId = new Map(list.map(s=>[s.id,s]));
  const facts = new Map([...runtimeMap.knowledge,...runtimeMap.elements,...runtimeMap.tasks,...runtimeMap.outsideRepo].map(f=>[f.id,f]));
  const guide = createGuide({ runtimeMap, denylist, model, debug:true, getUserContext:()=>null });
  // Local simulator intentionally varies the user. Never mount this wrapper in a customer app.
  const conversations = new Map();
  const getGuideContext = (request,_route,id,thread,session) => {
    if (request.headers.get('authorization')!=='Bearer '+token || !byId.has(id) || !text(session)) return {};
    return { scenario:id, conversation:JSON.stringify([thread,session,id]) };
  };
  const handler = async request => {
    if (request.method!=='POST') return json({error:'POST only'},405);
    if (request.headers.get('authorization')!=='Bearer '+token) return json({error:'not authorized'},401);
    let body;
    try { body=await request.json(); } catch { return json({error:'invalid JSON'},400); }
    const scenario = byId.get(body?.scenario);
    if (!scenario || !text(body?.question) || typeof body.conversation!=='string' || body.conversation.length>1600) return json({error:'select a scenario and enter a question'},400);
    // Only authorized requests enter history. Ignore client-supplied earlier messages; the
    // simulator holds the last three successful request turns for this exact conversation.
    const key=body.conversation;
    const previous=conversations.get(key);
    if (previous?.pending) return json({error:'one question at a time'},409);
    const history=previous?.history??[];
    const entry={history,pending:true};
    conversations.delete(key);conversations.set(key,entry);
    if(conversations.size>1000) {
      const evict=[...conversations].find(([k,v])=>k!==key&&!v.pending);
      if(!evict){conversations.delete(key);return json({error:'too many active conversations'},429);}
      conversations.delete(evict[0]);
    }
    try {
      const answer=await guide.answer({ ...scenario.input, question:body.question, history },scenario.user);
      entry.history=[...history,body.question].slice(-3);
      return json({ ...answer, playgroundHistoryCount:history.length });
    } finally { entry.pending=false; }
  };
  const projectDiagnostics = result => {
    const ids = Array.isArray(result.debug?.factIds) ? result.debug.factIds.filter(id=>facts.has(id)) : [];
    const supplied = new Set(ids);
    const reply = parseModelJson(result.debug?.raw);
    const sources = Array.isArray(reply?.sources) ? reply.sources : [];
    // No raw prompt, raw reply, denylist, selectors, arbitrary model strings or secret keys.
    const cited = [...new Set(sources.filter(id=>typeof id==='string' && supplied.has(id)))];
    const trace = (result.debug?.trace ?? []).map(t=> {
      const prefix = ['unsupported source','unknown screen source','invalid reply shape','phantom task','phantom element','phantom or inaccessible page','link dropped','anchor missing on page','blocked'].find(x=>t.startsWith(x));
      return prefix ?? (['unparseable model output','model said unknown','no sources','empty answer','invalid status','pricing question: sales offered','outside-repository topic without approved answer','inaccessible task step','inaccessible element','unavailable without an unavailable feature','model presented an unavailable feature as available; overridden'].includes(t)?t:'other validation decision');
    });
    return { status:result.status, handoff:result.handoff, modelError:result.debug?.modelError ?? null, historyCount:result.playgroundHistoryCount,
      retrieved:ids.map(id=>{ const f=facts.get(id);return {id,summary:f.label??f.title??f.what??f.questions?.[0]??id}; }),
      cited, otherCitationCount:sources.length-sources.filter(id=>typeof id==='string' && supplied.has(id)).length, trace,
      steps:(result.steps??[]).map(s=>({label:s.label,route:s.route})), link:result.link ? {label:result.link.label,path:result.link.path}:null };
  };
  return { guide:{handler}, getGuideContext, projectDiagnostics,
    config: { mode, mapRevision:runtimeMap.builtFrom, scenarios:list.map(s=>({id:s.id,label:s.label,role:s.user.role,plan:s.user.plan,entitlements:s.user.entitlements,route:s.input.route,conditionalState:s.user.elementAvailability,screenFields:Object.keys(s.input.screenContext),anchorCount:s.input.anchorsPresent?.length??null})) } };
}
