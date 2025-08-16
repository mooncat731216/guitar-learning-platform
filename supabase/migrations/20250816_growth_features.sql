-- Growth 功能 Migration
-- 建立日期: 2025-08-16
-- 功能: 短鏈、推薦、A/B測試、Email行銷

-- 1. 短鏈系統
create table if not exists public.short_links (
  id bigserial primary key,
  slug text unique not null,
  url text not null,
  title text,
  description text,
  click_count int default 0,
  created_by uuid references auth.users(id),
  created_at timestamptz default now(),
  expires_at timestamptz,
  is_active boolean default true
);

create index if not exists idx_short_links_slug on public.short_links(slug);
create index if not exists idx_short_links_created_by on public.short_links(created_by);

-- 短鏈點擊記錄
create table if not exists public.short_link_clicks (
  id bigserial primary key,
  short_link_id bigint not null references public.short_links(id) on delete cascade,
  user_id uuid references auth.users(id),
  ip_address inet,
  user_agent text,
  referer text,
  utm_source text,
  utm_medium text,
  utm_campaign text,
  utm_content text,
  utm_term text,
  created_at timestamptz default now()
);

create index if not exists idx_short_link_clicks_link on public.short_link_clicks(short_link_id, created_at desc);
create index if not exists idx_short_link_clicks_user on public.short_link_clicks(user_id, created_at desc);

-- 2. 推薦系統
create table if not exists public.referral_codes (
  user_id uuid primary key references auth.users(id) on delete cascade,
  code text unique not null,
  created_at timestamptz default now(),
  is_active boolean default true
);

create table if not exists public.referral_visits (
  id bigserial primary key,
  ref_code text not null,
  user_id uuid references auth.users(id),
  ip_hash text not null,
  user_agent text,
  referer text,
  created_at timestamptz default now()
);

create index if not exists idx_referral_visits_code on public.referral_visits(ref_code, created_at desc);
create index if not exists idx_referral_visits_ip on public.referral_visits(ip_hash, created_at desc);

create table if not exists public.user_referrals (
  referrer_id uuid not null references auth.users(id) on delete cascade,
  referee_id uuid not null references auth.users(id) on delete cascade,
  rewarded boolean default false,
  reward_amount numeric default 0,
  created_at timestamptz default now(),
  primary key (referrer_id, referee_id)
);

-- 3. A/B 測試系統
create table if not exists public.experiments (
  id text primary key,
  name text not null,
  description text,
  variants jsonb not null, -- {"control": {...}, "variant_a": {...}}
  traffic_allocation numeric default 1.0 check (traffic_allocation >= 0 and traffic_allocation <= 1),
  is_active boolean default true,
  start_date timestamptz default now(),
  end_date timestamptz,
  created_at timestamptz default now()
);

create table if not exists public.experiment_exposures (
  id bigserial primary key,
  user_id uuid references auth.users(id),
  session_id text,
  experiment_id text not null references public.experiments(id),
  variant text not null,
  created_at timestamptz default now()
);

create index if not exists idx_exposures_user_exp on public.experiment_exposures(user_id, experiment_id);
create index if not exists idx_exposures_session_exp on public.experiment_exposures(session_id, experiment_id);

-- A/B 測試事件追蹤
create table if not exists public.experiment_events (
  id bigserial primary key,
  user_id uuid references auth.users(id),
  session_id text,
  experiment_id text not null references public.experiments(id),
  variant text not null,
  event_name text not null,
  event_data jsonb default '{}'::jsonb,
  created_at timestamptz default now()
);

create index if not exists idx_exp_events_exp_variant on public.experiment_events(experiment_id, variant, event_name);

-- 4. Email 行銷追蹤
create table if not exists public.email_campaigns (
  id bigserial primary key,
  name text not null,
  type text not null check (type in ('onboarding', 'winback', 'newsletter', 'promotion')),
  subject text not null,
  template_id text,
  sent_count int default 0,
  opened_count int default 0,
  clicked_count int default 0,
  created_at timestamptz default now()
);

create table if not exists public.email_sends (
  id bigserial primary key,
  campaign_id bigint references public.email_campaigns(id),
  user_id uuid not null references auth.users(id),
  email text not null,
  status text default 'sent' check (status in ('sent', 'delivered', 'opened', 'clicked', 'bounced', 'complained')),
  sent_at timestamptz default now(),
  opened_at timestamptz,
  clicked_at timestamptz,
  tracking_id text unique
);

create index if not exists idx_email_sends_campaign on public.email_sends(campaign_id, status);
create index if not exists idx_email_sends_user on public.email_sends(user_id, sent_at desc);
create index if not exists idx_email_sends_tracking on public.email_sends(tracking_id);

-- 5. 用戶行為追蹤增強
alter table public.events add column if not exists session_id text;
alter table public.events add column if not exists utm_source text;
alter table public.events add column if not exists utm_medium text;
alter table public.events add column if not exists utm_campaign text;

