-- Apply and wire up in the isolated Supabase pilot first.
begin;

create schema if not exists marketquest_auth_private;
revoke all on schema marketquest_auth_private from public, anon, authenticated;
grant usage on schema marketquest_auth_private to supabase_auth_admin;

create table if not exists marketquest_auth_private.admission_policy (
  singleton boolean primary key default true check (singleton),
  privacy_notice_version text not null check (btrim(privacy_notice_version) <> '')
);

create table if not exists marketquest_auth_private.approved_learners (
  email text primary key check (email <> '' and email = lower(btrim(email))),
  adult_verified_at timestamptz not null,
  privacy_accepted_at timestamptz not null,
  privacy_notice_version text not null check (btrim(privacy_notice_version) <> ''),
  revoked_at timestamptz
);

alter table marketquest_auth_private.admission_policy enable row level security;
alter table marketquest_auth_private.approved_learners enable row level security;
revoke all on table marketquest_auth_private.admission_policy,
  marketquest_auth_private.approved_learners from public, anon, authenticated;
grant select on table marketquest_auth_private.admission_policy,
  marketquest_auth_private.approved_learners to supabase_auth_admin;

drop policy if exists auth_reads_admission_policy on marketquest_auth_private.admission_policy;
create policy auth_reads_admission_policy on marketquest_auth_private.admission_policy
  for select to supabase_auth_admin using (true);

drop policy if exists auth_reads_approved_learners on marketquest_auth_private.approved_learners;
create policy auth_reads_approved_learners on marketquest_auth_private.approved_learners
  for select to supabase_auth_admin using (true);

create or replace function public.mq_before_user_created(event jsonb)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select case when exists (
    select 1 from marketquest_auth_private.approved_learners
    join marketquest_auth_private.admission_policy using (privacy_notice_version)
    where email = lower(btrim(event #>> '{user,email}'))
      and adult_verified_at <= now()
      and privacy_accepted_at <= now()
      and revoked_at is null
  ) then '{}'::jsonb
  else '{"error":{"http_code":403,"message":"Registration is limited to approved learners."}}'::jsonb
  end;
$$;

revoke all on function public.mq_before_user_created(jsonb) from public, anon, authenticated;
grant execute on function public.mq_before_user_created(jsonb) to supabase_auth_admin;

commit;
