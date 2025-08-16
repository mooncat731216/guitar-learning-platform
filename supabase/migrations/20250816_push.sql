-- Web Push 推播系統
-- 建立推播訂閱、通知記錄和排程系統

-- 推播訂閱表
create table if not exists public.push_subscriptions (
  id bigserial primary key,
  user_id uuid references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  platform text, -- 'web', 'android', 'ios'
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  last_used_at timestamptz default now(),
  is_active boolean default true
);

-- 推播通知記錄表
create table if not exists public.push_notifications (
  id bigserial primary key,
  user_id uuid references auth.users(id) on delete cascade,
  subscription_id bigint references public.push_subscriptions(id) on delete cascade,
  title text not null,
  body text not null,
  icon text,
  image text,
  badge text,
  data jsonb default '{}',
  tag text,
  require_interaction boolean default false,
  silent boolean default false,
  vibrate integer[],
  actions jsonb default '[]',
  
  -- 發送狀態
  status text default 'pending' check (status in ('pending', 'sent', 'failed', 'clicked', 'dismissed')),
  sent_at timestamptz,
  clicked_at timestamptz,
  dismissed_at timestamptz,
  error_message text,
  
  -- 分類和來源
  category text, -- 'learning_reminder', 'teacher_feedback', 'new_content', 'system'
  source text,   -- 'manual', 'scheduled', 'trigger'
  
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- 推播排程表
create table if not exists public.push_schedules (
  id bigserial primary key,
  name text not null,
  description text,
  
  -- 排程設定
  schedule_type text not null check (schedule_type in ('daily', 'weekly', 'monthly', 'cron')),
  schedule_value text not null, -- 時間或 cron 表達式
  timezone text default 'Asia/Taipei',
  
  -- 推播內容
  title_template text not null,
  body_template text not null,
  icon text,
  image text,
  data_template jsonb default '{}',
  category text not null,
  
  -- 目標用戶條件
  target_conditions jsonb default '{}', -- 用戶篩選條件
  
  -- 狀態
  is_active boolean default true,
  last_run_at timestamptz,
  next_run_at timestamptz,
  
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- 推播模板表
create table if not exists public.push_templates (
  id bigserial primary key,
  name text not null unique,
  description text,
  category text not null,
  
  -- 模板內容
  title_template text not null,
  body_template text not null,
  icon text,
  image text,
  data_template jsonb default '{}',
  actions_template jsonb default '[]',
  
  -- 設定
  require_interaction boolean default false,
  silent boolean default false,
  vibrate integer[],
  
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- 推播統計視圖
create or replace view public.push_stats as
select 
  date_trunc('day', created_at) as date,
  category,
  count(*) as total_sent,
  count(*) filter (where status = 'sent') as successful_sent,
  count(*) filter (where status = 'failed') as failed_sent,
  count(*) filter (where status = 'clicked') as clicked,
  count(*) filter (where status = 'dismissed') as dismissed,
  round(
    count(*) filter (where status = 'clicked')::numeric / 
    nullif(count(*) filter (where status = 'sent'), 0) * 100, 
    2
  ) as click_rate
from public.push_notifications
where created_at >= current_date - interval '30 days'
group by date_trunc('day', created_at), category
order by date desc;

-- 用戶推播偏好表
create table if not exists public.user_push_preferences (
  id bigserial primary key,
  user_id uuid references auth.users(id) on delete cascade unique,
  
  -- 全域設定
  push_enabled boolean default true,
  quiet_hours_start time,
  quiet_hours_end time,
  timezone text default 'Asia/Taipei',
  
  -- 分類偏好
  learning_reminders boolean default true,
  teacher_feedback boolean default true,
  new_content boolean default true,
  system_notifications boolean default true,
  marketing boolean default false,
  
  -- 頻率限制
  max_daily_notifications integer default 5,
  
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- 索引
create index if not exists idx_push_subscriptions_user_id on public.push_subscriptions(user_id);
create index if not exists idx_push_subscriptions_active on public.push_subscriptions(is_active) where is_active = true;
create index if not exists idx_push_notifications_user_id on public.push_notifications(user_id);
create index if not exists idx_push_notifications_status on public.push_notifications(status);
create index if not exists idx_push_notifications_category on public.push_notifications(category);
create index if not exists idx_push_notifications_created_at on public.push_notifications(created_at);
create index if not exists idx_push_schedules_active on public.push_schedules(is_active) where is_active = true;
create index if not exists idx_push_schedules_next_run on public.push_schedules(next_run_at) where is_active = true;

-- RLS 政策
alter table public.push_subscriptions enable row level security;
alter table public.push_notifications enable row level security;
alter table public.push_schedules enable row level security;
alter table public.push_templates enable row level security;
alter table public.user_push_preferences enable row level security;

-- 用戶只能管理自己的推播訂閱
create policy "own push subscriptions" on public.push_subscriptions
for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 用戶只能查看自己的推播通知
create policy "own push notifications" on public.push_notifications
for select using (auth.uid() = user_id);

-- 管理員可以管理推播排程
create policy "admin push schedules" on public.push_schedules
for all using (
  exists (
    select 1 from public.profiles 
    where id = auth.uid() and role = 'admin'
  )
);

-- 管理員可以管理推播模板
create policy "admin push templates" on public.push_templates
for all using (
  exists (
    select 1 from public.profiles 
    where id = auth.uid() and role = 'admin'
  )
);

-- 用戶可以查看推播模板
create policy "view push templates" on public.push_templates
for select using (true);

-- 用戶只能管理自己的推播偏好
create policy "own push preferences" on public.user_push_preferences
for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 觸發器：更新 updated_at
create or replace function update_push_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

create trigger update_push_subscriptions_updated_at
  before update on public.push_subscriptions
  for each row execute function update_push_updated_at();

create trigger update_push_notifications_updated_at
  before update on public.push_notifications
  for each row execute function update_push_updated_at();

create trigger update_push_schedules_updated_at
  before update on public.push_schedules
  for each row execute function update_push_updated_at();

create trigger update_push_templates_updated_at
  before update on public.push_templates
  for each row execute function update_push_updated_at();

create trigger update_user_push_preferences_updated_at
  before update on public.user_push_preferences
  for each row execute function update_push_updated_at();

-- 函數：檢查用戶推播偏好
create or replace function check_user_push_preference(
  p_user_id uuid,
  p_category text
) returns boolean as $$
declare
  preferences record;
  current_hour integer;
begin
  -- 獲取用戶偏好
  select * into preferences
  from public.user_push_preferences
  where user_id = p_user_id;
  
  -- 如果沒有偏好設定，使用預設值
  if not found then
    return case p_category
      when 'marketing' then false
      else true
    end;
  end if;
  
  -- 檢查全域開關
  if not preferences.push_enabled then
    return false;
  end if;
  
  -- 檢查分類偏好
  case p_category
    when 'learning_reminders' then
      if not preferences.learning_reminders then return false; end if;
    when 'teacher_feedback' then
      if not preferences.teacher_feedback then return false; end if;
    when 'new_content' then
      if not preferences.new_content then return false; end if;
    when 'system_notifications' then
      if not preferences.system_notifications then return false; end if;
    when 'marketing' then
      if not preferences.marketing then return false; end if;
  end case;
  
  -- 檢查安靜時間
  if preferences.quiet_hours_start is not null and preferences.quiet_hours_end is not null then
    current_hour := extract(hour from now() at time zone coalesce(preferences.timezone, 'Asia/Taipei'));
    
    if preferences.quiet_hours_start <= preferences.quiet_hours_end then
      -- 同一天的安靜時間
      if current_hour >= extract(hour from preferences.quiet_hours_start) and 
         current_hour < extract(hour from preferences.quiet_hours_end) then
        return false;
      end if;
    else
      -- 跨天的安靜時間
      if current_hour >= extract(hour from preferences.quiet_hours_start) or 
         current_hour < extract(hour from preferences.quiet_hours_end) then
        return false;
      end if;
    end if;
  end if;
  
  return true;
end;
$$ language plpgsql security definer;

-- 函數：檢查每日推播限制
create or replace function check_daily_push_limit(
  p_user_id uuid
) returns boolean as $$
declare
  preferences record;
  daily_count integer;
begin
  -- 獲取用戶偏好
  select * into preferences
  from public.user_push_preferences
  where user_id = p_user_id;
  
  -- 如果沒有偏好設定，使用預設限制
  if not found then
    preferences.max_daily_notifications := 5;
  end if;
  
  -- 計算今日已發送數量
  select count(*) into daily_count
  from public.push_notifications
  where user_id = p_user_id
    and status = 'sent'
    and created_at >= current_date;
  
  return daily_count < preferences.max_daily_notifications;
end;
$$ language plpgsql security definer;

-- 插入預設推播模板
insert into public.push_templates (name, description, category, title_template, body_template, icon, data_template) values
('daily_reminder', '每日學習提醒', 'learning_reminders', '今天刷一下？🎸', '每天練習 10 分鐘，進步看得見！', '/icons/icon-192x192.png', '{"action": "open_practice"}'),
('teacher_feedback', '老師回饋通知', 'teacher_feedback', '老師給了新的回饋', '您的作品「{{submission_title}}」收到了老師的評語', '/icons/teacher-feedback.png', '{"action": "view_feedback", "submission_id": "{{submission_id}}"}'),
('resubmission_request', '請重交通知', 'teacher_feedback', '需要重新提交作品', '老師建議您重新提交「{{submission_title}}」', '/icons/resubmission.png', '{"action": "resubmit", "submission_id": "{{submission_id}}"}'),
('new_course', '新課程上架', 'new_content', '新課程上架了！', '「{{course_title}}」現在可以開始學習了', '/icons/new-course.png', '{"action": "view_course", "course_id": "{{course_id}}"}'),
('course_update', '課程更新通知', 'new_content', '您追蹤的課程有更新', '「{{course_title}}」新增了章節', '/icons/course-update.png', '{"action": "view_course", "course_id": "{{course_id}}"}'),
('achievement_unlocked', '成就解鎖', 'system_notifications', '恭喜解鎖新成就！🏆', '您獲得了「{{achievement_name}}」成就', '/icons/achievement.png', '{"action": "view_achievements"}'),
('streak_reminder', '連續學習提醒', 'learning_reminders', '保持連續學習！🔥', '您已經連續學習 {{streak_days}} 天，繼續保持！', '/icons/streak.png', '{"action": "continue_streak"}')
on conflict (name) do nothing;

-- 插入預設推播排程
insert into public.push_schedules (name, description, schedule_type, schedule_value, title_template, body_template, category, target_conditions) values
('daily_learning_reminder', '每日學習提醒', 'daily', '20:00', '今天刷一下？🎸', '每天練習讓您更進步！', 'learning_reminders', '{"no_activity_today": true}')
on conflict do nothing;
