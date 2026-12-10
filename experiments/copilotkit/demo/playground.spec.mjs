import { test, expect } from '@playwright/test';

async function ask(page, question, expected) {
  const input = page.getByPlaceholder('Ask Product Guide...');
  await expect(input).toBeVisible();
  await input.fill(question);
  await input.press('Enter');
  await expect(page.getByText(expected).first()).toBeVisible({ timeout: 25_000 });
}
test('local playground renders the actual chat and safe inspection, resets on scenario switch', async ({ page }) => {
  await page.goto('/playground');
  await expect(page.getByLabel('Test scenario')).toBeVisible();
  await ask(page, 'Can I make recurring invoices?', /Recurring invoices need the Pro plan/);
  const inspection = page.getByRole('region', { name: 'Developer inspection' });
  await expect(inspection).toContainText('unavailable');
  await expect(inspection).toContainText('sales');
  await expect(inspection).not.toContainText('Just click Make recurring.');
  await page.getByLabel('Test scenario').selectOption('pro');
  await expect(page.getByText('admin · pro · Invoices')).toBeVisible();
  await expect(page.getByText('Can I make recurring invoices?', { exact: true })).toHaveCount(0);
  await ask(page, 'Can I make recurring invoices?', /Just click Make recurring/);
  await expect(inspection).toContainText('answered');
});
test('same account, different record-state fixture changes guidance', async ({ page }) => {
  await page.goto('/playground?scenario=record-42');
  await ask(page, 'How do I cancel this invoice?', /Select Cancel invoice/);
  const inspection = page.getByRole('region', { name: 'Developer inspection' });
  await expect(inspection).toContainText('Suggested steps');
  await page.getByLabel('Test scenario').selectOption('record-43');
  await ask(page, 'How do I cancel this invoice?', /Paid invoices cannot be cancelled/);
  await expect(inspection).toContainText('unavailable_state');
  await expect(inspection).not.toContainText('Suggested steps');
});
test('invalid scenario does not open chat; config contains no map or denylist', async ({ page, request }) => {
  const r = await request.get('/api/playground/config');
  expect(r.ok()).toBeTruthy();
  const body = await r.json();
  expect(Object.keys(body).sort()).toEqual(['maxCalls','mode','remaining','scenarios']);
  expect(JSON.stringify(body)).not.toContain('CANARY');
  await page.goto('/playground?scenario=invalid');
  await expect(page.getByLabel('Test scenario')).toBeVisible();
  await expect(page.getByPlaceholder('Ask Product Guide...')).toHaveCount(0);
});
