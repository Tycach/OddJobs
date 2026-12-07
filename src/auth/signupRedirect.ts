export function getSignupRedirectUrl(
  origin: string,
  intent: "customer" | "supplier",
): string {
  const path = intent === "supplier"
    ? "/signup/worker"
    : "/login?workspace=consumer"
  return new URL(path, origin).toString()
}
