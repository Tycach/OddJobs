import type { SupabaseClient } from "@supabase/supabase-js"

import { EmailDeliveryError, type EmailRecipientResolver } from "./types.js"

export class SupabaseEmailRecipientResolver implements EmailRecipientResolver {
  constructor(private readonly supabase: SupabaseClient) {}

  async resolveEmail(userId: string): Promise<string> {
    const { data, error } = await this.supabase.auth.admin.getUserById(userId)

    if (error) {
      throw new EmailDeliveryError("recipient_lookup_failed", true)
    }

    const user = data.user
    const email = user?.email
    if (!email) {
      throw new EmailDeliveryError("recipient_email_missing", false)
    }
    if (!user.email_confirmed_at) {
      throw new EmailDeliveryError("recipient_email_unverified", false)
    }

    return email
  }
}
