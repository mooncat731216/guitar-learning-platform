# 數據分析 SQL 查詢集

## 1. 用戶活躍度分析

### DAU/WAU/MAU 趨勢
```sql
-- 使用預建視圖
SELECT * FROM public.metrics_active_users 
WHERE period_start >= now() - interval '30 days'
ORDER BY period_type, period_start;

-- 自定義查詢
SELECT 
  date_trunc('day', created_at) as date,
  count(distinct user_id) as dau,
  count(distinct case when created_at >= date_trunc('week', now()) then user_id end) as wau_partial,
  count(distinct case when created_at >= date_trunc('month', now()) then user_id end) as mau_partial
FROM public.events 
WHERE created_at >= now() - interval '30 days'
  AND user_id is not null
GROUP BY 1
ORDER BY 1;
```

### 用戶活躍度分佈
```sql
-- 按活躍天數分組用戶
WITH user_activity AS (
  SELECT 
    user_id,
    count(distinct date_trunc('day', created_at)) as active_days
  FROM public.events
  WHERE created_at >= now() - interval '30 days'
    AND user_id is not null
  GROUP BY user_id
)
SELECT 
  CASE 
    WHEN active_days = 1 THEN '1 day'
    WHEN active_days BETWEEN 2 AND 3 THEN '2-3 days'
    WHEN active_days BETWEEN 4 AND 7 THEN '4-7 days'
    WHEN active_days BETWEEN 8 AND 15 THEN '8-15 days'
    WHEN active_days BETWEEN 16 AND 30 THEN '16-30 days'
  END as activity_bucket,
  count(*) as users,
  round(count(*) * 100.0 / sum(count(*)) over(), 2) as percentage
FROM user_activity
GROUP BY 1
ORDER BY min(active_days);
```

## 2. 轉化漏斗分析

### 7天轉化漏斗（使用預建視圖）
```sql
SELECT * FROM public.metrics_funnel_7d;
```

### 自定義時間範圍轉化漏斗
```sql
WITH funnel_events AS (
  SELECT 
    user_id,
    min(created_at) filter (where type = 'page_view') as first_visit,
    min(created_at) filter (where type = 'signup_completed') as signup,
    min(created_at) filter (where type = 'play_start') as first_play,
    min(created_at) filter (where type = 'subscribe_succeeded') as subscription,
    min(created_at) filter (where type = 'submission_created') as first_submission
  FROM public.events
  WHERE created_at >= now() - interval '30 days'
    AND user_id is not null
  GROUP BY user_id
)
SELECT 
  count(*) filter (where first_visit is not null) as visitors,
  count(*) filter (where signup is not null) as signups,
  count(*) filter (where first_play is not null) as activated,
  count(*) filter (where subscription is not null) as subscribers,
  count(*) filter (where first_submission is not null) as engaged,
  
  -- 轉化率
  round(count(*) filter (where signup is not null) * 100.0 / 
        nullif(count(*) filter (where first_visit is not null), 0), 2) as signup_rate,
  round(count(*) filter (where first_play is not null) * 100.0 / 
        nullif(count(*) filter (where signup is not null), 0), 2) as activation_rate,
  round(count(*) filter (where subscription is not null) * 100.0 / 
        nullif(count(*) filter (where first_play is not null), 0), 2) as conversion_rate
FROM funnel_events;
```

