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
test('approved dynamic page link resolves to server-owned record and navigates only on click', async ({ page }) => {
  await ask(page, 'Where can I edit invoice?', /Open the edit invoice page/i);
  const link = page.getByRole('link', { name: 'Open Edit invoice' });
  await expect(link).toHaveAttribute('href', '/invoices/42/edit');
  await expect(page).toHaveURL(/\/invoices$/);
  await link.click();
  await expect(page).toHaveURL(/\/invoices\/42\/edit$/);
  await expect(page.getByRole('heading', { name: 'Edit invoice' })).toBeVisible();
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
    ['replaced', el => { el.replaceWith(el.cloneNode(true)); }],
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
