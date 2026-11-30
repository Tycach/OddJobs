-- Ad events are recorded by the API. Supabase client roles must not be able
-- to read, insert, update, or delete the underlying analytics rows directly.
ALTER TABLE public.ad_campaign_events ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.ad_campaign_events FROM PUBLIC, anon, authenticated;
