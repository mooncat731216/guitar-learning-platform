import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'
import webpush from 'web-push'

// 設定 VAPID
webpush.setVapidDetails(
  process.env.VAPID_SUBJECT || 'mailto:admin@mage-guitar.com',
  process.env.VAPID_PUBLIC_KEY || '',
  process.env.VAPID_PRIVATE_KEY || ''
)

interface SendPushRequest {
  userId?: string
  userIds?: string[]
  title: string
  body: string
  icon?: string
  image?: string
  badge?: string
  data?: any
  tag?: string
  requireInteraction?: boolean
  silent?: boolean
  vibrate?: number[]
  actions?: Array<{
    action: string
    title: string
    icon?: string
  }>
  category?: string
  templateId?: string
  templateData?: any
}

export async function POST(request: NextRequest) {
  try {
    // 驗證 Service Role 權限
    const authHeader = request.headers.get('authorization')
    if (!authHeader?.startsWith('Bearer ')) {
      return NextResponse.json(
        { error: 'Missing authorization header' },
        { status: 401 }
      )
    }

    const token = authHeader.substring(7)
    if (token !== process.env.SUPABASE_SERVICE_ROLE_KEY) {
      return NextResponse.json(
        { error: 'Invalid authorization token' },
        { status: 401 }
      )
    }

    // 解析請求
    const body: SendPushRequest = await request.json()
    const { 
      userId, 
      userIds, 
      title, 
      body: messageBody, 
      icon, 
      image, 
      badge,
      data = {}, 
      tag, 
      requireInteraction = false,
      silent = false,
      vibrate,
      actions = [],
      category = 'system_notifications',
      templateId,
      templateData = {}
    } = body

    if (!title || !messageBody) {
      return NextResponse.json(
        { error: 'Title and body are required' },
        { status: 400 }
      )
    }

    let targetUserIds: string[] = []

    if (userId) {
      targetUserIds = [userId]
    } else if (userIds && userIds.length > 0) {
      targetUserIds = userIds
    } else {
      return NextResponse.json(
        { error: 'userId or userIds is required' },
        { status: 400 }
      )
    }

    const results = []

    for (const targetUserId of targetUserIds) {
      try {
        const result = await sendPushToUser({
          userId: targetUserId,
          title,
          body: messageBody,
          icon,
          image,
          badge,
          data,
          tag,
          requireInteraction,
          silent,
          vibrate,
          actions,
          category,
          templateId,
          templateData
        })
        results.push(result)
      } catch (error) {
        console.error(`Failed to send push to user ${targetUserId}:`, error)
        results.push({
          userId: targetUserId,
          success: false,
          error: error.message
        })
      }
    }

    const successCount = results.filter(r => r.success).length
    const failureCount = results.length - successCount

    return NextResponse.json({
      success: true,
      results,
      summary: {
        total: results.length,
        successful: successCount,
        failed: failureCount
      }
    })

  } catch (error) {
    console.error('Push send error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

async function sendPushToUser(params: {
  userId: string
  title: string
  body: string
  icon?: string
  image?: string
  badge?: string
  data?: any
  tag?: string
  requireInteraction?: boolean
  silent?: boolean
  vibrate?: number[]
  actions?: Array<{
    action: string
    title: string
    icon?: string
  }>
  category?: string
  templateId?: string
  templateData?: any
}): Promise<{
  userId: string
  success: boolean
  sentCount?: number
  error?: string
}> {
  const {
    userId,
    title,
    body,
    icon = '/icons/icon-192x192.png',
    image,
    badge = '/icons/badge-72x72.png',
    data = {},
    tag,
    requireInteraction = false,
    silent = false,
    vibrate = [200, 100, 200],
    actions = [],
    category = 'system_notifications',
    templateId,
    templateData = {}
  } = params

  // 檢查用戶推播偏好
  const { data: canSend } = await supabase.rpc('check_user_push_preference', {
    p_user_id: userId,
    p_category: category
  })

  if (!canSend) {
    return {
      userId,
      success: false,
      error: 'User has disabled this type of notification'
    }
  }

  // 檢查每日推播限制
  const { data: withinLimit } = await supabase.rpc('check_daily_push_limit', {
    p_user_id: userId
  })

  if (!withinLimit) {
    return {
      userId,
      success: false,
      error: 'Daily notification limit exceeded'
    }
  }

  // 獲取用戶的推播訂閱
  const { data: subscriptions, error: subscriptionError } = await supabase
    .from('push_subscriptions')
    .select('id, endpoint, p256dh, auth')
    .eq('user_id', userId)
    .eq('is_active', true)

  if (subscriptionError) {
    throw new Error(`Failed to get subscriptions: ${subscriptionError.message}`)
  }

  if (!subscriptions || subscriptions.length === 0) {
    return {
      userId,
      success: false,
      error: 'No active push subscriptions found'
    }
  }

  // 準備推播內容
  const payload = {
    title,
    body,
    icon,
    image,
    badge,
    data: {
      ...data,
      url: data.url || '/',
      timestamp: Date.now()
    },
    tag,
    requireInteraction,
    silent,
    vibrate,
    actions
  }

  let sentCount = 0
  const errors = []

  // 發送到所有訂閱
  for (const subscription of subscriptions) {
    try {
      const pushSubscription = {
        endpoint: subscription.endpoint,
        keys: {
          p256dh: subscription.p256dh,
          auth: subscription.auth
        }
      }

      await webpush.sendNotification(
        pushSubscription,
        JSON.stringify(payload),
        {
          TTL: 24 * 60 * 60, // 24 小時
          urgency: silent ? 'low' : 'normal'
        }
      )

      sentCount++

      // 記錄推播通知
      await supabase
        .from('push_notifications')
        .insert({
          user_id: userId,
          subscription_id: subscription.id,
          title,
          body,
          icon,
          image,
          badge,
          data: payload.data,
          tag,
          require_interaction: requireInteraction,
          silent,
          vibrate,
          actions,
          status: 'sent',
          sent_at: new Date().toISOString(),
          category,
          source: templateId ? 'template' : 'manual'
        })

    } catch (error) {
      console.error(`Failed to send to subscription ${subscription.id}:`, error)
      errors.push(error.message)

      // 記錄失敗的推播
      await supabase
        .from('push_notifications')
        .insert({
          user_id: userId,
          subscription_id: subscription.id,
          title,
          body,
          icon,
          image,
          badge,
          data: payload.data,
          tag,
          require_interaction: requireInteraction,
          silent,
          vibrate,
          actions,
          status: 'failed',
          error_message: error.message,
          category,
          source: templateId ? 'template' : 'manual'
        })

      // 如果是訂閱無效，停用該訂閱
      if (error.statusCode === 410 || error.statusCode === 404) {
        await supabase
          .from('push_subscriptions')
          .update({ is_active: false })
          .eq('id', subscription.id)
      }
    }
  }

  return {
    userId,
    success: sentCount > 0,
    sentCount,
    error: errors.length > 0 ? errors.join('; ') : undefined
  }
}

// 測試推播端點
export async function GET(request: NextRequest) {
  try {
    // 驗證 Service Role 權限
    const authHeader = request.headers.get('authorization')
    if (!authHeader?.startsWith('Bearer ')) {
      return NextResponse.json(
        { error: 'Missing authorization header' },
        { status: 401 }
      )
    }

    const token = authHeader.substring(7)
    if (token !== process.env.SUPABASE_SERVICE_ROLE_KEY) {
      return NextResponse.json(
        { error: 'Invalid authorization token' },
        { status: 401 }
      )
    }

    const { searchParams } = new URL(request.url)
    const userId = searchParams.get('userId')

    if (!userId) {
      return NextResponse.json(
        { error: 'userId parameter is required' },
        { status: 400 }
      )
    }

    // 發送測試推播
    const result = await sendPushToUser({
      userId,
      title: '測試推播 🎸',
      body: '這是一個測試推播通知',
      category: 'system_notifications',
      data: {
        action: 'test',
        url: '/'
      }
    })

    return NextResponse.json(result)

  } catch (error) {
    console.error('Test push error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}
