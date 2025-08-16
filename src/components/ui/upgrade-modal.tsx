'use client'

import { useState } from 'react'
import { X, Crown, Check } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Plan, getPlanDisplayName, getPlanFeatures } from '@/lib/access'

interface UpgradeModalProps {
  isOpen: boolean
  onClose: () => void
  requiredPlan?: Plan
  message?: string
}

export function UpgradeModal({ 
  isOpen, 
  onClose, 
  requiredPlan = 'monthly',
  message = '需要訂閱才能觀看此內容'
}: UpgradeModalProps) {
  const [isLoading, setIsLoading] = useState(false)

  if (!isOpen) return null

  const handleSubscribe = async (plan: 'monthly' | 'yearly') => {
    setIsLoading(true)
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
      alert('訂閱過程中發生錯誤，請稍後再試')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-gray-900 rounded-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-gray-800">
          <div className="flex items-center space-x-2">
            <Crown className="h-6 w-6 text-yellow-500" />
            <h2 className="text-xl font-bold text-white">升級訂閱</h2>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={onClose}
            className="text-gray-400 hover:text-white"
          >
            <X className="h-5 w-5" />
          </Button>
        </div>

        {/* Content */}
        <div className="p-6">
          <div className="text-center mb-8">
            <p className="text-gray-300 text-lg mb-2">{message}</p>
            <p className="text-gray-400">
              選擇適合的訂閱方案，立即解鎖更多精彩內容
            </p>
          </div>

          {/* Plans */}
          <div className="grid md:grid-cols-2 gap-6">
            {/* Monthly Plan */}
            <div className={`relative border rounded-lg p-6 ${
              requiredPlan === 'monthly' 
                ? 'border-green-500 bg-green-500/10' 
                : 'border-gray-700 bg-gray-800'
            }`}>
              {requiredPlan === 'monthly' && (
                <Badge className="absolute -top-2 left-4 bg-green-500 text-white">
                  建議方案
                </Badge>
              )}
              
              <div className="text-center mb-6">
                <h3 className="text-xl font-bold text-white mb-2">月度訂閱</h3>
                <div className="text-3xl font-bold text-white mb-1">
                  NT$ 299
                  <span className="text-lg font-normal text-gray-400">/月</span>
                </div>
                <p className="text-gray-400 text-sm">隨時可取消</p>
              </div>

              <ul className="space-y-3 mb-6">
                {getPlanFeatures('monthly').map((feature, index) => (
                  <li key={index} className="flex items-center space-x-2 text-gray-300">
                    <Check className="h-4 w-4 text-green-500 flex-shrink-0" />
                    <span className="text-sm">{feature}</span>
                  </li>
                ))}
              </ul>

              <Button
                onClick={() => handleSubscribe('monthly')}
                disabled={isLoading}
                className="w-full bg-green-500 hover:bg-green-600 text-white"
              >
                {isLoading ? '處理中...' : '立即訂閱'}
              </Button>
            </div>

            {/* Yearly Plan */}
            <div className={`relative border rounded-lg p-6 ${
              requiredPlan === 'yearly' 
                ? 'border-yellow-500 bg-yellow-500/10' 
                : 'border-gray-700 bg-gray-800'
            }`}>
              {requiredPlan === 'yearly' && (
                <Badge className="absolute -top-2 left-4 bg-yellow-500 text-black">
                  需要此方案
                </Badge>
              )}
              
              <Badge className="absolute -top-2 right-4 bg-blue-500 text-white">
                省 17%
              </Badge>
              
              <div className="text-center mb-6">
                <h3 className="text-xl font-bold text-white mb-2">年度訂閱</h3>
                <div className="text-3xl font-bold text-white mb-1">
                  NT$ 2,990
                  <span className="text-lg font-normal text-gray-400">/年</span>
                </div>
                <p className="text-gray-400 text-sm">
                  相當於每月 NT$ 249
                </p>
              </div>

              <ul className="space-y-3 mb-6">
                {getPlanFeatures('yearly').map((feature, index) => (
                  <li key={index} className="flex items-center space-x-2 text-gray-300">
                    <Check className="h-4 w-4 text-green-500 flex-shrink-0" />
                    <span className="text-sm">{feature}</span>
                  </li>
                ))}
              </ul>

              <Button
                onClick={() => handleSubscribe('yearly')}
                disabled={isLoading}
                className="w-full bg-yellow-500 hover:bg-yellow-600 text-black font-medium"
              >
                {isLoading ? '處理中...' : '立即訂閱'}
              </Button>
            </div>
          </div>

          {/* Footer */}
          <div className="mt-8 text-center">
            <p className="text-gray-400 text-sm mb-4">
              所有方案都包含 7 天免費試用期
            </p>
            <div className="flex justify-center space-x-4 text-xs text-gray-500">
              <span>安全付款</span>
              <span>•</span>
              <span>隨時取消</span>
              <span>•</span>
              <span>24/7 客服支援</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
