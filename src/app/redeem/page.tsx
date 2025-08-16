'use client'

import { useState } from 'react'
import { Gift, CheckCircle, XCircle, Loader2, BookOpen, CreditCard, Crown } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Separator } from '@/components/ui/separator'
import Link from 'next/link'
import { toast } from 'sonner'

interface ValidationResult {
  valid: boolean
  type?: string
  target_id?: string
  remaining_uses?: number
  expires_at?: string
  error?: string
  // 額外資訊
  bundle_title?: string
  bundle_description?: string
  bundle_course_count?: number
  bundle_value?: number
  course_title?: string
  course_description?: string
  course_value?: number
  course_difficulty?: number
  plan_name?: string
  plan_description?: string
  plan_value?: number
  plan_duration?: number
}

interface RedemptionResult {
  success: boolean
  message?: string
  error?: string
  granted_access?: any
  redemption_id?: number
}

export default function RedeemPage() {
  const [code, setCode] = useState('')
  const [validating, setValidating] = useState(false)
  const [redeeming, setRedeeming] = useState(false)
  const [validation, setValidation] = useState<ValidationResult | null>(null)
  const [redemption, setRedemption] = useState<RedemptionResult | null>(null)

  const handleCodeChange = (value: string) => {
    setCode(value.toUpperCase().replace(/[^A-Z0-9]/g, ''))
    setValidation(null)
    setRedemption(null)
  }

  const validateCode = async () => {
    if (!code || code.length < 6) {
      toast.error('請輸入有效的兌換碼')
      return
    }

    setValidating(true)
    try {
      const response = await fetch(`/api/redeem?code=${encodeURIComponent(code)}`)
      const result = await response.json()

      if (!response.ok) {
        throw new Error(result.error || 'Validation failed')
      }

      setValidation(result)
      
      if (!result.valid) {
        toast.error(result.error || '兌換碼無效')
      } else {
        toast.success('兌換碼有效！')
      }
    } catch (error) {
      console.error('Validation error:', error)
      toast.error('驗證失敗，請稍後再試')
      setValidation({ valid: false, error: '驗證失敗' })
    } finally {
      setValidating(false)
    }
  }

  const redeemCode = async () => {
    if (!validation?.valid) return

    setRedeeming(true)
    try {
      const response = await fetch('/api/redeem', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code })
      })

      const result = await response.json()

      if (!response.ok) {
        throw new Error(result.error || 'Redemption failed')
      }

      setRedemption(result)
      
      if (result.success) {
        toast.success('兌換成功！')
      } else {
        toast.error(result.error || '兌換失敗')
      }
    } catch (error) {
      console.error('Redemption error:', error)
      toast.error('兌換失敗，請稍後再試')
      setRedemption({ success: false, error: '兌換失敗' })
    } finally {
      setRedeeming(false)
    }
  }

  const getTypeIcon = (type: string) => {
    switch (type) {
      case 'bundle':
        return <BookOpen className="h-5 w-5" />
      case 'course':
        return <BookOpen className="h-5 w-5" />
      case 'plan':
        return <Crown className="h-5 w-5" />
      case 'credit':
        return <CreditCard className="h-5 w-5" />
      default:
        return <Gift className="h-5 w-5" />
    }
  }

  const getTypeLabel = (type: string) => {
    switch (type) {
      case 'bundle':
        return '課程組合包'
      case 'course':
        return '單一課程'
      case 'plan':
        return '訂閱方案'
      case 'credit':
        return '學習點數'
      default:
        return '未知類型'
    }
  }

  const formatPrice = (cents: number, currency: string = 'TWD') => {
    const amount = cents / 100
    return currency === 'TWD' ? `NT$ ${amount.toLocaleString()}` : `$${amount.toFixed(2)}`
  }

  const getDifficultyLabel = (level: number) => {
    switch (level) {
      case 1: return '入門'
      case 2: return '初級'
      case 3: return '中級'
      case 4: return '進階'
      case 5: return '專業'
      default: return '未知'
    }
  }

  return (
    <div className="container mx-auto px-4 py-8 max-w-2xl">
      <div className="text-center mb-8">
        <Gift className="h-12 w-12 mx-auto mb-4 text-green-400" />
        <h1 className="text-3xl font-bold mb-2">兌換序號</h1>
        <p className="text-gray-400">
          輸入您的兌換碼來解鎖課程、組合包或訂閱方案
        </p>
      </div>

      <Card className="bg-gray-900 border-gray-700">
        <CardHeader>
          <CardTitle>輸入兌換碼</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* 兌換碼輸入 */}
          <div className="space-y-4">
            <div className="flex space-x-2">
              <Input
                value={code}
                onChange={(e) => handleCodeChange(e.target.value)}
                placeholder="輸入兌換碼（如：ABC123XY）"
                className="bg-gray-800 border-gray-600 font-mono text-lg tracking-wider"
                maxLength={20}
                disabled={redeeming || (redemption?.success ?? false)}
              />
              <Button
                onClick={validateCode}
                disabled={!code || code.length < 6 || validating || redeeming || (redemption?.success ?? false)}
                variant="outline"
              >
                {validating ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  '驗證'
                )}
              </Button>
            </div>

            <div className="text-xs text-gray-500">
              兌換碼通常為 6-12 位英數字組合，不區分大小寫
            </div>
          </div>

          {/* 驗證結果 */}
          {validation && (
            <div className="space-y-4">
              <Separator />
              
              {validation.valid ? (
                <Alert className="border-green-500 bg-green-500/10">
                  <CheckCircle className="h-4 w-4 text-green-400" />
                  <AlertDescription className="text-green-400">
                    兌換碼有效！點擊下方按鈕完成兌換。
                  </AlertDescription>
                </Alert>
              ) : (
                <Alert className="border-red-500 bg-red-500/10">
                  <XCircle className="h-4 w-4 text-red-400" />
                  <AlertDescription className="text-red-400">
                    {validation.error || '兌換碼無效'}
                  </AlertDescription>
                </Alert>
              )}

              {/* 兌換內容預覽 */}
              {validation.valid && validation.type && (
                <Card className="bg-gray-800 border-gray-600">
                  <CardContent className="p-4">
                    <div className="flex items-start space-x-3">
                      <div className="flex-shrink-0 mt-1">
                        {getTypeIcon(validation.type)}
                      </div>
                      <div className="flex-1">
                        <div className="flex items-center space-x-2 mb-2">
                          <Badge variant="outline">
                            {getTypeLabel(validation.type)}
                          </Badge>
                          {validation.remaining_uses && validation.remaining_uses > 1 && (
                            <Badge variant="secondary">
                              剩餘 {validation.remaining_uses} 次使用
                            </Badge>
                          )}
                        </div>

                        {validation.type === 'bundle' && (
                          <div>
                            <h4 className="font-semibold mb-1">{validation.bundle_title}</h4>
                            <p className="text-sm text-gray-400 mb-2">{validation.bundle_description}</p>
                            <div className="flex items-center space-x-4 text-sm">
                              <span>包含 {validation.bundle_course_count} 門課程</span>
                              {validation.bundle_value && (
                                <span className="text-green-400">
                                  價值 {formatPrice(validation.bundle_value)}
                                </span>
                              )}
                            </div>
                          </div>
                        )}

                        {validation.type === 'course' && (
                          <div>
                            <h4 className="font-semibold mb-1">{validation.course_title}</h4>
                            <p className="text-sm text-gray-400 mb-2">{validation.course_description}</p>
                            <div className="flex items-center space-x-4 text-sm">
                              {validation.course_difficulty && (
                                <Badge variant="outline">
                                  {getDifficultyLabel(validation.course_difficulty)}
                                </Badge>
                              )}
                              {validation.course_value && (
                                <span className="text-green-400">
                                  價值 {formatPrice(validation.course_value)}
                                </span>
                              )}
                            </div>
                          </div>
                        )}

                        {validation.type === 'plan' && (
                          <div>
                            <h4 className="font-semibold mb-1">{validation.plan_name}</h4>
                            <p className="text-sm text-gray-400 mb-2">{validation.plan_description}</p>
                            <div className="flex items-center space-x-4 text-sm">
                              {validation.plan_duration && (
                                <span>{validation.plan_duration} 個月訂閱</span>
                              )}
                              {validation.plan_value && (
                                <span className="text-green-400">
                                  價值 {formatPrice(validation.plan_value)}
                                </span>
                              )}
                            </div>
                          </div>
                        )}

                        {validation.expires_at && (
                          <div className="mt-2 text-xs text-gray-500">
                            有效期至：{new Date(validation.expires_at).toLocaleDateString('zh-TW')}
                          </div>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* 兌換按鈕 */}
              {validation.valid && !redemption && (
                <Button
                  onClick={redeemCode}
                  disabled={redeeming}
                  className="w-full bg-green-500 hover:bg-green-600"
                  size="lg"
                >
                  {redeeming ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      兌換中...
                    </>
                  ) : (
                    <>
                      <Gift className="h-4 w-4 mr-2" />
                      確認兌換
                    </>
                  )}
                </Button>
              )}
            </div>
          )}

          {/* 兌換結果 */}
          {redemption && (
            <div className="space-y-4">
              <Separator />
              
              {redemption.success ? (
                <div className="space-y-4">
                  <Alert className="border-green-500 bg-green-500/10">
                    <CheckCircle className="h-4 w-4 text-green-400" />
                    <AlertDescription className="text-green-400">
                      兌換成功！您的內容已解鎖。
                    </AlertDescription>
                  </Alert>

                  <div className="flex space-x-3">
                    <Link href="/courses" className="flex-1">
                      <Button variant="outline" className="w-full">
                        瀏覽課程
                      </Button>
                    </Link>
                    <Link href="/me" className="flex-1">
                      <Button className="w-full">
                        查看我的內容
                      </Button>
                    </Link>
                  </div>
                </div>
              ) : (
                <Alert className="border-red-500 bg-red-500/10">
                  <XCircle className="h-4 w-4 text-red-400" />
                  <AlertDescription className="text-red-400">
                    {redemption.error || '兌換失敗'}
                  </AlertDescription>
                </Alert>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* 說明 */}
      <Card className="bg-gray-900 border-gray-700 mt-6">
        <CardHeader>
          <CardTitle className="text-lg">使用說明</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-gray-400">
          <div>• 兌換碼不區分大小寫，系統會自動轉換格式</div>
          <div>• 每個兌換碼只能使用指定次數，請妥善保管</div>
          <div>• 兌換後的內容會立即加入您的帳戶</div>
          <div>• 如有問題請聯繫客服支援</div>
        </CardContent>
      </Card>
    </div>
  )
}