### 按 UTM 來源分析轉化
```sql
WITH utm_funnel AS (
  SELECT 
    meta->>'utm_source' as utm_source,
    meta->>'utm_medium' as utm_medium,
    meta->>'utm_campaign' as utm_campaign,
    user_id,
    min(created_at) filter (where type = 'page_view') as visit,
    min(created_at) filter (where type = 'signup_completed') as signup,
    min(created_at) filter (where type = 'subscribe_succeeded') as subscription
  FROM public.events
  WHERE created_at >= now() - interval '30 days'
    AND (meta ? 'utm_source' OR type = 'signup_completed' OR type = 'subscribe_succeeded')
  GROUP BY 1, 2, 3, 4
)
SELECT 
  coalesce(utm_source, 'direct') as source,
  coalesce(utm_medium, 'none') as medium,
  coalesce(utm_campaign, 'none') as campaign,
  count(distinct case when visit is not null then user_id end) as visitors,
  count(distinct case when signup is not null then user_id end) as signups,
  count(distinct case when subscription is not null then user_id end) as subscribers,
  round(count(distinct case when signup is not null then user_id end) * 100.0 / 
        nullif(count(distinct case when visit is not null then user_id end), 0), 2) as signup_rate,
  round(count(distinct case when subscription is not null then user_id end) * 100.0 / 
        nullif(count(distinct case when signup is not null then user_id end), 0), 2) as conversion_rate
FROM utm_funnel
GROUP BY 1, 2, 3
HAVING count(distinct case when visit is not null then user_id end) > 10
ORDER BY visitors desc;
```

## 3. 用戶留存分析

### 週留存 Cohort（使用預建視圖）
```sql
SELECT * FROM public.user_retention_cohorts
ORDER BY cohort_week desc;
```

### 自定義留存分析
```sql
WITH user_cohorts AS (
  SELECT 
    user_id,
    date_trunc('week', min(created_at)) as cohort_week
  FROM public.events
  WHERE type = 'signup_completed'
  GROUP BY user_id
),
user_periods AS (
  SELECT 
    uc.user_id,
    uc.cohort_week,
    date_trunc('week', e.created_at) as period_week,
    extract(week from e.created_at) - extract(week from uc.cohort_week) as period_number
  FROM user_cohorts uc
  JOIN public.events e ON uc.user_id = e.user_id
  WHERE e.type in ('page_view', 'play_start', 'lesson_completed')
    AND e.created_at >= uc.cohort_week
  GROUP BY 1, 2, 3
)
SELECT 
  cohort_week,
  count(distinct user_id) as cohort_size,
  count(distinct case when period_number = 0 then user_id end) as period_0,
  count(distinct case when period_number = 1 then user_id end) as period_1,
  count(distinct case when period_number = 2 then user_id end) as period_2,
  count(distinct case when period_number = 4 then user_id end) as period_4,
  count(distinct case when period_number = 8 then user_id end) as period_8,
  
  -- 留存率
  round(count(distinct case when period_number = 1 then user_id end) * 100.0 / 
        nullif(count(distinct case when period_number = 0 then user_id end), 0), 2) as week_1_retention,
  round(count(distinct case when period_number = 4 then user_id end) * 100.0 / 
        nullif(count(distinct case when period_number = 0 then user_id end), 0), 2) as week_4_retention
FROM user_periods
WHERE cohort_week >= now() - interval '12 weeks'
GROUP BY cohort_week
ORDER BY cohort_week desc;
```

## 4. 課程成效分析

### 課程完成率（使用預建視圖）
```sql
SELECT * FROM public.course_completion_stats
ORDER BY students_started desc;
```

### 課程學習路徑分析
```sql
WITH lesson_progress AS (
  SELECT 
    e.user_id,
    e.course_id,
    e.lesson_id,
    c.title as course_title,
    ch.title as lesson_title,
    ch.order_index,
    min(e.created_at) filter (where e.type = 'play_start') as first_play,
    max(e.created_at) filter (where e.type = 'lesson_completed') as completed_at,
    avg(e.value) filter (where e.type = 'play_start') as avg_watch_time
  FROM public.events e
  JOIN public.courses c ON e.course_id = c.id
  JOIN public.chapters ch ON e.lesson_id = ch.id
  WHERE e.created_at >= now() - interval '30 days'
    AND e.type in ('play_start', 'lesson_completed')
  GROUP BY 1, 2, 3, 4, 5, 6
)
SELECT 
  course_title,
  lesson_title,
  order_index,
  count(distinct user_id) as students_started,
  count(distinct case when completed_at is not null then user_id end) as students_completed,
  round(count(distinct case when completed_at is not null then user_id end) * 100.0 / 
        nullif(count(distinct user_id), 0), 2) as completion_rate,
  round(avg(avg_watch_time), 2) as avg_watch_time_seconds
FROM lesson_progress
GROUP BY 1, 2, 3
ORDER BY course_title, order_index;
```

