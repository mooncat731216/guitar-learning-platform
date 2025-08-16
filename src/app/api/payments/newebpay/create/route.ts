import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'
import { createNewebPayService } from '@/lib/newebpay'
import { rateLimit } from '@/lib/rate-limit'

interface CreatePaymentRequest {
  planId: string
  paymentMethods?: string[]
  email?: string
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
    const { planId, paymentMethods, email, returnUrl, utmSource, utmMedium, utmCampaign } = body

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

    // 獲取用戶資訊
    const { data: profile } = await supabase
      .from('profiles')
      .select('email')
      .eq('id', user.id)
      .single()

    // 檢查是否已有進行中的支付
    const { data: existingPayment } = await supabase
      .from('payment_intents')
      .select('id, status, created_at')
      .eq('user_id', user.id)
      .eq('plan_id', planId)
      .eq('provider', 'newebpay')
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
        provider: 'newebpay',
        plan_id: planId,
        user_id: user.id,
        amount_cents: amountCents,
        currency: 'TWD',
        status: 'pending',
        expires_at: expiresAt.toISOString(),
        meta: {
          payment_methods: paymentMethods,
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

    // 初始化 NewebPay 服務
    const newebpayService = createNewebPayService()

    // 生成交易編號
    const merchantOrderNo = `MAGE${paymentIntent.id}${Date.now().toString().slice(-6)}`

    // 設定付款方式
    const paymentConfig = {
      credit: paymentMethods?.includes('credit') ? 1 : 0,
      webATM: paymentMethods?.includes('webatm') ? 1 : 0,
      vacc: paymentMethods?.includes('vacc') ? 1 : 0,
      cvs: paymentMethods?.includes('cvs') ? 1 : 0,
      barcode: paymentMethods?.includes('barcode') ? 1 : 0,
      linePay: paymentMethods?.includes('linepay') ? 1 : 0,
      unionPay: paymentMethods?.includes('unionpay') ? 1 : 0,
    }

    // 如果沒有指定付款方式，預設啟用所有方式
    if (!paymentMethods || paymentMethods.length === 0) {
      paymentConfig.credit = 1
      paymentConfig.webATM = 1
      paymentConfig.vacc = 1
      paymentConfig.cvs = 1
    }

    // 創建 NewebPay 訂單參數
    const orderParams = newebpayService.createOrderParams({
      merchantOrderNo,
      amt: Math.round(plan.price), // NewebPay 使用整數金額
      itemDesc: `MAGE Guitar ${plan.name}`,
      email: email || profile?.email || user.email || '',
      orderComment: `用戶ID: ${user.id}, 方案: ${plan.name}`,
      ...paymentConfig,
    })

    // 更新支付意圖，記錄 NewebPay 交易編號
    await supabase
      .from('payment_intents')
      .update({
        external_id: merchantOrderNo,
        external_data: {
          newebpay_params: orderParams,
          payment_methods: paymentConfig,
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
        provider: 'newebpay',
        payment_intent_id: paymentIntent.id,
        merchant_order_no: merchantOrderNo,
        payment_methods: paymentMethods,
        utm_source: utmSource,
        utm_medium: utmMedium,
        utm_campaign: utmCampaign,
      }
    })

    return NextResponse.json({
      success: true,
      paymentIntentId: paymentIntent.id,
      merchantOrderNo,
      paymentUrl: newebpayService.getPaymentUrl(),
      formParams: orderParams,
      expiresAt: expiresAt.toISOString(),
    })

  } catch (error) {
    console.error('NewebPay create payment error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}
