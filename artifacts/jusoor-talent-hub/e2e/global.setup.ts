import { clerkSetup } from '@clerk/testing/playwright';
import { test as setup } from '@playwright/test';

setup('create Clerk development testing token', async () => {
  if (!process.env.CLERK_PUBLISHABLE_KEY?.startsWith('pk_test_')) {
    throw new Error('CLERK_PUBLISHABLE_KEY must be a development/test key for browser tests.');
  }
  if (!process.env.CLERK_SECRET_KEY?.startsWith('sk_test_')) {
    throw new Error('CLERK_SECRET_KEY must be a development/test key for browser tests.');
  }
  await clerkSetup();
});
