-- 個人化推薦系統
-- 基於協同過濾和內容相似度的推薦算法

-- 隱式回饋分數視圖 (implicit feedback)
-- 觀看=1、完成=3、按讚=2、投稿=4、書籤=2
create or replace view public.user_course_feedback as
select 
  user_id, 
  course_id,
  sum(score) as feedback_score
from (
  -- 播放事件（觀看）
  select 
    user_id, 
    course_id, 
    1 as score
  from public.events 
  where type in ('video_play', 'chapter_view') 
    and course_id is not null
  
  union all
  
  -- 完成事件
  select 
    user_id, 
    course_id, 
    3 as score
  from public.events 
  where type in ('chapter_complete', 'course_complete') 
    and course_id is not null
  
  union all
  
  -- 按讚
  select 
    l.user_id, 
    c.id as course_id, 
    2 as score
  from public.likes l 
  join public.courses c on l.target_type = 'course' and l.target_id = c.id
  
  union all
  
  -- 投稿（高價值互動）
  select 
    s.author_id as user_id, 
    s.course_id, 
    4 as score
  from public.submissions s 
  where s.status = 'approved'
  
  union all
  
  -- 書籤
  select 
    b.user_id,
    l.course_id,
    2 as score
  from public.bookmarks b
  join public.lessons l on b.lesson_id = l.id
  where l.course_id is not null
  
  union all
  
  -- 練習會話（與課程相關）
  select 
    p.user_id,
    p.course_id,
    1 as score
  from public.practice_sessions p
  where p.course_id is not null
    and p.ended_at is not null
    and p.duration_seconds >= 300 -- 至少 5 分鐘
) feedback_events
group by user_id, course_id
having sum(score) >= 2; -- 過濾掉過低的互動

-- 課程共現矩陣（用戶同時互動的課程）
create or replace view public.course_cooccurrence as
select 
  a.course_id as course_a,
  b.course_id as course_b,
  count(distinct a.user_id) as cooccurrence_count,
  count(distinct a.user_id)::numeric / sqrt(
    (select count(distinct user_id) from public.user_course_feedback where course_id = a.course_id) *
    (select count(distinct user_id) from public.user_course_feedback where course_id = b.course_id)
  ) as jaccard_similarity
from public.user_course_feedback a
join public.user_course_feedback b on a.user_id = b.user_id and a.course_id != b.course_id
group by a.course_id, b.course_id
having count(distinct a.user_id) >= 2; -- 至少 2 個共同用戶

-- 課程內容相似度視圖
create or replace view public.course_content_similarity as
with course_features as (
  select 
    c.id,
    c.difficulty_level,
    c.category,
    array_agg(distinct t.name) as tags,
    c.instructor_id,
    extract(epoch from avg(l.duration_seconds)) as avg_lesson_duration,
    count(l.id) as lesson_count
  from public.courses c
  left join public.lessons l on l.course_id = c.id
  left join public.course_tags ct on ct.course_id = c.id
  left join public.tags t on t.id = ct.tag_id
  where c.published = true
  group by c.id, c.difficulty_level, c.category, c.instructor_id
)
select 
  a.id as course_a,
  b.id as course_b,
  -- 難度相似度 (0-1)
  case 
    when a.difficulty_level = b.difficulty_level then 1.0
    when abs(a.difficulty_level - b.difficulty_level) = 1 then 0.7
    when abs(a.difficulty_level - b.difficulty_level) = 2 then 0.4
    else 0.1
  end as difficulty_similarity,
  -- 分類相似度
  case when a.category = b.category then 1.0 else 0.0 end as category_similarity,
  -- 標籤相似度 (Jaccard)
  case 
    when a.tags && b.tags then
      array_length(a.tags & b.tags, 1)::numeric / 
      array_length(a.tags | b.tags, 1)::numeric
    else 0.0
  end as tag_similarity,
  -- 講師相似度
  case when a.instructor_id = b.instructor_id then 1.0 else 0.0 end as instructor_similarity,
  -- 課程長度相似度
  case 
    when a.lesson_count > 0 and b.lesson_count > 0 then
      1.0 - abs(a.lesson_count - b.lesson_count)::numeric / greatest(a.lesson_count, b.lesson_count)
    else 0.0
  end as length_similarity
