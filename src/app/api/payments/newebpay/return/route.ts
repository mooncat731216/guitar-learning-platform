import { NextRequest, NextResponse } from 'next/server'
import { createNewebPayService } from '@/lib/newebpay'

export async function POST(request: NextRequest) {
  try {
    // 解析 NewebPay 回傳參數
    const formData = await request.formData()
    const tradeInfo = formData.get('TradeInfo')?.toString()
    const tradeSha = formData.get('TradeSha')?.toString()

    if (!tradeInfo || !tradeSha) {
      console.error('Missing TradeInfo or TradeSha from NewebPay')
      return NextResponse.redirect(
        `${process.env.NEXT_PUBLIC_APP_URL}/payments/error?reason=missing_data`
      )
    }

    // 初始化 NewebPay 服務
    const newebpayService = createNewebPayService()

    try {
      // 解析回傳資料
      const response = newebpayService.parseResponse({ TradeInfo: tradeInfo, TradeSha: tradeSha })
      const isSuccess = newebpayService.isTransactionSuccess(response)

      // 構建重定向 URL
      const baseUrl = process.env.NEXT_PUBLIC_APP_URL
      let redirectUrl: string

      if (isSuccess && response.result) {
        // 付款成功
        redirectUrl = `${baseUrl}/payments/success?` + new URLSearchParams({
          merchant_order_no: response.result.merchantOrderNo,
          trade_no: response.result.tradeNo,
          amount: response.result.amt,
          payment_method: response.result.paymentMethod,
          pay_time: response.result.payTime,
        }).toString()
      } else {
        // 付款失敗
        redirectUrl = `${baseUrl}/payments/error?` + new URLSearchParams({
          reason: 'payment_failed',
          message: response.message,
          merchant_order_no: response.result?.merchantOrderNo || 'unknown',
        }).toString()
      }

      // 記錄回傳資料（用於除錯）
      console.log('NewebPay return:', {
        merchantOrderNo: response.result?.merchantOrderNo,
        status: response.status,
        message: response.message,
        isSuccess,
      })

      return NextResponse.redirect(redirectUrl)

    } catch (parseError) {
      console.error('Failed to parse NewebPay response:', parseError)
      return NextResponse.redirect(
        `${process.env.NEXT_PUBLIC_APP_URL}/payments/error?reason=invalid_response`
      )
    }

  } catch (error) {
    console.error('NewebPay return handler error:', error)
    return NextResponse.redirect(
      `${process.env.NEXT_PUBLIC_APP_URL}/payments/error?reason=processing_error`
    )
  }
}

// 處理 GET 請求
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const tradeInfo = searchParams.get('TradeInfo')
  const tradeSha = searchParams.get('TradeSha')

  if (tradeInfo && tradeSha) {
    try {
      const newebpayService = createNewebPayService()
      const response = newebpayService.parseResponse({ TradeInfo: tradeInfo, TradeSha: tradeSha })
      const isSuccess = newebpayService.isTransactionSuccess(response)

      const baseUrl = process.env.NEXT_PUBLIC_APP_URL
      let redirectUrl: string

      if (isSuccess && response.result) {
        redirectUrl = `${baseUrl}/payments/success?` + new URLSearchParams({
          merchant_order_no: response.result.merchantOrderNo,
          trade_no: response.result.tradeNo,
          amount: response.result.amt,
          payment_method: response.result.paymentMethod,
          pay_time: response.result.payTime,
        }).toString()
      } else {
        redirectUrl = `${baseUrl}/payments/error?` + new URLSearchParams({
          reason: 'payment_failed',
          message: response.message,
          merchant_order_no: response.result?.merchantOrderNo || 'unknown',
        }).toString()
      }

      return NextResponse.redirect(redirectUrl)

    } catch (error) {
      console.error('NewebPay GET return handler error:', error)
      return NextResponse.redirect(
        `${process.env.NEXT_PUBLIC_APP_URL}/payments/error?reason=processing_error`
      )
    }
  }

  // 沒有參數，重定向到首頁
  return NextResponse.redirect(process.env.NEXT_PUBLIC_APP_URL!)
}
