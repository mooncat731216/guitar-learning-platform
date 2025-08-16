import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'

// 獲取用戶推薦資訊
export async function GET(request: NextRequest) {
  try {
    const { data: { user } } = await supabase.auth.getUser()
    
    if (!user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      )
    }

    // 獲取或創建推薦碼
    let { data: referralCode } = await supabase
      .from('referral_codes')
      .select('*')
      .eq('user_id', user.id)
      .single()

    if (!referralCode) {
      // 生成新的推薦碼
      const { data: generatedCode, error: codeError } = await supabase
        .rpc('generate_referral_code', { p_user_id: user.id })

      if (codeError) {
        throw codeError
      }

      const { data: newReferralCode, error: insertError } = await supabase
        .from('referral_codes')
        .insert({
          user_id: user.id,
          code: generatedCode,
        })
        .select()
        .single()

      if (insertError) {
        throw insertError
      }

      referralCode = newReferralCode
    }

    // 獲取推薦統計
    const { data: referralStats } = await supabase
      .from('user_referrals')
      .select('*')
      .eq('referrer_id', user.id)

    const { data: visitStats } = await supabase
      .from('referral_visits')
      .select('created_at')
      .eq('ref_code', referralCode.code)
      .gte('created_at', new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString())

    const referralUrl = `${process.env.NEXT_PUBLIC_APP_URL}/r/${referralCode.code}`

    return NextResponse.json({
      code: referralCode.code,
      referralUrl,
      stats: {
        totalReferrals: referralStats?.length || 0,
        rewardedReferrals: referralStats?.filter(r => r.rewarded).length || 0,
        monthlyVisits: visitStats?.length || 0,
        totalRewards: referralStats?.reduce((sum, r) => sum + (r.reward_amount || 0), 0) || 0,
      },
      referrals: referralStats || [],
    })

  } catch (error) {
    console.error('Referral fetch error:', error)
    return NextResponse.json(
      { error: 'Failed to fetch referral data' },
      { status: 500 }
    )
  }
}

// 處理推薦獎勵
export async function POST(request: NextRequest) {
  try {
    const { action, refereeId, referrerCode } = await request.json()

    if (action === 'process_referral') {
      const { data: { user } } = await supabase.auth.getUser()
      
      if (!user) {
        return NextResponse.json(
          { error: 'Unauthorized' },
          { status: 401 }
        )
      }

      // 獲取推薦者資訊
      const { data: referralCode } = await supabase
        .from('referral_codes')
        .select('user_id')
        .eq('code', referrerCode)
        .eq('is_active', true)
        .single()

      if (!referralCode) {
        return NextResponse.json(
          { error: 'Invalid referral code' },
          { status: 400 }
        )
      }

      // 檢查是否已經有推薦記錄
      const { data: existingReferral } = await supabase
        .from('user_referrals')
        .select('*')
        .eq('referrer_id', referralCode.user_id)
        .eq('referee_id', user.id)
        .single()

      if (existingReferral) {
        return NextResponse.json(
          { error: 'Referral already exists' },
          { status: 409 }
        )
      }

      // 反濫用檢查（簡化版本）
      const userAgent = request.headers.get('user-agent') || ''
      const ipAddress = request.headers.get('x-forwarded-for') || 
                       request.headers.get('x-real-ip') || 
                       'unknown'

      // 檢查同 IP 是否有過多推薦
      const ipHash = Buffer.from(ipAddress).toString('base64').slice(0, 16)
      const { data: recentReferrals } = await supabase
        .from('referral_visits')
        .select('*')
        .eq('ip_hash', ipHash)
        .gte('created_at', new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString())

      if (recentReferrals && recentReferrals.length > 5) {
        return NextResponse.json(
          { error: 'Too many referrals from this IP' },
          { status: 429 }
        )
      }

      // 創建推薦記錄
      const { data: newReferral, error: referralError } = await supabase
        .from('user_referrals')
        .insert({
          referrer_id: referralCode.user_id,
          referee_id: user.id,
          rewarded: false, // 將在首次訂閱時設為 true
        })
        .select()
        .single()

      if (referralError) {
        throw referralError
      }

      return NextResponse.json({
        success: true,
        referral: newReferral,
      })
    }

    return NextResponse.json(
      { error: 'Invalid action' },
      { status: 400 }
    )

  } catch (error) {
    console.error('Referral processing error:', error)
    return NextResponse.json(
      { error: 'Failed to process referral' },
      { status: 500 }
    )
  }
}
