import React, { useEffect, useState } from 'react';
import { CopilotKit, CopilotPopup, useAgent } from '@copilotkit/react-core/v2';
import '@copilotkit/react-core/v2/styles.css';

function Inspection({ scenario, initialRemaining }) {
  const { agent } = useAgent({ agentId: 'default' });
  const [inspection, setInspection] = useState(null);
  const [remaining, setRemaining] = useState(initialRemaining);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!agent) return;
    agent.setState({ productGuideRoute: scenario.id });
    setReady(true);
    const sub = agent.subscribe({
      onRunStartedEvent: () => { setInspection(null); setError(''); },
      onRunFailed: () => setError('Question failed. Check the local agent process and question budget.'),
      onCustomEvent: ({ event }) => {
        if (event.name === 'product-guide.inspection') { setInspection(event.value); setRemaining(event.value.remaining); }
      }
    });
    return () => sub.unsubscribe();
  }, [agent, scenario.id]);
  return <>
    <p role="status" className="note">{ready ? 'Chat ready' : 'Connecting…'} · {remaining} questions remaining in this server process</p>
    {error && <p role="alert">{error}</p>}
    <section className="playground-panel" aria-label="Developer inspection">
      <h2>Developer inspection</h2>
      {!inspection ? <p>Ask a question in the chat. The validated outcome and retrieval details appear here.</p> : <>
        <p><strong>Outcome:</strong> {inspection.status}{inspection.modelError ? ' · Provider failure: ' + inspection.modelError : ''}</p>
        {inspection.handoff && <p>Simulated hand-off: {inspection.handoff.routeTo} ({inspection.handoff.reason}). Nothing was sent.</p>}
        {inspection.steps.length > 0 && <><h3>Suggested steps (not executed)</h3><ol>{inspection.steps.map((s,i) => <li key={i}>{s.label} — {s.route}</li>)}</ol></>}
        {inspection.link && <p>Suggested page: {inspection.link.label} — <code>{inspection.link.path}</code> (not navigable here)</p>}
        <h3>Retrieved fact IDs</h3><p>{inspection.supplied.join(', ') || 'None'}</p>
        <h3>Model-cited IDs</h3><p>{inspection.cited.join(', ') || 'None'}{inspection.invalidCitationCount > 0 ? ' · Rejected/unmatched: ' + inspection.invalidCitationCount : ''}</p>
        <h3>Validation decisions</h3><p>{inspection.checks.join(' · ') || 'No recorded downgrade'}</p>
        <p className="note">A valid citation is not proof of semantic accuracy. Independently review the answer against the approved map.</p>
      </>}
    </section>
    {ready && <CopilotPopup agentId="default" defaultOpen={true} labels={{ chatInputPlaceholder: 'Ask Product Guide...' }} />}
  </>;
}

export function Playground() {
  const [config, setConfig] = useState(null), [error, setError] = useState('');
  useEffect(() => {
    const abort = new AbortController();
    fetch('/api/playground/config', { signal: abort.signal, cache: 'no-store' }).then(r => {
      if (!r.ok) throw new Error('Playground not configured. Follow the local setup instructions.');
      return r.json();
    }).then(setConfig).catch(e => { if (e.name !== 'AbortError') setError(e.message); });
    return () => abort.abort();
  }, []);
  if (error) return <main><h1>Product Guide playground</h1><p role="alert">{error}</p></main>;
  if (!config) return <main><p role="status">Loading local playground…</p></main>;
  const selected = new URLSearchParams(window.location.search).get('scenario');
  const scenario = selected === null ? config.scenarios[0] : config.scenarios.find(s => s.id === selected);
  const switchScenario = id => { window.location.assign('/playground?scenario=' + encodeURIComponent(id)); };
  return <main>
    <p className="eyebrow">PRODUCT GUIDE / LOCAL QA</p><h1>Product Guide playground</h1>
    <p className="note">Mode: {config.mode}. All context is simulated. No connection to the actual dashboard, no real navigation or highlighting, no action or hand-off execution.</p>
    <section className="playground-panel"><label htmlFor="scenario">Test scenario</label>
      <select id="scenario" value={scenario?.id ?? ''} onChange={e => switchScenario(e.target.value)}>
        {!scenario && <option value="">Choose a valid scenario</option>}
        {config.scenarios.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
      </select>
      {scenario && <p>{scenario.role} · {scenario.plan} · {scenario.page} · {scenario.conditionalCount} known conditional states</p>}
      <p className="note">Changing scenarios starts a fresh conversation. Use only synthetic, authorized data.</p>
      {scenario && <button type="button" onClick={() => switchScenario(scenario.id)}>New conversation</button>}
    </section>
    {scenario && <CopilotKit runtimeUrl="/api/copilotkit" agent="default" useSingleEndpoint={false}>
      <Inspection scenario={scenario} initialRemaining={config.remaining}/>
    </CopilotKit>}
  </main>;
}