### 課程放棄點分析
```sql
WITH lesson_sequence AS (
  SELECT 
    user_id,
    course_id,
    lesson_id,
    row_number() over (partition by user_id, course_id order by min(created_at)) as lesson_sequence
  FROM public.events
  WHERE type = 'play_start'
    AND created_at >= now() - interval '30 days'
  GROUP BY 1, 2, 3
),
user_last_lesson AS (
  SELECT 
    user_id,
    course_id,
    max(lesson_sequence) as last_lesson_reached
  FROM lesson_sequence
  GROUP BY 1, 2
)
SELECT 
  c.title as course_title,
  ull.last_lesson_reached,
  count(*) as users_dropped_here,
  round(count(*) * 100.0 / sum(count(*)) over (partition by c.id), 2) as drop_percentage
FROM user_last_lesson ull
JOIN public.courses c ON ull.course_id = c.id
GROUP BY 1, 2
ORDER BY 1, 2;
```

## 5. 營收分析

### 月度營收趨勢（使用預建視圖）
```sql
SELECT * FROM public.revenue_metrics
ORDER BY month desc;
```

### 訂閱計劃分析
```sql
WITH subscription_events AS (
  SELECT 
    e.user_id,
    e.created_at,
    e.value as amount,
    e.meta->>'plan_id' as plan_id,
    e.meta->>'currency' as currency,
    row_number() over (partition by e.user_id order by e.created_at) as subscription_number
  FROM public.events e
  WHERE e.type = 'subscribe_succeeded'
    AND e.created_at >= now() - interval '12 months'
)
SELECT 
  plan_id,
  count(*) as total_subscriptions,
  count(distinct user_id) as unique_subscribers,
  count(*) filter (where subscription_number = 1) as new_subscribers,
  count(*) filter (where subscription_number > 1) as returning_subscribers,
  sum(amount) as total_revenue,
  round(avg(amount), 2) as avg_amount,
  round(sum(amount) / count(distinct user_id), 2) as revenue_per_user
FROM subscription_events
GROUP BY plan_id
ORDER BY total_revenue desc;
```

### 客戶生命週期價值 (LTV) 估算
```sql
WITH user_subscriptions AS (
  SELECT 
    user_id,
    count(*) as subscription_count,
    sum(value) as total_spent,
    min(created_at) as first_subscription,
    max(created_at) as last_subscription,
    extract(days from max(created_at) - min(created_at)) + 1 as lifecycle_days
  FROM public.events
  WHERE type = 'subscribe_succeeded'
    AND created_at >= now() - interval '12 months'
  GROUP BY user_id
)
SELECT 
  subscription_count,
  count(*) as users,
  round(avg(total_spent), 2) as avg_total_spent,
  round(avg(lifecycle_days), 1) as avg_lifecycle_days,
  round(avg(total_spent / nullif(lifecycle_days, 0) * 365), 2) as estimated_annual_ltv
FROM user_subscriptions
GROUP BY subscription_count
ORDER BY subscription_count;
```

## 6. A/B 測試分析

### A/B 測試結果（使用預建視圖）
```sql
SELECT * FROM public.ab_test_results
WHERE experiment_id = 'pricing_page_test'
ORDER BY variant;
```

