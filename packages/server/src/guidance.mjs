// Host-side guidance policy; no model call and no browser-provided permissions.
import { elementAccess, hasAccess } from './core.mjs';
import { findRoute, resolveRoute } from './routes.mjs';

export function safePath(path) {
  if (typeof path !== 'string' || path.length>500 || !/^\/(?!\/)/.test(path) || /[\\?#\u0000-\u0020]/.test(path)) return false;
  try { return !path.split('/').some(s=>{const v=decodeURIComponent(s);return v==='.'||v==='..'||/[\\/\u0000-\u001f]/.test(v);}); }
  catch { return false; }
}
export function approvedAnchor(anchor) {
  if (!anchor || anchor.proposed || typeof anchor!=='object') return null;
  const valid = v=>typeof v==='string'&&v.trim().length>0&&v.length<=200&&!/[\u0000-\u001f]/.test(v);
  if (['testid','id','guide-id'].includes(anchor.type)&&valid(anchor.value)) return {type:anchor.type,value:anchor.value};
  if (anchor.type==='role'&&valid(anchor.role)&&valid(anchor.name)) return {type:'role',role:anchor.role,name:anchor.name};
  return null;
}
// Project only validated steps, never model-supplied selectors or guessed route parameters.
// A partial task is misleading: if any step cannot be projected, do not offer the sequence.
export function createGuidancePolicy({runtimeMap, allowPath}) {
  if(typeof allowPath!=='function')throw TypeError('Host-owned allowPath required');
  const elements = new Map(runtimeMap.elements.map(e=>[e.id,e]));
  const pathAllowed = path=>safePath(path)&&allowPath(path)===true;
  function project({steps,link}) {
    const requested=Array.isArray(steps)?steps:[];
    const highlights=requested.map(s=>{
      const e=elements.get(s?.elementId);
      if(!e||e.route!==s.route||!pathAllowed(s.path)||findRoute(runtimeMap,s.path)?.path!==e.route||!approvedAnchor(e.anchor))return null;
      return {id:e.id,label:e.label,path:s.path};
    });
    const navigation=pathAllowed(link?.path)&&findRoute(runtimeMap,link.path)
      ? {path:link.path,label:findRoute(runtimeMap,link.path).label}:null;
    const complete=highlights.every(Boolean)?highlights:[];
    return complete.length||navigation?{highlights:complete,navigation}:null;
  }
  // Call from an authenticated host endpoint. Context must be resolved from the real
  // session/record, not accepted from the browser; a route hint is not a grant.
  function authorize({id,path,user,context}) {
    const e=elements.get(id);
    const route=pathAllowed(path)?findRoute(runtimeMap,path):null;
    if(!e||!route||context?.route!==path||e.route!==route.path||!user||!hasAccess(route,user).ok)return null;
    const params=context.routeParams??user.routeParams??{};
    if(resolveRoute(route.path,params)!==path)return null;
    const scoped={...user,routeParams:params,elementAvailability:context.elementAvailability??{}};
    if(!elementAccess(e,scoped,runtimeMap).ok)return null;
    const anchor=approvedAnchor(e.anchor);
    return anchor?{id:e.id,label:e.label,path,anchor}:null;
  }
  return {project,authorize};
}
