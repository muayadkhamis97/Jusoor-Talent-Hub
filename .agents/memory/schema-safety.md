---
name: Schema safety
description: Prevent audit history loss when reconciling legacy migrations with Drizzle
---

Before applying a Drizzle schema push, ensure every existing application table is represented in its exported schema, including tables originally created by hand-written migrations. Review any removal proposal and stop rather than accepting it.

**Why:** A previous non-force development push removed the role-change and owner-handoff audit tables because they existed only in SQL migrations. Recreating tables cannot recover their historical rows.

**How to apply:** Do not assume that a non-force push is inherently additive or safe. Compare the current database objects against the complete schema before schema reconciliation. Use the normal Publish flow for managed production schema changes.
