-- 稽核日誌系統
-- 記錄所有重要的用戶操作和系統變更

-- 稽核日誌主表
create table if not exists public.audit_logs (
  id bigserial primary key,
  
  -- 用戶資訊
  user_id uuid references auth.users(id) on delete set null,
  user_email text,
  user_role text,
  
  -- 操作資訊
  action text not null, -- login, logout, subscribe, unsubscribe, redeem, grade, admin_change, etc.
  target_type text, -- user, course, lesson, subscription, bundle, etc.
  target_id text,
  
  -- 詳細資訊
  description text,
  meta jsonb default '{}',
  
  -- 請求資訊
  ip_address inet,
  ip_hash text, -- 雜湊後的 IP（隱私保護）
  user_agent text,
  request_id text,
  
  -- 結果資訊
  success boolean default true,
  error_message text,
  
  -- 時間戳
  created_at timestamptz default now(),
  
  -- 分區鍵（按月分區）
  partition_date date generated always as (date_trunc('month', created_at)::date) stored
);

-- 啟用 RLS
alter table public.audit_logs enable row level security;

-- 管理員可讀取所有稽核日誌
create policy "admin read all audit logs" on public.audit_logs
for select using (public.is_admin(auth.uid()));

-- 用戶可讀取自己的稽核日誌（限制類型）
create policy "users read own audit logs" on public.audit_logs
for select using (
  auth.uid() = user_id and 
  action in ('login', 'logout', 'subscribe', 'unsubscribe', 'redeem', 'course_complete', 'lesson_complete')
);

-- 系統可插入稽核日誌
create policy "system insert audit logs" on public.audit_logs
for insert with check (true);

-- 索引
create index if not exists idx_audit_logs_user_id on public.audit_logs(user_id);
create index if not exists idx_audit_logs_action on public.audit_logs(action);
create index if not exists idx_audit_logs_target on public.audit_logs(target_type, target_id);
create index if not exists idx_audit_logs_created_at on public.audit_logs(created_at desc);
create index if not exists idx_audit_logs_ip_hash on public.audit_logs(ip_hash);
create index if not exists idx_audit_logs_success on public.audit_logs(success) where success = false;

-- 分區表（按月分區，提升查詢效能）
-- 這需要在生產環境中手動執行
/*
-- 建立分區表範例
create table audit_logs_2024_01 partition of audit_logs
for values from ('2024-01-01') to ('2024-02-01');

create table audit_logs_2024_02 partition of audit_logs
for values from ('2024-02-01') to ('2024-03-01');
*/

-- 稽核日誌摘要視圖
create or replace view public.audit_summary as
select 
  date_trunc('day', created_at) as audit_date,
  action,
  target_type,
  count(*) as event_count,
  count(*) filter (where success = false) as error_count,
  count(distinct user_id) as unique_users,
  count(distinct ip_hash) as unique_ips
from public.audit_logs
where created_at >= current_date - interval '30 days'
group by date_trunc('day', created_at), action, target_type
order by audit_date desc, event_count desc;

-- 可疑活動檢測視圖
create or replace view public.suspicious_activities as
with user_activity as (
  select 
    user_id,
    ip_hash,
    date_trunc('hour', created_at) as hour_bucket,
    count(*) as activity_count,
    count(*) filter (where success = false) as error_count,
    array_agg(distinct action) as actions
  from public.audit_logs
  where created_at >= current_date - interval '24 hours'
  group by user_id, ip_hash, date_trunc('hour', created_at)
)
select 
  user_id,
  ip_hash,
  hour_bucket,
  activity_count,
  error_count,
  actions,
  case 
    when activity_count > 100 then 'high_volume'
    when error_count > 10 then 'high_errors'
    when 'admin_change' = any(actions) and user_id not in (
      select id from public.profiles where role = 'admin'
    ) then 'unauthorized_admin'
    else 'normal'
  end as risk_level
from user_activity
where activity_count > 50 or error_count > 5
order by activity_count desc, error_count desc;

-- 稽核日誌記錄函數
create or replace function public.log_audit_event(
  p_user_id uuid,
  p_action text,
  p_target_type text default null,
  p_target_id text default null,
  p_description text default null,
  p_meta jsonb default '{}',
  p_ip_address inet default null,
  p_user_agent text default null,
  p_success boolean default true,
  p_error_message text default null
) returns bigint as $$
declare
  audit_id bigint;
  user_info record;
begin
  -- 獲取用戶資訊
  if p_user_id is not null then
    select email, role into user_info
    from public.profiles p
    join auth.users u on u.id = p.id
    where p.id = p_user_id;
  end if;
  
  -- 插入稽核日誌
  insert into public.audit_logs (
    user_id,
    user_email,
    user_role,
    action,
    target_type,
    target_id,
    description,
    meta,
    ip_address,
    ip_hash,
    user_agent,
    success,
    error_message
  ) values (
    p_user_id,
    user_info.email,
    user_info.role,
    p_action,
    p_target_type,
    p_target_id,
    p_description,
    p_meta,
    p_ip_address,
    case when p_ip_address is not null then md5(p_ip_address::text) else null end,
    p_user_agent,
    p_success,
    p_error_message
  ) returning id into audit_id;
  
  return audit_id;
end;
$$ language plpgsql security definer;

-- 自動稽核觸發器函數
create or replace function public.auto_audit_trigger()
returns trigger as $$
declare
  audit_action text;
  target_type text;
  target_id text;
  description text;
  meta_data jsonb := '{}';
