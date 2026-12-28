create extension if not exists pg_trgm;

create table if not exists public.yovia_library (
  id bigserial primary key,
  slug text unique not null,
  title text not null,
  title_ar text,
  kind text not null default 'template',
  category text,
  aliases text[] not null default '{}',
  tags text[] not null default '{}',
  description text,
  use_when text,
  lang text default 'html',
  code text,
  code_preview text,
  source_url text,
  license text,
  author text,
  batch text,
  quality smallint not null default 3,
  search_tsv tsvector,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists yovia_library_tsv_idx on public.yovia_library using gin (search_tsv);
create index if not exists yovia_library_title_trgm_idx on public.yovia_library using gin ((lower(coalesce(title_ar,'') || ' ' || title)) gin_trgm_ops);
create index if not exists yovia_library_kind_idx on public.yovia_library (kind, quality desc);

create or replace function public.yovia_library_tsv() returns trigger
language plpgsql as $$
begin
  new.search_tsv := to_tsvector('simple',
      coalesce(new.title,'') || ' ' ||
      coalesce(new.title_ar,'') || ' ' ||
      coalesce(new.description,'') || ' ' ||
      coalesce(new.use_when,'') || ' ' ||
      coalesce(new.category,'') || ' ' ||
      coalesce(array_to_string(new.tags,' '),'') || ' ' ||
      coalesce(array_to_string(new.aliases,' '),''));
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists yovia_library_tsv_trg on public.yovia_library;
create trigger yovia_library_tsv_trg before insert or update on public.yovia_library
for each row execute function public.yovia_library_tsv();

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

create or replace function public.yovia_library_read(p_slug text)
returns table (slug text, title text, title_ar text, kind text, category text, description text,
               use_when text, lang text, code text, source_url text, license text, tags text[])
language sql
stable
as $$
  select slug, title, title_ar, kind, category, description, use_when, lang, code, source_url, license, tags
  from public.yovia_library
  where slug = p_slug
  limit 1;
$$;

grant select on public.yovia_library to anon, authenticated, service_role;
grant execute on function public.yovia_library_search(text, int) to anon, authenticated, service_role;
grant execute on function public.yovia_library_read(text) to anon, authenticated, service_role;
notify pgrst, 'reload schema';
