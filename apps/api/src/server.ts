import { resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { getHeapStatistics } from "node:v8"
import { createClient } from "@supabase/supabase-js"
import { buildApp } from "./app.js"
import { SupabaseTokenVerifier } from "./auth/supabase-verifier.js"
import { loadConfig } from "./config.js"
import { PrismaDatabase } from "./database.js"
import { registerSupabaseAuthEmailHook } from "./email/auth-email-hook.js"
import { EmailOutboxWorker } from "./email/outbox-worker.js"
import { ResendEmailSender } from "./email/resend-sender.js"
import { SupabaseEmailRecipientResolver } from "./email/supabase-recipient-resolver.js"

export async function startServer(): Promise<void> {
  const config = loadConfig()
  const database = config.databaseUrl
    ? new PrismaDatabase(config.databaseUrl, config.databasePoolMax)
    : null
  const authVerifier =
    config.supabaseUrl && config.supabaseApiKey
      ? new SupabaseTokenVerifier(config.supabaseUrl, config.supabaseApiKey)
      : null
  const app = await buildApp({
    config,
    database,
    authVerifier,
    profileStore: database,
    adminStore: database,
    marketplaceStore: database,
  })
  const emailSender =
    config.resendApiKey && config.emailFrom
      ? new ResendEmailSender(
          config.resendApiKey,
          config.emailFrom,
          config.emailReplyTo,
        )
      : null
  if (
    config.supabaseAuthEmailHookSecret &&
    config.supabaseUrl &&
    emailSender
  ) {
    await registerSupabaseAuthEmailHook(app, {
      hookSecret: config.supabaseAuthEmailHookSecret,
      supabaseUrl: config.supabaseUrl,
      webOrigin: config.webOrigin,
      sender: emailSender,
    })
    app.log.info(
      { path: "/v1/hooks/supabase/auth-email" },
      "Supabase Auth Send Email Hook endpoint registered",
    )
  }

  try {
    await app.listen({ host: config.host, port: config.port })
    app.log.info({ host: config.host, port: config.port }, "OddJobs API listening")
  } catch (error) {
    app.log.error(error, "Unable to start OddJobs API")
    await app.close()
    process.exitCode = 1
    return
  }

  let reminderRunActive = false
  const runReminders = async () => {
    if (!database || reminderRunActive) return
    reminderRunActive = true
    try {
      const counts = await database.runMarketplaceReminders()
      if (counts.completionReviews || counts.commissions) app.log.info(counts, "Marketplace reminders queued")
    } catch (error) {
      app.log.error(error, "Unable to queue marketplace reminders")
    } finally {
      reminderRunActive = false
    }
  }
  void runReminders()
  const reminderTimer = database ? setInterval(() => void runReminders(), 15 * 60 * 1000) : null

  let emailTimer: NodeJS.Timeout | null = null
  if (
    database &&
    emailSender &&
    config.supabaseUrl &&
    config.supabaseSecretKey
  ) {
    const supabaseAdmin = createClient(config.supabaseUrl, config.supabaseSecretKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
        detectSessionInUrl: false,
      },
    })
    const emailWorker = new EmailOutboxWorker(
      database,
      new SupabaseEmailRecipientResolver(supabaseAdmin),
      emailSender,
      config.webOrigin,
      (failure) => app.log.error(failure, "Transactional email delivery failed"),
    )
    let emailRunActive = false
    let emailOutboxSchemaAvailable = false
    let emailMigrationWarningShown = false
    let nextEmailRunAt = 0
    const runEmailOutbox = async () => {
      if (emailRunActive || Date.now() < nextEmailRunAt) return
      emailRunActive = true
      try {
        if (!emailOutboxSchemaAvailable) {
          emailOutboxSchemaAvailable = await database.hasEmailOutboxLeaseColumn()
          if (!emailOutboxSchemaAvailable) {
            if (!emailMigrationWarningShown) {
              app.log.warn(
                { migration: "20261204120000_email_outbox_leases" },
                "Transactional email delivery is paused until its database migration is applied",
              )
              emailMigrationWarningShown = true
            }
            nextEmailRunAt = Date.now() + 60_000
            return
          }
          app.log.info("Transactional email database schema is ready")
        }
        const result = await emailWorker.runOnce()
        nextEmailRunAt = 0
        if (result.sent || result.failed) {
          app.log.info(result, "Transactional email outbox processed")
        }
      } catch (error) {
        emailOutboxSchemaAvailable = false
        nextEmailRunAt = Date.now() + 60_000
        app.log.error(error, "Unable to process transactional email outbox; retrying shortly")
      } finally {
        emailRunActive = false
      }
    }
    void runEmailOutbox()
    emailTimer = setInterval(() => void runEmailOutbox(), 10_000)
    emailTimer.unref()
  } else if (database) {
    app.log.info("Transactional email delivery is disabled; email events remain queued")
  }

  let monitoringRunActive = false
  const runMonitoringCheck = async () => {
    if (!database || monitoringRunActive) return
    monitoringRunActive = true
    try {
      const checkStartedAt = performance.now()
      await database.check()
      const databaseLatencyMs = Math.round(performance.now() - checkStartedAt)
      const signals = await database.getAdminMonitoringSnapshot()
      const memory = process.memoryUsage()
      const heapLimitBytes = getHeapStatistics().heap_size_limit
      const alerts: { severity: "critical" | "warning"; code: string; message: string }[] = []
      if (signals.pendingVerifications >= 20) alerts.push({ severity: "warning", code: "verification_backlog", message: signals.pendingVerifications + " provider verifications are waiting for review." })
      if (signals.pendingCustomerVerifications >= 20) alerts.push({ severity: "warning", code: "customer_verification_backlog", message: signals.pendingCustomerVerifications + " hirer identity checks are waiting for review." })
      if (signals.openReports >= 20) alerts.push({ severity: "warning", code: "moderation_backlog", message: signals.openReports + " moderation reports are open or being reviewed." })
      if (signals.openSupportCases >= 20) alerts.push({ severity: "warning", code: "support_backlog", message: signals.openSupportCases + " support cases are still active." })
      if (signals.overdueCommissionCount > 0) alerts.push({ severity: "warning", code: "overdue_commissions", message: signals.overdueCommissionCount + " hirer commission payments are overdue." })
      if (databaseLatencyMs >= 1000) alerts.push({ severity: "warning", code: "database_latency", message: "Database health check took " + databaseLatencyMs + " ms." })
      if (memory.heapUsed / heapLimitBytes >= 0.9) alerts.push({ severity: "warning", code: "memory_pressure", message: "API heap usage is above 90% of the current heap limit." })
      await database.syncAdminAlerts(alerts)
      await database.recordAdminMonitoringSnapshot({
        database: "ok",
        pendingVerifications: signals.pendingVerifications,
        openReports: signals.openReports,
        heapUsedBytes: memory.heapUsed,
        heapLimitBytes,
        alerts,
      })
    } catch (error) {
      app.log.error(error, "Unable to record scheduled monitoring check")
    } finally {
      monitoringRunActive = false
    }
  }
  void runMonitoringCheck()
  const monitoringTimer = database ? setInterval(() => void runMonitoringCheck(), 60 * 1000) : null
  monitoringTimer?.unref()

  const shutdown = async (signal: NodeJS.Signals) => {
    app.log.info({ signal }, "Shutting down OddJobs API")
    if (reminderTimer) clearInterval(reminderTimer)
    if (monitoringTimer) clearInterval(monitoringTimer)
    if (emailTimer) clearInterval(emailTimer)
    await app.close()
  }

  process.once("SIGINT", () => void shutdown("SIGINT"))
  process.once("SIGTERM", () => void shutdown("SIGTERM"))
}

const entryPath = process.argv[1]
if (entryPath && import.meta.url === pathToFileURL(resolve(entryPath)).href) {
  void startServer().catch((error: unknown) => {
    console.error("Unable to initialize OddJobs API", error)
    process.exitCode = 1
  })
}
