-- 商業化功能：課程組合包 + 禮物卡/序號 + 團購座位
-- 擴展訂閱系統，支援更多銷售模式

-- 課程組合包表
create table if not exists public.bundles (
  id bigserial primary key,
  slug text unique not null,
  title text not null,
  description text,
  short_description text,
  
  -- 價格設定
  price_cents int not null check (price_cents >= 0),
  original_price_cents int, -- 原價（用於顯示折扣）
  currency text default 'TWD' check (currency in ('TWD', 'USD')),
  
  -- 狀態和可見性
  active boolean default true,
  featured boolean default false, -- 是否為精選組合包
  
  -- 銷售限制
  max_purchases int, -- 最大購買次數限制
  valid_from timestamptz,
  valid_until timestamptz,
  
  -- 元數據
  thumbnail_url text,
  tags text[], -- 標籤陣列
  metadata jsonb default '{}',
  
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- 組合包課程關聯表
create table if not exists public.bundle_items (
  bundle_id bigint references public.bundles(id) on delete cascade,
  course_id bigint references public.courses(id) on delete cascade,
  sort_order int default 0,
  created_at timestamptz default now(),
  primary key (bundle_id, course_id)
);

-- 禮物卡/兌換序號表
create table if not exists public.redeem_codes (
  code text primary key check (length(code) >= 6),
  
  -- 兌換類型和目標
  type text not null check (type in ('bundle', 'plan', 'course', 'credit')),
  target_id text not null, -- bundle_id, plan_id, course_id, 或金額
  
  -- 使用限制
  expires_at timestamptz,
  max_uses int default 1 check (max_uses > 0),
  used_count int default 0 check (used_count >= 0),
  
  -- 創建者和用途
  created_by uuid references auth.users(id) on delete set null,
  purpose text, -- 'gift', 'promotion', 'refund', 'marketing'
  
  -- 元數據
  meta jsonb default '{}',
  notes text, -- 內部備註
  
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  
  constraint valid_usage check (used_count <= max_uses)
);

-- 兌換記錄表
create table if not exists public.code_redemptions (
  id bigserial primary key,
  code text references public.redeem_codes(code) on delete cascade,
  user_id uuid references auth.users(id) on delete cascade,
  
  -- 兌換結果
  success boolean not null,
  error_message text,
  granted_access jsonb, -- 記錄授予的權限
  
  -- 防濫用資訊
  ip_address inet,
  user_agent text,
  
  created_at timestamptz default now(),
  
  unique(code, user_id) -- 防止同一用戶重複兌換同一序號
);

-- 團購座位包表
create table if not exists public.seat_packs (
  id bigserial primary key,
  
  -- 購買者資訊
  purchaser_id uuid references auth.users(id) on delete set null,
  purchaser_email text not null,
  purchaser_name text not null,
  
  -- 座位設定
  seats int not null check (seats > 0),
  remaining int not null check (remaining >= 0),
  plan_id text references public.plans(id) on delete restrict,
  
  -- 有效期
  valid_from timestamptz default now(),
  valid_until timestamptz not null,
  
  -- 狀態
  status text default 'active' check (status in ('active', 'expired', 'cancelled')),
  
  -- 價格記錄
  price_per_seat_cents int not null,
  total_price_cents int not null,
  currency text default 'TWD',
  
  -- 元數據
  title text, -- 自定義標題（如「XX 學校吉他班」）
  description text,
  metadata jsonb default '{}',
  
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  
  constraint valid_remaining check (remaining <= seats)
);

-- 座位分配表
create table if not exists public.seat_assignments (
  id bigserial primary key,
  pack_id bigint references public.seat_packs(id) on delete cascade,
  user_id uuid references auth.users(id) on delete cascade,
  
  -- 分配資訊
  assigned_by uuid references auth.users(id) on delete set null, -- 誰分配的
  assigned_email text not null, -- 被分配者的 email
  assigned_name text,
  
  -- 狀態
  status text default 'pending' check (status in ('pending', 'accepted', 'expired', 'revoked')),
  
  -- 時間戳
  assigned_at timestamptz default now(),
  accepted_at timestamptz,
  expires_at timestamptz,
  
  -- 通知
  invitation_sent boolean default false,
  reminder_sent boolean default false,
  
  unique(pack_id, user_id), -- 防止重複分配
  unique(pack_id, assigned_email) -- 防止同一 email 重複分配
);

-- 組合包購買記錄表
create table if not exists public.bundle_purchases (
  id bigserial primary key,
  user_id uuid references auth.users(id) on delete cascade,
  bundle_id bigint references public.bundles(id) on delete restrict,
  
  -- 購買資訊
  price_paid_cents int not null,
  currency text not null,
  payment_method text, -- 'stripe', 'ecpay', 'newebpay', 'redeem_code'
  payment_intent_id text, -- 外部支付 ID
  
  -- 狀態
  status text default 'pending' check (status in ('pending', 'completed', 'failed', 'refunded')),
  
  -- 時間戳
  purchased_at timestamptz default now(),
  completed_at timestamptz,
  
  -- 元數據
  metadata jsonb default '{}',
  
  unique(user_id, bundle_id) -- 防止重複購買同一組合包
);

-- 索引
create index if not exists idx_bundles_active on public.bundles(active) where active = true;
create index if not exists idx_bundles_featured on public.bundles(featured) where featured = true;
create index if not exists idx_bundles_valid on public.bundles(valid_from, valid_until);
create index if not exists idx_bundle_items_bundle on public.bundle_items(bundle_id);
create index if not exists idx_bundle_items_course on public.bundle_items(course_id);

create index if not exists idx_redeem_codes_type on public.redeem_codes(type);
create index if not exists idx_redeem_codes_expires on public.redeem_codes(expires_at);
create index if not exists idx_redeem_codes_created_by on public.redeem_codes(created_by);
create index if not exists idx_code_redemptions_user on public.code_redemptions(user_id);
create index if not exists idx_code_redemptions_code on public.code_redemptions(code);

create index if not exists idx_seat_packs_purchaser on public.seat_packs(purchaser_id);
create index if not exists idx_seat_packs_status on public.seat_packs(status);
create index if not exists idx_seat_packs_valid on public.seat_packs(valid_from, valid_until);
create index if not exists idx_seat_assignments_pack on public.seat_assignments(pack_id);
create index if not exists idx_seat_assignments_user on public.seat_assignments(user_id);
create index if not exists idx_seat_assignments_email on public.seat_assignments(assigned_email);

create index if not exists idx_bundle_purchases_user on public.bundle_purchases(user_id);
create index if not exists idx_bundle_purchases_bundle on public.bundle_purchases(bundle_id);
create index if not exists idx_bundle_purchases_status on public.bundle_purchases(status);

-- RLS 政策
alter table public.bundles enable row level security;
alter table public.bundle_items enable row level security;
alter table public.redeem_codes enable row level security;
alter table public.code_redemptions enable row level security;
alter table public.seat_packs enable row level security;
alter table public.seat_assignments enable row level security;
alter table public.bundle_purchases enable row level security;

-- 組合包：公開可讀，管理員可寫
create policy "bundles public read" on public.bundles
for select using (active = true);

create policy "bundles admin manage" on public.bundles
for all using (
  exists(select 1 from public.profiles where id = auth.uid() and role = 'admin')
);

-- 組合包項目：跟隨組合包權限
create policy "bundle items public read" on public.bundle_items
for select using (
  exists(select 1 from public.bundles where id = bundle_id and active = true)
);

create policy "bundle items admin manage" on public.bundle_items
for all using (
  exists(select 1 from public.profiles where id = auth.uid() and role = 'admin')
);

-- 兌換碼：創建者和管理員可管理
create policy "redeem codes own manage" on public.redeem_codes
for all using (
  auth.uid() = created_by or 
  exists(select 1 from public.profiles where id = auth.uid() and role = 'admin')
);

-- 兌換記錄：用戶只能看自己的
create policy "code redemptions own" on public.code_redemptions
for all using (auth.uid() = user_id);

-- 座位包：購買者和管理員可管理
create policy "seat packs own manage" on public.seat_packs
for all using (
  auth.uid() = purchaser_id or 
  exists(select 1 from public.profiles where id = auth.uid() and role = 'admin')
);

-- 座位分配：相關用戶可查看
create policy "seat assignments related users" on public.seat_assignments
for select using (
  auth.uid() = user_id or 
  auth.uid() = assigned_by or
  auth.uid() in (select purchaser_id from public.seat_packs where id = pack_id) or
  exists(select 1 from public.profiles where id = auth.uid() and role = 'admin')
);

create policy "seat assignments manage" on public.seat_assignments
for insert, update, delete using (
  auth.uid() = assigned_by or
  auth.uid() in (select purchaser_id from public.seat_packs where id = pack_id) or
  exists(select 1 from public.profiles where id = auth.uid() and role = 'admin')
);

-- 組合包購買：用戶只能看自己的
create policy "bundle purchases own" on public.bundle_purchases
for all using (auth.uid() = user_id);

-- 觸發器：更新時間戳
create or replace function update_commercial_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

create trigger update_bundles_updated_at
  before update on public.bundles
  for each row execute function update_commercial_updated_at();

create trigger update_redeem_codes_updated_at
  before update on public.redeem_codes
  for each row execute function update_commercial_updated_at();

create trigger update_seat_packs_updated_at
  before update on public.seat_packs
  for each row execute function update_commercial_updated_at();

-- 觸發器：座位包剩餘數量管理
create or replace function manage_seat_pack_remaining()
returns trigger as $$
begin
  if TG_OP = 'INSERT' then
    -- 新增座位分配時減少剩餘數量
    update public.seat_packs 
    set remaining = remaining - 1 
    where id = new.pack_id and remaining > 0;
    
    if not found then
      raise exception 'No remaining seats available';
    end if;
    
    return new;
  elsif TG_OP = 'DELETE' then
    -- 刪除座位分配時增加剩餘數量
    update public.seat_packs 
    set remaining = remaining + 1 
    where id = old.pack_id;
    
    return old;
  end if;
  
  return null;
end;
$$ language plpgsql;

create trigger manage_seat_pack_remaining_trigger
  after insert or delete on public.seat_assignments
  for each row execute function manage_seat_pack_remaining();

-- 觸發器：兌換碼使用計數
create or replace function update_redeem_code_usage()
returns trigger as $$
begin
  if new.success then
    update public.redeem_codes 
    set used_count = used_count + 1 
    where code = new.code;
  end if;
  
  return new;
end;
$$ language plpgsql;

create trigger update_redeem_code_usage_trigger
  after insert on public.code_redemptions
  for each row execute function update_redeem_code_usage();

-- 函數：檢查兌換碼有效性
create or replace function validate_redeem_code(
  p_code text,
  p_user_id uuid
) returns jsonb as $$
declare
  code_record record;
  result jsonb;
begin
  -- 獲取兌換碼資訊
  select * into code_record
  from public.redeem_codes
  where code = p_code;
  
  if not found then
    return jsonb_build_object('valid', false, 'error', 'Code not found');
  end if;
  
  -- 檢查是否已過期
  if code_record.expires_at is not null and code_record.expires_at < now() then
    return jsonb_build_object('valid', false, 'error', 'Code expired');
  end if;
  
  -- 檢查使用次數
  if code_record.used_count >= code_record.max_uses then
    return jsonb_build_object('valid', false, 'error', 'Code fully used');
  end if;
  
  -- 檢查用戶是否已經兌換過
  if exists(
    select 1 from public.code_redemptions 
    where code = p_code and user_id = p_user_id and success = true
  ) then
    return jsonb_build_object('valid', false, 'error', 'Already redeemed by user');
  end if;
  
  -- 返回有效結果
  return jsonb_build_object(
    'valid', true,
    'type', code_record.type,
    'target_id', code_record.target_id,
    'remaining_uses', code_record.max_uses - code_record.used_count,
    'expires_at', code_record.expires_at
  );
end;
$$ language plpgsql security definer;

-- 函數：兌換序號
create or replace function redeem_code(
  p_code text,
  p_user_id uuid,
  p_ip_address inet default null,
  p_user_agent text default null
) returns jsonb as $$
declare
  validation_result jsonb;
  code_record record;
  redemption_id bigint;
  granted_access jsonb := '{}';
begin
  -- 驗證兌換碼
  validation_result := validate_redeem_code(p_code, p_user_id);
  
  if not (validation_result->>'valid')::boolean then
    -- 記錄失敗的兌換嘗試
    insert into public.code_redemptions (
      code, user_id, success, error_message, ip_address, user_agent
    ) values (
      p_code, p_user_id, false, validation_result->>'error', p_ip_address, p_user_agent
    );
    
    return validation_result;
  end if;
  
  -- 獲取兌換碼詳細資訊
  select * into code_record from public.redeem_codes where code = p_code;
  
  -- 根據類型執行兌換邏輯
  case code_record.type
    when 'bundle' then
      -- 授予組合包權限
      insert into public.bundle_purchases (
        user_id, bundle_id, price_paid_cents, currency, payment_method, status, completed_at
      ) values (
        p_user_id, code_record.target_id::bigint, 0, 'TWD', 'redeem_code', 'completed', now()
      ) on conflict (user_id, bundle_id) do nothing;
      
      granted_access := jsonb_build_object('bundle_id', code_record.target_id);
      
    when 'plan' then
      -- 授予訂閱方案權限（需要整合現有訂閱系統）
      -- 這裡可以調用現有的訂閱創建邏輯
      granted_access := jsonb_build_object('plan_id', code_record.target_id);
      
    when 'course' then
      -- 授予單一課程權限
      insert into public.entitlements (user_id, course_id, granted_at)
      values (p_user_id, code_record.target_id::bigint, now())
      on conflict (user_id, course_id) do nothing;
      
      granted_access := jsonb_build_object('course_id', code_record.target_id);
      
    when 'credit' then
      -- 授予學習點數（如果有點數系統）
      granted_access := jsonb_build_object('credit_amount', code_record.target_id);
  end case;
  
  -- 記錄成功的兌換
  insert into public.code_redemptions (
    code, user_id, success, granted_access, ip_address, user_agent
  ) values (
    p_code, p_user_id, true, granted_access, p_ip_address, p_user_agent
  ) returning id into redemption_id;
  
  return jsonb_build_object(
    'valid', true,
    'success', true,
    'redemption_id', redemption_id,
    'granted_access', granted_access,
    'message', 'Code redeemed successfully'
  );
  
exception when others then
  -- 記錄錯誤的兌換嘗試
  insert into public.code_redemptions (
    code, user_id, success, error_message, ip_address, user_agent
  ) values (
    p_code, p_user_id, false, SQLERRM, p_ip_address, p_user_agent
  );
  
  return jsonb_build_object(
    'valid', false,
    'success', false,
    'error', 'Redemption failed: ' || SQLERRM
  );
end;
$$ language plpgsql security definer;

-- 函數：生成兌換碼
create or replace function generate_redeem_code(
  p_type text,
  p_target_id text,
  p_max_uses int default 1,
  p_expires_at timestamptz default null,
  p_purpose text default 'manual',
  p_created_by uuid default null
) returns text as $$
declare
  new_code text;
  attempts int := 0;
begin
  loop
    -- 生成 8 位隨機碼（大寫字母和數字，排除易混淆字符）
    new_code := upper(
      translate(
        encode(gen_random_bytes(6), 'base64'),
        'IL0O+/=',
        'ABCDEFGH'
      )
    );
    
    -- 嘗試插入
    begin
      insert into public.redeem_codes (
        code, type, target_id, max_uses, expires_at, purpose, created_by
      ) values (
        new_code, p_type, p_target_id, p_max_uses, p_expires_at, p_purpose, p_created_by
      );
      
      return new_code;
    exception when unique_violation then
      attempts := attempts + 1;
      if attempts >= 10 then
        raise exception 'Failed to generate unique code after 10 attempts';
      end if;
    end;
  end loop;
end;
$$ language plpgsql security definer;

-- 視圖：組合包詳細資訊
create or replace view public.bundle_details as
select
  b.id,
  b.slug,
  b.title,
  b.description,
  b.short_description,
  b.price_cents,
  b.original_price_cents,
  b.currency,
  b.active,
  b.featured,
  b.max_purchases,
  b.valid_from,
  b.valid_until,
  b.thumbnail_url,
  b.tags,
  b.created_at,
  b.updated_at,

  -- 課程資訊
  json_agg(
    json_build_object(
      'course_id', c.id,
      'title', c.title,
      'difficulty_level', c.difficulty_level,
      'category', c.category,
      'thumbnail_url', c.thumbnail_url,
      'instructor_name', p.full_name,
      'sort_order', bi.sort_order
    ) order by bi.sort_order, c.title
  ) filter (where c.id is not null) as courses,

  -- 統計資訊
  count(distinct c.id) as course_count,
  count(distinct bp.user_id) as purchase_count,
  coalesce(sum(c.price_cents), 0) as total_course_value

from public.bundles b
left join public.bundle_items bi on bi.bundle_id = b.id
left join public.courses c on c.id = bi.course_id and c.published = true
left join public.profiles p on p.id = c.instructor_id
left join public.bundle_purchases bp on bp.bundle_id = b.id and bp.status = 'completed'
group by b.id;
