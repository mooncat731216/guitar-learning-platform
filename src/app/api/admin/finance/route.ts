import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export async function GET(request: NextRequest) {
  try {
    // 檢查管理員權限
    const { data: { user }, error: authError } = await supabaseAdmin.auth.getUser()
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { data: profile } = await supabaseAdmin
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single()

    if (profile?.role !== 'admin') {
      return NextResponse.json({ error: 'Admin access required' }, { status: 403 })
    }

    const { searchParams } = new URL(request.url)
    const startDate = searchParams.get('start_date')
    const endDate = searchParams.get('end_date')
    const provider = searchParams.get('provider') // 'stripe', 'ecpay', 'newebpay', 'all'
    const format = searchParams.get('format') || 'json' // 'json', 'csv'
    const type = searchParams.get('type') || 'summary' // 'summary', 'detailed', 'reconciliation'

    // 預設日期範圍（最近 30 天）
    const defaultEndDate = new Date()
    const defaultStartDate = new Date()
    defaultStartDate.setDate(defaultStartDate.getDate() - 30)

    const start = startDate ? new Date(startDate) : defaultStartDate
    const end = endDate ? new Date(endDate) : defaultEndDate

    let data: any = {}

    switch (type) {
      case 'summary':
        data = await getFinanceSummary(start, end, provider)
        break
      case 'detailed':
        data = await getDetailedTransactions(start, end, provider)
        break
      case 'reconciliation':
        data = await getReconciliationReport(start, end, provider)
        break
      default:
        return NextResponse.json({ error: 'Invalid report type' }, { status: 400 })
    }

    // 返回 CSV 格式
    if (format === 'csv') {
      const csv = convertToCSV(data, type)
      return new NextResponse(csv, {
        headers: {
          'Content-Type': 'text/csv',
          'Content-Disposition': `attachment; filename="finance-${type}-${start.toISOString().split('T')[0]}-${end.toISOString().split('T')[0]}.csv"`
        }
      })
    }

    // 返回 JSON 格式
    return NextResponse.json({
      type,
      period: {
        start: start.toISOString(),
        end: end.toISOString()
      },
      provider,
      data,
      generated_at: new Date().toISOString()
    })

  } catch (error) {
    console.error('Finance API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

// 財務摘要報告
async function getFinanceSummary(startDate: Date, endDate: Date, provider?: string) {
  const summary = {
    subscriptions: await getSubscriptionSummary(startDate, endDate, provider),
    bundles: await getBundleSummary(startDate, endDate, provider),
    total: { revenue: 0, transactions: 0, refunds: 0 }
  }

  // 計算總計
  summary.total.revenue = summary.subscriptions.revenue + summary.bundles.revenue
  summary.total.transactions = summary.subscriptions.transactions + summary.bundles.transactions
  summary.total.refunds = summary.subscriptions.refunds + summary.bundles.refunds

  return summary
}

// 訂閱摘要
async function getSubscriptionSummary(startDate: Date, endDate: Date, provider?: string) {
  let query = supabaseAdmin
    .from('user_subscriptions')
    .select(`
      payment_method,
      plans (price_cents, currency),
      created_at
    `)
    .gte('created_at', startDate.toISOString())
    .lte('created_at', endDate.toISOString())
    .eq('status', 'active')

  if (provider && provider !== 'all') {
    query = query.eq('payment_method', provider)
  }

  const { data: subscriptions, error } = await query

  if (error) {
    console.error('Error fetching subscription summary:', error)
    return { revenue: 0, transactions: 0, refunds: 0, by_currency: {} }
  }

  const summary = {
    revenue: 0,
    transactions: subscriptions?.length || 0,
    refunds: 0, // 訂閱退款需要另外查詢
    by_currency: {} as Record<string, { revenue: number, count: number }>
  }

  subscriptions?.forEach(sub => {
    const amount = sub.plans.price_cents / 100
    const currency = sub.plans.currency

    summary.revenue += amount

    if (!summary.by_currency[currency]) {
      summary.by_currency[currency] = { revenue: 0, count: 0 }
    }
    summary.by_currency[currency].revenue += amount
    summary.by_currency[currency].count += 1
  })

  return summary
}

// 組合包摘要
async function getBundleSummary(startDate: Date, endDate: Date, provider?: string) {
  let query = supabaseAdmin
    .from('bundle_purchases')
    .select('*')
    .gte('purchased_at', startDate.toISOString())
    .lte('purchased_at', endDate.toISOString())
    .eq('status', 'completed')

  if (provider && provider !== 'all') {
    query = query.eq('payment_method', provider)
  }

  const { data: purchases, error } = await query

  if (error) {
    console.error('Error fetching bundle summary:', error)
    return { revenue: 0, transactions: 0, refunds: 0, by_currency: {} }
  }

  const summary = {
    revenue: 0,
    transactions: purchases?.length || 0,
    refunds: 0,
    by_currency: {} as Record<string, { revenue: number, count: number }>
  }

  purchases?.forEach(purchase => {
    const amount = purchase.price_paid_cents / 100
    const currency = purchase.currency

    summary.revenue += amount

    if (!summary.by_currency[currency]) {
      summary.by_currency[currency] = { revenue: 0, count: 0 }
    }
    summary.by_currency[currency].revenue += amount
    summary.by_currency[currency].count += 1
  })

  return summary
}

// 詳細交易記錄
async function getDetailedTransactions(startDate: Date, endDate: Date, provider?: string) {
  const transactions = []

  // 獲取訂閱交易
  let subQuery = supabaseAdmin
    .from('user_subscriptions')
    .select(`
      id,
      user_id,
      payment_method,
      stripe_subscription_id,
      payment_intent_id,
      created_at,
      plans (name, price_cents, currency),
      profiles (full_name, email)
    `)
    .gte('created_at', startDate.toISOString())
    .lte('created_at', endDate.toISOString())
    .eq('status', 'active')

  if (provider && provider !== 'all') {
    subQuery = subQuery.eq('payment_method', provider)
  }

  const { data: subscriptions } = await subQuery

  subscriptions?.forEach(sub => {
    transactions.push({
      id: `SUB-${sub.id}`,
      type: 'subscription',
      user_id: sub.user_id,
      user_name: sub.profiles.full_name,
      user_email: sub.profiles.email,
      item_name: sub.plans.name,
      amount_cents: sub.plans.price_cents,
      currency: sub.plans.currency,
      payment_method: sub.payment_method,
      transaction_id: sub.stripe_subscription_id || sub.payment_intent_id,
      created_at: sub.created_at,
      status: 'completed'
    })
  })

  // 獲取組合包交易
  let bundleQuery = supabaseAdmin
    .from('bundle_purchases')
    .select(`
      *,
      bundles (title),
      profiles (full_name, email)
    `)
    .gte('purchased_at', startDate.toISOString())
    .lte('purchased_at', endDate.toISOString())
    .eq('status', 'completed')

  if (provider && provider !== 'all') {
    bundleQuery = bundleQuery.eq('payment_method', provider)
  }

  const { data: bundles } = await bundleQuery

  bundles?.forEach(bundle => {
    transactions.push({
      id: `BUNDLE-${bundle.id}`,
      type: 'bundle',
      user_id: bundle.user_id,
      user_name: bundle.profiles.full_name,
      user_email: bundle.profiles.email,
      item_name: bundle.bundles.title,
      amount_cents: bundle.price_paid_cents,
      currency: bundle.currency,
      payment_method: bundle.payment_method,
      transaction_id: bundle.payment_intent_id,
      created_at: bundle.purchased_at,
      status: bundle.status
    })
  })

  // 按時間排序
  transactions.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())

  return transactions
}

// 對賬報告
async function getReconciliationReport(startDate: Date, endDate: Date, provider?: string) {
  const transactions = await getDetailedTransactions(startDate, endDate, provider)
  
  const report = {
    summary: {
      total_transactions: transactions.length,
      total_amount: 0,
      by_provider: {} as Record<string, { count: number, amount: number }>,
      by_currency: {} as Record<string, { count: number, amount: number }>
    },
    discrepancies: [] as any[],
    missing_transactions: [] as any[]
  }

  // 計算摘要
  transactions.forEach(tx => {
    const amount = tx.amount_cents / 100
    report.summary.total_amount += amount

    // 按支付商統計
    if (!report.summary.by_provider[tx.payment_method]) {
      report.summary.by_provider[tx.payment_method] = { count: 0, amount: 0 }
    }
    report.summary.by_provider[tx.payment_method].count += 1
    report.summary.by_provider[tx.payment_method].amount += amount

    // 按貨幣統計
    if (!report.summary.by_currency[tx.currency]) {
      report.summary.by_currency[tx.currency] = { count: 0, amount: 0 }
    }
    report.summary.by_currency[tx.currency].count += 1
    report.summary.by_currency[tx.currency].amount += amount
  })

  // 檢查異常交易（這裡可以加入更複雜的對賬邏輯）
  transactions.forEach(tx => {
    // 檢查缺少交易 ID 的記錄
    if (!tx.transaction_id) {
      report.missing_transactions.push({
        id: tx.id,
        type: tx.type,
        amount: tx.amount_cents / 100,
        currency: tx.currency,
        created_at: tx.created_at,
        issue: 'Missing transaction ID'
      })
    }

    // 檢查異常金額（例如：金額為 0）
    if (tx.amount_cents <= 0) {
      report.discrepancies.push({
        id: tx.id,
        type: tx.type,
        amount: tx.amount_cents / 100,
        currency: tx.currency,
        created_at: tx.created_at,
        issue: 'Invalid amount'
      })
    }
  })

  return report
}

// 轉換為 CSV 格式
function convertToCSV(data: any, type: string): string {
  let csv = ''

  switch (type) {
    case 'summary':
      csv = 'Type,Revenue,Transactions,Currency\n'
      csv += `Subscriptions,${data.subscriptions.revenue},${data.subscriptions.transactions},Mixed\n`
      csv += `Bundles,${data.bundles.revenue},${data.bundles.transactions},Mixed\n`
      csv += `Total,${data.total.revenue},${data.total.transactions},Mixed\n`
      break

    case 'detailed':
      csv = 'ID,Type,User Name,User Email,Item,Amount,Currency,Payment Method,Transaction ID,Date,Status\n'
      data.forEach((tx: any) => {
        csv += `${tx.id},${tx.type},"${tx.user_name}","${tx.user_email}","${tx.item_name}",${tx.amount_cents / 100},${tx.currency},${tx.payment_method},"${tx.transaction_id || ''}",${tx.created_at},${tx.status}\n`
      })
      break

    case 'reconciliation':
      csv = 'Summary\n'
      csv += `Total Transactions,${data.summary.total_transactions}\n`
      csv += `Total Amount,${data.summary.total_amount}\n\n`
      
      csv += 'Provider,Count,Amount\n'
      Object.entries(data.summary.by_provider).forEach(([provider, stats]: [string, any]) => {
        csv += `${provider},${stats.count},${stats.amount}\n`
      })
      
      csv += '\nCurrency,Count,Amount\n'
      Object.entries(data.summary.by_currency).forEach(([currency, stats]: [string, any]) => {
        csv += `${currency},${stats.count},${stats.amount}\n`
      })
      break
  }

  return csv
}
