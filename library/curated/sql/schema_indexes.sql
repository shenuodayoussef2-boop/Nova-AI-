-- جدول طلبات مع فهارس صح: مفتاح أساسي، عميل، تاريخ، حالة، وفهرس مركب للتقارير
create table if not exists public.orders (
  id          bigint generated always as identity primary key,
  customer_id uuid not null references public.customers(id) on delete cascade,
  status      text not null default 'new' check (status in ('new', 'paid', 'shipped', 'done', 'canceled')),
  total       numeric(12,2) not null check (total >= 0),
  notes       text,
  created_at  timestamptz not null default now()
);

create index if not exists orders_customer_idx on public.orders (customer_id);
create index if not exists orders_created_idx on public.orders (created_at desc);
create index if not exists orders_status_created_idx on public.orders (status, created_at desc);
-- بحث نصي في الملاحظات
create index if not exists orders_notes_trgm on public.orders using gin (notes gin_trgm_ops);
