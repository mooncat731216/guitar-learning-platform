import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'
import { rateLimit } from '@/lib/rate-limit'

interface PushSubscriptionRequest {
  endpoint: string
  keys: {
    p256dh: string
    auth: string
  }
  userAgent?: string
  platform?: string
}

export async function POST(request: NextRequest) {
  try {
    // Rate limiting
    const rateLimitResult = await rateLimit(request, 5, '1m')
    if (!rateLimitResult.success) {
      return NextResponse.json(
        { error: 'Too many requests' },
        { status: 429 }
      )
    }

    // 驗證用戶登入
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      )
    }

    // 解析請求
    const body: PushSubscriptionRequest = await request.json()
    const { endpoint, keys, userAgent, platform } = body

    if (!endpoint || !keys?.p256dh || !keys?.auth) {
      return NextResponse.json(
        { error: 'Missing required subscription data' },
        { status: 400 }
      )
    }

    // 檢查是否已存在相同的訂閱
    const { data: existingSubscription } = await supabase
      .from('push_subscriptions')
      .select('id, is_active')
      .eq('endpoint', endpoint)
      .single()

    if (existingSubscription) {
      // 更新現有訂閱
      const { error: updateError } = await supabase
        .from('push_subscriptions')
        .update({
          user_id: user.id,
          p256dh: keys.p256dh,
          auth: keys.auth,
          user_agent: userAgent,
          platform: platform || 'web',
          is_active: true,
          last_used_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .eq('id', existingSubscription.id)

      if (updateError) {
        console.error('Failed to update push subscription:', updateError)
        return NextResponse.json(
          { error: 'Failed to update subscription' },
          { status: 500 }
        )
      }

      console.log('Push subscription updated for user:', user.id)
    } else {
      // 創建新訂閱
      const { error: insertError } = await supabase
        .from('push_subscriptions')
        .insert({
          user_id: user.id,
          endpoint,
          p256dh: keys.p256dh,
          auth: keys.auth,
          user_agent: userAgent,
          platform: platform || 'web',
          is_active: true
        })

      if (insertError) {
        console.error('Failed to create push subscription:', insertError)
        return NextResponse.json(
          { error: 'Failed to create subscription' },
          { status: 500 }
        )
      }

      console.log('Push subscription created for user:', user.id)
    }

    // 確保用戶有推播偏好設定
    const { data: preferences } = await supabase
      .from('user_push_preferences')
      .select('id')
      .eq('user_id', user.id)
      .single()

    if (!preferences) {
      await supabase
        .from('user_push_preferences')
        .insert({
          user_id: user.id,
          push_enabled: true,
          learning_reminders: true,
          teacher_feedback: true,
          new_content: true,
          system_notifications: true,
          marketing: false
        })
    }

    // 追蹤訂閱事件
    await supabase.from('events').insert({
      user_id: user.id,
      session_id: crypto.randomUUID(),
      type: 'push_subscribed',
      meta: {
        endpoint: endpoint.substring(0, 50) + '...', // 只記錄部分 endpoint
        platform: platform || 'web',
        user_agent: userAgent
      }
    })

    return NextResponse.json({
      success: true,
      message: 'Push subscription created successfully'
    })

  } catch (error) {
    console.error('Push subscribe error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

// 取消訂閱
export async function DELETE(request: NextRequest) {
  try {
    // Rate limiting
    const rateLimitResult = await rateLimit(request, 5, '1m')
    if (!rateLimitResult.success) {
      return NextResponse.json(
        { error: 'Too many requests' },
        { status: 429 }
      )
    }

    // 驗證用戶登入
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      )
    }

    const { searchParams } = new URL(request.url)
    const endpoint = searchParams.get('endpoint')

    if (!endpoint) {
      return NextResponse.json(
        { error: 'Missing endpoint parameter' },
        { status: 400 }
      )
    }

    // 停用訂閱
    const { error } = await supabase
      .from('push_subscriptions')
      .update({
        is_active: false,
        updated_at: new Date().toISOString()
      })
      .eq('user_id', user.id)
      .eq('endpoint', endpoint)

    if (error) {
      console.error('Failed to unsubscribe push:', error)
      return NextResponse.json(
        { error: 'Failed to unsubscribe' },
        { status: 500 }
      )
    }

    // 追蹤取消訂閱事件
    await supabase.from('events').insert({
      user_id: user.id,
      session_id: crypto.randomUUID(),
      type: 'push_unsubscribed',
      meta: {
        endpoint: endpoint.substring(0, 50) + '...'
      }
    })

    return NextResponse.json({
      success: true,
      message: 'Push subscription cancelled successfully'
    })

  } catch (error) {
    console.error('Push unsubscribe error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

// 獲取訂閱狀態
export async function GET(request: NextRequest) {
  try {
    // 驗證用戶登入
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      )
    }

    // 獲取用戶的推播訂閱
    const { data: subscriptions, error } = await supabase
      .from('push_subscriptions')
      .select('id, endpoint, platform, created_at, last_used_at, is_active')
      .eq('user_id', user.id)
      .eq('is_active', true)

    if (error) {
      console.error('Failed to get push subscriptions:', error)
      return NextResponse.json(
        { error: 'Failed to get subscriptions' },
        { status: 500 }
      )
    }

    // 獲取推播偏好
    const { data: preferences } = await supabase
      .from('user_push_preferences')
      .select('*')
      .eq('user_id', user.id)
      .single()

    return NextResponse.json({
      subscriptions: subscriptions || [],
      preferences: preferences || {
        push_enabled: true,
        learning_reminders: true,
        teacher_feedback: true,
        new_content: true,
        system_notifications: true,
        marketing: false
      }
    })

  } catch (error) {
    console.error('Get push subscriptions error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}
