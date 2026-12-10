import { test, expect } from '@playwright/test';

async function ask(page, question, answer) {
  await page.goto('/');
  const input = page.getByPlaceholder('Ask Product Guide...');
  await expect(input).toBeVisible();
  await input.fill(question);
  await input.press('Enter');
  await expect(page.getByText(answer)).toBeVisible({ timeout: 25_000 });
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
