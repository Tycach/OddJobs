import assert from "node:assert/strict"

import test from "node:test"
import Fastify from "fastify"
import { Webhook, WebhookVerificationError } from "standardwebhooks"

import { loadConfig } from "../src/config.js"
import {
  registerSupabaseAuthEmailHook,
  sendSupabaseAuthEmailHook,
} from "../src/email/auth-email-hook.js"
import { EmailOutboxWorker } from "../src/email/outbox-worker.js"

import {
  EmailDeliveryError,
  type EmailOutboxEvent,
  type EmailOutboxStore,
  type EmailMessage,
} from "../src/email/types.js"

const AUTH_HOOK_SECRET = `v1,whsec_${Buffer.from("oddjobs-test-hook-secret").toString("base64")}`

function createAuthHookPayload(
  action: string,
  overrides: {
    user?: Record<string, string>
    emailData?: Record<string, string>
  } = {},
): string {
  return JSON.stringify({
    user: {
      id: "user-1",
      email: "member@example.com",
      ...overrides.user,
    },
    email_data: {
      token: "123456",
      token_hash: "abcdef0123456789abcdef0123456789",
      redirect_to: "https://oddjobs.example/",
      email_action_type: action,
      site_url: "https://oddjobs.example",
      token_new: "654321",
      token_hash_new: "fedcba9876543210fedcba9876543210",
      old_email: "",
      ...overrides.emailData,
    },
  })
}

function signedAuthHookHeaders(
  rawBody: string,
  secret = AUTH_HOOK_SECRET,
): Record<string, string> {
  const webhookId = "oddjobs-hook-test-1"
  const timestamp = new Date()
  const webhook = new Webhook(secret.slice(3))
  return {
    "webhook-id": webhookId,
    "webhook-timestamp": Math.floor(timestamp.getTime() / 1000).toString(),
    "webhook-signature": webhook.sign(webhookId, timestamp, rawBody),
  }
}

function createEvent(
  overrides: Partial<EmailOutboxEvent> = {},
): EmailOutboxEvent {
  return {
    id: "email-event-1",

    eventType: "email.job.awarded",

    recipientUserId: "user-1",

    payload: {
      subject: "You were selected\r\nBcc: hidden@example.com",

      title: "You were selected for a job",

      body: "<script>alert(1)</script>",
    },

    attempts: 1,

    ...overrides,
  }
}

function createStore(
  event: EmailOutboxEvent,
): EmailOutboxStore & {
  completed: string[]

  failures: Array<{
    id: string
    errorCode: string
    availableAt: Date
    terminal: boolean
  }>
} {
  const completed: string[] = []

  const failures: Array<{
    id: string
    errorCode: string
    availableAt: Date
    terminal: boolean
  }> = []

  return {
    completed,

    failures,

    async claimEmailOutboxEvents() {
      return [event]
    },

    async completeEmailOutboxEvent(id) {
      completed.push(id)
    },

    async failEmailOutboxEvent(input) {
      failures.push(input)
    },
  }
}

test("email worker resolves recipients server-side and sends escaped, idempotent mail", async () => {
  const store = createStore(createEvent())

  const sent: EmailMessage[] = []

  const failures: unknown[] = []

  const worker = new EmailOutboxWorker(
    store,

    {
      async resolveEmail(userId) {
        assert.equal(userId, "user-1")

        return "verified@example.com"
      },
    },

    {
      async send(message) {
        sent.push(message)
      },
    },

    "https://oddjobs.example",

    (failure) => failures.push(failure),
  )

  const result = await worker.runOnce()

  assert.deepEqual(result, { claimed: 1, sent: 1, failed: 0 })

  assert.equal(sent[0]?.to, "verified@example.com")

  assert.equal(sent[0]?.idempotencyKey, "email-event-1")

  assert.equal(sent[0]?.subject, "You were selected Bcc: hidden@example.com")

  assert.ok(sent[0]?.html.includes("&lt;script&gt;"))

  assert.ok(!sent[0]?.html.includes("<script>"))

  assert.deepEqual(store.completed, ["email-event-1"])

  assert.deepEqual(store.failures, [])

  assert.deepEqual(failures, [])
})

