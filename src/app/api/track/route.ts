import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'
import { rateLimit } from '@/lib/rate-limit'

// 事件類型白名單
const ALLOWED_EVENT_TYPES = [
  'page_view',
  'signup_started',
  'signup_completed',
  'login_completed',
  'play_start',
  'play_pause',
  'play_resume',
  'play_seek',
  'play_complete',
  'lesson_started',
  'lesson_completed',
  'course_started',
  'course_completed',
  'subscribe_started',
  'subscribe_succeeded',
  'subscribe_cancelled',
  'submission_created',
  'submission_approved',
  'like_added',
  'like_removed',
  'comment_added',
  'achievement_earned',
  'bookmark_added',
  'bookmark_removed',
  'task_completed',
  'search_performed',
  'share_clicked',
  'referral_clicked',
  'experiment_exposure',
  'download_started',
  'error_occurred'
]

interface EventData {
  type: string
  courseId?: number
  lessonId?: number
  submissionId?: number
  value?: number
  meta?: Record<string, any>
}

interface TrackRequest {
  events: EventData[]
}

export async function POST(request: NextRequest) {
  try {
    // Rate limiting - 每分鐘最多 60 個事件
    const rateLimitResult = await rateLimit(request, 60, '1m')
    if (!rateLimitResult.success) {
      return NextResponse.json(
        { error: 'Rate limit exceeded' },
        { status: 429 }
      )
    }

    // 解析請求體
    let body: TrackRequest
    try {
      body = await request.json()
    } catch (error) {
      return NextResponse.json(
        { error: 'Invalid JSON' },
        { status: 400 }
      )
    }

    // 驗證請求格式
    if (!body.events || !Array.isArray(body.events)) {
      return NextResponse.json(
        { error: 'Events array is required' },
        { status: 400 }
      )
    }

    if (body.events.length === 0) {
      return NextResponse.json({ success: true, processed: 0 })
    }

    if (body.events.length > 50) {
      return NextResponse.json(
        { error: 'Too many events in single request (max 50)' },
        { status: 400 }
      )
    }

    // 獲取用戶資訊
    const { data: { user } } = await supabase.auth.getUser()
    
    // 獲取 IP 和 User Agent
    const forwarded = request.headers.get('x-forwarded-for')
    const realIp = request.headers.get('x-real-ip')
    const ipAddress = forwarded?.split(',')[0] || realIp || 'unknown'
    const userAgent = request.headers.get('user-agent') || 'unknown'
    
    // 生成 IP 哈希
    const ipHash = await hashString(ipAddress)

    // 處理事件
    const processedEvents: any[] = []
    const now = new Date()
    
    for (const event of body.events) {
      // 驗證事件類型
      if (!event.type || !ALLOWED_EVENT_TYPES.includes(event.type)) {
        console.warn('Invalid event type:', event.type)
        continue
      }

      // 驗證會話 ID
      const sessionId = event.meta?.session_id
      if (!sessionId || typeof sessionId !== 'string') {
        console.warn('Missing or invalid session_id')
        continue
      }

      // 清理和驗證數據
      const cleanEvent = {
        user_id: user?.id || null,
        session_id: sessionId,
        type: event.type,
        course_id: validateId(event.courseId),
        lesson_id: validateId(event.lessonId),
        submission_id: validateId(event.submissionId),
        value: validateNumber(event.value),
        meta: sanitizeMeta(event.meta || {}),
        ip_hash: ipHash,
        user_agent: userAgent.substring(0, 500), // 限制長度
        created_at: now.toISOString()
      }

      processedEvents.push(cleanEvent)
    }

    if (processedEvents.length === 0) {
      return NextResponse.json({ success: true, processed: 0 })
    }

    // 去重邏輯：同 session_id + type + course_id + lesson_id + 5秒時間窗口
    const deduplicatedEvents = await deduplicateEvents(processedEvents)

    // 批量插入事件
    const { error: insertError } = await supabase
      .from('events')
      .insert(deduplicatedEvents)

    if (insertError) {
      console.error('Failed to insert events:', insertError)
      return NextResponse.json(
        { error: 'Failed to save events' },
        { status: 500 }
      )
    }

    // 記錄成功
    console.log(`Processed ${deduplicatedEvents.length} events from ${ipAddress}`)

    return NextResponse.json({
      success: true,
      processed: deduplicatedEvents.length,
      deduplicated: processedEvents.length - deduplicatedEvents.length
    })

  } catch (error) {
    console.error('Track API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

// 工具函數

async function hashString(input: string): Promise<string> {
  const encoder = new TextEncoder()
  const data = encoder.encode(input)
  const hashBuffer = await crypto.subtle.digest('SHA-256', data)
  const hashArray = Array.from(new Uint8Array(hashBuffer))
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('').substring(0, 16)
}

function validateId(id: any): number | null {
  if (typeof id === 'number' && id > 0 && Number.isInteger(id)) {
    return id
  }
  return null
}

function validateNumber(value: any): number | null {
  if (typeof value === 'number' && !isNaN(value) && isFinite(value)) {
    return value
  }
  return null
}

function sanitizeMeta(meta: Record<string, any>): Record<string, any> {
  const sanitized: Record<string, any> = {}
  const allowedKeys = [
    'session_id', 'timestamp', 'path', 'referrer', 'url', 'search', 'hash',
    'screen_width', 'screen_height', 'viewport_width', 'viewport_height',
    'language', 'timezone', 'user_agent',
    'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term',
    'experiment_id', 'variant', 'plan_id', 'currency', 'platform',
    'query', 'from_time', 'to_time', 'error', 'context'
  ]

  for (const [key, value] of Object.entries(meta)) {
    if (allowedKeys.includes(key)) {
      // 限制字符串長度
      if (typeof value === 'string') {
        sanitized[key] = value.substring(0, 500)
      } else if (typeof value === 'number' && isFinite(value)) {
        sanitized[key] = value
      } else if (typeof value === 'boolean') {
        sanitized[key] = value
      } else if (value === null || value === undefined) {
        // 跳過 null/undefined
        continue
      } else {
        // 其他類型轉為字符串
        sanitized[key] = String(value).substring(0, 500)
      }
    }
  }

  return sanitized
}

async function deduplicateEvents(events: any[]): Promise<any[]> {
  if (events.length === 0) return events

  // 構建去重查詢
  const dedupeConditions = events.map(event => {
    const timeWindow = new Date(Date.now() - 5000) // 5秒前
    return {
      session_id: event.session_id,
      type: event.type,
      course_id: event.course_id,
      lesson_id: event.lesson_id,
      created_at_after: timeWindow.toISOString()
    }
  })

  // 查詢最近的重複事件
  const duplicateChecks = await Promise.all(
    dedupeConditions.map(async (condition) => {
      const { data } = await supabase
        .from('events')
        .select('id')
        .eq('session_id', condition.session_id)
        .eq('type', condition.type)
        .eq('course_id', condition.course_id)
        .eq('lesson_id', condition.lesson_id)
        .gte('created_at', condition.created_at_after)
        .limit(1)

      return data && data.length > 0
    })
  )

  // 過濾掉重複事件
  const uniqueEvents = events.filter((_, index) => !duplicateChecks[index])

  return uniqueEvents
}

// 處理 OPTIONS 請求（CORS）
export async function OPTIONS(request: NextRequest) {
  return new NextResponse(null, {
    status: 200,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Max-Age': '86400',
    },
  })
}
