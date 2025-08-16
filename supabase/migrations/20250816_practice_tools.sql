-- 練功神器：節拍器 + 調音器 + 練習計時
-- 建立練習工具的資料庫架構

-- 練習會話表
create table if not exists public.practice_sessions (
  id bigserial primary key,
  user_id uuid references auth.users(id) on delete cascade,
  lesson_id bigint references public.lessons(id) on delete set null,
  course_id bigint references public.courses(id) on delete set null,
  
  -- 會話資訊
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  duration_seconds int, -- 實際練習時長（秒）
  paused_duration_seconds int default 0, -- 暫停時長
  
  -- 練習設定
  device text, -- 'mobile', 'desktop', 'tablet'
  bpm int, -- 使用的節拍器 BPM
  tuner_used boolean default false, -- 是否使用調音器
  metronome_used boolean default false, -- 是否使用節拍器
  
  -- 練習筆記
  notes text,
  difficulty_rating int check (difficulty_rating between 1 and 5), -- 練習難度評分
  satisfaction_rating int check (satisfaction_rating between 1 and 5), -- 滿意度評分
  
  -- 元數據
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- 練習設定表
create table if not exists public.practice_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  
  -- 節拍器設定
  default_bpm int default 70 check (default_bpm between 30 and 300),
  tap_tempo_enabled boolean default true,
  count_in_bars int default 1 check (count_in_bars between 0 and 8),
  metronome_volume numeric default 0.7 check (metronome_volume between 0 and 1),
  metronome_sound text default 'click' check (metronome_sound in ('click', 'beep', 'wood', 'digital')),
  accent_enabled boolean default true, -- 重音節拍
  subdivision text default '4/4' check (subdivision in ('4/4', '3/4', '2/4', '6/8', '12/8')),
  
  -- 調音器設定
  tuner_ref_a numeric default 440 check (tuner_ref_a between 415 and 466), -- A4 參考頻率
  tuner_sensitivity numeric default 0.8 check (tuner_sensitivity between 0.1 and 1.0),
  tuner_notation text default 'sharp' check (tuner_notation in ('sharp', 'flat')), -- 升降記號偏好
  
  -- 練習計時設定
  auto_pause_enabled boolean default false, -- 自動暫停（檢測到靜音）
  break_reminder_minutes int default 25, -- 休息提醒間隔
  daily_goal_minutes int default 30, -- 每日練習目標
  
  -- 通知設定
  practice_reminders boolean default true,
  reminder_time time default '19:00', -- 練習提醒時間
  
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- 練習統計視圖
create or replace view public.practice_stats as
select 
  user_id,
  date_trunc('day', started_at) as practice_date,
  count(*) as sessions_count,
  sum(duration_seconds) as total_seconds,
  avg(duration_seconds) as avg_session_seconds,
  sum(case when metronome_used then duration_seconds else 0 end) as metronome_seconds,
  sum(case when tuner_used then 1 else 0 end) as tuner_sessions,
  avg(difficulty_rating) as avg_difficulty,
  avg(satisfaction_rating) as avg_satisfaction,
  array_agg(distinct bpm) filter (where bpm is not null) as bpms_used,
  string_agg(distinct notes, ' | ') filter (where notes is not null) as session_notes
from public.practice_sessions
where ended_at is not null
group by user_id, date_trunc('day', started_at);

-- 練習連續天數視圖
create or replace view public.practice_streaks as
with daily_practice as (
  select 
    user_id,
    date_trunc('day', started_at)::date as practice_date,
    sum(duration_seconds) as total_seconds
  from public.practice_sessions
  where ended_at is not null
  group by user_id, date_trunc('day', started_at)::date
),
streak_groups as (
  select 
    user_id,
    practice_date,
    total_seconds,
    practice_date - (row_number() over (partition by user_id order by practice_date))::int as streak_group
  from daily_practice
),
streaks as (
  select 
    user_id,
    streak_group,
    min(practice_date) as streak_start,
    max(practice_date) as streak_end,
    count(*) as streak_length,
    sum(total_seconds) as streak_total_seconds
  from streak_groups
  group by user_id, streak_group
)
select 
  user_id,
  max(streak_length) as longest_streak,
  case 
    when max(streak_end) = current_date - interval '1 day' or max(streak_end) = current_date 
    then (select streak_length from streaks s2 where s2.user_id = streaks.user_id and s2.streak_end = max(streaks.streak_end))
    else 0 
  end as current_streak,
  sum(streak_total_seconds) as total_practice_seconds,
  count(distinct streak_group) as total_streaks
from streaks
group by user_id;

-- 每週練習總結視圖
create or replace view public.weekly_practice_summary as
select 
  user_id,
  date_trunc('week', started_at) as week_start,
  count(*) as sessions_count,
  sum(duration_seconds) as total_seconds,
  sum(duration_seconds) / 60.0 as total_minutes,
  count(distinct date_trunc('day', started_at)) as practice_days,
  avg(bpm) filter (where bpm is not null) as avg_bpm,
  sum(case when metronome_used then 1 else 0 end) as metronome_sessions,
  sum(case when tuner_used then 1 else 0 end) as tuner_sessions,
  avg(difficulty_rating) filter (where difficulty_rating is not null) as avg_difficulty,
  avg(satisfaction_rating) filter (where satisfaction_rating is not null) as avg_satisfaction
from public.practice_sessions
where ended_at is not null
group by user_id, date_trunc('week', started_at);

-- 索引
create index if not exists idx_practice_sessions_user_id on public.practice_sessions(user_id);
create index if not exists idx_practice_sessions_user_day on public.practice_sessions(user_id, started_at);
create index if not exists idx_practice_sessions_lesson on public.practice_sessions(lesson_id) where lesson_id is not null;
create index if not exists idx_practice_sessions_course on public.practice_sessions(course_id) where course_id is not null;
create index if not exists idx_practice_sessions_ended on public.practice_sessions(ended_at) where ended_at is not null;

-- RLS 政策
alter table public.practice_sessions enable row level security;
alter table public.practice_settings enable row level security;

-- 用戶只能管理自己的練習會話
create policy "own practice sessions" on public.practice_sessions
for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 用戶只能管理自己的練習設定
create policy "own practice settings" on public.practice_settings
for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 觸發器：更新 updated_at
create or replace function update_practice_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

create trigger update_practice_sessions_updated_at
  before update on public.practice_sessions
  for each row execute function update_practice_updated_at();

create trigger update_practice_settings_updated_at
  before update on public.practice_settings
  for each row execute function update_practice_updated_at();

-- 觸發器：自動計算練習時長
create or replace function calculate_practice_duration()
returns trigger as $$
begin
  if new.ended_at is not null and new.started_at is not null then
    new.duration_seconds = extract(epoch from (new.ended_at - new.started_at))::int - coalesce(new.paused_duration_seconds, 0);
  end if;
  return new;
end;
$$ language plpgsql;

create trigger calculate_practice_session_duration
  before insert or update on public.practice_sessions
  for each row execute function calculate_practice_duration();

-- 函數：獲取用戶練習統計
create or replace function get_user_practice_stats(
  p_user_id uuid,
  p_days int default 30
) returns jsonb as $$
declare
  result jsonb;
begin
  select jsonb_build_object(
    'total_sessions', count(*),
    'total_minutes', round(sum(duration_seconds) / 60.0, 1),
    'avg_session_minutes', round(avg(duration_seconds) / 60.0, 1),
    'practice_days', count(distinct date_trunc('day', started_at)),
    'metronome_usage_rate', round(
      sum(case when metronome_used then 1 else 0 end)::numeric / count(*) * 100, 1
    ),
    'tuner_usage_rate', round(
      sum(case when tuner_used then 1 else 0 end)::numeric / count(*) * 100, 1
    ),
    'avg_bpm', round(avg(bpm), 0),
    'avg_difficulty', round(avg(difficulty_rating), 1),
    'avg_satisfaction', round(avg(satisfaction_rating), 1),
    'current_streak', coalesce((
      select current_streak from public.practice_streaks where user_id = p_user_id
    ), 0),
    'longest_streak', coalesce((
      select longest_streak from public.practice_streaks where user_id = p_user_id
    ), 0)
  ) into result
  from public.practice_sessions
  where user_id = p_user_id
    and ended_at is not null
    and started_at >= current_date - interval '1 day' * p_days;
  
  return coalesce(result, '{}'::jsonb);
end;
$$ language plpgsql security definer;

-- 函數：檢查每日目標完成
create or replace function check_daily_goal_completion(
  p_user_id uuid,
  p_date date default current_date
) returns jsonb as $$
declare
  daily_goal_minutes int;
  practiced_minutes numeric;
  result jsonb;
begin
  -- 獲取用戶每日目標
  select daily_goal_minutes into daily_goal_minutes
  from public.practice_settings
  where user_id = p_user_id;
  
  if daily_goal_minutes is null then
    daily_goal_minutes := 30; -- 預設 30 分鐘
  end if;
  
  -- 計算當日練習時間
  select coalesce(sum(duration_seconds) / 60.0, 0) into practiced_minutes
  from public.practice_sessions
  where user_id = p_user_id
    and date_trunc('day', started_at) = p_date
    and ended_at is not null;
  
  select jsonb_build_object(
    'date', p_date,
    'goal_minutes', daily_goal_minutes,
    'practiced_minutes', round(practiced_minutes, 1),
    'completion_rate', round(practiced_minutes / daily_goal_minutes * 100, 1),
    'goal_achieved', practiced_minutes >= daily_goal_minutes
  ) into result;
  
  return result;
end;
$$ language plpgsql security definer;

-- 函數：獲取練習建議
create or replace function get_practice_suggestions(
  p_user_id uuid
) returns jsonb as $$
declare
  stats record;
  suggestions jsonb := '[]'::jsonb;
begin
  -- 獲取用戶最近的練習統計
  select 
    avg(duration_seconds) / 60.0 as avg_session_minutes,
    avg(bpm) as avg_bpm,
    sum(case when metronome_used then 1 else 0 end)::numeric / count(*) as metronome_rate,
    avg(difficulty_rating) as avg_difficulty,
    avg(satisfaction_rating) as avg_satisfaction
  into stats
  from public.practice_sessions
  where user_id = p_user_id
    and ended_at is not null
    and started_at >= current_date - interval '7 days';
  
  -- 基於統計生成建議
  if stats.avg_session_minutes < 15 then
    suggestions := suggestions || jsonb_build_object(
      'type', 'duration',
      'title', '延長練習時間',
      'description', '建議每次練習至少 15-20 分鐘，有助於建立肌肉記憶',
      'priority', 'high'
    );
  end if;
  
  if stats.metronome_rate < 0.5 then
    suggestions := suggestions || jsonb_build_object(
      'type', 'metronome',
      'title', '多使用節拍器',
      'description', '節拍器能幫助建立穩定的節奏感，建議在練習時經常使用',
      'priority', 'medium'
    );
  end if;
  
  if stats.avg_bpm < 80 and stats.avg_difficulty > 3 then
    suggestions := suggestions || jsonb_build_object(
      'type', 'tempo',
      'title', '放慢練習速度',
      'description', '對於困難的曲目，建議先用較慢的速度練習，確保準確性',
      'priority', 'high'
    );
  end if;
  
  if stats.avg_satisfaction < 3 then
    suggestions := suggestions || jsonb_build_object(
      'type', 'motivation',
      'title', '調整練習內容',
      'description', '嘗試練習一些您喜歡的曲目，保持練習的樂趣',
      'priority', 'medium'
    );
  end if;
  
  return suggestions;
end;
$$ language plpgsql security definer;
