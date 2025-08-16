'use client'

import { useState, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Check, Crown, Zap, Star, CreditCard, Smartphone, Building2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Checkbox } from '@/components/ui/checkbox'
import { supabase } from '@/lib/supabase'
import { toast } from 'sonner'

interface Plan {
  id: string
  name: string
  description: string
  price: number
  interval: string
  features: string[]
  popular?: boolean
}

interface PaymentMethod {
  id: string
  name: string
  icon: React.ReactNode
  description: string
  methods?: string[]
}

export default function SubscribeNewPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [plans, setPlans] = useState<Plan[]>([])
  const [loading, setLoading] = useState(true)
  const [processingPlan, setProcessingPlan] = useState<string | null>(null)
  const [user, setUser] = useState<any>(null)
  const [selectedPlan, setSelectedPlan] = useState<string | null>(null)
  const [selectedPaymentProvider, setSelectedPaymentProvider] = useState<string>('stripe')
  const [selectedPaymentMethods, setSelectedPaymentMethods] = useState<string[]>([])

  const paymentProviders: PaymentMethod[] = [
    {
      id: 'stripe',
      name: '國際信用卡',
      icon: <CreditCard className="h-5 w-5" />,
      description: '支援 Visa、Mastercard、American Express',
      methods: ['credit']
    },
    {
      id: 'ecpay',
      name: '綠界科技',
      icon: <Building2 className="h-5 w-5" />,
      description: '信用卡、ATM、超商代碼、Apple Pay',
      methods: ['credit', 'atm', 'cvs', 'applepay']
    },
    {
      id: 'newebpay',
      name: '藍新金流',
      icon: <Smartphone className="h-5 w-5" />,
      description: '信用卡、WebATM、超商、LINE Pay',
      methods: ['credit', 'webatm', 'cvs', 'linepay']
    }
  ]

  const paymentMethodOptions = {
    credit: { name: '信用卡', icon: '💳' },
    atm: { name: 'ATM 轉帳', icon: '🏧' },
    webatm: { name: 'WebATM', icon: '💻' },
    cvs: { name: '超商代碼', icon: '🏪' },
    barcode: { name: '超商條碼', icon: '📱' },
    linepay: { name: 'LINE Pay', icon: '💚' },
    applepay: { name: 'Apple Pay', icon: '🍎' },
    googlepay: { name: 'Google Pay', icon: '🔵' },
  }

  // 預設方案資料（如果資料庫沒有資料）
  const defaultPlans: Plan[] = [
    {
      id: 'monthly',
      name: '月度訂閱',
      description: '隨時可取消，彈性學習',
      price: 299,
      interval: 'month',
      features: [
        '無限制觀看所有課程',
        '下載課程離線學習',
        '專屬學習進度追蹤',
        '社群討論參與',
        '作品上傳與分享'
      ]
    },
    {
      id: 'yearly',
      name: '年度訂閱',
      description: '最划算的選擇，省下更多',
      price: 2990,
      interval: 'year',
      features: [
        '無限制觀看所有課程',
        '下載課程離線學習',
        '專屬學習進度追蹤',
        '社群討論參與',
        '作品上傳與分享',
        '優先客服支援',
        '獨家進階課程',
        '一對一指導機會'
      ],
      popular: true
    }
  ]

  useEffect(() => {
    loadPlans()
    checkUser()
    
    // 從 URL 參數獲取預選方案
    const planParam = searchParams.get('plan')
    if (planParam) {
      setSelectedPlan(planParam)
    }
  }, [searchParams])

  const loadPlans = async () => {
    try {
      const { data, error } = await supabase
        .from('plans')
        .select('*')
        .eq('active', true)
        .order('price', { ascending: true })

      if (error) {
        console.warn('Failed to load plans from database, using defaults:', error)
        setPlans(defaultPlans)
      } else {
        setPlans(data && data.length > 0 ? data : defaultPlans)
      }
    } catch (error) {
      console.error('Failed to load plans:', error)
      setPlans(defaultPlans)
    } finally {
      setLoading(false)
    }
  }

  const checkUser = async () => {
    const { data: { user } } = await supabase.auth.getUser()
    setUser(user)
  }

  const handlePlanSelect = (planId: string) => {
    setSelectedPlan(planId)
  }

  const handlePaymentMethodToggle = (method: string) => {
    setSelectedPaymentMethods(prev => 
      prev.includes(method) 
        ? prev.filter(m => m !== method)
        : [...prev, method]
    )
  }

  const handleSubscribe = async () => {
    if (!user) {
      router.push(`/auth/login?redirect=${encodeURIComponent('/subscribe-new')}`)
      return
    }

    if (!selectedPlan) {
      toast.error('請選擇一個方案')
      return
    }

    setProcessingPlan(selectedPlan)

    try {
      let response
      const utmParams = {
        utmSource: searchParams.get('utm_source'),
        utmMedium: searchParams.get('utm_medium'),
        utmCampaign: searchParams.get('utm_campaign'),
      }

      if (selectedPaymentProvider === 'stripe') {
        // Stripe 結帳
        response = await fetch('/api/stripe/checkout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ 
            plan: selectedPlan,
            ...utmParams
          })
        })

        const data = await response.json()
        if (data.url) {
          window.location.href = data.url
        } else {
          throw new Error(data.error || 'Failed to create checkout session')
        }
      } else if (selectedPaymentProvider === 'ecpay') {
        // ECPay 結帳
        const res = await fetch('/api/payments/ecpay/create', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            planId: selectedPlan,
            returnUrl: `${window.location.origin}/payments/ecpay/return`,
            ...utmParams
          })
        })

        const data = await res.json()
        if (data.error) throw new Error(data.error)

        // 創建並提交表單到 ECPay
        const form = document.createElement('form')
        form.method = 'POST'
        form.action = data.paymentUrl
        form.style.display = 'none'

        Object.entries(data.formParams).forEach(([key, value]) => {
          const input = document.createElement('input')
          input.type = 'hidden'
          input.name = key
          input.value = value as string
          form.appendChild(input)
        })

        document.body.appendChild(form)
        form.submit()
      } else if (selectedPaymentProvider === 'newebpay') {
        // NewebPay 結帳
        const res = await fetch('/api/payments/newebpay/create', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            planId: selectedPlan,
            paymentMethods: selectedPaymentMethods,
            email: user.email,
            returnUrl: `${window.location.origin}/payments/newebpay/return`,
            ...utmParams
          })
        })

        const data = await res.json()
        if (data.error) throw new Error(data.error)

        // 創建並提交表單到 NewebPay
        const form = document.createElement('form')
        form.method = 'POST'
        form.action = data.paymentUrl
        form.style.display = 'none'

        Object.entries(data.formParams).forEach(([key, value]) => {
          const input = document.createElement('input')
          input.type = 'hidden'
          input.name = key
          input.value = value as string
          form.appendChild(input)
        })

        document.body.appendChild(form)
        form.submit()
      }
    } catch (error) {
      console.error('Subscription error:', error)
      toast.error('訂閱失敗，請稍後再試')
    } finally {
      setProcessingPlan(null)
    }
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
        {/* Header */}
        <div className="text-center mb-12">
          <h1 className="text-4xl md:text-5xl font-bold mb-4">
            選擇你的學習方案
          </h1>
          <p className="text-xl text-gray-400 max-w-2xl mx-auto">
            開始你的專業吉他學習之旅，解鎖所有課程和功能
          </p>
        </div>

        <div className="max-w-6xl mx-auto">
          {/* Step 1: 選擇方案 */}
          <div className="mb-12">
            <h2 className="text-2xl font-bold mb-6">1. 選擇方案</h2>
            <div className="grid md:grid-cols-2 gap-6">
              {plans.map((plan) => (
                <Card 
                  key={plan.id} 
                  className={`relative cursor-pointer transition-all ${
                    selectedPlan === plan.id 
                      ? 'ring-2 ring-green-500 bg-gray-800' 
                      : 'bg-gray-900 border-gray-700 hover:border-gray-600'
                  } ${plan.popular ? 'scale-105' : ''}`}
                  onClick={() => handlePlanSelect(plan.id)}
                >
                  {plan.popular && (
                    <div className="absolute -top-4 left-1/2 transform -translate-x-1/2">
                      <Badge className="bg-green-500 text-white px-4 py-1">
                        <Crown className="h-4 w-4 mr-1" />
                        最受歡迎
                      </Badge>
                    </div>
                  )}

                  <CardHeader className="text-center pb-4">
                    <CardTitle className="text-xl font-bold text-white">
                      {plan.name}
                    </CardTitle>
                    <p className="text-gray-400 text-sm">{plan.description}</p>
                    
                    <div className="mt-4">
                      <div className="flex items-baseline justify-center">
                        <span className="text-3xl font-bold text-white">
                          NT${plan.price.toLocaleString()}
                        </span>
                        <span className="text-gray-400 ml-2">/ {plan.interval === 'month' ? '月' : '年'}</span>
                      </div>
                    </div>
                  </CardHeader>

                  <CardContent>
                    <ul className="space-y-2">
                      {plan.features.slice(0, 4).map((feature, index) => (
                        <li key={index} className="flex items-start space-x-2 text-sm">
                          <Check className="h-4 w-4 text-green-400 mt-0.5 flex-shrink-0" />
                          <span className="text-gray-300">{feature}</span>
                        </li>
                      ))}
                      {plan.features.length > 4 && (
                        <li className="text-sm text-gray-500">
                          +{plan.features.length - 4} 項功能
                        </li>
                      )}
                    </ul>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>

          {/* Step 2: 選擇付款方式 */}
          {selectedPlan && (
            <div className="mb-12">
              <h2 className="text-2xl font-bold mb-6">2. 選擇付款方式</h2>
              
              <Tabs value={selectedPaymentProvider} onValueChange={setSelectedPaymentProvider}>
                <TabsList className="grid w-full grid-cols-3 bg-gray-800">
                  {paymentProviders.map((provider) => (
                    <TabsTrigger 
                      key={provider.id} 
                      value={provider.id}
                      className="flex items-center space-x-2"
                    >
                      {provider.icon}
                      <span>{provider.name}</span>
                    </TabsTrigger>
                  ))}
                </TabsList>

                {paymentProviders.map((provider) => (
                  <TabsContent key={provider.id} value={provider.id} className="mt-6">
                    <Card className="bg-gray-900 border-gray-700">
                      <CardHeader>
                        <CardTitle className="flex items-center space-x-2">
                          {provider.icon}
                          <span>{provider.name}</span>
                        </CardTitle>
                        <p className="text-gray-400">{provider.description}</p>
                      </CardHeader>
                      
                      {provider.id !== 'stripe' && (
                        <CardContent>
                          <h4 className="font-semibold mb-3">選擇付款方式：</h4>
                          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                            {provider.methods?.map((method) => {
                              const methodInfo = paymentMethodOptions[method]
                              return (
                                <div 
                                  key={method}
                                  className="flex items-center space-x-2 p-3 border border-gray-600 rounded-lg cursor-pointer hover:border-gray-500"
                                  onClick={() => handlePaymentMethodToggle(method)}
                                >
                                  <Checkbox 
                                    checked={selectedPaymentMethods.includes(method)}
                                    onChange={() => handlePaymentMethodToggle(method)}
                                  />
                                  <span className="text-lg">{methodInfo?.icon}</span>
                                  <span className="text-sm">{methodInfo?.name}</span>
                                </div>
                              )
                            })}
                          </div>
                          {selectedPaymentMethods.length === 0 && (
                            <p className="text-yellow-400 text-sm mt-2">
                              未選擇時將啟用所有付款方式
                            </p>
                          )}
                        </CardContent>
                      )}
                    </Card>
                  </TabsContent>
                ))}
              </Tabs>
            </div>
          )}

          {/* Step 3: 確認訂閱 */}
          {selectedPlan && (
            <div className="text-center">
              <h2 className="text-2xl font-bold mb-6">3. 確認訂閱</h2>
              
              <div className="bg-gray-900 rounded-lg p-6 max-w-md mx-auto mb-6">
                <h3 className="font-semibold mb-2">訂單摘要</h3>
                <div className="flex justify-between items-center mb-2">
                  <span>方案：</span>
                  <span>{plans.find(p => p.id === selectedPlan)?.name}</span>
                </div>
                <div className="flex justify-between items-center mb-2">
                  <span>金額：</span>
                  <span className="font-bold">NT${plans.find(p => p.id === selectedPlan)?.price.toLocaleString()}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span>付款方式：</span>
                  <span>{paymentProviders.find(p => p.id === selectedPaymentProvider)?.name}</span>
                </div>
              </div>

              <Button
                onClick={handleSubscribe}
                disabled={!!processingPlan}
                className="bg-green-500 hover:bg-green-600 text-white px-8 py-3 text-lg font-semibold"
                size="lg"
              >
                {processingPlan ? (
                  <div className="flex items-center">
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                    處理中...
                  </div>
                ) : (
                  <>
                    <Zap className="h-5 w-5 mr-2" />
                    確認訂閱
                  </>
                )}
              </Button>

              <p className="text-gray-500 text-sm mt-4">
                點擊「確認訂閱」即表示您同意我們的服務條款和隱私政策
              </p>
            </div>
          )}
        </div>

        {/* Features Section */}
        <div className="mt-20">
          <h2 className="text-3xl font-bold text-center mb-12">為什麼選擇 MAGE Guitar？</h2>
          <div className="grid md:grid-cols-3 gap-8 max-w-4xl mx-auto">
            <div className="text-center">
              <div className="bg-green-500/20 rounded-full w-16 h-16 flex items-center justify-center mx-auto mb-4">
                <Star className="h-8 w-8 text-green-400" />
              </div>
              <h3 className="text-xl font-semibold mb-2">專業教學</h3>
              <p className="text-gray-400">由經驗豐富的吉他老師精心設計的課程內容</p>
            </div>
            <div className="text-center">
              <div className="bg-blue-500/20 rounded-full w-16 h-16 flex items-center justify-center mx-auto mb-4">
                <Zap className="h-8 w-8 text-blue-400" />
              </div>
              <h3 className="text-xl font-semibold mb-2">互動學習</h3>
              <p className="text-gray-400">即時回饋、作品分享和社群互動功能</p>
            </div>
            <div className="text-center">
              <div className="bg-purple-500/20 rounded-full w-16 h-16 flex items-center justify-center mx-auto mb-4">
                <Crown className="h-8 w-8 text-purple-400" />
              </div>
              <h3 className="text-xl font-semibold mb-2">個人化</h3>
              <p className="text-gray-400">根據你的程度和喜好量身打造學習路徑</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
