import { test, expect } from '@playwright/test';

async function ask(page, question) {
  await page.goto('/');
  const input = page.getByPlaceholder('Ask Product Guide...');
  await expect(input).toBeVisible();
  await input.fill(question);
  await input.press('Enter');
}
test('Sonnet returns grounded overdue explanation through actual CopilotKit popup', async ({ page }) => {
  await ask(page, 'What does overdue mean for an invoice?');
  await expect(page.getByText(/due date.{0,100}(passed|past)|past.{0,40}due date/i).last()).toBeVisible({ timeout: 35000 });
  await expect(page.getByText(/not paid|unpaid|hasn.t been paid|not been paid|remains outstanding/i).last()).toBeVisible();
  await page.screenshot({ path: 'test-results/live-faq.png', fullPage: true });
});
test('Sonnet respects Basic plan and member role', async ({ page }) => {
  await ask(page, 'Can I make an invoice recurring on my current plan?');
  await expect(page.getByText(/Pro plan/i).last()).toBeVisible({ timeout: 35000 });
  await expect(page.getByRole('button', { name: /Show me where: Make recurring/i })).toHaveCount(0);
  await page.screenshot({ path: 'test-results/live-restriction.png', fullPage: true });
});
