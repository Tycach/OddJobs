export function requiresProfileNameCompletion(
  profileWasCreated: boolean,

  fullName: unknown,
): boolean {
  return (
    profileWasCreated &&
    (typeof fullName !== "string" || fullName.trim().length === 0)
  )
}
