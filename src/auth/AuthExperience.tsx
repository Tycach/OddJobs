import { useEffect, useRef, useState, type FormEvent } from "react"

import { useAuth, type AuthMethod, type OAuthProvider } from "./AuthProvider"

import TermsDialog from "./TermsDialog"

import type { Role } from "../demo/model"
import { workspaceLabels } from "../app/access"

type AuthStage =
  | "login"
  | "role"
  | "signup"
  | "signupOtp"
  | "otp"
  | "forgot"
  | "recovery"
  | "recoveryDone"
  | "signupSent"
  | "policyConsent"

type SignupIntent = "customer" | "supplier"

type AuthExperienceProps = {
  initialRole?: Role | null

  initialStage: AuthStage

  initialIdentifier?: string

  initialIntent?: SignupIntent

  adminInvitationSignup?: boolean

  adminInvitationRedirectUrl?: string

  chooseWorkspace: (role: Role) => void

  changeWorkspace: () => void

  goHome: () => void

  createAccount: (role: "consumer" | "provider") => void

  goToLogin: (role?: "consumer" | "provider") => void
}

function identify(
  value: string,
): { method: AuthMethod; identifier: string } | null {
  const trimmed = value.trim()

  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    return { method: "email", identifier: trimmed.toLowerCase() }
  }

  let digits = trimmed.replace(/\D/g, "")

  if (digits.startsWith("254")) digits = digits.slice(3)

  if (digits.startsWith("0")) digits = digits.slice(1)

  if (!/^[17]\d{8}$/.test(digits)) return null

  return { method: "phone", identifier: `+254${digits}` }
}

function getErrorMessage(error: unknown) {
  console.error("Authentication request failed.", error)
  return "We couldn’t complete that request. Please try again shortly."
}

