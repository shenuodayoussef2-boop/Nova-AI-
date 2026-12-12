-- ============================================================================
-- STAGED ONLY. DO NOT APPLY WITHOUT APPROVAL.
-- Replaces the daily message counter with one that resets on a stated day
-- boundary, keeps the same JSON contract, and consumes one message per
-- allowed call. Written to need no knowledge of the old function body:
-- the old function is renamed, not dropped, so the rollback is exact.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 0) PREFLIGHT (read-only). Run first and keep the output.
-- ---------------------------------------------------------------------------
-- select pg_get_functiondef('public.check_message_limit(uuid)'::regprocedure);
-- select column_name, data_type from information_schema.columns
--  where table_schema='public' and table_name in ('yovia_usage','yovia_daily_usage')
--  order by table_name, ordinal_position;
-- select code, daily_messages from public.plans order by code;

-- ---------------------------------------------------------------------------
-- 1) APPLY (single transaction; nothing is visible until commit)
-- ---------------------------------------------------------------------------
begin;

-- 1a) keep the old function under a new name so rollback is a rename
alter function public.check_message_limit(uuid) rename to check_message_limit_legacy;

-- 1b) new counter, one row per user per day
create table if not exists public.yovia_message_day (
  user_id uuid not null,
  day     date not null,
  used    int  not null default 0,
  primary key (user_id, day)
);
revoke all on table public.yovia_message_day from public, anon, authenticated;
grant select, insert, update, delete on table public.yovia_message_day to service_role;

-- 1c) optional import of today's usage from the old table, so "recent usage
--     still counts" is true on day one. Fill the three placeholders from the
--     preflight output, then uncomment:
-- insert into public.yovia_message_day (user_id, day, used)
-- select <user_col>, (now() at time zone 'Africa/Cairo')::date, <count_col>
--   from public.yovia_usage
--  where <day_col> = (now() at time zone 'Africa/Cairo')::date
-- on conflict (user_id, day) do update set used = greatest(public.yovia_message_day.used, excluded.used);

-- 1d) the new function: same contract, real reset
create or replace function public.check_message_limit(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_today date := (now() at time zone 'Africa/Cairo')::date;
  v_plan  text;
  v_lim   int;
  v_used  int;
begin
  select coalesce(p.plan, 'free') into v_plan from public.profiles p where p.id = p_user_id;
  -- المصدر الوحيد للحد: جدول الباقات. لو الرقم مش موجود نرجع 20 بدل ما نكسر الشات.
  select coalesce(max(pl.daily_messages), 20) into v_lim from public.plans pl where lower(pl.code) = lower(coalesce(v_plan,'free'));

  -- اليوم اتغير؟ بنبدأ عدّ جديد من غير ما نمسح تاريخ الأيام اللي فاتت
  insert into public.yovia_message_day (user_id, day, used)
  values (p_user_id, v_today, 1)
  on conflict (user_id, day) do update set used = public.yovia_message_day.used + 1
  returning used into v_used;

  if v_used > v_lim then
    -- مفيش خصم فوق الحد
    update public.yovia_message_day set used = used - 1 where user_id = p_user_id and day = v_today;
    return jsonb_build_object(
      'ok', false, 'plan', upper(coalesce(v_plan,'free')), 'lim', v_lim, 'remaining', 0,
      'error', 'وصلت لحد رسايلك (' || v_lim || ' رسالة). الحد بيتجدد تلقائيًا، ولو مستعجل تقدر ترقّي باقتك من نافذة الباقات.'
    );
  end if;

  return jsonb_build_object(
    'ok', true, 'plan', upper(coalesce(v_plan,'free')), 'lim', v_lim, 'remaining', v_lim - v_used
  );
end;
$$;

revoke all on function public.check_message_limit(uuid) from public, anon, authenticated;
grant execute on function public.check_message_limit(uuid) to service_role;

commit;

-- ---------------------------------------------------------------------------
-- 2) ROLLBACK (exact: the old function was never dropped)
-- ---------------------------------------------------------------------------
-- begin;
-- drop function if exists public.check_message_limit(uuid);
-- alter function public.check_message_limit_legacy(uuid) rename to check_message_limit(uuid);
-- drop table if exists public.yovia_message_day;
-- commit;

-- ---------------------------------------------------------------------------
-- 3) CLEANUP after the change has been stable for a week
-- ---------------------------------------------------------------------------
-- drop function if exists public.check_message_limit_legacy(uuid);
