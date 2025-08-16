import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'
import { createECPayService } from '@/lib/ecpay'
import { rateLimit } from '@/lib/rate-limit'

interface CreatePaymentRequest {
  planId: string
  returnUrl?: string
  utmSource?: string
  utmMedium?: string
  utmCampaign?: string
}

export async function POST(request: NextRequest) {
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
    const body: CreatePaymentRequest = await request.json()
    const { planId, returnUrl, utmSource, utmMedium, utmCampaign } = body

    if (!planId) {
      return NextResponse.json(
        { error: 'Plan ID is required' },
        { status: 400 }
      )
    }

    // 獲取方案資訊
    const { data: plan, error: planError } = await supabase
      .from('plans')
      .select('*')
      .eq('id', planId)
      .single()

    if (planError || !plan) {
      return NextResponse.json(
        { error: 'Plan not found' },
        { status: 404 }
      )
    }

    // 檢查是否已有進行中的支付
    const { data: existingPayment } = await supabase
      .from('payment_intents')
      .select('id, status, created_at')
      .eq('user_id', user.id)
      .eq('plan_id', planId)
      .eq('provider', 'ecpay')
      .eq('status', 'pending')
      .gte('created_at', new Date(Date.now() - 30 * 60 * 1000).toISOString()) // 30分鐘內
      .single()

    if (existingPayment) {
      return NextResponse.json(
        { error: 'Payment already in progress' },
        { status: 409 }
      )
    }

    // 創建支付意圖
    const amountCents = Math.round(plan.price * 100)
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000) // 30分鐘後過期

    const { data: paymentIntent, error: paymentError } = await supabase
      .from('payment_intents')
      .insert({
        provider: 'ecpay',
        plan_id: planId,
        user_id: user.id,
        amount_cents: amountCents,
        currency: 'TWD',
        status: 'pending',
        expires_at: expiresAt.toISOString(),
        meta: {
          utm_source: utmSource,
          utm_medium: utmMedium,
          utm_campaign: utmCampaign,
          user_agent: request.headers.get('user-agent'),
          ip_address: request.headers.get('x-forwarded-for') || request.headers.get('x-real-ip'),
        }
      })
      .select()
      .single()

    if (paymentError) {
      console.error('Failed to create payment intent:', paymentError)
      return NextResponse.json(
        { error: 'Failed to create payment' },
        { status: 500 }
      )
    }

    // 初始化 ECPay 服務
    const ecpayService = createECPayService()

    // 生成交易編號
    const merchantTradeNo = `MAGE${paymentIntent.id}${Date.now().toString().slice(-6)}`

    // 創建 ECPay 訂單參數
    const orderParams = ecpayService.createOrderParams({
      merchantTradeNo,
      totalAmount: Math.round(plan.price), // ECPay 使用整數金額
      tradeDesc: `MAGE Guitar ${plan.name}`,
      itemName: `${plan.name} - ${plan.description || '吉他學習訂閱'}`,
      returnUrl: returnUrl || `${process.env.NEXT_PUBLIC_APP_URL}/payments/ecpay/return`,
      customField1: paymentIntent.id.toString(), // 存放 payment_intent_id
      customField2: user.id, // 存放 user_id
      customField3: planId, // 存放 plan_id
    })

    // 更新支付意圖，記錄 ECPay 交易編號
    await supabase
      .from('payment_intents')
      .update({
        external_id: merchantTradeNo,
        external_data: {
          ecpay_params: orderParams,
          created_at: new Date().toISOString()
        }
      })
      .eq('id', paymentIntent.id)

    // 記錄事件
    await supabase.from('events').insert({
      user_id: user.id,
      session_id: crypto.randomUUID(),
      type: 'subscribe_started',
      value: plan.price,
      meta: {
        plan_id: planId,
        provider: 'ecpay',
        payment_intent_id: paymentIntent.id,
        merchant_trade_no: merchantTradeNo,
        utm_source: utmSource,
        utm_medium: utmMedium,
        utm_campaign: utmCampaign,
      }
    })

    return NextResponse.json({
      success: true,
      paymentIntentId: paymentIntent.id,
      merchantTradeNo,
      paymentUrl: ecpayService.getPaymentUrl(),
      formParams: orderParams,
      expiresAt: expiresAt.toISOString(),
    })

  } catch (error) {
    console.error('ECPay create payment error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}
