import { setupClerkTestingToken } from '@clerk/testing/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { pool } from '@workspace/db';

const runId = randomUUID().replaceAll('-', '').slice(0, 12);
const candidate = {
  email: `candidate+clerk_test_${runId}@example.com`,
  firstName: `Candidate${runId}`,
};
const secondCandidate = {
  email: `second_candidate+clerk_test_${runId}@example.com`,
  firstName: `SecondCandidate${runId}`,
};
const employer = {
  email: `employer+clerk_test_${runId}@example.com`,
  firstName: `Employer${runId}`,
};
const secondEmployer = {
  email: `second_employer+clerk_test_${runId}@example.com`,
  firstName: `SecondEmployer${runId}`,
};
const accessAdmin = {
  email: `access_admin+clerk_test_${runId}@example.com`,
  firstName: `AccessAdmin${runId}`,
};
const accessEmployer = {
  email: `access_employer+clerk_test_${runId}@example.com`,
  firstName: `AccessEmployer${runId}`,
};
const password = `JusoorE2E-${runId}-SafePass!`;
const candidateProfileName = `Candidate profile ${runId}`;
const secondCandidateProfileName = `Second candidate profile ${runId}`;
const jobTitle = `Private workspace opening ${runId}`;
const secondJobTitle = `Second private opening ${runId}`;
const hiringNote = `INTERNAL-HIRING-NOTE-${runId}`;
const unsavedHiringDraft = `EMPLOYER-UNSAVED-DRAFT-${runId}`;
const secondHiringNote = `SECOND-EMPLOYER-INTERNAL-NOTE-${runId}`;
const secondUnsavedHiringDraft = `SECOND-EMPLOYER-UNSAVED-DRAFT-${runId}`;
const adminInviteEmail = `invited_admin+clerk_test_${runId}@example.com`;
const createdEmails = [
  candidate.email, secondCandidate.email, employer.email, secondEmployer.email,
  accessAdmin.email, accessEmployer.email, adminInviteEmail,
];
const createdUserIds = new Map<string, string>();

async function fillIfVisible(page: Page, selector: string, value: string) {
  const field = page.locator(selector).first();
  if (await field.isVisible().catch(() => false)) await field.fill(value);
}

