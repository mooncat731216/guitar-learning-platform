'use client'

import { useState, useEffect } from 'react'
import { Check, Star, Zap, Crown, Gift } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { useExperiment, trackExperimentEvent, ConversionFunnel } from '@/lib/experiments'
import { supabase } from '@/lib/supabase'
import { useRouter, useSearchParams } from 'next/navigation'

interface PricingPlan {
  id: string
  name: string
  price: number
  originalPrice?: number
  period: string
  features: string[]
  popular?: boolean
  cta: string
}

export default function PricingPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { variant, isLoading, track } = useExperiment('pricing_page_test', 'control')
  const [user, setUser] = useState<any>(null)
  const [funnel, setFunnel] = useState<ConversionFunnel | null>(null)

  useEffect(() => {
    // 獲取當前用戶
    supabase.auth.getUser().then(({ data: { user } }) => {
      setUser(user)
    })

    // 初始化轉化漏斗
    if (!isLoading) {
      const conversionFunnel = new ConversionFunnel(
        'pricing_page_test',
        variant,
        ['page_view', 'plan_click', 'checkout_start', 'payment_success']
      )
      setFunnel(conversionFunnel)
      
      // 追蹤頁面瀏覽
      conversionFunnel.trackStep('page_view', {
        referrer: document.referrer,
        utm_source: searchParams.get('utm_source'),
        utm_campaign: searchParams.get('utm_campaign'),
      })
    }
  }, [variant, isLoading, searchParams])

  // 根據實驗變體獲取配置
  const getVariantConfig = () => {
    switch (variant) {
      case 'variant_a':
        return {
          ctaColor: 'bg-red-500 hover:bg-red-600',
          emphasis: 'savings',
          layout: 'comparison',
          title: '選擇最適合你的方案',
          subtitle: '年費方案享有超值優惠，立即節省更多！',
        }
      case 'variant_b':
        return {
          ctaColor: 'bg-blue-500 hover:bg-blue-600',
          emphasis: 'benefits',
          layout: 'detailed',
          title: '解鎖完整學習體驗',
          subtitle: '專業功能助你快速提升吉他技巧',
        }
      default:
        return {
          ctaColor: 'bg-green-500 hover:bg-green-600',
          emphasis: 'features',
          layout: 'standard',
          title: '選擇你的學習方案',
          subtitle: '開始你的專業吉他學習之旅',
        }
    }
  }

  const config = getVariantConfig()

  const plans: PricingPlan[] = [
    {
      id: 'monthly',
      name: '月費方案',
      price: 299,
      period: '月',
      features: [
        '無限制觀看所有課程',
        '下載課程教材',
        '社群討論參與',
        '基礎練習工具',
        '手機 App 同步',
      ],
      cta: variant === 'variant_b' ? '立即體驗' : '開始學習',
    },
    {
      id: 'yearly',
      name: '年費方案',
      price: 2390,
      originalPrice: 3588,
      period: '年',
      popular: true,
      features: [
        '包含月費方案所有功能',
        '作品上傳與老師指導',
        '進階練習工具和書籤',
        '成就系統和學習統計',
        '優先客服支援',
        '獨家會員活動',
        '離線下載功能',
      ],
      cta: variant === 'variant_a' ? '立即節省 33%' : variant === 'variant_b' ? '解鎖全功能' : '最佳選擇',
    },
  ]

  const handlePlanClick = async (plan: PricingPlan) => {
    // 追蹤計劃點擊
    track('plan_click', { plan_id: plan.id, plan_name: plan.name })
    funnel?.trackStep('plan_click', { plan_id: plan.id })

    if (!user) {
      // 未登入用戶導向註冊
      router.push(`/auth/signup?plan=${plan.id}&utm_source=pricing_page&variant=${variant}`)
      return
    }

    // 已登入用戶導向結帳
    funnel?.trackStep('checkout_start', { plan_id: plan.id })
    router.push(`/checkout?plan=${plan.id}&variant=${variant}`)
  }

  const renderSavingsEmphasis = () => {
    if (config.emphasis !== 'savings') return null

    return (
      <div className="text-center mb-8">
        <div className="inline-flex items-center bg-red-500/10 border border-red-500/20 rounded-full px-6 py-3">
          <Gift className="h-5 w-5 text-red-400 mr-2" />
          <span className="text-red-400 font-semibold">
            年費方案現省 NT$1,198！限時優惠
          </span>
        </div>
      </div>
    )
  }

  const renderBenefitsEmphasis = () => {
    if (config.emphasis !== 'benefits') return null

    const benefits = [
      { icon: <Star className="h-5 w-5" />, text: '專業老師一對一指導' },
      { icon: <Zap className="h-5 w-5" />, text: 'AI 智能練習建議' },
      { icon: <Crown className="h-5 w-5" />, text: '獨家會員專屬內容' },
    ]

    return (
      <div className="grid md:grid-cols-3 gap-4 mb-8">
        {benefits.map((benefit, index) => (
          <div key={index} className="flex items-center space-x-3 p-4 bg-blue-500/10 rounded-lg border border-blue-500/20">
            <div className="text-blue-400">{benefit.icon}</div>
            <span className="text-white font-medium">{benefit.text}</span>
          </div>
        ))}
      </div>
    )
  }

  if (isLoading) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-green-500"></div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-black text-white">
      <div className="container mx-auto px-4 py-16">
        {/* Header */}
        <div className="text-center mb-12">
          <h1 className="text-4xl md:text-5xl font-bold mb-4">
            {config.title}
          </h1>
          <p className="text-xl text-gray-400 max-w-2xl mx-auto">
            {config.subtitle}
          </p>
        </div>

        {/* Emphasis Sections */}
        {renderSavingsEmphasis()}
        {renderBenefitsEmphasis()}

        {/* Pricing Cards */}
        <div className={`grid ${config.layout === 'comparison' ? 'md:grid-cols-2 gap-8' : 'md:grid-cols-2 lg:grid-cols-2 gap-8'} max-w-4xl mx-auto`}>
          {plans.map((plan) => (
            <Card 
              key={plan.id} 
              className={`relative bg-gray-900 border-gray-700 hover:border-gray-600 transition-all ${
                plan.popular ? 'ring-2 ring-green-500 scale-105' : ''
              }`}
            >
              {plan.popular && (
                <div className="absolute -top-4 left-1/2 transform -translate-x-1/2">
                  <Badge className="bg-green-500 text-white px-4 py-1">
                    最受歡迎
                  </Badge>
                </div>
              )}

              <CardHeader className="text-center pb-4">
                <CardTitle className="text-2xl font-bold text-white">
                  {plan.name}
                </CardTitle>
                
                <div className="mt-4">
                  <div className="flex items-baseline justify-center">
                    <span className="text-4xl font-bold text-white">
                      NT${plan.price.toLocaleString()}
                    </span>
                    <span className="text-gray-400 ml-2">/ {plan.period}</span>
                  </div>
                  
                  {plan.originalPrice && config.emphasis === 'savings' && (
                    <div className="mt-2">
                      <span className="text-gray-500 line-through">
                        原價 NT${plan.originalPrice.toLocaleString()}
                      </span>
                      <span className="text-red-400 ml-2 font-semibold">
                        省 NT${(plan.originalPrice - plan.price).toLocaleString()}
                      </span>
                    </div>
                  )}
                </div>
              </CardHeader>

              <CardContent className="space-y-6">
                {/* Features */}
                <ul className="space-y-3">
                  {plan.features.map((feature, index) => (
                    <li key={index} className="flex items-start space-x-3">
                      <Check className="h-5 w-5 text-green-400 mt-0.5 flex-shrink-0" />
                      <span className="text-gray-300">{feature}</span>
                    </li>
                  ))}
                </ul>

                {/* CTA Button */}
                <Button
                  onClick={() => handlePlanClick(plan)}
                  className={`w-full py-3 text-lg font-semibold ${config.ctaColor} text-white`}
                  size="lg"
                >
                  {plan.cta}
                </Button>

                {/* Additional Info */}
                {config.layout === 'detailed' && (
                  <div className="text-center text-sm text-gray-500">
                    <p>7天免費試用 • 隨時可取消</p>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>

        {/* FAQ or Additional Info */}
        <div className="mt-16 text-center">
          <h3 className="text-2xl font-bold mb-6">常見問題</h3>
          <div className="grid md:grid-cols-2 gap-6 max-w-4xl mx-auto">
            <div className="text-left">
              <h4 className="font-semibold mb-2">可以隨時取消嗎？</h4>
              <p className="text-gray-400">是的，你可以隨時在帳戶設定中取消訂閱，不會有任何額外費用。</p>
            </div>
            <div className="text-left">
              <h4 className="font-semibold mb-2">支援哪些付款方式？</h4>
              <p className="text-gray-400">我們支援信用卡、LINE Pay、Apple Pay 等多種付款方式。</p>
            </div>
          </div>
        </div>

        {/* Trust Signals */}
        <div className="mt-12 text-center">
          <div className="flex items-center justify-center space-x-8 text-gray-500">
            <div className="flex items-center">
              <Check className="h-5 w-5 text-green-400 mr-2" />
              <span>30天退款保證</span>
            </div>
            <div className="flex items-center">
              <Check className="h-5 w-5 text-green-400 mr-2" />
              <span>SSL 安全加密</span>
            </div>
            <div className="flex items-center">
              <Check className="h-5 w-5 text-green-400 mr-2" />
              <span>24/7 客服支援</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
