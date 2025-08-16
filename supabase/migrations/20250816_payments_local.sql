-- 台灣金流 Migration
-- 建立日期: 2025-08-16
-- 功能: 金流抽象層、支付意圖、Webhook 處理

-- 1. 金流提供商表
create table if not exists public.payment_providers (
  id text primary key,            -- 'stripe','ecpay','newebpay'
  name text not null,
  is_active boolean default true,
  config jsonb default '{}'::jsonb, -- 提供商特定配置
  created_at timestamptz default now()
);

-- 插入預設金流提供商
insert into public.payment_providers (id, name, is_active) values
('stripe', 'Stripe', true),
('ecpay', 'ECPay 綠界科技', true),
('newebpay', 'NewebPay 藍新金流', true)
on conflict (id) do update set
  name = excluded.name,
  is_active = excluded.is_active;

-- 2. 支付意圖表
create table if not exists public.payment_intents (
  id bigserial primary key,
  provider text not null references public.payment_providers(id),
  plan_id text not null references public.plans(id),
  user_id uuid not null references auth.users(id),
  amount_cents int not null check (amount_cents > 0),
  currency text not null default 'TWD',
  status text not null default 'pending' check (status in ('pending', 'processing', 'succeeded', 'failed', 'cancelled', 'expired')),
  external_id text,               -- 第三方交易編號
  external_data jsonb default '{}'::jsonb, -- 第三方回傳的完整資料
  meta jsonb default '{}'::jsonb, -- 額外元數據（UTM、設備資訊等）
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  expires_at timestamptz,         -- 支付連結過期時間
  completed_at timestamptz        -- 完成時間
);

-- 支付意圖索引
create index if not exists idx_payment_intents_user on public.payment_intents(user_id, created_at desc);
create index if not exists idx_payment_intents_provider on public.payment_intents(provider, status, created_at desc);
create index if not exists idx_payment_intents_external on public.payment_intents(external_id) where external_id is not null;
create index if not exists idx_payment_intents_status on public.payment_intents(status, created_at desc);

-- 3. 金流 Webhook 記錄表
create table if not exists public.payment_webhooks (
  id bigserial primary key,
  provider text not null,
  event_type text not null,       -- 事件類型
  payload jsonb not null,         -- 完整的 webhook payload
  signature text,                 -- 簽名驗證
  processed boolean default false,
  payment_intent_id bigint references public.payment_intents(id),
  error_message text,
  received_at timestamptz default now(),
  processed_at timestamptz
);

-- Webhook 索引
create index if not exists idx_payment_webhooks_provider on public.payment_webhooks(provider, received_at desc);
create index if not exists idx_payment_webhooks_processed on public.payment_webhooks(processed, received_at desc);
create index if not exists idx_payment_webhooks_intent on public.payment_webhooks(payment_intent_id);

-- 4. 金流手續費記錄表
create table if not exists public.payment_fees (
  id bigserial primary key,
  payment_intent_id bigint not null references public.payment_intents(id),
  provider_fee_cents int default 0,    -- 金流商手續費
  platform_fee_cents int default 0,    -- 平台手續費
  net_amount_cents int not null,       -- 實際收到金額
  fee_rate numeric(5,4),               -- 手續費率
  created_at timestamptz default now()
);

-- 5. RLS 政策
alter table public.payment_providers enable row level security;
create policy "payment_providers_read_all" on public.payment_providers
  for select using (true);

alter table public.payment_intents enable row level security;
create policy "payment_intents_own" on public.payment_intents
  for select using (auth.uid() = user_id);

create policy "payment_intents_admin" on public.payment_intents
  for all using (public.is_admin(auth.uid()));

alter table public.payment_webhooks enable row level security;
create policy "payment_webhooks_admin" on public.payment_webhooks
  for all using (public.is_admin(auth.uid()));

alter table public.payment_fees enable row level security;
create policy "payment_fees_admin" on public.payment_fees
  for all using (public.is_admin(auth.uid()));

-- 6. 觸發器
create or replace function public.update_payment_intent_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end $$;

create trigger update_payment_intents_updated_at
  before update on public.payment_intents
  for each row execute function public.update_payment_intent_updated_at();

-- 7. 支付完成處理函數
create or replace function public.process_payment_success(
  p_payment_intent_id bigint,
  p_external_id text default null,
  p_external_data jsonb default '{}'::jsonb
)
returns boolean
language plpgsql
security definer
as $$
declare
  payment_record record;
  subscription_record record;
  plan_record record;
begin
  -- 獲取支付意圖
  select * into payment_record
  from public.payment_intents
  where id = p_payment_intent_id;
  
  if payment_record.id is null then
    raise exception 'Payment intent not found: %', p_payment_intent_id;
  end if;
  
  -- 檢查是否已經處理過
  if payment_record.status = 'succeeded' then
    return true; -- 已經處理過，返回成功
  end if;
  
  -- 獲取方案資訊
  select * into plan_record
  from public.plans
  where id = payment_record.plan_id;
  
  if plan_record.id is null then
    raise exception 'Plan not found: %', payment_record.plan_id;
  end if;
  
  -- 更新支付意圖狀態
  update public.payment_intents
  set 
    status = 'succeeded',
    external_id = coalesce(p_external_id, external_id),
    external_data = p_external_data,
    completed_at = now()
  where id = p_payment_intent_id;
  
  -- 檢查用戶是否已有訂閱
  select * into subscription_record
  from public.user_subscriptions
  where user_id = payment_record.user_id
    and status in ('active', 'past_due');
  
  if subscription_record.id is not null then
    -- 更新現有訂閱
    update public.user_subscriptions
    set 
      plan_id = payment_record.plan_id,
      status = 'active',
      current_period_start = now(),
      current_period_end = case 
        when plan_record.interval = 'month' then now() + interval '1 month'
        when plan_record.interval = 'year' then now() + interval '1 year'
        else now() + interval '1 month'
      end,
      cancelled_at = null,
      updated_at = now()
    where id = subscription_record.id;
  else
    -- 創建新訂閱
    insert into public.user_subscriptions (
      user_id,
      plan_id,
      status,
      current_period_start,
      current_period_end,
      payment_provider,
      external_subscription_id
    ) values (
      payment_record.user_id,
      payment_record.plan_id,
      'active',
      now(),
      case 
        when plan_record.interval = 'month' then now() + interval '1 month'
        when plan_record.interval = 'year' then now() + interval '1 year'
        else now() + interval '1 month'
      end,
      payment_record.provider,
      p_external_id
    );
  end if;
  
  -- 記錄事件
  perform public.track_event(
    gen_random_uuid(),
    'subscribe_succeeded',
    null, -- course_id
    null, -- lesson_id
    null, -- submission_id
    payment_record.amount_cents::numeric / 100, -- value (轉為元)
    jsonb_build_object(
      'plan_id', payment_record.plan_id,
      'provider', payment_record.provider,
      'currency', payment_record.currency,
      'payment_intent_id', payment_record.id
    )
  );
  
  return true;
  