async function completeSignUp(page: Page, user: { email: string; firstName: string }) {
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

async function signUpFromTalent(page: Page, user: { email: string; firstName: string }) {
  await setupClerkTestingToken({ page });
  await page.goto('/talent');
  await page.getByTestId('link-gate-sign-up').click();
  await expect(page).toHaveURL(/\/sign-up\?role=candidate$/);
  await completeSignUp(page, user);
  await expect(page.getByTestId('text-workspace-greeting')).toBeVisible();
}

async function signUpFromEmployer(page: Page, user: { email: string; firstName: string }) {
  await setupClerkTestingToken({ page });
  await page.goto('/');
  await page.getByTestId('link-nav-employer').click();
  await expect(page).toHaveURL(/\/sign-up\?role=employer$/);
  await completeSignUp(page, user);
  await expect(page).toHaveURL(/\/workspace$/);
  await expect(page.getByTestId('text-workspace-greeting')).toBeVisible();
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

async function createJob(page: Page, title: string, company: string) {
  await page.getByTestId('button-new-job').click();
  await expect(page.getByTestId('input-title')).toBeVisible();
  await page.getByTestId('input-title').fill(title);
  await page.getByTestId('input-company').fill(company);
  await page.getByTestId('input-job-location').fill('Amman');
  await page.getByTestId('input-description').fill(`Development-only browser test opening ${runId}.`);
  await page.getByTestId('button-submit').click();
  await expect(page.getByText(title, { exact: true })).toBeVisible();
  const account = await accountResponse(page);
  expect(account.status).toBe(200);
  const approved = await pool.query(
    `UPDATE jusoor_jobs SET approval_status='approved'
     WHERE owner_id=$1 AND title=$2 AND company=$3 AND approval_status='pending'
     RETURNING id`,
    [account.body.userId, title, company],
  );
  expect(approved.rowCount).toBe(1);
}

async function createTalentProfile(page: Page, name: string) {
  await page.getByTestId('button-new-profile').click();
  await expect(page.getByTestId('input-name')).toBeVisible();
  await page.getByTestId('input-name').fill(name);
  await page.getByTestId('input-role').fill('Test engineer');
  await page.getByTestId('input-location').fill('Amman');
  await page.getByTestId('button-submit').click();
  await expect(page.getByText(name, { exact: true })).toBeVisible();
  const account = await accountResponse(page);
  expect(account.status).toBe(200);
  const approved = await pool.query(
    `UPDATE jusoor_talents SET approval_status='approved'
     WHERE owner_id=$1 AND name=$2 AND approval_status='pending'
     RETURNING id`,
    [account.body.userId, name],
  );
  expect(approved.rowCount).toBe(1);
}

async function signOut(page: Page) {
  await page.getByTestId('button-user-menu').click();
  await page.getByTestId('button-sign-out').click();
  await expect(page.getByTestId('link-sign-in')).toBeVisible();
}

async function approveApplication(page: Page, talentName: string, jobTitle: string) {
  const account = await accountResponse(page);
  expect(account.status).toBe(200);
  const approved = await pool.query(
    `UPDATE jusoor_applications a SET approval_status='approved'
     FROM jusoor_talents t, jusoor_jobs j
     WHERE a.talent_id=t.id AND a.job_id=j.id
       AND t.owner_id=$1 AND t.name=$2 AND j.title=$3 AND a.approval_status='pending'
     RETURNING a.id`,
    [account.body.userId, talentName, jobTitle],
  );
  expect(approved.rowCount).toBe(1);
}

async function accountResponse(page: Page) {
  return page.evaluate(async () => {
    const response = await fetch('/api/account', { cache: 'no-store' });
    return { status: response.status, body: await response.json() };
  });
}

async function expectControlWithinViewport(locator: Locator) {
  await expect(locator).toBeVisible();
  const bounds = await locator.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, viewportWidth: window.innerWidth };
  });
  expect(bounds.left).toBeGreaterThanOrEqual(0);
  expect(bounds.right).toBeLessThanOrEqual(bounds.viewportWidth);
  expect(bounds.bottom).toBeGreaterThan(bounds.top);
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
  const userIds = [...createdUserIds.values()];
  const client = await pool.connect();
  try {
    const pendingInvites = await client.query(
      `SELECT clerk_invitation_id FROM jusoor_invitations
       WHERE email=ANY($1::text[]) AND status='pending'`,
      [createdEmails],
    );
    const secretKey = process.env.CLERK_SECRET_KEY;
    for (const invitation of pendingInvites.rows) {
      if (!secretKey) throw new Error('CLERK_SECRET_KEY is required to remove temporary development invitations.');
      const revoked = await fetch(
        `https://api.clerk.com/v1/invitations/${encodeURIComponent(invitation.clerk_invitation_id)}/revoke`,
        { method: 'POST', headers: { Authorization: `Bearer ${secretKey}` } },
      );
      if (!revoked.ok && revoked.status !== 404) {
        throw new Error(`Clerk test-invitation cleanup failed with HTTP ${revoked.status}.`);
      }
    }
    await client.query('BEGIN');
    await client.query('DELETE FROM jusoor_invitations WHERE email=ANY($1::text[])', [createdEmails]);
    if (!userIds.length) {
      await client.query('COMMIT');
      return;
    }
    await client.query('DELETE FROM jusoor_admin_grants WHERE user_id=ANY($1::text[])', [userIds]);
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
      // The Talent entry path enrolls the user directly as a candidate after Clerk verification.
      await signUpFromTalent(page, candidate);
      const candidateAccount = await accountResponse(page);
      expect(candidateAccount.status).toBe(200);
      expect(candidateAccount.body.role).toBe('candidate');
      const candidateUserId = candidateAccount.body.userId as string;
      expect(candidateUserId).toBeTruthy();
      createdUserIds.set(candidate.email, candidateUserId);

      await expect(page.getByTestId('option-role-employer')).toHaveCount(0);
      await createTalentProfile(page, candidateProfileName);

      // Candidate-owned profile data must not flash after a different identity signs in.
      await beginSwitchProbe(page, { exceptUserId: candidateUserId }, [candidateProfileName]);
      await signOut(page);
      const anonymous = await accountResponse(page);
      expect(anonymous.status).toBe(401);

      // Two employers get separate accounts and create jobs they alone own.
      await signUpFromEmployer(page, employer);
      const employerAccount = await accountResponse(page);
      expect(employerAccount.status).toBe(200);
      const employerUserId = employerAccount.body.userId as string;
      expect(employerUserId).toBeTruthy();
      expect(employerUserId).not.toBe(candidateUserId);
      expect(employerAccount.body.role).toBe('employer');
      createdUserIds.set(employer.email, employerUserId);
      await expect(page.getByTestId('option-role-candidate')).toHaveCount(0);
      expect(await finishSwitchProbe(page)).toEqual([]);

      await createJob(page, jobTitle, `First test company ${runId}`);
      await signOut(page);
      expect((await accountResponse(page)).status).toBe(401);

      await signUpFromEmployer(page, secondEmployer);
      const secondEmployerAccount = await accountResponse(page);
      expect(secondEmployerAccount.status).toBe(200);
      const secondEmployerUserId = secondEmployerAccount.body.userId as string;
      expect(secondEmployerUserId).toBeTruthy();
      expect(secondEmployerUserId).not.toBe(candidateUserId);
      expect(secondEmployerUserId).not.toBe(employerUserId);
      expect(secondEmployerAccount.body.role).toBe('employer');
      createdUserIds.set(secondEmployer.email, secondEmployerUserId);
      await expect(page.getByTestId('option-role-candidate')).toHaveCount(0);
      await createJob(page, secondJobTitle, `Second test company ${runId}`);
      await signOut(page);
      expect((await accountResponse(page)).status).toBe(401);

      // Each employer receives an application from a different candidate.
      await beginSwitchProbe(page, { expectedUserId: candidateUserId }, [jobTitle, secondJobTitle]);
      await signIn(page, candidate);
      await page.goto('/jobs');
      await page.getByRole('link', { name: jobTitle }).click();
      await page.getByTestId('button-apply').click();
      await expect(page.getByTestId('input-notes')).toBeVisible();
      await page.getByTestId(/^option-talent-/).first().click();
      await page.getByTestId('input-notes').fill(`Candidate cover note ${runId}`);
      await page.getByTestId('button-submit').click();
      await expect(page.getByText('Application sent', { exact: true })).toBeVisible();
      await approveApplication(page, candidateProfileName, jobTitle);
      expect(await finishSwitchProbe(page)).toEqual([]);
      await signOut(page);

      await signUpFromTalent(page, secondCandidate);
      const secondCandidateAccount = await accountResponse(page);
      expect(secondCandidateAccount.status).toBe(200);
      const secondCandidateUserId = secondCandidateAccount.body.userId as string;
      expect(secondCandidateUserId).toBeTruthy();
      expect(secondCandidateUserId).not.toBe(candidateUserId);
      createdUserIds.set(secondCandidate.email, secondCandidateUserId);
      await createTalentProfile(page, secondCandidateProfileName);
      await page.goto('/jobs');
      await page.getByRole('link', { name: secondJobTitle }).click();
      await page.getByTestId('button-apply').click();
      await expect(page.getByTestId('input-notes')).toBeVisible();
      await page.getByTestId(/^option-talent-/).first().click();
      await page.getByTestId('input-notes').fill(`Second candidate cover note ${runId}`);
      await page.getByTestId('button-submit').click();
      await expect(page.getByText('Application sent', { exact: true })).toBeVisible();
      await approveApplication(page, secondCandidateProfileName, secondJobTitle);
      await signOut(page);

      // Employer one sees only its application and can save private notes.
      await signIn(page, employer);
      await page.goto('/workspace');
      await expect(page.getByTestId('text-workspace-greeting')).toBeVisible();
      await expect(page.locator('[data-testid^="row-my-job-"]').filter({ hasText: jobTitle })).toBeVisible();
      await expect(page.getByText(secondJobTitle, { exact: true })).toHaveCount(0);

      const employerApps = page.locator('[data-testid^="card-application-"]');
      await expect(employerApps.first()).toBeVisible();
      await expect(employerApps).toHaveCount(1);
      const reviewerCard = employerApps.first();
      await expect(reviewerCard.getByText(jobTitle, { exact: true })).toBeVisible();
      await expect(reviewerCard.getByText(candidateProfileName, { exact: true })).toBeVisible();
      await expect(reviewerCard.getByText(secondCandidateProfileName, { exact: true })).toHaveCount(0);
      await expect(reviewerCard.getByText(secondJobTitle, { exact: true })).toHaveCount(0);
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
      expect(employerApplicationResponse.body).toHaveLength(1);
      expect(employerApplicationResponse.body[0].jobTitle).toBe(jobTitle);
      expect(employerApplicationResponse.body[0].talentName).toBe(candidateProfileName);
      expect(employerApplicationResponse.body[0].notes).toBe(hiringNote);
      expect(JSON.stringify(employerApplicationResponse.body)).not.toContain(secondJobTitle);
      expect(JSON.stringify(employerApplicationResponse.body)).not.toContain(secondCandidateProfileName);
      expect(JSON.stringify(employerApplicationResponse.body)).not.toContain(secondHiringNote);

      // Leave an unsaved draft, then verify neither saved nor unsaved content crosses employers.
      await notesField.fill(unsavedHiringDraft);
      await signOut(page);
      expect((await accountResponse(page)).status).toBe(401);
      await beginSwitchProbe(page, { expectedUserId: secondEmployerUserId }, [
        jobTitle, candidateProfileName, hiringNote, unsavedHiringDraft,
      ]);
      await signIn(page, secondEmployer);
      await page.goto('/workspace');
      await expect(page.getByTestId('text-workspace-greeting')).toBeVisible();
      await expect(page.locator('[data-testid^="row-my-job-"]').filter({ hasText: secondJobTitle })).toBeVisible();
      await expect(page.getByText(jobTitle, { exact: true })).toHaveCount(0);
      await expect(page.getByText(hiringNote, { exact: false })).toHaveCount(0);
      await expect(page.getByText(unsavedHiringDraft, { exact: false })).toHaveCount(0);
      const secondEmployerApps = page.locator('[data-testid^="card-application-"]');
      await expect(secondEmployerApps).toHaveCount(1);
      const secondReviewerCard = secondEmployerApps.first();
      await expect(secondReviewerCard.getByText(secondJobTitle, { exact: true })).toBeVisible();
      await expect(secondReviewerCard.getByText(secondCandidateProfileName, { exact: true })).toBeVisible();
      await expect(secondReviewerCard.getByText(candidateProfileName, { exact: true })).toHaveCount(0);
      const secondNotesField = secondReviewerCard.locator('textarea[data-testid^="input-app-notes-"]');
      await expect(secondNotesField).toBeVisible();
      await expect(secondNotesField).toHaveValue('');
      const secondEmployerApplicationResponse = await page.evaluate(async () => {
        const response = await fetch('/api/applications', { cache: 'no-store' });
        return { status: response.status, body: await response.json() };
      });
      expect(secondEmployerApplicationResponse.status).toBe(200);
      expect(secondEmployerApplicationResponse.body).toHaveLength(1);
      expect(secondEmployerApplicationResponse.body[0].jobTitle).toBe(secondJobTitle);
      expect(secondEmployerApplicationResponse.body[0].talentName).toBe(secondCandidateProfileName);
      expect(JSON.stringify(secondEmployerApplicationResponse.body)).not.toContain(jobTitle);
      expect(JSON.stringify(secondEmployerApplicationResponse.body)).not.toContain(candidateProfileName);
      expect(JSON.stringify(secondEmployerApplicationResponse.body)).not.toContain(hiringNote);
      expect(JSON.stringify(secondEmployerApplicationResponse.body)).not.toContain(unsavedHiringDraft);
      const secondEmployerApplicationId = secondEmployerApplicationResponse.body[0].id as number;
      await secondReviewerCard.getByTestId(`button-stage-${secondEmployerApplicationId}-interview`).click();
      await secondNotesField.fill(secondHiringNote);
      await secondReviewerCard.getByRole('button', { name: 'Save notes' }).click();
      await expect(secondReviewerCard.getByTestId(/^status-save-/)).toContainText('Saved');
      const savedSecondEmployerApplicationResponse = await page.evaluate(async () => {
        const response = await fetch('/api/applications', { cache: 'no-store' });
        return { status: response.status, body: await response.json() };
      });
      expect(savedSecondEmployerApplicationResponse.status).toBe(200);
      expect(savedSecondEmployerApplicationResponse.body[0].stage).toBe('Interview');
      expect(savedSecondEmployerApplicationResponse.body[0].notes).toBe(secondHiringNote);
      await secondNotesField.fill(secondUnsavedHiringDraft);
      await signOut(page);

      // Returning to employer one must restore only its saved note, never employer two's state.
      await beginSwitchProbe(page, { expectedUserId: employerUserId }, [
        secondJobTitle, secondCandidateProfileName, secondHiringNote, secondUnsavedHiringDraft,
      ]);
      await signIn(page, employer);
      await page.goto('/workspace');
      await expect(page.getByTestId('text-workspace-greeting')).toBeVisible();
      const crossEmployerPatch = await page.evaluate(
        async ({ applicationId, notes }) => {
          const response = await fetch(`/api/applications/${applicationId}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ stage: 'Rejected', notes }),
          });
          return { status: response.status };
        },
        { applicationId: secondEmployerApplicationId, notes: `UNAUTHORIZED-EDIT-${runId}` },
      );
      expect(crossEmployerPatch.status).toBe(404);
      const unchangedApplication = await pool.query<{ stage: string; notes: string }>(
        'SELECT stage, notes FROM jusoor_applications WHERE id=$1',
        [secondEmployerApplicationId],
      );
      expect(unchangedApplication.rows).toEqual([{ stage: 'Interview', notes: secondHiringNote }]);
      await expect(page.locator('[data-testid^="row-my-job-"]').filter({ hasText: jobTitle })).toBeVisible();
      await expect(page.getByText(secondJobTitle, { exact: true })).toHaveCount(0);
      const returningEmployerApps = page.locator('[data-testid^="card-application-"]');
      await expect(returningEmployerApps).toHaveCount(1);
      const returningEmployerCard = returningEmployerApps.first();
      const returningNotesField = returningEmployerCard.locator('textarea[data-testid^="input-app-notes-"]');
      await expect(returningNotesField).toHaveValue(hiringNote);
      await expect(page.getByText(unsavedHiringDraft, { exact: false })).toHaveCount(0);
      const returningEmployerResponse = await page.evaluate(async () => {
        const response = await fetch('/api/applications', { cache: 'no-store' });
        return { status: response.status, body: await response.json() };
      });
      expect(returningEmployerResponse.status).toBe(200);
      expect(returningEmployerResponse.body).toHaveLength(1);
      expect(returningEmployerResponse.body[0].jobTitle).toBe(jobTitle);
      expect(returningEmployerResponse.body[0].notes).toBe(hiringNote);
      expect(JSON.stringify(returningEmployerResponse.body)).not.toContain(secondJobTitle);
      expect(JSON.stringify(returningEmployerResponse.body)).not.toContain(secondHiringNote);
      expect(JSON.stringify(returningEmployerResponse.body)).not.toContain(secondUnsavedHiringDraft);
      expect(await finishSwitchProbe(page)).toEqual([]);

      // The first candidate sees only their application, never internal notes or drafts.
      await signOut(page);
      await beginSwitchProbe(page, { expectedUserId: candidateUserId }, [
        hiringNote, unsavedHiringDraft, secondHiringNote, secondUnsavedHiringDraft,
      ]);
      await signIn(page, candidate);
      await page.goto('/workspace');
      await expect(page.getByTestId('text-workspace-greeting')).toBeVisible();
      const candidateApplications = page.locator('[data-testid^="card-application-"]');
      await expect(candidateApplications).toHaveCount(1);
      await expect(candidateApplications.first().getByText(jobTitle, { exact: true })).toBeVisible();
      await expect(page.getByText(hiringNote, { exact: false })).toHaveCount(0);
      await expect(page.getByText(unsavedHiringDraft, { exact: false })).toHaveCount(0);
      await expect(page.getByText(secondHiringNote, { exact: false })).toHaveCount(0);
      await expect(page.getByText(secondUnsavedHiringDraft, { exact: false })).toHaveCount(0);
      await expect(page.locator('textarea[data-testid^="input-app-notes-"]')).toHaveCount(0);
      await expect(page.getByText('Internal notes · hidden from the candidate', { exact: true })).toHaveCount(0);
      const candidateApplicationResponse = await page.evaluate(async () => {
        const response = await fetch('/api/applications', { cache: 'no-store' });
        return { status: response.status, body: await response.json() };
      });
      expect(candidateApplicationResponse.status).toBe(200);
      expect(candidateApplicationResponse.body).toHaveLength(1);
      expect(candidateApplicationResponse.body[0].jobTitle).toBe(jobTitle);
      expect(JSON.stringify(candidateApplicationResponse.body)).not.toContain(hiringNote);
      expect(JSON.stringify(candidateApplicationResponse.body)).not.toContain(unsavedHiringDraft);
      expect(JSON.stringify(candidateApplicationResponse.body)).not.toContain(secondHiringNote);
      expect(JSON.stringify(candidateApplicationResponse.body)).not.toContain(secondUnsavedHiringDraft);
      expect(await finishSwitchProbe(page)).toEqual([]);

      await signOut(page);
      await beginSwitchProbe(page, { expectedUserId: secondCandidateUserId }, [
        hiringNote, unsavedHiringDraft, secondHiringNote, secondUnsavedHiringDraft,
      ]);
      await signIn(page, secondCandidate);
      await page.goto('/workspace');
      await expect(page.getByTestId('text-workspace-greeting')).toBeVisible();
      const secondCandidateApplications = page.locator('[data-testid^="card-application-"]');
      await expect(secondCandidateApplications).toHaveCount(1);
      await expect(secondCandidateApplications.first().getByText(secondJobTitle, { exact: true })).toBeVisible();
      await expect(page.getByText(hiringNote, { exact: false })).toHaveCount(0);
      await expect(page.getByText(unsavedHiringDraft, { exact: false })).toHaveCount(0);
      await expect(page.getByText(secondHiringNote, { exact: false })).toHaveCount(0);
      await expect(page.getByText(secondUnsavedHiringDraft, { exact: false })).toHaveCount(0);
      await expect(page.locator('textarea[data-testid^="input-app-notes-"]')).toHaveCount(0);
      const secondCandidateApplicationResponse = await page.evaluate(async () => {
        const response = await fetch('/api/applications', { cache: 'no-store' });
        return { status: response.status, body: await response.json() };
      });
      expect(secondCandidateApplicationResponse.status).toBe(200);
      expect(secondCandidateApplicationResponse.body).toHaveLength(1);
      expect(secondCandidateApplicationResponse.body[0].jobTitle).toBe(secondJobTitle);
      expect(JSON.stringify(secondCandidateApplicationResponse.body)).not.toContain(hiringNote);
      expect(JSON.stringify(secondCandidateApplicationResponse.body)).not.toContain(unsavedHiringDraft);
      expect(JSON.stringify(secondCandidateApplicationResponse.body)).not.toContain(secondHiringNote);
      expect(JSON.stringify(secondCandidateApplicationResponse.body)).not.toContain(secondUnsavedHiringDraft);
      expect(await finishSwitchProbe(page)).toEqual([]);
    } finally {
      try {
        await deleteCreatedDatabaseRows();
      } finally {
        await deleteCreatedClerkUsers();
      }
    }
  });

  test('lets trusted admins manage access while restricting candidate and employer accounts', async ({ page }) => {
    try {
      await signUpFromTalent(page, accessAdmin);
      const adminAccount = await accountResponse(page);
      expect(adminAccount.status).toBe(200);
      expect(adminAccount.body.role).toBe('candidate');
      const adminUserId = adminAccount.body.userId as string;
      createdUserIds.set(accessAdmin.email, adminUserId);

      await page.goto('/admin');
      await expect(page).toHaveURL(/\/workspace$/);
      await expect(page.getByTestId('input-admin-invite-email')).toHaveCount(0);
      const candidateAdminResponse = await page.evaluate(async () => {
        const response = await fetch('/api/admin/overview', { cache: 'no-store' });
        return { status: response.status, body: await response.text() };
      });
      expect(candidateAdminResponse.status).toBe(403);

      await signOut(page);
      await signUpFromEmployer(page, accessEmployer);
      const employerAccount = await accountResponse(page);
      expect(employerAccount.status).toBe(200);
      expect(employerAccount.body.role).toBe('employer');
      const employerUserId = employerAccount.body.userId as string;
      createdUserIds.set(accessEmployer.email, employerUserId);

      await page.goto('/admin');
      await expect(page).toHaveURL(/\/workspace$/);
      await expect(page.getByTestId('input-admin-invite-email')).toHaveCount(0);
      const employerAdminResponse = await page.evaluate(async () => {
        const response = await fetch('/api/admin/overview', { cache: 'no-store' });
        return { status: response.status, body: await response.text() };
      });
      expect(employerAdminResponse.status).toBe(403);

      // Give the test actor an explicit, trusted admin grant before signing in again.
      await pool.query("UPDATE jusoor_users SET role='admin',is_active=true WHERE clerk_user_id=$1", [adminUserId]);
      await pool.query(
        'INSERT INTO jusoor_admin_grants(user_id) VALUES ($1) ON CONFLICT DO NOTHING',
        [adminUserId],
      );
      await signOut(page);
      await signIn(page, accessAdmin);
      await page.reload();
      const signedInAdminAccount = await accountResponse(page);
      expect(signedInAdminAccount.status).toBe(200);
      expect(signedInAdminAccount.body.role).toBe('admin');
      await page.setViewportSize({ width: 360, height: 800 });
      await page.goto('/admin');
      await expect(page.getByTestId('input-admin-invite-email')).toBeVisible();
      await expect(page.getByRole('heading', { name: 'Platform accounts' })).toBeVisible();
      const adminOverview = await page.evaluate(async () => {
        const response = await fetch('/api/admin/overview', { cache: 'no-store' });
        return { status: response.status, body: await response.json() };
      });
      expect(adminOverview.status).toBe(200);

      let recruiterMode = {
        hasConfiguredOwner: true,
        canManageRecruiters: false,
        recruiterTarget: true,
      };
      await page.route('**/api/admin/overview', async (route) => {
        const body = JSON.parse(JSON.stringify(adminOverview.body));
        body.hasConfiguredOwner = recruiterMode.hasConfiguredOwner;
        body.canManageRecruiters = recruiterMode.canManageRecruiters;
        if (recruiterMode.recruiterTarget) {
          const target = body.accounts.find((account: { userId: string }) => account.userId === employerUserId);
          if (target) target.role = 'recruiter';
        }
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
      });
      await page.route('**/api/admin/role-changes*', (route) => route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ roleChanges: [], page: 1, pageSize: 20, total: 0, totalPages: 0 }),
      }));

      // A configured owner reserves recruiter access; the signed-in non-owner sees no control.
      await page.reload();
      await expect(page.getByText('The configured owner controls recruiter access.', { exact: false })).toBeVisible();
      await expect(page.getByText('Recruiter access is owner-managed', { exact: true })).toBeVisible();
      await expect(page.getByTestId(`select-account-role-${employerUserId}`)).toHaveCount(0);
      await expect(page.getByRole('heading', { name: 'Role change history' })).toHaveCount(0);

      // Without an owner, active admins can manage recruiters and see the admin audit trail.
      recruiterMode = { hasConfiguredOwner: false, canManageRecruiters: true, recruiterTarget: true };
      await page.reload();
      const recruiterSelect = page.getByTestId(`select-account-role-${employerUserId}`);
      await expect(page.getByText('With no configured owner', { exact: false })).toBeVisible();
      await expect(recruiterSelect).toBeVisible();
      await expect(recruiterSelect.locator('option[value="recruiter"]')).toHaveCount(1);
      await expect(page.getByText('Admin audit trail', { exact: true })).toBeVisible();

      // The configured owner's view also exposes recruiter controls and labels its audit trail.
      recruiterMode = { hasConfiguredOwner: true, canManageRecruiters: true, recruiterTarget: true };
      await page.reload();
      await expect(page.getByTestId(`select-account-role-${employerUserId}`)).toBeVisible();
      await expect(page.getByText('Owner audit trail', { exact: true })).toBeVisible();

      await page.unroute('**/api/admin/role-changes*');
      const allStaffRows = Array.from({ length: 20 }, (_, index) => ({
        actorUserId: adminUserId,
        targetUserId: employerUserId,
        fromRole: 'employer',
        toRole: 'admin',
        changedAt: new Date(Date.UTC(2026, 0, 1, 0, 0, index)).toISOString(),
      }));
      const historyRequests: URL[] = [];
      await page.route('**/api/admin/role-changes*', async (route) => {
        const requestUrl = new URL(route.request().url());
        historyRequests.push(requestUrl);
        const pageNumber = Number(requestUrl.searchParams.get('page') ?? 1);
        const staffUserId = requestUrl.searchParams.get('staffUserId');
        const filtered = staffUserId === adminUserId;
        const roleChanges = allStaffRows;
        const total = filtered ? 21 : 41;
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            roleChanges,
            page: pageNumber,
            pageSize: 20,
            total,
            totalPages: Math.ceil(total / 20),
          }),
        });
      });
      await page.reload();

      const historyPage = page.locator('span[aria-live="polite"]');
      await expect(historyPage).toHaveText('Page 1 of 3');
      await page.getByRole('button', { name: 'Next page' }).click();
      await expect(historyPage).toHaveText('Page 2 of 3');
      await expect(page.getByText('Showing 21–40 of 41', { exact: true })).toBeVisible();

      const staffFilter = page.getByTestId('select-role-change-staff');
      await staffFilter.selectOption(adminUserId);
      await expect(historyPage).toHaveText('Page 1 of 2');
      await expect(page.getByText('Showing 1–20 of 21', { exact: true })).toBeVisible();
      expect(historyRequests.at(-1)?.searchParams.get('page')).toBe('1');
      expect(historyRequests.at(-1)?.searchParams.get('staffUserId')).toBe(adminUserId);

      await staffFilter.selectOption('');
      await expect(historyPage).toHaveText('Page 1 of 3');
      await expect(page.getByText('Showing 1–20 of 41', { exact: true })).toBeVisible();
      expect(historyRequests.at(-1)?.searchParams.get('page')).toBe('1');
      expect(historyRequests.at(-1)?.searchParams.has('staffUserId')).toBe(false);

      await page.unroute('**/api/admin/overview');
      await page.unroute('**/api/admin/role-changes*');
      await page.reload();

      // Invite another admin and confirm the pending invitation appears in the signed-in page.
      await page.getByTestId('input-admin-invite-email').fill(adminInviteEmail);
      await page.getByTestId('select-admin-invite-role').selectOption('admin');
      await expectControlWithinViewport(page.getByTestId('input-admin-invite-email'));
      await expectControlWithinViewport(page.getByTestId('select-admin-invite-role'));
      await expectControlWithinViewport(page.getByTestId('button-send-admin-invitation'));
      await page.getByTestId('button-send-admin-invitation').click();
      await expect(page.getByText('Invitation sent', { exact: true })).toBeVisible();
      await expect(page.getByText(adminInviteEmail, { exact: true })).toBeVisible();

      // Promote an employer, confirm the change, then demote and revoke its access.
      const accountRole = page.getByTestId(`select-account-role-${employerUserId}`);
      const employerRow = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Platform accounts' }) })
        .locator('div.divide-y > div').filter({ hasText: accessEmployer.email });
      await expectControlWithinViewport(accountRole);
      await accountRole.selectOption('admin');
      await expectControlWithinViewport(employerRow.getByRole('button', { name: 'Save role' }));
      await employerRow.getByRole('button', { name: 'Save role' }).click();
      await expect(page.getByText('Confirm this account role change?', { exact: true })).toBeVisible();
      await page.getByTestId('button-confirm-delete').click();
      await expect(page.getByText('Account type updated', { exact: true })).toBeVisible();
      await expect(accountRole).toHaveValue('admin');

      await accountRole.selectOption('employer');
      await employerRow.getByRole('button', { name: 'Save role' }).click();
      await page.getByTestId('button-confirm-delete').click();
      await expect(page.getByText('Account type updated', { exact: true })).toBeVisible();
      await expect(accountRole).toHaveValue('employer');

      const disableAccess = employerRow.getByRole('button', { name: 'Disable access' });
      await expectControlWithinViewport(disableAccess);
      await disableAccess.click();
      await page.getByTestId('button-confirm-delete').click();
      await expect(page.getByText('Account access disabled', { exact: true })).toBeVisible();
      await expect(employerRow.getByText('Access disabled', { exact: true })).toBeVisible();
      const restoreAccess = employerRow.getByRole('button', { name: 'Restore access' });
      await expectControlWithinViewport(restoreAccess);
      await restoreAccess.click();
      await expect(page.getByText('Account restored', { exact: true })).toBeVisible();
      await expect(employerRow.getByText('Active', { exact: true })).toBeVisible();
      await expectControlWithinViewport(employerRow.getByRole('button', { name: 'Disable access' }));

      // Revoke the test invite through the page so no usable invitation remains.
      await page.getByRole('button', { name: `Cancel invitation to ${adminInviteEmail}` }).click();
      await expect(page.getByText('Cancel this invitation?', { exact: true })).toBeVisible();
      await page.getByTestId('button-confirm-delete').click();
      await expect(page.getByText('Invitation cancelled', { exact: true })).toBeVisible();
      await expect(page.getByText(adminInviteEmail, { exact: true })).toHaveCount(0);
    } finally {
      try {
        await deleteCreatedDatabaseRows();
      } finally {
        await deleteCreatedClerkUsers();
      }
    }
  });

  test.afterAll(async () => {
    await pool.end();
  });
});
