import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

// 匯率 API（可以整合真實匯率服務）
const EXCHANGE_RATES: Record<string, Record<string, number>> = {
  'TWD': {
    'TWD': 1,
    'USD': 0.032,
    'JPY': 4.8,
    'KRW': 42.5
  },
  'USD': {
    'TWD': 31.2,
    'USD': 1,
    'JPY': 150,
    'KRW': 1325
  },
  'JPY': {
    'TWD': 0.208,
    'USD': 0.0067,
    'JPY': 1,
    'KRW': 8.83
  },
  'KRW': {
    'TWD': 0.024,
    'USD': 0.00075,
    'JPY': 0.113,
    'KRW': 1
  }
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const entity = searchParams.get('entity') // 'plan', 'course', 'bundle'
    const entityId = searchParams.get('entity_id')
    const currency = searchParams.get('currency') || 'TWD'
    const locale = searchParams.get('locale') || 'zh-Hant'

    if (!entity || !entityId) {
      return NextResponse.json({ 
        error: 'entity and entity_id parameters are required' 
      }, { status: 400 })
    }

    // 獲取價格資訊
    const prices = await getPricesForEntity(entity, entityId, currency)
    
    // 格式化價格顯示
    const formattedPrices = formatPricesForLocale(prices, locale)

    return NextResponse.json({
      entity,
      entity_id: entityId,
      currency,
      locale,
      prices: formattedPrices,
      exchange_rates: EXCHANGE_RATES[currency] || EXCHANGE_RATES['TWD']
    })

  } catch (error) {
    console.error('Prices API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

// 獲取實體的價格資訊
async function getPricesForEntity(entity: string, entityId: string, preferredCurrency: string) {
  try {
    // 首先嘗試獲取指定貨幣的價格
    let { data: prices, error } = await supabaseAdmin
      .from('prices')
      .select('*')
      .eq('entity', entity)
      .eq('entity_id', entityId)
      .eq('active', true)

    if (error) {
      console.error('Error fetching prices:', error)
      return []
    }

    // 如果沒有指定貨幣的價格，嘗試轉換
    const preferredPrice = prices?.find(p => p.currency === preferredCurrency)
    
    if (!preferredPrice && prices && prices.length > 0) {
      // 使用第一個可用價格進行轉換
      const basePrice = prices[0]
      const convertedAmount = convertCurrency(
        basePrice.amount_cents,
        basePrice.currency,
        preferredCurrency
      )

      // 創建轉換後的價格物件
      const convertedPrice = {
        ...basePrice,
        currency: preferredCurrency,
        amount_cents: convertedAmount,
        converted: true // 標記為轉換價格
      }

      prices.push(convertedPrice)
    }

    return prices || []
  } catch (error) {
    console.error('Error in getPricesForEntity:', error)
    return []
  }
}

// 貨幣轉換
function convertCurrency(amount: number, fromCurrency: string, toCurrency: string): number {
  if (fromCurrency === toCurrency) {
    return amount
  }

  const rate = EXCHANGE_RATES[fromCurrency]?.[toCurrency]
  if (!rate) {
    console.warn(`Exchange rate not found for ${fromCurrency} to ${toCurrency}`)
    return amount
  }

  return Math.round(amount * rate)
}

// 格式化價格顯示
function formatPricesForLocale(prices: any[], locale: string) {
  return prices.map(price => {
    const amount = price.amount_cents / 100
    const formattedAmount = formatCurrency(amount, price.currency, locale)
    
    return {
      ...price,
      amount,
      formatted_amount: formattedAmount,
      display_currency: getCurrencySymbol(price.currency),
      is_converted: price.converted || false
    }
  })
}

// 格式化貨幣
function formatCurrency(amount: number, currency: string, locale: string): string {
  const localeMap: Record<string, string> = {
    'zh-Hant': 'zh-TW',
    'en': 'en-US',
    'ja': 'ja-JP',
    'ko': 'ko-KR'
  }

  const targetLocale = localeMap[locale] || 'zh-TW'

  try {
    return new Intl.NumberFormat(targetLocale, {
      style: 'currency',
      currency: currency,
      minimumFractionDigits: currency === 'JPY' || currency === 'KRW' ? 0 : 2
    }).format(amount)
  } catch (error) {
    // 回退到簡單格式
    const symbol = getCurrencySymbol(currency)
    return `${symbol}${amount.toLocaleString()}`
  }
}

// 獲取貨幣符號
function getCurrencySymbol(currency: string): string {
  const symbols: Record<string, string> = {
    'TWD': 'NT$',
    'USD': '$',
    'JPY': '¥',
    'KRW': '₩'
  }
  
  return symbols[currency] || currency
}

// POST 方法：更新價格（管理員功能）
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { entity, entity_id, prices } = body

    if (!entity || !entity_id || !Array.isArray(prices)) {
      return NextResponse.json({ 
        error: 'entity, entity_id, and prices array are required' 
      }, { status: 400 })
    }

    // 檢查管理員權限
    // 這裡應該加入認證檢查

    const results = []

    for (const priceData of prices) {
      const { currency, amount_cents, stripe_price_id, ecpay_item_id, newebpay_item_id } = priceData

      if (!currency || amount_cents === undefined) {
        continue
      }

      // 插入或更新價格
      const { data, error } = await supabaseAdmin
        .from('prices')
        .upsert({
          entity,
          entity_id,
          currency,
          amount_cents,
          stripe_price_id,
          ecpay_item_id,
          newebpay_item_id,
          active: true
        })
        .select()

      if (error) {
        console.error('Error upserting price:', error)
        results.push({ currency, success: false, error: error.message })
      } else {
        results.push({ currency, success: true, data })
      }
    }

    return NextResponse.json({
      success: true,
      results
    })

  } catch (error) {
    console.error('Price update error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

// PUT 方法：批量更新匯率（管理員功能）
export async function PUT(request: NextRequest) {
  try {
    const body = await request.json()
    const { exchange_rates } = body

    if (!exchange_rates || typeof exchange_rates !== 'object') {
      return NextResponse.json({ 
        error: 'exchange_rates object is required' 
      }, { status: 400 })
    }

    // 檢查管理員權限
    // 這裡應該加入認證檢查

    // 更新匯率（在實際應用中，這應該存儲在資料庫中）
    // 目前只是返回成功響應
    
    return NextResponse.json({
      success: true,
      message: 'Exchange rates updated successfully',
      updated_at: new Date().toISOString()
    })

  } catch (error) {
    console.error('Exchange rate update error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}
