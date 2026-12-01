import { clerkClient } from "@clerk/express";
import { findVerifiedPrimaryEmailUser, grantAdminUser } from "../lib/admin-provisioning";

function option(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  return index < 0 ? undefined : process.argv[index + 1];
}

async function main() {
  const email = process.argv[2]?.trim().toLowerCase();
  const confirmation = option("--confirm-email")?.trim().toLowerCase();
  const operatorEmail = option("--operator-email")?.trim().toLowerCase();
  if (!email || confirmation !== email || !operatorEmail) {
    throw new Error(
      'Usage: pnpm --filter @workspace/api-server run grant:admin -- <verified-email> --confirm-email <same-email> --operator-email <verified-operator-email>',
    );
  }

  const [targetUsers, operatorUsers] = await Promise.all([
    clerkClient.users.getUserList({ emailAddress: [email], limit: 10 }),
    clerkClient.users.getUserList({ emailAddress: [operatorEmail], limit: 10 }),
  ]);
  const target = findVerifiedPrimaryEmailUser(targetUsers.data, email);
  const operator = findVerifiedPrimaryEmailUser(operatorUsers.data, operatorEmail);
  const result = await grantAdminUser({ userId: target.id, email, operatorUserId: operator.id });
  if (result.protectedOwner) {
    console.log("This user is already the configured protected owner; no separate admin grant was created.");
  } else if (result.granted) {
    console.log("Admin access granted and recorded in the role audit for this environment.");
  } else {
    console.log("This user already has active admin access; no duplicate audit entry was added.");
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "Admin access could not be granted.");
  process.exitCode = 1;
});
