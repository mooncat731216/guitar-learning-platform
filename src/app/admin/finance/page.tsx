'use client'

import { useState, useEffect } from 'react'
import { 
  DollarSign, 
  TrendingUp, 
  Download, 
  Calendar,
  CreditCard,
  Package,
  AlertTriangle,
  FileText
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { 
  Select, 
  SelectContent, 
  SelectItem, 
  SelectTrigger, 
  SelectValue 
} from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Skeleton } from '@/components/ui/skeleton'
import { toast } from 'sonner'

interface FinanceSummary {
  subscriptions: {
    revenue: number
    transactions: number
    refunds: number
    by_currency: Record<string, { revenue: number, count: number }>
  }
  bundles: {
    revenue: number
    transactions: number
    refunds: number
    by_currency: Record<string, { revenue: number, count: number }>
  }
  total: {
    revenue: number
    transactions: number
    refunds: number
  }
}

interface Transaction {
  id: string
  type: string
  user_name: string
  user_email: string
  item_name: string
  amount_cents: number
  currency: string
  payment_method: string
  transaction_id: string
  created_at: string
  status: string
}

export default function FinancePage() {
  const [summary, setSummary] = useState<FinanceSummary | null>(null)
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState('summary')
  
  // 篩選條件
  const [startDate, setStartDate] = useState(() => {
    const date = new Date()
    date.setDate(date.getDate() - 30)
    return date.toISOString().split('T')[0]
  })
  const [endDate, setEndDate] = useState(() => {
    return new Date().toISOString().split('T')[0]
  })
  const [provider, setProvider] = useState('all')

  useEffect(() => {
    loadFinanceData()
  }, [startDate, endDate, provider, activeTab])

  const loadFinanceData = async () => {
    try {
      setLoading(true)

      const params = new URLSearchParams({
        start_date: startDate,
        end_date: endDate,
        provider,
        type: activeTab === 'transactions' ? 'detailed' : 'summary'
      })

      const response = await fetch(`/api/admin/finance?${params}`)
      
      if (!response.ok) {
        throw new Error('Failed to load finance data')
      }

      const data = await response.json()

      if (activeTab === 'transactions') {
        setTransactions(data.data || [])
      } else {
        setSummary(data.data || null)
      }

    } catch (error) {
      console.error('Error loading finance data:', error)
      toast.error('載入財務資料失敗')
    } finally {
      setLoading(false)
    }
  }

  const downloadReport = async (format: 'csv' | 'json') => {
    try {
      const params = new URLSearchParams({
        start_date: startDate,
        end_date: endDate,
        provider,
        type: activeTab,
        format
      })

      const response = await fetch(`/api/admin/finance?${params}`)
      
      if (!response.ok) {
        throw new Error('Failed to download report')
      }

      const blob = await response.blob()
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `finance-${activeTab}-${startDate}-${endDate}.${format}`
      document.body.appendChild(a)
      a.click()
      window.URL.revokeObjectURL(url)
      document.body.removeChild(a)

      toast.success('報告下載成功')

    } catch (error) {
      console.error('Error downloading report:', error)
      toast.error('下載報告失敗')
    }
  }

  const formatCurrency = (amount: number, currency: string) => {
    const symbols: Record<string, string> = {
      'TWD': 'NT$',
      'USD': '$',
      'JPY': '¥',
      'KRW': '₩'
    }
    
    const symbol = symbols[currency] || currency
    return `${symbol}${amount.toLocaleString()}`
  }

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold">財務管理</h1>
          <p className="text-gray-400 mt-2">營收統計、交易記錄和對賬報告</p>
        </div>
        
        <div className="flex items-center space-x-2">
          <Button
            variant="outline"
            onClick={() => downloadReport('csv')}
            disabled={loading}
          >
            <Download className="h-4 w-4 mr-2" />
            下載 CSV
          </Button>
          <Button
            variant="outline"
            onClick={() => downloadReport('json')}
            disabled={loading}
          >
            <FileText className="h-4 w-4 mr-2" />
            下載 JSON
          </Button>
        </div>
      </div>

      {/* 篩選條件 */}
      <Card className="bg-gray-900 border-gray-700 mb-6">
        <CardHeader>
          <CardTitle className="text-lg">篩選條件</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <Label htmlFor="start-date">開始日期</Label>
              <Input
                id="start-date"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="bg-gray-800 border-gray-600"
              />
            </div>
            
            <div>
              <Label htmlFor="end-date">結束日期</Label>
              <Input
                id="end-date"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="bg-gray-800 border-gray-600"
              />
            </div>
            
            <div>
              <Label htmlFor="provider">支付商</Label>
              <Select value={provider} onValueChange={setProvider}>
                <SelectTrigger className="bg-gray-800 border-gray-600">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">全部</SelectItem>
                  <SelectItem value="stripe">Stripe</SelectItem>
                  <SelectItem value="ecpay">ECPay</SelectItem>
                  <SelectItem value="newebpay">NewebPay</SelectItem>
                </SelectContent>
              </Select>
            </div>
            
            <div className="flex items-end">
              <Button onClick={loadFinanceData} disabled={loading}>
                <Calendar className="h-4 w-4 mr-2" />
                更新資料
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 主要內容 */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="summary">營收摘要</TabsTrigger>
          <TabsTrigger value="transactions">交易記錄</TabsTrigger>
          <TabsTrigger value="reconciliation">對賬報告</TabsTrigger>
        </TabsList>

        {/* 營收摘要 */}
        <TabsContent value="summary" className="space-y-6">
          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {Array.from({ length: 6 }).map((_, i) => (
                <Card key={i} className="bg-gray-900 border-gray-700">
                  <CardContent className="p-6">
                    <Skeleton className="h-4 w-20 mb-2" />
                    <Skeleton className="h-8 w-32" />
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : summary ? (
            <>
              {/* 總覽卡片 */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <Card className="bg-gray-900 border-gray-700">
                  <CardContent className="p-6">
                    <div className="flex items-center space-x-2">
                      <DollarSign className="h-5 w-5 text-green-400" />
                      <span className="text-sm text-gray-400">總營收</span>
                    </div>
                    <div className="text-2xl font-bold mt-2">
                      {formatCurrency(summary.total.revenue, 'TWD')}
                    </div>
                  </CardContent>
                </Card>

                <Card className="bg-gray-900 border-gray-700">
                  <CardContent className="p-6">
                    <div className="flex items-center space-x-2">
                      <TrendingUp className="h-5 w-5 text-blue-400" />
                      <span className="text-sm text-gray-400">總交易數</span>
                    </div>
                    <div className="text-2xl font-bold mt-2">
                      {summary.total.transactions.toLocaleString()}
                    </div>
                  </CardContent>
                </Card>

                <Card className="bg-gray-900 border-gray-700">
                  <CardContent className="p-6">
                    <div className="flex items-center space-x-2">
                      <AlertTriangle className="h-5 w-5 text-yellow-400" />
                      <span className="text-sm text-gray-400">退款數</span>
                    </div>
                    <div className="text-2xl font-bold mt-2">
                      {summary.total.refunds.toLocaleString()}
                    </div>
                  </CardContent>
                </Card>
              </div>

              {/* 詳細統計 */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <Card className="bg-gray-900 border-gray-700">
                  <CardHeader>
                    <CardTitle className="flex items-center space-x-2">
                      <CreditCard className="h-5 w-5" />
                      <span>訂閱收入</span>
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-4">
                      <div className="flex justify-between">
                        <span>營收</span>
                        <span className="font-semibold">
                          {formatCurrency(summary.subscriptions.revenue, 'TWD')}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>交易數</span>
                        <span className="font-semibold">
                          {summary.subscriptions.transactions}
                        </span>
                      </div>
                      
                      {/* 按貨幣統計 */}
                      <div className="pt-4 border-t border-gray-700">
                        <h4 className="text-sm font-medium mb-2">按貨幣統計</h4>
                        {Object.entries(summary.subscriptions.by_currency).map(([currency, stats]) => (
                          <div key={currency} className="flex justify-between text-sm">
                            <span>{currency}</span>
                            <span>{formatCurrency(stats.revenue, currency)} ({stats.count})</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </CardContent>
                </Card>

                <Card className="bg-gray-900 border-gray-700">
                  <CardHeader>
                    <CardTitle className="flex items-center space-x-2">
                      <Package className="h-5 w-5" />
                      <span>組合包收入</span>
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-4">
                      <div className="flex justify-between">
                        <span>營收</span>
                        <span className="font-semibold">
                          {formatCurrency(summary.bundles.revenue, 'TWD')}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>交易數</span>
                        <span className="font-semibold">
                          {summary.bundles.transactions}
                        </span>
                      </div>
                      
                      {/* 按貨幣統計 */}
                      <div className="pt-4 border-t border-gray-700">
                        <h4 className="text-sm font-medium mb-2">按貨幣統計</h4>
                        {Object.entries(summary.bundles.by_currency).map(([currency, stats]) => (
                          <div key={currency} className="flex justify-between text-sm">
                            <span>{currency}</span>
                            <span>{formatCurrency(stats.revenue, currency)} ({stats.count})</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </>
          ) : (
            <div className="text-center py-12">
              <p className="text-gray-400">無財務資料</p>
            </div>
          )}
        </TabsContent>

        {/* 交易記錄 */}
        <TabsContent value="transactions">
          <Card className="bg-gray-900 border-gray-700">
            <CardHeader>
              <CardTitle>交易記錄</CardTitle>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="space-y-4">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Skeleton key={i} className="h-16 w-full" />
                  ))}
                </div>
              ) : transactions.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-gray-700">
                        <th className="text-left p-2">ID</th>
                        <th className="text-left p-2">類型</th>
                        <th className="text-left p-2">用戶</th>
                        <th className="text-left p-2">項目</th>
                        <th className="text-left p-2">金額</th>
                        <th className="text-left p-2">支付方式</th>
                        <th className="text-left p-2">日期</th>
                        <th className="text-left p-2">狀態</th>
                      </tr>
                    </thead>
                    <tbody>
                      {transactions.map((tx) => (
                        <tr key={tx.id} className="border-b border-gray-800">
                          <td className="p-2 font-mono text-xs">{tx.id}</td>
                          <td className="p-2">
                            <Badge variant="outline">
                              {tx.type === 'subscription' ? '訂閱' : '組合包'}
                            </Badge>
                          </td>
                          <td className="p-2">
                            <div>
                              <div className="font-medium">{tx.user_name}</div>
                              <div className="text-xs text-gray-400">{tx.user_email}</div>
                            </div>
                          </td>
                          <td className="p-2">{tx.item_name}</td>
                          <td className="p-2 font-semibold">
                            {formatCurrency(tx.amount_cents / 100, tx.currency)}
                          </td>
                          <td className="p-2">{tx.payment_method}</td>
                          <td className="p-2">
                            {new Date(tx.created_at).toLocaleDateString('zh-TW')}
                          </td>
                          <td className="p-2">
                            <Badge 
                              variant={tx.status === 'completed' ? 'default' : 'secondary'}
                            >
                              {tx.status === 'completed' ? '完成' : tx.status}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="text-center py-12">
                  <p className="text-gray-400">無交易記錄</p>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* 對賬報告 */}
        <TabsContent value="reconciliation">
          <Card className="bg-gray-900 border-gray-700">
            <CardHeader>
              <CardTitle>對賬報告</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-center py-12">
                <p className="text-gray-400">對賬功能開發中...</p>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}
