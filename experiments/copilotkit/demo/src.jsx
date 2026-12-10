import React from 'react';
import { createRoot } from 'react-dom/client';
import { CopilotKit, CopilotPopup } from '@copilotkit/react-core/v2';
import '@copilotkit/react-core/v2/styles.css';
import './style.css';

function App() {
  return <CopilotKit runtimeUrl="/api/copilotkit" agent="default" useSingleEndpoint={false}>
    <main>
      <p className="eyebrow">PRODUCT GUIDE / SYNTHETIC DEMO</p>
      <header><div><h1>Invoices</h1><p>Basic plan · Member role · Sample data only</p></div><button data-testid="new-invoice" disabled title="Demo only">New invoice</button></header>
      <section aria-label="Sample invoices"><table><thead><tr><th>Invoice</th><th>Customer</th><th>Status</th></tr></thead><tbody><tr><td>INV-001</td><td>Example Co.</td><td><span className="status">Overdue</span></td></tr><tr><td>INV-002</td><td>Sample Ltd.</td><td>Paid</td></tr></tbody></table></section>
      <p className="note">The assistant is read-only. This initial prototype renders validated text, not navigation or highlights. The sample button is intentionally disabled.</p>
    </main>
    <CopilotPopup agentId="default" defaultOpen={true} labels={{ chatInputPlaceholder: 'Ask Product Guide...' }} />
  </CopilotKit>;
}
createRoot(document.getElementById('root')).render(<App />);