test("email worker records retryable provider errors with exponential backoff", async () => {
  const store = createStore(createEvent({ attempts: 2 }))

  const now = new Date("2026-12-04T12:00:00.000Z")

  const failures: unknown[] = []

  const worker = new EmailOutboxWorker(
    store,

    {
      async resolveEmail() {
        return "verified@example.com"
      },
    },

    {
      async send() {
        throw new EmailDeliveryError("resend_rejected_email", true)
      },
    },

    "https://oddjobs.example",

    (failure) => failures.push(failure),

    () => now,
  )

  const result = await worker.runOnce()

  assert.deepEqual(result, { claimed: 1, sent: 0, failed: 1 })

  assert.deepEqual(store.failures, [
    {
      id: "email-event-1",

      errorCode: "resend_rejected_email",

      availableAt: new Date(now.getTime() + 120_000),

      terminal: false,
    },
  ])

  assert.equal(failures.length, 1)
})

test("email worker permanently fails events without a server-side recipient", async () => {
  const store = createStore(createEvent({ recipientUserId: null }))

  const now = new Date("2026-12-04T12:00:00.000Z")

  const failures: unknown[] = []

  const worker = new EmailOutboxWorker(
    store,

    {
      async resolveEmail() {
        assert.fail("recipient lookup must not run without a user id")
      },
    },

    {
      async send() {
        assert.fail("mail must not be sent without a recipient")
      },
    },

    "https://oddjobs.example",

    (failure) => failures.push(failure),

    () => now,
  )

  await worker.runOnce()

  assert.deepEqual(store.failures, [
    {
      id: "email-event-1",

      errorCode: "recipient_user_missing",

      availableAt: now,

      terminal: true,
    },
  ])

  assert.equal(failures.length, 1)
})

test("transactional email settings require a sender and server-side recipient lookup", () => {
  const emptyOptionalValues = loadConfig({
    NODE_ENV: "test",
    RESEND_API_KEY: "",
    EMAIL_FROM: "",
    EMAIL_REPLY_TO: "",
    SUPABASE_AUTH_EMAIL_HOOK_SECRET: "",
  })
  assert.equal(emptyOptionalValues.resendApiKey, undefined)
  assert.equal(emptyOptionalValues.supabaseAuthEmailHookSecret, undefined)

  assert.throws(
    () => loadConfig({ NODE_ENV: "test", RESEND_API_KEY: "test-key" }),

    /RESEND_API_KEY and EMAIL_FROM must be configured together/,
  )

  assert.throws(
    () =>
      loadConfig({
        NODE_ENV: "test",

        RESEND_API_KEY: "test-key",

        EMAIL_FROM: "OddJobs <notifications@example.com>",

        SUPABASE_URL: "https://example.supabase.co",

        SUPABASE_PUBLISHABLE_KEY: "test-publishable-key",
      }),

    /Transactional email delivery requires SUPABASE_URL and SUPABASE_SECRET_KEY/,
  )
  assert.throws(
    () =>
      loadConfig({
        NODE_ENV: "test",
        SUPABASE_AUTH_EMAIL_HOOK_SECRET: AUTH_HOOK_SECRET,
      }),
    /SUPABASE_AUTH_EMAIL_HOOK_SECRET requires RESEND_API_KEY and EMAIL_FROM/,
  )

  const configured = loadConfig({
    NODE_ENV: "test",

    RESEND_API_KEY: "test-key",

    EMAIL_FROM: "OddJobs <notifications@example.com>",

    EMAIL_REPLY_TO: "support@example.com",
    SUPABASE_AUTH_EMAIL_HOOK_SECRET: AUTH_HOOK_SECRET,

    SUPABASE_URL: "https://example.supabase.co",

    SUPABASE_PUBLISHABLE_KEY: "test-publishable-key",

    SUPABASE_SECRET_KEY: "test-secret-key",
  })

  assert.equal(configured.resendApiKey, "test-key")

  assert.equal(configured.emailFrom, "OddJobs <notifications@example.com>")

  assert.equal(configured.emailReplyTo, "support@example.com")
  assert.equal(configured.supabaseAuthEmailHookSecret, AUTH_HOOK_SECRET)
})

