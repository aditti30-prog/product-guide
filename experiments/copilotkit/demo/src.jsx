import React, { useEffect, useState, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { CopilotKit, CopilotPopup, useAgent } from '@copilotkit/react-core/v2';
import '@copilotkit/react-core/v2/styles.css';
import './style.css';
import { watchGuidance, guidanceNotice } from './guidance.mjs';
import { records, recordForPath } from './records.mjs';
import { Playground } from './playground.jsx';

const CONTEXT = 'product-guide.context-change';
const subscribeContext = callback => {
  window.addEventListener(CONTEXT, callback);
  return () => window.removeEventListener(CONTEXT, callback);
};
function navigate(path) {
  // Synthetic SPA only: real hosts supply their authorized router.
  if (path !== '/invoices' && !recordForPath(path)) return;
  window.history.pushState(null, '', path);
  window.dispatchEvent(new PopStateEvent('popstate'));
}
async function authorize(step, signal) {
  const response = await fetch('/api/guidance/authorize', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ id: step.id, path: step.path }),
    signal,
    cache: 'no-store',
  });
  if (response.status === 403) return null;
  if (!response.ok) throw Error('authorization unavailable');
  return response.json();
}
// A visible link provides only an expected navigation hint, not permission.
// Never navigate using this value or send its query string / fragment.
function targetDestination(target) {
  const link = target.closest('a[href]');
  if (!link) return null;
  try {
    const url = new URL(link.href, window.location.href);
    return url.origin === window.location.origin ? url.pathname : null;
  } catch {
    return null;
  }
}
function Guidance({ path }) {
  const { agent } = useAgent({ agentId: 'default' });
  const [guidance, setGuidance] = useState(null);
  const [index, setIndex] = useState(0);
  const [notice, setNotice] = useState('');
  const [active, setActive] = useState(false);
  const [observed, setObserved] = useState(false);
  const dispose = useRef(null);
  const runPath = useRef(null);
  const epoch = useRef(0);
  const observedRef = useRef(false);
  const destination = useRef(null);
  const sequence = useRef(null);
  const transition = useRef(null);

  const markObserved = value => {
    observedRef.current = value;
    setObserved(value);
  };
  const stop = () => {
    dispose.current?.();
    dispose.current = null;
  };
  const cancelTransition = () => {
    if (!transition.current) return;
    window.clearTimeout(transition.current.timeout);
    transition.current.controller.abort();
    transition.current = null;
  };
  const updateSequence = (value, currentIndex) => {
    sequence.current = value ? { value, index: currentIndex } : null;
    setGuidance(value);
    setIndex(currentIndex);
  };
  const reset = () => {
    stop();
    cancelTransition();
    runPath.current = null;
    destination.current = null;
    updateSequence(null, 0);
    setNotice('');
    setActive(false);
    markObserved(false);
  };

  useEffect(() => {
    if (!agent) return;
    const sub = agent.subscribe({
      onRunStartedEvent: () => {
        reset();
        runPath.current = { path: window.location.pathname, epoch: epoch.current };
      },
      onCustomEvent: ({ event }) => {
        const currentRun = runPath.current;
        if (event.name === 'product-guide.guidance' && currentRun?.path === window.location.pathname
          && currentRun.epoch === epoch.current) {
          updateSequence(event.value, 0);
        }
      },
      onRunFailed: reset,
    });
    const invalidate = () => {
      epoch.current++;
      runPath.current = null;
      cancelTransition();
    };
    const routeChanged = async () => {
      const hadObserved = observedRef.current;
      const expected = destination.current;
      invalidate();
      stop();
      setActive(false);
      markObserved(false);
      const snapshot = sequence.current;
      const to = window.location.pathname;
      if (!snapshot) return;
      const { value, index: currentIndex } = snapshot;
      const current = value.highlights[currentIndex];
      const next = value.highlights[currentIndex + 1];
      const previous = value.highlights[currentIndex - 1];

      // A known next path may be reached by following the observed current step.
      if (hadObserved && current?.path !== to && next?.path === to) {
        markObserved(true);
        return;
      }
      if (to === current?.path || to === previous?.path || to === value.navigation?.path) return;

      // Resolve only the current deferred step, or the next deferred step when
      // the user has observed the current one and then navigates manually.
      const pending = current?.path === null ? current
        : hadObserved && next?.path === null ? next : null;
      if (!pending || (expected && expected !== to)) {
        reset();
        return;
      }
      const controller = new AbortController();
      const job = { controller, timeout: null };
      transition.current = job;
      setNotice('Checking the selected screen…');
      job.timeout = window.setTimeout(() => {
        if (transition.current === job) reset();
      }, 5000);
      try {
        const grant = await authorize({ ...pending, path: to }, controller.signal);
        if (transition.current !== job || sequence.current !== snapshot || window.location.pathname !== to) return;
        const valid = grant && grant.id === pending.id && grant.route === pending.route && grant.path === to;
        if (!valid) {
          reset();
          return;
        }
        // Pin the selected record for the rest of this route in this sequence.
        // A later record change is not silently rebound.
        const highlights = value.highlights.map((item, position) =>
          position >= currentIndex && item.route === pending.route && item.path === null
            ? { ...item, path: to } : item);
        updateSequence({ ...value, highlights }, currentIndex);
        setNotice('');
        markObserved(pending === next && hadObserved);
      } catch {
        if (transition.current === job) reset();
      } finally {
        window.clearTimeout(job.timeout);
        if (transition.current === job) transition.current = null;
      }
    };
    window.addEventListener('popstate', routeChanged);
    const unsub = subscribeContext(() => {
      const binding = !!transition.current;
      invalidate();
      if (binding) {
        reset();
        return;
      }
      markObserved(false);
      destination.current = null;
    });
    return () => {
      sub.unsubscribe();
      window.removeEventListener('popstate', routeChanged);
      unsub();
      stop();
      cancelTransition();
    };
  }, [agent]);

  const step = guidance?.highlights?.[index];
  useEffect(() => {
    if (agent) agent.setState({ ...agent.state, productGuideRoute: path });
  }, [path, agent]);

  function highlight() {
    if (!step || path !== step.path) return;
    stop();
    markObserved(false);
    destination.current = null;
    setActive(true);
    dispose.current = watchGuidance({
      step,
      authorize,
      subscribeContext,
      onTarget: target => { destination.current = targetDestination(target); },
      onState: state => {
        setNotice(guidanceNotice(state));
        markObserved(state === 'visible');
        if (state !== 'visible') destination.current = null;
        if (['denied', 'error', 'route'].includes(state)) setActive(false);
      },
      obstacles: () => [...document.querySelectorAll('.guide-actions')].map(element => element.getBoundingClientRect()),
    });
  }
  function advance() {
    if (!observedRef.current) return;
    stop();
    setActive(false);
    markObserved(false);
    setNotice('');
    if (index + 1 >= guidance.highlights.length) {
      updateSequence(null, 0);
      destination.current = null;
      setNotice('Guidance completed by you.');
      return;
    }
    // Preserve a visible link's destination hint until the next navigation.
    updateSequence(guidance, index + 1);
  }
  if (!guidance) return notice ? <p role="status">{notice}</p> : null;
  const multi = guidance.highlights?.length > 1;
  const link = guidance.navigation;
  return <aside className="guide-actions" aria-label="Product Guide suggestions">
    <strong>Product Guide suggestions</strong>
    {step && <>
      {multi && <p>Step {index + 1} of {guidance.highlights.length}: {step.label}</p>}
      {step.path === null
        ? <p>Open the relevant record in the app to continue.</p>
        : path === step.path
          ? <button type="button" onClick={highlight}>Show me where: {step.label}</button>
          : <a href={step.path} onClick={event => { event.preventDefault(); navigate(step.path); }}>Open step screen</a>}
      {multi && <button type="button" disabled={!observed} onClick={advance}>
        {index + 1 === guidance.highlights.length ? 'Finish guidance' : 'I completed this step — Next'}
      </button>}
    </>}
    {link && <a href={link.path} onClick={event => { event.preventDefault(); navigate(link.path); }}>Open {link.label}</a>}
    {active && <button type="button" onClick={() => {
      stop();
      setActive(false);
      markObserved(false);
      destination.current = null;
      setNotice('Highlight stopped.');
    }}>Stop highlighting</button>}
    <button type="button" onClick={reset}>Dismiss guidance</button>
    <p role="status">{notice}</p>
  </aside>;
}

