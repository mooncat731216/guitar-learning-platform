'use client'

import { useEffect, useState } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import { XCircle, ArrowLeft, RefreshCw, CreditCard, HelpCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Alert, AlertDescription } from '@/components/ui/alert'

export default function PaymentErrorPage() {
  const searchParams = useSearchParams()
  const router = useRouter()
  const [retryCount, setRetryCount] = useState(0)

  const reason = searchParams.get('reason')
  const code = searchParams.get('code')
  const message = searchParams.get('message')
  const merchantTradeNo = searchParams.get('merchant_trade_no')

  const getErrorInfo = () => {
    switch (reason) {
      case 'payment_failed':
        return {
          title: '付款失敗',
          description: message || '付款過程中發生錯誤，請檢查您的付款資訊後重試',
          icon: <XCircle className="h-12 w-12 text-red-400" />,
          color: 'red'
        }
      case 'invalid_signature':
        return {
          title: '安全驗證失敗',
          description: '付款資料驗證失敗，請重新嘗試付款',
          icon: <XCircle className="h-12 w-12 text-red-400" />,
          color: 'red'
        }
      case 'processing_error':
        return {
          title: '處理錯誤',
          description: '系統處理付款時發生錯誤，請稍後再試或聯繫客服',
          icon: <XCircle className="h-12 w-12 text-orange-400" />,
          color: 'orange'
        }
      case 'missing_data':
        return {
          title: '資料不完整',
          description: '付款資料不完整，請重新發起付款',
          icon: <XCircle className="h-12 w-12 text-yellow-400" />,
          color: 'yellow'
        }
      case 'invalid_response':
        return {
          title: '回應格式錯誤',
          description: '金流回應格式錯誤，請重新嘗試',
          icon: <XCircle className="h-12 w-12 text-red-400" />,
          color: 'red'
        }
      default:
        return {
          title: '付款未完成',
          description: '付款過程中斷或取消，您可以重新嘗試',
          icon: <XCircle className="h-12 w-12 text-gray-400" />,
          color: 'gray'
        }
    }
  }

  const errorInfo = getErrorInfo()

  const getErrorCodeMessage = (code: string) => {
    // ECPay 錯誤碼
    const ecpayErrors = {
      '10100047': '訂單編號重複',
      '10100048': '商店代號錯誤',
      '10100049': 'CheckMacValue 錯誤',
      '10100050': '付款方式錯誤',
      '10100051': '訂單金額錯誤',
      '10100052': '商品名稱錯誤',
    }

    // NewebPay 錯誤碼
    const newebpayErrors = {
      'TRA10001': '商店代號錯誤',
      'TRA10002': '交易資料錯誤',
      'TRA10003': '交易金額錯誤',
      'TRA10004': '商品資訊錯誤',
      'TRA10005': '商店訂單編號重複',
      'TRA10006': '付款人信箱格式錯誤',
      'TRA10007': '付款人手機號碼格式錯誤',
      'TRA10008': '商店備註格式錯誤',
      'TRA10009': '回傳網址格式錯誤',
      'TRA10010': '商店取號網址格式錯誤',
      'TRA10011': '付款完成返回商店網址格式錯誤',
    }

    return ecpayErrors[code] || newebpayErrors[code] || `錯誤代碼: ${code}`
  }

  const handleRetry = () => {
    setRetryCount(prev => prev + 1)
    router.push('/subscribe-new')
  }

  const handleGoBack = () => {
    router.push('/subscribe-new')
  }

  const handleContactSupport = () => {
    router.push('/support')
  }

  return (
    <div className="min-h-screen bg-black text-white">
      <div className="container mx-auto px-4 py-16">
        <div className="max-w-2xl mx-auto text-center">
          {/* Error Icon */}
          <div className="mb-8">
            <div className={`bg-${errorInfo.color}-500/20 rounded-full w-24 h-24 flex items-center justify-center mx-auto mb-6`}>
              {errorInfo.icon}
            </div>
            <h1 className="text-4xl font-bold mb-4">{errorInfo.title}</h1>
            <p className="text-xl text-gray-400">
              {errorInfo.description}
            </p>
          </div>

          {/* Error Details */}
          {(code || message || merchantTradeNo) && (
            <Card className="bg-gray-900 border-gray-700 mb-8">
              <CardHeader>
                <CardTitle>錯誤詳情</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 text-left">
                {code && (
                  <div>
                    <span className="text-gray-400 block">錯誤代碼</span>
                    <span className="font-mono text-sm">{code}</span>
                    <p className="text-sm text-gray-500 mt-1">
                      {getErrorCodeMessage(code)}
                    </p>
                  </div>
                )}

                {message && (
                  <div>
                    <span className="text-gray-400 block">錯誤訊息</span>
                    <span className="text-sm">{message}</span>
                  </div>
                )}

                {merchantTradeNo && (
                  <div>
                    <span className="text-gray-400 block">訂單編號</span>
                    <span className="font-mono text-sm">{merchantTradeNo}</span>
                  </div>
                )}

                <div>
                  <span className="text-gray-400 block">發生時間</span>
                  <span className="text-sm">{new Date().toLocaleString('zh-TW')}</span>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Common Solutions */}
          <Card className="bg-gray-900 border-gray-700 mb-8">
            <CardHeader>
              <CardTitle className="flex items-center">
                <HelpCircle className="h-5 w-5 mr-2" />
                常見解決方案
              </CardTitle>
            </CardHeader>
            <CardContent className="text-left">
              <ul className="space-y-3 text-sm text-gray-400">
                <li className="flex items-start">
                  <span className="text-green-400 mr-2">•</span>
                  檢查網路連線是否穩定
                </li>
                <li className="flex items-start">
                  <span className="text-green-400 mr-2">•</span>
                  確認信用卡資訊正確且有足夠額度
                </li>
                <li className="flex items-start">
                  <span className="text-green-400 mr-2">•</span>
                  嘗試使用不同的付款方式
                </li>
                <li className="flex items-start">
                  <span className="text-green-400 mr-2">•</span>
                  清除瀏覽器快取後重新嘗試
                </li>
                <li className="flex items-start">
                  <span className="text-green-400 mr-2">•</span>
                  聯繫您的銀行確認是否有交易限制
                </li>
              </ul>
            </CardContent>
          </Card>

          {/* Action Buttons */}
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Button
                onClick={handleRetry}
                className="bg-green-500 hover:bg-green-600 text-white px-6 py-3"
                size="lg"
              >
                <RefreshCw className="h-5 w-5 mr-2" />
                重新付款
              </Button>

              <Button
                onClick={handleGoBack}
                variant="outline"
                className="border-gray-600 text-gray-300 hover:bg-gray-800 px-6 py-3"
                size="lg"
              >
                <ArrowLeft className="h-5 w-5 mr-2" />
                返回方案選擇
              </Button>
            </div>

            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Button
                onClick={() => router.push('/courses')}
                variant="outline"
                className="border-gray-600 text-gray-300 hover:bg-gray-800"
              >
                <CreditCard className="h-4 w-4 mr-2" />
                瀏覽免費課程
              </Button>

              <Button
                onClick={handleContactSupport}
                variant="outline"
                className="border-gray-600 text-gray-300 hover:bg-gray-800"
              >
                <HelpCircle className="h-4 w-4 mr-2" />
                聯繫客服
              </Button>
            </div>
          </div>

          {/* Retry Information */}
          {retryCount > 0 && (
            <Alert className="mt-8 bg-blue-500/20 border-blue-500">
              <AlertDescription>
                您已重試 {retryCount} 次。如果問題持續發生，建議聯繫客服尋求協助。
              </AlertDescription>
            </Alert>
          )}

          {/* Support Info */}
          <div className="mt-12 p-6 bg-gray-900 rounded-lg">
            <h3 className="font-semibold mb-2">需要協助？</h3>
            <p className="text-gray-400 text-sm mb-4">
              我們的客服團隊 24/7 為您服務，協助解決付款問題
            </p>
            <div className="flex justify-center space-x-4">
              <Button variant="outline" onClick={() => router.push('/support')}>
                線上客服
              </Button>
              <Button variant="outline" onClick={() => window.open('mailto:support@mage-guitar.com')}>
                Email 支援
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
