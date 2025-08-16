-- 國際化多語系支援
-- 支援動態內容翻譯和多語系管理

-- 翻譯表
create table if not exists public.translations (
  id bigserial primary key,
  
  -- 實體資訊
  entity text not null,   -- 'course', 'lesson', 'plan', 'badge', etc.
  entity_id bigint not null,
  
  -- 語系和欄位
  locale text not null,   -- 'zh-Hant', 'en', 'ja', 'ko', etc.
  field text not null,    -- 'title', 'description', 'content', etc.
  
  -- 翻譯內容
  value text not null,
  
  -- 翻譯狀態
  status text default 'draft' check (status in ('draft', 'review', 'approved', 'outdated')),
  
  -- 翻譯者資訊
  translator_id uuid references auth.users(id) on delete set null,
  reviewer_id uuid references auth.users(id) on delete set null,
  
  -- 版本控制
  source_hash text, -- 原文的雜湊值，用於檢測原文變更
  version int default 1,
  
  -- 時間戳
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  
  -- 唯一約束
  unique(entity, entity_id, locale, field)
);

-- 支援的語系表
create table if not exists public.locales (
  code text primary key, -- 'zh-Hant', 'en', 'ja', 'ko'
  name text not null,    -- '繁體中文', 'English', '日本語', '한국어'
  native_name text not null, -- 本地語言名稱
  direction text default 'ltr' check (direction in ('ltr', 'rtl')),
  enabled boolean default true,
  is_default boolean default false,
  sort_order int default 0,
  
  -- 地區設定
  country_code text, -- 'TW', 'US', 'JP', 'KR'
  currency_code text default 'USD', -- 'TWD', 'USD', 'JPY', 'KRW'
  
  created_at timestamptz default now()
);

-- 多幣價格表
create table if not exists public.prices (
  id bigserial primary key,
  
  -- 關聯實體
  entity text not null,   -- 'plan', 'course', 'bundle'
  entity_id text not null, -- plan_id, course_id, bundle_id
  
  -- 價格資訊
  currency text not null, -- 'TWD', 'USD', 'JPY', 'KRW'
  amount_cents bigint not null check (amount_cents >= 0),
  
  -- 外部支付系統 ID
  stripe_price_id text,
  ecpay_item_id text,
  newebpay_item_id text,
  
  -- 狀態
  active boolean default true,
  
  -- 時間戳
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  
  -- 唯一約束
  unique(entity, entity_id, currency)
);

