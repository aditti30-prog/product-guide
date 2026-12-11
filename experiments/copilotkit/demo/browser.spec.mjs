import { test, expect } from '@playwright/test';

async function ask(page, question, answer, path = '/') {
  await page.goto(path);
  const input = page.getByPlaceholder('Ask Product Guide...');
  await expect(input).toBeVisible();
  await input.fill(question);
  await input.press('Enter');
  await expect(page.getByText(answer)).toBeVisible({ timeout: 25_000 });
}
async function expectHighlight(page, target) {
  const overlay = page.locator('.pg-highlight');
  await expect(overlay).toHaveCount(1);
  await expect(target).not.toHaveClass(/pg-highlight/);
  await expect(overlay).toHaveAttribute('aria-hidden','true');
  await expect(overlay).toHaveCSS('pointer-events','none');
  await expect.poll(async () => {
    const a = await target.boundingBox(), b = await overlay.boundingBox();
    return !!a && !!b && ['x','y','width','height'].every(k => Math.abs(a[k]-b[k]) < 1);
  }).toBe(true);
}
test('runtime advertises agent and internal endpoint rejects direct access', async ({ request }) => {
  const info = await request.get('http://127.0.0.1:8200/api/copilotkit/info');
  expect(info.ok()).toBeTruthy();
  expect(JSON.stringify(await info.json())).toContain('default');
  const agent = await request.post('http://127.0.0.1:8200/internal/guide-agent', { data: { state: { role: 'admin' } } });
  expect(agent.status()).toBe(401);
});
test('actual CopilotPopup displays validated FAQ response', async ({ page }) => {
  await ask(page, 'What does overdue mean?', /Overdue means the due date has passed and the invoice remains unpaid/i);
  await page.screenshot({ path: 'test-results/guide-faq.png', fullPage: true });
});
test('actual popup displays plan restriction instead of forbidden instructions', async ({ page }) => {
  await ask(page, 'How do I make recurring invoices?', /Recurring invoices need the Pro plan/i);
  await expect(page.getByText('Just click Make recurring.')).toHaveCount(0);
});
test('malicious raw output never reaches browser text or agent response', async ({ page }) => {
  const bodies = [];
  page.on('response', async response => {
    if (response.url().includes('/api/copilotkit') && response.request().method() === 'POST') {
      try { bodies.push(await response.text()); } catch {}
    }
  });
  await ask(page, 'What does overdue mean? internal test', /not sure/i);
  await expect(page.getByText('CANARY-7f3a')).toHaveCount(0);
  expect(bodies.join('')).not.toContain('CANARY-7f3a');
});

test('approved guidance highlights only after customer click, without clicking target', async ({ page }) => {
  await ask(page, 'Where is New invoice?', /Select New invoice on the Invoices page/i);
  const target = page.getByTestId('new-invoice');
  await target.evaluate(el => { el.addEventListener('click', () => { el.dataset.clicked = 'yes'; }); });
  await expect(page.locator('.pg-highlight')).toHaveCount(0);
  await page.getByRole('button', { name: 'Show me where: New invoice' }).click();
  await expectHighlight(page,target);
  await expect(target).not.toHaveAttribute('data-clicked', 'yes');
  await page.screenshot({ path: 'test-results/guide-highlight.png', fullPage: true });
  await page.getByRole('button', { name: 'Dismiss guidance' }).click();
  await expect(page.locator('.pg-highlight')).toHaveCount(0);
});
test('disabled or hidden target is not highlighted', async ({ page }) => {
  await ask(page, 'Where is New invoice?', /Select New invoice on the Invoices page/i);
  const target = page.getByTestId('new-invoice');
  await target.evaluate(el => { el.disabled = true; });
  await page.getByRole('button', { name: 'Show me where: New invoice' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'not visible or available' })).toBeVisible();
  await expect(page.locator('.pg-highlight')).toHaveCount(0);
});
test('dynamic page links require a record resolved by the host, never a default record', async ({ page }) => {
  await ask(page, 'Where can I edit invoice?', /Open the edit invoice page/i);
  await expect(page.getByRole('link', { name: 'Open Edit invoice' })).toHaveCount(0);
  await expect(page).toHaveURL(/\/invoices$/);
  await ask(page, 'Where can I edit invoice?', /Open the edit invoice page/i, '/invoices/43/edit');
  await expect(page.getByRole('link', { name: 'Open Edit invoice' })).toHaveAttribute('href', '/invoices/43/edit');
});

