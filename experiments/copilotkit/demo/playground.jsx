import React, { useEffect, useState } from 'react';
import { CopilotKit, CopilotPopup, useAgent } from '@copilotkit/react-core/v2';

function Diagnostics({ scenario, session }) {
  const {agent}=useAgent({agentId:'default'});
  const [result,setResult]=useState(null);
  const [ready,setReady]=useState(false);
  useEffect(()=>{
    if(!agent)return;
    agent.setState({...agent.state,productGuideScenario:scenario.id,productGuideSession:session});
    setReady(true);
    const sub=agent.subscribe({
      onRunStartedEvent:()=>setResult(null),
      onCustomEvent:({event})=>{if(event.name==='product-guide.diagnostics')setResult(event.value);},
      onRunFailed:()=>setResult(null)
    });
    return ()=>sub.unsubscribe();
  },[agent,scenario.id,session]);
  return <>
    <section className="pg-panel" aria-label="Developer diagnostics">
      <h2>Developer diagnostics</h2>
      {!result?<p>Ask a question in the chat to inspect the validated response.</p>:<>
        <p><strong>Status:</strong> <span data-testid="guide-status">{result.status}</span></p>
        <p>Earlier questions in context: <span data-testid="history-count">{result.historyCount}</span></p>
        {result.modelError&&<p role="alert">Model error: {result.modelError}</p>}
        <h3>Retrieved facts</h3>
        {result.retrieved.length?<ul>{result.retrieved.map(f=><li key={f.id}>{f.summary} <code>{f.id}</code></li>)}</ul>:<p>None</p>}
        <h3>Citations selected by model</h3>
        <p>{result.cited.join(', ')||'None'}</p>
        {result.otherCitationCount>0&&<p>{result.otherCitationCount} other or screen citations (not displayed)</p>}
        <h3>Validation decisions</h3>
        <p>{result.trace.join(' · ')||'No downgrade reported'}</p>
        <h3>Simulated guidance</h3>
        <ul>{result.steps.map((s,i)=><li key={i}>{s.label} — {s.route}</li>)}</ul>
        {result.link&&<p>Proposed navigation: {result.link.label} ({result.link.path})</p>}
        {result.handoff&&<p>Proposed hand-off: {result.handoff.routeTo} ({result.handoff.reason})</p>}
      </>}
    </section>
    {ready&&<CopilotPopup agentId="default" defaultOpen={true} labels={{chatInputPlaceholder:'Ask Product Guide...'}}/>}
  </>;
}
export function Playground() {
  const [config,setConfig]=useState(null),[error,setError]=useState(''),[selected,setSelected]=useState(''),[session,setSession]=useState(()=>crypto.randomUUID());
  useEffect(()=>{let active=true;fetch('/api/playground/config',{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('Start the agent in playground mode first.');return r.json()}).then(c=>{if(active){setConfig(c);setSelected(c.scenarios[0].id)}}).catch(e=>{if(active)setError(e.message)});return()=>{active=false}},[]);
  const scenario=config?.scenarios.find(s=>s.id===selected);
  return <main className="pg-playground">
    <p className="eyebrow">PRODUCT GUIDE / LOCAL DEVELOPER PLAYGROUND</p>
    <h1>Test your product guide</h1>
    <p className="note">Approved map only. All context is simulated. No real actions, highlights, live dashboard or hand-off requests.</p>
    {error&&<p role="alert">{error}</p>}
    {!config&&!error&&<p>Loading approved map…</p>}
    {scenario&&<>
      <section className="pg-panel">
        <p><strong>{config.mode}</strong></p>
        <p className="note">Map revision: {String(config.mapRevision??'').slice(0,12)}</p>
        <label htmlFor="scenario">Synthetic scenario</label>
        <select id="scenario" value={selected} onChange={e=>{setSelected(e.target.value);setSession(crypto.randomUUID())}}>{config.scenarios.map(s=><option value={s.id} key={s.id}>{s.label}</option>)}</select>
        <dl><dt>Role / plan</dt><dd>{scenario.role??'None'} / {scenario.plan??'None'}</dd><dt>Screen</dt><dd>{scenario.route??'No current screen'}</dd><dt>Entitlements</dt><dd>{scenario.entitlements.join(', ')||'None'}</dd><dt>Conditional availability</dt><dd>{Object.entries(scenario.conditionalState).map(([id,v])=>id+': '+(v?'available':'unavailable')).join('; ')||'Unknown / not supplied'}</dd><dt>Screen fields</dt><dd>{scenario.screenFields.join(', ')||'None'}</dd><dt>Simulated anchors</dt><dd>{scenario.anchorCount??'Unknown'}</dd></dl>
        <button type="button" onClick={()=>setSession(crypto.randomUUID())}>New conversation</button>
      </section>
      <CopilotKit key={session+':'+selected} runtimeUrl="/api/copilotkit" agent="default" useSingleEndpoint={false}>
        <Diagnostics scenario={scenario} session={session}/>
      </CopilotKit>
    </>}
  </main>;
}
