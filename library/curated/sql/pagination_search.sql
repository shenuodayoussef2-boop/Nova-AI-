-- بحث مع ترقيم صفحات (keyset بدل offset — أسرع على الجداول الكبيرة)
-- الصفحة الأولى:
select id, name, price, created_at
from public.products
where (name ilike '%' || $1 || '%' or description ilike '%' || $1 || '%')
  and price between coalesce($2, 0) and coalesce($3, 1000000)
order by created_at desc, id desc
limit 20;

-- الصفحة اللي بعدها: مرّر (last_created_at, last_id) من آخر صف
select id, name, price, created_at
from public.products
where (name ilike '%' || $1 || '%' or description ilike '%' || $1 || '%')
  and (created_at, id) < ($4, $5)
order by created_at desc, id desc
limit 20;

-- عدد النتائج (للعداد بس، مرة واحدة)
select count(*) from public.products where name ilike '%' || $1 || '%';
