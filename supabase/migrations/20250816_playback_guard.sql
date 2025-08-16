-- 反盜用播放保護 Migration
-- 建立日期: 2025-08-16
-- 功能: 單帳單路播放限制、設備管理

-- 1. 播放會話表
create table if not exists public.playback_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  device_hash text not null,
  device_info jsonb default '{}'::jsonb, -- 存儲設備資訊
  ip_address inet,
  user_agent text,
  created_at timestamptz default now(),
  last_seen_at timestamptz default now(),
  revoked boolean default false,
  revoked_at timestamptz,
  revoked_reason text
);

-- 播放會話索引
create index if not exists idx_playback_user on public.playback_sessions(user_id, revoked);
create index if not exists idx_playback_device on public.playback_sessions(device_hash);
create index if not exists idx_playback_last_seen on public.playback_sessions(last_seen_at desc);

-- 2. 信任分數相關欄位
alter table public.profiles add column if not exists trust_score int default 50 check (trust_score >= 0 and trust_score <= 100);
alter table public.profiles add column if not exists trust_updated_at timestamptz default now();

-- 3. 評論陰影封禁欄位
alter table public.comments add column if not exists shadow boolean default false;
alter table public.comments add column if not exists shadow_reason text;

-- 4. 點讚限制記錄表
create table if not exists public.rate_limits (
  id bigserial primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  action_type text not null check (action_type in ('like', 'comment', 'submission', 'search')),
  target_id text,
  ip_address inet,
  created_at timestamptz default now()
);

-- Rate limit 索引
create index if not exists idx_rate_limits_user_action on public.rate_limits(user_id, action_type, created_at desc);
create index if not exists idx_rate_limits_ip_action on public.rate_limits(ip_address, action_type, created_at desc);

