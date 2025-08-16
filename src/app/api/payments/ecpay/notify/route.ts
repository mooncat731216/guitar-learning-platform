import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'
import { createECPayService } from '@/lib/ecpay'

// ECPay 允許的 IP 白名單（可選）
const ECPAY_IPS = [
  '211.20.145.202',
  '211.20.145.203',
  '211.20.145.204',
  '211.20.145.205',
  // 測試環境 IP
  '211.20.145.210',
]

export async function POST(request: NextRequest) {
  try {
    // IP 白名單檢查（可選，生產環境建議啟用）
    if (process.env.NODE_ENV === 'production') {
      const clientIP = request.headers.get('x-forwarded-for')?.split(',')[0] || 
                      request.headers.get('x-real-ip') || 
                      'unknown'
      
      if (!ECPAY_IPS.includes(clientIP)) {
        console.warn('Unauthorized IP for ECPay webhook:', clientIP)
        return new NextResponse('Unauthorized', { status: 401 })
      }
    }

    // 解析 ECPay 通知參數
    const formData = await request.formData()
    const params: Record<string, string> = {}
    
    for (const [key, value] of formData.entries()) {
      params[key] = value.toString()
    }

    console.log('ECPay notify received:', {
      merchantTradeNo: params.MerchantTradeNo,
      rtnCode: params.RtnCode,
      tradeNo: params.TradeNo,
      timestamp: new Date().toISOString()
    })

    // 記錄 webhook 到資料庫
    const { data: webhookRecord } = await supabase
      .from('payment_webhooks')
      .insert({
        provider: 'ecpay',
        event_type: 'payment_notification',
        payload: params,
        signature: params.CheckMacValue,
      })
      .select()
      .single()

    // 初始化 ECPay 服務
    const ecpayService = createECPayService()

    // 驗證 CheckMacValue
    const isValid = ecpayService.verifyCheckMacValue(params)
    if (!isValid) {
      console.error('Invalid CheckMacValue from ECPay notify:', params)
      
      // 更新 webhook 記錄
      await supabase
        .from('payment_webhooks')
        .update({
          processed: false,
          error_message: 'Invalid CheckMacValue'
        })
        .eq('id', webhookRecord.id)

      return new NextResponse('0|Invalid signature', { status: 400 })
    }

    // 解析回傳資料
    const response = ecpayService.parseResponse(params)
    const isSuccess = ecpayService.isTransactionSuccess(response)

    // 從 CustomField1 獲取 payment_intent_id
    const paymentIntentId = params.CustomField1
    if (!paymentIntentId) {
      console.error('Missing payment_intent_id in ECPay notify')
      
      await supabase
        .from('payment_webhooks')
        .update({
          processed: false,
          error_message: 'Missing payment_intent_id'
        })
        .eq('id', webhookRecord.id)

      return new NextResponse('0|Missing payment_intent_id', { status: 400 })
    }

    // 獲取支付意圖
    const { data: paymentIntent, error: paymentError } = await supabase
      .from('payment_intents')
      .select('*')
      .eq('id', parseInt(paymentIntentId))
      .eq('provider', 'ecpay')
      .single()

    if (paymentError || !paymentIntent) {
      console.error('Payment intent not found:', paymentIntentId)
      
      await supabase
        .from('payment_webhooks')
        .update({
          processed: false,
          error_message: 'Payment intent not found'
        })
        .eq('id', webhookRecord.id)

      return new NextResponse('0|Payment intent not found', { status: 404 })
    }

    // 檢查是否已經處理過
    if (paymentIntent.status === 'succeeded') {
      console.log('Payment already processed:', paymentIntentId)
      
      await supabase
        .from('payment_webhooks')
        .update({
          processed: true,
          payment_intent_id: paymentIntent.id,
          processed_at: new Date().toISOString()
        })
        .eq('id', webhookRecord.id)

      return new NextResponse('1|OK')
    }

    // 更新 webhook 記錄
    await supabase
      .from('payment_webhooks')
      .update({
        payment_intent_id: paymentIntent.id
      })
      .eq('id', webhookRecord.id)

    let processResult = false

    if (isSuccess) {
      // 處理成功付款
      console.log('Processing successful payment:', {
        paymentIntentId,
        merchantTradeNo: response.merchantTradeNo,
        tradeNo: response.tradeNo,
        amount: response.tradeAmt
      })

      // 使用 service role 調用處理函數
      const { data, error } = await supabase.rpc('process_payment_success', {
        p_payment_intent_id: parseInt(paymentIntentId),
        p_external_id: response.tradeNo,
        p_external_data: {
          ecpay_response: response,
          processed_at: new Date().toISOString(),
          payment_type: response.paymentType,
          payment_date: response.paymentDate,
          charge_fee: response.paymentTypeChargeFee
        }
      })

      if (error) {
        console.error('Failed to process payment success:', error)
        processResult = false
      } else {
        processResult = data
      }

    } else {
      // 處理失敗付款
      console.log('Processing failed payment:', {
        paymentIntentId,
        merchantTradeNo: response.merchantTradeNo,
        rtnCode: response.rtnCode,
        rtnMsg: response.rtnMsg
      })

      const { data, error } = await supabase.rpc('process_payment_failure', {
        p_payment_intent_id: parseInt(paymentIntentId),
        p_error_message: `${response.rtnCode}: ${response.rtnMsg}`,
        p_external_data: {
          ecpay_response: response,
          processed_at: new Date().toISOString()
        }
      })

      if (error) {
        console.error('Failed to process payment failure:', error)
        processResult = false
      } else {
        processResult = data
      }
    }

    // 更新 webhook 處理狀態
    await supabase
      .from('payment_webhooks')
      .update({
        processed: processResult,
        processed_at: new Date().toISOString(),
        error_message: processResult ? null : 'Processing failed'
      })
      .eq('id', webhookRecord.id)

    if (processResult) {
      console.log('ECPay payment processed successfully:', paymentIntentId)
      return new NextResponse('1|OK')
    } else {
      console.error('Failed to process ECPay payment:', paymentIntentId)
      return new NextResponse('0|Processing failed', { status: 500 })
    }

  } catch (error) {
    console.error('ECPay notify handler error:', error)
    return new NextResponse('0|Internal error', { status: 500 })
  }
}

// ECPay 可能會使用 GET 請求進行測試
export async function GET(request: NextRequest) {
  return new NextResponse('ECPay notify endpoint is ready', { status: 200 })
}
