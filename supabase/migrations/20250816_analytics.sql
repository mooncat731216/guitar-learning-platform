-- 數據分析 Migration
-- 建立日期: 2025-08-16
-- 功能: 事件追蹤、彙總視圖、分析查詢

-- 1. 事件表（寫繁就贏）
create table if not exists public.events (
  id bigserial primary key,
  user_id uuid references auth.users(id),
  session_id uuid not null,
  type text not null,              -- 'page_view','play_start','lesson_complete','subscribe_started','subscribe_succeeded','like','comment',...
  course_id bigint references public.courses(id),
  lesson_id bigint references public.chapters(id), -- 使用 chapters 表
  submission_id bigint references public.submissions(id),
  value numeric,                   -- 可選：播放秒數、價格等
  meta jsonb default '{}'::jsonb,  -- {utm, device, ab_variant, referrer, ...}
  ip_hash text,
  user_agent text,
  created_at timestamptz default now()
);

-- 事件表索引
create index if not exists idx_events_type_created on public.events(type, created_at desc);
create index if not exists idx_events_user_created on public.events(user_id, created_at desc);
create index if not exists idx_events_session_created on public.events(session_id, created_at desc);
create index if not exists idx_events_course_type on public.events(course_id, type, created_at desc);
create index if not exists idx_events_lesson_type on public.events(lesson_id, type, created_at desc);
create index if not exists idx_events_created_date on public.events(date_trunc('day', created_at));

-- 2. RLS 政策
alter table public.events enable row level security;

-- 用戶只能讀取自己的事件
create policy "events_read_own" on public.events 
for select using (auth.uid() = user_id);

-- 管理員可以讀取所有事件
create policy "events_read_admin" on public.events 
for select using (public.is_admin(auth.uid()));

-- 寫入走 service role，不開放 insert/update policy

-- 3. DAU/WAU/MAU 視圖
create or replace view public.metrics_active_users as
select 
  'DAU'::text as period_type, 
  date_trunc('day', created_at) as period_start, 
  count(distinct user_id) as active_users
from public.events 
where user_id is not null 
  and created_at >= now() - interval '30 days'
group by 2

union all

select 
  'WAU'::text, 
  date_trunc('week', created_at), 
  count(distinct user_id) 
from public.events 
where user_id is not null 
  and created_at >= now() - interval '12 weeks'
group by 2

union all

select 
  'MAU'::text, 
  date_trunc('month', created_at), 
  count(distinct user_id) 
from public.events 
where user_id is not null 
  and created_at >= now() - interval '12 months'
group by 2

order by period_type, period_start;

-- 4. 轉化漏斗視圖（7天）
create or replace view public.metrics_funnel_7d as
with user_events as (
  select 
    user_id,
    min(created_at) filter (where type = 'page_view') as first_visit,
    min(created_at) filter (where type = 'signup_completed') as signup_time,
    min(created_at) filter (where type = 'play_start') as first_play,
    min(created_at) filter (where type = 'subscribe_succeeded') as subscription_time,
    min(created_at) filter (where type = 'submission_created') as first_submission
  from public.events
  where created_at >= now() - interval '7 days'
    and user_id is not null
  group by user_id
),
funnel_stats as (
  select
    count(*) filter (where first_visit is not null) as visitors,
    count(*) filter (where signup_time is not null) as signups,
    count(*) filter (where first_play is not null) as first_plays,
    count(*) filter (where subscription_time is not null) as subscribers,
    count(*) filter (where first_submission is not null) as submitters
  from user_events
)
select 
  visitors,
  signups,
  first_plays,
  subscribers,
  submitters,
  case when visitors > 0 then round((signups::numeric / visitors * 100), 2) else 0 end as signup_rate,
  case when signups > 0 then round((first_plays::numeric / signups * 100), 2) else 0 end as activation_rate,
  case when first_plays > 0 then round((subscribers::numeric / first_plays * 100), 2) else 0 end as conversion_rate,
  case when subscribers > 0 then round((submitters::numeric / subscribers * 100), 2) else 0 end as engagement_rate
from funnel_stats;

