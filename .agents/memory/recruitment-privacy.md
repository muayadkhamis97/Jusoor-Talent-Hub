---
name: Recruitment privacy decisions
description: Role boundaries and handling of legacy demo data when moving toward private recruitment
---

Treat pre-authentication demo records as unowned. Do not assign them to a new account by matching a name, email, or signup order.

**Why:** The original release was a public shared demo; its contents cannot establish anyone's ownership or identity.

**How to apply:** Preserve null ownership during migrations and require an explicit, verified operator decision for any future transfer.

Employers are independent owners of their jobs, not members of a shared employer organization.

**Why:** No employer team or organization membership model was supplied. Inferring shared access from a company name would expose applicants to unrelated accounts.

**How to apply:** Scope employer access to the authenticated job owner until an explicit organization/membership feature is requested. Keep candidate submissions separate from internal hiring notes.