-- 用戶語系偏好表
create table if not exists public.user_preferences (
  user_id uuid references auth.users(id) on delete cascade primary key,
  
  -- 語系偏好
  locale text references public.locales(code) default 'zh-Hant',
  
  -- 貨幣偏好
  currency text default 'TWD',
  
  -- 時區偏好
  timezone text default 'Asia/Taipei',
  
  -- 其他偏好
  date_format text default 'YYYY-MM-DD',
  time_format text default '24h', -- '12h' or '24h'
  
  -- 自動偵測設定
  auto_detect_locale boolean default true,
  auto_detect_currency boolean default true,
  
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- 啟用 RLS
alter table public.translations enable row level security;
alter table public.locales enable row level security;
alter table public.prices enable row level security;
alter table public.user_preferences enable row level security;

-- RLS 政策
-- 翻譯表：已核准的翻譯公開可讀，翻譯者和管理員可管理
create policy "approved translations public read" on public.translations
for select using (status = 'approved');

create policy "translators manage own translations" on public.translations
for all using (
  auth.uid() = translator_id or 
  exists(select 1 from public.profiles where id = auth.uid() and role in ('admin', 'translator'))
);

-- 語系表：公開可讀
create policy "locales public read" on public.locales
for select using (enabled = true);

create policy "locales admin manage" on public.locales
for all using (
  exists(select 1 from public.profiles where id = auth.uid() and role = 'admin')
);

-- 價格表：公開可讀，管理員可管理
create policy "prices public read" on public.prices
for select using (active = true);

create policy "prices admin manage" on public.prices
for all using (
  exists(select 1 from public.profiles where id = auth.uid() and role = 'admin')
);

-- 用戶偏好：用戶只能管理自己的偏好
create policy "users manage own preferences" on public.user_preferences
for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 索引
create index if not exists idx_translations_entity on public.translations(entity, entity_id);
create index if not exists idx_translations_locale on public.translations(locale);
create index if not exists idx_translations_status on public.translations(status);
create index if not exists idx_translations_source_hash on public.translations(source_hash);

create index if not exists idx_prices_entity on public.prices(entity, entity_id);
create index if not exists idx_prices_currency on public.prices(currency);
create index if not exists idx_prices_active on public.prices(active) where active = true;

-- 插入預設語系
insert into public.locales (code, name, native_name, country_code, currency_code, is_default, sort_order) values
('zh-Hant', '繁體中文', '繁體中文', 'TW', 'TWD', true, 1),
('en', 'English', 'English', 'US', 'USD', false, 2),
('ja', '日本語', '日本語', 'JP', 'JPY', false, 3),
('ko', '한국어', '한국어', 'KR', 'KRW', false, 4)
on conflict (code) do nothing;

-- 觸發器：更新時間戳
create or replace function update_i18n_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

create trigger update_translations_updated_at
  before update on public.translations
  for each row execute function update_i18n_updated_at();

create trigger update_prices_updated_at
  before update on public.prices
  for each row execute function update_i18n_updated_at();

create trigger update_user_preferences_updated_at
  before update on public.user_preferences
  for each row execute function update_i18n_updated_at();

-- 函數：獲取翻譯內容
create or replace function public.get_translation(
  p_entity text,
  p_entity_id bigint,
  p_field text,
  p_locale text default 'zh-Hant',
  p_fallback_locale text default 'zh-Hant'
) returns text as $$
declare
  translation_value text;
begin
  -- 嘗試獲取指定語系的翻譯
  select value into translation_value
  from public.translations
  where entity = p_entity
    and entity_id = p_entity_id
    and field = p_field
    and locale = p_locale
    and status = 'approved';
  
  -- 如果沒有找到，嘗試回退語系
  if translation_value is null and p_locale != p_fallback_locale then
    select value into translation_value
    from public.translations
    where entity = p_entity
      and entity_id = p_entity_id
      and field = p_field
      and locale = p_fallback_locale
      and status = 'approved';
  end if;
  
  return translation_value;
end;
$$ language plpgsql security definer;

-- 函數：獲取實體的所有翻譯
create or replace function public.get_entity_translations(
  p_entity text,
  p_entity_id bigint,
  p_locale text default 'zh-Hant'
) returns jsonb as $$
declare
  translations jsonb := '{}';
  translation_record record;
begin
  for translation_record in
    select field, value
    from public.translations
    where entity = p_entity
      and entity_id = p_entity_id
      and locale = p_locale
      and status = 'approved'
  loop
    translations := translations || jsonb_build_object(translation_record.field, translation_record.value);
  end loop;
  
  return translations;
end;
$$ language plpgsql security definer;

-- 函數：獲取價格（按貨幣）
create or replace function public.get_price(
  p_entity text,
  p_entity_id text,
  p_currency text default 'TWD'
) returns jsonb as $$
declare
  price_info record;
begin
  select amount_cents, currency, stripe_price_id, ecpay_item_id, newebpay_item_id
  into price_info
  from public.prices
  where entity = p_entity
    and entity_id = p_entity_id
    and currency = p_currency
    and active = true;
  
  if found then
    return jsonb_build_object(
      'amount_cents', price_info.amount_cents,
      'currency', price_info.currency,
      'stripe_price_id', price_info.stripe_price_id,
      'ecpay_item_id', price_info.ecpay_item_id,
      'newebpay_item_id', price_info.newebpay_item_id
    );
  else
    return null;
  end if;
end;
$$ language plpgsql security definer;

-- 函數：獲取用戶偏好
create or replace function public.get_user_preferences(
  p_user_id uuid
) returns jsonb as $$
declare
  prefs record;
begin
  select locale, currency, timezone, date_format, time_format
  into prefs
  from public.user_preferences
  where user_id = p_user_id;
  
  if found then
    return jsonb_build_object(
      'locale', prefs.locale,
      'currency', prefs.currency,
      'timezone', prefs.timezone,
      'date_format', prefs.date_format,
      'time_format', prefs.time_format
    );
  else
    -- 返回預設偏好
    return jsonb_build_object(
      'locale', 'zh-Hant',
      'currency', 'TWD',
      'timezone', 'Asia/Taipei',
      'date_format', 'YYYY-MM-DD',
      'time_format', '24h'
    );
  end if;
end;
$$ language plpgsql security definer;

-- 函數：自動偵測用戶語系和貨幣
create or replace function public.detect_user_locale(
  p_user_id uuid,
  p_accept_language text default null,
  p_country_code text default null,
  p_ip_address inet default null
) returns jsonb as $$
declare
  detected_locale text := 'zh-Hant';
  detected_currency text := 'TWD';
  user_prefs record;
begin
  -- 獲取用戶現有偏好
  select * into user_prefs
  from public.user_preferences
  where user_id = p_user_id;
  
  -- 如果用戶已設定且不自動偵測，返回現有設定
  if found and not user_prefs.auto_detect_locale then
    return jsonb_build_object(
      'locale', user_prefs.locale,
      'currency', user_prefs.currency
    );
  end if;
  
  -- 根據 Accept-Language 標頭偵測語系
  if p_accept_language is not null then
    case
      when p_accept_language ilike '%zh-tw%' or p_accept_language ilike '%zh-hant%' then
        detected_locale := 'zh-Hant';
        detected_currency := 'TWD';
      when p_accept_language ilike '%en%' then
        detected_locale := 'en';
        detected_currency := 'USD';
      when p_accept_language ilike '%ja%' then
        detected_locale := 'ja';
        detected_currency := 'JPY';
      when p_accept_language ilike '%ko%' then
        detected_locale := 'ko';
        detected_currency := 'KRW';
    end case;
  end if;
  
  -- 根據國家代碼調整貨幣
  if p_country_code is not null then
    case p_country_code
      when 'TW' then detected_currency := 'TWD';
      when 'US' then detected_currency := 'USD';
      when 'JP' then detected_currency := 'JPY';
      when 'KR' then detected_currency := 'KRW';
    end case;
  end if;
  
  -- 更新或插入用戶偏好
  insert into public.user_preferences (user_id, locale, currency)
  values (p_user_id, detected_locale, detected_currency)
  on conflict (user_id) do update set
    locale = case when user_preferences.auto_detect_locale then detected_locale else user_preferences.locale end,
    currency = case when user_preferences.auto_detect_currency then detected_currency else user_preferences.currency end,
    updated_at = now();
  
  return jsonb_build_object(
    'locale', detected_locale,
    'currency', detected_currency
  );
end;
$$ language plpgsql security definer;

-- 視圖：課程多語系資訊
create or replace view public.courses_i18n as
select 
  c.id,
  c.slug,
  c.difficulty_level,
  c.category,
  c.price_cents,
  c.published,
  c.instructor_id,
  c.created_at,
  
  -- 預設語系內容
  c.title as title_zh_hant,
  c.description as description_zh_hant,
  
  -- 英文翻譯
  coalesce(
    public.get_translation('course', c.id, 'title', 'en'),
    c.title
  ) as title_en,
  coalesce(
    public.get_translation('course', c.id, 'description', 'en'),
    c.description
  ) as description_en,
  
  -- 日文翻譯
  coalesce(
    public.get_translation('course', c.id, 'title', 'ja'),
    c.title
  ) as title_ja,
  coalesce(
    public.get_translation('course', c.id, 'description', 'ja'),
    c.description
  ) as description_ja,
  
  -- 韓文翻譯
  coalesce(
    public.get_translation('course', c.id, 'title', 'ko'),
    c.title
  ) as title_ko,
  coalesce(
    public.get_translation('course', c.id, 'description', 'ko'),
    c.description
  ) as description_ko
  
from public.courses c
where c.published = true;

-- 視圖：方案多語系資訊
create or replace view public.plans_i18n as
select 
  p.id,
  p.duration_months,
  p.active,
  p.featured,
  p.sort_order,
  
  -- 預設語系內容
  p.name as name_zh_hant,
  p.description as description_zh_hant,
  
  -- 英文翻譯
  coalesce(
    public.get_translation('plan', p.id::bigint, 'name', 'en'),
    p.name
  ) as name_en,
  coalesce(
    public.get_translation('plan', p.id::bigint, 'description', 'en'),
    p.description
  ) as description_en,
  
  -- 日文翻譯
  coalesce(
    public.get_translation('plan', p.id::bigint, 'name', 'ja'),
    p.name
  ) as name_ja,
  coalesce(
    public.get_translation('plan', p.id::bigint, 'description', 'ja'),
    p.description
  ) as description_ja,
  
  -- 韓文翻譯
  coalesce(
    public.get_translation('plan', p.id::bigint, 'name', 'ko'),
    p.name
  ) as name_ko,
  coalesce(
    public.get_translation('plan', p.id::bigint, 'description', 'ko'),
    p.description
  ) as description_ko
  
from public.plans p
where p.active = true;
