# Jusoor Talent Hub

A talent agency website with a searchable talent directory, job opportunities, and recruitment/application tracking.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 5000)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

_Populate as you build — short repo map plus pointers to the source-of-truth file for DB schema, API contracts, theme files, etc._

## Architecture decisions

- Clerk authenticates identities; PostgreSQL owns app roles and active-access decisions. Client metadata never grants permissions.
- The sole platform owner is explicitly identified by the API server's `JUSOOR_OWNER_USER_ID` Clerk user ID. Without that exact configured identity, no account is a platform owner; signup order and email never grant owner access.
- Admin-issued admin/recruiter/talent invitations are redeemed only against a verified primary email. Ordinary signup cannot select admin or recruiter; legacy rows that merely say `admin` do not grant admin access without an explicit grant.

## Product

- Public agency website, talent directory, jobs, and a recruitment workspace.
- The original release was a shared demonstration. Pre-authentication records do not establish anyone's identity or ownership.
- Clerk authentication and database-backed candidate/employer/recruiter roles protect recruitment records. Agency pages and open jobs stay public.
- The public Career Development Program page retains its project links, published outcomes, and participant stories.

## Brand

- Use official Jusoor logo assets, with red `#C0212E` and gray `#6E7073`.
- Keep clear space around the logo at least equal to the red square's height, prefer top-left placement, and keep digital logo height at or above 20px.
- Use the full-color logo on light backgrounds and the white variant on brand-red or dark backgrounds.

## Secure accounts

- Clerk verifies identity. The application database owns role assignments; users may choose candidate or employer once, never recruiter or admin.
- Candidates manage their own profiles and applications. Employers manage only their own jobs and those jobs' applicants. Recruiters manage their own profiles, jobs, and related applications; only platform admins have platform-wide access.
- Candidate-requested profile deactivation requires admin approval. Pending requests remain visible to employers; approved requests hide the profile and its applications from employers without deleting preserved records. Rejected requests leave the profile active.
- Talent profiles are not a public directory. Applying makes a profile visible to that job's employer. Withdrawing the last application to an employer removes that employer's access.
- Candidate cover notes and internal hiring notes are stored separately. Internal notes never appear in candidate responses.
- Example records remain hidden from lists and counts. Unowned records stay unowned; never infer ownership from a matching name or email. Previously authenticated Clerk-ID ownership is preserved.
- Additional admins are trusted only when a matching `jusoor_admin_grants` row exists; normal signup and legacy `role='admin'` rows cannot grant platform access. Admin invitations are redeemed only after the invited user signs in with the exact verified primary email.
- Multiple admins can invite talent and other admins. If a protected owner is configured, only that owner can manage recruiter access or review full role-change history. If no owner is configured, any active admin can manage recruiter access and review history so initial setup cannot deadlock. Admins cannot change their own access or the protected configured owner.
- The admin page retains member access controls and admin/recruiter/talent invitations. Disabling an account or changing its role takes effect on its next API request.
- `jusoor_users` is the access-control authority. The ownership identity table is synchronized transactionally, so older foreign keys remain valid without overriding newer role or disabled-access decisions.
- Identity changes remount the client query scope and clear cached data and form state.
- The server first runs the idempotent recruitment baseline, then the additive account migration before listening, including in the target runtime environment. Both preserve existing data and ownership. A failed migration stops startup. The post-merge script runs the same sequence; no destructive schema push is used.
- `pnpm --filter @workspace/api-server run migrate:accounts` applies the same migration explicitly.
- `pnpm --filter @workspace/api-server run test:authorization` tests HTTP ownership rules against the development database, using synthetic fixtures that are cleaned up afterward. Its isolated identity adapter is never mounted by the production app.
- `pnpm --filter @workspace/api-server run test:migrations` builds the real server and tests fresh-schema initialization, legacy data preservation, repeated migrations, defaults/constraints/cascades, and real server startup/restart using isolated temporary database schemas.

### Platform owner handoff and recovery

The owner is the exact Clerk user ID in `JUSOOR_OWNER_USER_ID`; there is no owner-transfer API. A lost owner identity can be replaced by a trusted operator who has access to the correct environment's Replit secrets and terminal. This procedure does not require the previous owner to sign in.

1. In the target Clerk environment, verify that the intended operator has signed in, is an existing active recruiter, and has the correct account. If needed, invite or explicitly grant recruiter access before continuing.
2. While `JUSOOR_OWNER_USER_ID` still names the current owner, prepare an audited handoff. Use the exact new Clerk user ID twice as a typo check, identify the trusted operator in the audit, and provide a meaningful reason:

   `pnpm --filter @workspace/api-server run owner:handoff -- prepare <new-owner-clerk-user-id> --confirm-new-owner <same-new-owner-clerk-user-id> --operator <trusted-operator-id> --reason "<reason>"`

   Record the returned handoff ID. Only one handoff can be prepared at a time.
3. In that same environment, set the `JUSOOR_OWNER_USER_ID` secret to the new ID and restart the API workflow/service. Once the API process has the new value, the old identity immediately stops receiving platform-owner access; the new identity receives it on its next request.
4. Complete and audit the handoff using the returned ID:

   `pnpm --filter @workspace/api-server run owner:handoff -- complete <handoff-id> --operator <trusted-operator-id>`

   Completion is rejected unless the running command sees the prepared new owner in its environment. If the secret has not been changed, cancel the prepared handoff instead:

   `pnpm --filter @workspace/api-server run owner:handoff -- cancel <handoff-id> --operator <trusted-operator-id> --reason "<reason>"`

   Cancellation is allowed only while the old owner remains configured. If the secret was changed, complete the handoff rather than cancelling it.

The audit records the previous and new Clerk IDs, operator identifiers, reason, timestamps, and prepared/completed/cancelled state in `jusoor_owner_handoff_audit`. Keep the database and secret change in the same environment; do not copy production configuration into development. Never put secret values in command arguments or audit reasons. Ordinary accounts and recruiters cannot start or complete this process through the application.

### First recruiter

There is no automatic first-user privilege grant and no shared recruiter password.
When a protected owner is configured, that owner can invite recruiters through the admin page and grant or revoke recruiter access for existing accounts. If no owner is configured, any active admin can do so to prevent initial setup from getting stuck. For recovery only, the following explicit operator command is also available:
1. Have the intended recruiter sign up and verify their email in the target Clerk environment.
2. A trusted operator runs `pnpm --filter @workspace/api-server run grant:recruiter <verified-email>` in that same environment.
3. Refresh the account to load its new role. This command only grants an explicitly selected, already verified user; it does not create accounts.

Development and production have separate Clerk identities. A development grant does not grant production access. Run the command with that environment's own Clerk configuration and database; never copy production credentials into development. No recruiter has been preselected or granted access by this task.

### First or additional platform admin

An admin can invite additional admins from the admin page. For first-time bootstrap or recovery when no active admin is available, a trusted operator can grant an already signed-up user whose primary email is verified:

`pnpm --filter @workspace/api-server run grant:admin -- <verified-email> --confirm-email <same-email> --operator-email <verified-operator-email>`

The command records the operator, target, previous effective role, and new role in `jusoor_role_audit`. For the very first admin only, the target may be the verified operator when no owner or active admin exists. After that, the operator must be an active admin or the configured owner. Development and production Clerk identities and databases are separate.

## User preferences

- Talent and job-application signup paths enroll unassigned users as candidates directly; do not show candidates the employer role choice. Employer registration remains available through its own path, and recruiters stay admin-assigned.

## Gotchas

_Populate as you build — sharp edges, "always run X before Y" rules._

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
