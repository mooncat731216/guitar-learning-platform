'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Button } from '@/components/ui/button'
import { 
  Users, TrendingUp, DollarSign, Play, Eye, UserPlus, 
  CreditCard, Calendar, BarChart3, PieChart, Activity,
  Download, RefreshCw, Filter
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { toast } from 'sonner'

interface MetricCard {
  title: string
  value: string | number
  change?: string
  changeType?: 'positive' | 'negative' | 'neutral'
  icon: React.ReactNode
}

interface ChartData {
  name: string
  value: number
  date?: string
}

export default function AnalyticsPage() {
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [timeRange, setTimeRange] = useState('7d')
  
  // 實時統計
  const [realtimeStats, setRealtimeStats] = useState<any>(null)
  
  // 用戶活躍度
  const [activeUsers, setActiveUsers] = useState<ChartData[]>([])
  const [userMetrics, setUserMetrics] = useState<MetricCard[]>([])
  
  // 轉化漏斗
  const [funnelData, setFunnelData] = useState<any>(null)
  
  // 營收數據
  const [revenueData, setRevenueData] = useState<ChartData[]>([])
  const [revenueMetrics, setRevenueMetrics] = useState<MetricCard[]>([])
  
  // 課程成效
  const [courseStats, setCourseStats] = useState<any[]>([])
  
  // A/B 測試結果
  const [abTestResults, setAbTestResults] = useState<any[]>([])

  useEffect(() => {
    loadAnalyticsData()
  }, [timeRange])

  const loadAnalyticsData = async () => {
    setLoading(true)
    try {
      await Promise.all([
        loadRealtimeStats(),
        loadActiveUsers(),
        loadFunnelData(),
        loadRevenueData(),
        loadCourseStats(),
        loadABTestResults()
      ])
    } catch (error) {
      console.error('Failed to load analytics data:', error)
      toast.error('載入分析資料失敗')
    } finally {
      setLoading(false)
    }
  }

  const loadRealtimeStats = async () => {
    try {
      const { data, error } = await supabase
        .from('realtime_stats')
        .select('*')
        .single()

      if (error) throw error
      setRealtimeStats(data)
    } catch (error) {
      console.error('Failed to load realtime stats:', error)
    }
  }

  const loadActiveUsers = async () => {
    try {
      const { data, error } = await supabase
        .from('metrics_active_users')
        .select('*')
        .eq('period_type', 'DAU')
        .order('period_start', { ascending: true })
        .limit(30)

      if (error) throw error

      const chartData = data?.map(item => ({
        name: new Date(item.period_start).toLocaleDateString('zh-TW', { month: 'short', day: 'numeric' }),
        value: item.active_users,
        date: item.period_start
      })) || []

      setActiveUsers(chartData)

      // 計算用戶指標
      const today = chartData[chartData.length - 1]?.value || 0
      const yesterday = chartData[chartData.length - 2]?.value || 0
      const weekAgo = chartData[chartData.length - 8]?.value || 0

      const dailyChange = yesterday > 0 ? ((today - yesterday) / yesterday * 100).toFixed(1) : '0'
      const weeklyChange = weekAgo > 0 ? ((today - weekAgo) / weekAgo * 100).toFixed(1) : '0'

      setUserMetrics([
        {
          title: '今日活躍用戶',
          value: today.toLocaleString(),
          change: `${dailyChange}%`,
          changeType: parseFloat(dailyChange) >= 0 ? 'positive' : 'negative',
          icon: <Users className="h-4 w-4" />
        },
        {
          title: '週活躍用戶',
          value: chartData.slice(-7).reduce((sum, item) => sum + item.value, 0).toLocaleString(),
          change: `${weeklyChange}%`,
          changeType: parseFloat(weeklyChange) >= 0 ? 'positive' : 'negative',
          icon: <TrendingUp className="h-4 w-4" />
        }
      ])
    } catch (error) {
      console.error('Failed to load active users:', error)
    }
  }

  const loadFunnelData = async () => {
    try {
      const { data, error } = await supabase
        .from('metrics_funnel_7d')
        .select('*')
        .single()

      if (error) throw error
      setFunnelData(data)
    } catch (error) {
      console.error('Failed to load funnel data:', error)
    }
  }

  const loadRevenueData = async () => {
    try {
      const { data, error } = await supabase
        .from('daily_revenue')
        .select('*')
        .order('date', { ascending: true })
        .limit(30)

      if (error) throw error

      const chartData = data?.map(item => ({
        name: new Date(item.date).toLocaleDateString('zh-TW', { month: 'short', day: 'numeric' }),
        value: item.revenue_twd,
        date: item.date
      })) || []

      setRevenueData(chartData)

      // 計算營收指標
      const totalRevenue = chartData.reduce((sum, item) => sum + item.value, 0)
      const avgDailyRevenue = totalRevenue / chartData.length

      setRevenueMetrics([
        {
          title: '總營收',
          value: `NT$ ${totalRevenue.toLocaleString()}`,
          icon: <DollarSign className="h-4 w-4" />
        },
        {
          title: '平均日營收',
          value: `NT$ ${Math.round(avgDailyRevenue).toLocaleString()}`,
          icon: <BarChart3 className="h-4 w-4" />
        }
      ])
    } catch (error) {
      console.error('Failed to load revenue data:', error)
    }
  }

  const loadCourseStats = async () => {
    try {
      const { data, error } = await supabase
        .from('course_completion_stats')
        .select('*')
        .order('students_started', { ascending: false })
        .limit(10)

      if (error) throw error
      setCourseStats(data || [])
    } catch (error) {
      console.error('Failed to load course stats:', error)
    }
  }

  const loadABTestResults = async () => {
    try {
      const { data, error } = await supabase
        .from('ab_test_results')
        .select('*')
        .order('exposures', { ascending: false })

      if (error) throw error
      setAbTestResults(data || [])
    } catch (error) {
      console.error('Failed to load A/B test results:', error)
    }
  }

  const handleRefresh = async () => {
    setRefreshing(true)
    await loadAnalyticsData()
    setRefreshing(false)
    toast.success('資料已更新')
  }

  const exportData = async (type: string) => {
    try {
      let data: any[] = []
      let filename = ''

      switch (type) {
        case 'users':
          data = activeUsers
          filename = 'active_users.csv'
          break
        case 'revenue':
          data = revenueData
          filename = 'revenue.csv'
          break
        case 'courses':
          data = courseStats
          filename = 'course_stats.csv'
          break
        default:
          return
      }

      const csv = [
        Object.keys(data[0] || {}).join(','),
        ...data.map(row => Object.values(row).join(','))
      ].join('\n')

      const blob = new Blob([csv], { type: 'text/csv' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = filename
      a.click()
      URL.revokeObjectURL(url)

      toast.success('資料已匯出')
    } catch (error) {
      console.error('Export failed:', error)
      toast.error('匯出失敗')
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
    <div className="min-h-screen bg-black text-white p-6">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-3xl font-bold">數據分析看板</h1>
            <p className="text-gray-400 mt-2">實時監控平台關鍵指標</p>
          </div>
          
          <div className="flex items-center space-x-4">
            <select
              value={timeRange}
              onChange={(e) => setTimeRange(e.target.value)}
              className="bg-gray-800 border border-gray-600 rounded px-3 py-2 text-white"
            >
              <option value="7d">過去 7 天</option>
              <option value="30d">過去 30 天</option>
              <option value="90d">過去 90 天</option>
            </select>
            
            <Button
              onClick={handleRefresh}
              disabled={refreshing}
              className="bg-green-500 hover:bg-green-600"
            >
              <RefreshCw className={`h-4 w-4 mr-2 ${refreshing ? 'animate-spin' : ''}`} />
              刷新
            </Button>
          </div>
        </div>

        {/* 實時統計 */}
        {realtimeStats && (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
            <Card className="bg-gray-900 border-gray-700">
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-gray-400 text-sm">過去 1 小時事件</p>
                    <p className="text-2xl font-bold">{realtimeStats.events_last_hour?.toLocaleString()}</p>
                  </div>
                  <Activity className="h-8 w-8 text-blue-400" />
                </div>
              </CardContent>
            </Card>

            <Card className="bg-gray-900 border-gray-700">
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-gray-400 text-sm">活躍用戶 (1h)</p>
                    <p className="text-2xl font-bold">{realtimeStats.active_users_last_hour?.toLocaleString()}</p>
                  </div>
                  <Users className="h-8 w-8 text-green-400" />
                </div>
              </CardContent>
            </Card>

            <Card className="bg-gray-900 border-gray-700">
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-gray-400 text-sm">播放次數 (1h)</p>
                    <p className="text-2xl font-bold">{realtimeStats.plays_last_hour?.toLocaleString()}</p>
                  </div>
                  <Play className="h-8 w-8 text-purple-400" />
                </div>
              </CardContent>
            </Card>

            <Card className="bg-gray-900 border-gray-700">
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-gray-400 text-sm">新訂閱 (24h)</p>
                    <p className="text-2xl font-bold">{realtimeStats.subscriptions_last_24h?.toLocaleString()}</p>
                  </div>
                  <CreditCard className="h-8 w-8 text-yellow-400" />
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        <Tabs defaultValue="overview" className="space-y-6">
          <TabsList className="bg-gray-800">
            <TabsTrigger value="overview">總覽</TabsTrigger>
            <TabsTrigger value="users">用戶分析</TabsTrigger>
            <TabsTrigger value="revenue">營收分析</TabsTrigger>
            <TabsTrigger value="courses">課程成效</TabsTrigger>
            <TabsTrigger value="pwa">PWA 分析</TabsTrigger>
            <TabsTrigger value="experiments">A/B 測試</TabsTrigger>
          </TabsList>

          {/* 總覽 */}
          <TabsContent value="overview" className="space-y-6">
            {/* 轉化漏斗 */}
            {funnelData && (
              <Card className="bg-gray-900 border-gray-700">
                <CardHeader className="flex flex-row items-center justify-between">
                  <CardTitle>7天轉化漏斗</CardTitle>
                  <Button
                    onClick={() => exportData('funnel')}
                    variant="outline"
                    size="sm"
                  >
                    <Download className="h-4 w-4 mr-2" />
                    匯出
                  </Button>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    <div className="flex items-center justify-between p-4 bg-gray-800 rounded">
                      <span>訪客</span>
                      <span className="font-bold">{funnelData.visitors?.toLocaleString()}</span>
                    </div>
                    <div className="flex items-center justify-between p-4 bg-gray-800 rounded">
                      <span>註冊用戶</span>
                      <div className="flex items-center space-x-2">
                        <span className="font-bold">{funnelData.signups?.toLocaleString()}</span>
                        <span className="text-green-400 text-sm">({funnelData.signup_rate}%)</span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between p-4 bg-gray-800 rounded">
                      <span>首次播放</span>
                      <div className="flex items-center space-x-2">
                        <span className="font-bold">{funnelData.first_plays?.toLocaleString()}</span>
                        <span className="text-green-400 text-sm">({funnelData.activation_rate}%)</span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between p-4 bg-gray-800 rounded">
                      <span>付費用戶</span>
                      <div className="flex items-center space-x-2">
                        <span className="font-bold">{funnelData.subscribers?.toLocaleString()}</span>
                        <span className="text-green-400 text-sm">({funnelData.conversion_rate}%)</span>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* 用戶和營收指標 */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {userMetrics.map((metric, index) => (
                <Card key={index} className="bg-gray-900 border-gray-700">
                  <CardContent className="p-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-gray-400 text-sm">{metric.title}</p>
                        <p className="text-2xl font-bold">{metric.value}</p>
                        {metric.change && (
                          <p className={`text-sm ${
                            metric.changeType === 'positive' ? 'text-green-400' :
                            metric.changeType === 'negative' ? 'text-red-400' : 'text-gray-400'
                          }`}>
                            {metric.changeType === 'positive' ? '↗' : metric.changeType === 'negative' ? '↘' : '→'} {metric.change}
                          </p>
                        )}
                      </div>
                      {metric.icon}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </TabsContent>

          {/* 用戶分析 */}
          <TabsContent value="users" className="space-y-6">
            <Card className="bg-gray-900 border-gray-700">
              <CardHeader>
                <CardTitle>每日活躍用戶趨勢</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="h-64 flex items-end space-x-2">
                  {activeUsers.map((item, index) => (
                    <div key={index} className="flex-1 flex flex-col items-center">
                      <div 
                        className="bg-green-500 w-full rounded-t"
                        style={{ 
                          height: `${(item.value / Math.max(...activeUsers.map(d => d.value))) * 200}px`,
                          minHeight: '4px'
                        }}
                      ></div>
                      <span className="text-xs text-gray-400 mt-2 transform -rotate-45 origin-left">
                        {item.name}
                      </span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* 營收分析 */}
          <TabsContent value="revenue" className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
              {revenueMetrics.map((metric, index) => (
                <Card key={index} className="bg-gray-900 border-gray-700">
                  <CardContent className="p-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-gray-400 text-sm">{metric.title}</p>
                        <p className="text-2xl font-bold">{metric.value}</p>
                      </div>
                      {metric.icon}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>

            <Card className="bg-gray-900 border-gray-700">
              <CardHeader>
                <CardTitle>每日營收趨勢</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="h-64 flex items-end space-x-2">
                  {revenueData.map((item, index) => (
                    <div key={index} className="flex-1 flex flex-col items-center">
                      <div 
                        className="bg-yellow-500 w-full rounded-t"
                        style={{ 
                          height: `${(item.value / Math.max(...revenueData.map(d => d.value))) * 200}px`,
                          minHeight: '4px'
                        }}
                      ></div>
                      <span className="text-xs text-gray-400 mt-2 transform -rotate-45 origin-left">
                        {item.name}
                      </span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* 課程成效 */}
          <TabsContent value="courses" className="space-y-6">
            <Card className="bg-gray-900 border-gray-700">
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>課程完成率排行</CardTitle>
                <Button
                  onClick={() => exportData('courses')}
                  variant="outline"
                  size="sm"
                >
                  <Download className="h-4 w-4 mr-2" />
                  匯出
                </Button>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {courseStats.map((course, index) => (
                    <div key={index} className="flex items-center justify-between p-4 bg-gray-800 rounded">
                      <div className="flex-1">
                        <h3 className="font-semibold">{course.course_title}</h3>
                        <p className="text-sm text-gray-400">
                          {course.students_started} 人開始學習
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-bold text-lg">{course.completion_rate}%</p>
                        <p className="text-sm text-gray-400">完成率</p>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* PWA 分析 */}
          <TabsContent value="pwa" className="space-y-6">
            {/* PWA 安裝率 */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <Card className="bg-gray-900 border-gray-700">
                <CardContent className="p-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-gray-400 text-sm">PWA 安裝率</p>
                      <p className="text-2xl font-bold">12.5%</p>
                      <p className="text-green-400 text-sm">↗ +2.3%</p>
                    </div>
                    <Download className="h-8 w-8 text-blue-400" />
                  </div>
                </CardContent>
              </Card>

              <Card className="bg-gray-900 border-gray-700">
                <CardContent className="p-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-gray-400 text-sm">推播開通率</p>
                      <p className="text-2xl font-bold">68.2%</p>
                      <p className="text-green-400 text-sm">↗ +5.1%</p>
                    </div>
                    <Activity className="h-8 w-8 text-green-400" />
                  </div>
                </CardContent>
              </Card>

              <Card className="bg-gray-900 border-gray-700">
                <CardContent className="p-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-gray-400 text-sm">離線使用率</p>
                      <p className="text-2xl font-bold">34.7%</p>
                      <p className="text-yellow-400 text-sm">→ +0.8%</p>
                    </div>
                    <Users className="h-8 w-8 text-purple-400" />
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* PWA 事件統計 */}
            <Card className="bg-gray-900 border-gray-700">
              <CardHeader>
                <CardTitle>PWA 功能使用統計</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="p-4 bg-gray-800 rounded">
                    <h4 className="font-semibold mb-2">安裝提示</h4>
                    <div className="space-y-1 text-sm">
                      <div className="flex justify-between">
                        <span>顯示次數:</span>
                        <span>1,234</span>
                      </div>
                      <div className="flex justify-between">
                        <span>接受率:</span>
                        <span className="text-green-400">18.5%</span>
                      </div>
                    </div>
                  </div>

                  <div className="p-4 bg-gray-800 rounded">
                    <h4 className="font-semibold mb-2">推播通知</h4>
                    <div className="space-y-1 text-sm">
                      <div className="flex justify-between">
                        <span>發送數:</span>
                        <span>5,678</span>
                      </div>
                      <div className="flex justify-between">
                        <span>點擊率:</span>
                        <span className="text-green-400">24.3%</span>
                      </div>
                    </div>
                  </div>

                  <div className="p-4 bg-gray-800 rounded">
                    <h4 className="font-semibold mb-2">離線下載</h4>
                    <div className="space-y-1 text-sm">
                      <div className="flex justify-between">
                        <span>下載次數:</span>
                        <span>892</span>
                      </div>
                      <div className="flex justify-between">
                        <span>平均大小:</span>
                        <span>15.2 MB</span>
                      </div>
                    </div>
                  </div>

                  <div className="p-4 bg-gray-800 rounded">
                    <h4 className="font-semibold mb-2">Picture-in-Picture</h4>
                    <div className="space-y-1 text-sm">
                      <div className="flex justify-between">
                        <span>使用次數:</span>
                        <span>456</span>
                      </div>
                      <div className="flex justify-between">
                        <span>平均時長:</span>
                        <span>3.2 分鐘</span>
                      </div>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* 平台分佈 */}
            <Card className="bg-gray-900 border-gray-700">
              <CardHeader>
                <CardTitle>PWA 平台分佈</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <div className="flex items-center justify-between p-3 bg-gray-800 rounded">
                    <div className="flex items-center space-x-3">
                      <div className="w-4 h-4 bg-blue-500 rounded"></div>
                      <span>Android</span>
                    </div>
                    <div className="text-right">
                      <span className="font-bold">45.2%</span>
                      <p className="text-sm text-gray-400">1,234 安裝</p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between p-3 bg-gray-800 rounded">
                    <div className="flex items-center space-x-3">
                      <div className="w-4 h-4 bg-gray-500 rounded"></div>
                      <span>iOS</span>
                    </div>
                    <div className="text-right">
                      <span className="font-bold">28.7%</span>
                      <p className="text-sm text-gray-400">782 安裝</p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between p-3 bg-gray-800 rounded">
                    <div className="flex items-center space-x-3">
                      <div className="w-4 h-4 bg-green-500 rounded"></div>
                      <span>Desktop</span>
                    </div>
                    <div className="text-right">
                      <span className="font-bold">26.1%</span>
                      <p className="text-sm text-gray-400">712 安裝</p>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* A/B 測試 */}
          <TabsContent value="experiments" className="space-y-6">
            <Card className="bg-gray-900 border-gray-700">
              <CardHeader>
                <CardTitle>A/B 測試結果</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {abTestResults.map((test, index) => (
                    <div key={index} className="p-4 bg-gray-800 rounded">
                      <div className="flex items-center justify-between mb-2">
                        <h3 className="font-semibold">{test.experiment_id}</h3>
                        <span className="text-sm text-gray-400">變體: {test.variant}</span>
                      </div>
                      <div className="grid grid-cols-3 gap-4 text-sm">
                        <div>
                          <p className="text-gray-400">曝光次數</p>
                          <p className="font-bold">{test.exposures?.toLocaleString()}</p>
                        </div>
                        <div>
                          <p className="text-gray-400">轉化次數</p>
                          <p className="font-bold">{test.conversions?.toLocaleString()}</p>
                        </div>
                        <div>
                          <p className="text-gray-400">轉化率</p>
                          <p className="font-bold text-green-400">{test.conversion_rate}%</p>
                        </div>
                      </div>
                    </div>
                  ))}

                  {abTestResults.length === 0 && (
                    <div className="text-center py-8 text-gray-500">
                      <PieChart className="h-12 w-12 mx-auto mb-4 opacity-50" />
                      <p>目前沒有進行中的 A/B 測試</p>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  )
}
