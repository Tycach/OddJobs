export type EmailOutboxEvent = {
  id: string

  eventType: string

  recipientUserId: string | null

  payload: unknown

  attempts: number
}

export type EmailOutboxStore = {
  claimEmailOutboxEvents(limit: number): Promise<EmailOutboxEvent[]>

  completeEmailOutboxEvent(id: string): Promise<void>

  failEmailOutboxEvent(input: {
    id: string

    errorCode: string

    availableAt: Date

    terminal: boolean
  }): Promise<void>
}

export type EmailRecipientResolver = {
  resolveEmail(userId: string): Promise<string>
}

export type EmailMessage = {
  idempotencyKey: string

  to: string

  subject: string

  html: string

  text: string
}

export type EmailSender = {
  send(message: EmailMessage): Promise<void>
}

export class EmailDeliveryError extends Error {
  readonly code: string

  readonly retryable: boolean

  constructor(code: string, retryable: boolean) {
    super(code)

    this.name = "EmailDeliveryError"

    this.code = code

    this.retryable = retryable
  }
}
