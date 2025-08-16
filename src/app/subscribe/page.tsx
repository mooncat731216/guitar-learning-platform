'use client'

import { useState, useEffect } from 'react'
import { useSearchParams } from 'next/navigation'
import { Check, Crown, Star, Music, Users, Clock } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { getPlanFeatures } from '@/lib/access'

export default function SubscribePage() {
  const [isLoading, setIsLoading] = useState<string | null>(null)
  const [showToast, setShowToast] = useState<{ type: 'success' | 'error', message: string } | null>(null)
  const searchParams = useSearchParams()

  useEffect(() => {
    // 處理 Stripe 回調
    const success = searchParams.get('success')
    const canceled = searchParams.get('canceled')

    if (success) {
      setShowToast({
        type: 'success',
        message: '訂閱成功！歡迎加入我們的學習社群！'
      })
    } else if (canceled) {
      setShowToast({
        type: 'error',
        message: '訂閱已取消，您可以隨時回來完成訂閱。'
      })
    }

    // 5秒後自動隱藏 toast
    if (success || canceled) {
      const timer = setTimeout(() => setShowToast(null), 5000)
      return () => clearTimeout(timer)
    }
  }, [searchParams])

  const handleSubscribe = async (plan: 'monthly' | 'yearly') => {
    setIsLoading(plan)
    try {
      const response = await fetch('/api/stripe/checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ plan }),
      })

      const data = await response.json()
      
      if (data.url) {
        window.location.href = data.url
      } else {
        throw new Error(data.error || 'Failed to create checkout session')
      }
    } catch (error) {
      console.error('Subscription error:', error)
      setShowToast({
        type: 'error',
        message: '訂閱過程中發生錯誤，請稍後再試'
      })
    } finally {
      setIsLoading(null)
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-800 to-black">
      {/* Toast Notification */}
      {showToast && (
        <div className={`fixed top-4 right-4 z-50 p-4 rounded-lg shadow-lg ${
          showToast.type === 'success' ? 'bg-green-500' : 'bg-red-500'
        } text-white`}>
          {showToast.message}
        </div>
      )}

      <div className="container mx-auto px-4 py-12">
        {/* Header */}
        <div className="text-center mb-12">
          <div className="flex items-center justify-center mb-4">
            <Crown className="h-12 w-12 text-yellow-500 mr-3" />
            <h1 className="text-4xl font-bold text-white">選擇您的學習方案</h1>
          </div>
          <p className="text-xl text-gray-300 mb-6">
            解鎖專業吉他課程，開始您的音樂之旅
          </p>
          <div className="flex items-center justify-center space-x-8 text-gray-400">
            <div className="flex items-center">
              <Users className="h-5 w-5 mr-2" />
              <span>10,000+ 活躍學員</span>
            </div>
            <div className="flex items-center">
              <Star className="h-5 w-5 mr-2 text-yellow-500" />
              <span>4.8 平均評分</span>
            </div>
            <div className="flex items-center">
              <Clock className="h-5 w-5 mr-2" />
              <span>500+ 小時課程</span>
            </div>
          </div>
        </div>

        {/* Pricing Plans */}
        <div className="max-w-4xl mx-auto grid md:grid-cols-2 gap-8 mb-12">
          {/* Monthly Plan */}
          <Card className="bg-gray-900 border-gray-700 relative">
            <CardHeader className="text-center pb-8">
              <CardTitle className="text-2xl font-bold text-white mb-2">
                月度訂閱
              </CardTitle>
              <div className="text-4xl font-bold text-white mb-2">
                NT$ 299
                <span className="text-lg font-normal text-gray-400">/月</span>
              </div>
              <p className="text-gray-400">隨時可取消，彈性學習</p>
            </CardHeader>
            
            <CardContent className="space-y-6">
              <ul className="space-y-4">
                {getPlanFeatures('monthly').map((feature, index) => (
                  <li key={index} className="flex items-center space-x-3">
                    <Check className="h-5 w-5 text-green-500 flex-shrink-0" />
                    <span className="text-gray-300">{feature}</span>
                  </li>
                ))}
              </ul>

              <Button
                onClick={() => handleSubscribe('monthly')}
                disabled={isLoading === 'monthly'}
                className="w-full bg-green-500 hover:bg-green-600 text-white py-3 text-lg"
              >
                {isLoading === 'monthly' ? '處理中...' : '立即開始月度訂閱'}
              </Button>
            </CardContent>
          </Card>

          {/* Yearly Plan */}
          <Card className="bg-gray-900 border-yellow-500 border-2 relative">
            <Badge className="absolute -top-3 left-1/2 transform -translate-x-1/2 bg-yellow-500 text-black px-4 py-1">
              最受歡迎 • 省 17%
            </Badge>
            
            <CardHeader className="text-center pb-8 pt-8">
              <CardTitle className="text-2xl font-bold text-white mb-2">
                年度訂閱
              </CardTitle>
              <div className="text-4xl font-bold text-white mb-2">
                NT$ 2,990
                <span className="text-lg font-normal text-gray-400">/年</span>
              </div>
              <p className="text-gray-400">
                相當於每月 NT$ 249，省下 NT$ 598
              </p>
            </CardHeader>
            
            <CardContent className="space-y-6">
              <ul className="space-y-4">
                {getPlanFeatures('yearly').map((feature, index) => (
                  <li key={index} className="flex items-center space-x-3">
                    <Check className="h-5 w-5 text-green-500 flex-shrink-0" />
                    <span className="text-gray-300">{feature}</span>
                  </li>
                ))}
              </ul>

              <Button
                onClick={() => handleSubscribe('yearly')}
                disabled={isLoading === 'yearly'}
                className="w-full bg-yellow-500 hover:bg-yellow-600 text-black py-3 text-lg font-semibold"
              >
                {isLoading === 'yearly' ? '處理中...' : '立即開始年度訂閱'}
              </Button>
            </CardContent>
          </Card>
        </div>

        {/* FAQ Section */}
        <div className="max-w-3xl mx-auto">
          <h2 className="text-2xl font-bold text-white text-center mb-8">常見問題</h2>
          <div className="space-y-6">
            <Card className="bg-gray-900 border-gray-700">
              <CardContent className="p-6">
                <h3 className="text-lg font-semibold text-white mb-2">
                  我可以隨時取消訂閱嗎？
                </h3>
                <p className="text-gray-300">
                  是的，您可以隨時在帳戶設定中取消訂閱。取消後，您仍可以使用服務直到當前計費週期結束。
                </p>
              </CardContent>
            </Card>

            <Card className="bg-gray-900 border-gray-700">
              <CardContent className="p-6">
                <h3 className="text-lg font-semibold text-white mb-2">
                  年度訂閱有什麼額外優惠嗎？
                </h3>
                <p className="text-gray-300">
                  年度訂閱不僅可以節省 17% 的費用，還能解鎖所有進階系列課程和獨家內容，享受完整的學習體驗。
                </p>
              </CardContent>
            </Card>

            <Card className="bg-gray-900 border-gray-700">
              <CardContent className="p-6">
                <h3 className="text-lg font-semibold text-white mb-2">
                  支援哪些付款方式？
                </h3>
                <p className="text-gray-300">
                  我們支援信用卡、金融卡等多種付款方式，所有交易都通過 Stripe 安全處理。
                </p>
              </CardContent>
            </Card>

            <Card className="bg-gray-900 border-gray-700">
              <CardContent className="p-6">
                <h3 className="text-lg font-semibold text-white mb-2">
                  有免費試用期嗎？
                </h3>
                <p className="text-gray-300">
                  所有新用戶都享有 7 天免費試用期，您可以在試用期內體驗所有功能，無需任何費用。
                </p>
              </CardContent>
            </Card>
          </div>
        </div>

        {/* Footer */}
        <div className="text-center mt-12 pt-8 border-t border-gray-800">
          <p className="text-gray-400 mb-4">
            還有疑問？聯繫我們的客服團隊
          </p>
          <div className="flex justify-center space-x-6 text-sm text-gray-500">
            <span>安全付款</span>
            <span>•</span>
            <span>SSL 加密</span>
            <span>•</span>
            <span>24/7 客服支援</span>
          </div>
        </div>
      </div>
    </div>
  )
}
