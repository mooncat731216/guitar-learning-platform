-- 學習體驗功能 Migration
-- 建立日期: 2025-08-16
-- 功能: A-B 書籤、任務完成、成就系統

-- 1. 課程書籤表（A-B 片段）
create table if not exists public.lesson_bookmarks (
  id bigserial primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  lesson_id uuid not null references public.chapters(id) on delete cascade,
  t_start_sec int not null check (t_start_sec >= 0),
  t_end_sec int not null check (t_end_sec >= 0 and t_end_sec >= t_start_sec),
  label text not null default '',
  notes text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- 書籤索引
create index if not exists idx_bookmarks_user_lesson on public.lesson_bookmarks(user_id, lesson_id, created_at desc);
create index if not exists idx_bookmarks_user on public.lesson_bookmarks(user_id, created_at desc);

-- 2. 課程任務表（如果不存在）
create table if not exists public.lesson_tasks (
  id bigserial primary key,
  lesson_id uuid not null references public.chapters(id) on delete cascade,
  title text not null,
  description text,
  task_type text default 'practice' check (task_type in ('practice', 'quiz', 'submission', 'reading')),
  order_index int default 0,
  is_required boolean default true,
  points int default 10,
  created_at timestamptz default now()
);

-- 3. 任務完成狀態表
create table if not exists public.task_completions (
  user_id uuid not null references auth.users(id) on delete cascade,
  task_id bigint not null references public.lesson_tasks(id) on delete cascade,
  lesson_id uuid not null references public.chapters(id) on delete cascade,
  submission_id uuid references public.submissions(id) on delete set null,
  notes text,
  completed_at timestamptz default now(),
  primary key (user_id, task_id)
);

-- 任務完成索引
create index if not exists idx_task_completions_user on public.task_completions(user_id, completed_at desc);
create index if not exists idx_task_completions_lesson on public.task_completions(lesson_id, completed_at desc);

-- 4. 成就定義表
create table if not exists public.achievements (
  id bigserial primary key,
  code text unique not null,
  name text not null,
  description text,
  icon text not null default '🏆',
  category text default 'general' check (category in ('general', 'learning', 'social', 'milestone')),
  points int default 100,
  is_active boolean default true,
  created_at timestamptz default now()
);

-- 5. 用戶成就表
create table if not exists public.user_achievements (
  user_id uuid not null references auth.users(id) on delete cascade,
  achievement_id bigint not null references public.achievements(id) on delete cascade,
  awarded_at timestamptz default now(),
  meta jsonb default '{}'::jsonb,
  primary key (user_id, achievement_id)
);

-- 用戶成就索引
create index if not exists idx_user_achievements_user on public.user_achievements(user_id, awarded_at desc);
create index if not exists idx_user_achievements_achievement on public.user_achievements(achievement_id, awarded_at desc);

-- 6. 學習進度統計視圖
create or replace view public.user_learning_stats as
select 
  u.id as user_id,
  coalesce(tc.completed_tasks, 0) as completed_tasks,
  coalesce(bm.bookmarks_count, 0) as bookmarks_count,
  coalesce(sub.approved_submissions, 0) as approved_submissions,
  coalesce(ach.achievements_count, 0) as achievements_count,
  coalesce(ach.total_points, 0) as total_points
from auth.users u
left join (
  select user_id, count(*) as completed_tasks
  from public.task_completions
  group by user_id
) tc on u.id = tc.user_id
left join (
  select user_id, count(*) as bookmarks_count
  from public.lesson_bookmarks
  group by user_id
) bm on u.id = bm.user_id
left join (
  select author_id, count(*) as approved_submissions
  from public.submissions
  where status = 'approved'
  group by author_id
) sub on u.id = sub.author_id
left join (
  select ua.user_id, count(*) as achievements_count, sum(a.points) as total_points
  from public.user_achievements ua
  join public.achievements a on ua.achievement_id = a.id
  group by ua.user_id
) ach on u.id = ach.user_id;

-- 7. 學習日統計視圖（用於連續學習天數計算）
create or replace view public.user_learning_days as
select 
  user_id, 
  date_trunc('day', updated_at)::date as learning_date,
  count(*) as activities
from (
  -- 從進度記錄
  select user_id, updated_at from public.progress where completed or last_position_seconds > 0
  union all
  -- 從書籤記錄
  select user_id, created_at as updated_at from public.lesson_bookmarks
  union all
  -- 從任務完成記錄
  select user_id, completed_at as updated_at from public.task_completions
  union all
  -- 從投稿記錄
  select author_id as user_id, created_at as updated_at from public.submissions
) activities
group by user_id, date_trunc('day', updated_at)::date;

-- 8. 插入預設成就
insert into public.achievements(code, name, description, icon, category, points) values
('FIRST_SUBMISSION', '第一支投稿', '完成第一支學員作品投稿', '🏁', 'milestone', 100),
('COMPLETE_10', '十課達人', '完成 10 個章節任務', '✅', 'learning', 200),
('STREAK_7', '連續七天', '連續七天有學習紀錄', '🔥', 'learning', 300),
('BOOKMARK_MASTER', '書籤達人', '建立 50 個學習書籤', '📚', 'learning', 150),
('SOCIAL_BUTTERFLY', '社交達人', '獲得 100 個讚', '❤️', 'social', 250),
('FIRST_LIKE', '初次點讚', '第一次為他人作品點讚', '👍', 'social', 50),
('HELPFUL_COMMENTER', '樂於分享', '發表 20 則評論', '💬', 'social', 150),
('SPEED_LEARNER', '學習快手', '一天內完成 5 個任務', '⚡', 'learning', 200),
('NIGHT_OWL', '夜貓子', '深夜學習（23:00-05:00）', '🦉', 'general', 100),
('EARLY_BIRD', '早起鳥', '清晨學習（05:00-08:00）', '🐦', 'general', 100)
on conflict (code) do nothing;

-- 9. 插入一些示例任務（可選）
insert into public.lesson_tasks(lesson_id, title, description, task_type, order_index, points)
select 
  c.id,
  '基礎練習 - ' || c.title,
  '完成本章節的基礎練習，掌握核心技巧',
  'practice',
  1,
  50
from public.chapters c
where c.is_published = true
limit 10
on conflict do nothing;

-- 10. RLS 政策設定
-- 書籤 RLS
alter table public.lesson_bookmarks enable row level security;
create policy if not exists "own bookmarks" on public.lesson_bookmarks
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 任務 RLS（任務定義公開讀取）
alter table public.lesson_tasks enable row level security;
create policy if not exists "read lesson tasks" on public.lesson_tasks
  for select using (true);

-- 任務完成 RLS
alter table public.task_completions enable row level security;
create policy if not exists "own task completions" on public.task_completions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 成就定義 RLS（公開讀取）
alter table public.achievements enable row level security;
create policy if not exists "read achievements" on public.achievements
  for select using (true);

-- 用戶成就 RLS
alter table public.user_achievements enable row level security;
create policy if not exists "read own achievements" on public.user_achievements
  for select using (auth.uid() = user_id);

-- 11. 更新時間觸發器
create or replace function update_updated_at_column()
returns trigger as $$
begin
    new.updated_at = now();
    return new;
end;
$$ language 'plpgsql';

drop trigger if exists update_lesson_bookmarks_updated_at on public.lesson_bookmarks;
create trigger update_lesson_bookmarks_updated_at
  before update on public.lesson_bookmarks
  for each row execute function update_updated_at_column();

-- 12. 徽章頒發邏輯

-- 通用頒發函數：檢查是否已擁有，沒有則頒發
create or replace function public.award_achievement(
  p_user_id uuid,
  p_code text,
  p_meta jsonb default '{}'::jsonb
)
returns boolean
language plpgsql
security definer
as $$
declare
  achievement_record record;
  existing_count int;
begin
  -- 檢查成就是否存在且啟用
  select id, name into achievement_record
  from public.achievements
  where code = p_code and is_active = true;

  if achievement_record.id is null then
    return false;
  end if;

  -- 檢查用戶是否已擁有此成就
  select count(*) into existing_count
  from public.user_achievements
  where user_id = p_user_id and achievement_id = achievement_record.id;

  if existing_count > 0 then
    return false; -- 已擁有
  end if;

  -- 頒發成就
  insert into public.user_achievements(user_id, achievement_id, meta)
  values (p_user_id, achievement_record.id, p_meta);

  return true;
end $$;

-- 觸發器 1：第一支投稿通過審核
create or replace function public.on_submission_approved()
returns trigger
language plpgsql
security definer
as $$
declare
  approved_count int;
begin
  -- 只在狀態變為 approved 時觸發
  if NEW.status = 'approved' and (OLD.status is null or OLD.status != 'approved') then
    -- 檢查這是否為用戶第一支通過的投稿
    select count(*) into approved_count
    from public.submissions
    where author_id = NEW.author_id and status = 'approved';

    if approved_count = 1 then
      perform public.award_achievement(
        NEW.author_id,
        'FIRST_SUBMISSION',
        jsonb_build_object('submission_id', NEW.id, 'title', NEW.title)
      );
    end if;
  end if;

  return NEW;
end $$;

drop trigger if exists trg_award_on_submission on public.submissions;
create trigger trg_award_on_submission
  after update of status on public.submissions
  for each row execute function public.on_submission_approved();

-- 觸發器 2：完成任務數量里程碑
create or replace function public.on_task_completed_awards()
returns trigger
language plpgsql
security definer
as $$
declare
  completed_count int;
  today_completed_count int;
begin
  -- 計算用戶總完成任務數
  select count(*) into completed_count
  from public.task_completions
  where user_id = NEW.user_id;

  -- 檢查各種里程碑
  if completed_count = 10 then
    perform public.award_achievement(
      NEW.user_id,
      'COMPLETE_10',
      jsonb_build_object('task_id', NEW.task_id, 'total_tasks', completed_count)
    );
  end if;

  -- 檢查今日完成任務數（學習快手）
  select count(*) into today_completed_count
  from public.task_completions
  where user_id = NEW.user_id
    and date_trunc('day', completed_at) = date_trunc('day', now());

  if today_completed_count = 5 then
    perform public.award_achievement(
      NEW.user_id,
      'SPEED_LEARNER',
      jsonb_build_object('date', date_trunc('day', now()), 'tasks_completed', today_completed_count)
    );
  end if;

  -- 檢查學習時間（夜貓子 vs 早起鳥）
  if extract(hour from now()) between 23 and 23 or extract(hour from now()) between 0 and 5 then
    perform public.award_achievement(NEW.user_id, 'NIGHT_OWL');
  elsif extract(hour from now()) between 5 and 8 then
    perform public.award_achievement(NEW.user_id, 'EARLY_BIRD');
  end if;

  return NEW;
end $$;

drop trigger if exists trg_award_on_task_completion on public.task_completions;
create trigger trg_award_on_task_completion
  after insert on public.task_completions
  for each row execute function public.on_task_completed_awards();

-- 觸發器 3：書籤數量里程碑
create or replace function public.on_bookmark_created_awards()
returns trigger
language plpgsql
security definer
as $$
declare
  bookmark_count int;
begin
  -- 計算用戶書籤總數
  select count(*) into bookmark_count
  from public.lesson_bookmarks
  where user_id = NEW.user_id;

  if bookmark_count = 50 then
    perform public.award_achievement(
      NEW.user_id,
      'BOOKMARK_MASTER',
      jsonb_build_object('total_bookmarks', bookmark_count)
    );
  end if;

  return NEW;
end $$;

drop trigger if exists trg_award_on_bookmark on public.lesson_bookmarks;
create trigger trg_award_on_bookmark
  after insert on public.lesson_bookmarks
  for each row execute function public.on_bookmark_created_awards();

-- 觸發器 4：社交互動成就
create or replace function public.on_like_created_awards()
returns trigger
language plpgsql
security definer
as $$
declare
  like_count int;
  received_likes int;
begin
  -- 第一次點讚
  select count(*) into like_count
  from public.likes
  where user_id = NEW.user_id;

  if like_count = 1 then
    perform public.award_achievement(NEW.user_id, 'FIRST_LIKE');
  end if;

  -- 檢查被點讚數（需要通過 submissions 關聯）
  if NEW.target_type = 'submission' then
    select count(*) into received_likes
    from public.likes l
    join public.submissions s on l.target_id = s.id
    where s.author_id = (
      select author_id from public.submissions where id = NEW.target_id
    ) and l.target_type = 'submission';

    if received_likes = 100 then
      perform public.award_achievement(
        (select author_id from public.submissions where id = NEW.target_id),
        'SOCIAL_BUTTERFLY'
      );
    end if;
  end if;

  return NEW;
end $$;

drop trigger if exists trg_award_on_like on public.likes;
create trigger trg_award_on_like
  after insert on public.likes
  for each row execute function public.on_like_created_awards();

-- 觸發器 5：評論數量成就
create or replace function public.on_comment_created_awards()
returns trigger
language plpgsql
security definer
as $$
declare
  comment_count int;
begin
  -- 計算用戶評論總數
  select count(*) into comment_count
  from public.comments
  where author_id = NEW.author_id;

  if comment_count = 20 then
    perform public.award_achievement(
      NEW.author_id,
      'HELPFUL_COMMENTER',
      jsonb_build_object('total_comments', comment_count)
    );
  end if;

  return NEW;
end $$;

drop trigger if exists trg_award_on_comment on public.comments;
create trigger trg_award_on_comment
  after insert on public.comments
  for each row execute function public.on_comment_created_awards();

-- 13. 連續學習天數檢查函數（用於定時任務）
create or replace function public.check_learning_streaks()
returns void
language plpgsql
security definer
as $$
declare
  user_record record;
  consecutive_days int;
begin
  -- 檢查所有用戶的連續學習天數
  for user_record in
    select distinct user_id from public.user_learning_days
    where learning_date >= (current_date - interval '7 days')
  loop
    -- 計算連續天數
    with consecutive_learning as (
      select
        learning_date,
        learning_date - (row_number() over (order by learning_date))::int as group_date
      from public.user_learning_days
      where user_id = user_record.user_id
        and learning_date >= (current_date - interval '30 days')
      order by learning_date
    ),
    streak_groups as (
      select
        group_date,
        count(*) as streak_length,
        max(learning_date) as last_date
      from consecutive_learning
      group by group_date
    )
    select max(streak_length) into consecutive_days
    from streak_groups
    where last_date = current_date - 1; -- 昨天結束的連續學習

    -- 頒發 7 天連續學習成就
    if consecutive_days >= 7 then
      perform public.award_achievement(
        user_record.user_id,
        'STREAK_7',
        jsonb_build_object('streak_days', consecutive_days, 'end_date', current_date - 1)
      );
    end if;
  end loop;
end $$;

-- 14. 手動頒發成就的函數（管理員使用）
create or replace function public.admin_award_achievement(
  p_user_id uuid,
  p_code text,
  p_meta jsonb default '{}'::jsonb
)
returns boolean
language plpgsql
security definer
as $$
begin
  -- 檢查調用者是否為管理員
  if not public.is_admin(auth.uid()) then
    raise exception 'Access denied: Admin privileges required';
  end if;

  return public.award_achievement(p_user_id, p_code, p_meta);
end $$;
