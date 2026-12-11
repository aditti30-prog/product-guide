// Generic, read-only browser guidance. Anchor metadata must come from the
// authenticated host authorization endpoint, never from a model or the DOM.
const attributes={testid:'data-testid',id:'id','guide-id':'data-guide-id'};
const normalize=s=>String(s??'').trim().replace(/\s+/g,' ');
function roleOf(el) {
  const explicit=el.getAttribute('role');
  if(explicit)return explicit.split(/\s+/)[0];
  const tag=el.tagName.toLowerCase();
  if(tag==='button'||tag==='input'&&['button','submit','reset'].includes(el.type))return 'button';
  if(tag==='a'&&el.hasAttribute('href'))return 'link';
  if(tag==='select')return el.multiple||el.size>1?'listbox':'combobox';
  if(tag==='textarea')return 'textbox';
  if(tag==='input')return ['checkbox','radio','range','number'].includes(el.type)?({range:'slider',number:'spinbutton'}[el.type]??el.type):['text','email','tel','url','search','password'].includes(el.type)?'textbox':null;
  return null;
}
// Deliberately limited accessible-name subset; use stable IDs for complex names.
function nameOf(el) {
  const refs=el.getAttribute('aria-labelledby');
  if(refs) {
    const nodes=refs.trim().split(/\s+/).map(id=>el.ownerDocument.getElementById(id));
    if(nodes.some(x=>!x))return '';
    return normalize(nodes.map(x=>x.textContent).join(' '));
  }
  return normalize(el.getAttribute('aria-label')??(el.labels?.length?[...el.labels].map(x=>x.textContent).join(' '):el.tagName==='INPUT'?(['button','submit','reset'].includes(el.type)?el.value:''):el.textContent));
}
export function inspectTarget(anchor,root=document) {
  if(!anchor||anchor.proposed)return {state:'unconfigured',target:null};
  const attr=Object.hasOwn(attributes,anchor.type)?attributes[anchor.type]:null;
  let matches;
  // Constant selectors plus exact attribute comparisons: no arbitrary CSS execution.
  if(attr&&typeof anchor.value==='string'&&anchor.value)matches=[...root.querySelectorAll('['+attr+']')].filter(el=>el.getAttribute(attr)===anchor.value);
  else if(anchor.type==='role'&&anchor.role&&anchor.name)matches=[...root.querySelectorAll('[role],button,a[href],input,textarea,select')].filter(el=>roleOf(el)===anchor.role&&nameOf(el)===normalize(anchor.name));
  else return {state:'unconfigured',target:null};
  if(!matches.length)return {state:'missing',target:null};
  if(matches.length!==1)return {state:'ambiguous',target:null};
  const el=matches[0],doc=el.ownerDocument,win=doc.defaultView;
  const result=state=>({state,target:el});
  if(!el.isConnected)return result('missing');
  if(el.matches(':disabled,[aria-disabled="true"]')||el.closest('[inert],[aria-disabled="true"]'))return result('disabled');
  const style=win.getComputedStyle(el);
  if(el.closest('[hidden],[aria-hidden="true"]')||!el.getClientRects().length||style.visibility!=='visible'||style.display==='none')return result('hidden');
  for(let p=el;p;p=p.parentElement)if(Number(win.getComputedStyle(p).opacity)===0)return result('hidden');
  const rect=el.getBoundingClientRect();
  let left=Math.max(0,rect.left),top=Math.max(0,rect.top),right=Math.min(win.innerWidth,rect.right),bottom=Math.min(win.innerHeight,rect.bottom);
  // Intersect clipping ancestors; a rendered element can still be outside a scroll pane.
  for(let p=el.parentElement;p&&p!==doc.body;p=p.parentElement) {
    const s=win.getComputedStyle(p),r=p.getBoundingClientRect();
    if(/hidden|clip|scroll|auto/.test(s.overflowX)){left=Math.max(left,r.left+p.clientLeft);right=Math.min(right,r.left+p.clientLeft+p.clientWidth);}
    if(/hidden|clip|scroll|auto/.test(s.overflowY)){top=Math.max(top,r.top+p.clientTop);bottom=Math.min(bottom,r.top+p.clientTop+p.clientHeight);}
  }
  if(rect.width<=0||rect.height<=0)return result('hidden');
  if(right<=left||bottom<=top)return result('offscreen');
  // Center of the visible intersection must hit the intended element. Fail closed
  // for an obscured center; never scroll, click or focus the target.
  if(style.pointerEvents==='none'||!el.contains(doc.elementFromPoint((left+right)/2,(top+bottom)/2)))return result('obstructed');
  return {state:'visible',target:el,rect:{left,top,width:right-left,height:bottom-top,right,bottom}};
}
const overlap=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
export function bubblePosition(rect,width,height,viewport,obstacles=[]) {
  const pad=8,gap=12,{width:vw,height:vh}=viewport;
  if(width>vw-pad*2||height>vh-pad*2)return null;
  const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
  const cx=rect.left+(rect.width-width)/2,cy=rect.top+(rect.height-height)/2;
  const candidates=[[cx,rect.bottom+gap],[cx,rect.top-height-gap],[rect.right+gap,cy],[rect.left-width-gap,cy]];
  for(const [x,y] of candidates) {
    const left=clamp(x,pad,vw-width-pad),top=clamp(y,pad,vh-height-pad),b={left,top,right:left+width,bottom:top+height};
    if(!overlap(b,rect)&&!obstacles.some(r=>overlap(b,r)))return {left,top};
  }
  return null;
}
const statusText={
  missing:'Target has not appeared yet.',ambiguous:'More than one matching target was found.',
  disabled:'The target is disabled.',hidden:'The target is hidden.',offscreen:'The target is outside the visible area. Scroll manually to find it.',
  obstructed:'The target is covered or cannot receive pointer input.',unconfigured:'No approved anchor is installed.',
  checking:'Checking whether guidance is still available…',denied:'Guidance is no longer authorized for this screen.',
  error:'Could not verify guidance. Try again.',route:'Open the approved screen to continue.',
};
const targetStates=new Set(['missing','ambiguous','disabled','hidden','offscreen','obstructed','unconfigured']);
export function guidanceNotice(state) {
  if(state==='visible')return 'Highlighted on this page. No action was taken.';
  if(!statusText[state])return '';
  return targetStates.has(state)?'That option is not visible or available on this screen. '+statusText[state]:statusText[state];
}
// Single active watcher, bounded wait and periodic authorization. Host context
// changes invalidate immediately via the supplied subscription; DOM changes
// re-check identity/visibility. A replacement must pass a fresh authorization.
// leaseMs: periodic background re-authorization while a highlight is shown.
// Context changes invalidate immediately via subscribeContext, so the lease is a backstop.
export function watchGuidance({step,authorize,onState,subscribeContext,root=document,obstacles=()=>[],leaseMs=20000,waitMs=30000}) {
  const REQUEST_MS=5000;
  const doc=root.ownerDocument??root,win=doc.defaultView;
  let stopped=false,frame=null,timer=null,deadline=null,request=null,anchor=null,permittedUntil=0,confirmedTarget=null,overlay=null,bubble=null,lastState=null,revision=0,observedTarget=null;
  const events=['scroll','resize','popstate','transitionend','animationend'];
  function state(s){if(lastState!==s){lastState=s;onState(s);}}
  function pendingDeadline(){if(deadline===null)deadline=win.setTimeout(()=>{deadline=null;if(lastState!=='visible')fail(lastState==='checking'?'error':lastState??'missing');},waitMs);}
  function remove(){overlay?.remove();bubble?.remove();overlay=null;bubble=null;}
  function stop(){if(stopped)return;stopped=true;revision++;request?.abort();request=null;observer.disconnect();resize.disconnect();unsubscribe?.();for(const e of events)win.removeEventListener(e,schedule,true);if(frame!==null)win.cancelAnimationFrame(frame);win.clearTimeout(timer);win.clearTimeout(deadline);remove();}
  function fail(s){stop();state(s);}
  function schedule(){if(!stopped&&frame===null)frame=win.requestAnimationFrame(check);}
  function paint(result){
    if(!overlay?.isConnected){overlay=doc.createElement('div');overlay.className='pg-highlight';overlay.setAttribute('aria-hidden','true');doc.body.append(overlay);}
    if(!bubble?.isConnected){bubble=doc.createElement('div');bubble.className='pg-guidance-bubble';bubble.textContent=step.label;bubble.setAttribute('aria-hidden','true');doc.body.append(bubble);}
    for(const key of ['left','top','width','height']){const value=result.rect[key]+'px';if(overlay.style[key]!==value)overlay.style[key]=value;}
    const b=bubble.getBoundingClientRect(),pos=bubblePosition(result.rect,b.width,b.height,{width:win.innerWidth,height:win.innerHeight},obstacles());
    const visibility=pos?'visible':'hidden';if(bubble.style.visibility!==visibility)bubble.style.visibility=visibility;
    if(pos)for(const key of ['left','top']){const v=pos[key]+'px';if(bubble.style[key]!==v)bubble.style[key]=v;}
    win.clearTimeout(deadline);deadline=null;state('visible');
  }
  // renewal=true re-authorizes a highlight that is already shown, without removing it
  // or changing the announced status; a denial or a changed target still revokes it.
  async function verify(expectedTarget=null,renewal=false){
    if(stopped||request)return;
    if(!renewal){remove();state('checking');pendingDeadline();}
    const version=++revision,controller=new AbortController();request=controller;
    const timeout=win.setTimeout(()=>{if(!stopped&&version===revision){controller.abort();fail('error');}},REQUEST_MS);
    try{
      const grant=await authorize(step,controller.signal);
      if(stopped||version!==revision)return;
      if(win.location.pathname!==step.path){fail('route');return;}
      if(!grant||grant.id!==step.id||grant.path!==step.path||!grant.anchor){fail('denied');return;}
      // The grant outlives the renewal timer by one request timeout, so a renewal
      // in flight never lets the grant lapse and force a visible re-check.
      anchor=grant.anchor;permittedUntil=Date.now()+leaseMs+REQUEST_MS;
      const current=inspectTarget(anchor,root);
      if(renewal){
        if(current.state!=='visible'||current.target!==expectedTarget){confirmedTarget=null;permittedUntil=0;}
      }else{
        confirmedTarget=current.state==='visible'?current.target:null;
        // If target changed during verification, re-check rather than inheriting a stale grant.
        if(expectedTarget&&current.state==='visible'&&current.target!==expectedTarget){confirmedTarget=null;permittedUntil=0;}
      }
      win.clearTimeout(timer);timer=win.setTimeout(renew,leaseMs);
    }catch{if(!stopped&&version===revision){fail('error');return;}}
    finally{win.clearTimeout(timeout);if(version===revision)request=null;}
    schedule();
  }
  function renew(){
    if(stopped)return;
    if(confirmedTarget&&lastState==='visible')verify(confirmedTarget,true);
    else{permittedUntil=0;schedule();}
  }
  function invalidate(){
    if(stopped)return;
    revision++;request?.abort();request=null;permittedUntil=0;confirmedTarget=null;remove();schedule();
  }
  function check(){
    frame=null;if(stopped)return;
    if(win.location.pathname!==step.path){fail('route');return;}
    if(!anchor||Date.now()>=permittedUntil){verify();return;}
    const result=inspectTarget(anchor,root);
    if(result.target!==observedTarget){if(observedTarget)resize.unobserve(observedTarget);observedTarget=result.target;if(observedTarget)resize.observe(observedTarget);}
    if(result.state!=='visible'){remove();confirmedTarget=null;state(result.state);pendingDeadline();return;}
    if(result.target!==confirmedTarget){verify(result.target);return;}
    paint(result);
  }
  const observer=new win.MutationObserver(records=>{
    if(records.some(r=>r.target!==overlay&&r.target!==bubble&&!(r.type==='childList'&&[...r.addedNodes,...r.removedNodes].every(n=>n===overlay||n===bubble||n.nodeType===1&&n.classList.contains('pg-highlight')||n.nodeType===1&&n.classList.contains('pg-guidance-bubble')))))schedule();
  });
  const resize=new win.ResizeObserver(schedule);
  const unsubscribe=subscribeContext?.(invalidate);
  observer.observe(doc.documentElement,{subtree:true,childList:true,attributes:true,characterData:true});
  resize.observe(doc.documentElement);
  for(const e of events)win.addEventListener(e,schedule,true);
  // Bound pending discovery, but an actively displayed target may continue until dismissed.
  verify();
  return stop;
}
