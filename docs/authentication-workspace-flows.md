# Authentication and workspace flows

OddJobs uses one sign-in page for hirers, workers, and staff. Hirer and worker
account creation remain separate onboarding journeys. The sign-in page and
signup intent are navigation choices; neither grants a role or permission.
The authenticated API profile and admin access response remain authoritative.

## Routes

| Route | Purpose |
| --- | --- |
| `/login` | Shared email/phone and password sign-in, OTP, OAuth, and password recovery entry point |
| `/signup/hirer` | Hirer account creation and policy consent |
| `/signup/worker` | Account creation with worker onboarding intent; after account verification, continue to the worker application when worker access is not yet assigned |
| `/adminInviteAccept` | Existing one-time admin invitation redemption flow; not public admin registration |

Existing `/{role}/login` links remain accepted and are canonicalized to
`/login?workspace={role}`. Sign-in links may include a `workspace` hint or a
`next` path. The hint and return path only influence navigation after
authentication. The app validates the destination against the authenticated
profile's assigned roles; admin screens are then restricted again by the
server-provided admin access profile.

## Landing page behavior

- Every **Sign in** action opens `/login`.
- **Create a hirer account** opens `/signup/hirer`.
- **Create a worker account** opens `/signup/worker`.
- Task entry points such as **Browse jobs** open the shared login page with a
  validated return path, and the login page still offers both account-creation
  journeys.
- **Staff sign in** on the shared page keeps the same credentials form and adds
  an admin workspace hint. The API must still return an assigned admin role.
- The general **Get started** action brings the visitor to the hirer and worker
  choices on the landing page.

## Post-authentication routing

1. The auth service establishes an identity.
2. The API loads or bootstraps the OddJobs profile and returns assigned roles.
3. A valid `next` path is used only if its role is assigned and the route is a
   workspace screen.
4. Otherwise, an assigned `workspace` hint selects that role's home.
   Admin accounts that also have hirer access open the admin workspace when
   only a hirer hint is present, so an old hirer login link cannot redirect
   staff into the wrong workspace.
5. Only the explicit `/signup/worker` journey routes a hirer without worker
   access to the worker application. A `workspace=provider` login hint alone
   does not count as an application request and cannot open that form.
6. If a workspace hint is not assigned, the app opens the user's default
   assigned workspace without a persistent access warning. Protected routes
   remain guarded by the app and server; the hint never grants a role.
7. With no valid return path or hint, accounts with admin access open the admin
   home; otherwise hirers open the hirer home, followed by the worker home for
   worker-only accounts. This default is explicit and does not depend on the
   order in which the API returns role assignments.
8. Admin pages load the user's admin access record. The server checks every
   admin request independently of the client route.

Invalid sign-in credentials show the neutral message “Check your login details
and try again.” Workspace mismatches do not display a global warning.

The workspace hint can be `consumer`, `provider`, or `admin` for compatibility
with existing internal role names. User-facing language is “hirer,” “worker,”
and “admin.” A hint cannot add a role. A worker application may add worker
workspace access while retaining hirer access, so a person can use both
workspaces under one account.

## Signup and identity rules

- Hirer and worker routes share the same account identity system and policy
  consent handling, but explain the appropriate next steps for each audience.
- Worker signup intent is stored as auth metadata for onboarding context only.
  The API assigns workspace roles; the browser does not assign them.
- An authenticated user selecting worker signup is routed to the worker
  application if they have hirer access but do not yet have worker access.
- The legacy `/consumer/providerApply` URL is not a normal hirer workspace
  route; it redirects to the account's assigned login destination. The
  authenticated worker application remains available through `/signup/worker`.
- Admin accounts are provisioned by trusted staff. The invitation route remains
  email-bound, one-time, and separately validated by the API.
- A worker's application and identity-verification status are distinct states.
  Completing signup does not mean a worker is verified.

## Recovery and provider callbacks

Email verification, OAuth, and password recovery return to `/login` with
validated query context when present. The profile is reloaded after the auth
callback, then the same role-aware routing rules run. Password recovery does
not depend on whether the user is a hirer, worker, or admin.

## Compatibility and review checklist

- Keep redirects from old hirer, worker, and admin login routes.
- Keep valid workspace and task destinations through sign-in, but reject
  external URLs, unassigned roles, auth routes, and workspace escalation.
- Verify hirer-only, worker-only, dual-workspace, admin, restricted-admin, and
  unprivileged accounts.
- Verify phone and email signup, email verification, OTP, OAuth, password
  recovery, invitation acceptance, refresh, and browser back/forward.
- Verify the shared login and both signup journeys at phone, tablet, and desktop
  widths.
