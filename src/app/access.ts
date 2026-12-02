import type { Role, Screen } from "../demo/model"

export type WorkspaceRoute = {
  role: Role
  screen: Screen
}

export const workspaceRoles: readonly Role[] = [
  "consumer", "provider", "admin", "support", "partner",
]

export const prototypePreviewScreens: readonly Screen[] = [
  "home", "map", "settings", "checkout", "track",
  "chat", "review", "dispute", "history", "saved", "providerHome",
  "onboarding",
  "wallet", "reputation", "training", "plans", "analytics",
  "ads", "disputes", "inbox", "knowledgeBase", "programmes", "impact", "builder",
]

export const roleHomes: Record<Role, Screen> = {
  consumer: "home",
  provider: "providerHome",
  admin: "overview",
  support: "disputes",
  partner: "programmes",
}

export const workspaceLabels: Record<Role, string> = {
  consumer: "Hirer workspace",
  provider: "Worker workspace",
  admin: "Admin workspace",
  support: "Support workspace",
  partner: "Partner workspace",
}

export const roleScreens: Record<Role, readonly Screen[]> = {
  consumer: [
    "workspace", "login", "identityVerification", "home", "workFeed", "post", "jobs", "payments", "bids", "profile", "chat",
    "support", "dispute", "history", "saved", "training", "analytics", "hiringAnalytics", "hiringGuide", "notifications", "settings",
    "adminInviteAccept",
  ],
  provider: [
    "login", "providerHome", "profile", "feed", "jobDetail", "providerBids",
    "management", "wallet", "reputation",
    "notifications", "chat", "support", "settings", "adminInviteAccept",
  ],
  admin: [
    "login", "overview", "actionCenter", "team", "users", "verification", "categories", "moderation",
    "adApprovals", "audit", "payments", "operations", "config", "monitoring", "messages", "settings", "analytics", "adminInviteAccept",
  ],
  support: ["login", "disputes", "inbox", "knowledgeBase", "settings"],
  partner: ["login", "programmes", "impact", "builder", "settings"],
}

export const navigation: Record<Role, { label: string; icon: string; screen: Screen }[]> = {
  consumer: [
    { label: "Dashboard", icon: "grid", screen: "home" },
    { label: "Find workers", icon: "search", screen: "workFeed" },
    { label: "Saved workers", icon: "star", screen: "saved" },
    { label: "Post a job", icon: "plus", screen: "post" },
    { label: "My jobs", icon: "briefcase", screen: "jobs" },
    { label: "Payments", icon: "wallet", screen: "payments" },
    { label: "Hiring guide", icon: "book", screen: "training" },
    { label: "Analytics", icon: "chart", screen: "hiringAnalytics" },
    { label: "Messages", icon: "message", screen: "chat" },
    { label: "Help & Support", icon: "message", screen: "support" },
    { label: "Report an issue", icon: "shield", screen: "dispute" },
    { label: "Job history", icon: "chart", screen: "history" },
    { label: "Notifications", icon: "bell", screen: "notifications" },
    { label: "Settings", icon: "settings", screen: "settings" },
  ],
  provider: [
    { label: "Find jobs", icon: "search", screen: "feed" },
    { label: "Dashboard", icon: "grid", screen: "providerHome" },
    { label: "My profile", icon: "users", screen: "profile" },
    { label: "My proposals", icon: "briefcase", screen: "providerBids" },
    { label: "My work", icon: "briefcase", screen: "management" },
    { label: "Wallet", icon: "wallet", screen: "wallet" },
    { label: "Reviews", icon: "star", screen: "reputation" },
    { label: "Notifications", icon: "bell", screen: "notifications" },
    { label: "Messages", icon: "message", screen: "chat" },
    { label: "Help & Support", icon: "message", screen: "support" },
    { label: "Settings", icon: "settings", screen: "settings" },
  ],
  admin: [
    { label: "Overview", icon: "grid", screen: "overview" },
    { label: "Action center", icon: "flag", screen: "actionCenter" },
    { label: "Admin team", icon: "users", screen: "team" },
    { label: "Analytics", icon: "chart", screen: "analytics" },
    { label: "Monitoring", icon: "chart", screen: "monitoring" },
    { label: "Users & roles", icon: "users", screen: "users" },
    { label: "Verification", icon: "shield", screen: "verification" },
    { label: "Categories & fees", icon: "settings", screen: "categories" },
    { label: "Moderation", icon: "flag", screen: "moderation" },
    { label: "Ad approvals", icon: "megaphone", screen: "adApprovals" },
    { label: "Audit log", icon: "chart", screen: "audit" },
    { label: "Payments & wallets", icon: "wallet", screen: "payments" },
    { label: "Marketplace operations", icon: "briefcase", screen: "operations" },
    { label: "Messages", icon: "message", screen: "messages" },
    { label: "Settings", icon: "settings", screen: "settings" },
    { label: "System config", icon: "settings", screen: "config" },
  ],
  support: [
    { label: "Disputes", icon: "shield", screen: "disputes" },
    { label: "Support inbox", icon: "message", screen: "inbox" },
    { label: "Knowledge base", icon: "book", screen: "knowledgeBase" },
    { label: "Settings", icon: "settings", screen: "settings" },
  ],
  partner: [
    { label: "Programmes", icon: "briefcase", screen: "programmes" },
    { label: "Impact reports", icon: "chart", screen: "impact" },
    { label: "Landing pages", icon: "layout", screen: "builder" },
    { label: "Settings", icon: "settings", screen: "settings" },
  ],
}