from course_features a
cross join course_features b
where a.id != b.id;

-- 綜合推薦分數視圖
create or replace view public.course_recommendations as
with user_preferences as (
  select * from public.user_course_feedback
),
collaborative_scores as (
  select 
    up.user_id,
    co.course_b as recommended_course_id,
    sum(up.feedback_score * co.jaccard_similarity) as collaborative_score
  from user_preferences up
  join public.course_cooccurrence co on co.course_a = up.course_id
  group by up.user_id, co.course_b
),
content_scores as (
  select 
    up.user_id,
    cs.course_b as recommended_course_id,
    sum(up.feedback_score * (
      cs.difficulty_similarity * 0.3 +
      cs.category_similarity * 0.25 +
      cs.tag_similarity * 0.25 +
      cs.instructor_similarity * 0.1 +
      cs.length_similarity * 0.1
    )) as content_score
  from user_preferences up
  join public.course_content_similarity cs on cs.course_a = up.course_id
  group by up.user_id, cs.course_b
),
popularity_scores as (
  select 
    course_id,
    count(distinct user_id) as user_count,
    avg(feedback_score) as avg_feedback,
    log(count(distinct user_id) + 1) * avg(feedback_score) as popularity_score
  from user_preferences
  group by course_id
)
select 
  coalesce(cs.user_id, cos.user_id) as user_id,
  coalesce(cs.recommended_course_id, cos.recommended_course_id) as course_id,
  coalesce(cs.collaborative_score, 0) * 0.6 + 
  coalesce(cos.content_score, 0) * 0.3 + 
  coalesce(ps.popularity_score, 0) * 0.1 as recommendation_score,
  coalesce(cs.collaborative_score, 0) as collaborative_component,
  coalesce(cos.content_score, 0) as content_component,
  coalesce(ps.popularity_score, 0) as popularity_component
from collaborative_scores cs
full outer join content_scores cos on cs.user_id = cos.user_id 
  and cs.recommended_course_id = cos.recommended_course_id
left join popularity_scores ps on ps.course_id = coalesce(cs.recommended_course_id, cos.recommended_course_id)
where coalesce(cs.collaborative_score, 0) + coalesce(cos.content_score, 0) > 0;

-- 冷啟動推薦視圖（新用戶）
create or replace view public.cold_start_recommendations as
with popular_courses as (
  select 
    c.id,
    c.title,
    c.difficulty_level,
    c.category,
    count(distinct ucf.user_id) as user_count,
    avg(ucf.feedback_score) as avg_feedback,
    -- 熱門度分數：用戶數 * 平均回饋 * 時間衰減
    count(distinct ucf.user_id) * avg(ucf.feedback_score) * 
    exp(-extract(epoch from (now() - c.created_at)) / (30 * 24 * 3600)) as popularity_score
  from public.courses c
  join public.user_course_feedback ucf on ucf.course_id = c.id
  where c.published = true
  group by c.id, c.title, c.difficulty_level, c.category, c.created_at
  having count(distinct ucf.user_id) >= 3 -- 至少 3 個用戶互動
),
trending_courses as (
  select 
    c.id,
    count(distinct e.user_id) as recent_users,
    -- 趨勢分數：最近 7 天的活躍度
    count(distinct e.user_id) * 
    exp(-extract(epoch from (now() - max(e.created_at))) / (7 * 24 * 3600)) as trending_score
  from public.courses c
  join public.events e on e.course_id = c.id
  where e.created_at >= now() - interval '7 days'
    and e.type in ('video_play', 'chapter_view', 'chapter_complete')
  group by c.id
  having count(distinct e.user_id) >= 2
)
select 
  pc.id as course_id,
  pc.title,
  pc.difficulty_level,
  pc.category,
  pc.popularity_score,
  coalesce(tc.trending_score, 0) as trending_score,
  pc.popularity_score * 0.7 + coalesce(tc.trending_score, 0) * 0.3 as cold_start_score,
  pc.user_count,
  pc.avg_feedback