### A/B 測試統計顯著性
```sql
WITH ab_stats AS (
  SELECT 
    meta->>'experiment_id' as experiment_id,
    meta->>'variant' as variant,
    count(*) filter (where type = 'experiment_exposure') as exposures,
    count(*) filter (where type = 'subscribe_succeeded') as conversions
  FROM public.events
  WHERE meta ? 'experiment_id'
    AND meta->>'experiment_id' = 'pricing_page_test'
    AND created_at >= now() - interval '30 days'
  GROUP BY 1, 2
),
control_stats AS (
  SELECT exposures as control_exposures, conversions as control_conversions
  FROM ab_stats WHERE variant = 'control'
),
variant_stats AS (
  SELECT 
    variant,
    exposures,
    conversions,
    round(conversions * 100.0 / exposures, 2) as conversion_rate
  FROM ab_stats 
  WHERE variant != 'control'
)
SELECT 
  vs.variant,
  vs.exposures,
  vs.conversions,
  vs.conversion_rate,
  cs.control_conversions * 100.0 / cs.control_exposures as control_rate,
  vs.conversion_rate - (cs.control_conversions * 100.0 / cs.control_exposures) as lift,
  
  -- 簡化的統計顯著性檢驗（Z-test）
  CASE 
    WHEN abs(vs.conversion_rate - (cs.control_conversions * 100.0 / cs.control_exposures)) > 2.0 
    THEN 'Significant'
    ELSE 'Not Significant'
  END as significance
FROM variant_stats vs
CROSS JOIN control_stats cs;
```

## 7. 實時監控

### 實時統計（使用預建視圖）
```sql
SELECT * FROM public.realtime_stats;
```

### 異常檢測
```sql
-- 檢測異常的事件量
WITH hourly_events AS (
  SELECT 
    date_trunc('hour', created_at) as hour,
    count(*) as event_count
  FROM public.events
  WHERE created_at >= now() - interval '24 hours'
  GROUP BY 1
),
event_stats AS (
  SELECT 
    avg(event_count) as avg_events,
    stddev(event_count) as stddev_events
  FROM hourly_events
)
SELECT 
  he.hour,
  he.event_count,
  es.avg_events,
  CASE 
    WHEN he.event_count > es.avg_events + 2 * es.stddev_events THEN 'HIGH'
    WHEN he.event_count < es.avg_events - 2 * es.stddev_events THEN 'LOW'
    ELSE 'NORMAL'
  END as anomaly_status
FROM hourly_events he
CROSS JOIN event_stats es
ORDER BY he.hour desc;
```

## 8. 用戶行為分析

### 用戶旅程分析
```sql
WITH user_journey AS (
  SELECT 
    user_id,
    type,
    created_at,
    lag(type) over (partition by user_id order by created_at) as prev_event,
    lead(type) over (partition by user_id order by created_at) as next_event
  FROM public.events
  WHERE user_id is not null
    AND created_at >= now() - interval '7 days'
)
SELECT 
  prev_event,
  type as current_event,
  next_event,
  count(*) as frequency,
  round(count(*) * 100.0 / sum(count(*)) over(), 2) as percentage
FROM user_journey
WHERE prev_event is not null AND next_event is not null
GROUP BY 1, 2, 3
HAVING count(*) > 10
ORDER BY frequency desc
LIMIT 20;
```

### 設備和瀏覽器分析
```sql
SELECT 
  CASE 
    WHEN meta->>'user_agent' ILIKE '%mobile%' OR meta->>'user_agent' ILIKE '%android%' THEN 'Mobile'
    WHEN meta->>'user_agent' ILIKE '%tablet%' OR meta->>'user_agent' ILIKE '%ipad%' THEN 'Tablet'
    ELSE 'Desktop'
  END as device_type,
  
  CASE 
    WHEN meta->>'user_agent' ILIKE '%chrome%' THEN 'Chrome'
    WHEN meta->>'user_agent' ILIKE '%firefox%' THEN 'Firefox'
    WHEN meta->>'user_agent' ILIKE '%safari%' THEN 'Safari'
    WHEN meta->>'user_agent' ILIKE '%edge%' THEN 'Edge'
    ELSE 'Other'
  END as browser,
  
  count(distinct user_id) as unique_users,
  count(*) as total_events,
  round(avg(case when type = 'play_start' then value end), 2) as avg_play_duration
FROM public.events
WHERE created_at >= now() - interval '7 days'
  AND user_id is not null
  AND meta ? 'user_agent'
GROUP BY 1, 2
ORDER BY unique_users desc;
```
