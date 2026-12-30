-- سجل التحويلات: صف واحد لكل تحويل بيتقبل من زرار «موافق» في بوت تيليجرام.
-- مفيش أي بيانات كروت أو أسرار: رقم المحفظة اللي اتحوّل منها، بيانات الحساب،
-- الباقة والفترة والسعر ووقت الموافقة ورقم رسالة تيليجرام.
-- السعر بيتكتب من إعدادات الباقات yovia_plans_cfg وقت الموافقة، مش من الكود.

create table if not exists public.yovia_payments_log (
  id bigserial primary key,
  user_id uuid,
  email text,
  wallet_number text,
  plan text not null,
  period text not null default 'monthly',
  amount numeric,
  approved_at timestamptz not null default now(),
  telegram_message_id bigint,
  request_id uuid,
  status text not null default 'approved'
);

-- القراءة والكتابة بمفتاح السيرفر بس (api/plan.js).
-- تفعيل RLS من غير أي policy = المفتاح العام (anon) مش قادر يقرا ولا يكتب أي صف.
alter table public.yovia_payments_log enable row level security;

create index if not exists yovia_payments_log_approved_at_idx
  on public.yovia_payments_log (approved_at desc);

comment on table public.yovia_payments_log is 'سجل تحويلات تفعيل الباقات — بيتكتب أوتوماتيك من زرار القبول في بوت تيليجرام';
