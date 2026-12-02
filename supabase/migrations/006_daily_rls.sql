ALTER TABLE public.daily_sessions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.daily_sessions FROM PUBLIC, anon, authenticated;
ALTER TABLE public.tutor_notes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.tutor_notes FROM PUBLIC, anon, authenticated;
ALTER TABLE public.order_checks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.order_checks FROM PUBLIC, anon, authenticated;
