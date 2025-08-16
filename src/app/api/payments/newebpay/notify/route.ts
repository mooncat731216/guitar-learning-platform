import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'
import { createNewebPayService } from '@/lib/newebpay'

// NewebPay 允許的 IP 白名單（可選）
const NEWEBPAY_IPS = [
  '220.130.115.0/24',
  '61.220.214.0/24',
  // 測試環境可能有不同的 IP
]

export async function POST(request: NextRequest) {
  try {
    // IP 白名單檢查（可選，生產環境建議啟用）
    if (process.env.NODE_ENV === 'production') {
      const clientIP = request.headers.get('x-forwarded-for')?.split(',')[0] || 
                      request.headers.get('x-real-ip') || 
                      'unknown'
      
      // 這裡可以實作更嚴格的 IP 檢查
      console.log('NewebPay notify from IP:', clientIP)
    }

    // 解析 NewebPay 通知參數
    const formData = await request.formData()
    const tradeInfo = formData.get('TradeInfo')?.toString()
    const tradeSha = formData.get('TradeSha')?.toString()

    if (!tradeInfo || !tradeSha) {
      console.error('Missing TradeInfo or TradeSha from NewebPay notify')
      return new NextResponse('Missing required parameters', { status: 400 })
    }

    console.log('NewebPay notify received:', {
      timestamp: new Date().toISOString(),
      hasTradeInfo: !!tradeInfo,
      hasTradeSha: !!tradeSha
    })

    // 記錄 webhook 到資料庫
    const { data: webhookRecord } = await supabase
      .from('payment_webhooks')
      .insert({
        provider: 'newebpay',
        event_type: 'payment_notification',
        payload: { TradeInfo: tradeInfo, TradeSha: tradeSha },
        signature: tradeSha,
      })
      .select()
      .single()

    // 初始化 NewebPay 服務
    const newebpayService = createNewebPayService()

    let response
    try {
      // 解析回傳資料
      response = newebpayService.parseResponse({ TradeInfo: tradeInfo, TradeSha: tradeSha })
    } catch (parseError) {
      console.error('Failed to parse NewebPay notify data:', parseError)
      
      // 更新 webhook 記錄
      await supabase
        .from('payment_webhooks')
        .update({
          processed: false,
          error_message: 'Failed to parse response data'
        })
        .eq('id', webhookRecord.id)

      return new NextResponse('Invalid data format', { status: 400 })
    }

    const isSuccess = newebpayService.isTransactionSuccess(response)

    if (!response.result) {
      console.error('Missing result data in NewebPay notify')
      
      await supabase
        .from('payment_webhooks')
        .update({
          processed: false,
          error_message: 'Missing result data'
        })
        .eq('id', webhookRecord.id)

      return new NextResponse('Missing result data', { status: 400 })
    }

    // 從商店訂單編號解析 payment_intent_id
    const merchantOrderNo = response.result.merchantOrderNo
    const paymentIntentIdMatch = merchantOrderNo.match(/^MAGE(\d+)/)
    
    if (!paymentIntentIdMatch) {
      console.error('Invalid merchant order number format:', merchantOrderNo)
      
      await supabase
        .from('payment_webhooks')
        .update({
          processed: false,
          error_message: 'Invalid merchant order number format'
        })
        .eq('id', webhookRecord.id)

      return new NextResponse('Invalid order number format', { status: 400 })
    }

    const paymentIntentId = parseInt(paymentIntentIdMatch[1])

    // 獲取支付意圖
    const { data: paymentIntent, error: paymentError } = await supabase
      .from('payment_intents')
      .select('*')
      .eq('id', paymentIntentId)
      .eq('provider', 'newebpay')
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

      return new NextResponse('Payment intent not found', { status: 404 })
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

      return new NextResponse('OK')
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
        merchantOrderNo: response.result.merchantOrderNo,
        tradeNo: response.result.tradeNo,
        amount: response.result.amt
      })

      // 使用 service role 調用處理函數
      const { data, error } = await supabase.rpc('process_payment_success', {
        p_payment_intent_id: paymentIntentId,
        p_external_id: response.result.tradeNo,
        p_external_data: {
          newebpay_response: response,
          processed_at: new Date().toISOString(),
          payment_method: response.result.paymentMethod,
          pay_time: response.result.payTime,
          auth_bank: response.result.authBank,
          card_info: {
            card6No: response.result.card6No,
            card4No: response.result.card4No,
          }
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
        merchantOrderNo: response.result.merchantOrderNo,
        status: response.status,
        message: response.message
      })

      const { data, error } = await supabase.rpc('process_payment_failure', {
        p_payment_intent_id: paymentIntentId,
        p_error_message: response.message,
        p_external_data: {
          newebpay_response: response,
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
      console.log('NewebPay payment processed successfully:', paymentIntentId)
      return new NextResponse('OK')
    } else {
      console.error('Failed to process NewebPay payment:', paymentIntentId)
      return new NextResponse('Processing failed', { status: 500 })
    }

  } catch (error) {
    console.error('NewebPay notify handler error:', error)
    return new NextResponse('Internal error', { status: 500 })
  }
}

// NewebPay 可能會使用 GET 請求進行測試
export async function GET(request: NextRequest) {
  return new NextResponse('NewebPay notify endpoint is ready', { status: 200 })
}
