ALTER TABLE public.push_devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.push_deliveries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_blocks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.push_devices,public.push_deliveries,public.community_blocks FROM PUBLIC,anon,authenticated;
