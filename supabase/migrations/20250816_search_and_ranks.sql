-- 搜尋與排行功能 Migration
-- 建立日期: 2025-08-16
-- 功能: 全站搜尋索引、排行榜、事件追蹤

-- 1. 啟用必要的擴展
create extension if not exists pg_trgm;
create extension if not exists unaccent;

-- 2. 為 courses 添加搜尋欄位
alter table public.courses add column if not exists search tsvector;
create index if not exists idx_courses_search on public.courses using gin(search);

-- 3. 為 chapters 添加搜尋欄位 (原本可能叫 lessons)
alter table public.chapters add column if not exists search tsvector;
create index if not exists idx_chapters_search on public.chapters using gin(search);

-- 4. Trigram 模糊搜尋索引（支援中文和拼寫容錯）
create index if not exists idx_courses_title_trgm on public.courses using gin (title gin_trgm_ops);
create index if not exists idx_courses_description_trgm on public.courses using gin (description gin_trgm_ops);
create index if not exists idx_chapters_title_trgm on public.chapters using gin (title gin_trgm_ops);

-- 5. 事件追蹤表（用於統計和排行）
create table if not exists public.events (
  id bigserial primary key,
  user_id uuid references auth.users(id) on delete set null,
  event_type text not null check (event_type in (
    'course_view', 'chapter_view', 'video_play', 'video_complete',
    'submission_view', 'search_query', 'download_material'
  )),
  target_type text check (target_type in ('course', 'chapter', 'submission', 'material')),
  target_id text,
  metadata jsonb default '{}'::jsonb,
  ip_address inet,
  user_agent text,
  created_at timestamptz default now()
);

-- 事件表索引
create index if not exists idx_events_type_time on public.events(event_type, created_at desc);
create index if not exists idx_events_target on public.events(target_type, target_id, created_at desc);
create index if not exists idx_events_user_time on public.events(user_id, created_at desc);

-- 6. 搜尋更新函數
create or replace function public.courses_search_update() 
returns trigger 
language plpgsql 
as $$
begin
  new.search :=
    setweight(to_tsvector('simple', coalesce(new.title,'')), 'A') ||
    setweight(to_tsvector('simple', coalesce(new.description,'')), 'B') ||
    setweight(to_tsvector('simple', coalesce(array_to_string(new.tags, ' '),'')), 'C');
  return new;
end $$;

create or replace function public.chapters_search_update() 
returns trigger 
language plpgsql 
as $$
begin
  new.search := 
    setweight(to_tsvector('simple', coalesce(new.title,'')), 'A') ||
    setweight(to_tsvector('simple', coalesce(new.description,'')), 'B');
  return new;
end $$;

-- 7. 搜尋觸發器
drop trigger if exists trg_courses_search_update on public.courses;
create trigger trg_courses_search_update 
  before insert or update on public.courses 
  for each row execute function public.courses_search_update();

drop trigger if exists trg_chapters_search_update on public.chapters;
create trigger trg_chapters_search_update 
  before insert or update on public.chapters 
  for each row execute function public.chapters_search_update();

-- 8. 課程週排行榜視圖
create or replace view public.rank_courses_weekly as
with course_stats as (
  select 
    c.id,
    c.title,
    c.thumbnail_url,
    c.instructor_name,
    c.tags,
    c.created_at,
    coalesce(views.view_count, 0) as views,
    coalesce(likes.like_count, 0) as likes,
    coalesce(comments.comment_count, 0) as comments,
    coalesce(enrollments.enrollment_count, 0) as enrollments
  from public.courses c
  left join (
    select target_id::uuid as course_id, count(*) as view_count
    from public.events
    where event_type = 'course_view' 
      and created_at >= now() - interval '7 days'
      and target_type = 'course'
    group by target_id
  ) views on c.id = views.course_id
  left join (
    select target_id::uuid as course_id, count(*) as like_count
    from public.likes
    where target_type = 'course'
      and created_at >= now() - interval '7 days'
    group by target_id
  ) likes on c.id = likes.course_id
  left join (
    select target_id::uuid as course_id, count(*) as comment_count
    from public.comments
    where target_type = 'course'
      and created_at >= now() - interval '7 days'
    group by target_id
  ) comments on c.id = comments.course_id
  left join (
    select course_id, count(distinct user_id) as enrollment_count
    from public.progress
    where updated_at >= now() - interval '7 days'
    group by course_id
  ) enrollments on c.id = enrollments.course_id
  where c.is_published = true
)
select 
  *,
  (views * 0.2 + likes * 2 + comments * 3 + enrollments * 5)::numeric as score
from course_stats
order by score desc, views desc;

-- 9. 作品週排行榜視圖
create or replace view public.rank_submissions_weekly as
with submission_stats as (
  select 
    s.id,
    s.title,
    s.youtube_url,
    s.thumbnail_url,
    s.created_at,
    s.author_id,
    s.course_id,
    coalesce(views.view_count, 0) as views,
    s.like_count,
    s.comment_count
  from public.submissions s
  left join (
    select target_id::uuid as submission_id, count(*) as view_count
    from public.events
    where event_type = 'submission_view' 
      and created_at >= now() - interval '7 days'
      and target_type = 'submission'
    group by target_id
  ) views on s.id = views.submission_id
  where s.status = 'approved'
    and s.created_at >= now() - interval '30 days' -- 只看最近一個月的作品
)
select 
  *,
  (views * 0.5 + like_count * 2 + comment_count * 3)::numeric as score
from submission_stats
order by score desc, like_count desc;

-- 10. 熱門搜尋關鍵詞統計
create or replace view public.popular_search_terms as
select 
  (metadata->>'query')::text as query,
  count(*) as search_count,
  count(distinct user_id) as unique_users