export function getWorkspaceRoute(pathname: string): WorkspaceRoute {
  if (pathname === "/adminInviteAccept") return { role: "admin", screen: "adminInviteAccept" }
  if (pathname === "/signup/hirer") return { role: "consumer", screen: "signupHirer" }
  if (pathname === "/signup/worker") return { role: "provider", screen: "signupWorker" }
  const [, roleSegment, screenSegment] = pathname.split("/")
  const role = workspaceRoles.find((candidate) => candidate === roleSegment)

  if (!role) {
    if (pathname === "/login") return { role: "consumer", screen: "login" }
    return { role: "consumer", screen: "welcome" }
  }
  if (role === "consumer" && screenSegment === "providerApply") {
    return { role, screen: "login" }
  }
  // Legacy workspace URLs used to show a separate role picker. Keep the URL
  // compatible, but route it to the shared sign-in page instead.
  if (screenSegment === "workspace") return { role, screen: "login" }
  // Keep bookmarks and older notification links working after verification
  // moves into the worker's Settings page.
  if (role === "provider" && screenSegment === "providerVerification") return { role, screen: "settings" }
  const screen = roleScreens[role].find((candidate) => candidate === screenSegment)
  return { role, screen: screen ?? roleHomes[role] }
}

function defaultAuthenticatedRole(authenticatedRoles: Role[]): Role {
  const priority: Role[] = ["admin", "consumer", "provider", "support", "partner"]
  return priority.find((role) => authenticatedRoles.includes(role)) ?? "consumer"
}