-- 6. RLS 政策
alter table public.short_links enable row level security;
create policy if not exists "admin manage short links" on public.short_links
  for all using (public.is_admin(auth.uid()))
  with check (public.is_admin(auth.uid()));

create policy if not exists "read active short links" on public.short_links
  for select using (is_active = true);

alter table public.short_link_clicks enable row level security;
create policy if not exists "admin read clicks" on public.short_link_clicks
  for select using (public.is_admin(auth.uid()));

alter table public.referral_codes enable row level security;
create policy if not exists "own referral code" on public.referral_codes
  for all using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

alter table public.user_referrals enable row level security;
create policy if not exists "own referrals" on public.user_referrals
  for select using (auth.uid() = referrer_id or auth.uid() = referee_id);

alter table public.experiments enable row level security;
create policy if not exists "read active experiments" on public.experiments
  for select using (is_active = true);

alter table public.experiment_exposures enable row level security;
create policy if not exists "own exposures" on public.experiment_exposures
  for select using (auth.uid() = user_id);

-- 7. 工具函數

-- 生成短鏈 slug
create or replace function public.generate_short_slug()
returns text
language plpgsql
as $$
declare
  chars text := 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  result text := '';
  i int;
begin
  for i in 1..6 loop
    result := result || substr(chars, floor(random() * length(chars) + 1)::int, 1);
  end loop;
  return result;
end $$;

-- 生成推薦碼
create or replace function public.generate_referral_code(p_user_id uuid)
returns text
language plpgsql
security definer
as $$
declare
  username text;
  code text;
  counter int := 0;
begin
  -- 獲取用戶名
  select coalesce(p.username, split_part(u.email, '@', 1))
  into username
  from auth.users u
  left join public.profiles p on u.id = p.id
  where u.id = p_user_id;
  
  -- 生成基礎碼
  code := upper(left(username, 6)) || floor(random() * 1000)::text;
  
  -- 確保唯一性
  while exists(select 1 from public.referral_codes where code = code) loop
    counter := counter + 1;
    code := upper(left(username, 6)) || floor(random() * 1000)::text || counter::text;
    if counter > 10 then
      code := generate_short_slug();
      exit;
    end if;
  end loop;
  
  return code;
end $$;

-- A/B 測試分配
create or replace function public.assign_experiment_variant(
  p_user_id uuid,
  p_session_id text,
  p_experiment_id text
)
returns text
language plpgsql
as $$
declare
  experiment_record record;
  existing_variant text;
  hash_input text;
  hash_value numeric;
  variant_keys text[];
  selected_variant text;
begin
  -- 檢查實驗是否存在且活躍
  select * into experiment_record
  from public.experiments
  where id = p_experiment_id and is_active = true
    and (start_date is null or start_date <= now())
    and (end_date is null or end_date >= now());
  
  if experiment_record.id is null then
    return 'control';
  end if;
  
  -- 檢查是否已有分配
  select variant into existing_variant
  from public.experiment_exposures
  where (user_id = p_user_id or session_id = p_session_id)
    and experiment_id = p_experiment_id
  order by created_at desc
  limit 1;
  
  if existing_variant is not null then
    return existing_variant;
  end if;
  
  -- 新分配
  hash_input := coalesce(p_user_id::text, p_session_id) || p_experiment_id;
  hash_value := (hashtext(hash_input) % 100) / 100.0;
  
  variant_keys := array(select jsonb_object_keys(experiment_record.variants));
  selected_variant := variant_keys[1 + floor(hash_value * array_length(variant_keys, 1))];
  
  -- 記錄分配
  insert into public.experiment_exposures (user_id, session_id, experiment_id, variant)
  values (p_user_id, p_session_id, p_experiment_id, selected_variant);
  
  return selected_variant;
end $$;

-- 8. 初始化數據

-- 插入測試實驗
insert into public.experiments (id, name, description, variants) values
('pricing_page_test', '訂閱頁面測試', '測試不同的訂閱頁面設計', jsonb_build_object(
  'control', jsonb_build_object('name', '原版', 'description', '原始設計'),
  'variant_a', jsonb_build_object('name', '強調價差', 'description', '突出年費優惠'),
  'variant_b', jsonb_build_object('name', '功能列表', 'description', '詳細功能對比')
))
on conflict (id) do nothing;

-- 9. 清理函數
create or replace function public.cleanup_old_tracking_data()
returns void
language plpgsql
security definer
as $$
begin
  -- 清理 90 天前的點擊記錄
  delete from public.short_link_clicks
  where created_at < now() - interval '90 days';
  
  -- 清理 30 天前的推薦訪問記錄
  delete from public.referral_visits
  where created_at < now() - interval '30 days';
  
  -- 清理 180 天前的實驗數據
  delete from public.experiment_exposures
  where created_at < now() - interval '180 days';
  
  delete from public.experiment_events
  where created_at < now() - interval '180 days';
end $$;
