---
name: pnpm resolution checks
description: Verify installed dependencies after filtered transitive package updates.
---

After a filtered transitive dependency update, run a workspace-wide frozen-lockfile install before trusting the installed dependency tree.

**Why:** A filtered update changed the lockfile while `pnpm why` continued reporting the old installed transitive version. A full install synchronized the installed tree with the lockfile.

**How to apply:** For dependency security fixes, verify both the committed lockfile and the installed dependency tree after `pnpm install --frozen-lockfile`; do not treat either alone as proof.
