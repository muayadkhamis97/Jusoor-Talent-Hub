import { setupClerkTestingToken } from '@clerk/testing/playwright';
import { expect, test } from '@playwright/test';

test('the signed-out employer path opens employer registration directly', async ({ page }) => {
  await setupClerkTestingToken({ page });
  await page.goto('/agency');

  await expect(page).toHaveURL(/\/sign-up\?role=employer$/);
  await expect(page.locator('input[name="emailAddress"]')).toBeVisible();
  await expect(page.getByText("I'm hiring", { exact: true })).toHaveCount(0);
});