-- 5. 課程完成率視圖
create or replace view public.course_completion_stats as
select 
  c.id as course_id,
  c.title as course_title,
  c.level,
  count(distinct e.user_id) filter (where e.type = 'course_started') as students_started,
  count(distinct e.user_id) filter (where e.type = 'lesson_completed') as students_with_completions,
  count(*) filter (where e.type = 'lesson_completed') as total_lesson_completions,
  count(distinct ch.id) as total_lessons,
  case 
    when count(distinct e.user_id) filter (where e.type = 'course_started') > 0 
    then round((count(distinct e.user_id) filter (where e.type = 'lesson_completed')::numeric / 
                count(distinct e.user_id) filter (where e.type = 'course_started') * 100), 2)
    else 0 
  end as completion_rate,
  avg(e.value) filter (where e.type = 'lesson_watch_time') as avg_watch_time_seconds
from public.courses c
left join public.chapters ch on ch.course_id = c.id and ch.is_published = true
left join public.events e on e.course_id = c.id and e.created_at >= now() - interval '30 days'
where c.is_published = true
group by c.id, c.title, c.level
order by students_started desc;

-- 6. 用戶留存分析視圖
create or replace view public.user_retention_cohorts as
with user_cohorts as (
  select 
    user_id,
    date_trunc('week', min(created_at)) as cohort_week
  from public.events
  where type = 'signup_completed' and user_id is not null
  group by user_id
),
user_activity as (
  select 
    e.user_id,
    uc.cohort_week,
    date_trunc('week', e.created_at) as activity_week,
    extract(week from e.created_at) - extract(week from uc.cohort_week) as week_number
  from public.events e
  join user_cohorts uc on e.user_id = uc.user_id
  where e.type in ('page_view', 'play_start', 'lesson_completed')
    and e.created_at >= uc.cohort_week
  group by e.user_id, uc.cohort_week, activity_week
)
select 
  cohort_week,
  count(distinct case when week_number = 0 then user_id end) as week_0,
  count(distinct case when week_number = 1 then user_id end) as week_1,
  count(distinct case when week_number = 2 then user_id end) as week_2,
  count(distinct case when week_number = 3 then user_id end) as week_3,
  count(distinct case when week_number = 4 then user_id end) as week_4,
  case 
    when count(distinct case when week_number = 0 then user_id end) > 0
    then round((count(distinct case when week_number = 1 then user_id end)::numeric / 
                count(distinct case when week_number = 0 then user_id end) * 100), 2)
    else 0 
  end as week_1_retention,
  case 
    when count(distinct case when week_number = 0 then user_id end) > 0
    then round((count(distinct case when week_number = 4 then user_id end)::numeric / 
                count(distinct case when week_number = 0 then user_id end) * 100), 2)
    else 0 
  end as week_4_retention
from user_activity
where cohort_week >= now() - interval '12 weeks'
group by cohort_week
order by cohort_week desc;

-- 7. 營收分析視圖
create or replace view public.revenue_metrics as
with subscription_events as (
  select 
    e.user_id,
    e.created_at,
    e.value as amount,
    e.meta->>'plan_id' as plan_id,
    e.meta->>'currency' as currency
  from public.events e
  where e.type = 'subscribe_succeeded'
    and e.value is not null
),
monthly_revenue as (
  select 
    date_trunc('month', created_at) as month,
    count(*) as new_subscriptions,
    sum(amount) as revenue,
    count(distinct user_id) as unique_subscribers
  from subscription_events
  where created_at >= now() - interval '12 months'
  group by 1
),
current_subscriptions as (
  select count(*) as active_subscriptions
  from public.user_subscriptions
  where status = 'active'
    and (cancelled_at is null or cancelled_at > now())
)
select 
  mr.*,
  cs.active_subscriptions,
  case 
    when mr.unique_subscribers > 0 
    then round((mr.revenue / mr.unique_subscribers), 2)
    else 0 
  end as arpu
from monthly_revenue mr
cross join current_subscriptions cs
order by mr.month desc;

