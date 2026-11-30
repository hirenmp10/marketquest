-- Privileged writes pass only through validated server commands. Browser roles have no write grants.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['profiles','sessions','wallets','holdings','orders','watchlist','journals','worlds','objectives','lessons','assignments','attempts','mastery','xp','settings','leagues','members','ai_usage','notices','audit','plans','rate_limits'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon, authenticated',t);
  END LOOP;
END $$;
CREATE POLICY profile_self ON profiles FOR SELECT TO authenticated USING(id=auth.uid()::text);
GRANT SELECT ON profiles TO authenticated;

