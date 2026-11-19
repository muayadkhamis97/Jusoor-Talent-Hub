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

- App roles stay in PostgreSQL and are checked in API routes; Clerk authenticates identities but client metadata never grants app permissions.
- The first platform admin is bootstrapped only from the configured, verified email; ordinary sign-up cannot select admin or recruiter.
- Admin-issued invitations assign recruiter/talent roles only after the invited person verifies their email. Recruiters own and manage only records they create.
- An admin-created talent profile is a directory record, not a login; invite the person separately if they need an account.

## Product

- Public agency website, talent directory, jobs, and a recruitment workspace.
- A public Career Development Program page links to Jusoor’s program projects, published outcome figures, and participant stories.
- Clerk sign-in with talent and employer self-registration plus admin-issued recruiter/talent invitations.
- Public visitors can browse openings. Signed-in employers can browse talent profiles and manage their own openings and applications.
- Recruiters can create and manage their own talent profiles, openings, and related work. Admins can manage platform records, invitations, and member access.
- Talent accounts can manage their own profile, apply to openings, and track their application stages; employer notes are visible only to the opening owner.
- Existing example rows are retained in the database but hidden from the app and excluded from counts.

## Brand

- Use the official Jusoor logo assets. Primary brand colors are red `#C0212E` and gray `#6E7073`.
- Keep clear space around the logo at least equal to the red square's height; prefer top-left placement and keep digital logo height at or above 20px.
- Use the full-color logo on light backgrounds and the white variant on brand-red or dark backgrounds.

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

_Populate as you build — sharp edges, "always run X before Y" rules._

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
