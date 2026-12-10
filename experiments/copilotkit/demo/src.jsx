import React, { useEffect, useState, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { CopilotKit, CopilotPopup, useAgent } from '@copilotkit/react-core/v2';
import '@copilotkit/react-core/v2/styles.css';
import './style.css';
import { findVisibleTarget, safeNavigation, watchHighlight } from './guidance.mjs';
import { records, recordForPath } from './records.mjs';

function Guidance() {
  const { agent } = useAgent({ agentId: 'default' });
  const [guidance, setGuidance] = useState(null);
  const [notice, setNotice] = useState('');
  const active = useRef(null);
  const watcher = useRef(null);
  const runPath = useRef(null);
  const clear = () => { watcher.current?.(); watcher.current = null; active.current?.classList.remove('pg-highlight'); active.current = null; };
  useEffect(() => {
    if (!agent) return;
    // This is only a navigation hint; the server derives authorization and record state.
    const updateRoute = () => { clear(); runPath.current = null; setGuidance(null); setNotice(''); agent.setState({ ...agent.state, productGuideRoute: window.location.pathname }); };
    updateRoute();
    window.addEventListener('popstate', updateRoute);
    const sub = agent.subscribe({
      onRunStartedEvent: () => { clear(); runPath.current = window.location.pathname; setGuidance(null); setNotice(''); },
      onCustomEvent: ({ event }) => {
        if (event.name === 'product-guide.guidance' && runPath.current === window.location.pathname) setGuidance(event.value);
      },
      onRunFailed: () => { clear(); setGuidance(null); },
    });
    return () => { window.removeEventListener('popstate', updateRoute); sub.unsubscribe(); clear(); };
  }, [agent]);
  function highlight(id) {
    clear();
    const el = findVisibleTarget(id, window.location.pathname);
    if (!el) { setNotice('That option is not visible or available on this screen.'); return; }
    el.classList.add('pg-highlight');
    active.current = el;
    watcher.current = watchHighlight(id, window.location.pathname, el, () => { clear(); setNotice('That option is no longer visible or available on this screen.'); });
    setNotice('Highlighted on this page. No action was taken.');
  }
  if (!guidance) return null;
  const path = safeNavigation(guidance.navigation?.path);
  return <aside className="guide-actions" aria-label="Product Guide suggestions">
    <strong>Product Guide suggestions</strong>
    {Array.isArray(guidance.highlights) && guidance.highlights.map((item, i) =>
      <button key={i} onClick={() => highlight(item.id)}>Show me where: {item.label}</button>)}
    {path && <a href={path}>Open {guidance.navigation.label}</a>}
    <button onClick={() => { clear(); setGuidance(null); setNotice(''); }}>Dismiss guidance</button>
    <p role="status">{notice}</p>
  </aside>;
}
function App() {
  const record = recordForPath(window.location.pathname);
  const editing = !!record;
  return <CopilotKit runtimeUrl="/api/copilotkit" agent="default" useSingleEndpoint={false}>
    <main>
      <p className="eyebrow">PRODUCT GUIDE / SYNTHETIC DEMO</p>
      <header><div><h1>{editing ? 'Edit invoice' : 'Invoices'}</h1><p>Basic plan · Member role · Sample data only</p></div>{!editing && <button data-testid="new-invoice" type="button" onClick={() => { /* synthetic app: no data mutation */ }}>New invoice</button>}</header>
      {editing ? <section aria-label="Invoice details"><p>{record.invoice}: {record.status}</p>{record.status !== 'Paid' && <button data-testid="cancel-invoice" type="button">Cancel invoice</button>}</section> : <section aria-label="Sample invoices"><table><thead><tr><th>Invoice</th><th>Customer</th><th>Status</th></tr></thead><tbody>{Object.entries(records).map(([id, row]) => <tr key={id}><td><a href={'/invoices/' + id + '/edit'}>{row.invoice}</a></td><td>{row.customer}</td><td>{row.status}</td></tr>)}</tbody></table></section>}
      <p className="note">The assistant is read-only. Guidance highlights a visible option or offers a reviewed link; you choose what to do.</p>
      <Guidance />
    </main>
    <CopilotPopup agentId="default" defaultOpen={true} labels={{ chatInputPlaceholder: 'Ask Product Guide...' }} />
  </CopilotKit>;
}
if (window.location.pathname === '/') window.history.replaceState(null, '', '/invoices');
createRoot(document.getElementById('root')).render(<App />);