from popular_courses pc
left join trending_courses tc on tc.id = pc.id
order by cold_start_score desc;

-- 下一步學習推薦視圖
create or replace view public.next_step_recommendations as
with user_progress as (
  select 
    user_id,
    course_id,
    max(case when type = 'course_complete' then 1 else 0 end) as completed,
    count(distinct lesson_id) filter (where type = 'chapter_complete') as completed_lessons,
    max(difficulty_level) as max_completed_difficulty
  from public.events e
  join public.courses c on c.id = e.course_id
  where type in ('chapter_complete', 'course_complete')
  group by user_id, course_id, difficulty_level
),
user_skill_level as (
  select 
    user_id,
    max(max_completed_difficulty) as current_skill_level,
    array_agg(distinct course_id) filter (where completed = 1) as completed_courses
  from user_progress
  group by user_id
)
select 
  usl.user_id,
  c.id as course_id,
  c.title,
  c.difficulty_level,
  c.category,
  -- 推薦原因
  case 
    when c.difficulty_level = usl.current_skill_level then 'same_level'
    when c.difficulty_level = usl.current_skill_level + 1 then 'next_level'
    when c.instructor_id in (
      select distinct c2.instructor_id 
      from public.courses c2 
      where c2.id = any(usl.completed_courses)
    ) then 'same_instructor'
    when exists (
      select 1 from public.course_tags ct1
      join public.course_tags ct2 on ct1.tag_id = ct2.tag_id
      where ct1.course_id = c.id 
        and ct2.course_id = any(usl.completed_courses)
    ) then 'similar_topic'
    else 'recommended'
  end as recommendation_reason,
  -- 推薦分數
  case 
    when c.difficulty_level = usl.current_skill_level + 1 then 10 -- 下一個難度
    when c.difficulty_level = usl.current_skill_level then 8     -- 同難度
    when c.instructor_id in (
      select distinct c2.instructor_id 
      from public.courses c2 
      where c2.id = any(usl.completed_courses)
    ) then 7 -- 同講師
    when exists (
      select 1 from public.course_tags ct1
      join public.course_tags ct2 on ct1.tag_id = ct2.tag_id
      where ct1.course_id = c.id 
        and ct2.course_id = any(usl.completed_courses)
    ) then 6 -- 相似主題
    else 3
  end as next_step_score
from user_skill_level usl
cross join public.courses c
where c.published = true
  and not (c.id = any(usl.completed_courses)) -- 排除已完成課程
  and c.difficulty_level <= usl.current_skill_level + 2 -- 不超過當前技能 +2
order by usl.user_id, next_step_score desc;

-- 推薦緩存表（提升性能）
create table if not exists public.recommendation_cache (
  user_id uuid references auth.users(id) on delete cascade,
  course_id bigint references public.courses(id) on delete cascade,
  recommendation_type text not null check (recommendation_type in ('collaborative', 'content', 'cold_start', 'next_step')),
  score numeric not null,
  reason text,
  created_at timestamptz default now(),
  expires_at timestamptz default (now() + interval '24 hours'),
  primary key (user_id, course_id, recommendation_type)
);

-- 索引
create index if not exists idx_recommendation_cache_user_type on public.recommendation_cache(user_id, recommendation_type);
create index if not exists idx_recommendation_cache_expires on public.recommendation_cache(expires_at);
create index if not exists idx_user_course_feedback_user on public.user_course_feedback(user_id);
create index if not exists idx_user_course_feedback_course on public.user_course_feedback(course_id);