exception
  when others then
    -- 記錄錯誤但不拋出異常
    insert into public.payment_webhooks (provider, event_type, payload, error_message)
    values (
      payment_record.provider,
      'process_payment_error',
      jsonb_build_object('payment_intent_id', p_payment_intent_id, 'error', sqlerrm),
      sqlerrm
    );
    return false;
end $$;

-- 8. 支付失敗處理函數
create or replace function public.process_payment_failure(
  p_payment_intent_id bigint,
  p_error_message text default null,
  p_external_data jsonb default '{}'::jsonb
)
returns boolean
language plpgsql
security definer
as $$
declare
  payment_record record;
begin
  -- 獲取支付意圖
  select * into payment_record
  from public.payment_intents
  where id = p_payment_intent_id;
  
  if payment_record.id is null then
    return false;
  end if;
  
  -- 更新支付意圖狀態
  update public.payment_intents
  set 
    status = 'failed',
    external_data = p_external_data,
    completed_at = now()
  where id = p_payment_intent_id;
  
  -- 記錄失敗事件
  perform public.track_event(
    gen_random_uuid(),
    'subscribe_failed',
    null,
    null,
    null,
    payment_record.amount_cents::numeric / 100,
    jsonb_build_object(
      'plan_id', payment_record.plan_id,
      'provider', payment_record.provider,
      'error', p_error_message,
      'payment_intent_id', payment_record.id
    )
  );
  
  return true;
end $$;

-- 9. 清理過期支付意圖
create or replace function public.cleanup_expired_payment_intents()
returns void
language plpgsql
security definer
as $$
begin
  -- 將過期的待處理支付意圖標記為過期
  update public.payment_intents
  set status = 'expired', updated_at = now()
  where status = 'pending'
    and expires_at < now();
    
  -- 清理 30 天前的失敗/過期記錄
  delete from public.payment_intents
  where status in ('failed', 'expired', 'cancelled')
    and created_at < now() - interval '30 days';
    
  -- 清理 90 天前的 webhook 記錄
  delete from public.payment_webhooks
  where received_at < now() - interval '90 days';
end $$;

-- 10. 金流統計視圖
create or replace view public.payment_stats as
select 
  provider,
  status,
  count(*) as count,
  sum(amount_cents) as total_amount_cents,
  avg(amount_cents) as avg_amount_cents,
  min(created_at) as first_payment,
  max(created_at) as last_payment
from public.payment_intents
where created_at >= now() - interval '30 days'
group by provider, status
order by provider, status;

-- 11. 每日營收統計視圖
create or replace view public.daily_revenue as
select 
  date_trunc('day', completed_at) as date,
  provider,
  count(*) as successful_payments,
  sum(amount_cents) as revenue_cents,
  round(sum(amount_cents) / 100.0, 2) as revenue_twd,
  count(distinct user_id) as unique_customers
from public.payment_intents
where status = 'succeeded'
  and completed_at >= now() - interval '90 days'
group by 1, 2
order by 1 desc, 2;

-- 12. 金流轉化率視圖
create or replace view public.payment_conversion as
with payment_funnel as (
  select 
    provider,
    count(*) filter (where status = 'pending') as initiated,
    count(*) filter (where status = 'processing') as processing,
    count(*) filter (where status = 'succeeded') as succeeded,
    count(*) filter (where status = 'failed') as failed,
    count(*) filter (where status = 'cancelled') as cancelled,
    count(*) filter (where status = 'expired') as expired
  from public.payment_intents
  where created_at >= now() - interval '30 days'
  group by provider
)
select 
  provider,
  initiated,
  succeeded,
  failed,
  cancelled,
  expired,
  round(succeeded * 100.0 / nullif(initiated, 0), 2) as success_rate,
  round(failed * 100.0 / nullif(initiated, 0), 2) as failure_rate,
  round(cancelled * 100.0 / nullif(initiated, 0), 2) as cancellation_rate
from payment_funnel
order by success_rate desc;

-- 13. 註解
comment on table public.payment_providers is '金流提供商配置表';
comment on table public.payment_intents is '支付意圖表，記錄所有支付請求';
comment on table public.payment_webhooks is 'Webhook 事件記錄表';
comment on table public.payment_fees is '金流手續費記錄表';

comment on column public.payment_intents.amount_cents is '金額（分為單位）';
comment on column public.payment_intents.external_id is '第三方金流的交易編號';
comment on column public.payment_intents.meta is '額外元數據：UTM參數、設備資訊、推薦來源等';
