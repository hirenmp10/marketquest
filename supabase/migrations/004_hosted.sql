DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['consent_records','generation_jobs','mentor_cache','group_quizzes','group_budgets','reports','scheduled_jobs','suspended_leagues','scenarios','activities','assessments','expenses','companies','app_errors','league_exclusions','ai_meter'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon, authenticated',t);
  END LOOP;
END $$;
-- Deletion in Supabase Auth and removal of private data share one transaction.
CREATE OR REPLACE FUNCTION public.mq_delete_account() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 DELETE FROM public.profiles WHERE id=OLD.id::text;
 RETURN OLD;
END $$;
REVOKE ALL ON FUNCTION public.mq_delete_account() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER mq_auth_deleted AFTER DELETE ON auth.users FOR EACH ROW EXECUTE FUNCTION public.mq_delete_account();

-- Keep creation ordered with Auth deletion, including concurrent verified requests.
CREATE OR REPLACE FUNCTION public.mq_check_profile_identity() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM id FROM auth.users WHERE id = NEW.id::uuid FOR KEY SHARE;
 IF NOT FOUND THEN RAISE foreign_key_violation USING MESSAGE='Hosted identity unavailable'; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.mq_check_profile_identity() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER mq_profile_identity BEFORE INSERT ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.mq_check_profile_identity();
