'use client'

import { useState, useEffect } from 'react'
import { 
  Calendar, Clock, Target, TrendingUp, Award, 
  BarChart3, Activity, Music, Volume2 
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Button } from '@/components/ui/button'
import { supabase } from '@/lib/supabase'
import { toast } from 'sonner'

interface PracticeStats {
  totalSessions: number
  totalMinutes: number
  avgSessionMinutes: number
  practiceDays: number
  currentStreak: number
  longestStreak: number
  metronomeUsageRate: number
  tunerUsageRate: number
  avgDifficulty: number
  avgSatisfaction: number
}

interface WeeklySummary {
  weekStart: string
  sessionsCount: number
  totalMinutes: number
  practiceDays: number
  avgBpm: number
  metronomeSessions: number
  tunerSessions: number
  avgDifficulty: number
  avgSatisfaction: number
}

interface DailyGoal {
  date: string
  goalMinutes: number
  practicedMinutes: number
  completionRate: number
  goalAchieved: boolean
}

export default function PracticeStatsPage() {
  const [stats, setStats] = useState<PracticeStats | null>(null)
  const [weeklySummaries, setWeeklySummaries] = useState<WeeklySummary[]>([])
  const [dailyGoals, setDailyGoals] = useState<DailyGoal[]>([])
  const [suggestions, setSuggestions] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedPeriod, setSelectedPeriod] = useState<'7' | '30' | '90'>('30')

  useEffect(() => {
    loadAllStats()
  }, [selectedPeriod])

  const loadAllStats = async () => {
    setLoading(true)
    try {
      await Promise.all([
        loadPracticeStats(),
        loadWeeklySummaries(),
        loadDailyGoals(),
        loadSuggestions()
      ])
    } catch (error) {
      console.error('Failed to load stats:', error)
      toast.error('載入統計資料失敗')
    } finally {
      setLoading(false)
    }
  }

  const loadPracticeStats = async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return

    const { data, error } = await supabase.rpc('get_user_practice_stats', {
      p_user_id: user.id,
      p_days: parseInt(selectedPeriod)
    })

    if (error) {
      console.error('Failed to load practice stats:', error)
      return
    }

    setStats(data)
  }

  const loadWeeklySummaries = async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return

    const { data, error } = await supabase
      .from('weekly_practice_summary')
      .select('*')
      .eq('user_id', user.id)
      .gte('week_start', new Date(Date.now() - parseInt(selectedPeriod) * 24 * 60 * 60 * 1000).toISOString())
      .order('week_start', { ascending: false })
      .limit(12)

    if (error) {
      console.error('Failed to load weekly summaries:', error)
      return
    }

    setWeeklySummaries(data || [])
  }

  const loadDailyGoals = async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return

    const promises = []
    const days = parseInt(selectedPeriod)
    
    for (let i = 0; i < Math.min(days, 14); i++) {
      const date = new Date()
      date.setDate(date.getDate() - i)
      const dateStr = date.toISOString().split('T')[0]
      
      promises.push(
        supabase.rpc('check_daily_goal_completion', {
          p_user_id: user.id,
          p_date: dateStr
        })
      )
    }

    const results = await Promise.all(promises)
    const goals = results
      .filter(result => !result.error)
      .map(result => result.data)
      .filter(Boolean)

    setDailyGoals(goals)
  }

  const loadSuggestions = async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return

    const { data, error } = await supabase.rpc('get_practice_suggestions', {
      p_user_id: user.id
    })

    if (error) {
      console.error('Failed to load suggestions:', error)
      return
    }

    setSuggestions(data || [])
  }

  const formatDuration = (minutes: number) => {
    const hours = Math.floor(minutes / 60)
    const mins = Math.round(minutes % 60)
    
    if (hours > 0) {
      return `${hours}h ${mins}m`
    }
    return `${mins}m`
  }

  const getStreakColor = (streak: number) => {
    if (streak >= 30) return 'text-purple-400'
    if (streak >= 14) return 'text-blue-400'
    if (streak >= 7) return 'text-green-400'
    if (streak >= 3) return 'text-yellow-400'
    return 'text-gray-400'
  }

  const getSuggestionIcon = (type: string) => {
    switch (type) {
      case 'duration': return <Clock className="h-4 w-4" />
      case 'metronome': return <Music className="h-4 w-4" />
      case 'tempo': return <Activity className="h-4 w-4" />
      case 'motivation': return <Award className="h-4 w-4" />
      default: return <TrendingUp className="h-4 w-4" />
    }
  }

  const getSuggestionColor = (priority: string) => {
    switch (priority) {
      case 'high': return 'border-red-500 bg-red-500/10'
      case 'medium': return 'border-yellow-500 bg-yellow-500/10'
      case 'low': return 'border-blue-500 bg-blue-500/10'
      default: return 'border-gray-500 bg-gray-500/10'
    }
  }

  if (loading) {
    return (
      <div className="container mx-auto px-4 py-8">
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-green-400"></div>
        </div>
      </div>
    )
  }

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold mb-2">練習統計</h1>
        <p className="text-gray-400">追蹤您的練習進度和成長軌跡</p>
      </div>

      {/* 時間範圍選擇 */}
      <div className="mb-6">
        <div className="flex space-x-2">
          {[
            { value: '7', label: '7 天' },
            { value: '30', label: '30 天' },
            { value: '90', label: '90 天' }
          ].map(period => (
            <Button
              key={period.value}
              variant={selectedPeriod === period.value ? 'default' : 'outline'}
              size="sm"
              onClick={() => setSelectedPeriod(period.value as any)}
            >
              {period.label}
            </Button>
          ))}
        </div>
      </div>

      <Tabs defaultValue="overview" className="space-y-6">
        <TabsList className="bg-gray-800">
          <TabsTrigger value="overview">總覽</TabsTrigger>
          <TabsTrigger value="progress">進度追蹤</TabsTrigger>
          <TabsTrigger value="tools">工具使用</TabsTrigger>
          <TabsTrigger value="suggestions">建議</TabsTrigger>
        </TabsList>

        {/* 總覽 */}
        <TabsContent value="overview" className="space-y-6">
          {stats && (
            <>
              {/* 核心統計 */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                <Card className="bg-gray-900 border-gray-700">
                  <CardContent className="p-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-gray-400 text-sm">總練習時間</p>
                        <p className="text-2xl font-bold text-green-400">
                          {formatDuration(stats.totalMinutes)}
                        </p>
                      </div>
                      <Clock className="h-8 w-8 text-green-400" />
                    </div>
                  </CardContent>
                </Card>

                <Card className="bg-gray-900 border-gray-700">
                  <CardContent className="p-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-gray-400 text-sm">練習天數</p>
                        <p className="text-2xl font-bold text-blue-400">
                          {stats.practiceDays}
                        </p>
                      </div>
                      <Calendar className="h-8 w-8 text-blue-400" />
                    </div>
                  </CardContent>
                </Card>

                <Card className="bg-gray-900 border-gray-700">
                  <CardContent className="p-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-gray-400 text-sm">連續天數</p>
                        <p className={`text-2xl font-bold ${getStreakColor(stats.currentStreak)}`}>
                          {stats.currentStreak}
                        </p>
                      </div>
                      <TrendingUp className={`h-8 w-8 ${getStreakColor(stats.currentStreak)}`} />
                    </div>
                  </CardContent>
                </Card>

                <Card className="bg-gray-900 border-gray-700">
                  <CardContent className="p-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-gray-400 text-sm">平均時長</p>
                        <p className="text-2xl font-bold text-purple-400">
                          {Math.round(stats.avgSessionMinutes)}m
                        </p>
                      </div>
                      <BarChart3 className="h-8 w-8 text-purple-400" />
                    </div>
                  </CardContent>
                </Card>
              </div>

              {/* 詳細統計 */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <Card className="bg-gray-900 border-gray-700">
                  <CardHeader>
                    <CardTitle>練習品質</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="text-gray-400">平均難度</span>
                      <div className="flex items-center space-x-2">
                        <div className="flex space-x-1">
                          {[1, 2, 3, 4, 5].map(i => (
                            <div
                              key={i}
                              className={`w-3 h-3 rounded-full ${
                                i <= stats.avgDifficulty ? 'bg-yellow-400' : 'bg-gray-600'
                              }`}
                            />
                          ))}
                        </div>
                        <span className="text-sm">{stats.avgDifficulty.toFixed(1)}/5</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-gray-400">平均滿意度</span>
                      <div className="flex items-center space-x-2">
                        <div className="flex space-x-1">
                          {[1, 2, 3, 4, 5].map(i => (
                            <div
                              key={i}
                              className={`w-3 h-3 rounded-full ${
                                i <= stats.avgSatisfaction ? 'bg-green-400' : 'bg-gray-600'
                              }`}
                            />
                          ))}
                        </div>
                        <span className="text-sm">{stats.avgSatisfaction.toFixed(1)}/5</span>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                <Card className="bg-gray-900 border-gray-700">
                  <CardHeader>
                    <CardTitle>成就記錄</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="text-gray-400">最長連續</span>
                      <Badge className={`${getStreakColor(stats.longestStreak)} bg-transparent border`}>
                        {stats.longestStreak} 天
                      </Badge>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-gray-400">總練習次數</span>
                      <Badge variant="outline">
                        {stats.totalSessions} 次
                      </Badge>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-gray-400">練習效率</span>
                      <Badge className={`${
                        stats.avgSessionMinutes >= 20 ? 'bg-green-500' :
                        stats.avgSessionMinutes >= 10 ? 'bg-yellow-500' : 'bg-red-500'
                      }`}>
                        {stats.avgSessionMinutes >= 20 ? '高效' :
                         stats.avgSessionMinutes >= 10 ? '中等' : '需改善'}
                      </Badge>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </>
          )}
        </TabsContent>

        {/* 進度追蹤 */}
        <TabsContent value="progress" className="space-y-6">
          {/* 每日目標完成情況 */}
          <Card className="bg-gray-900 border-gray-700">
            <CardHeader>
              <CardTitle>每日目標完成情況</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-7 gap-2">
                {dailyGoals.slice(0, 14).reverse().map((goal, index) => (
                  <div key={index} className="text-center">
                    <div className="text-xs text-gray-400 mb-1">
                      {new Date(goal.date).getDate()}
                    </div>
                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold ${
                        goal.goalAchieved
                          ? 'bg-green-500 text-white'
                          : goal.completionRate > 50
                          ? 'bg-yellow-500 text-white'
                          : 'bg-gray-600 text-gray-300'
                      }`}
                    >
                      {Math.round(goal.completionRate)}
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-4 text-xs text-gray-500 text-center">
                過去 14 天的目標完成率（%）
              </div>
            </CardContent>
          </Card>

          {/* 週統計 */}
          <Card className="bg-gray-900 border-gray-700">
            <CardHeader>
              <CardTitle>週統計趨勢</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {weeklySummaries.map((week, index) => (
                  <div key={index} className="p-4 bg-gray-800 rounded">
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-medium">
                        {new Date(week.weekStart).toLocaleDateString('zh-TW')} 週
                      </span>
                      <Badge variant="outline">
                        {formatDuration(week.totalMinutes)}
                      </Badge>
                    </div>
                    
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                      <div>
                        <span className="text-gray-400">練習天數</span>
                        <div className="font-bold">{week.practiceDays}/7</div>
                      </div>
                      <div>
                        <span className="text-gray-400">練習次數</span>
                        <div className="font-bold">{week.sessionsCount}</div>
                      </div>
                      <div>
                        <span className="text-gray-400">平均 BPM</span>
                        <div className="font-bold">{Math.round(week.avgBpm || 0)}</div>
                      </div>
                      <div>
                        <span className="text-gray-400">滿意度</span>
                        <div className="font-bold">{(week.avgSatisfaction || 0).toFixed(1)}/5</div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 工具使用 */}
        <TabsContent value="tools" className="space-y-6">
          {stats && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <Card className="bg-gray-900 border-gray-700">
                <CardHeader>
                  <CardTitle className="flex items-center space-x-2">
                    <Music className="h-5 w-5" />
                    <span>節拍器使用</span>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="text-gray-400">使用率</span>
                      <span className="text-2xl font-bold text-blue-400">
                        {Math.round(stats.metronomeUsageRate)}%
                      </span>
                    </div>
                    <Progress value={stats.metronomeUsageRate} className="h-2" />
                    <div className="text-sm text-gray-500">
                      {stats.metronomeUsageRate >= 70 ? '使用頻率很高！' :
                       stats.metronomeUsageRate >= 40 ? '建議多使用節拍器練習' :
                       '節拍器能幫助建立穩定節奏感'}
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card className="bg-gray-900 border-gray-700">
                <CardHeader>
                  <CardTitle className="flex items-center space-x-2">
                    <Volume2 className="h-5 w-5" />
                    <span>調音器使用</span>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="text-gray-400">使用率</span>
                      <span className="text-2xl font-bold text-green-400">
                        {Math.round(stats.tunerUsageRate)}%
                      </span>
                    </div>
                    <Progress value={stats.tunerUsageRate} className="h-2" />
                    <div className="text-sm text-gray-500">
                      {stats.tunerUsageRate >= 50 ? '調音習慣很好！' :
                       stats.tunerUsageRate >= 20 ? '建議練習前先調音' :
                       '準確的音準是練習的基礎'}
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}
        </TabsContent>

        {/* 建議 */}
        <TabsContent value="suggestions" className="space-y-6">
          <Card className="bg-gray-900 border-gray-700">
            <CardHeader>
              <CardTitle>個人化練習建議</CardTitle>
            </CardHeader>
            <CardContent>
              {suggestions.length > 0 ? (
                <div className="space-y-4">
                  {suggestions.map((suggestion, index) => (
                    <div
                      key={index}
                      className={`p-4 rounded border ${getSuggestionColor(suggestion.priority)}`}
                    >
                      <div className="flex items-start space-x-3">
                        <div className="flex-shrink-0 mt-1">
                          {getSuggestionIcon(suggestion.type)}
                        </div>
                        <div className="flex-1">
                          <h4 className="font-semibold mb-1">{suggestion.title}</h4>
                          <p className="text-sm text-gray-400">{suggestion.description}</p>
                        </div>
                        <Badge variant="outline" className="text-xs">
                          {suggestion.priority === 'high' ? '重要' :
                           suggestion.priority === 'medium' ? '建議' : '提示'}
                        </Badge>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-8 text-gray-500">
                  <Award className="h-12 w-12 mx-auto mb-4 opacity-50" />
                  <p>繼續練習，我們會根據您的進度提供個人化建議！</p>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}
