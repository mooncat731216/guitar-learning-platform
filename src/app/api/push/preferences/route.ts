import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'
import { rateLimit } from '@/lib/rate-limit'

interface PushPreferencesRequest {
  pushEnabled?: boolean
  quietHoursStart?: string
  quietHoursEnd?: string
  timezone?: string
  learningReminders?: boolean
  teacherFeedback?: boolean
  newContent?: boolean
  systemNotifications?: boolean
  marketing?: boolean
  maxDailyNotifications?: number
}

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

    // 獲取用戶推播偏好
    const { data: preferences, error } = await supabase
      .from('user_push_preferences')
      .select('*')
      .eq('user_id', user.id)
      .single()

    if (error && error.code !== 'PGRST116') { // PGRST116 = no rows returned
      console.error('Failed to get push preferences:', error)
      return NextResponse.json(
        { error: 'Failed to get preferences' },
        { status: 500 }
      )
    }

    // 如果沒有偏好設定，返回預設值
    const defaultPreferences = {
      pushEnabled: true,
      quietHoursStart: null,
      quietHoursEnd: null,
      timezone: 'Asia/Taipei',
      learningReminders: true,
      teacherFeedback: true,
      newContent: true,
      systemNotifications: true,
      marketing: false,
      maxDailyNotifications: 5
    }

    return NextResponse.json({
      preferences: preferences || defaultPreferences
    })

  } catch (error) {
    console.error('Get push preferences error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

export async function PUT(request: NextRequest) {
  try {
    // Rate limiting
    const rateLimitResult = await rateLimit(request, 10, '1m')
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
    const body: PushPreferencesRequest = await request.json()
    const {
      pushEnabled,
      quietHoursStart,
      quietHoursEnd,
      timezone,
      learningReminders,
      teacherFeedback,
      newContent,
      systemNotifications,
      marketing,
      maxDailyNotifications
    } = body

    // 驗證資料
    if (maxDailyNotifications !== undefined && (maxDailyNotifications < 0 || maxDailyNotifications > 50)) {
      return NextResponse.json(
        { error: 'maxDailyNotifications must be between 0 and 50' },
        { status: 400 }
      )
    }

    if (quietHoursStart && !/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/.test(quietHoursStart)) {
      return NextResponse.json(
        { error: 'Invalid quietHoursStart format (HH:MM)' },
        { status: 400 }
      )
    }

    if (quietHoursEnd && !/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/.test(quietHoursEnd)) {
      return NextResponse.json(
        { error: 'Invalid quietHoursEnd format (HH:MM)' },
        { status: 400 }
      )
    }

    // 準備更新資料
    const updateData: any = {
      user_id: user.id,
      updated_at: new Date().toISOString()
    }

    if (pushEnabled !== undefined) updateData.push_enabled = pushEnabled
    if (quietHoursStart !== undefined) updateData.quiet_hours_start = quietHoursStart
    if (quietHoursEnd !== undefined) updateData.quiet_hours_end = quietHoursEnd
    if (timezone !== undefined) updateData.timezone = timezone
    if (learningReminders !== undefined) updateData.learning_reminders = learningReminders
    if (teacherFeedback !== undefined) updateData.teacher_feedback = teacherFeedback
    if (newContent !== undefined) updateData.new_content = newContent
    if (systemNotifications !== undefined) updateData.system_notifications = systemNotifications
    if (marketing !== undefined) updateData.marketing = marketing
    if (maxDailyNotifications !== undefined) updateData.max_daily_notifications = maxDailyNotifications

    // 嘗試更新現有記錄
    const { data: existingPreferences } = await supabase
      .from('user_push_preferences')
      .select('id')
      .eq('user_id', user.id)
      .single()

    let result
    if (existingPreferences) {
      // 更新現有記錄
      result = await supabase
        .from('user_push_preferences')
        .update(updateData)
        .eq('user_id', user.id)
        .select()
        .single()
    } else {
      // 創建新記錄
      result = await supabase
        .from('user_push_preferences')
        .insert({
          ...updateData,
          created_at: new Date().toISOString()
        })
        .select()
        .single()
    }

    if (result.error) {
      console.error('Failed to update push preferences:', result.error)
      return NextResponse.json(
        { error: 'Failed to update preferences' },
        { status: 500 }
      )
    }

    // 如果用戶關閉了推播，停用所有訂閱
    if (pushEnabled === false) {
      await supabase
        .from('push_subscriptions')
        .update({ 
          is_active: false,
          updated_at: new Date().toISOString()
        })
        .eq('user_id', user.id)
    }

    // 追蹤偏好更新事件
    await supabase.from('events').insert({
      user_id: user.id,
      session_id: crypto.randomUUID(),
      type: 'push_preferences_updated',
      meta: {
        push_enabled: pushEnabled,
        categories_enabled: {
          learning_reminders: learningReminders,
          teacher_feedback: teacherFeedback,
          new_content: newContent,
          system_notifications: systemNotifications,
          marketing: marketing
        }
      }
    })

    return NextResponse.json({
      success: true,
      preferences: result.data
    })

  } catch (error) {
    console.error('Update push preferences error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

// 獲取推播統計
export async function POST(request: NextRequest) {
  try {
    // 驗證用戶登入
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      )
    }

    const { action } = await request.json()

    if (action === 'get_stats') {
      // 獲取用戶的推播統計
      const { data: stats, error } = await supabase
        .from('push_notifications')
        .select('status, category, created_at')
        .eq('user_id', user.id)
        .gte('created_at', new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString()) // 過去30天

      if (error) {
        console.error('Failed to get push stats:', error)
        return NextResponse.json(
          { error: 'Failed to get statistics' },
          { status: 500 }
        )
      }

      // 統計資料
      const totalSent = stats?.filter(s => s.status === 'sent').length || 0
      const totalClicked = stats?.filter(s => s.status === 'clicked').length || 0
      const clickRate = totalSent > 0 ? (totalClicked / totalSent * 100).toFixed(1) : '0'

      const categoryStats = stats?.reduce((acc, stat) => {
        if (!acc[stat.category]) {
          acc[stat.category] = { sent: 0, clicked: 0 }
        }
        if (stat.status === 'sent') acc[stat.category].sent++
        if (stat.status === 'clicked') acc[stat.category].clicked++
        return acc
      }, {} as Record<string, { sent: number, clicked: number }>) || {}

      return NextResponse.json({
        stats: {
          totalSent,
          totalClicked,
          clickRate: parseFloat(clickRate),
          categoryStats,
          period: '30 days'
        }
      })

    } else if (action === 'mark_clicked') {
      // 標記推播為已點擊
      const { notificationId } = await request.json()

      if (!notificationId) {
        return NextResponse.json(
          { error: 'notificationId is required' },
          { status: 400 }
        )
      }

      const { error } = await supabase
        .from('push_notifications')
        .update({
          status: 'clicked',
          clicked_at: new Date().toISOString()
        })
        .eq('id', notificationId)
        .eq('user_id', user.id)

      if (error) {
        console.error('Failed to mark notification as clicked:', error)
        return NextResponse.json(
          { error: 'Failed to update notification' },
          { status: 500 }
        )
      }

      return NextResponse.json({ success: true })

    } else if (action === 'mark_dismissed') {
      // 標記推播為已關閉
      const { notificationId } = await request.json()

      if (!notificationId) {
        return NextResponse.json(
          { error: 'notificationId is required' },
          { status: 400 }
        )
      }

      const { error } = await supabase
        .from('push_notifications')
        .update({
          status: 'dismissed',
          dismissed_at: new Date().toISOString()
        })
        .eq('id', notificationId)
        .eq('user_id', user.id)

      if (error) {
        console.error('Failed to mark notification as dismissed:', error)
        return NextResponse.json(
          { error: 'Failed to update notification' },
          { status: 500 }
        )
      }

      return NextResponse.json({ success: true })

    } else {
      return NextResponse.json(
        { error: 'Invalid action' },
        { status: 400 }
      )
    }

  } catch (error) {
    console.error('Push preferences POST error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}
