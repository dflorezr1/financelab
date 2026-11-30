# Identity and workspace access design

This document defines the Identity module for FinanceLab. It is an independent
bounded context in the modular monolith. The implementation includes the
domain model, SQLAlchemy persistence, application services, Alembic migrations,
local Argon2id authentication, opaque sessions, workspace authorization,
administrative bootstrap, and the versioned REST API. Frontend workflows are
not included.

## Scope and ownership

Identity owns local user identity, credentials, sessions, the canonical
workspace tenant record, and workspace membership. Personal Finance owns
accounts and ledger records and uses the public workspace identifier; it must
not read Identity's private tables or implement its own user/role model.

Identity is the canonical workspace registry. Personal Finance retains its
own workspace-scoped financial settings and references the canonical Identity
workspace. The REST composition layer initializes both workspace records
through their respective application services; it does not query Identity
tables from Personal Finance domain or application code.

Identity exposes application-level interfaces for workspace creation,
membership management, and authorization decisions. Modules consume these
interfaces rather than querying another module's repositories. PostgreSQL
foreign keys may enforce stable workspace/user identifiers, but authorization
is always decided by the Identity application boundary.

## Entities

| Entity | Important fields | Rules |
| --- | --- | --- |
| `User` | UUID `id`; normalized unique `email`; optional `display_name`; `status`; `created_at`; `updated_at` | Email is a login identifier, not a display label. Disabled users cannot authenticate. User deletion is restrictive while credentials, sessions, or memberships remain; deactivation is preferred. |
| `LocalCredential` | UUID `user_id` primary/foreign key; encoded password hash; `password_changed_at`; `created_at`; `updated_at` | One credential per user. Store only a password verifier produced by Argon2id; never persist or log plaintext passwords. The encoded verifier carries salt and work parameters. |
| `AuthSession` | UUID `id`; UUID `user_id`; hash of a random session secret; `created_at`; `expires_at`; nullable `revoked_at`; nullable `rotated_from_id` | Persist only a hash of the high-entropy secret. Expiration and revocation are checked server-side; rotate the secret after authentication and sensitive credential changes. |
| `Workspace` | UUID `id`; `name`; lifecycle `status`; `created_at`; `updated_at` | Canonical tenant identity. Workspace financial preferences and ledger data are outside this module. |
| `WorkspaceMember` | UUID `id`; UUID `workspace_id`; UUID `user_id`; `role`; `status`; `created_at`; `updated_at` | Unique `(workspace_id, user_id)` membership. Foreign keys are restrictive. Roles are `OWNER`, `EDITOR`, and `VIEWER`; inactive memberships grant no access. |

Use UUID primary keys and timezone-aware UTC instants. Add unique indexes on
normalized email and `(workspace_id, user_id)`, plus lookup indexes on
`(user_id, status)` and `(workspace_id, status, role)`. Role and lifecycle
values are constrained enums or checked strings, not free-form values.

```mermaid
flowchart LR
    User -->|one-to-one| LocalCredential
    User -->|has sessions| AuthSession
    User -->|joins workspaces| WorkspaceMember
    Workspace -->|has members| WorkspaceMember
    WorkspaceMember -->|role grants| Workspace
```

Multiple owners are allowed for recoverability. Every active workspace must
retain at least one active `OWNER`. Membership operations that remove, suspend,
or demote an owner lock the workspace membership set and reject the change if
it would leave no active owner. The workspace's initial creator receives
`OWNER` membership atomically with workspace creation.

## Local authentication

Authentication is local email-and-password authentication. It does not depend
on OAuth, social login, a cloud identity vendor, or a third-party account
provider.

1. Normalize the email consistently before lookup and enforce uniqueness in
   the database.
2. Verify passwords using Argon2id with deployment-reviewed work parameters;
   never compare or store plaintext. Password policy and reset flow are
   product decisions to complete before implementation.
3. Use a generic authentication failure response for unknown users, disabled
   users, and incorrect passwords. Apply rate limits and bounded backoff at the
   application boundary without logging credentials or submitted passwords.
4. On success, create a high-entropy opaque session secret, store only its
   hash in `AuthSession`, and deliver it in a `Secure`, `HttpOnly`,
   `SameSite=Lax` cookie. Session cookies are secure by default; local HTTP
   development explicitly opts out with `FINANCELAB_SECURE_COOKIES=false`.
   Logout, password change, and account disablement revoke sessions.
   Cookie-authenticated state-changing requests require a CSRF cookie/header
   pair. `GET /api/v1/auth/csrf` issues a readable CSRF cookie and returns its
   value for clients that cannot read cookies directly.