from public.events
where event_type = 'search_query'
  and created_at >= now() - interval '7 days'
  and length(metadata->>'query') >= 2
group by metadata->>'query'
having count(*) >= 3
order by search_count desc
limit 20;

-- 11. 用戶活動統計（用於週報）
create or replace view public.user_weekly_stats as
select 
  u.id as user_id,
  u.email,
  p.username,
  p.full_name,
  p.email_opt_in,
  coalesce(study_time.minutes, 0) as study_minutes,
  coalesce(completed.count, 0) as completed_chapters,
  coalesce(achievements.count, 0) as new_achievements,
  coalesce(bookmarks.count, 0) as new_bookmarks,
  coalesce(tasks.count, 0) as completed_tasks,
  last_course.course_id as last_course_id,
  last_course.course_title as last_course_title
from auth.users u
join public.profiles p on u.id = p.id
left join (
  select 
    user_id,
    sum((metadata->>'duration')::numeric) / 60 as minutes
  from public.events
  where event_type = 'video_play'
    and created_at >= now() - interval '7 days'
    and metadata->>'duration' is not null
  group by user_id
) study_time on u.id = study_time.user_id
left join (
  select user_id, count(*) as count
  from public.progress
  where completed = true
    and updated_at >= now() - interval '7 days'
  group by user_id
) completed on u.id = completed.user_id
left join (
  select user_id, count(*) as count
  from public.user_achievements
  where awarded_at >= now() - interval '7 days'
  group by user_id
) achievements on u.id = achievements.user_id
left join (
  select user_id, count(*) as count
  from public.lesson_bookmarks
  where created_at >= now() - interval '7 days'
  group by user_id
) bookmarks on u.id = bookmarks.user_id
left join (
  select user_id, count(*) as count
  from public.task_completions
  where completed_at >= now() - interval '7 days'
  group by user_id
) tasks on u.id = tasks.user_id
left join (
  select distinct on (user_id)
    user_id,
    course_id,
    c.title as course_title
  from public.progress pr
  join public.courses c on pr.course_id = c.id
  where pr.updated_at >= now() - interval '7 days'
  order by user_id, pr.updated_at desc
) last_course on u.id = last_course.user_id
where p.email_opt_in = true
  and (
    study_time.minutes > 0 or 
    completed.count > 0 or 
    achievements.count > 0 or
    bookmarks.count > 0 or
    tasks.count > 0
  );

-- 12. 搜尋函數
create or replace function public.search_content(
  query_text text,
  content_type text default 'all',
  limit_count int default 20,
  offset_count int default 0
)
returns table (
  id uuid,
  title text,
  description text,
  type text,
  thumbnail_url text,
  instructor_name text,
  tags text[],
  rank real,
  created_at timestamptz
)
language plpgsql
as $$
declare
  ts_query tsquery;
begin
  -- 建立搜尋查詢
  ts_query := plainto_tsquery('simple', query_text);
  
  -- 記錄搜尋事件
  insert into public.events (event_type, metadata, user_id)
  values ('search_query', jsonb_build_object('query', query_text, 'type', content_type), auth.uid());
  
  -- 搜尋課程和章節
  return query
  (
    select 
      c.id,
      c.title,
      c.description,
      'course'::text as type,
      c.thumbnail_url,
      c.instructor_name,
      c.tags,
      ts_rank(c.search, ts_query) as rank,
      c.created_at
    from public.courses c
    where (content_type = 'all' or content_type = 'course')
      and c.is_published = true
      and (
        c.search @@ ts_query
        or c.title ilike '%' || query_text || '%'
        or c.description ilike '%' || query_text || '%'
      )
    
    union all
    
    select 
      ch.id,
      ch.title,
      ch.description,
      'chapter'::text as type,
      ch.thumbnail_url,
      c.instructor_name,
      c.tags,
      ts_rank(ch.search, ts_query) as rank,
      ch.created_at
    from public.chapters ch
    join public.courses c on ch.course_id = c.id
    where (content_type = 'all' or content_type = 'chapter')
      and ch.is_published = true
      and c.is_published = true
      and (
        ch.search @@ ts_query
        or ch.title ilike '%' || query_text || '%'
        or ch.description ilike '%' || query_text || '%'
      )
  )
  order by rank desc, created_at desc
  limit limit_count
  offset offset_count;
end $$;

-- 13. 更新現有資料的搜尋欄位
update public.courses set search = 
  setweight(to_tsvector('simple', coalesce(title,'')), 'A') ||
  setweight(to_tsvector('simple', coalesce(description,'')), 'B') ||
  setweight(to_tsvector('simple', coalesce(array_to_string(tags, ' '),'')), 'C')
where search is null;

update public.chapters set search = 
  setweight(to_tsvector('simple', coalesce(title,'')), 'A') ||
  setweight(to_tsvector('simple', coalesce(description,'')), 'B')
where search is null;

-- 14. Email 偏好設定
alter table public.profiles add column if not exists email_opt_in boolean default true;
alter table public.profiles add column if not exists last_digest_sent timestamptz;

-- 15. RLS 政策
alter table public.events enable row level security;
create policy if not exists "read own events" on public.events
  for select using (auth.uid() = user_id);

-- 管理員可以查看所有事件
create policy if not exists "admin read all events" on public.events
  for select using (public.is_admin(auth.uid()));

-- 16. 清理舊事件的函數（避免表格過大）
create or replace function public.cleanup_old_events()
returns void
language plpgsql
security definer
as $$
begin
  delete from public.events 
  where created_at < now() - interval '90 days';
end $$;
