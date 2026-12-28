-- upsert آمن + تقرير يومي في استعلام واحد
insert into public.daily_stats (day, visits, orders, revenue)
values (current_date, 120, 14, 3200.00)
on conflict (day) do update
  set visits  = public.daily_stats.visits  + excluded.visits,
      orders  = public.daily_stats.orders  + excluded.orders,
      revenue = public.daily_stats.revenue + excluded.revenue
returning *;

-- آخر ١٤ يوم: إيراد، متوسط الطلب، ونسبة النمو عن اليوم اللي قبله
with d as (
  select day, visits, orders, revenue,
         lag(revenue) over (order by day) as prev_revenue
  from public.daily_stats
  where day >= current_date - interval '14 days'
)
select day,
       visits,
       orders,
       revenue,
       round(revenue / nullif(orders, 0), 2) as avg_order,
       case when prev_revenue is null or prev_revenue = 0 then null
            else round((revenue - prev_revenue) / prev_revenue * 100, 1) end as growth_pct
from d
order by day desc;