-- 5. 黑名單管理表
create table if not exists public.moderation_blacklist (
  id bigserial primary key,
  type text not null check (type in ('keyword', 'user', 'ip', 'domain')),
  value text not null,
  reason text,
  severity text default 'medium' check (severity in ('low', 'medium', 'high')),
  is_active boolean default true,
  created_by uuid references auth.users(id),
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- 黑名單索引
create index if not exists idx_blacklist_type_active on public.moderation_blacklist(type, is_active);
create index if not exists idx_blacklist_value on public.moderation_blacklist(value) where is_active = true;

-- 6. RLS 政策
alter table public.playback_sessions enable row level security;
create policy if not exists "own playback sessions" on public.playback_sessions
  for select using (auth.uid() = user_id);

alter table public.rate_limits enable row level security;
create policy if not exists "own rate limits" on public.rate_limits
  for select using (auth.uid() = user_id);

alter table public.moderation_blacklist enable row level security;
create policy if not exists "admin read blacklist" on public.moderation_blacklist
  for select using (public.is_admin(auth.uid()));

-- 7. 播放會話管理函數
create or replace function public.check_playback_session(
  p_device_hash text,
  p_device_info jsonb default '{}'::jsonb,
  p_ip_address inet default null,
  p_user_agent text default null
)
returns jsonb
language plpgsql
security definer
as $$
declare
  current_user_id uuid;
  existing_session record;
  session_id uuid;
  result jsonb;
begin
  current_user_id := auth.uid();
  
  if current_user_id is null then
    return jsonb_build_object('allowed', false, 'reason', 'not_authenticated');
  end if;

  -- 查找用戶當前的活躍會話
  select * into existing_session
  from public.playback_sessions
  where user_id = current_user_id
    and revoked = false
  order by last_seen_at desc
  limit 1;

  -- 如果沒有現有會話，建立新會話
  if existing_session is null then
    insert into public.playback_sessions (
      user_id, device_hash, device_info, ip_address, user_agent
    ) values (
      current_user_id, p_device_hash, p_device_info, p_ip_address, p_user_agent
    ) returning id into session_id;
    
    return jsonb_build_object(
      'allowed', true,
      'session_id', session_id,
      'reason', 'new_session'
    );
  end if;

  -- 如果是相同設備，更新最後活動時間
  if existing_session.device_hash = p_device_hash then
    update public.playback_sessions
    set last_seen_at = now(),
        ip_address = coalesce(p_ip_address, ip_address),
        user_agent = coalesce(p_user_agent, user_agent)
    where id = existing_session.id;
    
    return jsonb_build_object(
      'allowed', true,
      'session_id', existing_session.id,
      'reason', 'same_device'
    );
  end if;

  -- 如果是不同設備，檢查最後活動時間
  if existing_session.last_seen_at > now() - interval '60 seconds' then
    -- 另一設備正在活躍使用
    return jsonb_build_object(
      'allowed', false,
      'reason', 'device_conflict',
      'message', '另一裝置正在播放，請稍後再試',
      'retry_after', 60
    );
  end if;

  -- 撤銷舊會話，建立新會話
  update public.playback_sessions
  set revoked = true,
      revoked_at = now(),
      revoked_reason = 'device_switch'
  where id = existing_session.id;

  insert into public.playback_sessions (
    user_id, device_hash, device_info, ip_address, user_agent
  ) values (
    current_user_id, p_device_hash, p_device_info, p_ip_address, p_user_agent
  ) returning id into session_id;

  return jsonb_build_object(
    'allowed', true,
    'session_id', session_id,
    'reason', 'device_switched'
  );
end $$;

-- 8. 心跳更新函數
create or replace function public.update_playback_heartbeat(p_session_id uuid)
returns boolean
language plpgsql
security definer
as $$
begin
  update public.playback_sessions
  set last_seen_at = now()
  where id = p_session_id
    and user_id = auth.uid()
    and revoked = false;
  
  return found;
end $$;

-- 9. Rate Limiting 檢查函數
create or replace function public.check_rate_limit(
  p_action_type text,
  p_target_id text default null,
  p_window_minutes int default 60,
  p_max_actions int default 30
)
returns jsonb
language plpgsql
security definer
as $$
declare
  current_user_id uuid;
  action_count int;
  trust_score int;
  adjusted_limit int;
begin
  current_user_id := auth.uid();
  
  if current_user_id is null then
    return jsonb_build_object('allowed', false, 'reason', 'not_authenticated');
  end if;

  -- 獲取用戶信任分數
  select profiles.trust_score into trust_score
  from public.profiles
  where id = current_user_id;
  
  trust_score := coalesce(trust_score, 50);

  -- 根據信任分數調整限制
  adjusted_limit := case
    when trust_score >= 80 then p_max_actions * 2
    when trust_score >= 60 then p_max_actions
    when trust_score >= 40 then p_max_actions / 2
    else p_max_actions / 4
  end;

  -- 計算時間窗口內的操作次數
  select count(*) into action_count
  from public.rate_limits
  where user_id = current_user_id
    and action_type = p_action_type
    and created_at > now() - (p_window_minutes || ' minutes')::interval;

  if action_count >= adjusted_limit then
    return jsonb_build_object(
      'allowed', false,
      'reason', 'rate_limited',
      'current_count', action_count,
      'limit', adjusted_limit,
      'reset_at', (now() + (p_window_minutes || ' minutes')::interval)
    );
  end if;

  -- 記錄操作
  insert into public.rate_limits (user_id, action_type, target_id)
  values (current_user_id, p_action_type, p_target_id);

  return jsonb_build_object(
    'allowed', true,
    'current_count', action_count + 1,
    'limit', adjusted_limit
  );
end $$;

-- 10. 信任分數更新函數
create or replace function public.update_trust_score(
  p_user_id uuid,
  p_delta int,
  p_reason text default null
)
returns void
language plpgsql
security definer
as $$
declare
  new_score int;
begin
  -- 只有管理員或系統可以調整信任分數
  if not public.is_admin(auth.uid()) and auth.uid() != p_user_id then
    raise exception 'Access denied: Cannot update trust score';
  end if;

  update public.profiles
  set trust_score = greatest(0, least(100, trust_score + p_delta)),
      trust_updated_at = now()
  where id = p_user_id
  returning trust_score into new_score;

  -- 記錄信任分數變化
  insert into public.events (user_id, event_type, metadata)
  values (p_user_id, 'trust_score_change', jsonb_build_object(
    'delta', p_delta,
    'new_score', new_score,
    'reason', p_reason
  ));
end $$;

-- 11. 內容過濾函數
create or replace function public.check_content_filter(p_content text)
returns jsonb
language plpgsql
security definer
as $$
declare
  blacklist_item record;
begin
  -- 檢查關鍵詞黑名單
  for blacklist_item in
    select value, severity, reason
    from public.moderation_blacklist
    where type = 'keyword'
      and is_active = true
      and p_content ilike '%' || value || '%'
  loop
    return jsonb_build_object(
      'allowed', false,
      'reason', 'blacklisted_keyword',
      'matched_keyword', blacklist_item.value,
      'severity', blacklist_item.severity
    );
  end loop;

  -- 檢查重複內容（簡單版本）
  if length(p_content) > 10 then
    declare
      recent_count int;
    begin
      select count(*) into recent_count
      from public.comments
      where author_id = auth.uid()
        and content = p_content
        and created_at > now() - interval '60 seconds';
      
      if recent_count > 0 then
        return jsonb_build_object(
          'allowed', false,
          'reason', 'duplicate_content',
          'message', '請勿重複發送相同內容'
        );
      end if;
    end;
  end if;

  return jsonb_build_object('allowed', true);
end $$;

-- 12. 清理舊記錄的函數
create or replace function public.cleanup_old_sessions()
returns void
language plpgsql
security definer
as $$
begin
  -- 清理 7 天前的撤銷會話
  delete from public.playback_sessions
  where revoked = true
    and revoked_at < now() - interval '7 days';

  -- 清理 30 天前的 rate limit 記錄
  delete from public.rate_limits
  where created_at < now() - interval '30 days';
end $$;

-- 13. 插入一些預設黑名單關鍵詞
insert into public.moderation_blacklist (type, value, reason, severity) values
('keyword', '垃圾', '不當詞彙', 'medium'),
('keyword', '廣告', '垃圾訊息', 'medium'),
('keyword', '加我', '可能的垃圾訊息', 'low'),
('keyword', '免費', '可能的垃圾訊息', 'low'),
('keyword', 'http://', '未經授權的連結', 'medium'),
('keyword', 'https://', '未經授權的連結', 'medium')
on conflict do nothing;
