import { createHash } from "node:crypto"

import type { FastifyInstance } from "fastify"

import rawBody from "fastify-raw-body"

import { Webhook, WebhookVerificationError } from "standardwebhooks"

import { z } from "zod"

import { renderTransactionalEmail } from "./template.js"

import { EmailDeliveryError, type EmailSender } from "./types.js"

const optionalEmail = z.preprocess(
  (value) =>
    typeof value === "string" && value.trim() === "" ? undefined : value,

  z.string().trim().email().optional(),
)

const AuthEmailActionSchema = z.enum([
  "signup",

  "invite",

  "magiclink",

  "recovery",

  "email_change",

  "email",

  "reauthentication",

  "password_changed_notification",

  "email_changed_notification",

  "phone_changed_notification",

  "identity_linked_notification",

  "identity_unlinked_notification",

  "mfa_factor_enrolled_notification",

  "mfa_factor_unenrolled_notification",
])

type AuthEmailAction = z.infer<typeof AuthEmailActionSchema>

const AuthEmailHookPayloadSchema = z
  .object({
    user: z
      .object({
        email: optionalEmail,

        new_email: optionalEmail,
      })
      .passthrough(),

    email_data: z
      .object({
        token_hash: z.string(),

        token_hash_new: z.string(),

        redirect_to: z.string().url(),

        email_action_type: AuthEmailActionSchema,

        old_email: optionalEmail,
      })
      .passthrough(),
  })
  .passthrough()

const authEmailCopy: Record<AuthEmailAction, {
  subject: string
  title: string
  body: string
  actionLabel: string
}> = {
  signup: {
    subject: "Confirm your OddJobs account",

    title: "Confirm your email address",

    body: "Confirm your email address to finish setting up your OddJobs account.",

    actionLabel: "Confirm email",
  },

  invite: {
    subject: "Your OddJobs invitation",

    title: "Accept your OddJobs invitation",

    body: "Use this secure link to accept your invitation and continue to OddJobs.",

    actionLabel: "Accept invitation",
  },

  magiclink: {
    subject: "Your OddJobs sign-in link",

    title: "Sign in to OddJobs",

    body: "Use this secure link to sign in. If you did not request it, you can ignore this email.",

    actionLabel: "Sign in",
  },

  recovery: {
    subject: "Reset your OddJobs password",

    title: "Choose a new password",

    body: "Use this secure link to reset your OddJobs password. If you did not request a reset, you can ignore this email.",

    actionLabel: "Reset password",
  },

  email_change: {
    subject: "Confirm your OddJobs email change",

    title: "Confirm your email change",

    body: "Use this secure link to confirm the requested email address change.",

    actionLabel: "Confirm email change",
  },

  email: {
    subject: "Confirm your OddJobs email",

    title: "Confirm your email address",

    body: "Use this secure link to confirm your email address.",

    actionLabel: "Confirm email",
  },

  reauthentication: {
    subject: "Verify your OddJobs account",

    title: "Confirm it is you",

    body: "Use this secure link to verify your identity and continue.",

    actionLabel: "Verify identity",
  },

  password_changed_notification: {
    subject: "Your OddJobs password changed",

    title: "Your password was changed",

    body: "The password for your OddJobs account was changed. If you did not make this change, open OddJobs and secure your account.",

    actionLabel: "Open OddJobs",
  },

  email_changed_notification: {
    subject: "Your OddJobs email address changed",

    title: "Your email address was changed",

    body: "The email address for your OddJobs account was changed. If you did not make this change, contact OddJobs Support.",

    actionLabel: "Open OddJobs",
  },

  phone_changed_notification: {
    subject: "Your OddJobs phone number changed",

    title: "Your phone number was changed",

    body: "The phone number for your OddJobs account was changed. If you did not make this change, contact OddJobs Support.",

    actionLabel: "Open OddJobs",
  },

  identity_linked_notification: {
    subject: "A sign-in method was linked to OddJobs",

    title: "A sign-in method was linked",

    body: "A new sign-in method was linked to your OddJobs account. If you did not make this change, secure your account.",

    actionLabel: "Open OddJobs",
  },

  identity_unlinked_notification: {
    subject: "A sign-in method was removed from OddJobs",

    title: "A sign-in method was removed",

    body: "A sign-in method was removed from your OddJobs account. If you did not make this change, secure your account.",

    actionLabel: "Open OddJobs",
  },

  mfa_factor_enrolled_notification: {
    subject: "Two-factor authentication enabled",

    title: "Two-factor authentication was enabled",

    body: "Two-factor authentication was enabled for your OddJobs account. If you did not make this change, secure your account.",

    actionLabel: "Open OddJobs",
  },

  mfa_factor_unenrolled_notification: {
    subject: "Two-factor authentication disabled",

    title: "Two-factor authentication was disabled",

    body: "Two-factor authentication was disabled for your OddJobs account. If you did not make this change, secure your account.",

    actionLabel: "Open OddJobs",
  },
}

