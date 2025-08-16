-- 老師工具 Migration
-- 建立日期: 2025-08-16
-- 功能: 時間戳評論、Rubric評分、請重交系統

-- 1. 作品時間戳評論（可多條）
create table if not exists public.submission_time_comments (
  id bigserial primary key,
  submission_id bigint not null references public.submissions(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  t_sec int not null check (t_sec >= 0),
  content text not null,
  is_private boolean default false, -- 是否為私人評論（僅老師和學員可見）
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create index if not exists idx_stc_submission on public.submission_time_comments(submission_id, t_sec);
create index if not exists idx_stc_author on public.submission_time_comments(author_id, created_at desc);

-- 2. 評分模板（Rubric）
create table if not exists public.rubric_templates (
  id bigserial primary key,
  title text not null,
  description text,
  items jsonb not null, -- [{"key":"timing","label":"節奏","max":5,"description":"節奏準確度"}, ...]
  total_points int not null default 100,
  is_default boolean default false,
  created_by uuid references auth.users(id),
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create index if not exists idx_rubric_created_by on public.rubric_templates(created_by);

-- 3. 單筆作品的評分
create table if not exists public.submission_scores (
  submission_id bigint primary key references public.submissions(id) on delete cascade,
  rubric_id bigint references public.rubric_templates(id),
  scores jsonb not null,  -- {"timing":4,"tone":3,"technique":5,...}
  total_score numeric not null,
  max_score numeric not null default 100,
  percentage numeric generated always as (
    case when max_score > 0 then (total_score / max_score * 100) else 0 end
  ) stored,
  feedback text,
  strengths text[], -- 優點列表
  improvements text[], -- 改進建議列表
  graded_by uuid references auth.users(id),
  graded_at timestamptz default now(),
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create index if not exists idx_scores_graded_by on public.submission_scores(graded_by, graded_at desc);
create index if not exists idx_scores_percentage on public.submission_scores(percentage desc);

-- 4. 請重交（帶建議 AB 片段）
create table if not exists public.submission_revisions (
  id bigserial primary key,
  submission_id bigint references public.submissions(id) on delete cascade,
  requested_by uuid references auth.users(id),
  reason text not null,
  detailed_feedback text,
  focus_areas text[], -- 重點改進領域
  a_sec int check (a_sec >= 0), -- 建議重練起始秒數
  b_sec int check (b_sec >= 0), -- 建議重練結束秒數
  due_date date,
  priority text default 'medium' check (priority in ('low', 'medium', 'high')),
  status text default 'requested' check (status in ('requested', 'in_progress', 'resubmitted', 'completed', 'cancelled')),
  resubmission_id bigint references public.submissions(id), -- 重新提交的作品ID
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  completed_at timestamptz
);

create index if not exists idx_revisions_submission on public.submission_revisions(submission_id, status);
create index if not exists idx_revisions_requested_by on public.submission_revisions(requested_by, created_at desc);
create index if not exists idx_revisions_due_date on public.submission_revisions(due_date) where status in ('requested', 'in_progress');

-- 5. 通知系統
create table if not exists public.notifications (
  id bigserial primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null check (type in ('grade_received', 'revision_requested', 'revision_completed', 'comment_added', 'achievement_earned')),
  title text not null,
  message text not null,
  data jsonb default '{}'::jsonb,
  read boolean default false,
  created_at timestamptz default now()
);

create index if not exists idx_notifications_user on public.notifications(user_id, read, created_at desc);
create index if not exists idx_notifications_type on public.notifications(type, created_at desc);

-- 6. RLS 政策

-- 時間戳評論政策
alter table public.submission_time_comments enable row level security;

create policy "submission participants view comments" on public.submission_time_comments
for select using (
  exists(
    select 1 from public.submissions s 
    where s.id = submission_id 
    and (
      s.author_id = auth.uid() or 
      public.is_admin(auth.uid()) or
      exists(select 1 from public.profiles p where p.id = auth.uid() and p.role in ('teacher', 'admin'))
    )
  )
);

create policy "teachers and admins write comments" on public.submission_time_comments
for insert with check (
  public.is_admin(auth.uid()) or 
  exists(select 1 from public.profiles p where p.id = auth.uid() and p.role in ('teacher', 'admin'))
);

create policy "authors can edit own comments" on public.submission_time_comments
for update using (auth.uid() = author_id);

-- Rubric 模板政策
alter table public.rubric_templates enable row level security;

create policy "teachers manage rubrics" on public.rubric_templates
for all using (
  public.is_admin(auth.uid()) or 
  exists(select 1 from public.profiles p where p.id = auth.uid() and p.role in ('teacher', 'admin'))
)
with check (
  public.is_admin(auth.uid()) or 
  exists(select 1 from public.profiles p where p.id = auth.uid() and p.role in ('teacher', 'admin'))
);

create policy "read public rubrics" on public.rubric_templates
for select using (is_default = true or created_by = auth.uid());

-- 評分政策
alter table public.submission_scores enable row level security;

create policy "submission participants view scores" on public.submission_scores
for select using (
  exists(
    select 1 from public.submissions s 
    where s.id = submission_id 
    and (
      s.author_id = auth.uid() or 
      public.is_admin(auth.uid()) or
      exists(select 1 from public.profiles p where p.id = auth.uid() and p.role in ('teacher', 'admin'))
    )
  )
);

create policy "teachers manage scores" on public.submission_scores
for all using (
  public.is_admin(auth.uid()) or 
  exists(select 1 from public.profiles p where p.id = auth.uid() and p.role in ('teacher', 'admin'))
)
with check (
  public.is_admin(auth.uid()) or 
  exists(select 1 from public.profiles p where p.id = auth.uid() and p.role in ('teacher', 'admin'))
);

-- 重交請求政策
alter table public.submission_revisions enable row level security;

create policy "submission participants view revisions" on public.submission_revisions
for select using (
  exists(
    select 1 from public.submissions s 
    where s.id = submission_id 
    and (
      s.author_id = auth.uid() or 
      public.is_admin(auth.uid()) or
      exists(select 1 from public.profiles p where p.id = auth.uid() and p.role in ('teacher', 'admin'))
    )
  )
);

create policy "teachers manage revisions" on public.submission_revisions
for all using (
  public.is_admin(auth.uid()) or 
  exists(select 1 from public.profiles p where p.id = auth.uid() and p.role in ('teacher', 'admin'))
)
with check (
  public.is_admin(auth.uid()) or 
  exists(select 1 from public.profiles p where p.id = auth.uid() and p.role in ('teacher', 'admin'))
);

-- 通知政策
alter table public.notifications enable row level security;

create policy "own notifications" on public.notifications
for all using (auth.uid() = user_id)
with check (auth.uid() = user_id);

-- 7. 觸發器和函數

-- 更新 updated_at 觸發器
create or replace function public.update_updated_at_column()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end $$;

create trigger update_submission_time_comments_updated_at
  before update on public.submission_time_comments
  for each row execute function public.update_updated_at_column();

create trigger update_rubric_templates_updated_at
  before update on public.rubric_templates
  for each row execute function public.update_updated_at_column();

create trigger update_submission_scores_updated_at
  before update on public.submission_scores
  for each row execute function public.update_updated_at_column();

create trigger update_submission_revisions_updated_at
  before update on public.submission_revisions
  for each row execute function public.update_updated_at_column();

-- 評分後自動通知學員
create or replace function public.notify_student_on_grade()
returns trigger
language plpgsql
security definer
as $$
declare
  student_id uuid;
  submission_title text;
  grader_name text;
begin
  -- 獲取學員ID和作品標題
  select s.author_id, s.title into student_id, submission_title
  from public.submissions s
  where s.id = new.submission_id;
  
  -- 獲取評分老師姓名
  select coalesce(p.full_name, p.username, u.email) into grader_name
  from auth.users u
  left join public.profiles p on u.id = p.id
  where u.id = new.graded_by;
  
  -- 發送通知
  insert into public.notifications (user_id, type, title, message, data)
  values (
    student_id,
    'grade_received',
    '作品評分完成',
    format('你的作品「%s」已收到 %s 老師的評分：%s分', 
           submission_title, 
           grader_name, 
           round(new.percentage, 1)),
    jsonb_build_object(
      'submission_id', new.submission_id,
      'score', new.total_score,
      'percentage', new.percentage,
      'grader_id', new.graded_by
    )
  );
  
  return new;
end $$;

create trigger notify_student_on_grade_trigger
  after insert or update on public.submission_scores
  for each row execute function public.notify_student_on_grade();

-- 重交請求通知
create or replace function public.notify_student_on_revision_request()
returns trigger
language plpgsql
security definer
as $$
declare
  student_id uuid;
  submission_title text;
  teacher_name text;
begin
  -- 獲取學員ID和作品標題
  select s.author_id, s.title into student_id, submission_title
  from public.submissions s
  where s.id = new.submission_id;
  
  -- 獲取老師姓名
  select coalesce(p.full_name, p.username, u.email) into teacher_name
  from auth.users u
  left join public.profiles p on u.id = p.id
  where u.id = new.requested_by;
  
  -- 發送通知
  insert into public.notifications (user_id, type, title, message, data)
  values (
    student_id,
    'revision_requested',
    '老師請你重新練習',
    format('%s 老師建議你重新練習作品「%s」', teacher_name, submission_title),
    jsonb_build_object(
      'revision_id', new.id,
      'submission_id', new.submission_id,
      'teacher_id', new.requested_by,
      'due_date', new.due_date,
      'priority', new.priority
    )
  );
  
  return new;
end $$;

create trigger notify_student_on_revision_request_trigger
  after insert on public.submission_revisions
  for each row execute function public.notify_student_on_revision_request();

-- 8. 預設 Rubric 模板
insert into public.rubric_templates (title, description, items, total_points, is_default) values
(
  '基礎吉他演奏評分',
  '適用於初級到中級吉他演奏評分',
  '[
    {"key": "timing", "label": "節奏準確度", "max": 20, "description": "節拍是否穩定，時間點是否準確"},
    {"key": "technique", "label": "演奏技巧", "max": 25, "description": "手指技巧、撥弦方式、按弦力度"},
    {"key": "tone", "label": "音色品質", "max": 20, "description": "音色是否清晰、飽滿、無雜音"},
    {"key": "expression", "label": "音樂表現", "max": 20, "description": "情感表達、動態變化、音樂性"},
    {"key": "accuracy", "label": "音準正確", "max": 15, "description": "音高是否準確，和弦是否乾淨"}
  ]'::jsonb,
  100,
  true
),
(
  '進階演奏技巧評分',
  '適用於進階學員的複雜技巧評分',
  '[
    {"key": "technical_difficulty", "label": "技術難度", "max": 30, "description": "技巧複雜度和執行難度"},
    {"key": "musical_interpretation", "label": "音樂詮釋", "max": 25, "description": "對樂曲的理解和個人詮釋"},
    {"key": "stage_presence", "label": "台風表現", "max": 20, "description": "演出時的自信和表現力"},
    {"key": "creativity", "label": "創意發揮", "max": 15, "description": "即興演奏或創意改編"},
    {"key": "overall_performance", "label": "整體表現", "max": 10, "description": "綜合評價"}
  ]'::jsonb,
  100,
  true
)
on conflict do nothing;
