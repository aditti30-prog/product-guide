import React, { useEffect, useState, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { CopilotKit, CopilotPopup, useAgent } from '@copilotkit/react-core/v2';
import '@copilotkit/react-core/v2/styles.css';
import './style.css';
import { watchGuidance, guidanceNotice } from './guidance.mjs';
import { records, recordForPath } from './records.mjs';
import { Playground } from './playground.jsx';

const CONTEXT='product-guide.context-change';
const subscribeContext=callback=>{window.addEventListener(CONTEXT,callback);return()=>window.removeEventListener(CONTEXT,callback);};
function navigate(path){
  // Synthetic SPA only: real hosts must provide their own authorized router.
  if(path!=='/invoices'&&!recordForPath(path))return;
  window.history.pushState(null,'',path);window.dispatchEvent(new PopStateEvent('popstate'));
}
const authorize=async(step,signal)=>{
  const r=await fetch('/api/guidance/authorize',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({id:step.id,path:step.path}),signal,cache:'no-store'});
  if(r.status===403)return null;
  if(!r.ok)throw Error('authorization unavailable');
  return r.json();
};
function Guidance({path}) {
  const {agent}=useAgent({agentId:'default'});
  const [guidance,setGuidance]=useState(null),[index,setIndex]=useState(0),[notice,setNotice]=useState(''),[active,setActive]=useState(false),[observed,setObserved]=useState(false);
  const dispose=useRef(null),runPath=useRef(null),epoch=useRef(0);
  const stop=()=>{dispose.current?.();dispose.current=null;};
  const reset=()=>{stop();setGuidance(null);setIndex(0);setNotice('');setActive(false);setObserved(false);};
  useEffect(()=>{
    if(!agent)return;
    const sub=agent.subscribe({
      onRunStartedEvent:()=>{reset();runPath.current={path:window.location.pathname,epoch:epoch.current};},
      onCustomEvent:({event})=>{
        if(event.name==='product-guide.guidance'&&runPath.current?.path===window.location.pathname&&runPath.current.epoch===epoch.current){setGuidance(event.value);setIndex(0);}
      },
      onRunFailed:reset
    });
    const invalidate=()=>{epoch.current++;runPath.current=null;};
    window.addEventListener('popstate',invalidate);
    const unsub=subscribeContext(()=>{invalidate();setObserved(false);});
    return()=>{sub.unsubscribe();window.removeEventListener('popstate',invalidate);unsub();stop();};
  },[agent]);
  const step=guidance?.highlights?.[index];
  const previous=guidance?.highlights?.[index-1];
  const next=guidance?.highlights?.[index+1];
  useEffect(()=>{
    if(agent)agent.setState({...agent.state,productGuideRoute:path});
    stop();setActive(false);if(path!==next?.path)setObserved(false);setNotice('');
    // A task can survive the intended transition only. Unrelated routes and another
    // record invalidate the entire sequence. No sessionStorage or reload persistence.
    if(guidance&&path!==step?.path&&path!==previous?.path&&path!==next?.path&&path!==guidance.navigation?.path)reset();
  },[path,agent]);
  useEffect(()=>()=>stop(),[]);
  function highlight(){
    if(!step||path!==step.path)return;
    stop();setObserved(false);setActive(true);
    dispose.current=watchGuidance({step,authorize,subscribeContext,onState:s=>{
      setNotice(guidanceNotice(s));setObserved(s==='visible');
      if(['denied','error','route'].includes(s))setActive(false);
    },obstacles:()=>[...document.querySelectorAll('.guide-actions')].map(el=>el.getBoundingClientRect())});
  }
  function advance(){
    if(!observed)return;
    stop();setActive(false);setObserved(false);setNotice('');
    if(index+1>=guidance.highlights.length){setGuidance(null);setNotice('Guidance completed by you.');return;}
    setIndex(i=>i+1);
  }
  if(!guidance)return notice?<p role="status">{notice}</p>:null;
  const multi=guidance.highlights?.length>1;
  const link=guidance.navigation;
  return <aside className="guide-actions" aria-label="Product Guide suggestions">
    <strong>Product Guide suggestions</strong>
    {step&&<>
      {multi&&<p>Step {index+1} of {guidance.highlights.length}: {step.label}</p>}
      {path===step.path?<button type="button" onClick={highlight}>Show me where: {step.label}</button>:<a href={step.path} onClick={e=>{e.preventDefault();navigate(step.path)}}>Open step screen</a>}
      {multi&&<button type="button" disabled={!observed} onClick={advance}>{index+1===guidance.highlights.length?'Finish guidance':'I completed this step — Next'}</button>}
    </>}
    {link&&<a href={link.path} onClick={e=>{e.preventDefault();navigate(link.path)}}>Open {link.label}</a>}
    {active&&<button type="button" onClick={()=>{stop();setActive(false);setObserved(false);setNotice('Highlight stopped.')}}>Stop highlighting</button>}
    <button type="button" onClick={reset}>Dismiss guidance</button>
    <p role="status">{notice}</p>
  </aside>;
}
function App(){
  const [path,setPath]=useState(window.location.pathname),[details,setDetails]=useState(false);
  useEffect(()=>{const update=()=>{setPath(window.location.pathname);setDetails(false);};window.addEventListener('popstate',update);return()=>window.removeEventListener('popstate',update);},[]);
  const record=recordForPath(path),editing=!!record;
  const selectDetails=()=>{setDetails(v=>!v);window.dispatchEvent(new Event(CONTEXT));};
  return <CopilotKit runtimeUrl="/api/copilotkit" agent="default" useSingleEndpoint={false}>
    <main>
      <p className="eyebrow">PRODUCT GUIDE / SYNTHETIC DEMO</p>
      <header><div><h1>{editing?'Edit invoice':'Invoices'}</h1><p>Basic plan · Member role · Sample data only</p></div>{!editing&&<button data-testid="new-invoice" type="button">New invoice</button>}</header>
      {editing?<section aria-label="Invoice details"><p>{record.invoice}: {record.status}</p>{record.status!=='Paid'&&<button data-testid="cancel-invoice" type="button">Cancel invoice</button>} <button type="button" aria-expanded={details} onClick={selectDetails}>Details</button>{details&&<p id="invoice-reference">Invoice reference: {record.invoice}</p>}</section>:<section aria-label="Sample invoices"><table><thead><tr><th>Invoice</th><th>Customer</th><th>Status</th></tr></thead><tbody>{Object.entries(records).map(([id,row])=><tr key={id}><td><a data-guide-id={id==='42'?'view-invoice':undefined} href={'/invoices/'+id+'/edit'} onClick={e=>{e.preventDefault();navigate('/invoices/'+id+'/edit')}}>{row.invoice}</a></td><td>{row.customer}</td><td>{row.status}</td></tr>)}</tbody></table></section>}
      <p className="note">The assistant is read-only. Guidance highlights a visible option or offers a reviewed link; you choose what to do.</p>
      <Guidance path={path}/>
    </main>
    <CopilotPopup agentId="default" defaultOpen={true} labels={{chatInputPlaceholder:'Ask Product Guide...'}}/>
  </CopilotKit>;
}
if(window.location.pathname==='/')window.history.replaceState(null,'','/invoices');
createRoot(document.getElementById('root')).render(window.location.pathname==='/playground'?<Playground/>:<App/>);