function App() {
  const [path, setPath] = useState(window.location.pathname);
  const [details, setDetails] = useState(false);
  useEffect(() => {
    const update = () => {
      setPath(window.location.pathname);
      setDetails(false);
    };
    window.addEventListener('popstate', update);
    return () => window.removeEventListener('popstate', update);
  }, []);
  const record = recordForPath(path);
  const editing = !!record;
  const selectDetails = () => {
    setDetails(value => !value);
    window.dispatchEvent(new Event(CONTEXT));
  };
  return <CopilotKit runtimeUrl="/api/copilotkit" agent="default" useSingleEndpoint={false}>
    <main>
      <p className="eyebrow">PRODUCT GUIDE / SYNTHETIC DEMO</p>
      <header>
        <div><h1>{editing ? 'Edit invoice' : 'Invoices'}</h1><p>Basic plan · Member role · Sample data only</p></div>
        {!editing && <button data-testid="new-invoice" type="button">New invoice</button>}
      </header>
      {editing ? <section aria-label="Invoice details">
        <p>{record.invoice}: {record.status}</p>
        {record.status !== 'Paid' && <button data-testid="cancel-invoice" type="button">Cancel invoice</button>}
        <button type="button" aria-expanded={details} onClick={selectDetails}>Details</button>
        {details && <p id="invoice-reference">Invoice reference: {record.invoice}</p>}
      </section> : <section aria-label="Sample invoices">
        <table><thead><tr><th>Invoice</th><th>Customer</th><th>Status</th></tr></thead>
          <tbody>{Object.entries(records).map(([id, row]) => {
            const destination = '/invoices/' + id + '/edit';
            return <tr key={id}>
              <td><a data-guide-id={id === '42' ? 'view-invoice' : undefined} href={destination}
                onClick={event => { event.preventDefault(); navigate(destination); }}>{row.invoice}</a></td>
              <td>{row.customer}</td><td>{row.status}</td>
            </tr>;
          })}</tbody>
        </table>
      </section>}
      <p className="note">The assistant is read-only. Guidance highlights a visible option or offers a reviewed link; you choose what to do.</p>
      <Guidance path={path}/>
    </main>
    <CopilotPopup agentId="default" defaultOpen={true} labels={{ chatInputPlaceholder: 'Ask Product Guide...' }}/>
  </CopilotKit>;
}
if (window.location.pathname === '/') window.history.replaceState(null, '', '/invoices');
createRoot(document.getElementById('root')).render(window.location.pathname === '/playground' ? <Playground/> : <App/>);
