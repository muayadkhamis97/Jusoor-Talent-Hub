import { setupClerkTestingToken } from '@clerk/testing/playwright';
import { expect, test, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { pool } from '@workspace/db';

const runId = randomUUID().replaceAll('-', '').slice(0, 12);
const candidate = {
  email: `candidate+clerk_test_${runId}@example.com`,
  firstName: `Candidate${runId}`,
};
const employer = {
  email: `employer+clerk_test_${runId}@example.com`,
  firstName: `Employer${runId}`,
};
const password = `JusoorE2E-${runId}-SafePass!`;
const candidateProfileName = `Candidate profile ${runId}`;
const jobTitle = `Private workspace opening ${runId}`;
const hiringNote = `INTERNAL-HIRING-NOTE-${runId}`;
const unsavedHiringDraft = `EMPLOYER-UNSAVED-DRAFT-${runId}`;
const createdEmails = [candidate.email, employer.email];
const createdUserIds = new Map<string, string>();

async function fillIfVisible(page: Page, selector: string, value: string) {
  const field = page.locator(selector).first();
  if (await field.isVisible().catch(() => false)) await field.fill(value);
}

async function signUp(page: Page, user: { email: string; firstName: string }) {
  await setupClerkTestingToken({ page });
  await page.goto('/sign-up');

  await fillIfVisible(page, 'input[name="firstName"]', user.firstName);
  await fillIfVisible(page, 'input[name="lastName"]', 'Test');
  await fillIfVisible(page, 'input[name="username"]', `${user.firstName.toLowerCase()}test`);
  await page.locator('input[name="emailAddress"]').fill(user.email);
  await page.locator('input[name="password"]').fill(password);
  const legalCheckbox = page.locator('input[name="legalAccepted"]').first();
  if (await legalCheckbox.isVisible().catch(() => false)) await legalCheckbox.check();

  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  const verificationCode = page.getByRole('textbox', { name: /enter verification code/i });
  await expect(verificationCode).toBeVisible();
  await verificationCode.pressSequentially('424242');
  await expect(page.getByTestId('button-user-menu')).toBeVisible();
}

async function signIn(page: Page, user: { email: string }) {
  await setupClerkTestingToken({ page });
  await page.goto('/sign-in');

  const identifier = page.locator('input[name="identifier"], input[name="emailAddress"]').first();
  await expect(identifier).toBeVisible();
  await identifier.fill(user.email);

  let passwordField = page.locator('input[name="password"]').first();
  if (await passwordField.isVisible().catch(() => false)) {
    await passwordField.fill(password);
  }
  await page.getByRole('button', { name: /continue|sign in/i }).last().click();

  if (!(await passwordField.isVisible().catch(() => false))) {
    passwordField = page.locator('input[name="password"]').first();
    if (await passwordField.isVisible().catch(() => false)) {
      await passwordField.fill(password);
      await page.getByRole('button', { name: /continue|sign in/i }).last().click();
    }
  }

  const codeField = page.getByRole('textbox', { name: /enter verification code/i });
  if (await codeField.isVisible().catch(() => false)) {
    await codeField.pressSequentially('424242');
  }
  await expect(page.getByTestId('button-user-menu')).toBeVisible();
}

async function enroll(page: Page, role: 'candidate' | 'employer') {
  await page.goto('/workspace');
  await expect(page.getByTestId(`option-role-${role}`)).toBeVisible();
  await page.getByTestId(`option-role-${role}`).click();
  await page.getByTestId('button-confirm-role').click();
  await expect(page.getByTestId('text-workspace-greeting')).toBeVisible();
}

async function signOut(page: Page) {
  await page.getByTestId('button-user-menu').click();
  await page.getByTestId('button-sign-out').click();
  await expect(page.getByTestId('link-sign-in')).toBeVisible();
}

async function accountResponse(page: Page) {
  return page.evaluate(async () => {
    const response = await fetch('/api/account', { cache: 'no-store' });
    return { status: response.status, body: await response.json() };
  });
}

async function beginSwitchProbe(
  page: Page,
  { expectedUserId, exceptUserId }: { expectedUserId?: string; exceptUserId?: string },
  forbidden: string[],
) {
  await page.evaluate(
    ({ expectedUserId, exceptUserId, forbidden }) => {
      const leaks: string[] = [];
      let inFlight = false;
      const check = async () => {
        if (inFlight) return;
        inFlight = true;
        try {
          const response = await fetch('/api/account', { cache: 'no-store' });
          if (!response.ok) return;
          const account = await response.json();
          const matchesTarget = expectedUserId
            ? account.userId === expectedUserId
            : account.userId !== exceptUserId;
          if (!matchesTarget) return;

          const rendered = [
            document.body.innerText,
            ...Array.from(document.querySelectorAll('input, textarea')).map(
              (field) => (field as HTMLInputElement).value,
            ),
          ].join('\n');
          for (const marker of forbidden) {
            if (rendered.includes(marker) && !leaks.includes(marker)) leaks.push(marker);
          }
        } finally {
          inFlight = false;
        }
      };
      const observer = new MutationObserver(() => void check());
      observer.observe(document.documentElement, {
        subtree: true,
        childList: true,
        characterData: true,
        attributes: true,
      });
      const timer = window.setInterval(() => void check(), 250);
      (window as Window & { __switchProbe?: { stop: () => string[] } }).__switchProbe = {
        stop: () => {
          observer.disconnect();
          window.clearInterval(timer);
          return leaks;
        },
      };
    },
    { expectedUserId, exceptUserId, forbidden },
  );
}

async function finishSwitchProbe(page: Page) {
  return page.evaluate(() => {
    const windowWithProbe = window as Window & {
      __switchProbe?: { stop: () => string[] };
    };
    return windowWithProbe.__switchProbe?.stop() ?? [];
  });
}

async function deleteCreatedClerkUsers() {
  const secretKey = process.env.CLERK_SECRET_KEY;
  if (!secretKey) throw new Error('CLERK_SECRET_KEY is required to remove temporary development test users.');

  for (const email of createdEmails) {
    const knownUserId = createdUserIds.get(email);
    if (knownUserId) {
      const deleted = await fetch(
        `https://api.clerk.com/v1/users/${encodeURIComponent(knownUserId)}`,
        { method: 'DELETE', headers: { Authorization: `Bearer ${secretKey}` } },
      );
      if (!deleted.ok && deleted.status !== 404) {
        throw new Error(`Clerk test-user cleanup failed with HTTP ${deleted.status}.`);
      }
      continue;
    }

    const listUrl = new URL('https://api.clerk.com/v1/users');
    listUrl.searchParams.append('email_address[]', email);
    const list = await fetch(listUrl, {
      headers: { Authorization: `Bearer ${secretKey}` },
    });
    if (!list.ok) throw new Error(`Clerk test-user cleanup lookup failed with HTTP ${list.status}.`);

    const userList = (await list.json()) as
      | Array<{ id: string }>
      | { data?: Array<{ id: string }> };
    const users = Array.isArray(userList) ? userList : (userList.data ?? []);
    for (const user of users) {
      const deleted = await fetch(`https://api.clerk.com/v1/users/${encodeURIComponent(user.id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${secretKey}` },
      });
      if (!deleted.ok) throw new Error(`Clerk test-user cleanup failed with HTTP ${deleted.status}.`);
    }
  }
}

