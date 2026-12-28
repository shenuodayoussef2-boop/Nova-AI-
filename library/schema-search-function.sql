create or replace function public.yovia_library_search(q text, k int default 5)
returns table (
  slug text, title text, title_ar text, kind text, category text,
  description text, use_when text, lang text, code_preview text,
  source_url text, license text, tags text[], score real
)
language sql
stable
as $$
with n as (
  select
    trim(regexp_replace(lower(coalesce(q,'')), '\s+', ' ', 'g')) as raw,
    websearch_to_tsquery('simple', coalesce(nullif(trim(q),''),'zzz')) as tq
),
scored as (
  select l.*,
    (
      3.0 * ts_rank_cd(l.search_tsv, n.tq)
      + 2.0 * similarity(lower(coalesce(l.title_ar,'') || ' ' || l.title), n.raw)
      + 1.6 * coalesce((select max(similarity(lower(a), n.raw)) from unnest(l.aliases) a), 0)
      + 1.6 * coalesce((select max(case when n.raw like '%'||lower(a)||'%' or lower(a) like '%'||n.raw||'%' then 1 else 0 end) from unnest(l.aliases) a), 0)
      + 0.6 * coalesce((select count(*) from unnest(l.tags) t where n.raw like '%'||lower(t)||'%' or lower(t) like '%'||n.raw||'%'), 0)
      + 0.15 * l.quality
      + case when l.kind = 'pattern' and exists (
          select 1 from unnest(l.aliases) a
          where length(a) >= 3 and n.raw like '%'||lower(a)||'%'
        ) then 3.0 else 0 end
    )::real as sc
  from public.yovia_library l, n
  where l.search_tsv @@ n.tq
     or similarity(lower(coalesce(l.title_ar,'') || ' ' || l.title), n.raw) > 0.22
     or exists (select 1 from unnest(l.aliases) a where n.raw like '%'||lower(a)||'%' or lower(a) like '%'||n.raw||'%')
     or exists (select 1 from unnest(l.tags) t where n.raw like '%'||lower(t)||'%' or lower(t) like '%'||n.raw||'%')
)
select slug, title, title_ar, kind, category, description, use_when, lang,
       code_preview, source_url, license, tags, sc
from scored
order by sc desc, quality desc, slug
limit greatest(1, least(coalesce(k,5), 10));
$$;