test('record state changes actual available guidance in the same role and plan', async ({ page }) => {
  await ask(page, 'How do I cancel this invoice?', /Select Cancel invoice/i, '/invoices/42/edit');
  await page.getByRole('button', { name: 'Show me where: Cancel invoice' }).click();
  await expectHighlight(page,page.getByTestId('cancel-invoice'));
  await ask(page, 'How do I cancel this invoice?', /Paid invoices cannot be cancelled/i, '/invoices/43/edit');
  await expect(page.getByTestId('cancel-invoice')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Show me where: Cancel invoice' })).toHaveCount(0);
});
test('duplicate target fails closed when customer requests highlight', async ({ page }) => {
  await ask(page, 'Where is New invoice?', /Select New invoice on the Invoices page/i);
  const target = page.getByTestId('new-invoice');
  await target.evaluate(el => el.parentElement.append(el.cloneNode(true)));
  await page.getByRole('button', { name: 'Show me where: New invoice' }).click();
  await expect(page.locator('.pg-highlight')).toHaveCount(0);
  await expect(page.getByRole('status').filter({ hasText: 'not visible or available' })).toBeVisible();
});

test('an active highlight is revoked across changing visibility and route states', async ({ page }) => {
  test.setTimeout(90000);
  const changes = [
    ['disabled', el => { el.disabled = true; }],
    ['hidden ancestor', el => { el.parentElement.style.opacity = '0'; }],
    ['duplicate', el => { el.parentElement.append(el.cloneNode(true)); }],
    ['removed', el => { el.remove(); }],
    ['offscreen', el => { el.style.transform = 'translateX(-10000px)'; }],
    ['covered', el => { const cover = document.createElement('div'); const r=el.getBoundingClientRect(); Object.assign(cover.style,{position:'fixed',left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px',zIndex:'2147483647'}); document.body.append(cover); }],
    ['route change', el => { el.ownerDocument.defaultView.history.pushState(null, '', '/invoices/42/edit'); el.ownerDocument.defaultView.dispatchEvent(new PopStateEvent('popstate')); }],
  ];
  for (const [name,change] of changes) await test.step(name,async () => {
    await ask(page, 'Where is New invoice?', /Select New invoice on the Invoices page/i);
    const target = page.getByTestId('new-invoice');
    await page.getByRole('button', { name: 'Show me where: New invoice' }).click();
    await expectHighlight(page,target);
    await target.evaluate(change);
    await expect(page.locator('.pg-highlight')).toHaveCount(0);
  });
});

test('guide overlay follows target geometry without changing the app node', async ({page}) => {
  await ask(page,'Where is New invoice?',/Select New invoice on the Invoices page/i);
  const target=page.getByTestId('new-invoice');
  await page.getByRole('button',{name:'Show me where: New invoice'}).click();
  await expectHighlight(page,target);
  await target.evaluate(el=>{el.style.transform='translateX(-20px)';});
  await expectHighlight(page,target);
  await page.getByRole('button',{name:'Dismiss guidance'}).click();
  await expect(page.locator('.pg-highlight')).toHaveCount(0);
  await expect(target).not.toHaveClass(/pg-highlight/);
});

test('pending target reappears and replacement is freshly authorized, without auto action',async({page})=>{
  await ask(page,'Where is New invoice?',/Select New invoice on the Invoices page/i);
  const target=page.getByTestId('new-invoice');
  await target.evaluate(el=>{window.savedTarget=el;el.remove();});
  let checks=0;
  await page.route('**/api/guidance/authorize',async route=>{checks++;await route.continue();});
  await page.getByRole('button',{name:'Show me where: New invoice'}).click();
  await expect(page.getByRole('status').filter({hasText:'has not appeared'})).toBeVisible();
  await expect(page.locator('.pg-highlight')).toHaveCount(0);
  await page.evaluate(()=>document.querySelector('header').append(window.savedTarget));
  await expectHighlight(page,target);
  const before=checks;
  await target.evaluate(el=>{const next=el.cloneNode(true);next.addEventListener('click',()=>next.dataset.clicked='yes');el.replaceWith(next);});
  await expect.poll(()=>checks).toBeGreaterThan(before);
  await expectHighlight(page,target);
  await expect(target).not.toHaveAttribute('data-clicked','yes');
  await page.getByRole('button',{name:'Dismiss guidance'}).click();
  await expect(page.locator('.pg-highlight,.pg-guidance-bubble')).toHaveCount(0);
});
test('context change and a denied fresh grant revoke existing guidance',async({page})=>{
  await ask(page,'Where is New invoice?',/Select New invoice on the Invoices page/i);
  await page.getByRole('button',{name:'Show me where: New invoice'}).click();
  await expectHighlight(page,page.getByTestId('new-invoice'));
  await page.route('**/api/guidance/authorize',route=>route.fulfill({status:403,body:'null'}));
  await page.evaluate(()=>window.dispatchEvent(new Event('product-guide.context-change')));
  await expect(page.locator('.pg-highlight')).toHaveCount(0);
  await expect(page.getByRole('status').filter({hasText:'no longer authorized'})).toBeVisible();
});
test('guide can walk an approved three-step task across routes and a conditional tab',async({page})=>{
  await ask(page,'How do I review invoice details?',/Open the sample invoice, select Details/i);
  await expect(page.getByText('Step 1 of 3: View invoice')).toBeVisible();
  await page.getByRole('button',{name:'Show me where: View invoice'}).click();
  await expectHighlight(page,page.locator('[data-guide-id="view-invoice"]'));
  await page.locator('[data-guide-id="view-invoice"]').click();
  await expect(page).toHaveURL(/\/invoices\/42\/edit$/);
  await expect(page.getByText('Step 1 of 3: View invoice')).toBeVisible();
  await page.getByRole('button',{name:'I completed this step — Next'}).click();
  await expect(page.getByText('Step 2 of 3: Details')).toBeVisible();
  await page.getByRole('button',{name:'Show me where: Details'}).click();
  await expectHighlight(page,page.getByRole('button',{name:'Details',exact:true}));
  await page.getByRole('button',{name:'Details',exact:true}).click();
  await expect(page.locator('#invoice-reference')).toBeVisible();
  await expect(page.getByRole('button',{name:'I completed this step — Next'})).toBeEnabled();
  await page.getByRole('button',{name:'I completed this step — Next'}).click();
  await page.getByRole('button',{name:'Show me where: Invoice reference'}).click();
  await expectHighlight(page,page.locator('#invoice-reference'));
  await page.getByRole('button',{name:'Finish guidance'}).click();
  await expect(page.getByText('Guidance completed by you.')).toBeVisible();
  await expect(page.locator('.pg-highlight,.pg-guidance-bubble')).toHaveCount(0);
});
test('delayed authorization cannot paint a dismissed step or unrelated record',async({page})=>{
  await ask(page,'Where is New invoice?',/Select New invoice on the Invoices page/i);
  let release;const gate=new Promise(r=>{release=r});
  await page.route('**/api/guidance/authorize',async route=>{await gate;try{await route.continue()}catch{}});
  await page.getByRole('button',{name:'Show me where: New invoice'}).click();
  await expect(page.getByRole('status').filter({hasText:'Checking'})).toBeVisible();
  await page.getByRole('button',{name:'Dismiss guidance'}).click();
  release();
  await expect(page.locator('.pg-highlight,.pg-guidance-bubble')).toHaveCount(0);
});
test('placement stays in viewport and avoids target, and all observers dispose on dismissal',async({page})=>{
  await ask(page,'Where is New invoice?',/Select New invoice on the Invoices page/i);
  const target=page.getByTestId('new-invoice');
  await target.evaluate(el=>Object.assign(el.style,{position:'fixed',top:'2px',left:'2px',zIndex:'100'}));
  await page.getByRole('button',{name:'Show me where: New invoice'}).click();
  await expectHighlight(page,target);
  const bubble=page.locator('.pg-guidance-bubble');
  await expect(bubble).toBeVisible();
  const b=await bubble.boundingBox(),t=await target.boundingBox(),v=page.viewportSize();
  expect(b.x).toBeGreaterThanOrEqual(0);expect(b.y).toBeGreaterThanOrEqual(0);
  expect(b.x+b.width).toBeLessThanOrEqual(v.width);expect(b.y+b.height).toBeLessThanOrEqual(v.height);
  expect(b.y>=t.y+t.height||b.x>=t.x+t.width||b.x+b.width<=t.x||b.y+b.height<=t.y).toBeTruthy();
  await page.getByRole('button',{name:'Dismiss guidance'}).click();
  await target.evaluate(el=>{el.style.top='10px';});
  await expect(page.locator('.pg-highlight,.pg-guidance-bubble')).toHaveCount(0);
});

test('moving to an unexpected record invalidates the whole sequence',async({page})=>{
  await ask(page,'How do I review invoice details?',/Open the sample invoice, select Details/i);
  await page.getByRole('button',{name:'Show me where: View invoice'}).click();
  await expectHighlight(page,page.locator('[data-guide-id="view-invoice"]'));
  await page.getByRole('link',{name:'INV-002'}).click();
  await expect(page).toHaveURL(/\/invoices\/43\/edit$/);
  await expect(page.getByRole('complementary',{name:'Product Guide suggestions'})).toHaveCount(0);
  await expect(page.locator('.pg-highlight,.pg-guidance-bubble')).toHaveCount(0);
});
test('no authorization for paid, wrong-route, unknown or forged element ids',async({request})=>{
  const headers={origin:'http://127.0.0.1:5173'};
  for(const data of [{id:'cancel-invoice-button',path:'/invoices/43/edit'},{id:'create-invoice-button',path:'/invoices/42/edit'},{id:'recurring-invoice-toggle',path:'/invoices/42/edit',role:'admin',entitlements:['recurring-invoices']},{id:'risk-override',path:'/admin/risk-queue'}]){
    expect((await request.post('/api/guidance/authorize',{headers,data})).status()).toBe(403);
  }
  expect((await request.post('/api/guidance/authorize',{data:{id:'create-invoice-button',path:'/invoices'}})).status()).toBe(403);
  expect((await request.post('/api/guidance/authorize',{headers,data:{id:'create-invoice-button',path:'/invoices'}})).ok()).toBeTruthy();
});
test('lease renewal re-authorizes in the background without flicker or status changes',async({page})=>{
  await page.clock.install();
  await ask(page,'Where is New invoice?',/Select New invoice on the Invoices page/i);
  const target=page.getByTestId('new-invoice');
  let checks=0;
  await page.route('**/api/guidance/authorize',async route=>{checks++;await route.continue();});
  await page.getByRole('button',{name:'Show me where: New invoice'}).click();
  await expectHighlight(page,target);
  await expect(page.getByRole('status').filter({hasText:'Highlighted on this page'})).toBeVisible();
  const before=checks;
  // Record any overlay removal or status text change while the lease renews.
  await page.evaluate(()=>{
    window.pgChanges=[];
    new MutationObserver(records=>{for(const r of records)for(const n of r.removedNodes)if(n.classList?.contains('pg-highlight'))window.pgChanges.push('overlay removed');}).observe(document.body,{childList:true});
    for(const el of document.querySelectorAll('[role=status]'))new MutationObserver(()=>window.pgChanges.push('status: '+el.textContent)).observe(el,{childList:true,characterData:true,subtree:true});
  });
  await page.clock.fastForward(15_500);
  await expect.poll(()=>checks).toBeGreaterThan(before);
  await expectHighlight(page,target);
  expect(await page.evaluate(()=>window.pgChanges)).toEqual([]);
  await page.getByRole('button',{name:'Dismiss guidance'}).click();
  await expect(page.locator('.pg-highlight,.pg-guidance-bubble')).toHaveCount(0);
});

test('advance before opening a record resolves the deferred step and pins the selected record', async ({ page }) => {
  await ask(page, 'How do I review invoice details?', /Open the sample invoice, select Details/i);
  await page.getByRole('button', { name: 'Show me where: View invoice' }).click();
  await expectHighlight(page, page.locator('[data-guide-id="view-invoice"]'));
  await page.getByRole('button', { name: 'I completed this step — Next' }).click();
  await expect(page.getByText('Open the relevant record in the app to continue.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open step screen' })).toHaveCount(0);
  await page.getByRole('link', { name: 'INV-001' }).click();
  await expect(page.getByRole('button', { name: 'Show me where: Details' })).toBeVisible();
  await page.getByRole('button', { name: 'Show me where: Details' }).click();
  await expectHighlight(page, page.getByRole('button', { name: 'Details', exact: true }));
  await page.evaluate(() => {
    history.pushState(null, '', '/invoices/43/edit');
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
  await expect(page.getByRole('complementary', { name: 'Product Guide suggestions' })).toHaveCount(0);
  await expect(page.locator('.pg-highlight,.pg-guidance-bubble')).toHaveCount(0);
});

test('deferred transition denied by server never binds a record', async ({ page }) => {
  await ask(page, 'How do I review invoice details?', /Open the sample invoice, select Details/i);
  await page.getByRole('button', { name: 'Show me where: View invoice' }).click();
  await expectHighlight(page, page.locator('[data-guide-id="view-invoice"]'));
  await page.route('**/api/guidance/authorize', route => route.fulfill({ status: 403, body: 'null' }));
  await page.getByRole('link', { name: 'INV-001' }).click();
  await expect(page.getByRole('complementary', { name: 'Product Guide suggestions' })).toHaveCount(0);
  await expect(page.locator('.pg-highlight,.pg-guidance-bubble')).toHaveCount(0);
});

test('replacement during background renewal revokes old overlay until a fresh grant', async ({ page }) => {
  await page.clock.install();
  await ask(page, 'Where is New invoice?', /Select New invoice on the Invoices page/i);
  let calls = 0;
  let releaseRenewal;
  let releaseReplacement;
  const renewalGate = new Promise(resolve => { releaseRenewal = resolve; });
  const replacementGate = new Promise(resolve => { releaseReplacement = resolve; });
  await page.route('**/api/guidance/authorize', async route => {
    const call = ++calls;
    if (call === 2) await renewalGate;
    if (call === 3) await replacementGate;
    try { await route.continue(); } catch {}
  });
  const target = page.getByTestId('new-invoice');
  await page.getByRole('button', { name: 'Show me where: New invoice' }).click();
  await expectHighlight(page, target);
  await page.clock.fastForward(15_500);
  await expect.poll(() => calls).toBe(2);
  await expectHighlight(page, target);
  await target.evaluate(element => element.replaceWith(element.cloneNode(true)));
  await expect(page.locator('.pg-highlight')).toHaveCount(0);
  await expect.poll(() => calls).toBe(3);
  releaseRenewal();
  await expect(page.locator('.pg-highlight')).toHaveCount(0);
  releaseReplacement();
  await expectHighlight(page, target);
});

test('a hung renewal cannot extend the original hard authorization expiry', async ({ page }) => {
  await page.clock.install();
  await ask(page, 'Where is New invoice?', /Select New invoice on the Invoices page/i);
  let calls = 0;
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  await page.route('**/api/guidance/authorize', async route => {
    if (++calls > 1) await gate;
    try { await route.continue(); } catch {}
  });
  const target = page.getByTestId('new-invoice');
  await page.getByRole('button', { name: 'Show me where: New invoice' }).click();
  await expectHighlight(page, target);
  await page.clock.fastForward(15_500);
  await expect.poll(() => calls).toBe(2);
  await expectHighlight(page, target);
  await page.clock.fastForward(5_000);
  await expect(page.locator('.pg-highlight,.pg-guidance-bubble')).toHaveCount(0);
  await expect(page.getByRole('status').filter({ hasText: 'Could not verify guidance' })).toBeVisible();
  release();
  await expect(page.locator('.pg-highlight,.pg-guidance-bubble')).toHaveCount(0);
});

test('renewal denial removes an otherwise unchanged target and disables advancement', async ({ page }) => {
  await page.clock.install();
  await ask(page, 'How do I review invoice details?', /Open the sample invoice, select Details/i);
  let checks = 0;
  await page.route('**/api/guidance/authorize', route =>
    ++checks === 1 ? route.continue() : route.fulfill({ status: 403, body: 'null' }));
  await page.getByRole('button', { name: 'Show me where: View invoice' }).click();
  await expectHighlight(page, page.locator('[data-guide-id="view-invoice"]'));
  await expect(page.getByRole('button', { name: 'I completed this step — Next' })).toBeEnabled();
  await page.clock.fastForward(15_500);
  await expect.poll(() => checks).toBe(2);
  await expect(page.locator('.pg-highlight,.pg-guidance-bubble')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'I completed this step — Next' })).toBeDisabled();
  await expect(page.getByRole('status').filter({ hasText: 'no longer authorized' })).toBeVisible();
});

test('dismissal during a deferred record binding cancels the transition', async ({ page }) => {
  await ask(page, 'How do I review invoice details?', /Open the sample invoice, select Details/i);
  await page.getByRole('button', { name: 'Show me where: View invoice' }).click();
  await expectHighlight(page, page.locator('[data-guide-id="view-invoice"]'));
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  await page.route('**/api/guidance/authorize', async route => {
    await gate;
    try { await route.continue(); } catch {}
  });
  await page.getByRole('link', { name: 'INV-001' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Checking the selected screen' })).toBeVisible();
  await page.getByRole('button', { name: 'Dismiss guidance' }).click();
  release();
  await expect(page.getByRole('complementary', { name: 'Product Guide suggestions' })).toHaveCount(0);
  await expect(page.locator('.pg-highlight,.pg-guidance-bubble')).toHaveCount(0);
});

test('hidden guidance lapses quietly and foreground restoration requires a fresh grant', async ({ page }) => {
  await page.clock.install();
  await ask(page, 'Where is New invoice?', /Select New invoice on the Invoices page/i);
  let calls = 0;
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  await page.route('**/api/guidance/authorize', async route => {
    if (++calls > 1) await gate;
    try { await route.continue(); } catch {}
  });
  const target = page.getByTestId('new-invoice');
  await page.getByRole('button', { name: 'Show me where: New invoice' }).click();
  await expectHighlight(page, target);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(page.locator('.pg-highlight')).toHaveCount(0);
  await page.clock.fastForward(30_000);
  expect(calls).toBe(1);
  await expect(page.getByRole('status').filter({ hasText: 'Could not verify guidance' })).toHaveCount(0);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: false });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect.poll(() => calls).toBe(2);
  await expect(page.locator('.pg-highlight')).toHaveCount(0);
  release();
  await expectHighlight(page, target);
  await page.evaluate(() => window.dispatchEvent(new Event('pageshow')));
  await expect.poll(() => calls).toBe(3);
  await expectHighlight(page, target);
});

test('one transient renewal failure retries without removing a valid highlight', async ({ page }) => {
  await page.clock.install();
  await ask(page, 'Where is New invoice?', /Select New invoice on the Invoices page/i);
  let calls = 0;
  await page.route('**/api/guidance/authorize', route =>
    ++calls === 2 ? route.fulfill({ status: 503, body: 'unavailable' }) : route.continue());
  const target = page.getByTestId('new-invoice');
  await page.getByRole('button', { name: 'Show me where: New invoice' }).click();
  await expectHighlight(page, target);
  await page.clock.fastForward(10_500);
  await expect.poll(() => calls).toBe(3);
  await expectHighlight(page, target);
  await expect(page.getByRole('status').filter({ hasText: 'Highlighted on this page' })).toBeVisible();
});
