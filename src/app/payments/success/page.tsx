'use client'

import { useEffect, useState } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import { CheckCircle, ArrowRight, Download, Play, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { supabase } from '@/lib/supabase'

export default function PaymentSuccessPage() {
  const searchParams = useSearchParams()
  const router = useRouter()
  const [subscription, setSubscription] = useState<any>(null)
  const [loading, setLoading] = useState(true)

  const merchantTradeNo = searchParams.get('merchant_trade_no')
  const tradeNo = searchParams.get('trade_no')
  const amount = searchParams.get('amount')
  const paymentType = searchParams.get('payment_type')
  const paymentMethod = searchParams.get('payment_method')

  useEffect(() => {
    checkSubscriptionStatus()
  }, [])

  const checkSubscriptionStatus = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) {
        router.push('/auth/login')
        return
      }

      // 獲取用戶最新的訂閱狀態
      const { data: subscriptionData } = await supabase
        .from('user_subscriptions')
        .select(`
          *,
          plan:plans!user_subscriptions_plan_id_fkey(
            name,
            description,
            price,
            interval,
            features
          )
        `)
        .eq('user_id', user.id)
        .eq('status', 'active')
        .order('created_at', { ascending: false })
        .limit(1)
        .single()

      if (subscriptionData) {
        setSubscription(subscriptionData)
      }
    } catch (error) {
      console.error('Failed to check subscription status:', error)
    } finally {
      setLoading(false)
    }
  }

  const getPaymentMethodDisplay = () => {
    if (paymentMethod) {
      const methods = {
        'Credit': '信用卡',
        'ATM': 'ATM 轉帳',
        'CVS': '超商代碼',
        'BARCODE': '超商條碼',
        'LINEPAY': 'LINE Pay',
        'ApplePay': 'Apple Pay',
        'WebATM': 'WebATM',
        'VACC': 'ATM 轉帳',
        'credit': '信用卡',
        'webatm': 'WebATM',
        'cvs': '超商代碼',
        'linepay': 'LINE Pay'
      }
      return methods[paymentMethod] || paymentMethod
    }
    return paymentType || '信用卡'
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-green-500"></div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-black text-white">
      <div className="container mx-auto px-4 py-16">
        <div className="max-w-2xl mx-auto text-center">
          {/* Success Icon */}
          <div className="mb-8">
            <div className="bg-green-500/20 rounded-full w-24 h-24 flex items-center justify-center mx-auto mb-6">
              <CheckCircle className="h-12 w-12 text-green-400" />
            </div>
            <h1 className="text-4xl font-bold mb-4">付款成功！</h1>
            <p className="text-xl text-gray-400">
              歡迎加入 MAGE Guitar 學習社群
            </p>
          </div>

          {/* Payment Details */}
          <Card className="bg-gray-900 border-gray-700 mb-8">
            <CardHeader>
              <CardTitle>付款詳情</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {amount && (
                <div className="flex justify-between items-center">
                  <span className="text-gray-400">付款金額</span>
                  <span className="font-semibold">NT$ {parseInt(amount).toLocaleString()}</span>
                </div>
              )}
              
              <div className="flex justify-between items-center">
                <span className="text-gray-400">付款方式</span>
                <span className="font-semibold">{getPaymentMethodDisplay()}</span>
              </div>

              {tradeNo && (
                <div className="flex justify-between items-center">
                  <span className="text-gray-400">交易編號</span>
                  <span className="font-mono text-sm">{tradeNo}</span>
                </div>
              )}

              {merchantTradeNo && (
                <div className="flex justify-between items-center">
                  <span className="text-gray-400">訂單編號</span>
                  <span className="font-mono text-sm">{merchantTradeNo}</span>
                </div>
              )}

              <div className="flex justify-between items-center">
                <span className="text-gray-400">付款時間</span>
                <span className="font-semibold">{new Date().toLocaleString('zh-TW')}</span>
              </div>
            </CardContent>
          </Card>

          {/* Subscription Info */}
          {subscription && (
            <Card className="bg-gray-900 border-gray-700 mb-8">
              <CardHeader>
                <CardTitle className="flex items-center justify-center">
                  <Badge className="bg-green-500 text-white mr-2">已啟用</Badge>
                  {subscription.plan?.name}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-gray-400">{subscription.plan?.description}</p>
                
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <span className="text-gray-400">開始日期</span>
                    <p className="font-semibold">
                      {new Date(subscription.current_period_start).toLocaleDateString('zh-TW')}
                    </p>
                  </div>
                  <div>
                    <span className="text-gray-400">到期日期</span>
                    <p className="font-semibold">
                      {new Date(subscription.current_period_end).toLocaleDateString('zh-TW')}
                    </p>
                  </div>
                </div>

                {subscription.plan?.features && (
                  <div className="text-left">
                    <h4 className="font-semibold mb-2">已解鎖功能：</h4>
                    <ul className="space-y-1 text-sm text-gray-400">
                      {subscription.plan.features.slice(0, 5).map((feature: string, index: number) => (
                        <li key={index} className="flex items-center">
                          <CheckCircle className="h-4 w-4 text-green-400 mr-2 flex-shrink-0" />
                          {feature}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Next Steps */}
          <div className="space-y-4">
            <h2 className="text-2xl font-bold mb-6">開始你的學習之旅</h2>
            
            <div className="grid md:grid-cols-3 gap-4">
              <Card className="bg-gray-900 border-gray-700 hover:border-gray-600 transition-colors">
                <CardContent className="p-6 text-center">
                  <Play className="h-8 w-8 text-blue-400 mx-auto mb-3" />
                  <h3 className="font-semibold mb-2">開始學習</h3>
                  <p className="text-sm text-gray-400 mb-4">
                    立即觀看所有課程
                  </p>
                  <Button 
                    onClick={() => router.push('/courses')}
                    className="w-full bg-blue-500 hover:bg-blue-600"
                  >
                    瀏覽課程
                  </Button>
                </CardContent>
              </Card>

              <Card className="bg-gray-900 border-gray-700 hover:border-gray-600 transition-colors">
                <CardContent className="p-6 text-center">
                  <Download className="h-8 w-8 text-green-400 mx-auto mb-3" />
                  <h3 className="font-semibold mb-2">下載 App</h3>
                  <p className="text-sm text-gray-400 mb-4">
                    隨時隨地學習
                  </p>
                  <Button 
                    onClick={() => router.push('/download')}
                    className="w-full bg-green-500 hover:bg-green-600"
                  >
                    下載應用
                  </Button>
                </CardContent>
              </Card>

              <Card className="bg-gray-900 border-gray-700 hover:border-gray-600 transition-colors">
                <CardContent className="p-6 text-center">
                  <Users className="h-8 w-8 text-purple-400 mx-auto mb-3" />
                  <h3 className="font-semibold mb-2">加入社群</h3>
                  <p className="text-sm text-gray-400 mb-4">
                    與其他學員交流
                  </p>
                  <Button 
                    onClick={() => router.push('/community')}
                    className="w-full bg-purple-500 hover:bg-purple-600"
                  >
                    社群討論
                  </Button>
                </CardContent>
              </Card>
            </div>

            <div className="mt-8">
              <Button
                onClick={() => router.push('/dashboard')}
                className="bg-green-500 hover:bg-green-600 text-white px-8 py-3 text-lg"
                size="lg"
              >
                前往學習中心
                <ArrowRight className="h-5 w-5 ml-2" />
              </Button>
            </div>
          </div>

          {/* Support Info */}
          <div className="mt-12 p-6 bg-gray-900 rounded-lg">
            <h3 className="font-semibold mb-2">需要幫助？</h3>
            <p className="text-gray-400 text-sm mb-4">
              如果您在使用過程中遇到任何問題，我們的客服團隊隨時為您服務
            </p>
            <div className="flex justify-center space-x-4">
              <Button variant="outline" onClick={() => router.push('/support')}>
                聯繫客服
              </Button>
              <Button variant="outline" onClick={() => router.push('/faq')}>
                常見問題
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