begin
  -- 根據表格和操作類型決定稽核動作
  case TG_TABLE_NAME
    when 'user_subscriptions' then
      target_type := 'subscription';
      target_id := coalesce(NEW.id::text, OLD.id::text);
      case TG_OP
        when 'INSERT' then 
          audit_action := 'subscribe';
          description := 'User subscribed to plan: ' || NEW.plan_id;
          meta_data := jsonb_build_object('plan_id', NEW.plan_id, 'status', NEW.status);
        when 'UPDATE' then
          audit_action := 'subscription_update';
          description := 'Subscription status changed from ' || OLD.status || ' to ' || NEW.status;
          meta_data := jsonb_build_object('old_status', OLD.status, 'new_status', NEW.status);
        when 'DELETE' then
          audit_action := 'unsubscribe';
          description := 'User unsubscribed from plan: ' || OLD.plan_id;
          meta_data := jsonb_build_object('plan_id', OLD.plan_id);
      end case;
      
    when 'code_redemptions' then
      target_type := 'redeem_code';
      target_id := coalesce(NEW.code, OLD.code);
      case TG_OP
        when 'INSERT' then
          audit_action := 'redeem';
          description := case when NEW.success then 'Code redeemed successfully' else 'Code redemption failed' end;
          meta_data := jsonb_build_object('success', NEW.success, 'error', NEW.error_message);
      end case;
      
    when 'submissions' then
      target_type := 'submission';
      target_id := coalesce(NEW.id::text, OLD.id::text);
      case TG_OP
        when 'INSERT' then
          audit_action := 'submission_create';
          description := 'User submitted work for lesson: ' || NEW.lesson_id;
        when 'UPDATE' then
          if OLD.status != NEW.status then
            audit_action := 'submission_status_change';
            description := 'Submission status changed from ' || OLD.status || ' to ' || NEW.status;
            meta_data := jsonb_build_object('old_status', OLD.status, 'new_status', NEW.status);
          end if;
      end case;
      
    when 'profiles' then
      target_type := 'user';
      target_id := coalesce(NEW.id::text, OLD.id::text);
      case TG_OP
        when 'UPDATE' then
          if OLD.role != NEW.role then
            audit_action := 'role_change';
            description := 'User role changed from ' || OLD.role || ' to ' || NEW.role;
            meta_data := jsonb_build_object('old_role', OLD.role, 'new_role', NEW.role);
          end if;
      end case;
  end case;
  
  -- 記錄稽核日誌
  if audit_action is not null then
    perform public.log_audit_event(
      coalesce(NEW.user_id, NEW.author_id, NEW.id, OLD.user_id, OLD.author_id, OLD.id),
      audit_action,
      target_type,
      target_id,
      description,
      meta_data
    );
  end if;
  
  return coalesce(NEW, OLD);
end;
$$ language plpgsql security definer;

-- 建立自動稽核觸發器
create trigger audit_user_subscriptions
  after insert or update or delete on public.user_subscriptions
  for each row execute function public.auto_audit_trigger();

create trigger audit_code_redemptions
  after insert on public.code_redemptions
  for each row execute function public.auto_audit_trigger();

create trigger audit_submissions
  after insert or update on public.submissions
  for each row execute function public.auto_audit_trigger();

create trigger audit_profiles
  after update on public.profiles
  for each row execute function public.auto_audit_trigger();

-- 清理舊稽核日誌的函數（保留 1 年）
create or replace function public.cleanup_old_audit_logs()
returns void as $$
begin
  delete from public.audit_logs
  where created_at < current_date - interval '1 year';
  
  -- 記錄清理操作
  perform public.log_audit_event(
    null,
    'audit_cleanup',
    'system',
    null,
    'Cleaned up audit logs older than 1 year',
    jsonb_build_object('cleanup_date', current_date)
  );
end;
$$ language plpgsql security definer;

-- 獲取用戶稽核歷史的函數
create or replace function public.get_user_audit_history(
  p_user_id uuid,
  p_limit int default 50,
  p_offset int default 0
) returns table (
  id bigint,
  action text,
  target_type text,
  target_id text,
  description text,
  success boolean,
  created_at timestamptz
) as $$
begin
  return query
  select 
    al.id,
    al.action,
    al.target_type,
    al.target_id,
    al.description,
    al.success,
    al.created_at
  from public.audit_logs al
  where al.user_id = p_user_id
    and al.action in ('login', 'logout', 'subscribe', 'unsubscribe', 'redeem', 'course_complete', 'lesson_complete')
  order by al.created_at desc
  limit p_limit
  offset p_offset;
end;
$$ language plpgsql security definer;

-- 管理員稽核報告函數
create or replace function public.get_admin_audit_report(
  p_start_date date default current_date - interval '7 days',
  p_end_date date default current_date,
  p_action_filter text default null
) returns table (
  audit_date date,
  action text,
  event_count bigint,
  error_count bigint,
  unique_users bigint,
  unique_ips bigint
) as $$
begin
  return query
  select 
    date_trunc('day', al.created_at)::date as audit_date,
    al.action,
    count(*) as event_count,
    count(*) filter (where al.success = false) as error_count,
    count(distinct al.user_id) as unique_users,
    count(distinct al.ip_hash) as unique_ips
  from public.audit_logs al
  where al.created_at >= p_start_date
    and al.created_at < p_end_date + interval '1 day'
    and (p_action_filter is null or al.action = p_action_filter)
  group by date_trunc('day', al.created_at)::date, al.action
  order by audit_date desc, event_count desc;
end;
$$ language plpgsql security definer;
