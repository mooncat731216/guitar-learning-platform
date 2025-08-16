'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { Play, Pause, Square, Clock, Target, TrendingUp, Calendar } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import { Textarea } from '@/components/ui/textarea'
import { 
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Slider } from '@/components/ui/slider'
import { supabase } from '@/lib/supabase'
import { toast } from 'sonner'

interface PracticeSession {
  id?: number
  startedAt: Date
  endedAt?: Date
  duration: number // 秒
  pausedDuration: number // 暫停時長
  bpm?: number
  tunerUsed: boolean
  metronomeUsed: boolean
  notes?: string
  difficultyRating?: number
  satisfactionRating?: number
  lessonId?: number
  courseId?: number
}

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

export function PracticeTimer({ 
  lessonId, 
  courseId 
}: { 
  lessonId?: number
  courseId?: number 
}) {
  const [isRunning, setIsRunning] = useState(false)
  const [isPaused, setIsPaused] = useState(false)
  const [duration, setDuration] = useState(0) // 總時長（秒）
  const [pausedDuration, setPausedDuration] = useState(0) // 暫停時長
  const [currentSession, setCurrentSession] = useState<PracticeSession | null>(null)
  const [showEndDialog, setShowEndDialog] = useState(false)
  const [stats, setStats] = useState<PracticeStats | null>(null)
  const [dailyGoal, setDailyGoal] = useState(30) // 每日目標（分鐘）
  const [todayMinutes, setTodayMinutes] = useState(0)

  // 計時器相關
  const intervalRef = useRef<NodeJS.Timeout | null>(null)
  const startTimeRef = useRef<Date | null>(null)
  const pauseStartRef = useRef<Date | null>(null)

  // 載入統計數據
  useEffect(() => {
    loadStats()
    loadDailyProgress()
  }, [])

  const loadStats = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return

      const { data, error } = await supabase.rpc('get_user_practice_stats', {
        p_user_id: user.id,
        p_days: 30
      })

      if (error) {
        console.error('Failed to load practice stats:', error)
        return
      }

      setStats(data)
    } catch (error) {
      console.error('Failed to load stats:', error)
    }
  }

  const loadDailyProgress = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return

      // 載入每日目標
      const { data: settings } = await supabase
        .from('practice_settings')
        .select('daily_goal_minutes')
        .eq('user_id', user.id)
        .single()

      if (settings?.daily_goal_minutes) {
        setDailyGoal(settings.daily_goal_minutes)
      }

      // 載入今日進度
      const { data: goalData, error } = await supabase.rpc('check_daily_goal_completion', {
        p_user_id: user.id,
        p_date: new Date().toISOString().split('T')[0]
      })

      if (error) {
        console.error('Failed to load daily progress:', error)
        return
      }

      setTodayMinutes(goalData.practiced_minutes || 0)
    } catch (error) {
      console.error('Failed to load daily progress:', error)
    }
  }

  // 開始練習
  const startPractice = useCallback(async () => {
    const now = new Date()
    
    const session: PracticeSession = {
      startedAt: now,
      duration: 0,
      pausedDuration: 0,
      tunerUsed: false,
      metronomeUsed: false,
      lessonId,
      courseId
    }

    setCurrentSession(session)
    setIsRunning(true)
    setIsPaused(false)
    setDuration(0)
    setPausedDuration(0)
    startTimeRef.current = now

    // 開始計時
    intervalRef.current = setInterval(() => {
      setDuration(prev => prev + 1)
    }, 1000)

    // 追蹤事件
    if (typeof window !== 'undefined' && (window as any).analytics) {
      (window as any).analytics.track('practice_start', {
        lesson_id: lessonId,
        course_id: courseId
      })
    }

    toast.success('開始練習！')
  }, [lessonId, courseId])

  // 暫停練習
  const pausePractice = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current)
      intervalRef.current = null
    }

    setIsPaused(true)
    pauseStartRef.current = new Date()
  }, [])

  // 恢復練習
  const resumePractice = useCallback(() => {
    if (pauseStartRef.current) {
      const pauseDuration = Math.floor((Date.now() - pauseStartRef.current.getTime()) / 1000)
      setPausedDuration(prev => prev + pauseDuration)
      pauseStartRef.current = null
    }

    setIsPaused(false)

    // 重新開始計時
    intervalRef.current = setInterval(() => {
      setDuration(prev => prev + 1)
    }, 1000)
  }, [])

  // 停止練習
  const stopPractice = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current)
      intervalRef.current = null
    }

    // 如果正在暫停，計算暫停時長
    if (isPaused && pauseStartRef.current) {
      const pauseDuration = Math.floor((Date.now() - pauseStartRef.current.getTime()) / 1000)
      setPausedDuration(prev => prev + pauseDuration)
    }

    setIsRunning(false)
    setIsPaused(false)
    setShowEndDialog(true)
  }, [isPaused])

  // 保存練習記錄
  const savePracticeSession = useCallback(async (
    notes?: string,
    difficultyRating?: number,
    satisfactionRating?: number
  ) => {
    if (!currentSession) return

    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return

      const endedAt = new Date()
      const actualDuration = duration - pausedDuration

      const { error } = await supabase
        .from('practice_sessions')
        .insert({
          user_id: user.id,
          lesson_id: lessonId,
          course_id: courseId,
          started_at: currentSession.startedAt.toISOString(),
          ended_at: endedAt.toISOString(),
          duration_seconds: actualDuration,
          paused_duration_seconds: pausedDuration,
          device: /Mobile|Android|iPhone|iPad/.test(navigator.userAgent) ? 'mobile' : 'desktop',
          bpm: currentSession.bpm,
          tuner_used: currentSession.tunerUsed,
          metronome_used: currentSession.metronomeUsed,
          notes,
          difficulty_rating: difficultyRating,
          satisfaction_rating: satisfactionRating
        })

      if (error) {
        console.error('Failed to save practice session:', error)
        toast.error('保存練習記錄失敗')
        return
      }

      // 追蹤事件
      if (typeof window !== 'undefined' && (window as any).analytics) {
        (window as any).analytics.track('practice_stop', {
          duration_minutes: Math.round(actualDuration / 60),
          lesson_id: lessonId,
          course_id: courseId,
          difficulty_rating: difficultyRating,
          satisfaction_rating: satisfactionRating
        })
      }

      toast.success(`練習完成！共練習 ${Math.round(actualDuration / 60)} 分鐘`)
      
      // 重新載入統計
      loadStats()
      loadDailyProgress()

    } catch (error) {
      console.error('Failed to save practice session:', error)
      toast.error('保存練習記錄失敗')
    }
  }, [currentSession, duration, pausedDuration, lessonId, courseId, loadStats, loadDailyProgress])

  // 格式化時間
  const formatTime = useCallback((seconds: number) => {
    const hours = Math.floor(seconds / 3600)
    const minutes = Math.floor((seconds % 3600) / 60)
    const secs = seconds % 60

    if (hours > 0) {
      return `${hours}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`
    }
    return `${minutes}:${secs.toString().padStart(2, '0')}`
  }, [])

  // 鍵盤快捷鍵
  useEffect(() => {
    const handleKeyPress = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return

      if (e.key === ' ') {
        e.preventDefault()
        if (!isRunning) {
          startPractice()
        } else if (isPaused) {
          resumePractice()
        } else {
          pausePractice()
        }
      }
    }

    window.addEventListener('keydown', handleKeyPress)
    return () => window.removeEventListener('keydown', handleKeyPress)
  }, [isRunning, isPaused, startPractice, resumePractice, pausePractice])

  // 清理
  useEffect(() => {
    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current)
      }
    }
  }, [])

  // 計算今日目標進度
  const dailyProgress = Math.min(100, (todayMinutes / dailyGoal) * 100)
  const remainingMinutes = Math.max(0, dailyGoal - todayMinutes)

  return (
    <>
      <Card className="w-full max-w-md mx-auto bg-gray-900 border-gray-700">
        <CardHeader className="text-center">
          <CardTitle className="flex items-center justify-center space-x-2">
            <Clock className="h-5 w-5" />
            <span>練習計時</span>
            {isRunning && (
              <Badge variant="outline" className={isPaused ? "text-yellow-400 border-yellow-400" : "text-green-400 border-green-400"}>
                {isPaused ? '暫停中' : '進行中'}
              </Badge>
            )}
          </CardTitle>
        </CardHeader>
        
        <CardContent className="space-y-6">
          {/* 計時器顯示 */}
          <div className="text-center space-y-2">
            <div className="text-6xl font-mono font-bold text-white">
              {formatTime(duration)}
            </div>
            {pausedDuration > 0 && (
              <div className="text-sm text-gray-400">
                暫停時間: {formatTime(pausedDuration)}
              </div>
            )}
          </div>

          {/* 控制按鈕 */}
          <div className="flex items-center justify-center space-x-4">
            {!isRunning ? (
              <Button
                onClick={startPractice}
                size="lg"
                className="w-16 h-16 rounded-full bg-green-500 hover:bg-green-600"
              >
                <Play className="h-8 w-8 ml-1" />
              </Button>
            ) : (
              <>
                <Button
                  onClick={isPaused ? resumePractice : pausePractice}
                  size="lg"
                  className={`w-16 h-16 rounded-full ${
                    isPaused 
                      ? 'bg-green-500 hover:bg-green-600' 
                      : 'bg-yellow-500 hover:bg-yellow-600'
                  }`}
                >
                  {isPaused ? (
                    <Play className="h-8 w-8 ml-1" />
                  ) : (
                    <Pause className="h-8 w-8" />
                  )}
                </Button>

                <Button
                  onClick={stopPractice}
                  size="lg"
                  className="w-16 h-16 rounded-full bg-red-500 hover:bg-red-600"
                >
                  <Square className="h-8 w-8" />
                </Button>
              </>
            )}
          </div>

          {/* 今日目標進度 */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <Target className="h-4 w-4 text-blue-400" />
                <span className="text-sm font-medium">今日目標</span>
              </div>
              <span className="text-sm text-gray-400">
                {Math.round(todayMinutes)}/{dailyGoal} 分鐘
              </span>
            </div>
            
            <Progress value={dailyProgress} className="h-2" />
            
            {remainingMinutes > 0 && (
              <div className="text-xs text-gray-500 text-center">
                還需練習 {Math.round(remainingMinutes)} 分鐘達成今日目標
              </div>
            )}
          </div>

          {/* 統計摘要 */}
          {stats && (
            <div className="grid grid-cols-2 gap-4">
              <div className="text-center p-3 bg-gray-800 rounded">
                <div className="flex items-center justify-center space-x-1 mb-1">
                  <TrendingUp className="h-4 w-4 text-green-400" />
                  <span className="text-sm text-gray-400">連續天數</span>
                </div>
                <div className="text-xl font-bold text-green-400">
                  {stats.currentStreak}
                </div>
              </div>

              <div className="text-center p-3 bg-gray-800 rounded">
                <div className="flex items-center justify-center space-x-1 mb-1">
                  <Calendar className="h-4 w-4 text-blue-400" />
                  <span className="text-sm text-gray-400">本月總時</span>
                </div>
                <div className="text-xl font-bold text-blue-400">
                  {Math.round(stats.totalMinutes)}m
                </div>
              </div>
            </div>
          )}

          {/* 快捷鍵提示 */}
          <div className="text-xs text-gray-500 text-center">
            空格鍵：開始/暫停練習
          </div>
        </CardContent>
      </Card>

      {/* 結束練習對話框 */}
      <PracticeEndDialog
        isOpen={showEndDialog}
        onClose={() => setShowEndDialog(false)}
        duration={duration}
        pausedDuration={pausedDuration}
        onSave={savePracticeSession}
      />
    </>
  )
}

