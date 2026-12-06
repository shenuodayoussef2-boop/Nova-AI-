-- yovia_quota_peek
-- Read the daily message counter WITHOUT consuming a message.
-- Used by the usage tab in api/agent.js (action 'usage').
--
-- How it works: check_message_limit() itself consumes a message when called.
-- We call it inside a subtransaction and then raise on purpose, so the
-- consumption is rolled back, while the returned json stays in the variable.
--
-- Run this once in Supabase -> SQL Editor. Safe to run more than once.

create or replace function public.yovia_quota_peek(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v jsonb;
begin
  begin
    v := public.check_message_limit(p_user_id);
    raise exception 'rollback_quota_peek';
  exception when others then
    null;
  end;

  return coalesce(v, '{}'::jsonb);
end;
$$;

-- Only the server (service_role) may call it. The browser never calls this directly.
revoke all on function public.yovia_quota_peek(uuid) from public;
revoke all on function public.yovia_quota_peek(uuid) from anon;
revoke all on function public.yovia_quota_peek(uuid) from authenticated;
grant execute on function public.yovia_quota_peek(uuid) to service_role;

-- Quick check after running it:
-- select public.yovia_quota_peek('<user-uuid>'::uuid);
