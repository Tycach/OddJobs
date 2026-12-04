import { z } from "zod"

import { renderTransactionalEmail } from "./template.js"

import {
  EmailDeliveryError,
  type EmailOutboxStore,
  type EmailRecipientResolver,
  type EmailSender,
} from "./types.js"

const EmailPayloadSchema = z.object({
  subject: z.string().trim().min(1).max(240),

  title: z.string().trim().min(1).max(240),

  body: z.string().trim().min(1).max(4000),
})

const MAX_ATTEMPTS = 8

const MAX_RETRY_DELAY_MS = 60 * 60 * 1000

function retryDelayMs(attempts: number): number {
  return Math.min(60_000 * 2 ** Math.max(0, attempts - 1), MAX_RETRY_DELAY_MS)
}

export type EmailOutboxRunResult = {
  claimed: number

  sent: number

  failed: number
}

export type EmailOutboxFailure = {
  eventId: string

  eventType: string

  errorCode: string

  terminal: boolean
}

export class EmailOutboxWorker {
  constructor(
    private readonly store: EmailOutboxStore,

    private readonly recipients: EmailRecipientResolver,

    private readonly sender: EmailSender,

    private readonly webOrigin: string,

    private readonly onFailure: (failure: EmailOutboxFailure) => void,

    private readonly now: () => Date = () => new Date(),
  ) {}

  async runOnce(limit = 10): Promise<EmailOutboxRunResult> {
    const events = await this.store.claimEmailOutboxEvents(limit)

    let sent = 0

    let failed = 0

    for (const event of events) {
      try {
        if (!event.eventType.startsWith("email.")) {
          throw new EmailDeliveryError("unsupported_event_type", false)
        }

        if (!event.recipientUserId) {
          throw new EmailDeliveryError("recipient_user_missing", false)
        }

        const parsedPayload = EmailPayloadSchema.safeParse(event.payload)

        if (!parsedPayload.success) {
          throw new EmailDeliveryError("invalid_email_payload", false)
        }

        const recipient = await this.recipients.resolveEmail(
          event.recipientUserId,
        )

        const subject = parsedPayload.data.subject
          .replace(/[\r\n]+/g, " ")
          .trim()

        if (!subject) {
          throw new EmailDeliveryError("invalid_email_subject", false)
        }

        const content = await renderTransactionalEmail({
          title: parsedPayload.data.title,

          body: parsedPayload.data.body,

          actionUrl: new URL("/", this.webOrigin).toString(),
        })

        await this.sender.send({
          idempotencyKey: event.id,

          to: recipient,

          subject,

          ...content,
        })

        await this.store.completeEmailOutboxEvent(event.id)

        sent += 1
      } catch (error) {
        const deliveryError =
          error instanceof EmailDeliveryError
            ? error
            : new EmailDeliveryError("email_delivery_failed", true)

        const terminal =
          !deliveryError.retryable || event.attempts >= MAX_ATTEMPTS

        const availableAt = terminal
          ? this.now()
          : new Date(this.now().getTime() + retryDelayMs(event.attempts))

        await this.store.failEmailOutboxEvent({
          id: event.id,

          errorCode: deliveryError.code,

          availableAt,

          terminal,
        })

        this.onFailure({
          eventId: event.id,

          eventType: event.eventType,

          errorCode: deliveryError.code,

          terminal,
        })

        failed += 1
      }
    }

    return { claimed: events.length, sent, failed }
  }
}