-- 8. A/B 測試結果視圖
create or replace view public.ab_test_results as
select 
  e.meta->>'experiment_id' as experiment_id,
  e.meta->>'variant' as variant,
  count(*) filter (where e.type = 'experiment_exposure') as exposures,
  count(*) filter (where e.type = 'subscribe_started') as subscribe_starts,
  count(*) filter (where e.type = 'subscribe_succeeded') as conversions,
  case 
    when count(*) filter (where e.type = 'experiment_exposure') > 0
    then round((count(*) filter (where e.type = 'subscribe_succeeded')::numeric / 
                count(*) filter (where e.type = 'experiment_exposure') * 100), 2)
    else 0 
  end as conversion_rate
from public.events e
where e.meta ? 'experiment_id'
  and e.meta ? 'variant'
  and e.created_at >= now() - interval '30 days'
group by 1, 2
order by 1, 2;

-- 9. 實時統計視圖
create or replace view public.realtime_stats as
select 
  (select count(*) from public.events where created_at >= now() - interval '1 hour') as events_last_hour,
  (select count(distinct user_id) from public.events where created_at >= now() - interval '1 hour' and user_id is not null) as active_users_last_hour,
  (select count(*) from public.events where type = 'play_start' and created_at >= now() - interval '1 hour') as plays_last_hour,
  (select count(*) from public.events where type = 'subscribe_succeeded' and created_at >= now() - interval '24 hours') as subscriptions_last_24h,
  (select count(*) from public.events where type = 'submission_created' and created_at >= now() - interval '24 hours') as submissions_last_24h;

-- 10. 事件類型統計
create or replace view public.event_type_stats as
select 
  type,
  count(*) as total_events,
  count(distinct user_id) as unique_users,
  count(distinct session_id) as unique_sessions,
  min(created_at) as first_seen,
  max(created_at) as last_seen
from public.events
where created_at >= now() - interval '7 days'
group by type
order by total_events desc;

-- 11. 工具函數

-- 生成會話 ID
create or replace function public.generate_session_id()
returns uuid
language sql
as $$
  select gen_random_uuid();
$$;

-- 記錄事件的安全函數
create or replace function public.track_event(
  p_session_id uuid,
  p_type text,
  p_course_id bigint default null,
  p_lesson_id bigint default null,
  p_submission_id bigint default null,
  p_value numeric default null,
  p_meta jsonb default '{}'::jsonb
)
returns bigint
language plpgsql
security definer
as $$
declare
  event_id bigint;
  current_user_id uuid;
begin
  -- 獲取當前用戶 ID（如果已登入）
  current_user_id := auth.uid();
  
  -- 插入事件
  insert into public.events (
    user_id,
    session_id,
    type,
    course_id,
    lesson_id,
    submission_id,
    value,
    meta,
    ip_hash,
    user_agent
  ) values (
    current_user_id,
    p_session_id,
    p_type,
    p_course_id,
    p_lesson_id,
    p_submission_id,
    p_value,
    p_meta,
    encode(sha256(current_setting('request.headers')::jsonb->>'x-forwarded-for'::text), 'hex'),
    current_setting('request.headers')::jsonb->>'user-agent'
  )
  returning id into event_id;
  
  return event_id;
exception
  when others then
    -- 靜默失敗，不影響主要功能
    return null;
end $$;

-- 12. 清理舊事件的函數
create or replace function public.cleanup_old_events()
returns void
language plpgsql
security definer
as $$
begin
  -- 刪除 90 天前的事件（保留重要事件）
  delete from public.events
  where created_at < now() - interval '90 days'
    and type not in ('signup_completed', 'subscribe_succeeded', 'subscribe_cancelled');
    
  -- 刪除 365 天前的所有事件
  delete from public.events
  where created_at < now() - interval '365 days';
end $$;

-- 13. 預設事件類型說明（註解）
comment on table public.events is '事件追蹤表，記錄用戶行為和系統事件';
comment on column public.events.type is '事件類型：page_view, signup_started, signup_completed, play_start, play_pause, play_complete, lesson_completed, course_started, course_completed, subscribe_started, subscribe_succeeded, subscribe_cancelled, submission_created, submission_approved, like_added, comment_added, achievement_earned, bookmark_added, task_completed';
comment on column public.events.value is '事件數值：播放秒數、價格、評分等';
comment on column public.events.meta is 'JSON 元數據：UTM 參數、設備資訊、A/B 測試變體、推薦來源等';