// 練習結束對話框
function PracticeEndDialog({
  isOpen,
  onClose,
  duration,
  pausedDuration,
  onSave
}: {
  isOpen: boolean
  onClose: () => void
  duration: number
  pausedDuration: number
  onSave: (notes?: string, difficulty?: number, satisfaction?: number) => void
}) {
  const [notes, setNotes] = useState('')
  const [difficulty, setDifficulty] = useState(3)
  const [satisfaction, setSatisfaction] = useState(3)

  const handleSave = () => {
    onSave(notes || undefined, difficulty, satisfaction)
    onClose()
    
    // 重置表單
    setNotes('')
    setDifficulty(3)
    setSatisfaction(3)
  }

  const actualDuration = duration - pausedDuration
  const minutes = Math.round(actualDuration / 60)

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="bg-gray-900 border-gray-700">
        <DialogHeader>
          <DialogTitle>練習完成！</DialogTitle>
        </DialogHeader>
        
        <div className="space-y-4">
          <div className="text-center p-4 bg-gray-800 rounded">
            <div className="text-2xl font-bold text-green-400 mb-1">
              {minutes} 分鐘
            </div>
            <div className="text-sm text-gray-400">
              實際練習時間
            </div>
          </div>

          <div className="space-y-2">
            <Label>練習筆記（選填）</Label>
            <Textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="記錄今天的練習心得、遇到的問題或進步..."
              className="bg-gray-800 border-gray-600"
              rows={3}
            />
          </div>

          <div className="space-y-2">
            <Label>難度評分</Label>
            <div className="flex items-center space-x-2">
              <span className="text-sm text-gray-400">簡單</span>
              <Slider
                value={[difficulty]}
                onValueChange={([value]) => setDifficulty(value)}
                min={1}
                max={5}
                step={1}
                className="flex-1"
              />
              <span className="text-sm text-gray-400">困難</span>
            </div>
            <div className="text-center text-sm text-gray-400">
              {difficulty}/5
            </div>
          </div>

          <div className="space-y-2">
            <Label>滿意度評分</Label>
            <div className="flex items-center space-x-2">
              <span className="text-sm text-gray-400">不滿意</span>
              <Slider
                value={[satisfaction]}
                onValueChange={([value]) => setSatisfaction(value)}
                min={1}
                max={5}
                step={1}
                className="flex-1"
              />
              <span className="text-sm text-gray-400">很滿意</span>
            </div>
            <div className="text-center text-sm text-gray-400">
              {satisfaction}/5
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            跳過
          </Button>
          <Button onClick={handleSave} className="bg-green-500 hover:bg-green-600">
            保存記錄
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