async function deleteCreatedDatabaseRows() {
  const userIds = [...createdUserIds];
  if (!userIds.length) return;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      `DELETE FROM jusoor_applications
       WHERE talent_id IN (SELECT id FROM jusoor_talents WHERE owner_id=ANY($1::text[]))
          OR job_id IN (SELECT id FROM jusoor_jobs WHERE owner_id=ANY($1::text[]))`,
      [userIds],
    );
    await client.query('DELETE FROM jusoor_talents WHERE owner_id=ANY($1::text[])', [userIds]);
    await client.query('DELETE FROM jusoor_jobs WHERE owner_id=ANY($1::text[])', [userIds]);
    await client.query(
      'DELETE FROM jusoor_role_audit WHERE actor_user_id=ANY($1::text[]) OR target_user_id=ANY($1::text[])',
      [userIds],
    );
    await client.query('DELETE FROM jusoor_activity WHERE owner_id=ANY($1::text[])', [userIds]);
    await client.query('DELETE FROM jusoor_users WHERE clerk_user_id=ANY($1::text[])', [userIds]);
    await client.query('DELETE FROM jusoor_accounts WHERE user_id=ANY($1::text[])', [userIds]);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

test.describe('Clerk browser sign-in and account privacy', () => {
  test('verifies sign-up, enrollment, sign-in, logout, account switching, and private hiring notes', async ({ page }) => {
    try {
      // Candidate sign-up and verification are exercised in the real Clerk component.
      await signUp(page, candidate);
      const candidateAccount = await accountResponse(page);
      expect(candidateAccount.status).toBe(200);
      expect(candidateAccount.body.role).toBeNull();
      const candidateUserId = candidateAccount.body.userId as string;
      expect(candidateUserId).toBeTruthy();
      createdUserIds.set(candidate.email, candidateUserId);

      await enroll(page, 'candidate');
      expect((await accountResponse(page)).body.role).toBe('candidate');
      await page.getByTestId('button-new-profile').click();
      await expect(page.getByTestId('input-name')).toBeVisible();
      await page.getByTestId('input-name').fill(candidateProfileName);
      await page.getByTestId('input-role').fill('Test engineer');
      await page.getByTestId('input-location').fill('Amman');
      await page.getByTestId('button-submit').click();
      await expect(page.getByText(candidateProfileName, { exact: true })).toBeVisible();

      // Candidate-owned profile data must not flash after a different identity signs in.
      await beginSwitchProbe(page, { exceptUserId: candidateUserId }, [candidateProfileName]);
      await signOut(page);
      const anonymous = await accountResponse(page);
      expect(anonymous.status).toBe(401);

      // Employer sign-up and role enrollment use a second isolated Clerk identity.
      await signUp(page, employer);
      const employerAccount = await accountResponse(page);
      expect(employerAccount.status).toBe(200);
      const employerUserId = employerAccount.body.userId as string;
      expect(employerUserId).toBeTruthy();
      expect(employerUserId).not.toBe(candidateUserId);
      createdUserIds.set(employer.email, employerUserId);
      await enroll(page, 'employer');
      expect((await accountResponse(page)).body.role).toBe('employer');
      expect(await finishSwitchProbe(page)).toEqual([]);

      await page.getByTestId('button-new-job').click();
      await expect(page.getByTestId('input-title')).toBeVisible();
      await page.getByTestId('input-title').fill(jobTitle);
      await page.getByTestId('input-company').fill(`Test company ${runId}`);
      await page.getByTestId('input-job-location').fill('Amman');
      await page.getByTestId('input-description').fill(`Development-only browser test opening ${runId}.`);
      await page.getByTestId('button-submit').click();
      await expect(page.getByText(jobTitle, { exact: true })).toBeVisible();
      await signOut(page);
      expect((await accountResponse(page)).status).toBe(401);

      // Candidate sign-in after the employer session must not restore its workspace.
      await beginSwitchProbe(page, { expectedUserId: candidateUserId }, [jobTitle]);
      await signIn(page, candidate);
      await page.goto('/workspace');
      await expect(page.getByTestId('text-workspace-greeting')).toBeVisible();
      await expect(page.getByText(jobTitle, { exact: true })).toHaveCount(0);
      await expect(page.getByTestId('button-new-job')).toHaveCount(0);
      expect(await finishSwitchProbe(page)).toEqual([]);

      await page.goto('/jobs');
      await page.getByRole('link', { name: jobTitle }).click();
      await page.getByTestId('button-apply').click();
      await expect(page.getByTestId('input-notes')).toBeVisible();
      await page.getByTestId(/^option-talent-/).first().click();
      await page.getByTestId('input-notes').fill(`Candidate cover note ${runId}`);
      await page.getByTestId('button-submit').click();
      await expect(page.getByText('Application sent', { exact: true })).toBeVisible();
      await signOut(page);

      // Re-enter the employer account through the real sign-in form.
      await signIn(page, employer);
      await page.goto('/workspace');
      await expect(page.getByTestId('text-workspace-greeting')).toBeVisible();

      const employerApps = page.locator('[data-testid^="card-application-"]');
      await expect(employerApps.first()).toBeVisible();
      const reviewerCard = employerApps.first();
      const notesField = reviewerCard.locator('textarea[data-testid^="input-app-notes-"]');
      await expect(notesField).toBeVisible();
      await notesField.fill(hiringNote);
      await reviewerCard.getByRole('button', { name: 'Save notes' }).click();
      await expect(reviewerCard.getByTestId(/^status-save-/)).toContainText('Saved');
      const employerApplicationResponse = await page.evaluate(async () => {
        const response = await fetch('/api/applications', { cache: 'no-store' });
        return { status: response.status, body: await response.json() };
      });
      expect(employerApplicationResponse.status).toBe(200);
      expect(JSON.stringify(employerApplicationResponse.body)).toContain(hiringNote);

      // Save one private note, leave another unsaved, then verify neither crosses to the candidate.
      await notesField.fill(unsavedHiringDraft);
      await signOut(page);
      expect((await accountResponse(page)).status).toBe(401);
      await beginSwitchProbe(page, { expectedUserId: candidateUserId }, [hiringNote, unsavedHiringDraft]);
      await signIn(page, candidate);
      await page.goto('/workspace');
      await expect(page.getByTestId('text-workspace-greeting')).toBeVisible();
      const candidateApplications = page.locator('[data-testid^="card-application-"]');
      await expect(candidateApplications.first()).toBeVisible();
      await expect(page.getByText(hiringNote, { exact: false })).toHaveCount(0);
      await expect(page.getByText(unsavedHiringDraft, { exact: false })).toHaveCount(0);
      await expect(page.locator('textarea[data-testid^="input-app-notes-"]')).toHaveCount(0);
      await expect(page.getByText('Internal notes · hidden from the candidate', { exact: true })).toHaveCount(0);
      const candidateApplicationResponse = await page.evaluate(async () => {
        const response = await fetch('/api/applications', { cache: 'no-store' });
        return { status: response.status, body: await response.json() };
      });
      expect(candidateApplicationResponse.status).toBe(200);
      expect(JSON.stringify(candidateApplicationResponse.body)).not.toContain(hiringNote);
      expect(JSON.stringify(candidateApplicationResponse.body)).not.toContain(unsavedHiringDraft);
      expect(await finishSwitchProbe(page)).toEqual([]);
    } finally {
      try {
        await deleteCreatedDatabaseRows();
      } finally {
        try {
          await deleteCreatedClerkUsers();
        } finally {
          await pool.end();
        }
      }
    }
  });
});