-- RLS 政策
alter table public.recommendation_cache enable row level security;

create policy "own recommendation cache" on public.recommendation_cache
for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 函數：獲取用戶推薦
create or replace function get_user_recommendations(
  p_user_id uuid,
  p_limit int default 12,
  p_exclude_completed boolean default true
) returns table (
  course_id bigint,
  title text,
  difficulty_level int,
  category text,
  instructor_name text,
  thumbnail_url text,
  recommendation_score numeric,
  recommendation_reason text
) as $$
declare
  user_has_history boolean;
begin
  -- 檢查用戶是否有互動歷史
  select exists(
    select 1 from public.user_course_feedback where user_id = p_user_id
  ) into user_has_history;
  
  if user_has_history then
    -- 有歷史：使用協同過濾 + 內容推薦
    return query
    select 
      c.id,
      c.title,
      c.difficulty_level,
      c.category,
      p.full_name as instructor_name,
      c.thumbnail_url,
      cr.recommendation_score,
      case 
        when cr.collaborative_component > cr.content_component then 'users_also_liked'
        when cr.content_component > 0 then 'similar_content'
        else 'popular'
      end as recommendation_reason
    from public.course_recommendations cr
    join public.courses c on c.id = cr.course_id
    join public.profiles p on p.id = c.instructor_id
    left join public.events completed on completed.user_id = p_user_id 
      and completed.course_id = c.id 
      and completed.type = 'course_complete'
    where cr.user_id = p_user_id
      and c.published = true
      and (not p_exclude_completed or completed.id is null)
    order by cr.recommendation_score desc
    limit p_limit;
  else
    -- 冷啟動：使用熱門 + 趨勢推薦
    return query
    select 
      c.id,
      c.title,
      c.difficulty_level,
      c.category,
      p.full_name as instructor_name,
      c.thumbnail_url,
      csr.cold_start_score as recommendation_score,
      case 
        when csr.trending_score > csr.popularity_score then 'trending'
        else 'popular'
      end as recommendation_reason
    from public.cold_start_recommendations csr
    join public.courses c on c.id = csr.course_id
    join public.profiles p on p.id = c.instructor_id
    where c.published = true
    order by csr.cold_start_score desc
    limit p_limit;
  end if;
end;
$$ language plpgsql security definer;

-- 函數：獲取下一步推薦
create or replace function get_next_step_recommendations(
  p_user_id uuid,
  p_current_course_id bigint default null,
  p_limit int default 6
) returns table (
  course_id bigint,
  title text,
  difficulty_level int,
  category text,
  instructor_name text,
  thumbnail_url text,
  recommendation_reason text,
  next_step_score int
) as $$
begin
  return query
  select 
    c.id,
    c.title,
    c.difficulty_level,
    c.category,
    p.full_name as instructor_name,
    c.thumbnail_url,
    nsr.recommendation_reason,
    nsr.next_step_score
  from public.next_step_recommendations nsr
  join public.courses c on c.id = nsr.course_id
  join public.profiles p on p.id = c.instructor_id
  where nsr.user_id = p_user_id
    and (p_current_course_id is null or c.id != p_current_course_id)
    and c.published = true
  order by nsr.next_step_score desc
  limit p_limit;
end;
$$ language plpgsql security definer;

-- 函數：刷新推薦緩存
create or replace function refresh_recommendation_cache(
  p_user_id uuid default null
) returns void as $$
begin
  if p_user_id is not null then
    -- 刷新特定用戶的緩存
    delete from public.recommendation_cache where user_id = p_user_id;
  else
    -- 清理過期緩存
    delete from public.recommendation_cache where expires_at < now();
  end if;
end;
$$ language plpgsql security definer;

-- 定時清理過期緩存的觸發器
create or replace function cleanup_expired_recommendations()
returns void as $$
begin
  delete from public.recommendation_cache where expires_at < now();
end;
$$ language plpgsql;