type AuthEmail = {
  to: string

  subject: string

  title: string

  body: string

  actionLabel: string

  actionUrl: string
}

function verifierSecret(secret: string): string {
  return secret.startsWith("v1,") ? secret.slice(3) : secret
}

function getVerifiedActionUrl(
  supabaseUrl: string,

  redirectTo: string,

  tokenHash: string,

  action: AuthEmailAction,
): string {
  if (!tokenHash) {
    throw new EmailDeliveryError("auth_email_token_missing", false)
  }

  const url = new URL("/auth/v1/verify", supabaseUrl)

  url.searchParams.set("token", tokenHash)

  url.searchParams.set("type", action)

  url.searchParams.set("redirect_to", redirectTo)

  return url.toString()
}

function createAuthEmails(
  payload: z.infer<typeof AuthEmailHookPayloadSchema>,

  supabaseUrl: string,

  webOrigin: string,
): AuthEmail[] {
  const { email, new_email: newEmail } = payload.user

  const emailData = payload.email_data

  const action = emailData.email_action_type

  const copy = authEmailCopy[action]

  const appUrl = new URL("/", webOrigin).toString()

  const authEmail = (
    to: string,

    actionUrl: string,

    body = copy.body,

    title = copy.title,
  ): AuthEmail => ({
    to,

    subject: copy.subject,

    title,

    body,

    actionLabel: copy.actionLabel,

    actionUrl,
  })

  if (action === "email_change") {
    if (email && newEmail && emailData.token_hash_new && emailData.token_hash) {
      return [
        authEmail(
          email,

          getVerifiedActionUrl(
            supabaseUrl,

            emailData.redirect_to,

            emailData.token_hash_new,

            action,
          ),

          "Confirm this email change from your current email address.",

          "Confirm this change",
        ),

        authEmail(
          newEmail,

          getVerifiedActionUrl(
            supabaseUrl,

            emailData.redirect_to,

            emailData.token_hash,

            action,
          ),

          "Confirm this new address to finish changing your OddJobs email.",

          "Confirm new email",
        ),
      ]
    }

    const recipient = newEmail ?? email

    const tokenHash = emailData.token_hash || emailData.token_hash_new

    if (!recipient) {
      throw new EmailDeliveryError("auth_email_recipient_missing", false)
    }

    return [
      authEmail(
        recipient,

        getVerifiedActionUrl(supabaseUrl, emailData.redirect_to, tokenHash, action),
      ),
    ]
  }

  if (!email) {
    throw new EmailDeliveryError("auth_email_recipient_missing", false)
  }

  if (
    action === "signup" ||
    action === "invite" ||
    action === "magiclink" ||
    action === "recovery" ||
    action === "email" ||
    action === "reauthentication"
  ) {
    return [
      authEmail(
        email,

        getVerifiedActionUrl(
          supabaseUrl,

          emailData.redirect_to,

          emailData.token_hash,

          action,
        ),
      ),
    ]
  }

  const recipients =
    action === "email_changed_notification"
      ? [
          ...new Set(
            [email, emailData.old_email].filter((value): value is string =>
              Boolean(value),
            ),
          ),
        ]
      : [email]

  return recipients.map((recipient) => authEmail(recipient, appUrl))
}