5. Login attempts are limited to five failures per source IP and per
   IP-and-normalized-email pair in a rolling 15-minute window. Email values
   are hashed in the in-memory limiter. The limiter is process-local; a
   multi-worker deployment must use a shared rate-limit store before relying
   on a deployment-wide limit.
6. Session expiry, revocation, and user status are checked on each
   authentication. Access tokens are not a substitute for checking current
   workspace membership.

No credential, session secret, or full authentication payload is written to
logs. Email and display name are personal data; collect only what the product
requires, restrict access, and define retention/export/deletion policies
before production use. Secret hashing, transport security, rate limits, and
secure cookie behavior require focused security tests when implemented.

## Workspace authorization

Authentication establishes a `User`; it does not grant access to any
workspace. For every workspace-scoped operation:

1. Resolve the authenticated user from the validated session.
2. Resolve the requested workspace on the server and require an active
   `WorkspaceMember` for that user.
3. Check the member's role against the requested capability; deny by default.
4. Pass the authorized workspace scope to the application service. Every
   Personal Finance query and write remains explicitly scoped to that
   workspace.

Never infer workspace access from a UUID supplied by a client, from account
ownership, or from a previously authorized request. Missing membership,
inactive membership, disabled users, and unknown workspaces all deny access.
The API boundary performs authorization and application services continue to
validate domain/workspace consistency; database composite keys remain
defense-in-depth, not an authorization system.

| Capability | OWNER | EDITOR | VIEWER |
| --- | :---: | :---: | :---: |
| Read workspace finance data | Yes | Yes | Yes |
| Create and correct financial records | Yes | Yes | No |
| Manage workspace members and roles | Yes | No | No |
| Change ownership or workspace lifecycle | Yes | No | No |

Membership role changes take effect on the next authorization check; do not
cache grants beyond a request unless invalidation is explicit and tested.

## REST API

The API is versioned under `/api/v1`; FastAPI publishes the generated OpenAPI
contract at `/docs` and `/openapi.json`.

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/auth/register` | Public registration when explicitly enabled |
| `POST` | `/auth/login` | Verify credentials and issue opaque session + CSRF cookies |
| `POST` | `/auth/logout` | Revoke the current session and expire both cookies |
| `GET` | `/auth/session` | Resolve the authenticated user |
| `GET` | `/auth/csrf` | Issue/refresh a CSRF token |
| `GET`, `POST` | `/workspaces` | List accessible workspaces / create one |
| `POST` | `/workspaces/{workspace_id}/members` | Add a member (OWNER capability) |
| `PATCH` | `/workspaces/{workspace_id}/members/{target_user_id}` | Change role/status (OWNER capability) |

Expected errors use `{"error":{"code":"...","message":"..."}}`; request
validation errors may additionally include sanitized `details`. Authentication
failures do not distinguish unknown, disabled, or incorrect-password accounts.
Validation responses omit submitted input values so passwords and financial
payloads are not echoed.

## Create the first user

After configuring `FINANCELAB_DATABASE_URL` for the intended PostgreSQL
database, apply the migrations and run the administrative bootstrap command:

```bash
cd backend
uv run alembic upgrade head
uv run python -m app.modules.identity.cli.create_first_user \
  --email admin@example.com --display-name Administrator
```

The command prompts for a password with terminal echo disabled. Avoid the
`--password` option so credentials do not enter shell history or process
arguments. The first-user bootstrap also assigns the new user as `OWNER` for
active migrated workspaces that have no active owner. Public registration is
disabled by default and is not needed for this bootstrap.

## Module interfaces and boundaries

- Identity owns user, credential, session, workspace, and membership storage.
- Personal Finance owns its financial entities and validates the workspace
  scope passed to its application services.
- The API composition layer uses Identity's public authentication and
  authorization interfaces; it does not access Identity repositories.
- Identity creates the canonical workspace and its first owner atomically.
  The REST composition layer then initializes the finance-owned workspace
  settings through the Personal Finance application service. Membership
  management uses Identity application operations.
- Authentication and authorization remain deterministic application logic;
  no AI model or external identity provider is involved.

## Not included

The API does not include invitations, password recovery, MFA, SSO, external
identity providers, PostgreSQL row-level security, or production deployment
controls. Those require implementation-specific threat review and tests.