export function getAuthenticatedRoute(
  pathname: string,
  authenticatedRoles: Role[],
  search = "",
): WorkspaceRoute {
  const requested = getWorkspaceRoute(pathname)
  const isPublicScreen = ["welcome", "workspace", "login", "signupHirer", "signupWorker", "adminInviteAccept"].includes(requested.screen)

  if (authenticatedRoles.length === 0) {
    return isPublicScreen
      ? requested
      : { role: requested.role, screen: "login" }
  }

  if (requested.screen === "login") {
    const params = new URLSearchParams(search)
    const next = params.get("next")
    let returnRole: Role | null = null
    if (next && next.startsWith("/") && !next.startsWith("//")) {
      try {
        const destination = new URL(next, "https://oddjobs.invalid")
        if (destination.origin === "https://oddjobs.invalid") {
          const candidate = getWorkspaceRoute(destination.pathname)
          if (!["welcome", "workspace", "login", "signupHirer", "signupWorker", "adminInviteAccept"].includes(candidate.screen)) {
            returnRole = candidate.role
          }
          if (
            authenticatedRoles.includes(candidate.role) &&
            roleScreens[candidate.role].includes(candidate.screen) &&
            !["login", "workspace", "adminInviteAccept"].includes(candidate.screen) &&
            !(candidate.role === "consumer" && authenticatedRoles.includes("admin"))
          ) return candidate
        }
      } catch {
        // Ignore malformed return paths and continue with the workspace hint.
      }
    }

    const requestedWorkspace = params.get("workspace")
    const legacyWorkspace = pathname !== "/login" ? requested.role : null
    const hintedRole = workspaceRoles.includes(requestedWorkspace as Role)
      ? requestedWorkspace as Role
      : legacyWorkspace ?? returnRole
    if (hintedRole === "consumer" && authenticatedRoles.includes("admin")) {
      // Admin identities are also bootstrapped with a consumer role. Do not
      // let a stale hirer login link route staff into the hirer dashboard.
      return { role: "admin", screen: roleHomes.admin }
    }
    if (hintedRole && authenticatedRoles.includes(hintedRole)) {
      return { role: hintedRole, screen: roleHomes[hintedRole] }
    }
    if (hintedRole) {
      const defaultRole = defaultAuthenticatedRole(authenticatedRoles)
      return { role: defaultRole, screen: roleHomes[defaultRole] }
    }
    if (authenticatedRoles.length === 1) {
      const onlyRole = authenticatedRoles[0]
      return { role: onlyRole, screen: roleHomes[onlyRole] }
    }
    const defaultRole = defaultAuthenticatedRole(authenticatedRoles)
    return { role: defaultRole, screen: roleHomes[defaultRole] }
  }

  if (requested.screen === "signupHirer") {
    if (authenticatedRoles.includes("admin")) return { role: "admin", screen: roleHomes.admin }
    if (authenticatedRoles.includes("consumer")) return { role: "consumer", screen: roleHomes.consumer }
    const defaultRole = defaultAuthenticatedRole(authenticatedRoles)
    return { role: defaultRole, screen: authenticatedRoles.length > 1 ? "workspace" : roleHomes[defaultRole] }
  }

  if (requested.screen === "signupWorker") {
    if (authenticatedRoles.includes("provider")) return { role: "provider", screen: roleHomes.provider }
    if (authenticatedRoles.includes("admin")) return { role: "admin", screen: roleHomes.admin }
    if (authenticatedRoles.includes("consumer")) return { role: "consumer", screen: "providerApply" }
    const defaultRole = defaultAuthenticatedRole(authenticatedRoles)
    return { role: defaultRole, screen: authenticatedRoles.length > 1 ? "workspace" : roleHomes[defaultRole] }
  }

  if (!authenticatedRoles.includes(requested.role) && requested.screen !== "adminInviteAccept") {
    // Unassigned workspace routes use an assigned home and cannot grant access.
    const defaultRole = defaultAuthenticatedRole(authenticatedRoles)
    return { role: defaultRole, screen: roleHomes[defaultRole] }
  }

  if (requested.screen === "workspace") return requested
  if (requested.screen === "adminInviteAccept") return requested
  if (isPublicScreen) return { role: requested.role, screen: roleHomes[requested.role] }
  return requested
}

export function workspacePath({ role, screen }: WorkspaceRoute) {
  if (screen === "login") return `/login?workspace=${role}`
  if (screen === "signupHirer") return "/signup/hirer"
  if (screen === "signupWorker" || screen === "providerApply") return "/signup/worker"
  if (screen === "adminInviteAccept") return "/adminInviteAccept"
  return screen === "welcome" ? "/" : `/${role}/${screen}`
}
