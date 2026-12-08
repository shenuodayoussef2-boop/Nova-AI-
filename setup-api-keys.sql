-- Yovia B2B API Keys & Usage Schema (Supabase SQL Editor)
-- Idempotent: safe to run on an existing project.

create table if not exists public.yovia_api_keys (
  id uuid primary key default gen_random_uuid(),
  key_hash text unique not null,
  key_prefix text not null,
  label text not null default '',
  daily_limit integer not null default 100,
  revoked boolean not null default false,
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);

create table if not exists public.yovia_api_usage (
  key_id uuid not null references public.yovia_api_keys(id) on delete cascade,
  day date not null,
  count integer not null default 0,
  primary key (key_id, day)
);

create or replace function public.consume_api_key(p_hash text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_key public.yovia_api_keys%rowtype;
  v_today date := (now() at time zone 'Africa/Cairo')::date;
  v_used integer;
begin
  select * into v_key from public.yovia_api_keys where key_hash = p_hash limit 1;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  if v_key.revoked then
    return jsonb_build_object('ok', false, 'error', 'revoked');
  end if;

  insert into public.yovia_api_usage(key_id, day, count)
  values (v_key.id, v_today, 1)
  on conflict (key_id, day) do update
    set count = public.yovia_api_usage.count + 1
  where public.yovia_api_usage.count < v_key.daily_limit
  returning count into v_used;

  if not found then
    select count into v_used from public.yovia_api_usage where key_id = v_key.id and day = v_today;
    return jsonb_build_object('ok', false, 'error', 'limit', 'limit', v_key.daily_limit, 'used', coalesce(v_used, v_key.daily_limit));
  end if;

  update public.yovia_api_keys set last_used_at = now() where id = v_key.id;
  return jsonb_build_object('ok', true, 'used', v_used, 'limit', v_key.daily_limit, 'label', v_key.label);
end;
$$;

revoke all on table public.yovia_api_keys from public, anon, authenticated;
revoke all on table public.yovia_api_usage from public, anon, authenticated;
revoke all on function public.consume_api_key(text) from public, anon, authenticated;
grant execute on function public.consume_api_key(text) to service_role;