test("Supabase Auth confirmation preserves its requested app redirect", async () => {
  const rawBody = createAuthHookPayload("signup", {
    emailData: { redirect_to: "https://oddjobs.example/signup/worker" },
  })
  const headers = signedAuthHookHeaders(rawBody)
  const sent: EmailMessage[] = []

  await sendSupabaseAuthEmailHook({
    rawBody: Buffer.from(rawBody),
    headers,
    hookSecret: AUTH_HOOK_SECRET,
    supabaseUrl: "https://example.supabase.co",
    webOrigin: "https://oddjobs.example",
    sender: {
      async send(message) {
        sent.push(message)
      },
    },
  })

  assert.equal(sent.length, 1)
  assert.equal(sent[0]?.to, "member@example.com")
  assert.equal(sent[0]?.subject, "Confirm your OddJobs account")
  assert.ok(sent[0]?.html.includes("token=abcdef0123456789abcdef0123456789"))
  assert.ok(
    sent[0]?.html.includes("redirect_to=https%3A%2F%2Foddjobs.example%2Fsignup%2Fworker"),
  )
})

test("Supabase password recovery preserves its requested app redirect", async () => {
  const rawBody = createAuthHookPayload("recovery", {
    emailData: { redirect_to: "https://oddjobs.example/login?recovery=true" },
  })
  const sent: EmailMessage[] = []

  await sendSupabaseAuthEmailHook({
    rawBody,
    headers: signedAuthHookHeaders(rawBody),
    hookSecret: AUTH_HOOK_SECRET,
    supabaseUrl: "https://example.supabase.co",
    webOrigin: "https://oddjobs.example",
    sender: {
      async send(message) {
        sent.push(message)
      },
    },
  })

  assert.equal(sent.length, 1)
  assert.equal(sent[0]?.subject, "Reset your OddJobs password")
  assert.ok(sent[0]?.html.includes("type=recovery"))
  assert.ok(
    sent[0]?.html.includes("redirect_to=https%3A%2F%2Foddjobs.example%2Flogin%3Frecovery%3Dtrue"),
  )
})

test("Supabase email changes send both correctly mapped confirmations", async () => {
  const rawBody = createAuthHookPayload("email_change", {
    user: { email: "current@example.com", new_email: "next@example.com" },
  })
  const sent: EmailMessage[] = []

  await sendSupabaseAuthEmailHook({
    rawBody,
    headers: signedAuthHookHeaders(rawBody),
    hookSecret: AUTH_HOOK_SECRET,
    supabaseUrl: "https://example.supabase.co",
    webOrigin: "https://oddjobs.example",
    sender: {
      async send(message) {
        sent.push(message)
      },
    },
  })

  assert.deepEqual(
    sent.map((message) => message.to),
    ["current@example.com", "next@example.com"],
  )
  assert.ok(sent[0]?.html.includes("token=fedcba9876543210fedcba9876543210"))
  assert.ok(sent[1]?.html.includes("token=abcdef0123456789abcdef0123456789"))
  assert.notEqual(sent[0]?.idempotencyKey, sent[1]?.idempotencyKey)
})

test("Supabase Auth email hook rejects invalid signatures", async () => {
  const rawBody = createAuthHookPayload("recovery")
  const headers = signedAuthHookHeaders(rawBody)
  headers["webhook-signature"] = "v1,invalid-signature"

  await assert.rejects(
    sendSupabaseAuthEmailHook({
      rawBody,
      headers,
      hookSecret: AUTH_HOOK_SECRET,
      supabaseUrl: "https://example.supabase.co",
      webOrigin: "https://oddjobs.example",
      sender: {
        async send() {
          assert.fail("mail must not be sent for an invalid signature")
        },
      },
    }),
    WebhookVerificationError,
  )
})

test("Fastify exposes the Auth email hook with raw-body signature verification", async () => {
  const app = Fastify()
  const sent: EmailMessage[] = []
  await registerSupabaseAuthEmailHook(app, {
    hookSecret: AUTH_HOOK_SECRET,
    supabaseUrl: "https://example.supabase.co",
    webOrigin: "https://oddjobs.example",
    sender: {
      async send(message) {
        sent.push(message)
      },
    },
  })

  const rawBody = createAuthHookPayload("recovery")
  const response = await app.inject({
    method: "POST",
    url: "/v1/hooks/supabase/auth-email",
    headers: {
      ...signedAuthHookHeaders(rawBody),
      "content-type": "application/json",
    },
    payload: rawBody,
  })

  assert.equal(response.statusCode, 200)
  assert.equal(sent.length, 1)
  await app.close()
})
