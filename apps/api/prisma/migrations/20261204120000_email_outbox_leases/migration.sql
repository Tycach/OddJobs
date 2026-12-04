ALTER TABLE public.outbox_events
  ADD COLUMN lease_expires_at timestamptz(3);

ALTER TABLE public.outbox_events
  DROP CONSTRAINT IF EXISTS outbox_events_status_check;

ALTER TABLE public.outbox_events
  ADD CONSTRAINT outbox_events_status_check
  CHECK (status IN ('pending', 'processing', 'processed', 'failed'));

CREATE INDEX outbox_email_delivery_idx
  ON public.outbox_events(status, available_at, created_at)
  WHERE event_type LIKE 'email.%';
