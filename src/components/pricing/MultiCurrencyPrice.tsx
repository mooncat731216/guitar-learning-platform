'use client'

import { useState, useEffect } from 'react'
import { Globe, TrendingUp, TrendingDown } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { 
  DropdownMenu, 
  DropdownMenuContent, 
  DropdownMenuItem, 
  DropdownMenuTrigger 
} from '@/components/ui/dropdown-menu'
import { Skeleton } from '@/components/ui/skeleton'
import { formatCurrency, getLocaleCurrency, localeInfo, type Locale } from '@/lib/i18n'

interface Price {
  currency: string
  amount_cents: number
  amount: number
  formatted_amount: string
  display_currency: string
  is_converted: boolean
  stripe_price_id?: string
  ecpay_item_id?: string
  newebpay_item_id?: string
}

interface MultiCurrencyPriceProps {
  entity: string // 'plan', 'course', 'bundle'
  entityId: string
  locale?: Locale
  showCurrencySelector?: boolean
  showConversionNote?: boolean
  className?: string
  size?: 'sm' | 'md' | 'lg'
}

export function MultiCurrencyPrice({
  entity,
  entityId,
  locale = 'zh-Hant',
  showCurrencySelector = true,
  showConversionNote = true,
  className = '',
  size = 'md'
}: MultiCurrencyPriceProps) {
  const [prices, setPrices] = useState<Price[]>([])
  const [selectedCurrency, setSelectedCurrency] = useState<string>(getLocaleCurrency(locale))
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    loadPrices()
  }, [entity, entityId, selectedCurrency, locale])

  const loadPrices = async () => {
    try {
      setLoading(true)
      setError(null)

      const params = new URLSearchParams({
        entity,
        entity_id: entityId,
        currency: selectedCurrency,
        locale
      })

      const response = await fetch(`/api/prices?${params}`)
      
      if (!response.ok) {
        throw new Error('Failed to load prices')
      }

      const data = await response.json()
      setPrices(data.prices || [])

    } catch (error) {
      console.error('Error loading prices:', error)
      setError('載入價格失敗')
    } finally {
      setLoading(false)
    }
  }

  const currentPrice = prices.find(p => p.currency === selectedCurrency)
  const availableCurrencies = ['TWD', 'USD', 'JPY', 'KRW']

  const getSizeClasses = () => {
    switch (size) {
      case 'sm':
        return {
          price: 'text-lg font-semibold',
          currency: 'text-xs',
          note: 'text-xs'
        }
      case 'lg':
        return {
          price: 'text-3xl font-bold',
          currency: 'text-sm',
          note: 'text-sm'
        }
      default:
        return {
          price: 'text-2xl font-bold',
          currency: 'text-sm',
          note: 'text-sm'
        }
    }
  }

  const sizeClasses = getSizeClasses()

  if (loading) {
    return (
      <div className={`flex items-center space-x-2 ${className}`}>
        <Skeleton className="h-8 w-24" />
        {showCurrencySelector && <Skeleton className="h-6 w-16" />}
      </div>
    )
  }

  if (error || !currentPrice) {
    return (
      <div className={`text-gray-500 ${className}`}>
        <span className={sizeClasses.price}>價格載入失敗</span>
      </div>
    )
  }

  return (
    <div className={`flex flex-col space-y-2 ${className}`}>
      <div className="flex items-center space-x-3">
        {/* 主要價格顯示 */}
        <div className="flex items-baseline space-x-1">
          <span className={`${sizeClasses.price} text-green-400`}>
            {currentPrice.formatted_amount}
          </span>
          
          {currentPrice.is_converted && showConversionNote && (
            <Badge variant="outline" className="text-xs">
              <TrendingUp className="h-3 w-3 mr-1" />
              轉換
            </Badge>
          )}
        </div>

        {/* 貨幣選擇器 */}
        {showCurrencySelector && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="h-8">
                <Globe className="h-3 w-3 mr-1" />
                {selectedCurrency}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {availableCurrencies.map(currency => (
                <DropdownMenuItem
                  key={currency}
                  onClick={() => setSelectedCurrency(currency)}
                  className={selectedCurrency === currency ? 'bg-gray-100' : ''}
                >
                  <div className="flex items-center justify-between w-full">
                    <span>{currency}</span>
                    <span className="text-xs text-gray-500 ml-2">
                      {getCurrencyName(currency)}
                    </span>
                  </div>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      {/* 轉換說明 */}
      {currentPrice.is_converted && showConversionNote && (
        <div className={`text-gray-400 ${sizeClasses.note} flex items-center space-x-1`}>
          <TrendingUp className="h-3 w-3" />
          <span>價格已根據匯率轉換，實際扣款以支付商為準</span>
        </div>
      )}

      {/* 其他貨幣參考 */}
      {size === 'lg' && (
        <div className="flex flex-wrap gap-2 mt-2">
          {prices
            .filter(p => p.currency !== selectedCurrency)
            .slice(0, 3)
            .map(price => (
              <div
                key={price.currency}
                className="text-xs text-gray-500 bg-gray-100 px-2 py-1 rounded"
              >
                {price.formatted_amount}
              </div>
            ))}
        </div>
      )}
    </div>
  )
}

// 貨幣名稱對照
function getCurrencyName(currency: string): string {
  const names: Record<string, string> = {
    'TWD': '新台幣',
    'USD': '美元',
    'JPY': '日圓',
    'KRW': '韓元'
  }
  
  return names[currency] || currency
}

// 簡化版價格顯示組件
export function SimplePrice({
  amount,
  currency,
  locale = 'zh-Hant',
  size = 'md',
  className = ''
}: {
  amount: number
  currency: string
  locale?: Locale
  size?: 'sm' | 'md' | 'lg'
  className?: string
}) {
  const formatted = formatCurrency(amount, locale, currency)
  
  const sizeClass = {
    'sm': 'text-sm',
    'md': 'text-lg font-semibold',
    'lg': 'text-2xl font-bold'
  }[size]

  return (
    <span className={`${sizeClass} text-green-400 ${className}`}>
      {formatted}
    </span>
  )
}

// 價格比較組件
export function PriceComparison({
  originalPrice,
  currentPrice,
  currency,
  locale = 'zh-Hant',
  className = ''
}: {
  originalPrice: number
  currentPrice: number
  currency: string
  locale?: Locale
  className?: string
}) {
  const savings = originalPrice - currentPrice
  const discountPercentage = Math.round((savings / originalPrice) * 100)
  
  const formatPrice = (amount: number) => formatCurrency(amount, locale, currency)

  return (
    <div className={`flex items-center space-x-2 ${className}`}>
      <span className="text-2xl font-bold text-green-400">
        {formatPrice(currentPrice)}
      </span>
      
      {savings > 0 && (
        <>
          <span className="text-lg text-gray-500 line-through">
            {formatPrice(originalPrice)}
          </span>
          
          <Badge className="bg-red-500 text-white">
            <TrendingDown className="h-3 w-3 mr-1" />
            省 {discountPercentage}%
          </Badge>
        </>
      )}
    </div>
  )
}

// 價格載入骨架
export function PriceSkeleton({ 
  size = 'md',
  showCurrencySelector = true,
  className = ''
}: {
  size?: 'sm' | 'md' | 'lg'
  showCurrencySelector?: boolean
  className?: string
}) {
  const skeletonHeight = {
    'sm': 'h-5',
    'md': 'h-8',
    'lg': 'h-12'
  }[size]

  return (
    <div className={`flex items-center space-x-2 ${className}`}>
      <Skeleton className={`${skeletonHeight} w-24`} />
      {showCurrencySelector && <Skeleton className="h-6 w-16" />}
    </div>
  )
}

// Hook for price data
export function usePrice(entity: string, entityId: string, currency: string) {
  const [price, setPrice] = useState<Price | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const loadPrice = async () => {
      try {
        setLoading(true)
        setError(null)

        const params = new URLSearchParams({
          entity,
          entity_id: entityId,
          currency
        })

        const response = await fetch(`/api/prices?${params}`)
        
        if (!response.ok) {
          throw new Error('Failed to load price')
        }

        const data = await response.json()
        const targetPrice = data.prices?.find((p: Price) => p.currency === currency)
        setPrice(targetPrice || null)

      } catch (error) {
        console.error('Error loading price:', error)
        setError('載入價格失敗')
      } finally {
        setLoading(false)
      }
    }

    if (entity && entityId && currency) {
      loadPrice()
    }
  }, [entity, entityId, currency])

  return { price, loading, error }
}
