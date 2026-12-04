import { Resend } from "resend"

import { EmailDeliveryError, type EmailSender } from "./types.js"

export class ResendEmailSender implements EmailSender {
  private readonly resend: Resend

  constructor(
    apiKey: string,

    private readonly from: string,

    private readonly replyTo?: string,
  ) {
    this.resend = new Resend(apiKey)
  }

  async send(message: Parameters<EmailSender["send"]>[0]): Promise<void> {
    const { error } = await this.resend.emails.send(
      {
        from: this.from,

        to: message.to,

        subject: message.subject,

        html: message.html,

        text: message.text,

        ...(this.replyTo ? { reply_to: this.replyTo } : {}),
      },

      { idempotencyKey: message.idempotencyKey },
    )

    if (error) {
      const statusCode = error.statusCode
      throw new EmailDeliveryError(
        statusCode === null
          ? "resend_rejected_email"
          : `resend_http_${statusCode}`,
        statusCode === null || statusCode === 429 || statusCode >= 500,
      )
    }
  }
}
