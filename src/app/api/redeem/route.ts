import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'
import { createClient } from '@supabase/supabase-js'

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

// 兌換序號
export async function POST(request: NextRequest) {
  try {
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const { code } = body

    if (!code || typeof code !== 'string') {
      return NextResponse.json({ error: 'Invalid code format' }, { status: 400 })
    }

    // 清理和標準化序號
    const cleanCode = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '')
    
    if (cleanCode.length < 6) {
      return NextResponse.json({ error: 'Code too short' }, { status: 400 })
    }

    // 獲取客戶端 IP 和 User Agent
    const forwarded = request.headers.get('x-forwarded-for')
    const ip = forwarded ? forwarded.split(',')[0] : request.headers.get('x-real-ip')
    const userAgent = request.headers.get('user-agent')

    // 調用兌換函數
    const { data: result, error } = await supabaseAdmin.rpc('redeem_code', {
      p_code: cleanCode,
      p_user_id: user.id,
      p_ip_address: ip,
      p_user_agent: userAgent
    })

    if (error) {
      console.error('Redeem code error:', error)
      return NextResponse.json({ error: 'Redemption failed' }, { status: 500 })
    }

    if (!result.success) {
      return NextResponse.json({
        success: false,
        error: result.error || 'Redemption failed'
      }, { status: 400 })
    }

    // 追蹤成功兌換事件
    await supabaseAdmin
      .from('events')
      .insert({
        user_id: user.id,
        type: 'code_redeemed',
        metadata: {
          code: cleanCode,
          granted_access: result.granted_access,
          redemption_id: result.redemption_id
        }
      })

    return NextResponse.json({
      success: true,
      message: result.message,
      granted_access: result.granted_access,
      redemption_id: result.redemption_id
    })

  } catch (error) {
    console.error('Redeem API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

// 驗證序號（不實際兌換）
export async function GET(request: NextRequest) {
  try {
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { searchParams } = new URL(request.url)
    const code = searchParams.get('code')

    if (!code) {
      return NextResponse.json({ error: 'Code parameter required' }, { status: 400 })
    }

    const cleanCode = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '')

    // 調用驗證函數
    const { data: result, error } = await supabaseAdmin.rpc('validate_redeem_code', {
      p_code: cleanCode,
      p_user_id: user.id
    })

    if (error) {
      console.error('Validate code error:', error)
      return NextResponse.json({ error: 'Validation failed' }, { status: 500 })
    }

    // 如果有效，獲取額外資訊
    let additionalInfo = {}
    if (result.valid) {
      switch (result.type) {
        case 'bundle':
          const { data: bundle } = await supabaseAdmin
            .from('bundle_details')
            .select('title, description, course_count, price_cents, currency')
            .eq('id', parseInt(result.target_id))
            .single()
          
          if (bundle) {
            additionalInfo = {
              bundle_title: bundle.title,
              bundle_description: bundle.description,
              bundle_course_count: bundle.course_count,
              bundle_value: bundle.price_cents
            }
          }
          break

        case 'course':
          const { data: course } = await supabaseAdmin
            .from('courses')
            .select('title, description, price_cents, difficulty_level')
            .eq('id', parseInt(result.target_id))
            .single()
          
          if (course) {
            additionalInfo = {
              course_title: course.title,
              course_description: course.description,
              course_value: course.price_cents,
              course_difficulty: course.difficulty_level
            }
          }
          break

        case 'plan':
          const { data: plan } = await supabaseAdmin
            .from('plans')
            .select('name, description, price_cents, duration_months')
            .eq('id', result.target_id)
            .single()
          
          if (plan) {
            additionalInfo = {
              plan_name: plan.name,
              plan_description: plan.description,
              plan_value: plan.price_cents,
              plan_duration: plan.duration_months
            }
          }
          break
      }
    }

    return NextResponse.json({
      ...result,
      ...additionalInfo
    })

  } catch (error) {
    console.error('Validate API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}