export async function sendSupabaseAuthEmailHook(input: {
  rawBody: string | Buffer

  headers: Record<string, string>

  hookSecret: string

  supabaseUrl: string

  webOrigin: string

  sender: EmailSender
}): Promise<void> {
  const webhook = new Webhook(verifierSecret(input.hookSecret))

  webhook.verify(input.rawBody, input.headers, { jsonParse: false })

  let decodedPayload: unknown

  try {
    decodedPayload = JSON.parse(
      typeof input.rawBody === "string"
        ? input.rawBody
        : input.rawBody.toString("utf8"),
    )
  } catch {
    throw new EmailDeliveryError("invalid_auth_email_hook_payload", false)
  }

  const parsedPayload = AuthEmailHookPayloadSchema.safeParse(decodedPayload)

  if (!parsedPayload.success) {
    throw new EmailDeliveryError("invalid_auth_email_hook_payload", false)
  }

  const messages = createAuthEmails(
    parsedPayload.data,

    input.supabaseUrl,

    input.webOrigin,
  )

  const webhookId = input.headers["webhook-id"]

  for (const message of messages) {
    const rendered = await renderTransactionalEmail({
      title: message.title,

      body: message.body,

      actionUrl: message.actionUrl,

      actionLabel: message.actionLabel,

      footerText:
        "This security email was sent because of an action on your OddJobs account.",
    })

    const idempotencyKey = createHash("sha256")

      .update(`${webhookId}:${message.to.toLowerCase()}`)

      .digest("hex")

    await input.sender.send({
      idempotencyKey,

      to: message.to,

      subject: message.subject,

      ...rendered,
    })
  }
}

export async function registerSupabaseAuthEmailHook(
  app: FastifyInstance,

  input: {
    hookSecret: string

    supabaseUrl: string

    webOrigin: string

    sender: EmailSender
  },
): Promise<void> {
  const webhook = new Webhook(verifierSecret(input.hookSecret))

  await app.register(async (routes) => {
    await routes.register(rawBody, {
      field: "rawBody",

      global: false,

      encoding: false,

      runFirst: true,
    })

    routes.post(
      "/v1/hooks/supabase/auth-email",

      { config: { rawBody: true } },

      async (request, reply) => {
        const challenge = request.headers["webhook-challenge"]

        if (typeof challenge === "string") {
          return reply

            .header(
              "webhook-challenge-response",

              webhook.endpointVerificationResponse(challenge),
            )

            .code(204)

            .send()
        }

        const rawRequestBody = request.rawBody

        if (!rawRequestBody) {
          request.log.error("Supabase Auth hook raw body was not captured")

          return reply.code(500).send({ error: "hook_body_unavailable" })
        }

        const headers = {
          "webhook-id": request.headers["webhook-id"],

          "webhook-timestamp": request.headers["webhook-timestamp"],

          "webhook-signature": request.headers["webhook-signature"],
        }

        if (
          typeof headers["webhook-id"] !== "string" ||
          typeof headers["webhook-timestamp"] !== "string" ||
          typeof headers["webhook-signature"] !== "string"
        ) {
          return reply.code(401).send({ error: "invalid_signature" })
        }

        try {
          await sendSupabaseAuthEmailHook({
            rawBody: rawRequestBody,

            headers: {
              "webhook-id": headers["webhook-id"],

              "webhook-timestamp": headers["webhook-timestamp"],

              "webhook-signature": headers["webhook-signature"],
            },

            ...input,
          })

          return reply.code(200).send()
        } catch (error) {
          if (error instanceof WebhookVerificationError) {
            request.log.warn("Rejected Supabase Auth email hook signature")

            return reply.code(401).send({ error: "invalid_signature" })
          }

          if (error instanceof EmailDeliveryError) {
            request.log.error(
              { errorCode: error.code },

              "Supabase Auth email hook could not send the message",
            )

            if (error.code === "invalid_auth_email_hook_payload") {
              return reply.code(400).send({ error: error.code })
            }

            return reply.code(error.retryable ? 503 : 502).send({
              error: "auth_email_delivery_failed",
            })
          }

          request.log.error(
            error,
            "Unexpected Supabase Auth email hook failure",
          )

          return reply.code(500).send({ error: "auth_email_delivery_failed" })
        }
      },
    )
  })
}
