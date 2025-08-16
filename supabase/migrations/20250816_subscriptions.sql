-- 訂閱系統 Migration
-- 建立日期: 2025-08-16

-- 1. 訂閱方案表
create table if not exists public.plans (
  id text primary key, -- 'monthly' | 'yearly'
  name text not null,
  price_monthly decimal(10,2),
  price_yearly decimal(10,2),
  description text,
  features text[],
  created_at timestamptz default now()
);

-- 插入預設方案
insert into public.plans (id, name, price_monthly, price_yearly, description, features)
values 
  ('monthly', '月訂閱', 299.00, null, '每月訂閱，隨時可取消', array['流行課程', '基礎教學']),
  ('yearly', '年訂閱', null, 2990.00, '年度訂閱，享受更多優惠', array['流行課程', '基礎教學', '進階系列', '獨家內容'])
on conflict (id) do nothing;

-- 2. 用戶訂閱狀態表
create table if not exists public.user_subscriptions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  plan_id text references public.plans(id),
  status text not null default 'inactive', -- active|past_due|canceled|inactive
  stripe_customer_id text,
  stripe_subscription_id text,
  current_period_start timestamptz,
  current_period_end timestamptz,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- 建立索引
create index if not exists idx_user_subscriptions_status on public.user_subscriptions(status);
create index if not exists idx_user_subscriptions_plan on public.user_subscriptions(plan_id);
create index if not exists idx_user_subscriptions_stripe_customer on public.user_subscriptions(stripe_customer_id);

-- 3. 用戶帳單資訊表（避免重複建立 Stripe Customer）
create table if not exists public.user_billing (
  user_id uuid primary key references auth.users(id) on delete cascade,
  stripe_customer_id text unique not null,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create index if not exists idx_user_billing_stripe_customer on public.user_billing(stripe_customer_id);

-- 4. 權限表：每個方案能解鎖的標籤（對應 course_tags.tag）
create table if not exists public.entitlements (
  plan_id text references public.plans(id) on delete cascade,
  tag text not null,
  primary key (plan_id, tag)
);

-- 插入初始權限設定
insert into public.entitlements(plan_id, tag) values
  ('monthly', '流行'),
  ('yearly', '流行'),
  ('yearly', '基礎'),
  ('yearly', '系列:木18'),
  ('yearly', '系列:烏18'),
  ('yearly', '系列:電12')
on conflict do nothing;

-- 5. 課程標籤表（如果還沒有的話）
create table if not exists public.course_tags (
  course_id uuid references public.courses(id) on delete cascade,
  tag text not null,
  primary key (course_id, tag)
);

create index if not exists idx_course_tags_course on public.course_tags(course_id);
create index if not exists idx_course_tags_tag on public.course_tags(tag);

-- 插入一些測試標籤
insert into public.course_tags(course_id, tag)
select 
  c.id,
  case 
    when c.title like '%流行%' then '流行'
    when c.title like '%基礎%' or c.difficulty_level = 'beginner' then '基礎'
    when c.title like '%古典%' then '系列:木18'
    when c.title like '%指彈%' then '系列:烏18'
    when c.title like '%搖滾%' or c.title like '%電%' then '系列:電12'
    else '基礎'
  end as tag
from public.courses c
where exists (select 1 from public.courses)
on conflict do nothing;

-- 6. 建立更新時間觸發器
create or replace function update_updated_at_column()
returns trigger as $$
begin
    new.updated_at = now();
    return new;
end;
$$ language 'plpgsql';

-- 為需要的表添加更新時間觸發器
drop trigger if exists update_user_subscriptions_updated_at on public.user_subscriptions;
create trigger update_user_subscriptions_updated_at 
  before update on public.user_subscriptions 
  for each row execute function update_updated_at_column();

drop trigger if exists update_user_billing_updated_at on public.user_billing;
create trigger update_user_billing_updated_at 
  before update on public.user_billing 
  for each row execute function update_updated_at_column();

-- 7. RLS 政策設定
alter table public.plans enable row level security;
create policy "read plans" on public.plans
  for select using (true);

alter table public.user_subscriptions enable row level security;
create policy "read own subscription" on public.user_subscriptions
  for select using (auth.uid() = user_id);
create policy "insert own subscription" on public.user_subscriptions
  for insert with check (auth.uid() = user_id);
create policy "update own subscription" on public.user_subscriptions
  for update using (auth.uid() = user_id);

alter table public.user_billing enable row level security;
create policy "read own billing" on public.user_billing
  for select using (auth.uid() = user_id);
create policy "insert own billing" on public.user_billing
  for insert with check (auth.uid() = user_id);
create policy "update own billing" on public.user_billing
  for update using (auth.uid() = user_id);

alter table public.entitlements enable row level security;
create policy "read entitlements" on public.entitlements
  for select using (true);

alter table public.course_tags enable row level security;
create policy "read course tags" on public.course_tags
  for select using (true);

-- 8. 建立 RPC 函數：取得用戶權限
create or replace function get_user_entitlements(user_uuid uuid default auth.uid())
returns table(tag text) as $$
begin
  return query
  select e.tag
  from public.user_subscriptions us
  join public.entitlements e on e.plan_id = us.plan_id
  where us.user_id = user_uuid 
    and us.status = 'active'
    and (us.current_period_end is null or us.current_period_end > now());
end;
$$ language plpgsql security definer;

-- 9. 建立 RPC 函數：檢查課程權限
create or replace function can_access_course(course_uuid uuid, user_uuid uuid default auth.uid())
returns boolean as $$
declare
  has_access boolean := false;
begin
  -- 檢查是否有任何標籤匹配
  select exists(
    select 1 
    from public.course_tags ct
    join get_user_entitlements(user_uuid) ue on ue.tag = ct.tag
    where ct.course_id = course_uuid
  ) into has_access;
  
  return has_access;
end;
$$ language plpgsql security definer;
