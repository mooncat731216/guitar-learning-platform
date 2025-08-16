import { NextRequest, NextResponse } from 'next/server'
import { createECPayService } from '@/lib/ecpay'

export async function POST(request: NextRequest) {
  try {
    // 解析 ECPay 回傳參數
    const formData = await request.formData()
    const params: Record<string, string> = {}
    
    for (const [key, value] of formData.entries()) {
      params[key] = value.toString()
    }

    // 初始化 ECPay 服務
    const ecpayService = createECPayService()

    // 驗證 CheckMacValue
    const isValid = ecpayService.verifyCheckMacValue(params)
    if (!isValid) {
      console.error('Invalid CheckMacValue from ECPay:', params)
      return NextResponse.redirect(
        `${process.env.NEXT_PUBLIC_APP_URL}/payments/error?reason=invalid_signature`
      )
    }

    // 解析回傳資料
    const response = ecpayService.parseResponse(params)
    const isSuccess = ecpayService.isTransactionSuccess(response)

    // 構建重定向 URL
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL
    let redirectUrl: string

    if (isSuccess) {
      // 付款成功
      redirectUrl = `${baseUrl}/payments/success?` + new URLSearchParams({
        merchant_trade_no: response.merchantTradeNo,
        trade_no: response.tradeNo,
        amount: response.tradeAmt,
        payment_type: response.paymentType,
        payment_date: response.paymentDate,
      }).toString()
    } else {
      // 付款失敗
      redirectUrl = `${baseUrl}/payments/error?` + new URLSearchParams({
        reason: 'payment_failed',
        code: response.rtnCode,
        message: response.rtnMsg,
        merchant_trade_no: response.merchantTradeNo,
      }).toString()
    }

    // 記錄回傳資料（用於除錯）
    console.log('ECPay return:', {
      merchantTradeNo: response.merchantTradeNo,
      rtnCode: response.rtnCode,
      rtnMsg: response.rtnMsg,
      isSuccess,
    })

    return NextResponse.redirect(redirectUrl)

  } catch (error) {
    console.error('ECPay return handler error:', error)
    return NextResponse.redirect(
      `${process.env.NEXT_PUBLIC_APP_URL}/payments/error?reason=processing_error`
    )
  }
}

// 處理 GET 請求（某些情況下 ECPay 可能使用 GET）
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const params: Record<string, string> = {}
  
  for (const [key, value] of searchParams.entries()) {
    params[key] = value
  }

  // 如果有參數，按照 POST 邏輯處理
  if (Object.keys(params).length > 0) {
    try {
      const ecpayService = createECPayService()
      const isValid = ecpayService.verifyCheckMacValue(params)
      
      if (!isValid) {
        return NextResponse.redirect(
          `${process.env.NEXT_PUBLIC_APP_URL}/payments/error?reason=invalid_signature`
        )
      }

      const response = ecpayService.parseResponse(params)
      const isSuccess = ecpayService.isTransactionSuccess(response)

      const baseUrl = process.env.NEXT_PUBLIC_APP_URL
      let redirectUrl: string

      if (isSuccess) {
        redirectUrl = `${baseUrl}/payments/success?` + new URLSearchParams({
          merchant_trade_no: response.merchantTradeNo,
          trade_no: response.tradeNo,
          amount: response.tradeAmt,
          payment_type: response.paymentType,
          payment_date: response.paymentDate,
        }).toString()
      } else {
        redirectUrl = `${baseUrl}/payments/error?` + new URLSearchParams({
          reason: 'payment_failed',
          code: response.rtnCode,
          message: response.rtnMsg,
          merchant_trade_no: response.merchantTradeNo,
        }).toString()
      }

      return NextResponse.redirect(redirectUrl)

    } catch (error) {
      console.error('ECPay GET return handler error:', error)
      return NextResponse.redirect(
        `${process.env.NEXT_PUBLIC_APP_URL}/payments/error?reason=processing_error`
      )
    }
  }

  // 沒有參數，重定向到首頁
  return NextResponse.redirect(process.env.NEXT_PUBLIC_APP_URL!)
}
