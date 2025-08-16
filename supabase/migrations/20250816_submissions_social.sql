-- 投稿社交功能 Migration
-- 建立日期: 2025-08-16

-- 1. 建立 profiles 表（如果不存在）用於管理員權限
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique,
  full_name text,
  avatar_url text,
  role text default 'user' check (role in ('user', 'admin', 'moderator')),
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- 2. 建立 submissions 表（學員作品投稿）
create table if not exists public.submissions (
  id uuid primary key default uuid_generate_v4(),
  author_id uuid references auth.users(id) on delete cascade not null,
  course_id uuid references public.courses(id) on delete cascade not null,
  lesson_id uuid references public.chapters(id) on delete cascade,
  youtube_url text not null,
  youtube_video_id text not null,
  title text not null,
  description text,
  thumbnail_url text,
  status text default 'pending' check (status in ('pending', 'approved', 'rejected')),
  moderation_notes text,
  hidden_reason text,
  like_count integer default 0,
  comment_count integer default 0,
  view_count integer default 0,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  moderated_at timestamptz,
  moderated_by uuid references auth.users(id)
);

-- 3. 建立 comments 表（評論）
create table if not exists public.comments (
  id uuid primary key default uuid_generate_v4(),
  author_id uuid references auth.users(id) on delete cascade not null,
  target_type text not null check (target_type in ('submission', 'course', 'lesson')),
  target_id uuid not null,
  content text not null,
  parent_id uuid references public.comments(id) on delete cascade,
  is_hidden boolean default false,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- 4. 建立 likes 表（點讚）
create table if not exists public.likes (
  id uuid primary key default uuid_generate_v4(),
  user_id uuid references auth.users(id) on delete cascade not null,
  target_type text not null check (target_type in ('submission', 'course', 'lesson', 'comment')),
  target_id uuid not null,
  created_at timestamptz default now()
);

-- 5. 補充 submissions 欄位
alter table public.submissions
  add column if not exists moderation_notes text,
  add column if not exists hidden_reason text;

-- 6. 建立索引
-- submissions 索引
create index if not exists idx_submissions_author on public.submissions(author_id, created_at desc);
create index if not exists idx_submissions_course_lesson on public.submissions(course_id, lesson_id, created_at desc);
create index if not exists idx_submissions_status_created on public.submissions(status, created_at desc);
create index if not exists idx_submissions_youtube_video on public.submissions(youtube_video_id);
create index if not exists idx_submissions_author_lesson_video on public.submissions(author_id, lesson_id, youtube_video_id);

-- comments 索引
create index if not exists idx_comments_target on public.comments(target_type, target_id, created_at desc);
create index if not exists idx_comments_author on public.comments(author_id, created_at desc);
create index if not exists idx_comments_parent on public.comments(parent_id);

-- likes 索引和唯一約束
create unique index if not exists ux_likes_unique on public.likes(target_type, target_id, user_id);
create index if not exists idx_likes_target on public.likes(target_type, target_id);
create index if not exists idx_likes_user on public.likes(user_id, created_at desc);

-- profiles 索引
create index if not exists idx_profiles_username on public.profiles(username);
create index if not exists idx_profiles_role on public.profiles(role);

-- 7. 建立熱門分數視圖（7日加權）
create or replace view public.submissions_hot as
select s.id,
       s.author_id,
       s.course_id,
       s.lesson_id,
       s.title,
       s.description,
       s.youtube_url,
       s.thumbnail_url,
       s.like_count,
       s.comment_count,
       s.view_count,
       s.created_at,
       -- 熱門分數計算：讚數*2 + 評論數*3 + 時間衰減分數
       (s.like_count * 2 + s.comment_count * 3 + 
        greatest(0, 100 - extract(epoch from (now() - s.created_at)) / 3600))::numeric as hot_score
from public.submissions s
where s.status = 'approved'
order by hot_score desc;

-- 8. 建立管理員檢查函數
create or replace function public.is_admin(uid uuid default auth.uid())
returns boolean
language sql
security definer
as $$
  select exists(
    select 1 from public.profiles p
    where p.id = uid and p.role in ('admin', 'moderator')
  );
$$;

-- 9. 建立統計觸發器函數
create or replace function public.bump_submission_counters() 
returns trigger 
language plpgsql 
security definer
as $$
begin
  if TG_TABLE_NAME = 'comments' then
    if (TG_OP = 'INSERT') then
      update public.submissions 
      set comment_count = comment_count + 1 
      where id = NEW.target_id and NEW.target_type = 'submission';
    elsif (TG_OP = 'DELETE') then
      update public.submissions 
      set comment_count = greatest(0, comment_count - 1) 
      where id = OLD.target_id and OLD.target_type = 'submission';
    end if;
  elsif TG_TABLE_NAME = 'likes' then
    if (TG_OP = 'INSERT') then
      update public.submissions 
      set like_count = like_count + 1 
      where id = NEW.target_id and NEW.target_type = 'submission';
    elsif (TG_OP = 'DELETE') then
      update public.submissions 
      set like_count = greatest(0, like_count - 1) 
      where id = OLD.target_id and OLD.target_type = 'submission';
    end if;
  end if;
  return coalesce(NEW, OLD);
end $$;

-- 10. 建立觸發器
drop trigger if exists trg_comments_bump on public.comments;
create trigger trg_comments_bump 
  after insert or delete on public.comments
  for each row execute function public.bump_submission_counters();

drop trigger if exists trg_likes_bump on public.likes;
create trigger trg_likes_bump 
  after insert or delete on public.likes
  for each row execute function public.bump_submission_counters();

-- 11. 建立更新時間觸發器
create or replace function update_updated_at_column()
returns trigger as $$
begin
    new.updated_at = now();
    return new;
end;
$$ language 'plpgsql';

drop trigger if exists update_submissions_updated_at on public.submissions;
create trigger update_submissions_updated_at 
  before update on public.submissions 
  for each row execute function update_updated_at_column();

drop trigger if exists update_comments_updated_at on public.comments;
create trigger update_comments_updated_at 
  before update on public.comments 
  for each row execute function update_updated_at_column();

drop trigger if exists update_profiles_updated_at on public.profiles;
create trigger update_profiles_updated_at 
  before update on public.profiles 
  for each row execute function update_updated_at_column();

-- 12. RLS 政策
-- profiles RLS
alter table public.profiles enable row level security;
create policy "read own profile" on public.profiles
  for select using (auth.uid() = id);
create policy "update own profile" on public.profiles
  for update using (auth.uid() = id);
create policy "insert own profile" on public.profiles
  for insert with check (auth.uid() = id);

-- submissions RLS
alter table public.submissions enable row level security;
create policy "read approved submissions" on public.submissions
  for select using (status = 'approved' or auth.uid() = author_id or public.is_admin(auth.uid()));
create policy "insert own submissions" on public.submissions
  for insert with check (auth.uid() = author_id);
create policy "update own submissions" on public.submissions
  for update using (auth.uid() = author_id or public.is_admin(auth.uid()));
create policy "admin moderate submissions" on public.submissions
  for update using (public.is_admin(auth.uid()))
  with check (public.is_admin(auth.uid()));

-- comments RLS
alter table public.comments enable row level security;
create policy "read comments" on public.comments
  for select using (not is_hidden or auth.uid() = author_id or public.is_admin(auth.uid()));
create policy "insert own comments" on public.comments
  for insert with check (auth.uid() = author_id);
create policy "update own comments" on public.comments
  for update using (auth.uid() = author_id or public.is_admin(auth.uid()));
create policy "delete own comments" on public.comments
  for delete using (auth.uid() = author_id or public.is_admin(auth.uid()));

-- likes RLS
alter table public.likes enable row level security;
create policy "read likes" on public.likes
  for select using (true);
create policy "manage own likes" on public.likes
  for all using (auth.uid() = user_id);

-- 13. 建立一些測試資料（可選）
-- 插入管理員用戶（需要手動設定）
-- insert into public.profiles (id, username, full_name, role)
-- values ('your-admin-user-id', 'admin', 'Administrator', 'admin')
-- on conflict (id) do update set role = 'admin';
