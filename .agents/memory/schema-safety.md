---
name: Schema safety
description: Prevent audit history loss when reconciling legacy migrations with Drizzle
---

Before applying a Drizzle schema push, ensure every existing application table is represented in its exported schema, including tables originally created by hand-written migrations. Review any removal proposal and stop rather than accepting it.

**Why:** A previous non-force development push removed the role-change and owner-handoff audit tables because they existed only in SQL migrations. Recreating tables cannot recover their historical rows.

**How to apply:** Do not assume that a non-force push is inherently additive or safe. Compare the current database objects against the complete schema before schema reconciliation. Use the normal Publish flow for managed production schema changes.

For schema-push regression tests, PostgreSQL `search_path` alone does not move unqualified Drizzle tables out of `public`. Rebind the imported table schema metadata in the isolated test process, then set both `schemaFilter` and `tablesFilter` to the temporary test objects.

**Why:** Drizzle Kit builds its proposed schema from Drizzle table metadata, not just the connection's `search_path`; a filtered push can otherwise compare the temporary database objects against tables still declared in `public`.

**How to apply:** Create a unique temporary PostgreSQL schema, run legacy migrations there, and scope the child Drizzle Kit process to that schema and the specific tables under test. Never use this pattern against a real development or production schema.