export default function AuthExperience({
  initialRole = null,

  initialStage,

  initialIdentifier = "",

  initialIntent,

  adminInvitationSignup = false,

  adminInvitationRedirectUrl,

  chooseWorkspace,

  changeWorkspace,
  goHome,
  createAccount,
  goToLogin,
}: AuthExperienceProps) {
  const auth = useAuth()

  const [stage, setStage] = useState<AuthStage>(initialStage)

  const [intent, setIntent] = useState<SignupIntent>(initialIntent ?? (initialRole === "provider" ? "supplier" : "customer"))

  const [name, setName] = useState("")

  const [identifier, setIdentifier] = useState(initialIdentifier)

  const [activeIdentifier, setActiveIdentifier] = useState("")

  const [activeMethod, setActiveMethod] = useState<AuthMethod>("email")

  const [password, setPassword] = useState("")

  const [confirmation, setConfirmation] = useState("")

  const [otp, setOtp] = useState("")

  const [termsAccepted, setTermsAccepted] = useState(false)

  const [termsOpen, setTermsOpen] = useState(false)

  const [activePolicy, setActivePolicy] = useState<"terms" | "privacy">("terms")

  const [remember, setRemember] = useState(auth.rememberMe)

  const [showPassword, setShowPassword] = useState(false)

  const [busy, setBusy] = useState(false)

  const [error, setErrorState] = useState("")
  const errorTimeout = useRef<number | null>(null)

  const [notice, setNotice] = useState("")

  const [logoFailed, setLogoFailed] = useState(false)

  const [showMobileWelcome, setShowMobileWelcome] = useState(
    initialStage === "login" && initialRole !== null && initialRole !== "admin",
  )

  const setError = (message: string) => {
    if (errorTimeout.current !== null) {
      window.clearTimeout(errorTimeout.current)
      errorTimeout.current = null
    }

    setErrorState(message)
    if (message) {
      errorTimeout.current = window.setTimeout(() => {
        setErrorState("")
        errorTimeout.current = null
      }, 6000)
    }
  }

  useEffect(
    () => () => {
      if (errorTimeout.current !== null) {
        window.clearTimeout(errorTimeout.current)
      }
    },
    [],
  )

  const selectedRole = initialRole ?? "consumer"

  const canRegister = adminInvitationSignup || !["admin", "support", "partner"].includes(selectedRole)
  const accountRoleMismatch = Boolean(
    initialRole &&
    auth.profile &&
    !auth.profile.roles.includes(initialRole),
  )

  const startSignup = (nextIntent: SignupIntent) => {
    setIntent(initialRole === "provider" ? "supplier" : initialRole === "consumer" ? "customer" : nextIntent)

    setTermsAccepted(false)

    setError("")

    setNotice("")

    setStage("signup")
  }

  const backToLogin = () => {
    setError("")

    setNotice("")

    if (initialStage === "signup" && !adminInvitationSignup) {
      goToLogin(initialIntent === "supplier" ? "provider" : "consumer")
      return
    }

    setStage("login")
  }

  const openMobileLogin = () => {
    setError("")
    setNotice("")
    setStage("login")
    setShowMobileWelcome(false)
  }

  const openMobileSignup = (nextIntent: SignupIntent) => {
    startSignup(nextIntent)
    setShowMobileWelcome(false)
  }

  const returnToMobileWelcome = () => {
    setError("")
    setNotice("")
    setStage("login")
    setShowMobileWelcome(true)
  }

  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    const contact = identify(identifier)

    if (!contact || (adminInvitationSignup && contact.method !== "email")) {
      setError(adminInvitationSignup ? "Use the invited email address to create your administrator account." : "Enter a valid email address or Kenyan mobile number.")

      return
    }

    if (!password) {
      setError("Enter your password.")

      return
    }

    setError("")

    setBusy(true)

    auth.setRememberMe(remember)

    try {
      const message = await auth.signInWithPassword(
        contact.method,

        contact.identifier,

        password,
      )

      if (message) setError(message)
    } catch (caught) {
      setError(getErrorMessage(caught))
    } finally {
      setBusy(false)
    }
  }

  const handleSignup = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    const contact = identify(identifier)

    if (name.trim().length < 2) {
      setError("Enter your name.")

      return
    }

    if (!contact || (adminInvitationSignup && contact.method !== "email")) {
      setError(adminInvitationSignup ? "Use the invited email address to create your administrator account." : "Enter a valid email address or Kenyan mobile number.")

      return
    }

    if (password.length < 8) {
      setError("Use a password with at least 8 characters.")

      return
    }

    if (password !== confirmation) {
      setError("Your passwords do not match.")

      return
    }

    if (!termsAccepted) {
      setError("Accept both policies to create an account.")

      return
    }

    setError("")

    setBusy(true)

    auth.setRememberMe(remember)

    try {
      const result = await auth.signUp(
        contact.method,

        contact.identifier,

        password,

        name.trim(),

        intent,

        adminInvitationSignup ? adminInvitationRedirectUrl : undefined,
      )

      if (result.error) {
        setError(result.error)

        return
      }

      setActiveIdentifier(contact.identifier)

      setActiveMethod(contact.method)

      setNotice(
        contact.method === "phone"
          ? "Enter the verification code sent to your phone."
          : `Check ${contact.identifier} for a verification link to finish creating your account.`,
      )

      setStage(
        contact.method === "phone" && result.needsVerification
          ? "otp"
          : result.needsVerification
            ? "signupSent"
            : "login",
      )

      if (!result.needsVerification)
        setNotice("Your account is ready. You can now sign in.")
    } catch (caught) {
      setError(getErrorMessage(caught))
    } finally {
      setBusy(false)
    }
  }

  const handleOtp = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    if (!/^\d{6}$/.test(otp)) {
      setError("Enter the 6-digit verification code.")

      return
    }

    setError("")

    setBusy(true)

    try {
      const message = await auth.verifyOtp(activeMethod, activeIdentifier, otp)

      if (message) setError(message)
    } catch (caught) {
      setError(getErrorMessage(caught))
    } finally {
      setBusy(false)
    }
  }

  const handleOtpSignup = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    const contact = identify(identifier)

    if (name.trim().length < 2) {
      setError("Enter your name.")

      return
    }

    if (!contact || (adminInvitationSignup && contact.method !== "email")) {
      setError(adminInvitationSignup ? "Use the invited email address to create your administrator account." : "Enter a valid email address or Kenyan mobile number.")

      return
    }

    if (!termsAccepted) {
      setError("Accept both policies to create an account.")

      return
    }

    setError("")

    setBusy(true)

    try {
      const message = await auth.requestOtp(
        contact.method,
        contact.identifier,
        {
          displayName: name.trim(),

          intent,

          ...(adminInvitationSignup && adminInvitationRedirectUrl
            ? { emailRedirectTo: adminInvitationRedirectUrl }
            : {}),
        },
      )

      if (message) {
        setError(message)

        return
      }

      setActiveIdentifier(contact.identifier)

      setActiveMethod(contact.method)

      setOtp("")

      setNotice(`A verification code was sent to ${contact.identifier}.`)

      setStage("otp")
    } catch (caught) {
      setError(getErrorMessage(caught))
    } finally {
      setBusy(false)
    }
  }

  const handlePolicyAcceptance = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!termsAccepted) {
      setError("Accept the current policies to continue.")
      return
    }

    setError("")
    setBusy(true)
    try {
      await auth.acceptCurrentPolicies()
      setNotice("Your policy acceptance is saved. You can continue to OddJobs.")
    } catch (caught) {
      setError(getErrorMessage(caught))
    } finally {
      setBusy(false)
    }
  }

  const handlePolicySignOut = async () => {
    setError("")
    setBusy(true)
    try {
      await auth.signOut()
    } catch (caught) {
      setError(getErrorMessage(caught))
    } finally {
      setBusy(false)
    }
  }

  const sendOtp = async () => {
    const contact = identify(identifier)

    if (!contact) {
      setError("Enter a valid email address or Kenyan mobile number.")

      return
    }

    setError("")

    setBusy(true)

    try {
      const message = await auth.requestOtp(contact.method, contact.identifier)

      if (message) {
        setError(message)

        return
      }

      setActiveIdentifier(contact.identifier)

      setActiveMethod(contact.method)

      setOtp("")

      setNotice(`A verification code was sent to ${contact.identifier}.`)

      setStage("otp")
    } catch (caught) {
      setError(getErrorMessage(caught))
    } finally {
      setBusy(false)
    }
  }

  const sendPasswordReset = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    const contact = identify(identifier)

    if (!contact || contact.method !== "email") {
      setError("Enter the email address linked to your account.")

      return
    }

    setError("")

    setBusy(true)

    try {
      const message = await auth.requestPasswordReset(contact.identifier)

      if (message) setError(message)
      else
        setNotice(
          "If an account exists for that email, a reset link is on its way.",
        )
    } catch (caught) {
      setError(getErrorMessage(caught))
    } finally {
      setBusy(false)
    }
  }

  const updatePassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    if (password.length < 8) {
      setError("Use a password with at least 8 characters.")

      return
    }

    if (password !== confirmation) {
      setError("Your passwords do not match.")

      return
    }

    setError("")

    setBusy(true)

    try {
      const message = await auth.updatePassword(password)

      if (message) setError(message)
      else {
        setNotice("Your password has been updated.")

        setStage("recoveryDone")
      }
    } catch (caught) {
      setError(getErrorMessage(caught))
    } finally {
      setBusy(false)
    }
  }

  const socialSignIn = async (provider: OAuthProvider) => {
    setError("")

    setBusy(true)

    auth.setRememberMe(remember)

    try {
      const message = await auth.signInWithOAuth(provider)

      if (message) setError(message)
    } catch (caught) {
      setError(getErrorMessage(caught))
    } finally {
      setBusy(false)
    }
  }

  const resendOtp = async () => {
    setError("")

    setNotice("")

    setBusy(true)

    try {
      const message = await auth.resendOtp(activeMethod, activeIdentifier)

      if (message) setError(message)
      else setNotice("A new verification code was sent.")
    } catch (caught) {
      setError(getErrorMessage(caught))
    } finally {
      setBusy(false)
    }
  }

  const renderPasswordFields = (confirm = false) => (
    <>
      <label className="auth-field">
        <span>{confirm ? "New password" : "Password"}</span>
        <span className="auth-password-wrap">
          <input
            type={showPassword ? "text" : "password"}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete={confirm ? "new-password" : "current-password"}
            minLength={8}
            required
          />
          <button
            className="auth-show-password"
            type="button"
            onClick={() => setShowPassword((shown) => !shown)}
            aria-label={showPassword ? "Hide password" : "Show password"}
          >
            {showPassword ? "Hide" : "Show"}
          </button>
        </span>
      </label>
      {(confirm || stage === "signup") && (
        <label className="auth-field">
          <span>Confirm password</span>
          <input
            type={showPassword ? "text" : "password"}
            value={confirmation}
            onChange={(event) => setConfirmation(event.target.value)}
            autoComplete="new-password"
            minLength={8}
            required
          />
        </label>
      )}
    </>
  )

  return (
    <main className="auth-experience">
      <section className="auth-art" aria-label="OddJobs marketplace">
        <div className="auth-art-frame">
          <img
            src={`${import.meta.env.BASE_URL}oddjobs-auth-art.jpg`}
            alt="OddJobs: Find. Hire. Get it done. Trusted local service professionals."
          />
        </div>
      </section>
      <section
        className={`mobile-auth-welcome${showMobileWelcome ? "" : " mobile-auth-welcome-hidden"}`}
        aria-label="Welcome to OddJobs"
      >
        <div className="mobile-auth-brand">
          {logoFailed ? (
            <div className="auth-panel-brand-fallback" aria-label="OddJobs.com">
              <strong>OddJobs.com</strong>
              <span>Building doors where none exist.</span>
            </div>
          ) : (
            <img
              src={`${import.meta.env.BASE_URL}oddjobs-logo.png`}
              alt="OddJobs.com — Building doors where none exist."
              onError={() => setLogoFailed(true)}
            />
          )}
        </div>
        <div className="mobile-auth-art">
          <img
            src={`${import.meta.env.BASE_URL}oddjobs-auth-art.jpg`}
            alt=""
          />
        </div>
        <div className="mobile-auth-intro">
          <h1>Hire a worker or find work.</h1>
          <p>Post a job and choose a worker, or bid on jobs and do the work.</p>
        </div>
        <div className="mobile-auth-actions">
          <button type="button" className="auth-submit" onClick={openMobileLogin}>
            Log in
          </button>
          {canRegister && initialRole !== "provider" && (
            <button
              type="button"
              className="mobile-auth-signup"
              onClick={() => openMobileSignup("customer")}
            >
              Hire a worker
            </button>
          )}
        </div>
        {canRegister && initialRole === "provider" && (
          <button
            type="button"
            className="mobile-auth-supplier"
            onClick={() => openMobileSignup("supplier")}
          >
            Find work
          </button>
        )}
        <button
          type="button"
          className="auth-workspace-link"
          onClick={() => chooseWorkspace("admin")}
        >
          Staff sign-in
        </button>
        <button type="button" className="mobile-auth-home" onClick={goHome}>
          Back to OddJobs home
        </button>
      </section>
      <section
        className={`auth-panel${showMobileWelcome ? " auth-panel-mobile-hidden" : ""}`}
      >
        {initialStage === "login" &&
          initialRole !== null &&
          !showMobileWelcome &&
          (stage === "login" || stage === "signup") && (
            <button
              type="button"
              className="mobile-auth-back"
              onClick={returnToMobileWelcome}
            >
              ← Back
            </button>
          )}
        <div className="auth-panel-brand">
          {logoFailed ? (
            <div className="auth-panel-brand-fallback" aria-label="OddJobs.com">
              <strong>OddJobs.com</strong>
              <span>Building doors where none exist.</span>
            </div>
          ) : (
            <img
              src={`${import.meta.env.BASE_URL}oddjobs-logo.png`}
              alt="OddJobs.com — Building doors where none exist."
              onError={() => setLogoFailed(true)}
            />
          )}
        </div>
        <div className="auth-form-card">
          {adminInvitationSignup && <div className="admin-invite-auth-note"><strong>Admin account invitation</strong><span>Sign up or sign in using the invited email{initialIdentifier ? `: ${initialIdentifier}` : " address"}. Admin access activates after the one-time link is validated.</span></div>}
          {["login", "role", "signup"].includes(stage) && (
            <button type="button" className="auth-back auth-home-link" onClick={goHome}>
              ← OddJobs home
            </button>
          )}
          {initialRole && initialStage !== "signup" && (stage === "login" || stage === "signup") && (
            <button
              type="button"
              className="auth-back"
              onClick={changeWorkspace}
            >
              ← Change workspace
            </button>
          )}

          {stage === "role" && (
            <>
              <p className="auth-accent-line" />
              <h1>What would you like to do?</h1>
              <p className="auth-subtitle">
                Choose whether you need work done or want to do the work.
              </p>
              {(["consumer", "provider"] as const).map((role) => (
                <button
                  type="button"
                  className="auth-role-choice"
                  key={role}
                  onClick={() => chooseWorkspace(role)}
                >
                  <span>
                    <strong>{role === "consumer" ? "Hire a worker" : "Find work"}</strong>
                    <small>
                      {role === "consumer"
                        ? "Post a job, compare worker bids, and choose who will do the work."
                        : "Browse jobs, submit bids, and manage work awarded to you."}
                    </small>
                  </span>
                  <span aria-hidden="true">→</span>
                </button>
              ))}
              <button
                type="button"
                className="auth-role-choice"
                onClick={() => chooseWorkspace("admin")}
              >
                Staff sign-in
                <span aria-hidden="true">→</span>
              </button>
              <p className="auth-terms">
                Provider profiles are reviewed before quoting. Staff accounts are
                created by OddJobs; there is no public staff registration.
              </p>
            </>
          )}

          {stage === "policyConsent" && (
            <>
              <p className="auth-accent-line" />
              <h1>Accept our updated policies</h1>
              <p className="auth-subtitle">
                You can review the policies below. Check the box to accept and
                continue.
              </p>
              <form className="auth-form" onSubmit={handlePolicyAcceptance}>
                <div className="auth-terms-consent">
                  <label className="auth-remember">
                    <input
                      type="checkbox"
                      checked={termsAccepted}
                      onChange={(event) =>
                        setTermsAccepted(event.target.checked)
                      }
                      required
                    />
                    <span>
                      I agree to the Terms &amp; Conditions and acknowledge the
                      Privacy Policy.
                    </span>
                  </label>
                  <div className="auth-policy-links">
                    <button
                      type="button"
                      className="auth-text-button"
                      onClick={() => {
                        setActivePolicy("terms")
                        setTermsOpen(true)
                      }}
                    >
                      Review Terms &amp; Conditions
                    </button>
                    <button
                      type="button"
                      className="auth-text-button"
                      onClick={() => {
                        setActivePolicy("privacy")
                        setTermsOpen(true)
                      }}
                    >
                      Review Privacy Policy
                    </button>
                  </div>
                </div>
                <button className="auth-submit" disabled={busy || !termsAccepted}>
                  {busy ? "Saving acceptance..." : "Accept and continue"}
                </button>
              </form>
              <button
                type="button"
                className="auth-otp-link"
                onClick={() => void handlePolicySignOut()}
                disabled={busy}
              >
                Sign out instead
              </button>
            </>
          )}

          {stage === "login" && (
            <>
              <p className="auth-accent-line" />
              <h1>
                {initialRole === "admin" || initialRole === "support"
                  ? "Staff sign-in"
                  : initialRole === "provider"
                    ? "Find work sign in"
                    : initialRole === "consumer"
                      ? "Hire a worker sign in"
                      : "Sign in to OddJobs"}
              </h1>
              {initialRole === null && (
                <p className="auth-subtitle">
                  Sign in to continue to your hirer, worker, or admin workspace.
                </p>
              )}
              {initialRole === "consumer" && (
                <p className="auth-subtitle">
                  Post jobs, review worker bids, and manage work you hire out.
                </p>
              )}
              {initialRole === "provider" && (
                <p className="auth-subtitle">
                  Sign in to find jobs, submit bids, and manage your awarded work.
                </p>
              )}
              {accountRoleMismatch && (
                <div className="auth-inline-note" role="alert">
                  <p>
                    This account does not have access to the {workspaceLabels[initialRole]} workspace.
                    Sign in with an account that has this role, or sign out to use a
                    different account.
                  </p>
                  <button
                    type="button"
                    className="auth-text-button"
                    onClick={() =>
                      void auth
                        .signOut()
                        .then(() => {
                          setError("")
                          setNotice("You are signed out. Enter the account for this workspace.")
                        })
                        .catch((caught: unknown) =>
                          setError(
                            caught instanceof Error
                              ? caught.message
                              : "Could not sign out.",
                          ),
                        )
                    }
                  >
                    Sign out of this account
                  </button>
                </div>
              )}
              {initialRole &&
                ["admin", "support", "partner"].includes(initialRole) && (
                  <p className="auth-inline-note">
                    This workspace is restricted. Access is checked after
                    sign-in.
                  </p>
                )}
              <form className="auth-form" onSubmit={handleLogin}>
                {initialRole === "admin" ? (
                  <label className="auth-field">
                    <span>Admin email</span>
                    <input
                      type="email"
                      value={identifier}
                      onChange={(event) => setIdentifier(event.target.value)}
                      autoComplete="username"
                      placeholder="Enter your staff email"
                      required
                    />
                  </label>
                ) : (
                  <label className="auth-field">
                    <span>Email address or phone number</span>
                    <input
                      type="text"
                      value={identifier}
                      onChange={(event) => setIdentifier(event.target.value)}
                      autoComplete="username"
                      placeholder="Email Address or Phone Number"
                      required
                    />
                  </label>
                )}
                {renderPasswordFields()}
                <div className="auth-options">
                  <label className="auth-remember">
                    <input
                      type="checkbox"
                      checked={remember}
                      onChange={(event) => {
                        setRemember(event.target.checked)

                        auth.setRememberMe(event.target.checked)
                      }}
                    />
                    <span>Remember Me</span>
                  </label>
                  <button
                    type="button"
                    className="auth-text-button"
                    onClick={() => {
                      setError("")

                      setNotice("")

                      setStage("forgot")
                    }}
                  >
                    Forgot Password?
                  </button>
                </div>
                <button className="auth-submit" disabled={busy}>
                  {busy ? "Signing in..." : "➜  Login"}
                </button>
              </form>
              {initialRole !== "admin" && initialRole !== "provider" && <><div className="auth-divider">
                <span>or</span>
              </div>
              <div className="auth-socials">
                <button
                  type="button"
                  onClick={() => void socialSignIn("google")}
                  disabled={busy}
                >
                  <b className="auth-google-mark" aria-hidden="true">
                    G
                  </b>{" "}
                  Continue with Google
                </button>
                <button
                  type="button"
                  onClick={() => void socialSignIn("apple")}
                  disabled={busy}
                >
                  <svg
                    className="auth-apple-mark"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path
                      fill="currentColor"
                      d="M16.4 12.7c0-2 1.6-3 1.7-3.1a3.7 3.7 0 0 0-2.9-1.6c-1.2-.1-2.3.7-2.9.7s-1.5-.7-2.5-.7A3.8 3.8 0 0 0 6.6 10c-1.4 2.4-.4 6 1 7.9.7.9 1.4 1.8 2.3 1.8.9 0 1.3-.6 2.5-.6 1.1 0 1.5.6 2.5.6.9 0 1.5-.9 2.2-1.8.8-1 1.1-2 1.1-2.1-.1 0-2.1-.8-2.1-3.1zM14.4 6.4c.5-.6.9-1.4.8-2.2-.7 0-1.5.5-2 1.1-.4.5-.8 1.3-.7 2.1.8.1 1.5-.4 1.9-1z"
                    />
                  </svg>
                  Continue with Apple
                </button>
              </div></>}
              {adminInvitationSignup && initialRole === "admin" && <div className="auth-signup-links"><button type="button" className="auth-text-button" onClick={() => startSignup("customer")}>Create an admin account <span aria-hidden="true">→</span></button></div>}
              {canRegister && !adminInvitationSignup && initialRole !== null && (
                <div className="auth-signup-links">
                  {initialRole === "consumer" && <p>
                    Don’t have an account?{" "}
                    <button
                      type="button"
                      className="auth-text-button"
                      onClick={() => startSignup("customer")}
                    >
                      Create a hirer account <span aria-hidden="true">→</span>
                    </button>
                  </p>}
                  {initialRole === "provider" && <button
                    type="button"
                    className="auth-supplier-button"
                    onClick={() => startSignup("supplier")}
                  >
                    <span aria-hidden="true">▣</span> Create a worker account{" "}
                    <span aria-hidden="true">→</span>
                  </button>}
                </div>
              )}
              {initialRole === null && (
                <div className="auth-signup-links auth-account-types">
                  <p>New to OddJobs? Create an account.</p>
                  <button type="button" className="auth-supplier-button" onClick={() => createAccount("consumer")}>
                    Create a hirer account <span aria-hidden="true">→</span>
                  </button>
                  <button type="button" className="auth-supplier-button" onClick={() => createAccount("provider")}>
                    Create a worker account <span aria-hidden="true">→</span>
                  </button>
                  <p className="auth-inline-note">
                    Staff use their provisioned account.{" "}
                    <button type="button" className="auth-text-button" onClick={() => goToLogin("admin")}>
                      Staff sign in
                    </button>
                    {" "}sets the destination to the admin workspace; access is checked after sign-in.
                  </p>
                </div>
              )}
              {initialRole !== "admin" && <button
                type="button"
                className="auth-otp-link"
                onClick={() => void sendOtp()}
                disabled={busy}
              >
                Use a one-time code instead
              </button>}
              {initialRole === "admin" && <p className="auth-inline-note">{adminInvitationSignup ? "Sign in with the invited email address. The one-time link grants admin access after verification." : "Staff accounts are provisioned by an OddJobs administrator."}</p>}
            </>
          )}

          {stage === "signup" && (
            <>
              <button type="button" className="auth-back" onClick={backToLogin}>
                {adminInvitationSignup ? "Already have an account? Sign in" : "← Back to login"}
              </button>
              <p className="auth-accent-line" />
              <h1>
                {adminInvitationSignup ? "Create your admin account" : intent === "supplier"
                  ? "Create a worker account"
                  : "Create your account"}
              </h1>
              <p className="auth-subtitle">
                {adminInvitationSignup ? "Create your account with the email address on your invitation. Your assigned admin access activates after you verify your email and redeem the one-time link." : intent === "supplier"
                  ? "Create an account to offer your services. Next, add your skills and experience so hirers can learn about your work."
                  : "Create a hirer account to post jobs, compare worker bids, and choose who does the work."}
              </p>
              <p className="auth-inline-note">
                {adminInvitationSignup ? "Creating this account alone does not grant admin access. The invitation is checked against your verified account email and can only be used once." : intent === "supplier" ? "You can use this account to hire workers too. After you apply, we’ll review your profile before you can start finding jobs. Identity verification is a separate step." : "Your OddJobs account can use any workspace assigned to it. You can apply to add worker access later."}
              </p>
              <form className="auth-form" onSubmit={handleSignup}>
                <label className="auth-field">
                  <span>Full name</span>
                  <input
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    autoComplete="name"
                    maxLength={120}
                    required
                  />
                </label>
                <label className="auth-field">
                  <span>{adminInvitationSignup ? "Invited email address" : "Email address or phone number"}</span>
                  <input
                    type={adminInvitationSignup ? "email" : "text"}
                    value={identifier}
                    onChange={(event) => setIdentifier(event.target.value)}
                    autoComplete="username"
                    placeholder={adminInvitationSignup ? "Enter the email that received this link" : "Email Address or Phone Number"}
                    required
                  />
                </label>
                {renderPasswordFields(true)}
                <label className="auth-remember">
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(event) => {
                      setRemember(event.target.checked)

                      auth.setRememberMe(event.target.checked)
                    }}
                  />
                  <span>Remember Me</span>
                </label>
                <div className="auth-terms-consent">
                  <label className="auth-remember">
                    <input
                      type="checkbox"
                      checked={termsAccepted}
                      onChange={(event) =>
                        setTermsAccepted(event.target.checked)
                      }
                      required
                    />
                    <span>
                      I agree to the Terms &amp; Conditions and acknowledge the
                      Privacy Policy.
                    </span>
                  </label>
                  <div className="auth-policy-links">
                    <button
                      type="button"
                      className="auth-text-button"
                      onClick={() => {
                        setActivePolicy("terms")
                        setTermsOpen(true)
                      }}
                    >
                      Review Terms &amp; Conditions
                    </button>
                    <button
                      type="button"
                      className="auth-text-button"
                      onClick={() => {
                        setActivePolicy("privacy")
                        setTermsOpen(true)
                      }}
                    >
                      Review Privacy Policy
                    </button>
                  </div>
                </div>
                <button className="auth-submit" disabled={busy}>
                  {busy
                    ? "Creating account..."
                    : adminInvitationSignup
                      ? "Create admin account"
                      : intent === "supplier"
                      ? "Create worker account"
                      : "Create hirer account"}
                </button>
              </form>
              <p className="auth-terms">
                Agree to the Terms &amp; Conditions and Privacy Policy to create
                an account. Reviewing the full documents is optional.
              </p>
              <button
                type="button"
                className="auth-otp-link"
                onClick={() => {
                  setError("")

                  setNotice("")

                  setStage("signupOtp")
                }}
              >
                Sign up with a one-time code instead
              </button>
            </>
          )}

          {stage === "signupOtp" && (
            <>
              <button
                type="button"
                className="auth-back"
                onClick={() => setStage("signup")}
              >
                ← Back to password signup
              </button>
              <p className="auth-accent-line" />
              <h1>{adminInvitationSignup ? "Create admin account with a code" : "Sign up with a code"}</h1>
              <p className="auth-subtitle">
                {adminInvitationSignup ? "We’ll send a verification code to the invited email address. Admin access activates after the invitation is validated." : "We’ll send a one-time verification code to your email or phone."}
              </p>
              <form className="auth-form" onSubmit={handleOtpSignup}>
                <label className="auth-field">
                  <span>Full name</span>
                  <input
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    autoComplete="name"
                    maxLength={120}
                    required
                  />
                </label>
                <label className="auth-field">
                  <span>{adminInvitationSignup ? "Invited email address" : "Email address or phone number"}</span>
                  <input
                    type={adminInvitationSignup ? "email" : "text"}
                    value={identifier}
                    onChange={(event) => setIdentifier(event.target.value)}
                    autoComplete="username"
                    placeholder={adminInvitationSignup ? "Enter the email that received this link" : "Email Address or Phone Number"}
                    required
                  />
                </label>
                <div className="auth-terms-consent">
                  <label className="auth-remember">
                    <input
                      type="checkbox"
                      checked={termsAccepted}
                      onChange={(event) =>
                        setTermsAccepted(event.target.checked)
                      }
                      required
                    />
                    <span>
                      I agree to the Terms &amp; Conditions and acknowledge the
                      Privacy Policy.
                    </span>
                  </label>
                  <div className="auth-policy-links">
                    <button
                      type="button"
                      className="auth-text-button"
                      onClick={() => {
                        setActivePolicy("terms")
                        setTermsOpen(true)
                      }}
                    >
                      Review Terms &amp; Conditions
                    </button>
                    <button
                      type="button"
                      className="auth-text-button"
                      onClick={() => {
                        setActivePolicy("privacy")
                        setTermsOpen(true)
                      }}
                    >
                      Review Privacy Policy
                    </button>
                  </div>
                </div>
                <button className="auth-submit" disabled={busy}>
                  {busy ? "Sending code..." : adminInvitationSignup ? "Create admin account" : "Send verification code"}
                </button>
              </form>
            </>
          )}

          {stage === "otp" && (
            <>
              <button type="button" className="auth-back" onClick={backToLogin}>
                ← Back to login
              </button>
              <p className="auth-accent-line" />
              <h1>Verify your account</h1>
              <p className="auth-subtitle">
                {notice || `Enter the code sent to ${activeIdentifier}.`}
              </p>
              <form className="auth-form" onSubmit={handleOtp}>
                <label className="auth-field">
                  <span>6-digit verification code</span>
                  <input
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    value={otp}
                    maxLength={6}
                    onChange={(event) =>
                      setOtp(event.target.value.replace(/\D/g, "").slice(0, 6))
                    }
                    required
                  />
                </label>
                <button className="auth-submit" disabled={busy}>
                  {busy ? "Verifying..." : "Verify and continue"}
                </button>
              </form>
              <button
                type="button"
                className="auth-text-button auth-centered"
                onClick={() => void resendOtp()}
                disabled={busy}
              >
                Resend code
              </button>
            </>
          )}

          {stage === "signupSent" && (
            <>
              <p className="auth-accent-line" />
              <h1>Check your inbox</h1>
              <p className="auth-subtitle">{notice}</p>
              <button
                type="button"
                className="auth-submit"
                onClick={backToLogin}
              >
                Back to login
              </button>
            </>
          )}

          {stage === "forgot" && (
            <>
              <button type="button" className="auth-back" onClick={backToLogin}>
                ← Back to login
              </button>
              <p className="auth-accent-line" />
              <h1>Reset your password</h1>
              <p className="auth-subtitle">
                We’ll send a secure reset link to your account email.
              </p>
              <form className="auth-form" onSubmit={sendPasswordReset}>
                <label className="auth-field">
                  <span>Email address</span>
                  <input
                    type="email"
                    value={identifier}
                    onChange={(event) => setIdentifier(event.target.value)}
                    autoComplete="email"
                    required
                  />
                </label>
                <button className="auth-submit" disabled={busy}>
                  {busy ? "Sending..." : "Send reset link"}
                </button>
              </form>
            </>
          )}

          {stage === "recovery" && (
            <>
              <p className="auth-accent-line" />
              <h1>Choose a new password</h1>
              <p className="auth-subtitle">
                Use at least 8 characters for your new password.
              </p>
              <form className="auth-form" onSubmit={updatePassword}>
                {renderPasswordFields(true)}
                <button className="auth-submit" disabled={busy}>
                  {busy ? "Updating..." : "Update password"}
                </button>
              </form>
            </>
          )}

          {stage === "recoveryDone" && (
            <>
              <p className="auth-accent-line" />
              <h1>Password updated</h1>
              <p className="auth-subtitle">
                Your password has been changed securely.
              </p>
              <button
                type="button"
                className="auth-submit"
                onClick={auth.completePasswordRecovery}
              >
                Continue to OddJobs
              </button>
            </>
          )}

          {error && (
            <div className="auth-error-toast" role="alert">
              <p>{error}</p>
              <button
                type="button"
                aria-label="Dismiss error message"
                onClick={() => setError("")}
              >
                ×
              </button>
            </div>
          )}
          {notice && stage !== "otp" && stage !== "signupSent" && (
            <p className="auth-feedback" role="status">
              {notice}
            </p>
          )}
          <p className="auth-terms auth-privacy">
            Secure &amp; Reliable · Your data is safe with us
          </p>
        </div>
      </section>
      <TermsDialog
        open={termsOpen}
        policy={activePolicy}
        onClose={() => setTermsOpen(false)}
      />
    </main>
  )
}
