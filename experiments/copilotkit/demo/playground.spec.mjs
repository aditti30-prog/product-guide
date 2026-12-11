import { test,expect } from '@playwright/test';
test('approved-map playground works through actual CopilotKit popup and isolates scenario context',async({page,request})=>{
  const config=await request.get('/api/playground/config');
  expect(config.ok()).toBeTruthy();
  expect(JSON.stringify(await config.json())).not.toContain('CANARY');
  await page.goto('/playground');
  await expect(page.getByRole('heading',{name:'Test your product guide'})).toBeVisible();
  await expect(page.getByText(/Offline scripted/)).toBeVisible();
  const ask=async(question)=>{
    const input=page.getByPlaceholder('Ask Product Guide...');
    await expect(input).toBeVisible();await input.fill(question);await input.press('Enter');
    await expect(page.getByTestId('guide-status')).toBeVisible({timeout:25000});
  };
  await ask('What does overdue mean?');
  await expect(page.getByTestId('guide-status')).toHaveText('answered');
  await expect(page.getByText(/kb-invoice-overdue/).first()).toBeVisible();
  await expect(page.getByTestId('history-count')).toHaveText('0');
  await ask('What about a reminder?');
  await expect(page.getByTestId('history-count')).toHaveText('1');
  await page.getByLabel('Synthetic scenario').selectOption('paid');
  await expect(page.getByText('/invoices/43/edit',{exact:true})).toBeVisible();
  await expect(page.getByTestId('guide-status')).toHaveCount(0);
  await ask('How do I cancel this invoice?');
  // Offline fake picks a retrieved fact; this test checks transport and scenario controls, not real-model quality.
  await expect(page.getByRole('heading',{name:'Validation decisions'})).toBeVisible();
  await expect(page.getByTestId('history-count')).toHaveText('0');
  await page.getByRole('button',{name:'New conversation'}).click();
  await expect(page.getByTestId('guide-status')).toHaveCount(0);
  await ask('What does overdue mean?');
  await expect(page.getByTestId('history-count')).toHaveText('0');
});
