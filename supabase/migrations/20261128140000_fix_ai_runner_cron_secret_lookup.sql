-- Keeps the AI cron runner's expected secret aligned with the secret already used by pg_cron.
-- The function is callable only by service_role; it must never be exposed to anon/authenticated.
create or replace function public.get_ai_runtime_cron_secret()
returns text
language sql
security definer
set search_path = ''
as $$
  select decrypted_secret
  from vault.decrypted_secrets
  where name = 'ai_runtime_cron_secret'
  limit 1;
$$;

revoke all on function public.get_ai_runtime_cron_secret() from public, anon, authenticated;
grant execute on function public.get_ai_runtime_cron_secret() to service_role;
